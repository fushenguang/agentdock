/**
 * Local Web preview only. Production adapters supply their own entry point and
 * transport at build time. A preview never accepts platform requests.
 */
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { realpath, stat } from 'node:fs/promises'
import { createReadStream } from 'node:fs'
import { extname, resolve, sep } from 'node:path'

const mime = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html',
  '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2' }

export function createFetchRequestHandler(handle) {
  return async (req, res, url) => {
    const init = { method: req.method, headers: req.headers }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      init.body = Readable.toWeb(req)
      init.duplex = 'half'
    }
    const response = await handle(new Request(url, init))
    res.writeHead(response.status, Object.fromEntries(response.headers))
    if (response.body) Readable.fromWeb(response.body).pipe(res)
    else res.end()
  }
}

async function serveAsset(clientRoot, url, res) {
  if (!clientRoot) return false
  const root = await realpath(clientRoot).catch(() => null)
  if (!root) return false
  const file = await realpath(resolve(root, '.' + decodeURIComponent(url.pathname))).catch(() => null)
  if (!file?.startsWith(root + sep) || !(await stat(file)).isFile()) return false
  res.setHeader('content-type', mime[extname(file)] ?? 'application/octet-stream')
  createReadStream(file).on('error', () => res.destroy()).pipe(res)
  return true
}

export function createHostedRuntime({ requestHandler, clientRoot, service }) {
  if (process.parentPort || process.send) throw Error('Install the platform adapter before building for a host')
  if (typeof requestHandler !== 'function') throw Error('Missing preview request handler')
  return {
    run() {
      const server = createServer(async (req, res) => {
        try {
          const origin = 'http://127.0.0.1:' + server.address().port
          const url = new URL(req.url, origin)
          if (url.origin !== origin || req.headers.host !== url.host ||
              (req.headers.origin && req.headers.origin !== origin)) {
            res.writeHead(403).end()
            return
          }
          if (url.pathname === '/healthz') {
            res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ status: 'ready' }))
            return
          }
          if (req.method === 'GET' && await serveAsset(clientRoot, url, res)) return
          await requestHandler(req, res, url)
        } catch {
          if (!res.headersSent) res.writeHead(500)
          res.end()
        }
      })
      server.listen(Number(process.env.PORT ?? 0), '127.0.0.1', () =>
        console.log(JSON.stringify({ status: 'ready', port: server.address().port })))
      const stop = () => {
        server.close(() => service?.close?.())
        server.closeAllConnections()
      }
      process.once('SIGTERM', stop)
      process.once('SIGINT', stop)
      return { stop }
    },
  }
}
