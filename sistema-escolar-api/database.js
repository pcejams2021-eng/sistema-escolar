
const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

// =====================================
// CONFIGURAÇÃO DO BANCO DE DADOS
// =====================================

const pastaDados = process.env.DATA_DIR || __dirname;

if (!fs.existsSync(pastaDados)) {
    fs.mkdirSync(pastaDados, { recursive: true });
}

const caminhoBanco = path.join(
    pastaDados,
    "sistema-escolar.db"
);

const db = new Database(caminhoBanco);

db.pragma("foreign_keys = ON");

// =====================================
// CRIAR TABELAS
// =====================================

db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        senha TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Ativo'
    );

    CREATE TABLE IF NOT EXISTS escolas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        cidade TEXT NOT NULL,
        codigo TEXT,
        endereco TEXT,
        telefone TEXT,
        diretor TEXT,
        status TEXT NOT NULL DEFAULT 'ativa'
    );

    CREATE TABLE IF NOT EXISTS alunos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        data_nascimento TEXT,
        cpf TEXT,
        sexo TEXT,
        responsavel TEXT,
        telefone TEXT,
        endereco TEXT,
        escola_id INTEGER,
        status TEXT NOT NULL DEFAULT 'Ativo',
        FOREIGN KEY (escola_id)
            REFERENCES escolas(id)
    );

    CREATE TABLE IF NOT EXISTS configuracoes (
        id INTEGER PRIMARY KEY,
        nome TEXT NOT NULL DEFAULT 'Sistema Escolar',
        email TEXT NOT NULL DEFAULT '',
        tema TEXT NOT NULL DEFAULT 'Claro',
        notificacoes TEXT NOT NULL DEFAULT 'Ativadas'
    );
`);

// =====================================
// ATUALIZAR USUÁRIOS
// =====================================

function adicionarColunas(tabela, colunas) {
    const existentes = db.prepare(
        `PRAGMA table_info(${tabela})`
    ).all();

    colunas.forEach(([nome, tipo]) => {
        if (!existentes.some(c => c.name === nome)) {
            db.exec(
                `ALTER TABLE ${tabela} ADD COLUMN ${nome} ${tipo}`
            );
        }
    });
}

adicionarColunas("usuarios", [
    ["cpf", "TEXT"],
    ["telefone", "TEXT"],
    ["perfil", "TEXT"],
    ["escola", "TEXT"],
    ["status", "TEXT NOT NULL DEFAULT 'Ativo'"]
]);

// =====================================
// ATUALIZAR ESCOLAS
// =====================================

adicionarColunas("escolas", [
    ["codigo", "TEXT"],
    ["endereco", "TEXT"],
    ["telefone", "TEXT"],
    ["diretor", "TEXT"],
    ["status", "TEXT NOT NULL DEFAULT 'ativa'"]
]);

 // =====================================
 // ATUALIZAR ALUNOS
 // =====================================

adicionarColunas("alunos", [
    ["senha", "TEXT"]
]);
// =====================================
// CONFIGURAÇÕES PADRÃO
// =====================================

db.prepare(`
    INSERT OR IGNORE INTO configuracoes
    (id, nome, email, tema, notificacoes)
    VALUES (1, 'Sistema Escolar', '', 'Claro', 'Ativadas')
`).run();

// =====================================
// EXPORTAR BANCO
// =====================================

// =====================================
// TABELA DE MATRÍCULAS
// =====================================

db.exec(`
    CREATE TABLE IF NOT EXISTS matriculas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        numero TEXT NOT NULL UNIQUE,
        aluno_id INTEGER NOT NULL,
        escola_id INTEGER NOT NULL,
        ano_letivo INTEGER NOT NULL,
        serie TEXT NOT NULL,
        turma TEXT NOT NULL,
        data_matricula TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'Ativa',

        FOREIGN KEY (aluno_id) REFERENCES alunos(id),
        FOREIGN KEY (escola_id) REFERENCES escolas(id)
    );
`);
module.exports = db;