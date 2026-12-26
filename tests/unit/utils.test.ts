import { impactWeek, lastMeetings, memberCard, participation, reportState, sameCard } from "../../src/lib/meetings";
import type { Soul } from "../../src/lib/types";
import { clampCrop, cropRect } from "../../src/lib/photo";
import { describe, it, expect } from "vitest";
import { groupLink, nationalPhone, samePhone, phoneError, formatPhone, daysUntilBirthday, lifeToMark } from "../../src/lib/souls";
import type { Soul } from "../../src/lib/types";
import { parseCsv, pick } from "../../src/lib/export";

describe("anniversaire", () => {
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  it("0 le jour même, 1 pour demain", () => {
    const today = new Date();
    const tomorrow = new Date(); tomorrow.setDate(today.getDate() + 1);
    // année de naissance différente : seul le jour/mois compte
    const b1 = new Date(1990, today.getMonth(), today.getDate());
    const b2 = new Date(1990, tomorrow.getMonth(), tomorrow.getDate());
    expect(daysUntilBirthday(iso(b1))).toBe(0);
    expect(daysUntilBirthday(iso(b2))).toBe(1);
  });
  it("null quand la date manque ou est invalide", () => {
    expect(daysUntilBirthday(null)).toBeNull();
    expect(daysUntilBirthday("")).toBeNull();
    expect(daysUntilBirthday("pas une date")).toBeNull();
  });
});

describe("moments de vie", () => {
  const iso = (offsetDays: number) => { const d = new Date(); d.setDate(d.getDate() + offsetDays); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
  const soul = (lifeEvents: Soul["lifeEvents"], noContact = false) => ({ lifeEvents, noContact: noContact ? { at: "", by: "" } : undefined } as unknown as Soul);
  it("signale un événement récent ou proche", () => {
    expect(lifeToMark(soul([{ kind: "deuil", date: iso(-3), at: "", by: "u" }]))?.kind).toBe("deuil");
    expect(lifeToMark(soul([{ kind: "mariage", date: iso(5), at: "", by: "u" }]))?.kind).toBe("mariage");
  });
  it("ignore un événement trop ancien ou trop lointain", () => {
    expect(lifeToMark(soul([{ kind: "naissance", date: iso(-30), at: "", by: "u" }]))).toBeNull();
    expect(lifeToMark(soul([{ kind: "naissance", date: iso(30), at: "", by: "u" }]))).toBeNull();
  });
  it("rien si pas d'événement ou si « ne plus contacter »", () => {
    expect(lifeToMark(soul([]))).toBeNull();
    expect(lifeToMark(soul([{ kind: "deuil", date: iso(0), at: "", by: "u" }], true))).toBeNull();
  });
});

describe("téléphone camerounais", () => {
  it("normalise en numéro national à 9 chiffres", () => {
    expect(nationalPhone("695000000")).toBe("695000000");
    expect(nationalPhone("+237 695 00 00 00")).toBe("695000000");
    expect(nationalPhone("237695000000")).toBe("695000000");
    expect(nationalPhone("0695000000")).toBe("695000000");
    expect(nationalPhone("")).toBe("");
  });

  it("repère les doublons même écrits différemment", () => {
    expect(samePhone("+237695000000", "695 00 00 00")).toBe(true);
    expect(samePhone("695000000", "695000001")).toBe(false);
    expect(samePhone("", "695000000")).toBe(false);
  });

  it("valide le format (vide accepté, étranger toléré)", () => {
    expect(phoneError("")).toBeNull();
    expect(phoneError("695000000")).toBeNull();
    expect(phoneError("+33612345678")).toBeNull();
    expect(phoneError("69500000")).not.toBeNull(); // 8 chiffres
    expect(phoneError("195000000")).not.toBeNull(); // commence par 1
  });

  it("formate joliment", () => {
    expect(formatPhone("695000000")).toBe("6 95 00 00 00");
    expect(formatPhone("+237695000000")).toBe("6 95 00 00 00");
  });
});

describe("lien du groupe WhatsApp", () => {
  it("accepte et nettoie un lien de groupe, refuse le reste", () => {
    expect(groupLink(" https://chat.whatsapp.com/AbCdEf123456GhIjKl?mode=ac_t ")).toBe("https://chat.whatsapp.com/AbCdEf123456GhIjKl");
    expect(groupLink("chat.whatsapp.com/invite/AbCdEf123456GhIjKl")).toBe("https://chat.whatsapp.com/AbCdEf123456GhIjKl");
    expect(groupLink("https://wa.me/237695000000")).toBeNull();
    expect(groupLink("https://exemple.com/chat.whatsapp.com/AbCdEf123456")).toBeNull();
  });
});

describe("lecture CSV", () => {
  it("lit l'en-tête et les lignes, gère les guillemets et le séparateur", () => {
    const { headers, rows } = parseCsv('Nom;Quartiers;Age\r\n"Mballa, Grâce";"Bastos, Etoudi";23\nPaul;Mvan;\n');
    expect(headers).toEqual(["Nom", "Quartiers", "Age"]);
    expect(rows).toHaveLength(2);
    expect(rows[0].Nom).toBe("Mballa, Grâce");
    expect(rows[0].Quartiers).toBe("Bastos, Etoudi");
    expect(rows[1].Age).toBe("");
  });

  it("détecte la virgule comme séparateur", () => {
    const { rows } = parseCsv("nom,tel\nGrace,695000000\n");
    expect(rows[0].tel).toBe("695000000");
  });

  it("retrouve une colonne malgré accents et casse", () => {
    const { rows } = parseCsv("Téléphone;Famille\n695000000;Zoé\n");
    expect(pick(rows[0], "telephone")).toBe("695000000");
    expect(pick(rows[0], "famille")).toBe("Zoé");
  });
});

describe("recadrage de la photo de profil", () => {
  it("au départ, prend le carré central", () => {
    expect(cropRect(400, 300, 260, { zoom: 1, x: 0, y: 0 })).toEqual({ sx: 50, sy: 0, size: 300 });
  });
  it("ne laisse jamais de bord vide", () => {
    for (const [w, h] of [[3000, 4000], [640, 480], [50, 50]]) for (const zoom of [0.2, 1, 2.5, 9]) for (const d of [-9999, 0, 9999]) {
      const r = cropRect(w, h, 260, clampCrop(w, h, 260, { zoom, x: d, y: d }));
      expect(r.sx).toBeGreaterThanOrEqual(-1e-6);
      expect(r.sy).toBeGreaterThanOrEqual(-1e-6);
      expect(r.sx + r.size).toBeLessThanOrEqual(w + 1e-6);
      expect(r.sy + r.size).toBeLessThanOrEqual(h + 1e-6);
    }
  });
});

describe("rencontres des familles d'impact", () => {
  it("FI le jeudi, FI jeunes le mardi, celle du jour comprise", () => {
    const sat = new Date(2026, 11, 26);
    expect(lastMeetings("FI", 2, sat)).toEqual(["2026-12-24", "2026-12-17"]);
    expect(lastMeetings("FIJ", 2, sat)).toEqual(["2026-12-22", "2026-12-15"]);
    expect(lastMeetings("FI", 1, new Date(2026, 11, 24))).toEqual(["2026-12-24"]);
    expect(lastMeetings("FI", 1, new Date(2026, 11, 23))).toEqual(["2026-12-17"]);
  });
  it("rapport à valider le lendemain, en retard ensuite", () => {
    expect(reportState(null, "2026-12-24", "2026-12-24")).toBe("open");
    expect(reportState(null, "2026-12-24", "2026-12-25")).toBe("due");
    expect(reportState(null, "2026-12-24", "2026-12-26")).toBe("late");
    expect(reportState({ validatedAt: {} as never }, "2026-12-24", "2026-12-30")).toBe("done");
  });
  const soul = { name: "Grâce", phone: "1", gender: "F", campusId: "y", impactFamilyId: "f", arrivalDate: "2026-12-01", state: "active", neighborhood: "Bastos",
    impactLog: { "2026-12-17": { p: true, fi: "f" }, "2026-12-24": { p: false, r: "Malade", fi: "f" } } } as unknown as Soul;
  it("compte la semaine qui finit le dimanche, avec les raisons", () => {
    expect(impactWeek([soul], "2026-12-27")).toEqual({ present: 0, absent: [{ name: "Grâce", reason: "Malade" }] });
    expect(impactWeek([soul], "2026-12-20")).toEqual({ present: 1, absent: [] });
    expect(participation(soul)[0][0]).toBe("2026-12-24");
  });
  it("carte du pilote : pas de numéro si l'âme ne veut plus être contactée, rien si elle est sortie", () => {
    const c = memberCard(soul)!;
    expect(c.phone).toBe("1");
    expect(sameCard(c, { id: "x", ...c })).toBe(true);
    expect(memberCard({ ...soul, noContact: { at: "", by: "" } })!.phone).toBe("");
    expect(memberCard({ ...soul, state: "exited" })).toBeNull();
  });
});

describe("raison d'absence", () => {
  it("un motif vide ou générique ne compte pas comme une raison", async () => {
    const { givenReason } = await import("../../src/lib/souls");
    for (const r of [null, "", "  ", "Autre raison", "Motif non indiqué", "raison non indiquée"]) expect(givenReason(r)).toBeNull();
    expect(givenReason(" Malade ")).toBe("Malade");
    expect(givenReason("Autre culte")).toBe("Autre culte");
  });
});
