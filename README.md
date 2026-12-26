# FreshNow SEO

**Find out why nobody is finding your website.** Free, open source, and it runs on your own computer.

![A green road sign says search engines are being kept out of the site, above a road where cars wait behind a barrier](docs/screenshot.png)

New businesses often pay for an SEO tool before they know what is wrong. This one reads your site the way a search engine
does, shows where visitors get stuck, and gives you the fix in plain words.

## Start it

You need [Node.js](https://nodejs.org) 22.19 or newer.

```bash
git clone https://github.com/FreshNow-LLC/freshnow-seo.git
cd freshnow-seo
npm install
npm start
```

Open <http://localhost:5273> and type your web address.

## What it checks

| Stage | Question | Examples |
|---|---|---|
| Reach | Can search engines get to your pages? | Blocked bots, "noindex", broken links, duplicate addresses, missing sitemap |
| Read | Can they read what is on them? | Pages that are blank without JavaScript, no phone layout, slow server |
| Understand | Can they tell what you do? | Missing, vague or repeated titles, no main heading, broken structured data |
| Choose | Would a person pick you? | Missing descriptions, titles that get cut off, no link preview |

It also shows whether robots.txt lets in the search bots for Google, Bing, ChatGPT, Claude, Perplexity and others.

## What it can't tell you

There is no score, because a made-up number doesn't help you. From outside, no tool can see whether Google has indexed
you, or whether anyone is searching for what you sell. The report says where to look for that, free. And nobody can
promise a ranking.

## Privacy

There is no account and no tracking. Checks go straight from your computer to the site you enter. Your browser remembers
the last result for each site, so it can tell you what has been fixed.

## Command line

```bash
npm run check -- example.com                              # print the report
npm run check -- example.com --md report.md --json report.json
npm run check -- example.com --pages 200                  # default is 50
```

Checking a site on your own computer or network? Start with `ALLOW_PRIVATE=1`. Port taken? Use `PORT=5274 npm start`.

## Use it with an AI assistant

[`skills/seo-check`](skills/seo-check/SKILL.md) is a skill for Claude and other assistants that read skill files. It runs
the checker, explains the result, and helps with keywords, content and listings. In Claude Code, from this folder:

```bash
mkdir -p ~/.claude/skills && cp -r skills/seo-check ~/.claude/skills/
```

## Being a good guest

The checker obeys robots.txt, opens at most four pages at a time, and names itself `freshnow-seo`. It is built to run on
your own computer and only answers there. Don't put it on a public server as it is.

## Contributing

Bug reports and new checks are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). The Overpass font is under the SIL Open Font License. FreshNow and its logo are trademarks of their
owner, and the license doesn't cover them.
