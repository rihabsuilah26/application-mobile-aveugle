const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { body, validationResult } = require('express-validator');
require('dotenv').config();

const database = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'voice_mobility_secret_key_2024';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('../frontend'));

// Initialisation de la base de données
database.initDatabase();

// ========== MIDDLEWARE D'AUTHENTIFICATION ==========
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
        return res.status(401).json({ error: 'Accès non autorisé' });
    }

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) {
            return res.status(403).json({ error: 'Token invalide ou expiré' });
        }
        req.user = user;
        next();
    });
};

// ========== ROUTES D'AUTHENTIFICATION ==========

// Route d'inscription
app.post('/api/register', [
    body('email').isEmail().withMessage('Email invalide').normalizeEmail(),
    body('password').isLength({ min: 6 }).withMessage('Le mot de passe doit contenir au moins 6 caractères'),
    body('name').notEmpty().withMessage('Le nom est requis').trim(),
    body('phone').optional().trim(),
    body('emergencyContactName').optional().trim(),
    body('emergencyContactPhone').optional().trim(),
    body('homeAddress').optional().trim()
], async (req, res) => {
    // Vérification des erreurs de validation
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }

    try {
        const { name, email, password, phone, emergencyContactName, emergencyContactPhone, homeAddress } = req.body;
        
        // Vérifier si l'utilisateur existe déjà
        const existingUser = await database.findUserByEmail(email);
        if (existingUser) {
            return res.status(400).json({ error: 'Cet email est déjà utilisé' });
        }

        // Créer l'utilisateur
        const newUser = await database.createUser({
            name,
            email,
            password,
            phone,
            emergencyContactName,
            emergencyContactPhone,
            homeAddress
        });

        // Créer le token JWT
        const token = jwt.sign(
            { id: newUser.id, email: newUser.email, name: newUser.name }, 
            JWT_SECRET, 
            { expiresIn: '7d' }
        );

        res.status(201).json({
            success: true,
            message: 'Compte créé avec succès',
            token,
            user: {
                id: newUser.id,
                name: newUser.name,
                email: newUser.email
            }
        });
    } catch (error) {
        console.error('Erreur inscription:', error);
        res.status(500).json({ error: 'Erreur lors de la création du compte' });
    }
});

// Route de connexion
app.post('/api/login', [
    body('email').isEmail().withMessage('Email invalide').normalizeEmail(),
    body('password').notEmpty().withMessage('Le mot de passe est requis')
], async (req, res) => {
    // Vérification des erreurs de validation
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }

    try {
        const { email, password } = req.body;
        
        // Vérifier si l'utilisateur existe
        const user = await database.findUserByEmail(email);
        if (!user) {
            return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
        }

        // Vérifier le mot de passe
        const validPassword = bcrypt.compareSync(password, user.password);
        if (!validPassword) {
            return res.status(401).json({ error: 'Email ou mot de passe incorrect' });
        }

        // Créer le token JWT
        const token = jwt.sign(
            { id: user.id, email: user.email, name: user.name }, 
            JWT_SECRET, 
            { expiresIn: '7d' }
        );

        res.json({
            success: true,
            message: 'Connexion réussie',
            token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                phone: user.phone,
                emergencyContactName: user.emergency_contact_name,
                emergencyContactPhone: user.emergency_contact_phone,
                homeAddress: user.home_address
            }
        });
    } catch (error) {
        console.error('Erreur connexion:', error);
        res.status(500).json({ error: 'Erreur lors de la connexion' });
    }
});

// Route pour récupérer le profil utilisateur (protégée)
app.get('/api/user/profile', authenticateToken, async (req, res) => {
    try {
        const user = await database.findUserById(req.user.id);
        if (!user) {
            return res.status(404).json({ error: 'Utilisateur non trouvé' });
        }
        res.json(user);
    } catch (error) {
        console.error('Erreur profil:', error);
        res.status(500).json({ error: 'Erreur lors de la récupération du profil' });
    }
});

// ========== ROUTES CONTACTS (protégées) ==========

// Récupérer tous les contacts
app.get('/api/contacts', authenticateToken, async (req, res) => {
    try {
        const contacts = await database.getContacts(req.user.id);
        res.json(contacts);
    } catch (error) {
        console.error('Erreur récupération contacts:', error);
        res.status(500).json({ error: 'Erreur lors de la récupération des contacts' });
    }
});

// Ajouter un contact
app.post('/api/contacts', authenticateToken, [
    body('name').notEmpty().withMessage('Le nom est requis').trim(),
    body('phone').notEmpty().withMessage('Le téléphone est requis').trim()
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }

    try {
        const { name, phone } = req.body;
        const contact = await database.addContact(req.user.id, name, phone);
        res.status(201).json({
            success: true,
            message: 'Contact ajouté avec succès',
            contact
        });
    } catch (error) {
        console.error('Erreur ajout contact:', error);
        res.status(500).json({ error: 'Erreur lors de l\'ajout du contact' });
    }
});

// Supprimer un contact
app.delete('/api/contacts/:id', authenticateToken, async (req, res) => {
    try {
        const deleted = await database.deleteContact(req.params.id, req.user.id);
        if (deleted === 0) {
            return res.status(404).json({ error: 'Contact non trouvé' });
        }
        res.json({
            success: true,
            message: 'Contact supprimé avec succès'
        });
    } catch (error) {
        console.error('Erreur suppression contact:', error);
        res.status(500).json({ error: 'Erreur lors de la suppression du contact' });
    }
});

// ========== ROUTES HISTORIQUE (protégées) ==========

// Ajouter un trajet à l'historique
app.post('/api/history', authenticateToken, [
    body('destinationName').notEmpty().withMessage('Le nom de la destination est requis').trim(),
    body('destinationAddress').optional().trim(),
    body('distance').optional().isFloat(),
    body('duration').optional().isInt()
], async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({ errors: errors.array() });
    }

    try {
        const { destinationName, destinationAddress, distance, duration } = req.body;
        const history = await database.addNavigationHistory(
            req.user.id,
            destinationName,
            destinationAddress,
            distance,
            duration
        );
        res.status(201).json({
            success: true,
            message: 'Trajet ajouté à l\'historique',
            history
        });
    } catch (error) {
        console.error('Erreur ajout historique:', error);
        res.status(500).json({ error: 'Erreur lors de l\'ajout à l\'historique' });
    }
});

// Récupérer l'historique
app.get('/api/history', authenticateToken, async (req, res) => {
    try {
        const limit = req.query.limit ? parseInt(req.query.limit) : 20;
        const history = await database.getNavigationHistory(req.user.id, limit);
        res.json(history);
    } catch (error) {
        console.error('Erreur récupération historique:', error);
        res.status(500).json({ error: 'Erreur lors de la récupération de l\'historique' });
    }
});

// ========== ROUTE DE TEST ==========
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', message: 'Serveur Voice Mobility opérationnel' });
});

// Démarrage du serveur
app.listen(PORT, () => {
    console.log(`
    🚀 =========================================
        Voice Mobility - Serveur démarré !
    =========================================
    📡 Adresse: http://localhost:${PORT}
    🔧 Mode: Développement
    📊 Base de données: SQLite
    =========================================
    `);
});