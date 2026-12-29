<script lang="ts">
  import * as model from "../core/model";
  import { rank, type Entry, type Group } from "../core/search";
  import type { ActionId } from "../core/shortcuts";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { autofocus } from "./focus";
  import Icon, { type IconName } from "./Icon.svelte";
  import { closedLabel } from "./menus";
  import ProviderIcon from "./ProviderIcon.svelte";

  interface Result extends Entry {
    key: string;
    detail?: string;
    providerId?: string;
    favicon?: string | null;
    icon?: IconName;
    glyph?: { text: string; color: string };
    hint?: string;
    run: () => void;
  }

  let query = $state("");
  let selected = $state(0);

  const TITLES: Record<Group, string> = {
    tabs: "Conversaciones",
    mosaics: "Mosaicos",
    actions: "Acciones",
    providers: "Nueva conversación",
    workspaces: "Espacios",
    closed: "Cerradas recientemente",
  };

  const shortcut = (id: ActionId) => app.settings.shortcuts[id]?.replace("Comma", ",");
  const close = () => store.closeOverlay();
  const then = (run: () => void) => () => {
    ui.overlay = null;
    run();
  };

  function action(key: string, label: string, icon: IconName, run: () => void, id?: ActionId, extra = ""): Result {
    return { group: "actions", key, label, icon, extra, hint: id && shortcut(id), run: then(run) };
  }

  const shown = $derived(model.activeMain(model.activeWorkspace(app)));

  const all = $derived.by<Result[]>(() => {
    const active = store.activeTabId();
    return [
      ...Object.values(app.conversations)
        .sort((a, b) => b.lastActive - a.lastActive)
        .map((t): Result => {
          const at = model.locate(app, t.id);
          const group = at && model.isMosaic(at.main) ? model.mainTitle(app, at.main) : "";
          const where = [group, app.workspaces.length > 1 ? at?.workspace.name : ""].filter(Boolean).join(" · ");
          return {
            group: "tabs",
            key: t.id,
            label: model.title(app, t),
            detail: where || store.provider(t.providerId).name,
            extra: `${store.provider(t.providerId).name} ${group} ${at?.workspace.name} ${t.url}`,
            providerId: t.providerId,
            favicon: t.favicon,
            run: () => store.activate(t.id),
          };
        }),
      ...app.workspaces.flatMap((w) =>
        w.tabs.filter(model.isMosaic).map((t): Result => ({
          group: "mosaics",
          key: t.id,
          label: model.mainTitle(app, t),
          extra: `mosaico ${w.name} ${model.conversationsOf(t.root).map((id) => model.title(app, app.conversations[id])).join(" ")}`,
          icon: "panels",
          detail: app.workspaces.length > 1 ? w.name : `${model.conversationsOf(t.root).length} conversaciones`,
          run: () => store.activateMain(t.id),
        })),
      ),
      action("new", "Nueva conversación", "newChat", () => store.newTab(), "newTab", "pestaña"),
      action("mosaic", "Nuevo mosaico", "panels", () => store.newMosaic(), undefined, "paneles dividir"),
      ...(shown && model.isMosaic(shown)
        ? [
            action("ungroup", "Desagrupar mosaico", "panels", () => model.ungroup(app, shown.id), undefined, "separar pestañas"),
            action("balance", "Equilibrar tamaños del mosaico", "panels", () => model.balance(shown.root), undefined, "igualar paneles"),
          ]
        : []),
      action("split-right", "Dividir a la derecha", "splitRight", () => store.runAction("splitRight"), "splitRight", "nuevo panel"),
      action("split-down", "Dividir abajo", "splitDown", () => store.runAction("splitDown"), "splitDown", "nuevo panel"),
      action("focus", "Modo de concentración", "focus", () => store.runAction("focusMode"), "focusMode", "pantalla limpia"),
      action("sidebar", "Mostrar u ocultar la barra lateral", "sidebar", () => store.runAction("toggleSidebar"), "toggleSidebar"),
      action("layout", app.settings.tabLayout === "vertical" ? "Usar pestañas horizontales" : "Usar pestañas verticales", "panels", () => {
        app.settings.tabLayout = app.settings.tabLayout === "vertical" ? "horizontal" : "vertical";
        store.focusActiveView();
      }),
      ...(active
        ? [
            action("copy", "Copiar enlace de la conversación", "copy", () => store.copyLink(active)),
            action("address", "Ver o editar la dirección", "globe", () => store.runAction("showAddress"), "showAddress", "url"),
            action("external", "Abrir la conversación en el navegador", "external", () => store.openInBrowser(active)),
          ]
        : []),
      ...(app.closed.length ? [action("reopen", "Recuperar lo último cerrado", "history", () => store.reopen(), "reopenTab")] : []),
      action("workspace", "Nuevo espacio", "layers", () => (ui.dialog = { kind: "workspace", id: null })),
      { group: "actions", key: "settings", label: "Configuración", icon: "settings", extra: "preferencias ajustes", hint: shortcut("settings"), run: () => store.openOverlay("settings") },
      ...store.providers().map((p): Result => ({
        group: "providers",
        key: `new-${p.id}`,
        label: p.name,
        extra: `nueva conversación ${p.url}`,
        providerId: p.id,
        run: () => store.newTab(p.id),
      })),
      ...app.workspaces.map((w): Result => ({
        group: "workspaces",
        key: w.id,
        label: w.name,
        extra: "espacio de trabajo",
        glyph: { text: w.icon, color: w.color },
        detail: w.id === app.activeWorkspace ? "Actual" : undefined,
        run: () => store.switchWorkspace(w.id),
      })),
      ...app.closed.map((c, index): Result => {
        const list = c.kind === "mosaic" ? c.conversations : [c.conversation];
        return {
          group: "closed",
          key: `closed-${list[0].id}`,
          label: closedLabel(c),
          extra: list.map((x) => `${model.title(app, x)} ${x.url}`).join(" "),
          providerId: list[0].providerId,
          favicon: list[0].favicon,
          run: then(() => store.reopen(index)),
        };
      }),
    ];
  });

  // Sin texto se muestra lo esencial; al escribir, todo lo que coincida.
  const groups = $derived(rank(query, all, query.trim() ? 8 : 5).filter((g) => query.trim() || g.group !== "closed"));
  const results = $derived(groups.flatMap((g) => g.items));

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "ArrowDown") selected = (selected + 1) % Math.max(1, results.length);
    else if (event.key === "ArrowUp") selected = (selected - 1 + results.length) % Math.max(1, results.length);
    else if (event.key === "Enter") results[selected]?.run();
    else return;
    event.preventDefault();
  }

  const reveal = (node: HTMLElement, on: boolean) => {
    const update = (value: boolean) => value && node.scrollIntoView({ block: "nearest" });
    update(on);
    return { update };
  };
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" onclick={(e) => e.target === e.currentTarget && close()}>
  <div class="palette" role="dialog" aria-modal="true" aria-label="Buscar">
    <label class="field">
      <Icon name="search" />
      <input
        data-capture-keys
        placeholder="Buscar pestañas, espacios, servicios o acciones"
        aria-label="Buscar"
        spellcheck="false"
        bind:value={query}
        use:autofocus
        oninput={() => (selected = 0)}
        onkeydown={(e) => {
          // La misma combinación que lo abre, lo cierra.
          const toggle = e.ctrlKey && e.key.toLowerCase() === "k";
          if (toggle) { e.preventDefault(); e.stopPropagation(); close(); } else onkeydown(e);
        }}
      />
      <kbd>Esc</kbd>
    </label>
    <div class="list" role="listbox">
      {#each groups as g (g.group)}
        <h3>{TITLES[g.group]}</h3>
        {#each g.items as r (r.key)}
          {@const index = results.indexOf(r)}
          <button role="option" aria-selected={index === selected} class:selected={index === selected} use:reveal={index === selected} onpointermove={() => (selected = index)} onclick={r.run}>
            <span class="lead">
              {#if r.providerId}<ProviderIcon providerId={r.providerId} favicon={r.favicon} />
              {:else if r.glyph}<span style:color={r.glyph.color}>{r.glyph.text}</span>
              {:else if r.icon}<Icon name={r.icon} />{/if}
            </span>
            <span class="ellipsis label">{r.label}</span>
            {#if r.detail}<span class="detail">{r.detail}</span>{/if}
            {#if r.hint}<kbd>{r.hint}</kbd>{/if}
          </button>
        {/each}
      {:else}
        <p>Nada coincide con «{query}»</p>
      {/each}
    </div>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 10; display: flex; justify-content: center; align-items: flex-start; padding: min(12vh, 110px) var(--space-4) var(--space-4); background: var(--scrim); animation: fade var(--fast) var(--ease); }
  .palette { display: flex; flex-direction: column; width: min(620px, 100%); max-height: min(520px, 100%); background: var(--bg-overlay); border: var(--line) solid var(--border-strong); border-radius: var(--radius-l); box-shadow: var(--shadow-overlay); overflow: hidden; animation: appear var(--medium) var(--ease); }
  .field { display: flex; align-items: center; gap: var(--space-3); flex: none; height: 48px; padding: 0 var(--space-4); border-bottom: var(--line) solid var(--border); color: var(--text-faint); }
  input { flex: 1; min-width: 0; height: 100%; border: 0; background: transparent; color: var(--text); font-size: var(--text-l); outline: none; }
  .list { overflow-y: auto; padding: var(--space-2); }
  h3 { padding: var(--space-2) var(--space-2) var(--space-1); font-size: var(--text-xs); font-weight: var(--weight-medium); color: var(--text-faint); }
  button { display: flex; justify-content: flex-start; gap: var(--space-3); width: 100%; height: 34px; padding: 0 var(--space-2); text-align: left; }
  button:hover:not(:disabled) { background: transparent; }
  button.selected:hover, button.selected { background: var(--bg-active); }
  .lead { display: grid; place-items: center; flex: none; width: 16px; color: var(--text-dim); }
  .label { flex: 1; }
  .detail { flex: none; max-width: 40%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--text-s); color: var(--text-faint); }
  p { padding: var(--space-5); text-align: center; color: var(--text-dim); }
</style>
