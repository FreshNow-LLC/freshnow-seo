# Contributing

```bash
npm install
npm run dev        # http://localhost:5273, reloads as you edit
npm test
npm run typecheck
```

- `core/` fetches pages and judges them. The rules are in `core/rules.ts`.
- `server/` serves the page and streams progress. `src/` is the interface (React, vanilla-extract, Radix).
- `skills/` holds the assistant skill.

## Adding a check

A check earns its place when it can be tested from outside, affects whether people find the site, and has a fix the owner
can act on. Write the title, reason and fix for a business owner with no technical background. Add a test that fails
without the check, and make sure the healthy site in `test/check.test.ts` still has no findings.

We won't add scores, traffic estimates, anything that needs a paid service, or tricks that try to fool search engines.
