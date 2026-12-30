// Casos de aceptación de 0.3 contra el .exe de producción: mosaicos, arrastre y persistencia.
// Datos aislados y servidor local; los gestos son de ratón sobre la interfaz real.
// Uso: node tests/e2e-mosaic.mjs
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { connect, PORT, sleep, targets } from "./e2e-cdp.mjs";
import { createRequire } from "node:module";

const { version } = createRequire(import.meta.url)("../package.json");

const EXE = resolve(import.meta.dirname, `../release/Mosaico-${version}/mosaico.exe`);
const SHOTS = process.env.MOSAICO_SHOTS;
const root = mkdtempSync(join(tmpdir(), "mosaico-e2e03-"));
const data = join(root, "data");
mkdirSync(data);

const server = createServer((req, res) => {
  const n = req.url.split("/").pop();
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><meta charset=utf-8><title>C${n}</title><body style="font:20px sans-serif;background:#f4f2ee">
<h1>Conversación ${n}</h1><textarea id=draft></textarea><div style="height:3000px"></div>`);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/c/`;

const N = 15;
const cid = (n) => `c${n}`;
const seed = {
  version: 2,
  workspaces: [
    {
      id: "w1", name: "General", color: "#d97757", icon: "◆", activeTab: "m1",
      tabs: Array.from({ length: N }, (_, i) => ({
        id: `m${i + 1}`, name: null, pinned: false, collapsed: false, activePane: `p${i + 1}`, expandedPane: null,
        root: { type: "pane", id: `p${i + 1}`, tabs: [cid(i + 1)], active: cid(i + 1) },
      })),
    },
    { id: "w2", name: "Universidad", color: "#4d6bfe", icon: "●", activeTab: null, tabs: [] },
  ],
  activeWorkspace: "w1",
  conversations: Object.fromEntries(Array.from({ length: N }, (_, i) => [cid(i + 1), { providerId: "custom-e2e", url: base + (i + 1), title: `C${i + 1}` }])),
  closed: [],
  customProviders: [{ id: "custom-e2e", name: "Local", url: base + "0", color: "#888888" }],
  settings: { defaultProvider: "custom-e2e", favoriteProviders: ["custom-e2e"], suspendAfterMinutes: 0 },
  sidebar: { visible: true, compact: false, width: 236 },
};
writeFileSync(join(data, "state.json"), JSON.stringify(seed));

let child, shell;
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok: !!ok });
  console.log(`${ok ? "OK  " : "FALLA"} ${name}${detail ? `  (${detail})` : ""}`);
}
async function until(fn, ms = 10000) {
  const end = Date.now() + ms;
  let value;
  while (Date.now() < end) {
    try { if ((value = await fn())) return value; } catch {}
    await sleep(120);
  }
  return value;
}
async function launch() {
  child = spawn(EXE, [], {
    env: { ...process.env, MOSAICO_DATA_DIR: data, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT}` },
    stdio: "ignore",
  });
  const target = await until(async () => (await targets()).find((t) => t.url.startsWith("http://tauri.localhost")), 20000);
  shell = await connect(target);
  await until(() => shell.evaluate(`!!document.querySelector('.workbench section, .workbench .home')`));
  // Tamaño fijo (píxeles físicos): el predeterminado cambia de un equipo a otro.
  windows("size", "-W", "1860", "-Ht", "1010");
  await sleep(800);
}
const exited = () => child.exitCode !== null || child.signalCode !== null;
async function close() {
  execFileSync("powershell", ["-NoProfile", "-Command", `[void](Get-Process -Id ${child.pid}).CloseMainWindow()`]);
  await until(exited);
  shell.close();
  await sleep(1500);
}
const windows = (action, ...extra) =>
  execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", resolve(import.meta.dirname, "e2e-windows.ps1"), "-Id", String(child.pid), "-Action", action, ...extra], { encoding: "utf8" });
const nativeViews = () => windows("list").split(/\r?\n/).filter((l) => l.startsWith("Static") && l.includes("visible=True")).length;

// Una conversación recuperada tras cerrarla recibe un id nuevo: la prueba la reconoce por su
// dirección y sigue llamándola por el nombre inicial (c1…c15).
const rawState = () => JSON.parse(readFileSync(join(data, "state.json"), "utf8"));
const aliases = () =>
  Object.entries(rawState().conversations).filter(([id]) => id.startsWith("c-")).map(([id, c]) => [id, `c${c.url.split("/").pop()}`]);
const state = () => JSON.parse(aliases().reduce((text, [id, alias]) => text.replaceAll(`"${id}"`, `"${alias}"`), JSON.stringify(rawState())));
const s = (expr) =>
  shell.evaluate(aliases().reduce((text, [id, alias]) => text.replace(new RegExp(`(data-(?:tab|drop-conv)=\\\\?")${alias}(?![0-9])`, "g"), `$1${id}`), expr));
const workspace = (i = 0) => state().workspaces[i];
const panesOf = (n) => (n.type === "pane" ? [n] : [...panesOf(n.a), ...panesOf(n.b)]);
const idsOf = (tab) => panesOf(tab.root).flatMap((p) => p.tabs);
const tabOf = (id) => state().workspaces.flatMap((w) => w.tabs).find((t) => idsOf(t).includes(id));
const paneOf = (id) => panesOf(tabOf(id).root).find((p) => p.tabs.includes(id));
const shape = (n) => (n.type === "pane" ? n.tabs.join("+") : [n.dir, shape(n.a), shape(n.b)]);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const allIds = () => state().workspaces.flatMap((w) => w.tabs.flatMap(idsOf)).sort();
/** Sin lo que cambia solo al mirar (marcas de tiempo, número de revisión). */
const structure = () => JSON.stringify(state().workspaces);
const saved = () => sleep(900);

const rect = (selector) =>
  s(`(()=>{const e=document.querySelector(${JSON.stringify(selector)});if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
const at = async (selector, fx = 0.5, fy = 0.5) => {
  const r = await until(() => rect(selector));
  if (!r) throw new Error(`no existe ${selector}`);
  return { x: r.x + r.w * fx, y: r.y + r.h * fy };
};
const mouse = (type, p, buttons) => shell.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", buttons, clickCount: 1 });
async function press(from) {
  await mouse("mouseMoved", from, 0);
  await mouse("mousePressed", from, 1);
}
async function glide(from, to, steps = 6) {
  for (let i = 1; i <= steps; i++) await mouse("mouseMoved", { x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }, 1);
}
/** Arrastre completo. `to` se evalúa con el arrastre ya empezado (hay destinos que aparecen entonces). */
async function drag(from, to, { hold = 0, before, via } = {}) {
  await press(from);
  const nudge = { x: from.x + 10, y: from.y + 10 };
  await glide(from, nudge, 2);
  // Parada intermedia para los destinos que se despliegan al detenerse encima.
  let last = nudge;
  if (via) {
    last = await at(via);
    await glide(nudge, last);
    await sleep(800);
  }
  const end = typeof to === "function" ? await to() : to;
  await glide(last, end);
  await sleep(250 + hold);
  await before?.(end);
  await mouse("mouseReleased", end, 0);
  await saved();
}
/** Los dos puntos se toman antes: así ninguna fila se desplaza entre medir y pulsar. */
const row = (n, fx = 0.4, fy = 0.5) => at(`aside [data-tab="c${n}"]`, fx, fy);
const head = (mainId, fx = 0.4, fy = 0.5) => at(`aside [data-drop-main="${mainId}"]`, fx, fy);
const zone = (paneId, fx, fy) => at(`section[data-pane="${paneId}"] .content`, fx, fy);
const click = async (p) => { await press(p); await mouse("mouseReleased", p, 0); await sleep(350); };
/** Arrastre entre dos filas: se desplazan a la vista antes de medir ninguna. */
const dragRows = async (from, to) => {
  await from();
  await to();
  await drag(await from(), await to());
};
const combine = (n, onto) => dragRows(() => row(n), () => row(onto));
const key = (k, code, mods = {}) => s(`document.body.dispatchEvent(new KeyboardEvent('keydown',${JSON.stringify({ key: k, code, bubbles: true, ...mods })}))`);
async function shot(name) {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  const r = await shell.send("Page.captureScreenshot", { format: "png" });
  writeFileSync(join(SHOTS, `${name}.png`), Buffer.from(r.data, "base64"));
}

/** Cada página lleva una marca y texto sin enviar: si se recreara su WebView, se perderían. */
const pages = async () => (await targets()).filter((t) => t.type === "page" && t.url.startsWith(base));
const marks = new Map();
async function mark() {
  for (const t of await pages()) {
    const c = await connect(t);
    const n = t.url.split("/").pop();
    await c.evaluate(`window.__marca='m${n}';document.querySelector('#draft').value='borrador ${n}';scrollTo(0,${40 + Number(n)})`);
    marks.set(t.id, n);
    c.close();
  }
}
async function survivors() {
  const list = await pages();
  let intact = 0;
  for (const t of list) {
    const n = marks.get(t.id);
    if (n === undefined) continue;
    const c = await connect(t);
    if (await c.evaluate(`window.__marca==='m${n}' && document.querySelector('#draft').value==='borrador ${n}' && Math.round(scrollY)===${40 + Number(n)}`)) intact++;
    c.close();
  }
  return { intact, total: marks.size, open: list.length };
}

const timings = {};
async function timeSwitch(label, mainId, views) {
  const start = performance.now();
  await s(`document.querySelector('aside [data-drop-main="${mainId}"]').click()`);
  await until(() => s(`document.querySelectorAll('.workbench section').length===${views}`));
  (timings[label] ??= []).push(performance.now() - start);
}

try {
  await launch();
  const everyId = Array.from({ length: N }, (_, i) => cid(i + 1)).sort();
  check("1. quince conversaciones independientes", await until(() => s(`document.querySelectorAll('aside [data-drop-main]').length===15`)));
  for (let n = 1; n <= N; n++) await s(`document.querySelector('aside [data-tab="c${n}"]').click()`), await sleep(350);
  check("1. las quince cargan su página", await until(async () => (await pages()).length === N, 30000), String((await pages()).length));
  await sleep(1000);
  await mark();

  // 2. Cuatro en cuadrícula.
  await combine(2, 1);
  check("2. arrastrar una pestaña sobre otra crea un mosaico", same(shape(tabOf("c1").root), ["row", "c1", "c2"]), JSON.stringify(shape(tabOf("c1").root)));
  const dev = tabOf("c1").id;
  await drag(await row(3), await zone(paneOf("c1").id, 0.5, 0.82), {
    before: async () => {
      check("previsualización exacta antes de soltar", await s(`document.querySelectorAll('.preview').length===3 && document.querySelectorAll('.preview.moved').length===1`));
      await shot("01-arrastre-dividir");
    },
  });
  await drag(await row(4), await zone(paneOf("c2").id, 0.5, 0.82));
  const square = ["row", ["column", "c1", "c3"], ["column", "c2", "c4"]];
  check("2. cuadrícula 2x2", same(shape(tabOf("c1").root), square), JSON.stringify(shape(tabOf("c1").root)));
  check("2. cuatro vistas web a la vez", await until(() => nativeViews() === 4), String(nativeViews()));
  await shot("02-mosaico-2x2");

  // 3. Tres asimétricas y 4. dos columnas.
  await combine(6, 5);
  const server3 = tabOf("c5").id;
  await s(`document.querySelector('aside [data-drop-main="${server3}"]').click()`);
  await sleep(500);
  await drag(await row(7), await zone(paneOf("c6").id, 0.5, 0.82));
  const asym = ["row", "c5", ["column", "c6", "c7"]];
  check("3. una grande y dos a la derecha", same(shape(tabOf("c5").root), asym), JSON.stringify(shape(tabOf("c5").root)));
  await combine(9, 8);
  const uni = tabOf("c8").id;
  check("4. dos columnas", same(shape(tabOf("c8").root), ["row", "c8", "c9"]));
  check("5. seis quedan independientes", workspace().tabs.filter((t) => idsOf(t).length === 1).length === 6 && workspace().tabs.length === 9, `${workspace().tabs.length} pestañas principales`);

  // Nombres.
  for (const [id, name] of [[dev, "Desarrollo"], [server3, "Servidor"], [uni, "Universidad"]]) {
    await s(`document.querySelector('aside [data-drop-main="${id}"]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
    await until(() => s(`!!document.querySelector('aside .tab input')`));
    await s(`(()=>{const i=document.querySelector('aside .tab input');i.value=${JSON.stringify(name)};i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()`);
    await sleep(300);
  }
  await saved();
  check("los mosaicos se pueden renombrar", ["Desarrollo", "Servidor", "Universidad"].every((n) => workspace().tabs.some((t) => t.name === n)));
  await shot("03-organizacion");

  // 6. Alternar repetidamente.
  const before6 = structure().replace(/"activeTab":"[^"]*"/g, "").replace(/"activePane":"[^"]*"/g, "");
  for (let i = 0; i < 6; i++) {
    await timeSwitch("2x2 (4 vistas)", dev, 4);
    await timeSwitch("asimétrico (3 vistas)", server3, 3);
    await timeSwitch("columnas (2 vistas)", uni, 2);
  }
  await timeSwitch("2x2 (4 vistas)", dev, 4);
  for (let i = 0; i < 12; i++) await key("Tab", "Tab", { ctrlKey: true }), await sleep(120);
  await saved();
  check("6. alternar no altera ninguna distribución", structure().replace(/"activeTab":"[^"]*"/g, "").replace(/"activePane":"[^"]*"/g, "") === before6);
  await timeSwitch("2x2 (4 vistas)", dev, 4);
  check("6. vuelven sus cuatro vistas", await until(() => nativeViews() === 4));

  // Seleccionar una conversación del mosaico: activa su panel sin tocar la forma.
  await s(`document.querySelector('aside [data-drop-conv="c4"]').click()`);
  await saved();
  check("abrir una conversación del mosaico la enfoca sin modificarlo", tabOf("c4").activePane === paneOf("c4").id && same(shape(tabOf("c4").root), square));

  // 7. Varias pestañas internas.
  await drag(await row(10), await zone(paneOf("c1").id, 0.5, 0.5));
  await drag(await row(11), await zone(paneOf("c1").id, 0.5, 0.5));
  check("7. varias pestañas dentro de un panel", same(paneOf("c1").tabs, ["c1", "c10", "c11"]), paneOf("c1").tabs.join());
  check("7. la barra interna aparece solo donde hace falta", await s(`document.querySelectorAll('.workbench .tabstrip').length===1`));
  await shot("04-pestanas-internas");

  // 12. Intercambiar paneles arrastrando su cabecera.
  const [p1, p4] = [paneOf("c1").id, paneOf("c4").id];
  await drag(await at(`section[data-pane="${p1}"] .grip`), await at(`section[data-pane="${p4}"] header`, 0.5, 0.5));
  check("12. intercambiar dos paneles con sus pestañas", same(shape(tabOf("c2").root), ["row", ["column", "c4", "c3"], ["column", "c2", "c1+c10+c11"]]), JSON.stringify(shape(tabOf("c2").root)));
  // El contenido (no el panel) cambió de sitio: ahora las pestañas están en el otro.
  await drag(await at(`section[data-pane="${p4}"] .grip`), await at(`section[data-pane="${p1}"] header`, 0.5, 0.5));
  check("12. y deshacer el intercambio", same(paneOf("c1").tabs, ["c1", "c10", "c11"]) && shape(tabOf("c2").root)[1][1] === "c1+c10+c11");

  // 8. Extraer una pestaña interna hacia la barra lateral.
  await row(12);
  await drag(await at(`section [data-tab="c11"]`), await row(12, 0.4, 0.12));
  check("8. extraer como pestaña principal", idsOf(tabOf("c11")).length === 1 && idsOf(tabOf("c1")).length === 5);

  // Pestañas por panel: botón propio y la cabecera de otro panel como destino.
  check("cada panel con conversación ofrece «+»", await s(`[...document.querySelectorAll('.workbench section')].every(x=>x.querySelector('header [aria-label="Nueva pestaña en este panel"]'))`));
  await s(`document.querySelector('aside [data-drop-main="${dev}"]').click()`);
  await sleep(500);
  const [home, other] = [paneOf("c1").id, paneOf("c2").id];
  await drag(await at(`section [data-tab="c10"]`), await at(`section[data-pane="${other}"] header`, 0.5, 0.5));
  check("soltar una pestaña en otra cabecera la mueve a ese grupo", same(paneOf("c10").tabs, ["c2", "c10"]) && paneOf("c10").id === other, paneOf("c10").tabs.join());
  await drag(await at(`section [data-tab="c10"]`), await at(`section[data-pane="${home}"] header`, 0.5, 0.5));
  check("y puede volver a su panel", same(paneOf("c1").tabs, ["c1", "c10"]), paneOf("c1").tabs.join());

  // 11. Quinta región fuera de un 2x2.
  await s(`document.querySelector('aside [data-drop-main="${dev}"]').click()`);
  await sleep(500);
  const area = await rect(".workbench");
  const inner = shape(tabOf("c1").root);
  await drag(await row(11), { x: area.x + area.w - 8, y: area.y + area.h / 2 });
  check("11. columna nueva junto a todo el 2x2", same(shape(tabOf("c1").root), ["row", inner, "c11"]), JSON.stringify(shape(tabOf("c1").root)));
  await shot("05-quinta-columna");

  // 9. Mover entre mosaicos, eligiendo el destino con la previsualización al detenerse.
  const from = await at(`aside [data-drop-conv="c4"]`, 0.4, 0.5);
  const over = await head(uni, 0.4, 0.5);
  await press(from);
  await glide(from, over);
  await sleep(1300);
  check("al detenerse sobre una pestaña principal muestra su contenido", await until(() => s(`!!document.querySelector('section[data-pane="${paneOf("c8").id}"]')`)));
  const drop = await zone(paneOf("c9").id, 0.5, 0.82);
  await glide({ x: over.x + 200, y: over.y }, drop);
  await sleep(300);
  await shot("06-arrastre-otro-mosaico");
  await mouse("mouseReleased", drop, 0);
  await saved();
  check("9. conversación movida de un mosaico a otro", same(shape(tabOf("c4").root), ["row", "c8", ["column", "c9", "c4"]]), JSON.stringify(shape(tabOf("c4").root)));
  check("9. el panel que quedó vacío desaparece", idsOf(tabOf("c1")).length === 5 && panesOf(tabOf("c1").root).every((p) => p.tabs.length));

  // 16. Cancelar.
  const before16 = structure();
  await row(12);
  await head(server3);
  const start = await row(12);
  const onto = await head(server3);
  await press(start);
  await glide(start, onto);
  await sleep(300);
  await shell.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 });
  await sleep(300);
  const cleared = await s(`!document.querySelector('.ghost') && !document.querySelector('.preview')`);
  await mouse("mouseReleased", onto, 0);
  await saved();
  check("16. Escape cancela sin cambios", cleared && structure() === before16);
  // La cabecera de la barra lateral no es destino de nada.
  await row(12);
  await drag(await row(12), { x: 120, y: 14 });
  check("16. soltar fuera no cambia nada", structure() === before16);

  // 13. Desagrupar (menú nativo del mosaico).
  const count = workspace().tabs.length;
  await s(`document.querySelector('aside [data-drop-main="${uni}"]').click()`);
  await sleep(300);
  await key("k", "KeyK", { ctrlKey: true });
  await until(() => s(`!!document.querySelector('.palette input')`));
  await s(`(()=>{const i=document.querySelector('.palette input');i.value='Desagrupar';i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  await sleep(300);
  await s(`[...document.querySelectorAll('.palette button')].find(b=>b.textContent.includes('Desagrupar')).click()`);
  await sleep(900);
  check("13. desagrupar no cierra nada", await until(() => workspace().tabs.length === count + 2) && same(allIds(), everyId), `${count} -> ${workspace().tabs.length}`);

  // 10. Combinar dos mosaicos conservando sus distribuciones.
  const left = shape(tabOf("c1").root);
  const right = shape(tabOf("c5").root);
  // Con las dos distribuciones no caben al lado ni apiladas (mínimo 280x190 por panel).
  const untouched = structure();
  await dragRows(() => head(server3), () => head(dev));
  const now = structure();
  const d = [...now].findIndex((ch, k) => ch !== untouched[k]);
  check("10. si no caben se rechaza sin cambiar nada", now === untouched, d < 0 ? "" : `${untouched.slice(d - 60, d + 50)} >>> ${now.slice(d - 60, d + 50)}`);
  windows("size", "-W", "1920", "-Ht", "1100");
  await sleep(1200);
  await dragRows(() => head(server3), () => head(dev));
  const merged = tabOf("c1").root;
  // A la derecha si cabe; si no, debajo. Cada mitad conserva su árbol.
  check("10. dos mosaicos combinados conservan su forma", same(shape(merged).slice(1), [left, right]), JSON.stringify(shape(merged)));
  await shot("07-mosaicos-combinados");

  // 14. Cerrar un mosaico entero y recuperarlo.
  const whole = shape(tabOf("c1").root);
  await s(`document.querySelector('aside [data-drop-main="${dev}"] .x').click()`);
  await saved();
  check("14. cerrar el mosaico", !tabOf("c1") && !tabOf("c5"));
  await key("T", "KeyT", { ctrlKey: true, shiftKey: true });
  await saved();
  check("14. recuperarlo con su distribución y nombre", !!tabOf("c1") && same(shape(tabOf("c1").root), whole) && tabOf("c1").name === "Desarrollo");
  // Cerrar destruye las páginas: se marcan las nuevas instancias.
  await s(`document.querySelector('aside [data-drop-main="${tabOf("c1").id}"]').click()`);
  for (const n of [10]) await s(`document.querySelector('aside [data-drop-conv="c${n}"]').click()`), await sleep(400);
  await s(`document.querySelector('aside [data-drop-conv="c1"]').click()`);
  await sleep(2500);
  marks.clear();
  await mark();
  const marked = marks.size;

  // 15. Entre espacios.
  await drag(await at(`aside [data-drop-conv="c10"]`), () => at(`[data-drop-workspace="w2"]`), { via: "[data-drop-switcher]" });
  check("15. conversación movida a otro espacio", same(idsOf(workspace(1).tabs[0] ?? { root: { type: "pane", tabs: [] } }), ["c10"]), JSON.stringify([state().workspaces.map((w) => [w.id, w.tabs.map(idsOf)]), await s(`[...document.querySelectorAll('[data-drop-workspace]')].map(e=>e.dataset.dropWorkspace).join()`)]));
  await drag(await at(`aside [data-drop-conv="c11"]`), () => at(`[data-drop-workspace="w2"]`), { via: "[data-drop-switcher]" });
  check("15. el espacio de destino recibe cada una como pestaña", workspace(1).tabs.length === 2);

  // 19. Nada de lo anterior recreó las vistas que seguían abiertas.
  const alive = await survivors();
  check("19. mover no recrea las vistas web (marca, texto y scroll intactos)", alive.total === marked && alive.intact === marked && marked >= 6, `${alive.intact}/${marked}`);
  check("20. ni duplicadas ni perdidas", same(allIds(), everyId) && new Set(allIds()).size === N);

  // 22. Ventana pequeña y muy grande.
  await s(`document.querySelector('aside [data-drop-main="${tabOf("c1").id}"]').click()`);
  windows("size", "-W", "900", "-Ht", "600");
  await sleep(1500);
  // Por debajo del mínimo los paneles se encogen en proporción: ninguno se sale ni se solapa.
  check("22. ventana pequeña: todos los paneles dentro y sin solaparse", await s(`(()=>{const w=document.querySelector('.workbench').getBoundingClientRect();const r=[...document.querySelectorAll('.workbench section')].map(x=>x.getBoundingClientRect());return r.length===6&&r.every((a,i)=>a.width>0&&a.height>0&&a.right<=w.right+1&&a.bottom<=w.bottom+1&&r.every((b,j)=>i===j||a.right<=b.left+1||b.right<=a.left+1||a.bottom<=b.top+1||b.bottom<=a.top+1))})()`));
  await shot("08-ventana-pequena");
  windows("size", "-W", "1920", "-Ht", "1040");
  await sleep(1200);
  check("22. ventana grande: las vistas llenan la superficie", await s(`(()=>{const w=document.querySelector('.workbench').getBoundingClientRect();return Math.max(...[...document.querySelectorAll('.workbench section')].map(x=>x.getBoundingClientRect().right))>=w.right-2})()`));
  windows("size", "-W", "1860", "-Ht", "1010");
  await sleep(800);

  // Cambiar el tamaño de los paneles.
  const times = [];
  const bar = await at(".splitter.row");
  await press(bar);
  for (let i = 1; i <= 20; i++) {
    const t = performance.now();
    await mouse("mouseMoved", { x: bar.x + i * 4, y: bar.y }, 1);
    await s(`new Promise(r=>requestAnimationFrame(()=>r(true)))`);
    times.push(performance.now() - t);
  }
  await mouse("mouseReleased", { x: bar.x + 80, y: bar.y }, 0);
  times.sort((a, b) => a - b);

  // 17. Reinicio.
  await saved();
  const shapes = () => state().workspaces.map((w) => w.tabs.map((t) => [t.name, t.pinned, shape(t.root)]));
  const before17 = shapes();
  await close();
  await launch();
  await sleep(1500);
  check("17. al reiniciar se recuperan todas las distribuciones", same(shapes(), before17) && same(allIds(), everyId));
  check("17. carga diferida: solo las vistas visibles", await until(async () => (await pages()).length === panesOf(workspace().tabs.find((t) => t.id === workspace().activeTab).root).length), String((await pages()).length));

  // 21. Un mosaico que se queda con una sola conversación.
  const mosaic = workspace().tabs.find((t) => idsOf(t).length > 1);
  for (const id of idsOf(mosaic).slice(1)) await s(`document.querySelector('aside [data-drop-conv="${id}"] .x').click()`), await sleep(400);
  await saved();
  const last = workspace().tabs.find((t) => t.id === mosaic.id);
  check("21. con una sola vuelve a ser una pestaña individual", last && idsOf(last).length === 1 && last.name === null && (await s(`!document.querySelector('aside [data-drop-conv]') && document.querySelectorAll('.workbench .splitter').length===0`)));

  // 23. Arrastrar desde los accesos rápidos: la conversación nace en el destino.
  const quick = () => at(`[data-drop-quick="custom-e2e"]`);
  // Las nuevas comparten dirección: aquí se cuentan los ids reales, sin alias.
  const realIds = () => rawState().workspaces.flatMap((w) => w.tabs.flatMap(idsOf)).sort();
  const fresh = (before) => realIds().filter((id) => !before.includes(id));
  const tabWith = (id) => rawState().workspaces.flatMap((w) => w.tabs.map((t) => [w.id, t])).find(([, t]) => idsOf(t).includes(id));
  const single = () => state().workspaces[0].tabs.filter((t) => idsOf(t).length === 1);
  await s(`document.querySelector('aside [data-drop-main="${mosaic.id}"]').click()`);
  await sleep(500);

  let had = realIds();
  await drag(await quick(), await head(single().at(-1).id));
  let added = fresh(had);
  check("23. acceso rápido sobre una pestaña: crea una sola conversación y las agrupa", added.length === 1 && idsOf(tabWith(added[0])[1]).length === 2, JSON.stringify(added));

  const target = tabWith(added[0])[1];
  await sleep(800);
  had = realIds();
  await drag(await quick(), await zone(panesOf(target.root)[0].id, 0.5, 0.5));
  added = fresh(had);
  check("23. acceso rápido al centro de un panel: pestaña interna en ese panel", added.length === 1 && panesOf(tabWith(added[0])[1].root).find((p) => p.tabs.includes(added[0])).id === panesOf(target.root)[0].id && panesOf(tabWith(added[0])[1].root)[0].tabs.length === 2, JSON.stringify(added));

  await sleep(800);
  had = realIds();
  await drag(await quick(), () => at(`[data-drop-workspace="w2"]`), { via: "[data-drop-switcher]" });
  added = fresh(had);
  check("23. acceso rápido a otro espacio", added.length === 1 && tabWith(added[0])?.[0] === "w2", JSON.stringify(added));

  await sleep(500);
  had = realIds();
  await drag(await quick(), await zone(panesOf(target.root)[0].id, 0.5, 0.5), { before: () => key("Escape", "Escape") });
  check("23. Esc cancela sin crear nada", fresh(had).length === 0 && (await s(`!document.querySelector('.preview')`)), JSON.stringify(fresh(had)));
  await close();

  // 18. Migración de una distribución dividida de 0.2.
  rmSync(data, { recursive: true, force: true });
  mkdirSync(data);
  const old = {
    version: 1, revision: 2, activeWorkspace: "w1",
    workspaces: [{ id: "w1", name: "General", color: "#d97757", icon: "◆", activePane: "a", expandedPane: null,
      root: { type: "split", id: "s", dir: "row", ratio: 0.65, a: { type: "pane", id: "a", tabs: ["t1", "t2"], active: "t2" }, b: { type: "pane", id: "b", tabs: ["t3"], active: "t3" } } }],
    tabs: Object.fromEntries([1, 2, 3].map((n) => [`t${n}`, { providerId: "custom-e2e", url: base + n, title: `C${n}`, pinned: false, zoom: 1 }])),
    customProviders: seed.customProviders,
  };
  writeFileSync(join(data, "state.json"), JSON.stringify(old));
  await launch();
  await until(() => state().version === 2);
  check("18. 0.2 dividido se abre como un mosaico igual", same(shape(tabOf("t1").root), ["row", "t1+t2", "t3"]) && tabOf("t1").root.ratio === 0.65);
  check("18. con copia del estado anterior", existsSync(join(data, "state.rev2.json")) && JSON.parse(readFileSync(join(data, "state.rev2.json"), "utf8")).version === 1);
  const once = structure();
  await close();
  await launch();
  await sleep(1500);
  check("18. la migración es idempotente", structure() === once);
  await close();

  // Referencias rotas: se repara conservando antes el archivo original.
  const broken = state();
  broken.workspaces[0].tabs[0].root.a.tabs.push("fantasma");
  writeFileSync(join(data, "state.json"), JSON.stringify(broken));
  await launch();
  const { readdirSync } = await import("node:fs");
  check("estado dañado: se repara y se conserva el original", await until(() => readdirSync(data).some((f) => f.startsWith("state.preserved-")) && !JSON.stringify(state()).includes("fantasma")));
  await close();

  const mean = (list) => (list.reduce((a, b) => a + b, 0) / list.length).toFixed(0);
  console.log("\nMediciones (ms, media):");
  for (const [label, list] of Object.entries(timings)) console.log(`  cambiar a ${label}: ${mean(list)}`);
  console.log(`  un paso al redimensionar (mediana / p90): ${times[10].toFixed(0)} / ${times[18].toFixed(0)}`);
} catch (error) {
  check("la prueba se completó", false, error.stack);
  await shot("fallo");
} finally {
  shell?.close();
  if (child && !exited()) child.kill();
  server.close();
  await sleep(1500);
  try { rmSync(root, { recursive: true, force: true }); } catch {}
  const failed = results.filter((r) => !r.ok).length;
  console.log(`\n${results.length - failed}/${results.length} comprobaciones correctas`);
  process.exit(failed ? 1 : 0);
}
