import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useSession } from "../../lib/session";
import { useScope } from "../../lib/scope";
import { createFamily, updateFamily } from "../../lib/api";
import { groupLink } from "../../lib/souls";
import type { Family } from "../../lib/types";
import { Avatar, Sheet, Top, frError, useToast } from "../../components/ui";
import { IPlus } from "../../components/Icons";

export default function Families() {
  const { families, campusId } = useSession();
  const { workers, active, workerName } = useScope();
  const toast = useToast();
  const [edit, setEdit] = useState<Family | "new" | null>(null);
  const [name, setName] = useState("");
  const [shepherdId, setShepherdId] = useState("");
  const [group, setGroup] = useState("");
  const [busy, setBusy] = useState(false);

  const [params, setParams] = useSearchParams();
  useEffect(() => { const id = params.get("modifier"); const f = id && families.find(x => x.id === id); if (f) { open(f); setParams({}, { replace: true }); } }, [params, families]); // eslint-disable-line react-hooks/exhaustive-deps
  function open(f: Family | "new") { setEdit(f); setName(f === "new" ? "" : f.name); setShepherdId(f === "new" ? "" : f.shepherdId ?? ""); setGroup(f === "new" ? "" : f.whatsapp ?? ""); }
  async function save() {
    const whatsapp = group.trim() ? groupLink(group) : null;
    if (group.trim() && !whatsapp) return toast("Le lien du groupe doit commencer par https://chat.whatsapp.com/");
    setBusy(true);
    try {
      if (edit === "new") { const ref = await createFamily(campusId!, name.trim(), shepherdId || null); if (whatsapp) await updateFamily(ref.id, { whatsapp }); }
      else if (edit) await updateFamily(edit.id, { name: name.trim(), shepherdId: shepherdId || null, whatsapp });
      toast("Famille enregistrée"); setEdit(null);
    } catch (e) { toast(frError(e)); } finally { setBusy(false); }
  }
  const shepherds = workers.filter(w => w.role === "shepherd" && w.active && (edit === "new" || !edit || !w.familyId || w.familyId === edit.id));

  return (
    <div className="page">
      <Top title="Familles de disciples" sub={`${families.length} familles`} right={<button className="btn primary sm" style={{ flex: "none" }} onClick={() => open("new")}><IPlus />Nouvelle</button>} />
      <div className="list">{families.map(f => {
        const shepherd = workers.find(w => w.id === f.shepherdId);
        const makers = workers.filter(w => w.role === "maker" && w.familyId === f.id).length;
        return (
          <div key={f.id} className="row"><Avatar name={f.name} photo={shepherd?.photo} person={shepherd} /><Link to={`/familles/${f.id}`} className="main-col" style={{ textDecoration: "none", color: "inherit" }}>
             <div className="name">{f.name}</div>
              <div className="meta">Berger : {f.shepherdId ? workerName(f.shepherdId) : "à définir"} · {makers} faiseur{makers > 1 ? "s" : ""} · {active.filter(s => s.familyId === f.id).length} âmes</div></Link><button className="btn ghost sm" style={{ flex: "none" }} onClick={() => open(f)}>Modifier</button></div>);
      })}{families.length === 0 && <div className="empty">Crée la première famille, par exemple « Amour ».</div>}</div>
      <p className="small">Pour qu'un berger apparaisse ici, invite-le d'abord depuis Ouvriers avec le rôle Berger et sa famille.</p>
      {edit && (
        <Sheet title={edit === "new" ? "Nouvelle famille" : `Famille ${edit.name}`} onClose={() => setEdit(null)}>
          <div className="field"><label htmlFor="fn">Nom</label><input id="fn" value={name} onChange={e => setName(e.target.value)} placeholder="Ex. Amour" /></div>
          <div className="field"><label htmlFor="fs">Berger</label><select id="fs" value={shepherdId} onChange={e => setShepherdId(e.target.value)}>
            <option value="">À définir</option>{shepherds.map(w => <option key={w.id} value={w.id}>{w.name}</option>)}</select></div>
          <div className="field"><label htmlFor="fg">Lien du groupe WhatsApp (facultatif)</label><input id="fg" type="url" value={group} onChange={e => setGroup(e.target.value)} placeholder="https://chat.whatsapp.com/…" /><span className="hint">Dans WhatsApp : nom du groupe, « Inviter via un lien », « Copier le lien ».</span></div>
          <button className="btn primary block" disabled={busy || !name.trim()} onClick={save}>Enregistrer</button>
        </Sheet>)}
    </div>
  );
}
