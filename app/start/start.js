// The start page: language, demo and sign-in.
const FIRST_INVOICE = 'RE-2027-0013' // its only mistake is easy to understand: a missing phone number
const TEXTS = {
  en: { wait: 'One moment …', noAnswer: 'The server did not answer. Please try again in a minute.' },
  de: { wait: 'Einen Moment …', noAnswer: 'Der Server antwortet nicht. Bitte versuchen Sie es in einer Minute noch einmal.' }
}
const byId = id => document.getElementById(id)
const buttons = [...document.querySelectorAll('button')]
let language

function setLanguage(value) {
  language = value
  document.documentElement.lang = value
  for (const element of document.querySelectorAll('main [lang]:not([data-language])')) element.hidden = element.lang !== value
  for (const button of document.querySelectorAll('[data-language]')) button.setAttribute('aria-pressed', button.dataset.language === value)
}

/** Sends a request and shows the error of the server if it fails. Returns true if it worked. */
async function send(path, data = {}) {
  buttons.forEach(button => { button.disabled = true })
  byId('status').textContent = TEXTS[language].wait
  try {
    const response = await fetch(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    })
    const { message } = await response.json()
    byId('status').textContent = response.ok ? '' : message
    return response.ok
  } catch {
    byId('status').textContent = TEXTS[language].noAnswer
    return false
  } finally {
    buttons.forEach(button => { button.disabled = false })
  }
}

const openApp = (hash = '') => location.assign(`/invoices/webapp/index.html?sap-language=${language}${hash}`)

/** Opens the first invoice at once, so that nobody has to search the list for it. */
async function openFirstInvoice() {
  const response = await fetch(`/odata/v4/cockpit/Invoices?$select=ID&$filter=invoiceNo eq '${FIRST_INVOICE}' and IsActiveEntity eq true`)
  const [invoice] = response.ok ? (await response.json()).value : []
  openApp(invoice ? `#/Invoices(ID=${invoice.ID},IsActiveEntity=true)` : '')
}

for (const button of document.querySelectorAll('[data-language]')) {
  button.addEventListener('click', () => setLanguage(button.dataset.language))
}
byId('try').addEventListener('click', async () => { if (await send('/auth/demo', { role: 'clerk' })) openFirstInvoice() })
byId('continue').addEventListener('click', () => openApp())
byId('again').addEventListener('click', async () => {
  if (await send('/auth/demo', { role: 'clerk' }) && await send('/auth/demo/reset')) openFirstInvoice()
})
byId('login').addEventListener('submit', async event => {
  event.preventDefault()
  const { name, password } = Object.fromEntries(new FormData(event.target))
  if (await send('/auth/login', { name, password })) openApp()
})

async function showWhatIsPossible() {
  const { demoAllowed, demo } = await (await fetch('/auth/me')).json()
  byId('demo').hidden = !demoAllowed
  byId('account').open = !demoAllowed
  byId('try').hidden = Boolean(demo)
  byId('continue').hidden = byId('again').hidden = !demo
}

setLanguage(navigator.language.startsWith('de') ? 'de' : 'en')
showWhatIsPossible()
