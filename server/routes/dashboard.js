/**
 * ============================================
 *  ROTAS DO DASHBOARD — /api/dashboard
 * ============================================
 * 
 * Endpoints para o resumo do dashboard (estatísticas do dia)
 * e exportação de relatórios em formato XLSX (Excel).
 */

const router = require('express').Router();
const { getDb } = require('../database');
const ExcelJS = require('exceljs');

/**
 * GET /api/dashboard/resumo
 * Retorna as estatísticas do dia para o dashboard admin:
 * - Total de pacientes hoje
 * - Quantidade aguardando, atendidos
 * - Distribuição por sala (gráfico de barras)
 * - Tempo médio de espera
 * - Último paciente chamado
 */
router.get('/resumo', (req, res) => {
  const db = getDb();
  const today = new Date().toISOString().split('T')[0];

  // Total de pacientes cadastrados hoje
  const totalHoje = db.prepare(`
    SELECT COUNT(*) as total FROM pacientes
    WHERE date(data_cadastro) = date('now', 'localtime')
  `).get();

  // Contagem por status (aguardando, chamado, atendido)
  const porStatus = db.prepare(`
    SELECT status, COUNT(*) as total FROM pacientes
    WHERE date(data_cadastro) = date('now', 'localtime')
    GROUP BY status
  `).all();

  // Contagem por sala (para o gráfico de barras)
  const porSala = db.prepare(`
    SELECT s.nome, COUNT(p.id) as total
    FROM salas s
    LEFT JOIN pacientes p ON p.sala_id = s.id
      AND date(p.data_cadastro) = date('now', 'localtime')
    WHERE s.ativa = 1
    GROUP BY s.id
    ORDER BY total DESC
  `).all();

  // Tempo médio de espera (em minutos) para pacientes já chamados/atendidos
  const tempoMedio = db.prepare(`
    SELECT AVG(
      (julianday(data_chamada) - julianday(data_cadastro)) * 24 * 60
    ) as minutos
    FROM pacientes
    WHERE status IN ('chamado', 'atendido')
    AND data_chamada IS NOT NULL
    AND date(data_cadastro) = date('now', 'localtime')
  `).get();

  // Último paciente chamado (para exibição no dashboard)
  const ultimoChamado = db.prepare(`
    SELECT p.*, s.nome as sala_nome
    FROM pacientes p
    LEFT JOIN salas s ON p.sala_id = s.id
    WHERE p.status = 'chamado'
    AND date(p.data_cadastro) = date('now', 'localtime')
    ORDER BY p.data_chamada DESC
    LIMIT 1
  `).get();

  // Total de pacientes aguardando
  const aguardando = db.prepare(`
    SELECT COUNT(*) as total FROM pacientes
    WHERE status = 'aguardando'
    AND date(data_cadastro) = date('now', 'localtime')
  `).get();

  // Total de pacientes atendidos
  const atendidos = db.prepare(`
    SELECT COUNT(*) as total FROM pacientes
    WHERE status = 'atendido'
    AND date(data_cadastro) = date('now', 'localtime')
  `).get();

  // Retorna o resumo completo do dashboard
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

/**
 * GET /api/dashboard/export-csv
 * Exporta relatório formatado em XLSX (Excel).
 * 
 * Query params de filtro:
 *   - data: data específica (YYYY-MM-DD)
 *   - data_inicio + data_fim: intervalo de datas
 *   - status: filtrar por status
 *   - sala_id: filtrar por sala
 * 
 * O arquivo gerado inclui:
 *   - Cabeçalho com nome da clínica e data
 *   - Tabela com dados coloridos por status
 *   - Tempo de espera com cores (verde/amarelo/vermelho)
 *   - Linha de sumário com totais e média
 */
router.get('/export-csv', async (req, res) => {
  const { data, data_inicio, data_fim, status, sala_id } = req.query;
  const db = getDb();

  // ── Monta a query com filtros dinâmicos ──
  let query = `
    SELECT p.senha, p.nome, s.nome as sala, p.status,
           p.data_cadastro, p.data_chamada, p.data_atendido
    FROM pacientes p
    LEFT JOIN salas s ON p.sala_id = s.id
  `;
  const params = [];
  const conditions = [];

  // Filtro de data (intervalo ou data específica)
  if (data_inicio && data_fim) {
    conditions.push(`date(p.data_cadastro) >= date(?) AND date(p.data_cadastro) <= date(?)`);
    params.push(data_inicio, data_fim);
  } else if (data) {
    conditions.push(`date(p.data_cadastro) = date(?)`);
    params.push(data);
  } else {
    conditions.push(`date(p.data_cadastro) = date('now', 'localtime')`);
  }

  // Filtro de status
  if (status && status !== 'todos') {
    conditions.push(`p.status = ?`);
    params.push(status);
  }

  // Filtro de sala
  if (sala_id) {
    conditions.push(`p.sala_id = ?`);
    params.push(sala_id);
  }

  // Aplica as condições
  if (conditions.length > 0) {
    query += ` WHERE ` + conditions.join(' AND ');
  }

  query += ` ORDER BY p.id ASC`;

  const pacientes = db.prepare(query).all(...params);

  // Busca o nome da clínica para o cabeçalho do Excel
  const clinicaConfig = db.prepare("SELECT valor FROM configuracoes WHERE chave = 'nome_clinica'").get();
  const clinicaNome = clinicaConfig ? clinicaConfig.valor : 'FluxoPaciente';

  // Formata o rótulo de data para exibição
  let dataLabel;
  if (data_inicio && data_fim) {
    const fmt = (d) => d.split('-').reverse().join('/');
    dataLabel = `${fmt(data_inicio)} a ${fmt(data_fim)}`;
  } else if (data) {
    dataLabel = data.split('-').reverse().join('/');
  } else {
    dataLabel = new Date().toLocaleDateString('pt-BR');
  }

  // ===== Criação da planilha XLSX com ExcelJS =====
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'FluxoPaciente';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Relatório', {
    properties: { defaultRowHeight: 22 },
    views: [{ state: 'frozen', ySplit: 3 }] // Congela as 3 primeiras linhas
  });

  // ── Paleta de cores ──
  const PRIMARY = '1E3A5F';       // Azul marinho escuro
  const PRIMARY_LIGHT = '2D5F8A'; // Azul médio
  const ACCENT = 'F59E0B';        // Âmbar (destaque)
  const BG_LIGHT = 'F1F5F9';      // Cinza claro (linhas alternadas)
  const WHITE = 'FFFFFF';
  const TEXT_DARK = '1E293B';

  // Cores por status do paciente
  const STATUS_COLORS = {
    aguardando: { bg: 'DBEAFE', font: '1D4ED8' },  // Azul
    chamado: { bg: 'FEF3C7', font: '92400E' },      // Âmbar
    atendido: { bg: 'D1FAE5', font: '065F46' },     // Verde
    arquivado: { bg: 'F1F5F9', font: '64748B' },     // Cinza
  };

  // ── Definição das colunas ──
  sheet.columns = [
    { header: '', key: 'senha', width: 12 },
    { header: '', key: 'nome', width: 35 },
    { header: '', key: 'sala', width: 22 },
    { header: '', key: 'status', width: 16 },
    { header: '', key: 'cadastro', width: 22 },
    { header: '', key: 'chamada', width: 22 },
    { header: '', key: 'atendido', width: 22 },
    { header: '', key: 'tempoEspera', width: 18 },
  ];

  // ── Linha 1: Título com nome da clínica ──
  const titleRow = sheet.addRow([`${clinicaNome} — Relatório de Atendimento`]);
  sheet.mergeCells('A1:H1');
  titleRow.height = 36;
  titleRow.getCell(1).font = { name: 'Calibri', size: 16, bold: true, color: { argb: WHITE } };
  titleRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: PRIMARY } };
  titleRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

  // ── Linha 2: Subtítulo com data e horário de geração ──
  const subtitleRow = sheet.addRow([`Data: ${dataLabel}   |   Gerado em: ${new Date().toLocaleString('pt-BR')}`]);
  sheet.mergeCells('A2:H2');
  subtitleRow.height = 26;
  subtitleRow.getCell(1).font = { name: 'Calibri', size: 11, italic: true, color: { argb: WHITE } };
  subtitleRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: PRIMARY_LIGHT } };
  subtitleRow.getCell(1).alignment = { horizontal: 'center', vertical: 'middle' };

  // ── Linha 3: Cabeçalhos das colunas ──
  const headers = ['Senha', 'Nome do Paciente', 'Sala', 'Status', 'Cadastro', 'Chamada', 'Atendido', 'Espera (min)'];
  const headerRow = sheet.addRow(headers);
  headerRow.height = 28;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: PRIMARY } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      bottom: { style: 'medium', color: { argb: ACCENT } }
    };
  });

  // ── Função auxiliar: formata data/hora no padrão brasileiro ──
  function formatDateTime(dt) {
    if (!dt) return '—';
    try {
      const d = new Date(dt);
      return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    } catch {
      return dt;
    }
  }

  // ── Função auxiliar: calcula tempo de espera em minutos ──
  function calcWait(cadastro, chamada) {
    if (!cadastro || !chamada) return '—';
    try {
      const diff = (new Date(chamada) - new Date(cadastro)) / 60000;
      return Math.round(diff);
    } catch {
      return '—';
    }
  }

  // ── Função auxiliar: traduz o status para exibição ──
  function translateStatus(s) {
    const map = { aguardando: 'Aguardando', chamado: 'Chamado', atendido: 'Atendido', arquivado: 'Arquivado' };
    return map[s] || s;
  }

  // ── Linhas de dados (pacientes) ──
  pacientes.forEach((p, i) => {
    const tempoEspera = calcWait(p.data_cadastro, p.data_chamada);
    const row = sheet.addRow([
      p.senha,
      p.nome,
      p.sala || '—',
      translateStatus(p.status),
      formatDateTime(p.data_cadastro),
      formatDateTime(p.data_chamada),
      formatDateTime(p.data_atendido),
      tempoEspera
    ]);

    // Linhas alternadas: cinza claro / branco
    const isEven = i % 2 === 0;
    const rowBg = isEven ? BG_LIGHT : WHITE;

    row.eachCell((cell, colNumber) => {
      cell.font = { name: 'Calibri', size: 10.5, color: { argb: TEXT_DARK } };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: rowBg } };
      cell.alignment = { vertical: 'middle', horizontal: colNumber === 2 ? 'left' : 'center' };
      cell.border = {
        bottom: { style: 'thin', color: { argb: 'E2E8F0' } }
      };
    });

    // Célula de status: cor de fundo de acordo com o status
    const statusCell = row.getCell(4);
    const sc = STATUS_COLORS[p.status] || STATUS_COLORS.arquivado;
    statusCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: sc.bg } };
    statusCell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: sc.font } };

    // Senha em negrito
    row.getCell(1).font = { name: 'Calibri', size: 11, bold: true, color: { argb: TEXT_DARK } };

    // Tempo de espera com cores: verde (<15min), amarelo (15-30min), vermelho (>30min)
    const waitCell = row.getCell(8);
    if (typeof tempoEspera === 'number') {
      waitCell.font = {
        name: 'Calibri', size: 10.5, bold: true,
        color: { argb: tempoEspera > 30 ? 'DC2626' : tempoEspera > 15 ? 'D97706' : '059669' }
      };
    }
  });

  // ── Linha de sumário (totais) ──
  const lastDataRow = sheet.lastRow.number;
  sheet.addRow([]); // Linha em branco separadora

  const summaryRow = sheet.addRow([
    'TOTAL',
    `${pacientes.length} pacientes`,
    '', '', '', '', '', ''
  ]);

  // Conta pacientes por status
  const counts = { aguardando: 0, chamado: 0, atendido: 0 };
  pacientes.forEach(p => { if (counts[p.status] !== undefined) counts[p.status]++; });

  summaryRow.getCell(3).value = `Aguardando: ${counts.aguardando}`;
  summaryRow.getCell(4).value = `Chamados: ${counts.chamado}`;
  summaryRow.getCell(5).value = `Atendidos: ${counts.atendido}`;

  // Calcula a média de tempo de espera
  const waitTimes = pacientes
    .map(p => calcWait(p.data_cadastro, p.data_chamada))
    .filter(t => typeof t === 'number');
  const avgWait = waitTimes.length > 0 ? Math.round(waitTimes.reduce((a, b) => a + b, 0) / waitTimes.length) : 0;
  summaryRow.getCell(8).value = `Média: ${avgWait} min`;

  // Estiliza a linha de sumário
  summaryRow.height = 28;
  summaryRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: WHITE } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: PRIMARY } };
    cell.alignment = { horizontal: 'center', vertical: 'middle' };
    cell.border = {
      top: { style: 'medium', color: { argb: ACCENT } }
    };
  });

  // ── Envia o arquivo XLSX como download ──
  const filename = `relatorio-${data || 'hoje'}.xlsx`;
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.setHeader('Content-Disposition', `attachment; filename=${filename}`);

  await workbook.xlsx.write(res);
  res.end();
});

module.exports = router;
