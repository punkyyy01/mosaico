<script lang="ts">
  import * as model from "../core/model";
  import { requestDiagnostics, type ProcessInfo } from "../platform/bridge";
  import { app, toast, ui } from "../state/store.svelte";

  const refresh = () => requestDiagnostics().catch((e) => toast(String(e)));
  const mb = (bytes: number) => `${(bytes / 1048576).toFixed(0)} MB`;
  const total = (key: "private_bytes" | "working_set") => ui.processes.reduce((n, p) => n + p[key], 0);
  const NAMES = { core: "Núcleo de la aplicación", browser: "Motor WebView2 (principal)", renderer: "Render", gpu: "GPU", utility: "Servicio auxiliar", other: "Otro" };

  function describe(p: ProcessInfo) {
    if (p.ui) return "Interfaz propia";
    const titles = p.views.filter((id) => app.conversations[id]).map((id) => model.title(app, app.conversations[id]));
    return titles.length ? `Página: ${titles.join(", ")}` : NAMES[p.kind];
  }
</script>

<div class="row">
  <div class="text">
    <strong>Memoria en uso</strong>
    <p>{ui.processes.length ? `${mb(total("private_bytes"))} privados en ${ui.processes.length} procesos` : "Mide el consumo de la aplicación y de cada página."}</p>
  </div>
  <button class="secondary" onclick={refresh}>{ui.processes.length ? "Actualizar" : "Medir ahora"}</button>
</div>
{#if ui.processes.length}
  <table>
    <thead><tr><th>Proceso</th><th>Privada</th><th>Conjunto de trabajo</th></tr></thead>
    <tbody>
      {#each ui.processes as p (p.pid)}
        <tr><td title="PID {p.pid}">{describe(p)}</td><td>{mb(p.private_bytes)}</td><td>{mb(p.working_set)}</td></tr>
      {/each}
    </tbody>
  </table>
  <p class="note">El conjunto de trabajo cuenta la memoria compartida en cada proceso, así que su suma exagera el consumo. La memoria privada es la cifra más fiable.</p>
{/if}

<style>
  .row { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4); padding: var(--space-3) 0; }
  .text { min-width: 0; }
  strong { font-weight: var(--weight-medium); }
  p { color: var(--text-dim); font-size: var(--text-s); }
  table { width: 100%; border-collapse: collapse; font-size: var(--text-s); font-variant-numeric: tabular-nums; }
  th { font-weight: var(--weight-medium); color: var(--text-faint); }
  th, td { text-align: left; padding: var(--space-1) 0; border-bottom: var(--line) solid var(--border); }
  td:not(:first-child), th:not(:first-child) { text-align: right; white-space: nowrap; padding-left: var(--space-3); }
  .note { margin-top: var(--space-2); }
</style>
