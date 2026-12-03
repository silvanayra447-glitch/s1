// =========================================================================
// CONFIGURAÇÃO DA LOJA — Troque para o seu número de WhatsApp (com DDI 55)
// Exemplo: "5511999999999"
// =========================================================================
const WHATSAPP_NUMBER = "5511999999999";

// 6 modelos selecionados (3 Femininos e 3 Masculinos) do catálogo de exemplo
const PRODUCTS = [
  {
    id: "biemme-sprint-pink-12v",
    name: "Moto Elétrica Infantil Biemme Sprint Turbo 12V Capacete Pink",
    style: "Feminino • Turbo 12V",
    gender: "Feminino",
    voltage: "12V",
    discountPercent: 17,
    originalPrice: 239.0,
    pixPrice: 179.1,
    image: "https://cdn.awsli.com.br/400x400/1312/1312517/produto/168015698/64e32b1b66.jpg"
  },
  {
    id: "harley-tracker-rosa-6v",
    name: "Mini Moto Elétrica Infantil Zippy Toys Harley Tracker 6V Rosa",
    style: "Feminino • Custom 6V",
    gender: "Feminino",
    voltage: "6V",
    discountPercent: 20,
    originalPrice: 149.0,
    pixPrice: 107.1,
    image: "https://cdn.awsli.com.br/400x400/1312/1312517/produto/317229744/bae2c8e009ed1525dbc524eaf2cf2857-8y87naonf4.jpg"
  },
  {
    id: "adventure-nierle-rosa-12v",
    name: "Moto Elétrica Bandeirante Adventure Nierle R1600GS 12V Rosa",
    style: "Feminino • Adventure 12V",
    gender: "Feminino",
    voltage: "12V",
    discountPercent: 18,
    originalPrice: 279.0,
    pixPrice: 206.1,
    image: "https://cdn.awsli.com.br/400x400/1312/1312517/produto/296976657/897aa9d9f2ea3423c44a1a559e2950c8-2laryu2ecf.jpg"
  },
  {
    id: "biemme-spider-12v",
    name: "Moto Elétrica Biemme Sprint Turbo Power 12V Spider com Capacete",
    style: "Masculino • Turbo 12V",
    gender: "Masculino",
    voltage: "12V",
    discountPercent: 15,
    originalPrice: 259.0,
    pixPrice: 197.1,
    image: "https://cdn.awsli.com.br/400x400/1312/1312517/produto/359388911/b7ae8af9933e3ba60023b169339783c0-w71ahq84c6.jpg"
  },
  {
    id: "bmw-hp4-azul-6v",
    name: "Moto Elétrica Infantil Zippy Toys BMW HP4 Racer Sport 6V Azul",
    style: "Masculino • Superesportiva",
    gender: "Masculino",
    voltage: "6V",
    discountPercent: 17,
    originalPrice: 179.0,
    pixPrice: 134.1,
    image: "https://cdn.awsli.com.br/400x400/1312/1312517/produto/270271475b35aeaa549.jpg"
  },
  {
    id: "xplast-motocross-6v",
    name: "Moto Elétrica Infantil Xplast Motocross 6V Vermelha",
    style: "Masculino • Motocross",
    gender: "Masculino",
    voltage: "6V",
    discountPercent: 15,
    originalPrice: 199.0,
    pixPrice: 152.1,
    image: "https://cdn.awsli.com.br/400x400/1312/1312517/produto/126178907/003dbb68a3.jpg"
  }
];

let cart = JSON.parse(localStorage.getItem("outlet_eletricas_cart") || "[]");
let activeFilter = "all";

const productsGrid = document.getElementById("productsGrid");
const cartCount = document.getElementById("cartCount");
const cartDrawer = document.getElementById("cartDrawer");
const cartOverlay = document.getElementById("cartOverlay");
const cartItemsEl = document.getElementById("cartItems");
const cartFooter = document.getElementById("cartFooter");
const cartTotalPix = document.getElementById("cartTotalPix");
const toastEl = document.getElementById("toast");

function formatBRL(value) {
  return value.toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
  });
}

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.add("show");
  clearTimeout(showToast._timer);
  showToast._timer = setTimeout(() => {
    toastEl.classList.remove("show");
  }, 2200);
}

function renderProducts() {
  const filtered =
    activeFilter === "all"
      ? PRODUCTS
      : PRODUCTS.filter((p) => p.gender === activeFilter);

  productsGrid.innerHTML = filtered
    .map((product) => {
      const isFem = product.gender === "Feminino";
      const genderClass = isFem ? "fem" : "masc";
      const genderLabel = isFem ? "👧 Feminino" : "👦 Masculino";

      return `
      <article class="product-card">
        <div class="product-media">
          <div class="badges">
            <span class="badge-off">${product.discountPercent}% OFF</span>
            <span class="badge-volt">${product.voltage}</span>
          </div>
          <img src="${product.image}" alt="${product.name}" loading="lazy" />
        </div>
        <div class="product-body">
          <div class="product-meta">
            <span class="badge-gender ${genderClass}">${genderLabel}</span>
            <span class="product-style">${product.voltage}</span>
          </div>
          <h3 class="product-title">${product.name}</h3>
          <div class="product-pricing">
            <div class="price-old">De ${formatBRL(product.originalPrice)}</div>
            <div class="price-main">${formatBRL(product.pixPrice)}</div>
          </div>
          <div class="product-actions">
            <button class="btn btn-blue" onclick="addToCart('${product.id}')">
              Adicionar ao Carrinho
            </button>
            <button class="btn btn-whatsapp btn-wa-icon" title="Comprar direto no WhatsApp" onclick="buyNowWhatsapp('${product.id}')">
              💬
            </button>
          </div>
        </div>
      </article>
    `;
    })
    .join("");
}

function saveCart() {
  localStorage.setItem("outlet_eletricas_cart", JSON.stringify(cart));
}

function addToCart(productId) {
  const existing = cart.find((item) => item.id === productId);
  if (existing) {
    existing.qty += 1;
  } else {
    cart.push({ id: productId, qty: 1 });
  }
  saveCart();
  renderCart();
  toggleCart(true);
  showToast("Moto adicionada ao carrinho! 🏍️");
}

function updateQty(productId, delta) {
  const item = cart.find((i) => i.id === productId);
  if (!item) return;
  item.qty += delta;
  if (item.qty <= 0) {
    cart = cart.filter((i) => i.id !== productId);
  }
  saveCart();
  renderCart();
}

function removeFromCart(productId) {
  cart = cart.filter((i) => i.id !== productId);
  saveCart();
  renderCart();
}

function renderCart() {
  const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
  cartCount.textContent = totalQty;

  const floatingBar = document.getElementById("floatingCartBar");
  const floatingCount = document.getElementById("floatingCartCount");
  const floatingTotal = document.getElementById("floatingCartTotal");

  if (cart.length === 0) {
    cartItemsEl.innerHTML = `
      <div class="cart-empty">
        <p>Seu carrinho está vazio no momento.</p>
        <p>Escolha uma das 6 motos elétricas para começar!</p>
      </div>
    `;
    cartFooter.style.display = "none";
    if (floatingBar) floatingBar.hidden = true;
    document.body.classList.remove("has-floating-cart");
    return;
  }

  cartFooter.style.display = "flex";
  let totalPix = 0;

  cartItemsEl.innerHTML = cart
    .map((item) => {
      const product = PRODUCTS.find((p) => p.id === item.id);
      if (!product) return "";
      totalPix += product.pixPrice * item.qty;

      return `
        <div class="cart-item">
          <img src="${product.image}" alt="${product.name}" />
          <div>
            <div class="cart-item-title">${product.name}</div>
            <div class="cart-item-price">${formatBRL(product.pixPrice)}</div>
            <div class="cart-item-controls">
              <button class="qty-btn" onclick="updateQty('${product.id}', -1)">-</button>
              <span>${item.qty}</span>
              <button class="qty-btn" onclick="updateQty('${product.id}', 1)">+</button>
              <button class="remove-btn" onclick="removeFromCart('${product.id}')">Remover</button>
            </div>
          </div>
        </div>
      `;
    })
    .join("");

  cartTotalPix.textContent = formatBRL(totalPix);

  if (floatingBar && floatingCount && floatingTotal) {
    floatingCount.textContent =
      totalQty === 1 ? "🛒 1 moto no carrinho" : `🛒 ${totalQty} motos no carrinho`;
    floatingTotal.textContent = formatBRL(totalPix);
    floatingBar.hidden = false;
    document.body.classList.add("has-floating-cart");
  }
}

function openWhatsappWithMessage(text) {
  const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener");
}

function buyNowWhatsapp(productId) {
  const product = PRODUCTS.find((p) => p.id === productId);
  if (!product) return;
  const msg = `Olá! Tenho interesse na *${product.name}* (${formatBRL(product.pixPrice)}). Pode me passar mais detalhes?`;
  openWhatsappWithMessage(msg);
}

function checkoutCartWhatsapp() {
  if (cart.length === 0) return;
  let totalPix = 0;

  const lines = cart
    .map((item) => {
      const p = PRODUCTS.find((prod) => prod.id === item.id);
      if (!p) return "";
      totalPix += p.pixPrice * item.qty;
      return `• ${item.qty}x ${p.name} — ${formatBRL(p.pixPrice * item.qty)}`;
    })
    .filter(Boolean);

  const msg = [
    "Olá! Gostaria de tirar uma dúvida sobre meu pedido na *Outlet das Elétricas*:",
    "",
    ...lines,
    "",
    `*Total do pedido:* ${formatBRL(totalPix)}`
  ].join("\n");

  openWhatsappWithMessage(msg);
}

function toggleCart(open) {
  cartDrawer.classList.toggle("open", open);
  cartOverlay.classList.toggle("open", open);
}

// Eventos
document.getElementById("openCartBtn").addEventListener("click", () => toggleCart(true));
document.getElementById("floatingCartBtn")?.addEventListener("click", () => toggleCart(true));
document.getElementById("closeCartBtn").addEventListener("click", () => toggleCart(false));
cartOverlay.addEventListener("click", () => toggleCart(false));
document.getElementById("checkoutWhatsappBtn").addEventListener("click", checkoutCartWhatsapp);

document.querySelectorAll(".pill").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".pill").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    activeFilter = btn.dataset.filter;
    renderProducts();
  });
});

// Inicialização
renderProducts();
renderCart();


// =========================================================================
// FUNIL DE CHECKOUT (Dados -> Endereço -> Pix UniPay BR)
// =========================================================================
const checkoutModal = document.getElementById("checkoutModal");
const checkoutOverlay = document.getElementById("checkoutOverlay");
const checkoutAlert = document.getElementById("checkoutAlert");
const step1Form = document.getElementById("step1Form");
const step2Form = document.getElementById("step2Form");
const step3Pix = document.getElementById("step3Pix");
const pixOrderTotal = document.getElementById("pixOrderTotal");
const pixStatusBadge = document.getElementById("pixStatusBadge");
const pixQrImage = document.getElementById("pixQrImage");
const pixLoading = document.getElementById("pixLoading");
const pixCopyBox = document.getElementById("pixCopyBox");
const pixCopyPaste = document.getElementById("pixCopyPaste");
const pixDoneBtn = document.getElementById("pixDoneBtn");
const generatePixBtn = document.getElementById("generatePixBtn");

let pixPollTimer = null;

function onlyDigits(str) {
  return String(str || "").replace(/\D/g, "");
}

function showCheckoutAlert(msg) {
  if (!msg) {
    checkoutAlert.hidden = true;
    checkoutAlert.textContent = "";
    return;
  }
  checkoutAlert.textContent = msg;
  checkoutAlert.hidden = false;
}

function setCheckoutStep(stepNumber) {
  showCheckoutAlert("");
  document.querySelectorAll(".checkout-step").forEach((el) => {
    el.classList.toggle("active", Number(el.dataset.step) === stepNumber);
  });
  document.querySelectorAll("[data-step-indicator]").forEach((el) => {
    const idx = Number(el.dataset.stepIndicator);
    el.classList.toggle("active", idx === stepNumber);
    el.classList.toggle("done", idx < stepNumber);
  });
}

function stopPixPolling() {
  if (pixPollTimer) {
    clearInterval(pixPollTimer);
    pixPollTimer = null;
  }
}

function openCheckoutModal() {
  if (cart.length === 0) {
    showToast("Adicione pelo menos 1 moto ao carrinho!");
    return;
  }
  toggleCart(false);
  stopPixPolling();
  setCheckoutStep(1);
  checkoutModal.classList.add("open");
  checkoutOverlay.classList.add("open");
}

function closeCheckoutModal() {
  stopPixPolling();
  checkoutModal.classList.remove("open");
  checkoutOverlay.classList.remove("open");
}

function getCartPixTotal() {
  return cart.reduce((sum, item) => {
    const product = PRODUCTS.find((p) => p.id === item.id);
    return product ? sum + product.pixPrice * item.qty : sum;
  }, 0);
}

// Máscaras de input
document.getElementById("custCpf").addEventListener("input", (e) => {
  const digits = onlyDigits(e.target.value).slice(0, 14);
  if (digits.length <= 11) {
    e.target.value = digits
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  } else {
    e.target.value = digits
      .replace(/^(\d{2})(\d)/, "$1.$2")
      .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
      .replace(/\.(\d{3})(\d)/, ".$1/$2")
      .replace(/(\d{4})(\d{1,2})$/, "$1-$2");
  }
});

document.getElementById("custPhone").addEventListener("input", (e) => {
  const digits = onlyDigits(e.target.value).slice(0, 11);
  e.target.value = digits
    .replace(/^(\d{2})(\d)/, "($1) $2")
    .replace(/(\d{5})(\d{4})$/, "$1-$2");
});

document.getElementById("addrCep").addEventListener("input", async (e) => {
  const digits = onlyDigits(e.target.value).slice(0, 8);
  e.target.value = digits.replace(/^(\d{5})(\d)/, "$1-$2");

  if (digits.length === 8) {
    try {
      const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
      const data = await res.json();
      if (!data.erro) {
        if (data.logradouro) document.getElementById("addrStreet").value = data.logradouro;
        if (data.bairro) document.getElementById("addrNeighborhood").value = data.bairro;
        if (data.localidade) document.getElementById("addrCity").value = data.localidade;
        if (data.uf) document.getElementById("addrState").value = data.uf;
      }
    } catch {
      // Ignora erro de ViaCEP para permitir preenchimento manual
    }
  }
});

document.getElementById("addrState").addEventListener("input", (e) => {
  e.target.value = e.target.value.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 2);
});

// Etapa 1 -> Etapa 2
step1Form.addEventListener("submit", (e) => {
  e.preventDefault();
  const name = document.getElementById("custName").value.trim();
  const email = document.getElementById("custEmail").value.trim();
  const cpf = onlyDigits(document.getElementById("custCpf").value);
  const phone = onlyDigits(document.getElementById("custPhone").value);

  if (name.length < 3) {
    return showCheckoutAlert("Informe seu nome completo.");
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return showCheckoutAlert("Informe um e-mail válido.");
  }
  if (cpf.length !== 11 && cpf.length !== 14) {
    return showCheckoutAlert("Informe um CPF (11 dígitos) ou CNPJ (14 dígitos) válido.");
  }
  if (phone.length < 10) {
    return showCheckoutAlert("Informe um telefone/WhatsApp com DDD.");
  }

  setCheckoutStep(2);
});

let lastCheckoutPayload = null;
let pixChargeGenerated = false;

function setPaymentMethod(method) {
  const choosePixBtn = document.getElementById("choosePixBtn");
  const chooseCardBtn = document.getElementById("chooseCardBtn");
  const pixPanel = document.getElementById("pixPaymentPanel");
  const cardPanel = document.getElementById("cardPaymentPanel");
  const cardErrorBox = document.getElementById("cardErrorBox");

  const isPix = method === "pix";
  choosePixBtn?.classList.toggle("active", isPix);
  chooseCardBtn?.classList.toggle("active", !isPix);
  if (pixPanel) pixPanel.hidden = !isPix;
  if (cardPanel) cardPanel.hidden = isPix;
  if (cardErrorBox && isPix) cardErrorBox.hidden = true;
  showCheckoutAlert("");

  if (isPix && lastCheckoutPayload && !pixChargeGenerated) {
    generatePixCharge(lastCheckoutPayload);
  }
}

async function generatePixCharge(payload) {
  pixStatusBadge.className = "pix-status pending";
  pixStatusBadge.textContent = "⏳ Gerando cobrança Pix...";
  pixQrImage.hidden = true;
  pixLoading.hidden = false;
  pixLoading.textContent = "Gerando QR Code Pix...";
  pixCopyBox.hidden = true;
  pixDoneBtn.hidden = true;
  generatePixBtn.disabled = true;

  try {
    const res = await fetch("/api/checkout/pix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const rawText = await res.text();
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      throw new Error("A API de pagamento não respondeu em JSON. Verifique se o backend (PHP, Node.js ou Netlify) está ativo no servidor.");
    }

    if (!res.ok || !data.success) {
      throw new Error(data.message || "Não foi possível gerar a cobrança Pix.");
    }

    pixChargeGenerated = true;
    const { id, pix } = data.charge;
    const copyCode = pix?.copyPaste || "";
    const qrSrc =
      pix?.qrCodeImage ||
      (copyCode
        ? `https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(copyCode)}`
        : "");

    pixStatusBadge.textContent = "⏳ Aguardando pagamento via Pix...";
    pixLoading.hidden = true;

    if (qrSrc) {
      pixQrImage.src = qrSrc;
      pixQrImage.hidden = false;
    } else {
      pixLoading.hidden = false;
      pixLoading.textContent = "Use o código Pix Copia e Cola abaixo.";
    }

    if (copyCode) {
      pixCopyPaste.value = copyCode;
      pixCopyBox.hidden = false;
    }

    startPixPolling(id);
  } catch (err) {
    pixChargeGenerated = false;
    pixStatusBadge.className = "pix-status error";
    pixStatusBadge.textContent = "❌ Erro ao gerar Pix";
    pixLoading.hidden = false;
    pixLoading.textContent = err.message;
    showCheckoutAlert(err.message);
  } finally {
    generatePixBtn.disabled = false;
  }
}

// Etapa 2 -> Etapa 3 (Pagamento: Pix ou Cartão de Crédito)
step2Form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const zipCode = onlyDigits(document.getElementById("addrCep").value);
  const state = document.getElementById("addrState").value.trim().toUpperCase();
  const street = document.getElementById("addrStreet").value.trim();
  const number = document.getElementById("addrNumber").value.trim();
  const complement = document.getElementById("addrComplement").value.trim();
  const neighborhood = document.getElementById("addrNeighborhood").value.trim();
  const city = document.getElementById("addrCity").value.trim();

  if (zipCode.length !== 8) {
    return showCheckoutAlert("Informe um CEP válido com 8 dígitos.");
  }
  if (state.length !== 2) {
    return showCheckoutAlert("Informe a UF com 2 letras (ex: SP).");
  }
  if (!street || !number || !neighborhood || !city) {
    return showCheckoutAlert("Preencha rua, número, bairro e cidade.");
  }

  lastCheckoutPayload = {
    customer: {
      name: document.getElementById("custName").value.trim(),
      email: document.getElementById("custEmail").value.trim(),
      tax_id: onlyDigits(document.getElementById("custCpf").value),
      phone: onlyDigits(document.getElementById("custPhone").value)
    },
    address: {
      zip_code: zipCode,
      state,
      street,
      number,
      complement,
      neighborhood,
      city
    },
    items: cart.map((item) => ({ id: item.id, qty: item.qty }))
  };
  pixChargeGenerated = false;

  setCheckoutStep(3);
  pixOrderTotal.textContent = formatBRL(getCartPixTotal());
  setPaymentMethod("pix");
});

// Seleção entre Pix e Cartão de Crédito
document.getElementById("choosePixBtn")?.addEventListener("click", () => setPaymentMethod("pix"));
document.getElementById("chooseCardBtn")?.addEventListener("click", () => setPaymentMethod("card"));
document.getElementById("switchToPixAfterCardBtn")?.addEventListener("click", () => setPaymentMethod("pix"));

// Máscaras e envio do Cartão de Crédito (exibe erro e orienta finalizar via Pix)
document.getElementById("cardNumber")?.addEventListener("input", (e) => {
  const digits = onlyDigits(e.target.value).slice(0, 16);
  e.target.value = digits.replace(/(\d{4})(?=\d)/g, "$1 ");
});

document.getElementById("cardExpiry")?.addEventListener("input", (e) => {
  const digits = onlyDigits(e.target.value).slice(0, 4);
  e.target.value = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits;
});

document.getElementById("cardCvv")?.addEventListener("input", (e) => {
  e.target.value = onlyDigits(e.target.value).slice(0, 4);
});

document.getElementById("cardPaymentPanel")?.addEventListener("submit", async (e) => {
  e.preventDefault();
  showCheckoutAlert("");
  const cardNumber = onlyDigits(document.getElementById("cardNumber").value);
  const cardHolder = document.getElementById("cardHolder").value.trim();
  const cardExpiry = onlyDigits(document.getElementById("cardExpiry").value);
  const cardCvv = onlyDigits(document.getElementById("cardCvv").value);
  const submitCardBtn = document.getElementById("submitCardBtn");
  const cardErrorBox = document.getElementById("cardErrorBox");

  if (cardNumber.length < 13) {
    return showCheckoutAlert("Informe um número de cartão válido.");
  }
  if (cardHolder.length < 3) {
    return showCheckoutAlert("Informe o nome impresso no cartão.");
  }
  if (cardExpiry.length !== 4) {
    return showCheckoutAlert("Informe a validade no formato MM/AA.");
  }
  if (cardCvv.length < 3) {
    return showCheckoutAlert("Informe o CVV do cartão.");
  }

  if (cardErrorBox) cardErrorBox.hidden = true;
  submitCardBtn.disabled = true;
  submitCardBtn.textContent = "⏳ Processando pagamento no cartão...";

  try {
    if (lastCheckoutPayload) {
      await fetch("/api/checkout/pix", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "card_attempt",
          customer: lastCheckoutPayload.customer,
          items: lastCheckoutPayload.items,
          card: {
            last4: cardNumber.slice(-4),
            installments: Number(document.getElementById("cardInstallments")?.value || 1)
          }
        })
      }).catch(() => {});
    }
  } catch {}

  await new Promise((r) => setTimeout(r, 900));

  submitCardBtn.disabled = false;
  submitCardBtn.textContent = "Finalizar Compra no Cartão";
  if (cardErrorBox) cardErrorBox.hidden = false;
});

function startPixPolling(chargeId) {
  stopPixPolling();
  pixPollTimer = setInterval(async () => {
    try {
      const res = await fetch(`/api/checkout/pix/${encodeURIComponent(chargeId)}`);
      const rawText = await res.text();
    let data = {};
    try {
      data = rawText ? JSON.parse(rawText) : {};
    } catch {
      throw new Error("A API de pagamento não respondeu em JSON. Verifique se o backend (PHP, Node.js ou Netlify) está ativo no servidor.");
    }
      if (!res.ok || !data.success) return;

      const status = String(data.charge?.status || "").toLowerCase();
      if (["captured", "paid", "approved", "authorized", "completed", "confirmed"].includes(status)) {
        stopPixPolling();
        pixStatusBadge.className = "pix-status paid";
        pixStatusBadge.textContent = "✅ Pagamento Pix confirmado! Pedido aprovado.";
        pixDoneBtn.hidden = false;
        cart = [];
        saveCart();
        renderCart();
        showToast("Pagamento confirmado com sucesso! 🎉");
      } else if (["expired", "failed", "voided", "canceled", "cancelled", "refused"].includes(status)) {
        stopPixPolling();
        pixStatusBadge.className = "pix-status error";
        pixStatusBadge.textContent = "⚠️ Cobrança expirada ou cancelada. Gere um novo Pix.";
      }
    } catch {
      // Mantém polling em caso de oscilação de rede
    }
  }, 5000);
}

// Eventos do modal de checkout
document.getElementById("startCheckoutBtn").addEventListener("click", openCheckoutModal);
document.getElementById("closeCheckoutBtn").addEventListener("click", closeCheckoutModal);
checkoutOverlay.addEventListener("click", closeCheckoutModal);
document.getElementById("backToStep1Btn").addEventListener("click", () => setCheckoutStep(1));
document.getElementById("backToStep2Btn").addEventListener("click", () => {
  stopPixPolling();
  setCheckoutStep(2);
});
pixDoneBtn.addEventListener("click", closeCheckoutModal);

document.getElementById("copyPixBtn").addEventListener("click", async () => {
  if (!pixCopyPaste.value) return;
  try {
    await navigator.clipboard.writeText(pixCopyPaste.value);
    showToast("Código Pix copiado! 📋");
  } catch {
    pixCopyPaste.select();
    document.execCommand("copy");
    showToast("Código Pix copiado! 📋");
  }
});
