<script lang="ts">
  import * as model from "../core/model";
  import type { Shape } from "../core/types";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { autofocus } from "./focus";
  import Icon from "./Icon.svelte";
  import ShapePreview from "./ShapePreview.svelte";

  /** Selector visual de distribuciones. Enter crea dos columnas: la vía rápida de siempre. */
  const main = $derived(model.activeMain(model.activeWorkspace(app)));
  const convertible = $derived(!!main && model.conversationsOf(main.root).length > 1);
  const savable = $derived(!!main && main.root.type === "split");
  let reuse = $state(false);

  function pick(shape: Shape) {
    const target = reuse && main ? main.id : null;
    ui.dialog = null;
    if (target) store.applyShape(target, shape);
    else store.newMosaic(shape);
  }
</script>

<h2 id="dialog-title">{reuse ? "Cambiar la distribución actual" : "Nuevo mosaico"}</h2>
{#if convertible}
  <label class="reuse"><input type="checkbox" class="switch" bind:checked={reuse} /> Reorganizar el grupo abierto en vez de crear otro</label>
{/if}
<div class="grid">
  {#each model.PRESET_SHAPES as preset, i (preset.id)}
    {#if i === 0}
      <button class="choice" use:autofocus onclick={() => pick(preset.shape)}><ShapePreview shape={preset.shape} width={96} height={60} /><span>{preset.name}</span></button>
    {:else}
      <button class="choice" disabled={reuse && preset.id === "free"} onclick={() => pick(preset.shape)}><ShapePreview shape={preset.shape} width={96} height={60} /><span>{preset.name}</span></button>
    {/if}
  {/each}
</div>
{#if app.templates.length}
  <h3 class="section-label">Tus plantillas</h3>
  <div class="grid">
    {#each app.templates as t (t.id)}
      <div class="saved">
        <button class="choice" onclick={() => pick(t.shape)}><ShapePreview shape={t.shape} width={96} height={60} /><span class="ellipsis">{t.name}</span></button>
        <button class="icon remove" title="Eliminar plantilla" aria-label="Eliminar la plantilla {t.name}" onclick={() => (app.templates = app.templates.filter((x) => x.id !== t.id))}><Icon name="trash" size={13} /></button>
      </div>
    {/each}
  </div>
{/if}
<footer>
  {#if savable}<button class="secondary" onclick={() => main && (ui.dialog = { kind: "template", mainId: main.id })}><Icon name="bookmark" size={14} /> Guardar la actual como plantilla</button>{/if}
  <span></span>
  <button class="secondary" onclick={() => store.closeOverlay()}>Cancelar</button>
</footer>

<style>
  h2 { margin-bottom: var(--space-3); font-size: var(--text-l); font-weight: var(--weight-bold); }
  h3 { margin: var(--space-4) 0 var(--space-2); }
  .reuse { display: flex; align-items: center; gap: var(--space-2); margin-bottom: var(--space-3); font-size: var(--text-s); color: var(--text-dim); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: var(--space-2); }
  .choice { flex-direction: column; gap: var(--space-2); width: 100%; min-width: 0; padding: var(--space-3) var(--space-2); border-radius: var(--radius-l); box-shadow: inset 0 0 0 var(--line) var(--border); color: var(--text-faint); }
  .choice span { max-width: 100%; font-size: var(--text-s); color: var(--text-dim); }
  .choice:hover:not(:disabled), .choice:focus-visible { color: var(--text); box-shadow: inset 0 0 0 var(--line) var(--accent); }
  .saved { position: relative; }
  .remove { position: absolute; top: 4px; right: 4px; width: 22px; height: 22px; opacity: 0; }
  .saved:hover .remove, .remove:focus-visible { opacity: 1; }
  footer { display: flex; flex-wrap: wrap; gap: var(--space-2); margin-top: var(--space-4); }
  footer span { flex: 1; }
</style>
