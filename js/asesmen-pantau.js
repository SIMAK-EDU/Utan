/* =========================================================
   TAHAP 21: PEMANTAUAN GURU REAL-TIME, KOREKSI URAIAN MANUAL
   + PENYOROT KATA KUNCI & ANALISIS BUTIR SOAL (100% MANUAL)
   ========================================================= */

let pantauState = {
    paketId: null,
    tab: 'peserta', // 'peserta' | 'analisis'
    filterStatus: 'semua', // 'semua' | 'selesai' | 'uraian' | 'mengerjakan' | 'belum'
    autoRefresh: true
};

let pantauTimerId = null;
let pantauStorageHandler = null;
let pantauHashGuardInstalled = false;

// Hentikan pemantauan otomatis ketika guru meninggalkan halaman pantau
function hentikanPollingPantau() {
    if (pantauTimerId) {
        clearInterval(pantauTimerId);
        pantauTimerId = null;
    }
    if (pantauStorageHandler) {
        window.removeEventListener('storage', pantauStorageHandler);
        pantauStorageHandler = null;
    }
}

function pasangPenjagaNavigasiPantau() {
    if (pantauHashGuardInstalled) return;
    pantauHashGuardInstalled = true;
    window.addEventListener('hashchange', () => {
        if (!window.location.hash.startsWith('#/guru/asesmen/pantau')) {
            hentikanPollingPantau();
        }
    });
}

// =========================================================
// HELPER DETEKSI DRAF LIVE & PENYOROT KATA KUNCI URAIAN
// =========================================================
function bacaDraftSiswaAktif(paket, siswaId) {
    try {
        const raw = localStorage.getItem(`edusmart_exam_draft_${paket.id}_${siswaId}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (!parsed || typeof parsed !== 'object') return null;

        const jwbMap = parsed.jawaban || {};
        let terjawab = 0;
        (paket.soal || []).forEach(q => {
            const jwb = jwbMap[q.id];
            if (jwb === undefined || jwb === null) return;
            if (q.tipe === 'pg' && Boolean(jwb)) terjawab++;
            else if (q.tipe === 'uraian' && String(jwb).trim().length > 0) terjawab++;
            else if ((q.tipe === 'matching' || q.tipe === 'dragdrop') && typeof jwb === 'object' && Object.keys(jwb).length > 0) terjawab++;
            else if (q.tipe === 'fillblank' && Array.isArray(jwb) && jwb.some(v => String(v || '').trim().length > 0)) terjawab++;
        });

        return {
            terjawab,
            totalSoal: (paket.soal || []).length,
            startedAtMs: parsed.startedAtMs || null
        };
    } catch (e) {
        return null;
    }
}

function escapeRegExpStr(str) {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Memberi stabilo hijau otomatis pada kata kunci guru di dalam jawaban uraian siswa
function sorotKataKunciUraian(teksJawaban, kataKunciList = []) {
    const teksAsli = String(teksJawaban || '').trim();
    if (!teksAsli) {
        return { html: '<em style="color:#94a3b8;">(Siswa tidak mengisi jawaban uraian ini)</em>', cocokList: [] };
    }

    const keywordsBersih = [...new Set((kataKunciList || []).map(k => String(k || '').trim()).filter(Boolean))];
    if (keywordsBersih.length === 0) {
        return { html: escapeHtml(teksAsli).replace(/\n/g, '<br>'), cocokList: [] };
    }

    const cocokList = keywordsBersih.filter(kw =>
        new RegExp(escapeRegExpStr(kw), 'i').test(teksAsli)
    );

    // Urutkan kata kunci terpanjang dulu agar tidak saling memotong saat diganti
    const urutPanjang = [...keywordsBersih].sort((a, b) => b.length - a.length);
    const pola = new RegExp(`(${urutPanjang.map(escapeRegExpStr).join('|')})`, 'gi');

    const html = escapeHtml(teksAsli)
        .replace(pola, '<mark class="kw-hit">$1</mark>')
        .replace(/\n/g, '<br>');

    return { html, cocokList };
}

function formatDurasiSingkat(detik) {
    const d = Math.max(0, Number(detik) || 0);
    const m = Math.floor(d / 60);
    const s = d % 60;
    if (m === 0) return `${s} dtk`;
    return `${m} mnt ${s} dtk`;
}

// =========================================================
// HALAMAN UTAMA PEMANTAUAN GURU (#/guru/asesmen/pantau?id=...)
// =========================================================
function renderPantauAsesmenPage(params = {}) {
    pasangPenjagaNavigasiPantau();
    hentikanPollingPantau();

    const semuaPaket = EduDB.get('asesmen_paket', []);
    const paket = semuaPaket.find(p => p.id === params.id);

    if (!paket) {
        showToast('Paket asesmen tidak ditemukan.', 'error');
        navigateTo('/guru/asesmen/rekap');
        return;
    }

    if (pantauState.paketId !== paket.id) {
        pantauState.paketId = paket.id;
        pantauState.tab = params.tab === 'analisis' ? 'analisis' : 'peserta';
        pantauState.filterStatus = 'semua';
    } else if (params.tab) {
        pantauState.tab = params.tab === 'analisis' ? 'analisis' : 'peserta';
    }

    renderPantauUI(paket);
    mulaiAutoRefreshPantau(paket.id);
}

function mulaiAutoRefreshPantau(paketId) {
    hentikanPollingPantau();

    const refreshJikaAman = () => {
        if (!window.location.hash.startsWith('#/guru/asesmen/pantau')) {
            hentikanPollingPantau();
            return;
        }
        // Jangan refresh jika guru sedang membuka modal koreksi agar input skor tidak terhapus
        const modalRoot = document.getElementById('pantau-modal-root');
        if (modalRoot && modalRoot.innerHTML.trim() !== '') return;

        const paketFresh = EduDB.get('asesmen_paket', []).find(p => p.id === paketId);
        if (paketFresh) renderPantauUI(paketFresh);
    };

    // Instan saat tab Portal Siswa menyimpan jawaban (event storage lintas tab)
    pantauStorageHandler = (e) => {
        if (!e.key || e.key.includes('asesmen') || e.key.includes('edusmart_exam_draft')) {
            refreshJikaAman();
        }
    };
    window.addEventListener('storage', pantauStorageHandler);

    // Polling ringan tiap 5 detik jika mode Auto-Refresh aktif dan sesi sedang berlangsung
    if (pantauState.autoRefresh) {
        pantauTimerId = setInterval(refreshJikaAman, 5000);
    }
}

function renderPantauUI(paket) {
    const daftarSiswa = EduDB.get('siswa', []);
    const semuaJawaban = EduDB.get('asesmen_jawaban', {});
    const jawabanPaket = semuaJawaban[paket.id] || {};
    const totalBobot = hitungTotalBobotPaket(paket.soal || []);
    const jumlahUraianPaket = (paket.soal || []).filter(q => q.tipe === 'uraian').length;

    // Petakan status setiap siswa di kelas
    const barisSiswa = daftarSiswa.map(sw => {
        const sub = jawabanPaket[sw.id] || null;
        if (sub && sub.submitted) {
            const statusKode = sub.perluKoreksiUraian ? 'uraian' : 'selesai';
            return { siswa: sw, sub, draft: null, statusKode };
        }
        const draft = bacaDraftSiswaAktif(paket, sw.id);
        if (draft) {
            return { siswa: sw, sub: null, draft, statusKode: 'mengerjakan' };
        }
        return { siswa: sw, sub: null, draft: null, statusKode: 'belum' };
    });

    // Statistik kelas
    const cntSelesai = barisSiswa.filter(b => b.statusKode === 'selesai').length;
    const cntUraian = barisSiswa.filter(b => b.statusKode === 'uraian').length;
    const cntMengerjakan = barisSiswa.filter(b => b.statusKode === 'mengerjakan').length;
    const cntBelum = barisSiswa.filter(b => b.statusKode === 'belum').length;
    const totalSudahKumpul = cntSelesai + cntUraian;

    const skorList = barisSiswa
        .filter(b => b.sub && typeof b.sub.nilaiAkhir === 'number')
        .map(b => Math.round(b.sub.nilaiAkhir));
    const rataKelas = skorList.length > 0
        ? (skorList.reduce((a, b) => a + b, 0) / skorList.length).toFixed(1)
        : '—';

    const isAktif = paket.status === 'aktif';
    const labelJenis = paket.jenis === 'formatif'
        ? 'Formatif'
        : (paket.subJenis === 'SAS' ? 'Sumatif Akhir Semester (SAS)' : 'Sumatif Lingkup Materi');

    const bodyTabHTML = pantauState.tab === 'analisis'
        ? buatTabAnalisisButirSoal(paket, barisSiswa)
        : buatTabDaftarPesertaPantau(paket, barisSiswa, jumlahUraianPaket);

    const content = `
        <!-- BANNER STATUS SESI & KONTROL UTAMA -->
        <section class="panel-card pantau-banner ${isAktif ? 'banner-live' : 'banner-closed'}">
            <div class="pantau-banner-top">
                <div>
                    <div class="sesi-badges-row" style="margin-bottom: 8px;">
                        ${isAktif
                            ? `<span class="pantau-live-pill"><span class="sp-pulse-dot"></span> SESI SEDANG BERLANGSUNG</span>`
                            : `<span class="rekap-status status-done">✓ SESI SELESAI / DITUTUP</span>`}
                        <span class="day-badge">${escapeHtml(paket.mapel)}</span>
                        <span class="jenis-pill ${paket.jenis === 'formatif' ? 'jenis-formatif' : 'jenis-sumatif'}" style="margin-bottom:0;">
                            ${labelJenis}
                        </span>
                        <span class="bobot-pill">${(paket.soal || []).length} Soal • ${totalBobot} Poin • ${paket.durasiMenit || 30} Menit</span>
                    </div>
                    <h2>${escapeHtml(paket.judulMateri)}</h2>
                    <p><strong>Tujuan Pembelajaran:</strong> ${escapeHtml(paket.tujuanPembelajaran || '-')}</p>
                </div>

                <div class="action-group">
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="segarkanPantauManual('${paket.id}')">
                        🔄 Segarkan
                    </button>
                    <button type="button" class="btn-sm btn-soft-primary" onclick="sinkronManualKeRekap24('${paket.id}')">
                        📤 Sinkron ke 2.4 Rekap
                    </button>
                    ${isAktif ? `
                        <button type="button" class="btn btn-danger-solid" onclick="akhiriSesiAsesmen('${paket.id}')">
                            ⏹ Akhiri Sesi Asesmen
                        </button>
                    ` : `
                        <button type="button" class="btn btn-primary" onclick="bukaKembaliSesiAsesmen('${paket.id}')">
                            ▶ Buka Kembali Sesi
                        </button>
                    `}
                </div>
            </div>

            <div class="pantau-banner-meta">
                <span>
                    ${paket.startedAt ? `Dimulai: <strong>${formatTanggalIndo(paket.startedAt.slice(0, 10))} (${formatJamSimpan(paket.startedAt)})</strong>` : 'Belum dimulai'}
                    ${paket.endedAt ? ` • Ditutup: <strong>${formatJamSimpan(paket.endedAt)}</strong>` : ''}
                </span>
                <label class="switch-toggle">
                    <input type="checkbox" ${pantauState.autoRefresh ? 'checked' : ''} onchange="toggleAutoRefreshPantau(this.checked, '${paket.id}')">
                    <span class="switch-slider"></span>
                    <span class="switch-text" style="min-width:auto;">Auto-Refresh Real-Time (5 dtk)</span>
                </label>
            </div>
        </section>

        <!-- 4 KARTU STATISTIK LIVE -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Sudah Mengumpulkan</span>
                <strong class="stat-value" style="color:#15803d;">${totalSudahKumpul} / ${daftarSiswa.length}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Sedang Mengerjakan</span>
                <strong class="stat-value" style="color:#1d4ed8;">${cntMengerjakan} Siswa</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Perlu Koreksi Uraian</span>
                <strong class="stat-value" style="color:${cntUraian > 0 ? '#b45309' : '#64748b'};">${cntUraian} Siswa</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Rata-rata Nilai Kelas</span>
                <strong class="stat-value">${rataKelas}</strong>
            </div>
        </section>

        <!-- NAVIGASI TAB: DAFTAR PESERTA vs ANALISIS BUTIR SOAL -->
        <div class="dpl-mode-bar">
            <div class="rekap-mode-tabs" style="margin-bottom:0;">
                <button type="button" class="mode-tab-btn ${pantauState.tab === 'peserta' ? 'active' : ''}"
                    onclick="gantiTabPantau('peserta', '${paket.id}')">
                    👥 Pemantauan & Koreksi Siswa (${totalSudahKumpul}/${daftarSiswa.length})
                </button>
                <button type="button" class="mode-tab-btn ${pantauState.tab === 'analisis' ? 'active' : ''}"
                    onclick="gantiTabPantau('analisis', '${paket.id}')">
                    📈 Analisis Butir Soal (${(paket.soal || []).length} Butir)
                </button>
            </div>

            <div class="action-group">
                <button type="button" class="btn btn-secondary" onclick="unduhHasilAsesmenCSV('${paket.id}')">
                    📥 Unduh Nilai (.csv)
                </button>
                <button type="button" class="btn btn-secondary"
                    onclick="navigateTo('/guru/intrakurikuler/rekap-penilaian?tanggal=${(paket.startedAt ? paket.startedAt.slice(0, 10) : getTodayDateString())}')">
                    Buka 2.4 Rekap Penilaian →
                </button>
            </div>
        </div>

        ${cntUraian > 0 && pantauState.tab === 'peserta' ? `
            <div class="pantau-uraian-alert">
                <span>✍️ Ada <strong>${cntUraian} siswa</strong> yang memiliki soal <strong>Uraian</strong> menunggu koreksi manual Anda. Klik tombol <strong>Koreksi Uraian</strong> pada baris siswa untuk memberi skor.</span>
            </div>
        ` : ''}

        <!-- KONTEN TAB AKTIF -->
        ${bodyTabHTML}

        <!-- WADAH MODAL KOREKSI MANUAL & DETAIL JAWABAN -->
        <div id="pantau-modal-root"></div>
    `;

    renderGuruLayout({
        title: 'Pemantauan Asesmen Real-Time',
        subtitle: `${paket.mapel} — ${paket.judulMateri}. Memantau progres siswa dan koreksi uraian manual.`,
        backUrl: '/guru/asesmen/rekap',
        backLabel: 'Kembali ke Rekap Soal Asesmen',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Asesmen', url: '/guru/asesmen' },
            { label: 'Rekap Soal', url: '/guru/asesmen/rekap' },
            { label: 'Pemantauan Real-Time' }
        ],
        content
    });
}

// =========================================================
// TAB 1: TABEL PEMANTAUAN PESERTA & TOMBOL KOREKSI URAIAN
// =========================================================
function buatTabDaftarPesertaPantau(paket, barisSiswa, jumlahUraianPaket) {
    const f = pantauState.filterStatus;
    const tersaring = barisSiswa.filter(b => f === 'semua' || b.statusKode === f);

    const rowsHTML = tersaring.length === 0
        ? `<tr><td colspan="6" class="table-empty">Tidak ada siswa pada filter status ini.</td></tr>`
        : tersaring.map((row, idx) => {
            const { siswa, sub, draft, statusKode } = row;

            let badgeStatus = '';
            if (statusKode === 'selesai') {
                badgeStatus = `<span class="rekap-status status-done">✓ Nilai Final</span>`;
            } else if (statusKode === 'uraian') {
                badgeStatus = `<span class="rekap-status pantau-st-uraian">✍️ Perlu Koreksi Uraian</span>`;
            } else if (statusKode === 'mengerjakan') {
                badgeStatus = `<span class="rekap-status status-live">● Mengerjakan (${draft.terjawab}/${draft.totalSoal})</span>`;
            } else {
                badgeStatus = `<span class="rekap-status status-draft">Belum Mulai</span>`;
            }

            const waktuInfo = sub
                ? `<div><strong>${formatJamSimpan(sub.submittedAt) || '-'}</strong></div><div class="siswa-cell-sub">Durasi: ${formatDurasiSingkat(sub.durasiDetik)}</div>`
                : (draft ? `<span class="siswa-cell-sub">Sedang aktif...</span>` : `<span class="dash-muted">—</span>`);

            const nilaiHTML = sub
                ? `
                    <div class="final-score-pill ${Math.round(sub.nilaiAkhir) >= 75 ? 'score-tuntas' : 'score-belum'}">
                        <strong>${Math.round(sub.nilaiAkhir)}</strong>
                        <span>${sub.totalPoinDiperoleh}/${sub.totalBobot} pt</span>
                    </div>
                `
                : `<span class="dash-muted">—</span>`;

            const aksiHTML = sub
                ? `
                    <div class="action-group">
                        <button type="button"
                            class="btn-sm ${statusKode === 'uraian' ? 'btn-live-monitor' : 'btn-soft-primary'}"
                            onclick="bukaModalKoreksiSiswa('${paket.id}', '${siswa.id}')">
                            ${statusKode === 'uraian' ? '✍️ Koreksi Uraian' : (jumlahUraianPaket > 0 ? 'Lihat / Edit Skor' : 'Lihat Jawaban')}
                        </button>
                        <button type="button" class="btn-sm btn-soft-danger" title="Hapus jawaban agar siswa bisa mengerjakan ulang"
                            onclick="resetJawabanSiswaAsesmen('${paket.id}', '${siswa.id}', '${encParam(siswa.nama)}')">
                            Reset
                        </button>
                    </div>
                `
                : `<span class="siswa-cell-sub">Menunggu siswa</span>`;

            return `
                <tr>
                    <td class="col-center">${idx + 1}</td>
                    <td>
                        <div class="siswa-cell-name">${escapeHtml(siswa.nama)}</div>
                        <div class="siswa-cell-sub">NISN: ${escapeHtml(siswa.nisn || '-')}</div>
                    </td>
                    <td class="col-center">${badgeStatus}</td>
                    <td class="col-center">${waktuInfo}</td>
                    <td class="col-center">${nilaiHTML}</td>
                    <td>${aksiHTML}</td>
                </tr>
            `;
        }).join('');

    return `
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Status Pengerjaan & Nilai Siswa</h2>
                    <p>Nilai yang masuk dan hasil koreksi uraian langsung terhubung ke <strong>2.4 Rekap Penilaian Akademik</strong>.</p>
                </div>

                <div class="filter-bar" style="margin-bottom:0;">
                    <button type="button" class="filter-chip ${f === 'semua' ? 'active' : ''}" onclick="ubahFilterPantau('semua', '${paket.id}')">Semua (${barisSiswa.length})</button>
                    <button type="button" class="filter-chip ${f === 'uraian' ? 'active' : ''}" onclick="ubahFilterPantau('uraian', '${paket.id}')">Perlu Koreksi</button>
                    <button type="button" class="filter-chip ${f === 'selesai' ? 'active' : ''}" onclick="ubahFilterPantau('selesai', '${paket.id}')">Selesai</button>
                    <button type="button" class="filter-chip ${f === 'mengerjakan' ? 'active' : ''}" onclick="ubahFilterPantau('mengerjakan', '${paket.id}')">Mengerjakan</button>
                    <button type="button" class="filter-chip ${f === 'belum' ? 'active' : ''}" onclick="ubahFilterPantau('belum', '${paket.id}')">Belum Mulai</button>
                </div>
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:48px;" class="col-center">No</th>
                            <th style="min-width:180px;">Nama Siswa</th>
                            <th style="width:185px;" class="col-center">Status</th>
                            <th style="width:130px;" class="col-center">Waktu Kumpul</th>
                            <th style="width:135px;" class="col-center">Nilai Akhir</th>
                            <th style="width:215px;">Aksi</th>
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

// =========================================================
// TAB 2: ANALISIS BUTIR SOAL (TINGKAT PENGUASAAN KELAS)
// =========================================================
function buatTabAnalisisButirSoal(paket, barisSiswa) {
    const subs = barisSiswa.filter(b => b.sub && b.sub.submitted).map(b => b.sub);

    if (subs.length === 0) {
        return `
            <section class="panel-card">
                <div class="table-empty-box">
                    Analisis butir soal akan otomatis tampil setelah minimal 1 siswa mengumpulkan jawaban.
                </div>
            </section>
        `;
    }

    const rowsHTML = (paket.soal || []).map((q, idx) => {
        const bobot = Number(q.bobot) || 10;
        const tipeLbl = (typeof LABEL_BENTUK_SOAL !== 'undefined' && LABEL_BENTUK_SOAL[q.tipe]) || q.tipe;

        const poinList = subs
            .map(s => s.detailSkor?.[q.id])
            .filter(d => d && (q.tipe !== 'uraian' || d.dikoreksi))
            .map(d => Number(d.poin) || 0);

        const rataPoin = poinList.length > 0
            ? (poinList.reduce((a, b) => a + b, 0) / poinList.length)
            : null;
        const persenKuasai = rataPoin !== null && bobot > 0 ? Math.round((rataPoin / bobot) * 100) : null;
        const sempurnaCount = poinList.filter(p => p >= bobot).length;

        let kategoriBadge = `<span class="status-pill status-neutral">Belum Dikoreksi</span>`;
        if (persenKuasai !== null) {
            if (persenKuasai >= 75) kategoriBadge = `<span class="mini-pill st-hadir">Mudah / Dikuasai (${persenKuasai}%)</span>`;
            else if (persenKuasai >= 50) kategoriBadge = `<span class="mini-pill st-izin">Sedang (${persenKuasai}%)</span>`;
            else kategoriBadge = `<span class="mini-pill st-alpa">Sulit / Perlu Penguatan (${persenKuasai}%)</span>`;
        }

        const cuplikan = q.pertanyaan.replace(/\[\[[^\]]+\]\]/g, '_____');

        return `
            <tr>
                <td class="col-center"><strong>${idx + 1}</strong></td>
                <td>
                    <span class="bentuk-chip" style="margin-bottom:4px; display:inline-block;">${escapeHtml(tipeLbl)}</span>
                    <div class="rekap-materi-title" style="font-size:0.88rem;">${escapeHtml(cuplikan.slice(0, 120))}${cuplikan.length > 120 ? '…' : ''}</div>
                </td>
                <td class="col-center"><strong>${bobot}</strong></td>
                <td class="col-center">${rataPoin !== null ? `<strong>${rataPoin.toFixed(1)}</strong> / ${bobot}` : '—'}</td>
                <td class="col-center">${poinList.length > 0 ? `${sempurnaCount} / ${poinList.length}` : '—'}</td>
                <td class="col-center">${kategoriBadge}</td>
            </tr>
        `;
    }).join('');

    return `
        <section class="panel-card">
            <div class="panel-header">
                <h2>Analisis Butir Soal (${subs.length} Siswa Mengumpulkan)</h2>
                <p>Melihat tingkat ketercapaian rata-rata tiap nomor soal untuk memetakan materi yang perlu dibahas ulang di kelas.</p>
            </div>
            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:52px;" class="col-center">No</th>
                            <th>Bentuk & Cuplikan Pertanyaan</th>
                            <th style="width:85px;" class="col-center">Bobot</th>
                            <th style="width:120px;" class="col-center">Rata Poin</th>
                            <th style="width:115px;" class="col-center">Skor Penuh</th>
                            <th style="width:205px;" class="col-center">Tingkat Penguasaan</th>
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

// =========================================================
// MODAL KOREKSI URAIAN MANUAL + DETAIL JAWABAN SISWA
// =========================================================
function bukaModalKoreksiSiswa(paketId, siswaId) {
    const paket = EduDB.get('asesmen_paket', []).find(p => p.id === paketId);
    const semuaJawaban = EduDB.get('asesmen_jawaban', {});
    const sub = semuaJawaban[paketId]?.[siswaId];
    if (!paket || !sub) return;

    const soalList = paket.soal || [];
    const adaUraian = soalList.some(q => q.tipe === 'uraian');

    const kartuSoalHTML = soalList.map((q, idx) => {
        const bobot = Number(q.bobot) || 10;
        const det = sub.detailSkor?.[q.id] || { poin: 0, bobot };
        const jwb = sub.jawaban?.[q.id];
        const tipeLbl = (typeof LABEL_BENTUK_SOAL !== 'undefined' && LABEL_BENTUK_SOAL[q.tipe]) || q.tipe;

        // KARTU KHUSUS KOREKSI MANUAL URAIAN
        if (q.tipe === 'uraian') {
            const { html: teksTersorot, cocokList } = sorotKataKunciUraian(jwb, q.kataKunci || []);
            const totalKw = (q.kataKunci || []).length;
            const poinSaatIni = det.dikoreksi ? (Number(det.poin) || 0) : '';
            const persenPresets = [100, 75, 50, 25, 0];

            return `
                <div class="koreksi-uraian-card">
                    <div class="koreksi-card-head">
                        <div class="sesi-badges-row" style="margin-bottom:0;">
                            <span class="menu-number">Soal ${idx + 1}</span>
                            <span class="bentuk-chip">Uraian (Koreksi Manual)</span>
                            <span class="bobot-pill">Maks ${bobot} poin</span>
                            ${det.dikoreksi
                                ? `<span class="saved-mini-tag">✓ Sudah Dikoreksi (${det.poin}/${bobot})</span>`
                                : `<span class="ek-sifat-tag sifat-wajib">⏳ Belum Dinilai</span>`}
                        </div>
                    </div>

                    <div class="koreksi-q-text">${escapeHtml(q.pertanyaan)}</div>

                    <!-- Jawaban Siswa dengan Stabilo Kata Kunci Otomatis -->
                    <div class="koreksi-ans-box">
                        <div class="koreksi-ans-head">
                            <strong>Jawaban Siswa:</strong>
                            ${totalKw > 0 ? `
                                <span class="kw-match-badge ${cocokList.length > 0 ? 'kw-ok' : 'kw-none'}">
                                    Kata kunci cocok: <strong>${cocokList.length}/${totalKw}</strong>
                                </span>
                            ` : ''}
                        </div>
                        <div class="koreksi-ans-content">${teksTersorot}</div>
                    </div>

                    <!-- Pedoman Jawaban Guru -->
                    <div class="preview-rubric" style="margin-bottom: 12px;">
                        <strong>Pedoman Guru:</strong> ${escapeHtml(q.pedomanJawaban || '-')}
                        ${totalKw > 0 ? `<br><strong>Kata Kunci:</strong> ${(q.kataKunci || []).map(k => `<span class="kw-chip">${escapeHtml(k)}</span>`).join(' ')}` : ''}
                    </div>

                    <!-- Tombol Skor Bertingkat Cepat (100% / 75% / 50% / 25% / 0%) + Input Poin Manual -->
                    <div class="koreksi-score-controls">
                        <div class="koreksi-preset-group">
                            ${persenPresets.map(pct => {
                                const nilaiPoin = Number(((pct / 100) * bobot).toFixed(1));
                                return `
                                    <button type="button"
                                        class="koreksi-pct-btn ${det.dikoreksi && Number(det.poin) === nilaiPoin ? 'active' : ''}"
                                        onclick="setelPoinUraianCepat('${q.id}', ${nilaiPoin}, this)">
                                        ${pct}% <small>(${nilaiPoin})</small>
                                    </button>
                                `;
                            }).join('')}
                        </div>

                        <div class="koreksi-manual-input">
                            <label for="kor-poin-${q.id}">Poin:</label>
                            <input type="number"
                                id="kor-poin-${q.id}"
                                class="form-control"
                                min="0" max="${bobot}" step="0.5"
                                placeholder="0–${bobot}"
                                value="${poinSaatIni}"
                                oninput="hitungPreviewNilaiKoreksi('${paket.id}', '${siswaId}')"
                                required>
                            <span>/ ${bobot}</span>
                        </div>
                    </div>

                    <div class="form-group" style="margin-top: 10px; margin-bottom: 0;">
                        <input type="text"
                            id="kor-cat-${q.id}"
                            class="form-control input-catatan-sm"
                            placeholder="Catatan umpan balik guru untuk soal ini (opsional)..."
                            value="${escapeHtml(det.catatanGuru || '')}">
                    </div>
                </div>
            `;
        }

        // KARTU SOAL AUTO-GRADED (PG, MATCHING, DRAG-DROP, FILL IN THE BLANK)
        let isiRingkas = '';
        if (q.tipe === 'pg') {
            isiRingkas = `Jawaban Siswa: <strong>${escapeHtml(jwb || '(kosong)')}</strong> • Kunci: <strong>${escapeHtml(q.kunciPG)}</strong>`;
        } else if (q.tipe === 'matching' && Array.isArray(jwb)) {
            isiRingkas = jwb.map(p => `<div class="sp-rev-line">${escapeHtml(p.kiri)} ↔ <strong>${escapeHtml(p.dipilih)}</strong> ${p.benar ? '✅' : `❌ (Kunci: ${escapeHtml(p.kunci)})`}</div>`).join('');
        } else if (q.tipe === 'dragdrop' && Array.isArray(jwb)) {
            isiRingkas = jwb.map(it => `<div class="sp-rev-line">${escapeHtml(it.soal)} → <strong>${escapeHtml(it.dipilih)}</strong> ${it.benar ? '✅' : `❌ (Kunci: ${escapeHtml(it.kunci)})`}</div>`).join('');
        } else if (q.tipe === 'fillblank' && Array.isArray(jwb)) {
            isiRingkas = jwb.map((b, i) => `<div class="sp-rev-line">Isian ${i + 1}: <strong>${escapeHtml(b.diisi)}</strong> ${b.benar ? '✅' : `❌ (Kunci: ${escapeHtml(b.kunci)})`}</div>`).join('');
        }

        const badgeCls = det.poin >= bobot ? 'st-hadir' : (det.poin > 0 ? 'st-sakit' : 'st-alpa');

        return `
            <div class="sp-review-item">
                <div class="sp-review-top">
                    <span><strong>Soal ${idx + 1}</strong> • ${escapeHtml(tipeLbl)} (Otomatis)</span>
                    <span class="mini-pill ${badgeCls}">${escapeHtml(det.status || '-')} • ${det.poin ?? 0}/${bobot} pt</span>
                </div>
                <div class="sp-review-q">${escapeHtml(q.pertanyaan.replace(/\[\[[^\]]+\]\]/g, '_____'))}</div>
                <div class="sp-review-a">${isiRingkas}</div>
            </div>
        `;
    }).join('');

    const root = document.getElementById('pantau-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalPantau()">
            <div class="modal-box modal-box-lg" style="max-width: 820px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">${adaUraian ? 'KOREKSI URAIAN MANUAL' : 'DETAIL JAWABAN SISWA'}</span>
                        <h3>${escapeHtml(sub.nama)} (${escapeHtml(sub.nisn || '-')})</h3>
                        <p>
                            Dikumpulkan: ${formatTanggalIndo((sub.submittedAt || '').slice(0, 10))} (${formatJamSimpan(sub.submittedAt) || '-'}) •
                            Durasi: ${formatDurasiSingkat(sub.durasiDetik)}
                        </p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalPantau()">✕</button>
                </div>

                <!-- Bar Preview Nilai Total Real-Time saat Koreksi -->
                <div class="koreksi-live-total" id="koreksi-live-preview">
                    <span>Nilai Akhir Siswa:</span>
                    <strong>${Math.round(sub.nilaiAkhir ?? 0)}</strong>
                    <small>(${sub.totalPoinDiperoleh}/${sub.totalBobot} poin)</small>
                </div>

                <form onsubmit="simpanHasilKoreksiUraian(event, '${paket.id}', '${siswaId}')">
                    <div class="koreksi-list-scroll">
                        ${kartuSoalHTML}
                    </div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalPantau()">Tutup</button>
                        ${adaUraian ? `
                            <button type="submit" class="btn btn-primary">
                                ✓ Simpan Koreksi & Sinkron ke Raport
                            </button>
                        ` : ''}
                    </div>
                </form>
            </div>
        </div>
    `;
}

function setelPoinUraianCepat(qId, nilaiPoin, btnEl) {
    const input = document.getElementById(`kor-poin-${qId}`);
    if (input) {
        input.value = nilaiPoin;
        input.dispatchEvent(new Event('input'));
    }
    const group = btnEl?.closest('.koreksi-preset-group');
    if (group) {
        group.querySelectorAll('.koreksi-pct-btn').forEach(b => b.classList.remove('active'));
        btnEl.classList.add('active');
    }
}

function hitungPreviewNilaiKoreksi(paketId, siswaId) {
    const paket = EduDB.get('asesmen_paket', []).find(p => p.id === paketId);
    const sub = EduDB.get('asesmen_jawaban', {})[paketId]?.[siswaId];
    if (!paket || !sub) return;

    let totalPoin = 0;
    const totalBobot = hitungTotalBobotPaket(paket.soal || []);

    (paket.soal || []).forEach(q => {
        if (q.tipe === 'uraian') {
            const val = Number(document.getElementById(`kor-poin-${q.id}`)?.value);
            const bobot = Number(q.bobot) || 10;
            if (!isNaN(val)) totalPoin += Math.min(bobot, Math.max(0, val));
        } else {
            totalPoin += Number(sub.detailSkor?.[q.id]?.poin) || 0;
        }
    });

    const nilaiAkhir = totalBobot > 0 ? Math.round((totalPoin / totalBobot) * 100) : 0;
    const prev = document.getElementById('koreksi-live-preview');
    if (prev) {
        prev.innerHTML = `
            <span>Estimasi Nilai Final:</span>
            <strong>${nilaiAkhir}</strong>
            <small>(${Number(totalPoin.toFixed(2))}/${totalBobot} poin)</small>
        `;
    }
}

function simpanHasilKoreksiUraian(event, paketId, siswaId) {
    event.preventDefault();
    const paket = EduDB.get('asesmen_paket', []).find(p => p.id === paketId);
    const semuaJawaban = EduDB.get('asesmen_jawaban', {});
    const sub = semuaJawaban[paketId]?.[siswaId];
    if (!paket || !sub) return;

    let totalPoin = 0;
    const totalBobot = hitungTotalBobotPaket(paket.soal || []);

    (paket.soal || []).forEach(q => {
        const bobot = Number(q.bobot) || 10;
        if (q.tipe === 'uraian') {
            const rawVal = document.getElementById(`kor-poin-${q.id}`)?.value;
            const poin = Math.min(bobot, Math.max(0, Number(rawVal) || 0));
            const catatanGuru = (document.getElementById(`kor-cat-${q.id}`)?.value || '').trim();

            sub.detailSkor[q.id] = {
                tipe: 'uraian',
                poin: Number(poin.toFixed(2)),
                bobot,
                dikoreksi: true,
                status: 'Dikoreksi',
                catatanGuru
            };
            totalPoin += poin;
        } else {
            totalPoin += Number(sub.detailSkor?.[q.id]?.poin) || 0;
        }
    });

    sub.totalPoinDiperoleh = Number(totalPoin.toFixed(2));
    sub.totalBobot = totalBobot;
    sub.nilaiAkhir = totalBobot > 0 ? Math.round((totalPoin / totalBobot) * 100) : 0;
    sub.perluKoreksiUraian = false;
    sub.gradedAt = new Date().toISOString();

    semuaJawaban[paketId][siswaId] = sub;
    EduDB.set('asesmen_jawaban', semuaJawaban);

    // SINKRON OTOMATIS KE 2.4 REKAP PENILAIAN AKADEMIK & 2.7 ANALISIS RAPORT
    if (typeof sinkronAsesmenWebsiteKeRekapPenilaian === 'function') {
        sinkronAsesmenWebsiteKeRekapPenilaian(paketId);
    }

    tutupModalPantau();
    showToast(`✓ Nilai final ${sub.nama} (${sub.nilaiAkhir}) tersimpan & disinkronkan ke Rekap Penilaian!`, 'success');
    renderPantauUI(paket);
}

function tutupModalPantau() {
    const root = document.getElementById('pantau-modal-root');
    if (root) root.innerHTML = '';
}

// =========================================================
// KONTROL SESI, RESET JAWABAN, FILTER & EKSPOR CSV
// =========================================================
function gantiTabPantau(tabBaru, paketId) {
    pantauState.tab = tabBaru;
    const paket = EduDB.get('asesmen_paket', []).find(p => p.id === paketId);
    if (paket) renderPantauUI(paket);
}

function ubahFilterPantau(filterBaru, paketId) {
    pantauState.filterStatus = filterBaru;
    const paket = EduDB.get('asesmen_paket', []).find(p => p.id === paketId);
    if (paket) renderPantauUI(paket);
}

function segarkanPantauManual(paketId) {
    const paket = EduDB.get('asesmen_paket', []).find(p => p.id === paketId);
    if (paket) {
        renderPantauUI(paket);
        showToast('Data pemantauan diperbarui.', 'info');
    }
}

function toggleAutoRefreshPantau(aktif, paketId) {
    pantauState.autoRefresh = aktif;
    if (aktif) {
        mulaiAutoRefreshPantau(paketId);
        showToast('Auto-Refresh Real-Time diaktifkan.', 'info');
    } else {
        hentikanPollingPantau();
        showToast('Auto-Refresh dijeda. Gunakan tombol Segarkan jika perlu.', 'info');
    }
}

function sinkronManualKeRekap24(paketId) {
    if (typeof sinkronAsesmenWebsiteKeRekapPenilaian === 'function') {
        sinkronAsesmenWebsiteKeRekapPenilaian(paketId);
        showToast('✓ Seluruh nilai asesmen berhasil disinkronkan ke 2.4 Rekap Penilaian Akademik!', 'success');
    }
}

function akhiriSesiAsesmen(paketId) {
    if (!confirm('Akhiri sesi asesmen ini sekarang?\nNotifikasi "Wajib Kerjakan" akan langsung hilang dari Portal Siswa dan seluruh nilai disinkronkan ke Rekap Penilaian.')) {
        return;
    }

    const semuaPaket = EduDB.get('asesmen_paket', []);
    const idx = semuaPaket.findIndex(p => p.id === paketId);
    if (idx === -1) return;

    semuaPaket[idx].status = 'selesai';
    semuaPaket[idx].endedAt = new Date().toISOString();
    EduDB.set('asesmen_paket', semuaPaket);

    if (typeof sinkronAsesmenWebsiteKeRekapPenilaian === 'function') {
        sinkronAsesmenWebsiteKeRekapPenilaian(paketId);
    }

    showToast('✓ Sesi asesmen ditutup dan seluruh nilai tersimpan di 2.4 Rekap Penilaian!', 'success');
    renderPantauUI(semuaPaket[idx]);
}

function bukaKembaliSesiAsesmen(paketId) {
    if (!confirm('Aktifkan kembali sesi asesmen ini untuk siswa yang belum mengerjakan?')) return;

    const semuaPaket = EduDB.get('asesmen_paket', []);
    const idx = semuaPaket.findIndex(p => p.id === paketId);
    if (idx === -1) return;

    semuaPaket[idx].status = 'aktif';
    semuaPaket[idx].endedAt = null;
    EduDB.set('asesmen_paket', semuaPaket);

    showToast('Sesi asesmen dibuka kembali di Portal Siswa.', 'success');
    renderPantauUI(semuaPaket[idx]);
}

function resetJawabanSiswaAsesmen(paketId, siswaId, encodedNama) {
    const nama = decodeURIComponent(encodedNama);
    if (!confirm(`Reset jawaban "${nama}" pada asesmen ini?\nSiswa dapat mengerjakan ulang asesmen dari awal jika sesi sedang aktif.`)) {
        return;
    }

    const semuaJawaban = EduDB.get('asesmen_jawaban', {});
    if (semuaJawaban[paketId] && semuaJawaban[paketId][siswaId]) {
        delete semuaJawaban[paketId][siswaId];
        EduDB.set('asesmen_jawaban', semuaJawaban);
    }

    try {
        localStorage.removeItem(`edusmart_exam_draft_${paketId}_${siswaId}`);
    } catch (e) {}

    if (typeof sinkronAsesmenWebsiteKeRekapPenilaian === 'function') {
        sinkronAsesmenWebsiteKeRekapPenilaian(paketId);
    }

    showToast(`Jawaban "${nama}" berhasil direset.`, 'info');
    const paket = EduDB.get('asesmen_paket', []).find(p => p.id === paketId);
    if (paket) renderPantauUI(paket);
}

function unduhHasilAsesmenCSV(paketId) {
    const paket = EduDB.get('asesmen_paket', []).find(p => p.id === paketId);
    const daftarSiswa = EduDB.get('siswa', []);
    const jawabanPaket = EduDB.get('asesmen_jawaban', {})[paketId] || {};
    if (!paket || daftarSiswa.length === 0) return;

    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = ['No', 'NISN', 'Nama Siswa', 'Status', 'Waktu Kumpul', 'Durasi', 'Poin', 'Nilai Akhir'];
    const lines = [headers.map(escapeCsv).join(',')];

    daftarSiswa.forEach((sw, idx) => {
        const sub = jawabanPaket[sw.id];
        const status = sub && sub.submitted
            ? (sub.perluKoreksiUraian ? 'Menunggu Koreksi Uraian' : 'Selesai')
            : 'Belum Mengumpulkan';

        lines.push([
            idx + 1,
            sw.nisn || '-',
            sw.nama,
            status,
            sub?.submittedAt ? `${sub.submittedAt.slice(0, 10)} ${formatJamSimpan(sub.submittedAt)}` : '-',
            sub?.durasiDetik ? formatDurasiSingkat(sub.durasiDetik) : '-',
            sub ? `${sub.totalPoinDiperoleh}/${sub.totalBobot}` : '-',
            sub ? Math.round(sub.nilaiAkhir) : ''
        ].map(escapeCsv).join(','));
    });

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeTitle = paket.judulMateri.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 35);
    a.download = `Hasil-Asesmen-${safeTitle}-${getTodayDateString()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('✓ File Hasil Asesmen (.csv) berhasil diunduh!', 'success');
}