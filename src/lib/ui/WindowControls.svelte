<script lang="ts">
  import { onMount } from "svelte";
  import * as bridge from "../platform/bridge";
  import { toast, ui } from "../state/store.svelte";
  import Icon from "./Icon.svelte";

  /**
   * Botones de ventana de la barra de título integrada. Sobre «maximizar» hay además una ventana
   * nativa invisible que ofrece las distribuciones de Windows 11 al detener el ratón.
   */
  let max = $state<HTMLButtonElement>();
  let maximized = $state(false);
  let hover = $state(false);

  const place = () => {
    if (!max) return;
    const r = max.getBoundingClientRect();
    const k = window.devicePixelRatio;
    bridge.maximizeArea({ x: r.x * k, y: r.y * k, width: r.width * k, height: r.height * k }).catch(() => {});
  };
  const run = (promise: Promise<unknown>) => promise.catch((e) => toast(String(e)));
  const refresh = () => bridge.isMaximized().then((v) => (maximized = v), () => {});

  onMount(() => {
    refresh();
    const resize = () => {
      refresh();
      place();
    };
    window.addEventListener("resize", resize);
    const unlisten = bridge.onMaximizeHover((v) => (hover = v));
    return () => {
      window.removeEventListener("resize", resize);
      unlisten.then((f) => f());
      bridge.maximizeArea(null).catch(() => {});
    };
  });

  // La altura de la barra cambia en concentración; y con diálogos encima no debe capturar clics.
  $effect(() => {
    ui.focusMode;
    queueMicrotask(place);
  });
</script>

<div class="controls">
  <button title="Minimizar" aria-label="Minimizar" onclick={() => run(bridge.minimizeWindow())}><Icon name="minimize" size={15} /></button>
  <button bind:this={max} class:hover title={maximized ? "Restaurar" : "Maximizar"} aria-label={maximized ? "Restaurar ventana" : "Maximizar ventana"} onclick={() => run(bridge.toggleMaximize())}>
    <span class:flipped={maximized}><Icon name={maximized ? "unmaximize" : "maximize"} size={12} /></span>
  </button>
  <button class="close" title="Cerrar" aria-label="Cerrar ventana" onclick={() => run(bridge.closeWindow())}><Icon name="close" size={16} /></button>
</div>

<style>
  .controls { position: fixed; z-index: 40; top: 0; right: 0; display: flex; height: var(--titlebar); }
  button { width: 46px; height: 100%; padding: 0; border-radius: 0; color: var(--text-dim); }
  button.hover { background: var(--bg-hover); color: var(--text); }
  button.close:hover:not(:disabled) { background: #c42b1c; color: #fff; }
  .flipped { display: grid; transform: scaleX(-1); }
</style>
