/* =========================================================
   TAHAP 13: HUB 3. KOKURIKULER & MODUL 3.1 PERENCANAAN SD
   (PANDUAN KOKURIKULER BSKAP 2025 — 100% MANUAL TANPA AI)
   ========================================================= */

// Alokasi waktu resmi kokurikuler SD/MI per tahun (Tabel 6 Panduan Kokurikuler 2025)
const KUOTA_JP_KOKURIKULER_SD = {
    'I':   216,
    'II':  216,
    'III': 252,
    'IV':  252,
    'V':   252,
    'VI':  224
};

const BENTUK_KOKURIKULER = {
    lintas_disiplin: {
        kode: 'lintas_disiplin',
        label: 'Pembelajaran Kolaboratif Lintas Disiplin Ilmu',
        singkat: 'Lintas Disiplin Ilmu',
        badgeClass: 'koku-badge-lintas'
    },
    g7kaih: {
        kode: 'g7kaih',
        label: 'Gerakan 7 Kebiasaan Anak Indonesia Hebat (G7KAIH)',
        singkat: 'Gerakan 7KAIH',
        badgeClass: 'koku-badge-7kaih'
    },
    cara_lainnya: {
        kode: 'cara_lainnya',
        label: 'Cara Lainnya (Ciri Khas Sekolah / Kearifan Lokal)',
        singkat: 'Cara Lainnya',
        badgeClass: 'koku-badge-lain'
    }
};

const TUJUH_KAIH_LIST = [
    'Bangun Pagi',
    'Beribadah',
    'Berolahraga',
    'Makan Sehat dan Bergizi',
    'Gemar Belajar',
    'Bermasyarakat',
    'Tidur Cepat'
];

const TEMA_INSPIRASI_KOKURIKULER = [
    'Generasi sehat dan bugar',
    'Peduli dan berbagi',
    'Aku cinta Indonesia',
    'Hidup hemat dan produktif',
    'Berkarya untuk sesama dan bangsa',
    'Gaya hidup berkelanjutan',
    'Lingkunganku Sehat, Aku Kuat',
    'Hidup sehat'
];

const STATUS_PROGRAM_KOKU = ['Direncanakan', 'Berjalan', 'Selesai'];

// Referensi 8 Dimensi Profil Lulusan (sinkron dengan DPL_SD_DATA)
function getDaftar8DimensiKoku() {
    if (typeof DPL_SD_DATA !== 'undefined' && Array.isArray(DPL_SD_DATA)) {
        return DPL_SD_DATA.map(d => ({
            id: d.id,
            kode: d.kode,
            singkat: d.singkat,
            nama: d.nama
        }));
    }
    return [
        { id: 'd1', kode: 'D1', singkat: 'Keimanan',         nama: 'Keimanan dan Ketakwaan terhadap Tuhan Yang Maha Esa' },
        { id: 'd2', kode: 'D2', singkat: 'Kewargaan',        nama: 'Kewargaan' },
        { id: 'd3', kode: 'D3', singkat: 'Penalaran Kritis', nama: 'Penalaran Kritis' },
        { id: 'd4', kode: 'D4', singkat: 'Kreativitas',      nama: 'Kreativitas' },
        { id: 'd5', kode: 'D5', singkat: 'Kolaborasi',       nama: 'Kolaborasi' },
        { id: 'd6', kode: 'D6', singkat: 'Kemandirian',      nama: 'Kemandirian' },
        { id: 'd7', kode: 'D7', singkat: 'Kesehatan',        nama: 'Kesehatan' },
        { id: 'd8', kode: 'D8', singkat: 'Komunikasi',       nama: 'Komunikasi' }
    ];
}

function getDimensiInfoById(dimId) {
    return getDaftar8DimensiKoku().find(d => d.id === dimId) || { id: dimId, kode: 'D', singkat: dimId, nama: dimId };
}

// Templat Siap Pakai dari Buku Panduan Kokurikuler 2025 Jenjang SD
const TEMPLAT_KOKURIKULER_SD = {
    lingkungan_sehat: {
        bentuk: 'lintas_disiplin',
        semester: '1',
        tema: 'Lingkunganku Sehat, Aku Kuat',
        alokasiJP: 108,
        lokasi: 'Lingkungan satuan pendidikan dan sekitar sekolah',
        dimensiFokus: ['d7', 'd5', 'd8'],
        mapelTerkait: ['IPAS', 'Bahasa Indonesia', 'Seni dan Budaya', 'Pendidikan Pancasila'],
        kebiasaan7KAIH: [],
        tujuanPembelajaran: 'Murid mampu mengamati kondisi lingkungan sekitar, bekerja sama mencari solusi kebersihan, dan membuat poster ajakan hidup bersih secara kreatif.',
        praktikPedagogis: 'Pembelajaran berbasis proyek (Project-Based Learning) dan observasi lapangan kolaboratif.',
        lingkunganBelajar: 'Ruang kelas, halaman sekolah, kebun/area sekitar sekolah yang aman, terbuka, dan inklusif.',
        kemitraan: 'Kolaborasi guru kelas, orang tua murid, tenaga kependidikan, serta petugas kebersihan/puskesmas setempat.',
        pemanfaatanDigital: 'Video edukasi kebersihan lingkungan, kamera/tablet untuk dokumentasi observasi, dan media presentasi sederhana.',
        alurMemahami: 'Murid mengamati kondisi kebersihan sekolah, mengidentifikasi jenis sampah, dan mendiskusikan dampaknya bagi kesehatan.',
        alurMengaplikasi: 'Murid mengolah data pengamatan secara berkelompok, merancang pesan kampanye, membuat poster hidup bersih, dan melakukan aksi bersih lingkungan.',
        alurMerefleksi: 'Murid mempresentasikan poster di depan kelas, merefleksikan kebiasaan menjaga kebersihan, dan menyepakati komitmen kelas.',
        rubrikDefault: [
            {
                dimensiId: 'd7',
                aspek: 'Mengidentifikasi masalah kebersihan dan menerapkan perilaku hidup sehat',
                sb: 'Mampu menjelaskan kondisi kebersihan lingkungan secara lengkap dan konsisten menjaga kebersihan secara mandiri.',
                b: 'Mampu menjelaskan sebagian besar kondisi lingkungan dan menjaga kebersihan dengan sedikit arahan.',
                c: 'Mampu menyebutkan beberapa masalah kebersihan lingkungan namun masih perlu diingatkan.',
                k: 'Belum mampu mengenali masalah kebersihan lingkungan dan masih memerlukan bimbingan penuh.'
            },
            {
                dimensiId: 'd5',
                aspek: 'Kerja sama dan kepedulian dalam proyek kelompok',
                sb: 'Sangat aktif bekerja sama, berinisiatif membantu teman, dan menyelesaikan tugas kelompok tepat waktu.',
                b: 'Aktif berpartisipasi dan menjalankan peran dalam kelompok dengan tanggung jawab.',
                c: 'Terlibat dalam kerja kelompok dengan dorongan guru dan menyelesaikan sebagian tugas.',
                k: 'Belum terlibat aktif dan kurang bertanggung jawab terhadap tugas kelompok.'
            },
            {
                dimensiId: 'd8',
                aspek: 'Menyampaikan pesan kampanye hidup bersih melalui poster dan presentasi',
                sb: 'Menyampaikan pesan kampanye dengan jelas, runtut, menarik, dan percaya diri.',
                b: 'Menyampaikan pesan kampanye dengan lancar dan cukup mudah dipahami.',
                c: 'Menyampaikan pesan kampanye dengan kurang lancar dan alur belum runtut.',
                k: 'Pesan kampanye belum jelas dan masih kesulitan menyampaikan gagasan.'
            }
        ]
    },
    senam_saih: {
        bentuk: 'g7kaih',
        semester: '1',
        tema: 'Hidup Sehat (Senam Anak Indonesia Hebat)',
        alokasiJP: 48,
        lokasi: 'Halaman satuan pendidikan dan rumah murid',
        dimensiFokus: ['d7', 'd6'],
        mapelTerkait: ['PJOK', 'IPAS'],
        kebiasaan7KAIH: ['Berolahraga'],
        tujuanPembelajaran: '1) Memahami manfaat berolahraga bagi kesehatan tubuh; 2) Menumbuhkan pembiasaan kegiatan berolahraga secara rutin melalui Senam Anak Indonesia Hebat (SAIH).',
        praktikPedagogis: 'Pembelajaran kontekstual, pembiasaan terencana, dan diskusi refleksi berkala.',
        lingkunganBelajar: 'Lapangan/halaman sekolah untuk pagi ceria dan dukungan ruang gerak aktif di rumah bersama keluarga.',
        kemitraan: 'Guru Kelas & Guru PJOK, orang tua/wali di rumah untuk memantau jurnal olahraga, serta praktisi kesehatan/puskesmas.',
        pemanfaatanDigital: 'Video panduan Senam Anak Indonesia Hebat (SAIH) dan jurnal kebiasaan harian digital di Portal Siswa.',
        alurMemahami: 'Murid berdiskusi tentang kebiasaan olahraga selama ini serta menyelidiki manfaat olahraga teratur bagi kebugaran tubuh.',
        alurMengaplikasi: 'Murid menyepakati jadwal SAIH di sekolah dan rumah, melaksanakannya rutin, serta mencatatnya pada jurnal kebiasaan.',
        alurMerefleksi: 'Murid mengevaluasi jurnal olahraga secara berkala dan menceritakan perubahan kebugaran yang dirasakan.',
        rubrikDefault: [
            {
                dimensiId: 'd7',
                aspek: 'Memahami manfaat berolahraga bagi tubuh',
                sb: 'Mampu menjelaskan dengan baik manfaat dari semua gerakan pada SAIH.',
                b: 'Mampu menjelaskan dengan baik manfaat dari sebagian besar gerakan pada SAIH.',
                c: 'Mampu menjelaskan dengan baik manfaat dari sebagian gerakan pada SAIH.',
                k: 'Hanya mampu menjelaskan dengan baik manfaat dari beberapa gerakan pada SAIH.'
            },
            {
                dimensiId: 'd6',
                aspek: 'Berolahraga menjadi kebiasaan rutin secara mandiri',
                sb: 'Mampu melaksanakan SAIH setiap hari, baik di rumah maupun di sekolah.',
                b: 'Mampu melaksanakan SAIH 2 kali seminggu di sekolah dan beberapa hari di rumah.',
                c: 'Mampu melaksanakan SAIH 2 kali seminggu di sekolah dan satu hari di rumah.',
                k: 'Hanya mampu melaksanakan SAIH 2 kali seminggu di sekolah.'
            }
        ]
    },
    kearifan_lokal: {
        bentuk: 'cara_lainnya',
        semester: '2',
        tema: 'Berkarya untuk Sesama — Kebun Hijau & Kearifan Lokal',
        alokasiJP: 60,
        lokasi: 'Kebun sekolah dan lingkungan masyarakat sekitar',
        dimensiFokus: ['d2', 'd4', 'd5'],
        mapelTerkait: ['IPAS', 'Pendidikan Pancasila', 'Seni dan Budaya'],
        kebiasaan7KAIH: [],
        tujuanPembelajaran: 'Murid mampu mengenal praktik berkebun/kearifan lokal sekolah secara kolaboratif serta menghasilkan karya bermanfaat bagi lingkungan sekolah.',
        praktikPedagogis: 'Pembelajaran praktikal berbasis konteks lokal dan unjuk kerja.',
        lingkunganBelajar: 'Kebun/halaman satuan pendidikan serta lingkungan masyarakat sekitar yang kontekstual.',
        kemitraan: 'Guru kelas, orang tua, tokoh masyarakat/petani lokal sebagai narasumber praktik.',
        pemanfaatanDigital: 'Dokumentasi foto pertumbuhan tanaman/proses karya dan pameran foto digital kelas.',
        alurMemahami: 'Murid menyimak penjelasan narasumber/guru tentang nilai kearifan lokal dan manfaat merawat kebun sekolah.',
        alurMengaplikasi: 'Murid mempraktikkan penanaman, perawatan rutin, dan pembuatan karya olahan/papan informasi secara berkelompok.',
        alurMerefleksi: 'Murid menampilkan hasil karya di kelas dan menuliskan refleksi rasa bangga serta komitmen merawat lingkungan.',
        rubrikDefault: [
            {
                dimensiId: 'd2',
                aspek: 'Menunjukkan kepedulian dan rasa bangga terhadap kearifan lokal & lingkungan sekolah',
                sb: 'Menunjukkan rasa bangga, memahami manfaat secara jelas, dan konsisten melaksanakan aksi nyata.',
                b: 'Menunjukkan minat dan dapat menjelaskan manfaat kegiatan dengan contoh nyata.',
                c: 'Menunjukkan ketertarikan namun belum konsisten dalam tindakan nyata.',
                k: 'Belum menunjukkan kesadaran maupun keterlibatan nyata dalam pelestarian lingkungan/lokal.'
            },
            {
                dimensiId: 'd4',
                aspek: 'Kreativitas dalam menghasilkan tindakan atau karya',
                sb: 'Karya/tindakan sangat rapi, orisinal, dan menunjukkan pengembangan ide sendiri.',
                b: 'Karya/tindakan cukup kreatif dan memiliki sentuhan ide personal.',
                c: 'Karya/tindakan menunjukkan modifikasi sederhana dari contoh.',
                k: 'Karya/tindakan masih meniru sepenuhnya tanpa pengembangan.'
            },
            {
                dimensiId: 'd5',
                aspek: 'Berbagi peran dan tanggung jawab bersama',
                sb: 'Sangat aktif, menjadi penggerak kelompok, dan membantu teman yang kesulitan.',
                b: 'Aktif berpartisipasi dan menjalankan peran dengan tanggung jawab.',
                c: 'Terlibat dengan dorongan dan menyelesaikan sebagian tugas.',
                k: 'Belum terlibat aktif dalam pembagian peran kelompok.'
            }
        ]
    }
};

// Pengaturan konfigurasi kelas SD untuk kuota JP tahunan
function getKokuConfig() {
    const saved = EduDB.get('kokurikuler_config', null);
    if (!saved || !KUOTA_JP_KOKURIKULER_SD[saved.kelasSD]) {
        return { kelasSD: 'IV', tahunAjaran: '2026/2027' };
    }
    return saved;
}

function saveKokuConfig(cfg) {
    EduDB.set('kokurikuler_config', cfg);
}

// =========================================================
// HUB UTAMA MENU 3: KOKURIKULER (#/guru/kokurikuler)
// =========================================================
function renderKokurikulerHub() {
    const cfg = getKokuConfig();
    const kuotaMax = KUOTA_JP_KOKURIKULER_SD[cfg.kelasSD] || 252;
    const semuaProgram = EduDB.get('kokurikuler_program', []);
    const semuaFormatif = EduDB.get('kokurikuler_formatif', {});
    const semuaSumatif = EduDB.get('kokurikuler_sumatif', {});

    const jpTerpakai = semuaProgram.reduce((sum, p) => sum + (Number(p.alokasiJP) || 0), 0);
    const jumlahCatatanFormatif = Object.values(semuaFormatif).reduce((sum, byDate) => sum + Object.keys(byDate || {}).length, 0);
    const programDinilaiSumatif = Object.keys(semuaSumatif).filter(pid => {
        const rec = semuaSumatif[pid]?.nilaiSiswa || {};
        return Object.keys(rec).length > 0;
    }).length;

    const content = `
        <!-- Ringkasan Statistik Kokurikuler -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Kuota JP SD (Kelas ${cfg.kelasSD})</span>
                <strong class="stat-value">${jpTerpakai} / ${kuotaMax} JP</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Program Kokurikuler</span>
                <strong class="stat-value">${semuaProgram.length} Program</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Sesi Observasi Formatif</span>
                <strong class="stat-value">${jumlahCatatanFormatif} Sesi</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Program Dinilai Sumatif</span>
                <strong class="stat-value">${programDinilaiSumatif} / ${semuaProgram.length}</strong>
            </div>
        </section>

        <!-- 5 Sub-Halaman Modul Kokurikuler -->
        <section class="menu-grid">
            <article class="menu-card" onclick="navigateTo('/guru/kokurikuler/program')">
                <div class="menu-card-top">
                    <span class="menu-number">3.1</span>
                    <span class="menu-badge badge-active">Aktif • ${semuaProgram.length} Program</span>
                </div>
                <h3>Perencanaan & Alokasi JP</h3>
                <p>Rancang program Lintas Disiplin Ilmu, Gerakan 7KAIH, atau Cara Lainnya dengan kontrol kuota JP resmi SD (216–252 JP/tahun).</p>
                <div class="menu-card-foot">Buka Perencanaan Kokurikuler →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/kokurikuler/formatif')">
                <div class="menu-card-top">
                    <span class="menu-number">3.2</span>
                    <span class="menu-badge badge-active">Observasi Proses</span>
                </div>
                <h3>Pelaksanaan & Asesmen Formatif</h3>
                <p>Pantau proses lewat catatan anekdotal per dimensi, checklist Terbiasa/Muncul per tanggal (termasuk masa lampau), dan Jurnal 7KAIH.</p>
                <div class="menu-card-foot">Buka Asesmen Formatif →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/kokurikuler/sumatif')">
                <div class="menu-card-top">
                    <span class="menu-number">3.3</span>
                    <span class="menu-badge badge-active">Rubrik SB/B/C/K</span>
                </div>
                <h3>Asesmen Sumatif (Rubrik Kinerja)</h3>
                <p>Susun rubrik 4 skala (Sangat Baik, Baik, Cukup, Kurang) per dimensi fokus dan beri nilai kinerja akhir seluruh siswa.</p>
                <div class="menu-card-foot">Buka Asesmen Sumatif →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/kokurikuler/rapor')">
                <div class="menu-card-top">
                    <span class="menu-number">3.4</span>
                    <span class="menu-badge badge-active">Nilai & Deskripsi</span>
                </div>
                <h3>Nilai & Rapor Kokurikuler</h3>
                <p>Gabungkan otomatis seluruh program 1 semester menjadi nilai kokurikuler siswa & 1 paragraf deskripsi rapor siap salin/cetak.</p>
                <div class="menu-card-foot">Buka Nilai & Rapor Kokurikuler →</div>
            </article>

            <article class="menu-card" onclick="navigateTo('/guru/kokurikuler/evaluasi')">
                <div class="menu-card-top">
                    <span class="menu-number">3.5</span>
                    <span class="menu-badge badge-active">Evaluasi Program</span>
                </div>
                <h3>Evaluasi & Tindak Lanjut</h3>
                <p>Evaluasi efektivitas kegiatan berbasis model Masukan, Proses, Keluaran, dan Hasil beserta rencana tindak lanjut tahunan.</p>
                <div class="menu-card-foot">Buka Evaluasi & Tindak Lanjut →</div>
            </article>
        </section>
    `;

    renderGuruLayout({
        title: '3. Kokurikuler (Jenjang SD)',
        subtitle: 'Penguatan 8 Dimensi Profil Lulusan di luar intrakurikuler — mengacu Panduan Kokurikuler BSKAP 2025.',
        backUrl: '/guru/dashboard',
        backLabel: 'Kembali ke Dashboard Guru',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Kokurikuler' }
        ],
        content
    });
}

// =========================================================
// HALAMAN 3.1 PERENCANAAN & ALOKASI JP (#/guru/kokurikuler/program)
// =========================================================
let kokuDraft = null;
let filterSemesterKoku = 'semua';

function buatDraftProgramKokuKosong() {
    return {
        id: null,
        semester: '1',
        bentuk: 'lintas_disiplin',
        tema: '',
        alokasiJP: 36,
        lokasi: 'Lingkungan satuan pendidikan',
        dimensiFokus: ['d5', 'd8'],
        mapelTerkait: [],
        kebiasaan7KAIH: ['Berolahraga'],
        tujuanPembelajaran: '',
        praktikPedagogis: '',
        lingkunganBelajar: '',
        kemitraan: '',
        pemanfaatanDigital: '',
        alurMemahami: '',
        alurMengaplikasi: '',
        alurMerefleksi: '',
        status: 'Direncanakan',
        rubrikDefault: null
    };
}

function renderKokurikulerProgramPage(params = {}) {
    const semuaProgram = EduDB.get('kokurikuler_program', []);

    if (params.edit) {
        const target = semuaProgram.find(p => p.id === params.edit);
        if (target) {
            kokuDraft = JSON.parse(JSON.stringify(target));
        } else {
            kokuDraft = buatDraftProgramKokuKosong();
        }
    } else if (!kokuDraft) {
        kokuDraft = buatDraftProgramKokuKosong();
    }

    renderKokurikulerProgramUI();
}

function sinkronDraftProgramKoku() {
    if (!kokuDraft) return;
    const val = (id) => document.getElementById(id)?.value;

    if (val('koku-semester') !== undefined) kokuDraft.semester = val('koku-semester');
    if (val('koku-tema') !== undefined) kokuDraft.tema = val('koku-tema');
    if (val('koku-jp') !== undefined) kokuDraft.alokasiJP = Math.max(1, Number(val('koku-jp')) || 1);
    if (val('koku-lokasi') !== undefined) kokuDraft.lokasi = val('koku-lokasi');
    if (val('koku-status') !== undefined) kokuDraft.status = val('koku-status');
    if (val('koku-tp') !== undefined) kokuDraft.tujuanPembelajaran = val('koku-tp');
    if (val('koku-pedagogis') !== undefined) kokuDraft.praktikPedagogis = val('koku-pedagogis');
    if (val('koku-lingkungan') !== undefined) kokuDraft.lingkunganBelajar = val('koku-lingkungan');
    if (val('koku-kemitraan') !== undefined) kokuDraft.kemitraan = val('koku-kemitraan');
    if (val('koku-digital') !== undefined) kokuDraft.pemanfaatanDigital = val('koku-digital');
    if (val('koku-memahami') !== undefined) kokuDraft.alurMemahami = val('koku-memahami');
    if (val('koku-mengaplikasi') !== undefined) kokuDraft.alurMengaplikasi = val('koku-mengaplikasi');
    if (val('koku-merefleksi') !== undefined) kokuDraft.alurMerefleksi = val('koku-merefleksi');

    // Mapel tambahan manual jika diketik
    const extraMapel = val('koku-mapel-extra');
    if (extraMapel !== undefined) {
        kokuDraft._mapelExtraText = extraMapel;
    }
}

function renderKokurikulerProgramUI() {
    const cfg = getKokuConfig();
    const kuotaMax = KUOTA_JP_KOKURIKULER_SD[cfg.kelasSD] || 252;
    const semuaProgram = EduDB.get('kokurikuler_program', []);
    const dimensiList = getDaftar8DimensiKoku();
    const mapelJadwal = typeof getMapelSinkronDariJadwal === 'function'
        ? getMapelSinkronDariJadwal().map(m => m.nama)
        : [];

    const jpSem1 = semuaProgram.filter(p => p.semester === '1').reduce((s, p) => s + (Number(p.alokasiJP) || 0), 0);
    const jpSem2 = semuaProgram.filter(p => p.semester === '2').reduce((s, p) => s + (Number(p.alokasiJP) || 0), 0);
    const jpTotal = jpSem1 + jpSem2;
    const sisaJP = kuotaMax - jpTotal;
    const persenJP = Math.min(100, Math.round((jpTotal / kuotaMax) * 100));
    const overKuota = jpTotal > kuotaMax;

    const d = kokuDraft;
    const isEdit = Boolean(d.id);

    // Gabungkan opsi mapel jadwal + mapel yang sudah tersimpan di draft (misal dari templat)
    const opsiMapelGabungan = [...new Set([...mapelJadwal, ...(d.mapelTerkait || [])])];

    // Daftar program tersaring
    const programTersaring = semuaProgram
        .filter(p => filterSemesterKoku === 'semua' || p.semester === filterSemesterKoku)
        .sort((a, b) => a.semester.localeCompare(b.semester) || (b.createdAt || '').localeCompare(a.createdAt || ''));

    const cardsProgramHTML = programTersaring.length === 0
        ? `
            <div class="table-empty-box">
                Belum ada program kokurikuler tersimpan. Gunakan <strong>Templat Resmi SD</strong> atau isi formulir perencanaan di atas untuk memulai.
            </div>
        `
        : `
            <div class="koku-program-stack">
                ${programTersaring.map((prog, idx) => {
                    const bentukInfo = BENTUK_KOKURIKULER[prog.bentuk] || BENTUK_KOKURIKULER.cara_lainnya;
                    const dimChips = (prog.dimensiFokus || []).map(id => {
                        const info = getDimensiInfoById(id);
                        return `<span class="bentuk-chip"><strong>${info.kode}</strong> ${escapeHtml(info.singkat)}</span>`;
                    }).join('');

                    const statusCls = prog.status === 'Selesai'
                        ? 'status-done'
                        : prog.status === 'Berjalan'
                            ? 'status-live'
                            : 'status-draft';

                    return `
                        <article class="koku-program-card">
                            <div class="koku-prog-head">
                                <div class="sesi-badges-row" style="margin-bottom:0;">
                                    <span class="menu-number">P${idx + 1}</span>
                                    <span class="day-badge">Semester ${prog.semester}</span>
                                    <span class="koku-bentuk-pill ${bentukInfo.badgeClass}">${bentukInfo.singkat}</span>
                                    <span class="bobot-pill">${prog.alokasiJP} JP</span>
                                    <span class="rekap-status ${statusCls}">${escapeHtml(prog.status || 'Direncanakan')}</span>
                                </div>

                                <div class="action-group">
                                    <button type="button" class="btn-sm btn-soft-primary" onclick="editProgramKoku('${prog.id}')">Edit</button>
                                    <button type="button" class="btn-sm btn-soft-danger" onclick="hapusProgramKoku('${prog.id}')">Hapus</button>
                                </div>
                            </div>

                            <h3 class="koku-prog-title">${escapeHtml(prog.tema)}</h3>
                            <p class="koku-prog-tp"><strong>Tujuan Pembelajaran:</strong> ${escapeHtml(prog.tujuanPembelajaran)}</p>

                            <div class="koku-prog-meta-grid">
                                <div>
                                    <span class="koku-meta-label">Dimensi Profil Lulusan Fokus</span>
                                    <div class="bentuk-tags" style="margin-top:4px;">${dimChips}</div>
                                </div>

                                <div>
                                    <span class="koku-meta-label">
                                        ${prog.bentuk === 'g7kaih' ? 'Fokus 7 KAIH' : 'Mata Pelajaran / Muatan Terkait'}
                                    </span>
                                    <div class="bentuk-tags" style="margin-top:4px;">
                                        ${prog.bentuk === 'g7kaih'
                                            ? ((prog.kebiasaan7KAIH || []).length > 0
                                                ? prog.kebiasaan7KAIH.map(k => `<span class="koku-mini-tag">${escapeHtml(k)}</span>`).join('')
                                                : `<span class="dash-muted">-</span>`)
                                            : ((prog.mapelTerkait || []).length > 0
                                                ? prog.mapelTerkait.map(m => `<span class="koku-mini-tag">${escapeHtml(m)}</span>`).join('')
                                                : `<span class="dash-muted">Kontekstual Sekolah</span>`)}
                                    </div>
                                </div>
                            </div>

                            <div class="koku-prog-3m">
                                <div><strong>Memahami:</strong> ${escapeHtml(prog.alurMemahami || '-')}</div>
                                <div><strong>Mengaplikasi:</strong> ${escapeHtml(prog.alurMengaplikasi || '-')}</div>
                                <div><strong>Merefleksi:</strong> ${escapeHtml(prog.alurMerefleksi || '-')}</div>
                            </div>

                            <div class="koku-prog-footer">
                                <span class="siswa-cell-sub">📍 ${escapeHtml(prog.lokasi || '-')}</span>
                                <div class="action-group">
                                    <button type="button" class="btn-sm btn-soft-neutral" onclick="navigateTo('/guru/kokurikuler/formatif?program=${prog.id}')">
                                        3.2 Formatif →
                                    </button>
                                    <button type="button" class="btn-sm btn-soft-success" onclick="navigateTo('/guru/kokurikuler/sumatif?program=${prog.id}')">
                                        3.3 Nilai Sumatif →
                                    </button>
                                </div>
                            </div>
                        </article>
                    `;
                }).join('')}
            </div>
        `;

    const content = `
        <!-- PANEL 1: PENGATURAN KELAS SD & METERAN KUOTA JP TAHUNAN -->
        <section class="panel-card koku-quota-card">
            <div class="koku-quota-top">
                <div>
                    <span class="shortcut-tag">STRUKTUR KURIKULUM SD/MI (PANDUAN 2025)</span>
                    <h2>Meteran Alokasi Waktu Kokurikuler — Kelas ${cfg.kelasSD}</h2>
                    <p>
                        Total kuota resmi Kelas ${cfg.kelasSD}: <strong>${kuotaMax} JP/tahun</strong>
                        (Semester 1: <strong>${jpSem1} JP</strong> • Semester 2: <strong>${jpSem2} JP</strong> •
                        ${overKuota
                            ? `<span style="color:#b91c1c; font-weight:700;">Melebihi kuota ${Math.abs(sisaJP)} JP</span>`
                            : `Sisa kuota: <strong>${sisaJP} JP</strong>`})
                    </p>
                </div>

                <div class="koku-kelas-selector">
                    <div class="bobot-field">
                        <label for="koku-cfg-kelas">Pilih Kelas SD</label>
                        <select id="koku-cfg-kelas" class="form-control" style="min-width:130px; padding:8px 10px;" onchange="ubahKelasKokuSD(this.value)">
                            ${Object.entries(KUOTA_JP_KOKURIKULER_SD).map(([kls, jp]) => `
                                <option value="${kls}" ${cfg.kelasSD === kls ? 'selected' : ''}>Kelas ${kls} (${jp} JP)</option>
                            `).join('')}
                        </select>
                    </div>
                    <div class="bobot-field">
                        <label for="koku-cfg-ta">Tahun Ajaran</label>
                        <input type="text" id="koku-cfg-ta" class="form-control" style="width:120px; padding:8px 10px;"
                            value="${escapeHtml(cfg.tahunAjaran)}" onchange="ubahTahunAjaranKoku(this.value)">
                    </div>
                </div>
            </div>

            <div class="coverage-bar-track" style="margin-bottom: 0;">
                <div class="coverage-bar-fill ${overKuota ? 'bar-over' : ''}" style="width: ${persenJP}%;"></div>
            </div>
        </section>

        <!-- PANEL 2: FORMULIR PERENCANAAN PROGRAM KOKURIKULER -->
        <section class="panel-card builder-editor-card" id="koku-form-section">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>${isEdit ? 'Edit Perencanaan Kokurikuler' : 'Buat Perencanaan Kokurikuler Baru'}</h2>
                    <p>Pilih 1 dari 3 bentuk resmi kokurikuler, tentukan dimensi fokus, kerangka pembelajaran, dan alur 3M.</p>
                </div>
                ${isEdit ? `<button type="button" class="btn btn-secondary" onclick="batalEditProgramKoku()">Batal Edit</button>` : ''}
            </div>

            <!-- Tombol Templat Siap Pakai Resmi SD -->
            ${!isEdit ? `
                <div class="koku-template-bar">
                    <span class="koku-template-label">Templat Inspirasi SD (Panduan 2025):</span>
                    <button type="button" class="btn-sm btn-soft-primary" onclick="muatTemplatKoku('lingkungan_sehat')">
                        🌿 Lintas Disiplin: Lingkunganku Sehat (108 JP)
                    </button>
                    <button type="button" class="btn-sm btn-soft-success" onclick="muatTemplatKoku('senam_saih')">
                        🏃 G7KAIH: Senam Anak Indonesia Hebat (48 JP)
                    </button>
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="muatTemplatKoku('kearifan_lokal')">
                        🏡 Cara Lainnya: Kebun & Kearifan Lokal (60 JP)
                    </button>
                </div>
            ` : ''}

            <form id="form-koku-program" onsubmit="simpanProgramKoku(event)">
                <!-- Pemilih 3 Bentuk Kegiatan -->
                <div class="form-group">
                    <label>1. Bentuk Kegiatan Kokurikuler *</label>
                    <div class="koku-bentuk-selector">
                        ${Object.values(BENTUK_KOKURIKULER).map(b => `
                            <button type="button"
                                class="koku-bentuk-btn ${d.bentuk === b.kode ? 'active' : ''}"
                                onclick="pilihBentukKoku('${b.kode}')">
                                <strong>${b.singkat}</strong>
                                <span>${b.kode === 'lintas_disiplin'
                                    ? 'Integrasi ≥ 2 mata pelajaran dalam 1 tema'
                                    : b.kode === 'g7kaih'
                                        ? 'Pembiasaan rutin & jurnal 7 kebiasaan'
                                        : 'Ciri khas sekolah / kearifan lokal'}</span>
                            </button>
                        `).join('')}
                    </div>
                </div>

                <!-- Identitas Dasar -->
                <div class="form-grid-4">
                    <div class="form-group span-2">
                        <label for="koku-tema">Tema / Judul Kegiatan *</label>
                        <input type="text" id="koku-tema" list="daftar-tema-koku" class="form-control"
                            placeholder="Contoh: Lingkunganku Sehat, Aku Kuat"
                            value="${escapeHtml(d.tema)}" required>
                        <datalist id="daftar-tema-koku">
                            ${TEMA_INSPIRASI_KOKURIKULER.map(t => `<option value="${escapeHtml(t)}">`).join('')}
                        </datalist>
                    </div>

                    <div class="form-group">
                        <label for="koku-semester">Semester *</label>
                        <select id="koku-semester" class="form-control" required>
                            <option value="1" ${d.semester === '1' ? 'selected' : ''}>Semester 1 (Ganjil)</option>
                            <option value="2" ${d.semester === '2' ? 'selected' : ''}>Semester 2 (Genap)</option>
                        </select>
                    </div>

                    <div class="form-group">
                        <label for="koku-jp">Alokasi Waktu (JP) *</label>
                        <input type="number" id="koku-jp" class="form-control" min="2" max="252" value="${d.alokasiJP}" required>
                    </div>

                    <div class="form-group span-2">
                        <label for="koku-lokasi">Lokasi Kegiatan</label>
                        <input type="text" id="koku-lokasi" class="form-control"
                            placeholder="Contoh: Lingkungan satuan pendidikan & sekitar"
                            value="${escapeHtml(d.lokasi)}">
                    </div>

                    <div class="form-group span-2">
                        <label for="koku-status">Status Pelaksanaan</label>
                        <select id="koku-status" class="form-control">
                            ${STATUS_PROGRAM_KOKU.map(st => `<option value="${st}" ${d.status === st ? 'selected' : ''}>${st}</option>`).join('')}
                        </select>
                    </div>
                </div>

                <!-- Fokus Dimensi Profil Lulusan -->
                <div class="koku-subpanel">
                    <label class="koku-subpanel-title">2. Dimensi Profil Lulusan yang Dikuatkan * (Pilih minimal 1 dimensi)</label>
                    <div class="dpl-focus-bar">
                        ${dimensiList.map(dim => {
                            const aktif = (d.dimensiFokus || []).includes(dim.id);
                            return `
                                <button type="button"
                                    class="dpl-focus-chip ${aktif ? 'active' : ''}"
                                    onclick="toggleDimensiDraftKoku('${dim.id}')">
                                    <span class="dpl-chip-code">${dim.kode}</span> ${dim.singkat}
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>

                <!-- Pilihan Khusus Menyesuaikan Bentuk Kegiatan -->
                ${d.bentuk === 'g7kaih' ? `
                    <div class="koku-subpanel">
                        <label class="koku-subpanel-title">3. Fokus Gerakan 7 Kebiasaan Anak Indonesia Hebat (G7KAIH) *</label>
                        <div class="dpl-focus-bar">
                            ${TUJUH_KAIH_LIST.map(kb => {
                                const aktif = (d.kebiasaan7KAIH || []).includes(kb);
                                return `
                                    <button type="button"
                                        class="dpl-focus-chip ${aktif ? 'active' : ''}"
                                        onclick="toggle7KaiDraftKoku('${escapeHtml(kb)}')">
                                        ${aktif ? '✓ ' : ''}${escapeHtml(kb)}
                                    </button>
                                `;
                            }).join('')}
                        </div>
                        <span class="field-hint">Kebiasaan yang dicentang akan otomatis muncul sebagai daftar centang harian pada Jurnal 7KAIH di Portal Siswa.</span>
                    </div>
                ` : `
                    <div class="koku-subpanel">
                        <label class="koku-subpanel-title">
                            3. Mata Pelajaran / Muatan Terkait ${d.bentuk === 'lintas_disiplin' ? '(Pilih ≥ 2 Mapel — Sinkron Jadwal Pelajaran)' : '(Opsional)'}
                        </label>
                        <div class="dpl-focus-bar" style="margin-bottom: 10px;">
                            ${opsiMapelGabungan.length === 0
                                ? `<span class="field-hint">Belum ada mapel di 1.2 Jadwal Pelajaran. Anda bisa mengetikkannya di bawah.</span>`
                                : opsiMapelGabungan.map(m => {
                                    const aktif = (d.mapelTerkait || []).includes(m);
                                    return `
                                        <button type="button"
                                            class="dpl-focus-chip ${aktif ? 'active' : ''}"
                                            onclick="toggleMapelDraftKoku('${encParam(m)}')">
                                            ${aktif ? '✓ ' : ''}${escapeHtml(m)}
                                        </button>
                                    `;
                                }).join('')}
                        </div>
                        <input type="text" id="koku-mapel-extra" class="form-control"
                            placeholder="Tambah muatan lain (opsional, pisahkan koma — misal: Seni Budaya, Muatan Lokal)"
                            value="${escapeHtml(d._mapelExtraText || '')}">
                    </div>
                `}

                <!-- Tujuan Pembelajaran -->
                <div class="form-group">
                    <label for="koku-tp">4. Tujuan Pembelajaran Kokurikuler * (Gabungan Kompetensi DPL + Konten Tema)</label>
                    <textarea id="koku-tp" class="form-control" rows="2"
                        placeholder="Contoh: Murid mampu mengidentifikasi kondisi lingkungan sekitar dan menyampaikan pesan ajakan hidup bersih secara kreatif."
                        required>${escapeHtml(d.tujuanPembelajaran)}</textarea>
                </div>

                <!-- 4 Kerangka Pembelajaran Mendalam -->
                <div class="koku-subpanel">
                    <label class="koku-subpanel-title">5. Kerangka Pembelajaran Mendalam (4 Komponen Panduan 2025)</label>
                    <div class="form-grid-2">
                        <div class="form-group">
                            <label for="koku-pedagogis">Praktik Pedagogis</label>
                            <input type="text" id="koku-pedagogis" class="form-control"
                                placeholder="Contoh: Pembelajaran berbasis proyek / inkuiri / pembiasaan"
                                value="${escapeHtml(d.praktikPedagogis)}">
                        </div>
                        <div class="form-group">
                            <label for="koku-lingkungan">Lingkungan Pembelajaran</label>
                            <input type="text" id="koku-lingkungan" class="form-control"
                                placeholder="Contoh: Kelas, halaman sekolah, kebun, dan ruang digital"
                                value="${escapeHtml(d.lingkunganBelajar)}">
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="koku-kemitraan">Kemitraan (Catur Pusat: Sekolah, Keluarga, Masyarakat, Media)</label>
                            <input type="text" id="koku-kemitraan" class="form-control"
                                placeholder="Contoh: Kolaborasi guru, orang tua, dan puskesmas/komunitas"
                                value="${escapeHtml(d.kemitraan)}">
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="koku-digital">Pemanfaatan Teknologi Digital</label>
                            <input type="text" id="koku-digital" class="form-control"
                                placeholder="Contoh: Video edukasi, dokumentasi foto, jurnal digital"
                                value="${escapeHtml(d.pemanfaatanDigital)}">
                        </div>
                    </div>
                </div>

                <!-- Alur Aktivitas 3M (Memahami - Mengaplikasi - Merefleksi) -->
                <div class="koku-subpanel">
                    <label class="koku-subpanel-title">6. Rangkaian Aktivitas Pengalaman Belajar (Memahami – Mengaplikasi – Merefleksi)</label>
                    <div class="koku-3m-grid">
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="koku-memahami">Tahap Memahami</label>
                            <textarea id="koku-memahami" class="form-control" rows="2"
                                placeholder="Eksplorasi awal, pengamatan masalah, atau diskusi sumber belajar...">${escapeHtml(d.alurMemahami)}</textarea>
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="koku-mengaplikasi">Tahap Mengaplikasi</label>
                            <textarea id="koku-mengaplikasi" class="form-control" rows="2"
                                placeholder="Aksi nyata, pembuatan karya, proyek kelompok, atau pembiasaan rutin...">${escapeHtml(d.alurMengaplikasi)}</textarea>
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="koku-merefleksi">Tahap Merefleksi</label>
                            <textarea id="koku-merefleksi" class="form-control" rows="2"
                                placeholder="Presentasi karya, evaluasi jurnal, refleksi makna, dan kesepakatan tindak lanjut...">${escapeHtml(d.alurMerefleksi)}</textarea>
                        </div>
                    </div>
                </div>

                <div class="builder-form-footer">
                    ${isEdit ? `<button type="button" class="btn btn-secondary" onclick="batalEditProgramKoku()">Batal</button>` : ''}
                    <button type="submit" class="btn btn-primary">
                        ✓ ${isEdit ? 'Simpan Perubahan Program' : 'Simpan Program Kokurikuler'}
                    </button>
                </div>
            </form>
        </section>

        <!-- PANEL 3: DAFTAR PROGRAM KOKURIKULER TERSIMPAN -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Daftar Program Kokurikuler Kelas ${cfg.kelasSD} (${semuaProgram.length} Program)</h2>
                    <p>Total alokasi waktu: <strong>${jpTotal} / ${kuotaMax} JP</strong> untuk Tahun Ajaran ${escapeHtml(cfg.tahunAjaran)}.</p>
                </div>
                <div class="filter-bar" style="margin-bottom: 0;">
                    <button type="button" class="filter-chip ${filterSemesterKoku === 'semua' ? 'active' : ''}" onclick="ubahFilterSemKoku('semua')">Semua Semester</button>
                    <button type="button" class="filter-chip ${filterSemesterKoku === '1' ? 'active' : ''}" onclick="ubahFilterSemKoku('1')">Semester 1</button>
                    <button type="button" class="filter-chip ${filterSemesterKoku === '2' ? 'active' : ''}" onclick="ubahFilterSemKoku('2')">Semester 2</button>
                </div>
            </div>

            ${cardsProgramHTML}
        </section>
    `;

    renderGuruLayout({
        title: '3.1 Perencanaan & Alokasi JP Kokurikuler',
        subtitle: `Susun program kokurikuler Kelas ${cfg.kelasSD} SD secara terencana, kontekstual, dan sesuai kuota JP tahunan.`,
        backUrl: '/guru/kokurikuler',
        backLabel: 'Kembali ke Menu Kokurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Kokurikuler', url: '/guru/kokurikuler' },
            { label: 'Perencanaan & Alokasi JP' }
        ],
        content
    });
}

// Aksi-aksi Interaktif Halaman 3.1
function ubahKelasKokuSD(kelasBaru) {
    sinkronDraftProgramKoku();
    const cfg = getKokuConfig();
    cfg.kelasSD = kelasBaru;
    saveKokuConfig(cfg);
    showToast(`Kuota kokurikuler disesuaikan untuk Kelas ${kelasBaru} SD (${KUOTA_JP_KOKURIKULER_SD[kelasBaru]} JP/tahun).`, 'info');
    renderKokurikulerProgramUI();
}

function ubahTahunAjaranKoku(taBaru) {
    const cfg = getKokuConfig();
    cfg.tahunAjaran = (taBaru || '').trim() || '2026/2027';
    saveKokuConfig(cfg);
}

function pilihBentukKoku(kodeBentuk) {
    sinkronDraftProgramKoku();
    kokuDraft.bentuk = kodeBentuk;
    renderKokurikulerProgramUI();
}

function toggleDimensiDraftKoku(dimId) {
    sinkronDraftProgramKoku();
    const list = kokuDraft.dimensiFokus || [];
    const idx = list.indexOf(dimId);
    if (idx !== -1) {
        if (list.length === 1) {
            showToast('Minimal 1 Dimensi Profil Lulusan harus dipilih.', 'warning');
            return;
        }
        list.splice(idx, 1);
    } else {
        list.push(dimId);
        list.sort();
    }
    kokuDraft.dimensiFokus = list;
    renderKokurikulerProgramUI();
}

function toggle7KaiDraftKoku(kebiasaan) {
    sinkronDraftProgramKoku();
    const list = kokuDraft.kebiasaan7KAIH || [];
    const idx = list.indexOf(kebiasaan);
    if (idx !== -1) list.splice(idx, 1);
    else list.push(kebiasaan);
    kokuDraft.kebiasaan7KAIH = list;
    renderKokurikulerProgramUI();
}

function toggleMapelDraftKoku(encodedMapel) {
    sinkronDraftProgramKoku();
    const mapel = decodeURIComponent(encodedMapel);
    const list = kokuDraft.mapelTerkait || [];
    const idx = list.indexOf(mapel);
    if (idx !== -1) list.splice(idx, 1);
    else list.push(mapel);
    kokuDraft.mapelTerkait = list;
    renderKokurikulerProgramUI();
}

function muatTemplatKoku(kodeTemplat) {
    const tpl = TEMPLAT_KOKURIKULER_SD[kodeTemplat];
    if (!tpl) return;
    kokuDraft = {
        ...buatDraftProgramKokuKosong(),
        ...JSON.parse(JSON.stringify(tpl)),
        id: null
    };
    showToast(`Templat "${tpl.tema}" berhasil dimuat. Anda bebas menyuntingnya sebelum menyimpan.`, 'success');
    renderKokurikulerProgramUI();
}

function simpanProgramKoku(event) {
    event.preventDefault();
    sinkronDraftProgramKoku();
    const d = kokuDraft;

    if (!d.tema.trim()) {
        showToast('Tema / Judul kegiatan wajib diisi.', 'warning');
        return;
    }
    if (!d.dimensiFokus || d.dimensiFokus.length === 0) {
        showToast('Pilih minimal 1 Dimensi Profil Lulusan fokus.', 'warning');
        return;
    }
    if (d.bentuk === 'g7kaih' && (!d.kebiasaan7KAIH || d.kebiasaan7KAIH.length === 0)) {
        showToast('Pilih minimal 1 kebiasaan pada Gerakan 7KAIH.', 'warning');
        return;
    }

    // Gabungkan mapel pilihan + mapel tambahan manual
    const extraList = (d._mapelExtraText || '')
        .split(',')
        .map(x => x.trim())
        .filter(Boolean);
    const mapelFinal = [...new Set([...(d.mapelTerkait || []), ...extraList])];

    if (d.bentuk === 'lintas_disiplin' && mapelFinal.length < 2) {
        showToast('Pembelajaran Kolaboratif Lintas Disiplin Ilmu minimal melibatkan 2 mata pelajaran.', 'warning');
        return;
    }

    const semuaProgram = EduDB.get('kokurikuler_program', []);
    const now = new Date().toISOString();
    const isEdit = Boolean(d.id);
    const programId = d.id || ('koku_' + Date.now() + '_' + Math.floor(Math.random() * 1000));

    const programFinal = {
        id: programId,
        semester: d.semester || '1',
        bentuk: d.bentuk,
        tema: d.tema.trim(),
        alokasiJP: Math.max(1, Number(d.alokasiJP) || 1),
        lokasi: (d.lokasi || '').trim(),
        dimensiFokus: [...d.dimensiFokus],
        mapelTerkait: d.bentuk === 'g7kaih' ? [] : mapelFinal,
        kebiasaan7KAIH: d.bentuk === 'g7kaih' ? [...d.kebiasaan7KAIH] : [],
        tujuanPembelajaran: (d.tujuanPembelajaran || '').trim(),
        praktikPedagogis: (d.praktikPedagogis || '').trim(),
        lingkunganBelajar: (d.lingkunganBelajar || '').trim(),
        kemitraan: (d.kemitraan || '').trim(),
        pemanfaatanDigital: (d.pemanfaatanDigital || '').trim(),
        alurMemahami: (d.alurMemahami || '').trim(),
        alurMengaplikasi: (d.alurMengaplikasi || '').trim(),
        alurMerefleksi: (d.alurMerefleksi || '').trim(),
        status: d.status || 'Direncanakan',
        createdAt: d.createdAt || now,
        updatedAt: now
    };

    if (isEdit) {
        const idx = semuaProgram.findIndex(p => p.id === programId);
        if (idx !== -1) semuaProgram[idx] = programFinal;
    } else {
        semuaProgram.push(programFinal);

        // Jika berasal dari templat yang memiliki rubrik default, langsung siapkan kerangka rubriknya untuk Tahap 15
        if (Array.isArray(d.rubrikDefault) && d.rubrikDefault.length > 0) {
            const semuaSumatif = EduDB.get('kokurikuler_sumatif', {});
            if (!semuaSumatif[programId]) {
                semuaSumatif[programId] = {
                    rubrik: d.rubrikDefault.filter(r => programFinal.dimensiFokus.includes(r.dimensiId)),
                    nilaiSiswa: {}
                };
                EduDB.set('kokurikuler_sumatif', semuaSumatif);
            }
        }
    }

    EduDB.set('kokurikuler_program', semuaProgram);
    kokuDraft = buatDraftProgramKokuKosong();
    showToast(`✓ Program kokurikuler "${programFinal.tema}" berhasil disimpan!`, 'success');
    renderKokurikulerProgramUI();
}

function editProgramKoku(programId) {
    const semuaProgram = EduDB.get('kokurikuler_program', []);
    const target = semuaProgram.find(p => p.id === programId);
    if (!target) return;
    kokuDraft = JSON.parse(JSON.stringify(target));
    renderKokurikulerProgramUI();
    document.getElementById('koku-form-section')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function batalEditProgramKoku() {
    kokuDraft = buatDraftProgramKokuKosong();
    renderKokurikulerProgramUI();
}

function hapusProgramKoku(programId) {
    const semuaProgram = EduDB.get('kokurikuler_program', []);
    const target = semuaProgram.find(p => p.id === programId);
    if (!target) return;

    if (!confirm(`Hapus program kokurikuler "${target.tema}" beserta catatan formatif, sumatif, dan evaluasinya?`)) {
        return;
    }

    EduDB.set('kokurikuler_program', semuaProgram.filter(p => p.id !== programId));

    // Bersihkan data turunan program
    ['kokurikuler_formatif', 'kokurikuler_sumatif', 'kokurikuler_evaluasi'].forEach(key => {
        const obj = EduDB.get(key, {});
        if (obj[programId]) {
            delete obj[programId];
            EduDB.set(key, obj);
        }
    });

    if (kokuDraft && kokuDraft.id === programId) {
        kokuDraft = buatDraftProgramKokuKosong();
    }

    showToast(`Program "${target.tema}" berhasil dihapus.`, 'info');
    renderKokurikulerProgramUI();
}

function ubahFilterSemKoku(sem) {
    sinkronDraftProgramKoku();
    filterSemesterKoku = sem;
    renderKokurikulerProgramUI();
}