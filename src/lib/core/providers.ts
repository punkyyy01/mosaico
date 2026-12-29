import type { Provider } from "./types";

// Añadir un proveedor integrado = añadir una entrada aquí. Nada más depende de la lista.
export const BUILTIN_PROVIDERS: readonly Provider[] = [
  { id: "chatgpt", name: "ChatGPT", url: "https://chatgpt.com/", color: "#3fae8c" },
  { id: "codex", name: "Codex", url: "https://chatgpt.com/codex/cloud", color: "#8b8f98" },
  { id: "claude", name: "Claude", url: "https://claude.ai/", color: "#d97757" },
  { id: "claude-code", name: "Claude Code", url: "https://claude.ai/code/", color: "#c25e3e" },
  { id: "gemini", name: "Gemini", url: "https://gemini.google.com/", color: "#5b8def" },
  { id: "perplexity", name: "Perplexity", url: "https://www.perplexity.ai/", color: "#2aa3b3" },
];

export function allProviders(custom: Provider[]): Provider[] {
  return [...BUILTIN_PROVIDERS, ...custom];
}

/** Todos los proveedores en el orden elegido por el usuario. */
export function orderedProviders(custom: Provider[], order: string[]): Provider[] {
  const rank = (p: Provider) => {
    const index = order.indexOf(p.id);
    return index < 0 ? order.length : index;
  };
  return allProviders(custom)
    .map((p, i) => [p, i] as const)
    .sort((a, b) => rank(a[0]) - rank(b[0]) || a[1] - b[1])
    .map(([p]) => p);
}

/** Dirección de una pestaña para mostrarla: servidor, si es segura y si es ajena al servicio. */
export function originOf(url: string, providerUrl: string): { host: string; secure: boolean; foreign: boolean } {
  const host = (value: string) => {
    try {
      return new URL(value).host.replace(/^www\./, "");
    } catch {
      return "";
    }
  };
  const current = host(url);
  const home = host(providerUrl);
  const foreign = !!home && current !== home && !current.endsWith(`.${home}`);
  return { host: current, secure: url.startsWith("https://"), foreign };
}

/** Proveedor de una pestaña; si se eliminó el servicio personalizado, uno genérico. */
export function providerOf(id: string, custom: Provider[]): Provider {
  return allProviders(custom).find((p) => p.id === id) ?? { id, name: "Web", url: "about:blank", color: "#777777" };
}

/** Normaliza lo que escribe el usuario; solo http/https. */
export function normalizeUrl(input: string): string | null {
  const text = input.trim();
  if (!text || /\s/.test(text)) return null;
  const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`;
  try {
    const url = new URL(candidate);
    const local = url.hostname === "localhost";
    if ((url.protocol !== "http:" && url.protocol !== "https:") || (!local && !url.hostname.includes("."))) return null;
    return url.href;
  } catch {
    return null;
  }
}
