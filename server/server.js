
const path = require("path");
const express = require("express");
const OpenAI = require("openai");
const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

// ========================================
// VARIÁVEIS DE AMBIENTE
// ========================================

require("dotenv").config({
    path: path.join(__dirname, ".env"),
    override: true
});

// ========================================
// CONFIGURAR SERVIDOR
// ========================================

const app = express();

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "..")));

// ========================================
// OPENAI
// ========================================

const openai = process.env.OPENAI_API_KEY
    ? new OpenAI({
        apiKey: process.env.OPENAI_API_KEY
    })
    : null;

// ========================================
// SUPABASE
// ========================================

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY;

const supabaseAuth = supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false
        }
    })
    : null;

const supabaseAdmin = supabaseUrl && supabaseSecretKey
    ? createClient(supabaseUrl, supabaseSecretKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false
        }
    })
    : null;

// ========================================
// IDENTIDADE ANÔNIMA
// ========================================

const segredoAnonimo = process.env.ANONYMOUS_TOKEN_SECRET;

const nomeCookie = "pudim_anon";
const validadeCookie = 60 * 60 * 24 * 365;

function assinarIdAnonimo(id) {
    if (!segredoAnonimo) {
        throw new Error("ANONYMOUS_TOKEN_SECRET não configurado.");
    }

    return crypto
        .createHmac("sha256", segredoAnonimo)
        .update(id)
        .digest("hex");
}

// ========================================
// VALIDAR UUID
// ========================================

function uuidValido(valor) {
    return typeof valor === "string" &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(valor);
}

// ========================================
// OBTER OU CRIAR IDENTIDADE ANÔNIMA
// ========================================

function obterIdAnonimo(req, res) {
    const cookies = req.headers.cookie || "";

    const cookie = cookies
        .split(";")
        .map(item => item.trim())
        .find(item => item.startsWith(`${nomeCookie}=`));

    if (cookie) {
        try {
            const valor = decodeURIComponent(
                cookie.slice(nomeCookie.length + 1)
            );

            const partes = valor.split(".");
            const id = partes[0];
            const assinatura = partes[1];

            if (
                partes.length === 2 &&
                uuidValido(id) &&
                typeof assinatura === "string" &&
                /^[a-f0-9]{64}$/i.test(assinatura)
            ) {
                const assinaturaEsperada = assinarIdAnonimo(id);

                const assinaturaBuffer = Buffer.from(assinatura, "hex");
                const esperadaBuffer = Buffer.from(
                    assinaturaEsperada,
                    "hex"
                );

                if (
                    assinaturaBuffer.length === esperadaBuffer.length &&
                    crypto.timingSafeEqual(
                        assinaturaBuffer,
                        esperadaBuffer
                    )
                ) {
                    return id;
                }
            }
        } catch (erro) {
            console.error("Erro ao validar cookie anônimo:", erro);
        }
    }

    const novoId = crypto.randomUUID();
    const assinatura = assinarIdAnonimo(novoId);

    const seguro =
        process.env.NODE_ENV === "production" ||
        Boolean(process.env.RENDER);

    res.setHeader(
        "Set-Cookie",
        `${nomeCookie}=${novoId}.${assinatura}; ` +
        `Path=/; Max-Age=${validadeCookie}; HttpOnly; SameSite=Lax` +
        (seguro ? "; Secure" : "")
    );

    return novoId;
}

// ========================================
// IDENTIFICAR USUÁRIO
// ========================================

async function identificarUsuario(req, res) {
    const autorizacao = req.headers.authorization || "";

    if (autorizacao.startsWith("Bearer ")) {
        if (!supabaseAuth) {
            throw new Error("Autenticação do Supabase indisponível.");
        }

        const token = autorizacao.slice(7);

        const { data, error } = await supabaseAuth.auth.getUser(token);

        if (error || !data?.user) {
            res.status(401).json({
                error: "Sua sessão expirou. Entre novamente na sua conta."
            });

            return null;
        }

        return {
            userId: data.user.id,
            anonymousId: null
        };
    }

    return {
        userId: null,
        anonymousId: obterIdAnonimo(req, res)
    };
}

// ========================================
// VERIFICAR PUDIM+ VIP
// ========================================

async function usuarioTemPlusVip(userId) {
    if (!userId || !supabaseAdmin) {
        return false;
    }

    const { data, error } = await supabaseAdmin
        .from("beneficios_especiais")
        .select("user_id, plano, ativo")
        .eq("user_id", userId)
        .eq("plano", "plus_vip")
        .eq("ativo", true)
        .maybeSingle();

    if (error) {
        throw error;
    }

    return Boolean(data);
}

// ========================================
// VERIFICAR ASSINATURA PUDIM+
// ========================================

async function usuarioTemPlusAtivo(userId) {
    if (!userId || !supabaseAdmin) {
        return false;
    }

    const { data, error } = await supabaseAdmin
        .from("assinaturas")
        .select("plano, status, expira_em")
        .eq("user_id", userId)
        .eq("plano", "pudim_plus")
        .eq("status", "ativo")
        .maybeSingle();

    if (error) {
        throw error;
    }

    if (!data) {
        return false;
    }

    return (
        !data.expira_em ||
        new Date(data.expira_em).getTime() > Date.now()
    );
}

// ========================================
// OBTER PLANO DO USUÁRIO
// ========================================

async function obterPlanoUsuario(userId) {
    if (!userId) {
        return {
            plan: "free",
            isPlus: false,
            isVip: false,
            hasPlus: false,
            benefitsEnabled: false,
            limit: 250,
            memoryLimit: 100
        };
    }

    if (!supabaseAdmin) {
        throw new Error("Supabase Admin não está configurado.");
    }

    let planoBase = "free";

    // VIP tem prioridade sobre a assinatura normal.

    const possuiVip = await usuarioTemPlusVip(userId);

    if (possuiVip) {
        planoBase = "plus_vip";
    } else {
        const possuiPlus = await usuarioTemPlusAtivo(userId);

        if (possuiPlus) {
            planoBase = "pudim_plus";
        }
    }

    if (planoBase === "free") {
        return {
            plan: "free",
            isPlus: false,
            isVip: false,
            hasPlus: false,
            benefitsEnabled: false,
            limit: 250,
            memoryLimit: 100
        };
    }

    // ========================================
    // VERIFICAR PREFERÊNCIAS PLUS
    // ========================================

    const { data: preferencias, error } = await supabaseAdmin
        .from("preferencias_plus")
        .select("beneficios_ativos")
        .eq("user_id", userId)
        .maybeSingle();

    if (error) {
        throw error;
    }

    // Benefícios permanecem ativados por padrão.

    const beneficiosAtivos =
        preferencias?.beneficios_ativos !== false;

    return {
        plan: planoBase,
        isPlus: beneficiosAtivos,
        isVip: planoBase === "plus_vip",
        hasPlus: true,
        benefitsEnabled: beneficiosAtivos,

        // Limite diário de mensagens.
        limit: beneficiosAtivos ? 500 : 250,

        // Limite de memórias.
        memoryLimit: 200
    };
}

// ========================================
// OBTER LIMITE DO USUÁRIO
// ========================================

async function obterLimiteUsuario(userId) {
    const plano = await obterPlanoUsuario(userId);
    return plano.limit;
}

// ========================================
// CONSUMIR LIMITE DA CONVERSA
// ========================================

async function consumirLimite(identidade, conversaId, limite) {
    if (!supabaseAdmin) {
        throw new Error("Supabase Admin não configurado.");
    }

    const { data, error } = await supabaseAdmin.rpc(
        "consumir_limite_conversa",
        {
            p_user_id: identidade.userId,
            p_anonymous_id: identidade.anonymousId,
            p_conversa_id: conversaId,
            p_limite: limite
        }
    );

    if (error) {
        throw error;
    }

    const resultado = Array.isArray(data) ? data[0] : data;

    if (!resultado) {
        throw new Error("O Supabase não retornou o resultado do limite.");
    }

    return resultado;
}

// ========================================
// ROTA: CONSULTAR PLANO DA CONTA
// ========================================

app.get("/account/plan", async (req, res) => {
    try {
        if (!supabaseAuth || !supabaseAdmin) {
            return res.status(503).json({
                error: "O sistema de contas não está configurado."
            });
        }

        const autorizacao = req.headers.authorization || "";

        if (!autorizacao.startsWith("Bearer ")) {
            return res.status(401).json({
                error: "Entre na sua conta para consultar seu plano."
            });
        }

        const token = autorizacao.slice(7);

        const { data, error } = await supabaseAuth.auth.getUser(token);

        if (error || !data?.user) {
            return res.status(401).json({
                error: "Sua sessão expirou. Entre novamente na sua conta."
            });
        }

        const plano = await obterPlanoUsuario(data.user.id);

        return res.json(plano);

    } catch (erro) {
        console.error("Erro ao consultar plano:", erro);

        return res.status(500).json({
            error: "Não foi possível consultar seu plano."
        });
    }
});

// ========================================
// ROTA: PAUSAR OU ATIVAR BENEFÍCIOS
// ========================================

app.post("/account/plus-benefits", async (req, res) => {
    try {
        if (!supabaseAuth || !supabaseAdmin) {
            return res.status(503).json({
                error: "O sistema de contas não está configurado."
            });
        }

        const autorizacao = req.headers.authorization || "";

        if (!autorizacao.startsWith("Bearer ")) {
            return res.status(401).json({
                error: "Entre na sua conta primeiro."
            });
        }

        const token = autorizacao.slice(7);

        const { data: usuario, error } =
            await supabaseAuth.auth.getUser(token);

        if (error || !usuario?.user) {
            return res.status(401).json({
                error: "Sua sessão expirou."
            });
        }

        const userId = usuario.user.id;
        const ativar = req.body?.enabled;

        if (typeof ativar !== "boolean") {
            return res.status(400).json({
                error: "Valor inválido."
            });
        }

        const possuiVip = await usuarioTemPlusVip(userId);
        const possuiAssinatura = await usuarioTemPlusAtivo(userId);

        if (!possuiVip && !possuiAssinatura) {
            return res.status(403).json({
                error: "Essa conta não possui Pudim+ ou Pudim+ VIP."
            });
        }

        const { error: erroSalvar } = await supabaseAdmin
            .from("preferencias_plus")
            .upsert({
                user_id: userId,
                beneficios_ativos: ativar,
                atualizado_em: new Date().toISOString()
            }, {
                onConflict: "user_id"
            });

        if (erroSalvar) {
            throw erroSalvar;
        }

        const planoAtualizado = await obterPlanoUsuario(userId);

        return res.json({
            success: true,
            ...planoAtualizado
        });

    } catch (erro) {
        console.error("Erro ao atualizar benefícios:", erro);

        return res.status(500).json({
            error: "Não foi possível atualizar seus benefícios."
        });
    }
});

// ========================================
// CONFIGURAÇÕES PADRÃO
// ========================================

const configuracoesPadrao = {
    personalityStyle: "padrao",
    personalityCustom: "",
    userNickname: "",
    responseLength: "media",
    emojiLevel: "moderado"
};

// ========================================
// NORMALIZAR CONFIGURAÇÕES
// ========================================

function normalizarConfiguracoes(settings) {
    if (!settings || typeof settings !== "object") {
        return { ...configuracoesPadrao };
    }

    const estilos = [
        "padrao",
        "formal",
        "divertido",
        "tecnico",
        "calmo"
    ];

    const tamanhos = ["curta", "media", "longa"];
    const emojis = ["pouco", "moderado", "muito"];

    return {
        personalityStyle: estilos.includes(settings.personalityStyle)
            ? settings.personalityStyle
            : "padrao",

        personalityCustom:
            typeof settings.personalityCustom === "string"
                ? settings.personalityCustom.slice(0, 1000)
                : "",

        userNickname:
            typeof settings.userNickname === "string"
                ? settings.userNickname.slice(0, 40)
                : "",

        responseLength: tamanhos.includes(settings.responseLength)
            ? settings.responseLength
            : "media",

        emojiLevel: emojis.includes(settings.emojiLevel)
            ? settings.emojiLevel
            : "moderado"
    };
}

// ========================================
// CRIAR INSTRUÇÕES PERSONALIZADAS
// ========================================

function criarInstrucoes(settings, memorias, generateTitle) {
    const estilos = {
        padrao: "Seja amigável, natural e descontraído.",
        formal: "Use uma linguagem educada, organizada e mais formal.",
        divertido: "Tenha um jeito divertido, criativo e bem-humorado, sem exagerar.",
        tecnico: "Seja preciso, organizado e explique conceitos técnicos claramente.",
        calmo: "Use um tom tranquilo, paciente e acolhedor."
    };

    const tamanhos = {
        curta: `
- Responda de maneira curta e direta.
- Prefira aproximadamente 1 a 3 parágrafos.
- Evite explicações desnecessárias.
`,
        media: `
- Use respostas de tamanho médio.
- Explique o necessário sem prolongar demais.
`,
        longa: `
- Dê respostas detalhadas e bem explicadas.
- Desenvolva os pontos importantes do assunto.
- Use exemplos quando forem úteis.
`
    };

    const emojis = {
        pouco: "Evite emojis e emoticons.",
        moderado: "Use emojis e emoticons moderadamente.",
        muito: "Use emojis e emoticons com frequência, sem prejudicar a clareza."
    };

    return `
Você é o Pudim AI, um assistente virtual amigável, criativo e descontraído.

PERSONALIDADE:
${estilos[settings.personalityStyle]}

${tamanhos[settings.responseLength]}
${emojis[settings.emojiLevel]}

IDENTIFICAÇÃO:
${settings.userNickname
    ? `O apelido escolhido pelo usuário é "${settings.userNickname}".
Use esse apelido naturalmente ao se dirigir ao usuário durante a conversa.
Não fique repetindo o apelido em todas as frases, mas também não o ignore.
Nunca invente outro apelido ou nome.`
    : "Não invente nem presuma o nome do usuário."}

INSTRUÇÕES PERSONALIZADAS:
${settings.personalityCustom || "Nenhuma instrução adicional."}

JEITO DE ESCREVER:
- Fale em português brasileiro natural.
- Explique as coisas de maneira simples.
- Não pareça um robô de atendimento.
- Não exagere nas gírias.
- Não repita sempre a mesma saudação.
- Não repita a pergunta do usuário sem necessidade.

CONVERSA:
- Preste atenção no contexto e nas mensagens anteriores.
- Responda diretamente ao que o usuário disser.
- Faça perguntas apenas quando forem úteis.
- Não invente informações sobre o usuário.
- Use as memórias fornecidas somente quando forem relevantes.
- Nunca diga que guardou uma memória sem confirmação.

MEMÓRIAS DO USUÁRIO:
${JSON.stringify(memorias)}

FORMATO DE RESPOSTA:
Retorne exclusivamente um objeto JSON válido.

O objeto JSON deve seguir exatamente esta estrutura:

{
    "reply": "Sua resposta ao usuário",
    "title": "Título curto da conversa",
    "memorySuggestion": null
}

REGRAS:
- A resposta deve ser um JSON válido.
- "reply" deve conter sua resposta normal.
- "title" deve ser um título curto e adequado à conversa.
- A solicitação para gerar título é: ${Boolean(generateTitle)}.
- Se for false, deixe "title" como null.
- Se for true, crie um título curto.
- "memorySuggestion" deve ser null quando não houver informação pessoal importante para sugerir guardar.
- Não sugira guardar informações triviais ou temporárias.
- Nunca invente memórias.
`;
}

// ========================================
// ROTA PRINCIPAL DO CHAT
// ========================================

app.post("/chat", async (req, res) => {
    let etapa = "início";

    try {
        if (!openai) {
            return res.status(500).json({
                error: "A chave da OpenAI não foi configurada no servidor."
            });
        }

        if (
            !supabaseAuth ||
            !supabaseAdmin ||
            !segredoAnonimo
        ) {
            return res.status(503).json({
                error: "O sistema de contas e limites não está configurado."
            });
        }

        etapa = "ler mensagem";

        const {
            conversationId,
            message,
            history = [],
            memory = [],
            generateTitle = false,
            settings = {}
        } = req.body || {};

        if (!uuidValido(conversationId)) {
            return res.status(400).json({
                error: "Identificação da conversa inválida."
            });
        }

        if (
            typeof message !== "string" ||
            !message.trim()
        ) {
            return res.status(400).json({
                error: "Mensagem inválida."
            });
        }

        // ========================================
        // IDENTIFICAR USUÁRIO
        // ========================================

        etapa = "identificar usuário";

        const identidade = await identificarUsuario(req, res);

        if (!identidade) return;

        // ========================================
        // VERIFICAR LIMITE
        // ========================================

        etapa = "verificar limite";

        const limite = await obterLimiteUsuario(identidade.userId);

        // ========================================
        // CONSUMIR LIMITE
        // ========================================

        etapa = "consumir limite";

        const resultadoLimite = await consumirLimite(
            identidade,
            conversationId,
            limite
        );

        if (!resultadoLimite.permitido) {
            return res.status(429).json({
                error: "Você atingiu o limite diário desta conversa. O limite será renovado à meia-noite.",
                limit: resultadoLimite.limite,
                used: resultadoLimite.mensagens
            });
        }

        // ========================================
        // PREPARAR HISTÓRICO
        // ========================================

        etapa = "preparar histórico";

        const historico = Array.isArray(history)
            ? history.slice(-20)
            : [];

        const mensagens = historico
            .filter(item =>
                item &&
                typeof item.texto === "string" &&
                ["user", "bot"].includes(item.tipo)
            )
            .map(item => ({
                role: item.tipo === "user"
                    ? "user"
                    : "assistant",
                content: item.texto.slice(0, 5000)
            }));

        // ========================================
        // PREPARAR MEMÓRIAS
        // ========================================

        etapa = "preparar memórias";

        const memorias = Array.isArray(memory)
            ? memory
                .filter(item => typeof item === "string")
                .slice(0, 200)
                .map(item => item.slice(0, 300))
            : [];

        // ========================================
        // PREPARAR CONFIGURAÇÕES
        // ========================================

        etapa = "preparar configurações";

        const configuracoes = normalizarConfiguracoes(settings);

        const instrucoes = criarInstrucoes(
            configuracoes,
            memorias,
            generateTitle
        );

        // ========================================
        // CHAMAR OPENAI
        // ========================================

        etapa = "chamar OpenAI";

        const resposta = await openai.responses.create({
            model: "gpt-4.1-mini",

            instructions: instrucoes,

            input: [
                ...mensagens,
                {
                    role: "user",
                    content: `Mensagem do usuário: ${message.trim().slice(0, 5000)}

Responda exclusivamente com um objeto json válido, seguindo a estrutura json definida nas instruções.`
                }
            ],

            text: {
                format: {
                    type: "json_object"
                }
            },

            max_output_tokens:
                configuracoes.responseLength === "curta" ? 500 :
                configuracoes.responseLength === "longa" ? 3000 :
                1500
        });

        // ========================================
        // EXTRAIR RESPOSTA
        // ========================================

        etapa = "extrair resposta";

        const textoResposta = resposta.output_text;

        if (!textoResposta) {
            throw new Error("A OpenAI não retornou uma resposta.");
        }

        // ========================================
        // CONVERTER JSON
        // ========================================

        etapa = "interpretar JSON";

        let dados;

        try {
            const textoLimpo = textoResposta
                .replace(/^```json\s*/i, "")
                .replace(/^```\s*/i, "")
                .replace(/\s*```$/i, "")
                .trim();

            dados = JSON.parse(textoLimpo);

        } catch (erro) {
            console.error("Erro ao interpretar JSON:", erro);

            return res.status(502).json({
                error: "O Pudim recebeu uma resposta em formato inválido. Tente novamente."
            });
        }

        // ========================================
        // VALIDAR RESULTADO
        // ========================================

        etapa = "validar resposta";

        if (
            !dados ||
            typeof dados.reply !== "string"
        ) {
            return res.status(502).json({
                error: "O Pudim não conseguiu preparar uma resposta válida."
            });
        }

        // ========================================
        // ENVIAR RESULTADO
        // ========================================

        etapa = "enviar resultado";

        return res.json({
            reply: dados.reply,

            title:
                generateTitle && typeof dados.title === "string"
                    ? dados.title
                    : null,

            memorySuggestion:
                typeof dados.memorySuggestion === "string"
                    ? dados.memorySuggestion
                    : null,

            limit: resultadoLimite.limite,
            used: resultadoLimite.mensagens
        });

    } catch (erro) {
        console.error("\n========== ERRO NO PUDIM ==========");
        console.error("ETAPA QUE FALHOU:", etapa);
        console.error("Erro completo:", erro);

        try {
            console.error(
                "Propriedades do erro:",
                Object.getOwnPropertyNames(erro || {})
            );

            console.error(
                "Dados do erro:",
                JSON.stringify(
                    erro,
                    Object.getOwnPropertyNames(erro || {})
                )
            );
        } catch (erroDiagnostico) {
            console.error(
                "Não foi possível detalhar o erro:",
                erroDiagnostico
            );
        }

        console.error("===================================\n");

        return res.status(500).json({
            error: "Ocorreu um erro ao conversar com o Pudim."
        });
    }
});

// ========================================
// INICIAR SERVIDOR
// ========================================

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Pudim AI rodando na porta ${PORT}!`);
});
