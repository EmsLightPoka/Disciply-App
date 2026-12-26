import { lazy, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useSession } from "./lib/session";
import { ScopeProvider } from "./lib/scope";
import { isCampusAdmin, isLeader, type Role } from "./lib/types";
import { Loading } from "./components/ui";
import Shell from "./components/Shell";
// Les écrans d'authentification restent chargés d'emblée (petits, affichés en premier).
import Login from "./pages/auth/Login";
import ForgotPassword from "./pages/auth/ForgotPassword";
import AcceptInvite from "./pages/auth/AcceptInvite";
import Setup from "./pages/auth/Setup";
import NoAccess from "./pages/auth/NoAccess";
// Les écrans de l'application sont chargés à la demande : la première ouverture est plus rapide.
const Today = lazy(() => import("./pages/maker/Today"));
const SoulsList = lazy(() => import("./pages/common/SoulsList"));
const SoulDetail = lazy(() => import("./pages/common/SoulDetail"));
const NewSoul = lazy(() => import("./pages/common/NewSoul"));
const Sunday = lazy(() => import("./pages/common/Sunday"));
const SundayFigures = lazy(() => import("./pages/common/Report"));
const Reports = lazy(() => import("./pages/common/Reports"));
const Notifications = lazy(() => import("./pages/common/Notifications"));
const Profile = lazy(() => import("./pages/common/Profile"));
const More = lazy(() => import("./pages/common/More"));
const FamilyHome = lazy(() => import("./pages/shepherd/FamilyHome"));
const ToAssign = lazy(() => import("./pages/shepherd/ToAssign"));
const Team = lazy(() => import("./pages/common/Team"));
const Schedule = lazy(() => import("./pages/common/Schedule"));
const Church = lazy(() => import("./pages/admin/Church"));
const Families = lazy(() => import("./pages/admin/Families"));
const Settings = lazy(() => import("./pages/admin/Settings"));
const Campuses = lazy(() => import("./pages/admin/Campuses"));
const Archives = lazy(() => import("./pages/common/Archives"));
const FamilyDetail = lazy(() => import("./pages/admin/FamilyDetail"));
const ImpactFamilies = lazy(() => import("./pages/admin/ImpactFamilies"));
const ImpactGroup = lazy(() => import("./pages/common/ImpactGroup"));
const Invitations = lazy(() => import("./pages/common/Invitations"));
const Inviters = lazy(() => import("./pages/common/Inviters"));
const Overview = lazy(() => import("./pages/admin/Overview"));

const HOME: Record<Role, string> = { maker: "/aujourdhui", shepherd: "/famille", assistant: "/famille", admin: "/eglise", master: "/campus", pastor: "/campus", pilot: "/ma-fi" };

export default function App() {
  const { ready, user, profile, superAdminOk } = useSession();
  const loc = useLocation();
  if (!ready) return <Loading />;

  if (!user) {
    return (
      <Routes>
        <Route path="/connexion" element={<Login />} />
        <Route path="/mot-de-passe-oublie" element={<ForgotPassword />} />
        <Route path="/invitation/:id" element={<AcceptInvite />} />
        <Route path="/installation" element={<Setup />} />
        <Route path="*" element={<Navigate to="/connexion" replace state={{ from: loc.pathname }} />} />
      </Routes>
    );
  }
  if (!profile || !profile.active || !superAdminOk) {
    return (
      <Routes>
        <Route path="/invitation/:id" element={<AcceptInvite />} />
        <Route path="/installation" element={<Setup />} />
        <Route path="*" element={<NoAccess />} />
      </Routes>
    );
  }

  const role = profile.role;
  const admin = isCampusAdmin(role), leader = isLeader(role);
  const pilot = role === "pilot";
  const home = HOME[role];
  return (
    <ScopeProvider>
      <Shell>
        <Suspense fallback={<Loading />}>
        <Routes>
          {["/", "/connexion", "/installation", "/invitation/:id"].map(p => <Route key={p} path={p} element={<Navigate to={home} replace />} />)}
          {!pilot && <Route path="/ames" element={<SoulsList />} />}
          {!pilot && <Route path="/ames/nouvelle" element={<NewSoul />} />}
          {!pilot && <Route path="/ames/:id" element={<SoulDetail />} />}
          {!pilot && <Route path="/dimanche" element={<Sunday />} />}
          {!pilot && <Route path="/rapports" element={<Reports />} />}
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/profil" element={<Profile />} />
          <Route path="/plus" element={<More />} />
          {!pilot && <Route path="/invitations" element={<Invitations />} />}
          {role === "maker" && <Route path="/aujourdhui" element={<Today />} />}
          {(leader || admin) && <Route path="/a-attribuer" element={<ToAssign />} />}
          {(leader || admin) && <Route path="/programme" element={<Schedule />} />}
          {(leader || admin) && <Route path="/archives" element={<Archives />} />}
          {(leader || admin) && <Route path="/rapport-dimanche" element={<SundayFigures />} />}
          {(leader || admin) && <Route path="/inviteurs" element={<Inviters />} />}
          {(role === "shepherd" || admin) && <Route path="/equipe" element={<Team />} />}
          {leader && <Route path="/famille" element={<FamilyHome />} />}
          {admin && <Route path="/eglise" element={<Church />} />}
          {admin && <Route path="/familles" element={<Families />} />}
          {admin && <Route path="/familles/:id" element={<FamilyDetail />} />}
          <Route path="/familles-impact" element={<ImpactFamilies />} />
          {admin && <Route path="/familles-impact/:id" element={<ImpactGroup />} />}
          {(pilot || profile.impactFamilyId) && <Route path="/ma-fi" element={<ImpactGroup />} />}
          {admin && <Route path="/vue-ensemble" element={<Overview />} />}
          {admin && <Route path="/reglages" element={<Settings />} />}
          {(role === "master" || role === "pastor") && <Route path="/campus" element={<Campuses />} />}
          <Route path="*" element={<Navigate to={home} replace />} />
        </Routes>
        </Suspense>
      </Shell>
    </ScopeProvider>
  );
}
