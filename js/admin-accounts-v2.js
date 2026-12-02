/* =========================================================
   TAHAP 27: PENDAFTARAN AKUN CERDAS MULTI-SEKOLAH (NPSN/KODE),
   KELAS PARALEL (1A/1B) + FASE OTOMATIS & MANAJEMEN PER SEKOLAH
   ========================================================= */

let adminAkunV2Tab = 'staf';         // 'sekolah' | 'staf' | 'antrean' | 'siswa'
let adminFilterSchoolId = 'semua';
let adminFilterRoleV2 = 'semua';
let adminFilterClassSiswa = 'semua';
let adminSearchV2 = '';

const DAFTAR_TINGKAT_SD = ['I', 'II', 'III', 'IV', 'V', 'VI'];
const DAFTAR_ROMBEL_PARALEL = [
    { val: '',  label: 'Tunggal (Tanpa Huruf)' },
    { val: 'A', label: 'Rombel A' },
    { val: 'B', label: 'Rombel B' },
    { val: 'C', label: 'Rombel C' },
    { val: 'D', label: 'Rombel D' },
    { val: 'E', label: 'Rombel E' }
];

// =========================================================
// 1. HELPER PENGATURAN PENDAFTARAN MANDIRI & CARI SEKOLAH/KELAS
// =========================================================
function isPendaftaranMandiriAktif() {
    const cfg = EduDB.get('admin_settings', {}) || {};
    return cfg.pendaftaranGuruAktif !== false; // Default ON agar siap diuji, bisa dimatikan 1 klik oleh Admin
}

function togglePendaftaranMandiriGuru(aktif) {
    const cfg = typeof getAdminSettingsLengkap === 'function'
        ? getAdminSettingsLengkap()
        : (EduDB.get('admin_settings', {}) || {});
    cfg.pendaftaranGuruAktif = Boolean(aktif);
    EduDB.set('admin_settings', cfg);

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin(
            aktif ? 'Buka Pendaftaran Mandiri Guru' : 'Tutup Pendaftaran Mandiri Guru',
            'Manajemen Akun',
            `Tombol daftar mandiri di halaman login: ${aktif ? 'AKTIF' : 'DISEMBUNYIKAN'}`
        );
    }
    showToast(
        aktif ? '✓ Tombol "Daftar Akun Guru" kini TAMPIL di halaman Login.' : '🔒 Tombol "Daftar Akun Guru" disembunyikan dari halaman Login.',
        aktif ? 'success' : 'info'
    );
    renderAdminAkunPage();
}

function cariSekolahByNpsnAtauNama(npsn, nama) {
    const schools = getDaftarSekolahTerdaftar();
    const cleanNpsn = String(npsn || '').replace(/[^0-9]/g, '');
    const namaKey = normalisasiKunciSekolah(nama || '');

    return schools.find(s =>
        (cleanNpsn && String(s.npsn) === cleanNpsn) ||
        (namaKey && s.namaKey && s.namaKey === namaKey)
    ) || null;
}

function cariSekolahByKodeAtauQuery(query = '') {
    const q = String(query || '').trim();
    if (!q) return null;
    const schools = getDaftarSekolahTerdaftar();
    const qLower = q.toLowerCase();
    const qKey = normalisasiKunciSekolah(q);
    const qNum = q.replace(/[^0-9]/g, '');

    return schools.find(s =>
        (s.joinCode && s.joinCode.toLowerCase() === qLower) ||
        (qNum.length >= 6 && String(s.npsn) === qNum) ||
        (s.namaKey && s.namaKey === qKey) ||
        s.nama.toLowerCase().includes(qLower)
    ) || null;
}

function pastikanSekolahTersedia(npsnInput, namaInput) {
    const cleanNpsn = String(npsnInput || '').replace(/[^0-9]/g, '');
    const namaRapi = formatTitleCaseIndo(namaInput || '');
    if (cleanNpsn.length < 6) {
        return { error: 'NPSN minimal 6–8 digit angka.' };
    }
    if (!namaRapi) {
        return { error: 'Nama resmi sekolah wajib diisi.' };
    }

    const schools = getDaftarSekolahTerdaftar();
    const bentrok = cariSekolahByNpsnAtauNama(cleanNpsn, namaRapi);
    if (bentrok) {
        return { school: bentrok, existed: true };
    }

    const now = new Date().toISOString();
    let joinCode = buatKodeGabungSekolah(namaRapi);
    while (schools.some(s => s.joinCode === joinCode)) {
        joinCode = buatKodeGabungSekolah(namaRapi);
    }

    const baru = {
        id: buatSchoolId(cleanNpsn),
        npsn: cleanNpsn,
        nama: namaRapi,
        namaKey: normalisasiKunciSekolah(namaRapi),
        joinCode,
        createdAt: now,
        updatedAt: now
    };

    schools.push(baru);
    EduDB.set('admin_schools', schools);
    return { school: baru, existed: false };
}

function pastikanRombelTersedia(schoolId, tingkat, rombel = '', waliKelasId = '') {
    const schools = getDaftarSekolahTerdaftar();
    const school = schools.find(s => s.id === schoolId);
    if (!school) return null;

    const t = String(tingkat || 'IV').toUpperCase().trim();
    const r = String(rombel || '').toUpperCase().trim();
    const classId = buatClassId(school.npsn, t, r);

    const classes = getDaftarKelasTerdaftar();
    const idx = classes.findIndex(c => c.id === classId);
    const now = new Date().toISOString();

    if (idx !== -1) {
        if (waliKelasId) {
            classes[idx].waliKelasId = waliKelasId;
            classes[idx].updatedAt = now;
            EduDB.set('admin_classes', classes);
        }
        return classes[idx];
    }

    const kelasBaru = {
        id: classId,
        schoolId: school.id,
        tingkat: t,
        rombel: r,
        namaKelas: formatLabelKelasLengkap(t, r),
        fase: hitungFaseDariTingkat(t),
        waliKelasId: waliKelasId || '',
        createdAt: now,
        updatedAt: now
    };

    classes.push(kelasBaru);
    EduDB.set('admin_classes', classes);

    // Otomatis set kuota JP Kokurikuler sesuai tingkat kelas di ruang data rombel baru
    if (typeof EduDB.setForClass === 'function') {
        const cfgGlobal = EduDB.get('admin_settings', {}) || {};
        EduDB.setForClass(classId, 'kokurikuler_config', {
            kelasSD: t,
            tahunAjaran: cfgGlobal.tahunAjaran || '2026/2027'
        });
    }

    return kelasBaru;
}

// Cek apakah kombinasi [Sekolah + Tingkat + Rombel] sudah memiliki Wali Kelas (aktif / pending)
function cekBentrokWaliKelas(schoolId, tingkat, rombel = '', excludeUserId = '') {
    if (!schoolId || !tingkat) return null;
    const school = getDaftarSekolahTerdaftar().find(s => s.id === schoolId);
    if (!school) return null;

    const targetClassId = buatClassId(school.npsn, tingkat, rombel);
    const users = initAdminUsersIfEmpty();

    return users.find(u =>
        u.id !== excludeUserId &&
        u.role === 'guru' &&
        u.subRole === 'Guru Kelas' &&
        u.status !== 'nonaktif' &&
        (
            u.classId === targetClassId ||
            (u.schoolId === schoolId && String(u.tingkat || u.kelasDiampu) === String(tingkat) && String(u.rombel || '') === String(rombel || ''))
        )
    ) || null;
}

// Cari saran rombel paralel berikutnya yang masih kosong (misal I-A penuh -> sarankan I-B)
function cariRombelKosongBerikutnya(schoolId, tingkat, excludeUserId = '') {
    const urutan = ['A', 'B', 'C', 'D', 'E', ''];
    for (const r of urutan) {
        if (!cekBentrokWaliKelas(schoolId, tingkat, r, excludeUserId)) {
            return r;
        }
    }
    return null;
}

function getLabelMapelDariForm(selectKode, customMulok) {
    if (selectKode === 'MULOK') {
        const sub = formatTitleCaseIndo(customMulok || '');
        return normalisasiMapelSD(sub ? `Muatan Lokal (${sub})` : 'Muatan Lokal');
    }
    return normalisasiMapelSD(selectKode || 'PJOK');
}

// =========================================================
// 2. OVERRIDE HALAMAN MANAJEMEN AKUN (#/admin/akun) — 4 TAB
// =========================================================
function renderAdminAkunPage(params = {}) {
    if (params.tab && ['sekolah', 'staf', 'antrean', 'siswa'].includes(params.tab)) {
        adminAkunV2Tab = params.tab;
    }

    const schools = getDaftarSekolahTerdaftar();
    const classes = getDaftarKelasTerdaftar();
    const users = initAdminUsersIfEmpty();

    const stafList = users.filter(u => u.status !== 'pending');
    const pendingList = users.filter(u => u.status === 'pending');

    // Hitung total siswa dari seluruh rombel lintas sekolah
    let totalSiswaSemuaKelas = 0;
    classes.forEach(c => {
        const sw = typeof EduDB.getForClass === 'function' ? EduDB.getForClass(c.id, 'siswa', []) : [];
        if (Array.isArray(sw)) totalSiswaSemuaKelas += sw.length;
    });

    const regAktif = isPendaftaranMandiriAktif();

    let bodyHTML = '';
    if (adminAkunV2Tab === 'sekolah') {
        bodyHTML = buatTabSekolahDanRombelHTML(schools, classes, stafList);
    } else if (adminAkunV2Tab === 'antrean') {
        bodyHTML = buatTabAntreanGuruV2HTML(pendingList, schools);
    } else if (adminAkunV2Tab === 'siswa') {
        bodyHTML = buatTabAkunSiswaMultiKelasHTML(schools, classes);
    } else {
        bodyHTML = buatTabAkunStafPerSekolahHTML(stafList, schools, classes);
    }

    const content = `
        <!-- SAKELAR PENDAFTARAN MANDIRI GURU DI HALAMAN LOGIN -->
        <section class="panel-card adm-reg-toggle-bar ${regAktif ? 'reg-is-on' : 'reg-is-off'}">
            <div class="adm-reg-toggle-inner">
                <div>
                    <strong>📝 Pendaftaran Mandiri Guru di Halaman Login: ${regAktif ? 'AKTIF (Terbuka)' : 'NONAKTIF (Tersembunyi)'}</strong>
                    <p>
                        ${regAktif
                            ? 'Guru baru dapat mengajukan pendaftaran akun sendiri menggunakan NPSN / Kode Gabung Sekolah, lalu masuk ke tab Antrean untuk Anda setujui.'
                            : 'Hanya Admin yang dapat menambahkan akun guru. Nyalakan sakelar di kanan kapan pun Anda ingin membuka pendaftaran mandiri.'}
                    </p>
                </div>
                <label class="switch-toggle adm-big-switch">
                    <input type="checkbox" ${regAktif ? 'checked' : ''} onchange="togglePendaftaranMandiriGuru(this.checked)">
                    <span class="switch-slider"></span>
                </label>
            </div>
        </section>

        <!-- 4 TAB MANAJEMEN AKUN & MULTI-SEKOLAH -->
        <div class="dpl-mode-bar">
            <div class="rekap-mode-tabs" style="margin-bottom:0;">
                <button type="button" class="mode-tab-btn ${adminAkunV2Tab === 'sekolah' ? 'active' : ''}" onclick="gantiTabAkunV2('sekolah')">
                    🏫 Sekolah & Rombel (${schools.length})
                </button>
                <button type="button" class="mode-tab-btn ${adminAkunV2Tab === 'staf' ? 'active' : ''}" onclick="gantiTabAkunV2('staf')">
                    👨‍🏫 Akun Staf (${stafList.length})
                </button>
                <button type="button" class="mode-tab-btn ${adminAkunV2Tab === 'antrean' ? 'active' : ''}" onclick="gantiTabAkunV2('antrean')">
                    ⏳ Antrean (${pendingList.length})
                </button>
                <button type="button" class="mode-tab-btn ${adminAkunV2Tab === 'siswa' ? 'active' : ''}" onclick="gantiTabAkunV2('siswa')">
                    🎓 Siswa Lintas Kelas (${totalSiswaSemuaKelas})
                </button>
            </div>

            <div class="action-group">
                <button type="button" class="btn btn-secondary" onclick="bukaModalTambahSekolah()">
                    + Sekolah Baru
                </button>
                <button type="button" class="btn btn-primary" onclick="bukaModalFormAkunStaf(null)">
                    + Tambah Akun Guru/Kepsek
                </button>
            </div>
        </div>

        ${bodyHTML}
    `;

    renderAdminLayout({
        activeNav: 'akun',
        title: 'Manajemen Akun, Sekolah & Rombel Paralel',
        subtitle: 'Pengelompokan sekolah anti-typo (NPSN & Kode Gabung), dukungan kelas paralel (1A/1B), ID guru unik, dan persetujuan akun.',
        content
    });
}

function gantiTabAkunV2(tab) {
    adminAkunV2Tab = tab;
    adminSearchV2 = '';
    renderAdminAkunPage();
}

// =========================================================
// TAB 1: SEKOLAH & ROMBEL PARALEL (1A, 1B, FASE OTOMATIS)
// =========================================================
function buatTabSekolahDanRombelHTML(schools, classes, stafList) {
    if (schools.length === 0) {
        return `<section class="empty-page-card"><h2>Belum Ada Sekolah Terdaftar</h2></section>`;
    }

    return `
        <div class="adm-school-stack">
            ${schools.map(sch => {
                const rombelList = classes
                    .filter(c => c.schoolId === sch.id)
                    .sort((a, b) => DAFTAR_TINGKAT_SD.indexOf(a.tingkat) - DAFTAR_TINGKAT_SD.indexOf(b.tingkat) || (a.rombel || '').localeCompare(b.rombel || ''));

                const guruSekolah = stafList.filter(u => u.schoolId === sch.id && u.role !== 'admin');

                return `
                    <section class="panel-card adm-school-card">
                        <div class="adm-school-head">
                            <div>
                                <div class="sesi-badges-row" style="margin-bottom: 6px;">
                                    <span class="day-badge">NPSN: ${escapeHtml(sch.npsn)}</span>
                                    <span class="adm-join-code-pill" title="Bagikan kode ini ke grup WA guru agar tidak salah pilih sekolah">
                                        🔑 Kode Gabung: <strong>${escapeHtml(sch.joinCode)}</strong>
                                    </span>
                                    <span class="bentuk-chip">${rombelList.length} Rombel • ${guruSekolah.length} Staf</span>
                                </div>
                                <h2>🏫 ${escapeHtml(sch.nama)}</h2>
                            </div>

                            <div class="action-group">
                                <button type="button" class="btn-sm btn-soft-neutral" onclick="salinKodeGabungSekolah('${escapeHtml(sch.nama)}', '${escapeHtml(sch.npsn)}', '${escapeHtml(sch.joinCode)}')">
                                    📋 Salin Kode Gabung
                                </button>
                                <button type="button" class="btn-sm btn-soft-primary" onclick="bukaModalTambahRombel('${sch.id}')">
                                    + Tambah Rombel (1A/1B)
                                </button>
                            </div>
                        </div>

                        <div class="adm-rombel-grid">
                            ${rombelList.map(cls => {
                                const wali = stafList.find(u => u.id === cls.waliKelasId || (u.role === 'guru' && u.subRole === 'Guru Kelas' && u.classId === cls.id));
                                const swList = typeof EduDB.getForClass === 'function' ? EduDB.getForClass(cls.id, 'siswa', []) : [];
                                const jdwList = typeof EduDB.getForClass === 'function' ? EduDB.getForClass(cls.id, 'jadwal', []) : [];

                                return `
                                    <article class="adm-rombel-card">
                                        <div class="adm-rombel-top">
                                            <strong>${escapeHtml(cls.namaKelas)}</strong>
                                            <span class="koku-bentuk-pill koku-badge-lintas">${escapeHtml(cls.fase)}</span>
                                        </div>
                                        <div class="adm-rombel-meta">
                                            <div>Wali Kelas: <strong>${wali ? escapeHtml(wali.nama) : '<em>Belum ditetapkan</em>'}</strong></div>
                                            <div>👥 ${Array.isArray(swList) ? swList.length : 0} Siswa • 📅 ${Array.isArray(jdwList) ? jdwList.length : 0} Slot Jadwal</div>
                                            <div class="siswa-cell-sub">ID: <code>${escapeHtml(cls.id)}</code></div>
                                        </div>
                                        <div class="adm-rombel-foot">
                                            ${wali && wali.status === 'aktif' ? `
                                                <button type="button" class="btn-sm btn-soft-success" onclick="masukSebagaiPengguna('staf', '${wali.id}')">
                                                    👁️ Buka Ruang Kelas
                                                </button>
                                            ` : `
                                                <button type="button" class="btn-sm btn-soft-primary" onclick="bukaModalFormAkunStaf(null, '${sch.id}', '${cls.tingkat}', '${cls.rombel}')">
                                                    + Buat Akun Wali
                                                </button>
                                            `}
                                        </div>
                                    </article>
                                `;
                            }).join('') || `<div class="sp-empty-mini">Belum ada rombel kelas pada sekolah ini.</div>`}
                        </div>
                    </section>
                `;
            }).join('')}
        </div>
    `;
}

async function salinKodeGabungSekolah(nama, npsn, kode) {
    const teks = `PENDAFTARAN AKUN GURU\nSekolah: ${nama}\nNPSN: ${npsn}\nKode Gabung: ${kode}\n\nGunakan Kode Gabung atau NPSN tersebut saat mendaftar agar otomatis masuk ke grup sekolah kita.`;
    try {
        await navigator.clipboard.writeText(teks);
    } catch (e) {
        const ta = document.createElement('textarea');
        ta.value = teks;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
    }
    showToast(`✓ Info & Kode Gabung "${kode}" berhasil disalin!`, 'success');
}

// =========================================================
// TAB 2: AKUN STAF TERKELOMPOK PER SEKOLAH
// =========================================================
function buatTabAkunStafPerSekolahHTML(stafList, schools, classes) {
    const q = adminSearchV2.trim().toLowerCase();

    const filterUser = (u) => {
        if (adminFilterSchoolId !== 'semua' && u.role !== 'admin' && u.schoolId !== adminFilterSchoolId) return false;
        if (adminFilterRoleV2 === 'guru_kelas' && !(u.role === 'guru' && u.subRole === 'Guru Kelas')) return false;
        if (adminFilterRoleV2 === 'guru_mapel' && !(u.role === 'guru' && u.subRole === 'Guru Mapel')) return false;
        if (['kepsek', 'admin'].includes(adminFilterRoleV2) && u.role !== adminFilterRoleV2) return false;
        if (q) {
            const hay = `${u.nama} ${u.username} ${u.sekolah || ''} ${u.mapelDiampu || ''} ${u.tingkat || ''}${u.rombel || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    };

    const tersaring = stafList.filter(filterUser);

    // Kelompokkan: Admin Sistem di atas (jika ada), lalu dikelompokkan per schoolId
    const adminSistem = tersaring.filter(u => u.role === 'admin');
    const sekolahTampil = adminFilterSchoolId === 'semua'
        ? schools
        : schools.filter(s => s.id === adminFilterSchoolId);

    const renderTabelStaf = (list) => `
        <div class="table-responsive">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:44px;" class="col-center">No</th>
                        <th style="min-width:210px;">Nama & Penugasan (ID Unik)</th>
                        <th style="width:135px;" class="col-center">Peran</th>
                        <th style="min-width:185px;">Kredensial Login</th>
                        <th style="width:100px;" class="col-center">Status</th>
                        <th style="width:270px;">Aksi</th>
                    </tr>
                </thead>
                <tbody>
                    ${list.map((u, idx) => {
                        const roleBadgeCls = u.role === 'admin'
                            ? 'adm-role-admin'
                            : u.role === 'kepsek'
                                ? 'adm-role-kepsek'
                                : (u.subRole === 'Guru Mapel' ? 'adm-role-mapel' : 'adm-role-guru');

                        const clsObj = classes.find(c => c.id === u.classId);
                        let penugasan = 'Hak Akses Penuh Sistem';
                        if (u.role === 'kepsek') {
                            penugasan = 'Pimpinan Satuan Pendidikan';
                        } else if (u.role === 'guru' && u.subRole === 'Guru Mapel') {
                            penugasan = `Mapel: <strong>${escapeHtml(u.mapelDiampu || '-')}</strong> [${escapeHtml(u.mapelKode || 'MAPEL')}] • ${escapeHtml(u.kelasDiampu || 'Kelas I–VI')}`;
                        } else if (u.role === 'guru') {
                            const lblKls = clsObj ? clsObj.namaKelas : formatLabelKelasLengkap(u.tingkat || u.kelasDiampu || 'IV', u.rombel || '');
                            const fase = clsObj ? clsObj.fase : hitungFaseDariTingkat(u.tingkat || u.kelasDiampu || 'IV');
                            penugasan = `Wali <strong>${escapeHtml(lblKls)}</strong> (${escapeHtml(fase)})`;
                        }

                        return `
                            <tr>
                                <td class="col-center">${idx + 1}</td>
                                <td>
                                    <div class="siswa-cell-name">${escapeHtml(u.nama)} ${u.protected ? `<span class="ek-sifat-tag sifat-wajib">Utama</span>` : ''}</div>
                                    <div class="siswa-cell-sub">${u.jk === 'P' ? 'Perempuan' : 'Laki-laki'} • ${penugasan}</div>
                                    <div class="siswa-cell-sub" style="font-size:0.7rem;">ID: <code>${escapeHtml(u.id)}</code></div>
                                </td>
                                <td class="col-center">
                                    <span class="koku-bentuk-pill ${roleBadgeCls}">${escapeHtml(u.subRole || u.role)}</span>
                                </td>
                                <td>
                                    <div class="adm-cred-inline">
                                        <span>User: <code>${escapeHtml(u.username)}</code></span>
                                        <span>Pass: <code>${escapeHtml(u.password)}</code></span>
                                    </div>
                                </td>
                                <td class="col-center">
                                    ${u.status === 'aktif'
                                        ? `<span class="rekap-status status-done">✓ Aktif</span>`
                                        : `<span class="rekap-status adm-st-off">Nonaktif</span>`}
                                </td>
                                <td>
                                    <div class="action-group">
                                        ${u.role !== 'admin' && u.status === 'aktif' ? `
                                            <button type="button" class="btn-sm btn-soft-success" title="Masuk ke ruang kerja pengguna ini"
                                                onclick="masukSebagaiPengguna('staf', '${u.id}')">
                                                👁️ Masuk
                                            </button>
                                        ` : ''}
                                        <button type="button" class="btn-sm btn-soft-neutral" title="Salin Kredensial"
                                            onclick="bukaModalKredensialUser('staf', '${u.id}')">📋</button>
                                        <button type="button" class="btn-sm btn-soft-primary" onclick="bukaModalFormAkunStaf('${u.id}')">Edit</button>
                                        ${!u.protected ? `
                                            <button type="button" class="btn-sm ${u.status === 'aktif' ? 'btn-soft-neutral' : 'btn-soft-success'}"
                                                onclick="toggleStatusAkunStaf('${u.id}')">
                                                ${u.status === 'aktif' ? 'Bekukan' : 'Aktifkan'}
                                            </button>
                                            <button type="button" class="btn-sm btn-soft-danger" onclick="hapusAkunStaf('${u.id}')">Hapus</button>
                                        ` : ''}
                                    </div>
                                </td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>
        </div>
    `;

    const grupSekolahHTML = sekolahTampil.map(sch => {
        const anggota = tersaring.filter(u => u.role !== 'admin' && u.schoolId === sch.id);
        if (anggota.length === 0 && (q || adminFilterRoleV2 !== 'semua')) return '';

        return `
            <section class="panel-card">
                <div class="panel-header panel-header-flex">
                    <div>
                        <div class="sesi-badges-row" style="margin-bottom:4px;">
                            <span class="day-badge">NPSN: ${escapeHtml(sch.npsn)}</span>
                            <span class="bentuk-chip">Kode Gabung: <strong>${escapeHtml(sch.joinCode)}</strong></span>
                        </div>
                        <h2>🏫 ${escapeHtml(sch.nama)} (${anggota.length} Akun)</h2>
                    </div>
                    <button type="button" class="btn-sm btn-soft-primary" onclick="bukaModalFormAkunStaf(null, '${sch.id}')">
                        + Tambah Guru di Sekolah Ini
                    </button>
                </div>
                ${anggota.length === 0
                    ? `<div class="sp-empty-mini">Belum ada akun staf/guru pada sekolah ini.</div>`
                    : renderTabelStaf(anggota)}
            </section>
        `;
    }).join('');

    return `
        <!-- FILTER SEKOLAH, PERAN & PENCARIAN -->
        <section class="panel-card">
            <div class="form-grid-4">
                <div class="form-group" style="margin-bottom:0;">
                    <label for="adm2-f-sch">Filter Sekolah</label>
                    <select id="adm2-f-sch" class="form-control" onchange="adminFilterSchoolId=this.value; renderAdminAkunPage();">
                        <option value="semua" ${adminFilterSchoolId === 'semua' ? 'selected' : ''}>Semua Sekolah (${schools.length})</option>
                        ${schools.map(s => `<option value="${s.id}" ${adminFilterSchoolId === s.id ? 'selected' : ''}>${escapeHtml(s.nama)} (${s.npsn})</option>`).join('')}
                    </select>
                </div>

                <div class="form-group" style="margin-bottom:0;">
                    <label for="adm2-f-role">Filter Peran</label>
                    <select id="adm2-f-role" class="form-control" onchange="adminFilterRoleV2=this.value; renderAdminAkunPage();">
                        <option value="semua" ${adminFilterRoleV2 === 'semua' ? 'selected' : ''}>Semua Peran</option>
                        <option value="kepsek" ${adminFilterRoleV2 === 'kepsek' ? 'selected' : ''}>Kepala Sekolah</option>
                        <option value="guru_kelas" ${adminFilterRoleV2 === 'guru_kelas' ? 'selected' : ''}>Guru Kelas</option>
                        <option value="guru_mapel" ${adminFilterRoleV2 === 'guru_mapel' ? 'selected' : ''}>Guru Mata Pelajaran</option>
                        <option value="admin" ${adminFilterRoleV2 === 'admin' ? 'selected' : ''}>Administrator</option>
                    </select>
                </div>

                <div class="form-group span-2" style="margin-bottom:0;">
                    <label for="adm2-f-cari">Cari Nama / Username / Mapel / Kelas</label>
                    <input type="text" id="adm2-f-cari" class="form-control" placeholder="Ketik kata kunci pencarian..."
                        value="${escapeHtml(adminSearchV2)}"
                        oninput="adminSearchV2=this.value; renderAdminAkunPage();">
                </div>
            </div>
        </section>

        ${adminSistem.length > 0 ? `
            <section class="panel-card">
                <div class="panel-header">
                    <h2>🛡️ Administrator Sistem (${adminSistem.length})</h2>
                    <p>Akun pengendali lintas seluruh sekolah dan rombel.</p>
                </div>
                ${renderTabelStaf(adminSistem)}
            </section>
        ` : ''}

        ${grupSekolahHTML || `<section class="empty-page-card"><h2>Tidak Ada Akun yang Cocok</h2></section>`}
    `;
}

// =========================================================
// TAB 3: ANTREAN PERSETUJUAN GURU MANDIRI (DENGAN CEK BENTROK)
// =========================================================
function buatTabAntreanGuruV2HTML(pendingList, schools) {
    if (pendingList.length === 0) {
        return `
            <section class="empty-page-card">
                <div class="empty-icon">✅</div>
                <h2>Tidak Ada Antrean Pendaftaran Guru</h2>
                <p>Pendaftaran mandiri guru baru dari halaman Login akan otomatis masuk ke sini lengkap dengan identifikasi NPSN sekolah dan rombelnya.</p>
            </section>
        `;
    }

    return `
        <section class="panel-card">
            <div class="panel-header">
                <h2>Antrean Persetujuan Pendaftaran Guru (${pendingList.length} Pengajuan)</h2>
                <p>Saat disetujui, sistem otomatis membuat rombel baru (jika belum ada), mengikat Wali Kelas, dan men-generate username & password.</p>
            </div>

            <div class="adm-pending-stack">
                ${pendingList.map(u => {
                    const sch = schools.find(s => s.id === u.schoolId);
                    const isGuruKelas = u.subRole === 'Guru Kelas';
                    const bentrok = isGuruKelas && sch
                        ? cekBentrokWaliKelas(sch.id, u.tingkat || u.kelasDiampu, u.rombel || '', u.id)
                        : null;
                    const labelRombel = isGuruKelas
                        ? `${formatLabelKelasLengkap(u.tingkat || u.kelasDiampu, u.rombel || '')} (${u.fase || hitungFaseDariTingkat(u.tingkat || u.kelasDiampu)})`
                        : `${u.mapelDiampu || '-'} • ${u.kelasDiampu || 'Kelas I–VI'}`;

                    return `
                        <article class="adm-pending-card">
                            <div>
                                <div class="sesi-badges-row" style="margin-bottom: 6px;">
                                    <span class="ek-sifat-tag sifat-wajib">⏳ Menunggu Persetujuan</span>
                                    <span class="day-badge">${escapeHtml(u.subRole || 'Guru Kelas')}</span>
                                    ${sch
                                        ? `<span class="bentuk-chip">🏫 ${escapeHtml(sch.nama)} (${sch.npsn})</span>`
                                        : `<span class="koku-bentuk-pill koku-badge-7kaih">+ Sekolah Baru: ${escapeHtml(u.sekolah || '-')} (${escapeHtml(u.pendingNpsn || '-')})</span>`}
                                </div>
                                <h3>${escapeHtml(u.nama)}</h3>
                                <p class="siswa-cell-sub">
                                    JK: <strong>${u.jk === 'P' ? 'Perempuan' : 'Laki-laki'}</strong> •
                                    Penugasan: <strong>${escapeHtml(labelRombel)}</strong>
                                </p>
                                ${bentrok ? `
                                    <div class="adm-conflict-note">
                                        ⚠️ Perhatian: Rombel ini sudah diampu oleh <strong>${escapeHtml(bentrok.nama)}</strong>. Klik Edit sebelum menyetujui atau pindahkan rombelnya.
                                    </div>
                                ` : ''}
                            </div>

                            <div class="action-group">
                                <button type="button" class="btn btn-primary" onclick="setujuiPendaftaranGuru('${u.id}')">
                                    ✓ Setujui & Buat Kredensial
                                </button>
                                <button type="button" class="btn btn-secondary" style="color:#b91c1c;" onclick="tolakPendaftaranGuru('${u.id}')">
                                    ✕ Tolak
                                </button>
                            </div>
                        </article>
                    `;
                }).join('')}
            </div>
        </section>
    `;
}

// =========================================================
// TAB 4: AKUN SISWA LINTAS SEKOLAH & ROMBEL (1A, 1B, IV, DST.)
// =========================================================
function buatTabAkunSiswaMultiKelasHTML(schools, classes) {
    const q = adminSearchV2.trim().toLowerCase();
    const semuaBaris = [];

    classes.forEach(cls => {
        if (adminFilterSchoolId !== 'semua' && cls.schoolId !== adminFilterSchoolId) return;
        if (adminFilterClassSiswa !== 'semua' && cls.id !== adminFilterClassSiswa) return;

        const sch = schools.find(s => s.id === cls.schoolId);
        const listSw = typeof EduDB.getForClass === 'function' ? EduDB.getForClass(cls.id, 'siswa', []) : [];
        if (!Array.isArray(listSw)) return;

        listSw.forEach(sw => {
            if (q) {
                const hay = `${sw.nama} ${sw.nisn || ''} ${sw.username || ''} ${cls.namaKelas} ${sch?.nama || ''}`.toLowerCase();
                if (!hay.includes(q)) return;
            }
            semuaBaris.push({ sw, cls, sch });
        });
    });

    const classesForDropdown = adminFilterSchoolId === 'semua'
        ? classes
        : classes.filter(c => c.schoolId === adminFilterSchoolId);

    const rowsHTML = semuaBaris.length === 0
        ? `<tr><td colspan="5" class="table-empty">Belum ada siswa pada filter sekolah/rombel ini.</td></tr>`
        : semuaBaris.map((item, idx) => `
            <tr>
                <td class="col-center">${idx + 1}</td>
                <td>
                    <div class="siswa-cell-name">${escapeHtml(item.sw.nama)}</div>
                    <div class="siswa-cell-sub">NISN: ${escapeHtml(item.sw.nisn || '-')} • ${item.sw.jk === 'P' ? 'P' : 'L'}</div>
                </td>
                <td>
                    <span class="day-badge">${escapeHtml(item.cls.namaKelas)}</span>
                    <div class="siswa-cell-sub">${escapeHtml(item.sch?.nama || '-')}</div>
                </td>
                <td>
                    <div class="adm-cred-inline">
                        <span>User: <code>${escapeHtml(item.sw.username || '(Belum digenerate)')}</code></span>
                        <span>Pass: <code>${escapeHtml(item.sw.password || '—')}</code></span>
                    </div>
                </td>
                <td>
                    <div class="action-group">
                        <button type="button" class="btn-sm btn-soft-success"
                            onclick="masukSebagaiPengguna('siswa', '${item.sw.id}', '${item.cls.id}')">
                            👁️ Masuk
                        </button>
                        <button type="button" class="btn-sm btn-soft-neutral"
                            onclick="bukaModalKredensialUser('siswa', '${item.sw.id}', '${item.cls.id}')">
                            📋 Salin
                        </button>
                        <button type="button" class="btn-sm btn-soft-primary"
                            onclick="resetSandiSiswaLintasKelas('${item.cls.id}', '${item.sw.id}')">
                            🔄 Reset
                        </button>
                    </div>
                </td>
            </tr>
        `).join('');

    return `
        <section class="panel-card">
            <div class="form-grid-4" style="margin-bottom: 14px;">
                <div class="form-group" style="margin-bottom:0;">
                    <label>Filter Sekolah</label>
                    <select class="form-control" onchange="adminFilterSchoolId=this.value; adminFilterClassSiswa='semua'; renderAdminAkunPage();">
                        <option value="semua" ${adminFilterSchoolId === 'semua' ? 'selected' : ''}>Semua Sekolah</option>
                        ${schools.map(s => `<option value="${s.id}" ${adminFilterSchoolId === s.id ? 'selected' : ''}>${escapeHtml(s.nama)}</option>`).join('')}
                    </select>
                </div>

                <div class="form-group" style="margin-bottom:0;">
                    <label>Filter Rombel / Kelas</label>
                    <select class="form-control" onchange="adminFilterClassSiswa=this.value; renderAdminAkunPage();">
                        <option value="semua" ${adminFilterClassSiswa === 'semua' ? 'selected' : ''}>Semua Rombel (${classesForDropdown.length})</option>
                        ${classesForDropdown.map(c => `<option value="${c.id}" ${adminFilterClassSiswa === c.id ? 'selected' : ''}>${escapeHtml(c.namaKelas)} (${c.fase})</option>`).join('')}
                    </select>
                </div>

                <div class="form-group span-2" style="margin-bottom:0;">
                    <label>Cari Nama / NISN Siswa</label>
                    <input type="text" class="form-control" placeholder="Ketik nama atau NISN..."
                        value="${escapeHtml(adminSearchV2)}"
                        oninput="adminSearchV2=this.value; renderAdminAkunPage();">
                </div>
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:46px;" class="col-center">No</th>
                            <th style="min-width:190px;">Nama Siswa & NISN</th>
                            <th style="min-width:170px;">Rombel & Sekolah</th>
                            <th style="min-width:185px;">Kredensial</th>
                            <th style="width:235px;">Aksi Admin</th>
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

function resetSandiSiswaLintasKelas(classId, siswaId) {
    if (typeof EduDB.getForClass !== 'function') return;
    const list = EduDB.getForClass(classId, 'siswa', []);
    const idx = list.findIndex(s => s.id === siswaId);
    if (idx === -1) return;

    const sw = list[idx];
    if (!confirm(`Reset password login siswa "${sw.nama}"?`)) return;

    if (!sw.username) sw.username = buatUsernameOtomatis(sw.nama, 'siswa');
    sw.password = buatPasswordOtomatis(6).toLowerCase();
    EduDB.setForClass(classId, 'siswa', list);

    catatLogAktivitasAdmin('Reset Sandi Siswa', 'Manajemen Akun', `${sw.nama} (${classId})`);
    showToast(`✓ Password "${sw.nama}" berhasil direset!`, 'success');
    renderAdminAkunPage();
    bukaModalKredensialUser('siswa', sw.id, classId);
}

// =========================================================
// 3. MODAL TAMBAH SEKOLAH & TAMBAH ROMBEL PARALEL (1A, 1B)
// =========================================================
function bukaModalTambahSekolah() {
    const root = document.getElementById('admin-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalAdmin()">
            <div class="modal-box" style="max-width: 480px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">MULTI-SEKOLAH (ANTI-TYPO)</span>
                        <h3>🏫 Daftarkan Sekolah Baru</h3>
                        <p>Pengelompokan sekolah dikunci menggunakan NPSN unik & Kode Gabung otomatis.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalAdmin()">✕</button>
                </div>

                <form onsubmit="simpanSekolahBaruAdmin(event)">
                    <div class="form-group">
                        <label for="adm-sch-npsn">NPSN Sekolah (8 Digit Angka) *</label>
                        <input type="text" id="adm-sch-npsn" class="form-control" pattern="[0-9]{6,10}"
                            placeholder="Contoh: 50203314" required>
                    </div>
                    <div class="form-group">
                        <label for="adm-sch-nama">Nama Resmi Sekolah *</label>
                        <input type="text" id="adm-sch-nama" class="form-control"
                            placeholder="Contoh: SDN 2 Sabedo" required>
                        <span class="field-hint">Penulisan huruf besar/kecil otomatis dirapikan agar konsisten.</span>
                    </div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalAdmin()">Batal</button>
                        <button type="submit" class="btn btn-primary">✓ Simpan Sekolah</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function simpanSekolahBaruAdmin(event) {
    event.preventDefault();
    const npsn = document.getElementById('adm-sch-npsn')?.value || '';
    const nama = document.getElementById('adm-sch-nama')?.value || '';

    const hasil = pastikanSekolahTersedia(npsn, nama);
    if (hasil.error) {
        showToast(hasil.error, 'warning');
        return;
    }
    if (hasil.existed) {
        showToast(`Sekolah dengan NPSN/nama serupa sudah terdaftar: "${hasil.school.nama}" (${hasil.school.npsn}).`, 'warning');
        return;
    }

    // Buat 1 rombel awal default agar sekolah siap digunakan
    pastikanRombelTersedia(hasil.school.id, 'I', 'A', '');
    catatLogAktivitasAdmin('Tambah Sekolah Baru', 'Manajemen Sekolah', `${hasil.school.nama} (NPSN ${hasil.school.npsn}, Kode ${hasil.school.joinCode})`);
    tutupModalAdmin();
    showToast(`✓ Sekolah "${hasil.school.nama}" ditambahkan! Kode Gabung: ${hasil.school.joinCode}`, 'success');
    adminAkunV2Tab = 'sekolah';
    renderAdminAkunPage();
}

function bukaModalTambahRombel(schoolId) {
    const sch = getDaftarSekolahTerdaftar().find(s => s.id === schoolId);
    if (!sch) return;
    const root = document.getElementById('admin-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalAdmin()">
            <div class="modal-box" style="max-width: 460px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">${escapeHtml(sch.nama)}</span>
                        <h3>+ Tambah Rombel / Kelas Paralel</h3>
                        <p>Tambahkan kelas tunggal atau paralel (misal 1A, 1B, 4A, 4B) dengan ruang data terisolasi.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalAdmin()">✕</button>
                </div>

                <form onsubmit="simpanRombelBaruAdmin(event, '${sch.id}')">
                    <div class="form-grid-2">
                        <div class="form-group">
                            <label for="adm-rmb-tingkat">Tingkat Kelas *</label>
                            <select id="adm-rmb-tingkat" class="form-control" onchange="perbaruiPreviewRombelModal()">
                                ${DAFTAR_TINGKAT_SD.map(t => `<option value="${t}">Kelas ${t}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="adm-rmb-huruf">Rombel / Paralel</label>
                            <select id="adm-rmb-huruf" class="form-control" onchange="perbaruiPreviewRombelModal()">
                                ${DAFTAR_ROMBEL_PARALEL.map(r => `<option value="${r.val}">${r.label}</option>`).join('')}
                            </select>
                        </div>
                    </div>

                    <div id="adm-rmb-preview" class="adm-fase-auto-box"></div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalAdmin()">Batal</button>
                        <button type="submit" class="btn btn-primary">✓ Buat Rombel</button>
                    </div>
                </form>
            </div>
        </div>
    `;
    perbaruiPreviewRombelModal();
}

function perbaruiPreviewRombelModal() {
    const t = document.getElementById('adm-rmb-tingkat')?.value || 'I';
    const r = document.getElementById('adm-rmb-huruf')?.value || '';
    const box = document.getElementById('adm-rmb-preview');
    if (!box) return;
    box.innerHTML = `
        <strong>${formatLabelKelasLengkap(t, r)}</strong> •
        <span class="koku-bentuk-pill koku-badge-lintas">${hitungFaseDariTingkat(t)}</span> •
        Kuota Kokurikuler: <strong>${hitungKuotaJpDariTingkat(t)} JP/tahun</strong>
    `;
}

function simpanRombelBaruAdmin(event, schoolId) {
    event.preventDefault();
    const t = document.getElementById('adm-rmb-tingkat')?.value || 'I';
    const r = document.getElementById('adm-rmb-huruf')?.value || '';
    const sch = getDaftarSekolahTerdaftar().find(s => s.id === schoolId);
    if (!sch) return;

    const targetId = buatClassId(sch.npsn, t, r);
    const sudahAda = getDaftarKelasTerdaftar(schoolId).some(c => c.id === targetId);
    if (sudahAda) {
        showToast(`${formatLabelKelasLengkap(t, r)} sudah ada di ${sch.nama}. Pilih huruf rombel lain.`, 'warning');
        return;
    }

    const cls = pastikanRombelTersedia(schoolId, t, r, '');
    catatLogAktivitasAdmin('Tambah Rombel Baru', 'Manajemen Sekolah', `${cls.namaKelas} (${cls.fase}) di ${sch.nama}`);
    tutupModalAdmin();
    showToast(`✓ ${cls.namaKelas} berhasil dibuat di ${sch.nama}!`, 'success');
    renderAdminAkunPage();
}

// =========================================================
// 4. OVERRIDE MODAL TAMBAH/EDIT AKUN STAF (MULTI-SEKOLAH + PARALEL)
// =========================================================
function bukaModalFormAkunStaf(userId = null, preSchoolId = null, preTingkat = null, preRombel = null) {
    const users = initAdminUsersIfEmpty();
    const schools = getDaftarSekolahTerdaftar();
    const ex = userId ? users.find(u => u.id === userId) : null;
    const isEdit = Boolean(ex);

    const roleSelectVal = ex
        ? (ex.role === 'guru' ? (ex.subRole === 'Guru Mapel' ? 'guru_mapel' : 'guru_kelas') : ex.role)
        : 'guru_kelas';

    const schoolVal = ex?.schoolId || preSchoolId || schools[0]?.id || '';
    const tingkatVal = ex?.tingkat || (DAFTAR_TINGKAT_SD.includes(ex?.kelasDiampu) ? ex.kelasDiampu : (preTingkat || 'IV'));
    const rombelVal = ex ? (ex.rombel || '') : (preRombel ?? '');
    const mapelKodeVal = ex?.mapelKode?.startsWith('MULOK') ? 'MULOK' : (ex?.mapelKode || 'PJOK');
    const mulokSubVal = ex?.mapelKode?.startsWith('MULOK_') ? ex.mapelDiampu.replace(/^Muatan Lokal\s*\(|\)$/g, '') : '';

    const root = document.getElementById('admin-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalAdmin()">
            <div class="modal-box adm-modal-compact" style="max-width: 560px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">MANAJEMEN AKUN MULTI-SEKOLAH</span>
                        <h3>${isEdit ? 'Edit Profil & Penugasan Akun' : 'Tambah Akun Staf Baru'}</h3>
                        <p>${isEdit ? `ID Unik: ${ex.id} • Perubahan tidak memengaruhi akun lain.` : 'Tetapkan sekolah, rombel paralel, atau mata pelajaran baku.'}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalAdmin()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="simpanAkunStafAdmin(event, '${ex ? ex.id : ''}')">
                    <div class="adm-modal-scroll">
                        <div class="form-grid-2">
                            <div class="form-group">
                                <label for="adm-f-nama">Nama Lengkap (Beserta Gelar) *</label>
                                <input type="text" id="adm-f-nama" class="form-control"
                                    placeholder="Contoh: Ibu Husnaini, S.Pd.SD"
                                    value="${escapeHtml(ex?.nama || '')}" required>
                            </div>

                            <div class="form-group">
                                <label for="adm-f-jk">Jenis Kelamin</label>
                                <select id="adm-f-jk" class="form-control">
                                    <option value="L" ${(ex?.jk || 'L') === 'L' ? 'selected' : ''}>Laki-laki</option>
                                    <option value="P" ${ex?.jk === 'P' ? 'selected' : ''}>Perempuan</option>
                                </select>
                            </div>
                        </div>

                        <div class="form-grid-2">
                            <div class="form-group">
                                <label for="adm-f-role">Peran Pengguna *</label>
                                <select id="adm-f-role" class="form-control" onchange="perbaruiFormAkunV2('${ex ? ex.id : ''}')" ${ex?.protected ? 'disabled' : ''}>
                                    <option value="guru_kelas" ${roleSelectVal === 'guru_kelas' ? 'selected' : ''}>Guru Kelas (SD)</option>
                                    <option value="guru_mapel" ${roleSelectVal === 'guru_mapel' ? 'selected' : ''}>Guru Mata Pelajaran</option>
                                    <option value="kepsek" ${roleSelectVal === 'kepsek' ? 'selected' : ''}>Kepala Sekolah</option>
                                    <option value="admin" ${roleSelectVal === 'admin' ? 'selected' : ''}>Administrator</option>
                                </select>
                            </div>

                            <div class="form-group" id="adm-v2-wrap-school">
                                <label for="adm-f-school">Sekolah (NPSN) *</label>
                                <select id="adm-f-school" class="form-control" onchange="perbaruiFormAkunV2('${ex ? ex.id : ''}')">
                                    ${schools.map(s => `
                                        <option value="${s.id}" ${s.id === schoolVal ? 'selected' : ''}>${escapeHtml(s.nama)} (${s.npsn})</option>
                                    `).join('')}
                                </select>
                            </div>
                        </div>

                        <!-- KHUSUS GURU KELAS -->
                        <div id="adm-v2-wrap-gk" class="koku-subpanel adm-compact-subpanel">
                            <div class="form-grid-2">
                                <div class="form-group">
                                    <label for="adm-f-tingkat">Tingkat Kelas *</label>
                                    <select id="adm-f-tingkat" class="form-control" onchange="perbaruiFormAkunV2('${ex ? ex.id : ''}')">
                                        ${DAFTAR_TINGKAT_SD.map(t => `<option value="${t}" ${t === tingkatVal ? 'selected' : ''}>Kelas ${t}</option>`).join('')}
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label for="adm-f-rombel">Rombel / Paralel</label>
                                    <select id="adm-f-rombel" class="form-control" onchange="perbaruiFormAkunV2('${ex ? ex.id : ''}')">
                                        ${DAFTAR_ROMBEL_PARALEL.map(r => `<option value="${r.val}" ${r.val === rombelVal ? 'selected' : ''}>${r.label}</option>`).join('')}
                                    </select>
                                </div>
                            </div>
                            <div id="adm-v2-fase-info" class="adm-fase-auto-box"></div>
                            <div id="adm-v2-conflict-box"></div>
                        </div>

                        <!-- KHUSUS GURU MAPEL -->
                        <div id="adm-v2-wrap-gm" class="koku-subpanel adm-compact-subpanel" style="display:none;">
                            <div class="form-grid-2">
                                <div class="form-group">
                                    <label for="adm-f-mapel-kode">Mata Pelajaran Baku *</label>
                                    <select id="adm-f-mapel-kode" class="form-control" onchange="perbaruiFormAkunV2('${ex ? ex.id : ''}')">
                                        ${MAPEL_BAKU_SD.map(m => `<option value="${m.kode}" ${m.kode === mapelKodeVal ? 'selected' : ''}>${escapeHtml(m.namaResmi)} (${m.kode})</option>`).join('')}
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label for="adm-f-cakupan">Cakupan Kelas</label>
                                    <select id="adm-f-cakupan" class="form-control">
                                        ${['Kelas I–VI', 'Kelas I–III (Fase A–B)', 'Kelas IV–VI (Fase B–C)'].map(c => `
                                            <option value="${c}" ${(ex?.kelasDiampu || 'Kelas I–VI') === c ? 'selected' : ''}>${c}</option>
                                        `).join('')}
                                    </select>
                                </div>
                            </div>
                            <div class="form-group" id="adm-v2-mulok-sub-wrap" style="margin-bottom:0; display:none;">
                                <label for="adm-f-mulok-sub">Nama Khusus Muatan Lokal</label>
                                <input type="text" id="adm-f-mulok-sub" class="form-control"
                                    placeholder="Contoh: Bahasa Daerah / BTQ / Budaya Lokal"
                                    value="${escapeHtml(mulokSubVal)}">
                            </div>
                        </div>

                        <!-- KREDENSIAL LOGIN -->
                        <div class="koku-subpanel adm-compact-subpanel" style="margin-bottom: 2px;">
                            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
                                <label class="koku-subpanel-title" style="margin-bottom:0;">Kredensial Login</label>
                                <button type="button" class="btn-sm btn-soft-primary" onclick="isiOtomatisKredensialForm()">
                                    🎲 Generate Otomatis
                                </button>
                            </div>
                            <div class="form-grid-2">
                                <div class="form-group" style="margin-bottom:0;">
                                    <label for="adm-f-user">Username *</label>
                                    <input type="text" id="adm-f-user" class="form-control" placeholder="tanpa spasi"
                                        value="${escapeHtml(ex?.username || '')}" required>
                                </div>
                                <div class="form-group" style="margin-bottom:0;">
                                    <label for="adm-f-pass">Password *</label>
                                    <input type="text" id="adm-f-pass" class="form-control" placeholder="minimal 5 karakter"
                                        value="${escapeHtml(ex?.password || '')}" required>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalAdmin()">Batal</button>
                        <button type="submit" class="btn btn-primary">✓ ${isEdit ? 'Simpan Perubahan' : 'Buat Akun'}</button>
                    </div>
                </form>
            </div>
        </div>
    `;

    perbaruiFormAkunV2(ex ? ex.id : '');
}

function perbaruiFormAkunV2(excludeUserId = '') {
    const roleVal = document.getElementById('adm-f-role')?.value || 'guru_kelas';
    const wrapSch = document.getElementById('adm-v2-wrap-school');
    const wrapGk = document.getElementById('adm-v2-wrap-gk');
    const wrapGm = document.getElementById('adm-v2-wrap-gm');

    if (wrapSch) wrapSch.style.display = roleVal === 'admin' ? 'none' : '';
    if (wrapGk) wrapGk.style.display = roleVal === 'guru_kelas' ? '' : 'none';
    if (wrapGm) wrapGm.style.display = roleVal === 'guru_mapel' ? '' : 'none';

    if (roleVal === 'guru_kelas') {
        const schId = document.getElementById('adm-f-school')?.value || '';
        const t = document.getElementById('adm-f-tingkat')?.value || 'IV';
        const r = document.getElementById('adm-f-rombel')?.value || '';
        const faseBox = document.getElementById('adm-v2-fase-info');
        const conflictBox = document.getElementById('adm-v2-conflict-box');

        if (faseBox) {
            faseBox.innerHTML = `
                Otomatis terkunci: <strong>${formatLabelKelasLengkap(t, r)}</strong> •
                <span class="koku-bentuk-pill koku-badge-lintas">${hitungFaseDariTingkat(t)}</span> •
                Kokurikuler <strong>${hitungKuotaJpDariTingkat(t)} JP/th</strong>
            `;
        }

        if (conflictBox) {
            const bentrok = cekBentrokWaliKelas(schId, t, r, excludeUserId);
            if (bentrok) {
                const saran = cariRombelKosongBerikutnya(schId, t, excludeUserId);
                conflictBox.innerHTML = `
                    <div class="adm-conflict-note" style="margin-top:8px;">
                        ⚠️ <strong>${formatLabelKelasLengkap(t, r)}</strong> sudah diampu oleh <strong>${escapeHtml(bentrok.nama)}</strong>.
                        ${saran !== null ? `
                            <button type="button" class="btn-sm btn-soft-primary" style="margin-left:6px;"
                                onclick="document.getElementById('adm-f-rombel').value='${saran}'; perbaruiFormAkunV2('${excludeUserId}');">
                                Pindah ke ${formatLabelKelasLengkap(t, saran)}
                            </button>
                        ` : ''}
                    </div>
                `;
            } else {
                conflictBox.innerHTML = '';
            }
        }
    }

    if (roleVal === 'guru_mapel') {
        const mk = document.getElementById('adm-f-mapel-kode')?.value || '';
        const subWrap = document.getElementById('adm-v2-mulok-sub-wrap');
        if (subWrap) subWrap.style.display = mk === 'MULOK' ? '' : 'none';
    }
}

function simpanAkunStafAdmin(event, editId) {
    event.preventDefault();
    const users = initAdminUsersIfEmpty();
    const schools = getDaftarSekolahTerdaftar();

    const nama = (document.getElementById('adm-f-nama')?.value || '').trim();
    const jk = document.getElementById('adm-f-jk')?.value || 'L';
    const roleSel = document.getElementById('adm-f-role')?.value || 'guru_kelas';
    const schoolId = document.getElementById('adm-f-school')?.value || schools[0]?.id || '';
    const schoolObj = schools.find(s => s.id === schoolId) || schools[0];
    const username = (document.getElementById('adm-f-user')?.value || '').trim().toLowerCase().replace(/\s+/g, '');
    const password = (document.getElementById('adm-f-pass')?.value || '').trim();

    if (!nama || !username || !password) {
        showToast('Nama, username, dan password wajib diisi.', 'warning');
        return;
    }

    if (users.some(u => u.username.toLowerCase() === username && u.id !== editId)) {
        showToast(`Username "${username}" sudah digunakan akun lain.`, 'error');
        return;
    }

    let role = 'guru';
    let subRole = 'Guru Kelas';
    let tingkat = '-';
    let rombel = '';
    let fase = '-';
    let kelasDiampu = '-';
    let classId = '';
    let mapelKode = '';
    let mapelDiampu = '-';

    if (roleSel === 'admin') {
        role = 'admin';
        subRole = 'Administrator';
    } else if (roleSel === 'kepsek') {
        role = 'kepsek';
        subRole = 'Kepala Sekolah';
        kelasDiampu = 'Semua Kelas';
    } else if (roleSel === 'guru_kelas') {
        role = 'guru';
        subRole = 'Guru Kelas';
        tingkat = document.getElementById('adm-f-tingkat')?.value || 'IV';
        rombel = document.getElementById('adm-f-rombel')?.value || '';

        const bentrok = cekBentrokWaliKelas(schoolObj.id, tingkat, rombel, editId);
        if (bentrok) {
            showToast(`Bentrok Wali Kelas! ${formatLabelKelasLengkap(tingkat, rombel)} sudah diampu oleh ${bentrok.nama}. Pilih rombel paralel lain (A/B/C).`, 'error');
            return;
        }

        fase = hitungFaseDariTingkat(tingkat);
        kelasDiampu = rombel ? `${tingkat}-${rombel}` : tingkat;
        classId = buatClassId(schoolObj.npsn, tingkat, rombel);
    } else if (roleSel === 'guru_mapel') {
        role = 'guru';
        subRole = 'Guru Mapel';
        const mk = document.getElementById('adm-f-mapel-kode')?.value || 'PJOK';
        const mulokSub = document.getElementById('adm-f-mulok-sub')?.value || '';
        const infoM = getLabelMapelDariForm(mk, mulokSub);
        mapelKode = infoM.kode;
        mapelDiampu = infoM.namaResmi;
        kelasDiampu = document.getElementById('adm-f-cakupan')?.value || 'Kelas I–VI';
    }

    const now = new Date().toISOString();
    const finalUserId = editId || ('usr_' + Date.now() + '_' + Math.floor(Math.random() * 1000));

    // Pastikan rombel paralel tersedia di admin_classes saat menyimpan Guru Kelas
    if (role === 'guru' && subRole === 'Guru Kelas' && schoolObj) {
        pastikanRombelTersedia(schoolObj.id, tingkat, rombel, finalUserId);
    }

    if (editId) {
        const idx = users.findIndex(u => u.id === editId);
        if (idx !== -1) {
            const lama = users[idx];
            users[idx] = {
                ...lama,
                nama,
                jk,
                role: lama.protected ? 'admin' : role,
                subRole: lama.protected ? 'Administrator' : subRole,
                schoolId: lama.protected ? lama.schoolId : (schoolObj?.id || ''),
                sekolah: lama.protected ? lama.sekolah : (schoolObj?.nama || ''),
                tingkat,
                rombel,
                fase,
                kelasDiampu,
                classId,
                mapelKode,
                mapelDiampu,
                username,
                password,
                updatedAt: now
            };
            EduDB.set('admin_users', users);
            catatLogAktivitasAdmin('Edit Akun', 'Manajemen Akun', `Memperbarui ${nama} (ID: ${editId})`);
            tutupModalAdmin();
            showToast(`✓ Profil "${nama}" diperbarui tanpa mengubah data guru lain.`, 'success');
            renderAdminAkunPage();
        }
    } else {
        const baru = {
            id: finalUserId,
            nama,
            jk,
            role,
            subRole,
            schoolId: role === 'admin' ? '' : (schoolObj?.id || ''),
            sekolah: role === 'admin' ? '' : (schoolObj?.nama || ''),
            tingkat,
            rombel,
            fase,
            kelasDiampu,
            classId,
            mapelKode,
            mapelDiampu,
            username,
            password,
            status: 'aktif',
            protected: false,
            createdAt: now,
            updatedAt: now
        };
        users.push(baru);
        EduDB.set('admin_users', users);
        catatLogAktivitasAdmin('Tambah Akun Baru', 'Manajemen Akun', `${subRole}: ${nama} (${schoolObj?.nama || 'Admin'})`);
        tutupModalAdmin();
        showToast(`✓ Akun "${nama}" berhasil dibuat!`, 'success');
        renderAdminAkunPage();
        bukaModalKredensialUser('staf', baru.id);
    }
}

// =========================================================
// 5. OVERRIDE PERSETUJUAN ANTREAN GURU (AUTO BUAT SEKOLAH & ROMBEL)
// =========================================================
function setujuiPendaftaranGuru(userId) {
    const users = initAdminUsersIfEmpty();
    const idx = users.findIndex(u => u.id === userId);
    if (idx === -1) return;

    const u = users[idx];

    // 1. Jika pengajuan membawa sekolah baru, buat entri sekolahnya sekarang
    let sch = getDaftarSekolahTerdaftar().find(s => s.id === u.schoolId);
    if (!sch && u.pendingNpsn && u.sekolah) {
        const resSch = pastikanSekolahTersedia(u.pendingNpsn, u.sekolah);
        if (resSch.error) {
            showToast(resSch.error, 'error');
            return;
        }
        sch = resSch.school;
        u.schoolId = sch.id;
        u.sekolah = sch.nama;
    }

    // 2. Cek bentrok wali kelas sekali lagi sebelum mengaktifkan
    if (u.subRole === 'Guru Kelas' && sch) {
        const t = u.tingkat || u.kelasDiampu || 'IV';
        const r = u.rombel || '';
        const bentrok = cekBentrokWaliKelas(sch.id, t, r, u.id);
        if (bentrok) {
            showToast(`Tidak bisa disetujui: ${formatLabelKelasLengkap(t, r)} di ${sch.nama} sudah diampu oleh ${bentrok.nama}.`, 'error');
            return;
        }
        const cls = pastikanRombelTersedia(sch.id, t, r, u.id);
        if (cls) {
            u.classId = cls.id;
            u.tingkat = cls.tingkat;
            u.rombel = cls.rombel;
            u.fase = cls.fase;
        }
    }

    // 3. Generate kredensial unik
    let username = buatUsernameOtomatis(u.nama, 'guru');
    while (users.some(x => x.username.toLowerCase() === username.toLowerCase())) {
        username = buatUsernameOtomatis(u.nama, 'guru');
    }

    u.username = username;
    u.password = buatPasswordOtomatis(8);
    u.status = 'aktif';
    delete u.pendingNpsn;
    u.updatedAt = new Date().toISOString();

    EduDB.set('admin_users', users);
    catatLogAktivitasAdmin('Setujui Pendaftaran Guru', 'Manajemen Akun', `${u.nama} (${u.sekolah}) → user: ${u.username}`);

    showToast(`✓ "${u.nama}" disetujui & kredensial berhasil dibuat!`, 'success');
    adminAkunV2Tab = 'staf';
    renderAdminAkunPage();
    bukaModalKredensialUser('staf', u.id);
}

// =========================================================
// 6. OVERRIDE TOMBOL LOGIN & FORMULIR DAFTAR MANDIRI CERDAS
// =========================================================
function pasangTombolAdminPadaLogin() {
    initAdminUsersIfEmpty();
    hapusBannerImpersonasiDOM();
    if (typeof hapusBroadcastBannerDOM === 'function') hapusBroadcastBannerDOM();

    document.getElementById('adm-login-ext-bar')?.remove();
    document.getElementById('adm-login-modal-root')?.remove();

    const targetHost = document.querySelector('.login-card') || document.querySelector('.login-box') || document.getElementById('app');
    if (!targetHost) return;

    // Hanya tampilkan 1 tombol akses Admin/Staf (tanpa tombol daftar duplikat)
    const bar = document.createElement('div');
    bar.id = 'adm-login-ext-bar';
    bar.className = 'adm-login-ext-bar';
    bar.innerHTML = `
        <div class="adm-login-divider"><span>Akses Administrator</span></div>
        <div class="adm-login-ext-btns" style="grid-template-columns: 1fr;">
            <button type="button" class="adm-ext-btn adm-ext-dark" onclick="bukaModalLoginAdminDanStaf()">
                🛡️ Login Admin / Akun Staf
            </button>
        </div>
    `;
    targetHost.appendChild(bar);

    const modalRoot = document.createElement('div');
    modalRoot.id = 'adm-login-modal-root';
    document.getElementById('app')?.appendChild(modalRoot);

    // Sambungkan tombol/tautan "Daftar Akun" bawaan di bawah kolom password (mode Login Guru)
    hubungkanTombolDaftarGuruBawaan();
    setTimeout(hubungkanTombolDaftarGuruBawaan, 80);

    // Pantau jika pengguna berpindah tab peran di halaman login agar tautan "Daftar Akun" tetap tersambung
    if (!targetHost.dataset.v27RoleWatch) {
        targetHost.dataset.v27RoleWatch = '1';
        targetHost.addEventListener('click', () => {
            setTimeout(hubungkanTombolDaftarGuruBawaan, 60);
        });
    }
}

function hubungkanTombolDaftarGuruBawaan() {
    const loginHost = document.querySelector('.login-card') || document.querySelector('.login-box') || document.getElementById('app');
    if (!loginHost) return;

    const regAktif = isPendaftaranMandiriAktif();
    const kandidat = loginHost.querySelectorAll('a, button, span[onclick], div[onclick]');

    kandidat.forEach(el => {
        if (el.closest('#adm-login-ext-bar') || el.closest('#adm-login-modal-root')) return;

        const teks = (el.textContent || '').trim().toLowerCase();
        const oc = (el.getAttribute('onclick') || '').toLowerCase();
        const href = (el.getAttribute('href') || '').toLowerCase();

        const isTombolDaftar =
            teks.includes('daftar') ||
            oc.includes('daftar') ||
            oc.includes('register') ||
            href.includes('daftar') ||
            href.includes('register');

        if (!isTombolDaftar) return;

        const wrapper = el.closest('p, .register-link, .login-register, .auth-switch, .form-footer') || el;
        if (!regAktif) {
            if (wrapper && wrapper !== loginHost && !wrapper.querySelector('input, button[type="submit"]')) {
                wrapper.style.display = 'none';
            } else {
                el.style.display = 'none';
            }
            return;
        } else {
            if (wrapper && wrapper !== loginHost) wrapper.style.display = '';
            el.style.display = '';
        }

        if (el.dataset.v27DaftarBound === '1') return;
        el.dataset.v27DaftarBound = '1';
        el.removeAttribute('onclick');
        if (el.tagName === 'A') el.setAttribute('href', 'javascript:void(0)');

        el.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (!document.getElementById('adm-login-modal-root')) {
                const mr = document.createElement('div');
                mr.id = 'adm-login-modal-root';
                document.getElementById('app')?.appendChild(mr);
            }
            bukaModalDaftarGuruMandiri();
        }, true);
    });
}

function bukaModalDaftarGuruMandiri() {
    const schools = getDaftarSekolahTerdaftar();
    const root = document.getElementById('adm-login-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalLoginExt()">
            <div class="modal-box modal-box-lg" style="max-width: 560px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">PENDAFTARAN GURU BARU • MULTI-SEKOLAH</span>
                        <h3>📝 Daftar Akun Guru</h3>
                        <p>Pilih sekolah menggunakan NPSN / Kode Gabung agar otomatis masuk ke kelompok sekolah Anda tanpa salah ketik.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalLoginExt()">✕</button>
                </div>

                <form onsubmit="simpanDaftarGuruMandiri(event)">
                    <!-- IDENTITAS GURU -->
                    <div class="form-grid-2">
                        <div class="form-group">
                            <label for="reg2-nama">Nama Lengkap (Beserta Gelar) *</label>
                            <input type="text" id="reg2-nama" class="form-control" placeholder="Contoh: Ibu Kamariah, S.Pd" required>
                        </div>
                        <div class="form-group">
                            <label for="reg2-jk">Jenis Kelamin *</label>
                            <select id="reg2-jk" class="form-control">
                                <option value="L">Laki-laki</option>
                                <option value="P">Perempuan</option>
                            </select>
                        </div>
                    </div>

                    <!-- PILIH SEKOLAH ANTI-TYPO (TERDAFTAR vs SEKOLAH BARU) -->
                    <div class="koku-subpanel" style="padding: 13px 15px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
                            <label class="koku-subpanel-title" style="margin-bottom:0;">1. Identifikasi Sekolah (Anti-Typo)</label>
                            <div class="ek-golongan-switch" style="padding:3px;">
                                <button type="button" id="reg2-btn-mode-pilih" class="mode-btn active" onclick="ubahModeSekolahReg('pilih')">Pilih Sekolah Terdaftar</button>
                                <button type="button" id="reg2-btn-mode-baru" class="mode-btn" onclick="ubahModeSekolahReg('baru')">+ Sekolah Baru</button>
                            </div>
                        </div>

                        <input type="hidden" id="reg2-sch-mode" value="pilih">

                        <!-- Mode 1: Cari & Pilih Sekolah Terdaftar -->
                        <div id="reg2-wrap-sch-pilih">
                            <div class="form-group" style="margin-bottom: 8px;">
                                <label for="reg2-sch-cari">Cari Cepat via Kode Gabung / NPSN / Nama Sekolah</label>
                                <input type="text" id="reg2-sch-cari" class="form-control"
                                    placeholder="Ketik Kode Gabung (misal SDN-...) atau NPSN..."
                                    oninput="cariCepatSekolahDaftar(this.value)">
                            </div>
                            <div class="form-group" style="margin-bottom: 0;">
                                <label for="reg2-sch-select">Sekolah Terpilih *</label>
                                <select id="reg2-sch-select" class="form-control" onchange="perbaruiPreviewFormDaftarGuru()">
                                    ${schools.map(s => `
                                        <option value="${s.id}">${escapeHtml(s.nama)} — NPSN ${s.npsn} (Kode: ${s.joinCode})</option>
                                    `).join('')}
                                </select>
                            </div>
                        </div>

                        <!-- Mode 2: Daftarkan Sekolah Baru -->
                        <div id="reg2-wrap-sch-baru" style="display:none;">
                            <div class="form-grid-2">
                                <div class="form-group" style="margin-bottom:0;">
                                    <label for="reg2-new-npsn">NPSN Sekolah (8 Digit) *</label>
                                    <input type="text" id="reg2-new-npsn" class="form-control" placeholder="Contoh: 50203314"
                                        oninput="cekDuplikatSekolahReg()">
                                </div>
                                <div class="form-group" style="margin-bottom:0;">
                                    <label for="reg2-new-nama">Nama Resmi Sekolah *</label>
                                    <input type="text" id="reg2-new-nama" class="form-control" placeholder="Contoh: SDN 2 Sabedo"
                                        oninput="cekDuplikatSekolahReg()">
                                </div>
                            </div>
                            <div id="reg2-new-sch-warn"></div>
                        </div>
                    </div>

                    <!-- PERAN GURU: GURU KELAS vs GURU MAPEL -->
                    <div class="form-group">
                        <label for="reg2-jenis">2. Jenis Peran Guru *</label>
                        <select id="reg2-jenis" class="form-control" onchange="perbaruiPreviewFormDaftarGuru()">
                            <option value="Guru Kelas">Guru Kelas (Wali Kelas I–VI)</option>
                            <option value="Guru Mapel">Guru Mata Pelajaran (PAI, PJOK, B. Inggris, dll.)</option>
                        </select>
                    </div>

                    <!-- KHUSUS GURU KELAS -->
                    <div id="reg2-wrap-gk" class="koku-subpanel" style="padding: 13px 15px;">
                        <div class="form-grid-2">
                            <div class="form-group" style="margin-bottom:8px;">
                                <label for="reg2-tingkat">Tingkat Kelas *</label>
                                <select id="reg2-tingkat" class="form-control" onchange="perbaruiPreviewFormDaftarGuru()">
                                    ${DAFTAR_TINGKAT_SD.map(t => `<option value="${t}">Kelas ${t}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group" style="margin-bottom:8px;">
                                <label for="reg2-rombel">Rombel / Kelas Paralel</label>
                                <select id="reg2-rombel" class="form-control" onchange="perbaruiPreviewFormDaftarGuru()">
                                    ${DAFTAR_ROMBEL_PARALEL.map(r => `<option value="${r.val}">${r.label}</option>`).join('')}
                                </select>
                            </div>
                        </div>
                        <div id="reg2-fase-box" class="adm-fase-auto-box"></div>
                        <div id="reg2-conflict-box"></div>
                    </div>

                    <!-- KHUSUS GURU MAPEL -->
                    <div id="reg2-wrap-gm" class="koku-subpanel" style="padding: 13px 15px; display:none;">
                        <div class="form-grid-2">
                            <div class="form-group" style="margin-bottom:8px;">
                                <label for="reg2-mapel-kode">Mata Pelajaran Baku *</label>
                                <select id="reg2-mapel-kode" class="form-control" onchange="perbaruiPreviewFormDaftarGuru()">
                                    ${MAPEL_BAKU_SD.map(m => `<option value="${m.kode}">${escapeHtml(m.namaResmi)} (${m.kode})</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group" style="margin-bottom:8px;">
                                <label for="reg2-cakupan">Mengajar di Kelas</label>
                                <select id="reg2-cakupan" class="form-control">
                                    <option value="Kelas I–VI">Semua Kelas (I–VI)</option>
                                    <option value="Kelas I–III (Fase A–B)">Kelas I–III</option>
                                    <option value="Kelas IV–VI (Fase B–C)">Kelas IV–VI</option>
                                </select>
                            </div>
                        </div>
                        <div class="form-group" id="reg2-mulok-wrap" style="margin-bottom:0; display:none;">
                            <label for="reg2-mulok-sub">Nama Khusus Muatan Lokal *</label>
                            <input type="text" id="reg2-mulok-sub" class="form-control" placeholder="Contoh: Bahasa Daerah / BTQ">
                        </div>
                    </div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalLoginExt()">Batal</button>
                        <button type="submit" class="btn btn-primary">Kirim Pengajuan ke Admin →</button>
                    </div>
                </form>
            </div>
        </div>
    `;

    perbaruiPreviewFormDaftarGuru();
}

function ubahModeSekolahReg(mode) {
    const modeIn = document.getElementById('reg2-sch-mode');
    if (modeIn) modeIn.value = mode;

    document.getElementById('reg2-btn-mode-pilih')?.classList.toggle('active', mode === 'pilih');
    document.getElementById('reg2-btn-mode-baru')?.classList.toggle('active', mode === 'baru');

    const wPilih = document.getElementById('reg2-wrap-sch-pilih');
    const wBaru = document.getElementById('reg2-wrap-sch-baru');
    if (wPilih) wPilih.style.display = mode === 'pilih' ? '' : 'none';
    if (wBaru) wBaru.style.display = mode === 'baru' ? '' : 'none';

    perbaruiPreviewFormDaftarGuru();
}

function cariCepatSekolahDaftar(query) {
    const match = cariSekolahByKodeAtauQuery(query);
    const sel = document.getElementById('reg2-sch-select');
    if (match && sel) {
        sel.value = match.id;
        perbaruiPreviewFormDaftarGuru();
    }
}

function cekDuplikatSekolahReg() {
    const npsn = document.getElementById('reg2-new-npsn')?.value || '';
    const nama = document.getElementById('reg2-new-nama')?.value || '';
    const warnEl = document.getElementById('reg2-new-sch-warn');
    if (!warnEl) return;

    const match = cariSekolahByNpsnAtauNama(npsn, nama);
    if (match) {
        warnEl.innerHTML = `
            <div class="adm-conflict-note" style="margin-top:8px;">
                ℹ️ Sekolah ini sudah terdaftar: <strong>${escapeHtml(match.nama)} (${match.npsn})</strong>.
                <button type="button" class="btn-sm btn-soft-primary" style="margin-left:6px;"
                    onclick="ubahModeSekolahReg('pilih'); document.getElementById('reg2-sch-select').value='${match.id}'; perbaruiPreviewFormDaftarGuru();">
                    Gunakan Sekolah Ini
                </button>
            </div>
        `;
    } else {
        warnEl.innerHTML = '';
    }
}

function perbaruiPreviewFormDaftarGuru() {
    const jenis = document.getElementById('reg2-jenis')?.value || 'Guru Kelas';
    const wGk = document.getElementById('reg2-wrap-gk');
    const wGm = document.getElementById('reg2-wrap-gm');
    if (wGk) wGk.style.display = jenis === 'Guru Kelas' ? '' : 'none';
    if (wGm) wGm.style.display = jenis === 'Guru Mapel' ? '' : 'none';

    if (jenis === 'Guru Kelas') {
        const schMode = document.getElementById('reg2-sch-mode')?.value || 'pilih';
        const schId = schMode === 'pilih' ? (document.getElementById('reg2-sch-select')?.value || '') : '';
        const t = document.getElementById('reg2-tingkat')?.value || 'I';
        const r = document.getElementById('reg2-rombel')?.value || '';

        const faseBox = document.getElementById('reg2-fase-box');
        if (faseBox) {
            faseBox.innerHTML = `
                Kelas Dipilih: <strong>${formatLabelKelasLengkap(t, r)}</strong> •
                <span class="koku-bentuk-pill koku-badge-lintas">${hitungFaseDariTingkat(t)}</span> (Otomatis)
            `;
        }

        const cBox = document.getElementById('reg2-conflict-box');
        if (cBox) {
            const bentrok = schId ? cekBentrokWaliKelas(schId, t, r) : null;
            if (bentrok) {
                const saran = cariRombelKosongBerikutnya(schId, t);
                cBox.innerHTML = `
                    <div class="adm-conflict-note" style="margin-top:8px;">
                        ⚠️ <strong>${formatLabelKelasLengkap(t, r)}</strong> sudah diampu oleh <strong>${escapeHtml(bentrok.nama)}</strong>.
                        ${saran !== null ? `
                            <button type="button" class="btn-sm btn-soft-primary" style="margin-left:6px;"
                                onclick="document.getElementById('reg2-rombel').value='${saran}'; perbaruiPreviewFormDaftarGuru();">
                                Pilih ${formatLabelKelasLengkap(t, saran)}
                            </button>
                        ` : ''}
                    </div>
                `;
            } else {
                cBox.innerHTML = '';
            }
        }
    } else {
        const mk = document.getElementById('reg2-mapel-kode')?.value || '';
        const mw = document.getElementById('reg2-mulok-wrap');
        if (mw) mw.style.display = mk === 'MULOK' ? '' : 'none';
    }
}

function simpanDaftarGuruMandiri(event) {
    event.preventDefault();
    const users = initAdminUsersIfEmpty();
    const schools = getDaftarSekolahTerdaftar();

    const nama = (document.getElementById('reg2-nama')?.value || '').trim();
    const jk = document.getElementById('reg2-jk')?.value || 'L';
    const schMode = document.getElementById('reg2-sch-mode')?.value || 'pilih';
    const subRole = document.getElementById('reg2-jenis')?.value || 'Guru Kelas';

    if (!nama) {
        showToast('Nama lengkap wajib diisi.', 'warning');
        return;
    }

    let schoolId = '';
    let namaSekolah = '';
    let pendingNpsn = '';

    if (schMode === 'pilih') {
        const selId = document.getElementById('reg2-sch-select')?.value;
        const sch = schools.find(s => s.id === selId);
        if (!sch) {
            showToast('Pilih sekolah yang terdaftar terlebih dahulu.', 'warning');
            return;
        }
        schoolId = sch.id;
        namaSekolah = sch.nama;
    } else {
        const npsn = (document.getElementById('reg2-new-npsn')?.value || '').replace(/[^0-9]/g, '');
        const namaBaru = formatTitleCaseIndo(document.getElementById('reg2-new-nama')?.value || '');
        if (npsn.length < 6 || !namaBaru) {
            showToast('Untuk sekolah baru, NPSN (minimal 6–8 digit) dan Nama Resmi Sekolah wajib diisi.', 'warning');
            return;
        }
        const duplikat = cariSekolahByNpsnAtauNama(npsn, namaBaru);
        if (duplikat) {
            schoolId = duplikat.id;
            namaSekolah = duplikat.nama;
        } else {
            schoolId = buatSchoolId(npsn);
            namaSekolah = namaBaru;
            pendingNpsn = npsn;
        }
    }

    let tingkat = '-';
    let rombel = '';
    let fase = '-';
    let kelasDiampu = '-';
    let classId = '';
    let mapelKode = '';
    let mapelDiampu = '-';

    if (subRole === 'Guru Kelas') {
        tingkat = document.getElementById('reg2-tingkat')?.value || 'I';
        rombel = document.getElementById('reg2-rombel')?.value || '';
        if (!pendingNpsn) {
            const bentrok = cekBentrokWaliKelas(schoolId, tingkat, rombel);
            if (bentrok) {
                showToast(`${formatLabelKelasLengkap(tingkat, rombel)} di ${namaSekolah} sudah diampu oleh ${bentrok.nama}. Pilih rombel paralel lain.`, 'error');
                return;
            }
        }
        fase = hitungFaseDariTingkat(tingkat);
        kelasDiampu = rombel ? `${tingkat}-${rombel}` : tingkat;
        const npsnRef = pendingNpsn || (schools.find(s => s.id === schoolId)?.npsn || '50200001');
        classId = buatClassId(npsnRef, tingkat, rombel);
    } else {
        const mk = document.getElementById('reg2-mapel-kode')?.value || 'PJOK';
        const mulokSub = document.getElementById('reg2-mulok-sub')?.value || '';
        if (mk === 'MULOK' && !mulokSub.trim()) {
            showToast('Tulis nama khusus Muatan Lokal yang Anda ampu.', 'warning');
            return;
        }
        const infoM = getLabelMapelDariForm(mk, mulokSub);
        mapelKode = infoM.kode;
        mapelDiampu = infoM.namaResmi;
        kelasDiampu = document.getElementById('reg2-cakupan')?.value || 'Kelas I–VI';
    }

    const now = new Date().toISOString();
    users.push({
        id: 'usr_reg_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        nama,
        jk,
        role: 'guru',
        subRole,
        schoolId,
        sekolah: namaSekolah,
        pendingNpsn: pendingNpsn || undefined,
        tingkat,
        rombel,
        fase,
        kelasDiampu,
        classId,
        mapelKode,
        mapelDiampu,
        username: '',
        password: '',
        status: 'pending',
        protected: false,
        createdAt: now,
        updatedAt: now
    });

    EduDB.set('admin_users', users);
    catatLogAktivitasAdmin('Pengajuan Daftar Guru', 'Manajemen Akun', `${nama} (${subRole} — ${namaSekolah})`, { nama, role: 'pendaftar' });
    tutupModalLoginExt();
    showToast(`✓ Pengajuan "${nama}" untuk ${namaSekolah} berhasil dikirim! Tunggu persetujuan Admin untuk menerima kredensial.`, 'success');
}

// =========================================================
// 7. OVERRIDE KREDENSIAL, IMPERSONATE & LOGIN AGAR SADAR MULTI-KELAS
// =========================================================
function bukaModalKredensialUser(tipe, id, classId = null) {
    let u = null;
    if (tipe === 'siswa') {
        const list = (classId && typeof EduDB.getForClass === 'function')
            ? EduDB.getForClass(classId, 'siswa', [])
            : EduDB.get('siswa', []);
        const sw = list.find(s => s.id === id);
        if (sw) u = { nama: sw.nama, peran: 'Siswa', username: sw.username || '-', password: sw.password || '-' };
    } else {
        const st = initAdminUsersIfEmpty().find(x => x.id === id);
        if (st) {
            u = {
                nama: st.nama,
                peran: `${st.subRole || st.role}${st.sekolah ? ' • ' + st.sekolah : ''}`,
                username: st.username,
                password: st.password
            };
        }
    }
    if (!u) return;

    const teksSalin = `AKUN PORTAL SEKOLAH\nNama: ${u.nama}\nPeran: ${u.peran}\nUsername: ${u.username}\nPassword: ${u.password}`;
    const root = document.getElementById('admin-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalAdmin()">
            <div class="modal-box" style="max-width: 450px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">KARTU KREDENSIAL LOGIN</span>
                        <h3>${escapeHtml(u.nama)}</h3>
                        <p>${escapeHtml(u.peran)}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalAdmin()">✕</button>
                </div>

                <div class="adm-cred-card">
                    <div class="adm-cred-row"><span>Username</span><strong>${escapeHtml(u.username)}</strong></div>
                    <div class="adm-cred-row"><span>Password</span><strong>${escapeHtml(u.password)}</strong></div>
                </div>

                <textarea id="adm-copy-cred-txt" style="position:absolute; left:-9999px;">${escapeHtml(teksSalin)}</textarea>

                <div class="modal-actions">
                    <button type="button" class="btn btn-secondary" onclick="tutupModalAdmin()">Tutup</button>
                    <button type="button" class="btn btn-primary" onclick="salinKredensialAdmin()">📋 Salin Kredensial</button>
                </div>
            </div>
        </div>
    `;
}

function masukSebagaiPengguna(tipe, targetId, explicitClassId = null) {
    const adminSess = getSesiAktifAdminSafe();
    if (!adminSess || adminSess.role !== 'admin') {
        showToast('Fitur ini hanya tersedia dari sesi Admin.', 'warning');
        return;
    }

    // Bersihkan sisa konteks pratinjau sebelumnya agar pemantauan 100% akurat
    sessionStorage.removeItem('edusmart_gm_autorouted_for');
    sessionStorage.removeItem('edusmart_portal_siswa_id');
    window._portalSiswaAktif = null;
    if (typeof hapusPitaGuruMapelDOM === 'function') hapusPitaGuruMapelDOM();
    if (typeof hapusPitaPenggantiDOM === 'function') hapusPitaPenggantiDOM();
    if (typeof hentikanObserverRbac === 'function') hentikanObserverRbac();
    if (typeof hapusBannerRbacDOM === 'function') hapusBannerRbacDOM();

    const schools = getDaftarSekolahTerdaftar();
    let newSess = null;
    let targetUrl = '/guru/dashboard';
    let labelTarget = '';

    if (tipe === 'siswa') {
        const clsId = explicitClassId || getActiveTenantContext().classId;
        const list = typeof EduDB.getForClass === 'function' ? EduDB.getForClass(clsId, 'siswa', []) : EduDB.get('siswa', []);
        const sw = list.find(s => s.id === targetId);
        if (!sw) {
            showToast('Data siswa tidak ditemukan di rombel tersebut.', 'error');
            return;
        }

        setKonteksKelasAktif(clsId);
        const clsObj = getDaftarKelasTerdaftar().find(c => c.id === clsId);
        const schObj = schools.find(s => s.id === clsObj?.schoolId);

        newSess = {
            role: 'siswa',
            siswaId: sw.id,
            classId: clsId,
            schoolId: clsObj?.schoolId || '',
            nama: sw.nama,
            username: sw.username || sw.nisn || sw.id,
            nisn: sw.nisn || '-',
            impersonatedByAdmin: true
        };
        sessionStorage.setItem('edusmart_portal_siswa_id', sw.id);
        window._portalSiswaAktif = sw;
        targetUrl = '/siswa/dashboard';
        labelTarget = `${sw.nama} (Siswa • ${clsObj ? clsObj.namaKelas : '-'}${schObj ? ' — ' + schObj.nama : ''})`;
    } else {
        const st = initAdminUsersIfEmpty().find(u => u.id === targetId);
        if (!st) {
            showToast('Akun pengguna tidak ditemukan.', 'error');
            return;
        }

        const schObj = schools.find(s => s.id === st.schoolId) || schools[0];
        let resolvedClassId = st.classId || '';
        let infoRuang = st.subRole || st.role;

        if (st.role === 'guru' && st.subRole !== 'Guru Mapel') {
            // Guru Kelas: pastikan rombel miliknya ada & langsung kunci ruang kerja ke rombel tersebut
            let clsObj = getDaftarKelasTerdaftar().find(c => c.id === resolvedClassId);
            if (!clsObj && schObj) {
                clsObj = pastikanRombelTersedia(schObj.id, st.tingkat || st.kelasDiampu || 'IV', st.rombel || '', st.id);
            }
            if (clsObj) {
                resolvedClassId = clsObj.id;
                setKonteksKelasAktif(clsObj.id);
                infoRuang = `Guru Kelas • ${clsObj.namaKelas} (${clsObj.fase})`;
            }
        } else if (st.role === 'guru' && st.subRole === 'Guru Mapel') {
            // Guru Mapel: set kelas awal sekolahnya, lalu biarkan router Guru Mapel memindai jadwal & Pita Pindah Kelas
            const firstCls = schObj ? getDaftarKelasTerdaftar(schObj.id)[0] : getDaftarKelasTerdaftar()[0];
            if (firstCls) setKonteksKelasAktif(firstCls.id);
            infoRuang = `Guru Mapel • ${st.mapelDiampu || 'Mapel'}`;
        } else if (st.role === 'kepsek') {
            const firstCls = schObj ? getDaftarKelasTerdaftar(schObj.id)[0] : getDaftarKelasTerdaftar()[0];
            if (firstCls) setKonteksKelasAktif(firstCls.id);
            infoRuang = 'Kepala Sekolah';
        }

        newSess = {
            role: st.role,
            userId: st.id,
            schoolId: schObj?.id || st.schoolId || '',
            classId: resolvedClassId,
            nama: st.nama,
            subRole: st.subRole,
            kelasDiampu: st.kelasDiampu,
            mapelKode: st.mapelKode || '',
            mapelDiampu: st.mapelDiampu || '',
            username: st.username,
            impersonatedByAdmin: true
        };
        targetUrl = st.role === 'kepsek' ? '/kepsek/dashboard' : '/guru/dashboard';
        labelTarget = `${st.nama} (${infoRuang}${schObj ? ' — ' + schObj.nama : ''})`;
    }

    sessionStorage.setItem(ADMIN_IMPERSONATE_KEY, JSON.stringify({
        adminSession: adminSess,
        targetLabel: labelTarget
    }));

    catatLogAktivitasAdmin('Pantau Ruang Kerja (Masuk)', 'Keamanan & Akses', `Admin memantau ${labelTarget}`, adminSess);
    simpanSesiAplikasiUniversal(newSess);
    renderBannerImpersonasiAdmin();
    showToast(`👁️ Membuka halaman ${labelTarget}`, 'info');

    const currentPath = window.location.hash.replace(/^#/, '').split('?')[0];
    if (currentPath === targetUrl && typeof handleRouteChange === 'function') {
        handleRouteChange();
    } else {
        navigateTo(targetUrl);
    }
}

// Override tombol "← Kembali ke Panel Admin" agar pembersihan ruang kelas & pita RBAC tuntas 100%
function kembaliKePanelAdminDariImpersonasi() {
    const raw = sessionStorage.getItem(ADMIN_IMPERSONATE_KEY);
    let adminSess = null;
    try {
        const parsed = JSON.parse(raw || 'null');
        adminSess = parsed?.adminSession || null;
    } catch (e) {}

    sessionStorage.removeItem(ADMIN_IMPERSONATE_KEY);
    sessionStorage.removeItem('edusmart_portal_siswa_id');
    sessionStorage.removeItem('edusmart_gm_autorouted_for');
    if (typeof setKonteksKelasAktif === 'function') setKonteksKelasAktif(null);
    window._portalSiswaAktif = null;

    hapusBannerImpersonasiDOM();
    if (typeof hapusPitaGuruMapelDOM === 'function') hapusPitaGuruMapelDOM();
    if (typeof hapusPitaPenggantiDOM === 'function') hapusPitaPenggantiDOM();
    if (typeof hentikanObserverRbac === 'function') hentikanObserverRbac();
    if (typeof hapusBannerRbacDOM === 'function') hapusBannerRbacDOM();
    if (typeof hapusBroadcastBannerDOM === 'function') hapusBroadcastBannerDOM();

    if (adminSess) {
        simpanSesiAplikasiUniversal(adminSess);
        catatLogAktivitasAdmin('Kembali ke Panel Admin', 'Keamanan & Akses', 'Selesai memantau halaman pengguna', adminSess);
        showToast('✓ Kembali ke Panel Admin.', 'success');
        navigateTo('/admin/akun');
    } else {
        navigateTo('/');
    }
}

function prosesLoginAdminDanStaf(event) {
    event.preventDefault();
    const users = initAdminUsersIfEmpty();
    const uname = (document.getElementById('adm-in-user')?.value || '').trim().toLowerCase();
    const pass = (document.getElementById('adm-in-pass')?.value || '').trim();

    const found = users.find(u => u.username.toLowerCase() === uname && u.password === pass);
    if (!found) {
        showToast('Username atau password tidak cocok.', 'error');
        return;
    }

    if (found.status === 'pending') {
        showToast('Akun Anda masih menunggu persetujuan Admin.', 'warning');
        return;
    }
    if (found.status === 'nonaktif') {
        showToast('Akun ini sedang dinonaktifkan oleh Admin.', 'error');
        return;
    }

    const cfg = getAdminSettingsRingkas();
    if (cfg.maintenance && found.role !== 'admin') {
        showToast('Website sedang dalam Mode Maintenance. Hanya Admin yang dapat masuk saat ini.', 'warning');
        return;
    }

    // Set konteks kelas isolasi sesuai akun yang login
    if (found.role === 'guru' && found.classId) {
        setKonteksKelasAktif(found.classId);
    } else if (found.schoolId) {
        const firstCls = getDaftarKelasTerdaftar(found.schoolId)[0];
        if (firstCls) setKonteksKelasAktif(firstCls.id);
    } else {
        setKonteksKelasAktif(null);
    }

    const sessObj = {
        role: found.role,
        userId: found.id,
        schoolId: found.schoolId || '',
        classId: found.classId || '',
        nama: found.nama,
        subRole: found.subRole,
        kelasDiampu: found.kelasDiampu,
        mapelKode: found.mapelKode || '',
        mapelDiampu: found.mapelDiampu || '',
        username: found.username
    };

    simpanSesiAplikasiUniversal(sessObj);
    catatLogAktivitasAdmin('Login Berhasil', 'Autentikasi', `${found.nama} (${found.subRole || found.role})`, sessObj);
    tutupModalLoginExt();
    showToast(`Selamat datang, ${found.nama}!`, 'success');

    if (found.role === 'admin') navigateTo('/admin/dashboard');
    else if (found.role === 'kepsek') navigateTo('/kepsek/dashboard');
    else navigateTo('/guru/dashboard');
}