import { isCampusAdmin } from "../../lib/types";
import { useState, type MouseEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useSession } from "../../lib/session";
import { useScope } from "../../lib/scope";
import type { Soul } from "../../lib/types";
import { deleteSoulLogged } from "../../lib/api";
import type { FollowStatus } from "../../lib/types";
import { FOLLOW_LABEL, FOLLOW_ORDER, STATUS_LABEL, followOf, sortSouls, type SoulSort, ageBand, formatPhone, stepCount } from "../../lib/souls";
import { Avatar, Dots, Loading, Sheet, Top, frError, usePager, useToast } from "../../components/ui";
import { IDownload, IPlus, ISearch } from "../../components/Icons";
import { downloadCsv, stamp } from "../../lib/export";
import { participation } from "../../lib/impact";
import ImportSouls from "./ImportSouls";

type F = "all" | "torecall" | "alert" | "nomaker" | "nc" | "na" | "bapteme" | "done" | "nofi" | "fiabs";

/** Candidate au baptême : étape « Baptême » pas encore validée mais l'étape juste avant l'est (ou c'est la première). */
function toBaptize(s: Soul, steps: { id: string }[]): boolean {
  const i = steps.findIndex(st => st.id === "bapteme" || st.id.includes("bapt"));
  if (i < 0 || s.steps?.[steps[i].id]) return false;
  return i === 0 || !!s.steps?.[steps[i - 1].id];
}

/** À rappeler cette semaine : pas de refus de contact, et soit en absence, soit sans contact depuis 7 jours. */
function toRecall(lastContact: { at: string } | null | undefined, inAlert: boolean): boolean {
  if (inAlert) return true;
  if (!lastContact) return true;
  return Date.now() - new Date(lastContact.at).getTime() > 7 * 864e5;
}

export default function SoulsList() {
  const { profile, settings, families, familyName } = useSession();
  const { active, streak, workerName, workers, impact, loading } = useScope();
  const [q, setQ] = useState("");
  const [f, setF] = useState<F>("all");
  const [params] = useSearchParams();
  const [fam, setFam] = useState(params.get("famille") ?? "");
  const [maker, setMaker] = useState(params.get("faiseur") ?? "");
  const [follow, setFollow] = useState<FollowStatus | "">("");
  const [sort, setSort] = useState<SoulSort>("name");
  // Suppression groupée (leader du campus et au-dessus) : null tant qu'on ne sélectionne pas.
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const role = profile!.role;

  let list = active.filter(s => (s.name + " " + s.phone + " " + s.neighborhood).toLowerCase().includes(q.toLowerCase()));
  if (f === "torecall") list = list.filter(s => !s.noContact && toRecall(s.lastContact, streak(s.id) >= settings.absenceThreshold));
  if (f === "alert") list = list.filter(s => streak(s.id) >= settings.absenceThreshold);
  if (f === "nomaker") list = list.filter(s => !s.makerId);
  if (f === "nc") list = list.filter(s => s.status === "NC");
  if (f === "na") list = list.filter(s => s.status === "NA");
  if (f === "bapteme") list = list.filter(s => toBaptize(s, settings.steps));
  if (f === "done") list = list.filter(s => stepCount(s, settings) === settings.steps.length);
  if (f === "nofi") list = list.filter(s => !s.impactFamilyId);
  if (f === "fiabs") list = list.filter(s => participation(s)[0]?.[1].p === false);
  if (fam) list = list.filter(s => s.familyId === fam);
  if (maker) list = list.filter(s => s.makerId === maker);
  if (follow) list = list.filter(s => followOf(s) === follow);
  list = sortSouls(list, sort, settings, streak);
  const { shown, pager } = usePager(list, [q, f, fam, maker, follow, sort].join("|"));
  if (loading) return <Loading />;
  const canDelete = isCampusAdmin(role);
  // On ne supprime que ce qui est encore visible dans la liste filtrée.
  const chosen = picked ? list.filter(s => picked.has(s.id)) : [];
  const toggle = (id: string) => setPicked(p => { const n = new Set(p); if (!n.delete(id)) n.add(id); return n; });
  const allShown = shown.length > 0 && shown.every(s => picked?.has(s.id));
  async function removeChosen() {
    setBusy(true);
    let done = 0;
    try {
      for (const s of chosen) { await deleteSoulLogged(profile!, s); done++; }
      toast(`${done} fiche${done > 1 ? "s" : ""} supprimée${done > 1 ? "s" : ""}`);
      setPicked(null); setConfirm(null);
    } catch (e) { toast(`${done} supprimée${done > 1 ? "s" : ""}, puis erreur : ${frError(e)}`); }
    finally { setBusy(false); }
  }

  const FL: [F, string][] = [["all", "Toutes"], ["torecall", "À rappeler"], ["alert", "En alerte"], ...(role !== "maker" ? [["nomaker", "Sans faiseur"]] as [F, string][] : []), ["nofi", "Sans famille d'impact"], ["fiabs", "Absentes en famille d'impact"], ["nc", "Nouveaux convertis"], ["na", "Nouveaux arrivants"], ["bapteme", "À baptiser"], ["done", "Toutes les étapes"]];
  const makers = workers.filter(w => w.role === "maker" && (!fam || w.familyId === fam));

  /** Présences sur les 4 dernières rencontres notées. */
  const fiRate = (s: Parameters<typeof participation>[0]) => { const l = participation(s).slice(0, 4); return l.length ? `${l.filter(([, e]) => e.p).length} sur ${l.length}` : ""; };
  const exportCsv = () => {
    const impName = (id?: string | null) => impact.find(f => f.id === id)?.name ?? "";
    const header = ["Nom", "Téléphone", "Sexe", "Âge", "Tranche d'âge", "Quartier", "Statut", "Suivi", "Famille", "Faiseur", "Étapes validées", "Étapes (détail)", "Famille d'impact", "Présences aux rencontres", "Date d'arrivée", "Dernière invitation", "Ne plus contacter"];
    const rows = list.map(s => [
      s.name, formatPhone(s.phone), s.gender === "F" ? "Femme" : "Homme", s.age ?? "", ageBand(s.age) ?? "", s.neighborhood,
      STATUS_LABEL[s.status], FOLLOW_LABEL[followOf(s)], familyName(s.familyId), workerName(s.makerId),
      `${stepCount(s, settings)}/${settings.steps.length}`,
      settings.steps.filter(st => s.steps?.[st.id]).map(st => st.label).join(", "),
      impName(s.impactFamilyId), fiRate(s), s.arrivalDate, s.lastInvite ?? "", s.noContact ? "oui" : "non"
    ]);
    downloadCsv(`disciply-ames-${stamp()}`, [header, ...rows]);
  };

  return (
    <div className="page">
      <Top title={role === "maker" ? "Mes âmes" : role === "shepherd" ? "Âmes de la famille" : "Toutes les âmes"} sub={`${active.length} en suivi`} />
      <label className="search"><ISearch /><input placeholder="Chercher un nom, un téléphone, un quartier" value={q} onChange={e => setQ(e.target.value)} aria-label="Chercher" /></label>
      <div className="filters">{FL.map(([k, l]) => <button key={k} aria-pressed={f === k} onClick={() => setF(k)}>{l}</button>)}</div>
      {f === "bapteme" && (() => {
        const today = new Date().toISOString().slice(0, 10);
        const next = (settings.baptismDates ?? []).filter(d => d >= today).sort();
        return <p className="small" style={{ margin: "2px 2px 6px" }}>{next.length
          ? `Prochaine${next.length > 1 ? "s" : ""} session${next.length > 1 ? "s" : ""} de baptême : ${next.slice(0, 3).map(d => new Date(d + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "long" })).join(", ")}.`
          : "Aucune date de session de baptême enregistrée. Ajoute-les dans Réglages du campus."}</p>;
      })()}
        <div className="grid2" style={{ marginBottom: 6 }}>
          {isCampusAdmin(role) && <div className="field" style={{ margin: 0 }}><select aria-label="Famille" value={fam} onChange={e => { setFam(e.target.value); setMaker(""); }}><option value="">Toutes les familles</option>{families.map(x => <option key={x.id} value={x.id}>{x.name}</option>)}</select></div>}
          {role !== "maker" && <div className="field" style={{ margin: 0 }}><select aria-label="Faiseur" value={maker} onChange={e => setMaker(e.target.value)}><option value="">Tous les faiseurs</option>{makers.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></div>}
          <div className="field" style={{ margin: 0 }}><select aria-label="Où en est le suivi" value={follow} onChange={e => setFollow(e.target.value as FollowStatus | "")}><option value="">Tous les suivis</option>{FOLLOW_ORDER.map(k => <option key={k} value={k}>{FOLLOW_LABEL[k]}</option>)}</select></div>
          <div className="field" style={{ margin: 0 }}><select aria-label="Trier" value={sort} onChange={e => setSort(e.target.value as SoulSort)}><option value="name">Trier : A à Z</option><option value="recent">Trier : dernières arrivées</option><option value="priority">Trier : à contacter d'abord</option><option value="steps">Trier : plus d'étapes validées</option></select></div>
        </div>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, margin: "6px 2px" }}>
        <p className="small" style={{ margin: 0 }}>{list.length} âme{list.length > 1 ? "s" : ""}</p>
        <div className="btnrow" style={{ margin: 0, flex: "0 1 auto" }}>
          {canDelete && list.length > 0 && !picked && <button className="btn ghost sm" style={{ flex: "none" }} onClick={() => setPicked(new Set())}>Sélectionner</button>}
          {canDelete && <ImportSouls />}
          {list.length > 0 && <button className="btn ghost sm" style={{ flex: "none" }} onClick={exportCsv}><IDownload />Exporter (Excel)</button>}
        </div>
      </div>
      {picked && <div className="card" style={{ marginBottom: 10 }}>
        <b>{chosen.length} sélectionnée{chosen.length > 1 ? "s" : ""}</b>
        <div className="btnrow" style={{ marginTop: 8 }}>
          <button className="btn ghost sm" onClick={() => setPicked(p => { const n = new Set(p); shown.forEach(s => (allShown ? n.delete(s.id) : n.add(s.id))); return n; })}>{allShown ? "Désélectionner la page" : "Toute la page"}</button>
          <button className="btn ghost sm" onClick={() => setPicked(null)}>Annuler</button>
          <button className="btn danger sm" disabled={!chosen.length} onClick={() => setConfirm("")}>Supprimer</button>
        </div></div>}
      {list.length ? (
        <div className="list">{shown.map(s => {
          const k = streak(s.id);
          return (
            <Link key={s.id} className="row" to={`/ames/${s.id}`} {...(picked ? { role: "checkbox", "aria-checked": picked.has(s.id), onClick: (e: MouseEvent) => { e.preventDefault(); toggle(s.id); }, style: picked.has(s.id) ? { borderColor: "var(--accent)" } : undefined } : {})}>
              {picked ? <input type="checkbox" tabIndex={-1} readOnly checked={picked.has(s.id)} style={{ width: 20, height: 20, flex: "none", pointerEvents: "none", accentColor: "var(--accent)" }} /> : <Avatar name={s.name} />}
              <span className="main-col">
                <div className="name">{s.name}</div>
                <div className="meta">
                  <span className={"chip " + s.status.toLowerCase()} title={STATUS_LABEL[s.status]}>{STATUS_LABEL[s.status]}</span>
                  <span className={"chip" + (followOf(s) === "todo" ? " warn" : followOf(s) === "integrated" ? " ok" : "")}>{FOLLOW_LABEL[followOf(s)]}</span>
                  {k >= settings.absenceThreshold && <span className="chip warn">{k} absences</span>}
                  {fiRate(s) && <span className={"chip " + (participation(s)[0][1].p ? "ok" : "warn")} title="Présence aux dernières rencontres de famille d'impact">FI {fiRate(s)}</span>}
                  {role !== "maker" && <span>{workerName(s.makerId)}</span>}
                  {isCampusAdmin(role) && <span>· {familyName(s.familyId)}</span>}
                </div>
              </span>
              <Dots n={stepCount(s, settings)} total={settings.steps.length} />
            </Link>);
        })}</div>
      ) : <div className="card empty">Aucune âme ne correspond.</div>}
      {pager}
      {confirm !== null && <Sheet title={`Supprimer ${chosen.length} fiche${chosen.length > 1 ? "s" : ""} ?`} onClose={() => !busy && setConfirm(null)}>
        <p>{chosen.slice(0, 5).map(s => s.name).join(", ")}{chosen.length > 5 ? ` et ${chosen.length - 5} autre${chosen.length > 6 ? "s" : ""}` : ""}. Ces fiches et leur historique seront perdus pour toujours. Le journal du campus garde la trace de qui a supprimé, et quand. En cas de doute, préfère l'archivage.</p>
        <div className="field"><label htmlFor="bulk-cf">Tape SUPPRIMER pour confirmer</label><input id="bulk-cf" value={confirm} onChange={e => setConfirm(e.target.value)} /></div>
        <div className="btnrow"><button className="btn ghost" disabled={busy} onClick={() => setConfirm(null)}>Annuler</button><button className="btn danger" disabled={busy || confirm !== "SUPPRIMER" || !chosen.length} onClick={removeChosen}>{busy ? "Suppression…" : "Supprimer"}</button></div>
      </Sheet>}
      <Link to="/ames/nouvelle" className="fab" aria-label="Enregistrer une nouvelle âme"><IPlus /></Link>
    </div>
  );
}
