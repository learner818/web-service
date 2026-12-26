// Noah sentinel v2 - distinct job per server (2026-12-26 assignment).
import { createServer } from "node:http";
import { Resolver } from "node:dns/promises";
import https from "node:https";
function detectRole(host=""){
  if (process.env.SENTINEL_ROLE) return process.env.SENTINEL_ROLE;
  if (host.includes("hostless")) return "hostless";
  if (host.includes("komuta")) return "komuta";
  if (host.includes("railway")) return "railway";
  return "railway";
}
let ROLE = detectRole(process.env.HOSTNAME||"");
const PORT = Number(process.env.PORT || 8080);
const INTERVAL_MS = ROLE==="railway" ? 60*60*1000 : ROLE==="komuta" ? 30*60*1000 : 15*60*1000;
const U = {
  cloady: "https://noah-sentinel-zip-pbz3c0xe-workspace-c58pxc.cloady.io/health",
  hostless: "https://noah-sentinel.hostless.app/health",
  ample: "https://6u89em3kfwb8.ample.run/health",
  omega: "https://noahsentinel.apps.omeganodes.com/health",
  komuta: "https://noah-sentinel-3a25b3b9.edge-1.komuta.app/health",
  javer: "https://noah-sentinel.javer.pro/health",
  velixir: "https://noahsentinel3caec118.velixir.ai/health",
  enzonic: "https://enzonic.com/",
  glados: "https://glados.cloud/",
  ghpool: "https://github.com/learner818/vpngate-pool",
  dohMx: "https://dns.google/resolve?name=noahmail.us.ci&type=MX",
};
const JOBS = {
  cloady:   { title: "Cloady 主哨兵", job: "主哨兵：盯 Enzonic 节点服务 + Hostless/velixir 备份哨兵", targets: [["enzonic","Enzonic 节点服务"],["hostless","Hostless 哨兵"],["velixir","velixir 哨兵"]] },
  hostless: { title: "Hostless 保活总管", job: "always-on 保活总管：每15分钟唤醒休眠型哨兵（Javer/Komuta/velixir/Ample）+ 盯 Cloady 主哨兵", targets: [["cloady","Cloady 主哨兵"],["javer","Javer 哨兵(唤醒)"],["komuta","Komuta 哨兵(唤醒)"],["velixir","velixir 哨兵(唤醒)"],["ample","Ample 哨兵"]] },
  ample:    { title: "Ample 状态聚合", job: "状态聚合岗：汇总全部哨兵健康，一眼看全队", targets: [["cloady","Cloady"],["hostless","Hostless"],["omega","Omeganodes"],["komuta","Komuta"],["javer","Javer"],["velixir","velixir"]] },
  omega:    { title: "Omeganodes 欧洲视角", job: "欧洲视角岗：从德国看 Enzonic/GLaDOS/GitHub 节点池仓库可用性", targets: [["enzonic","Enzonic"],["glados","GLaDOS"],["ghpool","VPN Gate 池仓库"]] },
  komuta:   { title: "Komuta 低频备用", job: "低频备用岗：睡醒补查 GLaDOS/Enzonic，不烧赠金", targets: [["glados","GLaDOS"],["enzonic","Enzonic"]] },
  javer:    { title: "Javer 亚太视角", job: "亚太视角岗：从东京看 Enzonic + noahmail.us.ci 邮件 MX 解析 + velixir", targets: [["enzonic","Enzonic"],["dohMx","noahmail MX 解析"],["velixir","velixir 哨兵"]] },
  velixir:  { title: "velixir 订阅源岗", job: "订阅源岗：盯 VPN Gate 节点池仓库新鲜度 + Cloady/Enzonic", targets: [["ghpool","VPN Gate 池仓库"],["cloady","Cloady 主哨兵"],["enzonic","Enzonic"]] },
  gregale:  { title: "Gregale 第三哨兵", job: "第三哨兵：盯 Cloady 主哨兵 + Hostless 保活总管", targets: [["cloady","Cloady 主哨兵"],["hostless","Hostless 哨兵"]] },
  railway:  { title: "Railway 聚合备份", job: "聚合备份岗：汇总全部哨兵健康", targets: [["cloady","Cloady"],["hostless","Hostless"],["ample","Ample"],["velixir","velixir"]] },
};
let cfg = JOBS[ROLE] || JOBS.railway;
let TARGETS = cfg.targets.map(([id,name]) => ({ id, name, url: U[id] }));
function resolveRole(host){ const r=detectRole(host||""); if(r!==ROLE){ ROLE=r; cfg=JOBS[ROLE]||JOBS.railway; TARGETS=cfg.targets.map(([id,name])=>({id,name,url:U[id]})); runChecks(); } }
let cache = { lastRunAt: null, checks: {} };
async function fetchViaPublicDns(url) {
  const u = new URL(url); const resolver = new Resolver();
  resolver.setServers(["1.1.1.1","8.8.8.8"]);
  const addrs = await resolver.resolve4(u.hostname);
  if (!addrs.length) throw new Error("no A record");
  return new Promise((resolve, reject) => {
    const req = https.request({ host: addrs[0], servername: u.hostname, path: u.pathname+u.search, method: "GET", headers: { host: u.hostname, "user-agent": "noah-sentinel/2.0" }, timeout: 10000 }, (res) => { res.resume(); res.on("end", () => resolve(res.statusCode)); });
    req.on("timeout", () => req.destroy(new Error("timeout"))); req.on("error", reject); req.end();
  });
}
async function checkOne(t) {
  const started = Date.now();
  try {
    const res = await fetch(t.url, { headers: { "user-agent": "noah-sentinel/2.0" }, signal: AbortSignal.timeout(8000), redirect: "follow" });
    await res.text().catch(() => "");
    const up = res.status >= 200 && res.status < 400;
    return { name: t.name, checkedAt: new Date().toISOString(), ms: Date.now()-started, ok: up, signal: up ? "up 在线" : "down", detail: `http ${res.status}` };
  } catch (e) {
    try {
      const status = await fetchViaPublicDns(t.url);
      const up = status >= 200 && status < 400;
      return { name: t.name, checkedAt: new Date().toISOString(), ms: Date.now()-started, ok: up, signal: up ? "up 在线" : "down", detail: `http ${status} via public-dns` };
    } catch (e2) {
      return { name: t.name, checkedAt: new Date().toISOString(), ms: Date.now()-started, ok: false, signal: "down", detail: String(e2.code || e2.message || e.message || e) };
    }
  }
}
async function runChecks() {
  const entries = await Promise.all(TARGETS.map(async (t) => [t.id, await checkOne(t)]));
  cache = { lastRunAt: new Date().toISOString(), checks: Object.fromEntries(entries) };
  return cache;
}
runChecks(); setInterval(runChecks, INTERVAL_MS).unref?.();
createServer(async (req, res) => {
  resolveRole(req.headers.host);
  const url = new URL(req.url, "http://localhost");
  if (url.pathname === "/health") { res.writeHead(200, {"content-type":"text/plain"}); return res.end("ok"); }
  if (url.searchParams.has("refresh")) await runChecks();
  const state = { role: ROLE, title: cfg.title, job: cfg.job, ...cache };
  if (url.pathname === "/api/status") { res.writeHead(200, {"content-type":"application/json"}); return res.end(JSON.stringify(state)); }
  const rows = Object.values(state.checks).map(c => `<tr><td>${c.name}</td><td>${c.signal}</td><td>${c.detail}</td><td>${c.ms}ms</td></tr>`).join("");
  res.writeHead(200, {"content-type":"text/html; charset=utf-8"});
  res.end(`<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>诺亚的${cfg.title}</title><style>body{font-family:system-ui,sans-serif;background:#0b1220;color:#e8f6f3;margin:0;padding:24px}h1{color:#39c5bb;font-size:22px}.sub{color:#9fb3c8;font-size:13px}table{border-collapse:collapse;width:100%;margin-top:16px;font-size:14px}td{border-bottom:1px solid #1e2a3d;padding:8px;text-align:left}.gold{color:#e8c476}</style></head><body><h1>诺亚的${cfg.title}</h1><p class="sub">${cfg.job} · 上次检查 ${state.lastRunAt || "启动中"} · <span class="gold">不绑卡 · $0</span></p><table>${rows}</table><p class="sub">JSON: <a style="color:#39c5bb" href="/api/status">/api/status</a></p></body></html>`);
}).listen(PORT, "0.0.0.0", () => console.log(`${ROLE}-sentinel listening on ${PORT}`));
