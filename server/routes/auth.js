const router = require('express').Router();
const crypto = require('crypto');
const { getDb } = require('../database');

const hashPassword = (pwd) => crypto.createHash('sha256').update(pwd).digest('hex');

// POST /api/auth/login
router.post('/login', (req, res) => {
    const { username, senha } = req.body;

    if (!username || !senha) {
        return res.status(400).json({ error: 'Usuário e senha são obrigatórios.' });
    }

    const db = getDb();
    const user = db.prepare('SELECT * FROM usuarios WHERE username = ? AND senha = ?')
        .get(username.trim(), hashPassword(senha));

    if (!user) {
        return res.status(401).json({ error: 'Usuário ou senha inválidos.' });
    }

    req.session.userId = user.id;
    req.session.username = user.username;

    res.json({ success: true, username: user.username });
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ error: 'Erro ao fazer logout.' });
        }
        res.json({ success: true });
    });
});

// GET /api/auth/check
router.get('/check', (req, res) => {
    if (req.session && req.session.userId) {
        return res.json({ authenticated: true, username: req.session.username });
    }
    res.json({ authenticated: false });
});

module.exports = router;
