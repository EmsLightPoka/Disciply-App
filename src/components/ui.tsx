import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { IBack, IBell, IPlus, ISearch } from "./Icons";
import { doc, getDoc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { ROLE_LABEL, type UserProfile } from "../lib/types";
import { useSession } from "../lib/session";
import { useScope } from "../lib/scope";
import { initials } from "../lib/souls";
import { STATUS_LABEL } from "../lib/souls";

// ---------- Toast ----------
/** Action facultative affichée dans le toast, par ex. « Annuler ». */
export type ToastAction = { label: string; fn: () => void };
const ToastCtx = createContext<(msg: string, action?: ToastAction) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ msg: string; action?: ToastAction } | null>(null);
  const timer = useRef<number>(0);
  const show = useCallback((m: string, action?: ToastAction) => {
    setT({ msg: m, action });
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setT(null), action ? 6000 : 2800);
  }, []);
  return <ToastCtx.Provider value={show}>{children}{t && (
    <div className="toast" role="status">
      <span>{t.msg}</span>
      {t.action && <button className="toast-undo" onClick={() => { t.action!.fn(); setT(null); }}>{t.action.label}</button>}
    </div>
  )}</ToastCtx.Provider>;
}
export const useToast = () => useContext(ToastCtx);

/** Longues listes : une page à la fois. La page revient au début quand `resetKey` change (recherche, filtre, tri). */
export function usePager<T>(list: T[], resetKey: string, size = 25) {
  const [state, setState] = useState({ key: resetKey, page: 0 });
  const pages = Math.max(1, Math.ceil(list.length / size));
  const page = Math.min(state.key === resetKey ? state.page : 0, pages - 1);
  const go = (p: number) => { setState({ key: resetKey, page: p }); window.scrollTo({ top: 0 }); };
  const pager = pages > 1 ? (
    <nav className="btnrow" aria-label="Pages" style={{ alignItems: "center" }}>
      <button className="btn ghost sm" disabled={page === 0} onClick={() => go(page - 1)}>Précédent</button>
      <span className="small" style={{ textAlign: "center", margin: 0 }}>{page * size + 1} à {Math.min(list.length, (page + 1) * size)} sur {list.length}</span>
      <button className="btn ghost sm" disabled={page === pages - 1} onClick={() => go(page + 1)}>Suivant</button>
    </nav>) : null;
  return { shown: list.slice(page * size, (page + 1) * size), pager };
}

/** Mini-courbe (sparkline) : des valeurs de 0 à 1, dessinées en dégradé, sans axe. */
export function Sparkline({ values, labels }: { values: number[]; labels?: string[] }) {
  const w = 240, h = 48, pad = 4;
  const n = values.length;
  if (n < 2) return null;
  const x = (i: number) => pad + (i * (w - 2 * pad)) / (n - 1);
  const y = (v: number) => h - pad - v * (h - 2 * pad);
  const line = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  const area = `${line} L${x(n - 1).toFixed(1)} ${h - pad} L${x(0).toFixed(1)} ${h - pad} Z`;
  return (
    <svg className="spark" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={labels ? `Tendance : ${values.map((v, i) => `${labels[i] ?? ""} ${Math.round(v * 100)}%`).join(", ")}` : "Tendance de présence"}>
      <defs>
        <linearGradient id="spark-g" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stopColor="#FEC604" /><stop offset="0.5" stopColor="#FE9B02" /><stop offset="1" stopColor="#FF7203" /></linearGradient>
        <linearGradient id="spark-f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#FE9B02" stopOpacity="0.22" /><stop offset="1" stopColor="#FE9B02" stopOpacity="0" /></linearGradient>
      </defs>
      <path d={area} fill="url(#spark-f)" />
      <path d={line} fill="none" stroke="url(#spark-g)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {values.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={i === n - 1 ? 3.2 : 1.6} fill={i === n - 1 ? "#FF7203" : "#FE9B02"} />)}
    </svg>
  );
}

// ---------- Feuille du bas ----------
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    addEventListener("keydown", k); return () => removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="scrim" onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="grab" />
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** En-tête violet de chaque écran : où je suis (famille, campus), notifications, profil, titre. */
export function Top({ title, sub, back, right, kicker }: { title: string; sub?: ReactNode; back?: boolean; right?: ReactNode; kicker?: ReactNode }) {
  const nav = useNavigate();
  const loc = useLocation();
  const { profile, myFamily, campus } = useSession();
  const { notifications, impact } = useScope();
  const unread = notifications.filter(n => !n.read).length;
  const admin = profile && (profile.role === "admin" || profile.role === "master" || profile.role === "pastor");
  const glob = profile?.role === "master" || profile?.role === "pastor";
  return (
    <header className="hd">
      <span className="hd-c1" aria-hidden="true" /><span className="hd-c2" aria-hidden="true" />
      <img className="hd-mk" src="/mark.png" alt="" />
      <div className="hd-bar">
        {back
          ? <button className="hd-btn" onClick={() => (history.length > 1 ? nav(-1) : nav("/"))} aria-label="Retour"><IBack /></button>
          : <span className="ctx">{admin ? <>{profile?.role === "master" ? "Super admin" : profile?.role === "pastor" ? "Pasteur principal" : "Leader"} · <b>{glob && loc.pathname === "/campus" ? "Tous les campus" : campus?.name ?? "Aucun campus"}</b></> : <><b>{profile?.role === "pilot" ? impact.find(f => f.id === profile.impactFamilyId)?.name ?? "Famille d'impact" : myFamily ? `Famille ${myFamily.name}` : "Sans famille"}</b>{campus ? ` · ${campus.name}` : ""}</>}</span>}
        <span className="hd-tools">
          {!title && right}
          {profile && profile.role !== "pilot" && <QuickSearch />}
          <Link to="/notifications" className="hd-btn" aria-label={`Notifications${unread ? `, ${unread} non lues` : ""}`}><IBell />{unread > 0 && <span className="hd-dot" />}</Link>
          {profile && <Link to="/profil" className="me" aria-label={profile.photo ? "Mon profil" : "Mon profil, ajouter ma photo"}>{profile.photo ? <img src={profile.photo} alt="" /> : <>{initials(profile.name)}<span className="me-add"><IPlus /></span></>}</Link>}
        </span>
      </div>
      {(title || kicker || sub) && <div className="hd-title">
        <div className="hd-row">
          <div className="hd-txt">{kicker && <small>{kicker}</small>}<h1>{title}</h1></div>
          {title && right && <div className="hd-act">{right}</div>}
        </div>
        {sub && <div className="sub">{sub}</div>}
      </div>}
    </header>
  );
}

/** Recherche globale, accessible depuis l'en-tête de tous les écrans : âmes, et pour les responsables aussi familles et ouvriers. */
function QuickSearch() {
  const nav = useNavigate();
  const { profile, families, familyName } = useSession();
  const { active, workers, workerName } = useScope();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) setTimeout(() => inputRef.current?.focus(), 60); }, [open]);
  const close = () => { setOpen(false); setQ(""); };
  const go = (to: string) => { close(); nav(to); };

  const admin = profile?.role === "admin" || profile?.role === "master" || profile?.role === "pastor";
  const isMaker = profile?.role === "maker";
  const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const term = norm(q.trim());
  const souls = term ? active.filter(s => norm(s.name + " " + s.phone + " " + s.neighborhood).includes(term)).slice(0, 8) : [];
  const fams = term && admin ? families.filter(f => norm(f.name).includes(term)).slice(0, 5) : [];
  const ws = term && !isMaker ? workers.filter(w => w.role === "maker" && norm(w.name).includes(term)).slice(0, 5) : [];
  const empty = term && !souls.length && !fams.length && !ws.length;

  return (
    <>
      <button className="hd-btn" aria-label="Rechercher" onClick={() => setOpen(true)}><ISearch /></button>
      {open && (
        <Sheet title="Rechercher" onClose={close}>
          <label className="search" style={{ marginBottom: 12 }}><ISearch /><input ref={inputRef} value={q} onChange={e => setQ(e.target.value)} placeholder="Un nom, un téléphone, un quartier, une famille…" aria-label="Rechercher" /></label>
          {!term && <p className="small" style={{ margin: "0 2px" }}>Tape pour chercher une âme{!isMaker ? ", une famille ou un faiseur" : ""} partout dans l'application.</p>}
          {empty && <div className="empty">Aucun résultat pour « {q.trim()} ».</div>}
          {souls.length > 0 && <>
            <div className="eyebrow" style={{ marginTop: 10 }}>Âmes</div>
            <div className="list">{souls.map(s => (
              <button className="row" key={s.id} onClick={() => go(`/ames/${s.id}`)}>
                <Avatar name={s.name} />
                <span className="main-col"><div className="name">{s.name}</div><div className="meta"><span className={"chip " + s.status.toLowerCase()}>{STATUS_LABEL[s.status]}</span>{!isMaker && <span>{workerName(s.makerId)}</span>}{admin && <span>· {familyName(s.familyId)}</span>}</div></span>
              </button>))}</div>
          </>}
          {fams.length > 0 && <>
            <div className="eyebrow" style={{ marginTop: 10 }}>Familles</div>
            <div className="list">{fams.map(f => (
              <button className="row" key={f.id} onClick={() => go(`/ames?famille=${f.id}`)}>
                <Avatar name={f.name} />
                <span className="main-col"><div className="name">Famille {f.name}</div><div className="meta">Voir ses âmes</div></span>
              </button>))}</div>
          </>}
          {ws.length > 0 && <>
            <div className="eyebrow" style={{ marginTop: 10 }}>Faiseurs</div>
            <div className="list">{ws.map(w => (
              <button className="row" key={w.id} onClick={() => go(`/ames?faiseur=${w.id}`)}>
                <Avatar name={w.name} photo={w.photo} person={w} />
                <span className="main-col"><div className="name">{w.name}</div><div className="meta">Voir ses âmes</div></span>
              </button>))}</div>
          </>}
        </Sheet>
      )}
    </>
  );
}

/** Note la robustesse d'un mot de passe, de 0 (vide) à 4 (fort). */
export function scorePassword(pw: string): number {
  if (!pw) return 0;
  let s = 0;
  if (pw.length >= 8) s++;
  if (pw.length >= 12) s++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) s++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) s++;
  else if (/\d/.test(pw) || /[^A-Za-z0-9]/.test(pw)) s += 0.5;
  return Math.min(4, Math.round(s));
}

/** Jauge de robustesse du mot de passe, aux couleurs de l'app. */
export function PasswordStrength({ value }: { value: string }) {
  if (!value) return null;
  const s = scorePassword(value);
  const label = value.length < 8 ? "Trop court (8 caractères minimum)" : s <= 1 ? "Faible" : s === 2 ? "Moyen" : s === 3 ? "Bon" : "Fort";
  const color = value.length < 8 || s <= 1 ? "var(--bad)" : s === 2 ? "var(--warn)" : "var(--ok)";
  return (
    <div className="pwmeter" aria-live="polite">
      <span className="pwmeter-track"><b style={{ width: `${Math.max(8, (Math.min(s, 4) / 4) * 100)}%`, background: color }} /></span>
      <span className="pwmeter-l" style={{ color }}>{label}</span>
    </div>
  );
}

/** Photo de la personne, ou ses initiales. Avec `person`, toucher la photo l'agrandit sans ouvrir la ligne. */
export function Avatar({ name, lg, photo, person }: { name: string; lg?: boolean; photo?: string | null; person?: UserProfile }) {
  const open = useContext(PhotoCtx);
  const cls = "av" + (lg ? " lg" : "");
  if (!photo) return <span className={cls} aria-hidden="true">{initials(name)}</span>;
  return (
    <span className={cls + (person ? " zoomable" : "")} aria-hidden="true"
      onClick={person && (e => { e.preventDefault(); e.stopPropagation(); open(person); })}>
      <img src={photo} alt="" />
    </span>
  );
}

// ---------- Photo agrandie ----------
const PhotoCtx = createContext<(w: UserProfile) => void>(() => {});
/** Une seule fenêtre pour toute l'app : elle ne vit pas dans la ligne touchée. */
export function PhotoProvider({ children }: { children: ReactNode }) {
  const [who, setWho] = useState<UserProfile | null>(null);
  const close = useCallback(() => setWho(null), []);
  return <PhotoCtx.Provider value={setWho}>{children}{who && <PhotoSheet w={who} onClose={close} />}</PhotoCtx.Provider>;
}
function PhotoSheet({ w, onClose }: { w: UserProfile; onClose: () => void }) {
  const { families } = useSession();
  const family = families.find(f => f.id === w.familyId);
  return (
    <Sheet title={w.name} onClose={onClose}>
      <p className="small" style={{ marginTop: 0 }}>{ROLE_LABEL[w.role]}{family ? ` · Famille ${family.name}` : ""}{w.phone ? ` · ${w.phone}` : ""}</p>
      <BigPhoto w={w} />
      <button className="btn ghost block" onClick={onClose}>Fermer</button>
    </Sheet>
  );
}
/** La vignette s'affiche tout de suite, puis la grande photo la remplace. */
export function BigPhoto({ w }: { w: UserProfile }) {
  const [full, setFull] = useState<string | null>(null);
  useEffect(() => {
    let on = true;
    setFull(null);
    if (w.photo) getDoc(doc(db, "photos", w.id)).then(s => { if (on) setFull((s.data()?.image as string) ?? null); }, () => {});
    return () => { on = false; };
  }, [w.id, w.photo]);
  return w.photo ? <img className="bigphoto" src={full ?? w.photo} alt={`Photo de ${w.name}`} /> : null;
}
export const Dots = ({ n, total }: { n: number; total: number }) => (
  <span className="dots" aria-label={`${n} étapes sur ${total}`}>{Array.from({ length: total }, (_, i) => <i key={i} className={i < n ? "on" : ""} />)}</span>
);
/** Écran de chargement : des lignes « squelettes » qui scintillent, le temps que les données arrivent. */
export const Loading = ({ label = "Chargement…", rows = 5 }: { label?: string; rows?: number }) => (
  <div className="skel-page" role="status" aria-busy="true">
    <span className="sr-only">{label}</span>
    {Array.from({ length: rows }, (_, i) => (
      <div className="skel-row" key={i} aria-hidden="true">
        <span className="skel-av" />
        <span className="skel-lines"><span className="skel-l skel-l1" /><span className="skel-l skel-l2" /></span>
      </div>
    ))}
  </div>
);
export const Logo = ({ width }: { width?: number }) => (
  <>
    <img className="light-only" src="/logo-color.png" alt="Disciply" style={{ width }} />
    <img className="dark-only" src="/logo-white.png" alt="Disciply" style={{ width }} />
  </>
);

/** Petite aide : affiche l'erreur Firebase en français. */
export function frError(e: unknown): string {
  const code = (e as { code?: string })?.code ?? "";
  const map: Record<string, string> = {
    "auth/invalid-credential": "E-mail ou mot de passe incorrect.",
    "auth/wrong-password": "E-mail ou mot de passe incorrect.",
    "auth/user-not-found": "Aucun compte avec cet e-mail.",
    "auth/invalid-email": "Cette adresse e-mail n'est pas valide.",
    "auth/email-already-in-use": "Un compte existe déjà avec cet e-mail. Connecte-toi à la place.",
    "auth/weak-password": "Le mot de passe doit faire au moins 8 caractères.",
    "auth/too-many-requests": "Trop d'essais. Réessaie dans quelques minutes.",
    "auth/network-request-failed": "Pas de connexion internet. Vérifie ton réseau.",
    "auth/operation-not-allowed": "La connexion par e-mail n'est pas activée dans Firebase (Authentication, Email/Password).",
    "auth/configuration-not-found": "Firebase Authentication n'est pas encore activé sur ce projet.",
    "auth/admin-restricted-operation": "La création de comptes est désactivée dans Firebase Authentication.",
    "auth/unauthorized-domain": "Ce site n'est pas autorisé dans Firebase Authentication (domaines autorisés).",
    "auth/api-key-not-valid.-please-pass-a-valid-api-key.": "La configuration Firebase du site n'est pas valide.",
    "permission-denied": "Tu n'as pas le droit de faire cette action.",
    "failed-precondition": "La base Firestore n'est pas prête. Vérifie qu'elle est bien créée.",
    "not-found": "La base Firestore est introuvable. Vérifie qu'elle est bien créée.",
    "unavailable": "Le serveur ne répond pas. Vérifie ta connexion et réessaie."
  };
  return map[code] ?? `Une erreur est survenue. Réessaie.${code ? ` (code : ${code})` : ""}`;
}

export async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
export async function shareText(text: string, toast: (m: string) => void) {
  if (navigator.share) { try { await navigator.share({ text }); return; } catch { return; } }
  toast((await copyText(text)) ? "Texte copié. Colle-le dans WhatsApp." : "Impossible de copier le texte.");
}
