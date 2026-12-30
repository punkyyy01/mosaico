<script lang="ts">
  import * as model from "../core/model";
  import type { ClosedItem, MainTab } from "../core/types";
  import * as store from "../state/store.svelte";
  import { app } from "../state/store.svelte";
  import { startDrag } from "./drag.svelte";
  import Icon from "./Icon.svelte";
  import LayoutIcon from "./LayoutIcon.svelte";
  import { closedLabel, providerMenu } from "./menus";
  import Mark from "./Mark.svelte";
  import ProviderIcon from "./ProviderIcon.svelte";
  import ShapePreview from "./ShapePreview.svelte";

  /** Inicio general: punto de partida del espacio. Los huecos de un mosaico usan EmptyPane. */
  const hour = new Date().getHours();
  const greeting = hour >= 6 && hour < 13 ? "Buenos días" : hour >= 13 && hour < 21 ? "Buenas tardes" : "Buenas noches";
  const shortcut = (id: string) => app.settings.shortcuts[id]?.replace("Comma", ",");

  const open = $derived(
    Object.values(app.conversations)
      .sort((a, b) => b.lastActive - a.lastActive)
      .slice(0, 5),
  );
  const lastUse = (main: MainTab) => Math.max(0, ...model.conversationsOf(main.root).map((id) => app.conversations[id].lastActive));
  const mosaics = $derived(
    app.workspaces
      .flatMap((w) => w.tabs.filter((t) => model.panesOf(t.root).length > 1 && model.conversationsOf(t.root).length).map((main) => ({ main, space: w })))
      .sort((a, b) => lastUse(b.main) - lastUse(a.main))
      .slice(0, 4),
  );
  const closed = $derived(app.closed.map((item, index) => ({ item, index })).slice(0, 4));
  const first = (c: ClosedItem) => (c.kind === "mosaic" ? c.conversations[0] : c.conversation);
  const where = (id: string) => model.locate(app, id)?.workspace.name ?? "";
</script>

<div class="home" data-scroll="y">
  <div class="column">
    <div class="hero">
      <Mark size={34} />
      <div>
        <h1>{greeting}</h1>
        <p>{model.activeWorkspace(app).name} · elige dónde seguir</p>
      </div>
    </div>

    <button class="search" onclick={() => store.runAction("search")}>
      <Icon name="search" /><span>Buscar conversaciones, mosaicos y acciones</span><kbd>{shortcut("search")}</kbd>
    </button>

    <div class="providers">
      {#each store.favorites() as p (p.id)}
        <button class="provider" title="Nueva conversación en {p.name}" onpointerdown={(e) => startDrag(e, { kind: "provider", id: p.id, label: p.name, providerId: p.id })} onclick={() => store.newTab(p.id)}>
          <ProviderIcon providerId={p.id} size={22} /><span class="ellipsis">{p.name}</span>
        </button>
      {/each}
      <button class="provider more" aria-label="Más proveedores" title="Más proveedores" onclick={() => providerMenu()}><Icon name="more" /><span>Más</span></button>
    </div>

    <div class="columns">
      {#if open.length || closed.length}
        <section>
          <h2 class="section-label">Conversaciones recientes</h2>
          {#each open as c (c.id)}
            <button class="row" title={c.url} onclick={() => store.activate(c.id)}>
              <ProviderIcon providerId={c.providerId} favicon={c.favicon} size={15} />
              <span class="ellipsis name">{model.title(app, c)}</span>
              {#if app.workspaces.length > 1}<span class="meta">{where(c.id)}</span>{/if}
            </button>
          {/each}
          {#if closed.length}
            <h2 class="section-label gap">Cerradas</h2>
            {#each closed.slice(0, 3) as { item, index } (first(item).id)}
              <button class="row closed" title="Recuperar {closedLabel(item)}" onclick={() => store.reopen(index)}>
                <ProviderIcon providerId={first(item).providerId} favicon={first(item).favicon} size={15} />
                <span class="ellipsis name">{closedLabel(item)}</span>
                <span class="meta"><Icon name="history" size={13} /></span>
              </button>
            {/each}
          {/if}
        </section>
      {/if}

      <section>
        {#if mosaics.length}
          <h2 class="section-label">Mosaicos recientes</h2>
          <div class="cards">
            {#each mosaics as { main, space } (main.id)}
              <button class="card" onclick={() => store.activateMain(main.id)}>
                <span class="thumb"><LayoutIcon root={main.root} size={104} height={60} /></span>
                <span class="ellipsis name">{model.mainTitle(app, main)}</span>
                <span class="meta ellipsis">{space.name} · {model.conversationsOf(main.root).length}</span>
              </button>
            {/each}
          </div>
        {/if}
        <h2 class="section-label" class:gap={mosaics.length}>Nuevo mosaico</h2>
        <div class="shapes">
          {#each model.PRESET_SHAPES as preset (preset.id)}
            <button class="shape" title={preset.name} aria-label="Nuevo mosaico: {preset.name}" onclick={() => store.newMosaic(preset.shape)}><ShapePreview shape={preset.shape} width={46} height={30} /></button>
          {/each}
          {#each app.templates as t (t.id)}
            <button class="shape saved" title="{t.name} (guardada)" aria-label="Nuevo mosaico: {t.name}" onclick={() => store.newMosaic(t.shape)}><ShapePreview shape={t.shape} width={46} height={30} /></button>
          {/each}
        </div>
      </section>
    </div>

    {#if app.workspaces.length > 1}
      <section class="spaces">
        <h2 class="section-label">Espacios</h2>
        <div class="spacelist">
          {#each app.workspaces as w (w.id)}
            <button class="space" class:current={w.id === app.activeWorkspace} onclick={() => store.switchWorkspace(w.id)}>
              <span style:color={w.color}>{w.icon}</span><span class="ellipsis">{w.name}</span><span class="meta">{store.conversationCount(w.id)}</span>
            </button>
          {/each}
        </div>
      </section>
    {/if}
  </div>
</div>

<style>
  .home { display: flex; position: absolute; inset: 0; overflow-y: auto; padding: var(--space-5) var(--space-5) var(--space-6); border: 1px solid var(--border); border-radius: var(--radius); background: var(--bg-surface); container: home / inline-size; }
  /* margin auto centra sin recortar cuando no cabe. */
  .column { display: flex; flex-direction: column; gap: var(--space-5); width: 100%; max-width: 760px; margin: auto; animation: appear var(--slow) var(--ease); }
  .hero { display: flex; align-items: center; gap: var(--space-4); }
  h1 { font-size: var(--text-2xl); font-weight: var(--weight-bold); letter-spacing: -0.025em; line-height: 1.15; }
  .hero p { color: var(--text-faint); }
  .search { justify-content: flex-start; gap: var(--space-3); height: 46px; padding: 0 var(--space-3) 0 var(--space-4); border-radius: var(--radius-l); background: var(--bg-raised); box-shadow: inset 0 0 0 var(--line) var(--border-strong); color: var(--text-faint); font-size: var(--text-l); }
  .search:hover:not(:disabled) { background: var(--bg-raised); box-shadow: inset 0 0 0 var(--line) var(--accent-line); }
  .search span { flex: 1; text-align: left; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  /* Teselas de proveedor. */
  .providers { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: var(--space-2); }
  .provider { flex-direction: column; justify-content: center; gap: var(--space-2); height: 76px; min-width: 0; border-radius: var(--radius-l); box-shadow: inset 0 0 0 var(--line) var(--border); font-size: var(--text-s); }
  .provider:hover:not(:disabled) { box-shadow: inset 0 0 0 var(--line) var(--border-strong); }
  .provider span { max-width: 100%; }
  .provider.more { color: var(--text-faint); }
  .columns { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: var(--space-5); align-items: start; }
  h2 { margin-bottom: var(--space-2); }
  h2.gap { margin-top: var(--space-4); }
  .row { justify-content: flex-start; gap: var(--space-3); width: 100%; height: 34px; padding: 0 var(--space-2); text-align: left; }
  .row .name { flex: 1; }
  .closed { color: var(--text-dim); }
  .meta { display: grid; flex: none; font-size: var(--text-xs); color: var(--text-faint); }
  .cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: var(--space-2); }
  .card { flex-direction: column; align-items: stretch; gap: 2px; min-width: 0; padding: var(--space-2); border-radius: var(--radius-l); box-shadow: inset 0 0 0 var(--line) var(--border); text-align: left; }
  .thumb { display: grid; place-items: center; height: 70px; margin-bottom: var(--space-1); border-radius: var(--radius); background: var(--bg-app); color: var(--text-faint); }
  .card .name { font-size: var(--text-s); font-weight: var(--weight-medium); }
  .card .meta { display: block; }
  .shapes { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .shape { padding: var(--space-2); color: var(--text-faint); box-shadow: inset 0 0 0 var(--line) var(--border); }
  .shape:hover:not(:disabled) { color: var(--text); }
  .shape.saved { box-shadow: inset 0 0 0 var(--line) var(--accent-line); }
  .spacelist { display: flex; flex-wrap: wrap; gap: var(--space-2); }
  .space { max-width: 220px; height: 34px; padding: 0 var(--space-3); box-shadow: inset 0 0 0 var(--line) var(--border); }
  .space.current { background: var(--bg-active); }
  @container home (max-width: 520px) { .hero p { display: none; } h1 { font-size: var(--text-xl); } }
</style>
