import { useEffect, useState } from "react";
import { Sheet } from "./ui";
import { IDownload, IShareUp, IPlusBox } from "./Icons";

/**
 * Bannière « Installer l'application », proposée au démarrage.
 * - Android / Chrome / Edge : bouton « Installer » qui ouvre l'invite native (événement beforeinstallprompt).
 * - iPhone / iPad (Safari) : pas d'invite native, on explique « Partager » puis « Sur l'écran d'accueil ».
 * Masquée si l'app est déjà installée, et rappelée au plus tôt 14 jours après un refus.
 */

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const DISMISS_KEY = "disciply-install-dismissed";
const SNOOZE_DAYS = 14;

function isStandalone(): boolean {
  return window.matchMedia("(display-mode: standalone)").matches
    || (navigator as { standalone?: boolean }).standalone === true;
}

function isIOS(): boolean {
  const ua = navigator.userAgent;
  const iDevice = /iphone|ipad|ipod/i.test(ua);
  // iPadOS se présente comme un Mac : on le repère au tactile.
  const iPadOS = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
  return iDevice || iPadOS;
}

function snoozed(): boolean {
  try {
    const v = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return v > 0 && Date.now() - v < SNOOZE_DAYS * 864e5;
  } catch { return false; }
}

export default function InstallPrompt() {
  const [deferred, setDeferred] = useState<BIPEvent | null>(null);
  const [show, setShow] = useState(false);
  const [iosHelp, setIosHelp] = useState(false);
  const ios = isIOS();

  useEffect(() => {
    if (isStandalone() || snoozed()) return;

    const onBIP = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BIPEvent);
      setShow(true);
    };
    const onInstalled = () => {
      setShow(false);
      setDeferred(null);
      try { localStorage.removeItem(DISMISS_KEY); } catch { /* vide */ }
    };
    window.addEventListener("beforeinstallprompt", onBIP);
    window.addEventListener("appinstalled", onInstalled);

    // iPhone / iPad : aucun événement natif, on affiche l'aide après un court instant.
    let t = 0;
    if (ios) t = window.setTimeout(() => { if (!isStandalone()) setShow(true); }, 1200);

    return () => {
      window.removeEventListener("beforeinstallprompt", onBIP);
      window.removeEventListener("appinstalled", onInstalled);
      if (t) clearTimeout(t);
    };
  }, [ios]);

  if (!show) return null;

  const dismiss = () => {
    setShow(false);
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* vide */ }
  };

  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice.catch(() => {});
    setDeferred(null);
    setShow(false);
  };

  return (
    <>
      <div className="install" role="region" aria-label="Installer l'application">
        <span className="ic" aria-hidden="true"><IDownload /></span>
        <span className="tx">
          <b>Installer Disciply</b>
          <span>{ios ? "Ajoute l'app à ton écran d'accueil pour l'ouvrir en un clic." : "Ouvre l'app en un clic depuis ton écran d'accueil, même hors connexion."}</span>
        </span>
        {ios
          ? <button className="btn primary sm" onClick={() => setIosHelp(true)}>Comment faire</button>
          : <button className="btn primary sm" onClick={install}>Installer</button>}
        <button className="x" onClick={dismiss} aria-label="Plus tard">✕</button>
      </div>

      {iosHelp && (
        <Sheet title="Installer sur iPhone ou iPad" onClose={() => setIosHelp(false)}>
          <p className="small" style={{ marginTop: 0 }}>Depuis Safari, en trois étapes :</p>
          <ol className="install-steps">
            <li><span className="n">1</span><span>Appuie sur le bouton <b>Partager</b> <IShareUp aria-label="Partager" /> en bas de l'écran.</span></li>
            <li><span className="n">2</span><span>Choisis <b>« Sur l'écran d'accueil »</b> <IPlusBox aria-label="Sur l'écran d'accueil" />.</span></li>
            <li><span className="n">3</span><span>Appuie sur <b>Ajouter</b>. L'icône Disciply apparaît sur ton écran d'accueil.</span></li>
          </ol>
          <button className="btn primary block" onClick={() => setIosHelp(false)}>J'ai compris</button>
        </Sheet>
      )}
    </>
  );
}
