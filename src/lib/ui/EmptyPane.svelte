<script lang="ts">
  import * as store from "../state/store.svelte";
  import Icon from "./Icon.svelte";
  import { providerMenu } from "./menus";
  import ProviderIcon from "./ProviderIcon.svelte";

  /** Hueco de un mosaico: abrir, buscar o arrastrar, y nada más. */
  let { paneId }: { paneId: string } = $props();
</script>

<div class="empty">
  <div class="frame">
    <p class="lead">Arrastra aquí una pestaña o un acceso rápido</p>
    <div class="providers">
      {#each store.favorites() as p (p.id)}
        <button class="provider" title="Abrir {p.name} aquí" onclick={() => store.newTab(p.id, paneId)}><ProviderIcon providerId={p.id} size={17} /><span>{p.name}</span></button>
      {/each}
      <button class="provider more" aria-label="Más proveedores" title="Más proveedores" onclick={() => providerMenu(paneId)}><Icon name="more" size={15} /></button>
    </div>
    <button class="find" onclick={() => store.searchInto(paneId)}><Icon name="search" size={14} /> Buscar una conversación</button>
  </div>
</div>

<style>
  .empty { display: flex; height: 100%; padding: var(--space-3); overflow: auto; }
  .frame { display: flex; flex: 1; flex-direction: column; align-items: center; justify-content: center; gap: var(--space-4); min-height: min-content; padding: var(--space-3); border: 1px dashed var(--border-strong); border-radius: var(--radius-l); animation: fade var(--slow) var(--ease); }
  .lead { color: var(--text-faint); font-size: var(--text-s); text-align: center; }
  .providers { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--space-1); max-width: 420px; }
  .provider { height: 32px; padding: 0 var(--space-3); background: var(--bg-hover); font-size: var(--text-s); }
  .provider:hover:not(:disabled) { background: var(--bg-active); }
  .provider.more { padding: 0; width: 32px; color: var(--text-dim); }
  .find { height: 30px; color: var(--text-dim); font-size: var(--text-s); }
  @container pane (max-width: 420px) { .provider span { display: none; } .provider { width: 36px; padding: 0; } }
  @container pane (max-height: 200px) { .lead { display: none; } .frame { gap: var(--space-2); } }
</style>
