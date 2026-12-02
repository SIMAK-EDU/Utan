/* =========================================================
   TAHAP 22: MODUL KHUSUS 5.3 SUMATIF AKHIR SEMESTER (SAS)
   (ONLINE, RAKIT BANK SOAL, TOKEN OPSIONAL & SINKRON RAPORT)
   ========================================================= */

let sasSemesterAktif = '1';

function encSasParam(str) {
    return encodeURIComponent(String(str || '')).replace(/'/g, '%27');
}

// Helper mengambil semua paket SAS (kompatibel dengan paket SAS lama maupun baru)
function getSemuaPaketSAS() {
    const semuaPaket = EduDB.get('asesmen_paket', []);
    return semuaPaket.filter(p => p.jenis === 'sumatif' && p.subJenis === 'SAS');
}

// =========================================================
// HALAMAN UTAMA 5.3 SUMATIF AKHIR SEMESTER (#/guru/asesmen/sas)
// =========================================================
function renderAsesmenSasPage(params = {}) {
    if (params.semester === '1' || params.semester === '2') {
        sasSemesterAktif = params.semester;
    }

    const daftarMapel = typeof getMapelSinkronDariJadwal === 'function'
        ? getMapelSinkronDariJadwal()
        : [];
    const daftarSiswa = EduDB.get('siswa', []);
    const semuaPaket = EduDB.get('asesmen_paket', []);
    const semuaJawaban = EduDB.get('asesmen_jawaban', {});

    // Filter paket SAS sesuai semester aktif (paket SAS lama tanpa properti semester dianggap Semester 1)
    const paketSasSemester = getSemuaPaketSAS().filter(
        p => String(p.semester || '1') === sasSemesterAktif
    );

    const totalMapel = daftarMapel.length;
    const totalSasAktif = paketSasSemester.filter(p => p.status === 'aktif').length;
    const totalSasSelesai = paketSasSemester.filter(p => p.status === 'selesai').length;
    const mapelSiapCount = daftarMapel.filter(m =>
        paketSasSemester.some(p => (p.mapel || '').toLowerCase() === m.nama.toLowerCase())
    ).length;

    const taLabel = typeof getKokuConfig === 'function' ? getKokuConfig().tahunAjaran : '2026/2027';

    // Bangun kartu per mata pelajaran
    let gridMapelHTML = '';

    if (daftarMapel.length === 0) {
        gridMapelHTML = `
            <section class="empty-page-card">
                <div class="empty-icon">📅</div>
                <h2>Belum Ada Mata Pelajaran di Jadwal Kelas</h2>
                <p>Daftar mata pelajaran SAS otomatis tersinkronisasi dari <strong>1.2 Jadwal Pelajaran</strong>. Tambahkan jadwal mata pelajaran terlebih dahulu.</p>
                <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/data-kelas/jadwal')">
                    Buka 1.2 Jadwal Pelajaran →
                </button>
            </section>
        `;
    } else {
        gridMapelHTML = `
            <section class="sas-mapel-grid">
                ${daftarMapel.map((m, idx) => {
                    const paketListMapel = paketSasSemester
                        .filter(p => (p.mapel || '').toLowerCase() === m.nama.toLowerCase())
                        .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));

                    const paketUtama = paketListMapel[0] || null;

                    // Hitung jumlah soal yang tersedia di bank soal (Formatif + Sumatif LM) untuk Rakit Cepat
                    const sumberBankMapel = semuaPaket.filter(p =>
                        (p.mapel || '').toLowerCase() === m.nama.toLowerCase() &&
                        p.subJenis !== 'SAS' &&
                        Array.isArray(p.soal) && p.soal.length > 0
                    );
                    const totalButirBank = sumberBankMapel.reduce((sum, p) => sum + p.soal.length, 0);

                    if (!paketUtama) {
                        return `
                            <article class="sas-card sas-card-empty">
                                <div class="sas-card-top">
                                    <span class="menu-number">${String(idx + 1).padStart(2, '0')}</span>
                                    <span class="rekap-status status-draft">Belum Ada Soal SAS</span>
                                </div>

                                <h3>${escapeHtml(m.nama)}</h3>
                                <p class="sas-card-meta">
                                    Jadwal: <strong>${escapeHtml(m.hariList.join(', '))}</strong> •
                                    Bank soal tersedia: <strong>${totalButirBank} butir</strong>
                                </p>

                                <div class="sas-card-actions">
                                    <button type="button" class="btn btn-primary btn-sm-full"
                                        onclick="bukaBuilderSoalSAS('${encSasParam(m.nama)}', '${sasSemesterAktif}')">
                                        + Buat Soal SAS Manual
                                    </button>
                                    <button type="button" class="btn btn-secondary btn-sm-full"
                                        onclick="bukaModalRakitBankSoalSAS('${encSasParam(m.nama)}', '${sasSemesterAktif}')"
                                        ${totalButirBank === 0 ? 'disabled title="Belum ada soal Formatif/Sumatif di mapel ini"' : ''}>
                                        ⚡ Rakit dari Bank Soal (${totalButirBank})
                                    </button>
                                </div>
                            </article>
                        `;
                    }

                    // Jika paket SAS sudah ada
                    const jwbMap = semuaJawaban[paketUtama.id] || {};
                    const subList = Object.values(jwbMap).filter(j => j && j.submitted);
                    const perluKoreksi = subList.filter(j => j.perluKoreksiUraian).length;
                    const rataNilai = subList.length > 0
                        ? (subList.reduce((s, j) => s + Math.round(j.nilaiAkhir || 0), 0) / subList.length).toFixed(1)
                        : '—';

                    const isAktif = paketUtama.status === 'aktif';
                    const isSelesai = paketUtama.status === 'selesai';
                    const statusBadge = isAktif
                        ? `<span class="rekap-status status-live">● Sedang Berlangsung</span>`
                        : isSelesai
                            ? `<span class="rekap-status status-done">✓ Selesai</span>`
                            : `<span class="rekap-status status-draft">Siap Ditugaskan</span>`;

                    const bentukList = typeof getRingkasanBentukSoal === 'function'
                        ? getRingkasanBentukSoal(paketUtama.soal || [])
                        : [];

                    return `
                        <article class="sas-card ${isAktif ? 'sas-card-live' : (isSelesai ? 'sas-card-done' : 'sas-card-ready')}">
                            <div class="sas-card-top">
                                <span class="menu-number">${String(idx + 1).padStart(2, '0')}</span>
                                ${statusBadge}
                            </div>

                            <h3>${escapeHtml(m.nama)}</h3>
                            <div class="sas-paket-title">${escapeHtml(paketUtama.judulMateri)}</div>

                            <div class="sas-paket-stats">
                                <span>📝 <strong>${(paketUtama.soal || []).length}</strong> Soal</span>
                                <span>⏱️ <strong>${paketUtama.durasiMenit || 60}</strong> Mnt</span>
                                <span>👥 <strong>${subList.length}/${daftarSiswa.length}</strong> Kumpul</span>
                                <span>⭐ Rata: <strong>${rataNilai}</strong></span>
                            </div>

                            ${paketUtama.tokenSAS ? `
                                <div class="sas-token-pill">
                                    🔑 Token Ujian: <strong>${escapeHtml(paketUtama.tokenSAS)}</strong>
                                </div>
                            ` : ''}

                            ${perluKoreksi > 0 ? `
                                <div class="sas-warn-line">
                                    ✍️ ${perluKoreksi} siswa menunggu koreksi uraian manual
                                </div>
                            ` : ''}

                            <div class="bentuk-tags" style="margin-bottom: 12px;">
                                ${bentukList.map(b => `<span class="bentuk-chip">${escapeHtml(b)}</span>`).join('')}
                            </div>

                            <div class="sas-card-actions">
                                ${isAktif ? `
                                    <button type="button" class="btn-sm btn-live-monitor" style="width:100%;"
                                        onclick="navigateTo('/guru/asesmen/pantau?id=${paketUtama.id}')">
                                        👁️ Pantau Real-Time & Koreksi →
                                    </button>
                                ` : `
                                    <button type="button" class="btn-sm btn-soft-success" style="width:100%;"
                                        onclick="bukaModalTugaskanSAS('${paketUtama.id}')">
                                        🚀 ${isSelesai ? 'Tugaskan Ulang ke Siswa' : 'Tugaskan SAS ke Siswa'}
                                    </button>
                                `}

                                <div class="sas-mini-btn-row">
                                    <button type="button" class="btn-sm btn-soft-primary"
                                        onclick="navigateTo('/guru/asesmen/buat?id=${paketUtama.id}')">
                                        Edit
                                    </button>
                                    <button type="button" class="btn-sm btn-soft-neutral"
                                        onclick="navigateTo('/guru/asesmen/preview?id=${paketUtama.id}')">
                                        Preview
                                    </button>
                                    ${subList.length > 0 ? `
                                        <button type="button" class="btn-sm btn-soft-neutral"
                                            onclick="navigateTo('/guru/asesmen/pantau?id=${paketUtama.id}')">
                                            Hasil
                                        </button>
                                    ` : `
                                        <button type="button" class="btn-sm btn-soft-danger"
                                            onclick="hapusPaketSAS('${paketUtama.id}')">
                                            Hapus
                                        </button>
                                    `}
                                </div>
                            </div>
                        </article>
                    `;
                }).join('')}
            </section>
        `;
    }

    // Tabel arsip seluruh paket SAS pada semester ini (jika guru membuat lebih dari 1 paket per mapel, misal SAS Utama + SAS Susulan)
    const arsipRowsHTML = paketSasSemester.length === 0
        ? `<tr><td colspan="6" class="table-empty">Belum ada paket soal SAS tersimpan pada Semester ${sasSemesterAktif}.</td></tr>`
        : paketSasSemester
            .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''))
            .map((p, idx) => {
                const subCount = Object.values(semuaJawaban[p.id] || {}).filter(j => j && j.submitted).length;
                const statusBadge = p.status === 'aktif'
                    ? `<span class="rekap-status status-live">● Berlangsung</span>`
                    : p.status === 'selesai'
                        ? `<span class="rekap-status status-done">✓ Selesai</span>`
                        : `<span class="rekap-status status-draft">Draft / Siap</span>`;

                return `
                    <tr>
                        <td class="col-center">${idx + 1}</td>
                        <td>
                            <div class="rekap-materi-title">${escapeHtml(p.judulMateri)}</div>
                            <div class="rekap-meta-row">
                                <span class="day-badge">${escapeHtml(p.mapel)}</span>
                                <span>${(p.soal || []).length} soal • ${p.durasiMenit || 60} mnt</span>
                                ${p.tokenSAS ? `<span>• Token: <strong>${escapeHtml(p.tokenSAS)}</strong></span>` : ''}
                            </div>
                        </td>
                        <td class="col-center"><strong>${subCount} / ${daftarSiswa.length}</strong></td>
                        <td class="col-center">${statusBadge}</td>
                        <td class="col-center">
                            <button type="button" class="btn-sm btn-soft-primary"
                                onclick="sinkronSasKeRekapSekarang('${p.id}')">
                                Sinkron ke 2.4
                            </button>
                        </td>
                        <td>
                            <div class="action-group">
                                ${p.status === 'aktif'
                                    ? `<button type="button" class="btn-sm btn-live-monitor" onclick="navigateTo('/guru/asesmen/pantau?id=${p.id}')">Pantau</button>`
                                    : `<button type="button" class="btn-sm btn-soft-success" onclick="bukaModalTugaskanSAS('${p.id}')">Tugaskan</button>`}
                                <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/asesmen/buat?id=${p.id}')">Edit</button>
                                <button type="button" class="btn-sm btn-soft-danger" onclick="hapusPaketSAS('${p.id}')">Hapus</button>
                            </div>
                        </td>
                    </tr>
                `;
            }).join('');

    const content = `
        <!-- BANNER HERO SAS & PEMILIH SEMESTER -->
        <section class="panel-card sas-hero-banner">
            <div class="sas-hero-inner">
                <div>
                    <span class="shortcut-tag" style="background:#fef3c7; color:#92400e;">UJIAN ONLINE • SUMATIF AKHIR SEMESTER</span>
                    <h2>Sumatif Akhir Semester (SAS) — Semester ${sasSemesterAktif}</h2>
                    <p>
                        Tahun Ajaran <strong>${escapeHtml(taLabel)}</strong> •
                        Tugaskan soal SAS langsung ke <strong>Portal Siswa</strong>. Nilai otomatis terhitung & masuk ke komponen <strong>SAS (%)</strong> pada <strong>2.4 Rekap Penilaian</strong> & <strong>2.7 Analisis Raport</strong>.
                    </p>
                </div>

                <div class="sas-sem-controls">
                    <div class="rekap-mode-tabs" style="margin-bottom:0;">
                        <button type="button" class="mode-tab-btn ${sasSemesterAktif === '1' ? 'active' : ''}"
                            onclick="navigateTo('/guru/asesmen/sas?semester=1')">
                            Semester 1 (Ganjil)
                        </button>
                        <button type="button" class="mode-tab-btn ${sasSemesterAktif === '2' ? 'active' : ''}"
                            onclick="navigateTo('/guru/asesmen/sas?semester=2')">
                            Semester 2 (Genap)
                        </button>
                    </div>
                </div>
            </div>
        </section>

        <!-- 4 STATISTIK KESIAPAN SAS -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Kesiapan Mapel SAS</span>
                <strong class="stat-value">${mapelSiapCount} / ${totalMapel}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Total Paket Soal SAS</span>
                <strong class="stat-value" style="color:#6d28d9;">${paketSasSemester.length}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Sedang Berlangsung</span>
                <strong class="stat-value" style="color:#15803d;">${totalSasAktif} Sesi</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">SAS Selesai</span>
                <strong class="stat-value" style="color:#1d4ed8;">${totalSasSelesai} Sesi</strong>
            </div>
        </section>

        <!-- KARTU PER MATA PELAJARAN (SINKRON JADWAL PELAJARAN) -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>1. Daftar Mata Pelajaran SAS (Semester ${sasSemesterAktif})</h2>
                    <p>Buat soal SAS manual atau rakit cepat dari soal Formatif/Sumatif yang sudah ada, lalu klik <strong>Tugaskan SAS ke Siswa</strong>.</p>
                </div>
                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/rekap-penilaian')">
                        2.4 Rekap Penilaian →
                    </button>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/intrakurikuler/analisis-raport')">
                        2.7 Analisis Raport →
                    </button>
                </div>
            </div>

            ${gridMapelHTML}
        </section>

        <!-- ARSIP SEMUA PAKET SAS (MENDUKUNG SAS UTAMA & SUSULAN) -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>2. Arsip Paket Soal SAS — Semester ${sasSemesterAktif} (${paketSasSemester.length} Paket)</h2>
                    <p>Anda dapat menambahkan lebih dari 1 paket per mapel (misalnya SAS Utama dan SAS Susulan).</p>
                </div>
                ${daftarMapel.length > 0 ? `
                    <button type="button" class="btn btn-secondary"
                        onclick="bukaBuilderSoalSAS('${encSasParam(daftarMapel[0].nama)}', '${sasSemesterAktif}')">
                        + Tambah Paket SAS Baru
                    </button>
                ` : ''}
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:48px;" class="col-center">No</th>
                            <th style="min-width:250px;">Paket Soal & Mapel</th>
                            <th style="width:110px;" class="col-center">Kumpul</th>
                            <th style="width:135px;" class="col-center">Status</th>
                            <th style="width:130px;" class="col-center">Rekap 2.4</th>
                            <th style="width:215px;">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${arsipRowsHTML}
                    </tbody>
                </table>
            </div>
        </section>

        <!-- Wadah Modal Penugasan & Rakit Bank Soal -->
        <div id="sas-modal-root"></div>
    `;

    renderGuruLayout({
        title: '5.3 Sumatif Akhir Semester (SAS)',
        subtitle: `Pengelolaan ujian SAS online, rakit cepat bank soal, penugasan ke Portal Siswa, dan sinkronisasi nilai raport.`,
        backUrl: '/guru/asesmen',
        backLabel: 'Kembali ke Menu Asesmen',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Asesmen', url: '/guru/asesmen' },
            { label: 'Sumatif Akhir Semester (SAS)' }
        ],
        content
    });
}

function bukaBuilderSoalSAS(encodedMapel, semester) {
    navigateTo(`/guru/asesmen/buat?jenis=sumatif&subjenis=SAS&mapel=${encodedMapel}&semester=${semester}`);
}

// =========================================================
// MODAL 1: TUGASKAN SAS KE HALAMAN PORTAL SISWA (+ OPSI TOKEN)
// =========================================================
function buatTokenAcakSAS() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = '';
    for (let i = 0; i < 6; i++) {
        out += chars[Math.floor(Math.random() * chars.length)];
    }
    const input = document.getElementById('sas-token-input');
    if (input) input.value = out;
}

function bukaModalTugaskanSAS(paketId) {
    const paket = EduDB.get('asesmen_paket', []).find(p => p.id === paketId);
    if (!paket) return;

    if (!paket.soal || paket.soal.length === 0) {
        showToast('Paket SAS ini belum memiliki butir soal. Tambahkan soal terlebih dahulu.', 'warning');
        return;
    }

    const root = document.getElementById('sas-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalSAS()">
            <div class="modal-box" style="max-width: 520px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#fef3c7; color:#92400e;">PENUGASAN UJIAN SAS ONLINE</span>
                        <h3>Tugaskan ke Portal Siswa</h3>
                        <p><strong>${escapeHtml(paket.mapel)}</strong> — ${escapeHtml(paket.judulMateri)} (${paket.soal.length} Soal)</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalSAS()">✕</button>
                </div>

                <form onsubmit="prosesTugaskanSAS(event, '${paket.id}')">
                    <div class="form-grid-2">
                        <div class="form-group">
                            <label for="sas-durasi-input">Durasi Ujian (Menit)</label>
                            <input type="number" id="sas-durasi-input" class="form-control" min="5" max="180"
                                value="${paket.durasiMenit || 60}" required>
                        </div>

                        <div class="form-group">
                            <label for="sas-sem-input">Semester</label>
                            <select id="sas-sem-input" class="form-control">
                                <option value="1" ${String(paket.semester || '1') === '1' ? 'selected' : ''}>Semester 1 (Ganjil)</option>
                                <option value="2" ${String(paket.semester || '1') === '2' ? 'selected' : ''}>Semester 2 (Genap)</option>
                            </select>
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="sas-token-input">Kode Token Ujian SAS (Opsional)</label>
                        <div style="display:flex; gap:8px;">
                            <input type="text" id="sas-token-input" class="form-control" maxlength="10"
                                placeholder="Kosongkan jika siswa boleh langsung mulai"
                                value="${escapeHtml(paket.tokenSAS || '')}"
                                style="text-transform:uppercase; font-weight:700; letter-spacing:1.5px;">
                            <button type="button" class="btn btn-secondary" onclick="buatTokenAcakSAS()" style="white-space:nowrap;">
                                🎲 Acak Token
                            </button>
                        </div>
                        <span class="field-hint">
                            Jika diisi, siswa harus mengetik kode token ini saat klik <strong>Mulai Kerjakan</strong> di Portal Siswa.
                        </span>
                    </div>

                    <div class="sas-modal-info-box">
                        ✓ Kartu <strong>🏆 Ujian Sumatif Akhir Semester (SAS)</strong> akan langsung muncul di paling atas halaman Portal Siswa.<br>
                        ✓ Nilai siswa otomatis masuk ke <strong>2.4 Rekap Penilaian Akademik</strong> dan kolom <strong>SAS (%)</strong> di <strong>2.7 Analisis Raport</strong>.
                    </div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalSAS()">Batal</button>
                        <button type="submit" class="btn btn-primary">🚀 Aktifkan & Tugaskan ke Siswa</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function prosesTugaskanSAS(event, paketId) {
    event.preventDefault();
    const semuaPaket = EduDB.get('asesmen_paket', []);
    const idx = semuaPaket.findIndex(p => p.id === paketId);
    if (idx === -1) return;

    const durasi = Math.max(5, Number(document.getElementById('sas-durasi-input')?.value) || 60);
    const semester = document.getElementById('sas-sem-input')?.value || '1';
    const token = (document.getElementById('sas-token-input')?.value || '').trim().toUpperCase();

    semuaPaket[idx].jenis = 'sumatif';
    semuaPaket[idx].subJenis = 'SAS';
    semuaPaket[idx].semester = semester;
    semuaPaket[idx].durasiMenit = durasi;
    semuaPaket[idx].tokenSAS = token;
    semuaPaket[idx].status = 'aktif';
    semuaPaket[idx].startedAt = semuaPaket[idx].startedAt || new Date().toISOString();
    semuaPaket[idx].endedAt = null;
    semuaPaket[idx].updatedAt = new Date().toISOString();

    EduDB.set('asesmen_paket', semuaPaket);
    tutupModalSAS();

    const infoToken = token ? ` (Token: ${token})` : '';
    showToast(`🏆 SAS "${semuaPaket[idx].judulMateri}" berhasil ditugaskan ke Portal Siswa${infoToken}!`, 'success');
    navigateTo(`/guru/asesmen/pantau?id=${paketId}`);
}

// =========================================================
// MODAL 2: RAKIT CEPAT PAKET SAS DARI BANK SOAL (100% MANUAL)
// =========================================================
function bukaModalRakitBankSoalSAS(encodedMapel, semester) {
    const mapel = decodeURIComponent(encodedMapel);
    const semuaPaket = EduDB.get('asesmen_paket', []);

    // Kumpulkan semua butir soal dari paket Formatif & Sumatif LM pada mapel tersebut
    const sumberPaket = semuaPaket.filter(p =>
        (p.mapel || '').toLowerCase() === mapel.toLowerCase() &&
        p.subJenis !== 'SAS' &&
        Array.isArray(p.soal) && p.soal.length > 0
    );

    if (sumberPaket.length === 0) {
        showToast(`Belum ada butir soal Formatif/Sumatif di mata pelajaran ${mapel}.`, 'warning');
        return;
    }

    const daftarKelompokHTML = sumberPaket.map((p, pIdx) => `
        <div class="sas-bank-group">
            <div class="sas-bank-group-head">
                <div>
                    <span class="jenis-pill ${p.jenis === 'formatif' ? 'jenis-formatif' : 'jenis-sumatif'}" style="margin-bottom:0;">
                        ${p.jenis === 'formatif' ? 'Formatif' : 'Sumatif LM'}
                    </span>
                    <strong>${escapeHtml(p.judulMateri)}</strong>
                </div>
                <button type="button" class="btn-sm btn-soft-primary" onclick="centangKelompokBankSAS(${pIdx})">
                    Pilih Semua (${p.soal.length})
                </button>
            </div>

            <div class="sas-bank-items">
                ${p.soal.map((q, qIdx) => {
                    const tipeLbl = (typeof LABEL_BENTUK_SOAL !== 'undefined' && LABEL_BENTUK_SOAL[q.tipe]) || q.tipe;
                    const cuplikan = (q.pertanyaan || '').replace(/\[\[[^\]]+\]\]/g, '_____');
                    return `
                        <label class="sas-bank-item">
                            <input type="checkbox"
                                class="sas-bank-chk"
                                data-group="${pIdx}"
                                data-paket-id="${p.id}"
                                data-soal-idx="${qIdx}"
                                onchange="hitungTerpilihBankSAS()">
                            <div class="sas-bank-item-text">
                                <span class="bentuk-chip">${escapeHtml(tipeLbl)} • ${q.bobot || 10} pt</span>
                                <span>${escapeHtml(cuplikan.slice(0, 115))}${cuplikan.length > 115 ? '…' : ''}</span>
                            </div>
                        </label>
                    `;
                }).join('')}
            </div>
        </div>
    `).join('');

    const root = document.getElementById('sas-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalSAS()">
            <div class="modal-box modal-box-lg" style="max-width: 780px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">RAKIT CEPAT DARI BANK SOAL</span>
                        <h3>Rakit Paket SAS — ${escapeHtml(mapel)} (Semester ${semester})</h3>
                        <p>Centang soal dari arsip Formatif & Sumatif Anda untuk digabungkan menjadi 1 paket SAS baru.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalSAS()">✕</button>
                </div>

                <form onsubmit="simpanRakitPaketSAS(event, '${encSasParam(mapel)}', '${semester}')">
                    <div class="form-grid-4" style="margin-bottom: 12px;">
                        <div class="form-group span-2" style="margin-bottom:0;">
                            <label for="rakit-judul">Judul Paket SAS *</label>
                            <input type="text" id="rakit-judul" class="form-control"
                                value="Sumatif Akhir Semester ${semester} — ${escapeHtml(mapel)}" required>
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="rakit-durasi">Durasi (Menit)</label>
                            <input type="number" id="rakit-durasi" class="form-control" min="10" max="180" value="60" required>
                        </div>
                        <div class="form-group" style="margin-bottom:0; display:flex; align-items:flex-end;">
                            <div class="sas-bank-counter" id="sas-bank-counter">0 Soal Dipilih</div>
                        </div>
                    </div>

                    <div class="form-group" style="margin-bottom: 12px;">
                        <label for="rakit-tp">Tujuan Pembelajaran Ringkas *</label>
                        <input type="text" id="rakit-tp" class="form-control"
                            value="Mengukur ketercapaian seluruh tujuan pembelajaran ${escapeHtml(mapel)} Semester ${semester}." required>
                    </div>

                    <div class="sas-bank-scroll">
                        ${daftarKelompokHTML}
                    </div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalSAS()">Batal</button>
                        <button type="submit" class="btn btn-primary">⚡ Buat Paket SAS Sekarang</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function centangKelompokBankSAS(groupIdx) {
    const checkboxes = document.querySelectorAll(`.sas-bank-chk[data-group="${groupIdx}"]`);
    const semuaSudah = Array.from(checkboxes).every(cb => cb.checked);
    checkboxes.forEach(cb => { cb.checked = !semuaSudah; });
    hitungTerpilihBankSAS();
}

function hitungTerpilihBankSAS() {
    const count = document.querySelectorAll('.sas-bank-chk:checked').length;
    const el = document.getElementById('sas-bank-counter');
    if (el) el.textContent = `${count} Soal Dipilih`;
}

function simpanRakitPaketSAS(event, encodedMapel, semester) {
    event.preventDefault();
    const mapel = decodeURIComponent(encodedMapel);
    const checkedEls = Array.from(document.querySelectorAll('.sas-bank-chk:checked'));

    if (checkedEls.length === 0) {
        showToast('Centang minimal 1 butir soal dari bank soal.', 'warning');
        return;
    }

    const semuaPaket = EduDB.get('asesmen_paket', []);
    const soalTerpilih = [];

    checkedEls.forEach((el, idx) => {
        const srcPaket = semuaPaket.find(p => p.id === el.dataset.paketId);
        const srcSoal = srcPaket?.soal?.[Number(el.dataset.soalIdx)];
        if (srcSoal) {
            const copy = JSON.parse(JSON.stringify(srcSoal));
            copy.id = 'q_sas_' + Date.now() + '_' + idx + '_' + Math.floor(Math.random() * 1000);
            soalTerpilih.push(copy);
        }
    });

    const judul = (document.getElementById('rakit-judul')?.value || '').trim();
    const tp = (document.getElementById('rakit-tp')?.value || '').trim();
    const durasi = Math.max(10, Number(document.getElementById('rakit-durasi')?.value) || 60);
    const now = new Date().toISOString();

    const paketBaru = {
        id: 'asm_sas_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        jenis: 'sumatif',
        subJenis: 'SAS',
        semester: String(semester || '1'),
        mapel,
        judulMateri: judul || `SAS Semester ${semester} — ${mapel}`,
        tujuanPembelajaran: tp,
        durasiMenit: durasi,
        tokenSAS: '',
        status: 'draft',
        soal: soalTerpilih,
        createdAt: now,
        updatedAt: now
    };

    semuaPaket.push(paketBaru);
    EduDB.set('asesmen_paket', semuaPaket);

    tutupModalSAS();
    showToast(`✓ Paket SAS "${paketBaru.judulMateri}" berhasil dirakit (${soalTerpilih.length} soal)!`, 'success');
    renderAsesmenSasPage({ semester });
}

function sinkronSasKeRekapSekarang(paketId) {
    if (typeof sinkronAsesmenWebsiteKeRekapPenilaian === 'function') {
        sinkronAsesmenWebsiteKeRekapPenilaian(paketId);
        showToast('✓ Nilai SAS berhasil disinkronkan ke 2.4 Rekap Penilaian & 2.7 Analisis Raport!', 'success');
    }
}

function hapusPaketSAS(paketId) {
    if (typeof hapusPaketAsesmen === 'function') {
        hapusPaketAsesmen(paketId);
    }
}

function tutupModalSAS() {
    const root = document.getElementById('sas-modal-root');
    if (root) root.innerHTML = '';
}