import { useEffect, useRef, useState } from "react";
import { useSession } from "../../lib/session";
import { useScope } from "../../lib/scope";
import { markInvited } from "../../lib/api";
import { inviteImage, invitePdf, inviteText, loadPhoto, sharePdf, shareImage, smsLink, sundayLabel, waLink } from "../../lib/invite";
import { TEMPLATES } from "../../lib/billetTemplates";
import { today } from "../../lib/dates";
import { Avatar, Loading, Top, frError, useToast } from "../../components/ui";
import { IChat, IShare, IDownload, IImage } from "../../components/Icons";

const TPL_KEY = "disciply-billet-tpl";

/** Invitations au culte : le faiseur choisit un modèle (ou importe un visuel), puis invite ses âmes par WhatsApp, SMS, image ou PDF. */
export default function Invitations() {
  const { profile, settings } = useSession();
  const { active, loading } = useScope();
  const toast = useToast();
  const me = profile!;
  const [tpl, setTpl] = useState<string>(() => localStorage.getItem(TPL_KEY) || "actuel");
  const [photo, setPhoto] = useState<HTMLImageElement | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const fileRef = useRef<HTMLInputElement>(null);

  // Grand aperçu, selon le modèle choisi + la photo éventuelle.
  useEffect(() => {
    let url = ""; let alive = true;
    inviteImage(settings, { templateId: tpl, photo }).then(b => { if (!alive) return; url = URL.createObjectURL(b); setPreview(url); });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [settings, tpl, photo]);

  // Vignettes de la galerie (un rendu par modèle).
  useEffect(() => {
    let alive = true; const urls: string[] = [];
    (async () => {
      const out: Record<string, string> = {};
      for (const t of TEMPLATES) {
        const b = await inviteImage(settings, { templateId: t.id, photo: t.id === "photo" ? photo : null });
        if (!alive) return;
        const u = URL.createObjectURL(b); urls.push(u); out[t.id] = u;
        setThumbs({ ...out });
      }
    })();
    return () => { alive = false; urls.forEach(u => URL.revokeObjectURL(u)); };
  }, [settings, photo]);

  if (loading) return <Loading />;
  const list = active.filter(s => (me.role === "maker" ? s.makerId === me.id : true) && s.phone);
  const blocked = active.filter(s => s.noContact).length;
  const toInvite = list.filter(s => !s.noContact);
  const thisWeek = (d?: string) => !!d && d >= new Date(Date.now() - 6 * 864e5).toISOString().slice(0, 10);
  const done = toInvite.filter(s => thisWeek(s.lastInvite)).length;
  const sent = (id: string) => markInvited(me.id, id).catch(e => toast(frError(e)));
  const pick = (id: string) => { setTpl(id); localStorage.setItem(TPL_KEY, id); };

  async function onFile(f?: File) {
    if (!f) return;
    try { const img = await loadPhoto(f); setPhoto(img); pick("photo"); }
    catch { toast("Image illisible. Essaie une autre photo."); }
  }

  async function image(name?: string, id?: string) {
    const b = await inviteImage(settings, { firstName: name?.split(" ")[0], templateId: tpl, photo });
    const r = await shareImage(b, name ? inviteText(settings, name, me.name) : "");
    if (r === "downloaded") toast("Image téléchargée : envoie-la sur WhatsApp.");
    if (id && r !== "cancelled") sent(id);
  }

  async function pdf(name?: string, id?: string) {
    const b = await invitePdf(settings, { firstName: name?.split(" ")[0], templateId: tpl, photo });
    const r = await sharePdf(b, name ? inviteText(settings, name, me.name) : "");
    if (r === "downloaded") toast("PDF téléchargé : envoie-le sur WhatsApp.");
    if (id && r !== "cancelled") sent(id);
  }

  return (
    <div className="page">
      <Top title="Invitations au culte" sub={`Culte de ${sundayLabel()} · ${done} sur ${toInvite.length} invitées cette semaine`} />

      <div className="card" style={{ display: "grid", gap: 12, gridTemplateColumns: "120px 1fr", alignItems: "center" }}>
        {preview ? <img src={preview} alt="Aperçu du billet" style={{ width: 120, borderRadius: 12 }} /> : <div style={{ width: 120, height: 150 }} />}
        <div>
          <p style={{ margin: "0 0 8px" }}>Choisis un modèle ci-dessous, puis envoie l'invitation <b>le samedi matin</b>.</p>
          <div className="btnrow" style={{ margin: 0 }}>
            <button className="btn ghost sm" onClick={() => image()}><IShare />Partager le billet</button>
            <button className="btn ghost sm" onClick={() => pdf()}><IDownload />PDF</button>
          </div>
        </div>
      </div>

      <div className="eyebrow">Modèle d'invitation</div>
      <div className="card" style={{ padding: 12 }}>
        <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 6 }}>
          <button onClick={() => fileRef.current?.click()}
            style={{ flex: "0 0 auto", width: 92, height: 115, borderRadius: 12, border: "2px dashed var(--line)", background: "var(--bg-soft, rgba(0,0,0,.04))", color: "var(--ink)", display: "grid", placeItems: "center", gap: 4, cursor: "pointer", fontSize: 12, textAlign: "center", padding: 6 }}>
            <IImage /><span>Importer<br />une photo</span>
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={e => onFile(e.target.files?.[0])} />
          {TEMPLATES.map(t => (
            <button key={t.id} onClick={() => pick(t.id)} title={t.label}
              style={{ flex: "0 0 auto", width: 92, borderRadius: 12, padding: 0, border: tpl === t.id ? "3px solid var(--accent)" : "1px solid var(--line)", background: "none", cursor: "pointer", overflow: "hidden" }}>
              {thumbs[t.id]
                ? <img src={thumbs[t.id]} alt={t.label} style={{ width: "100%", display: "block", borderRadius: 9 }} />
                : <div style={{ width: 92, height: 115, background: "rgba(0,0,0,.06)" }} />}
              <div style={{ fontSize: 11, padding: "3px 2px", color: "var(--ink)", lineHeight: 1.1 }}>{t.label}</div>
            </button>
          ))}
        </div>
        <p className="small" style={{ margin: "8px 2px 0" }}>Pour « À partir d'une photo » : importe le visuel du culte, il est flouté et le texte d'invitation s'ajoute par-dessus.</p>
      </div>

      <div className="eyebrow">Mes âmes</div>
      <div className="list">{toInvite.map(s => (
        <div className="row" key={s.id} style={{ flexWrap: "wrap" }}>
          <Avatar name={s.name} />
          <span className="main-col"><div className="name">{s.name}</div><div className="meta">{thisWeek(s.lastInvite) ? <span className="chip ok">Invitée {s.lastInvite === today() ? "aujourd'hui" : "cette semaine"}</span> : "Pas encore invitée cette semaine"}</div></span>
          <div className="btnrow" style={{ margin: 0, flex: "1 1 100%", justifyContent: "flex-end" }}>
            <a className="btn ghost sm" href={waLink(s.phone, inviteText(settings, s.name, me.name))} target="_blank" rel="noreferrer" onClick={() => sent(s.id)}><IChat />WhatsApp</a>
            <a className="btn ghost sm" href={smsLink(s.phone, inviteText(settings, s.name, me.name))} onClick={() => sent(s.id)}>SMS</a>
            <button className="btn primary sm" onClick={() => image(s.name, s.id)}><IShare />Billet</button>
            <button className="btn ghost sm" onClick={() => pdf(s.name, s.id)}><IDownload />PDF</button>
          </div>
        </div>))}
        {toInvite.length === 0 && <div className="empty">Aucune âme avec un numéro de téléphone.</div>}</div>
      {blocked > 0 && <p className="small">{blocked} âme{blocked > 1 ? "s ne souhaitent" : " ne souhaite"} plus être contactée{blocked > 1 ? "s" : ""} : elle{blocked > 1 ? "s" : ""} n'apparai{blocked > 1 ? "ssent" : "t"} pas ici.</p>}
      <p className="small">Le texte, les heures et le verset se règlent dans Réglages.</p>
    </div>
  );
}
