require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const session = require('express-session');
const path = require('path');
const cron = require('node-cron');
const { getDb, resetSenhasDiarias, limparDadosAntigos } = require('./database');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const RETENTION_MONTHS = parseInt(process.env.DATA_RETENTION_MONTHS) || 6;

// Initialize database
getDb();

// Middleware
const sessionMiddleware = session({
    secret: process.env.SESSION_SECRET || 'fluxo-paciente-fallback-secret',
    resave: false,
    saveUninitialized: false,
    cookie: {
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
});

app.use(sessionMiddleware);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, '..', 'public')));

// Share session with Socket.io
io.engine.use(sessionMiddleware);

// Make io available in routes
app.set('io', io);

// View routes (HTML pages)
const { requireAuth } = require('./middleware/auth');

app.get('/', (req, res) => {
    if (req.session && req.session.userId) {
        return res.redirect('/admin');
    }
    res.redirect('/login');
});

app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'views', 'login.html'));
});

app.get('/admin', requireAuth, (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'views', 'admin.html'));
});

app.get('/tv', (req, res) => {
    res.sendFile(path.join(__dirname, '..', 'views', 'tv.html'));
});

// Public TV API (no auth required)
app.get('/api/tv/estado', (req, res) => {
    const db = getDb();
    // Current call
    const chamadaAtual = db.prepare(`
        SELECT p.*, s.nome as sala_nome FROM pacientes p
        JOIN salas s ON p.sala_id = s.id
        WHERE p.status = 'chamado' AND date(p.data_cadastro) = date('now', 'localtime')
        ORDER BY p.data_chamada DESC LIMIT 1
    `).get();

    // History (last 5 called, skip current)
    const historico = db.prepare(`
        SELECT p.senha, p.nome, s.nome as sala_nome FROM pacientes p
        JOIN salas s ON p.sala_id = s.id
        WHERE p.status = 'chamado' AND date(p.data_cadastro) = date('now', 'localtime')
        ORDER BY p.data_chamada DESC LIMIT 5 OFFSET 1
    `).all();

    // Configs
    const configs = {};
    db.prepare('SELECT chave, valor FROM configuracoes').all().forEach(c => {
        configs[c.chave] = c.valor;
    });

    res.json({ chamadaAtual, historico, configs });
});

app.get('/api/tv/slides', (req, res) => {
    const db = getDb();
    const slides = db.prepare('SELECT * FROM slides WHERE ativo = 1 ORDER BY ordem ASC').all();
    res.json(slides);
});

// Protected API routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/pacientes', requireAuth, require('./routes/pacientes'));
app.use('/api/salas', requireAuth, require('./routes/salas'));
app.use('/api/slides', requireAuth, require('./routes/slides'));
app.use('/api/dashboard', requireAuth, require('./routes/dashboard'));
app.use('/api/configuracoes', requireAuth, require('./routes/configuracoes'));

// Socket.io connection
io.on('connection', (socket) => {
    console.log(`🔌 Cliente conectado: ${socket.id}`);

    socket.on('chamar-paciente', (data) => {
        const db = getDb();
        const { salaId } = data;

        const paciente = db.prepare(`
      SELECT p.*, s.nome as sala_nome
      FROM pacientes p
      JOIN salas s ON p.sala_id = s.id
      WHERE p.sala_id = ? AND p.status = 'aguardando'
      AND date(p.data_cadastro) = date('now', 'localtime')
      ORDER BY p.id ASC
      LIMIT 1
    `).get(salaId);

        if (paciente) {
            db.prepare(`
        UPDATE pacientes SET status = 'chamado', data_chamada = datetime('now', 'localtime')
        WHERE id = ?
      `).run(paciente.id);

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
    });

    socket.on('rechamar-ultimo', () => {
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

        if (ultimo) {
            io.emit('nova-chamada', {
                id: ultimo.id,
                senha: ultimo.senha,
                paciente: ultimo.nome,
                sala: ultimo.sala_nome,
                salaId: ultimo.sala_id,
                timestamp: Date.now()
            });
        }
    });

    socket.on('chamar-paciente-especifico', (data) => {
        const db = getDb();
        const { pacienteId } = data;

        const paciente = db.prepare(`
      SELECT p.*, s.nome as sala_nome
      FROM pacientes p
      JOIN salas s ON p.sala_id = s.id
      WHERE p.id = ?
    `).get(pacienteId);

        if (paciente) {
            db.prepare(`
        UPDATE pacientes SET status = 'chamado', data_chamada = datetime('now', 'localtime')
        WHERE id = ?
      `).run(paciente.id);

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
    });

    socket.on('atualizar-tv-config', () => {
        io.emit('atualizar-tv-config');
    });

    socket.on('disconnect', () => {
        console.log(`❌ Cliente desconectado: ${socket.id}`);
    });
});

// Cron: Reset diário à meia-noite
cron.schedule('0 0 * * *', () => {
    console.log('⏰ Executando reset diário...');
    resetSenhasDiarias();
    io.emit('atualizar-painel');
});

// Cron: Limpeza mensal no dia 1 às 01:00
cron.schedule('0 1 1 * *', () => {
    console.log('⏰ Executando limpeza de dados antigos...');
    limparDadosAntigos(RETENTION_MONTHS);
});

// Start server
server.listen(PORT, HOST, () => {
    const networkInterfaces = require('os').networkInterfaces();
    const localIp = Object.values(networkInterfaces)
        .flat()
        .find(i => i.family === 'IPv4' && !i.internal);

    console.log('\n╔══════════════════════════════════════════════╗');
    console.log('║   🏥 FluxoPaciente - Sistema de Gestão       ║');
    console.log('╠══════════════════════════════════════════════╣');
    console.log(`║   Local:   http://localhost:${PORT}             ║`);
    if (localIp) {
        console.log(`║   Rede:    http://${localIp.address}:${PORT}       ║`);
    }
    console.log(`║   TV:      http://localhost:${PORT}/tv            ║`);
    console.log('╠══════════════════════════════════════════════╣');
    console.log('║   Logins: usuario1 / usuario2 / usuario3      ║');
    console.log('║   Senha:  teste123                            ║');
    console.log('╚══════════════════════════════════════════════╝\n');
});
