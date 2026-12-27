import { useMemo, useState } from 'react'
import { toHtml } from '../../core/answers/html.ts'
import type { Measured } from '../../core/answers/measure.ts'
import { chances, checkDraft } from '../../core/answers/write.ts'
import type { Draft, Project, ProjectState } from '../../core/answers/types.ts'
import * as r from '../styles/report.css.ts'
import * as s from '../styles/answers.css.ts'
import { t } from '../styles/theme.css.ts'
import { Drawer } from './Drawer.tsx'
import { day } from './parts.tsx'
import { asProblem, send, type Problem } from './useAnswers.ts'

function Editor({ draft, project, onData, onClose }: { draft: Draft; project: Project; onData: (d: ProjectState) => void; onClose: () => void }) {
  const [d, setD] = useState(draft)
  const [look, setLook] = useState(false)
  const [busy, setBusy] = useState('')
  const [problem, setProblem] = useState<Problem | null>(null)
  const checks = useMemo(() => checkDraft(d, project), [d, project])
  const stop = checks.some((c) => c.level === 'stop'), out = draft.published
  const dirty = (['title', 'description', 'slug', 'body'] as const).some((k) => d[k] !== draft[k])
  const body = { domain: project.domain, id: d.id, title: d.title, description: d.description, slug: d.slug, body: d.body }
  const act = async (name: string, run: () => Promise<ProjectState>, close = false) => { setBusy(name); setProblem(null); try { onData(await run()); if (close) onClose() } catch (e) { setProblem(asProblem(e)) } setBusy('') }
  const to = project.publish
  const label = !to ? 'Publish' : to.kind === 'github' ? (to.mode === 'pull' ? 'Publish as a pull request' : `Publish to ${to.repo}`) : to.status === 'publish' ? 'Publish to WordPress' : 'Send to WordPress as a draft'
  return (
    <Drawer title={out ? 'Your page' : 'Your draft'} onClose={() => { if (!dirty || out || confirm('Close without saving your changes?')) onClose() }}>
      <div className={s.fields}>
        <p className={s.faint}>Answers: {d.prompt}</p>
        {out && <p className={s.good}>{out.how} on {day(out.at)}. <a href={out.url} target="_blank" rel="noreferrer noopener">Open it</a></p>}
        {!out && <>
          <label className={s.field}><span className={s.label}>Title</span><input className={s.box} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /></label>
          <label className={s.field}><span className={s.label}>Description for search results</span><textarea className={s.box} rows={2} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} /></label>
          <label className={s.field}><span className={s.label}>Address</span><input className={s.box} value={d.slug} onChange={(e) => setD({ ...d, slug: e.target.value })} /></label>
        </>}
        <div>
          {!out && <div className={s.row} style={{ marginBottom: t.space.s }}><button type="button" className={r.button} aria-pressed={look} onClick={() => setLook(!look)}>{look ? 'Edit the text' : 'See it as a page'}</button></div>}
          {look || out ? <div className={s.preview}><h1>{d.title}</h1><div className={s.preview} style={{ border: 0, padding: 0 }} dangerouslySetInnerHTML={{ __html: toHtml(d.body) }} /></div>
            : <label className={s.field}><span className={s.label}>Page text</span><textarea className={s.box} rows={18} value={d.body} onChange={(e) => setD({ ...d, body: e.target.value })} /></label>}
        </div>
        {!out && <div aria-live="polite" className={s.fields} style={{ gap: t.space.xs }}><h3 className={r.h3}>Before it goes out</h3>{checks.map((c) => <p key={c.text} className={c.level === 'stop' ? s.warn : c.level === 'good' ? s.good : r.note} style={{ margin: 0 }}>{c.text}</p>)}</div>}
        {problem && <p className={s.warn} role="alert">{problem.message}{problem.hint && `. ${problem.hint}`}</p>}
        <div className={s.row}>
          {!out && <button type="button" className={s.strong} disabled={!!busy || stop || !to} onClick={() => act('publish', async () => { await send('edit', body); return send<ProjectState>('publish', { domain: project.domain, id: d.id }) })}>{busy === 'publish' ? 'Publishing' : label}</button>}
          {!out && <button type="button" className={r.button} disabled={!!busy || !dirty} onClick={() => act('save', () => send<ProjectState>('edit', body))}>Save changes</button>}
          <button type="button" className={r.button} onClick={() => void navigator.clipboard.writeText(`# ${d.title}\n\n${d.body}`)}>Copy text</button>
          {!out && <button type="button" className={r.button} disabled={!!busy} onClick={() => { if (confirm('Delete this draft?')) void act('remove', () => send<ProjectState>('edit', { domain: project.domain, id: d.id, remove: true }), true) }}>Delete</button>}
        </div>
        {!out && !to && <p className={s.faint}>To publish from here, choose GitHub or WordPress in Set up.</p>}
      </div>
    </Drawer>
  )
}

export function Write({ m, project, drafts, canWrite, example, onData, onSetup }: { m: Measured; project: Project; drafts: Draft[]; canWrite: boolean; example: boolean; onData: (d: ProjectState) => void; onSetup: () => void }) {
  const list = chances(m.rows, m.sites)
  const [busy, setBusy] = useState<string | null>(null)
  const [open, setOpen] = useState<string | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const write = async (prompt: string) => {
    setBusy(prompt); setProblem(null)
    try { const d = await send<ProjectState>('draft', { domain: project.domain, prompt }); onData(d); setOpen(d.drafts[0].id) } catch (e) { setProblem(asProblem(e)) }
    setBusy(null)
  }
  const draft = drafts.find((d) => d.id === open)
  return (
    <>
      <p className={r.lead}>Questions that leave you out, most lopsided first. A page that answers one plainly gives AI something of yours to quote. Nobody can promise that it will.</p>
      {problem && <p className={s.warn} role="alert">{problem.message}. {problem.hint}</p>}
      {!canWrite && !example && <p className={r.note}>Writing needs an Anthropic, OpenAI or Gemini key. <button type="button" className={r.linkish} onClick={onSetup}>Open Set up</button></p>}
      {!list.length && <p>Nothing to write yet. Either you are named everywhere, or there are no answers to work from.</p>}
      {list.map((c) => {
        const have = drafts.filter((d) => d.prompt === c.prompt)
        return (
          <div key={c.prompt} className={s.chance}>
            <div><h3 className={r.h3}>{c.prompt}</h3><p>{c.why}{c.listing && ' Most sources here are review sites and forums, so getting listed there will help more than a page.'}</p>
              {have.map((d) => <p key={d.id}><button type="button" className={r.linkish} onClick={() => setOpen(d.id)}>{d.title}</button> <span className={s.faint}>{d.published ? `${d.published.how}, ${day(d.published.at)}` : `Draft, ${day(d.at)}`}</span></p>)}</div>
            <button type="button" className={have.length ? r.button : s.strong} disabled={!!busy || !canWrite || example} onClick={() => write(c.prompt)}>{busy === c.prompt ? 'Writing, about a minute' : have.length ? 'Write another' : 'Write a page'}</button>
          </div>
        )
      })}
      {draft && <Editor key={`${draft.id}${draft.published ? 1 : 0}`} draft={draft} project={project} onData={onData} onClose={() => setOpen(null)} />}
    </>
  )
}
