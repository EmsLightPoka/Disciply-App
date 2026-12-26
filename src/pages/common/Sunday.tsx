import { useEffect, useState } from "react";
import { useSession } from "../../lib/session";
import { useScope } from "../../lib/scope";
import { useOnline } from "../../lib/hooks";
import { clearAttendance, markAttendance } from "../../lib/api";
import { cap, currentSunday, lastSundays, longDate, today } from "../../lib/dates";
import { STATUS_LABEL, telHref, waHref } from "../../lib/souls";
import { isCampusAdmin, type Attendance, type Soul } from "../../lib/types";
import { Avatar, Loading, Sheet, Top, frError, usePager, useToast } from "../../components/ui";
import { ICloud } from "../../components/Icons";

type Show = "all" | "todo" | "present" | "absent" | "waiting" | "alert";

/** Pointage du dimanche : un seul pointage par âme et par dimanche. */
export default function Sunday() {
  const { profile, settings, families, familyName } = useSession();
  const { active, attendance, pending: waiting, workerName, workers, streak, loading } = useScope();
  const online = useOnline();
  const toast = useToast();
  const [date, setDate] = useState(currentSunday());
  const [askFor, setAskFor] = useState<Soul | null>(null);
  const [q, setQ] = useState("");
  const [pending, setPending] = useState(0);
  const [show, setShow] = useState<Show>("all");
  const [fam, setFam] = useState("");
  const [maker, setMaker] = useState("");
  useEffect(() => { if (online) setPending(0); }, [online]);

  const me = profile!;
  const at = (s: Soul) => attendance.get(s.id)?.get(date);
  const isE = (s: Soul) => !!waiting.get(s.id)?.has(date);
  // La famille et le faiseur choisis définissent le groupe ; les chiffres, les filtres et « Marquer les autres » portent dessus.
  const group = active.filter(s => (!fam || s.familyId === fam) && (!maker || s.makerId === maker));
  const is: Record<Show, (s: Soul) => boolean> = {
    all: () => true, todo: s => !at(s) && !isE(s), present: s => at(s)?.present === true, absent: s => at(s)?.present === false,
    waiting: isE, alert: s => streak(s.id) >= settings.absenceThreshold
  };
  const count = (k: Show) => group.filter(is[k]).length;
  const list = group.filter(is[show]).filter(s => `${s.name} ${s.phone} ${s.neighborhood} ${workerName(s.makerId)}`.toLowerCase().includes(q.trim().toLowerCase()));
  const { shown, pager } = usePager(list, [date, show, fam, maker, q].join("|"));
  if (loading) return <Loading />;
  const done = group.length - count("todo");
  const nbE = count("waiting"), nbP = count("present"), nbA = count("absent");
  const makers = workers.filter(w => (w.role === "maker" || w.role === "assistant") && w.active && (!fam || w.familyId === fam));
  const filtered = show !== "all" || !!q.trim();

  function mark(s: Soul, present: boolean, reason?: string, pend = false) {
    if (!online) setPending(p => p + 1);
    return markAttendance(me.id, s, date, present, reason, pend).catch(e => toast(frError(e)));
  }
  /** Remet le pointage comme il était avant, ou l'efface s'il n'y en avait pas. */
  function restore(s: Soul, old: Attendance | undefined, wasE: boolean) {
    if (wasE) mark(s, false, undefined, true);
    else if (old) mark(s, old.present, old.reason ?? undefined);
    else clearAttendance(s.id, date).catch(e => toast(frError(e)));
  }
  /** Pointage à la main : avec « Annuler » dans le message. */
  function point(s: Soul, present: boolean, reason?: string, pend = false) {
    const old = at(s), wasE = isE(s);
    mark(s, present, reason, pend);
    toast(`${s.name.split(" ")[0]} : ${pend ? "en attente" : present ? "présent(e)" : "absent(e)"}`, { label: "Annuler", fn: () => restore(s, old, wasE) });
  }
  function allPresent() {
    const rest = list.filter(is.todo);
    rest.forEach(s => mark(s, true));
    toast(rest.length ? `${rest.length} âme${rest.length > 1 ? "s" : ""} marquée${rest.length > 1 ? "s" : ""} présente${rest.length > 1 ? "s" : ""}` : "Tout le monde est déjà pointé",
      rest.length ? { label: "Annuler", fn: () => rest.forEach(s => restore(s, undefined, false)) } : undefined);
  }
  const sundays = lastSundays(6).reverse();

  return (
    <div className="page">
      <Top title="Pointage" sub={cap(longDate(date))} />
      <div className="filters">{sundays.map(v => {
        return <button key={v} aria-pressed={v === date} onClick={() => setDate(v)}>{v === today() ? "Aujourd'hui" : v === currentSunday() ? "Ce dimanche" : longDate(v).replace(/^dimanche /, "Dim. ")}</button>;
      })}</div>
      {(!online || pending > 0) && <div className="sync"><ICloud />Pas de réseau. Les pointages sont gardés sur le téléphone et partiront dès que la connexion revient.</div>}
      <div className="small">{done} sur {group.length} pointées{nbP + nbA ? ` · ${nbP} présente${nbP > 1 ? "s" : ""}, ${nbA} absente${nbA > 1 ? "s" : ""} (${Math.round((nbP / (nbP + nbA)) * 100)} % de présence)` : ""}{nbE ? ` · ${nbE} en attente (E), à confirmer au complément du jeudi` : ""}</div>
      <div className="progress"><b style={{ width: `${group.length ? (done / group.length) * 100 : 0}%` }} /></div>
      {active.length > 8 && <div className="field" style={{ margin: "10px 0 0" }}><input placeholder="Chercher un nom, un téléphone, un quartier" value={q} onChange={e => setQ(e.target.value)} aria-label="Chercher" /></div>}
      {active.length > 0 && <div className="filters" style={{ marginTop: 8 }}>{([["all", "Toutes"], ["todo", "À pointer"], ["present", "Présentes"], ["absent", "Absentes"], ["waiting", "En attente"], ["alert", "En alerte"]] as [Show, string][]).map(([k, l]) =>
        <button key={k} aria-pressed={show === k} onClick={() => setShow(k)}>{l} ({count(k)})</button>)}</div>}
      {me.role !== "maker" && <div className="grid2">
        {isCampusAdmin(me.role) && <div className="field" style={{ margin: 0 }}><select aria-label="Famille" value={fam} onChange={e => { setFam(e.target.value); setMaker(""); }}><option value="">Toutes les familles</option>{families.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>}
        <div className="field" style={{ margin: 0 }}><select aria-label="Faiseur" value={maker} onChange={e => setMaker(e.target.value)}><option value="">Tous les faiseurs</option>{makers.map(w => <option key={w.id} value={w.id}>{w.name}{isCampusAdmin(me.role) && !fam ? ` · ${familyName(w.familyId)}` : ""}</option>)}</select></div>
      </div>}

      {active.length === 0 ? <div className="card empty" style={{ marginTop: 12 }}>Aucune âme à pointer.</div> : (
        <div className="list" style={{ marginTop: 12 }}>{shown.map(s => {
          const a = attendance.get(s.id)?.get(date);
          return (
            <div className="row" key={s.id}>
              <Avatar name={s.name} />
              <span className="main-col">
                <div className="name">{s.name}</div>
                <div className="meta">{isE(s) ? <span style={{ color: "var(--warn)" }}>En attente · pas encore de retour</span> : a && !a.present ? <span style={{ color: "var(--bad)" }}>Absent · {a.reason ?? "motif non indiqué"}</span> : me.role === "maker" ? STATUS_LABEL[s.status] : workerName(s.makerId)}{streak(s.id) >= settings.absenceThreshold && <span className="chip warn">{streak(s.id)} absences</span>}</div>
                {s.phone && !s.noContact && <div className="meta reach"><a href={telHref(s.phone)} aria-label={`Appeler ${s.name}`}>Appeler</a><a href={waHref(s.phone)} target="_blank" rel="noreferrer" aria-label={`Écrire à ${s.name} sur WhatsApp`}>WhatsApp</a></div>}
              </span>
              <div className="seg">
                <button className="p" aria-pressed={a?.present === true} aria-label={`${s.name} présent`} onClick={() => point(s, true)}>P</button>
                <button className="a" aria-pressed={a?.present === false} aria-label={`${s.name} absent`} onClick={() => setAskFor(s)}>A</button>
                <button className="e" aria-pressed={isE(s)} aria-label={`${s.name} en attente, pas encore de retour`} title="En attente : pas encore de retour" onClick={() => point(s, false, undefined, true)}>E</button>
              </div>
            </div>);
        })}{list.length === 0 && <div className="empty">Aucune âme ne correspond.</div>}</div>)}
      {pager}
      {list.some(is.todo) && <div className="btnrow"><button className="btn ghost" onClick={allPresent}>{filtered || fam || maker ? `Marquer présentes les ${list.filter(is.todo).length} restantes de cette liste` : "Marquer les autres présents"}</button></div>}
      <p className="small" style={{ textAlign: "center" }}>P : présent · A : absent · E : en attente (pas encore de retour). Chaque pointage est enregistré tout de suite. Les « E » se confirment au plus tard le jeudi (complément du rapport) : les rapports se mettent à jour tout seuls.</p>

      {askFor && (
        <Sheet title={`Pourquoi ${askFor.name.split(" ")[0]} est absent(e) ?`} onClose={() => setAskFor(null)}>
          <p className="small" style={{ marginTop: 0 }}>Le motif aide à relancer la personne.</p>
          <div className="opts">{settings.absenceReasons.map(r => <button key={r} onClick={() => { point(askFor, false, r); setAskFor(null); }}>{r}</button>)}</div>
        </Sheet>)}
    </div>
  );
}
