# Groupe L'Atelier - Plateforme de Réservation de Salons de Coiffure

Ce projet a été réalisé dans le cadre du devoir bilan 3 avec le Centre Européen de Formation. Il s'agit d'une application complète permettant la réservation de prestations de coiffure dans différents salons.

## Liens du Projet en Production

* **Application (Front-end) :** https://groupe-atelier.vercel.app/
* **API (Back-end) :** https://groupe-atelier-devoir-bilan.onrender.com/

## Comptes de démonstration

Pour faciliter l'évaluation, ces comptes sont utilisables directement sur le site en ligne :

| Rôle | Email | Mot de passe |
|------|-------|--------------|
| Administrateur (accès au dashboard admin) | admin@atelier.com | admin123 |
| Client (avec un RDV passé et un RDV à venir) | test1@mail.com | test123 |

> **Avertissement de sécurité :** ce projet est une démonstration pédagogique. Dans un projet réel, des identifiants (surtout administrateur) ne seraient jamais publiés dans un dépôt public : ils seraient transmis par un canal privé, avec des mots de passe forts et uniques. Merci de ne saisir aucune donnée personnelle réelle lors de vos tests.

## Fonctionnalités Principales

* **Côté Client :**
  * Parcours de réservation dynamique (choix du salon, prestation, coiffeur, date et heure), avec ou sans compte.
  * Création de compte et authentification sécurisée.
  * Tableau de bord client (historique des rendez-vous, annulation, modification du profil).
* **Côté Administrateur :**
  * Tableau de bord (Dashboard) sécurisé, réservé au rôle administrateur.
  * Gestion (C.R.U.D) des salons, des prestations, et du personnel.
  * Gestion des plannings (créneaux horaires des coiffeurs).

## Stack Technique

* **Front-end :** React.js (via Vite), React Router Dom, CSS pur. Hébergé sur **Vercel**.
* **Back-end :** Node.js, Express.js. Hébergé sur **Render**.
* **Base de données :** PostgreSQL (via **Neon.tech** en production).
* **ORM :** Prisma.
* **Sécurité :** Bcrypt (hachage des mots de passe), JWT (sessions), contrôle des droits sur chaque route d'écriture.

## Installation en local (optionnelle)

Le site est utilisable directement en ligne ; cette section sert uniquement à lancer le projet sur votre machine.

Prérequis : Node.js 20 ou plus, Git, et Docker (pour la base PostgreSQL locale).

### 1. Cloner le dépôt

```bash
git clone https://github.com/JTKaeanon/Groupe-l-Atelier.git
cd Groupe-l-Atelier
```

### 2. Lancer la base de données locale

À la racine du projet :

```bash
docker compose up -d
```

### 3. Lancer le Back-end (API)

```bash
cd atelier-backend
npm install
cp .env.example .env
```

Ouvrez le fichier `.env` et remplacez `JWT_SECRET` par une valeur aléatoire :

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Puis créez les tables, ajoutez les données de démonstration et démarrez l'API :

```bash
npx prisma generate
npx prisma db push
npm run seed
node server.js
```

L'API tourne sur http://localhost:3000.

### 4. Lancer le Front-end (Interface Client & Admin)

Ouvrez un nouveau terminal à la racine du projet :

```bash
echo "VITE_API_URL=http://localhost:3000" > .env.local
npm install
npm run dev
```

L'application est disponible sur http://localhost:5173.

## Données de démonstration en local

Le script `npm run seed` crée les mêmes comptes (voir plus haut) ainsi que des salons, prestations et coiffeurs de démonstration dans la base **locale**. Il refuse de s'exécuter si la base n'est pas sur `localhost`, car il réinitialise les données.

## Sécurité

* Les mots de passe sont hachés avec Bcrypt.
* L'API émet un jeton JWT à la connexion ; les routes d'écriture (salons, prestations, employés, horaires) et l'espace admin exigent un jeton d'administrateur.
* Un client ne peut consulter, modifier ou annuler que ses propres rendez-vous.
* Les secrets (`DATABASE_URL`, `JWT_SECRET`) sont dans un fichier `.env` non versionné.