import { useEffect, useState } from "react";
import { collection, getDocs } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { useSession } from "../../lib/session";
import { useScope } from "../../lib/scope";
import { isGlobal, type Family, type Settings, type Soul } from "../../lib/types";
import { Loading, Top } from "../../components/ui";
import { IDownload } from "../../components/Icons";
import { downloadCsv, stamp } from "../../lib/export";

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** Vue d'ensemble : toute l'église d'un coup d'œil, du campus à chaque famille. Uniquement des totaux, aucun nom. */
export default function Overview() {
  const { profile, settings, families, campus, campuses } = useSession();
  const { souls, loading } = useScope();
  const global = isGlobal(profile?.role);
  const [scope, setScope] = useState<"campus" | "all">("campus");
  const [all, setAll] = useState<{ souls: Soul[]; families: Family[] } | null>(null);
  useEffect(() => {
    if (scope !== "all" || all) return;
    Promise.all([getDocs(collection(db, "souls")), getDocs(collection(db, "families"))]).then(([s, f]) =>
      setAll({ souls: s.docs.map(d => ({ id: d.id, ...d.data() }) as Soul), families: f.docs.map(d => ({ id: d.id, ...d.data() }) as Family) }));
  }, [scope, all]);
  if (loading) return <Loading />;
  const list = scope === "all" ? all?.souls : souls;
  const fams = scope === "all" ? all?.families ?? [] : families;

  return (
    <div className="page wide">
      <Top title="Vue d'ensemble" sub="Totaux seulement : aucun nom n'apparaît ici." right={list ? <button className="btn ghost sm" style={{ flex: "none" }} onClick={() => exportOverview(list, fams, settings, scope === "all" ? campuses : null)}><IDownload />Exporter</button> : undefined} />
      {global && <div className="toggle" style={{ marginBottom: 12 }}>
        <button aria-pressed={scope === "campus"} onClick={() => setScope("campus")}>{campus?.name ?? "Ce campus"}</button>
        <button aria-pressed={scope === "all"} onClick={() => setScope("all")}>Toute l'église</button></div>}
      {!list ? <Loading /> : <>
        <Funnel souls={list} settings={settings} />
        <Retention souls={list} />
        {scope === "all" && <>
          <div className="eyebrow">Par campus</div>
          <Table rows={campuses.map(c => ({ name: c.name, souls: list.filter(s => s.campusId === c.id) }))} />
        </>}
        <div className="eyebrow">Par famille{scope === "all" ? " (tous les campus)" : ""}</div>
        <Table rows={fams.map(f => ({ name: scope === "all" ? `${f.name} · ${campuses.find(c => c.id === f.campusId)?.name ?? ""}` : f.name, souls: list.filter(s => s.familyId === f.id) }))} />
        <Exits souls={list} />
      </>}
    </div>
  );
}

/** Export Excel des totaux : parcours de croissance, par campus (si « toute l'église ») et par famille. */
function exportOverview(souls: Soul[], fams: Family[], settings: Settings, campuses: { id: string; name: string }[] | null) {
  const tableRow = (name: string, list: Soul[]) => {
    const a = list.filter(s => s.state === "active").length, e = list.filter(s => s.state === "established").length, x = list.filter(s => s.state === "exited").length;
    return [name, list.length, a, e, x, `${pct(a + e, list.length)}%`];
  };
  const rows: (string | number)[][] = [];
  rows.push(["Parcours de croissance", "Nombre", "Part"]);
  const funnel = [["Âmes reçues", souls.length], ...settings.steps.map(st => [st.label, souls.filter(s => s.steps?.[st.id]).length] as [string, number]),
    ["Disciples affermis", souls.filter(s => s.state === "established").length], ["Devenues faiseurs", souls.filter(s => s.becameMaker).length] as [string, number]];
  for (const [l, n] of funnel) rows.push([l, n, `${pct(Number(n), souls.length)}%`]);
  rows.push([]);
  const head = ["", "Reçues", "En suivi", "Affermies", "Sorties", "Maintien"];
  if (campuses) {
    rows.push(["Par campus", ...head.slice(1)]);
    for (const c of campuses) rows.push(tableRow(c.name, souls.filter(s => s.campusId === c.id)));
    rows.push([]);
  }
  rows.push(["Par famille", ...head.slice(1)]);
  for (const f of fams) rows.push(tableRow(campuses ? `${f.name} · ${campuses.find(c => c.id === f.campusId)?.name ?? ""}` : f.name, souls.filter(s => s.familyId === f.id)));
  downloadCsv(`disciply-vue-ensemble-${stamp()}`, rows);
}

/** À quelle étape perd-on des âmes ? */
function Funnel({ souls, settings }: { souls: Soul[]; settings: Settings }) {
  const total = souls.length;
  const rows = [{ l: "Âmes reçues", n: total }, ...settings.steps.map(st => ({ l: st.label, n: souls.filter(s => s.steps?.[st.id]).length })),
    { l: "Disciples affermis", n: souls.filter(s => s.state === "established").length }, { l: "Devenues faiseurs", n: souls.filter(s => s.becameMaker).length }];
  let worst = 1, worstDrop = -1;
  for (let i = 1; i < rows.length - 2; i++) { const d = rows[i - 1].n - rows[i].n; if (d > worstDrop) { worstDrop = d; worst = i; } }
  return <>
    <div className="eyebrow">Parcours de croissance</div>
    <div className="card funnel">{rows.map((r, i) => (
      <div key={r.l} className={"fr" + (i === worst && worstDrop > 0 ? " worst" : "")}>
        <span className="fl">{r.l}</span>
        <span className="track"><b style={{ width: `${pct(r.n, total)}%` }} /></span>
        <span className="fn"><b>{r.n}</b> · {pct(r.n, total)} %</span>
        {i > 0 && i < rows.length - 2 && rows[i - 1].n > r.n && <span className="fd">−{rows[i - 1].n - r.n}</span>}
      </div>))}
      {worstDrop > 0 && <p className="small" style={{ margin: "10px 0 0" }}>C'est avant l'étape <b>« {rows[worst].l} »</b> qu'on perd le plus d'âmes ({worstDrop}). C'est là qu'il faut agir en priorité.</p>}
    </div>
  </>;
}

/** Fidélité : parmi les âmes reçues il y a un certain temps, combien sont encore dans le suivi. */
function Retention({ souls }: { souls: Soul[] }) {
  const now = Date.now();
  const ageDays = (s: Soul) => s.arrivalDate ? (now - new Date(s.arrivalDate + "T00:00:00").getTime()) / 864e5 : -1;
  const cohort = (minDays: number) => souls.filter(s => ageDays(s) >= minDays);
  const kept = (list: Soul[]) => list.filter(s => s.state !== "exited").length;
  const bars = [
    { l: "Après 1 mois", c: cohort(30) },
    { l: "Après 3 mois", c: cohort(90) },
    { l: "Après 6 mois", c: cohort(180) },
  ].filter(b => b.c.length > 0);
  if (bars.length === 0) return null;
  return <>
    <div className="eyebrow">Fidélité (âmes encore dans le suivi)</div>
    <div className="list">{bars.map(({ l, c }) => { const k = kept(c); return (
      <div className="bar" key={l}><span className="lbl">{l}</span><span className="track"><b style={{ width: `${pct(k, c.length)}%` }} /></span><span className="pct">{pct(k, c.length)} % · {k}/{c.length}</span></div>
    ); })}</div>
    <p className="small" style={{ margin: "6px 2px 0" }}>Part des âmes reçues il y a au moins 1, 3 ou 6 mois qui sont encore suivies ou affermies (pas sorties du suivi).</p>
  </>;
}

function Table({ rows }: { rows: { name: string; souls: Soul[] }[] }) {
  return <div className="tablewrap"><table className="t">
    <thead><tr><th></th><th>Reçues</th><th>En suivi</th><th>Affermies</th><th>Sorties</th><th>Maintien</th></tr></thead>
    <tbody>{rows.map(r => { const a = r.souls.filter(s => s.state === "active").length, e = r.souls.filter(s => s.state === "established").length, x = r.souls.filter(s => s.state === "exited").length;
      return <tr key={r.name}><td>{r.name}</td><td>{r.souls.length}</td><td>{a}</td><td>{e}</td><td>{x}</td><td>{pct(a + e, r.souls.length)} %</td></tr>; })}</tbody>
  </table></div>;
}

function Exits({ souls }: { souls: Soul[] }) {
  const out = souls.filter(s => s.state === "exited");
  if (!out.length) return null;
  const by = new Map<string, number>(); out.forEach(s => by.set(s.exitReason ?? "Autre", (by.get(s.exitReason ?? "Autre") ?? 0) + 1));
  return <>
    <div className="eyebrow">Pourquoi des âmes sortent du suivi</div>
    <div className="list">{[...by].sort((a, b) => b[1] - a[1]).map(([k, n]) => <div className="bar" key={k}><span className="lbl">{k}</span><span className="track"><b style={{ width: `${pct(n, out.length)}%` }} /></span><span className="pct">{n}</span></div>)}</div>
  </>;
}
