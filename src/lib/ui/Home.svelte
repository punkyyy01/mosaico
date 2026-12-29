<script lang="ts">
  import * as model from "../core/model";
  import * as store from "../state/store.svelte";
  import { app } from "../state/store.svelte";
  import Icon from "./Icon.svelte";
  import { closedLabel, providerMenu } from "./menus";
  import Mark from "./Mark.svelte";
  import ProviderIcon from "./ProviderIcon.svelte";

  /** Sin panel: el espacio no tiene ninguna pestaña. */
  let { paneId }: { paneId?: string } = $props();

  const hour = new Date().getHours();
  const greeting = hour >= 6 && hour < 13 ? "Buenos días" : hour >= 13 && hour < 21 ? "Buenas tardes" : "Buenas noches";

  const recent = $derived(app.closed.slice(0, 4));
  const elsewhere = $derived(app.workspaces.filter((w) => w.id !== app.activeWorkspace));
  const count = (id: string) => app.workspaces.find((w) => w.id === id)!.tabs.reduce((n, t) => n + model.conversationsOf(t.root).length, 0);
  const icon = (c: (typeof app.closed)[number]) => (c.kind === "mosaic" ? c.conversations[0] : c.conversation);
  const shortcut = (id: string) => app.settings.shortcuts[id]?.replace("Comma", ",");
</script>

<div class="home">
  <div class="column">
    <div class="hero">
      <Mark size={28} />
      <h1>{greeting}</h1>
    </div>

    <div class="providers">
      {#each store.favorites() as p (p.id)}
        <button class="provider" onclick={() => store.newTab(p.id, paneId)}><ProviderIcon providerId={p.id} size={18} />{p.name}</button>
      {/each}
      <button class="provider more" aria-label="Más proveedores" title="Más proveedores" onclick={() => providerMenu(paneId)}><Icon name="more" /></button>
    </div>

    {#if recent.length}
      <section class="recent">
        <h2>Continuar</h2>
        {#each recent as c, index (icon(c).id)}
          <button class="row" title={closedLabel(c)} onclick={() => store.reopen(index)}>
            <ProviderIcon providerId={icon(c).providerId} favicon={icon(c).favicon} size={15} />
            <span class="ellipsis name">{closedLabel(c)}</span>
          </button>
        {/each}
      </section>
    {/if}

    {#if elsewhere.length}
      <section class="spaces">
        <h2>Otros espacios</h2>
        <div class="providers start">
          {#each elsewhere as w (w.id)}
            <button class="provider" onclick={() => store.switchWorkspace(w.id)}>
              <span style:color={w.color}>{w.icon}</span>{w.name}<span class="meta">{count(w.id)}</span>
            </button>
          {/each}
        </div>
      </section>
    {/if}

    <footer>
      <span><kbd>{shortcut("newTab")}</kbd> Nueva conversación</span>
      <span><kbd>{shortcut("search")}</kbd> Buscar</span>
      <span><kbd>{shortcut("settings")}</kbd> Configuración</span>
    </footer>
  </div>
</div>

<style>
  .home { height: 100%; overflow-y: auto; padding: var(--space-5) var(--space-4); }
  /* margin auto centra sin recortar cuando no cabe. */
  .home { display: flex; }
  .column { display: flex; flex-direction: column; gap: var(--space-6); width: 100%; max-width: 560px; margin: auto; animation: appear var(--slow) var(--ease); }
  .hero { display: flex; flex-direction: column; align-items: center; gap: var(--space-3); }
  h1 { font-size: var(--text-2xl); font-weight: var(--weight-medium); letter-spacing: -0.015em; }
  .providers { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--space-2); }
  .providers.start { justify-content: flex-start; }
  .provider { height: 36px; padding: 0 var(--space-3); border: var(--line) solid var(--border); }
  .provider:hover { border-color: var(--border-strong); }
  .provider.more { width: 36px; padding: 0; color: var(--text-dim); }
  h2 { margin-bottom: var(--space-2); padding: 0 var(--space-2); font-size: var(--text-xs); font-weight: var(--weight-medium); color: var(--text-faint); }
  .row { display: flex; justify-content: flex-start; gap: var(--space-3); width: 100%; height: 34px; padding: 0 var(--space-2); text-align: left; }
  .name { flex: 1; }
  .meta { flex: none; font-size: var(--text-s); color: var(--text-faint); }
  footer { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--space-4); font-size: var(--text-s); color: var(--text-faint); }

  /* Paneles estrechos o bajos: primero se van los atajos, luego las listas. */
  @container pane (max-height: 460px) { footer, .spaces { display: none; } .column { gap: var(--space-4); } }
  @container pane (max-height: 340px) { .recent, .hero :global(svg) { display: none; } h1 { font-size: var(--text-xl); } }
  @container pane (max-width: 380px) { footer { display: none; } .meta { display: none; } }
</style>
