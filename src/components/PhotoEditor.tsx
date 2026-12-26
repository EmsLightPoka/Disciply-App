import { useRef, useState, type ChangeEvent, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { removePhoto, savePhoto } from "../lib/api";
import { clampCrop, cropScale, loadImage, renderPhoto, type Crop } from "../lib/photo";
import type { UserProfile } from "../lib/types";
import { Avatar, Sheet, frError, useToast } from "./ui";
import { ICamera } from "./Icons";

const VIEW = 260;

/** Dans Profil : ma photo à côté de mon nom, avec l'ajout, le changement et le retrait. */
export default function PhotoEditor({ me, children }: { me: UserProfile; children: ReactNode }) {
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [busy, setBusy] = useState(false);

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try { setImg(await loadImage(file)); }
    catch { toast("Cette image ne peut pas être lue. Choisis une photo JPEG ou PNG."); }
  }
  async function run(action: () => Promise<void>, ok: string) {
    // Sans réseau, l'envoi resterait en attente : mieux vaut le dire tout de suite.
    if (!navigator.onLine) return toast("Pas de connexion internet. Réessaie quand le réseau revient.");
    setBusy(true);
    try { await action(); toast(ok); setImg(null); }
    catch (e) { toast(frError(e)); } finally { setBusy(false); }
  }

  return (
    <>
      <div className="photo-edit">
        <button className="photo-pick" onClick={() => input.current?.click()} disabled={busy} aria-label={me.photo ? "Changer ma photo" : "Ajouter ma photo"}>
          <Avatar name={me.name} photo={me.photo} lg />
          <span className="photo-cam"><ICamera /></span>
        </button>
        <div style={{ minWidth: 0 }}>{children}</div>
      </div>
      <div className="btnrow">
        <button className={"btn sm " + (me.photo ? "ghost" : "primary")} disabled={busy} onClick={() => input.current?.click()}>{me.photo ? "Changer ma photo" : "Ajouter ma photo"}</button>
        {me.photo && <button className="btn ghost sm" disabled={busy} onClick={() => run(() => removePhoto(me.id), "Photo retirée")}>Retirer</button>}
      </div>
      <p className="small" style={{ margin: "10px 0 0" }}>Mets une vraie photo de toi, visage bien visible, pas un texte ni un logo : elle aide les responsables à mettre un visage sur ton nom.</p>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={choose} />
      {img && <CropSheet img={img} busy={busy} onClose={() => { if (!busy) setImg(null); }}
        onSave={crop => run(() => savePhoto(me.id, renderPhoto(img, VIEW, crop)), "Photo enregistrée")} />}
    </>
  );
}

function CropSheet({ img, busy, onClose, onSave }: { img: HTMLImageElement; busy: boolean; onClose: () => void; onSave: (c: Crop) => void }) {
  const w = img.naturalWidth, h = img.naturalHeight;
  const [crop, setCrop] = useState<Crop>({ zoom: 1, x: 0, y: 0 });
  const drag = useRef<{ px: number; py: number } | null>(null);
  const move = (dx: number, dy: number) => setCrop(c => clampCrop(w, h, VIEW, { ...c, x: c.x + dx, y: c.y + dy }));
  const s = cropScale(w, h, VIEW, crop.zoom);

  function onMove(e: PointerEvent) {
    if (!drag.current) return;
    move(e.clientX - drag.current.px, e.clientY - drag.current.py);
    drag.current = { px: e.clientX, py: e.clientY };
  }
  return (
    <Sheet title="Cadrer ma photo" onClose={onClose}>
      <p className="small" style={{ marginTop: 0 }}>Glisse la photo pour centrer ton visage, puis zoome si besoin.</p>
      <div className="crop" style={{ width: VIEW, height: VIEW }} tabIndex={0} role="group" aria-label="Cadrage de la photo, flèches du clavier pour déplacer"
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { px: e.clientX, py: e.clientY }; }}
        onPointerMove={onMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}
        onKeyDown={e => {
          const d = ({ ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] } as Record<string, [number, number]>)[e.key];
          if (d) { e.preventDefault(); move(...d); }
        }}>
        <CropImage img={img} style={{ width: w * s, height: h * s, left: VIEW / 2 + crop.x - (w * s) / 2, top: VIEW / 2 + crop.y - (h * s) / 2 }} />
      </div>
      <label className="crop-zoom"><span>Zoom</span><input type="range" min={1} max={4} step={0.01} value={crop.zoom}
        onChange={e => { const zoom = Number(e.target.value); setCrop(c => clampCrop(w, h, VIEW, { zoom, x: c.x * zoom / c.zoom, y: c.y * zoom / c.zoom })); }} /></label>
      <button className="btn primary block" disabled={busy} onClick={() => onSave(crop)}>{busy ? "Enregistrement…" : "Utiliser cette photo"}</button>
    </Sheet>
  );
}

/** L'image déjà décodée, dessinée une fois : son adresse temporaire a été libérée. */
function CropImage({ img, style }: { img: HTMLImageElement; style: CSSProperties }) {
  const draw = (cv: HTMLCanvasElement | null) => {
    if (!cv || cv.dataset.done) return;
    // 1 200 px suffisent pour l'aperçu ; la photo finale part de l'image d'origine.
    const k = Math.min(1, 1200 / Math.max(img.naturalWidth, img.naturalHeight));
    cv.width = Math.max(1, Math.round(img.naturalWidth * k)); cv.height = Math.max(1, Math.round(img.naturalHeight * k));
    cv.getContext("2d")!.drawImage(img, 0, 0, cv.width, cv.height);
    cv.dataset.done = "1";
  };
  return <canvas ref={draw} style={style} />;
}
