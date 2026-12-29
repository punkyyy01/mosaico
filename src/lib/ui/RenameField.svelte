<script lang="ts">
  import * as model from "../core/model";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { autofocus } from "./focus";

  let { id }: { id: string } = $props();

  function finish(value: string | null) {
    if (ui.renaming !== id) return;
    ui.renaming = null;
    // Vacío o igual al automático: se vuelve al título de la página.
    if (value !== null) {
      const tab = app.tabs[id];
      const name = value.trim();
      tab.customTitle = name && name !== model.tabTitle(app, { ...tab, customTitle: null }) ? name : null;
    }
    store.focusActiveView();
  }
</script>

<input
  type="text"
  data-capture-keys
  aria-label="Nombre de la pestaña"
  value={model.tabTitle(app, app.tabs[id])}
  use:autofocus
  onblur={(e) => finish(e.currentTarget.value)}
  onkeydown={(e) => {
    e.stopPropagation();
    if (e.key === "Enter") finish(e.currentTarget.value);
    if (e.key === "Escape") finish(null);
  }}
/>

<style>
  input[type="text"] { flex: 1; min-width: 0; height: 22px; padding: 0 var(--space-1); }
</style>
