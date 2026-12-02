/* =========================================================
   TAHAP 36: PORTAL KEPALA SEKOLAH EKSEKUTIF
   (DASHBOARD UTAMA + 13 HALAMAN TERPISAH BERSTATUS BELUM BERFUNGSI)
   ========================================================= */

const KEPSEK_MENU_GROUPS = [
    {
        id: 'profil-sdm',
        label: '1. Profil & SDM',
        accent: '#0284c7',
        items: [
            {
                id: 'profil-sekolah',
                route: '/kepsek/profil-sekolah',
                title: 'Profil Sekolah',
                icon: '🏫',
                ringkas: 'Identitas satuan pendidikan, NPSN, visi, misi, dan struktur organisasi.',
                rencana: [
                    'Identitas resmi sekolah (NPSN, alamat, akreditasi, dan data kepala sekolah)',
                    'Pengelolaan Visi, Misi, dan Tujuan Satuan Pendidikan',
                    'Struktur organisasi sekolah & peta pembagian tugas tahunan'
                ]
            },
            {
                id: 'manajemen-gtk',
                route: '/kepsek/manajemen-gtk',
                title: 'Manajemen Guru dan Tenaga Kependidikan',
                icon: '👨‍🏫',
                ringkas: 'Direktori GTK, pembagian rombel/mapel, dan pantauan keaktifan mengajar.',
                rencana: [
                    'Direktori lengkap Guru Kelas, Guru Mapel, dan Tenaga Kependidikan',
                    'Pemetaan beban ajar, wali kelas, dan status guru pengganti',
                    'Pemantauan kelengkapan administrasi dan keaktifan akun guru (mode baca)'
                ]
            },
            {
                id: 'manajemen-peserta-didik',
                route: '/kepsek/manajemen-peserta-didik',
                title: 'Manajemen Peserta Didik',
                icon: '🎓',
                ringkas: 'Rekapitulasi siswa lintas rombel, mutasi, dan statistik kehadiran sekolah.',
                rencana: [
                    'Rekap jumlah peserta didik per rombel & jenis kelamin secara real-time',
                    'Pencarian data siswa lintas kelas (I–VI) secara terpusat',
                    'Ringkasan kehadiran siswa tingkat sekolah dan catatan mutasi'
                ]
            }
        ]
    },
    {
        id: 'akademik-mutu',
        label: '2. Akademik & Mutu',
        accent: '#059669',
        items: [
            {
                id: 'kurikulum-pembelajaran',
                route: '/kepsek/kurikulum-pembelajaran',
                title: 'Kurikulum dan Pembelajaran',
                icon: '📚',
                ringkas: 'KOSP, jadwal pelajaran sekolah, modul RPM, dan capaian asesmen.',
                rencana: [
                    'Pemantauan keterlaksanaan jadwal pelajaran dan modul pembelajaran (RPM)',
                    'Rekap rata-rata capaian nilai intrakurikuler & hasil SAS lintas rombel',
                    'Pemantauan program kokurikuler (DPL) dan ekstrakurikuler sekolah'
                ]
            },
            {
                id: 'supervisi-akademik',
                route: '/kepsek/supervisi-akademik',
                title: 'Supervisi Akademik',
                icon: '🔍',
                ringkas: 'Jadwal observasi kelas, instrumen supervisi guru, dan rencana tindak lanjut.',
                rencana: [
                    'Penjadwalan supervisi perangkat ajar dan observasi kelas per semester',
                    'Instrumen penilaian supervisi akademik berbasis Kurikulum Merdeka',
                    'Catatan umpan balik, refleksi pembinaan, dan tindak lanjut guru'
                ]
            },
            {
                id: 'program-kerja',
                route: '/kepsek/program-kerja',
                title: 'Program Kerja Kepala Sekolah',
                icon: '🎯',
                ringkas: 'Rencana kerja jangka pendek/menengah, penanggung jawab, dan target mutu.',
                rencana: [
                    'Penyusunan RKJM & RKT berbasis 8 Standar Nasional Pendidikan',
                    'Penetapan guru penanggung jawab, jadwal pelaksanaan, dan indikator capaian',
                    'Pelacakan progres realisasi setiap program kerja sekolah'
                ]
            },
            {
                id: 'monev',
                route: '/kepsek/monev',
                title: 'Monitoring dan Evaluasi (Monev)',
                icon: '📈',
                ringkas: 'Evaluasi kinerja berkala, capaian indikator mutu, dan analisis rapor pendidikan.',
                rencana: [
                    'Dashboard evaluasi ketercapaian target program kerja dan pembelajaran',
                    'Analisis kendala lapangan dan rekomendasi perbaikan berkelanjutan',
                    'Rekap evaluasi tengah semester dan akhir tahun pelajaran'
                ]
            }
        ]
    },
    {
        id: 'sumber-daya-tu',
        label: '3. Sumber Daya & Tata Usaha',
        accent: '#d97706',
        items: [
            {
                id: 'sarana-prasarana',
                route: '/kepsek/sarana-prasarana',
                title: 'Sarana dan Prasarana',
                icon: '🏢',
                ringkas: 'Inventaris aset ruang kelas, kondisi fasilitas, dan usulan pemeliharaan.',
                rencana: [
                    'Inventaris ruang kelas, perpustakaan, UKS, dan perlengkapan pembelajaran',
                    'Pencatatan kondisi aset (Baik / Rusak Ringan / Rusak Berat)',
                    'Daftar prioritas pemeliharaan dan pengadaan sarana sekolah'
                ]
            },
            {
                id: 'keuangan-anggaran',
                route: '/kepsek/keuangan-anggaran',
                title: 'Keuangan dan Anggaran',
                icon: '💰',
                ringkas: 'Ringkasan RKAS/BOSP, serapan anggaran, dan transparansi belanja sekolah.',
                rencana: [
                    'Ringkasan pagu dan alokasi anggaran sekolah per bidang kegiatan',
                    'Catatan realisasi serapan dana dan status pertanggungjawaban (SPJ)',
                    'Pemantauan kesesuaian belanja dengan program kerja prioritas'
                ]
            },
            {
                id: 'administrasi-persuratan',
                route: '/kepsek/administrasi-persuratan',
                title: 'Administrasi dan Persuratan',
                icon: '✉️',
                ringkas: 'Agenda surat masuk/keluar, SK pembagian tugas, dan penomoran dokumen.',
                rencana: [
                    'Buku agenda surat masuk dan surat keluar terstruktur',
                    'Arsip Surat Keputusan (SK), surat tugas, dan surat keterangan sekolah',
                    'Pelacakan status disposisi kepala sekolah kepada staf/guru'
                ]
            },
            {
                id: 'rapat-agenda',
                route: '/kepsek/rapat-agenda',
                title: 'Rapat dan Agenda Sekolah',
                icon: '🗓️',
                ringkas: 'Kalender kegiatan sekolah, undangan rapat dinas, dan notulensi keputusan.',
                rencana: [
                    'Kalender agenda dinas, rapat dewan guru, dan komite sekolah',
                    'Pencatatan daftar hadir, notulensi rapat, dan butir tindak lanjut',
                    'Pengingat kegiatan rutin mingguan dan agenda evaluasi bulanan'
                ]
            }
        ]
    },
    {
        id: 'arsip-sistem',
        label: '4. Arsip & Sistem',
        accent: '#6366f1',
        items: [
            {
                id: 'laporan-dokumentasi',
                route: '/kepsek/laporan-dokumentasi',
                title: 'Laporan dan Dokumentasi',
                icon: '🗂️',
                ringkas: 'Kompilasi laporan bulanan/semester, dokumentasi kegiatan, dan arsip siap cetak.',
                rencana: [
                    'Kompilasi laporan manajerial bulanan, semester, dan akhir tahun',
                    'Arsip dokumentasi kegiatan sekolah dan bukti dukung akreditasi',
                    'Ekspor ringkasan laporan kepala sekolah ke format cetak rapi'
                ]
            },
            {
                id: 'pengaturan-akun',
                route: '/kepsek/pengaturan-akun',
                title: 'Pengaturan Akun',
                icon: '⚙️',
                ringkas: 'Profil pribadi kepala sekolah, keamanan kata sandi, dan preferensi tampilan.',
                rencana: [
                    'Pembaruan nama gelar, NIP, dan informasi kontak kepala sekolah',
                    'Pengelolaan kata sandi akun dan riwayat sesi login terakhir',
                    'Preferensi notifikasi dan tampilan portal kepala sekolah'
                ]
            }
        ]
    }
];

const KEPSEK_ALL_PAGES = KEPSEK_MENU_GROUPS.flatMap(g =>
    g.items.map(item => ({ ...item, groupId: g.id, groupLabel: g.label, groupAccent: g.accent }))
);

window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};

function ksIsPageActive(route) {
    return typeof window.KEPSEK_PAGE_RENDERERS?.[route] === 'function';
}

function ksCountActivePages() {
    return KEPSEK_ALL_PAGES.filter(p => ksIsPageActive(p.route)).length;
}

let ksLastToastKey = '';
let ksLastToastTime = 0;

function ksEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function ksGetHashPath() {
    return window.location.hash.replace(/^#/, '').split('?')[0] || '/';
}

function ksNavigate(route) {
    if (typeof navigateTo === 'function') {
        navigateTo(route);
    } else {
        window.location.hash = '#' + route;
    }
}

function ksNotifyBelumBerfungsi(pageTitle) {
    const now = Date.now();
    if (ksLastToastKey === pageTitle && now - ksLastToastTime < 500) return;
    ksLastToastKey = pageTitle;
    ksLastToastTime = now;

    if (typeof showToast === 'function') {
        showToast(`🚧 Halaman "${pageTitle}" belum berfungsi dan sedang dalam tahap pengembangan.`, 'warning');
    }
}

// =========================================================
// 1. RESOLUSI SESI & STATISTIK NYATA PER SEKOLAH (schoolId)
// =========================================================
function ksGetSession() {
    if (typeof getSesiAktifAdminSafe === 'function') {
        return getSesiAktifAdminSafe();
    }
    if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
        return EduDB.getRaw('session', null);
    }
    return null;
}

function ksGetSchoolContext(sess) {
    if (typeof initTenantAndMapelCore === 'function') initTenantAndMapelCore();

    const schools = typeof getDaftarSekolahTerdaftar === 'function' ? getDaftarSekolahTerdaftar() : [];
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];

    let schoolId = sess?.schoolId || '';
    if (!schoolId && sess?.userId) {
        const u = users.find(x => x.id === sess.userId);
        if (u?.schoolId) schoolId = u.schoolId;
    }

    const school = schools.find(s => s.id === schoolId) || schools[0] || {
        id: schoolId || 'sch_default',
        nama: 'Sekolah Dasar Negeri',
        npsn: '-',
        joinCode: '-'
    };

    const classes = typeof getDaftarKelasTerdaftar === 'function'
        ? getDaftarKelasTerdaftar(school.id)
        : [];

    const gtkList = users.filter(u =>
        u.schoolId === school.id &&
        (u.role === 'guru' || u.role === 'kepsek') &&
        u.status !== 'nonaktif'
    );

    const guruKelasCount = gtkList.filter(u => u.role === 'guru' && u.subRole !== 'Guru Mapel').length;
    const guruMapelCount = gtkList.filter(u => u.role === 'guru' && u.subRole === 'Guru Mapel').length;

    let totalSiswa = 0;
    classes.forEach(cls => {
        const list = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
            ? EduDB.getForClass(cls.id, 'siswa', [])
            : [];
        if (Array.isArray(list)) totalSiswa += list.length;
    });

    return {
        school,
        classes,
        totalRombel: classes.length,
        totalGtk: gtkList.length,
        guruKelasCount,
        guruMapelCount,
        totalSiswa
    };
}

function ksFormatTanggalHariIni() {
    try {
        return new Date().toLocaleDateString('id-ID', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
    } catch (e) {
        return '';
    }
}

// =========================================================
// 2. KONTROL SIDEBAR MOBILE & KELUAR PORTAL
// =========================================================
function ksToggleMobileSidebar(forceState = null) {
    const shell = document.getElementById('ks-portal-shell');
    if (!shell) return;
    if (forceState === true) shell.classList.add('ks-sidebar-open');
    else if (forceState === false) shell.classList.remove('ks-sidebar-open');
    else shell.classList.toggle('ks-sidebar-open');
}

function ksKeluarPortal() {
    const sess = ksGetSession();
    if (sess?.impersonatedByAdmin && typeof kembaliKePanelAdminDariImpersonasi === 'function') {
        kembaliKePanelAdminDariImpersonasi();
        return;
    }

    if (typeof handleLogout === 'function') {
        handleLogout();
        return;
    }
    if (typeof logout === 'function') {
        logout();
        return;
    }

    // Fallback pembersihan sesi universal
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw('session', null);
        }
        localStorage.removeItem('edusmart_session');
        localStorage.removeItem('session');
        sessionStorage.removeItem('edusmart_session');
    } catch (e) {}

    if (typeof showToast === 'function') showToast('Anda telah keluar dari Portal Kepala Sekolah.', 'info');
    ksNavigate('/');
}

// =========================================================
// 3. KERANGKA LAYOUT UTAMA (SIDEBAR + TOPBAR + KONTEN HALAMAN)
// =========================================================
function ksBuildShellHTML(sess, ctx, activeRoute, pageTitle, breadcrumbHTML, bodyHTML) {
    const namaKepsek = sess?.nama || 'Kepala Sekolah';
    const inisial = namaKepsek.trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || 'KS';
    const isDashboard = activeRoute === '/kepsek/dashboard';

    const sidebarGroupsHTML = KEPSEK_MENU_GROUPS.map(group => `
        <div class="ks-nav-group">
            <div class="ks-nav-group-title">${ksEsc(group.label)}</div>
            ${group.items.map(item => {
                const isActive = activeRoute === item.route;
                return `
                    <button type="button"
                        class="ks-nav-item ${isActive ? 'active' : ''}"
                        onclick="ksToggleMobileSidebar(false); ksNavigate('${item.route}')">
                        <span class="ks-nav-ico">${item.icon}</span>
                        <span class="ks-nav-text">${ksEsc(item.title)}</span>
                        ${ksIsPageActive(item.route)
                            ? `<span class="ks-nav-active-dot" title="Modul Aktif"></span>`
                            : `<span class="ks-nav-dev-dot" title="Belum berfungsi"></span>`}
                    </button>
                `;
            }).join('')}
        </div>
    `).join('');

    return `
        <div id="ks-portal-shell" class="ks-shell">
            <div class="ks-sidebar-backdrop" onclick="ksToggleMobileSidebar(false)"></div>

            <aside class="ks-sidebar" aria-label="Navigasi Portal Kepala Sekolah">
                <div class="ks-brand">
                    <div class="ks-brand-badge">🏛️</div>
                    <div class="ks-brand-info">
                        <strong>Portal Kepala Sekolah</strong>
                        <span title="${ksEsc(ctx.school.nama)}">${ksEsc(ctx.school.nama)}</span>
                    </div>
                    <button type="button" class="ks-sidebar-close" onclick="ksToggleMobileSidebar(false)" aria-label="Tutup menu">✕</button>
                </div>

                <nav class="ks-sidebar-nav">
                    <div class="ks-nav-group ks-nav-group-main">
                        <button type="button"
                            class="ks-nav-item ks-nav-dashboard ${isDashboard ? 'active' : ''}"
                            onclick="ksToggleMobileSidebar(false); ksNavigate('/kepsek/dashboard')">
                            <span class="ks-nav-ico">📊</span>
                            <span class="ks-nav-text">Dashboard Kepala Sekolah</span>
                        </button>
                    </div>
                    ${sidebarGroupsHTML}
                </nav>

                <div class="ks-sidebar-footer">
                    <div class="ks-user-mini">
                        <div class="ks-avatar">${ksEsc(inisial)}</div>
                        <div class="ks-user-meta">
                            <strong>${ksEsc(namaKepsek)}</strong>
                            <span>Kepala Sekolah • NPSN ${ksEsc(ctx.school.npsn)}</span>
                        </div>
                    </div>
                    <button type="button" class="ks-logout-btn" onclick="ksKeluarPortal()">
                        ${sess?.impersonatedByAdmin ? '← Kembali ke Admin' : 'Keluar'}
                    </button>
                </div>
            </aside>

            <div class="ks-main-col">
                <header class="ks-topbar">
                    <div class="ks-topbar-left">
                        <button type="button" class="ks-menu-toggle" onclick="ksToggleMobileSidebar()" aria-label="Buka navigasi">
                            ☰
                        </button>
                        <div>
                            <div class="ks-breadcrumb">${breadcrumbHTML}</div>
                            <h1 class="ks-topbar-title">${ksEsc(pageTitle)}</h1>
                        </div>
                    </div>

                    <div class="ks-topbar-right">
                        <span class="ks-date-chip">📅 ${ksEsc(ksFormatTanggalHariIni())}</span>
                        ${!isDashboard ? `
                            <button type="button" class="ks-btn-outline" onclick="ksNavigate('/kepsek/dashboard')">
                                ← Dashboard
                            </button>
                        ` : ''}
                    </div>
                </header>

                <main class="ks-content">
                    ${bodyHTML}
                </main>
            </div>
        </div>
    `;
}

// =========================================================
// 4. RENDER HALAMAN DASHBOARD UTAMA (/kepsek/dashboard)
// =========================================================
function ksBuildDashboardBodyHTML(sess, ctx) {
    const namaKepsek = sess?.nama || 'Kepala Sekolah';

    const groupsGridHTML = KEPSEK_MENU_GROUPS.map(group => `
        <section class="ks-dash-section">
            <div class="ks-dash-section-head">
                <span class="ks-section-bar" style="background:${group.accent};"></span>
                <h2>${ksEsc(group.label)}</h2>
                <span class="ks-section-count">${group.items.length} Halaman</span>
            </div>

            <div class="ks-menu-grid">
                ${group.items.map(item => `
                    <article class="ks-menu-card" tabindex="0" role="button"
                        onclick="ksNavigate('${item.route}')"
                        onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();ksNavigate('${item.route}');}">
                        <div class="ks-menu-card-top">
                            <span class="ks-menu-card-ico" style="background:${group.accent}18; color:${group.accent};">${item.icon}</span>
                            <span class="ks-dev-pill">🚧 Belum Berfungsi</span>
                        </div>
                        <h3>${ksEsc(item.title)}</h3>
                        <p>${ksEsc(item.ringkas)}</p>
                        <div class="ks-menu-card-foot">
                            <span>Buka Halaman</span>
                            <span class="ks-arrow">→</span>
                        </div>
                    </article>
                `).join('')}
            </div>
        </section>
    `).join('');

    return `
        <section class="ks-hero-banner">
            <div class="ks-hero-text">
                <span class="ks-hero-eyebrow">RINGKASAN EKSEKUTIF SATUAN PENDIDIKAN</span>
                <h2>Selamat Datang, ${ksEsc(namaKepsek)}</h2>
                <p>
                    <strong>${ksEsc(ctx.school.nama)}</strong> (NPSN: <strong>${ksEsc(ctx.school.npsn)}</strong>).
                    Pilih salah satu dari <strong>13 halaman manajemen</strong> di bawah ini atau melalui menu sidebar di sebelah kiri untuk berpindah halaman.
                </p>
            </div>
            <div class="ks-hero-status-box">
                <span class="ks-hero-status-label">Status Pengembangan Portal</span>
                <strong>${ksCountActivePages()} / ${KEPSEK_ALL_PAGES.length} Modul Aktif</strong>
                <small>Seluruh 13 halaman telah terhubung sebagai rute terpisah dan siap dikembangkan bertahap.</small>
            </div>
        </section>

        <section class="ks-kpi-grid" aria-label="Ringkasan Statistik Sekolah">
            <div class="ks-kpi-card">
                <div class="ks-kpi-ico ks-ico-blue">🏫</div>
                <div>
                    <span class="ks-kpi-label">Rombel / Kelas Aktif</span>
                    <strong class="ks-kpi-val">${ctx.totalRombel}</strong>
                    <small>Terdaftar di sekolah ini</small>
                </div>
            </div>

            <div class="ks-kpi-card">
                <div class="ks-kpi-ico ks-ico-emerald">👨‍🏫</div>
                <div>
                    <span class="ks-kpi-label">Guru & Tendik</span>
                    <strong class="ks-kpi-val">${ctx.totalGtk}</strong>
                    <small>${ctx.guruKelasCount} Guru Kelas • ${ctx.guruMapelCount} Guru Mapel</small>
                </div>
            </div>

            <div class="ks-kpi-card">
                <div class="ks-kpi-ico ks-ico-amber">🎓</div>
                <div>
                    <span class="ks-kpi-label">Total Peserta Didik</span>
                    <strong class="ks-kpi-val">${ctx.totalSiswa}</strong>
                    <small>Akumulasi seluruh rombel</small>
                </div>
            </div>

            <div class="ks-kpi-card">
                <div class="ks-kpi-ico ks-ico-indigo">🧩</div>
                <div>
                    <span class="ks-kpi-label">Halaman Portal Kepsek</span>
                    <strong class="ks-kpi-val">${KEPSEK_ALL_PAGES.length}</strong>
                    <small>Semua rute siap diaktifkan</small>
                </div>
            </div>
        </section>

        ${groupsGridHTML}
    `;
}

// =========================================================
// 5. RENDER 13 HALAMAN TERPISAH (NOTIFIKASI BELUM BERFUNGSI)
// =========================================================
function ksBuildPlaceholderPageHTML(pageObj, ctx) {
    const idx = KEPSEK_ALL_PAGES.findIndex(p => p.route === pageObj.route);
    const prevPage = idx > 0 ? KEPSEK_ALL_PAGES[idx - 1] : null;
    const nextPage = idx >= 0 && idx < KEPSEK_ALL_PAGES.length - 1 ? KEPSEK_ALL_PAGES[idx + 1] : null;

    return `
        <div class="ks-notice-banner" role="alert">
            <div class="ks-notice-ico">🚧</div>
            <div class="ks-notice-body">
                <strong>Notifikasi Status Halaman: Belum Berfungsi</strong>
                <p>Halaman <strong>${ksEsc(pageObj.title)}</strong> saat ini belum berfungsi dan masih berada dalam tahap pengembangan sistem.</p>
            </div>
            <button type="button" class="ks-btn-outline" onclick="ksNavigate('/kepsek/dashboard')">
                ← Kembali ke Dashboard
            </button>
        </div>

        <section class="ks-placeholder-card">
            <div class="ks-ph-header">
                <div class="ks-ph-icon" style="background:${pageObj.groupAccent}18; color:${pageObj.groupAccent};">
                    ${pageObj.icon}
                </div>
                <div class="ks-ph-meta">
                    <div class="ks-ph-badges">
                        <span class="ks-group-chip">${ksEsc(pageObj.groupLabel)}</span>
                        ${ksIsPageActive(item.route)
                             ? `<span class="ks-active-pill">✓ Aktif</span>`
                             : `<span class="ks-dev-pill">🚧 Belum Berfungsi</span>`}
                        <span class="ks-route-chip">${ksEsc(pageObj.route)}</span>
                    </div>
                    <h2>${ksEsc(pageObj.title)}</h2>
                    <p>${ksEsc(pageObj.ringkas)}</p>
                </div>
            </div>

            <div class="ks-ph-divider"></div>

            <div class="ks-ph-grid">
                <div class="ks-ph-box">
                    <h3>📌 Ruang Lingkup yang Akan Dikembangkan</h3>
                    <ul class="ks-ph-list">
                        ${pageObj.rencana.map(item => `<li>${ksEsc(item)}</li>`).join('')}
                    </ul>
                </div>

                <div class="ks-ph-box ks-ph-box-soft">
                    <h3>🏫 Konteks Data Sekolah Terhubung</h3>
                    <dl class="ks-ph-dl">
                        <div><dt>Satuan Pendidikan</dt><dd>${ksEsc(ctx.school.nama)}</dd></div>
                        <div><dt>NPSN</dt><dd>${ksEsc(ctx.school.npsn)}</dd></div>
                        <div><dt>Rombel Terdeteksi</dt><dd>${ctx.totalRombel} Kelas</dd></div>
                        <div><dt>Status Modul</dt><dd><strong style="color:#b45309;">Belum Berfungsi (Menunggu Implementasi)</strong></dd></div>
                    </dl>
                </div>
            </div>

            <div class="ks-ph-actions">
                <button type="button" class="ks-btn-primary" onclick="ksNavigate('/kepsek/dashboard')">
                    ← Kembali ke Dashboard Kepala Sekolah
                </button>
                <button type="button" class="ks-btn-soft" onclick="ksNotifyBelumBerfungsi('${ksEsc(pageObj.title)}')">
                    🔔 Tampilkan Notifikasi Status
                </button>
            </div>
        </section>

        <nav class="ks-pager" aria-label="Navigasi Antar Halaman Kepala Sekolah">
            ${prevPage ? `
                <button type="button" class="ks-pager-btn" onclick="ksNavigate('${prevPage.route}')">
                    <small>← Halaman Sebelumnya</small>
                    <strong>${prevPage.icon} ${ksEsc(prevPage.title)}</strong>
                </button>
            ` : `<div></div>`}

            ${nextPage ? `
                <button type="button" class="ks-pager-btn ks-pager-next" onclick="ksNavigate('${nextPage.route}')">
                    <small>Halaman Berikutnya →</small>
                    <strong>${nextPage.icon} ${ksEsc(nextPage.title)}</strong>
                </button>
            ` : `<div></div>`}
        </nav>
    `;
}

// =========================================================
// 6. ROUTER TERDEDIKASI PORTAL KEPALA SEKOLAH (/kepsek/*)
// =========================================================
function renderKepsekPortalRouter(rawPath = null) {
    try {
        const path = rawPath || ksGetHashPath();
        const sess = ksGetSession();

        if (!sess || sess.role !== 'kepsek') {
            if (typeof showToast === 'function') {
                showToast('Silakan login menggunakan akun Kepala Sekolah terlebih dahulu.', 'warning');
            }
            ksNavigate('/');
            return false;
        }

        // Hormati Mode Maintenance Admin (kecuali sedang dipantau langsung oleh Admin)
        const cfg = typeof getAdminSettingsRingkas === 'function' ? getAdminSettingsRingkas() : { maintenance: false };
        if (cfg.maintenance && !sess.impersonatedByAdmin) {
            if (typeof showToast === 'function') {
                showToast('Website sedang dalam Mode Maintenance.', 'warning');
            }
            ksNavigate('/');
            return false;
        }

        // Bersihkan pita khusus Guru Mapel / Pengganti agar tidak terbawa ke Portal Kepsek
        if (typeof hapusPitaGuruMapelDOM === 'function') hapusPitaGuruMapelDOM();
        if (typeof hapusPitaPenggantiDOM === 'function') hapusPitaPenggantiDOM();
        if (typeof hentikanObserverRbac === 'function') hentikanObserverRbac();

        const appEl = document.getElementById('app');
        if (!appEl) return false;

        const ctx = ksGetSchoolContext(sess);
        const normalized = (path === '/kepsek' || path === '/kepsek/') ? '/kepsek/dashboard' : path;

        if (normalized === '/kepsek/dashboard') {
            const bodyHTML = ksBuildDashboardBodyHTML(sess, ctx);
            appEl.innerHTML = ksBuildShellHTML(
                sess,
                ctx,
                '/kepsek/dashboard',
                'Dashboard Kepala Sekolah',
                `<span>Portal Kepala Sekolah</span> <i>›</i> <strong>Dashboard Utama</strong>`,
                bodyHTML
            );
        } else {
            const pageObj = KEPSEK_ALL_PAGES.find(p => p.route === normalized);
            if (!pageObj) {
                ksNavigate('/kepsek/dashboard');
                return true;
            }

            const isAktif = ksIsPageActive(pageObj.route);
            const bodyHTML = isAktif
                ? window.KEPSEK_PAGE_RENDERERS[pageObj.route](sess, ctx, pageObj)
                : ksBuildPlaceholderPageHTML(pageObj, ctx);

            appEl.innerHTML = ksBuildShellHTML(
                sess,
                ctx,
                pageObj.route,
                pageObj.title,
                `<a href="javascript:void(0)" onclick="ksNavigate('/kepsek/dashboard')">Dashboard</a> <i>›</i> <span>${ksEsc(pageObj.groupLabel)}</span> <i>›</i> <strong>${ksEsc(pageObj.title)}</strong>`,
                bodyHTML
            );

            // Hanya munculkan notifikasi belum berfungsi jika halaman memang belum aktif
            if (!isAktif) {
                ksNotifyBelumBerfungsi(pageObj.title);
            }
        }

        // Pertahankan banner Impersonasi Admin & Broadcast jika aktif
        if (typeof renderBannerImpersonasiAdmin === 'function') renderBannerImpersonasiAdmin();
        if (typeof renderBroadcastBannerAktif === 'function') renderBroadcastBannerAktif();

        window.scrollTo({ top: 0, behavior: 'instant' });
        return true;
    } catch (err) {
        console.error('[Tahap 36 - Kepsek Portal]', err);
        return false;
    }
}

// =========================================================
// 7. PENYAMBUNGAN RUTE OTOMATIS (TANPA EDIT js/app.js)
// =========================================================
window.addEventListener('hashchange', (event) => {
    const p = ksGetHashPath();
    if (p === '/kepsek' || p.startsWith('/kepsek/')) {
        event.stopImmediatePropagation();
        renderKepsekPortalRouter(p);
    }
}, true);

window.addEventListener('DOMContentLoaded', () => {
    // Bungkus handleRouteChange milik app.js agar rute /kepsek/* selalu masuk ke Portal Kepsek Tahap 36
    if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isKepsek36Wrapped) {
        const origHandleRouteChange = window.handleRouteChange;
        window.handleRouteChange = function (...args) {
            const p = ksGetHashPath();
            if (p === '/kepsek' || p.startsWith('/kepsek/')) {
                return renderKepsekPortalRouter(p);
            }
            return origHandleRouteChange.apply(this, args);
        };
        window.handleRouteChange._isKepsek36Wrapped = true;
    }

    // Jaminan render ulang jika halaman langsung dimuat pada URL #/kepsek/...
    setTimeout(() => {
        const p = ksGetHashPath();
        if ((p === '/kepsek' || p.startsWith('/kepsek/')) && !document.getElementById('ks-portal-shell')) {
            renderKepsekPortalRouter(p);
        }
    }, 60);
});