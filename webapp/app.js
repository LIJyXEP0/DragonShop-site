let PRODUCTS = [];

const tg = window.Telegram?.WebApp;
// Public HTTPS API on the DragonShop VM; the bot validates Telegram initData server-side.
const API_BASE_URL = "https://129.151.199.231";
const money = (cents) => new Intl.NumberFormat("ru-LV", { style: "currency", currency: "EUR" }).format(cents / 100);
const byId = (id) => document.getElementById(id);
const productVideo = (video) => video.startsWith("/media/") ? `${API_BASE_URL}${video}` : video;
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
}[char]));
const productImage = (image) => image.startsWith("/media/") ? `${API_BASE_URL}${image}` : image;
const CART_STORAGE_KEY = `dragon-shop:cart:v1:${tg?.initDataUnsafe?.user?.id || "browser"}`;
let MAX_PRICE_EUROS = 1;

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(CART_STORAGE_KEY) || "[]");
    if (!Array.isArray(saved)) return new Map();
    return new Map(saved.filter((row) => Array.isArray(row) && row.length === 2).filter(([id, quantity]) =>
      typeof id === "string"
      && Number.isInteger(quantity)
      && quantity > 0
      && quantity <= 20
    ));
  } catch {
    return new Map();
  }
}

const cart = loadCart();

function saveCart() {
  try {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify([...cart.entries()]));
  } catch {
    showToast("Не удалось сохранить корзину на этом устройстве");
  }
}

function renderProducts() {
  const minRaw = byId("price-min").value;
  const maxRaw = byId("price-max").value;
  const minCents = minRaw === "" ? 0 : Math.max(0, Math.round(Number(minRaw) * 100));
  const maxCents = maxRaw === "" ? MAX_PRICE_EUROS * 100 : Math.max(0, Math.round(Number(maxRaw) * 100));
  const invalidRange = minCents > maxCents;
  let visibleProducts = invalidRange ? [] : PRODUCTS.filter((product) =>
    product.priceCents >= minCents && product.priceCents <= maxCents
  );

  const sortMode = byId("sort-price").value;
  if (sortMode === "price-asc") visibleProducts.sort((a, b) => a.priceCents - b.priceCents);
  if (sortMode === "price-desc") visibleProducts.sort((a, b) => b.priceCents - a.priceCents);

  byId("product-total").textContent = `${visibleProducts.length} / ${PRODUCTS.length} ПОЗИЦИЙ`;
  byId("filter-results").textContent = visibleProducts.length === PRODUCTS.length
    ? "Показаны все товары"
    : `Найдено ${visibleProducts.length} из ${PRODUCTS.length}`;
  byId("filter-empty").hidden = visibleProducts.length > 0;
  byId("filter-empty").querySelector("p").textContent = invalidRange
    ? "Минимальная цена выше максимальной."
    : "В этом диапазоне товаров нет.";

  byId("product-grid").innerHTML = visibleProducts.map((product) => {
    const image = escapeHtml(productImage(product.image));
    const name = escapeHtml(product.name);
    const productId = escapeHtml(product.id);
    const description = product.description ? `<p class="product-description">${escapeHtml(product.description)}</p>` : "";
    return `
    <article class="product-card">
      <a class="product-open" href="#product/${encodeURIComponent(product.id)}" data-product-link="${productId}" aria-label="Подробнее о товаре: ${name}">
        <div class="product-visual">
          <img class="product-image" src="${image}" alt="${name}" loading="lazy" />
        </div>
        <div class="product-info">
          <div><p class="product-name">${name}</p>${description}</div>
          <span class="product-price">${priceHtml(product)}</span>
        </div>
        <span class="product-details-hint">Подробнее <span aria-hidden="true">↗</span></span>
      </a>
      <button class="add-button" type="button" data-add="${productId}" aria-label="Добавить: ${name}">В корзину <span>+</span></button>
    </article>`;
  }).join("");
}

function discountPercent(product) {
  const old = product.oldPriceCents;
  if (!Number.isInteger(old) || old <= product.priceCents) return 0;
  return Math.round((1 - product.priceCents / old) * 100);
}

function priceHtml(product) {
  const percent = discountPercent(product);
  if (!percent) return money(product.priceCents);
  return `<s class="price-old">${money(product.oldPriceCents)}</s> <span class="price-new">${money(product.priceCents)}</span> <span class="discount-badge">−${percent}%</span>`;
}

function renderProductDetail(product) {
  byId("detail-image").src = productImage(product.image);
  byId("detail-image").alt = product.name;
  byId("detail-breadcrumb-name").textContent = product.name;
  byId("detail-title").textContent = product.name;
  byId("detail-price").innerHTML = priceHtml(product);
  byId("detail-description").textContent = product.description?.trim()
    || "Подробности о товаре можно уточнить у менеджера.";
  byId("detail-add-to-cart").dataset.add = product.id;

  const videoDetails = byId("detail-video");
  const videoPlayer = byId("detail-video-player");
  const videoPath = product.video ? productVideo(product.video) : "";
  videoDetails.open = false;
  videoDetails.hidden = !videoPath;
  videoPlayer.pause();
  videoPlayer.removeAttribute("src");
  videoPlayer.poster = productImage(product.image);
  videoPlayer.dataset.videoPath = videoPath;
  videoPlayer.load();
}

byId("detail-video").addEventListener("toggle", (event) => {
  const details = event.currentTarget;
  const player = byId("detail-video-player");
  if (details.open && !player.getAttribute("src")) {
    player.src = player.dataset.videoPath;
    player.load();
  } else if (!details.open) {
    player.pause();
  }
});

function cartTotal() {
  return [...cart.entries()].reduce((sum, [id, quantity]) => {
    const product = PRODUCTS.find((item) => item.id === id);
    return sum + (product ? product.priceCents * quantity : 0);
  }, 0);
}

function renderCart() {
  const count = [...cart.values()].reduce((sum, quantity) => sum + quantity, 0);
  byId("cart-count").textContent = count;
  byId("cart-empty").hidden = count > 0;
  byId("cart-summary").hidden = count === 0;
  byId("cart-items").innerHTML = [...cart.entries()].map(([id, quantity]) => {
    const product = PRODUCTS.find((item) => item.id === id);
    if (!product) return "";
    return `<div class="cart-row">
      <div class="cart-thumb"><img src="${escapeHtml(productImage(product.image))}" alt="" /></div>
      <div><p class="cart-product-name">${escapeHtml(product.name)}</p><span class="cart-product-price">${money(product.priceCents * quantity)}</span>
        <div class="quantity-control"><button type="button" data-change="${escapeHtml(id)}" data-delta="-1" aria-label="Уменьшить количество">−</button><span>${quantity}</span><button type="button" data-change="${escapeHtml(id)}" data-delta="1" aria-label="Увеличить количество">+</button></div>
      </div><button class="remove-item" type="button" data-remove="${escapeHtml(id)}" aria-label="Удалить ${escapeHtml(product.name)}">×</button>
    </div>`;
  }).join("");
  byId("cart-total").textContent = money(cartTotal());
}

function setCartOpen(open) {
  byId("cart-drawer").classList.toggle("is-open", open);
  byId("cart-drawer").setAttribute("aria-hidden", String(!open));
  byId("overlay").hidden = !open;
  document.body.style.overflow = open ? "hidden" : "";
  if (open) byId("close-cart").focus();
}

let toastTimer;
function showToast(message) {
  const toast = byId("toast");
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 1900);
}

async function apiRequest(path, { method = "GET", body, formData } = {}) {
  if (!tg?.initData) throw new Error("Откройте магазин через Telegram.");
  const headers = { "X-Telegram-Init-Data": tg.initData };
  const options = { method, headers };
  if (formData) options.body = formData;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, options);
  } catch {
    throw new Error("Сервер каталога временно недоступен.");
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("Сервер вернул некорректный ответ.");
  }
  if (!response.ok || !result.ok) {
    const error = new Error(result.error || "Операция не выполнена.");
    error.status = response.status;
    throw error;
  }
  return result;
}

async function loadCatalog() {
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/catalog`);
  } catch {
    throw new Error("Не удалось загрузить каталог. Проверьте соединение и попробуйте снова.");
  }
  const result = await response.json();
  if (!response.ok || !result.ok || !Array.isArray(result.products)) {
    throw new Error(result.error || "Не удалось загрузить каталог.");
  }
  PRODUCTS = result.products;
  byId("catalog-count-mark").textContent = String(PRODUCTS.length).padStart(2, "0");
  MAX_PRICE_EUROS = Math.max(1, Math.ceil(Math.max(0, ...PRODUCTS.map((product) => product.priceCents)) / 100));
  byId("price-min").max = MAX_PRICE_EUROS;
  byId("price-max").max = MAX_PRICE_EUROS;
  byId("price-max").value = MAX_PRICE_EUROS;
  for (const id of cart.keys()) {
    if (!PRODUCTS.some((product) => product.id === id)) cart.delete(id);
  }
  saveCart();
  renderProducts();
  renderCart();
}

let adminProducts = [];
async function enableAdminForOwner() {
  if (!tg?.initData) return;
  try {
    const result = await apiRequest("/api/admin/catalog");
    adminProducts = result.products;
    byId("admin-trigger").hidden = false;
    renderAdminList();
  } catch (error) {
    if (error.status !== 403) console.warn("Admin panel is unavailable:", error.message);
  }
}

const adminDialog = byId("admin-dialog");
const adminForm = byId("admin-product-form");
const MAX_ADMIN_VIDEO_BYTES = 64 * 1024 * 1024;
let adminVideoPreviewUrl = "";

function clearAdminVideoPreview() {
  const preview = byId("admin-video-preview");
  preview.pause();
  preview.removeAttribute("src");
  preview.load();
  if (adminVideoPreviewUrl) URL.revokeObjectURL(adminVideoPreviewUrl);
  adminVideoPreviewUrl = "";
  byId("admin-video-manager").hidden = true;
}

function setAdminVideoPreview(url, localFile = false) {
  clearAdminVideoPreview();
  const preview = byId("admin-video-preview");
  preview.src = url;
  byId("admin-video-manager").hidden = false;
  if (localFile) adminVideoPreviewUrl = url;
}

function renderAdminList() {
  const filter = byId("admin-search").value.trim().toLocaleLowerCase("ru");
  const shown = adminProducts.filter((product) => product.name.toLocaleLowerCase("ru").includes(filter));
  byId("admin-products").innerHTML = shown.map((product) => `
    <button class="admin-product-row" type="button" data-admin-edit="${escapeHtml(product.id)}">
      <img src="${escapeHtml(productImage(product.image))}" alt="" />
      <span class="admin-product-main"><strong>${escapeHtml(product.name)}</strong><small>${money(product.priceCents)}${discountPercent(product) ? ` (−${discountPercent(product)}%)` : ""} · ${escapeHtml(product.id)}</small></span>
      <span class="admin-product-state ${product.active ? "is-active" : "is-hidden"}">${product.active ? "В каталоге" : "Скрыт"}</span>
      <span class="admin-product-arrow" aria-hidden="true">›</span>
    </button>`).join("");
  byId("admin-empty").hidden = shown.length > 0;
}

function showAdminEditor(product = null) {
  adminForm.reset();
  const randomId = globalThis.crypto?.randomUUID?.().replaceAll("-", "")
    || `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  byId("admin-product-id").value = product?.id || `item-${randomId}`;
  byId("admin-name").value = product?.name || "";
  byId("admin-price").value = product ? (product.priceCents / 100).toFixed(2) : "";
  byId("admin-old-price").value = product?.oldPriceCents ? (product.oldPriceCents / 100).toFixed(2) : "";
  byId("admin-description").value = product?.description || "";
  byId("admin-active").checked = product ? product.active : true;
  byId("admin-image-url").value = product?.image || "";
  byId("admin-image-file").value = "";
  byId("admin-video-url").value = product?.video || "";
  byId("admin-video-file").value = "";
  byId("admin-video-remove-note").hidden = true;
  clearAdminVideoPreview();
  if (product?.video) setAdminVideoPreview(productVideo(product.video));
  byId("admin-editor-title").textContent = product ? "Изменить товар" : "Новый товар";
  byId("admin-product-id-label").textContent = product ? product.id : "ID будет создан автоматически";
  const preview = byId("admin-image-preview");
  preview.hidden = !product?.image;
  if (product?.image) preview.src = productImage(product.image);
  byId("admin-products-view").hidden = true;
  byId("admin-editor-view").hidden = false;
}

function showAdminProducts() {
  clearAdminVideoPreview();
  byId("admin-editor-view").hidden = true;
  byId("admin-products-view").hidden = false;
  renderAdminList();
}

byId("admin-trigger").addEventListener("click", () => {
  adminDialog.showModal();
  showAdminProducts();
});
byId("admin-search").addEventListener("input", renderAdminList);
byId("admin-products").addEventListener("click", (event) => {
  const row = event.target.closest("[data-admin-edit]");
  if (!row) return;
  const product = adminProducts.find((item) => item.id === row.dataset.adminEdit);
  if (product) showAdminEditor(product);
});
byId("admin-add-product").addEventListener("click", () => showAdminEditor());
byId("admin-cancel-edit").addEventListener("click", showAdminProducts);
byId("admin-image-file").addEventListener("change", () => {
  const file = byId("admin-image-file").files?.[0];
  if (!file) return;
  if (file.size > 5 * 1024 * 1024) {
    byId("admin-image-file").value = "";
    showToast("Фото должно быть меньше 5 МБ.");
    return;
  }
  const preview = byId("admin-image-preview");
  preview.src = URL.createObjectURL(file);
  preview.hidden = false;
});

byId("admin-video-file").addEventListener("change", () => {
  const file = byId("admin-video-file").files?.[0];
  if (!file) return;
  if (!file.name.toLowerCase().endsWith(".mp4")) {
    byId("admin-video-file").value = "";
    showToast("Выберите видео в формате MP4.");
    return;
  }
  if (file.size > MAX_ADMIN_VIDEO_BYTES) {
    byId("admin-video-file").value = "";
    showToast("Видео должно быть не больше 64 МБ.");
    return;
  }
  byId("admin-video-remove-note").hidden = true;
  setAdminVideoPreview(URL.createObjectURL(file), true);
});

byId("admin-video-remove").addEventListener("click", () => {
  byId("admin-video-url").value = "";
  byId("admin-video-file").value = "";
  clearAdminVideoPreview();
  byId("admin-video-remove-note").hidden = false;
});

adminForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const saveButton = byId("admin-save-product");
  saveButton.disabled = true;
  saveButton.textContent = "Сохраняю…";
  try {
    let image = byId("admin-image-url").value;
    let video = byId("admin-video-url").value;
    const file = byId("admin-image-file").files?.[0];
    const videoFile = byId("admin-video-file").files?.[0];
    if (file) {
      const formData = new FormData();
      formData.append("file", file);
      const uploaded = await apiRequest("/api/admin/upload", { method: "POST", formData });
      image = uploaded.image;
    }
    if (videoFile) {
      const formData = new FormData();
      formData.append("file", videoFile);
      const uploaded = await apiRequest("/api/admin/upload-video", { method: "POST", formData });
      video = uploaded.video;
    }
    const price = Number(byId("admin-price").value);
    const oldPriceRaw = byId("admin-old-price").value.trim();
    const saved = await apiRequest("/api/admin/catalog", {
      method: "POST",
      body: {
        id: byId("admin-product-id").value,
        name: byId("admin-name").value,
        priceCents: Math.round(price * 100),
        oldPriceCents: oldPriceRaw === "" ? null : Math.round(Number(oldPriceRaw) * 100),
        description: byId("admin-description").value,
        image,
        video,
        active: byId("admin-active").checked,
      },
    });
    const index = adminProducts.findIndex((product) => product.id === saved.product.id);
    if (index < 0) adminProducts.push(saved.product);
    else adminProducts[index] = saved.product;
    await loadCatalog();
    showToast("Каталог сохранён");
    showAdminProducts();
  } catch (error) {
    showToast(error.message || "Не удалось сохранить товар.");
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Сохранить товар";
  }
});

async function submitOrder(paymentMethod) {
  const items = [...cart.entries()].map(([id, quantity]) => ({ id, quantity }));
  if (!items.length) return;
  if (!byId("rules-confirmed").checked) {
    showToast("Сначала ознакомьтесь с правилами на канале.");
    return;
  }
  if (!tg?.initData) {
    showToast("Для отправки заказа откройте магазин в Telegram.");
    return;
  }

  const buttons = [byId("pay-card"), byId("pay-cash")];
  buttons.forEach((button) => { button.disabled = true; });
  try {
    await sendToBot({ type: "order", payment_method: paymentMethod, rules_confirmed: true, items });
    tg.HapticFeedback?.impactOccurred("light");
    showToast("Заявка передана менеджеру");
  } catch (error) {
    showToast(error.message || "Не удалось отправить заявку. Попробуйте ещё раз.");
    return;
  } finally {
    buttons.forEach((button) => { button.disabled = !byId("rules-confirmed").checked; });
  }

  cart.clear();
  saveCart();
  renderCart();
  byId("checkout-dialog").close();
  setCartOpen(false);
}

async function sendToBot(payload) {
  if (!tg?.initData) throw new Error("Откройте магазин через кнопку в Telegram.");
  let response;
  try {
    response = await fetch(`${API_BASE_URL}/api/submit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": tg.initData,
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new Error("Сервер временно недоступен. Проверьте интернет и попробуйте ещё раз.");
  }
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error("Сервер вернул некорректный ответ. Попробуйте позже.");
  }
  if (!response.ok || !result.ok) {
    throw new Error(result.error || "Не удалось передать данные. Попробуйте ещё раз.");
  }
  return result;
}

function resetCatalogFilters() {
  byId("price-min").value = 0;
  byId("price-max").value = MAX_PRICE_EUROS;
  byId("sort-price").value = "featured";
  renderProducts();
}

byId("price-min").addEventListener("input", renderProducts);
byId("price-max").addEventListener("input", renderProducts);
byId("sort-price").addEventListener("change", renderProducts);
byId("reset-filters").addEventListener("click", resetCatalogFilters);
byId("empty-reset").addEventListener("click", resetCatalogFilters);

function addProductToCart(id) {
  const product = PRODUCTS.find((item) => item.id === id);
  if (!product) {
    showToast("Этот товар больше не отображается в каталоге.");
    return;
  }
  const quantity = cart.get(id) || 0;
  if (quantity >= 20) {
    showToast("Максимум 20 единиц одного товара");
    return;
  }
  cart.set(id, quantity + 1);
  saveCart();
  renderCart();
  showToast("Добавлено в корзину");
  tg?.HapticFeedback?.selectionChanged();
}

byId("product-grid").addEventListener("click", (event) => {
  const productLink = event.target.closest("[data-product-link]");
  if (productLink) {
    event.preventDefault();
    navigateToProduct(productLink.dataset.productLink);
    return;
  }
  const button = event.target.closest("[data-add]");
  if (!button) return;
  addProductToCart(button.dataset.add);
});
byId("detail-add-to-cart").addEventListener("click", (event) => addProductToCart(event.currentTarget.dataset.add));

byId("cart-items").addEventListener("click", (event) => {
  const change = event.target.closest("[data-change]");
  const remove = event.target.closest("[data-remove]");
  if (change) {
    const id = change.dataset.change;
    const quantity = (cart.get(id) || 0) + Number(change.dataset.delta);
    if (quantity <= 0) cart.delete(id); else cart.set(id, quantity);
  }
  if (remove) cart.delete(remove.dataset.remove);
  saveCart();
  renderCart();
});

let selectedRating = 0;
const reviewDialog = byId("review-dialog");

function setRating(value) {
  selectedRating = value;
  document.querySelectorAll("[data-rating]").forEach((button) => {
    const active = Number(button.dataset.rating) <= value;
    button.classList.toggle("is-selected", active);
    button.setAttribute("aria-pressed", String(Number(button.dataset.rating) === value));
  });
}

byId("open-review").addEventListener("click", () => {
  if (!tg) {
    showToast("Чтобы отправить отзыв, откройте магазин в Telegram");
    return;
  }
  reviewDialog.showModal();
});

document.querySelectorAll("[data-rating]").forEach((button) => {
  button.addEventListener("click", () => setRating(Number(button.dataset.rating)));
});

byId("review-text").addEventListener("input", (event) => {
  byId("review-length").textContent = event.target.value.length;
});

byId("send-review").addEventListener("click", async () => {
  const text = byId("review-text").value.trim();
  if (selectedRating < 1 || selectedRating > 5) {
    showToast("Поставьте оценку от 1 до 5");
    return;
  }
  if (text.length < 5) {
    showToast("Напишите отзыв хотя бы из 5 символов");
    return;
  }
  const button = byId("send-review");
  button.disabled = true;
  try {
    await sendToBot({ type: "review", rating: selectedRating, text });
  } catch (error) {
    showToast(error.message || "Не удалось отправить отзыв. Попробуйте ещё раз.");
    return;
  } finally {
    button.disabled = false;
  }
  showToast("Спасибо! Отзыв отправлен");
  reviewDialog.close();
  byId("review-text").value = "";
  byId("review-length").textContent = "0";
  setRating(0);
});

byId("review-dialog").addEventListener("click", (event) => {
  if (event.target === reviewDialog) reviewDialog.close();
});

byId("open-cart").addEventListener("click", () => setCartOpen(true));
byId("close-cart").addEventListener("click", () => setCartOpen(false));
byId("overlay").addEventListener("click", () => setCartOpen(false));
byId("checkout-button").addEventListener("click", () => byId("checkout-dialog").showModal());
byId("pay-card").addEventListener("click", () => submitOrder("card"));
byId("pay-cash").addEventListener("click", () => submitOrder("cash"));
byId("rules-confirmed").addEventListener("change", (event) => {
  byId("pay-card").disabled = !event.target.checked;
  byId("pay-cash").disabled = !event.target.checked;
});
byId("checkout-dialog").addEventListener("close", () => {
  byId("rules-confirmed").checked = false;
  byId("pay-card").disabled = true;
  byId("pay-cash").disabled = true;
});
byId("checkout-dialog").addEventListener("click", (event) => {
  if (event.target === byId("checkout-dialog")) byId("checkout-dialog").close();
});

const APP_TITLE = document.title;
const routeSections = document.querySelectorAll(".route-section");

function renderRoute({ restoreScroll = true } = {}) {
  const match = location.hash.match(/^#product\/([^/?#]+)$/);
  let productId = null;
  if (match) {
    try { productId = decodeURIComponent(match[1]); }
    catch { productId = match[1]; }
  }
  const product = productId ? PRODUCTS.find((item) => item.id === productId) : null;

  if (productId && !product) {
    history.replaceState({ dragonShopScrollY: 0 }, "", `${location.pathname}${location.search}#catalog`);
    showToast("Эта позиция больше не доступна в каталоге.");
  }

  const showDetail = Boolean(product);
  routeSections.forEach((section) => { section.hidden = showDetail; });
  byId("product-detail").hidden = !showDetail;
  if (showDetail) {
    renderProductDetail(product);
    document.title = `${product.name} — DragonShop`;
    tg?.BackButton?.show();
    window.scrollTo(0, 0);
    return;
  }

  document.title = APP_TITLE;
  tg?.BackButton?.hide();
  if (restoreScroll && typeof history.state?.dragonShopScrollY === "number") {
    requestAnimationFrame(() => window.scrollTo(0, history.state.dragonShopScrollY));
  }
}

function navigateToProduct(productId) {
  if (!PRODUCTS.some((product) => product.id === productId)) return;
  history.replaceState({ ...(history.state || {}), dragonShopScrollY: window.scrollY }, "", location.href);
  history.pushState({ dragonShopProduct: true }, "", `${location.pathname}${location.search}#product/${encodeURIComponent(productId)}`);
  renderRoute({ restoreScroll: false });
}

function backToCatalog() {
  if (history.state?.dragonShopProduct) {
    history.back();
    return;
  }
  history.replaceState({ dragonShopScrollY: 0 }, "", `${location.pathname}${location.search}#catalog`);
  renderRoute({ restoreScroll: false });
  window.scrollTo(0, 0);
}

byId("back-to-catalog").addEventListener("click", backToCatalog);
tg?.BackButton?.onClick(backToCatalog);
window.addEventListener("popstate", () => renderRoute());
window.addEventListener("hashchange", () => renderRoute());

async function startApp() {
  if (tg) {
    tg.ready();
    tg.expand();
    tg.setHeaderColor?.("#0c090b");
    tg.setBackgroundColor?.("#0c090b");
  }

  try {
    await loadCatalog();
    renderRoute();
    await enableAdminForOwner();
  } catch (error) {
    console.error("Could not load DragonShop catalog:", error);
    byId("product-grid").innerHTML = "";
    byId("filter-empty").hidden = false;
    byId("filter-empty").querySelector("p").textContent = error.message;
    renderCart();
  }
}

startApp();
