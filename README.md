# Levée de fonds · 9e Gala Soutoura

Application de la levée de fonds du gala : comptage des promesses en régie, écran projeté, signature des engagements par les donateurs (QR code) ou par les hôtesses, fiche d'engagement, suivi des chèques, des règlements et des relances.

Pile technique : Next.js (App Router), Supabase (base de données), Vercel (hébergement).

## Les pages

| Adresse | Pour qui | Accès |
|---|---|---|
| `/` | Tout le monde | Choix de l'accès |
| `/regie` | L'opérateur de la levée | Code régie |
| `/ecran` | Le projecteur (même ordinateur ou autre ordinateur connecté avec le code régie) | Code régie |
| `/hotesse` | Les hôtesses, sur leur téléphone | Code hôtesse |
| `/p/<jeton>` | Le donateur, après avoir flashé le QR code | Lien personnel, sans code |
| `/f/<jeton>` | La fiche d'engagement du donateur | Lien personnel, sans code |
| `/suivi` | La personne chargée du suivi | Code suivi |

## Sécurité et données personnelles

- Toutes les tables ont la sécurité par ligne (RLS) activée **sans aucune règle** : le navigateur ne peut rien lire directement. Seules les routes serveur de l'application, avec la clé secrète, accèdent aux données.
- Chaque rôle reçoit uniquement ce dont il a besoin : l'écran projeté ne reçoit que des totaux (aucun nom, aucun numéro), la régie et les hôtesses ne voient pas les téléphones, seul le suivi voit tout.
- Le donateur ne voit que sa propre promesse, via un lien personnel impossible à deviner. Son téléphone y est masqué.
- Les codes d'accès sont vérifiés par le serveur, puis une session signée (cookie httpOnly, 18 heures) est créée. Après 8 erreurs, l'adresse est bloquée 10 minutes.
- Le signal de mise à jour en direct (Supabase Realtime) ne transporte aucune donnée : il prévient seulement les écrans qu'ils doivent se recharger. Si ce signal ne passe pas, chaque écran se recharge seul toutes les 2 à 5 secondes.

## Mise en ligne (environ 20 minutes)

### 1. Supabase

1. Créez un projet dédié (par exemple `soutoura-levee`), région **Paris (eu-west-3)**.
2. Ouvrez **SQL Editor**, collez le contenu de `supabase/migrations/001_levee.sql` et exécutez-le. Il crée les tables, les règles et l'événement du 19 décembre.
3. Dans **Project Settings > API**, notez : l'URL du projet, la clé **anon / publishable**, la clé **service_role / secret**.

### 2. Vercel

1. **Add New > Project**, importez ce dépôt GitHub.
2. Dans **Environment Variables**, ajoutez :

| Variable | Valeur |
|---|---|
| `SUPABASE_URL` | URL du projet Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | Clé secrète (service_role ou secret). **Jamais** dans une variable `NEXT_PUBLIC_` |
| `NEXT_PUBLIC_SUPABASE_URL` | URL du projet Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Clé anon ou publishable |
| `CODE_REGIE` | 6 chiffres |
| `CODE_HOTESSE` | 6 chiffres, différent |
| `CODE_SUIVI` | 6 chiffres, différent |
| `SESSION_SECRET` | Au moins 32 caractères aléatoires |
| `NEXT_PUBLIC_URL` | L'adresse finale, par exemple `https://levee.soutoura.org` (sans barre finale) |

3. Déployez. Les fonctions tournent à Paris (`vercel.json`), au plus près de Supabase.
4. Facultatif : dans **Domains**, ajoutez `levee.soutoura.org` et créez l'enregistrement CNAME indiqué chez l'hébergeur du domaine. Mettez ensuite `NEXT_PUBLIC_URL` à jour et redéployez.

Pour générer `SESSION_SECRET` : `openssl rand -base64 48`.

### 3. Vérification

- Ouvrez `/regie`, entrez le code, ajoutez une promesse de test.
- Ouvrez `/hotesse` sur un téléphone, flashez le QR code avec un **autre** téléphone, signez.
- Ouvrez `/suivi`, retrouvez la promesse.
- Supprimez ensuite les données de test dans Supabase : `delete from promesses;` puis `update evenements set seq = 0, palier = 0, ecran = 'ouverture';`

## Le soir du gala

- Régie et écran sur le même ordinateur : ouvrez `/regie`, puis le bouton « Ouvrir l'écran projeté ». Glissez la fenêtre sur le projecteur, touche **F** pour le plein écran.
- Raccourcis de la régie : **Entrée** dans le champ Table pour compter, **flèches** pour changer de palier, **Ctrl + Z** pour annuler la dernière, **P** pour la pause.
- Connexion de la régie : routeur 4G dédié. Si la connexion coupe, les promesses comptées sont gardées dans l'ordinateur et envoyées dès son retour (« en attente d'envoi »).
- Règle de la soirée : chaque promesse est signée sur place, par le donateur (QR code) ou par l'hôtesse pour lui. Le compteur « à faire signer » doit être à 0 avant la fin.
- Plan de secours : le bulletin papier sur chaque table, saisi ensuite dans le suivi.

## Développement local

```bash
npm install
LEVEE_MEMOIRE=1 npm run dev
```

Sans Supabase, les données sont gardées dans `/tmp/soutoura-levee-dev.json`. Les codes sont alors 111111 (régie), 222222 (hôtesse), 333333 (suivi). Ce mode est ignoré dès que `SUPABASE_URL` est défini.

## Limites connues

- Les paiements Wave et Orange Money ne sont pas confirmés automatiquement : la personne du suivi vérifie dans l'espace marchand et saisit la référence.
- L'image de la fiche est dessinée dans le navigateur du donateur.

## Avant le gala : remise à zéro

Après la répétition, effacez les promesses de test : ouvrez Supabase, **SQL Editor**, collez le contenu de `supabase/remise_a_zero.sql` et lancez-le une seule fois. La numérotation repart à SG26-001. Les réglages sont conservés. Ne jamais le lancer pendant ou après le gala.
