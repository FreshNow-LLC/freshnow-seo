# FreshNow SEO

**Find out why nobody is finding your website, and who AI recommends instead.** Free, open source, and it runs on your
own computer.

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

Already have it? Run `git pull`, then `npm install` and `npm start`.

## What it checks

| Stage | Question | Examples |
|---|---|---|
| Reach | Can search engines get to your pages? | Blocked bots, "noindex", broken links, duplicate addresses, missing sitemap |
| Read | Can they read what is on them? | Pages that are blank without JavaScript, no phone layout, slow server |
| Understand | Can they tell what you do? | Missing, vague or repeated titles, no main heading, broken structured data |
| Choose | Would a person pick you? | Missing descriptions, titles that get cut off, no link preview |

It also shows whether robots.txt lets in the search bots for Google, Bing, ChatGPT, Claude, Perplexity and others.

## Your details and your answers

Two more tabs in every site check:

- **Your details** compares the name, address and phone your site gives to visitors and to search engines, and points out
  where they disagree. It also catches a phone link that dials the wrong number. You get structured data ready to paste,
  made only from facts already on your site.
- **Your answers** lists the questions in your headings and whether each one gets a straight answer.

It can also write an `llms.txt` file. That one is optional: Google says it doesn't use it, and most AI crawlers never ask
for it, so a missing file is never reported as a problem.

From the command line, `--schema business.html` and `--llms llms.txt` save the ready-made files.

## AI answers and search

![Cars on a road show how often AI names each shop, above a grid of questions and the AI that answered them](docs/answers.png)

Open **AI answers and search** and pick **See an example** to look around first. The example is made up. For your own site:

1. **Set up.** Add your name, your rivals and the questions customers ask before they know you.
2. **Scan.** It asks each AI and search engine, and saves every answer.
3. **Look.** Each view answers one question:

| View | Shows |
|---|---|
| Who AI names | Your share of answers next to each rival's |
| Your questions | Which AI names you, which names a rival, and which questions are open |
| By AI | How each AI treats you and your rivals |
| Search engines | Your place in the first ten results |
| Sources | The sites AI links to, and the ones worth getting into |
| Over time | Whether it is getting better, scan by scan |

4. **Write and publish.** Pick a question that leaves you out. The tool reads your site and the pages AI used, and drafts an
   answer. Anything it can't find on your site is marked, and the Publish button stays off until you fix it. Then one button
   opens a GitHub pull request, adds a Markdown file to your branch, or posts to WordPress.

### What it connects to

You bring your own keys, and only the ones you want. There is nothing to buy from us.

| Key | Covers |
|---|---|
| [SerpApi](https://serpapi.com) | Google AI Overviews, Google AI Mode, Copilot, Google, Bing, DuckDuckGo, Yahoo, Yandex. Free monthly allowance |
| [Google Gemini](https://aistudio.google.com/apikey) | Gemini, and writing |
| [OpenAI](https://platform.openai.com/api-keys) | ChatGPT, and writing |
| [Perplexity](https://www.perplexity.ai/account/api) | Perplexity |
| [Anthropic](https://platform.claude.com/settings/keys) | Claude, and writing |

No keys? Pick a square, ask the AI in your browser, and paste the answer in. Everything but the search engines and writing
works that way. Set up shows how many requests a scan sends. Set a spending limit with each service.

Services retire models often. To use another, set `OPENAI_MODEL`, `GEMINI_MODEL`, `PERPLEXITY_MODEL` or `ANTHROPIC_MODEL`
before `npm start`. Keys can also come from `OPENAI_API_KEY`, `GEMINI_API_KEY`, `PERPLEXITY_API_KEY`, `ANTHROPIC_API_KEY` and
`SERPAPI_KEY`.

### How to read it

- ChatGPT, Claude, Gemini and Perplexity are asked through their official services with web search on. The apps can answer
  differently.
- The same question can get a different answer tomorrow. Trust the direction over several scans.
- **Named, linked, or both** splits your answers four ways. Named but not linked means AI knows you from other sites. Linked
  but not named means it uses your page without recommending you.
- Local business? Add your town in Set up, and it asks as someone there would. Gemini and Copilot have no setting for that,
  so the town is added to the question. DuckDuckGo, Yahoo and Yandex can't use one.
- **Questions people also ask** come from Google's results. Add the useful ones to your next scan.
- Questions that contain your name are left out of your share, because the answer nearly always repeats it.

## What it can't tell you

There is no score, because a made-up number doesn't help you. From outside, no tool can see whether Google has indexed
you, or whether anyone is searching for what you sell. The report says where to look for that, free. And nobody can
promise a ranking.

## Privacy

There is no account and no tracking. Checks go straight from your computer to the site you enter. Your browser remembers
the last result for each site, so it can tell you what has been fixed.

AI answers, drafts and keys are kept in `.freshnow-seo` in your home folder. Your keys are in a file only you can read, and
your browser never gets them back. Your questions go to the services you connect. When you write a draft, text from your
site and the pages AI used goes to the AI that writes it.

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

## Thanks

The measures here follow the ones used by open-source trackers that came first, mainly
[limelit open](https://github.com/limelit-co/open) (Apache-2.0) and
[geo-aeo-tracker](https://github.com/danishashko/geo-aeo-tracker) (MIT). Look at them if you want a hosted dashboard or daily
tracking at scale. No code was copied. Drafts are turned into web pages with [marked](https://github.com/markedjs/marked) (MIT).

## License

[MIT](LICENSE). The Overpass font is under the SIL Open Font License. FreshNow and its logo are trademarks of their
owner, and the license doesn't cover them.
