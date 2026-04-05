const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const bcrypt = require('bcryptjs');

// Connexion à la base de données (le fichier .db sera créé automatiquement)
const db = new sqlite3.Database(path.join(__dirname, 'voice_mobility.db'));

// Initialisation des tables
const initDatabase = () => {
    // Table des utilisateurs
    db.run(`
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            phone TEXT,
            emergency_contact_name TEXT,
            emergency_contact_phone TEXT,
            home_address TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `, (err) => {
        if (err) {
            console.error('❌ Erreur création table users:', err.message);
        } else {
            console.log('✅ Table users prête');
        }
    });

    // Table des contacts
    db.run(`
        CREATE TABLE IF NOT EXISTS contacts (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            name TEXT NOT NULL,
            phone TEXT NOT NULL,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    `, (err) => {
        if (err) {
            console.error('❌ Erreur création table contacts:', err.message);
        } else {
            console.log('✅ Table contacts prête');
        }
    });

    // Table des historiques de navigation
    db.run(`
        CREATE TABLE IF NOT EXISTS navigation_history (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            destination_name TEXT NOT NULL,
            destination_address TEXT,
            distance REAL,
            duration INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )
    `, (err) => {
        if (err) {
            console.error('❌ Erreur création table navigation_history:', err.message);
        } else {
            console.log('✅ Table navigation_history prête');
        }
    });

    console.log('🎉 Base de données initialisée avec succès !');
};

// ========== FONCTIONS UTILISATEURS ==========

// Créer un nouvel utilisateur
const createUser = (userData) => {
    return new Promise((resolve, reject) => {
        const { name, email, password, phone, emergencyContactName, emergencyContactPhone, homeAddress } = userData;
        const hashedPassword = bcrypt.hashSync(password, 10);
        
        db.run(
            `INSERT INTO users (name, email, password, phone, emergency_contact_name, emergency_contact_phone, home_address) 
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [name, email, hashedPassword, phone || null, emergencyContactName || null, emergencyContactPhone || null, homeAddress || null],
            function(err) {
                if (err) {
                    reject(err);
                } else {
                    resolve({ id: this.lastID, name, email });
                }
            }
        );
    });
};

// Trouver un utilisateur par son email
const findUserByEmail = (email) => {
    return new Promise((resolve, reject) => {
        db.get('SELECT * FROM users WHERE email = ?', [email], (err, row) => {
            if (err) {
                reject(err);
            } else {
                resolve(row);
            }
        });
    });
};

// Trouver un utilisateur par son ID
const findUserById = (id) => {
    return new Promise((resolve, reject) => {
        db.get(
            `SELECT id, name, email, phone, emergency_contact_name, emergency_contact_phone, home_address, created_at 
             FROM users WHERE id = ?`, 
            [id], 
            (err, row) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(row);
                }
            }
        );
    });
};

// ========== FONCTIONS CONTACTS ==========

// Récupérer tous les contacts d'un utilisateur
const getContacts = (userId) => {
    return new Promise((resolve, reject) => {
        db.all('SELECT * FROM contacts WHERE user_id = ? ORDER BY name', [userId], (err, rows) => {
            if (err) {
                reject(err);
            } else {
                resolve(rows || []);
            }
        });
    });
};

// Ajouter un contact
const addContact = (userId, name, phone) => {
    return new Promise((resolve, reject) => {
        db.run(
            'INSERT INTO contacts (user_id, name, phone) VALUES (?, ?, ?)',
            [userId, name, phone],
            function(err) {
                if (err) {
                    reject(err);
                } else {
                    resolve({ id: this.lastID, name, phone });
                }
            }
        );
    });
};

// Supprimer un contact
const deleteContact = (contactId, userId) => {
    return new Promise((resolve, reject) => {
        db.run('DELETE FROM contacts WHERE id = ? AND user_id = ?', [contactId, userId], function(err) {
            if (err) {
                reject(err);
            } else {
                resolve(this.changes);
            }
        });
    });
};

// ========== FONCTIONS HISTORIQUE ==========

// Ajouter un trajet à l'historique
const addNavigationHistory = (userId, destinationName, destinationAddress, distance, duration) => {
    return new Promise((resolve, reject) => {
        db.run(
            `INSERT INTO navigation_history (user_id, destination_name, destination_address, distance, duration) 
             VALUES (?, ?, ?, ?, ?)`,
            [userId, destinationName, destinationAddress || null, distance || null, duration || null],
            function(err) {
                if (err) {
                    reject(err);
                } else {
                    resolve({ id: this.lastID });
                }
            }
        );
    });
};

// Récupérer l'historique d'un utilisateur
const getNavigationHistory = (userId, limit = 20) => {
    return new Promise((resolve, reject) => {
        db.all(
            `SELECT * FROM navigation_history 
             WHERE user_id = ? 
             ORDER BY created_at DESC 
             LIMIT ?`,
            [userId, limit],
            (err, rows) => {
                if (err) {
                    reject(err);
                } else {
                    resolve(rows || []);
                }
            }
        );
    });
};

// Export des fonctions et de la base de données
module.exports = {
    initDatabase,
    createUser,
    findUserByEmail,
    findUserById,
    getContacts,
    addContact,
    deleteContact,
    addNavigationHistory,
    getNavigationHistory,
    db
};