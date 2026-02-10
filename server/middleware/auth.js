function requireAuth(req, res, next) {
    if (req.session && req.session.userId) {
        return next();
    }

    // API requests get 401
    if (req.path.startsWith('/api/')) {
        return res.status(401).json({ error: 'Não autorizado. Faça login.' });
    }

    // Page requests get redirected
    return res.redirect('/login');
}

module.exports = { requireAuth };
