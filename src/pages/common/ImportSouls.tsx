import { useRef, useState } from "react";
import { useSession } from "../../lib/session";
import { useScope } from "../../lib/scope";
import { createSoul } from "../../lib/api";
import { TABLE_ACCEPT, downloadTemplate, parseDate, pick, readTable } from "../../lib/export";
import { nationalPhone, phoneError, samePhone } from "../../lib/souls";
import { findInviter, normName } from "../../lib/inviters";
import { today } from "../../lib/dates";
import { Sheet, frError, useToast } from "../../components/ui";
import { IDownload } from "../../components/Icons";
import type { SoulFields } from "./SoulForm";

type Line = SoulFields & { familyId: string; familyName: string; makerId: string | null; makerName: string; problem?: string; duplicate?: boolean };

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");

/** Ligne d'exemple du modèle, ignorée à l'import si elle est restée. */
const EXAMPLE = "Exemple à effacer";

/** Import d'âmes depuis un fichier Excel ou CSV (leader du campus et au-dessus). Rattachement à la famille par son nom, anti-doublon par téléphone. */
export default function ImportSouls() {
  const { profile, families, campusId, settings } = useSession();
  const { souls, workers } = useScope();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [busy, setBusy] = useState(false);
  const me = profile!;
  const [open, setOpen] = useState(false);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const { rows } = await readTable(file);
      const seen = new Set<string>();
      const parsed: Line[] = rows.map(r => {
        const name = pick(r, "nom", "name", "prenom");
        const phone = pick(r, "telephone", "tel", "phone", "numero");
        const g = norm(pick(r, "sexe", "gender"));
        const gender: "F" | "H" = /^h|homme|male|^m/.test(g) ? "H" : "F";
        const statusRaw = norm(pick(r, "statut", "status"));
        const status: "NC" | "NA" = statusRaw.includes("na") || statusRaw.includes("arrivant") ? "NA" : "NC";
        const famName = pick(r, "famille", "family");
        const fam = families.find(f => norm(f.name) === norm(famName)) ?? (families.length === 1 ? families[0] : undefined);
        const ageRaw = pick(r, "age");
        const age = ageRaw && !Number.isNaN(Number(ageRaw)) ? Number(ageRaw) : null;
        const dateRaw = pick(r, "date d'arrivee", "arrivee", "date");
        const arrivalDate = dateRaw ? parseDate(dateRaw) : today();
        const makerRaw = pick(r, "faiseur", "maker");
        const maker = makerRaw ? workers.filter(w => (w.role === "maker" || w.role === "assistant") && w.active && w.familyId === fam?.id && normName(w.name) === normName(makerRaw)) : [];
        const svRaw = norm(pick(r, "culte", "service"));
        const inviter = pick(r, "invitee par", "inviter", "invite par");
        const link = findInviter(inviter, workers, souls);
        const line: Line = {
          name, phone, gender, status, age, neighborhood: pick(r, "quartier", "neighborhood"),
          service: settings.services.find(x => norm(x) === svRaw) ?? settings.services[0] ?? "", arrivalDate: arrivalDate ?? "", inviter, inviterId: link?.id ?? null, inviterKind: link?.kind ?? null,
          young: age != null ? age < 25 : false, familyId: fam?.id ?? "", familyName: fam?.name ?? famName,
          makerId: maker.length === 1 ? maker[0].id : null, makerName: makerRaw
        };
        if (!name) line.problem = "Nom manquant";
        else if (!line.familyId) line.problem = famName ? `Famille « ${famName} » introuvable` : "Famille manquante";
        else if (!arrivalDate) line.problem = `Date « ${dateRaw} » illisible`;
        else if (arrivalDate > today()) line.problem = "Date d'arrivée dans le futur";
        else if (phone && phoneError(phone)) line.problem = "Téléphone invalide";
        else {
          const nat = nationalPhone(phone);
          if (nat.length >= 8) {
            if (seen.has(nat)) line.duplicate = true; else seen.add(nat);
            if (!line.duplicate && souls.some(s => samePhone(s.phone, phone))) line.duplicate = true;
          }
        }
        return line;
      }).filter(l => normName(l.name) !== normName(EXAMPLE));
      if (!parsed.length) { toast("Aucune ligne trouvée. Vérifie le fichier (colonne « Nom »)."); return; }
      setLines(parsed);
    } catch { toast("Fichier illisible. Utilise un fichier Excel (.xlsx) ou CSV."); }
  }

  const template = () => downloadTemplate("modele-import-ames-disciply.xlsx", "Âmes", [
    ["Nom", "Téléphone", "Sexe", "Âge", "Quartier", "Statut", "Famille", "Faiseur", "Culte", "Date d'arrivée", "Invitée par"],
    [EXAMPLE, "695000000", "Femme", "23", "Bastos", "NC", families[0]?.name ?? "", "", settings.services[0] ?? "", today().split("-").reverse().join("/"), ""]
  ]).catch(e => toast(frError(e)));

  const ok = lines?.filter(l => !l.problem && !l.duplicate) ?? [];
  const skipped = lines?.filter(l => l.problem || l.duplicate) ?? [];

  async function doImport() {
    if (!campusId || !ok.length) return;
    setBusy(true);
    let done = 0;
    try {
      for (const l of ok) {
        const { familyId, makerId, makerName: _m, familyName: _fn, problem: _p, duplicate: _d, ...fields } = l;
        void _m; void _fn; void _p; void _d;
        await createSoul(me, campusId, { ...fields, familyId, makerId });
        done++;
      }
      toast(`${done} âme${done > 1 ? "s" : ""} importée${done > 1 ? "s" : ""}. ${ok.some(l => !l.makerId) ? "Celles sans faiseur sont dans « À attribuer »." : ""}`);
      setLines(null); setOpen(false);
    } catch (e) { toast(`${done} importées puis erreur : ${frError(e)}`); }
    finally { setBusy(false); }
  }

  return (
    <>
      <button className="btn ghost sm" style={{ flex: "none" }} onClick={() => setOpen(true)}><IDownload />Importer (Excel)</button>
      <input ref={fileRef} type="file" accept={TABLE_ACCEPT} hidden onChange={onFile} />
      {open && !lines && <Sheet title="Importer des âmes" onClose={() => setOpen(false)}>
        <p className="small" style={{ marginTop: 0 }}>Remplis le modèle, une âme par ligne, puis choisis ton fichier. Tu verras un aperçu avant d'enregistrer.</p>
        <div className="opts">
          <button onClick={template}>1. Télécharger le modèle Excel</button>
          <button onClick={() => fileRef.current?.click()}>2. Choisir mon fichier rempli</button>
        </div>
        <p className="small">Fichiers acceptés : Excel (.xlsx) et CSV. Un ancien fichier .xls doit d'abord être enregistré en .xlsx.</p>
      </Sheet>}
      {lines && <Sheet title="Importer des âmes" onClose={() => !busy && setLines(null)}>
        <p className="small" style={{ marginTop: 0 }}>Vérifie avant d'enregistrer. Les âmes dont le faiseur n'est pas indiqué ou pas reconnu arrivent dans « À attribuer ».</p>
        <div className="toggle" style={{ marginBottom: 10 }}>
          <span aria-pressed="true" style={{ padding: 10, textAlign: "center" }}><b>{ok.length}</b> à importer</span>
          <span aria-pressed={skipped.length > 0} style={{ padding: 10, textAlign: "center" }}><b>{skipped.length}</b> ignorée{skipped.length > 1 ? "s" : ""}</span>
        </div>
        <div className="list">
          {ok.slice(0, 6).map((l, i) => <div className="note" key={"o" + i}><b style={{ fontWeight: 500 }}>{l.name}</b> · {l.status} · {l.familyName}{l.makerId ? ` · ${l.makerName}` : l.makerName ? ` · faiseur « ${l.makerName} » pas trouvé` : ""}<div className="small">{l.phone || "sans numéro"}{l.neighborhood ? ` · ${l.neighborhood}` : ""}</div></div>)}
          {ok.length > 6 && <div className="small" style={{ padding: "2px" }}>… et {ok.length - 6} autre{ok.length - 6 > 1 ? "s" : ""}.</div>}
          {skipped.map((l, i) => <div className="note" key={"s" + i} style={{ borderColor: "var(--warn)" }}><b style={{ fontWeight: 500 }}>{l.name || "(sans nom)"}</b> <span className="chip warn">{l.duplicate ? "Doublon" : l.problem}</span></div>)}
        </div>
        <button className="btn primary block" disabled={busy || !ok.length} onClick={doImport}>{busy ? "Import en cours…" : `Importer ${ok.length} âme${ok.length > 1 ? "s" : ""}`}</button>
      </Sheet>}
    </>
  );
}
