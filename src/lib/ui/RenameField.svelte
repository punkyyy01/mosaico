<script lang="ts">
  import * as model from "../core/model";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { autofocus } from "./focus";

  /** `id` de una conversación o de un mosaico. */
  let { id }: { id: string } = $props();

  const current = () => {
    const c = app.conversations[id];
    if (c) return model.title(app, c);
    const main = model.locateMain(app, id)?.main;
    return main ? model.mainTitle(app, main) : "";
  };

  function finish(value: string | null) {
    if (ui.renaming !== id) return;
    ui.renaming = null;
    // Vacío o igual al automático: se vuelve al nombre automático.
    if (value !== null) {
      const name = value.trim();
      const c = app.conversations[id];
      const main = c ? null : model.locateMain(app, id)?.main;
      if (c) c.customTitle = name && name !== model.title(app, { ...c, customTitle: null }) ? name : null;
      else if (main) main.name = name && name !== model.mainTitle(app, { ...main, name: null }) ? name : null;
    }
    store.focusActiveView();
  }
</script>

<input
  type="text"
  data-capture-keys
  aria-label="Nombre de la pestaña"
  value={current()}
  use:autofocus
  onpointerdown={(e) => e.stopPropagation()}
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
