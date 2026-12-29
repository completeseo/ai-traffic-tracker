// Run with: node --test
"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const code = fs.readFileSync(path.join(root, "ai-traffic-tracker.js"), "utf8");

function storage() {
  const data = {};
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = v; } };
}

function browser() {
  const local = storage();
  const session = storage();
  return function visit(url, referrer = "", attrs = {}, extra = {}) {
    const events = [];
    const posts = [];
    const window = { localStorage: local, sessionStorage: session, ...extra };
    if (!extra.noGtag) window.gtag = (...args) => events.push(args);
    vm.runInNewContext(code, {
      window,
      URL,
      URLSearchParams,
      location: new URL(url),
      navigator: { webdriver: false },
      document: { referrer, currentScript: { getAttribute: (n) => attrs[n] || null } },
      fetch: (to, options) => { posts.push([to, JSON.parse(options.body)]); return Promise.resolve(); },
    });
    return { window, events, posts, ai: window.aiTraffic };
  };
}

const site = "https://www.example.com/";

test("matches each AI source by referrer", () => {
  const cases = {
    "https://chatgpt.com/": "ChatGPT", "https://chat.openai.com/": "ChatGPT",
    "https://www.perplexity.ai/": "Perplexity", "https://claude.ai/": "Claude",
    "https://gemini.google.com/": "Gemini", "https://copilot.microsoft.com/": "Copilot",
    "https://you.com/": "You.com", "https://www.meta.ai/": "Meta AI",
    "https://chat.deepseek.com/": "DeepSeek", "https://grok.com/": "Grok", "https://www.phind.com/": "Phind",
  };
  for (const [referrer, name] of Object.entries(cases)) {
    const { ai, events } = browser()(site, referrer);
    assert.equal(ai.current.source, name, referrer);
    assert.equal(events.length, 1, referrer);
  }
});

test("catches ChatGPT by utm_source when there is no referrer", () => {
  const { events } = browser()(site + "page/?utm_source=chatgpt.com");
  assert.equal(events[0][1], "ai_referral");
  assert.equal(events[0][2].ai_source, "ChatGPT");
  assert.equal(events[0][2].ai_landing_page, "/page/");
});

test("ignores lookalike domains and AI names inside a URL", () => {
  for (const r of ["https://thankyou.com/", "https://notclaude.ai/", "https://google.com/?q=chatgpt.com"]) {
    assert.equal(browser()(site, r).events.length, 0, r);
  }
});

test("Brave and Kagi count only when turned on", () => {
  assert.equal(browser()(site, "https://search.brave.com/").events.length, 0);
  assert.equal(browser()(site, "https://search.brave.com/", { "data-search-engines": "true" }).events.length, 1);
});

test("keeps first touch and moves last touch, and direct never replaces last", () => {
  const visit = browser();
  visit(site, "https://www.google.com/");
  visit(site, "https://claude.ai/");
  const { ai, events } = visit(site);
  assert.equal(ai.first.source, "google.com");
  assert.equal(ai.last.source, "Claude");
  assert.equal(events.length, 0);
});

test("a refresh or a click inside the site is not counted again", () => {
  const visit = browser();
  assert.equal(visit(site, "https://claude.ai/").events.length, 1);
  assert.equal(visit(site, "https://claude.ai/").events.length, 0);
  assert.equal(visit(site + "about/?utm_source=chatgpt.com", site).events.length, 0);
});

test("posts to the endpoint only when one is set", () => {
  assert.equal(browser()(site, "https://claude.ai/").posts.length, 0);
  const { posts } = browser()(site, "https://claude.ai/", { "data-endpoint": "https://e.test/" });
  assert.equal(posts[0][0], "https://e.test/");
  assert.equal(posts[0][1].ai_source, "Claude");
});

test("falls back to dataLayer for Google Tag Manager", () => {
  const { window } = browser()(site, "https://claude.ai/", {}, { noGtag: true });
  assert.equal(window.dataLayer[0].event, "ai_referral");
});

test("the README regex matches the same assistants as the script", () => {
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
  const regex = new RegExp(readme.match(/^\^\(.*\$$/m)[0]);
  const list = code.match(/var AI_SOURCES = \{([\s\S]*?)\};/)[1];
  for (const [, domain] of list.matchAll(/"([^"]+)":/g)) assert.ok(regex.test(domain), domain);
  for (const bad of ["thankyou.com", "google.com", "search.brave.com"]) assert.ok(!regex.test(bad), bad);
});
