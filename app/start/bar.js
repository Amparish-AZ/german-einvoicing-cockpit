// The bar above the invoice screens: who is signed in, role, language, sign out.
const language = new URLSearchParams(location.search).get('sap-language') === 'de' ? 'de' : 'en'
const TEXTS = {
  en: { clerk: 'Clerk', auditor: 'Auditor (read only)', switchTo: 'Switch to', language: 'Deutsch', logout: 'Sign out' },
  de: { clerk: 'Sachbearbeitung', auditor: 'Prüfung (nur lesen)', switchTo: 'Wechseln zu', language: 'English', logout: 'Abmelden' }
}
const texts = TEXTS[language]
const byId = id => document.getElementById(id)
const post = (path, data = {}) => fetch(path, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
})

document.documentElement.lang = language
byId('switch-language').textContent = texts.language
byId('switch-language').addEventListener('click', () => {
  const url = new URL(location.href)
  url.searchParams.set('sap-language', language === 'de' ? 'en' : 'de')
  location.assign(url)
})
byId('logout').textContent = texts.logout
byId('logout').addEventListener('click', async () => {
  await post('/auth/logout')
  location.assign('/')
})

async function showUser() {
  const user = await (await fetch('/auth/me')).json()
  if (!user.role) return location.assign('/')
  byId('who').textContent = user.demo ? `Demo: ${texts[user.role]}` : `${user.id}: ${texts[user.role]}`
  if (!user.demo) return
  const other = user.role === 'clerk' ? 'auditor' : 'clerk'
  const button = byId('switch-role')
  button.textContent = `${texts.switchTo} ${texts[other]}`
  button.hidden = false
  button.addEventListener('click', async () => {
    await post('/auth/demo', { role: other })
    location.reload()
  })
}
showUser()
