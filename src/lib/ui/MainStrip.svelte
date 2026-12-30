<script lang="ts">
  import { flip } from "svelte/animate";
  import * as model from "../core/model";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import Icon from "./Icon.svelte";
  import { providerMenu } from "./menus";
  import TabItem from "./TabItem.svelte";

  /** Pestañas principales en horizontal, integradas en la barra superior. */
  const workspace = $derived(model.activeWorkspace(app));
  const duration = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 160;
  let strip = $state<HTMLDivElement>();

  $effect(() => {
    const id = workspace.activeTab;
    workspace.tabs.length;
    if (id) queueMicrotask(() => strip?.querySelector(`[data-main="${id}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" }));
  });
</script>

<div class="mains" role="tablist" tabindex="-1" data-drop-list={workspace.id} data-scroll="x" bind:this={strip} onwheel={(e) => strip && (strip.scrollLeft += e.deltaY || e.deltaX)}>
  {#each workspace.tabs as t (t.id)}
    <div class="slot" animate:flip={{ duration }}><TabItem main={t.id} variant="top" current={!ui.home && workspace.activeTab === t.id} /></div>
  {/each}
</div>
<button class="icon" title="Nueva conversación · clic derecho: elegir proveedor" aria-label="Nueva conversación" onclick={() => store.newTab()} oncontextmenu={(e) => { e.preventDefault(); providerMenu(); }}><Icon name="plus" size={16} /></button>

<style>
  .mains { display: flex; align-items: center; gap: 3px; flex: 0 1 auto; min-width: 0; height: 100%; overflow-x: auto; overflow-y: hidden; }
  .mains::-webkit-scrollbar { height: 0; }
  .slot { display: flex; flex: 0 1 196px; min-width: 104px; }
  .slot > :global(.tab) { flex: 1; }
</style>
