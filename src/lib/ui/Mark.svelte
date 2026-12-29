<script lang="ts">
  // Marca de Mosaico: cuatro teselas, la misma forma que el icono de la aplicación.
  let { size = 24 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
  <rect x="1" y="1" width="6" height="6" rx="1.2" fill="var(--accent)" />
  <rect x="9" y="1" width="6" height="6" rx="1.2" fill="var(--text)" opacity="0.8" />
  <rect x="1" y="9" width="6" height="6" rx="1.2" fill="var(--text)" opacity="0.35" />
  <rect x="9" y="9" width="6" height="6" rx="1.2" fill="var(--accent)" opacity="0.7" />
</svg>
