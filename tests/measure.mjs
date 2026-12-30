// Mediciones reproducibles. Carga las portadas reales de los proveedores SIN iniciar sesión.
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { connect, PORT, sleep, targets } from "./e2e-cdp.mjs";
import { createRequire } from "node:module";

const { version } = createRequire(import.meta.url)("../package.json");

const here = import.meta.dirname;
const exe = resolve(import.meta.dirname, `../release/Mosaico-${version}/mosaico.exe`);
const shots = process.argv[2];
const ps = (file, ...args) =>
  execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", file, ...args], { encoding: "utf8" }).trim();

const tab = (id, providerId, url) => [id, { providerId, url }];
const pane = (id, ...tabs) => ({ type: "pane", id, tabs, active: tabs[0] ?? null });
const split = (dir, a, b) => ({ type: "split", id: dir + a.id, dir, ratio: 0.5, a, b });
const tabs = [
  tab("t1", "chatgpt", "https://chatgpt.com/"),
  tab("t2", "claude-code", "https://claude.ai/code/"),
  tab("t3", "gemini", "https://gemini.google.com/"),
  tab("t4", "perplexity", "https://www.perplexity.ai/"),
];
const scenarios = {
  "Sin pestañas": { root: pane("a"), tabs: [] },
  "1 pestaña (ChatGPT)": { root: pane("a", "t1"), tabs: tabs.slice(0, 1) },
  "4 pestañas, 1 visible": { root: pane("a", "t1", "t2", "t3", "t4"), tabs, visit: true },
  "4 paneles en cuadrícula": {
    root: split("row", split("column", pane("a", "t1"), pane("b", "t2")), split("column", pane("c", "t3"), pane("d", "t4"))),
    tabs,
  },
};

for (const [name, scenario] of Object.entries(scenarios)) {
  const data = mkdtempSync(join(tmpdir(), "mosaico-m-"));
  writeFileSync(join(data, "state.json"), JSON.stringify({
    version: 1, activeWorkspace: "w",
    workspaces: [{ id: "w", name: "General", activePane: "a", root: scenario.root }],
    tabs: Object.fromEntries(scenario.tabs),
    settings: { suspendMinutes: 0 },
  }));
  const started = Date.now();
  const child = spawn(exe, [], {
    env: { ...process.env, MOSAICO_DATA_DIR: data, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` },
    stdio: "ignore",
  });
  let shell;
  while (!shell && Date.now() - started < 20000) {
    try {
      const t = (await targets()).find((x) => x.url.startsWith("http://tauri"));
      if (t) shell = await connect(t);
    } catch {}
    await sleep(50);
  }
  while (!(await shell.evaluate(`!!document.querySelector('.workbench section, .workbench .home')`))) await sleep(20);
  const uiReady = Date.now() - started;
  await sleep(12000);
  if (scenario.visit) {
    for (const id of ["t2", "t3", "t4", "t1"]) {
      await shell.evaluate(`document.querySelector('[data-tab="${id}"]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
      await sleep(6000);
    }
  }
  await sleep(15000);
  console.log(name, "| interfaz lista (ms):", uiReady, "|", ps(join(here, "measure.ps1"), "-Id", String(child.pid)));
  if (shots && name.startsWith("4 paneles")) {
    console.log(ps(join(here, "screenshot.ps1"), "-Id", String(child.pid), "-Out", join(shots, "cuadricula.png")));
    await shell.evaluate(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:',',code:'Comma',ctrlKey:true,bubbles:true}))`);
    await sleep(800);
    ps(join(here, "screenshot.ps1"), "-Id", String(child.pid), "-Out", join(shots, "configuracion.png"));
  }
  if (name.startsWith("4 pestañas")) {
    for (const id of ["t2", "t3", "t4"]) await shell.evaluate(`window.__TAURI_INTERNALS__.invoke('view_suspend',{id:'${id}'})`);
    await sleep(20000);
    console.log("4 pestañas, 3 ocultas suspendidas", "|", ps(join(here, "measure.ps1"), "-Id", String(child.pid)));
    console.log("suspendidas:", await shell.evaluate(`document.querySelectorAll('.tab.sleeping').length`));
  }
  shell.close();
  child.kill();
  await sleep(3000);
  try { rmSync(data, { recursive: true, force: true }); } catch {}
}
process.exit(0);
