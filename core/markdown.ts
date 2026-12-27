import { BLIND_SPOTS, STAGES } from './rules.ts'
import { FIELD, notInBlock } from './checks/local-entity.ts'
import type { Report, Stage } from './types.ts'

const BLOCKED: Record<Stage, string> = { reach: 'Search engines are being kept out of your site', read: 'Search engines can\'t read your pages', understand: 'Search engines can\'t tell what you do', choose: 'You can be found, but not picked' }
const SLOWED: Record<Stage, string> = { reach: 'Search engines get in, but hit problems on the way', read: 'Some of your pages are hard to read', understand: 'Your pages don\'t clearly say what you do', choose: 'You can be found, but not picked' }

export function headline(r: Pick<Report, 'stuckAt' | 'blocked' | 'findings'>): string {
  if (r.stuckAt) return (r.blocked ? BLOCKED : SLOWED)[r.stuckAt]
  return r.findings.some((f) => f.severity === 'medium') ? 'The road is open, with a few rough spots' : 'The road to your site is open'
}

export function toMarkdown(r: Report): string {
  const n = (s: string) => r.findings.filter((f) => f.severity === s).length
  // Page text comes from the checked site, so keep it from breaking the table or adding formatting.
  const cell = (s: string) => s.replace(/[\r\n]+/g, ' ').replace(/[\\|`*_<>[\]]/g, '\\$&')
  const lines = [`# SEO check: ${new URL(r.origin).host}`, '', `Checked ${r.startedAt.slice(0, 10)}. ${r.pages.length} pages. ${n('critical')} critical, ${n('high')} high, ${n('medium')} medium, ${n('low')} low.`, '', `**${headline(r)}.**`, '']
  if (r.hitPageLimit) lines.push(`Only the first ${r.pages.length} pages were checked.`, '')
  for (const s of STAGES) {
    const fs = r.findings.filter((f) => f.stage === s.id)
    lines.push(`## ${s.name}: ${s.question}`, '')
    if (!fs.length) lines.push('Nothing found.', '')
    for (const f of fs) {
      lines.push(`### ${f.title} (${f.severity})`, '', f.why, '', `**Fix:** ${f.fix}`, '')
      if (f.pages.length) lines.push(`Pages: ${f.pages.slice(0, 20).map(cell).join(', ')}${f.pages.length > 20 ? `, and ${f.pages.length - 20} more` : ''}`, '')
    }
  }
  // The fence is longer than any run of backticks inside, so page text can't close it early.
  const code = (lang: string, text: string) => { const f = '`'.repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map((m) => m[0].length + 1))); return [`${f}${lang}`, text.trimEnd(), f, ''] }
  const e = r.localEntity
  lines.push('## Your business details', '', e.napConsistent ? 'No conflicts found.' : 'These need sorting out first. See the findings above.', '')
  if (e.napRecords.length) lines.push('| Told to | Name | Phone | Address | Pages |', '|---|---|---|---|---|', ...e.napRecords.slice(0, 15).map((n) => `| ${n.source === 'json-ld' ? 'Machines' : 'People'} | ${cell(n.name ?? '')} | ${cell(n.phone ?? '')} | ${cell(n.address ?? '')} | ${n.pages ?? 1} |`), '')
  lines.push('### Structured data for the head of your home page', '', `${e.napMismatches.length ? 'Your details conflict, so settle which is right before you use this. ' : ''}It holds only what your site already says. Check each line, and replace any block you already have.`, '', ...code('html', e.generatedJsonLd))
  const add = notInBlock(e)
  if (add.length) lines.push(`Not found on your site, so not included: ${add.map((f) => FIELD[f].name).join('; ')}.`, '')
  const q = r.answers
  if (q.blocks.length) lines.push('## Questions your pages answer', '', `${q.wellAnsweredCount} of ${q.questionHeadingsFound} get a short, direct answer.`, '', '| Question | Page | Words in the first answer |', '|---|---|---|', ...q.blocks.slice(0, 40).map((b) => `| ${cell(b.heading)} | ${cell(b.path)} | ${b.answerWordCount || 'No answer'} |`), '')
  lines.push('## Optional: llms.txt', '', `${r.llmsTxt.exists ? 'You have one.' : 'You don\'t have one, and that is fine.'} Google ignores this file and most AI crawlers never ask for it. Some coding tools read it. To add one, save this as llms.txt in the top folder of your site:`, '', ...code('markdown', r.llmsTxt.generatedDraft))
  lines.push('## What this check can\'t see', '', ...BLIND_SPOTS.map((b) => `- **${b.question}** ${b.answer}${b.link ? ` ${b.link.href}` : ''}`), '')
  lines.push('## Pages', '', '| Page | Status | Title | Words |', '|---|---|---|---|', ...r.pages.map((p) => `| ${cell(p.path)} | ${p.status || 'no answer'} | ${cell(p.title)} | ${p.words} |`), '')
  return lines.join('\n')
}
