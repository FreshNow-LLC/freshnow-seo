import { toHtml } from './html.ts'
import type { Http, Keys } from './engines.ts'
import { slugify } from './write.ts'
import type { Draft, GitHubTarget, WordPressTarget } from './types.ts'

export class PublishError extends Error {}

const json = async (res: Response) => { try { return await res.json() as any } catch { return null } }

export function toFile(d: Draft, day: string): string {
  return `---\ntitle: ${JSON.stringify(d.title)}\ndescription: ${JSON.stringify(d.description)}\ndate: ${day}\n---\n\n${d.body.trim()}\n`
}

async function github(d: Draft, t: GitHubTarget, token: string, day: string, http: Http): Promise<{ url: string; how: string }> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(t.repo)) throw new PublishError('Write the repository as owner/name.')
  const folder = t.folder.replace(/^\/+|\/+$/g, '')
  if (folder.split('/').some((x) => x === '..' || x === '.')) throw new PublishError('That folder isn\'t valid.')
  const slug = slugify(d.slug)
  const path = [folder, `${slug}.md`].filter(Boolean).join('/')
  const api = async (method: string, url: string, body?: unknown) => {
    let res: Response
    try { res = await http(`https://api.github.com/repos/${t.repo}${url}`, { method, headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'freshnow-seo' }, ...(body !== undefined && { body: JSON.stringify(body) }), signal: AbortSignal.timeout(30_000) }) } catch { throw new PublishError('Could not reach GitHub.') }
    return { ok: res.ok, status: res.status, data: await json(res) }
  }
  const need = (r: Awaited<ReturnType<typeof api>>, doing: string) => {
    if (r.ok) return r.data
    if (r.status === 401) throw new PublishError('GitHub did not accept your token.')
    if (r.status === 403 || r.status === 404) throw new PublishError(`GitHub would not ${doing}. Check the repository name, and that your token can write contents and pull requests there.`)
    throw new PublishError(`GitHub would not ${doing} (${r.status})${r.data?.message ? `: ${String(r.data.message).slice(0, 140)}` : ''}.`)
  }
  const at = path.split('/').map(encodeURIComponent).join('/')
  const there = await api('GET', `/contents/${at}?ref=${encodeURIComponent(t.branch)}`)
  if (there.ok) throw new PublishError(`${path} is already there. Change the address, or edit that file yourself.`)
  if (there.status !== 404) need(there, 'open the repository')
  const file = { message: `Add ${d.title}`.slice(0, 72), content: Buffer.from(toFile(d, day)).toString('base64') }
  if (t.mode === 'commit') {
    const r = need(await api('PUT', `/contents/${at}`, { ...file, branch: t.branch }), 'add the page')
    return { url: r.content.html_url, how: `Added to ${t.branch}` }
  }
  const head = need(await api('GET', `/git/ref/heads/${t.branch.split('/').map(encodeURIComponent).join('/')}`), `find the branch ${t.branch}`)
  const branch = `page/${slug}-${Date.now().toString(36)}`
  need(await api('POST', '/git/refs', { ref: `refs/heads/${branch}`, sha: head.object.sha }), 'make a branch')
  need(await api('PUT', `/contents/${at}`, { ...file, branch }), 'add the page')
  const pr = need(await api('POST', '/pulls', { title: d.title, head: branch, base: t.branch, body: `Answers the question: ${d.prompt}\n\nWritten with [freshnow-seo](https://github.com/FreshNow-LLC/freshnow-seo) and reviewed before sending.` }), 'open a pull request')
  return { url: pr.html_url, how: 'Pull request opened' }
}

async function wordpress(d: Draft, t: WordPressTarget, password: string, http: Http): Promise<{ url: string; how: string }> {
  let base: URL
  try { base = new URL(t.url) } catch { throw new PublishError('That WordPress address isn\'t valid.') }
  if (base.protocol !== 'https:' && !/^(localhost|127\.0\.0\.1)$/.test(base.hostname)) throw new PublishError('The WordPress address must start with https, so your password stays private.')
  let res: Response
  try {
    res = await http(`${base.origin}${base.pathname.replace(/\/$/, '')}/wp-json/wp/v2/posts`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30_000),
      headers: { 'content-type': 'application/json', authorization: `Basic ${Buffer.from(`${t.user}:${password}`).toString('base64')}` },
      body: JSON.stringify({ title: d.title, slug: slugify(d.slug), excerpt: d.description, content: toHtml(d.body), status: t.status }),
    })
  } catch { throw new PublishError('Could not reach WordPress at that address.') }
  const data = await json(res)
  if (res.status === 401 || res.status === 403) throw new PublishError('WordPress did not accept your username and application password.')
  if (!res.ok || !data?.id) throw new PublishError(`WordPress did not take the page (${res.status}).`)
  return t.status === 'publish' ? { url: data.link, how: 'Published on WordPress' } : { url: `${base.origin}${base.pathname.replace(/\/$/, '')}/wp-admin/post.php?post=${Number(data.id)}&action=edit`, how: 'Saved as a WordPress draft' }
}

export function publish(d: Draft, t: GitHubTarget | WordPressTarget, keys: Keys, day: string, http: Http = fetch) {
  const key = keys[t.kind]
  if (!key) throw new PublishError(t.kind === 'github' ? 'Add a GitHub token first.' : 'Add a WordPress application password first.')
  return t.kind === 'github' ? github(d, t, key, day, http) : wordpress(d, t, key, http)
}
