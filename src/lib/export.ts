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
