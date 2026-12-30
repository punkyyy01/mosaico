import { shellFocus } from "../platform/bridge";

/** El foco del teclado puede estar en una página web nativa: hay que traerlo antes de enfocar. */
export function autofocus(node: HTMLElement) {
  const focus = () => {
    node.focus();
    if (node instanceof HTMLInputElement) node.select();
  };
  focus();
  shellFocus().then(focus, () => {});
}

/**
 * Un botón pulsado con el ratón no se queda con el foco: si el teclado volviera a la interfaz,
 * Intro o Espacio repetirían la última pulsación (cambiar de pestaña, cerrar…). Con teclado
 * (Tab) el foco se mantiene como siempre.
 */
export function releaseAfterClick() {
  window.addEventListener(
    "pointerup",
    () =>
      setTimeout(() => {
        const active = document.activeElement;
        if (active instanceof HTMLElement && active.matches('button, a, [role="tab"], [role="button"]')) active.blur();
      }),
    true,
  );
}
