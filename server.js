
const supabaseClient = window.supabase.createClient(
    "https://cduevrybfaeinjujyazd.supabase.co",
    "sb_publishable_DYoR2ZIu-KRQ7B363PIkpQ_-oHzeeU7"
);

// ELEMENTOS DA CONTA

const accountButton = document.getElementById("accountButton");
const accountModal = document.getElementById("accountModal");
const closeAccountModal = document.getElementById("closeAccountModal");
const continueWithoutAccount = document.getElementById("continueWithoutAccount");

// ABRIR JANELA

accountButton.addEventListener("click", () => {
    accountModal.classList.add("open");
});

// FECHAR JANELA

closeAccountModal.addEventListener("click", () => {
    accountModal.classList.remove("open");
});

// CONTINUAR SEM CONTA

continueWithoutAccount.addEventListener("click", () => {
    accountModal.classList.remove("open");
});

const input = document.querySelector("input");
const button = document.querySelector(".input-area button");
const chat = document.querySelector(".chat");
const botaoNovaConversa = document.querySelector(".new-chat");
const historico = document.querySelector(".history");

let conversas = JSON.parse(localStorage.getItem("conversas")) || [];
let conversaAtual = null;

let memoriaPudim = JSON.parse(
    localStorage.getItem("memoriaPudim") || "[]"
);

function salvarConversas() {
    localStorage.setItem("conversas", JSON.stringify(conversas));
}

function salvarMemoria() {
    localStorage.setItem("memoriaPudim", JSON.stringify(memoriaPudim));
}

function limparConversasVazias() {
    conversas = conversas.filter(c => c.mensagens.length > 0);
    salvarConversas();
}

function adicionarMensagem(texto, tipo) {
    const mensagem = document.createElement("div");
    mensagem.classList.add("message");

    if (tipo === "user") {
        mensagem.classList.add("user");
    }

    mensagem.textContent = texto;
    chat.appendChild(mensagem);
    chat.scrollTop = chat.scrollHeight;
}

function atualizarHistorico() {
    historico.innerHTML = "";

    conversas.forEach(conversa => {
        const item = document.createElement("div");
        item.classList.add("history-item");

        const abrir = document.createElement("button");
        abrir.textContent = conversa.titulo;
        abrir.classList.add("history-title");

        abrir.addEventListener("click", () => {
            abrirConversa(conversa.id);
        });

        const renomear = document.createElement("button");
        renomear.textContent = "✏️";
        renomear.title = "Renomear";

        renomear.addEventListener("click", () => {
            const novoNome = prompt("Qual será o novo nome?");

            if (novoNome && novoNome.trim()) {
                conversa.titulo = novoNome.trim();
                conversa.tituloManual = true;
                salvarConversas();
                atualizarHistorico();
            }
        });

        const excluir = document.createElement("button");
        excluir.textContent = "🗑️";
        excluir.title = "Excluir";

        excluir.addEventListener("click", () => {
            if (!confirm("Quer mesmo excluir esta conversa?")) return;

            conversas = conversas.filter(c => c.id !== conversa.id);

            if (conversaAtual?.id === conversa.id) {
                conversaAtual = null;
                chat.innerHTML = `
                    <div class="message">
                        Eaaaai! Eu sou o Pudim! :3
                    </div>
                `;
            }

            salvarConversas();
            atualizarHistorico();
        });

        item.appendChild(abrir);
        item.appendChild(renomear);
        item.appendChild(excluir);

        historico.appendChild(item);
    });
}

function abrirConversa(id) {
    const encontrada = conversas.find(c => c.id === id);

    if (!encontrada) return;

    conversaAtual = encontrada;
    chat.innerHTML = "";

    conversaAtual.mensagens.forEach(mensagem => {
        adicionarMensagem(mensagem.texto, mensagem.tipo);
    });
}

function novaConversa() {
    limparConversasVazias();

    conversaAtual = {
        id: Date.now() + Math.random(),
        titulo: "Nova conversa",
        tituloManual: false,
        mensagens: []
    };

    conversas.push(conversaAtual);

    chat.innerHTML = `
        <div class="message">
            Eaaaai! Eu sou o Pudim! :3
        </div>
    `;

    salvarConversas();
    atualizarHistorico();
}

botaoNovaConversa.addEventListener("click", novaConversa);

button.addEventListener("click", enviarMensagem);

input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        enviarMensagem();
    }
});

function registrarMensagem(texto, tipo) {
    adicionarMensagem(texto, tipo);

    conversaAtual.mensagens.push({
        texto: texto,
        tipo: tipo
    });

    salvarConversas();
}

// Registra uma resposta em uma conversa específica
function registrarResposta(conversa, texto) {
    conversa.mensagens.push({
        texto: texto,
        tipo: "bot"
    });

    salvarConversas();

    if (conversaAtual?.id === conversa.id) {
        adicionarMensagem(texto, "bot");
    }
}

// Pergunta antes de guardar uma possível memória
function perguntarSobreMemoria(sugestao, conversa) {
    if (typeof sugestao !== "string" || !sugestao.trim()) {
        return;
    }

    const memoria = sugestao.trim().slice(0, 300);

    const jaExiste = memoriaPudim.some(
        item => item.toLowerCase() === memoria.toLowerCase()
    );

    if (jaExiste) return;

    const aceitar = confirm(
        `O Pudim encontrou uma possível lembrança! :3\n\n` +
        `"${memoria}"\n\n` +
        `Quer guardar isso na memória?`
    );

    if (!aceitar) {
        return;
    }

    if (memoriaPudim.length >= 50) {
        alert("Minha memória está cheia! :P");
        return;
    }

    memoriaPudim.push(memoria);
    salvarMemoria();

    registrarResposta(
        conversa,
        "Pode deixar! Guardei essa informação na minha memória. :3"
    );
}

async function enviarMensagem() {
    const texto = input.value.trim();

    if (!texto) return;

    if (!conversaAtual) {
        novaConversa();
    }

    const comandoLembrar = texto.match(
        /^Pudim,\s*lembre que\s+(.+)$/i
    );

    if (comandoLembrar) {
        const memoria = comandoLembrar[1].trim();

        if (memoriaPudim.some(
            item => item.toLowerCase() === memoria.toLowerCase()
        )) {
            input.value = "";
            registrarMensagem(texto, "user");
            registrarMensagem("Isso eu já tenho guardado! :P", "bot");
            return;
        }

        if (memoriaPudim.length >= 50) {
            input.value = "";
            registrarMensagem(texto, "user");
            registrarMensagem("Minha memória está cheia! :P", "bot");
            return;
        }

        memoriaPudim.push(memoria);
        salvarMemoria();

        input.value = "";
        registrarMensagem(texto, "user");
        registrarMensagem("Pode deixar! Vou guardar isso na minha memória. :3", "bot");
        return;
    }

    const comandoEsquecer = texto.match(
        /^Pudim,\s*esqueça:\s*(.+)$/i
    );

    if (comandoEsquecer) {
        const memoria = comandoEsquecer[1].trim().toLowerCase();

        const quantidadeAntes = memoriaPudim.length;

        memoriaPudim = memoriaPudim.filter(
            item => item.toLowerCase() !== memoria
        );

        salvarMemoria();

        input.value = "";
        registrarMensagem(texto, "user");

        if (memoriaPudim.length < quantidadeAntes) {
            registrarMensagem("Prontinho! Apaguei essa lembrança. :3", "bot");
        } else {
            registrarMensagem("Não encontrei essa informação na minha memória. :P", "bot");
        }

        return;
    }

    const idDaConversa = conversaAtual.id;
    const primeiraMensagem = conversaAtual.mensagens.length === 0;

    registrarMensagem(texto, "user");

    atualizarHistorico();
    input.value = "";

    let digitando = null;

    if (conversaAtual?.id === idDaConversa) {
        digitando = document.createElement("div");
        digitando.classList.add("message", "digitando");
        digitando.textContent = "Pudim está pensando... 🍮";
        chat.appendChild(digitando);
        chat.scrollTop = chat.scrollHeight;
    }

    const conversaDestino = conversas.find(
        c => c.id === idDaConversa
    );

    if (!conversaDestino) return;

    try {
        const resposta = await fetch("/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: texto,
                history: conversaDestino.mensagens.slice(0, -1),
                memory: memoriaPudim,
                generateTitle: primeiraMensagem && !conversaDestino.tituloManual
            })
        });

        const dados = await resposta.json();

        if (!resposta.ok) {
            throw new Error(dados.error || "Erro no servidor.");
        }

        const respostaTexto = dados.reply || "Não consegui responder.";

        const conversaEncontrada = conversas.find(
            c => c.id === idDaConversa
        );

        if (!conversaEncontrada) return;

        if (
            primeiraMensagem &&
            !conversaEncontrada.tituloManual &&
            dados.title
        ) {
            conversaEncontrada.titulo = dados.title;
            atualizarHistorico();
        }

        conversaEncontrada.mensagens.push({
            texto: respostaTexto,
            tipo: "bot"
        });

        salvarConversas();

        if (digitando) {
            digitando.remove();
        }

        if (conversaAtual?.id === idDaConversa) {
            adicionarMensagem(respostaTexto, "bot");
        }

        // Pergunta se o usuário deseja guardar a possível lembrança
        if (dados.memorySuggestion) {
            perguntarSobreMemoria(
                dados.memorySuggestion,
                conversaEncontrada
            );
        }

    } catch (erro) {
        console.error(erro);

        const conversaEncontrada = conversas.find(
            c => c.id === idDaConversa
        );

        if (!conversaEncontrada) return;

        const erroTexto = "Não consegui conversar com o servidor!";

        conversaEncontrada.mensagens.push({
            texto: erroTexto,
            tipo: "bot"
        });

        salvarConversas();

        if (digitando) {
            digitando.remove();
        }

        if (conversaAtual?.id === idDaConversa) {
            adicionarMensagem(erroTexto, "bot");
        }
    }
}

limparConversasVazias();
atualizarHistorico();

if (conversas.length > 0) {
    abrirConversa(conversas[conversas.length - 1].id);
}
