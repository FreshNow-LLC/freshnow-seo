import { useCallback, useRef, useState } from 'react'
import type { Progress, Report } from '../core/types.ts'

type Past = { date: string; found: { id: string; title: string }[] }
export type State =
  | { phase: 'idle' }
  | { phase: 'checking'; url: string; message: string; done: number }
  | { phase: 'failed'; url: string; message: string; hint: string }
  | { phase: 'done'; report: Report; past: Past | null }

const store = {
  get(origin: string): Past | null { try { return JSON.parse(localStorage.getItem(`check:${origin}`) ?? 'null') } catch { return null } },
  set(r: Report) { try { localStorage.setItem(`check:${r.origin}`, JSON.stringify({ date: r.startedAt, found: r.findings.map(({ id, title }) => ({ id, title })) })) } catch { /* private window */ } },
}

export function useCheck() {
  const [state, setState] = useState<State>({ phase: 'idle' })
  const running = useRef<AbortController | null>(null)

  const run = useCallback(async (url: string) => {
    running.current?.abort()
    const stop = (running.current = new AbortController())
    setState({ phase: 'checking', url, message: 'Starting', done: 0 })
    const lost = () => setState({ phase: 'failed', url, message: 'The connection to the tool was lost', hint: 'Make sure it is still running in your terminal, then try again.' })
    try {
      const res = await fetch('/api/check', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }), signal: stop.signal })
      if (!res.ok || !res.body) return lost()
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
      let rest = ''
      let ended = false
      for (;;) {
        const { value, done } = await reader.read()
        if (done) break
        const lines = (rest + value).split('\n')
        rest = lines.pop()!
        for (const line of lines) {
          const p = JSON.parse(line) as Progress
          if (p.type === 'step') setState((s) => (s.phase === 'checking' ? { ...s, message: p.message } : s))
          else if (p.type === 'page') setState((s) => (s.phase === 'checking' ? { ...s, message: `Read ${p.path}`, done: p.done } : s))
          else if (p.type === 'error') { ended = true; setState({ phase: 'failed', url, message: p.message, hint: p.hint }) }
          else { ended = true; const past = store.get(p.report.origin); store.set(p.report); setState({ phase: 'done', report: p.report, past }) }
        }
      }
      if (!ended) lost()
    } catch { if (!stop.signal.aborted) lost() }
  }, [])
  const cancel = useCallback(() => { running.current?.abort(); setState({ phase: 'idle' }) }, [])
  return { state, run, cancel }
}
