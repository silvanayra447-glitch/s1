const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT_DIR = __dirname;
const CODEFY_BASE_URL = "https://usecodefy.com/api/v1/gateway";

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
const CODEFY_PUBLIC_KEY =
  process.env.CODEFY_PUBLIC_KEY || "cfy_pk_67837c2330f6a9b7638e835ea9";
const CODEFY_SECRET_KEY =
  process.env.CODEFY_SECRET_KEY || "cfy_sk_d2a6f3f7af90f197aa0255e2fa02db1f011314";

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

function getCodefyHeaders() {
  if (!CODEFY_PUBLIC_KEY || !CODEFY_SECRET_KEY) {
    return null;
  }
  return {
    "x-public-key": CODEFY_PUBLIC_KEY,
    "x-secret-key": CODEFY_SECRET_KEY,
    "Content-Type": "application/json",
    Accept: "application/json"
  };
}

function onlyDigits(str) {
  return String(str || "").replace(/\D/g, "");
}

function extractPixFields(tx) {
  const copyPaste =
    tx?.pix_code ||
    tx?.qr_code ||
    tx?.qrcode ||
    tx?.copy_paste ||
    tx?.emv ||
    "";
  const qrCodeImage =
    tx?.qr_code_url ||
    tx?.qrcode_url ||
    tx?.qr_code_base64 ||
    "";
  const expiresAt = tx?.expires_at || null;
  return { copyPaste, qrCodeImage, expiresAt };
}

async function handleCreatePixCharge(req, res) {
  const headers = getCodefyHeaders();
  if (!headers) {
    return sendJson(res, 500, {
      success: false,
      message: "Chaves da CodeFy não configuradas no servidor."
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    return sendJson(res, 400, { success: false, message: err.message });
  }

  const { customer, address, items } = body;
  if (!Array.isArray(items) || items.length === 0) {
    return sendJson(res, 400, { success: false, message: "Carrinho vazio." });
  }

  // Valida e calcula itens usando o catálogo do servidor
  let totalCents = 0;
  const descriptions = [];
  for (const item of items) {
    const product = CATALOG[item.id];
    const qty = Number(item.qty);
    if (!product || !Number.isInteger(qty) || qty < 1) {
      return sendJson(res, 400, { success: false, message: "Item inválido no pedido." });
    }
    totalCents += product.unitPriceCents * qty;
    descriptions.push(`${qty}x ${product.name}`);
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

  const totalReais = Number((totalCents / 100).toFixed(2));
  const txPayload = {
    amount: totalReais,
    description: descriptions.join(", ").slice(0, 200),
    customer: {
      name: String(customer.name).trim(),
      cpf,
      email: String(customer.email).trim(),
      phone: phone || "11999999999",
      address: {
        street: String(address.street).trim(),
        number: String(address.number).trim(),
        complement: address.complement ? String(address.complement).trim() : "",
        neighborhood: String(address.neighborhood).trim(),
        city: String(address.city).trim(),
        state,
        zip: zipCode
      }
    }
  };

  try {
    const apiRes = await fetch(`${CODEFY_BASE_URL}/pix/receive`, {
      method: "POST",
      headers,
      body: JSON.stringify(txPayload)
    });

    const rawText = await apiRes.text();
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      data = {};
    }

    if (!apiRes.ok || data?.success === false) {
      const fallbackMsg =
        apiRes.status >= 500
          ? `Servidor da CodeFy temporariamente indisponível (HTTP ${apiRes.status}). Tente novamente em alguns minutos.`
          : "Erro ao criar cobrança Pix na CodeFy.";
      return sendJson(res, apiRes.status || 502, {
        success: false,
        message: data?.error || data?.message || data?.detail || fallbackMsg,
        error: data?.error || "CODEFY_ERROR",
        details: data
      });
    }

    const tx = data?.transaction || data?.data || data;
    const pix = extractPixFields(tx);

    return sendJson(res, 200, {
      success: true,
      charge: {
        id: tx.id,
        status: String(tx.status || "pending").toLowerCase(),
        amount: tx.amount,
        pix
      }
    });
  } catch (err) {
    return sendJson(res, 502, {
      success: false,
      message: "Falha de comunicação com a API da CodeFy.",
      error: err.message
    });
  }
}

async function handleGetPixCharge(req, res, chargeId) {
  const headers = getCodefyHeaders();
  if (!headers) {
    return sendJson(res, 500, {
      success: false,
      message: "Chaves da CodeFy não configuradas no servidor."
    });
  }

  try {
    const apiRes = await fetch(`${CODEFY_BASE_URL}/transactions/${encodeURIComponent(chargeId)}`, {
      headers
    });
    const data = await apiRes.json().catch(() => ({}));
    if (!apiRes.ok || data?.success === false) {
      return sendJson(res, apiRes.status || 502, {
        success: false,
        message: data?.error || data?.message || "Erro ao consultar cobrança."
      });
    }
    const tx = data?.transaction || data?.data || data;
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
