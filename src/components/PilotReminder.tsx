import { Link } from "react-router-dom";
import { doc } from "firebase/firestore";
import { db } from "../lib/firebase";
import { useDocument } from "../lib/hooks";
import { useSession } from "../lib/session";
import { useScope } from "../lib/scope";
import { dueDay, impactReportId, lastMeetings, reportState } from "../lib/impact";
import type { ImpactReport } from "../lib/types";

/** Pour un faiseur ou un berger qui pilote aussi une famille d'impact : où en est son rapport. */
export default function PilotReminder() {
  const { profile } = useSession();
  const { impact } = useScope();
  const fi = impact.find(f => f.id === profile?.impactFamilyId);
  const date = fi ? lastMeetings(fi.kind, 1)[0] : "";
  const r = useDocument<ImpactReport>(fi ? doc(db, "impactReports", impactReportId(date, fi.id)) : null, [fi?.id, date]);
  if (!fi) return null;
  const st = reportState(r.data, date);
  return (
    <Link to="/ma-fi" className="row" style={{ marginTop: 12 }}>
      <span className="main-col"><div className="name">{fi.name}</div><div className="meta">Ma famille d'impact · rapport à valider chaque {dueDay(fi.kind)}</div></span>
      {!r.loading && <span className={"chip " + (st === "done" ? "ok" : st === "late" ? "bad" : "warn")}>{st === "done" ? "Rapport validé" : st === "late" ? "En retard" : st === "due" ? "À valider aujourd'hui" : "Rencontre aujourd'hui"}</span>}
    </Link>);
}
