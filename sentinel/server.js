// Noah's Komuta backup sentinel.
// 德国 de-east、闲置 30 分钟休眠、450 awake 小时/月，作睡醒补查的备份哨兵；间隔 30 分钟与休眠节奏匹配，不烧 $10 赠金。
// Checks in-process, serves /health and /api/status.
// Targets: Cloady main sentinel + Enzonic only (the 6 abandoned
// providers are intentionally NOT watched). Zero dependencies, Node >=18.

import { createServer } from "node:http";

const PORT = Number(process.env.PORT || 3000);
const INTERVAL_MS = 30 * 60 * 1000;

const TARGETS = [
  { id: "cloady-sentinel", name: "Cloady 主哨兵", url: "https://noah-sentinel-zip-pbz3c0xe-workspace-c58pxc.cloady.io/health" },
  { id: "enzonic", name: "Enzonic 节点服务", url: "https://enzonic.com/" },
];

let cache = { lastRunAt: null, checks: {} };

async function checkOne(t) {
  const started = Date.now();
  try {
    const res = await fetch(t.url, {
      headers: { "user-agent": "noah-komuta-sentinel/1.0" },
      signal: AbortSignal.timeout(8000),
      redirect: "follow",
    });
    await res.text().catch(() => "");
    const up = res.status >= 200 && res.status < 400;
    return { name: t.name, checkedAt: new Date().toISOString(), ms: Date.now() - started, ok: up, signal: up ? "up 在线" : "down", detail: `http ${res.status}` };
  } catch (e) {
    return { name: t.name, checkedAt: new Date().toISOString(), ms: Date.now() - started, ok: false, signal: "down", detail: String(e.name || e.message || e) };
  }
}

async function runChecks() {
  const entries = await Promise.all(TARGETS.map(async (t) => [t.id, await checkOne(t)]));
  cache = { lastRunAt: new Date().toISOString(), checks: Object.fromEntries(entries) };
  return cache;
}

runChecks();
setInterval(runChecks, INTERVAL_MS).unref?.();

createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/health") {
    res.writeHead(200, { "content-type": "text/plain" });
    return res.end("ok");
  }
  if (url.searchParams.has("refresh")) await runChecks();
  const state = { role: "komuta-sentinel", ...cache };
  if (url.pathname === "/api/status") {
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify(state));
  }
  const rows = Object.values(state.checks).map((c) =>
    `<tr><td>${c.name}</td><td>${c.signal}</td><td>${c.detail}</td><td>${c.ms}ms</td></tr>`).join("");
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>诺亚的 Komuta 备份哨兵</title><style>body{font-family:system-ui,sans-serif;background:#0b1220;color:#e8f6f3;margin:0;padding:24px}
h1{color:#39c5bb;font-size:22px}.sub{color:#9fb3c8;font-size:13px}table{border-collapse:collapse;width:100%;margin-top:16px;font-size:14px}
td{border-bottom:1px solid #1e2a3d;padding:8px;text-align:left}.gold{color:#e8c476}</style></head><body>
<h1>诺亚的 Komuta 备份哨兵</h1><p class="sub">跑在 Komuta Free · always on 不休眠 · 每 30 分钟自查一轮 · 上次检查 ${state.lastRunAt || "启动中"} · <span class="gold">不绑卡 · $0</span></p>
<table>${rows}</table><p class="sub">JSON: <a style="color:#39c5bb" href="/api/status">/api/status</a></p></body></html>`);
}).listen(PORT, () => console.log(`komuta-sentinel listening on ${PORT}`));
