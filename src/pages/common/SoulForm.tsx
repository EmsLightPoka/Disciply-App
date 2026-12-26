import { useState, type FormEvent } from "react";
import { useSession } from "../../lib/session";
import { useScope } from "../../lib/scope";
import { findInviter } from "../../lib/inviters";
import type { Soul } from "../../lib/types";
import { today } from "../../lib/dates";
import { ageBand, phoneError } from "../../lib/souls";

export type SoulFields = Pick<Soul, "name" | "phone" | "gender" | "neighborhood" | "status" | "service" | "arrivalDate" | "inviter" | "young" | "age" | "birthday" | "inviterId" | "inviterKind">;

export default function SoulForm({ initial, onSubmit, submitLabel, busy, hideService }: {
  initial?: Partial<SoulFields>; onSubmit: (d: SoulFields) => void; submitLabel: string; busy?: boolean; hideService?: boolean;
}) {
  const { settings } = useSession();
  const { workers, souls } = useScope();
  const others = souls.filter(s => s.id !== (initial as Partial<Soul> | undefined)?.id);
  const [d, setD] = useState<SoulFields>({
    name: "", phone: "", gender: "F", neighborhood: "", status: "NC", service: settings.services[0] ?? "", arrivalDate: today(), inviter: "", young: false, age: null, birthday: null, ...initial
  });
  const set = <K extends keyof SoulFields>(k: K, v: SoulFields[K]) => setD(x => ({ ...x, [k]: v }));
  const phoneErr = phoneError(d.phone);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (phoneErr) return;
    const inviter = d.inviter?.trim() ?? "";
    // Nom inchangé : on garde le lien déjà fait. Sinon on cherche la personne parmi les ouvriers et les âmes.
    const link = initial?.inviterId && inviter === initial.inviter ? { id: initial.inviterId, kind: initial.inviterKind ?? null } : findInviter(inviter, workers, others);
    onSubmit({ ...d, inviterId: link?.id ?? null, inviterKind: link?.kind ?? null, young: d.age != null ? d.age < 25 : !!d.young, name: d.name.trim(), phone: d.phone.trim(), neighborhood: d.neighborhood.trim(), inviter });
  }

  return (
    <form onSubmit={submit}>
      <div className="field"><label htmlFor="f-name">Nom et prénom</label><input id="f-name" required value={d.name} onChange={e => set("name", e.target.value)} autoComplete="off" /></div>
      <div className="field"><label htmlFor="f-phone">Téléphone</label><input id="f-phone" inputMode="tel" value={d.phone} onChange={e => set("phone", e.target.value)} placeholder="6 95 00 00 00" aria-invalid={!!phoneErr} aria-describedby="f-phone-err" />
        {phoneErr && <span className="hint err" id="f-phone-err">{phoneErr}</span>}</div>
      <div className="field"><label>Statut</label><div className="toggle">
        <button type="button" aria-pressed={d.status === "NC"} onClick={() => set("status", "NC")}>Nouveau converti</button>
        <button type="button" aria-pressed={d.status === "NA"} onClick={() => set("status", "NA")}>Nouvel arrivant</button></div></div>
      <div className="field"><label>Sexe</label><div className="toggle">
        <button type="button" aria-pressed={d.gender === "F"} onClick={() => set("gender", "F")}>Femme</button>
        <button type="button" aria-pressed={d.gender === "H"} onClick={() => set("gender", "H")}>Homme</button></div></div>
      {!hideService && <div className="grid2">
        <div className="field"><label htmlFor="f-service">Culte</label><select id="f-service" value={d.service} onChange={e => set("service", e.target.value)}>{settings.services.map(x => <option key={x}>{x}</option>)}</select></div>
        <div className="field"><label htmlFor="f-date">Date d'arrivée</label><input id="f-date" type="date" max={today()} value={d.arrivalDate} onChange={e => set("arrivalDate", e.target.value)} /></div>
      </div>}
      <div className="field"><label htmlFor="f-age">Âge</label><input id="f-age" type="number" inputMode="numeric" min={5} max={110} value={d.age ?? ""} onChange={e => set("age", e.target.value === "" ? null : Number(e.target.value))} placeholder="Ex. 23" />
        <span className="hint">{d.age != null ? `${ageBand(d.age)}${d.age < 25 ? " · peut aller en famille d'impact jeunes" : ""}. ` : ""}Sert à choisir un faiseur de la même tranche d'âge.</span></div>
      <div className="field"><label htmlFor="f-quartier">Quartier</label><input id="f-quartier" value={d.neighborhood} onChange={e => set("neighborhood", e.target.value)} /><span className="hint">Sert à proposer la famille d'impact la plus proche.</span></div>
      <div className="field"><label htmlFor="f-bday">Date de naissance <span className="hint" style={{ display: "inline" }}>(facultatif)</span></label><input id="f-bday" type="date" max={today()} value={d.birthday ?? ""} onChange={e => set("birthday", e.target.value || null)} /><span className="hint">Pour penser à souhaiter son anniversaire.</span></div>
        <div className="field"><label htmlFor="f-inviter">Invitée par <span className="hint" style={{ display: "inline" }}>(facultatif)</span></label><input id="f-inviter" list="f-inviters" autoComplete="off" value={d.inviter ?? ""} onChange={e => set("inviter", e.target.value)} placeholder="Nom de la personne qui l'a invitée" />
          <datalist id="f-inviters">{[...new Set([...workers, ...others].map(p => p.name))].map(n => <option key={n} value={n} />)}</datalist></div>
      <button className="btn primary block" disabled={busy || !!phoneErr}>{submitLabel}</button>
    </form>
  );
}
