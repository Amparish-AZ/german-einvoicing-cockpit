// Turns samples/xml/*.xml into samples/invoices.json, the test data of the app.
// The XML files share one invoice number, so each invoice gets its own number here.
const fs = require('node:fs')
const path = require('node:path')
const { fromXRechnung } = require('../srv/lib/xrechnung-reader')

const root = path.join(__dirname, '..', 'samples')

function read(file, index) {
  const invoice = fromXRechnung(fs.readFileSync(path.join(root, 'xml', file), 'utf8'))
  if (invoice.invoiceNo) invoice.invoiceNo = `RE-2027-${String(index + 1).padStart(4, '0')}`
  return { sample: path.basename(file, '.xml'), ...invoice }
}

const invoices = fs.readdirSync(path.join(root, 'xml')).filter(file => file.endsWith('.xml')).sort().map(read)
fs.writeFileSync(path.join(root, 'invoices.json'), JSON.stringify(invoices, null, 2) + '\n')
console.log(`Wrote ${invoices.length} invoices to samples/invoices.json`)
