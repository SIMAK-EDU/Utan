/* =========================================================
   TAHAP 18: MODUL 4.2 PRESENSI & JURNAL LATIHAN
   + 4.3 PENILAIAN & UJI KECAKAPAN EKSKUL (SKU/SKK & ADAPTIF)
   ========================================================= */

const EKSKUL_STATUS_HADIR = [
    { kode: 'Hadir', cls: 'st-hadir' },
    { kode: 'Sakit', cls: 'st-sakit' },
    { kode: 'Izin',  cls: 'st-izin' },
    { kode: 'Alpa',  cls: 'st-alpa' }
];

// Skala 1–4 / Predikat A–D (Seragam untuk semua cabang ekskul)
const EKSKUL_SKALA_LIST = [
    { nilai: 4, kode: 'A', label: 'Sangat Baik', cls: 'ks-sb' },
    { nilai: 3, kode: 'B', label: 'Baik',        cls: 'ks-b' },
    { nilai: 2, kode: 'C', label: 'Cukup',       cls: 'ks-c' },
    { nilai: 1, kode: 'D', label: 'Kurang',      cls: 'ks-k' }
];

const EKSKUL_SKALA_BY_NILAI = {
    4: EKSKUL_SKALA_LIST[0],
    3: EKSKUL_SKALA_LIST[1],
    2: EKSKUL_SKALA_LIST[2],
    1: EKSKUL_SKALA_LIST[3]
};

// Tingkatan SKU & Saran SKK/TKK Khusus Kategori Kepramukaan
const SKU_PRAMUKA_TINGKATAN = {
    Siaga: ['Belum Tuntas', 'Siaga Mula', 'Siaga Bantu', 'Siaga Tata'],
    Penggalang: ['Belum Tuntas', 'Penggalang Ramu', 'Penggalang Rakit', 'Penggalang Terap']
};

const SKK_PRAMUKA_POPULER = [
    'P3K',
    'Berkemah',
    'Menabung',
    'Pengatur Ruangan',
    'Juru Masak',
    'Pengamat',
    'Gerak Jalan',
    'Juru Kebun',
    'Pengaman Kampung',
    'Penjahit'
];

// =========================================================
// FUNGSI KALKULASI BERSAMA (DIPAKAI DI 4.2, 4.3 & 4.4 RAPOR)
// =========================================================

// Menghitung rekap kehadiran latihan siswa pada 1 ekskul + rekomendasi skor (1–4)
function hitungRekapKehadiranEkskul(ekskulId, siswaId) {
    const semuaPresensi = EduDB.get('ekskul_presensi', {});
    const arsipEk = semuaPresensi[ekskulId] || {};
    const tanggalList = Object.keys(arsipEk);

    const stat = { Hadir: 0, Sakit: 0, Izin: 0, Alpa: 0, totalSesi: 0, persen: null, rekomendasiSkor: null };

    tanggalList.forEach(tgl => {
        const sesi = arsipEk[tgl];
        const rec = sesi && sesi.records ? sesi.records[siswaId] : null;
        if (!rec || !rec.status) return;
        if (stat[rec.status] !== undefined) {
            stat[rec.status]++;
            stat.totalSesi++;
        }
    });

    if (stat.totalSesi > 0) {
        stat.persen = Math.round((stat.Hadir / stat.totalSesi) * 100);
        if (stat.persen >= 90) stat.rekomendasiSkor = 4;
        else if (stat.persen >= 75) stat.rekomendasiSkor = 3;
        else if (stat.persen >= 60) stat.rekomendasiSkor = 2;
        else stat.rekomendasiSkor = 1;
    }

    return stat;
}

// Menghitung rata-rata 4 pilar (3 Universal + Rata-rata Pilar Keterampilan Adaptif)
function hitungSkorAkhirEkskulSiswa(rec, jumlahIndikator) {
    if (!rec) {
        return { rataKeterampilan: null, rataSkor: null, predikatKode: '', predikatLabel: '', predikatCls: 'dpl-kosong', terisiPilar: 0 };
    }

    const univ = rec.universal || {};
    const ket = rec.keterampilan || {};

    // Rata-rata Pilar ke-4 (Indikator Keterampilan Adaptif)
    const skorKetList = [];
    for (let i = 0; i < jumlahIndikator; i++) {
        const v = Number(ket[i]);
        if (v >= 1 && v <= 4) skorKetList.push(v);
    }
    const rataKeterampilan = skorKetList.length > 0
        ? skorKetList.reduce((a, b) => a + b, 0) / skorKetList.length
        : null;

    // Gabungkan 3 Pilar Universal + Pilar Keterampilan
    const pilarVals = [];
    ['kehadiran', 'sikap', 'keaktifan'].forEach(k => {
        const v = Number(univ[k]);
        if (v >= 1 && v <= 4) pilarVals.push(v);
    });
    if (rataKeterampilan !== null) pilarVals.push(rataKeterampilan);

    if (pilarVals.length === 0) {
        return { rataKeterampilan: null, rataSkor: null, predikatKode: '', predikatLabel: '', predikatCls: 'dpl-kosong', terisiPilar: 0 };
    }

    const rataSkor = Number((pilarVals.reduce((a, b) => a + b, 0) / pilarVals.length).toFixed(2));
    let skala = EKSKUL_SKALA_BY_NILAI[1];
    if (rataSkor >= 3.5) skala = EKSKUL_SKALA_BY_NILAI[4];
    else if (rataSkor >= 2.5) skala = EKSKUL_SKALA_BY_NILAI[3];
    else if (rataSkor >= 1.5) skala = EKSKUL_SKALA_BY_NILAI[2];

    return {
        rataKeterampilan: rataKeterampilan !== null ? Number(rataKeterampilan.toFixed(2)) : null,
        rataSkor,
        predikatKode: skala.kode,
        predikatLabel: skala.label,
        predikatCls: skala.cls,
        terisiPilar: pilarVals.length
    };
}

// =========================================================
// HALAMAN 4.2 PRESENSI & JURNAL LATIHAN
// (#/guru/ekstrakurikuler/presensi)
// =========================================================
let ekPresState = null;

function renderEkskulPresensiPage(params = {}) {
    const daftarEkskul = EduDB.get('ekskul', []);

    if (daftarEkskul.length === 0) {
        renderGuruLayout({
            title: '4.2 Presensi & Jurnal Latihan',
            subtitle: 'Pencatatan kehadiran latihan ekstrakurikuler per tanggal.',
            backUrl: '/guru/ekstrakurikuler',
            backLabel: 'Kembali ke Ekstrakurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Ekstrakurikuler', url: '/guru/ekstrakurikuler' },
                { label: 'Presensi Latihan' }
            ],
            content: `
                <section class="empty-page-card">
                    <div class="empty-icon">⛺</div>
                    <h2>Belum Ada Cabang Ekstrakurikuler</h2>
                    <p>Tambahkan kegiatan ekstrakurikuler terlebih dahulu di menu <strong>1.3 Ekstrakurikuler</strong>.</p>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/data-kelas/ekstrakurikuler')">
                        Buka 1.3 Ekstrakurikuler →
                    </button>
                </section>
            `
        });
        return;
    }

    const ekskulAktif = daftarEkskul.find(e => e.id === params.ekskul) || daftarEkskul[0];
    const peserta = getPesertaAktifEkskul(ekskulAktif.id);
    const tanggalAktif = (params.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(params.tanggal))
        ? params.tanggal
        : getTodayDateString();

    const semuaPresensi = EduDB.get('ekskul_presensi', {});
    const arsipEk = semuaPresensi[ekskulAktif.id] || {};
    const sesiSaved = arsipEk[tanggalAktif] || null;

    const recordsMap = {};
    peserta.forEach(sw => {
        const ex = sesiSaved && sesiSaved.records ? sesiSaved.records[sw.id] : null;
        recordsMap[sw.id] = {
            status: ex ? (ex.status || 'Hadir') : 'Hadir',
            catatan: ex ? (ex.catatan || '') : ''
        };
    });

    ekPresState = {
        ekskulId: ekskulAktif.id,
        tanggal: tanggalAktif,
        materi: sesiSaved ? (sesiSaved.materi || '') : '',
        records: recordsMap,
        isSaved: Boolean(sesiSaved),
        savedAt: sesiSaved ? sesiSaved.savedAt : null
    };

    renderEkskulPresensiUI(ekskulAktif, daftarEkskul, peserta, arsipEk);
}

function hitungRingkasanPresensiEk() {
    const stat = { Hadir: 0, Sakit: 0, Izin: 0, Alpa: 0 };
    Object.values(ekPresState.records || {}).forEach(r => {
        if (stat[r.status] !== undefined) stat[r.status]++;
    });
    return stat;
}

function buatMarkupStatusSimpanEkPres() {
    if (ekPresState.isSaved) {
        const jam = formatJamSimpan(ekPresState.savedAt);
        return `
            <div class="saved-check-badge">
                <span class="check-circle">✓</span>
                <div>
                    <strong>Presensi latihan tersimpan</strong>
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

function perbaruiIndikatorSimpanEkPres() {
    const html = buatMarkupStatusSimpanEkPres();
    const t = document.getElementById('ekpres-saved-top');
    const b = document.getElementById('ekpres-saved-bot');
    if (t) t.innerHTML = html;
    if (b) b.innerHTML = html;
}

function perbaruiCounterPresensiEkLive() {
    const st = hitungRingkasanPresensiEk();
    ['Hadir', 'Sakit', 'Izin', 'Alpa'].forEach(k => {
        const el = document.getElementById(`ekpres-cnt-${k}`);
        if (el) el.textContent = st[k];
    });
}

function renderEkskulPresensiUI(ekskul, daftarEkskul, peserta, arsipEk) {
    const s = ekPresState;
    const cfgEk = getOrInitEkskulConfig(ekskul);
    const katInfo = EKSKUL_KATEGORI_TEMPLAT[cfgEk.kategori] || EKSKUL_KATEGORI_TEMPLAT.kustom;
    const daftarTanggalArsip = Object.keys(arsipEk).sort((a, b) => b.localeCompare(a));

    const riwayatHTML = daftarTanggalArsip.length === 0
        ? `<span class="field-hint">Belum ada riwayat pertemuan latihan yang tersimpan untuk ${escapeHtml(ekskul.nama)}.</span>`
        : daftarTanggalArsip.map(tgl => {
            const isCurrent = tgl === s.tanggal;
            const mat = arsipEk[tgl]?.materi ? ` — ${arsipEk[tgl].materi.slice(0, 24)}${arsipEk[tgl].materi.length > 24 ? '…' : ''}` : '';
            return `
                <div class="koku-history-pill ${isCurrent ? 'active' : ''}">
                    <button type="button" class="koku-hist-link"
                        onclick="navigateTo('/guru/ekstrakurikuler/presensi?ekskul=${ekskul.id}&tanggal=${tgl}')">
                        📅 ${formatTanggalIndo(tgl)}${escapeHtml(mat)}
                    </button>
                    <button type="button" class="koku-hist-del" title="Hapus presensi latihan ini"
                        onclick="hapusPresensiEkskul('${ekskul.id}', '${tgl}')">✕</button>
                </div>
            `;
        }).join('');

    let bodyPresensiHTML = '';

    if (peserta.length === 0) {
        bodyPresensiHTML = `
            <section class="empty-page-card">
                <div class="empty-icon">👥</div>
                <h2>Belum Ada Anggota Terdaftar di ${escapeHtml(ekskul.nama)}</h2>
                <p>Pilih siswa yang mengikuti <strong>${escapeHtml(ekskul.nama)}</strong> terlebih dahulu pada menu <strong>4.1 Peserta & Konfigurasi</strong>.</p>
                <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/ekstrakurikuler/peserta?ekskul=${ekskul.id}')">
                    Atur Anggota di 4.1 →
                </button>
            </section>
        `;
    } else {
        const stat = hitungRingkasanPresensiEk();

        const rowsHTML = peserta.map((sw, idx) => {
            const rec = s.records[sw.id];
            const rekapSiswa = hitungRekapKehadiranEkskul(ekskul.id, sw.id);

            return `
                <tr id="ekpres-row-${sw.id}">
                    <td class="col-center">${idx + 1}</td>
                    <td>
                        <div class="siswa-cell-name">${escapeHtml(sw.nama)}</div>
                        <div class="siswa-cell-sub">
                            NISN: ${escapeHtml(sw.nisn || '-')}
                            ${rekapSiswa.totalSesi > 0 ? ` • Akumulasi: <strong>${rekapSiswa.persen}%</strong> (${rekapSiswa.Hadir}/${rekapSiswa.totalSesi})` : ''}
                        </div>
                    </td>
                    <td>
                        <div class="status-btn-group">
                            ${EKSKUL_STATUS_HADIR.map(st => `
                                <button type="button"
                                    class="status-btn ${st.cls} ${rec.status === st.kode ? 'active' : ''}"
                                    data-status="${st.kode}"
                                    onclick="pilihStatusPresensiEk('${sw.id}', '${st.kode}')">
                                    <span class="status-dot"></span>${st.kode}
                                </button>
                            `).join('')}
                        </div>
                    </td>
                    <td>
                        <input type="text"
                            class="form-control input-catatan-sm"
                            placeholder="Catatan atribut / keterangan..."
                            value="${escapeHtml(rec.catatan || '')}"
                            oninput="ubahCatatanPresensiEk('${sw.id}', this.value)">
                    </td>
                </tr>
            `;
        }).join('');

        bodyPresensiHTML = `
            <section class="presensi-summary-grid">
                <div class="summary-card st-hadir"><span>Hadir</span><strong id="ekpres-cnt-Hadir">${stat.Hadir}</strong></div>
                <div class="summary-card st-sakit"><span>Sakit</span><strong id="ekpres-cnt-Sakit">${stat.Sakit}</strong></div>
                <div class="summary-card st-izin"><span>Izin</span><strong id="ekpres-cnt-Izin">${stat.Izin}</strong></div>
                <div class="summary-card st-alpa"><span>Alpa</span><strong id="ekpres-cnt-Alpa">${stat.Alpa}</strong></div>
            </section>

            <section class="panel-card">
                <div class="panel-header panel-header-flex">
                    <div>
                        <h2>Daftar Hadir Latihan — ${formatTanggalIndo(s.tanggal)}</h2>
                        <p>Total <strong>${peserta.length} anggota</strong> terdaftar. Akumulasi kehadiran otomatis dikonversi menjadi rekomendasi skor di <strong>4.3 Penilaian</strong>.</p>
                    </div>
                    <div id="ekpres-saved-top">
                        ${buatMarkupStatusSimpanEkPres()}
                    </div>
                </div>

                <div class="koku-activity-bar">
                    <div class="form-group" style="flex: 1; margin-bottom: 0;">
                        <label for="ekpres-materi">Jurnal / Materi Latihan Hari Ini *</label>
                        <input type="text" id="ekpres-materi" class="form-control"
                            placeholder="${cfgEk.kategori === 'pramuka'
                                ? 'Contoh: Latihan simpul pangkal & uji SKU nomor 5'
                                : 'Contoh: Latihan teknik dasar & praktik lapangan'}"
                            value="${escapeHtml(s.materi)}"
                            oninput="ubahMateriPresensiEk(this.value)">
                    </div>

                    <div class="action-group" style="align-self: flex-end;">
                        <button type="button" class="btn btn-secondary" onclick="setelSemuaHadirEk()">
                            Setel Semua Hadir
                        </button>
                        <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/ekstrakurikuler/penilaian?ekskul=${ekskul.id}')">
                            Lanjut 4.3 Penilaian →
                        </button>
                    </div>
                </div>

                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width: 48px;" class="col-center">No</th>
                                <th style="min-width: 195px;">Nama Anggota</th>
                                <th style="min-width: 280px;">Status Kehadiran</th>
                                <th style="min-width: 210px;">Catatan Pembina</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHTML}
                        </tbody>
                    </table>
                </div>

                <div class="presensi-save-bar">
                    <div id="ekpres-saved-bot">
                        ${buatMarkupStatusSimpanEkPres()}
                    </div>
                    <button type="button" class="btn btn-primary btn-save-presensi" onclick="simpanPresensiEkskul()">
                        ✓ Simpan Presensi & Jurnal Latihan
                    </button>
                </div>
            </section>
        `;
    }

    const content = `
        <!-- PANEL PEMILIH EKSKUL & TANGGAL LATIHAN (TERMASUK MASA LAMPAU) -->
        <section class="panel-card rekap-filter-card">
            <div class="form-grid-4">
                <div class="form-group span-2" style="margin-bottom: 0;">
                    <label for="ekpres-select-ek">Pilih Cabang Ekstrakurikuler</label>
                    <select id="ekpres-select-ek" class="form-control"
                        onchange="navigateTo('/guru/ekstrakurikuler/presensi?ekskul=' + this.value + '&tanggal=${s.tanggal}')">
                        ${daftarEkskul.map(e => `
                            <option value="${e.id}" ${e.id === ekskul.id ? 'selected' : ''}>
                                ${escapeHtml(e.nama)} (${escapeHtml(e.hari || '-')})
                            </option>
                        `).join('')}
                    </select>
                </div>

                <div class="form-group" style="margin-bottom: 0;">
                    <label for="ekpres-tanggal">Tanggal Latihan</label>
                    <input type="date" id="ekpres-tanggal" class="form-control" value="${s.tanggal}">
                </div>

                <div class="form-group" style="margin-bottom: 0; display:flex; align-items:flex-end;">
                    <button type="button" class="btn btn-primary btn-full" onclick="bukaTanggalPresensiEk('${ekskul.id}')">
                        Buka Tanggal Ini
                    </button>
                </div>
            </div>

            <div class="koku-fmt-program-meta">
                <span class="koku-bentuk-pill ${katInfo.badgeClass}">${katInfo.label}</span>
                <span class="day-badge">${escapeHtml(ekskul.hari || '-')} • ${escapeHtml(ekskul.jamMulai || '')}–${escapeHtml(ekskul.jamSelesai || '')}</span>
                ${ekskul.pembina ? `<span class="bentuk-chip">Pembina: ${escapeHtml(ekskul.pembina)}</span>` : ''}
                ${ekskul.lokasi ? `<span class="siswa-cell-sub">📍 ${escapeHtml(ekskul.lokasi)}</span>` : ''}
            </div>

            <div class="koku-history-strip">
                <span class="koku-meta-label" style="margin-bottom: 6px;">Riwayat Pertemuan Latihan Tersimpan (${daftarTanggalArsip.length} Pertemuan):</span>
                <div class="koku-history-list">
                    ${riwayatHTML}
                </div>
            </div>
        </section>

        ${bodyPresensiHTML}
    `;

    renderGuruLayout({
        title: '4.2 Presensi & Jurnal Latihan',
        subtitle: `Kehadiran anggota & catatan latihan ${ekskul.nama} — ${formatTanggalIndo(s.tanggal)}.`,
        backUrl: '/guru/ekstrakurikuler',
        backLabel: 'Kembali ke Ekstrakurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Ekstrakurikuler', url: '/guru/ekstrakurikuler' },
            { label: 'Presensi Latihan' }
        ],
        content
    });
}

// Aksi Interaktif 4.2 Presensi Latihan
function bukaTanggalPresensiEk(ekskulId) {
    const tgl = document.getElementById('ekpres-tanggal')?.value || '';
    if (!tgl) {
        showToast('Pilih tanggal latihan terlebih dahulu.', 'warning');
        return;
    }
    const target = `/guru/ekstrakurikuler/presensi?ekskul=${ekskulId}&tanggal=${tgl}`;
    if (window.location.hash.replace(/^#/, '') === target) {
        renderEkskulPresensiPage({ ekskul: ekskulId, tanggal: tgl });
    } else {
        navigateTo(target);
    }
}

function pilihStatusPresensiEk(siswaId, statusBaru) {
    if (!ekPresState.records[siswaId]) return;
    ekPresState.records[siswaId].status = statusBaru;
    ekPresState.isSaved = false;

    const row = document.getElementById(`ekpres-row-${siswaId}`);
    if (row) {
        row.querySelectorAll('.status-btn').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.status === statusBaru);
        });
    }

    perbaruiCounterPresensiEkLive();
    perbaruiIndikatorSimpanEkPres();
}

function ubahCatatanPresensiEk(siswaId, val) {
    if (!ekPresState.records[siswaId]) return;
    ekPresState.records[siswaId].catatan = val;
    if (ekPresState.isSaved) {
        ekPresState.isSaved = false;
        perbaruiIndikatorSimpanEkPres();
    }
}

function ubahMateriPresensiEk(val) {
    ekPresState.materi = val;
    if (ekPresState.isSaved) {
        ekPresState.isSaved = false;
        perbaruiIndikatorSimpanEkPres();
    }
}

function setelSemuaHadirEk() {
    Object.keys(ekPresState.records).forEach(swId => {
        ekPresState.records[swId].status = 'Hadir';
        const row = document.getElementById(`ekpres-row-${swId}`);
        if (row) {
            row.querySelectorAll('.status-btn').forEach(btn => {
                btn.classList.toggle('active', btn.dataset.status === 'Hadir');
            });
        }
    });
    ekPresState.isSaved = false;
    perbaruiCounterPresensiEkLive();
    perbaruiIndikatorSimpanEkPres();
    showToast('Seluruh anggota disetel Hadir. Klik Simpan untuk menyimpan.', 'info');
}

function simpanPresensiEkskul() {
    const s = ekPresState;
    const peserta = getPesertaAktifEkskul(s.ekskulId);
    if (peserta.length === 0) return;

    const semuaPresensi = EduDB.get('ekskul_presensi', {});
    if (!semuaPresensi[s.ekskulId]) semuaPresensi[s.ekskulId] = {};

    const savedAt = new Date().toISOString();
    const recordsToSave = {};

    peserta.forEach(sw => {
        const rec = s.records[sw.id] || { status: 'Hadir', catatan: '' };
        recordsToSave[sw.id] = {
            siswaId: sw.id,
            nama: sw.nama,
            status: rec.status || 'Hadir',
            catatan: (rec.catatan || '').trim()
        };
    });

    semuaPresensi[s.ekskulId][s.tanggal] = {
        tanggal: s.tanggal,
        materi: (s.materi || '').trim() || 'Latihan Rutin Ekstrakurikuler',
        savedAt,
        records: recordsToSave
    };

    EduDB.set('ekskul_presensi', semuaPresensi);
    s.isSaved = true;
    s.savedAt = savedAt;

    showToast(`✓ Presensi latihan tersimpan (${formatTanggalIndo(s.tanggal)})`, 'success');
    renderEkskulPresensiPage({ ekskul: s.ekskulId, tanggal: s.tanggal });
}

function hapusPresensiEkskul(ekskulId, tanggal) {
    if (!confirm(`Hapus catatan presensi latihan tanggal ${formatTanggalIndo(tanggal)}?`)) return;
    const semuaPresensi = EduDB.get('ekskul_presensi', {});
    if (semuaPresensi[ekskulId] && semuaPresensi[ekskulId][tanggal]) {
        delete semuaPresensi[ekskulId][tanggal];
        EduDB.set('ekskul_presensi', semuaPresensi);
        showToast(`Presensi latihan tanggal ${tanggal} berhasil dihapus.`, 'info');
        renderEkskulPresensiPage({ ekskul: ekskulId, tanggal: getTodayDateString() });
    }
}

// =========================================================
// HALAMAN 4.3 PENILAIAN & UJI KECAKAPAN EKSKUL
// (#/guru/ekstrakurikuler/penilaian)
// =========================================================
let ekNilaiState = null;

function renderEkskulPenilaianPage(params = {}) {
    const daftarEkskul = EduDB.get('ekskul', []);

    if (daftarEkskul.length === 0) {
        renderGuruLayout({
            title: '4.3 Penilaian & Uji Kecakapan Ekskul',
            subtitle: 'Penilaian 3 pilar universal, keterampilan adaptif, dan uji kecakapan (SKU/SKK).',
            backUrl: '/guru/ekstrakurikuler',
            backLabel: 'Kembali ke Ekstrakurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Ekstrakurikuler', url: '/guru/ekstrakurikuler' },
                { label: 'Penilaian Ekskul' }
            ],
            content: `
                <section class="empty-page-card">
                    <div class="empty-icon">🏅</div>
                    <h2>Belum Ada Cabang Ekstrakurikuler</h2>
                    <p>Tambahkan kegiatan ekstrakurikuler di <strong>1.3 Ekstrakurikuler</strong> terlebih dahulu.</p>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/data-kelas/ekstrakurikuler')">
                        Buka 1.3 Ekstrakurikuler →
                    </button>
                </section>
            `
        });
        return;
    }

    const ekskulAktif = daftarEkskul.find(e => e.id === params.ekskul) || daftarEkskul[0];
    const semesterAktif = params.semester === '2' ? '2' : '1';
    const peserta = getPesertaAktifEkskul(ekskulAktif.id);
    const cfgEk = getOrInitEkskulConfig(ekskulAktif);

    const semuaNilai = EduDB.get('ekskul_penilaian', {});
    const savedEk = semuaNilai[semesterAktif]?.[ekskulAktif.id] || null;
    const defaultSku = (SKU_PRAMUKA_TINGKATAN[cfgEk.golonganPramuka] || SKU_PRAMUKA_TINGKATAN.Penggalang)[0];

    const nilaiMap = {};
    peserta.forEach(sw => {
        const ex = savedEk && savedEk.nilaiSiswa ? savedEk.nilaiSiswa[sw.id] : null;
        nilaiMap[sw.id] = {
            universal: {
                kehadiran: ex?.universal?.kehadiran || null,
                sikap: ex?.universal?.sikap || null,
                keaktifan: ex?.universal?.keaktifan || null
            },
            keterampilan: ex && ex.keterampilan ? { ...ex.keterampilan } : {},
            sku: ex?.sku || defaultSku,
            skkList: Array.isArray(ex?.skkList) ? [...ex.skkList] : [],
            skkLain: ex?.skkLain || '',
            prestasi: ex?.prestasi || '',
            catatan: ex?.catatan || ''
        };
    });

    const activeSiswaId = (params.siswa && peserta.some(p => p.id === params.siswa))
        ? params.siswa
        : (peserta[0]?.id || null);

    ekNilaiState = {
        ekskulId: ekskulAktif.id,
        semester: semesterAktif,
        activeSiswaId,
        nilaiSiswa: nilaiMap,
        isSaved: Boolean(savedEk && savedEk.savedAt),
        savedAt: savedEk ? savedEk.savedAt : null
    };

    renderEkskulPenilaianUI(ekskulAktif, daftarEkskul, peserta, cfgEk);
}

function buatMarkupStatusSimpanEkNilai() {
    if (ekNilaiState.isSaved) {
        const jam = formatJamSimpan(ekNilaiState.savedAt);
        return `
            <div class="saved-check-badge">
                <span class="check-circle">✓</span>
                <div>
                    <strong>Penilaian ekskul tersimpan</strong>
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

function perbaruiIndikatorSimpanEkNilai() {
    const html = buatMarkupStatusSimpanEkNilai();
    const t = document.getElementById('eknilai-saved-top');
    const b = document.getElementById('eknilai-saved-bot');
    if (t) t.innerHTML = html;
    if (b) b.innerHTML = html;
}

function renderEkskulPenilaianUI(ekskul, daftarEkskul, peserta, cfgEk) {
    const s = ekNilaiState;
    const katInfo = EKSKUL_KATEGORI_TEMPLAT[cfgEk.kategori] || EKSKUL_KATEGORI_TEMPLAT.kustom;
    const isPramuka = cfgEk.kategori === 'pramuka';
    const jumlahInd = cfgEk.indikatorKeterampilan.length;

    let workspaceHTML = '';

    if (peserta.length === 0) {
        workspaceHTML = `
            <section class="empty-page-card">
                <div class="empty-icon">👥</div>
                <h2>Belum Ada Anggota Terdaftar di ${escapeHtml(ekskul.nama)}</h2>
                <p>Daftarkan anggota siswa terlebih dahulu pada <strong>4.1 Peserta & Konfigurasi</strong> sebelum memberi penilaian.</p>
                <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/ekstrakurikuler/peserta?ekskul=${ekskul.id}')">
                    Atur Anggota di 4.1 →
                </button>
            </section>
        `;
    } else {
        const siswaAktif = peserta.find(sw => sw.id === s.activeSiswaId) || peserta[0];
        s.activeSiswaId = siswaAktif.id;
        const recAktif = s.nilaiSiswa[siswaAktif.id];
        const kalkAktif = hitungSkorAkhirEkskulSiswa(recAktif, jumlahInd);
        const rekapHadirAktif = hitungRekapKehadiranEkskul(ekskul.id, siswaAktif.id);

        // Statistik kelas sebaran predikat A/B/C/D
        const statPred = { A: 0, B: 0, C: 0, D: 0 };
        peserta.forEach(sw => {
            const k = hitungSkorAkhirEkskulSiswa(s.nilaiSiswa[sw.id], jumlahInd);
            if (k.predikatKode && statPred[k.predikatKode] !== undefined) statPred[k.predikatKode]++;
        });

        // Daftar Anggota di Sidebar Kiri
        const sidebarListHTML = peserta.map((sw, idx) => {
            const k = hitungSkorAkhirEkskulSiswa(s.nilaiSiswa[sw.id], jumlahInd);
            const isCurrent = sw.id === siswaAktif.id;
            const h = hitungRekapKehadiranEkskul(ekskul.id, sw.id);

            return `
                <button type="button"
                    class="dpl-student-item ${isCurrent ? 'active' : ''}"
                    onclick="pilihSiswaNilaiEk('${sw.id}')">
                    <div class="dpl-stu-left">
                        <span class="dpl-stu-num">${idx + 1}</span>
                        <div>
                            <div class="dpl-stu-name">${escapeHtml(sw.nama)}</div>
                            <div class="dpl-stu-nisn">
                                ${h.totalSesi > 0 ? `Hadir ${h.persen}%` : `NISN: ${escapeHtml(sw.nisn || '-')}`}
                            </div>
                        </div>
                    </div>
                    <span id="ek-side-pred-${sw.id}" class="ek-side-badge ${k.predikatCls}">
                        ${k.predikatKode || '—'}
                    </span>
                </button>
            `;
        }).join('');

        // Baris 3 Pilar Universal
        const universalRowsHTML = EKSKUL_PILAR_UNIVERSAL.map((p, idx) => {
            const nilaiAktif = recAktif.universal[p.id];
            const isKehadiran = p.id === 'kehadiran';

            return `
                <div class="ek-rate-row" id="ek-univ-row-${p.id}">
                    <div class="ek-rate-info">
                        <div class="ek-rate-title">
                            <span class="dpl-sub-index">U${idx + 1}</span>
                            <strong>${p.nama}</strong>
                            ${isKehadiran && rekapHadirAktif.totalSesi > 0 ? `
                                <span class="ek-att-hint">
                                    Presensi 4.2: <strong>${rekapHadirAktif.persen}%</strong> (${rekapHadirAktif.Hadir}/${rekapHadirAktif.totalSesi} hadir) → Saran: <strong>${EKSKUL_SKALA_BY_NILAI[rekapHadirAktif.rekomendasiSkor].kode}</strong>
                                </span>
                            ` : ''}
                        </div>
                        <p>${p.desc}</p>
                    </div>

                    <div class="koku-scale-group">
                        ${EKSKUL_SKALA_LIST.map(sk => `
                            <button type="button"
                                class="koku-scale-btn ${sk.cls} ${nilaiAktif === sk.nilai ? 'active' : ''}"
                                data-nilai="${sk.nilai}"
                                title="${sk.label} (${sk.kode} / Skor ${sk.nilai})"
                                onclick="pilihSkorUniversalEk('${siswaAktif.id}', '${p.id}', ${sk.nilai})">
                                ${sk.kode}
                            </button>
                        `).join('')}
                    </div>
                </div>
            `;
        }).join('');

        // Baris Pilar 4: Indikator Keterampilan Adaptif
        const keterampilanRowsHTML = cfgEk.indikatorKeterampilan.map((teks, idx) => {
            const nilaiAktif = recAktif.keterampilan[idx];
            return `
                <div class="ek-rate-row" id="ek-ket-row-${idx}">
                    <div class="ek-rate-info">
                        <div class="ek-rate-title">
                            <span class="dpl-sub-index">K${idx + 1}</span>
                            <strong>${escapeHtml(teks)}</strong>
                        </div>
                    </div>

                    <div class="koku-scale-group">
                        ${EKSKUL_SKALA_LIST.map(sk => `
                            <button type="button"
                                class="koku-scale-btn ${sk.cls} ${nilaiAktif === sk.nilai ? 'active' : ''}"
                                data-nilai="${sk.nilai}"
                                title="${sk.label} (${sk.kode} / Skor ${sk.nilai})"
                                onclick="pilihSkorKeterampilanEk('${siswaAktif.id}', ${idx}, ${sk.nilai})">
                                ${sk.kode}
                            </button>
                        `).join('')}
                    </div>
                </div>
            `;
        }).join('');

        // Panel Khusus Kepramukaan (SKU & SKK/TKK)
        const opsiSku = SKU_PRAMUKA_TINGKATAN[cfgEk.golonganPramuka] || SKU_PRAMUKA_TINGKATAN.Penggalang;
        const pramukaPanelHTML = isPramuka ? `
            <div class="ek-pramuka-box" style="margin-top: 18px; margin-bottom: 18px;">
                <div style="margin-bottom: 12px;">
                    <span class="shortcut-tag" style="background:#fef3c7; color:#92400e;">UJI KECAKAPAN PRAMUKA (${cfgEk.golonganPramuka.toUpperCase()})</span>
                    <h3 style="margin-top: 4px;">Pelacak Kenaikan Tingkat SKU & Daftar SKK / TKK</h3>
                </div>

                <div class="form-group" style="margin-bottom: 12px;">
                    <label>Tingkat SKU (Syarat Kecakapan Umum) yang Tuntas:</label>
                    <div class="dpl-focus-bar">
                        ${opsiSku.map(tingkat => `
                            <button type="button"
                                class="ek-sku-btn ${recAktif.sku === tingkat ? 'active' : ''}"
                                onclick="pilihSkuPramuka('${siswaAktif.id}', '${escapeHtml(tingkat)}')">
                                ${recAktif.sku === tingkat ? '★ ' : ''}${escapeHtml(tingkat)}
                            </button>
                        `).join('')}
                    </div>
                </div>

                <div class="form-group" style="margin-bottom: 10px;">
                    <label>SKK / TKK (Syarat Kecakapan Khusus) yang Diraih (Klik untuk menandai):</label>
                    <div class="dpl-focus-bar">
                        ${SKK_PRAMUKA_POPULER.map(skk => {
                            const aktif = (recAktif.skkList || []).includes(skk);
                            return `
                                <button type="button"
                                    class="dpl-focus-chip ${aktif ? 'active' : ''}"
                                    onclick="toggleSkkPramuka('${siswaAktif.id}', '${escapeHtml(skk)}')">
                                    ${aktif ? '✓ ' : ''}${escapeHtml(skk)}
                                </button>
                            `;
                        }).join('')}
                    </div>
                </div>

                <div class="form-group" style="margin-bottom: 0;">
                    <label for="ek-skk-lain">SKK Lainnya / Catatan SPG Garuda (Opsional, pisahkan koma)</label>
                    <input type="text" id="ek-skk-lain" class="form-control"
                        placeholder="Contoh: Juru Isyarat, Pencinta Alam, atau Calon Pramuka Garuda"
                        value="${escapeHtml(recAktif.skkLain || '')}"
                        oninput="ubahFieldTeksNilaiEk('${siswaAktif.id}', 'skkLain', this.value)">
                </div>
            </div>
        ` : '';

        workspaceHTML = `
            <!-- Statistik Sebaran Predikat -->
            <section class="presensi-summary-grid">
                <div class="summary-card ks-sb"><span>Sangat Baik (A)</span><strong id="ek-stat-A">${statPred.A}</strong></div>
                <div class="summary-card ks-b"><span>Baik (B)</span><strong id="ek-stat-B">${statPred.B}</strong></div>
                <div class="summary-card ks-c"><span>Cukup (C)</span><strong id="ek-stat-C">${statPred.C}</strong></div>
                <div class="summary-card ks-k"><span>Kurang (D)</span><strong id="ek-stat-D">${statPred.D}</strong></div>
            </section>

            <!-- Bar Aksi Cepat Kelas -->
            <div class="dpl-mode-bar">
                <div class="action-group">
                    <button type="button" class="btn-sm btn-soft-success" onclick="terapkanKehadiranOtomatisSemua()">
                        ⚡ Isi Skor Kehadiran Otomatis dari 4.2 (Semua)
                    </button>
                    <button type="button" class="btn-sm btn-soft-primary" onclick="setelSemuaAnggotaBaikEk()">
                        Setel Semua Anggota: Baik (B)
                    </button>
                </div>
                <div id="eknilai-saved-top">
                    ${buatMarkupStatusSimpanEkNilai()}
                </div>
            </div>

            <!-- Split-View: Daftar Anggota Kiri + Lembar Penilaian Kanan -->
            <section class="dpl-split-layout">
                <aside class="panel-card dpl-sidebar-card">
                    <div class="dpl-sidebar-head">
                        <h3>Anggota (${peserta.length} Siswa)</h3>
                        <p>Klik nama untuk menilai.</p>
                    </div>
                    <div class="dpl-student-list">
                        ${sidebarListHTML}
                    </div>
                </aside>

                <div class="panel-card dpl-editor-card">
                    <div class="dpl-active-student-head">
                        <div>
                            <span class="shortcut-tag">${escapeHtml(ekskul.nama)} • SEMESTER ${s.semester}</span>
                            <h2>${escapeHtml(siswaAktif.nama)}</h2>
                            <p>
                                NISN: ${escapeHtml(siswaAktif.nisn || '-')}
                                ${rekapHadirAktif.totalSesi > 0
                                    ? ` • Kehadiran Latihan: <strong>${rekapHadirAktif.Hadir}/${rekapHadirAktif.totalSesi} (${rekapHadirAktif.persen}%)</strong>`
                                    : ' • Belum ada presensi latihan tercatat'}
                            </p>
                        </div>

                        <div class="ek-live-result-box" id="ek-live-score-card">
                            ${buatMarkupKartuSkorLiveEk(kalkAktif)}
                        </div>
                    </div>

                    <!-- Legenda Skala -->
                    <div class="legend-strip" style="padding-top: 0; border-top: none; margin-bottom: 14px;">
                        <span class="legend-title">Skala Nilai:</span>
                        <span class="legend-item ks-sb"><strong>A</strong> = Sangat Baik (4)</span>
                        <span class="legend-item ks-b"><strong>B</strong> = Baik (3)</span>
                        <span class="legend-item ks-c"><strong>C</strong> = Cukup (2)</span>
                        <span class="legend-item ks-k"><strong>D</strong> = Kurang (1)</span>
                    </div>

                    <!-- Bagian A: 3 Pilar Universal -->
                    <div class="ek-section-block">
                        <div class="ek-section-head">
                            <h3>A. 3 Pilar Universal (Kehadiran, Sikap, Keaktifan)</h3>
                        </div>
                        <div class="ek-rate-stack">
                            ${universalRowsHTML}
                        </div>
                    </div>

                    <!-- Bagian B: 1 Pilar Keterampilan Adaptif -->
                    <div class="ek-section-block">
                        <div class="ek-section-head">
                            <h3>B. Pilar Keterampilan Adaptif — ${escapeHtml(katInfo.label)}</h3>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="navigateTo('/guru/ekstrakurikuler/peserta?ekskul=${ekskul.id}')">
                                Edit Indikator di 4.1
                            </button>
                        </div>
                        <div class="ek-rate-stack">
                            ${keterampilanRowsHTML}
                        </div>
                    </div>

                    <!-- Bagian C (Khusus Pramuka): SKU & SKK -->
                    ${pramukaPanelHTML}

                    <!-- Bagian D: Prestasi / Pentas & Catatan Pembina -->
                    <div class="form-grid-2" style="margin-top: 16px;">
                        <div class="form-group" style="margin-bottom: 0;">
                            <label for="ek-prestasi-input">Catatan Prestasi / Pentas / Lomba (Opsional)</label>
                            <input type="text" id="ek-prestasi-input" class="form-control"
                                placeholder="Contoh: Tampil pada pentas seni sekolah / Juara 2 lomba tari"
                                value="${escapeHtml(recAktif.prestasi || '')}"
                                oninput="ubahFieldTeksNilaiEk('${siswaAktif.id}', 'prestasi', this.value)">
                        </div>
                        <div class="form-group" style="margin-bottom: 0;">
                            <label for="ek-catatan-input">Catatan Pembina (Opsional)</label>
                            <input type="text" id="ek-catatan-input" class="form-control"
                                placeholder="Contoh: Sangat antusias dan dapat menjadi contoh bagi teman regu"
                                value="${escapeHtml(recAktif.catatan || '')}"
                                oninput="ubahFieldTeksNilaiEk('${siswaAktif.id}', 'catatan', this.value)">
                        </div>
                    </div>

                    <div class="ek-editor-nav">
                        <button type="button" class="btn btn-secondary" onclick="pindahAnggotaEk(-1)">← Sebelumnya</button>
                        <button type="button" class="btn btn-secondary" onclick="pindahAnggotaEk(1)">Anggota Berikutnya →</button>
                    </div>
                </div>
            </section>

            <!-- Bar Simpan Bawah -->
            <section class="panel-card dpl-save-footer-card">
                <div class="presensi-save-bar" style="margin-top: 0; padding-top: 0; border-top: none;">
                    <div id="eknilai-saved-bot">
                        ${buatMarkupStatusSimpanEkNilai()}
                    </div>
                    <div class="action-group">
                        <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/ekstrakurikuler/rapor?semester=${s.semester}')">
                            Buka 4.4 Rapor Ekskul →
                        </button>
                        <button type="button" class="btn btn-primary btn-save-presensi" onclick="simpanPenilaianEkskul()">
                            ✓ Simpan Penilaian Ekskul
                        </button>
                    </div>
                </div>
            </section>
        `;
    }

    const content = `
        <!-- PANEL PEMILIH CABANG EKSKUL & SEMESTER -->
        <section class="panel-card rekap-filter-card">
            <div class="profil-toolbar">
                <div class="profil-select-group">
                    <div class="form-group" style="margin-bottom: 0; min-width: 240px;">
                        <label for="eknilai-select-ek">Pilih Cabang Ekstrakurikuler</label>
                        <select id="eknilai-select-ek" class="form-control"
                            onchange="navigateTo('/guru/ekstrakurikuler/penilaian?ekskul=' + this.value + '&semester=${s.semester}')">
                            ${daftarEkskul.map(e => `
                                <option value="${e.id}" ${e.id === ekskul.id ? 'selected' : ''}>${escapeHtml(e.nama)}</option>
                            `).join('')}
                        </select>
                    </div>

                    <div class="form-group" style="margin-bottom: 0; min-width: 185px;">
                        <label for="eknilai-select-sem">Semester Penilaian</label>
                        <select id="eknilai-select-sem" class="form-control"
                            onchange="navigateTo('/guru/ekstrakurikuler/penilaian?ekskul=${ekskul.id}&semester=' + this.value)">
                            <option value="1" ${s.semester === '1' ? 'selected' : ''}>Semester 1 (Ganjil)</option>
                            <option value="2" ${s.semester === '2' ? 'selected' : ''}>Semester 2 (Genap)</option>
                        </select>
                    </div>
                </div>

                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/ekstrakurikuler/presensi?ekskul=${ekskul.id}')">
                        ← 4.2 Presensi Latihan
                    </button>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/ekstrakurikuler/rapor?semester=${s.semester}')">
                        4.4 Rapor Ekskul →
                    </button>
                </div>
            </div>

            <div class="koku-fmt-program-meta">
                <span class="koku-bentuk-pill ${katInfo.badgeClass}">${katInfo.label}</span>
                <span class="ek-sifat-tag ${cfgEk.sifat === 'Wajib' ? 'sifat-wajib' : 'sifat-pilihan'}">${cfgEk.sifat}</span>
                ${isPramuka ? `<span class="day-badge">Golongan: ${cfgEk.golonganPramuka}</span>` : ''}
                <span class="siswa-cell-sub">${cfgEk.indikatorKeterampilan.length} indikator keterampilan aktif</span>
            </div>
        </section>

        ${workspaceHTML}
    `;

    renderGuruLayout({
        title: `4.3 Penilaian & Uji Kecakapan — ${ekskul.nama}`,
        subtitle: `Semester ${s.semester} • Nilai 3 pilar universal, keterampilan adaptif, dan uji kecakapan anggota.`,
        backUrl: '/guru/ekstrakurikuler',
        backLabel: 'Kembali ke Ekstrakurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Ekstrakurikuler', url: '/guru/ekstrakurikuler' },
            { label: 'Penilaian Ekskul' }
        ],
        content
    });
}

function buatMarkupKartuSkorLiveEk(kalk) {
    if (!kalk.predikatKode) {
        return `
            <div class="ek-live-pill dpl-kosong">
                <span>Predikat Akhir</span>
                <strong>Belum Dinilai</strong>
            </div>
        `;
    }
    return `
        <div class="ek-live-pill ${kalk.predikatCls}">
            <span>Skor ${kalk.rataSkor} / 4.00</span>
            <strong>${kalk.predikatLabel} (${kalk.predikatKode})</strong>
        </div>
    `;
}

function perbaruiLiveKalkulasiEk(siswaId) {
    const daftarEkskul = EduDB.get('ekskul', []);
    const ekskul = daftarEkskul.find(e => e.id === ekNilaiState.ekskulId);
    if (!ekskul) return;

    const cfgEk = getOrInitEkskulConfig(ekskul);
    const peserta = getPesertaAktifEkskul(ekskul.id);
    const jumlahInd = cfgEk.indikatorKeterampilan.length;

    // Update badge siswa aktif di kanan & sidebar kiri
    const kalk = hitungSkorAkhirEkskulSiswa(ekNilaiState.nilaiSiswa[siswaId], jumlahInd);
    const cardEl = document.getElementById('ek-live-score-card');
    if (cardEl && ekNilaiState.activeSiswaId === siswaId) {
        cardEl.innerHTML = buatMarkupKartuSkorLiveEk(kalk);
    }

    const sideBadge = document.getElementById(`ek-side-pred-${siswaId}`);
    if (sideBadge) {
        sideBadge.className = `ek-side-badge ${kalk.predikatCls}`;
        sideBadge.textContent = kalk.predikatKode || '—';
    }

    // Update statistik A/B/C/D kelas
    const statPred = { A: 0, B: 0, C: 0, D: 0 };
    peserta.forEach(sw => {
        const k = hitungSkorAkhirEkskulSiswa(ekNilaiState.nilaiSiswa[sw.id], jumlahInd);
        if (k.predikatKode && statPred[k.predikatKode] !== undefined) statPred[k.predikatKode]++;
    });
    ['A', 'B', 'C', 'D'].forEach(kode => {
        const el = document.getElementById(`ek-stat-${kode}`);
        if (el) el.textContent = statPred[kode];
    });
}

// Aksi Interaktif 4.3 Penilaian Ekskul
function renderUlangEkNilai() {
    const daftarEkskul = EduDB.get('ekskul', []);
    const ekskul = daftarEkskul.find(e => e.id === ekNilaiState.ekskulId);
    if (!ekskul) return;
    const peserta = getPesertaAktifEkskul(ekskul.id);
    const cfgEk = getOrInitEkskulConfig(ekskul);
    renderEkskulPenilaianUI(ekskul, daftarEkskul, peserta, cfgEk);
}

function pilihSiswaNilaiEk(siswaId) {
    ekNilaiState.activeSiswaId = siswaId;
    renderUlangEkNilai();
}

function pindahAnggotaEk(arah) {
    const peserta = getPesertaAktifEkskul(ekNilaiState.ekskulId);
    if (peserta.length === 0) return;
    const idx = peserta.findIndex(p => p.id === ekNilaiState.activeSiswaId);
    const nextIdx = (idx + arah + peserta.length) % peserta.length;
    ekNilaiState.activeSiswaId = peserta[nextIdx].id;
    renderUlangEkNilai();
}

function pilihSkorUniversalEk(siswaId, pilarId, nilaiKlik) {
    const rec = ekNilaiState.nilaiSiswa[siswaId];
    if (!rec) return;

    const baru = rec.universal[pilarId] === nilaiKlik ? null : nilaiKlik;
    rec.universal[pilarId] = baru;
    ekNilaiState.isSaved = false;

    const row = document.getElementById(`ek-univ-row-${pilarId}`);
    if (row) {
        row.querySelectorAll('.koku-scale-btn').forEach(btn => {
            btn.classList.toggle('active', Number(btn.dataset.nilai) === baru);
        });
    }

    perbaruiLiveKalkulasiEk(siswaId);
    perbaruiIndikatorSimpanEkNilai();
}

function pilihSkorKeterampilanEk(siswaId, indIdx, nilaiKlik) {
    const rec = ekNilaiState.nilaiSiswa[siswaId];
    if (!rec) return;

    const baru = rec.keterampilan[indIdx] === nilaiKlik ? null : nilaiKlik;
    if (baru) rec.keterampilan[indIdx] = baru;
    else delete rec.keterampilan[indIdx];

    ekNilaiState.isSaved = false;

    const row = document.getElementById(`ek-ket-row-${indIdx}`);
    if (row) {
        row.querySelectorAll('.koku-scale-btn').forEach(btn => {
            btn.classList.toggle('active', Number(btn.dataset.nilai) === baru);
        });
    }

    perbaruiLiveKalkulasiEk(siswaId);
    perbaruiIndikatorSimpanEkNilai();
}

function pilihSkuPramuka(siswaId, tingkat) {
    if (!ekNilaiState.nilaiSiswa[siswaId]) return;
    ekNilaiState.nilaiSiswa[siswaId].sku = tingkat;
    ekNilaiState.isSaved = false;
    renderUlangEkNilai();
}

function toggleSkkPramuka(siswaId, skk) {
    const rec = ekNilaiState.nilaiSiswa[siswaId];
    if (!rec) return;
    if (!Array.isArray(rec.skkList)) rec.skkList = [];

    const idx = rec.skkList.indexOf(skk);
    if (idx !== -1) rec.skkList.splice(idx, 1);
    else rec.skkList.push(skk);

    ekNilaiState.isSaved = false;
    renderUlangEkNilai();
}

function ubahFieldTeksNilaiEk(siswaId, field, val) {
    if (!ekNilaiState.nilaiSiswa[siswaId]) return;
    ekNilaiState.nilaiSiswa[siswaId][field] = val;
    if (ekNilaiState.isSaved) {
        ekNilaiState.isSaved = false;
        perbaruiIndikatorSimpanEkNilai();
    }
}

function terapkanKehadiranOtomatisSemua() {
    const peserta = getPesertaAktifEkskul(ekNilaiState.ekskulId);
    let jumlahTerisi = 0;

    peserta.forEach(sw => {
        const h = hitungRekapKehadiranEkskul(ekNilaiState.ekskulId, sw.id);
        if (h.rekomendasiSkor) {
            ekNilaiState.nilaiSiswa[sw.id].universal.kehadiran = h.rekomendasiSkor;
            jumlahTerisi++;
        }
    });

    if (jumlahTerisi === 0) {
        showToast('Belum ada data presensi latihan di 4.2 untuk ekstrakurikuler ini.', 'warning');
        return;
    }

    ekNilaiState.isSaved = false;
    showToast(`✓ Skor Kehadiran & Kedisiplinan otomatis diisi untuk ${jumlahTerisi} anggota berdasarkan 4.2 Presensi Latihan!`, 'success');
    renderUlangEkNilai();
}

function setelSemuaAnggotaBaikEk() {
    const daftarEkskul = EduDB.get('ekskul', []);
    const ekskul = daftarEkskul.find(e => e.id === ekNilaiState.ekskulId);
    if (!ekskul) return;

    const cfgEk = getOrInitEkskulConfig(ekskul);
    const peserta = getPesertaAktifEkskul(ekskul.id);

    peserta.forEach(sw => {
        const rec = ekNilaiState.nilaiSiswa[sw.id];
        rec.universal.kehadiran = rec.universal.kehadiran || 3;
        rec.universal.sikap = 3;
        rec.universal.keaktifan = 3;
        cfgEk.indikatorKeterampilan.forEach((_, idx) => {
            rec.keterampilan[idx] = 3;
        });
    });

    ekNilaiState.isSaved = false;
    showToast('Seluruh anggota disetel Baik (B). Sesuaikan nilai siswa yang A, C, atau D lalu klik Simpan.', 'info');
    renderUlangEkNilai();
}

function simpanPenilaianEkskul() {
    const s = ekNilaiState;
    const daftarEkskul = EduDB.get('ekskul', []);
    const ekskul = daftarEkskul.find(e => e.id === s.ekskulId);
    if (!ekskul) return;

    const cfgEk = getOrInitEkskulConfig(ekskul);
    const peserta = getPesertaAktifEkskul(ekskul.id);
    const jumlahInd = cfgEk.indikatorKeterampilan.length;

    const semuaNilai = EduDB.get('ekskul_penilaian', {});
    if (!semuaNilai[s.semester]) semuaNilai[s.semester] = {};

    const savedAt = new Date().toISOString();
    const nilaiToSave = {};
    let adaYangDinilai = false;

    peserta.forEach(sw => {
        const rec = s.nilaiSiswa[sw.id];
        const kalk = hitungSkorAkhirEkskulSiswa(rec, jumlahInd);
        if (kalk.predikatKode) adaYangDinilai = true;

        nilaiToSave[sw.id] = {
            siswaId: sw.id,
            nisn: sw.nisn || '-',
            nama: sw.nama,
            universal: { ...rec.universal },
            keterampilan: { ...rec.keterampilan },
            sku: cfgEk.kategori === 'pramuka' ? (rec.sku || '') : '',
            skkList: cfgEk.kategori === 'pramuka' ? [...(rec.skkList || [])] : [],
            skkLain: cfgEk.kategori === 'pramuka' ? (rec.skkLain || '').trim() : '',
            prestasi: (rec.prestasi || '').trim(),
            catatan: (rec.catatan || '').trim(),
            rataKeterampilan: kalk.rataKeterampilan,
            rataSkor: kalk.rataSkor,
            predikatKode: kalk.predikatKode,
            predikatLabel: kalk.predikatLabel
        };
    });

    if (!adaYangDinilai) {
        showToast('Beri nilai minimal untuk 1 anggota sebelum menyimpan.', 'warning');
        return;
    }

    semuaNilai[s.semester][s.ekskulId] = {
        semester: s.semester,
        ekskulId: s.ekskulId,
        ekskulNama: ekskul.nama,
        kategori: cfgEk.kategori,
        golonganPramuka: cfgEk.golonganPramuka,
        indikatorSnapshot: [...cfgEk.indikatorKeterampilan],
        savedAt,
        nilaiSiswa: nilaiToSave
    };

    EduDB.set('ekskul_penilaian', semuaNilai);
    s.isSaved = true;
    s.savedAt = savedAt;
    perbaruiIndikatorSimpanEkNilai();

    showToast(`✓ Penilaian ${ekskul.nama} (Semester ${s.semester}) tersimpan! Siap dicetak di 4.4 Rapor Ekskul.`, 'success');
}