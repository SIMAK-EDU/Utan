/* =========================================================
   TAHAP 20: PORTAL SISWA MODERN & COLORFUL + DETAIL PENILAIAN
   + LAKSANAKAN ASESMEN INTERAKTIF (5 JENIS SOAL + SVG + TIMER)
   ========================================================= */

let portalSiswaTabAktif = 'beranda';
let portalFilterMapel = 'semua';
let portalFilterJenis = 'semua';

let examState = null;
let examTimerInterval = null;

// Palet warna ceria untuk garis SVG Matching & kartu jadwal
const WARNA_MATCH_SVG = ['#2563eb', '#16a34a', '#ea580c', '#9333ea', '#e11d48', '#0891b2', '#ca8a04'];
const WARNA_HARI_JADWAL = {
    Senin:  'hari-biru',
    Selasa: 'hari-ungu',
    Rabu:   'hari-hijau',
    Kamis:  'hari-oranye',
    Jumat:  'hari-teal',
    Sabtu:  'hari-pink'
};

// =========================================================
// HELPER SESI SISWA, SAPAAN, & ACAK DETERMINISTIK
// =========================================================
function getSiswaAktifPortal() {
    if (window._portalSiswaAktif) {
        const fresh = EduDB.get('siswa', []).find(s => s.id === window._portalSiswaAktif.id);
        if (fresh) return fresh;
    }

    const daftarSiswa = EduDB.get('siswa', []);
    const cachedId = sessionStorage.getItem('edusmart_portal_siswa_id');
    if (cachedId) {
        const found = daftarSiswa.find(s => s.id === cachedId);
        if (found) return found;
    }

    // Fallback pembacaan sesi login standar
    if (typeof getSession === 'function') {
        const sess = getSession();
        if (sess && sess.siswaId) {
            const found = daftarSiswa.find(s => s.id === sess.siswaId);
            if (found) return found;
        }
    }

    const sessDB = EduDB.get('session', null);
    if (sessDB && sessDB.siswaId) {
        const found = daftarSiswa.find(s => s.id === sessDB.siswaId);
        if (found) return found;
    }

    return null;
}

function hentikanTimerAsesmen() {
    if (examTimerInterval) {
        clearInterval(examTimerInterval);
        examTimerInterval = null;
    }
}

function keluarDariPortalSiswa() {
    hentikanTimerAsesmen();
    window._portalSiswaAktif = null;
    sessionStorage.removeItem('edusmart_portal_siswa_id');

    if (typeof handleLogout === 'function') {
        handleLogout();
    } else if (typeof logout === 'function') {
        logout();
    } else {
        EduDB.set('session', null);
        navigateTo('/');
    }
}

function getSapaanWaktuSiswa() {
    const jam = new Date().getHours();
    if (jam < 11) return 'Selamat Pagi';
    if (jam < 15) return 'Selamat Siang';
    if (jam < 18) return 'Selamat Sore';
    return 'Selamat Malam';
}

function getInisialNama(nama = '') {
    const parts = String(nama).trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'S';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
}

function getNamaHariIniIndo() {
    const hari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    return hari[new Date().getDay()];
}

// Acak konsisten berdasarkan seed (agar urutan opsi tidak berubah saat siswa pindah nomor soal)
function acakDeterministik(list, seedStr) {
    const arr = list.map((item, idx) => ({ item, origIdx: idx }));
    let seed = 0;
    for (let i = 0; i < seedStr.length; i++) {
        seed = ((seed << 5) - seed + seedStr.charCodeAt(i)) | 0;
    }
    const rand = () => {
        seed = (seed * 1664525 + 1013904223) | 0;
        return ((seed >>> 0) % 10000) / 10000;
    };
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        const tmp = arr[i];
        arr[i] = arr[j];
        arr[j] = tmp;
    }
    return arr;
}

// Ambil seluruh riwayat penilaian siswa dari 2.4 (gabungan Luring + Website)
function getRiwayatPenilaianSiswa(siswaId) {
    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const hasil = [];

    semuaPenilaian.forEach(sesi => {
        const rec = (sesi.nilaiSiswa || []).find(n => n.siswaId === siswaId);
        if (!rec) return;
        const adaSkor = rec.skorAkhir !== null && rec.skorAkhir !== undefined && !isNaN(Number(rec.skorAkhir));
        const adaP = rec.nilaiPengetahuan !== null && rec.nilaiPengetahuan !== undefined;
        const adaK = rec.nilaiKeterampilan !== null && rec.nilaiKeterampilan !== undefined;
        if (!adaSkor && !adaP && !adaK) return;

        hasil.push({
            sesi,
            rec,
            skorAkhir: adaSkor ? Number(rec.skorAkhir) : null
        });
    });

    return hasil.sort((a, b) => {
        const cmpTgl = (b.sesi.tanggal || '').localeCompare(a.sesi.tanggal || '');
        if (cmpTgl !== 0) return cmpTgl;
        return (b.sesi.updatedAt || b.sesi.createdAt || '').localeCompare(a.sesi.updatedAt || a.sesi.createdAt || '');
    });
}

// =========================================================
// 1. RENDER PORTAL SISWA MODERN & COLORFUL
// =========================================================
function renderPortalSiswaModern(siswaAktif) {
    hentikanTimerAsesmen();

    const siswa = siswaAktif || getSiswaAktifPortal();
    if (!siswa) {
        showToast('Sesi siswa tidak ditemukan. Silakan login kembali.', 'warning');
        navigateTo('/');
        return;
    }

    window._portalSiswaAktif = siswa;
    sessionStorage.setItem('edusmart_portal_siswa_id', siswa.id);

    const app = document.getElementById('app');
    if (!app) return;

    // 1. Data Asesmen Online (Wajib Kerjakan & Selesai)
    const semuaPaket = EduDB.get('asesmen_paket', []);
    const semuaJawaban = EduDB.get('asesmen_jawaban', {});

    const asesmenWajib = semuaPaket.filter(p => {
        if (p.status !== 'aktif') return false;
        const jwb = semuaJawaban[p.id]?.[siswa.id];
        return !(jwb && jwb.submitted);
    });

    const asesmenSelesai = semuaPaket
        .filter(p => Boolean(semuaJawaban[p.id]?.[siswa.id]?.submitted))
        .map(p => ({ paket: p, jwb: semuaJawaban[p.id][siswa.id] }))
        .sort((a, b) => (b.jwb.submittedAt || '').localeCompare(a.jwb.submittedAt || ''));

    // 2. Data Nilai Akademik (Website + Luring)
    const riwayatNilai = getRiwayatPenilaianSiswa(siswa.id);
    const skorValidList = riwayatNilai.map(r => r.skorAkhir).filter(v => v !== null);
    const rataNilai = skorValidList.length > 0
        ? (skorValidList.reduce((a, b) => a + b, 0) / skorValidList.length).toFixed(1)
        : '—';

    // 3. Data Presensi Pribadi
    const semuaPresensi = EduDB.get('presensi', {});
    const absen = { Hadir: 0, Sakit: 0, Izin: 0, Alpa: 0 };
    Object.values(semuaPresensi).forEach(hari => {
        const match = (hari.records || []).find(r => r.siswaId === siswa.id);
        if (match && absen[match.status] !== undefined) absen[match.status]++;
    });
    const totalHariAbsen = absen.Hadir + absen.Sakit + absen.Izin + absen.Alpa;
    const persenHadir = totalHariAbsen > 0 ? Math.round((absen.Hadir / totalHariAbsen) * 100) : 100;

    // 4. Data Ringkas DPL
    const semuaDpl = EduDB.get('dpl_penilaian', {});
    const ringkasanDpl = typeof hitungRingkasan8DimensiSiswa === 'function'
        ? hitungRingkasan8DimensiSiswa(siswa.id, semuaDpl, 'terbaru')
        : { hasilDimensi: [], anekdotList: [] };
    const dimTerisiCount = ringkasanDpl.hasilDimensi.filter(d => d.terisiCount > 0).length;

    // 5. Banner Notifikasi Wajib Kerjakan (Tampil di Paling Atas Semua Tab!)
    const notifWajibHTML = asesmenWajib.length > 0 ? `
        <section class="sp-urgent-stack">
            ${asesmenWajib.map(p => {
                const isSAS = p.subJenis === 'SAS';
                const labelJenis = p.jenis === 'formatif'
                    ? 'Asesmen Formatif'
                    : (isSAS ? `Sumatif Akhir Semester (SAS) • Semester ${p.semester || '1'}` : 'Asesmen Sumatif');
                const bentukList = typeof getRingkasanBentukSoal === 'function' ? getRingkasanBentukSoal(p.soal || []) : [];
                return `
                    <article class="sp-urgent-card ${isSAS ? 'sp-urgent-sas' : ''}">
                        <div class="sp-urgent-left">
                            <div class="sp-urgent-pill">
                                <span class="sp-pulse-dot"></span>
                                ${isSAS ? '🏆 UJIAN SUMATIF AKHIR SEMESTER (SAS)' : 'WAJIB DIKERJAKAN SEKARANG'}
                            </div>
                            <h2>${escapeHtml(p.judulMateri)}</h2>
                            <p>
                                <strong>${escapeHtml(p.mapel)}</strong> • ${labelJenis} •
                                <strong>${(p.soal || []).length} Soal</strong> • Durasi <strong>${p.durasiMenit || 30} Menit</strong>
                                ${p.tokenSAS ? ' • 🔑 Memerlukan Token' : ''}
                            </p>
                            ${bentukList.length > 0 ? `
                                <div class="sp-urgent-chips">
                                    ${bentukList.map(b => `<span>${escapeHtml(b)}</span>`).join('')}
                                </div>
                            ` : ''}
                        </div>
                        <div class="sp-urgent-action">
                            <button type="button" class="sp-btn-start-exam ${isSAS ? 'btn-start-sas' : ''}" onclick="mulaiAsesmenSiswa('${p.id}')">
                                ${isSAS ? '🏆 Mulai Ujian SAS →' : '🚀 Mulai Kerjakan →'}
                            </button>
                        </div>
                    </article>
                `;
            }).join('')}
        </section>
    ` : '';

    // 6. Konten Tab Aktif
    let tabContentHTML = '';
    if (portalSiswaTabAktif === 'beranda') {
        tabContentHTML = buatTabBerandaSiswa(siswa, asesmenWajib, asesmenSelesai, riwayatNilai, absen, persenHadir);
    } else if (portalSiswaTabAktif === 'nilai') {
        tabContentHTML = buatTabNilaiDetailSiswa(siswa, riwayatNilai);
    } else if (portalSiswaTabAktif === 'dpl') {
        tabContentHTML = buatTabDplKokurikulerSiswa(siswa, ringkasanDpl);
    } else if (portalSiswaTabAktif === 'ekskul') {
        tabContentHTML = buatTabEkskulSiswa(siswa);
    } else if (portalSiswaTabAktif === 'jadwal') {
        tabContentHTML = buatTabJadwalSiswa();
    }

    const kelasInfo = typeof getKokuConfig === 'function' ? `Kelas ${getKokuConfig().kelasSD}` : 'Siswa SD';

    app.innerHTML = `
        <div class="sp-shell">
            <!-- Topbar Portal Siswa -->
            <header class="sp-topbar">
                <div class="sp-topbar-inner">
                    <div class="sp-brand">
                        <span class="sp-brand-logo">🎓</span>
                        <div>
                            <strong>Portal Siswa</strong>
                            <span>${kelasInfo} • Tahun Ajaran ${typeof getKokuConfig === 'function' ? escapeHtml(getKokuConfig().tahunAjaran) : '2026/2027'}</span>
                        </div>
                    </div>

                    <div class="sp-topbar-right">
                        <div class="sp-user-chip">
                            <span class="sp-mini-avatar">${getInisialNama(siswa.nama)}</span>
                            <span class="sp-user-chip-name">${escapeHtml(siswa.nama)}</span>
                        </div>
                        <button type="button" class="sp-logout-btn" onclick="keluarDariPortalSiswa()">
                            Keluar
                        </button>
                    </div>
                </div>
            </header>

            <main class="sp-main">
                <!-- HERO BANNER COLORFUL -->
                <section class="sp-hero">
                    <div class="sp-hero-decor sp-decor-1"></div>
                    <div class="sp-hero-decor sp-decor-2"></div>

                    <div class="sp-hero-content">
                        <div class="sp-hero-profile">
                            <div class="sp-avatar-lg">${getInisialNama(siswa.nama)}</div>
                            <div>
                                <span class="sp-greeting-pill">✨ ${getSapaanWaktuSiswa()} • ${formatTanggalIndo(getTodayDateString())}</span>
                                <h1>Halo, ${escapeHtml(siswa.nama)}!</h1>
                                <p>NISN: <strong>${escapeHtml(siswa.nisn || '-')}</strong> • ${kelasInfo} • Semangat belajar hari ini!</p>
                            </div>
                        </div>

                        <div class="sp-hero-stats">
                            <div class="sp-stat-tile tile-blue" onclick="gantiTabPortalSiswa('nilai')">
                                <span class="sp-tile-icon">⭐</span>
                                <div>
                                    <strong>${rataNilai}</strong>
                                    <span>Rata-rata Nilai</span>
                                </div>
                            </div>
                            <div class="sp-stat-tile tile-green" onclick="gantiTabPortalSiswa('beranda')">
                                <span class="sp-tile-icon">✅</span>
                                <div>
                                    <strong>${persenHadir}%</strong>
                                    <span>Kehadiran</span>
                                </div>
                            </div>
                            <div class="sp-stat-tile tile-orange" onclick="gantiTabPortalSiswa('beranda')">
                                <span class="sp-tile-icon">📝</span>
                                <div>
                                    <strong>${asesmenWajib.length}</strong>
                                    <span>Tugas Aktif</span>
                                </div>
                            </div>
                            <div class="sp-stat-tile tile-purple" onclick="gantiTabPortalSiswa('dpl')">
                                <span class="sp-tile-icon">🧭</span>
                                <div>
                                    <strong>${dimTerisiCount}/8</strong>
                                    <span>Dimensi DPL</span>
                                </div>
                            </div>
                        </div>
                    </div>
                </section>

                <!-- NOTIFIKASI WAJIB KERJAKAN (MUNCUL OTOMATIS JIKA ADA ASESMEN AKTIF) -->
                ${notifWajibHTML}

                <!-- NAVIGASI 5 TAB COLORFUL & RESPONSIF -->
                <nav class="sp-nav-tabs" aria-label="Menu Portal Siswa">
                    <button type="button" class="sp-tab-btn tab-c-blue ${portalSiswaTabAktif === 'beranda' ? 'active' : ''}" onclick="gantiTabPortalSiswa('beranda')">
                        <span>🏠</span> Beranda
                        ${asesmenWajib.length > 0 ? `<em class="sp-tab-badge">${asesmenWajib.length}</em>` : ''}
                    </button>
                    <button type="button" class="sp-tab-btn tab-c-emerald ${portalSiswaTabAktif === 'nilai' ? 'active' : ''}" onclick="gantiTabPortalSiswa('nilai')">
                        <span>📊</span> Nilai & Riwayat
                        <em class="sp-tab-count">${riwayatNilai.length}</em>
                    </button>
                    <button type="button" class="sp-tab-btn tab-c-purple ${portalSiswaTabAktif === 'dpl' ? 'active' : ''}" onclick="gantiTabPortalSiswa('dpl')">
                        <span>🧭</span> DPL & Kokurikuler
                    </button>
                    <button type="button" class="sp-tab-btn tab-c-amber ${portalSiswaTabAktif === 'ekskul' ? 'active' : ''}" onclick="gantiTabPortalSiswa('ekskul')">
                        <span>⛺</span> Ekstrakurikuler
                    </button>
                    <button type="button" class="sp-tab-btn tab-c-cyan ${portalSiswaTabAktif === 'jadwal' ? 'active' : ''}" onclick="gantiTabPortalSiswa('jadwal')">
                        <span>📅</span> Jadwal Kelas
                    </button>
                </nav>

                <!-- KONTEN TAB -->
                <div class="sp-tab-panel">
                    ${tabContentHTML}
                </div>
            </main>

            <!-- Wadah Modal Detail Penilaian & Review Jawaban -->
            <div id="sp-modal-root"></div>
        </div>
    `;
}

function gantiTabPortalSiswa(tabBaru) {
    portalSiswaTabAktif = tabBaru;
    renderPortalSiswaModern(getSiswaAktifPortal());
}

// =========================================================
// TAB 1: BERANDA (ASESMEN ONLINE, NILAI TERBARU & PRESENSI)
// =========================================================
function buatTabBerandaSiswa(siswa, asesmenWajib, asesmenSelesai, riwayatNilai, absen, persenHadir) {
    const nilaiTerbaru = riwayatNilai.slice(0, 4);

    const kartuNilaiTerbaruHTML = nilaiTerbaru.length === 0
        ? `<div class="sp-empty-mini">Belum ada nilai yang diinput guru. Nilai ulangan, tugas, maupun asesmen online akan otomatis muncul di sini.</div>`
        : `
            <div class="sp-recent-grid">
                ${nilaiTerbaru.map(({ sesi, rec, skorAkhir }) => {
                    const kktp = Number(sesi.kktp) || 75;
                    const tuntas = skorAkhir !== null && skorAkhir >= kktp;
                    return `
                        <article class="sp-grade-mini-card" onclick="bukaModalDetailNilaiSiswa('${sesi.id}')">
                            <div class="sp-gmc-top">
                                <span class="day-badge">${escapeHtml(sesi.mapel)}</span>
                                <span class="sp-date-tag">📅 ${formatTanggalIndo(sesi.tanggal)}</span>
                            </div>
                            <h3>${escapeHtml(sesi.judulMateri)}</h3>
                            <div class="sp-gmc-foot">
                                <span class="source-pill ${sesi.sumber === 'website' ? 'source-web' : 'source-luring'}">
                                    ${sesi.sumber === 'website' ? '🌐 Online' : '📝 Luring'} • ${escapeHtml(sesi.jenis)}
                                </span>
                                <span class="sp-score-circle ${tuntas ? 'sc-ok' : 'sc-low'}">
                                    ${skorAkhir !== null ? skorAkhir : '—'}
                                </span>
                            </div>
                        </article>
                    `;
                }).join('')}
            </div>
        `;

    const riwayatAsesmenOnlineHTML = asesmenSelesai.length === 0
        ? `<div class="sp-empty-mini">Belum ada asesmen online yang kamu selesaikan.</div>`
        : `
            <div class="sp-online-list">
                ${asesmenSelesai.map(({ paket, jwb }) => `
                    <div class="sp-online-row">
                        <div>
                            <div class="sesi-badges-row" style="margin-bottom:4px;">
                                <span class="day-badge">${escapeHtml(paket.mapel)}</span>
                                <span class="jenis-pill ${paket.jenis === 'formatif' ? 'jenis-formatif' : 'jenis-sumatif'}" style="margin-bottom:0;">
                                    ${paket.jenis === 'formatif' ? 'Formatif' : (paket.subJenis === 'SAS' ? 'SAS' : 'Sumatif')}
                                </span>
                                ${jwb.perluKoreksiUraian
                                    ? `<span class="ek-sifat-tag sifat-wajib">⏳ Menunggu Koreksi Uraian</span>`
                                    : `<span class="saved-mini-tag">✓ Nilai Final</span>`}
                            </div>
                            <strong>${escapeHtml(paket.judulMateri)}</strong>
                            <div class="siswa-cell-sub">Dikumpulkan: ${formatTanggalIndo((jwb.submittedAt || '').slice(0, 10))} ${formatJamSimpan(jwb.submittedAt) ? 'pukul ' + formatJamSimpan(jwb.submittedAt) : ''}</div>
                        </div>

                        <div class="sp-online-right">
                            <span class="sp-score-circle ${(jwb.nilaiAkhir ?? 0) >= 75 ? 'sc-ok' : 'sc-low'}">
                                ${Math.round(jwb.nilaiAkhir ?? 0)}
                            </span>
                            <button type="button" class="btn-sm btn-soft-primary" onclick="bukaModalReviewAsesmenSiswa('${paket.id}')">
                                Lihat Hasil
                            </button>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;

    return `
        <!-- Penilaian Terbaru dari Guru -->
        <section class="panel-card sp-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>⭐ Penilaian Terbaru dari Guru</h2>
                    <p>Klik salah satu kartu nilai untuk melihat tanggal lengkap, tujuan pembelajaran, dan catatan guru.</p>
                </div>
                <button type="button" class="btn btn-secondary" onclick="gantiTabPortalSiswa('nilai')">
                    Lihat Semua Nilai (${riwayatNilai.length}) →
                </button>
            </div>
            ${kartuNilaiTerbaruHTML}
        </section>

        <!-- Riwayat Asesmen Online -->
        <section class="panel-card sp-card">
            <div class="panel-header">
                <h2>💻 Riwayat Asesmen Online Saya</h2>
                <p>Daftar asesmen yang telah kamu kerjakan langsung melalui website.</p>
            </div>
            ${asesmenWajib.length === 0 ? `<div class="sp-calm-info">✨ Tidak ada asesmen online yang tertunda saat ini. Kerja bagus!</div>` : ''}
            ${riwayatAsesmenOnlineHTML}
        </section>

        <!-- Rekap Kehadiran Pribadi -->
        <section class="panel-card sp-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>✅ Rekap Kehadiran Saya</h2>
                    <p>Tingkat kehadiran di kelas: <strong>${persenHadir}%</strong>.</p>
                </div>
            </div>
            <div class="presensi-summary-grid" style="margin-bottom: 0;">
                <div class="summary-card st-hadir"><span>Hadir</span><strong>${absen.Hadir}</strong></div>
                <div class="summary-card st-sakit"><span>Sakit</span><strong>${absen.Sakit}</strong></div>
                <div class="summary-card st-izin"><span>Izin</span><strong>${absen.Izin}</strong></div>
                <div class="summary-card st-alpa"><span>Alpa</span><strong>${absen.Alpa}</strong></div>
            </div>
        </section>
    `;
}

// =========================================================
// TAB 2: NILAI & RIWAYAT DETAIL PER TANGGAL
// =========================================================
function buatTabNilaiDetailSiswa(siswa, riwayatNilai) {
    const mapelUnik = [...new Set(riwayatNilai.map(r => r.sesi.mapel).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));

    // Rata-rata per mata pelajaran
    const rataMapelCardsHTML = mapelUnik.length === 0
        ? ''
        : `
            <div class="sp-mapel-avg-grid">
                ${mapelUnik.map((m, i) => {
                    const list = riwayatNilai.filter(r => r.sesi.mapel === m && r.skorAkhir !== null);
                    const avg = list.length > 0
                        ? (list.reduce((s, x) => s + x.skorAkhir, 0) / list.length).toFixed(1)
                        : '—';
                    const colorCls = ['mc-blue', 'mc-green', 'mc-purple', 'mc-orange', 'mc-cyan', 'mc-pink'][i % 6];
                    return `
                        <button type="button"
                            class="sp-mapel-avg-card ${colorCls} ${portalFilterMapel === m ? 'active' : ''}"
                            onclick="terapkanFilterNilaiSiswa('${encParam(m)}', '${encParam(portalFilterJenis)}')">
                            <span class="sp-mac-name">${escapeHtml(m)}</span>
                            <strong>${avg}</strong>
                            <small>${list.length} penilaian</small>
                        </button>
                    `;
                }).join('')}
            </div>
        `;

    // Terapkan filter
    const tersaring = riwayatNilai
        .filter(r => portalFilterMapel === 'semua' || r.sesi.mapel === portalFilterMapel)
        .filter(r => portalFilterJenis === 'semua' || r.sesi.jenis === portalFilterJenis);

    const daftarKartuHTML = tersaring.length === 0
        ? `
            <div class="sp-empty-mini">
                Belum ada data penilaian pada filter ini.
                ${portalFilterMapel !== 'semua' || portalFilterJenis !== 'semua'
                    ? `<div style="margin-top:10px;"><button type="button" class="btn-sm btn-soft-primary" onclick="terapkanFilterNilaiSiswa('semua','semua')">Tampilkan Semua Nilai</button></div>`
                    : ''}
            </div>
        `
        : `
            <div class="sp-timeline-stack">
                ${tersaring.map(({ sesi, rec, skorAkhir }) => {
                    const kktp = Number(sesi.kktp) || 75;
                    const tuntas = skorAkhir !== null && skorAkhir >= kktp;
                    const isWeb = sesi.sumber === 'website';
                    const aktifP = Boolean(sesi.pengetahuan?.aktif);
                    const aktifK = Boolean(sesi.keterampilan?.aktif);

                    return `
                        <article class="sp-grade-detail-card" onclick="bukaModalDetailNilaiSiswa('${sesi.id}')">
                            <div class="sp-gdc-date-col">
                                <span class="sp-gdc-day">${(sesi.tanggal || '').slice(8, 10) || '--'}</span>
                                <span class="sp-gdc-month">${formatTanggalIndo(sesi.tanggal).split(' ').slice(1, 3).join(' ')}</span>
                                <span class="sp-gdc-year">${(sesi.tanggal || '').slice(0, 4)}</span>
                            </div>

                            <div class="sp-gdc-body">
                                <div class="sesi-badges-row" style="margin-bottom: 5px;">
                                    <span class="day-badge">${escapeHtml(sesi.mapel)}</span>
                                    <span class="jenis-pill ${sesi.jenis === 'Formatif' ? 'jenis-formatif' : 'jenis-sumatif'}" style="margin-bottom:0;">
                                        ${escapeHtml(sesi.jenis)}
                                    </span>
                                    <span class="source-pill ${isWeb ? 'source-web' : 'source-luring'}">
                                        ${isWeb ? '🌐 Website' : '📝 Luring'}
                                    </span>
                                </div>

                                <h3>${escapeHtml(sesi.judulMateri)}</h3>

                                <div class="sp-gdc-subscores">
                                    ${aktifP ? `<span>Pengetahuan: <strong>${rec.nilaiPengetahuan ?? '—'}</strong></span>` : ''}
                                    ${aktifK ? `<span>Keterampilan: <strong>${rec.nilaiKeterampilan ?? '—'}</strong></span>` : ''}
                                    ${rec.catatan ? `<span class="sp-gdc-note">💬 ${escapeHtml(rec.catatan)}</span>` : ''}
                                </div>
                            </div>

                            <div class="sp-gdc-score-col">
                                <div class="sp-score-big ${tuntas ? 'sc-ok' : 'sc-low'}">
                                    <strong>${skorAkhir !== null ? skorAkhir : '—'}</strong>
                                    <span>${skorAkhir === null ? 'Proses' : (tuntas ? 'Tuntas' : 'Bimbingan')}</span>
                                </div>
                                <span class="sp-detail-cta">Detail →</span>
                            </div>
                        </article>
                    `;
                }).join('')}
            </div>
        `;

    return `
        <section class="panel-card sp-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>📊 Riwayat Lengkap Penilaian Guru (${riwayatNilai.length} Penilaian)</h2>
                    <p>Semua nilai dari asesmen online maupun penilaian luring tercatat lengkap dengan tanggalnya. Klik kartu nilai untuk melihat rincian.</p>
                </div>
                ${portalFilterMapel !== 'semua' || portalFilterJenis !== 'semua' ? `
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="terapkanFilterNilaiSiswa('semua','semua')">
                        Reset Filter
                    </button>
                ` : ''}
            </div>

            ${rataMapelCardsHTML}

            <div class="rekap-toolbar-filter" style="margin-top: 16px;">
                <div class="filter-bar" style="margin-bottom: 0;">
                    <button type="button" class="filter-chip ${portalFilterJenis === 'semua' ? 'active' : ''}" onclick="terapkanFilterNilaiSiswa('${encParam(portalFilterMapel)}', 'semua')">Semua Jenis</button>
                    <button type="button" class="filter-chip ${portalFilterJenis === 'Formatif' ? 'active' : ''}" onclick="terapkanFilterNilaiSiswa('${encParam(portalFilterMapel)}', 'Formatif')">Formatif</button>
                    <button type="button" class="filter-chip ${portalFilterJenis === 'Sumatif Lingkup Materi' ? 'active' : ''}" onclick="terapkanFilterNilaiSiswa('${encParam(portalFilterMapel)}', '${encParam('Sumatif Lingkup Materi')}')">Sumatif</button>
                    <button type="button" class="filter-chip ${portalFilterJenis === 'Sumatif Akhir Semester (SAS)' ? 'active' : ''}" onclick="terapkanFilterNilaiSiswa('${encParam(portalFilterMapel)}', '${encParam('Sumatif Akhir Semester (SAS)')}')">SAS</button>
                </div>

                <div class="rekap-mapel-select">
                    <select class="form-control" onchange="terapkanFilterNilaiSiswa(encodeURIComponent(this.value), '${encParam(portalFilterJenis)}')">
                        <option value="semua" ${portalFilterMapel === 'semua' ? 'selected' : ''}>Semua Mata Pelajaran</option>
                        ${mapelUnik.map(m => `<option value="${escapeHtml(m)}" ${portalFilterMapel === m ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
                    </select>
                </div>
            </div>

            ${daftarKartuHTML}
        </section>
    `;
}

function terapkanFilterNilaiSiswa(encodedMapel, encodedJenis) {
    portalFilterMapel = decodeURIComponent(encodedMapel || 'semua');
    portalFilterJenis = decodeURIComponent(encodedJenis || 'semua');
    renderPortalSiswaModern(getSiswaAktifPortal());
}

// MODAL DETAIL PENILAIAN (TANGGAL, TP, PENGETAHUAN, KETERAMPILAN, CATATAN GURU)
function bukaModalDetailNilaiSiswa(penilaianId) {
    const siswa = getSiswaAktifPortal();
    if (!siswa) return;
    const sesi = EduDB.get('penilaian_akademik', []).find(p => p.id === penilaianId);
    if (!sesi) return;
    const rec = (sesi.nilaiSiswa || []).find(n => n.siswaId === siswa.id);
    if (!rec) return;

    const kktp = Number(sesi.kktp) || 75;
    const skor = rec.skorAkhir !== null && rec.skorAkhir !== undefined ? Number(rec.skorAkhir) : null;
    const tuntas = skor !== null && skor >= kktp;
    const aktifP = Boolean(sesi.pengetahuan?.aktif);
    const aktifK = Boolean(sesi.keterampilan?.aktif);
    const isWeb = sesi.sumber === 'website';

    const root = document.getElementById('sp-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalPortalSiswa()">
            <div class="modal-box modal-box-lg" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <div class="sesi-badges-row" style="margin-bottom: 6px;">
                            <span class="day-badge">${escapeHtml(sesi.mapel)}</span>
                            <span class="jenis-pill ${sesi.jenis === 'Formatif' ? 'jenis-formatif' : 'jenis-sumatif'}" style="margin-bottom:0;">
                                ${escapeHtml(sesi.jenis)}
                            </span>
                            <span class="source-pill ${isWeb ? 'source-web' : 'source-luring'}">
                                ${isWeb ? '🌐 Asesmen Website' : '📝 Penilaian Luring'}
                            </span>
                        </div>
                        <h3>${escapeHtml(sesi.judulMateri)}</h3>
                        <p>📅 Tanggal Penilaian: <strong>${formatTanggalIndo(sesi.tanggal)}</strong> (${sesi.tanggal}) • Batas KKTP: <strong>${kktp}</strong></p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalPortalSiswa()">✕</button>
                </div>

                <!-- 3 Kotak Skor Detail -->
                <div class="sp-modal-score-grid">
                    <div class="calc-box">
                        <span>Nilai Pengetahuan ${aktifP ? `(${sesi.bobotPengetahuan ?? 100}%)` : ''}</span>
                        <strong>${aktifP && rec.nilaiPengetahuan !== null ? rec.nilaiPengetahuan : '—'}</strong>
                        <small>${aktifP ? escapeHtml(sesi.pengetahuan.bentukSoal || 'Dinilai') : 'Tidak dinilai'}</small>
                    </div>
                    <div class="calc-box">
                        <span>Nilai Keterampilan ${aktifK ? `(${sesi.bobotKeterampilan ?? 0}%)` : ''}</span>
                        <strong>${aktifK && rec.nilaiKeterampilan !== null ? rec.nilaiKeterampilan : '—'}</strong>
                        <small>${aktifK ? escapeHtml(sesi.keterampilan.teknik || 'Dinilai') : 'Tidak diperlukan'}</small>
                    </div>
                    <div class="calc-box ${tuntas ? 'sp-box-tuntas' : 'sp-box-bimbingan'}">
                        <span>Skor Akhir</span>
                        <strong>${skor !== null ? skor : '—'}</strong>
                        <small>${skor === null ? 'Menunggu koreksi' : (tuntas ? '✓ Tuntas KKTP' : 'Perlu Penguatan')}</small>
                    </div>
                </div>

                <!-- Detail Tujuan Pembelajaran -->
                <div class="sesi-meta-grid" style="margin-top: 14px;">
                    <div class="sesi-meta-box ${aktifP ? '' : 'meta-box-off'}">
                        <span class="domain-tag tag-p">TUJUAN PEMBELAJARAN PENGETAHUAN</span>
                        <p>${aktifP ? escapeHtml(sesi.pengetahuan.tp || '-') : 'Tidak dinilai pada sesi ini.'}</p>
                    </div>
                    <div class="sesi-meta-box ${aktifK ? '' : 'meta-box-off'}">
                        <span class="domain-tag tag-k">TUJUAN PEMBELAJARAN KETERAMPILAN</span>
                        <p>${aktifK ? escapeHtml(sesi.keterampilan.tp || '-') : (isWeb ? 'Asesmen online berfokus pada pengetahuan.' : 'Tidak dinilai pada sesi ini.')}</p>
                    </div>
                </div>

                ${rec.catatan ? `
                    <div class="rekap-dpl-anecdote" style="margin-top: 12px; margin-bottom: 0;">
                        <strong>💬 Catatan dari Guru:</strong> ${escapeHtml(rec.catatan)}
                    </div>
                ` : ''}

                <div class="modal-actions">
                    ${isWeb && sesi.paketId ? `
                        <button type="button" class="btn btn-secondary" onclick="bukaModalReviewAsesmenSiswa('${sesi.paketId}')">
                            Lihat Jawaban Online Saya
                        </button>
                    ` : ''}
                    <button type="button" class="btn btn-primary" onclick="tutupModalPortalSiswa()">Tutup</button>
                </div>
            </div>
        </div>
    `;
}

// =========================================================
// TAB 3, 4, 5: DPL & KOKURIKULER, EKSKUL, JADWAL KELAS
// =========================================================
function buatTabDplKokurikulerSiswa(siswa, ringkasanDpl) {
    const dplCardsHTML = ringkasanDpl.hasilDimensi.length === 0
        ? `<div class="sp-empty-mini">Belum ada catatan Penilaian 8 Dimensi Profil Lulusan dari guru.</div>`
        : `
            <div class="sp-dpl-grid">
                ${ringkasanDpl.hasilDimensi.map(d => `
                    <div class="sp-dpl-card">
                        <div class="dpl-bar-meta">
                            <span><strong>${d.dimensi.kode}</strong> ${escapeHtml(d.dimensi.singkat)}</span>
                            <span class="dpl-badge-pill ${typeof getDplLevelClass === 'function' ? getDplLevelClass(d.levelDimensi) : ''}">
                                ${d.levelDimensi || 'Belum Dinilai'}
                            </span>
                        </div>
                        <div class="dpl-bar-track">
                            <div class="dpl-bar-fill ${typeof getDplLevelClass === 'function' ? getDplLevelClass(d.levelDimensi) : ''}" style="width: ${d.persenBar}%;"></div>
                        </div>
                        <small class="siswa-cell-sub">${d.terisiCount}/${d.totalSub} subdimensi teramati</small>
                    </div>
                `).join('')}
            </div>
        `;

    const jurnal7KaihHTML = typeof buatSectionJurnal7KaihSiswa === 'function'
        ? buatSectionJurnal7KaihSiswa(siswa)
        : '';

    const hasilKokuHTML = typeof buatSectionNilaiKokurikulerPortalSiswa === 'function'
        ? buatSectionNilaiKokurikulerPortalSiswa(siswa)
        : '';

    return `
        <section class="panel-card sp-card">
            <div class="panel-header">
                <h2>🧭 Capaian 8 Dimensi Profil Lulusan Saya</h2>
                <p>Perkembangan karakter dan kompetensi kamu berdasarkan observasi guru di kelas.</p>
            </div>
            ${dplCardsHTML}
        </section>

        ${jurnal7KaihHTML}
        ${hasilKokuHTML}
    `;
}

function buatTabEkskulSiswa(siswa) {
    const ekskulPribadiHTML = typeof buatSectionEkskulPortalSiswa === 'function'
        ? buatSectionEkskulPortalSiswa(siswa)
        : '';

    const semuaEkskul = EduDB.get('ekskul', []);
    const daftarUmumHTML = semuaEkskul.length === 0
        ? `<div class="sp-empty-mini">Belum ada daftar ekstrakurikuler yang dibuat sekolah.</div>`
        : `
            <div class="sp-recent-grid">
                ${semuaEkskul.map(ek => `
                    <div class="sp-ek-info-card">
                        <strong>⛺ ${escapeHtml(ek.nama)}</strong>
                        <p>📅 ${escapeHtml(ek.hari || '-')} (${escapeHtml(ek.jamMulai || '')}–${escapeHtml(ek.jamSelesai || '')})</p>
                        ${ek.pembina ? `<p>👤 Pembina: ${escapeHtml(ek.pembina)}</p>` : ''}
                        ${ek.lokasi ? `<p>📍 ${escapeHtml(ek.lokasi)}</p>` : ''}
                    </div>
                `).join('')}
            </div>
        `;

    return `
        ${ekskulPribadiHTML || `
            <section class="panel-card sp-card">
                <div class="panel-header">
                    <h2>⛺ Ekstrakurikuler Saya</h2>
                    <p>Kamu belum dipetakan ke cabang ekstrakurikuler oleh guru pembina.</p>
                </div>
            </section>
        `}

        <section class="panel-card sp-card">
            <div class="panel-header">
                <h2>📋 Jadwal Seluruh Ekstrakurikuler Sekolah</h2>
                <p>Informasi jadwal dan pembina kegiatan ekstrakurikuler kelas.</p>
            </div>
            ${daftarUmumHTML}
        </section>
    `;
}

function buatTabJadwalSiswa() {
    const semuaJadwal = EduDB.get('jadwal', []);
    const urutanHari = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const hariIni = getNamaHariIniIndo();

    if (semuaJadwal.length === 0) {
        return `
            <section class="panel-card sp-card">
                <div class="panel-header"><h2>📅 Jadwal Pelajaran Kelas</h2></div>
                <div class="sp-empty-mini">Jadwal pelajaran belum diisi oleh guru kelas.</div>
            </section>
        `;
    }

    const cardsHariHTML = urutanHari.map(hari => {
        const list = semuaJadwal
            .filter(j => (j.hari || '').toLowerCase() === hari.toLowerCase())
            .sort((a, b) => (a.jamMulai || '').localeCompare(b.jamMulai || ''));

        if (list.length === 0) return '';
        const isToday = hari.toLowerCase() === hariIni.toLowerCase();
        const warnaCls = WARNA_HARI_JADWAL[hari] || 'hari-biru';

        return `
            <article class="sp-jadwal-day-card ${warnaCls} ${isToday ? 'is-today' : ''}">
                <div class="sp-jdc-head">
                    <h3>${hari}</h3>
                    ${isToday ? `<span class="sp-today-badge">Hari Ini</span>` : `<span>${list.length} Mapel</span>`}
                </div>
                <div class="sp-jdc-list">
                    ${list.map(item => `
                        <div class="sp-jdc-item">
                            <span class="sp-jdc-time">${escapeHtml(item.jamMulai || '')}–${escapeHtml(item.jamSelesai || '')}</span>
                            <strong>${escapeHtml(item.mapel)}</strong>
                        </div>
                    `).join('')}
                </div>
            </article>
        `;
    }).join('');

    return `
        <section class="panel-card sp-card">
            <div class="panel-header">
                <h2>📅 Jadwal Pelajaran Mingguan</h2>
                <p>Jadwal hari ini (<strong>${hariIni}</strong>) ditandai khusus agar kamu mudah menyiapkan buku pelajaran.</p>
            </div>
            <div class="sp-jadwal-grid">
                ${cardsHariHTML}
            </div>
        </section>
    `;
}

function tutupModalPortalSiswa() {
    const root = document.getElementById('sp-modal-root');
    if (root) root.innerHTML = '';
}

// =========================================================
// 2. HALAMAN LAKSANAKAN ASESMEN INTERAKTIF (5 JENIS SOAL)
// (#/siswa/asesmen?id=...)
// =========================================================
function mulaiAsesmenSiswa(paketId) {
    const paket = EduDB.get('asesmen_paket', []).find(p => p.id === paketId);
    const siswa = getSiswaAktifPortal();

    if (paket && paket.tokenSAS && siswa) {
        const draftAda = localStorage.getItem(`edusmart_exam_draft_${paket.id}_${siswa.id}`);
        if (!draftAda) {
            const inputToken = prompt(`Ujian SAS "${paket.judulMateri}" memerlukan Kode Token dari guru.\nMasukkan Kode Token:`);
            if (inputToken === null) return;
            if (inputToken.trim().toUpperCase() !== paket.tokenSAS.trim().toUpperCase()) {
                showToast('Kode Token tidak cocok. Periksa kembali token dari gurumu.', 'error');
                return;
            }
        }
    }

    navigateTo(`/siswa/asesmen?id=${paketId}`);
}

function renderLaksanakanAsesmenSiswaPage(params = {}) {
    hentikanTimerAsesmen();

    const siswa = getSiswaAktifPortal();
    if (!siswa) {
        showToast('Silakan login sebagai siswa terlebih dahulu.', 'warning');
        navigateTo('/');
        return;
    }

    const paket = EduDB.get('asesmen_paket', []).find(p => p.id === params.id);
    if (!paket) {
        showToast('Paket asesmen tidak ditemukan.', 'error');
        navigateTo('/siswa/dashboard');
        return;
    }

    // Cek apakah sudah pernah mengumpulkan
    const semuaJawaban = EduDB.get('asesmen_jawaban', {});
    const existingSub = semuaJawaban[paket.id]?.[siswa.id];
    if (existingSub && existingSub.submitted) {
        renderLayarSelesaiAsesmen(paket, siswa, existingSub);
        return;
    }

    if (paket.status !== 'aktif') {
        showToast('Asesmen ini sedang tidak aktif atau sudah ditutup guru.', 'warning');
        navigateTo('/siswa/dashboard');
        return;
    }

    // Pulihkan draf & timer jika siswa sempat refresh browser
    const draftKey = `edusmart_exam_draft_${paket.id}_${siswa.id}`;
    let savedDraft = null;
    try {
        savedDraft = JSON.parse(localStorage.getItem(draftKey) || 'null');
    } catch (e) {
        savedDraft = null;
    }

    const durasiDetikTotal = Math.max(60, (Number(paket.durasiMenit) || 30) * 60);
    const nowMs = Date.now();
    const endTimeMs = (savedDraft && savedDraft.endTimeMs && savedDraft.endTimeMs > nowMs)
        ? savedDraft.endTimeMs
        : nowMs + (durasiDetikTotal * 1000);

    // Siapkan peta acakan deterministik untuk soal Matching & Drag-Drop
    const shuffledMeta = {};
    (paket.soal || []).forEach(q => {
        if (q.tipe === 'matching') {
            shuffledMeta[q.id] = {
                kananList: acakDeterministik((q.pasangan || []).map(p => p.kanan), `${paket.id}_${siswa.id}_${q.id}_m`)
            };
        } else if (q.tipe === 'dragdrop') {
            const bankAsli = [
                ...(q.dropItems || []).map(it => it.jawaban),
                ...(q.pengecoh || [])
            ];
            shuffledMeta[q.id] = {
                bankList: acakDeterministik(bankAsli, `${paket.id}_${siswa.id}_${q.id}_dd`)
            };
        }
    });

    examState = {
        paket,
        siswa,
        draftKey,
        currentIndex: 0,
        startedAtMs: savedDraft?.startedAtMs || nowMs,
        endTimeMs,
        jawaban: savedDraft?.jawaban || {},
        shuffledMeta,
        // State bantu sementara untuk interaksi klik (Matching & Tap-to-Place DragDrop)
        selectedMatchLeftIdx: null,
        selectedDragCardIdx: null
    };

    simpanDraftAsesmenLokal();
    renderExamRunnerUI();
    mulaiCountdownTimerAsesmen();
}

function simpanDraftAsesmenLokal() {
    if (!examState) return;
    try {
        localStorage.setItem(examState.draftKey, JSON.stringify({
            startedAtMs: examState.startedAtMs,
            endTimeMs: examState.endTimeMs,
            jawaban: examState.jawaban
        }));
    } catch (e) { /* abaikan jika penuh */ }
}

function cekSoalSudahDijawab(q, jwb) {
    if (jwb === undefined || jwb === null) return false;
    if (q.tipe === 'pg') return Boolean(jwb);
    if (q.tipe === 'uraian') return String(jwb).trim().length > 0;
    if (q.tipe === 'matching') return typeof jwb === 'object' && Object.keys(jwb).length > 0;
    if (q.tipe === 'dragdrop') return typeof jwb === 'object' && Object.keys(jwb).length > 0;
    if (q.tipe === 'fillblank') return Array.isArray(jwb) && jwb.some(v => String(v || '').trim().length > 0);
    return false;
}

function mulaiCountdownTimerAsesmen() {
    hentikanTimerAsesmen();
    const updateTick = () => {
        if (!examState) {
            hentikanTimerAsesmen();
            return;
        }
        const sisaDetik = Math.max(0, Math.floor((examState.endTimeMs - Date.now()) / 1000));
        const m = String(Math.floor(sisaDetik / 60)).padStart(2, '0');
        const d = String(sisaDetik % 60).padStart(2, '0');

        const el = document.getElementById('exam-timer-display');
        if (el) {
            el.textContent = `⏱️ ${m}:${d}`;
            el.classList.toggle('timer-warn', sisaDetik <= 300 && sisaDetik > 60);
            el.classList.toggle('timer-danger', sisaDetik <= 60);
        }

        if (sisaDetik <= 0) {
            hentikanTimerAsesmen();
            showToast('Waktu habis! Jawabanmu dikumpulkan otomatis.', 'warning');
            kumpulkanAsesmenSiswa(true);
        }
    };

    updateTick();
    examTimerInterval = setInterval(updateTick, 1000);
}

function renderExamRunnerUI() {
    const app = document.getElementById('app');
    if (!app || !examState) return;

    const { paket, siswa, currentIndex, jawaban } = examState;
    const soalList = paket.soal || [];
    const q = soalList[currentIndex];
    if (!q) return;

    const jumlahTerjawab = soalList.filter(item => cekSoalSudahDijawab(item, jawaban[item.id])).length;
    const persenProgres = soalList.length > 0 ? Math.round((jumlahTerjawab / soalList.length) * 100) : 0;

    const navNomorHTML = soalList.map((item, idx) => {
        const done = cekSoalSudahDijawab(item, jawaban[item.id]);
        const isCurrent = idx === currentIndex;
        return `
            <button type="button"
                class="exam-num-btn ${isCurrent ? 'is-current' : ''} ${done ? 'is-done' : ''}"
                onclick="pindahSoalAsesmen(${idx})">
                ${idx + 1}
            </button>
        `;
    }).join('');

    const tipeLabel = (typeof LABEL_BENTUK_SOAL !== 'undefined' && LABEL_BENTUK_SOAL[q.tipe]) || q.tipe;
    const areaInteraktifHTML = buatAreaSoalInteraktif(q, jawaban[q.id]);

    app.innerHTML = `
        <div class="exam-shell">
            <!-- Sticky Topbar Ujian -->
            <header class="exam-topbar">
                <div class="exam-topbar-inner">
                    <div class="exam-title-wrap">
                        <span class="day-badge">${escapeHtml(paket.mapel)}</span>
                        <div>
                            <strong>${escapeHtml(paket.judulMateri)}</strong>
                            <span>${escapeHtml(siswa.nama)} • ${jumlahTerjawab}/${soalList.length} terjawab</span>
                        </div>
                    </div>

                    <div class="exam-topbar-right">
                        <div id="exam-timer-display" class="exam-timer-pill">⏱️ --:--</div>
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="konfirmasiKeluarSementaraExam()">
                            Kembali
                        </button>
                    </div>
                </div>
                <div class="exam-progress-track">
                    <div class="exam-progress-fill" style="width: ${persenProgres}%;"></div>
                </div>
            </header>

            <main class="exam-main">
                <!-- Peta Nomor Soal -->
                <section class="exam-nav-card">
                    <div class="exam-nav-head">
                        <span>Peta Soal (<strong>${jumlahTerjawab}</strong> dari <strong>${soalList.length}</strong> dijawab)</span>
                        <span class="exam-nav-legend">
                            <i class="dot-cur"></i> Aktif
                            <i class="dot-don"></i> Terjawab
                        </span>
                    </div>
                    <div class="exam-num-grid">
                        ${navNomorHTML}
                    </div>
                </section>

                <!-- Kartu Soal Aktif -->
                <section class="exam-question-card">
                    <div class="exam-q-head">
                        <div class="sesi-badges-row" style="margin-bottom:0;">
                            <span class="menu-number">Soal ${currentIndex + 1} / ${soalList.length}</span>
                            <span class="bentuk-chip">${escapeHtml(tipeLabel)}</span>
                            <span class="bobot-pill">${q.bobot || 10} poin</span>
                        </div>
                    </div>

                    ${q.foto ? `
                        <div class="exam-q-img-wrap">
                            <img src="${q.foto}" alt="Gambar soal ${currentIndex + 1}" class="exam-q-img" onclick="perbesarFotoSoal('${q.foto}')">
                            <small>Klik gambar untuk memperbesar</small>
                        </div>
                    ` : ''}

                    ${q.tipe !== 'fillblank' ? `
                        <div class="exam-q-text">${escapeHtml(q.pertanyaan)}</div>
                    ` : ''}

                    <div class="exam-interactive-area">
                        ${areaInteraktifHTML}
                    </div>

                    <!-- Navigasi Sebelumnya / Berikutnya / Kumpulkan -->
                    <div class="exam-bottom-nav">
                        <button type="button" class="btn btn-secondary"
                            onclick="pindahSoalAsesmen(${currentIndex - 1})"
                            ${currentIndex === 0 ? 'disabled' : ''}>
                            ← Soal Sebelumnya
                        </button>

                        ${currentIndex < soalList.length - 1 ? `
                            <button type="button" class="btn btn-primary" onclick="pindahSoalAsesmen(${currentIndex + 1})">
                                Soal Berikutnya →
                            </button>
                        ` : `
                            <button type="button" class="sp-btn-submit-exam" onclick="kumpulkanAsesmenSiswa(false)">
                                🚀 Kumpulkan Jawaban
                            </button>
                        `}
                    </div>
                </section>

                <!-- Tombol Kumpulkan Cepat (Muncul Jika Semua Sudah Dijawab) -->
                ${jumlahTerjawab === soalList.length && currentIndex < soalList.length - 1 ? `
                    <div class="exam-quick-submit">
                        <span>🎉 Semua soal sudah kamu jawab!</span>
                        <button type="button" class="sp-btn-submit-exam" onclick="kumpulkanAsesmenSiswa(false)">
                            🚀 Kumpulkan Sekarang
                        </button>
                    </div>
                ` : ''}
            </main>

            <div id="exam-zoom-root"></div>
        </div>
    `;

    // Jika soal adalah Matching, gambar garis SVG setelah layout selesai dirender
    if (q.tipe === 'matching') {
        requestAnimationFrame(() => {
            gambarGarisMatchingSVG();
        });
        window.onresize = () => {
            if (examState && examState.paket.soal[examState.currentIndex]?.tipe === 'matching') {
                gambarGarisMatchingSVG();
            }
        };
    } else {
        window.onresize = null;
    }
}

// =========================================================
// RENDERER 5 JENIS SOAL INTERAKTIF
// =========================================================
function buatAreaSoalInteraktif(q, currentAns) {
    // 1. PILIHAN GANDA
    if (q.tipe === 'pg') {
        return `
            <div class="exam-pg-grid">
                ${['A', 'B', 'C', 'D'].map(huruf => {
                    const selected = currentAns === huruf;
                    return `
                        <button type="button"
                            class="exam-pg-btn ${selected ? 'selected' : ''}"
                            onclick="jawabPG('${q.id}', '${huruf}')">
                            <span class="exam-pg-badge">${huruf}</span>
                            <span class="exam-pg-label">${escapeHtml(q.opsi?.[huruf] || '')}</span>
                        </button>
                    `;
                }).join('')}
            </div>
        `;
    }

    // 2. URAIAN
    if (q.tipe === 'uraian') {
        const teks = typeof currentAns === 'string' ? currentAns : '';
        return `
            <div class="exam-uraian-wrap">
                <label for="exam-uraian-box">Ketik jawaban lengkapmu di bawah ini:</label>
                <textarea id="exam-uraian-box" class="form-control exam-uraian-input" rows="5"
                    placeholder="Tulis penjelasan atau jawabanmu dengan jelas..."
                    oninput="jawabUraian('${q.id}', this.value)">${escapeHtml(teks)}</textarea>
                <div class="exam-uraian-meta" id="exam-uraian-cnt">${teks.trim().length} karakter</div>
            </div>
        `;
    }

    // 3. MATCHING (TARIKAN GARIS SVG INTERAKTIF)
    if (q.tipe === 'matching') {
        const pairs = q.pasangan || [];
        const kananAcak = examState.shuffledMeta[q.id]?.kananList || [];
        const mapJawaban = (currentAns && typeof currentAns === 'object') ? currentAns : {};
        const selectedLeft = examState.selectedMatchLeftIdx;

        // Warna konsisten berdasarkan indeks kiri
        const rightUsedByLeft = {};
        Object.entries(mapJawaban).forEach(([lIdx, rOrigIdx]) => {
            rightUsedByLeft[rOrigIdx] = Number(lIdx);
        });

        return `
            <div class="exam-guide-banner">
                <span>🔗 <strong>Cara menjawab:</strong> Ketuk 1 kotak di <strong>Kiri</strong>, lalu ketuk pasangannya di <strong>Kanan</strong> untuk menarik garis.</span>
                ${Object.keys(mapJawaban).length > 0 ? `
                    <button type="button" class="btn-sm btn-soft-danger" onclick="resetMatchingSoal('${q.id}')">Reset Garis</button>
                ` : ''}
            </div>

            <div class="match-stage" id="match-stage">
                <svg class="match-svg-layer" id="match-svg-layer"></svg>

                <div class="match-col">
                    ${pairs.map((p, lIdx) => {
                        const isSelected = selectedLeft === lIdx;
                        const isConnected = mapJawaban[lIdx] !== undefined;
                        const color = WARNA_MATCH_SVG[lIdx % WARNA_MATCH_SVG.length];
                        const borderStyle = isConnected ? `border-color:${color}; background:${color}12;` : '';
                        return `
                            <button type="button"
                                id="match-l-${lIdx}"
                                class="match-node match-left ${isSelected ? 'is-picking' : ''} ${isConnected ? 'is-linked' : ''}"
                                style="${borderStyle}"
                                onclick="klikNodeKiriMatching('${q.id}', ${lIdx})">
                                <span class="match-idx" style="${isConnected ? `background:${color}; color:#fff;` : ''}">${lIdx + 1}</span>
                                <span class="match-text">${escapeHtml(p.kiri)}</span>
                                <span class="match-dot match-dot-right" style="${isConnected ? `background:${color}; border-color:${color};` : ''}"></span>
                            </button>
                        `;
                    }).join('')}
                </div>

                <div class="match-col">
                    ${kananAcak.map((entry, displayIdx) => {
                        const linkedLeftIdx = rightUsedByLeft[entry.origIdx];
                        const isLinked = linkedLeftIdx !== undefined;
                        const color = isLinked ? WARNA_MATCH_SVG[linkedLeftIdx % WARNA_MATCH_SVG.length] : '';
                        const borderStyle = isLinked ? `border-color:${color}; background:${color}12;` : '';
                        return `
                            <button type="button"
                                id="match-r-${entry.origIdx}"
                                class="match-node match-right ${isLinked ? 'is-linked' : ''}"
                                style="${borderStyle}"
                                onclick="klikNodeKananMatching('${q.id}', ${entry.origIdx})">
                                <span class="match-dot match-dot-left" style="${isLinked ? `background:${color}; border-color:${color};` : ''}"></span>
                                <span class="match-text">${escapeHtml(entry.item)}</span>
                                ${isLinked ? `<span class="match-link-num" style="background:${color};">${linkedLeftIdx + 1}</span>` : ''}
                            </button>
                        `;
                    }).join('')}
                </div>
            </div>
        `;
    }

    // 4. DRAG & DROP (HYBRID SERET PC + KETUK-LETAKKAN HP)
    if (q.tipe === 'dragdrop') {
        const items = q.dropItems || [];
        const bank = examState.shuffledMeta[q.id]?.bankList || [];
        const placedMap = (currentAns && typeof currentAns === 'object') ? currentAns : {};
        const usedCardIdxSet = new Set(Object.values(placedMap).map(Number));
        const selectedCard = examState.selectedDragCardIdx;

        return `
            <div class="exam-guide-banner">
                <span>🖐️ <strong>Cara menjawab:</strong> Seret kartu jawaban ke kotak kosong, <em>atau</em> di HP cukup <strong>ketuk kartu → ketuk kotak tujuan</strong>.</span>
                ${Object.keys(placedMap).length > 0 ? `
                    <button type="button" class="btn-sm btn-soft-danger" onclick="resetDragDropSoal('${q.id}')">Reset</button>
                ` : ''}
            </div>

            <!-- Bank Kartu Jawaban -->
            <div class="dd-bank-panel">
                <div class="dd-bank-title">Pilihan Kartu Jawaban:</div>
                <div class="dd-bank-chips">
                    ${bank.map((entry, cardIdx) => {
                        const used = usedCardIdxSet.has(cardIdx);
                        if (used) return '';
                        const isPicked = selectedCard === cardIdx;
                        return `
                            <div class="dd-card-chip ${isPicked ? 'is-picked' : ''}"
                                draggable="true"
                                ondragstart="onDragStartKartuDD(event, ${cardIdx})"
                                onclick="pilihKartuDD('${q.id}', ${cardIdx})">
                                ⠿ ${escapeHtml(entry.item)}
                            </div>
                        `;
                    }).join('') || `<span class="siswa-cell-sub">Semua kartu sudah ditempatkan.</span>`}
                </div>
            </div>

            <!-- Daftar Pernyataan & Kotak Target -->
            <div class="dd-targets-stack">
                ${items.map((it, tIdx) => {
                    const placedCardIdx = placedMap[tIdx];
                    const hasCard = placedCardIdx !== undefined && bank[placedCardIdx];
                    return `
                        <div class="dd-target-row">
                            <div class="dd-target-prompt">
                                <span class="match-idx">${tIdx + 1}</span>
                                <span>${escapeHtml(it.soal)}</span>
                            </div>

                            <div class="dd-dropzone ${hasCard ? 'has-card' : ''} ${selectedCard !== null && !hasCard ? 'ready-drop' : ''}"
                                ondragover="event.preventDefault(); this.classList.add('drag-over');"
                                ondragleave="this.classList.remove('drag-over');"
                                ondrop="onDropTargetDD(event, '${q.id}', ${tIdx})"
                                onclick="klikTargetDD('${q.id}', ${tIdx})">
                                ${hasCard ? `
                                    <span class="dd-placed-pill">
                                        ${escapeHtml(bank[placedCardIdx].item)}
                                        <em title="Lepas kartu">✕</em>
                                    </span>
                                ` : `
                                    <span class="dd-drop-hint">${selectedCard !== null ? 'Ketuk di sini untuk meletakkan' : 'Letakkan jawaban di sini'}</span>
                                `}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    // 5. FILL IN THE BLANK (KOTAK ISIAN INLINE)
    if (q.tipe === 'fillblank') {
        const savedArr = Array.isArray(currentAns) ? currentAns : [];
        let blankIdx = 0;
        const kalimatHTML = escapeHtml(q.pertanyaan).replace(/\[\[([^\]]+)\]\]/g, () => {
            const idxNow = blankIdx++;
            const val = savedArr[idxNow] || '';
            return `
                <input type="text"
                    class="exam-fill-input"
                    placeholder="isian ${idxNow + 1}..."
                    value="${escapeHtml(val)}"
                    oninput="jawabFillBlank('${q.id}', ${idxNow}, this.value)">
            `;
        });

        return `
            <div class="exam-guide-banner">
                <span>✍️ <strong>Cara menjawab:</strong> Lengkapi setiap kotak kosong di dalam kalimat dengan jawaban yang tepat.</span>
            </div>
            <div class="exam-fill-sentence">
                ${kalimatHTML}
            </div>
        `;
    }

    return '';
}

// =========================================================
// HANDLER INTERAKSI 5 JENIS SOAL
// =========================================================
function pindahSoalAsesmen(idxBaru) {
    if (!examState) return;
    const total = (examState.paket.soal || []).length;
    if (idxBaru < 0 || idxBaru >= total) return;
    examState.currentIndex = idxBaru;
    examState.selectedMatchLeftIdx = null;
    examState.selectedDragCardIdx = null;
    renderExamRunnerUI();
}

function jawabPG(qId, huruf) {
    examState.jawaban[qId] = huruf;
    simpanDraftAsesmenLokal();
    renderExamRunnerUI();
}

function jawabUraian(qId, val) {
    examState.jawaban[qId] = val;
    simpanDraftAsesmenLokal();
    const cnt = document.getElementById('exam-uraian-cnt');
    if (cnt) cnt.textContent = `${val.trim().length} karakter`;
    // Update warna tombol peta nomor soal tanpa merender ulang textarea
    const btns = document.querySelectorAll('.exam-num-btn');
    const curBtn = btns[examState.currentIndex];
    if (curBtn) curBtn.classList.toggle('is-done', val.trim().length > 0);
}

// Matching SVG
function klikNodeKiriMatching(qId, leftIdx) {
    if (examState.selectedMatchLeftIdx === leftIdx) {
        examState.selectedMatchLeftIdx = null;
    } else {
        examState.selectedMatchLeftIdx = leftIdx;
    }
    renderExamRunnerUI();
}

function klikNodeKananMatching(qId, rightOrigIdx) {
    const mapJwb = (examState.jawaban[qId] && typeof examState.jawaban[qId] === 'object')
        ? { ...examState.jawaban[qId] }
        : {};

    if (examState.selectedMatchLeftIdx === null) {
        // Jika siswa klik kotak kanan yang sudah punya garis, lepas garisnya
        const pemilik = Object.keys(mapJwb).find(k => Number(mapJwb[k]) === rightOrigIdx);
        if (pemilik !== undefined) {
            delete mapJwb[pemilik];
            examState.jawaban[qId] = mapJwb;
            simpanDraftAsesmenLokal();
            renderExamRunnerUI();
        } else {
            showToast('Pilih kotak di sebelah KIRI terlebih dahulu, lalu ketuk pasangannya di Kanan.', 'info');
        }
        return;
    }

    const leftIdx = examState.selectedMatchLeftIdx;
    // Pastikan 1 kanan hanya terhubung ke 1 kiri
    Object.keys(mapJwb).forEach(k => {
        if (Number(mapJwb[k]) === rightOrigIdx) delete mapJwb[k];
    });

    mapJwb[leftIdx] = rightOrigIdx;
    examState.jawaban[qId] = mapJwb;
    examState.selectedMatchLeftIdx = null;
    simpanDraftAsesmenLokal();
    renderExamRunnerUI();
}

function resetMatchingSoal(qId) {
    examState.jawaban[qId] = {};
    examState.selectedMatchLeftIdx = null;
    simpanDraftAsesmenLokal();
    renderExamRunnerUI();
}

function gambarGarisMatchingSVG() {
    const stage = document.getElementById('match-stage');
    const svg = document.getElementById('match-svg-layer');
    if (!stage || !svg || !examState) return;

    const q = examState.paket.soal[examState.currentIndex];
    if (!q || q.tipe !== 'matching') return;

    const mapJwb = examState.jawaban[q.id] || {};
    const stageRect = stage.getBoundingClientRect();

    svg.setAttribute('viewBox', `0 0 ${stageRect.width} ${stageRect.height}`);
    svg.innerHTML = '';

    Object.entries(mapJwb).forEach(([lIdxStr, rOrigIdx]) => {
        const lIdx = Number(lIdxStr);
        const leftNode = document.getElementById(`match-l-${lIdx}`);
        const rightNode = document.getElementById(`match-r-${rOrigIdx}`);
        if (!leftNode || !rightNode) return;

        const lDot = leftNode.querySelector('.match-dot-right') || leftNode;
        const rDot = rightNode.querySelector('.match-dot-left') || rightNode;

        const lRect = lDot.getBoundingClientRect();
        const rRect = rDot.getBoundingClientRect();

        const x1 = lRect.left + lRect.width / 2 - stageRect.left;
        const y1 = lRect.top + lRect.height / 2 - stageRect.top;
        const x2 = rRect.left + rRect.width / 2 - stageRect.left;
        const y2 = rRect.top + rRect.height / 2 - stageRect.top;

        const curve = Math.max(30, Math.abs(x2 - x1) * 0.45);
        const color = WARNA_MATCH_SVG[lIdx % WARNA_MATCH_SVG.length];

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', `M ${x1} ${y1} C ${x1 + curve} ${y1}, ${x2 - curve} ${y2}, ${x2} ${y2}`);
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', color);
        path.setAttribute('stroke-width', '3.5');
        path.setAttribute('stroke-linecap', 'round');
        svg.appendChild(path);
    });
}

// Drag & Drop (PC + Mobile Tap)
function onDragStartKartuDD(event, cardIdx) {
    event.dataTransfer.setData('text/plain', String(cardIdx));
    examState.selectedDragCardIdx = cardIdx;
}

function onDropTargetDD(event, qId, targetIdx) {
    event.preventDefault();
    event.currentTarget.classList.remove('drag-over');
    const cardIdxStr = event.dataTransfer.getData('text/plain');
    const cardIdx = cardIdxStr !== '' ? Number(cardIdxStr) : examState.selectedDragCardIdx;
    if (cardIdx === null || isNaN(cardIdx)) return;

    tempatkanKartuDD(qId, targetIdx, cardIdx);
}

function pilihKartuDD(qId, cardIdx) {
    examState.selectedDragCardIdx = examState.selectedDragCardIdx === cardIdx ? null : cardIdx;
    renderExamRunnerUI();
}

function klikTargetDD(qId, targetIdx) {
    const mapJwb = (examState.jawaban[qId] && typeof examState.jawaban[qId] === 'object')
        ? { ...examState.jawaban[qId] }
        : {};

    if (examState.selectedDragCardIdx !== null) {
        tempatkanKartuDD(qId, targetIdx, examState.selectedDragCardIdx);
        return;
    }

    // Jika kotak target sudah terisi dan tidak ada kartu terpilih → lepas kartu kembali ke bank
    if (mapJwb[targetIdx] !== undefined) {
        delete mapJwb[targetIdx];
        examState.jawaban[qId] = mapJwb;
        simpanDraftAsesmenLokal();
        renderExamRunnerUI();
    }
}

function tempatkanKartuDD(qId, targetIdx, cardIdx) {
    const mapJwb = (examState.jawaban[qId] && typeof examState.jawaban[qId] === 'object')
        ? { ...examState.jawaban[qId] }
        : {};

    Object.keys(mapJwb).forEach(k => {
        if (Number(mapJwb[k]) === cardIdx) delete mapJwb[k];
    });

    mapJwb[targetIdx] = cardIdx;
    examState.jawaban[qId] = mapJwb;
    examState.selectedDragCardIdx = null;
    simpanDraftAsesmenLokal();
    renderExamRunnerUI();
}

function resetDragDropSoal(qId) {
    examState.jawaban[qId] = {};
    examState.selectedDragCardIdx = null;
    simpanDraftAsesmenLokal();
    renderExamRunnerUI();
}

// Fill in the Blank
function jawabFillBlank(qId, blankIdx, val) {
    const arr = Array.isArray(examState.jawaban[qId]) ? [...examState.jawaban[qId]] : [];
    arr[blankIdx] = val;
    examState.jawaban[qId] = arr;
    simpanDraftAsesmenLokal();

    const btns = document.querySelectorAll('.exam-num-btn');
    const curBtn = btns[examState.currentIndex];
    if (curBtn) curBtn.classList.toggle('is-done', arr.some(v => String(v || '').trim().length > 0));
}

function perbesarFotoSoal(src) {
    const root = document.getElementById('exam-zoom-root');
    if (!root) return;
    root.innerHTML = `
        <div class="modal-backdrop" onclick="document.getElementById('exam-zoom-root').innerHTML=''">
            <div class="exam-zoom-box" onclick="event.stopPropagation()">
                <img src="${src}" alt="Foto soal diperbesar">
                <button type="button" class="btn btn-primary" onclick="document.getElementById('exam-zoom-root').innerHTML=''">Tutup Gambar</button>
            </div>
        </div>
    `;
}

function konfirmasiKeluarSementaraExam() {
    if (confirm('Kembali ke beranda Portal Siswa? Jawabanmu sementara tetap tersimpan dan waktu tetap berjalan.')) {
        hentikanTimerAsesmen();
        window.onresize = null;
        navigateTo('/siswa/dashboard');
    }
}

// =========================================================
// 3. PENGUMPULAN & MESIN AUTO-GRADING 4 TIPE SOAL + SINKRON 2.4
// =========================================================
function normalisasiTeksBlank(str = '') {
    return String(str).trim().toLowerCase().replace(/\s+/g, ' ');
}

function kumpulkanAsesmenSiswa(otomatisWaktuHabis = false) {
    if (!examState) return;
    const { paket, siswa, jawaban, shuffledMeta, startedAtMs, draftKey } = examState;
    const soalList = paket.soal || [];

    if (!otomatisWaktuHabis) {
        const belum = soalList.filter(q => !cekSoalSudahDijawab(q, jawaban[q.id])).length;
        const pesan = belum > 0
            ? `Masih ada ${belum} soal yang belum dijawab.\nYakin ingin mengumpulkan jawaban sekarang?`
            : 'Semua soal sudah dijawab. Kumpulkan jawaban asesmen sekarang?';
        if (!confirm(pesan)) return;
    }

    hentikanTimerAsesmen();
    window.onresize = null;

    const totalBobot = soalList.reduce((sum, q) => sum + (Number(q.bobot) || 10), 0);
    let totalPoinDiperoleh = 0;
    let adaUraian = false;
    const detailSkor = {};
    const jawabanTersimpan = {};

    soalList.forEach(q => {
        const bobot = Number(q.bobot) || 10;
        const jwb = jawaban[q.id];

        if (q.tipe === 'pg') {
            const benar = jwb === q.kunciPG;
            const poin = benar ? bobot : 0;
            totalPoinDiperoleh += poin;
            jawabanTersimpan[q.id] = jwb || '';
            detailSkor[q.id] = { tipe: 'pg', poin, bobot, benar, status: benar ? 'Benar' : 'Salah' };

        } else if (q.tipe === 'uraian') {
            adaUraian = true;
            jawabanTersimpan[q.id] = typeof jwb === 'string' ? jwb.trim() : '';
            detailSkor[q.id] = { tipe: 'uraian', poin: 0, bobot, dikoreksi: false, status: 'Menunggu Koreksi' };

        } else if (q.tipe === 'matching') {
            const pairs = q.pasangan || [];
            const mapJwb = (jwb && typeof jwb === 'object') ? jwb : {};
            let benarCount = 0;
            const pasanganTeks = [];

            pairs.forEach((p, lIdx) => {
                const chosenOrigIdx = mapJwb[lIdx];
                const cocok = chosenOrigIdx !== undefined && Number(chosenOrigIdx) === lIdx;
                if (cocok) benarCount++;
                const teksDipilih = (chosenOrigIdx !== undefined && pairs[chosenOrigIdx]) ? pairs[chosenOrigIdx].kanan : '(kosong)';
                pasanganTeks.push({ kiri: p.kiri, dipilih: teksDipilih, kunci: p.kanan, benar: cocok });
            });

            const poin = pairs.length > 0 ? Number(((benarCount / pairs.length) * bobot).toFixed(2)) : 0;
            totalPoinDiperoleh += poin;
            jawabanTersimpan[q.id] = pasanganTeks;
            detailSkor[q.id] = { tipe: 'matching', poin, bobot, benarCount, total: pairs.length, status: `${benarCount}/${pairs.length} Benar` };

        } else if (q.tipe === 'dragdrop') {
            const items = q.dropItems || [];
            const bank = shuffledMeta[q.id]?.bankList || [];
            const mapJwb = (jwb && typeof jwb === 'object') ? jwb : {};
            let benarCount = 0;
            const hasilItems = [];

            items.forEach((it, tIdx) => {
                const cardIdx = mapJwb[tIdx];
                const teksDipilih = (cardIdx !== undefined && bank[cardIdx]) ? bank[cardIdx].item : '';
                const cocok = normalisasiTeksBlank(teksDipilih) === normalisasiTeksBlank(it.jawaban);
                if (cocok) benarCount++;
                hasilItems.push({ soal: it.soal, dipilih: teksDipilih || '(kosong)', kunci: it.jawaban, benar: cocok });
            });

            const poin = items.length > 0 ? Number(((benarCount / items.length) * bobot).toFixed(2)) : 0;
            totalPoinDiperoleh += poin;
            jawabanTersimpan[q.id] = hasilItems;
            detailSkor[q.id] = { tipe: 'dragdrop', poin, bobot, benarCount, total: items.length, status: `${benarCount}/${items.length} Tepat` };

        } else if (q.tipe === 'fillblank') {
            const kunciBlanks = q.kunciBlanks || [];
            const arrJwb = Array.isArray(jwb) ? jwb : [];
            let benarCount = 0;
            const hasilBlanks = [];

            kunciBlanks.forEach((opsiBenarArr, bIdx) => {
                const isian = String(arrJwb[bIdx] || '').trim();
                const normIsian = normalisasiTeksBlank(isian);
                const cocok = normIsian.length > 0 && opsiBenarArr.some(k => normalisasiTeksBlank(k) === normIsian);
                if (cocok) benarCount++;
                hasilBlanks.push({ diisi: isian || '(kosong)', kunci: opsiBenarArr.join(' / '), benar: cocok });
            });

            const poin = kunciBlanks.length > 0 ? Number(((benarCount / kunciBlanks.length) * bobot).toFixed(2)) : 0;
            totalPoinDiperoleh += poin;
            jawabanTersimpan[q.id] = hasilBlanks;
            detailSkor[q.id] = { tipe: 'fillblank', poin, bobot, benarCount, total: kunciBlanks.length, status: `${benarCount}/${kunciBlanks.length} Benar` };
        }
    });

    const nilaiOtomatis = totalBobot > 0 ? Math.round((totalPoinDiperoleh / totalBobot) * 100) : 0;
    const durasiDetik = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));

    const recordSubmission = {
        siswaId: siswa.id,
        nisn: siswa.nisn || '-',
        nama: siswa.nama,
        submitted: true,
        submittedAt: new Date().toISOString(),
        durasiDetik,
        jawaban: jawabanTersimpan,
        detailSkor,
        totalPoinDiperoleh: Number(totalPoinDiperoleh.toFixed(2)),
        totalBobot,
        nilaiOtomatis,
        nilaiAkhir: nilaiOtomatis,
        perluKoreksiUraian: adaUraian
    };

    const semuaJawaban = EduDB.get('asesmen_jawaban', {});
    if (!semuaJawaban[paket.id]) semuaJawaban[paket.id] = {};
    semuaJawaban[paket.id][siswa.id] = recordSubmission;
    EduDB.set('asesmen_jawaban', semuaJawaban);

    // Hapus draf sementara
    try { localStorage.removeItem(draftKey); } catch (e) {}

    // SINKRON OTOMATIS KE 2.4 REKAP PENILAIAN AKADEMIK & 2.7 ANALISIS RAPORT!
    if (typeof sinkronAsesmenWebsiteKeRekapPenilaian === 'function') {
        sinkronAsesmenWebsiteKeRekapPenilaian(paket.id);
    }

    examState = null;
    showToast('🎉 Jawaban berhasil dikumpulkan dan langsung tercatat di Rekap Penilaian!', 'success');
    renderLayarSelesaiAsesmen(paket, siswa, recordSubmission);
}

// =========================================================
// 4. LAYAR SELEBRASI SELESAI & MODAL REVIEW HASIL ASESMEN
// =========================================================
function buatRincianSoalHasilHTML(paket, sub) {
    return (paket.soal || []).map((q, idx) => {
        const det = sub.detailSkor?.[q.id] || {};
        const jwb = sub.jawaban?.[q.id];
        const tipeLbl = (typeof LABEL_BENTUK_SOAL !== 'undefined' && LABEL_BENTUK_SOAL[q.tipe]) || q.tipe;
        const badgeCls = q.tipe === 'uraian' && !det.dikoreksi
            ? 'st-izin'
            : (det.poin >= (det.bobot || q.bobot || 10) ? 'st-hadir' : (det.poin > 0 ? 'st-sakit' : 'st-alpa'));

        let detailBody = '';
        if (q.tipe === 'pg') {
            detailBody = `<p>Jawabanmu: <strong>${escapeHtml(jwb || '(tidak dijawab)')}</strong></p>`;
        } else if (q.tipe === 'uraian') {
            detailBody = `<p>Jawabanmu: <em>${escapeHtml(jwb || '(kosong)')}</em></p>`;
        } else if (q.tipe === 'matching' && Array.isArray(jwb)) {
            detailBody = jwb.map(p => `<div class="sp-rev-line">${escapeHtml(p.kiri)} ↔ <strong>${escapeHtml(p.dipilih)}</strong> ${p.benar ? '✅' : '❌'}</div>`).join('');
        } else if (q.tipe === 'dragdrop' && Array.isArray(jwb)) {
            detailBody = jwb.map(it => `<div class="sp-rev-line">${escapeHtml(it.soal)} → <strong>${escapeHtml(it.dipilih)}</strong> ${it.benar ? '✅' : '❌'}</div>`).join('');
        } else if (q.tipe === 'fillblank' && Array.isArray(jwb)) {
            detailBody = jwb.map((b, i) => `<div class="sp-rev-line">Isian ${i + 1}: <strong>${escapeHtml(b.diisi)}</strong> ${b.benar ? '✅' : '❌'}</div>`).join('');
        }

        return `
            <div class="sp-review-item">
                <div class="sp-review-top">
                    <span><strong>Soal ${idx + 1}</strong> • ${escapeHtml(tipeLbl)}</span>
                    <span class="mini-pill ${badgeCls}">${escapeHtml(det.status || '-')} (${det.poin ?? 0}/${det.bobot ?? q.bobot} poin)</span>
                </div>
                <div class="sp-review-q">${escapeHtml(q.pertanyaan.replace(/\[\[[^\]]+\]\]/g, '_____'))}</div>
                <div class="sp-review-a">${detailBody}</div>
            </div>
        `;
    }).join('');
}

function renderLayarSelesaiAsesmen(paket, siswa, sub) {
    const app = document.getElementById('app');
    if (!app) return;

    const menit = Math.floor((sub.durasiDetik || 0) / 60);
    const detik = (sub.durasiDetik || 0) % 60;

    app.innerHTML = `
        <div class="sp-shell">
            <main class="sp-main" style="max-width: 780px; padding-top: 32px;">
                <section class="panel-card sp-finish-card">
                    <div class="sp-finish-icon">🎉</div>
                    <span class="shortcut-tag">${escapeHtml(paket.mapel)}</span>
                    <h1>Hebat, ${escapeHtml(siswa.nama)}!</h1>
                    <p>Jawaban untuk <strong>${escapeHtml(paket.judulMateri)}</strong> telah berhasil dikumpulkan.</p>

                    <div class="sp-finish-score-box">
                        <span>${sub.perluKoreksiUraian ? 'Skor Sementara (Soal Otomatis)' : 'Nilai Akhir Kamu'}</span>
                        <strong>${Math.round(sub.nilaiAkhir ?? 0)}</strong>
                        <small>
                            ${sub.perluKoreksiUraian
                                ? '⏳ Nilai final akan diperbarui otomatis setelah guru mengoreksi soal Uraian.'
                                : `✓ Selesai dalam ${menit} menit ${detik} detik • Poin: ${sub.totalPoinDiperoleh}/${sub.totalBobot}`}
                        </small>
                    </div>

                    <div class="action-group" style="justify-content: center; margin-top: 20px;">
                        <button type="button" class="btn btn-primary" onclick="portalSiswaTabAktif='nilai'; navigateTo('/siswa/dashboard')">
                            📊 Lihat di Riwayat Nilai →
                        </button>
                        <button type="button" class="btn btn-secondary" onclick="portalSiswaTabAktif='beranda'; navigateTo('/siswa/dashboard')">
                            🏠 Kembali ke Beranda
                        </button>
                    </div>
                </section>

                <section class="panel-card sp-card">
                    <div class="panel-header">
                        <h2>Ringkasan Jawaban Kamu</h2>
                        <p>Rekap poin per butir soal yang telah kamu kerjakan.</p>
                    </div>
                    <div class="sp-review-stack">
                        ${buatRincianSoalHasilHTML(paket, sub)}
                    </div>
                </section>
            </main>
        </div>
    `;
}

function bukaModalReviewAsesmenSiswa(paketId) {
    const siswa = getSiswaAktifPortal();
    if (!siswa) return;
    const paket = EduDB.get('asesmen_paket', []).find(p => p.id === paketId);
    const sub = EduDB.get('asesmen_jawaban', {})[paketId]?.[siswa.id];
    if (!paket || !sub) {
        showToast('Detail jawaban tidak ditemukan.', 'info');
        return;
    }

    const root = document.getElementById('sp-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalPortalSiswa()">
            <div class="modal-box modal-box-lg" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">${escapeHtml(paket.mapel)} • HASIL ASESMEN ONLINE</span>
                        <h3>${escapeHtml(paket.judulMateri)}</h3>
                        <p>
                            Nilai: <strong>${Math.round(sub.nilaiAkhir ?? 0)}</strong>
                            (${sub.totalPoinDiperoleh}/${sub.totalBobot} poin)
                            ${sub.perluKoreksiUraian ? ' • ⏳ Menunggu koreksi uraian guru' : ' • ✓ Nilai Final'}
                        </p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalPortalSiswa()">✕</button>
                </div>

                <div class="sp-review-stack" style="max-height: 58vh; overflow-y: auto; padding-right: 4px;">
                    ${buatRincianSoalHasilHTML(paket, sub)}
                </div>

                <div class="modal-actions">
                    <button type="button" class="btn btn-primary" onclick="tutupModalPortalSiswa()">Tutup</button>
                </div>
            </div>
        </div>
    `;
}