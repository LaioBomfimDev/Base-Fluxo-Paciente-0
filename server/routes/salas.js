/**
 * ============================================
 *  ROTAS DE SALAS — /api/salas
 * ============================================
 * 
 * CRUD completo para salas/consultórios do sistema.
 * Inclui contagem de pacientes aguardando por sala.
 */

const router = require('express').Router();
const { getDb } = require('../database');
const { requireRole } = require('../middleware/auth');

/**
 * POST /api/salas
 * Cria uma nova sala/consultório.
 * Body: { nome: "Consultório 1", descricao: "Dr. João" }
 */
router.post('/', requireRole('master', 'coordenador'), (req, res) => {
    const { nome, descricao } = req.body;

    // Validação: nome é obrigatório
    if (!nome) {
        return res.status(400).json({ error: 'Nome da sala é obrigatório.' });
    }

    const db = getDb();
    const result = db.prepare('INSERT INTO salas (nome, descricao) VALUES (?, ?)')
        .run(nome.trim(), descricao || '');

    // Retorna a sala criada com seu ID
    const sala = db.prepare('SELECT * FROM salas WHERE id = ?').get(result.lastInsertRowid);
    res.json({ success: true, sala });
});

/**
 * GET /api/salas
 * Lista todas as salas com a contagem de pacientes aguardando em cada uma.
 */
router.get('/', (req, res) => {
    const db = getDb();
    const salas = db.prepare('SELECT * FROM salas ORDER BY nome').all();

    // Conta quantos pacientes estão aguardando por sala (apenas do dia atual)
    const counts = db.prepare(`
    SELECT sala_id, COUNT(*) as aguardando
    FROM pacientes
    WHERE status = 'aguardando'
    AND date(data_cadastro) = date('now', 'localtime')
    GROUP BY sala_id
  `).all();

    // Converte para um mapa { sala_id: contagem }
    const countMap = {};
    counts.forEach(c => countMap[c.sala_id] = c.aguardando);

    // Adiciona a contagem de aguardando em cada sala
    const salasComContagem = salas.map(s => ({
        ...s,
        aguardando: countMap[s.id] || 0
    }));

    res.json(salasComContagem);
});

/**
 * PUT /api/salas/:id
 * Atualiza uma sala existente (nome, descrição, status ativa/inativa).
 * Body: { nome: "Novo nome", descricao: "Nova desc", ativa: false }
 */
router.put('/:id', requireRole('master', 'coordenador'), (req, res) => {
    const { nome, descricao, ativa } = req.body;
    const db = getDb();

    // Verifica se a sala existe
    const sala = db.prepare('SELECT * FROM salas WHERE id = ?').get(req.params.id);
    if (!sala) {
        return res.status(404).json({ error: 'Sala não encontrada.' });
    }

    // Monta a query de atualização dinamicamente (apenas campos enviados)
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

/**
 * DELETE /api/salas/:id
 * Exclui uma sala. Bloqueia exclusão se houver pacientes ativos nela.
 */
router.delete('/:id', requireRole('master', 'coordenador'), (req, res) => {
    const db = getDb();

    // Verifica se há pacientes ativos (aguardando ou chamados) nesta sala
    const activePacientes = db.prepare(`
    SELECT COUNT(*) as count FROM pacientes
    WHERE sala_id = ? AND status IN ('aguardando', 'chamado')
  `).get(req.params.id);

    if (activePacientes.count > 0) {
        return res.status(400).json({
            error: `Sala possui ${activePacientes.count} paciente(s) ativo(s). Finalize-os antes de excluir.`
        });
    }

    // Exclui a sala
    const result = db.prepare('DELETE FROM salas WHERE id = ?').run(req.params.id);

    if (result.changes === 0) {
        return res.status(404).json({ error: 'Sala não encontrada.' });
    }

    res.json({ success: true });
});

module.exports = router;
