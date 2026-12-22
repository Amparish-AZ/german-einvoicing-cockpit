// Writes the invoice data of a ZUGFeRD file: CII syntax, profile EN 16931. The schema fixes the order of the elements.
// The content is the same as in xrechnung.js. Only the names of the elements differ.
const { Decimal } = require('./amounts')
const { isEmpty } = require('./rules/required-fields')
const { escape, el, group } = require('./xml')

const EN16931 = 'urn:cen.eu:en16931:2017'
const SEPA_TRANSFER = '58'

const money = (name, value, attributes) => el(name, new Decimal(value).toFixed(2), attributes)
const date = (name, value) => (isEmpty(value) ? '' :
  group(name, el('udt:DateTimeString', value.replaceAll('-', ''), ' format="102"'))) // 102 = YYYYMMDD
const category = rate => (new Decimal(rate).isZero() ? 'Z' : 'S') // Z = zero rated, S = standard or reduced rate
const percent = rate => el('ram:RateApplicablePercent', new Decimal(rate).toString())
const registration = (id, scheme) => group('ram:SpecifiedTaxRegistration', el('ram:ID', id, ` schemeID="${scheme}"`))

const party = (name, data) => group(name,
  // Without a VAT ID the standard wants another identifier (BR-CO-26), so send the tax number.
  isEmpty(data.vatId) ? el('ram:ID', data.taxNumber) : '',
  el('ram:Name', data.name),
  group('ram:DefinedTradeContact',
    el('ram:PersonName', data.contactName),
    group('ram:TelephoneUniversalCommunication', el('ram:CompleteNumber', data.contactPhone)),
    group('ram:EmailURIUniversalCommunication', el('ram:URIID', data.contactEmail))),
  group('ram:PostalTradeAddress',
    el('ram:PostcodeCode', data.postalCode),
    el('ram:LineOne', data.street),
    el('ram:CityName', data.city),
    el('ram:CountryID', data.country)),
  group('ram:URIUniversalCommunication', el('ram:URIID', data.endpointId, ' schemeID="EM"')),
  registration(data.taxNumber, 'FC'),
  registration(data.vatId, 'VA'))

const invoiceLine = (line, index) => group('ram:IncludedSupplyChainTradeLineItem',
  group('ram:AssociatedDocumentLineDocument', el('ram:LineID', line.lineNo ?? index + 1)),
  group('ram:SpecifiedTradeProduct', el('ram:Name', line.description)),
  group('ram:SpecifiedLineTradeAgreement',
    group('ram:NetPriceProductTradePrice', el('ram:ChargeAmount', new Decimal(line.unitPrice).toFixed()))),
  group('ram:SpecifiedLineTradeDelivery',
    el('ram:BilledQuantity', new Decimal(line.quantity).toFixed(), ` unitCode="${escape(line.unitCode)}"`)),
  group('ram:SpecifiedLineTradeSettlement',
    group('ram:ApplicableTradeTax', el('ram:TypeCode', 'VAT'), el('ram:CategoryCode', category(line.vatRate)), percent(line.vatRate)),
    group('ram:SpecifiedTradeSettlementLineMonetarySummation', money('ram:LineTotalAmount', line.netAmount))))

function toCii(invoice, guideline = EN16931) {
  const currency = invoice.currency ?? 'EUR'
  const body = [
    group('rsm:ExchangedDocumentContext',
      group('ram:GuidelineSpecifiedDocumentContextParameter', el('ram:ID', guideline))),
    group('rsm:ExchangedDocument',
      el('ram:ID', invoice.invoiceNo),
      el('ram:TypeCode', invoice.typeCode),
      date('ram:IssueDateTime', invoice.issueDate)),
    group('rsm:SupplyChainTradeTransaction',
      invoice.lines.map(invoiceLine),
      group('ram:ApplicableHeaderTradeAgreement',
        el('ram:BuyerReference', invoice.buyerReference),
        party('ram:SellerTradeParty', invoice.seller),
        party('ram:BuyerTradeParty', invoice.buyer)),
      // The schema wants this element even if it is empty.
      group('ram:ApplicableHeaderTradeDelivery',
        group('ram:ActualDeliverySupplyChainEvent', date('ram:OccurrenceDateTime', invoice.deliveryDate))) || '<ram:ApplicableHeaderTradeDelivery/>',
      group('ram:ApplicableHeaderTradeSettlement',
        el('ram:InvoiceCurrencyCode', currency),
        group('ram:SpecifiedTradeSettlementPaymentMeans',
          el('ram:TypeCode', SEPA_TRANSFER),
          group('ram:PayeePartyCreditorFinancialAccount', el('ram:IBANID', String(invoice.seller.iban).replace(/\s/g, '')))),
        invoice.vatTotals.map(vat => group('ram:ApplicableTradeTax',
          money('ram:CalculatedAmount', vat.vatAmount),
          el('ram:TypeCode', 'VAT'),
          money('ram:BasisAmount', vat.netAmount),
          el('ram:CategoryCode', category(vat.vatRate)),
          percent(vat.vatRate))),
        group('ram:SpecifiedTradePaymentTerms', date('ram:DueDateDateTime', invoice.dueDate)),
        group('ram:SpecifiedTradeSettlementHeaderMonetarySummation',
          money('ram:LineTotalAmount', invoice.netTotal),
          money('ram:TaxBasisTotalAmount', invoice.netTotal),
          money('ram:TaxTotalAmount', invoice.vatTotal, ` currencyID="${currency}"`),
          money('ram:GrandTotalAmount', invoice.grossTotal),
          money('ram:DuePayableAmount', invoice.grossTotal)),
        group('ram:InvoiceReferencedDocument', el('ram:IssuerAssignedID', invoice.precedingInvoiceNo))))
  ]

  return `<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100" xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100" xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  ${body.join('\n  ')}
</rsm:CrossIndustryInvoice>
`
}

module.exports = { toCii, EN16931 }
