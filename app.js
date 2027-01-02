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
let activeDetailProductId = null;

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
      subtitle: "Skincare နှင့် Makeup မျိုးစုံ တစ်နေရာတည်းတွင် ဝယ်ယူရရှိနိုင်ပါပြီ"
    },
    {
      image: "https://images.unsplash.com/photo-1522335789203-aabd1fc54bc9?auto=format&fit=crop&w=1200&q=80",
      title: "🌸 အထူးပရိုမိုးရှင်း အစီအစဉ်",
      subtitle: "ပစ္စည်း ၂ မျိုးနှင့်အထက် ဝယ်ယူသူတိုင်းအတွက် လက်ဆောင်များ ပါဝင်ပါသည်"
    }
  ]
};

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.innerText = text;
}

function closeAllModals() {
  document.querySelectorAll(".modal-backdrop").forEach(m => m.classList.add("hidden"));
}

// --- Admin Login ---
function openLoginModal() {
  closeAllModals();
  document.getElementById("loginErrorMsg")?.classList.add("hidden");
  const input = document.getElementById("adminPasswordInput");
  if (input) input.value = "";
  document.getElementById("adminLoginModal")?.classList.remove("hidden");
  setTimeout(() => input?.focus(), 80);
}

function verifyAdminLogin() {
  const entered = (document.getElementById("adminPasswordInput")?.value || "").trim();
  const expected = String(shopSettings.adminPassword || "1234").trim();

  if (entered === expected) {
    isAdmin = true;
    closeAllModals();
    document.getElementById("adminControls")?.classList.remove("hidden");
    document.getElementById("floatingAddBtn")?.classList.remove("hidden");
    renderProducts();
  } else {
    document.getElementById("loginErrorMsg")?.classList.remove("hidden");
  }
}

function logoutAdmin() {
  isAdmin = false;
  document.getElementById("adminControls")?.classList.add("hidden");
  document.getElementById("floatingAddBtn")?.classList.add("hidden");
  resetProductForm();
  closeAllModals();
  renderProducts();
}

// --- Product Form Modal ---
function openProductFormModal(isEdit = false) {
  if (!isEdit) resetProductForm();
  closeAllModals();
  document.getElementById("productFormModal")?.classList.remove("hidden");
}

// --- Detail Modal ---
function openDetailModal(id) {
  const p = products.find(item => item.id === id);
  if (!p) return;
  activeDetailProductId = id;
  closeAllModals();

  const fallbackImg = "https://images.unsplash.com/photo-1571781926291-c477ebfd024b?auto=format&fit=crop&w=600&q=80";
  const imgEl = document.getElementById("detailImg");
  if (imgEl) {
    imgEl.src = p.image || fallbackImg;
    imgEl.alt = p.name || "";
    imgEl.onerror = () => { imgEl.src = fallbackImg; };
  }

  setText("detailCat", p.category || "Cosmetics");
  setText("detailName", p.name || "");
  setText("detailPrice", `${Number(p.price || 0).toLocaleString()} ကျပ်`);
  setText("detailDesc", p.description || "အရည်အသွေးကောင်း အလှကုန်ပစ္စည်း");

  const addBtn = document.getElementById("detailAddCartBtn");
  if (addBtn) {
    const isOut = p.stock === "out_of_stock";
    addBtn.disabled = isOut;
    addBtn.textContent = isOut ? "ပစ္စည်းပြတ်နေပါသည်" : "+ မှာယူရန် ခြင်းထဲထည့်မည်";
    addBtn.className = isOut
      ? "flex-1 py-2 rounded-xl bg-gray-200 text-gray-400 text-xs font-bold cursor-not-allowed"
      : "flex-1 py-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white text-xs font-bold";
  }

  document.getElementById("detailModal")?.classList.remove("hidden");
}

// --- UI Listeners ---
function setupUIListeners() {
  closeAllModals();

  // Backdrop click & Escape to close
  document.querySelectorAll(".modal-backdrop").forEach(backdrop => {
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) closeAllModals();
    });
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeAllModals();
    if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "a") {
      if (!isAdmin) openLoginModal();
    }
  });

  let logoTaps = 0, logoTimer = null;
  document.getElementById("secretLogoTrigger")?.addEventListener("click", () => {
    logoTaps++;
    clearTimeout(logoTimer);
    logoTimer = setTimeout(() => { logoTaps = 0; }, 2000);
    if (logoTaps >= 3) {
      logoTaps = 0;
      if (!isAdmin) openLoginModal();
    }
  });

  let footerTaps = 0, footerTimer = null;
  document.getElementById("secretFooterTrigger")?.addEventListener("click", () => {
    footerTaps++;
    clearTimeout(footerTimer);
    footerTimer = setTimeout(() => { footerTaps = 0; }, 2000);
    if (footerTaps >= 2) {
      footerTaps = 0;
      if (!isAdmin) openLoginModal();
    }
  });

  window.addEventListener("scroll", () => {
    document.getElementById("scrollTopBtn")?.classList.toggle("hidden", window.scrollY < 250);
  });

  document.getElementById("scrollTopBtn")?.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });

  document.getElementById("floatingAddBtn")?.addEventListener("click", () => openProductFormModal(false));
  document.getElementById("closeProductFormBtn")?.addEventListener("click", closeAllModals);
  document.getElementById("cancelEditBtn")?.addEventListener("click", closeAllModals);
  document.getElementById("productForm")?.addEventListener("submit", handleProductSubmit);

  document.getElementById("closeLoginBtn")?.addEventListener("click", closeAllModals);
  document.getElementById("verifyLoginBtn")?.addEventListener("click", verifyAdminLogin);
  document.getElementById("logoutAdminBtn")?.addEventListener("click", logoutAdmin);
  document.getElementById("adminPasswordInput")?.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      verifyAdminLogin();
    }
  });

  document.getElementById("closeDetailBtn")?.addEventListener("click", closeAllModals);
  document.getElementById("closeDetailBtn2")?.addEventListener("click", closeAllModals);
  document.getElementById("detailAddCartBtn")?.addEventListener("click", () => {
    if (activeDetailProductId) {
      addToCart(activeDetailProductId);
      closeAllModals();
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
  document.getElementById("closeSettingsBtn")?.addEventListener("click", closeAllModals);
  document.getElementById("cancelSettingsBtn")?.addEventListener("click", closeAllModals);
  document.getElementById("addSlideBtn")?.addEventListener("click", addPromoSlide);
  document.getElementById("saveSettingsBtn")?.addEventListener("click", saveShopSettings);

  document.getElementById("openCartBtn")?.addEventListener("click", () => {
    closeAllModals();
    document.getElementById("copySuccessText")?.classList.add("hidden");
    document.getElementById("orderPreviewBox")?.classList.add("hidden");
    updateCartUI();
    document.getElementById("cartModal")?.classList.remove("hidden");
  });

  document.getElementById("closeCartBtn")?.addEventListener("click", closeAllModals);

  document.getElementById("copyOrderBtn")?.addEventListener("click", () => copyOrderText(null));
  document.getElementById("sendViberOrderBtn")?.addEventListener("click", () => copyOrderText("viber"));
  document.getElementById("sendTelegramOrderBtn")?.addEventListener("click", () => copyOrderText("telegram"));

  // Event Delegation for Product Grid (never dies on re-render)
  const grid = document.getElementById("productGrid");
  grid?.addEventListener("click", (e) => {
    const detailEl = e.target.closest("[data-detail-id]");
    if (detailEl) return openDetailModal(detailEl.dataset.detailId);

    const addBtn = e.target.closest("[data-add-cart]");
    if (addBtn && !addBtn.disabled) return addToCart(addBtn.dataset.addCart);

    const editBtn = e.target.closest("[data-edit-id]");
    if (editBtn) return editProduct(editBtn.dataset.editId);

    const delBtn = e.target.closest("[data-delete-id]");
    if (delBtn) return deleteProduct(delBtn.dataset.deleteId);
  });

  renderContacts();
  renderSlider();
  renderProducts();
}

// --- Firebase Connection ---
async function connectFirebase() {
  try {
    const { initializeApp } = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js");
    const firestore = await import("https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js");

    fsOps = firestore;
    const app = initializeApp(firebaseConfig);
    db = firestore.getFirestore(app);
    SETTINGS_DOC = firestore.doc(db, "vi_cosmetics_settings", "general");

    firestore.onSnapshot(
      SETTINGS_DOC,
      (snap) => {
        setText("connectionStatus", "Connected ✅");
                if (snap.exists()) {
          const data = snap.data() || {};
          shopSettings = {
            ...shopSettings,
            ...data,
            slides: Array.isArray(data.slides) && data.slides.length > 0
              ? data.slides
              : shopSettings.slides
          };
        }

        renderContacts();
        renderSlider();
        if (isAdmin) renderAdminSlidesList();
      },
      (err) => {
        setText("connectionStatus", "Local Mode");
        console.warn("Settings error:", err.message);
      }
    );

    firestore.onSnapshot(
      firestore.collection(db, PRODUCTS_COL),
      (snapshot) => {
        document.getElementById("loadingState")?.classList.add("hidden");
        products = snapshot.docs.map(d => ({ id: d.id, ...d.data() }));
        renderProducts();
      },
      (err) => {
        document.getElementById("loadingState")?.classList.add("hidden");
        setText("connectionStatus", "Local Mode");
        console.warn("Products error:", err.message);
        renderProducts();
      }
    );
  } catch (err) {
    setText("connectionStatus", "Offline");
    document.getElementById("loadingState")?.classList.add("hidden");
    renderProducts();
  }
}

// --- Product CRUD ---
async function handleProductSubmit(e) {
  e.preventDefault();
  const id = document.getElementById("editProductId")?.value || "";
  const itemData = {
    name: (document.getElementById("pName")?.value || "").trim(),
    price: Number(document.getElementById("pPrice")?.value || 0),
    category: document.getElementById("pCategory")?.value || "Skincare",
    image: (document.getElementById("pImage")?.value || "").trim(),
    stock: document.getElementById("pStock")?.value || "in_stock",
    description: (document.getElementById("pDesc")?.value || "").trim()
  };

  if (db && fsOps) {
    try {
      const payload = { ...itemData, updatedAt: fsOps.serverTimestamp() };
      if (id && !id.startsWith("local_")) {
        await fsOps.updateDoc(fsOps.doc(db, PRODUCTS_COL, id), payload);
      } else {
        payload.createdAt = fsOps.serverTimestamp();
        await fsOps.addDoc(fsOps.collection(db, PRODUCTS_COL), payload);
      }
      resetProductForm();
      closeAllModals();
      return;
    } catch (err) {
      alert("Firestore သိမ်းဆည်းမရပါ: " + err.message);
    }
  }

  if (id) {
    const idx = products.findIndex(p => p.id === id);
    if (idx !== -1) products[idx] = { ...products[idx], ...itemData };
  } else {
    products.unshift({ id: "local_" + Date.now(), ...itemData });
  }
  resetProductForm();
  closeAllModals();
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
  setText("formHeading", "✏️ ပစ္စည်းပြင်ဆင်ရန်");
  setText("saveProductBtn", "ပြင်ဆင်မှု သိမ်းမည်");
  openProductFormModal(true);
}

async function deleteProduct(id) {
  if (!confirm("ဒီပစ္စည်းကို ဖျက်မှာ သေချာပါသလား?")) return;
  if (db && fsOps && !id.startsWith("local_")) {
    try {
      await fsOps.deleteDoc(fsOps.doc(db, PRODUCTS_COL, id));
      return;
    } catch (err) {
      alert("ဖျက်မရပါ: " + err.message);
    }
  }
  products = products.filter(p => p.id !== id);
  renderProducts();
}

function resetProductForm() {
  document.getElementById("productForm")?.reset();
  const editEl = document.getElementById("editProductId");
  if (editEl) editEl.value = "";
  setText("formHeading", "➕ ပစ္စည်းအသစ် ထည့်သွင်းရန်");
  setText("saveProductBtn", "သိမ်းဆည်းမည်");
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

  if (sort === "price_asc") filtered.sort((a, b) => Number(a.price || 0) - Number(b.price || 0));
  else if (sort === "price_desc") filtered.sort((a, b) => Number(b.price || 0) - Number(a.price || 0));

  document.getElementById("loadingState")?.classList.add("hidden");

  if (filtered.length === 0) {
    grid.innerHTML = `<div class="col-span-full text-center py-10 text-gray-400 text-xs bg-white rounded-xl border border-pink-100">ပစ္စည်းစာရင်း မရှိသေးပါ။browser ကိုRefreshပြန်လုပ်ပေးပါခင်ဗျာ</div>`;
    return;
  }

  const fallbackImg = "https://images.unsplash.com/photo-1571781926291-c477ebfd024b?auto=format&fit=crop&w=600&q=80";

  grid.innerHTML = filtered.map(p => {
    const imgUrl = p.image || fallbackImg;
    const isOut = p.stock === "out_of_stock";
    const safeName = escapeHtml(p.name || "");
    const safeCat = escapeHtml(p.category || "Cosmetics");
    const safeDesc = escapeHtml(p.description || "အရည်အသွေးကောင်း အလှကုန်ပစ္စည်း");

    return `
      <div class="bg-white rounded-xl border border-pink-100 overflow-hidden shadow hover:shadow-md transition flex flex-col">
        <div class="relative h-40 sm:h-48 bg-white shrink-0 cursor-pointer p-2" data-detail-id="${escapeHtml(p.id)}">
  <img src="${escapeHtml(imgUrl)}" alt="${safeName}" class="w-full h-full object-contain" onerror="this.src='${fallbackImg}'" />
          <span class="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-white/90 text-pink-700">${safeCat}</span>
          <span class="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold ${isOut ? 'bg-red-500 text-white' : 'bg-emerald-500 text-white'}">${isOut ? 'ကုန်' : 'ရှိ'}</span>
        </div>
        <div class="p-2.5 flex-1 flex flex-col justify-between gap-1.5">
          <div>
            <h3 class="font-bold text-gray-800 text-xs sm:text-sm truncate">${safeName}</h3>
            <p class="text-pink-600 font-extrabold text-xs sm:text-sm">${Number(p.price || 0).toLocaleString()} Ks</p>
            <p class="text-[10px] text-gray-500 truncate mt-0.5">${safeDesc}</p>
            <button type="button" data-detail-id="${escapeHtml(p.id)}" class="text-[10px] font-semibold text-pink-600 hover:underline mt-0.5">အသေးစိတ်ဖတ်ရန်</button>
          </div>
          <div class="space-y-1">
            <button type="button" ${isOut ? 'disabled' : ''} data-add-cart="${escapeHtml(p.id)}" class="w-full py-1.5 rounded-lg text-[10px] font-bold ${isOut ? 'bg-gray-200 text-gray-400 cursor-not-allowed' : 'bg-pink-600 hover:bg-pink-700 text-white'}">
              ${isOut ? 'ပစ္စည်းပြတ်' : '+ ခြင်းထဲထည့်'}
            </button>
            ${isAdmin ? `
              <div class="flex gap-1">
                <button type="button" data-edit-id="${escapeHtml(p.id)}" class="flex-1 py-1 rounded-md bg-amber-100 hover:bg-amber-200 text-amber-800 text-[10px] font-semibold">ပြင်</button>
                <button type="button" data-delete-id="${escapeHtml(p.id)}" class="flex-1 py-1 rounded-md bg-red-100 hover:bg-red-200 text-red-700 text-[10px] font-semibold">ဖျက်</button>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }).join("");
}

// --- Slider ---
 function renderSlider() {
  const slides = Array.isArray(shopSettings.slides) ? shopSettings.slides : [];
  const container = document.getElementById("sliderContainer");
  const dots = document.getElementById("sliderDots");
  if (!container || !dots) return;

  clearInterval(slideInterval);
  slideInterval = null;

  if (slides.length === 0) {
    container.innerHTML = `<div class="h-full flex items-center justify-center text-xs text-pink-100">ကြော်ငြာမရှိသေးပါ</div>`;
    dots.innerHTML = "";
    return;
  }

  if (currentSlide < 0 || currentSlide >= slides.length) currentSlide = 0;

  container.innerHTML = slides.map((s, idx) => {
    const active = idx === currentSlide;
    const imgSrc = escapeHtml(s.image || "");
    return `
      <div class="absolute inset-0 transition-opacity duration-500 ${active ? "opacity-100 z-0" : "opacity-0 pointer-events-none -z-10"}">
        ${imgSrc ? `<img src="${imgSrc}" alt="" class="w-full h-full object-cover opacity-45" onerror="this.style.display='none'" />` : ""}
                 <div class="absolute inset-0 bg-gradient-to-r from-black/75 via-black/45 to-transparent flex flex-col justify-center px-8 sm:px-12 py-2">
          <h2 class="text-xs sm:text-xl font-extrabold text-white max-w-lg leading-snug break-words">${escapeHtml(s.title || "")}</h2>
          <div class="desc-scroll text-[10px] sm:text-xs text-pink-100 mt-1 max-w-md max-h-14 sm:max-h-20 overflow-y-auto pr-1 leading-relaxed whitespace-pre-line">${escapeHtml(s.subtitle || "")}</div>
        </div>

      </div>
    `;
  }).join("");

  dots.innerHTML = slides.map((_, idx) => `
    <button type="button" data-slide-idx="${idx}" aria-label="Slide ${idx + 1}" class="h-1.5 rounded-full transition ${idx === currentSlide ? "bg-white w-4" : "bg-white/50 w-1.5"}"></button>
  `).join("");

  dots.querySelectorAll("[data-slide-idx]").forEach(dot => {
    dot.addEventListener("click", (e) => {
      e.stopPropagation();
      currentSlide = Number(dot.dataset.slideIdx);
      renderSlider();
    });
  });

   const sliderSection = container.closest("section") || container;
  if (!sliderSection.dataset.pauseBound) {
    sliderSection.dataset.pauseBound = "1";
    sliderSection.addEventListener("pointerenter", () => {
      window._sliderPaused = true;
      clearInterval(slideInterval);
      slideInterval = null;
    });
    sliderSection.addEventListener("pointerleave", () => {
      window._sliderPaused = false;
      startSlideTimer();
    });
    sliderSection.addEventListener("touchstart", () => {
      window._sliderPaused = true;
      clearInterval(slideInterval);
      slideInterval = null;
    }, { passive: true });
    sliderSection.addEventListener("touchend", () => {
      clearTimeout(window._slideResumeTimer);
      window._slideResumeTimer = setTimeout(() => {
        window._sliderPaused = false;
        startSlideTimer();
      }, 6000);
    }, { passive: true });
  }

  function startSlideTimer() {
    clearInterval(slideInterval);
    slideInterval = null;
    if (window._sliderPaused || slides.length <= 1) return;
    slideInterval = setInterval(() => {
      currentSlide = (currentSlide + 1) % slides.length;
      renderSlider();
    }, 5000);
  }

  startSlideTimer();
}


// --- Contacts ---
function buildContactHtml(compact = false) {
  const pad = compact ? "px-2 py-1 text-[10px] shrink-0" : "px-2.5 py-1.5 text-[11px]";
  let html = "";
  if (shopSettings.phone1) {
    const p1 = escapeHtml(shopSettings.phone1);
    html += `<a href="tel:${p1}" class="${pad} rounded-lg bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">📞 ${p1}</a>`;
  }
  if (shopSettings.phone2) {
    const p2 = escapeHtml(shopSettings.phone2);
    html += `<a href="tel:${p2}" class="${pad} rounded-lg bg-emerald-50 text-emerald-700 font-bold border border-emerald-200">📞 ${p2}</a>`;
  }
  if (shopSettings.viber) {
    const cleanViber = String(shopSettings.viber).replace(/[^0-9+]/g, "");
    html += `<a href="viber://chat?number=${encodeURIComponent(cleanViber)}" class="${pad} rounded-lg bg-purple-600 text-white font-bold">💬 Viber</a>`;
  }
  if (shopSettings.telegram) {
    const tgUser = String(shopSettings.telegram).replace(/^@/, "");
    html += `<a href="https://t.me/${encodeURIComponent(tgUser)}" target="_blank" class="${pad} rounded-lg bg-sky-500 text-white font-bold">✈️ Telegram</a>`;
  }
  return html;
}

function renderContacts() {
  const topBox = document.getElementById("topContactButtons");
  const footBox = document.getElementById("contactButtons");
  if (topBox) topBox.innerHTML = buildContactHtml(true);
  if (footBox) footBox.innerHTML = buildContactHtml(false);
}

// --- Settings Modal ---
function openSettingsModal() {
  closeAllModals();
  document.getElementById("setPhone1").value = shopSettings.phone1 || "";
  document.getElementById("setPhone2").value = shopSettings.phone2 || "";
  document.getElementById("setViber").value = shopSettings.viber || "";
  document.getElementById("setTelegram").value = shopSettings.telegram || "";
  document.getElementById("setNewPassword").value = "";
  renderAdminSlidesList();
  document.getElementById("shopSettingsModal")?.classList.remove("hidden");
}

function renderAdminSlidesList() {
  const list = document.getElementById("adminSlidesList");
  if (!list) return;
  const slides = shopSettings.slides || [];
  list.innerHTML = slides.map((s, idx) => `
    <div class="flex items-center justify-between bg-gray-50 px-2.5 py-1 rounded-lg border text-[11px]">
      <span class="truncate max-w-[200px] font-medium">${escapeHtml(s.title || 'ကြော်ငြာ ' + (idx + 1))}</span>
      <button type="button" data-remove-slide="${idx}" class="text-red-500 font-bold">ဖျက်</button>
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
  const image = (document.getElementById("newSlideImg")?.value || "").trim();
  const title = (document.getElementById("newSlideTitle")?.value || "").trim();
  const subtitle = (document.getElementById("newSlideSub")?.value || "").trim();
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
  const newPass = (document.getElementById("setNewPassword")?.value || "").trim();
  const updated = {
    ...shopSettings,
    phone1: (document.getElementById("setPhone1")?.value || "").trim(),
    phone2: (document.getElementById("setPhone2")?.value || "").trim(),
    viber: (document.getElementById("setViber")?.value || "").trim(),
    telegram: (document.getElementById("setTelegram")?.value || "").trim(),
    adminPassword: newPass ? newPass : shopSettings.adminPassword
  };
  shopSettings = updated;
  renderContacts();
  renderSlider();

  if (db && fsOps && SETTINGS_DOC) {
    try { await fsOps.setDoc(SETTINGS_DOC, updated); } catch (e) {
      alert("Firestore သိမ်းဆည်းမရပါ: " + e.message);
    }
  }
  closeAllModals();
  alert("ဆိုင်ဆက်တင်များ သိမ်းဆည်းပြီးပါပြီ!");
}

// --- Cart ---
function addToCart(id) {
  const p = products.find(item => item.id === id);
  if (!p) return;
  const existing = cart.find(c => c.id === id);
  if (existing) existing.qty += 1;
  else cart.push({ id: p.id, name: p.name, price: Number(p.price || 0), qty: 1 });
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
  setText("cartCountBadge", String(totalQty));
  setText("cartTotalAmount", totalAmount.toLocaleString() + " ကျပ်");

  const list = document.getElementById("cartItemsList");
  if (!list) return;
  if (cart.length === 0) {
    list.innerHTML = `<p class="text-center text-xs text-gray-400 py-4">ခြင်းတောင်းထဲတွင် ပစ္စည်းမရှိသေးပါ။</p>`;
    return;
  }
  list.innerHTML = cart.map(item => `
    <div class="flex items-center justify-between bg-pink-50/50 p-2 rounded-lg border border-pink-100 text-xs">
      <div class="min-w-0 pr-2">
        <p class="font-bold text-gray-800 truncate">${escapeHtml(item.name)}</p>
        <p class="text-pink-600 font-semibold">${(item.price * item.qty).toLocaleString()} Ks</p>
      </div>
      <div class="flex items-center gap-1.5 shrink-0">
        <button type="button" data-qty-minus="${escapeHtml(item.id)}" class="w-6 h-6 rounded bg-white border font-bold">-</button>
        <span class="font-bold w-4 text-center">${item.qty}</span>
        <button type="button" data-qty-plus="${escapeHtml(item.id)}" class="w-6 h-6 rounded bg-white border font-bold">+</button>
      </div>
    </div>
  `).join("");

  list.querySelectorAll("[data-qty-minus]").forEach(btn => btn.addEventListener("click", () => changeCartQty(btn.dataset.qtyMinus, -1)));
  list.querySelectorAll("[data-qty-plus]").forEach(btn => btn.addEventListener("click", () => changeCartQty(btn.dataset.qtyPlus, 1)));
}

function copyOrderText(targetApp = null) {
  if (cart.length === 0) return;
  const lines = cart.map((c, i) => `${i + 1}. ${c.name} x ${c.qty} = ${(c.price * c.qty).toLocaleString()} ကျပ်`);
  const total = cart.reduce((sum, item) => sum + (item.price * item.qty), 0);
  const msg = `🛍️ VI Cosmetics မှ အော်ဒါမှာယူလိုပါသည်:\n\n${lines.join("\n")}\n\nစုစုပေါင်း: ${total.toLocaleString()} ကျပ်`;

  const preview = document.getElementById("orderPreviewBox");
  if (preview) {
    preview.value = msg;
    preview.classList.remove("hidden");
  }

  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(msg).catch(() => {});
  }
  document.getElementById("copySuccessText")?.classList.remove("hidden");

  if (targetApp === "viber" && shopSettings.viber) {
    const cleanViber = String(shopSettings.viber).replace(/[^0-9+]/g, "");
    window.location.href = `viber://chat?number=${encodeURIComponent(cleanViber)}`;
  } else if (targetApp === "telegram" && shopSettings.telegram) {
    const tgUser = String(shopSettings.telegram).replace(/^@/, "");
    window.open(`https://t.me/${encodeURIComponent(tgUser)}`, "_blank");
  }
}

document.addEventListener("DOMContentLoaded", () => {
  setupUIListeners();
  connectFirebase();
});
