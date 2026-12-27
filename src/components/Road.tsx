import { assignInlineVars } from '@vanilla-extract/dynamic'
import { STAGES } from '../../core/rules.ts'
import type { Report, Stage } from '../../core/types.ts'
import * as s from '../styles/scene.css.ts'

const PAINT = ['#f4f6f5', '#e06a1f', '#7fb2cf', '#f2bd1d', '#b8261b', '#9fd0b7']

/** Drawn in a 64 by 32 box, facing right. */
export const CarShape = ({ fill }: { fill: string }) => (
    <>
      <rect x="1" y="2" width="62" height="28" rx="9" fill={fill} />
      <path d="M41 6c5 1 7 5 7 10s-2 9-7 10c-2-6-2-14 0-20ZM17 7c-3 2-4 5-4 9s1 7 4 9c1.5-6 1.5-12 0-18Z" fill="#26313a" />
      <path d="M20 5.5h18M20 26.5h18" stroke="#26313a" strokeWidth="2.5" />
    </>
)

function Car({ i, at, back = 0, far, moving, delay }: { i: number; at: number; back?: number; far: boolean; moving?: boolean; delay: number }) {
  return (
    <svg className={`${s.car} ${far ? s.lanes.far : s.lanes.near} ${moving ? s.driving : s.arriving}`} style={{ ...assignInlineVars({ [s.at]: String(at), [s.back]: String(back) }), animationDelay: `${delay}s` }} viewBox="0 0 64 32" aria-hidden>
      <CarShape fill={PAINT[i % PAINT.length]} />
    </svg>
  )
}

/**
 * The road to the site. A barrier stands where the first serious problem is, with traffic waiting behind it.
 * A problem that only slows search engines down closes one lane.
 */
export function Road({ phase, report }: { phase: 'idle' | 'checking' | 'failed' | 'done'; report: Report | null }) {
  const block = report?.stuckAt ? STAGES.findIndex((x) => x.id === report.stuckAt) * 25 + 12 : null
  const queue = [0, 1, 2, 3, 4]
  const open = [6, 21, 33, 48, 59, 74, 88]
  const place = (n: number) => assignInlineVars({ [s.at]: String(n) })
  return (
    <div className={s.road} aria-hidden>
      <div className={s.lane} />
      {block !== null && <div className={`${s.closed} ${report!.blocked ? '' : s.nearOnly}`} style={place(block)} />}
      {phase === 'checking' && [0, 1, 2].map((i) => <Car key={i} i={i} at={0} far={i % 2 === 1} moving delay={i * -1.25} />)}
      {phase === 'done' && block === null && open.map((at, i) => <Car key={i} i={i} at={at} far={i % 2 === 1} delay={i * 0.08} />)}
      {block !== null && queue.map((i) => <Car key={`near${i}`} i={i * 2} at={block} back={(i + 1) * 78} far={false} delay={i * 0.09} />)}
      {block !== null && (report!.blocked
        ? queue.map((i) => <Car key={`far${i}`} i={i * 2 + 1} at={block} back={(i + 1) * 78 + 12} far delay={i * 0.09} />)
        : [10, 34, 61, 86].map((at, i) => <Car key={`far${i}`} i={i * 2 + 1} at={at} far delay={i * 0.09} />))}
      {block !== null && <div className={`${s.barrier} ${report!.blocked ? '' : s.nearOnly}`} style={place(block)} />}
    </div>
  )
}

export function Stops({ report, picked, onPick }: { report: Report | null; picked: Stage | null; onPick: (s: Stage | null) => void }) {
  return (
    <div className={s.stops} role="group" aria-label="The four stages of being found">
      {STAGES.map((st, i) => {
        const n = report?.findings.filter((f) => f.stage === st.id && f.severity !== 'info').length ?? 0
        const inner = (
          <>
            <span className={s.stopNo}>{i + 1}</span>
            <span>
              <span className={s.stopName}>{st.name}</span>
              <span className={s.stopQ}>{st.question}</span>
              {report && <span className={s.stopState}>{n === 0 ? 'Clear' : `${n} to fix`}{report.stuckAt === st.id ? `, and traffic ${report.blocked ? 'stops' : 'slows'} here` : ''}</span>}
            </span>
          </>
        )
        return report
          ? <button key={st.id} type="button" className={s.stop} aria-pressed={picked === st.id} onClick={() => onPick(picked === st.id ? null : st.id)}>{inner}</button>
          : <div key={st.id} className={s.stop} style={{ cursor: 'default' }}>{inner}</div>
      })}
    </div>
  )
}
