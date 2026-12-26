// Export de données au format CSV, ouvrable directement dans Excel (séparateur « ; », BOM UTF-8 pour les accents).

function cell(v: string | number | null | undefined): string {
  const s = v == null ? "" : String(v);
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Télécharge un fichier CSV. `rows[0]` est la ligne d'en-tête. */
export function downloadCsv(filename: string, rows: (string | number | null | undefined)[][]): void {
  const body = rows.map(r => r.map(cell).join(";")).join("\r\n");
  const blob = new Blob(["\uFEFF" + body], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const stamp = () => new Date().toISOString().slice(0, 10);

/**
 * Lit un fichier CSV (séparateur « ; » ou « , », guillemets gérés) en tableau de lignes.
 * La première ligne est l'en-tête. Les lignes vides sont ignorées.
 */
export function parseCsv(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const clean = text.replace(/^\uFEFF/, "");
  // Choix du séparateur : celui le plus présent sur la première ligne.
  const firstLine = clean.slice(0, clean.search(/\r?\n/) >= 0 ? clean.search(/\r?\n/) : clean.length);
  const delim = (firstLine.split(";").length >= firstLine.split(",").length) ? ";" : ",";
  const records: string[][] = [];
  let field = "", row: string[] = [], inQ = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (inQ) {
      if (c === '"') { if (clean[i + 1] === '"') { field += '"'; i++; } else inQ = false; }
      else field += c;
    } else if (c === '"') inQ = true;
    else if (c === delim) { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); records.push(row); row = []; field = ""; }
    else if (c === "\r") { /* ignore */ }
    else field += c;
  }
  if (field.length || row.length) { row.push(field); records.push(row); }
  const nonEmpty = records.filter(r => r.some(x => x.trim()));
  if (!nonEmpty.length) return { headers: [], rows: [] };
  const headers = nonEmpty[0].map(h => h.trim());
  const rows = nonEmpty.slice(1).map(r => {
    const o: Record<string, string> = {};
    headers.forEach((h, i) => { o[h] = (r[i] ?? "").trim(); });
    return o;
  });
  return { headers, rows };
}

/** Retrouve une valeur de colonne quels que soient les accents, la casse et les espaces. */
export function pick(row: Record<string, string>, ...names: string[]): string {
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  const keys = Object.keys(row);
  for (const name of names) {
    const target = norm(name);
    const k = keys.find(key => norm(key) === target) ?? keys.find(key => norm(key).includes(target));
    if (k && row[k]) return row[k];
  }
  return "";
}
