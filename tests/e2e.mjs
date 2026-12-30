// Prueba de extremo a extremo contra el .exe de producción, con datos aislados y un
// servidor local. No usa cuentas ni servicios externos.  Uso: node tests/e2e.mjs
import { spawn, execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { connect, PORT, sleep, targets } from "./e2e-cdp.mjs";
import { createRequire } from "node:module";

const { version } = createRequire(import.meta.url)("../package.json");

const EXE = resolve(import.meta.dirname, `../release/Mosaico-${version}/mosaico.exe`);
const root = mkdtempSync(join(tmpdir(), "mosaico-e2e-"));
const data = join(root, "data");
const downloads = join(root, "descargas");
mkdirSync(data);
mkdirSync(downloads);

// Sustituto de claude.exe: imprime direcciones como `claude remote-control` y se queda en marcha.
const fakeClaude = join(root, "claude-falso.cmd");
writeFileSync(fakeClaude, [
  "@echo off",
  "echo https://claude.ai/code?environment=env_01E2E",
  "echo https://claude.ai/code/session_01E2E?from=cli",
  "ping -n 61 127.0.0.1 >nul",
].join("\r\n"));
const fakeRunning = () => execFileSync("powershell", ["-NoProfile", "-Command",
  "@(Get-CimInstance Win32_Process -Filter \"Name='PING.EXE'\" | Where-Object CommandLine -match '-n 61 ').Count"]).toString().trim();

const PAGE = `<!doctype html><meta charset=utf-8><title>Prueba Mosaico</title><link rel=icon href=/icon.svg>
<a id=blank href=/otra target=_blank>otra</a> <a id=file href=/archivo>archivo</a>
<button id=pop onclick="window.open('/popup','p','width=400,height=300')">popup</button>
<textarea id=draft></textarea>
<script>addEventListener('message',e=>window.popupReply=e.data)</script>`;

const server = createServer((req, res) => {
  const send = (type, body, extra = {}) => { res.writeHead(200, { "content-type": type, ...extra }); res.end(body); };
  if (req.url === "/icon.svg") return send("image/svg+xml", '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="red"/></svg>');
  if (req.url === "/archivo") return send("application/octet-stream", "contenido", { "content-disposition": 'attachment; filename="prueba.txt"' });
  if (req.url === "/popup") return send("text/html", "<title>Popup</title><script>opener&&opener.postMessage('opener-ok','*')</script>");
  if (req.url === "/otra") return send("text/html", "<title>Otra pagina</title>otra");
  send("text/html; charset=utf-8", PAGE);
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;

const pane = { type: "pane", id: "p1", tabs: ["t1"], active: "t1" };
const seed = {
  version: 1,
  workspaces: [{ id: "w1", name: "General", color: "#d97757", icon: "◆", root: pane, activePane: "p1", expandedPane: null }],
  activeWorkspace: "w1",
  tabs: { t1: { url: base, providerId: "custom-e2e", title: "", pinned: false, zoom: 1 } },
  customProviders: [{ id: "custom-e2e", name: "Local", url: base, color: "#888888" }],
  settings: { downloadMode: "folder", downloadDir: downloads, defaultProvider: "custom-e2e", remoteFolder: downloads, favoriteProviders: ["custom-e2e", "claude-code"] },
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
    await sleep(150);
  }
  return value;
}
async function launch() {
  child = spawn(EXE, [], {
    env: {
      ...process.env, MOSAICO_DATA_DIR: data, MOSAICO_CLAUDE: fakeClaude,
      // La prueba no sale a Internet: claude.ai no resuelve.
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${PORT} --host-resolver-rules="MAP claude.ai ~NOTFOUND"`,
    },
    stdio: "ignore",
  });
  const target = await until(async () => (await targets()).find((t) => t.url.startsWith("http://tauri.localhost")), 20000);
  shell = await connect(target);
  await until(() => shell.evaluate(`!!document.querySelector('.workbench section, .workbench .home')`));
}
const exited = () => child.exitCode !== null || child.signalCode !== null;
async function kill() {
  shell?.close();
  child.kill();
  await until(exited);
  await sleep(1500);
}
const page = async (match) => {
  const t = await until(async () => (await targets()).find((t) => t.type === "page" && match(t.url)));
  return t ? connect(t) : null;
};
const local = () => page((u) => u === base);
const s = (expr) => shell.evaluate(expr);
const invoke = (cmd, args = {}) => s(`window.__TAURI_INTERNALS__.invoke(${JSON.stringify(cmd)}, ${JSON.stringify(args)})`);
const click = (selector, text = "") =>
  s(`(()=>{const e=[...document.querySelectorAll(${JSON.stringify(selector)})].find(e=>!${JSON.stringify(text)}||e.textContent.includes(${JSON.stringify(text)})||e.title===${JSON.stringify(text)});e?.click();return !!e})()`);
const tabTitles = () => s(`[...document.querySelectorAll('.tab')].map(t=>t.getAttribute('aria-label'))`);
const key = (k, code, mods = {}) => s(`document.body.dispatchEvent(new KeyboardEvent('keydown',${JSON.stringify({ key: k, code, bubbles: true, ...mods })}))`);
const escape = async () => { await key("Escape", "Escape"); await sleep(300); };
const type = (selector, value) => s(`(()=>{const i=document.querySelector(${JSON.stringify(selector)});i.value=${JSON.stringify(value)};i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
const sections = () => s(`document.querySelectorAll('.workbench section').length`);
async function palette(label) {
  await key("k", "KeyK", { ctrlKey: true });
  await until(() => s(`!!document.querySelector('.palette input')`));
  await type(".palette input", label);
  await sleep(200);
  await click(".palette button", label);
}
async function settings(section) {
  await key(",", "Comma", { ctrlKey: true });
  await until(() => s(`!!document.querySelector('.screen')`));
  await click(".screen nav button", section);
  await sleep(300);
}
const state = () => JSON.parse(readFileSync(join(data, "state.json"), "utf8"));
const rect = (selector, index = 0) =>
  s(`(()=>{const r=document.querySelectorAll(${JSON.stringify(selector)})[${index}].getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}})()`);
async function mouseDrag(from, to) {
  const ev = (type, p, buttons) => shell.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", buttons, clickCount: 1 });
  await ev("mouseMoved", from, 0);
  await ev("mousePressed", from, 1);
  for (let i = 1; i <= 8; i++) await ev("mouseMoved", { x: from.x + ((to.x - from.x) * i) / 8, y: from.y + ((to.y - from.y) * i) / 8 }, 1);
  await ev("mouseReleased", to, 0);
  await sleep(500);
}
const windowCommand = (action, ...extra) =>
  execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", resolve(import.meta.dirname, "e2e-windows.ps1"), "-Id", String(child.pid), "-Action", action, ...extra], { encoding: "utf8" });

/** Ventanas anfitrionas visibles, en orden de superposición (la primera está arriba). */
function nativeWindows() {
  const out = execFileSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", resolve(import.meta.dirname, "e2e-windows.ps1"), "-Id", String(child.pid)], { encoding: "utf8" });
  return out.trim().split(/\r?\n/).filter(Boolean).map((l) => ({ cls: l.split(" ")[0], visible: l.includes("visible=True") }));
}

try {
  await launch();
  let web = await local();
  check("restaura la sesión guardada y carga la página", web);
  check("título automático de la pestaña", await until(async () => (await tabTitles()).includes("Prueba Mosaico")));
  check("icono del sitio como data URL", await until(() => s(`document.querySelector('.tab img')?.src.startsWith('data:image/png')`)));
  const windows = nativeWindows();
  // MosaicoSnap es la zona invisible del botón maximizar; lo siguiente debe ser la página.
  const views = windows.filter((w) => w.cls !== "MosaicoSnap");
  check("la página queda por encima de la interfaz", views[0]?.cls === "Static" && views[0]?.visible, windows.map((w) => w.cls).join(" > "));

  check("cerrar el menú anterior está permitido (abrir un segundo menú)", await s(`window.__TAURI_INTERNALS__.invoke('plugin:resources|close',{rid:999999}).then(()=>true,(e)=>!String(e).includes('ACL'))`));
  check("la página externa no tiene IPC de Tauri", await web.evaluate(`typeof window.__TAURI_INTERNALS__==='undefined' && typeof window.__TAURI__==='undefined'`));
  check("la interfaz no puede invocar comandos fuera de la lista",
    await s(`window.__TAURI_INTERNALS__.invoke('plugin:window|destroy',{label:'main'}).then(()=>false,()=>true)`));
  check("navegar a file: se rechaza", await s(`window.__TAURI_INTERNALS__.invoke('view_navigate',{id:'t1',url:'file:///C:/Windows/win.ini'}).then(()=>false,()=>true)`));

  await web.evaluate(`document.cookie='sesion=abc; max-age=3600'; localStorage.setItem('clave','valor');
    new Promise(r=>{const o=indexedDB.open('db',1);o.onupgradeneeded=()=>o.result.createObjectStore('s');o.onsuccess=()=>{const t=o.result.transaction('s','readwrite');t.objectStore('s').put('idb-ok','k');t.oncomplete=()=>r(true)}})`);

  await web.evaluate(`document.querySelector('#pop').click()`);
  check("popup real que conserva window.opener", await until(() => web.evaluate(`window.popupReply==='opener-ok'`)));
  const popup = (await targets()).find((t) => t.url.endsWith("/popup"));
  if (popup) { const c = await connect(popup); await c.send("Page.close").catch(() => {}); c.close(); }

  await web.evaluate(`document.querySelector('#blank').click()`);
  check("enlace target=_blank abre una pestaña interna", await until(async () => (await tabTitles()).includes("Otra pagina")));
  await s(`[...document.querySelectorAll('.tab')].find(t=>t.getAttribute('aria-label')==='Otra pagina').querySelector('.x').click()`);
  check("cerrar pestaña", await until(async () => (await tabTitles()).length === 1));
  await s(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'T',code:'KeyT',ctrlKey:true,shiftKey:true,bubbles:true}))`);
  check("reabrir pestaña cerrada", await until(async () => (await tabTitles()).includes("Otra pagina")), (await tabTitles()).join(" | "));
  await s(`[...document.querySelectorAll('.tab')].find(t=>t.getAttribute('aria-label')==='Prueba Mosaico').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',code:'Enter',bubbles:true}))`);
  await sleep(600);
  web = await local();

  await web.evaluate(`document.querySelector('#file').click()`);
  check("descarga en la carpeta elegida", await until(() => existsSync(join(downloads, "prueba.txt"))));
  // Recarga: sin ella, el motor pide permiso para "descargar varios archivos".
  await web.send("Page.reload");
  await sleep(1000);
  await web.evaluate(`document.querySelector('#file').click()`);
  check("una segunda descarga no sobrescribe", await until(() => existsSync(join(downloads, "prueba (2).txt"))), readdirSync(downloads).join(", "));

  check("copia del estado anterior antes de actualizarlo", await until(() => existsSync(join(data, "state.rev1.json"))));

  const active = () => { const w = state().workspaces[0]; return w.tabs.find((t) => t.id === w.activeTab); };
  await web.send("Page.navigate", { url: base + "otra" });
  check("historial: se activa Atrás", await until(() => s(`!document.querySelector('section button[title="Atrás"]').disabled`)));
  await click('section button[title="Atrás"]');
  check("Atrás vuelve a la página anterior", await until(async () => (await web.evaluate("location.pathname")) === "/"));
  await invoke("view_action", { id: "t1", action: "zoomIn" });
  check("zoom por pestaña guardado", await until(() => state().conversations.t1.zoom > 1.05), String(state().conversations.t1.zoom));
  await invoke("view_action", { id: "t1", action: "zoomReset" });

  check("la cabecera muestra el origen", await s(`document.querySelector('.origin')?.textContent.includes('127.0.0.1')`));
  await click(".origin");
  check("la dirección completa se puede ver", await until(() => s(`document.querySelector('section header form input')?.value.startsWith('http://127.0.0.1')`)));
  await s(`document.querySelector('section header form input').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))`);
  check("Escape vuelve a la cabecera normal", await until(() => s(`!document.querySelector('section header form')`)));

  // El foco que Escape devuelve a la página avisa de vuelta con retraso: se espera a ese aviso
  // antes de dividir, o llegaría después y marcaría el panel anterior como activo.
  await sleep(500);
  await key("D", "KeyD", { ctrlKey: true, shiftKey: true });
  check("división en dos paneles", await until(async () => (await sections()) === 2));
  check("el panel nuevo muestra la pantalla de inicio", await until(() => s(`!!document.querySelector('.workbench section .empty')`)));
  await click(".empty button.provider", "Local");
  await sleep(500);
  check("segunda sesión independiente en otro panel", await until(async () => (await targets()).filter((t) => t.url === base).length >= 2));
  check("dos páginas visibles a la vez", await until(() => nativeWindows().filter((w) => w.cls === "Static" && w.visible).length === 2));

  const before = await rect(".workbench section", 0);
  const splitter = await rect(".splitter", 0);
  await mouseDrag({ x: splitter.x + 2, y: splitter.y + 200 }, { x: splitter.x + 122, y: splitter.y + 200 });
  const after = await rect(".workbench section", 0);
  check("redimensionar paneles arrastrando", after.w - before.w > 90, `${before.w} -> ${after.w}`);
  check("la proporción se guarda", await until(() => active().root.ratio > 0.55), String(active().root.ratio));

  await key("E", "KeyE", { ctrlKey: true, shiftKey: true });
  check("división anidada", await until(async () => (await sections()) === 3));
  await sleep(800);
  const moved = await s(`document.querySelector('aside [data-drop-conv]').dataset.tab`);
  const source = await rect(`[data-tab="${moved}"]`);
  const empty = await rect(".workbench section:has(.empty) .content");
  await mouseDrag({ x: source.x + 40, y: source.y + 14 }, { x: empty.x + empty.w / 2, y: empty.y + empty.h / 2 });
  check("mover una pestaña a otro panel arrastrando", await until(() => {
    const find = (n) => (n.type === "pane" ? [n] : [...find(n.a), ...find(n.b)]);
    return find(active().root).at(-1).tabs.includes(moved);
  }));

  await click('section button[title="Expandir panel"]');
  check("expandir panel", await until(async () => (await sections()) === 1));
  await click('section button[title="Restaurar distribución"]');
  check("restaurar la distribución", await until(async () => (await sections()) >= 2));

  await key("k", "KeyK", { ctrlKey: true });
  check("buscador abierto por atajo", await until(() => s(`!!document.querySelector('.palette input')`)));
  check("las vistas se ocultan bajo un diálogo", await until(() => !nativeWindows().some((w) => w.cls === "Static" && w.visible)));
  check("bajo el diálogo queda la imagen de la página", await s(`document.querySelector('img.shot')?.naturalWidth>200`));
  await type(".palette input", "prueba");
  check("el buscador encuentra la pestaña por título", await until(() => s(`document.querySelector('.palette button .label')?.textContent==='Prueba Mosaico'`)));
  await escape();
  check("las vistas reaparecen al cerrarlo", await until(() => nativeWindows().some((w) => w.cls === "Static" && w.visible)));
  check("y se retira la imagen", await until(() => s(`!document.querySelector('img.shot')`)));

  await palette("Nuevo espacio");
  await until(() => s(`!!document.querySelector('.box input')`));
  await sleep(800);
  check("del buscador a un diálogo se conserva la imagen", await s(`document.querySelector('img.shot')?.naturalWidth>200`));
  await type(".box input", "Universidad");
  await sleep(200);
  await click(".box button", "Guardar");
  check("crear espacio de trabajo", await until(() => state().workspaces.length === 2));
  check("aviso de espacio creado", await s(`document.querySelector('.toast')?.textContent.includes('Espacio creado')`));
  await key("PageUp", "PageUp", { ctrlKey: true, shiftKey: true });
  await sleep(1000);

  // Atajo pulsado con el foco en la página web (AcceleratorKeyPressed -> interfaz).
  const activeIndex = () => s(`[...document.querySelectorAll('.workbench section')].findIndex(x=>x.classList.contains('current'))`);
  // F6 lleva al panel siguiente al de la página, esté activo el que esté: dos pulsaciones
  // partiendo de paneles distintos deben terminar en el mismo.
  windowCommand("f6");
  await sleep(1000);
  const expected = await activeIndex();
  const total = await sections();
  await s(`document.querySelectorAll('.workbench section')[${(expected + 1) % total}].dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))`);
  await sleep(300);
  const moved2 = (await activeIndex()) !== expected;
  windowCommand("f6");
  check("atajo desde dentro de una página (F6)", moved2 && (await until(async () => (await activeIndex()) === expected, 4000)));

  await settings("Rendimiento");
  await click(".screen button", "Medir ahora");
  check("diagnóstico de memoria por proceso", await until(async () => (await s(`document.querySelectorAll('.screen tbody tr').length`)) >= 4));
  await escape();

  // Suspensión: una pestaña oculta con borrador no se suspende; sin borrador, sí.
  await key("t", "KeyT", { ctrlKey: true });
  await sleep(1500);
  const victim = await s(`document.querySelector('aside .tab.current').dataset.tab`);
  await key("t", "KeyT", { ctrlKey: true });
  await sleep(1500);
  await invoke("view_suspend", { id: victim });
  check("suspende una pestaña oculta", await until(() => s(`!!document.querySelector('[data-tab="${victim}"].sleeping')`)));
  const activate = (id) => s(`document.querySelector('[data-tab="${id}"]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`);
  await activate(victim);
  check("se reanuda al volver", await until(() => s(`!document.querySelector('[data-tab="${victim}"].sleeping')`)));
  await sleep(800);
  for (const t of (await targets()).filter((t) => t.url === base)) {
    const c = await connect(t);
    await c.evaluate(`document.querySelector('#draft').value='sin enviar'`).catch(() => {});
    c.close();
  }
  await key("t", "KeyT", { ctrlKey: true });
  await sleep(1500);
  await invoke("view_suspend", { id: victim });
  await sleep(1500);
  check("no suspende si hay texto sin enviar", await s(`!document.querySelector('[data-tab="${victim}"].sleeping')`));

  // Menú contextual nativo: segunda entrada = Duplicar.
  const tabCount = () => s(`document.querySelectorAll('.tab').length`);
  const beforeMenu = await tabCount();
  await s(`document.querySelector('[data-tab="${victim}"]').dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true}))`);
  await sleep(1000);
  windowCommand("menu", "-N", "2");
  check("menú contextual nativo: duplicar pestaña", await until(async () => (await tabCount()) === beforeMenu + 1, 4000), `${beforeMenu} -> ${await tabCount()}`);

  // Cerrar con aviso para deshacer.
  const beforeClose = await tabCount();
  await s(`document.querySelector('[data-tab="${victim}"] .x').click()`);
  check("cerrar muestra un aviso con Deshacer", await until(() => s(`document.querySelector('.toast button')?.textContent==='Deshacer'`)));
  await click(".toast button", "Deshacer");
  check("Deshacer recupera la pestaña", await until(async () => (await tabCount()) === beforeClose));
  await sleep(1500);
  const renamed = await s(`document.querySelector('aside .tab.current').dataset.tab`);

  // Renombrar: el campo conserva el foco del teclado aunque estuviera en la página.
  await invoke("view_action", { id: renamed, action: "focus" });
  await s(`document.querySelector('[data-tab="${renamed}"]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
  await sleep(800);
  check("renombrar: el campo mantiene el foco", await s(`document.hasFocus() && document.activeElement?.matches('.tab input')`), await s(`[document.hasFocus(), document.activeElement?.outerHTML.slice(0,120), document.querySelector('[data-tab="${renamed}"]')?.outerHTML.slice(0,200), document.querySelectorAll('[data-tab="${renamed}"]').length].join(' | ')`));
  await shell.send("Input.insertText", { text: "Mi tesis" });
  await shell.send("Input.dispatchKeyEvent", { type: "keyDown", key: "Enter", code: "Enter", windowsVirtualKeyCode: 13 });
  check("nombre personalizado guardado", await until(() => state().conversations[renamed].customTitle === "Mi tesis"), String(state().conversations[renamed].customTitle));

  // Lista vertical: subir la segunda pestaña suelta por encima de la primera.
  const ids = () => s(`[...document.querySelectorAll('aside [data-drop-main][data-tab]')].map(t=>t.dataset.tab)`);
  const order = await ids();
  const first = await rect(`[data-tab="${order[0]}"]`);
  const second = await rect(`[data-tab="${order[1]}"]`);
  await mouseDrag({ x: second.x + 40, y: second.y + 14 }, { x: first.x + 40, y: first.y + 3 });
  check("reordenar pestañas arrastrando", (await ids())[0] === order[1], `${order.join()} -> ${(await ids()).join()}`);

  // Los demás espacios son destinos permanentes.
  const dragged = (await ids())[0];
  const origin = await rect(`[data-tab="${dragged}"]`);
  const mouse = (type, p, buttons) => shell.send("Input.dispatchMouseEvent", { type, x: p.x, y: p.y, button: "left", buttons, clickCount: 1 });
  await mouse("mouseMoved", { x: origin.x + 40, y: origin.y + 14 }, 0);
  await mouse("mousePressed", { x: origin.x + 40, y: origin.y + 14 }, 1);
  await mouse("mouseMoved", { x: origin.x + 60, y: origin.y + 40 }, 1);
  // La lista de espacios se despliega al detenerse sobre el selector.
  const switcher = await rect("[data-drop-switcher]");
  await mouse("mouseMoved", { x: switcher.x + 30, y: switcher.y + switcher.h / 2 }, 1);
  await until(() => s(`!!document.querySelector('[data-drop-workspace]:not(.active)')`));
  const uni = await rect("[data-drop-workspace]:not(.active)");
  const over = { x: uni.x + 40, y: uni.y + uni.h / 2 };
  await mouse("mouseMoved", over, 1);
  await mouse("mouseReleased", over, 0);
  check("mover una pestaña a otro espacio arrastrando", await until(() => JSON.stringify(state().workspaces[1].tabs).includes(dragged)));

  // Eliminar un espacio con contenido ofrece trasladarlo; aquí solo se abre y se cancela.
  const shot = async (name) => {
    if (!process.env.MOSAICO_SHOTS) return;
    mkdirSync(process.env.MOSAICO_SHOTS, { recursive: true });
    const r = await shell.send("Page.captureScreenshot", { format: "png" });
    writeFileSync(join(process.env.MOSAICO_SHOTS, `${name}.png`), Buffer.from(r.data, "base64"));
  };
  await s(`document.querySelector('[data-drop-switcher]').click()`);
  check("el selector lista todos los espacios", await until(() => s(`document.querySelectorAll('aside [data-drop-workspace]').length===${state().workspaces.length}`)));
  await shot("espacios");
  await s(`document.querySelector('[data-drop-switcher]').click()`);
  await settings("Espacios de trabajo");
  await s(`[...document.querySelectorAll('button.link')].filter(b=>b.textContent==='Eliminar').at(-1).click()`);
  check("eliminar un espacio con contenido ofrece trasladarlo", await until(() => s(`!!document.querySelector('.box select') && document.querySelector('.box').textContent.includes('Mover y eliminar')`)));
  await shot("eliminar-espacio");
  await s(`[...document.querySelectorAll('.box button')].find(b=>b.textContent==='Cancelar').click()`);
  await s(`document.querySelector('button.back').click()`);
  await sleep(500);

  await palette("Usar pestañas horizontales");
  check("pestañas horizontales", await until(() => s(`!!document.querySelector('.mains .tab') && !document.querySelector('aside .tab')`)));
  check("la pestaña activa queda a la vista", await until(() => s(`[...document.querySelectorAll('.mains')].every(b=>{const t=b.querySelector('.tab.current');if(!t)return true;const a=t.getBoundingClientRect(),r=b.getBoundingClientRect();return a.left>=r.left-2&&a.right<=r.right+2})`)));
  await palette("Usar pestañas verticales");
  check("volver a pestañas verticales", await until(() => s(`!!document.querySelector('aside .tab')`)));

  await settings("Proveedores");
  await type(".screen form.edit input[placeholder=Nombre]", "Mi servicio");
  await type(".screen form.edit input[placeholder^=https]", "example.com");
  await sleep(200);
  await click(".screen form.edit button", "Añadir");
  check("añadir un servicio por URL", await until(() => state().customProviders.some((p) => p.url === "https://example.com/")));
  await escape();
  check("Configuración avisa al guardar", await s(`document.querySelector('.toast')?.textContent.includes('guardada')`));
  await key("k", "KeyK", { ctrlKey: true });
  await until(() => s(`!!document.querySelector('.palette input')`));
  await type(".palette input", "Mi serv");
  check("el servicio aparece en el buscador", await until(() => s(`document.querySelector('.palette').textContent.includes('Mi servicio')`)));
  await escape();

  await click('aside button[aria-label="Contraer barra lateral"]');
  check("barra lateral compacta", await until(async () => (await rect("aside")).w < 80));
  await click('aside button[aria-label="Contraer barra lateral"]');
  check("barra lateral ampliada", await until(async () => (await rect("aside")).w > 200));
  await key("F", "KeyF", { ctrlKey: true, shiftKey: true });
  check("modo de concentración", await until(() => s(`!document.querySelector('aside') && !document.querySelector('section header')`)));
  await key("F", "KeyF", { ctrlKey: true, shiftKey: true });
  check("salir del modo de concentración", await until(() => s(`!!document.querySelector('aside') && !!document.querySelector('section header')`)));

  await click('button[aria-label="Ocultar barra lateral"]');
  check("ocultar la barra lateral", await until(() => s(`!document.querySelector('aside')`)));
  await click('button[aria-label="Mostrar barra lateral"]');
  check("volver a mostrarla", await until(() => s(`!!document.querySelector('aside')`)));

  const shown = () => nativeWindows().filter((w) => w.cls === "Static" && w.visible).length;
  await sleep(500);
  const count = shown();
  windowCommand("minimize");
  await sleep(1000);
  windowCommand("restore");
  check("minimizar y restaurar conserva las vistas", count > 0 && (await until(() => shown() === count)), `${count} vistas`);

  await invoke("window_action", { action: "tray" });
  check("ocultar en la bandeja", await until(() => !windowCommand("visible").includes("True")));
  // La instancia única se desactiva con datos aislados (no debe tocar la app en uso): se revisa a mano.
  windowCommand("restore");

  // Cierre inesperado: se mata el proceso y se vuelve a abrir.
  await sleep(1000);
  const saved = state();
  await kill();
  await launch();
  const tabsAfter = await s(`document.querySelectorAll('.tab').length`);
  check("recupera la sesión tras un cierre forzado", tabsAfter > 0 && state().workspaces.length === saved.workspaces.length, `${tabsAfter} pestañas`);
  await s(`[...document.querySelectorAll('aside .tab')].find(t=>t.getAttribute('aria-label')==='Prueba Mosaico')?.click()`);
  web = await local();
  await until(() => web.evaluate("location.protocol==='http:' && document.readyState==='complete'"));
  check("cookies persistentes", await web.evaluate(`document.cookie.includes('sesion=abc')`));
  check("localStorage persistente", await web.evaluate(`localStorage.getItem('clave')==='valor'`));
  check("IndexedDB persistente", await web.evaluate(`new Promise(r=>{const o=indexedDB.open('db',1);o.onsuccess=()=>{const q=o.result.transaction('s').objectStore('s').get('k');q.onsuccess=()=>r(q.result==='idb-ok')}})`));

  // Borrado de datos.
  await settings("Privacidad");
  await click(".screen button", "Borrar…");
  await until(() => s(`!!document.querySelector('.box')`));
  await click(".box button", "Borrar datos");
  await sleep(2500);
  await s(`document.body.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true}))`);
  await sleep(1500);
  web = await local();
  await until(() => web.evaluate("location.protocol==='http:' && document.readyState==='complete'"));
  check("borrar datos de navegación", await web.evaluate(`!document.cookie.includes('sesion') && !localStorage.getItem('clave')`));

  // Tamaño y posición de la ventana tras un cierre normal.
  windowCommand("move");
  await sleep(800);
  const placed = windowCommand("rect").trim();
  execFileSync("powershell", ["-NoProfile", "-Command", `[void](Get-Process -Id ${child.pid}).CloseMainWindow()`]);
  await until(exited);
  shell.close();
  await sleep(1500);
  await launch();
  check("recuerda tamaño y posición de la ventana", await until(() => windowCommand("rect").trim() === placed), `${placed} / ${windowCommand("rect").trim()}`);

  // Archivo de estado dañado: se usa la copia anterior.
  await kill();
  writeFileSync(join(data, "state.json"), '{"version":1,');
  await launch();
  check("estado dañado: recupera la copia", await s(`document.querySelectorAll('.tab').length>0`));

  // Claude Code en este PC.
  const urls = () => Object.values(state().conversations).map((t) => t.url);
  await click('button[aria-label="Claude Code"]');
  check("Claude Code abre la sesión del PC", await until(() => urls().includes("https://claude.ai/code/session_01E2E")), urls().join(" "));
  await click('button[aria-label="Claude Code"]');
  check("la segunda pestaña abre una sesión nueva en el PC", await until(() => urls().includes("https://claude.ai/code?environment=env_01E2E")), urls().join(" "));
  check("el servidor Remote Control está en marcha", fakeRunning() === "1", fakeRunning());

  // Cierre normal de la ventana.
  execFileSync("powershell", ["-NoProfile", "-Command", `[void](Get-Process -Id ${child.pid}).CloseMainWindow()`]);
  check("cerrar la ventana termina el proceso", await until(exited));
  check("al salir se apaga el servidor Remote Control", await until(() => fakeRunning() === "0"), fakeRunning());
} catch (error) {
  check("la prueba se completó", false, error.stack);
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
