import { Parser } from 'htmlparser2'

const clean = (s: string) => s.replace(/\s+/g, ' ').trim()
/** Text in these never shows on the page. */
const HIDDEN = new Set(['script', 'style', 'noscript', 'template', 'svg'])

/** Real pages nest a few dozen tags. Past this, the page is broken or hostile, so keep what was read and stop. */
const MAX_DEPTH = 2000
class TooDeep extends Error {}

export const NO_QUOTE = /\bnosnippet\b|\bmax-snippet\s*:\s*0\b/i

/** Reads a page in one pass, without building a tree, so a huge or deeply nested page can't stall the check. */
export function parsePage(html: string, url: string) {
  const meta = new Map<string, string>()
  const links = new Set<string>()
  const hrefs: string[] = []
  const h1: string[] = []
  const text: string[] = []
  const schemaTypes = new Set<string>()
  let title: string | null = null
  let baseHref = '', canonicalHref: string | null = null, lang = ''
  let badSchema = 0, scripts = 0, images = 0, imagesMissingAlt = 0
  let depth = 0, hidden = 0, inHead = false
  let catching: { tag: 'title' | 'h1' | 'schema'; text: string } | null = null

  const readSchema = (json: string) => {
    try {
      const todo: unknown[] = [JSON.parse(json)]
      while (todo.length) {
        const x = todo.pop()
        if (!x || typeof x !== 'object') continue
        if (!Array.isArray(x)) for (const t of [(x as Record<string, unknown>)['@type']].flat()) if (typeof t === 'string') schemaTypes.add(t)
        for (const v of Object.values(x)) todo.push(v)
      }
    } catch { badSchema++ }
  }

  const parser = new Parser({
    onopentag(tag, a) {
      if (++depth > MAX_DEPTH) throw new TooDeep()
      if (HIDDEN.has(tag)) hidden++
      if (tag === 'head') inHead = true
      else if (tag === 'body') inHead = false
      else if (tag === 'html') lang = clean(a.lang ?? '')
      else if (tag === 'base') baseHref ||= a.href ?? ''
      else if (tag === 'meta') {
        const name = (a.name ?? a.property ?? '').toLowerCase()
        if (name && !meta.has(name)) meta.set(name, clean(a.content ?? ''))
      } else if (tag === 'link') {
        if (canonicalHref === null && a.href && (a.rel ?? '').toLowerCase().split(/\s+/).includes('canonical')) canonicalHref = a.href
      } else if (tag === 'a') { if (a.href !== undefined) hrefs.push(a.href) }
      else if (tag === 'img') { images++; if (a.alt === undefined) imagesMissingAlt++ }
      else if (tag === 'script') { if (/^application\/ld\+json/i.test((a.type ?? '').trim())) catching = { tag: 'schema', text: '' }; else scripts++ }
      else if (tag === 'title') { if (title === null && !hidden) catching = { tag: 'title', text: '' } }
      else if (tag === 'h1' && !hidden) catching = { tag: 'h1', text: '' }
      if (!hidden && tag !== 'title') text.push(' ')
    },
    ontext(t) {
      if (catching && (catching.tag === 'schema' || !hidden)) catching.text += t
      if (!hidden && !inHead && catching?.tag !== 'title') text.push(t)
    },
    onclosetag(tag) {
      depth--
      if (HIDDEN.has(tag) && hidden) hidden--
      if (tag === 'head') inHead = false
      if (!hidden) text.push(' ')
      if (!catching) return
      if (catching.tag === 'schema' && tag === 'script') readSchema(catching.text)
      else if (catching.tag === 'title' && tag === 'title') title = clean(catching.text)
      else if (catching.tag === 'h1' && tag === 'h1') { const h = clean(catching.text); if (h) h1.push(h) }
      else return
      catching = null
    },
  }, { decodeEntities: true, lowerCaseTags: true, lowerCaseAttributeNames: true })
  try { parser.end(html) } catch (err) { if (!(err instanceof TooDeep)) throw err }

  let base = url
  try { base = new URL(baseHref, url).href } catch { /* keep the page address */ }
  const abs = (href: string) => { try { return new URL(href.trim(), base).href } catch { return null } }
  for (const h of hrefs) { const u = abs(h); if (u && /^https?:/.test(u)) links.add(u.split('#')[0]) }
  const words = clean(text.join(''))
  return {
    title: title ?? '', h1, badSchema, scripts, lang, images, imagesMissingAlt,
    description: meta.get('description') ?? '',
    canonical: canonicalHref === null ? null : abs(canonicalHref),
    noindex: /\b(noindex|none)\b/i.test(`${meta.get('robots') ?? ''},${meta.get('googlebot') ?? ''}`),
    nosnippet: NO_QUOTE.test(`${meta.get('robots') ?? ''},${meta.get('googlebot') ?? ''}`),
    viewport: !!meta.get('viewport'),
    ogImage: !!meta.get('og:image'),
    schemaTypes: [...schemaTypes],
    links: [...links],
    words: words ? words.split(' ').length : 0,
  }
}

/** The words of a page with its headings marked, for reading rather than checking. Menus and footers are left out. */
export function readText(html: string, max = 6000): string {
  const SKIP = new Set([...HIDDEN, 'nav', 'footer', 'form', 'button', 'head', 'aside'])
  const BLOCK = /^(p|div|section|article|li|tr|h[1-6]|br|main|header|table|ul|ol|dt|dd)$/
  let out = '', skip = 0, depth = 0
  const parser = new Parser({
    onopentag(tag) { if (++depth > MAX_DEPTH) throw new TooDeep(); if (SKIP.has(tag)) skip++; else if (!skip && BLOCK.test(tag)) out += /^h[1-6]$/.test(tag) ? '\n## ' : '\n' },
    ontext(t) { if (!skip && out.length < max * 3) out += t },
    onclosetag(tag) { depth--; if (SKIP.has(tag) && skip) skip--; else if (!skip && BLOCK.test(tag)) out += '\n' },
  }, { decodeEntities: true, lowerCaseTags: true })
  try { parser.end(html) } catch (err) { if (!(err instanceof TooDeep)) throw err }
  return out.split('\n').map(clean).filter((l) => l && l !== '##').join('\n').slice(0, max)
}
