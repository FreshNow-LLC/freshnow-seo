import { BLIND_SPOTS, UTILITY } from '../../core/rules.ts'
import type { Report } from '../../core/types.ts'
import * as s from '../styles/report.css.ts'

const cut = (t: string, n: number) => (t.length > n ? `${t.slice(0, n).replace(/\s+\S*$/, '')} ...` : t)

export function PagesTable({ report }: { report: Report }) {
  return (
    <>
      <p className={s.lead}>{report.hitPageLimit ? `The first ${report.pages.length} pages. This site has more.` : `Every page found by following links and the sitemap: ${report.pages.length}.`}{report.skippedByRobots.length > 0 && ` ${report.skippedByRobots.length} were skipped because robots.txt asks for that.`}</p>
      <div className={s.scroll} tabIndex={0} role="region" aria-label="Pages checked">
        <table className={s.table}>
          <thead><tr><th scope="col">Page</th><th scope="col">Title</th><th scope="col">Main heading</th><th scope="col" className="num">Words</th><th scope="col" className="num">Clicks from home</th></tr></thead>
          <tbody>
            {report.pages.map((p) => (
              <tr key={p.url}>
                <td><a href={p.url} target="_blank" rel="noreferrer noopener">{p.path}</a></td>
                {p.status === 200
                  ? <><td>{p.title || <em className={s.gap}>None</em>}</td><td>{p.h1[0] ?? <em className={s.gap}>None</em>}</td><td className="num">{p.words}</td></>
                  : <td colSpan={3}>{p.redirectTo ? `Redirects to ${p.redirectTo}` : p.status ? <em className={s.gap}>Error {p.status}</em> : <em className={s.gap}>No answer</em>}</td>}
                <td className="num">{p.depth ?? 'No link'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}

export function Results({ report }: { report: Report }) {
  const host = new URL(report.origin).host
  const pages = report.pages.filter((p) => p.status === 200 && !p.noindex)
    .sort((a, b) => Number(UTILITY.test(a.path)) - Number(UTILITY.test(b.path)) || (a.depth ?? 99) - (b.depth ?? 99) || a.path.length - b.path.length).slice(0, 10)
  return (
    <div className={s.split}>
      <section>
        <h2 className={s.h2}>How your pages may look in results</h2>
        <p className={s.lead}>Search engines can rewrite these. Read each one as a stranger: would you click?</p>
        {pages.map((p) => (
          <div key={p.url} className={s.result}>
            <p className={s.resultUrl}>{host}{p.path === '/' ? '' : p.path}</p>
            <p className={s.resultTitle}>{p.title ? cut(p.title, 60) : <em className={s.gap}>No title</em>}</p>
            <p className={s.resultText}>{p.description ? cut(p.description, 158) : <em className={s.gap}>No description. The search engine will pick a sentence from the page.</em>}</p>
          </div>
        ))}
      </section>
      <section>
        <h2 className={s.h2}>Who may read your site</h2>
        {(['search', 'training'] as const).map((kind) => (
          <div key={kind}>
            {kind === 'training' && <p className={s.lead}>These only collect text to train AI models. Blocking them doesn't affect search. It is your choice.</p>}
            <ul className={s.bots}>
              {report.bots.filter((b) => b.kind === kind).map((b) => <li key={b.name} className={s.bot}><span>{b.product}</span><span className={b.allowed ? s.yes : kind === 'search' ? s.no : undefined}>{b.allowed ? 'Allowed' : 'Blocked'}</span></li>)}
            </ul>
          </div>
        ))}
        <p className={s.lead}>This is what your robots.txt says. A firewall can still turn bots away, and that doesn't show here.</p>
      </section>
    </div>
  )
}

export function BlindSpots() {
  return (
    <>
      <p className={s.lead}>A clean report means search engines can use your site. It doesn't mean people are looking for it. These questions need other places to answer, and all of them are free.</p>
      <div className={s.blind}>
        {BLIND_SPOTS.map((b) => <section key={b.question}><h3 className={s.h3}>{b.question}</h3><p>{b.answer} {b.link && <a href={b.link.href} target="_blank" rel="noreferrer noopener">{b.link.label}</a>}</p></section>)}
      </div>
    </>
  )
}
