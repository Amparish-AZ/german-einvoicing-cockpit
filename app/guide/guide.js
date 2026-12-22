// The guide above the invoice screens. It looks at the open invoice and says what to do next.
// It only reads data and marks buttons. Everything the visitor does happens in the normal screens.
const guideLanguage = new URLSearchParams(location.search).get('sap-language') === 'de' ? 'de' : 'en'
const FIRST = 'RE-2027-0013'

// ---- Texts ---------------------------------------------------------------------------------------

const GUIDE = {
  en: {
    steps: ['Check', 'Fix', 'Export'],
    hide: 'Hide guide', show: 'Show guide', openFirst: `Open invoice ${FIRST}`, download: 'Download the XRechnung', pdf: 'Download as PDF (ZUGFeRD)', list: 'Try another invoice',
    buttons: { check: 'Check', checkAll: 'Check all new invoices', edit: 'Edit', save: 'Save', recalculate: 'Recalculate', export: 'Export' },
    listTitle: 'Choose an invoice',
    listText: 'These are sample invoices. One is correct, and each of the others has a mistake. Click a row to open it.',
    overviewTitle: 'All invoices at a glance',
    overviewText: 'Press "Check all new invoices", and the charts show where the mistakes are. Or click a tile to see its invoices.',
    overviewDoneText: 'Click a bar, a tile or a row to see the invoices behind the number.',
    auditorTitle: 'You are only looking',
    auditorText: 'An auditor can read everything, but change nothing. Switch back to the clerk at the top to work on invoices.',
    newTitle: 'Create a new invoice',
    newText: 'Fill in the fields and add at least one line. Then press "Create" at the bottom.',
    checkTitle: 'Is this invoice correct?',
    checkText: 'Press the blue-framed button "Check" to find out.',
    againTitle: 'Saved. Is it correct now?',
    againText: 'Press "Check" again.',
    problem: count => (count === 1 ? 'The app found a problem' : `The app found ${count} problems`),
    editText: 'Press "Edit" to correct it.',
    recalculateText: 'You do not need to calculate yourself: press "Recalculate".',
    menuText: 'It is in the menu with the three dots.',
    where: 'Where', example: 'for example',
    fillTitle: 'Correct the marked field',
    saveText: 'Then press "Save" at the bottom.',
    exportTitle: 'No mistakes found',
    exportText: 'Press "Export" to create the finished e-invoice.',
    exportWarning: 'The invoice can be exported, but there is a hint:',
    doneTitle: 'Done! You created a valid German e-invoice',
    doneText: 'The XRechnung is made for computers. People can read the PDF too, and it contains the same data. The invoice is now locked.'
  },
  de: {
    steps: ['Prüfen', 'Korrigieren', 'Exportieren'],
    hide: 'Anleitung ausblenden', show: 'Anleitung zeigen', openFirst: `Rechnung ${FIRST} öffnen`, download: 'XRechnung herunterladen', pdf: 'Als PDF herunterladen (ZUGFeRD)', list: 'Andere Rechnung ausprobieren',
    buttons: { check: 'Prüfen', checkAll: 'Alle neuen Rechnungen prüfen', edit: 'Bearbeiten', save: 'Sichern', recalculate: 'Neu berechnen', export: 'Exportieren' },
    listTitle: 'Wählen Sie eine Rechnung',
    listText: 'Das sind Beispielrechnungen. Eine ist korrekt, jede andere enthält einen Fehler. Klicken Sie auf eine Zeile, um sie zu öffnen.',
    overviewTitle: 'Alle Rechnungen auf einen Blick',
    overviewText: 'Drücken Sie auf "Alle neuen Rechnungen prüfen", und die Diagramme zeigen, wo die Fehler sind. Oder klicken Sie auf eine Kachel, um ihre Rechnungen zu sehen.',
    overviewDoneText: 'Klicken Sie auf einen Balken, eine Kachel oder eine Zeile, um die Rechnungen hinter der Zahl zu sehen.',
    auditorTitle: 'Sie sehen nur zu',
    auditorText: 'Die Prüfung darf alles lesen, aber nichts ändern. Wechseln Sie oben zurück zur Sachbearbeitung, um Rechnungen zu bearbeiten.',
    newTitle: 'Neue Rechnung anlegen',
    newText: 'Füllen Sie die Felder aus und fügen Sie mindestens eine Position hinzu. Drücken Sie dann unten auf "Anlegen".',
    checkTitle: 'Ist diese Rechnung korrekt?',
    checkText: 'Drücken Sie auf den blau umrandeten Knopf "Prüfen", um es herauszufinden.',
    againTitle: 'Gespeichert. Ist sie jetzt korrekt?',
    againText: 'Drücken Sie noch einmal auf "Prüfen".',
    problem: count => (count === 1 ? 'Die App hat ein Problem gefunden' : `Die App hat ${count} Probleme gefunden`),
    editText: 'Drücken Sie auf "Bearbeiten", um es zu beheben.',
    recalculateText: 'Sie müssen nicht selbst rechnen: Drücken Sie auf "Neu berechnen".',
    menuText: 'Der Knopf ist im Menü mit den drei Punkten.',
    where: 'Wo', example: 'zum Beispiel',
    fillTitle: 'Korrigieren Sie das markierte Feld',
    saveText: 'Drücken Sie dann unten auf "Sichern".',
    exportTitle: 'Keine Fehler gefunden',
    exportText: 'Drücken Sie auf "Exportieren", um die fertige E-Rechnung zu erstellen.',
    exportWarning: 'Die Rechnung kann exportiert werden, es gibt aber einen Hinweis:',
    doneTitle: 'Geschafft! Sie haben eine gültige deutsche E-Rechnung erstellt',
    doneText: 'Die XRechnung ist für Computer. Das PDF können auch Menschen lesen, und es enthält dieselben Daten. Die Rechnung ist jetzt gesperrt.'
  }
}[guideLanguage]

// Field code of a message -> [property on the screen, place in English, place in German, example]
const FIELDS = {
  'BT-1': ['invoiceNo', 'General, Invoice Number', 'Allgemein, Rechnungsnummer', 'RE-2027-0100'],
  'BT-2': ['issueDate', 'General, Issue Date', 'Allgemein, Rechnungsdatum'],
  'BT-9': ['dueDate', 'General, Due Date', 'Allgemein, Fälligkeitsdatum'],
  'BT-10': ['buyerReference', 'General, Buyer Reference', 'Allgemein, Käuferreferenz', 'PO-4711'],
  'BG-3': ['precedingInvoiceNo', 'General, Original Invoice Number', 'Allgemein, Ursprüngliche Rechnungsnummer', 'RE-2027-0001'],
  'BT-72': ['deliveryDate', 'General, Delivery Date', 'Allgemein, Lieferdatum'],
  'BT-27': ['seller_name', 'Seller, Name', 'Verkäufer, Name', 'Muster Maschinen GmbH'],
  'BT-31': ['seller_vatId', 'Seller, VAT ID', 'Verkäufer, USt-IdNr.', 'DE123456789'],
  'BT-34': ['seller_endpointId', 'Seller, E-Mail for Invoices', 'Verkäufer, E-Mail für Rechnungen', 'rechnung@muster-maschinen.example'],
  'BT-35': ['seller_street', 'Seller, Street', 'Verkäufer, Straße', 'Musterstrasse 1'],
  'BT-37': ['seller_city', 'Seller, City', 'Verkäufer, Ort', 'Stuttgart'],
  'BT-38': ['seller_postalCode', 'Seller, Postcode', 'Verkäufer, Postleitzahl', '70173'],
  'BT-40': ['buyer_country', 'Seller and Buyer, Country', 'Verkäufer und Käufer, Land', 'DE'],
  'BG-6': ['seller_contactName', 'Contact and Payment, all contact fields', 'Kontakt und Zahlung, alle Kontaktfelder', 'Erika Mustermann'],
  'BT-41': ['seller_contactName', 'Contact and Payment, Contact Person', 'Kontakt und Zahlung, Ansprechpartner', 'Erika Mustermann'],
  'BT-42': ['seller_contactPhone', 'Contact and Payment, Phone', 'Kontakt und Zahlung, Telefon', '+49 711 123456'],
  'BT-43': ['seller_contactEmail', 'Contact and Payment, E-Mail', 'Kontakt und Zahlung, E-Mail', 'info@muster-maschinen.example'],
  'BG-16': ['seller_iban', 'Contact and Payment, IBAN', 'Kontakt und Zahlung, IBAN', 'DE02120300000000202051'],
  'BT-84': ['seller_iban', 'Contact and Payment, IBAN', 'Kontakt und Zahlung, IBAN', 'DE02120300000000202051'],
  'BT-44': ['buyer_name', 'Buyer, Name', 'Käufer, Name', 'Beispiel Handel AG'],
  'BT-48': ['buyer_vatId', 'Buyer, VAT ID', 'Käufer, USt-IdNr.', 'DE123456789'],
  'BT-49': ['buyer_endpointId', 'Buyer, E-Mail for Invoices', 'Käufer, E-Mail für Rechnungen', 'eingang@beispiel-handel.example'],
  'BT-50': ['buyer_street', 'Buyer, Street', 'Käufer, Straße', 'Beispielweg 2'],
  'BT-52': ['buyer_city', 'Buyer, City', 'Käufer, Ort', 'Hamburg'],
  'BT-53': ['buyer_postalCode', 'Buyer, Postcode', 'Käufer, Postleitzahl', '20095'],
  'BG-25': [null, 'Lines', 'Positionen'],
  'BT-129': ['quantity', 'Lines, Quantity', 'Positionen, Menge', '1'],
  'BT-146': ['unitPrice', 'Lines, Unit Price', 'Positionen, Einzelpreis', '100'],
  'BT-152': ['vatRate', 'Lines, VAT Rate', 'Positionen, Steuersatz', '19'],
  'BT-153': ['description', 'Lines, Description', 'Positionen, Bezeichnung', 'Kugellager']
}
// Wrong amounts: the "Recalculate" button repairs them.
const AMOUNTS = ['BT-106', 'BT-110', 'BT-112', 'BT-116', 'BT-117', 'BT-119', 'BT-131']

// ---- What to do next -----------------------------------------------------------------------------

/** Returns { step, title, text, button, field, links } for the current screen. */
function nextStep({ user, invoice, isEditing, isList, isOverview, newInvoices }) {
  if (isOverview && user.role === 'clerk' && newInvoices) return { title: GUIDE.overviewTitle, text: GUIDE.overviewText, button: 'checkAll' }
  if (isOverview) return { title: GUIDE.overviewTitle, text: GUIDE.overviewDoneText }
  if (user.role === 'auditor') return { title: GUIDE.auditorTitle, text: GUIDE.auditorText }
  if (isList) return { title: GUIDE.listTitle, text: GUIDE.listText, links: ['first'] }
  if (!invoice) return { title: GUIDE.newTitle, text: GUIDE.newText }

  const [message] = invoice.messages
  const text = message?.[guideLanguage === 'de' ? 'textDe' : 'textEn']
  const [field, placeEn, placeDe, example] = FIELDS[message?.field] ?? []
  const place = guideLanguage === 'de' ? placeDe : placeEn
  const where = place ? `${GUIDE.where}: ${place}${example ? ` (${GUIDE.example} ${example})` : ''}.` : ''

  if (isEditing) {
    return message
      ? { step: 1, title: GUIDE.fillTitle, text: `${text} ${where} ${GUIDE.saveText}`, button: 'save', field }
      : { step: 1, title: GUIDE.newTitle, text: GUIDE.saveText, button: 'save' }
  }
  if (invoice.status_code === 'EXPORTED') return { step: 3, title: GUIDE.doneTitle, text: GUIDE.doneText, links: invoice.pdfFileName ? ['download', 'pdf', 'list'] : ['download', 'list'] }
  if (invoice.status_code === 'READY') {
    return { step: 2, title: GUIDE.exportTitle, text: `${message ? `${GUIDE.exportWarning} ${text} ` : ''}${GUIDE.exportText}`, button: 'export' }
  }
  if (invoice.status_code === 'ERROR') {
    const isAmount = AMOUNTS.includes(message?.field)
    return {
      step: 1,
      title: GUIDE.problem(invoice.messages.length),
      text: isAmount ? `${text} ${GUIDE.recalculateText}` : `${text} ${GUIDE.editText}`,
      button: isAmount ? 'recalculate' : 'edit'
    }
  }
  const wasChanged = ['CHANGED', 'CALCULATED'].includes(invoice.history[0]?.event_code)
  return wasChanged
    ? { step: 1, title: GUIDE.againTitle, text: GUIDE.againText, button: 'check' }
    : { step: 0, title: GUIDE.checkTitle, text: GUIDE.checkText, button: 'check' }
}

// ---- Show it -------------------------------------------------------------------------------------

const box = document.getElementById('guide')
const toggle = document.getElementById('toggle-guide')
let current = {}
// Small screens hide buttons in a menu with three dots. Then this sentence says so.
const menuHint = Object.assign(document.createElement('span'), { textContent: ` ${GUIDE.menuText}`, hidden: true })
let user

const create = (tag, text, className = '') => Object.assign(document.createElement(tag), { textContent: text, className })

function link(kind, ID) {
  const element = create('a', { first: GUIDE.openFirst, download: GUIDE.download, pdf: GUIDE.pdf, list: GUIDE.list }[kind])
  if (kind === 'download') element.href = `/odata/v4/cockpit/Invoices(ID=${ID},IsActiveEntity=true)/xmlFile`
  else if (kind === 'pdf') element.href = `/odata/v4/cockpit/Invoices(ID=${ID},IsActiveEntity=true)/pdfFile`
  else if (kind === 'list') element.href = '#/'
  else {
    element.href = '#/'
    element.addEventListener('click', async event => {
      event.preventDefault()
      const { value } = await read(`Invoices?$select=ID&$filter=invoiceNo eq '${FIRST}' and IsActiveEntity eq true`)
      if (value.length) location.hash = `#/Invoices(ID=${value[0].ID},IsActiveEntity=true)`
    })
  }
  return element
}

function show(next, ID) {
  // Same content: do not touch the page, so that screen readers do not read it again.
  if (JSON.stringify(next) === JSON.stringify(current)) return
  current = next
  const steps = create('ol', '', 'progress')
  if (next.step !== undefined) {
    steps.append(...GUIDE.steps.map((name, index) => {
      const item = create('li', name, index < next.step ? 'done' : index === next.step ? 'now' : '')
      if (index === next.step) item.setAttribute('aria-current', 'step')
      return item
    }))
  }
  const text = create('div', '', 'text')
  text.append(create('strong', next.title), create('span', next.text), menuHint)
  const links = create('div', '', 'links')
  links.append(...(next.links ?? []).map(kind => link(kind, ID)))
  box.replaceChildren(steps, text, links)
}

const read = async path => (await fetch(`/odata/v4/cockpit/${path}`)).json()

async function refresh() {
  user ??= await (await fetch('/auth/me')).json()
  if (!user.role) return
  const [, ID, active] = location.hash.match(/Invoices\(ID=([\w-]+),IsActiveEntity=(true|false)/) ?? []
  const isOverview = location.hash.startsWith('#/Overview')
  const newInvoices = isOverview ? await (await fetch("/odata/v4/cockpit/Invoices/$count?$filter=status_code eq 'NEW'")).json() : 0
  let invoice = null
  if (ID) {
    const data = await read(`Invoices(ID=${ID},IsActiveEntity=true)?$select=status_code,pdfFileName` +
      '&$expand=messages($orderby=position),history($orderby=at desc,position;$top=1)')
    if (!data.error) invoice = data
  }
  show(nextStep({ user, invoice, isEditing: active === 'false', isList: !ID, isOverview, newInvoices }), ID)
}

let timer
function refreshSoon() {
  clearTimeout(timer)
  timer = setTimeout(() => refresh().catch(() => {}), 300)
}

const findVisible = (selector, matches = () => true) =>
  [...document.querySelectorAll(selector)].find(element => element.getClientRects().length > 0 && matches(element))

/** Marks the button and the field of the current step. The screens redraw often, so this runs again and again. */
function mark() {
  const name = !box.hidden && GUIDE.buttons[current.button]
  // An open menu lies outside the screens, in SAPUI5's own area for popups.
  const button = name && findVisible('.screens button, #sap-ui-static button', element => element.textContent.trim().replace(/ \(\d+\)$/, '') === name)
  const menu = name && !button && findVisible('.screens .sapUxAPObjectPageHeaderContent button[id$="overflowButton"], .screens .sapFDynamicPageTitle button[id$="overflowButton"]')
  const input = !box.hidden && current.field && findVisible(`.screens input[id*="${current.field}"]`)
  // The frame goes around the whole field, because the field cuts off what is drawn around its inner input.
  const field = input && (input.closest('.sapMInputBase') ?? input)

  menuHint.hidden = !menu
  const wanted = [button, menu, field].filter(Boolean)
  for (const element of document.querySelectorAll('.guide-mark')) {
    if (!wanted.includes(element)) element.classList.remove('guide-mark')
  }
  if (field && !field.dataset.guideSeen) {
    field.scrollIntoView({ block: 'center' })
    field.dataset.guideSeen = 'yes'
  }
  wanted.forEach(element => element.classList.add('guide-mark'))
}

function setVisible(isVisible) {
  box.hidden = !isVisible
  toggle.textContent = isVisible ? GUIDE.hide : GUIDE.show
  localStorage.setItem('guide', isVisible ? 'on' : 'off')
}

toggle.addEventListener('click', () => setVisible(box.hidden))
setVisible(localStorage.getItem('guide') !== 'off')
window.addEventListener('hashchange', refreshSoon)
// The screens load and save data with "$batch" requests. After each one, something may have changed.
new PerformanceObserver(list => {
  if (list.getEntries().some(entry => entry.name.includes('$batch'))) refreshSoon()
}).observe({ type: 'resource' })
setInterval(mark, 400)
refreshSoon()
