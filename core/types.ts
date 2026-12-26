export type Stage = 'reach' | 'read' | 'understand' | 'choose'
export type Severity = 'critical' | 'high' | 'medium' | 'low' | 'info'

export interface Finding {
  id: string
  stage: Stage
  severity: Severity
  /** What is wrong, in words a business owner uses. */
  title: string
  why: string
  fix: string
  /** Paths affected; empty means the whole site. */
  pages: string[]
}

export interface Page {
  url: string
  path: string
  status: number
  redirectTo: string | null
  ms: number
  bytes: number
  title: string
  description: string
  canonical: string | null
  noindex: boolean
  h1: string[]
  words: number
  lang: string
  viewport: boolean
  ogImage: boolean
  imagesMissingAlt: number
  images: number
  schemaTypes: string[]
  badSchema: number
  scripts: number
  links: string[]
  inSitemap: boolean
  /** Clicks from the home page; null when no link to it was found. */
  depth: number | null
}

export interface Probe { status: number; location: string | null; title: string; canonical: string | null }

export interface SiteData {
  requested: string
  origin: string
  startedAt: string
  pages: Page[]
  robots: { status: number; text: string | null; isHtml: boolean }
  sitemap: { url: string; found: boolean; isHtml: boolean; urls: string[]; hasLastmod: boolean }
  llms: boolean
  probes: { missing: Probe | null; otherHost: (Probe & { host: string }) | null; http: Probe | null; slash: (Probe & { path: string }) | null }
  bots: { name: string; product: string; kind: 'search' | 'training'; allowed: boolean }[]
  skippedByRobots: string[]
  hitPageLimit: boolean
}

export interface Report extends Omit<SiteData, 'pages'> {
  tool: string
  pages: Omit<Page, 'links'>[]
  findings: Finding[]
  /** Where the first serious problem is, or null when the road is clear. */
  stuckAt: Stage | null
  /** True when that problem keeps search engines out, false when it only slows them down. */
  blocked: boolean
}

export type Progress =
  | { type: 'step'; message: string }
  | { type: 'page'; path: string; done: number; queued: number }
  | { type: 'report'; report: Report }
  | { type: 'error'; message: string; hint: string }

export class CheckError extends Error {
  hint: string
  constructor(message: string, hint: string) { super(message); this.hint = hint }
}
