
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const Database = require("better-sqlite3");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

const db = require("./database");
const app = express();

// =====================================
// CONFIGURAÇÕES
// =====================================

const PORTA = Number(process.env.PORT || 3000);
const EMAIL_ADMIN = "gyvaldo2011@gmail.com";

const pastaSistema = path.join(__dirname, "..");
const pastaBackups = path.join(__dirname, "backups");
const pastaTemporaria = path.join(__dirname, "backups-temporarios");

const SEGREDO = process.env.ADMIN_TOKEN_SECRET;

if (!SEGREDO || SEGREDO.length < 32) {
    throw new Error(
        "Configure ADMIN_TOKEN_SECRET com pelo menos 32 caracteres."
    );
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

    return Boolean(
        db.prepare("SELECT id FROM escolas WHERE id = ?").get(id)
    );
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
        const dados = JSON.parse(
            Buffer.from(payload, "base64url").toString()
        );

        if (!Number.isInteger(dados.id)) return null;
        if (dados.exp <= Math.floor(Date.now() / 1000)) return null;

        return dados;
    } catch {
        return null;
    }
}

function autenticar(req, res, next) {
    const cabecalho = req.headers.authorization || "";

    const token = cabecalho.startsWith("Bearer ")
        ? cabecalho.slice(7)
        : "";

    const dados = verificarToken(token);

    if (!dados || dados.tipo !== "admin") {
        return res.status(401).json({
            mensagem: "Acesso não autorizado. Faça login novamente."
        });
    }

    req.usuario = dados;

    next();
}

function somenteAdministrador(req, res, next) {
    if (
        req.usuario.perfil !== "Administrador Principal" &&
        req.usuario.perfil !== "Administrador"
    ) {
        return res.status(403).json({
            mensagem: "Você não tem permissão para esta operação."
        });
    }

    next();
}

// Todas as rotas administrativas abaixo precisam de autenticação.
const admin = [autenticar];

// =====================================
// ADMINISTRADOR PRINCIPAL PERMANENTE
// =====================================

async function garantirAdministrador() {
    const senha = process.env.ADMIN_SENHA;

    let usuario = db.prepare(`
        SELECT id, senha
        FROM usuarios
        WHERE email = ?
    `).get(EMAIL_ADMIN);

    if (!usuario) {
        if (!senha || senha.length < 8) {
            throw new Error(
                "Configure ADMIN_SENHA com pelo menos 8 caracteres."
            );
        }

        const hash = await bcrypt.hash(senha, 12);

        db.prepare(`
            INSERT INTO usuarios (
                nome, email, senha, perfil, status
            )
            VALUES (?, ?, ?, ?, ?)
        `).run(
            "Givaldo Silva",
            EMAIL_ADMIN,
            hash,
            "Administrador Principal",
            "Ativo"
        );

        console.log("Administrador principal criado!");
    } else {
        db.prepare(`
            UPDATE usuarios
            SET perfil = 'Administrador Principal',
                status = 'Ativo'
            WHERE id = ?
        `).run(usuario.id);

        console.log("Administrador principal protegido!");
    }
}

// =====================================
// PÁGINA INICIAL
// =====================================

app.get("/", (req, res) => {
    res.sendFile(path.join(pastaSistema, "index.html"));
});
let adminGarantido = false;
app.use(async (req, res, next) => {
    if (!adminGarantido) {
        try {
            await garantirAdministrador();
            adminGarantido = true;
        } catch (erro) {
            return erroServidor(res, erro, "Erro ao inicializar administrador.");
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
        return res.status(400).json({
            mensagem: "E-mail e senha são obrigatórios."
        });
    }

    try {
        const usuario = db.prepare(`
            SELECT id, nome, email, senha, perfil, status
            FROM usuarios
            WHERE email = ?
        `).get(email);

        if (!usuario || usuario.status !== "Ativo") {
            return res.status(401).json({
                mensagem: "E-mail ou senha incorretos."
            });
        }

        let correta;

        if (usuario.senha.startsWith("$2")) {
            correta = await bcrypt.compare(senha, usuario.senha);
        } else {
            correta = senha === usuario.senha;
        }

        if (!correta) {
            return res.status(401).json({
                mensagem: "E-mail ou senha incorretos."
            });
        }

        if (!usuario.senha.startsWith("$2")) {
            const hash = await bcrypt.hash(senha, 12);

            db.prepare(`
                UPDATE usuarios SET senha = ? WHERE id = ?
            `).run(hash, usuario.id);
        }

        delete usuario.senha;

        res.json({
            mensagem: "Login realizado com sucesso!",
            token: criarToken(usuario),
            usuario
        });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao realizar login.");
    }
});

// =====================================
// USUÁRIO LOGADO
// =====================================

app.get("/api/me", admin, (req, res) => {
    res.json(req.usuario);
});

// =====================================
// USUÁRIOS - LISTAR
// =====================================

app.get("/api/usuarios", admin, (req, res) => {
    try {
        const usuarios = db.prepare(`
            SELECT id, nome, email, cpf, telefone,
                   perfil, escola, status
            FROM usuarios
            ORDER BY id
        `).all();

        res.json(usuarios);
    } catch (erro) {
        erroServidor(res, erro, "Erro ao listar usuários.");
    }
});

// =====================================
// USUÁRIOS - CADASTRAR
// =====================================

app.post("/api/usuarios", admin, async (req, res) => {
    const {
        nome, email, senha, cpf, telefone, perfil, escola
    } = req.body;

    if (
        !texto(nome) ||
        !texto(email) ||
        typeof senha !== "string" ||
        senha.length < 8
    ) {
        return res.status(400).json({
            mensagem: "Informe nome, e-mail e senha com pelo menos 8 caracteres."
        });
    }

    try {
        const hash = await bcrypt.hash(senha, 12);

        const resultado = db.prepare(`
            INSERT INTO usuarios (
                nome, email, senha, cpf, telefone,
                perfil, escola, status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, 'Ativo')
        `).run(
            texto(nome),
            texto(email).toLowerCase(),
            hash,
            cpf || null,
            telefone || null,
            perfil || null,
            escola || null
        );

        res.status(201).json({
            mensagem: "Usuário cadastrado com sucesso!",
            id: resultado.lastInsertRowid
        });

    } catch (erro) {
        res.status(400).json({
            mensagem: "Não foi possível cadastrar. Verifique se o e-mail já existe."
        });
    }
});

// =====================================
// USUÁRIOS - EDITAR
// =====================================

app.put("/api/usuarios/:id", admin, (req, res) => {
    const id = Number(req.params.id);
    const { nome, email, cpf, telefone, perfil, escola } = req.body;

    if (!validarId(id) || !texto(nome) || !texto(email)) {
        return res.status(400).json({
            mensagem: "Dados inválidos."
        });
    }

    try {
        const alvo = db.prepare(`
            SELECT id, perfil, email FROM usuarios WHERE id = ?
        `).get(id);

        if (!alvo) {
            return res.status(404).json({
                mensagem: "Usuário não encontrado."
            });
        }

        if (
            alvo.perfil === "Administrador Principal" &&
            id !== req.usuario.id
        ) {
            return res.status(403).json({
                mensagem: "Somente o próprio administrador principal pode editar seus dados."
            });
        }

        if (
            alvo.perfil === "Administrador Principal" &&
            texto(email).toLowerCase() !== EMAIL_ADMIN
        ) {
            return res.status(403).json({
                mensagem: "O e-mail principal não pode ser alterado."
            });
        }

        db.prepare(`
            UPDATE usuarios
            SET nome = ?, email = ?, cpf = ?,
                telefone = ?, perfil = ?, escola = ?
            WHERE id = ?
        `).run(
            texto(nome),
            texto(email).toLowerCase(),
            cpf || null,
            telefone || null,
            alvo.perfil === "Administrador Principal"
                ? "Administrador Principal"
                : perfil || null,
            escola || null,
            id
        );

        res.json({ mensagem: "Usuário atualizado com sucesso!" });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao atualizar usuário.");
    }
});

// =====================================
// USUÁRIOS - STATUS
// =====================================

app.patch("/api/usuarios/:id/status", admin, (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body;

    if (!validarId(id) || !["Ativo", "Inativo"].includes(status)) {
        return res.status(400).json({ mensagem: "Dados inválidos." });
    }

    try {
        const usuario = db.prepare(`
            SELECT perfil FROM usuarios WHERE id = ?
        `).get(id);

        if (!usuario) {
            return res.status(404).json({
                mensagem: "Usuário não encontrado."
            });
        }

        if (usuario.perfil === "Administrador Principal" && status !== "Ativo") {
            return res.status(403).json({
                mensagem: "O administrador principal não pode ser desativado."
            });
        }

        db.prepare(`
            UPDATE usuarios SET status = ? WHERE id = ?
        `).run(status, id);

        res.json({ mensagem: "Status atualizado!", status });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao alterar status.");
    }
});

// =====================================
// USUÁRIOS - EXCLUIR
// =====================================

app.delete("/api/usuarios/:id", admin, (req, res) => {
    const id = Number(req.params.id);

    if (!validarId(id)) {
        return res.status(400).json({ mensagem: "ID inválido." });
    }

    try {
        const usuario = db.prepare(`
            SELECT perfil FROM usuarios WHERE id = ?
        `).get(id);

        if (!usuario) {
            return res.status(404).json({
                mensagem: "Usuário não encontrado."
            });
        }

        if (usuario.perfil === "Administrador Principal") {
            return res.status(403).json({
                mensagem: "O administrador principal não pode ser excluído."
            });
        }

        db.prepare("DELETE FROM usuarios WHERE id = ?").run(id);

        res.json({ mensagem: "Usuário excluído com sucesso!" });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao excluir usuário.");
    }
});

// =====================================
// ESCOLAS - LISTAR
// =====================================

app.get("/api/escolas", admin, (req, res) => {
    try {
        const escolas = db.prepare(`
            SELECT id, nome, cidade, codigo,
                   endereco, telefone, diretor, status
            FROM escolas ORDER BY id
        `).all();

        res.json(escolas);
    } catch (erro) {
        erroServidor(res, erro, "Erro ao listar escolas.");
    }
});

// =====================================
// ESCOLAS - CADASTRAR
// =====================================

app.post("/api/escolas", admin, (req, res) => {
    const { nome, codigo, cidade, endereco, telefone, diretor, status } = req.body;

    if (
        !texto(nome) || !texto(codigo) ||
        !texto(endereco) || !texto(telefone) ||
        !texto(diretor) ||
        !["ativa", "inativa"].includes(status)
    ) {
        return res.status(400).json({
            mensagem: "Preencha corretamente os campos da escola."
        });
    }

    try {
        const resultado = db.prepare(`
            INSERT INTO escolas (
                nome, cidade, codigo, endereco,
                telefone, diretor, status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
            texto(nome), texto(cidade), texto(codigo),
            texto(endereco), texto(telefone), texto(diretor), status
        );

        res.status(201).json({
            mensagem: "Escola cadastrada com sucesso!",
            id: resultado.lastInsertRowid
        });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao cadastrar escola.");
    }
});

// =====================================
// ESCOLAS - EDITAR
// =====================================

app.put("/api/escolas/:id", admin, (req, res) => {
    const id = Number(req.params.id);
    const { nome, codigo, cidade, endereco, telefone, diretor, status } = req.body;

    if (
        !validarId(id) || !texto(nome) || !texto(codigo) ||
        !texto(endereco) || !texto(telefone) || !texto(diretor) ||
        !["ativa", "inativa"].includes(status)
    ) {
        return res.status(400).json({ mensagem: "Dados inválidos." });
    }

    try {
        const resultado = db.prepare(`
            UPDATE escolas
            SET nome = ?, codigo = ?, cidade = ?,
                endereco = ?, telefone = ?, diretor = ?, status = ?
            WHERE id = ?
        `).run(
            texto(nome), texto(codigo), texto(cidade),
            texto(endereco), texto(telefone), texto(diretor), status, id
        );

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Escola não encontrada."
            });
        }

        res.json({ mensagem: "Escola atualizada com sucesso!" });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao atualizar escola.");
    }
});

// =====================================
// ESCOLAS - STATUS
// =====================================

app.patch("/api/escolas/:id/status", admin, (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body;

    if (!validarId(id) || !["ativa", "inativa"].includes(status)) {
        return res.status(400).json({ mensagem: "Dados inválidos." });
    }

    try {
        const resultado = db.prepare(`
            UPDATE escolas SET status = ? WHERE id = ?
        `).run(status, id);

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Escola não encontrada."
            });
        }

        res.json({ mensagem: "Status atualizado!", status });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao alterar status.");
    }
});

// =====================================
// ESCOLAS - EXCLUIR
// =====================================

app.delete("/api/escolas/:id", admin, (req, res) => {
    const id = Number(req.params.id);

    if (!validarId(id)) {
        return res.status(400).json({ mensagem: "ID inválido." });
    }

    try {
        const excluir = db.transaction(() => {
            const escola = db.prepare(
                "SELECT id FROM escolas WHERE id = ?"
            ).get(id);

            if (!escola) return "Escola não encontrada.";

            const alunos = db.prepare(
                "SELECT COUNT(*) AS total FROM alunos WHERE escola_id = ?"
            ).get(id).total;

            const matriculas = db.prepare(
                "SELECT COUNT(*) AS total FROM matriculas WHERE escola_id = ?"
            ).get(id).total;

            if (alunos || matriculas) {
                return "Existem alunos ou matrículas vinculados a esta escola.";
            }

            db.prepare("DELETE FROM escolas WHERE id = ?").run(id);
            return null;
        });

        const erro = excluir();

        if (erro) {
            return res.status(400).json({ mensagem: erro });
        }

        res.json({ mensagem: "Escola excluída com sucesso!" });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao excluir escola.");
    }
});

// =====================================
// ALUNOS - LISTAR
// =====================================

app.get("/api/alunos", admin, (req, res) => {
    try {
        const busca = `%${texto(req.query.busca)}%`;

        const alunos = db.prepare(`
            SELECT alunos.id, alunos.nome, alunos.data_nascimento,
                   alunos.cpf, alunos.sexo, alunos.responsavel,
                   alunos.telefone, alunos.endereco, alunos.escola_id,
                   alunos.status, escolas.nome AS nome_escola
            FROM alunos
            LEFT JOIN escolas ON alunos.escola_id = escolas.id
            WHERE alunos.nome LIKE ? OR alunos.cpf LIKE ?
            ORDER BY alunos.nome
        `).all(busca, busca);

        res.json(alunos);

    } catch (erro) {
        erroServidor(res, erro, "Erro ao listar alunos.");
    }
});

// =====================================
// ALUNOS - CADASTRAR
// =====================================

app.post("/api/alunos", admin, (req, res) => {
    const {
        nome, data_nascimento, cpf, sexo,
        responsavel, telefone, endereco, escola_id
    } = req.body;

    if (!texto(nome)) {
        return res.status(400).json({
            mensagem: "Nome do aluno obrigatório."
        });
    }

    const escolaId = escola_id ? Number(escola_id) : null;

    if (!validarEscolaAluno(escolaId)) {
        return res.status(400).json({
            mensagem: "Escola não encontrada."
        });
    }

    try {
        const resultado = db.prepare(`
            INSERT INTO alunos (
                nome, data_nascimento, cpf, sexo,
                responsavel, telefone, endereco, escola_id, status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Ativo')
        `).run(
            texto(nome), data_nascimento || null, cpf || null,
            sexo || null, responsavel || null, telefone || null,
            endereco || null, escolaId
        );

        res.status(201).json({
            mensagem: "Aluno cadastrado com sucesso!",
            id: resultado.lastInsertRowid
        });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao cadastrar aluno.");
    }
});

// =====================================
// ALUNOS - EDITAR
// =====================================

app.put("/api/alunos/:id", admin, (req, res) => {
    const id = Number(req.params.id);

    const {
        nome, data_nascimento, cpf, sexo,
        responsavel, telefone, endereco, escola_id
    } = req.body;

    if (!validarId(id) || !texto(nome)) {
        return res.status(400).json({
            mensagem: "Dados do aluno inválidos."
        });
    }

    const escolaId = escola_id ? Number(escola_id) : null;

    if (!validarEscolaAluno(escolaId)) {
        return res.status(400).json({
            mensagem: "Escola não encontrada."
        });
    }

    try {
        const resultado = db.prepare(`
            UPDATE alunos
            SET nome = ?, data_nascimento = ?, cpf = ?,
                sexo = ?, responsavel = ?, telefone = ?,
                endereco = ?, escola_id = ?
            WHERE id = ?
        `).run(
            texto(nome), data_nascimento || null, cpf || null,
            sexo || null, responsavel || null, telefone || null,
            endereco || null, escolaId, id
        );

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Aluno não encontrado."
            });
        }

        res.json({ mensagem: "Aluno atualizado com sucesso!" });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao editar aluno.");
    }
});

// =====================================
// ALUNOS - STATUS
// =====================================

app.patch("/api/alunos/:id/status", admin, (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body;

    if (!validarId(id) || !["Ativo", "Inativo"].includes(status)) {
        return res.status(400).json({ mensagem: "Dados inválidos." });
    }

    try {
        const resultado = db.prepare(`
            UPDATE alunos SET status = ? WHERE id = ?
        `).run(status, id);

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Aluno não encontrado."
            });
        }

        res.json({ mensagem: "Status atualizado!", status });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao alterar status.");
    }
});

// =====================================
// ALUNOS - EXCLUIR
// =====================================

app.delete("/api/alunos/:id", admin, (req, res) => {
    const id = Number(req.params.id);

    if (!validarId(id)) {
        return res.status(400).json({ mensagem: "ID inválido." });
    }

    try {
        const resultado = db.prepare(
            "DELETE FROM alunos WHERE id = ?"
        ).run(id);

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Aluno não encontrado."
            });
        }

        res.json({ mensagem: "Aluno excluído com sucesso!" });

    } catch (erro) {
        erroServidor(
            res, erro,
            "Não foi possível excluir o aluno. Verifique as matrículas vinculadas."
        );
    }
});

// =====================================
// MATRÍCULAS - LISTAR
// =====================================

app.get("/api/matriculas", admin, (req, res) => {
    try {
        const matriculas = db.prepare(`
            SELECT m.*, a.nome AS nome_aluno,
                   e.nome AS nome_escola
            FROM matriculas m
            INNER JOIN alunos a ON a.id = m.aluno_id
            INNER JOIN escolas e ON e.id = m.escola_id
            ORDER BY m.id DESC
        `).all();

        res.json(matriculas);

    } catch (erro) {
        erroServidor(res, erro, "Erro ao listar matrículas.");
    }
});

// =====================================
// MATRÍCULAS - CADASTRAR
// =====================================

app.post("/api/matriculas", admin, (req, res) => {
    const {
        aluno_id, escola_id, ano_letivo,
        serie, turma, data_matricula
    } = req.body;

    const alunoId = Number(aluno_id);
    const escolaId = Number(escola_id);
    const ano = Number(ano_letivo);

    if (
        !validarId(alunoId) || !validarId(escolaId) ||
        !Number.isInteger(ano) || ano < 2000 ||
        !texto(serie) || !texto(turma) || !texto(data_matricula)
    ) {
        return res.status(400).json({
            mensagem: "Preencha corretamente todos os campos."
        });
    }

    try {
        const aluno = db.prepare(
            "SELECT id, status FROM alunos WHERE id = ?"
        ).get(alunoId);

        const escola = db.prepare(
            "SELECT id, status FROM escolas WHERE id = ?"
        ).get(escolaId);

        if (!aluno || !escola) {
            return res.status(400).json({
                mensagem: "Aluno ou escola não encontrado."
            });
        }

        if (aluno.status !== "Ativo" || escola.status !== "ativa") {
            return res.status(400).json({
                mensagem: "Aluno ou escola inativo."
            });
        }

        const numero = `MAT-${ano}-${crypto.randomUUID()}`;

        const resultado = db.prepare(`
            INSERT INTO matriculas (
                numero, aluno_id, escola_id, ano_letivo,
                serie, turma, data_matricula, status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, 'Ativa')
        `).run(
            numero, alunoId, escolaId, ano,
            texto(serie), texto(turma), texto(data_matricula)
        );

        res.status(201).json({
            mensagem: "Matrícula cadastrada!",
            id: resultado.lastInsertRowid,
            numero
        });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao cadastrar matrícula.");
    }
});

// =====================================
// MATRÍCULAS - EDITAR
// =====================================

app.put("/api/matriculas/:id", admin, (req, res) => {
    const id = Number(req.params.id);

    const {
        aluno_id, escola_id, ano_letivo,
        serie, turma, data_matricula
    } = req.body;

    const alunoId = Number(aluno_id);
    const escolaId = Number(escola_id);
    const ano = Number(ano_letivo);

    if (
        !validarId(id) || !validarId(alunoId) ||
        !validarId(escolaId) || !Number.isInteger(ano) ||
        ano < 2000 || !texto(serie) ||
        !texto(turma) || !texto(data_matricula)
    ) {
        return res.status(400).json({
            mensagem: "Dados da matrícula inválidos."
        });
    }

    try {
        const aluno = db.prepare(
            "SELECT id FROM alunos WHERE id = ?"
        ).get(alunoId);

        const escola = db.prepare(
            "SELECT id FROM escolas WHERE id = ?"
        ).get(escolaId);

        if (!aluno || !escola) {
            return res.status(400).json({
                mensagem: "Aluno ou escola não encontrado."
            });
        }

        const resultado = db.prepare(`
            UPDATE matriculas
            SET aluno_id = ?, escola_id = ?, ano_letivo = ?,
                serie = ?, turma = ?, data_matricula = ?
            WHERE id = ?
        `).run(
            alunoId, escolaId, ano,
            texto(serie), texto(turma), texto(data_matricula), id
        );

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Matrícula não encontrada."
            });
        }

        res.json({ mensagem: "Matrícula atualizada!" });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao atualizar matrícula.");
    }
});

// =====================================
// MATRÍCULAS - STATUS
// =====================================

app.patch("/api/matriculas/:id/status", admin, (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body;

    if (
        !validarId(id) ||
        !["Ativa", "Transferida", "Cancelada"].includes(status)
    ) {
        return res.status(400).json({ mensagem: "Dados inválidos." });
    }

    try {
        const resultado = db.prepare(`
            UPDATE matriculas SET status = ? WHERE id = ?
        `).run(status, id);

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Matrícula não encontrada."
            });
        }

        res.json({ mensagem: "Status atualizado!", status });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao alterar status.");
    }
});

// =====================================
// MATRÍCULAS - EXCLUIR
// =====================================

app.delete("/api/matriculas/:id", admin, (req, res) => {
    const id = Number(req.params.id);

    if (!validarId(id)) {
        return res.status(400).json({ mensagem: "ID inválido." });
    }

    try {
        const resultado = db.prepare(
            "DELETE FROM matriculas WHERE id = ?"
        ).run(id);

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Matrícula não encontrada."
            });
        }

        res.json({ mensagem: "Matrícula excluída!" });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao excluir matrícula.");
    }
});

// =====================================
// ALUNO - DEFINIR SENHA
// =====================================

app.put("/api/alunos/:id/senha", admin, async (req, res) => {
    const id = Number(req.params.id);
    const { senha } = req.body;

    if (!validarId(id) || typeof senha !== "string" || senha.length < 8) {
        return res.status(400).json({
            mensagem: "Informe uma senha com pelo menos 8 caracteres."
        });
    }

    try {
        const aluno = db.prepare(
            "SELECT id FROM alunos WHERE id = ?"
        ).get(id);

        if (!aluno) {
            return res.status(404).json({
                mensagem: "Aluno não encontrado."
            });
        }

        const hash = await bcrypt.hash(senha, 12);

        db.prepare(
            "UPDATE alunos SET senha = ? WHERE id = ?"
        ).run(hash, id);

        res.json({ mensagem: "Senha do aluno cadastrada!" });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao cadastrar senha.");
    }
});


// =====================================
// ALUNO - LOGIN
// =====================================

app.post("/api/alunos/login", async (req, res) => {
    const matricula = texto(req.body.matricula);
    const senha = req.body.senha;

    if (!matricula || typeof senha !== "string" || !senha) {
        return res.status(400).json({
            mensagem: "Matrícula e senha são obrigatórias."
        });
    }

    try {
        const aluno = db.prepare(`
            SELECT
                a.id, a.nome, a.cpf, a.telefone,
                a.senha, a.status,
                m.numero AS matricula, m.serie,
                m.turma, m.ano_letivo,
                e.nome AS escola
            FROM matriculas m
            INNER JOIN alunos a ON a.id = m.aluno_id
            INNER JOIN escolas e ON e.id = m.escola_id
            WHERE m.numero = ? AND m.status = 'Ativa'
        `).get(matricula);

        if (!aluno || aluno.status !== "Ativo" || !aluno.senha) {
            return res.status(401).json({
                mensagem: "Matrícula ou senha incorretas."
            });
        }

        if (!aluno.senha.startsWith("$2")) {
            return res.status(401).json({
                mensagem: "A senha do aluno precisa ser redefinida."
            });
        }

        const correta = await bcrypt.compare(senha, aluno.senha);

        if (!correta) {
            return res.status(401).json({
                mensagem: "Matrícula ou senha incorretas."
            });
        }

        delete aluno.senha;

        res.json({
            mensagem: "Login realizado com sucesso!",
            aluno,
            token: criarToken(aluno, "aluno")
        });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao realizar login.");
    }
});
// =====================================
// DASHBOARD
// =====================================

app.get("/api/dashboard", admin, (req, res) => {
    try {
        const contar = tabela => {
            const permitidas = [
                "usuarios", "escolas", "alunos", "matriculas"
            ];

            if (!permitidas.includes(tabela)) {
                throw new Error("Tabela inválida.");
            }

            return db.prepare(
                `SELECT COUNT(*) AS total FROM ${tabela}`
            ).get().total;
        };

        const resultado = {
            totalUsuarios: contar("usuarios"),
            totalEscolas: contar("escolas"),
            totalAlunos: contar("alunos"),
            totalMatriculas: contar("matriculas")
        };

        resultado.usuariosAtivos = db.prepare(
            "SELECT COUNT(*) AS total FROM usuarios WHERE status = 'Ativo'"
        ).get().total;

        resultado.escolasAtivas = db.prepare(
            "SELECT COUNT(*) AS total FROM escolas WHERE status = 'ativa'"
        ).get().total;

        resultado.alunosAtivos = db.prepare(
            "SELECT COUNT(*) AS total FROM alunos WHERE status = 'Ativo'"
        ).get().total;

       resultado.alunosInativos = db.prepare(
    "SELECT COUNT(*) AS total FROM alunos WHERE status = 'Inativo'"
).get().total;

// MATRÍCULAS
resultado.matriculasAtivas = db.prepare(
    "SELECT COUNT(*) AS total FROM matriculas WHERE status = 'Ativa'"
).get().total;

resultado.matriculasTransferidas = db.prepare(
    "SELECT COUNT(*) AS total FROM matriculas WHERE status = 'Transferida'"
).get().total;

resultado.matriculasCanceladas = db.prepare(
    "SELECT COUNT(*) AS total FROM matriculas WHERE status = 'Cancelada'"
).get().total;

res.json(resultado);
    } catch (erro) {
        erroServidor(res, erro, "Erro ao carregar estatísticas.");
    }
});

// =====================================
// CONFIGURAÇÕES - CARREGAR
// =====================================

app.get("/api/configuracoes", admin, (req, res) => {
    try {
        const configuracoes = db.prepare(`
            SELECT nome, email, tema, notificacoes
            FROM configuracoes WHERE id = 1
        `).get();

        if (!configuracoes) {
            return res.status(404).json({
                mensagem: "Configurações não encontradas."
            });
        }

        res.json(configuracoes);

    } catch (erro) {
        erroServidor(res, erro, "Erro ao carregar configurações.");
    }
});

// =====================================
// CONFIGURAÇÕES - SALVAR
// =====================================

app.put("/api/configuracoes", admin, (req, res) => {
    const { nome, email, tema, notificacoes } = req.body;

    if (
        !texto(nome) || !texto(email) ||
        !["Claro", "Escuro"].includes(tema) ||
        !["Ativadas", "Desativadas"].includes(notificacoes)
    ) {
        return res.status(400).json({
            mensagem: "Preferências inválidas."
        });
    }

    try {
        const resultado = db.prepare(`
            UPDATE configuracoes
            SET nome = ?, email = ?, tema = ?, notificacoes = ?
            WHERE id = 1
        `).run(texto(nome), texto(email), tema, notificacoes);

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Configurações não encontradas."
            });
        }

        res.json({ mensagem: "Configurações salvas!" });

    } catch (erro) {
        erroServidor(res, erro, "Erro ao salvar configurações.");
    }
});

// =====================================
// BACKUP - BAIXAR
// =====================================

app.get("/api/backup", admin, async (req, res) => {
    try {
        const caminho = path.join(
            pastaBackups,
            `backup-${Date.now()}.db`
        );

        await db.backup(caminho);

        res.download(caminho, "backup-sistema-escolar.db");

    } catch (erro) {
        erroServidor(res, erro, "Erro ao gerar backup.");
    }
});

// =====================================
// BACKUP - RESTAURAR
// =====================================

const uploadBackup = multer({
    dest: pastaTemporaria,
    limits: { fileSize: 50 * 1024 * 1024 }
});

app.post(
    "/api/backup/restaurar",
    admin,
    uploadBackup.single("backup"),
    async (req, res) => {
        
    const colunas = {
        usuarios: [
            "id", "nome", "email", "senha",
            "cpf", "telefone", "perfil", "escola", "status"
        ],
        escolas: [
            "id", "nome", "cidade", "codigo",
            "endereco", "telefone", "diretor", "status"
        ],
        alunos: [
            "id", "nome", "data_nascimento", "cpf",
            "sexo", "responsavel", "telefone", "endereco",
            "escola_id", "status", "senha"
        ],
        matriculas: [
            "id", "numero", "aluno_id", "escola_id",
            "ano_letivo", "serie", "turma",
            "data_matricula", "status"
        ],
        configuracoes: [
            "id", "nome", "email", "tema", "notificacoes"
        ]
    };

    let temporario = req.file?.path;
        
        try {
            if (!req.file) {
                return res.status(400).json({
                    mensagem: "Selecione um arquivo de backup."
                });
            }

            if (
                path.extname(req.file.originalname).toLowerCase() !== ".db"
            ) {
                return res.status(400).json({
                    mensagem: "Envie um arquivo .db."
                });
            }
           
            const teste = new Database(temporario, {
                readonly: true,
                fileMustExist: true
            });

            try {
                const integridade = teste.prepare(
                    "PRAGMA integrity_check"
                ).get();

                if (integridade?.integrity_check !== "ok") {
                    throw new Error("Backup corrompido.");
                }

                const tabelas = teste.prepare(`
                    SELECT name FROM sqlite_master WHERE type = 'table'
                `).all().map(t => t.name);

                const obrigatorias = [
                    "usuarios", "escolas", "alunos",
                    "matriculas", "configuracoes"
                ];

                for (const tabela of obrigatorias) {
                    if (!tabelas.includes(tabela)) {
                        throw new Error(`Tabela ${tabela} ausente.`);
                    }
                }

                

                for (const [tabela, campos] of Object.entries(colunas)) {
                    const existentes = teste.prepare(
                        `PRAGMA table_info(${tabela})`
                    ).all().map(c => c.name);

                    for (const campo of campos) {
                        if (!existentes.includes(campo)) {
                            throw new Error(
                                `Coluna ${campo} ausente em ${tabela}.`
                            );
                        }
                    }
                }

                if (teste.prepare(
                    "PRAGMA foreign_key_check"
                ).all().length) {
                    throw new Error("Backup possui vínculos inválidos.");
                }

            } finally {
                teste.close();
            }

            // O banco atual é preservado até a validação.
            const caminhoSeguranca = path.join(
                pastaBackups,
                `seguranca-${Date.now()}.db`
            );

            await db.backup(caminhoSeguranca);

            db.pragma("foreign_keys = OFF");

            try {
                db.prepare("ATTACH DATABASE ? AS backup_db").run(temporario);

                try {
                    const restaurar = db.transaction(() => {
                        for (const tabela of [
                            "matriculas", "alunos", "usuarios",
                            "escolas", "configuracoes"
                        ]) {
                            db.exec(`DELETE FROM main.${tabela}`);
                        }

                        for (const tabela of [
                            "escolas", "usuarios", "alunos",
                            "matriculas", "configuracoes"
                        ]) {
                            const campos = colunas[tabela].join(",");

                            db.exec(`
                                INSERT INTO main.${tabela} (${campos})
                                SELECT ${campos}
                                FROM backup_db.${tabela}
                            `);
                        }

                        if (db.prepare(
                            "PRAGMA foreign_key_check"
                        ).all().length) {
                            throw new Error(
                                "Relacionamentos inválidos na restauração."
                            );
                        }
                    });

                    restaurar();

                } finally {
                    db.exec("DETACH DATABASE backup_db");
                }

            } finally {
                db.pragma("foreign_keys = ON");
            }

            res.json({
                sucesso: true,
                mensagem: "Backup restaurado com sucesso!",
                backupSeguranca: path.basename(caminhoSeguranca)
            });

        } catch (erro) {
            erroServidor(res, erro, erro.message || "Erro ao restaurar backup.");

        } finally {
            if (temporario && fs.existsSync(temporario)) {
                try {
                    fs.unlinkSync(temporario);
                } catch (erro) {
                    console.error("Erro ao remover arquivo temporário:", erro);
                }
            }
        }
    }
);

// =====================================
// ROTAS NÃO ENCONTRADAS
// =====================================

app.use("/api", (req, res) => {
    res.status(404).json({
        mensagem: "Rota da API não encontrada."
    });
});

// =====================================
// ERROS
// =====================================

app.use((erro, req, res, next) => {
    console.error("Erro na aplicação:", erro);

    if (res.headersSent) return next(erro);

    res.status(500).json({
        mensagem: "Erro interno do servidor."
    });
});


// =====================================
// INICIAR SERVIDOR
// =====================================

async function iniciarServidor() {
    try {
        console.log("Iniciando Sistema Escolar...");

        await garantirAdministrador();

        const servidor = app.listen(PORTA, "0.0.0.0");

        servidor.on("listening", () => {
            console.log("=====================================");
            console.log("       SISTEMA ESCOLAR");
            console.log("=====================================");
            console.log(`API: http://127.0.0.1:${PORTA}`);
            console.log(`Sistema: http://127.0.0.1:${PORTA}/index.html`);
            console.log("PORTA ABERTA COM SUCESSO!");
            console.log("=====================================");
        });

        servidor.on("error", (erro) => {
            console.error("ERRO NO SERVIDOR:", erro);
        });

    } catch (erro) {
        console.error("ERRO AO INICIAR SISTEMA:", erro);
        process.exit(1);
    }
}

if (require.main === module) {
    iniciarServidor();
}

module.exports = app;
