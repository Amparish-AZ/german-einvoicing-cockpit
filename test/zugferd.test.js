// Tests the second file format: CII data, and the PDF around it.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const zlib = require('node:zlib')
const samples = require('../samples/invoices.json')
const { toCii } = require('../srv/lib/cii')
const { toXRechnung } = require('../srv/lib/xrechnung')
const { toZugferd } = require('../srv/lib/zugferd')
const { readXml, readPdf } = require('../srv/lib/invoice-file')

const [valid] = samples
const withoutName = ({ sample, ...invoice }) => invoice

test('both XML formats carry the same content', () => {
  for (const { sample, ...invoice } of samples) {
    if (sample === 'no_payment') continue // without an IBAN there is no export
    assert.deepEqual(readXml(toCii(invoice)), readXml(toXRechnung(invoice)), sample)
  }
})

test('the PDF contains the invoice data', async () => {
  const pdf = await toZugferd(valid)
  assert.equal(pdf.subarray(0, 5).toString(), '%PDF-')
  assert.deepEqual(readPdf(pdf), readXml(toCii(valid)))
  const text = pdf.toString('latin1')
  for (const part of ['/AFRelationship /Alternative', 'factur-x.xml', '<fx:ConformanceLevel>EN 16931<', '<pdfaid:part>3<', '/OutputIntents']) {
    assert.ok(text.includes(part), part)
  }
})

test('unusual texts and many lines fit into the PDF', async () => {
  const invoice = structuredClone(withoutName(valid))
  invoice.buyer.name = 'Müller & Söhne <Łódź> 漢字 😀'
  invoice.lines = Array.from({ length: 200 }, (_, index) => ({ ...invoice.lines[0], lineNo: index + 1, description: 'Kugellager '.repeat(index % 18 + 1).trim() }))
  const read = readPdf(await toZugferd(invoice))
  assert.equal(read.buyer.name, invoice.buyer.name, 'the data keeps every character, also those the font cannot show')
  assert.equal(read.lines.length, 200)
})

test('content the app cannot store is refused', () => {
  const cii = toCii(valid)
  const cases = {
    currency: cii.replaceAll('EUR', 'USD'),
    'invoice type': cii.replace('<ram:TypeCode>380<', '<ram:TypeCode>381<'),
    'tax-free': cii.replace('<ram:CategoryCode>S<', '<ram:CategoryCode>AE<'),
    prepaid: cii.replace('<ram:DuePayableAmount>', '<ram:TotalPrepaidAmount>10.00</ram:TotalPrepaidAmount><ram:DuePayableAmount>'),
    allowances: cii.replace('<ram:SpecifiedTradePaymentTerms>', '<ram:SpecifiedTradeAllowanceCharge><ram:ActualAmount>1</ram:ActualAmount></ram:SpecifiedTradeAllowanceCharge><ram:SpecifiedTradePaymentTerms>'),
    'more than one unit': cii.replace('</ram:ChargeAmount>', '</ram:ChargeAmount><ram:BasisQuantity unitCode="C62">100</ram:BasisQuantity>')
  }
  for (const [what, xml] of Object.entries(cases)) {
    assert.throws(() => readXml(xml), error => error.code === 'IMPORT_NOT_SUPPORTED' && error.args[0].includes(what), what)
  }
  assert.throws(() => readXml(cii.replace('20270115', '20270230')), { code: 'IMPORT_BAD_VALUE' })
  assert.throws(() => readXml('<Order/>'), { code: 'IMPORT_NOT_INVOICE' })
})

test('PDFs without invoice data, and harmful PDFs, are refused', () => {
  const attach = (data, dictionary = '/Filter /FlateDecode') => Buffer.concat([
    Buffer.from(`%PDF-1.7\n1 0 obj\n<< /Type /EmbeddedFile ${dictionary} >>\nstream\n`), data, Buffer.from('\nendstream\nendobj\n')])
  assert.deepEqual(readPdf(attach(zlib.deflateSync(toCii(valid)))).invoiceNo, valid.invoiceNo, 'compressed')
  assert.deepEqual(readPdf(attach(Buffer.from(toCii(valid)), '')).invoiceNo, valid.invoiceNo, 'not compressed')

  assert.throws(() => readPdf(Buffer.from('hello')), { code: 'IMPORT_NOT_PDF' })
  assert.throws(() => readPdf(undefined), { code: 'IMPORT_NOT_PDF' })
  assert.throws(() => readPdf(Buffer.from('%PDF-1.7\n%%EOF')), { code: 'IMPORT_NO_DATA' })
  const bomb = zlib.deflateSync(Buffer.concat([Buffer.from('<CrossIndustryInvoice>'), Buffer.alloc(100 * 1024 * 1024)]))
  assert.throws(() => readPdf(attach(bomb)), { code: 'IMPORT_NO_DATA' })

  const start = Date.now()
  assert.throws(() => readPdf(Buffer.from(`%PDF-1.7 ${'/EmbeddedFile '.repeat(140000)}`)), { code: 'IMPORT_NO_DATA' })
  assert.ok(Date.now() - start < 2000, 'a file made to waste time ends quickly')
})
