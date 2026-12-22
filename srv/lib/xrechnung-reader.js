// Reads an XRechnung file in UBL format. The opposite of xrechnung.js.
// It refuses files with content this app cannot store, because dropping it silently would change the invoice.
const { XMLParser, XMLValidator } = require('fast-xml-parser')

const MAX_LINES = 200

/** An error the user can fix. "code" is a text key in _i18n/messages.properties. */
class ImportError extends Error {
  constructor(code, ...args) {
    super(code)
    this.code = code
    this.args = args
  }
}

const parser = new XMLParser({
  removeNSPrefix: true, ignoreAttributes: false, attributeNamePrefix: '@', parseTagValue: false,
  isArray: name => ['InvoiceLine', 'TaxTotal', 'TaxSubtotal', 'PartyTaxScheme', 'PaymentMeans', 'BillingReference'].includes(name)
})

const text = node => {
  const value = typeof node === 'object' && node !== null ? node['#text'] : node
  return value === undefined || value === '' ? null : String(value)
}

/** A number in the format of the standard, for example -12.50. */
function number(node, field, decimals) {
  const value = text(node)
  if (value === null) return null
  if (!/^[+-]?\d{1,11}(\.\d+)?$/.test(value)) throw new ImportError('IMPORT_BAD_VALUE', field, value.slice(0, 40))
  if ((value.split('.')[1] ?? '').replace(/0+$/, '').length > decimals) throw new ImportError('IMPORT_BAD_VALUE', field, value.slice(0, 40))
  return value
}

function date(node, field) {
  const value = text(node)
  if (value === null) return null
  const parsed = new Date(`${value}T00:00:00Z`)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) {
    throw new ImportError('IMPORT_BAD_VALUE', field, value.slice(0, 40))
  }
  return value
}

function party(node) {
  const Party = node?.Party ?? {}
  const taxId = scheme => text(Party.PartyTaxScheme?.find(entry => text(entry.TaxScheme?.ID) === scheme)?.CompanyID)
  return {
    name: text(Party.PartyLegalEntity?.RegistrationName),
    street: text(Party.PostalAddress?.StreetName),
    postalCode: text(Party.PostalAddress?.PostalZone),
    city: text(Party.PostalAddress?.CityName),
    country: text(Party.PostalAddress?.Country?.IdentificationCode),
    vatId: taxId('VAT'),
    endpointId: text(Party.EndpointID),
    taxNumber: taxId('FC'),
    contactName: text(Party.Contact?.Name),
    contactPhone: text(Party.Contact?.Telephone),
    contactEmail: text(Party.Contact?.ElectronicMail)
  }
}

function refuseUnsupported(Invoice, lines) {
  const refuse = what => { throw new ImportError('IMPORT_NOT_SUPPORTED', what) }
  const category = node => text(node?.ID) ?? 'S'
  const currency = text(Invoice.DocumentCurrencyCode)
  if (currency !== null && currency !== 'EUR') refuse(`currency ${currency.slice(0, 10)}`)
  if (!['380', '384'].includes(text(Invoice.InvoiceTypeCode) ?? '380')) refuse(`invoice type ${text(Invoice.InvoiceTypeCode).slice(0, 10)}`)
  if (Invoice.AllowanceCharge || lines.some(line => line.AllowanceCharge || line.Price?.AllowanceCharge)) refuse('allowances or charges')
  if (Number(text(Invoice.LegalMonetaryTotal?.PrepaidAmount) ?? 0) !== 0) refuse('prepaid amounts')
  if (Number(text(Invoice.LegalMonetaryTotal?.PayableRoundingAmount) ?? 0) !== 0) refuse('rounding amounts')
  if (lines.some(line => Number(text(line.Price?.BaseQuantity) ?? 1) !== 1)) refuse('prices for more than one unit')
  if (lines.some(line => !['S', 'Z'].includes(category(line.Item?.ClassifiedTaxCategory)))) refuse('tax-free or reverse charge lines')
  if (Invoice.TaxTotal?.length > 1) refuse('VAT in a second currency')
  if (Invoice.PaymentMeans?.length > 1) refuse('more than one payment method')
  if (Invoice.BillingReference?.length > 1) refuse('more than one original invoice')
  if (lines.length > MAX_LINES) refuse(`more than ${MAX_LINES} lines`)
}

/** Returns the invoice as nested data. Missing fields are null, so that the rules can report them. */
function fromXRechnung(xml) {
  // A DOCTYPE can define entities that grow to gigabytes. No e-invoice needs one.
  if (typeof xml !== 'string' || /<!DOCTYPE/i.test(xml) || XMLValidator.validate(xml) !== true) throw new ImportError('IMPORT_NOT_XML')
  const { Invoice } = parser.parse(xml)
  if (typeof Invoice !== 'object') throw new ImportError('IMPORT_NOT_UBL')

  const lines = Invoice.InvoiceLine ?? []
  refuseUnsupported(Invoice, lines)
  const { taxNumber, contactName, contactPhone, contactEmail, ...buyer } = party(Invoice.AccountingCustomerParty)
  const [taxTotal] = Invoice.TaxTotal ?? []

  return {
    invoiceNo: text(Invoice.ID),
    typeCode: text(Invoice.InvoiceTypeCode) ?? '380',
    issueDate: date(Invoice.IssueDate, 'IssueDate'),
    dueDate: date(Invoice.DueDate, 'DueDate'),
    deliveryDate: date(Invoice.Delivery?.ActualDeliveryDate, 'ActualDeliveryDate'),
    buyerReference: text(Invoice.BuyerReference),
    precedingInvoiceNo: text(Invoice.BillingReference?.[0]?.InvoiceDocumentReference?.ID),
    seller: {
      ...party(Invoice.AccountingSupplierParty),
      iban: text(Invoice.PaymentMeans?.[0]?.PayeeFinancialAccount?.ID)
    },
    buyer,
    currency: 'EUR',
    netTotal: number(Invoice.LegalMonetaryTotal?.TaxExclusiveAmount, 'TaxExclusiveAmount', 2),
    vatTotal: number(taxTotal?.TaxAmount, 'TaxAmount', 2),
    grossTotal: number(Invoice.LegalMonetaryTotal?.TaxInclusiveAmount, 'TaxInclusiveAmount', 2),
    lines: lines.map((line, index) => ({
      lineNo: index + 1,
      description: text(line.Item?.Name),
      quantity: number(line.InvoicedQuantity, 'InvoicedQuantity', 3),
      unitCode: line.InvoicedQuantity?.['@unitCode'] ?? null,
      unitPrice: number(line.Price?.PriceAmount, 'PriceAmount', 4),
      netAmount: number(line.LineExtensionAmount, 'LineExtensionAmount', 2),
      vatRate: number(line.Item?.ClassifiedTaxCategory?.Percent, 'Percent', 2)
    })),
    vatTotals: (taxTotal?.TaxSubtotal ?? []).map(group => ({
      vatRate: number(group.TaxCategory?.Percent, 'Percent', 2),
      netAmount: number(group.TaxableAmount, 'TaxableAmount', 2),
      vatAmount: number(group.TaxAmount, 'TaxAmount', 2)
    }))
  }
}

module.exports = { fromXRechnung, ImportError }
