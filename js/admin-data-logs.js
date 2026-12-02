/* =========================================================
   TAHAP 25: LOG AKTIVITAS (AUDIT TRAIL), BACKUP/RESTORE JSON,
   PEMBERSIH MEMORI EduDB & DANGER ZONE (100% MANUAL)
   ========================================================= */

let adminLogFilterRole = 'semua';
let adminLogFilterModul = 'semua';
let adminLogFilterTanggal = '';
let adminLogSearch = '';

let pendingRestorePayload = null;

// Peta label modul ramah baca untuk Audit Interceptor & Breakdown Memori
const EDUDB_KEY_LABELS = {
    admin_users:             { modul: 'Manajemen Akun',      label: 'Akun Staf, Guru & Kepsek' },
    admin_settings:          { modul: 'Pengaturan Global',   label: 'Maintenance, Broadcast & Sekolah' },
    admin_page_controls:     { modul: 'Manajemen Halaman',   label: 'Sakelar Halaman (ON/OFF)' },
    admin_logs:              { modul: 'Log Aktivitas',       label: 'Catatan Audit Trail' },
    siswa:                   { modul: 'Data Kelas',          label: '1.1 Data Siswa & Akun Siswa' },
    jadwal:                  { modul: 'Data Kelas',          label: '1.2 Jadwal Pelajaran' },
    ekskul:                  { modul: 'Data Kelas',          label: '1.3 Master Ekstrakurikuler' },
    presensi:                { modul: 'Intrakurikuler',      label: '2.1–2.2 Presensi Harian' },
    penilaian_akademik:      { modul: 'Intrakurikuler',      label: '2.3–2.4 Penilaian Akademik' },
    dpl_penilaian:           { modul: 'Intrakurikuler',      label: '2.5–2.6 Penilaian 8 DPL' },
    raport_config:           { modul: 'Intrakurikuler',      label: '2.7 Pengaturan Bobot Raport' },
    kokurikuler_config:      { modul: 'Kokurikuler',         label: '3.1 Pengaturan Kuota JP SD' },
    kokurikuler_program:     { modul: 'Kokurikuler',         label: '3.1 Program Kokurikuler' },
    kokurikuler_formatif:    { modul: 'Kokurikuler',         label: '3.2 Asesmen Formatif Kokurikuler' },
    kokurikuler_jurnal_7kaih:{ modul: 'Kokurikuler',         label: 'Jurnal 7KAIH Portal Siswa' },
    kokurikuler_sumatif:     { modul: 'Kokurikuler',         label: '3.3 Asesmen Sumatif Kokurikuler' },
    kokurikuler_rapor_custom:{ modul: 'Kokurikuler',         label: '3.4 Edit Narasi Rapor Kokurikuler' },
    kokurikuler_evaluasi:    { modul: 'Kokurikuler',         label: '3.5 Evaluasi Kokurikuler' },
    ekskul_config:           { modul: 'Ekstrakurikuler',     label: '4.1 Peserta & Indikator Ekskul' },
    ekskul_presensi:         { modul: 'Ekstrakurikuler',     label: '4.2 Presensi Latihan Ekskul' },
    ekskul_penilaian:        { modul: 'Ekstrakurikuler',     label: '4.3 Penilaian & SKU/SKK Ekskul' },
    ekskul_rapor_custom:     { modul: 'Ekstrakurikuler',     label: '4.4 Edit Narasi Rapor Ekskul' },
    asesmen_paket:           { modul: 'Asesmen Online',      label: '5.1–5.4 Paket Soal & Foto' },
    asesmen_jawaban:         { modul: 'Asesmen Online',      label: 'Jawaban & Nilai Asesmen Siswa' }
};

// =========================================================
// 1. INTERCEPTOR AUDIT OTOMATIS PADA EduDB.set()
// Merekam perubahan data dari semua modul tanpa ubah file lama
// =========================================================
let auditInterceptorTerpasang = false;
let sedangMencatatAudit = false;
let lastAutoLogStamp = { key: '', time: 0 };

function pasangAuditInterceptorEduDB() {
    if (auditInterceptorTerpasang) return;
    if (typeof EduDB === 'undefined' || typeof EduDB.set !== 'function') return;

    auditInterceptorTerpasang = true;
    const originalSet = EduDB.set.bind(EduDB);

    EduDB.set = function (key, value) {
        const res = originalSet(key, value);

        // Hindari loop tak terbatas dan abaikan penyimpanan sesi/log itu sendiri
        const diabaikan = ['admin_logs', 'session', 'admin_users', 'admin_settings', 'admin_page_controls'];
        if (!sedangMencatatAudit && !diabaikan.includes(key)) {
            const nowMs = Date.now();
            // Cegah duplikasi log beruntun untuk key yang sama dalam 1,5 detik
            if (!(lastAutoLogStamp.key === key && (nowMs - lastAutoLogStamp.time) < 1500)) {
                lastAutoLogStamp = { key, time: nowMs };
                const meta = EDUDB_KEY_LABELS[key] || { modul: 'Sistem Data', label: key };
                const ringkas = buatRingkasanJumlahDataKey(key, value);

                sedangMencatatAudit = true;
                try {
                    if (typeof catatLogAktivitasAdmin === 'function') {
                        catatLogAktivitasAdmin(`Simpan ${meta.label}`, meta.modul, ringkas);
                    }
                } finally {
                    sedangMencatatAudit = false;
                }
            }
        }
        return res;
    };
}

function buatRingkasanJumlahDataKey(key, val) {
    if (Array.isArray(val)) return `Total data tersimpan: ${val.length} item`;
    if (val && typeof val === 'object') {
        const count = Object.keys(val).length;
        return `Memperbarui ${count} kelompok catatan (${key})`;
    }
    return `Memperbarui data ${key}`;
}

// Pasang otomatis begitu DOM & app.js selesai dimuat
window.addEventListener('DOMContentLoaded', () => {
    pasangAuditInterceptorEduDB();
});

// =========================================================
// 2. HALAMAN A4: LOG AKTIVITAS / AUDIT TRAIL (#/admin/aktivitas)
// =========================================================
function renderAdminAktivitasPage() {
    pasangAuditInterceptorEduDB();
    const semuaLogs = EduDB.get('admin_logs', []);

    const modulUnik = [...new Set(semuaLogs.map(l => l.modul).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'id'));
    const today = getTodayDateString();
    const logHariIni = semuaLogs.filter(l => (l.waktu || '').slice(0, 10) === today).length;
    const aktorUnik = new Set(semuaLogs.map(l => `${l.actorRole}:${l.actorNama}`)).size;

    const q = adminLogSearch.trim().toLowerCase();
    const tersaring = semuaLogs.filter(lg => {
        if (adminLogFilterRole !== 'semua' && (lg.actorRole || '').toLowerCase() !== adminLogFilterRole) return false;
        if (adminLogFilterModul !== 'semua' && lg.modul !== adminLogFilterModul) return false;
        if (adminLogFilterTanggal && (lg.waktu || '').slice(0, 10) !== adminLogFilterTanggal) return false;
        if (q) {
            const gabung = `${lg.actorNama} ${lg.aksi} ${lg.modul} ${lg.detail}`.toLowerCase();
            if (!gabung.includes(q)) return false;
        }
        return true;
    });

    const rowsHTML = tersaring.length === 0
        ? `<tr><td colspan="5" class="table-empty">Tidak ada catatan aktivitas yang cocok dengan filter saat ini.</td></tr>`
        : tersaring.map(lg => {
            const role = (lg.actorRole || 'sistem').toLowerCase();
            const roleBadgeCls = role === 'admin'
                ? 'adm-role-admin'
                : role === 'kepsek'
                    ? 'adm-role-kepsek'
                    : role === 'guru'
                        ? 'adm-role-guru'
                        : role === 'siswa'
                            ? 'adm-role-mapel'
                            : 'ek-kat-kustom';

            const tglStr = (lg.waktu || '').slice(0, 10);
            const jamStr = formatJamSimpan(lg.waktu) || '';

            return `
                <tr>
                    <td>
                        <div><strong>${tglStr ? formatTanggalIndo(tglStr) : '-'}</strong></div>
                        <div class="siswa-cell-sub">Pukul ${jamStr || '-'}</div>
                    </td>
                    <td>
                        <div class="siswa-cell-name">${escapeHtml(lg.actorNama || 'Pengguna')}</div>
                        <span class="koku-bentuk-pill ${roleBadgeCls}" style="font-size:0.68rem; text-transform:uppercase; margin-top:3px;">
                            ${escapeHtml(role)}
                        </span>
                    </td>
                    <td><span class="day-badge">${escapeHtml(lg.modul || 'Umum')}</span></td>
                    <td><strong>${escapeHtml(lg.aksi || '-')}</strong></td>
                    <td class="raport-desc-cell">${escapeHtml(lg.detail || '—')}</td>
                </tr>
            `;
        }).join('');

    const content = `
        <!-- 4 STATISTIK AUDIT TRAIL -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Total Log Tersimpan</span>
                <strong class="stat-value">${semuaLogs.length} / 300</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Aktivitas Hari Ini</span>
                <strong class="stat-value" style="color:#2563eb;">${logHariIni} Aksi</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Pengguna Tercatat</span>
                <strong class="stat-value" style="color:#16a34a;">${aktorUnik} Akun</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Hasil Filter</span>
                <strong class="stat-value">${tersaring.length} Baris</strong>
            </div>
        </section>

        <!-- PANEL FILTER & EKSPOR -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Jejak Aktivitas Pengguna (Audit Trail)</h2>
                    <p>Merekam otomatis aktivitas login, perubahan pengaturan, penyimpanan presensi, nilai, hingga asesmen.</p>
                </div>
                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="unduhLogAktivitasCSV()">
                        📥 Unduh Log (.csv)
                    </button>
                    <button type="button" class="btn btn-secondary" style="color:#b91c1c;" onclick="bersihkanLogAktivitasAdmin()">
                        🗑️ Bersihkan Log
                    </button>
                </div>
            </div>

            <div class="form-grid-4" style="margin-bottom: 14px;">
                <div class="form-group" style="margin-bottom:0;">
                    <label for="log-f-role">Filter Peran</label>
                    <select id="log-f-role" class="form-control" onchange="ubahFilterLogAdmin('role', this.value)">
                        <option value="semua" ${adminLogFilterRole === 'semua' ? 'selected' : ''}>Semua Peran</option>
                        <option value="admin" ${adminLogFilterRole === 'admin' ? 'selected' : ''}>Admin</option>
                        <option value="kepsek" ${adminLogFilterRole === 'kepsek' ? 'selected' : ''}>Kepala Sekolah</option>
                        <option value="guru" ${adminLogFilterRole === 'guru' ? 'selected' : ''}>Guru</option>
                        <option value="siswa" ${adminLogFilterRole === 'siswa' ? 'selected' : ''}>Siswa</option>
                    </select>
                </div>

                <div class="form-group" style="margin-bottom:0;">
                    <label for="log-f-modul">Filter Modul</label>
                    <select id="log-f-modul" class="form-control" onchange="ubahFilterLogAdmin('modul', this.value)">
                        <option value="semua" ${adminLogFilterModul === 'semua' ? 'selected' : ''}>Semua Modul</option>
                        ${modulUnik.map(m => `<option value="${escapeHtml(m)}" ${adminLogFilterModul === m ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
                    </select>
                </div>

                <div class="form-group" style="margin-bottom:0;">
                    <label for="log-f-tgl">Filter Tanggal</label>
                    <input type="date" id="log-f-tgl" class="form-control" value="${adminLogFilterTanggal}"
                        onchange="ubahFilterLogAdmin('tanggal', this.value)">
                </div>

                <div class="form-group" style="margin-bottom:0;">
                    <label for="log-f-cari">Cari Kata Kunci</label>
                    <input type="text" id="log-f-cari" class="form-control" placeholder="Nama / aksi / detail..."
                        value="${escapeHtml(adminLogSearch)}"
                        oninput="ubahFilterLogAdmin('search', this.value)">
                </div>
            </div>

            ${(adminLogFilterRole !== 'semua' || adminLogFilterModul !== 'semua' || adminLogFilterTanggal || adminLogSearch) ? `
                <div style="margin-bottom: 12px;">
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="resetFilterLogAdmin()">
                        ↻ Reset Semua Filter
                    </button>
                </div>
            ` : ''}

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:165px;">Waktu</th>
                            <th style="width:185px;">Pengguna & Peran</th>
                            <th style="width:155px;">Modul</th>
                            <th style="width:205px;">Aktivitas</th>
                            <th>Keterangan Detail</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHTML}
                    </tbody>
                </table>
            </div>
        </section>
    `;

    renderAdminLayout({
        activeNav: 'aktivitas',
        title: 'Log Aktivitas (Audit Trail)',
        subtitle: 'Pantau kronologi setiap tindakan pengguna pada sistem secara transparan dan dapat diekspor.',
        content
    });
}

function ubahFilterLogAdmin(tipe, val) {
    if (tipe === 'role') adminLogFilterRole = val;
    else if (tipe === 'modul') adminLogFilterModul = val;
    else if (tipe === 'tanggal') adminLogFilterTanggal = val;
    else if (tipe === 'search') adminLogSearch = val;
    renderAdminAktivitasPage();
}

function resetFilterLogAdmin() {
    adminLogFilterRole = 'semua';
    adminLogFilterModul = 'semua';
    adminLogFilterTanggal = '';
    adminLogSearch = '';
    renderAdminAktivitasPage();
}

function bersihkanLogAktivitasAdmin() {
    const semuaLogs = EduDB.get('admin_logs', []);
    if (semuaLogs.length === 0) {
        showToast('Log aktivitas sudah kosong.', 'info');
        return;
    }
    if (!confirm(`Hapus ${semuaLogs.length} catatan log aktivitas yang tersimpan?\n(Data akademik, siswa, dan akun tidak akan terpengaruh).`)) {
        return;
    }
    EduDB.set('admin_logs', []);
    catatLogAktivitasAdmin('Bersihkan Log Aktivitas', 'Log Aktivitas', `Menghapus ${semuaLogs.length} catatan log lama`);
    showToast('✓ Log aktivitas lama berhasil dibersihkan.', 'success');
    renderAdminAktivitasPage();
}

function unduhLogAktivitasCSV() {
    const semuaLogs = EduDB.get('admin_logs', []);
    if (semuaLogs.length === 0) {
        showToast('Belum ada catatan log untuk diunduh.', 'warning');
        return;
    }
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['No', 'Tanggal', 'Jam', 'Nama Pengguna', 'Peran', 'Modul', 'Aksi', 'Detail'];
    const lines = [headers.map(esc).join(',')];

    semuaLogs.forEach((lg, idx) => {
        lines.push([
            idx + 1,
            (lg.waktu || '').slice(0, 10),
            formatJamSimpan(lg.waktu) || '-',
            lg.actorNama || '-',
            lg.actorRole || '-',
            lg.modul || '-',
            lg.aksi || '-',
            lg.detail || ''
        ].map(esc).join(','));
    });

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Log-Aktivitas-Admin-${getTodayDateString()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('✓ File Log Aktivitas (.csv) berhasil diunduh!', 'success');
}

// =========================================================
// 3. HALAMAN A5: BACKUP, RESTORE, MEMORI & DANGER ZONE
// (#/admin/database)
// =========================================================
function getRincianLengkapLocalStorage() {
    const kuotaBytes = 5 * 1024 * 1024;
    let totalBytes = 0;
    let draftUjianCount = 0;
    let draftUjianBytes = 0;
    const rows = [];

    try {
        for (let i = 0; i < localStorage.length; i++) {
            const rawKey = localStorage.key(i);
            const rawVal = localStorage.getItem(rawKey) || '';
            const bytes = (rawKey.length + rawVal.length) * 2;
            totalBytes += bytes;

            if (rawKey.startsWith('edusmart_exam_draft_')) {
                draftUjianCount++;
                draftUjianBytes += bytes;
            }

            // Cocokkan nama modul ramah baca (mendukung prefix EduDB apa pun)
            let meta = { modul: 'Lainnya', label: rawKey };
            for (const [shortKey, info] of Object.entries(EDUDB_KEY_LABELS)) {
                if (rawKey === shortKey || rawKey.endsWith('_' + shortKey) || rawKey.endsWith(':' + shortKey)) {
                    meta = info;
                    break;
                }
            }
            if (rawKey.startsWith('edusmart_exam_draft_')) {
                meta = { modul: 'Draf Sementara', label: 'Draf Ujian Siswa (Sementara)' };
            }

            rows.push({
                rawKey,
                modul: meta.modul,
                label: meta.label,
                bytes,
                kb: Number((bytes / 1024).toFixed(1))
            });
        }
    } catch (e) {}

    rows.sort((a, b) => b.bytes - a.bytes);

    return {
        totalBytes,
        totalKB: Number((totalBytes / 1024).toFixed(1)),
        totalMB: Number((totalBytes / (1024 * 1024)).toFixed(2)),
        persen: Math.min(100, Math.round((totalBytes / kuotaBytes) * 100)),
        draftUjianCount,
        draftUjianKB: Number((draftUjianBytes / 1024).toFixed(1)),
        rows
    };
}

function renderAdminDatabasePage() {
    const mem = getRincianLengkapLocalStorage();
    const cfg = getAdminSettingsLengkap();

    const siswaCount = EduDB.get('siswa', []).length;
    const nilaiCount = EduDB.get('penilaian_akademik', []).length;
    const paketCount = EduDB.get('asesmen_paket', []).length;
    const kokuCount = EduDB.get('kokurikuler_program', []).length;
    const ekskulCount = EduDB.get('ekskul', []).length;

    const memRowsHTML = mem.rows.length === 0
        ? `<tr><td colspan="4" class="table-empty">Penyimpanan masih kosong.</td></tr>`
        : mem.rows.slice(0, 15).map(r => {
            const porsi = mem.totalBytes > 0 ? Math.max(1, Math.round((r.bytes / mem.totalBytes) * 100)) : 0;
            const berat = r.kb >= 300;
            return `
                <tr>
                    <td>
                        <strong>${escapeHtml(r.label)}</strong>
                        <div class="siswa-cell-sub"><code>${escapeHtml(r.rawKey)}</code></div>
                    </td>
                    <td><span class="day-badge">${escapeHtml(r.modul)}</span></td>
                    <td class="col-center">
                        <strong style="color:${berat ? '#b91c1c' : '#0f172a'};">${r.kb} KB</strong>
                    </td>
                    <td style="min-width: 140px;">
                        <div class="dpl-bar-track" style="height: 8px;">
                            <div class="dpl-bar-fill ${berat ? 'dpl-lv-berkembang' : 'dpl-lv-cakap'}" style="width: ${porsi}%;"></div>
                        </div>
                        <small class="siswa-cell-sub">${porsi}% dari total data</small>
                    </td>
                </tr>
            `;
        }).join('');

    const content = `
        <!-- RINGKASAN ISI DATABASE -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Pemakaian Memori</span>
                <strong class="stat-value" style="color:${mem.persen > 75 ? '#dc2626' : '#0f172a'};">${mem.totalKB} KB (${mem.persen}%)</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Siswa / Penilaian</span>
                <strong class="stat-value">${siswaCount} / ${nilaiCount}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Paket Asesmen / Koku</span>
                <strong class="stat-value">${paketCount} / ${kokuCount}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Cabang Ekskul / Keys</span>
                <strong class="stat-value">${ekskulCount} / ${mem.rows.length}</strong>
            </div>
        </section>

        <!-- BAGIAN 1 & 2: BACKUP & RESTORE FULL DATABASE (.JSON) -->
        <div class="adm-two-col" style="margin-bottom: 20px;">
            <section class="panel-card adm-backup-card">
                <div class="panel-header">
                    <span class="shortcut-tag" style="background:#dcfce7; color:#166534;">AMAN & PORTABEL</span>
                    <h2 style="margin-top: 6px;">1. Ekspor Full Backup (.json)</h2>
                    <p>Unduh salinan utuh seluruh database <strong>${escapeHtml(cfg.namaSekolah)}</strong> untuk arsip mingguan atau pindah ke komputer lain.</p>
                </div>

                <ul class="adm-backup-list">
                    <li>✓ Seluruh Akun Staf, Guru, Kepsek & Siswa</li>
                    <li>✓ Presensi, Nilai Akademik, 8 DPL & Pengaturan Raport</li>
                    <li>✓ Program & Nilai Kokurikuler + Ekstrakurikuler</li>
                    <li>✓ Bank Soal Asesmen, SAS, Foto Soal & Hasil Ujian Siswa</li>
                </ul>

                <button type="button" class="btn btn-primary btn-full" onclick="eksporFullBackupJSON()">
                    💾 Unduh Full Backup Database (.json)
                </button>
            </section>

            <section class="panel-card adm-restore-card">
                <div class="panel-header">
                    <span class="shortcut-tag" style="background:#dbeafe; color:#1e40af;">PULIHKAN PERANGKAT</span>
                    <h2 style="margin-top: 6px;">2. Impor / Restore Backup (.json)</h2>
                    <p>Pilih file backup <code>.json</code> hasil unduhan sebelumnya. Sistem akan menampilkan pratinjau isi data sebelum menimpa.</p>
                </div>

                <label class="adm-drop-file-box" for="adm-restore-file-input">
                    <span class="adm-drop-icon">📂</span>
                    <strong>Klik untuk Memilih File Backup (.json)</strong>
                    <small>Hanya menerima file backup resmi dari Panel Admin ini</small>
                    <input type="file" id="adm-restore-file-input" accept=".json,application/json" style="display:none;"
                        onchange="bacaFileRestoreJSON(this)">
                </label>

                <div class="siswa-cell-sub" style="margin-top: 10px;">
                    💡 Tip: Selalu lakukan <strong>Backup</strong> lebih dulu sebelum melakukan <strong>Restore</strong> agar data saat ini tetap punya cadangan.
                </div>
            </section>
        </div>

        <!-- BAGIAN 3: KESEHATAN MEMORI & PEMBERSIH SAMPAH -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>3. Rincian Penyimpanan EduDB & Pembersih Memori</h2>
                    <p>
                        Total terpakai: <strong>${mem.totalKB} KB (${mem.totalMB} MB)</strong> dari estimasi batas browser <strong>5,00 MB</strong>.
                        ${mem.persen > 75 ? `<strong style="color:#dc2626;">Memori hampir penuh — segera Backup dan bersihkan foto soal lama!</strong>` : 'Kapasitas penyimpanan dalam kondisi sehat.'}
                    </p>
                </div>

                <div class="action-group">
                    <button type="button" class="btn-sm btn-soft-primary" onclick="bersihkanDrafUjianSementara()"
                        ${mem.draftUjianCount === 0 ? 'disabled' : ''}>
                        🧹 Bersihkan Draf Ujian (${mem.draftUjianCount} • ${mem.draftUjianKB} KB)
                    </button>
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="pangkasLogLamaDatabase()">
                        ✂️ Sisakan 30 Log Terbaru
                    </button>
                </div>
            </div>

            <div class="coverage-bar-track" style="margin-bottom: 16px;">
                <div class="coverage-bar-fill ${mem.persen > 75 ? 'bar-over' : ''}" style="width: ${Math.max(2, mem.persen)}%;"></div>
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Komponen Data</th>
                            <th style="width:155px;">Modul</th>
                            <th style="width:110px;" class="col-center">Ukuran</th>
                            <th style="width:185px;">Porsi Memori</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${memRowsHTML}
                    </tbody>
                </table>
            </div>
        </section>

        <!-- BAGIAN 4: DANGER ZONE (RESET PARSIAL & RESET PABRIK) -->
        <section class="panel-card adm-danger-zone">
            <div class="panel-header">
                <span class="shortcut-tag" style="background:#fee2e2; color:#991b1b;">⚠️ ZONA BAHAYA (DANGER ZONE)</span>
                <h2 style="color:#991b1b; margin-top:6px;">4. Reset Data Parsial & Reset Pabrik</h2>
                <p style="color:#7f1d1d;">
                    Tindakan di bawah ini <strong>tidak dapat dibatalkan</strong>. Pastikan Anda sudah mengunduh <strong>Full Backup (.json)</strong> sebelum melanjutkan.
                </p>
            </div>

            <div class="adm-danger-stack">
                <div class="adm-danger-row">
                    <div>
                        <h3>Reset Data Semester (Presensi, Nilai Akademik & 8 DPL)</h3>
                        <p>Mengosongkan catatan presensi harian, penilaian akademik, dan observasi DPL (cocok saat ganti tahun ajaran baru). Data siswa, jadwal, dan akun tetap aman.</p>
                    </div>
                    <button type="button" class="btn btn-danger-solid" onclick="bukaModalKonfirmasiDanger('semester')">
                        Reset Data Semester
                    </button>
                </div>

                <div class="adm-danger-row">
                    <div>
                        <h3>Reset Modul Asesmen Online (Soal & Jawaban Siswa)</h3>
                        <p>Menghapus seluruh paket soal Formatif, Sumatif, SAS, foto soal, dan hasil ujian siswa untuk mengosongkan memori browser secara drastis.</p>
                    </div>
                    <button type="button" class="btn btn-danger-solid" onclick="bukaModalKonfirmasiDanger('asesmen')">
                        Reset Asesmen Online
                    </button>
                </div>

                <div class="adm-danger-row">
                    <div>
                        <h3>Reset Modul Kokurikuler & Ekstrakurikuler</h3>
                        <p>Menghapus program, formatif, sumatif, jurnal 7KAIH, serta presensi & penilaian ekstrakurikuler (master 1.3 Ekskul tetap aman).</p>
                    </div>
                    <button type="button" class="btn btn-danger-solid" onclick="bukaModalKonfirmasiDanger('koku_ekskul')">
                        Reset Koku & Ekskul
                    </button>
                </div>

                <div class="adm-danger-row danger-row-critical">
                    <div>
                        <h3>Reset Pabrik (Hapus Semua Data Sekolah)</h3>
                        <p>Menghapus seluruh data siswa, jadwal, nilai, asesmen, dan akun tambahan. Hanya mempertahankan akun <strong>Administrator Utama</strong>.</p>
                    </div>
                    <button type="button" class="btn btn-danger-solid" onclick="bukaModalKonfirmasiDanger('factory')">
                        ☠️ Reset Pabrik Total
                    </button>
                </div>
            </div>
        </section>
    `;

    renderAdminLayout({
        activeNav: 'database',
        title: 'Backup, Restore & Kesehatan Database',
        subtitle: 'Cadangkan data ke file .json, pulihkan di perangkat lain, pantau kapasitas EduDB, dan kelola reset aman.',
        content
    });
}

// =========================================================
// FUNGSI EKSPOR BACKUP (.JSON) & RESTORE DENGAN PRATINJAU
// =========================================================
function eksporFullBackupJSON() {
    const cfg = getAdminSettingsLengkap();
    const rawStorage = {};

    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            // Jangan ikutkan draf sementara ujian yang belum dikirim agar file bersih
            if (k && !k.startsWith('edusmart_exam_draft_')) {
                rawStorage[k] = localStorage.getItem(k);
            }
        }
    } catch (e) {
        showToast('Gagal membaca penyimpanan browser.', 'error');
        return;
    }

    const payload = {
        app: 'Portal-Administrasi-Asesmen-SD',
        schemaVersion: '1.0',
        exportedAt: new Date().toISOString(),
        sekolah: cfg.namaSekolah,
        tahunAjaran: cfg.tahunAjaran,
        ringkasan: {
            akunStaf: EduDB.get('admin_users', []).length,
            siswa: EduDB.get('siswa', []).length,
            jadwal: EduDB.get('jadwal', []).length,
            penilaianAkademik: EduDB.get('penilaian_akademik', []).length,
            paketAsesmen: EduDB.get('asesmen_paket', []).length,
            programKokurikuler: EduDB.get('kokurikuler_program', []).length,
            ekstrakurikuler: EduDB.get('ekskul', []).length
        },
        storage: rawStorage
    };

    const jsonStr = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const safeSchool = (cfg.namaSekolah || 'Sekolah').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 28);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Backup-${safeSchool}-${getTodayDateString()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    catatLogAktivitasAdmin('Unduh Full Backup (.json)', 'Backup & Database', `Ukuran file: ${(jsonStr.length / 1024).toFixed(1)} KB (${Object.keys(rawStorage).length} keys)`);
    showToast('✓ File Full Backup (.json) berhasil diunduh!', 'success');
}

function bacaFileRestoreJSON(inputEl) {
    const file = inputEl.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (ev) => {
        try {
            const parsed = JSON.parse(ev.target.result);
            if (!parsed || typeof parsed !== 'object' || !parsed.storage || typeof parsed.storage !== 'object') {
                showToast('Format file backup tidak valid. Pastikan memilih file .json hasil ekspor Panel Admin.', 'error');
                inputEl.value = '';
                return;
            }
            pendingRestorePayload = parsed;
            bukaModalPratinjauRestore(parsed, file.name);
        } catch (err) {
            showToast('File .json rusak atau tidak dapat dibaca.', 'error');
        }
        inputEl.value = '';
    };
    reader.readAsText(file);
}

function bukaModalPratinjauRestore(payload, fileName) {
    const r = payload.ringkasan || {};
    const jumlahKeys = Object.keys(payload.storage || {}).length;
    const tglExp = payload.exportedAt ? `${formatTanggalIndo(payload.exportedAt.slice(0, 10))} (${formatJamSimpan(payload.exportedAt)})` : '-';

    const root = document.getElementById('admin-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalAdmin()">
            <div class="modal-box" style="max-width: 540px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#dbeafe; color:#1e40af;">PRATINJAU FILE RESTORE</span>
                        <h3>Konfirmasi Pemulihan Database</h3>
                        <p>File: <strong>${escapeHtml(fileName)}</strong></p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalAdmin()">✕</button>
                </div>

                <div class="adm-cred-card">
                    <div class="adm-cred-row"><span>Asal Sekolah</span><strong>${escapeHtml(payload.sekolah || '-')}</strong></div>
                    <div class="adm-cred-row"><span>Tanggal Backup</span><strong>${escapeHtml(tglExp)}</strong></div>
                    <div class="adm-cred-row"><span>Jumlah Siswa / Akun Staf</span><strong>${r.siswa ?? '?'} Siswa • ${r.akunStaf ?? '?'} Staf</strong></div>
                    <div class="adm-cred-row"><span>Penilaian / Paket Asesmen</span><strong>${r.penilaianAkademik ?? '?'} Nilai • ${r.paketAsesmen ?? '?'} Paket</strong></div>
                    <div class="adm-cred-row"><span>Kokurikuler / Ekskul</span><strong>${r.programKokurikuler ?? '?'} Koku • ${r.ekstrakurikuler ?? '?'} Ekskul</strong></div>
                    <div class="adm-cred-row"><span>Total Kunci Data</span><strong>${jumlahKeys} Kunci Storage</strong></div>
                </div>

                <div class="adm-period-lock-banner" style="margin-top: 12px; margin-bottom: 0;">
                    ⚠️ <strong>Perhatian:</strong> Proses Restore akan <strong>menimpa seluruh data saat ini</strong> di browser Anda dengan isi file backup di atas.
                </div>

                <div class="modal-actions">
                    <button type="button" class="btn btn-secondary" onclick="pendingRestorePayload=null; tutupModalAdmin()">Batal</button>
                    <button type="button" class="btn btn-primary" onclick="eksekusiRestoreJSON()">✓ Ya, Pulihkan Database Sekarang</button>
                </div>
            </div>
        </div>
    `;
}

function eksekusiRestoreJSON() {
    if (!pendingRestorePayload || !pendingRestorePayload.storage) return;
    const currentAdminSess = getSesiAktifAdminSafe();

    try {
        localStorage.clear();
        Object.entries(pendingRestorePayload.storage).forEach(([k, v]) => {
            if (typeof v === 'string') {
                localStorage.setItem(k, v);
            }
        });

        // Pertahankan sesi Admin agar tetap berada di Panel Admin setelah pemulihan
        if (currentAdminSess && currentAdminSess.role === 'admin') {
            simpanSesiAplikasiUniversal(currentAdminSess);
        }

        catatLogAktivitasAdmin(
            'Restore Database (.json)',
            'Backup & Database',
            `Memulihkan data dari backup ${pendingRestorePayload.sekolah || 'sekolah'} (${(pendingRestorePayload.exportedAt || '').slice(0, 10)})`,
            currentAdminSess
        );

        pendingRestorePayload = null;
        tutupModalAdmin();
        showToast('✓ Database berhasil dipulihkan! Halaman akan dimuat ulang...', 'success');
        setTimeout(() => window.location.reload(), 900);
    } catch (e) {
        showToast('Gagal memulihkan data: penyimpanan browser tidak mencukupi.', 'error');
    }
}

// =========================================================
// PEMBERSIH MEMORI & DANGER ZONE (KONFIRMASI GANDA)
// =========================================================
function bersihkanDrafUjianSementara() {
    const keysToDel = [];
    for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('edusmart_exam_draft_')) keysToDel.push(k);
    }
    if (keysToDel.length === 0) {
        showToast('Tidak ada draf ujian sementara yang perlu dibersihkan.', 'info');
        return;
    }
    if (!confirm(`Hapus ${keysToDel.length} draf pengerjaan ujian sementara?\n(Jawaban yang sudah dikumpulkan siswa tetap aman).`)) {
        return;
    }
    keysToDel.forEach(k => localStorage.removeItem(k));
    catatLogAktivitasAdmin('Bersihkan Draf Ujian', 'Backup & Database', `Menghapus ${keysToDel.length} draf ujian sementara`);
    showToast(`✓ ${keysToDel.length} draf sementara berhasil dibersihkan.`, 'success');
    renderAdminDatabasePage();
}

function pangkasLogLamaDatabase() {
    const logs = EduDB.get('admin_logs', []);
    if (logs.length <= 30) {
        showToast(`Jumlah log saat ini (${logs.length}) sudah ringkas (≤ 30).`, 'info');
        return;
    }
    const terhapus = logs.length - 30;
    EduDB.set('admin_logs', logs.slice(0, 30));
    showToast(`✓ ${terhapus} log lama dipangkas. 30 aktivitas terbaru dipertahankan.`, 'success');
    renderAdminDatabasePage();
}

function bukaModalKonfirmasiDanger(mode) {
    const infoMap = {
        semester: {
            judul: 'Reset Data Semester (Presensi, Nilai & DPL)',
            desc: 'Seluruh data Presensi Harian, Penilaian Akademik, dan Penilaian 8 DPL akan dikosongkan. Data Siswa, Jadwal, dan Akun tetap aman.',
            kata: 'RESET'
        },
        asesmen: {
            judul: 'Reset Seluruh Asesmen Online',
            desc: 'Seluruh paket soal Formatif, Sumatif, SAS, foto soal, dan jawaban asesmen siswa akan dihapus permanen.',
            kata: 'RESET'
        },
        koku_ekskul: {
            judul: 'Reset Data Kokurikuler & Ekstrakurikuler',
            desc: 'Seluruh program, formatif, sumatif, jurnal 7KAIH, serta presensi & penilaian ekstrakurikuler akan dikosongkan.',
            kata: 'RESET'
        },
        factory: {
            judul: 'Reset Pabrik Total (Hapus Semua Data)',
            desc: 'SEMUA data siswa, jadwal, presensi, nilai, asesmen, kokurikuler, ekskul, dan akun tambahan akan dihapus permanen. Hanya akun Administrator Utama yang dipertahankan.',
            kata: 'HAPUS SEMUA'
        }
    };

    const meta = infoMap[mode];
    if (!meta) return;

    const root = document.getElementById('admin-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalAdmin()">
            <div class="modal-box" style="max-width: 480px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#fee2e2; color:#991b1b;">KONFIRMASI GANDA DANGER ZONE</span>
                        <h3 style="color:#991b1b;">${escapeHtml(meta.judul)}</h3>
                        <p>${escapeHtml(meta.desc)}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalAdmin()">✕</button>
                </div>

                <form onsubmit="eksekusiDangerZone(event, '${mode}', '${meta.kata}')">
                    <div class="form-group">
                        <label for="adm-danger-confirm-in">
                            Ketik <strong>${meta.kata}</strong> (huruf kapital) untuk melanjutkan:
                        </label>
                        <input type="text" id="adm-danger-confirm-in" class="form-control"
                            placeholder="Ketik: ${meta.kata}" autocomplete="off" required>
                    </div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalAdmin()">Batal</button>
                        <button type="submit" class="btn btn-danger-solid">⚠️ Ya, Laksanakan Reset</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function eksekusiDangerZone(event, mode, kataWajib) {
    event.preventDefault();
    const ketikan = (document.getElementById('adm-danger-confirm-in')?.value || '').trim();
    if (ketikan !== kataWajib) {
        showToast(`Konfirmasi gagal. Anda harus mengetik persis: ${kataWajib}`, 'error');
        return;
    }

    if (mode === 'semester') {
        EduDB.set('presensi', {});
        EduDB.set('penilaian_akademik', []);
        EduDB.set('dpl_penilaian', {});
        catatLogAktivitasAdmin('Reset Data Semester', 'Danger Zone', 'Mengosongkan presensi, penilaian akademik, dan DPL');
        showToast('✓ Data semester berhasil direset.', 'success');
    } else if (mode === 'asesmen') {
        EduDB.set('asesmen_paket', []);
        EduDB.set('asesmen_jawaban', {});
        for (let i = localStorage.length - 1; i >= 0; i--) {
            const k = localStorage.key(i);
            if (k && k.startsWith('edusmart_exam_draft_')) localStorage.removeItem(k);
        }
        catatLogAktivitasAdmin('Reset Asesmen Online', 'Danger Zone', 'Menghapus semua paket soal dan jawaban asesmen online');
        showToast('✓ Seluruh data asesmen online berhasil dikosongkan.', 'success');
    } else if (mode === 'koku_ekskul') {
        EduDB.set('kokurikuler_program', []);
        EduDB.set('kokurikuler_formatif', {});
        EduDB.set('kokurikuler_jurnal_7kaih', {});
        EduDB.set('kokurikuler_sumatif', {});
        EduDB.set('kokurikuler_rapor_custom', {});
        EduDB.set('kokurikuler_evaluasi', {});
        EduDB.set('ekskul_config', {});
        EduDB.set('ekskul_presensi', {});
        EduDB.set('ekskul_penilaian', {});
        EduDB.set('ekskul_rapor_custom', {});
        catatLogAktivitasAdmin('Reset Koku & Ekskul', 'Danger Zone', 'Mengosongkan seluruh data Kokurikuler dan Ekstrakurikuler');
        showToast('✓ Data Kokurikuler & Ekstrakurikuler berhasil direset.', 'success');
    } else if (mode === 'factory') {
        const currentAdminSess = getSesiAktifAdminSafe();
        const users = initAdminUsersIfEmpty();
        const adminUtama = users.find(u => u.protected) || users.find(u => u.role === 'admin');

        localStorage.clear();
        if (adminUtama) EduDB.set('admin_users', [adminUtama]);
        else initAdminUsersIfEmpty();

        if (currentAdminSess) simpanSesiAplikasiUniversal(currentAdminSess);
        catatLogAktivitasAdmin('Reset Pabrik Total', 'Danger Zone', 'Menghapus seluruh data sekolah (akun Admin utama dipertahankan)', currentAdminSess);
        tutupModalAdmin();
        showToast('✓ Reset pabrik selesai! Memuat ulang aplikasi...', 'success');
        setTimeout(() => window.location.reload(), 900);
        return;
    }

    tutupModalAdmin();
    renderAdminDatabasePage();
}