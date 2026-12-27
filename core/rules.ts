import { auditAnswers, judgeAnswers } from './checks/aeo-answerability.ts'
import { auditLlms, judgeLlms } from './checks/llms-txt.ts'
import { auditLocal, judgeLocal } from './checks/local-entity.ts'
import { isLocal } from './checks/page-facts.ts'
import type { Finding, Page, Report, Severity, SiteData, Stage } from './types.ts'
import { VERSION } from './version.ts'

export const STAGES: { id: Stage; name: string; question: string }[] = [
  { id: 'reach', name: 'Reach', question: 'Can search engines get to your pages?' },
  { id: 'read', name: 'Read', question: 'Can they read what is on them?' },
  { id: 'understand', name: 'Understand', question: 'Can they tell what you do?' },
  { id: 'choose', name: 'Choose', question: 'Would a person pick you from the results?' },
]
const RANK: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, info: 4 }
const GENERIC = /^(home|home ?page|index|untitled|untitled document|welcome|new page|my (site|website|blog)|website|page|default|react app|vite( \+ \w+)*( \+ ts)?|wordpress|just another wordpress site)$/i
export const UTILITY = /^\/(legal|privacy|terms|cookies?|login|log-in|signin|sign-in|signup|sign-up|account|cart|checkout|search|status)(\b|\/|$)/i

const trim = (u: string | null) => (u ?? '').replace(/\/$/, '')

type Audits = Pick<Report, 'llmsTxt' | 'localEntity' | 'answers'>

/** Pages a search engine may list, and that are meant to bring people in. */
const isMain = (p: Page) => p.status === 200 && !p.noindex && (!p.canonical || trim(p.canonical) === trim(p.url)) && !UTILITY.test(p.path)

export function audit(site: SiteData): Audits {
  const home = site.pages.find((p) => p.path === '/')
  // Copies that point to another page would repeat its details.
  const listed = new Set(site.pages.filter((p) => p.status === 200 && (!p.canonical || trim(p.canonical) === trim(p.url))).map((p) => p.url))
  const facts = site.facts.filter((f) => listed.has(f.url))
  const localEntity = auditLocal({ origin: site.origin, facts, homeTitle: home?.title ?? '', homeDescription: home?.description ?? '' })
  const name = localEntity.napRecords.find((r) => r.source === 'json-ld' && r.name)?.name ?? (facts.find((f) => f.path === '/' && f.siteName)?.siteName || home?.title.split(/\s[|–—-]\s/).at(-1) || new URL(site.origin).host)
  const phone = localEntity.napRecords.find((r) => r.source === 'html' && r.phone)?.phone
  return { localEntity, answers: auditAnswers(facts, (path) => UTILITY.test(path)), llmsTxt: auditLlms({ origin: site.origin, file: site.llmsFiles.main, full: site.llmsFiles.full, pages: site.pages, name, phone, main: isMain }) }
}

export function judge(site: SiteData, audits: Audits = audit(site)): Finding[] {
  const out: Finding[] = []
  const add = (stage: Stage, severity: Severity, id: string, title: string, why: string, fix: string, pages: string[] = []) =>
    out.push({ stage, severity, id, title, why, fix, pages: [...new Set(pages)].sort() })

  const host = new URL(site.origin).host
  const home = site.pages.find((p) => p.depth === 0 && p.path === '/')
  const ok = site.pages.filter((p) => p.status === 200)
  const own = (p: Page) => !p.canonical || trim(p.canonical) === trim(p.url)
  const listed = ok.filter((p) => !p.noindex && own(p))
  const main = listed.filter((p) => !UTILITY.test(p.path))
  const paths = (ps: Page[]) => ps.map((p) => p.path)
  const some = (from: Page[], test: (p: Page) => boolean) => paths(from.filter(test))

  // Reach
  const shut = site.bots.filter((b) => b.kind === 'search' && !b.allowed)
  if (shut.length) {
    const google = shut.some((b) => b.name === 'Googlebot')
    add('reach', google ? 'critical' : 'high', 'bots-blocked',
      google ? 'Your site tells Google to stay out' : `Your site turns away ${shut.map((b) => b.product).join(', ')}`,
      `Your robots.txt file blocks ${shut.map((b) => b.name).join(', ')}. Those services can't show pages they aren't allowed to read.`,
      `In ${site.origin}/robots.txt, remove the "Disallow: /" line that applies to ${shut.map((b) => b.name).join(', ')}. On WordPress, turn off "Discourage search engines" under Settings, Reading.`)
  }
  if (home?.noindex) add('reach', 'critical', 'home-noindex', 'Your home page asks not to be listed',
    'It carries a "noindex" instruction, so search engines leave it out of results. This is often left over from when the site was being built.',
    'Remove the noindex robots tag or X-Robots-Tag header from the home page, then ask Google to index it in Search Console.', ['/'])
  if (home && !home.noindex && !own(home)) {
    const elsewhere = new URL(home.canonical!).host.replace(/^www\./, '') !== host.replace(/^www\./, '')
    add('reach', elsewhere ? 'critical' : 'high', 'home-canonical', 'Your home page points search engines somewhere else',
      `Its canonical tag says the real page is ${home.canonical}. Search engines may list that address instead.`,
      `Set the home page's canonical link to ${site.origin}/.`, ['/'])
  }
  const hidden = ok.filter((p) => p.noindex && p.path !== '/')
  if (hidden.length) add('reach', 'info', 'noindex', 'Some pages ask not to be listed',
    'That is right for thank-you pages and drafts, and wrong for anything you want people to find.',
    'Check the list. Remove the noindex tag from any page that should bring in visitors.', paths(hidden))

  const { missing, otherHost, http, slash } = site.probes
  if (missing?.status === 200) {
    const copy = !!home && missing.title === home.title
    add('reach', 'high', 'soft-404', 'Pages that don\'t exist look real',
      copy ? 'Any made-up address on your site shows the home page and says everything is fine. Search engines can index that junk as copies of your home page.'
        : 'Any made-up address on your site answers "OK" instead of "not found", so search engines waste time on pages that aren\'t there.',
      'Set your host or CDN to answer unknown addresses with a "page not found" page and status 404.')
  }
  if (otherHost?.status === 200 && !otherHost.location) {
    const safe = !!otherHost.canonical && trim(otherHost.canonical) === site.origin
    add('reach', safe ? 'medium' : 'high', 'two-hosts', `Your site exists twice: ${host} and ${otherHost.host}`,
      safe ? 'Your canonical tags name the right one, which helps, but search engines still spend visits on the copy and sometimes list it.'
        : 'Search engines see two sites with the same content and have to guess which one to list.',
      `Send every ${otherHost.host} address to the same page on ${host} with a permanent (301) redirect. Most hosts have a "primary domain" setting for this.`)
  }
  if (site.origin.startsWith('http:') && !/^(localhost|127\.|\[)/.test(host)) add('reach', 'high', 'no-https', 'Your site doesn\'t use a secure connection',
    'Browsers mark it "Not secure", which scares visitors away, and search engines prefer secure pages.', 'Turn on HTTPS at your host. It is usually free and one click.')
  else if (http?.status === 200 && !http.location) add('reach', 'medium', 'http-open', 'The old, insecure address still works',
    `http://${host} shows the site instead of sending people to the secure address.`, 'Turn on "Always use HTTPS" at your host or CDN.')
  if (slash?.status === 200 && !slash.location && inBoth(slash.path)) {
    const safe = !!slash.canonical
    add('reach', safe ? 'low' : 'medium', 'slash', 'Pages open at two addresses, with and without a final slash',
      safe ? 'Your canonical tags sort this out for most search engines. A redirect is cleaner.' : 'Each version can be treated as a separate page with the same content.',
      'Pick one style and redirect the other to it.', [slash.path])
  }
  function inBoth(path: string) { const twin = path.endsWith('/') ? path.slice(0, -1) : `${path}/`; return ok.some((p) => p.path === twin) }

  const dead = site.pages.filter((p) => p.status === 404 || p.status === 410 || p.status >= 500)
  const linkedDead = dead.filter((p) => p.depth !== null)
  if (linkedDead.length) {
    const from = site.pages.filter((p) => p.links.some((l) => linkedDead.some((d) => d.url === l))).map((p) => p.path)
    add('reach', 'high', 'broken-links', linkedDead.length === 1 ? 'A link on your site goes nowhere' : `${linkedDead.length} links on your site go nowhere`,
      `Visitors and search engines hit an error page. Linked from: ${[...new Set(from)].slice(0, 5).join(', ') || 'a redirect'}.`,
      'Fix the link, or redirect the missing address to the closest live page.', paths(linkedDead))
  }
  if (site.robots.isHtml) add('reach', 'medium', 'robots-html', 'Your robots.txt address shows a web page',
    'Search engines look there for instructions and find something they can\'t use. They will usually crawl anyway, without your sitemap or rules.',
    `Put a plain text file at ${site.origin}/robots.txt with these lines:\n\nUser-agent: *\nAllow: /\n\nSitemap: ${site.origin}/sitemap.xml`)
  if (!site.sitemap.found) add('reach', ok.length > 5 ? 'medium' : 'low', 'no-sitemap', site.sitemap.isHtml ? 'Your sitemap address shows a web page' : 'No sitemap found',
    'A sitemap lists your pages so search engines don\'t have to discover each one. It matters most for new sites with few links pointing at them.',
    'Turn on the sitemap in your site builder or framework, name it in robots.txt, and submit it in Google Search Console.')
  else {
    const urls = new Set(site.sitemap.urls)
    const bad = site.pages.filter((p) => urls.has(p.url) && (p.status !== 200 || p.noindex || !own(p)))
    if (bad.length) add('reach', 'medium', 'sitemap-bad', 'Your sitemap lists pages that can\'t be indexed',
      'They are missing, redirected, marked noindex, or point to another address. It makes the rest of the list less trustworthy.', 'Regenerate the sitemap with live pages only.', paths(bad))
    const left = main.filter((p) => !urls.has(p.url))
    if (left.length && !site.hitPageLimit) add('reach', 'low', 'sitemap-missing', 'Some pages are missing from your sitemap',
      'Search engines can still find them through links, but it takes longer.', 'Regenerate the sitemap so it includes every page you want found.', paths(left))
    const orphans = listed.filter((p) => p.depth === null)
    if (orphans.length && !site.hitPageLimit) add('reach', 'medium', 'orphans', 'Some pages have no links to them',
      'They are in your sitemap, but nothing on your site links there. Search engines read that as "not important", and visitors can\'t find them.', 'Link to each one from a menu or a related page.', paths(orphans))
    if (!site.sitemap.hasLastmod) add('reach', 'low', 'sitemap-dates', 'Your sitemap doesn\'t say when pages changed',
      'Dates help search engines come back for updates.', 'Add a lastmod date for each page, using the day its content really changed.')
  }

  // Read
  const empty = listed.filter((p) => p.words < 30 && p.scripts > 0)
  const isEmpty = new Set(empty)
  if (empty.length) add('read', empty.includes(home!) || empty.length > ok.length / 2 ? 'critical' : 'high', 'empty-html',
    empty.length === 1 ? 'One page is blank until scripts run' : `${empty.length} pages are blank until scripts run`,
    'The page sent to visitors has almost no text. It appears only after JavaScript runs. Google can often do that, later. Many AI assistants never do, so to them the page is empty.',
    'Turn on server-side rendering, static export or pre-rendering, so the text is in the page itself.', paths(empty))
  const readable = main.filter((p) => !isEmpty.has(p))
  const noView = some(readable, (p) => !p.viewport)
  if (noView.length) add('read', 'high', 'no-viewport', 'Pages aren\'t set up for phones',
    'Google judges your site by its phone version. Without this tag, phones show a shrunken desktop page.', 'Add this to the head of every page:\n\n<meta name="viewport" content="width=device-width, initial-scale=1">', noView)
  const times = ok.map((p) => p.ms).sort((a, b) => a - b)
  const median = times[Math.floor(times.length / 2)] ?? 0
  if (median > 1200) add('read', median > 3000 ? 'high' : 'medium', 'slow', `Your server takes about ${(median / 1000).toFixed(1)} seconds to answer`,
    'That is measured from this computer, before any images load. Slow sites lose visitors and get crawled less.', 'Turn on caching or a CDN at your host, then run this again.')
  const alt = readable.filter((p) => p.imagesMissingAlt > 0)
  if (alt.length) add('read', 'low', 'alt', `${alt.reduce((n, p) => n + p.imagesMissingAlt, 0)} images have no description`,
    'Search engines and screen readers rely on the alt text to know what an image shows.', 'Describe each image in a few words. Use alt="" for pure decoration.', paths(alt))
  const noLang = some(readable, (p) => !p.lang)
  if (noLang.length) add('read', 'low', 'lang', 'Pages don\'t say what language they are in', 'It helps screen readers and translation tools.', 'Add the language to the html tag, like <html lang="en">.', noLang)

  // Understand
  const noTitle = some(listed, (p) => !p.title)
  if (noTitle.length) add('understand', 'high', 'title-missing', 'Pages have no title', 'The title is the strongest clue about a page, and the headline people click in results.', 'Give each page a title that says what it is and who it is for.', noTitle)
  const vague = some(main, (p) => GENERIC.test(p.title))
  if (vague.length) add('understand', 'high', 'title-generic', 'Page titles say nothing about you', 'A title like "Home" matches no search anyone makes.', 'Say what you do and for whom. For example: "Emergency plumber in Leeds | Smith & Sons".', vague)
  const dupes = (field: 'title' | 'description') => {
    const by = new Map<string, Page[]>()
    for (const p of listed) if (p[field]) by.set(p[field], [...(by.get(p[field]) ?? []), p])
    return [...by.values()].filter((g) => g.length > 1).flat()
  }
  const sameTitle = dupes('title')
  if (sameTitle.length) add('understand', sameTitle.length > 3 ? 'high' : 'medium', 'title-duplicate', `${sameTitle.length} pages share a title with another page`,
    'Search engines can\'t tell which one answers a search, so they may show neither.', 'Give each page its own title. If two pages say the same thing, merge them.', paths(sameTitle))
  const noH1 = some(readable, (p) => !p.h1.length)
  if (noH1.length) add('understand', 'medium', 'h1-missing', 'Pages have no main heading', 'The main heading (H1) confirms what the page is about.', 'Give each page one H1 in plain words. It can say more than the title.', noH1)
  const badLd = some(ok, (p) => p.badSchema > 0)
  if (badLd.length) add('understand', 'medium', 'schema-broken', 'Structured data has a typo', 'It isn\'t valid JSON, so search engines throw it away.', 'Paste the page into validator.schema.org and fix the error it shows.', badLd)
  const local = judgeLocal(audits.localEntity)
  out.push(...local, ...judgeAnswers(audits.answers), ...judgeLlms(audits.llmsTxt))
  if (home && !isEmpty.has(home) && !local.some((f) => f.id === 'local-schema-missing') && !isLocal(home.schemaTypes) && !home.schemaTypes.some((t) => /Organization|Business|Person|WebSite|Corporation|Service/i.test(t))) add('understand', 'low', 'schema-missing',
    'Your home page doesn\'t introduce your business to machines', 'Structured data states your name, address and profiles as facts, so they don\'t have to be guessed.',
    'Copy the ready-made block under "Your details" into the head of your home page. Check each fact first.', ['/'])
  const thin = some(readable, (p) => p.words < 120)
  if (thin.length) add('understand', 'low', 'thin', 'Some pages say very little', 'Counting menus and footers, these have under 120 words. That can be fine for a contact page. It is rarely enough to answer a question.',
    'On pages meant to bring people in, answer what a customer would ask: what it is, who it is for, what it costs, what happens next.', thin)

  // Choose
  const mute = some(main, (p) => p.nosnippet)
  if (mute.length) add('choose', 'high', 'nosnippet', 'Pages tell Google not to quote them', 'A "nosnippet" instruction hides your text in results. It also keeps the page from being used in Google\'s AI Overviews and AI Mode.',
    'Remove nosnippet or max-snippet:0 from the robots tag or X-Robots-Tag header, unless you chose it on purpose.', mute)
  const noDesc = some(main, (p) => !p.description)
  if (noDesc.length) add('choose', 'medium', 'desc-missing', 'Pages have no description', 'The description is your sales line under the title in results. Without one, Google picks a sentence for you.', 'Write about 150 characters per page: what you offer and why to click.', noDesc)
  const sameDesc = dupes('description')
  if (sameDesc.length) add('choose', 'medium', 'desc-duplicate', `${sameDesc.length} pages share a description with another page`, 'The same line under every result gives people no reason to choose the right one.', 'Write one for each page.', paths(sameDesc))
  const longT = some(main, (p) => p.title.length > 60)
  if (longT.length) add('choose', 'low', 'title-long', 'Titles may get cut off', 'They run past about 60 characters, so the end may not show.', 'Put the important words first.', longT)
  const longD = some(main, (p) => p.description.length > 160)
  if (longD.length) add('choose', 'low', 'desc-long', 'Descriptions may get cut off', 'They run past about 160 characters.', 'Make your point in the first 150.', longD)
  const noOg = some(main, (p) => !p.ogImage)
  if (noOg.length) add('choose', 'low', 'og', 'Shared links have no picture', 'Links on social media and in chat look plain without a preview image.', 'Add an og:image tag with a 1200 by 630 picture.', noOg)

  const order = STAGES.map((s) => s.id)
  return out.sort((a, b) => RANK[a.severity] - RANK[b.severity] || order.indexOf(a.stage) - order.indexOf(b.stage))
}

export function makeReport(site: SiteData): Report {
  const { facts: _facts, llmsFiles: _files, ...rest } = site
  const audits = audit(site)
  const findings = judge(site, audits)
  const blocked = findings.some((f) => f.severity === 'critical')
  const serious = findings.filter((f) => f.severity === (blocked ? 'critical' : 'high'))
  return {
    ...rest, ...audits, tool: `freshnow-seo ${VERSION}`, findings,
    pages: site.pages.map(({ links: _links, ...p }) => p),
    stuckAt: STAGES.find((s) => serious.some((f) => f.stage === s.id))?.id ?? null,
    blocked,
  }
}

/** What no crawler can see from outside, and the free place to look instead. */
export const BLIND_SPOTS: { question: string; answer: string; link?: { label: string; href: string } }[] = [
  { question: 'Is Google listing your pages?', answer: 'Only Google knows. Search Console shows which pages are indexed, which searches show you, and who clicks.', link: { label: 'Open Search Console', href: 'https://search.google.com/search-console' } },
  { question: 'Do Bing and Copilot know you?', answer: 'Bing Webmaster Tools shows searches, links to your site, and when Copilot cites you.', link: { label: 'Open Bing Webmaster Tools', href: 'https://www.bing.com/webmasters' } },
  { question: 'Does anyone link to you?', answer: 'New sites are mostly found through other sites. Start with free listings in your trade, your Google Business Profile, suppliers and local groups. Never buy links.' },
  { question: 'Is anyone searching for what you sell?', answer: 'Type what a customer would type, before they know your name. If the first page is all big brands, try a narrower question you can answer better.' },
  { question: 'What do AI assistants say about you?', answer: 'Open "AI answers and search" at the top of the tool, or npm start from the command line. It asks ChatGPT, Gemini, Copilot, Claude and Perplexity what a customer would ask, and shows who they name and what they link to.' },
]
