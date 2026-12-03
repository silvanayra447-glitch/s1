const CODEFY_BASE_URL = "https://usecodefy.com/api/v1/gateway";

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

function getCodefyHeaders() {
  const publicKey =
    process.env.CODEFY_PUBLIC_KEY || "cfy_pk_67837c2330f6a9b7638e835ea9";
  const secretKey =
    process.env.CODEFY_SECRET_KEY || "cfy_sk_d2a6f3f7af90f197aa0255e2fa02db1f011314";
  if (!publicKey || !secretKey) return null;
  return {
    "x-public-key": publicKey,
    "x-secret-key": secretKey,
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
    return res.status(500).json({
      success: false,
      message: "Chaves da CodeFy não configuradas na Vercel."
    });
  }

  let body = req.body;
  if (typeof body === "string") {
    try {
      body = body ? JSON.parse(body) : {};
    } catch {
      return res.status(400).json({ success: false, message: "JSON inválido." });
    }
  }
  body = body || {};

  const { customer, address, items } = body;
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ success: false, message: "Carrinho vazio." });
  }

  let totalCents = 0;
  const descriptions = [];
  for (const item of items) {
    const product = CATALOG[item.id];
    const qty = Number(item.qty);
    if (!product || !Number.isInteger(qty) || qty < 1) {
      return res.status(400).json({ success: false, message: "Item inválido no pedido." });
    }
    totalCents += product.unitPriceCents * qty;
    descriptions.push(`${qty}x ${product.name}`);
  }

  const cpf = onlyDigits(customer?.tax_id);
  const phone = onlyDigits(customer?.phone);
  const zipCode = onlyDigits(address?.zip_code);
  const state = String(address?.state || "").trim().toUpperCase();

  if (!customer?.name || !customer?.email || cpf.length < 11) {
    return res.status(400).json({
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
    return res.status(400).json({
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
      return res.status(apiRes.status || 502).json({
        success: false,
        message: data?.error || data?.message || data?.detail || fallbackMsg,
        error: data?.error || "CODEFY_ERROR",
        details: data
      });
    }

    const tx = data?.transaction || data?.data || data;
    const pix = extractPixFields(tx);

    return res.status(200).json({
      success: true,
      charge: {
        id: tx.id,
        status: String(tx.status || "pending").toLowerCase(),
        amount: tx.amount,
        pix
      }
    });
  } catch (err) {
    return res.status(502).json({
      success: false,
      message: "Falha de comunicação com a API da CodeFy.",
      error: err.message
    });
  }
}

async function handleGetPixCharge(res, chargeId) {
  const headers = getCodefyHeaders();
  if (!headers) {
    return res.status(500).json({
      success: false,
      message: "Chaves da CodeFy não configuradas na Vercel."
    });
  }

  try {
    const apiRes = await fetch(`${CODEFY_BASE_URL}/transactions/${encodeURIComponent(chargeId)}`, {
      headers
    });
    const data = await apiRes.json().catch(() => ({}));
    if (!apiRes.ok || data?.success === false) {
      return res.status(apiRes.status || 502).json({
        success: false,
        message: data?.error || data?.message || "Erro ao consultar cobrança."
      });
    }
    const tx = data?.transaction || data?.data || data;
    return res.status(200).json({
      success: true,
      charge: {
        id: tx.id,
        status: String(tx.status || "").toLowerCase(),
        amount: tx.amount
      }
    });
  } catch (err) {
    return res.status(502).json({
      success: false,
      message: "Erro ao consultar status do Pix.",
      error: err.message
    });
  }
}

module.exports = async (req, res) => {
  if (req.method === "POST") {
    return handleCreatePixCharge(req, res);
  }

  if (req.method === "GET") {
    const queryId = req.query?.id;
    const pathMatch = String(req.url || "").match(/\/api\/checkout\/pix\/([^/?#]+)/);
    const chargeId = String(queryId || pathMatch?.[1] || "").trim();

    if (!chargeId) {
      return res.status(400).json({ success: false, message: "ID da cobrança ausente." });
    }
    return handleGetPixCharge(res, chargeId);
  }

  return res.status(405).json({ success: false, message: "Método não permitido." });
};
