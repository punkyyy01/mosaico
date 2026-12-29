<script lang="ts">
  import * as model from "../core/model";
  import * as store from "../state/store.svelte";
  import { app } from "../state/store.svelte";
  import Icon from "./Icon.svelte";
  import TabItem from "./TabItem.svelte";

  /** Pestañas principales en horizontal, sobre la superficie de trabajo. */
  const workspace = $derived(model.activeWorkspace(app));
  let strip = $state<HTMLDivElement>();

  $effect(() => {
    const id = workspace.activeTab;
    workspace.tabs.length;
    if (id) queueMicrotask(() => strip?.querySelector(`[data-main="${id}"]`)?.scrollIntoView({ block: "nearest", inline: "nearest" }));
  });
</script>

<div class="bar">
  <div class="mains" role="tablist" tabindex="-1" data-drop-list={workspace.id} bind:this={strip} onwheel={(e) => strip && (strip.scrollLeft += e.deltaY || e.deltaX)}>
    {#each workspace.tabs as t (t.id)}
      <TabItem main={t.id} variant="strip" current={workspace.activeTab === t.id} />
    {/each}
  </div>
  <button class="icon" title="Nueva conversación" aria-label="Nueva conversación" onclick={() => store.newTab()}><Icon name="plus" size={15} /></button>
</div>

<style>
  .bar { display: flex; align-items: center; gap: var(--space-1); flex: none; height: var(--header); padding: 0 var(--space-2); background: var(--bg-app); border-bottom: var(--line) solid var(--border); }
  .mains { display: flex; align-items: center; gap: 2px; flex: 1; min-width: 0; height: 100%; overflow-x: auto; overflow-y: hidden; }
  .mains::-webkit-scrollbar { height: 0; }
</style>
