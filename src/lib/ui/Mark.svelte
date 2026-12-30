<script lang="ts">
  // Marca de Mosaico: cuatro teselas, la misma forma que el icono de la aplicación.
  let { size = 24 }: { size?: number } = $props();
</script>

<svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true">
  <rect x="1" y="1" width="6.3" height="6.3" rx="1.6" fill="var(--accent)" />
  <rect x="8.7" y="1" width="6.3" height="6.3" rx="1.6" fill="var(--text)" opacity="0.85" />
  <rect x="1" y="8.7" width="6.3" height="6.3" rx="1.6" fill="var(--text)" opacity="0.3" />
  <rect x="8.7" y="8.7" width="6.3" height="6.3" rx="1.6" fill="var(--accent)" opacity="0.65" />
</svg>
