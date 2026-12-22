// The website: menu, demo, sign-in, and the small invoice on the home page.
const language = document.documentElement.lang
const FIRST_INVOICE = 'RE-2027-0013' // its only mistake is easy to understand: a missing phone number
const TEXTS = {
  en: {
    wait: 'Your demo is starting …', signIn: 'One moment …', resume: 'Continue the demo',
    noAnswer: 'The server did not answer. Please try again in a minute.',
    checking: ['Checking …', 'The app reads every field.'],
    problem: ['Problem found', 'The phone number of the seller contact is missing.'], fix: 'Add the phone number',
    fixed: ['Phone number added', 'Is the invoice correct now?'], again: 'Check again',
    valid: ['No mistakes found', 'Now try it in the real app.'], start: 'Start the demo', stamp: 'Correct'
  },
  de: {
    wait: 'Ihre Demo startet …', signIn: 'Einen Moment …', resume: 'Demo fortsetzen',
    noAnswer: 'Der Server antwortet nicht. Bitte versuchen Sie es in einer Minute noch einmal.',
    checking: ['Prüfung läuft …', 'Die App liest jedes Feld.'],
    problem: ['Fehler gefunden', 'Die Telefonnummer des Ansprechpartners fehlt.'], fix: 'Telefonnummer ergänzen',
    fixed: ['Telefonnummer ergänzt', 'Ist die Rechnung jetzt korrekt?'], again: 'Noch einmal prüfen',
    valid: ['Keine Fehler gefunden', 'Probieren Sie es jetzt in der echten App.'], start: 'Demo starten', stamp: 'Korrekt'
  }
}[language]
const byId = id => document.getElementById(id)
const status = byId('status')
let me = {}

// ---- Demo and sign-in ----------------------------------------------------------------------------

function say(text) {
  status.textContent = text
  status.hidden = !text
}

/** Sends a request and shows the error of the server if it fails. Returns true if it worked. */
async function send(path, data = {}) {
  try {
    const response = await fetch(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    })
    const { message } = await response.json()
    if (!response.ok) say(message)
    return response.ok
  } catch {
    say(TEXTS.noAnswer)
    return false
  }
}

const openApp = (hash = '') => location.assign(`/invoices/webapp/index.html?sap-language=${language}${hash}`)

/** Opens the first invoice at once, so that nobody has to search the list for it. */
async function openFirstInvoice() {
  const response = await fetch(`/odata/v4/cockpit/Invoices?$select=ID&$filter=invoiceNo eq '${FIRST_INVOICE}' and IsActiveEntity eq true`)
  const [invoice] = response.ok ? (await response.json()).value : []
  openApp(invoice ? `#/Invoices(ID=${invoice.ID},IsActiveEntity=true)` : '')
}

async function startDemo({ fromTheBeginning = false } = {}) {
  if (me.demoAllowed === false) return location.assign(`/${language}/sign-in`)
  if (me.role && !fromTheBeginning) return openApp()
  say(TEXTS.wait)
  const isStarted = await send('/auth/demo', { role: 'clerk' }) && (!fromTheBeginning || await send('/auth/demo/reset'))
  if (isStarted) await openFirstInvoice()
}

/** Runs an action and locks the button until it is finished. */
async function runOnce(button, action) {
  button.disabled = true
  await action().finally(() => { button.disabled = false })
}

for (const button of document.querySelectorAll('[data-demo]')) {
  button.addEventListener('click', () => runOnce(button, async () => startDemo()))
}
byId('again')?.addEventListener('click', event => runOnce(event.target, async () => startDemo({ fromTheBeginning: true })))
byId('login')?.addEventListener('submit', event => {
  event.preventDefault()
  const { name, password } = Object.fromEntries(new FormData(event.target))
  say(TEXTS.signIn)
  runOnce(event.submitter, async () => { if (await send('/auth/login', { name, password })) openApp() })
})

async function showWhatIsPossible() {
  me = await (await fetch('/auth/me')).json()
  for (const element of document.querySelectorAll('[data-demo], .demo')) element.hidden = !me.demoAllowed && !me.role
  if (!me.role) return
  for (const button of document.querySelectorAll('[data-demo]')) button.textContent = TEXTS.resume
  if (me.demo && byId('again')) byId('again').hidden = false
}
showWhatIsPossible().catch(() => {}) // a click on the button shows the error

// ---- Menu on small screens -----------------------------------------------------------------------

byId('menu-button').addEventListener('click', event => {
  const isOpen = byId('menu').classList.toggle('open')
  event.target.setAttribute('aria-expanded', isOpen)
})

// ---- The small invoice on the home page: check, fix, check again ---------------------------------

const paper = byId('paper')
if (paper) {
  const rows = [...paper.querySelectorAll('dl div')]
  const phone = byId('phone')
  const action = paper.querySelector('.action')
  const pause = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 160
  const wait = () => new Promise(resolve => setTimeout(resolve, pause))

  const answer = ([title, text], button) => {
    paper.querySelector('.answer strong').textContent = title
    paper.querySelector('.answer span').textContent = text
    if (button) action.textContent = button
  }

  async function check() {
    paper.dataset.step = 1
    answer(TEXTS.checking)
    rows.forEach(row => row.classList.remove('ok', 'wrong'))
    for (const row of rows) {
      await wait()
      row.classList.add(row.querySelector('dd').textContent === '–' ? 'wrong' : 'ok')
    }
    if (phone.textContent === '–') return answer(TEXTS.problem, TEXTS.fix)
    paper.dataset.step = 3
    paper.append(Object.assign(document.createElement('div'), { className: 'stamp', textContent: TEXTS.stamp }))
    answer(TEXTS.valid, me.role ? TEXTS.resume : TEXTS.start)
  }

  async function fix() {
    paper.dataset.step = 2
    phone.parentElement.classList.remove('wrong')
    phone.textContent = '+49 711 123456'
    answer(TEXTS.fixed, TEXTS.again)
  }

  action.addEventListener('click', () => runOnce(action, async () => {
    if (paper.dataset.step === '3') return startDemo()
    return phone.parentElement.classList.contains('wrong') ? fix() : check()
  }))
}
