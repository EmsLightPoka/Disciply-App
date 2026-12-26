import { useState } from "react";
import { useSession } from "../lib/session";
import { markGroupInvited, setGroupJoined, updateFamily } from "../lib/api";
import { groupLink } from "../lib/souls";
import { shortDate } from "../lib/dates";
import { waLink } from "../lib/invite";
import { isCampusAdmin, isLeader, type Family, type Soul } from "../lib/types";
import { IChat } from "./Icons";
import { Sheet, frError, useToast } from "./ui";

/** Coller (ou retirer) le lien d'invitation du groupe WhatsApp d'une famille. */
export function GroupLinkSheet({ family, onClose }: { family: Family; onClose: () => void }) {
  const toast = useToast();
  const [value, setValue] = useState(family.whatsapp ?? "");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  async function save(link: string | null) {
    setBusy(true);
    try { await updateFamily(family.id, { whatsapp: link }); toast(link ? "Lien du groupe enregistré" : "Lien du groupe retiré"); onClose(); }
    catch (e) { toast(frError(e)); } finally { setBusy(false); }
  }
  function submit() {
    const link = groupLink(value);
    if (!link) return setErr("Ce n'est pas un lien de groupe WhatsApp. Il commence par https://chat.whatsapp.com/");
    save(link);
  }
  return (
    <Sheet title={`Groupe WhatsApp · ${family.name}`} onClose={onClose}>
      <p className="small" style={{ marginTop: 0 }}>Dans WhatsApp, ouvre le groupe, touche son nom, puis « Inviter via un lien » et « Copier le lien ». Il faut être admin du groupe.</p>
      <div className="field"><label htmlFor="gl">Lien du groupe</label><input id="gl" type="url" value={value} onChange={e => { setValue(e.target.value); setErr(""); }} placeholder="https://chat.whatsapp.com/…" /></div>
      {err && <div className="error" role="alert">{err}</div>}
      <button className="btn primary block" disabled={busy || !value.trim()} onClick={submit}>Enregistrer le lien</button>
      {family.whatsapp && <div className="btnrow"><button className="btn ghost" disabled={busy} onClick={() => save(null)}>Retirer le lien</button></div>}
    </Sheet>);
}

/** Pour le berger : l'état du lien du groupe de sa famille. */
export function FamilyGroupRow({ family }: { family: Family }) {
  const [open, setOpen] = useState(false);
  return <>
    <div className="eyebrow">Groupe WhatsApp de la famille</div>
    <div className="row"><span className="main-col"><div className="name">{family.whatsapp ? "Lien du groupe enregistré" : "Ajoute le lien du groupe"}</div>
      <div className="meta" style={{ whiteSpace: "normal" }}>{family.whatsapp ? "Il s'envoie à une âme depuis sa fiche." : "Tu pourras ensuite l'envoyer à chaque âme depuis sa fiche."}</div></span>
      <button className="btn ghost sm" style={{ flex: "none" }} onClick={() => setOpen(true)}>{family.whatsapp ? "Modifier" : "Ajouter"}</button></div>
    {open && <GroupLinkSheet family={family} onClose={() => setOpen(false)} />}
  </>;
}

/** Sur la fiche d'une âme : lui envoyer le lien du groupe de sa famille, puis noter qu'elle y est entrée. */
export function SoulGroup({ s }: { s: Soul }) {
  const { profile, families } = useSession();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const me = profile!;
  const family = families.find(f => f.id === s.familyId);
  if (!family) return null;
  const canSet = isLeader(me.role) || isCampusAdmin(me.role);
  const first = s.name.split(" ")[0];
  const joined = (on: boolean) => setGroupJoined(me.id, s.id, on).then(() => toast(on ? `${first} est dans le groupe` : "C'est noté")).catch(e => toast(frError(e)));
  const msg = `Bonjour ${first}, rejoins le groupe WhatsApp de la famille ${family.name} avec ce lien : ${family.whatsapp}\nÀ très vite ! ${me.name.split(" ")[0]}`;
  const state = s.groupJoinedAt ? `${first} a rejoint le groupe le ${shortDate(s.groupJoinedAt)}`
    : !family.whatsapp ? (canSet ? "Ajoute d'abord le lien d'invitation du groupe." : "Le lien du groupe n'est pas encore enregistré : demande à ton berger de l'ajouter.")
    : !s.phone ? "Ajoute le numéro de l'âme pour lui envoyer le lien."
    : s.groupInvitedAt ? `Lien envoyé (${shortDate(s.groupInvitedAt)}). Quand ${first} a rejoint le groupe, note-le ici.`
    : `Envoie le lien à ${first} : un toucher suffit pour entrer dans le groupe.`;
  return <>
    <div className="eyebrow">Groupe WhatsApp · {family.name}</div>
    <div className="card">
      <p style={{ margin: "0 0 10px" }}>{state}</p>
      <div className="btnrow" style={{ marginTop: 0 }}>
        {!family.whatsapp && canSet && <button className="btn primary sm" onClick={() => setOpen(true)}>Ajouter le lien du groupe</button>}
        {family.whatsapp && s.phone && !s.groupJoinedAt && <a className={"btn sm " + (s.groupInvitedAt ? "ghost" : "primary")} href={waLink(s.phone, msg)} target="_blank" rel="noreferrer"
          onClick={() => { markGroupInvited(me.id, s.id).catch(() => {}); }}><IChat />{s.groupInvitedAt ? "Renvoyer le lien" : "Envoyer le lien"}</a>}
        {s.groupJoinedAt ? <button className="btn ghost sm" onClick={() => joined(false)}>N'est plus dans le groupe</button>
          : <button className={"btn sm " + (s.groupInvitedAt ? "primary" : "ghost")} onClick={() => joined(true)}>Est dans le groupe</button>}
      </div>
    </div>
    {open && <GroupLinkSheet family={family} onClose={() => setOpen(false)} />}
  </>;
}
