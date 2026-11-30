/* =========================================================
   TAHAP 14: MODUL 3.2 PELAKSANAAN & ASESMEN FORMATIF KOKURIKULER
   + JURNAL 7KAIH INTERAKTIF DI PORTAL SISWA (100% MANUAL)
   ========================================================= */

let kokuFmtState = null;

// Helper menghitung statistik Jurnal 7KAIH per siswa untuk suatu program G7KAIH
function hitungRingkasanJurnal7KaihSiswa(program, siswaId) {
    const semuaJurnal = EduDB.get('kokurikuler_jurnal_7kaih', {});
    const dataSiswa = (semuaJurnal[program.id] && semuaJurnal[program.id][siswaId]) || {};
    const tanggalList = Object.keys(dataSiswa).sort((a, b) => b.localeCompare(a));
    const fokusList = (program.kebiasaan7KAIH && program.kebiasaan7KAIH.length > 0)
        ? program.kebiasaan7KAIH
        : TUJUH_KAIH_LIST;

    let totalCentang = 0;
    let totalSlot = tanggalList.length * fokusList.length;

    tanggalList.forEach(tgl => {
        const entry = dataSiswa[tgl];
        if (!entry || !entry.kebiasaan) return;
        fokusList.forEach(kb => {
            if (entry.kebiasaan[kb]) totalCentang++;
        });
    });

    const persenKonsisten = totalSlot > 0 ? Math.round((totalCentang / totalSlot) * 100) : 0;
    const terbaru = tanggalList.length > 0 ? dataSiswa[tanggalList[0]] : null;

    return {
        jumlahHari: tanggalList.length,
        persenKonsisten,
        tanggalTerakhir: tanggalList[0] || null,
        refleksiTerakhir: terbaru ? (terbaru.refleksi || '') : '',
        tanggalList,
        dataSiswa
    };
}

// =========================================================
// HALAMAN 3.2 PELAKSANAAN & ASESMEN FORMATIF GURU
// (#/guru/kokurikuler/formatif)
// =========================================================
function renderKokurikulerFormatifPage(params = {}) {
    const semuaProgram = EduDB.get('kokurikuler_program', []);
    const daftarSiswa = EduDB.get('siswa', []);

    if (semuaProgram.length === 0) {
        renderGuruLayout({
            title: '3.2 Pelaksanaan & Asesmen Formatif',
            subtitle: 'Observasi catatan anekdotal, checklist kebiasaan/keterlibatan, dan pemantauan Jurnal 7KAIH.',
            backUrl: '/guru/kokurikuler',
            backLabel: 'Kembali ke Kokurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Kokurikuler', url: '/guru/kokurikuler' },
                { label: 'Asesmen Formatif' }
            ],
            content: `
                <section class="empty-page-card">
                    <div class="empty-icon">📝</div>
                    <h2>Belum Ada Program Kokurikuler</h2>
                    <p>Buat minimal satu program pada menu <strong>3.1 Perencanaan & Alokasi JP</strong> terlebih dahulu sebelum melakukan asesmen formatif.</p>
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
            title: '3.2 Pelaksanaan & Asesmen Formatif',
            subtitle: 'Observasi proses pelaksanaan kokurikuler siswa.',
            backUrl: '/guru/kokurikuler',
            backLabel: 'Kembali ke Kokurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Kokurikuler', url: '/guru/kokurikuler' },
                { label: 'Asesmen Formatif' }
            ],
            content: `
                <section class="empty-page-card">
                    <div class="empty-icon">👥</div>
                    <h2>Belum Ada Data Siswa</h2>
                    <p>Tambahkan daftar siswa pada menu <strong>1.1 Data Siswa</strong> terlebih dahulu.</p>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/data-kelas/siswa')">
                        Buka 1.1 Data Siswa →
                    </button>
                </section>
            `
        });
        return;
    }

    const programAktif = semuaProgram.find(p => p.id === params.program) || semuaProgram[0];
    const tanggalAktif = (params.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(params.tanggal))
        ? params.tanggal
        : getTodayDateString();

    const semuaFormatif = EduDB.get('kokurikuler_formatif', {});
    const arsipProgram = semuaFormatif[programAktif.id] || {};
    const sesiTersimpan = arsipProgram[tanggalAktif] || null;

    const recordsMap = {};
    daftarSiswa.forEach(sw => {
        const existing = sesiTersimpan && sesiTersimpan.records ? sesiTersimpan.records[sw.id] : null;
        const catatanDim = {};
        (programAktif.dimensiFokus || []).forEach(dimId => {
            catatanDim[dimId] = existing && existing.catatanPerDimensi ? (existing.catatanPerDimensi[dimId] || '') : '';
        });

        recordsMap[sw.id] = {
            status: existing ? (existing.status || '') : '',
            catatanPerDimensi: catatanDim,
            catatanUmum: existing ? (existing.catatanUmum || '') : ''
        };
    });

    kokuFmtState = {
        programId: programAktif.id,
        tanggal: tanggalAktif,
        aktivitasHariIni: sesiTersimpan ? (sesiTersimpan.aktivitas || '') : '',
        records: recordsMap,
        isSaved: Boolean(sesiTersimpan),
        savedAt: sesiTersimpan ? sesiTersimpan.savedAt : null
    };

    renderKokurikulerFormatifUI(programAktif, semuaProgram, daftarSiswa, arsipProgram);
}

function getLabelChecklistByBentuk(bentuk) {
    if (bentuk === 'g7kaih') {
        return { positif: 'Terbiasa', negatif: 'Belum Terbiasa', judulKolom: 'Status Kebiasaan' };
    }
    return { positif: 'Muncul', negatif: 'Belum Muncul', judulKolom: 'Hasil Pengamatan' };
}

function buatMarkupStatusSimpanKokuFmt() {
    if (kokuFmtState.isSaved) {
        const jam = formatJamSimpan(kokuFmtState.savedAt);
        return `
            <div class="saved-check-badge">
                <span class="check-circle">✓</span>
                <div>
                    <strong>Asesmen formatif tersimpan</strong>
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

function perbaruiIndikatorSimpanKokuFmt() {
    const html = buatMarkupStatusSimpanKokuFmt();
    const elTop = document.getElementById('kokufmt-saved-top');
    const elBot = document.getElementById('kokufmt-saved-bot');
    if (elTop) elTop.innerHTML = html;
    if (elBot) elBot.innerHTML = html;
}

function hitungRingkasanChecklistFmt(bentuk) {
    const lbl = getLabelChecklistByBentuk(bentuk);
    const list = Object.values(kokuFmtState.records || {});
    let pos = 0, neg = 0, kosong = 0;

    list.forEach(r => {
        if (r.status === lbl.positif) pos++;
        else if (r.status === lbl.negatif) neg++;
        else kosong++;
    });

    return { pos, neg, kosong, total: list.length };
}

function perbaruiRingkasanFmtLive(bentuk) {
    const stat = hitungRingkasanChecklistFmt(bentuk);
    const elPos = document.getElementById('koku-fmt-count-pos');
    const elNeg = document.getElementById('koku-fmt-count-neg');
    const elKos = document.getElementById('koku-fmt-count-kos');
    if (elPos) elPos.textContent = stat.pos;
    if (elNeg) elNeg.textContent = stat.neg;
    if (elKos) elKos.textContent = stat.kosong;
}

function renderKokurikulerFormatifUI(program, semuaProgram, daftarSiswa, arsipProgram) {
    const s = kokuFmtState;
    const bentukInfo = BENTUK_KOKURIKULER[program.bentuk] || BENTUK_KOKURIKULER.cara_lainnya;
    const lbl = getLabelChecklistByBentuk(program.bentuk);
    const stat = hitungRingkasanChecklistFmt(program.bentuk);
    const is7Kaih = program.bentuk === 'g7kaih';
    const isLintas = program.bentuk === 'lintas_disiplin';
    const dimFokusInfo = (program.dimensiFokus || []).map(id => getDimensiInfoById(id));

    const daftarTanggalArsip = Object.keys(arsipProgram).sort((a, b) => b.localeCompare(a));

    // Bangun Header & Baris Tabel Menyesuaikan Bentuk Kegiatan
    let headExtraHTML = '';
    if (isLintas) {
        headExtraHTML = dimFokusInfo.map(d => `
            <th style="min-width: 195px;">Catatan Anekdotal: ${escapeHtml(d.singkat)}</th>
        `).join('');
    } else if (is7Kaih) {
        headExtraHTML = `
            <th style="width: 165px;" class="col-center">Jurnal 7KAIH Siswa</th>
            <th style="min-width: 240px;">Catatan Guru / Anekdotal</th>
        `;
    } else {
        headExtraHTML = `
            <th style="min-width: 260px;">Catatan Pengamatan / Anekdotal</th>
        `;
    }

    const rowsHTML = daftarSiswa.map((sw, idx) => {
        const rec = s.records[sw.id];
        const statusAktif = rec.status || '';

        let colsExtraHTML = '';
        if (isLintas) {
            colsExtraHTML = dimFokusInfo.map(d => `
                <td>
                    <textarea class="form-control koku-note-input" rows="2"
                        placeholder="Catatan observasi ${escapeHtml(d.singkat)}..."
                        oninput="ubahCatatanDimensiFmt('${sw.id}', '${d.id}', this.value)">${escapeHtml(rec.catatanPerDimensi[d.id] || '')}</textarea>
                </td>
            `).join('');
        } else if (is7Kaih) {
            const jrn = hitungRingkasanJurnal7KaihSiswa(program, sw.id);
            colsExtraHTML = `
                <td class="col-center">
                    ${jrn.jumlahHari > 0 ? `
                        <button type="button" class="koku-jurnal-stat-btn"
                            title="Klik untuk melihat riwayat Jurnal 7KAIH ${escapeHtml(sw.nama)}"
                            onclick="bukaModalJurnalSiswa('${program.id}', '${sw.id}')">
                            <strong>${jrn.jumlahHari} Hari</strong>
                            <span>${jrn.persenKonsisten}% konsisten</span>
                        </button>
                    ` : `<span class="status-pill status-neutral">Belum isi</span>`}
                </td>
                <td>
                    <textarea class="form-control koku-note-input" rows="2"
                        placeholder="Catatan pembiasaan / umpan balik guru..."
                        oninput="ubahCatatanUmumFmt('${sw.id}', this.value)">${escapeHtml(rec.catatanUmum || '')}</textarea>
                </td>
            `;
        } else {
            colsExtraHTML = `
                <td>
                    <textarea class="form-control koku-note-input" rows="2"
                        placeholder="Catatan pengamatan perilaku/karya siswa..."
                        oninput="ubahCatatanUmumFmt('${sw.id}', this.value)">${escapeHtml(rec.catatanUmum || '')}</textarea>
                </td>
            `;
        }

        return `
            <tr id="kokufmt-row-${sw.id}">
                <td class="col-center">${idx + 1}</td>
                <td>
                    <div class="siswa-cell-name">${escapeHtml(sw.nama)}</div>
                    <div class="siswa-cell-sub">NISN: ${escapeHtml(sw.nisn || '-')}</div>
                </td>
                <td>
                    <div class="koku-chk-group">
                        <button type="button"
                            class="koku-chk-btn chk-pos ${statusAktif === lbl.positif ? 'active' : ''}"
                            data-val="${lbl.positif}"
                            onclick="pilihChecklistKokuFmt('${sw.id}', '${lbl.positif}', '${program.bentuk}')">
                            ✓ ${lbl.positif}
                        </button>
                        <button type="button"
                            class="koku-chk-btn chk-neg ${statusAktif === lbl.negatif ? 'active' : ''}"
                            data-val="${lbl.negatif}"
                            onclick="pilihChecklistKokuFmt('${sw.id}', '${lbl.negatif}', '${program.bentuk}')">
                            • ${lbl.negatif}
                        </button>
                    </div>
                </td>
                ${colsExtraHTML}
            </tr>
        `;
    }).join('');

    // Riwayat Tanggal Observasi yang Pernah Disimpan
    const riwayatChipsHTML = daftarTanggalArsip.length === 0
        ? `<span class="field-hint">Belum ada riwayat observasi tersimpan untuk program ini.</span>`
        : daftarTanggalArsip.map(tgl => {
            const isCurrent = tgl === s.tanggal;
            return `
                <div class="koku-history-pill ${isCurrent ? 'active' : ''}">
                    <button type="button" class="koku-hist-link"
                        onclick="navigateTo('/guru/kokurikuler/formatif?program=${program.id}&tanggal=${tgl}')">
                        📅 ${formatTanggalIndo(tgl)}
                    </button>
                    <button type="button" class="koku-hist-del" title="Hapus sesi tanggal ini"
                        onclick="hapusSesiFormatifKoku('${program.id}', '${tgl}')">✕</button>
                </div>
            `;
        }).join('');

    const content = `
        <!-- PANEL 1: PEMILIH PROGRAM & TANGGAL OBSERVASI (TERMASUK MASA LAMPAU) -->
        <section class="panel-card rekap-filter-card">
            <div class="form-grid-4">
                <div class="form-group span-2" style="margin-bottom:0;">
                    <label for="kokufmt-select-program">Pilih Program Kokurikuler</label>
                    <select id="kokufmt-select-program" class="form-control"
                        onchange="navigateTo('/guru/kokurikuler/formatif?program=' + this.value + '&tanggal=${s.tanggal}')">
                        ${semuaProgram.map(p => `
                            <option value="${p.id}" ${p.id === program.id ? 'selected' : ''}>
                                [Sem ${p.semester}] ${escapeHtml(p.tema)} (${(BENTUK_KOKURIKULER[p.bentuk]?.singkat) || p.bentuk})
                            </option>
                        `).join('')}
                    </select>
                </div>

                <div class="form-group" style="margin-bottom:0;">
                    <label for="kokufmt-tanggal">Tanggal Observasi</label>
                    <input type="date" id="kokufmt-tanggal" class="form-control" value="${s.tanggal}">
                </div>

                <div class="form-group" style="margin-bottom:0; display:flex; align-items:flex-end;">
                    <button type="button" class="btn btn-primary btn-full" onclick="bukaTanggalFormatifKoku('${program.id}')">
                        Buka Tanggal Ini
                    </button>
                </div>
            </div>

            <div class="koku-fmt-program-meta">
                <span class="koku-bentuk-pill ${bentukInfo.badgeClass}">${bentukInfo.label}</span>
                <span class="day-badge">${program.alokasiJP} JP • Semester ${program.semester}</span>
                ${dimFokusInfo.map(d => `<span class="bentuk-chip"><strong>${d.kode}</strong> ${escapeHtml(d.singkat)}</span>`).join('')}
                ${is7Kaih && (program.kebiasaan7KAIH || []).length > 0
                    ? `<span class="koku-mini-tag">7KAIH: ${escapeHtml(program.kebiasaan7KAIH.join(', '))}</span>`
                    : ''}
            </div>

            <!-- Riwayat Tanggal Observasi Tersimpan -->
            <div class="koku-history-strip">
                <span class="koku-meta-label" style="margin-bottom: 6px;">Riwayat Tanggal Observasi Tersimpan (${daftarTanggalArsip.length} Sesi):</span>
                <div class="koku-history-list">
                    ${riwayatChipsHTML}
                </div>
            </div>
        </section>

        <!-- RINGKASAN STATISTIK OBSERVASI -->
        <section class="dpl-summary-3">
            <div class="summary-card st-hadir">
                <span>${lbl.positif}</span>
                <strong id="koku-fmt-count-pos">${stat.pos}</strong>
            </div>
            <div class="summary-card st-izin">
                <span>${lbl.negatif}</span>
                <strong id="koku-fmt-count-neg">${stat.neg}</strong>
            </div>
            <div class="summary-card dpl-kosong">
                <span>Belum Diamati</span>
                <strong id="koku-fmt-count-kos">${stat.kosong}</strong>
            </div>
        </section>

        <!-- PANEL 2: TABEL OBSERVASI FORMATIF SISWA -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Lembar Observasi Formatif — ${formatTanggalIndo(s.tanggal)}</h2>
                    <p>
                        ${is7Kaih
                            ? 'Pantau pembiasaan harian siswa (terhubung otomatis dengan Jurnal 7KAIH di Portal Siswa) dan beri umpan balik.'
                            : isLintas
                                ? 'Catat perkembangan nyata siswa pada tiap dimensi fokus selama kegiatan berlangsung.'
                                : 'Tandai kemunculan indikator perilaku/karya dan tulis catatan pengamatan singkat.'}
                    </p>
                </div>

                <div id="kokufmt-saved-top">
                    ${buatMarkupStatusSimpanKokuFmt()}
                </div>
            </div>

            <div class="koku-activity-bar">
                <div class="form-group" style="flex:1; margin-bottom:0;">
                    <label for="kokufmt-aktivitas">Aktivitas / Tahapan Kegiatan Hari Ini (Opsional)</label>
                    <input type="text" id="kokufmt-aktivitas" class="form-control"
                        placeholder="Contoh: Observasi lapangan / Diskusi jurnal kebiasaan / Pembuatan poster"
                        value="${escapeHtml(s.aktivitasHariIni)}"
                        oninput="ubahAktivitasFmt(this.value)">
                </div>

                <div class="action-group" style="align-self:flex-end;">
                    <button type="button" class="btn btn-secondary" onclick="setelSemuaStatusFmt('${lbl.positif}', '${program.bentuk}')">
                        Setel Semua ${lbl.positif}
                    </button>
                    <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/kokurikuler/sumatif?program=${program.id}')">
                        Lanjut 3.3 Sumatif →
                    </button>
                </div>
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 48px;" class="col-center">No</th>
                            <th style="min-width: 170px;">Nama Siswa</th>
                            <th style="min-width: 225px;">${lbl.judulKolom}</th>
                            ${headExtraHTML}
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHTML}
                    </tbody>
                </table>
            </div>

            <div class="presensi-save-bar">
                <div id="kokufmt-saved-bot">
                    ${buatMarkupStatusSimpanKokuFmt()}
                </div>
                <button type="button" class="btn btn-primary btn-save-presensi" onclick="simpanAsesmenFormatifKoku()">
                    ✓ Simpan Asesmen Formatif
                </button>
            </div>
        </section>

        <!-- Wadah Modal Detail Jurnal 7KAIH Siswa -->
        <div id="koku-jurnal-modal-root"></div>
    `;

    renderGuruLayout({
        title: '3.2 Pelaksanaan & Asesmen Formatif',
        subtitle: `Program: ${program.tema} — ${formatTanggalIndo(s.tanggal)}.`,
        backUrl: '/guru/kokurikuler',
        backLabel: 'Kembali ke Kokurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Kokurikuler', url: '/guru/kokurikuler' },
            { label: 'Asesmen Formatif' }
        ],
        content
    });
}

// =========================================================
// AKSI INTERAKTIF 3.2 FORMATIF KOKURIKULER
// =========================================================
function bukaTanggalFormatifKoku(programId) {
    const tgl = document.getElementById('kokufmt-tanggal')?.value || '';
    if (!tgl) {
        showToast('Pilih tanggal observasi terlebih dahulu.', 'warning');
        return;
    }
    const target = `/guru/kokurikuler/formatif?program=${programId}&tanggal=${tgl}`;
    if (window.location.hash.replace(/^#/, '') === target) {
        renderKokurikulerFormatifPage({ program: programId, tanggal: tgl });
    } else {
        navigateTo(target);
    }
}

function pilihChecklistKokuFmt(siswaId, nilaiKlik, bentuk) {
    const rec = kokuFmtState.records[siswaId];
    if (!rec) return;

    const baru = rec.status === nilaiKlik ? '' : nilaiKlik;
    rec.status = baru;
    kokuFmtState.isSaved = false;

    const row = document.getElementById(`kokufmt-row-${siswaId}`);
    if (row) {
        row.querySelectorAll('.koku-chk-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.val === baru);
        });
    }

    perbaruiRingkasanFmtLive(bentuk);
    perbaruiIndikatorSimpanKokuFmt();
}

function ubahCatatanDimensiFmt(siswaId, dimId, val) {
    if (!kokuFmtState.records[siswaId]) return;
    kokuFmtState.records[siswaId].catatanPerDimensi[dimId] = val;
    if (kokuFmtState.isSaved) {
        kokuFmtState.isSaved = false;
        perbaruiIndikatorSimpanKokuFmt();
    }
}

function ubahCatatanUmumFmt(siswaId, val) {
    if (!kokuFmtState.records[siswaId]) return;
    kokuFmtState.records[siswaId].catatanUmum = val;
    if (kokuFmtState.isSaved) {
        kokuFmtState.isSaved = false;
        perbaruiIndikatorSimpanKokuFmt();
    }
}

function ubahAktivitasFmt(val) {
    kokuFmtState.aktivitasHariIni = val;
    if (kokuFmtState.isSaved) {
        kokuFmtState.isSaved = false;
        perbaruiIndikatorSimpanKokuFmt();
    }
}

function setelSemuaStatusFmt(labelPositif, bentuk) {
    Object.keys(kokuFmtState.records).forEach(siswaId => {
        kokuFmtState.records[siswaId].status = labelPositif;
        const row = document.getElementById(`kokufmt-row-${siswaId}`);
        if (row) {
            row.querySelectorAll('.koku-chk-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.val === labelPositif);
            });
        }
    });
    kokuFmtState.isSaved = false;
    perbaruiRingkasanFmtLive(bentuk);
    perbaruiIndikatorSimpanKokuFmt();
    showToast(`Seluruh siswa ditandai "${labelPositif}". Klik Simpan untuk menyimpan.`, 'info');
}

function simpanAsesmenFormatifKoku() {
    const s = kokuFmtState;
    const daftarSiswa = EduDB.get('siswa', []);
    const semuaFormatif = EduDB.get('kokurikuler_formatif', {});
    if (!semuaFormatif[s.programId]) semuaFormatif[s.programId] = {};

    const savedAt = new Date().toISOString();
    const recordsToSave = {};

    daftarSiswa.forEach(sw => {
        const rec = s.records[sw.id] || { status: '', catatanPerDimensi: {}, catatanUmum: '' };
        const cleanDim = {};
        Object.entries(rec.catatanPerDimensi || {}).forEach(([k, v]) => {
            if (v && v.trim()) cleanDim[k] = v.trim();
        });

        recordsToSave[sw.id] = {
            siswaId: sw.id,
            nama: sw.nama,
            status: rec.status || '',
            catatanPerDimensi: cleanDim,
            catatanUmum: (rec.catatanUmum || '').trim()
        };
    });

    semuaFormatif[s.programId][s.tanggal] = {
        tanggal: s.tanggal,
        aktivitas: (s.aktivitasHariIni || '').trim(),
        savedAt,
        records: recordsToSave
    };

    EduDB.set('kokurikuler_formatif', semuaFormatif);

    // Otomatis ubah status program dari 'Direncanakan' menjadi 'Berjalan'
    const semuaProgram = EduDB.get('kokurikuler_program', []);
    const pIdx = semuaProgram.findIndex(p => p.id === s.programId);
    if (pIdx !== -1 && semuaProgram[pIdx].status === 'Direncanakan') {
        semuaProgram[pIdx].status = 'Berjalan';
        EduDB.set('kokurikuler_program', semuaProgram);
    }

    s.isSaved = true;
    s.savedAt = savedAt;
    showToast(`✓ Asesmen formatif tersimpan (${formatTanggalIndo(s.tanggal)})`, 'success');
    renderKokurikulerFormatifPage({ program: s.programId, tanggal: s.tanggal });
}

function hapusSesiFormatifKoku(programId, tanggal) {
    if (!confirm(`Hapus catatan observasi formatif tanggal ${formatTanggalIndo(tanggal)}?`)) return;
    const semuaFormatif = EduDB.get('kokurikuler_formatif', {});
    if (semuaFormatif[programId] && semuaFormatif[programId][tanggal]) {
        delete semuaFormatif[programId][tanggal];
        EduDB.set('kokurikuler_formatif', semuaFormatif);
        showToast(`Catatan formatif tanggal ${tanggal} berhasil dihapus.`, 'info');
        renderKokurikulerFormatifPage({ program: programId, tanggal: getTodayDateString() });
    }
}

// Modal Detail Jurnal 7KAIH Siswa (Dipantau Guru)
function bukaModalJurnalSiswa(programId, siswaId) {
    const semuaProgram = EduDB.get('kokurikuler_program', []);
    const program = semuaProgram.find(p => p.id === programId);
    const siswa = EduDB.get('siswa', []).find(s => s.id === siswaId);
    if (!program || !siswa) return;

    const jrn = hitungRingkasanJurnal7KaihSiswa(program, siswaId);
    const fokusList = (program.kebiasaan7KAIH && program.kebiasaan7KAIH.length > 0)
        ? program.kebiasaan7KAIH
        : TUJUH_KAIH_LIST;

    const rowsHTML = jrn.tanggalList.length === 0
        ? `<tr><td colspan="3" class="table-empty">Siswa belum mengisi jurnal kebiasaan.</td></tr>`
        : jrn.tanggalList.map(tgl => {
            const ent = jrn.dataSiswa[tgl];
            const chips = fokusList.map(kb => {
                const done = Boolean(ent.kebiasaan && ent.kebiasaan[kb]);
                return `<span class="mini-pill ${done ? 'st-hadir' : 'dpl-kosong'}">${done ? '✓' : '—'} ${escapeHtml(kb)}</span>`;
            }).join('');

            return `
                <tr>
                    <td><strong>${formatTanggalIndo(tgl)}</strong></td>
                    <td><div class="mini-rekap-pills">${chips}</div></td>
                    <td>${escapeHtml(ent.refleksi || '-')}</td>
                </tr>
            `;
        }).join('');

    const root = document.getElementById('koku-jurnal-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalJurnalSiswa()">
            <div class="modal-box modal-box-lg" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">JURNAL 7KAIH SISWA</span>
                        <h3>${escapeHtml(siswa.nama)}</h3>
                        <p>${escapeHtml(program.tema)} • ${jrn.jumlahHari} hari tercatat (${jrn.persenKonsisten}% konsisten)</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalJurnalSiswa()">✕</button>
                </div>

                <div class="table-responsive" style="max-height: 360px; overflow-y: auto;">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width: 175px;">Tanggal</th>
                                <th>Kebiasaan Dilaksanakan</th>
                                <th>Refleksi Siswa</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHTML}
                        </tbody>
                    </table>
                </div>

                <div class="modal-actions">
                    <button type="button" class="btn btn-primary" onclick="tutupModalJurnalSiswa()">Tutup</button>
                </div>
            </div>
        </div>
    `;
}

function tutupModalJurnalSiswa() {
    const root = document.getElementById('koku-jurnal-modal-root');
    if (root) root.innerHTML = '';
}

// =========================================================
// JURNAL 7KAIH INTERAKTIF DI PORTAL SISWA
// (Dipanggil otomatis di dalam renderSiswaDashboard)
// =========================================================
let siswaJurnalTanggalMap = {};

function buatSectionJurnal7KaihSiswa(siswaAktif) {
    if (!siswaAktif) return '';
    const semuaProgram = EduDB.get('kokurikuler_program', []);
    const program7Kaih = semuaProgram.filter(p => p.bentuk === 'g7kaih');

    if (program7Kaih.length === 0) return '';

    const cardsHTML = program7Kaih.map(prog => {
        const tglAktif = siswaJurnalTanggalMap[prog.id] || getTodayDateString();
        const jrn = hitungRingkasanJurnal7KaihSiswa(prog, siswaAktif.id);
        const entriHariIni = jrn.dataSiswa[tglAktif] || { kebiasaan: {}, refleksi: '' };
        const fokusList = (prog.kebiasaan7KAIH && prog.kebiasaan7KAIH.length > 0)
            ? prog.kebiasaan7KAIH
            : TUJUH_KAIH_LIST;

        const checklistHTML = fokusList.map((kb, idx) => {
            const checked = Boolean(entriHariIni.kebiasaan && entriHariIni.kebiasaan[kb]);
            return `
                <label class="jurnal-habit-item ${checked ? 'is-checked' : ''}">
                    <input type="checkbox"
                        name="jurnal-kb-${prog.id}"
                        value="${escapeHtml(kb)}"
                        ${checked ? 'checked' : ''}
                        onchange="this.closest('.jurnal-habit-item').classList.toggle('is-checked', this.checked)">
                    <span class="jurnal-habit-box">${checked ? '✓' : ''}</span>
                    <span>${idx + 1}. ${escapeHtml(kb)}</span>
                </label>
            `;
        }).join('');

        return `
            <article class="jurnal-7kaih-card">
                <div class="jurnal-card-top">
                    <div>
                        <span class="koku-bentuk-pill koku-badge-7kaih">Gerakan 7KAIH • Semester ${prog.semester}</span>
                        <h3>${escapeHtml(prog.tema)}</h3>
                        <p>Tercatat <strong>${jrn.jumlahHari} hari</strong> • Tingkat konsistensi: <strong>${jrn.persenKonsisten}%</strong></p>
                    </div>

                    <div class="jurnal-date-box">
                        <label for="jurnal-tgl-${prog.id}">Tanggal Jurnal</label>
                        <input type="date" id="jurnal-tgl-${prog.id}" class="form-control"
                            value="${tglAktif}"
                            onchange="gantiTanggalJurnalSiswa('${prog.id}', this.value)">
                    </div>
                </div>

                <div class="coverage-bar-track" style="margin-bottom: 14px;">
                    <div class="coverage-bar-fill" style="width: ${jrn.persenKonsisten}%;"></div>
                </div>

                <div class="jurnal-habits-grid">
                    ${checklistHTML}
                </div>

                <div class="form-group" style="margin-top: 12px; margin-bottom: 12px;">
                    <label for="jurnal-ref-${prog.id}">Refleksi Singkat Hari Ini (${formatTanggalIndo(tglAktif)})</label>
                    <input type="text" id="jurnal-ref-${prog.id}" class="form-control"
                        placeholder="Ceritakan kebiasaan baik yang kamu lakukan hari ini..."
                        value="${escapeHtml(entriHariIni.refleksi || '')}">
                </div>

                <div class="jurnal-card-foot">
                    <span class="siswa-cell-sub">
                        ${jrn.dataSiswa[tglAktif] ? '✓ Jurnal tanggal ini sudah tersimpan' : 'Belum diisi untuk tanggal ini'}
                    </span>
                    <button type="button" class="btn btn-primary" onclick="simpanJurnal7KaihSiswa('${prog.id}', '${siswaAktif.id}')">
                        ✓ Simpan Jurnal Kebiasaan
                    </button>
                </div>
            </article>
        `;
    }).join('');

    return `
        <section class="panel-card">
            <div class="panel-header">
                <h2>Jurnal 7 Kebiasaan Anak Indonesia Hebat (Kokurikuler)</h2>
                <p>Centang kebiasaan baik yang sudah kamu lakukan setiap hari. Catatan ini langsung terpantau oleh guru kelasmu.</p>
            </div>
            <div class="jurnal-7kaih-stack">
                ${cardsHTML}
            </div>
        </section>
    `;
}

function gantiTanggalJurnalSiswa(programId, tglBaru) {
    if (!tglBaru) return;
    siswaJurnalTanggalMap[programId] = tglBaru;
    if (typeof renderSiswaDashboard === 'function') {
        renderSiswaDashboard();
    }
}

function simpanJurnal7KaihSiswa(programId, siswaId) {
    const tgl = document.getElementById(`jurnal-tgl-${programId}`)?.value || getTodayDateString();
    const refleksi = (document.getElementById(`jurnal-ref-${programId}`)?.value || '').trim();
    const checkboxes = document.querySelectorAll(`input[name="jurnal-kb-${programId}"]`);

    const kebiasaanObj = {};
    checkboxes.forEach(cb => {
        kebiasaanObj[cb.value] = cb.checked;
    });

    const semuaJurnal = EduDB.get('kokurikuler_jurnal_7kaih', {});
    if (!semuaJurnal[programId]) semuaJurnal[programId] = {};
    if (!semuaJurnal[programId][siswaId]) semuaJurnal[programId][siswaId] = {};

    semuaJurnal[programId][siswaId][tgl] = {
        kebiasaan: kebiasaanObj,
        refleksi,
        updatedAt: new Date().toISOString()
    };

    EduDB.set('kokurikuler_jurnal_7kaih', semuaJurnal);
    siswaJurnalTanggalMap[programId] = tgl;
    showToast(`✓ Jurnal kebiasaan (${formatTanggalIndo(tgl)}) berhasil disimpan!`, 'success');

    if (typeof renderSiswaDashboard === 'function') {
        renderSiswaDashboard();
    }
}