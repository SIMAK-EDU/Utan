/* =========================================================
   TAHAP 52: HALAMAN MONITORING & EVALUASI (MONEV) SEKOLAH
   - MESIN AGREGASI DATA NYATA LINTAS 6 MODUL (EVIDENCE-BASED)
   - SUB-TAB 1: INDEKS MUTU 5 PILAR, PERSENTASE REALISASI PROGRAM,
                GRAFIK SVG TARGET VS REALISASI, INDIKATOR TRAFFIC
                LIGHT & PENALTI TANPA BUKTI (NO-EVIDENCE GUARD)
   ========================================================= */

const KS_MONEV_DB_KEY = 'kepsek_monev_v1';

// Kait modular untuk Tahap 53 (Instrumen Monitoring & Evaluasi CIPP) & Tahap 54 (Temuan, RTL & Laporan)
window.KEPSEK_MONEV_TAB_RENDERERS = window.KEPSEK_MONEV_TAB_RENDERERS || {};

window._ksMonevState = {
    activeTab: 'realisasi', // 'realisasi' | 'instrumen' | 'temuan' | 'laporan'
    editConfig: false,
    filterJenis: 'all',     // 'all' | 'RKT' | 'RKS_GANJIL' | 'RKS_GENAP' | 'prioritas'
    filterLight: 'all',     // 'all' | 'optimal' | 'percepatan' | 'kritis' | 'no_bukti'
    search: ''
};
window._ksMonevLastCtx = null;

// =========================================================
// 1. HELPER ESCAPE, FORMAT & PENYIMPANAN PER SEKOLAH (schoolId)
// =========================================================
function mvEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function mvFormatWaktu(isoStr) {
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

function mvFormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof pkFormatTanggal === 'function') return pkFormatTanggal(dateStr);
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    return dateStr;
}

function ksMonevReadAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(KS_MONEV_DB_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + KS_MONEV_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function ksMonevWriteAll(mapObj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(KS_MONEV_DB_KEY, mapObj);
        } else {
            localStorage.setItem('edusmart_' + KS_MONEV_DB_KEY, JSON.stringify(mapObj));
        }
    } catch (e) {
        console.error('[Tahap 52 - Simpan Monev]', e);
    }
}

function ksMonevGetSchoolStore(schoolId) {
    const all = ksMonevReadAll();
    const cur = (schoolId && all[schoolId]) ? all[schoolId] : {};
    return {
        config: {
            periode: 'Semester Ganjil 2026/2027',
            tahunPelajaran: '2026/2027',
            semester: 'Ganjil',
            ambangOptimal: 85,
            ambangPercepatan: 60,
            configured: false,
            updatedAt: '',
            ...(cur.config || {})
        },
        // Disiapkan terstruktur untuk Tahap 53 & Tahap 54
        monitoringAspek: Array.isArray(cur.monitoringAspek) ? cur.monitoringAspek : null,
        evaluasiAspek:   Array.isArray(cur.evaluasiAspek) ? cur.evaluasiAspek : null,
        monitoringRecords: (cur.monitoringRecords && typeof cur.monitoringRecords === 'object') ? cur.monitoringRecords : {},
        evaluasiRecords:   (cur.evaluasiRecords && typeof cur.evaluasiRecords === 'object') ? cur.evaluasiRecords : {},
        findings: Array.isArray(cur.findings) ? cur.findings : [],
        rtlList:  Array.isArray(cur.rtlList) ? cur.rtlList : []
    };
}
window.ksMonevGetSchoolStore = ksMonevGetSchoolStore;

function ksMonevSaveSchoolStore(schoolId, store) {
    if (!schoolId) return;
    const all = ksMonevReadAll();
    all[schoolId] = store;
    ksMonevWriteAll(all);
}
window.ksMonevSaveSchoolStore = ksMonevSaveSchoolStore;

function ksMonevGetTrafficLight(pct, cfg) {
    const opt = Math.max(60, Math.min(100, Number(cfg?.ambangOptimal) || 85));
    const med = Math.max(30, Math.min(opt - 5, Number(cfg?.ambangPercepatan) || 60));

    if (pct === null || pct === undefined || !isFinite(Number(pct))) {
        return { code: 'kosong', label: 'Belum Ada Data', short: 'Belum Data', cls: 'mv-tl-none', color: '#94a3b8', ico: '⚪' };
    }
    const n = Number(pct);
    if (n >= opt) {
        return { code: 'optimal', label: 'Tercapai Optimal', short: 'Optimal', cls: 'mv-tl-green', color: '#059669', ico: '🟢' };
    }
    if (n >= med) {
        return { code: 'percepatan', label: 'Perlu Percepatan', short: 'Percepatan', cls: 'mv-tl-amber', color: '#d97706', ico: '🟡' };
    }
    return { code: 'kritis', label: 'Kritis / Belum Tercapai', short: 'Kritis', cls: 'mv-tl-red', color: '#dc2626', ico: '🔴' };
}
window.ksMonevGetTrafficLight = ksMonevGetTrafficLight;

// =========================================================
// 2. MESIN AGREGASI BUKTI NYATA LINTAS 6 MODUL AKTIF
//    (DIEKSPOR UNTUK TAHAP 52, 53 & 54)
// =========================================================
function ksMonevCollectAllMetrics(ctx) {
    const schoolId = ctx.school.id;
    const store = ksMonevGetSchoolStore(schoolId);
    const cfg = store.config;

    // ---------------------------------------------------------
    // PILAR 1: REALISASI PROGRAM KERJA (RKT / RKS / PRIORITAS)
    // ---------------------------------------------------------
    const prokerStore = typeof ksProkerGetSchoolStore === 'function'
        ? ksProkerGetSchoolStore(schoolId)
        : { programs: [] };
    const staffList = typeof ksProkerGetSchoolStaffOptions === 'function'
        ? ksProkerGetSchoolStaffOptions(ctx)
        : [];
    const staffMap = new Map(staffList.map(s => [s.id, s]));

    const programs = (prokerStore.programs || []).map(p => {
        const m = typeof ksProkerComputeMetrics === 'function'
            ? ksProkerComputeMetrics(p)
            : { status: p.status || 'belum', statusMeta: { label: 'Belum', cls: 'pk-st-belum', ico: '⏳' }, progress: 0, indTotal: 0, indTercapai: 0, indBerjalan: 0, buktiCount: 0, fotoCount: 0, logCount: 0, daysLeft: null, isOverdue: false, isDueSoon: false };

        const freshStaff = p.picId ? staffMap.get(p.picId) : null;
        const picNameLive = freshStaff ? freshStaff.nama : (p.picName || 'Kepala Sekolah');
        const picTugasLive = freshStaff ? freshStaff.tugas : (p.picTugas || '');

        // No-Evidence Guard: progres >= 40% tetapi belum punya 1 pun bukti & logbook
        const hasEvidenceOrLog = (m.buktiCount + m.logCount) > 0;
        const noEvidenceFlag = m.progress >= 40 && !hasEvidenceOrLog;

        // Skor Efektif Ketercapaian (jika tidak didukung bukti sama sekali, maksimal status kuning)
        const light = ksMonevGetTrafficLight(m.progress, cfg);
        const effectiveLight = (noEvidenceFlag && light.code === 'optimal')
            ? { code: 'percepatan', label: 'Perlu Bukti Dukung', short: 'Tanpa Bukti', cls: 'mv-tl-amber', color: '#d97706', ico: '🟡' }
            : light;

        const monRec = store.monitoringRecords?.[p.id] || null;
        const evalRec = store.evaluasiRecords?.[p.id] || null;

        return {
            ...p,
            picNameLive,
            picTugasLive,
            metrics: m,
            hasEvidenceOrLog,
            noEvidenceFlag,
            light: effectiveLight,
            monRec,
            evalRec
        };
    });

    const totalProker = programs.length;
    const avgProkerPct = totalProker > 0
        ? Math.round(programs.reduce((a, b) => a + b.metrics.progress, 0) / totalProker)
        : null;
    const prokerSelesai = programs.filter(p => p.metrics.status === 'selesai').length;
    const prokerTerlambat = programs.filter(p => p.metrics.isOverdue).length;
    const prokerTanpaBukti = programs.filter(p => p.noEvidenceFlag).length;
    const totalBuktiProker = programs.reduce((a, b) => a + b.metrics.buktiCount, 0);
    const totalIndProker = programs.reduce((a, b) => a + b.metrics.indTotal, 0);
    const totalIndTercapai = programs.reduce((a, b) => a + b.metrics.indTercapai, 0);

    // Agregat per Jenis Rencana (RKT, RKS Ganjil, RKS Genap, Prioritas)
    const calcGroupAvg = (arr) => arr.length > 0
        ? Math.round(arr.reduce((a, b) => a + b.metrics.progress, 0) / arr.length)
        : null;

    const prokerByJenis = [
        { key: 'RKT',        label: 'RKT (Tahunan)',     list: programs.filter(p => p.jenis === 'RKT') },
        { key: 'RKS_GANJIL', label: 'RKS Ganjil',        list: programs.filter(p => p.jenis === 'RKS_GANJIL') },
        { key: 'RKS_GENAP',  label: 'RKS Genap',         list: programs.filter(p => p.jenis === 'RKS_GENAP') },
        { key: 'PRIORITAS',  label: 'Program Prioritas', list: programs.filter(p => p.isPrioritas) }
    ].map(g => ({
        ...g,
        count: g.list.length,
        selesai: g.list.filter(x => x.metrics.status === 'selesai').length,
        avg: calcGroupAvg(g.list)
    }));

    // ---------------------------------------------------------
    // PILAR 2: KURIKULUM & ADMINISTRASI PEMBELAJARAN (TAHAP 43–45)
    // ---------------------------------------------------------
    const kurStore = typeof ksKurGetSchoolStore === 'function'
        ? ksKurGetSchoolStore(schoolId)
        : { kurikulum: {}, kaldik: {}, cpList: [], submissions: [] };
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const activeTeachers = users.filter(u =>
        u.schoolId === schoolId && u.role === 'guru' && u.status !== 'nonaktif' && u.status !== 'pending'
    );

    const hasKsp = Boolean(kurStore?.kurikulum?.file?.fileId);
    const hasKaldik = Boolean(kurStore?.kaldik?.file?.fileId);
    const jmlCp = Array.isArray(kurStore?.cpList) ? kurStore.cpList.length : 0;
    const subs = Array.isArray(kurStore?.submissions) ? kurStore.submissions : [];

    let conflictCount = 0;
    let jadwalTerisiCount = 0;
    try {
        if (typeof kur44CollectTeacherSchedules === 'function') {
            const jRes = kur44CollectTeacherSchedules(ctx);
            conflictCount = (jRes.globalConflicts || []).length;
            jadwalTerisiCount = (jRes.teacherCards || []).filter(c => c.slots.length > 0).length;
        }
    } catch (e) {}

    let guruProtaCount = 0, guruProsemCount = 0, guruPerangkatCount = 0;
    activeTeachers.forEach(t => {
        const mySubs = subs.filter(s => s.teacherId === t.id);
        if (mySubs.some(s => s.category === 'prota')) guruProtaCount++;
        if (mySubs.some(s => s.category === 'prosem')) guruProsemCount++;
        if (mySubs.some(s => s.category === 'perangkat')) guruPerangkatCount++;
    });

    const kurParts = [];
    kurParts.push(hasKsp ? 100 : 0);
    kurParts.push(hasKaldik ? 100 : 0);
    kurParts.push(jmlCp > 0 ? Math.min(100, jmlCp * 25) : 0);
    if (activeTeachers.length > 0) {
        const pctPerangkat = Math.round(((guruProtaCount + guruProsemCount + guruPerangkatCount) / (activeTeachers.length * 3)) * 100);
        const pctJadwal = Math.round((jadwalTerisiCount / activeTeachers.length) * 100);
        kurParts.push(pctPerangkat);
        kurParts.push(Math.max(0, pctJadwal - (conflictCount * 15)));
    }
    const kurikulumPct = kurParts.length > 0
        ? Math.round(kurParts.reduce((a, b) => a + b, 0) / kurParts.length)
        : null;

    // ---------------------------------------------------------
    // PILAR 3: SUPERVISI AKADEMIK (TAHAP 46–48)
    // ---------------------------------------------------------
    let supTotalGuru = activeTeachers.length;
    let supSudah = 0;
    let supTerjadwal = 0;
    let supAvgSkor = null;
    let supCukupKurang = 0;
    let supTeachers = [];

    try {
        if (typeof ksSupGetSchoolTeachers === 'function') {
            const supPack = ksSupGetSchoolTeachers(ctx);
            supTeachers = supPack.teachers || [];
            supTotalGuru = supTeachers.length;
            supSudah = supTeachers.filter(t => t.supStatus === 'sudah').length;
            supTerjadwal = supTeachers.filter(t => t.supStatus === 'terjadwal').length;
            const doneScores = supTeachers
                .filter(t => t.finalResult?.locked && isFinite(Number(t.finalResult.skorAkhir)))
                .map(t => Number(t.finalResult.skorAkhir));
            if (doneScores.length > 0) {
                supAvgSkor = Math.round(doneScores.reduce((a, b) => a + b, 0) / doneScores.length);
            }
            supCukupKurang = supTeachers.filter(t =>
                t.finalResult?.locked && (t.finalResult.predikat === 'Cukup' || t.finalResult.predikat === 'Kurang')
            ).length;
        }
    } catch (e) {}

    const supPctCakupan = supTotalGuru > 0 ? Math.round((supSudah / supTotalGuru) * 100) : null;
    const supervisiPct = supPctCakupan !== null
        ? (supAvgSkor !== null ? Math.round(supPctCakupan * 0.6 + supAvgSkor * 0.4) : supPctCakupan)
        : null;

    // ---------------------------------------------------------
    // PILAR 4: CAPAIAN BELAJAR PESERTA DIDIK & EWS (TAHAP 41–42)
    // ---------------------------------------------------------
    let pdPack = null;
    try {
        if (typeof ksPdCollectAllData === 'function') {
            pdPack = ksPdCollectAllData(ctx);
        }
    } catch (e) {}

    const totalSiswa = pdPack?.stats?.totalSiswa || 0;
    const kktp = pdPack?.kktp || 75;
    const siswaDinilai = (pdPack?.students || []).filter(s => s.avg !== null);
    const siswaTuntas = siswaDinilai.filter(s => s.tuntas);
    const pctTuntasKktp = siswaDinilai.length > 0
        ? Math.round((siswaTuntas.length / siswaDinilai.length) * 100)
        : null;
    const avgNilaiSekolah = pdPack?.stats?.avgNilaiSekolah ?? null;
    const totalEws = pdPack?.stats?.totalBerisiko || 0;
    const siswaHadirPct = pdPack?.stats?.avgHadirSekolah ?? null;

    // ---------------------------------------------------------
    // PILAR 5: KEDISIPLINAN KEHADIRAN (GTK TAHAP 39 + SISWA)
    // ---------------------------------------------------------
    let gtkHadirPct = null;
    let gtkHariEfektif = 0;
    try {
        if (
            typeof gtkAttGetSchoolStore === 'function' &&
            typeof gtkAttGetEffectiveDates === 'function' &&
            typeof gtkAttComputeSummaryForItem === 'function'
        ) {
            const attStore = gtkAttGetSchoolStore(schoolId);
            const today = typeof gtkAttLocalDateStr === 'function' ? gtkAttLocalDateStr() : new Date().toISOString().slice(0, 10);
            const effDates = gtkAttGetEffectiveDates(attStore.config.startDate, today, attStore.config);
            gtkHariEfektif = effDates.length;
            const logs = typeof gtkLogGetSchoolLogs === 'function' ? gtkLogGetSchoolLogs(schoolId) : [];
            const logsByUser = new Map();
            logs.forEach(l => {
                if (!logsByUser.has(l.userId)) logsByUser.set(l.userId, []);
                logsByUser.get(l.userId).push(l);
            });

            const pctList = [];
            activeTeachers.forEach(t => {
                const sm = gtkAttComputeSummaryForItem({ id: t.id, lastLoginAt: t.lastLoginAt }, effDates, attStore.records, logsByUser);
                if (sm.totalEfektif > 0 && (sm.H + sm.DL + sm.I + sm.S + sm.A) > 0) {
                    pctList.push(sm.persen);
                }
            });
            if (pctList.length > 0) {
                gtkHadirPct = Math.round(pctList.reduce((a, b) => a + b, 0) / pctList.length);
            }
        }
    } catch (e) {}

    const hadirParts = [gtkHadirPct, siswaHadirPct].filter(v => v !== null);
    const kehadiranGabunganPct = hadirParts.length > 0
        ? Math.round(hadirParts.reduce((a, b) => a + b, 0) / hadirParts.length)
        : null;

    // ---------------------------------------------------------
    // GABUNGKAN 5 PILAR MUTU & HITUNG INDEKS MUTU SEKOLAH (0–100)
    // ---------------------------------------------------------
    const pillars = [
        {
            id: 'proker',
            icon: '📋',
            label: 'Realisasi Program Kerja',
            pct: avgProkerPct,
            weight: 30,
            route: '/kepsek/program-kerja',
            evidenceText: totalProker > 0
                ? `${prokerSelesai}/${totalProker} selesai • ${totalIndTercapai}/${totalIndProker} indikator • ${totalBuktiProker} bukti`
                : 'Belum ada program kerja RKT/RKS yang dibuat',
            light: ksMonevGetTrafficLight(avgProkerPct, cfg)
        },
        {
            id: 'kurikulum',
            icon: '📘',
            label: 'Kurikulum & Administrasi',
            pct: kurikulumPct,
            weight: 20,
            route: '/kepsek/kurikulum-pembelajaran',
            evidenceText: `KSP:${hasKsp ? '✓' : '—'} • Kaldik:${hasKaldik ? '✓' : '—'} • ${jmlCp} CP • ${conflictCount} bentrok jadwal`,
            light: ksMonevGetTrafficLight(kurikulumPct, cfg)
        },
        {
            id: 'supervisi',
            icon: '🏅',
            label: 'Supervisi Akademik',
            pct: supervisiPct,
            weight: 20,
            route: '/kepsek/supervisi-akademik',
            evidenceText: supTotalGuru > 0
                ? `${supSudah}/${supTotalGuru} guru selesai (${supTerjadwal} terjadwal)${supAvgSkor !== null ? ' • Skor ' + supAvgSkor : ''}`
                : 'Belum ada akun guru terdaftar',
            light: ksMonevGetTrafficLight(supervisiPct, cfg)
        },
        {
            id: 'akademik',
            icon: '🎓',
            label: 'Capaian Belajar (KKTP)',
            pct: pctTuntasKktp,
            weight: 15,
            route: '/kepsek/manajemen-peserta-didik',
            evidenceText: siswaDinilai.length > 0
                ? `${siswaTuntas.length}/${siswaDinilai.length} tuntas KKTP ≥ ${kktp} • Rata2 ${String(avgNilaiSekolah).replace('.', ',')} • ${totalEws} EWS`
                : `${totalSiswa} siswa terdaftar • Menunggu input nilai`,
            light: ksMonevGetTrafficLight(pctTuntasKktp, cfg)
        },
        {
            id: 'kehadiran',
            icon: '🕒',
            label: 'Kedisiplinan Kehadiran',
            pct: kehadiranGabunganPct,
            weight: 15,
            route: '/kepsek/manajemen-gtk',
            evidenceText: `GTK: ${gtkHadirPct !== null ? gtkHadirPct + '%' : '—'} • Siswa: ${siswaHadirPct !== null ? siswaHadirPct + '%' : '—'}`,
            light: ksMonevGetTrafficLight(kehadiranGabunganPct, cfg)
        }
    ];

    const validPillars = pillars.filter(p => p.pct !== null);
    const totalWeight = validPillars.reduce((a, b) => a + b.weight, 0);
    const schoolQualityIndex = totalWeight > 0
        ? Math.round(validPillars.reduce((a, b) => a + (b.pct * b.weight), 0) / totalWeight)
        : null;
    const indexLight = ksMonevGetTrafficLight(schoolQualityIndex, cfg);

    return {
        store,
        cfg,
        pillars,
        schoolQualityIndex,
        indexLight,
        programs,
        prokerByJenis,
        prokerStats: {
            totalProker,
            avgProkerPct,
            prokerSelesai,
            prokerTerlambat,
            prokerTanpaBukti,
            totalBuktiProker,
            totalIndProker,
            totalIndTercapai,
            cntOptimal: programs.filter(p => p.light.code === 'optimal').length,
            cntPercepatan: programs.filter(p => p.light.code === 'percepatan').length,
            cntKritis: programs.filter(p => p.light.code === 'kritis').length
        },
        auditRaw: {
            activeTeachers,
            hasKsp,
            hasKaldik,
            jmlCp,
            conflictCount,
            jadwalTerisiCount,
            guruProtaCount,
            guruProsemCount,
            guruPerangkatCount,
            supTeachers,
            supTotalGuru,
            supSudah,
            supTerjadwal,
            supAvgSkor,
            supCukupKurang,
            pdPack,
            totalSiswa,
            kktp,
            pctTuntasKktp,
            avgNilaiSekolah,
            totalEws,
            siswaHadirPct,
            gtkHadirPct,
            gtkHariEfektif
        }
    };
}
window.ksMonevCollectAllMetrics = ksMonevCollectAllMetrics;

// =========================================================
// 3. RENDER HALAMAN UTAMA MONITORING & EVALUASI (4 SUB-TAB)
// =========================================================
function ksMonevBuildFullHTML(sess, ctx) {
    const pack = ksMonevCollectAllMetrics(ctx);
    const st = window._ksMonevState;
    const store = pack.store;

    const jmlMonDone = Object.keys(store.monitoringRecords || {}).filter(k => store.monitoringRecords[k]?.locked).length;
    const jmlEvalDone = Object.keys(store.evaluasiRecords || {}).filter(k => store.evaluasiRecords[k]?.locked).length;
    const jmlTemuan = (store.findings || []).length;
    const jmlRtl = (store.rtlList || []).length;

    const tabs = [
        { id: 'realisasi', label: '📊 Realisasi & Ketercapaian',      badge: pack.schoolQualityIndex !== null ? `${pack.schoolQualityIndex}%` : '' },
        { id: 'instrumen', label: '📋 Instrumen Monev & CIPP',         badge: typeof window.KEPSEK_MONEV_TAB_RENDERERS.instrumen === 'function' ? `${jmlMonDone + jmlEvalDone}` : 'Tahap 53' },
        { id: 'temuan',    label: '🔎 Temuan, Analisis & Rekomendasi', badge: typeof window.KEPSEK_MONEV_TAB_RENDERERS.temuan === 'function' ? (jmlTemuan > 0 ? String(jmlTemuan) : '') : 'Tahap 54' },
        { id: 'laporan',   label: '🚀 Tindak Lanjut & Laporan',        badge: typeof window.KEPSEK_MONEV_TAB_RENDERERS.laporan === 'function' ? (jmlRtl > 0 ? String(jmlRtl) : '') : 'Tahap 54' }
    ];

    let tabHTML = '';
    if (st.activeTab === 'realisasi') {
        tabHTML = ksMonevBuildTabRealisasiHTML(sess, ctx, pack);
    } else if (st.activeTab === 'instrumen') {
        tabHTML = typeof window.KEPSEK_MONEV_TAB_RENDERERS.instrumen === 'function'
            ? window.KEPSEK_MONEV_TAB_RENDERERS.instrumen(sess, ctx, pack)
            : ksMonevBuildUpcomingHTML(
                '📋',
                'Instrumen Monitoring Proses & Instrumen Evaluasi Dampak (Model CIPP)',
                'Tahap 53',
                'Menyediakan rubrik Monitoring Proses (5 dimensi) dan Evaluasi Dampak CIPP (Context, Input, Process, Product) lengkap dengan panel bukti sistem langsung di sebelahnya, kustomisasi butir instrumen manual, serta penetapan keputusan keberlanjutan program.'
            );
    } else if (st.activeTab === 'temuan') {
        tabHTML = typeof window.KEPSEK_MONEV_TAB_RENDERERS.temuan === 'function'
            ? window.KEPSEK_MONEV_TAB_RENDERERS.temuan(sess, ctx, pack)
            : ksMonevBuildUpcomingHTML(
                '🔎',
                'Mesin Pindai Temuan Otomatis, Analisis Akar Masalah & Rekomendasi Perbaikan',
                'Tahap 54',
                'Memindai otomatis seluruh data lintas 6 modul untuk menemukan program terlambat, kelas di bawah KKTP, bentrok jadwal, guru belum supervisi, dan siswa EWS — lengkap dengan Analisis Akar Masalah 5-Faktor dan draf Rekomendasi Perbaikan.'
            );
    } else if (st.activeTab === 'laporan') {
        tabHTML = typeof window.KEPSEK_MONEV_TAB_RENDERERS.laporan === 'function'
            ? window.KEPSEK_MONEV_TAB_RENDERERS.laporan(sess, ctx, pack)
            : ksMonevBuildUpcomingHTML(
                '🚀',
                'Pelacak Tindak Lanjut (RTL) Terhubung ke Guru & Generator Laporan Monev Otomatis',
                'Tahap 54',
                'Mengubah rekomendasi perbaikan menjadi aksi nyata RTL yang muncul di Dashboard Guru PIC, fitur konversi 1-klik ke Program Kerja RKS semester berikutnya, serta cetak Laporan Monev Otomatis utuh siap arsip pengawas.'
            );
    }

    return `
        <!-- Pita Indeks Mutu Sekolah Berbasis Bukti Lintas 6 Modul -->
        <section class="ks-mv52-hero-card no-print">
            <div class="ks-mv52-hero-left">
                <span class="ks-hero-eyebrow" style="background:rgba(16,185,129,0.2); border-color:rgba(16,185,129,0.45); color:#a7f3d0;">
                    EVIDENCE-BASED MONEV • ${mvEsc(pack.cfg.periode.toUpperCase())}
                </span>
                <h2>Indeks Ketercapaian Mutu — ${mvEsc(ctx.school.nama)}</h2>
                <p>
                    Dihitung secara otomatis dan objektif dari bukti nyata pada <strong>6 Modul Aktif</strong>
                    (Program Kerja, Kurikulum, Supervisi Akademik, Capaian Belajar KKTP, dan Kehadiran GTK & Siswa).
                </p>
                <div class="ks-mv52-hero-pills">
                    <span>🟢 Optimal: <strong>${pack.prokerStats.cntOptimal}</strong></span>
                    <span>🟡 Percepatan: <strong>${pack.prokerStats.cntPercepatan}</strong></span>
                    <span>🔴 Kritis: <strong>${pack.prokerStats.cntKritis}</strong></span>
                    ${pack.prokerStats.prokerTanpaBukti > 0
                        ? `<span style="background:rgba(251,191,36,0.22); border-color:#fbbf24; color:#fef3c7;">⚠️ ${pack.prokerStats.prokerTanpaBukti} Tanpa Bukti Dukung</span>`
                        : ''}
                </div>
            </div>

            <div class="ks-mv52-hero-gauge">
                <div class="ks-mv52-gauge-ring" style="--mv-pct:${pack.schoolQualityIndex ?? 0}; --mv-col:${pack.indexLight.color};">
                    <div class="ks-mv52-gauge-inner">
                        <strong>${pack.schoolQualityIndex !== null ? pack.schoolQualityIndex + '%' : '—'}</strong>
                        <span>${mvEsc(pack.indexLight.short)}</span>
                    </div>
                </div>
                <small>Standar Optimal ≥ ${pack.cfg.ambangOptimal}%</small>
            </div>
        </section>

        <nav class="ks-gtk-tabs no-print" role="tablist" aria-label="Sub-Menu Monitoring dan Evaluasi">
            ${tabs.map(t => `
                <button type="button" role="tab"
                    class="ks-gtk-tab-btn ${st.activeTab === t.id ? 'active' : ''}"
                    onclick="ksMonevSwitchTab('${t.id}')">
                    <span>${t.label}</span>
                    ${t.badge ? `<em class="ks-gtk-tab-badge ${t.badge.startsWith('Tahap') ? 'is-soon' : ''}">${t.badge}</em>` : ''}
                </button>
            `).join('')}
        </nav>

        <div id="ks-monev-tab-panel">
            ${tabHTML}
        </div>

        <div id="ks-monev-modal-root"></div>
    `;
}

function ksMonevBuildUpcomingHTML(icon, title, tahapLabel, desc) {
    return `
        <section class="ks-placeholder-card">
            <div class="ks-ph-header">
                <div class="ks-ph-icon" style="background:#d1fae5; color:#047857;">${icon}</div>
                <div class="ks-ph-meta">
                    <div class="ks-ph-badges">
                        <span class="ks-dev-pill">⏳ Siap Diaktifkan pada ${mvEsc(tahapLabel)}</span>
                    </div>
                    <h2>${mvEsc(title)}</h2>
                    <p>${mvEsc(desc)}</p>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 4. GRAFIK BATANG SVG TARGET (100%) VS REALISASI PER KATEGORI
// =========================================================
function mvBuildTargetVsRealSvgHTML(groups, cfg) {
    const W = 620, H = 220;
    const padL = 42, padR = 20, padT = 24, padB = 46;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const n = groups.length;
    const colW = plotW / Math.max(1, n);

    const optY = padT + plotH - (Math.max(0, Math.min(100, cfg.ambangOptimal)) / 100) * plotH;

    const gridHTML = [0, 25, 50, 75, 100].map(v => {
        const y = padT + plotH - (v / 100) * plotH;
        return `
            <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />
            <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="#64748b">${v}%</text>
        `;
    }).join('');

    const barsHTML = groups.map((g, i) => {
        const cx = padL + colW * i + colW / 2;
        const barW = Math.min(48, colW * 0.42);
        const val = g.avg !== null ? g.avg : 0;
        const hReal = (val / 100) * plotH;
        const yReal = padT + plotH - hReal;
        const light = ksMonevGetTrafficLight(g.avg, cfg);

        return `
            <g>
                <title>${mvEsc(g.label)}: ${g.avg !== null ? g.avg + '% (' + g.selesai + '/' + g.count + ' selesai)' : 'Belum ada program'}</title>
                <!-- Bayangan Target 100% -->
                <rect x="${cx - barW / 2}" y="${padT}" width="${barW}" height="${plotH}" rx="6" fill="#f1f5f9" stroke="#e2e8f0" stroke-width="1" />
                <!-- Batang Realisasi -->
                ${g.avg !== null ? `
                    <rect x="${cx - barW / 2}" y="${yReal}" width="${barW}" height="${Math.max(4, hReal)}" rx="6" fill="${light.color}" />
                ` : ''}
                <text x="${cx}" y="${Math.max(14, yReal - 6)}" text-anchor="middle" font-size="11" font-weight="800" fill="#0f172a">
                    ${g.avg !== null ? g.avg + '%' : '—'}
                </text>
                <text x="${cx}" y="${padT + plotH + 17}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">
                    ${mvEsc(g.label)}
                </text>
                <text x="${cx}" y="${padT + plotH + 31}" text-anchor="middle" font-size="9.5" fill="#64748b">
                    ${g.count} prog (${g.selesai} selesai)
                </text>
            </g>
        `;
    }).join('');

    return `
        <div class="ks-pd-svg-wrap">
            <svg viewBox="0 0 ${W} ${H}" class="ks-pd-svg" role="img" aria-label="Grafik Target vs Realisasi Program Kerja">
                ${gridHTML}
                ${barsHTML}
                <!-- Garis Batas Ambang Optimal -->
                <line x1="${padL}" y1="${optY}" x2="${W - padR}" y2="${optY}" stroke="#059669" stroke-width="1.6" stroke-dasharray="5,4" />
                <text x="${W - padR}" y="${optY - 5}" text-anchor="end" font-size="9.5" font-weight="800" fill="#047857">
                    Target Optimal (${cfg.ambangOptimal}%)
                </text>
            </svg>
        </div>
    `;
}

// =========================================================
// 5. SUB-TAB 1: REALISASI & INDIKATOR KETERCAPAIAN PROGRAM
// =========================================================
function ksMonevBuildTabRealisasiHTML(sess, ctx, pack) {
    const st = window._ksMonevState;
    const cfg = pack.cfg;
    const q = (st.search || '').trim().toLowerCase();

    const filteredProgs = pack.programs.filter(p => {
        if (st.filterJenis === 'prioritas' && !p.isPrioritas) return false;
        if (['RKT', 'RKS_GANJIL', 'RKS_GENAP'].includes(st.filterJenis) && p.jenis !== st.filterJenis) return false;
        if (st.filterLight === 'no_bukti' && !p.noEvidenceFlag) return false;
        if (['optimal', 'percepatan', 'kritis'].includes(st.filterLight) && p.light.code !== st.filterLight) return false;
        if (q) {
            const hay = `${p.nama} ${p.bidang} ${p.picNameLive} ${p.targetKegiatan}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    // A. PENGATURAN STANDAR AMBANG BATAS KETERCAPAIAN (SIMPAN & KUNCI)
    const configCardHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>⚙️ Standar Ambang Ketercapaian Monev (Traffic Light)</h3>
                        ${cfg.configured && !st.editConfig
                            ? `<span class="ks-pf-lock-badge is-locked">🔒 Terkunci • Disimpan ${mvEsc(mvFormatWaktu(cfg.updatedAt))}</span>`
                            : (st.editConfig
                                ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Edit Standar</span>`
                                : `<span class="ks-pf-lock-badge is-empty">⚙️ Bawaan (Optimal ≥ 85% • Percepatan ≥ 60%)</span>`)}
                    </div>
                    <p>Menentukan klasifikasi warna ketercapaian program dan pilar mutu sekolah secara objektif.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    ${!st.editConfig ? `
                        <button type="button" class="ks-pf-edit-btn" onclick="ksMonevToggleEditConfig(true)">
                            ✏️ Atur Standar Monev
                        </button>
                    ` : ''}
                    <button type="button" class="ks-btn-primary" onclick="window.print()">
                        🖨️ Cetak Rekap Realisasi
                    </button>
                </div>
            </div>

            ${st.editConfig ? `
                <form onsubmit="ksMonevSimpanConfig(event)">
                    <div class="ks-pf-grid-3">
                        <div class="form-group">
                            <label for="mv-cfg-tp">Tahun Pelajaran *</label>
                            <input type="text" id="mv-cfg-tp" class="form-control" value="${mvEsc(cfg.tahunPelajaran)}" required>
                        </div>
                        <div class="form-group">
                            <label for="mv-cfg-sem">Semester *</label>
                            <select id="mv-cfg-sem" class="form-control">
                                <option value="Ganjil" ${cfg.semester === 'Ganjil' ? 'selected' : ''}>Ganjil</option>
                                <option value="Genap" ${cfg.semester === 'Genap' ? 'selected' : ''}>Genap</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="mv-cfg-opt">Batas 🟢 Optimal (%) *</label>
                            <input type="number" id="mv-cfg-opt" class="form-control" min="65" max="100" value="${mvEsc(cfg.ambangOptimal)}" required>
                        </div>
                    </div>
                    <div class="ks-pf-grid-2">
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="mv-cfg-med">Batas Minimal 🟡 Perlu Percepatan (%) *</label>
                            <input type="number" id="mv-cfg-med" class="form-control" min="30" max="90" value="${mvEsc(cfg.ambangPercepatan)}" required>
                            <span class="field-hint">Di bawah angka ini otomatis masuk kategori 🔴 Kritis.</span>
                        </div>
                        <div class="form-group" style="margin-bottom:0; display:flex; align-items:flex-end; justify-content:flex-end; gap:8px;">
                            <button type="button" class="ks-btn-outline" onclick="ksMonevToggleEditConfig(false)">Batal</button>
                            <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Standar</button>
                        </div>
                    </div>
                </form>
            ` : `
                <div class="ks-pf-sj-meta" style="margin-bottom:0;">
                    <span>📆 Periode: <strong>${mvEsc(cfg.periode)}</strong></span>
                    <span>🟢 Optimal: <strong>≥ ${cfg.ambangOptimal}%</strong></span>
                    <span>🟡 Perlu Percepatan: <strong>${cfg.ambangPercepatan}% – ${cfg.ambangOptimal - 1}%</strong></span>
                    <span>🔴 Kritis: <strong>&lt; ${cfg.ambangPercepatan}%</strong></span>
                    <span>🛡️ Penjaga Bukti: <strong>Aktif (No-Evidence Guard)</strong></span>
                </div>
            `}
        </section>
    `;

    // B. 5 PILAR MUTU OPERASIONAL SEKOLAH (SINKRON LINTAS MODUL)
    const pillarsHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row"><h3>🏛️ 5 Pilar Indikator Mutu Operasional Sekolah</h3></div>
                    <p>Setiap pilar menghitung ketercapaian otomatis dari bukti riil pada modul terkait. Klik kartu untuk membuka sumber datanya.</p>
                </div>
            </div>

            <div class="ks-mv52-pillar-grid">
                ${pack.pillars.map(pl => `
                    <article class="ks-mv52-pillar-card ${pl.light.cls}" onclick="ksNavigate('${mvEsc(pl.route)}')">
                        <div class="ks-mv52-pl-top">
                            <span class="ks-mv52-pl-ico">${pl.icon}</span>
                            <span class="ks-mv52-tl-pill ${pl.light.cls}">${pl.light.ico} ${mvEsc(pl.light.short)}</span>
                        </div>
                        <h4>${mvEsc(pl.label)}</h4>
                        <div class="ks-mv52-pl-num">
                            <strong>${pl.pct !== null ? pl.pct + '%' : '—'}</strong>
                            <small>Bobot ${pl.weight}%</small>
                        </div>
                        <div class="ks-att-pct-track" style="margin:6px 0 8px;">
                            <div class="ks-att-pct-fill" style="width:${pl.pct ?? 0}%; background:${pl.light.color};"></div>
                        </div>
                        <p class="ks-mv52-pl-ev">${mvEsc(pl.evidenceText)}</p>
                    </article>
                `).join('')}
            </div>
        </section>
    `;

    // C. GRAFIK TARGET VS REALISASI + RINGKASAN KETERCAPAIAN PROGRAM
    const chartAndStatsHTML = `
        <div class="ks-pk49-dash-grid no-print" style="margin-bottom:16px;">
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row"><h3>📈 Grafik Target (100%) vs Realisasi Program</h3></div>
                        <p>Perbandingan rata-rata capaian RKT, RKS Ganjil, RKS Genap, dan Program Prioritas.</p>
                    </div>
                </div>
                ${mvBuildTargetVsRealSvgHTML(pack.prokerByJenis, cfg)}
            </section>

            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row"><h3>🛡️ Audit Bukti & Kepatuhan Realisasi</h3></div>
                        <p>Memastikan persentase ketercapaian didukung indikator dan bukti dokumentasi nyata.</p>
                    </div>
                </div>

                <div class="ks-mv52-audit-stats">
                    <div class="ks-mv52-as-row">
                        <span>Total Program Kerja Terpantau</span>
                        <strong>${pack.prokerStats.totalProker} Program</strong>
                    </div>
                    <div class="ks-mv52-as-row">
                        <span>Rata-rata Persentase Realisasi</span>
                        <strong style="color:#059669;">${pack.prokerStats.avgProkerPct !== null ? pack.prokerStats.avgProkerPct + '%' : '—'}</strong>
                    </div>
                    <div class="ks-mv52-as-row">
                        <span>Indikator Keberhasilan Tercapai</span>
                        <strong>${pack.prokerStats.totalIndTercapai} / ${pack.prokerStats.totalIndProker} Butir</strong>
                    </div>
                    <div class="ks-mv52-as-row">
                        <span>Total Bukti Dokumentasi Masuk</span>
                        <strong>${pack.prokerStats.totalBuktiProker} File</strong>
                    </div>
                    <div class="ks-mv52-as-row">
                        <span>Program Melewati Jadwal</span>
                        <strong style="${pack.prokerStats.prokerTerlambat > 0 ? 'color:#dc2626;' : 'color:#059669;'}">${pack.prokerStats.prokerTerlambat} Program</strong>
                    </div>
                    <div class="ks-mv52-as-row">
                        <span>Peringatan Tanpa Bukti (No-Evidence)</span>
                        <strong style="${pack.prokerStats.prokerTanpaBukti > 0 ? 'color:#d97706;' : 'color:#059669;'}">${pack.prokerStats.prokerTanpaBukti} Program</strong>
                    </div>
                </div>

                ${pack.prokerStats.prokerTanpaBukti > 0 ? `
                    <div class="ks-att-cross-alert" style="margin-top:12px; margin-bottom:0;">
                        ⚠️ Ditemukan <strong>${pack.prokerStats.prokerTanpaBukti} program</strong> dengan progres ≥ 40% tetapi belum melampirkan bukti dokumentasi/logbook. Statusnya otomatis ditahan pada <strong>🟡 Perlu Bukti Dukung</strong> hingga bukti diunggah.
                    </div>
                ` : ''}
            </section>
        </div>
    `;

    // D. TABEL INDIKATOR KETERCAPAIAN PER PROGRAM KERJA (LAYAR + CETAK)
    const tableCardHTML = `
        <div class="ks-pf-print-head">
            <h1>REKAPITULASI REALISASI & INDIKATOR KETERCAPAIAN PROGRAM SEKOLAH</h1>
            <h2>${mvEsc(ctx.school.nama)} (NPSN: ${mvEsc(ctx.school.npsn)})</h2>
            <p>
                Periode: ${mvEsc(cfg.periode)} • Indeks Mutu Sekolah: <strong>${pack.schoolQualityIndex !== null ? pack.schoolQualityIndex + '%' : '-'}</strong>
                • Standar Optimal ≥ ${cfg.ambangOptimal}% • Dicetak: ${mvEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}
            </p>
        </div>

        <section class="ks-pf-card">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📋 Matriks Persentase Realisasi & Indikator Ketercapaian Program</h3>
                        <span class="ks-pf-lock-badge is-locked">${filteredProgs.length} Program</span>
                    </div>
                    <p>Data realisasi ditarik otomatis dari modul <strong>Program Kerja Kepala Sekolah</strong> beserta rincian indikator dan bukti dokumentasinya.</p>
                </div>
            </div>

            <div class="ks-gtk-filter-row no-print" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-mv52-search"
                    placeholder="🔍 Cari nama program, bidang, atau penanggung jawab..."
                    value="${mvEsc(st.search)}"
                    oninput="ksMonevSetFilter('search', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksMonevSetFilter('filterJenis', this.value)">
                    <option value="all" ${st.filterJenis === 'all' ? 'selected' : ''}>Semua Jenis (${pack.programs.length})</option>
                    <option value="prioritas" ${st.filterJenis === 'prioritas' ? 'selected' : ''}>⭐ Program Prioritas</option>
                    <option value="RKT" ${st.filterJenis === 'RKT' ? 'selected' : ''}>RKT (Tahunan)</option>
                    <option value="RKS_GANJIL" ${st.filterJenis === 'RKS_GANJIL' ? 'selected' : ''}>RKS Ganjil</option>
                    <option value="RKS_GENAP" ${st.filterJenis === 'RKS_GENAP' ? 'selected' : ''}>RKS Genap</option>
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksMonevSetFilter('filterLight', this.value)">
                    <option value="all" ${st.filterLight === 'all' ? 'selected' : ''}>Semua Ketercapaian</option>
                    <option value="optimal" ${st.filterLight === 'optimal' ? 'selected' : ''}>🟢 Optimal (≥ ${cfg.ambangOptimal}%)</option>
                    <option value="percepatan" ${st.filterLight === 'percepatan' ? 'selected' : ''}>🟡 Perlu Percepatan</option>
                    <option value="kritis" ${st.filterLight === 'kritis' ? 'selected' : ''}>🔴 Kritis (&lt; ${cfg.ambangPercepatan}%)</option>
                    <option value="no_bukti" ${st.filterLight === 'no_bukti' ? 'selected' : ''}>⚠️ Tanpa Bukti Dukung</option>
                </select>
            </div>

            ${filteredProgs.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:26px;">
                    ${pack.programs.length === 0
                        ? `Belum ada program kerja yang terdaftar di <strong>Program Kerja Kepala Sekolah</strong>. <button type="button" class="ks-kur45-link-inline" onclick="ksNavigate('/kepsek/program-kerja')">Buka Program Kerja untuk menyusun RKT/RKS →</button>`
                        : 'Tidak ada program kerja yang cocok dengan filter ketercapaian Anda.'}
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:36px;" class="col-center">No</th>
                                <th style="min-width:205px;">Nama Program & Jenis</th>
                                <th style="width:145px;">PIC & Tenggat</th>
                                <th style="width:110px;" class="col-center">Indikator</th>
                                <th style="width:110px;" class="col-center">Bukti Dukung</th>
                                <th style="width:135px;">Realisasi (%)</th>
                                <th style="width:145px;" class="col-center">Ketercapaian</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filteredProgs.map((p, idx) => {
                                const m = p.metrics;
                                const jMeta = (typeof KS_PROKER_JENIS !== 'undefined' && KS_PROKER_JENIS[p.jenis])
                                    ? KS_PROKER_JENIS[p.jenis]
                                    : { short: p.jenis, cls: 'jenis-rkt' };
                                return `
                                    <tr>
                                        <td class="col-center">${idx + 1}</td>
                                        <td>
                                            <strong>${p.isPrioritas ? '⭐ ' : ''}${mvEsc(p.nama)}</strong>
                                            <div class="siswa-cell-sub">${mvEsc(jMeta.short)} • ${mvEsc(p.bidang)}</div>
                                            ${p.noEvidenceFlag ? `<div class="ks-mv52-noev-tag">⚠️ Progres Belum Didukung Bukti</div>` : ''}
                                        </td>
                                        <td>
                                            <strong>${mvEsc(p.picNameLive)}</strong>
                                            <div class="siswa-cell-sub">${mvEsc(mvFormatTanggal(p.tanggalSelesai))}</div>
                                            ${m.isOverdue ? `<div class="siswa-cell-sub" style="color:#dc2626; font-weight:700;">Terlambat ${Math.abs(m.daysLeft)} hr</div>` : ''}
                                        </td>
                                        <td class="col-center">
                                            <strong>${m.indTercapai} / ${m.indTotal}</strong>
                                            <div class="siswa-cell-sub">${m.indBerjalan > 0 ? m.indBerjalan + ' berjalan' : 'butir'}</div>
                                        </td>
                                        <td class="col-center">
                                            <strong>${m.buktiCount} file</strong>
                                            <div class="siswa-cell-sub">${m.fotoCount} foto • ${m.logCount} log</div>
                                        </td>
                                        <td>
                                            <div class="ks-att-pct-wrap">
                                                <strong>${m.progress}%</strong>
                                                <div class="ks-att-pct-track">
                                                    <div class="ks-att-pct-fill" style="width:${m.progress}%; background:${p.light.color};"></div>
                                                </div>
                                            </div>
                                        </td>
                                        <td class="col-center">
                                            <span class="ks-mv52-tl-pill ${p.light.cls}">${p.light.ico} ${mvEsc(p.light.label)}</span>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </section>

        <div class="ks-pkg-print-sign ks-pd42-print-only">
            <div>
                <p>Mengetahui,<br>Kepala ${mvEsc(ctx.school.nama)}</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${mvEsc(syncedKepsek.nama)}</strong>
            </div>
        </div>
    `;

    return configCardHTML + pillarsHTML + chartAndStatsHTML + tableCardHTML;
}

// =========================================================
// 6. AKSI PENGATURAN, FILTER, NAVIGASI & REGISTRASI ROUTER
// =========================================================
function ksMonevToggleEditConfig(flag) {
    window._ksMonevState.editConfig = Boolean(flag);
    ksMonevRefreshUI();
}

function ksMonevSimpanConfig(event) {
    event.preventDefault();
    if (!window._ksMonevLastCtx) return;
    const { sess, ctx } = window._ksMonevLastCtx;
    const store = ksMonevGetSchoolStore(ctx.school.id);

    const tp = (document.getElementById('mv-cfg-tp')?.value || '2026/2027').trim();
    const sem = document.getElementById('mv-cfg-sem')?.value || 'Ganjil';
    const opt = Math.max(65, Math.min(100, Number(document.getElementById('mv-cfg-opt')?.value || 85)));
    const med = Math.max(30, Math.min(opt - 5, Number(document.getElementById('mv-cfg-med')?.value || 60)));

    store.config = {
        ...store.config,
        tahunPelajaran: tp,
        semester: sem,
        periode: `Semester ${sem} ${tp}`,
        ambangOptimal: opt,
        ambangPercepatan: med,
        configured: true,
        updatedAt: new Date().toISOString()
    };

    ksMonevSaveSchoolStore(ctx.school.id, store);
    window._ksMonevState.editConfig = false;
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Atur Standar Monev', 'Portal Kepala Sekolah', `Optimal ≥ ${opt}% • Percepatan ≥ ${med}% (${store.config.periode})`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Standar ambang batas Monev berhasil disimpan dan dikunci.', 'success');
    ksMonevRefreshUI();
}

function ksMonevSwitchTab(tabId) {
    window._ksMonevState.activeTab = tabId;
    ksMonevRefreshUI();
}
window.ksMonevSwitchTab = ksMonevSwitchTab;

function ksMonevSetFilter(key, val) {
    window._ksMonevState[key] = val;
    ksMonevRefreshUI();
    if (key === 'search') {
        const inp = document.querySelector('.ks-mv52-search');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksMonevTutupModal() {
    const root = document.getElementById('ks-monev-modal-root');
    if (root) root.innerHTML = '';
}
window.ksMonevTutupModal = ksMonevTutupModal;

function ksMonevRefreshUI() {
    const root = document.getElementById('ks-monev-root');
    if (!root || !window._ksMonevLastCtx) return;
    const { sess, ctx } = window._ksMonevLastCtx;
    root.innerHTML = ksMonevBuildFullHTML(sess, ctx);
}
window.ksMonevRefreshUI = ksMonevRefreshUI;

function ksMonevRenderPage(sess, ctx) {
    window._ksMonevLastCtx = { sess, ctx };
    window._ksMonevState.editConfig = false;
    return `<div id="ks-monev-root">${ksMonevBuildFullHTML(sess, ctx)}</div>`;
}

window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};
window.KEPSEK_PAGE_RENDERERS['/kepsek/monev'] = ksMonevRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/monitoring-evaluasi'] = ksMonevRenderPage;