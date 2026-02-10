const Database = require('better-sqlite3');
const path = require('path');
const crypto = require('crypto');

const DB_PATH = path.join(__dirname, '..', 'fluxo_paciente.db');

let db;

function getDb() {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    db.pragma('foreign_keys = ON');
    initTables();
    seedData();
  }
  return db;
}

function initTables() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username VARCHAR(50) UNIQUE NOT NULL,
      senha VARCHAR(255) NOT NULL,
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS salas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome VARCHAR(100) NOT NULL,
      descricao TEXT,
      ativa BOOLEAN DEFAULT 1,
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS pacientes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      senha VARCHAR(10) NOT NULL,
      nome VARCHAR(255) NOT NULL,
      sala_id INTEGER,
      status VARCHAR(20) DEFAULT 'aguardando',
      data_cadastro DATETIME DEFAULT CURRENT_TIMESTAMP,
      data_chamada DATETIME,
      data_atendido DATETIME,
      FOREIGN KEY (sala_id) REFERENCES salas(id)
    );

    CREATE TABLE IF NOT EXISTS slides (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nome_original VARCHAR(255),
      caminho VARCHAR(500),
      tipo VARCHAR(20) NOT NULL DEFAULT 'image',
      url_youtube VARCHAR(500),
      ordem INTEGER DEFAULT 0,
      ativo BOOLEAN DEFAULT 1,
      criado_em DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS configuracoes (
      chave VARCHAR(100) PRIMARY KEY,
      valor TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_pacientes_data ON pacientes(data_cadastro);
    CREATE INDEX IF NOT EXISTS idx_pacientes_status ON pacientes(status);
    CREATE INDEX IF NOT EXISTS idx_pacientes_sala ON pacientes(sala_id);
    CREATE INDEX IF NOT EXISTS idx_slides_ordem ON slides(ordem);
  `);

  // Migration: add mudo column if missing
  try {
    db.exec(`ALTER TABLE slides ADD COLUMN mudo BOOLEAN DEFAULT 0`);
  } catch (e) {
    // Column already exists
  }
}

function seedData() {
  const userCount = db.prepare('SELECT COUNT(*) as count FROM usuarios').get();
  if (userCount.count === 0) {
    const insert = db.prepare('INSERT INTO usuarios (username, senha) VALUES (?, ?)');
    const hashPassword = (pwd) => crypto.createHash('sha256').update(pwd).digest('hex');

    insert.run('usuario1', hashPassword('teste123'));
    insert.run('usuario2', hashPassword('teste123'));
    insert.run('usuario3', hashPassword('teste123'));
    console.log('✅ 3 usuários criados (usuario1, usuario2, usuario3)');
  }

  const configCount = db.prepare('SELECT COUNT(*) as count FROM configuracoes').get();
  if (configCount.count === 0) {
    const insertConfig = db.prepare('INSERT OR IGNORE INTO configuracoes (chave, valor) VALUES (?, ?)');
    insertConfig.run('slide_tempo', '5000');
    insertConfig.run('prefixo_senha', 'A');
    insertConfig.run('proximo_numero', '1');
    insertConfig.run('nome_clinica', 'Clínica FluxoPaciente');
    insertConfig.run('mensagem_tv', 'Aguarde ser chamado');
    console.log('✅ Configurações padrão criadas');
  }
}

function getNextSenha() {
  const prefixo = db.prepare("SELECT valor FROM configuracoes WHERE chave = 'prefixo_senha'").get();
  const numero = db.prepare("SELECT valor FROM configuracoes WHERE chave = 'proximo_numero'").get();

  const nextNum = parseInt(numero.valor);
  const senha = `${prefixo.valor}${String(nextNum).padStart(3, '0')}`;

  db.prepare("UPDATE configuracoes SET valor = ? WHERE chave = 'proximo_numero'").run(String(nextNum + 1));

  return senha;
}

function resetSenhasDiarias() {
  const today = new Date().toISOString().split('T')[0];

  db.prepare(`
    UPDATE pacientes SET status = 'arquivado'
    WHERE status IN ('aguardando', 'chamado')
    AND date(data_cadastro) < date('now')
  `).run();

  db.prepare("UPDATE configuracoes SET valor = '1' WHERE chave = 'proximo_numero'").run();

  console.log(`🔄 Reset diário executado em ${today}`);
}

function limparDadosAntigos(meses) {
  const result = db.prepare(`
    DELETE FROM pacientes
    WHERE data_cadastro < datetime('now', '-' || ? || ' months')
  `).run(meses);

  console.log(`🗑️ ${result.changes} registros antigos removidos (>${meses} meses)`);
}

module.exports = {
  getDb,
  getNextSenha,
  resetSenhasDiarias,
  limparDadosAntigos
};
