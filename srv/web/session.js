// A session is a signed cookie: "data.signature". The server stores nothing.
// Anyone can read the data, but nobody can change it without the secret.
const crypto = require('node:crypto')

const COOKIE = 'session'

/** The secret comes from SESSION_SECRET. Without it, it is derived from the database password. */
function findSecret() {
  const { SESSION_SECRET, DATABASE_URL } = process.env
  if (SESSION_SECRET) return SESSION_SECRET
  if (DATABASE_URL) return crypto.createHash('sha256').update(`session:${DATABASE_URL}`).digest()
  return crypto.randomBytes(32) // in-memory database: a restart loses the data, so it may end sessions too
}
const secret = findSecret()

const sign = data => crypto.createHmac('sha256', secret).update(data).digest('base64url')

function isSignatureValid(data, signature) {
  const [expected, actual] = [Buffer.from(sign(data)), Buffer.from(signature)]
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual)
}

/** user: { id, role, workspace, demo }, hours: how long the session is valid */
function start(res, user, hours) {
  const maxAge = hours * 60 * 60 * 1000
  const data = Buffer.from(JSON.stringify({ ...user, expires: Date.now() + maxAge })).toString('base64url')
  res.cookie(COOKIE, `${data}.${sign(data)}`, {
    httpOnly: true, // scripts cannot read it
    sameSite: 'lax', // other websites cannot use it to change data
    secure: process.env.NODE_ENV === 'production', // only over HTTPS
    maxAge
  })
}

const end = res => res.clearCookie(COOKIE)

/** Returns the user of a request, or null. */
function read(req) {
  const cookie = req.headers.cookie?.split(/;\s*/).find(part => part.startsWith(`${COOKIE}=`))
  const [data, signature] = cookie?.slice(COOKIE.length + 1).split('.') ?? []
  if (!data || !signature || !isSignatureValid(data, signature)) return null
  const user = JSON.parse(Buffer.from(data, 'base64url').toString())
  return user.expires > Date.now() ? user : null
}

module.exports = { start, end, read }
