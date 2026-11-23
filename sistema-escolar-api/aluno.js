
// =====================================
// SISTEMA ESCOLAR - ÁREA DO ALUNO
// =====================================

// VERIFICAR SE O ALUNO ESTÁ LOGADO

function verificarLoginAluno() {
    const dados = sessionStorage.getItem("alunoLogado");

    if (!dados) {
        window.location.href = "acesso-aluno.html";
        return null;
    }

    try {
        return JSON.parse(dados);
    } catch (erro) {
        sessionStorage.removeItem("alunoLogado");
        window.location.href = "acesso-aluno.html";
        return null;
    }
}

// =====================================
// SAIR DA ÁREA DO ALUNO
// =====================================

function sairAluno() {
    sessionStorage.removeItem("alunoLogado");
    window.location.href = "acesso-aluno.html";
}

// =====================================
// CARREGAR DADOS DO ALUNO
// =====================================

async function carregarAreaAluno() {

    const aluno = verificarLoginAluno();

    if (!aluno) return;

    try {
        const resposta = await fetch(
            "/api/alunos/" + encodeURIComponent(aluno.id)
        );

        if (!resposta.ok) {
            throw new Error("Não foi possível carregar os dados.");
        }

        const dados = await resposta.json();

        document.getElementById("boasVindas").textContent =
            "Bem-vindo, " + dados.nome + "!";

        document.getElementById("nomeAluno").textContent =
            dados.nome || "-";

        document.getElementById("cpfAluno").textContent =
            dados.cpf || "-";

        document.getElementById("telefoneAluno").textContent =
            dados.telefone || "-";

        document.getElementById("numeroMatricula").textContent =
            dados.matricula || "-";

        document.getElementById("escolaAluno").textContent =
            dados.nome_escola || "-";

        document.getElementById("turmaAluno").textContent =
            dados.turma || "-";

        document.getElementById("anoAluno").textContent =
            dados.ano_letivo || "-";

    } catch (erro) {
        console.error("Erro na área do aluno:", erro);
    }
}