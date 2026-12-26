import { followOf } from "./souls";
import type { Soul } from "./types";

/** Hommes, femmes et sexe non précisé (fiches importées). */
export interface Count { n: number; h: number; f: number; x: number; }
export interface ServiceLine { sv: string; nc: Count; na: Count; total: Count; assigned: number; contacted: number; }

const count = (l: Soul[]): Count => {
  const h = l.filter(s => s.gender === "H").length, f = l.filter(s => s.gender === "F").length;
  return { n: l.length, h, f, x: l.length - h - f };
};
const line = (sv: string, l: Soul[]): ServiceLine => ({
  sv, nc: count(l.filter(s => s.status === "NC")), na: count(l.filter(s => s.status === "NA")), total: count(l),
  assigned: l.filter(s => s.makerId).length, contacted: l.filter(s => followOf(s) !== "todo").length
});

/** Arrivées d'un dimanche, culte par culte, et comparaison avec le dernier dimanche précédent qui a reçu des âmes. */
export function serviceReport(souls: Soul[], date: string, services: string[], sundays: string[]) {
  const arrived = souls.filter(s => s.arrivalDate === date);
  const other = arrived.filter(s => !services.includes(s.service));
  const lines = services.map(sv => line(sv, arrived.filter(s => s.service === sv)));
  if (other.length) lines.push(line("Autre culte", other));
  const prevDate = sundays.filter(d => d < date && souls.some(s => s.arrivalDate === d)).sort().pop() ?? null;
  return { lines, total: line("Total", arrived), prev: prevDate ? { date: prevDate, ...line("Total", souls.filter(s => s.arrivalDate === prevDate)) } : null };
}

export const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : "=");
/** « 2 H, 3 F », et « 1 non précisé » seulement s'il y en a. */
export const genderText = (c: Count) => `${c.h} H, ${c.f} F${c.x ? `, ${c.x} non précisé${c.x > 1 ? "s" : ""}` : ""}`;
