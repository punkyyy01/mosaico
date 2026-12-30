// El teclado debe seguir en la conversación al alternar de aplicación y al minimizar.
// Datos aislados y páginas locales. Uso: node tests/e2e-focus.mjs
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { connect, PORT, sleep, targets } from "./e2e-cdp.mjs";

const { version } = createRequire(import.meta.url)("../package.json");
const EXE = resolve(import.meta.dirname, `../release/Mosaico-${version}/mosaico.exe`);
const root = mkdtempSync(join(tmpdir(), "mosaico-foco-"));
const data = join(root, "data");
mkdirSync(data);

const server = createServer((req, res) => {
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><meta charset=utf-8><title>C${req.url.split("/").pop()}</title>
<textarea id=draft autofocus></textarea><script>document.querySelector('#draft').focus()</script>`);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/c/`;

writeFileSync(join(data, "state.json"), JSON.stringify({
  version: 2, activeWorkspace: "w1", closed: [],
  workspaces: [{ id: "w1", name: "General", color: "#d97757", icon: "◆", activeTab: "m1", tabs: [
    { id: "m1", name: null, pinned: false, collapsed: false, activePane: "p1", expandedPane: null,
      root: { type: "pane", id: "p1", tabs: ["c1", "c2", "c3"], active: "c1" } },
  ] }],
  conversations: Object.fromEntries([1, 2, 3].map((n) => [`c${n}`, { providerId: "custom-e2e", url: base + n, title: `C${n}` }])),
  customProviders: [{ id: "custom-e2e", name: "Local", url: base + "0", color: "#888888" }],
  settings: { defaultProvider: "custom-e2e", favoriteProviders: ["custom-e2e"] },
  sidebar: { visible: true, compact: false, width: 264 },
}));

const results = [];
function check(name, ok, detail = "") {
  results.push(!!ok);
  console.log(`${ok ? "OK  " : "FALLA"} ${name}${detail ? `  (${detail})` : ""}`);
}
async function until(fn, ms = 8000) {
  const end = Date.now() + ms;
  let value;
  while (Date.now() < end) {
    try { if ((value = await fn())) return value; } catch {}
    await sleep(120);
  }
  return value;
}

const child = spawn(EXE, [], {
  env: { ...process.env, MOSAICO_DATA_DIR: data, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` },
  stdio: "ignore",
});
const windows = (action, ...extra) =>
  execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", resolve(import.meta.dirname, "e2e-windows.ps1"), "-Id", String(child.pid), "-Action", action, ...extra], { encoding: "utf8" }).trim();

let shell;
const open = new Map();
/** Quién tiene el teclado: "c1", "c2"… una página, "interfaz" o "nadie". */
async function focused() {
  for (const t of (await targets()).filter((t) => t.type === "page" && t.url.startsWith(base))) {
    if (!open.has(t.id)) open.set(t.id, await connect(t));
    if (await open.get(t.id).evaluate("document.hasFocus()")) return `c${t.url.split("/").pop()}`;
  }
  return (await shell.evaluate("document.hasFocus()")) ? "interfaz" : "nadie";
}
const expectFocus = async (name, who) => {
  await sleep(900);
  const now = await focused();
  check(name, now === who, now);
};
const click = async (selector) => {
  const r = await until(() => shell.evaluate(`(()=>{const r=document.querySelector(${JSON.stringify(selector)})?.getBoundingClientRect();return r&&{x:r.x+r.width*0.3,y:r.y+r.height/2}})()`));
  for (const [type, buttons] of [["mouseMoved", 0], ["mousePressed", 1], ["mouseReleased", 0]])
    await shell.send("Input.dispatchMouseEvent", { type, ...r, button: "left", buttons, clickCount: 1 });
  await sleep(500);
};
const active = () => shell.evaluate("(()=>{const a=document.activeElement;return a===document.body?'body':a.tagName+' '+(a.getAttribute('data-tab')||a.getAttribute('aria-label')||a.textContent.trim().slice(0,30))})()");

try {
  shell = await connect(await until(async () => (await targets()).find((t) => t.url.startsWith("http://tauri.localhost")), 20000));
  await until(() => shell.evaluate(`!!document.querySelector('.workbench section')`));
  await sleep(2000);
  check("la ventana de la prueba está en primer plano", windows("foreground") === "True");

  await click('section [data-tab="c2"]');
  await expectFocus("elegir una pestaña deja el teclado en su página", "c2");
  check("un clic no deja ningún botón de la interfaz seleccionado", (await active()) === "body", await active());

  windows("away");
  await expectFocus("al volver de otra aplicación el teclado sigue en la página", "c2");
  windows("away");
  await expectFocus("y la segunda vez también", "c2");

  windows("minimize");
  await sleep(1000);
  windows("restore");
  await expectFocus("al restaurar desde minimizado, también", "c2");

  await click('section [data-tab="c3"]');
  windows("away");
  await expectFocus("tras cambiar de pestaña vuelve a la nueva, no a la anterior", "c3");

  await shell.evaluate(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'k',code:'KeyK',ctrlKey:true,bubbles:true}))`);
  await sleep(1500);
  windows("away");
  await expectFocus("con el buscador abierto el teclado se queda en el buscador", "interfaz");
  check("en su campo de texto", (await active()).startsWith("INPUT"), await active());
  await shell.evaluate(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}))`);
  await expectFocus("al cerrar el buscador vuelve a la página", "c3");

  await click('aside button[aria-label="Inicio"]');
  windows("away");
  await expectFocus("en Inicio no se envía el teclado a una página oculta", "interfaz");
  check("ni queda un botón seleccionado", (await active()) === "body", await active());
} catch (error) {
  check("la prueba se completó", false, error.stack);
} finally {
  for (const c of open.values()) c.close();
  shell?.close();
  child.kill();
  server.close();
  await sleep(1500);
  try { rmSync(root, { recursive: true, force: true }); } catch {}
  const failed = results.filter((ok) => !ok).length;
  console.log(`\n${results.length - failed}/${results.length} comprobaciones correctas`);
  process.exit(failed ? 1 : 0);
}
