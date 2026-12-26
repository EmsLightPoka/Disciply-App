import { useEffect, useState } from "react";
import { doc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useDocument } from "../lib/hooks";
import { useSession } from "../lib/session";
import { useScope } from "../lib/scope";
import { markImpactContactSent, markImpactNotified } from "../lib/api";
import { fill, waLink } from "../lib/invite";
import { assignImpact, meetingDay, memberCard, participation, sameCard, suggestImpact, syncMembers } from "../lib/impact";
import { DEFAULT_SETTINGS, IMPACT_LABEL, type ImpactFamily, type ImpactMember, type Soul } from "../lib/types";
import { formatPhone, telHref, waHref } from "../lib/souls";
import { shortDate } from "../lib/dates";
import { Sheet, frError, useToast } from "./ui";
import { IChat, IPhone } from "./Icons";

/** Numéro qui ne se coupe pas en fin de ligne. */
export const nbPhone = (p: string) => formatPhone(p).replace(/ /g, "\u00a0");

/** Les personnes à joindre dans une famille d'impact, avec un numéro ou non. */
export const contactsOfFi = (f: ImpactFamily) => [
  { key: "pilote", label: "Pilote", to: "le pilote", at: "au pilote", name: f.pilotName, phone: f.pilotPhone },
  { key: "copilote", label: "Copilote", to: "le copilote", at: "au copilote", name: f.copilotName ?? "", phone: f.copilotPhone ?? "" },
  { key: "hote", label: "Hôte", to: "l'hôte", at: "à l'hôte", name: f.hostName, phone: f.hostPhone }
].filter(c => c.name || c.phone);

/** Garde la carte vue par le pilote identique à la fiche (téléphone corrigé, sortie du suivi, ne plus contacter…). */
export function useMemberSync(s: Soul | null) {
  const saved = useDocument<ImpactMember>(s ? doc(db, "impactMembers", s.id) : null, [s?.id]);
  const card = s ? memberCard(s) : null;
  const key = JSON.stringify(card);
  useEffect(() => {
    if (!s || saved.loading || saved.error || sameCard(card, saved.data)) return;
    // Un court délai : l'attribution écrit la fiche et la carte ensemble, inutile de la doubler.
    const t = setTimeout(() => { syncMembers([{ id: s.id, card }]).catch(() => {}); }, 800);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.id, key, saved.data, saved.loading, saved.error]);
}

/** Famille d'impact de l'âme : contacts du pilote, du copilote et de l'hôte, partage par WhatsApp, présence aux rencontres. */
export default function ImpactCard({ s }: { s: Soul }) {
  const { profile, settings } = useSession();
  const { impact } = useScope();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const uid = profile!.id;
  const first = s.name.split(" ")[0];
  const fi = impact.find(f => f.id === s.impactFamilyId);
  const sugg = suggestImpact(s, impact);
  const best = sugg[0]?.near ? sugg[0].f : null;
  const choose = (f: ImpactFamily | null) => assignImpact(uid, s, f).then(() => { toast(f ? "Famille d'impact attribuée" : "Famille d'impact retirée"); setOpen(false); }).catch(e => toast(frError(e)));
  const log = participation(s);
  if (!impact.length && !fi && !log.length) return null;

  const pilotMsg = (who: string) => fill(settings.impactMessage ?? DEFAULT_SETTINGS.impactMessage!, {
    pilote: who.split(" ")[0] || "", ame: s.name, telephone: s.phone || "non renseigné", quartier: s.neighborhood || "non renseigné",
    age: s.age != null ? `${s.age} ans` : "âge non renseigné", jour: fi ? meetingDay(fi.kind) : "", fi: fi?.name ?? "" });
  const all = fi ? contactsOfFi(fi) : [];
  const leads = all.filter(c => c.key !== "hote" && c.phone);
  const soulMsg = () => fill(settings.impactSoulMessage ?? DEFAULT_SETTINGS.impactSoulMessage!, {
    prenom: first, fi: fi!.name, jour: meetingDay(fi!.kind), adresse: fi!.address ? ` (${fi!.address})` : "", eglise: settings.churchName,
    contacts: leads.map(c => `${c.label} : ${c.name ? c.name + ", " : ""}tél. ${formatPhone(c.phone)}`).join(" · ") });

  return <>
    <div className="eyebrow">Famille d'impact</div>
    {fi ? <div className="card">
      <div className="serve"><b>{fi.name}</b><span className="chip">{IMPACT_LABEL[fi.kind]}</span></div>
      <p className="small" style={{ margin: "6px 0" }}>{fi.quartiers.join(", ")}{fi.address ? ` · ${fi.address}` : ""}</p>
      {all.map(c => (
        <div className="row" key={c.key} style={{ padding: "8px 0", border: 0, background: "none", boxShadow: "none" }}>
          <span className="main-col"><div className="name">{c.name || "—"}</div><div className="meta">{c.label}{c.phone ? ` · ${nbPhone(c.phone)}` : ""}</div></span>
          {c.phone && <a className="iconbtn call" href={telHref(c.phone)} aria-label={`Appeler ${c.to}`}><IPhone /></a>}
          {c.phone && <a className="iconbtn" href={waHref(c.phone)} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${c.to}`}><IChat /></a>}
        </div>))}
      {!s.noContact && <>
        {all.some(c => c.phone) && <>
          <p className="small" style={{ margin: "10px 0 0" }}>{s.impactNotifiedAt ? `Contact de ${first} envoyé le ${shortDate(s.impactNotifiedAt)}.` : `Envoie le contact de ${first} par WhatsApp pour qu'on l'appelle avant ${meetingDay(fi.kind)}.`}</p>
          <div className="btnrow" style={{ marginTop: 8 }}>{all.filter(c => c.phone).map(c => (
            <a key={c.key} className={"btn sm " + (c.key === "hote" ? "ghost" : "primary")} href={waLink(c.phone, pilotMsg(c.name))} target="_blank" rel="noreferrer" aria-label={`Envoyer le contact de ${first} ${c.at}`}
              onClick={() => markImpactNotified(uid, s.id, c.at, fi.name).catch(() => {})}><IChat />{c.label}</a>))}</div>
        </>}
        {leads.length > 0 && s.phone && <>
          <p className="small" style={{ margin: "12px 0 0" }}>{s.impactContactSentAt ? `${first} a reçu le numéro du pilote le ${shortDate(s.impactContactSentAt)}.` : `Envoie aussi le numéro du pilote à ${first}, pour qu'il ou elle puisse appeler.`}</p>
          <div className="btnrow" style={{ marginTop: 8 }}><a className="btn ghost sm" href={waLink(s.phone, soulMsg())} target="_blank" rel="noreferrer"
            onClick={() => markImpactContactSent(uid, s.id, fi.name).catch(() => {})}><IChat />Envoyer le numéro du pilote à {first}</a></div>
        </>}
      </>}
      <Participation s={s} />
      <div className="btnrow"><button className="btn ghost sm" onClick={() => setOpen(true)}>Changer</button></div>
    </div> : <div className="card">
      <p style={{ margin: "0 0 10px" }}>{best ? <>La plus proche de {s.neighborhood} : <b>{best.name}</b> ({IMPACT_LABEL[best.kind]}).</> : s.neighborhood ? `Aucune famille d'impact ne couvre encore le quartier ${s.neighborhood}.` : "Indique le quartier de l'âme pour trouver la famille d'impact la plus proche."}</p>
      <div className="btnrow" style={{ marginTop: 0 }}>{best && <button className="btn primary sm" onClick={() => choose(best)}>Attribuer {best.name}</button>}<button className="btn ghost sm" onClick={() => setOpen(true)}>Choisir</button></div>
      {log.length > 0 && <Participation s={s} />}
    </div>}
    {open && <Sheet title="Choisir une famille d'impact" onClose={() => setOpen(false)}>
      <p className="small" style={{ marginTop: 0 }}>{s.age != null ? `${s.age} ans${s.age < 25 ? " : les familles d'impact jeunes (mardi) sont proposées en premier." : "."}` : "Âge non renseigné : indique-le dans Informations, Modifier."}</p>
      <div className="list">{sugg.map(({ f, near }) => (
        <button key={f.id} className="row" onClick={() => (f.id === s.impactFamilyId ? setOpen(false) : choose(f))} aria-pressed={f.id === s.impactFamilyId}>
          <span className="main-col"><div className="name">{f.name}{f.id === s.impactFamilyId ? " · actuelle" : ""}</div><div className="meta">{IMPACT_LABEL[f.kind]} · {f.quartiers.join(", ")}</div></span>
          {near >= 2 && <span className="chip ok">Proche</span>}
        </button>))}</div>
      {s.impactFamilyId && <div className="btnrow"><button className="btn ghost" onClick={() => choose(null)}>Retirer la famille d'impact</button></div>}
    </Sheet>}
  </>;
}

/** Les 8 dernières rencontres notées par le pilote, et les raisons des absences. */
function Participation({ s }: { s: Soul }) {
  const log = participation(s).slice(0, 8);
  const here = log.filter(([, e]) => e.p).length;
  const missed = log.filter(([, e]) => !e.p).slice(0, 3);
  return <div style={{ marginTop: 14 }}>
    <div className="name" style={{ fontWeight: 600, marginBottom: 8 }}>Présence aux rencontres{log.length ? ` · ${here} sur ${log.length}` : ""}</div>
    {log.length === 0 ? <p className="small" style={{ margin: 0 }}>Aucune rencontre notée pour l'instant. Le pilote note chaque présence dans son rapport.</p> : <>
      <div className="pills">{[...log].reverse().map(([d, e]) => <span key={d} style={{ display: "grid", justifyItems: "center", gap: 3 }}>
        <span className={"pill " + (e.p ? "p" : "a")} title={`${shortDate(d)} : ${e.p ? "présente" : `absente (${e.r || "raison non indiquée"})`}`}>{e.p ? "P" : "A"}</span>
        <span className="small" style={{ fontSize: 11 }}>{shortDate(d)}</span></span>)}</div>
      {missed.map(([d, e]) => <div className="small" key={d} style={{ marginTop: 6 }}>Absente le {shortDate(d)} : {e.r || "raison non indiquée"}</div>)}
    </>}
  </div>;
}
