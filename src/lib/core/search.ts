// Puntuación del buscador global. Solo mira títulos, nombres y direcciones que la
// aplicación ya guarda: nunca el contenido de las páginas.

export type Group = "tabs" | "mosaics" | "actions" | "providers" | "workspaces" | "closed";

export interface Entry {
  group: Group;
  label: string;
  /** Texto adicional por el que también se puede encontrar. */
  extra?: string;
}

export const fold = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** 0 = no coincide. Cuanto mayor, más arriba. */
export function score(query: string, label: string, extra = ""): number {
  const q = fold(query.trim());
  if (!q) return 1;
  const main = fold(label);
  if (main.startsWith(q)) return 100;
  if (main.includes(` ${q}`)) return 80;
  if (main.includes(q)) return 60;
  const all = `${main} ${fold(extra)}`;
  if (q.split(/\s+/).every((word) => all.includes(word))) return 30;
  // Iniciales salteadas: «nct» encuentra «Nueva conversación».
  let at = 0;
  for (const char of main) if (char === q[at]) at += 1;
  return q.length > 1 && at === q.length ? 10 : 0;
}

/**
 * Resultados agrupados: primero el grupo con la mejor coincidencia y, dentro de él, por
 * puntuación respetando el orden de entrada en los empates.
 */
export function rank<T extends Entry>(query: string, entries: T[], limit = 8): { group: Group; items: T[] }[] {
  const order: Group[] = ["tabs", "mosaics", "actions", "providers", "workspaces", "closed"];
  return order
    .map((group) => {
      const scored = entries
        .filter((e) => e.group === group)
        .map((item, index) => ({ item, index, value: score(query, item.label, item.extra) }))
        .filter((s) => s.value > 0)
        .sort((a, b) => b.value - a.value || a.index - b.index)
        .slice(0, limit);
      return { group, best: scored[0]?.value ?? 0, items: scored.map((s) => s.item) };
    })
    .filter((g) => g.items.length)
    .sort((a, b) => b.best - a.best || order.indexOf(a.group) - order.indexOf(b.group))
    .map(({ group, items }) => ({ group, items }));
}
