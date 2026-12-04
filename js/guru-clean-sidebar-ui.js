/* =========================================================
   TAHAP 98.2: MENU LIPAT SIDEBAR "PUSAT PENILAIAN" (4 RANAH)
   + CLEAN BANNER + ISOLATED STUDIO SIDEBAR
   (js/guru-clean-sidebar-ui.js)
   - EXACT-ROUTE REGISTRY: AKADEMIK, 8 DPL, KOKURIKULER, EKSKUL
   - KLIK INDUK "PUSAT PENILAIAN" HANYA MELIPAT/MEMBUKA (ZERO JUMP)
   - LENCANA PROGRES MIKRO + TITIK WARNA KONTEKS PER RANAH
   - ADAPTIF PERAN GURU KELAS VS GURU MAPEL
   - PERBAIKI BREADCRUMB & SOROTAN AKTIF KELIRU PADA PENILAIAN DPL
   - TETAP BERSIHKAN BANNER 7 TOMBOL & PIL CLOUD GANDA
   - KOMPATIBEL PENUH DOM MORPHING TAHAP 97.1 (data-lm97-keep="1")
   - DIAGNOSTIK CONSOLE: cs98Inspect()
   ========================================================= */

(function initCleanSidebarAndAccordionTahap98_2() {
    if (window._cs98Initialized) return;
    window._cs98Initialized = true;

    const ACCORDION_STATE_KEY = 'cs98_penilaian_accordion_open_v1';

    // 4 Ranah Penilaian dengan Identitas Warna & Rute Persis
    const ASSESSMENT_DOMAINS = [
        {
            id: 'akademik',
            label: 'Akademik (Mapel)',
            breadcrumbGroup: 'Pusat Penilaian',
            breadcrumbPage: 'Akademik (Mapel)',
            color: '#2563eb',
            bgSoft: 'rgba(37, 99, 235, 0.14)',
            borderSoft: 'rgba(37, 99, 235, 0.34)',
            defaultRoute: '/guru/rekap-penilaian',
            routeCandidates: ['/guru/rekap-penilaian', '/guru/rekap-nilai', '/guru/intrakurikuler/penilaian']
        },
        {
            id: 'dpl',
            label: '8 DPL (Profil Lulusan)',
            breadcrumbGroup: 'Intrakurikuler',
            breadcrumbPage: 'Penilaian 8 DPL',
            color: '#7c3aed',
            bgSoft: 'rgba(124, 58, 237, 0.14)',
            borderSoft: 'rgba(124, 58, 237, 0.34)',
            defaultRoute: '/guru/intrakurikuler/penilaian-dpl',
            routeCandidates: ['/guru/intrakurikuler/penilaian-dpl', '/guru/penilaian-dpl']
        },
        {
            id: 'kokurikuler',
            label: 'Kokurikuler',
            breadcrumbGroup: 'Pusat Penilaian',
            breadcrumbPage: 'Kokurikuler',
            color: '#0d9488',
            bgSoft: 'rgba(13, 148, 136, 0.14)',
            borderSoft: 'rgba(13, 148, 136, 0.34)',
            defaultRoute: '/guru/kokurikuler',
            routeCandidates: ['/guru/kokurikuler', '/guru/kokurikuler/penilaian']
        },
        {
            id: 'ekstrakurikuler',
            label: 'Ekstrakurikuler',
            breadcrumbGroup: 'Pusat Penilaian',
            breadcrumbPage: 'Ekstrakurikuler',
            color: '#ea580c',
            bgSoft: 'rgba(234, 88, 12, 0.14)',
            borderSoft: 'rgba(234, 88, 12, 0.34)',
            defaultRoute: '/guru/ekstrakurikuler',
            routeCandidates: ['/guru/ekstrakurikuler', '/guru/ekstrakurikuler/penilaian']
        }
    ];

    // 3 Alat Studio Perangkat & AI di Blok Terpisah
    const SIDEBAR_TOOLS = [
        {
            id: 'ai-soal',
            icon: '✨',
            label: 'Buat Soal AI',
            scriptHint: 'guru-ai-soal.js',
            btnMatchRx: /buat\s*soal\s*ai/i
        },
        {
            id: 'pdf-soal',
            icon: '📄',
            label: 'Upload PDF Soal (AI)',
            scriptHint: 'guru-pdf-soal.js',
            btnMatchRx: /upload\s*pdf\s*soal/i
        },
        {
            id: 'kisi-remedial',
            icon: '📋',
            label: 'Kisi-Kisi, KKTP & Remedial',
            scriptHint: 'guru-perangkat-asesmen.js',
            btnMatchRx: /kisi[\s-]*kisi.*(?:kktp|remedial)|perangkat\s*asesmen/i
        }
    ];

    const SHARED_HOST_ROUTES = new Set([
        '/guru',
        '/guru/dashboard',
        '/guru/intrakurikuler',
        '/guru/intrakurikuler/penilaian',
        '/guru/intrakurikuler/penilaian-dpl',
        '/guru/intrakurikuler/presensi',
        '/guru/intrakurikuler/rpm',
        '/guru/intrakurikuler/raport',
        '/guru/intrakurikuler/data-kelas',
        '/guru/bank-soal',
        '/guru/analisis-nilai',
        '/guru/rekap-penilaian',
        '/guru/rekap-nilai',
        '/guru/kokurikuler',
        '/guru/ekstrakurikuler'
    ]);

    const BANNER_BTN_RX = /rakit\s*dari\s*bank\s*soal|buat\s*soal\s*ai|upload\s*pdf\s*soal|analisis\s*nilai\s*&\s*bobot|kisi[\s-]*kisi.*kktp|brankas\s*rekap/i;

    const state = {
        accordionOpen: loadSavedAccordionState(),
        userCollapsedOnRoute: '',
        resolvedDomainRoutes: {
            akademik: '/guru/rekap-penilaian',
            dpl: '/guru/intrakurikuler/penilaian-dpl',
            kokurikuler: '/guru/kokurikuler',
            ekstrakurikuler: '/guru/ekstrakurikuler'
        },
        discoveredTargets: {},
        discoveryDone: false,
        discoveryPromise: null,
        obsTimer: 0,
        hiddenBannerCount: 0,
        cloudBadgeCleaned: false,
        breadcrumbFixed: false
    };
    window._cs98State = state;

    function loadSavedAccordionState() {
        try {
            const v = sessionStorage.getItem(ACCORDION_STATE_KEY);
            if (v === '0') return false;
            if (v === '1') return true;
        } catch (e) {}
        return true; // Default terbuka agar 4 ranah penilaian langsung terlihat jelas
    }

    function saveAccordionState(isOpen) {
        try {
            sessionStorage.setItem(ACCORDION_STATE_KEY, isOpen ? '1' : '0');
        } catch (e) {}
    }

    // =========================================================
    // 1. INJEKSI CSS (MENU LIPAT MODERN SAAS + PEMBERSIH BANNER)
    // =========================================================
    function ensureStyles() {
        if (document.getElementById('cs98-clean-css')) return;
        const style = document.createElement('style');
        style.id = 'cs98-clean-css';
        style.textContent = `
            [data-cs98-hidden-banner="1"] {
                display: none !important;
            }
            [data-cs98-dup-cloud="1"] {
                display: none !important;
            }

            /* ========= MENU LIPAT "PUSAT PENILAIAN" DI SIDEBAR ========= */
            #cs98-penilaian-accordion {
                margin: 10px 8px 6px;
                padding: 8px 6px 6px;
                border-top: 1px dashed rgba(148, 163, 184, 0.35);
            }
            .cs98-acc-trigger {
                width: 100%;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                padding: 8px 10px;
                border: 1px solid rgba(148, 163, 184, 0.25);
                border-radius: 10px;
                background: rgba(148, 163, 184, 0.08);
                color: inherit;
                font-family: inherit;
                font-size: 0.81rem;
                font-weight: 800;
                cursor: pointer;
                transition: background 0.14s ease, border-color 0.14s ease;
                box-sizing: border-box;
            }
            .cs98-acc-trigger:hover {
                background: rgba(59, 130, 246, 0.1);
                border-color: rgba(59, 130, 246, 0.28);
            }
            .cs98-acc-trigger-left {
                display: flex;
                align-items: center;
                gap: 8px;
                min-width: 0;
                flex: 1;
            }
            .cs98-acc-trigger-label {
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .cs98-acc-active-dot {
                width: 7px;
                height: 7px;
                border-radius: 50%;
                flex-shrink: 0;
                display: none;
            }
            .cs98-acc-chevron {
                font-size: 0.74rem;
                opacity: 0.72;
                transition: transform 0.16s ease;
                flex-shrink: 0;
            }
            #cs98-penilaian-accordion.is-open .cs98-acc-chevron {
                transform: rotate(180deg);
            }

            .cs98-acc-body {
                display: none;
                flex-direction: column;
                gap: 3px;
                margin-top: 6px;
                padding-left: 8px;
                margin-left: 10px;
                border-left: 1.5px solid rgba(148, 163, 184, 0.32);
            }
            #cs98-penilaian-accordion.is-open .cs98-acc-body {
                display: flex;
            }

            .cs98-domain-btn {
                width: 100%;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 7px;
                padding: 7px 9px;
                border: 1px solid transparent;
                border-radius: 9px;
                background: transparent;
                color: inherit;
                font-family: inherit;
                font-size: 0.79rem;
                font-weight: 600;
                text-align: left;
                cursor: pointer;
                transition: background 0.13s ease, border-color 0.13s ease;
                box-sizing: border-box;
            }
            .cs98-domain-btn:hover {
                background: rgba(148, 163, 184, 0.12);
            }
            .cs98-domain-btn.is-active {
                font-weight: 800;
            }
            .cs98-domain-left {
                display: flex;
                align-items: center;
                gap: 8px;
                min-width: 0;
                flex: 1;
            }
            .cs98-domain-dot {
                width: 8px;
                height: 8px;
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
                font-size: 0.64rem;
                font-weight: 800;
                background: rgba(148, 163, 184, 0.18);
                color: inherit;
                opacity: 0.86;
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

            /* ========= BLOK TERISOLASI STUDIO PERANGKAT & AI ========= */
            #cs98-studio-section {
                margin: 8px 8px 12px;
                padding: 9px 6px 4px;
                border-top: 1px dashed rgba(148, 163, 184, 0.35);
            }
            .cs98-studio-heading {
                padding: 0 8px 6px;
                font-size: 0.65rem;
                font-weight: 800;
                letter-spacing: 0.06em;
                text-transform: uppercase;
                opacity: 0.65;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }
            .cs98-studio-btn {
                width: 100%;
                display: flex;
                align-items: center;
                gap: 9px;
                padding: 8px 10px;
                margin: 2px 0;
                border: 1px solid transparent;
                border-radius: 10px;
                background: transparent;
                color: inherit;
                font-family: inherit;
                font-size: 0.81rem;
                font-weight: 600;
                text-align: left;
                cursor: pointer;
                transition: background 0.14s ease, border-color 0.14s ease;
                box-sizing: border-box;
            }
            .cs98-studio-btn:hover {
                background: rgba(59, 130, 246, 0.12);
                border-color: rgba(59, 130, 246, 0.24);
            }
            .cs98-studio-btn.is-active {
                background: rgba(37, 99, 235, 0.16);
                border-color: rgba(37, 99, 235, 0.35);
                font-weight: 800;
            }
            .cs98-studio-ico {
                flex-shrink: 0;
                width: 20px;
                text-align: center;
                font-size: 0.92rem;
                line-height: 1;
            }
            .cs98-studio-lbl {
                flex: 1;
                min-width: 0;
                white-space: nowrap;
                overflow: hidden;
                text-overflow: ellipsis;
            }

            /* Pil ringkas khusus Penilaian Akademik (BUKAN Penilaian DPL) */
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
                #cs98-penilaian-accordion,
                #cs98-studio-section,
                #cs98-autofill-bar { display: none !important; }
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    // =========================================================
    // 2. EXACT-ROUTE REGISTRY (URUTAN SPESIFIK -> ANTI TABRAKAN)
    // =========================================================
    function getHashPath() {
        return (String(window.location.hash || '').replace(/^#/, '').split('?')[0] || '/')
            .trim()
            .replace(/\/+$/, '')
            .toLowerCase() || '/';
    }

    function todayISO() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function isTeacherRoute(p) {
        return p.startsWith('/guru');
    }

    // Cek 8 DPL PALING PERTAMA agar tidak pernah dianggap sebagai Penilaian Akademik!
    function getExactActiveDomainId(pathStr) {
        const p = String(pathStr || getHashPath()).toLowerCase().replace(/\/+$/, '');
        if (p.includes('penilaian-dpl') || /^\/guru\/(?:intrakurikuler\/)?dpl(?:\/|$)/.test(p)) {
            return 'dpl';
        }
        if (
            p === '/guru/rekap-penilaian' || p.startsWith('/guru/rekap-penilaian/') ||
            p === '/guru/rekap-nilai' || p.startsWith('/guru/rekap-nilai/') ||
            p === '/guru/intrakurikuler/penilaian' || p.startsWith('/guru/intrakurikuler/penilaian/') ||
            p === '/guru/penilaian-akademik' || p.startsWith('/guru/penilaian-akademik/')
        ) {
            return 'akademik';
        }
        if (p === '/guru/kokurikuler' || p.startsWith('/guru/kokurikuler/')) {
            return 'kokurikuler';
        }
        if (p === '/guru/ekstrakurikuler' || p.startsWith('/guru/ekstrakurikuler/')) {
            return 'ekstrakurikuler';
        }
        return '';
    }

    function isAcademicInputRoute(p) {
        if (getExactActiveDomainId(p) === 'dpl') return false;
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

    // Hitung lencana progres mikro ringan dari localStorage (tanpa efek samping)
    function computeDomainBadges(roleMeta) {
        const badges = {
            akademik: { text: '', cls: '' },
            dpl: { text: '', cls: '' },
            kokurikuler: { text: '', cls: '' },
            ekstrakurikuler: { text: '', cls: '' }
        };

        try {
            // 1. Akademik: jumlah sesi di guru_rekap_tanggal_v1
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
                if (totalSesi > 0) {
                    badges.akademik = { text: `${totalSesi} sesi`, cls: 'is-primary' };
                } else if (roleMeta.isGuruMapel) {
                    badges.akademik = { text: 'Utama', cls: 'is-primary' };
                }
            } else if (roleMeta.isGuruMapel) {
                badges.akademik = { text: 'Utama', cls: 'is-primary' };
            }

            // 2. DPL / Kokurikuler / Ekstrakurikuler: deteksi ringan status hari ini / entri tercatat
            const today = todayISO();
            let dplToday = false;
            let dplCount = 0;
            let kokuCount = 0;
            let ekskulCount = 0;

            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i) || '';
                const kl = k.toLowerCase();
                if (!/dpl|kokurikuler|ekskul|ekstrakurikuler/i.test(kl)) continue;
                const raw = localStorage.getItem(k) || '';
                if (!raw || raw.length < 3) continue;

                if (kl.includes('dpl')) {
                    if (raw.includes(today)) dplToday = true;
                    try {
                        const p = JSON.parse(raw);
                        if (Array.isArray(p)) dplCount += p.length;
                        else if (p && typeof p === 'object') dplCount += Object.keys(p).length;
                    } catch (e) {}
                } else if (kl.includes('kokurikuler')) {
                    try {
                        const p = JSON.parse(raw);
                        if (Array.isArray(p)) kokuCount += p.length;
                        else if (p && typeof p === 'object') kokuCount += Object.keys(p).length;
                    } catch (e) {}
                } else if (kl.includes('ekskul') || kl.includes('ekstrakurikuler')) {
                    try {
                        const p = JSON.parse(raw);
                        if (Array.isArray(p)) ekskulCount += p.length;
                        else if (p && typeof p === 'object') ekskulCount += Object.keys(p).length;
                    } catch (e) {}
                }
            }

            if (dplToday) badges.dpl = { text: 'Hari ini ✓', cls: 'is-done' };
            else if (dplCount > 0) badges.dpl = { text: 'Aktif', cls: '' };

            if (kokuCount > 0) badges.kokurikuler = { text: 'Aktif', cls: '' };
            if (ekskulCount > 0) badges.ekstrakurikuler = { text: 'Aktif', cls: '' };
        } catch (e) {}

        return badges;
    }

    // =========================================================
    // 3. AUTO-DISCOVERY RUTE AKTUAL DARI app.js & MODUL STUDIO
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

    async function discoverExactAppRoutes() {
        const appUrl = findScriptUrlByHint('app.js');
        if (!appUrl) return;
        try {
            const resp = await fetch(appUrl, { cache: 'force-cache' });
            if (!resp.ok) return;
            const code = await resp.text();
            if (!code) return;

            // Temukan semua rute /guru/... yang memang terdaftar di app.js
            const foundRoutes = new Set();
            const rx = /['"`](#?\/guru\/[a-z0-9/_-]+)['"`]/gi;
            let m;
            while ((m = rx.exec(code)) !== null) {
                foundRoutes.add(m[1].replace(/^#/, '').replace(/\/+$/, '').toLowerCase());
            }

            // Pilih rute paling tepat yang benar-benar ada di app.js untuk setiap ranah
            ASSESSMENT_DOMAINS.forEach(dom => {
                if (dom.id === 'akademik') {
                    // Akademik selalu utamakan Rekap Penilaian Terpadu (Tahap 95.1)
                    state.resolvedDomainRoutes.akademik = '/guru/rekap-penilaian';
                    return;
                }
                const hit = dom.routeCandidates.find(r => foundRoutes.has(r));
                if (hit) state.resolvedDomainRoutes[dom.id] = hit;
            });
        } catch (e) {}
    }

    function extractTargetFromModuleCode(tool, code) {
        if (!code) return null;

        const routeRx = /['"`](#?\/guru\/[a-z0-9/_-]+)['"`]/gi;
        const routeCounts = new Map();
        let m;
        while ((m = routeRx.exec(code)) !== null) {
            const raw = m[1].replace(/^#/, '').replace(/\/+$/, '').toLowerCase();
            if (!raw || raw.length < 7 || SHARED_HOST_ROUTES.has(raw)) continue;
            routeCounts.set(raw, (routeCounts.get(raw) || 0) + 1);
        }

        if (routeCounts.size > 0) {
            const sorted = Array.from(routeCounts.entries()).sort((a, b) =>
                (a[0].split('/').length - b[0].split('/').length) || (b[1] - a[1])
            );
            const bestRoute = sorted[0][0];
            const handlesRoute = new RegExp(`(?:startsWith|===|==|includes|navigateTo)\\s*\\(?\\s*['"\`]#?${bestRoute.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(code);
            if (handlesRoute) {
                return { type: 'route', route: bestRoute, source: `script-route:${tool.scriptHint}` };
            }
        }

        const onclickRx = /onclick\s*=\s*["']([^"']{4,140})["']/gi;
        while ((m = onclickRx.exec(code)) !== null) {
            const expr = m[1].trim();
            const around = code.slice(Math.max(0, m.index - 160), Math.min(code.length, m.index + m[0].length + 220));
            if (!tool.btnMatchRx.test(around)) continue;

            const navMatch = expr.match(/navigateTo\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/i);
            if (navMatch) return { type: 'route', route: navMatch[1].replace(/^#/, ''), source: `script-btn-route:${tool.scriptHint}` };

            const fnMatch = expr.match(/(?:window\.)?([A-Za-z0-9_$]+)\s*\(/);
            if (fnMatch && typeof window[fnMatch[1]] === 'function') {
                return { type: 'expr', expr, fnName: fnMatch[1], source: `script-btn-onclick:${tool.scriptHint}` };
            }
        }

        const winFnRx = /window\.([A-Za-z0-9_$]+)\s*=\s*(?:async\s+)?function\b/g;
        const excludeRx = /close|hide|save|delete|remove|reset|submit|copy|print|export|download|toggle|select|filter|change|update|sync|inspect|debug|init|handleRoute|getAll|setAll|reconcile|parse|format|renderRow/i;
        const candidates = [];
        while ((m = winFnRx.exec(code)) !== null) {
            const fnName = m[1];
            if (typeof window[fnName] !== 'function' || excludeRx.test(fnName)) continue;
            let score = 0;
            if (/open/i.test(fnName)) score += 10;
            if (/studio|modal|wizard|workspace|panel|hub/i.test(fnName)) score += 6;
            if (/show|start|launch/i.test(fnName)) score += 4;
            if (/ai|pdf|kisi|kktp|remedial|perangkat/i.test(fnName)) score += 3;
            if (score > 0) candidates.push({ fnName, score });
        }
        candidates.sort((a, b) => b.score - a.score);
        if (candidates.length > 0) {
            return { type: 'fn', fnName: candidates[0].fnName, source: `script-winfn:${tool.scriptHint}` };
        }
        return null;
    }

    async function discoverAllTargets() {
        if (state.discoveryDone) return state.discoveredTargets;
        if (state.discoveryPromise) return state.discoveryPromise;

        state.discoveryPromise = (async () => {
            await discoverExactAppRoutes();
            for (const tool of SIDEBAR_TOOLS) {
                if (state.discoveredTargets[tool.id]) continue;
                const url = findScriptUrlByHint(tool.scriptHint);
                if (!url) continue;
                try {
                    const resp = await fetch(url, { cache: 'force-cache' });
                    if (!resp.ok) continue;
                    const code = await resp.text();
                    const hit = extractTargetFromModuleCode(tool, code);
                    if (hit) state.discoveredTargets[tool.id] = hit;
                } catch (e) {}
            }
            state.discoveryDone = true;
            updateSidebarStates();
            return state.discoveredTargets;
        })();

        return state.discoveryPromise;
    }

    function navigateDirectClean(route) {
        const clean = '/' + String(route || '').replace(/^#?\/+/, '').replace(/\/+$/, '');
        if (getHashPath() === clean.toLowerCase()) return;
        if (typeof window.navigateTo === 'function') {
            window.navigateTo(clean);
        } else {
            window.location.hash = '#' + clean;
        }
    }

    async function openStudioToolDirect(toolId) {
        const tool = SIDEBAR_TOOLS.find(t => t.id === toolId);
        if (!tool) return;
        if (!state.discoveredTargets[toolId]) await discoverAllTargets();
        const target = state.discoveredTargets[toolId];

        if (target && target.type === 'route' && target.route) {
            navigateDirectClean(target.route);
            return;
        }

        const hiddenBanner = document.querySelector('[data-cs98-hidden-banner="1"]');
        if (hiddenBanner) {
            const liveBtn = Array.from(hiddenBanner.querySelectorAll('button, a')).find(b =>
                tool.btnMatchRx.test((b.textContent || '').trim())
            );
            if (liveBtn) { liveBtn.click(); return; }
        }

        if (target && target.type === 'expr' && target.expr) {
            try { (new Function(target.expr)).call(window); return; } catch (e) {}
        }

        if (target && target.type === 'fn' && typeof window[target.fnName] === 'function') {
            try {
                const fn = window[target.fnName];
                const { activeClassId } = getTeacherRoleMeta();
                if (fn.length >= 1 && activeClassId) fn(activeClassId);
                else fn();
                return;
            } catch (e) {}
        }

        if (typeof window.showToast === 'function') {
            window.showToast(`Buka menu Bank Soal atau Analisis Nilai untuk menggunakan "${tool.label}".`, 'info');
        }
    }
    window.cs98OpenTool = openStudioToolDirect;

    // =========================================================
    // 4. PASANG MENU LIPAT "PUSAT PENILAIAN" & BLOK STUDIO DI SIDEBAR
    // =========================================================
    function findLeftSidebarHost() {
        const candidates = Array.from(document.querySelectorAll('aside, [id*="sidebar" i], [class*="sidebar" i]'));
        for (const sb of candidates) {
            if (sb.closest('#app main, .modal-box, #sb92-portal-overlay')) continue;
            const r = sb.getBoundingClientRect();
            if (r.width < 48 || r.width > 360 || r.height < 200 || r.left > 100) continue;
            const navText = sb.textContent || '';
            if (!/dashboard|bank\s*soal|analisis\s*nilai|penilaian|data\s*kelas/i.test(navText)) continue;

            const navBody =
                sb.querySelector('nav, [class*="nav-list" i], [class*="menu" i], [class*="scroll" i]') ||
                sb;
            return { sidebar: sb, mountHost: navBody };
        }
        return null;
    }

    function updateSidebarStates() {
        const curP = getHashPath();
        const activeDomainId = getExactActiveDomainId(curP);
        const activeDomain = ASSESSMENT_DOMAINS.find(d => d.id === activeDomainId) || null;
        const roleMeta = getTeacherRoleMeta();
        const badges = computeDomainBadges(roleMeta);

        // 1. Auto-buka accordion jika pengguna masuk ke salah satu ranah (kecuali baru sengaja dilipat di rute ini)
        if (activeDomain && state.userCollapsedOnRoute !== curP && !state.accordionOpen) {
            state.accordionOpen = true;
            saveAccordionState(true);
        }

        const acc = document.getElementById('cs98-penilaian-accordion');
        if (acc) {
            acc.classList.toggle('is-open', state.accordionOpen);
            const trig = acc.querySelector('.cs98-acc-trigger');
            if (trig) trig.setAttribute('aria-expanded', state.accordionOpen ? 'true' : 'false');

            const actDot = acc.querySelector('.cs98-acc-active-dot');
            if (actDot) {
                if (activeDomain && !state.accordionOpen) {
                    actDot.style.display = 'inline-block';
                    actDot.style.background = activeDomain.color;
                } else {
                    actDot.style.display = 'none';
                }
            }

            acc.querySelectorAll('.cs98-domain-btn').forEach(btn => {
                const did = btn.getAttribute('data-cs98-domain');
                const dom = ASSESSMENT_DOMAINS.find(d => d.id === did);
                const isAct = did === activeDomainId;
                btn.classList.toggle('is-active', isAct);
                if (dom) {
                    btn.style.background = isAct ? dom.bgSoft : '';
                    btn.style.borderColor = isAct ? dom.borderSoft : 'transparent';
                }
                const badgeEl = btn.querySelector('.cs98-domain-badge');
                const bInfo = badges[did];
                if (badgeEl) {
                    if (bInfo && bInfo.text) {
                        badgeEl.textContent = bInfo.text;
                        badgeEl.className = `cs98-domain-badge ${bInfo.cls || ''}`;
                        badgeEl.style.display = '';
                    } else {
                        badgeEl.style.display = 'none';
                    }
                }
            });
        }

        // 2. Update status aktif blok Studio Perangkat & AI
        document.querySelectorAll('#cs98-studio-section .cs98-studio-btn').forEach(btn => {
            const tid = btn.getAttribute('data-cs98-tool');
            const target = state.discoveredTargets[tid];
            const isAct = Boolean(target && target.type === 'route' && target.route && curP.startsWith(target.route.toLowerCase()));
            btn.classList.toggle('is-active', isAct);
        });

        // 3. Koreksi sorotan .active keliru pada tombol native "Penilaian Akademik" saat berada di Penilaian DPL!
        if (activeDomainId === 'dpl') {
            const found = findLeftSidebarHost();
            if (found) {
                found.sidebar.querySelectorAll('button, a').forEach(el => {
                    if (el.closest('#cs98-penilaian-accordion, #cs98-studio-section')) return;
                    const txt = (el.textContent || '').trim();
                    if (/penilaian\s*akademik/i.test(txt) && !/dpl/i.test(txt)) {
                        el.classList.remove('active', 'is-active', 'selected');
                    }
                });
            }
        }
    }

    function mountSidebarAccordionAndStudio() {
        const p = getHashPath();
        if (!isTeacherRoute(p)) {
            const oldAcc = document.getElementById('cs98-penilaian-accordion');
            const oldSec = document.getElementById('cs98-studio-section');
            if (oldAcc) oldAcc.remove();
            if (oldSec) oldSec.remove();
            return;
        }

        document.querySelectorAll('[data-cs98-item]').forEach(el => el.remove());

        const found = findLeftSidebarHost();
        if (!found) return;
        const { mountHost } = found;

        // A. Pasang Menu Lipat "Pusat Penilaian" (4 Ranah)
        let acc = document.getElementById('cs98-penilaian-accordion');
        if (!acc) {
            acc = document.createElement('div');
            acc.id = 'cs98-penilaian-accordion';
            acc.className = `no-print ${state.accordionOpen ? 'is-open' : ''}`;
            acc.setAttribute('data-lm97-keep', '1');

            const trig = document.createElement('button');
            trig.type = 'button';
            trig.className = 'cs98-acc-trigger';
            trig.setAttribute('aria-expanded', state.accordionOpen ? 'true' : 'false');
            trig.title = 'Klik untuk membuka/melipat 4 ranah penilaian';
            trig.innerHTML = `
                <span class="cs98-acc-trigger-left">
                    <span>📊</span>
                    <span class="cs98-acc-trigger-label">Pusat Penilaian</span>
                    <span class="cs98-acc-active-dot"></span>
                </span>
                <span class="cs98-acc-chevron">▾</span>
            `;
            trig.addEventListener('click', (ev) => {
                ev.preventDefault();
                ev.stopPropagation();
                state.accordionOpen = !state.accordionOpen;
                saveAccordionState(state.accordionOpen);
                state.userCollapsedOnRoute = state.accordionOpen ? '' : getHashPath();
                updateSidebarStates();
            });
            acc.appendChild(trig);

            const body = document.createElement('div');
            body.className = 'cs98-acc-body';
            ASSESSMENT_DOMAINS.forEach(dom => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'cs98-domain-btn';
                btn.setAttribute('data-cs98-domain', dom.id);
                btn.title = `Buka Penilaian ${dom.label}`;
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
                    const route = state.resolvedDomainRoutes[dom.id] || dom.defaultRoute;
                    navigateDirectClean(route);
                });
                body.appendChild(btn);
            });
            acc.appendChild(body);
            mountHost.appendChild(acc);
        } else if (acc.parentElement !== mountHost) {
            mountHost.appendChild(acc);
        }

        // B. Pasang Blok Terisolasi "Studio Perangkat & AI" tepat di bawahnya
        let sec = document.getElementById('cs98-studio-section');
        if (!sec) {
            sec = document.createElement('div');
            sec.id = 'cs98-studio-section';
            sec.className = 'no-print';
            sec.setAttribute('data-lm97-keep', '1');

            const heading = document.createElement('div');
            heading.className = 'cs98-studio-heading';
            heading.textContent = 'Studio Perangkat & AI';
            sec.appendChild(heading);

            SIDEBAR_TOOLS.forEach(tool => {
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.className = 'cs98-studio-btn';
                btn.setAttribute('data-cs98-tool', tool.id);
                btn.title = tool.label;
                btn.innerHTML = `<span class="cs98-studio-ico">${tool.icon}</span><span class="cs98-studio-lbl">${tool.label}</span>`;
                btn.addEventListener('click', (ev) => {
                    ev.preventDefault();
                    ev.stopPropagation();
                    openStudioToolDirect(tool.id);
                });
                sec.appendChild(btn);
            });
            mountHost.appendChild(sec);
        } else if (sec.parentElement !== mountHost) {
            mountHost.appendChild(sec);
        }

        // Pastikan urutan rapi: Pusat Penilaian di atas Studio Perangkat & AI
        if (acc.nextElementSibling !== sec) {
            acc.insertAdjacentElement('afterend', sec);
        }

        updateSidebarStates();
    }

    // =========================================================
    // 5. PEMBERSIH BANNER LAMA, BREADCRUMB 4 RANAH & PIL CLOUD GANDA
    // =========================================================
    function harvestFromBanner(banner) {
        if (!banner) return;
        banner.querySelectorAll('button, a').forEach(btn => {
            const txt = (btn.textContent || '').trim();
            const onclk = (btn.getAttribute('onclick') || '').trim();
            if (!txt || !onclk) return;

            SIDEBAR_TOOLS.forEach(tool => {
                if (state.discoveredTargets[tool.id] || !tool.btnMatchRx.test(txt)) return;
                const navMatch = onclk.match(/navigateTo\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/i);
                if (navMatch) {
                    state.discoveredTargets[tool.id] = { type: 'route', route: navMatch[1].replace(/^#/, ''), source: 'banner-onclick-route' };
                } else {
                    const fnMatch = onclk.match(/(?:window\.)?([A-Za-z0-9_$]+)\s*\(/);
                    if (fnMatch && typeof window[fnMatch[1]] === 'function') {
                        state.discoveredTargets[tool.id] = { type: 'expr', expr: onclk, fnName: fnMatch[1], source: 'banner-onclick-expr' };
                    }
                }
            });
        });
    }

    function findLegacyAssessmentBanner() {
        const appEl = document.getElementById('app');
        if (!appEl) return null;

        const candidates = appEl.querySelectorAll('h2, h3, h4, strong, div');
        for (const el of candidates) {
            if (el.closest('#rt95-terpadu-root, #cs98-autofill-bar, aside, nav')) continue;
            if (el.children.length > 3) continue;
            const txt = (el.textContent || '').trim();
            if (!/analisis\s*butir\s*soal\s*&\s*studio\s*perangkat\s*asesmen/i.test(txt)) continue;

            let cur = el.parentElement;
            let hops = 0;
            while (cur && cur !== appEl && cur !== document.body && hops < 6) {
                if (cur.tagName === 'MAIN') break;
                const btns = Array.from(cur.querySelectorAll('button, a'));
                const matchedBtns = btns.filter(b => BANNER_BTN_RX.test(b.textContent || ''));
                const hasMainContent = Boolean(cur.querySelector('table')) || /2\.5\s*penilaian\s*dpl/i.test(cur.textContent || '');
                if (matchedBtns.length >= 2 && !hasMainContent) return cur;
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
            harvestFromBanner(banner);
            if (banner.getAttribute('data-cs98-hidden-banner') !== '1') {
                banner.setAttribute('data-cs98-hidden-banner', '1');
                state.hiddenBannerCount++;
            }

            if (isAcademicInputRoute(p)) {
                const autoBtn = Array.from(banner.querySelectorAll('button')).find(b => /isi\s*otomatis/i.test(b.textContent || ''));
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
                    if (trigger) trigger.onclick = () => autoBtn.click();
                    return;
                }
            }
        }

        if (!isAcademicInputRoute(p) && existingBar) existingBar.remove();
    }

    function fixDomainTopbarBreadcrumb() {
        const activeDomainId = getExactActiveDomainId(getHashPath());
        if (!activeDomainId) return;
        const dom = ASSESSMENT_DOMAINS.find(d => d.id === activeDomainId);
        if (!dom) return;

        // Perbaiki hanya jika breadcrumb atas salah menampilkan "Penilaian Akademik" pada DPL/Kokurikuler/Ekskul
        if (activeDomainId === 'akademik') return;

        const topNodes = document.querySelectorAll('header *, [class*="topbar" i] *, [id*="gp79" i] *');
        for (const el of topNodes) {
            if (el.closest('#app main, aside')) continue;
            const rect = el.getBoundingClientRect();
            if (rect.height === 0 || rect.top > 90) continue;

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

    function hideDuplicateFloatingCloudBadge() {
        const p = getHashPath();
        if (!p.startsWith('/guru') && !p.startsWith('/admin') && !p.startsWith('/kepsek')) {
            document.querySelectorAll('[data-cs98-dup-cloud="1"]').forEach(el => el.removeAttribute('data-cs98-dup-cloud'));
            return;
        }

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

        const vh = window.innerHeight || 800;
        const vw = window.innerWidth || 1200;
        document.querySelectorAll('body > div, body > button, body > span, [id*="cloud" i], [class*="cloud" i]').forEach(el => {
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
    // 6. KOORDINATOR & DIAGNOSTIK CONSOLE (Ketik: cs98Inspect())
    // =========================================================
    function runCleanWorkspacePass() {
        ensureStyles();
        cleanupLegacyBannerAndMountAutofill();
        mountSidebarAccordionAndStudio();
        fixDomainTopbarBreadcrumb();
        hideDuplicateFloatingCloudBadge();
    }

    function schedulePass(delay = 70) {
        if (state.obsTimer) clearTimeout(state.obsTimer);
        state.obsTimer = setTimeout(runCleanWorkspacePass, delay);
    }

    window.cs98Inspect = async function () {
        await discoverAllTargets();
        const domainRows = ASSESSMENT_DOMAINS.map(d => ({
            ranah: d.label,
            ruteTujuan: state.resolvedDomainRoutes[d.id] || d.defaultRoute,
            aktifSekarang: getExactActiveDomainId(getHashPath()) === d.id ? 'YA' : '-'
        }));
        const studioRows = SIDEBAR_TOOLS.map(t => {
            const tgt = state.discoveredTargets[t.id];
            return {
                studio: t.label,
                tipeTarget: tgt?.type || '(belum ditemukan)',
                targetAktual: tgt?.route || tgt?.fnName || tgt?.expr || '-'
            };
        });
        console.log('=== DIAGNOSTIK TAHAP 98.2 (MENU LIPAT PUSAT PENILAIAN + STUDIO) ===');
        console.table(domainRows);
        console.table(studioRows);
        return { domainRows, studioRows };
    };

    window.addEventListener('hashchange', () => {
        state.userCollapsedOnRoute = '';
        schedulePass(70);
    });

    window.addEventListener('DOMContentLoaded', () => {
        ensureStyles();
        discoverAllTargets();

        const obs = new MutationObserver((mutations) => {
            const p = getHashPath();
            if (!p.startsWith('/guru') && !p.startsWith('/admin') && !p.startsWith('/kepsek')) return;
            const onlyOwn = mutations.every(m =>
                m.target && m.target.closest && (
                    m.target.closest('#cs98-autofill-bar') ||
                    m.target.closest('#cs98-studio-section') ||
                    m.target.closest('#cs98-penilaian-accordion')
                )
            );
            if (onlyOwn) return;
            schedulePass(80);
        });
        obs.observe(document.body, { childList: true, subtree: true });

        schedulePass(140);
        setTimeout(runCleanWorkspacePass, 550);
    });

    window.addEventListener('load', () => {
        discoverAllTargets();
        schedulePass(100);
    });
})();
