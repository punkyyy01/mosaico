// Capturas de revisión con datos ficticios y perfil vacío (sin sesiones).
// Uso: node tests/visual.mjs <carpeta de salida>
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { connect, PORT, sleep, targets } from "./e2e-cdp.mjs";

const here = import.meta.dirname;
const exe = resolve(here, "../release/Mosaico-0.3.0-alpha.3/mosaico.exe");
const out = resolve(process.argv[2]);
mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "mosaico-v-"));
const ps = (file, ...args) =>
  execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(here, file), ...args], { encoding: "utf8" }).trim();

const t = (providerId, url, customTitle, extra = {}) => ({ providerId, url, customTitle, ...extra });
writeFileSync(join(data, "state.json"), JSON.stringify({
  version: 1, revision: 2, activeWorkspace: "w",
  workspaces: [
    { id: "w", name: "General", color: "#d97757", icon: "◆", activePane: "a", root: { type: "pane", id: "a", tabs: ["t1", "t2", "t3", "t4"], active: "t1" } },
    { id: "u", name: "Universidad", color: "#6a9fb5", icon: "●", activePane: "b", root: { type: "pane", id: "b", tabs: ["t5"], active: "t5" } },
  ],
  tabs: {
    t1: t("claude", "https://claude.ai/", "Plan del proyecto de ejemplo", { pinned: true }),
    t2: t("chatgpt", "https://chatgpt.com/", "Ideas para la presentación"),
    t3: t("gemini", "https://gemini.google.com/", "Resumen de lectura con un título deliberadamente muy largo"),
    t4: t("perplexity", "https://www.perplexity.ai/", "Fuentes"),
    t5: t("claude", "https://claude.ai/", "Apuntes"),
  },
  closed: [],
}));

const child = spawn(exe, [], {
  env: { ...process.env, MOSAICO_DATA_DIR: data, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` },
  stdio: "ignore",
});
let shell;
try {
  for (let i = 0; !shell && i < 200; i++) {
    try {
      const x = (await targets()).find((y) => y.url.startsWith("http://tauri"));
      if (x) shell = await connect(x);
    } catch {}
    await sleep(100);
  }
  const s = (e) => shell.evaluate(e);
  while (!(await s(`!!document.querySelector('.workbench section, .workbench .home')`))) await sleep(100);
  const key = (k, code, mods = {}) => s(`document.body.dispatchEvent(new KeyboardEvent('keydown',${JSON.stringify({ key: k, code, bubbles: true, ...mods })}))`);
  const click = (selector, text = "") => s(`[...document.querySelectorAll(${JSON.stringify(selector)})].find(e=>e.textContent.includes(${JSON.stringify(text)}))?.click()`);
  const size = (w, h) => ps("window-size.ps1", "-Id", String(child.pid), "-Width", String(w), "-Height", String(h));
  const shot = async (name) => { await sleep(900); console.log(name, ps("screenshot.ps1", "-Id", String(child.pid), "-Out", join(out, `${name}.png`))); };
  console.log("escala", await s("devicePixelRatio"), "pantalla", await s("screen.width+'x'+screen.height"));

  size(1366, 728);
  await sleep(6000);
  await shot("01-pestanas");
  await key("k", "KeyK", { ctrlKey: true });
  await shot("02-buscador");
  await key("Escape", "Escape");
  await key("D", "KeyD", { ctrlKey: true, shiftKey: true });
  await shot("03-dividido-inicio");
  await click(".home button.provider", "ChatGPT");
  await sleep(5000);
  await shot("04-dos-paneles");
  await key(",", "Comma", { ctrlKey: true });
  await shot("05-configuracion");
  await click(".screen nav button", "Proveedores");
  await shot("06-proveedores");
  await click(".screen nav button", "Atajos");
  await shot("07-atajos");
  await key("Escape", "Escape");
  await key("k", "KeyK", { ctrlKey: true });
  await sleep(500);
  await s(`(()=>{const i=document.querySelector('.palette input');i.value='nuevo esp';i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  await sleep(200);
  await click(".palette button", "Nuevo espacio");
  await shot("08-dialogo");
  await key("Escape", "Escape");
  await click('button[aria-label="Contraer barra lateral"]');
  await shot("09-compacta");
  await click('button[aria-label="Contraer barra lateral"]');
  await key("F", "KeyF", { ctrlKey: true, shiftKey: true });
  await shot("10-concentracion");
  await key("F", "KeyF", { ctrlKey: true, shiftKey: true });
  await s(`document.querySelector('button[aria-label="Ocultar barra lateral"]').click()`);
  await shot("11-sin-barra");
  await s(`document.querySelector('button[aria-label="Mostrar barra lateral"]').click()`);
  await key("E", "KeyE", { ctrlKey: true, shiftKey: true });
  size(900, 600);
  await sleep(1500);
  await shot("12-estrecho");
  await key("k", "KeyK", { ctrlKey: true });
  await sleep(500);
  await s(`(()=>{const i=document.querySelector('.palette input');i.value='horizontales';i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  await sleep(200);
  await click(".palette button", "horizontales");
  size(1366, 728);
  await sleep(1500);
  await shot("13-horizontal");
} finally {
  shell?.close();
  child.kill();
  await sleep(2500);
  try { rmSync(data, { recursive: true, force: true }); } catch {}
}
process.exit(0);
