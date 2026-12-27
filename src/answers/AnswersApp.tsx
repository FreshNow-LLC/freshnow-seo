import { Tabs } from 'radix-ui'
import { useMemo, useState } from 'react'
import { measure, type Measured } from '../../core/answers/measure.ts'
import type { EngineId, Project, ProjectState } from '../../core/answers/types.ts'
import * as r from '../styles/report.css.ts'
import * as a from '../styles/answers.css.ts'
import * as s from '../styles/scene.css.ts'
import { AnswerView } from './AnswerView.tsx'
import { count, day, nameOf } from './parts.tsx'
import { Race } from './Race.tsx'
import { Setup } from './Setup.tsx'
import { asProblem, send, useAnswers } from './useAnswers.ts'
import { Engines, Named, Outcome, Search, Sources, Trend } from './Views.tsx'
import { Write } from './Write.tsx'

export function AnswersApp({ top }: { top: React.ReactNode }) {
  const x = useAnswers()
  const { data, tool, scan, problem, example } = x
  const [setup, setSetup] = useState<'new' | 'edit' | null>(null)
  const [tab, setTab] = useState('named')
  const [open, setOpen] = useState<{ prompt: string; id: EngineId } | null>(null)
  const project = data?.project ?? null, run = data?.run ?? null
  const m = useMemo(() => (project && run ? measure(run, project) : null), [project, run])

  const lead = m?.standings.find((k) => !k.brand.you && k.answers)
  const words = scan ? { title: `Asking about ${project?.brand}`, text: scan.last ? `${nameOf(scan.last.engine)} answered. ${scan.done} of ${scan.total} done.` : 'Starting.' }
    : problem ? { title: problem.message, text: problem.hint }
    : m?.open.answers ? { title: m.open.named ? `AI names you in ${m.open.named} of ${count(m.open.answers, 'answer')}` : `AI doesn't name you in any of ${count(m.open.answers, 'answer')}`, text: lead ? `${lead.brand.name} is named in ${lead.answers}. Last scan ${day(m.at)}.` : `Nobody else stands out yet. Last scan ${day(m.at)}.` }
    : project ? { title: `Ready to ask about ${project.brand}`, text: project.prompts.length ? `${count(project.prompts.length, 'question')} set up. Scan now, or add answers by hand below.` : 'Add the questions your customers ask in Set up.' }
    : { title: 'See who AI recommends instead of you', text: 'Ask ChatGPT, Perplexity, Gemini, Google and others what your customers ask. See who gets named, and why.' }

  const change = async (p: Project) => { try { x.setData(await send<ProjectState>('project', { project: p })) } catch (e) { x.setProblem(asProblem(e)) } }
  return (
    <>
      <header className={s.scene}>
        {top}
        <div className={s.signWrap}><div className={s.sign}><div className={s.signFace}>
          <div className={s.signWords}><h1 className={`${s.signTitle} ${project || problem ? s.signTitleLong : ''}`} style={{ overflowWrap: 'anywhere' }}>{words.title}</h1><p className={s.signText} role="status">{words.text}</p></div>
          <div className={a.signRow}>
            {scan ? <button type="button" className={s.go} onClick={x.stop}>Stop</button>
              : example || !project ? <button type="button" className={s.go} disabled={!tool} onClick={() => setSetup('new')}>Set up your site</button>
              : <><button type="button" className={s.go} disabled={!project.prompts.length} onClick={() => void x.start(project.domain)}>{run ? 'Scan again' : 'Scan now'}</button><button type="button" className={a.ghost} onClick={() => setSetup('edit')}>Set up</button></>}
            {!project && !scan && <button type="button" className={a.ghost} onClick={x.show}>See an example</button>}
          </div>
        </div></div></div>
      </header>
      {example && <div className={a.example}><span>This is an example. The shop, its rivals and every number are made up.</span></div>}
      {m && m.open.answers > 0 ? <><Race m={m} /><Facts m={m} /></> : <div className={s.road} aria-hidden><div className={s.lane} /></div>}
      <main className={r.main}>
        {!!tool && tool.domains.length > 1 && !example && project && <label className={a.field} style={{ maxWidth: '22rem', marginBottom: '1.25rem' }}><span className={a.label}>Site</span><select className={a.box} value={project.domain} onChange={(e) => void x.open(e.target.value)}>{tool.domains.map((d) => <option key={d}>{d}</option>)}</select></label>}
        {m && project ? (
          <Tabs.Root value={tab} onValueChange={setTab}>
            <div className={r.bar}><Tabs.List className={r.tabs} aria-label="AI answers">
              {[['named', 'Your questions'], ['engines', 'By AI'], ['search', 'Search engines'], ['sources', 'Sources'], ['write', 'Write'], ['trend', 'Over time']].map(([v, n]) => <Tabs.Trigger key={v} value={v} className={r.tab}>{n}</Tabs.Trigger>)}
            </Tabs.List></div>
            {m.problems.length > 0 && <div className={a.warn} style={{ marginTop: '1.25rem' }}><strong>Some answers are missing.</strong><ul>{m.problems.map((q) => <li key={q.engine + q.problem}>{nameOf(q.engine)}: {q.problem} ({q.count})</li>)}</ul></div>}
            {run?.partial && <p className={r.note} style={{ marginTop: '1.25rem' }}>This scan was stopped early, so it isn't used in Over time.</p>}
            <Tabs.Content value="named" className={r.panel}>
              <Named m={m} project={project} onOpen={(prompt, id) => setOpen({ prompt, id })} />
              <Outcome m={m} />
              {m.asks.length > 0 && <section style={{ marginTop: '2rem' }}><h2 className={r.h2}>Questions people also ask</h2><p className={r.lead}>From Google's results for your questions. Add the ones your customers would ask, and the next scan includes them.</p>
                {m.asks.slice(0, 8).map((q) => <div key={q} className={a.row} style={{ padding: '0.4rem 0' }}><span style={{ flex: '1 1 16rem' }}>{q}</span>{!example && <><button type="button" className={r.button} disabled={project.prompts.length >= 50} onClick={() => void change({ ...project, prompts: [...project.prompts, q] })}>Add</button><button type="button" className={r.button} onClick={() => void change({ ...project, ignored: [...project.ignored, q] })}>Hide</button></>}</div>)}</section>}
              {!example && m.suggested.length > 0 && <section style={{ marginTop: '2rem' }}><h2 className={r.h2}>Is this a rival?</h2><p className={r.lead}>These names keep coming up. Track the real ones, and hide the rest.</p>
                {m.suggested.slice(0, 6).map((q) => <div key={q.name} className={a.row} style={{ padding: '0.4rem 0' }}><span style={{ minWidth: '14rem' }}><strong>{q.name}</strong> in {count(q.answers, 'answer')}</span><button type="button" className={r.button} onClick={() => void change({ ...project, rivals: [...project.rivals, { name: q.name }] })}>Track</button><button type="button" className={r.button} onClick={() => void change({ ...project, ignored: [...project.ignored, q.name] })}>Hide</button></div>)}</section>}
            </Tabs.Content>
            <Tabs.Content value="engines" className={r.panel}><Engines m={m} /></Tabs.Content>
            <Tabs.Content value="search" className={r.panel}><Search m={m} /></Tabs.Content>
            <Tabs.Content value="sources" className={r.panel}><Sources m={m} /></Tabs.Content>
            <Tabs.Content value="write" className={r.panel}><Write m={m} project={project} drafts={data!.drafts} canWrite={!!tool?.canWrite} example={example} onData={x.setData} onSetup={() => setSetup('edit')} /></Tabs.Content>
            <Tabs.Content value="trend" className={r.panel}><Trend key={m.at} m={m} past={data!.past} /></Tabs.Content>
          </Tabs.Root>
        ) : project ? <Named m={measure({ id: '', at: '', domain: project.domain, answers: [] }, project)} project={project} onOpen={(prompt, id) => setOpen({ prompt, id })} /> : <Intro />}
        {m && <p className={r.note} style={{ marginTop: '2.5rem' }}>ChatGPT, Claude, Gemini and Perplexity are asked through their official services with web search on. The apps can answer differently, and the same question can get a new answer tomorrow. Watch the direction over several scans, not one number.</p>}
      </main>
      {setup && tool && <Setup project={setup === 'edit' && !example ? project : null} tool={tool} onTool={x.setTool} onSaved={(d) => { x.setData(d); x.setTool({ ...tool, domains: [...new Set([...tool.domains, d.project.domain])].sort() }); x.setProblem(null) }} onClose={() => setSetup(null)} />}
      {open && project && <AnswerView {...open} m={m ?? measure({ id: '', at: '', domain: project.domain, answers: [] }, project)} project={project} example={example} onClose={() => setOpen(null)} onData={x.setData} />}
    </>
  )
}

function Facts({ m }: { m: Measured }) {
  const fair = m.rows.filter((q) => !q.asksForYou && q.answered)
  const n = (o: string) => fair.filter((q) => q.owner === o).length
  return (
    <div className={a.facts}>
      <div className={a.fact}><div className={a.factNo}>{n('you')}</div><div className={a.factText}>of {count(fair.length, 'question')} you lead</div></div>
      <div className={a.fact}><div className={a.factNo}>{n('rival')}</div><div className={a.factText}>{n('rival') === 1 ? 'question' : 'questions'} a rival leads</div></div>
      <div className={a.fact}><div className={a.factNo}>{n('open')}</div><div className={a.factText}>{n('open') === 1 ? 'question' : 'questions'} where nobody is named</div></div>
      <div className={a.fact}><div className={a.factNo}>{m.citing.you}</div><div className={a.factText}>of {count(m.citing.answers, 'answer')} with sources link to your site</div></div>
    </div>
  )
}

function Intro() {
  return (
    <div className={r.intro}>
      <section><h2 className={r.h3}>Start free</h2><p>You can add answers by hand with no keys at all. Connect a service when you want the tool to do the asking.</p></section>
      <section><h2 className={r.h3}>See why they win</h2><p>Every answer comes with the pages it was built from, so you can see what AI trusts and where you are missing.</p></section>
      <section><h2 className={r.h3}>Then fix it</h2><p>Draft a page that answers the question from facts on your own site, check it, and publish it with one button.</p></section>
    </div>
  )
}
