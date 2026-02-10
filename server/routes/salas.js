const router = require('express').Router();
const { getDb } = require('../database');

// POST /api/salas
router.post('/', (req, res) => {
    const { nome, descricao } = req.body;

    if (!nome) {
        return res.status(400).json({ error: 'Nome da sala é obrigatório.' });
    }

    const db = getDb();
    const result = db.prepare('INSERT INTO salas (nome, descricao) VALUES (?, ?)')
        .run(nome.trim(), descricao || '');

    const sala = db.prepare('SELECT * FROM salas WHERE id = ?').get(result.lastInsertRowid);
    res.json({ success: true, sala });
});

// GET /api/salas
router.get('/', (req, res) => {
    const db = getDb();
    const salas = db.prepare('SELECT * FROM salas ORDER BY nome').all();

    // Count waiting patients per room
    const counts = db.prepare(`
    SELECT sala_id, COUNT(*) as aguardando
    FROM pacientes
    WHERE status = 'aguardando'
    AND date(data_cadastro) = date('now', 'localtime')
    GROUP BY sala_id
  `).all();

    const countMap = {};
    counts.forEach(c => countMap[c.sala_id] = c.aguardando);

    const salasComContagem = salas.map(s => ({
        ...s,
        aguardando: countMap[s.id] || 0
    }));

    res.json(salasComContagem);
});

// PUT /api/salas/:id
router.put('/:id', (req, res) => {
    const { nome, descricao, ativa } = req.body;
    const db = getDb();

    const sala = db.prepare('SELECT * FROM salas WHERE id = ?').get(req.params.id);
    if (!sala) {
        return res.status(404).json({ error: 'Sala não encontrada.' });
    }

    const updates = [];
    const params = [];

    if (nome !== undefined) { updates.push('nome = ?'); params.push(nome.trim()); }
    if (descricao !== undefined) { updates.push('descricao = ?'); params.push(descricao); }
    if (ativa !== undefined) { updates.push('ativa = ?'); params.push(ativa ? 1 : 0); }

    if (updates.length === 0) {
        return res.status(400).json({ error: 'Nenhum campo para atualizar.' });
    }

    params.push(req.params.id);
    db.prepare(`UPDATE salas SET ${updates.join(', ')} WHERE id = ?`).run(...params);

    res.json({ success: true });
});

// DELETE /api/salas/:id
router.delete('/:id', (req, res) => {
    const db = getDb();

    // Check for active patients
    const activePacientes = db.prepare(`
    SELECT COUNT(*) as count FROM pacientes
    WHERE sala_id = ? AND status IN ('aguardando', 'chamado')
  `).get(req.params.id);

    if (activePacientes.count > 0) {
        return res.status(400).json({
            error: `Sala possui ${activePacientes.count} paciente(s) ativo(s). Finalize-os antes de excluir.`
        });
    }

    const result = db.prepare('DELETE FROM salas WHERE id = ?').run(req.params.id);

    if (result.changes === 0) {
        return res.status(404).json({ error: 'Sala não encontrada.' });
    }

    res.json({ success: true });
});

module.exports = router;
