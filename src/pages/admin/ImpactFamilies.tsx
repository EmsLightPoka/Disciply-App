import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { collection, query, where } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { useQuery } from "../../lib/hooks";
import { useSession } from "../../lib/session";
import { useScope } from "../../lib/scope";
import { isDemoCampus } from "../../lib/demo";
import { DEMO_IMPACT, createImpact, deleteImpact, dueDay, impactReportId, lastMeetings, memberCard, reportState, sameCard, syncMembers, updateImpact, type ImpactData } from "../../lib/impact";
import { waLink } from "../../lib/invite";
import { longDate } from "../../lib/dates";
import { IMPACT_LABEL, isCampusAdmin, type ImpactFamily, type ImpactMember, type ImpactReport } from "../../lib/types";
import { nbPhone } from "../../components/ImpactCard";
import { telHref } from "../../lib/souls";
import { TABLE_ACCEPT, pick, readTable } from "../../lib/export";
import { Avatar, Loading, Sheet, Top, frError, useToast } from "../../components/ui";
import { IChat, IDownload, IPhone, IPlus } from "../../components/Icons";

/** Familles d'impact du campus : FI (jeudi) et FI jeunes (mardi), avec quartiers, pilote, copilote et hôte. Tout le monde les voit, le leader les gère. */
export default function ImpactFamilies() {
  const { campusId, campus, profile } = useSession();
  const { impact, impactLoading, active, souls, loading } = useScope();
  const admin = isCampusAdmin(profile?.role);
  const mine = profile?.impactFamilyId;
  const toast = useToast();
  const [edit, setEdit] = useState<ImpactFamily | "new" | null>(null);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<ImpactData[] | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  // Où en est le rapport de la dernière rencontre, pour chaque famille d'impact.
  const last = { FI: lastMeetings("FI", 1)[0], FIJ: lastMeetings("FIJ", 1)[0] };
  const reports = useQuery<ImpactReport>(admin && campusId ? query(collection(db, "impactReports"), where("campusId", "==", campusId), where("date", "in", [last.FI, last.FIJ])) : null, [admin, campusId, last.FI, last.FIJ]);
  // Les pilotes voient une carte par âme rattachée : on complète ici celles qui manquent ou ne sont plus à jour.
  const cards = useQuery<ImpactMember>(admin && campusId ? query(collection(db, "impactMembers"), where("campusId", "==", campusId)) : null, [admin, campusId]);
  const synced = useRef("");
  useEffect(() => {
    if (!admin || !campusId || loading || cards.loading || cards.error || !souls.length || souls.some(s => s.campusId !== campusId) || synced.current === campusId) return;
    synced.current = campusId;
    const saved = new Map(cards.data.map(c => [c.id, c]));
    const fix = souls.map(s => ({ id: s.id, card: memberCard(s) })).filter(x => !sameCard(x.card, saved.get(x.id)));
    const known = new Set(souls.map(s => s.id));
    syncMembers([...fix, ...cards.data.filter(c => !known.has(c.id)).map(c => ({ id: c.id, card: null }))]).catch(() => {});
  }, [admin, campusId, loading, cards.loading, cards.error, cards.data, souls]);
  const count = (id: string) => active.filter(s => s.impactFamilyId === id).length;

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const { rows } = await readTable(file);
      const data: ImpactData[] = rows.map(r => {
        const kindRaw = pick(r, "type", "kind").toLowerCase();
        const kind: "FI" | "FIJ" = /fij|jeune|mardi/.test(kindRaw) ? "FIJ" : "FI";
        return {
          campusId: campusId!, name: pick(r, "nom", "name"), kind,
          quartiers: pick(r, "quartiers", "quartier").split(/[,;/]/).map(x => x.trim()).filter(Boolean),
          address: pick(r, "adresse", "address", "repere"),
          pilotName: pick(r, "pilote", "pilot"), pilotPhone: pick(r, "telephone pilote", "tel pilote", "pilotphone"),
          copilotName: pick(r, "copilote"), copilotPhone: pick(r, "telephone copilote", "tel copilote"),
          hostName: pick(r, "hote", "host"), hostPhone: pick(r, "telephone hote", "tel hote", "hostphone")
        };
      }).filter(d => d.name);
      if (!data.length) { toast("Aucune famille trouvée dans le fichier. Vérifie la colonne « Nom »."); return; }
      setPreview(data);
    } catch { toast("Fichier illisible. Utilise un fichier Excel (.xlsx) ou CSV."); }
  }

  async function doImport() {
    if (!preview) return;
    setBusy(true);
    let ok = 0;
    try { for (const d of preview) { await createImpact(d); ok++; } toast(`${ok} famille${ok > 1 ? "s" : ""} d'impact importée${ok > 1 ? "s" : ""}`); setPreview(null); }
    catch (e) { toast(`${ok} importées puis erreur : ${frError(e)}`); }
    finally { setBusy(false); }
  }

  async function demo() {
    setBusy(true);
    try { for (const d of DEMO_IMPACT) await createImpact({ ...d, campusId: campusId! }); toast("Exemples ajoutés"); }
    catch (e) { toast(frError(e)); } finally { setBusy(false); }
  }
  const group = (k: "FI" | "FIJ") => impact.filter(f => f.kind === k);

  if (impactLoading) return <Loading />;
  return (
    <div className="page">
      <Top title="Familles d'impact" sub={`${impact.length} famille${impact.length > 1 ? "s" : ""}${profile?.role === "pilot" ? "" : ` · ${active.filter(s => s.impactFamilyId).length} âmes rattachées`}`} right={!admin ? undefined : <div className="btnrow" style={{ margin: 0 }}><button className="btn ghost sm" style={{ flex: "none" }} onClick={() => fileRef.current?.click()}><IDownload />Importer</button><button className="btn primary sm" style={{ flex: "none" }} onClick={() => setEdit("new")}><IPlus />Nouvelle</button></div>} />
      <input ref={fileRef} type="file" accept={TABLE_ACCEPT} hidden onChange={onFile} />
      {impact.length === 0 && <div className="hero" style={{ marginBottom: 16 }}>
        <span className="big">Aucune famille d'impact pour l'instant</span>
        <span className="small">{admin ? "Ajoute chaque famille d'impact avec ses quartiers, son pilote, son copilote et son hôte. L'app proposera ensuite à chaque âme la famille d'impact la plus proche de chez elle." : "Le leader du campus doit d'abord les ajouter."}</span>
        {admin && isDemoCampus(campus?.name) && <button className="btn grad" style={{ alignSelf: "flex-start" }} disabled={busy} onClick={demo}>Ajouter des exemples de démonstration</button>}
      </div>}
      {(["FI", "FIJ"] as const).map(k => group(k).length > 0 && <div key={k}>
        <div className="eyebrow">{k === "FI" ? "Familles d'impact · le jeudi" : "Familles d'impact jeunes (moins de 25 ans) · le mardi"}</div>
        <div className="list">{group(k).map(f => {
          const date = last[f.kind];
          const r = reports.data.find(x => x.id === impactReportId(date, f.id));
          const st = reportState(r, date);
          const es = Object.values(r?.entries ?? {}); const here = es.filter(e => e.present).length;
          const lead = f.pilotPhone ? { n: f.pilotName, p: f.pilotPhone } : { n: f.copilotName ?? "", p: f.copilotPhone ?? "" };
          const to = admin ? `/familles-impact/${f.id}` : mine === f.id ? "/ma-fi" : null;
          const body = <>
            <div className="name">{f.name}{mine === f.id ? " (la mienne)" : ""}</div>
            <div className="meta">{f.quartiers.join(", ") || "Quartiers à préciser"}{profile?.role === "pilot" ? "" : ` · ${count(f.id)} âme${count(f.id) > 1 ? "s" : ""}`}</div>
            <div className="meta">Pilote : {f.pilotName || "—"}{f.pilotPhone ? ` · ${nbPhone(f.pilotPhone)}` : ""}</div>
            {f.copilotName && <div className="meta">Copilote : {f.copilotName}{f.copilotPhone ? ` · ${nbPhone(f.copilotPhone)}` : ""}</div>}
            {f.hostName && <div className="meta">Hôte : {f.hostName}{f.hostPhone ? ` · ${nbPhone(f.hostPhone)}` : ""}</div>}
            {admin && !reports.loading && <div className="meta" style={{ marginTop: 6 }}>
              <span className={"chip " + (st === "done" ? "ok" : st === "late" ? "bad" : "warn")}>{st === "done" ? "Rapport validé" : st === "late" ? "Rapport en retard" : `Rapport à valider ${dueDay(f.kind)}`}</span>
              <span>{r?.held === false ? "Rencontre non tenue" : es.length ? `${here} P · ${es.length - here} A` : ""}</span></div>}
          </>;
          return <div className="row" key={f.id} style={{ alignItems: "flex-start" }}>
            <Avatar name={f.name} />
            {to ? <Link className="main-col" style={{ textDecoration: "none", color: "inherit" }} to={to}>{body}</Link> : <span className="main-col">{body}</span>}
            <span style={{ display: "grid", gap: 6 }}>
              {admin && <button className="btn ghost sm" onClick={() => setEdit(f)} aria-label={`Modifier ${f.name}`}>Modifier</button>}
              <span style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
                {lead.p && <a className="iconbtn call" href={telHref(lead.p)} aria-label={`Appeler le pilote de ${f.name}`}><IPhone /></a>}
                {admin && st !== "done" && st !== "open" && lead.p && <a className="iconbtn" target="_blank" rel="noreferrer" aria-label={`Rappeler le rapport au pilote de ${f.name}`} title="Rappeler le rapport"
                  href={waLink(lead.p, `Bonjour ${lead.n.split(" ")[0]}, merci de valider dans Disciply le rapport de ${f.name} pour la rencontre du ${longDate(date)}. Que Dieu te bénisse.`)}><IChat /></a>}
              </span>
            </span>
          </div>; })}</div>
      </div>)}
      {admin && <p className="small">Importer : un fichier CSV avec les colonnes <b>Nom, Type (FI ou FIJ), Quartiers, Adresse, Pilote, Téléphone pilote, Copilote, Téléphone copilote, Hôte, Téléphone hôte</b>.</p>}
      {edit && <ImpactSheet f={edit === "new" ? null : edit} onClose={() => setEdit(null)} />}
      {preview && <Sheet title={`Importer ${preview.length} famille${preview.length > 1 ? "s" : ""} d'impact`} onClose={() => !busy && setPreview(null)}>
        <p className="small" style={{ marginTop: 0 }}>Vérifie avant d'importer. Les familles existantes ne sont pas remplacées : tu peux en avoir en double si tu réimportes.</p>
        <div className="list">{preview.slice(0, 8).map((d, i) => (
          <div className="note" key={i}><b style={{ fontWeight: 500 }}>{d.name}</b> · {IMPACT_LABEL[d.kind]}<div className="small">{d.quartiers.join(", ") || "Quartiers à préciser"}{d.pilotName ? ` · Pilote ${d.pilotName}` : ""}</div></div>))}
          {preview.length > 8 && <div className="small" style={{ padding: "4px 2px" }}>… et {preview.length - 8} autre{preview.length - 8 > 1 ? "s" : ""}.</div>}</div>
        <button className="btn primary block" disabled={busy} onClick={doImport}>{busy ? "Import en cours…" : `Importer ${preview.length} famille${preview.length > 1 ? "s" : ""}`}</button>
      </Sheet>}
    </div>
  );
}

function ImpactSheet({ f, onClose }: { f: ImpactFamily | null; onClose: () => void }) {
  const { campusId, profile } = useSession();
  const { souls, workers } = useScope();
  const [confirm, setConfirm] = useState(false);
  const toast = useToast();
  const [d, setD] = useState({ name: f?.name ?? "", kind: f?.kind ?? "FI", quartiers: f?.quartiers.join(", ") ?? "", address: f?.address ?? "", pilotName: f?.pilotName ?? "", pilotPhone: f?.pilotPhone ?? "", copilotName: f?.copilotName ?? "", copilotPhone: f?.copilotPhone ?? "", hostName: f?.hostName ?? "", hostPhone: f?.hostPhone ?? "" });
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof d, v: string) => setD({ ...d, [k]: v });
  async function save() {
    setBusy(true);
    const data: ImpactData = { campusId: campusId!, name: d.name.trim(), kind: d.kind as "FI" | "FIJ", quartiers: d.quartiers.split(/[,;\n]/).map(x => x.trim()).filter(Boolean), address: d.address.trim(), pilotName: d.pilotName.trim(), pilotPhone: d.pilotPhone.trim(), copilotName: d.copilotName.trim(), copilotPhone: d.copilotPhone.trim(), hostName: d.hostName.trim(), hostPhone: d.hostPhone.trim() };
    try { if (f) await updateImpact(f.id, data); else await createImpact(data); toast("Famille d'impact enregistrée"); onClose(); }
    catch (e) { toast(frError(e)); } finally { setBusy(false); }
  }
  return (
    <Sheet title={f ? f.name : "Nouvelle famille d'impact"} onClose={onClose}>
      <div className="field"><label htmlFor="fi-name">Nom</label><input id="fi-name" value={d.name} onChange={e => set("name", e.target.value)} placeholder="Ex. FI Bastos" /></div>
      <div className="field"><span className="label">Type</span><div className="toggle">
        <button type="button" aria-pressed={d.kind === "FI"} onClick={() => set("kind", "FI")}>FI · jeudi</button>
        <button type="button" aria-pressed={d.kind === "FIJ"} onClick={() => set("kind", "FIJ")}>FI jeunes · mardi</button></div></div>
      <div className="field"><label htmlFor="fi-q">Quartiers couverts</label><input id="fi-q" value={d.quartiers} onChange={e => set("quartiers", e.target.value)} placeholder="Ex. Bastos, Etoudi" /><span className="hint">Sépare par des virgules. Sert à proposer la FI la plus proche de chaque âme.</span></div>
      <div className="field"><label htmlFor="fi-a">Adresse ou repère (facultatif)</label><input id="fi-a" value={d.address} onChange={e => set("address", e.target.value)} /></div>
      <div className="grid2">
        <div className="field"><label htmlFor="fi-pn">Pilote</label><input id="fi-pn" value={d.pilotName} onChange={e => set("pilotName", e.target.value)} /></div>
        <div className="field"><label htmlFor="fi-pp">Téléphone du pilote</label><input id="fi-pp" type="tel" value={d.pilotPhone} onChange={e => set("pilotPhone", e.target.value)} /></div>
        <div className="field"><label htmlFor="fi-cn">Copilote</label><input id="fi-cn" value={d.copilotName} onChange={e => set("copilotName", e.target.value)} /></div>
        <div className="field"><label htmlFor="fi-cp">Téléphone du copilote</label><input id="fi-cp" type="tel" value={d.copilotPhone} onChange={e => set("copilotPhone", e.target.value)} /></div>
        <div className="field"><label htmlFor="fi-hn">Hôte (qui reçoit chez lui)</label><input id="fi-hn" value={d.hostName} onChange={e => set("hostName", e.target.value)} /></div>
        <div className="field"><label htmlFor="fi-hp">Téléphone de l'hôte</label><input id="fi-hp" type="tel" value={d.hostPhone} onChange={e => set("hostPhone", e.target.value)} /></div>
      </div>
      <button className="btn primary block" disabled={busy || !d.name.trim() || !(d.pilotName.trim() || d.copilotName.trim())} onClick={save}>Enregistrer</button>
      {!(d.pilotName.trim() || d.copilotName.trim()) && <p className="small">Indique au moins un pilote ou un copilote.</p>}
      {f && <div className="btnrow"><button className="btn danger" disabled={busy} onClick={async () => {
        if (!confirm) return setConfirm(true);
        setBusy(true);
        try { await deleteImpact(profile!.id, f, souls, workers); toast("Famille d'impact supprimée"); onClose(); } catch (e) { toast(frError(e)); } finally { setBusy(false); }
      }}>{confirm ? "Confirmer la suppression" : "Supprimer"}</button></div>}
      {confirm && <p className="small">Ses âmes et ses pilotes seront détachés. Les présences déjà notées restent sur la fiche de chaque âme.</p>}
      <p className="small">{IMPACT_LABEL[d.kind as "FI" | "FIJ"]}</p>
    </Sheet>);
}
