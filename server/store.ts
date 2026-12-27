import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { randomBytes } from 'node:crypto'
import { toUrl } from '../core/crawl.ts'
import { ENGINES, KEYS, type Keys } from '../core/answers/engines.ts'
import type { Draft, KeyId, Project, Run } from '../core/answers/types.ts'
import { CheckError } from '../core/types.ts'

/** Everything stays in one folder in the person's home. Keys are in their own file that only they can read. */
export const home = () => process.env.FRESHNOW_SEO_HOME || join(homedir(), '.freshnow-seo')

async function read<T>(file: string, otherwise: T): Promise<T> {
  let raw: string
  try { raw = await readFile(file, 'utf8') } catch (err) { if ((err as { code?: string }).code === 'ENOENT') return otherwise; throw err }
  try { return JSON.parse(raw) as T } catch { throw new CheckError(`${file} is damaged`, 'Move that file somewhere else and try again. The tool will start a new one.') }
}
/** Writes to a second file first, so a crash can't leave half a file behind. */
async function save(file: string, data: unknown) {
  const tmp = `${file}.${randomBytes(4).toString('hex')}.tmp`
  await writeFile(tmp, JSON.stringify(data, null, 1), { mode: 0o600 })
  await rename(tmp, file)
}
const folder = async (domain: string) => {
  if (!/^[a-z0-9][a-z0-9.-]*(_\d+)?$/.test(domain)) throw new CheckError('That website address can\'t be used', 'Type it like example.com.')
  const d = join(home(), 'sites', domain)
  await mkdir(join(d, 'scans'), { recursive: true, mode: 0o700 })
  return d
}

const SECRETS: KeyId[] = [...KEYS.map((k) => k.id), 'github', 'wordpress']
const ENV: Record<string, string> = { ...Object.fromEntries(KEYS.map((k) => [k.id, k.env])), github: 'FRESHNOW_SEO_GITHUB_TOKEN', wordpress: 'WORDPRESS_APP_PASSWORD' }
export async function getKeys(): Promise<Keys> {
  const saved = await read<Keys>(join(home(), 'keys.json'), {})
  return Object.fromEntries(SECRETS.map((k) => [k, saved[k] || process.env[ENV[k]]]).filter(([, v]) => v)) as Keys
}
export async function setKey(id: unknown, value: unknown) {
  if (!SECRETS.includes(id as KeyId) || typeof value !== 'string' || value.length > 1000 || /[\r\n]/.test(value.trim())) throw new CheckError('That key can\'t be saved', 'Copy it again, on one line.')
  await mkdir(home(), { recursive: true, mode: 0o700 })
  const file = join(home(), 'keys.json')
  const saved = await read<Keys>(file, {})
  if (value.trim()) saved[id as KeyId] = value.trim(); else delete saved[id as KeyId]
  await save(file, saved)
}

const words = (v: unknown, max: number, len: number) => [...new Set((Array.isArray(v) ? v : []).map((x) => String(x).replace(/\s+/g, ' ').trim().slice(0, len)).filter(Boolean))].slice(0, max)

const spot = (v: unknown) => String(v ?? '').replace(/[^\p{L}\p{N} .'’-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 60)

export function cleanProject(x: any): Project {
  const u = toUrl(String(x?.domain ?? ''))
  const domain = u.hostname.replace(/^www\./, '') + (u.port ? `_${u.port}` : '')
  const brand = String(x.brand ?? '').trim().slice(0, 80)
  if (brand.length < 2) throw new CheckError('Add your business name', 'It is what the tool looks for in each answer.')
  const t = x.publish
  const publish: Project['publish'] = t?.kind === 'github' && t.repo ? { kind: 'github', repo: String(t.repo).trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, ''), branch: String(t.branch || 'main').trim(), folder: String(t.folder ?? '').trim(), mode: t.mode === 'commit' ? 'commit' : 'pull' }
    : t?.kind === 'wordpress' && t.url ? { kind: 'wordpress', url: toUrl(String(t.url)).href, user: String(t.user ?? '').trim(), status: t.status === 'publish' ? 'publish' : 'draft' } : null
  return {
    domain, brand, publish, aliases: words(x.aliases, 10, 80), ignored: words(x.ignored, 200, 80), prompts: words(x.prompts, 50, 300),
    rivals: (Array.isArray(x.rivals) ? x.rivals : []).map((r: any) => ({ name: String(r?.name ?? '').trim().slice(0, 80), domain: String(r?.domain ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^www\.|\/.*$/g, '') || undefined })).filter((r: { name: string }) => r.name.length > 1).slice(0, 20),
    engines: ENGINES.map((e) => e.id).filter((e) => (x.engines ?? []).includes(e)), country: /^[a-z]{2}$/i.test(x.country) ? x.country.toLowerCase() : 'us',
    ...(spot(x.city) && { city: spot(x.city) }), ...(spot(x.region) && { region: spot(x.region) }),
  }
}

export const listSites = async () => { try { return (await readdir(join(home(), 'sites'))).filter((d) => !d.startsWith('.')).sort() } catch { return [] } }
export const getProject = async (domain: string) => read<Project | null>(join(await folder(domain), 'project.json'), null)
export const saveProject = async (p: Project) => save(join(await folder(p.domain), 'project.json'), p)
export const saveRun = async (r: Run) => save(join(await folder(r.domain), 'scans', `${r.id}.json`), r)
export async function getRuns(domain: string): Promise<Run[]> {
  const dir = join(await folder(domain), 'scans')
  const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort().slice(-60)
  return Promise.all(files.map((f) => read<Run>(join(dir, f), null as never)))
}
export const getDrafts = async (domain: string) => read<Draft[]>(join(await folder(domain), 'drafts.json'), [])
export const saveDrafts = async (domain: string, d: Draft[]) => save(join(await folder(domain), 'drafts.json'), d)
