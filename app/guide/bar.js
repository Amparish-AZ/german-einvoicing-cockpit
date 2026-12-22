// The bar above the invoice screens: who is signed in, role, language, sign out.
const language = new URLSearchParams(location.search).get('sap-language') === 'de' ? 'de' : 'en'
const TEXTS = {
  en: { you: 'You are', clerk: 'Clerk', auditor: 'Auditor (read only)', viewAs: 'View as', language: 'Deutsch', logout: 'Leave' },
  de: { you: 'Ihre Rolle', clerk: 'Sachbearbeitung', auditor: 'Prüfung (nur lesen)', viewAs: 'Ansehen als', language: 'English', logout: 'Verlassen' }
}
const texts = TEXTS[language]
const home = `/${language}/`
const byId = id => document.getElementById(id)
const post = (path, data = {}) => fetch(path, {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data)
})

document.documentElement.lang = language
document.querySelector('.bar a').href = home
// Fingers need larger buttons and fields than a mouse.
if (matchMedia('(pointer: coarse)').matches) document.body.classList.replace('sapUiSizeCompact', 'sapUiSizeCozy')
byId('switch-language').textContent = texts.language
byId('switch-language').addEventListener('click', () => {
  const url = new URL(location.href)
  url.searchParams.set('sap-language', language === 'de' ? 'en' : 'de')
  location.assign(url)
})
byId('logout').textContent = texts.logout
byId('logout').addEventListener('click', async () => {
  await post('/auth/logout')
  location.assign(home)
})

async function showUser() {
  const user = await (await fetch('/auth/me')).json()
  if (!user.role) return location.assign(home)
  byId('who').textContent = `${user.demo ? texts.you : user.id}: ${texts[user.role]}`
  if (!user.demo) return
  const other = user.role === 'clerk' ? 'auditor' : 'clerk'
  const button = byId('switch-role')
  button.textContent = `${texts.viewAs} ${texts[other]}`
  button.hidden = false
  button.addEventListener('click', async () => {
    await post('/auth/demo', { role: other })
    location.reload()
  })
}
showUser()
