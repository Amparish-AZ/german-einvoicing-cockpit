// The only place that reads invoices from and writes them to the database.
// Database columns are flat (seller_city); rules and export use objects (seller.city).
const cds = require('@sap/cds')
const { SELECT, INSERT, UPDATE, DELETE } = cds.ql

const INVOICES = 'einvoicing.Invoices'
const LINES = 'einvoicing.InvoiceLines'
const VAT_TOTALS = 'einvoicing.VatTotals'
const MESSAGES = 'einvoicing.Messages'

const PARTY = ['name', 'street', 'postalCode', 'city', 'country', 'vatId', 'endpointId']
const FIELDS = {
  seller: [...PARTY, 'taxNumber', 'contactName', 'contactPhone', 'contactEmail', 'iban'],
  buyer: PARTY
}

const nest = (row, role) => Object.fromEntries(FIELDS[role].map(field => [field, row[`${role}_${field}`]]))
const flatten = (party, role) => Object.fromEntries(FIELDS[role].map(field => [`${role}_${field}`, party[field]]))

async function readInvoice(ID) {
  const row = await SELECT.one.from(INVOICES).where({ ID })
  if (!row) return null
  const [lines, vatTotals] = await Promise.all([
    SELECT.from(LINES).where({ invoice_ID: ID }).orderBy('lineNo'),
    SELECT.from(VAT_TOTALS).where({ invoice_ID: ID }).orderBy('vatRate desc')
  ])
  return { ...row, status: row.status_code, seller: nest(row, 'seller'), buyer: nest(row, 'buyer'), lines, vatTotals }
}

/** A seller is recognised by VAT ID or, without one, by name. */
async function isInvoiceNoTaken({ ID, invoiceNo, seller }) {
  if (!invoiceNo) return false
  const others = await SELECT.from(INVOICES).columns('seller_vatId', 'seller_name')
    .where({ invoiceNo, ID: { '!=': ID } })
  return others.some(other => (other.seller_vatId && seller.vatId
    ? other.seller_vatId === seller.vatId
    : other.seller_name === seller.name))
}

/** Saves a new invoice from nested data and returns its ID. */
async function createInvoice({ seller, buyer, lines, vatTotals, ...header }) {
  const ID = cds.utils.uuid()
  const pick = (source, names) => Object.fromEntries(names.map(name => [name, source[name]]))
  await INSERT.into(INVOICES).entries({
    ID,
    ...pick(header, ['invoiceNo', 'typeCode', 'issueDate', 'dueDate', 'deliveryDate', 'buyerReference',
      'precedingInvoiceNo', 'currency', 'netTotal', 'vatTotal', 'grossTotal']),
    ...flatten(seller, 'seller'),
    ...flatten(buyer, 'buyer'),
    status_code: 'NEW',
    lines: lines.map(line => pick(line, ['lineNo', 'description', 'quantity', 'unitCode', 'unitPrice', 'netAmount', 'vatRate'])),
    vatTotals: vatTotals.map(vat => pick(vat, ['vatRate', 'netAmount', 'vatAmount']))
  })
  return ID
}

const updateHeader = (ID, data) => UPDATE(INVOICES, ID).with(data)

async function replaceMessages(ID, messages) {
  await DELETE.from(MESSAGES).where({ invoice_ID: ID })
  if (messages.length) {
    await INSERT.into(MESSAGES).entries(messages.map((message, index) => ({ ...message, invoice_ID: ID, position: index + 1 })))
  }
}

async function saveAmounts(ID, { lines, vatTotals, netTotal, vatTotal, grossTotal }) {
  for (const { ID: lineId, netAmount } of lines) await UPDATE(LINES, lineId).with({ netAmount })
  await DELETE.from(VAT_TOTALS).where({ invoice_ID: ID })
  if (vatTotals.length) await INSERT.into(VAT_TOTALS).entries(vatTotals.map(vat => ({ ...vat, invoice_ID: ID })))
  await updateHeader(ID, { netTotal, vatTotal, grossTotal })
}

async function deleteAll() {
  for (const entity of [MESSAGES, VAT_TOTALS, LINES, INVOICES]) await DELETE.from(entity)
}

module.exports = {
  readInvoice, isInvoiceNoTaken, createInvoice, updateHeader, replaceMessages, saveAmounts, deleteAll
}
