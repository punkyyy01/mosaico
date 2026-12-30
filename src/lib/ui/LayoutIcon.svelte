<script lang="ts">
  import { miniLayout } from "../core/layout";
  import type { Node } from "../core/types";

  /** Dibujo en miniatura de la distribución real de un mosaico: sus teselas. */
  let { root, size = 16, height = size }: { root: Node; size?: number; height?: number } = $props();
  const boxes = $derived(miniLayout(root));
  // Separación y radio proporcionales para que se lea igual a 14 px que a 90.
  const gap = $derived(size > 32 ? 3 : 1.5);
</script>

<svg width={size} {height} viewBox="0 0 {size} {height}" aria-hidden="true">
  {#each boxes as b, i (i)}
    <rect
      x={b.x * (size - 2 + gap) + 1}
      y={b.y * (height - 2 + gap) + 1}
      width={Math.max(2, b.width * (size - 2 + gap) - gap)}
      height={Math.max(2, b.height * (height - 2 + gap) - gap)}
      rx={size > 32 ? 3 : 1.5}
      class:lead={i === 0}
    />
  {/each}
</svg>

<style>
  svg { flex: none; fill: currentColor; }
  rect { fill-opacity: 0.45; }
  rect.lead { fill: var(--accent); fill-opacity: 1; }
</style>
