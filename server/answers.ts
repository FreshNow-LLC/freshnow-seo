import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { canWrite, ENGINES, EngineError, placeName, plan, runJob, tidy, write, type Http, type Job } from '../core/answers/engines.ts'
import { measure } from '../core/answers/measure.ts'
import { publish, PublishError } from '../core/answers/publish.ts'
import { brief, chancesFor, checkDraft, readDraft, slugify } from '../core/answers/write.ts'
import { readPages, readSite } from '../core/answers/read.ts'
import type { Answer, Past, Project, ProjectState, Run, ScanProgress, ToolState } from '../core/answers/types.ts'
import { CheckError } from '../core/types.ts'
import { cleanProject, getDrafts, getKeys, getProject, getRuns, home, listSites, saveDrafts, saveProject, saveRun, setKey } from './store.ts'

export interface Options { http?: Http; allowPrivate?: boolean }

const need = async (domain: unknown): Promise<Project> => {
  const p = await getProject(String(domain ?? ''))
  if (!p) throw new CheckError('That site isn\'t set up yet', 'Open Set up and save it first.')
  return p
}
/** Empty for scans that didn't name a town, which is also what older scans look like. */
const placeKey = (p: Project) => (placeName(p) ? placeName(p, true) : '')
const toPast = (r: Run, p: Project): Past => { const m = measure(r, p); return { at: r.at, answers: m.open.answers, named: m.open.named, cited: m.open.cited, brands: m.standings.filter((s) => !s.brand.found).map((s) => ({ name: s.brand.name, you: s.brand.you, share: s.share })) } }

async function load(p: Project): Promise<ProjectState> {
  const runs = await getRuns(p.domain)
  const run = runs.at(-1) ?? null
  // Only scans from the same place that finished and asked at least half of today's questions can be compared.
  const fair = runs.filter((r) => r !== run && !r.partial && (r.place ?? '') === (run?.place ?? '') && p.prompts.filter((q) => r.answers.some((a) => a.prompt === q)).length * 2 >= p.prompts.length)
  return { project: p, run, past: fair.map((r) => toPast(r, p)).filter((x) => x.answers), drafts: await getDrafts(p.domain) }
}
const state = async (): Promise<ToolState> => { const keys = await getKeys(); return { domains: await listSites(), keys: Object.fromEntries(Object.keys(keys).map((k) => [k, true])), canWrite: canWrite(keys), folder: home() } }

let scanning = false
async function scan(p: Project, send: (x: ScanProgress) => void, signal: AbortSignal, http?: Http) {
  if (scanning) throw new CheckError('A scan is already running', 'Wait for it to finish, or stop it first.')
  const keys = await getKeys()
  const jobs = plan(p.prompts, p.engines, keys)
  if (!jobs.length) throw new CheckError(p.prompts.length ? 'No service is connected yet' : 'There are no questions to ask yet', 'Open Set up to finish.')
  scanning = true
  try {
    const at = new Date().toISOString(), answers: Answer[] = [], total = jobs.reduce((n, j) => n + j.engines.length, 0)
    const refused = new Map<string, string>()
    const next = jobs[Symbol.iterator]()
    const worker = async () => {
      for (let j = next.next(); !j.done; j = next.next()) {
        signal.throwIfAborted()
        const job: Job = j.value
        // A key that was refused once will be refused every time, so stop asking.
        const no = refused.get(job.key)
        const got: Answer[] = no ? job.engines.map((engine) => ({ prompt: job.prompt, engine, at: new Date().toISOString(), status: 'error', text: '', sources: [], hits: [], problem: no })) : await runJob(job, keys, p, http, signal)
        for (const a of got) {
          if (a.problem && /did not accept/.test(a.problem)) refused.set(job.key, a.problem)
          answers.push(a); send({ type: 'answer', answer: a, done: answers.length, total })
        }
      }
    }
    const ends = await Promise.allSettled(Array.from({ length: 4 }, worker))
    const failed = ends.find((e) => e.status === 'rejected')
    if (failed && !signal.aborted) throw (failed as PromiseRejectedResult).reason
    const run: Run = { id: at.replace(/[:.]/g, '-'), at, domain: p.domain, answers, place: placeKey(p), ...(signal.aborted && { partial: true }) }
    if (answers.some((a) => a.status !== 'error')) await saveRun(run)
    if (!signal.aborted) send({ type: 'done', run })
  } finally { scanning = false }
}

const DO: Record<string, (body: any, o: Options) => Promise<unknown>> = {
  key: async (b) => { await setKey(b.id, b.value); return state() },
  project: async (b) => { const p = cleanProject(b.project); await saveProject(p); return load(p) },
  open: async (b) => load(await need(b.domain)),
  paste: async (b) => {
    const p = await need(b.domain)
    const text = String(b.text ?? '').slice(0, 40_000)
    if (!p.prompts.includes(b.prompt) || !ENGINES.some((e) => e.id === b.engine && e.kind === 'ai') || !text.trim()) throw new CheckError('Paste an answer first', 'Copy the whole answer from the assistant, links included.')
    const at = new Date().toISOString()
    const run = (await getRuns(p.domain)).at(-1) ?? { id: at.replace(/[:.]/g, '-'), at, domain: p.domain, answers: [], place: placeKey(p) }
    const urls = [...text.matchAll(/https?:\/\/[^\s)\]>"']+/g)].map((m) => ({ url: m[0].replace(/[.,;:]+$/, ''), cited: true }))
    run.answers = [...run.answers.filter((a) => a.prompt !== b.prompt || a.engine !== b.engine), { prompt: b.prompt, engine: b.engine, at, status: 'ok', text, sources: tidy(urls), hits: [], pasted: true }]
    await saveRun(run)
    return load(p)
  },
  draft: async (b, o) => {
    const p = await need(b.domain), run = (await getRuns(p.domain)).at(-1)
    const chance = run && chancesFor(run, p).find((c) => c.prompt === b.prompt)
    const [site, sources] = await Promise.all([readSite(p.domain.replace('_', ':'), String(b.prompt), o.allowPrivate), readPages((chance?.sources ?? []).slice(0, 4), o.allowPrivate)])
    if (!site.length) throw new CheckError(`Could not read ${p.domain}`, 'The draft can only use facts from your site, so it has to be online and readable.')
    const at = new Date().toISOString()
    const draft = { ...readDraft(await write(brief(p, String(b.prompt).slice(0, 300), site, sources, at.slice(0, 10)), await getKeys(), o.http), String(b.prompt), site.map((s) => s.text).join('\n'), at), id: randomBytes(6).toString('hex') }
    await saveDrafts(p.domain, [draft, ...(await getDrafts(p.domain))])
    return load(p)
  },
  edit: async (b) => {
    const p = await need(b.domain), all = await getDrafts(p.domain), d = all.find((x) => x.id === b.id)
    if (!d) throw new CheckError('That draft is gone', 'Write it again.')
    for (const k of ['title', 'description', 'body'] as const) if (typeof b[k] === 'string') d[k] = b[k].slice(0, 100_000)
    if (typeof b.slug === 'string') d.slug = slugify(b.slug)
    await saveDrafts(p.domain, b.remove === true ? all.filter((x) => x !== d) : all)
    return load(p)
  },
  publish: async (b, o) => {
    const p = await need(b.domain), all = await getDrafts(p.domain), d = all.find((x) => x.id === b.id)
    if (!d) throw new CheckError('That draft is gone', 'Write it again.')
    if (d.published) throw new CheckError('That page is already out', d.published.url)
    if (!p.publish) throw new CheckError('Choose where pages go first', 'Open Set up, then Publishing.')
    const stop = checkDraft(d, p).find((c) => c.level === 'stop')
    if (stop) throw new CheckError('This page isn\'t ready', stop.text)
    const at = new Date().toISOString()
    d.published = { ...(await publish(d, p.publish, await getKeys(), at.slice(0, 10), o.http)), at }
    await saveDrafts(p.domain, all)
    return load(p)
  },
}

/** Every change takes a JSON POST, which a page on another site can't send here without the browser refusing. */
export async function answers(path: string, req: IncomingMessage, res: ServerResponse, o: Options) {
  const reply = (code: number, body: unknown) => { res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }).end(JSON.stringify(body)) }
  const what = path.slice('/api/answers/'.length)
  try {
    if (req.method === 'GET' && what === 'state') return reply(200, await state())
    if (req.method !== 'POST' || !/^application\/json\b/.test(req.headers['content-type'] ?? '')) return reply(405, {})
    let raw = ''
    for await (const c of req) { raw += c; if (raw.length > 400_000) return reply(413, { message: 'That is too long.', hint: 'Shorten it and try again.' }) }
    let body: any
    try { body = JSON.parse(raw) ?? {} } catch { return reply(400, {}) }
    if (what === 'scan') {
      const p = await need(body.domain)
      const stop = new AbortController()
      res.on('close', () => stop.abort())
      res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
      const send = (x: ScanProgress) => { if (!stop.signal.aborted) res.write(JSON.stringify(x) + '\n') }
      try { await scan(p, send, stop.signal, o.http) } catch (err) { if (!stop.signal.aborted) send({ type: 'error', ...plain(err) }) }
      return void res.end()
    }
    if (!Object.hasOwn(DO, what)) return reply(404, {})
    return reply(200, await DO[what](body, o))
  } catch (err) { return reply(400, plain(err)) }
}

function plain(err: unknown): { message: string; hint: string } {
  if (err instanceof CheckError) return { message: err.message, hint: err.hint }
  if (err instanceof EngineError || err instanceof PublishError) return { message: err.message, hint: '' }
  console.error(err)
  return { message: 'Something went wrong in the tool', hint: 'Look at the terminal window for details, then try again.' }
}
