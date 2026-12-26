import { addDoc, arrayUnion, collection, deleteField, doc, serverTimestamp, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { db } from "./firebase";
import { today } from "./dates";
import { memberCard } from "./meetings";
import type { ImpactFamily, ImpactMember, Soul, UserProfile } from "./types";

export * from "./meetings";

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/**
 * Les familles d'impact proposées pour une âme, la plus proche d'abord :
 * même quartier en premier, puis quartier approchant ; FI jeunes en tête pour les moins de 25 ans.
 */
export function suggestImpact(soul: Pick<Soul, "neighborhood" | "young" | "age">, list: ImpactFamily[]) {
  const q = norm(soul.neighborhood ?? "");
  const score = (f: ImpactFamily) => {
    let sc = 0;
    for (const x of f.quartiers.map(norm)) {
      if (!q || !x) continue;
      if (x === q) sc = Math.max(sc, 3);
      else if (x.includes(q) || q.includes(x)) sc = Math.max(sc, 2);
      else if (x.split(" ").some(w => w.length > 3 && q.split(" ").includes(w))) sc = Math.max(sc, 1);
    }
    return sc;
  };
  const wanted = (soul.age != null ? soul.age < 25 : soul.young) ? "FIJ" : "FI";
  return list
    .map(f => ({ f, near: score(f) }))
    .sort((a, b) => (b.near - a.near) || (Number(b.f.kind === wanted) - Number(a.f.kind === wanted)) || a.f.name.localeCompare(b.f.name, "fr"));
}

export type ImpactData = Omit<ImpactFamily, "id">;
export const createImpact = (d: ImpactData) => addDoc(collection(db, "impactFamilies"), d);
export const updateImpact = (id: string, d: Partial<ImpactData>) => updateDoc(doc(db, "impactFamilies", id), d);
/** Supprime la famille d'impact et détache ses âmes et ses pilotes (les présences déjà notées restent sur les fiches). */
export async function deleteImpact(uid: string, fi: ImpactFamily, souls: Soul[], workers: UserProfile[]) {
  const ops: ((b: ReturnType<typeof writeBatch>) => void)[] = [
    ...souls.filter(s => s.impactFamilyId === fi.id).flatMap(s => [
      (b: ReturnType<typeof writeBatch>) => { b.update(doc(db, "souls", s.id), { impactFamilyId: null, impactSince: null, updatedAt: serverTimestamp(), updatedBy: uid }); },
      (b: ReturnType<typeof writeBatch>) => { b.delete(doc(db, "impactMembers", s.id)); }]),
    ...workers.filter(w => w.impactFamilyId === fi.id).map(w => (b: ReturnType<typeof writeBatch>) => { b.update(doc(db, "users", w.id), { impactFamilyId: null }); }),
    b => { b.delete(doc(db, "impactFamilies", fi.id)); }
  ];
  for (let i = 0; i < ops.length; i += 400) { const b = writeBatch(db); ops.slice(i, i + 400).forEach(f => f(b)); await b.commit(); }
}

/** Remet à jour les cartes des pilotes après un changement de fiche. */
export async function syncMembers(list: { id: string; card: ReturnType<typeof memberCard> }[]) {
  for (let i = 0; i < list.length; i += 400) {
    const b = writeBatch(db);
    for (const { id, card } of list.slice(i, i + 400)) { if (card) b.set(doc(db, "impactMembers", id), card); else b.delete(doc(db, "impactMembers", id)); }
    await b.commit();
  }
}

/** Attribue (ou retire) la famille d'impact : l'âme apparaît aussitôt chez le pilote et le copilote. */
export async function assignImpact(uid: string, soul: Soul, fi: ImpactFamily | null) {
  const since = fi ? today() : null;
  const card = memberCard({ ...soul, impactFamilyId: fi?.id ?? null, impactSince: since });
  const b = writeBatch(db);
  b.update(doc(db, "souls", soul.id), {
    impactFamilyId: fi?.id ?? null, impactSince: since, impactNotifiedAt: deleteField(), impactContactSentAt: deleteField(),
    history: arrayUnion({ at: new Date().toISOString(), by: uid, text: fi ? `Famille d'impact : ${fi.name}` : "Retirée de sa famille d'impact" }),
    updatedAt: serverTimestamp(), updatedBy: uid
  });
  if (card) b.set(doc(db, "impactMembers", soul.id), card); else b.delete(doc(db, "impactMembers", soul.id));
  await b.commit();
}

// ---------- Rapport du pilote ----------
export const impactReportId = (date: string, fiId: string) => `${date}_${fiId}`;
const reportBase = (fi: ImpactFamily, date: string) => ({ campusId: fi.campusId, impactFamilyId: fi.id, date });

/** Présente ou absente avec la raison : écrit dans le rapport de la rencontre et sur la fiche de l'âme. */
export async function markMeeting(uid: string, fi: ImpactFamily, date: string, m: Pick<ImpactMember, "id" | "name">, present: boolean, reason: string | null = null) {
  const b = writeBatch(db);
  b.set(doc(db, "impactReports", impactReportId(date, fi.id)), {
    ...reportBase(fi, date), held: true, entries: { [m.id]: { name: m.name, present, reason: present ? null : reason } }, updatedAt: serverTimestamp(), updatedBy: uid
  }, { merge: true });
  b.update(doc(db, "souls", m.id), { [`impactLog.${date}`]: { p: present, r: present ? null : reason, fi: fi.id }, updatedAt: serverTimestamp(), updatedBy: uid });
  await b.commit();
}
export const validateMeeting = (me: UserProfile, fi: ImpactFamily, date: string, comment: string, held = true) =>
  setDoc(doc(db, "impactReports", impactReportId(date, fi.id)), {
    ...reportBase(fi, date), held, comment, validatedAt: serverTimestamp(), validatedBy: me.id, validatedByName: me.name
  }, { merge: true });

/** Exemples fictifs pour le campus de démonstration. */
export const DEMO_IMPACT: Omit<ImpactData, "campusId">[] = [
  { name: "FI Bastos", kind: "FI", quartiers: ["Bastos", "Etoudi"], pilotName: "Pilote Bastos", pilotPhone: "690000101", copilotName: "Copilote Bastos", copilotPhone: "690000103", hostName: "Hôte Bastos", hostPhone: "690000102" },
  { name: "FI Essos", kind: "FI", quartiers: ["Essos", "Mimboman"], pilotName: "Pilote Essos", pilotPhone: "690000201", copilotName: "Copilote Essos", copilotPhone: "690000203", hostName: "Hôte Essos", hostPhone: "690000202" },
  { name: "FI Biyem-Assi", kind: "FI", quartiers: ["Biyem-Assi", "Mendong"], pilotName: "Pilote Biyem-Assi", pilotPhone: "690000301", copilotName: "Copilote Biyem-Assi", copilotPhone: "690000303", hostName: "Hôte Biyem-Assi", hostPhone: "690000302" },
  { name: "FI Ngousso", kind: "FI", quartiers: ["Ngousso", "Emana", "Omnisport"], pilotName: "Pilote Ngousso", pilotPhone: "690000401", copilotName: "Copilote Ngousso", copilotPhone: "690000403", hostName: "Hôte Ngousso", hostPhone: "690000402" },
  { name: "FI Odza", kind: "FI", quartiers: ["Odza", "Mvog-Mbi", "Nkolbisson"], pilotName: "Pilote Odza", pilotPhone: "690000501", copilotName: "Copilote Odza", copilotPhone: "690000503", hostName: "Hôte Odza", hostPhone: "690000502" },
  { name: "FI Jeunes Centre", kind: "FIJ", quartiers: ["Bastos", "Essos", "Ngousso", "Emana", "Omnisport", "Etoudi", "Mimboman"], pilotName: "Pilote Jeunes Centre", pilotPhone: "690000601", copilotName: "Copilote Jeunes Centre", copilotPhone: "690000603", hostName: "Hôte Jeunes Centre", hostPhone: "690000602" },
  { name: "FI Jeunes Sud", kind: "FIJ", quartiers: ["Biyem-Assi", "Mendong", "Odza", "Mvog-Mbi", "Nkolbisson"], pilotName: "Pilote Jeunes Sud", pilotPhone: "690000701", copilotName: "Copilote Jeunes Sud", copilotPhone: "690000703", hostName: "Hôte Jeunes Sud", hostPhone: "690000702" }
];
