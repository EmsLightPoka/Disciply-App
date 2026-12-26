import type { Timestamp } from "firebase/firestore";

export type Role = "master" | "pastor" | "admin" | "shepherd" | "assistant" | "maker" | "pilot";
export const ROLE_LABEL: Record<Role, string> = {
  master: "Super admin",
  pastor: "Pasteur principal",
  admin: "Leader du campus",
  shepherd: "Berger de famille (BG)",
  assistant: "Assistant berger",
  maker: "Faiseur de disciples",
  pilot: "Pilote de famille d'impact"
};
/** Berger ou assistant : gèrent la famille. */
export const isLeader = (r?: Role) => r === "shepherd" || r === "assistant";
/** Pasteur du campus ou administrateur de l'application. */
export const isCampusAdmin = (r?: Role) => r === "admin" || r === "master" || r === "pastor";
/** Super admin ou pasteur principal : voient tous les campus. */
export const isGlobal = (r?: Role) => r === "master" || r === "pastor";

export interface Campus { id: string; name: string; city?: string; }

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: Role;
  campusId: string | null;
  familyId: string | null;
  gender?: "F" | "H";
  /** Âge du faiseur : on lui confie de préférence des âmes de sa tranche d'âge. */
  age?: number | null;
  active: boolean;
  theme?: "light" | "dark" | "system";
  /** Vignette de la photo de profil (JPEG en data URL). La grande photo est dans photos/{uid}. */
  photo?: string | null;
  inviteId?: string;
  /** Famille d'impact que cette personne pilote ou copilote (possible avec tous les rôles). */
  impactFamilyId?: string | null;
  createdAt?: Timestamp;
}

export interface Family {
  id: string;
  campusId: string;
  name: string;
  shepherdId?: string | null;
  /** Lien d'invitation du groupe WhatsApp de la famille (https://chat.whatsapp.com/…). */
  whatsapp?: string | null;
}

export interface Step {
  id: string;
  label: string;
  description: string;
  detailLabel?: string;
}

export interface Settings {
  churchName: string;
  absenceThreshold: number;
  steps: Step[];
  absenceReasons: string[];
  exitReasons: string[];
  /** Nombre d'âmes à partir duquel un faiseur est signalé comme surchargé. */
  maxSouls: number;
  /** Étape Régularité : dimanches de présence de suite à atteindre. */
  regularityGoal: number;
  /** Choix proposés à l'étape Service et à l'étape PCNC. */
  departments: string[];
  pcncLevels: string[];
  services: string[];
  formations: string[];
  difficulties: string[];
  /** Message d'invitation au culte. Mots remplacés : {prenom} {jour} {heure} {lieu} {eglise} {faiseur}. */
  inviteMessage?: string;
  /** Billet d'invitation (image) aux couleurs de l'église. */
  inviteCard?: InviteCard;
  /** Message au pilote et à l'hôte d'une famille d'impact. Mots : {pilote} {ame} {telephone} {quartier} {age} {jour} {fi}. */
  impactMessage?: string;
  /** Message à l'âme avec le contact de son pilote. Mots : {prenom} {fi} {jour} {contacts} {adresse} {eglise}. */
  impactSoulMessage?: string;
  /** Prochaines sessions de baptême (dates AAAA-MM-JJ), pour préparer les candidats. */
  baptismDates?: string[];
}
export interface InviteCard { title: string; subtitle: string; time: string; place: string; verse: string; color1: string; color2: string; accent: string; }

/** Une famille qui sert à un culte donné. Les fenêtres d'enregistrement sont calculées à la saisie du programme. */
export interface ServiceSlot {
  id: string;
  campusId: string;
  date: string;          // AAAA-MM-JJ
  slot: string;          // ex. « 1er culte »
  familyId: string;
  opensAt: Timestamp;    // début du jour du culte
  makersUntil: Timestamp; // fin du jour du culte : limite pour les faiseurs
  leadersUntil: Timestamp; // lundi midi : limite pour le berger et l'assistant
}

export interface FormationRecord { status: "started" | "done"; date: string; }

export interface Notification {
  id: string;
  campusId: string;
  userId: string;
  kind: "assigned" | "report" | "info";
  title: string;
  body: string;
  link?: string;
  read: boolean;
  createdAt?: Timestamp;
  by: string;
}

export interface MakerReport {
  id: string;            // semaine_faiseur
  campusId: string;
  familyId: string;
  makerId: string;
  makerName: string;
  week: string;          // dimanche de la semaine
  souls: number;
  present: number;
  absent: number;
  notPointed: number;
  /** Âmes « E » : en attente, pas encore de retour. */
  pending?: number;
  newAssigned: number;
  difficulties: { soulName: string; text: string }[];
  formations: { soulName: string; text: string }[];
  comment: string;
  submittedAt?: Timestamp;
  /** Dernière mise à jour par le complément du jeudi. */
  complementAt?: Timestamp;
}

export interface FamilyReport {
  id: string;            // semaine_famille
  campusId: string;
  familyId: string;
  familyName: string;
  week: string;
  text: string;
  totals: { souls: number; present: number; absent: number; pending?: number; newSouls: number; reports: number; makers: number };
  comment: string;
  sentBy: string;
  sentByName: string;
  sentAt?: Timestamp;
}

/** À contacter → Contactée → En suivi → Intégrée. */
export type FollowStatus = "todo" | "contacted" | "following" | "integrated";
export type SoulStatus = "NC" | "NA";
export type SoulState = "active" | "exited" | "established";

export interface StepRecord {
  date: string; // AAAA-MM-JJ
  by: string;
  detail?: string;
}

export interface HistoryEntry {
  at: string;
  by: string;
  text: string;
}

/** Sujet de prière pour une âme, puis exaucé (avec la date et une note). */
export interface PrayerRequest { text: string; at: string; by: string; byName?: string; answered?: { at: string; note?: string } | null; }

export type LifeEventKind = "naissance" | "mariage" | "deuil" | "maladie" | "autre";
/** Un moment de vie de l'âme (naissance, mariage, deuil, maladie…), pour prendre des nouvelles au bon moment. */
export interface LifeEvent { kind: LifeEventKind; date: string; note?: string; at: string; by: string; byName?: string; }

export interface Soul {
  id: string;
  name: string;
  phone: string;
  gender: "F" | "H";
  neighborhood: string;
  status: SoulStatus;
  service: string;
  arrivalDate: string;
  familyId: string;
  makerId: string | null;
  state: SoulState;
  steps: Record<string, StepRecord>;
  campusId: string;
  serviceId?: string;
  makersUntil?: Timestamp;
  formations?: Record<string, FormationRecord>;
  difficulty?: { kind: string; text: string; at: string } | null;
  exitReason?: string;
  exitDate?: string;
  inviter?: string;
  /** Fiche de la personne qui a invité, si elle est connue de l'app (ouvrier ou âme suivie). */
  inviterId?: string | null;
  inviterKind?: "worker" | "soul" | null;
  /** Où en est le suivi, choisi à la main. Sans choix, il se déduit des appels (voir followOf). */
  follow?: { status: FollowStatus; at: string; by: string } | null;
  /** Moins de 25 ans : peut aller dans une famille d'impact jeunes (mardi). */
  young?: boolean;
  age?: number | null;
  /** Date de naissance (ISO AAAA-MM-JJ), pour souhaiter l'anniversaire. */
  birthday?: string | null;
  /** Sujets de prière de l'âme, avec suivi des exaucements. */
  prayers?: PrayerRequest[];
  /** Moments de vie (naissance, mariage, deuil, maladie…), pour prendre des nouvelles. */
  lifeEvents?: LifeEvent[];
  impactFamilyId?: string | null;
  /** Rattachée à sa famille d'impact depuis (AAAA-MM-JJ). */
  impactSince?: string | null;
  /** Présence aux rencontres de famille d'impact : date de la rencontre -> présence, notée par le pilote. */
  impactLog?: Record<string, ImpactEntry>;
  /** Pilote, copilote ou hôte de la FI prévenus (date). */
  impactNotifiedAt?: string;
  /** Contact du pilote envoyé à l'âme (date). */
  impactContactSentAt?: string;
  /** Dernier contact du faiseur : l'âme a répondu ou pas encore. */
  lastContact?: { at: string; answered: boolean; willCome?: boolean | null; text?: string; by: string; byName?: string } | null;
  /** Dernière invitation au culte envoyée (date). */
  lastInvite?: string;
  /** L'âme ne souhaite plus être contactée : sa volonté passe avant tout. */
  noContact?: { at: string; by: string; byName?: string; reason?: string } | null;
  /** Groupe WhatsApp de la famille : lien envoyé (date), puis entrée dans le groupe confirmée (date). */
  groupInvitedAt?: string | null;
  groupJoinedAt?: string | null;
  /** Devenue faiseur de disciples. */
  becameMaker?: boolean;
  history?: HistoryEntry[];
  createdAt?: Timestamp;
  createdBy?: string;
  updatedAt?: Timestamp;
  updatedBy?: string;
}

/** Famille d'impact (FI, le jeudi) ou famille d'impact jeunes (FIJ, moins de 25 ans, le mardi). */
export interface ImpactFamily {
  id: string;
  campusId: string;
  name: string;
  kind: "FI" | "FIJ";
  quartiers: string[];
  address?: string;
  pilotName: string;
  pilotPhone: string;
  copilotName?: string;
  copilotPhone?: string;
  hostName: string;
  hostPhone: string;
}
export const IMPACT_LABEL = { FI: "Famille d'impact · jeudi", FIJ: "Famille d'impact jeunes · mardi" } as const;

/** p : présente, r : raison de l'absence, fi : famille d'impact où elle a été notée. */
export interface ImpactEntry { p: boolean; r?: string | null; fi: string; }

/** Ce que le pilote voit d'une âme : de quoi l'appeler et l'accueillir, sans sa fiche de suivi. */
export interface ImpactMember {
  id: string; // identifiant de l'âme
  campusId: string;
  impactFamilyId: string;
  name: string;
  phone: string;
  gender: "F" | "H";
  age: number | null;
  neighborhood: string;
  since: string;
  noContact: boolean;
}

/** Rapport d'une rencontre de famille d'impact. */
export interface ImpactReport {
  id: string; // date_famille
  campusId: string;
  impactFamilyId: string;
  date: string;
  entries?: Record<string, { name: string; present: boolean; reason?: string | null }>;
  /** Faux si la rencontre n'a pas eu lieu. */
  held?: boolean;
  comment?: string;
  validatedAt?: Timestamp;
  validatedByName?: string;
}

export interface Attendance {
  id: string;
  campusId: string;
  soulId: string;
  familyId: string;
  makerId: string | null;
  date: string;
  present: boolean;
  /** « E » : en attente, pas encore de retour (à confirmer au complément du jeudi). */
  pending?: boolean;
  reason?: string;
  by: string;
}

export interface Note {
  id: string;
  kind?: "note" | "difficulty" | "formation" | "call";
  text: string;
  authorId: string;
  authorName: string;
  createdAt?: Timestamp;
}

export interface Invitation {
  id: string;
  name: string;
  email: string;
  role: Role;
  campusId: string | null;
  campusName?: string;
  gender?: "F" | "H";
  familyId: string | null;
  familyName?: string;
  impactFamilyId?: string | null;
  impactFamilyName?: string;
  createdBy: string;
  createdByName: string;
  createdAt?: Timestamp;
  usedBy: string | null;
  usedAt?: Timestamp;
}

export const DEFAULT_SETTINGS: Settings = {
  churchName: "Impact Centre Chrétien Yaoundé",
  absenceThreshold: 3,
  // Ordre provisoire, à confirmer : modifiable dans Réglages.
  steps: [
    { id: "regularite", label: "Régularité", description: "Présente 4 dimanches de suite" },
    { id: "famille-impact", label: "Famille d'impact", description: "Intégrée à une famille d'impact", detailLabel: "Famille d'impact" },
    { id: "bapteme", label: "Baptême", description: "Baptisée par immersion" },
    { id: "service", label: "Service", description: "Sert dans un département", detailLabel: "Département" },
    { id: "pcnc", label: "PCNC", description: "Parcours de formation", detailLabel: "Niveau" }
  ],
  maxSouls: 10,
  regularityGoal: 4,
  departments: ["Accueil", "Audiovisuel", "Entretien", "Librairie", "Logistique", "Sécurité", "Restauration", "Communication-média", "Coordination", "Impact santé", "Solidarité", "Protocole", "MSDP (Ministère de la Santé Divine et Prière)", "Sainte-cène", "Chorale", "Soins pastoraux", "Secrétariat / ressources humaines / accès aux données", "Finance / comptabilité", "MIJ (Ministère Impact Junior)", "Modération"],
  pcncLevels: ["PCNC 001 : Bienvenue dans le Royaume", "PCNC 101 : Fondements de la Foi", "PCNC 201 : Maturité Spirituelle", "PCNC 301 : Découverte du Ministère", "PCNC 401 : Mission & Leadership"],
  absenceReasons: ["Malade", "En voyage", "Travail", "Injoignable", "Autre culte", "Autre raison"],
  exitReasons: ["Déménagement", "Injoignable", "A rejoint une autre église", "Ne souhaite plus être suivie", "En intercession", "Autre raison"],
  services: ["1er culte", "2e culte", "3e culte", "Culte EJP"],
  formations: ["Académie 101", "Académie 201", "Académie 301", "PCNC"],
  inviteMessage: "Bonjour {prenom} ! Tu es invité(e) au culte de {jour} à {heure}, {lieu}. On sera très heureux de te voir. Que Dieu te bénisse. {faiseur}, {eglise}",
  impactMessage: "Bonjour {pilote}, une nouvelle âme est rattachée à votre famille d'impact {fi} : {ame}, {age}, quartier {quartier}, tél. {telephone}. Merci de l'appeler avant {jour} pour l'inviter. Que Dieu vous bénisse.",
  impactSoulMessage: "Bonjour {prenom}, ta famille d'impact est {fi} : on se retrouve chaque {jour}{adresse}. {contacts}. N'hésite pas à appeler, tu es attendu(e) ! Que Dieu te bénisse. {eglise}",
  inviteCard: { title: "Tu es invité(e) !", subtitle: "Culte du dimanche", time: "8 h, 10 h 30 et 13 h", place: "Impact Centre Chrétien", verse: "« Venez à moi, vous tous qui êtes fatigués » Matthieu 11.28", color1: "#3F025D", color2: "#2A0140", accent: "#FE9B02" },
  difficulties: ["Problème de santé", "Difficulté financière", "Problème familial", "Doute spirituel", "Opposition de l'entourage", "Éloignement géographique", "Autre"]
};
