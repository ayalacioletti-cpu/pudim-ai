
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
            generateTitle = false
        } = req.body;

        // VALIDAR MENSAGEM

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

        // INSTRUÇÕES DO PUDIM

        const instrucoes = `
Você é o Pudim AI, um assistente virtual amigável,
criativo e prestativo.

Sua personalidade:
- Fale em português brasileiro.
- Seja natural e descontraído.
- Use emojis moderadamente.
- Ajude com dúvidas, ideias, histórias e conversas.
- Não invente informações sobre o usuário.
- Use as memórias fornecidas apenas quando forem relevantes.

MEMÓRIAS DO USUÁRIO:
${JSON.stringify(memorias)}

IMPORTANTE:
Responda à mensagem do usuário e retorne
EXCLUSIVAMENTE um objeto JSON válido neste formato:

{
    "reply": "Sua resposta ao usuário",
    "title": "Título curto da conversa",
    "memorySuggestion": null
}

REGRAS:
- "reply" deve conter sua resposta normal.
- "title" deve ser um título curto e adequado à conversa.
- Se generateTitle for false, deixe "title" como null.
- "memorySuggestion" deve ser null quando não houver
  uma informação pessoal importante que valha sugerir guardar.
- Quando houver uma informação pessoal potencialmente
  útil no futuro, coloque uma sugestão curta em
  "memorySuggestion".
- Nunca diga que guardou uma memória. O usuário precisa
  confirmar antes.
- Não sugira guardar informações triviais ou temporárias.
- Não invente memórias.
`;

        // CHAMAR A OPENAI

        const resposta = await openai.responses.create({
            model: "gpt-4.1-mini",
            instructions: instrucoes,
            input: [
                ...mensagens,
                {
                    role: "user",
                    content: message.trim().slice(0, 5000)
                },
                {
                    role: "user",
                    content:
                        "generateTitle: " +
                        String(generateTitle)
                }
            ],
            max_output_tokens: 1200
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

            dados = {
                reply: textoResposta,
                title: null,
                memorySuggestion: null
            };
        }

        // ENVIAR RESULTADO AO SITE

        return res.json({
            reply: dados.reply || "Não consegui responder.",
            title: generateTitle
                ? dados.title || null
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
