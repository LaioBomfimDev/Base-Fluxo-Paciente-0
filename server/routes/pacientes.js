/**
 * ============================================
 *  ROTAS DE PACIENTES — /api/pacientes
 * ============================================
 * 
 * CRUD completo de pacientes + ações de chamada,
 * rechamada, atendimento e reset diário.
 * Inclui filtros por data, sala, status e busca textual.
 */

const router = require('express').Router();
const { getDb, getNextSenha } = require('../database');
const { requireRole } = require('../middleware/auth');

/**
 * POST /api/pacientes
 * Cadastra um novo paciente na fila de espera.
 * Gera automaticamente a próxima senha sequencial.
 * Body: { nome: "João Silva", sala_id: 1 }
 */
router.post('/', (req, res) => {
    const { nome, sala_id } = req.body;

    // Validação: nome e sala são obrigatórios
    if (!nome || !sala_id) {
        return res.status(400).json({ error: 'Nome e sala são obrigatórios.' });
    }

    const db = getDb();

    // Verifica se a sala existe e está ativa
    const sala = db.prepare('SELECT * FROM salas WHERE id = ? AND ativa = 1').get(sala_id);
    if (!sala) {
        return res.status(400).json({ error: 'Sala não encontrada ou inativa.' });
    }

    // Gera a próxima senha (ex: A001, A002...)
    const senha = getNextSenha();

    // Insere o paciente com status 'aguardando' e data/hora atual
    const result = db.prepare(`
    INSERT INTO pacientes (senha, nome, sala_id, status, data_cadastro)
    VALUES (?, ?, ?, 'aguardando', datetime('now', 'localtime'))
  `).run(senha, nome.trim(), sala_id);

    // Busca o paciente recém-criado com o nome da sala
    const paciente = db.prepare('SELECT p.*, s.nome as sala_nome FROM pacientes p JOIN salas s ON p.sala_id = s.id WHERE p.id = ?')
        .get(result.lastInsertRowid);

    // Notifica todos os clientes conectados para atualizar a fila
    const io = req.app.get('io');
    if (io) io.emit('atualizar-painel');

    res.json({ success: true, paciente });
});

/**
 * GET /api/pacientes
 * Lista pacientes com filtros opcionais.
 * Query params:
 *   - busca: texto para buscar por nome ou senha
 *   - sala_id: filtrar por sala específica
 *   - status: filtrar por status (aguardando, chamado, atendido)
 *   - data: data específica (YYYY-MM-DD) ou 'todos' (sem filtro de data)
 *   - data_inicio + data_fim: intervalo de datas (YYYY-MM-DD)
 * 
 * Padrão: retorna apenas pacientes do dia atual.
 */
router.get('/', (req, res) => {
    const { status, sala_id, busca, data, data_inicio, data_fim } = req.query;
    const db = getDb();

    let query = `
    SELECT p.*, s.nome as sala_nome
    FROM pacientes p
    LEFT JOIN salas s ON p.sala_id = s.id
    WHERE 1=1
  `;
    const params = [];

    // Filtro por intervalo de datas
    if (data_inicio && data_fim) {
        query += ` AND date(p.data_cadastro) >= date(?) AND date(p.data_cadastro) <= date(?)`;
        params.push(data_inicio, data_fim);
    } else if (data === 'todos') {
        // Sem filtro de data — mostra todos os registros
    } else if (data) {
        // Data específica
        query += ` AND date(p.data_cadastro) = date(?)`;
        params.push(data);
    } else {
        // Padrão: apenas o dia de hoje
        query += ` AND date(p.data_cadastro) = date('now', 'localtime')`;
    }

    // Filtro por status
    if (status && status !== 'todos') {
        query += ` AND p.status = ?`;
        params.push(status);
    }

    // Filtro por sala
    if (sala_id) {
        query += ` AND p.sala_id = ?`;
        params.push(sala_id);
    }

    // Busca textual: por nome ou senha do paciente
    if (busca) {
        query += ` AND (p.nome LIKE ? OR p.senha LIKE ?)`;
        params.push(`%${busca}%`, `%${busca}%`);
    }

    // Ordena do mais recente ao mais antigo
    query += ` ORDER BY p.id DESC`;

    const pacientes = db.prepare(query).all(...params);
    res.json(pacientes);
});

/**
 * GET /api/pacientes/:id
 * Retorna um paciente específico pelo ID.
 */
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

/**
 * PUT /api/pacientes/:id
 * Atualiza dados de um paciente (nome, sala, status).
 * Quando o status muda para 'chamado', registra data_chamada.
 * Quando o status muda para 'atendido', registra data_atendido.
 */
router.put('/:id', (req, res) => {
    const { nome, sala_id, status } = req.body;
    const db = getDb();

    // Verifica se o paciente existe
    const paciente = db.prepare('SELECT * FROM pacientes WHERE id = ?').get(req.params.id);
    if (!paciente) {
        return res.status(404).json({ error: 'Paciente não encontrado.' });
    }

    // Monta a query de atualização dinamicamente
    const updates = [];
    const params = [];

    if (nome) { updates.push('nome = ?'); params.push(nome.trim()); }
    if (sala_id) { updates.push('sala_id = ?'); params.push(sala_id); }
    if (status) {
        updates.push('status = ?');
        params.push(status);
        // Registra timestamps automáticos ao mudar de status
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

    // Notifica todos os clientes
    const io = req.app.get('io');
    if (io) io.emit('atualizar-painel');

    res.json({ success: true });
});

/**
 * DELETE /api/pacientes/:id
 * Exclui um registro de paciente.
 */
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

/**
 * POST /api/pacientes/chamar
 * Chama o próximo paciente aguardando (por ordem de chegada).
 * Opcionalmente filtra por sala (se sala_id for informado).
 * Atualiza status para 'chamado' e emite evento na TV.
 */
router.post('/chamar', (req, res) => {
    const { sala_id } = req.body;
    const db = getDb();

    // Busca o próximo paciente aguardando (mais antigo primeiro)
    let query = `
    SELECT p.*, s.nome as sala_nome
    FROM pacientes p
    JOIN salas s ON p.sala_id = s.id
    WHERE p.status = 'aguardando'
    AND date(p.data_cadastro) = date('now', 'localtime')
  `;
    const params = [];

    // Se sala_id foi informado, filtra pela sala
    if (sala_id) {
        query += ` AND p.sala_id = ?`;
        params.push(sala_id);
    }

    query += ` ORDER BY p.id ASC LIMIT 1`;

    const paciente = db.prepare(query).get(...params);

    if (!paciente) {
        return res.status(404).json({ error: 'Nenhum paciente aguardando.' });
    }

    // Atualiza status para 'chamado'
    db.prepare(`
    UPDATE pacientes SET status = 'chamado', data_chamada = datetime('now', 'localtime')
    WHERE id = ?
  `).run(paciente.id);

    // Emite chamada na TV e atualiza painéis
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

/**
 * POST /api/pacientes/rechamar
 * Re-envia a chamada do último paciente chamado na TV.
 * Não altera o banco — apenas repete o anúncio.
 */
router.post('/rechamar', (req, res) => {
    const db = getDb();

    // Busca o último paciente chamado hoje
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

    // Re-emite a chamada na TV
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

/**
 * POST /api/pacientes/atender/:id
 * Marca um paciente como 'atendido'.
 * Só funciona se o paciente estiver com status 'chamado'.
 */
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

/**
 * POST /api/pacientes/reset
 * Reset manual: arquiva todos os pacientes pendentes do dia
 * e reinicia a numeração de senhas para 1.
 */
router.post('/reset', requireRole('master', 'coordenador'), (req, res) => {
    const db = getDb();

    // Arquiva todos que estão aguardando ou chamados hoje
    db.prepare(`
    UPDATE pacientes SET status = 'arquivado'
    WHERE status IN ('aguardando', 'chamado')
    AND date(data_cadastro) = date('now', 'localtime')
  `).run();

    // Reinicia o contador de senhas
    db.prepare("UPDATE configuracoes SET valor = '1' WHERE chave = 'proximo_numero'").run();

    const io = req.app.get('io');
    if (io) io.emit('atualizar-painel');

    res.json({ success: true, message: 'Senhas resetadas.' });
});

module.exports = router;
