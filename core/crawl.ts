import { randomBytes } from 'node:crypto'
import { NO_QUOTE, parsePage } from './parse.ts'
import { pageFacts, type PageFacts } from './checks/page-facts.ts'
import { createGet, explain, type Get, type Reply } from './net.ts'
import { BOTS, isAllowed, parseRobots } from './robots.ts'
import { CheckError, type Page, type Probe, type Progress, type SiteData } from './types.ts'

export interface Options { maxPages?: number; allowPrivate?: boolean; onProgress?: (p: Progress) => void; signal?: AbortSignal }

const SKIP = /\.(pdf|jpe?g|png|gif|webp|avif|svg|ico|mp4|webm|mp3|zip|gz|dmg|exe|docx?|xlsx?|pptx?|css|js|json|xml|txt|woff2?)$/i
const looksHtml = (r: Reply) => /^\s*(<!doctype html|<html)/i.test(r.body)
const bare = (h: string) => h.replace(/^www\./, '')

export function toUrl(input: string): URL {
  const s = input.trim()
  try {
    const u = new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`)
    if (!u.hostname.includes('.') && u.hostname !== 'localhost' && !u.hostname.startsWith('[')) throw new Error()
    u.hash = ''; u.username = ''; u.password = ''
    return u
  } catch { throw new CheckError(`"${s.slice(0, 80)}" isn't a website address`, 'Type it the way you would in a browser, like example.com.') }
}

async function follow(get: Get, url: string): Promise<Reply> {
  let r = await get(url)
  for (let i = 0; r.location && i < 5; i++) r = await get(r.location)
  return r
}

export async function crawl(input: string, opts: Options = {}): Promise<SiteData> {
  const { maxPages = 50, onProgress = () => {}, signal } = opts
  const get = createGet(opts.allowPrivate)
  const step = (message: string) => { signal?.throwIfAborted(); onProgress({ type: 'step', message }) }
  const start = toUrl(input)
  step(`Opening ${start.hostname}`)

  let home: Reply
  try { home = await follow(get, start.origin + '/') } catch (err) {
    if (/^https?:\/\//i.test(input.trim())) throw explain(err, start.hostname)
    try { home = await follow(get, `http://${start.host}/`) } catch { throw explain(err, start.hostname) }
  }
  if (home.status !== 200) {
    const wall = home.status === 401 || home.status === 403 || home.status === 429 || home.status === 503
    throw new CheckError(`${start.hostname} answered with error ${home.status}`, wall
      ? 'The site may be blocking automated visitors. Real search bots might still get in. Check your firewall or bot-protection settings, and look at Google Search Console.'
      : 'Open the home page in your browser. If it shows an error there too, fix that first: nothing else matters until it loads.')
  }
  const origin = new URL(home.url).origin
  const host = new URL(origin).hostname
  const tryGet = async (url: string) => { try { return await get(url) } catch { return null } }

  step('Reading robots.txt and the sitemap')
  const rb = await tryGet(`${origin}/robots.txt`)
  const robotsHtml = !!rb && rb.status === 200 && looksHtml(rb)
  const robotsText = rb && rb.status === 200 && !robotsHtml ? rb.body : null
  const robots = parseRobots(robotsText ?? '')
  const bots = BOTS.map((b) => ({ ...b, allowed: isAllowed(robots, b.name, '/') }))

  const listed = [...(robotsText ?? '').matchAll(/^\s*sitemap:\s*(\S+)/gim)].map((m) => m[1])
  const sitemapUrl = listed[0] ?? `${origin}/sitemap.xml`
  const sitemap = { url: sitemapUrl, found: false, isHtml: false, urls: [] as string[], hasLastmod: false }
  const queueMaps = [...new Set([...listed, `${origin}/sitemap.xml`])].slice(0, 5)
  for (let i = 0; i < queueMaps.length && i < 12 && sitemap.urls.length < 5000; i++) {
    let r: Reply | null = null
    try { r = await follow(get, queueMaps[i]) } catch { /* not reachable */ }
    if (!r || r.status !== 200) continue
    if (looksHtml(r)) { sitemap.isHtml ||= !sitemap.found; continue }
    const locs = [...r.body.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*(.*?)\s*(?:\]\]>)?\s*<\/loc>/gs)].map((m) => m[1].replace(/&amp;/g, '&'))
    if (/<sitemapindex/i.test(r.body)) { for (const l of locs) if (!queueMaps.includes(l)) queueMaps.push(l) }
    else if (/<urlset/i.test(r.body)) {
      if (!sitemap.found) sitemap.url = queueMaps[i]
      sitemap.found = true; sitemap.isHtml = false
      sitemap.hasLastmod ||= /<lastmod>/i.test(r.body)
      sitemap.urls.push(...locs)
    }
  }
  sitemap.urls = [...new Set(sitemap.urls)]

  // One key per page: same host, no fragment. A trailing slash stays, because it can be a different page.
  const key = (u: string) => { try { const x = new URL(u); x.hash = ''; return x.href } catch { return u } }
  const inMap = new Set(sitemap.urls.map(key))
  const pages = new Map<string, Page>()
  const facts = new Map<string, PageFacts>()
  const skippedByRobots = new Set<string>()
  const depth = new Map<string, number>([[key(`${origin}/`), 0]])
  const queue: string[] = [key(`${origin}/`)]
  const seen = new Set(queue)
  const enqueue = (raw: string, d: number | null) => {
    const k = key(raw)
    let u: URL
    try { u = new URL(k) } catch { return }
    if (u.origin !== origin) return
    if (d !== null && (!depth.has(k) || depth.get(k)! > d)) depth.set(k, d)
    if (seen.has(k) || SKIP.test(u.pathname) || u.search.length > 120) return
    seen.add(k)
    if (!isAllowed(robots, 'freshnow-seo', u.pathname + u.search)) { skippedByRobots.add(u.pathname + u.search); return }
    queue.push(k)
  }

  const visit = async (url: string) => {
    let r: Reply | null = null
    try { r = url === key(`${origin}/`) ? { ...home, url } : await get(url) } catch { /* recorded as status 0 */ }
    const u = new URL(url)
    const isHtml = !!r && r.status === 200 && (/html/.test(r.type) || looksHtml(r))
    if (r && r.status === 200 && !isHtml) return
    const p = isHtml ? parsePage(r!.body, url) : parsePage('', url)
    const page: Page = {
      ...p, url, path: u.pathname + u.search, status: r?.status ?? 0, redirectTo: r?.location ?? null, ms: r?.ms ?? 0, bytes: r?.bytes ?? 0,
      noindex: p.noindex || /\b(noindex|none)\b/i.test(r?.robotsTag ?? ''), nosnippet: p.nosnippet || NO_QUOTE.test(r?.robotsTag ?? ''), inSitemap: inMap.has(url), depth: null,
    }
    pages.set(url, page)
    if (isHtml) facts.set(url, pageFacts(r!.body, url))
    const d = depth.get(url)
    for (const l of page.links) enqueue(l, d === undefined ? null : d + 1)
    if (page.redirectTo) enqueue(page.redirectTo, d ?? null)
    onProgress({ type: 'page', path: page.path, done: pages.size, queued: queue.length })
  }

  step('Following links')
  await visit(queue.shift()!)
  const worker = async () => {
    while (pages.size + active < maxPages) {
      signal?.throwIfAborted()
      const next = queue.shift()
      if (!next) { if (!active) return; await new Promise((r) => setTimeout(r, 15)); continue }
      active++
      try { await visit(next) } finally { active-- }
    }
  }
  let active = 0
  await Promise.all([worker(), worker(), worker(), worker()])
  // Links first, then anything only the sitemap knows about.
  for (const s of sitemap.urls) enqueue(s, null)
  await Promise.all([worker(), worker(), worker(), worker()])

  // Shortest click path, worked out once everything is known.
  const dist = new Map<string, number>([[key(`${origin}/`), 0]])
  const bfs = [key(`${origin}/`)]
  for (let i = 0; i < bfs.length; i++) {
    const p = pages.get(bfs[i])
    if (!p) continue
    for (const l of [...p.links.map(key), ...(p.redirectTo ? [key(p.redirectTo)] : [])]) if (!dist.has(l)) { dist.set(l, dist.get(bfs[i])! + 1); bfs.push(l) }
  }
  for (const [k, p] of pages) p.depth = dist.get(k) ?? null

  step('Testing what happens at the edges')
  const probe = async (url: string): Promise<Probe | null> => {
    const r = await tryGet(url)
    if (!r) return null
    const p = parsePage(r.body, url)
    return { status: r.status, location: r.location, title: p.title, canonical: p.canonical }
  }
  const missing = await probe(`${origin}/seo-check-${randomBytes(4).toString('hex')}`)
  const isName = /[a-z]/i.test(host) && host !== 'localhost'
  const alt = host.startsWith('www.') ? bare(host) : `www.${host}`
  // Only a bare domain and its www twin are the same site; www.shop.example.com usually doesn't exist and that is fine.
  const other = isName ? await probe(origin.replace(host, alt) + '/') : null
  const http = origin.startsWith('https:') ? await probe(`http://${new URL(origin).host}/`) : null
  const inner = [...pages.values()].find((p) => p.status === 200 && p.path.length > 1 && !p.path.includes('?') && !/\.\w+$/.test(p.path))
  let slash: SiteData['probes']['slash'] = null
  if (inner) {
    const flipped = inner.path.endsWith('/') ? inner.path.slice(0, -1) : `${inner.path}/`
    const r = await probe(origin + flipped)
    if (r) slash = { ...r, path: flipped }
  }
  const text = async (path: string) => {
    if (!isAllowed(robots, 'freshnow-seo', path)) return null
    const r = await tryGet(origin + path)
    return r && { status: r.status, type: r.type, isHtml: looksHtml(r), text: r.status === 200 && !looksHtml(r) ? r.body.slice(0, 500_000) : null }
  }
  const llmsFiles = { main: await text('/llms.txt'), full: await text('/llms-full.txt') }
  signal?.throwIfAborted()

  return {
    requested: input.trim(), origin, startedAt: new Date().toISOString(),
    pages: [...pages.values()].sort((a, b) => a.path.localeCompare(b.path)),
    robots: { status: rb?.status ?? 0, text: robotsText, isHtml: robotsHtml },
    sitemap, llms: !!llmsFiles.main?.text, llmsFiles, facts: [...facts.values()].sort((a, b) => a.path.localeCompare(b.path)),
    probes: { missing, otherHost: other ? { ...other, host: alt } : null, http, slash },
    bots, skippedByRobots: [...skippedByRobots], hitPageLimit: queue.length > 0,
  }
}
