// Writes an invoice as XRechnung 3.0 in UBL 2.1. The schema fixes the order of the elements.
const { Decimal } = require('./amounts')
const { isEmpty } = require('./rules/required-fields')

const XRECHNUNG = 'urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0'
const PROFILE = 'urn:fdc:peppol.eu:2017:poacc:billing:01:1.0'
const SEPA_TRANSFER = '58'

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }
const escape = value => String(value).trim()
  .replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '') // not allowed in XML
  .replace(/[&<>"]/g, character => ESCAPES[character])

/** One element with text. Returns nothing if the value is empty. */
const el = (name, value, attributes = '') => (isEmpty(value) ? '' : `<${name}${attributes}>${escape(value)}</${name}>`)
/** One element with children. Returns nothing if all children are empty. */
const group = (name, ...children) => {
  const content = children.flat().join('')
  return content ? `<${name}>${content}</${name}>` : ''
}

const money = (name, value, currency) => el(name, new Decimal(value).toFixed(2), ` currencyID="${currency}"`)
const taxScheme = id => group('cac:TaxScheme', el('cbc:ID', id))
const taxCategory = (name, rate) => group(name,
  el('cbc:ID', new Decimal(rate).isZero() ? 'Z' : 'S'), // Z = zero rated, S = standard or reduced rate
  el('cbc:Percent', new Decimal(rate).toString()),
  taxScheme('VAT'))

const address = party => group('cac:PostalAddress',
  el('cbc:StreetName', party.street),
  el('cbc:CityName', party.city),
  el('cbc:PostalZone', party.postalCode),
  group('cac:Country', el('cbc:IdentificationCode', party.country)))

const vatRegistration = party => (isEmpty(party.vatId) ? '' :
  group('cac:PartyTaxScheme', el('cbc:CompanyID', party.vatId), taxScheme('VAT')))

const seller = party => group('cac:AccountingSupplierParty', group('cac:Party',
  el('cbc:EndpointID', party.endpointId, ' schemeID="EM"'),
  // Without a VAT ID the standard wants another identifier (BR-CO-26), so send the tax number.
  isEmpty(party.vatId) ? group('cac:PartyIdentification', el('cbc:ID', party.taxNumber)) : '',
  address(party),
  vatRegistration(party),
  isEmpty(party.taxNumber) ? '' : group('cac:PartyTaxScheme', el('cbc:CompanyID', party.taxNumber), taxScheme('FC')),
  group('cac:PartyLegalEntity', el('cbc:RegistrationName', party.name)),
  group('cac:Contact',
    el('cbc:Name', party.contactName),
    el('cbc:Telephone', party.contactPhone),
    el('cbc:ElectronicMail', party.contactEmail))))

const buyer = party => group('cac:AccountingCustomerParty', group('cac:Party',
  el('cbc:EndpointID', party.endpointId, ' schemeID="EM"'),
  address(party),
  vatRegistration(party),
  group('cac:PartyLegalEntity', el('cbc:RegistrationName', party.name))))

const invoiceLine = currency => (line, index) => group('cac:InvoiceLine',
  el('cbc:ID', line.lineNo ?? index + 1),
  el('cbc:InvoicedQuantity', new Decimal(line.quantity).toFixed(), ` unitCode="${escape(line.unitCode)}"`),
  money('cbc:LineExtensionAmount', line.netAmount, currency),
  group('cac:Item', el('cbc:Name', line.description), taxCategory('cac:ClassifiedTaxCategory', line.vatRate)),
  group('cac:Price', el('cbc:PriceAmount', new Decimal(line.unitPrice).toFixed(), ` currencyID="${currency}"`)))

function toXRechnung(invoice) {
  const currency = invoice.currency ?? 'EUR'
  const body = [
    el('cbc:CustomizationID', XRECHNUNG),
    el('cbc:ProfileID', PROFILE),
    el('cbc:ID', invoice.invoiceNo),
    el('cbc:IssueDate', invoice.issueDate),
    el('cbc:DueDate', invoice.dueDate),
    el('cbc:InvoiceTypeCode', invoice.typeCode),
    el('cbc:DocumentCurrencyCode', currency),
    el('cbc:BuyerReference', invoice.buyerReference),
    group('cac:BillingReference', group('cac:InvoiceDocumentReference', el('cbc:ID', invoice.precedingInvoiceNo))),
    seller(invoice.seller),
    buyer(invoice.buyer),
    group('cac:Delivery', el('cbc:ActualDeliveryDate', invoice.deliveryDate)),
    group('cac:PaymentMeans',
      el('cbc:PaymentMeansCode', SEPA_TRANSFER),
      group('cac:PayeeFinancialAccount', el('cbc:ID', String(invoice.seller.iban).replace(/\s/g, '')))),
    group('cac:TaxTotal',
      money('cbc:TaxAmount', invoice.vatTotal, currency),
      invoice.vatTotals.map(vat => group('cac:TaxSubtotal',
        money('cbc:TaxableAmount', vat.netAmount, currency),
        money('cbc:TaxAmount', vat.vatAmount, currency),
        taxCategory('cac:TaxCategory', vat.vatRate)))),
    group('cac:LegalMonetaryTotal',
      money('cbc:LineExtensionAmount', invoice.netTotal, currency),
      money('cbc:TaxExclusiveAmount', invoice.netTotal, currency),
      money('cbc:TaxInclusiveAmount', invoice.grossTotal, currency),
      money('cbc:PayableAmount', invoice.grossTotal, currency)),
    ...invoice.lines.map(invoiceLine(currency))
  ].filter(Boolean)

  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  ${body.join('\n  ')}
</Invoice>
`
}

module.exports = { toXRechnung }
