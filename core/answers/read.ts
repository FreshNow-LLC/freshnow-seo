import { createGet } from '../net.ts'
import { readText } from '../parse.ts'
import { isAllowed, parseRobots } from '../robots.ts'
import { UTILITY } from '../rules.ts'
import { hostOf } from './measure.ts'

export interface Reading { url: string; text: string }

/** Reads a few pages the way the site check does: public addresses only, and robots.txt is obeyed. */
export async function readPages(urls: string[], allowPrivate = false, max = 5000): Promise<Reading[]> {
  const get = createGet(allowPrivate)
  const robots = new Map<string, ReturnType<typeof parseRobots>>()
  const out: Reading[] = []
  await Promise.all(urls.map(async (url, i) => {
    try {
      let at = new URL(url)
      for (let hop = 0; hop < 4; hop++) {
        if (!robots.has(at.origin)) { const r = await get(at.origin + '/robots.txt').catch(() => null); robots.set(at.origin, parseRobots(r?.status === 200 && !/^\s*</.test(r.body) ? r.body : '')) }
        if (!isAllowed(robots.get(at.origin)!, 'freshnow-seo', at.pathname + at.search)) return
        const r = await get(at.href)
        if (r.location) { at = new URL(r.location); continue }
        const text = r.status === 200 && /html|^$/.test(r.type) ? readText(r.body, max) : ''
        if (text.length > 80) out[i] = { url: at.href, text }
        return
      }
    } catch { /* a page that can't be read is left out */ }
  }))
  return out.filter(Boolean)
}

/** The site's own pages: home first, then the ones whose words match the question best. */
export async function readSite(domain: string, prompt: string, allowPrivate = false): Promise<Reading[]> {
  const get = createGet(allowPrivate)
  const origin = /^(localhost|127\.)/.test(domain) ? `http://${domain}` : `https://${domain}`
  const urls = new Set([origin + '/'])
  const map = await get(origin + '/sitemap.xml').catch(() => null)
  if (map?.status === 200) for (const m of map.body.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)) { try { const u = new URL(m[1]); if (hostOf({ url: u.href }) === hostOf({ url: origin }) && !UTILITY.test(u.pathname)) urls.add(u.href) } catch { /* skip */ } }
  const words = prompt.toLowerCase().match(/\p{L}{4,}/gu) ?? []
  const score = (u: string) => words.filter((w) => u.toLowerCase().includes(w.slice(0, 6))).length + (/pric|about|product|service|feature/i.test(u) ? 0.5 : 0)
  const [home, ...rest] = urls
  return readPages([home, ...rest.sort((a, b) => score(b) - score(a)).slice(0, 7)], allowPrivate, 4000)
}
