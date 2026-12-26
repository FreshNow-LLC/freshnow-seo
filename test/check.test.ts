import assert from 'node:assert/strict'
import { request } from 'node:http'
import { test } from 'node:test'
import { crawl, toUrl } from '../core/crawl.ts'
import { toMarkdown } from '../core/markdown.ts'
import { isPrivateAddress } from '../core/net.ts'
import { parsePage } from '../core/parse.ts'
import { isAllowed, parseRobots } from '../core/robots.ts'
import { makeReport } from '../core/rules.ts'
import { start } from '../server/index.ts'
import { page, serve, type Routes } from './fixture.ts'

const run = async (routes: Routes, fallback?: Routes[string], opts = {}) => {
  const s = await serve(routes, fallback)
  for (const r of Object.values(routes)) if (r.body) r.body = r.body.replaceAll('ORIGIN', s.url)
  try { return { report: makeReport(await crawl(s.url, { allowPrivate: true, ...opts })), hits: s.hits } } finally { s.close() }
}
const ids = (r: { findings: { id: string }[] }) => r.findings.map((f) => f.id)
const xml = (...u: string[]) => ({ type: 'application/xml', body: `<urlset>${u.map((x) => `<url><loc>ORIGIN${x}</loc><lastmod>2026-01-01</lastmod></url>`).join('')}</urlset>` })

test('a healthy site has no findings', async () => {
  const { report } = await run({
    '/': { body: page({ links: ['/prices'] }) }, '/prices': { body: page({ title: 'Plumbing prices', desc: 'What it costs', links: ['/'] }) },
    '/robots.txt': { type: 'text/plain', body: 'User-agent: *\nAllow: /\nSitemap: ORIGIN/sitemap.xml' }, '/sitemap.xml': xml('/', '/prices'),
  })
  assert.deepEqual(ids(report), [])
  assert.equal(report.stuckAt, null)
  assert.equal(report.pages.length, 2)
})

test('finds the problems that hide a site', async () => {
  const { report } = await run({
    '/': { body: page({ title: 'Home', links: ['/gone', '/twin', '/late'] }) }, '/twin': { body: page({ title: 'Home' }) },
    '/late': { body: '<!doctype html><html><head><title>App</title></head><body><div id="root"></div><script src="/a.js"></script></body></html>' },
    '/gone': { status: 404 }, '/lonely': { body: page({ title: 'Lonely', desc: 'Alone' }) }, '/sitemap.xml': xml('/', '/twin', '/late', '/lonely'),
    '/robots.txt': { type: 'text/plain', body: 'User-agent: OAI-SearchBot\nDisallow: /' },
  })
  for (const id of ['title-generic', 'title-duplicate', 'broken-links', 'empty-html', 'orphans', 'bots-blocked']) assert.ok(ids(report).includes(id), id)
  assert.equal(report.stuckAt, 'reach')
  assert.equal(report.blocked, false)
  assert.deepEqual(report.findings.find((f) => f.id === 'orphans')!.pages, ['/lonely'])
  assert.deepEqual(report.findings.find((f) => f.id === 'broken-links')!.pages, ['/gone'])
})

test('spots a single-page app that answers every address with the home page', async () => {
  const shell = { body: '<!doctype html><html><head><title>Shop</title></head><body><div id="root"></div><script src="/a.js"></script></body></html>' }
  const { report } = await run({}, shell)
  for (const id of ['soft-404', 'robots-html', 'no-sitemap', 'empty-html']) assert.ok(ids(report).includes(id), id)
  assert.equal(report.robots.text, null)
  assert.deepEqual([report.stuckAt, report.blocked], ['read', true])
})

test('respects robots.txt and the page limit', async () => {
  const a = await run({ '/': { body: page({ links: ['/private/a', '/ok'] }) }, '/ok': { body: page() }, '/robots.txt': { type: 'text/plain', body: 'User-agent: *\nDisallow: /private/' } })
  assert.ok(!a.hits.includes('/private/a'))
  assert.deepEqual(a.report.skippedByRobots, ['/private/a'])
  const many: Routes = { '/': { body: page({ links: Array.from({ length: 30 }, (_, i) => `/p${i}`) }) } }
  for (let i = 0; i < 30; i++) many[`/p${i}`] = { body: page({ title: `Page ${i}` }) }
  const b = await run(many, undefined, { maxPages: 10 })
  assert.equal(b.report.pages.length, 10)
  assert.equal(b.report.hitPageLimit, true)
})

test('follows a redirecting home page and survives a redirect loop', async () => {
  const { report } = await run({ '/': { body: page({ links: ['/old', '/loop'] }) }, '/old': { status: 301, headers: { location: '/new' } }, '/new': { body: page({ title: 'New' }) }, '/loop': { status: 302, headers: { location: '/loop' } } })
  assert.ok(report.pages.some((p) => p.path === '/new' && p.depth === 2))
})

test('robots rules follow the longest match, and agents share a group', () => {
  const r = parseRobots('User-agent: A\nUser-agent: B\nDisallow: /\nAllow: /open\n\nUser-agent: *\nDisallow: /*.pdf$\nDisallow:')
  assert.equal(isAllowed(r, 'a', '/x'), false)
  assert.equal(isAllowed(r, 'B', '/open/1'), true)
  assert.equal(isAllowed(r, 'Googlebot', '/f.pdf'), false)
  assert.equal(isAllowed(r, 'Googlebot', '/f.pdf?x'), true)
  assert.equal(isAllowed(parseRobots(''), 'Googlebot', '/'), true)
})

test('reads a page the way a search engine does', () => {
  const p = parsePage('<html><head><title> A \n B </title><meta name="ROBOTS" content="NoIndex, follow"><script type="application/ld+json">{bad</script></head><body><li>One</li><li>Two</li><script>x</script><img src=a><a href="/z#top">z</a><a href="mailto:a@b.c">m</a></body></html>', 'https://e.com/x')
  assert.deepEqual([p.title, p.noindex, p.badSchema, p.words, p.imagesMissingAlt], ['A B', true, 1, 4, 1])
  assert.deepEqual(p.links, ['https://e.com/z'])
  const many = parsePage(`<title>t</title>${'<p>a<br>b<img alt=""></p>'.repeat(3000)}`, 'https://e.com/')
  assert.deepEqual([many.words, many.images, many.imagesMissingAlt], [6000, 3000, 0])
})

test('a hostile page can\'t stall or crash it', () => {
  const t0 = performance.now()
  const p = parsePage(`<title>ok</title><p>shallow</p><script type="application/ld+json">${'['.repeat(50_000)}${']'.repeat(50_000)}</script>${'<div>'.repeat(200_000)}deep`, 'https://e.com/')
  assert.deepEqual([p.title, p.words, p.badSchema], ['ok', 1, 0])
  assert.ok(performance.now() - t0 < 1000)
})

test('refuses private networks, by number and by name', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.1', '169.254.169.254', '::1', '::ffff:127.0.0.1', '::ffff:7f00:1', 'fd00::1']) assert.equal(isPrivateAddress(ip), true, ip)
  for (const ip of ['8.8.8.8', '2606:4700::1111']) assert.equal(isPrivateAddress(ip), false, ip)
  const s = await serve({ '/': { body: page() } })
  await assert.rejects(crawl(s.url), /private network/)
  await assert.rejects(crawl(s.url.replace('127.0.0.1', 'localhost')), /private network/)
  assert.equal(s.hits.length, 0)
  s.close()
})

test('explains bad addresses', async () => {
  for (const bad of ['', 'hello', 'ftp://x.com', 'http://']) assert.throws(() => toUrl(bad), /isn't a website address/, bad)
  assert.equal(toUrl('Example.com/a#b').href, 'https://example.com/a')
  const s = await serve({ '/': { status: 500 } })
  await assert.rejects(crawl(s.url, { allowPrivate: true }), /answered with error 500/)
  s.close()
})

test('markdown keeps text from the site harmless', async () => {
  const { report } = await run({ '/': { body: page({ title: 'a | b &lt;img src=x&gt; [x](http://e)' }) } })
  assert.ok(toMarkdown(report).includes('a \\| b \\<img src=x\\> \\[x\\](http://e)'))
})

test('the server streams progress and turns strangers away', async () => {
  const site = await serve({ '/': { body: page() } })
  const app = await start({ port: 0, allowPrivate: true })
  const url = `http://127.0.0.1:${app.port}`
  const json = { 'content-type': 'application/json' }
  const res = await fetch(`${url}/api/check`, { method: 'POST', headers: json, body: JSON.stringify({ url: site.url }) })
  const lines = (await res.text()).trim().split('\n').map((l) => JSON.parse(l))
  assert.equal(lines.at(-1).type, 'report')
  assert.ok(lines.some((l) => l.type === 'page'))
  const bad = await fetch(`${url}/api/check`, { method: 'POST', headers: json, body: '{"url":"nope"}' })
  assert.equal(JSON.parse(await bad.text()).type, 'error')
  assert.equal((await fetch(`${url}/api/check`, { method: 'POST', body: '{}' })).status, 405)
  assert.equal((await fetch(`${url}/..%2fpackage.json`)).status, 404)
  const status = await new Promise((r) => request({ port: app.port, host: '127.0.0.1', headers: { host: 'evil.example' } }, (x) => { x.resume(); r(x.statusCode) }).end())
  assert.equal(status, 421)
  await app.close(); site.close()
})
