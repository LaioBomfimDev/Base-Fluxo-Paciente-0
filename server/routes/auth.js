/**
 * ============================================
 *  ROTAS DE AUTENTICAÇÃO — /api/auth
 * ============================================
 * 
 * Endpoints para login, logout e verificação de sessão.
 * Usa hash SHA-256 para comparação de senhas.
 */

const router = require('express').Router();
const crypto = require('crypto');
const { getDb } = require('../database');
const { verifyLicense } = require('../licenseUtils');

// Função utilitária: gera hash SHA-256 de uma senha
const hashPassword = (pwd) => crypto.createHash('sha256').update(pwd).digest('hex');

/**
 * POST /api/auth/login
 * Autentica o usuário com username e senha.
 * Se válido, cria uma sessão e retorna sucesso.
 */
router.post('/login', (req, res) => {
    const { username, senha } = req.body;

    // Validação: campos obrigatórios
    if (!username || !senha) {
        return res.status(400).json({ error: 'Usuário e senha são obrigatórios.' });
    }

    const db = getDb();

    // Busca o usuário com username e senha (hash) correspondentes
    const user = db.prepare('SELECT * FROM usuarios WHERE username = ? AND senha = ?')
        .get(username.trim(), hashPassword(senha));

    if (!user) {
        return res.status(401).json({ error: 'Usuário ou senha inválidos.' });
    }

    // Cria a sessão do usuário (com o nível de acesso)
    req.session.userId = user.id;
    req.session.username = user.username;
    req.session.role = user.role || 'recepcao';  // Nível de acesso

    res.json({ success: true, username: user.username, role: user.role });
});

/**
 * POST /api/auth/logout
 * Destroi a sessão do usuário (faz logout).
 */
router.post('/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ error: 'Erro ao fazer logout.' });
        }
        res.json({ success: true });
    });
});

/**
 * GET /api/auth/check
 * Verifica se o usuário está autenticado.
 * Usado pelo frontend para conferir o estado da sessão.
 */
router.get('/check', (req, res) => {
    if (req.session && req.session.userId) {
        return res.json({ authenticated: true, username: req.session.username, role: req.session.role });
    }
    res.json({ authenticated: false });
});

/**
 * GET /api/auth/license-warning
 * Verifica se o usuário precisa ver o aviso de licença neste mês.
 */
router.get('/license-warning', (req, res) => {
    if (!req.session || !req.session.userId) {
        return res.status(401).json({ error: 'Não autenticado' });
    }

    // 0. Master NÃO precisa de aviso (apenas vê se licença experar no Admin)
    if (req.session.role === 'master') {
        return res.json({ showWarning: false });
    }

    // 1. Verifica validade da licença
    const license = verifyLicense();
    if (!license.valid) {
        // Se inválida, não precisa de aviso mensal (o bloqueio geral já cuida disso)
        return res.json({ showWarning: false });
    }

    // 2. Verifica se já aceitou neste mês
    const db = getDb();
    const userId = req.session.userId;
    const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM

    const aceite = db.prepare('SELECT * FROM aceites_licenca WHERE user_id = ? AND mes_referencia = ?')
        .get(userId, currentMonth);

    // Se já aceitou, não mostra
    if (aceite) {
        return res.json({ showWarning: false });
    }

    // Se não aceitou, retorna os dados para exibir no modal
    const expirationDate = new Date(license.data.expiration);
    const today = new Date();

    // Calcula meses restantes (aproximado)
    const diffTime = Math.abs(expirationDate - today);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    const diffMonths = Math.floor(diffDays / 30);

    return res.json({
        showWarning: true,
        clientName: license.data.client,
        expirationDate: license.data.expiration,
        daysRemaining: diffDays,
        monthsRemaining: diffMonths
    });
});

/**
 * POST /api/auth/license-warning
 * Registra o aceite do aviso de licença para o mês atual.
 */
router.post('/license-warning', (req, res) => {
    if (!req.session || !req.session.userId) {
        return res.status(401).json({ error: 'Não autenticado' });
    }

    const db = getDb();
    const userId = req.session.userId;
    const currentMonth = new Date().toISOString().slice(0, 7); // YYYY-MM

    try {
        db.prepare('INSERT OR IGNORE INTO aceites_licenca (user_id, mes_referencia) VALUES (?, ?)')
            .run(userId, currentMonth);
        res.json({ success: true });
    } catch (err) {
        res.status(500).json({ error: 'Erro ao registrar aceite.' });
    }
});

module.exports = router;
