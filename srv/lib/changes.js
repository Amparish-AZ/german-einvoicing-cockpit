// Compares two versions of an invoice and lists the changed fields for the history.
const HEADER = ['invoiceNo', 'typeCode', 'issueDate', 'dueDate', 'deliveryDate', 'buyerReference', 'precedingInvoiceNo']
const LINE = ['description', 'quantity', 'unitCode', 'unitPrice', 'vatRate']
const NUMBERS = ['quantity', 'unitPrice', 'vatRate']

const show = (field, value) => {
  if (value === null || value === undefined || value === '') return null
  // The database may return 10 as "10.000". That is not a change.
  return (NUMBERS.includes(field) ? String(Number(value)) : String(value)).slice(0, 200)
}

function compare(before = {}, after = {}, fields, prefix = '') {
  return fields
    .map(field => ({ field: prefix + field, oldValue: show(field, before[field]), newValue: show(field, after[field]) }))
    .filter(({ oldValue, newValue }) => oldValue !== newValue)
}

/** Returns [{ field, oldValue, newValue }]. Lines are matched by their ID, not by their position. */
function listChanges(before, after) {
  const lineIds = [...new Set([...before.lines, ...after.lines].map(line => line.ID))]
  const find = (invoice, ID) => invoice.lines.find(line => line.ID === ID)
  return [
    ...compare(before, after, HEADER),
    ...compare(before.seller, after.seller, Object.keys(after.seller), 'seller.'),
    ...compare(before.buyer, after.buyer, Object.keys(after.buyer), 'buyer.'),
    ...lineIds.flatMap(ID => {
      const [old, now] = [find(before, ID), find(after, ID)]
      return compare(old, now, LINE, `line ${(now ?? old).lineNo}: `)
    })
  ]
}

module.exports = { listChanges }
