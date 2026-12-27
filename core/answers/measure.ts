import { ENGINES, engine } from './engines.ts'
import type { Answer, EngineId, Project, Run } from './types.ts'

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const bare = (h: string) => h.toLowerCase().replace(/^www\./, '')
export const same = (a: string, b: string) => a.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '') === b.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

/** Link targets don't count as being named; only words a reader sees do. */
export const visible = (text: string) => text.replace(/\]\((?:[^()]|\([^()]*\))*\)/g, ']').replace(/https?:\/\/\S+/g, ' ')

export function nameTest(names: string[]): RegExp | null {
  const ok = names.map((n) => n.trim()).filter((n) => n.length > 1).sort((a, b) => b.length - a.length)
  if (!ok.length) return null
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${ok.map((n) => n.split(/\s+/).map(esc).join('\\s+')).join('|')})(?![\\p{L}\\p{N}])`, 'iu')
}

/** The site a source belongs to. Gemini hides addresses behind a redirect and puts the site in the title. */
export function hostOf(s: { url: string; title?: string }): string {
  try {
    const h = bare(new URL(s.url).hostname)
    if (/vertexaisearch|grounding-api-redirect/.test(s.url)) return /^[\w-]+(\.[\w-]+)+$/.test(s.title ?? '') ? bare(s.title!) : 'unknown'
    return h
  } catch { return 'unknown' }
}
const under = (host: string, domain?: string) => !!domain && (host === bare(domain) || host.endsWith(`.${bare(domain)}`))

const NOT_NAMES = /^(the|a|an|best|top|pros?|cons?|key|why|how|what|when|where|who|which|if|for|and|or|in|is|are|it|you|your|this|these|pricing|price|cost|summary|overview|conclusion|features?|note|tips?|verdict|quick|bottom|final|other|others|more|also|consider|choose|look|strengths?|weakness(es)?|limitations?|recommend\w*|ideal|good|great|not|free|ease|integrations?|security|support|step|option|sources?|yes|no|mobile|offline|budget|small|large|teams?|works?|platforms?|value|trade-?offs?|start|starting|ask|check|avoid|use|see|my|our|next|important|comparison|alternatives?|runner-up)\b/i

/** Names an answer sets out as choices: bold or headed at the start of a line. */
export function namesIn(text: string): string[] {
  const out = new Set<string>()
  for (const line of visible(text).split('\n')) {
    const m = line.match(/^\s*(?:(?:[-*•]|\d+[.)])\s+|#{2,5}\s+(?:\d+[.)]\s*)?|\|\s*)?\*\*\[?([^*\]]{2,60})\]?\*\*/) ?? line.match(/^#{2,5}\s+(?:\d+[.)]\s*)?\[?([^\]\n]{2,60})/)
    if (!m) continue
    const name = m[1].split(/\s+[–—-]\s+|[:(|,]/)[0].replace(/[*_`"“”[\]]/g, '').replace(/\s+/g, ' ').trim()
    if (name.length > 1 && name.length <= 32 && name.split(' ').length <= 3 && /^[\p{Lu}\p{N}]/u.test(name) && !/[?!.]$/.test(name) && !NOT_NAMES.test(name)) out.add(name)
  }
  return [...out]
}

export interface Brand { id: string; name: string; you: boolean; /** Picked up from the answers, not typed in. */ found: boolean; domain?: string }
export interface Cell { answer: Answer; named: string[]; /** Your place among the names, 1 first. Null when you aren't there. */ rank: number | null; cited: boolean }
export interface Row { prompt: string; /** The question itself contains your name. */ asksForYou: boolean; cells: Partial<Record<EngineId, Cell>>; owner: 'you' | 'rival' | 'open' | 'unknown'; rival: string | null; named: number; answered: number }
export interface Standing { brand: Brand; answers: number; share: number; voice: number; rank: number | null; byEngine: Partial<Record<EngineId, { named: number; of: number }>> }
export type SiteKind = 'you' | 'rival' | 'reviews' | 'community' | 'reference' | 'other'
export interface SourceSite { host: string; kind: SiteKind; answers: number; engines: EngineId[]; pages: { url: string; title: string; answers: number }[]; prompts: string[]; /** Answers that used this site and named you. */ withYou: number; /** Answers that used it and named a rival. */ withRival: number }
export interface SearchRow { prompt: string; places: Partial<Record<EngineId, { you: number | null; page: string | null; first: string | null; problem?: string }>> }

export interface Measured {
  at: string
  rows: Row[]
  standings: Standing[]
  /** AI answers to questions that don't contain your name. The fair measure. */
  open: { named: number; answers: number; cited: number }
  suggested: { name: string; answers: number }[]
  sites: SourceSite[]
  /** Answers that pointed to at least one source, and how many of those pointed to you. */
  citing: { answers: number; you: number }
  search: SearchRow[]
  problems: { engine: EngineId; problem: string; count: number }[]
  /** The same answers as `open`, split four ways. */
  outcome: { both: number; namedOnly: number; citedOnly: number; neither: number }
  /** Questions people also ask on Google that aren't on your list, most common first. */
  asks: string[]
}

const REVIEWS = /(^|\.)(g2|capterra|trustpilot|getapp|softwareadvice|gartner|producthunt|trustradius|sourceforge|alternativeto|yelp|tripadvisor|clutch|bbb|angi|consumerreports|thumbtack|houzz|homeadvisor|yellowpages|foursquare|goodfirms|softwarefinder|getapp|crozdesk|peerspot|slashdot|saasworthy|financesonline|crunchbase|nextdoor|healthgrades|zocdoc|avvo|opentable|appsource|chromewebstore)\.(com|co|net|org)$|^(maps\.google\.\w+|appsource\.microsoft\.com|marketplace\.[\w.]+|apps\.apple\.com|play\.google\.com)$/
const COMMUNITY = /(^|\.)(reddit|quora|youtube|linkedin|facebook|x|twitter|stackoverflow|stackexchange|medium|substack|tiktok|instagram|github|spiceworks|discord)\.com$/
const REFERENCE = /(^|\.)(wikipedia\.org|wikidata\.org|britannica\.com)$|\.(gov|edu)$/

export function measure(run: Run, p: Project): Measured {
  const ai = run.answers.filter((a) => engine(a.engine).kind === 'ai' && p.prompts.includes(a.prompt))
  const ok = ai.filter((a) => a.status === 'ok')
  const you: Brand = { id: 'you', name: p.brand, you: true, found: false, domain: p.domain }
  const typed: Brand[] = p.rivals.map((r) => ({ id: `r:${r.name}`, name: r.name, you: false, found: false, domain: r.domain }))

  const mine = [p.brand, ...p.aliases]
  const seen = new Map<string, { name: string; answers: number }>()
  for (const a of ok) for (const n of namesIn(a.text)) {
    if ([...mine, ...p.rivals.map((r) => r.name), ...p.ignored].some((x) => same(x, n))) continue
    const k = n.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
    const s = seen.get(k) ?? { name: n, answers: 0 }
    s.answers++; seen.set(k, s)
  }
  const suggested = [...seen.values()].filter((s) => s.answers > 1).sort((a, b) => b.answers - a.answers).slice(0, 12)
  const brands = [you, ...typed, ...suggested.map((s) => ({ id: `f:${s.name}`, name: s.name, you: false, found: true }))]
  const tests = brands.map((b) => ({ b, re: nameTest(b.you ? mine : [b.name]) }))

  const look = (a: Answer): Cell => {
    const text = visible(a.text)
    const at = tests.map(({ b, re }) => ({ id: b.id, i: re ? text.search(re) : -1 })).filter((x) => x.i >= 0).sort((x, y) => x.i - y.i)
    const rank = at.findIndex((x) => x.id === 'you')
    return { answer: a, named: at.map((x) => x.id), rank: rank < 0 ? null : rank + 1, cited: a.sources.some((s) => s.cited && under(hostOf(s), p.domain)) }
  }
  const mineRe = nameTest([...mine, p.domain])
  const byId = new Map(brands.map((b) => [b.id, b]))
  const rows: Row[] = p.prompts.map((prompt) => {
    const cells: Row['cells'] = {}
    for (const a of ai) if (a.prompt === prompt) cells[a.engine] = look(a)
    const list = Object.values(cells).filter((c) => c.answer.status === 'ok')
    const count = new Map<string, { n: number; rank: number }>()
    for (const c of list) c.named.forEach((id, i) => { const x = count.get(id) ?? { n: 0, rank: 0 }; x.n++; x.rank += i; count.set(id, x) })
    const best = [...count].filter(([id]) => id !== 'you').sort((a, b) => b[1].n - a[1].n || a[1].rank / a[1].n - b[1].rank / b[1].n)[0]
    const mineCount = count.get('you'), named = mineCount?.n ?? 0
    // Named equally often? Then whoever is usually named first leads.
    const ahead = !!mineCount && (!best || named > best[1].n || (named === best[1].n && mineCount.rank <= best[1].rank))
    const owner = !list.length ? 'unknown' : ahead ? 'you' : best ? 'rival' : 'open'
    return { prompt, asksForYou: !!mineRe?.test(prompt), cells, owner, rival: best ? byId.get(best[0])!.name : null, named, answered: list.length }
  })

  // A question with your name in it nearly always gets your name back, so it is left out of every share.
  const fair = rows.filter((r) => !r.asksForYou).flatMap((r) => Object.values(r.cells)).filter((c) => c.answer.status === 'ok')
  const mentions = fair.reduce((n, c) => n + c.named.length, 0)
  const standings = brands.map((brand): Standing => {
    const inIt = fair.filter((c) => c.named.includes(brand.id))
    const byEngine: Standing['byEngine'] = {}
    for (const c of fair) { const e = (byEngine[c.answer.engine] ??= { named: 0, of: 0 }); e.of++; if (c.named.includes(brand.id)) e.named++ }
    return { brand, answers: inIt.length, share: fair.length ? inIt.length / fair.length : 0, voice: mentions ? inIt.length / mentions : 0, rank: inIt.length ? inIt.reduce((n, c) => n + c.named.indexOf(brand.id) + 1, 0) / inIt.length : null, byEngine }
  }).sort((a, b) => b.answers - a.answers || Number(b.brand.you) - Number(a.brand.you))

  const sites = new Map<string, SourceSite & { map: Map<string, { url: string; title: string; answers: number }> }>()
  const citing = { answers: 0, you: 0 }
  for (const r of rows) for (const c of Object.values(r.cells)) {
    const cited = c.answer.sources.filter((s) => s.cited)
    if (c.answer.status !== 'ok' || !cited.length) continue
    citing.answers++; if (c.cited) citing.you++
    const hosts = new Set<string>()
    for (const s of cited) {
      const host = hostOf(s)
      if (host === 'unknown') continue
      const kind: SiteKind = under(host, p.domain) ? 'you' : p.rivals.some((x) => under(host, x.domain)) ? 'rival' : REVIEWS.test(host) ? 'reviews' : COMMUNITY.test(host) ? 'community' : REFERENCE.test(host) ? 'reference' : 'other'
      const x: SourceSite & { map: Map<string, { url: string; title: string; answers: number }> } = sites.get(host) ?? { host, kind, answers: 0, engines: [], pages: [], prompts: [], withYou: 0, withRival: 0, map: new Map() }
      sites.set(host, x)
      if (!hosts.has(host)) { hosts.add(host); x.answers++; if (c.rank) x.withYou++; if (c.named.some((n) => n !== 'you')) x.withRival++; if (!x.engines.includes(c.answer.engine)) x.engines.push(c.answer.engine); if (!x.prompts.includes(r.prompt)) x.prompts.push(r.prompt) }
      const page = x.map.get(s.url) ?? { url: s.url, title: s.title, answers: 0 }
      page.answers++; x.map.set(s.url, page)
    }
  }

  const search: SearchRow[] = p.prompts.map((prompt) => {
    const places: SearchRow['places'] = {}
    for (const a of run.answers) if (a.prompt === prompt && engine(a.engine).kind === 'search') {
      const mineHit = a.hits.find((h) => under(hostOf(h), p.domain))
      places[a.engine] = { you: mineHit?.position ?? null, page: mineHit?.url ?? null, first: a.hits[0] ? hostOf(a.hits[0]) : null, ...(a.problem && { problem: a.problem }) }
    }
    return { prompt, places }
  }).filter((r) => Object.keys(r.places).length)

  const problems = new Map<string, Measured['problems'][number]>()
  for (const a of run.answers) if (a.status === 'error') { const k = a.engine + a.problem; const x = problems.get(k) ?? { engine: a.engine, problem: a.problem ?? 'No answer.', count: 0 }; x.count++; problems.set(k, x) }

  const tally = (named: boolean, cited: boolean) => fair.filter((c) => !!c.rank === named && c.cited === cited).length
  const asked = new Map<string, { text: string; n: number }>()
  for (const a of run.answers) if (p.prompts.includes(a.prompt)) for (const text of a.asks ?? []) {
    if (p.prompts.some((q) => same(q, text)) || p.ignored.some((q) => same(q, text))) continue
    const k = text.toLowerCase(), x = asked.get(k) ?? { text, n: 0 }
    x.n++; asked.set(k, x)
  }

  return {
    outcome: { both: tally(true, true), namedOnly: tally(true, false), citedOnly: tally(false, true), neither: tally(false, false) },
    asks: [...asked.values()].sort((a, b) => b.n - a.n).slice(0, 20).map((x) => x.text),
    at: run.at, rows, standings, suggested, search, citing, problems: [...problems.values()],
    open: { answers: fair.length, named: fair.filter((c) => c.rank).length, cited: fair.filter((c) => c.cited).length },
    sites: [...sites.values()].map(({ map, ...s }) => ({ ...s, pages: [...map.values()].sort((a, b) => b.answers - a.answers) })).sort((a, b) => b.answers - a.answers || a.host.localeCompare(b.host)),
  }
}

export const enginesIn = (run: Run, kind: 'ai' | 'search') => ENGINES.filter((e) => e.kind === kind && run.answers.some((a) => a.engine === e.id))
