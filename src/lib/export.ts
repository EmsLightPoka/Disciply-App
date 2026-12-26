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
  return toTable(records);
}

/** Lignes brutes (CSV ou Excel) vers des lignes nommées par les titres de colonnes. */
function toTable(records: string[][]): { headers: string[]; rows: Record<string, string>[] } {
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

/** Lit un fichier Excel (.xlsx) ou CSV. La bibliothèque Excel n'est chargée qu'à ce moment. */
export async function readTable(file: File): Promise<{ headers: string[]; rows: Record<string, string>[] }> {
  if (!/\.xlsx$/i.test(file.name)) return parseCsv(await file.text());
  const { readXlsx } = await import("./xlsx");
  return toTable(readXlsx(new Uint8Array(await file.arrayBuffer())));
}
export const TABLE_ACCEPT = ".xlsx,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

/** Télécharge un modèle Excel à remplir. */
export async function downloadTemplate(filename: string, sheet: string, rows: string[][]): Promise<void> {
  const { writeXlsx } = await import("./xlsx");
  const url = URL.createObjectURL(new Blob([writeXlsx(sheet, rows).slice()], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Date d'un fichier importé en AAAA-MM-JJ : 2026-12-20, 20/12/2026, 20-12-26 ou nombre de jours Excel. Null si illisible. */
export function parseDate(raw: string): string | null {
  const v = raw.trim();
  const make = (y: number, m: number, d: number) => {
    const t = new Date(Date.UTC(y, m - 1, d));
    return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d ? t.toISOString().slice(0, 10) : null;
  };
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return make(+m[1], +m[2], +m[3]);
  m = v.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/);
  if (m) return make(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  // Excel compte les jours depuis le 30/12/1899.
  if (/^\d{5}(\.\d+)?$/.test(v)) return new Date(Date.UTC(1899, 11, 30) + Math.floor(+v) * 864e5).toISOString().slice(0, 10);
  return null;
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
