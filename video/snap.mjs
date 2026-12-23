// Usage: node video/snap.mjs video/index.html <out-dir> <t1> <t2> ...  (writes snap_<t>.jpg for each time)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
const ENGINE = process.env.EXPLAINER_ROOT || path.join(os.homedir(), ".cache/doorlessai/explainer-video");
const { startStaticServer, REPO_ROOT } = await import(path.join(ENGINE, "core/render/server.mjs"));
const { launchHeadlessBrowser, resolveTargetUrl } = await import(path.join(ENGINE, "core/render/browser.mjs"));
const r = resolveTargetUrl(process.argv[2], "", REPO_ROOT);
const srv = await startStaticServer({ rootDir: REPO_ROOT, extraMount: r.extraMount });
const b = await launchHeadlessBrowser();
const c = await b.newContext({ viewport: { width: 1920, height: 1080 } });
const p = await c.newPage();
p.on("pageerror", (e) => console.log("ERR", e.message));
p.on("requestfailed", (q) => console.log("FAILED", q.url()));
await p.goto(srv.baseUrl + r.urlPath + "?aspect=16:9&capture=1", { waitUntil: "networkidle" });
fs.mkdirSync(process.argv[3], { recursive: true });
for (const t of process.argv.slice(4)) {
  await p.evaluate((s) => window.seekTo(s), Number(t));
  fs.writeFileSync(path.join(process.argv[3], "snap_" + t + ".jpg"), await p.screenshot({ type: "jpeg", quality: 80 }));
}
await b.close();
await srv.close();
