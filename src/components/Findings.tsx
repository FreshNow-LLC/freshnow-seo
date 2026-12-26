import { Accordion } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'
import { STAGES } from '../../core/rules.ts'
import type { Finding, Report, Severity, Stage } from '../../core/types.ts'
import * as s from '../styles/report.css.ts'

const LABEL: Record<Severity, string> = { critical: 'Fix now', high: 'Fix soon', medium: 'Worth fixing', low: 'Polish', info: 'Just check' }

/** Each level has its own shape as well as color, like real road signs. */
function Mark({ level }: { level: Severity }) {
  const ink = '#16231d'
  return (
    <svg viewBox="0 0 40 40" width="40" height="40" aria-hidden>
      {level === 'critical' && <><path d="M13 3h14l10 10v14L27 37H13L3 27V13Z" fill="#b8261b" /><path d="M11 20h18" stroke="#fff" strokeWidth="5" /></>}
      {level === 'high' && <><rect x="8" y="8" width="24" height="24" rx="3" transform="rotate(45 20 20)" fill="#e06a1f" /><path d="M20 11v11M20 26v4" stroke={ink} strokeWidth="4" /></>}
      {level === 'medium' && <><path d="M20 5 37 35H3Z" fill="#f2bd1d" stroke="#f2bd1d" strokeWidth="3" strokeLinejoin="round" /><path d="M20 15v10M20 28v4" stroke={ink} strokeWidth="3.5" /></>}
      {level === 'low' && <><circle cx="20" cy="20" r="14.5" fill="#fff" stroke="#51605a" strokeWidth="3" /><path d="M13 20h14" stroke="#51605a" strokeWidth="3.5" /></>}
      {level === 'info' && <><rect x="5" y="5" width="30" height="30" rx="4" fill="#1f5d9e" /><path d="M20 17v12M20 10v4" stroke="#fff" strokeWidth="4" /></>}
    </svg>
  )
}

function CopyPrompt({ f, origin }: { f: Finding; origin: string }) {
  const [state, setState] = useState('Copy as a task for your AI assistant')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const copy = async () => {
    const text = `On my website ${origin}, fix this problem: ${f.title}.\n\nWhy it matters: ${f.why}\n\nWhat to do: ${f.fix}\n${f.pages.length ? `\nPages affected:\n${f.pages.map((p) => `- ${p}`).join('\n')}\n` : ''}\nFirst look at how the site is built and tell me what you plan to change. Only state facts about my business that are already on the site, and ask me for anything missing. Don't publish until I say so.`
    try { await navigator.clipboard.writeText(text); setState('Copied') } catch { setState('Copying is blocked in this browser') }
    clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setState('Copy as a task for your AI assistant'), 2500)
  }
  return <div><button type="button" className={s.button} onClick={copy} aria-live="polite">{state}</button></div>
}

export function Findings({ report, stage, onClear, onBlind }: { report: Report; stage: Stage | null; onClear: () => void; onBlind: () => void }) {
  const shown = report.findings.filter((f) => !stage || f.stage === stage)
  const name = STAGES.find((x) => x.id === stage)?.name
  return (
    <>
      <p className={s.lead}>{stage ? <>Showing {name} only. <button type="button" className={s.linkish} onClick={onClear}>Show everything</button></> : report.stuckAt ? 'Start at the top. The first ones hold back everything below them.' : <>{shown.length ? 'Nothing here is likely to be keeping people away.' : 'No problems found in the pages checked.'} The reason may be <button type="button" className={s.linkish} onClick={onBlind}>somewhere this can't see</button>.</>}</p>
      {stage && !shown.length && <p>Nothing to fix here.</p>}
      <Accordion.Root type="multiple" defaultValue={shown[0] ? [shown[0].id] : []} key={`${report.startedAt}${stage}`}>
        {shown.map((f) => (
          <Accordion.Item key={f.id} value={f.id} className={s.item}>
            <Accordion.Header asChild>
              <h3>
                <Accordion.Trigger className={s.row}>
                  <Mark level={f.severity} />
                  <span>
                    <span className={s.rowTitle}>{f.title}</span>
                    <span className={s.rowMeta}>{LABEL[f.severity]}{f.pages.length ? `, ${f.pages.length} ${f.pages.length === 1 ? 'page' : 'pages'}` : ', whole site'}</span>
                  </span>
                  <svg className={s.chevron} viewBox="0 0 20 20" aria-hidden><path d="m4 7 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5" /></svg>
                </Accordion.Trigger>
              </h3>
            </Accordion.Header>
            <Accordion.Content className={s.body}>
              <div className={s.bodyIn}>
                <p>{f.why}</p>
                <p className={s.fix}>{f.fix}</p>
                {f.pages.length > 0 && (
                  <ul className={s.chips} aria-label="Pages affected">
                    {f.pages.slice(0, 24).map((p) => <li key={p}><a className={s.chip} href={new URL(p, report.origin).href} target="_blank" rel="noreferrer noopener">{p}</a></li>)}
                    {f.pages.length > 24 && <li className={s.rowMeta}>and {f.pages.length - 24} more in the report</li>}
                  </ul>
                )}
                <CopyPrompt f={f} origin={report.origin} />
              </div>
            </Accordion.Content>
          </Accordion.Item>
        ))}
      </Accordion.Root>
    </>
  )
}
