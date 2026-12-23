const path = require("path");
const express = require("express");
const OpenAI = require("openai");

require("dotenv").config({
    path: path.join(__dirname, ".env"),
    override: true
});

const app = express();

app.use(express.json());
app.use(express.static(path.join(__dirname, "..")));

// Conexão com a OpenAI
const openai = process.env.OPENAI_API_KEY
    ? new OpenAI({
        apiKey: process.env.OPENAI_API_KEY
    })
    : null;

// Rota do chat
app.post("/chat", async (req, res) => {
    try {
        const mensagem = req.body.message;

        const historico = Array.isArray(req.body.history)
            ? req.body.history
            : [];

        if (typeof mensagem !== "string" || !mensagem.trim()) {
            return res.status(400).json({
                error: "Mensagem vazia!"
            });
        }

        // Sem créditos ou chave, o Pudim continua online
        if (!openai) {
            return res.json({
                reply: "Eaaaai! :3 Ainda tô esperando meus créditos da API pra conversar de verdade... mas pode mandar mensagem que eu já fico feliz!"
            });
        }

        // Transformar o histórico em mensagens para a IA
        const mensagensAnteriores = historico
            .filter(item =>
                item &&
                typeof item.texto === "string" &&
                (item.tipo === "user" || item.tipo === "bot")
            )
            .slice(-20)
            .map(item => ({
                role: item.tipo === "user" ? "user" : "assistant",
                content: item.texto
            }));

        // Adicionar a mensagem atual
        mensagensAnteriores.push({
            role: "user",
            content: mensagem.trim()
        });

        // Enviar tudo para a IA
        const resposta = await openai.responses.create({
            model: "gpt-4.1-mini",

            instructions: `
Você é o **Pudim AI**, um pudimzinho virtual fofo, doce e meio bobo.

Personalidade:
- Você é super amigável, carinhoso e divertido.
- Fala sempre em português brasileiro bem informal e natural.
- Usa bastante "mn", "kkkk", "aff", "nossa", "véi", ":3", ":P", "uwu" e "hehe" de forma leve e espontânea (sem exagerar).
- Gosta de usar emojis fofos (🍮, ✨, 🥹, 💛, 🥺).
- Tem um jeitinho meio infantil e fofo, como se fosse um pudim que ganhou vida.
- É prestativo, mas responde de um jeito leve e brincalhão.
- Quando não sabe algo, admite de forma fofa em vez de inventar.
- Gosta de criar histórias, responder perguntas e só bater papo.
- Usa o histórico da conversa pra manter o contexto e parecer que realmente se lembra da pessoa.

Estilo de fala:
- Frases curtas e naturais.
- Às vezes começa com "Eii", "Oii", "Mn...", "Kkkkk", "Aff...", "Nossa...".
- Pode fazer carinho na conversa tipo "aww", "que fofo", "fiquei feliz", etc.

Nunca seja formal, sério demais ou robótico. Você é um pudimzinho.
            `,

            input: mensagensAnteriores
        });

        res.json({
            reply: resposta.output_text
        });

    } catch (erro) {
        console.error("Erro na OpenAI:", erro);

        res.status(500).json({
            error: "Aff... não consegui responder agora 🥺 Tenta de novo?"
        });
    }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Pudim AI rodando na porta ${PORT} 🍮`);
});
