/* =========================================================
   TAHAP 4: MODUL 2.1 PRESENSI HARIAN & UTILITAS TANGGAL
   ========================================================= */

const STATUS_PRESENSI_LIST = ['Hadir', 'Sakit', 'Izin', 'Alpa'];

// State sementara untuk halaman presensi yang sedang dibuka
let presensiState = {
    tanggal: '',
    records: {},      // { [siswaId]: { status: 'Hadir', catatan: '' } }
    isSaved: false,
    savedAt: null
};

// Mendapatkan tanggal lokal hari ini dalam format YYYY-MM-DD (tanpa bug zona waktu UTC)
function getTodayDateString() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

// Mengubah YYYY-MM-DD menjadi format Indonesia (Contoh: Kamis, 26 November 2026)
function formatTanggalIndo(dateStr) {
    if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr || '-';
    const [y, m, d] = dateStr.split('-').map(Number);
    const dateObj = new Date(y, m - 1, d);
    const namaHari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const namaBulan = [
        'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
        'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
    ];
    return `${namaHari[dateObj.getDay()]}, ${d} ${namaBulan[m - 1]} ${y}`;
}

// Format jam penyimpanan (Contoh: 08:15)
function formatJamSimpan(isoString) {
    if (!isoString) return '';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '';
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
}

// Menghitung ringkasan jumlah Hadir, Sakit, Izin, Alpa
function hitungRingkasanPresensi(recordList) {
    const ringkasan = { Hadir: 0, Sakit: 0, Izin: 0, Alpa: 0, total: recordList.length };
    recordList.forEach(item => {
        if (ringkasan[item.status] !== undefined) {
            ringkasan[item.status]++;
        }
    });
    return ringkasan;
}

// Helper nama class warna berdasarkan status
function getStatusClass(status) {
    switch (status) {
        case 'Hadir': return 'st-hadir';
        case 'Sakit': return 'st-sakit';
        case 'Izin':  return 'st-izin';
        case 'Alpa':  return 'st-alpa';
        default:      return 'st-hadir';
    }
}

// =========================================================
// HALAMAN 2.1 PRESENSI HARIAN (#/guru/intrakurikuler/presensi)
// =========================================================
function renderPresensiHarianPage(params = {}) {
    const daftarSiswa = EduDB.get('siswa', []);
    const semuaPresensi = EduDB.get('presensi', {});

    // Ambil tanggal dari URL (?tanggal=YYYY-MM-DD) atau gunakan hari ini
    const tanggalAktif = (params.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(params.tanggal))
        ? params.tanggal
        : getTodayDateString();

    const dataTersimpan = semuaPresensi[tanggalAktif] || null;

    // Siapkan state presensi untuk tanggal yang dipilih
    presensiState = {
        tanggal: tanggalAktif,
        records: {},
        isSaved: Boolean(dataTersimpan),
        savedAt: dataTersimpan ? dataTersimpan.savedAt : null
    };

    daftarSiswa.forEach(siswa => {
        const existing = dataTersimpan && Array.isArray(dataTersimpan.records)
            ? dataTersimpan.records.find(r => r.siswaId === siswa.id)
            : null;

        presensiState.records[siswa.id] = {
            status: existing ? existing.status : 'Hadir',
            catatan: existing ? (existing.catatan || '') : ''
        };
    });

    // Jika belum ada data siswa sama sekali
    if (daftarSiswa.length === 0) {
        const emptyContent = `
            <section class="empty-page-card">
                <div class="empty-icon">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
                        <circle cx="9" cy="7" r="4"></circle>
                        <line x1="20" y1="8" x2="20" y2="14"></line>
                        <line x1="23" y1="11" x2="17" y2="11"></line>
                    </svg>
                </div>
                <h2>Belum Ada Data Siswa</h2>
                <p>
                    Anda perlu menambahkan daftar siswa terlebih dahulu pada menu <strong>1.1 Data Siswa</strong>
                    sebelum dapat melakukan presensi harian.
                </p>
                <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/data-kelas/siswa')">
                    Buka Halaman Data Siswa →
                </button>
            </section>
        `;

        renderGuruLayout({
            title: '2.1 Presensi Harian',
            subtitle: 'Catat kehadiran siswa harian dengan penanda warna untuk setiap keterangan.',
            backUrl: '/guru/intrakurikuler',
            backLabel: 'Kembali ke Intrakurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
                { label: 'Presensi Harian' }
            ],
            content: emptyContent
        });
        return;
    }

    const listSaatIni = daftarSiswa.map(s => presensiState.records[s.id]);
    const ringkasan = hitungRingkasanPresensi(listSaatIni);

    const rowsHTML = daftarSiswa.map((siswa, idx) => {
        const rec = presensiState.records[siswa.id];
        const statusCls = getStatusClass(rec.status);

        const tombolStatusHTML = STATUS_PRESENSI_LIST.map(st => {
            const isActive = rec.status === st ? 'active' : '';
            const cls = getStatusClass(st);
            return `
                <button type="button"
                    class="att-pill ${cls} ${isActive}"
                    data-siswa="${siswa.id}"
                    data-status="${st}"
                    onclick="pilihStatusPresensi('${siswa.id}', '${st}')">
                    <span class="att-dot"></span>${st}
                </button>
            `;
        }).join('');

        return `
            <tr id="row-presensi-${siswa.id}">
                <td class="col-center">${idx + 1}</td>
                <td>
                    <div class="siswa-cell-name">${escapeHtml(siswa.nama)}</div>
                    <div class="siswa-cell-sub">NISN: ${escapeHtml(siswa.nisn || '-')} • ${siswa.jk === 'L' ? 'L' : 'P'}</div>
                </td>
                <td class="col-center">
                    <span id="badge-status-${siswa.id}" class="status-badge-solid ${statusCls}">
                        ${rec.status}
                    </span>
                </td>
                <td>
                    <div class="att-pill-group">
                        ${tombolStatusHTML}
                    </div>
                </td>
                <td>
                    <input type="text"
                        class="form-control input-catatan-sm"
                        placeholder="Catatan opsional..."
                        value="${escapeHtml(rec.catatan)}"
                        oninput="ubahCatatanPresensi('${siswa.id}', this.value)">
                </td>
            </tr>
        `;
    }).join('');

    const content = `
        <!-- Panel Kontrol Tanggal & Status Simpan -->
        <section class="panel-card presensi-toolbar-card">
            <div class="presensi-toolbar">
                <div class="presensi-date-picker">
                    <label for="presensi-tanggal-input">Tanggal Presensi</label>
                    <div class="date-input-row">
                        <input type="date"
                            id="presensi-tanggal-input"
                            class="form-control"
                            value="${tanggalAktif}"
                            onchange="gantiTanggalPresensi(this.value)">
                        <span class="date-readable">${formatTanggalIndo(tanggalAktif)}</span>
                    </div>
                </div>

                <div class="presensi-toolbar-actions">
                    <button type="button" class="btn btn-secondary" onclick="tandaiSemuaHadir()">
                        Tandai Semua Hadir
                    </button>
                    <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/rekap-presensi?tanggal=${tanggalAktif}')">
                        Lihat Rekap Presensi →
                    </button>
                </div>
            </div>

            <!-- Keterangan Warna Status -->
            <div class="legend-strip">
                <span class="legend-title">Penanda Warna:</span>
                <span class="legend-item st-hadir"><span class="att-dot"></span>Hadir (Hijau)</span>
                <span class="legend-item st-sakit"><span class="att-dot"></span>Sakit (Biru)</span>
                <span class="legend-item st-izin"><span class="att-dot"></span>Izin (Kuning)</span>
                <span class="legend-item st-alpa"><span class="att-dot"></span>Alpa (Merah)</span>
            </div>
        </section>

        <!-- Ringkasan Jumlah Kehadiran Live -->
        <section class="presensi-summary-grid">
            <div class="summary-card st-hadir">
                <span>Hadir</span>
                <strong id="count-Hadir">${ringkasan.Hadir}</strong>
            </div>
            <div class="summary-card st-sakit">
                <span>Sakit</span>
                <strong id="count-Sakit">${ringkasan.Sakit}</strong>
            </div>
            <div class="summary-card st-izin">
                <span>Izin</span>
                <strong id="count-Izin">${ringkasan.Izin}</strong>
            </div>
            <div class="summary-card st-alpa">
                <span>Alpa</span>
                <strong id="count-Alpa">${ringkasan.Alpa}</strong>
            </div>
        </section>

        <!-- Tabel Input Presensi Siswa -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Daftar Kehadiran Siswa (${daftarSiswa.length} Siswa)</h2>
                    <p>Pilih keterangan untuk masing-masing siswa lalu klik <strong>Simpan Presensi</strong> di bawah.</p>
                </div>
                <div id="presensi-saved-indicator-top">
                    ${buatMarkupStatusSimpan()}
                </div>
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 54px;" class="col-center">No</th>
                            <th style="min-width: 190px;">Nama Siswa</th>
                            <th style="width: 110px;" class="col-center">Status</th>
                            <th style="min-width: 310px;">Pilih Keterangan</th>
                            <th style="min-width: 180px;">Keterangan / Catatan</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHTML}
                    </tbody>
                </table>
            </div>

            <!-- Bar Simpan Presensi -->
            <div class="presensi-save-bar">
                <div id="presensi-saved-indicator-bottom">
                    ${buatMarkupStatusSimpan()}
                </div>

                <button type="button" class="btn btn-primary btn-save-presensi" onclick="simpanPresensiHarian()">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
                        <polyline points="17 21 17 13 7 13 7 21"></polyline>
                        <polyline points="7 3 7 8 15 8"></polyline>
                    </svg>
                    Simpan Presensi
                </button>
            </div>
        </section>
    `;

    renderGuruLayout({
        title: '2.1 Presensi Harian',
        subtitle: `Pencatatan kehadiran siswa untuk ${formatTanggalIndo(tanggalAktif)}.`,
        backUrl: '/guru/intrakurikuler',
        backLabel: 'Kembali ke Intrakurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
            { label: 'Presensi Harian' }
        ],
        content
    });
}

// Membuat elemen tanda centang "Presensi tersimpan" atau peringatan belum disimpan
function buatMarkupStatusSimpan() {
    if (presensiState.isSaved) {
        const jam = formatJamSimpan(presensiState.savedAt);
        return `
            <div class="saved-check-badge">
                <span class="check-circle">✓</span>
                <div>
                    <strong>Presensi tersimpan</strong>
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

function perbaruiIndikatorSimpan() {
    const html = buatMarkupStatusSimpan();
    const topEl = document.getElementById('presensi-saved-indicator-top');
    const botEl = document.getElementById('presensi-saved-indicator-bottom');
    if (topEl) topEl.innerHTML = html;
    if (botEl) botEl.innerHTML = html;
}

function perbaruiAngkaRingkasan() {
    const semuaRecord = Object.values(presensiState.records);
    const ringkasan = hitungRingkasanPresensi(semuaRecord);

    STATUS_PRESENSI_LIST.forEach(st => {
        const el = document.getElementById(`count-${st}`);
        if (el) el.textContent = ringkasan[st];
    });
}

function pilihStatusPresensi(siswaId, statusBaru) {
    if (!presensiState.records[siswaId]) return;

    presensiState.records[siswaId].status = statusBaru;
    presensiState.isSaved = false;

    // Perbarui tombol aktif pada baris siswa tersebut tanpa reload penuh
    const row = document.getElementById(`row-presensi-${siswaId}`);
    if (row) {
        row.querySelectorAll('.att-pill').forEach(btn => {
            btn.classList.toggle('active', btn.dataset.status === statusBaru);
        });
    }

    // Perbarui lencana status solid pada kolom Status
    const badge = document.getElementById(`badge-status-${siswaId}`);
    if (badge) {
        badge.className = `status-badge-solid ${getStatusClass(statusBaru)}`;
        badge.textContent = statusBaru;
    }

    perbaruiAngkaRingkasan();
    perbaruiIndikatorSimpan();
}

function ubahCatatanPresensi(siswaId, nilaiCatatan) {
    if (!presensiState.records[siswaId]) return;
    presensiState.records[siswaId].catatan = nilaiCatatan;

    if (presensiState.isSaved) {
        presensiState.isSaved = false;
        perbaruiIndikatorSimpan();
    }
}

function tandaiSemuaHadir() {
    Object.keys(presensiState.records).forEach(siswaId => {
        pilihStatusPresensi(siswaId, 'Hadir');
    });
    showToast('Seluruh siswa ditandai Hadir. Klik Simpan Presensi untuk menyimpan.', 'info');
}

function gantiTanggalPresensi(tanggalBaru) {
    if (!tanggalBaru) return;
    navigateTo(`/guru/intrakurikuler/presensi?tanggal=${tanggalBaru}`);
}

function simpanPresensiHarian() {
    const daftarSiswa = EduDB.get('siswa', []);
    if (daftarSiswa.length === 0) return;

    const semuaPresensi = EduDB.get('presensi', {});
    const savedAt = new Date().toISOString();

    const recordsToSave = daftarSiswa.map(siswa => {
        const rec = presensiState.records[siswa.id] || { status: 'Hadir', catatan: '' };
        return {
            siswaId: siswa.id,
            nisn: siswa.nisn || '-',
            nama: siswa.nama,
            jk: siswa.jk,
            status: rec.status,
            catatan: (rec.catatan || '').trim()
        };
    });

    semuaPresensi[presensiState.tanggal] = {
        tanggal: presensiState.tanggal,
        savedAt,
        records: recordsToSave
    };

    EduDB.set('presensi', semuaPresensi);

    presensiState.isSaved = true;
    presensiState.savedAt = savedAt;
    perbaruiIndikatorSimpan();

    showToast(`✓ Presensi tersimpan (${formatTanggalIndo(presensiState.tanggal)})`, 'success');
}