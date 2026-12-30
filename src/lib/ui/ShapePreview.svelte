<script lang="ts">
  import { treeFrom } from "../core/model";
  import type { Shape } from "../core/types";
  import LayoutIcon from "./LayoutIcon.svelte";

  let { shape, width = 72, height = 46 }: { shape: Shape; width?: number; height?: number } = $props();
  const tree = $derived(treeFrom(shape));
</script>

<LayoutIcon root={tree} size={width} {height} />
