import { useState } from "react";
import { Link } from "react-router-dom";
import { useSession } from "../../lib/session";
import { useScope } from "../../lib/scope";
import { shortDate } from "../../lib/dates";
import { stepCount } from "../../lib/souls";
import { isCampusAdmin, type Soul } from "../../lib/types";
import { Avatar, Top, usePager } from "../../components/ui";
import { IArchive, IChart, ICheck, ISearch } from "../../components/Icons";

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const UNKNOWN = "Non précisé";

export default function Archives() {
  const { familyName, families, profile, settings } = useSession();
  const { souls, workers } = useScope();
  const [tab, setTab] = useState<"exited" | "established" | "summary">("exited");
  const [q, setQ] = useState("");
  const [fam, setFam] = useState("");
  const [maker, setMaker] = useState("");
  const [reason, setReason] = useState("");
  const [hideEmpty, setHideEmpty] = useState(true);
  const admin = isCampusAdmin(profile!.role);
  const exited = souls.filter(s => s.state === "exited"), est = souls.filter(s => s.state === "established");
  const reasonOf = (s: Soul) => s.exitReason || UNKNOWN;
  const reasons = [...new Set(exited.map(reasonOf))].sort((a, b) => a.localeCompare(b, "fr"));

  const list = (tab === "established" ? est : exited)
    .filter(s => (s.name + " " + s.phone + " " + s.neighborhood).toLowerCase().includes(q.trim().toLowerCase()))
    .filter(s => (!fam || s.familyId === fam) && (!maker || s.makerId === maker) && (tab !== "exited" || !reason || reasonOf(s) === reason))
    .sort((a, b) => (b.exitDate ?? "").localeCompare(a.exitDate ?? "") || a.name.localeCompare(b.name, "fr"));
  const { shown, pager } = usePager(list, [tab, q, fam, maker, reason].join("|"), 20);

  /** Mêmes définitions que la vue du campus : une âme affermie ou devenue faiseur n'est jamais une perte. */
  const rates = (l: Soul[]) => {
    const e = l.filter(s => s.state === "established").length, a = l.filter(s => s.state === "active");
    return { keep: pct(a.length + e, l.length), success: pct(e + a.filter(s => settings.steps.length > 0 && stepCount(s, settings) === settings.steps.length).length, l.length), out: pct(l.filter(s => s.state === "exited").length, l.length) };
  };
  const all = rates(souls);
  const summary = (admin ? families : families.filter(f => f.id === profile!.familyId))
    .map(f => ({ f, l: souls.filter(s => s.familyId === f.id) })).filter(x => !hideEmpty || x.l.some(s => s.state === "exited"));
  const makers = workers.filter(w => (w.role === "maker" || w.role === "assistant") && (!fam || w.familyId === fam));

  return (
    <div className={"page" + (tab === "summary" ? " wide" : "")}>
      <Top title="Archives" sub="Âmes sorties du suivi et disciples affermis" />
      <div className="grid2" style={{ gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        <div className="stat"><div className="ic"><ICheck /></div><div className="v">{all.keep} %</div><div className="l">taux de maintien</div></div>
        <div className="stat"><div className="ic"><IChart /></div><div className="v">{all.success} %</div><div className="l">taux de réussite</div></div>
        <div className="stat"><div className="ic"><IArchive /></div><div className="v">{all.out} %</div><div className="l">taux de sortie</div></div>
      </div>
      <div className="filters" style={{ marginTop: 8 }}>
        <button aria-pressed={tab === "exited"} onClick={() => setTab("exited")}>Sorties ({exited.length})</button>
        <button aria-pressed={tab === "established"} onClick={() => setTab("established")}>Affermis ({est.length})</button>
        <button aria-pressed={tab === "summary"} onClick={() => setTab("summary")}>Par famille et motif</button></div>

      {tab === "summary" ? <>
        <div className="tablewrap"><table className="t">
          <thead><tr><th>Famille</th>{reasons.map(r => <th key={r}>{r}</th>)}<th>Sorties</th><th>Maintien</th><th>Réussite</th><th>Taux de sortie</th></tr></thead>
          <tbody>{summary.map(({ f, l }) => { const x = rates(l), out = l.filter(s => s.state === "exited"); return (
            <tr key={f.id}><td>{f.name}</td>{reasons.map(r => <td key={r}>{out.filter(s => reasonOf(s) === r).length || "–"}</td>)}<td><b>{out.length}</b></td><td>{x.keep} %</td><td>{x.success} %</td><td>{x.out} %</td></tr>); })}</tbody>
        </table></div>
        {summary.length === 0 && <div className="empty">Aucune sortie pour l'instant.</div>}
        {admin && <div className="btnrow"><button className="btn ghost sm" style={{ flex: "none" }} aria-pressed={!hideEmpty} onClick={() => setHideEmpty(!hideEmpty)}>{hideEmpty ? "Afficher aussi les familles sans sortie" : "Masquer les familles sans sortie"}</button></div>}
      </> : <>
        <label className="search"><ISearch /><input placeholder="Chercher un nom, un téléphone, un quartier" value={q} onChange={e => setQ(e.target.value)} aria-label="Chercher dans les archives" /></label>
        <div className="grid2" style={{ margin: "8px 0" }}>
          {admin && <div className="field" style={{ margin: 0 }}><select aria-label="Famille" value={fam} onChange={e => { setFam(e.target.value); setMaker(""); }}><option value="">Toutes les familles</option>{families.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>}
          <div className="field" style={{ margin: 0 }}><select aria-label="Faiseur" value={maker} onChange={e => setMaker(e.target.value)}><option value="">Tous les faiseurs</option>{makers.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></div>
          {tab === "exited" && <div className="field" style={{ margin: 0 }}><select aria-label="Motif de sortie" value={reason} onChange={e => setReason(e.target.value)}><option value="">Tous les motifs</option>{reasons.map(r => <option key={r}>{r}</option>)}</select></div>}
        </div>
        <div className="list">{shown.map(s => (
          <Link key={s.id} className="row" to={`/ames/${s.id}`}><Avatar name={s.name} />
            <span className="main-col"><div className="name">{s.name}</div><div className="meta">{tab === "exited" ? reasonOf(s) : s.becameMaker ? "Devenue faiseur de disciples" : "Disciple affermi"}{s.exitDate ? ` · ${shortDate(s.exitDate)}` : ""}{admin ? ` · ${familyName(s.familyId)}` : ""}</div></span></Link>))}
          {list.length === 0 && <div className="empty">{q || fam || maker || reason ? "Aucune âme ne correspond." : "Rien pour l'instant."}</div>}</div>
        {pager}
      </>}
      <p className="small">Ouvre une fiche puis Actions pour réintégrer une âme. Maintien : âmes encore suivies ou affermies. Réussite : affermies ou ayant validé toutes les étapes. Sortie : âmes parties. Le tout sur les âmes reçues.</p>
    </div>
  );
}
