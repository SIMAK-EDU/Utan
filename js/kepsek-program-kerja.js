/* =========================================================
   TAHAP 49: HALAMAN PROGRAM KERJA KEPALA SEKOLAH
   - SUB-TAB 1: DASHBOARD GRAFIK SVG (DONAT & BATANG) + RADAR TENGGAT
   - SUB-TAB 2: PENGELOLAAN RKT, RKS (GANJIL/GENAP), PRIORITAS,
                TARGET, JADWAL, TAUTAN MISI & DELEGASI PIC GURU
   - SIMPAN & KUNCI PER PROGRAM + CETAK MATRIKS HEMAT TINTA
   ========================================================= */

const KS_PROKER_DB_KEY = 'kepsek_program_kerja_v1';

const KS_PROKER_JENIS = {
    RKT:        { code: 'RKT',        label: 'Rencana Kerja Tahunan (RKT)', short: 'RKT (Tahunan)', cls: 'jenis-rkt' },
    RKS_GANJIL: { code: 'RKS_GANJIL', label: 'Rencana Kerja Semester Ganjil', short: 'RKS Ganjil',  cls: 'jenis-rks1' },
    RKS_GENAP:  { code: 'RKS_GENAP',  label: 'Rencana Kerja Semester Genap',  short: 'RKS Genap',   cls: 'jenis-rks2' }
};

const KS_PROKER_BIDANG_PRESET = [
    'Kurikulum & Pembelajaran',
    'Kesiswaan, Karakter & Ekstrakurikuler',
    'Pengembangan Guru & Tendik (HBG)',
    'Sarana, Prasarana & Digitalisasi',
    'Lingkungan & Program Sekolah Hijau',
    'Humas, Komite & Kemitraan',
    'Tata Kelola, Akreditasi & Mutu'
];

const KS_PROKER_TARGET_PRESET = [
    'Terlaksana 100% sesuai jadwal dengan bukti dokumentasi lengkap',
    'Seluruh rombel (Kelas I–VI) berpartisipasi aktif dalam program',
    'Minimal 85% peserta didik / guru mencapai indikator target',
    'Tersusun dokumen administrasi & laporan evaluasi resmi',
    'Terwujud peningkatan mutu lingkungan & budaya positif sekolah'
];

// Kait modular untuk Tahap 50 (Indikator & Ruang Kerja Guru) dan Tahap 51 (Galeri Bukti & Verifikasi)
window.KEPSEK_PROKER_TAB_RENDERERS = window.KEPSEK_PROKER_TAB_RENDERERS || {};

window._ksProkerState = {
    activeTab: 'rencana',   // 'ringkasan' | 'rencana' | 'pantauan' | 'bukti'
    filterJenis: 'all',     // 'all' | 'RKT' | 'RKS_GANJIL' | 'RKS_GENAP' | 'prioritas'
    filterStatus: 'all',    // 'all' | 'belum' | 'berjalan' | 'menunggu_verifikasi' | 'selesai' | 'terlambat'
    filterPicId: 'all',
    search: '',
    editPeriode: false
};
window._ksProkerLastCtx = null;

// =========================================================
// 1. HELPER ESCAPE, TANGGAL LOKAL & PENYIMPANAN PER SEKOLAH
// =========================================================
function pkEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function pkTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function pkParseDate(dateStr) {
    const [y, m, d] = String(dateStr || '').split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
}

function pkDiffDays(targetDateStr) {
    const t = pkParseDate(targetDateStr);
    const now = pkParseDate(pkTodayStr());
    if (!t || !now) return null;
    return Math.round((t.getTime() - now.getTime()) / (24 * 60 * 60 * 1000));
}

function pkFormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    const dt = pkParseDate(dateStr);
    if (!dt) return dateStr;
    try {
        return dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
        return dateStr;
    }
}

function pkFormatWaktu(isoStr) {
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

function ksProkerReadAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(KS_PROKER_DB_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + KS_PROKER_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function ksProkerWriteAll(mapObj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(KS_PROKER_DB_KEY, mapObj);
        } else {
            localStorage.setItem('edusmart_' + KS_PROKER_DB_KEY, JSON.stringify(mapObj));
        }
    } catch (e) {
        console.error('[Tahap 49 - Simpan Program Kerja]', e);
    }
}

function ksProkerGetSchoolStore(schoolId) {
    const all = ksProkerReadAll();
    const cur = (schoolId && all[schoolId]) ? all[schoolId] : {};
    return {
        config: {
            tahunPelajaran: '2026/2027',
            semesterAktif: 'Ganjil',
            updatedAt: '',
            ...(cur.config || {})
        },
        programs: Array.isArray(cur.programs) ? cur.programs : []
    };
}
window.ksProkerGetSchoolStore = ksProkerGetSchoolStore;

function ksProkerSaveSchoolStore(schoolId, store) {
    if (!schoolId) return;
    const all = ksProkerReadAll();
    all[schoolId] = store;
    ksProkerWriteAll(all);
}
window.ksProkerSaveSchoolStore = ksProkerSaveSchoolStore;

// =========================================================
// 2. KUMPULKAN DAFTAR GURU PIC, MISI SEKOLAH & METRIK PROGRES
// =========================================================
function ksProkerGetSchoolStaffOptions(ctx) {
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const classes = Array.isArray(ctx.classes) ? ctx.classes : [];
    const out = [];

    users
        .filter(u => u.schoolId === ctx.school.id && u.role === 'guru' && u.status !== 'nonaktif' && u.status !== 'pending')
        .forEach(u => {
            const isMapel = u.subRole === 'Guru Mapel';
            const cls = classes.find(c => c.id === u.classId);
            const tugas = isMapel
                ? `Guru ${u.mapelDiampu || 'Mapel'}`
                : (cls ? `Wali ${cls.namaKelas}` : `Guru Kelas ${u.kelasDiampu || ''}`);
            out.push({ id: u.id, nama: u.nama, tugas, roleType: isMapel ? 'guru_mapel' : 'guru_kelas', hasAccount: true });
        });

    // Sertakan Tendik non-akun dari Manajemen GTK jika sudah ditambahkan
    if (typeof ksGtkGetSchoolStore === 'function') {
        const gtkStore = ksGtkGetSchoolStore(ctx.school.id);
        (gtkStore.tendik || []).forEach(td => {
            out.push({ id: td.id, nama: td.nama, tugas: td.jabatan || 'Tenaga Kependidikan', roleType: 'tendik', hasAccount: false });
        });
    }

    return out;
}
window.ksProkerGetSchoolStaffOptions = ksProkerGetSchoolStaffOptions;

function ksProkerGetSchoolMissions(schoolId) {
    try {
        if (typeof ksProfilGetData === 'function') {
            const p = ksProfilGetData(schoolId);
            const misi = Array.isArray(p?.vmt?.misi) ? p.vmt.misi : [];
            const tujuan = Array.isArray(p?.vmt?.tujuan) ? p.vmt.tujuan : [];
            return { misi, tujuan };
        }
    } catch (e) {}
    return { misi: [], tujuan: [] };
}

function ksProkerComputeMetrics(prog) {
    const indicators = Array.isArray(prog?.indicators) ? prog.indicators : [];
    const evidences = Array.isArray(prog?.evidences) ? prog.evidences : [];
    const logbook = Array.isArray(prog?.logbook) ? prog.logbook : [];

    const indTotal = indicators.length;
    const indTercapai = indicators.filter(i => i.status === 'tercapai').length;
    const indBerjalan = indicators.filter(i => i.status === 'berjalan').length;

    const status = prog?.status || 'belum';
    let progress = 0;

    if (status === 'selesai') {
        progress = 100;
    } else if (indTotal > 0) {
        const sumScore = indicators.reduce((acc, it) => {
            if (it.status === 'tercapai') return acc + 100;
            if (it.status === 'berjalan') return acc + 50;
            return acc;
        }, 0);
        progress = Math.round(sumScore / indTotal);
        if (status === 'berjalan' && progress === 0) progress = 10;
    } else if (status === 'menunggu_verifikasi') {
        progress = 95;
    } else if (status === 'berjalan') {
        progress = 25;
    }

    const daysLeft = prog?.tanggalSelesai ? pkDiffDays(prog.tanggalSelesai) : null;
    const isOverdue = Boolean(daysLeft !== null && daysLeft < 0 && status !== 'selesai');
    const isDueSoon = Boolean(!isOverdue && daysLeft !== null && daysLeft >= 0 && daysLeft <= 7 && status !== 'selesai');

    const statusMetaMap = {
        belum:               { code: 'belum',               label: 'Belum Dimulai',       cls: 'pk-st-belum',    color: '#94a3b8', ico: '⏳' },
        berjalan:            { code: 'berjalan',            label: 'Sedang Dilaksanakan', cls: 'pk-st-berjalan', color: '#2563eb', ico: '🔄' },
        menunggu_verifikasi: { code: 'menunggu_verifikasi', label: 'Menunggu Verifikasi', cls: 'pk-st-verify',   color: '#d97706', ico: '📨' },
        selesai:             { code: 'selesai',             label: 'Selesai Terverifikasi', cls: 'pk-st-selesai', color: '#059669', ico: '✅' }
    };

    return {
        status,
        statusMeta: statusMetaMap[status] || statusMetaMap.belum,
        progress,
        indTotal,
        indTercapai,
        indBerjalan,
        buktiCount: evidences.length,
        fotoCount: evidences.filter(e => e.jenis === 'foto').length,
        logCount: logbook.length,
        daysLeft,
        isOverdue,
        isDueSoon
    };
}
window.ksProkerComputeMetrics = ksProkerComputeMetrics;

// =========================================================
// 3. RENDER HALAMAN UTAMA PROGRAM KERJA KEPALA SEKOLAH
// =========================================================
function ksProkerBuildFullHTML(sess, ctx) {
    const store = ksProkerGetSchoolStore(ctx.school.id);
    const staffList = ksProkerGetSchoolStaffOptions(ctx);
    const staffMap = new Map(staffList.map(s => [s.id, s]));
    const st = window._ksProkerState;

    // Perkaya setiap program dengan metrik & nama PIC terkini
    const enriched = store.programs.map(p => {
        const freshStaff = p.picId ? staffMap.get(p.picId) : null;
        return {
            ...p,
            picNameLive: freshStaff ? freshStaff.nama : (p.picName || 'Kepala Sekolah'),
            picTugasLive: freshStaff ? freshStaff.tugas : (p.picTugas || ''),
            metrics: ksProkerComputeMetrics(p)
        };
    });

    const total = enriched.length;
    const jmlPrioritas = enriched.filter(p => p.isPrioritas).length;
    const jmlBerjalan = enriched.filter(p => p.metrics.status === 'berjalan' || p.metrics.status === 'menunggu_verifikasi').length;
    const jmlSelesai = enriched.filter(p => p.metrics.status === 'selesai').length;
    const jmlTerlambat = enriched.filter(p => p.metrics.isOverdue).length;
    const totalBukti = enriched.reduce((a, b) => a + b.metrics.buktiCount, 0);
    const avgProgres = total > 0 ? Math.round(enriched.reduce((a, b) => a + b.metrics.progress, 0) / total) : 0;

    const tabs = [
        { id: 'ringkasan', label: '📊 Ringkasan & Grafik',       badge: total > 0 ? `${avgProgres}%` : '' },
        { id: 'rencana',   label: '📋 RKT, RKS & Prioritas',     badge: String(total) },
        { id: 'pantauan',  label: '🎯 Indikator & Delegasi Guru', badge: typeof window.KEPSEK_PROKER_TAB_RENDERERS.pantauan === 'function' ? '' : 'Tahap 50' },
        { id: 'bukti',     label: '🖼️ Galeri Bukti & Verifikasi', badge: typeof window.KEPSEK_PROKER_TAB_RENDERERS.bukti === 'function' ? (totalBukti > 0 ? String(totalBukti) : '') : 'Tahap 51' }
    ];

    let tabHTML = '';
    if (st.activeTab === 'ringkasan') {
        tabHTML = ksProkerBuildTabRingkasanHTML(sess, ctx, store, enriched, staffList);
    } else if (st.activeTab === 'rencana') {
        tabHTML = ksProkerBuildTabRencanaHTML(sess, ctx, store, enriched, staffList);
    } else if (st.activeTab === 'pantauan') {
        tabHTML = typeof window.KEPSEK_PROKER_TAB_RENDERERS.pantauan === 'function'
            ? window.KEPSEK_PROKER_TAB_RENDERERS.pantauan(sess, ctx, store, enriched, staffList)
            : ksProkerBuildUpcomingHTML(
                '🎯',
                'Indikator Keberhasilan Dinamis & Ruang Kerja Program Guru',
                'Tahap 50',
                'Guru yang Anda tunjuk sebagai Penanggung Jawab akan menerima kartu tugas otomatis di Dashboard Guru, menyusun butir indikator keberhasilan sesuai kondisi sekolah, menandai status Sedang Dilaksanakan/Tercapai, mengisi logbook, dan mengunggah bukti kegiatan secara langsung.'
            );
    } else if (st.activeTab === 'bukti') {
        tabHTML = typeof window.KEPSEK_PROKER_TAB_RENDERERS.bukti === 'function'
            ? window.KEPSEK_PROKER_TAB_RENDERERS.bukti(sess, ctx, store, enriched, staffList)
            : ksProkerBuildUpcomingHTML(
                '🖼️',
                'Galeri Bukti Dokumentasi, Verifikasi Selesai & Laporan Realisasi',
                'Tahap 51',
                'Menampilkan galeri foto kegiatan dan dokumen pendukung (PDF/DOCX/Excel) per program lengkap dengan pembaca file EduDocViewer, tombol Verifikasi Selesai / Arahan Kepala Sekolah, serta cetak laporan realisasi program kerja.'
            );
    }

    return `
        <section class="ks-gtk-kpi-strip no-print">
            <div class="ks-gtk-kpi">
                <span>Total Program Kerja</span>
                <strong>${total}</strong>
                <small>⭐ ${jmlPrioritas} Prioritas • TP ${pkEsc(store.config.tahunPelajaran)}</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Rata-rata Realisasi</span>
                <strong style="color:#059669;">${avgProgres}%</strong>
                <small>Dihitung otomatis dari indikator guru</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Berjalan & Selesai</span>
                <strong>${jmlBerjalan} <small style="display:inline; font-size:0.86rem; color:#059669;">• ${jmlSelesai} Selesai</small></strong>
                <small>${jmlTerlambat > 0 ? `⚠️ ${jmlTerlambat} melewati jadwal` : '✓ Tidak ada yang terlambat'}</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Bukti Dokumentasi</span>
                <strong>${totalBukti}</strong>
                <small>Foto & dokumen pendukung terkumpul</small>
            </div>
        </section>

        <nav class="ks-gtk-tabs no-print" role="tablist" aria-label="Sub-Menu Program Kerja Kepala Sekolah">
            ${tabs.map(t => `
                <button type="button" role="tab"
                    class="ks-gtk-tab-btn ${st.activeTab === t.id ? 'active' : ''}"
                    onclick="ksProkerSwitchTab('${t.id}')">
                    <span>${t.label}</span>
                    ${t.badge ? `<em class="ks-gtk-tab-badge ${t.badge.startsWith('Tahap') ? 'is-soon' : ''}">${t.badge}</em>` : ''}
                </button>
            `).join('')}
        </nav>

        <div id="ks-proker-tab-panel">
            ${tabHTML}
        </div>

        <div id="ks-proker-modal-root"></div>
    `;
}

function ksProkerBuildUpcomingHTML(icon, title, tahapLabel, desc) {
    return `
        <section class="ks-placeholder-card">
            <div class="ks-ph-header">
                <div class="ks-ph-icon" style="background:#d1fae5; color:#047857;">${icon}</div>
                <div class="ks-ph-meta">
                    <div class="ks-ph-badges">
                        <span class="ks-dev-pill">⏳ Siap Diaktifkan pada ${pkEsc(tahapLabel)}</span>
                    </div>
                    <h2>${pkEsc(title)}</h2>
                    <p>${pkEsc(desc)}</p>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 4. SUB-TAB 1: DASHBOARD GRAFIK SVG (DONAT & BATANG) + RADAR TENGGAT
// =========================================================
function pkBuildDonutSvgHTML(segments, total) {
    const size = 186;
    const cx = size / 2, cy = size / 2, r = 64;
    const circ = 2 * Math.PI * r;

    if (total === 0) {
        return `
            <svg viewBox="0 0 ${size} ${size}" class="ks-pk49-donut-svg" role="img" aria-label="Belum ada program kerja">
                <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#e2e8f0" stroke-width="22" />
                <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="22" font-weight="800" fill="#64748b">0</text>
                <text x="${cx}" y="${cy + 16}" text-anchor="middle" font-size="11" font-weight="700" fill="#94a3b8">Program</text>
            </svg>
        `;
    }

    let offset = 0;
    const arcs = segments.filter(s => s.count > 0).map(s => {
        const dash = (s.count / total) * circ;
        const arc = `
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none"
                stroke="${s.color}" stroke-width="22"
                stroke-dasharray="${dash.toFixed(2)} ${(circ - dash).toFixed(2)}"
                stroke-dashoffset="${(-offset).toFixed(2)}"
                transform="rotate(-90 ${cx} ${cy})">
                <title>${pkEsc(s.label)}: ${s.count} program (${Math.round((s.count / total) * 100)}%)</title>
            </circle>
        `;
        offset += dash;
        return arc;
    }).join('');

    const selesaiCnt = segments.find(s => s.key === 'selesai')?.count || 0;
    const pctSelesai = Math.round((selesaiCnt / total) * 100);

    return `
        <svg viewBox="0 0 ${size} ${size}" class="ks-pk49-donut-svg" role="img" aria-label="Distribusi Status Program Kerja">
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#f1f5f9" stroke-width="22" />
            ${arcs}
            <text x="${cx}" y="${cy - 4}" text-anchor="middle" font-size="24" font-weight="900" fill="#0f172a">${pctSelesai}%</text>
            <text x="${cx}" y="${cy + 15}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#64748b">Selesai (${selesaiCnt}/${total})</text>
        </svg>
    `;
}

function ksProkerBuildTabRingkasanHTML(sess, ctx, store, enriched, staffList) {
    const total = enriched.length;
    const cntSelesai = enriched.filter(p => p.metrics.status === 'selesai').length;
    const cntVerify = enriched.filter(p => p.metrics.status === 'menunggu_verifikasi').length;
    const cntBerjalan = enriched.filter(p => p.metrics.status === 'berjalan' && !p.metrics.isOverdue).length;
    const cntTerlambat = enriched.filter(p => p.metrics.isOverdue).length;
    const cntBelum = enriched.filter(p => p.metrics.status === 'belum' && !p.metrics.isOverdue).length;

    const segments = [
        { key: 'selesai',   label: 'Selesai Terverifikasi', count: cntSelesai,   color: '#059669' },
        { key: 'verify',    label: 'Menunggu Verifikasi',   count: cntVerify,    color: '#d97706' },
        { key: 'berjalan',  label: 'Sedang Dilaksanakan',   count: cntBerjalan,  color: '#2563eb' },
        { key: 'terlambat', label: 'Melewati Jadwal',       count: cntTerlambat, color: '#dc2626' },
        { key: 'belum',     label: 'Belum Dimulai',         count: cntBelum,     color: '#cbd5e1' }
    ];

    // Radar Tenggat Waktu (Terlambat atau <= 7 hari lagi)
    const radarList = enriched
        .filter(p => p.metrics.isOverdue || p.metrics.isDueSoon)
        .sort((a, b) => (a.metrics.daysLeft ?? 999) - (b.metrics.daysLeft ?? 999));

    // Ringkasan Delegasi per Penanggung Jawab (PIC)
    const picMap = new Map();
    enriched.forEach(p => {
        const key = p.picId || '__kepsek__';
        if (!picMap.has(key)) {
            picMap.set(key, { id: key, nama: p.picNameLive, tugas: p.picTugasLive, total: 0, selesai: 0, sumPct: 0, bukti: 0 });
        }
        const row = picMap.get(key);
        row.total++;
        if (p.metrics.status === 'selesai') row.selesai++;
        row.sumPct += p.metrics.progress;
        row.bukti += p.metrics.buktiCount;
    });
    const picSummaries = Array.from(picMap.values()).map(r => ({
        ...r,
        avgPct: r.total > 0 ? Math.round(r.sumPct / r.total) : 0
    })).sort((a, b) => b.total - a.total);

    // Grafik Batang Progres per Program (Prioritas di atas, maks 10 terbaru)
    const sortedForBars = [...enriched]
        .sort((a, b) => (b.isPrioritas ? 1 : 0) - (a.isPrioritas ? 1 : 0) || b.metrics.progress - a.metrics.progress)
        .slice(0, 12);

    return `
        <div class="ks-pk49-dash-grid">
            <!-- Kartu 1: Grafik Donat Status Pelaksanaan -->
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row"><h3>🍩 Distribusi Status Pelaksanaan</h3></div>
                        <p>Gambaran menyeluruh keterlaksanaan RKT, RKS & Program Prioritas.</p>
                    </div>
                </div>

                <div class="ks-pk49-donut-layout">
                    ${pkBuildDonutSvgHTML(segments, total)}
                    <div class="ks-pk49-donut-legend">
                        ${segments.map(s => `
                            <div class="ks-pk49-leg-row">
                                <span class="ks-pk49-leg-dot" style="background:${s.color};"></span>
                                <span class="ks-pk49-leg-lbl">${pkEsc(s.label)}</span>
                                <strong>${s.count}</strong>
                            </div>
                        `).join('')}
                    </div>
                </div>
            </section>

            <!-- Kartu 2: Radar Tenggat Waktu -->
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row">
                            <h3>⏰ Radar Tenggat Waktu</h3>
                            <span class="ks-pf-lock-badge ${radarList.length > 0 ? 'is-editing' : 'is-locked'}">${radarList.length} Perhatian</span>
                        </div>
                        <p>Program yang mendekati batas jadwal (≤ 7 hari) atau melewati target selesai.</p>
                    </div>
                </div>

                ${radarList.length === 0 ? `
                    <div class="ks-pf-empty-box" style="padding:26px;">
                        ${total === 0
                            ? 'Belum ada program kerja yang dibuat. Klik tab <strong>📋 RKT, RKS & Prioritas</strong> untuk mulai menyusun.'
                            : '✅ Semua program kerja berada dalam koridor jadwal yang aman.'}
                    </div>
                ` : `
                    <div class="ks-pk49-radar-list">
                        ${radarList.slice(0, 6).map(p => `
                            <div class="ks-pk49-radar-item ${p.metrics.isOverdue ? 'is-late' : 'is-soon'}">
                                <div style="flex:1; min-width:0;">
                                    <strong>${p.isPrioritas ? '⭐ ' : ''}${pkEsc(p.nama)}</strong>
                                    <div class="siswa-cell-sub">PIC: ${pkEsc(p.picNameLive)} • Progres ${p.metrics.progress}%</div>
                                </div>
                                <span class="ks-pk49-due-pill ${p.metrics.isOverdue ? 'is-late' : 'is-soon'}">
                                    ${p.metrics.isOverdue
                                        ? `Terlambat ${Math.abs(p.metrics.daysLeft)} hr`
                                        : (p.metrics.daysLeft === 0 ? 'Jatuh Tempo Hari Ini' : `${p.metrics.daysLeft} hari lagi`)}
                                </span>
                            </div>
                        `).join('')}
                    </div>
                `}
            </section>
        </div>

        <!-- Kartu 3: Grafik Batang Horizontal Progres Per Program -->
        <section class="ks-pf-card" style="margin-top:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row"><h3>📈 Grafik Progres Pelaksanaan Per Program</h3></div>
                    <p>Menampilkan persentase capaian berdasarkan status pelaksanaan dan butir indikator keberhasilan dari Guru Penanggung Jawab.</p>
                </div>
                <button type="button" class="ks-btn-primary no-print" onclick="ksProkerBukaModalProgram('')">
                    + Tambah Program Kerja
                </button>
            </div>

            ${sortedForBars.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:24px;">
                    Belum ada program kerja untuk ditampilkan pada grafik. Klik <strong>+ Tambah Program Kerja</strong> untuk membuat RKT, RKS, atau Program Prioritas pertama.
                </div>
            ` : `
                <div class="ks-pk49-bar-list">
                    ${sortedForBars.map(p => {
                        const m = p.metrics;
                        const jMeta = KS_PROKER_JENIS[p.jenis] || KS_PROKER_JENIS.RKT;
                        const fillCol = m.status === 'selesai' ? '#059669' : (m.isOverdue ? '#dc2626' : (m.progress >= 60 ? '#2563eb' : '#f59e0b'));
                        return `
                            <div class="ks-pk49-bar-row">
                                <div class="ks-pk49-bar-meta">
                                    <div class="ks-pk49-bar-title">
                                        ${p.isPrioritas ? `<span class="ks-pk49-prio-mini">⭐ Prioritas</span>` : ''}
                                        <span class="ks-pk49-jenis-mini ${jMeta.cls}">${jMeta.short}</span>
                                        <strong>${pkEsc(p.nama)}</strong>
                                    </div>
                                    <div class="ks-pk49-bar-sub">
                                        <span>PIC: <strong>${pkEsc(p.picNameLive)}</strong></span>
                                        <span>• Indikator: ${m.indTercapai}/${m.indTotal}</span>
                                        <span>• Bukti: ${m.buktiCount}</span>
                                        <span class="ks-pk49-st-chip ${m.statusMeta.cls}">${m.statusMeta.ico} ${m.statusMeta.label}</span>
                                    </div>
                                </div>
                                <div class="ks-pk49-bar-right">
                                    <div class="ks-pk49-bar-track">
                                        <div class="ks-pk49-bar-fill" style="width:${Math.max(m.progress, 2)}%; background:${fillCol};"></div>
                                    </div>
                                    <strong>${m.progress}%</strong>
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `}
        </section>

        <!-- Kartu 4: Distribusi Beban Delegasi Penanggung Jawab (PIC) -->
        ${picSummaries.length > 0 ? `
            <section class="ks-pf-card" style="margin-top:16px;">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row"><h3>👥 Ringkasan Delegasi Guru Penanggung Jawab (PIC)</h3></div>
                        <p>Pemetaan jumlah program kerja dan rata-rata progres yang ditangani oleh masing-masing guru.</p>
                    </div>
                </div>
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:40px;" class="col-center">No</th>
                                <th>Nama Penanggung Jawab (PIC)</th>
                                <th style="width:110px;" class="col-center">Total Program</th>
                                <th style="width:100px;" class="col-center">Selesai</th>
                                <th style="width:100px;" class="col-center">Bukti Masuk</th>
                                <th style="width:165px;">Rata-rata Progres</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${picSummaries.map((r, idx) => `
                                <tr>
                                    <td class="col-center">${idx + 1}</td>
                                    <td>
                                        <strong>${pkEsc(r.nama)}</strong>
                                        ${r.tugas ? `<div class="siswa-cell-sub">${pkEsc(r.tugas)}</div>` : ''}
                                    </td>
                                    <td class="col-center"><strong>${r.total}</strong></td>
                                    <td class="col-center">${r.selesai}</td>
                                    <td class="col-center">${r.bukti}</td>
                                    <td>
                                        <div class="ks-att-pct-wrap">
                                            <strong>${r.avgPct}%</strong>
                                            <div class="ks-att-pct-track">
                                                <div class="ks-att-pct-fill ${r.avgPct >= 80 ? 'bar-great' : (r.avgPct >= 50 ? 'bar-good' : 'bar-warn')}" style="width:${r.avgPct}%;"></div>
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </section>
        ` : ''}
    `;
}

// =========================================================
// 5. SUB-TAB 2: PENGELOLAAN RKT, RKS & PROGRAM PRIORITAS
// =========================================================
function ksProkerBuildTabRencanaHTML(sess, ctx, store, enriched, staffList) {
    const st = window._ksProkerState;
    const q = (st.search || '').trim().toLowerCase();

    const filtered = enriched.filter(p => {
        if (st.filterJenis === 'prioritas' && !p.isPrioritas) return false;
        if (['RKT', 'RKS_GANJIL', 'RKS_GENAP'].includes(st.filterJenis) && p.jenis !== st.filterJenis) return false;
        if (st.filterStatus === 'terlambat' && !p.metrics.isOverdue) return false;
        if (['belum', 'berjalan', 'menunggu_verifikasi', 'selesai'].includes(st.filterStatus) && p.metrics.status !== st.filterStatus) return false;
        if (st.filterPicId !== 'all' && p.picId !== st.filterPicId) return false;
        if (q) {
            const hay = `${p.nama} ${p.bidang} ${p.targetKegiatan} ${p.picNameLive} ${p.deskripsi} ${p.jadwalKeterangan}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const jmlRkt = enriched.filter(p => p.jenis === 'RKT').length;
    const jmlRks1 = enriched.filter(p => p.jenis === 'RKS_GANJIL').length;
    const jmlRks2 = enriched.filter(p => p.jenis === 'RKS_GENAP').length;
    const jmlPrio = enriched.filter(p => p.isPrioritas).length;

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    return `
        <!-- Toolbar & Filter RKT / RKS / Prioritas -->
        <section class="ks-gtk-toolbar-card no-print">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
                <div class="ks-pd42-subpills" style="margin-bottom:0;">
                    <button type="button" class="ks-pd42-pill ${st.filterJenis === 'all' ? 'active' : ''}"
                        onclick="ksProkerSetFilter('filterJenis', 'all')">Semua (${enriched.length})</button>
                    <button type="button" class="ks-pd42-pill ${st.filterJenis === 'prioritas' ? 'active' : ''}"
                        onclick="ksProkerSetFilter('filterJenis', 'prioritas')">⭐ Prioritas (${jmlPrio})</button>
                    <button type="button" class="ks-pd42-pill ${st.filterJenis === 'RKT' ? 'active' : ''}"
                        onclick="ksProkerSetFilter('filterJenis', 'RKT')">RKT Tahunan (${jmlRkt})</button>
                    <button type="button" class="ks-pd42-pill ${st.filterJenis === 'RKS_GANJIL' ? 'active' : ''}"
                        onclick="ksProkerSetFilter('filterJenis', 'RKS_GANJIL')">RKS Ganjil (${jmlRks1})</button>
                    <button type="button" class="ks-pd42-pill ${st.filterJenis === 'RKS_GENAP' ? 'active' : ''}"
                        onclick="ksProkerSetFilter('filterJenis', 'RKS_GENAP')">RKS Genap (${jmlRks2})</button>
                </div>

                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-outline" onclick="ksProkerTogglePeriode(true)">
                        ⚙️ TP ${pkEsc(store.config.tahunPelajaran)}
                    </button>
                    <button type="button" class="ks-btn-primary" onclick="ksProkerBukaModalProgram('')">
                        + Tambah Program Kerja
                    </button>
                </div>
            </div>

            ${st.editPeriode ? `
                <form onsubmit="ksProkerSimpanPeriode(event)" style="padding:12px; margin-bottom:10px; border-radius:10px; background:#f8fafc; border:1px solid #cbd5e1;">
                    <div class="ks-pf-grid-3">
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="pk-cfg-tp">Tahun Pelajaran *</label>
                            <input type="text" id="pk-cfg-tp" class="form-control" value="${pkEsc(store.config.tahunPelajaran)}" required>
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="pk-cfg-sem">Semester Aktif</label>
                            <select id="pk-cfg-sem" class="form-control">
                                <option value="Ganjil" ${store.config.semesterAktif === 'Ganjil' ? 'selected' : ''}>Ganjil</option>
                                <option value="Genap" ${store.config.semesterAktif === 'Genap' ? 'selected' : ''}>Genap</option>
                            </select>
                        </div>
                        <div class="form-group" style="margin-bottom:0; display:flex; align-items:flex-end; gap:8px;">
                            <button type="submit" class="ks-btn-primary">💾 Simpan</button>
                            <button type="button" class="ks-btn-outline" onclick="ksProkerTogglePeriode(false)">Batal</button>
                        </div>
                    </div>
                </form>
            ` : ''}

            <div class="ks-gtk-filter-row">
                <input type="text" class="form-control ks-gtk-search ks-pk49-search"
                    placeholder="🔍 Cari nama program, bidang, target kegiatan, atau nama guru PIC..."
                    value="${pkEsc(st.search)}"
                    oninput="ksProkerSetFilter('search', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksProkerSetFilter('filterPicId', this.value)">
                    <option value="all" ${st.filterPicId === 'all' ? 'selected' : ''}>Semua Penanggung Jawab</option>
                    ${staffList.map(g => `<option value="${pkEsc(g.id)}" ${st.filterPicId === g.id ? 'selected' : ''}>${pkEsc(g.nama)}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksProkerSetFilter('filterStatus', this.value)">
                    <option value="all" ${st.filterStatus === 'all' ? 'selected' : ''}>Semua Status</option>
                    <option value="belum" ${st.filterStatus === 'belum' ? 'selected' : ''}>⏳ Belum Dimulai</option>
                    <option value="berjalan" ${st.filterStatus === 'berjalan' ? 'selected' : ''}>🔄 Sedang Dilaksanakan</option>
                    <option value="menunggu_verifikasi" ${st.filterStatus === 'menunggu_verifikasi' ? 'selected' : ''}>📨 Menunggu Verifikasi</option>
                    <option value="selesai" ${st.filterStatus === 'selesai' ? 'selected' : ''}>✅ Selesai Terverifikasi</option>
                    <option value="terlambat" ${st.filterStatus === 'terlambat' ? 'selected' : ''}>⚠️ Melewati Jadwal</option>
                </select>

                <button type="button" class="ks-btn-outline" style="white-space:nowrap;" onclick="window.print()">
                    🖨️ Cetak Matriks
                </button>
            </div>
        </section>

        <!-- Daftar Kartu Program Kerja (Layar) -->
        ${filtered.length === 0 ? `
            <section class="ks-pf-card no-print">
                <div class="ks-pf-empty-box" style="padding:30px;">
                    ${enriched.length === 0
                        ? `Belum ada Program Kerja Kepala Sekolah yang disusun untuk <strong>${pkEsc(ctx.school.nama)}</strong>. Klik <strong>+ Tambah Program Kerja</strong> untuk menyusun RKT, RKS, maupun Program Prioritas lalu delegasikan ke Guru Penanggung Jawab.`
                        : 'Tidak ada program kerja yang cocok dengan filter atau pencarian Anda.'}
                </div>
            </section>
        ` : `
            <div class="ks-pk49-card-stack no-print">
                ${filtered.map(p => {
                    const m = p.metrics;
                    const jMeta = KS_PROKER_JENIS[p.jenis] || KS_PROKER_JENIS.RKT;
                    const timNames = Array.isArray(p.timPendukung) && p.timPendukung.length > 0
                        ? p.timPendukung.map(x => x.nama).join(', ')
                        : '';

                    return `
                        <article class="ks-pk49-card ${p.isPrioritas ? 'is-prio' : ''} ${m.isOverdue ? 'is-overdue' : ''}">
                            <div class="ks-pk49-card-head">
                                <div>
                                    <div class="ks-gtk-name-row">
                                        <span class="ks-pk49-jenis-pill ${jMeta.cls}">${pkEsc(jMeta.short)}</span>
                                        ${p.isPrioritas ? `<span class="ks-pk49-prio-pill">⭐ Program Prioritas</span>` : ''}
                                        <span class="ks-group-chip">${pkEsc(p.bidang)}</span>
                                        <span class="ks-pf-lock-badge is-locked">🔒 Terkunci</span>
                                    </div>
                                    <h3 class="ks-pk49-card-title">${pkEsc(p.nama)}</h3>
                                    ${p.deskripsi ? `<p class="ks-pk49-card-desc">${pkEsc(p.deskripsi)}</p>` : ''}
                                </div>

                                <div class="ks-pk49-status-box">
                                    <span class="ks-pk49-st-chip ${m.statusMeta.cls}">${m.statusMeta.ico} ${m.statusMeta.label}</span>
                                    <strong>${m.progress}%</strong>
                                    <div class="ks-att-pct-track" style="width:110px;">
                                        <div class="ks-att-pct-fill ${m.status === 'selesai' ? 'bar-great' : (m.isOverdue ? 'bar-low' : 'bar-good')}" style="width:${m.progress}%;"></div>
                                    </div>
                                </div>
                            </div>

                            <div class="ks-pk49-meta-grid">
                                <div class="ks-pk49-meta-item">
                                    <label>🎯 Target Kegiatan</label>
                                    <div>${pkEsc(p.targetKegiatan || '-')}</div>
                                </div>
                                <div class="ks-pk49-meta-item">
                                    <label>👨‍🏫 Penanggung Jawab (PIC)</label>
                                    <div>
                                        <strong>${pkEsc(p.picNameLive)}</strong>
                                        ${p.picTugasLive ? `<span class="siswa-cell-sub"> (${pkEsc(p.picTugasLive)})</span>` : ''}
                                        ${timNames ? `<div class="siswa-cell-sub">Tim: ${pkEsc(timNames)}</div>` : ''}
                                    </div>
                                </div>
                                <div class="ks-pk49-meta-item">
                                    <label>🗓️ Jadwal Pelaksanaan</label>
                                    <div>
                                        <strong>${pkEsc(pkFormatTanggal(p.tanggalMulai))} – ${pkEsc(pkFormatTanggal(p.tanggalSelesai))}</strong>
                                        ${p.jadwalKeterangan ? `<div class="siswa-cell-sub">${pkEsc(p.jadwalKeterangan)}</div>` : ''}
                                        ${m.isOverdue ? `<div class="siswa-cell-sub" style="color:#dc2626; font-weight:700;">⚠️ Terlambat ${Math.abs(m.daysLeft)} hari</div>` : ''}
                                    </div>
                                </div>
                            </div>

                            ${p.misiTerkait ? `
                                <div class="ks-pk49-misi-strip">
                                    <span>🏛️ <strong>Selaras Misi Sekolah:</strong> ${pkEsc(p.misiTerkait)}</span>
                                </div>
                            ` : ''}

                            <div class="ks-gtk-card-foot" style="margin-top:11px;">
                                <div class="ks-gtk-foot-info">
                                    <span>📌 Indikator Guru: <strong>${m.indTercapai}/${m.indTotal} tercapai</strong></span>
                                    <span>• 🖼️ Bukti: <strong>${m.buktiCount} file</strong></span>
                                    <span>• Disimpan ${pkEsc(pkFormatWaktu(p.updatedAt))}</span>
                                </div>

                                <div class="ks-gtk-foot-acts">
                                    <button type="button" class="btn-sm btn-soft-primary"
                                        onclick="ksProkerBukaModalProgram('${pkEsc(p.id)}')">
                                        ✏️ Edit Program
                                    </button>
                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Program"
                                        onclick="ksProkerHapusProgram('${pkEsc(p.id)}')">
                                        🗑️
                                    </button>
                                </div>
                            </div>
                        </article>
                    `;
                }).join('')}
            </div>
        `}

        <!-- Tabel Resmi Khusus Mode Cetak (Berlatar Putih Hemat Tinta) -->
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>MATRIKS PROGRAM KERJA KEPALA SEKOLAH (RKT / RKS / PRIORITAS)</h1>
            <h2>${pkEsc(ctx.school.nama)} (NPSN: ${pkEsc(ctx.school.npsn)})</h2>
            <p>Tahun Pelajaran ${pkEsc(store.config.tahunPelajaran)} • Total Program: ${filtered.length} • Dicetak pada ${pkEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:30px;" class="col-center">No</th>
                        <th style="width:95px;">Jenis</th>
                        <th>Nama Program & Bidang</th>
                        <th>Target Kegiatan</th>
                        <th style="width:135px;">Penanggung Jawab</th>
                        <th style="width:125px;">Jadwal</th>
                        <th style="width:95px;" class="col-center">Status & Progres</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.map((p, idx) => {
                        const jMeta = KS_PROKER_JENIS[p.jenis] || KS_PROKER_JENIS.RKT;
                        return `
                            <tr>
                                <td class="col-center">${idx + 1}</td>
                                <td>
                                    <strong>${pkEsc(jMeta.short)}</strong>
                                    ${p.isPrioritas ? '<br><small>★ Prioritas</small>' : ''}
                                </td>
                                <td>
                                    <strong>${pkEsc(p.nama)}</strong><br>
                                    <small>${pkEsc(p.bidang)}</small>
                                </td>
                                <td>${pkEsc(p.targetKegiatan || '-')}</td>
                                <td>
                                    <strong>${pkEsc(p.picNameLive)}</strong>
                                    ${p.picTugasLive ? `<br><small>${pkEsc(p.picTugasLive)}</small>` : ''}
                                </td>
                                <td>${pkEsc(pkFormatTanggal(p.tanggalMulai))} s.d. ${pkEsc(pkFormatTanggal(p.tanggalSelesai))}</td>
                                <td class="col-center"><strong>${p.metrics.progress}%</strong><br><small>${pkEsc(p.metrics.statusMeta.label)}</small></td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Mengetahui,<br>Kepala ${pkEsc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${pkEsc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 6. MODAL TAMBAH / EDIT PROGRAM KERJA (SIMPAN & KUNCI)
// =========================================================
function ksProkerTutupModal() {
    const root = document.getElementById('ks-proker-modal-root');
    if (root) root.innerHTML = '';
}
window.ksProkerTutupModal = ksProkerTutupModal;

function ksProkerOnCustomSelectChange(selEl, inputId) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const isCustom = selEl.value === '__kustom__';
    inp.style.display = isCustom ? 'block' : 'none';
    inp.required = isCustom;
    if (isCustom) inp.focus();
}

function ksProkerBukaModalProgram(editId = '') {
    if (!window._ksProkerLastCtx) return;
    const { ctx } = window._ksProkerLastCtx;
    const store = ksProkerGetSchoolStore(ctx.school.id);
    const cur = editId ? store.programs.find(p => p.id === editId) : null;
    const staffList = ksProkerGetSchoolStaffOptions(ctx);
    const { misi, tujuan } = ksProkerGetSchoolMissions(ctx.school.id);
    const misiOptions = [...misi, ...tujuan];

    const isBidangCustom = Boolean(cur?.bidang && !KS_PROKER_BIDANG_PRESET.includes(cur.bidang));
    const isTargetCustom = Boolean(cur?.targetKegiatan && !KS_PROKER_TARGET_PRESET.includes(cur.targetKegiatan));
    const selectedTeamIds = new Set((cur?.timPendukung || []).map(x => x.id));

    const today = pkTodayStr();
    const defaultEnd = (() => {
        const d = new Date();
        d.setMonth(d.getMonth() + 3);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    })();

    const root = document.getElementById('ks-proker-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksProkerTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 660px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">PROGRAM KERJA KEPALA SEKOLAH</span>
                        <h3>${cur ? '✏️ Edit Program Kerja' : '📋 Susun Program Kerja Baru (RKT / RKS / Prioritas)'}</h3>
                        <p>Setelah disimpan, program otomatis terkunci dan langsung muncul di ruang tugas Guru Penanggung Jawab.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksProkerTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksProkerSimpanProgram(event, '${pkEsc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="pk-in-jenis">Jenis Rencana Kerja *</label>
                                <select id="pk-in-jenis" class="form-control" required>
                                    ${Object.values(KS_PROKER_JENIS).map(j => `<option value="${j.code}" ${(cur?.jenis || 'RKT') === j.code ? 'selected' : ''}>${j.label}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Penanda Program Prioritas</label>
                                <label class="ks-pk49-prio-check">
                                    <input type="checkbox" id="pk-in-prio" ${cur?.isPrioritas ? 'checked' : ''}>
                                    <span>⭐ Tandai sebagai <strong>Program Prioritas Sekolah</strong></span>
                                </label>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="pk-in-nama">Nama Program Kerja / Kegiatan *</label>
                            <input type="text" id="pk-in-nama" class="form-control"
                                placeholder="Contoh: Program Sekolah Hijau / Hari Belajar Guru (HBG) / Gerakan Literasi 15 Menit"
                                value="${pkEsc(cur?.nama || '')}" required autofocus>
                        </div>

                        <div class="form-group">
                            <label for="pk-in-bidang">Bidang Kegiatan *</label>
                            <select id="pk-in-bidang" class="form-control" required
                                onchange="ksProkerOnCustomSelectChange(this, 'pk-in-bidang-kustom')">
                                ${KS_PROKER_BIDANG_PRESET.map(b => `<option value="${pkEsc(b)}" ${(!isBidangCustom && (cur?.bidang || KS_PROKER_BIDANG_PRESET[0]) === b) ? 'selected' : ''}>${pkEsc(b)}</option>`).join('')}
                                <option value="__kustom__" ${isBidangCustom ? 'selected' : ''}>✍️ Ketik Bidang Khusus Sekolah Sendiri...</option>
                            </select>
                            <input type="text" id="pk-in-bidang-kustom" class="form-control"
                                style="margin-top:7px; display:${isBidangCustom ? 'block' : 'none'};"
                                placeholder="Tuliskan nama bidang khusus sekolah Anda..."
                                value="${isBidangCustom ? pkEsc(cur.bidang) : ''}" ${isBidangCustom ? 'required' : ''}>
                        </div>

                        <div class="form-group">
                            <label for="pk-in-target">Target Kegiatan *</label>
                            <select id="pk-in-target" class="form-control" required
                                onchange="ksProkerOnCustomSelectChange(this, 'pk-in-target-kustom')">
                                ${KS_PROKER_TARGET_PRESET.map(tg => `<option value="${pkEsc(tg)}" ${(!isTargetCustom && (cur?.targetKegiatan || KS_PROKER_TARGET_PRESET[0]) === tg) ? 'selected' : ''}>${pkEsc(tg)}</option>`).join('')}
                                <option value="__kustom__" ${isTargetCustom ? 'selected' : ''}>✍️ Ketik Target Kegiatan Khusus...</option>
                            </select>
                            <input type="text" id="pk-in-target-kustom" class="form-control"
                                style="margin-top:7px; display:${isTargetCustom ? 'block' : 'none'};"
                                placeholder="Contoh: Tertanam 30 pohon buah & halaman kelas IV–VI hijau rapi"
                                value="${isTargetCustom ? pkEsc(cur.targetKegiatan) : ''}" ${isTargetCustom ? 'required' : ''}>
                        </div>

                        ${misiOptions.length > 0 ? `
                            <div class="form-group">
                                <label for="pk-in-misi">Selaraskan dengan Misi / Tujuan Sekolah (Sinkron Profil Sekolah)</label>
                                <select id="pk-in-misi" class="form-control">
                                    <option value="">-- Opsional: Pilih Misi / Tujuan Terkait --</option>
                                    ${misiOptions.map((ms, i) => `<option value="${pkEsc(ms)}" ${cur?.misiTerkait === ms ? 'selected' : ''}>${i + 1}. ${pkEsc(ms.length > 105 ? ms.slice(0, 105) + '...' : ms)}</option>`).join('')}
                                </select>
                            </div>
                        ` : ''}

                        <div class="ks-pf-subbox" style="margin-top:4px; margin-bottom:12px;">
                            <div class="ks-pf-subbox-title">👨‍🏫 Delegasi Penanggung Jawab (PIC) & Jadwal Pelaksanaan</div>
                            <div class="form-group">
                                <label for="pk-in-pic">Pilih Guru Penanggung Jawab Utama *</label>
                                <select id="pk-in-pic" class="form-control" required>
                                    ${staffList.length === 0
                                        ? `<option value="__kepsek__">Kepala Sekolah (Belum ada guru terdaftar)</option>`
                                        : `
                                            <option value="">-- Pilih Guru Penanggung Jawab --</option>
                                            ${staffList.map(g => `<option value="${pkEsc(g.id)}" ${cur?.picId === g.id ? 'selected' : ''}>${pkEsc(g.nama)} — ${pkEsc(g.tugas)}</option>`).join('')}
                                            <option value="__kepsek__" ${cur?.picId === '__kepsek__' ? 'selected' : ''}>Kepala Sekolah (Langsung)</option>
                                        `}
                                </select>
                                <span class="field-hint">Guru yang dipilih akan langsung menerima tugas program ini di Dashboard Gurunya untuk menyusun indikator keberhasilan & mengunggah bukti.</span>
                            </div>

                            ${staffList.length > 1 ? `
                                <div class="form-group">
                                    <label>Tim Pendukung / Anggota Pelaksana (Opsional)</label>
                                    <div class="ks-pk49-team-chips">
                                        ${staffList.map(g => `
                                            <label class="ks-pk49-team-opt">
                                                <input type="checkbox" class="pk-in-team-cb" value="${pkEsc(g.id)}" data-nama="${pkEsc(g.nama)}" ${selectedTeamIds.has(g.id) ? 'checked' : ''}>
                                                <span>${pkEsc(g.nama)}</span>
                                            </label>
                                        `).join('')}
                                    </div>
                                </div>
                            ` : ''}

                            <div class="ks-pf-grid-3">
                                <div class="form-group" style="margin-bottom:0;">
                                    <label for="pk-in-mulai">Tanggal Mulai *</label>
                                    <input type="date" id="pk-in-mulai" class="form-control" value="${pkEsc(cur?.tanggalMulai || today)}" required>
                                </div>
                                <div class="form-group" style="margin-bottom:0;">
                                    <label for="pk-in-selesai">Target Selesai *</label>
                                    <input type="date" id="pk-in-selesai" class="form-control" value="${pkEsc(cur?.tanggalSelesai || defaultEnd)}" required>
                                </div>
                                <div class="form-group" style="margin-bottom:0;">
                                    <label for="pk-in-jadket">Keterangan Jadwal</label>
                                    <input type="text" id="pk-in-jadket" class="form-control" placeholder="Misal: Setiap Senin 13:00" value="${pkEsc(cur?.jadwalKeterangan || '')}">
                                </div>
                            </div>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label for="pk-in-desc">Uraian Singkat / Arahan Awal Kepala Sekolah</label>
                            <textarea id="pk-in-desc" class="form-control" rows="2"
                                placeholder="Contoh: Fokus penataan kebun obat, penanaman pohon buah, dan integrasi karakter peduli lingkungan.">${pkEsc(cur?.deskripsi || '')}</textarea>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksProkerTutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan & Kunci Program Kerja</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksProkerSimpanProgram(event, editId) {
    event.preventDefault();
    if (!window._ksProkerLastCtx) return;
    const { sess, ctx } = window._ksProkerLastCtx;
    const store = ksProkerGetSchoolStore(ctx.school.id);
    const staffList = ksProkerGetSchoolStaffOptions(ctx);

    const bidangSel = document.getElementById('pk-in-bidang')?.value || KS_PROKER_BIDANG_PRESET[0];
    const bidang = bidangSel === '__kustom__'
        ? (document.getElementById('pk-in-bidang-kustom')?.value || '').trim()
        : bidangSel;

    const targetSel = document.getElementById('pk-in-target')?.value || KS_PROKER_TARGET_PRESET[0];
    const targetKegiatan = targetSel === '__kustom__'
        ? (document.getElementById('pk-in-target-kustom')?.value || '').trim()
        : targetSel;

    const picId = document.getElementById('pk-in-pic')?.value || '__kepsek__';
    const picObj = staffList.find(g => g.id === picId);
    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    const picName = picObj ? picObj.nama : syncedKepsek.nama;
    const picTugas = picObj ? picObj.tugas : 'Kepala Sekolah';

    const timPendukung = Array.from(document.querySelectorAll('.pk-in-team-cb:checked'))
        .filter(cb => cb.value !== picId)
        .map(cb => ({ id: cb.value, nama: cb.dataset.nama || '' }));

    const tanggalMulai = document.getElementById('pk-in-mulai')?.value || pkTodayStr();
    const tanggalSelesai = document.getElementById('pk-in-selesai')?.value || tanggalMulai;
    if (tanggalSelesai < tanggalMulai) {
        if (typeof showToast === 'function') showToast('Tanggal Target Selesai tidak boleh lebih awal dari Tanggal Mulai.', 'warning');
        return;
    }

    const idx = editId ? store.programs.findIndex(p => p.id === editId) : -1;
    const existing = idx !== -1 ? store.programs[idx] : null;
    const nowIso = new Date().toISOString();

    const record = {
        id:               existing?.id || ('pk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
        jenis:            document.getElementById('pk-in-jenis')?.value || 'RKT',
        isPrioritas:      Boolean(document.getElementById('pk-in-prio')?.checked),
        nama:             (document.getElementById('pk-in-nama')?.value || '').trim(),
        bidang:           bidang || 'Program Sekolah',
        targetKegiatan:   targetKegiatan || '-',
        misiTerkait:      (document.getElementById('pk-in-misi')?.value || '').trim(),
        picId,
        picName,
        picTugas,
        timPendukung,
        tanggalMulai,
        tanggalSelesai,
        jadwalKeterangan: (document.getElementById('pk-in-jadket')?.value || '').trim(),
        deskripsi:        (document.getElementById('pk-in-desc')?.value || '').trim(),
        // Pertahankan progres, indikator, logbook, bukti & verifikasi jika sedang mengedit
        status:           existing?.status || 'belum',
        indicators:       Array.isArray(existing?.indicators) ? existing.indicators : [],
        logbook:          Array.isArray(existing?.logbook) ? existing.logbook : [],
        evidences:        Array.isArray(existing?.evidences) ? existing.evidences : [],
        kepsekReview:     existing?.kepsekReview || { verified: false, verifiedAt: '', verifiedBy: '', arahan: '', arahanAt: '' },
        locked:           true,
        createdAt:        existing?.createdAt || nowIso,
        updatedAt:        nowIso
    };

    if (idx !== -1) store.programs[idx] = record;
    else store.programs.unshift(record);

    ksProkerSaveSchoolStore(ctx.school.id, store);
    ksProkerTutupModal();

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin(
            idx !== -1 ? 'Edit Program Kerja' : 'Buat Program Kerja',
            'Portal Kepala Sekolah',
            `${record.nama} (${record.jenis} • PIC: ${record.picName})`,
            sess
        );
    }
    if (typeof showToast === 'function') {
        showToast(`🔒 Program "${record.nama}" disimpan, dikunci & didelegasikan ke ${record.picName}.`, 'success');
    }
    ksProkerRefreshUI();
}

function ksProkerHapusProgram(progId) {
    if (!window._ksProkerLastCtx) return;
    if (!confirm('Hapus program kerja ini beserta indikator dan bukti dokumentasinya?')) return;

    const { ctx } = window._ksProkerLastCtx;
    const store = ksProkerGetSchoolStore(ctx.school.id);
    const target = store.programs.find(p => p.id === progId);
    store.programs = store.programs.filter(p => p.id !== progId);
    ksProkerSaveSchoolStore(ctx.school.id, store);

    if (target && Array.isArray(target.evidences) && typeof EduFileVault !== 'undefined') {
        target.evidences.forEach(ev => {
            if (ev?.file?.fileId) EduFileVault.deleteFile(ev.file.fileId).catch(() => {});
        });
    }

    if (typeof showToast === 'function') showToast('Program kerja berhasil dihapus.', 'info');
    ksProkerRefreshUI();
}

// =========================================================
// 7. NAVIGASI SUB-TAB, PERIODE, FILTER & REGISTRASI ROUTER
// =========================================================
function ksProkerSwitchTab(tabId) {
    window._ksProkerState.activeTab = tabId;
    ksProkerRefreshUI();
}
window.ksProkerSwitchTab = ksProkerSwitchTab;

function ksProkerTogglePeriode(flag) {
    window._ksProkerState.editPeriode = Boolean(flag);
    ksProkerRefreshUI();
}

function ksProkerSimpanPeriode(event) {
    event.preventDefault();
    if (!window._ksProkerLastCtx) return;
    const { ctx } = window._ksProkerLastCtx;
    const store = ksProkerGetSchoolStore(ctx.school.id);
    store.config = {
        tahunPelajaran: (document.getElementById('pk-cfg-tp')?.value || '2026/2027').trim(),
        semesterAktif:  document.getElementById('pk-cfg-sem')?.value || 'Ganjil',
        updatedAt:      new Date().toISOString()
    };
    ksProkerSaveSchoolStore(ctx.school.id, store);
    window._ksProkerState.editPeriode = false;
    if (typeof showToast === 'function') showToast(`✓ Tahun Pelajaran Program Kerja diperbarui ke ${store.config.tahunPelajaran}.`, 'success');
    ksProkerRefreshUI();
}

function ksProkerSetFilter(key, val) {
    window._ksProkerState[key] = val;
    ksProkerRefreshUI();
    if (key === 'search') {
        const inp = document.querySelector('.ks-pk49-search');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksProkerRefreshUI() {
    const root = document.getElementById('ks-proker-root');
    if (!root || !window._ksProkerLastCtx) return;
    const { sess, ctx } = window._ksProkerLastCtx;
    root.innerHTML = ksProkerBuildFullHTML(sess, ctx);
}
window.ksProkerRefreshUI = ksProkerRefreshUI;

window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};
window.KEPSEK_PAGE_RENDERERS['/kepsek/program-kerja'] = function (sess, ctx) {
    window._ksProkerLastCtx = { sess, ctx };
    window._ksProkerState.editPeriode = false;
    return `<div id="ks-proker-root">${ksProkerBuildFullHTML(sess, ctx)}</div>`;
};