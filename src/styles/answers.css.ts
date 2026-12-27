import { globalStyle, style, styleVariants } from '@vanilla-extract/css'
import { calm, t, wide } from './theme.css.ts'

/** Chart colors, checked for color blindness together: you, the front rival, the second. Everyone else is gray. */
export const paint = { you: t.color.sign, first: t.color.barrier, second: '#2f6fb5', rest: '#7b8983' }

export const modes = style({ display: 'flex', gap: t.space.m, flexWrap: 'wrap' })
export const mode = style({ color: t.color.ink, textDecoration: 'none', padding: '0.25rem 0 0.1rem', borderBottom: '4px solid transparent', ':hover': { borderColor: t.color.soft }, selectors: { '&[aria-current]': { fontWeight: 750, borderColor: t.color.sign } } })
export const signRow = style({ display: 'flex', gap: t.space.s, flexWrap: 'wrap', marginTop: t.space.l, alignItems: 'center' })
export const ghost = style({ border: `2px solid ${t.color.paint}`, background: 'transparent', color: t.color.paint, borderRadius: 8, padding: '0.85rem 1.4rem 0.7rem', fontSize: t.size.l, fontWeight: 650, cursor: 'pointer', ':hover': { background: t.color.signDeep } })
export const example = style({ background: t.color.caution, padding: `${t.space.s} clamp(1rem, 4vw, 3rem)`, fontWeight: 600, display: 'flex', gap: t.space.m, flexWrap: 'wrap', justifyContent: 'space-between' })

/* The race: one lane for each name, distance is the share of answers. */
export const race = style({ background: t.color.asphalt, color: t.color.paint, borderBlock: `5px solid ${t.color.paint}`, boxShadow: `0 0 0 5px ${t.color.asphalt}`, margin: '5px 0' })
export const raceIn = style({ width: 'min(100% - 2rem, 62rem)', margin: '0 auto', padding: `${t.space.m} 0` })
export const raceHead = style({ display: 'flex', justifyContent: 'space-between', gap: t.space.m, flexWrap: 'wrap', marginBottom: t.space.s })
export const raceTitle = style({ fontSize: t.size.l, fontWeight: 750 })
export const raceNote = style({ fontSize: t.size.s, color: '#ccd4d0' })
export const track = style({ display: 'grid', gridTemplateColumns: '1fr', '@media': { [wide]: { gridTemplateColumns: '11rem 1fr 4.5rem', columnGap: t.space.m } } })
export const racer = style({ display: 'contents' })
export const racerName = style({ alignSelf: 'center', fontWeight: 650, lineHeight: 1.25, overflowWrap: 'anywhere', paddingTop: t.space.xs, '@media': { [wide]: { textAlign: 'right', paddingTop: 0 } } })
export const racerShare = style({ alignSelf: 'center', fontWeight: 750, fontVariantNumeric: 'tabular-nums', display: 'none', '@media': { [wide]: { display: 'block' } } })
export const racerShareInline = style({ fontWeight: 400, '@media': { [wide]: { display: 'none' } } })
export const raceLane = style({ position: 'relative', height: 44, borderBottom: '2px dashed rgb(244 246 245 / .35)', '::before': { content: '', position: 'absolute', inset: '0 0 0 60px', backgroundImage: 'linear-gradient(90deg, rgb(244 246 245 / .28) 1px, transparent 1px)', backgroundSize: '25% 100%' }, borderRight: '1px solid rgb(244 246 245 / .28)' })
export const raceCar = style({ position: 'absolute', top: 7, width: 60, height: 30, transition: 'left .8s cubic-bezier(.2,.75,.3,1)', '@media': { [calm]: { transition: 'none' } } })
export const raceTrail = style({ position: 'absolute', left: 0, top: 19, height: 6, borderRadius: 3, transition: 'width .8s cubic-bezier(.2,.75,.3,1)', '@media': { [calm]: { transition: 'none' } } })
export const raceAxis = style({ display: 'flex', justifyContent: 'space-between', fontSize: '0.8125rem', color: '#ccd4d0', padding: '4px 0 0 60px', '@media': { [wide]: { gridColumn: 2 } } })

/* Figures under the race */
export const facts = style({ display: 'grid', gap: 1, background: t.color.line, borderBottom: `1px solid ${t.color.line}`, gridTemplateColumns: 'repeat(2, 1fr)', '@media': { [wide]: { gridTemplateColumns: 'repeat(4, 1fr)' } } })
export const fact = style({ background: t.color.ground, padding: `${t.space.m} clamp(1rem, 2vw, 1.75rem)` })
export const factNo = style({ fontSize: '2rem', fontWeight: 750, lineHeight: 1.15 })
export const factText = style({ fontSize: t.size.s, color: t.color.soft, lineHeight: 1.45 })

/* Who gets named: questions down, engines across */
export const grid = style({ borderCollapse: 'separate', borderSpacing: '3px', width: '100%', minWidth: '46rem', fontSize: t.size.s })
globalStyle(`${grid} th`, { fontWeight: 650, textAlign: 'left', verticalAlign: 'bottom', padding: '0.35rem 0.3rem', lineHeight: 1.25 })
globalStyle(`${grid} thead th:not(:first-child)`, { width: '5.4rem', textAlign: 'center' })
globalStyle(`${grid} td`, { padding: 0, height: '3.4rem' })
export const question = style({ position: 'sticky', left: 0, zIndex: 1, background: t.color.ground, minWidth: '13rem', fontWeight: '500 !important' as never })
export const owner = style({ display: 'block', fontWeight: 400, color: t.color.soft })
const cell = style({ width: '100%', height: '100%', minHeight: '3.4rem', border: 0, borderRadius: 5, display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 1, cursor: 'pointer', padding: '0.25rem', lineHeight: 1.2, ':hover': { boxShadow: `inset 0 0 0 2px ${t.color.ink}` }, ':focus-visible': { outlineOffset: '-3px', boxShadow: 'none', outlineColor: t.color.service } })
export const cells = styleVariants({
  you: [cell, { background: t.color.sign, color: t.color.paint }], rival: [cell, { background: '#f8dcc8', color: t.color.ink }], nobody: [cell, { background: '#e6ece9', color: t.color.ink }],
  none: [cell, { background: 'transparent', color: t.color.soft, border: `1px solid ${t.color.line}` }], error: [cell, { background: t.color.paper, color: t.color.stop, border: `1px solid ${t.color.stop}` }], empty: [cell, { background: 'transparent', color: t.color.service, border: `1px dashed ${t.color.soft}` }],
})
export const cellBig = style({ fontWeight: 800, fontSize: '1.125rem' })
export const cellSmall = style({ fontSize: '0.75rem', overflowWrap: 'anywhere', maxWidth: '5rem' })
export const legend = style({ display: 'flex', flexWrap: 'wrap', gap: `${t.space.xs} ${t.space.m}`, fontSize: t.size.s, color: t.color.soft, marginBottom: t.space.s })
export const key = style({ display: 'inline-flex', alignItems: 'center', gap: '0.45rem' })
export const swatch = style({ width: 14, height: 14, borderRadius: 3, display: 'inline-block', flex: 'none' })

/* Rows with a bar or dots */
export const bars = style({ display: 'grid', gap: '2px' })
export const barRow = style({ display: 'grid', gridTemplateColumns: '1fr auto', columnGap: t.space.m, rowGap: 2, alignItems: 'center', width: '100%', background: 'none', border: 0, padding: '0.5rem 0', textAlign: 'left', cursor: 'pointer', borderBottom: `1px solid ${t.color.line}`, ':hover': { background: t.color.paper }, '@media': { [wide]: { gridTemplateColumns: '15rem 1fr 3rem' } } })
export const barTrack = style({ gridColumn: '1 / -1', gridRow: 2, height: 16, '@media': { [wide]: { gridColumn: 'auto', gridRow: 'auto' } } })
export const barFill = style({ height: '100%', borderRadius: '0 4px 4px 0', minWidth: 3 })
export const barNo = style({ textAlign: 'right', fontWeight: 700, fontVariantNumeric: 'tabular-nums' })
export const barMore = style({ padding: `${t.space.s} 0 ${t.space.m}`, display: 'grid', gap: t.space.xs, fontSize: t.size.s, overflowWrap: 'anywhere' })
export const stack = style({ display: 'flex', gap: 2, height: 24, marginBottom: t.space.s })
export const stackPart = style({ height: '100%', ':first-child': { borderRadius: '4px 0 0 4px' }, ':last-child': { borderRadius: '0 4px 4px 0' } })
export const dots = style({ position: 'relative', height: 34 })
export const dotLine = style({ position: 'absolute', left: 0, right: 0, top: 16, height: 2, background: t.color.line })
export const dot = style({ position: 'absolute', top: 9, width: 16, height: 16, marginLeft: -8, borderRadius: '50%', border: `2px solid ${t.color.ground}` })
export const dotYou = style({ top: 5, width: 24, height: 24, marginLeft: -12 })
export const engineRow = style({ display: 'grid', gridTemplateColumns: '1fr auto', gap: `0 ${t.space.m}`, padding: '0.5rem 0', borderBottom: `1px solid ${t.color.line}`, alignItems: 'center', '@media': { [wide]: { gridTemplateColumns: '10rem 1fr 13rem' } } })
export const engineDots = style({ gridColumn: '1 / -1', gridRow: 2, margin: '0 12px', '@media': { [wide]: { gridColumn: 'auto', gridRow: 'auto' } } })

/* Search places: ten slots, yours filled in */
export const slots = style({ display: 'grid', gridTemplateColumns: 'repeat(10, 1fr)', gap: 2, width: '6.2rem' })
export const slot = style({ height: 14, background: '#dbe3df', borderRadius: 2 })
export const slotYou = style({ background: t.color.sign })
export const place = style({ fontWeight: 700, display: 'block' })
export const faint = style({ color: t.color.soft, fontSize: t.size.s })

/* Dialogs */
export const veil = style({ position: 'fixed', inset: 0, background: 'rgb(22 35 29 / .55)', zIndex: 10 })
export const dialog = style({ position: 'fixed', zIndex: 11, inset: '0 0 0 auto', width: 'min(100%, 44rem)', background: t.color.ground, overflowY: 'auto', padding: 'clamp(1rem, 4vw, 2rem)', outline: 'none', ':focus-visible': { outline: 'none', boxShadow: 'none' } })
export const dialogHead = style({ display: 'flex', justifyContent: 'space-between', gap: t.space.m, alignItems: 'start', marginBottom: t.space.m })
export const said = style({ background: t.color.paper, border: `1px solid ${t.color.line}`, borderRadius: 8, padding: t.space.m, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', maxHeight: '26rem', overflowY: 'auto' })
globalStyle(`${said} mark`, { background: '#f8dcc8', color: 'inherit', padding: '0 .15em', borderRadius: 3 })
globalStyle(`${said} mark[data-you]`, { background: t.color.sign, color: t.color.paint })

/* Forms */
export const fields = style({ display: 'grid', gap: t.space.m })
export const group = style({ borderTop: `2px solid ${t.color.ink}`, paddingTop: t.space.m, display: 'grid', gap: t.space.m })
export const field = style({ display: 'grid', gap: 4 })
export const label = style({ fontWeight: 650 })
export const box = style({ width: '100%', minWidth: 0, font: 'inherit', color: 'inherit', padding: '0.6rem 0.75rem 0.5rem', border: `1.5px solid ${t.color.soft}`, borderRadius: 6, background: t.color.paper })
globalStyle(`textarea${box}`, { resize: 'vertical', lineHeight: 1.5 })
export const pair = style({ display: 'grid', gap: t.space.m, '@media': { [wide]: { gridTemplateColumns: '1fr 1fr' } } })
export const ticks = style({ display: 'grid', gap: '0.3rem', gridTemplateColumns: 'repeat(auto-fill, minmax(12rem, 1fr))' })
export const tick = style({ display: 'flex', gap: '0.5rem', alignItems: 'center', cursor: 'pointer' })
globalStyle(`${tick} input`, { width: 18, height: 18, accentColor: t.color.sign, flex: 'none' })
export const keyRow = style({ display: 'grid', gridTemplateColumns: '1fr auto', gap: t.space.s, alignItems: 'end' })
export const strong = style({ background: t.color.sign, color: t.color.paint, border: `1.5px solid ${t.color.sign}`, borderRadius: 6, padding: '0.6rem 1.1rem 0.45rem', fontWeight: 700, cursor: 'pointer', ':hover': { background: t.color.signDeep }, ':disabled': { background: '#dbe3df', borderColor: '#dbe3df', color: t.color.soft, cursor: 'default' } })
export const row = style({ display: 'flex', gap: t.space.s, flexWrap: 'wrap', alignItems: 'center' })
export const warn = style({ background: '#fbe9e7', borderLeft: `6px solid ${t.color.stop}`, padding: `${t.space.s} ${t.space.m}`, overflowWrap: 'anywhere' })
export const good = style({ background: '#dfeee7', borderLeft: `6px solid ${t.color.sign}`, padding: `${t.space.s} ${t.space.m}`, overflowWrap: 'anywhere' })

/* Writing */
export const chance = style({ display: 'grid', gap: t.space.xs, padding: `${t.space.m} 0`, borderBottom: `1px solid ${t.color.line}`, '@media': { [wide]: { gridTemplateColumns: '1fr auto', columnGap: t.space.l, alignItems: 'center' } } })
export const preview = style({ background: t.color.paper, border: `1px solid ${t.color.line}`, borderRadius: 8, padding: 'clamp(1rem, 4vw, 2rem)', overflowWrap: 'anywhere' })
globalStyle(`${preview} > * + *`, { marginTop: t.space.s })
globalStyle(`${preview} h1`, { fontSize: t.size.xl, lineHeight: 1.25 })
globalStyle(`${preview} h2, ${preview} h3`, { fontSize: t.size.l, lineHeight: 1.3, marginTop: t.space.m })
globalStyle(`${preview} ul`, { listStyle: 'disc', paddingLeft: '1.3rem' })
globalStyle(`${preview} ol`, { listStyle: 'decimal', paddingLeft: '1.5rem' })
globalStyle(`${preview} table`, { borderCollapse: 'collapse', display: 'block', overflowX: 'auto', fontSize: t.size.s })
globalStyle(`${preview} th, ${preview} td`, { border: `1px solid ${t.color.line}`, padding: '0.4rem 0.6rem', textAlign: 'left' })

/* Trend */
export const chart = style({ width: '100%', height: 'auto', display: 'block', touchAction: 'pan-y', overflow: 'visible' })
export const tip = style({ background: t.color.paper, border: `1px solid ${t.color.line}`, borderRadius: 6, padding: `${t.space.xs} ${t.space.s}`, fontSize: t.size.s, display: 'flex', flexWrap: 'wrap', gap: `0 ${t.space.m}`, minHeight: '2.4rem', alignItems: 'center', marginBottom: t.space.s })

export const ways = style({ display: 'grid', gap: `${t.space.s} ${t.space.l}`, margin: 0, '@media': { [wide]: { gridTemplateColumns: '1fr 1fr' } } })
globalStyle(`${ways} dd`, { margin: '0 0 0 1.35rem', fontSize: t.size.s, color: t.color.soft })
