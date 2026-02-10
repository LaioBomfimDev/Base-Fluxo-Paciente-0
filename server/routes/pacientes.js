const router = require('express').Router();
const { getDb, getNextSenha } = require('../database');

// POST /api/pacientes — Cadastrar novo paciente
router.post('/', (req, res) => {
    const { nome, sala_id } = req.body;

    if (!nome || !sala_id) {
        return res.status(400).json({ error: 'Nome e sala são obrigatórios.' });
    }

    const db = getDb();
    const sala = db.prepare('SELECT * FROM salas WHERE id = ? AND ativa = 1').get(sala_id);
    if (!sala) {
        return res.status(400).json({ error: 'Sala não encontrada ou inativa.' });
    }

    const senha = getNextSenha();

    const result = db.prepare(`
    INSERT INTO pacientes (senha, nome, sala_id, status, data_cadastro)
    VALUES (?, ?, ?, 'aguardando', datetime('now', 'localtime'))
  `).run(senha, nome.trim(), sala_id);

    const paciente = db.prepare('SELECT p.*, s.nome as sala_nome FROM pacientes p JOIN salas s ON p.sala_id = s.id WHERE p.id = ?')
        .get(result.lastInsertRowid);

    // Notify all clients
    const io = req.app.get('io');
    if (io) io.emit('atualizar-painel');

    res.json({ success: true, paciente });
});

// GET /api/pacientes — Listar pacientes (com filtros)
router.get('/', (req, res) => {
    const { status, sala_id, busca, data } = req.query;
    const db = getDb();

    let query = `
    SELECT p.*, s.nome as sala_nome
    FROM pacientes p
    LEFT JOIN salas s ON p.sala_id = s.id
    WHERE 1=1
  `;
    const params = [];

    // Default: today only
    if (data === 'todos') {
        // No date filter
    } else if (data) {
        query += ` AND date(p.data_cadastro) = date(?)`;
        params.push(data);
    } else {
        query += ` AND date(p.data_cadastro) = date('now', 'localtime')`;
    }

    if (status && status !== 'todos') {
        query += ` AND p.status = ?`;
        params.push(status);
    }

    if (sala_id) {
        query += ` AND p.sala_id = ?`;
        params.push(sala_id);
    }

    if (busca) {
        query += ` AND (p.nome LIKE ? OR p.senha LIKE ?)`;
        params.push(`%${busca}%`, `%${busca}%`);
    }

    query += ` ORDER BY p.id DESC`;

    const pacientes = db.prepare(query).all(...params);
    res.json(pacientes);
});

// GET /api/pacientes/:id
router.get('/:id', (req, res) => {
    const db = getDb();
    const paciente = db.prepare(`
    SELECT p.*, s.nome as sala_nome
    FROM pacientes p
    LEFT JOIN salas s ON p.sala_id = s.id
    WHERE p.id = ?
  `).get(req.params.id);

    if (!paciente) {
        return res.status(404).json({ error: 'Paciente não encontrado.' });
    }

    res.json(paciente);
});

// PUT /api/pacientes/:id
router.put('/:id', (req, res) => {
    const { nome, sala_id, status } = req.body;
    const db = getDb();

    const paciente = db.prepare('SELECT * FROM pacientes WHERE id = ?').get(req.params.id);
    if (!paciente) {
        return res.status(404).json({ error: 'Paciente não encontrado.' });
    }

    const updates = [];
    const params = [];

    if (nome) { updates.push('nome = ?'); params.push(nome.trim()); }
    if (sala_id) { updates.push('sala_id = ?'); params.push(sala_id); }
    if (status) {
        updates.push('status = ?');
        params.push(status);
        if (status === 'chamado') {
            updates.push("data_chamada = datetime('now', 'localtime')");
        } else if (status === 'atendido') {
            updates.push("data_atendido = datetime('now', 'localtime')");
        }
    }

    if (updates.length === 0) {
        return res.status(400).json({ error: 'Nenhum campo para atualizar.' });
    }

    params.push(req.params.id);
    db.prepare(`UPDATE pacientes SET ${updates.join(', ')} WHERE id = ?`).run(...params);

    const io = req.app.get('io');
    if (io) io.emit('atualizar-painel');

    res.json({ success: true });
});

// DELETE /api/pacientes/:id
router.delete('/:id', (req, res) => {
    const db = getDb();
    const result = db.prepare('DELETE FROM pacientes WHERE id = ?').run(req.params.id);

    if (result.changes === 0) {
        return res.status(404).json({ error: 'Paciente não encontrado.' });
    }

    const io = req.app.get('io');
    if (io) io.emit('atualizar-painel');

    res.json({ success: true });
});

// POST /api/pacientes/chamar — Chamar próximo por sala
router.post('/chamar', (req, res) => {
    const { sala_id } = req.body;
    const db = getDb();

    let query = `
    SELECT p.*, s.nome as sala_nome
    FROM pacientes p
    JOIN salas s ON p.sala_id = s.id
    WHERE p.status = 'aguardando'
    AND date(p.data_cadastro) = date('now', 'localtime')
  `;
    const params = [];

    if (sala_id) {
        query += ` AND p.sala_id = ?`;
        params.push(sala_id);
    }

    query += ` ORDER BY p.id ASC LIMIT 1`;

    const paciente = db.prepare(query).get(...params);

    if (!paciente) {
        return res.status(404).json({ error: 'Nenhum paciente aguardando.' });
    }

    db.prepare(`
    UPDATE pacientes SET status = 'chamado', data_chamada = datetime('now', 'localtime')
    WHERE id = ?
  `).run(paciente.id);

    const io = req.app.get('io');
    if (io) {
        io.emit('nova-chamada', {
            id: paciente.id,
            senha: paciente.senha,
            paciente: paciente.nome,
            sala: paciente.sala_nome,
            salaId: paciente.sala_id,
            timestamp: Date.now()
        });
        io.emit('atualizar-painel');
    }

    res.json({ success: true, paciente });
});

// POST /api/pacientes/rechamar
router.post('/rechamar', (req, res) => {
    const db = getDb();

    const ultimo = db.prepare(`
    SELECT p.*, s.nome as sala_nome
    FROM pacientes p
    JOIN salas s ON p.sala_id = s.id
    WHERE p.status = 'chamado'
    AND date(p.data_cadastro) = date('now', 'localtime')
    ORDER BY p.data_chamada DESC
    LIMIT 1
  `).get();

    if (!ultimo) {
        return res.status(404).json({ error: 'Nenhum paciente para rechamar.' });
    }

    const io = req.app.get('io');
    if (io) {
        io.emit('nova-chamada', {
            id: ultimo.id,
            senha: ultimo.senha,
            paciente: ultimo.nome,
            sala: ultimo.sala_nome,
            salaId: ultimo.sala_id,
            timestamp: Date.now()
        });
    }

    res.json({ success: true, paciente: ultimo });
});

// POST /api/pacientes/atender/:id
router.post('/atender/:id', (req, res) => {
    const db = getDb();

    const result = db.prepare(`
    UPDATE pacientes SET status = 'atendido', data_atendido = datetime('now', 'localtime')
    WHERE id = ? AND status = 'chamado'
  `).run(req.params.id);

    if (result.changes === 0) {
        return res.status(404).json({ error: 'Paciente não encontrado ou não está chamado.' });
    }

    const io = req.app.get('io');
    if (io) io.emit('atualizar-painel');

    res.json({ success: true });
});

// POST /api/pacientes/reset — Reset manual
router.post('/reset', (req, res) => {
    const db = getDb();

    db.prepare(`
    UPDATE pacientes SET status = 'arquivado'
    WHERE status IN ('aguardando', 'chamado')
    AND date(data_cadastro) = date('now', 'localtime')
  `).run();

    db.prepare("UPDATE configuracoes SET valor = '1' WHERE chave = 'proximo_numero'").run();

    const io = req.app.get('io');
    if (io) io.emit('atualizar-painel');

    res.json({ success: true, message: 'Senhas resetadas.' });
});

module.exports = router;
