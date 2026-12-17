# TinyFish for Twenty

**Select a few companies in Twenty, click one button, and TinyFish researches each of them on the live web. Their records come back with what the company does, its pricing, how many roles it's hiring for, its latest news and the sources.**

A Twenty app built on [TinyFish](https://www.tinyfish.ai): Search, Fetch and the TinyFish web agent, running inside [Twenty](https://twenty.com), the open-source CRM.

> Demo video: https://drive.google.com/file/d/13jPH6SkgmITDLiYtSN9PfHjlSivo8BnQ/view?usp=sharing · Uncut screen recording: https://drive.google.com/file/d/1aZiC5lKK7OUSc0jc3-j5WQfDg4ntPx-r/view?usp=sharing

## What it does

1. In any Companies view, select up to 25 companies (or open one) and press **TinyFish** (pinned) or run **Research with TinyFish** from Cmd+K.
2. Every selected row flips to **Researching**, and each company gets its own background job on the live web:
   - **TinyFish Search** finds the company's website if the record has none, and pulls recent news.
   - **TinyFish Fetch** reads the homepage and picks up the company's LinkedIn page (and X profile, saved with the sources).
   - **The TinyFish web agent** opens the company's site in a real browser, clicks through to the pricing page and the careers page (including external boards like Ashby, Greenhouse or Lever), and returns the plans, starting prices and open-role count as structured JSON. While it works, the row shows a **Watch live** link to the agent's browser and what it's doing right now.
3. Each record is written back as soon as its research finishes:

| Field | Filled by |
| --- | --- |
| TinyFish (status): Researching, Done, Partial, Failed | the app |
| Watch live | link to the web agent's live browser while it runs (cleared when it finishes) |
| Now doing | the agent's current step, e.g. "Clicking Pricing in the nav" (cleared when it finishes) |
| What they do | web agent (falls back to the homepage description from Fetch) |
| Pricing | web agent, from the live pricing page |
| Open roles | web agent, from the live careers page |
| Latest news | Search (news, last ~4 months) |
| TinyFish sources | every page used, so a rep can check the work |
| Researched at | the app |
| TinyFish notes | what couldn't be read on the last run, and why. Empty when every step worked |
| Domain, LinkedIn | filled only when empty. The app never overwrites what a rep typed in |

The app also ships a **TinyFish research** view in the sidebar with these columns up front, a **Research with TinyFish** workflow action, and a `tinyfish_research_company` tool, so Twenty's AI chat can research a company when asked.

## Why Twenty

**An agent that clicks, as a one-click app.** Most CRM research tools read what a search engine has already indexed. This one sends a real browser to the company's site, opens the pricing tab and the careers board, and writes what it finds back into the record, while you watch it work.

- **The job is real, and it lives on pages search can't fully read.** Before a call, a sales rep opens five tabs to answer the same three questions: what do they sell, what do they charge, are they growing. The answers sit on pricing and careers pages that change all the time, often behind tabs, toggles and external job boards. Twenty's marketplace already has People Data Labs for firmographics and Exa for web search; this app covers the part that needs a browser.
- **It's built to install with one click.** Twenty (YC S23, San Francisco and Paris) is the most-starred open-source CRM, and its [Apps framework](https://docs.twenty.com/developers/extend/apps/getting-started/quick-start) feeds a small, reviewed marketplace of 12 apps. This repo is a standard Twenty app (fields, a view, a pinned command, a workflow action and an AI tool), so once it's reviewed, any Twenty workspace can install it in one click. There is no TinyFish app in that marketplace today.
- **You can see TinyFish work.** Each row shows a **Watch live** link to the agent's browser and a **Now doing** line with its current step. The research is visible and checkable, and every page used is saved in the sources.
- **It uses each TinyFish product where it fits.** The free endpoints, Search and Fetch, do the reading. The paid web agent only does the clicking, so a run costs little.

## How it works

```
Twenty UI (headless front component)
  └─ POST /s/tinyfish/research-companies    (returns in about a second)
       ├─ mark the selected rows "Researching"  (one bulk update)
       └─ enqueue one background job per company (spaced 5 s apart)

research-company-job                        (one per company, up to 300 s)
  ├─ Search: find the website if it's missing
  ├─ in parallel:
  │    ├─ Fetch: homepage → description, LinkedIn, X
  │    ├─ Search (news): latest headlines
  │    └─ Web agent (streamed): pricing page + careers page → JSON (output_schema)
  │         └─ while it runs: "Watch live" link + "Now doing" step on the row
  └─ write the results back to the record
```

- `src/logic-functions/lib/tinyfish-client.ts`: a small, dependency-free client for the three TinyFish endpoints. Every call has its own timeout and sends the `X-TF-Client-Name: twenty` attribution header.
- `src/logic-functions/lib/research-company.ts`: research for one company. The web agent's goal and `output_schema` are defined here.
- `src/logic-functions/lib/research-companies-core.ts`: starting a run (validate, mark rows, queue jobs) and researching one company inside a job.
- `src/logic-functions/research-company-job.logic-function.ts`: the background job. Running each company as its own job means a slow site never holds up the button or the other companies.
- `src/front-components/research-companies.tsx`: the one-click command and its snackbars.

### TinyFish calls per company

| Call | Endpoint | Cost |
| --- | --- | --- |
| Find website (only if the Domain field is empty) | `GET api.search.tinyfish.ai` | free within daily allowance |
| Recent news (searched with the name plus what the homepage says the company does) | `GET api.search.tinyfish.ai?domain_type=news` | free within daily allowance |
| Read homepage | `POST api.fetch.tinyfish.ai` | free within daily allowance |
| Pricing and careers (streamed, with a live browser view) | `POST agent.tinyfish.ai/v1/automation/run-sse` | billed to your TinyFish wallet |

### When things go wrong

Each step fails on its own, and the record says so instead of failing silently:

- **The web agent is blocked or times out:** Fetch and Search results are still saved, the summary falls back to the homepage description, and the status shows **Partial**. The **TinyFish notes** field says why, for example "agent: Site blocked the agent".
- **There is no website on the record and Search can't find one:** the agent and Fetch are skipped, the status shows **Failed** and TinyFish notes gives the reason.
- **One record fails to save:** that company is marked **Failed** and the other jobs carry on.
- **The jobs can't be queued:** the rows are set back to **Failed** instead of staying on Researching.
- **More than 25 companies are selected:** the run is refused up front, so one click can't drain a TinyFish wallet by accident.
- **The TinyFish API key is missing:** the button's snackbar says where to add it. A key TinyFish rejects shows up in TinyFish notes ("Invalid API key").

The app's role can only read and update Companies, and `allowedOutboundHosts` restricts its functions to TinyFish's three API hosts (plus Twenty itself).

## Run it

You need a Twenty workspace and a TinyFish API key ([agent.tinyfish.ai/api-keys](https://agent.tinyfish.ai/api-keys)).

Twenty's app CLI runs on macOS or Linux. On Windows, use WSL 2 (Ubuntu). You need Node.js 24.5+ or 26.5+, with Yarn 4 through Corepack.

```bash
npm install -g twenty
git clone <this repo> && cd twenty-tinyfish
corepack enable && yarn install
```

Connect a workspace. Either use a Twenty Cloud workspace (the 30-day trial works):

```bash
twenty auth login --url https://<your-workspace>.twenty.com --name dev --use
```

or run Twenty locally with Docker:

```bash
twenty local start
twenty auth login --url http://localhost:2020 --name dev --use
```

Install the app:

```bash
twenty app apply --create
```

Then in Twenty, open **Settings → Applications → TinyFish** and set the `TINYFISH_API_KEY` variable. Open **TinyFish research** in the sidebar, add or select a few companies, and press **TinyFish**.

For live reloading while you change the code, run `twenty app dev`.

## Tests

```bash
yarn lint
yarn typecheck
yarn test:unit   # 44 unit tests: TinyFish client and agent stream, research pipeline, live updates, job queueing, record writes
```

The unit tests mock TinyFish and the Twenty API, so they run offline. `yarn test` runs Twenty's integration tests against a disposable workspace (see SETUP.md).

## Plan for getting Twenty to repost it

1. Submit the app for Twenty's marketplace review, so it can be listed next to their Exa and People Data Labs apps. A listing gives Twenty its own reason to announce it.
2. Send Twenty's team the video and repo by DM the day so they can quote it.
3. Post the demo from TinyFish's X account, tagging Twenty and its founders, with the repo link in the first reply.

## License

MIT
