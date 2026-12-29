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
    const titles = p.views.filter((id) => app.tabs[id]).map((id) => model.tabTitle(app, app.tabs[id]));
    return titles.length ? `Página: ${titles.join(", ")}` : NAMES[p.kind];
  }
</script>

<section>
  <h2>Diagnóstico de memoria</h2>
  <button class="secondary" onclick={refresh}>{ui.processes.length ? "Actualizar" : "Medir ahora"}</button>
  {#if ui.processes.length}
    <table>
      <thead><tr><th>Proceso</th><th>PID</th><th>Privada</th><th>Conjunto de trabajo</th></tr></thead>
      <tbody>
        {#each ui.processes as p (p.pid)}
          <tr><td>{describe(p)}</td><td>{p.pid}</td><td>{mb(p.private_bytes)}</td><td>{mb(p.working_set)}</td></tr>
        {/each}
      </tbody>
      <tfoot><tr><td>Total ({ui.processes.length} procesos)</td><td></td><td>{mb(total("private_bytes"))}</td><td>{mb(total("working_set"))}</td></tr></tfoot>
    </table>
    <p>El conjunto de trabajo cuenta la memoria compartida en cada proceso, así que su suma exagera el consumo real. La memoria privada es la cifra más fiable.</p>
  {/if}
</section>

<style>
  table { width: 100%; margin-top: var(--space-3); border-collapse: collapse; font-size: var(--size-s); }
  th, td { text-align: left; padding: 3px var(--space-2); border-bottom: 1px solid var(--border); }
  td:not(:first-child), th:not(:first-child) { text-align: right; white-space: nowrap; }
  tfoot td { font-weight: 600; }
  p { color: var(--text-dim); font-size: var(--size-s); }
</style>
