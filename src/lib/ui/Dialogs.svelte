<script lang="ts">
  import * as model from "../core/model";
  import { app, ui, focusActiveView } from "../state/store.svelte";
  import { autofocus } from "./focus";

  let name = $state("");
  let color = $state(model.WORKSPACE_COLORS[0]);
  let icon = $state(model.WORKSPACE_ICONS[0]);

  $effect(() => {
    const dialog = ui.dialog;
    if (dialog?.kind !== "workspace") return;
    const w = app.workspaces.find((x) => x.id === dialog.id);
    name = w?.name ?? "";
    color = w?.color ?? model.WORKSPACE_COLORS[app.workspaces.length % model.WORKSPACE_COLORS.length];
    icon = w?.icon ?? model.WORKSPACE_ICONS[0];
  });

  function close() {
    ui.dialog = null;
    focusActiveView();
  }

  function saveWorkspace(event: SubmitEvent) {
    event.preventDefault();
    if (ui.dialog?.kind !== "workspace" || !name.trim()) return;
    const id = ui.dialog.id;
    const existing = app.workspaces.find((w) => w.id === id);
    if (existing) Object.assign(existing, { name: name.trim(), color, icon });
    else model.addWorkspace(app, name.trim(), color, icon);
    close();
  }

  function confirm() {
    if (ui.dialog?.kind !== "confirm") return;
    const { run } = ui.dialog;
    close();
    run();
  }

</script>

{#if ui.dialog}
  <div class="backdrop">
    <div class="box" role="dialog" aria-modal="true">
      {#if ui.dialog.kind === "confirm"}
        <h2>{ui.dialog.title}</h2>
        <p>{ui.dialog.message}</p>
        <footer>
          <button class="secondary" use:autofocus onclick={close}>Cancelar</button>
          <button class="danger" onclick={confirm}>{ui.dialog.confirm}</button>
        </footer>
      {:else}
        <h2>{ui.dialog.id ? "Editar espacio" : "Nuevo espacio"}</h2>
        <form onsubmit={saveWorkspace}>
          <input type="text" data-capture-keys placeholder="Nombre" maxlength="60" bind:value={name} use:autofocus />
          <div class="picks">
            {#each model.WORKSPACE_COLORS as c (c)}
              <button type="button" aria-label="Color {c}" class="swatch" class:on={c === color} style:background={c} onclick={() => (color = c)}></button>
            {/each}
          </div>
          <div class="picks">
            {#each model.WORKSPACE_ICONS as i (i)}
              <button type="button" class:on={i === icon} style:color onclick={() => (icon = i)}>{i}</button>
            {/each}
          </div>
          <footer>
            <button type="button" class="secondary" onclick={close}>Cancelar</button>
            <button type="submit" class="primary" disabled={!name.trim()}>Guardar</button>
          </footer>
        </form>
      {/if}
    </div>
  </div>
{/if}

<style>
  .backdrop { position: fixed; inset: 0; z-index: 20; display: grid; place-items: center; background: rgb(0 0 0 / 60%); }
  .box { width: min(400px, 92vw); padding: var(--space-4); background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius-l); }
  h2 { margin: 0 0 var(--space-3); font-size: var(--size-l); }
  input { width: 100%; }
  .picks { display: flex; flex-wrap: wrap; gap: var(--space-1); margin-top: var(--space-3); }
  .picks button { width: 28px; height: 28px; padding: 0; }
  .picks button.on { outline: 2px solid var(--text); }
  .swatch:hover:not(:disabled) { filter: brightness(1.15); }
  footer { display: flex; justify-content: flex-end; gap: var(--space-2); margin-top: var(--space-4); }
</style>
