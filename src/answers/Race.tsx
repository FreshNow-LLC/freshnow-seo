import type { Measured } from '../../core/answers/measure.ts'
import { CarShape } from '../components/Road.tsx'
import * as s from '../styles/answers.css.ts'
import { colors, count, pct } from './parts.tsx'

// On asphalt your car is road-sign yellow, because green disappears there. The name beside each lane carries identity.
const onRoad: Record<string, string> = { [s.paint.you]: '#f2bd1d', [s.paint.first]: '#e06a1f', [s.paint.second]: '#7fb2cf', [s.paint.rest]: '#aab5b0' }

/** Each name is a car. Its front bumper marks the share of AI answers that name it. */
export function Race({ m }: { m: Measured }) {
  const paint = colors(m)
  const you = m.standings.find((x) => x.brand.you)!
  const rivals = m.standings.filter((x) => !x.brand.you && (!x.brand.found || x.answers)).slice(0, 5)
  const lanes = [...rivals, you].sort((a, b) => b.answers - a.answers || Number(b.brand.you) - Number(a.brand.you))
  return (
    <section className={s.race} aria-labelledby="race">
      <div className={s.raceIn}>
        <div className={s.raceHead}><h2 id="race" className={s.raceTitle}>Who AI names</h2><p className={s.raceNote}>Share of {count(m.open.answers, 'answer')} to questions that don't contain your name</p></div>
        <div className={s.track}>
          {lanes.map((x) => {
            const color = onRoad[paint(x.brand)]
            return (
              <div key={x.brand.id} className={s.racer} title={`${x.brand.name}: ${x.answers} of ${m.open.answers} answers`}>
                <div className={s.racerName}>{x.brand.name}{x.brand.you && ' (you)'} <span className={s.racerShareInline}>{pct(x.share)}</span></div>
                <div className={s.raceLane}>
                  <div className={s.raceTrail} style={{ width: `calc(60px + ${x.share} * (100% - 60px))`, background: color }} aria-hidden />
                  <svg className={s.raceCar} style={{ left: `calc(${x.share} * (100% - 60px))` }} viewBox="0 0 64 32" aria-hidden><CarShape fill={color} /></svg>
                </div>
                <div className={s.racerShare}>{pct(x.share)}</div>
              </div>
            )
          })}
          <div className={s.raceAxis} aria-hidden><span>Never named</span><span>Half</span><span>Every answer</span></div>
        </div>
      </div>
    </section>
  )
}
