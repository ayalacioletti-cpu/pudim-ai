const supabaseClient = window.supabase.createClient(
        "https://cduevrybfaeinjujyazd.supabase.co",
        "sb_publishable_DYoR2ZIu-KRQ7B363PIkpQ_-oHzeeU7"
    );

    // ELEMENTOS DA PÁGINA

    const input = document.querySelector(".input-area input");
    const button = document.getElementById("sendButton");
    const chat = document.querySelector(".chat");
    const botaoNovaConversa = document.querySelector(".new-chat");
    const historico = document.querySelector(".history");

    const historyPinned = document.getElementById("historyPinned");
    const historyActive = document.getElementById("historyActive");
    const historyArchived = document.getElementById("historyArchived");
    const archivedSection = document.getElementById("archivedSection");
    const archivedToggle = document.getElementById("archivedToggle");
    const archivedCount = document.getElementById("archivedCount");

    const accountButton = document.getElementById("accountButton");
    const accountModal = document.getElementById("accountModal");
    const closeAccountModal = document.getElementById("closeAccountModal");
    const continueWithoutAccount = document.getElementById("continueWithoutAccount");
    const googleLoginButton = document.getElementById("googleLoginButton");
    const logoutButton = document.getElementById("logoutButton");
    const accountDescription = document.getElementById("accountDescription");

    const mobileHistoryButton = document.getElementById("mobileHistoryButton");
    const sidebar = document.getElementById("sidebar");
    const closeSidebar = document.getElementById("closeSidebar");

    const settingsButton = document.getElementById("settingsButton");
    const settingsModal = document.getElementById("settingsModal");
    const closeSettingsModal = document.getElementById("closeSettingsModal");

    // ELEMENTOS DAS CONFIGURAÇÕES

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

    // CONFIGURAÇÕES PADRÃO

    const configuracoesPadrao = {
        personalityStyle: "padrao",
        personalityCustom: "",
        userNickname: "",
        responseLength: "media",
        emojiLevel: "moderado",
        showTimestamps: false
    };

    let configuracoes = { ...configuracoesPadrao };

    // ESTADO DA CONTA

    let usuarioAtual = null;
    let sincronizacaoPronta = false;
    let filaSincronizacao = Promise.resolve();
    let conversaAtual = null;
    let sessaoInicialProcessada = false;

    let conversas = [];
    let memoriaPudim = [];
    let arquivosArquivadosAbertos = false;

    // DADOS LOCAIS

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

    // GERAR UUID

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

    // FILA DE SINCRONIZAÇÃO

    function adicionarNaFila(tarefa) {
        const execucao = filaSincronizacao.then(tarefa);

        filaSincronizacao = execucao.catch(erro => {
            console.error("Erro na fila de sincronização:", erro);
        });

        return execucao;
    }

    // SALVAR CONVERSAS

    function salvarConversas() {
        if (!usuarioAtual) {
            salvarDadosLocais();
            return;
        }

        if (!sincronizacaoPronta) return;

        salvarDadosLocais();
        sincronizarConversas();
    }



    // SINCRONIZAR CONVERSAS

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

    // EXCLUIR CONVERSA DA NUVEM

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

    // NORMALIZAR CONFIGURAÇÕES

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

            showTimestamps: Boolean(dados?.showTimestamps)
        };
    }

    // APLICAR CONFIGURAÇÕES NA INTERFACE

    function aplicarConfiguracoesNaUI() {
        if (!personalityStyle) return;

        personalityStyle.value = configuracoes.personalityStyle;
        personalityCustom.value = configuracoes.personalityCustom;
        userNickname.value = configuracoes.userNickname;
        responseLength.value = configuracoes.responseLength;
        emojiLevel.value = configuracoes.emojiLevel;
        showTimestamps.checked = configuracoes.showTimestamps;
    }

    // CARREGAR CONFIGURAÇÕES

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

    // SALVAR CONFIGURAÇÕES

    async function salvarConfiguracoes() {
        configuracoes = normalizarConfiguracoes({
            personalityStyle: personalityStyle.value,
            personalityCustom: personalityCustom.value,
            userNickname: userNickname.value,
            responseLength: responseLength.value,
            emojiLevel: emojiLevel.value,
            showTimestamps: showTimestamps.checked
        });

        const chave = usuarioAtual
            ? `pudim_${usuarioAtual.id}_configuracoes`
            : "pudim_configuracoes";

        localStorage.setItem(chave, JSON.stringify(configuracoes));

        if (usuarioAtual) {
            const { error } = await supabaseClient
                .from("configuracoes_usuario")
                .upsert({
                    user_id: usuarioAtual.id,
                    configuracoes,
                    atualizado_em: new Date().toISOString()
                }, { onConflict: "user_id" });

            if (error) {
                console.error("Erro ao salvar configurações:", error);
                alert("Não consegui sincronizar as configurações.");
                return;
            }
        }

        alert("Configurações salvas! :3");
    }

    // RESTAURAR CONFIGURAÇÕES

    async function restaurarConfiguracoes() {
        if (!confirm("Deseja restaurar as configurações padrão?")) {
            return;
        }

        configuracoes = { ...configuracoesPadrao };
        aplicarConfiguracoesNaUI();

        await salvarConfiguracoes();
    }

    // EVENTOS DAS CONFIGURAÇÕES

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

    saveSettingsButton.addEventListener("click", salvarConfiguracoes);
    resetSettingsButton.addEventListener("click", restaurarConfiguracoes);

    settingsButton.addEventListener("click", () => {
        settingsModal.classList.add("open");
    });

    closeSettingsModal.addEventListener("click", () => {
        settingsModal.classList.remove("open");
    });

    settingsModal.addEventListener("click", event => {
        if (event.target === settingsModal) {
            settingsModal.classList.remove("open");
        }
    });

    // MEMÓRIAS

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

        if (memoriaPudim.length >= 50) {
            alert("Minha memória está cheia! :P");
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

    // CARREGAR DADOS DA NUVEM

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

    // CARREGAR DADOS ANÔNIMOS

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

    // BOAS-VINDAS

    function mostrarBoasVindas() {
        conversaAtual = null;

        chat.innerHTML = `
            <div class="message">
                Eaaaai! Eu sou o Pudim! :3
            </div>
        `;
    }

    // ATUALIZAR CONTA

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

    // PROCESSAR SESSÃO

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

        atualizarConta();
        atualizarHistorico();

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

    // OUVIR MUDANÇAS DE SESSÃO

    supabaseClient.auth.onAuthStateChange((evento, session) => {
        setTimeout(() => {
            processarSessao(session);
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

    if (closeSidebar && sidebar) {
        closeSidebar.addEventListener("click", () => {
            sidebar.classList.remove("open");
        });
    }

    // REMOVER CONVERSAS VAZIAS

    function limparConversasVazias() {
        conversas = conversas.filter(
            conversa => conversa.mensagens.length > 0
        );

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

    // BAIXAR CONVERSA

    function baixarConversa(conversa) {
        const conteudo = [
            `Conversa: ${conversa.titulo}`,
            `Data da exportação: ${new Date().toLocaleString("pt-BR")}`,
            "",
            ...conversa.mensagens.map(mensagem => {
                const autor = mensagem.tipo === "user" ? "Você" : "Pudim";
                return `${autor}:\n${mensagem.texto}\n`;
            })
        ].join("\n");

        const arquivo = new Blob(
            [conteudo],
            { type: "text/plain;charset=utf-8" }
        );

        const url = URL.createObjectURL(arquivo);
        const link = document.createElement("a");

        link.href = url;
        link.download = `${conversa.titulo.replace(/[\\/:*?"<>|]/g, "_")}.txt`;

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);
    }

    // CRIAR BOTÃO DE AÇÃO DO HISTÓRICO

    function criarBotaoHistorico(texto, titulo, acao) {
        const botao = document.createElement("button");

        botao.textContent = texto;
        botao.title = titulo;
        botao.type = "button";
        botao.addEventListener("click", acao);

        return botao;
    }

    // CRIAR ITEM DE CONVERSA

    function criarItemHistorico(conversa) {
        const item = document.createElement("div");
        item.classList.add("history-item");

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

        item.appendChild(renomear);

        item.appendChild(criarBotaoHistorico(
            "⬇️",
            "Baixar conversa",
            () => baixarConversa(conversa)
        ));

        if (conversa.archived) {
            item.appendChild(criarBotaoHistorico(
                "↩️",
                "Desarquivar",
                () => {
                    conversa.archived = false;
                    conversa.pinned = false;

                    salvarConversas();
                    atualizarHistorico();
                }
            ));
        } else {
            item.appendChild(criarBotaoHistorico(
                conversa.pinned ? "📌" : "📍",
                conversa.pinned ? "Desafixar" : "Fixar",
                () => {
                    conversa.pinned = !conversa.pinned;

                    salvarConversas();
                    atualizarHistorico();
                }
            ));

            item.appendChild(criarBotaoHistorico(
                "📦",
                "Arquivar",
                () => {
                    conversa.archived = true;
                    conversa.pinned = false;

                    if (conversaAtual?.id === conversa.id) {
                        mostrarBoasVindas();
                    }

                    salvarConversas();
                    atualizarHistorico();
                }
            ));
        }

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

        item.appendChild(excluir);

        return item;
    }

    // ATUALIZAR HISTÓRICO

    function atualizarHistorico() {
        const fixadas = conversas.filter(
            conversa => conversa.pinned && !conversa.archived
        );

        const ativas = conversas.filter(
            conversa => !conversa.pinned && !conversa.archived
        );

        const arquivadas = conversas.filter(
            conversa => conversa.archived
        );

        // MODO COM SEÇÕES SEPARADAS

        if (historyPinned && historyActive && historyArchived) {
            historyPinned.innerHTML = "";
            historyActive.innerHTML = "";
            historyArchived.innerHTML = "";

            fixadas.forEach(conversa => {
                historyPinned.appendChild(criarItemHistorico(conversa));
            });

            ativas.forEach(conversa => {
                historyActive.appendChild(criarItemHistorico(conversa));
            });

            arquivadas.forEach(conversa => {
                historyArchived.appendChild(criarItemHistorico(conversa));
            });

            if (archivedCount) {
                archivedCount.textContent = arquivadas.length;
            }

        if (archivedSection) {
        archivedSection.hidden = false;
    }

            historyArchived.hidden = !arquivosArquivadosAbertos;

            if (archivedToggle) {
                archivedToggle.setAttribute(
                    "aria-expanded",
                    String(arquivosArquivadosAbertos)
                );
            }

            return;
        }

        // MODO DE COMPATIBILIDADE COM HISTÓRICO ANTIGO

        if (!historico) return;

        historico.innerHTML = "";

        [...fixadas, ...ativas, ...arquivadas].forEach(conversa => {
            historico.appendChild(criarItemHistorico(conversa));
        });
    }

    // ABRIR E FECHAR ARQUIVADAS

    if (archivedToggle) {
        archivedToggle.addEventListener("click", () => {
            arquivosArquivadosAbertos = !arquivosArquivadosAbertos;

            if (historyArchived) {
                historyArchived.hidden = !arquivosArquivadosAbertos;
            }

            archivedToggle.setAttribute(
                "aria-expanded",
                String(arquivosArquivadosAbertos)
            );
        });
    }

    // ABRIR CONVERSA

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

    // CRIAR NOVA CONVERSA

    function novaConversa() {
        if (usuarioAtual && !sincronizacaoPronta) {
            alert("Aguarde seus dados terminarem de carregar.");
            return;
        }

        limparConversasVazias();

        // Mostrar boas-vindas antes de selecionar a conversa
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

    botaoNovaConversa.addEventListener("click", novaConversa);

    // REGISTRAR MENSAGEM

    function registrarMensagem(texto, tipo) {
        if (!conversaAtual) return;

        adicionarMensagem(texto, tipo);

        conversaAtual.mensagens.push({
            texto,
            tipo
        });

        salvarConversas();
    }

    // REGISTRAR RESPOSTA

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

    // PERGUNTAR ANTES DE GUARDAR MEMÓRIA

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

    // ENVIAR MENSAGEM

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
            const resposta = await fetch("/chat", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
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

    // EVENTOS DO CHAT

    button.addEventListener("click", enviarMensagem);

    input.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            enviarMensagem();
        }
    });

    // INICIALIZAÇÃO

    chat.innerHTML = `
        <div class="message">
            Verificando sua conta... :3
        </div>
    `;

    atualizarConta();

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
