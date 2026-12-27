import type { Answer, Engine, EngineId, Hit, KeyId, Source } from './types.ts'

export const ENGINES: Engine[] = [
  { id: 'chatgpt', name: 'ChatGPT', kind: 'ai', key: 'openai', ask: 'https://chatgpt.com/?q=' },
  { id: 'perplexity', name: 'Perplexity', kind: 'ai', key: 'perplexity', ask: 'https://www.perplexity.ai/search?q=' },
  { id: 'gemini', name: 'Gemini', kind: 'ai', key: 'gemini', ask: 'https://gemini.google.com/app' },
  { id: 'ai-overview', name: 'AI Overviews', kind: 'ai', key: 'serpapi', ask: 'https://www.google.com/search?q=' },
  { id: 'ai-mode', name: 'Google AI Mode', kind: 'ai', key: 'serpapi', ask: 'https://www.google.com/search?udm=50&q=' },
  { id: 'claude', name: 'Claude', kind: 'ai', key: 'anthropic', ask: 'https://claude.ai/new?q=' },
  { id: 'copilot', name: 'Copilot', kind: 'ai', key: 'serpapi', ask: 'https://www.bing.com/copilotsearch?q=' },
  { id: 'google', name: 'Google', kind: 'search', key: 'serpapi', ask: 'https://www.google.com/search?q=' },
  { id: 'bing', name: 'Bing', kind: 'search', key: 'serpapi', ask: 'https://www.bing.com/search?q=' },
  { id: 'duckduckgo', name: 'DuckDuckGo', kind: 'search', key: 'serpapi', ask: 'https://duckduckgo.com/?q=' },
  { id: 'yahoo', name: 'Yahoo', kind: 'search', key: 'serpapi', ask: 'https://search.yahoo.com/search?p=' },
  { id: 'yandex', name: 'Yandex', kind: 'search', key: 'serpapi', ask: 'https://yandex.com/search/?text=' },
]
export const engine = (id: EngineId): Engine => ENGINES.find((e) => e.id === id)!

export const KEYS: { id: KeyId; name: string; env: string; get: string; note: string }[] = [
  { id: 'serpapi', name: 'SerpApi', env: 'SERPAPI_KEY', get: 'https://serpapi.com/manage-api-key', note: 'AI Overviews, AI Mode, Copilot and every search engine. Has a free monthly allowance.' },
  { id: 'gemini', name: 'Google Gemini', env: 'GEMINI_API_KEY', get: 'https://aistudio.google.com/apikey', note: 'Gemini, and writing drafts.' },
  { id: 'openai', name: 'OpenAI', env: 'OPENAI_API_KEY', get: 'https://platform.openai.com/api-keys', note: 'ChatGPT, and writing drafts. Pay per use, separate from a ChatGPT plan.' },
  { id: 'perplexity', name: 'Perplexity', env: 'PERPLEXITY_API_KEY', get: 'https://www.perplexity.ai/account/api', note: 'Perplexity. Pay per use.' },
  { id: 'anthropic', name: 'Anthropic', env: 'ANTHROPIC_API_KEY', get: 'https://platform.claude.com/settings/keys', note: 'Claude, and writing drafts. Pay per use, separate from a Claude plan.' },
]

/** Model names change often, so each can be replaced without touching the code. */
export const model = {
  openai: () => process.env.OPENAI_MODEL || 'gpt-6.3-astra',
  perplexity: () => process.env.PERPLEXITY_MODEL || 'perplexity/sonar',
  gemini: () => process.env.GEMINI_MODEL || 'gemini-3.8-flash',
  anthropic: () => process.env.ANTHROPIC_MODEL || 'claude-sonnet-5-6',
}

export type Http = typeof fetch
export type Keys = Partial<Record<KeyId, string>>

/** A problem worth showing as it is. Never holds a key or a request address. */
export class EngineError extends Error {}

const LIMIT = 8_000_000

async function call(http: Http, who: string, url: string, init: RequestInit, signal?: AbortSignal): Promise<any> {
  let res: Response
  const timeout = AbortSignal.timeout(150_000)
  try { res = await http(url, { ...init, redirect: 'error', signal: signal ? AbortSignal.any([signal, timeout]) : timeout }) } catch {
    signal?.throwIfAborted()
    throw new EngineError(timeout.aborted ? `${who} took too long to answer.` : `Could not reach ${who}. Check your internet connection.`)
  }
  const raw = (await res.text()).slice(0, LIMIT)
  let data: any = null
  try { data = JSON.parse(raw) } catch { /* handled below */ }
  if (res.ok && data) return data
  if (res.status === 401 || res.status === 403) throw new EngineError(`${who} did not accept your key.`)
  if (res.status === 402 || res.status === 429) throw new EngineError(`${who} says you are out of credit or asking too fast.`)
  const said = data?.error?.message ?? data?.error ?? data?.message
  throw new EngineError(`${who} answered with an error (${res.status})${typeof said === 'string' ? `: ${said.slice(0, 160)}` : ''}`)
}
const post = (body: unknown, headers: Record<string, string>): RequestInit => ({ method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) })

/** Keeps the first mention of each address; one that was pointed to beats one that was only read. */
export function tidy(list: { url?: unknown; title?: unknown; cited: boolean }[]): Source[] {
  const out = new Map<string, Source>()
  for (const s of list) {
    if (typeof s.url !== 'string' || !/^https?:\/\//i.test(s.url)) continue
    let url: string
    try { const u = new URL(s.url); u.hash = ''; for (const k of [...u.searchParams.keys()]) if (/^utm_|^srsltid$/.test(k)) u.searchParams.delete(k); url = u.href } catch { continue }
    const old = out.get(url)
    if (old) { old.cited ||= s.cited; continue }
    out.set(url, { url, title: typeof s.title === 'string' ? s.title.slice(0, 200) : '', cited: s.cited })
  }
  return [...out.values()]
}

/** Every text part under a node, with its citations. */
function parts(node: any, found: { text: string; notes: any[] }[] = []) {
  if (Array.isArray(node)) for (const x of node) parts(x, found)
  else if (node && typeof node === 'object') {
    if (typeof node.text === 'string') found.push({ text: node.text, notes: [...(node.annotations ?? []), ...(node.citations ?? [])] })
    else for (const v of Object.values(node)) if (v && typeof v === 'object') parts(v, found)
  }
  return found
}
type Got = { text: string; sources: Source[] }
const fromParts = (ps: ReturnType<typeof parts>, read: { url?: unknown; title?: unknown }[] = []): Got => ({
  text: ps.map((p) => p.text).join(''),
  sources: tidy([...ps.flatMap((p) => p.notes.map((n) => ({ url: n.url, title: n.title, cited: true }))), ...read.map((r) => ({ url: r.url, title: r.title, cited: false }))]),
})

export interface Place { country: string; city?: string; region?: string }
export function placeName(p: Place, withCountry = false): string {
  const parts = [p.city, p.region].filter(Boolean)
  let country = p.country.toUpperCase()
  try { country = new Intl.DisplayNames(['en'], { type: 'region' }).of(country) ?? country } catch { /* keep the letters */ }
  return parts.length ? [...parts, ...(withCountry ? [country] : [])].join(', ') : ''
}
/** The form OpenAI, Anthropic and Perplexity share. */
const at = (p: Place) => ({ country: p.country.toUpperCase(), ...(p.city && { city: p.city }), ...(p.region && { region: p.region }) })
/** For services with no setting for it, the question says where the person is. */
export const askFrom = (q: string, p: Place) => (placeName(p) ? `${q}\n\n(I'm in ${placeName(p, true)}.)` : q)
const ANYWHERE: Place = { country: 'us' }

async function openai(q: string, key: string, search: boolean, place: Place, http: Http, signal?: AbortSignal): Promise<Got> {
  const d = await call(http, 'OpenAI', 'https://api.openai.com/v1/responses', post({ model: model.openai(), input: q, ...(search && { tools: [{ type: 'web_search', user_location: { type: 'approximate', ...at(place) } }], include: ['web_search_call.action.sources'] }) }, { authorization: `Bearer ${key}` }), signal)
  const out: any[] = d.output ?? []
  return fromParts(parts(out.filter((o) => o.type === 'message').map((o) => o.content)), out.filter((o) => o.type === 'web_search_call').flatMap((o) => o.action?.sources ?? []))
}

async function anthropic(q: string, key: string, search: boolean, place: Place, http: Http, signal?: AbortSignal): Promise<Got> {
  const d = await call(http, 'Anthropic', 'https://api.anthropic.com/v1/messages', post({ model: model.anthropic(), max_tokens: 8000, messages: [{ role: 'user', content: q }], ...(search && { tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 4, user_location: { type: 'approximate', ...at(place) } }] }) }, { 'x-api-key': key, 'anthropic-version': '2023-06-01' }), signal)
  const c: any[] = d.content ?? []
  return fromParts(parts(c.filter((b) => b.type === 'text')), c.filter((b) => b.type === 'web_search_tool_result' && Array.isArray(b.content)).flatMap((b) => b.content))
}

async function gemini(q: string, key: string, search: boolean, http: Http, signal?: AbortSignal): Promise<Got> {
  const d = await call(http, 'Gemini', 'https://generativelanguage.googleapis.com/v1beta/interactions', post({ model: model.gemini(), input: q, ...(search && { tools: [{ type: 'google_search' }] }) }, { 'x-goog-api-key': key }), signal)
  return fromParts(parts((d.steps ?? []).filter((s: any) => s.type === 'model_output')))
}

async function perplexity(q: string, key: string, place: Place, http: Http, signal?: AbortSignal): Promise<Got> {
  const d = await call(http, 'Perplexity', 'https://api.perplexity.ai/v1/agent', post({ model: model.perplexity(), input: q, tools: [{ type: 'web_search', user_location: at(place) }], instructions: 'Search the web before answering, and mark each source you use like [1].' }, { authorization: `Bearer ${key}` }), signal)
  const out: any[] = d.output ?? []
  const got = fromParts(parts(out.filter((o) => o.type === 'message').map((o) => o.content)))
  const used = new Set([...got.text.matchAll(/\[(\d+)\]/g)].map((m) => Number(m[1])))
  const results = out.filter((o) => o.type === 'search_results').flatMap((o) => o.results ?? [])
  return { text: got.text, sources: tidy([...got.sources, ...results.map((r, i) => ({ url: r.url, title: r.title, cited: used.has(Number(r.id ?? i + 1)) }))]) }
}

/** SerpApi's answer blocks, back to plain text. */
export function blocksToText(blocks: any[] = []): string {
  return blocks.map((b) => {
    const head = b.title && b.snippet ? `**${b.title}** ` : (b.title ?? '')
    const inner = [...(Array.isArray(b.list) ? [b.list.map((i: any) => `- ${blocksToText([i])}`).join('\n')] : []), ...(Array.isArray(b.text_blocks) ? [blocksToText(b.text_blocks)] : []), ...(Array.isArray(b.table) ? [b.table.map((r: any) => (Array.isArray(r) ? r.join(' | ') : '')).join('\n')] : [])]
    return [`${b.type === 'heading' ? '### ' : ''}${head}${b.snippet ?? ''}`, ...inner].filter(Boolean).join('\n')
  }).filter(Boolean).join('\n\n')
}
const overview = (o: any): Got => ({ text: o?.reconstructed_markdown || blocksToText(o?.text_blocks), sources: tidy((o?.references ?? []).map((r: any) => ({ url: r.link, title: r.title, cited: true }))) })
const hits = (d: any): Hit[] => (d.organic_results ?? []).filter((r: any) => typeof r.link === 'string').slice(0, 10).map((r: any, i: number) => ({ position: Number(r.position) || i + 1, url: r.link, title: String(r.title ?? '').slice(0, 200) }))

const asks = (d: any): string[] => (d.related_questions ?? []).map((x: any) => x?.question).filter((x: unknown): x is string => typeof x === 'string' && x.length < 200).slice(0, 8)

function serp(params: Record<string, string>, key: string, http: Http, signal?: AbortSignal) {
  return call(http, 'SerpApi', `https://serpapi.com/search?${new URLSearchParams({ ...params, api_key: key })}`, {}, signal).then((d) => {
    if (d.error && !/hasn't returned any results|no results/i.test(d.error)) throw new EngineError(`SerpApi: ${String(d.error).slice(0, 160)}`)
    return d
  })
}
const where = (p: Place): Record<string, string> => (placeName(p) ? { location: placeName(p, true) } : {})
const SERP: Partial<Record<EngineId, (q: string, p: Place) => Record<string, string>>> = {
  google: (q, p) => ({ engine: 'google', q, gl: p.country, hl: 'en', ...where(p) }),
  bing: (q, p) => ({ engine: 'bing', q, ...(placeName(p) ? where(p) : { cc: p.country }) }),
  duckduckgo: (q, { country: c }) => ({ engine: 'duckduckgo', q: q.slice(0, 500), kl: c === 'us' ? 'us-en' : c === 'gb' ? 'uk-en' : c === 'au' ? 'au-en' : c === 'ca' ? 'ca-en' : 'wt-wt' }),
  yahoo: (q, { country: c }) => ({ engine: 'yahoo', p: q, vc: c === 'gb' ? 'uk' : c }),
  yandex: (q) => ({ engine: 'yandex', text: q.slice(0, 400) }),
}

/** One request can serve two engines: Google's page holds both its results and its AI Overview. */
export interface Job { prompt: string; engines: EngineId[]; key: KeyId }
export function plan(prompts: string[], engines: EngineId[], keys: Keys): Job[] {
  const on = engines.filter((e) => keys[engine(e).key])
  return prompts.flatMap((prompt) => {
    const google: EngineId[] = on.filter((e) => e === 'google' || e === 'ai-overview')
    return [...on.filter((e) => !google.includes(e)).map((e) => ({ prompt, engines: [e], key: engine(e).key })), ...(google.length ? [{ prompt, engines: google, key: 'serpapi' as KeyId }] : [])]
  })
}

export async function runJob(job: Job, keys: Keys, place: Place, http: Http = fetch, signal?: AbortSignal): Promise<Answer[]> {
  const base = (id: EngineId, x: Partial<Answer>): Answer => ({ prompt: job.prompt, engine: id, at: new Date().toISOString(), status: 'ok', text: '', sources: [], hits: [], ...x })
  const ai = (id: EngineId, g: Got) => base(id, g.text.trim() ? { ...g, text: g.text.slice(0, 40_000) } : { status: 'none' })
  const key = keys[job.key]!, q = job.prompt, e = job.engines[0]
  try {
    if (e === 'chatgpt') return [ai(e, await openai(q, key, true, place, http, signal))]
    if (e === 'claude') return [ai(e, await anthropic(q, key, true, place, http, signal))]
    if (e === 'gemini') return [ai(e, await gemini(askFrom(q, place), key, true, http, signal))]
    if (e === 'perplexity') return [ai(e, await perplexity(q, key, place, http, signal))]
    if (e === 'ai-mode') return [ai(e, overview(await serp({ engine: 'google_ai_mode', q, gl: place.country, hl: 'en', ...where(place) }, key, http, signal)))]
    if (e === 'copilot') return [ai(e, overview(await serp({ engine: 'bing_copilot', q: askFrom(q, place) }, key, http, signal)))]
    const d = await serp(SERP[e === 'ai-overview' ? 'google' : e]!(q, place), key, http, signal)
    const out: Answer[] = []
    for (const id of job.engines) {
      if (id !== 'ai-overview') { out.push(base(id, { hits: hits(d), ...(id === 'google' && { asks: asks(d) }) })); continue }
      try {
        // Google sometimes sends the overview separately. The token lasts about a minute, so use it at once.
        const o = d.ai_overview?.page_token ? (await serp({ engine: 'google_ai_overview', page_token: d.ai_overview.page_token }, key, http, signal)).ai_overview : d.ai_overview
        out.push(ai(id, overview(o)))
      } catch (err) { if (!(err instanceof EngineError)) throw err; out.push(base(id, { status: 'error', problem: err.message })) }
    }
    return out
  } catch (err) {
    if (!(err instanceof EngineError)) throw err
    return job.engines.map((id) => base(id, { status: 'error', problem: err.message }))
  }
}

const WRITERS: KeyId[] = ['anthropic', 'openai', 'gemini']
export const canWrite = (keys: Keys) => WRITERS.some((k) => keys[k])

/** Plain writing, with no web search, on whichever key is there. */
export async function write(prompt: string, keys: Keys, http: Http = fetch, signal?: AbortSignal): Promise<string> {
  const k = WRITERS.find((x) => keys[x])
  if (!k) throw new EngineError('Writing needs an Anthropic, OpenAI or Gemini key.')
  const got = k === 'anthropic' ? await anthropic(prompt, keys[k]!, false, ANYWHERE, http, signal) : k === 'openai' ? await openai(prompt, keys[k]!, false, ANYWHERE, http, signal) : await gemini(prompt, keys[k]!, false, http, signal)
  if (!got.text.trim()) throw new EngineError('The AI sent back an empty answer. Try again.')
  return got.text
}
