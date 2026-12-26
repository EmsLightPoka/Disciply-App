import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { Timestamp, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";

let env: RulesTestEnvironment;
const H = 3600_000;
const ts = (offsetMs: number) => Timestamp.fromMillis(Date.now() + offsetMs);

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-disciply",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 }
  });
});
afterAll(async () => { await env.cleanup(); });

const u = (role: string, campusId: string | null, familyId: string | null, active = true, gender = "F") =>
  ({ name: role, email: "", role, campusId, familyId, active, gender });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async ctx => {
    const db = ctx.firestore();
    const put = (p: string, d: object) => setDoc(doc(db, p), d);
    await put("meta/bootstrap", { masterId: "master" });
    await put("campuses/yde", { name: "Yaoundé" });
    await put("campuses/dla", { name: "Douala" });
    await put("families/amour", { campusId: "yde", name: "Amour", shepherdId: "berger" });
    await put("families/foi", { campusId: "yde", name: "Foi", shepherdId: null });
    await put("families/paix", { campusId: "dla", name: "Paix", shepherdId: null });
    await put("users/master", { ...u("master", "yde", null), email: "master@x.cm" });
    await put("users/pasteur", { ...u("admin", "yde", null), email: "pasteur@x.cm" });
    await put("users/pp", { ...u("pastor", "dla", null), email: "pp@x.cm" });
    await put("users/faux", { ...u("master", "yde", null), email: "faux@x.cm" });
    await put("users/pasteurdla", { ...u("admin", "dla", null), email: "pasteurdla@x.cm" });
    await put("users/berger", { ...u("shepherd", "yde", "amour"), email: "berger@x.cm" });
    await put("users/assist", { ...u("assistant", "yde", "amour"), email: "assist@x.cm" });
    await put("users/grace", { ...u("maker", "yde", "amour"), email: "grace@x.cm" });
    await put("users/paul", { ...u("maker", "yde", "amour", true, "H"), email: "paul@x.cm" });
    await put("users/eric", { ...u("maker", "yde", "foi", true, "H"), email: "eric@x.cm" });
    await put("users/off", { ...u("maker", "yde", "amour", false), email: "off@x.cm" });
    // Amour sert aujourd'hui (fenêtre ouverte) ; Foi a servi la semaine dernière (fermée).
    await put("services/today_amour", { campusId: "yde", familyId: "amour", date: "", slot: "1er culte", opensAt: ts(-2 * H), makersUntil: ts(6 * H), leadersUntil: ts(18 * H) });
    await put("services/past_foi", { campusId: "yde", familyId: "foi", date: "", slot: "1er culte", opensAt: ts(-170 * H), makersUntil: ts(-160 * H), leadersUntil: ts(-148 * H) });
    await put("services/yesterday_amour", { campusId: "yde", familyId: "amour", date: "", slot: "2e culte", opensAt: ts(-30 * H), makersUntil: ts(-6 * H), leadersUntil: ts(6 * H) });
    await put("souls/s1", { campusId: "yde", name: "Brigitte", familyId: "amour", makerId: "grace", createdBy: "berger", makersUntil: ts(-100 * H), state: "active", steps: {} });
    await put("souls/s2", { campusId: "yde", name: "Junior", familyId: "amour", makerId: "paul", createdBy: "berger", makersUntil: ts(-100 * H), state: "active", steps: {} });
    await put("souls/s3", { campusId: "yde", name: "Hervé", familyId: "foi", makerId: "eric", createdBy: "eric", makersUntil: ts(-100 * H), state: "active", steps: {} });
    await put("souls/pool", { campusId: "yde", name: "Nadège", familyId: "amour", makerId: null, createdBy: "grace", makersUntil: ts(6 * H), state: "active", steps: {} });
    await put("souls/d1", { campusId: "dla", name: "Douala", familyId: "paix", makerId: null, createdBy: "pasteurdla", makersUntil: ts(-100 * H), state: "active", steps: {} });
    await put("invitations/tok1", { campusId: "yde", name: "Nouveau", email: "new@x.cm", role: "maker", familyId: "amour", usedBy: null });
    await put("notifications/n1", { campusId: "yde", userId: "grace", by: "berger", read: false, title: "x" });
  });
});

const as = (uid: string) => env.authenticatedContext(uid, { email: `${uid}@x.cm` }).firestore();
const anon = () => env.unauthenticatedContext().firestore();
const newSoul = (by: string, extra: object = {}) => ({
  campusId: "yde", name: "X", familyId: "amour", makerId: null, createdBy: by, serviceId: "today_amour",
  makersUntil: (extra as { makersUntil?: Timestamp }).makersUntil ?? null, state: "active", steps: {}, ...extra
});

describe("visiteur non connecté", () => {
  it("ne lit ni les âmes ni les profils", async () => {
    await assertFails(getDoc(doc(anon(), "souls/s1")));
    await assertFails(getDocs(collection(anon(), "users")));
  });
  it("lit une invitation par son lien, jamais la liste", async () => {
    await assertSucceeds(getDoc(doc(anon(), "invitations/tok1")));
    await assertFails(getDocs(collection(anon(), "invitations")));
  });
});

describe("séparation des campus", () => {
  it("le pasteur ne voit rien d'un autre campus", async () => {
    await assertFails(getDoc(doc(as("pasteur"), "souls/d1")));
    await assertFails(getDocs(query(collection(as("pasteur"), "souls"), where("campusId", "==", "dla"))));
    await assertSucceeds(getDocs(query(collection(as("pasteur"), "souls"), where("campusId", "==", "yde"))));
    await assertFails(getDoc(doc(as("pasteur"), "families/paix")));
  });
  it("l'administrateur de l'application voit tous les campus et en crée", async () => {
    await assertSucceeds(getDoc(doc(as("master"), "souls/d1")));
    await assertSucceeds(setDoc(doc(as("master"), "campuses/bfs"), { name: "Bafoussam" }));
    await assertFails(setDoc(doc(as("pasteur"), "campuses/bfs2"), { name: "Bafoussam" }));
  });
  it("seul le premier compte est super admin", async () => {
    await assertFails(getDoc(doc(as("faux"), "families/paix")));
    await assertFails(getDoc(doc(as("faux"), "souls/d1")));
    await assertFails(setDoc(doc(as("faux"), "campuses/bfs3"), { name: "X" }));
    await assertFails(updateDoc(doc(as("faux"), "users/faux"), { campusId: "dla" }));
    await assertFails(updateDoc(doc(as("master"), "users/grace"), { role: "master" }));
    await assertFails(setDoc(doc(as("pasteur"), "invitations/m1"), { name: "M", email: "m@x.cm", role: "master", campusId: "yde", familyId: null, usedBy: null }));
    await assertFails(setDoc(doc(as("pp"), "meta/superAdmins"), { ids: ["faux"] }));
    // Le super admin rattache le compte à un campus comme pasteur.
    await assertSucceeds(updateDoc(doc(as("master"), "users/faux"), { role: "admin", campusId: "dla" }));
  });
  it("chiffres de famille : le berger publie, le faiseur lit les siens seulement", async () => {
    const st = { campusId: "yde", familyId: "amour", souls: 3 };
    await assertSucceeds(setDoc(doc(as("berger"), "familyStats/amour"), st));
    await assertFails(setDoc(doc(as("grace"), "familyStats/amour"), st));
    await assertSucceeds(getDoc(doc(as("grace"), "familyStats/amour")));
    await assertFails(getDoc(doc(as("eric"), "familyStats/amour")));
    await assertFails(setDoc(doc(as("berger"), "familyStats/foi"), { ...st, familyId: "foi" }));
  });
  it("le pasteur principal voit tous les campus ; seul le super admin le nomme", async () => {
    await assertSucceeds(getDoc(doc(as("pp"), "souls/d1")));
    await assertSucceeds(getDoc(doc(as("pp"), "families/amour")));
    await assertSucceeds(setDoc(doc(as("pp"), "campuses/bfs4"), { name: "Bafoussam" }));
    await assertSucceeds(updateDoc(doc(as("pp"), "users/pp"), { campusId: "yde" }));
    await assertFails(updateDoc(doc(as("pp"), "users/grace"), { role: "pastor" }));
    await assertFails(updateDoc(doc(as("pasteurdla"), "users/pp"), { role: "maker", familyId: "paix" }));
    await assertSucceeds(updateDoc(doc(as("master"), "users/grace"), { role: "pastor", familyId: null }));
  });
  it("familles d'impact : le leader gère, le campus lit, un autre campus non", async () => {
    const fi = { campusId: "yde", name: "FI Bastos", kind: "FI", quartiers: ["Bastos"], pilotName: "P", pilotPhone: "1", hostName: "H", hostPhone: "2" };
    await assertSucceeds(setDoc(doc(as("pasteur"), "impactFamilies/f1"), fi));
    await assertFails(setDoc(doc(as("grace"), "impactFamilies/f2"), fi));
    await assertSucceeds(getDoc(doc(as("grace"), "impactFamilies/f1")));
    await assertFails(getDoc(doc(as("pasteurdla"), "impactFamilies/f1")));
  });
  it("le premier compte ajoute un autre super admin", async () => {
    await assertSucceeds(setDoc(doc(as("master"), "invitations/m2"), { name: "M", email: "m@x.cm", role: "master", campusId: "yde", familyId: null, usedBy: null }));
    await assertFails(getDoc(doc(as("faux"), "families/paix")));
    await assertSucceeds(setDoc(doc(as("master"), "meta/superAdmins"), { ids: ["faux"] }));
    await assertSucceeds(getDoc(doc(as("faux"), "families/paix")));
    await assertFails(setDoc(doc(as("faux"), "meta/superAdmins"), { ids: ["faux", "grace"] }));
  });
  it("transfert de campus et journal", async () => {
    await assertFails(updateDoc(doc(as("pasteurdla"), "souls/d1"), { campusId: "yde" }));
    await assertSucceeds(updateDoc(doc(as("pp"), "souls/d1"), { campusId: "yde", familyId: "amour" }));
    await assertSucceeds(setDoc(doc(as("pasteur"), "audit/a1"), { campusId: "yde", kind: "soul-deleted", by: "pasteur" }));
    await assertFails(deleteDoc(doc(as("pasteur"), "audit/a1")));
    await assertFails(setDoc(doc(as("grace"), "audit/a2"), { campusId: "yde", kind: "x", by: "grace" }));
  });
  it("un pasteur ne nomme pas d'administrateur de l'application", async () => {
    await assertFails(updateDoc(doc(as("pasteur"), "users/grace"), { role: "master" }));
    await assertSucceeds(updateDoc(doc(as("pasteur"), "users/grace"), { role: "shepherd" }));
  });
});

describe("photos de profil", () => {
  const jpg = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";
  const big = { image: jpg };
  it("chacun ajoute et retire sa photo, jamais celle d'un autre", async () => {
    for (const id of ["grace", "berger", "pasteur", "pp", "master"]) {
      await assertSucceeds(updateDoc(doc(as(id), `users/${id}`), { photo: jpg }));
      await assertSucceeds(setDoc(doc(as(id), `photos/${id}`), big));
    }
    await assertSucceeds(updateDoc(doc(as("grace"), "users/grace"), { photo: null }));
    await assertSucceeds(deleteDoc(doc(as("grace"), "photos/grace")));
    await assertFails(updateDoc(doc(as("grace"), "users/paul"), { photo: jpg }));
    await assertFails(setDoc(doc(as("grace"), "photos/paul"), big));
    await assertFails(setDoc(doc(as("off"), "photos/off"), big));
  });
  it("seulement une image JPEG intégrée et légère", async () => {
    await assertFails(updateDoc(doc(as("grace"), "users/grace"), { photo: "https://exemple.com/x.jpg" }));
    await assertFails(updateDoc(doc(as("grace"), "users/grace"), { photo: "data:image/svg+xml;base64,AAAA" }));
    await assertFails(updateDoc(doc(as("grace"), "users/grace"), { photo: jpg + "A".repeat(40000) }));
    await assertFails(setDoc(doc(as("grace"), "photos/grace"), { image: jpg + "A".repeat(400000) }));
    await assertFails(setDoc(doc(as("grace"), "photos/grace"), { ...big, autre: 1 }));
    await assertSucceeds(setDoc(doc(as("grace"), "photos/grace"), { image: jpg.replace("==", "") + "A".repeat(200000) }));
  });
  it("visible par la famille, le leader du campus et le pasteur principal, pas au-delà", async () => {
    await env.withSecurityRulesDisabled(async ctx => { await setDoc(doc(ctx.firestore(), "photos/grace"), big); });
    for (const id of ["grace", "paul", "berger", "pasteur", "pp", "master"]) await assertSucceeds(getDoc(doc(as(id), "photos/grace")));
    for (const id of ["eric", "pasteurdla", "off"]) await assertFails(getDoc(doc(as(id), "photos/grace")));
    await assertFails(getDoc(doc(anon(), "photos/grace")));
    await assertFails(getDocs(collection(as("pasteur"), "photos")));
  });
});

describe("programme de service", () => {
  it("seul le pasteur choisit la famille de service", async () => {
    const s = { campusId: "yde", familyId: "foi", date: "", slot: "1er culte", opensAt: ts(0), makersUntil: ts(H), leadersUntil: ts(2 * H) };
    await assertSucceeds(setDoc(doc(as("pasteur"), "services/new"), s));
    await assertFails(setDoc(doc(as("berger"), "services/new2"), s));
    await assertFails(setDoc(doc(as("pasteurdla"), "services/new3"), s));
  });
});

describe("enregistrement des nouvelles âmes", () => {
  it("le faiseur d'une famille de service enregistre dans le pool, le jour même", async () => {
    const until = ts(6 * H);
    await env.withSecurityRulesDisabled(async ctx => { await updateDoc(doc(ctx.firestore(), "services/today_amour"), { makersUntil: until }); });
    await assertSucceeds(setDoc(doc(as("grace"), "souls/n1"), newSoul("grace", { makersUntil: until })));
    // Pas pour lui-même : l'âme va dans « À attribuer ».
    await assertFails(setDoc(doc(as("grace"), "souls/n2"), newSoul("grace", { makersUntil: until, makerId: "grace" })));
  });
  it("une famille qui ne sert pas, ou après la fenêtre, ne peut pas enregistrer", async () => {
    await assertFails(setDoc(doc(as("eric"), "souls/n3"), newSoul("eric", { familyId: "foi", serviceId: "past_foi" })));
    await assertFails(setDoc(doc(as("eric"), "souls/n4"), newSoul("eric", { familyId: "foi", serviceId: "today_amour" })));
    await assertFails(setDoc(doc(as("grace"), "souls/n5"), newSoul("grace", { serviceId: "yesterday_amour" })));
  });
  it("berger et assistant ont jusqu'au lundi midi", async () => {
    await assertSucceeds(setDoc(doc(as("berger"), "souls/n6"), newSoul("berger", { serviceId: "yesterday_amour" })));
    await assertSucceeds(setDoc(doc(as("assist"), "souls/n7"), newSoul("assist", { serviceId: "yesterday_amour" })));
  });
  it("le pasteur enregistre à tout moment", async () => {
    await assertSucceeds(setDoc(doc(as("pasteur"), "souls/n8"), newSoul("pasteur", { serviceId: "past_foi", familyId: "foi" })));
  });
});

describe("faiseur", () => {
  it("voit ses âmes et celles qu'il a enregistrées aujourd'hui, rien d'autre", async () => {
    const db = as("grace");
    await assertSucceeds(getDoc(doc(db, "souls/s1")));
    await assertSucceeds(getDoc(doc(db, "souls/pool")));
    await assertFails(getDoc(doc(db, "souls/s2")));
    await assertFails(getDoc(doc(db, "souls/s3")));
    await assertSucceeds(getDocs(query(collection(db, "souls"), where("campusId", "==", "yde"), where("makerId", "==", "grace"))));
    await assertSucceeds(getDocs(query(collection(db, "souls"), where("campusId", "==", "yde"), where("createdBy", "==", "grace"), where("makersUntil", ">", ts(10 * 60_000)))));
    await assertFails(getDocs(query(collection(db, "souls"), where("campusId", "==", "yde"), where("createdBy", "==", "grace"))));
    await assertFails(getDocs(query(collection(db, "souls"), where("campusId", "==", "yde"), where("familyId", "==", "amour"))));
  });
  it("ne s'attribue pas une âme et ne change pas de rôle", async () => {
    await assertFails(updateDoc(doc(as("grace"), "souls/pool"), { makerId: "grace" }));
    await assertFails(updateDoc(doc(as("grace"), "souls/s2"), { makerId: "grace" }));
    await assertFails(updateDoc(doc(as("grace"), "users/grace"), { role: "admin" }));
    await assertSucceeds(updateDoc(doc(as("grace"), "souls/s1"), { "steps.regularite": { date: "2026-11-22", by: "grace" } }));
  });
  it("pointe ses âmes uniquement", async () => {
    const a = (soulId: string) => ({ campusId: "yde", soulId, familyId: "amour", makerId: "grace", date: "2026-11-22", present: true });
    await assertSucceeds(setDoc(doc(as("grace"), "attendances/a1"), a("s1")));
    await assertFails(setDoc(doc(as("grace"), "attendances/a2"), a("s2")));
  });
  it("annule le pointage de ses âmes, pas celui des autres", async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      const a = (soulId: string, makerId: string, familyId = "amour") => ({ campusId: "yde", soulId, familyId, makerId, date: "2026-11-15", present: true });
      await setDoc(doc(ctx.firestore(), "attendances/u1"), a("s1", "grace"));
      await setDoc(doc(ctx.firestore(), "attendances/u2"), a("s2", "paul"));
      await setDoc(doc(ctx.firestore(), "attendances/u3"), a("s2", "paul"));
      await setDoc(doc(ctx.firestore(), "attendances/u4"), a("sx", "autre", "foi"));
    });
    await assertSucceeds(deleteDoc(doc(as("grace"), "attendances/u1")));
    await assertFails(deleteDoc(doc(as("grace"), "attendances/u2")));
    await assertSucceeds(deleteDoc(doc(as("berger"), "attendances/u3")));
    await assertFails(deleteDoc(doc(as("berger"), "attendances/u4")));
  });
  it("un compte désactivé ne lit plus rien", async () => {
    await assertFails(getDocs(query(collection(as("off"), "souls"), where("campusId", "==", "yde"), where("makerId", "==", "off"))));
  });
});

describe("berger et assistant", () => {
  it("attribuent les âmes de leur famille et notifient le faiseur", async () => {
    await assertSucceeds(updateDoc(doc(as("assist"), "souls/pool"), { makerId: "paul" }));
    await assertSucceeds(setDoc(doc(as("assist"), "notifications/n2"), { campusId: "yde", userId: "paul", by: "assist", read: false, title: "Nouvelle âme" }));
    await assertFails(updateDoc(doc(as("berger"), "souls/s3"), { makerId: "grace" }));
  });
  it("le faiseur ne peut pas envoyer de notification", async () => {
    await assertFails(setDoc(doc(as("grace"), "notifications/n3"), { campusId: "yde", userId: "paul", by: "grace", read: false, title: "x" }));
  });
  it("le berger nomme un assistant, l'assistant ne peut pas", async () => {
    await assertSucceeds(updateDoc(doc(as("berger"), "users/paul"), { role: "assistant" }));
    await assertFails(updateDoc(doc(as("assist"), "users/grace"), { role: "assistant" }));
    await assertFails(updateDoc(doc(as("berger"), "users/eric"), { role: "assistant" }));
    await assertFails(updateDoc(doc(as("berger"), "users/paul"), { role: "shepherd" }));
  });
  it("le berger invite des faiseurs dans sa famille seulement", async () => {
    const inv = (familyId: string, role = "maker") => ({ campusId: "yde", name: "N", email: "n@x.cm", role, familyId, usedBy: null });
    await assertSucceeds(setDoc(doc(as("berger"), "invitations/i1"), inv("amour")));
    await assertFails(setDoc(doc(as("berger"), "invitations/i2"), inv("foi")));
    await assertFails(setDoc(doc(as("berger"), "invitations/i3"), inv("amour", "shepherd")));
  });
});

describe("transfert et groupe WhatsApp", () => {
  it("un transfert emporte toutes les présences : le nouveau faiseur les voit, l'ancien non", async () => {
    const { writeBatch } = await import("firebase/firestore");
    await env.withSecurityRulesDisabled(async ctx => {
      const b = writeBatch(ctx.firestore());
      for (let i = 0; i < 120; i++) b.set(doc(ctx.firestore(), `attendances/w${i}_s1`), { campusId: "yde", soulId: "s1", familyId: "amour", makerId: "grace", date: `d${i}`, present: true });
      await b.commit();
    });
    const db = as("assist");
    const att = await assertSucceeds(getDocs(query(collection(db, "attendances"), where("campusId", "==", "yde"), where("familyId", "==", "amour"), where("soulId", "==", "s1"))));
    const b = writeBatch(db);
    b.update(doc(db, "souls/s1"), { makerId: "paul" });
    att.docs.forEach(d => b.update(d.ref, { makerId: "paul" }));
    b.set(doc(db, "notifications/t1"), { campusId: "yde", userId: "paul", by: "assist", read: false, title: "x" });
    b.set(doc(db, "notifications/t2"), { campusId: "yde", userId: "grace", by: "assist", read: false, title: "x" });
    await assertSucceeds(b.commit());
    await assertSucceeds(getDoc(doc(as("paul"), "attendances/w0_s1")));
    await assertFails(getDoc(doc(as("grace"), "attendances/w0_s1")));
    await assertFails(getDoc(doc(as("grace"), "souls/s1")));
  });
  it("berger et assistant changent seulement le lien du groupe de leur famille", async () => {
    const whatsapp = "https://chat.whatsapp.com/AbCdEf123456GhIjKl";
    await assertSucceeds(updateDoc(doc(as("berger"), "families/amour"), { whatsapp }));
    await assertSucceeds(updateDoc(doc(as("assist"), "families/amour"), { whatsapp: null }));
    await assertSucceeds(updateDoc(doc(as("pasteur"), "families/foi"), { whatsapp }));
    await assertFails(updateDoc(doc(as("berger"), "families/foi"), { whatsapp }));
    await assertFails(updateDoc(doc(as("grace"), "families/amour"), { whatsapp }));
    await assertFails(updateDoc(doc(as("berger"), "families/amour"), { name: "X" }));
    await assertFails(updateDoc(doc(as("berger"), "families/amour"), { whatsapp: "https://exemple.com/x" }));
  });
  it("transfert vers une autre famille : l'état du groupe est remis à zéro", async () => {
    await assertSucceeds(updateDoc(doc(as("berger"), "souls/s1"), { familyId: "foi", makerId: null, groupInvitedAt: null, groupJoinedAt: null }));
  });
});

describe("notifications", () => {
  it("chacun lit et marque comme lues seulement les siennes", async () => {
    await assertSucceeds(getDoc(doc(as("grace"), "notifications/n1")));
    await assertFails(getDoc(doc(as("paul"), "notifications/n1")));
    await assertSucceeds(updateDoc(doc(as("grace"), "notifications/n1"), { read: true }));
    await assertFails(updateDoc(doc(as("grace"), "notifications/n1"), { title: "changé" }));
  });
});

describe("rapports du lundi", () => {
  const rep = (makerId: string, familyId = "amour") => ({ campusId: "yde", familyId, makerId, week: "2026-11-22", comment: "" });
  it("le faiseur envoie son rapport, le berger le lit, un autre faiseur non", async () => {
    await assertSucceeds(setDoc(doc(as("grace"), "reports/r1"), rep("grace")));
    await assertFails(setDoc(doc(as("grace"), "reports/r2"), rep("paul")));
    await assertSucceeds(getDoc(doc(as("berger"), "reports/r1")));
    await assertFails(getDoc(doc(as("paul"), "reports/r1")));
    await assertFails(getDoc(doc(as("eric"), "reports/r1")));
  });
  it("le berger envoie le rapport compilé au pasteur", async () => {
    const fr = { campusId: "yde", familyId: "amour", sentBy: "berger", week: "2026-11-22", text: "" };
    await assertSucceeds(setDoc(doc(as("berger"), "familyReports/f1"), fr));
    await assertSucceeds(getDoc(doc(as("pasteur"), "familyReports/f1")));
    await assertFails(getDoc(doc(as("pasteurdla"), "familyReports/f1")));
    await assertFails(setDoc(doc(as("grace"), "familyReports/f2"), { ...fr, sentBy: "grace" }));
  });
});

describe("invitation et création de compte", () => {
  it("le nouveau compte reçoit exactement le rôle et le campus de l'invitation", async () => {
    const db = env.authenticatedContext("newbie", { email: "new@x.cm" }).firestore();
    const { writeBatch } = await import("firebase/firestore");
    const bad = writeBatch(db);
    bad.set(doc(db, "users/newbie"), { name: "N", email: "new@x.cm", role: "admin", campusId: "yde", familyId: "amour", active: true, inviteId: "tok1" });
    bad.update(doc(db, "invitations/tok1"), { usedBy: "newbie", usedAt: Timestamp.now() });
    await assertFails(bad.commit());
    const ok = writeBatch(db);
    ok.set(doc(db, "users/newbie"), { name: "N", email: "new@x.cm", role: "maker", campusId: "yde", familyId: "amour", active: true, inviteId: "tok1" });
    ok.update(doc(db, "invitations/tok1"), { usedBy: "newbie", usedAt: Timestamp.now() });
    await assertSucceeds(ok.commit());
  });
  it("seul l'administrateur de l'application supprime une âme", async () => {
    await assertFails(deleteDoc(doc(as("berger"), "souls/s1")));
    await assertSucceeds(deleteDoc(doc(as("pasteur"), "souls/s1")));
  });
});

describe("familles d'impact : pilote et copilote", () => {
  const card = (o: object = {}) => ({ campusId: "yde", impactFamilyId: "fi1", name: "A", phone: "695000000", gender: "F", age: 30, neighborhood: "Bastos", since: "2026-12-01", noContact: false, ...o });
  const rep = (fi = "fi1", date = "2026-12-24") => ({ campusId: "yde", impactFamilyId: fi, date, held: true });
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      await setDoc(doc(db, "users/pilote"), { ...u("pilot", "yde", null), email: "pilote@x.cm", impactFamilyId: "fi1" });
      await setDoc(doc(db, "users/pilote2"), { ...u("pilot", "yde", null), email: "pilote2@x.cm", impactFamilyId: "fi2" });
      await setDoc(doc(db, "users/sansfi"), { ...u("pilot", "yde", null), email: "sansfi@x.cm" });
      await updateDoc(doc(db, "users/eric"), { impactFamilyId: "fi1" });
      await updateDoc(doc(db, "souls/s1"), { impactFamilyId: "fi1" });
      await setDoc(doc(db, "impactMembers/s1"), card());
    });
  });
  it("le pilote voit la carte de ses âmes, jamais leur fiche ni celles d'une autre FI", async () => {
    const list = (id: string, fi: string) => getDocs(query(collection(as(id), "impactMembers"), where("campusId", "==", "yde"), where("impactFamilyId", "==", fi)));
    for (const id of ["pilote", "eric", "pasteur"]) await assertSucceeds(list(id, "fi1"));
    for (const id of ["pilote2", "sansfi", "paul", "pasteurdla"]) await assertFails(list(id, "fi1"));
    await assertFails(getDoc(doc(as("pilote"), "souls/s1")));
    await assertFails(getDocs(collection(as("pilote"), "souls/s1/notes")));
    await assertFails(getDocs(query(collection(as("pilote"), "users"), where("campusId", "==", "yde"), where("familyId", "==", null))));
  });
  it("le pilote note la présence sur la fiche, et rien d'autre", async () => {
    const entry = { p: false, r: "Malade", fi: "fi1" };
    await assertSucceeds(updateDoc(doc(as("pilote"), "souls/s1"), { "impactLog.2026-12-24": entry, updatedBy: "pilote" }));
    await assertSucceeds(updateDoc(doc(as("eric"), "souls/s1"), { "impactLog.2026-12-17": entry }));
    await assertFails(updateDoc(doc(as("pilote"), "souls/s1"), { impactLog: {} }));
    await assertFails(updateDoc(doc(as("pilote"), "souls/s1"), { "impactLog.2026-12-24": entry, phone: "1" }));
    await assertFails(updateDoc(doc(as("pilote2"), "souls/s1"), { "impactLog.2026-12-24": entry }));
    // Une âme sans FI n'est pas ouverte à un pilote sans FI.
    await assertFails(updateDoc(doc(as("sansfi"), "souls/s2"), { "impactLog.2026-12-24": entry }));
  });
  it("le rapport : écrit par le pilote de la FI, lu par lui et le leader", async () => {
    await assertSucceeds(getDoc(doc(as("pilote"), "impactReports/2026-12-24_fi1")));
    await assertSucceeds(setDoc(doc(as("pilote"), "impactReports/2026-12-24_fi1"), rep()));
    await assertFails(setDoc(doc(as("pilote"), "impactReports/2026-12-24_fi2"), rep("fi2")));
    await assertFails(setDoc(doc(as("pilote"), "impactReports/autre"), rep()));
    await assertFails(setDoc(doc(as("grace"), "impactReports/2026-12-24_fi1"), rep()));
    await assertSucceeds(getDoc(doc(as("pasteur"), "impactReports/2026-12-24_fi1")));
    await assertSucceeds(getDocs(query(collection(as("pasteur"), "impactReports"), where("campusId", "==", "yde"), where("date", "in", ["2026-12-24", "2026-12-22"]))));
    await assertFails(getDoc(doc(as("pilote2"), "impactReports/2026-12-24_fi1")));
    await assertFails(getDoc(doc(as("pasteurdla"), "impactReports/2026-12-24_fi1")));
  });
  it("le faiseur attribue une FI à son âme : fiche et carte ensemble, cohérentes", async () => {
    const { writeBatch } = await import("firebase/firestore");
    const go = (fiSoul: string | null, c: object | null, id = "s1", who = "grace") => {
      const db = as(who); const b = writeBatch(db as never);
      b.update(doc(db, `souls/${id}`), { impactFamilyId: fiSoul });
      if (c) b.set(doc(db, `impactMembers/${id}`), c); else b.delete(doc(db, `impactMembers/${id}`));
      return b.commit();
    };
    await assertSucceeds(go("fi2", card({ impactFamilyId: "fi2" })));
    await assertFails(go("fi2", card({ impactFamilyId: "fi1" })));
    await assertFails(go("fi2", card({ impactFamilyId: "fi2", difficulty: "secret" })));
    await assertFails(go("fi2", card({ impactFamilyId: "fi2" }), "s2"));
    await assertSucceeds(go(null, null));
    // L'âme qu'elle vient d'enregistrer, et un berger pour sa famille.
    await assertSucceeds(go("fi2", card({ impactFamilyId: "fi2" }), "pool"));
    await assertSucceeds(go("fi2", card({ impactFamilyId: "fi2" }), "s2", "berger"));
    await assertSucceeds(go("fi2", card({ impactFamilyId: "fi2" }), "s1", "pp"));
  });
  it("personne ne se nomme pilote soi-même ni par une invitation détournée", async () => {
    await assertFails(updateDoc(doc(as("grace"), "users/grace"), { impactFamilyId: "fi1" }));
    await assertSucceeds(updateDoc(doc(as("pasteur"), "users/grace"), { impactFamilyId: "fi1" }));
    const inv = { campusId: "yde", name: "P", email: "p@x.cm", familyId: null, usedBy: null, role: "pilot", impactFamilyId: "fi1" };
    await assertSucceeds(setDoc(doc(as("pasteur"), "invitations/p1"), inv));
    await assertFails(setDoc(doc(as("berger"), "invitations/p2"), inv));
    await assertFails(setDoc(doc(as("berger"), "invitations/p3"), { ...inv, role: "maker", familyId: "amour" }));
    const { writeBatch } = await import("firebase/firestore");
    const db = env.authenticatedContext("neuf", { email: "p@x.cm" }).firestore();
    const join = (fi: string) => { const b = writeBatch(db as never);
      b.set(doc(db, "users/neuf"), { name: "P", email: "p@x.cm", role: "pilot", campusId: "yde", familyId: null, active: true, inviteId: "p1", impactFamilyId: fi });
      b.update(doc(db, "invitations/p1"), { usedBy: "neuf", usedAt: Timestamp.now() }); return b.commit(); };
    await assertFails(join("fi2"));
    await assertSucceeds(join("fi1"));
  });
});
