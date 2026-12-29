/*! ai-traffic-tracker | MIT License | https://github.com/completeseo/ai-traffic-tracker */
(function () {
  "use strict";

  if (window.aiTraffic) return; // already loaded

  // Add a source by adding a line. Subdomains match too, so "deepseek.com" covers chat.deepseek.com.
  var AI_SOURCES = {
    "chatgpt.com": "ChatGPT",
    "openai.com": "ChatGPT",
    "perplexity.ai": "Perplexity",
    "claude.ai": "Claude",
    "gemini.google.com": "Gemini",
    "bard.google.com": "Gemini",
    "copilot.microsoft.com": "Copilot",
    "you.com": "You.com",
    "meta.ai": "Meta AI",
    "deepseek.com": "DeepSeek",
    "grok.com": "Grok",
    "grok.x.ai": "Grok",
    "phind.com": "Phind"
  };

  // Search engines with AI answers. The referrer is the same for an ordinary search and an AI
  // answer, so these are off unless the script tag has data-search-engines="true".
  var SEARCH_ENGINES = {
    "search.brave.com": "Brave Search",
    "kagi.com": "Kagi"
  };

  var STORAGE_KEY = "ai_traffic";
  var KEEP_DAYS = 90;

  var script = document.currentScript;
  var endpoint = script && script.getAttribute("data-endpoint");
  var withSearch = script && script.getAttribute("data-search-engines") === "true";

  function hostOf(url) {
    try {
      return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
    } catch (e) {
      return "";
    }
  }

  // True when host is the domain itself or a subdomain of it.
  function isUnder(host, domain) {
    return host === domain || host.slice(-domain.length - 1) === "." + domain;
  }

  function lookup(host, list) {
    for (var domain in list) {
      if (isUnder(host, domain)) return list[domain];
    }
    return null;
  }

  function aiName(host) {
    if (!host) return null;
    return lookup(host, AI_SOURCES) || (withSearch ? lookup(host, SEARCH_ENGINES) : null);
  }

  // Where did this page view come from? Returns null for a click from this same site.
  function detect() {
    var referrer = hostOf(document.referrer);
    var here = location.hostname.toLowerCase().replace(/^www\./, "");
    if (referrer && (isUnder(referrer, here) || isUnder(here, referrer))) return null;

    // ChatGPT often sends no referrer but adds utm_source=chatgpt.com to the link, so check both.
    var utm = (new URLSearchParams(location.search).get("utm_source") || "").toLowerCase();
    var ai = aiName(referrer) || aiName(utm.replace(/^www\./, ""));

    return { source: ai || utm || referrer || "direct", ai: !!ai };
  }

  function read(storage, key) {
    try {
      return JSON.parse(window[storage].getItem(key));
    } catch (e) {
      return null; // storage is blocked or the value is broken
    }
  }

  function write(storage, key, value) {
    try {
      window[storage].setItem(key, JSON.stringify(value));
    } catch (e) {}
  }

  // First touch is the first visit we saw. Last touch is the latest visit that wasn't direct.
  function updateTouches(visit) {
    var saved = read("localStorage", STORAGE_KEY) || {};
    var oldest = Date.now() - KEEP_DAYS * 86400000;
    var first = saved.first && saved.first.time > oldest ? saved.first : null;
    var last = saved.last && saved.last.time > oldest ? saved.last : null;

    if (visit) {
      var touch = { source: visit.source, ai: visit.ai, landing: location.pathname, time: Date.now() };
      first = first || touch;
      if (!last || visit.source !== "direct") last = touch;
      write("localStorage", STORAGE_KEY, { first: first, last: last });
    }
    return { first: first, last: last };
  }

  function sendToGA4(data) {
    if (typeof window.gtag === "function") {
      window.gtag("event", "ai_referral", data);
    } else {
      window.dataLayer = window.dataLayer || [];
      window.dataLayer.push(Object.assign({ event: "ai_referral" }, data));
    }
  }

  function sendToEndpoint(data) {
    if (!endpoint) return;
    // text/plain keeps this a simple request, so the browser skips the CORS preflight.
    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: JSON.stringify(data),
      keepalive: true
    }).catch(function () {});
  }

  var visit = detect();
  var touches = updateTouches(visit);

  // Read this from your own code, such as a hidden form field.
  window.aiTraffic = { current: visit, first: touches.first, last: touches.last };

  if (!visit || !visit.ai || navigator.webdriver) return;

  // One event per source per tab, so a refresh isn't counted twice.
  if (read("sessionStorage", STORAGE_KEY) === visit.source) return;
  write("sessionStorage", STORAGE_KEY, visit.source);

  var data = {
    ai_source: visit.source,
    ai_landing_page: location.pathname,
    ai_first_touch: touches.first.source,
    ai_last_touch: touches.last.source
  };
  sendToGA4(data);
  sendToEndpoint(data);
})();
