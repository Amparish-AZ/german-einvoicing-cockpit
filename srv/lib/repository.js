// The only place that reads invoices from and writes them to the database.
// Database columns are flat (seller_city); rules and export use objects (seller.city).
// Access rules of the service do not apply here, so every function works on one workspace.
const cds = require('@sap/cds')
const { SELECT, INSERT, UPDATE, DELETE } = cds.ql

const INVOICES = 'einvoicing.Invoices'
const LINES = 'einvoicing.InvoiceLines'
const VAT_TOTALS = 'einvoicing.VatTotals'
const MESSAGES = 'einvoicing.Messages'
const HISTORY = 'einvoicing.History'

const PARTY = ['name', 'street', 'postalCode', 'city', 'country', 'vatId', 'endpointId']
const FIELDS = {
  seller: [...PARTY, 'taxNumber', 'contactName', 'contactPhone', 'contactEmail', 'iban'],
  buyer: PARTY
}

const nest = (row, role) => Object.fromEntries(FIELDS[role].map(field => [field, row[`${role}_${field}`]]))
const flatten = (party, role) => Object.fromEntries(FIELDS[role].map(field => [`${role}_${field}`, party[field]]))

async function readInvoice(ID, workspace) {
  const row = await SELECT.one.from(INVOICES).where({ ID, workspace })
  if (!row) return null
  const [lines, vatTotals] = await Promise.all([
    SELECT.from(LINES).where({ invoice_ID: ID }).orderBy('lineNo'),
    SELECT.from(VAT_TOTALS).where({ invoice_ID: ID }).orderBy('vatRate desc')
  ])
  return { ...row, status: row.status_code, seller: nest(row, 'seller'), buyer: nest(row, 'buyer'), lines, vatTotals }
}

async function readNewInvoices(workspace) {
  const rows = await SELECT.from(INVOICES).columns('ID').where({ workspace, status_code: 'NEW' }).orderBy('invoiceNo')
  const list = []
  for (const { ID } of rows) list.push(await readInvoice(ID, workspace))
  return list
}

/** A seller is recognised by VAT ID or, without one, by name. */
async function isInvoiceNoTaken({ ID = null, workspace, invoiceNo, seller }) {
  if (!invoiceNo) return false
  const others = await SELECT.from(INVOICES).columns('ID', 'seller_vatId', 'seller_name').where({ workspace, invoiceNo })
  return others.some(other => other.ID !== ID && (other.seller_vatId && seller.vatId
    ? other.seller_vatId === seller.vatId
    : other.seller_name === seller.name))
}

const countInvoices = async workspace =>
  Number((await SELECT.one.from(INVOICES).columns('count(*) as count').where({ workspace })).count)

/** Turns nested data into a database row with a new ID. */
function toRow({ seller, buyer, lines, vatTotals, ...header }, workspace) {
  const pick = (source, names) => Object.fromEntries(names.map(name => [name, source[name]]))
  return {
    ID: cds.utils.uuid(),
    workspace,
    ...pick(header, ['invoiceNo', 'typeCode', 'issueDate', 'dueDate', 'deliveryDate', 'buyerReference',
      'precedingInvoiceNo', 'currency', 'netTotal', 'vatTotal', 'grossTotal']),
    ...flatten(seller, 'seller'),
    ...flatten(buyer, 'buyer'),
    status_code: 'NEW',
    lines: lines.map(line => pick(line, ['lineNo', 'description', 'quantity', 'unitCode', 'unitPrice', 'netAmount', 'vatRate'])),
    vatTotals: vatTotals.map(vat => pick(vat, ['vatRate', 'netAmount', 'vatAmount']))
  }
}

/** Saves new invoices from nested data and returns their IDs. */
async function createInvoices(list, workspace) {
  const rows = list.map(invoice => toRow(invoice, workspace))
  await INSERT.into(INVOICES).entries(rows)
  return rows.map(row => row.ID)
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

/** Writes one history row per change, or one row if nothing special changed. */
async function addHistory({ ID, workspace, invoiceNo }, user, event, changes = [{}]) {
  if (!changes.length) return
  const at = new Date().toISOString()
  await INSERT.into(HISTORY).entries(changes.map((change, position) =>
    ({ workspace, invoice_ID: ID, invoiceNo, at, position, user, event_code: event, ...change })))
}

module.exports = {
  readInvoice, readNewInvoices, isInvoiceNoTaken, countInvoices, createInvoices, updateHeader, replaceMessages, saveAmounts,
  addHistory
}
