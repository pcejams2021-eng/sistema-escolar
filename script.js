
// =====================================
// CONFIGURAÇÃO DA API
// =====================================

const API = "http://127.0.0.1:3000";
// =====================================
// CABEÇALHOS DE AUTENTICAÇÃO
// =====================================

function obterCabecalhos(json = false) {
    const token = localStorage.getItem("token");

    const headers = {};

    if (json) {
        headers["Content-Type"] = "application/json";
    }

    if (token) {
        headers["Authorization"] = `Bearer ${token}`;
    }

    return headers;
}

// =====================================
// AUTENTICAÇÃO
// =====================================

function headersAutenticados() {
    const token = localStorage.getItem("token");

    return {
        "Content-Type": "application/json",
        ...(token ? { "Authorization": `Bearer ${token}` } : {})
    };
}

async function requisicaoAPI(url, opcoes = {}) {
    const resposta = await fetch(`${API}${url}`, {
        ...opcoes,
        headers: {
            ...headersAutenticados(),
            ...(opcoes.headers || {})
        }
    });

    if (resposta.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("usuarioLogado");

        if (!window.location.pathname.endsWith("index.html")) {
            window.location.href = "index.html";
        }
    }

    return resposta;
}

// =====================================
// LOGIN
// =====================================

const loginForm = document.getElementById("loginForm");

if (loginForm) {
    loginForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const email = document.getElementById("email").value.trim();
        const senha = document.getElementById("senha").value;

        if (!email || !senha) {
            alert("Preencha todos os campos.");
            return;
        }

        try {
            const resposta = await fetch(`${API}/api/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ email, senha })
            });

            const dados = await resposta.json();

            if (!resposta.ok) {
                alert(dados.mensagem || "Erro ao realizar login.");
                return;
            }

            if (!dados.token || !dados.usuario) {
                alert("O servidor não retornou os dados de autenticação.");
                return;
            }

            localStorage.setItem("token", dados.token);
            localStorage.setItem(
                "usuarioLogado",
                JSON.stringify(dados.usuario)
            );

            alert("Login realizado com sucesso!");

            window.location.href = "dashboard.html";

        } catch (erro) {
            console.error(erro);
            alert("Não foi possível conectar com a API.");
        }
    });
}

// =====================================
// SAIR
// =====================================

function sair() {
    localStorage.removeItem("token");
    localStorage.removeItem("usuarioLogado");
    window.location.href = "index.html";
}

// =====================================
// PROTEGER PÁGINAS INTERNAS
// =====================================

(function verificarSessao() {
    const pagina = window.location.pathname;

    const paginaLogin =
        pagina.endsWith("index.html") ||
        pagina === "/" ||
        pagina === "";

    if (!paginaLogin) {
        const token = localStorage.getItem("token");
        const usuario = localStorage.getItem("usuarioLogado");

        if (!token || !usuario) {
            window.location.href = "index.html";
        }
    }
})();

// =====================================
// USUÁRIOS
// =====================================

function novoUsuario() {
    window.location.href = "cadastro-usuario.html";
}

function pesquisarUsuario() {
    const campo = document.getElementById("pesquisa");
    if (!campo) return;

    const pesquisa = campo.value.toLowerCase();

    document.querySelectorAll("#tabelaUsuarios tr").forEach(linha => {
        linha.style.display =
            linha.textContent.toLowerCase().includes(pesquisa) ? "" : "none";
    });
}

// =====================================
// CADASTRO DE USUÁRIO
// =====================================

const cadastroForm = document.getElementById("cadastroForm");

if (cadastroForm) {
    cadastroForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const nome = document.getElementById("nome").value.trim();
        const email = document.getElementById("emailUsuario").value.trim();
        const cpf = document.getElementById("cpf").value.trim();
        const telefone = document.getElementById("telefone").value.trim();
        const perfil = document.getElementById("perfil").value;
        const escola = document.getElementById("escola").value;
        const senha = document.getElementById("senhaUsuario").value;
        const confirmarSenha = document.getElementById("confirmarSenha").value;

        if (!nome || !email || !cpf || !telefone ||
            !perfil || !escola || !senha) {
            alert("Preencha todos os campos.");
            return;
        }

        if (senha !== confirmarSenha) {
            alert("As senhas não são iguais.");
            return;
        }

        try {
            const resposta = await requisicaoAPI("/api/usuarios", {
                method: "POST",
                body: JSON.stringify({
                    nome, email, cpf, telefone, perfil, escola, senha
                })
            });

            const dados = await resposta.json();

            if (!resposta.ok) {
                alert(dados.mensagem || "Erro ao cadastrar usuário.");
                return;
            }

            alert(dados.mensagem || "Usuário cadastrado com sucesso!");
            window.location.href = "usuarios.html";

        } catch (erro) {
            console.error(erro);
            alert("Não foi possível conectar com o servidor.");
        }
    });
}

function voltarUsuarios() {
    window.location.href = "usuarios.html";
}

// =====================================
// ESCOLAS
// =====================================

function novaEscola() {
    window.location.href = "cadastro-escola.html";
}

function voltarEscolas() {
    window.location.href = "escolas.html";
}

function pesquisarEscola() {
    const campo = document.getElementById("pesquisaEscola");
    if (!campo) return;

    const pesquisa = campo.value.toLowerCase();

    document.querySelectorAll("#tabelaEscolas tr").forEach(linha => {
        linha.style.display =
            linha.textContent.toLowerCase().includes(pesquisa) ? "" : "none";
    });
}


async function listarEscolas() {
    const tabela = document.getElementById("tabelaEscolas");

    if (!tabela) return;

    try {
        const token = localStorage.getItem("token");

        const resposta = await fetch(`${API}/api/escolas`, {
            method: "GET",
            headers: {
                "Authorization": `Bearer ${token}`,
                "Content-Type": "application/json"
            }
        });

        if (!resposta.ok) {
            throw new Error("Erro ao consultar escolas.");
        }

        const escolas = await resposta.json();

        tabela.innerHTML = "";

        if (escolas.length === 0) {
            tabela.innerHTML = `
                <tr>
                    <td colspan="7">Nenhuma escola cadastrada.</td>
                </tr>
            `;
            return;
        }

        escolas.forEach(escola => {
            const linha = document.createElement("tr");

            const valores = [
    escola.nome || "",
    escola.codigo || "",
    escola.diretor || "",
    escola.telefone || "",
    escola.status || ""
];

            valores.forEach(valor => {
                const coluna = document.createElement("td");
                coluna.textContent = valor;
                linha.appendChild(coluna);
            });

            
const colunaAcoes = document.createElement("td");

const botaoEditar = document.createElement("button");
botaoEditar.className = "action-button";
botaoEditar.textContent = "Editar";
botaoEditar.onclick = function() {
    editarEscola(escola.id);
};

const botaoExcluir = document.createElement("button");
botaoExcluir.className = "action-button";
botaoExcluir.textContent = "Excluir";
botaoExcluir.onclick = function() {
    excluirEscola(escola.id);
};

colunaAcoes.appendChild(botaoEditar);
colunaAcoes.appendChild(botaoExcluir);

linha.appendChild(colunaAcoes);
tabela.appendChild(linha);
        });

    } catch (erro) {
        console.error("Erro ao listar escolas:", erro);
        alert("Não foi possível carregar as escolas.");
    }
}

document.addEventListener("DOMContentLoaded", listarEscolas);

// =====================================
// CADASTRO DE ESCOLA
// =====================================

const cadastroEscolaForm =
    document.getElementById("cadastroEscolaForm");

if (cadastroEscolaForm) {
    cadastroEscolaForm.addEventListener("submit", async function(event) {
        event.preventDefault();

        const nome = document.getElementById("nomeEscola").value.trim();
        const codigo = document.getElementById("codigoEscola").value.trim();
        const endereco = document.getElementById("enderecoEscola").value.trim();
        const telefone = document.getElementById("telefoneEscola").value.trim();
        const diretor = document.getElementById("diretorEscola").value.trim();
        const status = document.getElementById("statusEscola").value;

        if (!nome || !codigo || !endereco ||
            !telefone || !diretor || !status) {
            alert("Preencha todos os campos da escola.");
            return;
        }

        try {
            const resposta = await requisicaoAPI("/api/escolas", {
                method: "POST",
                body: JSON.stringify({
                    nome, codigo, endereco, telefone, diretor, status
                })
            });

            const dados = await resposta.json();

            if (!resposta.ok) {
                alert(dados.mensagem || "Erro ao cadastrar escola.");
                return;
            }

            alert(dados.mensagem || "Escola cadastrada com sucesso!");
            window.location.href = "escolas.html";

        } catch (erro) {
            console.error(erro);
            alert("Não foi possível conectar com a API.");
        }
    });
}

// =====================================
// CONFIGURAÇÕES
// =====================================

async function salvarConfiguracoes() {
    const nome = document.getElementById("nomeSistema").value.trim();
    const email = document.getElementById("emailSistema").value.trim();
    const tema = document.getElementById("temaSistema").value;
    const notificacoes = document.getElementById("notificacoes").value;

    if (!nome || !email) {
        alert("Preencha o nome e o e-mail do sistema.");
        return;
    }

    try {
        const resposta = await requisicaoAPI("/api/configuracoes", {
            method: "PUT",
            body: JSON.stringify({ nome, email, tema, notificacoes })
        });

        const dados = await resposta.json();

        if (!resposta.ok) {
            alert(dados.mensagem || "Erro ao salvar configurações.");
            return;
        }

        alert(dados.mensagem || "Configurações salvas com sucesso!");

    } catch (erro) {
        console.error(erro);
        alert("Erro ao conectar com o servidor.");
    }
}

// =====================================
// RELATÓRIOS
// =====================================

function gerarRelatorio() {
    const usuarios = JSON.parse(localStorage.getItem("usuarios")) || [];
    const escolas = JSON.parse(localStorage.getItem("escolas")) || [];

    const usuariosAtivos = usuarios.length;

    const escolasAtivas = escolas.filter(escola =>
        escola.status &&
        escola.status.toLowerCase() === "ativa"
    ).length;

    alert(
        "Relatório gerado!\n\n" +
        "Total de Usuários: " + usuarios.length +
        "\nTotal de Escolas: " + escolas.length +
        "\nUsuários Ativos: " + usuariosAtivos +
        "\nEscolas Ativas: " + escolasAtivas
    );
}