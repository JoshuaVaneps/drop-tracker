import { loadApiConfig } from '@drop-tracker/config'
import { createDatabase } from '@drop-tracker/db'
import { createApp } from './app.js'

const config = loadApiConfig(process.env)
const database = createDatabase(config.API_DATABASE_URL)
const server = createApp({ database }).listen(config.API_PORT, config.HOST, () => {
  console.log(`API listening on ${config.HOST}:${config.API_PORT}`)
})

const stop = () => {
  server.close(() => void database.close())
}
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
