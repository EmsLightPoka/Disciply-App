import type { ReactNode } from "react";
import { Link, NavLink } from "react-router-dom";
import { useSession } from "../lib/session";
import { useScope } from "../lib/scope";
import { ROLE_LABEL, type Role, type UserProfile } from "../lib/types";
import { Logo } from "./ui";
import { IArchive, IBell, ICal, IChart, IChurch, IGear, IGlobe, IHome, IInbox, IReport, ISchedule, IPlus, IMenu, ISpark, IUser, IUsers, IWorker } from "./Icons";

type Item = [to: string, label: string, icon: ReactNode, mobile: boolean, short?: string];

const leaderNav: Item[] = [
  ["/famille", "Famille", <IHome />, true],
  ["/dimanche", "Dimanche", <ICal />, true],
  ["/a-attribuer", "À attribuer", <IInbox />, false],
  ["/ames", "Âmes", <IUsers />, false],
  ["/rapports", "Rapports", <IReport />, true],
  ["/equipe", "Équipe", <IWorker />, false],
  ["/familles-impact", "Familles d'impact", <IHome />, false],
  ["/invitations", "Invitations au culte", <IBell />, false],
  ["/programme", "Programme", <ISchedule />, false],
  ["/inviteurs", "Qui invite ?", <ISpark />, false],
  ["/archives", "Archives", <IArchive />, false]
];
const adminNav: Item[] = [
  ["/eglise", "Campus", <IChurch />, true],
  ["/vue-ensemble", "Vue d'ensemble", <IChart />, false],
  ["/programme", "Programme", <ISchedule />, true],
  ["/familles", "Familles", <IChart />, false],
  ["/familles-impact", "Familles d'impact", <IHome />, false],
  ["/equipe", "Ouvriers", <IWorker />, false],
  ["/ames", "Âmes", <IUsers />, false],
  ["/a-attribuer", "À attribuer", <IInbox />, false],
  ["/rapports", "Rapports", <IReport />, true],
  ["/rapport-dimanche", "Chiffres du dimanche", <ICal />, false],
  ["/inviteurs", "Qui invite ?", <ISpark />, false],
  ["/archives", "Archives", <IArchive />, false],
  ["/reglages", "Réglages", <IGear />, false]
];
// Super admin et pasteur principal : 2 onglets de chaque côté du bouton +, Programme reste dans « Plus ».
const globalNav: Item[] = [["/campus", "Tous les campus", <IGlobe />, true, "Les campus"],
  ...adminNav.map((i): Item => i[0] === "/eglise" ? [i[0], i[1], i[2], true, "Ce campus"] : i[0] === "/programme" ? [i[0], i[1], i[2], false] : i)];
const NAV: Record<Role, Item[]> = {
  maker: [
    ["/aujourdhui", "Aujourd'hui", <IHome />, true],
    ["/ames", "Mes âmes", <IUsers />, true],
    ["/dimanche", "Dimanche", <ICal />, true],
    ["/rapports", "Rapport", <IReport />, true],
    ["/familles-impact", "Familles d'impact", <IHome />, false],
    ["/invitations", "Invitations au culte", <IBell />, false]
  ],
  shepherd: leaderNav,
  assistant: leaderNav.filter(i => i[0] !== "/equipe"),
  admin: adminNav,
  master: globalNav,
  pastor: globalNav,
  pilot: [
    ["/ma-fi", "Ma famille d'impact", <IHome />, true, "Ma FI"],
    ["/familles-impact", "Familles d'impact", <IUsers />, true, "Les FI"]
  ]
};

/** Tous les liens du rôle, pour la page « Plus » sur téléphone. */
export function navItems(p: UserProfile): Item[] {
  // Un faiseur, un berger ou un leader qui pilote aussi une famille d'impact.
  return p.impactFamilyId && p.role !== "pilot" ? [...NAV[p.role], ["/ma-fi", "Ma famille d'impact", <IHome />, false]] : NAV[p.role];
}
const hasMore = (role: Role) => role !== "maker";

export default function Shell({ children }: { children: ReactNode }) {
  const { profile, myFamily, campus } = useSession();
  const { notifications, openServices, impact } = useScope();
  if (!profile) return null;
  const items = navItems(profile);
  const unread = notifications.filter(n => !n.read).length;
  // Le bouton central « + » : la famille sert aujourd'hui, ou le pasteur (qui peut enregistrer à tout moment).
  const canRegister = openServices.length > 0 || profile.role === "admin" || profile.role === "master" || profile.role === "pastor";
  const tabs: Item[] = [...items.filter(i => i[3]), ...(hasMore(profile.role) ? [["/plus", "Plus", <IMenu />, true] as Item] : [])];
  const half = Math.ceil(tabs.length / 2);
  const where = profile.role === "admin" || profile.role === "master" || profile.role === "pastor"
    ? campus?.name ?? "Aucun campus choisi"
    : profile.role === "pilot" ? `${impact.find(f => f.id === profile.impactFamilyId)?.name ?? "Famille d'impact"}${campus ? ` · ${campus.name}` : ""}`
    : `${myFamily ? `Famille ${myFamily.name}` : "Famille non définie"}${campus ? ` · ${campus.name}` : ""}`;

  return (
    <div className="shell">
      <aside className="sidebar" aria-label="Menu">
        <div className="brand"><Logo width={150} /></div>
        {items.map(([to, label, icon]) => <NavLink key={to} to={to}>{icon}{label}</NavLink>)}
        <NavLink to="/notifications"><IBell />Notifications{unread > 0 && <span className="chip warn" style={{ marginLeft: "auto" }}>{unread}</span>}</NavLink>
        <NavLink to="/profil"><IUser />Profil</NavLink>
        <div className="who"><b>{profile.name}</b>{ROLE_LABEL[profile.role]}<br />{where}</div>
      </aside>
      <div className="main">
        {children}
      </div>
      <nav className="tabbar" aria-label="Navigation">
        {tabs.slice(0, half).map(([to, label, icon, , short]) => <NavLink key={to} to={to}>{icon}<span>{short ?? label}</span></NavLink>)}
        {canRegister && <Link to="/ames/nouvelle" className="tab-fab" aria-label="Enregistrer une nouvelle âme"><IPlus /></Link>}
        {tabs.slice(half).map(([to, label, icon, , short]) => <NavLink key={to} to={to}>{icon}<span>{short ?? label}</span></NavLink>)}
      </nav>
    </div>
  );
}
