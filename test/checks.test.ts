import assert from 'node:assert/strict'
import { test } from 'node:test'
import { auditAnswers, judgeAnswers } from '../core/checks/aeo-answerability.ts'
import { auditLlms } from '../core/checks/llms-txt.ts'
import { addressKey, auditLocal, judgeLocal, notInBlock, phoneKey } from '../core/checks/local-entity.ts'
import { isLocal, isProfile, isQuestion, pageFacts } from '../core/checks/page-facts.ts'
import { toMarkdown } from '../core/markdown.ts'
import { crawl } from '../core/crawl.ts'
import { makeReport } from '../core/rules.ts'
import { page, serve, shop } from './fixture.ts'

const facts = (html: string, path = '/') => pageFacts(html, `https://smith.example${path}`)
const ld = (x: object) => `<script type="application/ld+json">${JSON.stringify(x)}</script>`
const local = (...pages: [string, string][]) => { const a = auditLocal({ origin: 'https://smith.example', facts: pages.map(([p, h]) => facts(h, p)), homeTitle: 'Plumber | Smith', homeDescription: 'We fix pipes.' }); return { a, ids: judgeLocal(a).map((f) => f.id) } }
const foot = (phone = '(413) 555-0100', street = '12 High St', tel = '+14135550100') => `<footer><p>${street}<br>Springfield, MA 01101</p><a href="tel:${tel}">${phone}</a></footer>`

test('the same details written differently are not a conflict', () => {
  assert.equal(phoneKey('+1 (413) 555-0100'), phoneKey('413.555.0100'))
  assert.equal(phoneKey('413-555-0100 ext. 12'), phoneKey('4135550100'))
  assert.deepEqual(addressKey('12 High Street, Suite 4, Springfield, MA 01101'), addressKey('12 high st. #4, Springfield MA 01101-1234'))
  const { a, ids } = local(['/', ld(shop) + foot()], ['/contact', ld({ ...shop, name: 'Smith Plumbing LLC' }) + '<main><address>12 High Street<br>Springfield, MA 01101</address></main>'])
  assert.deepEqual(a.napMismatches, [])
  assert.equal(a.napConsistent, true)
  assert.deepEqual(ids, [])
})

test('finds a phone, address or name that disagrees', () => {
  assert.match(local(['/', ld(shop) + foot('(413) 555-0199', '12 High St', '4135550199')]).a.napMismatches.join(), /told \+1-413-555-0100. Visitors see \(413\) 555-0199/)
  assert.match(local(['/', ld(shop) + foot('(413) 555-0100', '14 High St')]).a.napMismatches.join(), /12 High Street.*14 High St/)
  assert.match(local(['/', ld(shop)], ['/b', ld({ ...shop, name: 'Jones Pipes' })]).a.napMismatches.join(), /Jones Pipes/)
  const suite = { ...shop, address: { ...shop.address, streetAddress: '12 High Street Suite 4' } }
  assert.equal(local(['/', ld(suite) + foot('(413) 555-0100', '12 High St Suite 9')]).a.napMismatches.length, 1)
})

test('a phone link that calls another number is caught, and a vanity number is not', () => {
  assert.ok(local(['/', ld(shop) + foot('(413) 555-0100', '12 High St', '4135550111')]).ids.includes('phone-link-wrong'))
  assert.ok(!local(['/', '<a href="tel:18005551234">1-800-PLUMBER</a>']).ids.includes('phone-link-wrong'))
})

test('details given only to machines are pointed out', () => {
  const { a, ids } = local(['/', ld({ '@type': 'Organization', name: 'Smith', telephone: '+1-413-555-0100', sameAs: ['https://github.com/smith'] })])
  assert.deepEqual(a.factsNotShown, ['the phone number +1-413-555-0100'])
  assert.deepEqual(ids, ['details-hidden'])
  assert.equal(a.isLocalBusinessDetected, false)
})

test('branches with their own addresses are not a conflict', () => {
  const at = (n: number, phone: string) => ld({ ...shop, telephone: phone, address: { ...shop.address, streetAddress: `${n} High Street` } })
  const { a } = local(['/a', at(1, '4135550101')], ['/b', at(2, '4135550102')], ['/c', at(3, '4135550103')])
  assert.equal(a.hasBranches, true)
  assert.deepEqual(a.napMismatches, [])
})

test('other companies on a page are not mistaken for this one', () => {
  const x = facts(ld({ '@type': 'Product', name: 'Pump', brand: { '@type': 'Organization', name: 'Acme', url: 'x' }, review: { author: { '@type': 'Organization', name: 'Which', url: 'x' } } }))
  assert.deepEqual(x.businesses, [])
  assert.deepEqual([isLocal(['AutoRepair']), isLocal(['Service']), isLocal(['Organization']), isLocal(['Dentist'])], [true, false, false, true])
  assert.deepEqual([isProfile('https://www.linkedin.com/company/a'), isProfile('https://www.facebook.com/sharer.php?u=x'), isProfile('https://example.com/a')], [true, false, false])
})

test('the ready-made block holds only what the site says, and can\'t break out of its tag', () => {
  const { a, ids } = local(['/', `<meta property="og:site_name" content="Smith </script><b>">${foot()}<a href="https://www.yelp.com/biz/smith">Yelp</a>`])
  assert.ok(ids.includes('local-schema-missing'))
  const inner = a.generatedJsonLd.replace(/^<script[^>]*>|<\/script>$/g, '')
  assert.doesNotMatch(inner, /<|ADD|REPLACE|undefined/)
  const d = JSON.parse(inner)
  assert.deepEqual([d['@type'], d.telephone, d.address.postalCode, d.sameAs], ['LocalBusiness', '(413) 555-0100', '01101', ['https://www.yelp.com/biz/smith']])
  assert.equal(d.openingHoursSpecification, undefined)
  assert.ok(a.missingLocalFields.includes('sameAs'))
  assert.deepEqual(notInBlock(a), ['openingHoursSpecification', 'geo', 'priceRange', 'areaServed'])
})

test('knows a question from a label', () => {
  for (const q of ['Do you charge for call-outs?', 'How much does a boiler service cost', 'Copper vs plastic pipes']) assert.ok(isQuestion(q), q)
  for (const q of ['What we do', 'What it actually does', 'How long we keep it', 'When you pay', 'How it works', 'Best sellers', 'Price list', 'Why?', 'When you call, we come.']) assert.ok(!isQuestion(q), q)
})

test('checks what follows each question', () => {
  const long = 'word '.repeat(95)
  const a = auditAnswers([facts(`${ld({ '@type': 'FAQPage', mainEntity: [{ name: 'Do you work Sundays?' }, { name: 'Is parking free?' }] })}<main>
    <h2>Do you work Sundays?</h2><div>Yes, until <b>4pm</b>.</div><h2>What do you fix?</h2><ul><li>Boilers</li><li>Pipes</li></ul>
    <h3>How much does it cost?</h3><h2>Why pick a local plumber?</h2><p>When it comes to plumbing, there is a lot to say.</p>
    <details><summary>How long does it take?</summary><p>${long}</p></details><h2>What affects the price?</h2><p>Three things:</p><ol><li>Size</li><li>Age</li></ol><h2>Contact</h2></main><footer><h3>Got a question?</h3></footer>`)])
  assert.deepEqual(a.blocks.map((b) => [b.heading, b.answerWordCount, b.isConciseDirectAnswer]), [['Do you work Sundays?', 3, true], ['What do you fix?', 2, true], ['How much does it cost?', 0, false], ['Why pick a local plumber?', 11, false], ['How long does it take?', 95, false], ['What affects the price?', 4, true]])
  assert.equal(a.blocks[0].hasMatchingFaqSchema, true)
  assert.deepEqual(a.faqNotShown, [{ path: '/', questions: ['Is parking free?'] }])
  assert.deepEqual(judgeAnswers(a).map((f) => f.id), ['question-unanswered', 'answer-buried', 'faq-hidden'])
})

test('a page of praise is flagged, and one with facts is not', () => {
  const puff = 'Our innovative, industry-leading and world-class team offers seamless service with real passion for every customer we meet. '.repeat(9)
  const vague = (extra: string) => auditAnswers([facts(`<main><p>${puff}${extra}</p></main><footer>Copyright 2026</footer>`)]).pagesWithLowFactDensity.length
  assert.deepEqual([vague(''), vague('From $80.')], [1, 0])
})

test('llms.txt is checked when there is one, and never demanded', async () => {
  const run = async (llms?: { type?: string; body: string }) => {
    const s = await serve({ '/': { body: page({ links: ['/prices', '/contact', '/gone'] }) }, '/prices': { body: page({ title: 'Prices [new] | Smith Plumbing', desc: 'What it costs' }) }, '/contact': { body: page({ title: 'Contact us', desc: 'Call us' }) }, ...(llms && { '/llms.txt': { type: 'text/plain', ...llms, body: llms.body.replaceAll('ORIGIN', '') } }) })
    try { return makeReport(await crawl(s.url, { allowPrivate: true })) } finally { s.close() }
  }
  const none = await run()
  assert.equal(none.findings.some((f) => f.id === 'llms-broken'), false)
  assert.match(none.llmsTxt.generatedDraft, /^# Smith Plumbing\n\n> Fast help\n\n## Main pages\n\n- \[Prices new\]\(http:\/\/127.*\/prices\): What it costs\n\n## About and contact\n\n- \[Contact us\]\(.*\n- Phone: \(413\) 555-0100/)
  const good = await run({ type: 'text/markdown', body: none.llmsTxt.generatedDraft.replace(/http:\/\/127[^/]*/g, '') })
  assert.deepEqual([good.llmsTxt.exists, good.llmsTxt.issues, good.llms], [true, [], true])
  const bad = await run({ type: 'application/octet-stream', body: 'Hello [x](/gone)' })
  assert.equal(bad.llmsTxt.issues.length, 4)
  assert.equal(bad.findings.find((f) => f.id === 'llms-broken')!.severity, 'info')
  const web = auditLlms({ origin: 'https://a.example', file: { status: 200, type: 'text/html', text: null, isHtml: true }, full: null, pages: [], name: 'A', main: () => true })
  assert.equal(web.exists, false)
  const md = toMarkdown(none)
  assert.match(md, /## Your business details/)
  assert.match(md, /application\/ld\+json/)
  assert.doesNotMatch(JSON.stringify(none), /"facts"|"llmsFiles"/)
})

test('a page that refuses to be quoted is found in the tag and the header', async () => {
  const s = await serve({ '/': { body: page({ head: '<meta name="robots" content="index, max-snippet:0">', links: ['/b'] }) }, '/b': { body: page({ title: 'B', desc: 'b' }), headers: { 'x-robots-tag': 'nosnippet' } }, })
  try { assert.deepEqual(makeReport(await crawl(s.url, { allowPrivate: true })).findings.find((f) => f.id === 'nosnippet')!.pages, ['/', '/b']) } finally { s.close() }
  const t = await serve({ '/': { body: page({ head: '<meta name="robots" content="max-snippet:-1">' }) } })
  try { assert.ok(!makeReport(await crawl(t.url, { allowPrivate: true })).findings.some((f) => f.id === 'nosnippet')) } finally { t.close() }
})

test('a hostile page can\'t stall the checks', () => {
  const t = Date.now()
  facts('<div>'.repeat(200_000)); facts(`<footer>${'12 High '.repeat(60_000)}${'1-'.repeat(60_000)}</footer>`)
  local(['/', `<footer>${'12 Aa Bb Cc '.repeat(30_000)}</footer>`], ['/contact', `<p>${'555 '.repeat(50_000)}</p>`])
  assert.ok(Date.now() - t < 4000, `${Date.now() - t} ms`)
})
