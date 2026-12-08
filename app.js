const firebaseConfig = {
  apiKey: "AIzaSyAdbH8Vx3QImcN2D-hytH9ncqJi4kd6P20",
  authDomain: "burmese-chat-bot.firebaseapp.com",
  projectId: "burmese-chat-bot",
  storageBucket: "burmese-chat-bot.firebasestorage.app",
  messagingSenderId: "551323690283",
  appId: "1:551323690283:web:d432b1b652fa9c9fcf916e",
  measurementId: "G-XQ2D6KHTCJ"
};

const PRODUCTS_COL = "vi_cosmetics_products";

let db = null;
let fsOps = null;
let SETTINGS_DOC = null;

let products = [];
let selectedCategory = "ALL";
let isAdmin = false;
let cart = [];
let currentSlide = 0;
let slideInterval = null;

let shopSettings = {
  adminPassword: "1234",
  phone1: "09123456789",
  phone2: "09987654321",
  viber: "+959123456789",
  telegram: "vicosmetics",
  slides: [
    {
      image: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?auto=format&fit=crop&w=1200&q=80",
      title: "✨ VI Cosmetics မှ ကြိုဆိုပါသည်",
      subtitle: "အရည်အသွေးစစ်မှန်သော Skincare နှင့် Makeup မျိုးစုံကို တစ်နေရာတည်းတွင် ဝယ်ယူရရှိနိုင်ပါပြီ"
    },
    {
      image: "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=1200&q=80",
      title: "🌸 အထူးပရိုမိုးရှင်း အစီအစဉ်",
      subtitle: "ပစ္စည်း ၂ မျိုးနှင့်အထက် ဝယ်ယူသူတိုင်းအတွက် အထူးလက်ဆောင်များ ပါဝင်ပါသည်"
    }
  ]
};

// --- Modal & Login Controls (Works immediately on any device/browser) ---
function openLoginModal() {
  const modal = document.getElementById("adminLoginModal");
  const errMsg = document.getElementById("loginErrorMsg");
  const passInput = document.getElementById("adminPasswordInput");
  if (!modal) return;
  errMsg.classList.add("hidden");
  passInput.value = "";
  modal.classList.remove("hidden");
  setTimeout(() => passInput.focus(), 80);
}

function closeLoginModal() {
  document.getElementById("adminLoginModal")?.classList.add("hidden");
}

function verifyAdminLogin() {
  const passInput = document.getElementById("adminPasswordInput");
  const errMsg = document.getElementById("loginErrorMsg");
  const entered = (passInput?.value || "").trim();
  const expected = String(shopSettings.adminPassword || "1234").trim();

  if (entered === expected) {
    isAdmin = true;
    closeLoginModal();
    document.getElementById("adminControls")?.classList.remove("hidden");
    document.getElementById("adminProductFormSection")?.classList.remove("hidden");
    renderProducts();
  } else {
    errMsg?.classList.remove("hidden");
  }
}

function logoutAdmin() {
  isAdmin = false;
  document.getElementById("adminControls")?.classList.add("hidden");
  document.getElementById("adminProductFormSection")?.classList.add("hidden");
  resetProductForm();
  renderProducts();
}

function setupUIListeners() {
  // Tap 3 times on Logo/Title
  let logoTaps = 0;
  let logoTimer = null;
  document.getElementById("secretLogoTrigger")?.addEventListener("click", () => {
    logoTaps++;
    clearTimeout(logoTimer);
    logoTimer = setTimeout(() => { logoTaps = 0; }, 2000);
    if (logoTaps >= 3) {
      logoTaps = 0;
      if (!isAdmin) openLoginModal();
    }
  });

  // Tap 2 times on Footer copyright
  let footerTaps = 0;
  let footerTimer = null;
  document.getElementById("secretFooterTrigger")?.addEventListener("click", () => {
    footerTaps++;
    clearTimeout(footerTimer);
    footerTimer = setTimeout(() => { footerTaps = 0; }, 2000);
    if (footerTaps >= 2) {
      footerTaps = 0;
      if (!isAdmin) openLoginModal();
    }
  });

  // Shortcut: Ctrl + Shift + A
  document.addEventListener("keydown", (e) => {
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "a") {
      if (!isAdmin) openLoginModal();
    }
  });

  document.getElementById("closeLoginBtn")?.addEventListener("click", closeLoginModal);
  document.getElementById("verifyLoginBtn")?.addEventListener("click", verifyAdminLogin);
  document.getElementById("logoutAdminBtn")?.addEventListener("click", logoutAdmin);
  document.getElementById("adminPasswordInput")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      verifyAdminLogin();
    }
  });

  document.getElementById("searchInput")?.addEventListener("input", renderProducts);
  document.getElementById("sortSelect")?.addEventListener("change", renderProducts);

  document.querySelectorAll(".cat-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      selectedCategory = btn.dataset.cat;
      document.querySelectorAll(".cat-btn").forEach(b => {
        b.className = b.dataset.cat === selectedCategory ? "cat-btn active-cat" : "cat-btn default-cat";
      });
      renderProducts();
    });
  });

  document.getElementById("nextSlideBtn")?.addEventListener("click", () => {
    const len = (shopSettings.slides || []).length;
    if (!len) return;
    currentSlide = (currentSlide + 1) % len;
    renderSlider();
  });

  document.getElementById("prevSlideBtn")?.addEventListener("click", () => {
    const len = (shopSettings.slides || []).length;
    if (!len) return;
    currentSlide = (currentSlide - 1 + len) % len;
    renderSlider();
  });

  document.getElementById("openSettingsBtn")?.addEventListener("click", openSettingsModal);
  document.getElementById("closeSettingsBtn")?.addEventListener("click", closeSettingsModal);
  document.getElementById("cancelSettingsBtn")?.addEventListener("click", closeSettingsModal);
  document.getElementById("addSlideBtn")?.addEventListener("click", addPromoSlide);
  document.getElementById("saveSettingsBtn")?.addEventListener("click", saveShopSettings);

  document.getElementById("openCartBtn")?.addEventListener("click", () => {
    document.getElementById("copySuccessText")?.classList.add("hidden");
    updateCartUI();
    document.getElementById("cartModal")?.classList.remove("hidden");
  });

  document.getElementById("closeCartBtn")?.addEventListener("click", () => {
    document.getElementById("cartModal")?.classList.add("hidden");
  });

  document.getElementById("copyOrderBtn")?.addEventListener("click", copyOrderText);
  document.getElementById("cancelEditBtn")?.addEventListener("click", resetProductForm);
  document.getElementById("productForm")?.addEventListener("submit", handleProductSubmit);

  renderContacts();
  renderSlider();
  renderProducts();
}

// --- Connect Firebase Dynamically (Non-blocking) ---
async function connectFirebase() {
  try {
    const { initializeApp } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js");
    const firestore = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");

    fsOps = firestore;
    const app = initializeApp(firebaseConfig);
    db = firestore.getFirestore(app);
    SETTINGS_DOC = firestore.doc(db, "vi_cosmetics_settings", "general");

    firestore.onSnapshot(SETTINGS_DOC, async (snap) => {
      const statusEl = document.getElementById("connectionStatus");
      if (statusEl) statusEl.innerText = "Firebase Connected ✅";
      if (snap.exists()) {
        shopSettings = { ...shopSettings, ...snap.data() };
      } else {
        try {
          await firestore.setDoc(SETTINGS_DOC, shopSettings);
        } catch (e) {
          console.warn("Settings init:", e.message);
        }
      }
      renderContacts();
      renderSlider();
      if (isAdmin) renderAdminSlidesList();
    }, (err) => {
      const statusEl = document.getElementById("connectionStatus");
      if (statusEl) statusEl.innerText = "Offline Mode";
      console.warn("Settings snapshot error:", err.message);
    });

    firestore.onSnapshot(firestore.collection(db, PRODUCTS_COL), (snapshot) => {
      document.getElementById("loadingState")?.classList.add("hidden");
      products = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
      renderProducts();
    }, (err) => {
      const loadingEl = document.getElementById("loadingState");
      if (loadingEl) loadingEl.innerText = "ပစ္စည်းစာရင်း မရှိသေးပါ";
      console.warn("Products snapshot error:", err.message);
    });
  } catch (err) {
    const statusEl = document.getElementById("connectionStatus");
    if (statusEl) statusEl.innerText = "Local Preview Mode";
    const loadingEl = document.getElementById("loadingState");
    if (loadingEl) loadingEl.innerText = "ပစ္စည်းစာရင်း မရှိသေးပါ";
    console.warn("Firebase connection fallback:", err);
  }
}

// --- Product CRUD ---
async function handleProductSubmit(e) {
  e.preventDefault();
  const id = document.getElementById("editProductId").value;
  const itemData = {
    name: document.getElementById("pName").value.trim(),
    price: Number(document.getElementById("pPrice").value),
    category: document.getElementById("pCategory").value,
    image: document.getElementById("pImage").value.trim(),
    stock: document.getElementById("pStock").value,
    description: document.getElementById("pDesc").value.trim()
  };

  if (db && fsOps) {
    try {
      itemData.updatedAt = fsOps.serverTimestamp();
      if (id) {
        await fsOps.updateDoc(fsOps.doc(db, PRODUCTS_COL, id), itemData);
      } else {
        itemData.createdAt = fsOps.serverTimestamp();
        await fsOps.addDoc(fsOps.collection(db, PRODUCTS_COL), itemData);
      }
      resetProductForm();
      return;
    } catch (err) {
      alert("Database သိမ်းဆည်းမရပါ: " + err.message);
      return;
    }
  }

  // Fallback local update if offline
  if (id) {
    const idx = products.findIndex(p => p.id === id);
    if (idx !== -1) products[idx] = { ...products[idx], ...itemData };
  } else {
    products.unshift({ id: "local_" + Date.now(), ...itemData });
  }
  resetProductForm();
  renderProducts();
}

function editProduct(id) {
  const p = products.find(item => item.id === id);
  if (!p) return;
  document.getElementById("editProductId").value = p.id;
  document.getElementById("pName").value = p.name || "";
  document.getElementById("pPrice").value = p.price || 0;
  document.getElementById("pCategory").value = p.category || "Skincare";
  document.getElementById("pImage").value = p.image || "";
  document.getElementById("pStock").value = p.stock || "in_stock";
  document.getElementById("pDesc").value = p.description || "";
  document.getElementById("formHeading").innerText = "✏️ ပစ္စည်းအချက်အလက် ပြင်ဆင်ရန်";
  document.getElementById("saveProductBtn").innerText = "ပြင်ဆင်မှု သိမ်းမည်";
  document.getElementById("cancelEditBtn").classList.remove("hidden");
  document.getElementById("adminProductFormSection").scrollIntoView({ behavior: "smooth" });
}

async function deleteProduct(id) {
  if (!confirm("ဒီပစ္စည်းကို ဖျက်မှာ သေချာပါသလား?")) return;
  if (db && fsOps && !id.startsWith("local_")) {
    await fsOps.deleteDoc(fsOps.doc(db, PRODUCTS_COL, id));
  } else {
    products = products.filter(p => p.id !== id);
    renderProducts();
  }
}

function resetProductForm() {
  document.getElementById("productForm")?.reset();
  const editIdEl = document.getElementById("editProductId");
  if (editIdEl) editIdEl.value = "";
  const headingEl = document.getElementById("formHeading");
  if (headingEl) headingEl.innerText = "➕ ပစ္စည်းအသစ် ထည့်သွင်းရန်";
  const saveBtn = document.getElementById("saveProductBtn");
  if (saveBtn) saveBtn.innerText = "သိမ်းဆည်းမည်";
  document.getElementById("cancelEditBtn")?.classList.add("hidden");
}

// --- Render Products ---
function renderProducts() {
  const grid = document.getElementById("productGrid");
  if (!grid) return;

  const q = (document.getElementById("searchInput")?.value || "").toLowerCase();
  const sort = document.getElementById("sortSelect")?.value || "newest";

  let filtered = products.filter(p => {
    const matchCat = selectedCategory === "ALL" || p.category === selectedCategory;
    const matchSearch = (p.name || "").toLowerCase().includes(q) || (p.description || "").toLowerCase().includes(q);
    return matchCat && matchSearch;
  });

  if (sort === "price_asc") filtered.sort((a, b) => a.price - b.price);
  else if (sort === "price_desc") filtered.sort((a, b) => b.price - a.price);

  if (filtered.length === 0) {
    document.getElementById("loadingState")?.classList.add("hidden");
    grid.innerHTML = `<div class="col-span-full text-center py-12 text-gray-400 text-sm bg-white rounded-2xl border border-pink-100">ပစ္စည်းစာရင်း မရှိသေးပါ။ (Logo ကို ၃ ချက်နှိပ်ပြီး Admin ဝင်ကာ ပစ္စည်းထည့်နိုင်ပါသည်)</div>`;
    return;
  }

  document.getElementById("loadingState")?.classList.add("hidden");
  const fallbackImg = "https://images.unsplash.com/photo-1571781926291-c477ebfd024b?auto=format&fit=crop&w=600&q=80";

  grid.innerHTML = filtered.map(p => {
    const imgUrl = p.image || fallbackImg;
    const isOut = p.stock === "out_of_stock";
    return `
      <div class="bg-white rounded-2xl border border-pink-100 overflow-hidden shadow-sm hover:shadow-md transition flex flex-col">
        <div class="relative h-48 bg-pink-50">
          <img src="${imgUrl}" alt="${p.name}" class="w-full h-full object-cover" onerror="this.src='${fallbackImg}'" />
          <span class="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-white/90 text-pink-700 shadow-xs">
            ${p.category || "Cosmetics"}
          </span>
          <span class="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${isOut ? 'bg-red-500 text-white' : 'bg-emerald-500 text-white'}">
            ${isOut ? 'ပစ္စည်းကုန်' : 'Instock'}
          </span>
        </div>
        <div class="p-4 flex-1 flex flex-col justify-between space-y-3">
          <div>
            <h3 class="font-bold text-gray-800 text-base">${p.name}</h3>
            <p class="text-pink-600 font-extrabold text-lg mt-0.5">${Number(p.price).toLocaleString()} ကျပ်</p>
            <p class="text-xs text-gray-500 mt-1.5 line-clamp-2">${p.description || "အရည်အသွေးကောင်း အလှကုန်ပစ္စည်း"}</p>
          </div>
          <div class="pt-2 space-y-2">
            <button type="button" ${isOut ? 'disabled' : ''} data-add-cart="${p.id}" class="w-full py-2 rounded-xl text-xs font-bold transition ${isOut ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-pink-600 hover:bg-pink-700 text-white'}">
              ${isOut ? 'ပစ္စည်းပြတ်နေပါသည်' : '+ မှာယူရန် ခြင်းထဲထည့်မည်'}
            </button>
            ${isAdmin ? `
              <div class="flex gap-2 pt-1">
                <button type="button" data-edit-id="${p.id}" class="flex-1 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs font-semibold">✏️ ပြင်မည်</button>
                <button type="button" data-delete-id="${p.id}" class="flex-1 py-1.5 rounded-lg bg-red-100 hover:bg-red-200 text-red-700 text-xs font-semibold">🗑️ ဖျက်မည်</button>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }).join("");

  grid.querySelectorAll("[data-add-cart]").forEach(btn => {
    btn.addEventListener("click", () => addToCart(btn.dataset.addCart));
  });
  grid.querySelectorAll("[data-edit-id]").forEach(btn => {
    btn.addEventListener("click", () => editProduct(btn.dataset.editId));
  });
  grid.querySelectorAll("[data-delete-id]").forEach(btn => {
    btn.addEventListener("click", () => deleteProduct(btn.dataset.deleteId));
  });
}

// --- Slider ---
function renderSlider() {
  const slides = shopSettings.slides || [];
  const container = document.getElementById("sliderContainer");
  const dots = document.getElementById("sliderDots");
  if (!container || !dots || slides.length === 0) return;

  if (currentSlide >= slides.length) currentSlide = 0;

  container.innerHTML = slides.map((s, idx) => `
    <div class="absolute inset-0 transition-opacity duration-700 ${idx === currentSlide ? 'opacity-100' : 'opacity-0 pointer-events-none'}">
      <img src="${s.image}" class="w-full h-full object-cover opacity-45" />
      <div class="absolute inset-0 bg-gradient-to-r from-black/70 via-black/40 to-transparent flex flex-col justify-center px-8 sm:px-14">
        <h2 class="text-lg sm:text-2xl font-extrabold text-white max-w-xl">${s.title || ''}</h2>
        <p class="text-xs sm:text-sm text-pink-100 mt-1.5 max-w-lg">${s.subtitle || ''}</p>
      </div>
    </div>
  `).join("");

  dots.innerHTML = slides.map((_, idx) => `
    <button type="button" data-slide-idx="${idx}" class="w-2 h-2 rounded-full transition ${idx === currentSlide ? 'bg-white w-5' : 'bg-white/50'}"></button>
  `).join("");

  dots.querySelectorAll("[data-slide-idx]").forEach(dot => {
    dot.addEventListener("click", () => {
      currentSlide = Number(dot.dataset.slideIdx);
      renderSlider();
    });
  });

  clearInterval(slideInterval);
  slideInterval = setInterval(() => {
    currentSlide = (currentSlide + 1) % slides.length;
    renderSlider();
  }, 4000);
}

// --- Contacts ---
function renderContacts() {
  const box = document.getElementById("contactButtons");
  if (!box) return;
  let html = "";
  if (shopSettings.phone1) {
    html += `<a href="tel:${shopSettings.phone1}" class="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold border border-emerald-200">📞 ${shopSettings.phone1}</a>`;
  }
  if (shopSettings.phone2) {
    html += `<a href="tel:${shopSettings.phone2}" class="px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold border border-emerald-200">📞 ${shopSettings.phone2}</a>`;
  }
  if (shopSettings.viber) {
    const cleanViber = shopSettings.viber.replace(/[^0-9+]/g, "");
    html += `<a href="viber://chat?number=${encodeURIComponent(cleanViber)}" class="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold">💬 Viber (${shopSettings.viber})</a>`;
  }
  if (shopSettings.telegram) {
    const tgUser = shopSettings.telegram.replace("@", "");
    html += `<a href="https://t.me/${tgUser}" target="_blank" class="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold">✈️ Telegram (@${tgUser})</a>`;
  }
  box.innerHTML = html;
}

// --- Settings Modal ---
function openSettingsModal() {
  document.getElementById("setPhone1").value = shopSettings.phone1 || "";
  document.getElementById("setPhone2").value = shopSettings.phone2 || "";
  document.getElementById("setViber").value = shopSettings.viber || "";
  document.getElementById("setTelegram").value = shopSettings.telegram || "";
  document.getElementById("setNewPassword").value = "";
  renderAdminSlidesList();
  document.getElementById("shopSettingsModal")?.classList.remove("hidden");
}

function closeSettingsModal() {
  document.getElementById("shopSettingsModal")?.classList.add("hidden");
}

function renderAdminSlidesList() {
  const list = document.getElementById("adminSlidesList");
  if (!list) return;
  const slides = shopSettings.slides || [];
  list.innerHTML = slides.map((s, idx) => `
    <div class="flex items-center justify-between bg-gray-50 px-3 py-1.5 rounded-lg border text-xs">
      <span class="truncate max-w-[240px] font-medium">${s.title || 'ကြော်ငြာ ' + (idx + 1)}</span>
      <button type="button" data-remove-slide="${idx}" class="text-red-500 hover:text-red-700 font-bold">ဖျက်မည်</button>
    </div>
  `).join("");

  list.querySelectorAll("[data-remove-slide]").forEach(btn => {
    btn.addEventListener("click", () => {
      shopSettings.slides.splice(Number(btn.dataset.removeSlide), 1);
      renderAdminSlidesList();
    });
  });
}

function addPromoSlide() {
  const image = document.getElementById("newSlideImg").value.trim();
  const title = document.getElementById("newSlideTitle").value.trim();
  const subtitle = document.getElementById("newSlideSub").value.trim();
  if (!image || !title) {
    alert("ပုံ Link နှင့် ကြော်ငြာခေါင်းစဉ် ထည့်သွင်းပါ");
    return;
  }
  shopSettings.slides = [...(shopSettings.slides || []), { image, title, subtitle }];
  document.getElementById("newSlideImg").value = "";
  document.getElementById("newSlideTitle").value = "";
  document.getElementById("newSlideSub").value = "";
  renderAdminSlidesList();
}

async function saveShopSettings() {
  const newPass = document.getElementById("setNewPassword").value.trim();
  const updated = {
    ...shopSettings,
    phone1: document.getElementById("setPhone1").value.trim(),
    phone2: document.getElementById("setPhone2").value.trim(),
    viber: document.getElementById("setViber").value.trim(),
    telegram: document.getElementById("setTelegram").value.trim(),
    adminPassword: newPass ? newPass : shopSettings.adminPassword
  };
  shopSettings = updated;
  renderContacts();
  renderSlider();

  if (db && fsOps && SETTINGS_DOC) {
    try {
      await fsOps.setDoc(SETTINGS_DOC, updated);
    } catch (e) {
      alert("Firestore တွင် သိမ်းဆည်းရာတွင် သတိပြုရန်: " + e.message);
    }
  }
  closeSettingsModal();
  alert("ဆိုင်ဆက်တင်များ သိမ်းဆည်းပြီးပါပြီ!");
}

// --- Cart ---
function addToCart(id) {
  const p = products.find(item => item.id === id);
  if (!p) return;
  const existing = cart.find(c => c.id === id);
  if (existing) existing.qty += 1;
  else cart.push({ id: p.id, name: p.name, price: Number(p.price), qty: 1 });
  updateCartUI();
}

function changeCartQty(id, delta) {
  const idx = cart.findIndex(c => c.id === id);
  if (idx === -1) return;
  cart[idx].qty += delta;
  if (cart[idx].qty <= 0) cart.splice(idx, 1);
  updateCartUI();
}

function updateCartUI() {
  const totalQty = cart.reduce((sum, item) => sum + item.qty, 0);
  const totalAmount = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
  document.getElementById("cartCountBadge").innerText = totalQty;
  document.getElementById("cartTotalAmount").innerText = totalAmount.toLocaleString() + " ကျပ်";

  const list = document.getElementById("cartItemsList");
  if (!list) return;
  if (cart.length === 0) {
    list.innerHTML = `<p class="text-center text-xs text-gray-400 py-6">ခြင်းတောင်းထဲတွင် ပစ္စည်းမရှိသေးပါ။</p>`;
    return;
  }
  list.innerHTML = cart.map(item => `
    <div class="flex items-center justify-between bg-pink-50/50 p-2.5 rounded-xl border border-pink-100 text-xs">
      <div>
        <p class="font-bold text-gray-800">${item.name}</p>
        <p class="text-pink-600 font-semibold">${(item.price * item.qty).toLocaleString()} ကျပ်</p>
      </div>
      <div class="flex items-center gap-2">
        <button type="button" data-qty-minus="${item.id}" class="w-6 h-6 rounded-lg bg-white border font-bold">-</button>
        <span class="font-bold">${item.qty}</span>
        <button type="button" data-qty-plus="${item.id}" class="w-6 h-6 rounded-lg bg-white border font-bold">+</button>
      </div>
    </div>
  `).join("");

  list.querySelectorAll("[data-qty-minus]").forEach(btn => {
    btn.addEventListener("click", () => changeCartQty(btn.dataset.qtyMinus, -1));
  });
  list.querySelectorAll("[data-qty-plus]").forEach(btn => {
    btn.addEventListener("click", () => changeCartQty(btn.dataset.qtyPlus, 1));
  });
}

function copyOrderText() {
  if (cart.length === 0) return;
  const lines = cart.map((c, i) => `${i + 1}. ${c.name} x ${c.qty} = ${(c.price * c.qty).toLocaleString()} ကျပ်`);
  const total = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
  const msg = `🛍️ VI Cosmetics မှ အော်ဒါမှာယူလိုပါသည်:\n\n${lines.join("\n")}\n\nစုစုပေါင်း: ${total.toLocaleString()} ကျပ်`;
  navigator.clipboard.writeText(msg);
  document.getElementById("copySuccessText")?.classList.remove("hidden");
}

// Initialize immediately
setupUIListeners();
connectFirebase();