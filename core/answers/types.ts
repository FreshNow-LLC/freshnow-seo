export type KeyId = 'openai' | 'perplexity' | 'gemini' | 'anthropic' | 'serpapi' | 'github' | 'wordpress'
export type EngineId = 'chatgpt' | 'perplexity' | 'gemini' | 'claude' | 'ai-overview' | 'ai-mode' | 'copilot' | 'google' | 'bing' | 'duckduckgo' | 'yahoo' | 'yandex'

export interface Engine { id: EngineId; name: string; kind: 'ai' | 'search'; key: KeyId; /** Where a person can ask the same thing by hand. */ ask: string }

export interface Rival { name: string; domain?: string }

export interface GitHubTarget { kind: 'github'; repo: string; branch: string; folder: string; mode: 'pull' | 'commit' }
export interface WordPressTarget { kind: 'wordpress'; url: string; user: string; status: 'publish' | 'draft' }

export interface Project {
  /** The site's host without www. Also the name of its folder on disk. */
  domain: string
  brand: string
  /** Other ways people write the name. */
  aliases: string[]
  rivals: Rival[]
  /** Names found in answers that aren't rivals, so they stop being suggested. */
  ignored: string[]
  prompts: string[]
  engines: EngineId[]
  /** Two letters, like us. */
  country: string
  /** Where customers are, for local questions. Blank for a business that sells anywhere. */
  city?: string
  region?: string
  publish: GitHubTarget | WordPressTarget | null
}

export interface Source { url: string; title: string; /** False when the engine read it but didn't point to it. */ cited: boolean }
export interface Hit { position: number; url: string; title: string }

export interface Answer {
  prompt: string
  engine: EngineId
  at: string
  /** none: the engine showed no AI answer for this question. */
  status: 'ok' | 'none' | 'error'
  text: string
  sources: Source[]
  hits: Hit[]
  problem?: string
  /** Questions Google shows under "People also ask". */
  asks?: string[]
  /** Typed in by the person, not collected by the tool. */
  pasted?: boolean
}

export interface Run { id: string; at: string; domain: string; answers: Answer[]; /** Where it asked from. Scans from different places can't be compared. */ place?: string; /** Stopped before the end, so it stays out of the trend. */ partial?: boolean }

export interface Draft {
  id: string
  prompt: string
  title: string
  description: string
  slug: string
  body: string
  at: string
  /** Numbers and names the draft was checked against. */
  known: string
  published?: { url: string; at: string; how: string }
}

export type ScanProgress =
  | { type: 'answer'; answer: Answer; done: number; total: number }
  | { type: 'done'; run: Run }
  | { type: 'error'; message: string; hint: string }

/** One point on the trend, small enough to send for every scan. */
export interface Past { at: string; answers: number; named: number; cited: number; brands: { name: string; you: boolean; share: number }[] }
export interface ProjectState { project: Project; run: Run | null; past: Past[]; drafts: Draft[] }
export interface ToolState { domains: string[]; keys: Partial<Record<KeyId, boolean>>; canWrite: boolean; folder: string }
