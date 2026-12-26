import { useState } from "react";
import { useSession } from "../lib/session";
import { useScope } from "../lib/scope";
import { reinstateTo, type ReinstateTo } from "../lib/api";
import type { Soul } from "../lib/types";
import { Sheet, frError, useToast } from "./ui";

/** Réintégration d'une âme archivée : même faiseur, autre faiseur de la famille, autre famille, ou « À attribuer ». */
export default function ReinstateSheet({ soul, onClose, onFamilyChange }: { soul: Soul; onClose: () => void; onFamilyChange: () => void }) {
  const { profile, families, familyName, settings } = useSession();
  const { workers, active } = useScope();
  const toast = useToast();
  const [step, setStep] = useState<"choice" | "maker" | "family">("choice");
  const [busy, setBusy] = useState(false);
  const first = soul.name.split(" ")[0];
  const makers = workers.filter(w => (w.role === "maker" || w.role === "assistant") && w.active && w.familyId === soul.familyId);
  const before = makers.find(w => w.id === soul.makerId);
  const others = makers.filter(w => w.id !== before?.id).sort((a, b) => Number(b.gender === soul.gender) - Number(a.gender === soul.gender) || a.name.localeCompare(b.name, "fr"));
  const load = (id: string) => active.filter(s => s.makerId === id).length;

  async function go(to: ReinstateTo) {
    setBusy(true);
    try {
      await reinstateTo(profile!, soul, to);
      toast(to.kind === "family" ? `${first} rejoint la famille ${to.name}` : to.kind === "pool" ? `${first} est dans « À attribuer »` : `${first} est de nouveau suivie par ${to.maker.name}`);
      onClose();
      if (to.kind === "family") onFamilyChange();
    } catch (e) { toast(frError(e)); } finally { setBusy(false); }
  }

  return (
    <Sheet title={step === "choice" ? `Qui va suivre ${first} ?` : step === "maker" ? "Choisir un autre faiseur" : "Choisir la famille d'accueil"} onClose={onClose}>
      <div className="opts">
        {step === "choice" && <>
          {before && <button disabled={busy} onClick={() => go({ kind: "same", maker: before })}>Le même faiseur<span className="small">{before.name}</span></button>}
          {others.length > 0 && <button disabled={busy} onClick={() => setStep("maker")}>Un autre faiseur<span className="small">Famille {familyName(soul.familyId)}</span></button>}
          {families.length > 1 && <button disabled={busy} onClick={() => setStep("family")}>Une autre famille</button>}
          <button disabled={busy} onClick={() => go({ kind: "pool" })}>Décider plus tard<span className="small">À attribuer</span></button>
        </>}
        {step === "maker" && others.map(w => <button key={w.id} disabled={busy} onClick={() => go({ kind: "other", maker: w })}>{w.name}
          <span className={load(w.id) >= settings.maxSouls ? "chip warn" : "small"}>{w.gender && w.gender !== soul.gender ? `${w.gender === "F" ? "Femme" : "Homme"} · ` : ""}{load(w.id)} âme{load(w.id) > 1 ? "s" : ""}</span></button>)}
        {step === "family" && families.filter(f => f.id !== soul.familyId).map(f => <button key={f.id} disabled={busy} onClick={() => go({ kind: "family", id: f.id, name: f.name })}>{f.name}</button>)}
      </div>
      {step === "family" && <p className="small">Le berger de la famille d'accueil choisira son faiseur.</p>}
      {step !== "choice" && <div className="btnrow"><button className="btn ghost" disabled={busy} onClick={() => setStep("choice")}>Retour</button></div>}
    </Sheet>
  );
}
