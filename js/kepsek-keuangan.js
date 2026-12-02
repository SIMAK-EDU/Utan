/* =========================================================
   TAHAP 58: HALAMAN KEUANGAN DAN ANGGARAN (PORTAL KEPSEK)
   - PENYIMPANAN MULTI-TAHUN ANGGARAN & MESIN AGREGASI KAS
   - SUB-TAB 1: MONITORING PEMBIAYAAN (GRAFIK SVG PAGU VS REALISASI,
                OVER-BUDGET ALERT, NO-RECEIPT GUARD & RADAR SARPRAS)
   - SUB-TAB 5: PEMBATASAN AKSES BENDAHARA, TIM BOS & KOMITE (PIN),
                GENERATOR LINK PORTAL & LOG AUDIT KEUANGAN
   ========================================================= */

const KS_KEU_DB_KEY = 'kepsek_keuangan_v1';

const KS_KEU_SUMBER_DANA = [
    { code: 'BOS_REG',  label: 'BOS Reguler',        short: 'BOS Reguler', color: '#059669' },
    { code: 'BOS_KIN',  label: 'BOS Kinerja',        short: 'BOS Kinerja', color: '#0284c7' },
    { code: 'APBD_DAK', label: 'APBD / DAK Dinas',   short: 'APBD / DAK',  color: '#7c3aed' },
    { code: 'KOMITE',   label: 'Komite / Hibah',     short: 'Komite/Hibah',color: '#d97706' },
    { code: 'LAINNYA',  label: 'Sumber Sah Lainnya', short: 'Lainnya',     color: '#64748b' }
];
window.KS_KEU_SUMBER_DANA = KS_KEU_SUMBER_DANA;

const KS_KEU_KOMPONEN_BOSP = [
    { code: 'PPDB',     label: 'Penerimaan Peserta Didik Baru (PPDB)',              short: 'PPDB',           tag: 'umum' },
    { code: 'PERPUS',   label: 'Pengembangan Perpustakaan & Layanan Pojok Baca',    short: 'Perpustakaan',   tag: 'buku' },
    { code: 'PEMB',     label: 'Pelaksanaan Kegiatan Pembelajaran & Ekstrakurikuler', short: 'Pembelajaran', tag: 'umum' },
    { code: 'ASESMEN',  label: 'Pelaksanaan Asesmen & Evaluasi Pembelajaran',       short: 'Asesmen',        tag: 'umum' },
    { code: 'ADM',      label: 'Pelaksanaan Administrasi Kegiatan Sekolah',         short: 'Administrasi',   tag: 'umum' },
    { code: 'PTK',      label: 'Pengembangan Profesi Guru & Tendik (HBG/Diklat)',   short: 'Profesi PTK',    tag: 'umum' },
    { code: 'DAYA',     label: 'Langganan Daya dan Jasa (Listrik, Air, Internet)',  short: 'Daya & Jasa',    tag: 'umum' },
    { code: 'SARPRAS',  label: 'Pemeliharaan Sarana & Prasarana Sekolah',           short: 'Pemeliharaan',   tag: 'sarpras' },
    { code: 'MULTIMED', label: 'Penyediaan Alat Multimedia Pembelajaran',           short: 'Multimedia',     tag: 'sarpras' },
    { code: 'HONOR',    label: 'Pembayaran Honor Guru / Tenaga Non-ASN',            short: 'Honor',          tag: 'honor' }
];
window.KS_KEU_KOMPONEN_BOSP = KS_KEU_KOMPONEN_BOSP;

const KS_KEU_TRIWULAN = [
    { code: 'TW1', label: 'Triwulan I (Jan–Mar) • Tahap I',  short: 'TW I',  tahap: 'Tahap I' },
    { code: 'TW2', label: 'Triwulan II (Apr–Jun) • Tahap I', short: 'TW II', tahap: 'Tahap I' },
    { code: 'TW3', label: 'Triwulan III (Jul–Sep) • Tahap II', short: 'TW III', tahap: 'Tahap II' },
    { code: 'TW4', label: 'Triwulan IV (Okt–Des) • Tahap II', short: 'TW IV', tahap: 'Tahap II' }
];
window.KS_KEU_TRIWULAN = KS_KEU_TRIWULAN;

// Kait modular untuk Tahap 59 (RKAS & Realisasi) dan Tahap 60 (Laporan, Rekap & Portal Bendahara/Komite)
window.KEPSEK_KEU_TAB_RENDERERS = window.KEPSEK_KEU_TAB_RENDERERS || {};

window._ksKeuState = {
    activeTab: 'monitoring', // 'monitoring' | 'rkas' | 'realisasi' | 'laporan' | 'akses'
    editAccess: false,
    auditSearch: '',
    auditFilterRole: 'all'
};
window._ksKeuLastCtx = null;

// =========================================================
// 1. HELPER FORMAT, TOKEN PORTAL & PENYIMPANAN MULTI-TAHUN
// =========================================================
function keuEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
window.keuEsc = keuEsc;

function keuRupiah(num) {
    const n = Math.round(Number(num) || 0);
    const sign = n < 0 ? '-' : '';
    return `${sign}Rp ${Math.abs(n).toLocaleString('id-ID')}`;
}
window.keuRupiah = keuRupiah;

function keuShortRp(num) {
    const n = Number(num) || 0;
    const abs = Math.abs(n);
    if (abs >= 1e9) return `${(n / 1e9).toFixed(1).replace('.', ',')} M`;
    if (abs >= 1e6) return `${(n / 1e6).toFixed(1).replace('.', ',')} Jt`;
    if (abs >= 1e3) return `${Math.round(n / 1e3)} Rb`;
    return String(Math.round(n));
}
window.keuShortRp = keuShortRp;

function keuFormatWaktu(isoStr) {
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
window.keuFormatWaktu = keuFormatWaktu;

function keuFormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    return dateStr;
}
window.keuFormatTanggal = keuFormatTanggal;

function keuHashStr(str = '') {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

function ksKeuBuildPortalToken(schoolId, kind = 'bendahara') {
    const clean = String(schoolId || 'sch').replace(/[^a-zA-Z0-9]/g, '').slice(-8).toLowerCase() || 'sch';
    const sig = keuHashStr(`keu_${kind}_${schoolId || 'default'}`);
    return `${clean}-${sig}`;
}
window.ksKeuBuildPortalToken = ksKeuBuildPortalToken;

function ksKeuBuildPortalUrl(schoolId, kind = 'bendahara') {
    const base = window.location.href.split('#')[0];
    const token = ksKeuBuildPortalToken(schoolId, kind);
    const route = kind === 'transparansi' ? '/transparansi-dana/' : '/bendahara-keuangan/';
    return `${base}#${route}${token}`;
}
window.ksKeuBuildPortalUrl = ksKeuBuildPortalUrl;

function ksKeuReadAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(KS_KEU_DB_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + KS_KEU_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function ksKeuWriteAll(mapObj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(KS_KEU_DB_KEY, mapObj);
        } else {
            localStorage.setItem('edusmart_' + KS_KEU_DB_KEY, JSON.stringify(mapObj));
        }
    } catch (e) {
        console.error('[Tahap 58 - Simpan Keuangan]', e);
    }
}

function ksKeuEmptyYearBucket(tahun) {
    return {
        tahun: String(tahun),
        paguSumber: {
            BOS_REG: 0,
            BOS_KIN: 0,
            APBD_DAK: 0,
            KOMITE: 0,
            LAINNYA: 0
        },
        paguLocked: false,
        paguUpdatedAt: '',
        rkasItems: [],     // Tahap 59: { id, sumberDana, komponen, triwulan, namaKegiatan, programId, programNama, volume, satuan, hargaSatuan, pagu, status, locked, createdBy, createdRole, approvedBy, approvedAt, catatan }
        realizations: [],  // Tahap 59: { id, tanggal, nomorBukti, triwulan, sumberDana, komponen, rkasId, uraian, jumlah, penerima, status, locked, file, fromSarprasKey, createdBy, createdRole, verifiedBy, verifiedAt, catatan }
        documents: [],     // Tahap 59–60: { id, kategori: 'rkas'|'perencanaan'|'realisasi'|'laporan'|'rekap', judul, periode, keterangan, file, status, uploadedBy, uploadedRole, uploadedAt }
        reportNotes: {
            ringkasanLaporan: '',
            kendalaDana: '',
            saranBendahara: '',
            updatedAt: ''
        }
    };
}
window.ksKeuEmptyYearBucket = ksKeuEmptyYearBucket;

function ksKeuGetSchoolStore(schoolId) {
    const all = ksKeuReadAll();
    const cur = (schoolId && all[schoolId]) ? all[schoolId] : {};
    const curYear = String(cur.activeYear || new Date().getFullYear());

    const years = (cur.years && typeof cur.years === 'object') ? { ...cur.years } : {};
    if (!years[curYear]) {
        years[curYear] = ksKeuEmptyYearBucket(curYear);
    } else {
        const base = ksKeuEmptyYearBucket(curYear);
        years[curYear] = {
            ...base,
            ...years[curYear],
            paguSumber: { ...base.paguSumber, ...(years[curYear].paguSumber || {}) },
            reportNotes: { ...base.reportNotes, ...(years[curYear].reportNotes || {}) },
            rkasItems: Array.isArray(years[curYear].rkasItems) ? years[curYear].rkasItems : [],
            realizations: Array.isArray(years[curYear].realizations) ? years[curYear].realizations : [],
            documents: Array.isArray(years[curYear].documents) ? years[curYear].documents : []
        };
    }

    return {
        activeYear: curYear,
        access: {
            bendaharaUserId: '',
            bendaharaNama: '',
            bendaharaNip: '',
            bendaharaPin: '202601',
            bendaharaEnabled: true,
            timBosUserId: '',
            timBosNama: '',
            timBosPin: '',
            timBosEnabled: false,
            transparansiEnabled: true,
            transparansiPin: '',
            batasHonorPct: 20,
            batasSarprasMinPct: 10,
            configured: false,
            updatedAt: '',
            ...(cur.access || {})
        },
        years,
        auditLogs: Array.isArray(cur.auditLogs) ? cur.auditLogs : []
    };
}
window.ksKeuGetSchoolStore = ksKeuGetSchoolStore;

function ksKeuSaveSchoolStore(schoolId, store) {
    if (!schoolId) return;
    const all = ksKeuReadAll();
    all[schoolId] = store;
    ksKeuWriteAll(all);
}
window.ksKeuSaveSchoolStore = ksKeuSaveSchoolStore;

function ksKeuLogAudit(schoolId, actorName, actorRole, action, detail = '') {
    if (!schoolId) return;
    const store = ksKeuGetSchoolStore(schoolId);
    store.auditLogs.unshift({
        id: 'aud_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        timestamp: new Date().toISOString(),
        actorName: actorName || 'Kepala Sekolah',
        actorRole: actorRole || 'Kepala Sekolah',
        action: action || 'Aktivitas Keuangan',
        detail: String(detail || '')
    });
    if (store.auditLogs.length > 250) store.auditLogs = store.auditLogs.slice(0, 250);
    ksKeuSaveSchoolStore(schoolId, store);
}
window.ksKeuLogAudit = ksKeuLogAudit;

function ksKeuGetSumberMeta(code) {
    return KS_KEU_SUMBER_DANA.find(s => s.code === code || s.label === code) || KS_KEU_SUMBER_DANA[0];
}
window.ksKeuGetSumberMeta = ksKeuGetSumberMeta;

function ksKeuGetKomponenMeta(code) {
    return KS_KEU_KOMPONEN_BOSP.find(k => k.code === code || k.label === code) || KS_KEU_KOMPONEN_BOSP[4];
}
window.ksKeuGetKomponenMeta = ksKeuGetKomponenMeta;

function ksKeuMapSarprasDanaToCode(label = '') {
    const s = String(label || '').toLowerCase();
    if (s.includes('kinerja')) return 'BOS_KIN';
    if (s.includes('bos')) return 'BOS_REG';
    if (s.includes('dak') || s.includes('apbd') || s.includes('dinas')) return 'APBD_DAK';
    if (s.includes('komite') || s.includes('hibah')) return 'KOMITE';
    return 'LAINNYA';
}
window.ksKeuMapSarprasDanaToCode = ksKeuMapSarprasDanaToCode;

// =========================================================
// 2. MESIN AGREGASI KAS, OVER-BUDGET, NO-RECEIPT & RADAR SARPRAS
//    (DIEKSPOR UNTUK TAHAP 58, 59 & 60)
// =========================================================
function ksKeuCollectSarprasRadar(schoolId, realizations = []) {
    const importedKeys = new Set((realizations || []).map(r => r.fromSarprasKey).filter(Boolean));
    const items = [];

    if (typeof ksSarprasGetSchoolStore !== 'function') return items;
    const spStore = ksSarprasGetSchoolStore(schoolId);

    // 1. Pengadaan Barang yang disetujui / proses beli / diterima dan punya biaya
    (spStore.procurements || []).forEach(p => {
        if (p.status === 'ditolak') return;
        const total = Math.max(1, Number(p.jumlah) || 1) * (Number(p.hargaSatuan) || 0);
        if (total <= 0) return;
        const key = `sarpras_proc_${p.id}`;
        if (importedKeys.has(key)) return;

        items.push({
            key,
            jenis: 'Pengadaan Sarpras',
            judul: `${p.nama} (${p.jumlah} ${p.satuan || 'Unit'}) — ${p.lokasiTujuan}`,
            tanggal: p.tanggal || new Date().toISOString().slice(0, 10),
            jumlah: total,
            sumberCode: ksKeuMapSarprasDanaToCode(p.sumberDana),
            sumberLabel: p.sumberDana || 'BOS Reguler',
            komponenCode: String(p.kategori || '').toLowerCase().includes('elektronik') ? 'MULTIMED' : 'SARPRAS',
            penerima: p.vendor || 'Penyedia / Toko Sarpras',
            statusSarpras: p.status,
            file: p.file || null
        });
    });

    // 2. Pemeliharaan Fasilitas yang punya realisasi atau estimasi biaya
    (spStore.maintenances || []).forEach(m => {
        const biaya = Number(m.biayaRealisasi) > 0 ? Number(m.biayaRealisasi) : Number(m.biayaEstimasi || 0);
        if (biaya <= 0) return;
        const key = `sarpras_maint_${m.id}`;
        if (importedKeys.has(key)) return;

        items.push({
            key,
            jenis: 'Pemeliharaan Sarpras',
            judul: `${m.judul} — ${m.lokasi}`,
            tanggal: m.tanggalSelesai || m.tanggalMulai || new Date().toISOString().slice(0, 10),
            jumlah: biaya,
            sumberCode: ksKeuMapSarprasDanaToCode(m.sumberDana),
            sumberLabel: m.sumberDana || 'BOS Reguler',
            komponenCode: 'SARPRAS',
            penerima: m.pelaksana || 'Teknisi / Pelaksana Perbaikan',
            statusSarpras: m.status,
            file: m.fotoAfter || m.fotoBefore || null
        });
    });

    return items;
}

function ksKeuCollectMetrics(ctx) {
    const schoolId = ctx.school.id;
    const store = ksKeuGetSchoolStore(schoolId);
    const activeYear = store.activeYear;
    const yr = store.years[activeYear] || ksKeuEmptyYearBucket(activeYear);

    const rkasItems = Array.isArray(yr.rkasItems) ? yr.rkasItems : [];
    const realizations = Array.isArray(yr.realizations) ? yr.realizations : [];
    const documents = Array.isArray(yr.documents) ? yr.documents : [];

    // 1. Hitung Total Pagu dari Sumber Dana vs Total Pos RKAS
    const totalPaguSumber = KS_KEU_SUMBER_DANA.reduce((acc, s) => acc + (Number(yr.paguSumber?.[s.code]) || 0), 0);
    const totalRkasDisahkan = rkasItems
        .filter(r => r.status === 'disahkan' || r.locked)
        .reduce((acc, r) => acc + (Number(r.pagu) || 0), 0);
    const totalRkasAll = rkasItems.reduce((acc, r) => acc + (Number(r.pagu) || 0), 0);
    const rkasPendingCount = rkasItems.filter(r => r.status === 'menunggu' && !r.locked).length;

    // Acuan pagu utama: gunakan Pagu Sumber Dana bila diisi, jika 0 gunakan Total RKAS
    const paguAcuan = totalPaguSumber > 0 ? totalPaguSumber : totalRkasAll;

    // 2. Hitung Realisasi (Terverifikasi vs Menunggu vs Tanpa Bukti SPJ)
    const realisasiVerified = realizations
        .filter(t => t.status === 'terverifikasi' || t.locked)
        .reduce((acc, t) => acc + (Number(t.jumlah) || 0), 0);
    const realisasiPending = realizations
        .filter(t => t.status === 'menunggu' && !t.locked)
        .reduce((acc, t) => acc + (Number(t.jumlah) || 0), 0);
    const realisasiTotal = realisasiVerified + realisasiPending;
    const pendingTransCount = realizations.filter(t => t.status === 'menunggu' && !t.locked).length;

    const noReceiptItems = realizations.filter(t => !t.file || !t.file.fileId);
    const spjReadyPct = realizations.length > 0
        ? Math.round(((realizations.length - noReceiptItems.length) / realizations.length) * 100)
        : 100;

    const sisaSaldo = paguAcuan - realisasiTotal;
    const serapanPct = paguAcuan > 0 ? Math.round((realisasiTotal / paguAcuan) * 100) : 0;
    const serapanVerifiedPct = paguAcuan > 0 ? Math.round((realisasiVerified / paguAcuan) * 100) : 0;

    // 3. Rekap per Sumber Dana
    const bySumber = KS_KEU_SUMBER_DANA.map(s => {
        const paguS = Number(yr.paguSumber?.[s.code]) || 0;
        const rkasS = rkasItems.filter(r => r.sumberDana === s.code).reduce((a, b) => a + (Number(b.pagu) || 0), 0);
        const paguEff = paguS > 0 ? paguS : rkasS;
        const realS = realizations.filter(t => t.sumberDana === s.code).reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
        const pct = paguEff > 0 ? Math.round((realS / paguEff) * 100) : 0;
        return {
            ...s,
            pagu: paguEff,
            paguInput: paguS,
            rkas: rkasS,
            realisasi: realS,
            sisa: paguEff - realS,
            pct,
            overBudget: paguEff > 0 && realS > paguEff
        };
    });

    // 4. Rekap per Komponen 8 SNP / BOSP + Deteksi Over-Budget
    const byKomponen = KS_KEU_KOMPONEN_BOSP.map(k => {
        const paguK = rkasItems.filter(r => r.komponen === k.code).reduce((a, b) => a + (Number(b.pagu) || 0), 0);
        const realK = realizations.filter(t => t.komponen === k.code).reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
        const pct = paguK > 0 ? Math.round((realK / paguK) * 100) : (realK > 0 ? 100 : 0);
        const shareOfTotal = realisasiTotal > 0 ? Math.round((realK / realisasiTotal) * 100) : 0;
        return {
            ...k,
            pagu: paguK,
            realisasi: realK,
            sisa: paguK - realK,
            pct,
            shareOfTotal,
            overBudget: (paguK > 0 && realK > paguK) || (paguK === 0 && realK > 0)
        };
    });

    // 5. Rekap per Triwulan (TW I – TW IV)
    const byTriwulan = KS_KEU_TRIWULAN.map(tw => {
        const paguT = rkasItems.filter(r => r.triwulan === tw.code).reduce((a, b) => a + (Number(b.pagu) || 0), 0);
        const realT = realizations.filter(t => t.triwulan === tw.code).reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
        const pct = paguT > 0 ? Math.round((realT / paguT) * 100) : 0;
        return { ...tw, pagu: paguT, realisasi: realT, sisa: paguT - realT, pct };
    });

    // 6. Deteksi Over-Budget per Pos RKAS Spesifik & Komponen
    const overBudgetPos = [];
    rkasItems.forEach(item => {
        const spent = realizations.filter(t => t.rkasId === item.id).reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
        if (spent > (Number(item.pagu) || 0)) {
            overBudgetPos.push({
                id: item.id,
                nama: item.namaKegiatan,
                pagu: Number(item.pagu) || 0,
                realisasi: spent,
                selisih: spent - (Number(item.pagu) || 0)
            });
        }
    });
    const overBudgetKomponen = byKomponen.filter(k => k.overBudget);

    // 7. Pemantau Batas Belanja Strategis (Honor, Pemeliharaan Sarpras, Buku/Perpus)
    const totalHonor = byKomponen.filter(k => k.tag === 'honor').reduce((a, b) => a + b.realisasi, 0);
    const totalSarpras = byKomponen.filter(k => k.tag === 'sarpras').reduce((a, b) => a + b.realisasi, 0);
    const totalBuku = byKomponen.filter(k => k.tag === 'buku').reduce((a, b) => a + b.realisasi, 0);
    const denomRatio = paguAcuan > 0 ? paguAcuan : (realisasiTotal > 0 ? realisasiTotal : 0);
    const honorPct = denomRatio > 0 ? Math.round((totalHonor / denomRatio) * 100) : 0;
    const sarprasPct = denomRatio > 0 ? Math.round((totalSarpras / denomRatio) * 100) : 0;
    const bukuPct = denomRatio > 0 ? Math.round((totalBuku / denomRatio) * 100) : 0;

    // 8. Radar Belanja Sarpras (Tahap 56–57)
    const sarprasRadar = ksKeuCollectSarprasRadar(schoolId, realizations);
    const sarprasRadarTotal = sarprasRadar.reduce((a, b) => a + b.jumlah, 0);

    // 9. Status Kesehatan Kas
    let healthStatus = { label: 'Menunggu Pagu', color: '#94a3b8', cls: 'mv-tl-none' };
    if (paguAcuan > 0) {
        if (sisaSaldo < 0 || overBudgetPos.length > 0) {
            healthStatus = { label: 'Peringatan Over-Budget', color: '#dc2626', cls: 'mv-tl-red' };
        } else if (serapanPct >= 75 && spjReadyPct >= 80) {
            healthStatus = { label: 'Serapan Optimal & Tertib', color: '#059669', cls: 'mv-tl-green' };
        } else if (serapanPct >= 35) {
            healthStatus = { label: 'Berjalan Terkendali', color: '#0284c7', cls: 'mv-tl-green' };
        } else {
            healthStatus = { label: 'Serapan Awal / Rendah', color: '#d97706', cls: 'mv-tl-amber' };
        }
    }

    return {
        store,
        activeYear,
        yr,
        rkasItems,
        realizations,
        documents,
        totals: {
            totalPaguSumber,
            totalRkasAll,
            totalRkasDisahkan,
            paguAcuan,
            realisasiVerified,
            realisasiPending,
            realisasiTotal,
            sisaSaldo,
            serapanPct,
            serapanVerifiedPct,
            rkasPendingCount,
            pendingTransCount,
            noReceiptCount: noReceiptItems.length,
            spjReadyPct,
            docCount: documents.length
        },
        bySumber,
        byKomponen,
        byTriwulan,
        overBudgetPos,
        overBudgetKomponen,
        strategicRatios: {
            totalHonor, honorPct, batasHonorPct: Number(store.access.batasHonorPct) || 20,
            totalSarpras, sarprasPct,
            totalBuku, bukuPct
        },
        sarprasRadar,
        sarprasRadarTotal,
        healthStatus
    };
}
window.ksKeuCollectMetrics = ksKeuCollectMetrics;

// =========================================================
// 3. GRAFIK BATANG SVG: PAGU VS REALISASI PER SUMBER DANA
// =========================================================
function keuBuildPaguVsRealSvgHTML(bySumber) {
    const active = bySumber.filter(s => s.pagu > 0 || s.realisasi > 0);
    const list = active.length > 0 ? active : bySumber.slice(0, 4);
    const maxVal = Math.max(1000000, ...list.map(s => Math.max(s.pagu, s.realisasi)));

    const W = 620, H = 225;
    const padL = 56, padR = 18, padT = 26, padB = 44;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const colW = plotW / Math.max(1, list.length);

    const gridHTML = [0, 0.25, 0.5, 0.75, 1].map(frac => {
        const y = padT + plotH - frac * plotH;
        return `
            <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />
            <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="9.5" fill="#64748b">${keuShortRp(maxVal * frac)}</text>
        `;
    }).join('');

    const barsHTML = list.map((s, i) => {
        const cx = padL + colW * i + colW / 2;
        const bw = Math.min(26, colW * 0.28);
        const hPagu = (s.pagu / maxVal) * plotH;
        const hReal = (s.realisasi / maxVal) * plotH;
        const yPagu = padT + plotH - hPagu;
        const yReal = padT + plotH - hReal;
        const realColor = s.overBudget ? '#dc2626' : s.color;

        return `
            <g>
                <title>${keuEsc(s.label)} — Pagu: ${keuRupiah(s.pagu)} | Realisasi: ${keuRupiah(s.realisasi)} (${s.pct}%)</title>
                <rect x="${cx - bw - 2}" y="${yPagu}" width="${bw}" height="${Math.max(2, hPagu)}" rx="4" fill="#cbd5e1" />
                <rect x="${cx + 2}" y="${yReal}" width="${bw}" height="${Math.max(2, hReal)}" rx="4" fill="${realColor}" />
                <text x="${cx}" y="${Math.min(yPagu, yReal) - 6}" text-anchor="middle" font-size="10" font-weight="800" fill="${s.overBudget ? '#dc2626' : '#0f172a'}">
                    ${s.pagu > 0 ? s.pct + '%' : (s.realisasi > 0 ? '!' : '0%')}
                </text>
                <text x="${cx}" y="${padT + plotH + 17}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">
                    ${keuEsc(s.short)}
                </text>
                <text x="${cx}" y="${padT + plotH + 31}" text-anchor="middle" font-size="9" fill="#64748b">
                    ${keuShortRp(s.realisasi)} / ${keuShortRp(s.pagu)}
                </text>
            </g>
        `;
    }).join('');

    return `
        <div class="ks-pd-svg-wrap">
            <svg viewBox="0 0 ${W} ${H}" class="ks-pd-svg" role="img" aria-label="Grafik Pagu vs Realisasi per Sumber Dana">
                ${gridHTML}
                ${barsHTML}
                <g transform="translate(${padL}, 11)">
                    <rect x="0" y="-7" width="10" height="8" rx="2" fill="#cbd5e1" />
                    <text x="14" y="0" font-size="9.5" fill="#475569" font-weight="700">Pagu Anggaran</text>
                    <rect x="108" y="-7" width="10" height="8" rx="2" fill="#059669" />
                    <text x="122" y="0" font-size="9.5" fill="#475569" font-weight="700">Realisasi Terpakai</text>
                </g>
            </svg>
        </div>
    `;
}

// =========================================================
// 4. RENDER HALAMAN UTAMA KEUANGAN & ANGGARAN (5 SUB-TAB)
// =========================================================
function ksKeuBuildFullHTML(sess, ctx) {
    const pack = ksKeuCollectMetrics(ctx);
    const st = window._ksKeuState;
    const t = pack.totals;
    const acc = pack.store.access;

    const availableYears = Array.from(new Set([
        ...Object.keys(pack.store.years || {}),
        String(new Date().getFullYear()),
        String(new Date().getFullYear() + 1)
    ])).sort().reverse();

    const tabs = [
        { id: 'monitoring', label: '📊 Monitoring Pembiayaan',  badge: t.paguAcuan > 0 ? `${t.serapanPct}%` : '' },
        { id: 'rkas',       label: '📑 RKAS & Perencanaan',     badge: typeof window.KEPSEK_KEU_TAB_RENDERERS.rkas === 'function' ? String(pack.rkasItems.length) : 'Tahap 59' },
        { id: 'realisasi',  label: '💳 Realisasi & Buku Kas',   badge: typeof window.KEPSEK_KEU_TAB_RENDERERS.realisasi === 'function' ? String(pack.realizations.length) : 'Tahap 59' },
        { id: 'laporan',    label: '📄 Laporan & Rekapitulasi', badge: typeof window.KEPSEK_KEU_TAB_RENDERERS.laporan === 'function' ? String(t.docCount) : 'Tahap 60' },
        { id: 'akses',      label: '🔐 Kewenangan & Akses',     badge: acc.bendaharaNama ? 'Aktif' : 'Atur' }
    ];

    let tabHTML = '';
    if (st.activeTab === 'monitoring') {
        tabHTML = ksKeuBuildTabMonitoringHTML(sess, ctx, pack);
    } else if (st.activeTab === 'rkas') {
        tabHTML = typeof window.KEPSEK_KEU_TAB_RENDERERS.rkas === 'function'
            ? window.KEPSEK_KEU_TAB_RENDERERS.rkas(sess, ctx, pack)
            : ksKeuBuildUpcomingHTML(
                '📑',
                'Rencana Kegiatan & Anggaran Sekolah (RKAS) + Perencanaan Anggaran',
                'Tahap 59',
                'Mengelola pagu per sumber dana, matriks rincian RKAS 8 Komponen BOSP tertaut Program Kerja, serta unggah & pembacaan langsung file Excel (multi-sheet ARKAS), Word, dan PDF — lengkap dengan alur Pengesahan & Kunci Kepala Sekolah.'
            );
    } else if (st.activeTab === 'realisasi') {
        tabHTML = typeof window.KEPSEK_KEU_TAB_RENDERERS.realisasi === 'function'
            ? window.KEPSEK_KEU_TAB_RENDERERS.realisasi(sess, ctx, pack)
            : ksKeuBuildUpcomingHTML(
                '💳',
                'Realisasi Anggaran, Buku Kas Umum (BKU) & Tarik 1-Klik Belanja Sarpras',
                'Tahap 59',
                'Pencatatan realisasi transaksi manual, tarik 1-klik belanja pengadaan & pemeliharaan dari modul Sarpras, unggah nota/kwitansi dan file Excel/Word/PDF, serta alur Paraf Verifikasi Kepala Sekolah.'
            );
    } else if (st.activeTab === 'laporan') {
        tabHTML = typeof window.KEPSEK_KEU_TAB_RENDERERS.laporan === 'function'
            ? window.KEPSEK_KEU_TAB_RENDERERS.laporan(sess, ctx, pack)
            : ksKeuBuildUpcomingHTML(
                '📄',
                'Laporan Penggunaan Dana, Rekapitulasi Multi-Dimensi & Portal Bendahara / Komite',
                'Tahap 60',
                'Menyusun Laporan Penggunaan Dana & Rekapitulasi Anggaran otomatis (per Sumber Dana, Triwulan, dan 8 Komponen BOSP) + unggah file Excel/Word/PDF, cetak tanda tangan ganda, serta aktivasi penuh Portal Bendahara ber-PIN & Link Transparansi Komite.'
            );
    } else if (st.activeTab === 'akses') {
        tabHTML = ksKeuBuildTabAksesHTML(sess, ctx, pack);
    }

    return `
        <!-- Hero Eksekutif Kesehatan Kas & Selector Tahun Anggaran -->
        <section class="ks-mv52-hero-card no-print">
            <div class="ks-mv52-hero-left">
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                    <span class="ks-hero-eyebrow" style="margin:0; background:rgba(16,185,129,0.22); border-color:rgba(16,185,129,0.45); color:#a7f3d0;">
                        OTORITAS KEPALA SEKOLAH (KPA) • TA ${keuEsc(pack.activeYear)}
                    </span>
                    <span class="ks-keu58-role-badge">
                        🔐 Bendahara: ${keuEsc(acc.bendaharaNama || 'Belum Ditunjuk')}
                    </span>
                </div>
                <h2>Keuangan & Anggaran — ${keuEsc(ctx.school.nama)}</h2>
                <p>
                    Mode hibrida (input manual & unggah file <strong>Excel, Word, PDF</strong>) dengan pembatasan kewenangan <em>Maker–Checker</em> dan rekam jejak audit otomatis.
                </p>
                <div class="ks-mv52-hero-pills">
                    <span>💰 Pagu: <strong>${keuRupiah(t.paguAcuan)}</strong></span>
                    <span>📤 Terpakai: <strong>${keuRupiah(t.realisasiTotal)}</strong></span>
                    <span>🏦 Sisa Saldo: <strong style="${t.sisaSaldo < 0 ? 'color:#fca5a5;' : 'color:#a7f3d0;'}">${keuRupiah(t.sisaSaldo)}</strong></span>
                    <span>📎 Kesiapan SPJ: <strong>${t.spjReadyPct}%</strong></span>
                </div>
            </div>

            <div class="ks-keu58-hero-right">
                <div class="ks-keu58-year-box">
                    <label for="keu58-year-sel">Tahun Anggaran</label>
                    <div style="display:flex; gap:6px;">
                        <select id="keu58-year-sel" class="form-control ks-keu58-year-sel" onchange="ksKeuSwitchYear(this.value)">
                            ${availableYears.map(y => `<option value="${y}" ${y === pack.activeYear ? 'selected' : ''}>TA ${y}</option>`).join('')}
                        </select>
                        <button type="button" class="ks-keu58-yr-btn" title="Tambah Tahun Anggaran Baru" onclick="ksKeuTambahTahunBaru()">+</button>
                    </div>
                </div>
                <div class="ks-mv52-gauge-ring" style="width:96px; height:96px; --mv-pct:${Math.min(100, t.serapanPct)}; --mv-col:${pack.healthStatus.color};">
                    <div class="ks-mv52-gauge-inner">
                        <strong style="font-size:1.22rem;">${t.serapanPct}%</strong>
                        <span>Serapan</span>
                    </div>
                </div>
            </div>
        </section>

        <!-- Strip KPI Keuangan -->
        <section class="ks-gtk-kpi-strip no-print">
            <div class="ks-gtk-kpi">
                <span>Pagu Anggaran TA ${keuEsc(pack.activeYear)}</span>
                <strong style="font-size:1.15rem;">${keuRupiah(t.paguAcuan)}</strong>
                <small>${pack.rkasItems.length} pos RKAS • ${t.rkasPendingCount} menunggu pengesahan</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Realisasi Terverifikasi</span>
                <strong style="font-size:1.15rem; color:#059669;">${keuRupiah(t.realisasiVerified)}</strong>
                <small>${t.pendingTransCount > 0 ? `⏳ ${t.pendingTransCount} transaksi (${keuShortRp(t.realisasiPending)}) tunggu paraf` : '✓ Seluruh transaksi sudah diverifikasi'}</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Sisa Saldo Anggaran</span>
                <strong style="font-size:1.15rem; ${t.sisaSaldo < 0 ? 'color:#dc2626;' : 'color:#0284c7;'}">${keuRupiah(t.sisaSaldo)}</strong>
                <small>Status: ${keuEsc(pack.healthStatus.label)}</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Kepatuhan & Radar Sarpras</span>
                <strong style="${(pack.overBudgetPos.length + t.noReceiptCount) > 0 ? 'color:#d97706;' : 'color:#059669;'}">
                    ${t.spjReadyPct}% SPJ
                </strong>
                <small>${pack.sarprasRadar.length} belanja Sarpras belum ditarik (${keuShortRp(pack.sarprasRadarTotal)})</small>
            </div>
        </section>

        <nav class="ks-gtk-tabs no-print" role="tablist" aria-label="Sub-Menu Keuangan dan Anggaran">
            ${tabs.map(tb => `
                <button type="button" role="tab"
                    class="ks-gtk-tab-btn ${st.activeTab === tb.id ? 'active' : ''}"
                    onclick="ksKeuSwitchTab('${tb.id}')">
                    <span>${tb.label}</span>
                    ${tb.badge ? `<em class="ks-gtk-tab-badge ${tb.badge.startsWith('Tahap') ? 'is-soon' : ''}">${tb.badge}</em>` : ''}
                </button>
            `).join('')}
        </nav>

        <div id="ks-keu-tab-panel">
            ${tabHTML}
        </div>

        <div id="ks-keu-modal-root"></div>
    `;
}

function ksKeuBuildUpcomingHTML(icon, title, tahapLabel, desc) {
    return `
        <section class="ks-placeholder-card">
            <div class="ks-ph-header">
                <div class="ks-ph-icon" style="background:#d1fae5; color:#047857;">${icon}</div>
                <div class="ks-ph-meta">
                    <div class="ks-ph-badges">
                        <span class="ks-dev-pill">⏳ Siap Diaktifkan pada ${keuEsc(tahapLabel)}</span>
                    </div>
                    <h2>${keuEsc(title)}</h2>
                    <p>${keuEsc(desc)}</p>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 5. SUB-TAB 1: MONITORING PEMBIAYAAN & RADAR BELANJA SARPRAS
// =========================================================
function ksKeuBuildTabMonitoringHTML(sess, ctx, pack) {
    const t = pack.totals;
    const sr = pack.strategicRatios;
    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    const overBudgetAlertHTML = (pack.overBudgetPos.length > 0 || pack.overBudgetKomponen.length > 0 || t.noReceiptCount > 0) ? `
        <section class="ks-keu58-alert-box no-print" role="alert">
            <strong>⚠️ Peringatan Pengendalian Pembiayaan TA ${keuEsc(pack.activeYear)}</strong>
            <ul>
                ${pack.overBudgetPos.map(ob => `
                    <li><strong>Over-Budget Pos RKAS:</strong> "${keuEsc(ob.nama)}" realisasi ${keuRupiah(ob.realisasi)} melebihi pagu ${keuRupiah(ob.pagu)} (+${keuRupiah(ob.selisih)}).</li>
                `).join('')}
                ${pack.overBudgetPos.length === 0 && pack.overBudgetKomponen.length > 0 ? pack.overBudgetKomponen.slice(0, 3).map(ok => `
                    <li><strong>Komponen Melebihi Pagu:</strong> ${keuEsc(ok.label)} — realisasi ${keuRupiah(ok.realisasi)} vs pagu ${keuRupiah(ok.pagu)}.</li>
                `).join('') : ''}
                ${t.noReceiptCount > 0 ? `
                    <li><strong>No-Receipt Guard (SPJ):</strong> Terdapat <strong>${t.noReceiptCount} transaksi realisasi</strong> yang belum melampirkan bukti kwitansi/nota.</li>
                ` : ''}
            </ul>
        </section>
    ` : `
        <div class="ks-kur44-clean-banner no-print" style="margin-bottom:16px;">
            ✅ <strong>Pengendalian Pembiayaan Aman:</strong> Tidak ditemukan pos anggaran <em>over-budget</em> dan seluruh transaksi tercatat tertib bukti SPJ.
        </div>
    `;

    // Kartu Grafik SVG + Pemantau Batas Belanja Strategis
    const topGridHTML = `
        <div class="ks-pk49-dash-grid no-print" style="margin-bottom:16px;">
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row"><h3>📈 Grafik Pagu vs Realisasi per Sumber Dana</h3></div>
                        <p>Membandingkan plafon anggaran terhadap serapan riil TA ${keuEsc(pack.activeYear)}.</p>
                    </div>
                </div>
                ${keuBuildPaguVsRealSvgHTML(pack.bySumber)}
            </section>

            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row"><h3>🛡️ Pemantau Kepatuhan & Porsi Belanja Strategis</h3></div>
                        <p>Mengawal porsi komponen utama agar tetap sesuai rambu juknis BOSP.</p>
                    </div>
                    <button type="button" class="ks-btn-primary" onclick="window.print()">
                        🖨️ Cetak Monitoring
                    </button>
                </div>

                <div class="ks-sp55-col-bars">
                    <div class="ks-sp55-cb-row">
                        <div class="ks-sp55-cb-head">
                            <span>👨‍🏫 Belanja Honor Non-ASN <small>(Batas acuan ≤ ${sr.batasHonorPct}%)</small></span>
                            <strong style="${sr.honorPct > sr.batasHonorPct ? 'color:#dc2626;' : 'color:#059669;'}">
                                ${sr.honorPct}% <small>(${keuShortRp(sr.totalHonor)})</small>
                            </strong>
                        </div>
                        <div class="ks-att-pct-track">
                            <div class="ks-att-pct-fill" style="width:${Math.min(100, sr.honorPct)}%; background:${sr.honorPct > sr.batasHonorPct ? '#dc2626' : '#059669'};"></div>
                        </div>
                    </div>

                    <div class="ks-sp55-cb-row">
                        <div class="ks-sp55-cb-head">
                            <span>🛠️ Pemeliharaan Sarpras & Multimedia</span>
                            <strong>${sr.sarprasPct}% <small>(${keuShortRp(sr.totalSarpras)})</small></strong>
                        </div>
                        <div class="ks-att-pct-track">
                            <div class="ks-att-pct-fill" style="width:${Math.min(100, sr.sarprasPct)}%; background:#0284c7;"></div>
                        </div>
                    </div>

                    <div class="ks-sp55-cb-row">
                        <div class="ks-sp55-cb-head">
                            <span>📚 Pengembangan Perpustakaan & Buku</span>
                            <strong>${sr.bukuPct}% <small>(${keuShortRp(sr.totalBuku)})</small></strong>
                        </div>
                        <div class="ks-att-pct-track">
                            <div class="ks-att-pct-fill" style="width:${Math.min(100, sr.bukuPct)}%; background:#7c3aed;"></div>
                        </div>
                    </div>

                    <div class="ks-sp55-cb-row">
                        <div class="ks-sp55-cb-head">
                            <span>📎 Kelengkapan Bukti SPJ / Kwitansi</span>
                            <strong style="${t.spjReadyPct < 80 ? 'color:#d97706;' : 'color:#059669;'}">${t.spjReadyPct}%</strong>
                        </div>
                        <div class="ks-att-pct-track">
                            <div class="ks-att-pct-fill" style="width:${t.spjReadyPct}%; background:${t.spjReadyPct < 80 ? '#f59e0b' : '#059669'};"></div>
                        </div>
                    </div>
                </div>

                <!-- Ringkasan Serapan Triwulan -->
                <div class="ks-keu58-tw-strip">
                    ${pack.byTriwulan.map(tw => `
                        <div class="ks-keu58-tw-box">
                            <small>${tw.short}</small>
                            <strong>${tw.pct}%</strong>
                            <span>${keuShortRp(tw.realisasi)}</span>
                        </div>
                    `).join('')}
                </div>
            </section>
        </div>
    `;

    // Matriks Serapan per 10 Komponen BOSP / 8 SNP
    const komponenTableHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row"><h3>🏛️ Monitoring Serapan per Komponen Penggunaan Dana (BOSP / 8 SNP)</h3></div>
                    <p>Memetakan alokasi RKAS terhadap realisasi belanja dan sisa pagu untuk setiap komponen.</p>
                </div>
            </div>
            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:36px;" class="col-center">No</th>
                            <th>Komponen Penggunaan Dana</th>
                            <th style="width:130px;" class="col-right">Pagu RKAS</th>
                            <th style="width:130px;" class="col-right">Realisasi</th>
                            <th style="width:130px;" class="col-right">Sisa Pagu</th>
                            <th style="width:135px;">Serapan</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${pack.byKomponen.map((k, idx) => `
                            <tr>
                                <td class="col-center">${idx + 1}</td>
                                <td>
                                    <strong>${keuEsc(k.label)}</strong>
                                    ${k.overBudget ? ` <span class="ks-sp55-alert-chip">⚠️ Over-Budget</span>` : ''}
                                </td>
                                <td style="text-align:right;">${k.pagu > 0 ? keuRupiah(k.pagu) : '<span class="ks-pf-empty-txt">—</span>'}</td>
                                <td style="text-align:right;"><strong>${k.realisasi > 0 ? keuRupiah(k.realisasi) : '—'}</strong></td>
                                <td style="text-align:right; ${k.sisa < 0 ? 'color:#dc2626; font-weight:800;' : ''}">${(k.pagu > 0 || k.realisasi > 0) ? keuRupiah(k.sisa) : '—'}</td>
                                <td>
                                    <div class="ks-att-pct-wrap">
                                        <strong style="${k.overBudget ? 'color:#dc2626;' : ''}">${k.pct}%</strong>
                                        <div class="ks-att-pct-track">
                                            <div class="ks-att-pct-fill" style="width:${Math.min(100, k.pct)}%; background:${k.overBudget ? '#dc2626' : '#059669'};"></div>
                                        </div>
                                    </div>
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </section>
    `;

    // Radar Belanja Sarpras (Sinkron Modul Sarana & Prasarana Tahap 56-57)
    const sarprasRadarHTML = `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📡 Radar Belanja dari Modul Sarana & Prasarana (${pack.sarprasRadar.length})</h3>
                        <span class="ks-pf-lock-badge is-locked">Total: ${keuRupiah(pack.sarprasRadarTotal)}</span>
                    </div>
                    <p>Daftar pengadaan barang dan pemeliharaan fasilitas dari modul Sarpras yang memiliki nominal biaya namun belum masuk ke Realisasi Buku Kas.</p>
                </div>
                <button type="button" class="ks-btn-outline" onclick="ksNavigate('/kepsek/sarana-prasarana')">
                    ↗️ Buka Sarpras
                </button>
            </div>

            ${pack.sarprasRadar.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:20px;">
                    ✅ Tidak ada tunggakan pencatatan belanja dari modul Sarana & Prasarana.
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:140px;">Jenis</th>
                                <th>Uraian Pengadaan / Pemeliharaan</th>
                                <th style="width:120px;">Sumber Dana</th>
                                <th style="width:130px;" class="col-right">Nilai Biaya</th>
                                <th style="width:130px;" class="col-center">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${pack.sarprasRadar.slice(0, 8).map(item => `
                                <tr>
                                    <td><span class="ks-group-chip">${keuEsc(item.jenis)}</span></td>
                                    <td>
                                        <strong>${keuEsc(item.judul)}</strong>
                                        <div class="siswa-cell-sub">📅 ${keuEsc(keuFormatTanggal(item.tanggal))} • ${keuEsc(item.penerima)}</div>
                                    </td>
                                    <td>${keuEsc(item.sumberLabel)}</td>
                                    <td style="text-align:right;"><strong>${keuRupiah(item.jumlah)}</strong></td>
                                    <td class="col-center">
                                        ${typeof window.ksKeu59TarikDariSarpras === 'function'
                                            ? `<button type="button" class="btn-sm btn-soft-primary" onclick="ksKeu59TarikDariSarpras('${keuEsc(item.key)}')">📥 Tarik ke Kas</button>`
                                            : `<span class="ks-dev-pill">Siap Tarik Tahap 59</span>`}
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </section>
    `;

    // Lembar Cetak Ringkasan Monitoring Pembiayaan (Hemat Tinta)
    const printHTML = `
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>LAPORAN MONITORING PEMBIAYAAN & SERAPAN ANGGARAN SEKOLAH</h1>
            <h2>${keuEsc(ctx.school.nama)} (NPSN: ${keuEsc(ctx.school.npsn)})</h2>
            <p>
                Tahun Anggaran ${keuEsc(pack.activeYear)} • Pagu: ${keuRupiah(t.paguAcuan)} • Realisasi: ${keuRupiah(t.realisasiTotal)} (${t.serapanPct}%) • Sisa: ${keuRupiah(t.sisaSaldo)} •
                Dicetak: ${keuEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}
            </p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <h4 style="margin:0 0 6px;">I. Ringkasan Pagu & Realisasi per Sumber Dana</h4>
            <table class="data-table" style="margin-bottom:14px;">
                <thead>
                    <tr>
                        <th>Sumber Dana</th>
                        <th style="text-align:right;">Pagu Anggaran</th>
                        <th style="text-align:right;">Realisasi</th>
                        <th style="text-align:right;">Sisa Saldo</th>
                        <th class="col-center">Serapan</th>
                    </tr>
                </thead>
                <tbody>
                    ${pack.bySumber.map(s => `
                        <tr>
                            <td><strong>${keuEsc(s.label)}</strong></td>
                            <td style="text-align:right;">${keuRupiah(s.pagu)}</td>
                            <td style="text-align:right;">${keuRupiah(s.realisasi)}</td>
                            <td style="text-align:right;">${keuRupiah(s.sisa)}</td>
                            <td class="col-center"><strong>${s.pct}%</strong></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <h4 style="margin:0 0 6px;">II. Monitoring per Komponen BOSP / 8 SNP</h4>
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th>Komponen Penggunaan Dana</th>
                        <th style="text-align:right;">Pagu RKAS</th>
                        <th style="text-align:right;">Realisasi</th>
                        <th style="text-align:right;">Sisa</th>
                        <th class="col-center">%</th>
                    </tr>
                </thead>
                <tbody>
                    ${pack.byKomponen.map((k, i) => `
                        <tr>
                            <td class="col-center">${i + 1}</td>
                            <td>${keuEsc(k.label)}</td>
                            <td style="text-align:right;">${keuRupiah(k.pagu)}</td>
                            <td style="text-align:right;">${keuRupiah(k.realisasi)}</td>
                            <td style="text-align:right;">${keuRupiah(k.sisa)}</td>
                            <td class="col-center">${k.pct}%</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="ks-sup47-print-dual-sign" style="display:flex; margin-top:26px;">
                <div>
                    <p>Bendahara Sekolah,</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${keuEsc(pack.store.access.bendaharaNama || '( .................................... )')}</strong>
                </div>
                <div>
                    <p>Mengetahui,<br>Kepala ${keuEsc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${keuEsc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;

    return overBudgetAlertHTML + topGridHTML + komponenTableHTML + sarprasRadarHTML + printHTML;
}

// =========================================================
// 6. SUB-TAB 5: KEWENANGAN & PEMBATASAN AKSES + LOG AUDIT
// =========================================================
function ksKeuBuildTabAksesHTML(sess, ctx, pack) {
    const acc = pack.store.access;
    const st = window._ksKeuState;
    const staffList = typeof ksProkerGetSchoolStaffOptions === 'function' ? ksProkerGetSchoolStaffOptions(ctx) : [];
    const bendaharaUrl = ksKeuBuildPortalUrl(ctx.school.id, 'bendahara');
    const transparansiUrl = ksKeuBuildPortalUrl(ctx.school.id, 'transparansi');

    const waBendahara = encodeURIComponent(
        `Assalamualaikum/Salam Bapak/Ibu ${acc.bendaharaNama || 'Bendahara'},\n\nAnda ditunjuk sebagai Bendahara Keuangan ${ctx.school.nama}.\nSilakan akses Portal Khusus Bendahara berikut:\n${bendaharaUrl}\n\nPIN Akses Anda: ${acc.bendaharaPin}\n(Mohon jaga kerahasiaan PIN ini).`
    );
    const waKomite = encodeURIComponent(
        `Assalamualaikum/Salam Bapak/Ibu Komite/Pengawas ${ctx.school.nama},\n\nBerikut tautan Ringkasan Transparansi Anggaran & Realisasi Dana Sekolah (Hanya Lihat):\n${transparansiUrl}${acc.transparansiPin ? `\nPIN Tamu: ${acc.transparansiPin}` : ''}`
    );

    const logs = pack.store.auditLogs || [];
    const q = (st.auditSearch || '').trim().toLowerCase();
    const filteredLogs = logs.filter(l => {
        if (st.auditFilterRole !== 'all' && l.actorRole !== st.auditFilterRole) return false;
        if (q) {
            const hay = `${l.actorName} ${l.actorRole} ${l.action} ${l.detail}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    // A. FORM / STATUS PENUNJUKAN BENDAHARA, TIM BOS & PIN AKSES
    const configHTML = `
        <section class="ks-pf-card ${st.editAccess ? 'is-editing-card' : ''} no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🔐 Pengaturan Kewenangan Bendahara, Tim BOS & PIN Brankas</h3>
                        ${st.editAccess
                            ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Edit Kewenangan</span>`
                            : (acc.configured
                                ? `<span class="ks-pf-lock-badge is-locked">🔒 Terkunci • Disimpan ${keuEsc(keuFormatWaktu(acc.updatedAt))}</span>`
                                : `<span class="ks-pf-lock-badge is-empty">⚙️ Perlu Penunjukan Bendahara</span>`)}
                    </div>
                    <p>Hanya <strong>Kepala Sekolah</strong> yang berwenang menunjuk Bendahara/Tim BOS, mengatur PIN akses, serta membuka atau menutup link transparansi pihak terkait.</p>
                </div>
                ${!st.editAccess ? `
                    <button type="button" class="ks-pf-edit-btn" onclick="ksKeuToggleEditAccess(true)">
                        ✏️ ${acc.configured ? 'Ubah Kewenangan & PIN' : 'Atur Kewenangan & PIN'}
                    </button>
                ` : ''}
            </div>

            ${st.editAccess ? `
                <form onsubmit="ksKeuSimpanAkses(event)">
                    <div class="ks-pf-subbox" style="margin-top:0; margin-bottom:13px;">
                        <div class="ks-pf-subbox-title">1. Penunjukan Bendahara Sekolah (Maker / Pencatat Anggaran)</div>
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="keu-acc-b-user">Pilih dari GTK Terdaftar (Opsional)</label>
                                <select id="keu-acc-b-user" class="form-control" onchange="ksKeuSyncStaffName(this, 'keu-acc-b-nama')">
                                    <option value="">-- Input Nama Manual --</option>
                                    ${staffList.map(g => `<option value="${keuEsc(g.id)}" data-nama="${keuEsc(g.nama)}" ${acc.bendaharaUserId === g.id ? 'selected' : ''}>${keuEsc(g.nama)} (${keuEsc(g.tugas)})</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="keu-acc-b-nama">Nama Resmi Bendahara Sekolah *</label>
                                <input type="text" id="keu-acc-b-nama" class="form-control" placeholder="Nama lengkap bendahara" value="${keuEsc(acc.bendaharaNama)}" required>
                            </div>
                            <div class="form-group">
                                <label for="keu-acc-b-nip">NIP / NUPTK Bendahara</label>
                                <input type="text" id="keu-acc-b-nip" class="form-control" placeholder="Opsional (untuk tanda tangan cetak)" value="${keuEsc(acc.bendaharaNip)}">
                            </div>
                        </div>
                        <div class="ks-pf-grid-2">
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="keu-acc-b-pin">PIN Akses Portal Bendahara (6 Digit) *</label>
                                <input type="text" id="keu-acc-b-pin" class="form-control" maxlength="12" minlength="4" value="${keuEsc(acc.bendaharaPin || '202601')}" required>
                                <span class="field-hint">Wajib dimasukkan Bendahara saat membuka link portal keuangan.</span>
                            </div>
                            <div class="form-group" style="margin-bottom:0; display:flex; align-items:flex-end;">
                                <label class="ks-pk49-prio-check" style="width:100%; background:#f0fdf4; border-color:#86efac; color:#166534;">
                                    <input type="checkbox" id="keu-acc-b-on" ${acc.bendaharaEnabled ? 'checked' : ''}>
                                    <span>✅ Aktifkan Portal Khusus Bendahara Sekolah</span>
                                </label>
                            </div>
                        </div>
                    </div>

                    <div class="ks-pf-subbox" style="margin-bottom:13px;">
                        <div class="ks-pf-subbox-title">2. Tim BOS / Operator Pendamping & Akses Transparansi Komite/Pengawas</div>
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="keu-acc-t-user">Tim BOS / Operator (Opsional)</label>
                                <select id="keu-acc-t-user" class="form-control" onchange="ksKeuSyncStaffName(this, 'keu-acc-t-nama')">
                                    <option value="">-- Tidak Diaktifkan / Manual --</option>
                                    ${staffList.map(g => `<option value="${keuEsc(g.id)}" data-nama="${keuEsc(g.nama)}" ${acc.timBosUserId === g.id ? 'selected' : ''}>${keuEsc(g.nama)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="keu-acc-t-nama">Nama Tim BOS / Operator</label>
                                <input type="text" id="keu-acc-t-nama" class="form-control" placeholder="Opsional" value="${keuEsc(acc.timBosNama)}">
                            </div>
                            <div class="form-group">
                                <label for="keu-acc-t-pin">PIN Tim BOS (Opsional)</label>
                                <input type="text" id="keu-acc-t-pin" class="form-control" maxlength="12" placeholder="Misal: 202602" value="${keuEsc(acc.timBosPin)}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="keu-acc-tr-pin">PIN Tamu Transparansi (Kosongkan = Tanpa PIN)</label>
                                <input type="text" id="keu-acc-tr-pin" class="form-control" maxlength="12" placeholder="Opsional" value="${keuEsc(acc.transparansiPin)}">
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="keu-acc-honor">Batas Acuan Belanja Honor (%)</label>
                                <input type="number" id="keu-acc-honor" class="form-control" min="5" max="50" value="${keuEsc(acc.batasHonorPct || 20)}">
                            </div>
                            <div class="form-group" style="margin-bottom:0; display:flex; align-items:flex-end;">
                                <label class="ks-pk49-prio-check" style="width:100%; background:#eff6ff; border-color:#93c5fd; color:#1e40af;">
                                    <input type="checkbox" id="keu-acc-tr-on" ${acc.transparansiEnabled ? 'checked' : ''}>
                                    <span>👁️ Aktifkan Link Transparansi (Read-Only)</span>
                                </label>
                            </div>
                        </div>
                    </div>

                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksKeuToggleEditAccess(false)">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Pengaturan Akses</button>
                    </div>
                </form>
            ` : `
                <div class="ks-keu58-portal-grid">
                    <!-- Kartu Link Portal Bendahara -->
                    <div class="ks-keu58-portal-box ${acc.bendaharaEnabled ? 'is-on' : 'is-off'}">
                        <div class="ks-keu58-pb-top">
                            <strong>💼 Portal Khusus Bendahara & Tim BOS</strong>
                            <span class="${acc.bendaharaEnabled ? 'ks-active-pill' : 'ks-gtk-off-pill'}">${acc.bendaharaEnabled ? '✓ Aktif Ber-PIN' : 'Nonaktif'}</span>
                        </div>
                        <div class="siswa-cell-sub" style="margin-bottom:8px;">
                            Bendahara: <strong>${keuEsc(acc.bendaharaNama || 'Belum ditunjuk')}</strong>
                            ${acc.timBosNama ? ` • Tim BOS: <strong>${keuEsc(acc.timBosNama)}</strong>` : ''}
                            • PIN Bendahara: <code class="ks-sp56-code-badge">${keuEsc(acc.bendaharaPin)}</code>
                        </div>
                        <div class="ks-kur45-url-code" style="max-width:100%;" title="${keuEsc(bendaharaUrl)}">${keuEsc(bendaharaUrl)}</div>
                        <div class="ks-kur45-link-btns" style="margin-top:8px;">
                            <button type="button" class="btn-sm btn-soft-primary" onclick="ksKeuSalinLink('${encodeURIComponent(bendaharaUrl)}', 'Portal Bendahara')">📋 Salin Link</button>
                            <a class="btn-sm btn-soft-success" style="text-decoration:none;" href="https://wa.me/?text=${waBendahara}" target="_blank" rel="noopener">💬 Kirim WA</a>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="ksKeuBukaLinkPortal('bendahara')">🔗 Uji Buka Portal</button>
                        </div>
                    </div>

                    <!-- Kartu Link Transparansi Komite / Pengawas -->
                    <div class="ks-keu58-portal-box ${acc.transparansiEnabled ? 'is-on' : 'is-off'}">
                        <div class="ks-keu58-pb-top">
                            <strong>👁️ Link Transparansi Komite & Pengawas (Read-Only)</strong>
                            <span class="${acc.transparansiEnabled ? 'ks-active-pill' : 'ks-gtk-off-pill'}">${acc.transparansiEnabled ? '✓ Aktif Hanya Lihat' : 'Nonaktif'}</span>
                        </div>
                        <div class="siswa-cell-sub" style="margin-bottom:8px;">
                            Menampilkan ringkasan RKAS, grafik serapan & rekap anggaran tanpa tombol ubah dan tanpa log audit internal.
                            ${acc.transparansiPin ? `PIN Tamu: <code class="ks-sp56-code-badge">${keuEsc(acc.transparansiPin)}</code>` : 'Mode akses: Tanpa PIN'}
                        </div>
                        <div class="ks-kur45-url-code" style="max-width:100%;" title="${keuEsc(transparansiUrl)}">${keuEsc(transparansiUrl)}</div>
                        <div class="ks-kur45-link-btns" style="margin-top:8px;">
                            <button type="button" class="btn-sm btn-soft-primary" onclick="ksKeuSalinLink('${encodeURIComponent(transparansiUrl)}', 'Transparansi Dana')">📋 Salin Link</button>
                            <a class="btn-sm btn-soft-success" style="text-decoration:none;" href="https://wa.me/?text=${waKomite}" target="_blank" rel="noopener">💬 Kirim WA</a>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="ksKeuBukaLinkPortal('transparansi')">🔗 Pratinjau</button>
                        </div>
                    </div>
                </div>
            `}
        </section>
    `;

    // B. MATRIKS PEMBATASAN HAK AKSES
    const matrixHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row"><h3>🛡️ Matriks Pembatasan Kewenangan Keuangan (Maker–Checker)</h3></div>
                    <p>Memastikan pemisahan fungsi antara pencatat (Bendahara), pengesah (Kepala Sekolah), dan pemantau eksternal (Komite/Pengawas).</p>
                </div>
            </div>
            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Peran / Kewenangan</th>
                            <th class="col-center">Input RKAS & Realisasi</th>
                            <th class="col-center">Unggah Excel/Word/PDF</th>
                            <th class="col-center">Sahkan & Kunci Data</th>
                            <th class="col-center">Buka Kunci / Hapus</th>
                            <th class="col-center">Atur PIN & Log Audit</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr>
                            <td><strong>🏛️ Kepala Sekolah (KPA / Otorisator)</strong></td>
                            <td class="col-center">✅ Penuh</td>
                            <td class="col-center">✅ Penuh</td>
                            <td class="col-center">✅ Eksklusif</td>
                            <td class="col-center">✅ Eksklusif</td>
                            <td class="col-center">✅ Eksklusif</td>
                        </tr>
                        <tr>
                            <td><strong>💼 Bendahara Sekolah (Maker)</strong></td>
                            <td class="col-center">✅ Draf / Catat</td>
                            <td class="col-center">✅ Penuh</td>
                            <td class="col-center">🔒 Diblokir</td>
                            <td class="col-center">🔒 Hanya Draf</td>
                            <td class="col-center">🔒 Diblokir</td>
                        </tr>
                        <tr>
                            <td><strong>🖥️ Tim BOS / Operator</strong></td>
                            <td class="col-center">🔒 Diblokir</td>
                            <td class="col-center">✅ Unggah Berkas</td>
                            <td class="col-center">🔒 Diblokir</td>
                            <td class="col-center">🔒 Diblokir</td>
                            <td class="col-center">🔒 Diblokir</td>
                        </tr>
                        <tr>
                            <td><strong>👁️ Komite / Pengawas</strong></td>
                            <td class="col-center">🔒 Hanya Lihat</td>
                            <td class="col-center">🔒 Unduh Laporan</td>
                            <td class="col-center">🔒 Diblokir</td>
                            <td class="col-center">🔒 Diblokir</td>
                            <td class="col-center">🔒 Diblokir</td>
                        </tr>
                        <tr>
                            <td><strong>👨‍🏫 Guru Biasa & Siswa</strong></td>
                            <td class="col-center" colspan="5" style="color:#b91c1c; font-weight:700;">⛔ Tidak Memiliki Akses Halaman Keuangan Sama Sekali</td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </section>
    `;

    // C. LOG AUDIT KEUANGAN (AUDIT TRAIL)
    const auditHTML = `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📜 Log Audit Keuangan (${logs.length} Aktivitas Tercatat)</h3>
                    </div>
                    <p>Merekam secara otomatis setiap penunjukan bendahara, perubahan pagu, pengesahan RKAS, verifikasi transaksi, dan pembukaan kunci.</p>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:12px;">
                <input type="text" class="form-control ks-gtk-search ks-keu58-asearch"
                    placeholder="🔍 Cari nama pelaku, jenis aksi, atau rincian transaksi..."
                    value="${keuEsc(st.auditSearch)}"
                    oninput="ksKeuSetAuditFilter('auditSearch', this.value)">

                <select class="form-control ks-gtk-sel" style="max-width:210px;" onchange="ksKeuSetAuditFilter('auditFilterRole', this.value)">
                    <option value="all" ${st.auditFilterRole === 'all' ? 'selected' : ''}>Semua Peran</option>
                    <option value="Kepala Sekolah" ${st.auditFilterRole === 'Kepala Sekolah' ? 'selected' : ''}>Kepala Sekolah</option>
                    <option value="Bendahara" ${st.auditFilterRole === 'Bendahara' ? 'selected' : ''}>Bendahara</option>
                    <option value="Tim BOS" ${st.auditFilterRole === 'Tim BOS' ? 'selected' : ''}>Tim BOS</option>
                </select>
            </div>

            ${filteredLogs.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:22px;">
                    Belum ada catatan log audit keuangan. Setiap aksi pengaturan akses, RKAS, dan realisasi akan terekam otomatis di sini.
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:145px;">Waktu</th>
                                <th style="width:155px;">Pelaku & Peran</th>
                                <th style="width:185px;">Aksi</th>
                                <th>Rincian Perubahan</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filteredLogs.slice(0, 40).map(l => `
                                <tr>
                                    <td><small>${keuEsc(keuFormatWaktu(l.timestamp))}</small></td>
                                    <td>
                                        <strong>${keuEsc(l.actorName)}</strong>
                                        <div class="siswa-cell-sub">${keuEsc(l.actorRole)}</div>
                                    </td>
                                    <td><span class="ks-group-chip">${keuEsc(l.action)}</span></td>
                                    <td><small>${keuEsc(l.detail || '-')}</small></td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </section>
    `;

    return configHTML + matrixHTML + auditHTML;
}

// =========================================================
// 7. AKSI TAHUN ANGGARAN, KEWENANGAN, LINK & REGISTRASI ROUTER
// =========================================================
function ksKeuSwitchTab(tabId) {
    window._ksKeuState.activeTab = tabId;
    ksKeuRefreshUI();
}
window.ksKeuSwitchTab = ksKeuSwitchTab;

function ksKeuSwitchYear(yearStr) {
    if (!window._ksKeuLastCtx) return;
    const { ctx } = window._ksKeuLastCtx;
    const store = ksKeuGetSchoolStore(ctx.school.id);
    const clean = String(yearStr || '').replace(/\D/g, '').slice(0, 4);
    if (!clean) return;
    if (!store.years[clean]) store.years[clean] = ksKeuEmptyYearBucket(clean);
    store.activeYear = clean;
    ksKeuSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') showToast(`📆 Beralih ke Tahun Anggaran ${clean}.`, 'info');
    ksKeuRefreshUI();
}
window.ksKeuSwitchYear = ksKeuSwitchYear;

function ksKeuTambahTahunBaru() {
    if (!window._ksKeuLastCtx) return;
    const val = prompt('Masukkan Tahun Anggaran baru (4 digit, contoh: 2027):', String(new Date().getFullYear() + 1));
    if (!val) return;
    const clean = val.replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) {
        if (typeof showToast === 'function') showToast('Masukkan tahun 4 digit yang valid (contoh: 2027).', 'warning');
        return;
    }
    ksKeuSwitchYear(clean);
}

function ksKeuToggleEditAccess(flag) {
    window._ksKeuState.editAccess = Boolean(flag);
    ksKeuRefreshUI();
}

function ksKeuSyncStaffName(selEl, targetInputId) {
    const opt = selEl.options[selEl.selectedIndex];
    const nama = opt?.dataset?.nama || '';
    const inp = document.getElementById(targetInputId);
    if (inp && nama) inp.value = nama;
}

function ksKeuSimpanAkses(event) {
    event.preventDefault();
    if (!window._ksKeuLastCtx) return;
    const { sess, ctx } = window._ksKeuLastCtx;
    const store = ksKeuGetSchoolStore(ctx.school.id);

    const bendaharaNama = (document.getElementById('keu-acc-b-nama')?.value || '').trim();
    const bendaharaPin = (document.getElementById('keu-acc-b-pin')?.value || '').trim();
    if (!bendaharaNama || bendaharaPin.length < 4) {
        if (typeof showToast === 'function') showToast('Nama Bendahara dan PIN minimal 4 karakter wajib diisi.', 'warning');
        return;
    }

    store.access = {
        bendaharaUserId:     document.getElementById('keu-acc-b-user')?.value || '',
        bendaharaNama,
        bendaharaNip:        (document.getElementById('keu-acc-b-nip')?.value || '').trim(),
        bendaharaPin,
        bendaharaEnabled:    Boolean(document.getElementById('keu-acc-b-on')?.checked),
        timBosUserId:        document.getElementById('keu-acc-t-user')?.value || '',
        timBosNama:          (document.getElementById('keu-acc-t-nama')?.value || '').trim(),
        timBosPin:           (document.getElementById('keu-acc-t-pin')?.value || '').trim(),
        timBosEnabled:       Boolean((document.getElementById('keu-acc-t-pin')?.value || '').trim()),
        transparansiEnabled: Boolean(document.getElementById('keu-acc-tr-on')?.checked),
        transparansiPin:     (document.getElementById('keu-acc-tr-pin')?.value || '').trim(),
        batasHonorPct:       Math.max(5, Math.min(50, Number(document.getElementById('keu-acc-honor')?.value || 20))),
        configured:          true,
        updatedAt:           new Date().toISOString()
    };

    ksKeuSaveSchoolStore(ctx.school.id, store);
    ksKeuLogAudit(
        ctx.school.id,
        sess?.nama || 'Kepala Sekolah',
        'Kepala Sekolah',
        'Atur Kewenangan & PIN',
        `Bendahara: ${bendaharaNama} (${store.access.bendaharaEnabled ? 'Aktif' : 'Nonaktif'}) • Transparansi: ${store.access.transparansiEnabled ? 'Aktif' : 'Nonaktif'}`
    );

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Atur Kewenangan Keuangan', 'Portal Kepala Sekolah', `Bendahara: ${bendaharaNama}`, sess);
    }
    window._ksKeuState.editAccess = false;
    if (typeof showToast === 'function') showToast('🔒 Kewenangan Bendahara, PIN, dan tautan akses berhasil disimpan.', 'success');
    ksKeuRefreshUI();
}

function ksKeuSalinLink(encUrl, label) {
    const url = decodeURIComponent(encUrl || '');
    const done = () => {
        if (typeof showToast === 'function') showToast(`📋 Tautan ${label} berhasil disalin!`, 'success');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(() => prompt(`Salin tautan ${label}:`, url));
    } else {
        prompt(`Salin tautan ${label}:`, url);
    }
}

function ksKeuBukaLinkPortal(kind) {
    if (!window._ksKeuLastCtx) return;
    const { ctx } = window._ksKeuLastCtx;
    const token = ksKeuBuildPortalToken(ctx.school.id, kind);
    const route = kind === 'transparansi' ? `/transparansi-dana/${token}` : `/bendahara-keuangan/${token}`;
    if (typeof window.ksKeu60HandleExternalRoute !== 'function') {
        if (typeof showToast === 'function') {
            showToast(`🔗 Tautan #${route} sudah terbentuk & siap diaktifkan penuh pada Tahap 60.`, 'info');
        }
        return;
    }
    if (typeof navigateTo === 'function') navigateTo(route);
    else window.location.hash = '#' + route;
}

function ksKeuSetAuditFilter(key, val) {
    window._ksKeuState[key] = val;
    ksKeuRefreshUI();
    if (key === 'auditSearch') {
        const inp = document.querySelector('.ks-keu58-asearch');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksKeuTutupModal() {
    const root = document.getElementById('ks-keu-modal-root');
    if (root) root.innerHTML = '';
}
window.ksKeuTutupModal = ksKeuTutupModal;

function ksKeuRefreshUI() {
    const root = document.getElementById('ks-keu-root');
    if (!root || !window._ksKeuLastCtx) return;
    const { sess, ctx } = window._ksKeuLastCtx;
    root.innerHTML = ksKeuBuildFullHTML(sess, ctx);
}
window.ksKeuRefreshUI = ksKeuRefreshUI;

function ksKeuRenderPage(sess, ctx) {
    window._ksKeuLastCtx = { sess, ctx };
    window._ksKeuState.editAccess = false;
    return `<div id="ks-keu-root">${ksKeuBuildFullHTML(sess, ctx)}</div>`;
}

// Daftarkan semua alias rute Keuangan agar langsung cocok dengan kepsek-portal.js
window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};
window.KEPSEK_PAGE_RENDERERS['/kepsek/keuangan'] = ksKeuRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/keuangan-anggaran'] = ksKeuRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/keuangan-dan-anggaran'] = ksKeuRenderPage;