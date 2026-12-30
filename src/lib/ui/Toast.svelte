<script lang="ts">
  import { ui } from "../state/store.svelte";

  /** Vive en la barra superior, fuera de las páginas: se ve siempre sin ocultarlas. */
  // La acción se toma antes de descartar el aviso.
  function run() {
    const action = ui.toast?.action;
    ui.toast = null;
    action?.run();
  }
</script>

{#if ui.toast}
  {#key ui.toast.id}
    <div class="toast" role="status" title={ui.toast.text}>
      <span class="ellipsis">{ui.toast.text}</span>
      {#if ui.toast.action}
        <button onclick={run}>{ui.toast.action.label}</button>
      {/if}
    </div>
  {/key}
{/if}

<style>
  .toast { display: flex; align-items: center; gap: var(--space-2); flex: 0 1 auto; min-width: 0; max-width: 420px; height: 28px; padding: 0 var(--space-1) 0 var(--space-3); background: var(--bg-raised); box-shadow: inset 0 0 0 var(--line) var(--border-strong); border-radius: var(--radius); font-size: var(--text-s); animation: appear var(--medium) var(--ease); }
  .toast::before { content: ""; flex: none; width: 7px; height: 7px; border-radius: 2px; background: var(--accent); }
  button { flex: none; height: 22px; padding: 0 var(--space-2); color: var(--accent-fg); font-weight: var(--weight-medium); }
</style>
