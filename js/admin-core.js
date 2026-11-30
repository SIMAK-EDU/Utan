/* =========================================================
   TAHAP 23: PANEL ADMIN — PUSAT KENDALI, MANAJEMEN AKUN,
   APPROVAL GURU MANDIRI & MODE "MASUK SEBAGAI" (100% MANUAL)
   ========================================================= */

const ADMIN_IMPERSONATE_KEY = 'edusmart_admin_impersonator';
const ADMIN_ROLE_LABELS = {
    admin:  'Administrator',
    kepsek: 'Kepala Sekolah',
    guru:   'Guru'
};

let adminAkunTab = 'staf';      // 'staf' | 'antrean' | 'siswa'
let adminAkunFilterRole = 'semua';
let adminAkunSearch = '';

function admEnc(str) {
    return encodeURIComponent(String(str || '')).replace(/'/g, '%27');
}

// =========================================================
// 1. INISIALISASI AKUN DEFAULT & PENCATAT LOG AKTIVITAS
// =========================================================
function initAdminUsersIfEmpty() {
    let users = EduDB.get('admin_users', null);
    if (Array.isArray(users) && users.length > 0) return users;

    const now = new Date().toISOString();
    users = [
        {
            id: 'usr_admin_utama',
            nama: 'Administrator Utama',
            jk: 'L',
            role: 'admin',
            subRole: 'Administrator',
            kelasDiampu: '-',
            mapelDiampu: '-',
            sekolah: 'Sekolah Dasar Negeri',
            username: 'admin',
            password: 'admin123',
            status: 'aktif',
            protected: true,
            createdAt: now,
            updatedAt: now
        },
        {
            id: 'usr_kepsek_default',
            nama: 'Kepala Sekolah',
            jk: 'L',
            role: 'kepsek',
            subRole: 'Kepala Sekolah',
            kelasDiampu: 'Semua Kelas',
            mapelDiampu: '-',
            sekolah: 'Sekolah Dasar Negeri',
            username: 'kepsek',
            password: '123456',
            status: 'aktif',
            protected: false,
            createdAt: now,
            updatedAt: now
        },
        {
            id: 'usr_guru_default',
            nama: 'Guru Kelas IV',
            jk: 'L',
            role: 'guru',
            subRole: 'Guru Kelas',
            kelasDiampu: 'IV',
            mapelDiampu: 'Tematik / Kelas IV',
            sekolah: 'Sekolah Dasar Negeri',
            username: 'guru',
            password: '123456',
            status: 'aktif',
            protected: false,
            createdAt: now,
            updatedAt: now
        }
    ];

    EduDB.set('admin_users', users);
    return users;
}

function getAdminSettingsRingkas() {
    const def = {
        maintenance: false,
        maintenanceTitle: 'Sistem Sedang Dalam Pemeliharaan',
        maintenanceMessage: 'Admin sedang melakukan pembaruan data dan peningkatan layanan. Silakan coba beberapa saat lagi.',
        maintenanceEta: '',
        namaSekolah: 'Sekolah Dasar Negeri',
        npsn: '',
        tahunAjaran: typeof getKokuConfig === 'function' ? getKokuConfig().tahunAjaran : '2026/2027',
        semesterAktif: '1',
        kunciNilaiSem1: false,
        kunciNilaiSem2: false
    };
    const saved = EduDB.get('admin_settings', null);
    return saved && typeof saved === 'object' ? { ...def, ...saved } : def;
}

// Pencatat Log Aktivitas (langsung merekam sejak Tahap 23 untuk ditampilkan lengkap di Tahap 25)
function catatLogAktivitasAdmin(aksi, modul, detail = '', actorOverride = null) {
    try {
        const sess = actorOverride || getSesiAktifAdminSafe() || { nama: 'Sistem', role: 'sistem' };
        const logs = EduDB.get('admin_logs', []);
        logs.unshift({
            id: 'log_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
            waktu: new Date().toISOString(),
            actorNama: sess.nama || sess.username || 'Pengguna',
            actorRole: sess.role || 'sistem',
            aksi,
            modul,
            detail
        });
        // Batasi 300 catatan terbaru agar memori browser tetap ringan
        if (logs.length > 300) logs.length = 300;
        EduDB.set('admin_logs', logs);
    } catch (e) { /* abaikan jika kuota penuh */ }
}

function getSesiAktifAdminSafe() {
    if (typeof getSession === 'function') {
        const s = getSession();
        if (s) return s;
    }
    return EduDB.get('session', null);
}

function simpanSesiAplikasiUniversal(sessionObj) {
    if (typeof setSession === 'function') {
        setSession(sessionObj);
    } else if (typeof saveSession === 'function') {
        saveSession(sessionObj);
    } else {
        EduDB.set('session', sessionObj);
    }

    // Sinkronkan juga jika app.js menyimpan sesi di sessionStorage
    try {
        for (let i = 0; i < sessionStorage.length; i++) {
            const k = sessionStorage.key(i);
            if (k && k.toLowerCase().includes('session') && k !== ADMIN_IMPERSONATE_KEY) {
                sessionStorage.setItem(k, JSON.stringify(sessionObj));
            }
        }
    } catch (e) {}
}

// Menghitung pemakaian memori localStorage (EduDB)
function hitungPemakaianMemoriEduDB() {
    const kuotaBytes = 5 * 1024 * 1024; // Estimasi standar browser 5 MB
    let totalBytes = 0;
    const rincian = [];

    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            const val = localStorage.getItem(key) || '';
            const bytes = (key.length + val.length) * 2;
            totalBytes += bytes;
            rincian.push({ key, bytes, kb: Number((bytes / 1024).toFixed(1)) });
        }
    } catch (e) {}

    rincian.sort((a, b) => b.bytes - a.bytes);
    const totalKB = Number((totalBytes / 1024).toFixed(1));
    const totalMB = Number((totalBytes / (1024 * 1024)).toFixed(2));
    const persen = Math.min(100, Math.round((totalBytes / kuotaBytes) * 100));

    return { totalBytes, totalKB, totalMB, persen, topKeys: rincian.slice(0, 4) };
}

// Generator Username & Password Otomatis
function buatUsernameOtomatis(nama = '', role = 'guru') {
    const bersih = String(nama || role)
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, '')
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .join('.');
    const angka = Math.floor(100 + Math.random() * 900);
    return `${bersih || role}${angka}`;
}

function buatPasswordOtomatis(panjang = 8) {
    const huruf = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < panjang; i++) {
        out += huruf[Math.floor(Math.random() * huruf.length)];
    }
    return out;
}

// =========================================================
// 2. LAYOUT COMMAND CENTER PANEL ADMIN (SLATE / NAVY)
// =========================================================
function renderAdminLayout({ activeNav, title, subtitle, content }) {
    initAdminUsersIfEmpty();
    const app = document.getElementById('app');
    if (!app) return;

    const sess = getSesiAktifAdminSafe() || { nama: 'Administrator' };
    const cfg = getAdminSettingsRingkas();
    const mem = hitungPemakaianMemoriEduDB();
    const users = EduDB.get('admin_users', []);
    const jumlahPending = users.filter(u => u.status === 'pending').length;

    const navItems = [
        { id: 'dashboard',  url: '/admin/dashboard',  icon: '🛡️', label: 'Dasbor' },
        { id: 'akun',       url: '/admin/akun',       icon: '👥', label: 'Akun & Peran', badge: jumlahPending },
        { id: 'halaman',    url: '/admin/halaman',    icon: '🧩', label: 'Halaman & Fitur' },
        { id: 'aktivitas',  url: '/admin/aktivitas',  icon: '📜', label: 'Log Aktivitas' },
        { id: 'pengaturan', url: '/admin/pengaturan', icon: '🔧', label: 'Maintenance & Global' },
        { id: 'database',   url: '/admin/database',   icon: '💾', label: 'Backup & Data' }
    ];

    app.innerHTML = `
        <div class="adm-shell">
            <!-- Topbar Command Center Gelap -->
            <header class="adm-topbar">
                <div class="adm-topbar-inner">
                    <div class="adm-brand" onclick="navigateTo('/admin/dashboard')" style="cursor:pointer;">
                        <span class="adm-brand-shield">🛡️</span>
                        <div>
                            <strong>Panel Admin • Pusat Kendali</strong>
                            <span>${escapeHtml(cfg.namaSekolah)} • TA ${escapeHtml(cfg.tahunAjaran)}</span>
                        </div>
                    </div>

                    <div class="adm-topbar-right">
                        <span class="adm-status-pill ${cfg.maintenance ? 'st-maint' : 'st-online'}">
                            <i class="adm-dot"></i>
                            ${cfg.maintenance ? 'MODE MAINTENANCE' : 'SISTEM ONLINE'}
                        </span>
                        <span class="adm-mem-pill" title="Pemakaian memori penyimpanan browser (EduDB)">
                            💾 ${mem.totalKB} KB (${mem.persen}%)
                        </span>
                        <span class="adm-user-name">${escapeHtml(sess.nama || 'Admin')}</span>
                        <button type="button" class="adm-logout-btn" onclick="keluarDariPanelAdmin()">
                            Keluar
                        </button>
                    </div>
                </div>

                <!-- Sub-Navigasi 6 Modul Admin -->
                <nav class="adm-subnav">
                    <div class="adm-subnav-inner">
                        ${navItems.map(item => `
                            <button type="button"
                                class="adm-nav-btn ${activeNav === item.id ? 'active' : ''}"
                                onclick="navigateTo('${item.url}')">
                                <span>${item.icon}</span>
                                <span>${item.label}</span>
                                ${item.badge > 0 ? `<em class="adm-nav-badge">${item.badge}</em>` : ''}
                            </button>
                        `).join('')}
                    </div>
                </nav>
            </header>

            <main class="adm-main">
                <div class="adm-page-head">
                    <h1>${escapeHtml(title)}</h1>
                    <p>${escapeHtml(subtitle)}</p>
                </div>

                ${content}
            </main>

            <div id="admin-modal-root"></div>
        </div>
    `;
}

function keluarDariPanelAdmin() {
    catatLogAktivitasAdmin('Logout Admin', 'Autentikasi', 'Keluar dari Panel Admin');
    sessionStorage.removeItem(ADMIN_IMPERSONATE_KEY);
    hapusBannerImpersonasiDOM();

    if (typeof handleLogout === 'function') {
        handleLogout();
    } else {
        EduDB.set('session', null);
        navigateTo('/');
    }
}

// =========================================================
// 3. HALAMAN DASBOR PUSAT KENDALI (#/admin/dashboard)
// =========================================================
function renderAdminDashboardPage() {
    const users = initAdminUsersIfEmpty();
    const siswa = EduDB.get('siswa', []);
    const semuaPaket = EduDB.get('asesmen_paket', []);
    const logs = EduDB.get('admin_logs', []);
    const cfg = getAdminSettingsRingkas();
    const mem = hitungPemakaianMemoriEduDB();

    const stafAktif = users.filter(u => u.status === 'aktif');
    const pendingList = users.filter(u => u.status === 'pending');
    const paketAktif = semuaPaket.filter(p => p.status === 'aktif');

    const pendingBannerHTML = pendingList.length > 0 ? `
        <section class="panel-card adm-pending-alert">
            <div class="adm-pending-inner">
                <div>
                    <span class="shortcut-tag" style="background:#fef3c7; color:#92400e;">ANTREAN PERSETUJUAN BARU</span>
                    <h3>Ada ${pendingList.length} Pendaftaran Guru Menunggu Persetujuan Anda</h3>
                    <p>Setujui pendaftaran agar sistem langsung membuatkan username & password untuk rekan guru tersebut.</p>
                </div>
                <button type="button" class="btn btn-primary" onclick="adminAkunTab='antrean'; navigateTo('/admin/akun')">
                    Tinjau Antrean (${pendingList.length}) →
                </button>
            </div>
        </section>
    ` : '';

    const logTerbaruHTML = logs.length === 0
        ? `<div class="sp-empty-mini">Belum ada catatan aktivitas tersimpan.</div>`
        : `
            <div class="adm-mini-log-list">
                ${logs.slice(0, 5).map(lg => `
                    <div class="adm-mini-log-row">
                        <div>
                            <strong>${escapeHtml(lg.aksi)}</strong>
                            <span class="siswa-cell-sub"> • ${escapeHtml(lg.actorNama)} (${escapeHtml(lg.actorRole)})</span>
                            ${lg.detail ? `<div class="siswa-cell-sub">${escapeHtml(lg.detail)}</div>` : ''}
                        </div>
                        <span class="day-badge">${formatJamSimpan(lg.waktu) || lg.waktu.slice(0, 10)}</span>
                    </div>
                `).join('')}
            </div>
        `;

    const content = `
        ${pendingBannerHTML}

        <!-- 4 KPI UTAMA -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Akun Staf Aktif</span>
                <strong class="stat-value" style="color:#0f172a;">${stafAktif.length} Akun</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Antrean Daftar Guru</span>
                <strong class="stat-value" style="color:${pendingList.length > 0 ? '#d97706' : '#16a34a'};">${pendingList.length} Menunggu</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Total Siswa Terdaftar</span>
                <strong class="stat-value" style="color:#2563eb;">${siswa.length} Siswa</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Asesmen Online Aktif</span>
                <strong class="stat-value" style="color:#7c3aed;">${paketAktif.length} Sesi</strong>
            </div>
        </section>

        <!-- 6 MODUL PUSAT KENDALI -->
        <section class="menu-grid" style="margin-bottom: 24px;">
            <article class="menu-card" onclick="navigateTo('/admin/akun')">
                <div class="menu-card-top">
                    <span class="menu-number">A1</span>
                    <span class="menu-badge badge-active">Aktif • ${users.length} Staf</span>
                </div>
                <h3>Manajemen Akun & Peran</h3>
                <p>Kelola akun Kepsek, Guru Kelas, Guru Mapel & Siswa, setujui pendaftaran guru, generate sandi, serta fitur Masuk Sebagai.</p>
                <div class="menu-card-foot">Kelola Akun Pengguna →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/admin/halaman')">
                <div class="menu-card-top">
                    <span class="menu-number">A2</span>
                    <span class="menu-badge badge-active">Aktif</span>
                </div>
                <h3>Manajemen Halaman & Fitur</h3>
                <p>Aktifkan atau nonaktifkan akses halaman/modul tertentu secara terpusat untuk Guru, Kepala Sekolah, maupun Siswa.</p>
                <div class="menu-card-foot">Atur Sakelar Halaman →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/admin/pengaturan')">
                <div class="menu-card-top">
                    <span class="menu-number">A3</span>
                    <span class="menu-badge ${cfg.maintenance ? 'badge-dev' : 'badge-active'}">${cfg.maintenance ? 'Maintenance ON' : 'Tahap 24'}</span>
                </div>
                <h3>Maintenance & Pengaturan Global</h3>
                <p>Aktifkan Mode Maintenance, atur identitas sekolah, kunci periode nilai semester, dan kirim pengumuman broadcast.</p>
                <div class="menu-card-foot">Buka Pengaturan Global →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/admin/aktivitas')">
                <div class="menu-card-top">
                    <span class="menu-number">A4</span>
                    <span class="menu-badge ${cfg.maintenance ? 'badge-dev' : 'badge-active'}">${cfg.maintenance ? 'Maintenance ON' : 'Aktif • Online'}</span>
                </div>
                <h3>Log Aktivitas (Audit Trail)</h3>
                <p>Pantau seluruh jejak aktivitas login, perubahan nilai, presensi, dan pengumpulan asesmen pengguna secara kronologis.</p>
                <div class="menu-card-foot">Lihat Log Aktivitas →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/admin/database')">
                <div class="menu-card-top">
                    <span class="menu-number">A5</span>
                    <span class="menu-badge badge-active">Aktif • ${logs.length} Log</span>
                </div>
                <h3>Backup, Restore & Memori</h3>
                <p>Unduh salinan penuh database (.json), pulihkan data di perangkat lain, dan bersihkan ruang penyimpanan EduDB.</p>
                <div class="menu-card-foot">Kelola Database →</div>
            </article>

            <article class="menu-card adm-quick-impersonate" onclick="masukCepatSebagaiGuruDefault()">
                <div class="menu-card-top">
                    <span class="menu-number">⚡</span>
                    <span class="menu-badge badge-active">Aktif • .json</span>
                </div>
                <h3>Buka Portal Guru Sekarang</h3>
                <p>Masuk langsung ke tampilan Portal Guru dengan mode pratinjau Admin tanpa mengetik ulang password.</p>
                <div class="menu-card-foot">Masuk Sebagai Guru →</div>
            </article>
        </section>

        <!-- GRID BAWAH: KESEHATAN MEMORI & LOG TERBARU -->
        <div class="adm-two-col">
            <section class="panel-card">
                <div class="panel-header">
                    <h2>💾 Kesehatan Penyimpanan (EduDB)</h2>
                    <p>Terpakai <strong>${mem.totalKB} KB</strong> (${mem.totalMB} MB) dari estimasi kapasitas browser 5 MB.</p>
                </div>

                <div class="coverage-bar-track" style="margin-bottom: 14px;">
                    <div class="coverage-bar-fill ${mem.persen > 80 ? 'bar-over' : ''}" style="width: ${Math.max(2, mem.persen)}%;"></div>
                </div>

                <div class="adm-mem-list">
                    ${mem.topKeys.map(k => `
                        <div class="adm-mem-row">
                            <span><code>${escapeHtml(k.key)}</code></span>
                            <strong>${k.kb} KB</strong>
                        </div>
                    `).join('') || `<span class="siswa-cell-sub">Belum ada data tersimpan.</span>`}
                </div>
            </section>

            <section class="panel-card">
                <div class="panel-header panel-header-flex">
                    <div>
                        <h2>📜 Aktivitas Terbaru</h2>
                        <p>5 catatan terakhir dari pengguna sistem.</p>
                    </div>
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="navigateTo('/admin/aktivitas')">
                        Semua Log →
                    </button>
                </div>
                ${logTerbaruHTML}
            </section>
        </div>
    `;

    renderAdminLayout({
        activeNav: 'dashboard',
        title: 'Dasbor Pusat Kendali Admin',
        subtitle: 'Pantau kesehatan sistem, akun pengguna, antrean persetujuan guru, dan kendali seluruh halaman website.',
        content
    });
}

function masukCepatSebagaiGuruDefault() {
    const users = initAdminUsersIfEmpty();
    const guru = users.find(u => u.role === 'guru' && u.status === 'aktif');
    if (!guru) {
        showToast('Belum ada akun guru aktif. Buat akun guru di Manajemen Akun terlebih dahulu.', 'warning');
        navigateTo('/admin/akun');
        return;
    }
    masukSebagaiPengguna('staf', guru.id);
}

// =========================================================
// 4. HALAMAN MANAJEMEN AKUN & PERAN (#/admin/akun)
// =========================================================
function renderAdminAkunPage(params = {}) {
    if (params.tab && ['staf', 'antrean', 'siswa'].includes(params.tab)) {
        adminAkunTab = params.tab;
    }

    const users = initAdminUsersIfEmpty();
    const siswaList = EduDB.get('siswa', []);

    const stafList = users.filter(u => u.status !== 'pending');
    const pendingList = users.filter(u => u.status === 'pending');

    let tabBodyHTML = '';
    if (adminAkunTab === 'antrean') {
        tabBodyHTML = buatTabAntreanGuruHTML(pendingList);
    } else if (adminAkunTab === 'siswa') {
        tabBodyHTML = buatTabAkunSiswaAdminHTML(siswaList);
    } else {
        tabBodyHTML = buatTabAkunStafHTML(stafList);
    }

    const content = `
        <!-- TAB MANAJEMEN AKUN -->
        <div class="dpl-mode-bar">
            <div class="rekap-mode-tabs" style="margin-bottom:0;">
                <button type="button" class="mode-tab-btn ${adminAkunTab === 'staf' ? 'active' : ''}" onclick="gantiTabAdminAkun('staf')">
                    👨‍🏫 Kepsek, Guru & Admin (${stafList.length})
                </button>
                <button type="button" class="mode-tab-btn ${adminAkunTab === 'antrean' ? 'active' : ''}" onclick="gantiTabAdminAkun('antrean')">
                    ⏳ Antrean Pendaftaran (${pendingList.length})
                </button>
                <button type="button" class="mode-tab-btn ${adminAkunTab === 'siswa' ? 'active' : ''}" onclick="gantiTabAdminAkun('siswa')">
                    🎓 Akun Siswa (${siswaList.length})
                </button>
            </div>

            <button type="button" class="btn btn-primary" onclick="bukaModalFormAkunStaf(null)">
                + Tambah Akun Baru
            </button>
        </div>

        ${tabBodyHTML}
    `;

    renderAdminLayout({
        activeNav: 'akun',
        title: 'Manajemen Akun & Peran Pengguna',
        subtitle: 'Buat akun Kepsek & Guru, setujui pendaftaran mandiri, reset sandi, atau uji tampilan dengan fitur Masuk Sebagai.',
        content
    });
}

function gantiTabAdminAkun(tabBaru) {
    adminAkunTab = tabBaru;
    adminAkunSearch = '';
    renderAdminAkunPage();
}

// TAB A: DAFTAR AKUN STAF (KEPSEK, GURU KELAS, GURU MAPEL, ADMIN)
function buatTabAkunStafHTML(stafList) {
    const q = adminAkunSearch.trim().toLowerCase();
    const tersaring = stafList
        .filter(u => {
            if (adminAkunFilterRole === 'semua') return true;
            if (adminAkunFilterRole === 'guru_kelas') return u.role === 'guru' && u.subRole === 'Guru Kelas';
            if (adminAkunFilterRole === 'guru_mapel') return u.role === 'guru' && u.subRole === 'Guru Mapel';
            return u.role === adminAkunFilterRole;
        })
        .filter(u => !q || (u.nama || '').toLowerCase().includes(q) || (u.username || '').toLowerCase().includes(q) || (u.mapelDiampu || '').toLowerCase().includes(q));

    const rowsHTML = tersaring.length === 0
        ? `<tr><td colspan="6" class="table-empty">Tidak ada akun yang cocok dengan filter pencarian.</td></tr>`
        : tersaring.map((u, idx) => {
            const roleBadgeCls = u.role === 'admin'
                ? 'adm-role-admin'
                : u.role === 'kepsek'
                    ? 'adm-role-kepsek'
                    : (u.subRole === 'Guru Mapel' ? 'adm-role-mapel' : 'adm-role-guru');

            const tugasInfo = u.role === 'guru'
                ? (u.subRole === 'Guru Mapel'
                    ? `Mapel: ${escapeHtml(u.mapelDiampu || '-')} (${escapeHtml(u.kelasDiampu || 'Kls I–VI')})`
                    : `Wali / Guru Kelas ${escapeHtml(u.kelasDiampu || '-')}`)
                : (u.role === 'kepsek' ? 'Pimpinan Satuan Pendidikan' : 'Hak Akses Penuh Sistem');

            return `
                <tr>
                    <td class="col-center">${idx + 1}</td>
                    <td>
                        <div class="siswa-cell-name">${escapeHtml(u.nama)} ${u.protected ? `<span class="ek-sifat-tag sifat-wajib">Utama</span>` : ''}</div>
                        <div class="siswa-cell-sub">${u.jk === 'P' ? 'Perempuan' : 'Laki-laki'} • ${tugasInfo}</div>
                    </td>
                    <td class="col-center">
                        <span class="koku-bentuk-pill ${roleBadgeCls}">${escapeHtml(u.subRole || ADMIN_ROLE_LABELS[u.role] || u.role)}</span>
                    </td>
                    <td>
                        <div class="adm-cred-inline">
                            <span>User: <code>${escapeHtml(u.username)}</code></span>
                            <span>Pass: <code>${escapeHtml(u.password)}</code></span>
                        </div>
                    </td>
                    <td class="col-center">
                        ${u.status === 'aktif'
                            ? `<span class="rekap-status status-done">✓ Aktif</span>`
                            : `<span class="rekap-status status-draft" style="background:#fee2e2; color:#991b1b;">Nonaktif</span>`}
                    </td>
                    <td>
                        <div class="action-group">
                            ${u.role !== 'admin' && u.status === 'aktif' ? `
                                <button type="button" class="btn-sm btn-soft-success" title="Masuk ke portal pengguna ini tanpa password"
                                    onclick="masukSebagaiPengguna('staf', '${u.id}')">
                                    👁️ Masuk
                                </button>
                            ` : ''}
                            <button type="button" class="btn-sm btn-soft-neutral" title="Lihat & Salin Kartu Kredensial"
                                onclick="bukaModalKredensialUser('staf', '${u.id}')">
                                📋
                            </button>
                            <button type="button" class="btn-sm btn-soft-primary" onclick="bukaModalFormAkunStaf('${u.id}')">
                                Edit
                            </button>
                            ${!u.protected ? `
                                <button type="button" class="btn-sm ${u.status === 'aktif' ? 'btn-soft-neutral' : 'btn-soft-success'}"
                                    onclick="toggleStatusAkunStaf('${u.id}')">
                                    ${u.status === 'aktif' ? 'Bekukan' : 'Aktifkan'}
                                </button>
                                <button type="button" class="btn-sm btn-soft-danger" onclick="hapusAkunStaf('${u.id}')">
                                    Hapus
                                </button>
                            ` : ''}
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

    return `
        <section class="panel-card">
            <div class="rekap-toolbar-filter">
                <div class="filter-bar" style="margin-bottom:0;">
                    <button type="button" class="filter-chip ${adminAkunFilterRole === 'semua' ? 'active' : ''}" onclick="ubahFilterRoleAdmin('semua')">Semua</button>
                    <button type="button" class="filter-chip ${adminAkunFilterRole === 'kepsek' ? 'active' : ''}" onclick="ubahFilterRoleAdmin('kepsek')">Kepsek</button>
                    <button type="button" class="filter-chip ${adminAkunFilterRole === 'guru_kelas' ? 'active' : ''}" onclick="ubahFilterRoleAdmin('guru_kelas')">Guru Kelas</button>
                    <button type="button" class="filter-chip ${adminAkunFilterRole === 'guru_mapel' ? 'active' : ''}" onclick="ubahFilterRoleAdmin('guru_mapel')">Guru Mapel</button>
                    <button type="button" class="filter-chip ${adminAkunFilterRole === 'admin' ? 'active' : ''}" onclick="ubahFilterRoleAdmin('admin')">Admin</button>
                </div>

                <div class="rekap-mapel-select">
                    <input type="text" class="form-control" style="padding: 8px 12px; font-size:0.85rem;"
                        placeholder="Cari nama / username / mapel..."
                        value="${escapeHtml(adminAkunSearch)}"
                        oninput="ubahCariAkunAdmin(this.value)">
                </div>
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:46px;" class="col-center">No</th>
                            <th style="min-width:205px;">Nama & Penugasan</th>
                            <th style="width:135px;" class="col-center">Peran</th>
                            <th style="min-width:190px;">Kredensial Login</th>
                            <th style="width:105px;" class="col-center">Status</th>
                            <th style="width:275px;">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHTML}
                    </tbody>
                </table>
            </div>
        </section>
    `;
}

// TAB B: ANTREAN PERSETUJUAN PENDAFTARAN MANDIRI GURU
function buatTabAntreanGuruHTML(pendingList) {
    if (pendingList.length === 0) {
        return `
            <section class="empty-page-card">
                <div class="empty-icon">✅</div>
                <h2>Tidak Ada Antrean Pendaftaran Guru</h2>
                <p>Pendaftaran mandiri guru baru dari halaman login akan otomatis masuk di sini untuk Anda setujui dan buatkan kredensialnya.</p>
            </section>
        `;
    }

    return `
        <section class="panel-card">
            <div class="panel-header">
                <h2>Antrean Persetujuan Pendaftaran Guru (${pendingList.length} Pengajuan)</h2>
                <p>Klik <strong>Setujui & Buat Kredensial</strong> untuk mengaktifkan akun secara otomatis dengan username & password siap kirim.</p>
            </div>

            <div class="adm-pending-stack">
                ${pendingList.map(u => `
                    <article class="adm-pending-card">
                        <div>
                            <div class="sesi-badges-row" style="margin-bottom: 6px;">
                                <span class="ek-sifat-tag sifat-wajib">⏳ Menunggu Persetujuan</span>
                                <span class="day-badge">${escapeHtml(u.subRole || 'Guru Kelas')}</span>
                                <span class="siswa-cell-sub">${formatTanggalIndo((u.createdAt || '').slice(0, 10))}</span>
                            </div>
                            <h3>${escapeHtml(u.nama)}</h3>
                            <p class="siswa-cell-sub">
                                JK: <strong>${u.jk === 'P' ? 'Perempuan' : 'Laki-laki'}</strong> •
                                ${u.subRole === 'Guru Mapel'
                                    ? `Mapel: <strong>${escapeHtml(u.mapelDiampu || '-')}</strong> (${escapeHtml(u.kelasDiampu || 'Kelas I–VI')})`
                                    : `Kelas Diampu: <strong>Kelas ${escapeHtml(u.kelasDiampu || '-')}</strong>`}
                                ${u.sekolah ? ` • Sekolah: <strong>${escapeHtml(u.sekolah)}</strong>` : ''}
                            </p>
                        </div>

                        <div class="action-group">
                            <button type="button" class="btn btn-primary" onclick="setujuiPendaftaranGuru('${u.id}')">
                                ✓ Setujui & Buat Kredensial
                            </button>
                            <button type="button" class="btn btn-secondary" style="color:#b91c1c;" onclick="tolakPendaftaranGuru('${u.id}')">
                                ✕ Tolak
                            </button>
                        </div>
                    </article>
                `).join('')}
            </div>
        </section>
    `;
}

// TAB C: PEMANTAUAN & RESET AKUN SISWA (SINKRON 1.1 DATA SISWA)
function buatTabAkunSiswaAdminHTML(siswaList) {
    const q = adminAkunSearch.trim().toLowerCase();
    const tersaring = siswaList.filter(sw =>
        !q || (sw.nama || '').toLowerCase().includes(q) || (sw.nisn || '').toLowerCase().includes(q) || (sw.username || '').toLowerCase().includes(q)
    );

    const rowsHTML = tersaring.length === 0
        ? `<tr><td colspan="5" class="table-empty">Belum ada data siswa atau tidak ditemukan pada pencarian.</td></tr>`
        : tersaring.map((sw, idx) => `
            <tr>
                <td class="col-center">${idx + 1}</td>
                <td>
                    <div class="siswa-cell-name">${escapeHtml(sw.nama)}</div>
                    <div class="siswa-cell-sub">NISN: ${escapeHtml(sw.nisn || '-')} • ${sw.jk === 'P' ? 'Perempuan' : 'Laki-laki'}</div>
                </td>
                <td><code>${escapeHtml(sw.username || '(Belum digenerate)')}</code></td>
                <td><code>${escapeHtml(sw.password || '—')}</code></td>
                <td>
                    <div class="action-group">
                        <button type="button" class="btn-sm btn-soft-success" onclick="masukSebagaiPengguna('siswa', '${sw.id}')">
                            👁️ Masuk Sebagai
                        </button>
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="bukaModalKredensialUser('siswa', '${sw.id}')">
                            📋 Salin
                        </button>
                        <button type="button" class="btn-sm btn-soft-primary" onclick="resetSandiSiswaAdmin('${sw.id}')">
                            🔄 Reset Sandi
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');

    return `
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Daftar Akun Siswa (${siswaList.length} Siswa)</h2>
                    <p>Sinkron langsung dengan <strong>1.1 Data Siswa</strong>. Admin dapat mereset sandi lupa atau menguji Portal Siswa dengan 1 klik.</p>
                </div>
                <input type="text" class="form-control" style="max-width: 260px; padding: 8px 12px; font-size:0.85rem;"
                    placeholder="Cari nama / NISN siswa..."
                    value="${escapeHtml(adminAkunSearch)}"
                    oninput="ubahCariAkunAdmin(this.value)">
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:48px;" class="col-center">No</th>
                            <th style="min-width:200px;">Nama Siswa & NISN</th>
                            <th>Username</th>
                            <th>Password</th>
                            <th style="width:280px;">Aksi Admin</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHTML}
                    </tbody>
                </table>
            </div>
        </section>
    `;
}

function ubahFilterRoleAdmin(role) {
    adminAkunFilterRole = role;
    renderAdminAkunPage();
}

function ubahCariAkunAdmin(val) {
    adminAkunSearch = val;
    renderAdminAkunPage();
}

// =========================================================
// 5. MODAL TAMBAH / EDIT AKUN STAF & GENERATOR KREDENSIAL
// =========================================================
function bukaModalFormAkunStaf(userId = null) {
    const users = initAdminUsersIfEmpty();
    const ex = userId ? users.find(u => u.id === userId) : null;
    const isEdit = Boolean(ex);

    const roleSelectVal = ex
        ? (ex.role === 'guru' ? (ex.subRole === 'Guru Mapel' ? 'guru_mapel' : 'guru_kelas') : ex.role)
        : 'guru_kelas';

    const root = document.getElementById('admin-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalAdmin()">
            <div class="modal-box" style="max-width: 560px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">MANAJEMEN AKUN</span>
                        <h3>${isEdit ? 'Edit Akun Pengguna' : 'Tambah Akun Staf Baru'}</h3>
                        <p>Atur peran, kelas/mapel yang diampu, dan kredensial login.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalAdmin()">✕</button>
                </div>

                <form onsubmit="simpanAkunStafAdmin(event, '${ex ? ex.id : ''}')">
                    <div class="form-grid-2">
                        <div class="form-group">
                            <label for="adm-f-nama">Nama Lengkap (Beserta Gelar) *</label>
                            <input type="text" id="adm-f-nama" class="form-control"
                                placeholder="Contoh: Ibu Husnaini, S.Pd.SD"
                                value="${escapeHtml(ex?.nama || '')}" required>
                        </div>

                        <div class="form-group">
                            <label for="adm-f-jk">Jenis Kelamin</label>
                            <select id="adm-f-jk" class="form-control">
                                <option value="L" ${(ex?.jk || 'L') === 'L' ? 'selected' : ''}>Laki-laki</option>
                                <option value="P" ${ex?.jk === 'P' ? 'selected' : ''}>Perempuan</option>
                            </select>
                        </div>
                    </div>

                    <div class="form-grid-2">
                        <div class="form-group">
                            <label for="adm-f-role">Peran Pengguna *</label>
                            <select id="adm-f-role" class="form-control" onchange="sesuaikanFieldPeranModal()" ${ex?.protected ? 'disabled' : ''}>
                                <option value="guru_kelas" ${roleSelectVal === 'guru_kelas' ? 'selected' : ''}>Guru Kelas (SD)</option>
                                <option value="guru_mapel" ${roleSelectVal === 'guru_mapel' ? 'selected' : ''}>Guru Mata Pelajaran</option>
                                <option value="kepsek" ${roleSelectVal === 'kepsek' ? 'selected' : ''}>Kepala Sekolah</option>
                                <option value="admin" ${roleSelectVal === 'admin' ? 'selected' : ''}>Administrator</option>
                            </select>
                        </div>

                        <div class="form-group" id="adm-wrap-kelas">
                            <label for="adm-f-kelas">Kelas Diampu</label>
                            <select id="adm-f-kelas" class="form-control">
                                ${['I', 'II', 'III', 'IV', 'V', 'VI', 'Kelas I–VI'].map(k => `
                                    <option value="${k}" ${(ex?.kelasDiampu || 'IV') === k ? 'selected' : ''}>${k.startsWith('Kelas') ? k : 'Kelas ' + k}</option>
                                `).join('')}
                            </select>
                        </div>
                    </div>

                    <div class="form-group" id="adm-wrap-mapel" style="${roleSelectVal === 'guru_mapel' ? '' : 'display:none;'}">
                        <label for="adm-f-mapel">Mata Pelajaran yang Diampu</label>
                        <input type="text" id="adm-f-mapel" class="form-control"
                            placeholder="Contoh: PJOK / Pendidikan Agama Islam / Bahasa Inggris"
                            value="${escapeHtml(ex?.mapelDiampu || '')}">
                    </div>

                    <div class="koku-subpanel" style="padding: 14px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
                            <label class="koku-subpanel-title" style="margin-bottom:0;">Kredensial Login</label>
                            <button type="button" class="btn-sm btn-soft-primary" onclick="isiOtomatisKredensialForm()">
                                🎲 Generate Otomatis
                            </button>
                        </div>
                        <div class="form-grid-2">
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="adm-f-user">Username *</label>
                                <input type="text" id="adm-f-user" class="form-control"
                                    placeholder="tanpa spasi"
                                    value="${escapeHtml(ex?.username || '')}" required>
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="adm-f-pass">Password *</label>
                                <input type="text" id="adm-f-pass" class="form-control"
                                    placeholder="minimal 5 karakter"
                                    value="${escapeHtml(ex?.password || '')}" required>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalAdmin()">Batal</button>
                        <button type="submit" class="btn btn-primary">✓ ${isEdit ? 'Simpan Perubahan' : 'Buat Akun'}</button>
                    </div>
                </form>
            </div>
        </div>
    `;

    sesuaikanFieldPeranModal();
}

function sesuaikanFieldPeranModal() {
    const val = document.getElementById('adm-f-role')?.value || 'guru_kelas';
    const wrapKelas = document.getElementById('adm-wrap-kelas');
    const wrapMapel = document.getElementById('adm-wrap-mapel');
    if (wrapKelas) wrapKelas.style.display = (val === 'guru_kelas' || val === 'guru_mapel') ? '' : 'none';
    if (wrapMapel) wrapMapel.style.display = val === 'guru_mapel' ? '' : 'none';
}

function isiOtomatisKredensialForm() {
    const nama = document.getElementById('adm-f-nama')?.value || '';
    const roleVal = document.getElementById('adm-f-role')?.value || 'guru';
    const uEl = document.getElementById('adm-f-user');
    const pEl = document.getElementById('adm-f-pass');
    if (uEl) uEl.value = buatUsernameOtomatis(nama, roleVal.split('_')[0]);
    if (pEl) pEl.value = buatPasswordOtomatis(8);
}

function simpanAkunStafAdmin(event, editId) {
    event.preventDefault();
    const users = initAdminUsersIfEmpty();

    const nama = (document.getElementById('adm-f-nama')?.value || '').trim();
    const jk = document.getElementById('adm-f-jk')?.value || 'L';
    const roleSel = document.getElementById('adm-f-role')?.value || 'guru_kelas';
    const kelasDiampu = document.getElementById('adm-f-kelas')?.value || 'IV';
    const mapelDiampu = (document.getElementById('adm-f-mapel')?.value || '').trim();
    const username = (document.getElementById('adm-f-user')?.value || '').trim().toLowerCase().replace(/\s+/g, '');
    const password = (document.getElementById('adm-f-pass')?.value || '').trim();

    if (!nama || !username || !password) {
        showToast('Nama, username, dan password wajib diisi.', 'warning');
        return;
    }

    const duplikat = users.some(u => u.username.toLowerCase() === username && u.id !== editId);
    if (duplikat) {
        showToast(`Username "${username}" sudah digunakan akun lain.`, 'error');
        return;
    }

    let role = 'guru';
    let subRole = 'Guru Kelas';
    if (roleSel === 'admin') { role = 'admin'; subRole = 'Administrator'; }
    else if (roleSel === 'kepsek') { role = 'kepsek'; subRole = 'Kepala Sekolah'; }
    else if (roleSel === 'guru_mapel') { role = 'guru'; subRole = 'Guru Mapel'; }

    const now = new Date().toISOString();

    if (editId) {
        const idx = users.findIndex(u => u.id === editId);
        if (idx !== -1) {
            const lama = users[idx];
            users[idx] = {
                ...lama,
                nama,
                jk,
                role: lama.protected ? 'admin' : role,
                subRole: lama.protected ? 'Administrator' : subRole,
                kelasDiampu: role === 'guru' ? kelasDiampu : (role === 'kepsek' ? 'Semua Kelas' : '-'),
                mapelDiampu: subRole === 'Guru Mapel' ? (mapelDiampu || 'Mata Pelajaran') : '-',
                username,
                password,
                updatedAt: now
            };
            EduDB.set('admin_users', users);
            catatLogAktivitasAdmin('Edit Akun', 'Manajemen Akun', `Memperbarui akun ${nama} (${username})`);
            tutupModalAdmin();
            showToast(`✓ Akun "${nama}" berhasil diperbarui.`, 'success');
            renderAdminAkunPage();
        }
    } else {
        const baru = {
            id: 'usr_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
            nama,
            jk,
            role,
            subRole,
            kelasDiampu: role === 'guru' ? kelasDiampu : (role === 'kepsek' ? 'Semua Kelas' : '-'),
            mapelDiampu: subRole === 'Guru Mapel' ? (mapelDiampu || 'Mata Pelajaran') : '-',
            sekolah: getAdminSettingsRingkas().namaSekolah,
            username,
            password,
            status: 'aktif',
            protected: false,
            createdAt: now,
            updatedAt: now
        };
        users.push(baru);
        EduDB.set('admin_users', users);
        catatLogAktivitasAdmin('Tambah Akun Baru', 'Manajemen Akun', `Membuat akun ${subRole}: ${nama} (${username})`);
        tutupModalAdmin();
        showToast(`✓ Akun "${nama}" berhasil dibuat!`, 'success');
        renderAdminAkunPage();
        bukaModalKredensialUser('staf', baru.id);
    }
}

function toggleStatusAkunStaf(userId) {
    const users = initAdminUsersIfEmpty();
    const idx = users.findIndex(u => u.id === userId);
    if (idx === -1 || users[idx].protected) return;

    const statusBaru = users[idx].status === 'aktif' ? 'nonaktif' : 'aktif';
    users[idx].status = statusBaru;
    users[idx].updatedAt = new Date().toISOString();
    EduDB.set('admin_users', users);

    catatLogAktivitasAdmin(
        statusBaru === 'aktif' ? 'Aktifkan Akun' : 'Bekukan Akun',
        'Manajemen Akun',
        `${users[idx].nama} (${users[idx].username}) → ${statusBaru}`
    );
    showToast(`Akun "${users[idx].nama}" sekarang berstatus ${statusBaru.toUpperCase()}.`, 'info');
    renderAdminAkunPage();
}

function hapusAkunStaf(userId) {
    const users = initAdminUsersIfEmpty();
    const target = users.find(u => u.id === userId);
    if (!target || target.protected) return;

    if (!confirm(`Hapus permanen akun "${target.nama}" (${target.username})?`)) return;

    EduDB.set('admin_users', users.filter(u => u.id !== userId));
    catatLogAktivitasAdmin('Hapus Akun', 'Manajemen Akun', `Menghapus akun ${target.nama} (${target.username})`);
    showToast(`Akun "${target.nama}" berhasil dihapus.`, 'info');
    renderAdminAkunPage();
}

// Persetujuan / Penolakan Antrean Pendaftaran Guru
function setujuiPendaftaranGuru(userId) {
    const users = initAdminUsersIfEmpty();
    const idx = users.findIndex(u => u.id === userId);
    if (idx === -1) return;

    const u = users[idx];
    let username = buatUsernameOtomatis(u.nama, 'guru');
    while (users.some(x => x.username.toLowerCase() === username.toLowerCase())) {
        username = buatUsernameOtomatis(u.nama, 'guru');
    }

    u.username = username;
    u.password = buatPasswordOtomatis(8);
    u.status = 'aktif';
    u.updatedAt = new Date().toISOString();

    EduDB.set('admin_users', users);
    catatLogAktivitasAdmin('Setujui Pendaftaran Guru', 'Manajemen Akun', `Menyetujui ${u.nama} → user: ${u.username}`);

    showToast(`✓ Pendaftaran "${u.nama}" disetujui & kredensial berhasil dibuat!`, 'success');
    adminAkunTab = 'staf';
    renderAdminAkunPage();
    bukaModalKredensialUser('staf', u.id);
}

function tolakPendaftaranGuru(userId) {
    const users = initAdminUsersIfEmpty();
    const target = users.find(u => u.id === userId);
    if (!target) return;
    if (!confirm(`Tolak dan hapus pengajuan pendaftaran atas nama "${target.nama}"?`)) return;

    EduDB.set('admin_users', users.filter(u => u.id !== userId));
    catatLogAktivitasAdmin('Tolak Pendaftaran Guru', 'Manajemen Akun', `Menolak pengajuan ${target.nama}`);
    showToast(`Pengajuan "${target.nama}" ditolak.`, 'info');
    renderAdminAkunPage();
}

function resetSandiSiswaAdmin(siswaId) {
    const daftarSiswa = EduDB.get('siswa', []);
    const idx = daftarSiswa.findIndex(s => s.id === siswaId);
    if (idx === -1) return;

    const sw = daftarSiswa[idx];
    if (!confirm(`Reset password login siswa "${sw.nama}"?`)) return;

    if (!sw.username) {
        sw.username = buatUsernameOtomatis(sw.nama, 'siswa');
    }
    sw.password = buatPasswordOtomatis(6).toLowerCase();
    EduDB.set('siswa', daftarSiswa);

    catatLogAktivitasAdmin('Reset Sandi Siswa', 'Manajemen Akun', `Mereset sandi siswa ${sw.nama} (${sw.username})`);
    showToast(`✓ Password siswa "${sw.nama}" berhasil direset!`, 'success');
    renderAdminAkunPage();
    bukaModalKredensialUser('siswa', sw.id);
}

// Modal Kartu Kredensial Siap Salin (Untuk Dikirim ke WA Guru/Siswa)
function bukaModalKredensialUser(tipe, id) {
    let u = null;
    if (tipe === 'siswa') {
        const sw = EduDB.get('siswa', []).find(s => s.id === id);
        if (sw) u = { nama: sw.nama, peran: 'Siswa', username: sw.username || '-', password: sw.password || '-' };
    } else {
        const st = initAdminUsersIfEmpty().find(x => x.id === id);
        if (st) u = { nama: st.nama, peran: st.subRole || st.role, username: st.username, password: st.password };
    }
    if (!u) return;

    const teksSalin = `AKUN PORTAL SEKOLAH\nNama: ${u.nama}\nPeran: ${u.peran}\nUsername: ${u.username}\nPassword: ${u.password}`;
    const root = document.getElementById('admin-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalAdmin()">
            <div class="modal-box" style="max-width: 440px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">KARTU KREDENSIAL LOGIN</span>
                        <h3>${escapeHtml(u.nama)}</h3>
                        <p>Peran: <strong>${escapeHtml(u.peran)}</strong></p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalAdmin()">✕</button>
                </div>

                <div class="adm-cred-card">
                    <div class="adm-cred-row">
                        <span>Username</span>
                        <strong>${escapeHtml(u.username)}</strong>
                    </div>
                    <div class="adm-cred-row">
                        <span>Password</span>
                        <strong>${escapeHtml(u.password)}</strong>
                    </div>
                </div>

                <textarea id="adm-copy-cred-txt" style="position:absolute; left:-9999px;">${escapeHtml(teksSalin)}</textarea>

                <div class="modal-actions">
                    <button type="button" class="btn btn-secondary" onclick="tutupModalAdmin()">Tutup</button>
                    <button type="button" class="btn btn-primary" onclick="salinKredensialAdmin()">📋 Salin Kredensial</button>
                </div>
            </div>
        </div>
    `;
}

async function salinKredensialAdmin() {
    const el = document.getElementById('adm-copy-cred-txt');
    if (!el) return;
    try {
        await navigator.clipboard.writeText(el.value);
    } catch (e) {
        el.select();
        document.execCommand('copy');
    }
    showToast('✓ Kredensial berhasil disalin! Siap ditempel ke WhatsApp.', 'success');
}

function tutupModalAdmin() {
    const root = document.getElementById('admin-modal-root');
    if (root) root.innerHTML = '';
}

// =========================================================
// 6. FITUR "MASUK SEBAGAI" (USER IMPERSONATION / VIEW AS)
// =========================================================
function masukSebagaiPengguna(tipe, targetId) {
    const adminSess = getSesiAktifAdminSafe();
    if (!adminSess || adminSess.role !== 'admin') {
        showToast('Fitur ini hanya tersedia dari sesi Admin.', 'warning');
        return;
    }

    let newSess = null;
    let targetUrl = '/guru/dashboard';
    let labelTarget = '';

    if (tipe === 'siswa') {
        const sw = EduDB.get('siswa', []).find(s => s.id === targetId);
        if (!sw) return;
        newSess = {
            role: 'siswa',
            siswaId: sw.id,
            nama: sw.nama,
            username: sw.username || sw.nisn || sw.id,
            nisn: sw.nisn || '-',
            impersonatedByAdmin: true
        };
        sessionStorage.setItem('edusmart_portal_siswa_id', sw.id);
        window._portalSiswaAktif = sw;
        targetUrl = '/siswa/dashboard';
        labelTarget = `${sw.nama} (Siswa)`;
    } else {
        const st = initAdminUsersIfEmpty().find(u => u.id === targetId);
        if (!st) return;
        newSess = {
            role: st.role,
            userId: st.id,
            nama: st.nama,
            subRole: st.subRole,
            kelasDiampu: st.kelasDiampu,
            mapelDiampu: st.mapelDiampu,
            username: st.username,
            impersonatedByAdmin: true
        };
        targetUrl = st.role === 'kepsek' ? '/kepsek/dashboard' : '/guru/dashboard';
        labelTarget = `${st.nama} (${st.subRole || st.role})`;
    }

    // Simpan sesi Admin asli agar bisa kembali 1 klik
    sessionStorage.setItem(ADMIN_IMPERSONATE_KEY, JSON.stringify({
        adminSession: adminSess,
        targetLabel: labelTarget
    }));

    catatLogAktivitasAdmin('Masuk Sebagai (Impersonate)', 'Keamanan & Akses', `Admin mempratinjau akun ${labelTarget}`, adminSess);
    simpanSesiAplikasiUniversal(newSess);
    renderBannerImpersonasiAdmin();
    showToast(`👁️ Mode Pratinjau Admin aktif sebagai ${labelTarget}`, 'info');
    navigateTo(targetUrl);
}

function renderBannerImpersonasiAdmin() {
    const raw = sessionStorage.getItem(ADMIN_IMPERSONATE_KEY);
    if (!raw) {
        hapusBannerImpersonasiDOM();
        return;
    }

    let info = null;
    try { info = JSON.parse(raw); } catch (e) { hapusBannerImpersonasiDOM(); return; }

    let bar = document.getElementById('admin-impersonate-banner');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'admin-impersonate-banner';
        bar.className = 'adm-impersonate-bar';
        document.body.prepend(bar);
    }

    document.body.classList.add('has-impersonate-bar');
    bar.innerHTML = `
        <div class="adm-imp-inner">
            <span>👁️ <strong>Mode Pratinjau Admin</strong> — Sedang melihat sebagai: <strong>${escapeHtml(info.targetLabel || 'Pengguna')}</strong></span>
            <button type="button" class="adm-imp-back-btn" onclick="kembaliKePanelAdminDariImpersonasi()">
                ← Kembali ke Panel Admin
            </button>
        </div>
    `;
}

function hapusBannerImpersonasiDOM() {
    const bar = document.getElementById('admin-impersonate-banner');
    if (bar) bar.remove();
    document.body.classList.remove('has-impersonate-bar');
}

function kembaliKePanelAdminDariImpersonasi() {
    const raw = sessionStorage.getItem(ADMIN_IMPERSONATE_KEY);
    let adminSess = null;
    try {
        const parsed = JSON.parse(raw || 'null');
        adminSess = parsed?.adminSession || null;
    } catch (e) {}

    sessionStorage.removeItem(ADMIN_IMPERSONATE_KEY);
    sessionStorage.removeItem('edusmart_portal_siswa_id');
    window._portalSiswaAktif = null;
    hapusBannerImpersonasiDOM();

    if (adminSess) {
        simpanSesiAplikasiUniversal(adminSess);
        catatLogAktivitasAdmin('Kembali ke Panel Admin', 'Keamanan & Akses', 'Mengakhiri mode pratinjau pengguna', adminSess);
        showToast('✓ Kembali ke Panel Admin.', 'success');
        navigateTo('/admin/akun');
    } else {
        navigateTo('/');
    }
}

// =========================================================
// 7. AKSES LOGIN ADMIN/STAF & DAFTAR MANDIRI DI HALAMAN LOGIN
// =========================================================
function pasangTombolAdminPadaLogin() {
    initAdminUsersIfEmpty();
    hapusBannerImpersonasiDOM();
    if (typeof hapusBroadcastBannerDOM === 'function') hapusBroadcastBannerDOM();

    // Hapus jika sudah ada agar tidak dobel
    document.getElementById('adm-login-ext-bar')?.remove();
    document.getElementById('adm-login-modal-root')?.remove();

    const targetHost = document.querySelector('.login-card') || document.querySelector('.login-box') || document.getElementById('app');
    if (!targetHost) return;

    const bar = document.createElement('div');
    bar.id = 'adm-login-ext-bar';
    bar.className = 'adm-login-ext-bar';
    bar.innerHTML = `
        <div class="adm-login-divider"><span>Akses Administrator</span></div>
        <div class="adm-login-ext-btns" style="grid-template-columns: 1fr;">
            <button type="button" class="adm-ext-btn adm-ext-dark" onclick="bukaModalLoginAdminDanStaf()">
                🛡️ Login Admin / Akun Staf
            </button>
        </div>
    `;
    targetHost.appendChild(bar);

    const modalRoot = document.createElement('div');
    modalRoot.id = 'adm-login-modal-root';
    document.getElementById('app')?.appendChild(modalRoot);
}

function tutupModalLoginExt() {
    const r = document.getElementById('adm-login-modal-root');
    if (r) r.innerHTML = '';
}

function bukaModalLoginAdminDanStaf() {
    const root = document.getElementById('adm-login-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalLoginExt()">
            <div class="modal-box" style="max-width: 430px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#e2e8f0; color:#0f172a;">OTENTIKASI TERPUSAT</span>
                        <h3>🛡️ Login Admin / Akun Staf</h3>
                        <p>Mendukung akun Admin, Kepala Sekolah, Guru Kelas, dan Guru Mapel yang dikelola di Panel Admin.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalLoginExt()">✕</button>
                </div>

                <form onsubmit="prosesLoginAdminDanStaf(event)">
                    <div class="form-group">
                        <label for="adm-in-user">Username</label>
                        <input type="text" id="adm-in-user" class="form-control" placeholder="Contoh: admin" required autofocus>
                    </div>
                    <div class="form-group">
                        <label for="adm-in-pass">Password</label>
                        <input type="password" id="adm-in-pass" class="form-control" placeholder="Masukkan password" required>
                    </div>

                    <div class="adm-login-hint">
                        Default Admin awal: <code>admin</code> / <code>admin123</code> (dapat diubah di Manajemen Akun).
                    </div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalLoginExt()">Batal</button>
                        <button type="submit" class="btn btn-primary">Masuk Sekarang →</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function prosesLoginAdminDanStaf(event) {
    event.preventDefault();
    const users = initAdminUsersIfEmpty();
    const uname = (document.getElementById('adm-in-user')?.value || '').trim().toLowerCase();
    const pass = (document.getElementById('adm-in-pass')?.value || '').trim();

    const found = users.find(u => u.username.toLowerCase() === uname && u.password === pass);
    if (!found) {
        showToast('Username atau password tidak cocok.', 'error');
        return;
    }

    if (found.status === 'pending') {
        showToast('Akun Anda masih menunggu persetujuan Admin.', 'warning');
        return;
    }
    if (found.status === 'nonaktif') {
        showToast('Akun ini sedang dinonaktifkan oleh Admin.', 'error');
        return;
    }

    // Cek Mode Maintenance (hanya Admin yang boleh masuk jika aktif)
    const cfg = getAdminSettingsRingkas();
    if (cfg.maintenance && found.role !== 'admin') {
        showToast('Website sedang dalam Mode Maintenance. Hanya Admin yang dapat masuk saat ini.', 'warning');
        return;
    }

    const sessObj = {
        role: found.role,
        userId: found.id,
        nama: found.nama,
        subRole: found.subRole,
        kelasDiampu: found.kelasDiampu,
        mapelDiampu: found.mapelDiampu,
        username: found.username
    };

    simpanSesiAplikasiUniversal(sessObj);
    catatLogAktivitasAdmin('Login Berhasil', 'Autentikasi', `${found.nama} masuk sebagai ${found.subRole || found.role}`, sessObj);
    tutupModalLoginExt();
    showToast(`Selamat datang, ${found.nama}!`, 'success');

    if (found.role === 'admin') navigateTo('/admin/dashboard');
    else if (found.role === 'kepsek') navigateTo('/kepsek/dashboard');
    else navigateTo('/guru/dashboard');
}

function bukaModalDaftarGuruMandiri() {
    const root = document.getElementById('adm-login-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalLoginExt()">
            <div class="modal-box" style="max-width: 500px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">PENDAFTARAN GURU BARU</span>
                        <h3>📝 Daftar Akun Guru Mandiri</h3>
                        <p>Isi data di bawah. Setelah disetujui Admin, Anda akan mendapatkan Username & Password login.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalLoginExt()">✕</button>
                </div>

                <form onsubmit="simpanDaftarGuruMandiri(event)">
                    <div class="form-group">
                        <label for="reg-nama">Nama Lengkap (Beserta Gelar) *</label>
                        <input type="text" id="reg-nama" class="form-control" placeholder="Contoh: Ibu Kamariah, S.Pd" required>
                    </div>

                    <div class="form-grid-2">
                        <div class="form-group">
                            <label for="reg-jk">Jenis Kelamin *</label>
                            <select id="reg-jk" class="form-control">
                                <option value="L">Laki-laki</option>
                                <option value="P">Perempuan</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="reg-jenis">Jenis Guru *</label>
                            <select id="reg-jenis" class="form-control" onchange="toggleRegMapelField()">
                                <option value="Guru Kelas">Guru Kelas</option>
                                <option value="Guru Mapel">Guru Mata Pelajaran</option>
                            </select>
                        </div>
                    </div>

                    <div class="form-grid-2">
                        <div class="form-group">
                            <label for="reg-kelas">Kelas yang Diampu *</label>
                            <select id="reg-kelas" class="form-control">
                                ${['I', 'II', 'III', 'IV', 'V', 'VI', 'Kelas I–VI'].map(k => `
                                    <option value="${k}">${k.startsWith('Kelas') ? k : 'Kelas ' + k}</option>
                                `).join('')}
                            </select>
                        </div>

                        <div class="form-group" id="reg-mapel-wrap" style="display:none;">
                            <label for="reg-mapel">Mata Pelajaran *</label>
                            <input type="text" id="reg-mapel" class="form-control" placeholder="Contoh: PJOK / PAI">
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="reg-sekolah">Nama Sekolah</label>
                        <input type="text" id="reg-sekolah" class="form-control"
                            value="${escapeHtml(getAdminSettingsRingkas().namaSekolah)}">
                    </div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalLoginExt()">Batal</button>
                        <button type="submit" class="btn btn-primary">Kirim Pengajuan ke Admin →</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function toggleRegMapelField() {
    const jenis = document.getElementById('reg-jenis')?.value;
    const wrap = document.getElementById('reg-mapel-wrap');
    if (wrap) wrap.style.display = jenis === 'Guru Mapel' ? '' : 'none';
}

function simpanDaftarGuruMandiri(event) {
    event.preventDefault();
    const users = initAdminUsersIfEmpty();
    const nama = (document.getElementById('reg-nama')?.value || '').trim();
    const jk = document.getElementById('reg-jk')?.value || 'L';
    const subRole = document.getElementById('reg-jenis')?.value || 'Guru Kelas';
    const kelasDiampu = document.getElementById('reg-kelas')?.value || 'IV';
    const mapelDiampu = (document.getElementById('reg-mapel')?.value || '').trim();
    const sekolah = (document.getElementById('reg-sekolah')?.value || '').trim();

    if (!nama) {
        showToast('Nama lengkap wajib diisi.', 'warning');
        return;
    }
    if (subRole === 'Guru Mapel' && !mapelDiampu) {
        showToast('Isi mata pelajaran yang Anda ampu.', 'warning');
        return;
    }

    const now = new Date().toISOString();
    users.push({
        id: 'usr_reg_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        nama,
        jk,
        role: 'guru',
        subRole,
        kelasDiampu,
        mapelDiampu: subRole === 'Guru Mapel' ? mapelDiampu : '-',
        sekolah,
        username: '',
        password: '',
        status: 'pending',
        protected: false,
        createdAt: now,
        updatedAt: now
    });

    EduDB.set('admin_users', users);
    catatLogAktivitasAdmin('Pengajuan Daftar Guru', 'Manajemen Akun', `${nama} mendaftar sebagai ${subRole}`, { nama, role: 'pendaftar' });
    tutupModalLoginExt();
    showToast('✓ Pendaftaran terkirim! Hubungi Admin sekolah untuk persetujuan dan mendapatkan kredensial login.', 'success');
}

// Placeholder bersih untuk sub-halaman Tahap 24 & 25
function renderAdminTahapBerikutnya(judul, tahapKe, activeNav) {
    renderAdminLayout({
        activeNav,
        title: judul,
        subtitle: `Modul ini akan diaktifkan pada Tahap ${tahapKe}.`,
        content: `
            <section class="empty-page-card">
                <div class="empty-icon">🛠️</div>
                <h2>${escapeHtml(judul)}</h2>
                <p>Struktur navigasi sudah siap. Modul ini akan kita aktifkan lengkap pada <strong>Tahap ${tahapKe}</strong>.</p>
                <button type="button" class="btn btn-primary" onclick="navigateTo('/admin/dashboard')">
                    ← Kembali ke Dasbor Admin
                </button>
            </section>
        `
    });
}