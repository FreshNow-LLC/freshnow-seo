import { useState } from 'react'
import { askFrom, engine } from '../../core/answers/engines.ts'
import { nameTest, type Measured } from '../../core/answers/measure.ts'
import type { EngineId, Project, ProjectState } from '../../core/answers/types.ts'
import * as r from '../styles/report.css.ts'
import * as s from '../styles/answers.css.ts'
import { Drawer } from './Drawer.tsx'
import { day } from './parts.tsx'
import { asProblem, send, type Problem } from './useAnswers.ts'

/** The answer as text, with every known name marked. Built from pieces, so nothing in it can run. */
function Marked({ text, project, m }: { text: string; project: Project; m: Measured }) {
  const mine = [project.brand, ...project.aliases]
  const you = nameTest(mine)
  const all = nameTest([...mine, ...m.standings.map((x) => x.brand.name)])
  if (!all) return <>{text}</>
  const parts = text.split(new RegExp(`(${all.source})`, 'giu'))
  return <>{parts.map((p, i) => (i % 2 ? <mark key={i} data-you={you?.test(p) || undefined}>{p}</mark> : p))}</>
}

export function AnswerView({ prompt, id, m, project, example, onClose, onData }: { prompt: string; id: EngineId; m: Measured; project: Project; example: boolean; onClose: () => void; onData: (d: ProjectState) => void }) {
  const e = engine(id), a = m.rows.find((x) => x.prompt === prompt)?.cells[id]?.answer
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState<Problem | null>(null)
  const [copied, setCopied] = useState(false)
  const paste = async () => {
    setBusy(true); setProblem(null)
    try { onData(await send<ProjectState>('paste', { domain: project.domain, prompt, engine: id, text })); setText('') } catch (x) { setProblem(asProblem(x)) }
    setBusy(false)
  }
  const cited = a?.sources.filter((x) => x.cited) ?? [], read = a?.sources.filter((x) => !x.cited) ?? []
  return (
    <Drawer title={e.name} onClose={onClose}>
      <div className={s.fields}>
        <p><strong>{prompt}</strong>{a && <><br /><span className={s.faint}>{a.pasted ? 'Added by hand' : 'Asked'} {day(a.at)}</span></>}</p>
        {a?.status === 'ok' && <div className={s.said} tabIndex={0}><Marked text={a.text.replace(/\*\*|^#+ /gm, '')} project={project} m={m} /></div>}
        {a?.status === 'none' && <p>{e.name} showed no AI answer for this question. That is normal for some questions, and it doesn't count against you.</p>}
        {a?.status === 'error' && <p className={s.warn}>{a.problem}</p>}
        {cited.length > 0 && <div><h3 className={r.h3}>Sources it links to</h3><ul>{cited.map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noreferrer noopener" style={{ overflowWrap: 'anywhere' }}>{x.title || x.url}</a></li>)}</ul></div>}
        {read.length > 0 && <details><summary>{read.length} more it read but didn't link to</summary><ul>{read.slice(0, 30).map((x) => <li key={x.url}><a href={x.url} target="_blank" rel="noreferrer noopener" style={{ overflowWrap: 'anywhere' }}>{x.title || x.url}</a></li>)}</ul></details>}
        {!example && <div className={s.group}>
          <h3 className={r.h3}>{a ? 'Replace it with your own' : 'Add an answer by hand'}</h3>
          <p>No key needed. Ask {e.name} in your browser, in a new private chat, then paste the whole answer here.</p>
          <div className={s.row}>
            <button type="button" className={r.button} onClick={async () => { try { await navigator.clipboard.writeText(askFrom(prompt, project)); setCopied(true) } catch { /* the question is on screen */ } }}>{copied ? 'Copied' : 'Copy the question'}</button>
            <a href={e.ask + (e.ask.endsWith('=') ? encodeURIComponent(askFrom(prompt, project)) : '')} target="_blank" rel="noreferrer noopener">Open {e.name}</a>
          </div>
          <label className={s.field}><span className={s.label}>The answer</span><textarea className={s.box} rows={6} value={text} onChange={(x) => setText(x.target.value)} /></label>
          {problem && <p className={s.warn}>{problem.message}. {problem.hint}</p>}
          <div><button type="button" className={s.strong} disabled={busy || !text.trim()} onClick={paste}>{busy ? 'Adding' : 'Add answer'}</button></div>
        </div>}
      </div>
    </Drawer>
  )
}
