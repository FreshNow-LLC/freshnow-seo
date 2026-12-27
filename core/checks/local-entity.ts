import type { Finding, LocalEntityAudit, LocalField, NapRecord } from '../types.ts'
import { type Business, type PageFacts, squash } from './page-facts.ts'

// Name, address and phone: does the site say the same thing everywhere, to people and to machines?

const PHONE = /(?<![\d.-])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,5}\)[\s.-]?|\d{3,5}[\s.-])\d{3,4}[\s.-]?\d{3,4}(?!\d)/g
const STREET = /\b\d{1,6}[A-Z]?\s+(?:[A-Z0-9][\w.'’-]*\s+){0,4}(?:St|Street|Ave|Avenue|Rd|Road|Blvd|Boulevard|Ln|Lane|Dr|Drive|Way|Ct|Court|Pl|Place|Hwy|Highway|Pkwy|Parkway|Sq|Square|Ter|Terrace|Cir|Circle|Pike|Row|Broadway)\b\.?(?:[\s,]+(?:Suite|Ste|Unit|Apt|Floor|Fl|#)\.?\s*[\w-]+)?/
const PLACE = /[\s,]+([A-Z][A-Za-z.' -]{1,40}?)[\s,]+([A-Z]{2}|[A-Z][a-z]+(?:\s[A-Z][a-z]+)?)[\s,]+(\d{5}(?:-\d{4})?|[A-Z]{1,2}\d[A-Z\d]?\s*\d[A-Z]{2}|[A-Z]\d[A-Z]\s*\d[A-Z]\d)/

/** The last nine digits tell two numbers apart with or without a country code or leading zero. */
export const phoneKey = (s: string) => { const d = s.replace(/(?:ext?\.?|x|;ext=)\s*\d+\s*$/i, '').replace(/\D/g, ''); return d.length >= 7 ? d.slice(-9) : '' }
const SHORT: Record<string, string> = { street: 'st', avenue: 'ave', road: 'rd', boulevard: 'blvd', lane: 'ln', drive: 'dr', court: 'ct', place: 'pl', highway: 'hwy', parkway: 'pkwy', square: 'sq', suite: 'ste', unit: 'ste', north: 'n', south: 's', east: 'e', west: 'w' }
const words = (s: string) => s.toLowerCase().replace(/#\s*/g, 'ste ').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean).map((w) => SHORT[w] ?? w)
/** What makes two spellings the same place: the street, any suite, and the postal code. */
export function addressKey(s: string) {
  const w = words(s.match(STREET)?.[0] ?? s.split(',')[0])
  const at = w.indexOf('ste')
  return { street: (at < 0 ? w : w.slice(0, at)).join(' '), suite: at < 0 ? '' : w.slice(at + 1).join(' '), postal: s.match(/\b\d{5}(?=-\d{4}\b|\b)(?!.*\b\d{5}\b)/)?.[0] ?? '' }
}
const sameAddress = (a: string, b: string) => { const x = addressKey(a), y = addressKey(b); return x.street === y.street && (!x.suite || !y.suite || x.suite === y.suite) && (!x.postal || !y.postal || x.postal === y.postal) }
export const nameKey = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/[,.]?\s+(llc|inc|ltd|limited|corp|corporation|co|company|gmbh|plc|pllc|pc|lp|llp)\.?$/i, '').replace(/[^\p{L}\p{N}]/gu, '')

const CONTACT = /contact|about|location|find-us|visit|impressum/i

function seen(p: PageFacts): NapRecord[] {
  const out: NapRecord[] = []
  const add = (r: Partial<NapRecord>) => { if (!out.some((o) => o.phone === r.phone && o.address === r.address)) out.push({ source: 'html', pageUrl: p.url, ...r }) }
  for (const t of p.tels) if (phoneKey(t.number)) add({ phone: phoneKey(t.text) ? t.text : t.number })
  const where = p.lines.filter((l) => l.region === 'footer' || l.region === 'address' || CONTACT.test(p.path))
  for (const l of where) for (const m of l.text.matchAll(PHONE)) if (phoneKey(m[0]) && !out.some((o) => o.phone && phoneKey(o.phone) === phoneKey(m[0]))) add({ phone: squash(m[0]) })
  // An address is often split over two or three lines.
  for (let i = 0; i < where.length; i++) {
    const street = where[i].text.match(STREET)
    if (!street) continue
    const rest = squash([where[i].text.slice(street.index! + street[0].length), where[i + 1]?.text ?? '', where[i + 2]?.text ?? ''].join(', '))
    const place = `, ${rest}`.match(PLACE)
    if (place && place.index! <= 3) add({ address: `${squash(street[0]).replace(/[,.]$/, '')}, ${squash(place[1]).replace(/^,\s*/, '')}, ${place[2]} ${place[3]}` })
  }
  return out
}

const uniq = <T>(list: T[], same: (a: T, b: T) => boolean) => list.reduce<T[]>((o, x) => (o.some((y) => same(x, y)) ? o : [...o, x]), [])
const samePhone = (a: string, b: string) => phoneKey(a) === phoneKey(b)
const quote = (l: string[]) => l.map((x) => `"${x}"`).join(' and ')

export interface LocalInput { origin: string; facts: PageFacts[]; homeTitle: string; homeDescription: string }

export function auditLocal({ origin, facts, homeTitle, homeDescription }: LocalInput): LocalEntityAudit {
  const home = facts.find((f) => f.path === '/')
  const all = facts.flatMap((f) => f.businesses.map((b) => ({ b, page: f })))
  const visible = facts.flatMap(seen)
  const records: NapRecord[] = [...all.map(({ b, page }): NapRecord => ({ source: 'json-ld', pageUrl: page.url, ...(b.name && { name: b.name }), ...(b.address && { address: b.address }), ...(b.phone && { phone: b.phone }) })), ...visible].filter((r) => r.name || r.address || r.phone)
  const locals = all.filter((x) => x.b.local)
  const local = locals.length > 0 || visible.some((r) => r.address)

  const streets = (list: (string | undefined)[]) => uniq(list.filter((a): a is string => !!a && STREET.test(a)), sameAddress)
  const toldStreets = streets(all.map((x) => x.b.address)), shownStreets = streets(visible.map((r) => r.address))
  // Two or more addresses in structured data, or one page for each, is a business with branches, not a mistake.
  const branches = toldStreets.length > 1 && uniq(all.filter((x) => x.b.address), (a, b) => a.page.url === b.page.url && !sameAddress(a.b.address!, b.b.address!)).length < all.filter((x) => x.b.address).length || toldStreets.length > 2 || shownStreets.length > 2

  const mismatches: string[] = []
  const names = uniq(all.map((x) => x.b.name).filter((n): n is string => !!n), (a, b) => nameKey(a) === nameKey(b))
  if (names.length > 1 && !branches) mismatches.push(`Your structured data uses different names: ${quote(names.slice(0, 4))}.`)
  const told = uniq(all.map((x) => x.b.phone).filter((n): n is string => !!n && !!phoneKey(n)), samePhone)
  const shown = uniq(visible.map((r) => r.phone).filter((n): n is string => !!n), samePhone)
  if (!branches) {
    if (told.length > 1) mismatches.push(`Your structured data gives different phone numbers: ${quote(told.slice(0, 4))}.`)
    else if (told.length && shown.length && !shown.some((s) => samePhone(s, told[0]))) mismatches.push(`Search engines are told ${told[0]}. Visitors see ${shown.slice(0, 3).join(', ')}.`)
    if (toldStreets.length > 1) mismatches.push(`Your structured data gives different addresses: ${quote(toldStreets.slice(0, 4))}.`)
    else if (toldStreets.length && shownStreets.length && !shownStreets.some((s) => sameAddress(s, toldStreets[0]))) mismatches.push(`Search engines are told "${toldStreets[0]}". Visitors see ${quote(shownStreets.slice(0, 2))}.`)
    else if (shownStreets.length === 2) mismatches.push(`Your pages show two addresses: ${quote(shownStreets)}.`)
  }
  const wrongLinks = uniq(facts.flatMap((f) => f.tels.filter((t) => phoneKey(t.text) && phoneKey(t.number) && !samePhone(t.text, t.number)).map((t) => ({ page: f.path, says: t.text, calls: t.number }))), (a, b) => a.says === b.says && a.calls === b.calls && a.page === b.page)
  const unseen: string[] = []
  if (told.length && !shown.length) unseen.push(`the phone number ${told[0]}`)
  if (toldStreets.length && !shownStreets.length) unseen.push(`the address "${toldStreets[0]}"`)

  const sameAs = [...new Set(all.flatMap((x) => x.b.sameAs))]
  const has = (k: keyof Business['has']) => all.some((x) => x.b.has[k])
  const missing: LocalField[] = []
  if (!sameAs.length) missing.push('sameAs')
  if (!told.length) missing.push('telephone')
  if (local) { if (!has('hours')) missing.push('openingHoursSpecification'); if (!has('geo')) missing.push('geo'); if (!has('priceRange')) missing.push('priceRange'); if (!has('areaServed')) missing.push('areaServed') }

  // Only facts found on the site go in. A made-up placeholder that gets pasted would be a false fact on a live page.
  const best = (home?.businesses ?? []).concat(all.map((x) => x.b))
  const pick = <K extends keyof Business>(k: K) => best.find((b) => b[k])?.[k]
  const kind = locals[0]?.b.types ?? (local ? ['LocalBusiness'] : all[0]?.b.types ?? ['Organization'])
  const seenPlace = shownStreets[0]?.match(/^(.*), ([^,]+), (\S+(?:\s[A-Z][a-z]+)?) ([\dA-Z -]+)$/)
  const withStreet = best.find((b) => b.street)
  const address = withStreet ?? best.find((b) => b.city)
  const profiles = [...new Set([...sameAs, ...facts.flatMap((f) => f.profiles)])].slice(0, 20)
  const phone = told[0] ?? shown[0]
  const data = {
    '@context': 'https://schema.org', '@type': kind.length === 1 ? kind[0] : kind, '@id': best.find((b) => b.id)?.id ?? `${origin}/#business`,
    name: pick('name') ?? (home?.siteName || homeTitle.split(/\s[|–—-]\s/).at(-1)) ?? '', url: `${origin}/`,
    description: pick('description') ?? (homeDescription || undefined), logo: pick('logo'), telephone: phone,
    address: address ? { '@type': 'PostalAddress', streetAddress: address.street, addressLocality: address.city, addressRegion: address.state, postalCode: address.postal, addressCountry: address.country }
      : seenPlace && shownStreets.length === 1 ? { '@type': 'PostalAddress', streetAddress: seenPlace[1], addressLocality: seenPlace[2], addressRegion: seenPlace[3], postalCode: seenPlace[4] } : undefined,
    sameAs: profiles.length ? profiles : undefined,
  }
  return {
    isLocalBusinessDetected: local, schemaTypes: [...new Set(all.flatMap((x) => x.b.types))], hasBranches: branches, napRecords: dedupe(records), napConsistent: !mismatches.length && !wrongLinks.length, napMismatches: mismatches,
    wrongPhoneLinks: wrongLinks, factsNotShown: unseen, sameAsLinks: sameAs, linkedProfiles: profiles.filter((p) => !sameAs.includes(p)), missingLocalFields: missing,
    generatedJsonLd: `<script type="application/ld+json">\n${JSON.stringify(data, null, 2).replace(/</g, '\\u003c')}\n</script>`,
  }
}

/** The same footer on forty pages is one fact, not forty. */
function dedupe(list: NapRecord[]): NapRecord[] {
  const by = new Map<string, NapRecord>()
  for (const r of list) { const k = [r.source, r.name, r.phone && phoneKey(r.phone), r.address].join('|'); const old = by.get(k); if (old) old.pages!++; else by.set(k, { ...r, pages: 1 }) }
  return [...by.values()].slice(0, 40)
}

/** What the ready-made block still lacks. Some fields missing from the live data were found elsewhere on the site. */
export const notInBlock = (a: LocalEntityAudit) => a.missingLocalFields.filter((f) => !a.generatedJsonLd.includes(`"${f}":`))

export const FIELD: Record<LocalField, { name: string; how: string }> = {
  telephone: { name: 'phone number', how: '"telephone": "+1-555-555-0100"' },
  openingHoursSpecification: { name: 'opening hours', how: '"openingHoursSpecification": [{ "@type": "OpeningHoursSpecification", "dayOfWeek": ["Monday", "Tuesday"], "opens": "09:00", "closes": "17:00" }]' },
  geo: { name: 'map position', how: '"geo": { "@type": "GeoCoordinates", "latitude": 0.00000, "longitude": 0.00000 }' },
  priceRange: { name: 'price range', how: '"priceRange": "$$"' },
  areaServed: { name: 'area you serve, if you travel to customers', how: '"areaServed": ["Town one", "Town two"]' },
  sameAs: { name: 'links to your profiles', how: '"sameAs": ["https://www.linkedin.com/company/your-company"]' },
}

export function judgeLocal(a: LocalEntityAudit): Finding[] {
  const out: Finding[] = []
  if (a.wrongPhoneLinks.length) out.push({ id: 'phone-link-wrong', stage: 'choose', severity: 'high', title: 'Tapping your phone number calls a different one',
    why: [...new Set(a.wrongPhoneLinks.map((w) => `The page says ${w.says}, but the link calls ${w.calls}.`))].slice(0, 3).join(' '), fix: 'Make the tel: link match the number people see.', pages: [...new Set(a.wrongPhoneLinks.map((w) => w.page))].sort() })
  if (a.napMismatches.length) out.push({ id: 'details-conflict', stage: 'understand', severity: 'medium', title: 'Your business details don\'t match across your site',
    why: `${a.napMismatches.join(' ')} When a site disagrees with itself, search engines and AI assistants can pass on the wrong one.`, fix: 'Decide which is right, then use exactly that on every page and in your structured data. Check your Google Business Profile says the same.', pages: [] })
  if (a.factsNotShown.length) out.push({ id: 'details-hidden', stage: 'understand', severity: 'low', title: 'Search engines get details your visitors can\'t see',
    why: `Your structured data gives ${a.factsNotShown.join(' and ')}, but no contact page, footer or phone link that was checked shows it. Google asks that structured data match what the page shows.`, fix: 'Show it on your contact page or footer, or take it out of the structured data.', pages: [] })
  const org = a.schemaTypes.length > 0
  if (a.isLocalBusinessDetected) {
    const want = a.missingLocalFields.filter((f) => ['telephone', 'openingHoursSpecification', 'geo', 'priceRange'].includes(f))
    if (!org) out.push({ id: 'local-schema-missing', stage: 'understand', severity: 'low', title: 'Your address isn\'t given to machines as a fact', why: 'Your site shows a street address, but has no LocalBusiness structured data. Google uses it for the details panel next to local results.', fix: 'Copy the ready-made block under "Your details" into the head of your home page.', pages: ['/'] })
    else if (want.length) out.push({ id: 'local-fields', stage: 'understand', severity: 'low', title: 'Your business data leaves out details Google asks for', why: `Missing: ${want.map((f) => FIELD[f].name).join(', ')}. They are optional, and help people who search nearby.`, fix: `Add the ones you have, inside your LocalBusiness block:\n\n${want.map((f) => FIELD[f].how).join(',\n')}`, pages: [] })
  }
  if (org && a.missingLocalFields.includes('sameAs')) out.push({ id: 'no-profiles', stage: 'understand', severity: 'low', title: 'Your business data doesn\'t link to your profiles', why: 'A "sameAs" list ties your site to your other pages, such as LinkedIn or your Google Business Profile, so you aren\'t confused with a company that has a similar name.',
    fix: a.linkedProfiles.length ? `Your pages already link to these. Add them:\n\n"sameAs": ${JSON.stringify(a.linkedProfiles.slice(0, 8), null, 2)}` : `Add the profiles you really have:\n\n${FIELD.sameAs.how}`, pages: [] })
  return out
}
