import type { AeoContentAudit, AeoQuestionBlock, Finding } from '../types.ts'
import type { Line, PageFacts } from './page-facts.ts'

// Does each question on the site get a straight answer, and do pages say anything specific?

const count = (s: string) => s.split(/\s+/).filter(Boolean).length
const key = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
/** Openings that put off the answer. */
const FLUFF = /^(in today['’]s|in the (modern|digital|fast)|when it comes to|have you ever|are you (looking|tired)|great question|that['’]s a (great|good)|welcome to|as we all know|it['’]s no secret|there are many (factors|reasons|things)|before we (dive|get)|let['’]s (dive|take a look|explore)|if you['’]re (like|reading)|this is (one of the|a) (most )?(common|frequently))/i
const PUFF = /\b(world[- ]class|best[- ]in[- ]class|industry[- ]leading|market[- ]leading|cutting[- ]edge|state[- ]of[- ]the[- ]art|next[- ]level|unparalleled|unmatched|innovative|seamless(ly)?|robust|premier|top[- ]notch|high[- ]quality|exceptional|passionate|tailored solutions?|holistic|synerg\w+|revolutionary|game[- ]chang\w+|trusted partner|excellence|bespoke|one[- ]stop|second to none)\b/gi

/** A list answers as a whole; a paragraph answers by itself. */
function answerAfter(lines: Line[], i: number): string {
  const rest: Line[] = []
  for (let j = i + 1; j < lines.length; j++) { const l = lines[j]; if (l.kind === 'heading' || l.kind === 'question' || l.region !== lines[i].region) break; rest.push(l) }
  if (!rest.length) return ''
  if (rest[0].kind === 'text') {
    // "It depends on:" only makes sense with the list under it.
    if (/:$/.test(rest[0].text)) return rest.slice(0, 1 + Math.max(0, rest.slice(1).findIndex((l) => l.kind === 'text') + 1 || rest.length)).map((l) => l.text).join(' ')
    return rest[0].text
  }
  const end = rest.findIndex((l) => l.kind !== rest[0].kind)
  return rest.slice(0, end < 0 ? undefined : end).map((l) => l.text).join(' ')
}

export const DIRECT_MAX = 70

export function auditAnswers(facts: PageFacts[], skip: (path: string) => boolean = () => false): AeoContentAudit {
  const blocks: AeoQuestionBlock[] = [], vague: string[] = [], ghosts: AeoContentAudit['faqNotShown'] = []
  const seen = new Set<string>()
  for (const p of facts) {
    const faq = new Set(p.faq.map(key))
    p.lines.forEach((l, i) => {
      if (l.kind !== 'question' || l.region !== 'main') return
      const answer = answerAfter(p.lines, i), n = count(answer)
      // The same block repeated on every page is one question.
      const k = key(l.text) + key(answer).slice(0, 80)
      if (seen.has(k)) return
      seen.add(k)
      blocks.push({ pageUrl: p.url, path: p.path, heading: l.text, hasImmediateAnswer: n > 0, answerWordCount: n, startsWithFluff: FLUFF.test(answer), isConciseDirectAnswer: n > 0 && n <= DIRECT_MAX && !FLUFF.test(answer), hasMatchingFaqSchema: faq.has(key(l.text)) })
    })
    if (p.faq.length) { const page = key(p.lines.map((l) => l.text).join(' ')); const gone = p.faq.filter((q) => !page.includes(key(q))); if (gone.length) ghosts.push({ path: p.path, questions: gone }) }
    const main = p.lines.filter((l) => l.region === 'main').map((l) => l.text).join(' ')
    if (!skip(p.path) && count(main) >= 120 && !p.tables && !p.steps && !/\d/.test(main.replace(/©?\s*\b(19|20)\d\d\b/g, '')) && new Set((main.match(PUFF) ?? []).map((w) => w.toLowerCase())).size >= 3) vague.push(p.path)
  }
  return { questionHeadingsFound: blocks.length, wellAnsweredCount: blocks.filter((b) => b.isConciseDirectAnswer).length, blocks: blocks.slice(0, 200), hasFaqSchema: facts.some((f) => f.faq.length > 0), faqNotShown: ghosts, pagesWithLowFactDensity: vague }
}

export function judgeAnswers(a: AeoContentAudit): Finding[] {
  const out: Finding[] = []
  const pages = (bs: AeoQuestionBlock[]) => [...new Set(bs.map((b) => b.path))].sort()
  const list = (bs: AeoQuestionBlock[]) => bs.slice(0, 4).map((b) => `"${b.heading}"`).join(', ')
  const none = a.blocks.filter((b) => !b.hasImmediateAnswer)
  if (none.length) out.push({ id: 'question-unanswered', stage: 'understand', severity: 'medium', title: none.length === 1 ? 'A question on your site has no answer under it' : `${none.length} questions on your site have no answer under them`,
    why: `Nothing follows ${list(none)} in the page that is sent out. If the answer opens on a click, it may be loaded by a script that many AI assistants don't run.`, fix: 'Put the answer in the page itself, right under the question. It can still be folded away until someone clicks.', pages: pages(none) })
  const late = a.blocks.filter((b) => b.startsWithFluff || b.answerWordCount > 90)
  if (late.length) out.push({ id: 'answer-buried', stage: 'choose', severity: 'low', title: 'Some answers take a while to get to the point',
    why: `Under ${list(late)}, the first paragraph is long or starts with a warm-up. People skim, and a short, plain answer is easier to quote.`, fix: 'Answer in the first sentence or two, so it makes sense on its own. Put the detail after it.', pages: pages(late) })
  if (a.faqNotShown.length) out.push({ id: 'faq-hidden', stage: 'understand', severity: 'low', title: 'Your FAQ data has questions the page doesn\'t show',
    why: `For example, "${a.faqNotShown[0].questions[0]}". Google asks that structured data match what visitors can see.`, fix: 'Show the question and answer on the page, or remove it from the FAQPage data.', pages: a.faqNotShown.map((g) => g.path).sort() })
  if (a.pagesWithLowFactDensity.length) out.push({ id: 'vague-page', stage: 'choose', severity: 'low', title: 'Some pages praise you without saying anything specific',
    why: 'They use words like "innovative" and "industry-leading", and not one number, price, list of steps or table. There is nothing for a customer to compare or an assistant to quote.', fix: 'Swap each claim for a fact you can stand behind: a price, a time, a place, a number of jobs, a step-by-step.', pages: [...a.pagesWithLowFactDensity].sort() })
  return out
}
