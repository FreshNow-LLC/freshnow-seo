import { createServer } from 'node:http'
export type Routes = Record<string, { status?: number; type?: string; body?: string; headers?: Record<string, string> }>

export async function serve(routes: Routes, fallback?: Routes[string]) {
  const hits: string[] = []
  const server = createServer((req, res) => {
    hits.push(req.url!)
    const r = routes[req.url!] ?? fallback ?? { status: 404, body: '<html><title>Not found</title></html>' }
    res.writeHead(r.status ?? 200, { 'content-type': r.type ?? 'text/html', ...r.headers }).end(r.body ?? '')
  })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r))
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`
  return { url, hits, close: () => { server.closeAllConnections(); server.close() } }
}

const filler = 'We fix boilers and pipes for homes across the city, day or night, with prices agreed before we start. '.repeat(9)
export const page = (o: { title?: string; desc?: string; h1?: string; body?: string; head?: string; links?: string[] } = {}) => `<!doctype html><html lang="en"><head>
<title>${o.title ?? 'Emergency plumber in Leeds'}</title><meta name="description" content="${o.desc ?? 'Fast help'}"><meta name="viewport" content="width=device-width">
<meta property="og:image" content="/a.png"><script type="application/ld+json">{"@type":"LocalBusiness"}</script>${o.head ?? ''}</head>
<body><h1>${o.h1 ?? 'Plumber'}</h1><p>${o.body ?? filler}</p>${(o.links ?? []).map((l) => `<a href="${l}">x</a>`).join('')}</body></html>`
