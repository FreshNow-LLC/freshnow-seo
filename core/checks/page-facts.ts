import { Parser } from 'htmlparser2'

// Everything the business-detail and answer checks need from one page, read in a single pass so the page itself can be
// let go straight away.

export type Region = 'main' | 'header' | 'footer' | 'address'
export interface Line { kind: 'heading' | 'question' | 'text' | 'item' | 'cell'; text: string; region: Region }
export interface Tel { number: string; text: string }
/** One business described in structured data. */
export interface Business {
  local: boolean; types: string[]; id?: string; name?: string; phone?: string; address?: string
  street?: string; city?: string; state?: string; postal?: string; country?: string
  url?: string; logo?: string; description?: string; sameAs: string[]
  has: { geo: boolean; areaServed: boolean; hours: boolean; priceRange: boolean }
}
export interface PageFacts { url: string; path: string; siteName: string; lines: Line[]; tels: Tel[]; businesses: Business[]; faq: string[]; profiles: string[]; tables: number; steps: number }

const HIDDEN = new Set(['script', 'style', 'noscript', 'template', 'svg'])
const BLOCK = /^(p|div|section|article|li|tr|td|th|h[1-6]|br|main|header|footer|nav|aside|table|ul|ol|dl|dt|dd|details|summary|address|blockquote|form|figure|figcaption|body|hr|pre)$/
const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'source', 'wbr', 'area', 'base', 'col', 'embed', 'track'])
const MAX_DEPTH = 2000
class TooDeep extends Error {}
export const squash = (s: string) => s.replace(/\s+/g, ' ').trim()

// Schema.org has over a hundred kinds of local business. These endings cover the ones people use.
const LOCAL = /^(LocalBusiness|Library|\w*(Business|Store|Shop|Restaurant|Bakery|Brewery|Winery|Cafe\w*|Bar\w*Pub|Contractor|Plumber|Electrician|Locksmith|Dentist|Physician|Optician|Pharmacy|Clinic|Hospital|Salon|Spa|Gym|Attorney|Notary|Service|Repair|Dealer|Rental|Wash|Hotel|Motel|Hostel|Resort|Agency|Agent|Care|Center|Office|Club|Studio|Laundry\w*|Station))$/
const NOT_LOCAL = /^(Service|GovernmentService|BroadcastService|CableOrSatelliteService|FinancialProduct|TaxiService|WebService|FoodService|BusinessFunction|PostOffice)$/
export const isLocal = (types: string[]) => types.some((t) => LOCAL.test(t) && !NOT_LOCAL.test(t))
const isOrg = (types: string[]) => isLocal(types) || types.some((t) => /^(Organization|Corporation|NGO|OnlineBusiness|OnlineStore|EducationalOrganization|SportsOrganization)$/.test(t))
const PROFILE = /^https?:\/\/(?:[\w-]+\.)?(?:linkedin\.com\/(?:company|in|school)|facebook\.com|instagram\.com|youtube\.com\/(?:@|c\/|channel|user)|x\.com|twitter\.com|tiktok\.com\/@|bsky\.app\/profile|github\.com|yelp\.\w+(?:\.\w+)?\/biz|google\.\w+(?:\.\w+)?\/maps|maps\.google\.\w+|maps\.app\.goo\.gl|g\.page|maps\.apple\.com|wikidata\.org\/wiki|\w+\.wikipedia\.org\/wiki|crunchbase\.com\/organization|bbb\.org|trustpilot\.com\/review|g2\.com\/products|capterra\.com|clutch\.co\/profile|angi\.com|thumbtack\.com|houzz\.com|tripadvisor\.\w+)\/?\S+/i
const SHARE = /\/(sharer|share|intent|dialog|shareArticle)\b|[?&](u|url|text)=/i
export const isProfile = (u: string) => PROFILE.test(u) && !SHARE.test(u)

const str = (v: unknown): string | undefined => { const x = Array.isArray(v) ? v[0] : v; const s = typeof x === 'string' || typeof x === 'number' ? squash(String(x)) : ''; return s ? s.slice(0, 300) : undefined }
const nameOf = (v: unknown): string | undefined => (v && typeof v === 'object' && !Array.isArray(v) ? str((v as any).name) : str(v))

function business(x: Record<string, any>, types: string[]): Business {
  const a = Array.isArray(x.address) ? x.address[0] : x.address
  const part = a && typeof a === 'object' ? { street: str(a.streetAddress), city: str(a.addressLocality), state: str(a.addressRegion), postal: str(a.postalCode), country: nameOf(a.addressCountry) } : {}
  const address = typeof a === 'string' ? str(a) : [part.street, part.city, [part.state, part.postal].filter(Boolean).join(' ')].filter(Boolean).join(', ') || undefined
  const logo = x.logo && typeof x.logo === 'object' && !Array.isArray(x.logo) ? str(x.logo.url ?? x.logo.contentUrl) : str(x.logo)
  return {
    local: isLocal(types), types, id: str(x['@id']), name: str(x.name), phone: str(x.telephone), address, ...part, url: str(x.url), logo, description: str(x.description),
    sameAs: [x.sameAs ?? []].flat().filter((s: unknown): s is string => typeof s === 'string' && /^https?:\/\//.test(s)).slice(0, 50),
    has: { geo: !!x.geo, areaServed: !!(x.areaServed ?? x.serviceArea), hours: !!(x.openingHoursSpecification ?? x.openingHours), priceRange: !!x.priceRange },
  }
}

// Without a question mark, only real question word order counts: "How much does it cost", not "What it actually does".
const ASKS = /^(?:(?:what|which|why|when|where|who|how)(?:\s+(?:much|many|long|often|soon|fast|far|(?:kind|type|sort)s? of \w+))?\s+(?:is|are|do|does|did|can|could|should|will|would)|how to)\s+\w+/i
export function isQuestion(text: string): boolean {
  const n = text.split(' ').length
  if (text.length > 200 || n < 2) return false
  return /\?\s*$/.test(text) || (ASKS.test(text) && !/[.!:,;]/.test(text)) || (n >= 3 && /\svs\.?\s/i.test(text))
}

export function pageFacts(html: string, url: string): PageFacts {
  const lines: Line[] = [], tels: Tel[] = [], businesses: Business[] = [], faq: string[] = [], profiles = new Set<string>()
  const stack: string[] = []
  const inside = { nav: 0, header: 0, footer: 0, address: 0, hidden: 0, head: 0, heading: 0, item: 0, cell: 0, ask: 0, main: 0 }
  let buf = '', siteName = '', tables = 0, steps = 0, size = 0
  let schema: string | null = null, tel: Tel | null = null

  const bump = (tag: string, by: 1 | -1) => {
    if (HIDDEN.has(tag)) inside.hidden += by
    if (tag === 'main' || tag === 'article') inside.main += by
    if (tag === 'nav' || tag === 'button' || tag === 'select') inside.nav += by
    else if (tag === 'header' || tag === 'footer' || tag === 'address' || tag === 'head') inside[tag] += by
    else if (/^h[1-6]$/.test(tag)) inside.heading += by
    else if (tag === 'li') inside.item += by
    else if (tag === 'td' || tag === 'th') inside.cell += by
    else if (tag === 'dt' || tag === 'summary') inside.ask += by
  }
  const flush = () => {
    const text = squash(buf); buf = ''
    if (!text || size > 400_000) return
    size += text.length
    const region: Region = inside.address > 0 ? 'address' : inside.footer > 0 ? 'footer' : inside.header > 0 && inside.main <= 0 ? 'header' : 'main'
    const kind = inside.heading > 0 || inside.ask > 0 ? (isQuestion(text) ? 'question' : 'heading') : inside.cell > 0 ? 'cell' : inside.item > 0 ? 'item' : 'text'
    lines.push({ kind, text, region })
  }
  const readSchema = (json: string) => {
    let root: unknown
    try { root = JSON.parse(json) } catch { return }
    const todo: unknown[] = [root]
    for (let n = 0; todo.length && n < 5000; n++) {
      const x = todo.shift()
      if (!x || typeof x !== 'object') continue
      if (!Array.isArray(x)) {
        const o = x as Record<string, any>
        const types = [o['@type']].flat().filter((t): t is string => typeof t === 'string').map((t) => t.replace(/^.*[/:]/, ''))
        // A bare reference to the business elsewhere says nothing new.
        if (isOrg(types) && (o.telephone || o.address || o.sameAs || isLocal(types) || (o.name && o.url))) businesses.push(business(o, types))
        if (types.includes('FAQPage')) for (const q of [o.mainEntity ?? []].flat()) { const name = str(q?.name); if (name) faq.push(name) }
      }
      // Other companies can appear as reviewers, publishers' partners or employers. They aren't this business.
      for (const [k, v] of Object.entries(x)) if (!/^(review|author|worksFor|alumniOf|memberOf|sponsor|funder|affiliation|parentOrganization|subOrganization|itemReviewed|customer|competitor|knowsAbout|hiringOrganization|brand|manufacturer)$/.test(k)) todo.push(v)
    }
  }

  const parser = new Parser({
    onopentag(tag, a) {
      if (stack.length > MAX_DEPTH) throw new TooDeep()
      if (BLOCK.test(tag)) flush()
      if (!VOID.has(tag)) { stack.push(tag); bump(tag, 1) }
      if (tag === 'meta') { if ((a.property ?? a.name) === 'og:site_name') siteName ||= squash(a.content ?? '') }
      else if (tag === 'script' && /^application\/ld\+json/i.test((a.type ?? '').trim())) schema = ''
      else if (tag === 'table') tables++
      else if (tag === 'ol') steps++
      else if (tag === 'a' && a.href) {
        if (/^tel:/i.test(a.href)) tel = { number: a.href.slice(4).trim(), text: '' }
        else if (isProfile(a.href.trim())) profiles.add(a.href.trim())
      }
    },
    ontext(t) {
      if (schema !== null) schema += t
      if (inside.hidden > 0 || inside.head > 0) return
      if (tel) tel.text += t
      if (inside.nav <= 0) buf += t
    },
    onclosetag(tag) {
      if (BLOCK.test(tag)) flush()
      if (tag === 'script' && schema !== null) { readSchema(schema); schema = null }
      if (tag === 'a' && tel) { tel.text = squash(tel.text); tels.push(tel); tel = null }
      const at = stack.lastIndexOf(tag)
      if (at >= 0) for (const t of stack.splice(at)) bump(t, -1)
    },
  }, { decodeEntities: true, lowerCaseTags: true, lowerCaseAttributeNames: true })
  try { parser.end(html) } catch (err) { if (!(err instanceof TooDeep)) throw err }
  flush()
  const u = new URL(url)
  return { url, path: u.pathname + u.search, siteName, lines, tels, businesses, faq, profiles: [...profiles], tables, steps }
}
