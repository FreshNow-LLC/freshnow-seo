import { ENGINES, engine } from '../../core/answers/engines.ts'
import type { Brand, Measured, SiteKind } from '../../core/answers/measure.ts'
import type { EngineId } from '../../core/answers/types.ts'
import * as s from '../styles/answers.css.ts'
import { t } from '../styles/theme.css.ts'

export const pct = (x: number) => `${Math.round(x * 100)}%`
export const nameOf = (id: EngineId) => engine(id).name
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
export const day = (iso: string) => new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' })
export const inOrder = (ids: EngineId[]) => ENGINES.filter((e) => ids.includes(e.id))

/** A name keeps its color in every chart: you, then the two rivals ahead of the rest in the latest scan. */
export function colors(m: Measured): (b: Pick<Brand, 'name' | 'you'>) => string {
  const [first, second] = m.standings.filter((x) => !x.brand.you && x.answers).map((x) => x.brand.name)
  return (b) => (b.you ? s.paint.you : b.name === first ? s.paint.first : b.name === second ? s.paint.second : s.paint.rest)
}

export const KIND: Record<SiteKind, { name: string; color: string }> = {
  you: { name: 'Your site', color: s.paint.you }, rival: { name: 'Rivals', color: s.paint.first }, reviews: { name: 'Review and listing sites', color: s.paint.second },
  community: { name: 'Forums and social', color: '#8fb4d9' }, reference: { name: 'Reference and official', color: '#a9b4af' }, other: { name: 'Blogs, news and other sites', color: s.paint.rest },
}

export const Key = ({ color, children }: { color: string; children: React.ReactNode }) => <span className={s.key}><span className={s.swatch} style={{ background: color }} aria-hidden />{children}</span>
export const inkOn = t.color.paint
