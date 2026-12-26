import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

/** Vraie lecture et écriture de fichiers Excel (.xlsx), limitées à ce dont l'app a besoin : la première feuille, du texte et des nombres. */

const tags = (el: Document | Element, name: string) => Array.from(el.getElementsByTagNameNS("*", name));
const colIndex = (ref: string) => [...ref.replace(/\d/g, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
/** Texte d'une cellule riche, sans les annotations phonétiques. */
const richText = (el: Element) => tags(el, "t").filter(t => t.parentElement?.localName !== "rPh").map(t => t.textContent ?? "").join("");

export function readXlsx(data: Uint8Array): string[][] {
  const files = unzipSync(data, { filter: f => /^xl\/(workbook\.xml|sharedStrings\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml)$/.test(f.name) });
  const xml = (name: string) => (files[name] ? new DOMParser().parseFromString(strFromU8(files[name]), "application/xml") : null);
  const wb = xml("xl/workbook.xml");
  if (!wb) throw new Error("Ce fichier n'est pas un classeur Excel.");
  const first = tags(wb, "sheet")[0];
  const rid = first && Array.from(first.attributes).find(a => a.localName === "id" && a.prefix)?.value;
  const rels = xml("xl/_rels/workbook.xml.rels");
  const target = rels && tags(rels, "Relationship").find(r => r.getAttribute("Id") === rid)?.getAttribute("Target");
  const sheet = xml(target ? (target.startsWith("/") ? target.slice(1) : `xl/${target}`) : "xl/worksheets/sheet1.xml");
  if (!sheet) throw new Error("Feuille introuvable dans ce fichier Excel.");
  const strings = xml("xl/sharedStrings.xml");
  const shared = strings ? tags(strings, "si").map(richText) : [];
  return tags(sheet, "row").map(row => {
    const out: string[] = [];
    for (const c of tags(row, "c")) {
      const ref = c.getAttribute("r");
      const i = ref ? colIndex(ref) : out.length;
      const type = c.getAttribute("t");
      const v = tags(c, "v")[0]?.textContent ?? "";
      out[i] = type === "s" ? shared[Number(v)] ?? "" : type === "inlineStr" ? richText(c) : type === "e" ? "" : v;
    }
    return Array.from(out, x => x ?? "");
  });
}

const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
const colName = (i: number): string => (i >= 26 ? colName(Math.floor(i / 26) - 1) : "") + String.fromCharCode(65 + (i % 26));

/** Un classeur d'une feuille ; la première ligne (les titres) est en gras. Tout est en texte : les numéros gardent leur zéro. */
export function writeXlsx(sheetName: string, rows: string[][]): Uint8Array {
  const head = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const rel = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const pkg = "http://schemas.openxmlformats.org/package/2006";
  const cols = Math.max(...rows.map(r => r.length));
  const body = rows.map((r, y) => `<row r="${y + 1}">${r.map((v, x) => `<c r="${colName(x)}${y + 1}" t="inlineStr" s="${y ? 0 : 1}"><is><t xml:space="preserve">${esc(v)}</t></is></c>`).join("")}</row>`).join("");
  const files: Record<string, string> = {
    "[Content_Types].xml": `<Types xmlns="${pkg}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`,
    "_rels/.rels": `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `<workbook xmlns="${main}" xmlns:r="${rel}"><sheets><sheet name="${esc(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships xmlns="${pkg}/relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="2"><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/></cellXfs></styleSheet>`,
    "xl/worksheets/sheet1.xml": `<worksheet xmlns="${main}"><cols><col min="1" max="${cols}" width="20" style="0" customWidth="1"/></cols><sheetData>${body}</sheetData></worksheet>`
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(head + v)])));
}
