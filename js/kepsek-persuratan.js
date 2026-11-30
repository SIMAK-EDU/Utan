/* =========================================================
   TAHAP 61: HALAMAN ADMINISTRASI DAN PERSURATAN (PORTAL KEPSEK)
   - PENCATATAN KODE & NOMOR SURAT (BUKAN EDITOR PEMBUAT SURAT)
   - SUB-TAB 1: BUKU AGENDA SURAT MASUK, RADAR TENGGAT & DISPOSISI
   - SUB-TAB 2: BUKU AGENDA SURAT KELUAR, GENERATOR KODE OTOMATIS,
                CEK ANTI-DUPLIKAT & TAUTAN BALASAN SURAT MASUK
   ========================================================= */

const KS_SURAT_DB_KEY = 'kepsek_persuratan_v1';

// Kamus Kode Klasifikasi Arsip Populer untuk Sekolah Dasar
const KS_SURAT_KLASIFIKASI = [
    { code: '421.2',   label: '421.2 — Pendidikan Dasar (SD / Umum)' },
    { code: '400.3.5', label: '400.3.5 — Pendidikan Dasar (Permendagri Baru)' },
    { code: '422',     label: '422 — Kesiswaan, PPDB, Mutasi & Rapor' },
    { code: '423',     label: '423 — Kurikulum, Pembelajaran & Asesmen' },
    { code: '800',     label: '800 — Kepegawaian, GTK, SK & Cuti' },
    { code: '900',     label: '900 — Keuangan, BOSP / BOS & Anggaran' },
    { code: '005',     label: '005 — Undangan Rapat / Kegiatan' },
    { code: '094',     label: '094 — Surat Tugas & Perjalanan Dinas (SPPD)' },
    { code: '020',     label: '020 — Sarana Prasarana & Inventaris' },
    { code: '070',     label: '070 — Kemitraan, Komite & Humas' },
    { code: '000',     label: '000 — Administrasi Umum & Lainnya' }
];
window.KS_SURAT_KLASIFIKASI = KS_SURAT_KLASIFIKASI;

const KS_SURAT_SIFAT = {
    biasa:   { code: 'biasa',   label: 'Biasa',             short: 'Biasa',   cls: 'sr61-sf-biasa',   ico: '📄' },
    penting: { code: 'penting', label: 'Penting',           short: 'Penting', cls: 'sr61-sf-penting', ico: '⭐' },
    segera:  { code: 'segera',  label: 'Segera / Mendesak', short: 'Segera',  cls: 'sr61-sf-segera',  ico: '🚨' },
    rahasia: { code: 'rahasia', label: 'Rahasia',           short: 'Rahasia', cls: 'sr61-sf-rahasia', ico: '🔒' }
};
window.KS_SURAT_SIFAT = KS_SURAT_SIFAT;

const KS_SURAT_IN_STATUS = {
    baru:         { code: 'baru',         label: 'Baru Diterima',   cls: 'sr61-st-baru',   ico: '📥' },
    didisposisi:  { code: 'didisposisi',  label: 'Didisposisikan',  cls: 'sr61-st-disp',   ico: '➡️' },
    dibalas:      { code: 'dibalas',      label: 'Sudah Dibalas',   cls: 'sr61-st-reply',  ico: '↩️' },
    selesai:      { code: 'selesai',      label: 'Selesai / Arsip', cls: 'sr61-st-done',   ico: '✅' }
};
window.KS_SURAT_IN_STATUS = KS_SURAT_IN_STATUS;

const KS_SURAT_ROMAN_MONTHS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];

// Kait modular untuk Tahap 62 (Arsip Digital Terpadu, Pencarian Kilat & Disposisi Dashboard Guru)
window.KEPSEK_SURAT_TAB_RENDERERS = window.KEPSEK_SURAT_TAB_RENDERERS || {};

window._ksSuratState = {
    activeTab: 'masuk',     // 'masuk' | 'keluar' | 'arsip'
    editFormat: false,
    // Filter Surat Masuk
    inSearch: '',
    inFilterSifat: 'all',
    inFilterStatus: 'all',
    inFilterKlas: 'all',
    // Filter Surat Keluar
    outSearch: '',
    outFilterSifat: 'all',
    outFilterKlas: 'all',
    // Pending upload scan
    pendingScanFile: null
};
window._ksSuratLastCtx = null;

// =========================================================
// 1. HELPER ESCAPE, TANGGAL, KODE SEKOLAH & PENYIMPANAN MULTI-TAHUN
// =========================================================
function srEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
window.srEsc = srEsc;

function srTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
window.srTodayStr = srTodayStr;

function srParseDate(dateStr) {
    const [y, m, d] = String(dateStr || '').split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
}

function srDiffDays(targetDateStr) {
    const t = srParseDate(targetDateStr);
    const now = srParseDate(srTodayStr());
    if (!t || !now) return null;
    return Math.round((t.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
}
window.srDiffDays = srDiffDays;

function srFormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    const dt = srParseDate(dateStr);
    if (!dt) return dateStr;
    try {
        return dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
        return dateStr;
    }
}
window.srFormatTanggal = srFormatTanggal;

function srFormatWaktu(isoStr) {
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
window.srFormatWaktu = srFormatWaktu;

function srDeriveSchoolShortCode(schoolName = '') {
    const clean = String(schoolName || 'SDN').toUpperCase().replace(/[^A-Z0-9\s]/g, '').trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'SDN';
    if (parts[0] === 'SDN' || parts[0] === 'SD') {
        const rest = parts.slice(1).map(w => (/^\d+$/.test(w) ? w : w.slice(0, 3))).join('-');
        return rest ? `${parts[0]}-${rest}`.slice(0, 14) : parts[0];
    }
    return parts.map(w => (/^\d+$/.test(w) ? w : w[0])).join('').slice(0, 12) || 'SDN';
}

function ksSuratReadAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(KS_SURAT_DB_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + KS_SURAT_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function ksSuratWriteAll(mapObj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(KS_SURAT_DB_KEY, mapObj);
        } else {
            localStorage.setItem('edusmart_' + KS_SURAT_DB_KEY, JSON.stringify(mapObj));
        }
    } catch (e) {
        console.error('[Tahap 61 - Simpan Persuratan]', e);
    }
}

function ksSuratEmptyYearBucket(tahun) {
    return {
        tahun: String(tahun),
        masuk: [],  // { id, urut, nomorAgenda, nomorSurat, klasifikasi, tanggalSurat, tanggalTerima, pengirim, perihal, sifat, tenggat, status, disposisiUserId, disposisiNama, disposisiInstruksi, disposisiStatus, disposisiCatatanGuru, disposisiDoneAt, balasanKeluarId, balasanKeluarNomor, lokasiOdner, catatan, file, updatedAt }
        keluar: []  // { id, urut, nomorSurat, klasifikasi, tanggalSurat, tujuan, perihal, sifat, pengolah, balasanSuratMasukId, balasanSuratMasukNomor, lokasiOdner, catatan, file, updatedAt }
    };
}
window.ksSuratEmptyYearBucket = ksSuratEmptyYearBucket;

function ksSuratGetSchoolStore(schoolId, schoolName = '') {
    const all = ksSuratReadAll();
    const cur = (schoolId && all[schoolId]) ? all[schoolId] : {};
    const curYear = String(cur.activeYear || new Date().getFullYear());
    const years = (cur.years && typeof cur.years === 'object') ? { ...cur.years } : {};

    if (!years[curYear]) {
        years[curYear] = ksSuratEmptyYearBucket(curYear);
    } else {
        years[curYear] = {
            tahun: curYear,
            masuk: Array.isArray(years[curYear].masuk) ? years[curYear].masuk : [],
            keluar: Array.isArray(years[curYear].keluar) ? years[curYear].keluar : []
        };
    }

    return {
        activeYear: curYear,
        format: {
            kodeSekolah: srDeriveSchoolShortCode(schoolName),
            formatBulan: 'romawi', // 'romawi' | 'angka'
            prefixAgenda: 'AGM',
            defaultOdnerMasuk: `Odner Surat Masuk ${curYear}`,
            defaultOdnerKeluar: `Odner Surat Keluar ${curYear}`,
            configured: false,
            updatedAt: '',
            ...(cur.format || {})
        },
        years
    };
}
window.ksSuratGetSchoolStore = ksSuratGetSchoolStore;

function ksSuratSaveSchoolStore(schoolId, store) {
    if (!schoolId) return;
    const all = ksSuratReadAll();
    all[schoolId] = store;
    ksSuratWriteAll(all);
}
window.ksSuratSaveSchoolStore = ksSuratSaveSchoolStore;

function ksSuratGetStaffOptions(ctx) {
    if (typeof ksProkerGetSchoolStaffOptions === 'function') {
        return ksProkerGetSchoolStaffOptions(ctx);
    }
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    return users
        .filter(u => u.schoolId === ctx.school.id && u.role === 'guru' && u.status !== 'nonaktif' && u.status !== 'pending')
        .map(u => ({ id: u.id, nama: u.nama, tugas: u.subRole || 'Guru' }));
}
window.ksSuratGetStaffOptions = ksSuratGetStaffOptions;

// =========================================================
// 2. GENERATOR NOMOR AGENDA & NOMOR SURAT KELUAR + ANTI-DUPLIKAT
// =========================================================
function ksSuratNextAgendaNumber(masukList, prefix = 'AGM', tahun = '') {
    const thn = String(tahun || new Date().getFullYear());
    let maxUrut = 0;
    (masukList || []).forEach(it => {
        const u = Number(it.urut) || 0;
        if (u > maxUrut) maxUrut = u;
        const m = String(it.nomorAgenda || '').match(/(\d+)\s*$/);
        if (m) {
            const parsed = parseInt(m[1], 10);
            if (isFinite(parsed) && parsed > maxUrut) maxUrut = parsed;
        }
    });
    const nextUrut = maxUrut + 1;
    return {
        urut: nextUrut,
        nomorAgenda: `${(prefix || 'AGM').toUpperCase()}/${thn}/${String(nextUrut).padStart(3, '0')}`
    };
}

function ksSuratGenerateOutgoingNumber(keluarList, klasCode, dateStr, fmt, tahunFallback = '') {
    let maxUrut = 0;
    (keluarList || []).forEach(it => {
        const u = Number(it.urut) || 0;
        if (u > maxUrut) maxUrut = u;
    });
    const nextUrut = maxUrut + 1;
    const urutStr = String(nextUrut).padStart(3, '0');

    const dt = srParseDate(dateStr) || new Date();
    const monthIdx = dt.getMonth(); // 0..11
    const bulanToken = (fmt?.formatBulan === 'angka')
        ? String(monthIdx + 1).padStart(2, '0')
        : (KS_SURAT_ROMAN_MONTHS[monthIdx] || 'I');
    const thn = String(dt.getFullYear() || tahunFallback || new Date().getFullYear());
    const kodeSch = (fmt?.kodeSekolah || 'SDN').trim().toUpperCase();
    const cleanKlas = String(klasCode || '421.2').trim() || '421.2';

    return {
        urut: nextUrut,
        nomorSurat: `${cleanKlas}/${urutStr}/${kodeSch}/${bulanToken}/${thn}`
    };
}
window.ksSuratGenerateOutgoingNumber = ksSuratGenerateOutgoingNumber;

function ksSuratCheckDuplicateOut(keluarList, nomorSurat, excludeId = '') {
    const norm = String(nomorSurat || '').trim().toLowerCase();
    if (!norm) return null;
    return (keluarList || []).find(it =>
        it.id !== excludeId && String(it.nomorSurat || '').trim().toLowerCase() === norm
    ) || null;
}

function ksSuratGetKlasifikasiShort(code) {
    const found = KS_SURAT_KLASIFIKASI.find(k => k.code === code);
    if (!found) return code || '-';
    return found.label.split('—')[1]?.trim() || found.code;
}
window.ksSuratGetKlasifikasiShort = ksSuratGetKlasifikasiShort;

// =========================================================
// 3. RENDER HALAMAN UTAMA ADMINISTRASI & PERSURATAN (3 SUB-TAB)
// =========================================================
function ksSuratBuildFullHTML(sess, ctx) {
    const store = ksSuratGetSchoolStore(ctx.school.id, ctx.school.nama);
    const activeYear = store.activeYear;
    const yr = store.years[activeYear] || ksSuratEmptyYearBucket(activeYear);
    const st = window._ksSuratState;

    const masuk = yr.masuk || [];
    const keluar = yr.keluar || [];
    const totalSemua = masuk.length + keluar.length;
    const jmlDisposisiAktif = masuk.filter(m => m.disposisiUserId && m.disposisiStatus !== 'selesai' && m.status !== 'selesai').length;
    const jmlScan = masuk.filter(m => m.file?.fileId).length + keluar.filter(k => k.file?.fileId).length;

    // Radar Tenggat Surat Masuk (<= 3 hari atau terlewat & belum selesai/dibalas)
    const radarTenggat = masuk
        .filter(m => m.tenggat && m.status !== 'selesai' && m.status !== 'dibalas')
        .map(m => ({ ...m, daysLeft: srDiffDays(m.tenggat) }))
        .filter(m => m.daysLeft !== null && m.daysLeft <= 3)
        .sort((a, b) => a.daysLeft - b.daysLeft);

    const availableYears = Array.from(new Set([
        ...Object.keys(store.years || {}),
        String(new Date().getFullYear()),
        String(new Date().getFullYear() + 1)
    ])).sort().reverse();

    const tabs = [
        { id: 'masuk',  label: '📥 Surat Masuk (Agenda & Disposisi)', badge: String(masuk.length) },
        { id: 'keluar', label: '📤 Surat Keluar (Kode & Nomor)',      badge: String(keluar.length) },
        { id: 'arsip',  label: '🗄️ Arsip Digital & Pencarian',        badge: typeof window.KEPSEK_SURAT_TAB_RENDERERS.arsip === 'function' ? String(totalSemua) : 'Tahap 62' }
    ];

    let tabHTML = '';
    if (st.activeTab === 'masuk') {
        tabHTML = ksSuratBuildTabMasukHTML(sess, ctx, store, yr, radarTenggat);
    } else if (st.activeTab === 'keluar') {
        tabHTML = ksSuratBuildTabKeluarHTML(sess, ctx, store, yr);
    } else if (st.activeTab === 'arsip') {
        tabHTML = typeof window.KEPSEK_SURAT_TAB_RENDERERS.arsip === 'function'
            ? window.KEPSEK_SURAT_TAB_RENDERERS.arsip(sess, ctx, store, yr)
            : ksSuratBuildUpcomingHTML(
                '🗄️',
                'Arsip Digital Terpadu, Pencarian Kilat & Disposisi Dashboard Guru',
                'Tahap 62',
                'Menggabungkan seluruh kode Surat Masuk & Surat Keluar dalam satu indeks pencarian kilat multi-filter (kode, bulan, klasifikasi, sifat, lokasi odner fisik), grafik korespondensi bulanan SVG, serta kartu notifikasi disposisi langsung di Dashboard Guru.'
            );
    }

    return `
        <!-- Hero Agenda Persuratan & Pemilih Tahun Arsip -->
        <section class="ks-mv52-hero-card no-print">
            <div class="ks-mv52-hero-left">
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                    <span class="ks-hero-eyebrow" style="margin:0; background:rgba(16,185,129,0.22); border-color:rgba(16,185,129,0.45); color:#a7f3d0;">
                        BUKU AGENDA & KONTROL KODE SURAT • TAHUN ${srEsc(activeYear)}
                    </span>
                    <span class="ks-keu58-role-badge">
                        🏷️ Kode Sekolah: ${srEsc(store.format.kodeSekolah)}
                    </span>
                </div>
                <h2>Administrasi & Persuratan — ${srEsc(ctx.school.nama)}</h2>
                <p>
                    Pencatatan kode dan nomor surat masuk-keluar otomatis <strong>anti-duplikat</strong>, kontrol disposisi guru, pelacak lokasi map/odner fisik, serta penyimpanan scan arsip digital.
                </p>
                <div class="ks-mv52-hero-pills">
                    <span>📥 Masuk: <strong>${masuk.length}</strong></span>
                    <span>📤 Keluar: <strong>${keluar.length}</strong></span>
                    <span>➡️ Disposisi Aktif: <strong>${jmlDisposisiAktif}</strong></span>
                    <span>📎 Berkas Scan: <strong>${jmlScan}</strong></span>
                </div>
            </div>

            <div class="ks-keu58-hero-right">
                <div class="ks-keu58-year-box">
                    <label for="sr61-year-sel">Tahun Arsip</label>
                    <div style="display:flex; gap:6px;">
                        <select id="sr61-year-sel" class="form-control ks-keu58-year-sel" onchange="ksSuratSwitchYear(this.value)">
                            ${availableYears.map(y => `<option value="${y}" ${y === activeYear ? 'selected' : ''}>Tahun ${y}</option>`).join('')}
                        </select>
                        <button type="button" class="ks-keu58-yr-btn" title="Tambah Tahun Arsip Baru" onclick="ksSuratTambahTahunBaru()">+</button>
                    </div>
                </div>
                <button type="button" class="ks-sr61-cfg-btn" onclick="ksSuratToggleEditFormat()">
                    ⚙️ Format Nomor
                </button>
            </div>
        </section>

        <!-- Panel Pengaturan Format Nomor Surat Sekolah (Opsional / Toggle) -->
        ${st.editFormat ? `
            <section class="ks-pf-card is-editing-card no-print" style="margin-bottom:16px;">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row">
                            <h3>⚙️ Pengaturan Pola Penomoran Surat Sekolah</h3>
                            <span class="ks-pf-lock-badge is-editing">Berlaku Otomatis pada Generator Kode</span>
                        </div>
                        <p>Pratinjau pola otomatis: <code class="ks-sp56-code-badge">421.2/001/${srEsc(store.format.kodeSekolah)}/${store.format.formatBulan === 'angka' ? '11' : 'XI'}/${srEsc(activeYear)}</code></p>
                    </div>
                </div>

                <form onsubmit="ksSuratSimpanFormat(event)">
                    <div class="ks-pf-grid-3">
                        <div class="form-group">
                            <label for="sr61-fmt-kode">Singkatan / Kode Sekolah *</label>
                            <input type="text" id="sr61-fmt-kode" class="form-control" value="${srEsc(store.format.kodeSekolah)}" placeholder="Contoh: SDN2-SBD" required>
                        </div>
                        <div class="form-group">
                            <label for="sr61-fmt-bln">Format Bulan di Nomor Surat *</label>
                            <select id="sr61-fmt-bln" class="form-control">
                                <option value="romawi" ${store.format.formatBulan === 'romawi' ? 'selected' : ''}>Angka Romawi (I, II, ..., XI, XII)</option>
                                <option value="angka" ${store.format.formatBulan === 'angka' ? 'selected' : ''}>Angka 2 Digit (01, 02, ..., 11, 12)</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="sr61-fmt-agm">Awalan Nomor Agenda Masuk *</label>
                            <input type="text" id="sr61-fmt-agm" class="form-control" value="${srEsc(store.format.prefixAgenda || 'AGM')}" placeholder="AGM" required>
                        </div>
                    </div>
                    <div class="ks-pf-grid-2">
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="sr61-fmt-odm">Lokasi Default Odner Surat Masuk</label>
                            <input type="text" id="sr61-fmt-odm" class="form-control" value="${srEsc(store.format.defaultOdnerMasuk || '')}">
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="sr61-fmt-odk">Lokasi Default Odner Surat Keluar</label>
                            <input type="text" id="sr61-fmt-odk" class="form-control" value="${srEsc(store.format.defaultOdnerKeluar || '')}">
                        </div>
                    </div>
                    <div class="ks-pf-form-actions" style="margin-top:14px;">
                        <button type="button" class="ks-btn-outline" onclick="ksSuratToggleEditFormat(false)">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Pola Nomor</button>
                    </div>
                </form>
            </section>
        ` : ''}

        <!-- KPI Ringkas -->
        <section class="ks-gtk-kpi-strip no-print">
            <div class="ks-gtk-kpi">
                <span>Agenda Surat Masuk (${srEsc(activeYear)})</span>
                <strong>${masuk.length}</strong>
                <small>${radarTenggat.length > 0 ? `⏰ ${radarTenggat.length} mendekati/lewat tenggat` : '✓ Tidak ada tenggat mendesak'}</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Agenda Surat Keluar (${srEsc(activeYear)})</span>
                <strong style="color:#0284c7;">${keluar.length}</strong>
                <small>Nomor urut terakhir: ${String(keluar.reduce((mx, x) => Math.max(mx, Number(x.urut) || 0), 0)).padStart(3, '0')}</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Disposisi Guru Aktif</span>
                <strong style="${jmlDisposisiAktif > 0 ? 'color:#d97706;' : 'color:#059669;'}">${jmlDisposisiAktif}</strong>
                <small>Tugas surat yang sedang ditindaklanjuti</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Total Indeks Arsip Digital</span>
                <strong style="color:#059669;">${totalSemua}</strong>
                <small>📎 ${jmlScan} berkas disertai file scan</small>
            </div>
        </section>

        <nav class="ks-gtk-tabs no-print" role="tablist" aria-label="Sub-Menu Administrasi dan Persuratan">
            ${tabs.map(t => `
                <button type="button" role="tab"
                    class="ks-gtk-tab-btn ${st.activeTab === t.id ? 'active' : ''}"
                    onclick="ksSuratSwitchTab('${t.id}')">
                    <span>${t.label}</span>
                    ${t.badge ? `<em class="ks-gtk-tab-badge ${t.badge.startsWith('Tahap') ? 'is-soon' : ''}">${t.badge}</em>` : ''}
                </button>
            `).join('')}
        </nav>

        <div id="ks-surat-tab-panel">
            ${tabHTML}
        </div>

        <div id="ks-surat-modal-root"></div>
        <div id="ks-surat-disp-print-stage" class="sr61-disp-print-stage"></div>
    `;
}

function ksSuratBuildUpcomingHTML(icon, title, tahapLabel, desc) {
    return `
        <section class="ks-placeholder-card">
            <div class="ks-ph-header">
                <div class="ks-ph-icon" style="background:#d1fae5; color:#047857;">${icon}</div>
                <div class="ks-ph-meta">
                    <div class="ks-ph-badges">
                        <span class="ks-dev-pill">⏳ Siap Diaktifkan pada ${srEsc(tahapLabel)}</span>
                    </div>
                    <h2>${srEsc(title)}</h2>
                    <p>${srEsc(desc)}</p>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 4. SUB-TAB 1: BUKU AGENDA SURAT MASUK, RADAR TENGGAT & DISPOSISI
// =========================================================
function ksSuratBuildTabMasukHTML(sess, ctx, store, yr, radarTenggat) {
    const st = window._ksSuratState;
    const list = yr.masuk || [];
    const q = (st.inSearch || '').trim().toLowerCase();

    const filtered = list.filter(m => {
        if (st.inFilterSifat !== 'all' && m.sifat !== st.inFilterSifat) return false;
        if (st.inFilterStatus !== 'all' && m.status !== st.inFilterStatus) return false;
        if (st.inFilterKlas !== 'all' && m.klasifikasi !== st.inFilterKlas) return false;
        if (q) {
            const hay = `${m.nomorAgenda} ${m.nomorSurat} ${m.klasifikasi} ${m.pengirim} ${m.perihal} ${m.disposisiNama || ''} ${m.lokasiOdner || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    // A. RADAR TENGGAT SURAT MASUK (<= 3 HARI ATAU TERLEWAT)
    const radarHTML = radarTenggat.length > 0 ? `
        <section class="ks-keu58-alert-box no-print" style="background:#fffbeb; border-color:#fcd34d; color:#92400e;">
            <strong>⏰ Radar Tenggat Tindak Lanjut Surat Masuk (${radarTenggat.length} Surat)</strong>
            <div class="ks-sr61-radar-grid">
                ${radarTenggat.slice(0, 4).map(r => `
                    <div class="ks-sr61-radar-pill ${r.daysLeft < 0 ? 'is-late' : ''}">
                        <div>
                            <strong>${srEsc(r.perihal)}</strong>
                            <div class="siswa-cell-sub">${srEsc(r.nomorSurat)} • ${srEsc(r.pengirim)}</div>
                        </div>
                        <span class="ks-pk49-due-pill ${r.daysLeft < 0 ? 'is-late' : 'is-soon'}">
                            ${r.daysLeft < 0 ? `Lewat ${Math.abs(r.daysLeft)} hr` : (r.daysLeft === 0 ? 'Hari Ini' : `${r.daysLeft} hari lagi`)}
                        </span>
                    </div>
                `).join('')}
            </div>
        </section>
    ` : '';

    // B. TABEL BUKU AGENDA SURAT MASUK
    return `
        ${radarHTML}

        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📥 Buku Agenda Surat Masuk — Tahun ${srEsc(store.activeYear)} (${filtered.length})</h3>
                        <span class="ks-pf-lock-badge is-locked">Pencatatan Kode, Disposisi & Lokasi Odner</span>
                    </div>
                    <p>Catat nomor dan kode surat yang diterima sekolah, atur disposisi guru, atau klik <strong>↩️ Balas</strong> untuk langsung menerbitkan kode surat keluar balasan.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-primary" onclick="ksSuratBukaModalMasuk('')">
                        + Catat Surat Masuk
                    </button>
                    <button type="button" class="ks-btn-outline" onclick="window.print()">
                        🖨️ Cetak Agenda Masuk
                    </button>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-sr61-insearch"
                    placeholder="🔍 Cari nomor agenda, kode/nomor surat, pengirim, perihal, atau odner..."
                    value="${srEsc(st.inSearch)}"
                    oninput="ksSuratSetFilter('inSearch', this.value)">

                <select class="form-control ks-gtk-sel" style="max-width:170px;" onchange="ksSuratSetFilter('inFilterKlas', this.value)">
                    <option value="all" ${st.inFilterKlas === 'all' ? 'selected' : ''}>Semua Kode</option>
                    ${KS_SURAT_KLASIFIKASI.map(k => `<option value="${srEsc(k.code)}" ${st.inFilterKlas === k.code ? 'selected' : ''}>${srEsc(k.code)} (${srEsc(ksSuratGetKlasifikasiShort(k.code).slice(0, 18))})</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:155px;" onchange="ksSuratSetFilter('inFilterSifat', this.value)">
                    <option value="all" ${st.inFilterSifat === 'all' ? 'selected' : ''}>Semua Sifat</option>
                    ${Object.values(KS_SURAT_SIFAT).map(sf => `<option value="${sf.code}" ${st.inFilterSifat === sf.code ? 'selected' : ''}>${sf.ico} ${sf.short}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:170px;" onchange="ksSuratSetFilter('inFilterStatus', this.value)">
                    <option value="all" ${st.inFilterStatus === 'all' ? 'selected' : ''}>Semua Status</option>
                    ${Object.values(KS_SURAT_IN_STATUS).map(stM => `<option value="${stM.code}" ${st.inFilterStatus === stM.code ? 'selected' : ''}>${stM.ico} ${stM.label}</option>`).join('')}
                </select>
            </div>

            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:28px;">
                    ${list.length === 0
                        ? `Belum ada catatan Surat Masuk pada Tahun ${srEsc(store.activeYear)}. Klik <strong>+ Catat Surat Masuk</strong> untuk mulai mengisi buku agenda.`
                        : 'Tidak ada surat masuk yang cocok dengan filter atau kata kunci pencarian Anda.'}
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:128px;">Agenda & Kode</th>
                                <th style="min-width:215px;">Nomor Surat, Pengirim & Perihal</th>
                                <th style="width:118px;">Tanggal</th>
                                <th style="width:165px;">Disposisi & Balasan</th>
                                <th style="width:120px;" class="col-center">Status</th>
                                <th style="width:185px;" class="col-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filtered.map(m => {
                                const sf = KS_SURAT_SIFAT[m.sifat] || KS_SURAT_SIFAT.biasa;
                                const stM = KS_SURAT_IN_STATUS[m.status] || KS_SURAT_IN_STATUS.baru;
                                const dLeft = m.tenggat && m.status !== 'selesai' && m.status !== 'dibalas' ? srDiffDays(m.tenggat) : null;

                                return `
                                    <tr>
                                        <td>
                                            <code class="ks-sp56-code-badge">${srEsc(m.nomorAgenda)}</code>
                                            <div class="siswa-cell-sub" style="margin-top:3px;">
                                                Kode: <strong>${srEsc(m.klasifikasi || '-')}</strong>
                                            </div>
                                            <span class="ks-sr61-sf-pill ${sf.cls}" style="margin-top:4px;">${sf.ico} ${sf.short}</span>
                                        </td>
                                        <td>
                                            <strong style="color:#0f172a;">${srEsc(m.nomorSurat)}</strong>
                                            <div style="font-size:0.84rem; font-weight:700; color:#1e293b; margin-top:2px;">${srEsc(m.perihal)}</div>
                                            <div class="siswa-cell-sub">Dari: <strong>${srEsc(m.pengirim)}</strong></div>
                                            ${m.lokasiOdner ? `<div class="siswa-cell-sub">📁 ${srEsc(m.lokasiOdner)}</div>` : ''}
                                        </td>
                                        <td>
                                            <div class="siswa-cell-sub">Surat: <strong>${srEsc(srFormatTanggal(m.tanggalSurat))}</strong></div>
                                            <div class="siswa-cell-sub">Terima: ${srEsc(srFormatTanggal(m.tanggalTerima))}</div>
                                            ${m.tenggat ? `
                                                <div class="siswa-cell-sub" style="margin-top:3px; ${dLeft !== null && dLeft <= 3 ? 'color:#dc2626; font-weight:800;' : 'color:#b45309;'}">
                                                    ⏰ Batas: ${srEsc(srFormatTanggal(m.tenggat))}
                                                </div>
                                            ` : ''}
                                        </td>
                                        <td>
                                            ${m.disposisiNama ? `
                                                <div style="font-size:0.79rem;"><strong>➡️ ${srEsc(m.disposisiNama)}</strong></div>
                                                ${m.disposisiInstruksi ? `<div class="siswa-cell-sub">${srEsc(m.disposisiInstruksi)}</div>` : ''}
                                                ${m.disposisiStatus === 'selesai'
                                                    ? `<span class="ks-active-pill" style="margin-top:3px;">✓ Dilaksanakan Guru</span>`
                                                    : ''}
                                            ` : `<span class="ks-pf-empty-txt">Tanpa disposisi</span>`}
                                            ${m.balasanKeluarNomor ? `
                                                <div class="siswa-cell-sub" style="color:#059669; font-weight:700; margin-top:4px;">
                                                    ↩️ Dibalas: ${srEsc(m.balasanKeluarNomor)}
                                                </div>
                                            ` : ''}
                                        </td>
                                        <td class="col-center">
                                            <span class="ks-sr61-st-pill ${stM.cls}">${stM.ico} ${stM.label}</span>
                                            ${m.file?.fileId ? `
                                                <div style="margin-top:5px;">
                                                    <button type="button" class="btn-sm btn-soft-primary" style="padding:2px 8px; font-size:0.71rem;"
                                                        onclick="EduDocViewer.openModal('${srEsc(m.file.fileId)}', 'Scan ${srEsc(m.nomorAgenda)} — ${srEsc(m.perihal)}')">
                                                        👁️ Scan
                                                    </button>
                                                </div>
                                            ` : ''}
                                        </td>
                                        <td class="col-center">
                                            <div style="display:inline-flex; gap:4px; flex-wrap:wrap; justify-content:center;">
                                                <button type="button" class="btn-sm btn-soft-neutral" title="Pratinjau & Cetak Lembar Disposisi"
                                                    onclick="ksSuratBukaLembarDisposisi('${srEsc(m.id)}')">📄 Disp</button>
                                                ${!m.balasanKeluarId ? `
                                                    <button type="button" class="btn-sm btn-soft-success" title="Catat Kode Surat Keluar Balasan"
                                                        onclick="ksSuratCatatBalasanDariMasuk('${srEsc(m.id)}')">↩️ Balas</button>
                                                ` : ''}
                                                <button type="button" class="btn-sm btn-soft-primary" title="Edit Surat Masuk"
                                                    onclick="ksSuratBukaModalMasuk('${srEsc(m.id)}')">✏️</button>
                                                <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus"
                                                    onclick="ksSuratHapusMasuk('${srEsc(m.id)}')">🗑️</button>
                                            </div>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </section>

        <!-- LEMBAR CETAK BUKU AGENDA SURAT MASUK (HEMAT TINTA) -->
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>BUKU AGENDA SURAT MASUK — TAHUN ${srEsc(store.activeYear)}</h1>
            <h2>${srEsc(ctx.school.nama)} (NPSN: ${srEsc(ctx.school.npsn)})</h2>
            <p>Total Surat Masuk Tercatat: ${filtered.length} • Dicetak pada ${srEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th style="width:88px;">No. Agenda</th>
                        <th style="width:130px;">Nomor & Tgl Surat</th>
                        <th style="width:125px;">Pengirim</th>
                        <th>Perihal & Kode</th>
                        <th style="width:115px;">Disposisi / Ket</th>
                        <th style="width:85px;">Odner</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.length === 0 ? `
                        <tr><td colspan="7" class="col-center">Belum ada catatan surat masuk.</td></tr>
                    ` : filtered.map((m, i) => `
                        <tr>
                            <td class="col-center">${i + 1}</td>
                            <td><strong>${srEsc(m.nomorAgenda)}</strong><br><small>${srEsc(srFormatTanggal(m.tanggalTerima))}</small></td>
                            <td><strong>${srEsc(m.nomorSurat)}</strong><br><small>${srEsc(srFormatTanggal(m.tanggalSurat))}</small></td>
                            <td>${srEsc(m.pengirim)}</td>
                            <td><strong>${srEsc(m.perihal)}</strong><br><small>Kode: ${srEsc(m.klasifikasi || '-')} • ${(KS_SURAT_SIFAT[m.sifat] || KS_SURAT_SIFAT.biasa).short}</small></td>
                            <td><small>${srEsc(m.disposisiNama ? `${m.disposisiNama}${m.disposisiInstruksi ? ': ' + m.disposisiInstruksi : ''}` : '-')}</small></td>
                            <td><small>${srEsc(m.lokasiOdner || '-')}</small></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Mengetahui,<br>Kepala ${srEsc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${srEsc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 5. SUB-TAB 2: BUKU AGENDA SURAT KELUAR (GENERATOR KODE ANTI-DUPLIKAT)
// =========================================================
function ksSuratBuildTabKeluarHTML(sess, ctx, store, yr) {
    const st = window._ksSuratState;
    const list = yr.keluar || [];
    const q = (st.outSearch || '').trim().toLowerCase();

    const filtered = list.filter(k => {
        if (st.outFilterSifat !== 'all' && k.sifat !== st.outFilterSifat) return false;
        if (st.outFilterKlas !== 'all' && k.klasifikasi !== st.outFilterKlas) return false;
        if (q) {
            const hay = `${k.nomorSurat} ${k.klasifikasi} ${k.tujuan} ${k.perihal} ${k.pengolah || ''} ${k.lokasiOdner || ''} ${k.balasanSuratMasukNomor || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    const nextPreview = ksSuratGenerateOutgoingNumber(list, '421.2', srTodayStr(), store.format, store.activeYear);

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📤 Buku Agenda Surat Keluar — Tahun ${srEsc(store.activeYear)} (${filtered.length})</h3>
                        <span class="ks-pf-lock-badge is-locked">🛡️ Generator Kode Otomatis & Anti-Duplikat</span>
                    </div>
                    <p>Nomor urut berikutnya siap pakai: <code class="ks-sp56-code-badge">${srEsc(nextPreview.nomorSurat)}</code> (bisa diubah manual sesuai klasifikasi & format Dinas).</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-primary" onclick="ksSuratBukaModalKeluar('', null)">
                        + Catat Kode Surat Keluar
                    </button>
                    <button type="button" class="ks-btn-outline" onclick="window.print()">
                        🖨️ Cetak Agenda Keluar
                    </button>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-sr61-outsearch"
                    placeholder="🔍 Cari nomor/kode surat keluar, tujuan, perihal, pengolah, atau odner..."
                    value="${srEsc(st.outSearch)}"
                    oninput="ksSuratSetFilter('outSearch', this.value)">

                <select class="form-control ks-gtk-sel" style="max-width:185px;" onchange="ksSuratSetFilter('outFilterKlas', this.value)">
                    <option value="all" ${st.outFilterKlas === 'all' ? 'selected' : ''}>Semua Kode Klasifikasi</option>
                    ${KS_SURAT_KLASIFIKASI.map(k => `<option value="${srEsc(k.code)}" ${st.outFilterKlas === k.code ? 'selected' : ''}>${srEsc(k.code)} (${srEsc(ksSuratGetKlasifikasiShort(k.code).slice(0, 18))})</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:160px;" onchange="ksSuratSetFilter('outFilterSifat', this.value)">
                    <option value="all" ${st.outFilterSifat === 'all' ? 'selected' : ''}>Semua Sifat</option>
                    ${Object.values(KS_SURAT_SIFAT).map(sf => `<option value="${sf.code}" ${st.outFilterSifat === sf.code ? 'selected' : ''}>${sf.ico} ${sf.short}</option>`).join('')}
                </select>
            </div>

            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:28px;">
                    ${list.length === 0
                        ? `Belum ada pencatatan kode Surat Keluar pada Tahun ${srEsc(store.activeYear)}. Klik <strong>+ Catat Kode Surat Keluar</strong> untuk mengambil nomor surat berikutnya secara otomatis.`
                        : 'Tidak ada surat keluar yang cocok dengan filter atau kata kunci pencarian Anda.'}
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:52px;" class="col-center">Urut</th>
                                <th style="min-width:195px;">Kode & Nomor Surat Keluar</th>
                                <th style="min-width:210px;">Tujuan & Perihal Ringkas</th>
                                <th style="width:112px;">Tanggal</th>
                                <th style="width:140px;">Pengolah & Odner</th>
                                <th style="width:145px;" class="col-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filtered.map(k => {
                                const sf = KS_SURAT_SIFAT[k.sifat] || KS_SURAT_SIFAT.biasa;
                                return `
                                    <tr>
                                        <td class="col-center">
                                            <strong>${String(k.urut || 0).padStart(3, '0')}</strong>
                                        </td>
                                        <td>
                                            <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                                                <code class="ks-sp56-code-badge" style="font-size:0.78rem;">${srEsc(k.nomorSurat)}</code>
                                                <button type="button" class="ks-sr61-copy-mini" title="Salin Nomor Surat"
                                                    onclick="ksSuratSalinNomor('${encodeURIComponent(k.nomorSurat)}')">📋</button>
                                            </div>
                                            <div class="siswa-cell-sub" style="margin-top:3px;">
                                                Kode <strong>${srEsc(k.klasifikasi || '-')}</strong> • <span class="ks-sr61-sf-pill ${sf.cls}">${sf.ico} ${sf.short}</span>
                                            </div>
                                        </td>
                                        <td>
                                            <strong style="color:#0f172a;">${srEsc(k.perihal)}</strong>
                                            <div class="siswa-cell-sub">Kepada: <strong>${srEsc(k.tujuan)}</strong></div>
                                            ${k.balasanSuratMasukNomor ? `
                                                <div class="siswa-cell-sub" style="color:#0284c7; font-weight:700;">
                                                    ↩️ Balasan dari: ${srEsc(k.balasanSuratMasukNomor)}
                                                </div>
                                            ` : ''}
                                            ${k.catatan ? `<div class="siswa-cell-sub">📝 ${srEsc(k.catatan)}</div>` : ''}
                                        </td>
                                        <td>
                                            <strong>${srEsc(srFormatTanggal(k.tanggalSurat))}</strong>
                                        </td>
                                        <td>
                                            <div style="font-size:0.8rem;"><strong>${srEsc(k.pengolah || 'Kepala Sekolah')}</strong></div>
                                            ${k.lokasiOdner ? `<div class="siswa-cell-sub">📁 ${srEsc(k.lokasiOdner)}</div>` : ''}
                                        </td>
                                        <td class="col-center">
                                            <div style="display:inline-flex; gap:5px; align-items:center; flex-wrap:wrap; justify-content:center;">
                                                ${k.file?.fileId ? `
                                                    <button type="button" class="btn-sm btn-soft-neutral" title="Lihat Scan Arsip"
                                                        onclick="EduDocViewer.openModal('${srEsc(k.file.fileId)}', 'Arsip ${srEsc(k.nomorSurat)}')">
                                                        👁️ Scan
                                                    </button>
                                                ` : ''}
                                                <button type="button" class="btn-sm btn-soft-primary" title="Edit Surat Keluar"
                                                    onclick="ksSuratBukaModalKeluar('${srEsc(k.id)}', null)">✏️ Edit</button>
                                                <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus"
                                                    onclick="ksSuratHapusKeluar('${srEsc(k.id)}')">🗑️</button>
                                            </div>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </section>

        <!-- LEMBAR CETAK BUKU AGENDA SURAT KELUAR (HEMAT TINTA) -->
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>BUKU AGENDA SURAT KELUAR — TAHUN ${srEsc(store.activeYear)}</h1>
            <h2>${srEsc(ctx.school.nama)} (NPSN: ${srEsc(ctx.school.npsn)})</h2>
            <p>Total Kode Surat Keluar Tercatat: ${filtered.length} • Dicetak pada ${srEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:36px;" class="col-center">Urut</th>
                        <th style="width:155px;">Nomor & Kode Surat</th>
                        <th style="width:82px;">Tanggal</th>
                        <th style="width:135px;">Tujuan / Penerima</th>
                        <th>Perihal Ringkas</th>
                        <th style="width:105px;">Pengolah / Odner</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.length === 0 ? `
                        <tr><td colspan="6" class="col-center">Belum ada catatan surat keluar.</td></tr>
                    ` : filtered.map(k => `
                        <tr>
                            <td class="col-center"><strong>${String(k.urut || 0).padStart(3, '0')}</strong></td>
                            <td><strong>${srEsc(k.nomorSurat)}</strong><br><small>Kode: ${srEsc(k.klasifikasi || '-')}</small></td>
                            <td>${srEsc(srFormatTanggal(k.tanggalSurat))}</td>
                            <td>${srEsc(k.tujuan)}</td>
                            <td><strong>${srEsc(k.perihal)}</strong>${k.balasanSuratMasukNomor ? `<br><small>Balasan: ${srEsc(k.balasanSuratMasukNomor)}</small>` : ''}</td>
                            <td><small>${srEsc(k.pengolah || '-')}<br>${srEsc(k.lokasiOdner || '')}</small></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Mengetahui,<br>Kepala ${srEsc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${srEsc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 6. MODAL CATAT / EDIT SURAT MASUK + LEMBAR DISPOSISI CETAK
// =========================================================
function ksSuratTutupModal() {
    window._ksSuratState.pendingScanFile = null;
    const root = document.getElementById('ks-surat-modal-root');
    if (root) root.innerHTML = '';
}
window.ksSuratTutupModal = ksSuratTutupModal;

function ksSuratPickScanFile(file) {
    if (!file || typeof EduFileVault === 'undefined') return;
    const check = EduFileVault.validateFile(file, ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'docx']);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    window._ksSuratState.pendingScanFile = file;
    const lbl = document.getElementById('sr61-scan-lbl');
    if (lbl) lbl.innerHTML = `<strong>✓ Siap dilampirkan:</strong> ${srEsc(file.name)} (${EduFileVault.formatSize(file.size)})`;
}

function ksSuratOnKlasChange(selEl, customInputId, isOutModal = false) {
    const inp = document.getElementById(customInputId);
    const isCustom = selEl.value === '__kustom__';
    if (inp) {
        inp.style.display = isCustom ? 'block' : 'none';
        inp.required = isCustom;
        if (isCustom) inp.focus();
    }
    if (isOutModal) ksSuratUpdateOutPreview(false);
}

function ksSuratBukaModalMasuk(editId = '') {
    if (!window._ksSuratLastCtx) return;
    const { ctx } = window._ksSuratLastCtx;
    const store = ksSuratGetSchoolStore(ctx.school.id, ctx.school.nama);
    const yr = store.years[store.activeYear];
    const cur = editId ? (yr.masuk || []).find(m => m.id === editId) : null;
    const staffList = ksSuratGetStaffOptions(ctx);
    window._ksSuratState.pendingScanFile = null;

    const nextAg = ksSuratNextAgendaNumber(yr.masuk, store.format.prefixAgenda, store.activeYear);
    const curKlas = cur?.klasifikasi || '421.2';
    const isKlasCustom = Boolean(curKlas && !KS_SURAT_KLASIFIKASI.some(k => k.code === curKlas));

    const root = document.getElementById('ks-surat-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksSuratTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 650px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">BUKU AGENDA SURAT MASUK • ${srEsc(store.activeYear)}</span>
                        <h3>${cur ? '✏️ Edit Catatan Surat Masuk' : '📥 Catat Kode Surat Masuk Baru'}</h3>
                        <p>Cukup catat nomor, kode, pengirim, perihal, disposisi & lokasi odner fisik (bukan pembuat surat).</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSuratTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksSuratSimpanMasuk(event, '${srEsc(editId)}', ${cur?.urut || nextAg.urut})">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sr61-in-agm">No. Agenda Sekolah *</label>
                                <input type="text" id="sr61-in-agm" class="form-control" value="${srEsc(cur?.nomorAgenda || nextAg.nomorAgenda)}" required>
                            </div>
                            <div class="form-group">
                                <label for="sr61-in-tgls">Tanggal Surat *</label>
                                <input type="date" id="sr61-in-tgls" class="form-control" value="${srEsc(cur?.tanggalSurat || srTodayStr())}" required>
                            </div>
                            <div class="form-group">
                                <label for="sr61-in-tglt">Tanggal Diterima *</label>
                                <input type="date" id="sr61-in-tglt" class="form-control" value="${srEsc(cur?.tanggalTerima || srTodayStr())}" required>
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sr61-in-nomor">Nomor & Kode Surat Asli *</label>
                                <input type="text" id="sr61-in-nomor" class="form-control" required autofocus
                                    placeholder="Contoh: 421.2/118/Dikbud/2026"
                                    value="${srEsc(cur?.nomorSurat || '')}">
                            </div>
                            <div class="form-group">
                                <label for="sr61-in-klas">Kode Klasifikasi Arsip *</label>
                                <select id="sr61-in-klas" class="form-control" required onchange="ksSuratOnKlasChange(this, 'sr61-in-klas-kustom', false)">
                                    ${KS_SURAT_KLASIFIKASI.map(k => `<option value="${srEsc(k.code)}" ${(!isKlasCustom && curKlas === k.code) ? 'selected' : ''}>${srEsc(k.label)}</option>`).join('')}
                                    <option value="__kustom__" ${isKlasCustom ? 'selected' : ''}>✍️ Ketik Kode Klasifikasi Sendiri...</option>
                                </select>
                                <input type="text" id="sr61-in-klas-kustom" class="form-control"
                                    style="margin-top:6px; display:${isKlasCustom ? 'block' : 'none'};"
                                    placeholder="Contoh: 400.3.1" value="${isKlasCustom ? srEsc(curKlas) : ''}" ${isKlasCustom ? 'required' : ''}>
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sr61-in-pengirim">Instansi / Pengirim Surat *</label>
                                <input type="text" id="sr61-in-pengirim" class="form-control" required
                                    placeholder="Contoh: Dinas Dikbud Kab. Sumbawa / Korwil Kec. Utan"
                                    value="${srEsc(cur?.pengirim || '')}">
                            </div>
                            <div class="form-group">
                                <label for="sr61-in-sifat">Sifat & Prioritas Surat *</label>
                                <select id="sr61-in-sifat" class="form-control" required>
                                    ${Object.values(KS_SURAT_SIFAT).map(sf => `<option value="${sf.code}" ${(cur?.sifat || 'biasa') === sf.code ? 'selected' : ''}>${sf.ico} ${sf.label}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="sr61-in-perihal">Perihal / Inti Surat (Ringkas) *</label>
                            <input type="text" id="sr61-in-perihal" class="form-control" required
                                placeholder="Contoh: Undangan Sosialisasi Pengelolaan BOSP & ANBK 2026"
                                value="${srEsc(cur?.perihal || '')}">
                        </div>

                        <div class="ks-pf-subbox" style="margin-top:0; margin-bottom:12px;">
                            <div class="ks-pf-subbox-title">➡️ Disposisi & Tenggat Tindak Lanjut (Opsional)</div>
                            <div class="ks-pf-grid-3">
                                <div class="form-group">
                                    <label for="sr61-in-disp-user">Diteruskan / Disposisi ke</label>
                                    <select id="sr61-in-disp-user" class="form-control">
                                        <option value="">-- Tanpa Disposisi Guru --</option>
                                        ${staffList.map(g => `<option value="${srEsc(g.id)}" data-nama="${srEsc(g.nama)}" ${cur?.disposisiUserId === g.id ? 'selected' : ''}>${srEsc(g.nama)} (${srEsc(g.tugas)})</option>`).join('')}
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label for="sr61-in-tenggat">Tenggat Waktu (Radar)</label>
                                    <input type="date" id="sr61-in-tenggat" class="form-control" value="${srEsc(cur?.tenggat || '')}">
                                </div>
                                <div class="form-group">
                                    <label for="sr61-in-status">Status Surat</label>
                                    <select id="sr61-in-status" class="form-control">
                                        ${Object.values(KS_SURAT_IN_STATUS).map(stM => `<option value="${stM.code}" ${(cur?.status || 'baru') === stM.code ? 'selected' : ''}>${stM.ico} ${stM.label}</option>`).join('')}
                                    </select>
                                </div>
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="sr61-in-disp-inst">Instruksi Disposisi Kepala Sekolah</label>
                                <input type="text" id="sr61-in-disp-inst" class="form-control"
                                    placeholder="Contoh: Mohon mewakili hadir & laporkan hasilnya pada HBG Senin"
                                    value="${srEsc(cur?.disposisiInstruksi || '')}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sr61-in-odner">Lokasi Map / Odner Fisik</label>
                                <input type="text" id="sr61-in-odner" class="form-control"
                                    placeholder="Contoh: Odner Hijau 2026 - Sekat Dinas"
                                    value="${srEsc(cur?.lokasiOdner || store.format.defaultOdnerMasuk || '')}">
                            </div>
                            <div class="form-group">
                                <label for="sr61-in-cat">Catatan Tambahan</label>
                                <input type="text" id="sr61-in-cat" class="form-control" placeholder="Opsional" value="${srEsc(cur?.catatan || '')}">
                            </div>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label>Lampiran Scan / Foto Surat (Opsional — PDF, JPG, PNG, DOCX)</label>
                            <div class="ks-kur-dropzone" style="padding:11px;" onclick="document.getElementById('sr61-scan-in').click()">
                                <input type="file" id="sr61-scan-in" accept=".pdf,.jpg,.jpeg,.png,.webp,.docx" style="display:none;"
                                    onchange="ksSuratPickScanFile(this.files[0])">
                                <div id="sr61-scan-lbl" class="ks-kur-dz-text" style="font-size:0.78rem;">
                                    ${cur?.file?.name
                                        ? `📎 Tersimpan: <strong>${srEsc(cur.file.name)}</strong> (klik untuk ganti)`
                                        : '📎 Klik untuk melampirkan scan PDF atau foto surat masuk'}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksSuratTutupModal()">Batal</button>
                        <button type="submit" id="btn-sr61-in-save" class="btn btn-primary">💾 Simpan ke Buku Agenda</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

async function ksSuratSimpanMasuk(event, editId, urutVal) {
    event.preventDefault();
    if (!window._ksSuratLastCtx) return;
    const { sess, ctx } = window._ksSuratLastCtx;
    const store = ksSuratGetSchoolStore(ctx.school.id, ctx.school.nama);
    const yr = store.years[store.activeYear];

    const btn = document.getElementById('btn-sr61-in-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

    try {
        const idx = editId ? yr.masuk.findIndex(m => m.id === editId) : -1;
        const existing = idx !== -1 ? yr.masuk[idx] : null;
        let fileMeta = existing?.file || null;

        if (window._ksSuratState.pendingScanFile && typeof EduFileVault !== 'undefined') {
            const oldId = fileMeta?.fileId || '';
            fileMeta = await EduFileVault.saveFile(window._ksSuratState.pendingScanFile, {
                schoolId: ctx.school.id,
                category: 'surat_masuk'
            });
            if (oldId && oldId !== fileMeta.fileId) EduFileVault.deleteFile(oldId).catch(() => {});
        }

        const klasSel = document.getElementById('sr61-in-klas')?.value || '421.2';
        const klasifikasi = klasSel === '__kustom__'
            ? (document.getElementById('sr61-in-klas-kustom')?.value || '000').trim()
            : klasSel;

        const dispSel = document.getElementById('sr61-in-disp-user');
        const dispUserId = dispSel?.value || '';
        const dispNama = dispUserId ? (dispSel?.options[dispSel.selectedIndex]?.dataset?.nama || '') : '';
        let statusVal = document.getElementById('sr61-in-status')?.value || 'baru';
        if (!existing && dispUserId && statusVal === 'baru') {
            statusVal = 'didisposisi';
        }

        const payload = {
            id:                    existing?.id || ('srm_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
            urut:                  existing?.urut || Number(urutVal) || 1,
            nomorAgenda:           (document.getElementById('sr61-in-agm')?.value || '').trim().toUpperCase(),
            nomorSurat:            (document.getElementById('sr61-in-nomor')?.value || '').trim(),
            klasifikasi,
            tanggalSurat:          document.getElementById('sr61-in-tgls')?.value || srTodayStr(),
            tanggalTerima:         document.getElementById('sr61-in-tglt')?.value || srTodayStr(),
            pengirim:              (document.getElementById('sr61-in-pengirim')?.value || '').trim(),
            perihal:               (document.getElementById('sr61-in-perihal')?.value || '').trim(),
            sifat:                 document.getElementById('sr61-in-sifat')?.value || 'biasa',
            tenggat:               document.getElementById('sr61-in-tenggat')?.value || '',
            status:                statusVal,
            disposisiUserId:       dispUserId,
            disposisiNama:         dispNama,
            disposisiInstruksi:    (document.getElementById('sr61-in-disp-inst')?.value || '').trim(),
            disposisiStatus:       existing?.disposisiStatus || (dispUserId ? 'menunggu' : ''),
            disposisiCatatanGuru:  existing?.disposisiCatatanGuru || '',
            disposisiDoneAt:       existing?.disposisiDoneAt || '',
            balasanKeluarId:       existing?.balasanKeluarId || '',
            balasanKeluarNomor:    existing?.balasanKeluarNomor || '',
            lokasiOdner:           (document.getElementById('sr61-in-odner')?.value || '').trim(),
            catatan:               (document.getElementById('sr61-in-cat')?.value || '').trim(),
            file:                  fileMeta,
            updatedAt:             new Date().toISOString()
        };

        if (idx !== -1) yr.masuk[idx] = payload;
        else yr.masuk.unshift(payload);

        ksSuratSaveSchoolStore(ctx.school.id, store);
        ksSuratTutupModal();

        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Catat Surat Masuk', 'Portal Kepala Sekolah', `${payload.nomorAgenda} (${payload.nomorSurat}) — ${payload.perihal}`, sess);
        }
        if (typeof showToast === 'function') showToast(`📥 Surat Masuk ${payload.nomorAgenda} berhasil dicatat.`, 'success');
        ksSuratRefreshUI();
    } catch (err) {
        console.error('[Tahap 61 - Simpan Surat Masuk]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan surat masuk.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan ke Buku Agenda'; }
    }
}

function ksSuratHapusMasuk(inId) {
    if (!window._ksSuratLastCtx) return;
    if (!confirm('Hapus catatan Surat Masuk ini dari buku agenda?')) return;
    const { ctx } = window._ksSuratLastCtx;
    const store = ksSuratGetSchoolStore(ctx.school.id, ctx.school.nama);
    const yr = store.years[store.activeYear];
    const target = (yr.masuk || []).find(m => m.id === inId);
    yr.masuk = (yr.masuk || []).filter(m => m.id !== inId);

    // Lepaskan tautan balasan bila ada di surat keluar
    (yr.keluar || []).forEach(k => {
        if (k.balasanSuratMasukId === inId) {
            k.balasanSuratMasukId = '';
            k.balasanSuratMasukNomor = '';
        }
    });

    ksSuratSaveSchoolStore(ctx.school.id, store);
    if (target?.file?.fileId && typeof EduFileVault !== 'undefined') {
        EduFileVault.deleteFile(target.file.fileId).catch(() => {});
    }
    if (typeof showToast === 'function') showToast('Catatan surat masuk dihapus.', 'info');
    ksSuratRefreshUI();
}

// Modal Pratinjau & Cetak Lembar Disposisi Resmi (Hemat Tinta)
function ksSuratBukaLembarDisposisi(inId) {
    if (!window._ksSuratLastCtx) return;
    const { sess, ctx } = window._ksSuratLastCtx;
    const store = ksSuratGetSchoolStore(ctx.school.id, ctx.school.nama);
    const yr = store.years[store.activeYear];
    const m = (yr.masuk || []).find(x => x.id === inId);
    if (!m) return;

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };
    const sf = KS_SURAT_SIFAT[m.sifat] || KS_SURAT_SIFAT.biasa;

    const sheetHTML = `
        <div class="ks-sr61-disp-sheet">
            <div class="ks-sr61-disp-head">
                <h2>LEMBAR DISPOSISI SURAT MASUK</h2>
                <p><strong>${srEsc(ctx.school.nama)}</strong> (NPSN: ${srEsc(ctx.school.npsn)})</p>
            </div>
            <table class="ks-sr61-disp-table">
                <tbody>
                    <tr>
                        <td style="width:24%;"><strong>No. Agenda</strong></td>
                        <td style="width:26%;">${srEsc(m.nomorAgenda)}</td>
                        <td style="width:24%;"><strong>Tgl. Diterima</strong></td>
                        <td style="width:26%;">${srEsc(srFormatTanggal(m.tanggalTerima))}</td>
                    </tr>
                    <tr>
                        <td><strong>Nomor Surat</strong></td>
                        <td>${srEsc(m.nomorSurat)}</td>
                        <td><strong>Tgl. Surat</strong></td>
                        <td>${srEsc(srFormatTanggal(m.tanggalSurat))}</td>
                    </tr>
                    <tr>
                        <td><strong>Asal / Pengirim</strong></td>
                        <td colspan="3"><strong>${srEsc(m.pengirim)}</strong></td>
                    </tr>
                    <tr>
                        <td><strong>Perihal</strong></td>
                        <td colspan="3">${srEsc(m.perihal)}</td>
                    </tr>
                    <tr>
                        <td><strong>Kode Klasifikasi</strong></td>
                        <td>${srEsc(m.klasifikasi || '-')}</td>
                        <td><strong>Sifat Surat</strong></td>
                        <td><strong>${srEsc(sf.label)}</strong></td>
                    </tr>
                    <tr>
                        <td><strong>Diteruskan Kepada</strong></td>
                        <td><strong>${srEsc(m.disposisiNama || '(Belum ditentukan)')}</strong></td>
                        <td><strong>Batas Waktu</strong></td>
                        <td>${m.tenggat ? srEsc(srFormatTanggal(m.tenggat)) : '-'}</td>
                    </tr>
                    <tr>
                        <td><strong>Instruksi / Catatan Kepala Sekolah</strong></td>
                        <td colspan="3" style="min-height:64px; height:64px; vertical-align:top;">
                            ${srEsc(m.disposisiInstruksi || m.catatan || '—')}
                        </td>
                    </tr>
                    <tr>
                        <td><strong>Lokasi Odner Fisik</strong></td>
                        <td colspan="3">${srEsc(m.lokasiOdner || '-')}</td>
                    </tr>
                </tbody>
            </table>
            <div class="ks-sup47-print-dual-sign" style="display:flex; margin-top:24px;">
                <div>
                    <p>Penerima Disposisi,</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${srEsc(m.disposisiNama || '( .................................... )')}</strong>
                </div>
                <div>
                    <p>Kepala ${srEsc(ctx.school.nama)},</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${srEsc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </div>
    `;

    const stage = document.getElementById('ks-surat-disp-print-stage');
    if (stage) stage.innerHTML = sheetHTML;

    const root = document.getElementById('ks-surat-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop no-print" onclick="ksSuratTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 680px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">PRATINJAU LEMBAR DISPOSISI</span>
                        <h3>📄 Lembar Disposisi — ${srEsc(m.nomorAgenda)}</h3>
                        <p>Siap dicetak berlatar putih hemat tinta untuk dijepit bersama surat fisik.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSuratTutupModal()">✕</button>
                </div>

                <div class="adm-modal-scroll" style="padding: 8px 4px;">
                    ${sheetHTML}
                </div>

                <div class="modal-actions adm-modal-footer-sticky">
                    <button type="button" class="btn btn-secondary" onclick="ksSuratTutupModal()">Tutup</button>
                    <button type="button" class="btn btn-primary" onclick="ksSuratCetakDisposisiSekarang()">🖨️ Cetak Lembar Disposisi</button>
                </div>
            </div>
        </div>
    `;
}

function ksSuratCetakDisposisiSekarang() {
    document.body.classList.add('sr61-print-disposisi');
    const cleanup = () => {
        document.body.classList.remove('sr61-print-disposisi');
        window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1200);
}

// =========================================================
// 7. MODAL CATAT / EDIT SURAT KELUAR (GENERATOR & ANTI-DUPLIKAT)
// =========================================================
function ksSuratCatatBalasanDariMasuk(inId) {
    if (!window._ksSuratLastCtx) return;
    const { ctx } = window._ksSuratLastCtx;
    const store = ksSuratGetSchoolStore(ctx.school.id, ctx.school.nama);
    const yr = store.years[store.activeYear];
    const m = (yr.masuk || []).find(x => x.id === inId);
    if (!m) return;

    ksSuratBukaModalKeluar('', {
        klasifikasi:         m.klasifikasi || '421.2',
        tujuan:              m.pengirim || '',
        perihal:             `Balasan: ${m.perihal}`,
        sifat:               m.sifat || 'biasa',
        balasanSuratMasukId: m.id
    });
}

function ksSuratUpdateOutPreview(forceRegen = false) {
    if (!window._ksSuratLastCtx) return;
    const { ctx } = window._ksSuratLastCtx;
    const store = ksSuratGetSchoolStore(ctx.school.id, ctx.school.nama);
    const yr = store.years[store.activeYear];

    const nomorEl = document.getElementById('sr61-out-nomor');
    if (!nomorEl) return;

    const klasSel = document.getElementById('sr61-out-klas')?.value || '421.2';
    const klasCode = klasSel === '__kustom__'
        ? ((document.getElementById('sr61-out-klas-kustom')?.value || '421.2').trim() || '421.2')
        : klasSel;
    const tglVal = document.getElementById('sr61-out-tgl')?.value || srTodayStr();

    if (forceRegen || nomorEl.dataset.manual !== '1') {
        const gen = ksSuratGenerateOutgoingNumber(yr.keluar, klasCode, tglVal, store.format, store.activeYear);
        nomorEl.value = gen.nomorSurat;
        nomorEl.dataset.urut = String(gen.urut);
        if (forceRegen) nomorEl.dataset.manual = '0';
    }
    ksSuratCheckDupLiveUI();
}

function ksSuratCheckDupLiveUI() {
    if (!window._ksSuratLastCtx) return;
    const { ctx } = window._ksSuratLastCtx;
    const store = ksSuratGetSchoolStore(ctx.school.id, ctx.school.nama);
    const yr = store.years[store.activeYear];
    const nomorEl = document.getElementById('sr61-out-nomor');
    const badgeEl = document.getElementById('sr61-out-dup-badge');
    if (!nomorEl || !badgeEl) return;

    const editId = nomorEl.dataset.editid || '';
    const val = nomorEl.value.trim();
    if (!val) {
        badgeEl.innerHTML = '';
        return;
    }
    const dup = ksSuratCheckDuplicateOut(yr.keluar, val, editId);
    if (dup) {
        badgeEl.innerHTML = `<span class="ks-sp55-alert-chip">⚠️ Nomor surat sudah terpakai untuk "${srEsc(dup.perihal)}"!</span>`;
    } else {
        badgeEl.innerHTML = `<span class="ks-active-pill" style="font-size:0.7rem;">✓ Nomor kode unik & tersedia</span>`;
    }
}

function ksSuratBukaModalKeluar(editId = '', preset = null) {
    if (!window._ksSuratLastCtx) return;
    const { sess, ctx } = window._ksSuratLastCtx;
    const store = ksSuratGetSchoolStore(ctx.school.id, ctx.school.nama);
    const yr = store.years[store.activeYear];
    const cur = editId ? (yr.keluar || []).find(k => k.id === editId) : null;
    const src = cur || preset || {};
    window._ksSuratState.pendingScanFile = null;

    const curKlas = src.klasifikasi || '421.2';
    const isKlasCustom = Boolean(curKlas && !KS_SURAT_KLASIFIKASI.some(k => k.code === curKlas));
    const tglInit = cur?.tanggalSurat || srTodayStr();
    const gen = ksSuratGenerateOutgoingNumber(yr.keluar, curKlas, tglInit, store.format, store.activeYear);

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    const root = document.getElementById('ks-surat-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksSuratTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 640px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#e0f2fe; color:#0369a1;">BUKU AGENDA SURAT KELUAR • ${srEsc(store.activeYear)}</span>
                        <h3>${cur ? '✏️ Edit Kode Surat Keluar' : '📤 Catat Kode & Nomor Surat Keluar'}</h3>
                        <p>Generator merakit kode surat otomatis anti-duplikat (tetap dapat diubah manual sesuai pola Dinas).</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSuratTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksSuratSimpanKeluar(event, '${srEsc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sr61-out-klas">Kode Klasifikasi Arsip *</label>
                                <select id="sr61-out-klas" class="form-control" required onchange="ksSuratOnKlasChange(this, 'sr61-out-klas-kustom', true)">
                                    ${KS_SURAT_KLASIFIKASI.map(k => `<option value="${srEsc(k.code)}" ${(!isKlasCustom && curKlas === k.code) ? 'selected' : ''}>${srEsc(k.label)}</option>`).join('')}
                                    <option value="__kustom__" ${isKlasCustom ? 'selected' : ''}>✍️ Ketik Kode Klasifikasi Sendiri...</option>
                                </select>
                                <input type="text" id="sr61-out-klas-kustom" class="form-control"
                                    style="margin-top:6px; display:${isKlasCustom ? 'block' : 'none'};"
                                    placeholder="Contoh: 400.3.5.1" value="${isKlasCustom ? srEsc(curKlas) : ''}"
                                    oninput="ksSuratUpdateOutPreview(false)" ${isKlasCustom ? 'required' : ''}>
                            </div>
                            <div class="form-group">
                                <label for="sr61-out-tgl">Tanggal Surat Keluar *</label>
                                <input type="date" id="sr61-out-tgl" class="form-control" value="${srEsc(tglInit)}"
                                    onchange="ksSuratUpdateOutPreview(false)" required>
                            </div>
                        </div>

                        <div class="ks-pf-subbox" style="margin-top:0; margin-bottom:12px; background:#f0f9ff; border-color:#7dd3fc;">
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
                                <label for="sr61-out-nomor" style="margin:0; font-size:0.8rem; font-weight:800; color:#0369a1;">
                                    🏷️ Kode & Nomor Surat Keluar (Anti-Duplikat) *
                                </label>
                                <button type="button" class="ks-kur45-link-inline" onclick="ksSuratUpdateOutPreview(true)">
                                    ↻ Buat Ulang Otomatis
                                </button>
                            </div>
                            <input type="text" id="sr61-out-nomor" class="form-control" style="font-weight:800; font-family:ui-monospace,monospace;"
                                value="${srEsc(cur?.nomorSurat || gen.nomorSurat)}"
                                data-manual="${cur ? '1' : '0'}"
                                data-editid="${srEsc(editId)}"
                                data-urut="${cur?.urut || gen.urut}"
                                oninput="this.dataset.manual='1'; ksSuratCheckDupLiveUI();" required>
                            <div id="sr61-out-dup-badge" style="margin-top:6px;"></div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sr61-out-tujuan">Tujuan / Instansi Penerima *</label>
                                <input type="text" id="sr61-out-tujuan" class="form-control" required autofocus
                                    placeholder="Contoh: Kepala Dinas Dikbud / Wali Murid Kelas IV"
                                    value="${srEsc(src.tujuan || '')}">
                            </div>
                            <div class="form-group">
                                <label for="sr61-out-sifat">Sifat Surat *</label>
                                <select id="sr61-out-sifat" class="form-control" required>
                                    ${Object.values(KS_SURAT_SIFAT).map(sf => `<option value="${sf.code}" ${(src.sifat || 'biasa') === sf.code ? 'selected' : ''}>${sf.ico} ${sf.label}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="sr61-out-perihal">Perihal / Inti Surat Keluar *</label>
                            <input type="text" id="sr61-out-perihal" class="form-control" required
                                placeholder="Contoh: Surat Tugas Mengikuti Pelatihan Kurikulum / Undangan Rapat Komite"
                                value="${srEsc(src.perihal || '')}">
                        </div>

                        ${(yr.masuk || []).length > 0 ? `
                            <div class="form-group">
                                <label for="sr61-out-reply">Tautkan sebagai Balasan Surat Masuk (Opsional)</label>
                                <select id="sr61-out-reply" class="form-control">
                                    <option value="">-- Bukan Balasan Surat Masuk --</option>
                                    ${yr.masuk.map(m => `<option value="${srEsc(m.id)}" ${src.balasanSuratMasukId === m.id ? 'selected' : ''}>${srEsc(m.nomorAgenda)} • ${srEsc(m.nomorSurat)} — ${srEsc(m.perihal.slice(0, 52))}</option>`).join('')}
                                </select>
                                <span class="field-hint">Bila dipilih, status Surat Masuk terkait otomatis berubah menjadi "✅ Sudah Dibalas".</span>
                            </div>
                        ` : ''}

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sr61-out-pengolah">Penanda Tangan / Pengolah</label>
                                <input type="text" id="sr61-out-pengolah" class="form-control" value="${srEsc(cur?.pengolah || syncedKepsek.nama)}">
                            </div>
                            <div class="form-group">
                                <label for="sr61-out-odner">Lokasi Map / Odner Fisik</label>
                                <input type="text" id="sr61-out-odner" class="form-control" value="${srEsc(cur?.lokasiOdner || store.format.defaultOdnerKeluar || '')}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="sr61-out-cat">Catatan Tambahan (Opsional)</label>
                            <input type="text" id="sr61-out-cat" class="form-control" placeholder="Contoh: Dikirim via kurir / email dinas" value="${srEsc(cur?.catatan || '')}">
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label>Lampiran Scan / Arsip Surat Bertanda Tangan (Opsional — PDF, JPG, PNG, DOCX)</label>
                            <div class="ks-kur-dropzone" style="padding:11px;" onclick="document.getElementById('sr61-scan-in').click()">
                                <input type="file" id="sr61-scan-in" accept=".pdf,.jpg,.jpeg,.png,.webp,.docx" style="display:none;"
                                    onchange="ksSuratPickScanFile(this.files[0])">
                                <div id="sr61-scan-lbl" class="ks-kur-dz-text" style="font-size:0.78rem;">
                                    ${cur?.file?.name
                                        ? `📎 Tersimpan: <strong>${srEsc(cur.file.name)}</strong> (klik untuk ganti)`
                                        : '📎 Klik untuk melampirkan file scan arsip surat keluar'}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksSuratTutupModal()">Batal</button>
                        <button type="submit" id="btn-sr61-out-save" class="btn btn-primary">💾 Simpan Kode Surat Keluar</button>
                    </div>
                </form>
            </div>
        </div>
    `;

    setTimeout(ksSuratCheckDupLiveUI, 30);
}

async function ksSuratSimpanKeluar(event, editId) {
    event.preventDefault();
    if (!window._ksSuratLastCtx) return;
    const { sess, ctx } = window._ksSuratLastCtx;
    const store = ksSuratGetSchoolStore(ctx.school.id, ctx.school.nama);
    const yr = store.years[store.activeYear];

    const nomorEl = document.getElementById('sr61-out-nomor');
    const nomorSurat = (nomorEl?.value || '').trim();
    if (!nomorSurat) return;

    // Cek Anti-Duplikat Ketat sebelum menyimpan
    const dup = ksSuratCheckDuplicateOut(yr.keluar, nomorSurat, editId);
    if (dup) {
        if (typeof showToast === 'function') {
            showToast(`⚠️ Nomor surat "${nomorSurat}" sudah digunakan untuk "${dup.perihal}"! Gunakan nomor lain.`, 'error');
        }
        return;
    }

    const btn = document.getElementById('btn-sr61-out-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

    try {
        const idx = editId ? yr.keluar.findIndex(k => k.id === editId) : -1;
        const existing = idx !== -1 ? yr.keluar[idx] : null;
        let fileMeta = existing?.file || null;

        if (window._ksSuratState.pendingScanFile && typeof EduFileVault !== 'undefined') {
            const oldId = fileMeta?.fileId || '';
            fileMeta = await EduFileVault.saveFile(window._ksSuratState.pendingScanFile, {
                schoolId: ctx.school.id,
                category: 'surat_keluar'
            });
            if (oldId && oldId !== fileMeta.fileId) EduFileVault.deleteFile(oldId).catch(() => {});
        }

        const klasSel = document.getElementById('sr61-out-klas')?.value || '421.2';
        const klasifikasi = klasSel === '__kustom__'
            ? (document.getElementById('sr61-out-klas-kustom')?.value || '000').trim()
            : klasSel;

        const replyId = document.getElementById('sr61-out-reply')?.value || '';
        const replyMasuk = replyId ? (yr.masuk || []).find(m => m.id === replyId) : null;
        const outId = existing?.id || ('srk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5));

        const payload = {
            id:                     outId,
            urut:                   existing?.urut || Number(nomorEl?.dataset?.urut) || (yr.keluar.length + 1),
            nomorSurat,
            klasifikasi,
            tanggalSurat:           document.getElementById('sr61-out-tgl')?.value || srTodayStr(),
            tujuan:                 (document.getElementById('sr61-out-tujuan')?.value || '').trim(),
            perihal:                (document.getElementById('sr61-out-perihal')?.value || '').trim(),
            sifat:                  document.getElementById('sr61-out-sifat')?.value || 'biasa',
            pengolah:               (document.getElementById('sr61-out-pengolah')?.value || '').trim(),
            balasanSuratMasukId:    replyId,
            balasanSuratMasukNomor: replyMasuk ? replyMasuk.nomorSurat : '',
            lokasiOdner:            (document.getElementById('sr61-out-odner')?.value || '').trim(),
            catatan:                (document.getElementById('sr61-out-cat')?.value || '').trim(),
            file:                   fileMeta,
            updatedAt:              new Date().toISOString()
        };

        // Lepaskan tautan balasan lama bila berubah
        if (existing?.balasanSuratMasukId && existing.balasanSuratMasukId !== replyId) {
            const oldIn = (yr.masuk || []).find(m => m.id === existing.balasanSuratMasukId);
            if (oldIn && oldIn.balasanKeluarId === outId) {
                oldIn.balasanKeluarId = '';
                oldIn.balasanKeluarNomor = '';
            }
        }

        // Tautkan ke Surat Masuk baru -> ubah status otomatis menjadi "Sudah Dibalas"
        if (replyMasuk) {
            replyMasuk.balasanKeluarId = outId;
            replyMasuk.balasanKeluarNomor = nomorSurat;
            replyMasuk.status = 'dibalas';
            replyMasuk.updatedAt = new Date().toISOString();
        }

        if (idx !== -1) yr.keluar[idx] = payload;
        else yr.keluar.unshift(payload);

        ksSuratSaveSchoolStore(ctx.school.id, store);
        ksSuratTutupModal();
        window._ksSuratState.activeTab = 'keluar';

        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Catat Kode Surat Keluar', 'Portal Kepala Sekolah', `${payload.nomorSurat} — ${payload.perihal}`, sess);
        }
        if (typeof showToast === 'function') {
            showToast(`📤 Kode Surat Keluar ${payload.nomorSurat} berhasil dicatat${replyMasuk ? ' & menandai surat masuk sudah dibalas' : ''}.`, 'success');
        }
        ksSuratRefreshUI();
    } catch (err) {
        console.error('[Tahap 61 - Simpan Surat Keluar]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan kode surat keluar.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan Kode Surat Keluar'; }
    }
}

function ksSuratHapusKeluar(outId) {
    if (!window._ksSuratLastCtx) return;
    if (!confirm('Hapus catatan kode Surat Keluar ini dari buku agenda?')) return;
    const { ctx } = window._ksSuratLastCtx;
    const store = ksSuratGetSchoolStore(ctx.school.id, ctx.school.nama);
    const yr = store.years[store.activeYear];
    const target = (yr.keluar || []).find(k => k.id === outId);
    yr.keluar = (yr.keluar || []).filter(k => k.id !== outId);

    if (target?.balasanSuratMasukId) {
        const linkedIn = (yr.masuk || []).find(m => m.id === target.balasanSuratMasukId);
        if (linkedIn && linkedIn.balasanKeluarId === outId) {
            linkedIn.balasanKeluarId = '';
            linkedIn.balasanKeluarNomor = '';
            if (linkedIn.status === 'dibalas') linkedIn.status = linkedIn.disposisiUserId ? 'didisposisi' : 'baru';
        }
    }

    ksSuratSaveSchoolStore(ctx.school.id, store);
    if (target?.file?.fileId && typeof EduFileVault !== 'undefined') {
        EduFileVault.deleteFile(target.file.fileId).catch(() => {});
    }
    if (typeof showToast === 'function') showToast('Catatan surat keluar dihapus.', 'info');
    ksSuratRefreshUI();
}

// =========================================================
// 8. AKSI TAHUN ARSIP, FORMAT NOMOR, SALIN, FILTER & ROUTER
// =========================================================
function ksSuratSwitchTab(tabId) {
    window._ksSuratState.activeTab = tabId;
    ksSuratRefreshUI();
}
window.ksSuratSwitchTab = ksSuratSwitchTab;

function ksSuratSwitchYear(yearStr) {
    if (!window._ksSuratLastCtx) return;
    const { ctx } = window._ksSuratLastCtx;
    const store = ksSuratGetSchoolStore(ctx.school.id, ctx.school.nama);
    const clean = String(yearStr || '').replace(/\D/g, '').slice(0, 4);
    if (!clean) return;
    if (!store.years[clean]) store.years[clean] = ksSuratEmptyYearBucket(clean);
    store.activeYear = clean;
    ksSuratSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') showToast(`📆 Beralih ke Arsip Persuratan Tahun ${clean}.`, 'info');
    ksSuratRefreshUI();
}

function ksSuratTambahTahunBaru() {
    const val = prompt('Masukkan Tahun Arsip Persuratan baru (4 digit, contoh: 2027):', String(new Date().getFullYear() + 1));
    if (!val) return;
    const clean = val.replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) {
        if (typeof showToast === 'function') showToast('Masukkan tahun 4 digit yang valid.', 'warning');
        return;
    }
    ksSuratSwitchYear(clean);
}

function ksSuratToggleEditFormat(forceVal) {
    window._ksSuratState.editFormat = (typeof forceVal === 'boolean') ? forceVal : !window._ksSuratState.editFormat;
    ksSuratRefreshUI();
}

function ksSuratSimpanFormat(event) {
    event.preventDefault();
    if (!window._ksSuratLastCtx) return;
    const { ctx } = window._ksSuratLastCtx;
    const store = ksSuratGetSchoolStore(ctx.school.id, ctx.school.nama);

    store.format = {
        kodeSekolah:        (document.getElementById('sr61-fmt-kode')?.value || 'SDN').trim().toUpperCase(),
        formatBulan:        document.getElementById('sr61-fmt-bln')?.value || 'romawi',
        prefixAgenda:       (document.getElementById('sr61-fmt-agm')?.value || 'AGM').trim().toUpperCase(),
        defaultOdnerMasuk:  (document.getElementById('sr61-fmt-odm')?.value || '').trim(),
        defaultOdnerKeluar: (document.getElementById('sr61-fmt-odk')?.value || '').trim(),
        configured:         true,
        updatedAt:          new Date().toISOString()
    };

    ksSuratSaveSchoolStore(ctx.school.id, store);
    window._ksSuratState.editFormat = false;
    if (typeof showToast === 'function') showToast('🔒 Format penomoran surat sekolah berhasil disimpan.', 'success');
    ksSuratRefreshUI();
}

function ksSuratSalinNomor(encNomor) {
    const num = decodeURIComponent(encNomor || '');
    const done = () => {
        if (typeof showToast === 'function') showToast(`📋 Nomor surat "${num}" berhasil disalin!`, 'success');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(num).then(done).catch(() => prompt('Salin nomor surat:', num));
    } else {
        prompt('Salin nomor surat:', num);
    }
}
window.ksSuratSalinNomor = ksSuratSalinNomor;

function ksSuratSetFilter(key, val) {
    window._ksSuratState[key] = val;
    ksSuratRefreshUI();
    if (key === 'inSearch' || key === 'outSearch') {
        const cls = key === 'inSearch' ? '.ks-sr61-insearch' : '.ks-sr61-outsearch';
        const inp = document.querySelector(cls);
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksSuratRefreshUI() {
    const root = document.getElementById('ks-surat-root');
    if (!root || !window._ksSuratLastCtx) return;
    const { sess, ctx } = window._ksSuratLastCtx;
    root.innerHTML = ksSuratBuildFullHTML(sess, ctx);
}
window.ksSuratRefreshUI = ksSuratRefreshUI;

function ksSuratRenderPage(sess, ctx) {
    window._ksSuratLastCtx = { sess, ctx };
    window._ksSuratState.editFormat = false;
    return `<div id="ks-surat-root">${ksSuratBuildFullHTML(sess, ctx)}</div>`;
}

// Daftarkan seluruh alias rute Administrasi dan Persuratan agar langsung aktif hijau di sidebar
window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};
window.KEPSEK_PAGE_RENDERERS['/kepsek/administrasi-persuratan'] = ksSuratRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/persuratan'] = ksSuratRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/administrasi-dan-persuratan'] = ksSuratRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/administrasi'] = ksSuratRenderPage;