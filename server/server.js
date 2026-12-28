
const path = require("path");
const express = require("express");
const OpenAI = require("openai");

// CARREGAR VARIÁVEIS DE AMBIENTE

require("dotenv").config({
    path: path.join(__dirname, ".env"),
    override: true
});

// CONFIGURAR SERVIDOR

const app = express();

app.use(express.json({ limit: "1mb" }));
app.use(express.static(path.join(__dirname, "..")));

// CONECTAR À OPENAI

const openai = process.env.OPENAI_API_KEY
    ? new OpenAI({
        apiKey: process.env.OPENAI_API_KEY
    })
    : null;

// CONFIGURAÇÕES PADRÃO

const configuracoesPadrao = {
    personalityStyle: "padrao",
    personalityCustom: "",
    userNickname: "",
    responseLength: "media",
    emojiLevel: "moderado"
};

// NORMALIZAR CONFIGURAÇÕES

function normalizarConfiguracoes(settings) {
    if (!settings || typeof settings !== "object") {
        return configuracoesPadrao;
    }

    const estilos = ["padrao", "formal", "divertido", "tecnico", "calmo"];
    const tamanhos = ["curta", "media", "longa"];
    const emojis = ["pouco", "moderado", "muito"];

    return {
        personalityStyle: estilos.includes(settings.personalityStyle)
            ? settings.personalityStyle
            : "padrao",

        personalityCustom: typeof settings.personalityCustom === "string"
            ? settings.personalityCustom.slice(0, 1000)
            : "",

        userNickname: typeof settings.userNickname === "string"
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

// CRIAR INSTRUÇÕES PERSONALIZADAS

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
Retorne exclusivamente um objeto JSON válido:

{
    "reply": "Sua resposta ao usuário",
    "title": "Título curto da conversa",
    "memorySuggestion": null
}

REGRAS:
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

// ROTA PRINCIPAL DO CHAT

app.post("/chat", async (req, res) => {
    try {
        if (!openai) {
            return res.status(500).json({
                error: "A chave da OpenAI não foi configurada no servidor."
            });
        }

        const {
            message,
            history = [],
            memory = [],
            generateTitle = false,
            settings = {}
        } = req.body || {};

        if (
            typeof message !== "string" ||
            !message.trim()
        ) {
            return res.status(400).json({
                error: "Mensagem inválida."
            });
        }

        // PREPARAR HISTÓRICO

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

        // PREPARAR MEMÓRIAS

        const memorias = Array.isArray(memory)
            ? memory
                .filter(item => typeof item === "string")
                .slice(0, 50)
                .map(item => item.slice(0, 300))
            : [];

        // PREPARAR CONFIGURAÇÕES

        const configuracoes = normalizarConfiguracoes(settings);

        const instrucoes = criarInstrucoes(
            configuracoes,
            memorias,
            generateTitle
        );

        // CHAMAR A OPENAI

        const resposta = await openai.responses.create({
            model: "gpt-4.1-mini",
            instructions: instrucoes,
            input: [
                ...mensagens,
                {
                    role: "user",
                    content: `Mensagem do usuário: ${message.trim().slice(0, 5000)}

Retorne sua resposta exclusivamente no formato json válido solicitado nas instruções.`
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

        // EXTRAIR RESPOSTA

        const textoResposta = resposta.output_text;

        if (!textoResposta) {
            throw new Error("A OpenAI não retornou uma resposta.");
        }

        // CONVERTER JSON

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

        // VALIDAR RESULTADO

        if (
            !dados ||
            typeof dados.reply !== "string"
        ) {
            return res.status(502).json({
                error: "O Pudim não conseguiu preparar uma resposta válida."
            });
        }

        // ENVIAR RESULTADO AO SITE

        return res.json({
            reply: dados.reply,
            title: generateTitle && typeof dados.title === "string"
                ? dados.title
                : null,
            memorySuggestion:
                typeof dados.memorySuggestion === "string"
                    ? dados.memorySuggestion
                    : null
        });

    } catch (erro) {
        console.error("Erro no chat:", erro);

        return res.status(500).json({
            error: "Ocorreu um erro ao conversar com o Pudim."
        });
    }
});

// INICIAR SERVIDOR

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Pudim AI rodando na porta ${PORT}!`);
});
