import { describe, expect, it } from "vitest";
import { parseDate } from "../../src/lib/export";
import { findInviter, rankInviters } from "../../src/lib/inviters";
import { serviceReport, signed } from "../../src/lib/services";
import { bestPresenceRun, followOf, sortSouls, stepText } from "../../src/lib/souls";
import { DEFAULT_SETTINGS, type Attendance, type Soul, type UserProfile } from "../../src/lib/types";

const soul = (id: string, o: Partial<Soul> = {}) => ({ id, name: id, status: "NC", gender: "F", service: "1er culte", arrivalDate: "2026-12-20", makerId: null, steps: {}, state: "active", ...o }) as Soul;
const worker = (id: string, name: string) => ({ id, name }) as UserProfile;

describe("dates importées", () => {
  it("lit les formats courants et les nombres Excel", () => {
    for (const v of ["2026-12-20", "20/12/2026", "20-12-26", "46376"]) expect(parseDate(v)).toBe("2026-12-20");
  });
  it("refuse les dates impossibles", () => {
    for (const v of ["31/02/2026", "12/20/2026", "bientôt", ""]) expect(parseDate(v)).toBeNull();
  });
});

describe("inviteurs", () => {
  const ws = [worker("w1", "Hervé Mballa"), worker("w2", "Paul Owona"), worker("w3", "Paul Owona")];
  it("reconnaît un nom sans accent, sans deviner entre homonymes", () => {
    expect(findInviter("herve  MBALLA", ws, [])).toEqual({ id: "w1", kind: "worker" });
    expect(findInviter("Paul Owona", ws, [])).toBeNull();
    expect(findInviter("", ws, [])).toBeNull();
  });
  it("classe et regroupe par personne", () => {
    const list = [soul("a", { inviter: "Hervé Mballa", inviterId: "w1", inviterKind: "worker" }), soul("b", { inviter: "herve mballa" }), soul("c", { inviter: "Tante Rose" }), soul("d", { inviter: "a" }), soul("e")];
    const r = rankInviters(list, ws, list);
    expect(r.map(x => [x.name, x.kind, x.invited.length])).toEqual([["Hervé Mballa", "worker", 2], ["a", "soul", 1], ["Tante Rose", "external", 1]]);
  });
});

describe("rapport des cultes", () => {
  const souls = [
    soul("a", { gender: "H", makerId: "m", lastContact: { at: "2026-12-21", answered: true, by: "m" } }), soul("b", { status: "NA" }),
    soul("c", { service: "Ancien culte" }), soul("d", { arrivalDate: "2026-12-06" }), soul("e", { arrivalDate: "2026-12-06" })];
  const r = serviceReport(souls, "2026-12-20", ["1er culte", "2e culte"], ["2026-12-20", "2026-12-13", "2026-12-06"]);
  it("compte par culte et par sexe, sans perdre un culte renommé", () => {
    expect(r.lines.map(l => [l.sv, l.total.n])).toEqual([["1er culte", 2], ["2e culte", 0], ["Autre culte", 1]]);
    expect(r.lines[0].nc).toMatchObject({ n: 1, h: 1, f: 0 });
    expect(r.total).toMatchObject({ assigned: 1, contacted: 1, total: { n: 3 } });
  });
  it("compare avec le dernier dimanche qui a reçu des âmes", () => {
    expect(r.prev?.date).toBe("2026-12-06");
    expect(signed(r.total.total.n - r.prev!.total.n)).toBe("+1");
  });
});

describe("suivi et régularité", () => {
  it("passe à « Contactée » dès une réponse, sauf choix plus récent", () => {
    const lastContact = { at: "2026-12-21T10:00:00Z", answered: true, by: "m" };
    expect(followOf(soul("a"))).toBe("todo");
    expect(followOf(soul("a", { lastContact }))).toBe("contacted");
    expect(followOf(soul("a", { lastContact, follow: { status: "todo", at: "2026-12-20", by: "m" } }))).toBe("contacted");
    expect(followOf(soul("a", { lastContact, follow: { status: "todo", at: "2026-12-22", by: "m" } }))).toBe("todo");
    expect(followOf(soul("a", { lastContact, follow: { status: "integrated", at: "2026-12-01", by: "m" } }))).toBe("integrated");
  });
  it("compte les dimanches de suite ; un trou arrête la série", () => {
    const m = new Map(["2026-11-15", "2026-11-22", "2026-12-06", "2026-12-13", "2026-12-20"].map(d => [d, { present: true } as Attendance]));
    expect(bestPresenceRun(m, "2026-12-20")).toBe(3);
    expect(bestPresenceRun(undefined, "2026-12-20")).toBe(0);
  });
  it("affiche l'objectif réglé", () => {
    expect(stepText(DEFAULT_SETTINGS.steps[0], { ...DEFAULT_SETTINGS, regularityGoal: 6 })).toBe("Présente 6 dimanches de suite");
  });
  it("met les âmes à contacter en premier", () => {
    const l = [soul("a", { follow: { status: "integrated", at: "", by: "" } }), soul("b"), soul("c")];
    expect(sortSouls(l, "priority", DEFAULT_SETTINGS, id => (id === "c" ? 3 : 0)).map(s => s.id)).toEqual(["c", "b", "a"]);
  });
});
