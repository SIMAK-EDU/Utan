/* =========================================================
   TAHAP 98: PEMBERSIH BANNER DUPLIKAT + ITEM STUDIO AI/PDF/
   KISI-KISI DI SIDEBAR KIRI (js/guru-clean-sidebar-ui.js)
   - NON-DESTRUKTIF: MEMPERTAHANKAN SEMUA FUNGSI MODUL ASESMEN
   - TAMBAH 3 ITEM NATIVE DI SIDEBAR KIRI (EKOSISTEM ASESMEN & AI):
     1) Buat Soal AI
     2) Upload PDF Soal (AI)
     3) Kisi-Kisi, KKTP & Remedial
   - SEMBUNYIKAN BANNER 7 TOMBOL LAMA DI ATAS HALAMAN (ANTI BERANTAKAN)
   - TAMPILKAN 1 PIL RINGKAS "ISI OTOMATIS" KHUSUS PENILAIAN AKADEMIK
   - PERBAIKI BREADCRUMB PENILAIAN DPL & HILANGKAN PIL CLOUD GANDA
   - KOMPATIBEL PENUH DENGAN DOM MORPHING TAHAP 97 (data-lm97-keep="1")
   - DIAGNOSTIK CONSOLE: cs98Inspect()
   ========================================================= */

(function initCleanSidebarAndBannerTahap98() {
    if (window._cs98Initialized) return;
    window._cs98Initialized = true;

    const HARVEST_STORAGE_KEY = 'cs98_harvested_triggers_v1';

    const SIDEBAR_TOOLS = [
        {
            id: 'ai-soal',
            icon: '✨',
            label: 'Buat Soal AI',
            btnMatchRx: /buat\s*soal\s*ai/i,
            winFnRx: /(?:^ai\d*|^as\d*|soalai).*(?:open|modal|studio|show|start|generator)|^open.*ai.*soal/i,
            fallbackRoutes: ['/guru/bank-soal', '/guru/intrakurikuler/penilaian']
        },
        {
            id: 'pdf-soal',
            icon: '📄',
            label: 'Upload PDF Soal (AI)',
            btnMatchRx: /upload\s*pdf\s*soal/i,
            winFnRx: /(?:^pdf\d*|^ps\d*|pdfsoal).*(?:open|modal|upload|studio|show|start)|^open.*pdf.*soal/i,
            fallbackRoutes: ['/guru/bank-soal', '/guru/intrakurikuler/penilaian']
        },
        {
            id: 'kisi-remedial',
            icon: '📋',
            label: 'Kisi-Kisi, KKTP & Remedial',
            btnMatchRx: /kisi[\s-]*kisi.*kktp|kisi[\s-]*kisi.*remedial|perangkat\s*asesmen/i,
            winFnRx: /(?:^pa\d*|^pr\d*|^rm\d*|^rr\d*|^kk\d*).*(?:open|modal|studio|show|kisi|remedial|perangkat)|^open.*(?:kisi|kktp|remedial|perangkat)/i,
            fallbackRoutes: ['/guru/analisis-nilai', '/guru/intrakurikuler/penilaian']
        }
    ];

    const BANNER_BTN_RX = /rakit\s*dari\s*bank\s*soal|buat\s*soal\s*ai|upload\s*pdf\s*soal|analisis\s*nilai\s*&\s*bobot|kisi[\s-]*kisi.*kktp|brankas\s*rekap/i;

    const state = {
        harvestedOnclick: {},
        pendingToolId: '',
        pendingSinceAt: 0,
        obsTimer: 0,
        hiddenBannerCount: 0,
        sidebarInjected: false,
        cloudBadgeCleaned: false,
        breadcrumbFixed: false
    };
    window._cs98State = state;

    // Muat trigger onclick yang pernah dipanen di sesi tab ini agar langsung aktif dari halaman mana pun
    try {
        const saved = sessionStorage.getItem(HARVEST_STORAGE_KEY);
        if (saved && saved[0] === '{') {
            state.harvestedOnclick = JSON.parse(saved) || {};
        }
    } catch (e) {}

    function saveHarvested() {
        try {
            sessionStorage.setItem(HARVEST_STORAGE_KEY, JSON.stringify(state.harvestedOnclick));
        } catch (e) {}
    }

    // =========================================================
    // 1. INJEKSI CSS PEMBERSIH (NON-DESTRUKTIF & ANTI-JITTER)
    // =========================================================
    function ensureStyles() {
        if (document.getElementById('cs98-clean-css')) return;
        const style = document.createElement('style');
        style.id = 'cs98-clean-css';
        style.textContent = `
            /* Sembunyikan banner 7 tombol lama tanpa menghapusnya dari DOM (fungsi tetap hidup!) */
            [data-cs98-hidden-banner="1"] {
                display: none !important;
            }

            /* Sembunyikan pil Cloud mengambang ganda di pojok bawah saat bar atas sudah punya lencana Cloud */
            [data-cs98-dup-cloud="1"] {
                display: none !important;
            }

            /* Pil ringkas khusus tombol "Isi Otomatis" di halaman Penilaian Akademik (bukan DPL) */
            #cs98-autofill-bar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                flex-wrap: wrap;
                margin: 0 0 12px;
                padding: 9px 14px;
                border-radius: 12px;
                background: #f0fdf4;
                border: 1px solid #bbf7d0;
                font-size: 0.8rem;
                color: #166534;
            }
            #cs98-autofill-bar button {
                padding: 6px 12px;
                border-radius: 9px;
                border: 1px solid #86efac;
                background: #ffffff;
                color: #15803d;
                font-size: 0.78rem;
                font-weight: 800;
                cursor: pointer;
                transition: background 0.14s ease, border-color 0.14s ease;
            }
            #cs98-autofill-bar button:hover {
                background: #dcfce7;
                border-color: #4ade80;
            }

            /* Gaya fallback rapi jika sidebar memakai tombol standar */
            .cs98-sb-fallback-btn {
                width: 100%;
                display: flex;
                align-items: center;
                gap: 9px;
                padding: 8px 12px;
                margin: 2px 0;
                border: none;
                border-radius: 10px;
                background: transparent;
                color: inherit;
                font-size: 0.82rem;
                font-weight: 600;
                text-align: left;
                cursor: pointer;
                transition: background 0.14s ease;
            }
            .cs98-sb-fallback-btn:hover {
                background: rgba(59, 130, 246, 0.1);
            }
            @media print {
                #cs98-autofill-bar { display: none !important; }
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    function getHashPath() {
        return (String(window.location.hash || '').replace(/^#/, '').split('?')[0] || '/').trim().toLowerCase();
    }

    function isTeacherRoute(p) {
        return p.startsWith('/guru');
    }

    function isPenilaianDplRoute(p) {
        return p.includes('penilaian-dpl') || p.includes('/dpl');
    }

    function isAcademicGradingRoute(p) {
        if (isPenilaianDplRoute(p)) return false;
        return /^\/guru\/intrakurikuler\/penilaian(?:\/|$)/i.test(p) || /^\/guru\/penilaian-akademik/i.test(p);
    }

    // =========================================================
    // 2. PEMANEN TRIGGER & EKSEKUTOR 3 ALAT STUDIO DARI SIDEBAR
    // =========================================================
    function harvestButtonsFromNode(container) {
        if (!container) return;
        const btns = container.querySelectorAll('button, a');
        btns.forEach(btn => {
            if (btn.hasAttribute('data-cs98-item')) return;
            const txt = (btn.textContent || '').trim();
            const onclk = (btn.getAttribute('onclick') || '').trim();
            if (!txt) return;

            SIDEBAR_TOOLS.forEach(tool => {
                if (tool.btnMatchRx.test(txt) && onclk && state.harvestedOnclick[tool.id] !== onclk) {
                    state.harvestedOnclick[tool.id] = onclk;
                    saveHarvested();
                }
            });
        });
    }

    function findLiveButtonForTool(tool) {
        const allBtns = document.querySelectorAll('button, a');
        for (const btn of allBtns) {
            if (btn.hasAttribute('data-cs98-item') || btn.closest('#cs98-autofill-bar')) continue;
            const txt = (btn.textContent || '').trim();
            if (tool.btnMatchRx.test(txt)) return btn;
        }
        return null;
    }

    function findWindowFunctionForTool(tool) {
        const excludeRx = /close|save|delete|remove|render|inspect|debug|init|state|handle|route|sync|pull|push/i;
        try {
            const keys = Object.keys(window);
            for (const k of keys) {
                if (typeof window[k] !== 'function') continue;
                if (excludeRx.test(k)) continue;
                if (tool.winFnRx.test(k)) return { name: k, fn: window[k] };
            }
        } catch (e) {}
        return null;
    }

    function getActiveClassIdHint() {
        try {
            const c = window.GuruAsesmenCore;
            if (c && typeof c.getSession === 'function' && typeof c.getSchoolAndClasses === 'function') {
                const sess = c.getSession();
                const { allowedClasses } = c.getSchoolAndClasses(sess);
                if (allowedClasses && allowedClasses[0]?.id) return allowedClasses[0].id;
            }
        } catch (e) {}
        return '';
    }

    function executeToolNow(toolId, allowRouteFallback = true) {
        const tool = SIDEBAR_TOOLS.find(t => t.id === toolId);
        if (!tool) return false;

        // 1. Prioritas 1: Klik langsung tombol asli di DOM (termasuk di banner tersembunyi)
        const liveBtn = findLiveButtonForTool(tool);
        if (liveBtn) {
            harvestButtonsFromNode(liveBtn.parentElement);
            liveBtn.click();
            state.pendingToolId = '';
            return true;
        }

        // 2. Prioritas 2: Jalankan handler onclick yang sudah dipanen sebelumnya
        const harvested = state.harvestedOnclick[tool.id];
        if (harvested) {
            try {
                const runner = new Function(harvested);
                runner.call(window);
                state.pendingToolId = '';
                return true;
            } catch (err) {
                console.warn('[Tahap 98 - Harvested Runner Fallback]', tool.id, err);
            }
        }

        // 3. Prioritas 3: Deteksi fungsi global modul di window
        const winHit = findWindowFunctionForTool(tool);
        if (winHit) {
            try {
                const cid = getActiveClassIdHint();
                if (winHit.fn.length >= 1 && cid) winHit.fn(cid);
                else winHit.fn();
                state.pendingToolId = '';
                return true;
            } catch (err) {
                console.warn('[Tahap 98 - Window Fn Fallback]', winHit.name, err);
            }
        }

        // 4. Prioritas 4: Arahkan ke halaman yang memuat tombol studio, lalu buka otomatis begitu termuat
        if (allowRouteFallback) {
            state.pendingToolId = tool.id;
            state.pendingSinceAt = Date.now();
            const curP = getHashPath();
            const nextRoute = tool.fallbackRoutes.find(r => !curP.startsWith(r)) || tool.fallbackRoutes[0];
            if (typeof window.navigateTo === 'function') {
                window.navigateTo(nextRoute);
            } else {
                window.location.hash = '#' + nextRoute;
            }
            return true;
        }

        return false;
    }
    window.cs98OpenTool = executeToolNow;

    function processPendingToolOpen() {
        if (!state.pendingToolId) return;
        if ((Date.now() - state.pendingSinceAt) > 4500) {
            state.pendingToolId = '';
            return;
        }
        const tool = SIDEBAR_TOOLS.find(t => t.id === state.pendingToolId);
        if (!tool) {
            state.pendingToolId = '';
            return;
        }
        const liveBtn = findLiveButtonForTool(tool);
        if (liveBtn) {
            harvestButtonsFromNode(liveBtn.parentElement);
            state.pendingToolId = '';
            setTimeout(() => liveBtn.click(), 60);
        }
    }

    // =========================================================
    // 3. SEMBUNYIKAN BANNER 7 TOMBOL LAMA & TOMBOL RINGKAS AKADEMIK
    // =========================================================
    function findLegacyAssessmentBanner() {
        const appEl = document.getElementById('app');
        if (!appEl) return null;

        // Cari teks judul khas banner lama: "Analisis Butir Soal & Studio Perangkat Asesmen"
        const candidates = appEl.querySelectorAll('h2, h3, h4, strong, div');
        for (const el of candidates) {
            if (el.closest('#rt95-terpadu-root, #cs98-autofill-bar, aside, nav')) continue;
            if (el.children.length > 3) continue;
            const txt = (el.textContent || '').trim();
            if (!/analisis\s*butir\s*soal\s*&\s*studio\s*perangkat\s*asesmen/i.test(txt)) continue;

            // Naik ke kontainer kartu banner terkecil yang memuat judul + tombol-tombolnya
            let cur = el.parentElement;
            let hops = 0;
            while (cur && cur !== appEl && cur !== document.body && hops < 6) {
                if (cur.tagName === 'MAIN') break;
                const btns = Array.from(cur.querySelectorAll('button, a'));
                const matchedBtns = btns.filter(b => BANNER_BTN_RX.test(b.textContent || ''));
                const hasMainContent = Boolean(cur.querySelector('table')) || /2\.5\s*penilaian\s*dpl/i.test(cur.textContent || '');
                if (matchedBtns.length >= 2 && !hasMainContent) {
                    return cur;
                }
                cur = cur.parentElement;
                hops++;
            }
        }
        return null;
    }

    function cleanupLegacyBannerAndMountAutofill() {
        const p = getHashPath();
        const existingBar = document.getElementById('cs98-autofill-bar');

        if (!isTeacherRoute(p)) {
            if (existingBar) existingBar.remove();
            return;
        }

        const banner = findLegacyAssessmentBanner();
        if (banner) {
            harvestButtonsFromNode(banner);
            if (banner.getAttribute('data-cs98-hidden-banner') !== '1') {
                banner.setAttribute('data-cs98-hidden-banner', '1');
                state.hiddenBannerCount++;
            }

            // Khusus Penilaian Akademik (BUKAN Penilaian DPL): tampilkan 1 pil ringkas untuk "Isi Otomatis"
            if (isAcademicGradingRoute(p)) {
                const autoBtn = Array.from(banner.querySelectorAll('button')).find(b =>
                    /isi\s*otomatis/i.test(b.textContent || '')
                );
                if (autoBtn) {
                    let bar = document.getElementById('cs98-autofill-bar');
                    if (!bar) {
                        bar = document.createElement('div');
                        bar.id = 'cs98-autofill-bar';
                        bar.className = 'no-print';
                        bar.setAttribute('data-lm97-keep', '1');
                        bar.innerHTML = `
                            <span>✨ <strong>Sinkron Analisis Butir Soal:</strong> Ambil skor hasil analisis soal langsung ke kolom nilai ini.</span>
                            <button type="button" id="cs98-autofill-trigger">⚡ Isi Otomatis ke Kolom Nilai</button>
                        `;
                        banner.insertAdjacentElement('afterend', bar);
                    }
                    const trigger = bar.querySelector('#cs98-autofill-trigger');
                    if (trigger) {
                        trigger.onclick = () => autoBtn.click();
                    }
                    return;
                }
            }
        }

        if (!isAcademicGradingRoute(p) && existingBar) {
            existingBar.remove();
        }
    }

    // =========================================================
    // 4. TAMBAH 3 ITEM NATIVE KE SIDEBAR KIRI (EKOSISTEM ASESMEN)
    // =========================================================
    function findSidebarAnchorItem() {
        const sidebars = Array.from(document.querySelectorAll('aside, nav, [id*="sidebar" i], [class*="sidebar" i], [id*="gp79" i]'));
        const anchorRx = /^(?:[^\w]*)(bank\s*soal|analisis\s*nilai|rekap\s*penilaian)/i;

        for (const sb of sidebars) {
            if (sb.closest('#app main, .modal-box, #sb92-portal-overlay')) continue;
            const rect = sb.getBoundingClientRect();
            // Pastikan benar-benar panel vertikal di sisi kiri (bukan topbar horizontal)
            if (rect.width === 0 || rect.height < 180 || rect.left > 120) continue;

            const items = Array.from(sb.querySelectorAll('button, a')).filter(el => !el.hasAttribute('data-cs98-item'));
            // Utamakan tepat di bawah "Bank Soal" atau "Analisis Nilai"
            let anchor = items.find(el => /bank\s*soal/i.test((el.textContent || '').trim()));
            if (!anchor) anchor = items.find(el => /analisis\s*nilai/i.test((el.textContent || '').trim()));
            if (!anchor) anchor = items.find(el => anchorRx.test((el.textContent || '').trim()));

            if (anchor && anchor.parentElement) {
                return { sidebar: sb, container: anchor.parentElement, anchor };
            }
        }
        return null;
    }

    function createClonedSidebarButton(anchor, tool) {
        const btn = anchor.cloneNode(true);
        btn.removeAttribute('id');
        btn.removeAttribute('href');
        btn.removeAttribute('onclick');
        btn.setAttribute('data-cs98-item', tool.id);
        btn.setAttribute('data-lm97-keep', '1');
        btn.setAttribute('title', tool.label);
        if (btn.tagName === 'BUTTON') btn.setAttribute('type', 'button');

        // Hapus kelas status aktif agar tidak menyala biru bersamaan dengan halaman aktif
        btn.classList.remove('active', 'is-active', 'selected', 'current');
        btn.removeAttribute('aria-current');

        // Cari anak span/elemen untuk ikon & teks agar kompatibel saat sidebar diciutkan!
        const childEls = Array.from(btn.children).filter(el => el.tagName !== 'SCRIPT' && el.tagName !== 'STYLE');
        if (childEls.length >= 2) {
            // Span 1 = ikon, Span 2 = teks label, hapus span badge ke-3 bila ada
            childEls[0].textContent = tool.icon;
            childEls[1].textContent = tool.label;
            for (let i = 2; i < childEls.length; i++) {
                childEls[i].remove();
            }
        } else {
            btn.textContent = `${tool.icon} ${tool.label}`;
            if (!btn.className) btn.className = 'cs98-sb-fallback-btn';
        }

        btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            executeToolNow(tool.id, true);
        });

        return btn;
    }

    function injectStudioItemsIntoLeftSidebar() {
        const p = getHashPath();
        if (!isTeacherRoute(p)) return;

        const found = findSidebarAnchorItem();
        if (!found) return;

        const { container, anchor } = found;
        let insertAfter = anchor;

        SIDEBAR_TOOLS.forEach(tool => {
            let existing = container.querySelector(`[data-cs98-item="${tool.id}"]`);
            if (!existing) {
                // Pastikan tidak duplikat jika sidebar bawaan sudah punya teks persis sama
                const dupNative = Array.from(container.querySelectorAll('button, a')).find(el =>
                    !el.hasAttribute('data-cs98-item') && tool.btnMatchRx.test((el.textContent || '').trim())
                );
                if (dupNative) return;

                existing = createClonedSidebarButton(anchor, tool);
                if (insertAfter.nextSibling) {
                    container.insertBefore(existing, insertAfter.nextSibling);
                } else {
                    container.appendChild(existing);
                }
                state.sidebarInjected = true;
            }
            insertAfter = existing;
        });
    }

    // =========================================================
    // 5. PERBAIKI BREADCRUMB PENILAIAN DPL & PIL CLOUD GANDA
    // =========================================================
    function fixPenilaianDplBreadcrumb() {
        const p = getHashPath();
        if (!isPenilaianDplRoute(p)) return;

        const topNodes = document.querySelectorAll('header *, [class*="topbar" i] *, [id*="gp79" i] *');
        for (const el of topNodes) {
            if (el.closest('#app main, aside')) continue;
            const rect = el.getBoundingClientRect();
            if (rect.height === 0 || rect.top > 90) continue;

            const txt = (el.textContent || '').trim();
            if (/ekosistem\s*asesmen/i.test(txt) && /penilaian\s*akademik/i.test(txt) && txt.length < 90) {
                // Ganti pada leaf-node agar struktur styling pembatas tetap terjaga
                const leaves = Array.from(el.querySelectorAll('*')).filter(ch => ch.children.length === 0);
                let patched = false;
                leaves.forEach(lf => {
                    const lt = (lf.textContent || '').trim();
                    if (/ekosistem\s*asesmen/i.test(lt)) {
                        lf.textContent = 'Intrakurikuler';
                        patched = true;
                    } else if (/penilaian\s*akademik/i.test(lt)) {
                        lf.textContent = 'Penilaian DPL';
                        patched = true;
                    }
                });
                if (!patched && el.children.length === 0) {
                    el.textContent = 'Intrakurikuler › Penilaian DPL';
                    patched = true;
                }
                if (patched) {
                    state.breadcrumbFixed = true;
                    break;
                }
            }
        }
    }

    function hideDuplicateFloatingCloudBadge() {
        const p = getHashPath();
        if (!p.startsWith('/guru') && !p.startsWith('/admin') && !p.startsWith('/kepsek')) {
            document.querySelectorAll('[data-cs98-dup-cloud="1"]').forEach(el => el.removeAttribute('data-cs98-dup-cloud'));
            return;
        }

        // Cek apakah bar atas sudah memiliki lencana Cloud (di 90px teratas layar)
        let hasTopbarCloud = false;
        const headerBtns = document.querySelectorAll('header *, [class*="topbar" i] *, [id*="gp79" i] *');
        for (const el of headerBtns) {
            if (el.children.length > 2) continue;
            const r = el.getBoundingClientRect();
            if (r.width > 0 && r.height > 0 && r.top >= 0 && r.top < 85 && /^[\s•●🟢☁️]*cloud(?:\s+aktif)?$/i.test((el.textContent || '').trim())) {
                hasTopbarCloud = true;
                break;
            }
        }
        if (!hasTopbarCloud) return;

        // Sembunyikan pil Cloud mengambang ganda di pojok kanan bawah
        const vh = window.innerHeight || 800;
        const vw = window.innerWidth || 1200;
        const candidates = document.querySelectorAll('body > div, body > button, body > span, [id*="cloud" i], [class*="cloud" i]');
        candidates.forEach(el => {
            if (el.id === 'sf94-update-pill' || el.id === 'lm97-sync-hint' || el.closest('#app, aside, header, .modal-box')) return;
            const st = window.getComputedStyle(el);
            if (st.position !== 'fixed') return;
            const r = el.getBoundingClientRect();
            if (r.height === 0 || r.height > 64 || r.width > 220) return;
            if (r.bottom < vh - 90 || r.right < vw - 120) return;

            const txt = (el.textContent || '').trim();
            if (/^[\s•●🟢☁️]*cloud(?:\s+aktif|\s+tersinkron)?$/i.test(txt)) {
                el.setAttribute('data-cs98-dup-cloud', '1');
                state.cloudBadgeCleaned = true;
            }
        });
    }

    // =========================================================
    // 6. KOORDINATOR RUNNER & DIAGNOSTIK (cs98Inspect())
    // =========================================================
    function runCleanWorkspacePass() {
        ensureStyles();
        cleanupLegacyBannerAndMountAutofill();
        injectStudioItemsIntoLeftSidebar();
        fixPenilaianDplBreadcrumb();
        hideDuplicateFloatingCloudBadge();
        processPendingToolOpen();
    }

    function schedulePass(delay = 70) {
        if (state.obsTimer) clearTimeout(state.obsTimer);
        state.obsTimer = setTimeout(runCleanWorkspacePass, delay);
    }

    window.cs98Inspect = function () {
        const info = {
            versi: 'Tahap 98 (Clean Banner + Sidebar Studio)',
            ruteAktif: getHashPath(),
            itemSidebarTerpasang: document.querySelectorAll('[data-cs98-item]').length,
            bannerLamaDisembunyikan: state.hiddenBannerCount,
            triggerDipanen: Object.keys(state.harvestedOnclick).join(', ') || '(akan otomatis dipanen/deteksi)',
            breadcrumbDplDiperbaiki: state.breadcrumbFixed,
            pilCloudGandaDibersihkan: state.cloudBadgeCleaned
        };
        console.table([info]);
        return info;
    };

    window.addEventListener('hashchange', () => schedulePass(80));

    window.addEventListener('DOMContentLoaded', () => {
        ensureStyles();
        const obs = new MutationObserver((mutations) => {
            const p = getHashPath();
            if (!p.startsWith('/guru') && !p.startsWith('/admin') && !p.startsWith('/kepsek')) return;
            const onlyOwn = mutations.every(m =>
                m.target && m.target.closest && (m.target.closest('#cs98-autofill-bar') || m.target.closest('[data-cs98-item]'))
            );
            if (onlyOwn) return;
            schedulePass(80);
        });
        obs.observe(document.body, { childList: true, subtree: true });

        schedulePass(140);
        setTimeout(runCleanWorkspacePass, 550);
    });

    window.addEventListener('load', () => schedulePass(100));
})();
