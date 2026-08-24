# ZEKE Space

A listening station for X (Twitter): you tell it what kind of ask you're
looking for — in plain English or as raw search operators — and it scans for
matching posts and drops them in a review feed. No auto-outreach. You decide
who to message.

## What it costs to run

- **TwitterAPI.io** (the data source): free trial credits cover roughly the
  first 1,000 tweet reads while you set this up and demo it. After that,
  about $0.00015 per tweet *returned* — a monitoring workload with a handful
  of searches checked every few minutes runs to low single-digit dollars a
  month, not a subscription.
- **Claude (optional)**: only used if you add an `ANTHROPIC_API_KEY`, to turn
  natural-language descriptions into better search queries. Skip it and the
  app falls back to a free built-in keyword parser — everything still works.
- **Hosting (Netlify)**: free tier.

So: free to deploy and demo, pennies to run at real volume.

## 1. Get a TwitterAPI.io key

1. Go to [twitterapi.io](https://twitterapi.io), sign up (email only, no
   card required to start).
2. Copy your API key from the dashboard.

## 2. Deploy

1. Push this folder to a new GitHub repo.
2. Go to [app.netlify.com](https://app.netlify.com) → **Add new site** →
   **Import an existing project** → pick your repo. Netlify will detect the
   `netlify.toml` and build it automatically.
3. Before the first deploy finishes, go to **Site configuration →
   Environment variables** and add:
   - `TWITTERAPI_IO_KEY` — required
   - `ANTHROPIC_API_KEY` — optional, only if you want Claude-powered NL
     parsing instead of the free fallback
4. Deploy. You'll get a public URL like `https://your-site.netlify.app` —
   that's your working tool.

## 3. Use it

- **Add a search** from the sidebar: pick "natural language" (e.g. *"people
  looking for someone to build a custom AI workflow"*) or "keyword /
  operators" (e.g. `"need an AI video" OR "AI UGC" -is:retweet`) and hit add.
- Every active search re-checks automatically while the tab is open, on the
  interval you pick (2–30 min), or hit **check now** for an immediate scan.
- Matching posts land in the feed on the right — author, text, engagement
  counts, timestamp, and a direct link. Posts newer than the last hour are
  flagged **NEW**.
- **Pause** (⏸) a search without losing it, or **delete** (✕) it entirely —
  all from the sidebar, no code or redeploys needed.

## 4. Background polling without a browser tab open (optional)

`netlify/functions/scheduled-poll.js` runs on a schedule (every 10 minutes
by default — edit the `config.schedule` cron string in that file) and calls
the same polling logic the "check now" button uses. This is what gets you
checking that happens even when nobody has the dashboard open. It deploys
automatically with the rest of the site — nothing extra to configure beyond
the environment variables above.

## How it's built

- **Next.js** (App Router) — UI + API routes, deployed on Netlify.
- **`lib/twitterapi.js`** — calls TwitterAPI.io's
  `/twitter/tweet/advanced_search` endpoint directly (verified against their
  live docs, not guessed).
- **`lib/nlparse.js`** — natural language → search-operator string, via
  Claude if you've added a key, otherwise a keyword-extraction heuristic.
- **`lib/store.js`** — persistence via Netlify Blobs (survives across
  requests, unlike serverless local disk); falls back to a local JSON file
  under `.local-data/` when running with `next dev` so you can develop
  before ever deploying.
- **`app/api/poll/route.js`** — the actual scan: runs every active search,
  bounds it to posts newer than the last check via the `since_time:`
  operator, dedupes against already-seen post IDs, and appends fresh matches
  to the feed.

If you ever want to swap data providers, the entire integration is isolated
in `lib/twitterapi.js` — nothing else in the app needs to change.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in TWITTERAPI_IO_KEY
npm run dev
```

Open http://localhost:3000. Locally, saved searches and the feed persist to
`.local-data/` on disk instead of Netlify Blobs.

## Limitations (worth knowing, not hiding)

- **Near-real-time, not streaming.** This polls on an interval rather than
  holding a live connection — true push-based streaming from X requires a
  $5,000/mo enterprise tier that doesn't make sense for this use case.
- **Free hosting caveat.** Netlify's free tier is generous but not
  contractually permanent — if you outgrow it, the app is a standard
  Next.js + Netlify Blobs project and moves to a paid tier (or another host)
  without a rewrite.
