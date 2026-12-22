// The buttons of the start page.
const status = document.getElementById('status')
const buttons = [...document.querySelectorAll('button')]
const openApp = language => location.assign(`/invoices/webapp/index.html?sap-language=${language}`)

/** Sends a request and shows the error of the server if it fails. Returns true if it worked. */
async function send(path, data) {
  buttons.forEach(button => { button.disabled = true })
  status.textContent = 'One moment …'
  try {
    const response = await fetch(path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
    })
    const { message } = await response.json()
    status.textContent = response.ok ? '' : message
    return response.ok
  } catch {
    status.textContent = 'The server did not answer. Please try again in a minute.'
    return false
  } finally {
    buttons.forEach(button => { button.disabled = false })
  }
}

for (const button of document.querySelectorAll('[data-role]')) {
  button.addEventListener('click', async () => {
    if (await send('/auth/demo', { role: button.dataset.role })) openApp(button.dataset.language)
  })
}

document.getElementById('reset').addEventListener('click', async () => {
  if (await send('/auth/demo/reset', {})) status.textContent = 'Done. Your 17 sample invoices are fresh.'
})

document.getElementById('login').addEventListener('submit', async event => {
  event.preventDefault()
  const { name, password } = Object.fromEntries(new FormData(event.target))
  if (await send('/auth/login', { name, password })) openApp(navigator.language.startsWith('de') ? 'de' : 'en')
})

async function showWhatIsPossible() {
  const { demoAllowed, demo } = await (await fetch('/auth/me')).json()
  document.getElementById('demo').hidden = !demoAllowed
  document.getElementById('fresh').hidden = !demo
}
showWhatIsPossible()
