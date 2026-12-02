/* =========================================================
   TAHAP 55: HALAMAN SARANA DAN PRASARANA (PORTAL KEPSEK)
   - DASHBOARD SKOR KELAYAKAN ASET & GRAFIK DONAT SVG (4 TINGKAT)
   - SUB-TAB 1: DATA RUANG KELAS (SINKRON ROMBEL & SMART CAPACITY)
                + KONDISI FASILITAS UMUM SEKOLAH
   - SUB-TAB 2: DATA PERPUSTAKAAN, KOMPOSISI KOLEKSI & RASIO BUKU
   ========================================================= */

const KS_SARPRAS_DB_KEY = 'kepsek_sarpras_v1';

const KS_SARPRAS_KONDISI = {
    baik:         { code: 'baik',         label: 'Baik',         short: 'Baik',         weight: 100, color: '#059669', cls: 'sp-k-baik',   ico: '🟢' },
    rusak_ringan: { code: 'rusak_ringan', label: 'Rusak Ringan', short: 'R. Ringan',    weight: 75,  color: '#eab308', cls: 'sp-k-ringan', ico: '🟡' },
    rusak_sedang: { code: 'rusak_sedang', label: 'Rusak Sedang', short: 'R. Sedang',    weight: 40,  color: '#f97316', cls: 'sp-k-sedang', ico: '🟠' },
    rusak_berat:  { code: 'rusak_berat',  label: 'Rusak Berat',  short: 'R. Berat',     weight: 10,  color: '#dc2626', cls: 'sp-k-berat',  ico: '🔴' }
};
window.KS_SARPRAS_KONDISI = KS_SARPRAS_KONDISI;

const KS_SARPRAS_SUMBER_DANA = [
    'BOS Reguler',
    'BOS Kinerja',
    'DAK / Bantuan Dinas Pendidikan',
    'APBD / Pemerintah Daerah',
    'Hibah / Komite Sekolah',
    'Swadaya / Lainnya'
];
window.KS_SARPRAS_SUMBER_DANA = KS_SARPRAS_SUMBER_DANA;

const KS_SARPRAS_KATEGORI_FAS = [
    'Ruang Pimpinan & GTK',
    'Sanitasi & Toilet',
    'Kesehatan & Ibadah',
    'Olahraga & Upacara',
    'Lingkungan & Kebun Sekolah',
    'Utilitas (Air, Listrik, Internet)',
    'Penunjang Lainnya'
];

const KS_SARPRAS_PRESET_FASILITAS = [
    { nama: 'Ruang Kepala Sekolah',       kategori: 'Ruang Pimpinan & GTK',            jumlah: 1, luas: 24,  kondisi: 'baik' },
    { nama: 'Ruang Guru & Tata Usaha',    kategori: 'Ruang Pimpinan & GTK',            jumlah: 1, luas: 42,  kondisi: 'baik' },
    { nama: 'Ruang UKS',                  kategori: 'Kesehatan & Ibadah',              jumlah: 1, luas: 16,  kondisi: 'baik' },
    { nama: 'Toilet / Jamban Siswa',      kategori: 'Sanitasi & Toilet',               jumlah: 4, luas: 18,  kondisi: 'rusak_ringan' },
    { nama: 'Toilet Guru & Tendik',       kategori: 'Sanitasi & Toilet',               jumlah: 2, luas: 8,   kondisi: 'baik' },
    { nama: 'Musala / Tempat Ibadah',     kategori: 'Kesehatan & Ibadah',              jumlah: 1, luas: 36,  kondisi: 'baik' },
    { nama: 'Lapangan Upacara & Olahraga',kategori: 'Olahraga & Upacara',              jumlah: 1, luas: 300, kondisi: 'baik' },
    { nama: 'Taman & Kebun Sekolah Hijau',kategori: 'Lingkungan & Kebun Sekolah',      jumlah: 1, luas: 80,  kondisi: 'baik' },
    { nama: 'Gudang Penyimpanan',         kategori: 'Penunjang Lainnya',               jumlah: 1, luas: 16,  kondisi: 'rusak_ringan' },
    { nama: 'Instalasi Air Bersih & Listrik', kategori: 'Utilitas (Air, Listrik, Internet)', jumlah: 1, luas: 0, kondisi: 'baik' }
];

// Kait modular untuk Tahap 56 (Inventaris & Pengadaan) & Tahap 57 (Kerusakan & Pemeliharaan)
window.KEPSEK_SARPRAS_TAB_RENDERERS = window.KEPSEK_SARPRAS_TAB_RENDERERS || {};

window._ksSarprasState = {
    activeTab: 'fasilitas', // 'fasilitas' | 'perpustakaan' | 'inventaris' | 'pemeliharaan'
    filterKondisi: 'all',
    searchFas: '',
    editPerpus: false,
    pendingModalFoto: null,
    pendingPerpusFoto: null
};
window._ksSarprasLastCtx = null;

// =========================================================
// 1. HELPER ESCAPE, FORMAT & PENYIMPANAN PER SEKOLAH (schoolId)
// =========================================================
function spEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function spDec(num) {
    const n = Math.round(Number(num || 0) * 10) / 10;
    return String(isFinite(n) ? n : 0).replace('.', ',');
}

function spFormatWaktu(isoStr) {
    if (!isoStr) return '';
    try {
        return new Date(isoStr).toLocaleString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch (e) {
        return String(isoStr).slice(0, 16);
    }
}

function spGetKondisiMeta(code) {
    return KS_SARPRAS_KONDISI[code] || KS_SARPRAS_KONDISI.baik;
}
window.spGetKondisiMeta = spGetKondisiMeta;

function ksSarprasReadAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(KS_SARPRAS_DB_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + KS_SARPRAS_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function ksSarprasWriteAll(mapObj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(KS_SARPRAS_DB_KEY, mapObj);
        } else {
            localStorage.setItem('edusmart_' + KS_SARPRAS_DB_KEY, JSON.stringify(mapObj));
        }
    } catch (e) {
        console.error('[Tahap 55 - Simpan Sarpras]', e);
    }
}

function ksSarprasGetSchoolStore(schoolId) {
    const all = ksSarprasReadAll();
    const cur = (schoolId && all[schoolId]) ? all[schoolId] : {};
    return {
        classrooms: (cur.classrooms && typeof cur.classrooms === 'object') ? cur.classrooms : {},
        extraClassrooms: Array.isArray(cur.extraClassrooms) ? cur.extraClassrooms : [],
        facilities: Array.isArray(cur.facilities) ? cur.facilities : [],
        library: {
            namaRuang: 'Perpustakaan Sekolah',
            pengelola: '',
            luas: 42,
            kondisi: 'baik',
            kapasitasKursi: 24,
            jumlahRak: 6,
            mejaBaca: 6,
            komputerKatalog: 1,
            jamLayanan: 'Senin – Sabtu, 07:30 – 13:00 WITA',
            bukuTeks: 0,
            bukuFiksi: 0,
            bukuNonFiksi: 0,
            bukuReferensi: 0,
            bukuDigital: 0,
            kartuAnggotaAktif: 0,
            catatan: '',
            foto: null,
            locked: false,
            updatedAt: '',
            ...(cur.library || {})
        },
        // Disiapkan terstruktur untuk Tahap 56 & Tahap 57
        inventory:    Array.isArray(cur.inventory) ? cur.inventory : [],
        procurements: Array.isArray(cur.procurements) ? cur.procurements : [],
        damages:      Array.isArray(cur.damages) ? cur.damages : [],
        maintenances: Array.isArray(cur.maintenances) ? cur.maintenances : []
    };
}
window.ksSarprasGetSchoolStore = ksSarprasGetSchoolStore;

function ksSarprasSaveSchoolStore(schoolId, store) {
    if (!schoolId) return;
    const all = ksSarprasReadAll();
    all[schoolId] = store;
    ksSarprasWriteAll(all);
}
window.ksSarprasSaveSchoolStore = ksSarprasSaveSchoolStore;

// Daftar nama ruangan terpadu (dipakai juga di Tahap 56 KIR & Tahap 57 Kerusakan)
function ksSarprasGetRoomOptions(ctx, store) {
    const rooms = [];
    const seen = new Set();
    const addRoom = (name) => {
        const clean = String(name || '').trim();
        if (!clean || seen.has(clean.toLowerCase())) return;
        seen.add(clean.toLowerCase());
        rooms.push(clean);
    };

    (ctx.classes || []).forEach(c => addRoom(`Ruang ${c.namaKelas}`));
    (store?.extraClassrooms || []).forEach(ec => addRoom(ec.nama));
    addRoom(store?.library?.namaRuang || 'Perpustakaan Sekolah');
    (store?.facilities || []).forEach(f => addRoom(f.nama));
    ['Ruang Kepala Sekolah', 'Ruang Guru', 'Ruang UKS', 'Gudang', 'Halaman / Area Umum'].forEach(addRoom);
    return rooms;
}
window.ksSarprasGetRoomOptions = ksSarprasGetRoomOptions;

// =========================================================
// 2. MESIN PENGUMPUL METRIK SARPRAS & SMART CAPACITY CHECK
// =========================================================
function ksSarprasCollectMetrics(ctx) {
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const classes = Array.isArray(ctx.classes) ? ctx.classes : [];
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];

    // 1. Sinkronkan setiap Rombel dengan Data Ruang Kelas & Jumlah Murid Nyata
    let totalSiswaSekolah = 0;
    const syncedClassrooms = classes.map(cls => {
        const waliObj = users.find(u =>
            u.role === 'guru' && u.subRole !== 'Guru Mapel' && u.status !== 'nonaktif' &&
            (u.classId === cls.id || (cls.waliUserId && u.id === cls.waliUserId))
        );
        const rawSiswa = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
            ? EduDB.getForClass(cls.id, 'siswa', [])
            : [];
        const jmlSiswa = Array.isArray(rawSiswa) ? rawSiswa.length : 0;
        totalSiswaSekolah += jmlSiswa;

        const saved = store.classrooms[cls.id] || null;
        const panjang = Number(saved?.panjang || 0);
        const lebar = Number(saved?.lebar || 0);
        const luas = Math.round(panjang * lebar * 10) / 10;
        const kursiLayak = Number(saved?.kursiLayak || 0);
        const mejaLayak = Number(saved?.mejaLayak || 0);

        const rasioLuas = (luas > 0 && jmlSiswa > 0) ? Math.round((luas / jmlSiswa) * 10) / 10 : null;
        const kurangKursi = (saved?.locked && jmlSiswa > 0 && kursiLayak < jmlSiswa) ? (jmlSiswa - kursiLayak) : 0;
        const sempit = Boolean(rasioLuas !== null && rasioLuas < 2);

        return {
            isExtra: false,
            id: cls.id,
            namaRuang: saved?.namaRuang || `Ruang ${cls.namaKelas}`,
            namaKelas: cls.namaKelas,
            fase: cls.fase || '',
            waliNama: waliObj ? waliObj.nama : 'Belum ditetapkan',
            jmlSiswa,
            panjang,
            lebar,
            luas,
            rasioLuas,
            kursiLayak,
            mejaLayak,
            papanTulis: saved?.papanTulis || 'Whiteboard',
            proyektor: Boolean(saved?.proyektor),
            ventilasi: saved?.ventilasi || 'Baik',
            pencahayaan: saved?.pencahayaan || 'Baik',
            kondisi: saved?.kondisi || 'baik',
            kondisiMeta: spGetKondisiMeta(saved?.kondisi || 'baik'),
            tahunRehab: saved?.tahunRehab || '',
            catatan: saved?.catatan || '',
            foto: saved?.foto || null,
            locked: Boolean(saved?.locked),
            updatedAt: saved?.updatedAt || '',
            kurangKursi,
            sempit
        };
    });

    // Sertakan ruang kelas tambahan/manual jika ada
    const extraClassrooms = (store.extraClassrooms || []).map(ec => {
        const luas = Math.round((Number(ec.panjang || 0) * Number(ec.lebar || 0)) * 10) / 10;
        return {
            ...ec,
            isExtra: true,
            namaKelas: ec.namaKelas || 'Ruang Tambahan',
            fase: ec.fase || 'Cadangan',
            waliNama: ec.waliNama || '-',
            jmlSiswa: Number(ec.jmlSiswa || 0),
            luas,
            rasioLuas: null,
            kondisiMeta: spGetKondisiMeta(ec.kondisi || 'baik'),
            kurangKursi: 0,
            sempit: false
        };
    });

    const allClassrooms = [...syncedClassrooms, ...extraClassrooms];

    // 2. Data Perpustakaan & Rasio Buku per Murid
    const lib = store.library;
    const totalBuku =
        (Number(lib.bukuTeks) || 0) +
        (Number(lib.bukuFiksi) || 0) +
        (Number(lib.bukuNonFiksi) || 0) +
        (Number(lib.bukuReferensi) || 0) +
        (Number(lib.bukuDigital) || 0);
    const rasioBukuPerSiswa = totalSiswaSekolah > 0 ? Math.round((totalBuku / totalSiswaSekolah) * 10) / 10 : null;

    // 3. Hitung Distribusi Kondisi 4 Tingkat Dapodik (Ruang Kelas terisi + Perpustakaan terisi + Fasilitas + Inventaris)
    const condCounts = { baik: 0, rusak_ringan: 0, rusak_sedang: 0, rusak_berat: 0 };
    let weightSum = 0;
    let totalRatedUnits = 0;

    const addRated = (code, qty = 1) => {
        const meta = spGetKondisiMeta(code);
        const q = Math.max(1, Number(qty) || 1);
        condCounts[meta.code] += q;
        weightSum += meta.weight * q;
        totalRatedUnits += q;
    };

    allClassrooms.filter(c => c.locked).forEach(c => addRated(c.kondisi, 1));
    if (lib.locked) addRated(lib.kondisi, 1);
    (store.facilities || []).forEach(f => addRated(f.kondisi, 1));
    (store.inventory || []).forEach(inv => addRated(inv.kondisi, 1));

    const healthScore = totalRatedUnits > 0 ? Math.round(weightSum / totalRatedUnits) : null;
    const healthColor = healthScore === null ? '#94a3b8'
        : (healthScore >= 85 ? '#059669' : (healthScore >= 65 ? '#d97706' : '#dc2626'));
    const healthLabel = healthScore === null ? 'Belum Terdata'
        : (healthScore >= 85 ? 'Sangat Layak' : (healthScore >= 65 ? 'Cukup Layak' : 'Perlu Rehabilitasi'));

    const jmlKelasTerdata = allClassrooms.filter(c => c.locked).length;
    const jmlKelasKurangKursi = allClassrooms.filter(c => c.kurangKursi > 0).length;
    const jmlRusakSedangBerat = condCounts.rusak_sedang + condCounts.rusak_berat;
    const jmlLaporanTerbuka = (store.damages || []).filter(d => d.status !== 'selesai').length;

    return {
        store,
        allClassrooms,
        totalSiswaSekolah,
        lib,
        totalBuku,
        rasioBukuPerSiswa,
        condCounts,
        totalRatedUnits,
        healthScore,
        healthColor,
        healthLabel,
        stats: {
            totalKelas: allClassrooms.length,
            jmlKelasTerdata,
            jmlKelasKurangKursi,
            totalFasilitas: (store.facilities || []).length,
            totalInventaris: (store.inventory || []).length,
            totalPengadaan: (store.procurements || []).length,
            jmlRusakSedangBerat,
            jmlLaporanTerbuka
        }
    };
}
window.ksSarprasCollectMetrics = ksSarprasCollectMetrics;

// =========================================================
// 3. GRAFIK DONAT SVG KONDISI ASET 4 TINGKAT DAPODIK
// =========================================================
function spBuildConditionDonutSvgHTML(condCounts, totalRated) {
    const size = 166;
    const cx = size / 2, cy = size / 2, r = 56;
    const circ = 2 * Math.PI * r;

    if (totalRated === 0) {
        return `
            <svg viewBox="0 0 ${size} ${size}" class="ks-sp55-donut-svg" role="img" aria-label="Belum ada data kondisi sarpras">
                <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="18" />
                <text x="${cx}" y="${cy - 3}" text-anchor="middle" font-size="20" font-weight="800" fill="#ffffff">0</text>
                <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="9.5" fill="#cbd5e1">Unit Terdata</text>
            </svg>
        `;
    }

    const segs = Object.values(KS_SARPRAS_KONDISI).map(k => ({
        ...k,
        count: condCounts[k.code] || 0
    })).filter(s => s.count > 0);

    let offset = 0;
    const arcs = segs.map(s => {
        const dash = (s.count / totalRated) * circ;
        const el = `
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none"
                stroke="${s.color}" stroke-width="18"
                stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}"
                stroke-dashoffset="${(-offset).toFixed(2)}"
                transform="rotate(-90 ${cx} ${cy})">
                <title>${spEsc(s.label)}: ${s.count} unit (${Math.round((s.count / totalRated) * 100)}%)</title>
            </circle>
        `;
        offset += dash;
        return el;
    }).join('');

    const pctBaik = Math.round(((condCounts.baik || 0) / totalRated) * 100);
    return `
        <svg viewBox="0 0 ${size} ${size}" class="ks-sp55-donut-svg" role="img" aria-label="Distribusi Kondisi Aset Sekolah">
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="18" />
            ${arcs}
            <text x="${cx}" y="${cy - 3}" text-anchor="middle" font-size="22" font-weight="900" fill="#ffffff">${pctBaik}%</text>
            <text x="${cx}" y="${cy + 14}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#a7f3d0">Kondisi Baik</text>
        </svg>
    `;
}

// =========================================================
// 4. RENDER HALAMAN UTAMA SARANA & PRASARANA (4 SUB-TAB)
// =========================================================
function ksSarprasBuildFullHTML(sess, ctx) {
    const pack = ksSarprasCollectMetrics(ctx);
    const st = window._ksSarprasState;

    const tabs = [
        { id: 'fasilitas',    label: '🏫 Ruang Kelas & Fasilitas',   badge: `${pack.stats.jmlKelasTerdata}/${pack.stats.totalKelas} Kls` },
        { id: 'perpustakaan', label: '📚 Data Perpustakaan',         badge: pack.totalBuku > 0 ? `${pack.totalBuku} Buku` : '' },
        { id: 'inventaris',   label: '📦 Inventaris & Pengadaan',    badge: typeof window.KEPSEK_SARPRAS_TAB_RENDERERS.inventaris === 'function' ? String(pack.stats.totalInventaris) : 'Tahap 56' },
        { id: 'pemeliharaan', label: '🛠️ Kerusakan & Pemeliharaan', badge: typeof window.KEPSEK_SARPRAS_TAB_RENDERERS.pemeliharaan === 'function' ? (pack.stats.jmlLaporanTerbuka > 0 ? String(pack.stats.jmlLaporanTerbuka) : '') : 'Tahap 57' }
    ];

    let tabHTML = '';
    if (st.activeTab === 'fasilitas') {
        tabHTML = ksSarprasBuildTabFasilitasHTML(sess, ctx, pack);
    } else if (st.activeTab === 'perpustakaan') {
        tabHTML = ksSarprasBuildTabPerpustakaanHTML(sess, ctx, pack);
    } else if (st.activeTab === 'inventaris') {
        tabHTML = typeof window.KEPSEK_SARPRAS_TAB_RENDERERS.inventaris === 'function'
            ? window.KEPSEK_SARPRAS_TAB_RENDERERS.inventaris(sess, ctx, pack)
            : ksSarprasBuildUpcomingHTML(
                '📦',
                'Buku Inventaris Barang (KIR per Ruangan) & Pengadaan Barang',
                'Tahap 56',
                'Dilengkapi generator Kode Aset otomatis, cetak Kartu Inventaris Ruangan (KIR) siap tempel di kelas, serta alur Pengadaan Barang (Usulan → Disetujui → Diterima → 1-Klik Masuk Buku Inventaris).'
            );
    } else if (st.activeTab === 'pemeliharaan') {
        tabHTML = typeof window.KEPSEK_SARPRAS_TAB_RENDERERS.pemeliharaan === 'function'
            ? window.KEPSEK_SARPRAS_TAB_RENDERERS.pemeliharaan(sess, ctx, pack)
            : ksSarprasBuildUpcomingHTML(
                '🛠️',
                'Laporan Kerusakan (Foto Before) & Pemeliharaan Fasilitas (Foto After)',
                'Tahap 57',
                'Alur tertutup (Closed-Loop): catat kerusakan beserta foto bukti & tingkat bahaya, ubah 1-klik ke jadwal Pemeliharaan atau usulan Pengadaan, lalu unggah foto sesudah perbaikan untuk memulihkan kondisi fasilitas otomatis.'
            );
    }

    return `
        <!-- Hero Kesehatan Aset & Grafik Donat 4 Tingkat Kondisi -->
        <section class="ks-mv52-hero-card no-print">
            <div class="ks-mv52-hero-left">
                <span class="ks-hero-eyebrow" style="background:rgba(16,185,129,0.2); border-color:rgba(16,185,129,0.45); color:#a7f3d0;">
                    MANAJEMEN ASET & FASILITAS • ${spEsc(ctx.school.nama.toUpperCase())}
                </span>
                <h2>Skor Kelayakan Sarpras: ${pack.healthScore !== null ? `${pack.healthScore}% (${pack.healthLabel})` : 'Menunggu Pendataan'}</h2>
                <p>
                    Terpantau <strong>${pack.totalRatedUnits} unit terdata</strong> (Ruang Kelas, Perpustakaan, Fasilitas Umum & Inventaris) menggunakan standar 4 tingkat kondisi Dapodik.
                </p>
                <div class="ks-mv52-hero-pills">
                    <span>🟢 Baik: <strong>${pack.condCounts.baik}</strong></span>
                    <span>🟡 Rusak Ringan: <strong>${pack.condCounts.rusak_ringan}</strong></span>
                    <span>🟠 Rusak Sedang: <strong>${pack.condCounts.rusak_sedang}</strong></span>
                    <span>🔴 Rusak Berat: <strong>${pack.condCounts.rusak_berat}</strong></span>
                </div>
            </div>

            <div class="ks-sp55-hero-right">
                ${spBuildConditionDonutSvgHTML(pack.condCounts, pack.totalRatedUnits)}
            </div>
        </section>

        <section class="ks-gtk-kpi-strip no-print">
            <div class="ks-gtk-kpi">
                <span>Ruang Kelas Terdata</span>
                <strong>${pack.stats.jmlKelasTerdata} / ${pack.stats.totalKelas}</strong>
                <small>${pack.stats.jmlKelasKurangKursi > 0 ? `⚠️ ${pack.stats.jmlKelasKurangKursi} kelas kurang kursi` : `✓ Sinkron ${pack.totalSiswaSekolah} murid`}</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Koleksi Perpustakaan</span>
                <strong>${pack.totalBuku.toLocaleString('id-ID')}</strong>
                <small>${pack.rasioBukuPerSiswa !== null ? `Rasio ${spDec(pack.rasioBukuPerSiswa)} buku / siswa` : 'Total judul & eksemplar'}</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Fasilitas Umum & Aset</span>
                <strong>${pack.stats.totalFasilitas} <small style="display:inline; font-size:0.84rem; color:#0284c7;">• ${pack.stats.totalInventaris} Aset</small></strong>
                <small>Ruang penunjang & inventaris</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Perlu Perbaikan / Rehab</span>
                <strong style="${pack.stats.jmlRusakSedangBerat > 0 ? 'color:#dc2626;' : 'color:#059669;'}">${pack.stats.jmlRusakSedangBerat}</strong>
                <small>Unit berstatus Rusak Sedang / Berat</small>
            </div>
        </section>

        <nav class="ks-gtk-tabs no-print" role="tablist" aria-label="Sub-Menu Sarana dan Prasarana">
            ${tabs.map(t => `
                <button type="button" role="tab"
                    class="ks-gtk-tab-btn ${st.activeTab === t.id ? 'active' : ''}"
                    onclick="ksSarprasSwitchTab('${t.id}')">
                    <span>${t.label}</span>
                    ${t.badge ? `<em class="ks-gtk-tab-badge ${t.badge.startsWith('Tahap') ? 'is-soon' : ''}">${t.badge}</em>` : ''}
                </button>
            `).join('')}
        </nav>

        <div id="ks-sarpras-tab-panel">
            ${tabHTML}
        </div>

        <div id="ks-sarpras-modal-root"></div>
    `;
}

function ksSarprasBuildUpcomingHTML(icon, title, tahapLabel, desc) {
    return `
        <section class="ks-placeholder-card">
            <div class="ks-ph-header">
                <div class="ks-ph-icon" style="background:#d1fae5; color:#047857;">${icon}</div>
                <div class="ks-ph-meta">
                    <div class="ks-ph-badges">
                        <span class="ks-dev-pill">⏳ Siap Diaktifkan pada ${spEsc(tahapLabel)}</span>
                    </div>
                    <h2>${spEsc(title)}</h2>
                    <p>${spEsc(desc)}</p>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 5. SUB-TAB 1: DATA RUANG KELAS & KONDISI FASILITAS UMUM
// =========================================================
function ksSarprasBuildTabFasilitasHTML(sess, ctx, pack) {
    const st = window._ksSarprasState;
    const facilities = pack.store.facilities || [];
    const q = (st.searchFas || '').trim().toLowerCase();

    const filteredFas = facilities.filter(f => {
        if (st.filterKondisi !== 'all' && f.kondisi !== st.filterKondisi) return false;
        if (q) {
            const hay = `${f.nama} ${f.kategori} ${f.catatan || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    // A. BAGIAN DATA RUANG KELAS (SINKRON ROMBEL + SMART CAPACITY)
    const classroomsHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:18px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🏫 1. Data Ruang Kelas (Sinkron Otomatis Rombel & Jumlah Murid)</h3>
                        <span class="ks-pf-lock-badge is-locked">${pack.stats.jmlKelasTerdata}/${pack.stats.totalKelas} Terdata</span>
                    </div>
                    <p>Jumlah murid dan wali kelas ditarik otomatis. Isi ukuran ruangan dan jumlah meja/kursi untuk mengaktifkan deteksi kapasitas (<em>Smart Capacity Check</em>).</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-outline" onclick="ksSarprasBukaModalKelas('', true)">
                        + Tambah Ruang Kelas Manual
                    </button>
                    <button type="button" class="ks-btn-primary" onclick="window.print()">
                        🖨️ Cetak Rekap Kondisi
                    </button>
                </div>
            </div>

            ${pack.allClassrooms.length === 0 ? `
                <div class="ks-pf-empty-box">
                    Belum ada rombel terdaftar. Klik <strong>+ Tambah Ruang Kelas Manual</strong> untuk mulai mendata ruang kelas sekolah.
                </div>
            ` : `
                <div class="ks-sp55-class-grid">
                    ${pack.allClassrooms.map(c => `
                        <article class="ks-sp55-class-card ${c.locked ? c.kondisiMeta.cls : 'sp-k-empty'}">
                            <div class="ks-sp55-cc-top">
                                <div>
                                    <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
                                        <strong>${spEsc(c.namaRuang)}</strong>
                                        <span class="ks-group-chip">${spEsc(c.fase || 'SD')}</span>
                                    </div>
                                    <div class="siswa-cell-sub">Wali: ${spEsc(c.waliNama)} • <strong>${c.jmlSiswa} siswa</strong></div>
                                </div>
                                ${c.locked
                                    ? `<span class="ks-sp55-kond-pill ${c.kondisiMeta.cls}">${c.kondisiMeta.ico} ${spEsc(c.kondisiMeta.label)}</span>`
                                    : `<span class="ks-pf-lock-badge is-empty">Belum Diisi</span>`}
                            </div>

                            ${c.locked ? `
                                <div class="ks-sp55-cc-metrics">
                                    <div>
                                        <small>Ukuran / Luas</small>
                                        <strong>${c.luas > 0 ? `${spDec(c.panjang)}×${spDec(c.lebar)} m (${spDec(c.luas)} m²)` : '—'}</strong>
                                    </div>
                                    <div>
                                        <small>Rasio Luas</small>
                                        <strong style="${c.sempit ? 'color:#dc2626;' : 'color:#059669;'}">
                                            ${c.rasioLuas !== null ? `${spDec(c.rasioLuas)} m²/sw` : '—'}
                                        </strong>
                                    </div>
                                    <div>
                                        <small>Kursi / Meja Layak</small>
                                        <strong>${c.kursiLayak} kursi • ${c.mejaLayak} meja</strong>
                                    </div>
                                    <div>
                                        <small>Sarana Kelas</small>
                                        <strong>${spEsc(c.papanTulis)}${c.proyektor ? ' • 📽️ Proyektor' : ''}</strong>
                                    </div>
                                </div>

                                ${(c.kurangKursi > 0 || c.sempit) ? `
                                    <div class="ks-sp55-alerts">
                                        ${c.kurangKursi > 0 ? `<span class="ks-sp55-alert-chip">⚠️ Kurang ${c.kurangKursi} Kursi (${c.kursiLayak} vs ${c.jmlSiswa} murid)</span>` : ''}
                                        ${c.sempit ? `<span class="ks-sp55-alert-chip">⚠️ Padat (&lt; 2 m²/siswa)</span>` : ''}
                                    </div>
                                ` : ''}

                                ${c.catatan ? `<p class="ks-sp55-note">📝 ${spEsc(c.catatan)}</p>` : ''}
                            ` : `
                                <p class="ks-pf-empty-txt" style="margin:10px 0; font-size:0.8rem;">
                                    Klik tombol di bawah untuk melengkapi ukuran ruang, kondisi fisik, kursi/meja, serta foto kelas.
                                </p>
                            `}

                            <div class="ks-sp55-cc-foot">
                                <div style="display:flex; gap:6px; align-items:center;">
                                    ${c.foto?.fileId ? `
                                        <button type="button" class="btn-sm btn-soft-neutral"
                                            onclick="EduDocViewer.openModal('${spEsc(c.foto.fileId)}', 'Foto ${spEsc(c.namaRuang)}')">
                                            🖼️ Foto
                                        </button>
                                    ` : ''}
                                    ${c.locked ? `<span class="siswa-cell-sub">🔒 Terkunci</span>` : ''}
                                </div>
                                <div style="display:flex; gap:6px;">
                                    <button type="button" class="btn-sm btn-soft-primary"
                                        onclick="ksSarprasBukaModalKelas('${spEsc(c.id)}', ${c.isExtra ? 'true' : 'false'})">
                                        ✏️ ${c.locked ? 'Edit Ruang' : 'Isi Data Ruang'}
                                    </button>
                                    ${c.isExtra ? `
                                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Ruang Tambahan"
                                            onclick="ksSarprasHapusKelasExtra('${spEsc(c.id)}')">🗑️</button>
                                    ` : ''}
                                </div>
                            </div>
                        </article>
                    `).join('')}
                </div>
            `}
        </section>
    `;

    // B. BAGIAN KONDISI FASILITAS UMUM SEKOLAH
    const facilitiesHTML = `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🏛️ 2. Kondisi Fasilitas Umum & Penunjang Sekolah (${facilities.length})</h3>
                    </div>
                    <p>Data kondisi ruang pimpinan/guru, sanitasi toilet, UKS, musala, lapangan, taman sekolah, dan utilitas air/listrik.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    ${facilities.length === 0 ? `
                        <button type="button" class="ks-btn-outline" onclick="ksSarprasMuatPresetFasilitas()">
                            ✨ Isi 10 Fasilitas Standar SD
                        </button>
                    ` : ''}
                    <button type="button" class="ks-btn-primary" onclick="ksSarprasBukaModalFasilitas('')">
                        + Tambah Fasilitas
                    </button>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-sp55-fsearch"
                    placeholder="🔍 Cari nama fasilitas, kategori, atau catatan kondisi..."
                    value="${spEsc(st.searchFas)}"
                    oninput="ksSarprasSetFilter('searchFas', this.value)">

                <select class="form-control ks-gtk-sel" style="max-width:210px;" onchange="ksSarprasSetFilter('filterKondisi', this.value)">
                    <option value="all" ${st.filterKondisi === 'all' ? 'selected' : ''}>Semua Kondisi (${facilities.length})</option>
                    ${Object.values(KS_SARPRAS_KONDISI).map(k => `<option value="${k.code}" ${st.filterKondisi === k.code ? 'selected' : ''}>${k.ico} ${k.label}</option>`).join('')}
                </select>
            </div>

            ${filteredFas.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:26px;">
                    ${facilities.length === 0
                        ? 'Belum ada fasilitas penunjang tercatat. Klik <strong>✨ Isi 10 Fasilitas Standar SD</strong> untuk mengisi cepat atau klik <strong>+ Tambah Fasilitas</strong>.'
                        : 'Tidak ada fasilitas yang cocok dengan filter kondisi atau pencarian Anda.'}
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:36px;" class="col-center">No</th>
                                <th style="min-width:190px;">Nama Fasilitas & Kategori</th>
                                <th style="width:75px;" class="col-center">Unit</th>
                                <th style="width:85px;" class="col-center">Luas</th>
                                <th style="width:130px;" class="col-center">Kondisi</th>
                                <th style="min-width:170px;">Catatan / Tahun</th>
                                <th style="width:140px;" class="col-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filteredFas.map((f, idx) => {
                                const km = spGetKondisiMeta(f.kondisi);
                                return `
                                    <tr>
                                        <td class="col-center">${idx + 1}</td>
                                        <td>
                                            <strong>${spEsc(f.nama)}</strong>
                                            <div class="siswa-cell-sub">${spEsc(f.kategori)}</div>
                                        </td>
                                        <td class="col-center"><strong>${spEsc(f.jumlah || 1)}</strong></td>
                                        <td class="col-center">${Number(f.luas) > 0 ? `${spDec(f.luas)} m²` : '—'}</td>
                                        <td class="col-center"><span class="ks-sp55-kond-pill ${km.cls}">${km.ico} ${spEsc(km.label)}</span></td>
                                        <td>
                                            ${f.catatan ? `<div style="font-size:0.8rem;">${spEsc(f.catatan)}</div>` : '<span class="ks-pf-empty-txt">—</span>'}
                                            ${f.tahunBangun ? `<div class="siswa-cell-sub">Thn: ${spEsc(f.tahunBangun)}${f.sumberDana ? ' • ' + spEsc(f.sumberDana) : ''}</div>` : ''}
                                        </td>
                                        <td class="col-center">
                                            <div style="display:inline-flex; gap:5px; align-items:center;">
                                                ${f.foto?.fileId ? `
                                                    <button type="button" class="btn-sm btn-soft-neutral" title="Lihat Foto"
                                                        onclick="EduDocViewer.openModal('${spEsc(f.foto.fileId)}', 'Foto ${spEsc(f.nama)}')">🖼️</button>
                                                ` : ''}
                                                <button type="button" class="btn-sm btn-soft-primary"
                                                    onclick="ksSarprasBukaModalFasilitas('${spEsc(f.id)}')">✏️ Edit</button>
                                                <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus"
                                                    onclick="ksSarprasHapusFasilitas('${spEsc(f.id)}')">🗑️</button>
                                            </div>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </section>
    `;

    // C. LEMBAR CETAK REKAP KONDISI RUANG KELAS & FASILITAS (HEMAT TINTA)
    const printHTML = `
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>REKAPITULASI DATA RUANG KELAS & KONDISI FASILITAS SEKOLAH</h1>
            <h2>${spEsc(ctx.school.nama)} (NPSN: ${spEsc(ctx.school.npsn)})</h2>
            <p>
                Skor Kelayakan Sarpras: <strong>${pack.healthScore !== null ? pack.healthScore + '% (' + pack.healthLabel + ')' : '-'}</strong> •
                Baik: ${pack.condCounts.baik} | R.Ringan: ${pack.condCounts.rusak_ringan} | R.Sedang: ${pack.condCounts.rusak_sedang} | R.Berat: ${pack.condCounts.rusak_berat} •
                Dicetak: ${spEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}
            </p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <h4 style="margin:0 0 6px;">I. Data Ruang Kelas (${pack.allClassrooms.length} Ruang)</h4>
            <table class="data-table" style="margin-bottom:14px;">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th>Ruang Kelas & Wali</th>
                        <th class="col-center">Siswa</th>
                        <th class="col-center">Luas (m²)</th>
                        <th class="col-center">Kursi/Meja</th>
                        <th class="col-center">Kondisi</th>
                        <th>Catatan</th>
                    </tr>
                </thead>
                <tbody>
                    ${pack.allClassrooms.map((c, i) => `
                        <tr>
                            <td class="col-center">${i + 1}</td>
                            <td><strong>${spEsc(c.namaRuang)}</strong><br><small>${spEsc(c.waliNama)}</small></td>
                            <td class="col-center">${c.jmlSiswa}</td>
                            <td class="col-center">${c.luas > 0 ? spDec(c.luas) : '-'}</td>
                            <td class="col-center">${c.locked ? `${c.kursiLayak} / ${c.mejaLayak}` : '-'}</td>
                            <td class="col-center"><strong>${c.locked ? spEsc(c.kondisiMeta.label) : 'Belum Diisi'}</strong></td>
                            <td><small>${spEsc(c.catatan || (c.kurangKursi > 0 ? `Kurang ${c.kurangKursi} kursi` : '-'))}</small></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <h4 style="margin:0 0 6px;">II. Kondisi Fasilitas Umum & Penunjang (${facilities.length} Fasilitas)</h4>
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th>Nama Fasilitas & Kategori</th>
                        <th class="col-center">Unit</th>
                        <th class="col-center">Luas (m²)</th>
                        <th class="col-center">Kondisi</th>
                        <th>Keterangan</th>
                    </tr>
                </thead>
                <tbody>
                    ${facilities.length === 0
                        ? `<tr><td colspan="6" class="col-center">Belum ada fasilitas penunjang tercatat.</td></tr>`
                        : facilities.map((f, i) => `
                            <tr>
                                <td class="col-center">${i + 1}</td>
                                <td><strong>${spEsc(f.nama)}</strong><br><small>${spEsc(f.kategori)}</small></td>
                                <td class="col-center">${spEsc(f.jumlah || 1)}</td>
                                <td class="col-center">${Number(f.luas) > 0 ? spDec(f.luas) : '-'}</td>
                                <td class="col-center"><strong>${spEsc(spGetKondisiMeta(f.kondisi).label)}</strong></td>
                                <td><small>${spEsc(f.catatan || '-')}</small></td>
                            </tr>
                        `).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Mengetahui,<br>Kepala ${spEsc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${spEsc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;

    return classroomsHTML + facilitiesHTML + printHTML;
}

// =========================================================
// 6. SUB-TAB 2: DATA PERPUSTAKAAN, KOMPOSISI KOLEKSI & RASIO BUKU
// =========================================================
function ksSarprasBuildTabPerpustakaanHTML(sess, ctx, pack) {
    const lib = pack.lib;
    const st = window._ksSarprasState;
    const km = spGetKondisiMeta(lib.kondisi);
    const totalBuku = pack.totalBuku;

    const koleksiBreakdown = [
        { label: 'Buku Teks Pelajaran',        val: Number(lib.bukuTeks) || 0,      color: '#0284c7' },
        { label: 'Buku Cerita / Fiksi Anak',   val: Number(lib.bukuFiksi) || 0,     color: '#059669' },
        { label: 'Buku Non-Fiksi / Pengetahuan', val: Number(lib.bukuNonFiksi) || 0, color: '#7c3aed' },
        { label: 'Buku Referensi & Panduan Guru', val: Number(lib.bukuReferensi) || 0, color: '#d97706' },
        { label: 'Koleksi E-Book / Digital',   val: Number(lib.bukuDigital) || 0,   color: '#0d9488' }
    ];
    const maxCol = Math.max(1, ...koleksiBreakdown.map(x => x.val));

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    const badge = st.editPerpus
        ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Edit Perpustakaan</span>`
        : (lib.locked
            ? `<span class="ks-pf-lock-badge is-locked">🔒 Terkunci • Disimpan ${spEsc(spFormatWaktu(lib.updatedAt))}</span>`
            : `<span class="ks-pf-lock-badge is-empty">📝 Belum Dilengkapi</span>`);

    if (lib.foto?.fileId && !st.editPerpus) {
        setTimeout(ksSarprasHydratePerpusFoto, 55);
    }

    return `
        <div class="ks-pf-print-head">
            <h1>PROFIL & REKAPITULASI DATA PERPUSTAKAAN SEKOLAH</h1>
            <h2>${spEsc(ctx.school.nama)} (NPSN: ${spEsc(ctx.school.npsn)})</h2>
            <p>Total Koleksi: <strong>${totalBuku.toLocaleString('id-ID')} Eksemplar</strong> • Rasio: ${pack.rasioBukuPerSiswa !== null ? spDec(pack.rasioBukuPerSiswa) + ' buku/siswa' : '-'} • Dicetak: ${spEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <section class="ks-pf-card ${st.editPerpus ? 'is-editing-card' : ''}">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📚 Data Perpustakaan & Koleksi Literasi Sekolah</h3>
                        ${badge}
                    </div>
                    <p>Kelola profil ruang baca, pengelola, fasilitas perpustakaan, serta komposisi koleksi buku untuk memantau rasio literasi per siswa.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;" class="no-print">
                    ${!st.editPerpus ? `
                        <button type="button" class="ks-pf-edit-btn" onclick="ksSarprasToggleEditPerpus(true)">
                            ✏️ ${lib.locked ? 'Edit Data Perpustakaan' : 'Isi Data Perpustakaan'}
                        </button>
                        <button type="button" class="ks-btn-primary" onclick="window.print()">
                            🖨️ Cetak Data Perpustakaan
                        </button>
                    ` : ''}
                </div>
            </div>

            ${st.editPerpus ? `
                <form onsubmit="ksSarprasSimpanPerpustakaan(event)">
                    <div class="ks-pf-subbox" style="margin-top:0; margin-bottom:14px;">
                        <div class="ks-pf-subbox-title">🏛️ Profil Ruang & Fasilitas Baca</div>
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp-lib-nama">Nama Perpustakaan *</label>
                                <input type="text" id="sp-lib-nama" class="form-control" value="${spEsc(lib.namaRuang)}" required>
                            </div>
                            <div class="form-group">
                                <label for="sp-lib-pengelola">Petugas / Pengelola Perpustakaan</label>
                                <input type="text" id="sp-lib-pengelola" class="form-control" placeholder="Nama pengelola / guru koordinator" value="${spEsc(lib.pengelola)}">
                            </div>
                            <div class="form-group">
                                <label for="sp-lib-kondisi">Kondisi Ruang *</label>
                                <select id="sp-lib-kondisi" class="form-control" required>
                                    ${Object.values(KS_SARPRAS_KONDISI).map(k => `<option value="${k.code}" ${lib.kondisi === k.code ? 'selected' : ''}>${k.ico} ${k.label}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp-lib-luas">Luas Ruang (m²)</label>
                                <input type="number" id="sp-lib-luas" class="form-control" min="0" step="0.5" value="${spEsc(lib.luas)}">
                            </div>
                            <div class="form-group">
                                <label for="sp-lib-kursi">Kapasitas Kursi Baca</label>
                                <input type="number" id="sp-lib-kursi" class="form-control" min="0" value="${spEsc(lib.kapasitasKursi)}">
                            </div>
                            <div class="form-group">
                                <label for="sp-lib-rak">Jumlah Rak Buku</label>
                                <input type="number" id="sp-lib-rak" class="form-control" min="0" value="${spEsc(lib.jumlahRak)}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="sp-lib-meja">Jumlah Meja Baca</label>
                                <input type="number" id="sp-lib-meja" class="form-control" min="0" value="${spEsc(lib.mejaBaca)}">
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="sp-lib-komp">Komputer Katalog / Admin</label>
                                <input type="number" id="sp-lib-komp" class="form-control" min="0" value="${spEsc(lib.komputerKatalog)}">
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="sp-lib-jam">Jam Layanan Perpustakaan</label>
                                <input type="text" id="sp-lib-jam" class="form-control" value="${spEsc(lib.jamLayanan)}">
                            </div>
                        </div>
                    </div>

                    <div class="ks-pf-subbox" style="margin-bottom:14px;">
                        <div class="ks-pf-subbox-title">📖 Rincian Jumlah Koleksi Buku (Eksemplar)</div>
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp-lib-teks">Buku Teks Pelajaran</label>
                                <input type="number" id="sp-lib-teks" class="form-control" min="0" value="${spEsc(lib.bukuTeks)}">
                            </div>
                            <div class="form-group">
                                <label for="sp-lib-fiksi">Buku Cerita / Fiksi Anak</label>
                                <input type="number" id="sp-lib-fiksi" class="form-control" min="0" value="${spEsc(lib.bukuFiksi)}">
                            </div>
                            <div class="form-group">
                                <label for="sp-lib-nonfiksi">Buku Non-Fiksi / Pengetahuan</label>
                                <input type="number" id="sp-lib-nonfiksi" class="form-control" min="0" value="${spEsc(lib.bukuNonFiksi)}">
                            </div>
                        </div>
                        <div class="ks-pf-grid-3">
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="sp-lib-ref">Referensi & Panduan Guru</label>
                                <input type="number" id="sp-lib-ref" class="form-control" min="0" value="${spEsc(lib.bukuReferensi)}">
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="sp-lib-dig">Koleksi E-Book / Digital</label>
                                <input type="number" id="sp-lib-dig" class="form-control" min="0" value="${spEsc(lib.bukuDigital)}">
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="sp-lib-anggota">Anggota Peminjam Aktif</label>
                                <input type="number" id="sp-lib-anggota" class="form-control" min="0" value="${spEsc(lib.kartuAnggotaAktif)}">
                            </div>
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="sp-lib-cat">Catatan Pengembangan / Program Literasi Perpustakaan</label>
                        <textarea id="sp-lib-cat" class="form-control" rows="2"
                            placeholder="Contoh: Diperlukan penambahan 100 buku cerita bergambar Fase A dan peremajaan 2 rak kayu.">${spEsc(lib.catatan)}</textarea>
                    </div>

                    <div class="form-group">
                        <label>Foto Ruang Perpustakaan (Opsional — JPG / PNG / WEBP)</label>
                        <div class="ks-kur-dropzone" style="padding:13px;"
                            onclick="document.getElementById('sp-lib-foto-in').click()">
                            <input type="file" id="sp-lib-foto-in" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                style="display:none;" onchange="ksSarprasPickPerpusFoto(this.files[0])">
                            <div id="sp-lib-foto-lbl" class="ks-kur-dz-text" style="font-size:0.8rem;">
                                ${st.pendingPerpusFoto
                                    ? `<strong>✓ Siap disimpan:</strong> ${spEsc(st.pendingPerpusFoto.name)} (${EduFileVault.formatSize(st.pendingPerpusFoto.size)})`
                                    : (lib.foto?.name
                                        ? `🖼️ Foto saat ini: <strong>${spEsc(lib.foto.name)}</strong> — klik untuk mengganti`
                                        : '📷 Klik untuk mengunggah foto tata ruang perpustakaan')}
                            </div>
                        </div>
                    </div>

                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksSarprasToggleEditPerpus(false)">Batal</button>
                        <button type="submit" id="btn-sp-lib-save" class="ks-btn-primary">💾 Simpan & Kunci Data Perpustakaan</button>
                    </div>
                </form>
            ` : `
                <!-- Tampilan Terkunci Perpustakaan -->
                <div class="ks-sp55-lib-layout">
                    <div>
                        <div class="ks-pf-dl-grid ks-pf-dl-3" style="margin-bottom:14px;">
                            <div class="ks-pf-field">
                                <label>Nama & Kondisi Ruang</label>
                                <div class="ks-pf-val">
                                    ${spEsc(lib.namaRuang)}<br>
                                    <span class="ks-sp55-kond-pill ${km.cls}" style="margin-top:4px;">${km.ico} ${spEsc(km.label)}</span>
                                </div>
                            </div>
                            <div class="ks-pf-field">
                                <label>Pengelola & Jam Layanan</label>
                                <div class="ks-pf-val">
                                    ${spEsc(lib.pengelola || 'Belum ditentukan')}
                                    <div class="siswa-cell-sub">${spEsc(lib.jamLayanan || '-')}</div>
                                </div>
                            </div>
                            <div class="ks-pf-field">
                                <label>Luas & Kapasitas Baca</label>
                                <div class="ks-pf-val">
                                    ${Number(lib.luas) > 0 ? spDec(lib.luas) + ' m²' : '-'} • ${spEsc(lib.kapasitasKursi)} kursi
                                    <div class="siswa-cell-sub">${spEsc(lib.jumlahRak)} rak • ${spEsc(lib.mejaBaca)} meja • ${spEsc(lib.komputerKatalog)} PC</div>
                                </div>
                            </div>
                        </div>

                        <!-- Grafik Batang Komposisi Koleksi & Rasio Literasi -->
                        <div class="ks-pf-subbox" style="margin-top:0;">
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:11px;">
                                <div class="ks-pf-subbox-title" style="margin:0;">📊 Komposisi Koleksi Buku (${totalBuku.toLocaleString('id-ID')} Eksemplar)</div>
                                <span class="ks-active-pill">
                                    ${pack.rasioBukuPerSiswa !== null
                                        ? `Rasio ${spDec(pack.rasioBukuPerSiswa)} buku / siswa (${pack.totalSiswaSekolah} murid)`
                                        : `Anggota Aktif: ${spEsc(lib.kartuAnggotaAktif)}`}
                                </span>
                            </div>

                            <div class="ks-sp55-col-bars">
                                ${koleksiBreakdown.map(b => {
                                    const wPct = totalBuku > 0 ? Math.max(4, Math.round((b.val / maxCol) * 100)) : 0;
                                    const share = totalBuku > 0 ? Math.round((b.val / totalBuku) * 100) : 0;
                                    return `
                                        <div class="ks-sp55-cb-row">
                                            <div class="ks-sp55-cb-head">
                                                <span>${spEsc(b.label)}</span>
                                                <strong>${b.val.toLocaleString('id-ID')} <small>(${share}%)</small></strong>
                                            </div>
                                            <div class="ks-att-pct-track">
                                                <div class="ks-att-pct-fill" style="width:${wPct}%; background:${b.color};"></div>
                                            </div>
                                        </div>
                                    `;
                                }).join('')}
                            </div>

                            ${lib.catatan ? `
                                <p class="ks-sp55-note" style="margin-top:12px;">📝 <strong>Catatan Perpustakaan:</strong> ${spEsc(lib.catatan)}</p>
                            ` : ''}
                        </div>
                    </div>

                    <!-- Foto Ruang Perpustakaan -->
                    <div class="ks-sp55-lib-photo-card no-print">
                        <div class="ks-pf-subbox-title" style="margin-bottom:8px;">📷 Foto Ruang Perpustakaan</div>
                        ${lib.foto?.fileId ? `
                            <div class="ks-sp55-lib-img-box" onclick="EduDocViewer.openModal('${spEsc(lib.foto.fileId)}', 'Foto ${spEsc(lib.namaRuang)}')">
                                <img id="ks-sp55-perpus-img" alt="Foto Perpustakaan" style="display:none;">
                                <div id="ks-sp55-perpus-ph" class="ks-pk51-thumb-ph"><span>🖼️</span><small>Memuat foto...</small></div>
                            </div>
                            <button type="button" class="btn-sm btn-soft-primary" style="width:100%; margin-top:8px;"
                                onclick="EduDocViewer.openModal('${spEsc(lib.foto.fileId)}', 'Foto ${spEsc(lib.namaRuang)}')">
                                🔍 Perbesar Foto
                            </button>
                        ` : `
                            <div class="ks-pf-empty-box" style="padding:26px 14px;">
                                Belum ada foto ruang perpustakaan. Klik <strong>✏️ Edit Data Perpustakaan</strong> untuk mengunggah foto.
                            </div>
                        `}
                    </div>
                </div>
            `}
        </section>

        <div class="ks-pkg-print-sign ks-pd42-print-only">
            <div>
                <p>Mengetahui,<br>Kepala ${spEsc(ctx.school.nama)}</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${spEsc(syncedKepsek.nama)}</strong>
            </div>
        </div>
    `;
}

async function ksSarprasHydratePerpusFoto() {
    if (!window._ksSarprasLastCtx || typeof EduFileVault === 'undefined') return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const fileId = store.library?.foto?.fileId;
    const img = document.getElementById('ks-sp55-perpus-img');
    const ph = document.getElementById('ks-sp55-perpus-ph');
    if (!fileId || !img) return;
    try {
        const rec = await EduFileVault.getFile(fileId);
        if (!rec || !rec.blob) {
            if (ph) ph.innerHTML = '<span>⚠️</span><small>File foto tidak ditemukan di perangkat ini</small>';
            return;
        }
        img.src = URL.createObjectURL(rec.blob);
        img.style.display = 'block';
        if (ph) ph.style.display = 'none';
    } catch (e) {}
}

// =========================================================
// 7. MODAL EDIT RUANG KELAS & MODAL FASILITAS UMUM (SIMPAN & KUNCI)
// =========================================================
function ksSarprasTutupModal() {
    window._ksSarprasState.pendingModalFoto = null;
    const root = document.getElementById('ks-sarpras-modal-root');
    if (root) root.innerHTML = '';
}
window.ksSarprasTutupModal = ksSarprasTutupModal;

function ksSarprasPickModalFoto(file) {
    if (!file || typeof EduFileVault === 'undefined') return;
    const check = EduFileVault.validateFile(file, ['jpg', 'jpeg', 'png', 'webp']);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    window._ksSarprasState.pendingModalFoto = file;
    const lbl = document.getElementById('sp-mod-foto-lbl');
    if (lbl) lbl.innerHTML = `<strong>✓ Siap disimpan:</strong> ${spEsc(file.name)} (${EduFileVault.formatSize(file.size)})`;
}

function ksSarprasBukaModalKelas(classId = '', isExtra = false) {
    if (!window._ksSarprasLastCtx) return;
    const { ctx } = window._ksSarprasLastCtx;
    const pack = ksSarprasCollectMetrics(ctx);
    const cur = classId ? pack.allClassrooms.find(c => c.id === classId) : null;
    window._ksSarprasState.pendingModalFoto = null;

    const root = document.getElementById('ks-sarpras-modal-root');
    if (!root) return;

    const defaultKursi = cur ? (cur.locked ? cur.kursiLayak : Math.max(cur.jmlSiswa, 24)) : 24;
    const defaultMeja = cur ? (cur.locked ? cur.mejaLayak : Math.ceil(defaultKursi / 2)) : 12;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksSarprasTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 600px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">DATA RUANG KELAS</span>
                        <h3>${cur ? `🏫 Kelola ${spEsc(cur.namaRuang)}` : '🏫 Tambah Ruang Kelas Manual'}</h3>
                        <p>${cur && !isExtra ? `Wali: ${spEsc(cur.waliNama)} • Jumlah Murid Nyata: <strong>${cur.jmlSiswa} siswa</strong>` : 'Lengkapi ukuran, kapasitas meja/kursi, dan kondisi fisik ruang kelas.'}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSarprasTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksSarprasSimpanKelas(event, '${spEsc(classId)}', ${isExtra ? 'true' : 'false'})">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sp-kls-nama">Nama Ruang Kelas *</label>
                                <input type="text" id="sp-kls-nama" class="form-control"
                                    value="${spEsc(cur?.namaRuang || '')}" placeholder="Contoh: Ruang Kelas IV" required>
                            </div>
                            <div class="form-group">
                                <label for="sp-kls-kond">Kondisi Fisik (Standar Dapodik) *</label>
                                <select id="sp-kls-kond" class="form-control" required>
                                    ${Object.values(KS_SARPRAS_KONDISI).map(k => `<option value="${k.code}" ${(cur?.kondisi || 'baik') === k.code ? 'selected' : ''}>${k.ico} ${k.label}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp-kls-p">Panjang (meter) *</label>
                                <input type="number" id="sp-kls-p" class="form-control" min="1" max="30" step="0.1" value="${spEsc(cur?.panjang || 8)}" required>
                            </div>
                            <div class="form-group">
                                <label for="sp-kls-l">Lebar (meter) *</label>
                                <input type="number" id="sp-kls-l" class="form-control" min="1" max="30" step="0.1" value="${spEsc(cur?.lebar || 7)}" required>
                            </div>
                            <div class="form-group">
                                <label for="sp-kls-rehab">Tahun Bangun / Rehab</label>
                                <input type="text" id="sp-kls-rehab" class="form-control" placeholder="Contoh: 2022" value="${spEsc(cur?.tahunRehab || '')}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp-kls-kursi">Kursi Siswa Layak *</label>
                                <input type="number" id="sp-kls-kursi" class="form-control" min="0" value="${spEsc(defaultKursi)}" required>
                            </div>
                            <div class="form-group">
                                <label for="sp-kls-meja">Meja Siswa Layak *</label>
                                <input type="number" id="sp-kls-meja" class="form-control" min="0" value="${spEsc(defaultMeja)}" required>
                            </div>
                            <div class="form-group">
                                <label for="sp-kls-papan">Papan Tulis</label>
                                <select id="sp-kls-papan" class="form-control">
                                    ${['Whiteboard', 'Blackboard', 'Smart TV / Papan Interaktif', 'Belum Ada'].map(p => `<option value="${p}" ${(cur?.papanTulis || 'Whiteboard') === p ? 'selected' : ''}>${p}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp-kls-vent">Ventilasi Udara</label>
                                <select id="sp-kls-vent" class="form-control">
                                    ${['Baik', 'Cukup', 'Kurang'].map(v => `<option value="${v}" ${(cur?.ventilasi || 'Baik') === v ? 'selected' : ''}>${v}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="sp-kls-cahaya">Pencahayaan</label>
                                <select id="sp-kls-cahaya" class="form-control">
                                    ${['Baik', 'Cukup', 'Kurang'].map(v => `<option value="${v}" ${(cur?.pencahayaan || 'Baik') === v ? 'selected' : ''}>${v}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Proyektor / LCD</label>
                                <label class="ks-pk49-prio-check" style="background:#f8fafc; border-color:#cbd5e1; color:#0f172a;">
                                    <input type="checkbox" id="sp-kls-proy" ${cur?.proyektor ? 'checked' : ''}>
                                    <span>📽️ Tersedia</span>
                                </label>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="sp-kls-cat">Catatan Kondisi / Kebutuhan Kelas</label>
                            <textarea id="sp-kls-cat" class="form-control" rows="2" placeholder="Contoh: Cat dinding bagian belakang mulai mengelupas, 2 kursi perlu diperbaiki.">${spEsc(cur?.catatan || '')}</textarea>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label>Foto Kondisi Ruang Kelas (Opsional — JPG / PNG)</label>
                            <div class="ks-kur-dropzone" style="padding:11px;"
                                onclick="document.getElementById('sp-mod-foto-in').click()">
                                <input type="file" id="sp-mod-foto-in" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                    style="display:none;" onchange="ksSarprasPickModalFoto(this.files[0])">
                                <div id="sp-mod-foto-lbl" class="ks-kur-dz-text" style="font-size:0.78rem;">
                                    ${cur?.foto?.name
                                        ? `🖼️ Foto tersimpan: <strong>${spEsc(cur.foto.name)}</strong> (klik untuk ganti)`
                                        : '📷 Klik untuk melampirkan foto ruang kelas'}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksSarprasTutupModal()">Batal</button>
                        <button type="submit" id="btn-sp-kls-save" class="btn btn-primary">💾 Simpan & Kunci Ruang Kelas</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

async function ksSarprasSimpanKelas(event, classId, isExtra) {
    event.preventDefault();
    if (!window._ksSarprasLastCtx) return;
    const { sess, ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);

    const btn = document.getElementById('btn-sp-kls-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

    try {
        const existing = isExtra
            ? (store.extraClassrooms || []).find(x => x.id === classId)
            : (store.classrooms[classId] || null);
        let fotoMeta = existing?.foto || null;

        if (window._ksSarprasState.pendingModalFoto && typeof EduFileVault !== 'undefined') {
            const oldId = fotoMeta?.fileId || '';
            fotoMeta = await EduFileVault.saveFile(window._ksSarprasState.pendingModalFoto, {
                schoolId: ctx.school.id,
                category: 'sarpras_kelas'
            });
            if (oldId && oldId !== fotoMeta.fileId) EduFileVault.deleteFile(oldId).catch(() => {});
        }

        const payload = {
            namaRuang:   (document.getElementById('sp-kls-nama')?.value || 'Ruang Kelas').trim(),
            kondisi:     document.getElementById('sp-kls-kond')?.value || 'baik',
            panjang:     Number(document.getElementById('sp-kls-p')?.value || 8),
            lebar:       Number(document.getElementById('sp-kls-l')?.value || 7),
            tahunRehab:  (document.getElementById('sp-kls-rehab')?.value || '').trim(),
            kursiLayak:  Number(document.getElementById('sp-kls-kursi')?.value || 0),
            mejaLayak:   Number(document.getElementById('sp-kls-meja')?.value || 0),
            papanTulis:  document.getElementById('sp-kls-papan')?.value || 'Whiteboard',
            ventilasi:   document.getElementById('sp-kls-vent')?.value || 'Baik',
            pencahayaan: document.getElementById('sp-kls-cahaya')?.value || 'Baik',
            proyektor:   Boolean(document.getElementById('sp-kls-proy')?.checked),
            catatan:     (document.getElementById('sp-kls-cat')?.value || '').trim(),
            foto:        fotoMeta,
            locked:      true,
            updatedAt:   new Date().toISOString()
        };

        if (isExtra) {
            if (!Array.isArray(store.extraClassrooms)) store.extraClassrooms = [];
            const idx = classId ? store.extraClassrooms.findIndex(x => x.id === classId) : -1;
            const rec = { ...payload, id: classId || ('kls_ext_' + Date.now()) };
            if (idx !== -1) store.extraClassrooms[idx] = rec;
            else store.extraClassrooms.push(rec);
        } else {
            store.classrooms[classId] = payload;
        }

        ksSarprasSaveSchoolStore(ctx.school.id, store);
        ksSarprasTutupModal();
        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Simpan Data Ruang Kelas', 'Portal Kepala Sekolah', `${payload.namaRuang} (${spGetKondisiMeta(payload.kondisi).label})`, sess);
        }
        if (typeof showToast === 'function') showToast(`🔒 Data ${payload.namaRuang} berhasil disimpan dan dikunci.`, 'success');
        ksSarprasRefreshUI();
    } catch (err) {
        console.error('[Tahap 55 - Simpan Kelas]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan data ruang kelas.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan & Kunci Ruang Kelas'; }
    }
}

function ksSarprasHapusKelasExtra(extId) {
    if (!window._ksSarprasLastCtx) return;
    if (!confirm('Hapus ruang kelas tambahan ini?')) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const target = (store.extraClassrooms || []).find(x => x.id === extId);
    store.extraClassrooms = (store.extraClassrooms || []).filter(x => x.id !== extId);
    ksSarprasSaveSchoolStore(ctx.school.id, store);
    if (target?.foto?.fileId && typeof EduFileVault !== 'undefined') EduFileVault.deleteFile(target.foto.fileId).catch(() => {});
    ksSarprasRefreshUI();
}

function ksSarprasMuatPresetFasilitas() {
    if (!window._ksSarprasLastCtx) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const nowIso = new Date().toISOString();
    store.facilities = KS_SARPRAS_PRESET_FASILITAS.map((p, i) => ({
        id: 'fas_' + Date.now() + '_' + i,
        ...p,
        tahunBangun: '',
        sumberDana: 'BOS Reguler',
        catatan: '',
        foto: null,
        locked: true,
        updatedAt: nowIso
    }));
    ksSarprasSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') showToast('✨ 10 fasilitas standar SD berhasil ditambahkan! Silakan klik Edit untuk menyesuaikan kondisi nyata sekolah.', 'success');
    ksSarprasRefreshUI();
}

function ksSarprasBukaModalFasilitas(editId = '') {
    if (!window._ksSarprasLastCtx) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const cur = editId ? (store.facilities || []).find(f => f.id === editId) : null;
    window._ksSarprasState.pendingModalFoto = null;

    const root = document.getElementById('ks-sarpras-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksSarprasTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 560px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">KONDISI FASILITAS SEKOLAH</span>
                        <h3>${cur ? '✏️ Edit Kondisi Fasilitas' : '🏛️ Tambah Fasilitas Sekolah'}</h3>
                        <p>Data fasilitas otomatis masuk perhitungan Skor Kelayakan Sarpras dan daftar lokasi inventaris.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSarprasTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksSarprasSimpanFasilitas(event, '${spEsc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sp-fas-nama">Nama Fasilitas / Ruang *</label>
                                <input type="text" id="sp-fas-nama" class="form-control" placeholder="Contoh: Toilet Siswa Putra" value="${spEsc(cur?.nama || '')}" required autofocus>
                            </div>
                            <div class="form-group">
                                <label for="sp-fas-kat">Kategori *</label>
                                <select id="sp-fas-kat" class="form-control" required>
                                    ${KS_SARPRAS_KATEGORI_FAS.map(k => `<option value="${k}" ${(cur?.kategori || KS_SARPRAS_KATEGORI_FAS[0]) === k ? 'selected' : ''}>${k}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp-fas-jml">Jumlah Unit *</label>
                                <input type="number" id="sp-fas-jml" class="form-control" min="1" value="${spEsc(cur?.jumlah || 1)}" required>
                            </div>
                            <div class="form-group">
                                <label for="sp-fas-luas">Luas (m²)</label>
                                <input type="number" id="sp-fas-luas" class="form-control" min="0" step="0.5" value="${spEsc(cur?.luas || 0)}">
                            </div>
                            <div class="form-group">
                                <label for="sp-fas-kond">Kondisi *</label>
                                <select id="sp-fas-kond" class="form-control" required>
                                    ${Object.values(KS_SARPRAS_KONDISI).map(k => `<option value="${k.code}" ${(cur?.kondisi || 'baik') === k.code ? 'selected' : ''}>${k.ico} ${k.label}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sp-fas-thn">Tahun Bangun / Rehab</label>
                                <input type="text" id="sp-fas-thn" class="form-control" placeholder="Contoh: 2023" value="${spEsc(cur?.tahunBangun || '')}">
                            </div>
                            <div class="form-group">
                                <label for="sp-fas-dana">Sumber Dana</label>
                                <select id="sp-fas-dana" class="form-control">
                                    ${KS_SARPRAS_SUMBER_DANA.map(d => `<option value="${d}" ${(cur?.sumberDana || KS_SARPRAS_SUMBER_DANA[0]) === d ? 'selected' : ''}>${d}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="sp-fas-cat">Catatan Kondisi / Keterangan</label>
                            <textarea id="sp-fas-cat" class="form-control" rows="2" placeholder="Contoh: Pintu bilik 2 perlu diganti engselnya, keran air lancar.">${spEsc(cur?.catatan || '')}</textarea>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label>Foto Kondisi Fasilitas (Opsional — JPG / PNG)</label>
                            <div class="ks-kur-dropzone" style="padding:11px;"
                                onclick="document.getElementById('sp-mod-foto-in').click()">
                                <input type="file" id="sp-mod-foto-in" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                                    style="display:none;" onchange="ksSarprasPickModalFoto(this.files[0])">
                                <div id="sp-mod-foto-lbl" class="ks-kur-dz-text" style="font-size:0.78rem;">
                                    ${cur?.foto?.name
                                        ? `🖼️ Foto tersimpan: <strong>${spEsc(cur.foto.name)}</strong> (klik untuk ganti)`
                                        : '📷 Klik untuk melampirkan foto kondisi fasilitas'}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksSarprasTutupModal()">Batal</button>
                        <button type="submit" id="btn-sp-fas-save" class="btn btn-primary">💾 Simpan & Kunci Fasilitas</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

async function ksSarprasSimpanFasilitas(event, editId) {
    event.preventDefault();
    if (!window._ksSarprasLastCtx) return;
    const { sess, ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    if (!Array.isArray(store.facilities)) store.facilities = [];

    const btn = document.getElementById('btn-sp-fas-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

    try {
        const idx = editId ? store.facilities.findIndex(f => f.id === editId) : -1;
        const existing = idx !== -1 ? store.facilities[idx] : null;
        let fotoMeta = existing?.foto || null;

        if (window._ksSarprasState.pendingModalFoto && typeof EduFileVault !== 'undefined') {
            const oldId = fotoMeta?.fileId || '';
            fotoMeta = await EduFileVault.saveFile(window._ksSarprasState.pendingModalFoto, {
                schoolId: ctx.school.id,
                category: 'sarpras_fasilitas'
            });
            if (oldId && oldId !== fotoMeta.fileId) EduFileVault.deleteFile(oldId).catch(() => {});
        }

        const payload = {
            id:          existing?.id || ('fas_' + Date.now()),
            nama:        (document.getElementById('sp-fas-nama')?.value || '').trim(),
            kategori:    document.getElementById('sp-fas-kat')?.value || KS_SARPRAS_KATEGORI_FAS[0],
            jumlah:      Math.max(1, Number(document.getElementById('sp-fas-jml')?.value || 1)),
            luas:        Math.max(0, Number(document.getElementById('sp-fas-luas')?.value || 0)),
            kondisi:     document.getElementById('sp-fas-kond')?.value || 'baik',
            tahunBangun: (document.getElementById('sp-fas-thn')?.value || '').trim(),
            sumberDana:  document.getElementById('sp-fas-dana')?.value || KS_SARPRAS_SUMBER_DANA[0],
            catatan:     (document.getElementById('sp-fas-cat')?.value || '').trim(),
            foto:        fotoMeta,
            locked:      true,
            updatedAt:   new Date().toISOString()
        };

        if (idx !== -1) store.facilities[idx] = payload;
        else store.facilities.unshift(payload);

        ksSarprasSaveSchoolStore(ctx.school.id, store);
        ksSarprasTutupModal();
        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Simpan Kondisi Fasilitas', 'Portal Kepala Sekolah', `${payload.nama} (${spGetKondisiMeta(payload.kondisi).label})`, sess);
        }
        if (typeof showToast === 'function') showToast(`🔒 Kondisi fasilitas "${payload.nama}" disimpan & dikunci.`, 'success');
        ksSarprasRefreshUI();
    } catch (err) {
        console.error('[Tahap 55 - Simpan Fasilitas]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan fasilitas.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan & Kunci Fasilitas'; }
    }
}

function ksSarprasHapusFasilitas(fasId) {
    if (!window._ksSarprasLastCtx) return;
    if (!confirm('Hapus data fasilitas ini dari daftar Sarpras sekolah?')) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const target = (store.facilities || []).find(f => f.id === fasId);
    store.facilities = (store.facilities || []).filter(f => f.id !== fasId);
    ksSarprasSaveSchoolStore(ctx.school.id, store);
    if (target?.foto?.fileId && typeof EduFileVault !== 'undefined') EduFileVault.deleteFile(target.foto.fileId).catch(() => {});
    if (typeof showToast === 'function') showToast('Data fasilitas dihapus.', 'info');
    ksSarprasRefreshUI();
}

// =========================================================
// 8. AKSI PERPUSTAKAAN, NAVIGASI SUB-TAB & REGISTRASI ROUTER
// =========================================================
function ksSarprasToggleEditPerpus(flag) {
    window._ksSarprasState.editPerpus = Boolean(flag);
    window._ksSarprasState.pendingPerpusFoto = null;
    ksSarprasRefreshUI();
}

function ksSarprasPickPerpusFoto(file) {
    if (!file || typeof EduFileVault === 'undefined') return;
    const check = EduFileVault.validateFile(file, ['jpg', 'jpeg', 'png', 'webp']);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    window._ksSarprasState.pendingPerpusFoto = file;
    const lbl = document.getElementById('sp-lib-foto-lbl');
    if (lbl) lbl.innerHTML = `<strong>✓ Siap disimpan:</strong> ${spEsc(file.name)} (${EduFileVault.formatSize(file.size)})`;
}

async function ksSarprasSimpanPerpustakaan(event) {
    event.preventDefault();
    if (!window._ksSarprasLastCtx) return;
    const { sess, ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);

    const btn = document.getElementById('btn-sp-lib-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

    try {
        let fotoMeta = store.library?.foto || null;
        if (window._ksSarprasState.pendingPerpusFoto && typeof EduFileVault !== 'undefined') {
            const oldId = fotoMeta?.fileId || '';
            fotoMeta = await EduFileVault.saveFile(window._ksSarprasState.pendingPerpusFoto, {
                schoolId: ctx.school.id,
                category: 'sarpras_perpus'
            });
            if (oldId && oldId !== fotoMeta.fileId) EduFileVault.deleteFile(oldId).catch(() => {});
        }

        store.library = {
            namaRuang:         (document.getElementById('sp-lib-nama')?.value || 'Perpustakaan Sekolah').trim(),
            pengelola:         (document.getElementById('sp-lib-pengelola')?.value || '').trim(),
            kondisi:           document.getElementById('sp-lib-kondisi')?.value || 'baik',
            luas:              Math.max(0, Number(document.getElementById('sp-lib-luas')?.value || 0)),
            kapasitasKursi:    Math.max(0, Number(document.getElementById('sp-lib-kursi')?.value || 0)),
            jumlahRak:         Math.max(0, Number(document.getElementById('sp-lib-rak')?.value || 0)),
            mejaBaca:          Math.max(0, Number(document.getElementById('sp-lib-meja')?.value || 0)),
            komputerKatalog:   Math.max(0, Number(document.getElementById('sp-lib-komp')?.value || 0)),
            jamLayanan:        (document.getElementById('sp-lib-jam')?.value || '').trim(),
            bukuTeks:          Math.max(0, Number(document.getElementById('sp-lib-teks')?.value || 0)),
            bukuFiksi:         Math.max(0, Number(document.getElementById('sp-lib-fiksi')?.value || 0)),
            bukuNonFiksi:      Math.max(0, Number(document.getElementById('sp-lib-nonfiksi')?.value || 0)),
            bukuReferensi:     Math.max(0, Number(document.getElementById('sp-lib-ref')?.value || 0)),
            bukuDigital:       Math.max(0, Number(document.getElementById('sp-lib-dig')?.value || 0)),
            kartuAnggotaAktif: Math.max(0, Number(document.getElementById('sp-lib-anggota')?.value || 0)),
            catatan:           (document.getElementById('sp-lib-cat')?.value || '').trim(),
            foto:              fotoMeta,
            locked:            true,
            updatedAt:         new Date().toISOString()
        };

        ksSarprasSaveSchoolStore(ctx.school.id, store);
        window._ksSarprasState.editPerpus = false;
        window._ksSarprasState.pendingPerpusFoto = null;

        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Simpan Data Perpustakaan', 'Portal Kepala Sekolah', store.library.namaRuang, sess);
        }
        if (typeof showToast === 'function') showToast('🔒 Data Perpustakaan berhasil disimpan dan dikunci.', 'success');
        ksSarprasRefreshUI();
    } catch (err) {
        console.error('[Tahap 55 - Simpan Perpustakaan]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan data perpustakaan.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan & Kunci Data Perpustakaan'; }
    }
}

function ksSarprasSwitchTab(tabId) {
    window._ksSarprasState.activeTab = tabId;
    ksSarprasRefreshUI();
}
window.ksSarprasSwitchTab = ksSarprasSwitchTab;

function ksSarprasSetFilter(key, val) {
    window._ksSarprasState[key] = val;
    ksSarprasRefreshUI();
    if (key === 'searchFas') {
        const inp = document.querySelector('.ks-sp55-fsearch');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksSarprasRefreshUI() {
    const root = document.getElementById('ks-sarpras-root');
    if (!root || !window._ksSarprasLastCtx) return;
    const { sess, ctx } = window._ksSarprasLastCtx;
    root.innerHTML = ksSarprasBuildFullHTML(sess, ctx);
}
window.ksSarprasRefreshUI = ksSarprasRefreshUI;

function ksSarprasRenderPage(sess, ctx) {
    window._ksSarprasLastCtx = { sess, ctx };
    window._ksSarprasState.editPerpus = false;
    window._ksSarprasState.pendingModalFoto = null;
    window._ksSarprasState.pendingPerpusFoto = null;
    return `<div id="ks-sarpras-root">${ksSarprasBuildFullHTML(sess, ctx)}</div>`;
}

// Daftarkan semua alias rute Sarpras agar langsung cocok dengan kepsek-portal.js
window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};
window.KEPSEK_PAGE_RENDERERS['/kepsek/sarana-prasarana'] = ksSarprasRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/sarpras'] = ksSarprasRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/sarana-dan-prasarana'] = ksSarprasRenderPage;