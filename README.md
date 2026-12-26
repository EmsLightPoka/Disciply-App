# Disciply

Application web de suivi des âmes et du discipolat pour Impact Centre Chrétien.
Elle s'utilise dans le navigateur, sur téléphone comme sur ordinateur, et s'installe sur l'écran d'accueil du téléphone.

## Ce que fait l'application

| Rôle | Ce qu'il voit et fait |
| --- | --- |
| Administrateur de l'application | Tous les campus : crée les campus, passe de l'un à l'autre, nomme les pasteurs |
| Pasteur du campus | Son campus : familles, programme de service, ouvriers, toutes les âmes, rapports reçus des bergers, réglages |
| Berger de famille | Sa famille : âmes, attribution aux faiseurs, pointage, invitation des faiseurs, nomination de l'assistant, rapport compilé |
| Assistant berger | Comme le berger, sauf inviter et nommer |
| Faiseur de disciples | Ses âmes : Aujourd'hui, pointage, fiche âme (étapes, formations, difficultés), rapport du lundi |
| Pilote de famille d'impact | Sa famille d'impact seulement : nom et contact de ses âmes, présence aux rencontres, rapport. Jamais la fiche de suivi |

- **Plusieurs campus.** Toutes les données portent un campus ; un campus ne voit jamais celles d'un autre.
- **Programme de service.** Chaque mois, le pasteur choisit la famille qui sert à chaque culte du dimanche.
- **Enregistrement limité.** Seule la famille de service enregistre les nouvelles âmes (NC et NA) : les faiseurs jusqu'à minuit le jour même, le berger et l'assistant jusqu'au lundi midi, le pasteur à tout moment. Le serveur refuse en dehors de ces fenêtres.
- **À attribuer.** Les âmes enregistrées arrivent dans la liste À attribuer de la famille. Le berger ou l'assistant choisit le faiseur, proposé selon le sexe de l'âme (modifiable). Le faiseur reçoit une notification avec le contact.
- **Transférer une âme.** Le berger, l'assistant ou le leader la fait passer d'un faiseur à un autre depuis sa fiche. L'historique et les présences suivent ; les deux faiseurs sont prévenus.
- **Groupe WhatsApp de la famille.** Le berger enregistre le lien d'invitation du groupe ; la fiche de l'âme l'envoie par WhatsApp. WhatsApp ne permet pas à une application d'ajouter quelqu'un directement.
- **Promouvoir une âme.** Le berger ou le leader crée son compte de faiseur depuis sa fiche, à tout moment.
- **Réintégrer une âme archivée.** Même faiseur, autre faiseur, autre famille, ou « À attribuer ».
- **Où en est le suivi.** À contacter, Contactée, En suivi, Intégrée : choisi sur la fiche, ou déduit des appels.
- **Faiseurs surchargés.** Le seuil (10 âmes au départ) se règle dans Réglages ; rien n'est bloqué.
- **Qui invite ?** Classement des ouvriers, des âmes suivies et des contacts externes qui amènent des âmes.
- **Import Excel.** Le leader du campus télécharge un modèle, le remplit et l'importe (.xlsx ou .csv). Lecture et écriture dans `src/lib/xlsx.ts`, chargées à la demande.
- **Rapport du lundi.** Chaque faiseur envoie son rapport ; le berger voit qui l'a envoyé, obtient un texte compilé au format fixe et l'envoie au pasteur.
- **Familles d'impact.** Chacune a un pilote et/ou un copilote. FI le jeudi (rapport validé le vendredi), FI jeunes le mardi (validé le mercredi). Le pilote note présent ou absent avec la raison ; c'est écrit dans `impactReports` et sur la fiche de l'âme (`souls.impactLog`). Il lit `impactMembers` (nom, contact, quartier, âge), pas `souls`. Un faiseur ou un berger peut aussi piloter : `users.impactFamilyId`, donné par le leader.
- **Notifications** dans l'application (cloche). Les notifications sur le téléphone viendront ensuite (elles demandent le forfait Blaze et des Cloud Functions).
- Connexion par e-mail et mot de passe. Les comptes se créent uniquement par invitation (lien à envoyer par WhatsApp).
- Le tout premier compte, créé sur `/installation`, devient administrateur de l'application avec le premier campus. Cette page se ferme ensuite.
- Le pointage fonctionne sans réseau et part dès que la connexion revient.
- **Photos de profil.** Chacun ajoute et cadre sa photo dans Profil. La vignette est dans `users/{uid}.photo`, la grande photo dans `photos/{uid}` : tout reste dans Firestore, car Cloud Storage demande le forfait Blaze.
- Mode jour (fond blanc) et mode nuit (fond violet), au choix dans Profil.

## Technique

React 19, TypeScript, Vite, PWA. Firebase : Authentication, Firestore (cache hors ligne), Hosting.
Pas de Cloud Functions : l'application tourne sur l'offre gratuite de Firebase (Spark).

## Lancer en local

Prérequis : Node 22 et Java 21 (pour les émulateurs Firebase).

```bash
npm install
npm run emulators      # terminal 1 : base et connexion locales, sans toucher à la production
npm run dev            # terminal 2 : http://localhost:5173
```

Sans fichier `.env.local`, l'application se branche automatiquement sur les émulateurs.
Ouvre `/installation` pour créer le premier compte responsable.

Tests des règles de sécurité : `npm run test:rules`

## Mise en ligne (première fois)

1. Sur https://console.firebase.google.com, crée un projet (par exemple `disciply-icc`).
2. **Authentication** → Commencer → activer **Adresse e-mail/Mot de passe**. Dans Paramètres → Domaines autorisés, ajouter le domaine du site si tu en utilises un.
3. **Firestore Database** → Créer une base, en mode production, région `europe-west1` (proche du Cameroun).
4. Paramètres du projet → Vos applications → ajouter une **application Web**. Copier la configuration affichée.
5. Paramètres du projet → Comptes de service → **Générer une nouvelle clé privée** (fichier JSON).
   La configuration de l'étape 4 va dans `.env.production` (déjà fait pour `disciply-icc`) et le projet dans `.firebaserc`.
6. Dans le dépôt GitHub → Settings → Secrets and variables → Actions, ajouter le secret
   `FIREBASE_SERVICE_ACCOUNT` (ou `KEYDISCIPLY`) : tout le contenu du fichier JSON de l'étape 5.
7. Pousser sur `main` : GitHub teste, construit et déploie le site et les règles. L'adresse est `https://<projet>.web.app`.
8. Ouvrir `https://<projet>.web.app/installation` et créer le compte du responsable.

Déploiement manuel possible : `npx firebase login` puis `npm run deploy` (avec un `.env.local` rempli).

## Organisation du code

```
src/
  lib/        firebase, types, accès aux données (api.ts), session, droits par rôle (scope.tsx)
  components/ coquille (menu), feuilles, icônes
  pages/auth/       connexion, invitation, mot de passe oublié, installation
  pages/maker/      Aujourd'hui
  pages/shepherd/   famille, à affecter
  pages/admin/      église, familles, réglages
  pages/common/     âmes, fiche âme, pointage, rapport, équipe, archives, profil
firestore.rules     règles d'accès
tests/rules/        tests des règles
```

## Points à confirmer

- Ordre officiel des 5 étapes (provisoire : Régularité, Famille d'impact, Baptême, Service, PCNC). Modifiable dans Réglages.
- Un seul pointage par dimanche, quel que soit le culte.
