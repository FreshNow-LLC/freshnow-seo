import { useCallback, useEffect, useRef, useState } from 'react'
import { sample } from '../../core/answers/sample.ts'
import type { Answer, ProjectState, ScanProgress, ToolState } from '../../core/answers/types.ts'

export interface Problem { message: string; hint: string }
const LOST: Problem = { message: 'The connection to the tool was lost', hint: 'Make sure it is still running in your terminal, then try again.' }
const LAST = 'answers:last'
const remember = { get: () => { try { return localStorage.getItem(LAST) } catch { return null } }, set: (d: string) => { try { localStorage.setItem(LAST, d) } catch { /* private window */ } } }

/** Sends a change to the tool. Anything that goes wrong comes back as words to show. */
export async function send<T>(what: string, body: unknown): Promise<T> {
  let res: Response
  try { res = await fetch(`/api/answers/${what}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }) } catch { throw LOST }
  const data = await res.json().catch(() => null)
  if (res.ok) return data as T
  throw data?.message ? { message: data.message, hint: data.hint ?? '' } : LOST
}
export const asProblem = (e: unknown): Problem => (e && typeof e === 'object' && 'hint' in e ? e as Problem : LOST)

export function useAnswers() {
  const [tool, setTool] = useState<ToolState | null>(null)
  const [data, setData] = useState<ProjectState | null>(null)
  const [example, setExample] = useState(false)
  const [scan, setScan] = useState<{ done: number; total: number; last: Answer | null } | null>(null)
  const [problem, setProblem] = useState<Problem | null>(null)
  const running = useRef<AbortController | null>(null)

  const open = useCallback(async (domain: string) => {
    try { const d = await send<ProjectState>('open', { domain }); setData(d); setExample(false); setProblem(null); remember.set(domain) } catch (e) { setProblem(asProblem(e)) }
  }, [])
  useEffect(() => {
    void (async () => {
      try {
        const t = await (await fetch('/api/answers/state')).json() as ToolState
        setTool(t)
        const last = remember.get()
        const first = last && t.domains.includes(last) ? last : t.domains[0]
        if (first) await open(first)
      } catch { setProblem(LOST) }
    })()
    return () => running.current?.abort()
  }, [open])

  const start = useCallback(async (domain: string) => {
    const stop = (running.current = new AbortController())
    setProblem(null); setScan({ done: 0, total: 0, last: null })
    let failed: Problem | null = LOST
    try {
      const res = await fetch('/api/answers/scan', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ domain }), signal: stop.signal })
      if (!res.ok || !res.body) failed = asProblem(await res.json().catch(() => null))
      else {
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
        let rest = ''
        for (;;) {
          const { value, done } = await reader.read()
          if (done) break
          const lines = (rest + value).split('\n')
          rest = lines.pop()!
          for (const line of lines) {
            const p = JSON.parse(line) as ScanProgress
            if (p.type === 'answer') setScan({ done: p.done, total: p.total, last: p.answer })
            else failed = p.type === 'error' ? p : null
          }
        }
      }
    } catch { if (stop.signal.aborted) failed = null }
    // After Stop, the tool needs a moment to save what it already has.
    if (stop.signal.aborted) await new Promise((r) => setTimeout(r, 400))
    await open(domain)
    if (failed) setProblem(failed)
    setScan(null)
  }, [open])

  return {
    tool, setTool, data, setData: (d: ProjectState) => { setData(d); setExample(false); remember.set(d.project.domain) }, example, scan, problem, setProblem, open, start,
    stop: () => running.current?.abort(),
    show: () => { setData(sample()); setExample(true); setProblem(null) },
  }
}
