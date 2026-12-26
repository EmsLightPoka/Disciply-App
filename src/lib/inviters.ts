import type { Soul, UserProfile } from "./types";

export type InviterKind = "worker" | "soul" | "external";
export interface Inviter { key: string; name: string; kind: InviterKind; id?: string; invited: Soul[]; }

export const normName = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Relie un nom écrit à une personne connue. En cas d'homonymes, on ne devine pas. */
export function findInviter(name: string, workers: UserProfile[], souls: Soul[]): { id: string; kind: "worker" | "soul" } | null {
  const n = normName(name);
  if (!n) return null;
  const w = workers.filter(x => normName(x.name) === n);
  if (w.length) return w.length === 1 ? { id: w[0].id, kind: "worker" } : null;
  const s = souls.filter(x => normName(x.name) === n);
  return s.length === 1 ? { id: s[0].id, kind: "soul" } : null;
}

/** Qui invite le plus ? `list` : les âmes de la période ; `souls` : toutes celles qu'on peut reconnaître comme inviteurs. */
export function rankInviters(list: Soul[], workers: UserProfile[], souls: Soul[]): Inviter[] {
  const byId = new Map<string, { name: string }>([...workers, ...souls].map(p => [p.id, p]));
  const out = new Map<string, Inviter>();
  for (const s of list) {
    const written = s.inviter?.trim();
    if (!written) continue;
    const link = s.inviterId && s.inviterKind ? { id: s.inviterId, kind: s.inviterKind } : findInviter(written, workers, souls.filter(x => x.id !== s.id));
    const key = link ? link.id : `ext:${normName(written)}`;
    const cur = out.get(key) ?? { key, name: (link && byId.get(link.id)?.name) || written, kind: link?.kind ?? "external", id: link?.id, invited: [] };
    cur.invited.push(s);
    out.set(key, cur);
  }
  return [...out.values()].sort((a, b) => b.invited.length - a.invited.length || a.name.localeCompare(b.name, "fr"));
}
