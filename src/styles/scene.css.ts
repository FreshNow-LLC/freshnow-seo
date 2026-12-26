import { createVar, keyframes, style, styleVariants } from '@vanilla-extract/css'
import { calm, t, wide } from './theme.css.ts'

export const scene = style({ background: t.color.sky })
export const top = style({ display: 'flex', justifyContent: 'space-between', gap: t.space.m, flexWrap: 'wrap', padding: `${t.space.m} clamp(1rem, 4vw, 3rem)`, fontSize: t.size.s })
export const name = style({ fontWeight: 800, fontSize: t.size.m })

/* The guide sign */
export const signWrap = style({ position: 'relative', width: 'min(100% - 2rem, 58rem)', margin: `${t.space.s} auto 0`, paddingBottom: '3.25rem',
  '::before': { content: '', position: 'absolute', bottom: 0, left: '14%', right: '14%', height: '5.5rem', borderInline: '14px solid #8b969b' },
  '@media': { [wide]: { paddingBottom: '4.75rem', marginTop: t.space.l } } })
export const sign = style({ position: 'relative', background: t.color.sign, color: t.color.paint, borderRadius: '22px', padding: '7px' })
export const signFace = style({ border: `3px solid ${t.color.paint}`, borderRadius: '16px', padding: 'clamp(1.25rem, 4vw, 2.75rem)' })
export const signTitle = style({ fontSize: t.size.sign, fontWeight: 750, lineHeight: 1.08, letterSpacing: '-0.015em', textWrap: 'balance', maxWidth: '19ch', outline: 'none', selectors: { '&:focus-visible': { outline: 'none', boxShadow: 'none' } } })
/* Room for a two-line title, so the sign keeps its size while the words change. */
export const signWords = style({ '@media': { [wide]: { minHeight: `calc(${t.size.sign} * 2.16 + 3rem)` } } })
export const signTitleLong = style({ maxWidth: '24ch' })
export const signText = style({ marginTop: t.space.s, fontSize: t.size.l, lineHeight: 1.4, maxWidth: '52ch', overflowWrap: 'anywhere', minHeight: '1.4em' })
export const form = style({ display: 'grid', gap: t.space.s, marginTop: t.space.l, '@media': { [wide]: { gridTemplateColumns: '1fr auto' } } })
export const input = style({ width: '100%', minWidth: 0, padding: '0.95rem 1.1rem 0.8rem', border: 0, borderRadius: '8px', background: t.color.paper, color: t.color.ink, fontSize: t.size.l, ':focus-visible': { outlineOffset: 0, boxShadow: 'none', outlineWidth: 4 }, '::placeholder': { color: '#6c7a74', opacity: 1 } })
export const go = style({ border: 0, borderRadius: '8px', padding: '0.95rem 1.6rem 0.8rem', background: t.color.caution, color: t.color.ink, fontSize: t.size.l, fontWeight: 750, cursor: 'pointer', ':hover': { background: '#ffd048' }, ':active': { transform: 'translateY(1px)' } })
export const hidden = style({ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clipPath: 'inset(50%)', whiteSpace: 'nowrap' })

/* The road. Cars and barriers sit at --at, a share of its length. It runs across on wide screens and down on phones. */
export const at = createVar()
export const back = createVar()
export const road = style({ position: 'relative', background: t.color.asphalt, height: '7.5rem', overflow: 'hidden', borderBlock: `5px solid ${t.color.paint}`, boxShadow: `0 0 0 5px ${t.color.asphalt}`, margin: '5px 0' })
export const lane = style({ position: 'absolute', background: `repeating-linear-gradient(90deg, ${t.color.paint} 0 2.25rem, transparent 2.25rem 4.75rem)`, height: 5, left: 0, right: 0, top: 'calc(50% - 2.5px)' })
const drive = keyframes({ from: { left: '-6rem' }, to: { left: 'calc(100% + 1rem)' } })
const arrive = keyframes({ from: { left: '-6rem' } })
export const car = style({ position: 'absolute', width: 64, height: 32, left: `calc(${at} * 1% - ${back} * 1px)` })
export const lanes = styleVariants({ near: { bottom: '0.7rem' }, far: { top: '0.7rem' } })
export const driving = style({ animation: `${drive} 3.6s linear infinite`, '@media': { [calm]: { animation: 'none' } } })
export const arriving = style({ animation: `${arrive} 1.1s cubic-bezier(.2,.75,.3,1) backwards`, '@media': { [calm]: { animation: 'none' } } })
const drop = keyframes({ from: { transform: 'translateY(-110%)' } })
export const barrier = style({ position: 'absolute', top: 0, bottom: 0, width: 24, left: `calc(${at} * 1%)`, background: `repeating-linear-gradient(135deg, ${t.color.barrier} 0 14px, ${t.color.paint} 14px 28px)`, animation: `${drop} .45s .75s cubic-bezier(.3,1.3,.5,1) backwards`, '@media': { [calm]: { animation: 'none' } } })
export const closed = style({ position: 'absolute', inset: 0, left: `calc(${at} * 1%)`, background: 'rgb(22 35 29 / .45)' })

export const nearOnly = style({ top: '50%' })

/* The four stops under the road */
export const stops = style({ display: 'grid', gap: 1, background: t.color.line, borderBottom: `1px solid ${t.color.line}`, '@media': { [wide]: { gridTemplateColumns: 'repeat(4, 1fr)' } } })
export const stop = style({ display: 'grid', gridTemplateColumns: 'auto 1fr', columnGap: t.space.s, alignItems: 'start', textAlign: 'left', border: 0, background: t.color.ground, padding: `${t.space.m} clamp(1rem, 2vw, 1.75rem)`, cursor: 'pointer',
  ':hover': { background: t.color.paper }, ':focus-visible': { outlineOffset: '-4px', boxShadow: 'none', outlineColor: t.color.service },
  selectors: { '&[aria-pressed="true"]': { background: t.color.paper, boxShadow: `inset 0 5px ${t.color.sign}` } } })
export const stopNo = style({ background: t.color.sign, color: t.color.paint, fontWeight: 800, borderRadius: 6, minWidth: '1.9rem', padding: '0.2rem 0 0', textAlign: 'center', lineHeight: 1.6 })
export const stopName = style({ display: 'block', fontWeight: 750, fontSize: t.size.l, lineHeight: 1.4 })
export const stopQ = style({ display: 'block', fontSize: t.size.s, color: t.color.soft, lineHeight: 1.45 })
export const stopState = style({ display: 'block', marginTop: t.space.xs, fontWeight: 700, fontSize: t.size.s })
