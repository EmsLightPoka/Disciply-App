import { Link } from "react-router-dom";
import { useSession } from "../../lib/session";
import { useScope } from "../../lib/scope";
import { cap, currentSunday, longDate, nextSunday, today } from "../../lib/dates";
import { LIFE_LABEL, dayMonth, daysUntilBirthday, lifeToMark, nextStep, stepCount, telHref, toConfirmPresence, toFollowUp } from "../../lib/souls";
import type { LifeEvent, LifeEventKind } from "../../lib/types";
import { waLink } from "../../lib/invite";
import { logContact } from "../../lib/api";
import { Avatar, Dots, Loading, Top, frError, useToast } from "../../components/ui";
import { ICal, IChat, IPhone, IPlus } from "../../components/Icons";
import PilotReminder from "../../components/PilotReminder";
import { StatTiles, useMyFamilyStats } from "../../components/FamilyView";

export default function Today() {
  const { profile, settings, myFamily } = useSession();
  const famStats = useMyFamilyStats(profile?.familyId);
  const { active, attendance, streak, loading, openServices } = useScope();
  const toast = useToast();
  if (loading) return <Loading />;

  const confirm = (soulId: string, come: boolean) => logContact(profile!, soulId, true, "", come).catch(e => toast(frError(e)));
  const weekday = new Date().getDay();
  const isSunday = weekday === 0;
  const sunday = isSunday ? today() : nextSunday();
  const lastSunday = currentSunday();
  const toPoint = isSunday ? active.filter(s => !attendance.get(s.id)?.get(sunday)).length : active.length;
  const alerts = active.filter(s => streak(s.id) >= settings.absenceThreshold).sort((a, b) => streak(b.id) - streak(a.id));
  const followUp = active.filter(toFollowUp);
  const toConfirm = (weekday === 5 || weekday === 6) ? active.filter(toConfirmPresence) : [];
  const birthdays = active.filter(s => { const d = daysUntilBirthday(s.birthday); return d != null && d <= 7 && !s.noContact && s.state !== "exited"; })
    .sort((a, b) => (daysUntilBirthday(a.birthday)! - daysUntilBirthday(b.birthday)!));
  const wish = (s: typeof active[number]) => `Joyeux anniversaire ${s.name.split(" ")[0]} ! 🎉 Que Dieu te comble aujourd'hui. On pense à toi. 🙏`;
  const lifeNews = active.map(s => ({ s, e: lifeToMark(s) })).filter((x): x is { s: typeof active[number]; e: LifeEvent } => x.e !== null);
  const newsMsg = (s: typeof active[number], k: LifeEventKind) => { const n = s.name.split(" ")[0];
    return k === "naissance" ? `Félicitations ${n} pour l'heureux événement ! 🎉 On se réjouit avec toi. 🙏`
      : k === "mariage" ? `Félicitations ${n} pour ton mariage ! 🎉 Que Dieu bénisse votre foyer. 🙏`
      : k === "deuil" ? `${n}, je pense fort à toi en ces moments difficiles. On est à tes côtés. 🙏`
      : k === "maladie" ? `${n}, je prends de tes nouvelles. On prie pour toi et on est là si tu as besoin. 🙏`
      : `${n}, je pense à toi aujourd'hui. Que Dieu te garde. 🙏`; };
  const absentLast = active.filter(s => attendance.get(s.id)?.get(lastSunday)?.present === false && streak(s.id) < settings.absenceThreshold);
  const toValidate = active.filter(s => { const n = stepCount(s, settings); return n > 0 && n < settings.steps.length; }).slice(0, 4);
  const first = profile?.name.split(" ")[0] ?? "";

  return (
    <div className="page">
      <Top kicker={cap(longDate(today()))} title={`Bonjour ${first}`} sub={<p className="verse">«&nbsp;Allez, faites de toutes les nations des disciples.&nbsp;»<cite>Matthieu 28.19</cite></p>} />

      <div className="card today">
        <div className="ico-g"><ICal /></div>
        <span className="small">{isSunday ? "Aujourd'hui, " : "Prochain culte : "}{longDate(sunday)}</span>
        <span className="big">{active.length === 0 ? "Aucune âme confiée pour l'instant" : toPoint ? `${toPoint} âme${toPoint > 1 ? "s" : ""} à pointer` : "Pointage terminé"}</span>
        {active.length > 0 && <Link to="/dimanche" className="btn grad" style={{ alignSelf: "flex-start" }}>{isSunday && toPoint ? "Commencer le pointage" : "Ouvrir le pointage"}</Link>}
      </div>

      {new Date().getDay() === 6 ? <div className="hero" style={{ marginTop: 12 }}>
        <span className="big">C'est samedi : invite tes âmes au culte de demain</span>
        <span className="small">Un message WhatsApp ou SMS, avec le billet d'invitation en image.</span>
        <Link to="/invitations" className="btn grad" style={{ alignSelf: "flex-start" }}>Envoyer les invitations</Link>
      </div> : <Link to="/invitations" className="row" style={{ marginTop: 12 }}><span className="main-col"><div className="name">Invitations au culte</div><div className="meta">À envoyer chaque samedi matin</div></span><span aria-hidden="true">›</span></Link>}

      <PilotReminder />
      <Link to="/familles-impact" className="row" style={{ marginTop: 12 }}><span className="main-col"><div className="name">Familles d'impact</div><div className="meta">{active.filter(s => s.impactFamilyId).length} de tes {active.length} âmes rattachées</div></span><span aria-hidden="true">›</span></Link>

      {toConfirm.length > 0 && <>
        <div className="eyebrow">📞 Confirmer les présences {isSunday ? "" : "avant le culte"}</div>
        <div className="card" style={{ padding: "6px 16px" }}>
          <p className="small" style={{ margin: "8px 2px" }}>Appelle chaque âme pas encore confirmée, puis coche si elle vient. C'est repris dans ton rapport (au plus tard samedi soir).</p>
        </div>
        <div className="list">{toConfirm.map(s => (
          <div className="row" key={s.id} style={{ flexWrap: "wrap" }}>
            <Avatar name={s.name} />
            <Link to={`/ames/${s.id}`} className="main-col" style={{ textDecoration: "none", color: "inherit" }}>
              <div className="name">{s.name}</div>
              <div className="meta">{s.lastContact ? (s.lastContact.answered ? "a répondu, présence à confirmer" : "pas encore répondu") : "pas encore appelée"}</div>
            </Link>
            {s.phone && <a className="iconbtn call" href={telHref(s.phone)} aria-label={`Appeler ${s.name}`}><IPhone /></a>}
            {s.phone && <a className="iconbtn" href={waLink(s.phone, "")} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${s.name}`}><IChat /></a>}
            <div className="btnrow" style={{ margin: 0, flex: "1 1 100%", justifyContent: "flex-end" }}>
              <button className="btn primary sm" onClick={() => confirm(s.id, true)}>Vient</button>
              <button className="btn ghost sm" onClick={() => confirm(s.id, false)}>Ne vient pas</button>
            </div>
          </div>))}
        </div>
      </>}

      {famStats && <>
        <div className="eyebrow">Ma famille{myFamily ? ` · ${myFamily.name}` : ""}</div>
        <StatTiles s={famStats} />
      </>}

      {openServices.length > 0 && (
        <div className="card" style={{ marginTop: 12 }}>
          <div className="eyebrow" style={{ marginTop: 0 }}>Ta famille est de service</div>
          <p style={{ margin: "0 0 10px" }}>{openServices.map(o => o.slot).join(", ")} : enregistre les nouveaux convertis et nouveaux arrivants d'aujourd'hui.</p>
          <Link to="/ames/nouvelle" className="btn primary">Enregistrer une âme</Link>
        </div>)}

      {alerts.length > 0 && <>
        <div className="eyebrow">À appeler en priorité</div>
        <div className="list">{alerts.map(s => (
          <div className="row" key={s.id}>
            <Avatar name={s.name} />
            <Link to={`/ames/${s.id}`} className="main-col" style={{ textDecoration: "none", color: "inherit" }}>
              <div className="name">{s.name}</div>
              <div className="meta"><span className={"chip " + (streak(s.id) >= settings.absenceThreshold + 2 ? "bad" : "warn")}>{streak(s.id)} absences de suite</span></div>
            </Link>
            {s.phone && <a className="iconbtn call" href={telHref(s.phone)} aria-label={`Appeler ${s.name}`}><IPhone /></a>}
          </div>))}
        </div>
      </>}

      {birthdays.length > 0 && <>
        <div className="eyebrow">🎂 Anniversaires à venir</div>
        <div className="list">{birthdays.map(s => { const d = daysUntilBirthday(s.birthday)!; return (
          <div className="row" key={s.id}>
            <Avatar name={s.name} />
            <Link to={`/ames/${s.id}`} className="main-col" style={{ textDecoration: "none", color: "inherit" }}>
              <div className="name">{s.name}</div>
              <div className="meta">{d === 0 ? "Aujourd'hui" : d === 1 ? "Demain" : `Dans ${d} jours`} · {dayMonth(s.birthday)}</div>
            </Link>
            {s.phone && <a className="iconbtn" href={waLink(s.phone, wish(s))} target="_blank" rel="noreferrer" aria-label={`Souhaiter à ${s.name}`}><IChat /></a>}
          </div>); })}
        </div>
      </>}

      {lifeNews.length > 0 && <>
        <div className="eyebrow">💛 Prendre des nouvelles</div>
        <div className="list">{lifeNews.map(({ s, e }) => (
          <div className="row" key={s.id}>
            <Avatar name={s.name} />
            <Link to={`/ames/${s.id}`} className="main-col" style={{ textDecoration: "none", color: "inherit" }}>
              <div className="name">{s.name}</div>
              <div className="meta">{LIFE_LABEL[e.kind]}{e.note ? ` · ${e.note}` : ""} · {e.date.split("-").reverse().join("/")}</div>
            </Link>
            {s.phone && <a className="iconbtn" href={waLink(s.phone, newsMsg(s, e.kind))} target="_blank" rel="noreferrer" aria-label={`Message à ${s.name}`}><IChat /></a>}
          </div>))}
        </div>
      </>}

      {followUp.length > 0 && <>
        <div className="eyebrow">À appeler (nouvelles âmes)</div>
        <div className="list">{followUp.map(s => (
          <div className="row" key={s.id}>
            <Avatar name={s.name} />
            <Link to={`/ames/${s.id}`} className="main-col" style={{ textDecoration: "none", color: "inherit" }}>
              <div className="name">{s.name}</div>
              <div className="meta">Reçue le {s.arrivalDate.split("-").reverse().join("/")} · appelle-la dans les premiers jours</div>
            </Link>
            {s.phone && <a className="iconbtn call" href={telHref(s.phone)} aria-label={`Appeler ${s.name}`}><IPhone /></a>}
            {s.phone && <a className="iconbtn" href={waLink(s.phone, "")} target="_blank" rel="noreferrer" aria-label={`WhatsApp ${s.name}`}><IChat /></a>}
          </div>))}
        </div>
      </>}

      {absentLast.length > 0 && <>
        <div className="eyebrow">{lastSunday === today() ? "Absents aujourd'hui" : "Absents dimanche dernier"}</div>
        <div className="list">{absentLast.map(s => (
          <Link className="row" key={s.id} to={`/ames/${s.id}`}><Avatar name={s.name} />
            <span className="main-col"><div className="name">{s.name}</div><div className="meta">{attendance.get(s.id)?.get(lastSunday)?.reason ?? "Raison à préciser"}</div></span></Link>))}
        </div>
      </>}

      {toValidate.length > 0 && <>
        <div className="eyebrow">Prochaine étape <Link to="/ames">Toutes mes âmes</Link></div>
        <div className="list">{toValidate.map(s => (
          <Link className="row" key={s.id} to={`/ames/${s.id}`}><Avatar name={s.name} />
            <span className="main-col"><div className="name">{s.name}</div><div className="meta">Étape suivante : {nextStep(s, settings)?.label}</div></span>
            <Dots n={stepCount(s, settings)} total={settings.steps.length} /></Link>))}
        </div>
      </>}

      {active.length === 0 && <div className="card empty" style={{ marginTop: 16 }}>Ton berger ou son assistant t'attribuera des âmes. Quand ta famille est de service, tu peux enregistrer les nouvelles âmes du jour jusqu'à minuit.</div>}
      {openServices.length > 0 && <Link to="/ames/nouvelle" className="fab" aria-label="Enregistrer une nouvelle âme"><IPlus /></Link>}
    </div>
  );
}
