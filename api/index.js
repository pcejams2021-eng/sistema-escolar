require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const { DatabaseSync: Database } = require("node:sqlite");

// =====================================
// CONFIGURAÇÃO DO BANCO (SQLITE NATIVO)
// =====================================

const pastaDados = process.env.DATA_DIR || "/tmp";
fs.mkdirSync(pastaDados, { recursive: true });

const caminhoBanco = path.join(pastaDados, "sistema-escolar.db");
const db = new Database(caminhoBanco);

db.exec("PRAGMA foreign_keys = ON;");
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA busy_timeout = 5000;");

function adicionarColunas(tabela, colunas) {
    const existentes = db.prepare(`PRAGMA table_info(${tabela})`).all();
    for (const [nome, tipo] of colunas) {
        if (!existentes.some(coluna => coluna.name === nome)) {
            db.exec(`ALTER TABLE "${tabela}" ADD COLUMN "${nome}" ${tipo}`);
        }
    }
}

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
        FOREIGN KEY (escola_id) REFERENCES escolas(id) ON DELETE RESTRICT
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
        FOREIGN KEY (aluno_id) REFERENCES alunos(id) ON DELETE RESTRICT,
        FOREIGN KEY (escola_id) REFERENCES escolas(id) ON DELETE RESTRICT
    );
`);

db.exec(`
    CREATE TABLE IF NOT EXISTS configuracoes (
        id INTEGER PRIMARY KEY,
        nome TEXT NOT NULL DEFAULT 'Sistema Escolar',
        email TEXT NOT NULL DEFAULT '',
        tema TEXT NOT NULL DEFAULT 'Claro',
        notificacoes TEXT NOT NULL DEFAULT 'Ativadas'
    );
`);

db.prepare(`
    INSERT OR IGNORE INTO configuracoes (id, nome, email, tema, notificacoes)
    VALUES (1, 'Sistema Escolar', '', 'Claro', 'Ativadas')
`).run();

db.exec(`
    CREATE INDEX IF NOT EXISTS idx_usuarios_email ON usuarios(email);
    CREATE INDEX IF NOT EXISTS idx_alunos_escola ON alunos(escola_id);
    CREATE INDEX IF NOT EXISTS idx_matriculas_aluno ON matriculas(aluno_id);
    CREATE INDEX IF NOT EXISTS idx_matriculas_escola ON matriculas(escola_id);
    CREATE INDEX IF NOT EXISTS idx_matriculas_numero ON matriculas(numero);
`);

// =====================================
// CONFIGURAÇÕES DO SERVIDOR
// =====================================

const app = express();
const EMAIL_ADMIN = "gyvaldo2011@gmail.com";

const pastaSistema = path.join(__dirname, "..");
const pastaBackups = path.join("/tmp", "backups");
const pastaTemporaria = path.join("/tmp", "backups-temporarios");

const SEGREDO = process.env.ADMIN_TOKEN_SECRET;

if (!SEGREDO || SEGREDO.length < 32) {
    throw new Error("Configure ADMIN_TOKEN_SECRET com pelo menos 32 caracteres.");
}

for (const pasta of [pastaBackups, pastaTemporaria]) {
    fs.mkdirSync(pasta, { recursive: true });
}

app.disable("x-powered-by");
app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.static(pastaSistema));

// =====================================
// FUNÇÕES AUXILIARES
// =====================================

function erroServidor(res, erro, mensagem) {
    console.error(erro);
    if (!res.headersSent) {
        res.status(500).json({ mensagem });
    }
}

function validarId(id) {
    return Number.isInteger(id) && id > 0;
}

function texto(valor) {
    return typeof valor === "string" ? valor.trim() : "";
}

function validarEscolaAluno(id) {
    if (id === null) return true;
    if (!validarId(id)) return false;
    return Boolean(db.prepare("SELECT id FROM escolas WHERE id = ?").get(id));
}

// =====================================
// AUTENTICAÇÃO POR TOKEN
// =====================================

function criarToken(usuario, tipo = "admin") {
    const agora = Math.floor(Date.now() / 1000);
    const payload = Buffer.from(JSON.stringify({
        id: usuario.id,
        tipo,
        iat: agora,
        exp: agora + 60 * 60 * 8
    })).toString("base64url");

    const assinatura = crypto
        .createHmac("sha256", SEGREDO)
        .update(payload)
        .digest("base64url");

    return `${payload}.${assinatura}`;
}

function verificarToken(token) {
    if (typeof token !== "string") return null;
    const partes = token.split(".");
    if (partes.length !== 2) return null;

    const [payload, assinatura] = partes;
    const esperada = crypto
        .createHmac("sha256", SEGREDO)
        .update(payload)
        .digest("base64url");

    const a = Buffer.from(assinatura);
    const b = Buffer.from(esperada);

    if (a.length !== b.length) return null;
    if (!crypto.timingSafeEqual(a, b)) return null;

    try {
        const dados = JSON.parse(Buffer.from(payload, "base64url").toString());
        if (!Number.isInteger(dados.id)) return null;
        if (dados.exp <= Math.floor(Date.now() / 1000)) return null;
        return dados;
    } catch {
        return null;
    }
}

function autenticar(req, res, next) {
    const cabecalho = req.headers.authorization || "";
    const token = cabecalho.startsWith("Bearer ") ? cabecalho.slice(7) : "";
    const dados = verificarToken(token);

    if (!dados || dados.tipo !== "admin") {
        return res.status(401).json({
            mensagem: "Acesso não autorizado. Faça login novamente."
        });
    }

    req.usuario = dados;
    next();
}

const admin = [autenticar];

// =====================================
// ADMINISTRADOR PRINCIPAL PERMANENTE
// =====================================

async function garantirAdministrador() {
    const senha = process.env.ADMIN_SENHA;

    let usuario = db.prepare(`
        SELECT id, senha FROM usuarios WHERE email = ?
    `).get(EMAIL_ADMIN);

    if (!usuario) {
        if (!senha || senha.length < 8) {
            throw new Error("Configure ADMIN_SENHA com pelo menos 8 caracteres.");
        }

        const hash = await bcrypt.hash(senha, 12);

        db.prepare(`
            INSERT INTO usuarios (nome, email, senha, perfil, status)
            VALUES (?, ?, ?, ?, ?)
        `).run("Givaldo Silva", EMAIL_ADMIN, hash, "Administrador Principal", "Ativo");
    } else {
        db.prepare(`
            UPDATE usuarios
            SET perfil = 'Administrador Principal', status = 'Ativo'
            WHERE id = ?
        `).run(usuario.id);
    }
}

let adminGarantido = false;
app.use(async (req, res, next) => {
    if (!adminGarantido) {
        try {
            await garantirAdministrador();
            adminGarantido = true;
        } catch (erro) {
            return erroServidor(res, erro, erro.message || "Erro ao inicializar administrador.");
        }
    }
    next();
});

// =====================================
// LOGIN ADMINISTRATIVO
// =====================================

app.post("/api/login", async (req, res) => {
    const email = texto(req.body.email).toLowerCase();
    const senha = req.body.senha;

    if (!email || typeof senha !== "string" || !senha) {
        return res.status(400).json({ mensagem: "E-mail e senha são obrigatórios." });
    }

    try {
        const usuario = db.prepare(`
            SELECT id, nome, email, senha, perfil, status
            FROM usuarios
            WHERE email = ?
        `).get(email);

        if (!usuario || usuario.status !== "Ativo") {
            return res.status(401).json({ mensagem: "E-mail ou senha incorretos." });
        }

        let correta;
        if (usuario.senha.startsWith("$2")) {
            correta = await bcrypt.compare(senha, usuario.senha);
        } else {
            correta = senha === usuario.senha;
        }

        if (!correta) {
            return res.status(401).json({ mensagem: "E-mail ou senha incorretos." });
        }

        if (!usuario.senha.startsWith("$2")) {
            const hash = await bcrypt.hash(senha, 12);
            db.prepare("UPDATE usuarios SET senha = ? WHERE id = ?").run(hash, usuario.id);
        }

        delete usuario.senha;

        res.json({
            mensagem: "Login realizado com sucesso!",


