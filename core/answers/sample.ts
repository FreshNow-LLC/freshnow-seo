import type { Answer, EngineId, Hit, Past, Project, ProjectState, Run, Source } from './types.ts'

// An invented shop with invented rivals, so people can see the report before they add a key. Always shown as an example.
const project: Project = {
  domain: 'maplestreetbikes.example', brand: 'Maple Street Bikes', aliases: [], country: 'us', city: 'Mapleton', region: 'Ohio', ignored: [],
  rivals: [{ name: 'Harbor Cycle Co', domain: 'harborcycle.example' }, { name: 'Pedal Barn', domain: 'pedalbarn.example' }, { name: 'Northside Bikes', domain: 'northsidebikes.example' }],
  prompts: ['Where can I get a bike fixed the same day in Mapleton?', 'Best shop for a first road bike under $900', 'Who fits bikes for kids near Mapleton?', 'Which bike shops service e-bikes they did not sell?', 'How much should a bike tune-up cost?', 'Is Maple Street Bikes any good?'],
  engines: ['chatgpt', 'perplexity', 'gemini', 'ai-overview', 'ai-mode', 'claude', 'copilot', 'google', 'bing', 'duckduckgo', 'yahoo'], publish: null,
}
const NAMES: Record<string, string> = { m: 'Maple Street Bikes', h: 'Harbor Cycle Co', p: 'Pedal Barn', n: 'Northside Bikes' }
const PAGES: Record<string, Source> = Object.fromEntries(([
  ['m', 'https://maplestreetbikes.example/repairs', 'Same-day bike repairs'], ['h', 'https://harborcycle.example/workshop', 'Harbor Cycle workshop'], ['p', 'https://pedalbarn.example/road-bikes', 'Road bikes at Pedal Barn'],
  ['r', 'https://www.reddit.com/r/mapleton/comments/bike_repair', 'Honest bike repair in Mapleton?'], ['y', 'https://www.yelp.com/search?find_desc=bike+repair', 'Best bike repair near Mapleton'],
  ['g', 'https://cyclingguide.example/tune-up-cost', 'What a tune-up costs'], ['c', 'https://mapletonchronicle.example/best-bike-shops', 'The five best bike shops in Mapleton'], ['w', 'https://en.wikipedia.org/wiki/Electric_bicycle', 'Electric bicycle'],
] as const).map(([k, url, title]) => [k, { url, title, cited: true }]))

// For each question, one entry per AI engine in the order below: names in the order they appear, then sources.
const AI: EngineId[] = ['chatgpt', 'perplexity', 'gemini', 'ai-overview', 'ai-mode', 'claude', 'copilot']
const SAID = [
  ['hmp cr', 'mhn mcr', 'hp hc', 'hmn hyc', 'hm hmy', 'h h', 'mh mc'], ['ph pc', 'p p', 'phn pcr', '- -', 'pn pr', 'p pc', 'ph pc'], ['h c', 'hn cy', 'n y', 'h hy', 'hn cy', '. .', 'h y'],
  ['. w', 'h rh', '. w', '- -', 'h hw', '. w', 'hn r'], ['. g', '. gc', '. g', '. g', '. gy', '. g', '- -'], ['m y', 'm my', 'm y', '- -', 'm m', 'm my', 'm y'],
]
const SEARCH: EngineId[] = ['google', 'bing', 'duckduckgo', 'yahoo']
const PLACE = [[4, 3, 3, 4], [0, 9, 9, 0], [8, 6, 7, 6], [0, 0, 0, 0], [0, 10, 0, 0], [1, 1, 1, 1]]

const ASKED = [['How long does it take to fix a bike?', 'Can bike shops fix a flat while you wait?'], ['Is $900 enough for a good road bike?'], ['What size bike does a 7 year old need?'], ['Can any bike shop work on an electric bike?'], ['Is a yearly bike tune-up worth it?', 'How long does it take to fix a bike?'], []]

function run(): Run {
  const at = '2026-12-21T14:00:00.000Z', answers: Answer[] = []
  project.prompts.forEach((prompt, q) => {
    AI.forEach((engine, i) => {
      const [names, from] = SAID[q][i].split(' ')
      const list = names.replace(/[.-]/g, '').split('').map((k) => NAMES[k])
      const text = names === '-' ? '' : list.length ? `Here are good places to start:\n\n${list.map((n, j) => `${j + 1}. **${n}** ${j ? 'is another choice people mention.' : 'comes up most often for this.'}`).join('\n')}\n\nCall ahead, since hours change with the season.` : 'It depends on the bike and the work. Ask for a price in writing before you leave the bike, and check what is included.'
      answers.push({ prompt, engine, at, status: names === '-' ? 'none' : 'ok', text, sources: names === '-' ? [] : from.split('').map((k) => PAGES[k]).filter(Boolean), hits: [] })
    })
    SEARCH.forEach((engine, i) => {
      const you = PLACE[q][i]
      const pool = [PAGES.h, PAGES.y, PAGES.c, PAGES.p, PAGES.r, PAGES.g]
      const hits: Hit[] = Array.from({ length: 10 }, (_, n) => ({ position: n + 1, ...(n + 1 === you ? PAGES.m : pool[(n + q) % pool.length]) }))
      answers.push({ prompt, engine, at, status: 'ok', text: '', sources: [], hits, ...(engine === 'google' && { asks: ASKED[q] }) })
    })
  })
  return { id: 'example', at, domain: project.domain, answers }
}

const TREND: [string, number, number[]][] = [['2026-11-16', 2, [0.07, 0.55, 0.31, 0.21]], ['2026-11-23', 3, [0.1, 0.59, 0.28, 0.24]], ['2026-11-30', 3, [0.1, 0.52, 0.31, 0.21]], ['2026-12-07', 4, [0.13, 0.55, 0.34, 0.24]], ['2026-12-14', 4, [0.14, 0.5, 0.29, 0.26]]]
const past: Past[] = TREND.map(([d, named, s]) => ({ at: `${d}T14:00:00.000Z`, answers: 30, named, cited: Math.max(0, named - 2), brands: Object.values(NAMES).map((name, i) => ({ name, you: i === 0, share: s[i] })) }))

export const sample = (): ProjectState => ({ project, run: run(), past, drafts: [] })
