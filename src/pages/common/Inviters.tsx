import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useSession } from "../../lib/session";
import { useScope } from "../../lib/scope";
import { addDays, shortDate, today } from "../../lib/dates";
import { rankInviters, type InviterKind } from "../../lib/inviters";
import { STATUS_LABEL } from "../../lib/souls";
import { isCampusAdmin } from "../../lib/types";
import { Avatar, Loading, Top, usePager } from "../../components/ui";
import { IGlobe, ISpark, IUsers, IWorker } from "../../components/Icons";

const KIND: Record<InviterKind, string> = { worker: "Ouvrier", soul: "Âme suivie", external: "Contact externe" };
const PERIODS: [string, string, number][] = [["30", "30 jours", 30], ["90", "3 mois", 90], ["365", "1 an", 365], ["all", "Depuis le début", 0]];

/** D'où viennent les âmes : qui les a invitées, et combien. */
export default function Inviters() {
  const { profile, familyName } = useSession();
  const { souls, workers, loading } = useScope();
  const [period, setPeriod] = useState("90");
  const [kind, setKind] = useState<InviterKind | "all">("all");
  const [open, setOpen] = useState<string | null>(null);
  const days = PERIODS.find(p => p[0] === period)![2];
  const list = useMemo(() => souls.filter(s => !days || s.arrivalDate >= addDays(today(), -days)), [souls, days]);
  const ranked = useMemo(() => rankInviters(list, workers, souls), [list, workers, souls]);
  const visible = ranked.filter(r => kind === "all" || r.kind === kind);
  const { shown, pager } = usePager(visible, `${period}|${kind}`);
  if (loading) return <Loading />;
  const sum = (k: InviterKind) => ranked.filter(r => r.kind === k).reduce((n, r) => n + r.invited.length, 0);
  const unknown = list.length - ranked.reduce((n, r) => n + r.invited.length, 0);
  const admin = isCampusAdmin(profile!.role);

  return (
    <div className="page">
      <Top title="Qui invite ?" sub="Les personnes qui amènent des âmes à l'église" />
      <div className="filters">{PERIODS.map(([k, l]) => <button key={k} aria-pressed={period === k} onClick={() => setPeriod(k)}>{l}</button>)}</div>
      <div className="grid2 grid4">
        <div className="stat"><div className="ic"><ISpark /></div><div className="v">{list.length}</div><div className="l">âmes reçues</div></div>
        <div className="stat"><div className="ic"><IWorker /></div><div className="v">{sum("worker")}</div><div className="l">invitées par des ouvriers</div></div>
        <div className="stat"><div className="ic"><IUsers /></div><div className="v">{sum("soul")}</div><div className="l">invitées par des âmes suivies</div></div>
        <div className="stat"><div className="ic"><IGlobe /></div><div className="v">{sum("external")}</div><div className="l">par des contacts externes</div></div>
      </div>
      <div className="eyebrow">Classement</div>
      <div className="filters">{([["all", "Tous"], ["worker", "Ouvriers"], ["soul", "Âmes suivies"], ["external", "Contacts externes"]] as const).map(([k, l]) => <button key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>{l}</button>)}</div>
      <div className="list">{shown.map(r => (
        <div key={r.key} style={{ display: "contents" }}>
          <button className="row" aria-expanded={open === r.key} onClick={() => setOpen(open === r.key ? null : r.key)}>
            <Avatar name={r.name} photo={workers.find(w => w.id === r.id)?.photo} />
            <span className="main-col"><div className="name">{r.name}</div><div className="meta">{KIND[r.kind]}</div></span>
            <span style={{ textAlign: "right", flex: "none" }}><b>{r.invited.length}</b><div className="small" style={{ margin: 0 }}>invitée{r.invited.length > 1 ? "s" : ""}</div></span>
          </button>
          {open === r.key && <div className="sublist">{r.invited.map(s => (
            <Link className="row" key={s.id} to={`/ames/${s.id}`}><span className="main-col"><div className="name">{s.name}</div>
              <div className="meta">{STATUS_LABEL[s.status]} · {shortDate(s.arrivalDate)}{admin ? ` · ${familyName(s.familyId)}` : ""}</div></span></Link>))}</div>}
        </div>))}
        {visible.length === 0 && <div className="empty">Aucun inviteur noté sur cette période.</div>}</div>
      {pager}
      {unknown > 0 && <p className="small">{unknown} âme{unknown > 1 ? "s" : ""} sans inviteur noté. Renseigne « Invitée par » à l'enregistrement ou depuis la fiche.</p>}
    </div>
  );
}
