const router = require('express').Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getDb } = require('../database');
const { requireAuth } = require('../middleware/auth');

const UPLOAD_DIR = path.join(__dirname, '..', '..', 'public', 'uploads', 'slides');

// Ensure upload directory exists
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Multer config — no file size limit for videos
const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => {
        const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${path.extname(file.originalname)}`;
        cb(null, uniqueName);
    }
});

const fileFilter = (req, file, cb) => {
    const allowedTypes = /\.(jpg|jpeg|png|gif|webp|bmp|mp4|webm|avi|mov|mkv)$/i;
    if (allowedTypes.test(path.extname(file.originalname))) {
        cb(null, true);
    } else {
        cb(new Error('Tipo de arquivo não suportado. Use imagens ou vídeos.'), false);
    }
};

const upload = multer({ storage, fileFilter });

// GET /api/slides — Listar todos os slides (admin view)
router.get('/', (req, res) => {
    const db = getDb();
    const slides = db.prepare('SELECT * FROM slides ORDER BY ordem ASC').all();
    res.json(slides);
});

// POST /api/slides/upload — Upload de arquivo (imagem ou vídeo)
router.post('/upload', requireAuth, upload.single('arquivo'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
    }

    const db = getDb();
    const maxOrdem = db.prepare('SELECT MAX(ordem) as max FROM slides').get();
    const ordem = (maxOrdem.max || 0) + 1;

    const isVideo = /\.(mp4|webm|avi|mov|mkv)$/i.test(req.file.originalname);
    const tipo = isVideo ? 'video' : 'image';

    const result = db.prepare(`
    INSERT INTO slides (nome_original, caminho, tipo, ordem)
    VALUES (?, ?, ?, ?)
  `).run(req.file.originalname, `/uploads/slides/${req.file.filename}`, tipo, ordem);

    const slide = db.prepare('SELECT * FROM slides WHERE id = ?').get(result.lastInsertRowid);

    const io = req.app.get('io');
    if (io) io.emit('atualizar-slides');

    res.json({ success: true, slide });
});

// POST /api/slides/youtube — Adicionar link do YouTube
router.post('/youtube', requireAuth, (req, res) => {
    const { url, titulo } = req.body;

    if (!url) {
        return res.status(400).json({ error: 'URL do YouTube é obrigatória.' });
    }

    // Extract YouTube video/playlist/live ID
    const youtubeId = extractYoutubeId(url);
    if (!youtubeId) {
        return res.status(400).json({ error: 'URL do YouTube inválida. Use links de vídeos, lives ou playlists.' });
    }

    const db = getDb();
    const maxOrdem = db.prepare('SELECT MAX(ordem) as max FROM slides').get();
    const ordem = (maxOrdem.max || 0) + 1;

    const result = db.prepare(`
    INSERT INTO slides (nome_original, tipo, url_youtube, ordem)
    VALUES (?, 'youtube', ?, ?)
  `).run(titulo || `YouTube: ${youtubeId.id}`, url.trim(), ordem);

    const slide = db.prepare('SELECT * FROM slides WHERE id = ?').get(result.lastInsertRowid);

    const io = req.app.get('io');
    if (io) io.emit('atualizar-slides');

    res.json({ success: true, slide });
});

// PUT /api/slides/reorder — Reordenar slides
router.put('/reorder', requireAuth, (req, res) => {
    const { ordem } = req.body; // Array of { id, ordem }

    if (!Array.isArray(ordem)) {
        return res.status(400).json({ error: 'Array de ordem é obrigatório.' });
    }

    const db = getDb();
    const update = db.prepare('UPDATE slides SET ordem = ? WHERE id = ?');

    const transaction = db.transaction((items) => {
        items.forEach(item => {
            update.run(item.ordem, item.id);
        });
    });

    transaction(ordem);

    const io = req.app.get('io');
    if (io) io.emit('atualizar-slides');

    res.json({ success: true });
});

// PUT /api/slides/:id — Toggle ativo/mudo
router.put('/:id', requireAuth, (req, res) => {
    const { ativo, mudo } = req.body;
    const db = getDb();
    const updates = [];
    const params = [];

    if (ativo !== undefined) {
        updates.push('ativo = ?');
        params.push(ativo ? 1 : 0);
    }
    if (mudo !== undefined) {
        updates.push('mudo = ?');
        params.push(mudo ? 1 : 0);
    }

    if (updates.length === 0) {
        return res.status(400).json({ error: 'Nenhum campo para atualizar.' });
    }

    params.push(req.params.id);
    db.prepare(`UPDATE slides SET ${updates.join(', ')} WHERE id = ?`).run(...params);

    const io = req.app.get('io');
    if (io) io.emit('atualizar-slides');

    res.json({ success: true });
});

// DELETE /api/slides/:id
router.delete('/:id', requireAuth, (req, res) => {
    const db = getDb();
    const slide = db.prepare('SELECT * FROM slides WHERE id = ?').get(req.params.id);

    if (!slide) {
        return res.status(404).json({ error: 'Slide não encontrado.' });
    }

    // Delete file if it's an upload
    if (slide.caminho) {
        const filePath = path.join(__dirname, '..', '..', 'public', slide.caminho);
        if (fs.existsSync(filePath)) {
            fs.unlinkSync(filePath);
        }
    }

    db.prepare('DELETE FROM slides WHERE id = ?').run(req.params.id);

    const io = req.app.get('io');
    if (io) io.emit('atualizar-slides');

    res.json({ success: true });
});

// Helper: Extract YouTube ID from various URL formats
function extractYoutubeId(url) {
    const patterns = [
        // Standard video: youtube.com/watch?v=ID
        { regex: /(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/, type: 'video' },
        // Playlist: youtube.com/playlist?list=ID
        { regex: /youtube\.com\/playlist\?list=([\w-]+)/, type: 'playlist' },
        // Live: youtube.com/live/ID
        { regex: /youtube\.com\/live\/([\w-]+)/, type: 'live' },
        // Embed: youtube.com/embed/ID
        { regex: /youtube\.com\/embed\/([\w-]+)/, type: 'video' },
        // Shorts
        { regex: /youtube\.com\/shorts\/([\w-]+)/, type: 'video' },
    ];

    for (const pattern of patterns) {
        const match = url.match(pattern.regex);
        if (match) {
            return { id: match[1], type: pattern.type };
        }
    }

    return null;
}

module.exports = router;
