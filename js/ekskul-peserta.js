/* =========================================================
   TAHAP 17: HUB 4. EKSTRAKURIKULER & 4.1 PESERTA + KONFIGURASI
   (3 PILAR UNIVERSAL + 1 PILAR KETERAMPILAN ADAPTIF — MANUAL)
   ========================================================= */

// 3 Pilar Universal (Otomatis berlaku untuk semua ekstrakurikuler SD)
const EKSKUL_PILAR_UNIVERSAL = [
    {
        id: 'kehadiran',
        nama: 'Kehadiran & Kedisiplinan',
        desc: 'Ketepatan waktu, ketertiban latihan rutin/kegiatan, serta kerapian atribut/seragam.'
    },
    {
        id: 'sikap',
        nama: 'Sikap & Karakter',
        desc: 'Kerja sama tim/regu, sportivitas, kejujuran, kemandirian, dan tanggung jawab.'
    },
    {
        id: 'keaktifan',
        nama: 'Keaktifan / Partisipasi',
        desc: 'Antusiasme mengikuti latihan rutin, praktik lapangan, permainan, maupun pentas/lomba.'
    }
];

// Templat Kategori 1 Pilar Adaptif (Keterampilan & Uji Kecakapan)
const EKSKUL_KATEGORI_TEMPLAT = {
    pramuka: {
        kode: 'pramuka',
        label: 'Kepramukaan (Pramuka)',
        badgeClass: 'ek-kat-pramuka',
        sifatDefault: 'Wajib',
        indikator: [
            'Pengetahuan dasar kepramukaan (kode kehormatan, salam, lambang)',
            'Keterampilan tali-temali dan simpul',
            'Sandi, pionering, peta/kompas, dan P3K',
            'Peraturan Baris-Berbaris (PBB) dan ketangkasan regu'
        ]
    },
    olahraga: {
        kode: 'olahraga',
        label: 'Olahraga & Permainan',
        badgeClass: 'ek-kat-olahraga',
        sifatDefault: 'Pilihan',
        indikator: [
            'Penguasaan teknik dasar cabang olahraga',
            'Kebugaran, kelincahan, dan koordinasi fisik',
            'Pemahaman aturan permainan dan strategi tim'
        ]
    },
    seni_tari: {
        kode: 'seni_tari',
        label: 'Seni Tari & Pertunjukan',
        badgeClass: 'ek-kat-seni',
        sifatDefault: 'Pilihan',
        indikator: [
            'Wiraga (penguasaan teknik dan keluwesan gerak)',
            'Wirama (ketepatan irama, tempo, dan hitungan)',
            'Wirasa (ekspresi, penghayatan, dan percaya diri di panggung)'
        ]
    },
    seni_umum: {
        kode: 'seni_umum',
        label: 'Seni Musik, Rupa & Budaya',
        badgeClass: 'ek-kat-seni',
        sifatDefault: 'Pilihan',
        indikator: [
            'Penguasaan teknik dasar dan media/alat seni',
            'Kreativitas, kerapian, dan orisinalitas karya',
            'Keberanian dan penguasaan penyajian/pentas'
        ]
    },
    keagamaan: {
        kode: 'keagamaan',
        label: 'Keagamaan, Tahfidz & Literasi',
        badgeClass: 'ek-kat-agama',
        sifatDefault: 'Pilihan',
        indikator: [
            'Kelancaran bacaan, hafalan, atau penguasaan materi',
            'Ketepatan kaidah (tajwid / konsep dasar)',
            'Penerapan praktik ibadah atau karya literasi'
        ]
    },
    kustom: {
        kode: 'kustom',
        label: 'Kustom Bebas (Ekskul Khas Sekolah)',
        badgeClass: 'ek-kat-kustom',
        sifatDefault: 'Pilihan',
        indikator: [
            'Penguasaan pengetahuan dasar bidang ekstrakurikuler',
            'Keterampilan praktik dan ketuntasan latihan'
        ]
    }
};

// Deteksi otomatis kategori berdasarkan nama ekstrakurikuler dari 1.3 Data Kelas
function deteksiKategoriEkskul(namaEkskul = '') {
    const n = String(namaEkskul).toLowerCase();
    if (n.includes('pramuka') || n.includes('siaga') || n.includes('penggalang') || n.includes('kepanduan')) {
        return 'pramuka';
    }
    if (n.includes('tari') || n.includes('dance')) {
        return 'seni_tari';
    }
    if (
        n.includes('voli') || n.includes('bola') || n.includes('futsal') || n.includes('basket') ||
        n.includes('silat') || n.includes('karate') || n.includes('taekwondo') || n.includes('badminton') ||
        n.includes('bulu tangkis') || n.includes('renang') || n.includes('atletik') || n.includes('tenis')
    ) {
        return 'olahraga';
    }
    if (
        n.includes('musik') || n.includes('drumband') || n.includes('drum band') || n.includes('lukis') ||
        n.includes('gambar') || n.includes('suara') || n.includes('seni') || n.includes('teater') || n.includes('batik')
    ) {
        return 'seni_umum';
    }
    if (
        n.includes('tahfidz') || n.includes('btq') || n.includes('ngaji') || n.includes('qira') ||
        n.includes('kaligrafi') || n.includes('rohani') || n.includes('sains') || n.includes('literasi') || n.includes('inggris')
    ) {
        return 'keagamaan';
    }
    return 'kustom';
}

// Menentukan golongan Pramuka default berdasarkan kelas SD yang aktif di sistem
function getDefaultGolonganPramuka() {
    if (typeof getKokuConfig === 'function') {
        const kls = getKokuConfig().kelasSD;
        if (['I', 'II', 'III'].includes(kls)) return 'Siaga';
    }
    return 'Penggalang'; // Default Kelas IV-VI
}

// Mengambil atau membuat konfigurasi default untuk 1 ekstrakurikuler (dipakai di Tahap 17, 18, 19)
function getOrInitEkskulConfig(ekskulObj) {
    const semuaCfg = EduDB.get('ekskul_config', {});
    if (semuaCfg[ekskulObj.id]) {
        const saved = semuaCfg[ekskulObj.id];
        return {
            ekskulId: ekskulObj.id,
            sifat: saved.sifat || 'Pilihan',
            kategori: EKSKUL_KATEGORI_TEMPLAT[saved.kategori] ? saved.kategori : 'kustom',
            golonganPramuka: saved.golonganPramuka || getDefaultGolonganPramuka(),
            indikatorKeterampilan: Array.isArray(saved.indikatorKeterampilan) && saved.indikatorKeterampilan.length > 0
                ? [...saved.indikatorKeterampilan]
                : [...EKSKUL_KATEGORI_TEMPLAT.kustom.indikator],
            pesertaIds: Array.isArray(saved.pesertaIds) ? [...saved.pesertaIds] : [],
            updatedAt: saved.updatedAt || null
        };
    }

    const katAuto = deteksiKategoriEkskul(ekskulObj.nama);
    const tpl = EKSKUL_KATEGORI_TEMPLAT[katAuto];
    return {
        ekskulId: ekskulObj.id,
        sifat: tpl.sifatDefault,
        kategori: katAuto,
        golonganPramuka: getDefaultGolonganPramuka(),
        indikatorKeterampilan: [...tpl.indikator],
        pesertaIds: [],
        updatedAt: null
    };
}

// Mengambil daftar siswa aktif yang terdaftar pada suatu ekskul (tersaring dari 1.1 Data Siswa)
function getPesertaAktifEkskul(ekskulId) {
    const semuaSiswa = EduDB.get('siswa', []);
    const semuaCfg = EduDB.get('ekskul_config', {});
    const ids = semuaCfg[ekskulId]?.pesertaIds || [];
    const idSet = new Set(ids);
    return semuaSiswa.filter(sw => idSet.has(sw.id));
}

// =========================================================
// HUB UTAMA MENU 4: EKSTRAKURIKULER (#/guru/ekstrakurikuler)
// =========================================================
function renderEkskulHub() {
    const daftarEkskul = EduDB.get('ekskul', []);
    const daftarSiswa = EduDB.get('siswa', []);
    const semuaCfg = EduDB.get('ekskul_config', {});
    const semuaPresensiEk = EduDB.get('ekskul_presensi', {});
    const semuaNilaiEk = EduDB.get('ekskul_penilaian', {});

    const siswaIdValid = new Set(daftarSiswa.map(s => s.id));
    let totalKeanggotaan = 0;
    const siswaTerdaftarSet = new Set();

    daftarEkskul.forEach(ek => {
        const ids = (semuaCfg[ek.id]?.pesertaIds || []).filter(id => siswaIdValid.has(id));
        totalKeanggotaan += ids.length;
        ids.forEach(id => siswaTerdaftarSet.add(id));
    });

    const totalPertemuan = Object.values(semuaPresensiEk).reduce(
        (sum, byDate) => sum + Object.keys(byDate || {}).length, 0
    );

    const ekskulDinilaiCount = daftarEkskul.filter(ek => {
        const sem1 = semuaNilaiEk['1']?.[ek.id]?.nilaiSiswa || {};
        const sem2 = semuaNilaiEk['2']?.[ek.id]?.nilaiSiswa || {};
        return Object.keys(sem1).length > 0 || Object.keys(sem2).length > 0;
    }).length;

    const belumIkutCount = Math.max(0, daftarSiswa.length - siswaTerdaftarSet.size);

    const emptyBannerHTML = daftarEkskul.length === 0 ? `
        <section class="panel-card koku-quota-card">
            <div class="rekap-filter-inner">
                <div>
                    <span class="shortcut-tag">SINKRON DENGAN 1.3 DATA KELAS</span>
                    <h2 style="font-size:1.12rem; margin: 4px 0;">Belum Ada Kegiatan Ekstrakurikuler Terdaftar</h2>
                    <p style="font-size:0.88rem; color:var(--text-secondary);">
                        Daftar ekstrakurikuler di sini otomatis menarik data dari <strong>1.3 Ekstrakurikuler</strong> (Data Kelas).
                        Tambahkan Pramuka, Voli, Seni Tari, atau ekskul lain terlebih dahulu.
                    </p>
                </div>
                <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/data-kelas/ekstrakurikuler')">
                    Buka 1.3 Ekstrakurikuler →
                </button>
            </div>
        </section>
    ` : '';

    const content = `
        ${emptyBannerHTML}

        <!-- Statistik Ringkas Ekstrakurikuler -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Cabang Ekstrakurikuler</span>
                <strong class="stat-value">${daftarEkskul.length}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Siswa Terpetakan</span>
                <strong class="stat-value">${siswaTerdaftarSet.size} / ${daftarSiswa.length}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Total Latihan Tercatat</span>
                <strong class="stat-value">${totalPertemuan} Sesi</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Ekskul Sudah Dinilai</span>
                <strong class="stat-value">${ekskulDinilaiCount} / ${daftarEkskul.length}</strong>
            </div>
        </section>

        <!-- 4 Sub-Halaman Modul Ekstrakurikuler -->
        <section class="menu-grid">
            <article class="menu-card" onclick="navigateTo('/guru/ekstrakurikuler/peserta')">
                <div class="menu-card-top">
                    <span class="menu-number">4.1</span>
                    <span class="menu-badge ${belumIkutCount > 0 && daftarSiswa.length > 0 ? 'badge-dev' : 'badge-active'}">
                        ${belumIkutCount > 0 && daftarSiswa.length > 0 ? `${belumIkutCount} Belum Ikut` : `${totalKeanggotaan} Anggota`}
                    </span>
                </div>
                <h3>Peserta & Konfigurasi Penilaian</h3>
                <p>Petakan anggota dari Data Siswa (Wajib/Pilihan) dan atur templat indikator keterampilan adaptif (Pramuka, Olahraga, Tari, Seni, Kustom).</p>
                <div class="menu-card-foot">Atur Peserta & Indikator →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/ekstrakurikuler/presensi')">
                <div class="menu-card-top">
                    <span class="menu-number">4.2</span>
                    <span class="menu-badge badge-active">${totalPertemuan} Pertemuan</span>
                </div>
                <h3>Presensi & Jurnal Latihan</h3>
                <p>Catat kehadiran latihan rutin (Hadir, Sakit, Izin, Alpa), materi latihan, dan tanggal masa lampau yang otomatis terkonversi ke skor kehadiran.</p>
                <div class="menu-card-foot">Buka Presensi Latihan →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/ekstrakurikuler/penilaian')">
                <div class="menu-card-top">
                    <span class="menu-number">4.3</span>
                    <span class="menu-badge badge-active">Skala A/B/C/D</span>
                </div>
                <h3>Penilaian & Uji Kecakapan</h3>
                <p>Nilai 3 pilar universal + indikator keterampilan spesifik, dilengkapi Pelacak SKU/SKK khusus Pramuka dan catatan prestasi/pentas siswa.</p>
                <div class="menu-card-foot">Buka Penilaian Ekskul →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/ekstrakurikuler/rapor')">
                <div class="menu-card-top">
                    <span class="menu-number">4.4</span>
                    <span class="menu-badge badge-active">Rapor Ekskul</span>
                </div>
                <h3>Rekap Nilai & Rapor Ekskul</h3>
                <p>Gabungkan seluruh ekskul yang diikuti tiap siswa per semester lengkap dengan predikat, deskripsi rapor otomatis, ekspor CSV, dan cetak PDF.</p>
                <div class="menu-card-foot">Buka Rekap & Rapor Ekskul →</div>
            </article>
        </section>
    `;

    renderGuruLayout({
        title: '4. Ekstrakurikuler',
        subtitle: 'Pengelolaan peserta, presensi latihan, penilaian keterampilan adaptif (termasuk SKU/SKK Pramuka), dan rapor ekstrakurikuler.',
        backUrl: '/guru/dashboard',
        backLabel: 'Kembali ke Dashboard Guru',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Ekstrakurikuler' }
        ],
        content
    });
}

// =========================================================
// HALAMAN 4.1 PESERTA & KONFIGURASI PENILAIAN
// (#/guru/ekstrakurikuler/peserta)
// =========================================================
let ekskulCfgState = null;

function renderEkskulPesertaPage(params = {}) {
    const daftarEkskul = EduDB.get('ekskul', []);
    const daftarSiswa = EduDB.get('siswa', []);

    if (daftarEkskul.length === 0) {
        renderGuruLayout({
            title: '4.1 Peserta & Konfigurasi Penilaian Ekskul',
            subtitle: 'Sinkron otomatis dengan daftar kegiatan di 1.3 Ekstrakurikuler.',
            backUrl: '/guru/ekstrakurikuler',
            backLabel: 'Kembali ke Ekstrakurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Ekstrakurikuler', url: '/guru/ekstrakurikuler' },
                { label: 'Peserta & Konfigurasi' }
            ],
            content: `
                <section class="empty-page-card">
                    <div class="empty-icon">⛺</div>
                    <h2>Belum Ada Data Ekstrakurikuler</h2>
                    <p>Tambahkan cabang ekstrakurikuler (misal: Pramuka, Bola Voli, Seni Tari) beserta jadwalnya di menu <strong>1.3 Ekstrakurikuler</strong> terlebih dahulu.</p>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/data-kelas/ekstrakurikuler')">
                        Buka 1.3 Ekstrakurikuler →
                    </button>
                </section>
            `
        });
        return;
    }

    const ekskulAktif = daftarEkskul.find(e => e.id === params.ekskul) || daftarEkskul[0];
    const cfgAwal = getOrInitEkskulConfig(ekskulAktif);
    const semuaCfg = EduDB.get('ekskul_config', {});

    // Pastikan pesertaIds hanya menyimpan siswaId yang masih ada di 1.1 Data Siswa
    const siswaValidSet = new Set(daftarSiswa.map(s => s.id));
    cfgAwal.pesertaIds = cfgAwal.pesertaIds.filter(id => siswaValidSet.has(id));

    ekskulCfgState = {
        ...cfgAwal,
        isSaved: Boolean(semuaCfg[ekskulAktif.id]),
        savedAt: semuaCfg[ekskulAktif.id]?.updatedAt || null
    };

    renderEkskulPesertaUI(ekskulAktif, daftarEkskul, daftarSiswa);
}

function sinkronIndikatorDariInput() {
    if (!ekskulCfgState) return;
    ekskulCfgState.indikatorKeterampilan = ekskulCfgState.indikatorKeterampilan.map((lama, idx) => {
        const el = document.getElementById(`ek-ind-${idx}`);
        return el ? el.value : lama;
    });
}

function buatMarkupStatusSimpanEkCfg() {
    if (ekskulCfgState.isSaved) {
        const jam = formatJamSimpan(ekskulCfgState.savedAt);
        return `
            <div class="saved-check-badge">
                <span class="check-circle">✓</span>
                <div>
                    <strong>Konfigurasi & peserta tersimpan</strong>
                    ${jam ? `<span class="saved-time">Pukul ${jam}</span>` : ''}
                </div>
            </div>
        `;
    }
    return `
        <div class="unsaved-info-badge">
            <span class="unsaved-dot"></span>
            <span>Perubahan belum disimpan</span>
        </div>
    `;
}

function perbaruiIndikatorSimpanEkCfg() {
    const html = buatMarkupStatusSimpanEkCfg();
    const topEl = document.getElementById('ekcfg-saved-top');
    const botEl = document.getElementById('ekcfg-saved-bot');
    if (topEl) topEl.innerHTML = html;
    if (botEl) botEl.innerHTML = html;
}

function renderEkskulPesertaUI(ekskulAktif, daftarEkskul, daftarSiswa) {
    const s = ekskulCfgState;
    const semuaCfg = EduDB.get('ekskul_config', {});
    const katInfo = EKSKUL_KATEGORI_TEMPLAT[s.kategori] || EKSKUL_KATEGORI_TEMPLAT.kustom;
    const pesertaSet = new Set(s.pesertaIds);

    // Peta keanggotaan seluruh ekskul untuk menampilkan lencana Multi-Enrollment & Detektor Siswa Belum Ikut
    const ekskulPerSiswa = new Map();
    daftarSiswa.forEach(sw => ekskulPerSiswa.set(sw.id, []));

    daftarEkskul.forEach(ek => {
        const ids = ek.id === ekskulAktif.id
            ? s.pesertaIds
            : (semuaCfg[ek.id]?.pesertaIds || []);
        ids.forEach(swId => {
            if (ekskulPerSiswa.has(swId)) {
                ekskulPerSiswa.get(swId).push({ id: ek.id, nama: ek.nama });
            }
        });
    });

    const siswaBelumIkut = daftarSiswa.filter(sw => (ekskulPerSiswa.get(sw.id) || []).length === 0);

    // 1. Kartu Tab Pemilih Cabang Ekskul (Sinkron 1.3)
    const tabEkskulHTML = daftarEkskul.map(ek => {
        const active = ek.id === ekskulAktif.id;
        const jml = active
            ? s.pesertaIds.length
            : (semuaCfg[ek.id]?.pesertaIds || []).filter(id => daftarSiswa.some(sw => sw.id === id)).length;
        const cfgEk = active ? s : getOrInitEkskulConfig(ek);

        return `
            <button type="button"
                class="ek-tab-card ${active ? 'active' : ''}"
                onclick="navigateTo('/guru/ekstrakurikuler/peserta?ekskul=${ek.id}')">
                <div class="ek-tab-top">
                    <strong>${escapeHtml(ek.nama)}</strong>
                    <span class="ek-sifat-tag ${cfgEk.sifat === 'Wajib' ? 'sifat-wajib' : 'sifat-pilihan'}">${cfgEk.sifat}</span>
                </div>
                <div class="ek-tab-sub">
                    ${escapeHtml(ek.hari || '-')} (${escapeHtml(ek.jamMulai || '')}–${escapeHtml(ek.jamSelesai || '')}) • <strong>${jml} siswa</strong>
                </div>
            </button>
        `;
    }).join('');

    // 2. Detektor Siswa Belum Terdaftar di Ekskul Mana Pun
    const detektorHTML = daftarSiswa.length > 0 ? `
        <section class="panel-card ${siswaBelumIkut.length === 0 ? 'ek-detector-ok' : 'ek-detector-warn'}">
            <div class="ek-detector-head">
                <div>
                    <h3>${siswaBelumIkut.length === 0
                        ? '✓ Seluruh Siswa Sudah Terpetakan ke Ekstrakurikuler'
                        : `Detektor Pemetaan: ${siswaBelumIkut.length} Siswa Belum Terdaftar di Ekskul Mana Pun`}</h3>
                    <p>${siswaBelumIkut.length === 0
                        ? 'Setiap siswa di kelas telah mengikuti minimal satu kegiatan ekstrakurikuler.'
                        : `Klik nama siswa di bawah untuk langsung memasukkannya ke <strong>${escapeHtml(ekskulAktif.nama)}</strong>.`}</p>
                </div>
            </div>
            ${siswaBelumIkut.length > 0 ? `
                <div class="coverage-chip-list" style="margin-top: 10px;">
                    ${siswaBelumIkut.map(sw => `
                        <button type="button" class="coverage-missing-chip"
                            onclick="tambahCepatPesertaEkskul('${sw.id}')">
                            + ${escapeHtml(sw.nama)}
                        </button>
                    `).join('')}
                </div>
            ` : ''}
        </section>
    ` : '';

    // 3. Editor Indikator Keterampilan Adaptif (Pilar ke-4)
    const indikatorRowsHTML = s.indikatorKeterampilan.map((teks, idx) => `
        <div class="ek-ind-row">
            <span class="pair-num">${idx + 1}</span>
            <input type="text"
                id="ek-ind-${idx}"
                class="form-control"
                placeholder="Tulis aspek keterampilan yang dinilai..."
                value="${escapeHtml(teks)}"
                oninput="ubahTeksIndikatorEk(${idx}, this.value)">
            <button type="button"
                class="btn-sm btn-soft-danger"
                onclick="hapusIndikatorEk(${idx})"
                ${s.indikatorKeterampilan.length <= 1 ? 'disabled title="Minimal 1 indikator keterampilan"' : ''}>
                ✕
            </button>
        </div>
    `).join('');

    // 4. Daftar Checkbox Anggota Siswa (Multi-Enrollment)
    const daftarPesertaHTML = daftarSiswa.length === 0
        ? `<div class="table-empty-box">Belum ada data siswa. Tambahkan siswa di <strong>1.1 Data Siswa</strong> terlebih dahulu.</div>`
        : `
            <div class="ek-member-grid">
                ${daftarSiswa.map((sw, idx) => {
                    const checked = pesertaSet.has(sw.id);
                    const ekskulLain = (ekskulPerSiswa.get(sw.id) || []).filter(item => item.id !== ekskulAktif.id);

                    return `
                        <label class="ek-member-item ${checked ? 'is-selected' : ''}" id="ek-mem-lbl-${sw.id}">
                            <input type="checkbox"
                                ${checked ? 'checked' : ''}
                                onchange="togglePesertaEkskul('${sw.id}', this.checked)">
                            <span class="ek-mem-check">${checked ? '✓' : ''}</span>
                            <div class="ek-mem-info">
                                <div class="ek-mem-name">${idx + 1}. ${escapeHtml(sw.nama)}</div>
                                <div class="ek-mem-meta">
                                    <span>NISN: ${escapeHtml(sw.nisn || '-')} • ${sw.jk === 'L' ? 'L' : 'P'}</span>
                                    ${ekskulLain.length > 0
                                        ? `<div class="ek-other-tags">${ekskulLain.map(l => `<span class="ek-other-pill">${escapeHtml(l.nama)}</span>`).join('')}</div>`
                                        : ''}
                                </div>
                            </div>
                        </label>
                    `;
                }).join('')}
            </div>
        `;

    const content = `
        <!-- PILIH CABANG EKSTRAKURIKULER (SINKRON 1.3 DATA KELAS) -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Pilih Cabang Ekstrakurikuler (${daftarEkskul.length} Kegiatan)</h2>
                    <p>Daftar ini sinkron langsung dengan <strong>1.3 Ekstrakurikuler</strong> pada Data Kelas.</p>
                </div>
                <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/data-kelas/ekstrakurikuler')">
                    + Tambah / Atur Jadwal di 1.3
                </button>
            </div>

            <div class="ek-tabs-grid">
                ${tabEkskulHTML}
            </div>
        </section>

        ${detektorHTML}

        <!-- PANEL 1: KONFIGURASI PENILAIAN (3 PILAR UNIVERSAL + 1 PILAR ADAPTIF) -->
        <section class="panel-card builder-editor-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <div class="sesi-badges-row" style="margin-bottom:6px;">
                        <span class="koku-bentuk-pill ${katInfo.badgeClass}">${katInfo.label}</span>
                        <span class="day-badge">${escapeHtml(ekskulAktif.hari || '-')} • ${escapeHtml(ekskulAktif.jamMulai || '')}–${escapeHtml(ekskulAktif.jamSelesai || '')}</span>
                        ${ekskulAktif.pembina ? `<span class="bentuk-chip">Pembina: ${escapeHtml(ekskulAktif.pembina)}</span>` : ''}
                    </div>
                    <h2>1. Konfigurasi Penilaian — ${escapeHtml(ekskulAktif.nama)}</h2>
                    <p>Menggunakan kerangka <strong>3 Pilar Universal</strong> ditambah <strong>1 Pilar Keterampilan Adaptif</strong> yang bebas disesuaikan.</p>
                </div>

                <div id="ekcfg-saved-top">
                    ${buatMarkupStatusSimpanEkCfg()}
                </div>
            </div>

            <!-- Pengaturan Sifat & Kategori Templat -->
            <div class="form-grid-4" style="margin-bottom: 16px;">
                <div class="form-group">
                    <label for="ek-cfg-sifat">Sifat Keikutsertaan</label>
                    <select id="ek-cfg-sifat" class="form-control" onchange="ubahSifatEkskul(this.value)">
                        <option value="Wajib" ${s.sifat === 'Wajib' ? 'selected' : ''}>Wajib (Semua Siswa)</option>
                        <option value="Pilihan" ${s.sifat === 'Pilihan' ? 'selected' : ''}>Pilihan (Minat & Bakat)</option>
                    </select>
                </div>

                <div class="form-group span-2">
                    <label for="ek-cfg-kategori">Kategori Templat Indikator Keterampilan</label>
                    <select id="ek-cfg-kategori" class="form-control" onchange="ubahKategoriEkskul(this.value)">
                        ${Object.values(EKSKUL_KATEGORI_TEMPLAT).map(k => `
                            <option value="${k.kode}" ${s.kategori === k.kode ? 'selected' : ''}>${k.label}</option>
                        `).join('')}
                    </select>
                </div>

                <div class="form-group" style="display:flex; align-items:flex-end;">
                    <button type="button" class="btn btn-secondary btn-full" onclick="muatUlangTemplatIndikator()">
                        ↻ Muat Templat
                    </button>
                </div>
            </div>

            <!-- Panel Khusus Kepramukaan (Otomatis Muncul Hanya untuk Kategori Pramuka) -->
            ${s.kategori === 'pramuka' ? `
                <div class="ek-pramuka-box">
                    <div class="ek-pramuka-head">
                        <div>
                            <span class="shortcut-tag" style="background:#fef3c7; color:#92400e;">MODE KHUSUS KEPRAMUKAAN AKTIF</span>
                            <h3>Pengaturan Golongan & Uji Kecakapan (SKU / SKK)</h3>
                            <p>Pelacak kenaikan tingkat <strong>SKU</strong> dan catatan <strong>SKK/TKK</strong> otomatis tersedia pada halaman <strong>4.3 Penilaian</strong>.</p>
                        </div>
                        <div class="ek-golongan-switch">
                            <button type="button" class="mode-btn ${s.golonganPramuka === 'Siaga' ? 'active' : ''}" onclick="ubahGolonganPramuka('Siaga')">
                                Siaga (Kls I–III: Mula, Bantu, Tata)
                            </button>
                            <button type="button" class="mode-btn ${s.golonganPramuka === 'Penggalang' ? 'active' : ''}" onclick="ubahGolonganPramuka('Penggalang')">
                                Penggalang (Kls IV–VI: Ramu, Rakit, Terap)
                            </button>
                        </div>
                    </div>
                </div>
            ` : ''}

            <!-- Tampilan Ringkas 3 Pilar Universal -->
            <div class="koku-subpanel">
                <label class="koku-subpanel-title">A. 3 Pilar Universal (Otomatis Dinilai di Semua Cabang — Skala 1–4 / A–D)</label>
                <div class="ek-universal-grid">
                    ${EKSKUL_PILAR_UNIVERSAL.map((p, idx) => `
                        <div class="ek-universal-card">
                            <span class="menu-number">U${idx + 1}</span>
                            <div>
                                <strong>${p.nama}</strong>
                                <p>${p.desc}</p>
                            </div>
                        </div>
                    `).join('')}
                </div>
            </div>

            <!-- Editor 1 Pilar Adaptif (Indikator Keterampilan Khusus) -->
            <div class="koku-subpanel" style="margin-bottom: 0;">
                <div class="dynamic-head dynamic-head-flex">
                    <div>
                        <label class="koku-subpanel-title" style="margin-bottom: 2px;">
                            B. Pilar Keterampilan Adaptif — ${escapeHtml(ekskulAktif.nama)} (${s.indikatorKeterampilan.length} Indikator)
                        </label>
                        <p>Sunting, hapus, atau tambah aspek keterampilan khusus yang akan dinilai pembina (maksimal 6 indikator).</p>
                    </div>
                    <button type="button" class="btn-sm btn-soft-primary" onclick="tambahIndikatorEk()"
                        ${s.indikatorKeterampilan.length >= 6 ? 'disabled' : ''}>
                        + Tambah Indikator
                    </button>
                </div>

                <div class="ek-ind-stack">
                    ${indikatorRowsHTML}
                </div>
            </div>
        </section>

        <!-- PANEL 2: PEMETAAN ANGGOTA / PESERTA EKSKUL -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>2. Daftar Anggota — ${escapeHtml(ekskulAktif.nama)} (<span id="ek-member-count">${s.pesertaIds.length}</span> / ${daftarSiswa.length} Siswa)</h2>
                    <p>Centang siswa yang mengikuti ekstrakurikuler ini. Satu siswa dapat mengikuti lebih dari satu ekstrakurikuler (Wajib + Pilihan).</p>
                </div>

                ${daftarSiswa.length > 0 ? `
                    <div class="action-group">
                        <button type="button" class="btn-sm btn-soft-primary" onclick="pilihSemuaPesertaEkskul(true)">
                            ✓ Pilih Semua Siswa
                        </button>
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="pilihSemuaPesertaEkskul(false)">
                            Kosongkan
                        </button>
                    </div>
                ` : ''}
            </div>

            ${daftarPesertaHTML}

            <div class="presensi-save-bar">
                <div id="ekcfg-saved-bot">
                    ${buatMarkupStatusSimpanEkCfg()}
                </div>
                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="simpanKonfigurasiEkskul('/guru/ekstrakurikuler/presensi?ekskul=${ekskulAktif.id}')">
                        Simpan & Ke 4.2 Presensi →
                    </button>
                    <button type="button" class="btn btn-primary btn-save-presensi" onclick="simpanKonfigurasiEkskul(null)">
                        ✓ Simpan Peserta & Konfigurasi
                    </button>
                </div>
            </div>
        </section>
    `;

    renderGuruLayout({
        title: '4.1 Peserta & Konfigurasi Penilaian',
        subtitle: `Pemetaan anggota dan penyusunan indikator keterampilan untuk ${ekskulAktif.nama}.`,
        backUrl: '/guru/ekstrakurikuler',
        backLabel: 'Kembali ke Ekstrakurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Ekstrakurikuler', url: '/guru/ekstrakurikuler' },
            { label: 'Peserta & Konfigurasi' }
        ],
        content
    });
}

// =========================================================
// AKSI INTERAKTIF HALAMAN 4.1
// =========================================================
function renderUlangEkskulCfg() {
    const daftarEkskul = EduDB.get('ekskul', []);
    const daftarSiswa = EduDB.get('siswa', []);
    const ekskulAktif = daftarEkskul.find(e => e.id === ekskulCfgState.ekskulId) || daftarEkskul[0];
    if (ekskulAktif) {
        renderEkskulPesertaUI(ekskulAktif, daftarEkskul, daftarSiswa);
    }
}

function ubahSifatEkskul(val) {
    sinkronIndikatorDariInput();
    ekskulCfgState.sifat = val;
    ekskulCfgState.isSaved = false;
    renderUlangEkskulCfg();
}

function ubahKategoriEkskul(katBaru) {
    sinkronIndikatorDariInput();
    const tpl = EKSKUL_KATEGORI_TEMPLAT[katBaru] || EKSKUL_KATEGORI_TEMPLAT.kustom;
    ekskulCfgState.kategori = katBaru;
    ekskulCfgState.sifat = tpl.sifatDefault;
    ekskulCfgState.indikatorKeterampilan = [...tpl.indikator];
    ekskulCfgState.isSaved = false;
    showToast(`Templat indikator "${tpl.label}" diterapkan. Anda bebas menyunting butirnya.`, 'info');
    renderUlangEkskulCfg();
}

function muatUlangTemplatIndikator() {
    const tpl = EKSKUL_KATEGORI_TEMPLAT[ekskulCfgState.kategori] || EKSKUL_KATEGORI_TEMPLAT.kustom;
    ekskulCfgState.indikatorKeterampilan = [...tpl.indikator];
    ekskulCfgState.isSaved = false;
    showToast(`Indikator dikembalikan ke standar "${tpl.label}".`, 'info');
    renderUlangEkskulCfg();
}

function ubahGolonganPramuka(gol) {
    sinkronIndikatorDariInput();
    ekskulCfgState.golonganPramuka = gol;
    ekskulCfgState.isSaved = false;
    renderUlangEkskulCfg();
}

function ubahTeksIndikatorEk(idx, val) {
    ekskulCfgState.indikatorKeterampilan[idx] = val;
    if (ekskulCfgState.isSaved) {
        ekskulCfgState.isSaved = false;
        perbaruiIndikatorSimpanEkCfg();
    }
}

function tambahIndikatorEk() {
    sinkronIndikatorDariInput();
    if (ekskulCfgState.indikatorKeterampilan.length >= 6) {
        showToast('Maksimal 6 indikator keterampilan agar penilaian tetap ringkas.', 'warning');
        return;
    }
    ekskulCfgState.indikatorKeterampilan.push('');
    ekskulCfgState.isSaved = false;
    renderUlangEkskulCfg();
}

function hapusIndikatorEk(idx) {
    sinkronIndikatorDariInput();
    if (ekskulCfgState.indikatorKeterampilan.length <= 1) return;
    ekskulCfgState.indikatorKeterampilan.splice(idx, 1);
    ekskulCfgState.isSaved = false;
    renderUlangEkskulCfg();
}

function togglePesertaEkskul(siswaId, isChecked) {
    const idx = ekskulCfgState.pesertaIds.indexOf(siswaId);
    if (isChecked && idx === -1) {
        ekskulCfgState.pesertaIds.push(siswaId);
    } else if (!isChecked && idx !== -1) {
        ekskulCfgState.pesertaIds.splice(idx, 1);
    }

    const lbl = document.getElementById(`ek-mem-lbl-${siswaId}`);
    if (lbl) {
        lbl.classList.toggle('is-selected', isChecked);
        const box = lbl.querySelector('.ek-mem-check');
        if (box) box.textContent = isChecked ? '✓' : '';
    }

    const countEl = document.getElementById('ek-member-count');
    if (countEl) countEl.textContent = ekskulCfgState.pesertaIds.length;

    ekskulCfgState.isSaved = false;
    perbaruiIndikatorSimpanEkCfg();
}

function tambahCepatPesertaEkskul(siswaId) {
    sinkronIndikatorDariInput();
    if (!ekskulCfgState.pesertaIds.includes(siswaId)) {
        ekskulCfgState.pesertaIds.push(siswaId);
    }
    ekskulCfgState.isSaved = false;
    renderUlangEkskulCfg();
}

function pilihSemuaPesertaEkskul(pilihSemua) {
    sinkronIndikatorDariInput();
    const daftarSiswa = EduDB.get('siswa', []);
    ekskulCfgState.pesertaIds = pilihSemua ? daftarSiswa.map(s => s.id) : [];
    ekskulCfgState.isSaved = false;
    showToast(pilihSemua ? 'Seluruh siswa dipilih sebagai anggota.' : 'Pilihan anggota dikosongkan.', 'info');
    renderUlangEkskulCfg();
}

function simpanKonfigurasiEkskul(redirectUrl = null) {
    sinkronIndikatorDariInput();
    const s = ekskulCfgState;

    const indikatorBersih = s.indikatorKeterampilan
        .map(t => (t || '').trim())
        .filter(Boolean);

    if (indikatorBersih.length === 0) {
        showToast('Isi minimal 1 indikator keterampilan khusus.', 'warning');
        return;
    }

    const semuaCfg = EduDB.get('ekskul_config', {});
    const now = new Date().toISOString();

    semuaCfg[s.ekskulId] = {
        ekskulId: s.ekskulId,
        sifat: s.sifat,
        kategori: s.kategori,
        golonganPramuka: s.golonganPramuka,
        indikatorKeterampilan: indikatorBersih,
        pesertaIds: [...new Set(s.pesertaIds)],
        updatedAt: now
    };

    EduDB.set('ekskul_config', semuaCfg);

    s.indikatorKeterampilan = indikatorBersih;
    s.isSaved = true;
    s.savedAt = now;
    showToast(`✓ Konfigurasi & ${s.pesertaIds.length} peserta berhasil disimpan!`, 'success');

    if (redirectUrl) {
        navigateTo(redirectUrl);
    } else {
        renderUlangEkskulCfg();
    }
}