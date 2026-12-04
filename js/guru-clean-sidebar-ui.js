/* =========================================================
   TAHAP 98.1: CLEAN BANNER + ISOLATED STUDIO SIDEBAR
   (js/guru-clean-sidebar-ui.js)
   - ZERO CLONENODE & ZERO SISIP TENGAH -> MENU BAWAAN AMAN 100%
   - ZERO FALLBACK BOUNCE & ZERO PENDING HIJACK (ANTI BOLAK-BALIK!)
   - AUTO-DISCOVER RUTE / FUNGSI PEMBUKA PERSIS DARI TIAP FILE:
     * js/guru-ai-soal.js           -> ✨ Buat Soal AI
     * js/guru-pdf-soal.js          -> 📄 Upload PDF Soal (AI)
     * js/guru-perangkat-asesmen.js -> 📋 Kisi-Kisi, KKTP & Remedial
   - SEMBUNYIKAN BANNER 7 TOMBOL + 1 PIL RINGKAS DI PENILAIAN AKADEMIK
   - PERBAIKI BREADCRUMB PENILAIAN DPL & BERSIHKAN PIL CLOUD GANDA
   - DIAGNOSTIK CONSOLE: cs98Inspect()
   ========================================================= */

(function initCleanSidebarAndBannerTahap98_1() {
    if (window._cs98Initialized) return;
    window._cs98Initialized = true;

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
        discoveredTargets: {}, // toolId -> { type: 'route'|'expr'|'fn', route?, expr?, fnName?, source }
        discoveryDone: false,
        discoveryPromise: null,
        obsTimer: 0,
        hiddenBannerCount: 0,
        cloudBadgeCleaned: false,
        breadcrumbFixed: false
    };
    window._cs98State = state;

    // =========================================================
    // 1. INJEKSI CSS (TERISOLASI TOTAL DARI MENU SIDEBAR BAWAAN)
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

            /* Blok terpisah di bagian bawah sidebar (tidak pernah menggeser menu bawaan!) */
            #cs98-studio-section {
                margin: 10px 8px 12px;
                padding: 10px 6px 4px;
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
                transition: background 0.14s ease, border-color 0.14s ease, color 0.14s ease;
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
                #cs98-studio-section,
                #cs98-autofill-bar { display: none !important; }
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    function getHashPath() {
        return (String(window.location.hash || '').replace(/^#/, '').split('?')[0] || '/')
            .trim()
            .replace(/\/+$/, '')
            .toLowerCase() || '/';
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
    // 2. AUTO-DISCOVERY RUTE & FUNGSI PERSIS PER FILE MODUL
    // =========================================================
    function findScriptUrlByHint(hint) {
        const scripts = Array.from(document.querySelectorAll('script[src]'));
        for (const s of scripts) {
            const src = s.getAttribute('src') || '';
            if (src.toLowerCase().includes(hint.toLowerCase())) {
                try {
                    return new URL(src, window.location.href).href;
                } catch (e) {}
            }
        }
        try {
            return new URL('js/' + hint, window.location.href).href;
        } catch (e) {
            return '';
        }
    }

    function extractTargetFromModuleCode(tool, code) {
        if (!code) return null;

        // 1. Cari rute khusus yang didefinisikan DI DALAM file modul ini (bukan rute umum shared!)
        const routeRx = /['"`](#?\/guru\/[a-z0-9/_-]+)['"`]/gi;
        const routeCounts = new Map();
        let m;
        while ((m = routeRx.exec(code)) !== null) {
            const raw = m[1].replace(/^#/, '').replace(/\/+$/, '').toLowerCase();
            if (!raw || raw.length < 7) continue;
            if (SHARED_HOST_ROUTES.has(raw)) continue;
            // Abaikan sub-rute yang hanya berupa prefix pendek
            routeCounts.set(raw, (routeCounts.get(raw) || 0) + 1);
        }

        // Jika modul punya rute halaman tersendiri (misal /guru/perangkat-asesmen, /guru/ai-soal, /guru/pdf-soal)
        if (routeCounts.size > 0) {
            // Utamakan rute yang muncul paling sering / paling pendek (root rute modul)
            const sorted = Array.from(routeCounts.entries()).sort((a, b) =>
                (a[0].split('/').length - b[0].split('/').length) || (b[1] - a[1])
            );
            const bestRoute = sorted[0][0];
            // Pastikan file juga menangani rute tersebut (bukan sekadar menyebut rute modul lain)
            const handlesRoute = new RegExp(`(?:startsWith|===|==|includes|navigateTo)\\s*\\(?\\s*['"\`]#?${bestRoute.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i').test(code);
            if (handlesRoute) {
                return { type: 'route', route: bestRoute, source: `script-route:${tool.scriptHint}` };
            }
        }

        // 2. Cari ekspresi onclick="window.xxx(...)" pada tombol banner yang ditulis di dalam file ini
        const onclickRx = /onclick\s*=\s*["']([^"']{4,140})["']/gi;
        while ((m = onclickRx.exec(code)) !== null) {
            const expr = m[1].trim();
            const ctxStart = Math.max(0, m.index - 160);
            const ctxEnd = Math.min(code.length, m.index + m[0].length + 220);
            const around = code.slice(ctxStart, ctxEnd);
            if (!tool.btnMatchRx.test(around)) continue;

            const navMatch = expr.match(/navigateTo\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/i);
            if (navMatch) {
                return { type: 'route', route: navMatch[1].replace(/^#/, ''), source: `script-btn-route:${tool.scriptHint}` };
            }
            const fnMatch = expr.match(/(?:window\.)?([A-Za-z0-9_$]+)\s*\(/);
            if (fnMatch && typeof window[fnMatch[1]] === 'function') {
                return { type: 'expr', expr, fnName: fnMatch[1], source: `script-btn-onclick:${tool.scriptHint}` };
            }
        }

        // 3. Cari deklarasi window.<fnName> = function (...) khusus milik file ini!
        const winFnRx = /window\.([A-Za-z0-9_$]+)\s*=\s*(?:async\s+)?function\b/g;
        const excludeRx = /close|hide|save|delete|remove|reset|submit|copy|print|export|download|toggle|select|filter|change|update|sync|inspect|debug|init|handleRoute|getAll|setAll|reconcile|parse|format|renderRow/i;
        const candidates = [];
        while ((m = winFnRx.exec(code)) !== null) {
            const fnName = m[1];
            if (typeof window[fnName] !== 'function') continue;
            if (excludeRx.test(fnName)) continue;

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

    async function discoverAllToolTargets() {
        if (state.discoveryDone) return state.discoveredTargets;
        if (state.discoveryPromise) return state.discoveryPromise;

        state.discoveryPromise = (async () => {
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
            updateStudioActiveStates();
            return state.discoveredTargets;
        })();

        return state.discoveryPromise;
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

        // Pastikan hasil pemindaian file modul sudah tersedia
        if (!state.discoveredTargets[toolId]) {
            await discoverAllToolTargets();
        }

        const target = state.discoveredTargets[toolId];

        // 1. Jika punya rute halaman langsung -> langsung pindah 1 langkah (ZERO BOUNCE!)
        if (target && target.type === 'route' && target.route) {
            navigateDirectClean(target.route);
            return;
        }

        // 2. Jika ada tombol asli persis di banner tersembunyi halaman aktif -> klik langsung tanpa pindah halaman
        const hiddenBanner = document.querySelector('[data-cs98-hidden-banner="1"]');
        if (hiddenBanner) {
            const liveBtn = Array.from(hiddenBanner.querySelectorAll('button, a')).find(b =>
                tool.btnMatchRx.test((b.textContent || '').trim())
            );
            if (liveBtn) {
                liveBtn.click();
                return;
            }
        }

        // 3. Jalankan ekspresi/fungsi pembuka persis milik file modul ini (TIDAK PERNAH fungsi modul lain!)
        if (target && target.type === 'expr' && target.expr) {
            try {
                (new Function(target.expr)).call(window);
                return;
            } catch (err) {
                console.warn('[Tahap 98.1 - Expr]', toolId, err);
            }
        }

        if (target && target.type === 'fn' && typeof window[target.fnName] === 'function') {
            try {
                const fn = window[target.fnName];
                const cid = getActiveClassIdHint();
                if (fn.length >= 1 && cid) fn(cid);
                else fn();
                return;
            } catch (err) {
                console.warn('[Tahap 98.1 - Fn]', target.fnName, err);
            }
        }

        if (typeof window.showToast === 'function') {
            window.showToast(`Buka menu Bank Soal atau Analisis Nilai untuk menggunakan "${tool.label}".`, 'info');
        }
    }
    window.cs98OpenTool = openStudioToolDirect;

    // =========================================================
    // 3. PEMBERSIH BANNER LAMA + PIL RINGKAS PENILAIAN AKADEMIK
    // =========================================================
    function harvestFromBanner(banner) {
        if (!banner) return;
        const btns = banner.querySelectorAll('button, a');
        btns.forEach(btn => {
            const txt = (btn.textContent || '').trim();
            const onclk = (btn.getAttribute('onclick') || '').trim();
            if (!txt || !onclk) return;

            SIDEBAR_TOOLS.forEach(tool => {
                if (state.discoveredTargets[tool.id]) return;
                if (!tool.btnMatchRx.test(txt)) return;

                const navMatch = onclk.match(/navigateTo\s*\(\s*['"`]([^'"`]+)['"`]\s*\)/i);
                if (navMatch) {
                    state.discoveredTargets[tool.id] = {
                        type: 'route',
                        route: navMatch[1].replace(/^#/, ''),
                        source: 'banner-onclick-route'
                    };
                } else {
                    const fnMatch = onclk.match(/(?:window\.)?([A-Za-z0-9_$]+)\s*\(/);
                    if (fnMatch && typeof window[fnMatch[1]] === 'function') {
                        state.discoveredTargets[tool.id] = {
                            type: 'expr',
                            expr: onclk,
                            fnName: fnMatch[1],
                            source: 'banner-onclick-expr'
                        };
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
            harvestFromBanner(banner);
            if (banner.getAttribute('data-cs98-hidden-banner') !== '1') {
                banner.setAttribute('data-cs98-hidden-banner', '1');
                state.hiddenBannerCount++;
            }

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
                    if (trigger) trigger.onclick = () => autoBtn.click();
                    return;
                }
            }
        }

        if (!isAcademicGradingRoute(p) && existingBar) {
            existingBar.remove();
        }
    }

    // =========================================================
    // 4. PASANG BLOK TERISOLASI DI BAGIAN BAWAH SIDEBAR KIRI
    // =========================================================
    function findLeftSidebarHost() {
        const candidates = Array.from(document.querySelectorAll('aside, [id*="sidebar" i], [class*="sidebar" i]'));
        for (const sb of candidates) {
            if (sb.closest('#app main, .modal-box, #sb92-portal-overlay')) continue;
            const r = sb.getBoundingClientRect();
            if (r.width < 48 || r.width > 360 || r.height < 200 || r.left > 100) continue;
            // Pastikan memang sidebar navigasi guru
            const navText = sb.textContent || '';
            if (!/dashboard|bank\s*soal|analisis\s*nilai|penilaian|data\s*kelas/i.test(navText)) continue;

            // Cari area body/nav scroll di dalam sidebar (bukan footer profil/logout)
            const navBody =
                sb.querySelector('nav, [class*="nav-list" i], [class*="menu" i], [class*="scroll" i]') ||
                sb;
            return { sidebar: sb, mountHost: navBody };
        }
        return null;
    }

    function updateStudioActiveStates() {
        const curP = getHashPath();
        document.querySelectorAll('#cs98-studio-section .cs98-studio-btn').forEach(btn => {
            const tid = btn.getAttribute('data-cs98-tool');
            const target = state.discoveredTargets[tid];
            const isActive = Boolean(target && target.type === 'route' && target.route && curP.startsWith(target.route.toLowerCase()));
            btn.classList.toggle('is-active', isActive);
        });
    }

    function mountIsolatedStudioSectionInSidebar() {
        const p = getHashPath();
        if (!isTeacherRoute(p)) {
            const oldSec = document.getElementById('cs98-studio-section');
            if (oldSec) oldSec.remove();
            return;
        }

        // Hapus sisa tombol lama Tahap 98.0 bila sempat ada di DOM
        document.querySelectorAll('[data-cs98-item]').forEach(el => el.remove());

        const found = findLeftSidebarHost();
        if (!found) return;

        const { mountHost } = found;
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

            // Tempel DI PALING AKHIR agar tidak pernah menggeser urutan menu bawaan di atasnya!
            mountHost.appendChild(sec);
        } else if (sec.parentElement !== mountHost) {
            mountHost.appendChild(sec);
        }

        updateStudioActiveStates();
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
    // 6. KOORDINATOR & DIAGNOSTIK CONSOLE (Ketik: cs98Inspect())
    // =========================================================
    function runCleanWorkspacePass() {
        ensureStyles();
        cleanupLegacyBannerAndMountAutofill();
        mountIsolatedStudioSectionInSidebar();
        fixPenilaianDplBreadcrumb();
        hideDuplicateFloatingCloudBadge();
    }

    function schedulePass(delay = 70) {
        if (state.obsTimer) clearTimeout(state.obsTimer);
        state.obsTimer = setTimeout(runCleanWorkspacePass, delay);
    }

    window.cs98Inspect = async function () {
        await discoverAllToolTargets();
        const rows = SIDEBAR_TOOLS.map(t => {
            const tgt = state.discoveredTargets[t.id];
            return {
                menu: t.label,
                fileModul: t.scriptHint,
                tipeTarget: tgt?.type || '(belum ditemukan)',
                targetAktual: tgt?.route || tgt?.fnName || tgt?.expr || '-',
                sumberDeteksi: tgt?.source || '-'
            };
        });
        console.log('=== DIAGNOSTIK TAHAP 98.1 (ISOLATED STUDIO SIDEBAR) ===');
        console.table(rows);
        return rows;
    };

    window.addEventListener('hashchange', () => schedulePass(70));

    window.addEventListener('DOMContentLoaded', () => {
        ensureStyles();
        discoverAllToolTargets();

        const obs = new MutationObserver((mutations) => {
            const p = getHashPath();
            if (!p.startsWith('/guru') && !p.startsWith('/admin') && !p.startsWith('/kepsek')) return;
            const onlyOwn = mutations.every(m =>
                m.target && m.target.closest && (m.target.closest('#cs98-autofill-bar') || m.target.closest('#cs98-studio-section'))
            );
            if (onlyOwn) return;
            schedulePass(80);
        });
        obs.observe(document.body, { childList: true, subtree: true });

        schedulePass(140);
        setTimeout(runCleanWorkspacePass, 550);
    });

    window.addEventListener('load', () => {
        discoverAllToolTargets();
        schedulePass(100);
    });
})();
