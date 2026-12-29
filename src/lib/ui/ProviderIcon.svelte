<script lang="ts">
  import { provider } from "../state/store.svelte";

  let { providerId, favicon = null }: { providerId: string; favicon?: string | null } = $props();
  const info = $derived(provider(providerId));
</script>

{#if favicon}
  <img src={favicon} alt="" width="14" height="14" draggable="false" />
{:else}
  <span style:background={info.color}>{info.name.slice(0, 1).toUpperCase()}</span>
{/if}

<style>
  img, span { flex: none; width: 14px; height: 14px; border-radius: 4px; }
  span { display: grid; place-items: center; font-size: 9px; font-weight: 700; color: #fff; }
</style>
