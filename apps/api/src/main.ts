import { loadApiConfig } from '@drop-tracker/config'
import { createDatabase, getOwnProfile, withActor } from '@drop-tracker/db'
import { createApp } from './app.js'
import { createTokenVerifier } from './tokens.js'

const config = loadApiConfig(process.env)
const database = createDatabase(config.API_DATABASE_URL)
const app = createApp({
  database,
  verifyToken: createTokenVerifier({ issuer: config.AUTH_ISSUER, clientIds: config.AUTH_CLIENT_IDS }),
  ownProfile: (actor) => withActor(database, actor, getOwnProfile),
})
const server = app.listen(config.API_PORT, config.HOST, () => {
  console.log(`API listening on ${config.HOST}:${config.API_PORT}`)
})

const stop = () => {
  server.close(() => void database.close())
}
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
