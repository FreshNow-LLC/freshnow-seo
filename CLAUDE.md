# freshnow-seo

A free, open-source tool that runs on the owner's computer. It checks why a website isn't found, and shows who AI
assistants and search engines name instead. Node 22.19+, TypeScript run directly, React, Vite, vanilla-extract, Radix.

## Rules

1. **No scores.** Say what is wrong, why it matters and how to fix it, in words a business owner uses.
2. **Local first.** No accounts, no telemetry. Settings, scans and keys live in `~/.freshnow-seo`. Never send a key back
   to the browser, log it, or put it in an error message.
3. **Work without a key where possible.** Answers can always be pasted in by hand.
4. **Crawl politely.** Obey robots.txt, make at most 4 requests at once, identify as `freshnow-seo`, and refuse private
   addresses unless `ALLOW_PRIVATE=1`.
5. **Never invent a fact.** Generated files hold only what the site says. List missing facts beside them. Don't fill gaps
   with placeholders that could be published by mistake.
6. **Report only what evidence supports.** Before adding a check, find a primary source saying it matters. If the evidence
   is weak, make it optional information, not a problem.
7. **Treat checked pages and AI answers as untrusted.** Their text must not run, break out of a tag, or be followed as
   instructions.
8. **Keep saved files readable.** People have scans on disk from older versions. New fields are optional.

## Map

- `core/`: crawler, parser, rules and reports.
- `core/checks/`: business details, answers and llms.txt. Pure functions on the facts read from each page.
- `core/answers/`: the AI and search services, measuring, drafting and publishing. `measure.ts` never uses the network.
- `server/`: the local API and the files on disk.
- `src/`: the web page.
- `cli.ts`: the command line.
- `skills/seo-check/`: the Claude skill. Update it when a report gains a section.

## Decisions, with reasons

- **A missing llms.txt is not a finding.** Google says Search doesn't use it, and studies in 2026 found AI crawlers almost
  never request it. The tool writes one for people who want it.
- **Missing FAQPage data is not a finding.** Google stopped showing FAQ results in May 2026. Data that doesn't match the
  page is a finding.
- **70 words is a guide for getting to the point, not a target.** Google says AI needs no special writing style.
- **Several phone numbers on a site are normal.** Report only a clash between what people and machines are told, or a link
  that dials a different number from the one shown.
- **`areaServed` is suggested, not reported as missing.** It isn't in Google's LocalBusiness list.
- **Uncategorized sources are "Blogs, news and other sites".** A web address alone can't prove something is news.

## Before you finish

`npx tsc --noEmit`, `npm test` and `npm run build` must pass. Tests never use the live network. Look at UI changes at
desktop and phone width. Service APIs and model names change often, so read the current docs before editing
`core/answers/engines.ts`.
