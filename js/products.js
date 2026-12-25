// ========= تحميل المنتجات من قاعدة البيانات ==========
async function loadProductsFromDB() {
    // الترتيب حسب sort_order (المؤسس يحدده يدوياً) ثم الأحدث كخيار ثاني
    const { data, error } = await supabaseClient.from('products')
        .select('*')
        .neq('status', 'deleted')
        .order('sort_order', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false });
    if (error) {
        console.error(error);
        // fallback: لو sort_order مش موجود في قاعدة البيانات بعد
        const fb = await supabaseClient.from('products').select('*').neq('status','deleted').order('created_at', { ascending: false });
        if (fb.error) { console.error(fb.error); return []; }
        appState.products = fb.data;
        try {
            if (typeof loadFeaturedProducts === 'function') loadFeaturedProducts();
            if (typeof loadMarketProducts === 'function') loadMarketProducts();
        } catch (e) { console.warn('render products error:', e); }
        return fb.data;
    }
    appState.products = data;
    // إعادة عرض المنتجات بعد وصولها من قاعدة البيانات
    // (لأن التحميل بيحصل في الخلفية بعد ظهور الشاشة)
    try {
        if (typeof loadFeaturedProducts === 'function') loadFeaturedProducts();
        if (typeof loadMarketProducts === 'function') loadMarketProducts();
    } catch (e) { console.warn('render products error:', e); }
    return data;
}

// ========== عرض المنتجات المميزة في الصفحة الرئيسية ==========
function loadFeaturedProducts() {
    const container = document.getElementById('featuredProducts');
    if (!container) return;
    container.innerHTML = '';
    appState.products.filter(p => (p.status || 'published') !== 'draft').slice(0,4).forEach(p => container.appendChild(createProductCard(p)));
}

// ========== تصنيفات ومطابقة الأقسام ==========
let currentMarketCategory = 'all';

function getCategoryNameByKey(key) {
    const names = {
        'electronics': 'إلكترونيات وأجهزة',
        'fashion': 'أزياء وموضة',
        'home': 'منزل وديكور',
        'food': 'أطعمة ومأكولات',
        'beauty': 'جمال وعناية',
        'sports': 'رياضة ولياقة'
    };
    return names[key] || key;
}

// ========== فتح قسم وتصفح منتجاته ==========
async function openCategory(categoryKey, categoryTitle) {
    const title = categoryTitle || getCategoryNameByKey(categoryKey);
    showScreen('categoryProductsScreen');
    const titleEl = document.getElementById('categoryScreenTitle');
    if (titleEl) titleEl.textContent = title;
    await loadCategoryProducts(categoryKey, 'categoryProductsGrid', title);
}

// ========== تحميل المنتجات لأي قسم مخصص ==========
async function loadCategoryProducts(categoryKey, containerId, categoryTitle) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = '<div style="grid-column:1/-1; text-align:center; padding:30px;"><div class="loading-spinner"></div><p style="margin-top:10px; color:var(--brown-mid);">جاري تحميل المنتجات...</p></div>';

    // التأكد من تحميل المنتجات إن لم تكن محملة بعد
    if (!appState.products || appState.products.length === 0) {
        await loadProductsFromDB();
    }

    container.innerHTML = '';
    const catKey = (categoryKey || '').toLowerCase().trim();

    const categoryKeywords = {
        'electronics': ['electronics', 'إلكترونيات', 'الكترونيات', 'هواتف', 'أجهزة', 'اجهزة', 'لابتوب', 'موبايل', 'سماعات', 'شاشات'],
        'fashion': ['fashion', 'أزياء', 'ازياء', 'ملابس', 'أحذية', 'احذية', 'إكسسوارات', 'اكسسوارات', 'شنط', 'فستان', 'قميص'],
        'home': ['home', 'منزل', 'أثاث', 'اثاث', 'ديكور', 'مطبخ', 'مفروشات', 'سجاد', 'غرف'],
        'food': ['food', 'أطعمة', 'اطعمة', 'طعام', 'مأكولات', 'ماكولات', 'حلويات', 'مشروبات', 'وجبات', 'اكل'],
        'beauty': ['beauty', 'جمال', 'عناية', 'جمال وعناية', 'عطور', 'مكياج', 'تجميل', 'بشرة', 'مستحضرات'],
        'sports': ['sports', 'رياضة', 'لياقة', 'رياضية', 'معدات', 'جيم', 'تمارين']
    };

    const targetKeywords = categoryKeywords[catKey] || [catKey];

    const matchedProducts = (appState.products || []).filter(p => {
        const prodCat = (p.category || '').toLowerCase().trim();
        const prodName = (p.name || '').toLowerCase().trim();
        const prodDesc = (p.description || '').toLowerCase().trim();

        return targetKeywords.some(kw => {
            const k = kw.toLowerCase();
            return prodCat === k || prodCat.includes(k) || prodName.includes(k) || prodDesc.includes(k);
        });
    });

    if (matchedProducts.length === 0) {
        const displayTitle = categoryTitle || getCategoryNameByKey(categoryKey);
        container.innerHTML = `
            <div class="empty-category-state" style="grid-column: 1 / -1; text-align: center; padding: 45px 20px; background: rgba(255,255,255,0.85); border-radius: 20px; border: 1.5px dashed var(--gold); margin: 20px auto; max-width: 500px;">
                <div style="font-size: 3.5rem; margin-bottom: 12px; color: var(--gold);">🛍️</div>
                <h3 style="color: var(--blue-royal); margin-bottom: 8px; font-weight: 800; font-size: 1.25rem;">لا توجد منتجات في قسم "${escapeHTML(displayTitle)}" حالياً</h3>
                <p style="color: var(--brown-mid); font-size: 0.95rem; margin-bottom: 22px; line-height: 1.6;">جاري إضافة منتجات جديدة ومميزة لهذا القسم قريباً. يمكنك تصفح باقي الأقسام في المتجر!</p>
                <button class="action-btn" onclick="showScreen('marketScreen')" style="display: inline-flex; flex-direction: row; align-items: center; justify-content: center; gap: 8px; padding: 10px 24px; margin: 0 auto; width: auto; font-weight: 800; color: var(--blue-royal); background: var(--gold); border: none; border-radius: 25px; cursor: pointer;">
                    <i class="fas fa-store"></i> <span>تصفح كل المنتجات</span>
                </button>
            </div>
        `;
    } else {
        matchedProducts.forEach(p => container.appendChild(createProductCard(p)));
    }
}

// ========== عرض منتجات المتجر وفلترتها ==========
function loadMarketProducts() {
    applyMarketFilters();

    // ربط حدث البحث في حقل الإدخال (مرة واحدة فقط لتجنب تكرار المستمعين)
    const searchInput = document.getElementById('marketSearchInput');
    if (searchInput && !searchInput._searchListenerAttached) {
        searchInput.addEventListener('input', function() {
            applyMarketFilters();
        });
        searchInput._searchListenerAttached = true;
    }
}

function filterMarketByCategory(category, btnElement) {
    currentMarketCategory = category;

    // تحديث مظهر الشرائح (Chips)
    document.querySelectorAll('.market-categories-bar .filter-chip').forEach(btn => {
        btn.classList.remove('active');
        btn.style.background = 'var(--sand)';
        btn.style.color = 'var(--brown-dark)';
    });
    if (btnElement) {
        btnElement.classList.add('active');
        btnElement.style.background = 'var(--blue-royal)';
        btnElement.style.color = 'var(--gold)';
    }

    applyMarketFilters();
}

function applyMarketFilters() {
    const container = document.getElementById('marketProducts');
    if (!container) return;
    container.innerHTML = '';

    const searchInput = document.getElementById('marketSearchInput');
    const searchTerm = searchInput ? searchInput.value.toLowerCase().trim() : '';
    const clearBtn = document.getElementById('clearSearch');
    if (clearBtn) clearBtn.style.display = searchTerm ? 'block' : 'none';

    const categoryKeywords = {
        'electronics': ['electronics', 'إلكترونيات', 'الكترونيات', 'هواتف', 'أجهزة', 'اجهزة', 'لابتوب', 'موبايل', 'سماعات', 'شاشات'],
        'fashion': ['fashion', 'أزياء', 'ازياء', 'ملابس', 'أحذية', 'احذية', 'إكسسوارات', 'اكسسوارات', 'شنط', 'فستان', 'قميص'],
        'home': ['home', 'منزل', 'أثاث', 'اثاث', 'ديكور', 'مطبخ', 'مفروشات', 'سجاد', 'غرف'],
        'food': ['food', 'أطعمة', 'اطعمة', 'طعام', 'مأكولات', 'ماكولات', 'حلويات', 'مشروبات', 'وجبات', 'اكل'],
        'beauty': ['beauty', 'جمال', 'عناية', 'جمال وعناية', 'عطور', 'مكياج', 'تجميل', 'بشرة', 'مستحضرات'],
        'sports': ['sports', 'رياضة', 'لياقة', 'رياضية', 'معدات', 'جيم', 'تمارين']
    };

    let filtered = (appState.products || []).filter(p => (p.status || 'published') !== 'draft'); // إخفاء المسودات عن العملاء

    // فلترة حسب القسم إن تم اختياره
    if (currentMarketCategory && currentMarketCategory !== 'all') {
        const targetKeywords = categoryKeywords[currentMarketCategory] || [currentMarketCategory];
        filtered = filtered.filter(p => {
            const prodCat = (p.category || '').toLowerCase().trim();
            const prodName = (p.name || '').toLowerCase().trim();
            const prodDesc = (p.description || '').toLowerCase().trim();
            return targetKeywords.some(kw => {
                const k = kw.toLowerCase();
                return prodCat === k || prodCat.includes(k) || prodName.includes(k) || prodDesc.includes(k);
            });
        });
    }

    // فلترة حسب نص البحث
    if (searchTerm) {
        filtered = filtered.filter(p => {
            const name = (p.name || '').toLowerCase();
            const desc = (p.description || '').toLowerCase();
            const cat = (p.category || '').toLowerCase();
            return name.includes(searchTerm) || desc.includes(searchTerm) || cat.includes(searchTerm);
        });
    }

    if (filtered.length === 0) {
        container.innerHTML = '<p style="grid-column:span 2; text-align:center; padding:35px 20px; color:var(--brown-mid); font-weight:700; font-size:1.05rem;">لا توجد منتجات مطابقة في هذا القسم</p>';
    } else {
        filtered.forEach(p => container.appendChild(createProductCard(p)));
    }
}

// ========== فلترة منتجات المتجر ==========
function filterMarketProducts(query) {
    applyMarketFilters();
}

// ========== مسح البحث ==========
function clearSearch() {
    const input = document.getElementById('marketSearchInput');
    if (input) input.value = '';
    const clear = document.getElementById('clearSearch');
    if (clear) clear.style.display = 'none';
    applyMarketFilters();
}

// ========== عرض تقييم المنتج (النجوم + العدد) ==========
function getProductRatingHTML(product) {
    const rating = parseFloat(product.avg_rating) || 0;
    const count = parseInt(product.review_count) || (product.reviews_count) || 0;
    if (rating <= 0) {
        return `<div class="product-rating"><span class="stars">☆☆☆☆☆</span><span class="rating-count">(0)</span></div>`;
    }
    const full = Math.floor(rating);
    const hasHalf = rating % 1 >= 0.5;
    let stars = '★'.repeat(full);
    if (hasHalf) stars += '★';
    stars += '☆'.repeat(5 - Math.ceil(rating));
    while (stars.length < 5) stars += '☆';
    return `<div class="product-rating"><span class="stars">${stars}</span><span class="rating-value">${rating.toFixed(1)}</span><span class="rating-count">(${count})</span></div>`;
}

// ========== إنشاء بطاقة منتج ==========
function createProductCard(product) {
    const card = document.createElement('div');
    card.className = 'product-card';
    const imageUrl = product.images && product.images.length ? product.images[0] : (product.image_url || '');
    const imageHtml = imageUrl ? `<img src="${imageUrl}" loading="lazy" onerror="this.onerror=null; this.parentElement.innerHTML='<div>📦</div>';">` : '<div>📦</div>';
    card.innerHTML = `<div class="product-image">${imageHtml}<div class="product-tag">${product.category || 'عام'}</div></div><div class="product-info"><div class="product-title">${escapeHTML(product.name)}</div><div class="product-price">${product.price} ج.م</div>${getProductRatingHTML(product)}<button class="add-to-cart" onclick="event.stopPropagation(); addToCart('${product.id}')"><i class="fas fa-cart-plus"></i> إضافة للسلة</button></div>`;
    card.addEventListener('click', () => openProductDetail(product));
    return card;
}

// ========== تحميل منتجات البائع ==========
async function loadSellerProducts(userId) {
    const { data, error } = await supabaseClient.from('products').select('*').eq('user_id', userId).order('created_at', { ascending: false });
    if (error) throw error;
    return data;
}

// ========== إضافة/تحديث/حذف منتج ==========
async function addProduct(productData) {
    const { data, error } = await supabaseClient.from('products').insert([productData]).select();
    if (error) throw error;
    return data[0];
}
async function updateProduct(id, updates) {
    const { data, error } = await supabaseClient.from('products').update(updates).eq('id', id).select();
    if (error) throw error;
    return data[0];
}
async function deleteProduct(id) {
    const { error } = await supabaseClient.from('products').delete().eq('id', id);
    if (error) throw error;
}

// ========== إدارة صور المنتج في النموذج (معاينة + حذف + ترتيب) ==========
let productFormImages = []; // [{file?, dataUrl, existingUrl?}]

function renderProductFormImages() {
    const container = document.getElementById('multiImagePreview');
    if (!container) return;
    container.innerHTML = '';
    productFormImages.forEach((img, idx) => {
        const div = document.createElement('div'); div.className = 'image-preview-item';
        div.innerHTML = `
            <img src="${img.dataUrl || img.existingUrl}" alt="صورة ${idx + 1}">
            ${idx === 0 ? '<div class="cover-badge">الغلاف</div>' : ''}
            <div class="img-tools">
                <button type="button" class="img-tool" title="نقل لليمين" onclick="moveProductFormImage(${idx}, 1)" ${idx === productFormImages.length - 1 ? 'disabled' : ''}>›</button>
                <button type="button" class="img-tool" title="نقل لليسار" onclick="moveProductFormImage(${idx}, -1)" ${idx === 0 ? 'disabled' : ''}>‹</button>
            </div>
            <div class="remove-img" onclick="removeProductFormImage(${idx})" title="حذف الصورة">×</div>`;
        container.appendChild(div);
    });
}

window.removeProductFormImage = function(idx) {
    productFormImages.splice(idx, 1);
    renderProductFormImages();
    autoSaveProductDraft();
    showToast('تم حذف الصورة من القائمة', 'info');
};

window.moveProductFormImage = function(idx, dir) {
    const target = idx + dir;
    if (target < 0 || target >= productFormImages.length) return;
    [productFormImages[idx], productFormImages[target]] = [productFormImages[target], productFormImages[idx]];
    renderProductFormImages();
    autoSaveProductDraft();
};

// ========== معاينة الصور المتعددة ==========
function previewMultipleImages(event) {
    const files = Array.from(event.target.files || []);
    event.target.value = ''; // السماح بإعادة اختيار نفس الملف
    let pending = files.length;
    if (!pending) return;
    files.forEach(file => {
        const reader = new FileReader();
        reader.onload = function(e) {
            productFormImages.push({ file, dataUrl: e.target.result });
            pending--;
            if (pending === 0) { renderProductFormImages(); autoSaveProductDraft(); showToast(`تمت إضافة ${files.length} صورة`, 'success'); }
        };
        reader.readAsDataURL(file);
    });
}

// ========== التنقل بين خطوات النموذج ==========
const PRODUCT_OPTION_CATEGORIES = ['fashion', 'beauty', 'sports'];

function goToProductFormStep(step) {
    document.querySelectorAll('#pformSteps .pform-step').forEach(el => {
        const s = parseInt(el.dataset.step);
        el.classList.toggle('active', s === step);
        el.classList.toggle('done', s < step);
    });
    for (let i = 1; i <= 3; i++) {
        const pane = document.getElementById(`pformPane${i}`);
        if (pane) pane.classList.toggle('active', i === step);
    }
    if (step === 3) renderInlineProductPreview();
}

function onProductCategoryChange() {
    const cat = document.getElementById('productCategory').value;
    const opts = document.getElementById('productOptionsSection');
    if (opts) opts.style.display = PRODUCT_OPTION_CATEGORIES.includes(cat) ? '' : 'none';
}

function renderInlineProductPreview() {
    const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s));
    const box = document.getElementById('pformPreviewBox');
    if (!box) return;
    const name = document.getElementById('productName').value.trim();
    const price = parseFloat(document.getElementById('productPrice').value) || 0;
    const discount = parseFloat(document.getElementById('productDiscount').value) || 0;
    const finalPrice = price > 0 && discount > 0 ? price - (price * discount / 100) : price;
    const cover = productFormImages[0];
    box.innerHTML = `
        <div class="pp-card">
            ${cover ? `<img src="${cover.dataUrl || cover.existingUrl}" alt="">` : '<div class="pp-noimg">📦</div>'}
            <div class="pp-info">
                <div class="pp-name">${esc(name || 'اسم المنتج')}</div>
                <div class="pp-price">${finalPrice.toFixed(0)} ج.م ${discount > 0 ? `<s style="font-size:0.85em;color:#999;">${price.toFixed(0)}</s>` : ''}</div>
            </div>
        </div>`;
}

function previewProductBeforePublish() {
    const esc = typeof escapeHTML === 'function' ? escapeHTML : (s => String(s));
    const name = document.getElementById('productName').value.trim();
    const price = parseFloat(document.getElementById('productPrice').value) || 0;
    const discount = parseFloat(document.getElementById('productDiscount').value) || 0;
    const finalPrice = price > 0 && discount > 0 ? price - (price * discount / 100) : price;
    const catSel = document.getElementById('productCategory');
    const catText = catSel.options[catSel.selectedIndex]?.text || 'عام';
    const desc = document.getElementById('productDescription').value.trim();
    const colors = document.getElementById('productColors')?.value.trim();
    const sizes = document.getElementById('productSizes')?.value.trim();
    const stock = parseInt(document.getElementById('productStock').value) || 0;
    const imagesHtml = productFormImages.map((img, i) => `<img src="${img.dataUrl || img.existingUrl}" style="width:64px;height:64px;object-fit:cover;border-radius:10px;border:${i === 0 ? '3px solid #1a237e' : '1px solid #eee'};">`).join('') || '<p style="color:#999;">لا توجد صور</p>';
    document.getElementById('productPreviewContent').innerHTML = `
        <div style="text-align:center;">
            <div style="font-size:1.15rem; font-weight:800; color:#1a237e;">${esc(name || 'بدون اسم')}</div>
            <div style="margin:8px 0;">${finalPrice.toFixed(0)} ج.م ${discount > 0 ? `<s style="color:#999;">${price.toFixed(0)} ج.م</s> <span style="color:#e53935; font-weight:800;">-${discount}%</span>` : ''}</div>
            <div style="color:#777; font-size:0.85rem;">القسم: ${esc(catText)} • الكمية: ${stock}</div>
            <div style="display:flex; gap:8px; flex-wrap:wrap; justify-content:center; margin:12px 0;">${imagesHtml}</div>
            ${desc ? `<p style="color:#555; font-size:0.9rem;">${esc(desc)}</p>` : ''}
            ${colors ? `<div style="font-size:0.85rem;"><strong>الألوان:</strong> ${escapeHTML(colors)}</div>` : ''}
            ${sizes ? `<div style="font-size:0.85rem;"><strong>المقاسات:</strong> ${escapeHTML(sizes)}</div>` : ''}
        </div>`;
    document.getElementById('productPreviewModal').classList.add('active');
}

// ========== المسودة التلقائية (لن تفقد بياناتك) ==========
function autoSaveProductDraft() {
    if (!document.getElementById('productModal').classList.contains('active')) return;
    const draft = collectProductFormData();
    draft._images = productFormImages.filter(i => i.dataUrl).slice(0, 4).map(i => i.dataUrl); // حفظ أول 4 صور كـ dataURL
    try { localStorage.setItem('misar_product_draft', JSON.stringify(draft)); } catch (e) { /* تجاهل امتلاء المساحة */ }
    const st = document.getElementById('pformDraftStatus');
    if (st) { st.textContent = '✔ تم الحفظ تلقائيًا كمسودة'; st.classList.add('show'); clearTimeout(st._t); st._t = setTimeout(() => st.classList.remove('show'), 1800); }
}

function collectProductFormData() {
    return {
        name: document.getElementById('productName').value,
        price: document.getElementById('productPrice').value,
        stock: document.getElementById('productStock').value,
        description: document.getElementById('productDescription').value,
        category: document.getElementById('productCategory').value,
        discount: document.getElementById('productDiscount').value,
        colors: document.getElementById('productColors')?.value || '',
        sizes: document.getElementById('productSizes')?.value || '',
        editingId: document.getElementById('editingProductId').value
    };
}

function restoreProductDraft() {
    let d; try { d = JSON.parse(localStorage.getItem('misar_product_draft') || 'null'); } catch (e) { return false; }
    if (!d || !d.name) return false;
    document.getElementById('productName').value = d.name || '';
    document.getElementById('productPrice').value = d.price || '';
    document.getElementById('productStock').value = d.stock || '1';
    document.getElementById('productDescription').value = d.description || '';
    document.getElementById('productCategory').value = d.category || '';
    document.getElementById('productDiscount').value = d.discount || '';
    if (document.getElementById('productColors')) document.getElementById('productColors').value = d.colors || '';
    if (document.getElementById('productSizes')) document.getElementById('productSizes').value = d.sizes || '';
    onProductCategoryChange();
    if (d._images) {
        productFormImages = d._images.map(u => ({ dataUrl: u }));
        renderProductFormImages();
    }
    return true;
}

function clearProductDraft() { localStorage.removeItem('misar_product_draft'); }

// ========== حفظ منتج (إضافة/تعديل/مسودة) ==========
async function saveProduct(asDraft = false) {
    const name = document.getElementById('productName').value.trim();
    const price = parseFloat(document.getElementById('productPrice').value);
    const stock = parseInt(document.getElementById('productStock').value) || 1;
    const desc = document.getElementById('productDescription').value.trim();
    const cat = document.getElementById('productCategory').value;
    const discount = parseFloat(document.getElementById('productDiscount').value) || 0;
    const colors = document.getElementById('productColors')?.value.trim() || '';
    const sizes = document.getElementById('productSizes')?.value.trim() || '';
    const id = document.getElementById('editingProductId').value;
    if (!asDraft) {
        if (!name) { showToast('يرجى إدخال اسم المنتج', 'warning'); goToProductFormStep(1); return; }
        if (isNaN(price) || price <= 0) { showToast('يرجى إدخال سعر صحيح أكبر من صفر', 'warning'); goToProductFormStep(1); return; }
        if (!cat) { showToast('يرجى اختيار القسم', 'warning'); goToProductFormStep(1); return; }
        if (productFormImages.length === 0) { showToast('يُفضّل إضافة صورة واحدة على الأقل للمنتج', 'warning'); goToProductFormStep(2); }
    }
    showLoading(true);
    try {
        // رفع الصور الجديدة فقط (التي لها file)
        const newFiles = productFormImages.filter(i => i.file).map(i => i.file);
        const newUrls = newFiles.length ? await uploadProductImages(newFiles) : [];
        // الترتيب النهائي: الصور القديمة (روابط) بمواقعها ثم الجديدة في الفراغات
        let newIdx = 0;
        const finalImages = productFormImages.map(img => img.existingUrl || newUrls[newIdx++] || img.dataUrl).filter(Boolean);
        const productData = {
            name, price, stock, description: desc, category: cat, discount,
            user_id: appState.user.id, updated_at: new Date(),
            status: asDraft ? 'draft' : 'published'
        };
        if (colors) productData.colors = colors.split(',').map(s => s.trim()).filter(Boolean);
        if (sizes) productData.sizes = sizes.split(',').map(s => s.trim()).filter(Boolean);
        if (finalImages.length > 0) {
            try { productData.images = finalImages; } catch (e) { /* تجاهل */ }
            productData.image_url = finalImages[0];
        }
        let saved;
        if (id) saved = await updateProduct(id, productData);
        else saved = await addProduct(productData);
        if (saved && saved[0] === undefined && saved.id === undefined) { /* تجاهل */ }
        clearProductDraft();
        productFormImages = [];
        showToast(asDraft ? '✔ تم حفظ المنتج كمسودة — يمكنك إكماله لاحقًا' : `🎉 تم ${id ? 'تحديث' : 'نشر'} المنتج بنجاح`, 'success');
        closeProductModal();
        await refreshSellerDashboard();
        await loadProductsFromDB();
        loadMarketProducts(); loadFeaturedProducts();
    } catch (err) {
        if (err.message && err.message.includes('column "images"')) {
            // أعِد المحاولة بدون عمود images
            try {
                const newFiles2 = productFormImages.filter(i => i.file).map(i => i.file);
                const urls2 = newFiles2.length ? await uploadProductImages(newFiles2) : [];
                const data2 = { name, price, stock, description: desc, category: cat, discount, user_id: appState.user.id, updated_at: new Date(), status: asDraft ? 'draft' : 'published' };
                if (urls2.length) data2.image_url = urls2[0];
                if (id) await updateProduct(id, data2); else await addProduct(data2);
                clearProductDraft();
                showToast('تم الحفظ بنجاح (الصورة الرئيسية فقط)', 'warning');
                closeProductModal();
                await refreshSellerDashboard(); await loadProductsFromDB();
                loadMarketProducts(); loadFeaturedProducts();
            } catch (err2) { showToast('حدث خطأ أثناء الحفظ: ' + err2.message, 'error'); console.error(err2); }
        } else {
            showToast('حدث خطأ أثناء الحفظ: ' + (err.message || 'خطأ غير معروف') + ' — بياناتك محفوظة كمسودة ولن تُفقد', 'error');
            console.error(err);
            autoSaveProductDraft();
        }
    } finally { showLoading(false); }
}

// ========== لوحة البائع ==========
async function refreshSellerDashboard() {
    if (!appState.user) return;
    showLoading(true);
    try {
        const [products, orders] = await Promise.all([ loadSellerProducts(appState.user.id), loadSellerOrders(appState.user.id) ]);
        appState.seller.products = products; appState.seller.orders = orders;
        updateSellerStats();
        if (appState.seller.currentTab === 'products') displaySellerProducts();
        else if (appState.seller.currentTab === 'orders') displaySellerOrders();
        else if (appState.seller.currentTab === 'analytics') updateAnalytics();
    } catch (err) { showToast(err.message, 'error'); } finally { showLoading(false); }
}
function updateSellerStats() {
    // المبيعات = إجمالي المنتجات فقط (بدون فلوس المندوب / رسوم التوصيل)
    const ordersForStats = getVisibleSellerOrders(appState.seller.orders);
    const prodCount = appState.seller.products.length, orderCount = ordersForStats.length;
    const revenue = ordersForStats.reduce((s, o) => s + (Number(o.total_price || 0) - Number(o.delivery_fee || 0)), 0);
    document.getElementById('sellerProductCount').textContent = prodCount;
    document.getElementById('sellerOrderCount').textContent = orderCount;
    document.getElementById('sellerRevenue').textContent = revenue.toLocaleString() + ' ج.م';
    document.getElementById('totalProductsStat').textContent = prodCount;
    document.getElementById('totalOrdersStat').textContent = orderCount;
    document.getElementById('totalRevenueStat').textContent = revenue.toLocaleString() + ' ج.م';
    document.getElementById('averageOrderStat').textContent = (orderCount ? (revenue / orderCount).toFixed(0) : 0) + ' ج.م';
    const newOrders = appState.seller.orders.filter(o => o.status === 'pending').length;
    document.getElementById('sellerNotificationBadge').textContent = newOrders;
    document.getElementById('sellerNotificationBadge').style.display = newOrders ? 'flex' : 'none';
}
function displaySellerProducts(filterText = '') {
    const container = document.getElementById('sellerProductsList'); if (!container) return;
    let filtered = appState.seller.products;
    if (filterText) filtered = filtered.filter(p => p.name.toLowerCase().includes(filterText.toLowerCase()));
    if (appState.seller.filterCategory !== 'all') filtered = filtered.filter(p => p.category === appState.seller.filterCategory);
    container.innerHTML = filtered.length ? '' : '<p style="text-align:center; padding:20px;">لا توجد منتجات مطابقة</p>';
    filtered.forEach(p => {
        const div = document.createElement('div'); div.className = 'product-item';
        const imgUrl = p.images && p.images.length ? p.images[0] : (p.image_url || '');
        const imageHtml = imgUrl ? `<img src="${imgUrl}" loading="lazy" onerror="this.onerror=null; this.parentElement.innerHTML='📦';">` : '📦';
        const isDraft = (p.status || 'published') === 'draft';
        const draftBadge = isDraft ? '<span class="draft-badge">مسودة</span>' : '';
        const publishBtn = isDraft ? `<button class="product-action-btn publish" onclick="publishDraftProduct('${p.id}')"><i class="fas fa-upload"></i> نشر</button>` : '';
        div.innerHTML = `<div class="product-item-image">${imageHtml}${draftBadge}</div><div class="product-item-info"><div class="product-item-name">${escapeHTML(p.name)}</div><div class="product-item-price">${p.price} ج.م</div><div class="product-item-stock">المتبقي: ${p.stock || 0}</div><div class="product-item-actions"><button class="product-action-btn edit" onclick="editProduct('${p.id}')"><i class="fas fa-edit"></i> تعديل</button>${publishBtn}<button class="product-action-btn stock" onclick="adjustStock('${p.id}')"><i class="fas fa-boxes"></i> كمية</button><button class="product-action-btn delete" onclick="confirmDelete('${p.id}')"><i class="fas fa-trash"></i> حذف</button></div></div>`;
        container.appendChild(div);
    });
}

async function publishDraftProduct(id) {
    showLoading(true);
    try {
        await updateProduct(id, { status: 'published', updated_at: new Date() });
        showToast('🎉 تم نشر المنتج بنجاح', 'success');
        await refreshSellerDashboard();
        await loadProductsFromDB();
        loadMarketProducts(); loadFeaturedProducts();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
}
window.publishDraftProduct = publishDraftProduct;
function filterSellerProducts() { displaySellerProducts(document.getElementById('sellerProductSearch').value); }
document.querySelectorAll('#productCategoryFilters .filter-btn').forEach(btn => { btn.addEventListener('click', function() { document.querySelectorAll('#productCategoryFilters .filter-btn').forEach(b => b.classList.remove('active')); this.classList.add('active'); appState.seller.filterCategory = this.dataset.category; displaySellerProducts(document.getElementById('sellerProductSearch').value); }); });
function displaySellerOrders(filterText = '') {
    const container = document.getElementById('sellerOrdersList'); if (!container) return;
    let filtered = getVisibleSellerOrders(appState.seller.orders);
    if (filterText) filtered = filtered.filter(o => o.id.includes(filterText) || (o.customer_name && o.customer_name.includes(filterText)));
    if (appState.seller.filterOrderStatus !== 'all') filtered = filtered.filter(o => o.status === appState.seller.filterOrderStatus);
    container.innerHTML = filtered.length ? '' : '<p style="text-align:center; padding:20px;">لا توجد طلبات</p>';
    filtered.forEach(order => {
        const card = document.createElement('div'); card.className = 'order-card';
        const product = order.products || {};
        const imageHtml = product.image_url ? `<img src="${product.image_url}" loading="lazy">` : '📦';
        // فلوس المندوب (رسوم التوصيل) + فلوس البائع (قيمة المنتجات فقط)
        const deliveryFee = Number(order.delivery_fee || 0);
        const itemsTotal = Number(order.total_price || 0) - deliveryFee;
        const unitPrice = order.quantity ? itemsTotal / order.quantity : 0;
        let actions = '';
        if (order.status === 'pending') actions = `<button class="product-action-btn edit" onclick="confirmOrderSeller('${order.id}')"><i class="fas fa-check"></i> تأكيد الطلب</button>`;
        else if (order.status === 'confirmed') actions = `<button class="product-action-btn edit" onclick="prepareOrderSeller('${order.id}')"><i class="fas fa-box"></i> تم التجهيز</button>`;
        card.innerHTML = `<div class="order-header"><span class="order-id">#${order.id.slice(0,8)}</span><span class="order-status ${order.status}">${getStatusText(order.status)}</span></div><div class="order-product"><div class="order-product-image">${imageHtml}</div><div class="order-product-details"><div>${escapeHTML(product.name || 'منتج')}</div><div><strong>الكمية المطلوبة: ${order.quantity} وحدة</strong></div><div style="font-size:0.82rem; color:#888;">سعر الوحدة: ${unitPrice.toFixed(0)} ج.م</div></div></div><div class="order-total">الإجمالي: ${itemsTotal.toFixed(0)} ج.م</div><div class="order-actions">${actions}<button class="product-action-btn" onclick="viewOrderDetails('${order.id}')">تفاصيل</button><button class="product-action-btn delete" onclick="deleteSellerOrder('${order.id}')"><i class="fas fa-trash"></i> حذف</button></div>`;
        container.appendChild(card);
    });
}
function filterSellerOrders() { displaySellerOrders(document.getElementById('sellerOrderSearch').value); }

// ========== حذف طلب من قائمة طلبات البائع ==========
async function deleteSellerOrder(orderId) {
    if (!confirm('هل أنت متأكد من حذف هذا الطلب نهائياً؟')) return;
    showLoading(true);
    try {
        let deleted = null;
        try {
            const { data, error } = await supabaseClient
                .from('orders')
                .delete()
                .eq('id', orderId)
                .select()
                .maybeSingle();
            if (error) throw error;
            deleted = data;
        } catch (dbErr) {
            console.warn(`⚠️ [deleteSellerOrder] DB delete failed:`, dbErr?.message || dbErr);
        }

        if (deleted) {
            showToast('تم حذف الطلب نهائياً', 'success');
        } else {
            showToast('لا يمكن حذف الطلب؛ تم إخفاؤه من قائمتك', 'success');
            hideSellerOrderLocally(orderId);
        }

        appState.seller.orders = (appState.seller.orders || []).filter(o => o.id !== orderId);
        updateSellerStats();
        displaySellerOrders(document.getElementById('sellerOrderSearch')?.value || '');
    } catch (err) {
        console.error('❌ [deleteSellerOrder] Error:', err);
        showToast(err.message || 'حدث خطأ أثناء حذف الطلب', 'error');
    } finally {
        showLoading(false);
    }
}

// ========== إخفاء طلب البائع محلياً واستبعاده ==========
function hideSellerOrderLocally(orderId) {
    try {
        const hidden = JSON.parse(localStorage.getItem('msaar_hidden_seller_orders') || '[]');
        if (!hidden.includes(orderId)) hidden.push(orderId);
        localStorage.setItem('msaar_hidden_seller_orders', JSON.stringify(hidden));
    } catch (e) { console.warn('تعذر حفظ إخفاء طلب البائع', e); }
}

function getVisibleSellerOrders(orders) {
    let hidden = [];
    try { hidden = JSON.parse(localStorage.getItem('msaar_hidden_seller_orders') || '[]'); } catch (e) {}
    return (orders || []).filter(o => !hidden.includes(o.id));
}
document.querySelectorAll('#sellerOrdersTab .filter-btn').forEach(btn => { btn.addEventListener('click', function() { document.querySelectorAll('#sellerOrdersTab .filter-btn').forEach(b => b.classList.remove('active')); this.classList.add('active'); appState.seller.filterOrderStatus = this.dataset.orderStatus; displaySellerOrders(document.getElementById('sellerOrderSearch').value); }); });
function switchSellerTab(tab) {
    appState.seller.currentTab = tab;
    document.querySelectorAll('.seller-tab').forEach((t,i) => { t.classList.toggle('active', (tab==='products' && i===0) || (tab==='orders' && i===1) || (tab==='analytics' && i===2) || (tab==='returns' && i===3)); });
    const prodTab = document.getElementById('sellerProductsTab');
    if (prodTab) prodTab.style.display = tab === 'products' ? 'block' : 'none';
    const ordTab = document.getElementById('sellerOrdersTab');
    if (ordTab) ordTab.style.display = tab === 'orders' ? 'block' : 'none';
    const anlTab = document.getElementById('sellerAnalyticsTab');
    if (anlTab) anlTab.style.display = tab === 'analytics' ? 'block' : 'none';
    const retTab = document.getElementById('sellerReturnsTab');
    if (retTab) retTab.style.display = tab === 'returns' ? 'block' : 'none';
    if (tab === 'products') displaySellerProducts(document.getElementById('sellerProductSearch')?.value || '');
    else if (tab === 'orders') displaySellerOrders(document.getElementById('sellerOrderSearch')?.value || '');
    else if (tab === 'analytics') updateAnalytics();
    else if (tab === 'returns') {
        if (typeof displaySellerReturns === 'function') displaySellerReturns();
    }
}
function updateAnalytics() { if (appState.seller.chart) appState.seller.chart.destroy(); const ctx = document.getElementById('salesChart')?.getContext('2d'); if (!ctx) return; appState.seller.chart = new Chart(ctx, { type: 'line', data: { labels: ['يناير','فبراير','مارس','أبريل','مايو','يونيو'], datasets: [{ label: 'المبيعات', data: [12000,19000,15000,22000,18000,24000], borderColor: '#1a237e', tension: 0.1 }] } }); }
function resetProductFormFields() {
    document.getElementById('productName').value = '';
    document.getElementById('productPrice').value = '';
    document.getElementById('productStock').value = '1';
    document.getElementById('productDescription').value = '';
    document.getElementById('productCategory').value = '';
    document.getElementById('productDiscount').value = '';
    if (document.getElementById('productColors')) document.getElementById('productColors').value = '';
    if (document.getElementById('productSizes')) document.getElementById('productSizes').value = '';
    document.getElementById('editingProductId').value = '';
    productFormImages = [];
    renderProductFormImages();
    document.getElementById('productImages').value = '';
    onProductCategoryChange();
}

function showAddProductForm() {
    if (!appState.user || appState.userData.account_type !== 'seller') return showToast('غير مصرح — سجّل دخولك كبائع أولًا', 'error');
    document.getElementById('productModalTitle').textContent = 'إضافة منتج جديد';
    resetProductFormFields();
    const restored = restoreProductDraft();
    if (restored) showToast('تم استرجاع مسودتك السابقة — أكمل من حيث توقفت', 'info');
    document.getElementById('productModal').classList.add('active');
    goToProductFormStep(1);
}

function editProduct(id) {
    const p = appState.seller.products.find(p => p.id === id);
    if (!p) return showToast('لم يتم العثور على المنتج', 'error');
    document.getElementById('productModalTitle').textContent = 'تعديل المنتج';
    resetProductFormFields();
    document.getElementById('productName').value = p.name || '';
    document.getElementById('productPrice').value = p.price || '';
    document.getElementById('productStock').value = p.stock || 1;
    document.getElementById('productDescription').value = p.description || '';
    document.getElementById('productCategory').value = p.category || '';
    document.getElementById('productDiscount').value = p.discount || '';
    if (document.getElementById('productColors')) document.getElementById('productColors').value = Array.isArray(p.colors) ? p.colors.join(', ') : (p.colors || '');
    if (document.getElementById('productSizes')) document.getElementById('productSizes').value = Array.isArray(p.sizes) ? p.sizes.join(', ') : (p.sizes || '');
    document.getElementById('editingProductId').value = id;
    // الصور الحالية للمنتج كصور موجودة (قابلة للحذف وإعادة الترتيب)
    const urls = Array.isArray(p.images) && p.images.length ? p.images : (p.image_url ? [p.image_url] : []);
    productFormImages = urls.filter(Boolean).map(u => ({ existingUrl: u }));
    renderProductFormImages();
    onProductCategoryChange();
    document.getElementById('productModal').classList.add('active');
    goToProductFormStep(1);
}
function confirmDelete(id) { if (confirm('هل أنت متأكد من حذف هذا المنتج؟')) { showLoading(true); deleteProduct(id).then(async () => { showToast('تم الحذف', 'success'); await refreshSellerDashboard(); await loadProductsFromDB(); loadMarketProducts(); loadFeaturedProducts(); }).catch(err => showToast(err.message, 'error')).finally(() => showLoading(false)); } }
function adjustStock(id) { const p = appState.seller.products.find(p => p.id === id); if (!p) return; const newStock = prompt('أدخل الكمية الجديدة:', p.stock || 0); if (newStock !== null && !isNaN(parseInt(newStock))) { showLoading(true); updateProduct(id, { stock: parseInt(newStock) }).then(() => { showToast('تم تحديث الكمية', 'success'); refreshSellerDashboard(); }).catch(err => showToast(err.message, 'error')).finally(() => showLoading(false)); } }
function viewOrderDetails(orderId) { const order = appState.seller.orders.find(o => o.id === orderId); if (!order) return; let html = `<p><strong>العميل:</strong> ${order.customer_name || 'غير محدد'}</p><p><strong>الهاتف:</strong> ${order.customer_phone || 'غير محدد'}</p><p><strong>العنوان:</strong> ${order.shipping_address || 'غير محدد'}</p><p><strong>التاريخ:</strong> ${new Date(order.created_at).toLocaleString('ar-EG')}</p><h4 style="margin:15px 0 10px;">المنتجات:</h4>`; const product = order.products || {}; const _df = Number(order.delivery_fee || 0); const _items = Number(order.total_price || 0) - _df; html += `<div style="display:flex; justify-content:space-between;"><span>${escapeHTML(product.name)}</span><span>${_items.toFixed(0)} ج.م</span></div>`; html += `<div style="font-size:0.9rem; color:#666; margin-top:2px;"><strong>الكمية المطلوبة: ${order.quantity} وحدة</strong></div>`; html += `<hr style="margin:12px 0; border:none; border-top:1px dashed #ccc;">`; html += `<h3 style="color:#1a237e;">الإجمالي: ${_items.toFixed(0)} ج.م</h3>`; document.getElementById('orderDetails').innerHTML = html; const select = document.getElementById('orderStatusSelect'); select.innerHTML = ['pending','confirmed','prepared','picked_up','in_delivery','delivered','cancelled'].map(s => `<option value="${s}" ${order.status === s ? 'selected' : ''}>${getStatusText(s)}</option>`).join(''); select.dataset.orderId = orderId; document.getElementById('orderModal').classList.add('active'); }
async function openSellerOrderFromPush(orderId) {
    if (!orderId || !appState.user) return;
    const url = new URL(window.location.href);
    const clearPushRoute = () => {
        url.searchParams.delete('pushOrder');
        window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
    };

    if (appState.userData.account_type !== 'seller' ||
        (appState.userData.status && appState.userData.status !== 'approved')) {
        showToast('سجّل الدخول بحساب البائع المعتمد المرتبط بهذا الإشعار لفتح الطلب.', 'warning');
        return;
    }

    if (!document.querySelector('#sellerDashboardScreen.active')) {
        showScreen('sellerDashboardScreen');
    }
    try {
        const { data: access, error } = await supabaseClient
            .from('orders')
            .select('id')
            .eq('id', orderId)
            .eq('seller_id', appState.user.id)
            .maybeSingle();
        if (error) throw error;
        if (!access) throw new Error('الطلب غير موجود أو لا يتبع حساب البائع الحالي.');

        const orders = await loadSellerOrders(appState.user.id);
        const order = orders.find(item => item.id === orderId);
        if (!order) throw new Error('تعذر تحميل تفاصيل الطلب.');
        appState.seller.orders = orders;
        updateSellerStats();
        switchSellerTab('orders');
        viewOrderDetails(orderId);
        clearPushRoute();
    } catch (error) {
        console.error('تعذر فتح الطلب من إشعار Push:', error);
        showToast(error.message || 'تعذر فتح الطلب من الإشعار.', 'error');
    }
}
async function openOrderFromPush(orderId) {
    if (!orderId || !appState.user) return;
    const url = new URL(window.location.href);
    const clearPushRoute = () => {
        url.searchParams.delete('pushOrder');
        window.history.replaceState({}, document.title, url.pathname + url.search + url.hash);
    };
    const accountType = appState.userData?.account_type;

    if (accountType === 'seller') {
        await openSellerOrderFromPush(orderId);
        return;
    }

    try {
        const { data: order, error } = await supabaseClient
            .from('orders')
            .select('id, buyer_id, seller_id, delivery_id, status')
            .eq('id', orderId)
            .maybeSingle();
        if (error) throw error;
        if (!order) throw new Error('الطلب غير موجود أو لا يتبع حسابك.');

        if (accountType === 'client' && order.buyer_id === appState.user.id) {
            showScreen('ordersScreen');
        } else if (accountType === 'delivery' &&
            (order.delivery_id === appState.user.id ||
                (order.status === 'prepared' && !order.delivery_id))) {
            showScreen('deliveryDashboardScreen');
            switchDeliveryTab(order.delivery_id === appState.user.id ? 'my' : 'available');
        } else {
            throw new Error('هذا الإشعار لا يخص حسابك.');
        }
        clearPushRoute();
    } catch (error) {
        console.error('تعذر فتح الطلب من إشعار Push:', error);
        showToast(error.message || 'تعذر فتح الطلب من الإشعار.', 'error');
        clearPushRoute();
    }
}
window.openOrderFromPush = openOrderFromPush;
async function updateOrderStatusFromModal() { const select = document.getElementById('orderStatusSelect'); const orderId = select.dataset.orderId; const newStatus = select.value; showLoading(true); try { await updateOrderStatus(orderId, newStatus); showToast('تم تحديث الحالة', 'success'); closeOrderModal(); await refreshSellerDashboard(); } catch (err) { showToast(err.message, 'error'); } finally { showLoading(false); } }
function closeOrderModal() { document.getElementById('orderModal').classList.remove('active'); }
function closeProductModal() {
    // عند الإغلاق بدون حفظ: احفظ المسودة تلقائيًا حتى لا تفقد البيانات
    if (document.getElementById('productModal').classList.contains('active')) {
        const editingId = document.getElementById('editingProductId').value;
        const hasData = document.getElementById('productName').value.trim() || document.getElementById('productPrice').value;
        if (hasData && !editingId) autoSaveProductDraft();
    }
    document.getElementById('productModal').classList.remove('active');
}
function showNotifications() { const newOrders = appState.seller.orders.filter(o => o.status === 'pending'); if (newOrders.length === 0) { showToast('لا توجد إشعارات جديدة', 'info'); return; } let msg = 'طلبات جديدة:\n'; newOrders.forEach(o => msg += `- طلب #${o.id.slice(0,8)} بمبلغ ${o.total_price} ج.م\n`); alert(msg); document.getElementById('sellerNotificationBadge').style.display = 'none'; }
function exportOrdersCSV() { const orders = getVisibleSellerOrders(appState.seller.orders); let csv = 'رقم الطلب,العميل,الهاتف,العنوان,التاريخ,الحالة,الإجمالي\n'; orders.forEach(o => { const items = Number(o.total_price || 0) - Number(o.delivery_fee || 0); csv += `${o.id},${o.customer_name || ''},${o.customer_phone || ''},${o.shipping_address || ''},${new Date(o.created_at).toLocaleDateString()},${o.status},${items.toFixed(0)}\n`; }); const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'orders.csv'; link.click(); }
async function confirmOrderSeller(orderId) { showLoading(true); try { const { data: order, error: fetchError } = await supabaseClient.from('orders').select('buyer_id').eq('id', orderId).maybeSingle(); if (fetchError) throw fetchError; if (!order) throw new Error('الطلب غير موجود أو لا يمكن للبائع الوصول إليه'); if (!order.buyer_id) throw new Error('بيانات العميل غير متوفرة لهذا الطلب؛ أصلح buyer_id في قاعدة البيانات'); const updatedOrder = await updateOrderStatus(orderId, 'confirmed'); if (!updatedOrder) { const { data: currentOrder, error: verifyError } = await supabaseClient.from('orders').select('status').eq('id', orderId).maybeSingle(); if (verifyError) throw verifyError; if (!currentOrder || currentOrder.status !== 'confirmed') throw new Error('تعذر تحديث حالة الطلب؛ تحقق من صلاحيات قاعدة البيانات'); } await sendNotification(order.buyer_id, 'تم تأكيد طلبك', `تم تأكيد طلبك #${orderId.slice(0,8)}`); if (typeof notifySellerWhatsApp === 'function') notifySellerWhatsApp(orderId, 'order_accepted'); showToast('تم تأكيد الطلب', 'success'); await refreshSellerDashboard(); } catch (err) { showToast(err.message, 'error'); } finally { showLoading(false); } }
async function prepareOrderSeller(orderId) { showLoading(true); try { const { data: order, error: fetchError } = await supabaseClient.from('orders').select('*, buyer_id, center').eq('id', orderId).single(); if (fetchError) throw fetchError; if (!order) throw new Error('الطلب غير موجود'); if (!order.buyer_id) throw new Error('بيانات العميل غير متوفرة لهذا الطلب'); const updatedOrder = await updateOrderStatus(orderId, 'prepared'); if (!updatedOrder) throw new Error('تعذر تحديث حالة الطلب'); await sendNotification(order.buyer_id, 'تم تجهيز طلبك', `طلبك #${orderId.slice(0,8)} جاهز وسيتم توصيله قريباً`); if (typeof notifySellerWhatsApp === 'function') notifySellerWhatsApp(orderId, 'order_prepared'); showToast('تم تحديث الحالة إلى "تم التجهيز" وإشعار المناديب', 'success'); await refreshSellerDashboard(); } catch (err) { showToast(err.message, 'error'); } finally { showLoading(false); } }

// ========== خدمات ==========
// تحميل حالة غلق MISAR RENT قبل رسم كروت الخدمات
async function loadServicesStateThenRender() {
    try {
        appState.misarRentClosed = await isMisarRentClosed();
    } catch (e) { appState.misarRentClosed = false; }
    loadServices();
}
window.loadServicesStateThenRender = loadServicesStateThenRender;

function loadServices() {
    const container = document.getElementById('servicesList');
    if (!container) return;

    const services = Array.isArray(appState.services) ? [...appState.services] : [];
    const isMaintenance = s => String(s.id) === '1' || s.name === 'خدمات الصيانة';
    const isMisarTech = s => s.link === 'misarTechScreen' || s.id === 'misar-tech';
    const firstMaintenanceIndex = services.findIndex(isMaintenance);
    const misarTechService = {
        id: 'misar-tech',
        name: 'MISAR TECH — البرمجة والحلول الرقمية',
        description: 'اطلب تصميم موقع إلكتروني أو إنشاء منصة أو تطبيق أو نظام لإدارة أعمالك',
        price: 'حسب متطلبات المشروع',
        icon: 'fas fa-code',
        status: 'available',
        link: 'misarTechScreen'
    };
    const techInsertIndex = firstMaintenanceIndex === -1 ? 0 :
        services.slice(0, firstMaintenanceIndex).filter(s => !isMisarTech(s) && !isMaintenance(s)).length;
    const displayServices = services.filter(s => !isMisarTech(s) && !isMaintenance(s));
    displayServices.splice(Math.min(techInsertIndex, displayServices.length), 0, misarTechService);

    let headerHtml = `
        <div class="services-header-message">
            <div class="services-header-icon">🚀</div>
            <h2 class="services-header-title">خدمات MISAR الجديدة قادمة قريبًا</h2>
            <p class="services-header-subtitle">نعمل حاليًا على تجهيز مجموعة من الخدمات الجديدة لتقديم تجربة أفضل لك. ابقَ متيقظاً لإطلاقها الرسمي!</p>
        </div>
    `;
    container.innerHTML = headerHtml;

    // عرض الخدمات كبطاقات
    displayServices.forEach(s => {
        const card = document.createElement('div');
        card.className = 'service-card';

        const isMisarRentCard = s.link === 'misarRentScreen' || s.id === 'misar-rent';
        // حالة غلق MISAR RENT من لوحة المؤسس
        const misarRentClosed = isMisarRentCard && appState.misarRentClosed === true;
        const effectiveStatus = misarRentClosed ? 'temporarily_unavailable' : (s.status || 'coming_soon');

        const status = effectiveStatus;
        const isComingSoon = status === 'coming_soon';
        const isAvailable = status === 'available';
        const isTemporarilyUnavailable = status === 'temporarily_unavailable';

        let statusBadge = '';
        let buttonHtml = '';

        if (isComingSoon) {
            statusBadge = `<span class="service-status-badge coming-soon"><i class="fas fa-clock"></i> قريبًا</span>`;
            buttonHtml = `<button type="button" class="book-service-btn coming-soon-btn" disabled><i class="fas fa-bell"></i> 🔔 قريبًا</button>`;
        } else if (isAvailable) {
            statusBadge = `<span class="service-status-badge available"><i class="fas fa-check-circle"></i> متاحة الآن</span>`;
            buttonHtml = `<button type="button" class="book-service-btn"><i class="fas fa-calendar-check"></i> حجز الخدمة</button>`;
        } else if (isTemporarilyUnavailable) {
            statusBadge = `<span class="service-status-badge unavailable"><i class="fas fa-exclamation-circle"></i> متوقفة مؤقتًا</span>`;
            buttonHtml = `<button type="button" class="book-service-btn coming-soon-btn" disabled><i class="fas fa-pause-circle"></i> غير متاحة</button>`;
        }

        // أي خدمة ذات رابط (مثل MISAR TECH) → كارت قابل للنقر يفتح شاشتها
        if (s.link && !misarRentClosed) {
            card.style.cursor = 'pointer';
            card.setAttribute('role', 'button');
            card.setAttribute('tabindex', '0');
            card.setAttribute('aria-label', s.name);
            card.addEventListener('click', () => showScreen(s.link));
            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    showScreen(s.link);
                }
            });
            buttonHtml = `<button type="button" class="book-service-btn"><i class="fas fa-arrow-left"></i> ${s.link === 'misarTechScreen' ? 'اطلب مشروعك' : s.link === 'misarRentScreen' ? 'تصفح العقارات' : 'اكتشف القسم'}</button>`;
        } else if (misarRentClosed) {
            // قسم مغلق من المؤسس: الكارت غير قابل للنقر نهائيًا
            card.classList.add('service-card-closed');
            card.style.cursor = 'not-allowed';
            card.style.opacity = '0.72';
        } else {
            card.style.cursor = 'pointer';
            card.setAttribute('role', 'button');
            card.setAttribute('tabindex', '0');
            card.setAttribute('aria-label', `تفاصيل ${s.name}`);
            card.addEventListener('click', () => openServiceDetails(s));
            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    openServiceDetails(s);
                }
            });
        }

        const isMisarRent = s.link === 'misarRentScreen' || s.id === 'misar-rent';
        const serviceTitle = isMisarTech(s)
            ? '<span class="service-brand-name" dir="ltr">MISAR TECH</span><span class="service-brand-description">البرمجة والحلول الرقمية</span>'
            : isMisarRent
                ? '<span class="service-brand-name" dir="ltr">MISAR RENT</span><span class="service-brand-description">العقارات والإيجارات</span>'
                : escapeHTML(s.name);
        card.innerHTML = `
            <div class="service-card-inner">
                <div class="service-header">
                    <div class="service-icon"><i class="${s.icon}"></i></div>
                    <div class="service-header-info">
                        <div class="service-title">${serviceTitle}</div>
                        <div class="service-price">${escapeHTML(s.price)}</div>
                    </div>
                    ${statusBadge}
                </div>
                <div class="service-desc">${escapeHTML(s.description)}</div>
                ${s.features ? `<div class="service-features">${s.features.map(f => `<span class="service-feature"><i class="fas fa-check-circle"></i> ${escapeHTML(f)}</span>`).join('')}</div>` : ''}
                <div class="service-actions">
                    ${buttonHtml}
                </div>
            </div>
        `;
        const actionButton = card.querySelector('.book-service-btn:not(:disabled)');
        if (actionButton) {
            actionButton.addEventListener('click', event => {
                event.stopPropagation();
                if (s.link) showScreen(s.link);
                else if (isAvailable) bookService(s.id);
            });
        }
        container.appendChild(card);
    });
}
function openServiceDetails(service) {
    const status = service.status || 'coming_soon';
    const statusText = status === 'available' ? 'متاحة الآن' :
        status === 'temporarily_unavailable' ? 'متوقفة مؤقتًا' : 'قريبًا';
    const modal = document.createElement('div');
    modal.className = 'modal active';
    modal.id = 'serviceDetailsModal';
    modal.addEventListener('click', event => {
        if (event.target === modal) closeServiceDetails();
    });
    modal.innerHTML = `
        <div class="modal-content" style="max-width:520px; width:94%;">
            <h3 style="color:#1a237e; margin-bottom:12px;"><i class="${escapeHTML(service.icon || 'fas fa-concierge-bell')}"></i> ${escapeHTML(service.name)}</h3>
            <p style="line-height:1.8;">${escapeHTML(service.description || '')}</p>
            ${service.price ? `<p style="margin-top:10px;"><strong>السعر:</strong> ${escapeHTML(service.price)}</p>` : ''}
            <p style="margin-top:8px;"><strong>الحالة:</strong> ${statusText}</p>
            ${service.features?.length ? `<div class="service-features" style="margin-top:12px;">${service.features.map(f => `<span class="service-feature"><i class="fas fa-check-circle"></i> ${escapeHTML(f)}</span>`).join('')}</div>` : ''}
            <button type="button" class="google-btn" style="width:100%; margin-top:18px;" onclick="closeServiceDetails()">إغلاق</button>
        </div>`;
    document.body.appendChild(modal);
}
function closeServiceDetails() {
    document.getElementById('serviceDetailsModal')?.remove();
}
function bookService(serviceId) {
    const service = appState.services.find(s => s.id === serviceId);
    if (!service) {
        showToast('الخدمة غير موجودة', 'error');
        return;
    }
    if (service.link === 'misarTechScreen') { showScreen('misarTechScreen'); return; }
    if (service.status === 'coming_soon') {
        showToast('هذه الخدمة قادمة قريباً، تابعنا لإطلاقها!', 'info');
        return;
    }
    if (service.status === 'temporarily_unavailable') {
        showToast('هذه الخدمة متوقفة مؤقتاً، عاود المحاولة لاحقاً', 'warning');
        return;
    }
    showToast(`تم حجز خدمة ${service.name} بنجاح`, 'success');
}

// ========== أدوات متجر البائع ==========
function getStoreUrl() { let baseUrl = window.location.origin + window.location.pathname; baseUrl = baseUrl.split('?')[0]; /* بنستخدم id لو مفيش username، لأن showStorePage بتتعرف على الـ id تلقائياً */ if (appState.userData.username) return `${baseUrl}?store=${encodeURIComponent(appState.userData.username)}`; else return `${baseUrl}?store=${encodeURIComponent(appState.user.id)}`; }
function generateStoreQR(storeUrl, containerId) { const container = document.getElementById(containerId); if (!container) return; container.innerHTML = `<img src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=${encodeURIComponent(storeUrl)}" alt="QR Code" style="width:150px;height:150px;">`; }
function copyStoreLink(link) { navigator.clipboard.writeText(link).then(() => showToast('تم نسخ الرابط', 'success')).catch(() => showToast('فشل النسخ', 'error')); }
function shareStoreLink(link, sellerName) { if (navigator.share) { navigator.share({ title: `متجر ${sellerName} على Misar Systems`, text: 'تفضل بزيارة متجري', url: link }).catch(() => {}); } else { copyStoreLink(link); } }
async function addSellerStoreTools() { const toolsDiv = document.getElementById('sellerStoreTools'); if (!toolsDiv) return; toolsDiv.style.display = 'block'; if (!toolsDiv.dataset.initialized) { document.getElementById('copyStoreLinkBtn')?.addEventListener('click', () => { copyStoreLink(getStoreUrl()); }); document.getElementById('shareStoreLinkBtn')?.addEventListener('click', () => { shareStoreLink(getStoreUrl(), appState.userData.name || 'بائع'); }); document.getElementById('viewMyStoreBtn')?.addEventListener('click', () => { const identifier = appState.userData.username || appState.user.id; showStorePage(identifier); }); document.getElementById('downloadQRBtn')?.addEventListener('click', () => { const link = document.createElement('a'); link.download = `store_${appState.userData.username || appState.user.id}.png`; const qrImg = document.querySelector('#storeQRCode img'); if (qrImg && qrImg.src) { link.href = qrImg.src; link.click(); } else { showToast('لم يتم العثور على QR', 'error'); } }); toolsDiv.dataset.initialized = 'true'; } updateStoreTools(); }
async function updateStoreTools() { if (!appState.user || appState.userData.account_type !== 'seller') return; const linkDisplay = document.getElementById('storeLinkDisplay'); const qrContainer = document.getElementById('storeQRCode'); if (!linkDisplay || !qrContainer) return; const storeUrl = getStoreUrl(); linkDisplay.textContent = storeUrl; generateStoreQR(storeUrl, 'storeQRCode'); }

// ========== عرض صفحة متجر البائع ==========
async function showStorePage(identifier) { showLoading(true); let sellerData = null; const isUserId = identifier.startsWith('user_') || (identifier.length > 20 && identifier.includes('-')); let publicError = null; /* تعرض بيانات المتجر العامة عبر RPC محدودة الحقول، دون قراءة user_data مباشرة. */ const rpcName = isUserId ? 'get_public_store' : 'get_public_store_by_username'; const { data: rpcData, error: rpcError } = await supabaseClient.rpc(rpcName, { p_identifier: identifier }); const publicRow = Array.isArray(rpcData) ? rpcData[0] : rpcData; if (!rpcError && publicRow) sellerData = publicRow; else publicError = rpcError; if (!sellerData) { showLoading(false); showToast(publicError ? 'تعذر تحميل بيانات المتجر العامة — تحقق من إعداد get_public_store في Supabase' : 'البائع غير موجود أو اسم المتجر غير صحيح', 'error'); showScreen('homeScreen'); return; } const { data: products } = await supabaseClient.from('products').select('*').eq('user_id', sellerData.id).order('sort_order', { ascending: true, nullsFirst: false }).order('created_at', { ascending: false }); const container = document.getElementById('storeContent'); const avatarUrl = sellerData.image_url || ''; const avatarHtml = avatarUrl ? `<img src="${avatarUrl}" alt="صورة البائع">` : '<i class="fas fa-user" style="font-size:3rem; color:#aaa;"></i>'; const sellerName = sellerData.name || sellerData.email?.split('@')[0] || 'بائع'; const bioHtml = sellerData.bio ? `<div class="store-bio">${escapeHTML(sellerData.bio)}</div>` : ''; let productsHtml = '<div class="products-grid" id="storeProductsGrid">'; if (products && products.length) { products.forEach(p => { const img = p.images && p.images[0] ? p.images[0] : (p.image_url || ''); productsHtml += `<div class="product-card" onclick="openProductDetailFromStore('${p.id}')"><div class="product-image"><img src="${img}" loading="lazy" onerror="this.onerror=null;this.parentElement.innerHTML='<div>📦</div>';"> <div class="product-tag">${p.category || 'عام'}</div></div><div class="product-info"><div class="product-title">${escapeHTML(p.name)}</div><div class="product-price">${p.price} ج.م</div>${getProductRatingHTML(p)}<button class="add-to-cart" onclick="event.stopPropagation(); addToCart('${p.id}')"><i class="fas fa-cart-plus"></i> إضافة للسلة</button></div></div>`; }); } else { productsHtml += '<p style="grid-column:span2; text-align:center; padding:30px;">لا توجد منتجات متاحة حالياً</p>'; } productsHtml += '</div>'; container.innerHTML = `<div class="seller-store-header"><div class="seller-store-avatar">${avatarHtml}</div><div class="seller-store-name">${escapeHTML(sellerName)}</div><div class="seller-store-subtitle"><i class="fas fa-store"></i> متجر مسجل على Misar Systems</div>${bioHtml}</div><div class="store-products"><div class="section-title"><i class="fas fa-box"></i> جميع المنتجات</div>${productsHtml}</div>`; showLoading(false); showScreen('storeScreen'); }
function openProductDetailFromStore(productId) { const product = appState.products.find(p => p.id === productId); if (product) openProductDetail(product); else showToast('المنتج غير موجود', 'error'); }

// ===================== إضافة دالة إظهار/إخفاء كلمة المرور =====================
/**
 * تبديل إظهار/إخفاء كلمة المرور
 * @param {string} inputId - معرف حقل الإدخال
 * @param {HTMLElement} toggleEl - العنصر الذي تم النقر عليه (الـ span)
 */
function togglePasswordVisibility(inputId, toggleEl) {
    const input = document.getElementById(inputId);
    if (!input || !toggleEl) return;

    const isPassword = input.type === 'password';
    input.type = isPassword ? 'text' : 'password';

    const icon = toggleEl.querySelector('i');
    if (icon) {
        icon.className = isPassword ? 'fas fa-eye-slash' : 'fas fa-eye';
    }
}
// ============================================================
// دوال إدارة المنتجات من المؤسس (مكملة)
// ============================================================

// ====== تحميل المنتجات في جدول المؤسس ======
async function loadProductsTableAdmin(page = 1, pageSize = 10) {
    const products = await getAllProductsAdmin();
    // فلترة حسب البحث والحالة (سيتم تطبيقها في الواجهة)
    const filtered = filterProductsAdminData(products);
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const pageData = filtered.slice(start, end);
    renderProductsTableAdmin(pageData);
    renderPagination('productsPagination', total, page, pageSize, (p) => loadProductsTableAdmin(p, pageSize));
}

let productsAdminFilter = { query: '', status: 'all' };

function filterProductsAdminData(products) {
    const { query, status } = productsAdminFilter;
    return products.filter(p => {
        const matchQuery = !query || p.name.toLowerCase().includes(query.toLowerCase()) ||
                           (p.user_data?.name && p.user_data.name.toLowerCase().includes(query.toLowerCase())) ||
                           (p.category && p.category.toLowerCase().includes(query.toLowerCase()));
        const matchStatus = status === 'all' || (p.status || 'published') === status;
        return matchQuery && matchStatus;
    });
}

function renderProductsTableAdmin(data, targetEl) {
    const tbody = (typeof targetEl !== 'undefined' && targetEl) ? targetEl : (typeof misarGmRenderTarget === 'function' ? misarGmRenderTarget('productsTableBody') : document.getElementById('productsTableBody'));
    if (!tbody) return;
    if (!data.length) {
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:20px;">لا توجد منتجات</td></tr>';
        return;
    }
    tbody.innerHTML = data.map(p => {
        const img = (p.images && p.images[0]) || p.image_url || '';
        const imgHtml = img ? `<img src="${img}" class="avatar-img" loading="lazy" onerror="this.onerror=null;this.parentElement.innerHTML='📦';">` : '📦';
        const sellerName = p.user_data?.name || 'غير معروف';
        const statusClass = p.status || 'published';
        const statusMap = {
            'published': 'منشور',
            'hidden': 'مخفي',
            'review': 'قيد المراجعة',
            'deleted': 'محذوف'
        };
        const statusText = statusMap[statusClass] || 'منشور';
        return `<tr>
            <td>${imgHtml}</td>
            <td>${escapeHTML(p.name)}</td>
            <td>${escapeHTML(sellerName)}</td>
            <td>${escapeHTML(p.user_data?.name || '')}</td>
            <td>${escapeHTML(p.category || 'عام')}</td>
            <td>${p.price} ج.م</td>
            <td><span class="status-badge ${statusClass}">${statusText}</span></td>
            <td>${new Date(p.created_at).toLocaleDateString('ar-EG')}</td>
            <td class="sort-order-cell">${p.sort_order ?? '-'}</td>
            <td>
                <div class="action-group">
                    <button class="btn-sm" title="نقل لأعلى (يظهر قبل)" onclick="moveProductOrder('${p.id}', -1)">▲</button>
                    <button class="btn-sm" title="نقل لأسفل (يظهر بعد)" onclick="moveProductOrder('${p.id}', 1)">▼</button>
                    <button class="btn-sm view" onclick="viewProductDetails('${p.id}')"><i class="fas fa-eye"></i></button>
                    <button class="btn-sm edit" onclick="editProductAdmin('${p.id}')"><i class="fas fa-edit"></i></button>
                    ${statusClass !== 'hidden' ? `<button class="btn-sm hide" onclick="hideProductAdmin('${p.id}')"><i class="fas fa-eye-slash"></i></button>` :
                    `<button class="btn-sm unhide" onclick="unhideProductAdmin('${p.id}')"><i class="fas fa-eye"></i></button>`}
                    ${statusClass !== 'review' ? `<button class="btn-sm review" onclick="reviewProductAdmin('${p.id}')"><i class="fas fa-clock"></i></button>` : ''}
                    ${statusClass !== 'deleted' ? `<button class="btn-sm delete" onclick="deleteProductAdminConfirm('${p.id}')"><i class="fas fa-trash"></i></button>` : ''}
                </div>
            </td>
        </tr>`;
    }).join('');
}

// ====== ترتيب المنتجات (المؤسس فقط) ======
// يقرأ ترتيب كل المنتجات من قاعدة البيانات، ينقل منتج واحد مكان آخر، ويحفظ الترتيب الجديد
window.moveProductOrder = async function(productId, direction) {
    showLoading(true);
    try {
        const { data: products, error } = await supabaseClient.from('products')
            .select('id, name, sort_order, created_at')
            .neq('status', 'deleted')
            .order('sort_order', { ascending: true, nullsFirst: false })
            .order('created_at', { ascending: false });
        if (error) throw error;
        const list = products || [];
        const idx = list.findIndex(p => p.id === productId);
        if (idx < 0) { showToast('المنتج غير موجود', 'error'); return; }
        const targetIdx = idx + direction;
        if (targetIdx < 0 || targetIdx >= list.length) {
            showToast(direction < 0 ? 'المنتج في أعلى الترتيب بالفعل' : 'المنتج في آخر الترتيب بالفعل');
            return;
        }
        // تبديل مكان المنتجين في القائمة
        const tmp = list[idx];
        list[idx] = list[targetIdx];
        list[targetIdx] = tmp;
        // حفظ الترتيب الجديد بالكامل
        const updates = list.map((p, i) => supabaseClient.from('products').update({ sort_order: i }).eq('id', p.id));
        const results = await Promise.all(updates);
        const err = results.find(r => r.error)?.error;
        if (err) throw err;
        await logActivity(appState.user.id, 'reorder_product', { product_id: productId, direction });
        showToast('تم تحديث ترتيب المنتجات', 'success');
        await loadProductsTableAdmin(1);
        await loadProductsFromDB();
    } catch (e) {
        console.error('moveProductOrder error:', e);
        showToast('فشل تحديث الترتيب: ' + (e.message || ''), 'error');
    } finally { showLoading(false); }
};

// ====== دوال المنتجات (إدارة المؤسس) ======

// ملاحظة: دالة deleteProductAdmin موجودة في supabase.js
// يتم استدعاؤها عبر window.deleteProductAdmin

// حذف منتج نهائياً من قاعدة البيانات (استخدام بحذر)
async function hardDeleteProductAdmin(productId) {
    if (!productId) throw new Error('معرف المنتج مطلوب');

    const { data, error } = await supabaseClient
        .from('products')
        .delete()
        .eq('id', productId)
        .select()
        .maybeSingle();

    if (error) throw error;
    await logActivity(appState.user.id, 'hard_delete_product_admin', { product_id: productId });
    return data;
}

// دالة تأكيد الحذف من واجهة المؤسس (تم تعديلها لاستخدام hardDeleteProductAdmin)
window.deleteProductAdminConfirm = async function(productId) {
    if (!productId) {
        showToast('معرف المنتج غير صحيح', 'error');
        return;
    }

    // طلب تأكيد من المستخدم
    if (!confirm('⚠️ هل أنت متأكد من حذف هذا المنتج نهائياً؟\nسيتم حذف المنتج وجميع بياناته بشكل دائم.')) {
        return;
    }

    showLoading(true);
    try {
        const { error } = await supabaseClient.rpc('delete_product_with_orders', {
            product_id: productId
        });
        if (error) throw error;

        showToast('✅ تم حذف المنتج وجميع طلباته بنجاح', 'success');

        // تحديث الجدول وعرض المنتجات
        await loadProductsTableAdmin();

        // تحديث قائمة المنتجات في المتجر
        await loadProductsFromDB();
        loadMarketProducts();
        loadFeaturedProducts();

    } catch (err) {
        console.error('❌ خطأ في حذف المنتج:', err);
        showToast(err.message || 'فشل حذف المنتج', 'error');
    } finally {
        showLoading(false);
    }
};

// دالة حذف فوري (بدون تأكيد - تستخدم في بعض الحالات)
async function forceDeleteProductAdmin(productId) {
    if (!productId) return;
    showLoading(true);
    try {
        await hardDeleteProductAdmin(productId);
        showToast('✅ تم حذف المنتج نهائياً', 'success');
        await loadProductsTableAdmin();
        await loadProductsFromDB();
        loadMarketProducts();
        loadFeaturedProducts();
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        showLoading(false);
    }
}

// دوال الإجراءات
window.viewProductDetails = async function(productId) {
    const product = await supabaseClient.from('products').select('*').eq('id', productId).single();
    if (product.data) {
        document.getElementById('detailsContent').innerHTML = `
            <p><strong>الاسم:</strong> ${escapeHTML(product.data.name)}</p>
            <p><strong>السعر:</strong> ${product.data.price} ج.م</p>
            <p><strong>الوصف:</strong> ${escapeHTML(product.data.description || '')}</p>
            <p><strong>القسم:</strong> ${product.data.category || 'عام'}</p>
            <p><strong>الحالة:</strong> ${product.data.status || 'منشور'}</p>
            <p><strong>تاريخ الإضافة:</strong> ${new Date(product.data.created_at).toLocaleString('ar-EG')}</p>
        `;
        document.getElementById('detailsModal').classList.add('active');
    }
};

window.editProductAdmin = function(productId) {
    // فتح نموذج تعديل المنتج (يمكن إعادة استخدام مودال البائع)
    // نوجه المستخدم إلى صفحة تعديل المنتج في لوحة البائع أو نفتح مودال مشابه
    showToast('سيتم إضافة هذه الميزة قريباً', 'info');
};

window.hideProductAdmin = async function(productId) {
    if (!confirm('هل تريد إخفاء هذا المنتج؟')) return;
    showLoading(true);
    try {
        await updateProductStatusAdmin(productId, 'hidden');
        showToast('تم إخفاء المنتج', 'success');
        loadProductsTableAdmin();
    } catch (err) {
        showToast(err.message, 'error');
    } finally { showLoading(false); }
};

window.unhideProductAdmin = async function(productId) {
    if (!confirm('هل تريد إعادة نشر هذا المنتج؟')) return;
    showLoading(true);
    try {
        await updateProductStatusAdmin(productId, 'published');
        showToast('تم إعادة نشر المنتج', 'success');
        loadProductsTableAdmin();
    } catch (err) {
        showToast(err.message, 'error');
    } finally { showLoading(false); }
};

window.reviewProductAdmin = async function(productId) {
    if (!confirm('هل تريد وضع هذا المنتج قيد المراجعة؟')) return;
    showLoading(true);
    try {
        await updateProductStatusAdmin(productId, 'review');
        showToast('تم وضع المنتج قيد المراجعة', 'success');
        loadProductsTableAdmin();
    } catch (err) {
        showToast(err.message, 'error');
    } finally { showLoading(false); }
};

window.filterProductsAdmin = function() {
    const input = document.getElementById('productSearchInput') || document.getElementById('gm-productSearchInput');
    productsAdminFilter.query = input ? input.value.trim() : '';
    loadProductsTableAdmin();
};

window.filterProductsAdminByStatus = function(status) {
    productsAdminFilter.status = status;
    const scope = document.getElementById('gm-tab-products') ? '#gm-tab-products' : '#tab-products';
    document.querySelectorAll(scope + ' .filter-btn').forEach(btn => btn.classList.remove('active'));
    // تحديد الزر النشط
    const btns = document.querySelectorAll(scope + ' .filter-btn');
    const index = ['all','published','hidden','review'].indexOf(status);
    if (btns[index]) btns[index].classList.add('active');
    loadProductsTableAdmin();
};

// ====== دوال العقارات ======
let propertiesFilter = { query: '', status: 'all' };
async function loadPropertiesTable(page = 1, pageSize = 10) {
    const properties = await getAllProperties();
    // زر «إخفاء العقارات/إظهار العقارات» للمؤسس
    if (typeof refreshHideAllPropertiesButton === 'function') refreshHideAllPropertiesButton();
    // زر غلق/فتح MISAR RENT
    if (typeof refreshMisarRentClosedState === 'function') refreshMisarRentClosedState();
    const filtered = properties.filter(p => {
        const q = propertiesFilter.query.toLowerCase();
        const matchQuery = !q || p.name.toLowerCase().includes(q) ||
                           (p.owner?.name && p.owner.name.toLowerCase().includes(q)) ||
                           (p.city && p.city.toLowerCase().includes(q));
        const matchStatus = propertiesFilter.status === 'all' || p.status === propertiesFilter.status;
        return matchQuery && matchStatus;
    });
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const pageData = filtered.slice(start, end);
    renderPropertiesTable(pageData);
    renderPagination('propertiesPagination', total, page, pageSize, (p) => loadPropertiesTable(p, pageSize));
}

function renderPropertiesTable(data) {
    const tbody = document.getElementById('propertiesTableBody');
    if (!tbody) return;
    if (!data.length) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:20px;">لا توجد عقارات</td></tr>';
        return;
    }
    tbody.innerHTML = data.map(p => {
        const img = (p.images && p.images[0]) || '';
        const imgHtml = img ? `<img src="${img}" class="avatar-img" loading="lazy">` : '🏠';
        const statusMap = {
            'available': 'متاح',
            'reserved': 'محجوز',
            'sold': 'مباع',
            'hidden': 'مخفي'
        };
        const statusText = statusMap[p.status] || p.status;
        return `<tr>
            <td>${imgHtml}</td>
            <td>${escapeHTML(p.name)}</td>
            <td>${escapeHTML(p.owner?.name || 'غير معروف')}</td>
            <td>${p.price} ج.م</td>
            <td>${escapeHTML(p.city || '')}</td>
            <td><span class="status-badge ${p.status}">${statusText}</span></td>
            <td>
                <div class="action-group">
                    <button class="btn-sm view" onclick="viewPropertyDetails('${p.id}')"><i class="fas fa-eye"></i></button>
                    <button class="btn-sm edit" onclick="editProperty('${p.id}')"><i class="fas fa-edit"></i></button>
                    ${p.status !== 'hidden' ? `<button class="btn-sm hide" onclick="hideProperty('${p.id}')"><i class="fas fa-eye-slash"></i></button>` :
                    `<button class="btn-sm unhide" onclick="unhideProperty('${p.id}')"><i class="fas fa-eye"></i></button>`}
                    <button class="btn-sm delete" onclick="deletePropertyConfirm('${p.id}')"><i class="fas fa-trash"></i></button>
                </div>
            </td>
        </tr>`;
    }).join('');
}

window.viewPropertyDetails = function(propertyId) {
    // مشابه لمنتج
    showToast('عرض التفاصيل قيد التطوير', 'info');
};

window.editProperty = function(propertyId) {
    showToast('تعديل العقار قيد التطوير', 'info');
};

window.hideProperty = async function(propertyId) {
    if (!confirm('إخفاء هذا العقار؟')) return;
    showLoading(true);
    try {
        await updatePropertyStatus(propertyId, 'hidden');
        showToast('تم إخفاء العقار', 'success');
        loadPropertiesTable();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

window.unhideProperty = async function(propertyId) {
    if (!confirm('إعادة نشر هذا العقار؟')) return;
    showLoading(true);
    try {
        await updatePropertyStatus(propertyId, 'available');
        showToast('تم إعادة نشر العقار', 'success');
        loadPropertiesTable();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

window.deletePropertyConfirm = async function(propertyId) {
    if (!confirm('حذف هذا العقار نهائياً؟')) return;
    showLoading(true);
    try {
        await deleteProperty(propertyId);
        showToast('تم حذف العقار', 'success');
        loadPropertiesTable();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

window.filterProperties = function() {
    const input = document.getElementById('propertySearchInput');
    propertiesFilter.query = input ? input.value.trim() : '';
    loadPropertiesTable();
};

window.filterPropertiesByStatus = function(status) {
    propertiesFilter.status = status;
    document.querySelectorAll('#tab-properties .filter-btn').forEach(b => b.classList.remove('active'));
    const btns = document.querySelectorAll('#tab-properties .filter-btn');
    const index = ['all','available','reserved','sold','hidden'].indexOf(status);
    if (btns[index]) btns[index].classList.add('active');
    loadPropertiesTable();
};

// ====== إخفاء/إظهار كل العقارات (زر للمؤسس) ======
// يخزن الحالة في app_settings بمفتاح hide_all_properties (متاحة للقراءة للجميع)
// حتى تختفي العقارات من القوائم العامة (المتجر/الرئيسية) لكل الزوار.
function hideAllPropertiesStorageKey() { return 'hide_all_properties'; }

async function getHideAllPropertiesState() {
    try {
        const { data } = await supabaseClient
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', hideAllPropertiesStorageKey())
            .maybeSingle();
        const val = data ? data.setting_value : null;
        return val === true || val === 'true' || val === '1';
    } catch (e) { return false; }
}

window.isPropertiesHiddenGlobally = getHideAllPropertiesState;

window.toggleHideAllProperties = async function() {
    if (!appState.user || appState.userData?.account_type !== 'founder') {
        showToast('هذا الإجراء للمؤسس فقط', 'error');
        return;
    }
    const currentlyHidden = await getHideAllPropertiesState();
    const next = !currentlyHidden;
    if (next && !confirm('هل تريد إخفاء جميع العقارات من المتجر؟ لن تختفي من لوحة التحكم.')) return;
    showLoading(true);
    try {
        const { error } = await supabaseClient
            .from('app_settings')
            .upsert({ setting_key: hideAllPropertiesStorageKey(), setting_value: String(next), updated_at: new Date().toISOString() }, { onConflict: 'setting_key' });
        if (error) throw error;
        // تحديث حالة الـ state العامة
        if (window.appState) window.appState.propertiesHidden = next;
        updateHideAllPropertiesButton(next);
        showToast(next ? 'تم إخفاء جميع العقارات عن المتجر' : 'تم إظهار جميع العقارات مرة أخرى', 'success');
        // إذا كان المستخدم على تبويب العقارات نحدّث الجدول
        loadPropertiesTable();
    } catch (err) {
        showToast(err.message || 'فشل تغيير حالة إخفاء العقارات', 'error');
    } finally { showLoading(false); }
};

function updateHideAllPropertiesButton(hidden) {
    const btn = document.getElementById('toggleHideAllPropertiesBtn');
    if (!btn) return;
    if (hidden) {
        btn.innerHTML = '<i class="fas fa-eye"></i> إظهار العقارات';
        btn.style.background = '#2e7d32';
    } else {
        btn.innerHTML = '<i class="fas fa-eye-slash"></i> إخفاء العقارات';
        btn.style.background = '#b71c1c';
    }
};

// استدعاء للحالة عند فتح تبويب العقارات أو التحميل
window.refreshHideAllPropertiesButton = async function() {
    const hidden = await getHideAllPropertiesState();
    updateHideAllPropertiesButton(hidden);
};

// ====== فتح/غلق قسم MISAR RENT (زر للمؤسس) ======
// يخزن الحالة في app_settings بمفتاح misar_rent_closed (متاحة للقراءة للجميع)
// لو "true" ⇒ قسم MISAR RENT "غير متاح" ومحدش يقدر يخش عليه.
function misarRentClosedStorageKey() { return 'misar_rent_closed'; }

async function isMisarRentClosed() {
    try {
        const { data } = await supabaseClient
            .from('app_settings')
            .select('setting_value')
            .eq('setting_key', misarRentClosedStorageKey())
            .maybeSingle();
        const val = data ? data.setting_value : null;
        return val === true || val === 'true' || val === '1';
    } catch (e) { return false; }
}
window.isMisarRentClosed = isMisarRentClosed;

window.toggleMisarRentClosed = async function(forceState) {
    if (typeof appState !== 'undefined' && appState.user && appState.userData &&
        appState.userData.account_type !== 'founder') {
        showToast('هذا الإجراء للمؤسس فقط', 'error');
        return;
    }
    const currentlyClosed = await isMisarRentClosed();
    const next = (typeof forceState === 'boolean') ? forceState : !currentlyClosed;
    if (next && !currentlyClosed && !confirm('قسم MISAR RENT هيبقى غير متاح ومحدش يقدر يخش عليه. متأكد؟')) return;
    showLoading(true);
    try {
        // الكتابة عبر Edge Function (مفتاح service role) لأن RLS بتقيّد الكتابة على app_settings
        const { data: sess } = await supabaseClient.auth.getSession();
        const token = sess?.session?.access_token;
        if (!token) throw new Error('انتهت الجلسة، سجل الدخول مرة أخرى.');
        const res = await fetch(`${SUPABASE_URL}/functions/v1/misar-rent-toggle`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + token, 'apikey': SUPABASE_ANON_KEY },
            body: JSON.stringify({ action: 'set', closed: next })
        });
        let payload = {};
        try { payload = await res.json(); } catch (e) { payload = {}; }
        if (!res.ok || payload.ok === false) throw new Error(payload.error || ('HTTP ' + res.status));

        if (typeof appState !== 'undefined') appState.misarRentClosed = next;
        updateMisarRentClosedSwitch(next);
        showToast(next ? 'تم غلق MISAR RENT — غير متاح للجميع' : 'تم فتح MISAR RENT — متاح الآن للجميع', 'success');
        if (typeof loadServices === 'function') loadServices();
    } catch (err) {
        showToast(err.message || 'فشل تغيير حالة MISAR RENT', 'error');
        // نرجع السويتش لحالته لو الحفظ فشل
        updateMisarRentClosedSwitch(currentlyClosed);
    } finally { showLoading(false); }
};

function updateMisarRentClosedSwitch(closed) {
    const sw = document.getElementById('toggleMisarRentClosed');
    if (sw) sw.checked = !closed;
    const lbl = document.getElementById('misarRentStatusLabel');
    if (lbl) {
        lbl.textContent = closed ? 'غير متاح (مغلق)' : 'متاح الآن';
        lbl.style.color = closed ? '#c62828' : '#2e7d32';
    }
    const btn = document.getElementById('toggleMisarRentBtn');
    if (btn) {
        btn.innerHTML = closed
            ? '<i class="fas fa-lock-open"></i> فتح MISAR RENT'
            : '<i class="fas fa-lock"></i> غلق MISAR RENT';
        btn.style.background = closed ? '#2e7d32' : '#c62828';
        btn.style.color = '#fff';
    }
}

window.refreshMisarRentClosedState = async function() {
    const closed = await isMisarRentClosed();
    updateMisarRentClosedSwitch(closed);
};

window.showAddPropertyForm = function() {
    document.getElementById('propertyModalTitle').textContent = 'إضافة عقار';
    document.getElementById('editingPropertyId').value = '';
    document.getElementById('propertyName').value = '';
    document.getElementById('propertyDescription').value = '';
    document.getElementById('propertyPrice').value = '';
    document.getElementById('propertyLocation').value = '';
    document.getElementById('propertyCity').value = '';
    document.getElementById('propertyOwnerEmail').value = '';
    document.getElementById('propertyStatus').value = 'available';
    document.getElementById('propertyImagePreview').innerHTML = '';
    document.getElementById('propertyImages').value = '';
    document.getElementById('propertyModal').classList.add('active');
};

window.closePropertyModal = function() {
    document.getElementById('propertyModal').classList.remove('active');
};

window.previewPropertyImages = function(event) {
    const files = event.target.files;
    const container = document.getElementById('propertyImagePreview');
    container.innerHTML = '';
    for (let i = 0; i < files.length && i < 5; i++) {
        const reader = new FileReader();
        reader.onload = function(e) {
            const img = document.createElement('img');
            img.src = e.target.result;
            img.style.width = '60px';
            img.style.height = '60px';
            img.style.objectFit = 'cover';
            img.style.borderRadius = '8px';
            img.style.margin = '4px';
            container.appendChild(img);
        };
        reader.readAsDataURL(files[i]);
    }
};

window.saveProperty = async function() {
    const name = document.getElementById('propertyName').value.trim();
    const description = document.getElementById('propertyDescription').value.trim();
    const price = parseFloat(document.getElementById('propertyPrice').value);
    const location = document.getElementById('propertyLocation').value.trim();
    const city = document.getElementById('propertyCity').value.trim();
    const ownerEmail = document.getElementById('propertyOwnerEmail').value.trim();
    const status = document.getElementById('propertyStatus').value;
    const id = document.getElementById('editingPropertyId').value;

    if (!name || !price) {
        showToast('يرجى إدخال الاسم والسعر', 'warning');
        return;
    }

    let ownerId = null;
    if (ownerEmail) {
        const { data } = await supabaseClient.from('user_data').select('id').eq('email', ownerEmail).maybeSingle();
        if (data) ownerId = data.id;
        else {
            showToast('المالك غير موجود في النظام', 'error');
            return;
        }
    }

    const imagesInput = document.getElementById('propertyImages');
    let imageUrls = [];
    if (imagesInput.files.length) {
        // رفع الصور (نستخدم دالة موجودة أو نكتبها)
        for (const file of imagesInput.files) {
            const url = await uploadPropertyImage(file);
            if (url) imageUrls.push(url);
        }
    }

    const propertyData = {
        id: id || undefined,
        name,
        description,
        price,
        location,
        city,
        owner_id: ownerId,
        images: imageUrls,
        status,
        updated_at: new Date()
    };
    showLoading(true);
    try {
        await saveProperty(propertyData);
        showToast(id ? 'تم تحديث العقار' : 'تم إضافة العقار', 'success');
        closePropertyModal();
        loadPropertiesTable();
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        showLoading(false);
    }
};

async function uploadPropertyImage(file) {
    try {
        const compressed = await compressImage(file, 800, 800, 0.8);
        const path = `properties/${Date.now()}-${file.name}`;
        const { error } = await supabaseClient.storage.from('property-images').upload(path, compressed);
        if (error) throw error;
        const { data } = supabaseClient.storage.from('property-images').getPublicUrl(path);
        return data.publicUrl;
    } catch (err) {
        console.warn('فشل رفع صورة العقار:', err);
        return null;
    }
}

// ====== دوال الخدمات (المؤسس) ======
let servicesAdminFilter = { query: '' };
async function loadServicesTableAdmin(page = 1, pageSize = 10) {
    const services = await getAllServices();
    const filtered = services.filter(s => {
        const q = servicesAdminFilter.query.toLowerCase();
        return !q || s.name.toLowerCase().includes(q) || (s.description && s.description.toLowerCase().includes(q));
    });
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const pageData = filtered.slice(start, end);
    renderServicesTableAdmin(pageData);
    renderPagination('servicesPagination', total, page, pageSize, (p) => loadServicesTableAdmin(p, pageSize));
}

function renderServicesTableAdmin(data, targetEl) {
    const tbody = (typeof targetEl !== 'undefined' && targetEl) ? targetEl : (typeof misarGmRenderTarget === 'function' ? misarGmRenderTarget('servicesTableBody') : document.getElementById('servicesTableBody'));
    if (!tbody) return;
    if (!data.length) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding:20px;">لا توجد خدمات</td></tr>';
        return;
    }
    tbody.innerHTML = data.map(s => {
        const statusText = s.status === 'active' ? 'نشط' : 'غير نشط';
        const statusClass = s.status === 'active' ? 'active' : 'inactive';
        return `<tr>
            <td>${escapeHTML(s.name)}</td>
            <td>${escapeHTML(s.description || '')}</td>
            <td>${escapeHTML(s.price || '')}</td>
            <td><span class="status-badge ${statusClass}">${statusText}</span></td>
            <td>
                <div class="action-group">
                    <button class="btn-sm view" onclick="viewServiceDetails('${s.id}')"><i class="fas fa-eye"></i></button>
                    <button class="btn-sm edit" onclick="editService('${s.id}')"><i class="fas fa-edit"></i></button>
                    ${s.status === 'active' ? `<button class="btn-sm suspend" onclick="toggleServiceStatus('${s.id}', 'inactive')"><i class="fas fa-pause"></i></button>` :
                    `<button class="btn-sm reactivate" onclick="toggleServiceStatus('${s.id}', 'active')"><i class="fas fa-play"></i></button>`}
                    <button class="btn-sm delete" onclick="deleteServiceConfirm('${s.id}')"><i class="fas fa-trash"></i></button>
                </div>
            </td>
        </tr>`;
    }).join('');
}

window.filterServicesAdmin = function() {
    const input = document.getElementById('serviceSearchInput') || document.getElementById('gm-serviceSearchInput');
    servicesAdminFilter.query = input ? input.value.trim() : '';
    loadServicesTableAdmin();
};

window.showAddServiceForm = function() {
    document.getElementById('serviceModalTitle').textContent = 'إضافة خدمة';
    document.getElementById('editingServiceId').value = '';
    document.getElementById('serviceName').value = '';
    document.getElementById('serviceDescription').value = '';
    document.getElementById('servicePrice').value = '';
    document.getElementById('serviceIcon').value = 'fas fa-concierge-bell';
    document.getElementById('serviceStatus').value = 'active';
    document.getElementById('serviceModal').classList.add('active');
};

window.closeServiceModal = function() {
    document.getElementById('serviceModal').classList.remove('active');
};

window.saveService = async function() {
    const name = document.getElementById('serviceName').value.trim();
    const description = document.getElementById('serviceDescription').value.trim();
    const price = document.getElementById('servicePrice').value.trim();
    const icon = document.getElementById('serviceIcon').value.trim() || 'fas fa-concierge-bell';
    const status = document.getElementById('serviceStatus').value;
    const id = document.getElementById('editingServiceId').value;

    if (!name) {
        showToast('يرجى إدخال اسم الخدمة', 'warning');
        return;
    }

    const serviceData = {
        id: id || undefined,
        name,
        description,
        price,
        icon,
        status,
        updated_at: new Date()
    };
    showLoading(true);
    try {
        await saveService(serviceData);
        showToast(id ? 'تم تحديث الخدمة' : 'تم إضافة الخدمة', 'success');
        closeServiceModal();
        loadServicesTableAdmin();
        // تحديث قائمة الخدمات في appState (إذا لزم الأمر)
        await loadServices();
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        showLoading(false);
    }
};

window.editService = function(serviceId) {
    // جلب الخدمة وتعبئة النموذج
    (async () => {
        const services = await getAllServices();
        const service = services.find(s => s.id === serviceId);
        if (!service) {
            showToast('الخدمة غير موجودة', 'error');
            return;
        }
        document.getElementById('serviceModalTitle').textContent = 'تعديل خدمة';
        document.getElementById('editingServiceId').value = service.id;
        document.getElementById('serviceName').value = service.name;
        document.getElementById('serviceDescription').value = service.description || '';
        document.getElementById('servicePrice').value = service.price || '';
        document.getElementById('serviceIcon').value = service.icon || 'fas fa-concierge-bell';
        document.getElementById('serviceStatus').value = service.status || 'active';
        document.getElementById('serviceModal').classList.add('active');
    })();
};

window.toggleServiceStatus = async function(serviceId, newStatus) {
    if (!confirm(`هل تريد ${newStatus === 'active' ? 'تفعيل' : 'إيقاف'} هذه الخدمة؟`)) return;
    showLoading(true);
    try {
        await saveService({ id: serviceId, status: newStatus, updated_at: new Date() });
        showToast(newStatus === 'active' ? 'تم تفعيل الخدمة' : 'تم إيقاف الخدمة', 'success');
        loadServicesTableAdmin();
        await loadServices();
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        showLoading(false);
    }
};

window.deleteServiceConfirm = async function(serviceId) {
    if (!confirm('حذف هذه الخدمة نهائياً؟')) return;
    showLoading(true);
    try {
        await deleteService(serviceId);
        showToast('تم حذف الخدمة', 'success');
        loadServicesTableAdmin();
        await loadServices();
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        showLoading(false);
    }
};

// ====== دوال الطلبات (المؤسس) ======
// buyerId / sellerId / deliveryId: فلترة على صاحب الرقم عند الضغط على العدّاد
let ordersAdminFilter = { query: '', status: 'all', buyerId: null, sellerId: null, deliveryId: null };
async function loadOrdersTableAdmin(page = 1, pageSize = 10) {
    const orders = await getAllOrdersAdmin();
    const filtered = orders.filter(o => {
        const q = ordersAdminFilter.query.toLowerCase();
        const matchQuery = !q || o.id.toLowerCase().includes(q) ||
                           (o.buyer?.name && o.buyer.name.toLowerCase().includes(q)) ||
                           (o.seller?.name && o.seller.name.toLowerCase().includes(q)) ||
                           (o.delivery?.name && o.delivery.name.toLowerCase().includes(q));
        const matchStatus = ordersAdminFilter.status === 'all' || o.status === ordersAdminFilter.status;
        const matchBuyer = !ordersAdminFilter.buyerId || o.buyer_id === ordersAdminFilter.buyerId;
        const matchSeller = !ordersAdminFilter.sellerId || o.seller_id === ordersAdminFilter.sellerId;
        const matchDelivery = !ordersAdminFilter.deliveryId || o.delivery_id === ordersAdminFilter.deliveryId;
        return matchQuery && matchStatus && matchBuyer && matchSeller && matchDelivery;
    });
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const pageData = filtered.slice(start, end);
    renderOrdersTableAdmin(pageData);
    renderPagination('ordersPagination', total, page, pageSize, (p) => loadOrdersTableAdmin(p, pageSize));
}

function renderOrdersTableAdmin(data, targetEl) {
    const tbody = (typeof targetEl !== 'undefined' && targetEl) ? targetEl : (typeof misarGmRenderTarget === 'function' ? misarGmRenderTarget('ordersTableBody') : document.getElementById('ordersTableBody'));
    if (!tbody) return;
    if (!data.length) {
        tbody.innerHTML = '<tr><td colspan="8" style="text-align:center; padding:20px;">لا توجد طلبات</td></tr>';
        return;
    }
    tbody.innerHTML = data.map(o => {
        const statusMap = {
            'pending': 'قيد الانتظار',
            'confirmed': 'مؤكد',
            'prepared': 'تم التجهيز',
            'in_delivery': 'قيد التوصيل',
            'delivered': 'مكتمل',
            'cancelled': 'ملغي'
        };
        const statusText = statusMap[o.status] || o.status;
        return `<tr>
            <td>#${o.id.slice(0,8)}</td>
            <td>${escapeHTML(o.buyer?.name || 'غير معروف')}</td>
            <td>${escapeHTML(o.seller?.name || 'غير معروف')}</td>
            <td>${escapeHTML(o.delivery?.name || 'غير معين')}</td>
            <td>${o.total_price} ج.م</td>
            <td><span class="status-badge ${o.status}">${statusText}</span></td>
            <td>${new Date(o.created_at).toLocaleDateString('ar-EG')}</td>
            <td>
                <div class="action-group">
                    <button class="btn-sm view" onclick="viewOrderDetailsAdmin('${o.id}')"><i class="fas fa-eye"></i></button>
                    <button class="btn-sm edit" onclick="showOrderStatusModal('${o.id}')"><i class="fas fa-edit"></i></button>
                </div>
            </td>
        </tr>`;
    }).join('');
}

window.filterOrdersAdmin = function() {
    const input = document.getElementById('orderSearchInput') || document.getElementById('gm-orderSearchInput');
    ordersAdminFilter.query = input ? input.value.trim() : '';
    loadOrdersTableAdmin();
};

window.filterOrdersAdminByStatus = function(status) {
    ordersAdminFilter.status = status;
    // داخل لوحة المدير العام نستخدم #gm-tab-orders (لم تكن موجودة سابقًا)
    const scope = document.getElementById('gm-tab-orders') ? '#gm-tab-orders' : '#tab-orders';
    document.querySelectorAll(scope + ' .filter-btn').forEach(b => b.classList.remove('active'));
    const btns = document.querySelectorAll(scope + ' .filter-btn');
    const index = ['all','pending','confirmed','prepared','in_delivery','delivered','cancelled'].indexOf(status);
    if (btns[index]) btns[index].classList.add('active');
    loadOrdersTableAdmin();
};

window.viewOrderDetailsAdmin = function(orderId) {
    // عرض تفاصيل الطلب في مودال
    (async () => {
        const { data } = await supabaseClient.from('orders').select('*, buyer:buyer_id(*), seller:seller_id(*), delivery:delivery_id(*)').eq('id', orderId).single();
        if (data) {
            const buyer = data.buyer || {};
            const seller = data.seller || {};
            const delivery = data.delivery || {};
            document.getElementById('detailsContent').innerHTML = `
                <p><strong>رقم الطلب:</strong> #${data.id}</p>
                <p><strong>العميل:</strong> ${escapeHTML(buyer.name || 'غير معروف')} (${buyer.email || ''})</p>
                <p><strong>البائع:</strong> ${escapeHTML(seller.name || 'غير معروف')}</p>
                <p><strong>المندوب:</strong> ${escapeHTML(delivery.name || 'غير معين')}</p>
                <p><strong>المنتج:</strong> ${escapeHTML(data.product_name || '')}</p>
                <p><strong>الكمية:</strong> ${data.quantity}</p>
                <p><strong>الإجمالي:</strong> ${data.total_price} ج.م</p>
                <p><strong>الحالة:</strong> ${data.status}</p>
                <p><strong>تاريخ الطلب:</strong> ${new Date(data.created_at).toLocaleString('ar-EG')}</p>
                <p><strong>عنوان التوصيل:</strong> ${escapeHTML(data.shipping_address || '')}</p>
            `;
            document.getElementById('detailsModal').classList.add('active');
        }
    })();
};

window.showOrderStatusModal = function(orderId) {
    document.getElementById('orderStatusOrderId').value = orderId;
    document.getElementById('orderStatusModal').classList.add('active');
};

window.closeOrderStatusModal = function() {
    document.getElementById('orderStatusModal').classList.remove('active');
};

window.updateOrderStatusAdmin = async function() {
    const orderId = document.getElementById('orderStatusOrderId').value;
    const status = document.getElementById('orderStatusSelectAdmin').value;
    if (!orderId || !status) return;
    showLoading(true);
    try {
        await updateOrderStatusAdmin(orderId, status);
        showToast('تم تحديث حالة الطلب', 'success');
        closeOrderStatusModal();
        loadOrdersTableAdmin();
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        showLoading(false);
    }
};

// ====== دوال البلاغات ======
let reportsFilter = { query: '', status: 'all' };
async function loadReportsTable(page = 1, pageSize = 10) {
    const reports = await getAllReports();
    const filtered = reports.filter(r => {
        const q = reportsFilter.query.toLowerCase();
        const matchQuery = !q || r.target_type.toLowerCase().includes(q) ||
                           (r.reporter?.name && r.reporter.name.toLowerCase().includes(q)) ||
                           (r.reason && r.reason.toLowerCase().includes(q));
        const matchStatus = reportsFilter.status === 'all' || r.status === reportsFilter.status;
        return matchQuery && matchStatus;
    });
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const pageData = filtered.slice(start, end);
    renderReportsTable(pageData);
    renderPagination('reportsPagination', total, page, pageSize, (p) => loadReportsTable(p, pageSize));
}

function renderReportsTable(data) {
    const tbody = document.getElementById('reportsTableBody');
    if (!tbody) return;
    if (!data.length) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align:center; padding:20px;">لا توجد بلاغات</td></tr>';
        return;
    }
    tbody.innerHTML = data.map(r => {
        const statusMap = {
            'pending': 'قيد المراجعة',
            'approved': 'مقبول',
            'rejected': 'مرفوض'
        };
        const statusText = statusMap[r.status] || r.status;
        const typeMap = {
            'product': 'منتج',
            'property': 'عقار',
            'service': 'خدمة',
            'user': 'مستخدم'
        };
        const typeText = typeMap[r.target_type] || r.target_type;
        return `<tr>
            <td>${escapeHTML(r.reporter?.name || 'غير معروف')}</td>
            <td>${typeText}</td>
            <td>${escapeHTML(r.reason || '')}</td>
            <td>${new Date(r.created_at).toLocaleDateString('ar-EG')}</td>
            <td><span class="status-badge ${r.status}">${statusText}</span></td>
            <td>
                <div class="action-group">
                    ${r.status === 'pending' ? `
                        <button class="btn-sm approve" onclick="approveReport('${r.id}')"><i class="fas fa-check"></i></button>
                        <button class="btn-sm reject" onclick="rejectReport('${r.id}')"><i class="fas fa-times"></i></button>
                    ` : ''}
                    <button class="btn-sm view" onclick="viewReportDetails('${r.id}')"><i class="fas fa-eye"></i></button>
                    <button class="btn-sm delete" onclick="deleteReportContent('${r.id}')"><i class="fas fa-trash"></i></button>
                    <button class="btn-sm suspend" onclick="warnReportOwner('${r.id}')"><i class="fas fa-exclamation-triangle"></i></button>
                </div>
            </td>
        </tr>`;
    }).join('');
}

window.filterReports = function() {
    const input = document.getElementById('reportSearchInput');
    reportsFilter.query = input ? input.value.trim() : '';
    loadReportsTable();
};

window.filterReportsByStatus = function(status) {
    reportsFilter.status = status;
    document.querySelectorAll('#tab-reports .filter-btn').forEach(b => b.classList.remove('active'));
    const btns = document.querySelectorAll('#tab-reports .filter-btn');
    const index = ['all','pending','approved','rejected'].indexOf(status);
    if (btns[index]) btns[index].classList.add('active');
    loadReportsTable();
};

window.approveReport = async function(reportId) {
    if (!confirm('قبول هذا البلاغ؟')) return;
    showLoading(true);
    try {
        await updateReportStatus(reportId, 'approved');
        showToast('تم قبول البلاغ', 'success');
        loadReportsTable();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

window.rejectReport = async function(reportId) {
    if (!confirm('رفض هذا البلاغ؟')) return;
    showLoading(true);
    try {
        await updateReportStatus(reportId, 'rejected');
        showToast('تم رفض البلاغ', 'success');
        loadReportsTable();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

window.viewReportDetails = function(reportId) {
    showToast('عرض التفاصيل قيد التطوير', 'info');
};

window.deleteReportContent = function(reportId) {
    // حذف المحتوى المبلغ عنه (منتج/عقار/خدمة)
    if (!confirm('حذف المحتوى المبلغ عنه؟')) return;
    // سيتم تنفيذ حسب نوع البلاغ
    showToast('سيتم حذف المحتوى', 'info');
};

window.warnReportOwner = function(reportId) {
    // إرسال تحذير لصاحب المحتوى
    showToast('تم إرسال تحذير', 'success');
};

// ====== دوال سجل النشاط ======
let logsFilter = { query: '' };
async function loadLogsTable(page = 1, pageSize = 10) {
    const logs = await getAllActivityLogs();
    const filtered = logs.filter(l => {
        const q = logsFilter.query.toLowerCase();
        return !q || l.action_type.toLowerCase().includes(q) ||
               (l.admin?.name && l.admin.name.toLowerCase().includes(q));
    });
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const pageData = filtered.slice(start, end);
    renderLogsTable(pageData);
    renderPagination('logsPagination', total, page, pageSize, (p) => loadLogsTable(p, pageSize));
}

function renderLogsTable(data) {
    const tbody = document.getElementById('logsTableBody');
    if (!tbody) return;
    if (!data.length) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:20px;">لا توجد سجلات</td></tr>';
        return;
    }
    tbody.innerHTML = data.map(l => {
        const details = l.details ? JSON.stringify(l.details) : '';
        return `<tr>
            <td>${escapeHTML(l.admin?.name || 'غير معروف')}</td>
            <td>${escapeHTML(l.action_type)}</td>
            <td>${escapeHTML(details)}</td>
            <td>${new Date(l.created_at).toLocaleString('ar-EG')}</td>
        </tr>`;
    }).join('');
}

window.filterLogs = function() {
    const input = document.getElementById('logSearchInput');
    logsFilter.query = input ? input.value.trim() : '';
    loadLogsTable();
};

// ====== دوال الإشعارات ======
window.sendBulkNotification = async function() {
    const title = document.getElementById('notificationTitle').value.trim();
    const message = document.getElementById('notificationMessage').value.trim();
    const recipientType = document.getElementById('notificationRecipients').value;
    const specificEmail = document.getElementById('specificUserEmail').value.trim();

    if (!title || !message) {
        showToast('يرجى إدخال العنوان والرسالة', 'warning');
        return;
    }

    if (recipientType === 'specific' && !specificEmail) {
        showToast('يرجى إدخال البريد الإلكتروني للمستخدم', 'warning');
        return;
    }

    showLoading(true);
    try {
        const count = await sendBulkNotification(recipientType, title, message, specificEmail);
        showToast(`تم إرسال الإشعار إلى ${count} مستخدم`, 'success');
        document.getElementById('notificationTitle').value = '';
        document.getElementById('notificationMessage').value = '';
        document.getElementById('specificUserEmail').value = '';
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        showLoading(false);
    }
};

// ====== دوال الإعدادات ======
async function loadSettingsForm() {
    const container = document.getElementById('settingsForm');
    if (!container) return;
    const settings = await getAppSettings();
    const settingsMap = {};
    settings.forEach(s => settingsMap[s.setting_key] = s.setting_value);

    container.innerHTML = `
        <div class="input-group"><label class="input-label">اسم التطبيق</label><input type="text" id="setting_app_name" class="input-field" value="${escapeHTML(settingsMap.app_name || 'Misar Systems')}"></div>
        <div class="input-group"><label class="input-label">رسوم التوصيل الافتراضية (ج.م)</label><input type="number" id="setting_delivery_fee" class="input-field" value="${settingsMap.delivery_fee || 20}"></div>
        <div class="input-group"><label class="input-label">عمولة البائع (%)</label><input type="number" id="setting_seller_commission" class="input-field" value="${settingsMap.seller_commission || 5}"></div>
        <div class="input-group"><label class="input-label">عمولة المندوب (%)</label><input type="number" id="setting_delivery_commission" class="input-field" value="${settingsMap.delivery_commission || 10}"></div>
        <div class="input-group"><label class="input-label">الحد الأدنى للسحب (ج.م)</label><input type="number" id="setting_min_withdrawal" class="input-field" value="${settingsMap.min_withdrawal || 100}"></div>
    `;
}

window.saveAllSettings = async function() {
    const settings = [
        { setting_key: 'app_name', setting_value: document.getElementById('setting_app_name').value.trim() },
        { setting_key: 'delivery_fee', setting_value: document.getElementById('setting_delivery_fee').value.trim() },
        { setting_key: 'seller_commission', setting_value: document.getElementById('setting_seller_commission').value.trim() },
        { setting_key: 'delivery_commission', setting_value: document.getElementById('setting_delivery_commission').value.trim() },
        { setting_key: 'min_withdrawal', setting_value: document.getElementById('setting_min_withdrawal').value.trim() }
    ];
    showLoading(true);
    try {
        await saveAppSettings(settings);
        showToast('تم حفظ الإعدادات', 'success');
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        showLoading(false);
    }
};

// ====== دوال المناديب (جدول) ======
let deliveriesFilter = { query: '', status: 'all' };
async function loadDeliveriesTable(page = 1, pageSize = 10) {
    await loadPasswordsForTables();
    const deliveries = await getAllDeliveries();
    const filtered = deliveries.filter(d => {
        const q = deliveriesFilter.query.toLowerCase();
        const matchQuery = !q || (d.name && d.name.toLowerCase().includes(q)) ||
                           (d.phone && d.phone.includes(q)) ||
                           (d.governorate && d.governorate.toLowerCase().includes(q)) ||
                           (d.center && d.center.toLowerCase().includes(q)) ||
                           (d.status && d.status.toLowerCase().includes(q));
        const matchStatus = deliveriesFilter.status === 'all' || d.status === deliveriesFilter.status;
        return matchQuery && matchStatus;
    });
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const pageData = filtered.slice(start, end);
    renderDeliveriesTable(pageData);
    renderPagination('deliveriesPagination', total, page, pageSize, (p) => loadDeliveriesTable(p, pageSize));
}

function renderDeliveriesTable(data, targetEl) {
    const tbody = (typeof targetEl !== 'undefined' && targetEl) ? targetEl : (typeof misarGmRenderTarget === 'function' ? misarGmRenderTarget('deliveriesTableBody') : document.getElementById('deliveriesTableBody'));
    if (!tbody) return;
    if (!data.length) {
        tbody.innerHTML = '<tr><td colspan="12" style="text-align:center; padding:20px;">لا يوجد مناديب</td></tr>';
        return;
    }
    tbody.innerHTML = data.map(d => {
        const img = d.image_url ? `<img src="${d.image_url}" class="avatar-img" loading="lazy">` : '<i class="fas fa-user" style="font-size:1.5rem;"></i>';
        const statusMap = {
            'pending': 'قيد المراجعة',
            'approved': 'معتمد',
            'suspended': 'موقوف',
            'rejected': 'مرفوض'
        };
        const statusText = statusMap[d.status] || d.status;
        const lastLogin = d.last_login ? new Date(d.last_login).toLocaleDateString('ar-EG') : 'غير معروف';
        const orderCount = d.order_count || 0;
        return `<tr>
            <td>${img}</td>
            <td>${escapeHTML(d.name || 'غير معروف')}</td>
            <td>${escapeHTML(d.phone || '-')}</td>
            <td>${escapeHTML(d.email || '-')}</td>
            <td>${escapeHTML(d.governorate || '-')}</td>
            <td>${escapeHTML(d.center || '-')}</td>
            <td>${passwordCellHtml(d.id)}</td>
            <td>${orderCount > 0
                ? `<button class="pending-badge" style="cursor:pointer;border:none;" title="عرض طلبات هذا المندوب" onclick="openOrdersForUser('delivery','${d.id}', '${escapeHTML(d.name || '')}')">${orderCount}</button>`
                : `<span class="pending-badge">0</span>`}</td>
            <td>${new Date(d.created_at).toLocaleDateString('ar-EG')}</td>
            <td>${lastLogin}</td>
            <td><span class="status-badge ${d.status}">${statusText}</span></td>
            <td>
                <div class="action-group">
                    ${d.status === 'pending' ? `
                        <button class="btn-sm approve" onclick="approveDelivery('${d.id}')"><i class="fas fa-check"></i></button>
                        <button class="btn-sm reject" onclick="rejectDelivery('${d.id}')"><i class="fas fa-times"></i></button>
                    ` : ''}
                    ${d.status === 'approved' ? `<button class="btn-sm suspend" onclick="suspendDelivery('${d.id}')"><i class="fas fa-pause"></i></button>` : ''}
                    ${d.status === 'suspended' ? `<button class="btn-sm reactivate" onclick="reactivateDelivery('${d.id}')"><i class="fas fa-play"></i></button>` : ''}
                    <button class="btn-sm edit" onclick="editUser('${d.id}')"><i class="fas fa-edit"></i></button>
                    <button class="btn-sm view" onclick="viewUserDetails('${d.id}')"><i class="fas fa-eye"></i></button>
                    <button class="btn-sm contact" onclick="contactUser('${d.id}')"><i class="fas fa-phone"></i></button>
                    <button class="btn-sm message" onclick="messageUser('${d.id}')"><i class="fas fa-envelope"></i></button>
                    <button class="btn-sm delete" onclick="deleteDeliveryConfirm('${d.id}')"><i class="fas fa-trash"></i></button>
                </div>
            </td>
        </tr>`;
    }).join('');
}

window.filterDeliveries = function() {
    const input = document.getElementById('deliverySearchInput') || document.getElementById('gm-deliverySearchInput');
    deliveriesFilter.query = input ? input.value.trim() : '';
    loadDeliveriesTable();
};

window.filterDeliveriesByStatus = function(status) {
    deliveriesFilter.status = status;
    const scope = document.getElementById('gm-tab-delivery') ? '#gm-tab-delivery' : '#tab-deliveries';
    document.querySelectorAll(scope + ' .filter-btn').forEach(b => b.classList.remove('active'));
    const btns = document.querySelectorAll(scope + ' .filter-btn');
    const index = ['all','pending','approved','suspended','rejected'].indexOf(status);
    if (btns[index]) btns[index].classList.add('active');
    loadDeliveriesTable();
};

// ====== دوال العملاء (جدول) ======
let customersFilter = { query: '' };
async function loadCustomersTable(page = 1, pageSize = 10) {
    await loadPasswordsForTables();
    const clients = await getAllClients();
    const filtered = clients.filter(c => {
        const q = customersFilter.query.toLowerCase();
        return !q || (c.name && c.name.toLowerCase().includes(q)) ||
               (c.phone && c.phone.includes(q)) ||
               (c.email && c.email.toLowerCase().includes(q)) ||
               (c.governorate && c.governorate.toLowerCase().includes(q)) ||
               (c.center && c.center.toLowerCase().includes(q)) ||
               (c.address && c.address.toLowerCase().includes(q));
    });
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const pageData = filtered.slice(start, end);
    renderCustomersTable(pageData);
    renderPagination('customersPagination', total, page, pageSize, (p) => loadCustomersTable(p, pageSize));
}

function renderCustomersTable(data, targetEl) {
    const tbody = (typeof targetEl !== 'undefined' && targetEl) ? targetEl : (typeof misarGmRenderTarget === 'function' ? misarGmRenderTarget('customersTableBody') : document.getElementById('customersTableBody'));
    if (!tbody) return;
    if (!data.length) {
        tbody.innerHTML = '<tr><td colspan="10" style="text-align:center; padding:20px;">لا يوجد عملاء</td></tr>';
        return;
    }
    tbody.innerHTML = data.map(c => {
        const img = c.image_url ? `<img src="${c.image_url}" class="avatar-img" loading="lazy">` : '<i class="fas fa-user" style="font-size:1.5rem;"></i>';
        const orderCount = c.order_count || 0;
        return `<tr>
            <td>${img}</td>
            <td>${escapeHTML(c.name || 'غير معروف')}</td>
            <td>${escapeHTML(c.phone || '-')}</td>
            <td>${escapeHTML(c.email || '-')}</td>
            <td>${escapeHTML(c.governorate || '-')}</td>
            <td><strong style="color:#1a237e;">${escapeHTML(c.center || '-')}</strong></td>
            <td>${passwordCellHtml(c.id)}</td>
            <td>${orderCount > 0
                ? `<button class="pending-badge" style="cursor:pointer;border:none;" title="عرض طلبات هذا العميل" onclick="openOrdersForUser('buyer','${c.id}', '${escapeHTML(c.name || '')}')">${orderCount}</button>`
                : `<span class="pending-badge">0</span>`}</td>
            <td>${new Date(c.created_at).toLocaleDateString('ar-EG')}</td>
            <td>
                <div class="action-group">
                    <button class="btn-sm view" onclick="viewUserDetails('${c.id}')"><i class="fas fa-eye"></i></button>
                    <button class="btn-sm edit" onclick="editUser('${c.id}')"><i class="fas fa-edit"></i></button>
                    <button class="btn-sm suspend" onclick="suspendClient('${c.id}')"><i class="fas fa-pause"></i></button>
                    <button class="btn-sm delete" onclick="deleteClientConfirm('${c.id}')"><i class="fas fa-trash"></i></button>
                </div>
            </td>
        </tr>`;
    }).join('');
}

window.filterCustomers = function() {
    const input = document.getElementById('customerSearchInput') || document.getElementById('gm-customerSearchInput');
    customersFilter.query = input ? input.value.trim() : '';
    loadCustomersTable();
};

// ====== دوال البائعين (جدول) ======
let sellersFilter = { query: '', status: 'all' };
async function loadSellersTable(page = 1, pageSize = 10) {
    await loadPasswordsForTables();
    const sellers = await getAllSellers();
    const filtered = sellers.filter(s => {
        const q = sellersFilter.query.toLowerCase();
        const matchQuery = !q || (s.name && s.name.toLowerCase().includes(q)) ||
                           (s.username && s.username.toLowerCase().includes(q)) ||
                           (s.store_name && s.store_name.toLowerCase().includes(q)) ||
                           (s.phone && s.phone.includes(q)) ||
                           (s.email && s.email.toLowerCase().includes(q)) ||
                           (s.governorate && s.governorate.toLowerCase().includes(q)) ||
                           (s.center && s.center.toLowerCase().includes(q));
        const matchStatus = sellersFilter.status === 'all' || s.status === sellersFilter.status;
        return matchQuery && matchStatus;
    });
    const total = filtered.length;
    const start = (page - 1) * pageSize;
    const end = start + pageSize;
    const pageData = filtered.slice(start, end);
    renderSellersTable(pageData);
    renderPagination('sellersPagination', total, page, pageSize, (p) => loadSellersTable(p, pageSize));
}

function renderSellersTable(data, targetEl) {
    const tbody = (typeof targetEl !== 'undefined' && targetEl) ? targetEl : (typeof misarGmRenderTarget === 'function' ? misarGmRenderTarget('sellersTableBody') : document.getElementById('sellersTableBody'));
    if (!tbody) return;
    if (!data.length) {
        tbody.innerHTML = '<tr><td colspan="14" style="text-align:center; padding:20px;">لا يوجد بائعين</td></tr>';
        return;
    }
    tbody.innerHTML = data.map(s => {
        const img = s.image_url ? `<img src="${s.image_url}" class="avatar-img" loading="lazy">` : '<i class="fas fa-store" style="font-size:1.5rem;"></i>';
        const statusText = s.status === 'approved' ? 'نشط' : (s.status === 'suspended' ? 'موقوف' : 'غير معروف');
        const statusClass = s.status === 'approved' ? 'active' : (s.status === 'suspended' ? 'suspended' : '');
        const orderCount = s.order_count || 0;
        return `<tr>
            <td>${img}</td>
            <td>${escapeHTML(s.username || s.store_name || '-')}</td>
            <td>${escapeHTML(s.name || 'غير معروف')}</td>
            <td>${escapeHTML(s.phone || '-')}</td>
            <td>${escapeHTML(s.email || '-')}</td>
            <td>${escapeHTML(s.governorate || '-')}</td>
            <td><strong style="color:#1a237e;">${escapeHTML(s.center || '-')}</strong></td>
            <td>${passwordCellHtml(s.id)}</td>
            <td>${s.product_count || 0}</td>
            <td>${orderCount > 0
                    ? `<button class="pending-badge" style="cursor:pointer;border:none;" title="عرض طلبات هذا البائع" onclick="openOrdersForUser('seller','${s.id}', '${escapeHTML(s.name || '')}')">${orderCount}</button>`
                    : `<span class="pending-badge">0</span>`}</td>
            <td>${s.avg_rating ? s.avg_rating.toFixed(1) : '0'}</td>
            <td><span class="status-badge ${statusClass}">${statusText}</span></td>
            <td>${new Date(s.created_at).toLocaleDateString('ar-EG')}</td>
            <td>
                <div class="action-group">
                    <button class="btn-sm view" onclick="viewUserDetails('${s.id}')"><i class="fas fa-eye"></i></button>
                    <button class="btn-sm edit" onclick="editUser('${s.id}')"><i class="fas fa-edit"></i></button>
                    ${s.status === 'approved' ? `<button class="btn-sm suspend" onclick="suspendSeller('${s.id}')"><i class="fas fa-pause"></i></button>` :
                    `<button class="btn-sm reactivate" onclick="reactivateSeller('${s.id}')"><i class="fas fa-play"></i></button>`}
                    <button class="btn-sm delete" onclick="deleteSellerConfirm('${s.id}')"><i class="fas fa-trash"></i></button>
                    <button class="btn-sm contact" onclick="contactUser('${s.id}')"><i class="fas fa-phone"></i></button>
                </div>
            </td>
        </tr>`;
    }).join('');
}

window.filterSellers = function() {
    const input = document.getElementById('sellerSearchInput') || document.getElementById('gm-sellerSearchInput');
    sellersFilter.query = input ? input.value.trim() : '';
    loadSellersTable();
};

window.filterSellersByStatus = function(status) {
    sellersFilter.status = status;
    const scope = document.getElementById('gm-tab-sellers') ? '#gm-tab-sellers' : '#tab-sellers';
    document.querySelectorAll(scope + ' .filter-btn').forEach(b => b.classList.remove('active'));
    const btns = document.querySelectorAll(scope + ' .filter-btn');
    const index = ['all','approved','suspended'].indexOf(status);
    if (btns[index]) btns[index].classList.add('active');
    loadSellersTable();
};

// ============================================================
// الضغط على عدد الطلبات في جدول → فتح الطلبات مُفلترة على صاحبها
// ------------------------------------------------------------
// role: 'buyer' | 'seller' | 'delivery'
// يسجّل الفلتر ثم ينقل إلى تبويب الطلبات (يعمل في لوحتي المؤسس والمدير).
// ============================================================
window.openOrdersForUser = function (role, userId, displayName) {
    if (!userId) return;

    // إعادة تصفير الفلاتر والضبط على المستخدم المطلوب
    ordersAdminFilter.query = '';
    ordersAdminFilter.status = 'all';
    ordersAdminFilter.buyerId = (role === 'buyer') ? userId : null;
    ordersAdminFilter.sellerId = (role === 'seller') ? userId : null;
    ordersAdminFilter.deliveryId = (role === 'delivery') ? userId : null;

    const name = displayName ? ' - ' + displayName : '';
    const roleLabel = role === 'buyer' ? 'العميل' : (role === 'seller' ? 'البائع' : 'المندوب');
    if (typeof showToast === 'function') {
        showToast('عرض طلبات ' + roleLabel + name, 'info');
    }

    // إظهار شارة الفلتر النشط
    const bar = document.getElementById('ordersUserFilterBar');
    const txt = document.getElementById('ordersUserFilterText');
    if (bar && txt) {
        txt.textContent = 'طلبات ' + roleLabel + name;
        bar.style.display = 'flex';
    }

    // الانتقال للتبويب المناسب حسب اللوحة النشطة
    const inGm = (typeof misarIsGmContext === 'function' && misarIsGmContext());
    if (inGm) {
        if (typeof window.misarSwitchGmTab === 'function') window.misarSwitchGmTab('orders');
    } else {
        if (typeof window.switchFounderTab === 'function') window.switchFounderTab('orders');
    }
};

// إظهار شارة صغيرة توضّح وجود فلتر نشط على الطلبات
window.clearOrdersUserFilter = function () {
    ordersAdminFilter.buyerId = null;
    ordersAdminFilter.sellerId = null;
    ordersAdminFilter.deliveryId = null;
    const bar = document.getElementById('ordersUserFilterBar');
    if (bar) bar.style.display = 'none';
    loadOrdersTableAdmin();
};

// ====== دوال عامة للعمليات على المستخدمين ======
window.approveDelivery = async function(userId) {
    if (!confirm('قبول هذا المندوب؟')) return;
    showLoading(true);
    try {
        await updateDeliveryStatus(userId, 'approved');
        showToast('تم قبول المندوب', 'success');
        loadDeliveriesTable();
        loadPendingDeliveries();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

window.rejectDelivery = async function(userId) {
    if (!confirm('رفض هذا المندوب؟')) return;
    showLoading(true);
    try {
        await updateDeliveryStatus(userId, 'rejected');
        showToast('تم رفض المندوب', 'success');
        loadDeliveriesTable();
        loadPendingDeliveries();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

window.suspendDelivery = async function(userId) {
    if (!confirm('إيقاف هذا المندوب؟')) return;
    showLoading(true);
    try {
        await updateDeliveryStatus(userId, 'suspended');
        showToast('تم إيقاف المندوب', 'success');
        loadDeliveriesTable();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

window.reactivateDelivery = async function(userId) {
    if (!confirm('إعادة تفعيل هذا المندوب؟')) return;
    showLoading(true);
    try {
        await updateDeliveryStatus(userId, 'approved');
        showToast('تم إعادة تفعيل المندوب', 'success');
        loadDeliveriesTable();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

window.deleteDeliveryConfirm = async function(userId) {
    if (!confirm('حذف هذا المندوب نهائياً؟')) return;
    showLoading(true);
    try {
        await deleteDelivery(userId);
        showToast('تم حذف المندوب', 'success');
        loadDeliveriesTable();
        loadPendingDeliveries();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

window.suspendClient = async function(userId) {
    if (!confirm('إيقاف هذا العميل؟')) return;
    showLoading(true);
    try {
        await updateClientStatus(userId, 'suspended');
        showToast('تم إيقاف العميل', 'success');
        loadCustomersTable();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

window.deleteClientConfirm = async function(userId) {
    if (!confirm('⚠️ حذف حقيقي نهائي: سيُحذف حساب العميل وبياناته نهائياً ولا يمكن التراجع. هل أنت متأكد؟')) return;
    showLoading(true);
    try {
        await deleteClient(userId);
        showToast('تم حذف العميل', 'success');
        loadCustomersTable();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

window.suspendSeller = async function(userId) {
    if (!confirm('إيقاف هذا البائع؟')) return;
    showLoading(true);
    try {
        await updateSellerStatus(userId, 'suspended');
        showToast('تم إيقاف البائع', 'success');
        loadSellersTable();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

window.reactivateSeller = async function(userId) {
    if (!confirm('إعادة تفعيل هذا البائع؟')) return;
    showLoading(true);
    try {
        await updateSellerStatus(userId, 'approved');
        showToast('تم إعادة تفعيل البائع', 'success');
        loadSellersTable();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

window.deleteSellerConfirm = async function(userId) {
    if (!confirm('حذف هذا البائع نهائياً؟')) return;
    showLoading(true);
    try {
        await updateSellerStatus(userId, 'deleted');
        showToast('تم حذف البائع', 'success');
        loadSellersTable();
    } catch (err) { showToast(err.message, 'error'); }
    finally { showLoading(false); }
};

// ====== كلمات مرور الحسابات (المؤسس يراها دائماً؛ المدراء حسب سياسة المؤسس) ======
// خريطة كلمات المرور في الذاكرة (تُحمّل مرة عند فتح أي جدول مستخدمين)
window._passwordsMap = {};
window._passwordsVisibleToMe = false;

async function loadPasswordsForTables() {
    try {
        const { data, error } = await supabaseClient.from('account_credentials').select('user_id, plain_password');
        if (error) throw error;
        window._passwordsMap = {};
        (data || []).forEach(r => { window._passwordsMap[r.user_id] = r.plain_password || ''; });
        window._passwordsVisibleToMe = true;
    } catch (e) {
        console.warn('لا توجد صلاحية لقراءة كلمات المرور (طبيعي لو السياسة مطفية للمدراء):', e.message);
        window._passwordsVisibleToMe = false;
    }
}

// خلية كلمة المرور داخل الجدول (تظهر فقط لمن يملك صلاحية)
function passwordCellHtml(userId) {
    if (!window._passwordsVisibleToMe) return '<span style="color:#bbb;">••••</span>';
    const pwd = window._passwordsMap[userId] || '';
    if (!pwd) return '<span style="color:#bbb;">غير محددة</span>';
    return `<span class="pwd-text" data-pwd="${escapeHTML(pwd)}" style="direction:ltr; font-family:monospace;">${escapeHTML(pwd)}</span>`;
}

// ====== تعديل كلمة مرور حساب (المؤسس فقط) ======
window.editUserPassword = function(userId, userName) {
    const modal = document.getElementById('userEditModal');
    const pwdField = document.getElementById('editUserPassword');
    if (!modal || !pwdField) return;
    document.getElementById('editingUserId').value = userId;
    // نملأ الحقول الأخرى من بيانات المستخدم إن كانت متاحة
    pwdField.value = window._passwordsMap[userId] || '';
    const titleEl = document.getElementById('userEditModalTitle');
    if (titleEl && userName) titleEl.textContent = 'تعديل المستخدم: ' + userName + ' — كلمة المرور';
    modal.classList.add('active');
};

// حفظ كلمة مرور جديدة في جدول account_credentials (العرض فقط؛ المؤسس عبر RLS)
window.saveUserPassword = async function() {
    const userId = document.getElementById('editingUserId').value;
    const pwd = document.getElementById('editUserPassword').value;
    if (!userId) return;
    if (!pwd || pwd.length < 6) { showToast('كلمة المرور يجب أن تكون 6 أحرف على الأقل', 'warning'); return; }
    showLoading(true);
    try {
        const { error } = await supabaseClient
            .from('account_credentials')
            .upsert({ user_id: userId, plain_password: pwd, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
        if (error) throw error;
        window._passwordsMap[userId] = pwd;
        showToast('تم حفظ كلمة المرور', 'success');
        closeUserEditModal();
        // إعادة رسم الجدول النشط
        const activeTab = document.querySelector('.founder-tab.active, .gm-tab.active');
        const tabId = activeTab?.dataset.tab || '';
        if (tabId === 'sellers') loadSellersTable();
        else if (tabId === 'customers') loadCustomersTable();
        else if (tabId === 'deliveries' || tabId === 'delivery') loadDeliveriesTable();
    } catch (err) {
        showToast(err.message || 'تعذر حفظ كلمة المرور (قد تحتاج صلاحية المؤسس)', 'error');
    } finally { showLoading(false); }
};

// ====== سياسة إظهار كلمات المرور للمدراء (المؤسس فقط) ======
window.togglePasswordsToManagers = async function() {
    const cb = document.getElementById('policyShowPasswords');
    if (!cb) return;
    const value = cb.checked ? 'true' : 'false';
    try {
        const { error } = await supabaseClient
            .from('app_settings')
            .upsert({ setting_key: 'show_passwords_to_managers', setting_value: value, updated_at: new Date().toISOString() }, { onConflict: 'setting_key' });
        if (error) throw error;
        showToast(cb.checked ? 'تم تفعيل إظهار كلمات المرور للمدراء' : 'تم إخفاء كلمات المرور عن المدراء', 'success');
        await loadPasswordsForTables();
        // إعادة رسم الجداول الظاهرة
        if (typeof loadSellersTable === 'function') loadSellersTable();
    } catch (err) {
        cb.checked = !cb.checked;
        showToast('تعذر حفظ السياسة: ' + (err.message || ''), 'error');
    }
};

// ====== دوال المستخدمين (عرض كل التفاصيل / تعديل / اتصال) ======
window.viewUserDetails = function(userId) {
    (async () => {
        showLoading(true);
        try {
            const { data, error } = await supabaseClient.from('user_data').select('*').eq('id', userId).single();
            if (error || !data) throw (error || new Error('تعذر العثور على بيانات المستخدم'));

            // جلب كلمة المرور
            const pwd = window._passwordsMap[userId] || '';

            // جلب عدد الطلبات
            let orderCount = 0;
            try {
                const col = (data.account_type === 'seller') ? 'seller_id' : (data.account_type === 'delivery' ? 'delivery_id' : 'buyer_id');
                const { count } = await supabaseClient.from('orders').select('id', { count: 'exact' }).eq(col, userId);
                orderCount = count || 0;
            } catch (e) {}

            const accountTypeLabels = {
                'founder': 'مؤسس المنصة',
                'general_manager': 'مدير عام',
                'admin': 'مدير',
                'seller': 'بائع',
                'delivery': 'مندوب توصيل',
                'client': 'عميل'
            };

            const statusBadges = {
                'approved': '<span class="status-badge approved">نشط / معتمد</span>',
                'pending': '<span class="status-badge pending">قيد المراجعة</span>',
                'suspended': '<span class="status-badge suspended">موقوف</span>',
                'rejected': '<span class="status-badge rejected">مرفوض</span>',
                'deleted': '<span class="status-badge deleted">محذوف</span>'
            };

            const html = `
                <div style="display:flex; align-items:center; gap:15px; margin-bottom:15px; border-bottom:1px solid #e0e0e0; padding-bottom:15px;">
                    <div style="width:65px; height:65px; border-radius:50%; background:#e8eaf6; display:flex; align-items:center; justify-content:center; overflow:hidden; font-size:1.8rem; color:#1a237e; flex-shrink:0;">
                        ${data.image_url ? `<img src="${data.image_url}" style="width:100%; height:100%; object-fit:cover;">` : `<i class="fas fa-user"></i>`}
                    </div>
                    <div>
                        <h4 style="margin:0 0 5px; font-size:1.2rem; color:#1a237e;">${escapeHTML(data.name || 'بدون اسم')}</h4>
                        <div>${statusBadges[data.status] || data.status} | <span style="font-weight:600; color:#555;">${accountTypeLabels[data.account_type] || data.account_type}</span></div>
                    </div>
                </div>

                <div style="display:grid; grid-template-columns:1fr 1fr; gap:12px; font-size:0.92rem; line-height:1.6;">
                    <div><strong><i class="fas fa-phone" style="color:#1a237e;"></i> الهاتف:</strong><br>${data.phone ? `<a href="tel:${escapeHTML(data.phone)}">${escapeHTML(data.phone)}</a>` : '<span style="color:#999;">غير محدد</span>'}</div>
                    <div><strong><i class="fas fa-envelope" style="color:#1a237e;"></i> البريد:</strong><br>${data.email ? `<a href="mailto:${escapeHTML(data.email)}">${escapeHTML(data.email)}</a>` : '<span style="color:#999;">غير محدد</span>'}</div>

                    <div><strong><i class="fas fa-key" style="color:#e65100;"></i> كلمة المرور:</strong><br>${pwd ? `<code style="background:#f5f5f5; padding:2px 6px; border-radius:4px; font-family:monospace; font-weight:bold; color:#d84315;">${escapeHTML(pwd)}</code>` : '<span style="color:#999;">غير متوفرة</span>'}</div>
                    <div><strong><i class="fas fa-shopping-bag" style="color:#1a237e;"></i> عدد الطلبات:</strong><br><span class="pending-badge">${orderCount}</span></div>

                    <div><strong><i class="fas fa-map-marker-alt" style="color:#1a237e;"></i> المحافظة:</strong><br>${escapeHTML(data.governorate || 'غير محددة')}</div>
                    <div><strong><i class="fas fa-city" style="color:#1a237e;"></i> المركز / المدينة:</strong><br><strong style="color:#1a237e; font-size:1rem;">${escapeHTML(data.center || 'غير محدد')}</strong></div>

                    <div><strong><i class="fas fa-home" style="color:#1a237e;"></i> القرية / المنطقة:</strong><br>${escapeHTML(data.village || 'غير محدد')}</div>
                    <div><strong><i class="fas fa-store" style="color:#1a237e;"></i> اسم المتجر:</strong><br>${escapeHTML(data.store_name || data.username || '-')}</div>

                    <div style="grid-column:1 / -1; background:#f9f9f9; padding:8px 12px; border-radius:6px;"><strong><i class="fas fa-map" style="color:#1a237e;"></i> العنوان بالتفصيل:</strong><br>${escapeHTML(data.address || 'لا يوجد عنوان تفصيلي')}</div>
                    ${data.address_notes ? `<div style="grid-column:1 / -1; background:#fff8e1; padding:8px 12px; border-radius:6px;"><strong><i class="fas fa-sticky-note" style="color:#f57f17;"></i> ملاحظات العنوان:</strong><br>${escapeHTML(data.address_notes)}</div>` : ''}

                    <div><strong><i class="fas fa-calendar-alt" style="color:#1a237e;"></i> تاريخ التسجيل:</strong><br>${new Date(data.created_at).toLocaleDateString('ar-EG')}</div>
                    <div><strong><i class="fas fa-sign-in-alt" style="color:#1a237e;"></i> آخر دخول:</strong><br>${data.last_login ? new Date(data.last_login).toLocaleDateString('ar-EG') : 'غير معروف'}</div>
                </div>
            `;
            document.getElementById('detailsContent').innerHTML = html;
            document.getElementById('detailsModal').classList.add('active');
        } catch (err) {
            showToast(err.message, 'error');
        } finally {
            showLoading(false);
        }
    })();
};

window.editUser = function(userId) {
    (async () => {
        const { data } = await supabaseClient.from('user_data').select('*').eq('id', userId).single();
        if (data) {
            document.getElementById('editingUserId').value = data.id;
            document.getElementById('editUserName').value = data.name || '';
            document.getElementById('editUserPhone').value = data.phone || '';
            const emailField = document.getElementById('editUserEmail');
            if (emailField) emailField.value = data.email || '';
            document.getElementById('editUserGovernorate').value = data.governorate || '';
            document.getElementById('editUserCenter').value = data.center || '';
            const addrField = document.getElementById('editUserAddress');
            if (addrField) addrField.value = data.address || '';
            const notesField = document.getElementById('editUserAddressNotes');
            if (notesField) notesField.value = data.address_notes || '';
            const pwdField = document.getElementById('editUserPassword');
            if (pwdField) {
                pwdField.value = window._passwordsMap[data.id] || '';
            }
            const modalTitle = document.getElementById('userEditModalTitle');
            if (modalTitle) modalTitle.textContent = 'تعديل بيانات المستخدم: ' + (data.name || '');
            document.getElementById('userEditModal').classList.add('active');
        }
    })();
};

window.closeUserEditModal = function() {
    document.getElementById('userEditModal').classList.remove('active');
};

window.saveUserEdit = async function() {
    const userId = document.getElementById('editingUserId').value;
    const name = document.getElementById('editUserName').value.trim();
    const phone = document.getElementById('editUserPhone').value.trim();
    const emailField = document.getElementById('editUserEmail');
    const email = emailField ? emailField.value.trim() : '';
    const governorate = document.getElementById('editUserGovernorate').value.trim();
    const center = document.getElementById('editUserCenter').value.trim();
    const addrField = document.getElementById('editUserAddress');
    const address = addrField ? addrField.value.trim() : '';
    const notesField = document.getElementById('editUserAddressNotes');
    const address_notes = notesField ? notesField.value.trim() : '';
    const pwdField = document.getElementById('editUserPassword');
    const pwd = pwdField ? pwdField.value.trim() : '';

    if (!userId) return;
    showLoading(true);
    try {
        const updatePayload = {
            name, phone, governorate, center,
            updated_at: new Date()
        };
        if (email) updatePayload.email = email;
        if (address !== undefined) updatePayload.address = address;
        if (address_notes !== undefined) updatePayload.address_notes = address_notes;

        await supabaseClient.from('user_data').update(updatePayload).eq('id', userId);

        // إذا تم إدخال كلمة مرور جديدة، نحفظها تلقائياً أيضاً
        if (pwd && pwd.length >= 6) {
            try {
                await supabaseClient.from('account_credentials').upsert({
                    user_id: userId,
                    plain_password: pwd,
                    updated_at: new Date().toISOString()
                }, { onConflict: 'user_id' });
                window._passwordsMap[userId] = pwd;
            } catch (pErr) {
                console.warn('تعذر حفظ كلمة المرور في account_credentials:', pErr);
            }
        }

        showToast('تم تحديث بيانات المستخدم بنجاح', 'success');
        closeUserEditModal();
        // تحديث الجدول النشط
        const activeTab = document.querySelector('.founder-tab.active, .gm-tab.active');
        const tabId = activeTab?.dataset?.tab || '';
        if (tabId === 'deliveries' || tabId === 'delivery') loadDeliveriesTable();
        else if (tabId === 'customers' || tabId === 'users') loadCustomersTable();
        else if (tabId === 'sellers') loadSellersTable();
    } catch (err) {
        showToast(err.message, 'error');
    } finally {
        showLoading(false);
    }
};

window.contactUser = function(userId) {
    (async () => {
        const { data } = await supabaseClient.from('user_data').select('phone').eq('id', userId).single();
        if (data && data.phone) {
            window.location.href = `tel:${data.phone}`;
        } else {
            showToast('رقم الهاتف غير متوفر', 'warning');
        }
    })();
};

window.messageUser = function(userId) {
    (async () => {
        const { data } = await supabaseClient.from('user_data').select('email').eq('id', userId).single();
        if (data && data.email) {
            window.location.href = `mailto:${data.email}`;
        } else {
            showToast('البريد الإلكتروني غير متوفر', 'warning');
        }
    })();
};

// ====== مودال التأكيد ======
window.showConfirmModal = function(message, onConfirm) {
    document.getElementById('confirmMessage').textContent = message;
    const confirmBtn = document.getElementById('confirmActionBtn');
    confirmBtn.onclick = function() {
        closeConfirmModal();
        onConfirm();
    };
    document.getElementById('confirmModal').classList.add('active');
};

window.closeConfirmModal = function() {
    document.getElementById('confirmModal').classList.remove('active');
};

// ====== مودال التفاصيل ======
window.closeDetailsModal = function() {
    document.getElementById('detailsModal').classList.remove('active');
};

// ====== دالة ترقيم الصفحات ======
// سجل دوال الترقيم — نحفظ الدالة الأصلية ونستدعيها بالمعرّف بدل
// تحويلها إلى نص (الطريقة القديمة toString() كانت تفشل مع arrow functions
// ومع المتغيرات المحجوبة مثل pageSize، فلا تعمل أزرار الصفحات إطلاقاً).
if (!window.__misarPageHandlers) window.__misarPageHandlers = {};
if (!window.__misarPageHandlerSeq) window.__misarPageHandlerSeq = 0;

function renderPagination(containerId, total, currentPage, pageSize, onPageChange) {
    // داخل لوحة المدير العام نكتب في حاوية gm- المقابلة.
    let el = null;
    if (typeof misarIsGmContext === 'function' && misarIsGmContext()) {
        el = document.getElementById('gm-' + containerId);
    }
    const container = el || document.getElementById(containerId);
    if (!container) return;
    const totalPages = Math.ceil(total / pageSize);
    if (totalPages <= 1) {
        container.innerHTML = '';
        return;
    }

    // حفظ الدالة في السجل ثم الاستدعاء بالمعرّف من onclick.
    // هذا يتجنّب تماماً مشاكل toString() ويحفظ الـ closure والمتغيرات.
    const key = '__misarPage_' + (++window.__misarPageHandlerSeq);
    window.__misarPageHandlers[key] = onPageChange;

    // تنظيف معالجات قديمة لنفس الحاوية (تجنّب تراكم لا نهائي)
    container.dataset.pageHandlerKey = key;

    let html = '';
    for (let i = 1; i <= totalPages; i++) {
        html += `<button class="${i === currentPage ? 'active' : ''}" data-page="${i}" onclick="window.__misarPageClick('${key}', ${i})">${i}</button>`;
    }
    container.innerHTML = html;
}

// تصدير دالة الترقيم للاستخدام العام (تحتاجها لوحات الإدارة)
window.renderPagination = renderPagination;

// مُشغّل التنقل بين الصفحات (مُعرّف مرة واحدة)
window.__misarPageClick = function (key, page) {
    const fn = window.__misarPageHandlers && window.__misarPageHandlers[key];
    if (typeof fn === 'function') {
        try { fn(page); } catch (e) { console.error('خطأ في التنقل بين الصفحات:', e); }
    }
    // تنظيف: أزل المعالجات القديمة التي لم تعد مستخدمة
    const handlers = window.__misarPageHandlers || {};
    const keys = Object.keys(handlers);
    if (keys.length > 50) {
        keys.slice(0, keys.length - 50).forEach(k => { delete handlers[k]; });
    }
};
// ===================== تصدير الدوال العامة =====================
window.loadProductsFromDB = loadProductsFromDB;
window.loadFeaturedProducts = loadFeaturedProducts;
window.loadMarketProducts = loadMarketProducts;
window.filterMarketProducts = filterMarketProducts;
window.clearSearch = clearSearch;
window.createProductCard = createProductCard;
window.loadSellerProducts = loadSellerProducts;
window.addProduct = addProduct;
window.updateProduct = updateProduct;
window.deleteProduct = deleteProduct;
window.saveProduct = saveProduct;
window.previewMultipleImages = previewMultipleImages;
window.refreshSellerDashboard = refreshSellerDashboard;
window.updateSellerStats = updateSellerStats;
window.displaySellerProducts = displaySellerProducts;
window.displaySellerOrders = displaySellerOrders;
window.filterSellerProducts = filterSellerProducts;
window.filterSellerOrders = filterSellerOrders;
window.deleteSellerOrder = deleteSellerOrder;
window.hideSellerOrderLocally = hideSellerOrderLocally;
window.getVisibleSellerOrders = getVisibleSellerOrders;
window.switchSellerTab = switchSellerTab;
window.updateAnalytics = updateAnalytics;
window.showAddProductForm = showAddProductForm;
window.editProduct = editProduct;
window.confirmDelete = confirmDelete;
window.adjustStock = adjustStock;
window.viewOrderDetails = viewOrderDetails;
window.openSellerOrderFromPush = openSellerOrderFromPush;
window.updateOrderStatusFromModal = updateOrderStatusFromModal;
window.closeOrderModal = closeOrderModal;
window.closeProductModal = closeProductModal;
window.goToProductFormStep = goToProductFormStep;
window.onProductCategoryChange = onProductCategoryChange;
window.previewProductBeforePublish = previewProductBeforePublish;
window.autoSaveProductDraft = autoSaveProductDraft;
window.moveProductFormImage = moveProductFormImage;
window.removeProductFormImage = removeProductFormImage;
window.previewMultipleImages = previewMultipleImages;
window.showNotifications = showNotifications;
window.exportOrdersCSV = exportOrdersCSV;
window.confirmOrderSeller = confirmOrderSeller;
window.prepareOrderSeller = prepareOrderSeller;
window.loadServices = loadServices;
window.bookService = bookService;
window.addSellerStoreTools = addSellerStoreTools;
window.updateStoreTools = updateStoreTools;
window.getStoreUrl = getStoreUrl;
window.generateStoreQR = generateStoreQR;
window.copyStoreLink = copyStoreLink;
window.shareStoreLink = shareStoreLink;
window.showStorePage = showStorePage;
window.openProductDetailFromStore = openProductDetailFromStore;
window.togglePasswordVisibility = togglePasswordVisibility;  // ✅ إضافة الدالة الجديدة
// تصدير دوال إدارة المنتجات (المؤسس)
// ملاحظة: deleteProductAdmin موجودة في supabase.js ويتم تصديرها هناك
window.hardDeleteProductAdmin = hardDeleteProductAdmin;
window.deleteProductAdminConfirm = deleteProductAdminConfirm;
window.forceDeleteProductAdmin = forceDeleteProductAdmin;
window.loadProductsTableAdmin = loadProductsTableAdmin;
window.renderProductsTableAdmin = renderProductsTableAdmin;
window.filterProductsAdminData = filterProductsAdminData;
window.openCategory = openCategory;
window.loadCategoryProducts = loadCategoryProducts;
window.getCategoryNameByKey = getCategoryNameByKey;
window.filterMarketByCategory = filterMarketByCategory;
window.applyMarketFilters = applyMarketFilters;
window.productsAdminFilter = productsAdminFilter;