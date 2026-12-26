import {
  addDoc, arrayUnion, collection, deleteDoc, deleteField, doc, getDocs, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch
} from "firebase/firestore";
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, updateProfile } from "firebase/auth";
import { auth, db } from "./firebase";
import type { FollowStatus, FamilyReport, Invitation, MakerReport, Role, ServiceSlot, Settings, Soul, UserProfile } from "./types";
import { DEFAULT_SETTINGS } from "./types";
import { addDays, fromIso, today } from "./dates";

const stamp = (uid: string) => ({ updatedAt: serverTimestamp(), updatedBy: uid });
const hist = (by: string, text: string) => arrayUnion({ at: new Date().toISOString(), by, text });

// ---------- Installation et comptes ----------
/** Le tout premier compte : administrateur de l'application, avec le premier campus. */
export async function bootstrapMaster(name: string, email: string, password: string, campusName: string, city: string) {
  let user = auth.currentUser && auth.currentUser.email?.toLowerCase() === email.toLowerCase() ? auth.currentUser : null;
  if (!user) {
    try { user = (await createUserWithEmailAndPassword(auth, email, password)).user; }
    catch (e) {
      // Un essai précédent a pu créer le compte sans finir l'installation : on reprend avec le même mot de passe.
      if ((e as { code?: string }).code !== "auth/email-already-in-use") throw e;
      user = (await signInWithEmailAndPassword(auth, email, password)).user;
    }
  }
  await updateProfile(user, { displayName: name });
  const b = writeBatch(db);
  b.set(doc(db, "users", user.uid), { name, email, role: "master", campusId: null, familyId: null, active: true, createdAt: serverTimestamp() });
  b.set(doc(db, "meta", "bootstrap"), { masterId: user.uid, at: serverTimestamp() });
  await b.commit();
  const campusId = await createCampus(campusName, city);
  await updateDoc(doc(db, "users", user.uid), { campusId });
}

export async function createCampus(name: string, city: string) {
  const ref = await addDoc(collection(db, "campuses"), { name, city });
  await setDoc(doc(db, "settings", ref.id), { ...DEFAULT_SETTINGS, churchName: name });
  return ref.id;
}
export const switchCampus = (uid: string, campusId: string) => updateDoc(doc(db, "users", uid), { campusId });

export async function acceptInvitation(inv: Invitation, name: string, phone: string, gender: "F" | "H", password: string) {
  const cred = await createUserWithEmailAndPassword(auth, inv.email, password);
  await updateProfile(cred.user, { displayName: name });
  const b = writeBatch(db);
  b.set(doc(db, "users", cred.user.uid), {
    name, email: inv.email, phone, gender, role: inv.role, campusId: inv.campusId, familyId: inv.familyId,
    ...(inv.impactFamilyId ? { impactFamilyId: inv.impactFamilyId } : {}),
    active: true, inviteId: inv.id, createdAt: serverTimestamp()
  });
  b.update(doc(db, "invitations", inv.id), { usedBy: cred.user.uid, usedAt: serverTimestamp() });
  await b.commit();
}

function randomId(len = 24) {
  const a = new Uint8Array(len); crypto.getRandomValues(a);
  return Array.from(a, x => "abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"[x % 56]).join("");
}

export async function createInvitation(me: UserProfile, data: {
  name: string; email: string; role: Role; campusId: string | null; campusName?: string; familyId: string | null; familyName?: string; gender?: "F" | "H";
  impactFamilyId?: string; impactFamilyName?: string;
}) {
  const id = randomId();
  const clean = Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined));
  await setDoc(doc(db, "invitations", id), {
    ...clean, email: data.email.trim().toLowerCase(), createdBy: me.id, createdByName: me.name, createdAt: serverTimestamp(), usedBy: null
  });
  return id;
}
export const inviteLink = (id: string) => `${location.origin}/invitation/${id}`;
export const updateUser = (id: string, data: Partial<UserProfile>) => updateDoc(doc(db, "users", id), data);

// ---------- Photo de profil ----------
/** La vignette va dans le profil (listes), la grande photo à part (chargée seulement quand on l'ouvre). */
export async function savePhoto(uid: string, p: { thumb: string; full: string }) {
  const b = writeBatch(db);
  b.update(doc(db, "users", uid), { photo: p.thumb });
  b.set(doc(db, "photos", uid), { image: p.full, updatedAt: serverTimestamp() });
  await b.commit();
}
export async function removePhoto(uid: string) {
  const b = writeBatch(db);
  b.update(doc(db, "users", uid), { photo: null });
  b.delete(doc(db, "photos", uid));
  await b.commit();
}

// ---------- Réglages et familles ----------
export const saveSettings = (campusId: string, s: Settings) => setDoc(doc(db, "settings", campusId), s);
export const createFamily = (campusId: string, name: string, shepherdId: string | null) => addDoc(collection(db, "families"), { campusId, name, shepherdId });
export const updateFamily = (id: string, data: { name?: string; shepherdId?: string | null; whatsapp?: string | null }) => updateDoc(doc(db, "families", id), data);

// ---------- Programme de service ----------
/** Fenêtres d'enregistrement : faiseurs jusqu'à la fin du jour du culte, berger et assistant jusqu'au lendemain midi. */
export function serviceWindows(date: string) {
  const start = fromIso(date);
  const makersUntil = fromIso(addDays(date, 1));
  const leadersUntil = new Date(makersUntil); leadersUntil.setHours(12);
  return { opensAt: Timestamp.fromDate(start), makersUntil: Timestamp.fromDate(makersUntil), leadersUntil: Timestamp.fromDate(leadersUntil) };
}
export const serviceDocId = (campusId: string, date: string, slotIndex: number, familyId: string) => `${campusId}_${date}_${slotIndex}_${familyId}`;
export async function addService(campusId: string, date: string, slot: string, slotIndex: number, familyId: string) {
  await setDoc(doc(db, "services", serviceDocId(campusId, date, slotIndex, familyId)), { campusId, date, slot, familyId, ...serviceWindows(date) });
}
export const removeService = (s: ServiceSlot) => deleteDoc(doc(db, "services", s.id));

// ---------- Âmes ----------
export async function createSoul(me: UserProfile, campusId: string, data: Omit<Soul, "id" | "steps" | "state" | "history" | "campusId">, service?: ServiceSlot) {
  return addDoc(collection(db, "souls"), {
    ...data, campusId, steps: {}, state: "active",
    ...(service ? { serviceId: service.id, makersUntil: service.makersUntil } : {}),
    history: [{ at: new Date().toISOString(), by: me.id, text: service ? `Enregistrée au ${service.slot} du ${service.date.split("-").reverse().join("/")}` : "Âme enregistrée" }],
    createdAt: serverTimestamp(), createdBy: me.id, ...stamp(me.id)
  });
}
export const updateSoul = (uid: string, id: string, data: Partial<Soul>) => updateDoc(doc(db, "souls", id), { ...data, ...stamp(uid) });

export const validateStep = (uid: string, soulId: string, stepId: string, label: string, date: string, detail?: string) =>
  updateDoc(doc(db, "souls", soulId), {
    [`steps.${stepId}`]: { date, by: uid, ...(detail ? { detail } : {}) }, history: hist(uid, `Étape validée : ${label}`), ...stamp(uid)
  });
export const cancelStep = (uid: string, soulId: string, stepId: string, label: string) =>
  updateDoc(doc(db, "souls", soulId), { [`steps.${stepId}`]: deleteField(), history: hist(uid, `Étape annulée : ${label}`), ...stamp(uid) });

export const setFollow = (uid: string, soulId: string, status: FollowStatus, label: string) =>
  updateDoc(doc(db, "souls", soulId), { follow: { status, at: new Date().toISOString(), by: uid }, history: hist(uid, `Suivi : ${label}`), ...stamp(uid) });

export const setFormation = (uid: string, soulId: string, name: string, status: "started" | "done" | null) =>
  updateDoc(doc(db, "souls", soulId), {
    [`formations.${name}`]: status ? { status, date: today() } : deleteField(),
    history: hist(uid, status === "started" ? `Formation commencée : ${name}` : status === "done" ? `Formation terminée : ${name}` : `Formation retirée : ${name}`),
    ...stamp(uid)
  });

export async function reportDifficulty(me: UserProfile, soulId: string, kind: string, text: string) {
  await updateDoc(doc(db, "souls", soulId), { difficulty: { kind, text, at: today() }, history: hist(me.id, `Difficulté signalée : ${kind}`), ...stamp(me.id) });
  await addNote(soulId, me.id, me.name, `${kind}${text ? " : " + text : ""}`, "difficulty");
}
export const resolveDifficulty = (uid: string, soulId: string) =>
  updateDoc(doc(db, "souls", soulId), { difficulty: null, history: hist(uid, "Difficulté résolue"), ...stamp(uid) });

/**
 * Attribue l'âme, ou la fait passer d'un faiseur à un autre, et prévient les personnes concernées dans l'app.
 * Les présences déjà pointées suivent l'âme : sans cela, le nouveau faiseur ne verrait ni l'historique ni les alertes.
 */
export async function assignSoul(me: UserProfile, soul: Soul, maker: UserProfile | null, previous?: UserProfile | null) {
  const att = await getDocs(query(collection(db, "attendances"),
    where("campusId", "==", soul.campusId), where("familyId", "==", soul.familyId), where("soulId", "==", soul.id)));
  const b = writeBatch(db);
  const from = soul.makerId && soul.makerId !== maker?.id ? previous?.name ?? "un autre faiseur" : null;
  b.update(doc(db, "souls", soul.id), {
    makerId: maker?.id ?? null, history: hist(me.id, maker ? `Attribuée à ${maker.name}${from ? ` (suivie avant par ${from})` : ""}` : "Retirée de son faiseur"), ...stamp(me.id)
  });
  att.docs.forEach(d => b.update(d.ref, { makerId: maker?.id ?? null }));
  const notify = (userId: string, n: { kind: "assigned" | "info"; title: string; body: string; link?: string }) =>
    b.set(doc(collection(db, "notifications")), { campusId: soul.campusId, userId, read: false, by: me.id, createdAt: serverTimestamp(), ...n });
  if (maker) notify(maker.id, {
    kind: "assigned", title: `${from ? "Âme transférée" : "Nouvelle âme"} : ${soul.name}`,
    body: [soul.phone && `Téléphone : ${soul.phone}`, soul.neighborhood && `Quartier : ${soul.neighborhood}`, `${soul.status === "NC" ? "Nouveau converti" : "Nouvel arrivant"}, ${soul.service}`, from && `Suivie avant par ${from}`].filter(Boolean).join(" · "),
    link: `/ames/${soul.id}`
  });
  // L'ancien faiseur ne voit plus la fiche : on le prévient, sans lien.
  if (maker && from && soul.makerId && soul.makerId !== me.id) notify(soul.makerId, {
    kind: "info", title: `${soul.name} est maintenant suivie par ${maker.name}`, body: `Transfert fait par ${me.name}. Merci pour ton suivi.`
  });
  await b.commit();
}

export const transferSoul = (uid: string, soulId: string, familyId: string, familyName: string) =>
  updateDoc(doc(db, "souls", soulId), { familyId, makerId: null, groupInvitedAt: null, groupJoinedAt: null, history: hist(uid, `Transférée vers la famille ${familyName}`), ...stamp(uid) });
export const exitSoul = (uid: string, soulId: string, reason: string) =>
  updateDoc(doc(db, "souls", soulId), { state: "exited", exitReason: reason, exitDate: today(), history: hist(uid, `Sortie du suivi : ${reason}`), ...stamp(uid) });
export const establishSoul = (uid: string, soulId: string) =>
  updateDoc(doc(db, "souls", soulId), { state: "established", exitDate: today(), history: hist(uid, "Disciple affermi"), ...stamp(uid) });
/** Retour dans le suivi. `makerId` : le même faiseur qu'avant, ou null pour passer par « À attribuer ». */
export const reinstateSoul = (uid: string, soulId: string, makerId: string | null) =>
  updateDoc(doc(db, "souls", soulId), { state: "active", makerId, becameMaker: deleteField(), exitReason: deleteField(), exitDate: deleteField(), history: hist(uid, "Réintégrée dans le suivi"), ...stamp(uid) });
export type ReinstateTo = { kind: "same"; maker: UserProfile } | { kind: "other"; maker: UserProfile } | { kind: "pool" } | { kind: "family"; id: string; name: string };
/** Réintégration : même faiseur, autre faiseur, « À attribuer », ou autre famille. Le faiseur qui la reçoit est prévenu. */
export async function reinstateTo(me: UserProfile, soul: Soul, to: ReinstateTo) {
  await reinstateSoul(me.id, soul.id, to.kind === "same" ? to.maker.id : null);
  if (to.kind === "other") await assignSoul(me, { ...soul, makerId: null }, to.maker);
  if (to.kind === "family") await transferSoul(me.id, soul.id, to.id, to.name);
  if (to.kind === "same" && to.maker.id !== me.id) await addDoc(collection(db, "notifications"), {
    campusId: soul.campusId, userId: to.maker.id, read: false, by: me.id, createdAt: serverTimestamp(),
    kind: "assigned", title: `${soul.name} revient dans le suivi`, body: "Tu la suivais déjà : reprends contact avec elle.", link: `/ames/${soul.id}`
  });
}

/** Suivi d'un appel ou d'un message : l'âme a répondu ou pas encore, avec un petit texte (repris dans le rapport du faiseur). */
export async function logContact(me: UserProfile, soulId: string, answered: boolean, text: string, willCome?: boolean | null) {
  const come = answered ? (willCome ?? null) : null;
  const comeTxt = come === true ? " · vient au culte" : come === false ? " · ne vient pas" : "";
  await updateDoc(doc(db, "souls", soulId), {
    lastContact: { at: new Date().toISOString(), answered, willCome: come, text, by: me.id, byName: me.name },
    history: hist(me.id, (answered ? `A répondu${comeTxt}` : "Pas encore de réponse") + (text ? " : " + text : "")), ...stamp(me.id)
  });
  await addNote(soulId, me.id, me.name, `${answered ? "A répondu" : "Pas encore répondu"}${comeTxt}${text ? " · " + text : ""}`, "call");
}
/** L'âme ne veut plus être contactée : c'est noté, daté et signé ; on peut le lever si elle le redemande. */
export const setNoContact = (me: UserProfile, soulId: string, on: boolean, reason = "") =>
  updateDoc(doc(db, "souls", soulId), {
    noContact: on ? { at: today(), by: me.id, byName: me.name, reason } : null,
    history: hist(me.id, on ? `Ne souhaite plus être contactée${reason ? " : " + reason : ""}` : "Accepte à nouveau d'être contactée"), ...stamp(me.id)
  });
export const markInvited = (uid: string, soulId: string) => updateDoc(doc(db, "souls", soulId), { lastInvite: today(), ...stamp(uid) });
export const markImpactNotified = (uid: string, soulId: string, who: string, fi: string) =>
  updateDoc(doc(db, "souls", soulId), { impactNotifiedAt: today(), history: hist(uid, `Contact envoyé ${who} de ${fi}`), ...stamp(uid) });
export const markImpactContactSent = (uid: string, soulId: string, fi: string) =>
  updateDoc(doc(db, "souls", soulId), { impactContactSentAt: today(), history: hist(uid, `Contact du pilote de ${fi} envoyé à l'âme`), ...stamp(uid) });

/** Groupe WhatsApp de la famille : WhatsApp ne laisse personne ajouter un membre de l'extérieur, on envoie donc le lien. */
export const markGroupInvited = (uid: string, soulId: string) =>
  updateDoc(doc(db, "souls", soulId), { groupInvitedAt: today(), history: hist(uid, "Lien du groupe WhatsApp de la famille envoyé"), ...stamp(uid) });
export const setGroupJoined = (uid: string, soulId: string, on: boolean) =>
  updateDoc(doc(db, "souls", soulId), { groupJoinedAt: on ? today() : null, history: hist(uid, on ? "Entrée dans le groupe WhatsApp de la famille" : "N'est plus dans le groupe WhatsApp de la famille"), ...stamp(uid) });

/** Transfert vers un autre campus (super admin, pasteur principal) : fiche, notes et présences suivent, l'historique est gardé. */
export async function transferSoulCampus(uid: string, soul: Soul, campusId: string, campusName: string, familyId: string, familyName: string) {
  const att = await getDocs(query(collection(db, "attendances"), where("soulId", "==", soul.id)));
  const b = writeBatch(db);
  b.update(doc(db, "souls", soul.id), { campusId, familyId, makerId: null, impactFamilyId: null, impactSince: null, groupInvitedAt: null, groupJoinedAt: null, history: hist(uid, `Transférée vers le campus ${campusName}, famille ${familyName}`), ...stamp(uid) });
  if (soul.impactFamilyId) b.delete(doc(db, "impactMembers", soul.id));
  att.docs.forEach(d => b.update(d.ref, { campusId, familyId, makerId: null }));
  await b.commit();
}
/** Une âme supprimée laisse une trace : rien ne s'efface en silence. */
export async function deleteSoulLogged(me: UserProfile, soul: Soul) {
  await addDoc(collection(db, "audit"), { campusId: soul.campusId, kind: "soul-deleted", soulId: soul.id, soulName: soul.name, by: me.id, byName: me.name, at: serverTimestamp() });
  const b = writeBatch(db);
  b.delete(doc(db, "impactMembers", soul.id));
  b.delete(doc(db, "souls", soul.id));
  await b.commit();
}
/** Passation : réattribue en bloc les âmes d'un faiseur qui s'en va (vers un autre faiseur, ou dans « À attribuer » si null). */
export async function reassignSouls(me: UserProfile, souls: Soul[], toMakerId: string | null, toName: string) {
  const text = toMakerId ? `Réattribuée à ${toName} (passation)` : "Remise dans « À attribuer » (passation)";
  await Promise.all(souls.map(async s => {
    // Les présences suivent l'âme : sans cela, le nouveau faiseur ne verrait ni l'historique ni les alertes.
    const att = await getDocs(query(collection(db, "attendances"),
      where("campusId", "==", s.campusId), where("familyId", "==", s.familyId), where("soulId", "==", s.id)));
    const b = writeBatch(db);
    b.update(doc(db, "souls", s.id), { makerId: toMakerId, history: hist(me.id, text), ...stamp(me.id) });
    att.docs.forEach(d => b.update(d.ref, { makerId: toMakerId }));
    await b.commit();
  }));
}
/** Une âme devenue faiseur de disciples. */
export const soulBecameMaker = (uid: string, soulId: string) =>
  updateDoc(doc(db, "souls", soulId), { state: "established", becameMaker: true, exitDate: today(), history: hist(uid, "Devenue faiseur de disciples"), ...stamp(uid) });

export const addNote = (soulId: string, authorId: string, authorName: string, text: string, kind: "note" | "difficulty" | "formation" | "call" = "note") =>
  addDoc(collection(db, "souls", soulId, "notes"), { text, kind, authorId, authorName, createdAt: serverTimestamp() });

// ---------- Présences ----------
/** P : présent, A : absent, E : en attente (pas encore de retour). */
export function markAttendance(uid: string, soul: Soul, date: string, present: boolean, reason?: string, pending = false) {
  return setDoc(doc(db, "attendances", `${date}_${soul.id}`), {
    campusId: soul.campusId, soulId: soul.id, familyId: soul.familyId, makerId: soul.makerId, date, present: pending ? false : present, pending,
    reason: present || pending ? null : reason ?? null, by: uid, at: serverTimestamp()
  });
}

/** Annule un pointage qui vient d'être fait : l'âme redevient « non pointée ». */
export const clearAttendance = (soulId: string, date: string) => deleteDoc(doc(db, "attendances", `${date}_${soulId}`));

// ---------- Notifications ----------
export const markRead = (id: string) => updateDoc(doc(db, "notifications", id), { read: true });

// ---------- Rapports ----------
export const makerReportId = (week: string, makerId: string) => `${week}_${makerId}`;
export const submitMakerReport = (r: Omit<MakerReport, "id" | "submittedAt" | "complementAt">, complement = false) =>
  setDoc(doc(db, "reports", makerReportId(r.week, r.makerId)), { ...r, ...(complement ? { complementAt: serverTimestamp() } : { submittedAt: serverTimestamp() }) }, { merge: true });

export const familyReportId = (week: string, familyId: string) => `${week}_${familyId}`;
/** Mise à jour silencieuse (complément du jeudi) : le rapport déjà envoyé suit les pointages, sans nouvelle notification. */
export const refreshFamilyReport = (id: string, data: { text: string; totals: FamilyReport["totals"]; sentBy: string; campusId: string; familyId: string }) =>
  setDoc(doc(db, "familyReports", id), { ...data, updatedAt: serverTimestamp() }, { merge: true });
export async function sendFamilyReport(r: Omit<FamilyReport, "id" | "sentAt">, pastors: UserProfile[]) {
  const b = writeBatch(db);
  b.set(doc(db, "familyReports", familyReportId(r.week, r.familyId)), { ...r, sentAt: serverTimestamp() });
  for (const p of pastors) {
    b.set(doc(collection(db, "notifications")), {
      campusId: r.campusId, userId: p.id, kind: "report", read: false, by: r.sentBy, createdAt: serverTimestamp(),
      title: `Rapport de la famille ${r.familyName}`, body: `Semaine du ${r.week.split("-").reverse().join("/")}, envoyé par ${r.sentByName}`, link: "/rapports"
    });
  }
  await b.commit();
}

/**
 * Le responsable crée lui-même le compte d'un ouvrier, avec son mot de passe, sans lien à envoyer.
 * Le compte est créé dans une seconde instance Firebase : le responsable reste connecté.
 * Le nouvel ouvrier accepte ensuite sa propre invitation, avec exactement les mêmes règles de sécurité qu'un lien.
 */
export async function createAccountNow(inv: Invitation, phone: string, password: string) {
  const { initializeApp, deleteApp } = await import("firebase/app");
  const { getAuth, connectAuthEmulator, signOut } = await import("firebase/auth");
  const { getFirestore, connectFirestoreEmulator } = await import("firebase/firestore");
  const { firebaseConfig, usingEmulators } = await import("./firebase");
  const second = initializeApp(firebaseConfig, `creation-${Date.now()}`);
  const a2 = getAuth(second); const d2 = getFirestore(second);
  if (usingEmulators) { connectAuthEmulator(a2, `http://${location.hostname}:9099`, { disableWarnings: true }); connectFirestoreEmulator(d2, location.hostname, 8080); }
  try {
    const cred = await createUserWithEmailAndPassword(a2, inv.email, password);
    await updateProfile(cred.user, { displayName: inv.name });
    const b = writeBatch(d2);
    b.set(doc(d2, "users", cred.user.uid), {
      name: inv.name, email: inv.email, phone, gender: inv.gender ?? null, role: inv.role, campusId: inv.campusId, familyId: inv.familyId,
      ...(inv.impactFamilyId ? { impactFamilyId: inv.impactFamilyId } : {}),
      active: true, inviteId: inv.id, createdAt: serverTimestamp()
    });
    b.update(doc(d2, "invitations", inv.id), { usedBy: cred.user.uid, usedAt: serverTimestamp() });
    await b.commit();
    await signOut(a2);
    return cred.user.uid;
  } finally { await deleteApp(second); }
}
