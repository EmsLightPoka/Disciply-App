import { useEffect, useState } from "react";
import { ICloud, ICheck } from "./Icons";

/**
 * Bandeau d'état du réseau.
 * - Hors ligne : rappelle que le pointage et les saisies partiront au retour de la connexion (cache Firestore).
 * - De retour en ligne : court message « synchronisé », puis il disparaît.
 */
export default function OfflineBar() {
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [justBack, setJustBack] = useState(false);

  useEffect(() => {
    const goOffline = () => { setOnline(false); setJustBack(false); };
    const goOnline = () => {
      setOnline(true);
      setJustBack(true);
      window.setTimeout(() => setJustBack(false), 3000);
    };
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => { window.removeEventListener("offline", goOffline); window.removeEventListener("online", goOnline); };
  }, []);

  if (online && !justBack) return null;

  return online
    ? <div className="netbar on" role="status"><ICheck />De retour en ligne — tout est synchronisé</div>
    : <div className="netbar off" role="status"><ICloud />Hors ligne — tes saisies partiront au retour du réseau</div>;
}
