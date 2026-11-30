/* =========================================================
   TAHAP 2: KERANGKA LAYOUT GURU & HALAMAN HUB MENU UTAMA
   ========================================================= */

// 1. KERANGKA UTAMA HALAMAN GURU (Topbar Ringkas + Breadcrumb + Konten Halaman)
function renderGuruLayout({ title, subtitle, backUrl = null, backLabel = 'Kembali', breadcrumbs = [], content = '' }) {
    const app = document.getElementById('app');
    const session = EduDB.getSession();

    const breadcrumbHTML = breadcrumbs.length > 0
        ? `
            <nav class="breadcrumb" aria-label="Breadcrumb">
                ${breadcrumbs.map((item, idx) => {
                    const isLast = idx === breadcrumbs.length - 1;
                    if (isLast || !item.url) {
                        return `<span class="breadcrumb-current">${item.label}</span>`;
                    }
                    return `<a href="#${item.url}" class="breadcrumb-link">${item.label}</a><span class="breadcrumb-sep">/</span>`;
                }).join('')}
            </nav>
        `
        : '';

    const backButtonHTML = backUrl
        ? `
            <button type="button" class="btn-back-page" onclick="navigateTo('${backUrl}')">
                ← ${backLabel}
            </button>
        `
        : '';

    app.innerHTML = `
        <div class="portal-shell">
            <!-- Header Atas Ringkas (Tanpa Tab Menu, Fokus Identitas & Aksi Keluar) -->
            <header class="portal-topbar">
                <div class="topbar-inner">
                    <div class="topbar-brand" onclick="navigateTo('/guru/dashboard')" title="Ke Halaman Utama Guru">
                        <div class="topbar-logo">EA</div>
                        <div>
                            <div class="topbar-title">EduAdmin & Asesmen</div>
                            <div class="topbar-sub">Portal Guru Kelas</div>
                        </div>
                    </div>

                    <div class="topbar-user">
                        <div class="user-chip">
                            <span class="user-avatar">${session.name.charAt(0).toUpperCase()}</span>
                            <div class="user-meta">
                                <strong>${session.name}</strong>
                                <span>Guru</span>
                            </div>
                        </div>
                        <button type="button" class="btn-logout" onclick="logout()">Keluar</button>
                    </div>
                </div>
            </header>

            <!-- Konten Utama Halaman -->
            <main class="portal-main">
                <div class="page-head">
                    ${backButtonHTML}
                    ${breadcrumbHTML}
                    <h1 class="page-title">${title}</h1>
                    ${subtitle ? `<p class="page-subtitle">${subtitle}</p>` : ''}
                </div>

                <div class="page-body">
                    ${content}
                </div>
            </main>
        </div>
    `;
}

// 2. HALAMAN UTAMA GURU (#/guru/dashboard)
function renderGuruDashboard() {
    const totalSiswa = EduDB.get('siswa', []).length;
    const totalJadwal = EduDB.get('jadwal', []).length;
    const totalEkskul = EduDB.get('ekskul', []).length;
    const totalPresensi = Object.keys(EduDB.get('presensi', {})).length;

    const content = `
        <!-- Ringkasan Statistik Cepat -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Total Siswa</span>
                <strong class="stat-value">${totalSiswa}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Jadwal Pelajaran</span>
                <strong class="stat-value">${totalJadwal}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Ekstrakurikuler</span>
                <strong class="stat-value">${totalEkskul}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Rekap Presensi</span>
                <strong class="stat-value">${totalPresensi} Hari</strong>
            </div>
        </section>

        <!-- 5 Menu Utama Halaman Guru -->
        <section class="menu-grid">
            <article class="menu-card" onclick="navigateTo('/guru/data-kelas')">
                <div class="menu-card-top">
                    <span class="menu-number">01</span>
                    <span class="menu-badge badge-active">Tersedia</span>
                </div>
                <h3>Data Kelas</h3>
                <p>Kelola data siswa & pembuatan akun, jadwal pelajaran kelas, serta pengaturan ekstrakurikuler.</p>
                <div class="menu-card-foot">Buka Halaman Data Kelas →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/intrakurikuler')">
                <div class="menu-card-top">
                    <span class="menu-number">02</span>
                    <span class="menu-badge badge-active">Tersedia</span>
                </div>
                <h3>Intrakurikuler</h3>
                <p>Presensi harian, rekap presensi, penilaian akademik, penilaian DPL, dan analisis raport.</p>
                <div class="menu-card-foot">Buka Halaman Intrakurikuler →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/kokurikuler')">
                <div class="menu-card-top">
                    <span class="menu-number">03</span>
                    <span class="menu-badge badge-active">Tersedia</span>
                </div>
                <h3>Kokurikuler</h3>
                <p>Perencanaan JP SD, Lintas Disiplin, Gerakan 7KAIH, asesmen formatif/sumatif, dan rapor kokurikuler.</p>
                <div class="menu-card-foot">Buka Halaman Kokurikuler →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/ekstrakurikuler')">
                <div class="menu-card-top">
                    <span class="menu-number">04</span>
                    <span class="menu-badge badge-active">Tersedia</span>
                </div>
                <h3>Ekstrakurikuler</h3>
                <p>Pemetaan anggota, presensi latihan, penilaian adaptif (Pramuka SKU/SKK, Olahraga, Seni), dan rapor ekskul.</p>
                <div class="menu-card-foot">Buka Halaman Ekstrakurikuler →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/asesmen')">
             <div class="menu-card-top">
                 <span class="menu-number">05</span>
                 <span class="menu-badge badge-active">Tersedia</span>
             </div>
             <h3>Asesmen</h3>
             <p>Penyusunan 5 jenis soal (Formatif, Sumatif, SAS), penugasan online ke siswa, pemantauan real-time, dan koreksi manual.</p>
             <div class="menu-card-foot">Buka Halaman Asesmen →</div>
         </article>
        </section>
    `;

    renderGuruLayout({
        title: 'Dashboard Administrasi Guru',
        subtitle: 'Pilih modul di bawah ini untuk berpindah ke halaman pengelolaan masing-masing.',
        breadcrumbs: [{ label: 'Dashboard Guru' }],
        content
    });
}

// 3. HALAMAN MENU 1: DATA KELAS (#/guru/data-kelas)
function renderDataKelasHub() {
    const content = `
        <section class="menu-grid">
            <article class="menu-card" onclick="navigateTo('/guru/data-kelas/siswa')">
                <div class="menu-card-top">
                    <span class="menu-number">1.1</span>
                    <span class="menu-badge badge-active">Aktif</span>
                </div>
                <h3>Data Siswa</h3>
                <p>Tambah siswa baru, hapus data siswa, dan generate username serta kata sandi akun siswa secara otomatis.</p>
                <div class="menu-card-foot">Masuk Halaman Data Siswa →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/data-kelas/jadwal')">
                <div class="menu-card-top">
                    <span class="menu-number">1.2</span>
                    <span class="menu-badge badge-active">Aktif</span>
                </div>
                <h3>Jadwal Pelajaran</h3>
                <p>Tambahkan dan hapus daftar mata pelajaran beserta hari dan jam pelaksanaan di kelas Anda.</p>
                <div class="menu-card-foot">Masuk Halaman Jadwal Pelajaran →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/data-kelas/ekstrakurikuler')">
                <div class="menu-card-top">
                    <span class="menu-number">1.3</span>
                    <span class="menu-badge badge-active">Aktif</span>
                </div>
                <h3>Ekstrakurikuler</h3>
                <p>Tambah, hapus, dan atur jadwal pelaksanaan kegiatan ekstrakurikuler untuk kelas.</p>
                <div class="menu-card-foot">Masuk Halaman Ekstrakurikuler →</div>
            </article>
        </section>
    `;

    renderGuruLayout({
        title: '1. Data Kelas',
        subtitle: 'Kelola seluruh data dasar kelas mulai dari daftar siswa hingga jadwal kegiatan.',
        backUrl: '/guru/dashboard',
        backLabel: 'Kembali ke Dashboard Guru',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Data Kelas' }
        ],
        content
    });
}

// 4. HALAMAN MENU 2: INTRAKURIKULER (#/guru/intrakurikuler)
function renderIntrakurikulerHub() {
    const content = `
        <section class="menu-grid">
            <article class="menu-card" onclick="navigateTo('/guru/intrakurikuler/presensi')">
                <div class="menu-card-top">
                    <span class="menu-number">2.1</span>
                    <span class="menu-badge badge-active">Aktif</span>
                </div>
                <h3>Presensi Harian</h3>
                <p>Catat kehadiran siswa (Hadir, Sakit, Izin, Alpa) dengan penanda warna dan simpan harian.</p>
                <div class="menu-card-foot">Buka Presensi Harian →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/intrakurikuler/rekap-presensi')">
                <div class="menu-card-top">
                    <span class="menu-number">2.2</span>
                    <span class="menu-badge badge-active">Aktif</span>
                </div>
                <h3>Rekap Presensi</h3>
                <p>Lihat seluruh riwayat presensi, pilih tanggal masa lampau, dan kelola penghapusan rekapan.</p>
                <div class="menu-card-foot">Buka Rekap Presensi →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/intrakurikuler/penilaian')">
                <div class="menu-card-top">
                    <span class="menu-number">2.3</span>
                    <span class="menu-badge badge-active">Aktif</span>
                </div>
                <h3>Penilaian Akademik</h3>
                <p>Input nilai asesmen luring lengkap dengan materi, TP, ranah Pengetahuan/Keterampilan, dan bobot skor akhir.</p>
                <div class="menu-card-foot">Buka Penilaian Akademik →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/intrakurikuler/rekap-penilaian')">
                <div class="menu-card-top">
                    <span class="menu-number">2.4</span>
                    <span class="menu-badge badge-active">Aktif</span>
                </div>
                <h3>Rekap Penilaian Akademik</h3>
                <p>Wadah terpadu hasil asesmen website & luring, rekap tanggal masa lampau, dan leger nilai per mapel.</p>
                <div class="menu-card-foot">Buka Rekap Penilaian →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/intrakurikuler/penilaian-dpl')">
                <div class="menu-card-top">
                    <span class="menu-number">2.5</span>
                    <span class="menu-badge badge-active">Aktif</span>
                </div>
                <h3>Penilaian DPL</h3>
                <p>Penilaian 8 Dimensi Profil Lulusan jenjang SD (SK BSKAP 058/H/KR/2025) dengan deskripsi resmi otomatis.</p>
                <div class="menu-card-foot">Buka Penilaian DPL →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/intrakurikuler/rekap-dpl')">
                <div class="menu-card-top">
                    <span class="menu-number">2.6</span>
                    <span class="menu-badge badge-active">Aktif</span>
                </div>
                <h3>Rekap Penilaian DPL</h3>
                <p>Arsip DPL harian & masa lampau, peta warna 8 dimensi kelas, progres siswa, dan narasi raport siap salin.</p>
                <div class="menu-card-foot">Buka Rekap Penilaian DPL →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/intrakurikuler/analisis-raport')">
                <div class="menu-card-top">
                    <span class="menu-number">2.7</span>
                    <span class="menu-badge badge-active">Aktif</span>
                </div>
                <h3>Analisis Raport</h3>
                <p>Pengolahan nilai akhir raport (Formatif/Sumatif/SAS), history penilaian per mapel, deskripsi TP, dan ekspor leger.</p>
                <div class="menu-card-foot">Buka Analisis Raport →</div>
            </article>
        </section>
    `;

    renderGuruLayout({
        title: '2. Intrakurikuler',
        subtitle: 'Pusat pengelolaan presensi harian, rekap kehadiran, penilaian, dan analisis raport.',
        backUrl: '/guru/dashboard',
        backLabel: 'Kembali ke Dashboard Guru',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler' }
        ],
        content
    });
}

// 5. HALAMAN MENU 3 & 4: HALAMAN BELUM TERSEDIA (Kokurikuler & Ekstrakurikuler)
function renderHalamanBelumTersedia(namaMenu, nomorMenu) {
    const content = `
        <section class="empty-page-card">
            <div class="empty-icon">
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="12" y1="8" x2="12" y2="12"></line>
                    <line x1="12" y1="16" x2="12.01" y2="16"></line>
                </svg>
            </div>
            <h2>Halaman belum tersedia</h2>
            <p>
                Modul <strong>${namaMenu}</strong> saat ini belum diaktifkan dan disiapkan untuk pengembangan lanjutan.
            </p>
            <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/dashboard')">
                ← Kembali ke Dashboard Guru
            </button>
        </section>
    `;

    renderGuruLayout({
        title: `${nomorMenu}. ${namaMenu}`,
        subtitle: `Status halaman modul ${namaMenu.toLowerCase()}.`,
        backUrl: '/guru/dashboard',
        backLabel: 'Kembali ke Dashboard Guru',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: namaMenu }
        ],
        content
    });
}

// 6. HALAMAN MENU 5: ASESMEN (#/guru/asesmen)
function renderAsesmenHub() {
    const semuaPaket = EduDB.get('asesmen_paket', []);
    const jumlahFormatif = semuaPaket.filter(p => p.jenis === 'formatif').length;
    const jumlahSumatifLM = semuaPaket.filter(p => p.jenis === 'sumatif' && p.subJenis !== 'SAS').length;
    const jumlahSAS = semuaPaket.filter(p => p.jenis === 'sumatif' && p.subJenis === 'SAS').length;

    const content = `
        <section class="menu-grid">
            <article class="menu-card" onclick="navigateTo('/guru/asesmen/formatif')">
                <div class="menu-card-top">
                    <span class="menu-number">5.1</span>
                    <span class="menu-badge badge-active">Aktif • ${jumlahFormatif} Paket</span>
                </div>
                <h3>Formatif</h3>
                <p>Pilih mata pelajaran dari jadwal kelas, susun soal formatif harian (5 jenis soal + foto), atau buka rekap soal.</p>
                <div class="menu-card-foot">Buka Asesmen Formatif →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/asesmen/sumatif')">
                <div class="menu-card-top">
                    <span class="menu-number">5.2</span>
                    <span class="menu-badge badge-active">Aktif • ${jumlahSumatifLM} Paket</span>
                </div>
                <h3>Sumatif Lingkup Materi</h3>
                <p>Kelola asesmen sumatif per bab/lingkup materi yang tersinkronisasi dengan mata pelajaran di jadwal kelas.</p>
                <div class="menu-card-foot">Buka Sumatif Lingkup Materi →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/asesmen/sas')">
                <div class="menu-card-top">
                    <span class="menu-number">5.3</span>
                    <span class="menu-badge badge-active">Aktif • ${jumlahSAS} Paket</span>
                </div>
                <h3>Sumatif Akhir Semester (SAS)</h3>
                <p>Kelola ujian SAS online per semester, rakit cepat dari bank soal, tugaskan ke Portal Siswa (+ token), dan sinkron ke nilai raport.</p>
                <div class="menu-card-foot">Buka Sumatif Akhir Semester →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/asesmen/rekap')">
                <div class="menu-card-top">
                    <span class="menu-number">5.4</span>
                    <span class="menu-badge badge-active">${semuaPaket.length} Tersimpan</span>
                </div>
                <h3>Rekap Soal Asesmen</h3>
                <p>Lihat seluruh arsip soal Formatif, Sumatif, dan SAS secara ringkas, pratinjau soal, edit, serta pantau sesi ujian.</p>
                <div class="menu-card-foot">Buka Rekap Soal Asesmen →</div>
            </article>
        </section>
    `;

    renderGuruLayout({
        title: '5. Asesmen',
        subtitle: 'Wadah penyusunan, penugasan ke siswa, pemantauan real-time, dan rekapitulasi Formatif, Sumatif, serta SAS.',
        backUrl: '/guru/dashboard',
        backLabel: 'Kembali ke Dashboard Guru',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Asesmen' }
        ],
        content
    });
}

// 7. HALAMAN SEMENTARA UNTUK MODUL TAHAP 3, 4 & 5
function renderModulTahapBerikutnya(judul, tahapKe, backUrl, backLabel, parentLabel) {
    const content = `
        <section class="empty-page-card">
            <div class="empty-icon">
                <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"></path>
                </svg>
            </div>
            <h2>Siap Dipasang di Tahap ${tahapKe}</h2>
            <p>
                Rute halaman <strong>${judul}</strong> sudah aktif dan URL browser sudah berubah otomatis.
                Fitur lengkapnya akan ditambahkan pada <strong>Tahap ${tahapKe}</strong>.
            </p>
            <button type="button" class="btn btn-primary" onclick="navigateTo('${backUrl}')">
                ← ${backLabel}
            </button>
        </section>
    `;

    renderGuruLayout({
        title: judul,
        subtitle: `Halaman aktif — menunggu pemasangan modul Tahap ${tahapKe}.`,
        backUrl,
        backLabel,
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: parentLabel, url: backUrl },
            { label: judul }
        ],
        content
    });
}