const input = document.querySelector("input");
const button = document.querySelector(".input-area button");
const chat = document.querySelector(".chat");
const botaoNovaConversa = document.querySelector(".new-chat");
const historico = document.querySelector(".history");

let conversas = JSON.parse(localStorage.getItem("conversas")) || [];
let conversaAtual = null;

// Salvar conversas
function salvarConversas() {
    localStorage.setItem("conversas", JSON.stringify(conversas));
}

// Remover conversas vazias
function limparConversasVazias() {
    conversas = conversas.filter(c => c.mensagens.length > 0);
    salvarConversas();
}

// Criar mensagem na tela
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

// Atualizar histórico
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

// Abrir conversa antiga
function abrirConversa(id) {
    const encontrada = conversas.find(c => c.id === id);

    if (!encontrada) return;

    conversaAtual = encontrada;
    chat.innerHTML = "";

    conversaAtual.mensagens.forEach(mensagem => {
        adicionarMensagem(mensagem.texto, mensagem.tipo);
    });
}

// Criar conversa nova
function novaConversa() {
    limparConversasVazias();

    conversaAtual = {
        id: Date.now() + Math.random(),
        titulo: "Nova conversa",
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

// Eventos de envio
button.addEventListener("click", enviarMensagem);

input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        enviarMensagem();
    }
});

// Enviar mensagem
async function enviarMensagem() {
    const texto = input.value.trim();

    if (!texto) return;

    if (!conversaAtual) {
        novaConversa();
    }

    const idDaConversa = conversaAtual.id;

    adicionarMensagem(texto, "user");

    conversaAtual.mensagens.push({
        texto: texto,
        tipo: "user"
    });

    if (conversaAtual.mensagens.length === 1) {
        conversaAtual.titulo = texto.slice(0, 30);
    }

    salvarConversas();
    atualizarHistorico();

    input.value = "";

    // ===== Indicador de "Pudim está pensando..." =====
    let digitando = null;

    if (conversaAtual?.id === idDaConversa) {
        digitando = document.createElement("div");
        digitando.classList.add("message", "digitando");
        digitando.textContent = "Pudim está pensando... 🍮";
        chat.appendChild(digitando);
        chat.scrollTop = chat.scrollHeight;
    }
    // =================================================

    const conversaDestino = conversas.find(
        c => c.id === idDaConversa
    );

    if (!conversaDestino) return;

    try {
        const resposta = await fetch("http://localhost:3000/chat", {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: texto,
                history: conversaDestino.mensagens.slice(0, -1)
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

        conversaEncontrada.mensagens.push({
            texto: respostaTexto,
            tipo: "bot"
        });

        salvarConversas();

        // Remove o "pensando..." e mostra a resposta
        if (digitando) {
            digitando.remove();
        }

        if (conversaAtual?.id === idDaConversa) {
            adicionarMensagem(respostaTexto, "bot");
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

        // Remove o "pensando..." e mostra o erro
        if (digitando) {
            digitando.remove();
        }

        if (conversaAtual?.id === idDaConversa) {
            adicionarMensagem(erroTexto, "bot");
        }
    }
}

// Carregar histórico ao abrir o site
limparConversasVazias();
atualizarHistorico();

if (conversas.length > 0) {
    abrirConversa(conversas[conversas.length - 1].id);
}
