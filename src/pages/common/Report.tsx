import { useMemo, useState } from "react";
import { useSession } from "../../lib/session";
import { useScope } from "../../lib/scope";
import { currentSunday, fullDate, lastSundays, shortDate } from "../../lib/dates";
import { genderText, serviceReport, signed, type Count } from "../../lib/services";
import { isCampusAdmin } from "../../lib/types";
import { Top, shareText, useToast } from "../../components/ui";
import { ICheck, IShare, ISpark, IUser, IUsers } from "../../components/Icons";

const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

/** Rapport du dimanche : nouvelles âmes par culte et présence des âmes suivies. */
export default function Report() {
  const { profile, settings, myFamily, campus, familyName } = useSession();
  const { souls, active, attendance, services } = useScope();
  const toast = useToast();
  const [date, setDate] = useState(currentSunday());

  const r = useMemo(() => serviceReport(souls, date, settings.services, [...new Set(souls.map(s => s.arrivalDate))].filter(d => new Date(d + "T00:00:00").getDay() === 0)), [souls, date, settings.services]);
  const pointed = active.filter(s => attendance.get(s.id)?.get(date));
  const present = pointed.filter(s => attendance.get(s.id)!.get(date)!.present).length;
  const serving = (sv: string) => services.filter(x => x.date === date && x.slot === sv).map(x => familyName(x.familyId)).join(", ");

  const scopeName = isCampusAdmin(profile!.role) ? (campus?.name ? (/^campus/i.test(campus.name) ? campus.name : `Campus ${campus.name}`) : settings.churchName) : myFamily ? `Famille ${myFamily.name}` : "";
  const t = r.total;
  const share = (c: Count) => (c.n ? `${pct(c.h, c.n)} % H, ${pct(c.f, c.n)} % F` : "");
  const text = [
    `*Rapport du dimanche ${fullDate(date)}*`, scopeName, "",
    ...r.lines.flatMap(x => [
      `*${x.sv}*${serving(x.sv) ? ` (famille ${serving(x.sv)})` : ""}`,
      `• NC : ${x.nc.n} (${genderText(x.nc)})`, `• NA : ${x.na.n} (${genderText(x.na)})`,
      `• Total : ${x.total.n}${x.total.n ? ` (${share(x.total)})` : ""}`, ""]),
    "*Total du jour*",
    `${t.nc.n} nouveau${t.nc.n > 1 ? "x" : ""} converti${t.nc.n > 1 ? "s" : ""}, ${t.na.n} ${t.na.n > 1 ? "nouveaux" : "nouvel"} arrivant${t.na.n > 1 ? "s" : ""}, soit ${t.total.n} (${genderText(t.total)})`,
    ...(r.prev ? [`Par rapport au ${fullDate(r.prev.date)} : ${signed(t.total.n - r.prev.total.n)}`] : []),
    `Confiées à un faiseur : ${t.assigned} sur ${t.total.n} · Contactées : ${t.contacted} sur ${t.total.n}`, "",
    `Âmes suivies présentes : ${present} sur ${pointed.length} pointées${pointed.length ? ` (${pct(present, pointed.length)} %)` : ""}`,
    `Âmes en suivi : ${active.length}`
  ].join("\n");
  const cells = (c: Count) => <><td><b>{c.n}</b></td><td>{c.h}</td><td>{c.f}</td></>;

  return (
    <div className="page wide">
      <Top title="Chiffres du dimanche" sub={scopeName} />
      <div className="filters">{lastSundays(12).reverse().map(d => <button key={d} aria-pressed={d === date} onClick={() => setDate(d)}>{fullDate(d).replace(/ \d{4}$/, "")}</button>)}</div>
      <div className="grid2 grid4" style={{ marginTop: 8 }}>
        <div className="stat"><div className="ic"><ISpark /></div><div className="v">{t.nc.n}</div><div className="l">nouveaux convertis{r.prev ? ` (${signed(t.nc.n - r.prev.nc.n)})` : ""}</div></div>
        <div className="stat"><div className="ic"><IUser /></div><div className="v">{t.na.n}</div><div className="l">nouveaux arrivants{r.prev ? ` (${signed(t.na.n - r.prev.na.n)})` : ""}</div></div>
        <div className="stat"><div className="ic"><ICheck /></div><div className="v">{pointed.length ? `${pct(present, pointed.length)} %` : "—"}</div><div className="l">présence des âmes suivies</div></div>
        <div className="stat"><div className="ic"><IUsers /></div><div className="v">{active.length}</div><div className="l">âmes en suivi</div></div>
      </div>
      {r.prev && <p className="small">Entre parenthèses : l'écart avec le {fullDate(r.prev.date)}, dernier dimanche avec des arrivées ({r.prev.total.n} au total).</p>}

      <div className="eyebrow">Par culte</div>
      <div className="tablewrap"><table className="t">
        <thead><tr><th>Culte</th><th>NC</th><th>H</th><th>F</th><th>NA</th><th>H</th><th>F</th><th>Total</th></tr></thead>
        <tbody>{[...r.lines, t].map((x, i) => <tr key={x.sv}><td>{i === r.lines.length ? <b>{x.sv}</b> : x.sv}{serving(x.sv) && <div className="small" style={{ margin: 0 }}>Famille {serving(x.sv)}</div>}</td>{cells(x.nc)}{cells(x.na)}<td><b>{x.total.n}</b></td></tr>)}</tbody>
      </table></div>
      {t.total.n > 0 && <p className="small">{share(t.total)}{t.total.x ? `, ${t.total.x} sans sexe précisé` : ""}.</p>}

      {t.total.n > 0 && <>
        <div className="eyebrow">Prise en charge des âmes du {shortDate(date)}</div>
        <div className="list">{[["Confiées", t.assigned], ["Contactées", t.contacted]].map(([l, n]) => (
          <div className="bar" key={l}><span className="lbl">{l}</span><span className="track"><b style={{ width: `${pct(Number(n), t.total.n)}%` }} /></span><span className="pct">{n}/{t.total.n}</span></div>))}</div>
      </>}
      <p className="small">NC : nouveau converti. NA : nouvel arrivant. Les âmes sont comptées selon leur date d'arrivée.</p>
      <div className="eyebrow">Texte à partager</div>
      <div className="card" style={{ whiteSpace: "pre-line", fontSize: 14, fontVariantNumeric: "tabular-nums" }}>{text}</div>
      <div className="btnrow"><button className="btn primary" onClick={() => shareText(text, toast)}><IShare />Partager sur WhatsApp</button></div>
    </div>
  );
}
