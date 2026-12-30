// Starts the de-esp32 Manager in LAN mode (access token required from other machines).
// When JOAT_FAKE_DEVICES > 0, also runs that many simulated boards on 127.0.0.1:8101.. and
// registers them with the Manager once, so the fleet is not empty without real hardware.
import { spawn } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";

const DATA = "/data";
const PORT = 5180;
const fakeCount = Number(process.env.JOAT_FAKE_DEVICES ?? "0") || 0;
const base = `http://127.0.0.1:${PORT}`;
mkdirSync(DATA, { recursive: true });

const children = [];
function start(args, name) {
  const p = spawn(process.execPath, args, { stdio: "inherit" });
  p.on("exit", (code) => {
    console.error(`[entrypoint] ${name} exited with ${code}`);
    shutdown(code || 1);
  });
  children.push(p);
  return p;
}
let stopping = false;
function shutdown(code) {
  if (stopping) return;
  stopping = true;
  for (const c of children) c.kill("SIGTERM");
  setTimeout(() => process.exit(code), 500);
}
process.on("SIGTERM", () => shutdown(0));
process.on("SIGINT", () => shutdown(0));

if (fakeCount > 0) start(["/app/fake.cjs", "--count", String(fakeCount), "--base-port", "8101"], "fake devices");
start(["/app/server.cjs", "--lan", "--no-open", "--wifi-adapter", "none", "--port", String(PORT), "--data-dir", DATA], "manager");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function registerFakes() {
  if (fakeCount <= 0) return;
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(base + "/api/health")).ok) break; } catch {}
    await sleep(500);
  }
  const marker = DATA + "/.fakes-registered";
  if (existsSync(marker)) return;
  for (let n = 0; n < fakeCount; n++) {
    const host = `127.0.0.1:${8101 + n}`;
    for (let i = 0; i < 20; i++) {
      try {
        const r = await fetch(base + "/api/devices", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ host }) });
        if (r.ok) { console.log(`[entrypoint] registered simulated board ${host}`); break; }
      } catch {}
      await sleep(500);
    }
  }
  const { writeFileSync } = await import("node:fs");
  writeFileSync(marker, new Date().toISOString() + "\n");
}
registerFakes().catch((e) => console.error("[entrypoint] fake registration failed", e));
