import { preview } from 'vite'
const port = Number(process.env.HINDCAST_PORT || 4187)
const server = await preview({ preview: { host: '127.0.0.1', port, strictPort: true } })
process.env.HINDCAST_URL = 'http://127.0.0.1:' + port + '/hindcast/'
try {
  const res = await fetch(process.env.HINDCAST_URL)
  console.log('Local preview', res.status)
  await import('./' + process.argv[2] + '.mjs')
} catch (error) {
  console.error(error)
  process.exitCode = 1
} finally {
  server.httpServer.closeAllConnections()
  await new Promise((done) => server.httpServer.close(done))
  process.exit(process.exitCode ?? 0)
}
