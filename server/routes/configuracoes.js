const router = require('express').Router();
const { getDb } = require('../database');

// GET /api/configuracoes
router.get('/', (req, res) => {
    const db = getDb();
    const configs = db.prepare('SELECT * FROM configuracoes').all();
    const configMap = {};
    configs.forEach(c => configMap[c.chave] = c.valor);
    res.json(configMap);
});

// PUT /api/configuracoes
router.put('/', (req, res) => {
    const db = getDb();
    const update = db.prepare('INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES (?, ?)');

    const transaction = db.transaction((configs) => {
        Object.entries(configs).forEach(([chave, valor]) => {
            update.run(chave, String(valor));
        });
    });

    transaction(req.body);

    const io = req.app.get('io');
    if (io) io.emit('atualizar-slides');

    res.json({ success: true });
});

module.exports = router;
