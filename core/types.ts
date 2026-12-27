import type { TextFile } from './checks/llms-txt.ts'
import type { PageFacts } from './checks/page-facts.ts'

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
  /** The page tells search engines not to quote it. */
  nosnippet: boolean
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
  llmsFiles: { main: TextFile | null; full: TextFile | null }
  facts: PageFacts[]
  probes: { missing: Probe | null; otherHost: (Probe & { host: string }) | null; http: Probe | null; slash: (Probe & { path: string }) | null }
  bots: { name: string; product: string; kind: 'search' | 'training'; allowed: boolean }[]
  skippedByRobots: string[]
  hitPageLimit: boolean
}

export interface Report extends Omit<SiteData, 'pages' | 'facts' | 'llmsFiles'> {
  llmsTxt: LlmsTxtAudit
  localEntity: LocalEntityAudit
  answers: AeoContentAudit
  tool: string
  pages: Omit<Page, 'links'>[]
  findings: Finding[]
  /** Where the first serious problem is, or null when the road is clear. */
  stuckAt: Stage | null
  /** True when that problem keeps search engines out, false when it only slows them down. */
  blocked: boolean
}

export interface LlmsTxtAudit {
  exists: boolean
  url: string
  hasFullVersion: boolean
  hasH1: boolean
  hasSummaryBlockquote: boolean
  linkedPagesCount: number
  issues: string[]
  /** A ready-to-save file, made from the site's own titles and descriptions. */
  generatedDraft: string
}

export type LocalField = 'geo' | 'areaServed' | 'openingHoursSpecification' | 'sameAs' | 'telephone' | 'priceRange'
/** One place the site states its name, address or phone. */
export interface NapRecord { source: 'json-ld' | 'html'; pageUrl: string; /** Pages that say the same thing. */ pages?: number; name?: string; address?: string; phone?: string }

export interface LocalEntityAudit {
  isLocalBusinessDetected: boolean
  schemaTypes: string[]
  /** Several addresses, each its own location, so differences are expected. */
  hasBranches: boolean
  napRecords: NapRecord[]
  napConsistent: boolean
  napMismatches: string[]
  wrongPhoneLinks: { page: string; says: string; calls: string }[]
  /** Given to machines, but not visible to people. */
  factsNotShown: string[]
  sameAsLinks: string[]
  /** Profiles the pages link to that aren't in the structured data. */
  linkedProfiles: string[]
  missingLocalFields: LocalField[]
  /** Ready to paste. Holds only facts found on the site. */
  generatedJsonLd: string
}

export interface AeoQuestionBlock {
  pageUrl: string
  path: string
  heading: string
  hasImmediateAnswer: boolean
  answerWordCount: number
  startsWithFluff: boolean
  /** 70 words or fewer, and it starts with the answer. */
  isConciseDirectAnswer: boolean
  hasMatchingFaqSchema: boolean
}

export interface AeoContentAudit {
  questionHeadingsFound: number
  wellAnsweredCount: number
  blocks: AeoQuestionBlock[]
  hasFaqSchema: boolean
  faqNotShown: { path: string; questions: string[] }[]
  pagesWithLowFactDensity: string[]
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
