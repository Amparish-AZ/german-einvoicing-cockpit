// Tests who may see and change what. Every request here is one an attacker could send.
const { test } = require('node:test')
const assert = require('node:assert/strict')
const cds = require('@sap/cds')
const passwords = require('../srv/web/passwords')

const { axios } = cds.test(__dirname + '/..')
axios.defaults.validateStatus = () => true

const API = '/odata/v4/cockpit'
const one = (ID, active = true) => `${API}/Invoices(ID=${ID},IsActiveEntity=${active})`
const cookieOf = response => response.headers.getSetCookie()[0].split(';')[0]

/** Returns a function that sends requests with this cookie. */
const as = cookie => (method, url, data) => axios.request({ method: method.toUpperCase(), url, data, headers: { cookie } })
const demo = async (role, cookie = '') => cookieOf(await as(cookie)('post', '/auth/demo', { role }))

const users = {}
let invoice, line // both belong to Anna

test('two visitors get separate workspaces, and Anna can switch her role', async () => {
  const anna = await demo('clerk')
  users.anna = as(anna)
  users.annaAsAuditor = as(await demo('auditor', anna))
  users.ben = as(await demo('clerk'))
  invoice = (await users.anna('get', `${API}/Invoices?$filter=invoiceNo eq 'RE-2027-0001'`)).data.value[0]
  line = (await users.anna('get', `${one(invoice.ID)}/lines`)).data.value[0]
  assert.equal((await users.annaAsAuditor('get', one(invoice.ID))).status, 200, 'same workspace')
})

test('without a session every request is refused', async () => {
  const nobody = as('')
  for (const path of ['', '/$metadata', '/Invoices', '/InvoiceLines', '/Messages', '/History', '/Units']) {
    assert.equal((await nobody('get', API + path)).status, 401, path)
  }
  assert.equal((await nobody('post', `${API}/importXRechnung`, { xml: '<a/>' })).status, 401)
  assert.equal(new URL((await nobody('get', '/invoices/webapp/index.html')).url).pathname, '/en/', 'the screens lead to the home page')
})

test('a changed or expired cookie is refused', async () => {
  const [data, signature] = (await demo('auditor')).replace('session=', '').split('.')
  const user = JSON.parse(Buffer.from(data, 'base64url'))
  const forged = Buffer.from(JSON.stringify({ ...user, role: 'clerk' })).toString('base64url')
  for (const cookie of [`${forged}.${signature}`, `${data}.`, data, `${data}.x`, '.', 'x']) {
    assert.equal((await as(`session=${cookie}`)('get', `${API}/Invoices`)).status, 401, cookie)
  }
})

test('Ben cannot read anything of Anna', async () => {
  const { ben, anna } = users
  await anna('post', `${one(invoice.ID)}/CockpitService.validate`, {})
  for (const path of [
    one(invoice.ID), `${one(invoice.ID)}/lines`, `${one(invoice.ID)}/history`, `${one(invoice.ID)}/xmlFile/$value`,
    `${API}/InvoiceLines(ID=${line.ID},IsActiveEntity=true)`, `${API}/InvoiceLines(ID=${line.ID},IsActiveEntity=true)/invoice`
  ]) {
    const { status, data } = await ben('get', path)
    assert.ok(status >= 400 || status === 204 || data.value?.length === 0, `${path}: ${status} ${JSON.stringify(data)}`)
  }
  for (const list of ['InvoiceLines', 'VatTotals', 'Messages', 'History']) {
    const rows = (await ben('get', `${API}/${list}?$select=invoice_ID`)).data.value
    assert.ok(rows.every(row => row.invoice_ID !== invoice.ID), list)
  }
  assert.ok((await ben('get', `${API}/InvoiceLines`)).data.value.length > 0, 'Ben still sees his own lines')
  assert.equal((await ben('get', `${API}/Invoices`)).data.value.length, 17)
})

test('Ben cannot change anything of Anna', async () => {
  const { ben, anna } = users
  const before = (await anna('get', one(invoice.ID))).data
  const attempts = [
    ['patch', one(invoice.ID), { buyerReference: 'hacked' }],
    ['delete', one(invoice.ID)],
    ['post', `${one(invoice.ID)}/CockpitService.draftEdit`, { PreserveChanges: false }],
    ['patch', `${API}/InvoiceLines(ID=${line.ID},IsActiveEntity=true)`, { quantity: 99 }],
    ['delete', `${API}/InvoiceLines(ID=${line.ID},IsActiveEntity=true)`],
    ...['validate', 'recalculate', 'exportXml', 'createCorrection'].map(action =>
      ['post', `${one(invoice.ID)}/CockpitService.${action}`, {}])
  ]
  for (const [method, url, data] of attempts) {
    const { status } = await ben(method, url, data)
    assert.ok(status >= 400 && status < 500, `${method} ${url}: ${status}`)
  }
  assert.deepEqual((await anna('get', one(invoice.ID))).data, before)
})

test('Ben cannot read, change or save a draft of Anna', async () => {
  const { ben, anna } = users
  await anna('post', `${one(invoice.ID)}/CockpitService.draftEdit`, { PreserveChanges: false })
  const draft = one(invoice.ID, false)
  for (const [method, url, data] of [
    ['get', draft], ['patch', draft, { buyerReference: 'hacked' }], ['delete', draft],
    ['post', `${draft}/CockpitService.draftActivate`, {}],
    ['post', `${draft}/lines`, { description: 'hacked' }],
    ['patch', `${API}/InvoiceLines(ID=${line.ID},IsActiveEntity=false)`, { description: 'hacked' }],
    ['delete', `${API}/InvoiceLines(ID=${line.ID},IsActiveEntity=false)`]
  ]) {
    const { status } = await ben(method, url, data)
    assert.ok(status >= 400 && status < 500, `${method} ${url}: ${status}`)
  }
  const texts = JSON.stringify([
    (await ben('get', `${API}/Invoices?$filter=IsActiveEntity eq false`)).data,
    (await ben('get', `${API}/InvoiceLines?$filter=IsActiveEntity eq false`)).data
  ])
  assert.ok(!texts.includes(invoice.ID), 'the draft is not in any list')
  assert.equal((await anna('get', `${draft}/lines`)).data.value.length, 2)
  assert.equal((await anna('post', `${draft}/CockpitService.draftActivate`, {})).status, 200)
})

test('Ben cannot put an invoice into the workspace of Anna', async () => {
  const { ben, anna } = users
  const mine = (await ben('get', `${API}/Invoices?$filter=invoiceNo eq 'RE-2027-0002'`)).data.value[0]
  await ben('patch', one(mine.ID), { workspace: invoice.workspace })
  await ben('post', `${API}/Invoices`, { workspace: invoice.workspace, IsActiveEntity: true, invoiceNo: 'X' })
  assert.equal((await anna('get', `${API}/Invoices`)).data.value.length, 17)
})

test('an auditor can read everything and change nothing', async () => {
  const { annaAsAuditor: auditor, anna } = users
  const seen = (await auditor('get', `${one(invoice.ID)}?$expand=lines,history,messages`)).data
  assert.deepEqual([seen.canCheck, seen.canExport, seen.canCorrect, seen.isLocked], [false, false, false, true])
  assert.ok(seen.lines.length && seen.history.length)
  assert.equal((await auditor('get', `${API}/Me`)).data.readOnly, true)
  for (const [method, url, data] of [
    ['patch', one(invoice.ID), { buyerReference: 'changed' }], ['delete', one(invoice.ID)],
    ['post', `${API}/Invoices`, {}], ['post', `${API}/InvoiceLines`, {}],
    ['post', `${API}/importXRechnung`, { xml: '<a/>' }],
    ['post', `${API}/importZugferd`, { pdf: '' }],
    ...['draftEdit', 'validate', 'recalculate', 'exportXml', 'createCorrection'].map(action =>
      ['post', `${one(invoice.ID)}/CockpitService.${action}`, {}])
  ]) assert.equal((await auditor(method, url, data)).status, 403, `${method} ${url}`)
  assert.equal((await anna('get', one(invoice.ID))).data.buyerReference, 'PO-4711')
})

test('accounts and workspaces are not published', async () => {
  for (const name of ['Users', 'Workspaces', 'DraftAdministrativeData']) {
    const { status, data } = await users.anna('get', `${API}/${name}`)
    assert.ok(status >= 400 || !data.value.some(row => row.passwordHash), `${name}: ${status}`)
  }
  assert.ok(!(await users.anna('get', `${API}/$metadata`)).data.includes('passwordHash'))
  const others = (await users.ben('get', `${API}/DraftAdministrativeData`)).data.value ?? []
  assert.ok(others.every(row => !row.CreatedByUser?.includes(invoice.workspace.slice(0, 8))), 'names of other users stay hidden')
})

test('an account needs the right password, and guessing is slowed down', async () => {
  const workspace_ID = cds.utils.uuid()
  await cds.ql.INSERT.into('einvoicing.Workspaces').entries({ ID: workspace_ID, demo: false })
  await cds.ql.INSERT.into('einvoicing.Users')
    .entries({ name: 'carla', role: 'clerk', workspace_ID, passwordHash: await passwords.hash('correct horse battery') })
  const login = (name, password) => as('')('post', '/auth/login', { name, password })

  const response = await login('carla', 'correct horse battery')
  assert.equal(response.status, 200)
  assert.match(response.headers.getSetCookie()[0], /HttpOnly; SameSite=Lax/)
  const carla = as(cookieOf(response))
  assert.equal((await carla('get', `${API}/Invoices`)).data.value.length, 0, 'a real workspace starts empty')
  assert.equal((await carla('post', '/auth/demo/reset', {})).status, 401, 'a real workspace cannot be reset')

  assert.equal((await login({ '!=': '' }, 'x')).status, 400)
  const answers = []
  for (let attempt = 0; attempt < 12; attempt++) answers.push((await login(attempt % 2 ? 'carla' : 'nobody', 'wrong')).status)
  assert.deepEqual([...new Set(answers)], [401, 429])
})

test('pages are sent with security headers', async () => {
  const { headers } = await as('')('get', '/')
  assert.match(headers['content-security-policy'], /script-src 'self' https:\/\/ui5\.sap\.com 'unsafe-eval';/)
  assert.equal(headers['x-content-type-options'], 'nosniff')
  assert.equal(headers['x-powered-by'], undefined)
})

test('the overview shows only the own workspace, and only a clerk can check', async () => {
  const count = async user => (await user('get', `${API}/StatusFigures`)).data.value.reduce((sum, row) => sum + row.invoices, 0)
  const own = async user => (await user('get', `${API}/Invoices/$count`)).data
  assert.equal(await count(users.anna), Number(await own(users.anna)))
  assert.equal(await count(users.annaAsAuditor), await count(users.anna))
  assert.equal((await users.annaAsAuditor('post', `${API}/checkAllNew`, {})).status, 403)

  const before = (await users.ben('get', `${API}/AreaFigures`)).data.value
  assert.equal((await users.anna('post', `${API}/checkAllNew`, {})).status, 200)
  assert.ok((await users.anna('get', `${API}/AreaFigures`)).data.value.length > 0)
  assert.deepEqual((await users.ben('get', `${API}/AreaFigures`)).data.value, before, 'nothing changed for Ben')
  for (const name of ['StatusFigures', 'AreaFigures']) assert.equal((await as('')('get', `${API}/${name}`)).status, 401)
})

test('the website answers in both languages', async () => {
  const visitor = as('')
  const { rules } = require('../srv/lib/rule-engine')
  for (const page of ['', 'why', 'how-it-works', 'features', 'about', 'sign-in']) {
    for (const language of ['en', 'de']) {
      const { status, data } = await visitor('get', `/${language}/${page}`)
      assert.equal(status, 200, `${language}/${page}`)
      assert.match(data, new RegExp(`<html lang="${language}">`))
      assert.doesNotMatch(data, /{{/, 'every placeholder is filled')
    }
  }
  assert.match((await visitor('get', '/en/features')).data, new RegExp(`<strong>${rules.length}</strong>`))
  assert.equal((await visitor('get', '/en/unknown')).status, 404)
})

test('demo data is deleted after seven days, real data never', async () => {
  const { SELECT, UPDATE } = cds.ql
  const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString()
  const ben = (await users.ben('get', `${API}/Invoices?$top=1`)).data.value[0].workspace
  const real = (await SELECT.one.from('einvoicing.Workspaces').where({ demo: false })).ID
  await UPDATE('einvoicing.Workspaces').with({ createdAt: eightDaysAgo }).where({ ID: { in: [ben, real] } })
  await require('../srv/web/workspaces').removeOldDemos()

  assert.equal((await users.ben('get', `${API}/Invoices`)).status, 401)
  for (const table of ['Invoices', 'History']) {
    assert.equal(await SELECT.one.from(`einvoicing.${table}`).where({ workspace: ben }), undefined, table)
  }
  assert.equal((await users.anna('get', `${API}/Invoices`)).data.value.length, 17)
  assert.ok(await SELECT.one.from('einvoicing.Workspaces').where({ ID: real }))
})
