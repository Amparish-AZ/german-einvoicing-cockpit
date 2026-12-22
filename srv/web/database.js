// Without DATABASE_URL the data lives in memory and is gone after a restart. With it, PostgreSQL keeps the data.
const cds = require('@sap/cds')

function usePostgres() {
  const url = new URL(process.env.DATABASE_URL)
  const isLocal = ['localhost', '127.0.0.1'].includes(url.hostname)
  cds.env.requires.db = {
    kind: 'postgres',
    impl: 'srv/web/postgres.js',
    dialect: 'postgres',
    schema_evolution: 'auto', // new fields are added at the next start, and the data is kept
    credentials: {
      host: url.hostname,
      port: url.port || 5432,
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: url.pathname.slice(1),
      ssl: isLocal ? false : { rejectUnauthorized: true }
    },
    // A free database sleeps when nobody uses it and needs a few seconds to wake up.
    // Idle connections are closed after a minute, before the database closes them.
    pool: { min: 0, max: 5, testOnBorrow: true, acquireTimeoutMillis: 15000, idleTimeoutMillis: 60000, evictionRunIntervalMillis: 30000 }
  }
}

module.exports = { usePostgres }
