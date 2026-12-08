const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { PrismaClient } = require('@prisma/client');
const { Pool } = require('pg'); 
const { PrismaPg } = require('@prisma/adapter-pg');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');

if (!process.env.JWT_SECRET) {
  console.error('JWT_SECRET manquant dans les variables d\'environnement.');
  process.exit(1);
}


// SSL requis pour Neon (production), pas pour un PostgreSQL local
const baseLocale = /@(localhost|127\.0\.0\.1)[:/]/.test(process.env.DATABASE_URL || '');
const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL,
  ssl: baseLocale ? false : { rejectUnauthorized: false }
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const app = express();

app.use(cors()); 
app.use(express.json());

// --- MIDDLEWARES AUTH (JWT) ---
const lireToken = (req) => {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
};

// Exige un token valide -> req.user = { id, role }
const auth = (req, res, next) => {
  const token = lireToken(req);
  if (!token) return res.status(401).json({ erreur: "Non authentifié." });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ erreur: "Session invalide ou expirée. Reconnectez-vous." });
  }
};

// Token facultatif (réservation invité) : s'il est présent, il doit être valide
const authFacultative = (req, res, next) => {
  const token = lireToken(req);
  if (!token) return next();
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ erreur: "Session invalide ou expirée. Reconnectez-vous." });
  }
};

// À placer APRES auth
const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'ADMIN') {
    return res.status(403).json({ erreur: "Accès refusé. Droits administrateur requis." });
  }
  next();
};

// Le propriétaire de la ressource ou un admin
const estProprietaireOuAdmin = (req, userId) =>
  req.user.role === 'ADMIN' || req.user.id === userId;


// ==========================================
// TEST API
// ==========================================
app.get('/', (req, res) => {
  res.json({ message: "Bienvenue sur l'API du Groupe l'Atelier !" });
});

// ==========================================
// C.R.U.D SALONS
// ==========================================
app.get('/api/salons', async (req, res) => {
  try {
    const tousLesSalons = await prisma.salon.findMany();
    res.json(tousLesSalons);
  } catch (error) {
    console.error(" ERREUR API SALONS :", error);
    res.status(500).json({ erreur: "Impossible de récupérer les salons" });
  }
});

app.get('/api/salons/:slug', async (req, res) => {
  try {
    const leSlug = req.params.slug; 
    const salon = await prisma.salon.findUnique({
      where: { slug: leSlug },
      include: {
        employes: { include: { horaires: true } },
        prestations: { orderBy: { duree: 'asc' } }
      }
    });
    if (!salon) return res.status(404).json({ erreur: "Salon non trouvé" });
    res.json(salon);
  } catch (error) {
    res.status(500).json({ erreur: "Impossible de récupérer ce salon" });
  }
});

app.post('/api/salons', auth, requireAdmin, async (req, res) => {
  try {
    const nouveau = await prisma.salon.create({ data: req.body });
    res.status(201).json(nouveau);
  } catch (error) {
    res.status(500).json({ erreur: "Erreur lors de la création du salon." });
  }
});

app.put('/api/salons/:id', auth, requireAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { id: _, ...donneesAUpdate } = req.body; 
    const maj = await prisma.salon.update({
      where: { id },
      data: donneesAUpdate
    });
    res.json(maj);
  } catch (error) {
    res.status(500).json({ erreur: "Erreur lors de la mise à jour." });
  }
});

app.delete('/api/salons/:id', auth, requireAdmin, async (req, res) => {
  try {
    await prisma.salon.delete({ where: { id: parseInt(req.params.id) } });
    res.json({ message: "Salon supprimé" });
  } catch (error) {
    res.status(500).json({ erreur: "Erreur suppression (lié à des employés ?)" });
  }
});

// ==========================================
// C.R.U.D PRESTATIONS
// ==========================================
app.get('/api/prestations', async (req, res) => {
  try {
    const prestations = await prisma.prestation.findMany({
      include: { salons: true },
      orderBy: { duree: 'asc' }
    });
    res.json(prestations);
  } catch (error) {
    res.status(500).json({ erreur: "Impossible de récupérer les prestations" });
  }
});


app.post('/api/prestations', auth, requireAdmin, async (req, res) => {
  try {
    const { nom, description, prix, duree, salonIds } = req.body;
    const nouvellePrestation = await prisma.prestation.create({
      data: {
        nom,
        description,
        prix: parseFloat(prix),
        duree: parseInt(duree),
        salons: {
          connect: salonIds ? salonIds.map(id => ({ id: parseInt(id) })) : []
        }
      }
    });
    res.status(201).json(nouvellePrestation);
  } catch (error) {
    console.error(error);
    res.status(500).json({ erreur: "Impossible d'ajouter la prestation." });
  }
});

// case coché
app.put('/api/prestations/:id', auth, requireAdmin, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { nom, description, prix, duree, salonIds } = req.body;
  
    console.log(`---> Je modifie la presta N°${id}`);
    console.log(`---> Salons cochés reçus du Front :`, salonIds);
    
    const prestationMaj = await prisma.prestation.update({
      where: { id: id },
      data: {
        nom,
        description,
        prix: parseFloat(prix),
        duree: parseInt(duree),
        salons: {
          set: salonIds ? salonIds.map(id => ({ id: parseInt(id) })) : [] 
        }
      }
    });
    
    
    res.json(prestationMaj);
  } catch (error) {
    console.error("Erreur UPDATE prestation :", error);
    res.status(500).json({ erreur: "Impossible de modifier la prestation." });
  }
});

app.delete('/api/prestations/:id', auth, requireAdmin, async (req, res) => {
  try {
    await prisma.prestation.delete({ where: { id: parseInt(req.params.id) } });
    res.json({ message: "Prestation supprimée avec succès." });
  } catch (error) {
    res.status(500).json({ erreur: "Impossible de supprimer." });
  }
});

// ==========================================
// C.R.U.D COIFFEURS & PLANNING
// ==========================================
app.get('/api/employes', async (req, res) => {
  try {
    const employes = await prisma.employe.findMany({ 
      include: { salon: true, horaires: true } 
    });
    res.json(employes);
  } catch (error) {
    res.status(500).json({ erreur: "Erreur récupération employés." });
  }
});

app.post('/api/employes', auth, requireAdmin, async (req, res) => {
  try {
    const { nom, role, salonId } = req.body;
    const nouveau = await prisma.employe.create({
      data: { nom, role, salonId: parseInt(salonId) }
    });
    res.status(201).json(nouveau);
  } catch (error) {
    res.status(500).json({ erreur: "Erreur création employé." });
  }
});

app.post('/api/horaires', auth, requireAdmin, async (req, res) => {
  try {
    const { jour, heure_debut, heure_fin, employeId } = req.body;
    const nouvelHoraire = await prisma.horaire.create({
      data: { jour, heure_debut, heure_fin, employeId: parseInt(employeId) }
    });
    res.status(201).json(nouvelHoraire);
  } catch (error) {
    res.status(500).json({ erreur: "Erreur ajout horaire." });
  }
});

app.delete('/api/horaires/:id', auth, requireAdmin, async (req, res) => {
  try {
    await prisma.horaire.delete({ where: { id: parseInt(req.params.id) } });
    res.json({ message: "Créneau supprimé" });
  } catch (error) {
    res.status(500).json({ erreur: "Impossible de supprimer ce créneau." });
  }
});

// ==========================================
// UTILISATEURS & AUTHENTIFICATION
// ==========================================
app.post('/api/inscription', async (req, res) => {
  try {
    const { nom, prenom, email, mot_de_passe, telephone } = req.body;
    if (!nom || !prenom || !email || !mot_de_passe) {
      return res.status(400).json({ erreur: "Tous les champs obligatoires doivent être remplis." });
    }
    if (mot_de_passe.length < 8) {
      return res.status(400).json({ erreur: "Le mot de passe doit contenir au moins 8 caractères pour des raisons de sécurité." });
    }
    const utilisateurExistant = await prisma.utilisateur.findUnique({ where: { email: email } });
    if (utilisateurExistant) return res.status(400).json({ erreur: "Cet email est déjà utilisé." });

    const motDePasseHache = await bcrypt.hash(mot_de_passe, 10);
    const nouvelUtilisateur = await prisma.utilisateur.create({
      data: { nom, prenom, email, mot_de_passe: motDePasseHache, telephone: telephone || null, role: "CLIENT" }
    });

    res.status(201).json({ message: "Inscription réussie !", utilisateur: { id: nouvelUtilisateur.id, nom: nouvelUtilisateur.nom, email: nouvelUtilisateur.email } });
  } catch (error) {
    res.status(500).json({ erreur: "Erreur lors de l'inscription." });
  }
});

app.post('/api/connexion', async (req, res) => {
  try {
    const { email, mot_de_passe } = req.body;
    if (typeof email !== 'string' || typeof mot_de_passe !== 'string') {
      return res.status(400).json({ erreur: "Email et mot de passe requis." });
    }
    const utilisateur = await prisma.utilisateur.findUnique({ where: { email: email } });
    if (!utilisateur) return res.status(401).json({ erreur: "Email ou mot de passe incorrect." });

    const motDePasseValide = await bcrypt.compare(mot_de_passe, utilisateur.mot_de_passe);
    if (!motDePasseValide) return res.status(401).json({ erreur: "Email ou mot de passe incorrect." });

    const token = jwt.sign(
      { id: utilisateur.id, role: utilisateur.role },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      message: "Connexion réussie !",
      token,
      utilisateur: { id: utilisateur.id, nom: utilisateur.nom, prenom: utilisateur.prenom, email: utilisateur.email, role: utilisateur.role }
    });
  } catch (error) {
    res.status(500).json({ erreur: "Erreur lors de la connexion." });
  }
});

app.put('/api/utilisateurs/:id', auth, async (req, res) => {
  try {
    const userId = parseInt(req.params.id);
    if (!estProprietaireOuAdmin(req, userId)) {
      return res.status(403).json({ erreur: "Accès refusé." });
    }
    const { nom, prenom, email, telephone } = req.body;

    const utilisateurMisAJour = await prisma.utilisateur.update({
      where: { id: userId },
      data: { nom, prenom, email, telephone }
    });

    res.json({
      message: "Profil mis à jour !",
      utilisateur: { id: utilisateurMisAJour.id, nom: utilisateurMisAJour.nom, prenom: utilisateurMisAJour.prenom, email: utilisateurMisAJour.email, telephone: utilisateurMisAJour.telephone, role: utilisateurMisAJour.role }
    });
  } catch (error) {
    res.status(500).json({ erreur: "Impossible de mettre à jour." });
  }
});

// ==========================================
// C.R.U.D RENDEZ-VOUS
// ==========================================
// --- Helpers réservation ---
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const HEURE_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;
const JOURS_FR = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

// "2026-12-09" -> Date à minuit UTC (comme stocké jusqu'ici), ou null si invalide
const lireDateRdv = (date) => {
  if (typeof date !== 'string' || !DATE_REGEX.test(date)) return null;
  const d = new Date(date);
  // refuse aussi les dates impossibles (ex. 2026-02-31, que JS décalerait au 3 mars)
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date ? null : d;
};

// Créneaux déjà occupés d'un coiffeur pour une date (pour griser les horaires côté front)
app.get('/api/employes/:id/creneaux-pris', async (req, res) => {
  try {
    const employeId = parseInt(req.params.id);
    const date = lireDateRdv(req.query.date);
    if (!Number.isInteger(employeId) || !date) {
      return res.status(400).json({ erreur: "Coiffeur ou date invalide." });
    }
    // Tous les statuts bloquent le créneau (comme la contrainte d'unicité en base)
    const rdvs = await prisma.rendezVous.findMany({
      where: { employeId, date_rdv: date },
      select: { heure_rdv: true }
    });
    res.json(rdvs.map((r) => r.heure_rdv));
  } catch (error) {
    res.status(500).json({ erreur: "Impossible de récupérer les créneaux." });
  }
});

app.post('/api/reservations', authFacultative, async (req, res) => {
  try {
    // L'identité vient du token, jamais du body
    const { date, heure, prestationId, employeId, nom, prenom, email, telephone } = req.body;

    // --- Validation des données ---
    const dateRdv = lireDateRdv(date);
    const idPrestation = parseInt(prestationId);
    const idEmploye = parseInt(employeId);
    if (!dateRdv || typeof heure !== 'string' || !HEURE_REGEX.test(heure)
        || !Number.isInteger(idPrestation) || !Number.isInteger(idEmploye)) {
      return res.status(400).json({ erreur: "Données de réservation invalides." });
    }

    const aujourdhui = new Date();
    aujourdhui.setUTCHours(0, 0, 0, 0);
    if (dateRdv < aujourdhui) {
      return res.status(400).json({ erreur: "La date ne peut pas être dans le passé." });
    }

    const employe = await prisma.employe.findUnique({
      where: { id: idEmploye },
      include: { horaires: true }
    });
    if (!employe) return res.status(400).json({ erreur: "Coiffeur introuvable." });

    const prestationDuSalon = await prisma.prestation.findFirst({
      where: { id: idPrestation, salons: { some: { id: employe.salonId } } }
    });
    if (!prestationDuSalon) {
      return res.status(400).json({ erreur: "Cette prestation n'est pas proposée dans ce salon." });
    }

    const horaireDuJour = employe.horaires.find((h) => h.jour === JOURS_FR[dateRdv.getUTCDay()]);
    if (!horaireDuJour || heure < horaireDuJour.heure_debut || heure >= horaireDuJour.heure_fin) {
      return res.status(400).json({ erreur: "Ce créneau est en dehors des horaires du coiffeur." });
    }

    // --- Créneau déjà pris ? (contrôle avant de créer un éventuel compte invité) ---
    const messageCreneauPris = "Ce créneau vient d'être réservé. Merci de choisir un autre horaire.";
    const dejaPris = await prisma.rendezVous.findFirst({
      where: { employeId: idEmploye, date_rdv: dateRdv, heure_rdv: heure }
    });
    if (dejaPris) {
      return res.status(409).json({ code: 'CRENEAU_PRIS', erreur: messageCreneauPris });
    }

    // --- Identité du client ---
    let finalUtilisateurId = req.user ? req.user.id : null;

    if (!finalUtilisateurId) {
      // Réservation invité
      if (!nom || !prenom || !email) {
        return res.status(400).json({ erreur: "Nom, prénom et email sont requis." });
      }
      const userExistant = await prisma.utilisateur.findUnique({ where: { email: email } });
      if (userExistant) {
        return res.status(409).json({
          code: 'COMPTE_EXISTANT',
          erreur: "Un compte existe déjà avec cet email. Connectez-vous pour réserver."
        });
      }
      // Mot de passe aléatoire que personne ne connaît
      const fauxMotDePasse = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10);
      const newUser = await prisma.utilisateur.create({
        data: { nom, prenom, email, telephone: telephone || null, mot_de_passe: fauxMotDePasse, role: "CLIENT" }
      });
      finalUtilisateurId = newUser.id;
    }

    const nouveauRdv = await prisma.rendezVous.create({
      data: {
        date_rdv: dateRdv,
        heure_rdv: heure,
        statut: "A_VENIR",
        utilisateurId: finalUtilisateurId,
        prestationId: idPrestation,
        employeId: idEmploye
      }
    });

    res.status(201).json({ message: "Réservation confirmée avec succès !", rdv: nouveauRdv });
  } catch (error) {
    // Deux clients ont validé en même temps : la contrainte d'unicité de la base a tranché
    if (error.code === 'P2002') {
      return res.status(409).json({
        code: 'CRENEAU_PRIS',
        erreur: "Ce créneau vient d'être réservé. Merci de choisir un autre horaire."
      });
    }
    console.error("Erreur réservation :", error);
    res.status(500).json({ erreur: "Impossible de valider la réservation." });
  }
});

app.get('/api/utilisateurs/:id/reservations', auth, async (req, res) => {
  try {
    const userId = parseInt(req.params.id);
    if (!estProprietaireOuAdmin(req, userId)) {
      return res.status(403).json({ erreur: "Accès refusé." });
    }
    const mesRdv = await prisma.rendezVous.findMany({
      where: { utilisateurId: userId },
      include: { prestation: true, employe: { include: { salon: true } } },
      orderBy: { date_rdv: 'asc' }
    });
    res.json(mesRdv);
  } catch (error) {
    res.status(500).json({ erreur: "Impossible de récupérer vos rendez-vous." });
  }
});

app.delete('/api/reservations/:id', auth, async (req, res) => {
  try {
    const rdvId = parseInt(req.params.id);
    const rdv = await prisma.rendezVous.findUnique({ where: { id: rdvId } });
    if (!rdv) return res.status(404).json({ erreur: "Rendez-vous introuvable." });
    if (!estProprietaireOuAdmin(req, rdv.utilisateurId)) {
      return res.status(403).json({ erreur: "Accès refusé." });
    }
    await prisma.rendezVous.delete({
      where: { id: rdvId }
    });
    res.json({ message: "Rendez-vous annulé avec succès." });
  } catch (error) {
    console.error(error);
    res.status(500).json({ erreur: "Impossible d'annuler le rendez-vous." });
  }
});


// RDV pour les coiffeurs (Panneau Admin)
app.get('/api/admin/reservations', auth, requireAdmin, async (req, res) => {
  try {
    // Aujourd'hui, à 00h00 pile
    const aujourdHui = new Date();
    aujourdHui.setHours(0, 0, 0, 0);

    // Auto update
    await prisma.rendezVous.updateMany({
      where: {
        // antérieur aujoud'hui et toujours marqué "A_VENIR"
        date_rdv: { lt: aujourdHui }, 
        statut: "A_VENIR"
      },
      data: {
        statut: "TERMINE"
      }
    });

    //  Liste
    const reservations = await prisma.rendezVous.findMany({
      include: {
        // Jamais le mot de passe (même haché) dans une réponse API
        utilisateur: { select: { id: true, nom: true, prenom: true, email: true, telephone: true } },
        prestation: true,
        employe: {
          include: { salon: true } 
        }
      },
      orderBy: { date_rdv: 'desc' }
    });

    res.json(reservations);
  } catch (error) {
    res.status(500).json({ erreur: "Impossible de récupérer les réservations" });
  }
});

// ==========================================
// INIT SERVEUR
// ==========================================
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(` Serveur démarré avec succès sur http://localhost:${PORT}`);
});