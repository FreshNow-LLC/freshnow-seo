import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { crawl } from '../core/crawl.ts'
import { makeReport } from '../core/rules.ts'
import { CheckError, type Progress } from '../core/types.ts'
import { answers } from './answers.ts'
import type { Http } from '../core/answers/engines.ts'

const ROOT = fileURLToPath(new URL('..', import.meta.url))
const DIST = join(ROOT, 'dist')
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png' }

export async function start({ port = 5273, dev = false, allowPrivate = false, http }: { port?: number; dev?: boolean; allowPrivate?: boolean; http?: Http } = {}) {
  const vite = dev ? await (await import('vite')).createServer({ root: ROOT, server: { middlewareMode: true, host: '127.0.0.1' }, appType: 'spa' }) : null
  let actualPort = port

  const server = createServer(async (req, res) => {
    // Only answer to this computer's own names. Stops other websites from reaching the tool through a DNS trick.
    const host = req.headers.host ?? ''
    if (host !== `localhost:${actualPort}` && host !== `127.0.0.1:${actualPort}`) { res.writeHead(421).end('Open http://localhost:' + actualPort); return }
    try {
      const path = new URL(req.url ?? '/', 'http://localhost').pathname
      if (path === '/api/check') return await check(req, res, allowPrivate)
      if (path.startsWith('/api/answers/')) return await answers(path, req, res, { http, allowPrivate })
      if (vite) return vite.middlewares(req, res)
      await file(path, res)
    } catch (err) {
      console.error(err)
      if (!res.headersSent) res.writeHead(500)
      res.end()
    }
  })
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve) })
  actualPort = (server.address() as { port: number }).port
  return { server, port: actualPort, close: async () => { await vite?.close(); server.closeAllConnections(); server.close() } }
}

async function check(req: IncomingMessage, res: ServerResponse, allowPrivate: boolean) {
  // JSON only: a page on another site can't send this without the browser asking first, and the answer is no.
  if (req.method !== 'POST' || !/^application\/json\b/.test(req.headers['content-type'] ?? '')) { res.writeHead(405).end(); return }
  let raw = ''
  for await (const c of req) { raw += c; if (raw.length > 10_000) { res.writeHead(413).end(); return } }
  let body: { url?: unknown; maxPages?: unknown }
  try { body = JSON.parse(raw) ?? {} } catch { res.writeHead(400).end(); return }
  const maxPages = Math.min(500, Math.max(1, Number(body.maxPages) || 50))
  const stop = new AbortController()
  res.on('close', () => stop.abort())
  res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
  const send = (p: Progress) => { if (!stop.signal.aborted) res.write(JSON.stringify(p) + '\n') }
  try {
    send({ type: 'report', report: makeReport(await crawl(String(body.url ?? ''), { maxPages, allowPrivate, onProgress: send, signal: stop.signal })) })
  } catch (err) {
    if (stop.signal.aborted) return
    if (err instanceof CheckError) send({ type: 'error', message: err.message, hint: err.hint })
    else { console.error(err); send({ type: 'error', message: 'The check stopped unexpectedly', hint: 'Look at the terminal window for details, then try again.' }) }
  }
  res.end()
}

async function file(path: string, res: ServerResponse) {
  const rel = normalize(decodeURIComponent(path)).replace(/^([/\\])+/, '')
  const full = join(DIST, rel || 'index.html')
  const headers = { 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'" }
  if (full.startsWith(DIST + sep)) try {
    const data = await readFile(full)
    res.writeHead(200, { ...headers, 'content-type': TYPES[extname(full)] ?? 'application/octet-stream' }).end(data)
    return
  } catch { /* falls through */ }
  res.writeHead(404, headers).end('Not found')
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 5273
  start({ port, dev: process.argv.includes('--dev'), allowPrivate: process.env.ALLOW_PRIVATE === '1' })
    .then((s) => console.log(`\n  FreshNow SEO is running. Open http://localhost:${s.port}\n  Press Ctrl+C to stop.\n`))
    .catch((err) => {
      console.error(err.code === 'EADDRINUSE' ? `Port ${port} is already in use. Close the other program, or run: PORT=5274 npm start` : err)
      process.exit(1)
    })
}
