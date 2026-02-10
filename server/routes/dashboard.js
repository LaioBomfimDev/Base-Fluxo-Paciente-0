const router = require('express').Router();
const { getDb } = require('../database');

// GET /api/dashboard/resumo
router.get('/resumo', (req, res) => {
  const db = getDb();
  const today = new Date().toISOString().split('T')[0];

  // Total patients today
  const totalHoje = db.prepare(`
    SELECT COUNT(*) as total FROM pacientes
    WHERE date(data_cadastro) = date('now', 'localtime')
  `).get();

  // By status
  const porStatus = db.prepare(`
    SELECT status, COUNT(*) as total FROM pacientes
    WHERE date(data_cadastro) = date('now', 'localtime')
    GROUP BY status
  `).all();

  // By room
  const porSala = db.prepare(`
    SELECT s.nome, COUNT(p.id) as total
    FROM salas s
    LEFT JOIN pacientes p ON p.sala_id = s.id
      AND date(p.data_cadastro) = date('now', 'localtime')
    WHERE s.ativa = 1
    GROUP BY s.id
    ORDER BY total DESC
  `).all();

  // Average wait time (for attended patients)
  const tempoMedio = db.prepare(`
    SELECT AVG(
      (julianday(data_chamada) - julianday(data_cadastro)) * 24 * 60
    ) as minutos
    FROM pacientes
    WHERE status IN ('chamado', 'atendido')
    AND data_chamada IS NOT NULL
    AND date(data_cadastro) = date('now', 'localtime')
  `).get();

  // Last called
  const ultimoChamado = db.prepare(`
    SELECT p.*, s.nome as sala_nome
    FROM pacientes p
    LEFT JOIN salas s ON p.sala_id = s.id
    WHERE p.status = 'chamado'
    AND date(p.data_cadastro) = date('now', 'localtime')
    ORDER BY p.data_chamada DESC
    LIMIT 1
  `).get();

  // Waiting patients
  const aguardando = db.prepare(`
    SELECT COUNT(*) as total FROM pacientes
    WHERE status = 'aguardando'
    AND date(data_cadastro) = date('now', 'localtime')
  `).get();

  // Attended patients
  const atendidos = db.prepare(`
    SELECT COUNT(*) as total FROM pacientes
    WHERE status = 'atendido'
    AND date(data_cadastro) = date('now', 'localtime')
  `).get();

  res.json({
    data: today,
    totalHoje: totalHoje.total,
    aguardando: aguardando.total,
    atendidos: atendidos.total,
    porStatus,
    porSala,
    tempoMedioEspera: tempoMedio.minutos ? Math.round(tempoMedio.minutos) : 0,
    ultimoChamado
  });
});

// GET /api/dashboard/export-csv
router.get('/export-csv', (req, res) => {
  const { data } = req.query;
  const db = getDb();

  let query = `
    SELECT p.senha, p.nome, s.nome as sala, p.status,
           p.data_cadastro, p.data_chamada, p.data_atendido
    FROM pacientes p
    LEFT JOIN salas s ON p.sala_id = s.id
  `;
  const params = [];

  if (data) {
    query += ` WHERE date(p.data_cadastro) = date(?)`;
    params.push(data);
  } else {
    query += ` WHERE date(p.data_cadastro) = date('now', 'localtime')`;
  }

  query += ` ORDER BY p.id ASC`;

  const pacientes = db.prepare(query).all(...params);

  // Build CSV (semicolon delimiter for Brazilian Excel)
  const headers = 'Senha;Nome;Sala;Status;Cadastro;Chamada;Atendido\n';
  const rows = pacientes.map(p =>
    `${p.senha};${p.nome};${p.sala || ''};${p.status};${p.data_cadastro || ''};${p.data_chamada || ''};${p.data_atendido || ''}`
  ).join('\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename=relatorio-${data || 'hoje'}.csv`);
  res.send('\uFEFF' + headers + rows); // BOM for Excel UTF-8
});

module.exports = router;
