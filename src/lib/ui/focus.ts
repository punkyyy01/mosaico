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
