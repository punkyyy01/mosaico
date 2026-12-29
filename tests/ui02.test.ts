import { describe, expect, it } from "vitest";
import { orderedProviders, originOf } from "../src/lib/core/providers";
import { rank, score, type Entry } from "../src/lib/core/search";

describe("proveedores", () => {
  it("aplica el orden elegido y deja los nuevos al final", () => {
    const ids = orderedProviders([], ["gemini", "claude"]).map((p) => p.id);
    expect(ids.slice(0, 3)).toEqual(["gemini", "claude", "chatgpt"]);
    expect(ids).toHaveLength(6);
  });

  it("señala cuándo la página no es la del servicio", () => {
    expect(originOf("https://claude.ai/code/x", "https://claude.ai/code/")).toEqual({ host: "claude.ai", secure: true, foreign: false });
    expect(originOf("https://accounts.google.com/signin", "https://claude.ai/").foreign).toBe(true);
    expect(originOf("https://claude.ai.evil.test/", "https://claude.ai/").foreign).toBe(true);
    expect(originOf("http://gemini.google.com/", "https://gemini.google.com/").secure).toBe(false);
  });
});

describe("buscador", () => {
  const entries: Entry[] = [
    { group: "actions", label: "Nueva conversación" },
    { group: "tabs", label: "Plan de viaje", extra: "Claude https://claude.ai" },
    { group: "providers", label: "Claude" },
  ];

  it("ordena por coincidencia, sin acentos", () => {
    expect(score("conversacion", "Nueva conversación")).toBeGreaterThan(0);
    expect(rank("claude", entries).map((g) => g.group)).toEqual(["providers", "tabs"]);
    expect(rank("viaje", entries)[0].items[0].label).toBe("Plan de viaje");
    expect(rank("zzz", entries)).toEqual([]);
  });

  it("sin texto muestra primero las pestañas", () => {
    expect(rank("", entries)[0].group).toBe("tabs");
  });
});
