<script lang="ts" module>
  // Iconos de Lucide (ISC). Se importan uno a uno para no incluir la biblioteca entera.
  import back from "@lucide/svelte/icons/arrow-left";
  import forward from "@lucide/svelte/icons/arrow-right";
  import grip from "@lucide/svelte/icons/grip-vertical";
  import check from "@lucide/svelte/icons/check";
  import chevronDown from "@lucide/svelte/icons/chevron-down";
  import chevronUp from "@lucide/svelte/icons/chevron-up";
  import close from "@lucide/svelte/icons/x";
  import splitRight from "@lucide/svelte/icons/columns-2";
  import copy from "@lucide/svelte/icons/copy";
  import closeAll from "@lucide/svelte/icons/square-x";
  import merge from "@lucide/svelte/icons/combine";
  import performance from "@lucide/svelte/icons/gauge";
  import external from "@lucide/svelte/icons/external-link";
  import eye from "@lucide/svelte/icons/eye";
  import eyeOff from "@lucide/svelte/icons/eye-off";
  import focus from "@lucide/svelte/icons/maximize";
  import globe from "@lucide/svelte/icons/globe";
  import history from "@lucide/svelte/icons/history";
  import info from "@lucide/svelte/icons/info";
  import keyboard from "@lucide/svelte/icons/keyboard";
  import layers from "@lucide/svelte/icons/layers";
  import lock from "@lucide/svelte/icons/lock";
  import expand from "@lucide/svelte/icons/maximize-2";
  import restore from "@lucide/svelte/icons/minimize-2";
  import moon from "@lucide/svelte/icons/moon";
  import more from "@lucide/svelte/icons/ellipsis";
  import navigation from "@lucide/svelte/icons/compass";
  import newChat from "@lucide/svelte/icons/square-pen";
  import palette from "@lucide/svelte/icons/palette";
  import panels from "@lucide/svelte/icons/panels-top-left";
  import pin from "@lucide/svelte/icons/pin";
  import plus from "@lucide/svelte/icons/plus";
  import reload from "@lucide/svelte/icons/rotate-cw";
  import splitDown from "@lucide/svelte/icons/rows-2";
  import search from "@lucide/svelte/icons/search";
  import settings from "@lucide/svelte/icons/settings";
  import shield from "@lucide/svelte/icons/shield";
  import sidebar from "@lucide/svelte/icons/panel-left";
  import sliders from "@lucide/svelte/icons/sliders-horizontal";
  import star from "@lucide/svelte/icons/star";
  import audio from "@lucide/svelte/icons/volume-2";
  import home from "@lucide/svelte/icons/house";
  import mosaic from "@lucide/svelte/icons/layout-dashboard";
  import chevronRight from "@lucide/svelte/icons/chevron-right";
  import chevronsUpDown from "@lucide/svelte/icons/chevrons-up-down";
  import minimize from "@lucide/svelte/icons/minus";
  import maximize from "@lucide/svelte/icons/square";
  import unmaximize from "@lucide/svelte/icons/copy";
  import bookmark from "@lucide/svelte/icons/bookmark";
  import trash from "@lucide/svelte/icons/trash-2";
  import enter from "@lucide/svelte/icons/corner-down-left";
  import warning from "@lucide/svelte/icons/triangle-alert";

  const ICONS = {
    grip, back, forward, check, chevronDown, chevronUp, close, splitRight, copy, closeAll, merge, performance, external, eye, eyeOff,
    focus, globe, history, info, keyboard, layers, lock, expand, restore, moon, more, navigation, newChat,
    palette, panels, pin, plus, reload, splitDown, search, settings, shield, sidebar, sliders, star, audio, warning,
    home, mosaic, chevronRight, chevronsUpDown, minimize, maximize, unmaximize, bookmark, trash, enter,
  };
  export type IconName = keyof typeof ICONS;
</script>

<script lang="ts">
  let { name, size = 16 }: { name: IconName; size?: number } = $props();
  const Glyph = $derived(ICONS[name]);
</script>

<Glyph {size} strokeWidth={1.6} aria-hidden="true" style="flex:none" />
