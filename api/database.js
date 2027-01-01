
const { DatabaseSync: Database } = require("node:sqlite");
const path = require("path");
const fs = require("fs");

// =====================================
// CONFIGURAÇÃO DO BANCO
// =====================================

const pastaDados = process.env.DATA_DIR || __dirname;

fs.mkdirSync(pastaDados, { recursive: true });

const caminhoBanco = path.join(
    pastaDados,
    "sistema-escolar.db"
);

const db = new Database(caminhoBanco);

db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA busy_timeout = 5000;");

// =====================================
// FUNÇÃO PARA ADICIONAR COLUNAS
// =====================================

function adicionarColunas(tabela, colunas) {
    const existentes = db.prepare(
        `PRAGMA table_info(${tabela})`
    ).all();

    for (const [nome, tipo] of colunas) {
        if (!existentes.some(coluna => coluna.name === nome)) {
            db.exec(
                `ALTER TABLE "${tabela}" ADD COLUMN "${nome}" ${tipo}`
            );
        }
    }
}

// =====================================
// TABELA DE USUÁRIOS
// =====================================

db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        senha TEXT NOT NULL,
        cpf TEXT,
        telefone TEXT,
        perfil TEXT,
        escola TEXT,
        status TEXT NOT NULL DEFAULT 'Ativo'
    );
`);

adicionarColunas("usuarios", [
    ["cpf", "TEXT"],
    ["telefone", "TEXT"],
    ["perfil", "TEXT"],
    ["escola", "TEXT"],
    ["status", "TEXT NOT NULL DEFAULT 'Ativo'"]
]);

// =====================================
// TABELA DE ESCOLAS
// =====================================

db.exec(`
    CREATE TABLE IF NOT EXISTS escolas (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        cidade TEXT NOT NULL DEFAULT '',
        codigo TEXT,
        endereco TEXT,
        telefone TEXT,
        diretor TEXT,
        status TEXT NOT NULL DEFAULT 'ativa'
    );
`);

adicionarColunas("escolas", [
    ["cidade", "TEXT NOT NULL DEFAULT ''"],
    ["codigo", "TEXT"],
    ["endereco", "TEXT"],
    ["telefone", "TEXT"],
    ["diretor", "TEXT"],
    ["status", "TEXT NOT NULL DEFAULT 'ativa'"]
]);

// =====================================
// TABELA DE ALUNOS
// =====================================

db.exec(`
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
        senha TEXT,
        FOREIGN KEY (escola_id)
            REFERENCES escolas(id)
            ON DELETE RESTRICT
    );
`);

adicionarColunas("alunos", [
    ["data_nascimento", "TEXT"],
    ["cpf", "TEXT"],
    ["sexo", "TEXT"],
    ["responsavel", "TEXT"],
    ["telefone", "TEXT"],
    ["endereco", "TEXT"],
    ["escola_id", "INTEGER"],
    ["status", "TEXT NOT NULL DEFAULT 'Ativo'"],
    ["senha", "TEXT"]
]);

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

        FOREIGN KEY (aluno_id)
            REFERENCES alunos(id)
            ON DELETE RESTRICT,

        FOREIGN KEY (escola_id)
            REFERENCES escolas(id)
            ON DELETE RESTRICT
    );
`);

adicionarColunas("matriculas", [
    ["numero", "TEXT"],
    ["aluno_id", "INTEGER"],
    ["escola_id", "INTEGER"],
    ["ano_letivo", "INTEGER"],
    ["serie", "TEXT"],
    ["turma", "TEXT"],
    ["data_matricula", "TEXT"],
    ["status", "TEXT NOT NULL DEFAULT 'Ativa'"]
]);

// =====================================
// TABELA DE CONFIGURAÇÕES
// =====================================

db.exec(`
    CREATE TABLE IF NOT EXISTS configuracoes (
        id INTEGER PRIMARY KEY,
        nome TEXT NOT NULL DEFAULT 'Sistema Escolar',
        email TEXT NOT NULL DEFAULT '',
        tema TEXT NOT NULL DEFAULT 'Claro',
        notificacoes TEXT NOT NULL DEFAULT 'Ativadas'
    );
`);

adicionarColunas("configuracoes", [
    ["nome", "TEXT NOT NULL DEFAULT 'Sistema Escolar'"],
    ["email", "TEXT NOT NULL DEFAULT ''"],
    ["tema", "TEXT NOT NULL DEFAULT 'Claro'"],
    ["notificacoes", "TEXT NOT NULL DEFAULT 'Ativadas'"]
]);

// =====================================
// CONFIGURAÇÕES PADRÃO
// =====================================

db.prepare(`
    INSERT OR IGNORE INTO configuracoes
    (id, nome, email, tema, notificacoes)
    VALUES (
        1,
        'Sistema Escolar',
        '',
        'Claro',
        'Ativadas'
    )
`).run();

// =====================================
// ÍNDICES
// =====================================

db.exec(`
    CREATE INDEX IF NOT EXISTS idx_usuarios_email
    ON usuarios(email);

    CREATE INDEX IF NOT EXISTS idx_alunos_escola
    ON alunos(escola_id);

    CREATE INDEX IF NOT EXISTS idx_matriculas_aluno
    ON matriculas(aluno_id);

    CREATE INDEX IF NOT EXISTS idx_matriculas_escola
    ON matriculas(escola_id);

    CREATE INDEX IF NOT EXISTS idx_matriculas_numero
    ON matriculas(numero);
`);

// =====================================
// VERIFICAÇÃO DO BANCO
// =====================================

const integridade = db.prepare(
    "PRAGMA integrity_check"
).get();

if (integridade.integrity_check !== "ok") {
    throw new Error("O banco de dados apresenta problemas de integridade.");
}

console.log("Banco de dados conectado!");
console.log("Tabelas verificadas!");
console.log("Estrutura do sistema escolar preparada!");

// =====================================
// EXPORTAR BANCO
// =====================================

module.exports = db;
