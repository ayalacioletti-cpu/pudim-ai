const supabaseClient = window.supabase.createClient(
    "https://cduevrybfaeinjujyazd.supabase.co",
    "sb_publishable_DYoR2ZIu-KRQ7B363PIkpQ_-oHzeeU7"
);

// ========================================
// ELEMENTOS DA PÁGINA
// ========================================

const input = document.querySelector(".input-area input");
const button = document.getElementById("sendButton");
const chat = document.querySelector(".chat");
const botaoNovaConversa = document.querySelector(".new-chat");
const historico = document.querySelector(".history");

const historyPinned = document.getElementById("historyPinned");
const historyActive = document.getElementById("historyActive");

const archiveAvailableList = document.getElementById("archiveAvailableList");
const archiveStoredList = document.getElementById("archiveStoredList");
const archiveAvailableEmpty = document.getElementById("archiveAvailableEmpty");
const archiveStoredEmpty = document.getElementById("archiveStoredEmpty");

const continueWithoutAccount = document.getElementById("continueWithoutAccount");
const googleLoginButton = document.getElementById("googleLoginButton");
const logoutButton = document.getElementById("logoutButton");
const accountDescription = document.getElementById("accountDescription");

const accountAvatar = document.getElementById("accountAvatar");
const accountName = document.getElementById("accountName");
const accountEmail = document.getElementById("accountEmail");

const mobileHistoryButton = document.getElementById("mobileHistoryButton");
const sidebar = document.getElementById("sidebar");
const closeSidebar = document.getElementById("closeSidebar");

const settingsButton = document.getElementById("settingsButton");
const settingsModal = document.getElementById("settingsModal");
const closeSettingsModal = document.getElementById("closeSettingsModal");

const backgroundUploadButton = document.getElementById("backgroundUploadButton");

// ========================================
// CONFIGURAÇÕES
// ========================================

const settingsTabs = document.querySelectorAll(".settings-tab");
const settingsPanels = document.querySelectorAll(".settings-panel");

const personalityStyle = document.getElementById("personalityStyle");
const personalityCustom = document.getElementById("personalityCustom");
const userNickname = document.getElementById("userNickname");
const responseLength = document.getElementById("responseLength");
const emojiLevel = document.getElementById("emojiLevel");
const showTimestamps = document.getElementById("showTimestamps");

const saveSettingsButton = document.getElementById("saveSettings");
const resetSettingsButton = document.getElementById("resetSettings");

const themeOptions = document.querySelectorAll(".theme-option");

// ========================================
// PUDIM+
// ========================================

const openPudimPlus = document.getElementById("openPudimPlus");
const closePudimPlus = document.getElementById("closePudimPlus");
const pudimPlusModal = document.getElementById("pudimPlusModal");
const subscribePudimPlus = document.getElementById("subscribePudimPlus");
const managePudimPlus = document.getElementById("managePudimPlus");
const pudimPlusStatus = document.getElementById("pudimPlusStatus");

// ========================================
// CONFIGURAÇÕES PADRÃO
// ========================================

const configuracoesPadrao = {
    personalityStyle: "padrao",
    personalityCustom: "",
    userNickname: "",
    responseLength: "media",
    emojiLevel: "moderado",
    showTimestamps: false,
    theme: "roxo"
};

let configuracoes = { ...configuracoesPadrao };

// ========================================
// ESTADO
// ========================================

let usuarioAtual = null;
let sincronizacaoPronta = false;
let filaSincronizacao = Promise.resolve();
let conversaAtual = null;
let sessaoInicialProcessada = false;

let conversas = [];
let memoriaPudim = [];

let planoAtual = "free";
let usuarioPlusAtivo = false;
let usuarioPlusVipAtivo = false;
let beneficiosPlusAtivos = false;
let limiteMemoria = 100;

// ========================================
// DADOS LOCAIS
// ========================================

function lerJSON(chave, padrao) {
    try {
        const valor = JSON.parse(localStorage.getItem(chave));
        return valor ?? padrao;
    } catch {
        return padrao;
    }
}

function chaveUsuario(tipo) {
    return `pudim_${usuarioAtual.id}_${tipo}`;
}

function salvarDadosLocais() {
    if (usuarioAtual) {
        localStorage.setItem(
            chaveUsuario("conversas"),
            JSON.stringify(conversas)
        );

        localStorage.setItem(
            chaveUsuario("memorias"),
            JSON.stringify(memoriaPudim)
        );
    } else {
        localStorage.setItem("conversas", JSON.stringify(conversas));
        localStorage.setItem("memoriaPudim", JSON.stringify(memoriaPudim));
    }
}

// ========================================
// UUID
// ========================================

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

// ========================================
// FILA DE SINCRONIZAÇÃO
// ========================================

function adicionarNaFila(tarefa) {
    const execucao = filaSincronizacao.then(tarefa);

    filaSincronizacao = execucao.catch(erro => {
        console.error("Erro na fila de sincronização:", erro);
    });

    return execucao;
}

// ========================================
// CONVERSAS
// ========================================

function sincronizarConversas() {
    if (!usuarioAtual || !sincronizacaoPronta) return;

    const usuarioId = usuarioAtual.id;

    const dados = conversas.map(conversa => ({
        id: conversa.id,
        user_id: usuarioId,
        titulo: conversa.titulo,
        mensagens: conversa.mensagens,
        pinned: Boolean(conversa.pinned),
        archived: Boolean(conversa.archived),
        atualizada_em: new Date().toISOString()
    }));

    if (dados.length === 0) return;

    return adicionarNaFila(async () => {
        if (usuarioAtual?.id !== usuarioId || !sincronizacaoPronta) {
            return;
        }

        const { error } = await supabaseClient
            .from("conversas")
            .upsert(dados, { onConflict: "id" });

        if (error) throw error;
    }).catch(erro => {
        console.error("Erro ao sincronizar conversas:", erro);
    });
}

function excluirConversaNuvem(id, usuarioId) {
    return adicionarNaFila(async () => {
        if (usuarioAtual?.id !== usuarioId) return;

        const { error } = await supabaseClient
            .from("conversas")
            .delete()
            .eq("id", id)
            .eq("user_id", usuarioId);

        if (error) throw error;
    });
}

// ========================================
// TEMAS
// ========================================

const temasDisponiveis = [
    "roxo",
    "escuro",
    "claro",
    "oceano",
    "floresta",
    "rosa"
];

function aplicarTema(tema) {
    const temaValido = temasDisponiveis.includes(tema)
        ? tema
        : "roxo";

    document.documentElement.dataset.theme = temaValido;

    themeOptions.forEach(botao => {
        const ativo = botao.dataset.theme === temaValido;

        botao.classList.toggle("active", ativo);
        botao.setAttribute("aria-pressed", String(ativo));
    });
}

function selecionarTema(tema) {
    if (!temasDisponiveis.includes(tema)) return;

    configuracoes.theme = tema;

    aplicarTema(tema);

    const chave = usuarioAtual
        ? `pudim_${usuarioAtual.id}_configuracoes`
        : "pudim_configuracoes";

    localStorage.setItem(chave, JSON.stringify(configuracoes));

    sincronizarConfiguracoes();
}

themeOptions.forEach(botao => {
    botao.addEventListener("click", () => {
        selecionarTema(botao.dataset.theme);
    });
});

// ========================================
// NORMALIZAR CONFIGURAÇÕES
// ========================================

function normalizarConfiguracoes(dados) {
    const estilos = ["padrao", "formal", "divertido", "tecnico", "calmo"];
    const tamanhos = ["curta", "media", "longa"];
    const emojis = ["pouco", "moderado", "muito"];

    return {
        personalityStyle: estilos.includes(dados?.personalityStyle)
            ? dados.personalityStyle
            : "padrao",

        personalityCustom: String(dados?.personalityCustom || "").slice(0, 1000),

        userNickname: String(dados?.userNickname || "").slice(0, 40),

        responseLength: tamanhos.includes(dados?.responseLength)
            ? dados.responseLength
            : "media",

        emojiLevel: emojis.includes(dados?.emojiLevel)
            ? dados.emojiLevel
            : "moderado",

        showTimestamps: Boolean(dados?.showTimestamps),

        theme: temasDisponiveis.includes(dados?.theme)
            ? dados.theme
            : "roxo"
    };
}

// ========================================
// APLICAR CONFIGURAÇÕES NA INTERFACE
// ========================================

function aplicarConfiguracoesNaUI() {
    if (personalityStyle) {
        personalityStyle.value = configuracoes.personalityStyle;
    }

    if (personalityCustom) {
        personalityCustom.value = configuracoes.personalityCustom;
    }

    if (userNickname) {
        userNickname.value = configuracoes.userNickname;
    }

    if (responseLength) {
        responseLength.value = configuracoes.responseLength;
    }

    if (emojiLevel) {
        emojiLevel.value = configuracoes.emojiLevel;
    }

    if (showTimestamps) {
        showTimestamps.checked = configuracoes.showTimestamps;
    }

    aplicarTema(configuracoes.theme);
}

// ========================================
// SINCRONIZAR CONFIGURAÇÕES
// ========================================

async function sincronizarConfiguracoes() {
    if (!usuarioAtual) return true;

    if (!sincronizacaoPronta) return false;

    const usuarioId = usuarioAtual.id;

    const { error } = await supabaseClient
        .from("configuracoes_usuario")
        .upsert({
            user_id: usuarioId,
            configuracoes,
            atualizado_em: new Date().toISOString()
        }, { onConflict: "user_id" });

    if (error) {
        console.error("Erro ao sincronizar configurações:", error);
        return false;
    }

    return true;
}

// ========================================
// CARREGAR CONFIGURAÇÕES
// ========================================

async function carregarConfiguracoes() {
    const chave = usuarioAtual
        ? `pudim_${usuarioAtual.id}_configuracoes`
        : "pudim_configuracoes";

    configuracoes = normalizarConfiguracoes(
        lerJSON(chave, configuracoesPadrao)
    );

    if (usuarioAtual) {
        const { data, error } = await supabaseClient
            .from("configuracoes_usuario")
            .select("configuracoes")
            .eq("user_id", usuarioAtual.id)
            .maybeSingle();

        if (error) {
            console.error("Erro ao carregar configurações:", error);
        } else if (data?.configuracoes) {
            configuracoes = normalizarConfiguracoes(data.configuracoes);
        }
    }

    localStorage.setItem(chave, JSON.stringify(configuracoes));

    aplicarConfiguracoesNaUI();
}

// ========================================
// SALVAR CONFIGURAÇÕES
// ========================================

async function salvarConfiguracoes() {
    configuracoes = normalizarConfiguracoes({
        personalityStyle: personalityStyle?.value,
        personalityCustom: personalityCustom?.value,
        userNickname: userNickname?.value,
        responseLength: responseLength?.value,
        emojiLevel: emojiLevel?.value,
        showTimestamps: showTimestamps?.checked,
        theme: configuracoes.theme
    });

    const chave = usuarioAtual
        ? `pudim_${usuarioAtual.id}_configuracoes`
        : "pudim_configuracoes";

    localStorage.setItem(chave, JSON.stringify(configuracoes));

    aplicarConfiguracoesNaUI();

    const sincronizou = await sincronizarConfiguracoes();

    if (!sincronizou) {
        alert("As configurações foram salvas neste dispositivo, mas não consegui sincronizá-las.");
        return;
    }

    alert("Configurações salvas! :3");
}

// ========================================
// RESTAURAR CONFIGURAÇÕES
// ========================================

async function restaurarConfiguracoes() {
    if (!confirm("Deseja restaurar as configurações padrão?")) {
        return;
    }

    configuracoes = { ...configuracoesPadrao };

    aplicarConfiguracoesNaUI();

    await salvarConfiguracoes();
}

// ========================================
// EVENTOS DAS CONFIGURAÇÕES
// ========================================

settingsTabs.forEach(tab => {
    tab.addEventListener("click", () => {
        const painel = tab.dataset.tab;

        settingsTabs.forEach(item => {
            item.classList.toggle("active", item === tab);
        });

        settingsPanels.forEach(item => {
            item.classList.toggle(
                "active",
                item.id === `panel-${painel}`
            );
        });
    });
});

if (saveSettingsButton) {
    saveSettingsButton.addEventListener("click", salvarConfiguracoes);
}

if (resetSettingsButton) {
    resetSettingsButton.addEventListener("click", restaurarConfiguracoes);
}

if (settingsButton && settingsModal) {
    settingsButton.addEventListener("click", () => {
        settingsModal.classList.add("open");
    });
}

if (closeSettingsModal && settingsModal) {
    closeSettingsModal.addEventListener("click", () => {
        settingsModal.classList.remove("open");
    });
}

if (settingsModal) {
    settingsModal.addEventListener("click", event => {
        if (event.target === settingsModal) {
            settingsModal.classList.remove("open");
        }
    });
}

// ========================================
// MEMÓRIAS
// ========================================

function salvarMemoria() {
    salvarDadosLocais();
}

async function guardarMemoria(memoria) {
    const texto = memoria.trim().slice(0, 300);

    if (!texto) return false;

    const jaExiste = memoriaPudim.some(
        item => item.toLowerCase() === texto.toLowerCase()
    );

    if (jaExiste) return false;

    if (memoriaPudim.length >= limiteMemoria) {
        alert(
            `Minha memória está cheia! :P\n\n` +
            `Seu limite atual é de ${limiteMemoria} memórias.`
        );

        return false;
    }

    if (usuarioAtual && !sincronizacaoPronta) {
        alert("Aguarde a sincronização da sua conta terminar.");
        return false;
    }

    if (usuarioAtual) {
        const usuarioId = usuarioAtual.id;

        const { error } = await supabaseClient
            .from("memorias")
            .insert({
                user_id: usuarioId,
                conteudo: texto
            });

        if (error) {
            console.error("Erro ao guardar memória:", error);
            alert("Não consegui sincronizar essa memória. Tente novamente!");
            return false;
        }

        if (usuarioAtual?.id !== usuarioId) return false;
    }

    memoriaPudim.push(texto);
    salvarMemoria();

    return true;
}

async function esquecerMemoria(texto) {
    const memoria = texto.trim().toLowerCase();

    const memoriaEncontrada = memoriaPudim.find(
        item => item.toLowerCase() === memoria
    );

    if (!memoriaEncontrada) return false;

    if (usuarioAtual && !sincronizacaoPronta) {
        alert("Aguarde a sincronização da sua conta terminar.");
        return false;
    }

    if (usuarioAtual) {
        const usuarioId = usuarioAtual.id;

        const { error } = await supabaseClient
            .from("memorias")
            .delete()
            .eq("user_id", usuarioId)
            .eq("conteudo", memoriaEncontrada);

        if (error) {
            console.error("Erro ao excluir memória:", error);
            alert("Não consegui excluir essa memória da nuvem.");
            return false;
        }
    }

    memoriaPudim = memoriaPudim.filter(
        item => item.toLowerCase() !== memoria
    );

    salvarMemoria();

    return true;
}

// ========================================
// CARREGAR DADOS DA NUVEM
// ========================================

async function carregarDadosDaNuvem(usuario) {
    sincronizacaoPronta = false;

    try {
        const { data: conversasNuvem, error: erroConversas } =
            await supabaseClient
                .from("conversas")
                .select("*")
                .eq("user_id", usuario.id)
                .order("atualizada_em", { ascending: false });

        if (erroConversas) throw erroConversas;

        const { data: memoriasNuvem, error: erroMemorias } =
            await supabaseClient
                .from("memorias")
                .select("conteudo")
                .eq("user_id", usuario.id);

        if (erroMemorias) throw erroMemorias;

        if (usuarioAtual?.id !== usuario.id) return;

        conversas = (conversasNuvem || []).map(conversa => ({
            id: conversa.id,
            titulo: conversa.titulo,
            tituloManual: false,
            mensagens: conversa.mensagens || [],
            pinned: Boolean(conversa.pinned),
            archived: Boolean(conversa.archived)
        }));

        memoriaPudim = (memoriasNuvem || []).map(item => item.conteudo);

        sincronizacaoPronta = true;

        salvarDadosLocais();
        atualizarHistorico();

        const primeiraAtiva = conversas.find(c => !c.archived);

        if (primeiraAtiva) {
            abrirConversa(primeiraAtiva.id);
        } else {
            conversaAtual = null;
            mostrarBoasVindas();
        }

    } catch (erro) {
        console.error("Erro ao carregar dados:", erro);

        sincronizacaoPronta = false;

        if (usuarioAtual?.id === usuario.id) {
            chat.innerHTML = `
                <div class="message">
                    Não consegui carregar seus dados. Tente atualizar a página.
                </div>
            `;

            alert(
                "Não consegui carregar os dados da sua conta. " +
                "Seus dados continuam preservados."
            );
        }
    }
}

// ========================================
// CARREGAR DADOS ANÔNIMOS
// ========================================

function carregarDadosLocais() {
    conversas = lerJSON("conversas", []).map(conversa => ({
        ...conversa,
        pinned: Boolean(conversa.pinned),
        archived: Boolean(conversa.archived)
    }));

    memoriaPudim = lerJSON("memoriaPudim", []);
    conversaAtual = null;

    atualizarHistorico();

    const primeiraAtiva = [...conversas].reverse().find(c => !c.archived);

    if (primeiraAtiva) {
        abrirConversa(primeiraAtiva.id);
    } else {
        mostrarBoasVindas();
    }
}

// ========================================
// BOAS-VINDAS
// ========================================

function mostrarBoasVindas() {
    conversaAtual = null;

    chat.innerHTML = `
        <div class="message">
            Eaaaai! Eu sou o Pudim! :3
        </div>
    `;
}

// ========================================
// PERFIL DA CONTA
// ========================================

function atualizarPerfil() {
    if (!accountAvatar || !accountName || !accountEmail) return;

    accountAvatar.innerHTML = "";

    if (!usuarioAtual) {
        accountName.textContent = "Visitante";
        accountEmail.textContent = "Sem conta conectada";

        const icone = document.createElement("span");
        icone.textContent = "👤";
        accountAvatar.appendChild(icone);

        return;
    }

    const metadados = usuarioAtual.user_metadata || {};

    const nome =
        metadados.full_name ||
        metadados.name ||
        usuarioAtual.email?.split("@")[0] ||
        "Usuário";

    const email = usuarioAtual.email || "Conta Google";

    const foto =
        metadados.avatar_url ||
        metadados.picture ||
        null;

    accountName.textContent = nome;
    accountEmail.textContent = email;

    if (foto) {
        const imagem = document.createElement("img");

        imagem.src = foto;
        imagem.alt = "Foto de perfil";
        imagem.referrerPolicy = "no-referrer";

        imagem.onerror = () => {
            imagem.remove();

            const icone = document.createElement("span");
            icone.textContent = "👤";
            accountAvatar.appendChild(icone);
        };

        accountAvatar.appendChild(imagem);
    } else {
        const icone = document.createElement("span");
        icone.textContent = "👤";
        accountAvatar.appendChild(icone);
    }
}

// ========================================
// VERIFICAR STATUS DO PUDIM+
// ========================================

async function atualizarStatusPudimPlus() {
    usuarioPlusAtivo = false;
    usuarioPlusVipAtivo = false;
    beneficiosPlusAtivos = false;
    limiteMemoria = 100;

    if (!usuarioAtual) {
        planoAtual = "free";

        if (pudimPlusStatus) {
            pudimPlusStatus.textContent = "Plano gratuito";
        }

        atualizarInterfacePudimPlus();
        return;
    }

    const usuarioId = usuarioAtual.id;

    planoAtual = "verificando";

    if (pudimPlusStatus) {
        pudimPlusStatus.textContent = "Verificando seu plano...";
    }

    try {
        const { data, error } =
            await supabaseClient.auth.getSession();

        if (error) throw error;

        const token = data.session?.access_token;

        if (!token) {
            throw new Error("Sessão não encontrada.");
        }

        const resposta = await fetch("/account/plan", {
            method: "GET",
            headers: {
                Authorization: `Bearer ${token}`
            },
            credentials: "same-origin"
        });

        const plano = await resposta.json();

        if (!resposta.ok) {
            throw new Error(
                plano.error || "Não foi possível consultar o plano."
            );
        }

        if (usuarioAtual?.id !== usuarioId) return;

        if (!["free", "pudim_plus", "plus_vip"].includes(plano.plan)) {
            throw new Error("O servidor retornou um plano inválido.");
        }

        planoAtual = plano.plan;
        usuarioPlusAtivo = plano.hasPlus === true;
        usuarioPlusVipAtivo = plano.isVip === true;
        beneficiosPlusAtivos = plano.benefitsEnabled === true;

        limiteMemoria = Number.isInteger(plano.memoryLimit)
            ? plano.memoryLimit
            : usuarioPlusAtivo ? 200 : 100;

        if (pudimPlusStatus) {
            if (planoAtual === "plus_vip") {
                pudimPlusStatus.textContent = beneficiosPlusAtivos
                    ? "Pudim+ VIP"
                    : "Pudim+ VIP (pausado)";
            } else if (planoAtual === "pudim_plus") {
                pudimPlusStatus.textContent = beneficiosPlusAtivos
                    ? "Pudim+ ativo"
                    : "Pudim+ (benefícios pausados)";
            } else {
                pudimPlusStatus.textContent = "Plano gratuito";
            }
        }

        atualizarInterfacePudimPlus();

    } catch (erro) {
        console.error("Erro ao verificar plano:", erro);

        if (usuarioAtual?.id !== usuarioId) return;

        planoAtual = "indisponivel";
        usuarioPlusAtivo = false;
        usuarioPlusVipAtivo = false;
        beneficiosPlusAtivos = false;
        limiteMemoria = 100;

        if (pudimPlusStatus) {
            pudimPlusStatus.textContent =
                "Não foi possível verificar seu plano";
        }

        atualizarInterfacePudimPlus();
    }
}

// ========================================
// ATUALIZAR CONTA
// ========================================

async function atualizarConta() {
    atualizarPerfil();
    await atualizarStatusPudimPlus();
}

// ========================================
// PROCESSAR SESSÃO
// ========================================

async function processarSessao(session) {
    const novoUsuario = session?.user || null;

    if (
        sessaoInicialProcessada &&
        (usuarioAtual?.id ?? null) === (novoUsuario?.id ?? null)
    ) {
        return;
    }

    sessaoInicialProcessada = true;

    usuarioAtual = novoUsuario;
    sincronizacaoPronta = false;
    conversaAtual = null;

    conversas = [];
    memoriaPudim = [];

    atualizarHistorico();

    await atualizarConta();
    await carregarConfiguracoes();

    if (usuarioAtual) {
        chat.innerHTML = `
            <div class="message">
                Carregando seus dados... :3
            </div>
        `;

        await carregarDadosDaNuvem(usuarioAtual);
    } else {
        carregarDadosLocais();
    }
}

// ========================================
// LOGIN COM GOOGLE
// ========================================

if (googleLoginButton) {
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
}

// ========================================
// SAIR DA CONTA
// ========================================

if (logoutButton) {
    logoutButton.addEventListener("click", async () => {
        const { error } = await supabaseClient.auth.signOut();

        if (error) {
            console.error("Erro ao sair:", error);
            alert("Não consegui sair da conta.");
            return;
        }

        if (settingsModal) {
            settingsModal.classList.remove("open");
        }
    });
}

// ========================================
// OUVIR MUDANÇAS DE SESSÃO
// ========================================

supabaseClient.auth.onAuthStateChange((evento, session) => {
    setTimeout(() => {
        processarSessao(session);
    }, 0);
});

// ========================================
// CONTINUAR SEM CONTA
// ========================================

if (continueWithoutAccount) {
    continueWithoutAccount.addEventListener("click", () => {
        if (settingsModal) {
            settingsModal.classList.remove("open");
        }
    });
}

// ========================================
// HISTÓRICO NO CELULAR
// ========================================

if (mobileHistoryButton && sidebar) {
    mobileHistoryButton.addEventListener("click", () => {
        sidebar.classList.toggle("open");
    });
}

if (closeSidebar && sidebar) {
    closeSidebar.addEventListener("click", () => {
        sidebar.classList.remove("open");
    });
}

// ========================================
// SALVAR CONVERSAS
// ========================================

function salvarConversas() {
    if (!sincronizacaoPronta && usuarioAtual) return;

    salvarDadosLocais();

    if (usuarioAtual) {
        sincronizarConversas();
    }
}

// ========================================
// CRIAR MENSAGEM NA TELA
// ========================================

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

// ========================================
// BOTÕES DO HISTÓRICO
// ========================================

function criarBotaoHistorico(texto, titulo, acao) {
    const botao = document.createElement("button");

    botao.textContent = texto;
    botao.title = titulo;
    botao.type = "button";
    botao.addEventListener("click", acao);

    return botao;
}

// ========================================
// ITEM DE CONVERSA
// ========================================

function criarItemHistorico(conversa) {
    const item = document.createElement("div");
    item.classList.add("history-item");

    if (conversa.pinned) {
        item.classList.add("pinned");
    }

    if (conversa.id === conversaAtual?.id) {
        item.classList.add("selected");
    }

    const abrir = document.createElement("button");
    abrir.textContent = conversa.titulo;
    abrir.classList.add("history-title");
    abrir.type = "button";

    abrir.addEventListener("click", () => {
        abrirConversa(conversa.id);

        if (sidebar) {
            sidebar.classList.remove("open");
        }
    });

    item.appendChild(abrir);

    const acoes = document.createElement("div");
    acoes.classList.add("history-actions");

    const renomear = criarBotaoHistorico(
        "✏️",
        "Renomear",
        () => {
            const novoNome = prompt("Qual será o novo nome?", conversa.titulo);

            if (novoNome && novoNome.trim()) {
                conversa.titulo = novoNome.trim().slice(0, 100);
                conversa.tituloManual = true;

                salvarConversas();
                atualizarHistorico();
            }
        }
    );

    renomear.classList.add("history-action");
    acoes.appendChild(renomear);

    const fixar = criarBotaoHistorico(
        conversa.pinned ? "📌" : "📍",
        conversa.pinned ? "Desafixar" : "Fixar",
        () => {
            conversa.pinned = !conversa.pinned;
            salvarConversas();
            atualizarHistorico();
        }
    );

    fixar.classList.add("history-action");
    acoes.appendChild(fixar);

    const excluir = criarBotaoHistorico(
        "🗑️",
        "Excluir",
        async () => {
            if (!confirm("Quer mesmo excluir esta conversa?")) return;

            const usuarioId = usuarioAtual?.id;

            conversas = conversas.filter(c => c.id !== conversa.id);

            if (conversaAtual?.id === conversa.id) {
                mostrarBoasVindas();
            }

            salvarConversas();

            if (usuarioId && sincronizacaoPronta) {
                try {
                    await excluirConversaNuvem(conversa.id, usuarioId);
                } catch (erro) {
                    console.error("Erro ao excluir conversa:", erro);
                    alert("Não consegui excluir a conversa da nuvem.");
                }
            }

            atualizarHistorico();
        }
    );

    excluir.classList.add("history-action");
    acoes.appendChild(excluir);

    item.appendChild(acoes);

    return item;
}

// ========================================
// ITEM DA TELA DE ARQUIVAMENTO
// ========================================

function criarItemArquivamento(conversa, arquivada = false) {
    const item = document.createElement("div");
    item.classList.add("history-item");

    const titulo = document.createElement("span");
    titulo.classList.add("history-title");
    titulo.textContent = conversa.titulo;
    titulo.title = conversa.titulo;

    item.appendChild(titulo);

    const acoes = document.createElement("div");
    acoes.classList.add("history-actions");

    if (arquivada) {
        const restaurar = criarBotaoHistorico(
            "↩️",
            "Restaurar conversa",
            () => {
                conversa.archived = false;
                conversa.pinned = false;

                salvarConversas();
                atualizarHistorico();
            }
        );

        restaurar.classList.add("history-action");
        acoes.appendChild(restaurar);

    } else {
        const arquivar = criarBotaoHistorico(
            "📦",
            "Arquivar conversa",
            () => {
                conversa.archived = true;
                conversa.pinned = false;

                if (conversaAtual?.id === conversa.id) {
                    mostrarBoasVindas();
                }

                salvarConversas();
                atualizarHistorico();
            }
        );

        arquivar.classList.add("history-action");
        acoes.appendChild(arquivar);
    }

    item.appendChild(acoes);

    return item;
}

// ========================================
// ATUALIZAR LISTAS DE ARQUIVAMENTO
// ========================================

function atualizarTelaArquivadas() {
    if (!archiveAvailableList || !archiveStoredList) return;

    const disponiveis = conversas.filter(c => !c.archived);
    const arquivadas = conversas.filter(c => c.archived);

    archiveAvailableList.innerHTML = "";
    archiveStoredList.innerHTML = "";

    disponiveis.forEach(conversa => {
        archiveAvailableList.appendChild(
            criarItemArquivamento(conversa, false)
        );
    });

    arquivadas.forEach(conversa => {
        archiveStoredList.appendChild(
            criarItemArquivamento(conversa, true)
        );
    });

    if (archiveAvailableEmpty) {
        archiveAvailableEmpty.hidden = disponiveis.length > 0;
    }

    if (archiveStoredEmpty) {
        archiveStoredEmpty.hidden = arquivadas.length > 0;
    }
}

// ========================================
// ATUALIZAR HISTÓRICO
// ========================================

function atualizarHistorico() {
    const fixadas = conversas.filter(
        conversa => conversa.pinned && !conversa.archived
    );

    const ativas = conversas.filter(
        conversa => !conversa.pinned && !conversa.archived
    );

    if (historyPinned && historyActive) {
        historyPinned.innerHTML = "";
        historyActive.innerHTML = "";

        fixadas.forEach(conversa => {
            historyPinned.appendChild(criarItemHistorico(conversa));
        });

        ativas.forEach(conversa => {
            historyActive.appendChild(criarItemHistorico(conversa));
        });

    } else if (historico) {
        historico.innerHTML = "";

        [...fixadas, ...ativas].forEach(conversa => {
            historico.appendChild(criarItemHistorico(conversa));
        });
    }

    atualizarTelaArquivadas();
}

// ========================================
// ABRIR CONVERSA
// ========================================

function abrirConversa(id) {
    const encontrada = conversas.find(c => c.id === id);

    if (!encontrada || encontrada.archived) return;

    conversaAtual = encontrada;
    chat.innerHTML = "";

    conversaAtual.mensagens.forEach(mensagem => {
        adicionarMensagem(mensagem.texto, mensagem.tipo);
    });

    atualizarHistorico();
}

// ========================================
// REMOVER CONVERSAS VAZIAS
// ========================================

function limparConversasVazias() {
    conversas = conversas.filter(conversa =>
        conversa.mensagens && conversa.mensagens.length > 0
    );

    salvarConversas();
    atualizarHistorico();
}

// ========================================
// NOVA CONVERSA
// ========================================

function novaConversa() {
    if (usuarioAtual && !sincronizacaoPronta) {
        alert("Aguarde seus dados terminarem de carregar.");
        return;
    }

    limparConversasVazias();

    mostrarBoasVindas();

    conversaAtual = {
        id: gerarUUID(),
        titulo: "Nova conversa",
        tituloManual: false,
        mensagens: [],
        pinned: false,
        archived: false
    };

    conversas.push(conversaAtual);

    salvarConversas();
    atualizarHistorico();
}

if (botaoNovaConversa) {
    botaoNovaConversa.addEventListener("click", novaConversa);
}

// ========================================
// REGISTRAR MENSAGEM
// ========================================

function registrarMensagem(texto, tipo) {
    if (!conversaAtual) return;

    adicionarMensagem(texto, tipo);

    conversaAtual.mensagens.push({
        texto,
        tipo
    });

    salvarConversas();
}

// ========================================
// REGISTRAR RESPOSTA
// ========================================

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

// ========================================
// PERGUNTAR SOBRE MEMÓRIA
// ========================================

async function perguntarSobreMemoria(sugestao, conversa) {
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

    const guardou = await guardarMemoria(memoria);

    if (guardou) {
        registrarResposta(
            conversa,
            "Pode deixar! Guardei essa informação na minha memória. :3"
        );
    }
}

// ========================================
// ENVIAR MENSAGEM
// ========================================

async function enviarMensagem() {
    const texto = input.value.trim();

    if (!texto) return;

    if (usuarioAtual && !sincronizacaoPronta) {
        alert("Aguarde seus dados terminarem de carregar.");
        return;
    }

    if (!conversaAtual) {
        novaConversa();
    }

    if (!conversaAtual) return;

    // COMANDO PARA LEMBRAR

    const comandoLembrar = texto.match(
        /^Pudim,\s*lembre que\s+(.+)$/i
    );

    if (comandoLembrar) {
        const memoria = comandoLembrar[1].trim();

        input.value = "";
        registrarMensagem(texto, "user");

        const guardou = await guardarMemoria(memoria);

        if (guardou) {
            registrarMensagem(
                "Pode deixar! Vou guardar isso na minha memória. :3",
                "bot"
            );
        } else if (memoriaPudim.some(
            item => item.toLowerCase() === memoria.toLowerCase()
        )) {
            registrarMensagem("Isso eu já tenho guardado! :P", "bot");
        }

        return;
    }

    // COMANDO PARA ESQUECER

    const comandoEsquecer = texto.match(
        /^Pudim,\s*esqueça:\s*(.+)$/i
    );

    if (comandoEsquecer) {
        const memoria = comandoEsquecer[1].trim();

        input.value = "";
        registrarMensagem(texto, "user");

        const esqueceu = await esquecerMemoria(memoria);

        if (esqueceu) {
            registrarMensagem(
                "Prontinho! Apaguei essa lembrança. :3",
                "bot"
            );
        } else {
            registrarMensagem(
                "Não encontrei essa informação na minha memória. :P",
                "bot"
            );
        }

        return;
    }

    // PREPARAR MENSAGEM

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

    if (!conversaDestino) {
        if (digitando) digitando.remove();
        return;
    }

    try {
        const { data: { session }, error: erroSessao } =
            await supabaseClient.auth.getSession();

        if (erroSessao) {
            throw new Error("Não foi possível verificar sua sessão.");
        }

        const cabecalhos = {
            "Content-Type": "application/json"
        };

        if (session?.access_token) {
            cabecalhos.Authorization =
                `Bearer ${session.access_token}`;
        }

        const resposta = await fetch("/chat", {
            method: "POST",
            headers: cabecalhos,
            credentials: "same-origin",
            body: JSON.stringify({
                conversationId: idDaConversa,
                message: texto,
                history: conversaDestino.mensagens.slice(0, -1),
                memory: memoriaPudim,
                settings: configuracoes,
                generateTitle:
                    primeiraMensagem && !conversaDestino.tituloManual
            })
        });

        const dados = await resposta.json();

        if (!resposta.ok) {
            throw new Error(dados.error || "Erro no servidor.");
        }

        const respostaTexto =
            dados.reply || "Não consegui responder.";

        const conversaEncontrada = conversas.find(
            c => c.id === idDaConversa
        );

        if (digitando) digitando.remove();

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

        if (conversaAtual?.id === idDaConversa) {
            adicionarMensagem(respostaTexto, "bot");
        }

        if (dados.memorySuggestion) {
            await perguntarSobreMemoria(
                dados.memorySuggestion,
                conversaEncontrada
            );
        }

    } catch (erro) {
        console.error(erro);

        const conversaEncontrada = conversas.find(
            c => c.id === idDaConversa
        );

        if (digitando) digitando.remove();

        if (!conversaEncontrada) return;

        const erroTexto =
            "Não consegui conversar com o servidor!";

        conversaEncontrada.mensagens.push({
            texto: erroTexto,
            tipo: "bot"
        });

        salvarConversas();

        if (conversaAtual?.id === idDaConversa) {
            adicionarMensagem(erroTexto, "bot");
        }
    }
}

// ========================================
// EVENTOS DO CHAT
// ========================================

if (button) {
    button.addEventListener("click", enviarMensagem);
}

if (input) {
    input.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            enviarMensagem();
        }
    });
}

// ========================================
// INICIALIZAÇÃO
// ========================================

chat.innerHTML = `
    <div class="message">
        Verificando sua conta... :3
    </div>
`;

async function inicializarPudim() {
    try {
        const { data, error } = await supabaseClient.auth.getSession();

        if (error) {
            throw error;
        }

        await processarSessao(data.session);

    } catch (erro) {
        console.error("Erro ao inicializar o Pudim:", erro);

        chat.innerHTML = `
            <div class="message">
                Não consegui verificar sua conta. Tente atualizar a página.
            </div>
        `;
    }
}

inicializarPudim();

// ========================================
// PUDIM+
// ========================================

// ABRIR PUDIM+

async function abrirPudimPlus() {
    if (!pudimPlusModal) return;

    pudimPlusModal.classList.add("open");

    if (usuarioAtual) {
        await atualizarStatusPudimPlus();
    } else {
        atualizarInterfacePudimPlus();
    }
}

// FECHAR PUDIM+

function fecharPudimPlus() {
    if (!pudimPlusModal) return;

    pudimPlusModal.classList.remove("open");
}

// BOTÃO DO TOPO

if (openPudimPlus) {
    openPudimPlus.addEventListener("click", abrirPudimPlus);
}


// ========================================
// GERENCIAMENTO DO PUDIM+
// ========================================

function atualizarInterfacePudimPlus() {
    if (!pudimPlusModal) return;

    const conteudo = pudimPlusModal.querySelector(".pudim-plus-content");

    if (!conteudo) return;

    let painel = document.getElementById("pudimPlusManagement");

    if (!painel) {
        painel = document.createElement("div");
        painel.id = "pudimPlusManagement";
        painel.hidden = true;

        painel.innerHTML = `
            <h2 id="pudimPlusManagementTitle">Gerenciar Pudim+</h2>

            <p id="pudimPlusManagementDescription"></p>

            <div class="plus-management-status">
                <strong>Status da assinatura:</strong>
                <span id="pudimPlusManagementPlan"></span>
            </div>

            <div class="plus-management-benefits">
                <strong>Benefícios do Pudim+</strong>

                <p id="pudimPlusBenefitsDescription"></p>

                <button
                    type="button"
                    id="togglePudimPlusBenefits"
                >
                    Desativar benefícios
                </button>
            </div>
        `;

        conteudo.appendChild(painel);
    }

    const painelAssinatura = painel;

    // Mostrar a página de gerenciamento somente para assinantes.

    const mostrarGerenciamento =
        usuarioPlusAtivo &&
        ["pudim_plus", "plus_vip"].includes(planoAtual);

    painelAssinatura.hidden = !mostrarGerenciamento;

    // Preservar o conteúdo original do modal para usuários Free.

    Array.from(conteudo.children).forEach(elemento => {
        if (
    elemento === painelAssinatura ||
    elemento === closePudimPlus ||
    elemento.contains(closePudimPlus)
) {
    return;
}
        elemento.hidden = mostrarGerenciamento;
    });

    if (!mostrarGerenciamento) return;

    const titulo = document.getElementById(
        "pudimPlusManagementTitle"
    );

    const descricao = document.getElementById(
        "pudimPlusManagementDescription"
    );

    const plano = document.getElementById(
        "pudimPlusManagementPlan"
    );

    const descricaoBeneficios = document.getElementById(
        "pudimPlusBenefitsDescription"
    );

    const botao = document.getElementById(
        "togglePudimPlusBenefits"
    );

    if (titulo) {
        titulo.textContent = usuarioPlusVipAtivo
            ? "Gerenciar Pudim+ VIP"
            : "Gerenciar Pudim+";
    }

    if (descricao) {
        descricao.textContent =
            "Aqui você pode consultar sua assinatura e controlar os benefícios.";
    }

    if (plano) {
        plano.textContent = usuarioPlusVipAtivo
            ? "Pudim+ VIP"
            : "Pudim+";
    }

    if (descricaoBeneficios) {
        descricaoBeneficios.textContent = beneficiosPlusAtivos
            ? "Seus benefícios estão ativados e disponíveis."
            : "Seus benefícios estão pausados. Sua assinatura continua ativa.";
    }

    if (botao) {
        botao.textContent = beneficiosPlusAtivos
            ? "Desativar benefícios"
            : "Ativar benefícios";

        botao.disabled = false;
    }
}

// ========================================
// ATIVAR OU DESATIVAR BENEFÍCIOS
// ========================================

async function alternarBeneficiosPlus() {
    if (!usuarioAtual || !usuarioPlusAtivo) {
        alert("Você precisa possuir uma assinatura Pudim+.");
        return;
    }

    const botao = document.getElementById(
        "togglePudimPlusBenefits"
    );

    if (!botao) return;

    const novoEstado = !beneficiosPlusAtivos;

    botao.disabled = true;
    botao.textContent = "Atualizando...";

    try {
        const { data, error } =
            await supabaseClient.auth.getSession();

        if (error) throw error;

        const token = data.session?.access_token;

        if (!token) {
            throw new Error("Sua sessão não foi encontrada.");
        }

        const resposta = await fetch("/account/plus-benefits", {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`
            },
            credentials: "same-origin",
            body: JSON.stringify({
                enabled: novoEstado
            })
        });

        const resultado = await resposta.json();

        if (!resposta.ok) {
            throw new Error(
                resultado.error ||
                "Não foi possível atualizar os benefícios."
            );
        }

        if (
            !resultado.success ||
            typeof resultado.benefitsEnabled !== "boolean"
        ) {
            throw new Error("O servidor retornou uma resposta inválida.");
        }

        planoAtual = resultado.plan;
        usuarioPlusAtivo = resultado.hasPlus === true;
        usuarioPlusVipAtivo = resultado.isVip === true;
        beneficiosPlusAtivos = resultado.benefitsEnabled;

        limiteMemoria = Number.isInteger(resultado.memoryLimit)
            ? resultado.memoryLimit
            : usuarioPlusAtivo ? 200 : 100;

        if (pudimPlusStatus) {
            if (planoAtual === "plus_vip") {
                pudimPlusStatus.textContent = beneficiosPlusAtivos
                    ? "Pudim+ VIP"
                    : "Pudim+ VIP (pausado)";
            } else {
                pudimPlusStatus.textContent = beneficiosPlusAtivos
                    ? "Pudim+ ativo"
                    : "Pudim+ (benefícios pausados)";
            }
        }

        atualizarInterfacePudimPlus();

        alert(
            beneficiosPlusAtivos
                ? "Benefícios do Pudim+ ativados! :3"
                : "Benefícios do Pudim+ pausados! :P"
        );

    } catch (erro) {
        console.error("Erro ao alterar benefícios:", erro);

        alert(
            erro.message ||
            "Não consegui atualizar seus benefícios."
        );

        atualizarInterfacePudimPlus();

    } finally {
        const botaoAtual = document.getElementById(
            "togglePudimPlusBenefits"
        );

        if (botaoAtual) {
            botaoAtual.disabled = false;
        }
    }
}

// ========================================
// EVENTO DO INTERRUPTOR
// ========================================

document.addEventListener("click", event => {
    if (event.target?.id === "togglePudimPlusBenefits") {
        alternarBeneficiosPlus();
    }
});


// BOTÃO DE FECHAR

if (closePudimPlus) {
    closePudimPlus.addEventListener("click", fecharPudimPlus);
}

// CLICAR FORA DA JANELA

if (pudimPlusModal) {
    pudimPlusModal.addEventListener("click", event => {
        if (event.target === pudimPlusModal) {
            fecharPudimPlus();
        }
    });
}

// FECHAR COM ESC

document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
        fecharPudimPlus();
    }
});

// GERENCIAR PUDIM+ EM MINHA CONTA

if (managePudimPlus) {
    managePudimPlus.addEventListener("click", async () => {
        if (settingsModal) {
            settingsModal.classList.remove("open");
        }

        await abrirPudimPlus();
    });
}

// BOTÃO DE ASSINATURA

if (subscribePudimPlus) {
    subscribePudimPlus.addEventListener("click", () => {
        alert(
            "As assinaturas do Pudim+ ainda estão sendo preparadas! :3\n\n" +
            "Em breve você poderá assinar com segurança."
        );
    });
}

// ========================================
// IMAGEM DE FUNDO DO PUDIM+
// ========================================

if (backgroundUploadButton) {
    backgroundUploadButton.addEventListener("click", () => {
        alert(
            "A personalização do plano de fundo com imagens próprias " +
            "será disponibilizada no Pudim+! :3"
        );
    });
}
