import express from "express";
import "dotenv/config";

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 3000;
const VERIFY_TOKEN = process.env.VERIFY_TOKEN;
const WHATSAPP_TOKEN = process.env.WHATSAPP_TOKEN;
const PHONE_NUMBER_ID = process.env.PHONE_NUMBER_ID;
const GRAPH_API_VERSION = process.env.GRAPH_API_VERSION || "vXX.X";

const sessions = new Map();

const config = {
  name: "Black Vendas",
  hours: "09:00 às 17:00",
  pix: "77988737079",
  admin: "5577988737079"
};

function menu() {
  return `👋 *Bem-vindo à Black Vendas!*

Em que posso lhe ajudar?

1️⃣ 🛍️ Ver produtos
2️⃣ 💰 Ver preços
3️⃣ 🛒 Fazer pedido
4️⃣ 💳 Pagamento via Pix
5️⃣ 🕐 Horário de atendimento
6️⃣ 👤 Falar com atendente

Digite o número da opção desejada.`;
}

function products() {
  return `🛍️ *Produtos disponíveis*

1️⃣ Conta Demo — R$ 5,00
2️⃣ Produto Teste — R$ 10,00
3️⃣ Produto Premium Teste — R$ 20,00

Digite o número do produto para continuar.
Digite *0* para voltar ao menu.`;
}

function prices() {
  return `💰 *Tabela de preços*

• Conta Demo: R$ 5,00
• Produto Teste: R$ 10,00
• Produto Premium Teste: R$ 20,00

Digite *0* para voltar ao menu.`;
}

function buying() {
  return `🛒 *Fazer pedido*

Escolha um produto:

1️⃣ Conta Demo — R$ 5,00
2️⃣ Produto Teste — R$ 10,00
3️⃣ Produto Premium Teste — R$ 20,00

Envie o número do produto e aguarde a confirmação.

Digite *0* para voltar ao menu.`;
}

function payment() {
  return `💳 *Pagamento via Pix*

Chave Pix:
*77988737079*

⚠️ Confira o nome do destinatário antes de realizar o pagamento.

Depois do pagamento, envie o comprovante para continuar.

Digite *0* para voltar ao menu.`;
}

function hours() {
  return `🕐 *Horário de atendimento*

Atendimento: *09:00 às 17:00*.

Fora desse horário, deixe sua mensagem e responderemos assim que possível.

Digite *0* para voltar ao menu.`;
}

function attendant() {
  return `👤 *Atendimento humano*

Certo! Sua conversa será encaminhada para um atendente da Black Vendas.

Enquanto isso, escreva o que você precisa.`;
}

function productChoice(text) {
  const options = {
    "1": "Conta Demo — R$ 5,00",
    "2": "Produto Teste — R$ 10,00",
    "3": "Produto Premium Teste — R$ 20,00"
  };

  if (!options[text]) return null;

  return `✅ Você selecionou: *${options[text]}*

Para continuar, confirme que deseja fazer o pedido respondendo *SIM*.

Digite *0* para voltar ao menu.`;
}

function replyFor(from, text) {
  const t = text.trim().toLowerCase();

  if (["oi", "olá", "ola", "menu", "início", "inicio", "bom dia", "boa tarde", "boa noite"].includes(t)) {
    sessions.set(from, "menu");
    return menu();
  }

  if (t === "0") {
    sessions.set(from, "menu");
    return menu();
  }

  if (t === "1") {
    sessions.set(from, "products");
    return products();
  }

  if (t === "2") {
    sessions.set(from, "prices");
    return prices();
  }

  if (t === "3") {
    sessions.set(from, "buying");
    return buying();
  }

  if (t === "4") {
    sessions.set(from, "payment");
    return payment();
  }

  if (t === "5") {
    sessions.set(from, "hours");
    return hours();
  }

  if (t === "6" || t.includes("atendente") || t.includes("humano")) {
    sessions.set(from, "human");
    return attendant();
  }

  if (["sim", "quero", "confirmo"].includes(t)) {
    return `📋 *Pedido de teste recebido!*

Seu pedido foi registrado para conferência.
Um atendente da *Black Vendas* entrará em contato para confirmar os detalhes.

⚠️ Não faça nenhum pagamento antes da confirmação do pedido.`;
  }

  if (t.includes("preço") || t.includes("preco") || t.includes("valor")) return prices();
  if (t.includes("pix") || t.includes("pagar") || t.includes("pagamento")) return payment();
  if (t.includes("produto") || t.includes("catálogo") || t.includes("catalogo")) return products();

  const choice = productChoice(t);
  if (choice) return choice;

  return `Não entendi sua mensagem 😅

${menu()}`;
}

async function sendText(to, body) {
  if (!WHATSAPP_TOKEN || !PHONE_NUMBER_ID || GRAPH_API_VERSION === "vXX.X") {
    console.log("MODO TESTE — mensagem para", to, ":\n", body);
    return;
  }

  const url = `https://graph.facebook.com/${GRAPH_API_VERSION}/${PHONE_NUMBER_ID}/messages`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${WHATSAPP_TOKEN}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to,
      type: "text",
      text: { preview_url: false, body }
    })
  });

  if (!response.ok) {
    console.error("Erro ao enviar WhatsApp:", await response.text());
  }
}

async function notifyAdmin(from, text) {
  if (!config.admin) return;

  await sendText(
    config.admin,
    `📥 *Novo atendimento — Black Vendas*\n\nCliente: ${from}\nMensagem: ${text}`
  );
}

app.get("/webhook", (req, res) => {
  const mode = req.query["hub.mode"];
  const token = req.query["hub.verify_token"];
  const challenge = req.query["hub.challenge"];

  if (mode === "subscribe" && token === VERIFY_TOKEN) {
    return res.status(200).send(challenge);
  }

  return res.sendStatus(403);
});

app.post("/webhook", async (req, res) => {
  res.sendStatus(200);

  try {
    const value = req.body?.entry?.[0]?.changes?.[0]?.value;
    const message = value?.messages?.[0];

    if (!message || message.type !== "text") return;

    const from = message.from;
    const text = message.text?.body || "";

    const answer = replyFor(from, text);
    await sendText(from, answer);

    if (sessions.get(from) === "human") {
      await notifyAdmin(from, text);
    }
  } catch (error) {
    console.error("Erro no webhook:", error);
  }
});

app.get("/", (_req, res) => {
  res.send("🤖 Black Vendas — Bot de WhatsApp online.");
});

app.listen(PORT, () => {
  console.log(`Black Vendas Bot rodando na porta ${PORT}`);
});
