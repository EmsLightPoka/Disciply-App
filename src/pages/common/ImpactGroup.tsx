import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { collection, query, where } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { useQuery } from "../../lib/hooks";
import { useSession } from "../../lib/session";
import { useScope } from "../../lib/scope";
import { dueDay, impactReportId, lastMeetings, markMeeting, meetingDay, reportState, validateMeeting } from "../../lib/impact";
import { IMPACT_LABEL, isCampusAdmin, type ImpactMember, type ImpactReport } from "../../lib/types";
import { addDays, cap, longDate, shortDate, today } from "../../lib/dates";
import { telHref, waHref } from "../../lib/souls";
import { contactsOfFi, nbPhone } from "../../components/ImpactCard";
import { Avatar, Loading, Sheet, Top, frError, useToast } from "../../components/ui";
import { IChat, IPhone } from "../../components/Icons";

/** L'écran du pilote : ses âmes, le pointage de la rencontre et le rapport à valider le lendemain. Le leader l'ouvre pour chaque FI. */
export default function ImpactGroup() {
  const { id } = useParams();
  const { profile, campusId, settings } = useSession();
  const { impact, impactLoading, workers } = useScope();
  const toast = useToast();
  const me = profile!;
  const admin = isCampusAdmin(me.role);
  const fiId = id ?? me.impactFamilyId ?? "";
  const fi = impact.find(f => f.id === fiId);
  const on = fiId && campusId;
  const members = useQuery<ImpactMember>(on ? query(collection(db, "impactMembers"), where("campusId", "==", campusId), where("impactFamilyId", "==", fiId)) : null, [fiId, campusId]);
  const reports = useQuery<ImpactReport>(on ? query(collection(db, "impactReports"), where("campusId", "==", campusId), where("impactFamilyId", "==", fiId)) : null, [fiId, campusId]);
  const [picked, setDate] = useState<string | null>(null);
  const [askFor, setAskFor] = useState<Pick<ImpactMember, "id" | "name"> | null>(null);
  const [other, setOther] = useState("");
  const [noMeeting, setNoMeeting] = useState(false);
  const [comment, setComment] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (impactLoading || members.loading || reports.loading) return <Loading />;
  if (!fi) return <div className="page"><Top title="Famille d'impact" back={!!id} /><div className="card empty">Aucune famille d'impact ne t'est confiée pour l'instant. Demande au leader du campus.</div></div>;

  const dates = lastMeetings(fi.kind, 6);
  const date = picked && dates.includes(picked) ? picked : dates[0];
  const report = reports.data.find(r => r.id === impactReportId(date, fi.id));
  const entries = report?.entries ?? {};
  const state = reportState(report, date);
  const list = [...members.data].sort((a, b) => a.name.localeCompare(b.name, "fr"));
  // Une âme arrivée après la rencontre n'a pas à y être notée.
  const expected = list.filter(m => m.since <= date || entries[m.id]);
  const left = Object.entries(entries).filter(([k]) => !list.some(m => m.id === k));
  const toMark = expected.filter(m => !entries[m.id]).length;
  const all = Object.values(entries);
  const present = all.filter(e => e.present).length, absent = all.length - present;
  const cancelled = report?.held === false;
  const fresh = list.filter(m => m.since > addDays(today(), -8)).length;

  const mark = (m: Pick<ImpactMember, "id" | "name">, p: boolean, reason?: string) => { markMeeting(me.id, fi, date, m, p, reason ?? null).catch(e => toast(frError(e))); };
  const closeAsk = () => { setAskFor(null); setOther(""); };
  async function validate(held: boolean, text: string) {
    setBusy(true);
    try { await validateMeeting(me, fi!, date, text.trim(), held); toast("Rapport validé"); setNoMeeting(false); setComment(null); setOther(""); }
    catch (e) { toast(frError(e)); } finally { setBusy(false); }
  }
  const pilots = workers.filter(w => w.impactFamilyId === fi.id && w.active);
  const invite = (c: { name: string; phone: string }) => `/equipe?inviter=1&role=pilot&fi=${fi.id}&nom=${encodeURIComponent(c.name)}&tel=${encodeURIComponent(c.phone)}`;

  return (
    <div className="page">
      <Top title={fi.name} back={!!id} sub={`${IMPACT_LABEL[fi.kind]} · ${list.length} âme${list.length > 1 ? "s" : ""}${fresh ? ` · ${fresh} nouvelle${fresh > 1 ? "s" : ""}` : ""}`} />

      <div className="filters">{dates.map(d => <button key={d} aria-pressed={d === date} onClick={() => { setDate(d); setComment(null); }}>{d === today() ? "Aujourd'hui" : cap(longDate(d))}</button>)}</div>
      {state === "done" ? <div className="success">Rapport du {longDate(date)} validé{report?.validatedByName ? ` par ${report.validatedByName}` : ""}.{cancelled ? ` La rencontre n'a pas eu lieu${report?.comment ? ` : ${report.comment}` : ""}.` : " Tu peux encore corriger une présence."}</div>
        : state === "late" ? <div className="error">Le rapport du {longDate(date)} devait être validé {dueDay(fi.kind)}. Complète-le dès que possible.</div>
        : state === "due" ? <div className="sync">C'est {dueDay(fi.kind)} : valide aujourd'hui le rapport du {longDate(date)}.</div>
        : <p className="small" style={{ margin: "0 2px 8px" }}>Note les présences pendant la rencontre, puis valide le rapport {dueDay(fi.kind)} au plus tard.</p>}

      {!cancelled && <>
        <div className="small">{present} présente{present > 1 ? "s" : ""} · {absent} absente{absent > 1 ? "s" : ""}{toMark ? ` · ${toMark} à noter` : ""}</div>
        <div className="progress"><b style={{ width: `${all.length + toMark ? (all.length / (all.length + toMark)) * 100 : 0}%` }} /></div>
        <div className="list" style={{ marginTop: 12 }}>{expected.map(m => {
          const e = entries[m.id];
          return <div className="row" key={m.id}>
            <Avatar name={m.name} />
            <span className="main-col"><div className="name">{m.name}</div>
              <div className="meta">{e && !e.present ? <span style={{ color: "var(--bad)" }}>Absente · {e.reason || "raison non indiquée"}</span> : m.neighborhood || "Quartier à compléter"}</div></span>
            <div className="seg">
              <button className="p" aria-pressed={e?.present === true} aria-label={`${m.name} présente`} onClick={() => mark(m, true)}>P</button>
              <button className="a" aria-pressed={e?.present === false} aria-label={`${m.name} absente`} onClick={() => setAskFor(m)}>A</button>
            </div>
          </div>;
        })}
          {left.map(([k, e]) => <div className="row" key={k}><Avatar name={e.name} /><span className="main-col"><div className="name">{e.name}</div><div className="meta">N'est plus dans cette famille d'impact</div></span><span className={"chip " + (e.present ? "ok" : "bad")}>{e.present ? "Présente" : "Absente"}</span></div>)}
          {expected.length + left.length === 0 && <div className="empty">Aucune âme à noter pour cette rencontre.</div>}</div>

        <div className="field" style={{ marginTop: 16 }}><label htmlFor="fi-c">Mot du pilote (facultatif)</label><textarea id="fi-c" value={comment ?? report?.comment ?? ""} onChange={e => setComment(e.target.value)} placeholder="Comment s'est passée la rencontre, ce dont tu as besoin" /></div>
        <button className="btn primary block" disabled={busy || toMark > 0} onClick={() => validate(true, comment ?? report?.comment ?? "")}>{toMark ? `Encore ${toMark} âme${toMark > 1 ? "s" : ""} à noter` : state === "done" ? "Mettre à jour le rapport" : "Valider le rapport"}</button>
        {all.length === 0 && state !== "done" && <div className="btnrow"><button className="btn ghost" onClick={() => setNoMeeting(true)}>La rencontre n'a pas eu lieu</button></div>}
      </>}
      {cancelled && <div className="btnrow"><button className="btn ghost" disabled={busy} onClick={() => validate(true, "")}>Finalement, elle a eu lieu</button></div>}

      <div className="eyebrow">Âmes de la famille d'impact</div>
      <div className="list">{list.map(m => (
        <div className="row" key={m.id}>
          <Avatar name={m.name} />
          <span className="main-col">
            <div className="name">{admin ? <Link to={`/ames/${m.id}`} style={{ color: "inherit", textDecoration: "none" }}>{m.name}</Link> : m.name}</div>
            <div className="meta">{m.since > addDays(today(), -8) && <span className="chip ok">Nouvelle</span>}<span>{[m.age != null ? `${m.age} ans` : "", m.neighborhood, m.phone ? nbPhone(m.phone) : ""].filter(Boolean).join(" · ") || "Contact à compléter"}</span></div>
            {m.noContact && <div className="meta" style={{ color: "var(--bad)" }}>Ne souhaite plus être contactée</div>}
          </span>
          {m.phone && <a className="iconbtn call" href={telHref(m.phone)} aria-label={`Appeler ${m.name}`}><IPhone /></a>}
          {m.phone && <a className="iconbtn" href={waHref(m.phone)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${m.name}`}><IChat /></a>}
        </div>))}
        {list.length === 0 && <div className="empty">Aucune âme rattachée. Elles apparaissent ici dès qu'on leur attribue cette famille d'impact.</div>}</div>

      <div className="eyebrow">Pilote, copilote et hôte</div>
      <div className="list">{contactsOfFi(fi).map(c => (
        <div className="row" key={c.key}><Avatar name={c.name || c.label} />
          <span className="main-col"><div className="name">{c.name || "—"}</div><div className="meta">{c.label}{c.phone ? ` · ${nbPhone(c.phone)}` : ""}</div></span>
          {c.phone && <a className="iconbtn call" href={telHref(c.phone)} aria-label={`Appeler ${c.to}`}><IPhone /></a>}
        </div>))}</div>
      {admin && <>
        <p className="small">{pilots.length ? `Accès à l'app pour le rapport : ${pilots.map(p => p.name).join(", ")}.` : "Personne n'a encore d'accès à l'app pour remplir ce rapport."} Si le pilote est déjà faiseur ou berger, ouvre son compte dans Ouvriers et choisis cette famille d'impact.</p>
        <div className="btnrow">{contactsOfFi(fi).filter(c => c.key !== "hote" && c.name && !pilots.some(p => p.name === c.name)).map(c => <Link key={c.key} className="btn ghost sm" to={invite(c)}>Donner un accès {c.at}</Link>)}</div>
      </>}

      <div className="eyebrow">Derniers rapports</div>
      <div className="list">{dates.map(d => { const r = reports.data.find(x => x.date === d); const st = reportState(r, d); const es = Object.values(r?.entries ?? {}); const p = es.filter(e => e.present).length; return (
        <button className="row" key={d} onClick={() => { setDate(d); setComment(null); scrollTo({ top: 0, behavior: "smooth" }); }}>
          <span className="main-col"><div className="name">{cap(longDate(d))}</div><div className="meta">{r?.held === false ? "Rencontre non tenue" : es.length ? `${p} P · ${es.length - p} A` : "Rien de noté"}{r?.comment && r.held !== false ? ` · « ${r.comment} »` : ""}</div></span>
          <span className={"chip " + (st === "done" ? "ok" : st === "late" ? "bad" : "warn")}>{st === "done" ? "Validé" : st === "late" ? "En retard" : "À valider"}</span>
        </button>); })}</div>
      <p className="small">Rencontre chaque {meetingDay(fi.kind)}, rapport validé chaque {dueDay(fi.kind)}. Les présences apparaissent aussitôt sur la fiche de chaque âme, chez son faiseur et son berger.</p>

      {askFor && <Sheet title={`Pourquoi ${askFor.name.split(" ")[0]} est absent(e) ?`} onClose={closeAsk}>
        <p className="small" style={{ marginTop: 0 }}>Rencontre du {shortDate(date)}. Le motif aide son faiseur à la relancer.</p>
        <div className="opts">{settings.absenceReasons.map(r => <button key={r} onClick={() => { mark(askFor, false, r); closeAsk(); }}>{r}</button>)}</div>
        <div className="field" style={{ marginTop: 14 }}><label htmlFor="fi-r">Ou écris la raison</label><input id="fi-r" value={other} onChange={e => setOther(e.target.value)} /></div>
        <button className="btn primary block" disabled={!other.trim()} onClick={() => { mark(askFor, false, other.trim()); closeAsk(); }}>Enregistrer cette raison</button>
      </Sheet>}
      {noMeeting && <Sheet title="La rencontre n'a pas eu lieu" onClose={() => { setNoMeeting(false); setOther(""); }}>
        <div className="field"><label htmlFor="fi-n">Pourquoi ?</label><input id="fi-n" value={other} onChange={e => setOther(e.target.value)} placeholder="Ex. Jour férié" /></div>
        <button className="btn primary block" disabled={busy || !other.trim()} onClick={() => validate(false, other)}>Valider le rapport</button>
      </Sheet>}
    </div>
  );
}
