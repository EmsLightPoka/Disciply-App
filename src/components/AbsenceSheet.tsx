import { useRef, useState } from "react";
import { useSession } from "../lib/session";
import { givenReason } from "../lib/souls";
import { Sheet } from "./ui";

/** Noter « absent » demande toujours la raison : un motif proposé, ou un texte libre. La raison part dans le rapport. */
export default function AbsenceSheet({ name, reason, onSave, onClose }: { name: string; reason?: string | null; onSave: (reason: string) => void; onClose: () => void }) {
  const { settings } = useSession();
  const [text, setText] = useState(givenReason(reason) ?? "");
  const ref = useRef<HTMLTextAreaElement>(null);
  const first = name.split(" ")[0];
  const save = (r: string) => { onSave(r); onClose(); };
  return (
    <Sheet title={`Pourquoi ${first} est absent(e) ?`} onClose={onClose}>
      <p className="small" style={{ marginTop: 0 }}>La raison est obligatoire. Elle apparaît directement dans le rapport.</p>
      <div className="field"><label htmlFor="abs-r">Raison de l'absence</label><textarea id="abs-r" ref={ref} value={text} onChange={e => setText(e.target.value)} placeholder="Ex. Malade depuis vendredi, je l'appelle ce soir" /></div>
      <button className="btn primary block" disabled={!givenReason(text)} onClick={() => save(text.trim())}>Enregistrer l'absence</button>
      <p className="small" style={{ margin: "14px 0 8px" }}>Ou choisis un motif :</p>
      <div className="checks">{settings.absenceReasons.filter(r => givenReason(r)).map(r => <button key={r} onClick={() => save(r)}>{r}</button>)}</div>
    </Sheet>);
}
