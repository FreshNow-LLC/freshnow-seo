import { writeFile } from 'node:fs/promises'
import { parseArgs } from 'node:util'
import { crawl } from './core/crawl.ts'
import { toMarkdown } from './core/markdown.ts'
import { makeReport } from './core/rules.ts'
import { CheckError } from './core/types.ts'

const usage = `Usage: npm run check -- example.com [--pages 50] [--json report.json] [--md report.md]

Prints the findings as Markdown, or writes them to the files you name.`

const { values, positionals } = parseArgs({ allowPositionals: true, options: { pages: { type: 'string' }, json: { type: 'string' }, md: { type: 'string' }, help: { type: 'boolean' } } })
if (values.help || positionals.length !== 1) { console.error(usage); process.exit(values.help ? 0 : 2) }
try {
  const report = makeReport(await crawl(positionals[0], {
    maxPages: Math.max(1, Number(values.pages) || 50), allowPrivate: process.env.ALLOW_PRIVATE === '1',
    onProgress: (p) => { if (p.type === 'step') console.error(p.message) },
  }))
  if (values.json) await writeFile(values.json, JSON.stringify(report, null, 2))
  if (values.md) await writeFile(values.md, toMarkdown(report))
  if (!values.json && !values.md) console.log(toMarkdown(report))
  console.error(`${report.pages.length} pages, ${report.findings.length} findings`)
} catch (err) {
  if (!(err instanceof CheckError)) throw err
  console.error(`${err.message}. ${err.hint}`)
  process.exitCode = 1
}
