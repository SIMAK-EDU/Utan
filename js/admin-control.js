/* =========================================================
   TAHAP 24: MANAJEMEN HALAMAN (FEATURE TOGGLE), MODE MAINTENANCE,
   PENGATURAN GLOBAL, KUNCI PERIODE NILAI & BROADCAST BANNER
   ========================================================= */

// Katalog 12 Halaman / Modul yang Dapat Diatur ON/OFF oleh Admin
// Urutan dicek dari rute paling spesifik ke rute induk
const ADMIN_PAGE_CATALOG = [
    {
        id: 'guru_data_kelas',
        grup: 'Portal Guru — Data Kelas & Intrakurikuler',
        nama: '1. Data Kelas (Siswa, Jadwal & Ekskul)',
        role: 'guru',
        prefixes: ['/guru/data-kelas'],
        desc: 'Pengelolaan data siswa, akun login siswa, jadwal pelajaran, dan master ekstrakurikuler.'
    },
    {
        id: 'guru_presensi',
        grup: 'Portal Guru — Data Kelas & Intrakurikuler',
        nama: '2.1 & 2.2 Presensi Harian & Rekap',
        role: 'guru',
        prefixes: ['/guru/intrakurikuler/presensi', '/guru/intrakurikuler/rekap-presensi'],
        desc: 'Input kehadiran harian warna-warni dan rekap presensi tanggal masa lampau.'
    },
    {
        id: 'guru_penilaian',
        grup: 'Portal Guru — Data Kelas & Intrakurikuler',
        nama: '2.3 & 2.4 Penilaian Akademik & Rekap',
        role: 'guru',
        prefixes: ['/guru/intrakurikuler/penilaian', '/guru/intrakurikuler/rekap-penilaian'],
        desc: 'Input nilai luring (Pengetahuan & Keterampilan) serta rekap penilaian akademik.'
    },
    {
        id: 'guru_dpl',
        grup: 'Portal Guru — Data Kelas & Intrakurikuler',
        nama: '2.5 & 2.6 Penilaian & Rekap 8 DPL',
        role: 'guru',
        prefixes: ['/guru/intrakurikuler/penilaian-dpl', '/guru/intrakurikuler/rekap-dpl'],
        desc: 'Observasi 8 Dimensi Profil Lulusan (Berkembang, Cakap, Mahir) dan profil siswa.'
    },
    {
        id: 'guru_raport',
        grup: 'Portal Guru — Data Kelas & Intrakurikuler',
        nama: '2.7 Analisis Raport & Ringkasan Terpadu',
        role: 'guru',
        prefixes: ['/guru/intrakurikuler/analisis-raport'],
        desc: 'Leger bobot F/S/SAS, deskripsi e-Rapor, detektor remedial, dan cetak raport terpadu.'
    },
    {
        id: 'guru_kokurikuler',
        grup: 'Portal Guru — Kokurikuler, Ekskul & Asesmen',
        nama: '3. Modul Kokurikuler (3.1 – 3.5)',
        role: 'guru',
        prefixes: ['/guru/kokurikuler'],
        desc: 'Perencanaan JP SD, Lintas Disiplin, 7KAIH, formatif, rubrik sumatif, rapor, dan evaluasi.'
    },
    {
        id: 'guru_ekskul',
        grup: 'Portal Guru — Kokurikuler, Ekskul & Asesmen',
        nama: '4. Modul Ekstrakurikuler (4.1 – 4.4)',
        role: 'guru',
        prefixes: ['/guru/ekstrakurikuler'],
        desc: 'Pemetaan peserta, presensi latihan, penilaian adaptif + SKU/SKK Pramuka, dan rapor ekskul.'
    },
    {
        id: 'guru_sas',
        grup: 'Portal Guru — Kokurikuler, Ekskul & Asesmen',
        nama: '5.3 Khusus Sumatif Akhir Semester (SAS)',
        role: 'guru',
        prefixes: ['/guru/asesmen/sas'],
        desc: 'Dasbor ujian SAS online, rakit cepat bank soal, token ujian, dan penugasan ke siswa.'
    },
    {
        id: 'guru_asesmen',
        grup: 'Portal Guru — Kokurikuler, Ekskul & Asesmen',
        nama: '5. Modul Asesmen Online (Formatif, Sumatif, Pantau)',
        role: 'guru',
        prefixes: ['/guru/asesmen'],
        desc: 'Penyusun 5 jenis soal, pratinjau, rekap arsip soal, dan pemantauan guru real-time.'
    },
    {
        id: 'siswa_asesmen',
        grup: 'Portal Siswa & Kepala Sekolah',
        nama: 'Halaman Pengerjaan Asesmen Online Siswa',
        role: 'siswa',
        prefixes: ['/siswa/asesmen'],
        desc: 'Akses pengerjaan ujian online (PG, Uraian, Matching SVG, Drag-Drop, Fill in the Blank).'
    },
    {
        id: 'siswa_portal',
        grup: 'Portal Siswa & Kepala Sekolah',
        nama: 'Portal Siswa (Akses Keseluruhan)',
        role: 'siswa',
        prefixes: ['/siswa/dashboard', '/siswa'],
        desc: 'Beranda siswa, detail riwayat nilai per tanggal, DPL, Jurnal 7KAIH, ekskul, dan jadwal.'
    },
    {
        id: 'kepsek_portal',
        grup: 'Portal Siswa & Kepala Sekolah',
        nama: 'Portal Monitoring Kepala Sekolah',
        role: 'kepsek',
        prefixes: ['/kepsek/dashboard', '/kepsek'],
        desc: 'Pemantauan presensi kelas, evaluasi kokurikuler, dan monitoring ekstrakurikuler sekolah.'
    }
];

// =========================================================
// 1. HELPER BACA & SIMPAN PENGATURAN HALAMAN + GLOBAL
// =========================================================
function getAdminPageControls() {
    const saved = EduDB.get('admin_page_controls', null);
    const base = {
        pesanDefault: 'Halaman ini sedang dinonaktifkan sementara oleh Administrator sekolah.',
        rules: {}
    };
    if (!saved || typeof saved !== 'object') return base;
    return {
        pesanDefault: saved.pesanDefault || base.pesanDefault,
        rules: saved.rules && typeof saved.rules === 'object' ? saved.rules : {}
    };
}

function saveAdminPageControls(data) {
    EduDB.set('admin_page_controls', data);
}

function getAdminSettingsLengkap() {
    const base = typeof getAdminSettingsRingkas === 'function'
        ? getAdminSettingsRingkas()
        : {
            maintenance: false,
            maintenanceTitle: 'Sistem Sedang Dalam Pemeliharaan',
            maintenanceMessage: 'Admin sedang melakukan pembaruan data dan peningkatan layanan. Silakan coba beberapa saat lagi.',
            maintenanceEta: '',
            namaSekolah: 'Sekolah Dasar Negeri',
            npsn: '',
            tahunAjaran: '2026/2027',
            semesterAktif: '1',
            kunciNilaiSem1: false,
            kunciNilaiSem2: false
        };

    const saved = EduDB.get('admin_settings', null) || {};
    return {
        ...base,
        broadcastAktif: Boolean(saved.broadcastAktif),
        broadcastJudul: saved.broadcastJudul || '',
        broadcastPesan: saved.broadcastPesan || '',
        broadcastTarget: saved.broadcastTarget || 'semua', // 'semua' | 'guru' | 'siswa' | 'kepsek'
        broadcastTipe: saved.broadcastTipe || 'info',      // 'info' | 'warning' | 'danger'
        broadcastUpdatedAt: saved.broadcastUpdatedAt || ''
    };
}

function isHalamanAktif(ruleId) {
    const ctrl = getAdminPageControls();
    const r = ctrl.rules[ruleId];
    return r ? r.enabled !== false : true;
}

// =========================================================
// 2. HALAMAN A2: MANAJEMEN HALAMAN & FITUR (#/admin/halaman)
// =========================================================
function renderAdminHalamanPage() {
    const ctrl = getAdminPageControls();
    const totalModul = ADMIN_PAGE_CATALOG.length;
    const jumlahAktif = ADMIN_PAGE_CATALOG.filter(m => isHalamanAktif(m.id)).length;
    const jumlahMati = totalModul - jumlahAktif;

    const grupUrut = [...new Set(ADMIN_PAGE_CATALOG.map(m => m.grup))];

    const grupCardsHTML = grupUrut.map(namaGrup => {
        const items = ADMIN_PAGE_CATALOG.filter(m => m.grup === namaGrup);
        return `
            <section class="panel-card">
                <div class="panel-header">
                    <h2>${escapeHtml(namaGrup)}</h2>
                    <p>Matikan sakelar untuk menutup sementara akses halaman ini bagi pengguna terkait.</p>
                </div>

                <div class="adm-toggle-stack">
                    ${items.map(item => {
                        const rule = ctrl.rules[item.id] || { enabled: true, customMsg: '' };
                        const aktif = rule.enabled !== false;
                        const roleCls = item.role === 'guru'
                            ? 'adm-role-guru'
                            : (item.role === 'siswa' ? 'adm-role-mapel' : 'adm-role-kepsek');

                        return `
                            <div class="adm-toggle-row ${aktif ? 'is-on' : 'is-off'}">
                                <div class="adm-toggle-info">
                                    <div class="sesi-badges-row" style="margin-bottom: 4px;">
                                        <span class="koku-bentuk-pill ${roleCls}" style="text-transform:uppercase;">${item.role}</span>
                                        <span class="rekap-status ${aktif ? 'status-done' : 'adm-st-off'}">
                                            ${aktif ? '● Aktif' : '✕ Dinonaktifkan'}
                                        </span>
                                    </div>
                                    <h3>${escapeHtml(item.nama)}</h3>
                                    <p>${escapeHtml(item.desc)}</p>

                                    ${!aktif ? `
                                        <div class="adm-custom-msg-wrap">
                                            <input type="text"
                                                class="form-control input-catatan-sm"
                                                placeholder="Pesan khusus saat halaman ditutup (opsional — kosongkan untuk pakai pesan default)..."
                                                value="${escapeHtml(rule.customMsg || '')}"
                                                onchange="simpanPesanKhususHalaman('${item.id}', this.value)">
                                        </div>
                                    ` : ''}
                                </div>

                                <label class="switch-toggle adm-big-switch" title="Aktif / Nonaktifkan ${escapeHtml(item.nama)}">
                                    <input type="checkbox" ${aktif ? 'checked' : ''}
                                        onchange="toggleAksesHalamanAdmin('${item.id}', this.checked)">
                                    <span class="switch-slider"></span>
                                </label>
                            </div>
                        `;
                    }).join('')}
                </div>
            </section>
        `;
    }).join('');

    const content = `
        <!-- RINGKASAN STATUS MODUL -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Total Modul Terkendali</span>
                <strong class="stat-value">${totalModul} Modul</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Status Aktif (ON)</span>
                <strong class="stat-value" style="color:#16a34a;">${jumlahAktif} Aktif</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Dinonaktifkan (OFF)</span>
                <strong class="stat-value" style="color:${jumlahMati > 0 ? '#dc2626' : '#64748b'};">${jumlahMati} Ditutup</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Hak Akses Admin</span>
                <strong class="stat-value" style="color:#0f172a;">Selalu Bebas</strong>
            </div>
        </section>

        <!-- PRESET CEPAT & PESAN DEFAULT -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Preset Cepat & Pesan Penutupan Default</h2>
                    <p>Terapkan skenario akses halaman hanya dengan 1 klik, lalu sesuaikan sakelar satu per satu di bawah.</p>
                </div>
                <div class="action-group">
                    <button type="button" class="btn-sm btn-soft-success" onclick="terapkanPresetHalamanAdmin('semua_on')">
                        ✓ Aktifkan Semua
                    </button>
                    <button type="button" class="btn-sm btn-soft-primary" onclick="terapkanPresetHalamanAdmin('fokus_sas')">
                        🏆 Mode Fokus Ujian SAS
                    </button>
                    <button type="button" class="btn-sm btn-soft-danger" onclick="terapkanPresetHalamanAdmin('tutup_siswa')">
                        🔒 Tutup Portal Siswa
                    </button>
                </div>
            </div>

            <div class="adm-default-msg-row">
                <div class="form-group" style="flex:1; margin-bottom:0;">
                    <label for="adm-pesan-default-off">Pesan Default Saat Halaman Dinonaktifkan</label>
                    <input type="text" id="adm-pesan-default-off" class="form-control"
                        value="${escapeHtml(ctrl.pesanDefault)}">
                </div>
                <button type="button" class="btn btn-primary" style="align-self:flex-end;" onclick="simpanPesanDefaultHalaman()">
                    Simpan Pesan
                </button>
            </div>
        </section>

        ${grupCardsHTML}
    `;

    renderAdminLayout({
        activeNav: 'halaman',
        title: 'Manajemen Halaman & Fitur (ON/OFF)',
        subtitle: 'Kendalikan ketersediaan setiap modul untuk Guru, Siswa, dan Kepala Sekolah secara langsung.',
        content
    });
}

function toggleAksesHalamanAdmin(ruleId, enabled) {
    const ctrl = getAdminPageControls();
    const lama = ctrl.rules[ruleId] || { enabled: true, customMsg: '' };
    ctrl.rules[ruleId] = { ...lama, enabled: Boolean(enabled) };
    saveAdminPageControls(ctrl);

    const item = ADMIN_PAGE_CATALOG.find(m => m.id === ruleId);
    catatLogAktivitasAdmin(
        enabled ? 'Aktifkan Halaman' : 'Nonaktifkan Halaman',
        'Manajemen Halaman',
        `${item ? item.nama : ruleId} → ${enabled ? 'ON' : 'OFF'}`
    );
    showToast(`${item ? item.nama : ruleId} sekarang ${enabled ? 'AKTIF (ON)' : 'DINONAKTIFKAN (OFF)'}.`, enabled ? 'success' : 'warning');
    renderAdminHalamanPage();
}

function simpanPesanKhususHalaman(ruleId, teks) {
    const ctrl = getAdminPageControls();
    const lama = ctrl.rules[ruleId] || { enabled: false, customMsg: '' };
    ctrl.rules[ruleId] = { ...lama, customMsg: (teks || '').trim() };
    saveAdminPageControls(ctrl);
    showToast('Pesan khusus halaman tersimpan.', 'info');
}

function simpanPesanDefaultHalaman() {
    const teks = (document.getElementById('adm-pesan-default-off')?.value || '').trim();
    if (!teks) {
        showToast('Pesan default tidak boleh kosong.', 'warning');
        return;
    }
    const ctrl = getAdminPageControls();
    ctrl.pesanDefault = teks;
    saveAdminPageControls(ctrl);
    catatLogAktivitasAdmin('Ubah Pesan Halaman Nonaktif', 'Manajemen Halaman', teks);
    showToast('✓ Pesan default penutupan halaman tersimpan!', 'success');
}

function terapkanPresetHalamanAdmin(preset) {
    const ctrl = getAdminPageControls();

    if (preset === 'semua_on') {
        ADMIN_PAGE_CATALOG.forEach(m => {
            ctrl.rules[m.id] = { ...(ctrl.rules[m.id] || {}), enabled: true };
        });
        saveAdminPageControls(ctrl);
        catatLogAktivitasAdmin('Preset Halaman: Aktifkan Semua', 'Manajemen Halaman', 'Seluruh 12 modul diaktifkan');
        showToast('✓ Seluruh halaman & modul diaktifkan (ON).', 'success');
    } else if (preset === 'fokus_sas') {
        // Aktifkan SAS, Asesmen, Siswa, Kepsek; tutup sementara Kokurikuler & Ekskul selama pekan ujian SAS
        const nonaktifSaatSas = new Set(['guru_kokurikuler', 'guru_ekskul']);
        ADMIN_PAGE_CATALOG.forEach(m => {
            ctrl.rules[m.id] = {
                ...(ctrl.rules[m.id] || {}),
                enabled: !nonaktifSaatSas.has(m.id),
                customMsg: nonaktifSaatSas.has(m.id) ? 'Dinonaktifkan sementara selama pekan ujian Sumatif Akhir Semester (SAS).' : (ctrl.rules[m.id]?.customMsg || '')
            };
        });
        saveAdminPageControls(ctrl);
        catatLogAktivitasAdmin('Preset Halaman: Fokus SAS', 'Manajemen Halaman', 'Kokurikuler & Ekskul dijeda selama pekan SAS');
        showToast('🏆 Mode Fokus Ujian SAS diterapkan (Kokurikuler & Ekskul dijeda sementara).', 'info');
    } else if (preset === 'tutup_siswa') {
        ctrl.rules.siswa_portal = { enabled: false, customMsg: 'Portal Siswa ditutup sementara oleh Admin saat rekapitulasi nilai.' };
        ctrl.rules.siswa_asesmen = { enabled: false, customMsg: 'Akses pengerjaan asesmen online ditutup sementara.' };
        saveAdminPageControls(ctrl);
        catatLogAktivitasAdmin('Preset Halaman: Tutup Portal Siswa', 'Manajemen Halaman', 'Portal Siswa & Asesmen Siswa dinonaktifkan');
        showToast('🔒 Portal Siswa ditutup sementara.', 'warning');
    }

    renderAdminHalamanPage();
}

// =========================================================
// 3. HALAMAN A3: MAINTENANCE, PENGATURAN GLOBAL & BROADCAST
// (#/admin/pengaturan)
// =========================================================
function renderAdminPengaturanPage() {
    const cfg = getAdminSettingsLengkap();

    const content = `
        <!-- BAGIAN 1: MODE MAINTENANCE WEBSITE -->
        <section class="panel-card adm-maint-card ${cfg.maintenance ? 'maint-is-on' : 'maint-is-off'}">
            <div class="adm-maint-top">
                <div>
                    <span class="shortcut-tag" style="${cfg.maintenance ? 'background:#fee2e2; color:#991b1b;' : 'background:#dcfce7; color:#166534;'}">
                        ${cfg.maintenance ? '⚠ MODE MAINTENANCE AKTIF' : '✓ WEBSITE BERJALAN NORMAL (ONLINE)'}
                    </span>
                    <h2>1. Mode Maintenance Website</h2>
                    <p>
                        Saat diaktifkan, seluruh <strong>Guru, Kepala Sekolah, dan Siswa</strong> otomatis diarahkan ke layar perbaikan.
                        <strong>Administrator tetap dapat login dan mengakses seluruh sistem.</strong>
                    </p>
                </div>

                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="bukaPratinjauLayarMaintenance()">
                        👁️ Pratinjau Layar
                    </button>
                    <label class="switch-toggle adm-big-switch">
                        <input type="checkbox" id="cfg-maint-toggle" ${cfg.maintenance ? 'checked' : ''}
                            onchange="toggleMaintenanceCepat(this.checked)">
                        <span class="switch-slider"></span>
                    </label>
                </div>
            </div>

            <form onsubmit="simpanDetailMaintenance(event)">
                <div class="form-grid-4" style="margin-top: 14px;">
                    <div class="form-group span-2">
                        <label for="cfg-maint-title">Judul Layar Maintenance</label>
                        <input type="text" id="cfg-maint-title" class="form-control"
                            value="${escapeHtml(cfg.maintenanceTitle)}" required>
                    </div>
                    <div class="form-group span-2">
                        <label for="cfg-maint-eta">Perkiraan Selesai (Opsional)</label>
                        <input type="text" id="cfg-maint-eta" class="form-control"
                            placeholder="Contoh: Hari ini pukul 21.00 WITA"
                            value="${escapeHtml(cfg.maintenanceEta || '')}">
                    </div>
                </div>
                <div class="form-group">
                    <label for="cfg-maint-msg">Pesan untuk Pengguna</label>
                    <textarea id="cfg-maint-msg" class="form-control" rows="2" required>${escapeHtml(cfg.maintenanceMessage)}</textarea>
                </div>
                <div style="display:flex; justify-content:flex-end;">
                    <button type="submit" class="btn btn-primary">✓ Simpan Teks Maintenance</button>
                </div>
            </form>
        </section>

        <!-- BAGIAN 2: PENGUMUMAN GLOBAL (BROADCAST BANNER) -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>2. Pengumuman Global (Broadcast Banner)</h2>
                    <p>Tampilkan pita pengumuman resmi di bagian paling atas layar sesuai target pengguna yang dipilih.</p>
                </div>
                <label class="switch-toggle adm-big-switch">
                    <input type="checkbox" id="cfg-bc-aktif" ${cfg.broadcastAktif ? 'checked' : ''}
                        onchange="perbaruiPreviewBroadcast()">
                    <span class="switch-slider"></span>
                </label>
            </div>

            <form onsubmit="simpanPengaturanBroadcast(event)">
                <div class="form-grid-4">
                    <div class="form-group span-2">
                        <label for="cfg-bc-judul">Judul Singkat Pengumuman</label>
                        <input type="text" id="cfg-bc-judul" class="form-control"
                            placeholder="Contoh: Batas Akhir Input Nilai SAS"
                            value="${escapeHtml(cfg.broadcastJudul)}"
                            oninput="perbaruiPreviewBroadcast()">
                    </div>
                    <div class="form-group">
                        <label for="cfg-bc-target">Target Pengguna</label>
                        <select id="cfg-bc-target" class="form-control" onchange="perbaruiPreviewBroadcast()">
                            <option value="semua" ${cfg.broadcastTarget === 'semua' ? 'selected' : ''}>Semua Pengguna</option>
                            <option value="guru" ${cfg.broadcastTarget === 'guru' ? 'selected' : ''}>Khusus Guru</option>
                            <option value="siswa" ${cfg.broadcastTarget === 'siswa' ? 'selected' : ''}>Khusus Siswa</option>
                            <option value="kepsek" ${cfg.broadcastTarget === 'kepsek' ? 'selected' : ''}>Khusus Kepala Sekolah</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="cfg-bc-tipe">Prioritas & Warna</label>
                        <select id="cfg-bc-tipe" class="form-control" onchange="perbaruiPreviewBroadcast()">
                            <option value="info" ${cfg.broadcastTipe === 'info' ? 'selected' : ''}>ℹ️ Info (Biru)</option>
                            <option value="warning" ${cfg.broadcastTipe === 'warning' ? 'selected' : ''}>⚠️ Peringatan (Kuning)</option>
                            <option value="danger" ${cfg.broadcastTipe === 'danger' ? 'selected' : ''}>🚨 Penting (Merah)</option>
                        </select>
                    </div>
                </div>

                <div class="form-group">
                    <label for="cfg-bc-pesan">Isi Pengumuman</label>
                    <textarea id="cfg-bc-pesan" class="form-control" rows="2"
                        placeholder="Contoh: Mohon seluruh wali kelas menyelesaikan input nilai SAS dan Raport Semester 1 paling lambat Jumat pukul 15.00."
                        oninput="perbaruiPreviewBroadcast()">${escapeHtml(cfg.broadcastPesan)}</textarea>
                </div>

                <!-- Pratinjau Langsung Pita Pengumuman -->
                <div id="adm-bc-preview-wrap" style="margin-bottom: 14px;">
                    ${buatMarkupPreviewBroadcast(cfg)}
                </div>

                <div style="display:flex; justify-content:flex-end;">
                    <button type="submit" class="btn btn-primary">📢 Simpan & Terbitkan Pengumuman</button>
                </div>
            </form>
        </section>

        <!-- BAGIAN 3 & 4: IDENTITAS SEKOLAH & KUNCI PERIODE PENILAIAN -->
        <div class="adm-two-col">
            <section class="panel-card">
                <div class="panel-header">
                    <h2>3. Identitas Sekolah & Periode Aktif</h2>
                    <p>Data global sekolah yang tampil pada header dan laporan.</p>
                </div>

                <form onsubmit="simpanIdentitasSekolahAdmin(event)">
                    <div class="form-group">
                        <label for="cfg-sch-nama">Nama Satuan Pendidikan *</label>
                        <input type="text" id="cfg-sch-nama" class="form-control"
                            value="${escapeHtml(cfg.namaSekolah)}" required>
                    </div>
                    <div class="form-group">
                        <label for="cfg-sch-npsn">NPSN (Opsional)</label>
                        <input type="text" id="cfg-sch-npsn" class="form-control"
                            placeholder="8 digit NPSN sekolah"
                            value="${escapeHtml(cfg.npsn || '')}">
                    </div>
                    <div class="form-grid-2">
                        <div class="form-group">
                            <label for="cfg-sch-ta">Tahun Ajaran *</label>
                            <input type="text" id="cfg-sch-ta" class="form-control"
                                value="${escapeHtml(cfg.tahunAjaran)}" required>
                        </div>
                        <div class="form-group">
                            <label for="cfg-sch-sem">Semester Aktif</label>
                            <select id="cfg-sch-sem" class="form-control">
                                <option value="1" ${String(cfg.semesterAktif) === '1' ? 'selected' : ''}>Semester 1 (Ganjil)</option>
                                <option value="2" ${String(cfg.semesterAktif) === '2' ? 'selected' : ''}>Semester 2 (Genap)</option>
                            </select>
                        </div>
                    </div>
                    <button type="submit" class="btn btn-primary btn-full">✓ Simpan Identitas Sekolah</button>
                </form>
            </section>

            <section class="panel-card">
                <div class="panel-header">
                    <h2>4. Kunci Periode Penilaian (Freeze Mode)</h2>
                    <p>Kunci perubahan nilai setelah rapor dicetak agar data aman dari perubahan tak sengaja.</p>
                </div>

                <div class="adm-lock-stack">
                    <div class="adm-toggle-row ${cfg.kunciNilaiSem1 ? 'is-off' : 'is-on'}">
                        <div class="adm-toggle-info">
                            <h3>${cfg.kunciNilaiSem1 ? '🔒 Semester 1 (Ganjil) — TERKUNCI' : '🔓 Semester 1 (Ganjil) — Terbuka'}</h3>
                            <p>Guru tetap dapat melihat rekap & mencetak rapor, namun tombol simpan penilaian Semester 1 akan dikunci.</p>
                        </div>
                        <label class="switch-toggle adm-big-switch">
                            <input type="checkbox" ${cfg.kunciNilaiSem1 ? 'checked' : ''}
                                onchange="toggleKunciPeriodeNilai('1', this.checked)">
                            <span class="switch-slider"></span>
                        </label>
                    </div>

                    <div class="adm-toggle-row ${cfg.kunciNilaiSem2 ? 'is-off' : 'is-on'}">
                        <div class="adm-toggle-info">
                            <h3>${cfg.kunciNilaiSem2 ? '🔒 Semester 2 (Genap) — TERKUNCI' : '🔓 Semester 2 (Genap) — Terbuka'}</h3>
                            <p>Aktifkan setelah pembagian rapor kenaikan kelas agar arsip Semester 2 tetap utuh.</p>
                        </div>
                        <label class="switch-toggle adm-big-switch">
                            <input type="checkbox" ${cfg.kunciNilaiSem2 ? 'checked' : ''}
                                onchange="toggleKunciPeriodeNilai('2', this.checked)">
                            <span class="switch-slider"></span>
                        </label>
                    </div>
                </div>
            </section>
        </div>
    `;

    renderAdminLayout({
        activeNav: 'pengaturan',
        title: 'Maintenance & Pengaturan Global',
        subtitle: 'Kontrol Mode Maintenance, Pengumuman Broadcast, Identitas Sekolah, dan Kunci Periode Penilaian.',
        content
    });
}

function buatMarkupPreviewBroadcast(cfg) {
    if (!cfg.broadcastAktif) {
        return `<div class="sp-empty-mini" style="padding:12px;">Pengumuman global sedang <strong>NONAKTIF</strong>. Nyalakan sakelar di kanan atas untuk menampilkannya.</div>`;
    }
    const ikon = cfg.broadcastTipe === 'danger' ? '🚨' : (cfg.broadcastTipe === 'warning' ? '⚠️' : '📢');
    const targetLbl = { semua: 'Semua Pengguna', guru: 'Khusus Guru', siswa: 'Khusus Siswa', kepsek: 'Khusus Kepsek' }[cfg.broadcastTarget] || 'Semua';

    return `
        <div class="adm-bc-preview bc-${cfg.broadcastTipe}">
            <div class="adm-bc-pv-text">
                <span>${ikon}</span>
                <div>
                    <strong>${escapeHtml(cfg.broadcastJudul || 'Pengumuman Sekolah')}</strong>
                    <span class="adm-bc-pv-target">(${targetLbl})</span>
                    <div>${escapeHtml(cfg.broadcastPesan || 'Isi pengumuman akan muncul di sini...')}</div>
                </div>
            </div>
        </div>
    `;
}

function perbaruiPreviewBroadcast() {
    const wrap = document.getElementById('adm-bc-preview-wrap');
    if (!wrap) return;
    wrap.innerHTML = buatMarkupPreviewBroadcast({
        broadcastAktif: Boolean(document.getElementById('cfg-bc-aktif')?.checked),
        broadcastJudul: document.getElementById('cfg-bc-judul')?.value || '',
        broadcastPesan: document.getElementById('cfg-bc-pesan')?.value || '',
        broadcastTarget: document.getElementById('cfg-bc-target')?.value || 'semua',
        broadcastTipe: document.getElementById('cfg-bc-tipe')?.value || 'info'
    });
}

function toggleMaintenanceCepat(aktif) {
    if (aktif) {
        if (!confirm('Aktifkan MODE MAINTENANCE sekarang?\nSeluruh Guru, Kepsek, dan Siswa tidak dapat mengakses website sampai Anda menonaktifkannya kembali.')) {
            renderAdminPengaturanPage();
            return;
        }
    }
    const cfg = getAdminSettingsLengkap();
    cfg.maintenance = Boolean(aktif);
    EduDB.set('admin_settings', cfg);

    catatLogAktivitasAdmin(
        aktif ? 'Aktifkan Mode Maintenance' : 'Nonaktifkan Mode Maintenance',
        'Maintenance & Global',
        aktif ? 'Akses non-admin dikunci sementara' : 'Website kembali online untuk semua pengguna'
    );
    showToast(aktif ? '⚠️ Mode Maintenance AKTIF! Hanya Admin yang dapat masuk.' : '✓ Website kembali ONLINE!', aktif ? 'warning' : 'success');
    renderAdminPengaturanPage();
}

function simpanDetailMaintenance(event) {
    event.preventDefault();
    const cfg = getAdminSettingsLengkap();
    cfg.maintenanceTitle = (document.getElementById('cfg-maint-title')?.value || '').trim() || 'Sistem Sedang Dalam Pemeliharaan';
    cfg.maintenanceEta = (document.getElementById('cfg-maint-eta')?.value || '').trim();
    cfg.maintenanceMessage = (document.getElementById('cfg-maint-msg')?.value || '').trim();
    EduDB.set('admin_settings', cfg);

    catatLogAktivitasAdmin('Perbarui Pesan Maintenance', 'Maintenance & Global', cfg.maintenanceTitle);
    showToast('✓ Teks layar Maintenance berhasil disimpan!', 'success');
}

function simpanPengaturanBroadcast(event) {
    event.preventDefault();
    const aktif = Boolean(document.getElementById('cfg-bc-aktif')?.checked);
    const judul = (document.getElementById('cfg-bc-judul')?.value || '').trim();
    const pesan = (document.getElementById('cfg-bc-pesan')?.value || '').trim();
    const target = document.getElementById('cfg-bc-target')?.value || 'semua';
    const tipe = document.getElementById('cfg-bc-tipe')?.value || 'info';

    if (aktif && !pesan) {
        showToast('Isi teks pengumuman terlebih dahulu sebelum mengaktifkannya.', 'warning');
        return;
    }

    const cfg = getAdminSettingsLengkap();
    cfg.broadcastAktif = aktif;
    cfg.broadcastJudul = judul || 'Pengumuman Sekolah';
    cfg.broadcastPesan = pesan;
    cfg.broadcastTarget = target;
    cfg.broadcastTipe = tipe;
    cfg.broadcastUpdatedAt = new Date().toISOString();
    EduDB.set('admin_settings', cfg);

    catatLogAktivitasAdmin(
        aktif ? 'Terbitkan Pengumuman Global' : 'Nonaktifkan Pengumuman Global',
        'Broadcast Banner',
        aktif ? `[${target}] ${cfg.broadcastJudul}` : 'Pengumuman dimatikan'
    );
    showToast(aktif ? '📢 Pengumuman global berhasil diterbitkan!' : 'Pengumuman global dinonaktifkan.', 'success');
    renderAdminPengaturanPage();
}

function simpanIdentitasSekolahAdmin(event) {
    event.preventDefault();
    const cfg = getAdminSettingsLengkap();
    cfg.namaSekolah = (document.getElementById('cfg-sch-nama')?.value || '').trim() || 'Sekolah Dasar Negeri';
    cfg.npsn = (document.getElementById('cfg-sch-npsn')?.value || '').trim();
    cfg.tahunAjaran = (document.getElementById('cfg-sch-ta')?.value || '').trim() || '2026/2027';
    cfg.semesterAktif = document.getElementById('cfg-sch-sem')?.value || '1';
    EduDB.set('admin_settings', cfg);

    // Sinkronkan Tahun Ajaran ke konfigurasi Kokurikuler agar seragam
    if (typeof getKokuConfig === 'function' && typeof saveKokuConfig === 'function') {
        const kokuCfg = getKokuConfig();
        kokuCfg.tahunAjaran = cfg.tahunAjaran;
        saveKokuConfig(kokuCfg);
    }

    catatLogAktivitasAdmin('Perbarui Identitas Sekolah', 'Pengaturan Global', `${cfg.namaSekolah} • TA ${cfg.tahunAjaran} (Sem ${cfg.semesterAktif})`);
    showToast('✓ Identitas sekolah & periode aktif berhasil disimpan!', 'success');
    renderAdminPengaturanPage();
}

function toggleKunciPeriodeNilai(sem, dikunci) {
    const cfg = getAdminSettingsLengkap();
    if (sem === '1') cfg.kunciNilaiSem1 = Boolean(dikunci);
    else cfg.kunciNilaiSem2 = Boolean(dikunci);
    EduDB.set('admin_settings', cfg);

    catatLogAktivitasAdmin(
        dikunci ? `Kunci Nilai Semester ${sem}` : `Buka Kunci Semester ${sem}`,
        'Kunci Periode',
        `Status kunci penilaian Semester ${sem}: ${dikunci ? 'TERKUNCI' : 'TERBUKA'}`
    );
    showToast(
        dikunci ? `🔒 Input nilai Semester ${sem} sekarang DIKUNCI.` : `🔓 Kunci input nilai Semester ${sem} dibuka kembali.`,
        dikunci ? 'warning' : 'success'
    );
    renderAdminPengaturanPage();
}

function bukaPratinjauLayarMaintenance() {
    const cfg = getAdminSettingsLengkap();
    const title = (document.getElementById('cfg-maint-title')?.value || cfg.maintenanceTitle).trim();
    const msg = (document.getElementById('cfg-maint-msg')?.value || cfg.maintenanceMessage).trim();
    const eta = (document.getElementById('cfg-maint-eta')?.value || cfg.maintenanceEta || '').trim();

    const root = document.getElementById('admin-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalAdmin()">
            <div class="modal-box" style="max-width: 540px; text-align:center;" onclick="event.stopPropagation()">
                <div class="adm-maint-preview-icon">🛠️</div>
                <span class="shortcut-tag" style="background:#fee2e2; color:#991b1b;">PRATINJAU LAYAR PENGGUNA</span>
                <h3 style="font-size:1.35rem; margin: 10px 0 8px;">${escapeHtml(title)}</h3>
                <p style="font-size:0.9rem; color:var(--text-secondary); line-height:1.6;">${escapeHtml(msg)}</p>
                ${eta ? `<div class="adm-maint-eta-pill">⏱️ Perkiraan Selesai: <strong>${escapeHtml(eta)}</strong></div>` : ''}
                <div class="modal-actions" style="justify-content:center; margin-top:20px;">
                    <button type="button" class="btn btn-primary" onclick="tutupModalAdmin()">Tutup Pratinjau</button>
                </div>
            </div>
        </div>
    `;
}

// =========================================================
// 4. PENJAGA ROUTER (MAINTENANCE + HALAMAN OFF + BROADCAST + LOCK)
// Dipanggil otomatis dari js/app.js pada setiap perpindahan halaman
// =========================================================
function jalankanGuardAdminDanBroadcast(session, path, params = {}) {
    hapusKunciPeriodeBannerDOM();

    // Admin asli tidak pernah diblokir oleh Maintenance maupun sakelar Halaman
    if (!session || session.role === 'admin') {
        hapusBroadcastBannerDOM();
        return false;
    }

    const cfg = getAdminSettingsLengkap();
    const isImpersonating = Boolean(session.impersonatedByAdmin);

    // 1. Cek Mode Maintenance (berlaku bagi semua non-admin; Admin impersonate tetap boleh inspeksi)
    if (cfg.maintenance && !isImpersonating) {
        hapusBroadcastBannerDOM();
        renderLayarMaintenancePengguna(cfg);
        return true;
    }

    // 2. Cek Sakelar Manajemen Halaman (ON/OFF)
    if (!isImpersonating) {
        const ctrl = getAdminPageControls();
        const ruleMatch = cariRuleHalamanTerkait(path, session.role);
        if (ruleMatch) {
            const ruleState = ctrl.rules[ruleMatch.id];
            if (ruleState && ruleState.enabled === false) {
                const pesan = (ruleState.customMsg && ruleState.customMsg.trim())
                    ? ruleState.customMsg.trim()
                    : ctrl.pesanDefault;
                renderLayarHalamanDinonaktifkan(ruleMatch, pesan, session);
                return true;
            }
        }
    }

    // 3. Tampilkan Pengumuman Global (Broadcast Banner) jika aktif & sesuai target peran
    renderBroadcastBannerGlobal(session, cfg);

    // 4. Cek Kunci Periode Penilaian (Freeze Mode) pada halaman input nilai Guru
    terapkanKunciPeriodeJikaAktif(session, path, params, cfg);

    return false;
}

function cariRuleHalamanTerkait(path, role) {
    const cleanPath = String(path || '');
    for (const item of ADMIN_PAGE_CATALOG) {
        if (item.role !== role) continue;
        for (const prefix of item.prefixes) {
            if (cleanPath === prefix || cleanPath.startsWith(prefix + '/')) {
                return item;
            }
        }
    }
    return null;
}

function renderLayarMaintenancePengguna(cfg) {
    const app = document.getElementById('app');
    if (!app) return;

    app.innerHTML = `
        <div class="adm-blocked-shell">
            <div class="adm-blocked-card">
                <div class="adm-maint-preview-icon">🛠️</div>
                <span class="shortcut-tag" style="background:#fee2e2; color:#991b1b;">MODE MAINTENANCE AKTIF</span>
                <h1>${escapeHtml(cfg.maintenanceTitle)}</h1>
                <p>${escapeHtml(cfg.maintenanceMessage)}</p>
                ${cfg.maintenanceEta ? `
                    <div class="adm-maint-eta-pill">⏱️ Perkiraan Selesai: <strong>${escapeHtml(cfg.maintenanceEta)}</strong></div>
                ` : ''}
                <div class="adm-blocked-actions">
                    <button type="button" class="btn btn-secondary" onclick="window.location.reload()">
                        🔄 Coba Muat Ulang
                    </button>
                    <button type="button" class="btn btn-primary" onclick="keluarDariHalamanBlokir()">
                        ← Kembali ke Halaman Login
                    </button>
                </div>
            </div>
        </div>
    `;
}

function renderLayarHalamanDinonaktifkan(ruleItem, pesan, session) {
    const app = document.getElementById('app');
    if (!app) return;

    const backUrl = session.role === 'guru' ? '/guru/dashboard' : '/';
    const isRootPortalBlocked = ruleItem.id === 'siswa_portal' || ruleItem.id === 'kepsek_portal';

    app.innerHTML = `
        <div class="adm-blocked-shell">
            <div class="adm-blocked-card">
                <div class="adm-maint-preview-icon">🚫</div>
                <span class="shortcut-tag" style="background:#fef3c7; color:#92400e;">AKSES HALAMAN DINONAKTIFKAN</span>
                <h1>${escapeHtml(ruleItem.nama)}</h1>
                <p>${escapeHtml(pesan)}</p>
                <div class="adm-blocked-actions">
                    ${isRootPortalBlocked ? `
                        <button type="button" class="btn btn-primary" onclick="keluarDariHalamanBlokir()">
                            ← Kembali ke Halaman Login
                        </button>
                    ` : `
                        <button type="button" class="btn btn-primary" onclick="navigateTo('${backUrl}')">
                            ← Kembali ke Dashboard
                        </button>
                    `}
                </div>
            </div>
        </div>
    `;
}

function keluarDariHalamanBlokir() {
    hapusBroadcastBannerDOM();
    if (typeof handleLogout === 'function') {
        handleLogout();
    } else {
        EduDB.set('session', null);
        navigateTo('/');
    }
}

// =========================================================
// 5. BROADCAST BANNER GLOBAL & KUNCI PERIODE NILAI
// =========================================================
function renderBroadcastBannerGlobal(session, cfg) {
    if (!cfg.broadcastAktif || !cfg.broadcastPesan) {
        hapusBroadcastBannerDOM();
        return;
    }

    const cocokTarget = cfg.broadcastTarget === 'semua' || cfg.broadcastTarget === session.role;
    if (!cocokTarget) {
        hapusBroadcastBannerDOM();
        return;
    }

    const dismissKey = `edusmart_bc_dismiss_${cfg.broadcastUpdatedAt || 'v1'}`;
    if (sessionStorage.getItem(dismissKey) === '1') {
        hapusBroadcastBannerDOM();
        return;
    }

    let bar = document.getElementById('global-broadcast-banner');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'global-broadcast-banner';
        const impBar = document.getElementById('admin-impersonate-banner');
        if (impBar && impBar.nextSibling) {
            impBar.parentNode.insertBefore(bar, impBar.nextSibling);
        } else if (impBar) {
            impBar.parentNode.appendChild(bar);
        } else {
            document.body.prepend(bar);
        }
    }

    const ikon = cfg.broadcastTipe === 'danger' ? '🚨' : (cfg.broadcastTipe === 'warning' ? '⚠️' : '📢');
    bar.className = `global-bc-bar bc-${cfg.broadcastTipe}`;
    bar.innerHTML = `
        <div class="global-bc-inner">
            <div class="global-bc-text">
                <span>${ikon}</span>
                <div>
                    <strong>${escapeHtml(cfg.broadcastJudul || 'Pengumuman Sekolah')}:</strong>
                    <span>${escapeHtml(cfg.broadcastPesan)}</span>
                </div>
            </div>
            <button type="button" class="global-bc-close" title="Tutup pengumuman"
                onclick="tutupBroadcastSesiIni('${escapeHtml(cfg.broadcastUpdatedAt || 'v1')}')">✕</button>
        </div>
    `;
}

function tutupBroadcastSesiIni(ver) {
    sessionStorage.setItem(`edusmart_bc_dismiss_${ver}`, '1');
    hapusBroadcastBannerDOM();
}

function hapusBroadcastBannerDOM() {
    document.getElementById('global-broadcast-banner')?.remove();
}

// Kunci Periode Penilaian (menonaktifkan tombol simpan di halaman input nilai saat semester dikunci)
function terapkanKunciPeriodeJikaAktif(session, path, params, cfg) {
    if (session.role !== 'guru' || session.impersonatedByAdmin) return;

    const sem = String(params.semester || cfg.semesterAktif || '1');
    const terkunci = (sem === '1' && cfg.kunciNilaiSem1) || (sem === '2' && cfg.kunciNilaiSem2);
    if (!terkunci) return;

    const ruteInputNilai = [
        '/guru/intrakurikuler/presensi',
        '/guru/intrakurikuler/penilaian',
        '/guru/intrakurikuler/penilaian-dpl',
        '/guru/kokurikuler/formatif',
        '/guru/kokurikuler/sumatif',
        '/guru/ekstrakurikuler/presensi',
        '/guru/ekstrakurikuler/penilaian'
    ];

    if (!ruteInputNilai.includes(path)) return;

    // Tampilkan pita kunci dan nonaktifkan tombol simpan setelah halaman selesai dirender
    setTimeout(() => {
        const appMain = document.querySelector('#app main') || document.getElementById('app');
        if (!appMain) return;

        hapusKunciPeriodeBannerDOM();
        const banner = document.createElement('div');
        banner.id = 'adm-period-lock-banner';
        banner.className = 'adm-period-lock-banner';
        banner.innerHTML = `
            🔒 <strong>Periode Penilaian Semester ${sem} Dikunci oleh Administrator.</strong>
            Anda tetap dapat melihat dan mencetak data, namun penyimpanan perubahan nilai dinonaktifkan sementara.
        `;
        appMain.prepend(banner);

        appMain.querySelectorAll('.btn-save-presensi, button[type="submit"]').forEach(btn => {
            btn.disabled = true;
            btn.title = `Periode Semester ${sem} dikunci oleh Administrator`;
        });
    }, 60);
}

function hapusKunciPeriodeBannerDOM() {
    document.getElementById('adm-period-lock-banner')?.remove();
}