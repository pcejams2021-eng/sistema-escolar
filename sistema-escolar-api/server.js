
const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const multer = require("multer");
const Database = require("better-sqlite3");
const db = require("./database");

const app = express();
const PORTA = process.env.PORT || 3000;

const pastaSistema = path.join(__dirname, "..");
const pastaBackups = path.join(__dirname, "backups");
const pastaTemporaria = path.join(__dirname, "backups-temporarios");

for (const pasta of [pastaBackups, pastaTemporaria]) {
    fs.mkdirSync(pasta, { recursive: true });
}

// =====================================
// CONFIGURAÇÕES
// =====================================

app.use(cors());
app.use(express.json({ limit: "2mb" }));
app.use(express.static(pastaSistema));

// =====================================
// PÁGINA INICIAL
// =====================================

app.get("/", (req, res) => {
    res.sendFile(path.join(pastaSistema, "index.html"));
});

// =====================================
// USUÁRIOS - LISTAR
// =====================================

app.get("/api/usuarios", (req, res) => {
    try {
        const usuarios = db.prepare(`
            SELECT id, nome, email, cpf, telefone,
                   perfil, escola, status
            FROM usuarios
            ORDER BY id
        `).all();

        res.json(usuarios);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ mensagem: "Erro ao listar usuários." });
    }
});

// =====================================
// USUÁRIOS - CADASTRAR
// =====================================

app.post("/api/usuarios", (req, res) => {
    const {
        nome, email, senha, cpf, telefone, perfil, escola
    } = req.body;

    if (!nome || !email || !senha) {
        return res.status(400).json({
            mensagem: "Nome, e-mail e senha são obrigatórios."
        });
    }

    try {
        const resultado = db.prepare(`
            INSERT INTO usuarios
            (nome, email, senha, cpf, telefone, perfil, escola, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, 'Ativo')
        `).run(
            nome.trim(), email.trim(), senha,
            cpf || null, telefone || null,
            perfil || null, escola || null
        );

        res.status(201).json({
            mensagem: "Usuário cadastrado com sucesso!",
            id: resultado.lastInsertRowid
        });
    } catch (erro) {
        console.error(erro);
        res.status(400).json({
            mensagem: "Não foi possível cadastrar. Verifique o e-mail."
        });
    }
});

// =====================================
// USUÁRIOS - EDITAR
// =====================================

app.put("/api/usuarios/:id", (req, res) => {
    const id = Number(req.params.id);
    const { nome, email, cpf, telefone, perfil, escola } = req.body;

    if (!Number.isInteger(id) || id <= 0 || !nome || !email) {
        return res.status(400).json({
            mensagem: "Dados inválidos."
        });
    }

    try {
        const resultado = db.prepare(`
            UPDATE usuarios
            SET nome = ?, email = ?, cpf = ?,
                telefone = ?, perfil = ?, escola = ?
            WHERE id = ?
        `).run(
            nome.trim(), email.trim(), cpf || null,
            telefone || null, perfil || null,
            escola || null, id
        );

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Usuário não encontrado."
            });
        }

        res.json({ mensagem: "Usuário atualizado com sucesso!" });
    } catch (erro) {
        console.error(erro);
        res.status(400).json({
            mensagem: "Erro ao atualizar usuário."
        });
    }
});

// =====================================
// USUÁRIOS - STATUS
// =====================================

app.patch("/api/usuarios/:id/status", (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body;

    if (!Number.isInteger(id) || id <= 0 ||
        !["Ativo", "Inativo"].includes(status)) {
        return res.status(400).json({
            mensagem: "Dados inválidos."
        });
    }

    try {
        const resultado = db.prepare(`
            UPDATE usuarios SET status = ? WHERE id = ?
        `).run(status, id);

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Usuário não encontrado."
            });
        }

        res.json({
            mensagem: "Status atualizado com sucesso!",
            status
        });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ mensagem: "Erro ao alterar status." });
    }
});

// =====================================
// USUÁRIOS - EXCLUIR
// =====================================

app.delete("/api/usuarios/:id", (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ mensagem: "ID inválido." });
    }

    try {
        const resultado = db.prepare(
            "DELETE FROM usuarios WHERE id = ?"
        ).run(id);

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Usuário não encontrado."
            });
        }

        res.json({ mensagem: "Usuário excluído com sucesso!" });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ mensagem: "Erro ao excluir usuário." });
    }
});

// =====================================
// LOGIN
// =====================================

app.post("/api/login", (req, res) => {
    const { email, senha } = req.body;

    if (!email || !senha) {
        return res.status(400).json({
            mensagem: "E-mail e senha são obrigatórios."
        });
    }

    try {
        const usuario = db.prepare(`
            SELECT id, nome, email, status
            FROM usuarios
            WHERE email = ? AND senha = ?
        `).get(email.trim(), senha);

        if (!usuario) {
            return res.status(401).json({
                mensagem: "E-mail ou senha incorretos."
            });
        }

        if (usuario.status !== "Ativo") {
            return res.status(403).json({
                mensagem: "Usuário inativo."
            });
        }

        res.json({
            mensagem: "Login realizado com sucesso!",
            usuario
        });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ mensagem: "Erro no login." });
    }
});

// =====================================
// ESCOLAS - LISTAR
// =====================================

app.get("/api/escolas", (req, res) => {
    try {
        const escolas = db.prepare(`
            SELECT id, nome, cidade, codigo,
                   endereco, telefone, diretor, status
            FROM escolas
            ORDER BY id
        `).all();

        res.json(escolas);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ mensagem: "Erro ao listar escolas." });
    }
});

// =====================================
// ESCOLAS - CADASTRAR
// =====================================

app.post("/api/escolas", (req, res) => {
    const {
        nome, codigo, endereco, telefone, diretor, status
    } = req.body;

    if (!nome || !codigo || !endereco ||
        !telefone || !diretor || !status) {
        return res.status(400).json({
            mensagem: "Preencha todos os campos da escola."
        });
    }

    if (!["ativa", "inativa"].includes(status)) {
        return res.status(400).json({
            mensagem: "Status inválido."
        });
    }

    try {
        const resultado = db.prepare(`
            INSERT INTO escolas
            (nome, cidade, codigo, endereco, telefone, diretor, status)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(
            nome.trim(), "", codigo.trim(), endereco.trim(),
            telefone.trim(), diretor.trim(), status
        );

        res.status(201).json({
            mensagem: "Escola cadastrada com sucesso!",
            id: resultado.lastInsertRowid
        });
    } catch (erro) {
        console.error(erro);
        res.status(400).json({ mensagem: "Erro ao cadastrar escola." });
    }
});

// =====================================
// ESCOLAS - EDITAR
// =====================================

app.put("/api/escolas/:id", (req, res) => {
    const id = Number(req.params.id);
    const {
        nome, codigo, endereco, telefone, diretor, status
    } = req.body;

    if (!Number.isInteger(id) || id <= 0 ||
        !nome || !codigo || !endereco ||
        !telefone || !diretor ||
        !["ativa", "inativa"].includes(status)) {
        return res.status(400).json({
            mensagem: "Dados da escola inválidos."
        });
    }

    try {
        const resultado = db.prepare(`
            UPDATE escolas
            SET nome = ?, codigo = ?, endereco = ?,
                telefone = ?, diretor = ?, status = ?
            WHERE id = ?
        `).run(
            nome.trim(), codigo.trim(), endereco.trim(),
            telefone.trim(), diretor.trim(), status, id
        );

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Escola não encontrada."
            });
        }

        res.json({ mensagem: "Escola atualizada com sucesso!" });
    } catch (erro) {
        console.error(erro);
        res.status(400).json({ mensagem: "Erro ao atualizar escola." });
    }
});

// =====================================
// ESCOLAS - STATUS
// =====================================

app.patch("/api/escolas/:id/status", (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body;

    if (!Number.isInteger(id) || id <= 0 ||
        !["ativa", "inativa"].includes(status)) {
        return res.status(400).json({
            mensagem: "Dados inválidos."
        });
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

        res.json({ mensagem: "Status da escola atualizado!", status });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({
            mensagem: "Erro ao alterar status."
        });
    }
});

// =====================================
// ESCOLAS - EXCLUIR
// =====================================

app.delete("/api/escolas/:id", (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ mensagem: "ID inválido." });
    }

    try {
        const resultado = db.prepare(
            "DELETE FROM escolas WHERE id = ?"
        ).run(id);

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Escola não encontrada."
            });
        }

        res.json({ mensagem: "Escola excluída com sucesso!" });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({
            mensagem: "Erro ao excluir escola. Verifique se existem alunos vinculados."
        });
    }
});

// =====================================
// ALUNOS - VALIDAR ESCOLA
// =====================================

function validarEscolaAluno(escolaId) {
    if (escolaId === null) return true;

    if (!Number.isInteger(escolaId) || escolaId <= 0) {
        return false;
    }

    return Boolean(
        db.prepare(
            "SELECT id FROM escolas WHERE id = ?"
        ).get(escolaId)
    );
}

// =====================================
// ALUNOS - LISTAR
// =====================================

app.get("/api/alunos", (req, res) => {
    try {
        const busca = String(req.query.busca || "").trim();

        const alunos = db.prepare(`
            SELECT alunos.*, escolas.nome AS nome_escola
            FROM alunos
            LEFT JOIN escolas ON alunos.escola_id = escolas.id
            WHERE alunos.nome LIKE ? OR alunos.cpf LIKE ?
            ORDER BY alunos.nome
        `).all(`%${busca}%`, `%${busca}%`);

        res.json(alunos);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ mensagem: "Erro ao listar alunos." });
    }
});

// =====================================
// ALUNOS - CADASTRAR
// =====================================

app.post("/api/alunos", (req, res) => {
    const {
        nome, data_nascimento, cpf, sexo,
        responsavel, telefone, endereco, escola_id
    } = req.body;

    if (typeof nome !== "string" || !nome.trim()) {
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
                responsavel, telefone, endereco,
                escola_id, status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Ativo')
        `).run(
            nome.trim(), data_nascimento || null, cpf || null,
            sexo || null, responsavel || null, telefone || null,
            endereco || null, escolaId
        );

        res.status(201).json({
            mensagem: "Aluno cadastrado com sucesso!",
            id: resultado.lastInsertRowid
        });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ mensagem: "Erro ao cadastrar aluno." });
    }
});

// =====================================
// ALUNOS - EDITAR
// =====================================

app.put("/api/alunos/:id", (req, res) => {
    const id = Number(req.params.id);
    const {
        nome, data_nascimento, cpf, sexo,
        responsavel, telefone, endereco, escola_id
    } = req.body;

    if (!Number.isInteger(id) || id <= 0 ||
        typeof nome !== "string" || !nome.trim()) {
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
            nome.trim(), data_nascimento || null, cpf || null,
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
        console.error(erro);
        res.status(500).json({ mensagem: "Erro ao editar aluno." });
    }
});

// =====================================
// ALUNOS - STATUS
// =====================================

app.patch("/api/alunos/:id/status", (req, res) => {
    const id = Number(req.params.id);
    const { status } = req.body;

    if (!Number.isInteger(id) || id <= 0 ||
        !["Ativo", "Inativo"].includes(status)) {
        return res.status(400).json({
            mensagem: "Dados inválidos."
        });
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

        res.json({ mensagem: "Status do aluno atualizado!", status });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({ mensagem: "Erro ao alterar status." });
    }
});

// =====================================
// ALUNOS - EXCLUIR
// =====================================

app.delete("/api/alunos/:id", (req, res) => {
    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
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
        console.error(erro);
        res.status(500).json({ mensagem: "Erro ao excluir aluno." });
    }
});

// =====================================
// DASHBOARD - ESTATÍSTICAS
// =====================================

app.get("/api/dashboard", (req, res) => {
    try {
        const totalUsuarios = db.prepare(
            "SELECT COUNT(*) AS total FROM usuarios"
        ).get().total;

        const usuariosAtivos = db.prepare(`
            SELECT COUNT(*) AS total FROM usuarios
            WHERE status = 'Ativo'
        `).get().total;

        const totalEscolas = db.prepare(
            "SELECT COUNT(*) AS total FROM escolas"
        ).get().total;

        const escolasAtivas = db.prepare(`
            SELECT COUNT(*) AS total FROM escolas
            WHERE status = 'ativa'
        `).get().total;

        const totalAlunos = db.prepare(
            "SELECT COUNT(*) AS total FROM alunos"
        ).get().total;

        const alunosAtivos = db.prepare(`
            SELECT COUNT(*) AS total FROM alunos
            WHERE status = 'Ativo'
        `).get().total;

        const alunosInativos = db.prepare(`
            SELECT COUNT(*) AS total FROM alunos
            WHERE status = 'Inativo'
        `).get().total;

        res.json({
            totalUsuarios,
            usuariosAtivos,
            totalEscolas,
            escolasAtivas,
            totalAlunos,
            alunosAtivos,
            alunosInativos
        });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({
            mensagem: "Erro ao carregar estatísticas."
        });
    }
});

// =====================================
// CONFIGURAÇÕES - CARREGAR
// =====================================

app.get("/api/configuracoes", (req, res) => {
    try {
        const configuracoes = db.prepare(`
            SELECT nome, email, tema, notificacoes
            FROM configuracoes WHERE id = 1
        `).get();

        res.json(configuracoes);
    } catch (erro) {
        console.error(erro);
        res.status(500).json({
            mensagem: "Erro ao carregar configurações."
        });
    }
});

// =====================================
// CONFIGURAÇÕES - SALVAR
// =====================================

app.put("/api/configuracoes", (req, res) => {
    const { nome, email, tema, notificacoes } = req.body;

    if (typeof nome !== "string" || !nome.trim() ||
        typeof email !== "string" || !email.trim()) {
        return res.status(400).json({
            mensagem: "Nome e e-mail são obrigatórios."
        });
    }

    if (!["Claro", "Escuro"].includes(tema) ||
        !["Ativadas", "Desativadas"].includes(notificacoes)) {
        return res.status(400).json({
            mensagem: "Preferências inválidas."
        });
    }

    try {
        db.prepare(`
            UPDATE configuracoes
            SET nome = ?, email = ?, tema = ?, notificacoes = ?
            WHERE id = 1
        `).run(nome.trim(), email.trim(), tema, notificacoes);

        res.json({
            mensagem: "Configurações salvas com sucesso!"
        });
    } catch (erro) {
        console.error(erro);
        res.status(500).json({
            mensagem: "Erro ao salvar configurações."
        });
    }
});

// =====================================
// BACKUP - BAIXAR
// =====================================

app.get("/api/backup", async (req, res) => {
    try {
        const caminhoBackup = path.join(
            pastaBackups,
            "backup-sistema-escolar.db"
        );

        await db.backup(caminhoBackup);

        res.download(
            caminhoBackup,
            "backup-sistema-escolar.db",
            erro => {
                if (erro) {
                    console.error("Erro no download:", erro);
                }
            }
        );
    } catch (erro) {
        console.error(erro);
        res.status(500).json({
            mensagem: "Não foi possível gerar o backup."
        });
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
    uploadBackup.single("backup"),
    async (req, res) => {

        let arquivoTemporario = req.file?.path;
        let bancoAnexado = false;

        try {
            if (!req.file) {
                return res.status(400).json({
                    mensagem: "Selecione um backup."
                });
            }

            if (
                path.extname(req.file.originalname).toLowerCase()
                !== ".db"
            ) {
                return res.status(400).json({
                    mensagem: "Envie um arquivo .db."
                });
            }

            // VALIDAR BANCO RECEBIDO

            const teste = new Database(arquivoTemporario, {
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
                    SELECT name FROM sqlite_master
                    WHERE type = 'table'
                `).all().map(t => t.name);

                const obrigatorias = [
                    "usuarios",
                    "escolas",
                    "alunos",
                    "configuracoes"
                ];

                for (const tabela of obrigatorias) {
                    if (!tabelas.includes(tabela)) {
                        throw new Error(
                            `Tabela ${tabela} ausente.`
                        );
                    }
                }

                const colunasObrigatorias = {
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
                        "sexo", "responsavel", "telefone",
                        "endereco", "escola_id", "status"
                    ],
                    configuracoes: [
                        "id", "nome", "email", "tema", "notificacoes"
                    ]
                };

                for (const [tabela, colunas] of
                    Object.entries(colunasObrigatorias)) {

                    const existentes = teste.prepare(
                        `PRAGMA table_info(${tabela})`
                    ).all().map(c => c.name);

                    for (const coluna of colunas) {
                        if (!existentes.includes(coluna)) {
                            throw new Error(
                                `Coluna ${coluna} ausente em ${tabela}.`
                            );
                        }
                    }
                }

            } finally {
                teste.close();
            }

            // BACKUP DE SEGURANÇA

            const caminhoSeguranca = path.join(
                pastaBackups,
                `seguranca-${Date.now()}.db`
            );

            await db.backup(caminhoSeguranca);

            // ANEXAR BANCO TEMPORÁRIO

            db.prepare(
                "ATTACH DATABASE ? AS backup_db"
            ).run(arquivoTemporario);

            bancoAnexado = true;

            // RESTAURAÇÃO ATÔMICA

            const restaurar = db.transaction(() => {

                db.exec(`
                    DELETE FROM alunos;
                    DELETE FROM usuarios;
                    DELETE FROM escolas;
                    DELETE FROM configuracoes;
                `);

                db.exec(`
                    INSERT INTO main.escolas
                    SELECT id, nome, cidade, codigo,
                           endereco, telefone, diretor, status
                    FROM backup_db.escolas;
                `);

                db.exec(`
                    INSERT INTO main.usuarios
                    SELECT id, nome, email, senha, cpf,
                           telefone, perfil, escola, status
                    FROM backup_db.usuarios;
                `);

                db.exec(`
                    INSERT INTO main.alunos
                    SELECT id, nome, data_nascimento, cpf,
                           sexo, responsavel, telefone,
                           endereco, escola_id, status
                    FROM backup_db.alunos;
                `);

                db.exec(`
                    INSERT INTO main.configuracoes
                    SELECT id, nome, email, tema, notificacoes
                    FROM backup_db.configuracoes;
                `);

                const problemas = db.prepare(
                    "PRAGMA foreign_key_check"
                ).all();

                if (problemas.length) {
                    throw new Error(
                        "Backup possui relacionamentos inválidos."
                    );
                }
            });

            restaurar();

            db.exec("DETACH DATABASE backup_db");
            bancoAnexado = false;

            res.json({
                sucesso: true,
                mensagem: "Backup restaurado com sucesso!",
                backupSeguranca: path.basename(caminhoSeguranca)
            });

        } catch (erro) {
            console.error("Erro ao restaurar:", erro);

            if (!res.headersSent) {
                res.status(400).json({
                    sucesso: false,
                    mensagem: erro.message ||
                        "Não foi possível restaurar o backup."
                });
            }

        } finally {

            if (bancoAnexado) {
                try {
                    db.exec("DETACH DATABASE backup_db");
                } catch (erro) {
                    console.error(erro);
                }
            }

            if (
                arquivoTemporario &&
                fs.existsSync(arquivoTemporario)
            ) {
                fs.unlinkSync(arquivoTemporario);
            }
        }
    }
);

// =====================================
// MATRÍCULAS - LISTAR
// =====================================

app.get("/api/matriculas", (req, res) => {
    try {
        const matriculas = db.prepare(`
            SELECT
                m.*,
                a.nome AS nome_aluno,
                e.nome AS nome_escola
            FROM matriculas m
            INNER JOIN alunos a ON a.id = m.aluno_id
            INNER JOIN escolas e ON e.id = m.escola_id
            ORDER BY m.id DESC
        `).all();

        res.json(matriculas);

    } catch (erro) {
        console.error("Erro ao listar matrículas:", erro);

        res.status(500).json({
            mensagem: "Erro ao listar matrículas."
        });
    }
});

// =====================================
// MATRÍCULAS - CADASTRAR
// =====================================

app.post("/api/matriculas", (req, res) => {

    const {
        aluno_id,
        escola_id,
        ano_letivo,
        serie,
        turma,
        data_matricula
    } = req.body;

    const alunoId = Number(aluno_id);
    const escolaId = Number(escola_id);
    const ano = Number(ano_letivo);

    if (
        !Number.isInteger(alunoId) || alunoId <= 0 ||
        !Number.isInteger(escolaId) || escolaId <= 0 ||
        !Number.isInteger(ano) || ano < 2000 ||
        !serie || !turma || !data_matricula
    ) {
        return res.status(400).json({
            mensagem: "Preencha corretamente todos os campos."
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

        const numero =
            `MAT-${ano}-${Date.now()}`;

        const resultado = db.prepare(`
            INSERT INTO matriculas (
                numero,
                aluno_id,
                escola_id,
                ano_letivo,
                serie,
                turma,
                data_matricula,
                status
            )
            VALUES (?, ?, ?, ?, ?, ?, ?, 'Ativa')
        `).run(
            numero,
            alunoId,
            escolaId,
            ano,
            serie.trim(),
            turma.trim(),
            data_matricula
        );

        res.status(201).json({
            mensagem: "Matrícula cadastrada com sucesso!",
            id: resultado.lastInsertRowid,
            numero
        });

    } catch (erro) {

        console.error("Erro ao cadastrar matrícula:", erro);

        res.status(500).json({
            mensagem: "Erro ao cadastrar matrícula."
        });

    }
});

// =====================================
// MATRÍCULAS - EDITAR
// =====================================

app.put("/api/matriculas/:id", (req, res) => {

    const id = Number(req.params.id);

    const {
        aluno_id,
        escola_id,
        ano_letivo,
        serie,
        turma,
        data_matricula
    } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            mensagem: "ID inválido."
        });
    }

    const alunoId = Number(aluno_id);
    const escolaId = Number(escola_id);
    const ano = Number(ano_letivo);

    if (
        !Number.isInteger(alunoId) || alunoId <= 0 ||
        !Number.isInteger(escolaId) || escolaId <= 0 ||
        !Number.isInteger(ano) || ano < 2000 ||
        !serie || !turma || !data_matricula
    ) {
        return res.status(400).json({
            mensagem: "Preencha corretamente todos os campos."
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
            SET aluno_id = ?,
                escola_id = ?,
                ano_letivo = ?,
                serie = ?,
                turma = ?,
                data_matricula = ?
            WHERE id = ?
        `).run(
            alunoId,
            escolaId,
            ano,
            serie.trim(),
            turma.trim(),
            data_matricula,
            id
        );

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Matrícula não encontrada."
            });
        }

        res.json({
            mensagem: "Matrícula atualizada com sucesso!"
        });

    } catch (erro) {

        console.error("Erro ao editar matrícula:", erro);

        res.status(500).json({
            mensagem: "Erro ao atualizar matrícula."
        });

    }
});

// =====================================
// MATRÍCULAS - ALTERAR STATUS
// =====================================

app.patch("/api/matriculas/:id/status", (req, res) => {

    const id = Number(req.params.id);
    const { status } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            mensagem: "ID inválido."
        });
    }

    if (!["Ativa", "Transferida", "Cancelada"].includes(status)) {
        return res.status(400).json({
            mensagem: "Status inválido."
        });
    }

    try {

        const resultado = db.prepare(`
            UPDATE matriculas
            SET status = ?
            WHERE id = ?
        `).run(status, id);

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Matrícula não encontrada."
            });
        }

        res.json({
            mensagem: "Status atualizado com sucesso!",
            status
        });

    } catch (erro) {

        console.error(erro);

        res.status(500).json({
            mensagem: "Erro ao alterar status."
        });

    }
});

// =====================================
// MATRÍCULAS - EXCLUIR
// =====================================

app.delete("/api/matriculas/:id", (req, res) => {

    const id = Number(req.params.id);

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            mensagem: "ID inválido."
        });
    }

    try {

        const resultado = db.prepare(`
            DELETE FROM matriculas
            WHERE id = ?
        `).run(id);

        if (!resultado.changes) {
            return res.status(404).json({
                mensagem: "Matrícula não encontrada."
            });
        }

        res.json({
            mensagem: "Matrícula excluída com sucesso!"
        });

    } catch (erro) {

        console.error(erro);

        res.status(500).json({
            mensagem: "Erro ao excluir matrícula."
        });

    }
});

const bcrypt = require("bcryptjs");

// =====================================
// ALUNO - DEFINIR SENHA
// =====================================

app.put("/api/alunos/:id/senha", async (req, res) => {
    const id = Number(req.params.id);
    const { senha } = req.body;

    if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({
            mensagem: "ID do aluno inválido."
        });
    }

    if (typeof senha !== "string" || senha.length < 8) {
        return res.status(400).json({
            mensagem: "A senha deve ter pelo menos 8 caracteres."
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

        res.json({
            mensagem: "Senha do aluno cadastrada com sucesso!"
        });

    } catch (erro) {
        console.error(erro);

        res.status(500).json({
            mensagem: "Erro ao cadastrar senha."
        });
    }
});

// =====================================
// ALUNO - LOGIN
// =====================================

app.post("/api/alunos/login", async (req, res) => {
    const { matricula, senha } = req.body;

    if (!matricula || !senha) {
        return res.status(400).json({
            mensagem: "Matrícula e senha são obrigatórias."
        });
    }

    try {
        const aluno = db.prepare(`
            SELECT
                alunos.id,
                alunos.nome,
                alunos.cpf,
                alunos.telefone,
                alunos.senha,
                alunos.status,
                matriculas.numero AS matricula,
                matriculas.serie,
                matriculas.turma,
                matriculas.ano_letivo,
                escolas.nome AS escola
            FROM matriculas
            INNER JOIN alunos
                ON alunos.id = matriculas.aluno_id
            INNER JOIN escolas
                ON escolas.id = matriculas.escola_id
            WHERE matriculas.numero = ?
              AND matriculas.status = 'Ativa'
        `).get(String(matricula).trim());

        if (!aluno || aluno.status !== "Ativo" || !aluno.senha) {
            return res.status(401).json({
                mensagem: "Matrícula ou senha incorretas."
            });
        }

        const senhaCorreta = await bcrypt.compare(
            senha,
            aluno.senha
        );

        if (!senhaCorreta) {
            return res.status(401).json({
                mensagem: "Matrícula ou senha incorretas."
            });
        }

        delete aluno.senha;

        res.json({
            mensagem: "Login realizado com sucesso!",
            aluno
        });

    } catch (erro) {
        console.error("Erro no login do aluno:", erro);

        res.status(500).json({
            mensagem: "Erro ao realizar login."
        });
    }
});
// =====================================
// INICIAR SERVIDOR
// =====================================

app.listen(PORTA, () => {
    console.log("=====================================");
    console.log(" SISTEMA ESCOLAR");
    console.log("=====================================");
    console.log(`API funcionando em http://localhost:${PORTA}`);
    console.log(`Sistema em http://localhost:${PORTA}/index.html`);
    console.log("=====================================");
});