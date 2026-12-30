<script lang="ts">
  import * as store from "../state/store.svelte";
  import { drag, markOf, startDrag } from "./drag.svelte";
  import Icon from "./Icon.svelte";
  import { favoriteMenu, providerMenu } from "./menus";
  import ProviderIcon from "./ProviderIcon.svelte";

  /** Accesos rápidos: un clic abre; arrastrar crea la conversación donde se suelte. */
</script>

<div class="quick">
  {#each store.favorites() as p (p.id)}
    {@const mark = markOf(`quick-${p.id}`)}
    <button
      class="fav"
      class:drop-x={true}
      class:drop-before={mark === "before"}
      class:drop-after={mark === "after"}
      class:dragged={drag.source?.kind === "provider" && drag.source.id === p.id}
      data-drop-quick={p.id}
      title="{p.name}: clic para abrir, arrastra para colocarla · clic derecho: más opciones"
      aria-label={p.name}
      onpointerdown={(e) => startDrag(e, { kind: "provider", id: p.id, label: p.name, providerId: p.id })}
      onclick={() => store.newTab(p.id)}
      oncontextmenu={(e) => { e.preventDefault(); favoriteMenu(p.id); }}
    ><ProviderIcon providerId={p.id} size={17} /></button>
  {/each}
  <button class="fav all" title="Todos los proveedores" aria-label="Todos los proveedores" onclick={() => providerMenu()}><Icon name="plus" size={15} /></button>
</div>

<style>
  .quick { display: grid; grid-template-columns: repeat(auto-fill, minmax(38px, 1fr)); gap: var(--space-1); flex: none; }
  .fav { position: relative; height: 34px; padding: 0; background: var(--bg-hover); border-radius: var(--radius); }
  .fav:hover:not(:disabled) { background: var(--bg-active); }
  .fav.dragged { opacity: 0.35; }
  .fav.all { background: transparent; color: var(--text-faint); box-shadow: inset 0 0 0 var(--line) var(--border); }
</style>
