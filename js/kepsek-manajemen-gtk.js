/* =========================================================
   TAHAP 38: HALAMAN MANAJEMEN GURU & TENAGA KEPENDIDIKAN (GTK)
   - DIREKTORI SINKRON SATU SEKOLAH + TENDIK NON-AKUN
   - EDIT & KUNCI BIODATA (JABATAN, PENDIDIKAN, KEPEGAWAIAN, JP)
   - SUB-TAB PEMBAGIAN TUGAS MENGAJAR SIAP CETAK
   - MODE PANTAU AKUN GURU (STRICT READ-ONLY / KACA SATU ARAH)
   ========================================================= */

const KS_GTK_DB_KEY = 'kepsek_gtk_data_v1';
const KS_MONITOR_KEY = 'edusmart_kepsek_monitor_v1';

const KS_STATUS_KEPEGAWAIAN = [
    'PNS',
    'PPPK',
    'GTT / Guru Honorer',
    'PTT / Tendik Honorer',
    'GTY / Yayasan',
    'Kontrak Daerah',
    'Lainnya'
];

const KS_JENJANG_PENDIDIKAN = [
    'SMA / SMK',
    'D2',
    'D3',
    'S1 / D4',
    'S2',
    'S3'
];

const KS_JABATAN_TENDIK_PRESET = [
    'Operator Sekolah (Dapodik)',
    'Tenaga Administrasi / TU',
    'Bendahara Sekolah',
    'Pustakawan',
    'Penjaga Sekolah',
    'Petugas Kebersihan / Keamanan',
    'Tenaga Kependidikan Lainnya'
];

// Kait modular untuk Tahap 39 (Kehadiran & Log) dan Tahap 40 (PKG)
window.KEPSEK_GTK_TAB_RENDERERS = window.KEPSEK_GTK_TAB_RENDERERS || {};

window._ksGtkState = {
    activeTab: 'direktori',
    search: '',
    filterKategori: 'all',
    filterStatus: 'all',
    editMetaTugas: false
};
window._ksGtkLastCtx = null;

let ksMonitorObserver = null;
let ksMonitorSubmitGuardInstalled = false;
let ksMonitorDbGuardInstalled = false;
let ksMonitorLastToast = 0;

function gtkEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function gtkFormatWaktu(isoStr) {
    if (!isoStr) return '';
    try {
        return new Date(isoStr).toLocaleString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch (e) {
        return String(isoStr).slice(0, 16);
    }
}

// =========================================================
// 1. PENYIMPANAN DATA GTK TERISOLASI PER SEKOLAH (schoolId)
// =========================================================
function ksGtkReadAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const val = EduDB.getRaw(KS_GTK_DB_KEY, {});
            return (val && typeof val === 'object') ? val : {};
        }
        const raw = localStorage.getItem('edusmart_' + KS_GTK_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function ksGtkWriteAll(mapObj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(KS_GTK_DB_KEY, mapObj);
        } else {
            localStorage.setItem('edusmart_' + KS_GTK_DB_KEY, JSON.stringify(mapObj));
        }
    } catch (e) {
        console.error('[Tahap 38 - Simpan GTK]', e);
    }
}

function ksGtkGetSchoolStore(schoolId) {
    const all = ksGtkReadAll();
    const cur = (schoolId && all[schoolId]) ? all[schoolId] : {};
    return {
        meta: {
            tahunPelajaran: '2026/2027',
            semester: 'Ganjil',
            noSkPembagian: '',
            tanggalSk: '',
            updatedAt: '',
            ...(cur.meta || {})
        },
        profiles: (cur.profiles && typeof cur.profiles === 'object') ? cur.profiles : {},
        tendik: Array.isArray(cur.tendik) ? cur.tendik : []
    };
}

function ksGtkSaveSchoolStore(schoolId, store) {
    const all = ksGtkReadAll();
    all[schoolId] = store;
    ksGtkWriteAll(all);
}

// =========================================================
// 2. PENGUMPUL DATA GTK TERPADU (AKUN GURU + TENDIK NON-AKUN)
// =========================================================
function ksGtkCollectList(ctx) {
    const store = ksGtkGetSchoolStore(ctx.school.id);
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const classes = typeof getDaftarKelasTerdaftar === 'function' ? getDaftarKelasTerdaftar(ctx.school.id) : [];

    const hasil = [];

    // A. Semua Guru (Guru Kelas & Guru Mapel) yang satu sekolah dengan Kepala Sekolah
    users
        .filter(u => u.schoolId === ctx.school.id && u.role === 'guru' && u.status !== 'pending')
        .forEach(u => {
            const prof = store.profiles[u.id] || {};
            const isMapel = u.subRole === 'Guru Mapel';
            let tugasPokokAuto = '';

            if (isMapel) {
                tugasPokokAuto = `Guru ${u.mapelDiampu || 'Mata Pelajaran'} (${u.kelasDiampu || 'Kelas I–VI'})`;
            } else {
                const clsObj = classes.find(c => c.id === u.classId);
                const lblKelas = clsObj
                    ? `${clsObj.namaKelas} (${clsObj.fase})`
                    : (typeof formatLabelKelasLengkap === 'function'
                        ? formatLabelKelasLengkap(u.tingkat || u.kelasDiampu || 'IV', u.rombel || '')
                        : `Kelas ${u.kelasDiampu || '-'}`);
                tugasPokokAuto = `Wali ${lblKelas}`;
            }

            hasil.push({
                id: u.id,
                source: 'akun',
                canMonitor: u.status === 'aktif',
                statusAkun: u.status || 'aktif',
                kategori: isMapel ? 'guru_mapel' : 'guru_kelas',
                kategoriLabel: isMapel ? 'Guru Mapel' : 'Guru Kelas',
                nama: u.nama,
                jk: u.jk || 'L',
                username: u.username || '-',
                classId: u.classId || '',
                mapelDiampu: u.mapelDiampu || '',
                kelasDiampu: u.kelasDiampu || '',
                tugasPokokAuto,
                tugasPokok: prof.tugasPokokCustom || tugasPokokAuto,
                jabatanUtama: prof.jabatanUtama || (isMapel ? `Guru ${u.mapelDiampu || 'Mapel'}` : 'Guru Kelas'),
                tugasTambahan: prof.tugasTambahan || '',
                statusKepegawaian: prof.statusKepegawaian || '',
                nip: prof.nip || '',
                pangkatGol: prof.pangkatGol || '',
                pendidikanJenjang: prof.pendidikanJenjang || '',
                pendidikanJurusan: prof.pendidikanJurusan || '',
                pendidikanKampus: prof.pendidikanKampus || '',
                tahunLulus: prof.tahunLulus || '',
                bebanJp: prof.bebanJp !== undefined && prof.bebanJp !== null ? String(prof.bebanJp) : (isMapel ? '24' : '24'),
                bebanJpSaved: prof.bebanJp !== undefined && prof.bebanJp !== '' ? String(prof.bebanJp) : '',
                noHp: prof.noHp || '',
                catatan: prof.catatan || '',
                locked: Boolean(prof.updatedAt),
                updatedAt: prof.updatedAt || '',
                lastLoginAt: u.lastLoginAt || ''
            });
        });

    // B. Tenaga Kependidikan Non-Akun (Operator, TU, Pustakawan, Penjaga, dll.)
    store.tendik.forEach(t => {
        const prof = store.profiles[t.id] || {};
        hasil.push({
            id: t.id,
            source: 'tendik',
            canMonitor: false,
            statusAkun: 'non_akun',
            kategori: 'tendik',
            kategoriLabel: 'Tenaga Kependidikan',
            nama: t.nama,
            jk: t.jk || 'L',
            username: '',
            classId: '',
            mapelDiampu: '',
            kelasDiampu: '',
            tugasPokokAuto: t.jabatan || 'Tenaga Kependidikan',
            tugasPokok: prof.tugasPokokCustom || t.jabatan || 'Tenaga Kependidikan',
            jabatanUtama: prof.jabatanUtama || t.jabatan || 'Tenaga Kependidikan',
            tugasTambahan: prof.tugasTambahan || '',
            statusKepegawaian: prof.statusKepegawaian || t.statusKepegawaian || '',
            nip: prof.nip || '',
            pangkatGol: prof.pangkatGol || '',
            pendidikanJenjang: prof.pendidikanJenjang || '',
            pendidikanJurusan: prof.pendidikanJurusan || '',
            pendidikanKampus: prof.pendidikanKampus || '',
            tahunLulus: prof.tahunLulus || '',
            bebanJp: '',
            bebanJpSaved: prof.bebanJp || '',
            noHp: prof.noHp || '',
            catatan: prof.catatan || '',
            locked: Boolean(prof.updatedAt),
            updatedAt: prof.updatedAt || '',
            lastLoginAt: ''
        });
    });

    return { store, list: hasil };
}

function ksGtkFormatPendidikan(item) {
    const parts = [
        item.pendidikanJenjang,
        item.pendidikanJurusan,
        item.pendidikanKampus ? `(${item.pendidikanKampus}${item.tahunLulus ? ', ' + item.tahunLulus : ''})` : (item.tahunLulus ? `(${item.tahunLulus})` : '')
    ].filter(Boolean);
    return parts.join(' ');
}

// =========================================================
// 3. RENDER HALAMAN UTAMA MANAJEMEN GTK (4 SUB-TAB)
// =========================================================
function ksGtkBuildFullHTML(sess, ctx) {
    const { store, list } = ksGtkCollectList(ctx);
    const st = window._ksGtkState;

    const jmlGuruKelas = list.filter(x => x.kategori === 'guru_kelas').length;
    const jmlGuruMapel = list.filter(x => x.kategori === 'guru_mapel').length;
    const jmlTendik    = list.filter(x => x.kategori === 'tendik').length;
    const jmlLengkap   = list.filter(x => x.statusKepegawaian && x.pendidikanJenjang).length;

    const tabs = [
        { id: 'direktori', label: '👥 Direktori & Biodata GTK', badge: String(list.length) },
        { id: 'tugas',     label: '📋 Pembagian Tugas Mengajar', badge: '' },
        { id: 'kehadiran', label: '🕒 Kehadiran & Log Guru', badge: typeof window.KEPSEK_GTK_TAB_RENDERERS.kehadiran === 'function' ? '' : 'Tahap 39' },
        { id: 'pkg',       label: '📊 Penilaian Kinerja (PKG)', badge: typeof window.KEPSEK_GTK_TAB_RENDERERS.pkg === 'function' ? '' : 'Tahap 40' }
    ];

    let tabContentHTML = '';
    if (st.activeTab === 'direktori') {
        tabContentHTML = ksGtkBuildTabDirektoriHTML(ctx, list);
    } else if (st.activeTab === 'tugas') {
        tabContentHTML = ksGtkBuildTabPembagianTugasHTML(ctx, store, list);
    } else if (st.activeTab === 'kehadiran') {
        tabContentHTML = typeof window.KEPSEK_GTK_TAB_RENDERERS.kehadiran === 'function'
            ? window.KEPSEK_GTK_TAB_RENDERERS.kehadiran(sess, ctx, list)
            : ksGtkBuildTabUpcomingHTML(
                '🕒',
                'Kehadiran Guru & Log Aktivitas',
                'Tahap 39',
                'Fitur ini akan mencatat tanggal mulai pencatatan presensi, presensi harian 1-klik dari Dashboard Guru, akumulasi persentase kehadiran (Hadir/Izin/Sakit/Alpa), serta jejak Terakhir Login & Log Aktivitas setiap guru.'
            );
    } else if (st.activeTab === 'pkg') {
        tabContentHTML = typeof window.KEPSEK_GTK_TAB_RENDERERS.pkg === 'function'
            ? window.KEPSEK_GTK_TAB_RENDERERS.pkg(sess, ctx, list)
            : ksGtkBuildTabUpcomingHTML(
                '📊',
                'Penilaian Kinerja Guru (PKG) Berbasis Nilai Siswa',
                'Tahap 40',
                'Fitur ini akan memindai otomatis seluruh nilai peserta didik per guru, menghitung persentase ketuntasan belajar (KKTP), mendeteksi tren kenaikan/penurunan nilai siswa, serta menyediakan lembar catatan pembinaan Kepala Sekolah.'
            );
    }

    return `
        <section class="ks-gtk-kpi-strip no-print">
            <div class="ks-gtk-kpi">
                <span>Total GTK Sekolah</span>
                <strong>${list.length}</strong>
                <small>${gtkEsc(ctx.school.nama)}</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Guru Kelas & Mapel</span>
                <strong>${jmlGuruKelas + jmlGuruMapel}</strong>
                <small>${jmlGuruKelas} Guru Kelas • ${jmlGuruMapel} Guru Mapel</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Tenaga Kependidikan</span>
                <strong>${jmlTendik}</strong>
                <small>Operator / TU / Staf Non-Akun</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Biodata Terlengkapi</span>
                <strong>${jmlLengkap} / ${list.length}</strong>
                <small>Kepegawaian & Pendidikan</small>
            </div>
        </section>

        <nav class="ks-gtk-tabs no-print" role="tablist" aria-label="Sub-Menu Manajemen GTK">
            ${tabs.map(t => `
                <button type="button" role="tab"
                    class="ks-gtk-tab-btn ${st.activeTab === t.id ? 'active' : ''}"
                    onclick="ksGtkSwitchTab('${t.id}')">
                    <span>${t.label}</span>
                    ${t.badge ? `<em class="ks-gtk-tab-badge ${t.badge.startsWith('Tahap') ? 'is-soon' : ''}">${t.badge}</em>` : ''}
                </button>
            `).join('')}
        </nav>

        <div id="ks-gtk-tab-panel">
            ${tabContentHTML}
        </div>

        <div id="ks-gtk-modal-root"></div>
    `;
}

// =========================================================
// 4. SUB-TAB 1: DIREKTORI & BIODATA GTK + TOMBOL PANTAU AKUN
// =========================================================
function ksGtkBuildTabDirektoriHTML(ctx, list) {
    const st = window._ksGtkState;
    const q = (st.search || '').trim().toLowerCase();

    const filtered = list.filter(item => {
        if (st.filterKategori !== 'all' && item.kategori !== st.filterKategori) return false;
        if (st.filterStatus !== 'all') {
            if (st.filterStatus === '__belum__' && item.statusKepegawaian) return false;
            if (st.filterStatus !== '__belum__' && item.statusKepegawaian !== st.filterStatus) return false;
        }
        if (q) {
            const hay = `${item.nama} ${item.nip} ${item.jabatanUtama} ${item.tugasPokok} ${item.tugasTambahan} ${item.statusKepegawaian}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const cardsHTML = filtered.length === 0 ? `
        <div class="ks-pf-empty-box" style="padding:28px;">
            ${list.length === 0
                ? `Belum ada Guru atau Tenaga Kependidikan terdaftar pada <strong>${gtkEsc(ctx.school.nama)}</strong>. Guru yang disetujui Admin pada sekolah ini akan muncul otomatis di sini.`
                : 'Tidak ada data GTK yang cocok dengan pencarian atau filter Anda.'}
        </div>
    ` : filtered.map(item => {
        const inisial = item.nama.trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || 'G';
        const pendStr = ksGtkFormatPendidikan(item);
        const katCls = item.kategori === 'guru_kelas' ? 'kat-gk' : (item.kategori === 'guru_mapel' ? 'kat-gm' : 'kat-tdk');

        return `
            <article class="ks-gtk-card">
                <div class="ks-gtk-card-top">
                    <div class="ks-gtk-identity">
                        <div class="ks-gtk-avatar ${katCls}">${gtkEsc(inisial)}</div>
                        <div class="ks-gtk-id-text">
                            <div class="ks-gtk-name-row">
                                <h3>${gtkEsc(item.nama)}</h3>
                                <span class="ks-gtk-kat-pill ${katCls}">${gtkEsc(item.kategoriLabel)}</span>
                                ${item.source === 'akun' && item.statusAkun === 'nonaktif'
                                    ? `<span class="ks-gtk-off-pill">Akun Nonaktif</span>` : ''}
                            </div>
                            <div class="ks-gtk-subline">
                                <span><strong>${gtkEsc(item.tugasPokok)}</strong></span>
                                ${item.nip ? `<span>• NIP/NUPTK: <code class="ks-pf-mono">${gtkEsc(item.nip)}</code></span>` : ''}
                            </div>
                        </div>
                    </div>

                    <div class="ks-gtk-card-status">
                        ${item.locked
                            ? `<span class="ks-pf-lock-badge is-locked">🔒 Biodata Terkunci</span>`
                            : `<span class="ks-pf-lock-badge is-empty">📝 Biodata Belum Diisi</span>`}
                    </div>
                </div>

                <div class="ks-gtk-meta-grid">
                    <div class="ks-gtk-meta-item">
                        <label>Status Kepegawaian</label>
                        <div>${item.statusKepegawaian
                            ? `<strong>${gtkEsc(item.statusKepegawaian)}</strong>${item.pangkatGol ? ' • ' + gtkEsc(item.pangkatGol) : ''}`
                            : '<span class="ks-pf-empty-txt">Belum diisi</span>'}</div>
                    </div>
                    <div class="ks-gtk-meta-item">
                        <label>Riwayat Pendidikan</label>
                        <div>${pendStr ? gtkEsc(pendStr) : '<span class="ks-pf-empty-txt">Belum diisi</span>'}</div>
                    </div>
                    <div class="ks-gtk-meta-item">
                        <label>Jabatan & Tugas Tambahan</label>
                        <div>
                            <strong>${gtkEsc(item.jabatanUtama)}</strong>
                            ${item.tugasTambahan ? `<br><span class="ks-gtk-tambahan-tag">+ ${gtkEsc(item.tugasTambahan)}</span>` : ''}
                        </div>
                    </div>
                </div>

                <div class="ks-gtk-card-foot no-print">
                    <div class="ks-gtk-foot-info">
                        ${item.source === 'akun'
                            ? `<span>🔗 Sinkron Akun Sekolah (@${gtkEsc(item.username)})</span>`
                            : `<span>🧾 Data Tendik Non-Akun</span>`}
                        ${item.updatedAt ? `<span>• Disimpan ${gtkEsc(gtkFormatWaktu(item.updatedAt))}</span>` : ''}
                    </div>

                    <div class="ks-gtk-foot-acts">
                        ${item.canMonitor ? `
                            <button type="button" class="ks-gtk-btn-monitor"
                                title="Masuk memantau halaman guru ini secara penuh (Mode Hanya Lihat)"
                                onclick="mulaiPantauGuruDariKepsek('${gtkEsc(item.id)}')">
                                👁️ Pantau Akun (Hanya Lihat)
                            </button>
                        ` : ''}

                        <button type="button" class="ks-btn-outline"
                            onclick="ksGtkBukaModalBiodata('${gtkEsc(item.id)}', false)">
                            ${item.locked ? '📋 Lihat / Edit Biodata' : '✏️ Lengkapi Biodata'}
                        </button>

                        ${item.source === 'tendik' ? `
                            <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Tendik"
                                onclick="ksGtkHapusTendik('${gtkEsc(item.id)}')">
                                🗑️
                            </button>
                        ` : ''}
                    </div>
                </div>
            </article>
        `;
    }).join('');

    return `
        <section class="ks-gtk-toolbar-card no-print">
            <div class="ks-gtk-filter-row">
                <input type="text" class="form-control ks-gtk-search"
                    placeholder="🔍 Cari nama guru, NIP/NUPTK, kelas, atau tugas tambahan..."
                    value="${gtkEsc(st.search)}"
                    oninput="ksGtkSetFilter('search', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksGtkSetFilter('filterKategori', this.value)">
                    <option value="all" ${st.filterKategori === 'all' ? 'selected' : ''}>Semua Kategori</option>
                    <option value="guru_kelas" ${st.filterKategori === 'guru_kelas' ? 'selected' : ''}>Guru Kelas</option>
                    <option value="guru_mapel" ${st.filterKategori === 'guru_mapel' ? 'selected' : ''}>Guru Mapel</option>
                    <option value="tendik" ${st.filterKategori === 'tendik' ? 'selected' : ''}>Tendik Non-Akun</option>
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksGtkSetFilter('filterStatus', this.value)">
                    <option value="all" ${st.filterStatus === 'all' ? 'selected' : ''}>Semua Status Kepegawaian</option>
                    ${KS_STATUS_KEPEGAWAIAN.map(s => `<option value="${s}" ${st.filterStatus === s ? 'selected' : ''}>${s}</option>`).join('')}
                    <option value="__belum__" ${st.filterStatus === '__belum__' ? 'selected' : ''}>Belum Diisi</option>
                </select>

                <button type="button" class="ks-btn-primary" style="white-space:nowrap;" onclick="ksGtkBukaModalTambahTendik()">
                    + Tambah Tendik
                </button>
            </div>

            <div class="ks-gtk-info-strip">
                <span>💡 <strong>Sinkronisasi Otomatis:</strong> Seluruh Guru yang terdaftar di <strong>${gtkEsc(ctx.school.nama)}</strong> tampil otomatis. Klik <strong>👁️ Pantau Akun</strong> untuk membuka ruang kerja guru dalam mode <strong>Hanya Lihat</strong> tanpa dapat mengubah data guru.</span>
            </div>
        </section>

        <div class="ks-gtk-list">
            ${cardsHTML}
        </div>
    `;
}

// =========================================================
// 5. SUB-TAB 2: PEMBAGIAN TUGAS MENGAJAR & SK (SIAP CETAK)
// =========================================================
function ksGtkBuildTabPembagianTugasHTML(ctx, store, list) {
    const meta = store.meta;
    const isEditMeta = window._ksGtkState.editMetaTugas;
    const totalJp = list.reduce((sum, x) => sum + (parseInt(x.bebanJpSaved || (x.source === 'akun' ? x.bebanJp : '0'), 10) || 0), 0);

    return `
        <section class="ks-pf-card" style="margin-bottom:16px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📋 Pembagian Tugas Mengajar & Tugas Tambahan</h3>
                        ${meta.updatedAt && !isEditMeta
                            ? `<span class="ks-pf-lock-badge is-locked">🔒 SK Terkunci • ${gtkEsc(gtkFormatWaktu(meta.updatedAt))}</span>`
                            : (isEditMeta
                                ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Edit Info SK</span>`
                                : `<span class="ks-pf-lock-badge is-empty">📝 Info SK Belum Diisi</span>`)}
                    </div>
                    <p>Tugas pokok guru tersinkron dari rombel/mapel sekolah; beban JP dan tugas tambahan dapat disesuaikan per orang.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;" class="no-print">
                    ${!isEditMeta ? `
                        <button type="button" class="ks-pf-edit-btn" onclick="ksGtkToggleEditMetaTugas(true)">
                            ✏️ Edit Info SK
                        </button>
                    ` : ''}
                    <button type="button" class="ks-btn-primary" onclick="window.print()">
                        🖨️ Cetak Pembagian Tugas
                    </button>
                </div>
            </div>

            ${isEditMeta ? `
                <form onsubmit="ksGtkSimpanMetaTugas(event)">
                    <div class="ks-pf-grid-3">
                        <div class="form-group">
                            <label for="gtk-meta-tp">Tahun Pelajaran *</label>
                            <input type="text" id="gtk-meta-tp" class="form-control" placeholder="2026/2027" value="${gtkEsc(meta.tahunPelajaran)}" required>
                        </div>
                        <div class="form-group">
                            <label for="gtk-meta-sem">Semester *</label>
                            <select id="gtk-meta-sem" class="form-control">
                                <option value="Ganjil" ${meta.semester === 'Ganjil' ? 'selected' : ''}>Semester Ganjil (I)</option>
                                <option value="Genap" ${meta.semester === 'Genap' ? 'selected' : ''}>Semester Genap (II)</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="gtk-meta-sk">Nomor SK Pembagian Tugas</label>
                            <input type="text" id="gtk-meta-sk" class="form-control" placeholder="Contoh: 421.2/015/SDN/2026" value="${gtkEsc(meta.noSkPembagian)}">
                        </div>
                    </div>
                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksGtkToggleEditMetaTugas(false)">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Info SK</button>
                    </div>
                </form>
            ` : `
                <div class="ks-pf-sj-meta" style="margin-bottom:0;">
                    <span>🏫 Sekolah: <strong>${gtkEsc(ctx.school.nama)}</strong></span>
                    <span>📅 Tahun Pelajaran: <strong>${gtkEsc(meta.tahunPelajaran || '-')} (${gtkEsc(meta.semester || '-')})</strong></span>
                    <span>📄 No. SK: <strong>${gtkEsc(meta.noSkPembagian || 'Belum diisi')}</strong></span>
                    <span>⏱️ Total Beban: <strong>${totalJp} JP/Minggu</strong></span>
                </div>
            `}
        </section>

        <!-- Judul khusus cetak Pembagian Tugas -->
        <div class="ks-pf-print-head">
            <h1>PEMBAGIAN TUGAS MENGAJAR DAN TUGAS TAMBAHAN GTK</h1>
            <h2>${gtkEsc(ctx.school.nama)} (NPSN: ${gtkEsc(ctx.school.npsn)})</h2>
            <p>Tahun Pelajaran ${gtkEsc(meta.tahunPelajaran || '-')} • Semester ${gtkEsc(meta.semester || '-')} ${meta.noSkPembagian ? '• SK No: ' + gtkEsc(meta.noSkPembagian) : ''}</p>
        </div>

        <section class="ks-pf-card">
            ${list.length === 0 ? `
                <div class="ks-pf-empty-box">Belum ada data GTK pada sekolah ini.</div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table ks-gtk-table">
                        <thead>
                            <tr>
                                <th style="width:42px;" class="col-center">No</th>
                                <th style="min-width:200px;">Nama Lengkap & NIP</th>
                                <th style="width:130px;">Status</th>
                                <th style="min-width:190px;">Tugas Pokok Mengajar</th>
                                <th style="min-width:180px;">Tugas Tambahan</th>
                                <th style="width:80px;" class="col-center">JP/Mgg</th>
                                <th style="width:110px;" class="col-center no-print">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${list.map((item, idx) => {
                                const jpTampil = item.bebanJpSaved || (item.source === 'akun' ? item.bebanJp : '-');
                                return `
                                    <tr>
                                        <td class="col-center">${idx + 1}</td>
                                        <td>
                                            <strong>${gtkEsc(item.nama)}</strong>
                                            <div class="siswa-cell-sub">${item.nip ? 'NIP/NUPTK: ' + gtkEsc(item.nip) : gtkEsc(item.jabatanUtama)}</div>
                                        </td>
                                        <td>${item.statusKepegawaian ? gtkEsc(item.statusKepegawaian) : '<span class="ks-pf-empty-txt">-</span>'}</td>
                                        <td>
                                            <strong>${gtkEsc(item.tugasPokok)}</strong>
                                            <div class="siswa-cell-sub">${gtkEsc(item.kategoriLabel)}</div>
                                        </td>
                                        <td>${item.tugasTambahan ? gtkEsc(item.tugasTambahan) : '<span class="ks-pf-empty-txt">-</span>'}</td>
                                        <td class="col-center"><strong>${gtkEsc(jpTampil)}</strong></td>
                                        <td class="col-center no-print">
                                            <button type="button" class="btn-sm btn-soft-primary"
                                                onclick="ksGtkBukaModalBiodata('${gtkEsc(item.id)}', true)">
                                                ✏️ Edit
                                            </button>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </section>
    `;
}

function ksGtkBuildTabUpcomingHTML(icon, title, tahapLabel, desc) {
    return `
        <section class="ks-placeholder-card">
            <div class="ks-ph-header">
                <div class="ks-ph-icon" style="background:#d1fae5; color:#047857;">${icon}</div>
                <div class="ks-ph-meta">
                    <div class="ks-ph-badges">
                        <span class="ks-dev-pill">⏳ Siap Diaktifkan pada ${gtkEsc(tahapLabel)}</span>
                    </div>
                    <h2>${gtkEsc(title)}</h2>
                    <p>${gtkEsc(desc)}</p>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 6. MODAL LIHAT (TERKUNCI) & EDIT BIODATA GTK + TAMBAH TENDIK
// =========================================================
function ksGtkTutupModal() {
    const root = document.getElementById('ks-gtk-modal-root');
    if (root) root.innerHTML = '';
}

function ksGtkBukaModalBiodata(gtkId, directEdit = false) {
    if (!window._ksGtkLastCtx) return;
    const { ctx } = window._ksGtkLastCtx;
    const { list } = ksGtkCollectList(ctx);
    const item = list.find(x => x.id === gtkId);
    if (!item) return;

    const root = document.getElementById('ks-gtk-modal-root');
    if (!root) return;

    // Jika belum pernah diisi, langsung buka mode Edit; jika sudah terkunci, buka mode Dokumen Terkunci dulu kecuali diminta directEdit
    const isEditing = directEdit || !item.locked;
    const pendStr = ksGtkFormatPendidikan(item);

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksGtkTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 620px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">
                            ${isEditing ? '✏️ MODE EDIT BIODATA GTK' : '🔒 BIODATA TERKUNCI'}
                        </span>
                        <h3>${gtkEsc(item.nama)}</h3>
                        <p>${gtkEsc(item.kategoriLabel)} • ${gtkEsc(item.tugasPokokAuto)}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksGtkTutupModal()">✕</button>
                </div>

                ${isEditing ? `
                    <form class="adm-modal-form" onsubmit="ksGtkSimpanBiodata(event, '${gtkEsc(item.id)}')">
                        <div class="adm-modal-scroll">
                            ${item.source === 'tendik' ? `
                                <div class="ks-pf-grid-2">
                                    <div class="form-group">
                                        <label for="gtk-ed-nama">Nama Lengkap & Gelar *</label>
                                        <input type="text" id="gtk-ed-nama" class="form-control" value="${gtkEsc(item.nama)}" required>
                                    </div>
                                    <div class="form-group">
                                        <label for="gtk-ed-jk">Jenis Kelamin</label>
                                        <select id="gtk-ed-jk" class="form-control">
                                            <option value="L" ${item.jk === 'L' ? 'selected' : ''}>Laki-laki</option>
                                            <option value="P" ${item.jk === 'P' ? 'selected' : ''}>Perempuan</option>
                                        </select>
                                    </div>
                                </div>
                            ` : ''}

                            <div class="ks-pf-subbox" style="margin-top:0; margin-bottom:10px;">
                                <div class="ks-pf-subbox-title">🪪 Status Kepegawaian</div>
                                <div class="ks-pf-grid-3">
                                    <div class="form-group">
                                        <label for="gtk-ed-status">Status Kepegawaian *</label>
                                        <select id="gtk-ed-status" class="form-control" required>
                                            <option value="">-- Pilih Status --</option>
                                            ${KS_STATUS_KEPEGAWAIAN.map(s => `<option value="${s}" ${item.statusKepegawaian === s ? 'selected' : ''}>${s}</option>`).join('')}
                                        </select>
                                    </div>
                                    <div class="form-group">
                                        <label for="gtk-ed-nip">NIP / NUPTK</label>
                                        <input type="text" id="gtk-ed-nip" class="form-control" placeholder="Opsional" value="${gtkEsc(item.nip)}">
                                    </div>
                                    <div class="form-group">
                                        <label for="gtk-ed-gol">Pangkat / Golongan</label>
                                        <input type="text" id="gtk-ed-gol" class="form-control" placeholder="Contoh: Penata Muda / III.a" value="${gtkEsc(item.pangkatGol)}">
                                    </div>
                                </div>
                            </div>

                            <div class="ks-pf-subbox" style="margin-bottom:10px;">
                                <div class="ks-pf-subbox-title">🎓 Riwayat Pendidikan Terakhir</div>
                                <div class="ks-pf-grid-2">
                                    <div class="form-group">
                                        <label for="gtk-ed-jenjang">Jenjang Pendidikan</label>
                                        <select id="gtk-ed-jenjang" class="form-control">
                                            <option value="">-- Pilih Jenjang --</option>
                                            ${KS_JENJANG_PENDIDIKAN.map(j => `<option value="${j}" ${item.pendidikanJenjang === j ? 'selected' : ''}>${j}</option>`).join('')}
                                        </select>
                                    </div>
                                    <div class="form-group">
                                        <label for="gtk-ed-jurusan">Program Studi / Jurusan</label>
                                        <input type="text" id="gtk-ed-jurusan" class="form-control" placeholder="Contoh: PGSD / PAI / PJOK" value="${gtkEsc(item.pendidikanJurusan)}">
                                    </div>
                                    <div class="form-group" style="margin-bottom:0;">
                                        <label for="gtk-ed-kampus">Perguruan Tinggi / Institusi</label>
                                        <input type="text" id="gtk-ed-kampus" class="form-control" placeholder="Contoh: Universitas Mataram" value="${gtkEsc(item.pendidikanKampus)}">
                                    </div>
                                    <div class="form-group" style="margin-bottom:0;">
                                        <label for="gtk-ed-lulus">Tahun Lulus</label>
                                        <input type="number" id="gtk-ed-lulus" class="form-control" min="1970" max="2035" placeholder="Contoh: 2024" value="${gtkEsc(item.tahunLulus)}">
                                    </div>
                                </div>
                            </div>

                            <div class="ks-pf-subbox" style="margin-bottom:6px;">
                                <div class="ks-pf-subbox-title">📋 Jabatan, Tugas Tambahan & Pembagian Tugas</div>
                                <div class="ks-pf-grid-2">
                                    <div class="form-group">
                                        <label for="gtk-ed-jab">Jabatan Utama</label>
                                        <input type="text" id="gtk-ed-jab" class="form-control" value="${gtkEsc(item.jabatanUtama)}">
                                    </div>
                                    <div class="form-group">
                                        <label for="gtk-ed-jp">Beban Jam Pelajaran (JP/Minggu)</label>
                                        <input type="number" id="gtk-ed-jp" class="form-control" min="0" max="60" placeholder="Contoh: 24" value="${gtkEsc(item.bebanJpSaved || item.bebanJp)}">
                                    </div>
                                </div>
                                <div class="form-group">
                                    <label for="gtk-ed-pokok">Rincian Tugas Pokok Mengajar / Kerja</label>
                                    <input type="text" id="gtk-ed-pokok" class="form-control" value="${gtkEsc(item.tugasPokok)}">
                                </div>
                                <div class="ks-pf-grid-2">
                                    <div class="form-group" style="margin-bottom:0;">
                                        <label for="gtk-ed-tambahan">Tugas Tambahan</label>
                                        <input type="text" id="gtk-ed-tambahan" class="form-control" placeholder="Contoh: Pembina Pramuka, Bendahara BOS" value="${gtkEsc(item.tugasTambahan)}">
                                    </div>
                                    <div class="form-group" style="margin-bottom:0;">
                                        <label for="gtk-ed-hp">No. HP / WhatsApp</label>
                                        <input type="text" id="gtk-ed-hp" class="form-control" placeholder="Opsional" value="${gtkEsc(item.noHp)}">
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div class="modal-actions adm-modal-footer-sticky">
                            <button type="button" class="btn btn-secondary" onclick="ksGtkTutupModal()">Batal</button>
                            <button type="submit" class="btn btn-primary">💾 Simpan & Kunci Biodata</button>
                        </div>
                    </form>
                ` : `
                    <div class="adm-modal-scroll" style="padding: 4px 2px;">
                        <div class="ks-pf-dl-grid" style="margin-bottom:14px;">
                            <div class="ks-pf-field">
                                <label>Status Kepegawaian</label>
                                <div class="ks-pf-val">${gtkEsc(item.statusKepegawaian || '-')} ${item.pangkatGol ? '(' + gtkEsc(item.pangkatGol) + ')' : ''}</div>
                            </div>
                            <div class="ks-pf-field">
                                <label>NIP / NUPTK</label>
                                <div class="ks-pf-val ks-pf-mono">${gtkEsc(item.nip || '-')}</div>
                            </div>
                            <div class="ks-pf-field ks-pf-field-full">
                                <label>Riwayat Pendidikan Terakhir</label>
                                <div class="ks-pf-val">${gtkEsc(pendStr || '-')}</div>
                            </div>
                            <div class="ks-pf-field">
                                <label>Jabatan Utama</label>
                                <div class="ks-pf-val">${gtkEsc(item.jabatanUtama || '-')}</div>
                            </div>
                            <div class="ks-pf-field">
                                <label>Beban Mengajar</label>
                                <div class="ks-pf-val">${gtkEsc(item.bebanJpSaved || item.bebanJp || '-')} JP / Minggu</div>
                            </div>
                            <div class="ks-pf-field ks-pf-field-full">
                                <label>Tugas Pokok</label>
                                <div class="ks-pf-val">${gtkEsc(item.tugasPokok || '-')}</div>
                            </div>
                            <div class="ks-pf-field">
                                <label>Tugas Tambahan</label>
                                <div class="ks-pf-val">${gtkEsc(item.tugasTambahan || '-')}</div>
                            </div>
                            <div class="ks-pf-field">
                                <label>No. HP / Kontak</label>
                                <div class="ks-pf-val">${gtkEsc(item.noHp || '-')}</div>
                            </div>
                        </div>
                        <p class="field-hint" style="margin:0;">🔒 Terakhir disimpan & dikunci pada <strong>${gtkEsc(gtkFormatWaktu(item.updatedAt))}</strong>.</p>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksGtkTutupModal()">Tutup</button>
                        <button type="button" class="btn btn-primary" onclick="ksGtkBukaModalBiodata('${gtkEsc(item.id)}', true)">
                            ✏️ Edit Biodata
                        </button>
                    </div>
                `}
            </div>
        </div>
    `;
}

function ksGtkSimpanBiodata(event, gtkId) {
    event.preventDefault();
    if (!window._ksGtkLastCtx) return;
    const { sess, ctx } = window._ksGtkLastCtx;

    const store = ksGtkGetSchoolStore(ctx.school.id);
    const tendikIdx = store.tendik.findIndex(t => t.id === gtkId);

    const jabBaru = (document.getElementById('gtk-ed-jab')?.value || '').trim();
    if (tendikIdx !== -1) {
        const namaBaru = (document.getElementById('gtk-ed-nama')?.value || '').trim();
        if (namaBaru) store.tendik[tendikIdx].nama = namaBaru;
        store.tendik[tendikIdx].jk = document.getElementById('gtk-ed-jk')?.value || 'L';
        if (jabBaru) store.tendik[tendikIdx].jabatan = jabBaru;
    }

    store.profiles[gtkId] = {
        ...(store.profiles[gtkId] || {}),
        statusKepegawaian: (document.getElementById('gtk-ed-status')?.value || '').trim(),
        nip:               (document.getElementById('gtk-ed-nip')?.value || '').trim(),
        pangkatGol:        (document.getElementById('gtk-ed-gol')?.value || '').trim(),
        pendidikanJenjang: (document.getElementById('gtk-ed-jenjang')?.value || '').trim(),
        pendidikanJurusan: (document.getElementById('gtk-ed-jurusan')?.value || '').trim(),
        pendidikanKampus:  (document.getElementById('gtk-ed-kampus')?.value || '').trim(),
        tahunLulus:        (document.getElementById('gtk-ed-lulus')?.value || '').trim(),
        jabatanUtama:      jabBaru,
        bebanJp:           (document.getElementById('gtk-ed-jp')?.value || '').trim(),
        tugasPokokCustom:  (document.getElementById('gtk-ed-pokok')?.value || '').trim(),
        tugasTambahan:     (document.getElementById('gtk-ed-tambahan')?.value || '').trim(),
        noHp:              (document.getElementById('gtk-ed-hp')?.value || '').trim(),
        updatedAt:         new Date().toISOString()
    };

    ksGtkSaveSchoolStore(ctx.school.id, store);
    ksGtkTutupModal();
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Simpan Biodata GTK', 'Portal Kepala Sekolah', `Pembaruan biodata & tugas GTK (${ctx.school.nama})`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Biodata & pembagian tugas GTK berhasil disimpan dan dikunci.', 'success');
    ksGtkRefreshUI();
}

function ksGtkBukaModalTambahTendik() {
    const root = document.getElementById('ks-gtk-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksGtkTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 480px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#fef3c7; color:#92400e;">STAF NON-AKUN</span>
                        <h3>+ Tambah Tenaga Kependidikan</h3>
                        <p>Untuk Operator Sekolah, TU, Pustakawan, atau Penjaga Sekolah yang tidak menggunakan akun login Guru.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksGtkTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksGtkSimpanTendikBaru(event)">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="tdk-nama">Nama Lengkap (Beserta Gelar) *</label>
                            <input type="text" id="tdk-nama" class="form-control" placeholder="Contoh: Ahmad Fauzi, S.Kom" required autofocus>
                        </div>
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="tdk-jk">Jenis Kelamin</label>
                                <select id="tdk-jk" class="form-control">
                                    <option value="L">Laki-laki</option>
                                    <option value="P">Perempuan</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="tdk-status">Status Kepegawaian *</label>
                                <select id="tdk-status" class="form-control" required>
                                    ${KS_STATUS_KEPEGAWAIAN.map(s => `<option value="${s}" ${s === 'PTT / Tendik Honorer' ? 'selected' : ''}>${s}</option>`).join('')}
                                </select>
                            </div>
                        </div>
                        <div class="form-group">
                            <label for="tdk-jab">Jabatan Utama *</label>
                            <select id="tdk-jab" class="form-control" required>
                                ${KS_JABATAN_TENDIK_PRESET.map(j => `<option value="${j}">${j}</option>`).join('')}
                            </select>
                        </div>
                    </div>
                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksGtkTutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">✓ Tambahkan ke Direktori</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksGtkSimpanTendikBaru(event) {
    event.preventDefault();
    if (!window._ksGtkLastCtx) return;
    const { sess, ctx } = window._ksGtkLastCtx;

    const nama = (document.getElementById('tdk-nama')?.value || '').trim();
    if (!nama) return;

    const store = ksGtkGetSchoolStore(ctx.school.id);
    const idBaru = 'tdk_' + Date.now();
    const jab = document.getElementById('tdk-jab')?.value || 'Tenaga Kependidikan';
    const statusKep = document.getElementById('tdk-status')?.value || 'PTT / Tendik Honorer';

    store.tendik.push({
        id: idBaru,
        nama,
        jk: document.getElementById('tdk-jk')?.value || 'L',
        jabatan: jab,
        statusKepegawaian: statusKep,
        createdAt: new Date().toISOString()
    });
    store.profiles[idBaru] = {
        jabatanUtama: jab,
        tugasPokokCustom: jab,
        statusKepegawaian: statusKep,
        updatedAt: new Date().toISOString()
    };

    ksGtkSaveSchoolStore(ctx.school.id, store);
    ksGtkTutupModal();
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Tambah Tendik', 'Portal Kepala Sekolah', `${nama} (${jab}) pada ${ctx.school.nama}`, sess);
    }
    if (typeof showToast === 'function') showToast(`✓ ${nama} berhasil ditambahkan ke Direktori GTK.`, 'success');
    ksGtkRefreshUI();
}

function ksGtkHapusTendik(tdkId) {
    if (!window._ksGtkLastCtx) return;
    if (!confirm('Hapus Tenaga Kependidikan non-akun ini dari direktori?')) return;

    const { ctx } = window._ksGtkLastCtx;
    const store = ksGtkGetSchoolStore(ctx.school.id);
    store.tendik = store.tendik.filter(t => t.id !== tdkId);
    delete store.profiles[tdkId];
    ksGtkSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') showToast('Data Tenaga Kependidikan dihapus.', 'info');
    ksGtkRefreshUI();
}

function ksGtkToggleEditMetaTugas(flag) {
    window._ksGtkState.editMetaTugas = Boolean(flag);
    ksGtkRefreshUI();
}

function ksGtkSimpanMetaTugas(event) {
    event.preventDefault();
    if (!window._ksGtkLastCtx) return;
    const { ctx } = window._ksGtkLastCtx;

    const store = ksGtkGetSchoolStore(ctx.school.id);
    store.meta = {
        ...store.meta,
        tahunPelajaran: (document.getElementById('gtk-meta-tp')?.value || '2026/2027').trim(),
        semester:       (document.getElementById('gtk-meta-sem')?.value || 'Ganjil').trim(),
        noSkPembagian:  (document.getElementById('gtk-meta-sk')?.value || '').trim(),
        updatedAt:      new Date().toISOString()
    };
    ksGtkSaveSchoolStore(ctx.school.id, store);
    window._ksGtkState.editMetaTugas = false;
    if (typeof showToast === 'function') showToast('🔒 Info SK Pembagian Tugas disimpan dan dikunci.', 'success');
    ksGtkRefreshUI();
}

// =========================================================
// 7. NAVIGASI SUB-TAB & FILTER GTK
// =========================================================
function ksGtkSwitchTab(tabId) {
    window._ksGtkState.activeTab = tabId;
    ksGtkRefreshUI();
}

function ksGtkSetFilter(key, val) {
    window._ksGtkState[key] = val;
    ksGtkRefreshUI();
    if (key === 'search') {
        const inp = document.querySelector('.ks-gtk-search');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksGtkRefreshUI() {
    const root = document.getElementById('ks-gtk-root');
    if (!root || !window._ksGtkLastCtx) return;
    const { sess, ctx } = window._ksGtkLastCtx;
    root.innerHTML = ksGtkBuildFullHTML(sess, ctx);
}

// =========================================================
// 8. MODE PEMANTAUAN "KACA SATU ARAH" (STRICT READ-ONLY)
// =========================================================
function getKepsekMonitorInfo() {
    try {
        const raw = sessionStorage.getItem(KS_MONITOR_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

function isKepsekMonitoringActive() {
    return Boolean(getKepsekMonitorInfo());
}

function ksMonitorNotifyBlocked() {
    const now = Date.now();
    if (now - ksMonitorLastToast < 1200) return;
    ksMonitorLastToast = now;
    if (typeof showToast === 'function') {
        showToast('🔒 Mode Pemantauan Kepala Sekolah: Hanya Lihat — data guru tidak dapat diubah.', 'warning');
    }
}

function mulaiPantauGuruDariKepsek(guruUserId) {
    const kepsekSess = typeof ksGetSession === 'function' ? ksGetSession() : null;
    if (!kepsekSess || kepsekSess.role !== 'kepsek') {
        if (typeof showToast === 'function') showToast('Fitur pantau hanya tersedia pada sesi Kepala Sekolah.', 'warning');
        return;
    }

    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const schools = typeof getDaftarSekolahTerdaftar === 'function' ? getDaftarSekolahTerdaftar() : [];
    const guru = users.find(u => u.id === guruUserId && u.role === 'guru');

    if (!guru) {
        if (typeof showToast === 'function') showToast('Akun guru tidak ditemukan.', 'error');
        return;
    }

    // Pastikan hanya bisa memantau guru dari sekolah yang sama
    const ksCtx = typeof ksGetSchoolContext === 'function' ? ksGetSchoolContext(kepsekSess) : null;
    if (ksCtx && guru.schoolId && guru.schoolId !== ksCtx.school.id) {
        if (typeof showToast === 'function') showToast('Anda hanya dapat memantau guru dari sekolah yang sama.', 'error');
        return;
    }

    // Bersihkan sisa konteks sementara sebelum masuk halaman guru
    sessionStorage.removeItem('edusmart_gm_autorouted_for');
    sessionStorage.removeItem('edusmart_portal_siswa_id');
    window._portalSiswaAktif = null;
    if (typeof hapusPitaGuruMapelDOM === 'function') hapusPitaGuruMapelDOM();
    if (typeof hapusPitaPenggantiDOM === 'function') hapusPitaPenggantiDOM();
    if (typeof hentikanObserverRbac === 'function') hentikanObserverRbac();
    if (typeof hapusBannerRbacDOM === 'function') hapusBannerRbacDOM();

    const schObj = schools.find(s => s.id === guru.schoolId) || ksCtx?.school || schools[0];
    let resolvedClassId = guru.classId || '';
    let infoTugas = guru.subRole === 'Guru Mapel'
        ? `Guru Mapel • ${guru.mapelDiampu || 'Mapel'}`
        : 'Guru Kelas';

    if (guru.subRole !== 'Guru Mapel') {
        let clsObj = typeof getDaftarKelasTerdaftar === 'function'
            ? getDaftarKelasTerdaftar().find(c => c.id === resolvedClassId)
            : null;
        if (!clsObj && schObj && typeof pastikanRombelTersedia === 'function') {
            clsObj = pastikanRombelTersedia(schObj.id, guru.tingkat || guru.kelasDiampu || 'IV', guru.rombel || '', guru.id);
        }
        if (clsObj) {
            resolvedClassId = clsObj.id;
            if (typeof setKonteksKelasAktif === 'function') setKonteksKelasAktif(clsObj.id);
            infoTugas = `Guru Kelas • ${clsObj.namaKelas} (${clsObj.fase})`;
        }
    } else if (schObj && typeof getDaftarKelasTerdaftar === 'function') {
        const firstCls = getDaftarKelasTerdaftar(schObj.id)[0] || getDaftarKelasTerdaftar()[0];
        if (firstCls && typeof setKonteksKelasAktif === 'function') setKonteksKelasAktif(firstCls.id);
    }

    const monitorSess = {
        role: 'guru',
        userId: guru.id,
        schoolId: schObj?.id || guru.schoolId || '',
        classId: resolvedClassId,
        nama: guru.nama,
        subRole: guru.subRole || 'Guru Kelas',
        kelasDiampu: guru.kelasDiampu || '',
        mapelKode: guru.mapelKode || '',
        mapelDiampu: guru.mapelDiampu || '',
        username: guru.username,
        monitoredByKepsek: true
    };

    const targetLabel = `${guru.nama} (${infoTugas})`;

    // Simpan sesi guru terlebih dahulu sebelum memasang kunci DB read-only
    if (typeof simpanSesiAplikasiUniversal === 'function') {
        simpanSesiAplikasiUniversal(monitorSess);
    }
    if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
        EduDB.setRaw('session', monitorSess);
    }

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Pantau Akun Guru (Hanya Lihat)', 'Portal Kepala Sekolah', `Kepsek memantau ${targetLabel}`, kepsekSess);
    }

    // Aktifkan status Pemantauan Read-Only
    sessionStorage.setItem(KS_MONITOR_KEY, JSON.stringify({
        kepsekSession: kepsekSess,
        targetLabel,
        targetUserId: guru.id,
        returnRoute: '/kepsek/manajemen-gtk'
    }));

    renderBannerPemantauanKepsek();
    aktifkanPengunciReadOnlyKepsek();

    if (typeof showToast === 'function') {
        showToast(`👁️ Memantau ${targetLabel} (Mode Hanya Lihat)`, 'info');
    }

    if (typeof navigateTo === 'function') {
        navigateTo('/guru/dashboard');
    } else {
        window.location.hash = '#/guru/dashboard';
    }
}

function kembaliKeManajemenGtkDariPantau() {
    const info = getKepsekMonitorInfo();
    // Cabut kunci pemantauan TERLEBIH DAHULU agar sesi Kepsek bisa ditulis kembali dengan bersih
    sessionStorage.removeItem(KS_MONITOR_KEY);
    sessionStorage.removeItem('edusmart_gm_autorouted_for');
    sessionStorage.removeItem('edusmart_portal_siswa_id');
    window._portalSiswaAktif = null;

    hentikanPengunciReadOnlyKepsek();
    hapusBannerPemantauanKepsekDOM();

    if (typeof setKonteksKelasAktif === 'function') setKonteksKelasAktif(null);
    if (typeof hapusPitaGuruMapelDOM === 'function') hapusPitaGuruMapelDOM();
    if (typeof hapusPitaPenggantiDOM === 'function') hapusPitaPenggantiDOM();
    if (typeof hentikanObserverRbac === 'function') hentikanObserverRbac();
    if (typeof hapusBannerRbacDOM === 'function') hapusBannerRbacDOM();

    const ksSess = info?.kepsekSession || null;
    if (ksSess) {
        if (typeof simpanSesiAplikasiUniversal === 'function') {
            simpanSesiAplikasiUniversal(ksSess);
        }
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw('session', ksSess);
        }
        if (typeof showToast === 'function') {
            showToast('✓ Kembali ke Manajemen GTK (Portal Kepala Sekolah).', 'success');
        }
        const target = info?.returnRoute || '/kepsek/manajemen-gtk';
        if (typeof ksNavigate === 'function') ksNavigate(target);
        else window.location.hash = '#' + target;
    } else {
        window.location.hash = '#/';
    }
}

function hapusBannerPemantauanKepsekDOM() {
    document.getElementById('ks-monitor-banner')?.remove();
    document.body.classList.remove('ks-monitoring-mode');
}

function renderBannerPemantauanKepsek() {
    const info = getKepsekMonitorInfo();
    if (!info) {
        hapusBannerPemantauanKepsekDOM();
        return;
    }

    document.body.classList.add('ks-monitoring-mode');
    let banner = document.getElementById('ks-monitor-banner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'ks-monitor-banner';
        banner.className = 'ks-monitor-banner no-print';
        const impBanner = document.getElementById('admin-impersonate-banner');
        if (impBanner && impBanner.parentNode) {
            impBanner.insertAdjacentElement('afterend', banner);
        } else {
            document.body.prepend(banner);
        }
    }

    banner.innerHTML = `
        <div class="ks-mon-left">
            <span class="ks-mon-pill">🔒 MODE PANTAU KEPALA SEKOLAH • HANYA LIHAT</span>
            <span>Memantau: <strong>${gtkEsc(info.targetLabel || 'Guru')}</strong></span>
        </div>
        <button type="button" class="ks-mon-back-btn" onclick="kembaliKeManajemenGtkDariPantau()">
            ← Kembali ke Manajemen GTK
        </button>
    `;
}

// Cek apakah sebuah tombol aman (hanya navigasi, lihat detail, cetak, filter, atau pindah kelas)
function isTombolAmanSaatPantauKepsek(btn) {
    if (!btn) return true;
    if (btn.closest('#ks-monitor-banner') || btn.closest('#admin-impersonate-banner')) return true;

    const oc = (btn.getAttribute('onclick') || '').toLowerCase();
    const txt = (btn.textContent || '').trim().toLowerCase();
    const type = (btn.getAttribute('type') || '').toLowerCase();

    // Izinkan navigasi, pindah kelas, buka jadwal, filter, cetak, lihat detail, dan tutup modal
    if (
        btn.classList.contains('gm-ws-pill') ||
        btn.classList.contains('gm-ws-jadwal-btn') ||
        btn.classList.contains('modal-close') ||
        btn.classList.contains('gm-toggle-other-btn') ||
        oc.includes('navigateto(') ||
        oc.includes('bukakelasdanmenugm(') ||
        oc.includes('pindahkelasgurumapel(') ||
        oc.includes('bukamodaljadwalmengajargm(') ||
        oc.includes('window.print') ||
        oc.includes('cetak') ||
        oc.includes('tutupmodal') ||
        oc.includes('closemodal')
    ) {
        // Pastikan bukan tombol aksi destruktif yang kebetulan memanggil fungsi lain
        if (!/hapus|delete|reset|simpan|save|generate/.test(oc)) return true;
    }

    // Tombol submit form atau tombol yang jelas bersifat ubah data -> KUNCI
    if (type === 'submit') return false;
    if (/simpan|save|tambah|add|hapus|delete|del|edit|ubah|update|generate|reset|buat|create|kirim|upload|impor|restore|setujui|tolak|mulai|terbitkan|arsip/.test(oc)) {
        return false;
    }
    if (/^(simpan|tambah|\+\s|hapus|edit|ubah|buat|generate|reset|kirim|upload|impor|terbitkan|mulai|catat|setujui|tolak)|💾|🗑️|✏️|🎲/.test(txt)) {
        // Pengecualian untuk teks tombol navigasi cepat seperti "+ input nilai" yang sudah lolos via navigateTo di atas
        return false;
    }
    return true;
}

function kunciAntarmukaHalamanGuruUntukPantau() {
    if (!isKepsekMonitoringActive()) return;
    const app = document.getElementById('app');
    if (!app) return;

    // 1. Kunci tombol ubah/simpan/hapus/tambah di dalam halaman guru
    app.querySelectorAll('button, input[type="submit"], a[onclick]').forEach(el => {
        if (el.closest('#ks-monitor-banner')) return;

        // Ubah tombol "Keluar" di topbar guru agar kembali ke Manajemen GTK (bukan logout total)
        const txt = (el.textContent || '').trim().toLowerCase();
        const oc = (el.getAttribute('onclick') || '').toLowerCase();
        if (txt === 'keluar' || oc.includes('logout')) {
            if (el.dataset.ksMonLogoutHook !== '1') {
                el.dataset.ksMonLogoutHook = '1';
                el.removeAttribute('onclick');
                el.textContent = '← Tutup Pantau';
                el.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    kembaliKeManajemenGtkDariPantau();
                }, true);
            }
            return;
        }

        if (!isTombolAmanSaatPantauKepsek(el)) {
            if (el.dataset.ksMonLocked !== '1') {
                el.dataset.ksMonLocked = '1';
                el.classList.add('ks-mon-locked-ctrl');
                el.setAttribute('title', 'Terkunci: Mode Pemantauan Kepala Sekolah (Hanya Lihat)');
                el.setAttribute('aria-disabled', 'true');
            }
        }
    });

    // 2. Kunci input/textarea/checkbox/radio di dalam form entri data (kecuali kolom cari/filter)
    app.querySelectorAll('input, textarea').forEach(inp => {
        if (inp.closest('#ks-monitor-banner')) return;
        const hint = `${inp.id} ${inp.name} ${inp.placeholder} ${inp.className}`.toLowerCase();
        const isFilterOrSearch = /cari|search|filter|bulan|tanggal|tgl/.test(hint) && !inp.closest('form');
        if (isFilterOrSearch) return;

        if (['checkbox', 'radio', 'file'].includes(inp.type)) {
            inp.disabled = true;
        } else if (!['button', 'submit'].includes(inp.type)) {
            inp.readOnly = true;
        }
        inp.classList.add('ks-mon-readonly-input');
    });
}

function pasangGuardDatabaseReadOnlyKepsek() {
    if (ksMonitorDbGuardInstalled || typeof EduDB === 'undefined') return;
    ksMonitorDbGuardInstalled = true;

    const isSafeKey = (k) => /^(session|active_class|edusmart_active_class|admin_logs)$/i.test(String(k || ''));

    if (typeof EduDB.set === 'function' && !EduDB.set._ksMonGuarded) {
        const origSet = EduDB.set.bind(EduDB);
        EduDB.set = function (key, val) {
            if (isKepsekMonitoringActive() && !isSafeKey(key)) {
                ksMonitorNotifyBlocked();
                return false;
            }
            return origSet(key, val);
        };
        EduDB.set._ksMonGuarded = true;
    }

    if (typeof EduDB.setForClass === 'function' && !EduDB.setForClass._ksMonGuarded) {
        const origSetForClass = EduDB.setForClass.bind(EduDB);
        EduDB.setForClass = function (clsId, key, val) {
            if (isKepsekMonitoringActive() && !isSafeKey(key)) {
                ksMonitorNotifyBlocked();
                return false;
            }
            return origSetForClass(clsId, key, val);
        };
        EduDB.setForClass._ksMonGuarded = true;
    }
}

function aktifkanPengunciReadOnlyKepsek() {
    pasangGuardDatabaseReadOnlyKepsek();

    if (!ksMonitorSubmitGuardInstalled) {
        ksMonitorSubmitGuardInstalled = true;

        // Blokir seluruh submit form saat mode pantau aktif
        document.addEventListener('submit', (e) => {
            if (!isKepsekMonitoringActive()) return;
            if (e.target?.closest?.('#ks-monitor-banner')) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            ksMonitorNotifyBlocked();
        }, true);

        // Blokir klik pada kontrol yang terkunci (capture phase)
        document.addEventListener('click', (e) => {
            if (!isKepsekMonitoringActive()) return;
            const lockedEl = e.target?.closest?.('[data-ks-mon-locked="1"], .ks-mon-locked-ctrl');
            if (lockedEl) {
                e.preventDefault();
                e.stopImmediatePropagation();
                ksMonitorNotifyBlocked();
            }
        }, true);
    }

    kunciAntarmukaHalamanGuruUntukPantau();
    setTimeout(kunciAntarmukaHalamanGuruUntukPantau, 120);

    const app = document.getElementById('app');
    if (app && !ksMonitorObserver) {
        ksMonitorObserver = new MutationObserver(() => {
            if (!isKepsekMonitoringActive()) {
                hentikanPengunciReadOnlyKepsek();
                return;
            }
            kunciAntarmukaHalamanGuruUntukPantau();
        });
        ksMonitorObserver.observe(app, { childList: true, subtree: true });
    }
}

function hentikanPengunciReadOnlyKepsek() {
    if (ksMonitorObserver) {
        ksMonitorObserver.disconnect();
        ksMonitorObserver = null;
    }
}

// Pulihkan banner & pengunci jika browser di-refresh saat Kepsek sedang memantau guru
window.addEventListener('DOMContentLoaded', () => {
    pasangGuardDatabaseReadOnlyKepsek();
    if (isKepsekMonitoringActive()) {
        renderBannerPemantauanKepsek();
        aktifkanPengunciReadOnlyKepsek();
    }
});

window.addEventListener('hashchange', () => {
    if (isKepsekMonitoringActive()) {
        const p = window.location.hash.replace(/^#/, '').split('?')[0];
        if (p === '/' || p === '/login' || p.startsWith('/kepsek')) {
            // Jika pengguna kembali ke rute Kepsek/Login, hentikan mode pantau otomatis
            sessionStorage.removeItem(KS_MONITOR_KEY);
            hentikanPengunciReadOnlyKepsek();
            hapusBannerPemantauanKepsekDOM();
            return;
        }
        renderBannerPemantauanKepsek();
        setTimeout(kunciAntarmukaHalamanGuruUntukPantau, 90);
    }
});

// =========================================================
// 9. DAFTARKAN HALAMAN MANAJEMEN GTK KE ROUTER KEPSEK
// =========================================================
window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};
window.KEPSEK_PAGE_RENDERERS['/kepsek/manajemen-gtk'] = function (sess, ctx) {
    window._ksGtkLastCtx = { sess, ctx };
    window._ksGtkState.editMetaTugas = false;
    return `<div id="ks-gtk-root">${ksGtkBuildFullHTML(sess, ctx)}</div>`;
};