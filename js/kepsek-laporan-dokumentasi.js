/* =========================================================
   TAHAP 66: HALAMAN LAPORAN DAN DOKUMENTASI (PORTAL KEPSEK)
   - MONITOR KAPASITAS BRANKAS & PENYIMPANAN MULTI-TAHUN
   - SUB-TAB 1: BRANKAS LAPORAN RESMI (PDF/WORD/EXCEL), TAG 8 SNP
                AKREDITASI, STATUS SERAH TERIMA & CETAK INDEKS
   - SUB-TAB 3: RADAR ARSIP LINTAS MODUL (ZERO DOUBLE-UPLOAD)
   - KAIT MODULAR SIAP SAMBUNG TAHAP 67 (ALBUM FOTO + AUTO-KOMPRESI
     + CETAK LAMPIRAN 2-KOLOM + PORTAL SETOR DOKUMENTASI GURU)
   ========================================================= */

const KS_LAPDOK_DB_KEY = 'kepsek_laporan_dokumentasi_v1';

const KS_LAPDOK_KATEGORI = [
    'Laporan Bulanan Sekolah',
    'Laporan Semester / Tahunan',
    'Laporan Hari Belajar Guru (HBG)',
    'Laporan Program Sekolah (RKT/RKS)',
    'Laporan Akademik, Asesmen & Kesiswaan',
    'Laporan Sarpras & Keuangan (BOS)',
    'Laporan Akreditasi & Pengawas',
    'Laporan Khusus / Insidental'
];
window.KS_LAPDOK_KATEGORI = KS_LAPDOK_KATEGORI;

// 8 Standar Nasional Pendidikan (SNP) untuk Tagging Akreditasi
const KS_LAPDOK_8SNP = [
    { code: 'SKL',  label: 'Standar Kompetensi Lulusan (SKL)' },
    { code: 'ISI',  label: 'Standar Isi' },
    { code: 'PRS',  label: 'Standar Proses' },
    { code: 'PNL',  label: 'Standar Penilaian Pendidikan' },
    { code: 'PTK',  label: 'Standar Pendidik & Tendik (PTK)' },
    { code: 'SRP',  label: 'Standar Sarana & Prasarana' },
    { code: 'PGL',  label: 'Standar Pengelolaan' },
    { code: 'PBY',  label: 'Standar Pembiayaan' }
];
window.KS_LAPDOK_8SNP = KS_LAPDOK_8SNP;

const KS_LAPDOK_STATUS = {
    draf:       { code: 'draf',       label: 'Draf Internal',      cls: 'ld66-st-draf',  ico: '📝' },
    final:      { code: 'final',      label: 'Final / Arsip',      cls: 'ld66-st-final', ico: '🔒' },
    diserahkan: { code: 'diserahkan', label: 'Sudah Diserahkan',   cls: 'ld66-st-sent',  ico: '📤' }
};
window.KS_LAPDOK_STATUS = KS_LAPDOK_STATUS;

// Kait modular untuk Tahap 67 (Galeri Album Foto 2-Kolom & Moderasi Setoran Guru)
window.KEPSEK_LAPDOK_TAB_RENDERERS = window.KEPSEK_LAPDOK_TAB_RENDERERS || {};

window._ksLapdokState = {
    activeTab: 'laporan', // 'laporan' | 'galeri' | 'lintas' | 'setoran'
    // Filter Sub-Tab 1 (Brankas Laporan)
    repSearch: '',
    repFilterKat: 'all',
    repFilterSnp: 'all',
    repFilterStatus: 'all',
    // Filter Sub-Tab 3 (Radar Arsip Lintas Modul)
    crossSearch: '',
    crossFilterModul: 'all',
    crossFilterTipe: 'all', // 'all' | 'foto' | 'dokumen'
    // Pending upload laporan
    pendingReportFile: null
};
window._ksLapdokLastCtx = null;

// =========================================================
// 1. HELPER ESCAPE, TANGGAL, TOKEN PORTAL & PENYIMPANAN MULTI-TAHUN
// =========================================================
function ldEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
window.ldEsc = ldEsc;

function ldTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
window.ldTodayStr = ldTodayStr;

function ldFormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    const [y, m, d] = String(dateStr || '').split('-').map(Number);
    if (!y || !m || !d) return dateStr;
    try {
        return new Date(y, m - 1, d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
        return dateStr;
    }
}
window.ldFormatTanggal = ldFormatTanggal;

function ldFormatWaktu(isoStr) {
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
window.ldFormatWaktu = ldFormatWaktu;

function ldFormatBytes(bytes) {
    const n = Number(bytes) || 0;
    if (typeof EduFileVault !== 'undefined' && typeof EduFileVault.formatSize === 'function') {
        return EduFileVault.formatSize(n);
    }
    if (n < 1024) return n + ' B';
    if (n < 1024 * 1024) return (n / 1024).toFixed(1) + ' KB';
    return (n / (1024 * 1024)).toFixed(2) + ' MB';
}
window.ldFormatBytes = ldFormatBytes;

function ldIsImageExt(ext = '') {
    return ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(String(ext || '').toLowerCase().replace(/^\./, ''));
}
window.ldIsImageExt = ldIsImageExt;

function ldHashStr(str = '') {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

function ksLapdokBuildSetorToken(schoolId) {
    const clean = String(schoolId || 'sch').replace(/[^a-zA-Z0-9]/g, '').slice(-8).toLowerCase() || 'sch';
    const sig = ldHashStr(`lapdok_setor_${schoolId || 'default'}`);
    return `${clean}-${sig}`;
}
window.ksLapdokBuildSetorToken = ksLapdokBuildSetorToken;

function ksLapdokBuildSetorUrl(schoolId) {
    const base = window.location.href.split('#')[0];
    return `${base}#/setor-dokumentasi/${ksLapdokBuildSetorToken(schoolId)}`;
}
window.ksLapdokBuildSetorUrl = ksLapdokBuildSetorUrl;

function ksLapdokReadAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(KS_LAPDOK_DB_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + KS_LAPDOK_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function ksLapdokWriteAll(mapObj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(KS_LAPDOK_DB_KEY, mapObj);
        } else {
            localStorage.setItem('edusmart_' + KS_LAPDOK_DB_KEY, JSON.stringify(mapObj));
        }
    } catch (e) {
        console.error('[Tahap 66 - Simpan Laporan & Dokumentasi]', e);
    }
}

function ksLapdokEmptyYearBucket(tahun) {
    return {
        tahun: String(tahun),
        reports: [],      // { id, judul, kategori, periode, tanggal, snpTags: [], status, tujuanSerah, tanggalSerah, penyusun, ringkasan, file, locked, updatedAt }
        albums: [],       // Tahap 67: { id, judul, kategori, tanggal, lokasi, picNama, ringkasan, coverPhotoId, photos: [{ id, caption, file, uploadedBy, uploadedAt }], updatedAt }
        submissions: []   // Tahap 67: { id, jenis: 'foto'|'laporan', judul, kategori, targetAlbumId, tanggal, keterangan, teacherId, teacherName, teacherTugas, files: [], status: 'pending'|'approved'|'rejected', reviewedAt, submittedAt }
    };
}
window.ksLapdokEmptyYearBucket = ksLapdokEmptyYearBucket;

function ksLapdokGetSchoolStore(schoolId) {
    const all = ksLapdokReadAll();
    const cur = (schoolId && all[schoolId]) ? all[schoolId] : {};
    const curYear = String(cur.activeYear || new Date().getFullYear());
    const years = (cur.years && typeof cur.years === 'object') ? { ...cur.years } : {};

    if (!years[curYear]) {
        years[curYear] = ksLapdokEmptyYearBucket(curYear);
    } else {
        years[curYear] = {
            tahun: curYear,
            reports: Array.isArray(years[curYear].reports) ? years[curYear].reports : [],
            albums: Array.isArray(years[curYear].albums) ? years[curYear].albums : [],
            submissions: Array.isArray(years[curYear].submissions) ? years[curYear].submissions : []
        };
    }

    return {
        activeYear: curYear,
        years
    };
}
window.ksLapdokGetSchoolStore = ksLapdokGetSchoolStore;

function ksLapdokSaveSchoolStore(schoolId, store) {
    if (!schoolId) return;
    const all = ksLapdokReadAll();
    all[schoolId] = store;
    ksLapdokWriteAll(all);
}
window.ksLapdokSaveSchoolStore = ksLapdokSaveSchoolStore;

// =========================================================
// 2. MESIN RADAR ARSIP LINTAS MODUL (ZERO DOUBLE-UPLOAD)
//    MENGINDEKS FILE DARI 7 MODUL AKTIF TANPA MENDUPLIKASI BLOB
// =========================================================
function ksLapdokCollectCrossModuleFiles(schoolId) {
    const items = [];
    const seenIds = new Set();

    const pushFile = (modul, route, judul, subInfo, tanggal, pengunggah, fileObj) => {
        if (!fileObj || !fileObj.fileId) return;
        const dedupKey = `${modul}::${fileObj.fileId}`;
        if (seenIds.has(dedupKey)) return;
        seenIds.add(dedupKey);
        const ext = (fileObj.ext || String(fileObj.name || '').split('.').pop() || '').toLowerCase();
        items.push({
            uid: dedupKey,
            modul,
            route,
            judul: judul || fileObj.name || 'Berkas Tanpa Judul',
            subInfo: subInfo || '',
            tanggal: tanggal || '',
            pengunggah: pengunggah || '-',
            tipe: ldIsImageExt(ext) ? 'foto' : 'dokumen',
            ext,
            file: fileObj
        });
    };

    try {
        // 1. Program Kerja Kepala Sekolah (Tahap 49–51)
        if (typeof ksProkerGetSchoolStore === 'function') {
            const pk = ksProkerGetSchoolStore(schoolId);
            (pk.programs || []).forEach(p => {
                (p.evidences || []).forEach(ev => {
                    pushFile('Program Kerja', '/kepsek/program-kerja', ev.judul, `Program: ${p.nama}`, ev.tanggal || (ev.uploadedAt || '').slice(0, 10), ev.uploadedBy || p.picName, ev.file);
                });
            });
        }
    } catch (e) {}

    try {
        // 2. Rapat & Agenda Sekolah (Tahap 63–65)
        if (typeof ksRapatGetSchoolStore === 'function') {
            const rp = ksRapatGetSchoolStore(schoolId);
            (rp.meetings || []).forEach(m => {
                (m.notulen?.files || []).forEach(f => {
                    pushFile('Rapat & Agenda', '/kepsek/rapat-agenda', f.judul, `Rapat: ${m.judul}`, m.tanggal || (f.uploadedAt || '').slice(0, 10), f.uploadedBy || m.notulisNama, f.file);
                });
            });
        }
    } catch (e) {}

    try {
        // 3. Kurikulum & Pembelajaran (Tahap 43–45)
        if (typeof ksKurGetSchoolStore === 'function') {
            const kur = ksKurGetSchoolStore(schoolId);
            if (kur?.kurikulum?.file?.fileId) {
                pushFile('Kurikulum', '/kepsek/kurikulum-pembelajaran', kur.kurikulum.judul || 'Dokumen Kurikulum (KSP)', 'Dokumen Inti Kurikulum', (kur.kurikulum.updatedAt || '').slice(0, 10), 'Kepala Sekolah', kur.kurikulum.file);
            }
            if (kur?.kaldik?.file?.fileId) {
                pushFile('Kurikulum', '/kepsek/kurikulum-pembelajaran', kur.kaldik.judul || 'Kalender Pendidikan (Kaldik)', 'Dokumen Inti Kurikulum', (kur.kaldik.updatedAt || '').slice(0, 10), 'Kepala Sekolah', kur.kaldik.file);
            }
            (kur?.submissions || []).forEach(s => {
                pushFile('Kurikulum', '/kepsek/kurikulum-pembelajaran', s.title || s.file?.name || 'Perangkat Guru', `${(s.category || '').toUpperCase()} • ${s.mapel || s.kelas || ''}`, (s.uploadedAt || '').slice(0, 10), s.teacherName || 'Guru', s.file);
            });
        }
    } catch (e) {}

    try {
        // 4. Keuangan & Anggaran (Tahap 58–60)
        if (typeof ksKeuGetSchoolStore === 'function') {
            const keu = ksKeuGetSchoolStore(schoolId);
            Object.entries(keu.years || {}).forEach(([yKey, bucket]) => {
                (bucket.documents || []).forEach(d => {
                    pushFile('Keuangan & Anggaran', '/kepsek/keuangan', d.judul, `TA ${yKey} • ${(d.kategori || '').toUpperCase()}`, (d.uploadedAt || '').slice(0, 10), d.uploadedBy || d.uploadedRole, d.file);
                });
                (bucket.realizations || []).forEach(tr => {
                    if (tr.file?.fileId) {
                        pushFile('Keuangan & Anggaran', '/kepsek/keuangan', `SPJ ${tr.nomorBukti} — ${tr.uraian}`, `TA ${yKey} • Bukti Transaksi`, tr.tanggal, tr.createdBy || tr.createdRole, tr.file);
                    }
                });
            });
        }
    } catch (e) {}

    try {
        // 5. Sarana & Prasarana (Tahap 55–57)
        if (typeof ksSarprasGetSchoolStore === 'function') {
            const sp = ksSarprasGetSchoolStore(schoolId);
            Object.values(sp.classrooms || {}).forEach(c => {
                if (c?.foto?.fileId) pushFile('Sarana & Prasarana', '/kepsek/sarana-prasarana', `Foto ${c.namaRuang || 'Ruang Kelas'}`, 'Foto Ruang Kelas', (c.updatedAt || '').slice(0, 10), 'Kepala Sekolah', c.foto);
            });
            if (sp.library?.foto?.fileId) {
                pushFile('Sarana & Prasarana', '/kepsek/sarana-prasarana', `Foto ${sp.library.namaRuang || 'Perpustakaan'}`, 'Foto Perpustakaan', (sp.library.updatedAt || '').slice(0, 10), 'Kepala Sekolah', sp.library.foto);
            }
            (sp.facilities || []).forEach(f => {
                if (f.foto?.fileId) pushFile('Sarana & Prasarana', '/kepsek/sarana-prasarana', `Foto ${f.nama}`, `Fasilitas • ${f.kategori}`, (f.updatedAt || '').slice(0, 10), 'Kepala Sekolah', f.foto);
            });
            (sp.inventory || []).forEach(inv => {
                if (inv.file?.fileId) pushFile('Sarana & Prasarana', '/kepsek/sarana-prasarana', `${inv.kode} — ${inv.nama}`, `Inventaris • ${inv.lokasi}`, (inv.updatedAt || '').slice(0, 10), 'Kepala Sekolah', inv.file);
            });
            (sp.damages || []).forEach(d => {
                if (d.fotoBefore?.fileId) pushFile('Sarana & Prasarana', '/kepsek/sarana-prasarana', `Kerusakan (Before): ${d.judul}`, d.lokasi, d.tanggal, d.pelapor || 'Kepala Sekolah', d.fotoBefore);
                if (d.fotoAfter?.fileId) pushFile('Sarana & Prasarana', '/kepsek/sarana-prasarana', `Perbaikan (After): ${d.judul}`, d.lokasi, (d.selesaiAt || '').slice(0, 10) || d.tanggal, 'Kepala Sekolah', d.fotoAfter);
            });
            (sp.maintenances || []).forEach(m => {
                if (m.fotoAfter?.fileId) pushFile('Sarana & Prasarana', '/kepsek/sarana-prasarana', `Pemeliharaan (After): ${m.judul}`, m.lokasi, m.tanggalSelesai || m.tanggalMulai, m.pelaksana || 'Kepala Sekolah', m.fotoAfter);
            });
        }
    } catch (e) {}

    try {
        // 6. Administrasi & Persuratan (Tahap 61–62)
        if (typeof ksSuratGetSchoolStore === 'function') {
            const sr = ksSuratGetSchoolStore(schoolId);
            Object.entries(sr.years || {}).forEach(([yKey, bucket]) => {
                (bucket.masuk || []).forEach(m => {
                    if (m.file?.fileId) pushFile('Persuratan', '/kepsek/administrasi-persuratan', `Scan Masuk: ${m.perihal}`, `${m.nomorAgenda} • ${m.pengirim}`, m.tanggalTerima || m.tanggalSurat, 'Tata Usaha / Kepsek', m.file);
                });
                (bucket.keluar || []).forEach(k => {
                    if (k.file?.fileId) pushFile('Persuratan', '/kepsek/administrasi-persuratan', `Scan Keluar: ${k.perihal}`, `${k.nomorSurat} • ${k.tujuan}`, k.tanggalSurat, k.pengolah || 'Kepala Sekolah', k.file);
                });
            });
        }
    } catch (e) {}

    try {
        // 7. Monitoring & Evaluasi (Tahap 52–54)
        if (typeof ksMonevGetSchoolStore === 'function') {
            const mv = ksMonevGetSchoolStore(schoolId);
            (mv.findings || []).forEach(f => {
                if (f.file?.fileId) pushFile('Monitoring & Evaluasi', '/kepsek/monev', `Bukti Temuan: ${f.judul}`, f.sumber, f.tanggal, 'Kepala Sekolah', f.file);
            });
            (mv.rtlList || []).forEach(r => {
                if (r.teacherReport?.file?.fileId) pushFile('Monitoring & Evaluasi', '/kepsek/monev', `Bukti RTL: ${r.aksi.slice(0, 55)}`, `PIC: ${r.picName || 'Guru'}`, (r.teacherReport.updatedAt || '').slice(0, 10), r.teacherReport.oleh || r.picName, r.teacherReport.file);
            });
        }
    } catch (e) {}

    items.sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));
    return items;
}
window.ksLapdokCollectCrossModuleFiles = ksLapdokCollectCrossModuleFiles;

// =========================================================
// 3. RENDER HALAMAN UTAMA LAPORAN & DOKUMENTASI (4 SUB-TAB)
// =========================================================
function ksLapdokBuildFullHTML(sess, ctx) {
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const activeYear = store.activeYear;
    const yr = store.years[activeYear] || ksLapdokEmptyYearBucket(activeYear);
    const st = window._ksLapdokState;

    const reports = yr.reports || [];
    const albums = yr.albums || [];
    const submissions = yr.submissions || [];
    const pendingSubs = submissions.filter(s => s.status === 'pending').length;
    const totalFotoAlbum = albums.reduce((acc, a) => acc + (Array.isArray(a.photos) ? a.photos.length : 0), 0);

    const crossFiles = ksLapdokCollectCrossModuleFiles(ctx.school.id);

    // Hitung estimasi total ukuran brankas tahun ini + lintas modul
    let totalBytes = 0;
    const countedFileIds = new Set();
    const addSize = (fileObj) => {
        if (!fileObj?.fileId || countedFileIds.has(fileObj.fileId)) return;
        countedFileIds.add(fileObj.fileId);
        totalBytes += Number(fileObj.size) || 0;
    };
    reports.forEach(r => addSize(r.file));
    albums.forEach(a => (a.photos || []).forEach(p => addSize(p.file)));
    submissions.forEach(s => (s.files || []).forEach(f => addSize(f.file || f)));
    crossFiles.forEach(cf => addSize(cf.file));

    const jmlDiserahkan = reports.filter(r => r.status === 'diserahkan').length;
    const urlSetor = ksLapdokBuildSetorUrl(ctx.school.id);
    const waSetor = encodeURIComponent(
        `Assalamualaikum/Salam Bapak/Ibu Guru ${ctx.school.nama},\n\nSilakan unggah foto dokumentasi kegiatan kelas/ekstrakurikuler atau laporan kegiatan melalui tautan Portal Setor Dokumentasi Sekolah berikut (login akun guru):\n${urlSetor}`
    );

    const availableYears = Array.from(new Set([
        ...Object.keys(store.years || {}),
        String(new Date().getFullYear()),
        String(new Date().getFullYear() + 1)
    ])).sort().reverse();

    const tabs = [
        { id: 'laporan', label: '📂 Brankas Laporan Resmi',       badge: String(reports.length) },
        { id: 'galeri',  label: '🖼️ Galeri Album Dokumentasi',    badge: typeof window.KEPSEK_LAPDOK_TAB_RENDERERS.galeri === 'function' ? `${albums.length} Alb` : 'Tahap 67' },
        { id: 'lintas',  label: '📡 Radar Arsip Lintas Modul',    badge: String(crossFiles.length) },
        { id: 'setoran', label: '📨 Setoran Dokumentasi Guru',    badge: typeof window.KEPSEK_LAPDOK_TAB_RENDERERS.setoran === 'function' ? (pendingSubs > 0 ? String(pendingSubs) : '') : 'Tahap 67' }
    ];

    let tabHTML = '';
    if (st.activeTab === 'laporan') {
        tabHTML = ksLapdokBuildTabLaporanHTML(sess, ctx, store, yr);
    } else if (st.activeTab === 'lintas') {
        tabHTML = ksLapdokBuildTabLintasHTML(sess, ctx, crossFiles);
    } else if (st.activeTab === 'galeri') {
        tabHTML = typeof window.KEPSEK_LAPDOK_TAB_RENDERERS.galeri === 'function'
            ? window.KEPSEK_LAPDOK_TAB_RENDERERS.galeri(sess, ctx, store, yr)
            : ksLapdokBuildUpcomingHTML(
                '🖼️',
                'Galeri Album Foto Kegiatan, Auto-Kompresi & Cetak Lembar Lampiran 2-Kolom',
                'Tahap 67',
                'Buat album foto kegiatan dengan unggah banyak foto sekaligus (auto-kompresi agar penyimpanan tetap ringan), atur keterangan tiap foto, dan cetak otomatis Lembar Lampiran Foto 2-Kolom berlatar putih hemat tinta.'
            );
    } else if (st.activeTab === 'setoran') {
        tabHTML = typeof window.KEPSEK_LAPDOK_TAB_RENDERERS.setoran === 'function'
            ? window.KEPSEK_LAPDOK_TAB_RENDERERS.setoran(sess, ctx, store, yr)
            : ksLapdokBuildUpcomingHTML(
                '📨',
                'Kotak Masuk Moderasi & Link Setoran Foto/Laporan Guru',
                'Tahap 67',
                'Guru dapat menyetor foto kegiatan atau laporan langsung dari ponsel via tautan terpisah (#/setor-dokumentasi/:token) maupun Dashboard Guru, lalu Kepala Sekolah tinggal klik Terima & Terbitkan ke Galeri atau Brankas.'
            );
    }

    return `
        <!-- Hero Brankas Laporan & Monitor Kapasitas -->
        <section class="ks-mv52-hero-card no-print">
            <div class="ks-mv52-hero-left">
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                    <span class="ks-hero-eyebrow" style="margin:0; background:rgba(16,185,129,0.22); border-color:rgba(16,185,129,0.45); color:#a7f3d0;">
                        REPOSITORI ARSIP & BUKTI AKREDITASI 8 SNP • TAHUN ${ldEsc(activeYear)}
                    </span>
                    <span class="ks-keu58-role-badge">
                        💾 Brankas Terpakai: ${ldEsc(ldFormatBytes(totalBytes))} (${countedFileIds.size} File)
                    </span>
                </div>
                <h2>Laporan & Dokumentasi — ${ldEsc(ctx.school.nama)}</h2>
                <p>
                    Penyimpanan terpusat laporan resmi (<strong>PDF, Word, Excel</strong>) bertag <strong>8 SNP</strong>, galeri album foto kegiatan siap cetak, serta indeks otomatis seluruh bukti lintas modul sekolah.
                </p>
                <div class="ks-mv52-hero-pills">
                    <span>📂 Laporan Resmi: <strong>${reports.length}</strong> (${jmlDiserahkan} diserahkan)</span>
                    <span>🖼️ Album & Foto: <strong>${albums.length} album</strong> (${totalFotoAlbum} foto)</span>
                    <span>📡 Arsip Lintas Modul: <strong>${crossFiles.length} berkas</strong></span>
                </div>
            </div>

            <div class="ks-keu58-hero-right">
                <div class="ks-keu58-year-box">
                    <label for="ld66-year-sel">Tahun Arsip</label>
                    <div style="display:flex; gap:6px;">
                        <select id="ld66-year-sel" class="form-control ks-keu58-year-sel" onchange="ksLapdokSwitchYear(this.value)">
                            ${availableYears.map(y => `<option value="${y}" ${y === activeYear ? 'selected' : ''}>Tahun ${y}</option>`).join('')}
                        </select>
                        <button type="button" class="ks-keu58-yr-btn" title="Tambah Tahun Arsip Baru" onclick="ksLapdokTambahTahunBaru()">+</button>
                    </div>
                </div>
            </div>
        </section>

        <!-- Pita Link Setoran Dokumentasi Guru (Sinkron Tahap 67) -->
        <section class="ks-rp63-ls-item no-print" style="margin-bottom:16px; border-color:#a7f3d0; background:linear-gradient(135deg,#f0fdf4 0%,#ffffff 100%);">
            <div>
                <strong>📨 Link Setoran Foto & Laporan Kegiatan dari Guru</strong>
                <span class="siswa-cell-sub">Bagikan agar guru bisa mengunggah dokumentasi kelas/ekskul langsung dari HP tanpa tercecer di grup WA</span>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
                <button type="button" class="btn-sm btn-soft-primary" onclick="ksLapdokSalinLink('${encodeURIComponent(urlSetor)}')">📋 Salin Link Setor</button>
                <a class="btn-sm btn-soft-success" style="text-decoration:none;" href="https://wa.me/?text=${waSetor}" target="_blank" rel="noopener">💬 Kirim WA</a>
                <button type="button" class="btn-sm btn-soft-neutral" onclick="ksLapdokBukaPortalSetor()">🔗 Uji Buka</button>
            </div>
        </section>

        <nav class="ks-gtk-tabs no-print" role="tablist" aria-label="Sub-Menu Laporan dan Dokumentasi">
            ${tabs.map(t => `
                <button type="button" role="tab"
                    class="ks-gtk-tab-btn ${st.activeTab === t.id ? 'active' : ''}"
                    onclick="ksLapdokSwitchTab('${t.id}')">
                    <span>${t.label}</span>
                    ${t.badge ? `<em class="ks-gtk-tab-badge ${t.badge.startsWith('Tahap') ? 'is-soon' : ''}">${t.badge}</em>` : ''}
                </button>
            `).join('')}
        </nav>

        <div id="ks-lapdok-tab-panel">
            ${tabHTML}
        </div>

        <div id="ks-lapdok-modal-root"></div>
    `;
}

function ksLapdokBuildUpcomingHTML(icon, title, tahapLabel, desc) {
    return `
        <section class="ks-placeholder-card">
            <div class="ks-ph-header">
                <div class="ks-ph-icon" style="background:#d1fae5; color:#047857;">${icon}</div>
                <div class="ks-ph-meta">
                    <div class="ks-ph-badges">
                        <span class="ks-dev-pill">⏳ Siap Diaktifkan pada ${ldEsc(tahapLabel)}</span>
                    </div>
                    <h2>${ldEsc(title)}</h2>
                    <p>${ldEsc(desc)}</p>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 4. SUB-TAB 1: BRANKAS LAPORAN RESMI (TAG 8 SNP & SERAH TERIMA)
// =========================================================
function ksLapdokBuildTabLaporanHTML(sess, ctx, store, yr) {
    const st = window._ksLapdokState;
    const reports = yr.reports || [];

    // Hitung cakupan 8 SNP dari laporan yang ada
    const snpCounts = new Map();
    KS_LAPDOK_8SNP.forEach(s => snpCounts.set(s.code, 0));
    reports.forEach(r => {
        (r.snpTags || []).forEach(code => {
            snpCounts.set(code, (snpCounts.get(code) || 0) + 1);
        });
    });

    const q = (st.repSearch || '').trim().toLowerCase();
    const filtered = reports.filter(r => {
        if (st.repFilterKat !== 'all' && r.kategori !== st.repFilterKat) return false;
        if (st.repFilterStatus !== 'all' && r.status !== st.repFilterStatus) return false;
        if (st.repFilterSnp !== 'all' && !(r.snpTags || []).includes(st.repFilterSnp)) return false;
        if (q) {
            const hay = `${r.judul} ${r.kategori} ${r.periode || ''} ${r.penyusun || ''} ${r.tujuanSerah || ''} ${r.ringkasan || ''} ${r.file?.name || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    return `
        <!-- Pita Filter Cepat 8 Standar Nasional Pendidikan (Akreditasi) -->
        <section class="ks-pf-card no-print" style="margin-bottom:16px; padding:14px 18px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:9px;">
                <div>
                    <strong style="font-size:0.86rem; color:#0f172a;">🏛️ Filter Cepat Bukti 8 Standar Nasional Pendidikan (Akreditasi)</strong>
                    <div class="siswa-cell-sub">Klik salah satu standar untuk langsung menyaring laporan pendukungnya saat pemeriksaan pengawas/asesor.</div>
                </div>
                ${st.repFilterSnp !== 'all' ? `
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="ksLapdokSetFilter('repFilterSnp', 'all')">↺ Tampilkan Semua SNP</button>
                ` : ''}
            </div>
            <div class="ks-ld66-snp-bar">
                <button type="button" class="ks-ld66-snp-chip ${st.repFilterSnp === 'all' ? 'active' : ''}"
                    onclick="ksLapdokSetFilter('repFilterSnp', 'all')">
                    Semua <strong>(${reports.length})</strong>
                </button>
                ${KS_LAPDOK_8SNP.map(s => {
                    const cnt = snpCounts.get(s.code) || 0;
                    return `
                        <button type="button" class="ks-ld66-snp-chip ${st.repFilterSnp === s.code ? 'active' : ''} ${cnt > 0 ? 'has-data' : ''}"
                            title="${ldEsc(s.label)}"
                            onclick="ksLapdokSetFilter('repFilterSnp', '${s.code}')">
                            ${s.code} <strong>(${cnt})</strong>
                        </button>
                    `;
                }).join('')}
            </div>
        </section>

        <!-- Brankas Daftar Laporan Resmi -->
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📂 Brankas Laporan Resmi Sekolah — Tahun ${ldEsc(store.activeYear)} (${filtered.length})</h3>
                        <span class="ks-pf-lock-badge is-locked">Mendukung PDF, Word (.docx) & Excel (.xlsx/.xls)</span>
                    </div>
                    <p>Unggah laporan sekolah agar terarsip rapi, dapat dibaca langsung di layar, dan tercatat riwayat penyerahannya ke Korwil/Dinas/Pengawas.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-primary" onclick="ksLapdokBukaModalLaporan('')">
                        ⬆️ Unggah Laporan Baru
                    </button>
                    <button type="button" class="ks-btn-outline" onclick="window.print()">
                        🖨️ Cetak Indeks Laporan
                    </button>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-ld66-rsearch"
                    placeholder="🔍 Cari judul laporan, periode, penyusun, tujuan penyerahan, atau nama file..."
                    value="${ldEsc(st.repSearch)}"
                    oninput="ksLapdokSetFilter('repSearch', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksLapdokSetFilter('repFilterKat', this.value)">
                    <option value="all" ${st.repFilterKat === 'all' ? 'selected' : ''}>Semua Kategori (${reports.length})</option>
                    ${KS_LAPDOK_KATEGORI.map(k => `<option value="${ldEsc(k)}" ${st.repFilterKat === k ? 'selected' : ''}>${ldEsc(k)}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:185px;" onchange="ksLapdokSetFilter('repFilterStatus', this.value)">
                    <option value="all" ${st.repFilterStatus === 'all' ? 'selected' : ''}>Semua Status</option>
                    ${Object.values(KS_LAPDOK_STATUS).map(sm => `<option value="${sm.code}" ${st.repFilterStatus === sm.code ? 'selected' : ''}>${sm.ico} ${sm.label}</option>`).join('')}
                </select>
            </div>

            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:28px;">
                    ${reports.length === 0
                        ? `Belum ada laporan resmi yang diunggah untuk Tahun ${ldEsc(store.activeYear)}. Klik <strong>⬆️ Unggah Laporan Baru</strong> untuk menyimpan laporan PDF, Word, atau Excel.`
                        : 'Tidak ada laporan yang cocok dengan filter SNP, kategori, atau kata kunci pencarian Anda.'}
                </div>
            ` : `
                <div class="ks-mv54-finding-stack">
                    ${filtered.map(r => {
                        const sm = KS_LAPDOK_STATUS[r.status] || KS_LAPDOK_STATUS.final;
                        const ico = typeof EduFileVault !== 'undefined' ? EduFileVault.getFileIcon(r.file?.ext) : '📄';
                        const sz = ldFormatBytes(r.file?.size);
                        return `
                            <article class="ks-ld66-rep-card st-${sm.code}">
                                <div class="ks-pk49-card-head" style="margin-bottom:8px;">
                                    <div style="display:flex; gap:12px; align-items:flex-start; flex:1; min-width:250px;">
                                        <span class="ks-ld66-file-ico">${ico}</span>
                                        <div style="flex:1; min-width:0;">
                                            <div class="ks-gtk-name-row">
                                                <span class="ks-ld66-st-pill ${sm.cls}">${sm.ico} ${sm.label}</span>
                                                <span class="ks-group-chip">${ldEsc(r.kategori)}</span>
                                                ${(r.snpTags || []).map(tag => `<span class="ks-ld66-tag-mini">${ldEsc(tag)}</span>`).join('')}
                                            </div>
                                            <h4 style="margin:6px 0 3px; font-size:0.99rem; color:#0f172a;">${ldEsc(r.judul)}</h4>
                                            <div class="ks-gtk-subline">
                                                <span>📎 <strong>${ldEsc(r.file?.name || '-')}</strong> (${(r.file?.ext || '').toUpperCase()} • ${ldEsc(sz)})</span>
                                                <span>• 📅 ${ldEsc(ldFormatTanggal(r.tanggal))}</span>
                                                ${r.periode ? `<span>• Periode: ${ldEsc(r.periode)}</span>` : ''}
                                                ${r.penyusun ? `<span>• Penyusun: ${ldEsc(r.penyusun)}</span>` : ''}
                                            </div>
                                            ${r.ringkasan ? `<p class="ks-sp55-note" style="margin-top:6px; margin-bottom:0;">${ldEsc(r.ringkasan)}</p>` : ''}
                                            ${r.status === 'diserahkan' && (r.tujuanSerah || r.tanggalSerah) ? `
                                                <div class="siswa-cell-sub" style="color:#0369a1; font-weight:700; margin-top:5px;">
                                                    📤 Diserahkan ke: ${ldEsc(r.tujuanSerah || 'Dinas / Pengawas')}${r.tanggalSerah ? ' pada ' + ldEsc(ldFormatTanggal(r.tanggalSerah)) : ''}
                                                </div>
                                            ` : ''}
                                        </div>
                                    </div>
                                </div>

                                <div class="ks-gtk-card-foot" style="margin-top:8px;">
                                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                        ${r.file?.fileId ? `
                                            <button type="button" class="ks-btn-primary" style="padding:6px 12px; font-size:0.78rem;"
                                                onclick="EduDocViewer.openModal('${ldEsc(r.file.fileId)}', '${ldEsc(r.judul)}')">
                                                👁️ Baca Laporan
                                            </button>
                                            <button type="button" class="btn-sm btn-soft-neutral"
                                                onclick="EduFileVault.downloadFile('${ldEsc(r.file.fileId)}', '${ldEsc(r.file.name || '')}')">
                                                ⬇️ Unduh
                                            </button>
                                        ` : ''}
                                    </div>

                                    <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
                                        ${r.status !== 'diserahkan' ? `
                                            <button type="button" class="btn-sm btn-soft-success"
                                                onclick="ksLapdokTandaiDiserahkan('${ldEsc(r.id)}')">
                                                📤 Tandai Diserahkan
                                            </button>
                                        ` : ''}
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="ksLapdokBukaModalLaporan('${ldEsc(r.id)}')">✏️ Edit</button>
                                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Laporan"
                                            onclick="ksLapdokHapusLaporan('${ldEsc(r.id)}')">🗑️</button>
                                    </div>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>

        <!-- LEMBAR CETAK INDEKS LAPORAN RESMI (HEMAT TINTA) -->
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>DAFTAR INDEKS LAPORAN RESMI SEKOLAH — TAHUN ${ldEsc(store.activeYear)}</h1>
            <h2>${ldEsc(ctx.school.nama)} (NPSN: ${ldEsc(ctx.school.npsn)})</h2>
            <p>Total Laporan Tercatat: ${filtered.length} • Dicetak pada ${ldEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th style="width:76px;">Tanggal</th>
                        <th>Judul Laporan & Kategori</th>
                        <th style="width:85px;" class="col-center">Tag 8 SNP</th>
                        <th style="width:110px;">Penyusun</th>
                        <th style="width:125px;">Status / Serah Terima</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.length === 0 ? `<tr><td colspan="6" class="col-center">Belum ada laporan tercatat.</td></tr>` : filtered.map((r, i) => `
                        <tr>
                            <td class="col-center">${i + 1}</td>
                            <td>${ldEsc(ldFormatTanggal(r.tanggal))}</td>
                            <td>
                                <strong>${ldEsc(r.judul)}</strong><br>
                                <small>${ldEsc(r.kategori)}${r.periode ? ' • ' + ldEsc(r.periode) : ''}</small>
                            </td>
                            <td class="col-center"><small>${ldEsc((r.snpTags || []).join(', ') || '-')}</small></td>
                            <td><small>${ldEsc(r.penyusun || '-')}</small></td>
                            <td>
                                <strong>${ldEsc((KS_LAPDOK_STATUS[r.status] || KS_LAPDOK_STATUS.final).label)}</strong>
                                ${r.tujuanSerah ? `<br><small>${ldEsc(r.tujuanSerah)}</small>` : ''}
                            </td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Mengetahui,<br>Kepala ${ldEsc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${ldEsc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 5. SUB-TAB 3: RADAR ARSIP LINTAS MODUL (ZERO DOUBLE-UPLOAD)
// =========================================================
function ksLapdokBuildTabLintasHTML(sess, ctx, crossFiles) {
    const st = window._ksLapdokState;

    const modulCounts = new Map();
    crossFiles.forEach(it => modulCounts.set(it.modul, (modulCounts.get(it.modul) || 0) + 1));
    const modulNames = Array.from(modulCounts.keys()).sort();

    const q = (st.crossSearch || '').trim().toLowerCase();
    const filtered = crossFiles.filter(it => {
        if (st.crossFilterModul !== 'all' && it.modul !== st.crossFilterModul) return false;
        if (st.crossFilterTipe !== 'all' && it.tipe !== st.crossFilterTipe) return false;
        if (q) {
            const hay = `${it.judul} ${it.subInfo} ${it.modul} ${it.pengunggah} ${it.file?.name || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const cntFoto = crossFiles.filter(x => x.tipe === 'foto').length;
    const cntDok = crossFiles.length - cntFoto;

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📡 Radar Arsip Lintas Modul Sekolah (${filtered.length} Berkas)</h3>
                        <span class="ks-active-pill">✓ Indeks Otomatis Tanpa Unggah Ganda</span>
                    </div>
                    <p>Seluruh foto bukti & dokumen yang sudah Anda atau guru unggah di <strong>Program Kerja, Rapat, Kurikulum, Sarpras, Keuangan, Monev, dan Persuratan</strong> langsung dapat dicari dan dibuka dari sini.</p>
                </div>
            </div>

            <!-- Chip Filter Modul Sumber -->
            ${modulNames.length > 0 ? `
                <div class="ks-sr62-odner-chips" style="margin-bottom:12px;">
                    <button type="button" class="ks-sr62-odner-chip ${st.crossFilterModul === 'all' ? 'active' : ''}"
                        onclick="ksLapdokSetFilter('crossFilterModul', 'all')">
                        🗂️ Semua Modul <strong>(${crossFiles.length})</strong>
                    </button>
                    ${modulNames.map(mName => `
                        <button type="button" class="ks-sr62-odner-chip ${st.crossFilterModul === mName ? 'active' : ''}"
                            onclick="ksLapdokSetFilter('crossFilterModul', '${ldEsc(mName)}')">
                            📌 ${ldEsc(mName)} <strong>(${modulCounts.get(mName)})</strong>
                        </button>
                    `).join('')}
                </div>
            ` : ''}

            <div class="ks-gtk-filter-row" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-ld66-csearch"
                    placeholder="🔍 Cari nama berkas, judul bukti, modul asal, atau nama pengunggah..."
                    value="${ldEsc(st.crossSearch)}"
                    oninput="ksLapdokSetFilter('crossSearch', this.value)">

                <select class="form-control ks-gtk-sel" style="max-width:205px;" onchange="ksLapdokSetFilter('crossFilterTipe', this.value)">
                    <option value="all" ${st.crossFilterTipe === 'all' ? 'selected' : ''}>Semua Jenis (${crossFiles.length})</option>
                    <option value="foto" ${st.crossFilterTipe === 'foto' ? 'selected' : ''}>📷 Foto Dokumentasi (${cntFoto})</option>
                    <option value="dokumen" ${st.crossFilterTipe === 'dokumen' ? 'selected' : ''}>📄 Dokumen PDF/Word/Excel (${cntDok})</option>
                </select>
            </div>

            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:28px;">
                    ${crossFiles.length === 0
                        ? 'Belum ada foto atau dokumen yang diunggah pada modul-modul lain. Setiap unggahan bukti di Program Kerja, Rapat, Sarpras, Keuangan, Kurikulum, Monev, atau Persuratan akan otomatis terindeks di sini.'
                        : 'Tidak ada berkas lintas modul yang cocok dengan filter pencarian Anda.'}
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:140px;">Modul Sumber</th>
                                <th style="min-width:230px;">Judul & Nama File</th>
                                <th style="width:90px;" class="col-center">Format</th>
                                <th style="width:105px;">Tanggal</th>
                                <th style="width:130px;">Pengunggah</th>
                                <th style="width:165px;" class="col-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filtered.map(it => {
                                const ico = typeof EduFileVault !== 'undefined' ? EduFileVault.getFileIcon(it.ext) : '📄';
                                return `
                                    <tr>
                                        <td>
                                            <span class="ks-group-chip">${ldEsc(it.modul)}</span>
                                        </td>
                                        <td>
                                            <strong>${ico} ${ldEsc(it.judul)}</strong>
                                            <div class="siswa-cell-sub">${ldEsc(it.subInfo)}${it.subInfo ? ' • ' : ''}${ldEsc(it.file?.name || '')}</div>
                                        </td>
                                        <td class="col-center">
                                            <span class="ks-ld66-tag-mini">${(it.ext || 'FILE').toUpperCase()}</span>
                                            <div class="siswa-cell-sub">${ldEsc(ldFormatBytes(it.file?.size))}</div>
                                        </td>
                                        <td><small>${ldEsc(ldFormatTanggal(it.tanggal))}</small></td>
                                        <td><small>${ldEsc(it.pengunggah)}</small></td>
                                        <td class="col-center">
                                            <div style="display:inline-flex; gap:4px; flex-wrap:wrap; justify-content:center;">
                                                <button type="button" class="btn-sm btn-soft-primary"
                                                    onclick="EduDocViewer.openModal('${ldEsc(it.file.fileId)}', '${ldEsc(it.judul)} (${ldEsc(it.modul)})')">
                                                    👁️ Buka
                                                </button>
                                                <button type="button" class="btn-sm btn-soft-neutral"
                                                    onclick="EduFileVault.downloadFile('${ldEsc(it.file.fileId)}', '${ldEsc(it.file.name || '')}')">
                                                    ⬇️
                                                </button>
                                                <button type="button" class="btn-sm btn-soft-neutral" title="Buka Modul Asal"
                                                    onclick="ksNavigate('${ldEsc(it.route)}')">
                                                    ↗️
                                                </button>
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
    `;
}

// =========================================================
// 6. MODAL UNGGAH / EDIT LAPORAN RESMI + STATUS SERAH TERIMA
// =========================================================
function ksLapdokTutupModal() {
    window._ksLapdokState.pendingReportFile = null;
    const root = document.getElementById('ks-lapdok-modal-root');
    if (root) root.innerHTML = '';
}
window.ksLapdokTutupModal = ksLapdokTutupModal;

function ksLapdokPickReportFile(file) {
    if (!file || typeof EduFileVault === 'undefined') return;
    const check = EduFileVault.validateFile(file, ['pdf', 'docx', 'xlsx', 'xls', 'jpg', 'jpeg', 'png']);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    window._ksLapdokState.pendingReportFile = file;
    const lbl = document.getElementById('ld66-rep-file-lbl');
    if (lbl) lbl.innerHTML = `<strong>✓ Siap diunggah:</strong> ${ldEsc(file.name)} (${EduFileVault.formatSize(file.size)})`;
}

function ksLapdokToggleSerahFields(val) {
    const box = document.getElementById('ld66-serah-box');
    if (box) box.style.display = val === 'diserahkan' ? 'grid' : 'none';
}

function ksLapdokBukaModalLaporan(editId = '') {
    if (!window._ksLapdokLastCtx) return;
    const { sess, ctx } = window._ksLapdokLastCtx;
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const yr = store.years[store.activeYear];
    const cur = editId ? (yr.reports || []).find(r => r.id === editId) : null;
    window._ksLapdokState.pendingReportFile = null;

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };
    const selectedSnp = new Set(cur?.snpTags || ['PGL']);
    const curStatus = cur?.status || 'final';

    const root = document.getElementById('ks-lapdok-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksLapdokTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 650px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">BRANKAS LAPORAN RESMI • ${ldEsc(store.activeYear)}</span>
                        <h3>${cur ? '✏️ Edit Metadata / File Laporan' : '⬆️ Unggah Laporan Resmi Sekolah'}</h3>
                        <p>Lengkapi tag 8 SNP agar dokumen langsung terindeks untuk kebutuhan pengawas & akreditasi.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksLapdokTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksLapdokSimpanLaporan(event, '${ldEsc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="ld66-r-judul">Judul Laporan Resmi *</label>
                            <input type="text" id="ld66-r-judul" class="form-control" required autofocus
                                placeholder="Contoh: Laporan Hari Belajar Guru (HBG) Bulan Oktober 2026"
                                value="${ldEsc(cur?.judul || '')}">
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="ld66-r-kat">Kategori Laporan *</label>
                                <select id="ld66-r-kat" class="form-control" required>
                                    ${KS_LAPDOK_KATEGORI.map(k => `<option value="${ldEsc(k)}" ${(cur?.kategori || KS_LAPDOK_KATEGORI[0]) === k ? 'selected' : ''}>${ldEsc(k)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="ld66-r-per">Periode / Bulan / Semester</label>
                                <input type="text" id="ld66-r-per" class="form-control"
                                    placeholder="Contoh: Semester Ganjil 2026/2027"
                                    value="${ldEsc(cur?.periode || '')}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="ld66-r-tgl">Tanggal Laporan *</label>
                                <input type="date" id="ld66-r-tgl" class="form-control" value="${ldEsc(cur?.tanggal || ldTodayStr())}" required>
                            </div>
                            <div class="form-group">
                                <label for="ld66-r-penyusun">Penyusun / Penanggung Jawab</label>
                                <input type="text" id="ld66-r-penyusun" class="form-control" value="${ldEsc(cur?.penyusun || syncedKepsek.nama)}">
                            </div>
                            <div class="form-group">
                                <label for="ld66-r-st">Status Laporan *</label>
                                <select id="ld66-r-st" class="form-control" onchange="ksLapdokToggleSerahFields(this.value)" required>
                                    ${Object.values(KS_LAPDOK_STATUS).map(sm => `<option value="${sm.code}" ${curStatus === sm.code ? 'selected' : ''}>${sm.ico} ${sm.label}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div id="ld66-serah-box" class="ks-pf-grid-2" style="display:${curStatus === 'diserahkan' ? 'grid' : 'none'};">
                            <div class="form-group">
                                <label for="ld66-r-tujuan">Diserahkan Kepada (Instansi / Pengawas)</label>
                                <input type="text" id="ld66-r-tujuan" class="form-control" placeholder="Korwil Kec. Utan / Dinas Dikbud" value="${ldEsc(cur?.tujuanSerah || '')}">
                            </div>
                            <div class="form-group">
                                <label for="ld66-r-tglserah">Tanggal Penyerahan</label>
                                <input type="date" id="ld66-r-tglserah" class="form-control" value="${ldEsc(cur?.tanggalSerah || ldTodayStr())}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label>Tag Standar Nasional Pendidikan (8 SNP / Akreditasi)</label>
                            <div class="ks-ld66-snp-pick-grid">
                                ${KS_LAPDOK_8SNP.map(s => `
                                    <label class="ks-ld66-snp-check">
                                        <input type="checkbox" name="ld66_snp" value="${s.code}" ${selectedSnp.has(s.code) ? 'checked' : ''}>
                                        <span><strong>${s.code}</strong> — ${ldEsc(s.label.replace(/^Standar\s+/, ''))}</span>
                                    </label>
                                `).join('')}
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="ld66-r-ringkas">Ringkasan Isi Laporan (Opsional)</label>
                            <textarea id="ld66-r-ringkas" class="form-control" rows="2" placeholder="Catatan singkat isi laporan atau lampiran...">${ldEsc(cur?.ringkasan || '')}</textarea>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label>Berkas Laporan (<strong>PDF, Word .DOCX, Excel .XLSX/.XLS, atau JPG/PNG</strong> — maks 25 MB) ${cur ? '' : '*'}</label>
                            <div class="ks-kur-dropzone"
                                onclick="document.getElementById('ld66-rep-file-in').click()"
                                ondragover="event.preventDefault(); this.classList.add('is-drag');"
                                ondragleave="this.classList.remove('is-drag');"
                                ondrop="event.preventDefault(); this.classList.remove('is-drag'); if(event.dataTransfer.files[0]) ksLapdokPickReportFile(event.dataTransfer.files[0]);">
                                <input type="file" id="ld66-rep-file-in" accept=".pdf,.docx,.xlsx,.xls,.jpg,.jpeg,.png" style="display:none;"
                                    onchange="ksLapdokPickReportFile(this.files[0])">
                                <div class="ks-kur-dz-ico">📕 📘 📗</div>
                                <div id="ld66-rep-file-lbl" class="ks-kur-dz-text">
                                    ${cur?.file?.name
                                        ? `📎 Tersimpan: <strong>${ldEsc(cur.file.name)}</strong> (klik untuk mengganti file)`
                                        : '<strong>Klik atau seret file laporan</strong> ke area ini'}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksLapdokTutupModal()">Batal</button>
                        <button type="submit" id="btn-ld66-rep-save" class="btn btn-primary">💾 Simpan ke Brankas Laporan</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

async function ksLapdokSimpanLaporan(event, editId) {
    event.preventDefault();
    if (!window._ksLapdokLastCtx) return;
    const { sess, ctx } = window._ksLapdokLastCtx;
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const yr = store.years[store.activeYear];

    const idx = editId ? yr.reports.findIndex(r => r.id === editId) : -1;
    const existing = idx !== -1 ? yr.reports[idx] : null;

    if (!existing && !window._ksLapdokState.pendingReportFile) {
        if (typeof showToast === 'function') showToast('Pilih file laporan (PDF/Word/Excel) terlebih dahulu.', 'warning');
        return;
    }

    const btn = document.getElementById('btn-ld66-rep-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

    try {
        let fileMeta = existing?.file || null;
        if (window._ksLapdokState.pendingReportFile && typeof EduFileVault !== 'undefined') {
            const oldId = fileMeta?.fileId || '';
            fileMeta = await EduFileVault.saveFile(window._ksLapdokState.pendingReportFile, {
                schoolId: ctx.school.id,
                category: 'laporan_resmi'
            });
            if (oldId && oldId !== fileMeta.fileId) EduFileVault.deleteFile(oldId).catch(() => {});
        }

        const snpTags = Array.from(document.querySelectorAll('input[name="ld66_snp"]:checked')).map(el => el.value);
        const statusVal = document.getElementById('ld66-r-st')?.value || 'final';

        const payload = {
            id:           existing?.id || ('lap_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
            judul:        (document.getElementById('ld66-r-judul')?.value || '').trim(),
            kategori:     document.getElementById('ld66-r-kat')?.value || KS_LAPDOK_KATEGORI[0],
            periode:      (document.getElementById('ld66-r-per')?.value || '').trim(),
            tanggal:      document.getElementById('ld66-r-tgl')?.value || ldTodayStr(),
            penyusun:     (document.getElementById('ld66-r-penyusun')?.value || '').trim(),
            status:       statusVal,
            tujuanSerah:  statusVal === 'diserahkan' ? (document.getElementById('ld66-r-tujuan')?.value || '').trim() : '',
            tanggalSerah: statusVal === 'diserahkan' ? (document.getElementById('ld66-r-tglserah')?.value || ldTodayStr()) : '',
            snpTags,
            ringkasan:    (document.getElementById('ld66-r-ringkas')?.value || '').trim(),
            file:         fileMeta,
            locked:       statusVal !== 'draf',
            updatedAt:    new Date().toISOString()
        };

        if (idx !== -1) yr.reports[idx] = payload;
        else yr.reports.unshift(payload);

        ksLapdokSaveSchoolStore(ctx.school.id, store);
        ksLapdokTutupModal();

        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Unggah Laporan Resmi', 'Portal Kepala Sekolah', `${payload.judul} (${payload.kategori})`, sess);
        }
        if (typeof showToast === 'function') showToast(`📂 Laporan "${payload.judul}" tersimpan di Brankas Resmi.`, 'success');
        ksLapdokRefreshUI();
    } catch (err) {
        console.error('[Tahap 66 - Simpan Laporan]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan berkas laporan.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan ke Brankas Laporan'; }
    }
}

function ksLapdokTandaiDiserahkan(repId) {
    if (!window._ksLapdokLastCtx) return;
    const tujuan = prompt('Diserahkan kepada instansi / pejabat mana? (contoh: Pengawas SD / Korwil Kec. Utan / Dinas Dikbud)', 'Korwil / Pengawas Sekolah');
    if (tujuan === null) return;

    const { ctx } = window._ksLapdokLastCtx;
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const yr = store.years[store.activeYear];
    const r = (yr.reports || []).find(x => x.id === repId);
    if (!r) return;

    r.status = 'diserahkan';
    r.tujuanSerah = tujuan.trim() || 'Dinas / Pengawas';
    r.tanggalSerah = ldTodayStr();
    r.locked = true;
    r.updatedAt = new Date().toISOString();
    ksLapdokSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') showToast(`📤 Laporan "${r.judul}" ditandai Sudah Diserahkan.`, 'success');
    ksLapdokRefreshUI();
}

function ksLapdokHapusLaporan(repId) {
    if (!window._ksLapdokLastCtx) return;
    if (!confirm('Hapus laporan ini beserta filenya dari Brankas Laporan?')) return;
    const { ctx } = window._ksLapdokLastCtx;
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const yr = store.years[store.activeYear];
    const target = (yr.reports || []).find(r => r.id === repId);
    yr.reports = (yr.reports || []).filter(r => r.id !== repId);
    ksLapdokSaveSchoolStore(ctx.school.id, store);

    if (target?.file?.fileId && typeof EduFileVault !== 'undefined') {
        EduFileVault.deleteFile(target.file.fileId).catch(() => {});
    }
    if (typeof showToast === 'function') showToast('Laporan dihapus dari brankas.', 'info');
    ksLapdokRefreshUI();
}

// =========================================================
// 7. NAVIGASI, FILTER, LINK SETOR & REGISTRASI ROUTER
// =========================================================
function ksLapdokSwitchTab(tabId) {
    window._ksLapdokState.activeTab = tabId;
    ksLapdokRefreshUI();
}
window.ksLapdokSwitchTab = ksLapdokSwitchTab;

function ksLapdokSwitchYear(yearStr) {
    if (!window._ksLapdokLastCtx) return;
    const { ctx } = window._ksLapdokLastCtx;
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const clean = String(yearStr || '').replace(/\D/g, '').slice(0, 4);
    if (!clean) return;
    if (!store.years[clean]) store.years[clean] = ksLapdokEmptyYearBucket(clean);
    store.activeYear = clean;
    ksLapdokSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') showToast(`📆 Beralih ke Arsip Laporan & Dokumentasi Tahun ${clean}.`, 'info');
    ksLapdokRefreshUI();
}

function ksLapdokTambahTahunBaru() {
    const val = prompt('Masukkan Tahun Arsip baru (4 digit, contoh: 2027):', String(new Date().getFullYear() + 1));
    if (!val) return;
    const clean = val.replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) {
        if (typeof showToast === 'function') showToast('Masukkan tahun 4 digit yang valid.', 'warning');
        return;
    }
    ksLapdokSwitchYear(clean);
}

function ksLapdokSalinLink(encUrl) {
    const url = decodeURIComponent(encUrl || '');
    const done = () => {
        if (typeof showToast === 'function') showToast('📋 Link Setoran Dokumentasi Guru berhasil disalin!', 'success');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(() => prompt('Salin link setor dokumentasi:', url));
    } else {
        prompt('Salin link setor dokumentasi:', url);
    }
}

function ksLapdokBukaPortalSetor() {
    if (!window._ksLapdokLastCtx) return;
    const { ctx } = window._ksLapdokLastCtx;
    const route = `/setor-dokumentasi/${ksLapdokBuildSetorToken(ctx.school.id)}`;
    if (typeof window.ksLapdok67HandleExternalRoute !== 'function') {
        if (typeof showToast === 'function') {
            showToast(`🔗 Tautan #${route} sudah siap & akan aktif penuh setelah Tahap 67 dipasang.`, 'info');
        }
        return;
    }
    if (typeof navigateTo === 'function') navigateTo(route);
    else window.location.hash = '#' + route;
}

function ksLapdokSetFilter(key, val) {
    window._ksLapdokState[key] = val;
    ksLapdokRefreshUI();
    if (key === 'repSearch' || key === 'crossSearch') {
        const cls = key === 'repSearch' ? '.ks-ld66-rsearch' : '.ks-ld66-csearch';
        const inp = document.querySelector(cls);
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksLapdokRefreshUI() {
    const root = document.getElementById('ks-lapdok-root');
    if (!root || !window._ksLapdokLastCtx) return;
    const { sess, ctx } = window._ksLapdokLastCtx;
    root.innerHTML = ksLapdokBuildFullHTML(sess, ctx);
}
window.ksLapdokRefreshUI = ksLapdokRefreshUI;

function ksLapdokRenderPage(sess, ctx) {
    window._ksLapdokLastCtx = { sess, ctx };
    return `<div id="ks-lapdok-root">${ksLapdokBuildFullHTML(sess, ctx)}</div>`;
}

// Daftarkan semua alias rute Laporan & Dokumentasi agar indikator sidebar otomatis menyala hijau
window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};
window.KEPSEK_PAGE_RENDERERS['/kepsek/laporan-dokumentasi'] = ksLapdokRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/laporan'] = ksLapdokRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/dokumentasi'] = ksLapdokRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/laporan-dan-dokumentasi'] = ksLapdokRenderPage;