import { BLIND_SPOTS, STAGES } from './rules.ts'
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
  lines.push('## What this check can\'t see', '', ...BLIND_SPOTS.map((b) => `- **${b.question}** ${b.answer}${b.link ? ` ${b.link.href}` : ''}`), '')
  lines.push('## Pages', '', '| Page | Status | Title | Words |', '|---|---|---|---|', ...r.pages.map((p) => `| ${cell(p.path)} | ${p.status || 'no answer'} | ${cell(p.title)} | ${p.words} |`), '')
  return lines.join('\n')
}
