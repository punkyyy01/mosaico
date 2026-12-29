<script lang="ts">
  import * as model from "../core/model";
  import { app, closeOverlay, conversationCount, deleteWorkspace, focusActiveView, toast, ui } from "../state/store.svelte";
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

  const removing = $derived.by(() => {
    const dialog = ui.dialog;
    return dialog?.kind === "removeWorkspace" ? (app.workspaces.find((w) => w.id === dialog.id) ?? null) : null;
  });
  const others = $derived(app.workspaces.filter((w) => w.id !== removing?.id));
  const affected = $derived(removing ? conversationCount(removing.id) : 0);
  let destination = $state("");
  $effect(() => {
    if (removing) destination = app.workspaces.find((w) => w.id !== removing.id)?.id ?? "";
  });

  function remove(moveTo?: string) {
    const id = removing?.id;
    if (!id) return;
    close();
    deleteWorkspace(id, moveTo);
  }

  // Cerrar un diálogo abierto desde Configuración vuelve a Configuración.
  function close() {
    if (ui.overlay === "settings") ui.dialog = null;
    else {
      ui.dialog = null;
      focusActiveView();
    }
  }

  function saveWorkspace(event: SubmitEvent) {
    event.preventDefault();
    if (ui.dialog?.kind !== "workspace" || !name.trim()) return;
    const id = ui.dialog.id;
    const existing = app.workspaces.find((w) => w.id === id);
    if (existing) Object.assign(existing, { name: name.trim(), color, icon });
    else {
      model.addWorkspace(app, name.trim(), color, icon);
      toast("Espacio creado");
    }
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
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="backdrop" onclick={(e) => e.target === e.currentTarget && (ui.overlay ? close() : closeOverlay())}>
    <div class="box" class:wide={ui.dialog.kind === "removeWorkspace"} role="dialog" aria-modal="true" aria-labelledby="dialog-title">
      {#if ui.dialog.kind === "confirm"}
        <h2 id="dialog-title">{ui.dialog.title}</h2>
        <p>{ui.dialog.message}</p>
        <footer>
          <button class="secondary" use:autofocus onclick={close}>Cancelar</button>
          <button class="danger" onclick={confirm}>{ui.dialog.confirm}</button>
        </footer>
      {:else if ui.dialog.kind === "removeWorkspace"}
        {#if removing}
          <h2 id="dialog-title">Eliminar «{removing.name}»</h2>
          {#if affected}
            <p>{affected === 1 ? "Tiene 1 conversación. Muévela a otro espacio o ciérrala." : `Tiene ${affected} conversaciones. Muévelas a otro espacio o ciérralas.`}</p>
            <label class="target">Mover a
              <select bind:value={destination}>
                {#each others as w (w.id)}<option value={w.id}>{w.icon} {w.name}</option>{/each}
              </select>
            </label>
            {#if affected > model.MAX_CLOSED}<p class="warn">Si las cierras, el historial solo guarda {model.MAX_CLOSED} entradas.</p>{/if}
          {:else}
            <p>El espacio está vacío.</p>
          {/if}
          <footer>
            <button class="secondary" use:autofocus onclick={close}>Cancelar</button>
            {#if affected}
              <button class="danger" onclick={() => remove()}>Cerrar {affected} y eliminar</button>
              <button class="primary" onclick={() => remove(destination)}>Mover y eliminar</button>
            {:else}
              <button class="danger" onclick={() => remove()}>Eliminar</button>
            {/if}
          </footer>
        {/if}
      {:else}
        <h2 id="dialog-title">{ui.dialog.id ? "Editar espacio" : "Nuevo espacio"}</h2>
        <form onsubmit={saveWorkspace}>
          <input type="text" data-capture-keys placeholder="Nombre" aria-label="Nombre" maxlength="60" bind:value={name} use:autofocus />
          <div class="picks">
            {#each model.WORKSPACE_COLORS as c (c)}
              <button type="button" aria-label="Color {c}" aria-pressed={c === color} class="swatch" style:--swatch={c} onclick={() => (color = c)}></button>
            {/each}
          </div>
          <div class="picks">
            {#each model.WORKSPACE_ICONS as i (i)}
              <button type="button" class="glyph" aria-label="Icono {i}" aria-pressed={i === icon} style:color onclick={() => (icon = i)}>{i}</button>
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
  .backdrop { position: fixed; inset: 0; z-index: 20; display: grid; place-items: center; padding: var(--space-4); background: var(--scrim); animation: fade var(--fast) var(--ease); }
  .box { width: min(400px, 100%); padding: var(--space-5); background: var(--bg-overlay); border: var(--line) solid var(--border-strong); border-radius: var(--radius-l); box-shadow: var(--shadow-overlay); animation: appear var(--medium) var(--ease); }
  h2 { margin-bottom: var(--space-3); font-size: var(--text-l); font-weight: var(--weight-bold); }
  p { color: var(--text-dim); }
  .box.wide { width: min(470px, 100%); }
  input { width: 100%; }
  .target { display: flex; align-items: center; gap: var(--space-3); margin-top: var(--space-3); white-space: nowrap; }
  .target select { flex: 1; min-width: 0; }
  .warn { margin-top: var(--space-2); color: var(--danger); font-size: var(--text-s); }
  .picks { display: flex; flex-wrap: wrap; gap: var(--space-1); margin-top: var(--space-3); }
  .picks button { width: var(--control); height: var(--control); padding: 0; }
  .picks button[aria-pressed="true"] { box-shadow: inset 0 0 0 var(--line) var(--text); }
  .swatch::before { content: ""; width: 16px; height: 16px; border-radius: 50%; background: var(--swatch); }
  footer { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--space-2); margin-top: var(--space-5); }
</style>
