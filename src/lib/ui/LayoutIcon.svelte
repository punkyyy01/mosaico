<script lang="ts">
  import { miniLayout } from "../core/layout";
  import type { Node } from "../core/types";

  /** Dibujo en miniatura de la distribución real de un mosaico. */
  let { root, size = 15 }: { root: Node; size?: number } = $props();
  const boxes = $derived(miniLayout(root));
</script>

<svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
  {#each boxes as b, i (i)}
    <rect x={1 + b.x * 14 + 0.6} y={1 + b.y * 14 + 0.6} width={Math.max(1, b.width * 14 - 1.2)} height={Math.max(1, b.height * 14 - 1.2)} rx="1" />
  {/each}
</svg>

<style>
  svg { flex: none; fill: currentColor; fill-opacity: 0.22; stroke: currentColor; stroke-width: 1; }
</style>
