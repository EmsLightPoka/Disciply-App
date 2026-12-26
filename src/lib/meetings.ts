import { addDays, iso, today } from "./dates";
import type { ImpactEntry, ImpactFamily, ImpactMember, ImpactReport, Soul } from "./types";

// ---------- Rencontres : FI jeunes le mardi, FI le jeudi, rapport à valider le lendemain ----------
export const meetingDay = (k: ImpactFamily["kind"]) => (k === "FIJ" ? "mardi" : "jeudi");
export const dueDay = (k: ImpactFamily["kind"]) => (k === "FIJ" ? "mercredi" : "vendredi");

/** Les n dernières rencontres, de la plus récente à la plus ancienne (celle d'aujourd'hui comprise). */
export function lastMeetings(kind: ImpactFamily["kind"], n: number, ref = new Date()): string[] {
  const d = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
  d.setDate(d.getDate() - ((d.getDay() - (kind === "FIJ" ? 2 : 4) + 7) % 7));
  return Array.from({ length: n }, (_, i) => addDays(iso(d), -7 * i));
}

export type ReportState = "done" | "open" | "due" | "late";
/** open : la rencontre est aujourd'hui ; due : à valider aujourd'hui ; late : le jour de validation est passé. */
export function reportState(r: Pick<ImpactReport, "validatedAt"> | null | undefined, date: string, now = today()): ReportState {
  if (r?.validatedAt) return "done";
  const due = addDays(date, 1);
  return now < due ? "open" : now === due ? "due" : "late";
}

/** Présences d'une âme aux rencontres, de la plus récente à la plus ancienne. */
export const participation = (s: Pick<Soul, "impactLog">): [string, ImpactEntry][] =>
  Object.entries(s.impactLog ?? {}).sort((a, b) => b[0].localeCompare(a[0]));

/** Rencontres de la semaine qui finit ce dimanche : présences et absences des âmes suivies. */
export function impactWeek(list: Soul[], week: string) {
  const from = addDays(week, -6);
  let present = 0;
  const absent: { name: string; reason: string }[] = [];
  for (const s of list) for (const [d, e] of Object.entries(s.impactLog ?? {})) {
    if (d < from || d > week) continue;
    if (e.p) present++; else absent.push({ name: s.name, reason: e.r || "raison non indiquée" });
  }
  return { present, absent };
}

// ---------- Âmes d'une famille d'impact ----------
/** La carte visible par le pilote, ou null si l'âme n'a pas (ou plus) à y figurer. */
export function memberCard(s: Soul): Omit<ImpactMember, "id"> | null {
  if (!s.impactFamilyId || s.state === "exited") return null;
  return {
    campusId: s.campusId, impactFamilyId: s.impactFamilyId, name: s.name, phone: s.noContact ? "" : s.phone ?? "", gender: s.gender,
    age: s.age ?? null, neighborhood: s.neighborhood ?? "", since: s.impactSince ?? s.arrivalDate, noContact: !!s.noContact
  };
}
/** La carte enregistrée correspond-elle encore à la fiche ? */
export function sameCard(card: ReturnType<typeof memberCard>, saved: ImpactMember | null | undefined): boolean {
  if (!card || !saved) return !card && !saved;
  return (Object.keys(card) as (keyof typeof card)[]).every(k => card[k] === saved[k]);
}
