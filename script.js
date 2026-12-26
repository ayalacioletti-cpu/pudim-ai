
const supabaseClient = window.supabase.createClient(
    "https://cduevrybfaeinjujyazd.supabase.co",
    "sb_publishable_DYoR2ZIu-KRQ7B363PIkpQ_-oHzeeU7"
);

// ELEMENTOS DA PÁGINA

const input = document.querySelector(".input-area input");
const button = document.querySelector(".input-area button");
const chat = document.querySelector(".chat");
const botaoNovaConversa = document.querySelector(".new-chat");
const historico = document.querySelector(".history");

const accountButton = document.getElementById("accountButton");
const accountModal = document.getElementById("accountModal");
const closeAccountModal = document.getElementById("closeAccountModal");
const continueWithoutAccount = document.getElementById("continueWithoutAccount");
const googleLoginButton = document.getElementById("googleLoginButton");
const logoutButton = document.getElementById("logoutButton");
const accountDescription = document.getElementById("accountDescription");

const mobileHistoryButton = document.getElementById("mobileHistoryButton");
const sidebar = document.getElementById("sidebar");

// ESTADO DA CONTA

let usuarioAtual = null;
let sincronizacaoPronta = false;

// DADOS LOCAIS

let conversas = JSON.parse(localStorage.getItem("conversas")) || [];
let conversaAtual = null;

let memoriaPudim = JSON.parse(
    localStorage.getItem("memoriaPudim") || "[]"
);

// GERAR UUID PARA O SUPABASE

function gerarUUID() {
    if (crypto.randomUUID) {
        return crypto.randomUUID();
    }

    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
        const r = Math.random() * 16 | 0;
        const v = c === "x" ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

// SALVAR CONVERSAS

function salvarConversas() {
    localStorage.setItem("conversas", JSON.stringify(conversas));

    if (usuarioAtual && sincronizacaoPronta) {
        sincronizarConversas();
    }
}

// SALVAR MEMÓRIAS

function salvarMemoria() {
    localStorage.setItem(
        "memoriaPudim",
        JSON.stringify(memoriaPudim)
    );

    if (usuarioAtual && sincronizacaoPronta) {
        sincronizarMemorias();
    }
}

// SINCRONIZAR CONVERSAS COM O SUPABASE

async function sincronizarConversas() {
    if (!usuarioAtual || !sincronizacaoPronta) return;

    try {
        // Garantir que todas as conversas tenham UUID
        conversas.forEach(conversa => {
            if (
                typeof conversa.id !== "string" ||
                !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(conversa.id)
            ) {
                conversa.id = gerarUUID();
            }
        });

        localStorage.setItem("conversas", JSON.stringify(conversas));

        const dados = conversas.map(conversa => ({
            id: conversa.id,
            user_id: usuarioAtual.id,
            titulo: conversa.titulo,
            mensagens: conversa.mensagens,
            atualizada_em: new Date().toISOString()
        }));

        if (dados.length > 0) {
            const { error } = await supabaseClient
                .from("conversas")
                .upsert(dados, { onConflict: "id" });

            if (error) throw error;
        }

        const { data: conversasNuvem, error: erroBusca } =
            await supabaseClient
                .from("conversas")
                .select("id")
                .eq("user_id", usuarioAtual.id);

        if (erroBusca) throw erroBusca;

        const idsLocais = conversas.map(c => c.id);

        const idsExcluir = conversasNuvem
            .filter(c => !idsLocais.includes(c.id))
            .map(c => c.id);

        if (idsExcluir.length > 0) {
            const { error: erroExcluir } = await supabaseClient
                .from("conversas")
                .delete()
                .in("id", idsExcluir);

            if (erroExcluir) throw erroExcluir;
        }

    } catch (erro) {
        console.error("Erro ao sincronizar conversas:", erro);
    }
}

// SINCRONIZAR MEMÓRIAS COM O SUPABASE

async function sincronizarMemorias() {
    if (!usuarioAtual || !sincronizacaoPronta) return;

    try {
        const { data: memoriasNuvem, error } = await supabaseClient
            .from("memorias")
            .select("id, conteudo")
            .eq("user_id", usuarioAtual.id);

        if (error) throw error;

        const memoriasLocais = memoriaPudim.map(m => m.toLowerCase());

        const paraAdicionar = memoriaPudim.filter(memoria =>
            !memoriasNuvem.some(
                item => item.conteudo.toLowerCase() === memoria.toLowerCase()
            )
        );

        if (paraAdicionar.length > 0) {
            const { error: erroInserir } = await supabaseClient
                .from("memorias")
                .insert(
                    paraAdicionar.map(conteudo => ({
                        user_id: usuarioAtual.id,
                        conteudo
                    }))
                );

            if (erroInserir) throw erroInserir;
        }

        const paraExcluir = memoriasNuvem
            .filter(item => !memoriasLocais.includes(item.conteudo.toLowerCase()))
            .map(item => item.id);

        if (paraExcluir.length > 0) {
            const { error: erroExcluir } = await supabaseClient
                .from("memorias")
                .delete()
                .in("id", paraExcluir);

            if (erroExcluir) throw erroExcluir;
        }

    } catch (erro) {
        console.error("Erro ao sincronizar memórias:", erro);
    }
}

// CARREGAR DADOS DA NUVEM

async function carregarDadosDaNuvem() {
    if (!usuarioAtual) return;

    sincronizacaoPronta = false;

    try {
        const { data: conversasNuvem, error: erroConversas } =
            await supabaseClient
                .from("conversas")
                .select("*")
                .eq("user_id", usuarioAtual.id)
                .order("atualizada_em", { ascending: false });

        if (erroConversas) throw erroConversas;

        const { data: memoriasNuvem, error: erroMemorias } =
            await supabaseClient
                .from("memorias")
                .select("conteudo")
                .eq("user_id", usuarioAtual.id);

        if (erroMemorias) throw erroMemorias;

        // Unir conversas locais e da nuvem
        const mapaConversas = new Map();

        (conversasNuvem || []).forEach(conversa => {
            mapaConversas.set(conversa.id, {
                id: conversa.id,
                titulo: conversa.titulo,
                tituloManual: false,
                mensagens: conversa.mensagens || []
            });
        });

        conversas.forEach(conversa => {
            if (
                typeof conversa.id !== "string" ||
                !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(conversa.id)
            ) {
                conversa.id = gerarUUID();
            }

            mapaConversas.set(conversa.id, conversa);
        });

        conversas = Array.from(mapaConversas.values());

        // Unir memórias locais e da nuvem
        const mapaMemorias = new Map();

        (memoriasNuvem || []).forEach(item => {
            mapaMemorias.set(item.conteudo.toLowerCase(), item.conteudo);
        });

        memoriaPudim.forEach(memoria => {
            mapaMemorias.set(memoria.toLowerCase(), memoria);
        });

        memoriaPudim = Array.from(mapaMemorias.values());

        sincronizacaoPronta = true;

        localStorage.setItem("conversas", JSON.stringify(conversas));
        localStorage.setItem("memoriaPudim", JSON.stringify(memoriaPudim));

        await sincronizarConversas();
        await sincronizarMemorias();

        atualizarHistorico();

        if (conversaAtual) {
            abrirConversa(conversaAtual.id);
        } else if (conversas.length > 0) {
            abrirConversa(conversas[0].id);
        }

    } catch (erro) {
        console.error("Erro ao carregar dados:", erro);
        alert("Não consegui carregar seus dados da nuvem. Tente novamente.");
    }
}

// ATUALIZAR JANELA DA CONTA

function atualizarConta() {
    if (usuarioAtual) {
        accountDescription.textContent =
            `Você está conectado como ${usuarioAtual.email || "usuário Google"}.`;

        googleLoginButton.hidden = true;
        continueWithoutAccount.hidden = true;
        logoutButton.hidden = false;
    } else {
        accountDescription.textContent =
            "Entre para sincronizar suas conversas e memórias!";

        googleLoginButton.hidden = false;
        continueWithoutAccount.hidden = false;
        logoutButton.hidden = true;
    }
}

// LOGIN COM GOOGLE

googleLoginButton.addEventListener("click", async () => {
    const { error } = await supabaseClient.auth.signInWithOAuth({
        provider: "google",
        options: {
            redirectTo: window.location.origin
        }
    });

    if (error) {
        console.error("Erro no login:", error);
        alert("Não consegui entrar com o Google. Tente novamente!");
    }
});

// SAIR DA CONTA

logoutButton.addEventListener("click", async () => {
    const { error } = await supabaseClient.auth.signOut();

    if (error) {
        console.error("Erro ao sair:", error);
        alert("Não consegui sair da conta.");
        return;
    }

    accountModal.classList.remove("open");
});

// VERIFICAR SESSÃO E MUDANÇAS DE LOGIN

supabaseClient.auth.onAuthStateChange((evento, session) => {
    setTimeout(async () => {
        usuarioAtual = session?.user || null;
        sincronizacaoPronta = false;

        atualizarConta();

        if (usuarioAtual) {
            await carregarDadosDaNuvem();
        }
    }, 0);
});

// JANELA DA CONTA

accountButton.addEventListener("click", () => {
    accountModal.classList.add("open");
});

closeAccountModal.addEventListener("click", () => {
    accountModal.classList.remove("open");
});

continueWithoutAccount.addEventListener("click", () => {
    accountModal.classList.remove("open");
});

accountModal.addEventListener("click", event => {
    if (event.target === accountModal) {
        accountModal.classList.remove("open");
    }
});

// HISTÓRICO NO CELULAR

if (mobileHistoryButton && sidebar) {
    mobileHistoryButton.addEventListener("click", () => {
        sidebar.classList.toggle("open");
    });
}

// REMOVER CONVERSAS VAZIAS

function limparConversasVazias() {
    conversas = conversas.filter(c => c.mensagens.length > 0);
    salvarConversas();
}

// CRIAR MENSAGEM NA TELA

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

// ATUALIZAR HISTÓRICO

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

            if (sidebar) {
                sidebar.classList.remove("open");
            }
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

// ABRIR CONVERSA

function abrirConversa(id) {
    const encontrada = conversas.find(c => c.id === id);

    if (!encontrada) return;

    conversaAtual = encontrada;
    chat.innerHTML = "";

    conversaAtual.mensagens.forEach(mensagem => {
        adicionarMensagem(mensagem.texto, mensagem.tipo);
    });
}

// CRIAR NOVA CONVERSA

function novaConversa() {
    limparConversasVazias();

    conversaAtual = {
        id: gerarUUID(),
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

// REGISTRAR MENSAGEM

function registrarMensagem(texto, tipo) {
    adicionarMensagem(texto, tipo);

    conversaAtual.mensagens.push({
        texto,
        tipo
    });

    salvarConversas();
}

// REGISTRAR RESPOSTA EM UMA CONVERSA ESPECÍFICA

function registrarResposta(conversa, texto) {
    conversa.mensagens.push({
        texto,
        tipo: "bot"
    });

    salvarConversas();

    if (conversaAtual?.id === conversa.id) {
        adicionarMensagem(texto, "bot");
    }
}

// PERGUNTAR ANTES DE GUARDAR UMA MEMÓRIA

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

    if (!aceitar) return;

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

// ENVIAR MENSAGEM

async function enviarMensagem() {
    const texto = input.value.trim();

    if (!texto) return;

    if (!conversaAtual) {
        novaConversa();
    }

    // COMANDO PARA LEMBRAR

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

    // COMANDO PARA ESQUECER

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

    // INDICADOR DE DIGITAÇÃO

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

        // SUGESTÃO DE MEMÓRIA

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

// EVENTOS DO CHAT

button.addEventListener("click", enviarMensagem);

input.addEventListener("keydown", event => {
    if (event.key === "Enter") {
        enviarMensagem();
    }
});

// INICIALIZAÇÃO

limparConversasVazias();
atualizarHistorico();
atualizarConta();

if (conversas.length > 0) {
    abrirConversa(conversas[conversas.length - 1].id);
}
