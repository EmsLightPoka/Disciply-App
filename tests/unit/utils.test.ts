import { describe, it, expect } from "vitest";
import { nationalPhone, samePhone, phoneError, formatPhone } from "../../src/lib/souls";
import { parseCsv, pick } from "../../src/lib/export";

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
