import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createMcpHandler } from './server/mcp.mjs'

const root = path.dirname(fileURLToPath(import.meta.url))
const dist = path.join(root, 'dist')
const port = Number(process.env.PORT || 4173)
const mcpHandler = createMcpHandler()
const geocodingKeyPresent = Boolean(process.env.GOOGLE_MAPS_GEOCODING_API_KEY?.trim())

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
}

const server = http.createServer(async (request, response) => {
  if (request.url?.startsWith('/api/mcp')) {
    const handled = await mcpHandler(request, response)
    if (!handled) {
      response.statusCode = 404
      response.end('Not found')
    }
    return
  }

  try {
    const pathname = decodeURIComponent(new URL(request.url || '/', 'http://127.0.0.1').pathname)
    let file = path.join(dist, pathname === '/' ? 'index.html' : pathname.slice(1))
    if (!file.startsWith(dist)) throw new Error('Invalid path')
    let info
    try {
      info = await stat(file)
    } catch (error) {
      console.error(error)
      file = path.join(dist, 'index.html')
      info = await stat(file)
    }
    if (info.isDirectory()) file = path.join(file, 'index.html')
    const body = await readFile(file)
    response.statusCode = 200
    response.setHeader('content-type', types[path.extname(file).toLowerCase()] || 'application/octet-stream')
    response.end(body)
  } catch {
    response.statusCode = 404
    response.end('Not found')
  }
})

server.listen(port, '127.0.0.1', () => {
  console.info(`[swiggy-mcp] Google Geocoding key configured: ${geocodingKeyPresent ? 'yes' : 'no'}`)
  console.log(`Swiggy Campus running at http://127.0.0.1:${port}/`)
})
