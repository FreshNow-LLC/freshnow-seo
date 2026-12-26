type Rule = { allow: boolean; path: string }
export type Robots = Map<string, Rule[]>

export function parseRobots(text: string): Robots {
  const groups: Robots = new Map()
  let agents: string[] = []
  let inRules = false
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.split('#')[0].trim()
    const i = line.indexOf(':')
    if (i < 0) continue
    const key = line.slice(0, i).trim().toLowerCase()
    const value = line.slice(i + 1).trim()
    if (key === 'user-agent') {
      if (inRules) { agents = []; inRules = false }
      agents.push(value.toLowerCase())
      if (!groups.has(value.toLowerCase())) groups.set(value.toLowerCase(), [])
    } else if (key === 'allow' || key === 'disallow') {
      inRules = true
      if (value) for (const a of agents) groups.get(a)!.push({ allow: key === 'allow', path: value })
    }
  }
  return groups
}

function matches(pattern: string, path: string): boolean {
  const end = pattern.endsWith('$')
  const parts = (end ? pattern.slice(0, -1) : pattern).split('*')
  if (!path.startsWith(parts[0])) return false
  let at = parts[0].length
  for (let i = 1; i < parts.length; i++) {
    const last = i === parts.length - 1
    const found = last && end ? (path.length - parts[i].length >= at && path.endsWith(parts[i]) ? path.length - parts[i].length : -1) : path.indexOf(parts[i], at)
    if (found < 0) return false
    at = found + parts[i].length
  }
  return !end || at === path.length
}

/** The longest matching rule wins, and allow wins a tie, as Google documents it. */
export function isAllowed(robots: Robots, agent: string, path: string): boolean {
  const rules = robots.get(agent.toLowerCase()) ?? robots.get('*') ?? []
  let best: Rule | null = null
  for (const r of rules) if (matches(r.path, path) && (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow))) best = r
  return best ? best.allow : true
}

export const BOTS: { name: string; product: string; kind: 'search' | 'training' }[] = [
  { name: 'Googlebot', product: 'Google Search and its AI answers', kind: 'search' },
  { name: 'Bingbot', product: 'Bing and Microsoft Copilot', kind: 'search' },
  { name: 'OAI-SearchBot', product: 'ChatGPT search', kind: 'search' },
  { name: 'Claude-SearchBot', product: 'Claude search', kind: 'search' },
  { name: 'PerplexityBot', product: 'Perplexity', kind: 'search' },
  { name: 'Applebot', product: 'Siri and Spotlight', kind: 'search' },
  { name: 'DuckDuckBot', product: 'DuckDuckGo', kind: 'search' },
  { name: 'GPTBot', product: 'OpenAI model training', kind: 'training' },
  { name: 'ClaudeBot', product: 'Anthropic model training', kind: 'training' },
  { name: 'Google-Extended', product: 'Google AI training', kind: 'training' },
]
