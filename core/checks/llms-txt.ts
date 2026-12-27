import type { Finding, LlmsTxtAudit, Page } from '../types.ts'

// llms.txt is optional. Google Search ignores it and most AI crawlers never ask for it, so a missing one is not a
// problem and is never reported as one. Coding tools and a few assistants do read it, so a file that exists should work.

export interface TextFile { status: number; type: string; text: string | null; isHtml: boolean }
export interface LlmsInput { origin: string; file: TextFile | null; full: TextFile | null; pages: Page[]; name: string; phone?: string; main: (p: Page) => boolean }

const line = (s: string) => s.replace(/[\r\n]+/g, ' ').replace(/[[\]]/g, '').trim()
const strip = (title: string, name: string) => { const parts = title.split(/\s[|–—·-]\s/); return line((parts.length > 1 ? parts.filter((p) => p.trim().toLowerCase() !== name.toLowerCase()) : parts).join(' - ')) }

export function draftLlms({ origin, pages, name, phone, main }: LlmsInput): string {
  const home = pages.find((p) => p.path === '/')
  const good = pages.filter((p) => p.path !== '/' && main(p)).sort((a, b) => (a.depth ?? 99) - (b.depth ?? 99) || a.path.localeCompare(b.path))
  const item = (p: Page) => `- [${strip(p.title, name) || p.path}](${p.url})${p.description ? `: ${line(p.description)}` : ''}`
  const contact = good.filter((p) => /contact|about|company|location/i.test(p.path)), rest = good.filter((p) => !contact.includes(p))
  const out = [`# ${line(name)}`, '']
  if (home?.description) out.push(`> ${line(home.description)}`, '')
  if (rest.length) out.push('## Main pages', '', ...rest.slice(0, 20).map(item), '')
  if (contact.length || phone) out.push('## About and contact', '', ...contact.slice(0, 6).map(item), ...(phone ? [`- Phone: ${phone}`] : []), '')
  if (rest.length > 20) out.push('## Optional', '', ...rest.slice(20, 40).map(item), '')
  if (out.length < 4) out.push(`- [Home](${origin}/)`, '')
  return out.join('\n')
}

export function auditLlms(x: LlmsInput): LlmsTxtAudit {
  const url = `${x.origin}/llms.txt`, f = x.file, text = f?.status === 200 && !f.isHtml ? f.text : null
  const issues: string[] = []
  let hasH1 = false, hasQuote = false, linked = 0
  if (f?.status === 200 && f.isHtml) issues.push('The address shows a web page instead of a text file.')
  if (text !== null) {
    const lines = text.split(/\r?\n/)
    hasH1 = /^#\s+\S/.test(lines.find((l) => l.trim()) ?? '')
    hasQuote = lines.some((l) => /^>\s*\S/.test(l))
    const links = [...text.matchAll(/\[[^\]]+\]\(\s*<?([^)\s>]+)/g)].flatMap((m) => { try { return [new URL(m[1], url)] } catch { issues.push(`"${m[1].slice(0, 80)}" isn't a valid link.`); return [] } })
    const own = links.filter((u) => u.origin === x.origin)
    linked = new Set(own.map((u) => u.href.split('#')[0])).size
    if (!/^text\/(plain|markdown)/i.test(f!.type)) issues.push(`It is sent as "${f!.type || 'no type'}". It should be text/plain or text/markdown.`)
    if (!hasH1) issues.push('It should start with your name as a heading, like "# Your business".')
    if (!hasQuote) issues.push('Add a one-line summary under the heading, starting with ">".')
    if (!linked) issues.push('It has no links to your own pages.')
    const status = new Map(x.pages.map((p) => [p.url.split('#')[0], p.status]))
    const dead = own.filter((u) => { const s = status.get(u.href.split('#')[0]); return s !== undefined && (s === 404 || s === 410 || s >= 500) })
    if (dead.length) issues.push(`It links to pages that are gone: ${[...new Set(dead.map((u) => u.pathname))].slice(0, 5).join(', ')}.`)
  }
  return { exists: text !== null, url, hasFullVersion: x.full?.status === 200 && !x.full.isHtml, hasH1, hasSummaryBlockquote: hasQuote, linkedPagesCount: linked, issues, generatedDraft: draftLlms(x) }
}

export function judgeLlms(a: LlmsTxtAudit): Finding[] {
  // A site that answers every address with a page already has its own finding for that.
  if (!a.exists || !a.issues.length) return []
  return [{ id: 'llms-broken', stage: 'understand', severity: 'info', title: 'Your llms.txt file has mistakes', why: `${a.issues.join(' ')} This file is optional, and Google doesn't use it.`, fix: 'Fix it, replace it with the ready-made one under "Your details", or delete it.', pages: ['/llms.txt'] }]
}
