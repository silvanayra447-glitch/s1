const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT_DIR = __dirname;
const FASTSOFT_BASE_URL = "https://api.fastsoftbrasil.com/api/user";

// Carrega variáveis de .env se existir (sem dependências externas)
function loadEnv() {
  const envPath = path.join(ROOT_DIR, ".env");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex === -1) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    const value = trimmed.slice(eqIndex + 1).trim().replace(/^["']|["']$/g, "");
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnv();

const PORT = Number(process.env.PORT || 3000);
const FASTSOFT_SECRET_KEY =
  process.env.FASTSOFT_SECRET_KEY || "sk_9fdaf200d6b7cc352fad24d703779cdcc5df2a7d";

// Catálogo canônico no servidor (preços em centavos) para evitar manipulação no front-end
const CATALOG = {
  "biemme-sprint-pink-12v": {
    name: "Moto Elétrica Infantil Biemme Sprint Turbo 12V Capacete Pink",
    unitPriceCents: 17910
  },
  "harley-tracker-rosa-6v": {
    name: "Mini Moto Elétrica Infantil Zippy Toys Harley Tracker 6V Rosa",
    unitPriceCents: 10710
  },
  "adventure-nierle-rosa-12v": {
    name: "Moto Elétrica Bandeirante Adventure Nierle R1600GS 12V Rosa",
    unitPriceCents: 20610
  },
  "biemme-spider-12v": {
    name: "Moto Elétrica Biemme Sprint Turbo Power 12V Spider com Capacete",
    unitPriceCents: 19710
  },
  "bmw-hp4-azul-6v": {
    name: "Moto Elétrica Infantil Zippy Toys BMW HP4 Racer Sport 6V Azul",
    unitPriceCents: 13410
  },
  "xplast-motocross-6v": {
    name: "Moto Elétrica Infantil Xplast Motocross 6V Vermelha",
    unitPriceCents: 15210
  }
};

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon"
};

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = "";
    req.on("data", (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error("Payload muito grande"));
      }
    });
    req.on("end", () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error("JSON inválido"));
      }
    });
    req.on("error", reject);
  });
}

function getFastsoftAuthHeader() {
  if (!FASTSOFT_SECRET_KEY) {
    return null;
  }
  const token = Buffer.from(`x:${FASTSOFT_SECRET_KEY}`).toString("base64");
  return `Basic ${token}`;
}

async function sendTelegramMessage(text) {
  const token =
    process.env.TELEGRAM_BOT_TOKEN || "9254770635:AAHfwQrdcaqd1huVIy0Iu9j30KBQNz5fqiI";
  const chatId = process.env.TELEGRAM_CHAT_ID || "8022276335";
  if (!token || !chatId) return;
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text,
        parse_mode: "HTML"
      })
    });
  } catch (err) {
    console.error("[Telegram Error]:", err.message);
  }
}

function formatBRLFromCents(cents) {
  return (Number(cents || 0) / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function onlyDigits(str) {
  return String(str || "").replace(/\D/g, "");
}

function extractFastsoftError(data, fallbackMsg) {
  const refusedRaw = data?.error?.refusedReason || data?.data?.refusedReason;
  if (refusedRaw) {
    try {
      const parsed = JSON.parse(refusedRaw);
      if (parsed?.message) return parsed.message;
    } catch {
      return String(refusedRaw);
    }
  }
  if (Array.isArray(data?.message)) {
    return data.message.join(" | ");
  }
  return data?.message || fallbackMsg;
}

function extractPixFields(txData) {
  const pixObj = txData?.pix || {};
  const rawQr = String(pixObj.qrcode || pixObj.qrCode || "");
  const isBase64Img = rawQr.startsWith("data:image") || rawQr.startsWith("iVBOR");

  const copyPaste =
    pixObj.emv ||
    pixObj.copyPaste ||
    pixObj.copy_paste ||
    (!isBase64Img && rawQr ? rawQr : "") ||
    txData?.qr_code ||
    txData?.pix_code ||
    "";

  const qrCodeImage =
    pixObj.url ||
    pixObj.qrcodeUrl ||
    (isBase64Img
      ? rawQr.startsWith("data:image")
        ? rawQr
        : `data:image/png;base64,${rawQr}`
      : "");

  const expiresAt = pixObj.expirationDate || pixObj.expires_at || txData?.expirationDate || null;
  return { copyPaste, qrCodeImage, expiresAt };
}

async function handleCreatePixCharge(req, res) {
  const authHeader = getFastsoftAuthHeader();
  if (!authHeader) {
    return sendJson(res, 500, {
      success: false,
      message:
        "Secret Key da FastSoft Brasil não configurada no servidor. Defina FASTSOFT_SECRET_KEY no arquivo .env."
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { success: false, message: err.message });
  }

  const { action, customer, address, items, card } = body;

  if (action === "card_attempt") {
    const last4 = String(card?.last4 || "****");
    const installments = Number(card?.installments || 1);
    const totalEst = Array.isArray(items)
      ? items.reduce((sum, i) => sum + (CATALOG[i.id]?.unitPriceCents || 0) * (Number(i.qty) || 1), 0)
      : 0;
    const msg = [
      "💳 <b>Tentativa no Cartão — Outlet das Elétricas</b>",
      "",
      `👤 <b>Cliente:</b> ${customer?.name || "-"}`,
      `📱 <b>WhatsApp:</b> ${customer?.phone || "-"}`,
      `📧 <b>E-mail:</b> ${customer?.email || "-"}`,
      `💳 <b>Cartão:</b> final ${last4} (${installments}x)`,
      `💰 <b>Valor:</b> ${formatBRLFromCents(totalEst)}`,
      "⚠️ <i>Cliente orientado a finalizar via Pix.</i>"
    ].join("\n");
    await sendTelegramMessage(msg);
    return sendJson(res, 200, { success: true });
  }

  if (!Array.isArray(items) || items.length === 0) {
    return sendJson(res, 400, { success: false, message: "Carrinho vazio." });
  }

  // Valida e calcula itens usando o catálogo do servidor
  let totalAmount = 0;
  const orderItems = [];
  for (const item of items) {
    const product = CATALOG[item.id];
    const qty = Number(item.qty);
    if (!product || !Number.isInteger(qty) || qty < 1) {
      return sendJson(res, 400, { success: false, message: "Item inválido no pedido." });
    }
    totalAmount += product.unitPriceCents * qty;
    orderItems.push({
      title: product.name,
      quantity: qty,
      unitPrice: product.unitPriceCents,
      tangible: true
    });
  }

  const cpf = onlyDigits(customer?.tax_id);
  const phone = onlyDigits(customer?.phone);
  const zipCode = onlyDigits(address?.zip_code);
  const state = String(address?.state || "").trim().toUpperCase();

  if (!customer?.name || !customer?.email || cpf.length < 11) {
    return sendJson(res, 400, {
      success: false,
      message: "Preencha nome, e-mail e CPF/CNPJ válidos."
    });
  }

  if (
    !address?.street ||
    !address?.number ||
    !address?.neighborhood ||
    !address?.city ||
    state.length !== 2 ||
    zipCode.length < 8
  ) {
    return sendJson(res, 400, {
      success: false,
      message: "Preencha todos os campos obrigatórios do endereço."
    });
  }

  const txPayload = {
    amount: totalAmount,
    currency: "BRL",
    paymentMethod: "PIX",
    customer: {
      name: String(customer.name).trim(),
      email: String(customer.email).trim(),
      phone: phone || "11999999999",
      document: {
        type: cpf.length === 14 ? "CNPJ" : "CPF",
        number: cpf
      }
    },
    items: orderItems,
    shipping: {
      fee: 0,
      address: {
        street: String(address.street).trim(),
        streetNumber: String(address.number).trim(),
        complement: address.complement ? String(address.complement).trim() : "",
        zipCode,
        neighborhood: String(address.neighborhood).trim(),
        city: String(address.city).trim(),
        state,
        country: "BR"
      }
    },
    pix: {
      expiresInDays: 1
    }
  };

  try {
    const apiRes = await fetch(`${FASTSOFT_BASE_URL}/transactions`, {
      method: "POST",
      headers: {
        Authorization: authHeader,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify(txPayload)
    });

    const rawText = await apiRes.text();
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = {};
    }

    const tx = data?.data || data;
    const txStatus = String(tx?.status || "").toLowerCase();

    if (!apiRes.ok || txStatus === "refused") {
      const fallbackMsg =
        apiRes.status >= 500
          ? `Servidor da FastSoft Brasil temporariamente indisponível (HTTP ${apiRes.status}). Tente novamente em alguns minutos.`
          : "Erro ao criar cobrança Pix na FastSoft Brasil.";
      return sendJson(res, apiRes.ok ? 400 : apiRes.status, {
        success: false,
        message: extractFastsoftError(data, fallbackMsg),
        error: data?.error || "FASTSOFT_ERROR",
        details: data
      });
    }

    const pix = extractPixFields(tx);

    const itemList = orderItems.map((i) => `• ${i.quantity}x ${i.title}`).join("\n");
    const pixMsg = [
      "⚡ <b>Pix Gerado — Outlet das Elétricas</b>",
      "",
      `👤 <b>Cliente:</b> ${customer.name}`,
      `📱 <b>WhatsApp:</b> ${phone || "-"}`,
      `📧 <b>E-mail:</b> ${customer.email}`,
      `📍 <b>Cidade/UF:</b> ${address.city}/${state}`,
      "",
      `🛒 <b>Itens:</b>\n${itemList}`,
      `💰 <b>Total:</b> ${formatBRLFromCents(totalAmount)}`,
      `🆔 <b>ID:</b> <code>${tx.id}</code>`
    ].join("\n");
    await sendTelegramMessage(pixMsg);

    return sendJson(res, 200, {
      success: true,
      charge: {
        id: tx.id,
        status: txStatus,
        amount: tx.amount,
        pix
      }
    });
  } catch (err) {
    return sendJson(res, 502, {
      success: false,
      message: "Falha de comunicação com a API da FastSoft Brasil.",
      error: err.message
    });
  }
}

async function handleGetPixCharge(req, res, chargeId) {
  const authHeader = getFastsoftAuthHeader();
  if (!authHeader) {
    return sendJson(res, 500, {
      success: false,
      message: "Secret Key da FastSoft Brasil não configurada no servidor."
    });
  }

  try {
    const apiRes = await fetch(`${FASTSOFT_BASE_URL}/transactions/${encodeURIComponent(chargeId)}`, {
      headers: {
        Authorization: authHeader,
        Accept: "application/json"
      }
    });
    const data = await apiRes.json().catch(() => ({}));
    if (!apiRes.ok) {
      return sendJson(res, apiRes.status, {
        success: false,
        message: extractFastsoftError(data, "Erro ao consultar cobrança.")
      });
    }
    const tx = data?.data || data;
    return sendJson(res, 200, {
      success: true,
      charge: {
        id: tx.id,
        status: String(tx.status || "").toLowerCase(),
        amount: tx.amount
      }
    });
  } catch (err) {
    return sendJson(res, 502, {
      success: false,
      message: "Erro ao consultar status do Pix.",
      error: err.message
    });
  }
}

function serveStaticFile(req, res, reqPath) {
  const cleanPath = reqPath === "/" ? "/index.html" : reqPath;
  const safePath = path.normalize(cleanPath).replace(/^(\.\.[/\\])+/, "");
  const fullPath = path.join(ROOT_DIR, safePath);

  if (!fullPath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }

  fs.readFile(fullPath, (err, content) => {
    if (err) {
      res.writeHead(err.code === "ENOENT" ? 404 : 500);
      return res.end(err.code === "ENOENT" ? "Not Found" : "Internal Server Error");
    }
    const ext = path.extname(fullPath).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME_TYPES[ext] || "application/octet-stream" });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  if (req.method === "POST" && url.pathname === "/api/checkout/pix") {
    return handleCreatePixCharge(req, res);
  }

  if (req.method === "GET" && url.pathname.startsWith("/api/checkout/pix/")) {
    const chargeId = url.pathname.replace("/api/checkout/pix/", "").trim();
    if (!chargeId) {
      return sendJson(res, 400, { success: false, message: "ID da cobrança ausente." });
    }
    return handleGetPixCharge(req, res, chargeId);
  }

  if (req.method === "GET") {
    return serveStaticFile(req, res, url.pathname);
  }

  sendJson(res, 405, { success: false, message: "Método não permitido" });
});

server.listen(PORT, () => {
  console.log(`Outlet das Elétricas rodando em http://localhost:${PORT}`);
});
