import { useState } from 'react'
import { DIRECT_MAX } from '../../core/checks/aeo-answerability.ts'
import { FIELD, notInBlock } from '../../core/checks/local-entity.ts'
import type { Report } from '../../core/types.ts'
import { save } from '../save.ts'
import * as s from '../styles/report.css.ts'

function File({ text, name, type, label }: { text: string; name: string; type: string; label: string }) {
  const [said, setSaid] = useState('Copy')
  return (
    <>
      <div className={s.codeHead}>
        <button type="button" className={s.button} aria-live="polite" onClick={async () => { try { await navigator.clipboard.writeText(text); setSaid('Copied') } catch { setSaid('Copying is blocked in this browser') } setTimeout(() => setSaid('Copy'), 2500) }}>{said}</button>
        <button type="button" className={s.button} onClick={() => save(name, type, text)}>Download {name}</button>
      </div>
      <pre className={s.code} tabIndex={0} role="region" aria-label={label}>{text}</pre>
    </>
  )
}

export function DetailsPanel({ report }: { report: Report }) {
  const e = report.localEntity, l = report.llmsTxt
  const host = new URL(report.origin).host.replace(/[^\w.-]/g, '-')
  const missing = notInBlock(e)
  return (
    <>
      <h2 className={s.h2}>What your site says about your business</h2>
      <p className={s.lead}>{e.napRecords.length ? `${e.napConsistent ? 'Your name, address and phone match everywhere they were found.' : 'Your details don\'t all match. What to fix has the list.'}${e.hasBranches ? ' You have several addresses, so each one is treated as its own location.' : ''}` : 'No business name, address or phone was found in the pages checked.'}</p>
      {e.napRecords.length > 0 && <div className={s.scroll} tabIndex={0} role="region" aria-label="Business details found">
        <table className={s.table}>
          <thead><tr><th scope="col">Told to</th><th scope="col">Name</th><th scope="col">Phone</th><th scope="col">Address</th><th scope="col">Found on</th></tr></thead>
          <tbody>{e.napRecords.slice(0, 15).map((n, i) => <tr key={i}><td>{n.source === 'json-ld' ? 'Search engines' : 'Visitors'}</td><td>{n.name}</td><td>{n.phone}</td><td>{n.address}</td><td><a href={n.pageUrl} target="_blank" rel="noreferrer noopener">{new URL(n.pageUrl).pathname}</a>{(n.pages ?? 1) > 1 && ` and ${n.pages! - 1} more`}</td></tr>)}</tbody>
        </table>
      </div>}

      <section className={s.block}>
        <h2 className={s.h2}>Structured data, ready to paste</h2>
        <p>This tells search engines who you are. It holds only what your site already says, so check each line. Put it in the head of your home page, in place of any block like it.</p>
        {e.napMismatches.length > 0 && <p className={s.note} style={{ marginTop: '1rem' }}><strong>Your details conflict.</strong> Settle which is right first. This block uses what search engines are told today.</p>}
        <File text={e.generatedJsonLd} name={`${host}-business.html`} type="text/html" label="Structured data" />
        {missing.length > 0 && <><p style={{ marginTop: '1rem' }}>Not found on your site, so it was left out. Add the ones that are true for you:</p><ul className={s.facts}>{missing.map((f) => <li key={f}>{FIELD[f].name}</li>)}</ul></>}
      </section>

      <section className={s.block}>
        <h2 className={s.h2}>llms.txt, if you want one</h2>
        <p>{l.exists ? (l.issues.length ? `You have one, with mistakes: ${l.issues.join(' ')}` : `You have one, and it looks right. It links to ${l.linkedPagesCount} of your pages.`) : 'You don\'t have one, and nothing is wrong with that.'} Google says it doesn't use this file, and studies in 2026 found AI crawlers almost never ask for it. Some coding tools do read it, so it is most useful for software documentation.</p>
        <File text={l.generatedDraft} name="llms.txt" type="text/plain" label="llms.txt" />
      </section>
    </>
  )
}

export function AnswersPanel({ report }: { report: Report }) {
  const a = report.answers
  if (!a.blocks.length) return <p className={s.lead}>No questions were found in the headings of your pages. If customers keep asking you the same things, a page that asks and answers them in their words is a good place to start.</p>
  const state = (b: (typeof a.blocks)[number]) => (!b.hasImmediateAnswer ? <span className={s.no}>No answer in the page</span> : b.isConciseDirectAnswer ? <span className={s.yes}>Straight answer</span> : b.startsWithFluff ? 'Starts with a warm-up' : 'Long first paragraph')
  return (
    <>
      <h2 className={s.h2}>Questions your pages answer</h2>
      <p className={s.lead}>{a.wellAnsweredCount} of {a.questionHeadingsFound} get to the point: they start with the answer and take {DIRECT_MAX} words or fewer. That is a guide for busy readers, not a rule from Google, which says you don't need to write in a special way for AI.</p>
      <div className={s.scroll} tabIndex={0} role="region" aria-label="Questions your pages answer">
        <table className={s.table}>
          <thead><tr><th scope="col">Question</th><th scope="col">Page</th><th scope="col">First answer</th><th scope="col" className="num">Words</th></tr></thead>
          <tbody>{a.blocks.map((b, i) => <tr key={i}><td>{b.heading}</td><td><a href={b.pageUrl} target="_blank" rel="noreferrer noopener">{b.path}</a></td><td>{state(b)}</td><td className="num">{b.answerWordCount}</td></tr>)}</tbody>
        </table>
      </div>
      <p className={s.note} style={{ marginTop: '1.5rem' }}>{a.hasFaqSchema ? 'Your site has FAQ structured data. You can keep it, but don\'t expect extra space in results:' : 'You don\'t need FAQ structured data for these.'} Google stopped showing FAQ results in May 2026.</p>
    </>
  )
}
