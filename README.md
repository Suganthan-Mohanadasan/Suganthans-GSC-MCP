# Google Search Console MCP Server

[![npm version](https://img.shields.io/npm/v/suganthan-gsc-mcp?style=flat-square&labelColor=24292f&logo=npm&logoColor=white&label=npm&color=305686)](https://www.npmjs.com/package/suganthan-gsc-mcp)
[![npm downloads](https://img.shields.io/npm/d18m/suganthan-gsc-mcp?style=flat-square&labelColor=24292f&label=downloads&color=305686)](https://www.npmjs.com/package/suganthan-gsc-mcp)
[![GitHub stars](https://img.shields.io/github/stars/Suganthan-Mohanadasan/Suganthans-GSC-MCP?style=flat-square&labelColor=24292f&logo=github&color=305686)](https://github.com/Suganthan-Mohanadasan/Suganthans-GSC-MCP)
[![Licence](https://img.shields.io/github/license/Suganthan-Mohanadasan/Suganthans-GSC-MCP?style=flat-square&labelColor=24292f&label=licence&color=305686)](LICENSE)
[![Node version](https://img.shields.io/node/v/suganthan-gsc-mcp?style=flat-square&labelColor=24292f&logo=nodedotjs&logoColor=white&color=305686)](https://nodejs.org/)

[![MCP server](https://img.shields.io/badge/MCP-server-305686?style=flat-square&labelColor=24292f&logo=modelcontextprotocol&logoColor=white)](https://modelcontextprotocol.io/)
[![Works with Claude Desktop and Claude Code](https://img.shields.io/badge/Claude-Desktop%20%2B%20Code-305686?style=flat-square&labelColor=24292f&logo=claude&logoColor=white)](#quick-start)
[![Google Search Console API](https://img.shields.io/badge/Google%20Search%20Console-API-305686?style=flat-square&labelColor=24292f&logo=googlesearchconsole&logoColor=white)](https://developers.google.com/webmaster-tools)
[![36 tools](https://img.shields.io/badge/tools-36-305686?style=flat-square&labelColor=24292f)](#all-36-tools)
[![Privacy: local first](https://img.shields.io/badge/privacy-local%20first-305686?style=flat-square&labelColor=24292f&logo=data:image/svg%2Bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjZmZmIiBzdHJva2Utd2lkdGg9IjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI%2BPHJlY3Qgd2lkdGg9IjE4IiBoZWlnaHQ9IjExIiB4PSIzIiB5PSIxMSIgcng9IjIiIHJ5PSIyIi8%2BPHBhdGggZD0iTTcgMTFWN2E1IDUgMCAwIDEgMTAgMHY0Ii8%2BPC9zdmc%2BCg%3D%3D)](#what-makes-this-different-from-other-google-search-console-mcp-servers)

An MCP server for Google Search Console that lets you ask Claude questions about your search data and get real answers. Not raw API rows. Actual analysis.

36 tools. OAuth or service account. Free and open source. Runs on your machine: your data goes straight from this computer to Google, and nothing passes through anyone else's servers.

https://github.com/user-attachments/assets/ef131907-4461-4c6a-8080-770f8162dbf2

Also on [YouTube](https://www.youtube.com/watch?v=U0FGD6SXQt8).

> **Full setup guide with screenshots:** [suganthan.com/blog/google-search-console-mcp-server/](https://suganthan.com/blog/google-search-console-mcp-server/)

> **v2.6.0 update (December 2026):** Google put AI Overviews and AI Mode into the Search Console API on 9 December, clicks included, and this release puts that data to work. `click_loss_breakdown` takes a change in clicks and splits it into four lines that add up exactly, one of which is how much moved with your links being inside AI answers. `genai_pages` shows which pages win or lose when AI answers show them. `genai_overview` gives the share of your clicks that comes through AI answers by month, device and country. `traffic_drops`, `content_decay`, `ctr_opportunities` and the multi site dashboard carry an AI line too. Platform properties work as well, so your YouTube, Instagram, TikTok and X accounts can be queried like any site. Also in this release, from two community pull requests, are branded against non-branded, multimodal search and `site_url` on every tool.

> **v2.5.0 update (August 2026):** new tool `image_page_audit` closes the image SEO loop. The v2.3 suite tells you which pages fail in image search; this one fetches those pages from your own site and tells you why: alt text, filenames, dimension attributes, lazy loading on the LCP image, formats and weights, the ~250x200 indexing minimum, ImageObject/licensable schema, max-image-preview, and the metadata inside the image files (camera EXIF to strip, IPTC to keep, DigitalSourceType on AI images). It only ever fetches the URLs you give it. Launch post with the whole 8-tool workflow on real client data: ["One Page Earned 102,657 Image Impressions and 2 Clicks"](https://suganthan.com/blog/gsc-mcp-image-seo-tools/).

> **v2.4.0 update (August 2026):** new tool `genai_conversation_queries` finds the AI conversations leaking into your query report. People reply to Google's AI with things like "yes, go on", Google logs every follow-up as a new query, and this tool sorts all of it into seven classified buckets with landing pages and a monthly timeline. Full method and findings: ["Yes, Go On": The AI Conversations Leaking Into Your Search Console](https://suganthan.com/blog/ai-mode-queries-search-console/).

## See it in action

**"Audit the images on these pages"**

![Per-image findings from image_page_audit: alt status, filename, loading, weight and metadata per image, with an ordered fix list per page](screenshots/image-page-audit.jpg)

**"Which of my queries are actually AI conversations?"**

![Reply artefacts like yes and sure classified with impressions, clicks and landing pages](screenshots/genai-conversation-queries.jpg)

**"How is my site doing?"**

![Site snapshot with period comparison](screenshots/snapshot.jpg)

**"What are my quick win keywords?"**

![Quick wins analysis showing positions 4-15 with opportunity scores](screenshots/quick%20wins2.jpg)

**"Which pages are cannibalising each other?"**

![Cannibalisation detection across the site](screenshots/canni.jpg)

**"What content is slowly dying?"**

![Content decay detection over three consecutive periods](screenshots/dying.jpg)

**"Which pages lost traffic and why?"**

![Traffic drop diagnosis: ranking loss vs CTR collapse vs demand decline](screenshots/lost.jpg)

**"How does my CTR compare to benchmarks?"**

![CTR vs industry benchmarks by position](screenshots/CTR.jpg)

**"How is my blog cluster performing?"**

![Topic cluster performance for a URL path pattern](screenshots/topics.jpg)

## What you can ask

```
"How much of my Google traffic comes through AI answers?"
"My clicks fell last month. How much of that moved with AI answers?"
"Which pages win or lose when they show up in AI answers?"
"What changed in AI answers this week?"
"What are my quick win keywords?"
"Which pages lost traffic this month and why?"
"What content is decaying?"
"Which pages are cannibalising each other?"
"Check for any SEO alerts in the last 7 days"
"Give me content recommendations"
"How does my CTR compare to benchmarks?"
"How is my /blog/ cluster performing?"
"Show me US mobile traffic for the last 90 days"
"Is /blog/my-post/ indexed? If not, why?"
"Generate a full performance report and save it"
"Show me a dashboard across all my sites"
"List my properties, including my YouTube and X accounts"
"Split my traffic into branded and non-branded"
"Submit this URL for indexing: https://mysite.com/new-post/"
"Batch submit all my new blog posts for indexing"
"List my sitemaps and their status"
"Verify that claim about my homepage clicks"
```

## Quick start

### One command setup (new in v2.3)

```bash
npx -y suganthan-gsc-mcp setup
```

The wizard signs you in with Google, verifies the connection with a live API call, lets you pick your property from a list, and writes the config for Claude Desktop and Claude Code. No config files to edit.

Read only by default: the standard consent screen asks for a single view permission. Choose full access during setup if you want the sitemap and URL submission tools.

For now you still need your own Google OAuth client JSON one time (steps 1 to 3 under Manual OAuth below); the wizard takes it from there. Built in Google sign in, with no Google Cloud steps at all, ships the moment Google finishes verifying the shared client.

Useful flags: `--client desktop|code|both|print`, `--scopes readonly|full`, `--site <property>`, `--secrets <path>`, `--reauth`, `--force`, `--dry-run`, `--help`.

### One click desktop install

Prefer no terminal at all? Download the `.mcpb` bundle from the [releases page](https://github.com/Suganthan-Mohanadasan/Suganthans-GSC-MCP/releases) and double click it. Claude Desktop installs the server with a small settings screen.

### Updating

If your config runs the server through `npx`, restart Claude and it picks up the latest version. If you installed the `.mcpb` bundle, install the new one from the [releases page](https://github.com/Suganthan-Mohanadasan/Suganthans-GSC-MCP/releases) the same way. On a git checkout, run `git pull`; the built files are in the repo.

### Option A: OAuth (manual)

1. Create a Google Cloud project and enable the **Search Console API**
2. Go to **Credentials > Create Credentials > OAuth client ID**, choose **Desktop app**
3. Download the client secrets JSON
4. Add to your Claude Desktop config (`~/Library/Application Support/Claude/claude_desktop_config.json`):

```json
{
  "mcpServers": {
    "gsc": {
      "command": "npx",
      "args": ["-y", "suganthan-gsc-mcp"],
      "env": {
        "GSC_AUTH_MODE": "oauth",
        "GSC_OAUTH_SECRETS_FILE": "/path/to/client_secrets.json",
        "GSC_SITE_URL": "sc-domain:yoursite.com",
        "GSC_SCOPES": "readonly"
      }
    }
  }
}
```

First use opens a browser for Google sign in. Token is cached after that (locally, at `~/.gsc-mcp/`). Set `GSC_SCOPES` to `full` if you want the submission tools; omit it and you get full access, matching pre 2.3 behaviour. Running from a git checkout instead of npm? Use `"command": "node", "args": ["/path/to/Suganthans-GSC-MCP/dist/index.js"]`.

### Option B: Service Account

1. Create a Google Cloud project and enable the **Search Console API**
2. Go to **IAM & Admin > Service Accounts**, create one, download the JSON key
3. Add the service account email to your GSC property (Settings > Users and permissions > Full access)
4. Add to your Claude Desktop config:

```json
{
  "mcpServers": {
    "gsc": {
      "command": "node",
      "args": ["/path/to/Suganthans-GSC-MCP/dist/index.js"],
      "env": {
        "GSC_KEY_FILE": "/path/to/service-account.json",
        "GSC_SITE_URL": "sc-domain:yoursite.com"
      }
    }
  }
}
```

### Indexing API (optional)

To use `submit_url`, `submit_batch`, and `submit_sitemap`:

1. Enable the **Web Search Indexing API** in your [Google Cloud console](https://console.cloud.google.com/apis/library/indexing.googleapis.com)
2. Your service account (or OAuth credentials) need owner-level access in Search Console

Note: Google officially says the Indexing API is for JobPosting and BroadcastEvent schema types. In practice, it processes requests for all page types.

### Multi-site

For multiple properties, add `GSC_SITE_URLS`:

```json
"env": {
  "GSC_SITE_URL": "sc-domain:primarysite.com",
  "GSC_SITE_URLS": "sc-domain:primarysite.com,sc-domain:secondsite.com"
}
```

You can also point a single call at any property your credentials can see without touching the config: every tool that queries a property takes an optional `site_url` parameter, `quick_wins` and `inspect_url` included. Only `submit_url` and `submit_batch` (the Indexing API is URL-based), `image_page_audit` (fetches pages directly), `multi_site_dashboard` (takes `site_urls`) and `list_properties` (lists them all) go without it. Each result names the property it ran against in `_meta.site_url`. "Which pages get image impressions but no clicks on sc-domain:secondsite.com?" just works.

### Platform properties (v2.6)

Search Console also lists the YouTube, Instagram, TikTok and X accounts you've verified, and since 9 December 2026 the API returns them. Ask Claude to list your properties, then point any search performance tool at one with `site_url`, for example `sc-creator-profile:twitter.com/yourhandle`. Queries, pages, countries, devices and AI answers all work, so you can see which searches your profile or your videos show up for. URL Inspection and sitemaps are for websites only, and those tools say so if you try. An account that's listed but not verified returns no data, and `list_properties` marks it.

## All 36 tools

### Analysis

| Tool | What it answers |
|---|---|
| `site_snapshot` | How is the site doing overall? Clicks, impressions, CTR, position with period comparison |
| `quick_wins` | Keywords at positions 4-15 with high impressions, scored by opportunity, with each query's main page and that page's share of impressions inside AI answers |
| `ctr_opportunities` | Pages with high impressions but CTR below expected for their position, ranked on the impressions outside AI answers, where a title can make a difference |
| `traffic_drops` | What lost traffic, and whether it's a ranking loss, CTR collapse, demand decline, or a shift into AI answers |
| `content_gaps` | Topics with search demand but no real content targeting them |
| `cannibalization_check` | Keywords where multiple pages compete against each other |
| `content_decay` | Pages declining across three consecutive 30-day periods, with the share of impressions inside AI answers in each |
| `topic_cluster_performance` | Aggregated performance for all pages matching a URL path pattern |
| `ctr_vs_benchmark` | Your actual CTR per position vs industry benchmarks |
| `inspect_url` | Is this URL indexed? Last crawl date, canonical, robots/noindex issues |
| `check_alerts` | Position drops, CTR collapses, click losses, disappeared pages. Severity-rated |
| `content_recommendations` | Prioritised actions: pages to update, content to create, pages to consolidate |
| `advanced_search_analytics` | Custom queries with flexible dimensions and filters, including `brandedClassification`, multi-country / multi-device `filter_lists`, `search_type: webMultimodal`, and `scope: generativeAi` for AI answers only |
| `branded_vs_non_branded` | Branded vs non-branded split from Google's own classification: totals, share, change vs the previous period, daily trend, top queries and pages per side |
| `multimodal_search_overview` | Google Lens, Circle to Search and image-upload performance: totals, size relative to web, top pages, countries, devices, daily trend |
| `generate_report` | Full markdown report saved to disk |
| `multi_site_dashboard` | Health check across all properties in one command, with the clicks that came through AI answers. Platform properties are labelled with platform and handle |
| `list_properties` | Every property your credentials can see: websites and platform properties (YouTube, Instagram, TikTok, X), with platform, handle and permission. The way to find a `site_url` (v2.6) |

### Generative AI (v2.4 + v2.6)

Since 9 December 2026 the Search Console API returns clicks, impressions and CTR for links shown inside AI Overviews and AI Mode, back to 18 May 2026. Google reports the two together, with no queries and no position. Those numbers are a subset of your web search numbers, so these tools pull both and subtract, which gives you the side by side view Search Console doesn't show.

| Tool | What it answers |
|---|---|
| `click_loss_breakdown` | My clicks fell. How much of that moved with AI answers? Splits the change in clicks between two periods into four lines that add up exactly: appearing in more or fewer searches, more or fewer of those appearances being inside AI answers, the click rate outside AI answers, and the click rate inside them. For the property and each page, or one page. Defaults to the last 28 days against the 28 before, and takes dates for any two periods (v2.6) |
| `genai_pages` | Which pages win or lose when they show up in AI answers. A verdict per page (earns from AI, loses when AI shows it, shown and never clicked, hardly clicked anywhere, about the same) with what to do about each, and how much of a page's AI visibility must sit on searches whose query Google hides (v2.6) |
| `genai_overview` | How much of your Google traffic comes through AI answers. Clicks and impressions inside AI answers beside everything else, the trend by week or month, devices, countries, markets where AI answers switched on, plus Discover and multimodal search (v2.6) |
| `genai_changes` | What changed in AI answers since the period before: pages that entered, left, doubled or halved, and countries where AI answers switched on or off (v2.6) |
| `genai_conversation_queries` | Which of your queries are actually AI-conversation exhaust: bare replies to the AI ("yes", "go on"), "what about X" pivot follow-ups, conversational questions, AI-visibility tracker probes, and full agent prompts logged as queries. Seven classified buckets with landing pages, plus a monthly timeline showing when reply-artefacts first appeared on your property. Since v2.6 it also sets those landing pages beside Google's AI clicks for the same pages (v2.4) |

Google doesn't give queries for AI answers, so `genai_conversation_queries` is still the only query level evidence there is. It works because Google counts every AI Mode follow-up as a brand-new query and folds AI Mode and AI Overviews into the web search type, so conversation fragments show up in the regular query data with real impressions, positions and clicks.

What `click_loss_breakdown` returns, on my own guide to this server, September against October 2026:

```
750 to 650 clicks. Mostly the share inside AI answers.

You appeared in fewer searches                    -43
More of your appearances were inside AI answers  -122   (19% to 39% of impressions)
Click rate outside AI answers                     +69
Click rate inside AI answers                       -4
Change in clicks                                 -100
```

About 3,600 appearances moved inside AI answers. Outside, in September, they were clicked 4.63% of the time. Inside, in October, 1.23%. That's the 122. The appearances that moved are valued at what they earned where they were and what they earn where they are now, and the two click rate lines cover the appearances that stayed put. A month later the same page lost 372 clicks. The share inside AI answers had barely moved, and the loss was in appearances and the click rate outside AI answers.

One limit decides how to read every number here. Google counts an AI answer only when your link is inside it. An AI answer that shows above your result without linking to you is a normal appearance in this data, and whatever it costs you is counted in the click rate outside AI answers. An AI Mode answer that leaves you out records nothing for you, so that loss shows up as fewer appearances. So these tools measure what moved with your links being inside AI answers, and they can't show that a fall had nothing to do with AI. Each AI tool lists that under what it can't see, and `click_loss_breakdown` repeats it in the verdict whenever a loss that the share inside AI answers doesn't explain is on either of those two lines.

### Image SEO (v2.3 + v2.5)

These tools pass `type=image` to the GSC Search Analytics API, which most third-party tools never expose. They cover the visual-search surface end-to-end.

| Tool | What it answers |
|---|---|
| `image_keyword_overview` | Top image-search queries on the site, sorted by impressions, clicks, or position |
| `image_search_quick_wins` | Image queries at positions 4-15 with high impressions, scored by image-CTR opportunity. The CTR baseline is calibrated for image search, which runs roughly 5-6x lower than web at equivalent positions |
| `compare_web_vs_image` | Same query, side-by-side performance across web and image surfaces, with an impressions ratio that surfaces where image search carries disproportionate volume |
| `image_pages_overview` | Pages on the site ranked by image-search performance. Pairs with `image_keyword_overview` to map queries back to the pages carrying them |
| `image_keyword_trends` | Period-over-period deltas for image-search queries. Impressions delta and position delta (negative position delta means the query improved its average rank) |
| `image_impressions_no_clicks` | Query and page pairs earning meaningful image impressions but near-zero clicks. The textbook thumbnail-not-converting pattern |
| `image_content_decay` | Image-search version of `content_decay`. Pages losing image-search traffic across 3 consecutive 30-day periods, sorted by total click loss |
| `image_page_audit` | Fetches pages from your own site and audits every image on them: alt text, filenames, width/height attributes, lazy loading on the LCP candidate, srcset, format and weight, intrinsic dimensions vs the ~250x200 indexing minimum, ImageObject and licensable schema, max-image-preview, and in-file metadata (camera EXIF, IPTC editorial fields, XMP DigitalSourceType). The bridge from "which pages fail" to "why they fail" (v2.5) |

### Indexing

| Tool | What it does |
|---|---|
| `submit_url` | Submit a URL to Google's Indexing API for crawling |
| `submit_batch` | Batch submit up to 200 URLs (daily quota) |
| `submit_sitemap` | Notify Google of a new or updated sitemap |
| `list_sitemaps` | All submitted sitemaps with status, errors, and indexed counts |

### Safety

| Tool | What it does |
|---|---|
| `verify_claim` | Self-check: re-queries GSC data to verify a numeric claim before presenting it |

## What makes this different from other Google Search Console MCP servers

**Analysis, not just API access.** Most Google Search Console MCP servers wrap the raw API. This one ships with pre-built analysis: opportunity scoring, cannibalisation detection, decay tracking, CTR benchmarking, traffic drop diagnosis. You ask a question, it runs the analysis and tells you what to do.

**Local and private.** No hosted middleman, no account, no plan. The server runs on your machine, tokens are cached on your machine, and your Search Console data travels directly between your machine and Google. The developer operates no servers and receives nothing. Read only scope by default.

**Hallucination guardrails.** Every tool instructs Claude to base analysis only on returned data. Provenance metadata in every response. The `verify_claim` tool lets Claude fact-check its own numbers. Credit to [Krinal Mehta](https://www.linkedin.com/in/krinal/) for pushing this.

**Visual dashboards.** Results render as rich, interactive visualisations in Claude Desktop. Summary cards, colour coded indicators, bar charts, and tabbed sections. Not plain text dumps.

**AI answers split out.** Google reports AI Overviews and AI Mode in a separate report and never puts them beside the rest of your traffic. The AI tools here pull every number both ways and subtract, so you can see what comes through AI answers and what doesn't, per page and per day, and how much of a drop moved with them.

**Fresh data.** Uses `dataState: 'all'` so data matches the GSC dashboard, not 2-3 days stale.

**Proactive, not reactive.** Alerting, content recommendations, and scheduled reports catch problems before you think to look.

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `GSC_AUTH_MODE` | No | `oauth` or `service_account` (default: `service_account`) |
| `GSC_KEY_FILE` | Service account mode | Path to service account JSON key |
| `GSC_OAUTH_SECRETS_FILE` | OAuth mode | Path to OAuth client secrets JSON |
| `GSC_OAUTH_CLIENT_ID` | OAuth mode (alt) | OAuth client ID |
| `GSC_OAUTH_CLIENT_SECRET` | OAuth mode (alt) | OAuth client secret |
| `GSC_SITE_URL` | Yes | Primary GSC property URL |
| `GSC_SITE_URLS` | No | Comma-separated list for multi-site |
| `GSC_SCOPES` | No | `readonly` or `full` (default: `full`). Read only keeps the Google consent to a single view permission; submission tools then explain how to upgrade |

## Full guide

Step-by-step setup with screenshots, use cases, and examples:

**[suganthan.com/blog/google-search-console-mcp-server/](https://suganthan.com/blog/google-search-console-mcp-server/)**

## Changelog

**v2.6.0** Generative AI clicks, platform properties, and three changes from the community. Google added `scope: generativeAi` to the Search Analytics API on 9 December 2026 ([announcement](https://developers.google.com/search/blog/2026/12/search-console-api-ai-platforms)). It returns clicks, impressions and CTR for links inside AI Overviews and AI Mode, from 18 May 2026, with no queries and no position. `genai_overview`, `genai_pages`, `click_loss_breakdown` and `genai_changes` read that scope and subtract it from the overall numbers. `click_loss_breakdown` splits the change in clicks between two periods into appearances, the share of appearances inside AI answers, the click rate outside AI answers and the click rate inside them, and the four lines add up to the change exactly. Google counts an AI answer only when it links to you, so an AI answer that leaves you out is a normal appearance in this data or no appearance at all; each AI tool lists that under what it can't see. `traffic_drops`, `content_decay`, `ctr_opportunities`, `quick_wins`, `multi_site_dashboard` and `genai_conversation_queries` gain an AI line, and each leaves it out when Google has no AI data for the period, so their results are what they were. `generate_report` and `content_recommendations` don't read those lines, so they don't make AI requests. `advanced_search_analytics` takes `scope` and the `hour` dimension. Checked against the live API: the AI numbers never exceeded the overall numbers on any day or page, and they matched the Search Console report to the impression on the property tested. Limits that come from Google: the AI scope works with web, multimodal and Discover only, refuses `query`, `searchAppearance` and `brandedClassification`, and returns no position. The tools also pass on Google's own dated data problems as notes, so they don't read as real movement: too few AI impressions logged on 9 to 11 November 2026, and branded queries relabelled on 5 December 2026. The same Google release put platform properties (YouTube, Instagram, TikTok and X accounts) into the API. A new tool, `list_properties`, lists them with platform and handle beside your websites, and URL Inspection and the sitemaps tools stop with a plain message on a platform property, because Google has neither for them. Every tool that queries a property now takes `site_url`, which is what makes platform properties usable and what [pauljlange](https://github.com/pauljlange) asked for in [#9](https://github.com/Suganthan-Mohanadasan/Suganthans-GSC-MCP/issues/9). That change is [David Wulf](https://github.com/david-wulf)'s, from [#16](https://github.com/Suganthan-Mohanadasan/Suganthans-GSC-MCP/pull/16). Support for the [Search Analytics API additions of 16 November 2026](https://developers.google.com/search/blog/2026/11/search-analytics-api-update) is [Ryan McBride](https://github.com/visualizedigital)'s, from [#20](https://github.com/Suganthan-Mohanadasan/Suganthans-GSC-MCP/pull/20). `branded_vs_non_branded` uses the new `brandedClassification` dimension to split performance into branded and non-branded traffic with Google's own classification, rather than a regex you maintain. `multimodal_search_overview` reads `type=webMultimodal` (Google Lens, Circle to Search on Android, image uploads in Search). `advanced_search_analytics` gains `filter_lists` for multi-country and multi-device filtering in one call (the API's `filterLists`), accepts `brandedClassification` and `searchAppearance` as dimensions and filters, and accepts `search_type: webMultimodal`. Limits that come from Google, verified against the live API: branded data starts on 2026-02-21 and exists only for top-level properties with enough volume (ineligible properties return no rows, reported as `eligible: false`); `brandedClassification` cannot be combined with a query filter; multimodal search cannot be grouped or filtered by query or by `brandedClassification`; filter lists accept only `country` and `device`, and a dimension cannot appear in both a filter and a filter list. Fixed: date windows are now worked out on UTC calendar days, where they could come out a day long or short for an hour a day when a window spanned a clock change. Fixed: in service account mode, one `submit_url` or `submit_batch` call used to break every later Search Console call with a 403 until the server restarted, because the Indexing API client replaced the shared credentials. Each client now has its own. Credit to [elrazez](https://github.com/elrazez) for the report in [#15](https://github.com/Suganthan-Mohanadasan/Suganthans-GSC-MCP/issues/15). This is also the first release with a test suite (`npm test`).

**v2.5.1** Three fixes from the issue queue. The sitemaps tools now call `sc-domain:` properties as-is, which the Sitemaps API supports and always has; the old URL-prefix rewrite manufactured a 403, blamed the API for it, and on some accounts silently returned a stale URL-prefix property's sitemap list instead of the domain property's. The rewrite survives only as a fallback for accounts whose permission genuinely lives on a URL-prefix property. Credit to [pauljlange](https://github.com/pauljlange) for proving the premise wrong with raw API calls. Service-account mode now requests the same scope set as the OAuth flow, so `submit_url` and `submit_batch` work with service accounts and the `GSC_SCOPES=readonly` tier applies there too; the OAuth half of this shipped earlier via [tomschmidty12-sys](https://github.com/tomschmidty12-sys)'s PR, after [stuli1989](https://github.com/stuli1989) reported it and sent the first fix for both modes in [#3](https://github.com/Suganthan-Mohanadasan/Suganthans-GSC-MCP/pull/3). And the Google client libraries are bumped (googleapis 144 to 176, google-auth-library 10, gaxios 7) so token fetches use Node's native fetch; the old node-fetch path failed to decompress Google's gzip token responses on Node 22 and newer, which broke service accounts, most visibly on Windows. Credit to [wilotas](https://github.com/wilotas) for the full diagnosis and the verified fix. Also fixed: the one-click desktop bundle. Every previous `.mcpb` shipped without the googleapis package internals (the packer silently pruned them), so the extension could never start, and "Unable to connect to extension server" was this bug, not your config. The v2.5.1 bundle carries the complete production dependency tree and was runtime-tested against the live API before upload, which is why it is bigger. Credit to [VeloWulf](https://github.com/VeloWulf) for the report.

**v2.5.0** Image page audit. `image_page_audit` fetches up to 5 pages from your own site and audits every image on them against the on-page factors that decide image-search performance: missing, empty, generic, filename-as-alt or duplicate alt text, camera-default and stock-agency-default filenames (shutterstock_524347192.jpg tells Google nothing), missing width/height attributes, lazy loading on the LCP candidate, srcset coverage, file format and weight (flags photos shipped as PNG and anything over 500KB), intrinsic dimensions against Google's ~250x200 indexing minimum, ImageObject and licensable-field schema, primaryImageOfPage, max-image-preview, inline background images, and the metadata inside the image files via exifr: camera EXIF and GPS that should be stripped, IPTC Creator/Copyright/Caption that should survive your CMS, and XMP DigitalSourceType on AI-generated images. Returns per-image findings, page-level checks, and an ordered top_fixes list. Pairs with `image_impressions_no_clicks` and `image_search_quick_wins`: those name the pages, this names the reasons. Fetches only the URLs it is given, so the privacy model is unchanged: your data goes to Google and your own site and nowhere else. New dependencies: node-html-parser, image-size, exifr (all pure JS, no native builds). The 7 image-search analysis tools also gain the optional `site_url` override that `advanced_search_analytics` already had, so any of them can be pointed at any property your credentials can see without editing the config. Launch post with the full workflow on real client data: ["One Page Earned 102,657 Image Impressions and 2 Clicks"](https://suganthan.com/blog/gsc-mcp-image-seo-tools/).

![Per-image findings from image_page_audit](screenshots/image-page-audit.jpg)

**v2.4.0** Generative AI conversation queries. `genai_conversation_queries` finds the AI conversation fragments hiding in your regular query data and sorts them into seven kinds: reply artefacts ("yes", "go on"), pivot follow-ups ("what about resend?"), conversational questions, tracker probes, agent harnesses, pasted strings, and a review pile. Google counts every AI Mode follow-up as a brand new query, so these rows carry real impressions, positions and clicks, and the dedicated Generative AI report has no query view, which makes this the only query-level AI evidence available anywhere. One call classifies sixteen months of your queries, attaches landing pages via query and page grouping, and returns a monthly reply-artefact timeline. Plain Search Analytics API, no BigQuery, no new permissions. Full method and findings: [the launch post](https://suganthan.com/blog/ai-mode-queries-search-console/). Sparked by [Anastasia Kourou surfacing the queries](https://www.linkedin.com/posts/anastasia-kourou-4b393034_hi-john-mueller-i-am-noticing-some-unusual-share-7489988919229353984-FJ0m/) with John Mueller confirming the mechanism, and by [Ross Tavendale asking](https://x.com/rtavs/status/2084710985298780579) how to reverse engineer it.

![Reply artefact queries classified by the new tool](screenshots/genai-conversation-queries.jpg)

**v2.3.0** Image SEO suite and one command setup. 7 new tools that pass `type=image` to the GSC Search Analytics API, plus a `type` parameter on `advanced_search_analytics` covering all 6 GSC search surfaces (web, image, video, news, discover, googleNews). The image-search surface was invisible to most third-party SEO tools because they default to `type=web` and never expose the others; v2.3 makes it queryable end-to-end. Also new: `npx suganthan-gsc-mcp setup`, a wizard that signs you in, verifies the connection with a live call, and writes your Claude Desktop and Claude Code configs; a read only scope tier (`GSC_SCOPES=readonly`, now the setup default) so the standard consent asks for one view permission; and a one click Claude Desktop bundle (`.mcpb`) on the releases page.

**v2.2.2** Published to npm as `suganthan-gsc-mcp`. Config can now use `npx` instead of a local checkout path.

**v2.2.1** Fixed OAuth EADDRINUSE crash when multiple tool calls triggered concurrent authentication flows. The server now reuses the active auth session instead of spawning duplicate listeners. Thanks to [Rushabh Rathod](https://github.com/rushabhhh) for finding and reporting this.

**v2.2.0** Visual dashboard rendering. All analysis tools now produce rich, interactive visualisations in Claude Desktop with summary cards, colour coded indicators, bar charts, and tabbed sections instead of plain text output. No reinstall needed, just restart Claude Desktop.

![Visual dashboard rendering in Claude Desktop](screenshots/visual-dashboard.jpg)

**v2.1.0** Added Indexing API tools: submit\_url, submit\_batch, submit\_sitemap, list\_sitemaps. Request Google to crawl and index pages directly from Claude.

**v2.0.0** Added OAuth authentication, advanced search analytics, check\_alerts, content\_recommendations, generate\_report, multi\_site\_dashboard, verify\_claim. Server grew from 10 to 16 tools.

**v1.1.0** Added hallucination guardrails: explicit prompts in tool descriptions, data provenance metadata in responses, and verify\_claim self-checking tool. Thanks to [Krinal Mehta](https://www.linkedin.com/in/krinal/) for the feedback.

**v1.0.0** Initial release with 10 analysis tools and service account authentication.

## Licence

Apache 2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE) for details. Use it, fork it, build on it. Just keep the attribution.

---

## Built by Suganthan Mohanadasan

I write about organic search, AI, and the tools I build on [suganthan.com](https://suganthan.com/).

### Posts about this server

| Post | What it covers |
|---|---|
| [Google Search Console MCP setup guide](https://suganthan.com/blog/google-search-console-mcp-server/) | Step by step setup with screenshots, for OAuth and service accounts |
| ["Yes, Go On": The AI Conversations Leaking Into Your Search Console](https://suganthan.com/blog/ai-mode-queries-search-console/) | The research behind `genai_conversation_queries` (v2.4) |
| [One Page Earned 102,657 Image Impressions and 2 Clicks](https://suganthan.com/blog/gsc-mcp-image-seo-tools/) | The image SEO tools on real client data (v2.3 and v2.5) |
| [How my MCP calculates average position](https://suganthan.com/notes/gsc-average-position/) | The maths behind every position figure, and how to make Claude prove a number |

### Outgrowing the Search Console API?

The [BigQuery MCP Server](https://github.com/Suganthan-Mohanadasan/Suganthans-BigQuery-MCP-Server) reads your Search Console bulk export instead of the API, so large sites keep the rows the API cuts and you can see how much of your traffic sits behind anonymised queries. It has 33 tools, including ML forecasting, anomaly detection, and GA4 revenue per keyword. [Setup guide](https://suganthan.com/blog/bigquery-mcp-server/).

### Follow along

[![suganthan.com](https://img.shields.io/badge/suganthan.com-305686?style=for-the-badge&logo=data:image/svg%2Bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjZmZmIiBzdHJva2Utd2lkdGg9IjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI%2BPGNpcmNsZSBjeD0iMTIiIGN5PSIxMiIgcj0iMTAiLz48cGF0aCBkPSJNMTIgMmExNC41IDE0LjUgMCAwIDAgMCAyMCAxNC41IDE0LjUgMCAwIDAgMC0yMCIvPjxwYXRoIGQ9Ik0yIDEyaDIwIi8%2BPC9zdmc%2BCg%3D%3D)](https://suganthan.com/)
[![Newsletter](https://img.shields.io/badge/Newsletter-305686?style=for-the-badge&logo=data:image/svg%2Bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgc3Ryb2tlPSIjZmZmIiBzdHJva2Utd2lkdGg9IjIiIHN0cm9rZS1saW5lY2FwPSJyb3VuZCIgc3Ryb2tlLWxpbmVqb2luPSJyb3VuZCI%2BPHJlY3Qgd2lkdGg9IjIwIiBoZWlnaHQ9IjE2IiB4PSIyIiB5PSI0IiByeD0iMiIvPjxwYXRoIGQ9Im0yMiA3LTguOTcgNS43YTEuOTQgMS45NCAwIDAgMS0yLjA2IDBMMiA3Ii8%2BPC9zdmc%2BCg%3D%3D)](https://suganthan.com/newsletter/)
[![Suganthan Mohanadasan on LinkedIn](https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge&logo=data:image/svg%2Bxml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI%2BPHBhdGggZmlsbD0iI2ZmZiIgZD0iTTIwLjQ0NyAyMC40NTJoLTMuNTU0di01LjU2OWMwLTEuMzI4LS4wMjctMy4wMzctMS44NTItMy4wMzctMS44NTMgMC0yLjEzNiAxLjQ0NS0yLjEzNiAyLjkzOXY1LjY2N0g5LjM1MVY5aDMuNDE0djEuNTYxaC4wNDZjLjQ3Ny0uOSAxLjYzNy0xLjg1IDMuMzctMS44NSAzLjYwMSAwIDQuMjY3IDIuMzcgNC4yNjcgNS40NTV2Ni4yODZ6TTUuMzM3IDcuNDMzYTIuMDYyIDIuMDYyIDAgMDEtMi4wNjMtMi4wNjUgMi4wNjQgMi4wNjQgMCAxMTIuMDYzIDIuMDY1em0xLjc4MiAxMy4wMTlIMy41NTVWOWgzLjU2NHYxMS40NTJ6TTIyLjIyNSAwSDEuNzcxQy43OTIgMCAwIC43NzQgMCAxLjcyOXYyMC41NDJDMCAyMy4yMjcuNzkyIDI0IDEuNzcxIDI0aDIwLjQ1MUMyMy4yIDI0IDI0IDIzLjIyNyAyNCAyMi4yNzFWMS43MjlDMjQgLjc3NCAyMy4yIDAgMjIuMjIyIDBoLjAwM3oiLz48L3N2Zz4K)](https://www.linkedin.com/in/suganthan-mohanadasan/)
[![Follow @suganthan on X](https://img.shields.io/badge/X-000000?style=for-the-badge&logo=x&logoColor=white)](https://x.com/suganthan)
[![Suganthan Mohanadasan on GitHub](https://img.shields.io/badge/GitHub-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/Suganthan-Mohanadasan)
[![Follow Suganthan on Google](https://img.shields.io/badge/Google-4285F4?style=for-the-badge&logo=google&logoColor=white)](https://profile.google.com/cp/Cg0vZy8xMXExX2pkY3Fi)

If you find it useful, star it.
