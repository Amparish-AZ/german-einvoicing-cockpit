// Rules of the form "this field must be filled". One row per rule keeps them easy to read.
const isEmpty = value => value === null || value === undefined || String(value).trim() === ''

const required = (id, field, read, textEn, textDe) => ({
  id, severity: 'E',
  check: invoice => (isEmpty(read(invoice)) ? [{ field, textEn, textDe }] : [])
})

const contactIsMissing = ({ seller }) =>
  isEmpty(seller.contactName) && isEmpty(seller.contactPhone) && isEmpty(seller.contactEmail)

/** Official rule: if the whole contact is missing, only BR-DE-2 is reported. */
const requiredContact = (id, field, read, textEn, textDe) => {
  const rule = required(id, field, read, textEn, textDe)
  return { ...rule, check: invoice => (contactIsMissing(invoice) ? [] : rule.check(invoice)) }
}

module.exports = [
  required('BR-03', 'BT-2', i => i.issueDate,
    'The issue date is missing. Enter the date of the invoice.',
    'Das Rechnungsdatum fehlt. Tragen Sie das Ausstellungsdatum ein.'),
  required('BR-CO-25', 'BT-9', i => i.dueDate,
    'The due date is missing. Enter the date the payment is due.',
    'Das Fälligkeitsdatum fehlt. Tragen Sie ein, bis wann zu zahlen ist.'),
  required('BR-DE-15', 'BT-10', i => i.buyerReference,
    'The buyer reference is missing. Enter the order number or the reference the buyer gave you.',
    'Die Käuferreferenz fehlt. Tragen Sie die Bestellnummer oder die Referenz des Käufers ein.'),
  required('BR-DE-1', 'BG-16', i => i.seller.iban,
    'The payment details are missing. Enter the IBAN of the seller.',
    'Die Zahlungsangaben fehlen. Tragen Sie die IBAN des Verkäufers ein.'),

  required('BR-06', 'BT-27', i => i.seller.name,
    'The seller name is missing. Enter the full company name.',
    'Der Name des Verkäufers fehlt. Tragen Sie den vollständigen Firmennamen ein.'),
  required('BR-DE-3', 'BT-37', i => i.seller.city,
    'The seller city is missing. Enter the city.',
    'Der Ort des Verkäufers fehlt. Tragen Sie den Ort ein.'),
  required('BR-DE-4', 'BT-38', i => i.seller.postalCode,
    'The seller postcode is missing. Enter the postcode.',
    'Die Postleitzahl des Verkäufers fehlt. Tragen Sie die Postleitzahl ein.'),
  required('PEPPOL-EN16931-R020', 'BT-34', i => i.seller.endpointId,
    'The electronic address of the seller is missing. Enter the e-mail address used for invoices.',
    'Die elektronische Adresse des Verkäufers fehlt. Tragen Sie die E-Mail-Adresse für Rechnungen ein.'),
  required('BR-DE-16', 'BT-31', i => (isEmpty(i.seller.vatId) ? i.seller.taxNumber : i.seller.vatId),
    'The seller has no VAT ID and no tax number. Enter at least one of them.',
    'USt-IdNr. und Steuernummer des Verkäufers fehlen. Tragen Sie mindestens eine davon ein.'),

  { id: 'BR-DE-2', severity: 'E',
    check: invoice => (contactIsMissing(invoice) ? [{ field: 'BG-6',
      textEn: 'The seller contact is missing. Enter name, phone and e-mail of a contact person.',
      textDe: 'Der Ansprechpartner des Verkäufers fehlt. Tragen Sie Name, Telefon und E-Mail ein.' }] : []) },
  requiredContact('BR-DE-5', 'BT-41', i => i.seller.contactName,
    'The name of the seller contact is missing. Enter a person or department.',
    'Der Name des Ansprechpartners fehlt. Tragen Sie eine Person oder Abteilung ein.'),
  requiredContact('BR-DE-6', 'BT-42', i => i.seller.contactPhone,
    'The phone number of the seller contact is missing. Enter a phone number.',
    'Die Telefonnummer des Ansprechpartners fehlt. Tragen Sie eine Telefonnummer ein.'),
  requiredContact('BR-DE-7', 'BT-43', i => i.seller.contactEmail,
    'The e-mail address of the seller contact is missing. Enter an e-mail address.',
    'Die E-Mail-Adresse des Ansprechpartners fehlt. Tragen Sie eine E-Mail-Adresse ein.'),

  required('BR-07', 'BT-44', i => i.buyer.name,
    'The buyer name is missing. Enter the full company name.',
    'Der Name des Käufers fehlt. Tragen Sie den vollständigen Firmennamen ein.'),
  required('BR-DE-8', 'BT-52', i => i.buyer.city,
    'The buyer city is missing. Enter the city.',
    'Der Ort des Käufers fehlt. Tragen Sie den Ort ein.'),
  required('BR-DE-9', 'BT-53', i => i.buyer.postalCode,
    'The buyer postcode is missing. Enter the postcode.',
    'Die Postleitzahl des Käufers fehlt. Tragen Sie die Postleitzahl ein.'),
  required('PEPPOL-EN16931-R010', 'BT-49', i => i.buyer.endpointId,
    'The electronic address of the buyer is missing. Enter the e-mail address that receives invoices.',
    'Die elektronische Adresse des Käufers fehlt. Tragen Sie die E-Mail-Adresse für den Rechnungseingang ein.')
]

module.exports.isEmpty = isEmpty
