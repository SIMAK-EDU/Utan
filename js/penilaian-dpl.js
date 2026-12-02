/* =========================================================
   TAHAP 10: DATA RESMI DPL SD (SK BSKAP 058/H/KR/2025)
   & MODUL 2.5 PENILAIAN DPL (100% MANUAL — TANPA AI)
   ========================================================= */

const DPL_LEVEL_LIST = ['Berkembang', 'Cakap', 'Mahir'];

const DPL_LEVEL_RANK = {
    Berkembang: 1,
    Cakap: 2,
    Mahir: 3
};

// KAMUS RESMI 8 DIMENSI & 25 SUBDIMENSI JENJANG SEKOLAH DASAR
// (Teks utuh sesuai SK BSKAP Nomor 058/H/KR/2025 — tidak diubah)
const DPL_SD_DATA = [
    {
        id: 'd1',
        kode: 'D1',
        singkat: 'Keimanan',
        nama: 'Keimanan dan Ketakwaan terhadap Tuhan Yang Maha Esa',
        subdimensi: [
            {
                id: 'd1_1',
                nama: 'Hubungan dengan Tuhan Yang Maha Esa',
                deskripsi: {
                    Berkembang: 'Mengenal ajaran Tuhan Yang Maha Esa melalui cerita, doa, dan praktek ibadah sesuai agamanya serta mulai memahami nilai kebaikan dalam kehidupan nyata.',
                    Cakap: 'Membiasakan diri melaksanakan ajaran Tuhan Yang Maha Esa dalam kehidupan nyata secara konsisten dengan bimbingan orang tua dan guru serta mampu mensyukurinya.',
                    Mahir: 'Melaksanakan ibadah secara mandiri sesuai ajaran Tuhan Yang Maha Esa secara konsisten dalam kehidupan nyata serta menjadi contoh dalam beribadah dan sikap religius di sekolah dan keluarga.'
                }
            },
            {
                id: 'd1_2',
                nama: 'Hubungan dengan sesama Manusia',
                deskripsi: {
                    Berkembang: 'Mengenal dan mencoba bersikap jujur, peduli, dan tanggung jawab dengan bimbingan.',
                    Cakap: 'Membiasakan bersikap jujur, adil, peduli, dan bertanggung jawab dalam interaksi dalam kehidupan nyata.',
                    Mahir: 'Mampu mengajak teman sebaya untuk peduli terhadap lingkungan serta menunjukkan inisiatif dalam menjaga kebersihan lingkungan dan kelestarian alam sekitar.'
                }
            },
            {
                id: 'd1_3',
                nama: 'Hubungan dengan Lingkungan Alam',
                deskripsi: {
                    Berkembang: 'Menunjukkan pemahaman tentang pentingnya menjaga kebersihan lingkungan dan kelestarian alam dengan bimbingan.',
                    Cakap: 'Membiasakan menjaga kebersihan lingkungan dan kelestarian alam secara konsisten dan mandiri.',
                    Mahir: 'Menjadi contoh bagi teman dalam kepedulian lingkungan serta mampu menunjukkan inisiatif dalam menjaga kebersihan lingkungan dan kelestarian alam.'
                }
            }
        ]
    },
    {
        id: 'd2',
        kode: 'D2',
        singkat: 'Kewargaan',
        nama: 'Kewargaan',
        subdimensi: [
            {
                id: 'd2_1',
                nama: 'Kewargaan Lokal',
                deskripsi: {
                    Berkembang: 'Menunjukkan kesadaran atas aturan, norma, dan nilai sosial budaya yang berlaku di keluarga, satuan pendidikan, dan masyarakat.',
                    Cakap: 'Berperilaku sesuai aturan, norma, dan nilai sosial budaya yang berlaku di keluarga, satuan pendidikan, dan masyarakat dengan bimbingan.',
                    Mahir: 'Berperilaku sesuai aturan, norma, dan nilai sosial budaya yang berlaku di keluarga, satuan pendidikan, dan masyarakat secara mandiri.'
                }
            },
            {
                id: 'd2_2',
                nama: 'Kewargaan Nasional',
                deskripsi: {
                    Berkembang: 'Menunjukkan kesadaran atas aturan, norma, dan nilai sosial budaya yang berlaku di lingkup nasional.',
                    Cakap: 'Berperilaku sesuai aturan, norma, dan nilai sosial budaya yang berlaku di lingkup nasional dengan bimbingan.',
                    Mahir: 'Berperilaku sesuai aturan, norma, dan nilai sosial budaya yang berlaku di lingkup nasional secara mandiri.'
                }
            },
            {
                id: 'd2_3',
                nama: 'Kewargaan Global',
                deskripsi: {
                    Berkembang: 'Mengenali keberadaan negara lain di dunia dan simbol-simbolnya.',
                    Cakap: 'Mengenal aturan, norma, dan nilai sosial budaya yang berlaku di lingkup global untuk menguatkan wawasan kebangsaan.',
                    Mahir: 'Berperilaku sesuai aturan, norma, dan nilai sosial budaya yang berlaku di lingkup global dan menghargai keberagamannya dengan tetap menjaga identitas diri dan budaya nasional.'
                }
            }
        ]
    },
    {
        id: 'd3',
        kode: 'D3',
        singkat: 'Penalaran Kritis',
        nama: 'Penalaran Kritis',
        subdimensi: [
            {
                id: 'd3_1',
                nama: 'Penyampaian Argumentasi',
                deskripsi: {
                    Berkembang: 'Menyampaikan argumen sederhana namun belum tepat.',
                    Cakap: 'Menyampaikan argumen sederhana secara runtut disertai alasan.',
                    Mahir: 'Menyampaikan argumen sederhana secara runtut disertai alasan secara mandiri.'
                }
            },
            {
                id: 'd3_2',
                nama: 'Pengambilan Keputusan',
                deskripsi: {
                    Berkembang: 'Mengambil keputusan namun belum logis dan belum berdasarkan informasi yang relevan.',
                    Cakap: 'Mengambil keputusan secara logis berdasarkan informasi yang relevan.',
                    Mahir: 'Mengambil keputusan secara logis berdasarkan informasi yang relevan secara mandiri.'
                }
            },
            {
                id: 'd3_3',
                nama: 'Penyelesaian Masalah',
                deskripsi: {
                    Berkembang: 'Menyelesaikan masalah sederhana dan menghasilkan solusi namun kurang tepat.',
                    Cakap: 'Menyelesaikan masalah sederhana dan menghasilkan solusi yang tepat sesuai dengan konteks.',
                    Mahir: 'Menyelesaikan masalah sederhana dan menghasilkan solusi yang tepat sesuai dengan konteks secara mandiri.'
                }
            }
        ]
    },
    {
        id: 'd4',
        kode: 'D4',
        singkat: 'Kreativitas',
        nama: 'Kreativitas',
        subdimensi: [
            {
                id: 'd4_1',
                nama: 'Gagasan baru',
                deskripsi: {
                    Berkembang: 'Menyampaikan gagasan secara sederhana meskipun belum runtut.',
                    Cakap: 'Menyampaikan gagasan sederhana dengan runtut dan jelas.',
                    Mahir: 'Menyampaikan beberapa gagasan sederhana dengan jelas, logis, dan relevan.'
                }
            },
            {
                id: 'd4_2',
                nama: 'Fleksibilitas berpikir',
                deskripsi: {
                    Berkembang: 'Menemukan solusi masalah sederhana yang ditemui di lingkungan kelas dengan bantuan orang dewasa.',
                    Cakap: 'Menemukan solusi alternatif dengan mengadaptasi berbagai gagasan.',
                    Mahir: 'Menemukan beberapa solusi alternatif dan memberikan umpan balik pada alternatif solusinya.'
                }
            },
            {
                id: 'd4_3',
                nama: 'Karya',
                deskripsi: {
                    Berkembang: 'Membuat tindakan dan/atau karya sederhana yang kreatif sesuai minat dan kesukannya.',
                    Cakap: 'Membuat tindakan dan/atau karya sederhana yang kreatif dengan berbagai ide yang sesuai minat dan kesukaannya.',
                    Mahir: 'Membuat tindakan dan/atau karya sederhana yang kreatif dengan berbagai ide yang sesuai minat dan kesukaannya serta mengkritisi tindakan dan/atau karya yang dihasilkan.'
                }
            }
        ]
    },
    {
        id: 'd5',
        kode: 'D5',
        singkat: 'Kolaborasi',
        nama: 'Kolaborasi',
        subdimensi: [
            {
                id: 'd5_1',
                nama: 'Peduli',
                deskripsi: {
                    Berkembang: 'Mulai menunjukkan kepedulian pada teman sebaya dan anggota keluarga dengan bimbingan guru dan orang tua di lingkungan satuan pendidikan dan keluarga.',
                    Cakap: 'Menunjukkan kepedulian secara konsisten pada teman sebaya dan anggota keluarga dengan bimbingan guru dan orang tua di lingkungan satuan pendidikan dan keluarga.',
                    Mahir: 'Menunjukkan inisiatif kepedulian secara konsisten pada teman sebaya dan anggota keluarga di lingkungan satuan pendidikan dan keluarga.'
                }
            },
            {
                id: 'd5_2',
                nama: 'Berbagi',
                deskripsi: {
                    Berkembang: 'Mulai berbagi hal yang dianggap penting dan berharga kepada teman sebaya dan anggota keluarga dengan bimbingan guru dan orang tua.',
                    Cakap: 'Berbagi hal yang dianggap penting dan berharga kepada teman atau anggota keluarga dengan bimbingan guru dan orang tua.',
                    Mahir: 'Menunjukkan inisiatif untuk berbagi hal yang dianggap penting dan berharga kepada teman atau anggota keluarga.'
                }
            },
            {
                id: 'd5_3',
                nama: 'Kerja sama',
                deskripsi: {
                    Berkembang: 'Mulai bekerjasama dengan teman sebaya dan anggota keluarga dengan bimbingan guru dan orang tua di lingkungan satuan pendidikan dan keluarga.',
                    Cakap: 'Bekerjasama dengan teman sebaya dan anggota keluarga dengan bimbingan guru dan orang tua di lingkungan satuan pendidikan dan keluarga.',
                    Mahir: 'Menunjukkan inisiatif untuk bekerjasama dengan teman sebaya dan anggota keluarga di lingkungan satuan pendidikan dan keluarga.'
                }
            }
        ]
    },
    {
        id: 'd6',
        kode: 'D6',
        singkat: 'Kemandirian',
        nama: 'Kemandirian',
        subdimensi: [
            {
                id: 'd6_1',
                nama: 'Bertanggung Jawab',
                deskripsi: {
                    Berkembang: 'Melakukan upaya mencapai tujuan pembelajaran sesuai arahan.',
                    Cakap: 'Berlatih menetapkan tujuan pembelajaran untuk dirinya.',
                    Mahir: 'Berlatih mencapai tujuan pembelajaran yang telah ditentukan sendiri secara tepat waktu.'
                }
            },
            {
                id: 'd6_2',
                nama: 'Kepemimpinan',
                deskripsi: {
                    Berkembang: 'Menjalankan peran yang diberikan dalam konteks pembelajaran sesuai arahan.',
                    Cakap: 'Menjalankan peran yang diberikan dalam konteks pembelajaran dengan arahan minimal.',
                    Mahir: 'Berinisiatif untuk menjalankan peran dalam konteks pembelajaran secara otonom.'
                }
            },
            {
                id: 'd6_3',
                nama: 'Pengembangan Diri',
                deskripsi: {
                    Berkembang: 'Mengenal minat dan bakat sebagai potensi diri dengan bimbingan penuh.',
                    Cakap: 'Mengenal minat dan bakat sebagai potensi diri dan mengeksplorasi berbagai kegiatan pengembangan diri dengan bimbingan.',
                    Mahir: 'Mengenal minat dan bakat sebagai potensi diri dan mengeksplorasi berbagai kegiatan pengembangan diri dengan bimbingan minimal.'
                }
            }
        ]
    },
    {
        id: 'd7',
        kode: 'D7',
        singkat: 'Kesehatan',
        nama: 'Kesehatan',
        subdimensi: [
            {
                id: 'd7_1',
                nama: 'Hidup bersih dan sehat',
                deskripsi: {
                    Berkembang: 'Berperilaku hidup bersih dan sehat dengan memperhatikan dan menjaga kebersihan diri namun masih perlu bimbingan.',
                    Cakap: 'Berperilaku hidup bersih dan sehat dengan memperhatikan dan menjaga kebersihan diri dengan bimbingan minimal.',
                    Mahir: 'Mengajak orang lain untuk bersama-sama berperilaku hidup bersih dan sehat dengan memperhatikan dan menjaga kebersihan diri secara otonom dan teratur.'
                }
            },
            {
                id: 'd7_2',
                nama: 'Kebugaran, kesehatan fisik, dan kesehatan mental',
                deskripsi: {
                    Berkembang: 'Berperilaku sehat fisik dan mental, menjaga kebugaran dengan berolahraga secara teratur, menerapkan pola makan sehat dan bergizi seimbang, serta mengendalikan emosi dengan bimbingan penuh.',
                    Cakap: 'Berperilaku sehat fisik dan mental, menjaga kebugaran dengan berolahraga secara teratur, menerapkan pola makan sehat dan bergizi seimbang, serta mengendalikan emosi dengan bimbingan.',
                    Mahir: 'Mengajak teman sebaya agar berperilaku sehat secara fisik dan mental, menjaga kebugaran dengan berolahraga secara teratur, menerapkan pola makan sehat dan bergizi seimbang, serta mengendalikan emosi dengan bimbingan minimal.'
                }
            },
            {
                id: 'd7_3',
                nama: 'Kesehatan Lingkungan',
                deskripsi: {
                    Berkembang: 'Berperan aktif meningkatkan kesehatan lingkungan rumah dan sekolah dengan bimbingan penuh.',
                    Cakap: 'Berperan aktif meningkatkan kesehatan lingkungan rumah dan sekolah.',
                    Mahir: 'Mengajak teman sebaya untuk meningkatkan kesehatan lingkungan rumah dan sekolah.'
                }
            }
        ]
    },
    {
        id: 'd8',
        kode: 'D8',
        singkat: 'Komunikasi',
        nama: 'Komunikasi',
        subdimensi: [
            {
                id: 'd8_1',
                nama: 'Menyimak',
                deskripsi: {
                    Berkembang: 'Mendengarkan secara aktif sejumlah teks lisan sederhana yang dipilih untuk mendapatkan informasi eksplisit dan implisit.',
                    Cakap: 'Mendengarkan secara aktif sejumlah teks lisan sederhana yang dipilih untuk mendapatkan informasi eksplisit dan implisit, dan memberikan tanggapan sederhana.',
                    Mahir: 'Mendengarkan secara aktif sejumlah teks lisan sederhana yang dipilih untuk mendapatkan informasi eksplisit dan implisit, dan memberikan tanggapan sederhana dan kritis.'
                }
            },
            {
                id: 'd8_2',
                nama: 'Berbicara',
                deskripsi: {
                    Berkembang: 'Menyampaikan, menggali, dan menanggapi secara lisan berbagai jenis informasi melalui teks lisan sederhana namun belum tepat dan lancar.',
                    Cakap: 'Menyampaikan, menggali, dan menanggapi secara lisan berbagai jenis informasi melalui teks lisan sederhana secara cukup tepat, lancar, dan efektif.',
                    Mahir: 'Menyampaikan, menggali, dan menanggapi secara lisan berbagai jenis informasi melalui teks lisan sederhana secara benar, tepat, lancar, dan efektif.'
                }
            },
            {
                id: 'd8_3',
                nama: 'Membaca',
                deskripsi: {
                    Berkembang: 'Membaca secara aktif sejumlah teks tertulis sederhana yang dipilih untuk mendapatkan informasi eksplisit dan implisit.',
                    Cakap: 'Membaca secara aktif sejumlah teks tertulis sederhana yang dipilih untuk mendapatkan informasi eksplisit dan implisit, dan memberikan tanggapan sederhana.',
                    Mahir: 'Membaca secara aktif sejumlah teks tertulis sederhana yang dipilih untuk mendapatkan informasi eksplisit dan implisit, dan memberikan tanggapan sederhana dan kritis.'
                }
            },
            {
                id: 'd8_4',
                nama: 'Menulis',
                deskripsi: {
                    Berkembang: 'Menyampaikan, menggali, dan menanggapi secara lisan berbagai jenis informasi melalui teks tertulis sederhana namun belum tepat dan lancar.',
                    Cakap: 'Menyampaikan, menggali, dan menanggapi secara lisan berbagai jenis informasi melalui teks tertulis sederhana secara cukup tepat, lancar, dan efektif.',
                    Mahir: 'Menyampaikan, menggali, dan menanggapi secara lisan berbagai jenis informasi melalui teks tertulis sederhana secara benar, tepat, lancar, dan efektif.'
                }
            }
        ]
    }
];

// =========================================================
// FUNGSI HELPER BERSAMA (DIPAKAI DI 2.5 & 2.6 REKAP DPL)
// =========================================================
function getDplSubdimensiFlat() {
    const hasil = [];
    DPL_SD_DATA.forEach(dim => {
        dim.subdimensi.forEach(sub => {
            hasil.push({
                ...sub,
                dimensiId: dim.id,
                dimensiKode: dim.kode,
                dimensiSingkat: dim.singkat,
                dimensiNama: dim.nama
            });
        });
    });
    return hasil;
}

function getDplSubdimensiById(subId) {
    return getDplSubdimensiFlat().find(s => s.id === subId) || null;
}

function getDplDeskripsiResmi(subId, level) {
    const sub = getDplSubdimensiById(subId);
    if (!sub || !level) return '';
    return sub.deskripsi[level] || '';
}

function getDplLevelClass(level) {
    if (level === 'Berkembang') return 'dpl-berkembang';
    if (level === 'Cakap')      return 'dpl-cakap';
    if (level === 'Mahir')      return 'dpl-mahir';
    return 'dpl-kosong';
}

// =========================================================
// STATE & HALAMAN 2.5 PENILAIAN DPL (#/guru/intrakurikuler/penilaian-dpl)
// =========================================================
let dplState = null;

function renderPenilaianDplPage(params = {}) {
    const daftarSiswa = EduDB.get('siswa', []);
    const semuaDpl = EduDB.get('dpl_penilaian', {});

    const tanggalAktif = (params.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(params.tanggal))
        ? params.tanggal
        : getTodayDateString();

    // Cek apakah menyalin dasar dari tanggal masa lampau (dipicu dari 2.6 Rekap DPL)
    const salinDari = (params.salinDari && semuaDpl[params.salinDari]) ? params.salinDari : null;
    const dataSumber = salinDari ? semuaDpl[salinDari] : (semuaDpl[tanggalAktif] || null);

    // Jika belum ada siswa di kelas
    if (daftarSiswa.length === 0) {
        renderGuruLayout({
            title: '2.5 Penilaian DPL',
            subtitle: 'Penilaian 8 Dimensi Profil Lulusan jenjang Sekolah Dasar (SK BSKAP 058/H/KR/2025).',
            backUrl: '/guru/intrakurikuler',
            backLabel: 'Kembali ke Intrakurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
                { label: 'Penilaian DPL' }
            ],
            content: `
                <section class="empty-page-card">
                    <div class="empty-icon">🧭</div>
                    <h2>Belum Ada Data Siswa</h2>
                    <p>Tambahkan siswa terlebih dahulu pada menu <strong>1.1 Data Siswa</strong> sebelum melakukan Penilaian DPL.</p>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/data-kelas/siswa')">
                        Buka 1.1 Data Siswa →
                    </button>
                </section>
            `
        });
        return;
    }

    // Siapkan records per siswa
    const recordsMap = {};
    daftarSiswa.forEach(sw => {
        const existing = dataSumber && dataSumber.records ? dataSumber.records[sw.id] : null;
        recordsMap[sw.id] = {
            penilaian: existing && existing.penilaian ? { ...existing.penilaian } : {},
            catatan: salinDari ? '' : (existing ? (existing.catatan || '') : '')
        };
    });

    // Cek apakah diarahkan langsung ke subdimensi tertentu (dari Detektor Cakupan di Tahap 11)
    const targetSub = params.subdimensi ? getDplSubdimensiById(params.subdimensi) : null;
    const semuaDimensiId = DPL_SD_DATA.map(d => d.id);
    let dimensiFokusAwal = (dataSumber && Array.isArray(dataSumber.dimensiFokus) && dataSumber.dimensiFokus.length > 0)
        ? [...dataSumber.dimensiFokus]
        : [...semuaDimensiId];

    if (targetSub && !dimensiFokusAwal.includes(targetSub.dimensiId)) {
        dimensiFokusAwal.push(targetSub.dimensiId);
    }

    dplState = {
        tanggal: tanggalAktif,
        kegiatan: salinDari ? '' : (dataSumber ? (dataSumber.kegiatan || '') : ''),
        dimensiFokus: dimensiFokusAwal,
        mode: targetSub ? 'subdimensi' : 'siswa',
        activeSiswaId: daftarSiswa[0].id,
        activeDimensiId: targetSub ? targetSub.dimensiId : dimensiFokusAwal[0],
        activeSubdimensiId: targetSub ? targetSub.id : (DPL_SD_DATA.find(d => d.id === dimensiFokusAwal[0])?.subdimensi[0]?.id || 'd1_1'),
        records: recordsMap,
        isSaved: Boolean(!salinDari && semuaDpl[tanggalAktif]),
        savedAt: (!salinDari && semuaDpl[tanggalAktif]) ? semuaDpl[tanggalAktif].savedAt : null,
        disalinDari: salinDari
    };

    if (salinDari) {
        showToast(`Data dasar disalin dari ${formatTanggalIndo(salinDari)}. Sesuaikan perkembangan siswa lalu klik Simpan.`, 'info');
    }

    renderPenilaianDplUI();
}

function hitungProgresSiswaDpl(siswaId) {
    const rec = dplState.records[siswaId];
    const fokusSubIds = DPL_SD_DATA
        .filter(d => dplState.dimensiFokus.includes(d.id))
        .flatMap(d => d.subdimensi.map(s => s.id));

    const terisi = fokusSubIds.filter(id => rec && rec.penilaian[id]).length;
    return { terisi, total: fokusSubIds.length };
}

function buatMarkupStatusSimpanDpl() {
    if (dplState.isSaved) {
        const jam = formatJamSimpan(dplState.savedAt);
        return `
            <div class="saved-check-badge">
                <span class="check-circle">✓</span>
                <div>
                    <strong>Penilaian DPL tersimpan</strong>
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

function perbaruiIndikatorSimpanDpl() {
    const html = buatMarkupStatusSimpanDpl();
    const topEl = document.getElementById('dpl-saved-top');
    const botEl = document.getElementById('dpl-saved-bottom');
    if (topEl) topEl.innerHTML = html;
    if (botEl) botEl.innerHTML = html;
}

function renderPenilaianDplUI() {
    const daftarSiswa = EduDB.get('siswa', []);
    const s = dplState;

    // Pastikan dimensi/subdimensi aktif selalu valid dengan fokus
    const dimensiAktifList = DPL_SD_DATA.filter(d => s.dimensiFokus.includes(d.id));
    if (dimensiAktifList.length > 0 && !s.dimensiFokus.includes(s.activeDimensiId)) {
        s.activeDimensiId = dimensiAktifList[0].id;
        s.activeSubdimensiId = dimensiAktifList[0].subdimensi[0].id;
    }

    const fokusChipsHTML = DPL_SD_DATA.map(dim => {
        const aktif = s.dimensiFokus.includes(dim.id);
        return `
            <button type="button"
                class="dpl-focus-chip ${aktif ? 'active' : ''}"
                onclick="toggleDimensiFokusDpl('${dim.id}')">
                <span class="dpl-chip-code">${dim.kode}</span> ${dim.singkat}
            </button>
        `;
    }).join('');

    const workspaceHTML = s.mode === 'siswa'
        ? buatWorkspaceModePerSiswa(daftarSiswa, dimensiAktifList)
        : buatWorkspaceModePerSubdimensi(daftarSiswa, dimensiAktifList);

    const content = `
        ${s.disalinDari ? `
            <div class="dpl-copy-banner">
                Menyalin dasar penilaian dari <strong>${formatTanggalIndo(s.disalinDari)}</strong> ke tanggal <strong>${formatTanggalIndo(s.tanggal)}</strong>. Ubah siswa yang mengalami kenaikan capaian lalu klik <strong>Simpan Penilaian DPL</strong>.
            </div>
        ` : ''}

        <!-- PANEL 1: TANGGAL, KEGIATAN & FILTER DIMENSI FOKUS -->
        <section class="panel-card">
            <div class="presensi-toolbar">
                <div class="dpl-top-inputs">
                    <div class="presensi-date-picker">
                        <label for="dpl-tanggal-input">Tanggal Penilaian DPL</label>
                        <div class="date-input-row">
                            <input type="date" id="dpl-tanggal-input" class="form-control"
                                value="${s.tanggal}" onchange="gantiTanggalDpl(this.value)">
                            <span class="date-readable">${formatTanggalIndo(s.tanggal)}</span>
                        </div>
                    </div>

                    <div class="dpl-kegiatan-field">
                        <label for="dpl-kegiatan-input">Konteks Pembelajaran / Kegiatan (Opsional)</label>
                        <input type="text" id="dpl-kegiatan-input" class="form-control"
                            placeholder="Contoh: Diskusi Kelompok IPAS / Pembiasaan Pagi"
                            value="${escapeHtml(s.kegiatan)}"
                            oninput="ubahKegiatanDpl(this.value)">
                    </div>
                </div>

                <div class="presensi-toolbar-actions">
                    <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/rekap-dpl?tanggal=${s.tanggal}')">
                        Lihat 2.6 Rekap DPL →
                    </button>
                </div>
            </div>

            <!-- Filter Dimensi Fokus Hari Ini -->
            <div class="dpl-focus-section">
                <div class="dpl-focus-head">
                    <span><strong>Dimensi Fokus Hari Ini</strong> (${s.dimensiFokus.length}/8 Dimensi dipilih — klik untuk memilih fokus observasi):</span>
                    <div class="action-group">
                        <button type="button" class="btn-sm btn-soft-primary" onclick="pilihSemuaDimensiFokus(true)">Pilih Semua (8)</button>
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="pilihSemuaDimensiFokus(false)">Fokus 1 Dimensi</button>
                    </div>
                </div>
                <div class="dpl-focus-bar">
                    ${fokusChipsHTML}
                </div>
            </div>

            <!-- Legenda 3 Tahap SK BSKAP 058/H/KR/2025 -->
            <div class="legend-strip">
                <span class="legend-title">Tahap Perkembangan (SK BSKAP 058/H/KR/2025):</span>
                <span class="legend-item dpl-berkembang"><span class="dpl-dot"></span>Berkembang (Menuju Standar)</span>
                <span class="legend-item dpl-cakap"><span class="dpl-dot"></span>Cakap (Standar Kelulusan)</span>
                <span class="legend-item dpl-mahir"><span class="dpl-dot"></span>Mahir (Melampaui Standar)</span>
            </div>
        </section>

        <!-- SWITCHER 2 MODE KERJA + STATUS SIMPAN -->
        <div class="dpl-mode-bar">
            <div class="rekap-mode-tabs" style="margin-bottom: 0;">
                <button type="button" class="mode-tab-btn ${s.mode === 'siswa' ? 'active' : ''}" onclick="ubahModeKerjaDpl('siswa')">
                    👤 Mode Per Siswa (Split-View)
                </button>
                <button type="button" class="mode-tab-btn ${s.mode === 'subdimensi' ? 'active' : ''}" onclick="ubahModeKerjaDpl('subdimensi')">
                    📋 Mode Per Subdimensi (1 Kelas Sekaligus)
                </button>
            </div>

            <div id="dpl-saved-top">
                ${buatMarkupStatusSimpanDpl()}
            </div>
        </div>

        <!-- AREA KERJA UTAMA -->
        ${workspaceHTML}

        <!-- BAR SIMPAN BAWAH -->
        <section class="panel-card dpl-save-footer-card">
            <div class="presensi-save-bar" style="margin-top: 0; padding-top: 0; border-top: none;">
                <div id="dpl-saved-bottom">
                    ${buatMarkupStatusSimpanDpl()}
                </div>
                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/rekap-dpl?tanggal=${s.tanggal}')">
                        Buka Rekap Tanggal Ini
                    </button>
                    <button type="button" class="btn btn-primary btn-save-presensi" onclick="simpanPenilaianDpl()">
                        ✓ Simpan Penilaian DPL
                    </button>
                </div>
            </div>
        </section>
    `;

    renderGuruLayout({
        title: '2.5 Penilaian DPL (Jenjang SD)',
        subtitle: `Observasi 8 Dimensi Profil Lulusan — ${formatTanggalIndo(s.tanggal)}. Klik Berkembang, Cakap, atau Mahir untuk menampilkan deskripsi resminya.`,
        backUrl: '/guru/intrakurikuler',
        backLabel: 'Kembali ke Intrakurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
            { label: 'Penilaian DPL' }
        ],
        content
    });
}

// =========================================================
// MODE A: PENILAIAN PER SISWA (SPLIT-VIEW)
// =========================================================
function buatWorkspaceModePerSiswa(daftarSiswa, dimensiAktifList) {
    const s = dplState;
    const siswaAktif = daftarSiswa.find(sw => sw.id === s.activeSiswaId) || daftarSiswa[0];
    s.activeSiswaId = siswaAktif.id;
    const recAktif = s.records[siswaAktif.id] || { penilaian: {}, catatan: '' };

    const daftarSiswaHTML = daftarSiswa.map((sw, idx) => {
        const prog = hitungProgresSiswaDpl(sw.id);
        const isCurrent = sw.id === siswaAktif.id;
        return `
            <button type="button"
                id="dpl-stu-btn-${sw.id}"
                class="dpl-student-item ${isCurrent ? 'active' : ''}"
                onclick="pilihSiswaAktifDpl('${sw.id}')">
                <div class="dpl-stu-left">
                    <span class="dpl-stu-num">${idx + 1}</span>
                    <div>
                        <div class="dpl-stu-name">${escapeHtml(sw.nama)}</div>
                        <div class="dpl-stu-nisn">${escapeHtml(sw.nisn || '-')}</div>
                    </div>
                </div>
                <span id="dpl-stu-prog-${sw.id}" class="dpl-prog-pill ${prog.terisi === prog.total && prog.total > 0 ? 'prog-done' : ''}">
                    ${prog.terisi}/${prog.total}
                </span>
            </button>
        `;
    }).join('');

    const dimensiCardsHTML = dimensiAktifList.map(dim => `
        <div class="dpl-dim-group">
            <div class="dpl-dim-group-head">
                <span class="menu-number">${dim.kode}</span>
                <h3>${escapeHtml(dim.nama)}</h3>
            </div>

            <div class="dpl-sub-stack">
                ${dim.subdimensi.map((sub, subIdx) => {
                    const levelTerpilih = recAktif.penilaian[sub.id] || '';
                    const deskripsiHTML = buatKotakDeskripsiResmiHTML(sub.id, levelTerpilih);

                    return `
                        <div class="dpl-sub-card" id="dpl-subcard-${sub.id}">
                            <div class="dpl-sub-top">
                                <div class="dpl-sub-title">
                                    <span class="dpl-sub-index">${dim.kode.replace('D', '')}.${subIdx + 1}</span>
                                    <strong>${escapeHtml(sub.nama)}</strong>
                                </div>
                                <div class="dpl-btn-group">
                                    ${DPL_LEVEL_LIST.map(lvl => `
                                        <button type="button"
                                            class="dpl-lvl-btn ${getDplLevelClass(lvl)} ${levelTerpilih === lvl ? 'active' : ''}"
                                            data-sub="${sub.id}"
                                            data-lvl="${lvl}"
                                            onclick="pilihLevelDpl('${siswaAktif.id}', '${sub.id}', '${lvl}', 'siswa')">
                                            <span class="dpl-dot"></span>${lvl}
                                        </button>
                                    `).join('')}
                                </div>
                            </div>
                            <div id="dpl-desc-siswa-${sub.id}">
                                ${deskripsiHTML}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `).join('');

    return `
        <section class="dpl-split-layout">
            <!-- Panel Kiri: Daftar Siswa -->
            <aside class="panel-card dpl-sidebar-card">
                <div class="dpl-sidebar-head">
                    <h3>Daftar Siswa (${daftarSiswa.length})</h3>
                    <p>Klik nama siswa untuk menilai.</p>
                </div>
                <div class="dpl-student-list">
                    ${daftarSiswaHTML}
                </div>
            </aside>

            <!-- Panel Kanan: Lembar DPL Siswa Terpilih -->
            <div class="panel-card dpl-editor-card">
                <div class="dpl-active-student-head">
                    <div>
                        <span class="shortcut-tag">LEMBAR PENILAIAN DPL SISWA</span>
                        <h2>${escapeHtml(siswaAktif.nama)}</h2>
                        <p>NISN: ${escapeHtml(siswaAktif.nisn || '-')} • Klik capaian pada tiap subdimensi untuk melihat deskripsi resmi SD.</p>
                    </div>
                    <div class="action-group">
                        <button type="button" class="btn-sm btn-soft-primary" onclick="setelSemuaFokusSiswaCakap('${siswaAktif.id}')">
                            Setel Fokus: Semua Cakap
                        </button>
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="pindahSiswaBerikutnyaDpl()">
                            Siswa Berikutnya →
                        </button>
                    </div>
                </div>

                <!-- Catatan Perilaku Nyata (Anekdot Opsional) -->
                <div class="dpl-anecdote-box">
                    <label for="dpl-catatan-siswa">Catatan Perilaku Nyata / Anekdot Siswa pada Tanggal Ini (Opsional)</label>
                    <input type="text" id="dpl-catatan-siswa" class="form-control"
                        placeholder="Contoh: Menunjukkan inisiatif membantu teman kelompok saat praktik."
                        value="${escapeHtml(recAktif.catatan || '')}"
                        oninput="ubahCatatanSiswaDpl('${siswaAktif.id}', this.value)">
                </div>

                <div class="dpl-dim-list">
                    ${dimensiCardsHTML}
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// MODE B: PENILAIAN PER SUBDIMENSI (OBSERVASI 1 KELAS)
// =========================================================
function buatWorkspaceModePerSubdimensi(daftarSiswa, dimensiAktifList) {
    const s = dplState;
    const dimAktif = dimensiAktifList.find(d => d.id === s.activeDimensiId) || dimensiAktifList[0];
    s.activeDimensiId = dimAktif.id;

    const subAktif = dimAktif.subdimensi.find(sb => sb.id === s.activeSubdimensiId) || dimAktif.subdimensi[0];
    s.activeSubdimensiId = subAktif.id;

    const rowsHTML = daftarSiswa.map((sw, idx) => {
        const rec = s.records[sw.id] || { penilaian: {} };
        const lvlAktif = rec.penilaian[subAktif.id] || '';

        return `
            <tr id="dpl-row-${sw.id}">
                <td class="col-center">${idx + 1}</td>
                <td>
                    <div class="siswa-cell-name">${escapeHtml(sw.nama)}</div>
                    <div class="siswa-cell-sub">NISN: ${escapeHtml(sw.nisn || '-')}</div>
                </td>
                <td>
                    <div class="dpl-btn-group">
                        ${DPL_LEVEL_LIST.map(lvl => `
                            <button type="button"
                                class="dpl-lvl-btn ${getDplLevelClass(lvl)} ${lvlAktif === lvl ? 'active' : ''}"
                                data-lvl="${lvl}"
                                onclick="pilihLevelDpl('${sw.id}', '${subAktif.id}', '${lvl}', 'subdimensi')">
                                <span class="dpl-dot"></span>${lvl}
                            </button>
                        `).join('')}
                    </div>
                </td>
                <td id="dpl-desc-row-${sw.id}">
                    ${buatKotakDeskripsiResmiHTML(subAktif.id, lvlAktif, true)}
                </td>
            </tr>
        `;
    }).join('');

    return `
        <section class="panel-card">
            <div class="dpl-submode-selector">
                <div class="form-group" style="margin-bottom: 0; flex: 1; min-width: 220px;">
                    <label for="dpl-select-dimensi">Pilih Dimensi Fokus</label>
                    <select id="dpl-select-dimensi" class="form-control" onchange="gantiDimensiSubmode(this.value)">
                        ${dimensiAktifList.map(d => `
                            <option value="${d.id}" ${d.id === dimAktif.id ? 'selected' : ''}>${d.kode} — ${escapeHtml(d.nama)}</option>
                        `).join('')}
                    </select>
                </div>

                <div class="form-group" style="margin-bottom: 0; flex: 1; min-width: 220px;">
                    <label for="dpl-select-subdimensi">Pilih Subdimensi</label>
                    <select id="dpl-select-subdimensi" class="form-control" onchange="gantiSubdimensiSubmode(this.value)">
                        ${dimAktif.subdimensi.map((sb, i) => `
                            <option value="${sb.id}" ${sb.id === subAktif.id ? 'selected' : ''}>${i + 1}. ${escapeHtml(sb.nama)}</option>
                        `).join('')}
                    </select>
                </div>

                <div class="dpl-submode-actions">
                    <button type="button" class="btn btn-secondary" onclick="setelSemuaSiswaCakapSubdimensi('${subAktif.id}')">
                        Setel Semua Cakap
                    </button>
                    <button type="button" class="btn-sm btn-soft-danger" onclick="kosongkanSubdimensiKelas('${subAktif.id}')">
                        Kosongkan
                    </button>
                </div>
            </div>

            <!-- Panduan Ringkas 3 Deskripsi Resmi Subdimensi Aktif -->
            <div class="dpl-ref-grid">
                ${DPL_LEVEL_LIST.map(lvl => `
                    <div class="dpl-ref-card ${getDplLevelClass(lvl)}">
                        <strong>${lvl}</strong>
                        <p>${escapeHtml(subAktif.deskripsi[lvl])}</p>
                    </div>
                `).join('')}
            </div>

            <!-- Tabel Observasi 1 Kelas -->
            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 48px;" class="col-center">No</th>
                            <th style="min-width: 175px;">Nama Siswa</th>
                            <th style="min-width: 280px;">Pilih Capaian</th>
                            <th style="min-width: 300px;">Deskripsi Resmi Otomatis (SK BSKAP SD)</th>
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

// Kotak Deskripsi Resmi Otomatis saat Berkembang / Cakap / Mahir diklik
function buatKotakDeskripsiResmiHTML(subId, level, compact = false) {
    if (!level) {
        return `<div class="dpl-desc-empty ${compact ? 'compact' : ''}">Belum dipilih — klik <strong>Berkembang</strong>, <strong>Cakap</strong>, atau <strong>Mahir</strong> untuk menampilkan deskripsi resmi.</div>`;
    }
    const teks = getDplDeskripsiResmi(subId, level);
    return `
        <div class="dpl-desc-box ${getDplLevelClass(level)} ${compact ? 'compact' : ''}">
            <span class="dpl-desc-label">${level}:</span>
            <span>${escapeHtml(teks)}</span>
        </div>
    `;
}

// =========================================================
// AKSI INTERAKTIF PENILAIAN DPL (TANPA LOMPAT SCROLL)
// =========================================================
function pilihLevelDpl(siswaId, subId, levelKlik, modeAsal) {
    const rec = dplState.records[siswaId];
    if (!rec) return;

    // Jika mengklik tombol yang sudah aktif → batalkan pilihan (toggle off)
    const levelBaru = rec.penilaian[subId] === levelKlik ? '' : levelKlik;
    if (levelBaru) {
        rec.penilaian[subId] = levelBaru;
    } else {
        delete rec.penilaian[subId];
    }

    dplState.isSaved = false;
    perbaruiIndikatorSimpanDpl();

    if (modeAsal === 'siswa') {
        const card = document.getElementById(`dpl-subcard-${subId}`);
        if (card) {
            card.querySelectorAll('.dpl-lvl-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.lvl === levelBaru);
            });
        }
        const descEl = document.getElementById(`dpl-desc-siswa-${subId}`);
        if (descEl) descEl.innerHTML = buatKotakDeskripsiResmiHTML(subId, levelBaru, false);

        // Perbarui badge progres siswa di sidebar kiri
        const prog = hitungProgresSiswaDpl(siswaId);
        const progEl = document.getElementById(`dpl-stu-prog-${siswaId}`);
        if (progEl) {
            progEl.textContent = `${prog.terisi}/${prog.total}`;
            progEl.classList.toggle('prog-done', prog.terisi === prog.total && prog.total > 0);
        }
    } else {
        const row = document.getElementById(`dpl-row-${siswaId}`);
        if (row) {
            row.querySelectorAll('.dpl-lvl-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.lvl === levelBaru);
            });
        }
        const descEl = document.getElementById(`dpl-desc-row-${siswaId}`);
        if (descEl) descEl.innerHTML = buatKotakDeskripsiResmiHTML(subId, levelBaru, true);
    }
}

function toggleDimensiFokusDpl(dimId) {
    const idx = dplState.dimensiFokus.indexOf(dimId);
    if (idx !== -1) {
        if (dplState.dimensiFokus.length === 1) {
            showToast('Minimal 1 dimensi harus dipilih sebagai fokus.', 'warning');
            return;
        }
        dplState.dimensiFokus.splice(idx, 1);
    } else {
        dplState.dimensiFokus.push(dimId);
        dplState.dimensiFokus.sort((a, b) => a.localeCompare(b));
    }
    dplState.isSaved = false;
    renderPenilaianDplUI();
}

function pilihSemuaDimensiFokus(semua) {
    dplState.dimensiFokus = semua ? DPL_SD_DATA.map(d => d.id) : [dplState.dimensiFokus[0] || 'd1'];
    dplState.isSaved = false;
    renderPenilaianDplUI();
}

function ubahModeKerjaDpl(modeBaru) {
    dplState.mode = modeBaru;
    renderPenilaianDplUI();
}

function pilihSiswaAktifDpl(siswaId) {
    dplState.activeSiswaId = siswaId;
    renderPenilaianDplUI();
}

function pindahSiswaBerikutnyaDpl() {
    const daftarSiswa = EduDB.get('siswa', []);
    const idx = daftarSiswa.findIndex(sw => sw.id === dplState.activeSiswaId);
    const nextIdx = (idx + 1) % daftarSiswa.length;
    dplState.activeSiswaId = daftarSiswa[nextIdx].id;
    renderPenilaianDplUI();
}

function gantiDimensiSubmode(dimId) {
    const dim = DPL_SD_DATA.find(d => d.id === dimId);
    if (!dim) return;
    dplState.activeDimensiId = dim.id;
    dplState.activeSubdimensiId = dim.subdimensi[0].id;
    renderPenilaianDplUI();
}

function gantiSubdimensiSubmode(subId) {
    dplState.activeSubdimensiId = subId;
    renderPenilaianDplUI();
}

function setelSemuaFokusSiswaCakap(siswaId) {
    const rec = dplState.records[siswaId];
    if (!rec) return;

    DPL_SD_DATA
        .filter(d => dplState.dimensiFokus.includes(d.id))
        .forEach(d => {
            d.subdimensi.forEach(sub => {
                rec.penilaian[sub.id] = 'Cakap';
            });
        });

    dplState.isSaved = false;
    showToast('Seluruh subdimensi fokus siswa ini disetel ke Cakap.', 'info');
    renderPenilaianDplUI();
}

function setelSemuaSiswaCakapSubdimensi(subId) {
    const daftarSiswa = EduDB.get('siswa', []);
    daftarSiswa.forEach(sw => {
        if (!dplState.records[sw.id]) dplState.records[sw.id] = { penilaian: {}, catatan: '' };
        dplState.records[sw.id].penilaian[subId] = 'Cakap';
    });
    dplState.isSaved = false;
    showToast('Seluruh siswa pada subdimensi ini disetel ke Cakap.', 'info');
    renderPenilaianDplUI();
}

function kosongkanSubdimensiKelas(subId) {
    if (!confirm('Kosongkan seluruh pilihan capaian siswa pada subdimensi ini?')) return;
    Object.values(dplState.records).forEach(rec => {
        delete rec.penilaian[subId];
    });
    dplState.isSaved = false;
    renderPenilaianDplUI();
}

function ubahKegiatanDpl(val) {
    dplState.kegiatan = val;
    if (dplState.isSaved) {
        dplState.isSaved = false;
        perbaruiIndikatorSimpanDpl();
    }
}

function ubahCatatanSiswaDpl(siswaId, val) {
    if (!dplState.records[siswaId]) return;
    dplState.records[siswaId].catatan = val;
    if (dplState.isSaved) {
        dplState.isSaved = false;
        perbaruiIndikatorSimpanDpl();
    }
}

function gantiTanggalDpl(tanggalBaru) {
    if (!tanggalBaru) return;
    navigateTo(`/guru/intrakurikuler/penilaian-dpl?tanggal=${tanggalBaru}`);
}

// Simpan Penilaian DPL ke Penyimpanan (Langsung Sinkron dengan 2.6 Rekap DPL)
function simpanPenilaianDpl() {
    const daftarSiswa = EduDB.get('siswa', []);
    let totalTerisi = 0;

    const recordsToSave = {};
    daftarSiswa.forEach(sw => {
        const rec = dplState.records[sw.id] || { penilaian: {}, catatan: '' };
        const jumlahSub = Object.keys(rec.penilaian).length;
        totalTerisi += jumlahSub;

        recordsToSave[sw.id] = {
            siswaId: sw.id,
            nisn: sw.nisn || '-',
            nama: sw.nama,
            jk: sw.jk,
            penilaian: { ...rec.penilaian },
            catatan: (rec.catatan || '').trim()
        };
    });

    if (totalTerisi === 0) {
        showToast('Pilih minimal satu capaian DPL siswa sebelum menyimpan.', 'warning');
        return;
    }

    const semuaDpl = EduDB.get('dpl_penilaian', {});
    const savedAt = new Date().toISOString();

    semuaDpl[dplState.tanggal] = {
        tanggal: dplState.tanggal,
        kegiatan: (dplState.kegiatan || '').trim(),
        dimensiFokus: [...dplState.dimensiFokus],
        savedAt,
        records: recordsToSave
    };

    EduDB.set('dpl_penilaian', semuaDpl);

    dplState.isSaved = true;
    dplState.savedAt = savedAt;
    dplState.disalinDari = null;
    perbaruiIndikatorSimpanDpl();

    showToast(`✓ Penilaian DPL tersimpan (${formatTanggalIndo(dplState.tanggal)})`, 'success');
}