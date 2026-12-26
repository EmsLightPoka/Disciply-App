import type { Attendance, FollowStatus, LifeEvent, LifeEventKind, Settings, Soul, Step } from "./types";
import { lastSundays } from "./dates";

export const stepCount = (s: Soul, settings: Settings) => settings.steps.filter(st => s.steps?.[st.id]).length;
export const nextStep = (s: Soul, settings: Settings) => settings.steps.find(st => !s.steps?.[st.id]) ?? null;

/** Index des présences confirmées (P ou A) : soulId -> date -> présence. Les « en attente » sont à part. */
export function indexAttendance(list: Attendance[]): Map<string, Map<string, Attendance>> {
  const m = new Map<string, Map<string, Attendance>>();
  for (const a of list) {
    if (a.pending) continue;
    if (!m.has(a.soulId)) m.set(a.soulId, new Map());
    m.get(a.soulId)!.set(a.date, a);
  }
  return m;
}

/** Nombre de dimanches d'absence consécutifs, en remontant depuis `upTo` (les dimanches non pointés arrêtent le compte). */
export function absenceStreak(byDate: Map<string, Attendance> | undefined, upTo: string): number {
  if (!byDate) return 0;
  let n = 0;
  for (const d of lastSundays(26, upTo).reverse()) {
    const a = byDate.get(d);
    if (!a) { if (n === 0) continue; break; }
    if (a.present) break;
    n++;
  }
  return n;
}

/** Plus longue série de dimanches de présence de suite, sur les six derniers mois. Un dimanche non pointé arrête la série. */
export function bestPresenceRun(byDate: Map<string, Attendance> | undefined, upTo: string): number {
  let best = 0, run = 0;
  for (const d of lastSundays(26, upTo)) {
    run = byDate?.get(d)?.present ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

export const isRegularity = (st: Step) => st.id === "regularite";
/** Description de l'étape, avec l'objectif de dimanches choisi dans Réglages. */
export const stepText = (st: Step, settings: Settings) =>
  isRegularity(st) ? st.description.replace(/\d+(?=\s+dimanches?)/, String(settings.regularityGoal)) : st.description;
/** Choix proposés pour le détail d'une étape. Vide : le détail s'écrit librement. */
export function stepChoices(st: Step, settings: Settings, impactNames: string[]): string[] {
  return st.id === "service" ? settings.departments : st.id === "pcnc" ? settings.pcncLevels : st.id === "famille-impact" ? impactNames : [];
}

export const FOLLOW_LABEL: Record<FollowStatus, string> = { todo: "À contacter", contacted: "Contactée", following: "En suivi", integrated: "Intégrée" };
export const FOLLOW_ORDER: FollowStatus[] = ["todo", "contacted", "following", "integrated"];
/** Où en est le suivi : le choix fait à la main, sinon « Contactée » dès que l'âme a répondu à un appel. */
export function followOf(s: Soul): FollowStatus {
  const answered = s.lastContact?.answered ? s.lastContact.at : null;
  if (s.follow && !(s.follow.status === "todo" && answered && answered > s.follow.at)) return s.follow.status;
  return answered ? "contacted" : "todo";
}

export type SoulSort = "name" | "recent" | "priority" | "steps";
export function sortSouls(list: Soul[], by: SoulSort, settings: Settings, streak: (id: string) => number): Soul[] {
  const byName = (a: Soul, b: Soul) => a.name.localeCompare(b.name, "fr");
  const alert = (s: Soul) => (streak(s.id) >= settings.absenceThreshold ? 0 : 1);
  return [...list].sort((a, b) =>
    (by === "recent" ? b.arrivalDate.localeCompare(a.arrivalDate)
      : by === "priority" ? FOLLOW_ORDER.indexOf(followOf(a)) - FOLLOW_ORDER.indexOf(followOf(b)) || alert(a) - alert(b)
      : by === "steps" ? stepCount(b, settings) - stepCount(a, settings) : 0) || byName(a, b));
}

/** soulId -> dimanches « en attente » (pas encore de retour). */
export function indexPending(list: Attendance[]): Map<string, Set<string>> {
  const m = new Map<string, Set<string>>();
  for (const a of list) if (a.pending) { if (!m.has(a.soulId)) m.set(a.soulId, new Set()); m.get(a.soulId)!.add(a.date); }
  return m;
}

/** Tranches d'âge utilisées pour l'attribution des faiseurs. */
export function ageBand(age?: number | null): string | null {
  if (age == null || Number.isNaN(age)) return null;
  return age < 25 ? "Moins de 25 ans" : age < 35 ? "25 à 34 ans" : age < 50 ? "35 à 49 ans" : "50 ans et plus";
}

export const initials = (name: string) => name.trim().split(/\s+/).map(w => w[0]).slice(0, 2).join("").toUpperCase();

export function normalizePhone(p: string) { return p.replace(/[^\d+]/g, ""); }
export function telHref(p: string) { const n = normalizePhone(p); return `tel:${n.startsWith("+") || n.length > 9 ? n : "+237" + n}`; }
export function waHref(p: string) { let n = normalizePhone(p).replace(/^\+/, ""); if (n.length <= 9) n = "237" + n; return `https://wa.me/${n}`; }

/** Numéro étranger (déjà en indicatif international, hors Cameroun) : on le laisse tel quel. */
function isForeign(p: string) { const n = normalizePhone(p); return n.startsWith("+") && !n.startsWith("+237") && !n.startsWith("237"); }

/** Numéro national à 9 chiffres (le +237, le 237 ou un 0 de tête sont retirés). Vide si ce n'est pas un numéro camerounais exploitable. */
export function nationalPhone(p: string): string {
  if (!p) return "";
  let n = normalizePhone(p).replace(/^\+/, "");
  if (n.startsWith("237")) n = n.slice(3);
  n = n.replace(/^0+/, "");
  return n;
}

/** Deux numéros désignent-ils la même personne ? (comparaison sur le numéro national à 9 chiffres) */
export function samePhone(a: string, b: string): boolean {
  const x = nationalPhone(a), y = nationalPhone(b);
  if (x.length < 8 || y.length < 8) return false;
  return x === y || x.endsWith(y) || y.endsWith(x);
}

/** Message d'erreur si le numéro n'est pas valide, sinon null. Un champ vide est accepté (le téléphone est facultatif). */
export function phoneError(p: string): string | null {
  const raw = (p ?? "").trim();
  if (!raw) return null;
  if (isForeign(raw)) return null;
  const n = nationalPhone(raw);
  if (n.length !== 9) return "Un numéro camerounais a 9 chiffres (ex. 6 95 00 00 00). Pour l'étranger, mets l'indicatif, ex. +33…";
  if (!/^[26]/.test(n)) return "Un numéro camerounais commence par 6 (mobile) ou 2 (fixe).";
  return null;
}

/** Affichage lisible : « 6 95 00 00 00 » (national) ou le numéro étranger tel quel. */
export function formatPhone(p: string): string {
  if (!p) return "";
  if (isForeign(p)) return normalizePhone(p);
  const n = nationalPhone(p);
  if (n.length !== 9) return p;
  return `${n[0]} ${n.slice(1, 3)} ${n.slice(3, 5)} ${n.slice(5, 7)} ${n.slice(7, 9)}`;
}

/** La raison d'absence si elle en est vraiment une. « Autre raison » ou « Motif non indiqué » ne disent rien : null. */
export function givenReason(r?: string | null): string | null {
  const t = (r ?? "").trim();
  return !t || /^(autres?( raisons?)?|(motif|raison) non indiquée?)$/i.test(t) ? null : t;
}

/** Lien d'invitation d'un groupe WhatsApp, nettoyé (sans paramètres). Null si ce n'en est pas un. */
export function groupLink(raw: string): string | null {
  const m = raw.trim().match(/^(?:https?:\/\/)?chat\.whatsapp\.com\/(?:invite\/)?([A-Za-z0-9_-]{10,64})\/?(?:[?#].*)?$/i);
  return m ? `https://chat.whatsapp.com/${m[1]}` : null;
}

export const STATUS_LABEL = { NC: "Nouveau converti", NA: "Nouvel arrivant" } as const;

/** Jours avant le prochain anniversaire (0 = aujourd'hui), ou null si la date manque. */
export function daysUntilBirthday(birthday?: string | null): number | null {
  if (!birthday) return null;
  const b = new Date(birthday + "T00:00:00");
  if (Number.isNaN(b.getTime())) return null;
  const now = new Date();
  const today0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  let next = new Date(today0.getFullYear(), b.getMonth(), b.getDate());
  if (next.getTime() < today0.getTime()) next = new Date(today0.getFullYear() + 1, b.getMonth(), b.getDate());
  return Math.round((next.getTime() - today0.getTime()) / 864e5);
}

/** « 3 janvier » à partir d'une date ISO. */
export function dayMonth(birthday?: string | null): string {
  if (!birthday) return "";
  const b = new Date(birthday + "T00:00:00");
  if (Number.isNaN(b.getTime())) return "";
  return b.toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
}

/** Avant le culte (samedi) : âme dont la présence n'est pas encore confirmée cette semaine. */
export function toConfirmPresence(s: Soul): boolean {
  if (s.noContact || s.state !== "active") return false;
  const lc = s.lastContact;
  if (lc && lc.willCome != null) {
    const age = (Date.now() - new Date(lc.at).getTime()) / 864e5;
    if (age <= 6) return false; // déjà confirmée cette semaine
  }
  return true;
}

export const LIFE_LABEL: Record<LifeEventKind, string> = { naissance: "Naissance", mariage: "Mariage", deuil: "Deuil", maladie: "Maladie", autre: "Moment de vie" };

/** Moment de vie à marquer : le plus proche dont la date tombe dans les 7 jours à venir ou les 14 derniers jours. */
export function lifeToMark(s: Soul, aheadDays = 7, pastDays = 14): LifeEvent | null {
  if (s.noContact || !s.lifeEvents?.length) return null;
  const now = Date.now();
  const near = s.lifeEvents
    .map(e => ({ e, d: (new Date(e.date + "T00:00:00").getTime() - now) / 864e5 }))
    .filter(x => x.d <= aheadDays && x.d >= -pastDays)
    .sort((a, b) => Math.abs(a.d) - Math.abs(b.d));
  return near[0]?.e ?? null;
}

/** Nouvelle âme à appeler dans les 72 premières heures (reçue récemment, pas encore jointe). */
export function toFollowUp(s: Soul, days = 3): boolean {
  if (s.noContact || s.state !== "active") return false;
  if (!s.arrivalDate) return false;
  const arrived = new Date(s.arrivalDate + "T00:00:00").getTime();
  const age = (Date.now() - arrived) / 864e5;
  if (age < 0 || age > days) return false;
  return !(s.lastContact?.answered);
}
