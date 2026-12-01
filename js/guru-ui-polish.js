/* =========================================================
   TAHAP 79: MODERN APP SHELL PORTAL GURU (SIDEBAR KIRI)
   - NON-DESTRUKTIF: TIDAK MENGUBAH LOGIKA js/app.js & CLOUD
   - AUTO-DISCOVERY RUTE ASLI DARI DASHBOARD GURU
   - 3 TEMA VISUAL 1-KLIK: SLATE EXECUTIVE | CLEAN LIGHT | EMERALD
   - COLLAPSIBLE DESKTOP SIDEBAR + MOBILE/TABLET SLIDE DRAWER
   - ADAPTIF MODE CETAK (@media print PUTIH BERSIH HEMAT TINTA)
   ========================================================= */

const GP79_THEME_KEY = 'gp79_guru_theme_v1';
const GP79_COLLAPSE_KEY = 'gp79_sidebar_collapsed_v1';
const GP79_ROUTE_CACHE_KEY = 'gp79_discovered_routes_v1';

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

window._gp79State = {
    theme: localStorage.getItem(GP79_THEME_KEY) || 'slate', // 'slate' | 'light' | 'emerald'
    collapsed: localStorage.getItem(GP79_COLLAPSE_KEY) === '1',
    mobileOpen: false,
    quickMenuOpen: false
};

// =========================================================
// 1. HELPER SESI, ROUTE & AUTO-DISCOVERY RUTE PORTAL LAMA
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

function gp79GetHashPath() {
    return (window.location.hash.replace(/^#/, '').split('?')[0] || '/').trim();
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

function gp79GetDiscoveredRoutes() {
    try {
        const raw = localStorage.getItem(GP79_ROUTE_CACHE_KEY);
        const obj = raw ? JSON.parse(raw) : {};
        return (obj && typeof obj === 'object') ? obj : {};
    } catch (e) {
        return {};
    }
}

function gp79SaveDiscoveredRoutes(map) {
    try {
        localStorage.setItem(GP79_ROUTE_CACHE_KEY, JSON.stringify(map));
    } catch (e) {}
}

// Otomatis memindai tombol/tautan asli di halaman Guru agar rute lama selalu 100% cocok
function gp79HarvestPortalRoutesFromDOM() {
    const appEl = document.getElementById('app');
    if (!appEl) return;

    const routes = gp79GetDiscoveredRoutes();
    let changed = false;

    const classifyAndStore = (text, path) => {
        if (!path || !path.startsWith('/guru/')) return;
        const t = String(text || '').toLowerCase();
        const p = String(path).toLowerCase();

        const setIf = (key) => {
            if (routes[key] !== path) {
                routes[key] = path;
                changed = true;
            }
        };

        if (p.includes('presensi') || p.includes('absen') || t.includes('presensi')) setIf('presensi');
        else if (p.includes('rekap') && !p.includes('presensi') && !p.includes('absen')) setIf('rekap');
        else if (p.includes('penilaian') && !p.includes('rekap')) setIf('penilaian');
        else if (p.includes('rpm') || t.includes('rpm') || t.includes('modul ajar')) setIf('rpm');
        else if (p.includes('rapor') || t.includes('rapor')) setIf('raport');
        else if (p.includes('kelas') || p.includes('siswa') || t.includes('data kelas')) setIf('datakelas');
        else if (p.includes('kokurikuler') || t.includes('kokurikuler') || t.includes('p5')) setIf('kokurikuler');
        else if (p.includes('ekstra') || t.includes('ekstra')) setIf('ekstrakurikuler');
        else if (p.includes('rapat') || p.includes('notulen') || t.includes('rapat')) setIf('rapat');
        else if (p.includes('setor') || p.includes('dokumentasi') || t.includes('dokumentasi')) setIf('dokumentasi');
        else if (p.includes('program') || t.includes('program sekolah')) setIf('program');
    };

    appEl.querySelectorAll('a[href*="#/guru/"], button[onclick*="/guru/"], [onclick*="navigateTo"], [onclick*="location.hash"]').forEach(el => {
        if (el.closest('#guru-an73-shortcut-strip, #guru-ai77-asesmen-bar')) return;
        const href = el.getAttribute('href') || '';
        const onclick = el.getAttribute('onclick') || '';
        const txt = (el.textContent || '').trim();

        const mHref = href.match(/#(\/guru\/[a-zA-Z0-9_\-\/]+)/);
        if (mHref) classifyAndStore(txt, mHref[1]);

        const mClick = onclick.match(/['"]#?(\/guru\/[a-zA-Z0-9_\-\/]+)['"]/);
        if (mClick) classifyAndStore(txt, mClick[1]);
    });

    if (changed) gp79SaveDiscoveredRoutes(routes);
}

// Hitung lencana angka langsung dari data Analisis Nilai & Gudang Bank Soal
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

// =========================================================
// 2. DEFINISI STRUKTUR MENU SIDEBAR (4 GRUP TERATUR)
// =========================================================
function gp79BuildNavGroups(sess, school, classId, isGuruMapel) {
    const disc = gp79GetDiscoveredRoutes();
    const badges = gp79GetLiveBadges(sess, school, classId);
    const isKepsek = String(sess?.role || '').toLowerCase() === 'kepsek';

    const groups = [
        {
            title: 'Utama',
            items: [
                {
                    id: 'dashboard',
                    label: isKepsek ? 'Dashboard Kepsek' : 'Dashboard Guru',
                    route: isKepsek ? '/kepsek/dashboard' : '/guru/dashboard',
                    icon: GP79_SVG.home,
                    match: (p) => p === '/guru/dashboard' || p === '/guru' || p === '/guru/'
                }
            ]
        },
        {
            title: 'Ekosistem Asesmen & AI',
            items: [
                {
                    id: 'penilaian',
                    label: 'Penilaian Akademik',
                    route: disc.penilaian || '/guru/intrakurikuler/penilaian',
                    icon: GP79_SVG.clipboard,
                    match: (p) => p.includes('/penilaian') && !p.includes('rekap')
                },
                {
                    id: 'ai_soal',
                    label: 'Buat Soal AI',
                    route: '/guru/ai-soal',
                    icon: GP79_SVG.sparkles,
                    pill: 'AI',
                    pillTone: 'ai',
                    match: (p) => p.startsWith('/guru/ai-soal')
                },
                {
                    id: 'pdf_soal',
                    label: 'Upload PDF Soal',
                    route: '/guru/upload-pdf-soal',
                    icon: GP79_SVG.filePdf,
                    match: (p) => p.startsWith('/guru/upload-pdf-soal')
                },
                {
                    id: 'bank_soal',
                    label: 'Gudang Bank Soal',
                    route: '/guru/bank-soal',
                    icon: GP79_SVG.archive,
                    pill: badges.bankCount > 0 ? String(badges.bankCount) : '',
                    match: (p) => p.startsWith('/guru/bank-soal')
                },
                {
                    id: 'analisis',
                    label: 'Analisis Nilai & Bobot',
                    route: '/guru/analisis-nilai',
                    icon: GP79_SVG.barChart,
                    pill: badges.paketCount > 0 ? String(badges.paketCount) : '',
                    match: (p) => p.startsWith('/guru/analisis-nilai')
                },
                {
                    id: 'perangkat',
                    label: 'Studio Perangkat',
                    sub: 'KKTP, Kisi-Kisi, Remedial',
                    route: '/guru/perangkat-asesmen',
                    icon: GP79_SVG.layers,
                    match: (p) => p.startsWith('/guru/perangkat-asesmen')
                },
                {
                    id: 'brankas',
                    label: 'Brankas Rekap',
                    route: '/guru/brankas-asesmen',
                    icon: GP79_SVG.folder,
                    match: (p) => p.startsWith('/guru/brankas-asesmen')
                }
            ]
        },
        {
            title: 'Pembelajaran & Kelas',
            items: [
                {
                    id: 'presensi',
                    label: 'Presensi Harian',
                    route: disc.presensi || '/guru/intrakurikuler/presensi',
                    icon: GP79_SVG.calendar,
                    match: (p) => p.includes('presensi') || p.includes('absen')
                },
                !isGuruMapel ? {
                    id: 'datakelas',
                    label: 'Data Kelas & Siswa',
                    route: disc.datakelas || '/guru/intrakurikuler/data-kelas',
                    icon: GP79_SVG.users,
                    match: (p) => p.includes('data-kelas') || p.includes('datakelas')
                } : null,
                {
                    id: 'rpm',
                    label: 'RPM Mendalam',
                    route: disc.rpm || '/guru/intrakurikuler/rpm',
                    icon: GP79_SVG.book,
                    match: (p) => p.includes('/rpm')
                },
                {
                    id: 'rekap',
                    label: 'Rekap Penilaian',
                    route: disc.rekap || '/guru/intrakurikuler/rekap-penilaian',
                    icon: GP79_SVG.folder,
                    match: (p) => p.includes('rekap') && !p.includes('presensi') && !p.includes('brankas')
                },
                !isGuruMapel ? {
                    id: 'raport',
                    label: 'Analisis Raport',
                    route: disc.raport || '/guru/intrakurikuler/raport',
                    icon: GP79_SVG.award,
                    match: (p) => p.includes('rapor')
                } : null,
                {
                    id: 'kokurikuler',
                    label: 'Kokurikuler',
                    route: disc.kokurikuler || '/guru/kokurikuler',
                    icon: GP79_SVG.compass,
                    match: (p) => p.includes('kokurikuler')
                },
                {
                    id: 'ekstrakurikuler',
                    label: 'Ekstrakurikuler',
                    route: disc.ekstrakurikuler || '/guru/ekstrakurikuler',
                    icon: GP79_SVG.flag,
                    match: (p) => p.includes('ekstra')
                }
            ].filter(Boolean)
        },
        {
            title: 'Kolaborasi Sekolah',
            items: [
                disc.rapat ? {
                    id: 'rapat',
                    label: 'Rapat & Notulen',
                    route: disc.rapat,
                    icon: GP79_SVG.message,
                    match: (p) => p.includes('rapat') || p.includes('notulen')
                } : null,
                disc.dokumentasi ? {
                    id: 'dokumentasi',
                    label: 'Setor Dokumentasi',
                    route: disc.dokumentasi,
                    icon: GP79_SVG.camera,
                    match: (p) => p.includes('setor') || p.includes('dokumentasi')
                } : null,
                disc.program ? {
                    id: 'program',
                    label: 'Program Sekolah',
                    route: disc.program,
                    icon: GP79_SVG.flag,
                    match: (p) => p.includes('program')
                } : null
            ].filter(Boolean)
        }
    ];

    // Jangan tampilkan grup Kolaborasi jika rute belum ditemukan di dashboard
    return groups.filter(g => g.items.length > 0);
}

function gp79FindActiveBreadcrumb(groups, path) {
    const p = path.toLowerCase();
    for (const g of groups) {
        for (const it of g.items) {
            if (it.match && it.match(p)) {
                return { group: g.title, label: it.label };
            }
        }
    }
    return { group: 'Portal Guru', label: 'Ruang Kerja' };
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
    const sess = gp79GetSession();
    if (!sess) return false;
    return true;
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
    const sb = document.getElementById('gp79-sidebar');
    const tb = document.getElementById('gp79-topbar');
    const bd = document.getElementById('gp79-backdrop');
    if (sb) sb.style.display = 'none';
    if (tb) tb.style.display = 'none';
    if (bd) bd.style.display = 'none';
}

// Rapikan navbar duplikat bawaan di dalam #app secara aman tanpa menyentuh kartu konten
function gp79TidyLegacyHeadersInApp(path) {
    const appEl = document.getElementById('app');
    if (!appEl) return;

    const lowerPath = path.toLowerCase();
    const isDashboard = lowerPath === '/guru/dashboard' || lowerPath === '/guru' || lowerPath === '/guru/';
    const isPenilaian = lowerPath.includes('/penilaian') && !lowerPath.includes('rekap');

    document.body.classList.toggle('gp79-route-dashboard', isDashboard);
    document.body.classList.toggle('gp79-route-penilaian', isPenilaian);

    // Sembunyikan hanya top navbar bawaan yang berisi identitas akun + tombol Keluar (sudah ada di Slim Topbar)
    appEl.querySelectorAll(':scope > header, :scope > .navbar, :scope > .topbar, :scope > div > header').forEach(hdr => {
        if (hdr.classList.contains('ks-setor-topbar')) return; // pertahankan sub-bar halaman modular (berisi pemilih kelas)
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
        gp79HarvestPortalRoutesFromDOM();

        const sess = gp79GetSession();
        const { school, allowedClasses, isGuruMapel } = gp79GetSchoolMeta(sess);
        const activeClass = allowedClasses[0] || { id: sess?.classId || '', namaKelas: sess?.className || '' };
        const st = window._gp79State;

        const { bd, sb, tb } = gp79EnsureShellDOM();
        sb.style.display = '';
        tb.style.display = '';
        bd.style.display = '';

        // Terapkan kelas body & tema aktif
        document.body.classList.add('gp79-guru-shell');
        document.body.classList.toggle('gp79-collapsed', Boolean(st.collapsed));
        document.body.classList.toggle('gp79-mobile-open', Boolean(st.mobileOpen));
        document.body.classList.remove('gp79-theme-slate', 'gp79-theme-light', 'gp79-theme-emerald');
        document.body.classList.add(`gp79-theme-${st.theme || 'slate'}`);

        const groups = gp79BuildNavGroups(sess, school, activeClass.id, isGuruMapel);
        const crumb = gp79FindActiveBreadcrumb(groups, path);
        const lowerPath = path.toLowerCase();
        const roleLabel = String(sess?.role || '').toLowerCase() === 'kepsek'
            ? 'Mode Pantau Kepsek'
            : (isGuruMapel ? 'Guru Mata Pelajaran' : (activeClass.namaKelas ? `Guru ${activeClass.namaKelas}` : 'Guru Kelas'));

        // Render Sidebar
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
                            const isActive = Boolean(it.match && it.match(lowerPath));
                            return `
                                <button type="button"
                                    class="gp79-nav-item ${isActive ? 'is-active' : ''}"
                                    title="${gp79Esc(it.label)}"
                                    onclick="gp79Go('${gp79Esc(it.route)}')">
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

        // Render Slim Topbar
        tb.innerHTML = `
            <div class="gp79-tb-left">
                <button type="button" class="gp79-hamburger" aria-label="Buka Menu" onclick="gp79ToggleMobileDrawer()">
                    ${GP79_SVG.menu}
                </button>
                <div class="gp79-breadcrumb">
                    <span class="gp79-bc-group">${gp79Esc(crumb.group)}</span>
                    <span class="gp79-bc-sep">›</span>
                    <strong class="gp79-bc-page">${gp79Esc(crumb.label)}</strong>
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

        gp79TidyLegacyHeadersInApp(path);
    } catch (err) {
        console.error('[Tahap 79 - Guru App Shell]', err);
    }
}

// =========================================================
// 4. INTERAKSI NAVIGASI, TEMA, DRAWER & LOGOUT AMAN
// =========================================================
function gp79Go(route) {
    window._gp79State.mobileOpen = false;
    window._gp79State.quickMenuOpen = false;
    document.body.classList.remove('gp79-mobile-open');
    if (typeof navigateTo === 'function') {
        navigateTo(route);
    } else {
        window.location.hash = '#' + route;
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
    // Cek tombol Keluar bawaan pada DOM agar memakai alur logout asli portal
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
// 5. HOOK OTOMATIS KE ROUTER & PERUBAHAN DOM
// =========================================================
window.addEventListener('hashchange', () => {
    window._gp79State.mobileOpen = false;
    window._gp79State.quickMenuOpen = false;
    setTimeout(gp79SyncShell, 90);
});

window.addEventListener('DOMContentLoaded', () => {
    const appEl = document.getElementById('app');
    if (appEl && typeof MutationObserver !== 'undefined') {
        let timer = 0;
        const obs = new MutationObserver(() => {
            if (timer) clearTimeout(timer);
            timer = setTimeout(gp79SyncShell, 140);
        });
        obs.observe(appEl, { childList: true, subtree: true });
    }
    setTimeout(gp79SyncShell, 260);
    setTimeout(gp79SyncShell, 750);
});