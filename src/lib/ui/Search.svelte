<script lang="ts">
  import * as model from "../core/model";
  import * as store from "../state/store.svelte";
  import { app, ui } from "../state/store.svelte";
  import { autofocus } from "./focus";
  import ProviderIcon from "./ProviderIcon.svelte";

  interface Result {
    key: string;
    label: string;
    detail: string;
    providerId?: string;
    favicon?: string | null;
    run: () => void;
  }

  let query = $state("");
  let selected = $state(0);

  const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

  const all = $derived<Result[]>([
    ...Object.values(app.tabs)
      .sort((a, b) => b.lastActive - a.lastActive)
      .map((t) => ({
        key: t.id,
        label: model.tabTitle(app, t),
        detail: `Pestaña · ${model.locateTab(app, t.id)?.workspace.name ?? ""} · ${t.url}`,
        providerId: t.providerId,
        favicon: t.favicon,
        run: () => store.activate(t.id),
      })),
    ...app.workspaces.map((w) => ({
      key: w.id,
      label: `${w.icon} ${w.name}`,
      detail: "Espacio de trabajo",
      run: () => { app.activeWorkspace = w.id; ui.overlay = null; store.focusActiveView(); },
    })),
    ...store.providers().map((p) => ({
      key: `new-${p.id}`,
      label: `Nueva pestaña de ${p.name}`,
      detail: p.url,
      providerId: p.id,
      run: () => store.newTab(p.id),
    })),
  ]);
  const results = $derived(all.filter((r) => fold(`${r.label} ${r.detail}`).includes(fold(query))).slice(0, 50));

  function onkeydown(event: KeyboardEvent) {
    if (event.key === "ArrowDown") selected = Math.min(results.length - 1, selected + 1);
    else if (event.key === "ArrowUp") selected = Math.max(0, selected - 1);
    else if (event.key === "Enter") results[selected]?.run();
    else return;
    event.preventDefault();
  }

  const reveal = (node: HTMLElement, on: boolean) => {
    const update = (value: boolean) => value && node.scrollIntoView({ block: "nearest" });
    update(on);
    return { update };
  };
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="backdrop" onclick={(e) => e.target === e.currentTarget && (ui.overlay = null)}>
  <div class="box">
    <input type="text" placeholder="Buscar pestañas, espacios o servicios…" bind:value={query} use:autofocus oninput={() => (selected = 0)} {onkeydown} />
    <div class="list">
      {#each results as r, i (r.key)}
        <button class:selected={i === selected} use:reveal={i === selected} onclick={r.run}>
          {#if r.providerId}<ProviderIcon providerId={r.providerId} favicon={r.favicon} />{/if}
          <span class="ellipsis">{r.label}</span>
          <small class="ellipsis">{r.detail}</small>
        </button>
      {:else}
        <p>Sin resultados</p>
      {/each}
    </div>
  </div>
</div>

<style>
  .backdrop { position: fixed; inset: 0; z-index: 10; display: flex; justify-content: center; align-items: flex-start; padding-top: 10vh; background: rgb(0 0 0 / 55%); }
  .box { width: min(640px, 92vw); max-height: 70vh; display: flex; flex-direction: column; background: var(--bg-surface); border: 1px solid var(--border); border-radius: var(--radius-l); padding: var(--space-2); }
  input { width: 100%; padding: var(--space-2) var(--space-3); font-size: var(--size-l); }
  .list { overflow-y: auto; margin-top: var(--space-2); }
  button { display: flex; align-items: center; gap: var(--space-2); width: 100%; text-align: left; padding: var(--space-2); }
  button.selected { background: var(--bg-hover); }
  button span { flex: none; max-width: 55%; }
  small { color: var(--text-faint); min-width: 0; }
  p { text-align: center; color: var(--text-dim); }
</style>
