/* =========================================================
   TAHAP 79 (OPSI 3): MODERN APP SHELL PORTAL GURU
   - SINGLE SOURCE OF TRUTH: REGISTRI RUTE EKSPLISIT
   - NOL CACHE RUTE DI localStorage (AUTO-HAPUS CACHE LAMA)
   - VERIFIKASI RUTE OTOMATIS DARI SKRIP PORTAL (ANTI-TABRAKAN)
   - LONGEST-PREFIX MATCHER UNTUK MENU AKTIF & BREADCRUMB
   - 3 TEMA VISUAL 1-KLIK + COLLAPSIBLE SIDEBAR + DRAWER MOBILE
   ========================================================= */

const GP79_THEME_KEY = 'gp79_guru_theme_v1';
const GP79_COLLAPSE_KEY = 'gp79_sidebar_collapsed_v1';
const GP79_LEGACY_CACHE_KEY = 'gp79_discovered_routes_v1';

// ---------------------------------------------------------
// OVERRIDE MANUAL (OPSIONAL — KOSONGKAN JIKA SUDAH OTOMATIS)
// Jika ada menu yang memakai alamat khusus di js/app.js,
// cukup isi alamat persisnya di sini, misal:
//   presensi: '/guru/intrakurikuler/absensi',
// ---------------------------------------------------------
const GP79_MANUAL_OVERRIDES = {
    // dashboard: '',
    // penilaian: '/guru/intrakurikuler/penilaian',
    // presensi: '',
    // datakelas: '',
    // rpm: '',
    // rekap: '',
    // raport: '',
    // kokurikuler: '',
    // ekstrakurikuler: '',
    // rapat: '',
    // dokumentasi: '',
    // program: ''
};

// Hapus permanen cache rute lama yang pernah tercemar di browser
try {
    localStorage.removeItem(GP79_LEGACY_CACHE_KEY);
} catch (e) {}

const GP79_SVG = {
    home:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9.5"/><path d="M9 21v-6h6v6"/></svg>',
    clipboard: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="8" y="2" width="8" height="4" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M9 12h6"/><path d="M9 16h6"/></svg>',
    sparkles:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3z"/><path d="M19 3v4"/><path d="M21 5h-4"/></svg>',
    filePdf:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><path d="M9 15h6"/><path d="M9 11h3"/></svg>',
    archive:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="5" rx="1"/><path d="M4 9v9a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9"/><path d="M10 13h4"/></svg>',
    barChart:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/><line x1="2" y1="20" x2="22" y2="20"/></svg>',
    layers:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>',
    folder:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>',
    calendar:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/><path d="M9 16l2 2 4-4"/></svg>',
    users:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
    book:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>',
    award:     '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="6"/><path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11"/></svg>',
    compass:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/></svg>',
    flag:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>',
    message:   '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    camera:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
    menu:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>',
    chevronL:  '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>',
    logout:    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
    bolt:      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>'
};

// ---------------------------------------------------------
// REGISTRI RUTE EKSPLISIT (SINGLE SOURCE OF TRUTH)
// - fixed: true  -> rute dikunci permanen, tidak boleh diubah
// - candidates   -> kandidat rute resmi di js/app.js (diverifikasi di memori)
// - optional     -> hanya tampil jika rute benar-benar ada di skrip portal
// ---------------------------------------------------------
const GP79_ROUTE_REGISTRY = [
    // Grup 1: Utama
    {
        id: 'dashboard',
        group: 'Utama',
        label: 'Dashboard Guru',
        icon: GP79_SVG.home,
        fixed: true,
        route: '/guru/dashboard',
        aliases: ['/guru']
    },

    // Grup 2: Ekosistem Asesmen & AI
    {
        id: 'penilaian',
        group: 'Ekosistem Asesmen & AI',
        label: 'Penilaian Akademik',
        icon: GP79_SVG.clipboard,
        fixed: true,
        route: '/guru/intrakurikuler/penilaian'
    },
    {
        id: 'ai_soal',
        group: 'Ekosistem Asesmen & AI',
        label: 'Buat Soal AI',
        icon: GP79_SVG.sparkles,
        fixed: true,
        route: '/guru/ai-soal',
        pillType: 'ai'
    },
    {
        id: 'pdf_soal',
        group: 'Ekosistem Asesmen & AI',
        label: 'Upload PDF Soal',
        icon: GP79_SVG.filePdf,
        fixed: true,
        route: '/guru/upload-pdf-soal'
    },
    {
        id: 'bank_soal',
        group: 'Ekosistem Asesmen & AI',
        label: 'Gudang Bank Soal',
        icon: GP79_SVG.archive,
        fixed: true,
        route: '/guru/bank-soal',
        pillType: 'bank'
    },
    {
        id: 'analisis',
        group: 'Ekosistem Asesmen & AI',
        label: 'Analisis Nilai & Bobot',
        icon: GP79_SVG.barChart,
        fixed: true,
        route: '/guru/analisis-nilai',
        pillType: 'paket'
    },
    {
        id: 'perangkat',
        group: 'Ekosistem Asesmen & AI',
        label: 'Studio Perangkat',
        icon: GP79_SVG.layers,
        fixed: true,
        route: '/guru/perangkat-asesmen'
    },
    {
        id: 'brankas',
        group: 'Ekosistem Asesmen & AI',
        label: 'Brankas Rekap',
        icon: GP79_SVG.folder,
        fixed: true,
        route: '/guru/brankas-asesmen'
    },

    // Grup 3: Pembelajaran & Kelas (diverifikasi langsung terhadap skrip portal)
    {
        id: 'presensi',
        group: 'Pembelajaran & Kelas',
        label: 'Presensi Harian',
        icon: GP79_SVG.calendar,
        route: '/guru/intrakurikuler/presensi',
        candidates: [
            '/guru/intrakurikuler/presensi',
            '/guru/intrakurikuler/absensi',
            '/guru/presensi',
            '/guru/absensi',
            '/guru/kehadiran'
        ],
        lastSegmentPatterns: [/^(presensi|absensi|kehadiran)/i]
    },
    {
        id: 'datakelas',
        group: 'Pembelajaran & Kelas',
        label: 'Data Kelas & Siswa',
        icon: GP79_SVG.users,
        hideForMapel: true,
        route: '/guru/intrakurikuler/data-kelas',
        candidates: [
            '/guru/intrakurikuler/data-kelas',
            '/guru/intrakurikuler/kelas',
            '/guru/intrakurikuler/siswa',
            '/guru/data-kelas',
            '/guru/kelas'
        ],
        lastSegmentPatterns: [/^(data-?kelas|kelas-?siswa|daftar-?siswa|siswa)$/i]
    },
    {
        id: 'rpm',
        group: 'Pembelajaran & Kelas',
        label: 'RPM Mendalam',
        icon: GP79_SVG.book,
        route: '/guru/intrakurikuler/rpm',
        candidates: [
            '/guru/intrakurikuler/rpm',
            '/guru/intrakurikuler/modul-ajar',
            '/guru/intrakurikuler/perangkat-ajar',
            '/guru/rpm'
        ],
        lastSegmentPatterns: [/^(rpm|modul-?ajar|perangkat-?ajar)/i]
    },
    {
        id: 'rekap',
        group: 'Pembelajaran & Kelas',
        label: 'Rekap Penilaian',
        icon: GP79_SVG.folder,
        route: '/guru/intrakurikuler/rekap-penilaian',
        candidates: [
            '/guru/intrakurikuler/rekap-penilaian',
            '/guru/intrakurikuler/rekap-nilai',
            '/guru/intrakurikuler/rekap',
            '/guru/rekap-penilaian',
            '/guru/rekap-nilai'
        ],
        lastSegmentPatterns: [/^rekap-(penilaian|nilai)$/i, /^rekap$/i]
    },
    {
        id: 'raport',
        group: 'Pembelajaran & Kelas',
        label: 'Analisis Raport',
        icon: GP79_SVG.award,
        hideForMapel: true,
        route: '/guru/intrakurikuler/raport',
        candidates: [
            '/guru/intrakurikuler/raport',
            '/guru/intrakurikuler/rapor',
            '/guru/intrakurikuler/analisis-raport',
            '/guru/intrakurikuler/analisis-rapor',
            '/guru/raport',
            '/guru/rapor'
        ],
        lastSegmentPatterns: [/^(analisis-?)?raport?$/i]
    },
    {
        id: 'kokurikuler',
        group: 'Pembelajaran & Kelas',
        label: 'Kokurikuler',
        icon: GP79_SVG.compass,
        route: '/guru/kokurikuler',
        candidates: [
            '/guru/kokurikuler',
            '/guru/kokurikuler/p5',
            '/guru/p5'
        ],
        lastSegmentPatterns: [/^(kokurikuler|p5)$/i]
    },
    {
        id: 'ekstrakurikuler',
        group: 'Pembelajaran & Kelas',
        label: 'Ekstrakurikuler',
        icon: GP79_SVG.flag,
        route: '/guru/ekstrakurikuler',
        candidates: [
            '/guru/ekstrakurikuler',
            '/guru/ekskul'
        ],
        lastSegmentPatterns: [/^(ekstrakurikuler|ekskul)$/i]
    },

    // Grup 4: Kolaborasi Sekolah (hanya tampil bila rutenya benar-benar ada di skrip portal)
    {
        id: 'rapat',
        group: 'Kolaborasi Sekolah',
        label: 'Rapat & Notulen',
        icon: GP79_SVG.message,
        optional: true,
        route: '/guru/rapat',
        candidates: [
            '/guru/rapat',
            '/guru/rapat-notulen',
            '/guru/notulen',
            '/guru/hbg'
        ],
        lastSegmentPatterns: [/^(rapat|notulen|hbg)/i]
    },
    {
        id: 'dokumentasi',
        group: 'Kolaborasi Sekolah',
        label: 'Setor Dokumentasi',
        icon: GP79_SVG.camera,
        optional: true,
        route: '/guru/setor-dokumentasi',
        candidates: [
            '/guru/setor-dokumentasi',
            '/guru/dokumentasi',
            '/guru/laporan-dokumentasi',
            '/guru/setor'
        ],
        lastSegmentPatterns: [/^(setor|dokumentasi|laporan-?dokumentasi)/i]
    },
    {
        id: 'program',
        group: 'Kolaborasi Sekolah',
        label: 'Program Sekolah',
        icon: GP79_SVG.flag,
        optional: true,
        route: '/guru/program-sekolah',
        candidates: [
            '/guru/program-sekolah',
            '/guru/program'
        ],
        lastSegmentPatterns: [/^program(-?sekolah)?$/i]
    }
];

window._gp79State = {
    theme: localStorage.getItem(GP79_THEME_KEY) || 'slate',
    collapsed: localStorage.getItem(GP79_COLLAPSE_KEY) === '1',
    mobileOpen: false,
    quickMenuOpen: false,
    // Hasil verifikasi rute di memori saja (TIDAK PERNAH masuk localStorage)
    scriptsVerified: false,
    detectedCodeRoutes: [],
    resolvedRouteMap: {},
    activeRegistry: []
};

// =========================================================
// 1. HELPER NORMALISASI & VERIFIKASI RUTE DARI SKRIP PORTAL
// =========================================================
function gp79Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function gp79NormPath(p) {
    let s = String(p || '/').trim().replace(/^#/, '').split('?')[0] || '/';
    if (!s.startsWith('/')) s = '/' + s;
    if (s.length > 1) s = s.replace(/\/+$/, '');
    return s;
}

function gp79GetHashPath() {
    return gp79NormPath(window.location.hash || '/');
}

function gp79GetSession() {
    try {
        if (window.GuruAsesmenCore && typeof window.GuruAsesmenCore.getSession === 'function') {
            return window.GuruAsesmenCore.getSession();
        }
        const raw = localStorage.getItem('edusmart_session') || localStorage.getItem('session');
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

function gp79GetSchoolMeta(sess) {
    try {
        if (window.GuruAsesmenCore && typeof window.GuruAsesmenCore.getSchoolAndClasses === 'function') {
            return window.GuruAsesmenCore.getSchoolAndClasses(sess);
        }
    } catch (e) {}
    return {
        school: { id: sess?.schoolId || '', nama: sess?.schoolName || 'Portal Akademik' },
        allowedClasses: sess?.classId ? [{ id: sess.classId, namaKelas: sess.className || 'Kelas' }] : [],
        isGuruMapel: String(sess?.jenisGuru || sess?.subRole || '').toLowerCase().includes('mapel')
    };
}

// Baca literal rute '/guru/...' langsung dari file js/*.js portal (read-only, same-origin)
// sehingga tidak tercemar teks tombol DOM dan selalu 100% sesuai router asli
async function gp79VerifyRoutesFromPortalScripts() {
    if (window._gp79State.scriptsVerified) return;
    window._gp79State.scriptsVerified = true;

    const foundSet = new Set();
    try {
        const origin = window.location.origin;
        const scriptEls = Array.from(document.querySelectorAll('script[src]'));
        const localJsUrls = scriptEls
            .map(el => {
                try {
                    const u = new URL(el.getAttribute('src'), window.location.href);
                    if (u.origin !== origin) return '';
                    if (!/\/js\/[^/]+\.js$/i.test(u.pathname)) return '';
                    if (/\/js\/(guru-ui-polish|cloud-config)\.js$/i.test(u.pathname)) return '';
                    return u.href;
                } catch {
                    return '';
                }
            })
            .filter(Boolean);

        const texts = await Promise.all(
            localJsUrls.map(url =>
                fetch(url, { cache: 'force-cache' })
                    .then(r => (r.ok ? r.text() : ''))
                    .catch(() => '')
            )
        );

        const routeRegex = /['"`]#?(\/guru(?:\/[a-zA-Z0-9_-]+)+)\/?['"`]/g;
        texts.forEach(txt => {
            if (!txt) return;
            let m;
            while ((m = routeRegex.exec(txt)) !== null) {
                const clean = gp79NormPath(m[1]);
                if (clean && !clean.includes('${')) {
                    foundSet.add(clean);
                }
            }
        });
    } catch (e) {
        console.warn('[Tahap 79 - Verifikasi Rute Skrip]', e);
    }

    window._gp79State.detectedCodeRoutes = Array.from(foundSet).sort();
    gp79ResolveAllRoutes();
    gp79SyncShell();
}

// Resolusi rute anti-tabrakan: 1 rute hanya boleh dimiliki 1 menu
function gp79ResolveAllRoutes() {
    const codeRoutes = window._gp79State.detectedCodeRoutes || [];
    const codeLowerMap = new Map(codeRoutes.map(r => [r.toLowerCase(), r]));
    const claimed = new Set();
    const resolved = {};

    // Fase 1: Kunci semua manual override & rute tetap (Tahap 73-78 + Dashboard + Penilaian)
    GP79_ROUTE_REGISTRY.forEach(item => {
        const manual = GP79_MANUAL_OVERRIDES[item.id];
        if (manual && String(manual).trim()) {
            const norm = gp79NormPath(manual);
            resolved[item.id] = { route: norm, verified: true, source: 'override' };
            claimed.add(norm.toLowerCase());
            return;
        }
        if (item.fixed) {
            const norm = gp79NormPath(item.route);
            resolved[item.id] = { route: norm, verified: true, source: 'fixed' };
            claimed.add(norm.toLowerCase());
        }
    });

    // Fase 2: Cocokkan kandidat eksplisit terhadap rute asli yang ditemukan di skrip portal
    GP79_ROUTE_REGISTRY.forEach(item => {
        if (resolved[item.id]) return;

        const candidates = Array.isArray(item.candidates) ? item.candidates : [item.route];
        for (const cand of candidates) {
            const low = gp79NormPath(cand).toLowerCase();
            if (codeLowerMap.has(low) && !claimed.has(low)) {
                const real = codeLowerMap.get(low);
                resolved[item.id] = { route: real, verified: true, source: 'script-exact' };
                claimed.add(low);
                return;
            }
        }
    });

    // Fase 3: Jika belum ketemu di kandidat, cek kecocokan ketat pada segmen terakhir saja
    GP79_ROUTE_REGISTRY.forEach(item => {
        if (resolved[item.id]) return;
        const patterns = Array.isArray(item.lastSegmentPatterns) ? item.lastSegmentPatterns : [];

        if (patterns.length > 0 && codeRoutes.length > 0) {
            const hit = codeRoutes.find(r => {
                const low = r.toLowerCase();
                if (claimed.has(low)) return false;
                const segs = low.split('/').filter(Boolean);
                const lastSeg = segs[segs.length - 1] || '';
                return patterns.some(rx => rx.test(lastSeg));
            });
            if (hit) {
                resolved[item.id] = { route: hit, verified: true, source: 'script-segment' };
                claimed.add(hit.toLowerCase());
                return;
            }
        }

        // Fallback aman: menu opsional disembunyikan jika tidak eksis di skrip; menu inti pakai default
        resolved[item.id] = {
            route: gp79NormPath(item.route),
            verified: false,
            hidden: Boolean(item.optional && codeRoutes.length > 0),
            source: 'fallback'
        };
    });

    window._gp79State.resolvedRouteMap = resolved;
}

// Alat diagnostik 1-baris untuk Console (F12): ketik gp79InspectRoutes()
window.gp79InspectRoutes = function () {
    const rows = GP79_ROUTE_REGISTRY.map(item => {
        const res = window._gp79State.resolvedRouteMap[item.id] || {};
        return {
            id: item.id,
            menu: item.label,
            routeDipakai: res.route || item.route,
            status: res.hidden ? 'disembunyikan' : (res.source || 'default')
        };
    });
    console.table(rows);
    console.log('Semua rute /guru/... yang ditemukan di skrip portal:', window._gp79State.detectedCodeRoutes);
    return rows;
};

// =========================================================
// 2. LONGEST-PREFIX MATCHER (MENU AKTIF & BREADCRUMB PRESISI)
// =========================================================
function gp79FindBestActiveItem(items, currentPath) {
    const cur = gp79NormPath(currentPath).toLowerCase();
    let bestItem = null;
    let bestScore = -1;

    items.forEach(it => {
        const checkList = [it.resolvedRoute, ...(it.aliases || [])]
            .filter(Boolean)
            .map(r => gp79NormPath(r).toLowerCase());

        checkList.forEach(r => {
            if (cur === r) {
                const score = 10000 + r.length;
                if (score > bestScore) {
                    bestScore = score;
                    bestItem = it;
                }
            } else if (cur.startsWith(r + '/')) {
                const score = r.length;
                if (score > bestScore) {
                    bestScore = score;
                    bestItem = it;
                }
            }
        });
    });

    return bestItem;
}

function gp79GetLiveBadges(sess, school, classId) {
    let paketCount = 0;
    let bankCount = 0;
    try {
        if (window.GuruAsesmenCore && classId) {
            paketCount = window.GuruAsesmenCore.getClassPackages(classId).length;
        }
        let rawBank = [];
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            rawBank = EduDB.getRaw('guru_item_bank_v1', []);
        } else {
            const s = localStorage.getItem('edusmart_guru_item_bank_v1');
            rawBank = s ? JSON.parse(s) : [];
        }
        if (Array.isArray(rawBank)) {
            bankCount = rawBank.filter(it => it && (it.classId === classId || (it.schoolId === school.id && it.guruId === sess?.userId))).length;
        }
    } catch (e) {}
    return { paketCount, bankCount };
}

function gp79BuildResolvedGroups(sess, school, classId, isGuruMapel) {
    if (!Object.keys(window._gp79State.resolvedRouteMap || {}).length) {
        gp79ResolveAllRoutes();
    }

    const badges = gp79GetLiveBadges(sess, school, classId);
    const isKepsek = String(sess?.role || '').toLowerCase() === 'kepsek';
    const resolvedMap = window._gp79State.resolvedRouteMap;

    const flatItems = [];
    const groupOrder = ['Utama', 'Ekosistem Asesmen & AI', 'Pembelajaran & Kelas', 'Kolaborasi Sekolah'];
    const groupBucket = new Map(groupOrder.map(g => [g, []]));

    GP79_ROUTE_REGISTRY.forEach(def => {
        if (def.hideForMapel && isGuruMapel) return;
        const rInfo = resolvedMap[def.id] || { route: def.route, hidden: Boolean(def.optional) };
        if (rInfo.hidden) return;

        let resolvedRoute = rInfo.route;
        let label = def.label;
        if (def.id === 'dashboard' && isKepsek) {
            resolvedRoute = '/kepsek/dashboard';
            label = 'Dashboard Kepsek';
        }

        let pill = '';
        let pillTone = '';
        if (def.pillType === 'ai') { pill = 'AI'; pillTone = 'ai'; }
        else if (def.pillType === 'bank' && badges.bankCount > 0) { pill = String(badges.bankCount); }
        else if (def.pillType === 'paket' && badges.paketCount > 0) { pill = String(badges.paketCount); }

        const item = {
            ...def,
            label,
            resolvedRoute,
            pill,
            pillTone
        };
        flatItems.push(item);
        if (groupBucket.has(def.group)) groupBucket.get(def.group).push(item);
    });

    window._gp79State.activeRegistry = flatItems;

    const groups = [];
    groupOrder.forEach(title => {
        const items = groupBucket.get(title) || [];
        if (items.length > 0) groups.push({ title, items });
    });

    return { groups, flatItems };
}

// =========================================================
// 3. MOUNT & UPDATE APP SHELL (SIDEBAR + SLIM TOPBAR)
// =========================================================
function gp79GetInitials(name = 'G') {
    const parts = String(name || 'G').trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return (parts[0] || 'G').slice(0, 2).toUpperCase();
}

function gp79ShouldActivateShell() {
    const path = gp79GetHashPath().toLowerCase();
    if (!path.startsWith('/guru')) return false;
    return Boolean(gp79GetSession());
}

function gp79DeactivateShell() {
    document.body.classList.remove(
        'gp79-guru-shell',
        'gp79-collapsed',
        'gp79-mobile-open',
        'gp79-theme-slate',
        'gp79-theme-light',
        'gp79-theme-emerald',
        'gp79-route-dashboard',
        'gp79-route-penilaian'
    );
    ['gp79-sidebar', 'gp79-topbar', 'gp79-backdrop'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.style.display = 'none';
    });
}

function gp79TidyLegacyHeadersInApp(activeItem) {
    const appEl = document.getElementById('app');
    if (!appEl) return;

    const activeId = activeItem?.id || '';
    document.body.classList.toggle('gp79-route-dashboard', activeId === 'dashboard');
    document.body.classList.toggle('gp79-route-penilaian', activeId === 'penilaian');

    appEl.querySelectorAll(':scope > header, :scope > .navbar, :scope > .topbar, :scope > div > header').forEach(hdr => {
        if (hdr.classList.contains('ks-setor-topbar')) return;
        const txt = (hdr.textContent || '').toLowerCase();
        if (txt.includes('keluar') && (txt.includes('eduadmin') || txt.includes('portal guru'))) {
            hdr.classList.add('gp79-hidden-legacy-nav');
        }
    });
}

function gp79EnsureShellDOM() {
    let bd = document.getElementById('gp79-backdrop');
    if (!bd) {
        bd = document.createElement('div');
        bd.id = 'gp79-backdrop';
        bd.className = 'gp79-backdrop no-print';
        bd.onclick = () => gp79ToggleMobileDrawer(false);
        document.body.appendChild(bd);
    }

    let sb = document.getElementById('gp79-sidebar');
    if (!sb) {
        sb = document.createElement('aside');
        sb.id = 'gp79-sidebar';
        sb.className = 'gp79-sidebar no-print';
        sb.setAttribute('aria-label', 'Navigasi Portal Guru');
        document.body.appendChild(sb);
    }

    let tb = document.getElementById('gp79-topbar');
    if (!tb) {
        tb = document.createElement('header');
        tb.id = 'gp79-topbar';
        tb.className = 'gp79-topbar no-print';
        document.body.appendChild(tb);
    }

    return { bd, sb, tb };
}

function gp79SyncShell() {
    try {
        if (!gp79ShouldActivateShell()) {
            gp79DeactivateShell();
            return;
        }

        const path = gp79GetHashPath();
        const sess = gp79GetSession();
        const { school, allowedClasses, isGuruMapel } = gp79GetSchoolMeta(sess);
        const activeClass = allowedClasses[0] || { id: sess?.classId || '', namaKelas: sess?.className || '' };
        const st = window._gp79State;

        const { bd, sb, tb } = gp79EnsureShellDOM();
        sb.style.display = '';
        tb.style.display = '';
        bd.style.display = '';

        document.body.classList.add('gp79-guru-shell');
        document.body.classList.toggle('gp79-collapsed', Boolean(st.collapsed));
        document.body.classList.toggle('gp79-mobile-open', Boolean(st.mobileOpen));
        document.body.classList.remove('gp79-theme-slate', 'gp79-theme-light', 'gp79-theme-emerald');
        document.body.classList.add(`gp79-theme-${st.theme || 'slate'}`);

        const { groups, flatItems } = gp79BuildResolvedGroups(sess, school, activeClass.id, isGuruMapel);
        const activeItem = gp79FindBestActiveItem(flatItems, path);
        const crumbGroup = activeItem ? activeItem.group : 'Portal Guru';
        const crumbLabel = activeItem ? activeItem.label : 'Ruang Kerja';

        const roleLabel = String(sess?.role || '').toLowerCase() === 'kepsek'
            ? 'Mode Pantau Kepsek'
            : (isGuruMapel ? 'Guru Mata Pelajaran' : (activeClass.namaKelas ? `Guru ${activeClass.namaKelas}` : 'Guru Kelas'));

        sb.innerHTML = `
            <div class="gp79-sb-head">
                <div class="gp79-brand-logo">${gp79Esc(gp79GetInitials(school.nama || 'EA'))}</div>
                <div class="gp79-brand-txt">
                    <strong title="${gp79Esc(school.nama)}">${gp79Esc(school.nama || 'EduAdmin & Asesmen')}</strong>
                    <span>${gp79Esc(roleLabel)}</span>
                </div>
            </div>

            <nav class="gp79-sb-nav">
                ${groups.map(g => `
                    <div class="gp79-nav-group">
                        <div class="gp79-group-title">${gp79Esc(g.title)}</div>
                        ${g.items.map(it => {
                            const isActive = Boolean(activeItem && activeItem.id === it.id);
                            return `
                                <button type="button"
                                    class="gp79-nav-item ${isActive ? 'is-active' : ''}"
                                    title="${gp79Esc(it.label)} (${gp79Esc(it.resolvedRoute)})"
                                    onclick="gp79GoById('${gp79Esc(it.id)}')">
                                    <span class="gp79-nav-ico">${it.icon}</span>
                                    <span class="gp79-nav-label">${gp79Esc(it.label)}</span>
                                    ${it.pill ? `<span class="gp79-nav-pill ${it.pillTone === 'ai' ? 'is-ai' : ''}">${gp79Esc(it.pill)}</span>` : ''}
                                </button>
                            `;
                        }).join('')}
                    </div>
                `).join('')}
            </nav>

            <div class="gp79-sb-foot">
                <div class="gp79-theme-picker" title="Ganti nuansa warna portal">
                    <span class="gp79-theme-lbl">Tema</span>
                    <div class="gp79-theme-dots">
                        <button type="button" class="gp79-dot dot-slate ${st.theme === 'slate' ? 'active' : ''}"
                            title="Slate Executive (Sidebar Gelap)" onclick="gp79SetTheme('slate')"></button>
                        <button type="button" class="gp79-dot dot-light ${st.theme === 'light' ? 'active' : ''}"
                            title="Clean Light SaaS (Serba Terang)" onclick="gp79SetTheme('light')"></button>
                        <button type="button" class="gp79-dot dot-emerald ${st.theme === 'emerald' ? 'active' : ''}"
                            title="Emerald Academic (Hijau Zamrud)" onclick="gp79SetTheme('emerald')"></button>
                    </div>
                </div>
                <button type="button" class="gp79-collapse-btn" title="${st.collapsed ? 'Lebarkan Sidebar' : 'Ciutkan Sidebar'}"
                    onclick="gp79ToggleCollapse()">
                    <span class="gp79-nav-ico ${st.collapsed ? 'is-rot' : ''}">${GP79_SVG.chevronL}</span>
                    <span class="gp79-nav-label">Ciutkan Menu</span>
                </button>
            </div>
        `;

        tb.innerHTML = `
            <div class="gp79-tb-left">
                <button type="button" class="gp79-hamburger" aria-label="Buka Menu" onclick="gp79ToggleMobileDrawer()">
                    ${GP79_SVG.menu}
                </button>
                <div class="gp79-breadcrumb">
                    <span class="gp79-bc-group">${gp79Esc(crumbGroup)}</span>
                    <span class="gp79-bc-sep">›</span>
                    <strong class="gp79-bc-page">${gp79Esc(crumbLabel)}</strong>
                </div>
            </div>

            <div class="gp79-tb-right">
                <div class="gp79-quick-wrap">
                    <button type="button" class="gp79-quick-btn" onclick="gp79ToggleQuickMenu(event)">
                        <span class="gp79-tb-ico">${GP79_SVG.bolt}</span>
                        <span>Aksi Cepat</span>
                    </button>
                    ${st.quickMenuOpen ? `
                        <div class="gp79-quick-drop" onclick="event.stopPropagation()">
                            <button type="button" onclick="gp79Go('/guru/ai-soal')">✨ Buat Soal dengan AI</button>
                            <button type="button" onclick="gp79Go('/guru/upload-pdf-soal')">📄 Upload PDF Soal (AI)</button>
                            <button type="button" onclick="gp79Go('/guru/bank-soal')">📦 Rakit dari Bank Soal</button>
                            <button type="button" onclick="gp79Go('/guru/analisis-nilai')">📊 Analisis Nilai & Bobot</button>
                            <button type="button" onclick="gp79Go('/guru/perangkat-asesmen')">📑 Studio Perangkat Asesmen</button>
                            <button type="button" onclick="gp79Go('/guru/brankas-asesmen')">🗂️ Brankas Rekap & Bundel</button>
                        </div>
                    ` : ''}
                </div>

                <span class="gp79-cloud-pill" title="Sinkronisasi Supabase Cloud aktif">
                    <i></i><span>Cloud</span>
                </span>

                <div class="gp79-user-chip">
                    <span class="gp79-avatar">${gp79Esc(gp79GetInitials(sess?.nama || 'Guru'))}</span>
                    <div class="gp79-user-meta">
                        <strong>${gp79Esc(sess?.nama || 'Guru')}</strong>
                        <small>${gp79Esc(roleLabel)}</small>
                    </div>
                </div>

                <button type="button" class="gp79-logout-btn" title="Keluar dari akun" onclick="gp79DoLogout()">
                    <span class="gp79-tb-ico">${GP79_SVG.logout}</span>
                    <span class="gp79-logout-txt">Keluar</span>
                </button>
            </div>
        `;

        gp79TidyLegacyHeadersInApp(activeItem);
    } catch (err) {
        console.error('[Tahap 79 - Guru App Shell]', err);
    }
}

// =========================================================
// 4. INTERAKSI NAVIGASI GANDA (ROUTE / ACTION), TEMA & LOGOUT
// =========================================================
function gp79GoById(itemId) {
    const item = (window._gp79State.activeRegistry || []).find(x => x.id === itemId);
    if (!item) return;

    window._gp79State.mobileOpen = false;
    window._gp79State.quickMenuOpen = false;
    document.body.classList.remove('gp79-mobile-open');

    if (typeof item.action === 'function') {
        item.action();
        setTimeout(gp79SyncShell, 80);
        return;
    }
    gp79Go(item.resolvedRoute || item.route);
}

function gp79Go(route) {
    if (!route) return;
    window._gp79State.mobileOpen = false;
    window._gp79State.quickMenuOpen = false;
    document.body.classList.remove('gp79-mobile-open');
    const clean = gp79NormPath(route);
    if (typeof navigateTo === 'function') {
        navigateTo(clean);
    } else {
        window.location.hash = '#' + clean;
    }
    setTimeout(gp79SyncShell, 80);
}

function gp79SetTheme(themeName) {
    if (!['slate', 'light', 'emerald'].includes(themeName)) return;
    window._gp79State.theme = themeName;
    try { localStorage.setItem(GP79_THEME_KEY, themeName); } catch (e) {}
    gp79SyncShell();
}

function gp79ToggleCollapse() {
    window._gp79State.collapsed = !window._gp79State.collapsed;
    try { localStorage.setItem(GP79_COLLAPSE_KEY, window._gp79State.collapsed ? '1' : '0'); } catch (e) {}
    gp79SyncShell();
}

function gp79ToggleMobileDrawer(forceState) {
    window._gp79State.mobileOpen = forceState !== undefined ? Boolean(forceState) : !window._gp79State.mobileOpen;
    document.body.classList.toggle('gp79-mobile-open', window._gp79State.mobileOpen);
}

function gp79ToggleQuickMenu(ev) {
    if (ev) ev.stopPropagation();
    window._gp79State.quickMenuOpen = !window._gp79State.quickMenuOpen;
    gp79SyncShell();
}

function gp79DoLogout() {
    if (typeof window.handleLogout === 'function') {
        window.handleLogout();
        return;
    }
    if (typeof window.logout === 'function') {
        window.logout();
        return;
    }
    const legacyBtn = Array.from(document.querySelectorAll('#app button')).find(b =>
        (b.textContent || '').trim().toLowerCase() === 'keluar'
    );
    if (legacyBtn) {
        legacyBtn.click();
        return;
    }
    if (confirm('Keluar dari Portal Guru sekarang?')) {
        localStorage.removeItem('edusmart_session');
        localStorage.removeItem('session');
        gp79DeactivateShell();
        window.location.hash = '#/';
        window.location.reload();
    }
}

document.addEventListener('click', () => {
    if (window._gp79State.quickMenuOpen) {
        window._gp79State.quickMenuOpen = false;
        gp79SyncShell();
    }
});

// =========================================================
// 5. HOOK OTOMATIS KE ROUTER & INISIALISASI
// =========================================================
window.addEventListener('hashchange', () => {
    window._gp79State.mobileOpen = false;
    window._gp79State.quickMenuOpen = false;
    setTimeout(gp79SyncShell, 80);
});

window.addEventListener('DOMContentLoaded', () => {
    gp79ResolveAllRoutes();
    gp79VerifyRoutesFromPortalScripts();

    const appEl = document.getElementById('app');
    if (appEl && typeof MutationObserver !== 'undefined') {
        let timer = 0;
        const obs = new MutationObserver(() => {
            if (timer) clearTimeout(timer);
            timer = setTimeout(gp79SyncShell, 150);
        });
        obs.observe(appEl, { childList: true, subtree: true });
    }
    setTimeout(gp79SyncShell, 220);
    setTimeout(gp79SyncShell, 650);
});
