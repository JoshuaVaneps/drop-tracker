import { loadWorkerConfig } from '@drop-tracker/config'
import { createDatabase } from '@drop-tracker/db'
import { createHealthServer } from './health.js'
import { connectQueue } from './queue.js'

const config = loadWorkerConfig(process.env)
const database = createDatabase(config.WORKER_DATABASE_URL)
const queue = connectQueue(config.QUEUE_REDIS_URL)
const server = createHealthServer([() => database.isUp(), () => queue.isUp()])
server.listen(config.WORKER_PORT, config.HOST, () => {
  console.log(
    `Worker health on ${config.HOST}:${config.WORKER_PORT}. It does no work yet; queues arrive with P4.`,
  )
})

const stop = () => {
  server.close(() => {
    queue.close()
    void database.close()
  })
}
process.once('SIGTERM', stop)
process.once('SIGINT', stop)
