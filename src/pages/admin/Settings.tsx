import { useEffect, useState } from "react";
import { useSession } from "../../lib/session";
import { saveSettings } from "../../lib/api";
import { DEFAULT_SETTINGS, type InviteCard, type Settings as S, type Step } from "../../lib/types";
import { card, inviteImage, inviteText } from "../../lib/invite";
import { Top, frError, useToast } from "../../components/ui";

const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "etape";

export default function Settings() {
  const { settings, campusId } = useSession();
  const toast = useToast();
  const [s, setS] = useState<S>(settings);
  const [busy, setBusy] = useState(false);
  useEffect(() => setS(settings), [settings]);
  const lines = (k: "absenceReasons" | "exitReasons" | "services" | "formations" | "difficulties" | "departments" | "pcncLevels") => s[k].join("\n");
  const setLines = (k: "absenceReasons" | "exitReasons" | "services" | "formations" | "difficulties" | "departments" | "pcncLevels", v: string) => setS({ ...s, [k]: v.split("\n").map(x => x.trimStart()).filter((x, i, a) => x || i === a.length - 1) });
  const setStep = (i: number, p: Partial<Step>) => setS({ ...s, steps: s.steps.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  const move = (i: number, d: number) => { const st = [...s.steps]; const [x] = st.splice(i, 1); st.splice(i + d, 0, x); setS({ ...s, steps: st }); };

  const c = card(s);
  const setCard = (p: Partial<InviteCard>) => setS({ ...s, inviteCard: { ...c, ...p } });
  const [preview, setPreview] = useState<string | null>(null);
  useEffect(() => { let url = ""; const t = setTimeout(() => inviteImage(s, "Grâce").then(b => { url = URL.createObjectURL(b); setPreview(url); }), 300); return () => { clearTimeout(t); if (url) URL.revokeObjectURL(url); }; }, [s.inviteCard, s.churchName]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    setBusy(true);
    const clean = (a: string[]) => a.map(x => x.trim()).filter(Boolean);
    try {
      await saveSettings(campusId!, { ...s, formations: clean(s.formations), difficulties: clean(s.difficulties), absenceReasons: clean(s.absenceReasons), exitReasons: clean(s.exitReasons), services: clean(s.services), departments: clean(s.departments), pcncLevels: clean(s.pcncLevels), steps: s.steps.filter(x => x.label.trim()), baptismDates: clean(s.baptismDates ?? []).sort() });
      toast("Réglages enregistrés");
    } catch (e) { toast(frError(e)); } finally { setBusy(false); }
  }

  return (
    <div className="page">
      <Top title="Réglages du campus" />
      <div className="card">
        <div className="field"><label htmlFor="cn">Nom de l'église</label><input id="cn" value={s.churchName} onChange={e => setS({ ...s, churchName: e.target.value })} /></div>
        <div className="field"><label htmlFor="th">Alerte après combien de dimanches d'absence de suite ?</label><input id="th" type="number" min={1} max={20} value={s.absenceThreshold} onChange={e => setS({ ...s, absenceThreshold: Math.min(20, Math.max(1, Number(e.target.value) || 3)) })} /></div>
        <div className="field"><label htmlFor="rg">Étape Régularité : combien de dimanches de présence de suite ?</label><input id="rg" type="number" min={1} max={26} value={s.regularityGoal} onChange={e => setS({ ...s, regularityGoal: Math.min(26, Math.max(1, Number(e.target.value) || 1)) })} /></div>
        <div className="field"><label htmlFor="ms">Combien d'âmes au maximum par faiseur ?</label><input id="ms" type="number" min={1} max={100} value={s.maxSouls} onChange={e => setS({ ...s, maxSouls: Math.min(100, Math.max(1, Number(e.target.value) || 1)) })} /><span className="hint">Au-delà, il est signalé comme surchargé. Rien n'est bloqué.</span></div>
      </div>

      <div className="eyebrow">Étapes de croissance, dans l'ordre</div>
      <div className="list">{s.steps.map((st, i) => (
        <div key={st.id} className="note" style={{ display: "grid", gap: 8 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span className="av" style={{ background: "var(--hero)", color: "var(--hero-fg)" }}>{i + 1}</span>
            <input aria-label="Nom de l'étape" style={{ flex: 1, minHeight: 44, border: "1px solid var(--line)", borderRadius: 10, padding: "0 12px", background: "var(--surface)" }} value={st.label} onChange={e => setStep(i, { label: e.target.value })} />
            <button className="btn ghost sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Monter">↑</button>
            <button className="btn ghost sm" disabled={i === s.steps.length - 1} onClick={() => move(i, 1)} aria-label="Descendre">↓</button>
          </div>
          <input aria-label="Description" placeholder="Description" style={{ minHeight: 40, border: "1px solid var(--line)", borderRadius: 10, padding: "0 12px", background: "var(--surface)" }} value={st.description} onChange={e => setStep(i, { description: e.target.value })} />
          <input aria-label="Détail demandé" placeholder="Détail demandé à la validation (facultatif), ex. Département" style={{ minHeight: 40, border: "1px solid var(--line)", borderRadius: 10, padding: "0 12px", background: "var(--surface)" }} value={st.detailLabel ?? ""} onChange={e => setStep(i, { detailLabel: e.target.value || undefined })} />
        </div>))}</div>
      <div className="btnrow"><button className="btn ghost" onClick={() => { const label = "Nouvelle étape"; setS({ ...s, steps: [...s.steps, { id: `${slug(label)}-${Date.now().toString(36)}`, label, description: "" }] }); }}>Ajouter une étape</button></div>
      <p className="small">Renommer ou déplacer une étape garde les validations déjà faites. Vider le nom d'une étape la retire.</p>

      <div className="eyebrow">Sessions de baptême à venir</div>
      <div className="card">
        <div className="list">{(s.baptismDates ?? []).map((d, i) => (
          <div key={i} className="row" style={{ gap: 8 }}>
            <input type="date" aria-label={`Date de la session ${i + 1}`} style={{ flex: 1, minHeight: 44, border: "1px solid var(--line)", borderRadius: 10, padding: "0 12px", background: "var(--surface)" }}
              value={d} onChange={e => setS({ ...s, baptismDates: (s.baptismDates ?? []).map((x, j) => (j === i ? e.target.value : x)) })} />
            <button className="btn ghost sm" style={{ flex: "none" }} aria-label="Retirer" onClick={() => setS({ ...s, baptismDates: (s.baptismDates ?? []).filter((_, j) => j !== i) })}>✕</button>
          </div>))}</div>
        <div className="btnrow"><button className="btn ghost" onClick={() => setS({ ...s, baptismDates: [...(s.baptismDates ?? []), ""] })}>Ajouter une date</button></div>
        <p className="small">Ces dates s'affichent dans la liste des âmes, filtre « À baptiser », pour préparer les candidats.</p>
      </div>

      <div className="eyebrow">Listes</div>
      <div className="card">
        <div className="field"><label htmlFor="ar">Motifs d'absence (un par ligne)</label><textarea id="ar" value={lines("absenceReasons")} onChange={e => setLines("absenceReasons", e.target.value)} /></div>
        <div className="field"><label htmlFor="er">Motifs de sortie (un par ligne)</label><textarea id="er" value={lines("exitReasons")} onChange={e => setLines("exitReasons", e.target.value)} /></div>
        <div className="field"><label htmlFor="sv">Cultes du dimanche (un par ligne)</label><textarea id="sv" value={lines("services")} onChange={e => setLines("services", e.target.value)} /></div>
        <div className="field"><label htmlFor="fo">Formations suivies (une par ligne)</label><textarea id="fo" value={lines("formations")} onChange={e => setLines("formations", e.target.value)} /></div>
        <div className="field"><label htmlFor="dp">Départements, pour l'étape Service (un par ligne)</label><textarea id="dp" value={lines("departments")} onChange={e => setLines("departments", e.target.value)} /></div>
        <div className="field"><label htmlFor="pl">Niveaux PCNC, pour l'étape PCNC (un par ligne)</label><textarea id="pl" value={lines("pcncLevels")} onChange={e => setLines("pcncLevels", e.target.value)} /></div>
        <div className="field"><label htmlFor="di">Types de difficultés (un par ligne)</label><textarea id="di" value={lines("difficulties")} onChange={e => setLines("difficulties", e.target.value)} /></div>
      </div>
      <div className="eyebrow">Messages</div>
      <div className="card">
        <div className="field"><label htmlFor="im">Invitation au culte (WhatsApp et SMS)</label><textarea id="im" value={s.inviteMessage ?? DEFAULT_SETTINGS.inviteMessage} onChange={e => setS({ ...s, inviteMessage: e.target.value })} />
          <span className="hint">Mots remplacés automatiquement : {"{prenom} {jour} {heure} {lieu} {eglise} {faiseur}"}. Exemple : « {inviteText(s, "Grâce Mballa", "Paul Owona")} »</span></div>
        <div className="field"><label htmlFor="pm">Message au pilote et à l'hôte d'une famille d'impact</label><textarea id="pm" value={s.impactMessage ?? DEFAULT_SETTINGS.impactMessage} onChange={e => setS({ ...s, impactMessage: e.target.value })} />
          <span className="hint">Mots : {"{pilote} {ame} {telephone} {quartier} {age} {jour} {fi}"}</span></div>
        <div className="field"><label htmlFor="ps">Message à l'âme avec le numéro de son pilote</label><textarea id="ps" value={s.impactSoulMessage ?? DEFAULT_SETTINGS.impactSoulMessage} onChange={e => setS({ ...s, impactSoulMessage: e.target.value })} />
          <span className="hint">Mots : {"{prenom} {fi} {jour} {adresse} {contacts} {eglise}"}. {"{contacts}"} donne le nom et le numéro du pilote et du copilote.</span></div>
      </div>

      <div className="eyebrow">Billet d'invitation, aux couleurs de l'église</div>
      <div className="card" style={{ display: "grid", gap: 14, gridTemplateColumns: "minmax(0,1fr) 160px", alignItems: "start" }}>
        <div>
          <div className="field"><label htmlFor="ct">Titre</label><input id="ct" value={c.title} onChange={e => setCard({ title: e.target.value })} /></div>
          <div className="field"><label htmlFor="cs">Sous-titre</label><input id="cs" value={c.subtitle} onChange={e => setCard({ subtitle: e.target.value })} /></div>
          <div className="field"><label htmlFor="ch">Heures</label><input id="ch" value={c.time} onChange={e => setCard({ time: e.target.value })} /></div>
          <div className="field"><label htmlFor="cl">Lieu</label><input id="cl" value={c.place} onChange={e => setCard({ place: e.target.value })} /></div>
          <div className="field"><label htmlFor="cv">Verset</label><input id="cv" value={c.verse} onChange={e => setCard({ verse: e.target.value })} /></div>
          <div className="grid2" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
            <div className="field"><label htmlFor="c1">Couleur 1</label><input id="c1" type="color" value={c.color1} onChange={e => setCard({ color1: e.target.value })} /></div>
            <div className="field"><label htmlFor="c2">Couleur 2</label><input id="c2" type="color" value={c.color2} onChange={e => setCard({ color2: e.target.value })} /></div>
            <div className="field"><label htmlFor="c3">Accent</label><input id="c3" type="color" value={c.accent} onChange={e => setCard({ accent: e.target.value })} /></div>
          </div>
        </div>
        {preview && <img src={preview} alt="Aperçu du billet" style={{ width: 160, borderRadius: 14, boxShadow: "var(--shadow)" }} />}
      </div>

      <div className="btnrow"><button className="btn primary" disabled={busy} onClick={save}>Enregistrer les réglages</button></div>
    </div>
  );
}
