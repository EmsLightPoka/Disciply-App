import { useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { collection, deleteDoc, doc, query, setDoc, where } from "firebase/firestore";
import { db } from "../../lib/firebase";
import { useQuery } from "../../lib/hooks";
import { useSession } from "../../lib/session";
import { useScope } from "../../lib/scope";
import { createAccountNow, createInvitation, inviteLink, reassignSouls, soulBecameMaker, updateUser } from "../../lib/api";
import { waLink } from "../../lib/invite";
import { stepCount } from "../../lib/souls";
import { ROLE_LABEL, isCampusAdmin, type Invitation, type Role, type Soul, type UserProfile } from "../../lib/types";
import { Avatar, BigPhoto, Sheet, Top, usePager, copyText, frError, shareText, useToast } from "../../components/ui";
import { IChat, IPlus, ISearch } from "../../components/Icons";

type Charge = "all" | "free" | "over" | "none" | "alert";
const CHARGES: [Charge, string][] = [["all", "Tous"], ["free", "Disponibles"], ["over", "Surchargés"], ["none", "Sans âme"], ["alert", "Avec alertes"]];

export default function Team() {
  const { profile, families, familyName, settings, campusId, campus, isFirst } = useSession();
  const { workers, active, souls, attendance, streak, impact } = useScope();
  const fiName = (id?: string | null) => impact.find(f => f.id === id)?.name;
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const me = profile!;
  const fromSoul = souls.find(s => s.id === params.get("ame"));
  const isAdmin = isCampusAdmin(me.role);
  const isShepherd = me.role === "shepherd";
  const canInvite = isAdmin || isShepherd;
  const invQ = useQuery<Invitation>(!campusId || !canInvite ? null : isAdmin
    ? query(collection(db, "invitations"), where("campusId", "==", campusId))
    : query(collection(db, "invitations"), where("campusId", "==", campusId), where("familyId", "==", me.familyId ?? "")), [me.id, campusId]);
  const pending = invQ.data.filter(i => !i.usedBy);
  const [showInvite, setShowInvite] = useState(params.get("inviter") === "1");
  const [created, setCreated] = useState<{ id: string; name: string; email?: string; phone?: string } | null>(null);
  // L'adresse garde l'âme à promouvoir : on la vide, sinon l'invitation suivante la reprendrait.
  const closeInvite = () => { setShowInvite(false); setParams({}, { replace: true }); };
  const [edit, setEdit] = useState<UserProfile | null>(null);
  const [famFilter, setFamFilter] = useState("");
  const [q, setQ] = useState("");
  const [charge, setCharge] = useState<Charge>("all");

  const list = workers.filter(w => w.id !== me.id || isAdmin).filter(w => !famFilter || w.familyId === famFilter);
  const load = (id: string) => active.filter(s => s.makerId === id).length;
  const follows = (w: UserProfile) => w.role === "maker" || w.role === "assistant";
  const alerts = (id: string) => active.filter(s => s.makerId === id && streak(s.id) >= settings.absenceThreshold).length;
  const fits = (w: UserProfile, c: Charge) => c === "all" || (w.active && follows(w) && (
    c === "free" ? load(w.id) < settings.maxSouls : c === "over" ? load(w.id) > settings.maxSouls : c === "none" ? load(w.id) === 0 : alerts(w.id) > 0));
  const visible = list.filter(w => fits(w, charge) && (w.name + " " + (w.phone ?? "") + " " + w.email).toLowerCase().includes(q.trim().toLowerCase()));
  const { shown, pager } = usePager(visible, [famFilter, charge, q].join("|"), 20);
  const rate = (id: string) => {
    let n = 0, p = 0;
    for (const s of active.filter(x => x.makerId === id)) for (const a of attendance.get(s.id)?.values() ?? []) { n++; if (a.present) p++; }
    return n ? Math.round((p / n) * 100) : null;
  };
  // Assiduité : part des âmes du faiseur (hors « ne plus contacter ») suivies dans les 7 derniers jours. null si moins de 3 âmes.
  const upToDate = (id: string) => {
    const mine = active.filter(s => s.makerId === id && !s.noContact);
    if (mine.length < 3) return null;
    const ok = mine.filter(s => s.lastContact && Date.now() - new Date(s.lastContact.at).getTime() < 7 * 864e5).length;
    return Math.round((ok / mine.length) * 100);
  };
  const stars = (isAdmin || isShepherd)
    ? list.filter(w => w.active && (w.role === "maker" || w.role === "assistant")).map(w => ({ w, a: upToDate(w.id) }))
      .filter(x => x.a !== null && x.a >= 70).sort((a, b) => b.a! - a.a!).slice(0, 3)
    : [];
  const bravo = (name: string, a: number) => `Bravo ${name.split(" ")[0]} ! Tu as gardé le contact avec ${a} % de tes âmes cette semaine. Merci pour ta fidélité dans le suivi, continue comme ça 🙏`;
  const shareMsg = (inv: { id: string; name: string }) => `Bonjour ${inv.name}, tu es invité(e) sur Disciply, l'app de suivi des âmes de ${campus?.name ?? settings.churchName}. Crée ton compte avec ce lien : ${inviteLink(inv.id)}`;

  return (
    <div className="page">
      <Top title={isAdmin ? "Ouvriers" : "Équipe"} sub={isAdmin ? `${workers.length} comptes` : `Famille ${familyName(me.familyId)}`}
        right={canInvite ? <button className="btn primary sm" style={{ flex: "none" }} onClick={() => setShowInvite(true)}><IPlus />Inviter</button> : undefined} />
      {isAdmin && <div className="field" style={{ marginBottom: 6 }}><select aria-label="Famille" value={famFilter} onChange={e => setFamFilter(e.target.value)}><option value="">Toutes les familles</option>{families.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>}

      {pending.length > 0 && <>
        <div className="eyebrow">Invitations en attente</div>
        <div className="list">{pending.map(i => (
          <div className="row" key={i.id}>
            <Avatar name={i.name} />
            <span className="main-col"><div className="name">{i.name}</div><div className="meta">{ROLE_LABEL[i.role]} · {i.familyName ?? i.impactFamilyName ?? (i.campusName ? `Campus ${i.campusName}` : "Tout le campus")} · {i.email}</div></span>
            <button className="btn ghost sm" style={{ flex: "none" }} onClick={() => shareText(shareMsg(i), toast)}>Envoyer</button>
            <button className="btn ghost sm" style={{ flex: "none" }} aria-label={`Supprimer l'invitation de ${i.name}`} onClick={() => deleteDoc(doc(db, "invitations", i.id)).then(() => toast("Invitation supprimée")).catch(e => toast(frError(e)))}>✕</button>
          </div>))}</div>
      </>}

      {stars.length > 0 && <>
        <div className="eyebrow">👏 Faiseurs les plus assidus cette semaine</div>
        <div className="list">{stars.map(({ w, a }) => (
          <div className="row" key={w.id}>
            <Avatar name={w.name} photo={w.photo} person={w} />
            <span className="main-col"><div className="name">{w.name}</div><div className="meta">Suivi à jour : {a} % de ses âmes contactées</div></span>
            {w.phone && <a className="btn ghost sm" style={{ flex: "none" }} href={waLink(w.phone, bravo(w.name, a!))} target="_blank" rel="noreferrer"><IChat />Féliciter</a>}
          </div>))}</div>
      </>}

      <div className="eyebrow">{isAdmin ? "Comptes" : "Ouvriers de la famille"}</div>
      {list.length > 8 && <label className="search"><ISearch /><input placeholder="Chercher un nom, un téléphone, un e-mail" value={q} onChange={e => setQ(e.target.value)} aria-label="Chercher un ouvrier" /></label>}
      <div className="filters">{CHARGES.map(([k, l]) => <button key={k} aria-pressed={charge === k} onClick={() => setCharge(k)}>{l}{k !== "all" ? ` (${list.filter(w => fits(w, k)).length})` : ""}</button>)}</div>
      <div className="list">{shown.map(w => {
        const r = rate(w.id);
        return (
          <button key={w.id} className="row" onClick={() => (isAdmin || (isShepherd && w.id !== me.id)) && setEdit(w)} style={{ cursor: isAdmin || isShepherd ? "pointer" : "default" }}>
            <Avatar name={w.name} photo={w.photo} person={w} />
            <span className="main-col">
              <div className="name">{w.name}{w.id === me.id ? " (moi)" : ""}</div>
              <div className="meta">{ROLE_LABEL[w.role]}{isAdmin && w.familyId ? ` · ${familyName(w.familyId)}` : ""}{fiName(w.impactFamilyId) ? ` · pilote ${fiName(w.impactFamilyId)}` : ""}{w.gender ? ` · ${w.gender === "F" ? "Femme" : "Homme"}` : ""}{w.age != null ? ` · ${w.age} ans` : ""}{w.role === "maker" || w.role === "assistant" ? ` · ${load(w.id)} âmes${r !== null ? ` · présence ${r} %` : ""}` : ""}</div>
            </span>
            {w.active && follows(w) && load(w.id) > settings.maxSouls && <span className="chip warn">Surchargé</span>}
            {!w.active && <span className="chip bad">Désactivé</span>}
          </button>);
      })}{visible.length === 0 && <div className="empty">{list.length ? "Aucun ouvrier ne correspond." : "Personne pour l'instant. Invite un ouvrier."}</div>}</div>
      {pager}

      {showInvite && <InviteSheet fromSoul={fromSoul} initialRole={params.get("role") === "pastor" && me.role === "master" ? "pastor" : params.get("role") === "master" && isFirst ? "master" : params.get("role") === "pilot" && isAdmin ? "pilot" : undefined} onClose={closeInvite} onCreated={inv => { closeInvite(); setCreated(inv); }} />}
      {created && (
        created.email ? <Sheet title="Compte créé" onClose={() => setCreated(null)}>
          <p className="small" style={{ marginTop: 0 }}>Le compte de {created.name} est prêt. Donne-lui son adresse e-mail et le mot de passe que tu as choisi : il peut se connecter tout de suite.</p>
          <div className="copybox">{created.email}</div>
          <div className="btnrow"><button className="btn primary" onClick={() => setCreated(null)}>Terminé</button></div>
        </Sheet> : <Sheet title="Invitation prête" onClose={() => setCreated(null)}>
          <p className="small" style={{ marginTop: 0 }}>Envoie ce lien à {created.name}. Il permet de créer un seul compte, avec l'adresse e-mail indiquée.</p>
          <div className="copybox">{inviteLink(created.id)}</div>
          <div className="btnrow">
            <button className="btn ghost" onClick={async () => toast((await copyText(inviteLink(created.id))) ? "Lien copié" : "Copie impossible, sélectionne le lien")}>Copier le lien</button>
            {created.phone ? <a className="btn primary" href={waLink(created.phone, shareMsg(created))} target="_blank" rel="noreferrer">Envoyer par WhatsApp</a>
              : <button className="btn primary" onClick={() => shareText(shareMsg(created), toast)}>Envoyer par WhatsApp</button>}
          </div>
        </Sheet>)}
      {edit && (isAdmin ? <EditWorker w={edit} onClose={() => setEdit(null)} /> : <PromoteSheet w={edit} onClose={() => setEdit(null)} />)}
    </div>
  );
}

function InviteSheet({ onClose, onCreated, initialRole, fromSoul }: { fromSoul?: Soul; initialRole?: Role; onClose: () => void; onCreated: (i: { id: string; name: string; email?: string; phone?: string }) => void }) {
  const { profile, families, campusId, campus, isFirst, superIds, settings } = useSession();
  const { impact } = useScope();
  const [params] = useSearchParams();
  const toast = useToast();
  const me = profile!;
  const isAdmin = isCampusAdmin(me.role);
  const roles: Role[] = me.role === "master" ? ["maker", "assistant", "shepherd", "pilot", "admin", "pastor", ...(isFirst ? ["master" as Role] : [])] : isAdmin ? ["maker", "assistant", "shepherd", "pilot", "admin"] : ["maker", "assistant"];
  const [name, setName] = useState(fromSoul?.name ?? params.get("nom") ?? "");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState<"F" | "H" | "">(fromSoul?.gender ?? "");
  const [role, setRole] = useState<Role>(initialRole ?? "maker");
  const [famChoice, setFamilyId] = useState(fromSoul?.familyId ?? "");
  const familyId = famChoice || me.familyId || families[0]?.id || "";
  const [fiChoice, setFi] = useState(params.get("fi") ?? "");
  const fi = impact.find(f => f.id === fiChoice);
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<"lien" | "compte">(initialRole ? "compte" : "lien");
  const [pw, setPw] = useState("");
  const [phone, setPhone] = useState(fromSoul?.phone ?? params.get("tel") ?? "");
  const noFamily = role === "admin" || role === "pastor" || role === "master" || role === "pilot";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!noFamily && !familyId) return toast("Crée d'abord une famille dans Familles.");
    if (role === "pilot" && !fi) return toast("Choisis la famille d'impact qu'il pilote.");
    if (!gender) return toast("Indique s'il s'agit d'un homme ou d'une femme.");
    if (role === "master" && mode !== "compte") return toast("Un compte super admin se crée directement : choisis « Créer le compte ».");
    if (mode === "compte" && pw.length < 8) return toast("Le mot de passe doit faire au moins 8 caractères.");
    setBusy(true);
    try {
      const fid = noFamily ? null : familyId;
      const id = await createInvitation(me, {
        name: name.trim(), email, role, gender, campusId, campusName: campus?.name,
        familyId: fid, ...(fid ? { familyName: families.find(f => f.id === fid)?.name } : {}),
        ...(role === "pilot" && fi ? { impactFamilyId: fi.id, impactFamilyName: fi.name } : {})
      });
      if (mode === "compte") {
        const em = email.trim().toLowerCase();
        const uid = await createAccountNow({ id, name: name.trim(), email: em, role, gender, campusId, familyId: fid, impactFamilyId: role === "pilot" ? fi?.id : null, createdBy: me.id, createdByName: me.name, usedBy: null }, phone.trim(), pw);
        if (role === "master" && uid) await setDoc(doc(db, "meta", "superAdmins"), { ids: [...new Set([...superIds, uid])] });
        if (fromSoul) await soulBecameMaker(me.id, fromSoul.id);
        onCreated({ id, name: name.trim(), email: em });
      } else { if (fromSoul) await soulBecameMaker(me.id, fromSoul.id); onCreated({ id, name: name.trim(), phone: fromSoul?.noContact ? undefined : fromSoul?.phone }); }
    } catch (x) { toast(frError(x)); } finally { setBusy(false); }
  }
  return (
    <Sheet title={fromSoul ? `${fromSoul.name.split(" ")[0]} devient faiseur de disciples` : "Ajouter un ouvrier"} onClose={onClose}>
      {fromSoul && <p className="small" style={{ marginTop: 0 }}>{fromSoul.name} a validé {stepCount(fromSoul, settings)} étape{stepCount(fromSoul, settings) > 1 ? "s" : ""} de croissance sur {settings.steps.length}. Crée son compte de faiseur : sa fiche d'âme sera marquée « Devenue faiseur de disciples » et gardée avec tout son historique, mais elle quitte la liste des âmes en suivi.</p>}
      <form onSubmit={submit}>
        <div className="field"><div className="toggle">
          <button type="button" aria-pressed={mode === "lien"} onClick={() => setMode("lien")}>Envoyer un lien</button>
          <button type="button" aria-pressed={mode === "compte"} onClick={() => setMode("compte")}>Créer le compte</button></div>
          <span className="hint">{mode === "lien" ? "L'ouvrier choisit lui-même son mot de passe en ouvrant le lien." : "Tu choisis le mot de passe et tu le lui donnes. Utile pour un compte de démonstration."}</span></div>
        <div className="field"><label htmlFor="i-name">Nom et prénom</label><input id="i-name" required value={name} onChange={e => setName(e.target.value)} /></div>
        <div className="field"><label htmlFor="i-email">Adresse e-mail</label><input id="i-email" type="email" required value={email} onChange={e => setEmail(e.target.value)} /><span className="hint">{mode === "lien" ? "L'ouvrier devra créer son compte avec cette adresse." : "Il se connectera avec cette adresse."}</span></div>
        <div className="field"><span className="label">Sexe</span><div className="toggle">
          <button type="button" aria-pressed={gender === "F"} onClick={() => setGender("F")}>Femme</button>
          <button type="button" aria-pressed={gender === "H"} onClick={() => setGender("H")}>Homme</button></div></div>
        <div className="field"><label htmlFor="i-role">Rôle</label><select id="i-role" value={role} onChange={e => setRole(e.target.value as Role)}>
          {roles.map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></div>
        {role === "pilot" && <div className="field"><label htmlFor="i-fi">Famille d'impact</label><select id="i-fi" value={fiChoice} onChange={e => setFi(e.target.value)}><option value="">Choisir…</option>{impact.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
          <span className="hint">Pilote ou copilote : il verra seulement les âmes de cette famille d'impact, avec leur contact. S'il est déjà faiseur ou berger, n'ajoute pas de compte : ouvre le sien et choisis sa famille d'impact.</span></div>}
        {isAdmin && !noFamily && <div className="field"><label htmlFor="i-fam">Famille de disciples</label><select id="i-fam" value={familyId} onChange={e => setFamilyId(e.target.value)}>{families.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>}
        {mode === "compte" && <>
          <div className="field"><label htmlFor="i-phone">Téléphone (facultatif)</label><input id="i-phone" type="tel" value={phone} onChange={e => setPhone(e.target.value)} /></div>
          <div className="field"><label htmlFor="i-pw">Mot de passe</label><input id="i-pw" type="text" autoComplete="new-password" value={pw} onChange={e => setPw(e.target.value)} /><span className="hint">8 caractères minimum.</span></div>
        </>}
        <button className="btn primary block" disabled={busy}>{busy ? "Un instant…" : mode === "lien" ? "Créer le lien d'invitation" : "Créer le compte"}</button>
      </form>
    </Sheet>
  );
}

/** Passation : réattribuer en bloc les âmes d'un faiseur qui s'en va. */
function Passation({ w }: { w: UserProfile }) {
  const { profile } = useSession();
  const { workers, active } = useScope();
  const toast = useToast();
  const [to, setTo] = useState("");
  const [busy, setBusy] = useState(false);
  if (w.role !== "maker" && w.role !== "assistant") return null;
  const mine = active.filter(s => s.makerId === w.id);
  if (mine.length === 0) return null;
  const targets = workers.filter(x => x.id !== w.id && x.active && (x.role === "maker" || x.role === "assistant") && x.familyId === w.familyId);
  async function go() {
    setBusy(true);
    try {
      const t = targets.find(x => x.id === to);
      await reassignSouls(profile!, mine, to || null, t?.name ?? "");
      toast(to ? `${mine.length} âme${mine.length > 1 ? "s" : ""} confiée${mine.length > 1 ? "s" : ""} à ${t?.name}` : `${mine.length} âme${mine.length > 1 ? "s" : ""} remise${mine.length > 1 ? "s" : ""} dans « À attribuer »`);
    } catch (e) { toast(frError(e)); } finally { setBusy(false); }
  }
  return (
    <div style={{ marginTop: 14, paddingTop: 14, borderTop: "1px solid var(--line)" }}>
      <div className="eyebrow" style={{ marginTop: 0 }}>Passation</div>
      <p className="small" style={{ marginTop: 0 }}>{w.name.split(" ")[0]} suit {mine.length} âme{mine.length > 1 ? "s" : ""}. S'il s'en va, confie-les d'un coup à quelqu'un d'autre (sinon elles restent sans faiseur).</p>
      <div className="field"><label htmlFor="pass-to">Confier à</label><select id="pass-to" value={to} onChange={e => setTo(e.target.value)}>
        <option value="">À attribuer (sans faiseur)</option>
        {targets.map(t => <option key={t.id} value={t.id}>{t.name}{t.role === "assistant" ? " (assistant)" : ""}</option>)}
      </select></div>
      <button className="btn primary block" disabled={busy} onClick={go}>Réattribuer ses {mine.length} âme{mine.length > 1 ? "s" : ""}</button>
    </div>
  );
}

function PromoteSheet({ w, onClose }: { w: UserProfile; onClose: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const toAssistant = w.role === "maker";
  if (w.role !== "maker" && w.role !== "assistant") return null;
  return (
    <Sheet title={w.name} onClose={onClose}>
      <p className="small" style={{ marginTop: 0 }}>{ROLE_LABEL[w.role]}{w.phone ? ` · ${w.phone}` : ""}</p>
      <BigPhoto w={w} />
      <p>{toAssistant ? "Un assistant berger peut attribuer les âmes, enregistrer jusqu'au lundi midi et voir les rapports de la famille." : "Il redeviendra faiseur de disciples et ne verra plus que ses âmes."}</p>
      <button className="btn primary block" disabled={busy} onClick={async () => {
        setBusy(true);
        try { await updateUser(w.id, { role: toAssistant ? "assistant" : "maker" }); toast(toAssistant ? `${w.name} est assistant berger` : `${w.name} est faiseur de disciples`); onClose(); }
        catch (e) { toast(frError(e)); } finally { setBusy(false); }
      }}>{toAssistant ? "Nommer assistant berger" : "Retirer le rôle d'assistant"}</button>
      <Passation w={w} />
    </Sheet>
  );
}

function EditWorker({ w, onClose }: { w: UserProfile; onClose: () => void }) {
  const { profile, families, familyName } = useSession();
  const { impact } = useScope();
  const [fi, setFi] = useState(w.impactFamilyId ?? "");
  const toast = useToast();
  const [role, setRole] = useState<Role>(w.role);
  const [familyId, setFamilyId] = useState(w.familyId ?? "");
  const [age, setAge] = useState(w.age != null ? String(w.age) : "");
  const [busy, setBusy] = useState(false);
  const noFamily = role === "admin" || role === "pastor" || role === "pilot";
  const self = w.id === profile!.id;
  async function save(data: Partial<UserProfile>, ok: string) {
    setBusy(true);
    try { await updateUser(w.id, data); toast(ok); onClose(); } catch (e) { toast(frError(e)); } finally { setBusy(false); }
  }
  return (
    <Sheet title={w.name} onClose={onClose}>
      <p className="small" style={{ marginTop: 0 }}>{w.email}{w.phone ? ` · ${w.phone}` : ""} · {familyName(w.familyId)}</p>
      <BigPhoto w={w} />
      <div className="field"><label htmlFor="e-role">Rôle</label><select id="e-role" value={role} disabled={self} onChange={e => setRole(e.target.value as Role)}>
        {(["maker", "assistant", "shepherd", "pilot", "admin", ...(profile!.role === "master" || w.role === "pastor" ? ["pastor" as Role] : [])] as Role[]).map(r => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></div>
      <div className="field"><label htmlFor="e-age">Âge</label><input id="e-age" type="number" inputMode="numeric" min={12} max={110} value={age} onChange={e => setAge(e.target.value)} /></div>
      {!noFamily && <div className="field"><label htmlFor="e-fam">Famille</label><select id="e-fam" value={familyId} onChange={e => setFamilyId(e.target.value)}>
        <option value="">Choisir…</option>{families.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>}
      {(impact.length > 0 || fi) && <div className="field"><label htmlFor="e-fi">Pilote ou copilote d'une famille d'impact</label><select id="e-fi" value={fi} onChange={e => setFi(e.target.value)}>
        <option value="">{role === "pilot" ? "Choisir…" : "Aucune"}</option>{impact.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>}
      <button className="btn primary block" disabled={busy || (!noFamily && !familyId) || (role === "pilot" && !fi)} onClick={() => save({ role, age: age === "" ? null : Number(age), familyId: noFamily ? null : familyId, impactFamilyId: fi || null }, "Compte mis à jour")}>Enregistrer</button>
      {!self && <Passation w={w} />}
      {!self && <div className="btnrow">
        <button className={"btn " + (w.active ? "danger" : "ghost")} disabled={busy} onClick={() => save({ active: !w.active }, w.active ? "Compte désactivé" : "Compte réactivé")}>{w.active ? "Désactiver le compte" : "Réactiver le compte"}</button>
      </div>}
      {(w.role === "maker" || w.role === "assistant") && w.active && <p className="small">Avant de désactiver un faiseur, réattribue ses âmes ci-dessus pour n'en oublier aucune.</p>}
    </Sheet>
  );
}
