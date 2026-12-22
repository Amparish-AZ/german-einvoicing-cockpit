// Turns samples/xml/*.xml into samples/invoices.json, the test data of the app.
// The XML files share one invoice number, so each invoice gets its own number here.
const fs = require('node:fs')
const path = require('node:path')
const { XMLParser } = require('fast-xml-parser')

const root = path.join(__dirname, '..', 'samples')
const parser = new XMLParser({
  removeNSPrefix: true, ignoreAttributes: false, attributeNamePrefix: '@', parseTagValue: false,
  isArray: name => ['InvoiceLine', 'TaxSubtotal', 'PartyTaxScheme'].includes(name)
})
const text = node => (node === undefined ? null : typeof node === 'object' ? node['#text'] ?? null : node)

function party({ Party }) {
  return {
    name: text(Party.PartyLegalEntity?.RegistrationName),
    street: text(Party.PostalAddress?.StreetName),
    postalCode: text(Party.PostalAddress?.PostalZone),
    city: text(Party.PostalAddress?.CityName),
    country: text(Party.PostalAddress?.Country?.IdentificationCode),
    vatId: text(Party.PartyTaxScheme?.find(scheme => scheme.TaxScheme.ID === 'VAT')?.CompanyID),
    endpointId: text(Party.EndpointID)
  }
}

function read(file, index) {
  const { Invoice } = parser.parse(fs.readFileSync(path.join(root, 'xml', file), 'utf8'))
  const contact = Invoice.AccountingSupplierParty.Party.Contact
  return {
    sample: path.basename(file, '.xml'),
    invoiceNo: Invoice.ID ? `RE-2027-${String(index + 1).padStart(4, '0')}` : null,
    typeCode: text(Invoice.InvoiceTypeCode),
    issueDate: text(Invoice.IssueDate),
    dueDate: text(Invoice.DueDate),
    deliveryDate: text(Invoice.Delivery?.ActualDeliveryDate),
    buyerReference: text(Invoice.BuyerReference),
    precedingInvoiceNo: text(Invoice.BillingReference?.InvoiceDocumentReference?.ID),
    seller: {
      ...party(Invoice.AccountingSupplierParty),
      taxNumber: null,
      contactName: text(contact?.Name),
      contactPhone: text(contact?.Telephone),
      contactEmail: text(contact?.ElectronicMail),
      iban: text(Invoice.PaymentMeans?.PayeeFinancialAccount?.ID)
    },
    buyer: party(Invoice.AccountingCustomerParty),
    currency: text(Invoice.DocumentCurrencyCode),
    netTotal: text(Invoice.LegalMonetaryTotal.TaxExclusiveAmount),
    vatTotal: text(Invoice.TaxTotal.TaxAmount),
    grossTotal: text(Invoice.LegalMonetaryTotal.TaxInclusiveAmount),
    lines: Invoice.InvoiceLine.map(line => ({
      lineNo: Number(text(line.ID)),
      description: text(line.Item.Name),
      quantity: text(line.InvoicedQuantity),
      unitCode: line.InvoicedQuantity['@unitCode'],
      unitPrice: text(line.Price.PriceAmount),
      netAmount: text(line.LineExtensionAmount),
      vatRate: text(line.Item.ClassifiedTaxCategory.Percent)
    })),
    vatTotals: Invoice.TaxTotal.TaxSubtotal.map(group => ({
      vatRate: text(group.TaxCategory.Percent),
      netAmount: text(group.TaxableAmount),
      vatAmount: text(group.TaxAmount)
    }))
  }
}

const invoices = fs.readdirSync(path.join(root, 'xml')).filter(file => file.endsWith('.xml')).sort().map(read)
fs.writeFileSync(path.join(root, 'invoices.json'), JSON.stringify(invoices, null, 2) + '\n')
console.log(`Wrote ${invoices.length} invoices to samples/invoices.json`)
