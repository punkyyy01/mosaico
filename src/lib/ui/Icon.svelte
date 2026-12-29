<script lang="ts">
  let { name, size = 14 }: { name: keyof typeof PATHS; size?: number } = $props();
</script>

<script module lang="ts">
  export const PATHS = {
    plus: "M8 3v10M3 8h10",
    close: "M4 4l8 8M12 4l-8 8",
    back: "M10 3L5 8l5 5",
    forward: "M6 3l5 5-5 5",
    reload: "M13 8a5 5 0 1 1-1.5-3.5M12 2v3H9",
    expand: "M3 6V3h3M10 3h3v3M13 10v3h-3M6 13H3v-3",
    restore: "M6 3v3H3M13 6h-3V3M10 13v-3h3M3 10h3v3",
    splitRight: "M2 3h12v10H2zM8 3v10",
    splitDown: "M2 3h12v10H2zM2 8h12",
    external: "M9 3h4v4M13 3L7 9M11 9v4H3V5h4",
    more: "M3 8h.01M8 8h.01M13 8h.01",
    search: "M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10zM11 11l3 3",
    settings: "M2 4h7M12 4h2M2 12h2M7 12h7M9 2v4M4 10v4",
    sidebar: "M2 3h12v10H2zM6 3v10",
    audio: "M3 6v4h3l4 3V3L6 6zM12 6a3 3 0 0 1 0 4",
    moon: "M12.5 10A5.5 5.5 0 0 1 6 3.5a5.5 5.5 0 1 0 6.500 6.500z",
    warning: "M8 2l6.500 11.500h-13zM8 6v3.500M8 11.500v.01",
    pin: "M6 2h4l-.5 4.500 2 2.500h-7l2-2.500zM8 9v5",
    grip: "M6 4h.01M10 4h.01M6 8h.01M10 8h.01M6 12h.01M10 12h.01",
  };
</script>

<svg width={size} height={size} viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d={PATHS[name]} />
</svg>

<style>
  svg { display: block; flex: none; }
</style>
