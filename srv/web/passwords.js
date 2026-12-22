// Passwords are never stored, only a slow hash of them.
const crypto = require('node:crypto')
const { promisify } = require('node:util')

const scrypt = promisify(crypto.scrypt)
const LENGTH = 32

async function hash(password) {
  const salt = crypto.randomBytes(16)
  return `${salt.toString('base64url')}.${(await scrypt(password, salt, LENGTH)).toString('base64url')}`
}

async function matches(password, stored) {
  const [salt, expected] = stored.split('.').map(part => Buffer.from(part, 'base64url'))
  return crypto.timingSafeEqual(await scrypt(password, salt, LENGTH), expected)
}

module.exports = { hash, matches }
