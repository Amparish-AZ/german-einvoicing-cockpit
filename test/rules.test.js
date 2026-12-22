// Every rule: the valid invoice passes, and one deliberate mistake is caught.
const { test, describe } = require('node:test')
const assert = require('node:assert/strict')
const { validate, rules } = require('../srv/lib/rule-engine')
const samples = require('../samples/invoices.json')

const valid = () => structuredClone(samples[0])
const ids = result => result.messages.map(message => message.ruleId)

// rule ID -> how to break the valid invoice
const mistakes = {
  'BR-03': i => { i.issueDate = null },
  'BR-CO-25': i => { i.dueDate = null },
  'BR-DE-15': i => { i.buyerReference = '   ' }, // only spaces count as empty
  'BR-DE-1': i => { i.seller.iban = null },
  'BR-06': i => { i.seller.name = '' },
  'BR-DE-3': i => { i.seller.city = null },
  'BR-DE-4': i => { i.seller.postalCode = null },
  'PEPPOL-EN16931-R020': i => { i.seller.endpointId = null },
  'BR-DE-16': i => { i.seller.vatId = null },
  'BR-DE-2': i => { i.seller.contactName = i.seller.contactPhone = i.seller.contactEmail = null },
  'BR-DE-5': i => { i.seller.contactName = null },
  'BR-DE-6': i => { i.seller.contactPhone = null },
  'BR-DE-7': i => { i.seller.contactEmail = null },
  'BR-07': i => { i.buyer.name = null },
  'BR-DE-8': i => { i.buyer.city = null },
  'BR-DE-9': i => { i.buyer.postalCode = null },
  'PEPPOL-EN16931-R010': i => { i.buyer.endpointId = null },
  'BR-16': i => { i.lines = [] },
  'BR-22': i => { i.lines[0].quantity = null },
  'BR-25': i => { i.lines[0].description = ' ' },
  'BR-26': i => { i.lines[0].unitPrice = null },
  'BR-27': i => { i.lines[0].unitPrice = '-1' },
  'PEPPOL-EN16931-R120': i => { i.lines[0].netAmount = '999.99' },
  'BR-CO-10': i => { i.netTotal = '1200.01' },
  'BR-DE-14': i => { i.vatTotals[0].vatRate = null },
  'BR-S-08': i => { i.vatTotals[0].netAmount = '999.00' },
  'BR-CO-17': i => { i.vatTotals[0].vatAmount = '190.01' },
  'BR-CO-14': i => { i.vatTotal = '204.01' },
  'BR-CO-15': i => { i.grossTotal = '1404.01' },
  'BR-CO-09': i => { i.buyer.vatId = '123456789' },
  'BR-DE-19': i => { i.seller.iban = 'DE02120300000000202052' },
  'BR-DE-26': i => { i.typeCode = '384' },
  'ZDE-01': i => { i.deliveryDate = null },
  'ZDE-02': i => { i.lines[0].vatRate = '16' },
  'ZDE-03': i => { i.invoiceNo = null },
  'ZDE-04': i => { i.buyer.country = 'AT' },
  'ZDE-05': i => { i.buyer.street = null }
}

test('the valid invoice is Ready and has no messages', () => {
  assert.deepEqual(validate(valid()), { status: 'READY', messages: [] })
})

test('every rule has a test', () => {
  assert.deepEqual(rules.map(rule => rule.id).sort(), Object.keys(mistakes).sort())
})

describe('each rule catches its mistake', () => {
  for (const [id, breakIt] of Object.entries(mistakes)) {
    test(id, () => {
      const invoice = valid()
      breakIt(invoice)
      const result = validate(invoice)
      const message = result.messages.find(({ ruleId }) => ruleId === id)
      assert.ok(message, `${id} was not reported, only: ${ids(result)}`)
      assert.ok(message.field && message.textEn && message.textDe && message.textEn !== message.textDe)
      const { severity } = rules.find(rule => rule.id === id)
      if (severity === 'W') assert.deepEqual([result.status, ids(result)], ['READY', [id]])
      else assert.equal(result.status, 'ERROR')
    })
  }
})

test('a tax number is enough when there is no VAT ID', () => {
  const invoice = valid()
  invoice.seller.vatId = null
  invoice.seller.taxNumber = '99/123/45678'
  assert.equal(validate(invoice).status, 'READY')
})

test('a number that another invoice uses is refused', () => {
  assert.deepEqual(ids(validate(valid(), { invoiceNoIsTaken: true })), ['ZDE-03'])
})

test('all 17 samples give the result from the test plan', () => {
  const expected = {
    '00_valid': ['READY'], bad_iban: ['READY', 'BR-DE-19'], corr_noref: ['READY', 'BR-DE-26'],
    bad_total: ['ERROR', 'BR-CO-15'], bad_vatsum: ['ERROR', 'BR-CO-17', 'BR-CO-14'],
    no_buyer_endpoint: ['ERROR', 'PEPPOL-EN16931-R010'], no_buyerref: ['ERROR', 'BR-DE-15'],
    no_buyerzip: ['ERROR', 'BR-DE-9'], no_contact: ['ERROR', 'BR-DE-2'], no_delivery: ['ERROR', 'ZDE-01'],
    no_invno: ['ERROR', 'ZDE-03'], no_payment: ['ERROR', 'BR-DE-1'], no_phone: ['ERROR', 'BR-DE-6'],
    no_seller_city: ['ERROR', 'BR-DE-3'], no_seller_endpoint: ['ERROR', 'PEPPOL-EN16931-R020'],
    no_vatid: ['ERROR', 'BR-DE-16'], rate_16: ['ERROR', 'ZDE-02']
  }
  const actual = Object.fromEntries(samples.map(sample => {
    const result = validate(sample)
    return [sample.sample, [result.status, ...new Set(ids(result))]]
  }))
  assert.deepEqual(actual, expected)
})
