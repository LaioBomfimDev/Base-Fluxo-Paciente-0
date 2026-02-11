/**
 * ============================================
 *  ROTAS DE CONFIGURAÇÕES — /api/configuracoes
 * ============================================
 * 
 * Endpoints para ler e salvar configurações do sistema
 * (nome da clínica, mensagem da TV, prefixo de senha, etc.)
 * 
 * Controle de acesso:
 *   - GET: qualquer usuário autenticado
 *   - PUT: master pode alterar tudo; coordenador NÃO pode
 *     alterar nome_clinica nem mensagem_tv
 */

const router = require('express').Router();
const { getDb } = require('../database');
const { updateLicense } = require('../licenseUtils');

/**
 * GET /api/configuracoes
 * Retorna todas as configurações como um objeto { chave: valor }.
 */
router.get('/', (req, res) => {
    const db = getDb();
    const configs = db.prepare('SELECT * FROM configuracoes').all();

    // Converte array de {chave, valor} para objeto {chave: valor}
    const configMap = {};
    configs.forEach(c => configMap[c.chave] = c.valor);
    res.json(configMap);
});

/**
 * PUT /api/configuracoes
 * Salva uma ou mais configurações de uma vez.
 * Body: { "nome_clinica": "Clínica ABC", "mensagem_tv": "Aguarde..." }
 * 
 * Restrição: coordenadores NÃO podem alterar 'nome_clinica' nem 'mensagem_tv'.
 * Essas chaves são reservadas ao master.
 */
router.put('/', (req, res) => {
    const db = getDb();
    const role = req.session.role || 'recepcao';

    // Chaves restritas — somente master pode alterar
    const chavesRestritas = ['nome_clinica', 'mensagem_tv'];

    // Verifica se o coordenador está tentando alterar chaves restritas
    if (role === 'coordenador') {
        const tentouAlterar = Object.keys(req.body).some(chave => chavesRestritas.includes(chave));
        if (tentouAlterar) {
            return res.status(403).json({ error: 'Sem permissão para alterar nome da clínica ou mensagem da TV.' });
        }
    }

    // Recepcionista não pode alterar configurações
    if (role === 'recepcao') {
        return res.status(403).json({ error: 'Sem permissão para alterar configurações.' });
    }

    const update = db.prepare('INSERT OR REPLACE INTO configuracoes (chave, valor) VALUES (?, ?)');

    // Usa transação para garantir que todas as configs sejam salvas atomicamente
    const transaction = db.transaction((configs) => {
        Object.entries(configs).forEach(([chave, valor]) => {
            update.run(chave, String(valor));
        });
    });

    transaction(req.body);

    // Notifica a TV para recarregar slides/configs (via Socket.IO)
    const io = req.app.get('io');
    if (io) io.emit('atualizar-slides');

    res.json({ success: true });
});

/**
 * POST /api/configuracoes/licenca
 * Atualiza a chave de licença do sistema.
 * Restrito ao usuário MASTER.
 */
router.post('/licenca', (req, res) => {
    const role = req.session.role;

    // Apenas Master pode atualizar licença
    if (role !== 'master') {
        return res.status(403).json({ error: 'Apenas o Administrador Master pode gerenciar a licença.' });
    }

    const { licenseKey } = req.body;
    if (!licenseKey) {
        return res.status(400).json({ error: 'Chave de licença não fornecida.' });
    }

    const result = updateLicense(licenseKey);

    if (result.success) {
        res.json({ success: true, message: 'Licença atualizada com sucesso!' });
    } else {
        res.status(400).json({ error: result.error || 'Falha ao atualizar licença.' });
    }
});

module.exports = router;
