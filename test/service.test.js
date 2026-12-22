// Tests the running service through OData, the way the Fiori screens use it.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const cds = require('@sap/cds')

const { GET, POST, PATCH, DELETE, axios } = cds.test(__dirname + '/..')
axios.defaults.validateStatus = () => true

const API = '/odata/v4/cockpit'

test('a demo visitor signs in as clerk', async () => {
  const response = await POST('/auth/demo', { role: 'clerk' })
  assert.equal(response.status, 200)
  axios.defaults.headers.cookie = response.headers.getSetCookie()[0].split(';')[0]
})

const one = (ID, active = true) => `${API}/Invoices(ID=${ID},IsActiveEntity=${active})`
const run = (ID, action, options) => POST(`${one(ID)}/CockpitService.${action}`, {}, options)
const byNumber = async no => (await GET(`${API}/Invoices?$filter=invoiceNo eq '${no}'`)).data.value[0]
const messagesOf = async (ID, options) => (await GET(`${one(ID)}/messages?$orderby=position`, options)).data.value

/** Edits an invoice like the screen does: open a draft, change it, save it. */
async function edit(ID, change) {
  const draft = await POST(`${one(ID)}/CockpitService.draftEdit`, { PreserveChanges: false })
  assert.equal(draft.status, 201, JSON.stringify(draft.data))
  await change(one(ID, false))
  const saved = await POST(`${one(ID, false)}/CockpitService.draftActivate`, {})
  assert.ok(saved.status < 300, JSON.stringify(saved.data))
  return saved.data
}

test('17 samples are loaded with status New', async () => {
  const { data } = await GET(`${API}/Invoices?$select=status_code`)
  assert.equal(data.value.length, 17)
  assert.ok(data.value.every(invoice => invoice.status_code === 'NEW'))
})

test('the list can be filtered by status, customer and date', async () => {
  const filter = "status_code eq 'NEW' and contains(buyer_name,'Beispiel') and issueDate ge 2027-01-01"
  const { data } = await GET(`${API}/Invoices?$count=true&$filter=${filter}`)
  assert.equal(data['@odata.count'], 17)
})

test('checking twice gives the same messages once', async () => {
  const { ID } = await byNumber('RE-2027-0013') // no_phone
  assert.equal((await run(ID, 'validate')).data.status_code, 'ERROR')
  await run(ID, 'validate')
  assert.deepEqual((await messagesOf(ID)).map(message => message.ruleId), ['BR-DE-6'])
})

test('messages follow the language of the user', async () => {
  const { ID } = await byNumber('RE-2027-0013')
  const text = async language => (await messagesOf(ID, { headers: { 'Accept-Language': language } }))[0].text
  assert.match(await text('en'), /phone number/)
  assert.match(await text('de'), /Telefonnummer/)
})

test('a broken invoice can be fixed, checked and exported', async () => {
  const { ID } = await byNumber('RE-2027-0013')
  const saved = await edit(ID, draft => PATCH(draft, { seller_contactPhone: '+49 711 123456' }))
  assert.equal(saved.status_code, 'NEW', 'saving resets the status')
  assert.equal((await messagesOf(ID)).length, 0, 'saving removes old messages')
  assert.equal((await run(ID, 'validate')).data.status_code, 'READY')

  const exported = (await run(ID, 'exportXml')).data
  assert.equal(exported.status_code, 'EXPORTED')
  assert.equal(exported.xmlFileName, 'RE-2027-0013.xml')
  const file = await GET(`${one(ID)}/xmlFile/$value`, { responseType: 'text' })
  assert.equal(file.status, 200)
  assert.match(String(file.data), /<cbc:Telephone>\+49 711 123456</)
})

test('an exported invoice is locked', async () => {
  const { ID } = await byNumber('RE-2027-0013')
  const line = (await GET(`${one(ID)}/lines`)).data.value[0]
  const attempts = {
    edit: await POST(`${one(ID)}/CockpitService.draftEdit`, { PreserveChanges: false }),
    patch: await PATCH(one(ID), { buyerReference: 'changed' }),
    delete: await DELETE(one(ID)),
    validate: await run(ID, 'validate'),
    recalculate: await run(ID, 'recalculate'),
    exportXml: await run(ID, 'exportXml')
  }
  for (const [name, response] of Object.entries(attempts)) assert.equal(response.status, 409, name)
  for (const response of [
    await PATCH(`${one(ID)}/lines(ID=${line.ID},IsActiveEntity=true)`, { unitPrice: 1 }),
    await DELETE(`${one(ID)}/lines(ID=${line.ID},IsActiveEntity=true)`)
  ]) assert.ok(response.status >= 400, `line change was not refused: ${response.status}`)
  const after = await byNumber('RE-2027-0013')
  assert.deepEqual([after.buyerReference, after.status_code], ['PO-4711', 'EXPORTED'])
})

test('a correction refers to the original and leaves it unchanged', async () => {
  const { ID } = await byNumber('RE-2027-0013')
  const first = (await run(ID, 'createCorrection')).data
  const second = (await run(ID, 'createCorrection')).data
  assert.deepEqual([first.typeCode, first.precedingInvoiceNo, first.invoiceNo, first.status_code],
    ['384', 'RE-2027-0013', 'RE-2027-0013-K1', 'NEW'])
  assert.equal(second.invoiceNo, 'RE-2027-0013-K2')
  assert.equal((await GET(`${one(first.ID)}/lines`)).data.value.length, 2)
  assert.equal((await run(first.ID, 'validate')).data.status_code, 'READY')
  assert.equal((await byNumber('RE-2027-0013')).status_code, 'EXPORTED')
})

test('recalculate repairs a wrong total', async () => {
  const { ID } = await byNumber('RE-2027-0003') // bad_total
  assert.equal((await run(ID, 'validate')).data.status_code, 'ERROR')
  const fixed = (await run(ID, 'recalculate')).data
  assert.deepEqual([Number(fixed.grossTotal), fixed.status_code], [1404, 'NEW'])
  assert.equal((await run(ID, 'validate')).data.status_code, 'READY')
})

test('changed lines need a recalculation before they are Ready', async () => {
  const { ID } = await byNumber('RE-2027-0001')
  await edit(ID, draft => POST(`${draft}/lines`, { description: 'Montage', quantity: 2, unitCode: 'HUR', unitPrice: 80 }))
  const lines = (await GET(`${one(ID)}/lines?$orderby=lineNo`)).data.value
  assert.deepEqual(lines.map(line => line.lineNo), [1, 2, 3])
  assert.equal((await run(ID, 'validate')).data.status_code, 'ERROR')
  assert.equal(Number((await run(ID, 'recalculate')).data.grossTotal), 1594.4)
  assert.equal((await run(ID, 'validate')).data.status_code, 'READY')
})

test('only a Ready invoice can be exported, only an exported one corrected', async () => {
  const { ID } = await byNumber('RE-2027-0008')
  assert.equal((await run(ID, 'exportXml')).status, 409)
  assert.equal((await run(ID, 'createCorrection')).status, 409)
})

test('an invoice number can be used once per seller', async () => {
  const { ID } = await byNumber('RE-2027-0002')
  await edit(ID, draft => PATCH(draft, { invoiceNo: 'RE-2027-0001' }))
  await run(ID, 'validate')
  assert.ok((await messagesOf(ID)).some(message => message.ruleId === 'ZDE-03'))

  await edit(ID, draft => PATCH(draft, { seller_vatId: 'DE987654321', seller_name: 'Andere GmbH' }))
  await run(ID, 'validate')
  assert.ok(!(await messagesOf(ID)).some(message => message.ruleId === 'ZDE-03'))
})

test('a client cannot set the status, totals or messages', async () => {
  const { ID } = await byNumber('RE-2027-0005')
  await PATCH(one(ID), { status_code: 'READY', grossTotal: 1 })
  const { data } = await GET(one(ID))
  assert.deepEqual([data.status_code, Number(data.grossTotal)], ['NEW', 1404])
})

test('a new invoice starts with the demo seller and can be completed', async () => {
  const draft = (await POST(`${API}/Invoices`, {})).data
  assert.equal(draft.seller_name, 'Muster Maschinen GmbH')
  const url = one(draft.ID, false)
  await PATCH(url, {
    invoiceNo: 'RE-2027-0100', dueDate: '2027-03-01', deliveryDate: '2027-02-01', buyerReference: 'PO-1',
    buyer_name: 'Neu GmbH', buyer_street: 'Weg 1', buyer_postalCode: '10115', buyer_city: 'Berlin', buyer_endpointId: 'a@neu.example'
  })
  await POST(`${url}/lines`, { description: 'Beratung', quantity: 3, unitCode: 'HUR', unitPrice: 90 })
  assert.ok((await POST(`${url}/CockpitService.draftActivate`, {})).status < 300)
  await run(draft.ID, 'recalculate')
  assert.equal((await run(draft.ID, 'validate')).data.status_code, 'READY')
  assert.equal((await run(draft.ID, 'exportXml')).data.status_code, 'EXPORTED')
})

const historyOf = async ID => (await GET(`${API}/History?$filter=invoice_ID eq ${ID}&$orderby=at,position`)).data.value

test('the history shows who did what, and every changed field', async () => {
  const { ID, invoiceNo } = await byNumber('RE-2027-0006')
  await edit(ID, async draft => {
    await PATCH(draft, { buyer_city: 'Bremen', buyerReference: 'PO-99' })
    const [line] = (await GET(`${draft}/lines?$orderby=lineNo`)).data.value
    await PATCH(`${API}/InvoiceLines(ID=${line.ID},IsActiveEntity=false)`, { quantity: 11 })
  })
  await run(ID, 'validate')
  const rows = await historyOf(ID)
  assert.deepEqual(rows.map(row => [row.event_code, row.field, row.oldValue, row.newValue]), [
    ['CREATED', null, null, null],
    ['CHANGED', 'buyerReference', 'PO-4711', 'PO-99'],
    ['CHANGED', 'buyer.city', 'Hamburg', 'Bremen'],
    ['CHANGED', 'line 1: quantity', '10', '11'],
    ['CHECKED', 'status', 'NEW', 'ERROR']
  ])
  assert.match(rows[1].user, /^demo-clerk-/)

  await DELETE(one(ID))
  assert.equal((await historyOf(ID)).at(-1).event_code, 'DELETED', 'the history stays')
  assert.equal(rows[0].invoiceNo, invoiceNo)
})

test('nobody can change the history', async () => {
  const { data } = await GET(`${API}/History?$top=1`)
  const url = `${API}/History(${data.value[0].ID})`
  assert.ok((await PATCH(url, { user: 'somebody else' })).status >= 400)
  assert.ok((await DELETE(url)).status >= 400)
  assert.ok((await POST(`${API}/History`, { event_code: 'DELETED' })).status >= 400)
})

const importFile = xml => POST(`${API}/importXRechnung`, { xml })
const sampleFile = name => fs.readFileSync(path.join(__dirname, '../samples/xml', `${name}.xml`), 'utf8')

test('an XRechnung file can be imported and is checked at once', async () => {
  const xml = sampleFile('no_phone').replace('<cbc:ID>RE-2027-0001<', '<cbc:ID>IMPORT-1<')
  const { status, data } = await importFile(xml)
  assert.equal(status, 200, JSON.stringify(data))
  assert.deepEqual([data.invoiceNo, data.status_code, Number(data.grossTotal)], ['IMPORT-1', 'ERROR', 1404])
  assert.deepEqual((await messagesOf(data.ID)).map(message => message.ruleId), ['BR-DE-6'])
  assert.deepEqual((await historyOf(data.ID)).map(row => row.event_code), ['IMPORTED', 'CHECKED'])
})

test('a file the app cannot store completely is refused', async () => {
  const xml = sampleFile('00_valid')
  const { value } = (await GET(`${API}/Invoices?$count=true`)).data
  const cases = {
    'not valid XML': 'hello',
    'not an XRechnung': '<a/>',
    'cannot store: currency': xml.replaceAll('EUR', 'USD'),
    'cannot store: unit': xml.replaceAll('C62', 'XYZ'),
    'is not valid': xml.replace('2027-01-15', '2027-02-30'),
    'too long': xml.replace('PO-4711', 'x'.repeat(101)),
    'valid XML': xml.replace('?>', '?><!DOCTYPE Invoice [<!ENTITY a "b">]>')
  }
  for (const [text, file] of Object.entries(cases)) {
    const { status, data } = await importFile(file)
    assert.equal(status, 400, text)
    assert.ok(data.error.message.includes(text), `${text}: ${data.error.message}`)
  }
  assert.equal((await GET(`${API}/Invoices?$count=true`)).data.value.length, value.length, 'nothing was saved')
})

test('an exported invoice can be downloaded as ZUGFeRD PDF and imported again', async () => {
  const { ID } = await byNumber('RE-2027-0013') // exported by an earlier test
  const file = await GET(`${one(ID)}/pdfFile`, { responseType: 'arraybuffer' })
  assert.match(file.headers['content-type'], /application\/pdf/)
  assert.match(file.headers['content-disposition'], /RE-2027-0013\.pdf/)

  const importPdf = data => POST(`${API}/importZugferd`, { pdf: Buffer.from(data).toString('base64') })
  const { status, data } = await importPdf(file.data)
  assert.equal(status, 200, JSON.stringify(data))
  assert.equal(data.invoiceNo, 'RE-2027-0013')
  assert.deepEqual((await messagesOf(data.ID)).filter(({ severity }) => severity === 'E').map(({ ruleId }) => ruleId), ['ZDE-03'],
    'the only mistake is that the number is used twice')
  const refused = await importPdf('%PDF-1.7')
  assert.equal(refused.status, 400)
  assert.match(refused.data.error.message, /no invoice data/)
})

test('a reset removes changes, open drafts and extra invoices', async () => {
  const { ID } = await byNumber('RE-2027-0004')
  await POST(`${one(ID)}/CockpitService.draftEdit`, { PreserveChanges: false })
  await POST(`${API}/Invoices`, {})
  assert.ok((await GET(`${API}/Invoices?$filter=IsActiveEntity eq false`)).data.value.length >= 2)

  assert.equal((await POST('/auth/demo/reset', {})).status, 200)
  assert.equal((await GET(`${API}/Invoices?$filter=IsActiveEntity eq false`)).data.value.length, 0)
  const { data } = await GET(`${API}/Invoices`)
  assert.equal(data.value.length, 17)
  assert.ok(data.value.every(invoice => invoice.status_code === 'NEW' && !invoice.HasDraftEntity))
})

test('the overview counts invoices, amounts and mistakes', async () => {
  const { headers } = await POST('/auth/demo', { role: 'clerk' }, { headers: { cookie: '' } }) // a fresh workspace
  const options = { headers: { cookie: headers.getSetCookie()[0].split(';')[0] } }
  const figures = async name => (await GET(`${API}/${name}`, options)).data.value
  const statuses = async () => Object.fromEntries((await figures('StatusFigures')).map(row => [row.status, row.invoices]))

  assert.deepEqual(await statuses(), { NEW: 17 })
  assert.deepEqual(await figures('AreaFigures'), [])
  assert.equal((await POST(`${API}/checkAllNew`, {}, options)).data.value, 17)
  assert.deepEqual(await statuses(), { ERROR: 14, READY: 3 })
  const areas = Object.fromEntries((await figures('AreaFigures')).map(row => [row.area, row.invoices]))
  assert.deepEqual(areas, { AMOUNTS: 3, BUYER: 2, INVOICE: 3, PAYMENT: 1, SELLER: 5 })
  assert.equal((await POST(`${API}/checkAllNew`, {}, options)).data.value, 0, 'nothing is left to check')

  // A correction is counted as an invoice, but its amount is not added again.
  const total = async () => (await figures('StatusFigures')).reduce((sum, row) => sum + Number(row.grossTotal), 0)
  const before = await total()
  const valid = (await GET(`${API}/Invoices?$filter=invoiceNo eq 'RE-2027-0001'`, options)).data.value[0]
  await run(valid.ID, 'exportXml', options)
  assert.equal((await run(valid.ID, 'createCorrection', options)).status, 200)
  assert.deepEqual(await statuses(), { ERROR: 14, EXPORTED: 1, NEW: 1, READY: 2 })
  assert.equal(await total(), before)
})

test('every field a rule can report has a name and an area', async () => {
  const known = (await GET(`${API}/InvoiceFields?$expand=area`)).data.value
  const source = ['required-fields', 'amounts', 'plausibility']
    .map(name => fs.readFileSync(path.join(__dirname, `../srv/lib/rules/${name}.js`), 'utf8')).join()
  for (const [, code] of source.matchAll(/'(B[TG]-\d+)'/g)) {
    assert.ok(known.find(field => field.code === code)?.area?.name, code)
  }
})
