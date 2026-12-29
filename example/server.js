// Example endpoint. Run it with: ALLOWED_ORIGIN=https://www.example.com node example/server.js
// It needs Node 18 or newer and no packages. It writes one file a day, stores AI visits only, and
// deletes files after 30 days. It never stores an IP address, a user agent, or a visitor ID.
"use strict";

const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const PORT = process.env.PORT || 8787;
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "http://localhost:8080";
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, "data");
const KEEP_DAYS = 30;
const MAX_BYTES = 4096;

const SOURCES = new Set([
  "ChatGPT", "Perplexity", "Claude", "Gemini", "Copilot", "You.com", "Meta AI",
  "DeepSeek", "Grok", "Phind", "Brave Search", "Kagi",
]);
const BOTS = /bot|crawl|spider|slurp|headless|lighthouse|preview|curl|wget|python|monitor/i;

function deleteOldFiles() {
  const oldest = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString().slice(0, 10);
  for (const file of fs.readdirSync(DATA_DIR)) {
    if (/^\d{4}-\d{2}-\d{2}\.jsonl$/.test(file) && file.slice(0, 10) < oldest) {
      fs.unlinkSync(path.join(DATA_DIR, file));
    }
  }
}

function save(body) {
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    return 400;
  }
  if (!data || !SOURCES.has(data.ai_source)) return 400;

  const text = (value) => String(value || "").slice(0, 300);
  const row = {
    time: new Date().toISOString(),
    source: data.ai_source,
    landing: text(data.ai_landing_page),
    first: text(data.ai_first_touch),
    last: text(data.ai_last_touch),
  };
  fs.appendFileSync(path.join(DATA_DIR, `${row.time.slice(0, 10)}.jsonl`), JSON.stringify(row) + "\n");
  return 204;
}

const server = http.createServer((req, res) => {
  const reply = (status) => {
    res.writeHead(status, { "Access-Control-Allow-Origin": ALLOWED_ORIGIN });
    res.end();
  };

  if (req.method !== "POST") return reply(405);
  if (req.headers.origin !== ALLOWED_ORIGIN) return reply(403);
  // The user agent is checked here and then dropped.
  if (BOTS.test(req.headers["user-agent"] || "bot")) return reply(204);

  const chunks = [];
  let size = 0;
  req.on("data", (chunk) => {
    size += chunk.length;
    if (size <= MAX_BYTES) chunks.push(chunk);
  });
  req.on("end", () => {
    if (size > MAX_BYTES) return reply(413);
    try {
      reply(save(Buffer.concat(chunks).toString("utf8")));
    } catch (error) {
      console.error(error);
      reply(500);
    }
  });
});

fs.mkdirSync(DATA_DIR, { recursive: true });
deleteOldFiles();
setInterval(deleteOldFiles, 86400000).unref();
server.listen(PORT, () => console.log(`Listening on ${PORT} for ${ALLOWED_ORIGIN}`));
