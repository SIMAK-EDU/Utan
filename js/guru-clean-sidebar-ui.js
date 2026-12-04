/* =========================================================
   TAHAP 98.6: CLEAN SIDEBAR + IN-PLACE ACCORDION "RPM"
   (SETOR PERANGKAT & DOKUMENTASI TERPADU) + HAPUS DUPLIKAT
   STUDIO BAWAH + SEMBUNYIKAN 2 KARTU SETOR DASHBOARD
   (js/guru-clean-sidebar-ui.js)
   - HAPUS TOTAL BLOK DUPLIKAT "STUDIO PERANGKAT & AI" DI SIDEBAR
   - UPGRADE IN-PLACE "RPM Mendalam" -> "RPM ▾" (2 SUB-MENU):
     1) Buat & Arsip RPM
     2) Setor Perangkat & Dokumentasi (Ke Kepala Sekolah)
   - SEMBUNYIKAN 2 KARTU SETOR DI #/guru/dashboard (PRE-PAINT!)
   - PERTAHANKAN PENUH TAHAP 98.5:
     * MENU LIPAT IN-PLACE "PENILAIAN AKADEMIK" (4 RANAH)
     * PRE-INSERTION BANNER GATE & DPL ZERO-WOBBLE SHIELD
     * BREADCRUMB AKURAT & HAPUS PIL CLOUD GANDA
   - DIAGNOSTIK CONSOLE: cs98Inspect()
   ========================================================= */

(function initCleanSidebarAndRpmAccordionTahap98_6() {
    if (window._cs98Initialized) return;
    window._cs98Initialized = true;

    const PENILAIAN_ACC_KEY = 'cs98_penilaian_accordion_open_v2';
    const RPM_ACC_KEY       = 'cs98_rpm_accordion_open_v1';
    const SETOR_TARGET_KEY  = 'cs98_setor_target_cache_v1';

    const LEGACY_BANNER_TITLE_RX = /analisis\s*butir\s*soal\s*&\s*studio\s*perangkat\s*asesmen/i;
    const DPL_MAIN_CONTENT_RX    = /2\.5\s*penilaian\s*dpl|observasi\s*8\s*dimensi\s*profil\s*lulusan/i;
    const SETOR_PERANGKAT_RX     = /setor\s*perangkat\s*pembelajaran/i;
    const SETOR_FOTO_RX          = /setor\s*foto\s*&\s*laporan\s*dokumentasi/i;
    const SETOR_ANY_CARD_RX      = /setor\s*perangkat\s*pembelajaran|setor\s*foto\s*&\s*laporan\s*dokumentasi/i;
    const DASH_KEEP_CARD_RX      = /presensi\s*harian|npsn\s*:|dashboard\s*administrasi|pilih\s*modul\s*di\s*bawah/i;

    const ASSESSMENT_DOMAINS = [
        {
            id: 'akademik',
            label: 'Intrakurikuler (Akademik)',
            breadcrumbGroup: 'Intrakurikuler',
            breadcrumbPage: 'Penilaian Akademik',
            color: '#2563eb',
            bgSoft: 'rgba(37, 99, 235, 0.14)',
            borderSoft: 'rgba(37, 99, 235, 0.36)',
            defaultRoute: '/guru/intrakurikuler/penilaian',
            routeCandidates: ['/guru/intrakurikuler/penilaian', '/guru/penilaian-akademik', '/guru/rekap-penilaian']
        },
        {
            id: 'dpl',
            label: 'Intrakurikuler (8 DPL)',
            breadcrumbGroup: 'Intrakurikuler',
            breadcrumbPage: 'Penilaian 8 DPL',
            color: '#7c3aed',
            bgSoft: 'rgba(124, 58, 237, 0.14)',
            borderSoft: 'rgba(124, 58, 237, 0.36)',
            defaultRoute: '/guru/intrakurikuler/penilaian-dpl',
            routeCandidates: ['/guru/intrakurikuler/penilaian-dpl', '/guru/penilaian-dpl']
        },
        {
            id: 'kokurikuler',
            label: 'Kokurikuler',
            breadcrumbGroup: 'Penilaian',
            breadcrumbPage: 'Kokurikuler',
            color: '#0d9488',
            bgSoft: 'rgba(13, 148, 136, 0.14)',
            borderSoft: 'rgba(13, 148, 136, 0.36)',
            defaultRoute: '/guru/kokurikuler',
            routeCandidates: ['/guru/kokurikuler']
        },
        {
            id: 'ekstrakurikuler',
            label: 'Ekstrakurikuler',
            breadcrumbGroup: 'Penilaian',
            breadcrumbPage: 'Ekstrakurikuler',
            color: '#ea580c',
            bgSoft: 'rgba(234, 88, 12, 0.14)',
            borderSoft: 'rgba(234, 88, 12, 0.36)',
            defaultRoute: '/guru/ekstrakurikuler',
            routeCandidates: ['/guru/ekstrakurikuler']
        }
    ];

    const RPM_ITEMS = [
        {
            id: 'rpm-buat',
            label: 'Buat & Arsip RPM',
            color: '#0284c7',
            bgSoft: 'rgba(2, 132, 199, 0.14)',
            borderSoft: 'rgba(2, 132, 199, 0.36)',
            defaultRoute: '/guru/intrakurikuler/rpm',
            routeCandidates: ['/guru/intrakurikuler/rpm', '/guru/rpm', '/guru/rpm-mendalam']
        },
        {
            id: 'rpm-setor',
            label: 'Setor Perangkat & Dokumentasi',
            color: '#059669',
            bgSoft: 'rgba(5, 150, 105, 0.14)',
            borderSoft: 'rgba(5, 150, 105, 0.36)',
            defaultRoute: ''
        }
    ];

    const state = {
        accordionOpen: loadFlag(PENILAIAN_ACC_KEY, false),
        userCollapsedOnRoute: '',
        rpmAccordionOpen: loadFlag(RPM_ACC_KEY, false),
        userCollapsedRpmOnRoute: '',

        nativeTriggerFound: false,
        nativeAkademikRoute: '',
        nativeAkademikExpr: '',

        nativeRpmTriggerFound: false,
        nativeRpmRoute: '',
        nativeRpmExpr: '',

        resolvedDomainRoutes: {
            akademik: '/guru/intrakurikuler/penilaian',
            dpl: '/guru/intrakurikuler/penilaian-dpl',
            kokurikuler: '/guru/kokurikuler',
            ekstrakurikuler: '/guru/ekstrakurikuler'
        },
        resolvedRpmRoute: '/guru/intrakurikuler/rpm',

        // Target terpadu Setor ke Kepala Sekolah (diprioritaskan Setor Perangkat & Foto)
        setorTarget: loadCachedSetorTarget(),
        setorFallbackTarget: null,
        liveSetorPerangkatCard: null,
        liveSetorFotoCard: null,
        pendingSetorClickUntil: 0,

        discoveryDone: false,
        discoveryPromise: null,
        isApplying: false,
        lastSidebarScrollTop: 0,
        lastCloudCheckAt: 0,
        cachedBadges: null,
        cachedBadgesAt: 0,
        dplLockTimer: 0,
        prePaintBlockedBanners: 0,
        hiddenBannerCount: 0,
        hiddenSetorCardCount: 0,
        cloudBadgeCleaned: false,
        breadcrumbFixed: false
    };
    window._cs98State = state;

    function loadFlag(key, fallback) {
        try {
            const v = sessionStorage.getItem(key);
            if (v === '0') return false;
            if (v === '1') return true;
        } catch (e) {}
        return fallback;
    }

    function saveFlag(key, val) {
        try { sessionStorage.setItem(key, val ? '1' : '0'); } catch (e) {}
    }

    function loadCachedSetorTarget() {
        try {
            const raw = sessionStorage.getItem(SETOR_TARGET_KEY);
            if (raw && raw[0] === '{') return JSON.parse(raw);
        } catch (e) {}
        return null;
    }

    function saveCachedSetorTarget(tgt) {
        if (!tgt) return;
        state.setorTarget = tgt;
        try { sessionStorage.setItem(SETOR_TARGET_KEY, JSON.stringify(tgt)); } catch (e) {}
    }

    function getHashPath() {
        return (String(window.location.hash || '').replace(/^#/, '').split('?')[0] || '/')
            .trim()
            .replace(/\/+$/, '')
            .toLowerCase() || '/';
    }

    function isTeacherRoute(p) {
        return String(p || getHashPath()).startsWith('/guru');
    }

    function isDashboardRoute(p) {
        const s = String(p || getHashPath()).toLowerCase();
        return s === '/guru/dashboard' || s === '/guru';
    }

    function isDplRoute(p) {
        const s = String(p || getHashPath()).toLowerCase();
        return s.includes('penilaian-dpl') || /^\/guru\/(?:intrakurikuler\/)?dpl(?:\/|$)/.test(s);
    }

    function isSetorActiveRoute(p) {
        const s = String(p || getHashPath()).toLowerCase();
        if (s.includes('setor') || s.includes('dokumentasi-kegiatan') || s.includes('unggah-perangkat')) return true;
        const tr = state.setorTarget?.route ? String(state.setorTarget.route).toLowerCase() : '';
        if (tr && (s === tr || s.startsWith(tr + '/'))) return true;
        return false;
    }

    function isRpmBaseRoute(p) {
        const s = String(p || getHashPath()).toLowerCase();
        if (isSetorActiveRoute(s)) return false;
        const rr = (state.nativeRpmRoute || state.resolvedRpmRoute || '').toLowerCase();
        if (rr && (s === rr || s.startsWith(rr + '/'))) return true;
        return s === '/guru/intrakurikuler/rpm' || s.startsWith('/guru/intrakurikuler/rpm/') || s === '/guru/rpm' || s.startsWith('/guru/rpm/');
    }

    function getExactActiveRpmItemId(pathStr) {
        const p = String(pathStr || getHashPath()).toLowerCase();
        if (isSetorActiveRoute(p)) return 'rpm-setor';
        if (isRpmBaseRoute(p)) return 'rpm-buat';
        return '';
    }

    function syncDplBodyClass(forceDpl) {
        if (!document.body) return;
        const active = typeof forceDpl === 'boolean' ? forceDpl : isDplRoute(getHashPath());
        if (document.body.classList.contains('cs98-route-dpl') !== active) {
            document.body.classList.toggle('cs98-route-dpl', active);
        }
    }

    // =========================================================
    // 1. PRE-INSERTION GATE (BANNER LAMA + 2 KARTU SETOR DASHBOARD)
    // =========================================================
    function isBannerElementCandidate(node) {
        if (!node || node.nodeType !== 1) return false;
        const tag = node.tagName;
        if (tag !== 'DIV' && tag !== 'SECTION' && tag !== 'ARTICLE' && tag !== 'ASIDE') return false;
        if (node.id === 'app' || node.id === 'rt95-terpadu-root' || node.id === 'cs98-autofill-bar') return false;
        if (node.getAttribute('data-cs98-hidden-banner') === '1') return false;

        if (node.querySelector && node.querySelector('table, main')) return false;
        const txt = node.textContent || '';
        if (txt.length < 24 || txt.length > 1800) return false;
        if (DPL_MAIN_CONTENT_RX.test(txt)) return false;

        return LEGACY_BANNER_TITLE_RX.test(txt);
    }

    function isDashboardSetorShortcutCard(node) {
        if (!node || node.nodeType !== 1) return false;
        if (!isDashboardRoute()) return false;
        if (node.getAttribute('data-cs98-hidden-setor-card') === '1') return false;
        if (node.id === 'app' || node.tagName === 'MAIN' || node.tagName === 'ASIDE' || node.tagName === 'HEADER') return false;
        if (node.closest && node.closest('.modal-box, .modal-backdrop, aside, nav')) return false;
        if (node.querySelector && node.querySelector('form, table, main, input[type="file"], textarea')) return false;

        const txt = (node.textContent || '').trim();
        if (txt.length < 18 || txt.length > 650) return false;
        if (DASH_KEEP_CARD_RX.test(txt)) return false;
        return SETOR_ANY_CARD_RX.test(txt);
    }

    function harvestSetorTargetFromCard(card) {
        if (!card || card.nodeType !== 1) return;
        const txt = (card.textContent || '').trim();
        const isPerangkat = SETOR_PERANGKAT_RX.test(txt);
        const isFoto = SETOR_FOTO_RX.test(txt);
        if (!isPerangkat && !isFoto) return;

        if (isPerangkat) state.liveSetorPerangkatCard = card;
        else if (isFoto) state.liveSetorFotoCard = card;

        const clickables = [card, ...Array.from(card.querySelectorAll('button, a, [onclick], [data-route], [data-path]'))];
        let parsed = null;
        for (const el of clickables) {
            const dRoute = (el.getAttribute('data-route') || el.getAttribute('data-path') || el.getAttribute('data-nav') || '').trim();
            const href   = (el.getAttribute('href') || '').trim();
            const onclk  = (el.getAttribute('onclick') || '').trim();

            if (dRoute && dRoute.includes('/guru')) {
                parsed = { type: 'route', route: '/' + dRoute.replace(/^#?\/+/, '').replace(/\/+$/, ''), source: 'card-data-route' };
                break;
            }
            if (href && href.includes('/guru')) {
                parsed = { type: 'route', route: '/' + href.replace(/^#?\/+/, '').replace(/\/+$/, ''), source: 'card-href' };
                break;
            }
            if (onclk) {
                const mNav = onclk.match(/navigateTo\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/i);
                const mHash = onclk.match(/location\.hash\s*=\s*['"`](#?\/guru\/[^'"`]+)['"`]/i);
                if (mNav) {
                    parsed = { type: 'route', route: '/' + mNav[1].replace(/^#?\/+/, '').replace(/\/+$/, ''), source: 'card-onclick-route' };
                    break;
                }
                if (mHash) {
                    parsed = { type: 'route', route: '/' + mHash[1].replace(/^#?\/+/, '').replace(/\/+$/, ''), source: 'card-hash-route' };
                    break;
                }
                parsed = { type: 'expr', expr: onclk, source: 'card-onclick-expr' };
                break;
            }
        }

        if (parsed) {
            if (isPerangkat) saveCachedSetorTarget(parsed);
            else if (!state.setorTarget) state.setorFallbackTarget = parsed;
        }
    }

    function markHiddenSetorCard(card) {
        if (!card || card.getAttribute('data-cs98-hidden-setor-card') === '1') return;
        harvestSetorTargetFromCard(card);
        card.setAttribute('data-cs98-hidden-setor-card', '1');
        card.style.setProperty('display', 'none', 'important');
        state.hiddenSetorCardCount++;
    }

    function silenceNodeBeforeInsert(node) {
        if (!node || node.nodeType !== 1 || !isTeacherRoute()) return;

        // 1. Cegat banner lama "Analisis Butir Soal & Studio Perangkat Asesmen"
        if (isBannerElementCandidate(node)) {
            node.setAttribute('data-cs98-hidden-banner', '1');
            node.style.setProperty('display', 'none', 'important');
            state.prePaintBlockedBanners++;
            return;
        }

        // 2. Cegat 2 kartu Setor di Dashboard Guru sebelum paint
        if (isDashboardRoute()) {
            if (isDashboardSetorShortcutCard(node)) {
                markHiddenSetorCard(node);
                return;
            }
            // Jika yang disisipkan adalah wrapper berisi beberapa kartu, sembunyikan hanya kartu Setor di dalamnya
            const txt = node.textContent || '';
            if (txt.length < 18000 && SETOR_ANY_CARD_RX.test(txt) && node.querySelectorAll) {
                hideSetorShortcutCardsInRoot(node);
            }
        }
    }

    (function installPreInsertionGate() {
        const nativeInsertBefore = Node.prototype.insertBefore;
        const nativeAppendChild  = Node.prototype.appendChild;
        const nativePrepend      = Element.prototype.prepend;
        const nativeInsertAdjEl  = Element.prototype.insertAdjacentElement;
        const nativeInsertAdjHtml = Element.prototype.insertAdjacentHTML;

        Node.prototype.insertBefore = function cs98GateInsertBefore(newNode, refNode) {
            try { silenceNodeBeforeInsert(newNode); } catch (e) {}
            return nativeInsertBefore.call(this, newNode, refNode);
        };

        Node.prototype.appendChild = function cs98GateAppendChild(newNode) {
            try { silenceNodeBeforeInsert(newNode); } catch (e) {}
            return nativeAppendChild.call(this, newNode);
        };

        if (typeof nativePrepend === 'function') {
            Element.prototype.prepend = function cs98GatePrepend(...nodes) {
                try {
                    for (let i = 0; i < nodes.length; i++) {
                        if (nodes[i] && nodes[i].nodeType === 1) silenceNodeBeforeInsert(nodes[i]);
                    }
                } catch (e) {}
                return nativePrepend.apply(this, nodes);
            };
        }

        if (typeof nativeInsertAdjEl === 'function') {
            Element.prototype.insertAdjacentElement = function cs98GateInsertAdjEl(pos, el) {
                try { silenceNodeBeforeInsert(el); } catch (e) {}
                return nativeInsertAdjEl.call(this, pos, el);
            };
        }

        if (typeof nativeInsertAdjHtml === 'function') {
            Element.prototype.insertAdjacentHTML = function cs98GateInsertAdjHtml(pos, html) {
                try {
                    if (isTeacherRoute() && typeof html === 'string' && html.length < 15000) {
                        if (
                            LEGACY_BANNER_TITLE_RX.test(html) &&
                            !DPL_MAIN_CONTENT_RX.test(html) &&
                            !html.includes('data-cs98-hidden-banner')
                        ) {
                            html = html.replace(/<([a-z][a-z0-9-]*)\b/i, '<$1 data-cs98-hidden-banner="1"');
                            state.prePaintBlockedBanners++;
                        } else if (
                            isDashboardRoute() &&
                            html.length < 4000 &&
                            SETOR_ANY_CARD_RX.test(html) &&
                            !DASH_KEEP_CARD_RX.test(html) &&
                            !html.includes('<form') &&
                            !html.includes('data-cs98-hidden-setor-card')
                        ) {
                            html = html.replace(/<([a-z][a-z0-9-]*)\b/i, '<$1 data-cs98-hidden-setor-card="1"');
                        }
                    }
                } catch (e) {}
                return nativeInsertAdjHtml.call(this, pos, html);
            };
        }
    })();

    // =========================================================
    // 2. CSS ANTI-GOYANG (DUA ACCORDION IN-PLACE + HIDE SETOR CARDS)
    // =========================================================
    function ensureStyles() {
        if (document.getElementById('cs98-clean-css')) return;
        const style = document.createElement('style');
        style.id = 'cs98-clean-css';
        style.textContent = `
            [data-cs98-hidden-banner="1"],
            [data-cs98-hidden-setor-card="1"],
            #cs98-studio-section {
                display: none !important;
                height: 0 !important;
                margin: 0 !important;
                padding: 0 !important;
                overflow: hidden !important;
            }
            [data-cs98-dup-cloud="1"] { display: none !important; }

            /* Perisai instan khusus halaman Penilaian DPL */
            body.cs98-route-dpl #cs98-autofill-bar,
            body.cs98-route-dpl [id^="an73-entry"],
            body.cs98-route-dpl [id^="an73-banner"],
            body.cs98-route-dpl [class*="an73-entry-banner"],
            body.cs98-route-dpl [class*="an73-studio-banner"],
            body.cs98-route-dpl [id^="bk78-entry-banner"],
            body.cs98-route-dpl [id^="pa74-entry-banner"] {
                display: none !important;
            }

            /* Kunci lebar kontainer scroll sidebar agar scrollbar muncul-hilang TIDAK menggeser teks */
            [data-cs98-sb-scroll="1"] {
                scrollbar-gutter: stable !important;
                overflow-x: hidden !important;
            }

            /* Kunci baris tunggal pada kedua tombol induk (Penilaian Akademik & RPM) */
            [data-cs98-upgraded-trigger="1"],
            [data-cs98-rpm-trigger="1"] {
                display: flex !important;
                align-items: center !important;
                flex-wrap: nowrap !important;
                position: relative;
                transform: none !important;
            }
            [data-cs98-upgraded-trigger="1"]:active,
            [data-cs98-rpm-trigger="1"]:active {
                transform: none !important;
            }

            .cs98-inline-tail {
                margin-left: auto;
                display: inline-flex;
                align-items: center;
                gap: 6px;
                flex-shrink: 0;
                padding-left: 6px;
                pointer-events: none;
            }
            .cs98-inline-dot {
                width: 7px;
                height: 7px;
                border-radius: 50%;
                display: none;
                flex-shrink: 0;
            }
            .cs98-inline-chevron {
                font-size: 0.74rem;
                opacity: 0.72;
                transition: transform 0.16s ease;
                line-height: 1;
                display: inline-block;
            }
            [data-cs98-upgraded-trigger="1"][aria-expanded="true"] .cs98-inline-chevron,
            [data-cs98-rpm-trigger="1"][aria-expanded="true"] .cs98-inline-chevron {
                transform: rotate(180deg);
            }

            /* Sub-menu lipat halus berbasis CSS Grid (0fr <-> 1fr) untuk Penilaian & RPM */
            #cs98-penilaian-submenu,
            #cs98-rpm-submenu {
                display: grid;
                grid-template-rows: 0fr;
                opacity: 0;
                margin: 0 0 0 14px;
                width: calc(100% - 18px);
                box-sizing: border-box;
                transition: grid-template-rows 0.16s ease, opacity 0.14s ease, margin 0.16s ease;
            }
            #cs98-penilaian-submenu.is-open,
            #cs98-rpm-submenu.is-open {
                grid-template-rows: 1fr;
                opacity: 1;
                margin: 3px 0 6px 14px;
            }
            #cs98-penilaian-submenu.cs98-no-anim,
            #cs98-rpm-submenu.cs98-no-anim {
                transition: none !important;
            }
            .cs98-sub-inner {
                overflow: hidden;
                display: flex;
                flex-direction: column;
                gap: 3px;
                padding: 0 4px 0 10px;
                border-left: 1.5px solid rgba(148, 163, 184, 0.36);
            }

            .cs98-domain-btn {
                width: 100%;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 6px;
                padding: 6px 9px;
                border: 1px solid transparent;
                border-radius: 9px;
                background: transparent;
                color: inherit;
                font-family: inherit;
                font-size: 0.78rem;
                font-weight: 600;
                text-align: left;
                cursor: pointer;
                transition: background 0.12s ease, border-color 0.12s ease;
                box-sizing: border-box;
                transform: none !important;
            }
            .cs98-domain-btn:hover { background: rgba(148, 163, 184, 0.13); }
            .cs98-domain-btn:active { transform: none !important; }
            .cs98-domain-btn.is-active {
                font-weight: 600;
                box-shadow: inset 2.5px 0 0 currentColor;
            }
            .cs98-domain-left {
                display: flex;
                align-items: center;
                gap: 8px;
                min-width: 0;
                flex: 1;
            }
            .cs98-domain-dot {
                width: 7px;
                height: 7px;
                border-radius: 50%;
                flex-shrink: 0;
            }
            .cs98-domain-lbl {
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .cs98-domain-badge {
                flex-shrink: 0;
                padding: 1px 6px;
                border-radius: 999px;
                font-size: 0.63rem;
                font-weight: 700;
                background: rgba(148, 163, 184, 0.18);
                color: inherit;
                opacity: 0.88;
                white-space: nowrap;
            }
            .cs98-domain-badge.is-done {
                background: rgba(16, 185, 129, 0.16);
                color: #047857;
                opacity: 1;
            }
            .cs98-domain-badge.is-primary {
                background: rgba(37, 99, 235, 0.16);
                color: #1d4ed8;
                opacity: 1;
            }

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
            }
            #cs98-autofill-bar button:hover {
                background: #dcfce7;
                border-color: #4ade80;
            }

            @media print {
                #cs98-penilaian-submenu,
                #cs98-rpm-submenu,
                #cs98-autofill-bar { display: none !important; }
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    // =========================================================
    // 3. EXACT-ROUTE REGISTRY & CACHE LENCANA PROGRES
    // =========================================================
    function todayISO() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function getExactActiveDomainId(pathStr) {
        const p = String(pathStr || getHashPath()).toLowerCase().replace(/\/+$/, '');
        if (isDplRoute(p)) return 'dpl';
        if (p === '/guru/kokurikuler' || p.startsWith('/guru/kokurikuler/')) return 'kokurikuler';
        if (p === '/guru/ekstrakurikuler' || p.startsWith('/guru/ekstrakurikuler/')) return 'ekstrakurikuler';

        const akRoute = (state.nativeAkademikRoute || state.resolvedDomainRoutes.akademik || '').toLowerCase();
        if (
            (akRoute && (p === akRoute || p.startsWith(akRoute + '/'))) ||
            p === '/guru/intrakurikuler/penilaian' || p.startsWith('/guru/intrakurikuler/penilaian/') ||
            p === '/guru/penilaian-akademik' || p.startsWith('/guru/penilaian-akademik/')
        ) {
            return 'akademik';
        }
        return '';
    }

    function isAcademicInputRoute(p) {
        if (isDplRoute(p)) return false;
        return p === '/guru/intrakurikuler/penilaian' || p.startsWith('/guru/intrakurikuler/penilaian/');
    }

    function getTeacherRoleMeta() {
        let isGuruMapel = false;
        let activeClassId = '';
        try {
            const c = window.GuruAsesmenCore;
            if (c && typeof c.getSession === 'function' && typeof c.getSchoolAndClasses === 'function') {
                const sess = c.getSession();
                const info = c.getSchoolAndClasses(sess);
                isGuruMapel = Boolean(info?.isGuruMapel || String(sess?.role || '').toLowerCase() === 'guru_mapel');
                activeClassId = info?.allowedClasses?.[0]?.id || '';
            }
        } catch (e) {}
        return { isGuruMapel, activeClassId };
    }

    function getCachedDomainBadges(forceRefresh = false) {
        const now = Date.now();
        if (!forceRefresh && state.cachedBadges && (now - state.cachedBadgesAt) < 2500) {
            return state.cachedBadges;
        }
        const roleMeta = getTeacherRoleMeta();
        const badges = {
            akademik: { text: '', cls: '' },
            dpl: { text: '', cls: '' },
            kokurikuler: { text: '', cls: '' },
            ekstrakurikuler: { text: '', cls: '' },
            setor: { text: '', cls: '' }
        };

        try {
            const rekapRaw = localStorage.getItem('edusmart_guru_rekap_tanggal_v1') || localStorage.getItem('guru_rekap_tanggal_v1');
            if (rekapRaw && rekapRaw[0] === '{') {
                const obj = JSON.parse(rekapRaw);
                let totalSesi = 0;
                if (roleMeta.activeClassId && obj[roleMeta.activeClassId]?.entries) {
                    totalSesi = obj[roleMeta.activeClassId].entries.length;
                } else {
                    Object.values(obj).forEach(ldg => {
                        if (Array.isArray(ldg?.entries)) totalSesi += ldg.entries.length;
                    });
                }
                if (totalSesi > 0) badges.akademik = { text: `${totalSesi} sesi`, cls: 'is-primary' };
                else if (roleMeta.isGuruMapel) badges.akademik = { text: 'Utama', cls: 'is-primary' };
            } else if (roleMeta.isGuruMapel) {
                badges.akademik = { text: 'Utama', cls: 'is-primary' };
            }

            const today = todayISO();
            let dplToday = false, dplCount = 0, kokuCount = 0, ekskulCount = 0, setorCount = 0;
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i) || '';
                const kl = k.toLowerCase();
                if (!/dpl|kokurikuler|ekskul|ekstrakurikuler|setor/i.test(kl)) continue;
                const raw = localStorage.getItem(k) || '';
                if (!raw || raw.length < 3) continue;

                if (kl.includes('dpl')) {
                    if (raw.includes(today)) dplToday = true;
                    dplCount++;
                } else if (kl.includes('kokurikuler')) {
                    kokuCount++;
                } else if (kl.includes('ekskul') || kl.includes('ekstrakurikuler')) {
                    ekskulCount++;
                } else if (kl.includes('setor') && !kl.includes('cs98')) {
                    try {
                        const parsed = JSON.parse(raw);
                        if (Array.isArray(parsed)) setorCount += parsed.length;
                        else if (parsed && typeof parsed === 'object') {
                            const vals = Object.values(parsed);
                            vals.forEach(v => { if (Array.isArray(v)) setorCount += v.length; });
                        }
                    } catch (e) {}
                }
            }

            if (dplToday) badges.dpl = { text: 'Hari ini ✓', cls: 'is-done' };
            else if (dplCount > 0) badges.dpl = { text: 'Aktif', cls: '' };
            if (kokuCount > 0) badges.kokurikuler = { text: 'Aktif', cls: '' };
            if (ekskulCount > 0) badges.ekstrakurikuler = { text: 'Aktif', cls: '' };
            if (setorCount > 0) badges.setor = { text: `${setorCount} berkas`, cls: 'is-done' };
        } catch (e) {}

        state.cachedBadges = badges;
        state.cachedBadgesAt = now;
        return badges;
    }

    // =========================================================
    // 4. AUTO-DISCOVERY RUTE AKTUAL DARI app.js & SKRIP SETOR
    // =========================================================
    function findScriptUrlByHint(hint) {
        const scripts = Array.from(document.querySelectorAll('script[src]'));
        for (const s of scripts) {
            const src = s.getAttribute('src') || '';
            if (src.toLowerCase().includes(hint.toLowerCase())) {
                try { return new URL(src, window.location.href).href; } catch (e) {}
            }
        }
        try { return new URL('js/' + hint, window.location.href).href; } catch (e) { return ''; }
    }

    function extractSetorTargetFromCode(code, srcLabel) {
        if (!code || (!SETOR_PERANGKAT_RX.test(code) && !SETOR_FOTO_RX.test(code))) return null;

        // 1. Cari rute spesifik /guru/...setor... di dalam file ini
        const routeRx = /['"`](#?\/guru\/[a-z0-9/_-]*(?:setor|dokumentasi|perangkat-kepsek|unggah-perangkat)[a-z0-9/_-]*)['"`]/gi;
        let m;
        while ((m = routeRx.exec(code)) !== null) {
            const raw = '/' + m[1].replace(/^#?\/+/, '').replace(/\/+$/, '').toLowerCase();
            if (raw.includes('perangkat-asesmen')) continue;
            return { type: 'route', route: raw, source: `script-route:${srcLabel}` };
        }

        // 2. Cari onclick pada markup kartu "Setor Perangkat Pembelajaran" atau "Setor Foto"
        const onclickRx = /onclick\s*=\s*["']([^"']{4,160})["']/gi;
        while ((m = onclickRx.exec(code)) !== null) {
            const expr = m[1].trim();
            const around = code.slice(Math.max(0, m.index - 260), Math.min(code.length, m.index + m[0].length + 260));
            if (!SETOR_PERANGKAT_RX.test(around) && !SETOR_FOTO_RX.test(around)) continue;

            const navMatch = expr.match(/navigateTo\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/i);
            if (navMatch) {
                return { type: 'route', route: '/' + navMatch[1].replace(/^#?\/+/, '').replace(/\/+$/, ''), source: `script-btn-route:${srcLabel}` };
            }
            const fnMatch = expr.match(/(?:window\.)?([A-Za-z0-9_$]+)\s*\(/);
            if (fnMatch && typeof window[fnMatch[1]] === 'function') {
                return { type: 'expr', expr, fnName: fnMatch[1], source: `script-btn-onclick:${srcLabel}` };
            }
        }

        // 3. Cari fungsi global window.xxxOpen... di file setor
        const winFnRx = /window\.([A-Za-z0-9_$]+)\s*=\s*(?:async\s+)?function\b/g;
        const excludeRx = /close|hide|save|delete|remove|reset|submit|copy|print|export|download|toggle|select|filter|change|update|sync|inspect|debug|init|handleRoute/i;
        let bestFn = '';
        let bestScore = 0;
        while ((m = winFnRx.exec(code)) !== null) {
            const fnName = m[1];
            if (typeof window[fnName] !== 'function' || excludeRx.test(fnName)) continue;
            let score = 0;
            if (/open/i.test(fnName)) score += 10;
            if (/setor/i.test(fnName)) score += 8;
            if (/perangkat|prosem|prota|dokumen|foto/i.test(fnName)) score += 5;
            if (/modal|panel|page|hub/i.test(fnName)) score += 3;
            if (score > bestScore) { bestScore = score; bestFn = fnName; }
        }
        if (bestFn) return { type: 'fn', fnName: bestFn, source: `script-winfn:${srcLabel}` };
        return null;
    }

    async function discoverAllTargets() {
        if (state.discoveryDone) return;
        if (state.discoveryPromise) return state.discoveryPromise;

        state.discoveryPromise = (async () => {
            // A. Pindai rute di app.js
            const appUrl = findScriptUrlByHint('app.js');
            if (appUrl) {
                try {
                    const resp = await fetch(appUrl, { cache: 'force-cache' });
                    if (resp.ok) {
                        const code = await resp.text();
                        const foundRoutes = new Set();
                        const rx = /['"`](#?\/guru\/[a-z0-9/_-]+)['"`]/gi;
                        let m;
                        while ((m = rx.exec(code)) !== null) {
                            foundRoutes.add(m[1].replace(/^#/, '').replace(/\/+$/, '').toLowerCase());
                        }
                        ASSESSMENT_DOMAINS.forEach(dom => {
                            if (dom.id === 'akademik' && state.nativeAkademikRoute) return;
                            const hit = dom.routeCandidates.find(r => foundRoutes.has(r));
                            if (hit) state.resolvedDomainRoutes[dom.id] = hit;
                        });
                        if (!state.nativeRpmRoute) {
                            const rpmHit = RPM_ITEMS[0].routeCandidates.find(r => foundRoutes.has(r));
                            if (rpmHit) state.resolvedRpmRoute = rpmHit;
                        }
                        if (!state.setorTarget) {
                            const hit = extractSetorTargetFromCode(code, 'app.js');
                            if (hit) saveCachedSetorTarget(hit);
                        }
                    }
                } catch (e) {}
            }

            // B. Pindai skrip setor/dokumentasi/kepsek jika target setor belum ketemu
            if (!state.setorTarget) {
                const scripts = Array.from(document.querySelectorAll('script[src]'))
                    .map(s => s.getAttribute('src') || '')
                    .filter(src =>
                        /setor|dokumentasi|perangkat|kepsek|guru/i.test(src) &&
                        !/clean-sidebar|live-morph|saas-landing|rekap-terpadu|bank-soal|analisis|ai-soal|pdf-soal|perangkat-asesmen/i.test(src)
                    );

                for (const src of scripts) {
                    try {
                        const url = new URL(src, window.location.href).href;
                        const resp = await fetch(url, { cache: 'force-cache' });
                        if (!resp.ok) continue;
                        const code = await resp.text();
                        const isPerangkatFile = SETOR_PERANGKAT_RX.test(code);
                        const hit = extractSetorTargetFromCode(code, src);
                        if (hit) {
                            if (isPerangkatFile) {
                                saveCachedSetorTarget(hit);
                                break;
                            } else if (!state.setorFallbackTarget) {
                                state.setorFallbackTarget = hit;
                            }
                        }
                    } catch (e) {}
                }
            }

            if (!state.setorTarget && state.setorFallbackTarget) {
                saveCachedSetorTarget(state.setorFallbackTarget);
            }

            state.discoveryDone = true;
            runCleanWorkspacePass(false);
        })();

        return state.discoveryPromise;
    }

    // =========================================================
    // 5. NAVIGASI BERSIH UNTUK 4 RANAH PENILAIAN & 2 ITEM RPM
    // =========================================================
    function saveCurrentSidebarScroll() {
        const sc = document.querySelector('[data-cs98-sb-scroll="1"]');
        if (sc) state.lastSidebarScrollTop = sc.scrollTop || 0;
    }

    function restoreCurrentSidebarScroll(mountHost) {
        if (mountHost && state.lastSidebarScrollTop > 0 && mountHost.scrollTop !== state.lastSidebarScrollTop) {
            mountHost.scrollTop = state.lastSidebarScrollTop;
        }
    }

    function lockAppHeightBrieflyForDpl(preserveScroll = false) {
        const appEl = document.getElementById('app');
        if (!appEl) return;
        const h = appEl.offsetHeight;
        const prevY = window.scrollY || window.pageYOffset || 0;
        if (h > 160) {
            appEl.style.minHeight = h + 'px';
            if (state.dplLockTimer) clearTimeout(state.dplLockTimer);
            state.dplLockTimer = setTimeout(() => { appEl.style.minHeight = ''; }, 260);
        }
        if (preserveScroll && prevY > 0) {
            requestAnimationFrame(() => {
                window.scrollTo(0, prevY);
                setTimeout(() => window.scrollTo(0, prevY), 60);
            });
        }
    }

    function navigateDirectClean(route) {
        saveCurrentSidebarScroll();
        const clean = '/' + String(route || '').replace(/^#?\/+/, '').replace(/\/+$/, '');
        syncDplBodyClass(isDplRoute(clean));
        if (getHashPath() === clean.toLowerCase()) return;
        if (typeof window.navigateTo === 'function') {
            window.navigateTo(clean);
        } else {
            window.location.hash = '#' + clean;
        }
    }

    function navigateToDomain(domainId) {
        const dom = ASSESSMENT_DOMAINS.find(d => d.id === domainId);
        if (!dom) return;

        if (domainId === 'akademik') {
            if (state.nativeAkademikRoute) { navigateDirectClean(state.nativeAkademikRoute); return; }
            if (state.nativeAkademikExpr) {
                try {
                    saveCurrentSidebarScroll();
                    syncDplBodyClass(false);
                    (new Function(state.nativeAkademikExpr)).call(window);
                    return;
                } catch (e) {}
            }
        }
        navigateDirectClean(state.resolvedDomainRoutes[domainId] || dom.defaultRoute);
    }

    function triggerCardClickSafe(card) {
        if (!card || !document.contains(card)) return false;
        const innerBtn = card.querySelector('button, a');
        if (innerBtn) innerBtn.click();
        else card.click();
        return true;
    }

    async function openRpmSubItem(itemId) {
        saveCurrentSidebarScroll();
        syncDplBodyClass(false);

        if (itemId === 'rpm-buat') {
            if (state.nativeRpmRoute) { navigateDirectClean(state.nativeRpmRoute); return; }
            if (state.nativeRpmExpr) {
                try { (new Function(state.nativeRpmExpr)).call(window); return; } catch (e) {}
            }
            navigateDirectClean(state.resolvedRpmRoute || '/guru/intrakurikuler/rpm');
            return;
        }

        if (itemId === 'rpm-setor') {
            if (!state.setorTarget && !state.discoveryDone) {
                await discoverAllTargets();
            }
            const tgt = state.setorTarget || state.setorFallbackTarget;

            // 1. Jika punya rute halaman langsung -> 1 klik langsung (0 bounce!)
            if (tgt && tgt.type === 'route' && tgt.route) {
                navigateDirectClean(tgt.route);
                return;
            }
            // 2. Jika punya ekspresi onclick langsung -> eksekusi langsung
            if (tgt && tgt.type === 'expr' && tgt.expr) {
                try { (new Function(tgt.expr)).call(window); return; } catch (e) {}
            }
            // 3. Jika punya fungsi global window -> panggil langsung
            if (tgt && tgt.type === 'fn' && typeof window[tgt.fnName] === 'function') {
                try { window[tgt.fnName](); return; } catch (e) {}
            }
            // 4. Fallback klik langsung kartu setor tersembunyi bila sedang di Dashboard
            if (triggerCardClickSafe(state.liveSetorPerangkatCard) || triggerCardClickSafe(state.liveSetorFotoCard)) {
                return;
            }
            // 5. Jika sedang di halaman lain & kartu memakai listener anonim -> muat Dashboard lalu klik 1x otomatis
            state.pendingSetorClickUntil = Date.now() + 2800;
            navigateDirectClean('/guru/dashboard');
        }
    }

    function flushPendingSetorClickIfNeeded() {
        if (!state.pendingSetorClickUntil || Date.now() > state.pendingSetorClickUntil) {
            state.pendingSetorClickUntil = 0;
            return;
        }
        if (!isDashboardRoute()) return;
        const card = state.liveSetorPerangkatCard || state.liveSetorFotoCard;
        if (card && document.contains(card)) {
            state.pendingSetorClickUntil = 0;
            setTimeout(() => triggerCardClickSafe(card), 30);
        }
    }

    // =========================================================
    // 6. INTERSEPSI KLIK & UPGRADE IN-PLACE (PENILAIAN + RPM)
    // =========================================================
    function togglePenilaianAccordion() {
        saveCurrentSidebarScroll();
        state.accordionOpen = !state.accordionOpen;
        saveFlag(PENILAIAN_ACC_KEY, state.accordionOpen);
        state.userCollapsedOnRoute = state.accordionOpen ? '' : getHashPath();

        const sub = document.getElementById('cs98-penilaian-submenu');
        if (sub) sub.classList.remove('cs98-no-anim');

        state.isApplying = true;
        try { updateSidebarStates(false); } finally { state.isApplying = false; }
    }

    function toggleRpmAccordion() {
        saveCurrentSidebarScroll();
        state.rpmAccordionOpen = !state.rpmAccordionOpen;
        saveFlag(RPM_ACC_KEY, state.rpmAccordionOpen);
        state.userCollapsedRpmOnRoute = state.rpmAccordionOpen ? '' : getHashPath();

        const sub = document.getElementById('cs98-rpm-submenu');
        if (sub) sub.classList.remove('cs98-no-anim');

        state.isApplying = true;
        try { updateSidebarStates(false); } finally { state.isApplying = false; }
    }

    ['pointerdown', 'mousedown'].forEach(evtName => {
        document.addEventListener(evtName, (ev) => {
            const trig = ev.target && ev.target.closest && ev.target.closest('[data-cs98-upgraded-trigger="1"], [data-cs98-rpm-trigger="1"]');
            if (trig) {
                ev.stopPropagation();
                ev.stopImmediatePropagation();
                return;
            }
            if (isDplRoute() && ev.target && ev.target.closest && ev.target.closest('#app button')) {
                lockAppHeightBrieflyForDpl(true);
            }
        }, true);
    });

    document.addEventListener('click', (ev) => {
        const penTrig = ev.target && ev.target.closest && ev.target.closest('[data-cs98-upgraded-trigger="1"]');
        if (penTrig) {
            ev.preventDefault();
            ev.stopPropagation();
            ev.stopImmediatePropagation();
            togglePenilaianAccordion();
            return;
        }
        const rpmTrig = ev.target && ev.target.closest && ev.target.closest('[data-cs98-rpm-trigger="1"]');
        if (rpmTrig) {
            ev.preventDefault();
            ev.stopPropagation();
            ev.stopImmediatePropagation();
            toggleRpmAccordion();
        }
    }, true);

    function findLeftSidebarHost() {
        const candidates = Array.from(document.querySelectorAll('aside, [id*="sidebar" i], [class*="sidebar" i]'));
        for (const sb of candidates) {
            if (sb.closest('#app main, .modal-box, #sb92-portal-overlay')) continue;
            const navText = sb.textContent || '';
            if (!/dashboard|bank\s*soal|analisis\s*nilai|penilaian|data\s*kelas|rpm/i.test(navText)) continue;

            const navBody =
                sb.querySelector('nav, [class*="nav-list" i], [class*="menu" i], [class*="scroll" i]') ||
                sb;
            return { sidebar: sb, mountHost: navBody };
        }
        return null;
    }

    function extractNativeTargetFromButton(btn) {
        if (!btn) return { route: '', expr: '' };
        const onclk  = (btn.getAttribute('onclick') || '').trim();
        const href   = (btn.getAttribute('href') || '').trim();
        const dRoute = (btn.getAttribute('data-route') || btn.getAttribute('data-path') || btn.getAttribute('data-nav') || '').trim();

        let route = '';
        let expr = '';
        if (dRoute && dRoute.includes('/guru')) route = dRoute.replace(/^#/, '');
        else if (href && href.includes('/guru')) route = href.replace(/^#/, '');
        else if (onclk) {
            const mNav  = onclk.match(/navigateTo\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/i);
            const mHash = onclk.match(/location\.hash\s*=\s*['"`](#?\/guru\/[^'"`]+)['"`]/i);
            if (mNav) route = mNav[1].replace(/^#/, '');
            else if (mHash) route = mHash[1].replace(/^#/, '');
            else expr = onclk;
        }

        if (route) route = '/' + route.replace(/^\/+/, '').replace(/\/+$/, '').toLowerCase();
        return { route, expr };
    }

    function renameTextNodesInElement(el, regex, replacement) {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
        let node;
        while ((node = walker.nextNode())) {
            if (regex.test(node.nodeValue || '')) {
                node.nodeValue = node.nodeValue.replace(regex, replacement);
            }
        }
    }

    function attachInlineTail(btn) {
        if (!btn.querySelector('.cs98-inline-tail')) {
            const tail = document.createElement('span');
            tail.className = 'cs98-inline-tail';
            tail.setAttribute('data-lm97-keep', '1');
            tail.innerHTML = `<span class="cs98-inline-dot"></span><span class="cs98-inline-chevron">▾</span>`;
            btn.appendChild(tail);
        }
    }

    // A. Upgrade In-Place Tombol "Penilaian Akademik"
    function findNativePenilaianAkademikButton(sidebar) {
        if (!sidebar) return null;
        const already = sidebar.querySelector('[data-cs98-upgraded-trigger="1"]');
        if (already) return already;
        const items = Array.from(sidebar.querySelectorAll('button, a')).filter(el =>
            !el.closest('#cs98-penilaian-submenu, #cs98-rpm-submenu')
        );
        return items.find(el => {
            const txt = (el.textContent || '').replace(/[▾▴]/g, '').trim();
            return /penilaian\s*akademik/i.test(txt) && !/rekap|dpl/i.test(txt);
        }) || null;
    }

    function buildPenilaianSubmenu(instantMount = true) {
        const sub = document.createElement('div');
        sub.id = 'cs98-penilaian-submenu';
        sub.className = `no-print ${state.accordionOpen ? 'is-open' : ''} ${instantMount ? 'cs98-no-anim' : ''}`;
        sub.setAttribute('data-lm97-keep', '1');

        const inner = document.createElement('div');
        inner.className = 'cs98-sub-inner';

        ASSESSMENT_DOMAINS.forEach(dom => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cs98-domain-btn';
            btn.setAttribute('data-cs98-domain', dom.id);
            btn.title = `Buka ${dom.label}`;
            btn.innerHTML = `
                <span class="cs98-domain-left">
                    <span class="cs98-domain-dot" style="background:${dom.color};"></span>
                    <span class="cs98-domain-lbl">${dom.label}</span>
                </span>
                <span class="cs98-domain-badge" style="display:none;"></span>
            `;
            btn.addEventListener('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                navigateToDomain(dom.id);
            });
            inner.appendChild(btn);
        });

        sub.appendChild(inner);
        return sub;
    }

    function upgradeNativePenilaianItemInPlace(sidebar, instantMount = true) {
        const nativeBtn = findNativePenilaianAkademikButton(sidebar);
        if (!nativeBtn) {
            state.nativeTriggerFound = false;
            return;
        }
        state.nativeTriggerFound = true;

        if (nativeBtn.getAttribute('data-cs98-upgraded-trigger') !== '1') {
            const extracted = extractNativeTargetFromButton(nativeBtn);
            if (extracted.route) {
                state.nativeAkademikRoute = extracted.route;
                state.resolvedDomainRoutes.akademik = extracted.route;
            } else if (extracted.expr && !state.nativeAkademikExpr) {
                state.nativeAkademikExpr = extracted.expr;
            }
            nativeBtn.removeAttribute('onclick');
            if (nativeBtn.tagName === 'A') nativeBtn.setAttribute('href', 'javascript:void(0)');
            nativeBtn.removeAttribute('data-route');
            nativeBtn.removeAttribute('data-path');
            nativeBtn.setAttribute('data-cs98-upgraded-trigger', '1');
            nativeBtn.setAttribute('aria-expanded', state.accordionOpen ? 'true' : 'false');
            nativeBtn.setAttribute('title', 'Klik untuk membuka pilihan penilaian: Akademik, 8 DPL, Kokurikuler & Ekstrakurikuler');
        }

        attachInlineTail(nativeBtn);

        let sub = document.getElementById('cs98-penilaian-submenu');
        if (!sub) {
            sub = buildPenilaianSubmenu(instantMount);
            nativeBtn.insertAdjacentElement('afterend', sub);
        } else if (nativeBtn.nextElementSibling !== sub) {
            if (instantMount) sub.classList.add('cs98-no-anim');
            nativeBtn.insertAdjacentElement('afterend', sub);
        }
    }

    // B. Upgrade In-Place Tombol "RPM Mendalam" -> "RPM ▾" (2 Sub-Menu)
    function findNativeRpmButton(sidebar) {
        if (!sidebar) return null;
        const already = sidebar.querySelector('[data-cs98-rpm-trigger="1"]');
        if (already) return already;
        const items = Array.from(sidebar.querySelectorAll('button, a')).filter(el =>
            !el.closest('#cs98-penilaian-submenu, #cs98-rpm-submenu')
        );
        return items.find(el => {
            const txt = (el.textContent || '').replace(/[▾▴]/g, '').trim();
            return /^rpm(?:\s*mendalam)?$/i.test(txt);
        }) || null;
    }

    function buildRpmSubmenu(instantMount = true) {
        const sub = document.createElement('div');
        sub.id = 'cs98-rpm-submenu';
        sub.className = `no-print ${state.rpmAccordionOpen ? 'is-open' : ''} ${instantMount ? 'cs98-no-anim' : ''}`;
        sub.setAttribute('data-lm97-keep', '1');

        const inner = document.createElement('div');
        inner.className = 'cs98-sub-inner';

        RPM_ITEMS.forEach(item => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'cs98-domain-btn';
            btn.setAttribute('data-cs98-rpm-item', item.id);
            btn.title = item.label;
            btn.innerHTML = `
                <span class="cs98-domain-left">
                    <span class="cs98-domain-dot" style="background:${item.color};"></span>
                    <span class="cs98-domain-lbl">${item.label}</span>
                </span>
                <span class="cs98-domain-badge" style="display:none;"></span>
            `;
            btn.addEventListener('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                openRpmSubItem(item.id);
            });
            inner.appendChild(btn);
        });

        sub.appendChild(inner);
        return sub;
    }

    function upgradeNativeRpmItemInPlace(sidebar, instantMount = true) {
        const nativeBtn = findNativeRpmButton(sidebar);
        if (!nativeBtn) {
            state.nativeRpmTriggerFound = false;
            return;
        }
        state.nativeRpmTriggerFound = true;

        // Pastikan kata "Mendalam" selalu hilang -> tampil bersih "RPM"
        renameTextNodesInElement(nativeBtn, /rpm\s*mendalam/gi, 'RPM');

        if (nativeBtn.getAttribute('data-cs98-rpm-trigger') !== '1') {
            const extracted = extractNativeTargetFromButton(nativeBtn);
            if (extracted.route) {
                state.nativeRpmRoute = extracted.route;
                state.resolvedRpmRoute = extracted.route;
            } else if (extracted.expr && !state.nativeRpmExpr) {
                state.nativeRpmExpr = extracted.expr;
            }
            nativeBtn.removeAttribute('onclick');
            if (nativeBtn.tagName === 'A') nativeBtn.setAttribute('href', 'javascript:void(0)');
            nativeBtn.removeAttribute('data-route');
            nativeBtn.removeAttribute('data-path');
            nativeBtn.setAttribute('data-cs98-rpm-trigger', '1');
            nativeBtn.setAttribute('aria-expanded', state.rpmAccordionOpen ? 'true' : 'false');
            nativeBtn.setAttribute('title', 'RPM — Buat & Arsip RPM serta Setor Perangkat & Dokumentasi ke Kepala Sekolah');
        }

        attachInlineTail(nativeBtn);

        let sub = document.getElementById('cs98-rpm-submenu');
        if (!sub) {
            sub = buildRpmSubmenu(instantMount);
            nativeBtn.insertAdjacentElement('afterend', sub);
        } else if (nativeBtn.nextElementSibling !== sub) {
            if (instantMount) sub.classList.add('cs98-no-anim');
            nativeBtn.insertAdjacentElement('afterend', sub);
        }
    }

    function updateSidebarStates(forceBadgeRefresh = false) {
        const curP = getHashPath();
        const activeDomainId = getExactActiveDomainId(curP);
        const activeDomain = ASSESSMENT_DOMAINS.find(d => d.id === activeDomainId) || null;
        const activeRpmId = getExactActiveRpmItemId(curP);
        const activeRpm = RPM_ITEMS.find(it => it.id === activeRpmId) || null;
        const badges = getCachedDomainBadges(forceBadgeRefresh);

        // 1. State Accordion Penilaian Akademik
        if (activeDomain && state.userCollapsedOnRoute !== curP && !state.accordionOpen) {
            state.accordionOpen = true;
            saveFlag(PENILAIAN_ACC_KEY, true);
        }

        const penTrig = document.querySelector('[data-cs98-upgraded-trigger="1"]');
        if (penTrig) {
            const expStr = state.accordionOpen ? 'true' : 'false';
            if (penTrig.getAttribute('aria-expanded') !== expStr) penTrig.setAttribute('aria-expanded', expStr);
            const dot = penTrig.querySelector('.cs98-inline-dot');
            if (dot) {
                const showDot = Boolean(activeDomain && !state.accordionOpen);
                const nextDisp = showDot ? 'inline-block' : 'none';
                if (dot.style.display !== nextDisp) dot.style.display = nextDisp;
                if (showDot && dot.style.background !== activeDomain.color) dot.style.background = activeDomain.color;
            }
            if (state.accordionOpen || activeDomainId !== 'akademik') {
                penTrig.classList.remove('active', 'is-active', 'selected');
            }
        }

        const penSub = document.getElementById('cs98-penilaian-submenu');
        if (penSub) {
            if (penSub.classList.contains('is-open') !== state.accordionOpen) {
                penSub.classList.toggle('is-open', state.accordionOpen);
            }
            penSub.querySelectorAll('.cs98-domain-btn').forEach(btn => {
                const did = btn.getAttribute('data-cs98-domain');
                const dom = ASSESSMENT_DOMAINS.find(d => d.id === did);
                const isAct = did === activeDomainId;
                if (btn.classList.contains('is-active') !== isAct) btn.classList.toggle('is-active', isAct);
                if (dom) {
                    const nextBg  = isAct ? dom.bgSoft : '';
                    const nextBd  = isAct ? dom.borderSoft : 'transparent';
                    const nextClr = isAct ? dom.color : '';
                    if (btn.style.background !== nextBg) btn.style.background = nextBg;
                    if (btn.style.borderColor !== nextBd) btn.style.borderColor = nextBd;
                    if (btn.style.color !== nextClr) btn.style.color = nextClr;
                }
                const badgeEl = btn.querySelector('.cs98-domain-badge');
                const bInfo = badges[did];
                if (badgeEl) {
                    if (bInfo && bInfo.text) {
                        if (badgeEl.textContent !== bInfo.text) badgeEl.textContent = bInfo.text;
                        const nextCls = `cs98-domain-badge ${bInfo.cls || ''}`.trim();
                        if (badgeEl.className !== nextCls) badgeEl.className = nextCls;
                        if (badgeEl.style.display !== '') badgeEl.style.display = '';
                    } else if (badgeEl.style.display !== 'none') {
                        badgeEl.style.display = 'none';
                    }
                }
            });
        }

        // 2. State Accordion RPM (Buat & Arsip RPM + Setor Perangkat & Dokumentasi)
        if (activeRpm && state.userCollapsedRpmOnRoute !== curP && !state.rpmAccordionOpen) {
            state.rpmAccordionOpen = true;
            saveFlag(RPM_ACC_KEY, true);
        }

        const rpmTrig = document.querySelector('[data-cs98-rpm-trigger="1"]');
        if (rpmTrig) {
            const expStr = state.rpmAccordionOpen ? 'true' : 'false';
            if (rpmTrig.getAttribute('aria-expanded') !== expStr) rpmTrig.setAttribute('aria-expanded', expStr);
            const dot = rpmTrig.querySelector('.cs98-inline-dot');
            if (dot) {
                const showDot = Boolean(activeRpm && !state.rpmAccordionOpen);
                const nextDisp = showDot ? 'inline-block' : 'none';
                if (dot.style.display !== nextDisp) dot.style.display = nextDisp;
                if (showDot && dot.style.background !== activeRpm.color) dot.style.background = activeRpm.color;
            }
            if (state.rpmAccordionOpen || !activeRpm) {
                rpmTrig.classList.remove('active', 'is-active', 'selected');
            }
        }

        const rpmSub = document.getElementById('cs98-rpm-submenu');
        if (rpmSub) {
            if (rpmSub.classList.contains('is-open') !== state.rpmAccordionOpen) {
                rpmSub.classList.toggle('is-open', state.rpmAccordionOpen);
            }
            rpmSub.querySelectorAll('.cs98-domain-btn').forEach(btn => {
                const iid = btn.getAttribute('data-cs98-rpm-item');
                const item = RPM_ITEMS.find(x => x.id === iid);
                const isAct = iid === activeRpmId;
                if (btn.classList.contains('is-active') !== isAct) btn.classList.toggle('is-active', isAct);
                if (item) {
                    const nextBg  = isAct ? item.bgSoft : '';
                    const nextBd  = isAct ? item.borderSoft : 'transparent';
                    const nextClr = isAct ? item.color : '';
                    if (btn.style.background !== nextBg) btn.style.background = nextBg;
                    if (btn.style.borderColor !== nextBd) btn.style.borderColor = nextBd;
                    if (btn.style.color !== nextClr) btn.style.color = nextClr;
                }
                const badgeEl = btn.querySelector('.cs98-domain-badge');
                if (badgeEl && iid === 'rpm-setor') {
                    const bInfo = badges.setor;
                    if (bInfo && bInfo.text) {
                        if (badgeEl.textContent !== bInfo.text) badgeEl.textContent = bInfo.text;
                        const nextCls = `cs98-domain-badge ${bInfo.cls || ''}`.trim();
                        if (badgeEl.className !== nextCls) badgeEl.className = nextCls;
                        if (badgeEl.style.display !== '') badgeEl.style.display = '';
                    } else if (badgeEl.style.display !== 'none') {
                        badgeEl.style.display = 'none';
                    }
                }
            });
        }
    }

    function mountSidebarUpgrades(instantMount = true, forceBadgeRefresh = false) {
        // Pastikan blok lama "STUDIO PERANGKAT & AI" (Tahap 98.1–98.5) selalu bersih terhapus!
        const oldStudio = document.getElementById('cs98-studio-section');
        if (oldStudio) oldStudio.remove();
        const oldAcc = document.getElementById('cs98-penilaian-accordion');
        if (oldAcc) oldAcc.remove();

        const p = getHashPath();
        if (!isTeacherRoute(p)) {
            const oldPen = document.getElementById('cs98-penilaian-submenu');
            const oldRpm = document.getElementById('cs98-rpm-submenu');
            if (oldPen) oldPen.remove();
            if (oldRpm) oldRpm.remove();
            return;
        }

        const found = findLeftSidebarHost();
        if (!found) return;
        const { sidebar, mountHost } = found;

        if (mountHost.getAttribute('data-cs98-sb-scroll') !== '1') {
            mountHost.setAttribute('data-cs98-sb-scroll', '1');
            mountHost.addEventListener('scroll', () => {
                state.lastSidebarScrollTop = mountHost.scrollTop || 0;
            }, { passive: true });
        }

        upgradeNativePenilaianItemInPlace(sidebar, instantMount);
        upgradeNativeRpmItemInPlace(sidebar, instantMount);
        updateSidebarStates(forceBadgeRefresh);
        restoreCurrentSidebarScroll(mountHost);
    }

    // =========================================================
    // 7. SEMBUNYIKAN 2 KARTU SETOR DASHBOARD & BANNER LAMA
    // =========================================================
    function hideSetorShortcutCardsInRoot(rootEl) {
        if (!rootEl || !isDashboardRoute()) return;

        const candidates = rootEl.querySelectorAll('h2, h3, h4, strong, div, span, p');
        for (const el of candidates) {
            if (el.closest('aside, nav, header, .modal-box, .modal-backdrop, [data-cs98-hidden-setor-card="1"]')) continue;
            if (el.children.length > 3) continue;
            const txt = (el.textContent || '').trim();
            if (!SETOR_ANY_CARD_RX.test(txt)) continue;

            // Naik ke kartu pembungkus kartu setor terkecil (STOP sebelum menyentuh kartu lain seperti Presensi / Identitas!)
            let bestCard = null;
            let cur = el;
            let hops = 0;
            while (cur && cur !== rootEl && cur !== document.body && hops < 7) {
                if (cur.tagName === 'MAIN' || cur.id === 'app') break;
                const cTxt = (cur.textContent || '').trim();
                if (DASH_KEEP_CARD_RX.test(cTxt)) break;
                if (cur.querySelector && cur.querySelector('form, table, input[type="file"], textarea')) break;
                if (cTxt.length <= 650) bestCard = cur;
                // Jika sampai pada elemen button/a/card/section atau saudara dari kartu lain, berhenti
                if (cur.tagName === 'BUTTON' || cur.tagName === 'A' || cur.tagName === 'ARTICLE') break;
                const parentTxt = cur.parentElement ? (cur.parentElement.textContent || '') : '';
                if (DASH_KEEP_CARD_RX.test(parentTxt)) break;
                cur = cur.parentElement;
                hops++;
            }

            if (bestCard) markHiddenSetorCard(bestCard);
        }
    }

    function findAllLegacyAssessmentBanners() {
        const appEl = document.getElementById('app');
        if (!appEl) return [];

        const found = new Set();
        const candidates = appEl.querySelectorAll('h2, h3, h4, strong, div');
        for (const el of candidates) {
            if (el.closest('#rt95-terpadu-root, #cs98-autofill-bar, aside, nav')) continue;
            if (el.children.length > 3) continue;
            const txt = (el.textContent || '').trim();
            if (!LEGACY_BANNER_TITLE_RX.test(txt)) continue;

            let bestCard = null;
            let cur = el.parentElement;
            let hops = 0;
            while (cur && cur !== appEl && cur !== document.body && hops < 6) {
                if (cur.tagName === 'MAIN') break;
                const cTxt = cur.textContent || '';
                const hasMainContent = Boolean(cur.querySelector('table')) || DPL_MAIN_CONTENT_RX.test(cTxt);
                if (hasMainContent) break;
                bestCard = cur;
                if (cur.className && /\b(card|banner|panel|box|an73|bk78)\b/i.test(String(cur.className))) break;
                cur = cur.parentElement;
                hops++;
            }
            if (bestCard) found.add(bestCard);
        }
        return Array.from(found);
    }

    function cleanupLegacyBannerAndDashboardCards() {
        const p = getHashPath();
        const existingBar = document.getElementById('cs98-autofill-bar');
        if (!isTeacherRoute(p)) {
            if (existingBar) existingBar.remove();
            return;
        }

        // 1. Sembunyikan 2 kartu Setor di Dashboard Guru
        if (isDashboardRoute(p)) {
            const appEl = document.getElementById('app');
            if (appEl) hideSetorShortcutCardsInRoot(appEl);
        }

        // 2. Sembunyikan banner 7 tombol lama
        const banners = findAllLegacyAssessmentBanners();
        let primaryBanner = null;
        banners.forEach(banner => {
            if (!primaryBanner) primaryBanner = banner;
            if (banner.getAttribute('data-cs98-hidden-banner') !== '1') {
                banner.setAttribute('data-cs98-hidden-banner', '1');
                banner.style.setProperty('display', 'none', 'important');
                state.hiddenBannerCount++;
            }
        });

        if (primaryBanner && isAcademicInputRoute(p)) {
            const autoBtn = Array.from(primaryBanner.querySelectorAll('button')).find(b => /isi\s*otomatis/i.test(b.textContent || ''));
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
                    primaryBanner.insertAdjacentElement('afterend', bar);
                }
                const trigger = bar.querySelector('#cs98-autofill-trigger');
                if (trigger) trigger.onclick = () => autoBtn.click();
                return;
            }
        }

        if (!isAcademicInputRoute(p) && existingBar) existingBar.remove();
    }

    function fixDomainTopbarBreadcrumb() {
        const activeDomainId = getExactActiveDomainId(getHashPath());
        if (!activeDomainId || activeDomainId === 'akademik') return;
        const dom = ASSESSMENT_DOMAINS.find(d => d.id === activeDomainId);
        if (!dom) return;

        const topNodes = document.querySelectorAll('header *, [class*="topbar" i] *, [id*="gp79" i] *');
        for (const el of topNodes) {
            if (el.closest('#app main, aside')) continue;
            const txt = (el.textContent || '').trim();
            if (/ekosistem\s*asesmen/i.test(txt) && /penilaian\s*akademik/i.test(txt) && txt.length < 90) {
                const leaves = Array.from(el.querySelectorAll('*')).filter(ch => ch.children.length === 0);
                let patched = false;
                leaves.forEach(lf => {
                    const lt = (lf.textContent || '').trim();
                    if (/ekosistem\s*asesmen/i.test(lt)) {
                        lf.textContent = dom.breadcrumbGroup;
                        patched = true;
                    } else if (/penilaian\s*akademik/i.test(lt)) {
                        lf.textContent = dom.breadcrumbPage;
                        patched = true;
                    }
                });
                if (!patched && el.children.length === 0) {
                    el.textContent = `${dom.breadcrumbGroup} › ${dom.breadcrumbPage}`;
                    patched = true;
                }
                if (patched) {
                    state.breadcrumbFixed = true;
                    break;
                }
            }
        }
    }

    function hideDuplicateFloatingCloudBadge(force = false) {
        const now = Date.now();
        if (!force && (now - state.lastCloudCheckAt) < 700) return;
        state.lastCloudCheckAt = now;

        const p = getHashPath();
        if (!p.startsWith('/guru') && !p.startsWith('/admin') && !p.startsWith('/kepsek')) {
            document.querySelectorAll('[data-cs98-dup-cloud="1"]').forEach(el => el.removeAttribute('data-cs98-dup-cloud'));
            return;
        }

        let hasTopbarCloud = false;
        const headerBtns = document.querySelectorAll('header *, [class*="topbar" i] *, [id*="gp79" i] *');
        for (const el of headerBtns) {
            if (el.children.length > 2) continue;
            const txt = (el.textContent || '').trim();
            if (/^[\s•●🟢☁️]*cloud(?:\s+aktif)?$/i.test(txt)) {
                const r = el.getBoundingClientRect();
                if (r.width > 0 && r.height > 0 && r.top >= 0 && r.top < 85) {
                    hasTopbarCloud = true;
                    break;
                }
            }
        }
        if (!hasTopbarCloud) return;

        const vh = window.innerHeight || 800;
        const vw = window.innerWidth || 1200;
        document.querySelectorAll('body > div, body > button, body > span, [id*="cloud" i], [class*="cloud" i]').forEach(el => {
            if (el.id === 'sf94-update-pill' || el.id === 'lm97-sync-hint' || el.closest('#app, aside, header, .modal-box')) return;
            if (el.getAttribute('data-cs98-dup-cloud') === '1') return;
            const txt = (el.textContent || '').trim();
            if (!/^[\s•●🟢☁️]*cloud(?:\s+aktif|\s+tersinkron)?$/i.test(txt)) return;

            const st = window.getComputedStyle(el);
            if (st.position !== 'fixed') return;
            const r = el.getBoundingClientRect();
            if (r.height === 0 || r.height > 64 || r.width > 220) return;
            if (r.bottom < vh - 90 || r.right < vw - 120) return;

            el.setAttribute('data-cs98-dup-cloud', '1');
            state.cloudBadgeCleaned = true;
        });
    }

    // =========================================================
    // 8. PRE-PAINT SYNCHRONOUS RUNNER & DIAGNOSTIK (cs98Inspect())
    // =========================================================
    function runCleanWorkspacePass(forceRefresh = false) {
        if (state.isApplying) return;
        state.isApplying = true;
        try {
            ensureStyles();
            syncDplBodyClass();
            cleanupLegacyBannerAndDashboardCards();
            mountSidebarUpgrades(true, forceRefresh);
            fixDomainTopbarBreadcrumb();
            hideDuplicateFloatingCloudBadge(forceRefresh);
            flushPendingSetorClickIfNeeded();
        } finally {
            state.isApplying = false;
        }
    }

    window.cs98Inspect = async function () {
        await discoverAllTargets();
        const summary = {
            versi: '98.6 (RPM Accordion + Clean Studio + Hide Setor Cards)',
            studioBawahDihapus: !document.getElementById('cs98-studio-section') ? 'YA' : 'TIDAK',
            tombolRpmDiUpgrade: state.nativeRpmTriggerFound ? 'YA (Label: RPM)' : 'TIDAK',
            ruteBuatRpm: state.nativeRpmRoute || state.resolvedRpmRoute,
            targetSetorTerpadu: state.setorTarget?.route || state.setorTarget?.fnName || state.setorTarget?.expr || '(klik langsung kartu tersembunyi)',
            sumberTargetSetor: state.setorTarget?.source || (state.liveSetorPerangkatCard ? 'live-card-ref' : '-'),
            kartuSetorDisembunyikan: state.hiddenSetorCardCount,
            bannerDicegatSebelumPaint: state.prePaintBlockedBanners
        };
        console.log('=== DIAGNOSTIK TAHAP 98.6 ===');
        console.table([summary]);
        return summary;
    };

    window.addEventListener('hashchange', () => {
        state.userCollapsedOnRoute = '';
        state.userCollapsedRpmOnRoute = '';
        syncDplBodyClass();
        queueMicrotask(() => runCleanWorkspacePass(true));
    });

    window.addEventListener('DOMContentLoaded', () => {
        ensureStyles();
        syncDplBodyClass();
        discoverAllTargets();

        const obs = new MutationObserver((mutations) => {
            if (state.isApplying) return;
            const p = getHashPath();
            if (!p.startsWith('/guru') && !p.startsWith('/admin') && !p.startsWith('/kepsek')) return;

            const onlyOwn = mutations.every(m =>
                m.target && m.target.closest && (
                    m.target.closest('#cs98-autofill-bar') ||
                    m.target.closest('#cs98-penilaian-submenu') ||
                    m.target.closest('#cs98-rpm-submenu') ||
                    m.target.closest('.cs98-inline-tail')
                )
            );
            if (onlyOwn) return;

            runCleanWorkspacePass(false);
        });
        obs.observe(document.body, { childList: true, subtree: true });

        runCleanWorkspacePass(true);
        setTimeout(() => runCleanWorkspacePass(true), 300);
    });

    window.addEventListener('load', () => {
        discoverAllTargets();
        runCleanWorkspacePass(true);
    });
})();
