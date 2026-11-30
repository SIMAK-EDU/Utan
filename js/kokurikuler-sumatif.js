/* =========================================================
   TAHAP 15: MODUL 3.3 ASESMEN SUMATIF KOKURIKULER
   (RUBRIK KINERJA 4 SKALA: SB, B, C, K & INTEGRASI OPSIONAL)
   ========================================================= */

const KOKU_SKALA_LIST = [
    { kode: 'SB', label: 'Sangat Baik', cls: 'ks-sb', bobot: 4 },
    { kode: 'B',  label: 'Baik',        cls: 'ks-b',  bobot: 3 },
    { kode: 'C',  label: 'Cukup',       cls: 'ks-c',  bobot: 2 },
    { kode: 'K',  label: 'Kurang',      cls: 'ks-k',  bobot: 1 }
];

const KOKU_SKALA_MAP = {
    SB: { kode: 'SB', label: 'Sangat Baik', cls: 'ks-sb', bobot: 4 },
    B:  { kode: 'B',  label: 'Baik',        cls: 'ks-b',  bobot: 3 },
    C:  { kode: 'C',  label: 'Cukup',       cls: 'ks-c',  bobot: 2 },
    K:  { kode: 'K',  label: 'Kurang',      cls: 'ks-k',  bobot: 1 }
};

let kokuSumState = null;

// Helper menyamakan struktur rubrik dengan dimensiFokus program saat ini
function siapkanRubrikProgram(program, existingRubrik = []) {
    const dimIds = program.dimensiFokus || [];
    return dimIds.map(dimId => {
        const found = (existingRubrik || []).find(r => r.dimensiId === dimId);
        if (found) return { ...found };

        const dimInfo = getDimensiInfoById(dimId);
        return {
            dimensiId: dimId,
            aspek: `Capaian dimensi ${dimInfo.singkat} dalam kegiatan ${program.tema}`,
            sb: `Menunjukkan capaian ${dimInfo.singkat.toLowerCase()} secara sangat baik, konsisten, dan mandiri.`,
            b:  `Menunjukkan capaian ${dimInfo.singkat.toLowerCase()} dengan baik sesuai harapan.`,
            c:  `Mulai menunjukkan capaian ${dimInfo.singkat.toLowerCase()} dengan sedikit bimbingan.`,
            k:  `Masih memerlukan bimbingan intensif dalam mengembangkan ${dimInfo.singkat.toLowerCase()}.`
        };
    });
}

// Helper mengambil ringkasan asesmen formatif siswa untuk program tertentu
function getRingkasanFormatifSiswaKoku(program, siswaId) {
    const semuaFormatif = EduDB.get('kokurikuler_formatif', {});
    const arsipProg = semuaFormatif[program.id] || {};
    const tanggalUrut = Object.keys(arsipProg).sort((a, b) => b.localeCompare(a));

    const lbl = typeof getLabelChecklistByBentuk === 'function'
        ? getLabelChecklistByBentuk(program.bentuk)
        : { positif: 'Muncul', negatif: 'Belum Muncul' };

    let pos = 0;
    let neg = 0;
    const catatanList = [];

    tanggalUrut.forEach(tgl => {
        const sesi = arsipProg[tgl];
        const rec = sesi && sesi.records ? sesi.records[siswaId] : null;
        if (!rec) return;

        if (rec.status === lbl.positif) pos++;
        else if (rec.status === lbl.negatif) neg++;

        const gabungCatatan = [];
        if (rec.catatanUmum && rec.catatanUmum.trim()) {
            gabungCatatan.push(rec.catatanUmum.trim());
        }
        if (rec.catatanPerDimensi) {
            Object.entries(rec.catatanPerDimensi).forEach(([dimId, teks]) => {
                if (teks && teks.trim()) {
                    const dInfo = getDimensiInfoById(dimId);
                    gabungCatatan.push(`[${dInfo.singkat}] ${teks.trim()}`);
                }
            });
        }

        if (rec.status || gabungCatatan.length > 0) {
            catatanList.push({
                tanggal: tgl,
                aktivitas: sesi.aktivitas || '',
                status: rec.status || '-',
                catatan: gabungCatatan.join(' • ')
            });
        }
    });

    const jurnal = program.bentuk === 'g7kaih' && typeof hitungRingkasanJurnal7KaihSiswa === 'function'
        ? hitungRingkasanJurnal7KaihSiswa(program, siswaId)
        : null;

    return {
        positifLabel: lbl.positif,
        pos,
        neg,
        totalSesi: catatanList.length,
        catatanList,
        jurnal
    };
}

// =========================================================
// HALAMAN 3.3 ASESMEN SUMATIF (#/guru/kokurikuler/sumatif)
// =========================================================
function renderKokurikulerSumatifPage(params = {}) {
    const semuaProgram = EduDB.get('kokurikuler_program', []);
    const daftarSiswa = EduDB.get('siswa', []);

    if (semuaProgram.length === 0) {
        renderGuruLayout({
            title: '3.3 Asesmen Sumatif Kokurikuler',
            subtitle: 'Penilaian kinerja akhir dengan instrumen rubrik 4 skala (SB, B, C, K).',
            backUrl: '/guru/kokurikuler',
            backLabel: 'Kembali ke Kokurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Kokurikuler', url: '/guru/kokurikuler' },
                { label: 'Asesmen Sumatif' }
            ],
            content: `
                <section class="empty-page-card">
                    <div class="empty-icon">🏅</div>
                    <h2>Belum Ada Program Kokurikuler</h2>
                    <p>Susun minimal satu program pada <strong>3.1 Perencanaan & Alokasi JP</strong> terlebih dahulu sebelum melakukan penilaian sumatif.</p>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/kokurikuler/program')">
                        Buka 3.1 Perencanaan Kokurikuler →
                    </button>
                </section>
            `
        });
        return;
    }

    if (daftarSiswa.length === 0) {
        renderGuruLayout({
            title: '3.3 Asesmen Sumatif Kokurikuler',
            subtitle: 'Penilaian kinerja akhir dengan instrumen rubrik 4 skala (SB, B, C, K).',
            backUrl: '/guru/kokurikuler',
            backLabel: 'Kembali ke Kokurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Kokurikuler', url: '/guru/kokurikuler' },
                { label: 'Asesmen Sumatif' }
            ],
            content: `
                <section class="empty-page-card">
                    <div class="empty-icon">👥</div>
                    <h2>Belum Ada Data Siswa</h2>
                    <p>Tambahkan siswa pada menu <strong>1.1 Data Siswa</strong> terlebih dahulu.</p>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/data-kelas/siswa')">
                        Buka 1.1 Data Siswa →
                    </button>
                </section>
            `
        });
        return;
    }

    const programAktif = semuaProgram.find(p => p.id === params.program) || semuaProgram[0];
    const semuaSumatif = EduDB.get('kokurikuler_sumatif', {});
    const savedProgram = semuaSumatif[programAktif.id] || null;

    const rubrikSiap = siapkanRubrikProgram(programAktif, savedProgram?.rubrik);
    const nilaiMap = {};

    daftarSiswa.forEach(sw => {
        const existing = savedProgram && savedProgram.nilaiSiswa ? savedProgram.nilaiSiswa[sw.id] : null;
        nilaiMap[sw.id] = {
            predikat: existing && existing.predikat ? { ...existing.predikat } : {},
            catatan: existing ? (existing.catatan || '') : ''
        };
    });

    kokuSumState = {
        programId: programAktif.id,
        rubrik: rubrikSiap,
        nilaiSiswa: nilaiMap,
        showRubrikEditor: false,
        isSaved: Boolean(savedProgram && savedProgram.savedAt),
        savedAt: savedProgram ? savedProgram.savedAt : null
    };

    renderKokurikulerSumatifUI(programAktif, semuaProgram, daftarSiswa);
}

function hitungSebaranSumatifKoku() {
    const stat = { SB: 0, B: 0, C: 0, K: 0, siswaDinilai: 0 };
    const dimIds = kokuSumState.rubrik.map(r => r.dimensiId);

    Object.values(kokuSumState.nilaiSiswa).forEach(rec => {
        let ada = false;
        dimIds.forEach(dimId => {
            const p = rec.predikat[dimId];
            if (p && stat[p] !== undefined) {
                stat[p]++;
                ada = true;
            }
        });
        if (ada) stat.siswaDinilai++;
    });

    return stat;
}

function buatMarkupStatusSimpanKokuSum() {
    if (kokuSumState.isSaved) {
        const jam = formatJamSimpan(kokuSumState.savedAt);
        return `
            <div class="saved-check-badge">
                <span class="check-circle">✓</span>
                <div>
                    <strong>Asesmen sumatif tersimpan</strong>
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

function perbaruiIndikatorSimpanKokuSum() {
    const html = buatMarkupStatusSimpanKokuSum();
    const elTop = document.getElementById('kokusum-saved-top');
    const elBot = document.getElementById('kokusum-saved-bot');
    if (elTop) elTop.innerHTML = html;
    if (elBot) elBot.innerHTML = html;
}

function perbaruiCounterSumatifLive() {
    const stat = hitungSebaranSumatifKoku();
    ['SB', 'B', 'C', 'K'].forEach(kode => {
        const el = document.getElementById(`kokusum-cnt-${kode}`);
        if (el) el.textContent = stat[kode];
    });
}

function renderKokurikulerSumatifUI(program, semuaProgram, daftarSiswa) {
    const s = kokuSumState;
    const bentukInfo = BENTUK_KOKURIKULER[program.bentuk] || BENTUK_KOKURIKULER.cara_lainnya;
    const stat = hitungSebaranSumatifKoku();

    // 1. Kartu Rubrik Kinerja (Mode Ringkas vs Mode Edit)
    const rubrikCardsHTML = s.rubrik.map((rb, idx) => {
        const dimInfo = getDimensiInfoById(rb.dimensiId);

        if (s.showRubrikEditor) {
            return `
                <div class="rubrik-edit-block">
                    <div class="rubrik-dim-head">
                        <span class="menu-number">${dimInfo.kode}</span>
                        <strong>${escapeHtml(dimInfo.nama)}</strong>
                    </div>

                    <div class="form-group" style="margin-bottom: 10px;">
                        <label for="rb-aspek-${idx}">Aspek yang Dinilai *</label>
                        <input type="text" id="rb-aspek-${idx}" class="form-control"
                            value="${escapeHtml(rb.aspek)}"
                            oninput="ubahFieldRubrik(${idx}, 'aspek', this.value)">
                    </div>

                    <div class="rubrik-4-inputs">
                        <div class="form-group" style="margin-bottom: 0;">
                            <label class="rb-lbl ks-sb" for="rb-sb-${idx}">Sangat Baik (SB)</label>
                            <textarea id="rb-sb-${idx}" class="form-control" rows="2"
                                oninput="ubahFieldRubrik(${idx}, 'sb', this.value)">${escapeHtml(rb.sb)}</textarea>
                        </div>
                        <div class="form-group" style="margin-bottom: 0;">
                            <label class="rb-lbl ks-b" for="rb-b-${idx}">Baik (B)</label>
                            <textarea id="rb-b-${idx}" class="form-control" rows="2"
                                oninput="ubahFieldRubrik(${idx}, 'b', this.value)">${escapeHtml(rb.b)}</textarea>
                        </div>
                        <div class="form-group" style="margin-bottom: 0;">
                            <label class="rb-lbl ks-c" for="rb-c-${idx}">Cukup (C)</label>
                            <textarea id="rb-c-${idx}" class="form-control" rows="2"
                                oninput="ubahFieldRubrik(${idx}, 'c', this.value)">${escapeHtml(rb.c)}</textarea>
                        </div>
                        <div class="form-group" style="margin-bottom: 0;">
                            <label class="rb-lbl ks-k" for="rb-k-${idx}">Kurang (K)</label>
                            <textarea id="rb-k-${idx}" class="form-control" rows="2"
                                oninput="ubahFieldRubrik(${idx}, 'k', this.value)">${escapeHtml(rb.k)}</textarea>
                        </div>
                    </div>
                </div>
            `;
        }

        return `
            <div class="rubrik-view-row">
                <div class="rubrik-view-left">
                    <span class="menu-number">${dimInfo.kode}</span>
                    <div>
                        <strong>${escapeHtml(dimInfo.singkat)}</strong>
                        <div class="siswa-cell-sub">${escapeHtml(rb.aspek)}</div>
                    </div>
                </div>
                <div class="rubrik-view-grid">
                    <div class="rb-mini ks-sb"><strong>SB:</strong> ${escapeHtml(rb.sb)}</div>
                    <div class="rb-mini ks-b"><strong>B:</strong> ${escapeHtml(rb.b)}</div>
                    <div class="rb-mini ks-c"><strong>C:</strong> ${escapeHtml(rb.c)}</div>
                    <div class="rb-mini ks-k"><strong>K:</strong> ${escapeHtml(rb.k)}</div>
                </div>
            </div>
        `;
    }).join('');

    // 2. Baris Tabel Penilaian Sumatif Siswa
    const rowsSiswaHTML = daftarSiswa.map((sw, idx) => {
        const rec = s.nilaiSiswa[sw.id];
        const fmt = getRingkasanFormatifSiswaKoku(program, sw.id);

        const formatifSummaryText = fmt.jurnal && fmt.jurnal.jumlahHari > 0
            ? `${fmt.pos} ${fmt.positifLabel} • Jurnal ${fmt.jurnal.persenKonsisten}%`
            : fmt.totalSesi > 0
                ? `${fmt.pos}/${fmt.totalSesi} ${fmt.positifLabel}`
                : 'Belum ada';

        const kolDimensiHTML = s.rubrik.map(rb => {
            const aktifPred = rec.predikat[rb.dimensiId] || '';
            return `
                <td>
                    <div class="koku-scale-group" id="ksc-${sw.id}-${rb.dimensiId}">
                        ${KOKU_SKALA_LIST.map(sk => {
                            const tip = rb[sk.kode.toLowerCase()] || sk.label;
                            return `
                                <button type="button"
                                    class="koku-scale-btn ${sk.cls} ${aktifPred === sk.kode ? 'active' : ''}"
                                    data-kode="${sk.kode}"
                                    title="${sk.label}: ${escapeHtml(tip)}"
                                    onclick="pilihPredikatSumatifKoku('${sw.id}', '${rb.dimensiId}', '${sk.kode}')">
                                    ${sk.kode}
                                </button>
                            `;
                        }).join('')}
                    </div>
                </td>
            `;
        }).join('');

        return `
            <tr>
                <td class="col-center">${idx + 1}</td>
                <td>
                    <div class="siswa-cell-name">${escapeHtml(sw.nama)}</div>
                    <div class="siswa-cell-sub">NISN: ${escapeHtml(sw.nisn || '-')}</div>
                </td>
                <td class="col-center">
                    <button type="button" class="btn-sm btn-soft-neutral"
                        title="Lihat riwayat catatan formatif & Jurnal 7KAIH ${escapeHtml(sw.nama)}"
                        onclick="bukaModalPendampingFormatif('${program.id}', '${sw.id}')">
                        ${formatifSummaryText}
                    </button>
                </td>
                ${kolDimensiHTML}
                <td>
                    <input type="text"
                        class="form-control input-catatan-sm"
                        placeholder="Catatan pendidik (opsional)..."
                        value="${escapeHtml(rec.catatan || '')}"
                        oninput="ubahCatatanSumatifKoku('${sw.id}', this.value)">
                </td>
            </tr>
        `;
    }).join('');

    const content = `
        <!-- PANEL 1: PEMILIH PROGRAM KOKURIKULER -->
        <section class="panel-card rekap-filter-card">
            <div class="rekap-filter-inner">
                <div class="form-group" style="margin-bottom:0; flex: 1; min-width: 260px;">
                    <label for="kokusum-select-program">Pilih Program Kokurikuler yang Dinilai</label>
                    <select id="kokusum-select-program" class="form-control"
                        onchange="navigateTo('/guru/kokurikuler/sumatif?program=' + this.value)">
                        ${semuaProgram.map(p => `
                            <option value="${p.id}" ${p.id === program.id ? 'selected' : ''}>
                                [Sem ${p.semester}] ${escapeHtml(p.tema)} (${BENTUK_KOKURIKULER[p.bentuk]?.singkat || p.bentuk})
                            </option>
                        `).join('')}
                    </select>
                </div>

                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/kokurikuler/formatif?program=${program.id}')">
                        ← 3.2 Formatif
                    </button>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/kokurikuler/rapor?semester=${program.semester}')">
                        3.4 Nilai & Rapor Kokurikuler →
                    </button>
                </div>
            </div>

            <div class="koku-fmt-program-meta">
                <span class="koku-bentuk-pill ${bentukInfo.badgeClass}">${bentukInfo.label}</span>
                <span class="day-badge">${program.alokasiJP} JP • Semester ${program.semester}</span>
                <span class="siswa-cell-sub"><strong>Tujuan:</strong> ${escapeHtml(program.tujuanPembelajaran)}</span>
            </div>
        </section>

        <!-- PANEL 2: INSTRUMEN RUBRIK KINERJA (SB, B, C, K) -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>1. Instrumen Rubrik Penilaian Kinerja (SB / B / C / K)</h2>
                    <p>Acuan indikator resmi tiap dimensi fokus. Teks rubrik ini juga dipakai otomatis sebagai penyusun narasi rapor di <strong>3.4</strong>.</p>
                </div>
                <button type="button" class="btn ${s.showRubrikEditor ? 'btn-primary' : 'btn-secondary'}" onclick="toggleEditorRubrikKoku()">
                    ${s.showRubrikEditor ? '✓ Selesai Edit Rubrik' : '✏️ Edit Indikator Rubrik'}
                </button>
            </div>

            <div class="rubrik-stack">
                ${rubrikCardsHTML}
            </div>
        </section>

        <!-- RINGKASAN SEBARAN 4 SKALA -->
        <section class="presensi-summary-grid">
            <div class="summary-card ks-sb">
                <span>Sangat Baik (SB)</span>
                <strong id="kokusum-cnt-SB">${stat.SB}</strong>
            </div>
            <div class="summary-card ks-b">
                <span>Baik (B)</span>
                <strong id="kokusum-cnt-B">${stat.B}</strong>
            </div>
            <div class="summary-card ks-c">
                <span>Cukup (C)</span>
                <strong id="kokusum-cnt-C">${stat.C}</strong>
            </div>
            <div class="summary-card ks-k">
                <span>Kurang (K)</span>
                <strong id="kokusum-cnt-K">${stat.K}</strong>
            </div>
        </section>

        <!-- PANEL 3: TABEL PENILAIAN SUMATIF SISWA -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>2. Input Nilai Sumatif Siswa (${daftarSiswa.length} Siswa)</h2>
                    <p>Arahkan kursor ke tombol <strong>SB / B / C / K</strong> untuk mengintip indikator rubrik, atau klik tombol Formatif untuk melihat riwayat proses siswa.</p>
                </div>

                <div class="action-group">
                    <button type="button" class="btn-sm btn-soft-primary" onclick="setelSemuaSumatifBaik()">
                        Setel Semua Baik (B)
                    </button>
                    <div id="kokusum-saved-top">
                        ${buatMarkupStatusSimpanKokuSum()}
                    </div>
                </div>
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 48px;" class="col-center">No</th>
                            <th style="min-width: 170px;">Nama Siswa</th>
                            <th style="width: 155px;" class="col-center">Riwayat Formatif</th>
                            ${s.rubrik.map(rb => {
                                const dim = getDimensiInfoById(rb.dimensiId);
                                return `<th style="min-width: 185px;" class="col-center" title="${escapeHtml(rb.aspek)}">${dim.kode} • ${escapeHtml(dim.singkat)}</th>`;
                            }).join('')}
                            <th style="min-width: 200px;">Catatan Pendidik</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsSiswaHTML}
                    </tbody>
                </table>
            </div>

            <div class="presensi-save-bar">
                <div id="kokusum-saved-bot">
                    ${buatMarkupStatusSimpanKokuSum()}
                </div>
                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="bukaModalKirimKeIntrakurikuler('${program.id}')">
                        📤 Kirim ke 2.4 Rekap Akademik (Opsional)
                    </button>
                    <button type="button" class="btn btn-primary btn-save-presensi" onclick="simpanAsesmenSumatifKoku(false)">
                        ✓ Simpan Asesmen Sumatif
                    </button>
                </div>
            </div>
        </section>

        <!-- Wadah Modal (Pendamping Formatif & Integrasi Intrakurikuler) -->
        <div id="kokusum-modal-root"></div>
    `;

    renderGuruLayout({
        title: '3.3 Asesmen Sumatif Kokurikuler',
        subtitle: `Penilaian kinerja akhir (SB / B / C / K) untuk program "${program.tema}".`,
        backUrl: '/guru/kokurikuler',
        backLabel: 'Kembali ke Kokurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Kokurikuler', url: '/guru/kokurikuler' },
            { label: 'Asesmen Sumatif' }
        ],
        content
    });
}

// =========================================================
// AKSI INTERAKTIF 3.3 SUMATIF KOKURIKULER
// =========================================================
function toggleEditorRubrikKoku() {
    kokuSumState.showRubrikEditor = !kokuSumState.showRubrikEditor;
    const semuaProgram = EduDB.get('kokurikuler_program', []);
    const program = semuaProgram.find(p => p.id === kokuSumState.programId);
    const daftarSiswa = EduDB.get('siswa', []);
    if (program) {
        renderKokurikulerSumatifUI(program, semuaProgram, daftarSiswa);
    }
}

function ubahFieldRubrik(idx, field, val) {
    if (!kokuSumState.rubrik[idx]) return;
    kokuSumState.rubrik[idx][field] = val;
    if (kokuSumState.isSaved) {
        kokuSumState.isSaved = false;
        perbaruiIndikatorSimpanKokuSum();
    }
}

function pilihPredikatSumatifKoku(siswaId, dimId, kodeKlik) {
    const rec = kokuSumState.nilaiSiswa[siswaId];
    if (!rec) return;

    const baru = rec.predikat[dimId] === kodeKlik ? '' : kodeKlik;
    if (baru) rec.predikat[dimId] = baru;
    else delete rec.predikat[dimId];

    kokuSumState.isSaved = false;

    const wrap = document.getElementById(`ksc-${siswaId}-${dimId}`);
    if (wrap) {
        wrap.querySelectorAll('.koku-scale-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.kode === baru);
        });
    }

    perbaruiCounterSumatifLive();
    perbaruiIndikatorSimpanKokuSum();
}

function ubahCatatanSumatifKoku(siswaId, val) {
    if (!kokuSumState.nilaiSiswa[siswaId]) return;
    kokuSumState.nilaiSiswa[siswaId].catatan = val;
    if (kokuSumState.isSaved) {
        kokuSumState.isSaved = false;
        perbaruiIndikatorSimpanKokuSum();
    }
}

function setelSemuaSumatifBaik() {
    const dimIds = kokuSumState.rubrik.map(r => r.dimensiId);
    Object.keys(kokuSumState.nilaiSiswa).forEach(siswaId => {
        dimIds.forEach(dimId => {
            kokuSumState.nilaiSiswa[siswaId].predikat[dimId] = 'B';
            const wrap = document.getElementById(`ksc-${siswaId}-${dimId}`);
            if (wrap) {
                wrap.querySelectorAll('.koku-scale-btn').forEach(btn => {
                    btn.classList.toggle('active', btn.dataset.kode === 'B');
                });
            }
        });
    });

    kokuSumState.isSaved = false;
    perbaruiCounterSumatifLive();
    perbaruiIndikatorSimpanKokuSum();
    showToast('Seluruh siswa disetel Baik (B). Sesuaikan siswa yang SB, C, atau K lalu klik Simpan.', 'info');
}

function simpanAsesmenSumatifKoku(silent = false) {
    const s = kokuSumState;
    const daftarSiswa = EduDB.get('siswa', []);
    const semuaSumatif = EduDB.get('kokurikuler_sumatif', {});
    const savedAt = new Date().toISOString();

    const nilaiClean = {};
    daftarSiswa.forEach(sw => {
        const rec = s.nilaiSiswa[sw.id] || { predikat: {}, catatan: '' };
        nilaiClean[sw.id] = {
            siswaId: sw.id,
            nisn: sw.nisn || '-',
            nama: sw.nama,
            jk: sw.jk,
            predikat: { ...rec.predikat },
            catatan: (rec.catatan || '').trim()
        };
    });

    semuaSumatif[s.programId] = {
        programId: s.programId,
        savedAt,
        rubrik: s.rubrik.map(r => ({
            dimensiId: r.dimensiId,
            aspek: (r.aspek || '').trim(),
            sb: (r.sb || '').trim(),
            b:  (r.b || '').trim(),
            c:  (r.c || '').trim(),
            k:  (r.k || '').trim()
        })),
        nilaiSiswa: nilaiClean
    };

    EduDB.set('kokurikuler_sumatif', semuaSumatif);

    // Jika mayoritas siswa sudah dinilai, perbarui status program menjadi Selesai
    const stat = hitungSebaranSumatifKoku();
    if (stat.siswaDinilai > 0) {
        const semuaProgram = EduDB.get('kokurikuler_program', []);
        const pIdx = semuaProgram.findIndex(p => p.id === s.programId);
        if (pIdx !== -1 && semuaProgram[pIdx].status !== 'Selesai') {
            semuaProgram[pIdx].status = 'Selesai';
            EduDB.set('kokurikuler_program', semuaProgram);
        }
    }

    s.isSaved = true;
    s.savedAt = savedAt;
    perbaruiIndikatorSimpanKokuSum();

    if (!silent) {
        showToast('✓ Asesmen sumatif kokurikuler tersimpan! Siap digabungkan di 3.4 Nilai & Rapor Kokurikuler.', 'success');
    }
}

// =========================================================
// MODAL PENDAMPING: LIHAT RIWAYAT FORMATIF & JURNAL SISWA
// =========================================================
function bukaModalPendampingFormatif(programId, siswaId) {
    const program = EduDB.get('kokurikuler_program', []).find(p => p.id === programId);
    const siswa = EduDB.get('siswa', []).find(s => s.id === siswaId);
    if (!program || !siswa) return;

    const fmt = getRingkasanFormatifSiswaKoku(program, siswaId);
    const root = document.getElementById('kokusum-modal-root');
    if (!root) return;

    const rowsHTML = fmt.catatanList.length === 0
        ? `<tr><td colspan="3" class="table-empty">Belum ada catatan observasi formatif untuk siswa ini pada program tersebut.</td></tr>`
        : fmt.catatanList.map(c => `
            <tr>
                <td>
                    <strong>${formatTanggalIndo(c.tanggal)}</strong>
                    ${c.aktivitas ? `<div class="siswa-cell-sub">${escapeHtml(c.aktivitas)}</div>` : ''}
                </td>
                <td class="col-center">
                    <span class="mini-pill ${c.status === fmt.positifLabel ? 'st-hadir' : 'st-izin'}">${escapeHtml(c.status)}</span>
                </td>
                <td>${escapeHtml(c.catatan || '-')}</td>
            </tr>
        `).join('');

    const jurnalBoxHTML = fmt.jurnal ? `
        <div class="tp-desc-copy-box" style="margin-bottom: 14px;">
            <strong>Rekap Jurnal 7KAIH Portal Siswa:</strong>
            Tercatat <strong>${fmt.jurnal.jumlahHari} hari</strong> dengan konsistensi <strong>${fmt.jurnal.persenKonsisten}%</strong>.
            ${fmt.jurnal.refleksiTerakhir ? `<div class="siswa-cell-sub" style="margin-top:4px;">Refleksi terakhir (${fmt.jurnal.tanggalTerakhir}): "${escapeHtml(fmt.jurnal.refleksiTerakhir)}"</div>` : ''}
        </div>
    ` : '';

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalKokuSum()">
            <div class="modal-box modal-box-lg" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">PENDAMPING PENILAIAN SUMATIF</span>
                        <h3>Riwayat Formatif — ${escapeHtml(siswa.nama)}</h3>
                        <p>${escapeHtml(program.tema)} • ${fmt.pos}x ${fmt.positifLabel} dari ${fmt.totalSesi} sesi observasi</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalKokuSum()">✕</button>
                </div>

                ${jurnalBoxHTML}

                <div class="table-responsive" style="max-height: 320px; overflow-y: auto;">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width: 185px;">Tanggal & Aktivitas</th>
                                <th style="width: 130px;" class="col-center">Status</th>
                                <th>Catatan Anekdotal Guru</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHTML}
                        </tbody>
                    </table>
                </div>

                <div class="modal-actions">
                    <button type="button" class="btn btn-primary" onclick="tutupModalKokuSum()">Tutup</button>
                </div>
            </div>
        </div>
    `;
}

// =========================================================
// MODAL INTEGRASI OPSIONAL KE 2.4 REKAP PENILAIAN AKADEMIK
// (Sesuai Panduan Kokurikuler 2025 Hal. 55)
// =========================================================
function bukaModalKirimKeIntrakurikuler(programId) {
    // Pastikan perubahan terakhir disimpan lebih dulu
    simpanAsesmenSumatifKoku(true);

    const program = EduDB.get('kokurikuler_program', []).find(p => p.id === programId);
    if (!program) return;

    const stat = hitungSebaranSumatifKoku();
    if (stat.siswaDinilai === 0) {
        showToast('Beri nilai predikat (SB/B/C/K) minimal untuk 1 siswa terlebih dahulu.', 'warning');
        return;
    }

    const mapelJadwal = typeof getMapelSinkronDariJadwal === 'function'
        ? getMapelSinkronDariJadwal().map(m => m.nama)
        : [];
    const opsiMapel = [...new Set([...(program.mapelTerkait || []), ...mapelJadwal])];
    if (opsiMapel.length === 0) opsiMapel.push('IPAS', 'Bahasa Indonesia', 'Pendidikan Pancasila');

    const root = document.getElementById('kokusum-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalKokuSum()">
            <div class="modal-box" style="max-width: 520px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">INTEGRASI OPSIONAL INTRAKURIKULER</span>
                        <h3>Kirim ke 2.4 Rekap Penilaian Akademik</h3>
                        <p>Konversi predikat SB/B/C/K program "${escapeHtml(program.tema)}" menjadi nilai akademik mata pelajaran terkait.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalKokuSum()">✕</button>
                </div>

                <form onsubmit="prosesKirimKeRekapAkademik(event, '${program.id}')">
                    <div class="form-group">
                        <label for="kirim-mapel">Mata Pelajaran Tujuan</label>
                        <select id="kirim-mapel" class="form-control" required>
                            ${opsiMapel.map(m => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('')}
                        </select>
                    </div>

                    <div class="form-grid-2">
                        <div class="form-group">
                            <label for="kirim-ranah">Masukkan ke Ranah</label>
                            <select id="kirim-ranah" class="form-control">
                                <option value="keterampilan" selected>Keterampilan (Proyek/Kinerja)</option>
                                <option value="pengetahuan">Pengetahuan</option>
                            </select>
                        </div>

                        <div class="form-group">
                            <label for="kirim-jenis">Jenis Penilaian</label>
                            <select id="kirim-jenis" class="form-control">
                                <option value="Sumatif Lingkup Materi" selected>Sumatif Lingkup Materi</option>
                                <option value="Formatif">Formatif</option>
                            </select>
                        </div>
                    </div>

                    <div class="koku-subpanel" style="padding: 12px 14px;">
                        <label class="koku-subpanel-title" style="margin-bottom: 8px;">Aturan Konversi Angka (Dapat Diubah):</label>
                        <div class="konversi-4-grid">
                            <div><label>SB</label><input type="number" id="konv-SB" class="form-control" min="0" max="100" value="95" required></div>
                            <div><label>B</label><input type="number" id="konv-B" class="form-control" min="0" max="100" value="85" required></div>
                            <div><label>C</label><input type="number" id="konv-C" class="form-control" min="0" max="100" value="75" required></div>
                            <div><label>K</label><input type="number" id="konv-K" class="form-control" min="0" max="100" value="65" required></div>
                        </div>
                    </div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalKokuSum()">Batal</button>
                        <button type="submit" class="btn btn-primary">📤 Konversi & Kirim Nilai</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function prosesKirimKeRekapAkademik(event, programId) {
    event.preventDefault();
    const program = EduDB.get('kokurikuler_program', []).find(p => p.id === programId);
    const daftarSiswa = EduDB.get('siswa', []);
    if (!program) return;

    const mapel = document.getElementById('kirim-mapel').value;
    const ranah = document.getElementById('kirim-ranah').value;
    const jenis = document.getElementById('kirim-jenis').value;

    const konversi = {
        SB: Number(document.getElementById('konv-SB').value) || 95,
        B:  Number(document.getElementById('konv-B').value)  || 85,
        C:  Number(document.getElementById('konv-C').value)  || 75,
        K:  Number(document.getElementById('konv-K').value)  || 65
    };

    const dimIds = kokuSumState.rubrik.map(r => r.dimensiId);

    const nilaiSiswa = daftarSiswa.map(sw => {
        const rec = kokuSumState.nilaiSiswa[sw.id] || { predikat: {}, catatan: '' };
        const skorDimList = [];
        const predLabelList = [];

        dimIds.forEach(dId => {
            const p = rec.predikat[dId];
            if (p && konversi[p] !== undefined) {
                skorDimList.push(konversi[p]);
                predLabelList.push(`${getDimensiInfoById(dId).singkat}: ${p}`);
            }
        });

        const skorAkhir = skorDimList.length > 0
            ? Math.round(skorDimList.reduce((a, b) => a + b, 0) / skorDimList.length)
            : null;

        return {
            siswaId: sw.id,
            nisn: sw.nisn || '-',
            nama: sw.nama,
            jk: sw.jk,
            skorMentah: null,
            nilaiPengetahuan: ranah === 'pengetahuan' ? skorAkhir : null,
            nilaiKeterampilan: ranah === 'keterampilan' ? skorAkhir : null,
            skorAkhir,
            catatan: predLabelList.length > 0 ? `Kokurikuler (${predLabelList.join(', ')})` : ''
        };
    });

    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const mapelSlug = mapel.toLowerCase().replace(/[^a-z0-9]+/g, '_');
    const recordId = `pn_koku_${program.id}_${mapelSlug}`;
    const today = getTodayDateString();
    const now = new Date().toISOString();

    const recordBaru = {
        id: recordId,
        sumber: 'luring',
        paketId: null,
        tanggal: today,
        mapel,
        jenis,
        judulMateri: `[Kokurikuler] ${program.tema}`,
        kktp: 75,
        bobotPengetahuan: ranah === 'pengetahuan' ? 100 : 0,
        bobotKeterampilan: ranah === 'keterampilan' ? 100 : 0,
        pengetahuan: {
            aktif: ranah === 'pengetahuan',
            tp: ranah === 'pengetahuan' ? program.tujuanPembelajaran : '',
            bentukSoal: ranah === 'pengetahuan' ? 'Rubrik Kinerja Kokurikuler (SB/B/C/K)' : '',
            modeInput: 'nilai',
            skorMaks: 100
        },
        keterampilan: {
            aktif: ranah === 'keterampilan',
            tp: ranah === 'keterampilan' ? program.tujuanPembelajaran : '',
            teknik: ranah === 'keterampilan' ? 'Proyek / Kinerja Kokurikuler' : ''
        },
        nilaiSiswa,
        createdAt: now,
        updatedAt: now
    };

    const existingIdx = semuaPenilaian.findIndex(p => p.id === recordId);
    if (existingIdx !== -1) {
        recordBaru.createdAt = semuaPenilaian[existingIdx].createdAt || now;
        semuaPenilaian[existingIdx] = recordBaru;
    } else {
        semuaPenilaian.push(recordBaru);
    }

    EduDB.set('penilaian_akademik', semuaPenilaian);
    tutupModalKokuSum();
    showToast(`✓ Nilai kokurikuler berhasil dikirim ke 2.4 Rekap Penilaian (${mapel})!`, 'success');
}

function tutupModalKokuSum() {
    const root = document.getElementById('kokusum-modal-root');
    if (root) root.innerHTML = '';
}