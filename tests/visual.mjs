// Capturas de revisión con datos ficticios y perfil vacío (sin sesiones).
// Uso: node tests/visual.mjs <carpeta de salida>
import { spawn, execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { connect, PORT, sleep, targets } from "./e2e-cdp.mjs";
import { createRequire } from "node:module";

const { version } = createRequire(import.meta.url)("../package.json");

const here = import.meta.dirname;
const exe = resolve(import.meta.dirname, `../release/Mosaico-${version}/mosaico.exe`);
const out = resolve(process.argv[2]);
mkdirSync(out, { recursive: true });
const data = mkdtempSync(join(tmpdir(), "mosaico-v-"));
const ps = (file, ...args) =>
  execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(here, file), ...args], { encoding: "utf8" }).trim();

const t = (providerId, url, customTitle) => ({ providerId, url, customTitle });
const pane = (id, ...tabs) => ({ type: "pane", id, tabs, active: tabs[0] ?? null });
const split = (id, dir, x, y, ratio = 0.5) => ({ type: "split", id, dir, ratio, a: x, b: y });
const main = (id, root, extra = {}) => ({ id, name: null, pinned: false, collapsed: false, activePane: root.type === "pane" ? root.id : "p3", expandedPane: null, root, ...extra });
writeFileSync(join(data, "state.json"), JSON.stringify({
  version: 2,
  activeWorkspace: "w",
  workspaces: [
    {
      id: "w", name: "General", color: "#d97757", icon: "◆", activeTab: "m1",
      tabs: [
        main("m1", pane("p1", "t1"), { pinned: true }),
        main("m2", split("s1", "row", pane("p3", "t2"), split("s2", "column", pane("p4", "t3"), pane("p5")), 0.58), { name: "Investigación" }),
        main("m3", pane("p6", "t4", "t6")),
        main("m4", pane("p7", "t7")),
      ],
    },
    { id: "u", name: "Universidad", color: "#6a9fb5", icon: "●", activeTab: "m5", tabs: [main("m5", split("s3", "row", pane("p8", "t5"), pane("p9", "t8")))] },
  ],
  conversations: {
    t1: t("claude", "https://claude.ai/", "Plan del proyecto de ejemplo"),
    t2: t("chatgpt", "https://chatgpt.com/", "Ideas para la presentación"),
    t3: t("gemini", "https://gemini.google.com/", "Resumen de lectura con un título deliberadamente muy largo"),
    t4: t("perplexity", "https://www.perplexity.ai/", "Fuentes"),
    t5: t("claude", "https://claude.ai/", "Apuntes"),
    t6: t("claude", "https://claude.ai/", "Borrador del informe"),
    t7: t("chatgpt", "https://chatgpt.com/", "Receta de ejemplo"),
    t8: t("gemini", "https://gemini.google.com/", "Glosario"),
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

  const settings = async (label) => {
    await key(",", "Comma", { ctrlKey: true });
    await sleep(500);
    await click(".screen nav button", label);
  };
  const palette = async (text) => {
    await key("k", "KeyK", { ctrlKey: true });
    await sleep(600);
    if (text) await s(`(()=>{const i=document.querySelector('.palette input');i.value=${JSON.stringify(text)};i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
    await sleep(200);
  };
  const theme = async (name) => {
    await settings("Apariencia");
    await sleep(300);
    await click(".screen .theme", name);
    await sleep(300);
  };

  size(1600, 900);
  await sleep(6000);
  await shot("01-bienvenida");
  await click(".welcome button", "Ahora no");
  await click('aside button[aria-label="Inicio"]');
  await shot("02-inicio");
  await s(`document.querySelector('aside [data-drop-main="m2"]').click()`);
  await sleep(4000);
  await shot("03-mosaico");
  await palette("");
  await shot("04-buscador");
  await key("Escape", "Escape");
  await click('button[aria-label="Nuevo mosaico"]');
  await shot("05-distribuciones");
  await key("Escape", "Escape");
  await click('aside button[aria-label="Inicio"]');
  await sleep(600);
  await click("[data-drop-switcher]");
  await shot("06-espacios");
  await click("[data-drop-switcher]");
  await theme("Grafito");
  await shot("07-ajustes-apariencia");
  await theme("Terracota");
  await key("Escape", "Escape");
  await shot("08-terracota");
  await theme("Claro");
  await shot("09-ajustes-claro");
  await key("Escape", "Escape");
  await shot("10-claro");
  await click('aside button[aria-label="Inicio"][aria-pressed="false"]');
  await shot("11-inicio-claro");
  await theme("OLED");
  await key("Escape", "Escape");
  await s(`document.querySelector('aside [data-drop-main="m3"]').click()`);
  await sleep(3000);
  await shot("12-oled-grupo");
  await theme("Grafito");
  await key("Escape", "Escape");
  await click('button[aria-label="Contraer barra lateral"]');
  await shot("13-compacta");
  await click('button[aria-label="Contraer barra lateral"]');
  await s(`document.querySelector('aside [data-drop-main="m2"]').click()`);
  size(900, 600);
  await sleep(1500);
  await shot("14-estrecho");
  size(1366, 728);
  await palette("horizontales");
  await click(".palette button", "horizontales");
  await sleep(1500);
  await shot("15-horizontal");
} finally {
  shell?.close();
  child.kill();
  await sleep(2500);
  try { rmSync(data, { recursive: true, force: true }); } catch {}
}
process.exit(0);
