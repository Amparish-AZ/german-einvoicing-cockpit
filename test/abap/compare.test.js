// The rules exist twice: in JavaScript (the app) and in ABAP. Both must give the same messages.
// Run "npm run abap" for this test: it first translates the ABAP code to JavaScript.
const { test, before } = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const { validate } = require('../../srv/lib/rule-engine')
const { netByRate, vatAmount, lineAmount, sum } = require('../../srv/lib/amounts')
const samples = require('../../samples/invoices.json')
const mistakes = require('../mistakes')

const output = file => pathToFileURL(path.join(__dirname, '../../out/abap', file)).href
let adapter

before(async () => {
  const { initializeABAP } = await import(output('init.mjs'))
  await initializeABAP()
  adapter = (await import(output('project/zcl_einv_json_adapter.clas.mjs'))).zcl_einv_json_adapter
})

// ABAP has no null, so every number gets a "has..." field that says whether it is filled.
const NUMBERS = ['quantity', 'unitPrice', 'netAmount', 'vatRate', 'vatAmount', 'netTotal', 'vatTotal', 'grossTotal']

function forAbap(value) {
  if (Array.isArray(value)) return value.map(forAbap)
  if (value === null || typeof value !== 'object') return value
  const copy = {}
  for (const [key, entry] of Object.entries(value)) {
    if (entry === null || entry === undefined) continue
    copy[key] = forAbap(entry)
    if (NUMBERS.includes(key)) copy[`has${key[0].toUpperCase()}${key.slice(1)}`] = true
  }
  return copy
}

async function validateInAbap(invoice, invoiceNoIsTaken) {
  const result = await adapter.validate({
    iv_invoice: new abap.types.String().set(JSON.stringify(forAbap(invoice))),
    iv_no_is_taken: new abap.types.Character(1).set(invoiceNoIsTaken ? 'X' : ' ')
  })
  return JSON.parse(result.get())
}

// JavaScript goes rule by rule, ABAP goes line by line. So the order may differ, the messages may not.
const sorted = ({ status, messages }) => ({
  status,
  messages: messages
    .map(({ ruleId, severity, field, textEn, textDe }) => [ruleId, severity, field, textEn, textDe].join(' | '))
    .sort()
})

async function assertSame(invoice, invoiceNoIsTaken = false) {
  const expected = sorted(validate(invoice, { invoiceNoIsTaken }))
  assert.deepEqual(sorted(await validateInAbap(invoice, invoiceNoIsTaken)), expected, JSON.stringify(invoice))
}

test('all samples give the same messages', async () => {
  for (const sample of samples) await assertSame(sample)
  await assertSame(samples[0], true)
})

test('the mistake for each rule gives the same messages', async () => {
  for (const breakIt of Object.values(mistakes)) {
    const invoice = structuredClone(samples[0])
    breakIt(invoice)
    await assertSame(invoice)
  }
})

test('each empty field gives the same messages', async () => {
  const targets = [i => i, i => i.seller, i => i.buyer, i => i.lines[0], i => i.vatTotals[0]]
  for (const target of targets) {
    for (const [key, value] of Object.entries(target(samples[0]))) {
      if (key === 'sample' || key === 'lineNo' || (typeof value === 'object' && value !== null)) continue
      const invoice = structuredClone(samples[0])
      target(invoice)[key] = null
      await assertSame(invoice)
    }
  }
})

test('300 random invoices give the same messages', async () => {
  // A fixed seed: a failure can be repeated.
  let seed = 4711
  const random = max => {
    seed = (seed * 48271) % 2147483647
    return seed % max
  }
  const pick = (...values) => values[random(values.length)]
  const cents = (max, digits) => ((random(2 * max) - max) / 10 ** digits).toFixed(digits)

  for (let run = 0; run < 300; run++) {
    const invoice = structuredClone(samples[0])
    invoice.lines = Array.from({ length: 1 + random(5) }, (_, index) => {
      const line = {
        lineNo: index + 1,
        description: pick('Kugellager', 'Kugellager', ' '),
        quantity: pick(cents(99999, 3), cents(99999, 3), cents(99999, 3), null),
        unitPrice: pick(cents(9999999, 4), cents(9999999, 4), '0', null),
        vatRate: pick('19', '7', '0', '19.00', '5.5', null)
      }
      return { ...line, netAmount: lineAmount(line).toFixed(2) }
    })
    invoice.vatTotals = netByRate(invoice.lines).map(group => ({
      vatRate: group.vatRate === null ? null : String(group.vatRate),
      netAmount: group.netAmount.toFixed(2),
      vatAmount: vatAmount(group.netAmount, group.vatRate ?? 0).toFixed(2)
    }))
    invoice.netTotal = sum(invoice.lines.map(line => line.netAmount)).toFixed(2)
    invoice.vatTotal = sum(invoice.vatTotals.map(group => group.vatAmount)).toFixed(2)
    invoice.grossTotal = sum([invoice.netTotal, invoice.vatTotal]).toFixed(2)

    // Then break something in about two of three invoices.
    const wrong = pick(null, 'line', 'group', 'netTotal', 'vatTotal', 'grossTotal')
    if (wrong === 'line') invoice.lines[0].netAmount = cents(99999, 2)
    else if (wrong === 'group') invoice.vatTotals[0].vatAmount = cents(99999, 2)
    else if (wrong) invoice[wrong] = pick(cents(99999, 2), null)

    await assertSame(invoice)
  }
})
