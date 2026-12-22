// Creates a ZUGFeRD invoice: a normal PDF for people, with the invoice data attached as XML for computers.
// The PDF follows PDF/A-3, the format for archives that allows attachments.
const fs = require('node:fs')
const path = require('node:path')
const PDFDocument = require('pdfkit')
const { Decimal } = require('./amounts')
const { isEmpty } = require('./rules/required-fields')
const { toCii } = require('./cii')

const FONTS = {
  normal: fs.readFileSync(path.join(__dirname, 'fonts/Inter-Regular.otf')),
  bold: fs.readFileSync(path.join(__dirname, 'fonts/Inter-Bold.otf'))
}
const DATA_FILE = 'factur-x.xml' // this name is part of the standard
const UNITS = {
  C62: 'Stk.', H87: 'Stk.', HUR: 'Std.', DAY: 'Tage', KGM: 'kg', MTR: 'm', LTR: 'l', LS: 'pauschal', MON: 'Monate',
  MIN: 'Min.', KTM: 'km', MTK: 'm²', TNE: 't'
}

// Page layout in points. An A4 page is 595 x 842 points.
const LEFT = 57
const RIGHT = 538
const BOTTOM = 770
const COLUMNS = [ // x, width, title, alignment
  [LEFT, 24, 'Pos.', 'left'], [84, 186, 'Bezeichnung', 'left'], [276, 78, 'Menge', 'right'],
  [360, 70, 'Einzelpreis', 'right'], [434, 34, 'USt.', 'right'], [472, 66, 'Netto', 'right']
]

/** Writes a number the German way, for example 1.404,00. Works on text, so that no digit gets lost. */
function german(value, minimumDecimals = 0) {
  const number = new Decimal(value)
  const [whole, decimals = ''] = number.abs().toFixed(Math.max(minimumDecimals, number.decimalPlaces())).split('.')
  return `${number.isNegative() ? '-' : ''}${whole.replace(/\B(?=(\d{3})+$)/g, '.')}${decimals ? `,${decimals}` : ''}`
}
const euro = value => `${german(value, 2)} EUR`
const date = value => (isEmpty(value) ? '' : value.split('-').reverse().join('.'))

/** Tells programs that this PDF is a ZUGFeRD file (called Factur-X in France), and explains these fields to PDF/A. */
const zugferdMetadata = () => {
  const NAMESPACE = 'urn:factur-x:pdfa:CrossIndustryDocument:invoice:1p0#'
  const fields = {
    DocumentFileName: ['name of the embedded XML invoice file', DATA_FILE],
    DocumentType: ['INVOICE', 'INVOICE'],
    Version: ['version of the XML data', '1.0'],
    ConformanceLevel: ['conformance level of the embedded XML data', 'EN 16931']
  }
  const property = ([name, [description]]) => `<rdf:li rdf:parseType="Resource">
    <pdfaProperty:name>${name}</pdfaProperty:name><pdfaProperty:valueType>Text</pdfaProperty:valueType>
    <pdfaProperty:category>external</pdfaProperty:category><pdfaProperty:description>${description}</pdfaProperty:description></rdf:li>`
  return `
<rdf:Description rdf:about="" xmlns:fx="${NAMESPACE}">
  ${Object.entries(fields).map(([name, [, value]]) => `<fx:${name}>${value}</fx:${name}>`).join('')}
</rdf:Description>
<rdf:Description rdf:about="" xmlns:pdfaExtension="http://www.aiim.org/pdfa/ns/extension/"
  xmlns:pdfaSchema="http://www.aiim.org/pdfa/ns/schema#" xmlns:pdfaProperty="http://www.aiim.org/pdfa/ns/property#">
  <pdfaExtension:schemas><rdf:Bag><rdf:li rdf:parseType="Resource">
    <pdfaSchema:schema>Factur-X PDFA Extension Schema</pdfaSchema:schema>
    <pdfaSchema:namespaceURI>${NAMESPACE}</pdfaSchema:namespaceURI><pdfaSchema:prefix>fx</pdfaSchema:prefix>
    <pdfaSchema:property><rdf:Seq>${Object.entries(fields).map(property).join('')}</rdf:Seq></pdfaSchema:property>
  </rdf:li></rdf:Bag></pdfaExtension:schemas>
</rdf:Description>`
}

/** Draws the page people read. */
function draw(pdf, invoice) {
  const { seller, buyer } = invoice
  // PDF/A forbids characters the font does not have, such as emojis.
  const { font: glyphs } = pdf.font('normal')._font
  const printable = value => [...String(value ?? '').trim().replace(/\s+/g, ' ')]
    .map(character => (glyphs.hasGlyphForCodePoint(character.codePointAt(0)) ? character : '?')).join('')
  const write = (value, x, y, { font = 'normal', size = 9, ...options } = {}) =>
    pdf.font(font).fontSize(size).text(printable(value), x, y, { width: RIGHT - x, ...options })
  const heightOf = (value, width) => pdf.font('normal').fontSize(9).heightOfString(printable(value), { width })
  const rule = (y, width = 1) => pdf.lineWidth(width).moveTo(LEFT, y).lineTo(RIGHT, y).stroke()
  /** Writes several lines below each other and returns the next free position. Empty lines are left out. */
  const block = (lines, x, y, options) => {
    for (const line of lines.filter(entry => !isEmpty(entry))) {
      write(line, x, y, options)
      y = pdf.y + 2
    }
    return y
  }
  const place = ({ postalCode, city }) => [postalCode, city].filter(Boolean).join(' ')

  // Seller, buyer and facts about the invoice
  write(seller.name, LEFT, 50, { font: 'bold', size: 14 })
  let y = block([[seller.street, place(seller)].filter(Boolean).join(', ')], LEFT, pdf.y + 2)
  y = Math.max(y + 34, 118)
  const facts = [
    ['Rechnungsnummer', invoice.invoiceNo], ['Rechnungsdatum', date(invoice.issueDate)], ['Lieferdatum', date(invoice.deliveryDate)],
    ['Käuferreferenz', invoice.buyerReference], ['Ursprüngliche Rechnung', invoice.precedingInvoiceNo]
  ].filter(([, value]) => !isEmpty(value))
  const afterBuyer = block([buyer.name, buyer.street, place(buyer), buyer.vatId && `USt-IdNr. ${buyer.vatId}`], LEFT, y, { size: 10, width: 230 })
  let afterFacts = y
  for (const [name, value] of facts) {
    write(name, 320, afterFacts, { width: 110 })
    write(value, 432, afterFacts, { width: RIGHT - 432, align: 'right' })
    afterFacts = pdf.y + 3
  }
  y = Math.max(afterBuyer, afterFacts) + 30
  write(`${invoice.typeCode === '384' ? 'Rechnungskorrektur' : 'Rechnung'} ${invoice.invoiceNo}`, LEFT, y, { font: 'bold', size: 16 })
  y = pdf.y + 14

  // Lines, on as many pages as needed
  const newPageIfNeeded = needed => {
    if (y + needed <= BOTTOM) return false
    pdf.addPage()
    y = 57
    return true
  }
  const writeRow = (values, font) => {
    let next = y
    COLUMNS.forEach(([x, width, , align], index) => {
      write(values[index], x, y, { width, align, font })
      next = Math.max(next, pdf.y)
    })
    y = next + 6
  }
  const writeHeader = () => {
    writeRow(COLUMNS.map(([, , title]) => title), 'bold')
    rule(y - 3)
    y += 3
  }
  writeHeader()
  invoice.lines.forEach((line, index) => {
    if (newPageIfNeeded(heightOf(line.description, COLUMNS[1][1]) + 8)) writeHeader()
    writeRow([line.lineNo ?? index + 1, line.description, `${german(line.quantity)} ${UNITS[line.unitCode] ?? line.unitCode}`,
      german(line.unitPrice, 2), `${german(line.vatRate)} %`, german(line.netAmount, 2)])
  })
  rule(y)
  y += 10

  // Totals
  newPageIfNeeded(150 + invoice.vatTotals.length * 14)
  const total = (name, value, font) => {
    write(name, 276, y, { width: 170, font })
    write(euro(value), 440, y, { width: RIGHT - 440, align: 'right', font })
    y = pdf.y + 4
  }
  total('Nettosumme', invoice.netTotal)
  for (const vat of invoice.vatTotals) total(`${german(vat.vatRate)} % USt. auf ${euro(vat.netAmount)}`, vat.vatAmount)
  total('Gesamtbetrag', invoice.grossTotal, 'bold')

  // Payment and contact
  y = block([
    `Bitte zahlen Sie ${euro(invoice.grossTotal)} bis zum ${date(invoice.dueDate)}.`,
    `IBAN: ${String(seller.iban ?? '').replace(/\s/g, '').replace(/(.{4})(?=.)/g, '$1 ')}`,
    `Verwendungszweck: ${invoice.invoiceNo}`
  ], LEFT, y + 22)
  block([
    [seller.contactName, seller.contactPhone, seller.contactEmail].filter(Boolean).join(' · '),
    [seller.vatId && `USt-IdNr. ${seller.vatId}`, seller.taxNumber && `Steuernummer ${seller.taxNumber}`].filter(Boolean).join(' · ')
  ], LEFT, y + 12)
}

/** Returns the finished PDF as a buffer. */
function toZugferd(invoice, now = new Date()) {
  const pdf = new PDFDocument({
    size: 'A4', margins: { top: 57, bottom: 40, left: LEFT, right: 57 }, pdfVersion: '1.7', subset: 'PDF/A-3b', lang: 'de-DE',
    font: FONTS.normal,
    info: {
      Title: `Rechnung ${invoice.invoiceNo}`, Author: invoice.seller.name, Subject: 'E-Rechnung im Format ZUGFeRD',
      Creator: 'E-Rechnung Cockpit', Producer: 'E-Rechnung Cockpit (PDFKit)', CreationDate: now, ModDate: now
    }
  })
  pdf.registerFont('normal', FONTS.normal)
  pdf.registerFont('bold', FONTS.bold)
  pdf.file(Buffer.from(toCii(invoice), 'utf8'), {
    name: DATA_FILE, type: 'text/xml', relationship: 'Alternative', description: 'Rechnungsdaten (ZUGFeRD, EN 16931)',
    creationDate: now, modifiedDate: now
  })
  pdf.appendXML(zugferdMetadata())
  draw(pdf, invoice)

  return new Promise((resolve, reject) => {
    const parts = []
    pdf.on('data', part => parts.push(part))
    pdf.on('end', () => resolve(Buffer.concat(parts)))
    pdf.on('error', reject)
    pdf.end()
  })
}

module.exports = { toZugferd }
