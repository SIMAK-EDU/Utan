/* =========================================================
   TAHAP 97: LIVE AUTO-UPDATE BERBASIS DOM MORPHING &
   CLICK-SAFE STABILIZER (js/live-morph-stabilizer.js)
   - ZERO UI/UX CHANGE: TIDAK MENGUBAH FUNGSI & TAMPILAN
   - SURGICAL DOM MORPHING UNTUK #app, #sb92-portal-overlay,
     #rt95-terpadu-root & #rt95-analisis-toggle-wrap
   - PRESERVASI MODUL PELENGKAP (TAHAP 90, 91, 92, 93, 95, 96)
   - CLICK-SAFE LIVE QUEUE: TAHAN ~1,2 DTK SAAT KURSOR/SENTUH AKTIF
     LALU TERAPKAN OTOMATIS BEGITU DIAM (LIVE AUTO-UPDATE)
   - LOGIN DOM FREEZE: ANTI KEDIP KARTU LOGIN SAAT AUTO-PULL CLOUD
   - ANTI DUPLIKAT LISTENER PADA ELEMEN YANG DIPERTAHANKAN
   - DIAGNOSTIK 1-BARIS DI CONSOLE: lm97Inspect()
   ========================================================= */

(function initLiveMorphStabilizerTahap97() {
    if (window._lm97Initialized) return;
    window._lm97Initialized = true;

    const MORPH_TARGET_IDS = new Set([
        'app',
        'sb92-portal-overlay',
        'rt95-terpadu-root',
        'rt95-analisis-toggle-wrap'
    ]);

    const PROTECTED_AUX_IDS = new Set([
        'saas96-hero-pane',
        'rt95-terpadu-root',
        'rt95-analisis-toggle-wrap',
        'sl91-teacher-cloud-bar',
        'ac90-console-deck',
        'sph85-bar-root'
    ]);

    const SEMANTIC_MATCH_CLASSES = [
        'ks-setor-shell',
        'ks-setor-topbar',
        'ks-setor-wrap',
        'sb92-top-alert',
        'sb92-welcome-card',
        'sph85-dash-panel',
        'sph85-dash-head',
        'sph85-dash-body',
        'rt95-shell-card',
        'rt95-head',
        'rt95-kpi-strip',
        'rt95-toolbar',
        'rt95-matrix-wrap',
        'rt95-analisis-banner'
    ];

    const state = {
        lastAppRoute: '',
        lastPointerMoveAt: 0,
        lastScrollAt: 0,
        lastUserClickAt: 0,
        lastHashChangeAt: 0,
        pointerDown: false,
        hoveringInteractive: false,
        inLiveBgRouteUpdate: false,
        morphEpoch: 1,
        queuedBgRouteUpdate: false,
        queuedSinceAt: 0,
        idleCheckTimer: 0,
        routeWrapped: false,
        studentPollWrapped: false,
        stats: {
            morphApplied: 0,
            identicalWipesSkipped: 0,
            loginFlickersBlocked: 0,
            clickSafeQueued: 0,
            clickSafeAutoFlushed: 0,
            auxNodesPreserved: 0,
            dupListenersPrevented: 0
        }
    };
    window._lm97State = state;

    const lastHtmlByEl = new WeakMap();
    const appListenerRegistry = new WeakMap(); // Element -> Map<type, Array<{fn, opts, capture, epoch}>>

    const innerHtmlDesc = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
    const nativeInnerHtmlGet = innerHtmlDesc?.get || null;
    const nativeInnerHtmlSet = innerHtmlDesc?.set || null;
    const nativeAddEventListener = EventTarget.prototype.addEventListener;
    const nativeRemoveEventListener = EventTarget.prototype.removeEventListener;

    // =========================================================
    // 1. CSS STABILITAS LAYOUT (TANPA MENGUBAH DESAIN)
    // =========================================================
    function ensureStabilizerStyles() {
        if (document.getElementById('lm97-morph-css')) return;
        const style = document.createElement('style');
        style.id = 'lm97-morph-css';
        style.textContent = `
            html {
                scrollbar-gutter: stable;
                overflow-y: scroll;
            }
            #app,
            #sb92-portal-overlay,
            #rt95-terpadu-root {
                overflow-anchor: auto;
            }
            /* Kunci baris & lebar tombol aksi di topbar Portal Siswa agar tidak turun 2 baris di HP */
            #sb92-portal-overlay .ks-setor-topbar button {
                white-space: nowrap;
            }
            #sb92-portal-overlay .ks-setor-topbar button[onclick*="sb92RefreshStudentData"] {
                min-width: 126px;
                text-align: center;
            }
            /* Indikator mikro tenang (hanya muncul bila antrean menunggu > 2,5 dtk saat sedang mengetik/modal) */
            #lm97-sync-hint {
                position: fixed;
                right: 16px;
                bottom: 16px;
                z-index: 1320;
                display: inline-flex;
                align-items: center;
                gap: 7px;
                padding: 6px 12px;
                border-radius: 999px;
                background: rgba(15, 23, 42, 0.88);
                color: #e2e8f0;
                border: 1px solid rgba(56, 189, 248, 0.45);
                font-size: 0.72rem;
                font-weight: 700;
                pointer-events: none;
                box-shadow: 0 6px 18px rgba(15, 23, 42, 0.22);
                opacity: 0;
                transition: opacity 0.18s ease;
            }
            #lm97-sync-hint.visible { opacity: 1; }
            #lm97-sync-hint i {
                width: 7px;
                height: 7px;
                border-radius: 50%;
                background: #38bdf8;
                display: inline-block;
            }
            @media print {
                #lm97-sync-hint { display: none !important; }
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    function getHashPath() {
        return (String(window.location.hash || '').replace(/^#/, '').split('?')[0] || '/').trim().toLowerCase();
    }

    function isLoginRoute(p) {
        return !p || p === '/' || p === '/login' || p === '/masuk' || p === '/auth' || /(login|daftar|register)/i.test(p);
    }

    function isStaffRoute(p) {
        return p.startsWith('/guru') || p.startsWith('/admin') || p.startsWith('/kepsek');
    }

    // =========================================================
    // 2. PELACAK INTERAKSI KURSOR, SENTUHAN & GULIR (CLICK-SAFE)
    // =========================================================
    function isInteractiveEl(el) {
        if (!el || el.nodeType !== 1) return false;
        return Boolean(el.closest('button, a, input, select, textarea, label, [role="button"], [onclick]'));
    }

    function isTypingOrModalOpen() {
        const ae = document.activeElement;
        if (ae && ae !== document.body && ae !== document.documentElement) {
            const tag = (ae.tagName || '').toUpperCase();
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ae.isContentEditable) {
                return true;
            }
        }
        const modal = document.querySelector('.modal-backdrop, .modal-box');
        if (modal) {
            const r = modal.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) return true;
        }
        return false;
    }

    function isClickSafeBusy() {
        if (state.pointerDown) return true;
        if (isTypingOrModalOpen()) return true;
        const now = Date.now();
        if ((now - state.lastPointerMoveAt) < 1150) return true;
        if ((now - state.lastScrollAt) < 1000) return true;
        if (state.hoveringInteractive && (now - state.lastPointerMoveAt) < 1700) return true;
        return false;
    }

    function updateQuietHint(show) {
        let el = document.getElementById('lm97-sync-hint');
        if (!show) {
            if (el) el.classList.remove('visible');
            return;
        }
        if (!el && document.body) {
            el = document.createElement('div');
            el.id = 'lm97-sync-hint';
            el.className = 'no-print';
            el.innerHTML = '<i></i><span>Menyelaraskan pembaruan data...</span>';
            document.body.appendChild(el);
        }
        if (el) el.classList.add('visible');
    }

    document.addEventListener('pointermove', (ev) => {
        state.lastPointerMoveAt = Date.now();
        state.hoveringInteractive = isInteractiveEl(ev.target);
    }, { capture: true, passive: true });

    document.addEventListener('pointerdown', (ev) => {
        state.pointerDown = true;
        state.lastUserClickAt = Date.now();
        state.lastPointerMoveAt = Date.now();
        state.hoveringInteractive = isInteractiveEl(ev.target);
    }, { capture: true, passive: true });

    document.addEventListener('pointerup', () => {
        state.pointerDown = false;
    }, { capture: true, passive: true });

    document.addEventListener('pointercancel', () => {
        state.pointerDown = false;
    }, { capture: true, passive: true });

    document.addEventListener('touchstart', () => {
        state.pointerDown = true;
        state.lastUserClickAt = Date.now();
        state.lastPointerMoveAt = Date.now();
    }, { capture: true, passive: true });

    document.addEventListener('touchend', () => {
        state.pointerDown = false;
        state.lastPointerMoveAt = Date.now();
    }, { capture: true, passive: true });

    document.addEventListener('click', () => {
        state.lastUserClickAt = Date.now();
    }, { capture: true, passive: true });

    document.addEventListener('keydown', () => {
        state.lastPointerMoveAt = Date.now();
    }, { capture: true, passive: true });

    window.addEventListener('scroll', () => {
        state.lastScrollAt = Date.now();
    }, { capture: true, passive: true });

    // =========================================================
    // 3. PELINDUNG ANTI-DUPLIKAT EVENT LISTENER SAAT MORPH #app
    // =========================================================
    function isInsideAppContent(node) {
        if (!node || node.nodeType !== 1) return false;
        const app = document.getElementById('app');
        if (!app || !app.contains(node)) return false;
        if (node.closest('#rt95-terpadu-root, #rt95-analisis-toggle-wrap, #saas96-hero-pane')) return false;
        return true;
    }

    EventTarget.prototype.addEventListener = function lm97TrackedAddListener(type, listener, options) {
        try {
            if (typeof listener === 'function' && isInsideAppContent(this)) {
                const capture = typeof options === 'boolean' ? options : Boolean(options && options.capture);
                let byType = appListenerRegistry.get(this);
                if (!byType) {
                    byType = new Map();
                    appListenerRegistry.set(this, byType);
                }
                let list = byType.get(type);
                if (!list) {
                    list = [];
                    byType.set(type, list);
                }

                // Saat live morph berjalan (epoch baru), lepas listener lama dari epoch sebelumnya agar tidak dobel!
                if (state.inLiveBgRouteUpdate && list.length > 0) {
                    const remaining = [];
                    for (const rec of list) {
                        if (rec.epoch < state.morphEpoch) {
                            nativeRemoveEventListener.call(this, type, rec.fn, rec.opts);
                            state.stats.dupListenersPrevented++;
                        } else {
                            remaining.push(rec);
                        }
                    }
                    list = remaining;
                    byType.set(type, list);
                }
                list.push({ fn: listener, opts: options, capture, epoch: state.morphEpoch });
            }
        } catch (e) {}
        return nativeAddEventListener.call(this, type, listener, options);
    };

    // =========================================================
    // 4. MESIN SURGICAL DOM MORPHING (PRESERVASI MODUL & SCROLL)
    // =========================================================
    function isProtectedAuxNode(node, parentEl) {
        if (!node || node.nodeType !== 1) return false;
        const id = String(node.id || '');
        const cls = String(node.className || '');

        if (id && PROTECTED_AUX_IDS.has(id)) return true;
        if (node.getAttribute('data-lm97-keep') === '1') return true;
        if (/^(spl93|sr84|sl91|ac90|rt95|saas96)[-_]/i.test(id)) return true;
        if (/\b(spl93|sr84|sl91|ac90)[-_]/i.test(cls)) return true;

        // Di dalam Portal Siswa (#sb92-portal-overlay main), pertahankan semua panel tambahan (Tahap 93 Jadwal/Presensi/Ekskul)
        if (parentEl && parentEl.tagName === 'MAIN' && parentEl.closest && parentEl.closest('#sb92-portal-overlay')) {
            if (!cls.includes('sb92-top-alert') && !cls.includes('sb92-welcome-card') && !cls.includes('sph85-dash-panel')) {
                return true;
            }
        }
        return false;
    }

    function getNodeMatchKey(node) {
        if (!node || node.nodeType !== 1) return '';
        if (node.id) return 'id:' + node.id;
        const tag = node.tagName;
        const cls = String(node.className || '');
        if (cls) {
            for (const sc of SEMANTIC_MATCH_CLASSES) {
                if (cls.includes(sc)) return `cls:${tag}:${sc}`;
            }
        }
        const sid = node.getAttribute('data-sid') || node.getAttribute('data-id') || node.getAttribute('data-key');
        if (sid) return `data:${tag}:${sid}`;
        return '';
    }

    function isFocusedFormControl(el) {
        const ae = document.activeElement;
        if (!ae || ae === document.body) return false;
        if (el === ae) return true;
        if (el.nodeType === 1 && el.contains(ae)) {
            const t = (ae.tagName || '').toUpperCase();
            if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT') return false; // biarkan kontainer lanjut, lindungi elemen inputnya saja
        }
        return false;
    }

    function syncAttributes(oldEl, newEl) {
        const oldAttrs = oldEl.attributes;
        const newAttrs = newEl.attributes;
        const keepFocusState = (oldEl === document.activeElement);

        // Hapus atribut yang tidak ada lagi di node baru (kecuali penanda runtime data-saas96 / data-rt95 / data-sl91)
        for (let i = oldAttrs.length - 1; i >= 0; i--) {
            const name = oldAttrs[i].name;
            if (name.startsWith('data-saas96-') || name.startsWith('data-rt95-') || name.startsWith('data-sl91-') || name.startsWith('data-lm97-')) {
                continue;
            }
            if (!newEl.hasAttribute(name)) {
                oldEl.removeAttribute(name);
            }
        }

        // Tambah / perbarui atribut yang berubah
        for (let i = 0; i < newAttrs.length; i++) {
            const { name, value } = newAttrs[i];
            if (keepFocusState && (name === 'value' || name === 'checked' || name === 'selected')) continue;
            if (oldEl.getAttribute(name) !== value) {
                oldEl.setAttribute(name, value);
            }
        }

        // Sinkron properti form hanya jika elemen TIDAK sedang diketik
        const tag = oldEl.tagName;
        if (!keepFocusState) {
            if (tag === 'INPUT' || tag === 'TEXTAREA') {
                if (oldEl.type === 'checkbox' || oldEl.type === 'radio') {
                    if (oldEl.checked !== newEl.checked) oldEl.checked = newEl.checked;
                } else if (oldEl.value !== newEl.value) {
                    oldEl.value = newEl.value;
                }
            } else if (tag === 'SELECT') {
                if (oldEl.value !== newEl.value) oldEl.value = newEl.value;
            }
        }
    }

    function morphSingleNode(oldNode, newNode) {
        if (oldNode.nodeType !== newNode.nodeType) {
            oldNode.replaceWith(newNode.cloneNode(true));
            return;
        }

        if (oldNode.nodeType === 3 || oldNode.nodeType === 8) {
            if (oldNode.nodeValue !== newNode.nodeValue) {
                oldNode.nodeValue = newNode.nodeValue;
            }
            return;
        }

        if (oldNode.nodeType !== 1) return;

        // Jangan morph tag berbeda atau elemen SVG lintas namespace
        if (oldNode.tagName !== newNode.tagName) {
            oldNode.replaceWith(newNode.cloneNode(true));
            return;
        }
        if (oldNode.tagName === 'SCRIPT') return;
        if (oldNode.tagName.toLowerCase() === 'svg') {
            if (oldNode.outerHTML !== newNode.outerHTML) {
                oldNode.replaceWith(newNode.cloneNode(true));
            }
            return;
        }

        // Lindungi input yang sedang difokuskan pengguna
        if (isFocusedFormControl(oldNode)) return;

        syncAttributes(oldNode, newNode);

        // Input/textarea/img/br/hr tidak perlu diff anak
        if (oldNode.tagName === 'INPUT' || oldNode.tagName === 'TEXTAREA' || oldNode.tagName === 'IMG') {
            return;
        }

        morphChildLists(oldNode, newNode);
    }

    function morphChildLists(oldParent, newParent) {
        const incoming = Array.from(newParent.childNodes);
        const existingAll = Array.from(oldParent.childNodes);

        // Pisahkan node pelengkap (auxiliary) agar tidak ikut terhapus oleh morph!
        const preservedAux = [];
        const existing = [];
        for (const n of existingAll) {
            if (isProtectedAuxNode(n, oldParent)) {
                preservedAux.push(n);
                state.stats.auxNodesPreserved++;
            } else {
                existing.push(n);
            }
        }

        // Indeks keyed node yang sudah ada
        const keyedOld = new Map();
        for (const n of existing) {
            const k = getNodeMatchKey(n);
            if (k && !keyedOld.has(k)) keyedOld.set(k, n);
        }

        const usedOld = new Set();
        let oldCursor = 0;

        for (let i = 0; i < incoming.length; i++) {
            const newChild = incoming[i];
            const newKey = getNodeMatchKey(newChild);
            let matchedOld = null;

            if (newKey && keyedOld.has(newKey) && !usedOld.has(keyedOld.get(newKey))) {
                matchedOld = keyedOld.get(newKey);
            } else {
                // Cari node sejenis terdekat dari cursor
                while (oldCursor < existing.length && usedOld.has(existing[oldCursor])) {
                    oldCursor++;
                }
                const cand = existing[oldCursor];
                if (cand && !usedOld.has(cand)) {
                    const candKey = getNodeMatchKey(cand);
                    if (!candKey || !newKey) {
                        if (cand.nodeType === newChild.nodeType && (cand.nodeType !== 1 || cand.tagName === newChild.tagName)) {
                            matchedOld = cand;
                        }
                    }
                }
            }

            if (matchedOld) {
                usedOld.add(matchedOld);
                morphSingleNode(matchedOld, newChild);
            } else {
                const clone = newChild.cloneNode(true);
                // Sisipkan tepat sebelum node non-aux berikutnya atau sebelum aux di bagian bawah
                let refNode = null;
                for (let j = oldCursor; j < existing.length; j++) {
                    if (!usedOld.has(existing[j]) && existing[j].parentNode === oldParent) {
                        refNode = existing[j];
                        break;
                    }
                }
                if (!refNode && preservedAux.length > 0 && oldParent.tagName === 'MAIN' && oldParent.closest('#sb92-portal-overlay')) {
                    refNode = preservedAux[0];
                }
                oldParent.insertBefore(clone, refNode);
            }
        }

        // Hapus sisa node lama yang tidak dipakai lagi (node auxiliary TIDAK pernah masuk daftar ini)
        for (const n of existing) {
            if (!usedOld.has(n) && n.parentNode === oldParent) {
                n.remove();
            }
        }
    }

    function captureContainerScrolls(rootEl) {
        const scrollers = [];
        if (rootEl && (rootEl.scrollTop > 0 || rootEl.scrollLeft > 0)) {
            scrollers.push({ el: rootEl, top: rootEl.scrollTop, left: rootEl.scrollLeft });
        }
        const inner = rootEl ? rootEl.querySelectorAll('.rt95-matrix-wrap, .rt83-matrix-scroll, .al82-table-scroll, .table-responsive') : [];
        inner.forEach(el => {
            if (el.scrollTop > 0 || el.scrollLeft > 0) {
                scrollers.push({ el, top: el.scrollTop, left: el.scrollLeft });
            }
        });
        return {
            winX: window.scrollX || window.pageXOffset || 0,
            winY: window.scrollY || window.pageYOffset || 0,
            scrollers
        };
    }

    function restoreContainerScrolls(snap) {
        if (!snap) return;
        requestAnimationFrame(() => {
            try {
                if (snap.winY > 0 || snap.winX > 0) window.scrollTo(snap.winX, snap.winY);
                snap.scrollers.forEach(s => {
                    if (s.el && document.contains(s.el)) {
                        s.el.scrollTop = s.top;
                        s.el.scrollLeft = s.left;
                    }
                });
            } catch (e) {}
        });
    }

    function applySurgicalMorph(targetEl, incomingHtml) {
        const htmlStr = String(incomingHtml ?? '');
        const prevHtml = lastHtmlByEl.get(targetEl);

        // Jika konten identik 100% dan elemen tidak kosong -> 0 sentuhan DOM!
        if (prevHtml === htmlStr && targetEl.childNodes.length > 0) {
            state.stats.identicalWipesSkipped++;
            return true;
        }

        const scrollSnap = captureContainerScrolls(targetEl);
        try {
            const tpl = document.createElement('template');
            tpl.innerHTML = htmlStr;
            morphChildLists(targetEl, tpl.content);
            lastHtmlByEl.set(targetEl, htmlStr);
            state.stats.morphApplied++;
            restoreContainerScrolls(scrollSnap);
            return true;
        } catch (err) {
            // Fallback aman ke native innerHTML jika ada struktur DOM tidak biasa
            nativeInnerHtmlSet.call(targetEl, htmlStr);
            lastHtmlByEl.set(targetEl, htmlStr);
            restoreContainerScrolls(scrollSnap);
            return false;
        }
    }

    // =========================================================
    // 5. INTERSEPTOR innerHTML SELEKTIF (FAST-PATH UNTUK 99,9% ELEMEN)
    // =========================================================
    if (nativeInnerHtmlGet && nativeInnerHtmlSet) {
        Object.defineProperty(Element.prototype, 'innerHTML', {
            configurable: true,
            enumerable: innerHtmlDesc.enumerable,
            get: function () {
                return nativeInnerHtmlGet.call(this);
            },
            set: function (val) {
                const id = this.id;
                if (!id || !MORPH_TARGET_IDS.has(id)) {
                    return nativeInnerHtmlSet.call(this, val);
                }

                const htmlStr = String(val ?? '');

                // 1. Portal Siswa, Rekap Terpadu & Pita Analisis: selalu morph bila sudah punya isi!
                if (id === 'sb92-portal-overlay' || id === 'rt95-terpadu-root' || id === 'rt95-analisis-toggle-wrap') {
                    if (this.childNodes.length > 0 && htmlStr.trim() !== '') {
                        applySurgicalMorph(this, htmlStr);
                        return;
                    }
                    nativeInnerHtmlSet.call(this, htmlStr);
                    lastHtmlByEl.set(this, htmlStr);
                    return;
                }

                // 2. Wadah Utama #app: morph saat pembaruan latar belakang di rute yang SAMA!
                if (id === 'app') {
                    const curPath = getHashPath();
                    const sameRoute = curPath === state.lastAppRoute;
                    const now = Date.now();
                    const isBgAuto = state.inLiveBgRouteUpdate || (
                        (now - state.lastUserClickAt) > 1100 &&
                        (now - state.lastHashChangeAt) > 900
                    );

                    // Di halaman Login, jangan biarkan auto-pull latar belakang menimpa kartu login yang sudah tampil!
                    if (isLoginRoute(curPath) && sameRoute && this.childNodes.length > 0 && isBgAuto) {
                        if (this.querySelector('input, form, button')) {
                            state.stats.loginFlickersBlocked++;
                            return;
                        }
                    }

                    // Di halaman Guru/Admin/Kepsek rute sama saat pembaruan latar -> SURGICAL MORPH!
                    if (sameRoute && this.childNodes.length > 0 && htmlStr.trim() !== '' && isBgAuto && !isLoginRoute(curPath)) {
                        applySurgicalMorph(this, htmlStr);
                        return;
                    }

                    state.lastAppRoute = curPath;
                    nativeInnerHtmlSet.call(this, htmlStr);
                    lastHtmlByEl.set(this, htmlStr);
                    return;
                }

                return nativeInnerHtmlSet.call(this, val);
            }
        });
    }

    // =========================================================
    // 6. CLICK-SAFE LIVE QUEUE PADA handleRouteChange & PORTAL SISWA
    // =========================================================
    function scheduleIdleLiveFlush(origRouteFn) {
        if (!state.queuedBgRouteUpdate) {
            state.queuedBgRouteUpdate = true;
            state.queuedSinceAt = Date.now();
            state.stats.clickSafeQueued++;
        }
        if (state.idleCheckTimer) return;

        state.idleCheckTimer = setInterval(() => {
            if (!state.queuedBgRouteUpdate) {
                clearInterval(state.idleCheckTimer);
                state.idleCheckTimer = 0;
                updateQuietHint(false);
                return;
            }

            if (isClickSafeBusy()) {
                // Tampilkan indikator mikro halus hanya jika menunggu lama (> 2,5 dtk saat sedang mengetik/modal)
                if ((Date.now() - state.queuedSinceAt) > 2500) {
                    updateQuietHint(true);
                }
                return;
            }

            // Kursor, sentuhan & input sudah diam -> terapkan live update mulus lewat DOM Morphing!
            state.queuedBgRouteUpdate = false;
            clearInterval(state.idleCheckTimer);
            state.idleCheckTimer = 0;
            updateQuietHint(false);
            state.stats.clickSafeAutoFlushed++;

            // Hapus pil manual Tahap 94 jika sempat muncul karena sekarang sudah diterapkan otomatis
            const oldPill = document.getElementById('sf94-update-pill');
            if (oldPill) oldPill.remove();

            state.inLiveBgRouteUpdate = true;
            state.morphEpoch++;
            try {
                origRouteFn.call(window);
            } finally {
                state.inLiveBgRouteUpdate = false;
            }
        }, 350);
    }

    function installOutermostLiveMorphHooks() {
        // A. Bungkus handleRouteChange di lapisan terluar (sesudah Tahap 94.2)
        if (!state.routeWrapped && typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isLm97Wrapped) {
            const origHandleRoute = window.handleRouteChange;
            window.handleRouteChange = function lm97LiveMorphRoute(...args) {
                const curPath = getHashPath();
                const now = Date.now();
                const isUserDriven = (now - state.lastUserClickAt) < 1200 || (now - state.lastHashChangeAt) < 900;
                const isSameRoute = curPath === state.lastAppRoute;
                const appEl = document.getElementById('app');

                // 1. Login DOM Freeze: halaman login sudah tampil & bukan aksi klik pengguna -> abaikan render ulang Cloud!
                if (isLoginRoute(curPath) && isSameRoute && !isUserDriven && appEl && appEl.querySelector('input, form, button')) {
                    state.stats.loginFlickersBlocked++;
                    return;
                }

                // 2. Halaman Guru / Admin / Kepsek pada rute sama (pembaruan latar belakang)
                if (isStaffRoute(curPath) && isSameRoute && !isUserDriven) {
                    if (isClickSafeBusy()) {
                        scheduleIdleLiveFlush(origHandleRoute);
                        return;
                    }
                    state.inLiveBgRouteUpdate = true;
                    state.morphEpoch++;
                    try {
                        return origHandleRoute.apply(this, args);
                    } finally {
                        state.inLiveBgRouteUpdate = false;
                    }
                }

                // 3. Navigasi normal oleh pengguna -> batalkan antrean lama & jalankan normal
                state.queuedBgRouteUpdate = false;
                updateQuietHint(false);
                state.lastAppRoute = curPath;
                return origHandleRoute.apply(this, args);
            };
            window.handleRouteChange._isLm97Wrapped = true;
            state.routeWrapped = true;
        }

        // B. Bungkus sb92RefreshStudentData (Portal Siswa) agar auto-poll 30 dtk menunggu sentuhan selesai
        if (!state.studentPollWrapped && typeof window.sb92RefreshStudentData === 'function' && !window.sb92RefreshStudentData._isLm97Wrapped) {
            const origRefreshStu = window.sb92RefreshStudentData;
            window.sb92RefreshStudentData = async function lm97ClickSafeStudentRefresh(notifyUser = false) {
                // Jika cek otomatis latar (bukan klik manual siswa) dan siswa sedang menyentuh/menggulir HP -> tunda sebentar
                if (!notifyUser && isClickSafeBusy()) {
                    setTimeout(() => {
                        if (document.getElementById('sb92-portal-overlay') && !isClickSafeBusy()) {
                            origRefreshStu.call(window, false);
                        }
                    }, 1800);
                    return;
                }
                return origRefreshStu.apply(this, arguments);
            };
            window.sb92RefreshStudentData._isLm97Wrapped = true;
            state.studentPollWrapped = true;
        }
    }

    // =========================================================
    // 7. DIAGNOSTIK CONSOLE (Ketik: lm97Inspect())
    // =========================================================
    window.lm97Inspect = function () {
        const info = {
            versi: 'Tahap 97 (Live Auto-Update DOM Morphing)',
            ruteAktif: state.lastAppRoute || getHashPath(),
            domMorphDiterapkan: state.stats.morphApplied,
            wipeIdentikDilewati: state.stats.identicalWipesSkipped,
            kedipLoginDicegah: state.stats.loginFlickersBlocked,
            updateDitahanSaatKlik: state.stats.clickSafeQueued,
            updateOtomatisSaatDiam: state.stats.clickSafeAutoFlushed,
            panelPelengkapDipertahankan: state.stats.auxNodesPreserved,
            listenerDobelDicegah: state.stats.dupListenersPrevented,
            hookAktif: `Route:${state.routeWrapped ? 'YA' : 'TIDAK'} | Siswa:${state.studentPollWrapped ? 'YA' : 'TIDAK'}`
        };
        console.table([info]);
        return info;
    };

    window.addEventListener('hashchange', () => {
        state.lastHashChangeAt = Date.now();
        state.queuedBgRouteUpdate = false;
        updateQuietHint(false);
    }, true);

    window.addEventListener('DOMContentLoaded', () => {
        ensureStabilizerStyles();
        state.lastAppRoute = getHashPath();
        setTimeout(installOutermostLiveMorphHooks, 820);
    });

    window.addEventListener('load', () => {
        ensureStabilizerStyles();
        setTimeout(installOutermostLiveMorphHooks, 420);
    });
})();
