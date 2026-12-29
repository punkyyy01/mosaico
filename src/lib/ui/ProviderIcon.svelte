<script lang="ts" module>
  // Logotipos vectoriales de LobeHub Icons (MIT). Las marcas pertenecen a sus propietarios y se
  // usan solo para identificar cada servicio.
  import chatgpt from "../../assets/providers/openai.svg?raw";
  import claude from "../../assets/providers/claude.svg?raw";
  import claudeCode from "../../assets/providers/claudecode.svg?raw";
  import codex from "../../assets/providers/codex.svg?raw";
  import gemini from "../../assets/providers/gemini-color.svg?raw";
  import perplexity from "../../assets/providers/perplexity.svg?raw";

  const LOGOS: Record<string, { svg: string; color?: string }> = {
    chatgpt: { svg: chatgpt },
    codex: { svg: codex },
    claude: { svg: claude, color: "#d97757" },
    "claude-code": { svg: claudeCode, color: "#d97757" },
    gemini: { svg: gemini },
    perplexity: { svg: perplexity, color: "#3bb8c4" },
  };
</script>

<script lang="ts">
  import { provider } from "../state/store.svelte";

  let { providerId, favicon = null, size = 16 }: { providerId: string; favicon?: string | null; size?: number } = $props();
  const logo = $derived(LOGOS[providerId]);
  const info = $derived(provider(providerId));
</script>

<span class="mark" style:--size="{size}px" style:color={logo?.color}>
  {#if logo}
    <!-- Contenido estático incluido en la aplicación, no viene de ninguna página. -->
    {@html logo.svg}
  {:else if favicon}
    <img src={favicon} alt="" draggable="false" />
  {:else}
    <span class="letter" style:background={info.color}>{info.name.slice(0, 1).toUpperCase()}</span>
  {/if}
</span>

<style>
  .mark { display: grid; place-items: center; flex: none; width: var(--size); height: var(--size); color: var(--text); }
  .mark :global(svg) { width: 100%; height: 100%; }
  img { width: 100%; height: 100%; border-radius: var(--radius-s); }
  .letter { display: grid; place-items: center; width: 100%; height: 100%; border-radius: var(--radius-s); font-size: calc(var(--size) * 0.62); font-weight: var(--weight-bold); color: #fff; }
</style>
