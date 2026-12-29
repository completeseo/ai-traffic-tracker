# AI traffic tracker

See which visits to your site come from ChatGPT, Perplexity, Claude, Gemini, and other AI assistants. It's one small
script with no dependencies. It sends an event to GA4 and, if you want, to your own endpoint.

It's the traffic tracking from Visibility Kit, cleaned up so anyone can run it.

## Install

1. Copy `ai-traffic-tracker.js` to your site.
2. Add it after your Google tag:

```html
<script src="/js/ai-traffic-tracker.js" defer></script>
```

To test it, open your site with `?utm_source=chatgpt.com` on the end of the address and type `aiTraffic` in the
browser console. The current source should say ChatGPT.

## What it matches

| Source | Domains |
|---|---|
| ChatGPT | chatgpt.com, openai.com |
| Perplexity | perplexity.ai |
| Claude | claude.ai |
| Gemini | gemini.google.com, bard.google.com |
| Copilot | copilot.microsoft.com |
| You.com | you.com |
| Meta AI | meta.ai |
| DeepSeek | deepseek.com |
| Grok | grok.com, grok.x.ai |
| Phind | phind.com |
| Brave Search (off by default) | search.brave.com |
| Kagi (off by default) | kagi.com |

It checks the referrer first, then `utm_source`. The second check matters because ChatGPT often sends no referrer but
adds `utm_source=chatgpt.com` to its links.

Brave Search and Kagi are search engines with AI answers. The referrer can't tell you which one a visitor clicked, so
counting them inflates your AI numbers. To count them anyway, add `data-search-engines="true"` to the script tag.

## See it in GA4

The script sends an `ai_referral` event with four parameters: `ai_source`, `ai_landing_page`, `ai_first_touch`, and
`ai_last_touch`. To use them in reports, add each one under **Admin > Custom definitions** as an event-scoped
dimension.

If you use Google Tag Manager, the script pushes the same event to `dataLayer`. Add a custom event trigger for
`ai_referral` and a GA4 event tag that passes the four values.

### Without any code

GA4 has its own AI Assistant channel, but you can't see or edit which sources it covers. To control the list, add a
custom channel group under **Admin > Channel groups**. Create a channel named "AI assistants", set
**Source** to **matches regex**, and paste this:

```
^(.*\.)?(chatgpt\.com|openai\.com|perplexity\.ai|claude\.ai|gemini\.google\.com|bard\.google\.com|copilot\.microsoft\.com|you\.com|meta\.ai|deepseek\.com|grok\.com|grok\.x\.ai|phind\.com)$
```

Move the channel above Referral, because GA4 uses the first channel that matches.

## First and last touch

First touch is the first visit the script saw. Last touch is the latest visit that wasn't direct. Both are kept for 90
days in the visitor's browser, so you can add them to a form:

```js
document.querySelector("#first_touch").value = aiTraffic.first ? aiTraffic.first.source : "";
```

## Send it to your own endpoint

Add the address to the script tag:

```html
<script src="/js/ai-traffic-tracker.js" data-endpoint="https://stats.example.com/" defer></script>
```

`example/server.js` is a small Node server that receives it. It skips common bots, stores AI visits only, and deletes
them after 30 days. It never stores an IP address, a user agent, or a visitor ID. Anyone can post to a public
endpoint, so put a rate limit in front of it.

## Privacy

The script saves the first and last touch in `localStorage` and a "sent" flag in `sessionStorage`. It doesn't create a
visitor ID. Some places, including the EU, can require consent for this kind of storage. If that applies to you, load
the script after the visitor agrees.

## What it can't see

- Visits with no referrer and no `utm_source`, which some AI apps send. They look like direct traffic.
- Answers that mention you without a click.
- Clicks from Google's AI Overviews and AI Mode, which look like ordinary Google visits.

## Change it

To add a source, add a line to `AI_SOURCES` in the script. If you use the example server, add the name there too, and add
the domain to the GA4 regex. Then run `node --test`.

## License

MIT
