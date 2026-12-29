<script lang="ts">
  import { ui } from "../state/store.svelte";

  /** `inline` para la cabecera de un panel cuando la barra lateral no está visible. */
  let { inline = false }: { inline?: boolean } = $props();

  // La acción se toma antes de descartar el aviso.
  function run() {
    const action = ui.toast?.action;
    ui.toast = null;
    action?.run();
  }
</script>

{#if ui.toast}
  {#key ui.toast.id}
    <div class="toast" class:inline role="status">
      <span class:ellipsis={inline}>{ui.toast.text}</span>
      {#if ui.toast.action}
        <button onclick={run}>{ui.toast.action.label}</button>
      {/if}
    </div>
  {/key}
{/if}

<style>
  .toast { display: flex; align-items: center; justify-content: space-between; gap: var(--space-2); flex: none; margin-bottom: var(--space-2); padding: var(--space-2) var(--space-2) var(--space-2) var(--space-3); background: var(--bg-overlay); border: var(--line) solid var(--border-strong); border-radius: var(--radius); box-shadow: var(--shadow-float); font-size: var(--text-s); animation: appear var(--medium) var(--ease); }
  .toast.inline { margin: 0; height: var(--control); max-width: 320px; min-width: 0; box-shadow: none; }
  button { flex: none; padding: 2px var(--space-2); color: var(--accent); font-weight: var(--weight-medium); }
</style>
