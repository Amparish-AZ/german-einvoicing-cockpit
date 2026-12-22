// The PostgreSQL service of CAP, with one addition: when the database closes an idle connection,
// for example during maintenance, the app writes a warning instead of stopping.
const cds = require('@sap/cds')
const PostgresService = require('@cap-js/postgres')

module.exports = class ReliablePostgresService extends PostgresService {
  get factory() {
    const factory = super.factory
    return {
      ...factory,
      create: async tenant => {
        const connection = await factory.create(tenant)
        connection.on('error', error => cds.log('db').warn('Connection lost, the next request opens a new one:', error.message))
        return connection
      }
    }
  }
}
