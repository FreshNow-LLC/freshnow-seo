import { Tabs } from 'radix-ui'
import { useEffect, useRef, useState } from 'react'
import { headline, toMarkdown } from '../core/markdown.ts'
import type { Report, Stage } from '../core/types.ts'
import { Findings } from './components/Findings.tsx'
import { AnswersPanel, DetailsPanel } from './components/Audits.tsx'
import { BlindSpots, PagesTable, Results } from './components/Panels.tsx'
import { Road, Stops } from './components/Road.tsx'
import * as r from './styles/report.css.ts'
import * as s from './styles/scene.css.ts'
import { AnswersApp } from './answers/AnswersApp.tsx'
import * as a from './styles/answers.css.ts'
import { save } from './save.ts'
import { useCheck, type State } from './useCheck.ts'

function signWords(st: State): { title: string; text: string } {
  if (st.phase === 'checking') return { title: `Checking ${st.url.replace(/^https?:\/\//i, '')}`, text: st.done ? `${st.message}. ${st.done} ${st.done === 1 ? 'page' : 'pages'} so far.` : `${st.message}.` }
  if (st.phase === 'failed') return { title: st.message, text: st.hint }
  if (st.phase === 'done') {
    const n = st.report.findings.filter((f) => f.severity !== 'info').length
    return { title: headline(st.report), text: `${new URL(st.report.origin).host}: ${st.report.pages.length} pages checked, ${n === 0 ? 'nothing' : n} to fix.` }
  }
  return { title: 'Find out why nobody is finding your website', text: 'Enter your address. You get a list of what is in the way, in plain words, with the fix for each.' }
}

const isAnswers = () => location.hash === '#answers'

export function App() {
  const [answers, setAnswers] = useState(isAnswers)
  useEffect(() => { const f = () => { setAnswers(isAnswers()); window.scrollTo(0, 0) }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f) }, [])
  const top = (
    <div className={s.top}>
      <span className={s.name}>FreshNow SEO</span>
      <nav className={a.modes} aria-label="Tools"><a className={a.mode} href="#site" aria-current={answers ? undefined : 'page'}>Site check</a><a className={a.mode} href="#answers" aria-current={answers ? 'page' : undefined}>AI answers and search</a></nav>
    </div>
  )
  return (
    <>
      {/* Both stay loaded, so switching doesn't lose a report or stop a scan. */}
      <div hidden={answers}><SiteCheck top={top} /></div>
      <div hidden={!answers}><AnswersApp top={top} /></div>
      <footer className={r.foot}>Made by <a href="https://freshnow.net">FreshNow</a>. Free and open source, and it runs on your computer. Nobody can promise a ranking, and this tool doesn't.</footer>
    </>
  )
}

function SiteCheck({ top }: { top: React.ReactNode }) {
  const { state, run, cancel } = useCheck()
  const [url, setUrl] = useState('')
  const [stage, setStage] = useState<Stage | null>(null)
  const [tab, setTab] = useState('fix')
  const title = useRef<HTMLHeadingElement>(null)
  const report = state.phase === 'done' ? state.report : null
  const words = signWords(state)

  useEffect(() => { if (state.phase === 'done' || state.phase === 'failed') title.current?.focus({ preventScroll: true }) }, [state.phase])

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (state.phase === 'checking') return cancel()
    if (!url.trim()) return
    setStage(null); setTab('fix')
    void run(url.trim())
  }

  return (
    <>
      <header className={s.scene}>
        {top}
        <div className={s.signWrap}>
          <div className={s.sign}>
            <div className={s.signFace}>
              <div className={s.signWords}>
              <h1 ref={title} tabIndex={-1} className={`${s.signTitle} ${state.phase === 'idle' ? '' : s.signTitleLong}`} style={{ overflowWrap: 'anywhere' }}>{words.title}</h1>
              <p className={s.signText} role="status">{words.text}</p>
              </div>
              <form className={s.form} onSubmit={submit}>
                <label className={s.hidden} htmlFor="url">Website address</label>
                <input id="url" className={s.input} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="example.com" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} autoFocus readOnly={state.phase === 'checking'} />
                <button className={s.go}>{state.phase === 'checking' ? 'Stop' : report ? 'Check again' : 'Check site'}</button>
              </form>
            </div>
          </div>
        </div>
      </header>
      <Road phase={state.phase} report={report} />
      <Stops report={report} picked={stage} onPick={(x) => { setStage(x); setTab('fix') }} />
      <main className={r.main}>{state.phase === 'done' ? <ReportView report={state.report} past={state.past} stage={stage} clear={() => setStage(null)} tab={tab} setTab={setTab} /> : <Intro />}</main>
    </>
  )
}

function Intro() {
  return (
    <div className={r.intro}>
      <section><h2 className={r.h3}>It reads your site like a search engine</h2><p>It follows your links, your sitemap and your robots.txt, up to 50 pages. It sees only what is public.</p></section>
      <section><h2 className={r.h3}>Your results stay with you</h2><p>There is no account. The check goes from your computer to the website, and nothing is sent to us.</p></section>
      <section><h2 className={r.h3}>No made-up score</h2><p>You get what is wrong, why it matters and what to do, plus what no tool can see from outside.</p></section>
    </div>
  )
}

function ReportView({ report, past, stage, clear, tab, setTab }: { report: Report; past: (State & { phase: 'done' })['past']; stage: Stage | null; clear: () => void; tab: string; setTab: (t: string) => void }) {
  const file = `seo-${new URL(report.origin).host.replace(/[^\w.-]/g, '-')}-${report.startedAt.slice(0, 10)}`
  const fixed = past?.found.filter((p) => !report.findings.some((f) => f.id === p.id)) ?? []
  return (
    <Tabs.Root value={tab} onValueChange={setTab}>
      <div className={r.bar}>
        <Tabs.List className={r.tabs} aria-label="Report">
          <Tabs.Trigger value="fix" className={r.tab}>What to fix</Tabs.Trigger>
          <Tabs.Trigger value="results" className={r.tab}>In search results</Tabs.Trigger>
          <Tabs.Trigger value="pages" className={r.tab}>Your pages</Tabs.Trigger>
          <Tabs.Trigger value="details" className={r.tab}>Your details</Tabs.Trigger>
          <Tabs.Trigger value="answers" className={r.tab}>Your answers</Tabs.Trigger>
          <Tabs.Trigger value="blind" className={r.tab}>What this can't see</Tabs.Trigger>
        </Tabs.List>
        <div className={r.actions}>
          <button type="button" className={r.button} onClick={() => save(`${file}.md`, 'text/markdown', toMarkdown(report))}>Save report</button>
          <button type="button" className={r.button} onClick={() => save(`${file}.json`, 'application/json', JSON.stringify(report, null, 2))}>Save data</button>
        </div>
      </div>
      <Tabs.Content value="fix" className={r.panel}>
        {past && fixed.length > 0 && <p className={r.note}><strong>No longer found since {new Date(past.date).toLocaleDateString(undefined, { dateStyle: 'medium' })}:</strong> {fixed.map((f) => f.title).join('; ')}.</p>}
        <Findings report={report} stage={stage} onClear={clear} onBlind={() => setTab('blind')} />
      </Tabs.Content>
      <Tabs.Content value="results" className={r.panel}><Results report={report} /></Tabs.Content>
      <Tabs.Content value="pages" className={r.panel}><PagesTable report={report} /></Tabs.Content>
      <Tabs.Content value="details" className={r.panel}><DetailsPanel report={report} /></Tabs.Content>
      <Tabs.Content value="answers" className={r.panel}><AnswersPanel report={report} /></Tabs.Content>
      <Tabs.Content value="blind" className={r.panel}><BlindSpots /></Tabs.Content>
    </Tabs.Root>
  )
}
