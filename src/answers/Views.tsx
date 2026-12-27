import { useMemo, useState } from 'react'
import { ENGINES } from '../../core/answers/engines.ts'
import type { Cell, Measured, Row, SiteKind } from '../../core/answers/measure.ts'
import type { EngineId, Past, Project } from '../../core/answers/types.ts'
import * as r from '../styles/report.css.ts'
import * as s from '../styles/answers.css.ts'
import { t } from '../styles/theme.css.ts'
import { colors, count, day, inOrder, Key, KIND, nameOf, pct } from './parts.tsx'

const OWNER = (x: Row) => x.asksForYou ? 'Contains your name, so it isn\'t counted' : x.owner === 'you' ? 'You lead' : x.owner === 'rival' ? `${x.rival} leads` : x.owner === 'open' ? 'Nobody is named: open' : 'Not asked yet'

function Square({ cell, names, label, onOpen }: { cell: Cell | undefined; names: Map<string, string>; label: string; onOpen: () => void }) {
  const a = cell?.answer
  const lead = cell?.named.find((n) => n !== 'you')
  const [kind, big, small, says] = !a ? ['empty', '+', '', 'not asked, add an answer by hand'] as const
    : a.status === 'error' ? ['error', '!', 'Failed', a.problem ?? 'failed'] as const
    : a.status === 'none' ? ['none', '–', 'No AI answer', 'the engine showed no AI answer'] as const
    : cell!.rank ? ['you', `#${cell!.rank}`, cell!.cited ? 'Named, linked' : 'Named', `you are named, place ${cell!.rank}${cell!.cited ? ', and linked' : ''}`] as const
    : lead ? ['rival', '', cell!.cited ? 'Linked only' : names.get(lead)!, `${names.get(lead)} is named and you aren't${cell!.cited ? ', but your site is linked' : ''}`] as const
    : ['nobody', '', cell!.cited ? 'Linked only' : 'Nobody', cell!.cited ? 'nobody is named, but your site is linked' : 'nobody is named'] as const
  return <button type="button" className={s.cells[kind]} aria-label={`${label}: ${says}`} title={says} onClick={onOpen}>{big && <span className={s.cellBig}>{big}</span>}{small && <span className={s.cellSmall}>{small}</span>}</button>
}

const WAYS = [
  { k: 'both', name: 'Named and linked', color: s.paint.you, next: 'The best result. Keep those pages current.' },
  { k: 'namedOnly', name: 'Named, not linked', color: '#7dbb9c', next: 'AI knows you from other sites. Give it a page of yours that answers the question.' },
  { k: 'citedOnly', name: 'Linked, not named', color: s.paint.second, next: 'AI uses your page but doesn\'t recommend you. Say plainly on that page who you are and who it is for, and get mentioned on other sites.' },
  { k: 'neither', name: 'Neither', color: '#cfd9d4', next: 'Start with the questions under Write, and the places under Sources.' },
] as const

/** Being named and being linked are different things, with different fixes. */
export function Outcome({ m }: { m: Measured }) {
  if (!m.open.answers) return null
  return (
    <section style={{ marginTop: t.space.xl }}>
      <h2 className={r.h2}>Named, linked, or both</h2>
      <div className={s.stack} aria-hidden>{WAYS.filter((w) => m.outcome[w.k]).map((w) => <div key={w.k} className={s.stackPart} style={{ flex: m.outcome[w.k], background: w.color }} title={`${w.name}: ${m.outcome[w.k]}`} />)}</div>
      <dl className={s.ways}>{WAYS.map((w) => <div key={w.k}><dt><Key color={w.color}><strong>{w.name}: {m.outcome[w.k]}</strong></Key></dt><dd>{m.outcome[w.k] ? w.next : ''}</dd></div>)}</dl>
    </section>
  )
}

export function Named({ m, project, onOpen }: { m: Measured; project: Project; onOpen: (prompt: string, e: EngineId) => void }) {
  const cols = ENGINES.filter((e) => e.kind === 'ai' && (project.engines.includes(e.id) || m.rows.some((x) => x.cells[e.id])))
  const names = new Map(m.standings.map((x) => [x.brand.id, x.brand.name]))
  const n = (o: Row['owner']) => m.rows.filter((x) => !x.asksForYou && x.owner === o).length
  return (
    <>
      <p className={r.lead}>{m.rows.some((x) => x.answered) ? `You lead ${count(n('you'), 'question')}, a rival leads ${n('rival')}, and ${n('open')} ${n('open') === 1 ? 'is' : 'are'} open. Pick a square to read the answer.` : 'Nothing has been asked yet. Pick a square to add an answer by hand.'}</p>
      <div className={s.legend}><Key color={s.paint.you}>You are named, with your place</Key><Key color="#f0b58c">A rival is named, not you</Key><Key color="#cfd9d4">Nobody is named</Key></div>
      <div className={r.scroll} tabIndex={0} role="region" aria-label="Which AI answers name you">
        <table className={s.grid}>
          <thead><tr><th scope="col" className={s.question}>Question</th>{cols.map((e) => <th key={e.id} scope="col">{e.name}</th>)}</tr></thead>
          <tbody>{m.rows.map((x) => (
            <tr key={x.prompt}><th scope="row" className={s.question}>{x.prompt}<span className={s.owner}>{OWNER(x)}</span></th>
              {cols.map((e) => <td key={e.id}><Square cell={x.cells[e.id]} names={names} label={`${e.name}, ${x.prompt}`} onOpen={() => onOpen(x.prompt, e.id)} /></td>)}</tr>
          ))}</tbody>
        </table>
      </div>
    </>
  )
}

export function Engines({ m }: { m: Measured }) {
  const paint = colors(m)
  const you = m.standings.find((x) => x.brand.you)!
  const others = m.standings.filter((x) => !x.brand.you && x.answers).slice(0, 5)
  const rows = inOrder(Object.keys(you.byEngine) as EngineId[]).sort((a, b) => share(b.id) - share(a.id))
  function share(id: EngineId, x = you) { const v = x.byEngine[id]; return v?.of ? v.named / v.of : 0 }
  if (!rows.length) return <p>No AI answers yet.</p>
  return (
    <>
      <p className={r.lead}>How often each AI names you, next to your rivals. The further right, the more answers.</p>
      <div className={s.legend}><Key color={s.paint.you}>{you.brand.name} (you)</Key>{others.slice(0, 2).map((o) => <Key key={o.brand.id} color={paint(o.brand)}>{o.brand.name}</Key>)}{others.length > 2 && <Key color={s.paint.rest}>Others</Key>}</div>
      <div>{rows.map((e) => {
        const best = others.toSorted((a, b) => share(e.id, b) - share(e.id, a))[0]
        const v = you.byEngine[e.id]!
        return (
          <div key={e.id} className={s.engineRow}>
            <strong>{e.name}</strong>
            <div className={`${s.dots} ${s.engineDots}`} aria-hidden>
              <div className={s.dotLine} />
              {others.map((o, i) => <span key={o.brand.id} className={s.dot} style={{ left: `calc(${pct(share(e.id, o))} + ${others.slice(0, i).filter((p) => share(e.id, p) === share(e.id, o)).length * 13}px)`, background: paint(o.brand) }} title={`${o.brand.name}: ${pct(share(e.id, o))}`} />)}
              <span className={`${s.dot} ${s.dotYou}`} style={{ left: pct(share(e.id)), background: s.paint.you }} title={`You: ${pct(share(e.id))}`} />
            </div>
            <span className={s.faint}>You {v.named} of {v.of}{best && share(e.id, best) > 0 ? `, ${best.brand.name} ${best.byEngine[e.id]!.named}` : ''}</span>
          </div>
        )
      })}</div>
      <h2 className={r.h2} style={{ marginTop: t.space.xl }}>Everyone named</h2>
      <div className={r.scroll} tabIndex={0} role="region" aria-label="Everyone named">
        <table className={r.table}>
          <thead><tr><th scope="col">Name</th><th scope="col" className="num">Answers</th><th scope="col" className="num">Share of answers</th><th scope="col" className="num">Share of all names</th><th scope="col" className="num">Usual place</th></tr></thead>
          <tbody>{m.standings.filter((x) => x.answers || !x.brand.found).map((x) => <tr key={x.brand.id}><td>{x.brand.name}{x.brand.you ? ' (you)' : x.brand.found ? ' (found in answers)' : ''}</td><td className="num">{x.answers}</td><td className="num">{pct(x.share)}</td><td className="num">{pct(x.voice)}</td><td className="num">{x.rank ? x.rank.toFixed(1) : 'none'}</td></tr>)}</tbody>
        </table>
      </div>
    </>
  )
}

export function Search({ m }: { m: Measured }) {
  const cols = inOrder([...new Set(m.search.flatMap((x) => Object.keys(x.places) as EngineId[]))])
  if (!cols.length) return <p className={r.lead}>No search results yet. Connect SerpApi in Set up to see your place on Google, Bing, DuckDuckGo, Yahoo and Yandex.</p>
  const placed = (id: EngineId) => m.search.filter((x) => x.places[id]?.you).length
  return (
    <>
      <p className={r.lead}>Your place in the first ten results. {cols.map((c) => `${c.name}: ${placed(c.id)} of ${m.search.length}`).join('. ')}.</p>
      <div className={r.scroll} tabIndex={0} role="region" aria-label="Your place in search results">
        <table className={r.table}>
          <thead><tr><th scope="col" style={{ minWidth: '13rem' }}>Question</th>{cols.map((c) => <th key={c.id} scope="col">{c.name}</th>)}</tr></thead>
          <tbody>{m.search.map((x) => <tr key={x.prompt}><th scope="row" style={{ fontWeight: 500 }}>{x.prompt}</th>{cols.map((c) => {
            const p = x.places[c.id]
            if (!p) return <td key={c.id} className={s.faint}>Not asked</td>
            if (p.problem) return <td key={c.id} className={s.faint}>{p.problem}</td>
            return (
              <td key={c.id}>
                <span className={s.slots} aria-hidden>{Array.from({ length: 10 }, (_, i) => <span key={i} className={`${s.slot} ${i + 1 === p.you ? s.slotYou : ''}`} />)}</span>
                <span className={s.place}>{p.you ? <a href={p.page!} target="_blank" rel="noreferrer noopener">Place {p.you}</a> : 'Not in the first 10'}</span>
                {p.first && p.you !== 1 && <span className={s.faint}>First: {p.first}</span>}
              </td>
            )
          })}</tr>)}</tbody>
        </table>
      </div>
    </>
  )
}

export function Sources({ m }: { m: Measured }) {
  const [open, setOpen] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  if (!m.sites.length) return <p className={r.lead}>None of the answers so far link to a source.</p>
  const total = m.sites.reduce((n, x) => n + x.answers, 0)
  const kinds = (Object.keys(KIND) as SiteKind[]).map((k) => ({ k, n: m.sites.filter((x) => x.kind === k).reduce((n, x) => n + x.answers, 0) })).filter((x) => x.n)
  const most = m.sites[0].answers
  // Review sites and forums first: anyone can join those. Then the ones that already back a rival.
  const joinable = (x: Measured['sites'][number]) => (x.kind === 'other' ? 0 : 1)
  const list = m.sites.filter((x) => (x.kind === 'reviews' || x.kind === 'community' || x.kind === 'other') && x.withYou < x.answers).sort((a, b) => joinable(b) - joinable(a) || b.withRival - a.withRival || b.answers - a.answers).slice(0, 6)
  return (
    <>
      <p className={r.lead}>Where AI gets its answers. Your site is linked in {m.citing.you} of the {count(m.citing.answers, 'answer')} that show sources.</p>
      <div className={s.stack} aria-hidden>{kinds.map((x) => <div key={x.k} className={s.stackPart} style={{ flex: x.n, background: KIND[x.k].color }} title={`${KIND[x.k].name}: ${pct(x.n / total)}`} />)}</div>
      <div className={s.legend}>{kinds.map((x) => <Key key={x.k} color={KIND[x.k].color}>{KIND[x.k].name} {pct(x.n / total)}</Key>)}</div>
      <h2 className={r.h2} style={{ marginTop: t.space.l }}>Sites AI links to most</h2>
      <div className={s.bars}>{m.sites.slice(0, all ? undefined : 15).map((x) => (
        <div key={x.host}>
          <button type="button" className={s.barRow} aria-expanded={open === x.host} onClick={() => setOpen(open === x.host ? null : x.host)}>
            <span style={{ overflowWrap: 'anywhere' }}><strong>{x.host}</strong><br /><span className={s.faint}>{KIND[x.kind].name}</span></span>
            <span className={s.barTrack} aria-hidden><span className={s.barFill} style={{ display: 'block', width: `${(x.answers / most) * 100}%`, background: KIND[x.kind].color }} /></span>
            <span className={s.barNo} aria-label={count(x.answers, 'answer')}>{x.answers}</span>
          </button>
          {open === x.host && <div className={s.barMore}><p>Used by {x.engines.map(nameOf).join(', ')}. {x.kind === 'you' ? '' : `You were named in ${x.withYou} of these ${count(x.answers, 'answer')}.`}</p><ul>{x.pages.slice(0, 10).map((p) => <li key={p.url}><a href={p.url} target="_blank" rel="noreferrer noopener">{p.title || p.url}</a> ({p.answers})</li>)}</ul></div>}
        </div>
      ))}</div>
      {m.sites.length > 15 && <p style={{ marginTop: t.space.s }}><button type="button" className={r.linkish} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${m.sites.length}`}</button></p>}
      {list.length > 0 && <><h2 className={r.h2} style={{ marginTop: t.space.xl }}>Places worth getting into</h2><p className={r.lead}>AI already trusts these for your questions, and often answers without you. Ask to be listed or reviewed, or answer honestly where people ask. Don't buy links or post as someone else.</p>
        <ul className={r.blind}>{list.map((x) => <li key={x.host}><strong>{x.host}</strong><br />{KIND[x.kind].name}. {x.answers - x.withYou} of the {count(x.answers, 'answer')} that used it left you out{x.withRival ? `. ${x.withRival} named a rival` : ''}. Start with <a href={x.pages[0].url} target="_blank" rel="noreferrer noopener">{x.pages[0].title || 'this page'}</a>.</li>)}</ul></>}
    </>
  )
}

export function Trend({ m, past }: { m: Measured; past: Past[] }) {
  const paint = colors(m)
  const points = useMemo<Past[]>(() => [...past, ...(m.open.answers ? [{ at: m.at, answers: m.open.answers, named: m.open.named, cited: m.open.cited, brands: m.standings.filter((x) => !x.brand.found).map((x) => ({ name: x.brand.name, you: x.brand.you, share: x.share })) }] : [])], [past, m])
  const [at, setAt] = useState(points.length - 1)
  if (points.length < 2) return <p className={r.lead}>Scan again in a week or a month. Two scans make a line, and this page will show whether you are being named more. Answers change from one day to the next, so don't read much into a small move.</p>
  const W = 900, H = 320, L = 44, R = 170, T = 12, B = 34
  const last = points.at(-1)!
  const names = last.brands.toSorted((a, b) => Number(b.you) - Number(a.you) || b.share - a.share).slice(0, 5)
  const top = Math.min(1, Math.max(0.2, Math.ceil(Math.max(...points.flatMap((p) => p.brands.map((b) => b.share))) * 5) / 5))
  const times = points.map((p) => +new Date(p.at)), span = times.at(-1)! - times[0] || 1
  const x = (i: number) => L + ((times[i] - times[0]) / span) * (W - L - R)
  const y = (v: number) => T + (1 - v / top) * (H - T - B)
  const lines = names.map((n) => ({ ...n, color: paint(n), pts: points.flatMap((p, i) => { const b = p.brands.find((k) => k.name === n.name); return b ? [{ i, v: b.share }] : [] }) }))
  // Labels at the line ends are pushed apart until none overlap.
  const labels = lines.map((l) => ({ l, y: y(l.pts.at(-1)?.v ?? 0) })).sort((a, b) => a.y - b.y)
  for (let i = 1; i < labels.length; i++) labels[i].y = Math.max(labels[i].y, labels[i - 1].y + 19)
  const over = Math.max(0, (labels.at(-1)?.y ?? 0) - (H - B)); for (const l of labels) l.y -= over
  const pick = Math.min(at, points.length - 1), now = points[pick]
  const move = (e: React.PointerEvent<SVGSVGElement>) => { const b = e.currentTarget.getBoundingClientRect(); const px = ((e.clientX - b.left) / b.width) * W; setAt(points.reduce((best, _, i) => (Math.abs(x(i) - px) < Math.abs(x(best) - px) ? i : best), 0)) }
  return (
    <>
      <p className={r.lead}>Share of AI answers that name each business, scan by scan.</p>
      <div className={s.tip} role="status"><strong>{day(now.at)}</strong>{names.map((n) => <Key key={n.name} color={paint(n)}>{n.name} {pct(now.brands.find((b) => b.name === n.name)?.share ?? 0)}</Key>)}</div>
      <svg className={s.chart} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`From ${day(points[0].at)} to ${day(last.at)}, you went from ${pct(points[0].brands.find((b) => b.you)?.share ?? 0)} to ${pct(last.brands.find((b) => b.you)?.share ?? 0)}.`} onPointerMove={move} onPointerDown={move}>
        {Array.from({ length: Math.round(top * 5) + 1 }, (_, i) => i / 5).map((v) => <g key={v}><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke={t.color.line} /><text x={L - 8} y={y(v) + 5} textAnchor="end" fontSize="14" fill={t.color.soft}>{pct(v)}</text></g>)}
        <line x1={x(pick)} x2={x(pick)} y1={T} y2={H - B} stroke={t.color.soft} />
        {lines.toReversed().map((l) => <g key={l.name}><polyline points={l.pts.map((p) => `${x(p.i)},${y(p.v)}`).join(' ')} fill="none" stroke={l.color} strokeWidth={l.you ? 4 : 2} strokeLinejoin="round" strokeLinecap="round" />{l.pts.filter((p) => p.i === pick || p.i === points.length - 1).map((p) => <circle key={p.i} cx={x(p.i)} cy={y(p.v)} r={l.you ? 6 : 5} fill={l.color} stroke={t.color.ground} strokeWidth="2" />)}</g>)}
        {labels.map(({ l, y: ly }) => <text key={l.name} x={W - R + 12} y={ly + 5} fontSize="14" fontWeight={l.you ? 750 : 450} fill={t.color.ink}>{l.name.length > 19 ? `${l.name.slice(0, 18)}…` : l.name}</text>)}
        <text x={L} y={H - 8} fontSize="14" fill={t.color.soft}>{day(points[0].at)}</text><text x={W - R} y={H - 8} textAnchor="end" fontSize="14" fill={t.color.soft}>{day(last.at)}</text>
      </svg>
      <details style={{ marginTop: t.space.m }}><summary>Show as a table</summary>
        <div className={r.scroll}><table className={r.table}><thead><tr><th scope="col">Scan</th><th scope="col" className="num">Answers</th>{names.map((n) => <th key={n.name} scope="col" className="num">{n.name}</th>)}</tr></thead>
          <tbody>{points.toReversed().map((p) => <tr key={p.at}><td>{day(p.at)}</td><td className="num">{p.answers}</td>{names.map((n) => <td key={n.name} className="num">{pct(p.brands.find((b) => b.name === n.name)?.share ?? 0)}</td>)}</tr>)}</tbody></table></div></details>
    </>
  )
}
