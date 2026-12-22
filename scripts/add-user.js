// Creates an account or changes its password. Accounts need a permanent database, so set DATABASE_URL first.
// Usage: npm run add-user -- <name> <clerk|auditor> [name of a colleague to share the workspace with]
const readline = require('node:readline/promises')
const cds = require('@sap/cds')

async function main() {
  const [name, role, colleague] = process.argv.slice(2)
  if (!name || !['clerk', 'auditor'].includes(role)) throw new Error('Usage: npm run add-user -- <name> <clerk|auditor> [colleague]')
  if (!process.env.DATABASE_URL) throw new Error('Set DATABASE_URL first. Without it, the account would be gone at once.')

  const input = readline.createInterface({ input: process.stdin, output: process.stdout })
  const password = await input.question(`Password for ${name} (at least 12 characters): `)
  input.close()
  if (password.length < 12) throw new Error('The password is too short.')

  require('../srv/web/database').usePostgres()
  cds.model = cds.compile.for.nodejs(await cds.load('*'))
  cds.db = await cds.connect.to('db')
  await cds.deploy('*').to(cds.db) // creates the tables if the app never ran on this database
  const { SELECT, INSERT, UPSERT } = cds.ql
  const passwordHash = await require('../srv/web/passwords').hash(password)

  await cds.tx(async () => {
    const [existing, partner] = await Promise.all([name, colleague ?? ''].map(user =>
      SELECT.one.from('einvoicing.Users').where({ name: user })))
    if (colleague && !partner) throw new Error(`There is no account "${colleague}".`)
    let workspace_ID = partner?.workspace_ID ?? existing?.workspace_ID
    if (!workspace_ID) {
      workspace_ID = cds.utils.uuid()
      await INSERT.into('einvoicing.Workspaces').entries({ ID: workspace_ID, demo: false, createdAt: new Date().toISOString() })
    }
    await UPSERT.into('einvoicing.Users').entries({ name, role, passwordHash, workspace_ID })
  })
  console.log(`Account "${name}" is ready.`)
}

main().then(() => process.exit(0), error => {
  console.error(error.message)
  process.exit(1)
})
