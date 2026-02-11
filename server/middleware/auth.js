/**
 * ============================================
 *  MIDDLEWARE DE AUTENTICAÇÃO E AUTORIZAÇÃO
 * ============================================
 * 
 * Verifica se o usuário está logado e se possui o nível
 * de acesso (role) necessário para acessar a rota.
 * 
 * Roles disponíveis: master, coordenador, recepcao
 */

/**
 * Middleware que exige autenticação.
 * - Requisições à API: retorna JSON com status 401
 * - Requisições de página: redireciona para /login
 */
function requireAuth(req, res, next) {
    // Se a sessão existe e tem userId, está autenticado
    if (req.session && req.session.userId) {
        return next();
    }

    // Requisições à API recebem erro 401 (Não autorizado)
    if (req.path.startsWith('/api/')) {
        return res.status(401).json({ error: 'Não autorizado. Faça login.' });
    }

    // Requisições de página são redirecionadas para o login
    return res.redirect('/login');
}

/**
 * Fábrica de middleware que exige um nível de acesso específico.
 * Verifica se o role do usuário está na lista de roles permitidos.
 * 
 * Uso: requireRole('master', 'coordenador')
 * 
 * @param {...string} roles - Roles permitidos para acessar a rota
 * @returns {Function} Middleware do Express
 */
function requireRole(...roles) {
    return (req, res, next) => {
        // Primeiro verifica se está autenticado
        if (!req.session || !req.session.userId) {
            return res.status(401).json({ error: 'Não autorizado. Faça login.' });
        }

        // Verifica se o role do usuário está na lista permitida
        if (!roles.includes(req.session.role)) {
            return res.status(403).json({ error: 'Sem permissão para esta ação.' });
        }

        next();
    };
}

module.exports = { requireAuth, requireRole };
