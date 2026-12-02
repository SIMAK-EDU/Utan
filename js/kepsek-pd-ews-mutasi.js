/* =========================================================
   TAHAP 42: KEHADIRAN LINTAS KELAS, RADAR PERINGATAN DINI (EWS),
   BUKU PRESTASI LOMBA, MUTASI & CATATAN PEMBINAAN KEPSEK
   ========================================================= */

const KS_PD_EXTRA_DB_KEY = 'kepsek_pd_ews_mutasi_v1';

const KS_PD_PRESTASI_BIDANG = [
    'Akademik / OSN',
    'Olahraga / O2SN',
    'Seni & Sastra / FLS2N',
    'Keagamaan / MTQ',
    'Pramuka / Ekstrakurikuler',
    'Sekolah Hijau / Lingkungan',
    'Lainnya'
];

const KS_PD_PRESTASI_TINGKAT = [
    'Sekolah',
    'Kecamatan',
    'Kabupaten / Kota',
    'Provinsi',
    'Nasional'
];

const KS_PD_PRESTASI_JUARA = [
    'Juara 1',
    'Juara 2',
    'Juara 3',
    'Harapan 1',
    'Harapan 2',
    'Finalis / Peserta Terbaik'
];

const KS_PD_PEMBINAAN_KAT = [
    'Koordinasi Wali Kelas',
    'Pemanggilan Orang Tua / Wali',
    'Pendampingan Akademik / Remedial',
    'Pembinaan Kedisiplinan & Kehadiran',
    'Konseling & Karakter',
    'Lainnya'
];

window._ksPd42State = {
    editEwsConfig: false,
    ewsSearch: '',
    ewsFilterClass: 'all',
    ewsFilterType: 'all', // 'all' | 'kehadiran' | 'akademik' | 'penurunan'
    subBuku: 'prestasi',  // 'prestasi' | 'mutasi' | 'pembinaan'
    bukuSearch: '',
    mutasiFilterJenis: 'all',
    pembinaanFilterStatus: 'all'
};

// =========================================================
// 1. HELPER ESCAPE, FORMAT & PENYIMPANAN PER SEKOLAH (schoolId)
// =========================================================
function pd42Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function pd42FormatDec(num) {
    const n = Math.round(Number(num || 0) * 10) / 10;
    return String(isFinite(n) ? n : 0).replace('.', ',');
}

function pd42TodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function pd42FormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    return dateStr;
}

function pd42FormatWaktu(isoStr) {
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

function pd42ReadAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(KS_PD_EXTRA_DB_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + KS_PD_EXTRA_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function pd42WriteAll(mapObj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(KS_PD_EXTRA_DB_KEY, mapObj);
        } else {
            localStorage.setItem('edusmart_' + KS_PD_EXTRA_DB_KEY, JSON.stringify(mapObj));
        }
    } catch (e) {
        console.error('[Tahap 42 - Storage]', e);
    }
}

function pd42GetSchoolStore(schoolId) {
    const all = pd42ReadAll();
    const cur = (schoolId && all[schoolId]) ? all[schoolId] : {};
    return {
        ewsConfig: {
            maxAlpa: 3,
            minHadirPct: 85,
            maxDropPoints: 5,
            configured: false,
            updatedAt: '',
            ...(cur.ewsConfig || {})
        },
        prestasi: Array.isArray(cur.prestasi) ? cur.prestasi : [],
        mutasi: Array.isArray(cur.mutasi) ? cur.mutasi : [],
        pembinaan: Array.isArray(cur.pembinaan) ? cur.pembinaan : []
    };
}

function pd42SaveSchoolStore(schoolId, store) {
    if (!schoolId) return;
    const all = pd42ReadAll();
    all[schoolId] = store;
    pd42WriteAll(all);
}

function pd42FindWaliUserIdForClass(schoolId, classId) {
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const wali = users.find(u =>
        u.schoolId === schoolId &&
        u.role === 'guru' &&
        u.subRole !== 'Guru Mapel' &&
        u.status === 'aktif' &&
        u.classId === classId
    );
    return wali ? wali.id : '';
}

function pd42BuildStudentSelectOptionsHTML(pack, selectedKey = '') {
    if (!pack || !Array.isArray(pack.students) || pack.students.length === 0) {
        return `<option value="__manual__">-- Input Nama Manual --</option>`;
    }
    const groups = new Map();
    pack.students.forEach(s => {
        if (!groups.has(s.namaKelas)) groups.set(s.namaKelas, []);
        groups.get(s.namaKelas).push(s);
    });

    let html = `<option value="">-- Pilih Peserta Didik --</option>`;
    groups.forEach((arr, namaKelas) => {
        html += `<optgroup label="${pd42Esc(namaKelas)}">`;
        arr.forEach(s => {
            html += `<option value="${pd42Esc(s.key)}" ${selectedKey === s.key ? 'selected' : ''}>${pd42Esc(s.nama)} (${pd42Esc(s.namaKelas)}${s.nisn ? ' • ' + pd42Esc(s.nisn) : ''})</option>`;
        });
        html += `</optgroup>`;
    });
    html += `<option value="__manual__" ${selectedKey === '__manual__' ? 'selected' : ''}>✍️ Lainnya / Input Manual...</option>`;
    return html;
}

// Evaluasi sinyal risiko siswa berdasarkan ambang batas EWS sekolah
function pd42EvaluateEwsStudent(s, kktp, ewsCfg) {
    const maxAlpa = Math.max(1, Number(ewsCfg.maxAlpa) || 3);
    const minHadirPct = Math.max(50, Math.min(99, Number(ewsCfg.minHadirPct) || 85));
    const maxDrop = Math.max(2, Number(ewsCfg.maxDropPoints) || 5);

    const signals = [];
    const types = new Set();

    if (s.att.A >= maxAlpa) {
        signals.push(`Alpa ${s.att.A}x (≥ ${maxAlpa}x)`);
        types.add('kehadiran');
    }
    if (s.pctHadir !== null && s.pctHadir < minHadirPct) {
        signals.push(`Kehadiran ${s.pctHadir}% (< ${minHadirPct}%)`);
        types.add('kehadiran');
    }
    if (s.avg !== null && s.avg < kktp) {
        signals.push(`Rata-rata ${pd42FormatDec(s.avg)} (< KKTP ${kktp})`);
        types.add('akademik');
    }
    if (s.jumlahSesi >= 2 && s.trenDelta <= -maxDrop) {
        signals.push(`Nilai turun ${pd42FormatDec(Math.abs(s.trenDelta))} poin`);
        types.add('penurunan');
    }

    const isRisk = signals.length > 0;
    const isHigh =
        signals.length >= 2 ||
        s.att.A >= (maxAlpa + 2) ||
        (s.avg !== null && s.avg < (kktp - 15)) ||
        (s.jumlahSesi >= 2 && s.trenDelta <= -(maxDrop + 5));

    return {
        isRisk,
        severity: isRisk ? (isHigh ? 'tinggi' : 'sedang') : 'aman',
        signals,
        types
    };
}

// =========================================================
// 2. SUB-TAB 3: KEHADIRAN LINTAS KELAS & RADAR RISIKO (EWS)
// =========================================================
function ksPdBuildTabEwsHTML(sess, ctx, pack) {
    const store = pd42GetSchoolStore(ctx.school.id);
    const cfg = store.ewsConfig;
    const st = window._ksPd42State;

    // Evaluasi seluruh siswa menggunakan ambang batas EWS tersimpan
    const evaluated = pack.students.map(s => {
        const ews = pd42EvaluateEwsStudent(s, pack.kktp, cfg);
        const logsPembinaan = store.pembinaan.filter(p => p.studentKey === s.key);
        const lastFollowUp = logsPembinaan[0] || null;
        return { s, ews, logsPembinaan, lastFollowUp };
    });

    const allRisk = evaluated.filter(x => x.ews.isRisk);
    const riskTinggi = allRisk.filter(x => x.ews.severity === 'tinggi').length;
    const riskKehadiran = allRisk.filter(x => x.ews.types.has('kehadiran')).length;
    const riskAkademik = allRisk.filter(x => x.ews.types.has('akademik')).length;
    const riskTurun = allRisk.filter(x => x.ews.types.has('penurunan')).length;
    const sudahTindak = allRisk.filter(x => x.logsPembinaan.length > 0).length;

    // Rekap Kehadiran Per Rombel
    const rombelAttRows = pack.classSummaries.map((c, idx) => {
        const clsItems = evaluated.filter(x => x.s.classId === c.classId);
        let totH = 0, totS = 0, totI = 0, totA = 0, jmlRiskAtt = 0;
        clsItems.forEach(x => {
            totH += x.s.att.H;
            totS += x.s.att.S;
            totI += x.s.att.I;
            totA += x.s.att.A;
            if (x.ews.types.has('kehadiran')) jmlRiskAtt++;
        });
        const waliUid = pd42FindWaliUserIdForClass(ctx.school.id, c.classId);

        return `
            <tr>
                <td class="col-center">${idx + 1}</td>
                <td>
                    <strong>${pd42Esc(c.namaKelas)}</strong>
                    <div class="siswa-cell-sub">Wali: ${pd42Esc(c.namaWali)}</div>
                </td>
                <td class="col-center"><strong>${c.total}</strong></td>
                <td class="col-center">${totH}</td>
                <td class="col-center">${totS}</td>
                <td class="col-center">${totI}</td>
                <td class="col-center"><strong style="${totA > 0 ? 'color:#dc2626;' : ''}">${totA}</strong></td>
                <td class="col-center">
                    ${c.avgHadir !== null
                        ? `<strong style="${c.avgHadir >= cfg.minHadirPct ? 'color:#059669;' : 'color:#dc2626;'}">${c.avgHadir}%</strong>`
                        : `<span class="ks-pf-empty-txt">—</span>`}
                </td>
                <td class="col-center">
                    ${jmlRiskAtt > 0
                        ? `<span class="ks-gtk-off-pill">⚠️ ${jmlRiskAtt} Siswa</span>`
                        : `<span class="ks-active-pill">✓ Aman</span>`}
                </td>
                <td class="col-center no-print">
                    ${waliUid ? `
                        <button type="button" class="btn-sm btn-soft-primary"
                            onclick="mulaiPantauGuruDariKepsek('${pd42Esc(waliUid)}')">
                            👁️ Pantau Kelas
                        </button>
                    ` : `<span class="ks-pf-empty-txt">—</span>`}
                </td>
            </tr>
        `;
    }).join('');

    // Saring daftar Radar Risiko
    const q = (st.ewsSearch || '').trim().toLowerCase();
    const filteredRisk = allRisk
        .filter(x => {
            if (st.ewsFilterClass !== 'all' && x.s.classId !== st.ewsFilterClass) return false;
            if (st.ewsFilterType !== 'all' && !x.ews.types.has(st.ewsFilterType)) return false;
            if (q) {
                const hay = `${x.s.nama} ${x.s.nisn} ${x.s.namaKelas} ${x.ews.signals.join(' ')}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        })
        .sort((a, b) => {
            if (a.ews.severity !== b.ews.severity) return a.ews.severity === 'tinggi' ? -1 : 1;
            return b.ews.signals.length - a.ews.signals.length;
        });

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    return `
        <!-- A. Pengaturan Ambang Batas EWS (Simpan & Kunci) -->
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🚨 Pengaturan Ambang Batas Radar Peringatan Dini (EWS)</h3>
                        ${cfg.configured && !st.editEwsConfig
                            ? `<span class="ks-pf-lock-badge is-locked">🔒 Terkunci • Disimpan ${pd42Esc(pd42FormatWaktu(cfg.updatedAt))}</span>`
                            : (st.editEwsConfig
                                ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Edit Ambang Batas</span>`
                                : `<span class="ks-pf-lock-badge is-empty">⚙️ Standar Bawaan (Alpa ≥ 3 • Hadir &lt; 85% • Turun ≥ 5)</span>`)}
                    </div>
                    <p>Siswa yang melampaui ambang batas ini otomatis muncul pada Radar Risiko agar Kepala Sekolah dan Wali Kelas dapat bertindak cepat.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    ${!st.editEwsConfig ? `
                        <button type="button" class="ks-pf-edit-btn" onclick="ksPd42ToggleEditEwsCfg(true)">
                            ✏️ Atur Ambang Risiko
                        </button>
                    ` : ''}
                    <button type="button" class="ks-btn-primary" onclick="ksPd42Cetak()">
                        🖨️ Cetak Laporan EWS
                    </button>
                </div>
            </div>

            ${st.editEwsConfig ? `
                <form onsubmit="ksPd42SimpanEwsCfg(event)">
                    <div class="ks-pf-grid-3">
                        <div class="form-group">
                            <label for="ews-cfg-alpa">Batas Minimal Alpa (Kali) *</label>
                            <input type="number" id="ews-cfg-alpa" class="form-control" min="1" max="20" value="${pd42Esc(cfg.maxAlpa)}" required>
                            <span class="field-hint">Tandai jika Alpa siswa ≥ angka ini.</span>
                        </div>
                        <div class="form-group">
                            <label for="ews-cfg-hadir">Batas Minimal Kehadiran (%) *</label>
                            <input type="number" id="ews-cfg-hadir" class="form-control" min="50" max="98" value="${pd42Esc(cfg.minHadirPct)}" required>
                            <span class="field-hint">Tandai jika kehadiran &lt; persentase ini.</span>
                        </div>
                        <div class="form-group">
                            <label for="ews-cfg-drop">Batas Penurunan Nilai (Poin) *</label>
                            <input type="number" id="ews-cfg-drop" class="form-control" min="2" max="30" step="0.5" value="${pd42Esc(cfg.maxDropPoints)}" required>
                            <span class="field-hint">Tandai jika tren nilai turun ≥ poin ini.</span>
                        </div>
                    </div>
                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksPd42ToggleEditEwsCfg(false)">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Ambang EWS</button>
                    </div>
                </form>
            ` : `
                <div class="ks-pf-sj-meta" style="margin-bottom:0;">
                    <span>🚫 Batas Alpa: <strong>≥ ${pd42Esc(cfg.maxAlpa)} kali</strong></span>
                    <span>📉 Kehadiran Rendah: <strong>&lt; ${pd42Esc(cfg.minHadirPct)}%</strong></span>
                    <span>📚 Di Bawah KKTP: <strong>&lt; ${pack.kktp}</strong></span>
                    <span>⬇️ Penurunan Drastis: <strong>≥ ${pd42Esc(cfg.maxDropPoints)} poin</strong></span>
                </div>
            `}
        </section>

        <!-- B. 4 Ringkasan Sinyal EWS -->
        <section class="ks-pkg-summary-grid no-print">
            <div class="ks-pkg-sum-card">
                <span>Total Siswa Terdeteksi EWS</span>
                <strong style="${allRisk.length > 0 ? 'color:#dc2626;' : 'color:#059669;'}">${allRisk.length}</strong>
                <small>🔴 ${riskTinggi} Risiko Tinggi • 🟠 ${allRisk.length - riskTinggi} Sedang</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Risiko Kehadiran / Alpa</span>
                <strong>${riskKehadiran}</strong>
                <small>Alpa ≥ ${cfg.maxAlpa}x atau Hadir &lt; ${cfg.minHadirPct}%</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Risiko Akademik & Penurunan</span>
                <strong>${riskAkademik} &nbsp;•&nbsp; 📉 ${riskTurun}</strong>
                <small>${riskAkademik} di bawah KKTP • ${riskTurun} nilai turun</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Sudah Ditindaklanjuti</span>
                <strong style="color:#059669;">${sudahTindak} / ${allRisk.length}</strong>
                <small>Tercatat di Buku Pembinaan Kepsek</small>
            </div>
        </section>

        <!-- C. Matriks Kehadiran Lintas Rombel -->
        <section class="ks-pf-card" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📅 Rekapitulasi Kehadiran Peserta Didik Per Rombel</h3>
                    </div>
                    <p>Akumulasi seluruh catatan presensi harian dari setiap Guru Kelas pada ${pd42Esc(ctx.school.nama)}.</p>
                </div>
            </div>

            ${pack.classSummaries.length === 0 ? `
                <div class="ks-pf-empty-box">Belum ada rombel terdaftar.</div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:40px;" class="col-center">No</th>
                                <th style="min-width:185px;">Rombel & Wali Kelas</th>
                                <th style="width:70px;" class="col-center">Siswa</th>
                                <th style="width:60px;" class="col-center">H</th>
                                <th style="width:55px;" class="col-center">S</th>
                                <th style="width:55px;" class="col-center">I</th>
                                <th style="width:55px;" class="col-center">A</th>
                                <th style="width:90px;" class="col-center">Rata2 Hadir</th>
                                <th style="width:120px;" class="col-center">Status</th>
                                <th style="width:130px;" class="col-center no-print">Pemantauan</th>
                            </tr>
                        </thead>
                        <tbody>${rombelAttRows}</tbody>
                    </table>
                </div>
            `}
        </section>

        <!-- Judul Cetak Laporan EWS -->
        <div class="ks-pf-print-head">
            <h1>LAPORAN KEHADIRAN & RADAR PERINGATAN DINI (EWS) PESERTA DIDIK</h1>
            <h2>${pd42Esc(ctx.school.nama)} (NPSN: ${pd42Esc(ctx.school.npsn)})</h2>
            <p>Ambang Risiko: Alpa ≥ ${cfg.maxAlpa}x • Hadir &lt; ${cfg.minHadirPct}% • KKTP &lt; ${pack.kktp} • Turun ≥ ${cfg.maxDropPoints} poin • Dicetak: ${pd42Esc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <!-- D. Daftar Radar Siswa Berisiko -->
        <section class="ks-pf-card">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>⚠️ Daftar Siswa Perlu Perhatian (Radar EWS)</h3>
                        <span class="ks-pf-lock-badge ${allRisk.length > 0 ? 'is-editing' : 'is-locked'}">${filteredRisk.length} Siswa</span>
                    </div>
                    <p>Gunakan tombol <strong>✍️ Catat Tindak Lanjut</strong> untuk merekam hasil koordinasi wali kelas atau pemanggilan orang tua.</p>
                </div>
            </div>

            <div class="ks-gtk-filter-row no-print" style="margin-bottom:14px;">
                <input type="text" class="form-control ks-gtk-search ks-pd42-ews-search"
                    placeholder="🔍 Cari nama siswa, kelas, atau sinyal risiko..."
                    value="${pd42Esc(st.ewsSearch)}"
                    oninput="ksPd42SetFilter('ewsSearch', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksPd42SetFilter('ewsFilterClass', this.value)">
                    <option value="all" ${st.ewsFilterClass === 'all' ? 'selected' : ''}>Semua Rombel</option>
                    ${pack.classSummaries.map(c => `<option value="${pd42Esc(c.classId)}" ${st.ewsFilterClass === c.classId ? 'selected' : ''}>${pd42Esc(c.namaKelas)}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksPd42SetFilter('ewsFilterType', this.value)">
                    <option value="all" ${st.ewsFilterType === 'all' ? 'selected' : ''}>Semua Jenis Risiko</option>
                    <option value="kehadiran" ${st.ewsFilterType === 'kehadiran' ? 'selected' : ''}>🚫 Risiko Kehadiran / Alpa</option>
                    <option value="akademik" ${st.ewsFilterType === 'akademik' ? 'selected' : ''}>📚 Risiko Di Bawah KKTP</option>
                    <option value="penurunan" ${st.ewsFilterType === 'penurunan' ? 'selected' : ''}>📉 Risiko Penurunan Nilai</option>
                </select>
            </div>

            ${filteredRisk.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:26px;">
                    ${allRisk.length === 0
                        ? '🎉 Tidak ada peserta didik yang masuk kategori risiko pada ambang batas saat ini.'
                        : 'Tidak ada siswa berisiko yang cocok dengan filter pencarian Anda.'}
                </div>
            ` : `
                <div class="ks-pd42-ews-list">
                    ${filteredRisk.map(({ s, ews, lastFollowUp }) => {
                        const waliUid = pd42FindWaliUserIdForClass(ctx.school.id, s.classId);
                        return `
                            <article class="ks-pd42-ews-card sev-${ews.severity}">
                                <div class="ks-pd42-ews-top">
                                    <div>
                                        <div class="ks-gtk-name-row">
                                            <span class="ks-pd42-sev-pill sev-${ews.severity}">
                                                ${ews.severity === 'tinggi' ? '🔴 Risiko Tinggi' : '🟠 Risiko Sedang'}
                                            </span>
                                            <h4 style="margin:0; font-size:0.98rem;">${pd42Esc(s.nama)}</h4>
                                            <span class="ks-group-chip">${pd42Esc(s.namaKelas)}</span>
                                        </div>
                                        <div class="ks-gtk-subline" style="margin-top:4px;">
                                            <span>Wali: ${pd42Esc(s.namaWali)}</span>
                                            <span>• Hadir: <strong>${s.pctHadir !== null ? s.pctHadir + '%' : '—'}</strong> (A:${s.att.A})</span>
                                            <span>• Rata2 Nilai: <strong>${s.avg !== null ? pd42FormatDec(s.avg) : '—'}</strong></span>
                                        </div>
                                    </div>

                                    <div>
                                        ${lastFollowUp ? `
                                            <span class="ks-pd42-fu-pill st-${lastFollowUp.status.toLowerCase()}">
                                                ✓ Tindak Lanjut: ${pd42Esc(lastFollowUp.status)}
                                            </span>
                                        ` : `
                                            <span class="ks-pf-lock-badge is-empty">⏳ Belum Ditindaklanjuti</span>
                                        `}
                                    </div>
                                </div>

                                <div class="ks-pd42-signal-row">
                                    ${ews.signals.map(sig => `<span class="ks-pd42-sig-chip">⚠️ ${pd42Esc(sig)}</span>`).join('')}
                                </div>

                                ${lastFollowUp ? `
                                    <div class="ks-pkg-note-preview" style="margin-top:9px;">
                                        <span><strong>Catatan Terakhir (${pd42Esc(pd42FormatTanggal(lastFollowUp.tanggal))}):</strong> ${pd42Esc(lastFollowUp.tindakLanjut || lastFollowUp.uraian)}</span>
                                    </div>
                                ` : ''}

                                <div class="ks-gtk-card-foot no-print" style="margin-top:11px;">
                                    <div class="ks-gtk-foot-info">
                                        <span>${s.namaOrtu ? 'Ortu/Wali: ' + pd42Esc(s.namaOrtu) + (s.noHpOrtu ? ' (' + pd42Esc(s.noHpOrtu) + ')' : '') : 'Kontak orang tua belum tercatat'}</span>
                                    </div>
                                    <div class="ks-gtk-foot-acts">
                                        <button type="button" class="btn-sm btn-soft-neutral"
                                            onclick="ksPdBukaProfil360('${pd42Esc(s.classId)}', '${pd42Esc(s.id)}')">
                                            🔍 Profil 360°
                                        </button>
                                        ${waliUid ? `
                                            <button type="button" class="btn-sm btn-soft-primary"
                                                onclick="mulaiPantauGuruDariKepsek('${pd42Esc(waliUid)}')">
                                                👁️ Pantau Kelas
                                            </button>
                                        ` : ''}
                                        <button type="button" class="ks-btn-primary" style="padding:6px 12px; font-size:0.78rem;"
                                            onclick="ksPd42BukaModalPembinaan('', '${pd42Esc(s.key)}')">
                                            ✍️ Catat Tindak Lanjut
                                        </button>
                                    </div>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>

        <div class="ks-pkg-print-sign ks-pd42-print-only">
            <div>
                <p>Mengetahui,<br>Kepala ${pd42Esc(ctx.school.nama)}</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${pd42Esc(syncedKepsek.nama)}</strong>
            </div>
        </div>
    `;
}

// =========================================================
// 3. SUB-TAB 4: BUKU PRESTASI, MUTASI & PEMBINAAN (SIMPAN & KUNCI)
// =========================================================
function ksPdBuildTabPembinaanHTML(sess, ctx, pack) {
    const store = pd42GetSchoolStore(ctx.school.id);
    const st = window._ksPd42State;
    const activeSub = st.subBuku || 'prestasi';
    const q = (st.bukuSearch || '').trim().toLowerCase();

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    const jmlJuara1 = store.prestasi.filter(p => p.peringkat === 'Juara 1').length;
    const jmlMutMasuk = store.mutasi.filter(m => m.jenis === 'Masuk').length;
    const jmlMutKeluar = store.mutasi.filter(m => m.jenis === 'Keluar').length;
    const jmlPemSelesai = store.pembinaan.filter(b => b.status === 'Selesai').length;

    let bodyHTML = '';

    // ---------------------------------------------------------
    // 3A. BUKU PRESTASI LOMBA SISWA
    // ---------------------------------------------------------
    if (activeSub === 'prestasi') {
        const list = store.prestasi.filter(p => {
            if (!q) return true;
            return `${p.namaSiswa} ${p.namaKelas} ${p.namaLomba} ${p.bidang} ${p.tingkat} ${p.peringkat}`.toLowerCase().includes(q);
        });

        bodyHTML = `
            <div class="ks-pf-print-head">
                <h1>BUKU ARSIP PRESTASI LOMBA PESERTA DIDIK</h1>
                <h2>${pd42Esc(ctx.school.nama)} (NPSN: ${pd42Esc(ctx.school.npsn)})</h2>
                <p>Total Tercatat: ${list.length} Prestasi • Dicetak: ${pd42Esc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
            </div>

            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row">
                            <h3>🏅 Buku Prestasi Lomba Peserta Didik (${list.length})</h3>
                            <span class="ks-pf-lock-badge is-locked">🔒 Otomatis Terkunci Setelah Disimpan</span>
                        </div>
                        <p>Catatan prestasi OSN, O2SN, FLS2N, MTQ, Pramuka, dan kejuaraan sekolah lainnya untuk arsip akreditasi.</p>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;" class="no-print">
                        <button type="button" class="ks-btn-primary" onclick="ksPd42BukaModalPrestasi('')">
                            + Catat Prestasi Baru
                        </button>
                        <button type="button" class="ks-btn-outline" onclick="ksPd42Cetak()">
                            🖨️ Cetak Buku Prestasi
                        </button>
                    </div>
                </div>

                <div class="ks-gtk-filter-row no-print" style="margin-bottom:12px;">
                    <input type="text" class="form-control ks-gtk-search ks-pd42-buku-search"
                        placeholder="🔍 Cari nama siswa, nama lomba, bidang, atau tingkat..."
                        value="${pd42Esc(st.bukuSearch)}"
                        oninput="ksPd42SetFilter('bukuSearch', this.value)">
                </div>

                ${list.length === 0 ? `
                    <div class="ks-pf-empty-box" style="padding:26px;">
                        Belum ada data prestasi lomba yang tercatat. Klik <strong>+ Catat Prestasi Baru</strong> untuk mulai mengisi arsip prestasi sekolah.
                    </div>
                ` : `
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th style="width:38px;" class="col-center">No</th>
                                    <th style="min-width:170px;">Peserta Didik & Rombel</th>
                                    <th style="min-width:200px;">Nama Lomba / Kejuaraan</th>
                                    <th style="width:125px;">Tingkat</th>
                                    <th style="width:120px;" class="col-center">Peringkat</th>
                                    <th style="width:105px;" class="col-center">Tanggal</th>
                                    <th style="width:120px;" class="col-center no-print">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${list.map((p, idx) => `
                                    <tr>
                                        <td class="col-center">${idx + 1}</td>
                                        <td>
                                            <strong>${pd42Esc(p.namaSiswa)}</strong>
                                            <div class="siswa-cell-sub">${pd42Esc(p.namaKelas || '-')}</div>
                                        </td>
                                        <td>
                                            <strong>${pd42Esc(p.namaLomba)}</strong>
                                            <div class="siswa-cell-sub">${pd42Esc(p.bidang)}${p.penyelenggara ? ' • ' + pd42Esc(p.penyelenggara) : ''}</div>
                                        </td>
                                        <td><span class="ks-group-chip">${pd42Esc(p.tingkat)}</span></td>
                                        <td class="col-center">
                                            <span class="ks-pd-rank-badge ${p.peringkat === 'Juara 1' ? 'rank-1' : (p.peringkat === 'Juara 2' ? 'rank-2' : (p.peringkat === 'Juara 3' ? 'rank-3' : 'rank-n'))}">
                                                🏆 ${pd42Esc(p.peringkat)}
                                            </span>
                                        </td>
                                        <td class="col-center">${pd42Esc(pd42FormatTanggal(p.tanggal))}</td>
                                        <td class="col-center no-print">
                                            <div style="display:inline-flex; gap:5px;">
                                                <button type="button" class="btn-sm btn-soft-primary" title="Edit Prestasi"
                                                    onclick="ksPd42BukaModalPrestasi('${pd42Esc(p.id)}')">✏️ Edit</button>
                                                <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus"
                                                    onclick="ksPd42HapusRecord('prestasi', '${pd42Esc(p.id)}')">🗑️</button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `}
            </section>
        `;
    }

    // ---------------------------------------------------------
    // 3B. BUKU MUTASI PESERTA DIDIK (MASUK / KELUAR)
    // ---------------------------------------------------------
    if (activeSub === 'mutasi') {
        const list = store.mutasi.filter(m => {
            if (st.mutasiFilterJenis !== 'all' && m.jenis !== st.mutasiFilterJenis) return false;
            if (!q) return true;
            return `${m.namaSiswa} ${m.nisn} ${m.namaKelas} ${m.sekolahAsalTujuan} ${m.alasan} ${m.noSurat}`.toLowerCase().includes(q);
        });

        bodyHTML = `
            <div class="ks-pf-print-head">
                <h1>BUKU MUTASI PESERTA DIDIK (MASUK & KELUAR)</h1>
                <h2>${pd42Esc(ctx.school.nama)} (NPSN: ${pd42Esc(ctx.school.npsn)})</h2>
                <p>Mutasi Masuk: ${jmlMutMasuk} • Mutasi Keluar: ${jmlMutKeluar} • Dicetak: ${pd42Esc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
            </div>

            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row">
                            <h3>🔄 Buku Mutasi Peserta Didik (${list.length})</h3>
                            <span class="ks-pf-lock-badge is-locked">🔒 Otomatis Terkunci Setelah Disimpan</span>
                        </div>
                        <p>Mencatat seluruh perpindahan siswa masuk dan keluar sekolah beserta nomor surat mutasi dan sekolah asal/tujuan.</p>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;" class="no-print">
                        <button type="button" class="ks-btn-primary" onclick="ksPd42BukaModalMutasi('')">
                            + Catat Mutasi Siswa
                        </button>
                        <button type="button" class="ks-btn-outline" onclick="ksPd42Cetak()">
                            🖨️ Cetak Buku Mutasi
                        </button>
                    </div>
                </div>

                <div class="ks-gtk-filter-row no-print" style="margin-bottom:12px;">
                    <input type="text" class="form-control ks-gtk-search ks-pd42-buku-search"
                        placeholder="🔍 Cari nama siswa, NISN, sekolah asal/tujuan, atau nomor surat..."
                        value="${pd42Esc(st.bukuSearch)}"
                        oninput="ksPd42SetFilter('bukuSearch', this.value)">

                    <select class="form-control ks-gtk-sel" style="max-width:190px;" onchange="ksPd42SetFilter('mutasiFilterJenis', this.value)">
                        <option value="all" ${st.mutasiFilterJenis === 'all' ? 'selected' : ''}>Semua Mutasi (${store.mutasi.length})</option>
                        <option value="Masuk" ${st.mutasiFilterJenis === 'Masuk' ? 'selected' : ''}>📥 Mutasi Masuk (${jmlMutMasuk})</option>
                        <option value="Keluar" ${st.mutasiFilterJenis === 'Keluar' ? 'selected' : ''}>📤 Mutasi Keluar (${jmlMutKeluar})</option>
                    </select>
                </div>

                ${list.length === 0 ? `
                    <div class="ks-pf-empty-box" style="padding:26px;">
                        Belum ada catatan mutasi siswa masuk/keluar. Klik <strong>+ Catat Mutasi Siswa</strong> untuk merekam perpindahan siswa.
                    </div>
                ` : `
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th style="width:38px;" class="col-center">No</th>
                                    <th style="width:105px;" class="col-center">Jenis</th>
                                    <th style="min-width:175px;">Nama Siswa & NISN</th>
                                    <th style="width:95px;">Kelas</th>
                                    <th style="width:105px;" class="col-center">Tanggal</th>
                                    <th style="min-width:200px;">Sekolah Asal/Tujuan & Alasan</th>
                                    <th style="width:120px;" class="col-center no-print">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${list.map((m, idx) => `
                                    <tr>
                                        <td class="col-center">${idx + 1}</td>
                                        <td class="col-center">
                                            ${m.jenis === 'Masuk'
                                                ? `<span class="ks-active-pill">📥 Masuk</span>`
                                                : `<span class="ks-gtk-off-pill">📤 Keluar</span>`}
                                        </td>
                                        <td>
                                            <strong>${pd42Esc(m.namaSiswa)}</strong>
                                            <div class="siswa-cell-sub">${m.nisn ? 'NISN: ' + pd42Esc(m.nisn) : ''} • ${m.jk === 'P' ? 'P' : 'L'}</div>
                                        </td>
                                        <td><strong>${pd42Esc(m.namaKelas || '-')}</strong></td>
                                        <td class="col-center">${pd42Esc(pd42FormatTanggal(m.tanggal))}</td>
                                        <td>
                                            <strong>${pd42Esc(m.sekolahAsalTujuan || '-')}</strong>
                                            <div class="siswa-cell-sub">${pd42Esc(m.alasan || '-')}${m.noSurat ? ' • SK: ' + pd42Esc(m.noSurat) : ''}</div>
                                        </td>
                                        <td class="col-center no-print">
                                            <div style="display:inline-flex; gap:5px;">
                                                <button type="button" class="btn-sm btn-soft-primary" title="Edit Mutasi"
                                                    onclick="ksPd42BukaModalMutasi('${pd42Esc(m.id)}')">✏️ Edit</button>
                                                <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus"
                                                    onclick="ksPd42HapusRecord('mutasi', '${pd42Esc(m.id)}')">🗑️</button>
                                            </div>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `}
            </section>
        `;
    }

    // ---------------------------------------------------------
    // 3C. BUKU CATATAN PEMBINAAN & TINDAK LANJUT KEPALA SEKOLAH
    // ---------------------------------------------------------
    if (activeSub === 'pembinaan') {
        const list = store.pembinaan.filter(b => {
            if (st.pembinaanFilterStatus !== 'all' && b.status !== st.pembinaanFilterStatus) return false;
            if (!q) return true;
            return `${b.namaSiswa} ${b.namaKelas} ${b.kategori} ${b.uraian} ${b.tindakLanjut}`.toLowerCase().includes(q);
        });

        bodyHTML = `
            <div class="ks-pf-print-head">
                <h1>BUKU CATATAN PEMBINAAN & TINDAK LANJUT PESERTA DIDIK</h1>
                <h2>${pd42Esc(ctx.school.nama)} (NPSN: ${pd42Esc(ctx.school.npsn)})</h2>
                <p>Total Catatan: ${list.length} • Selesai: ${jmlPemSelesai} • Dicetak: ${pd42Esc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
            </div>

            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row">
                            <h3>✍️ Catatan Pembinaan & Tindak Lanjut Kepsek (${list.length})</h3>
                            <span class="ks-pf-lock-badge is-locked">🔒 Tersinkron dengan Radar EWS</span>
                        </div>
                        <p>Rekam jejak koordinasi wali kelas, pemanggilan orang tua, dan pendampingan siswa yang membutuhkan perhatian khusus.</p>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;" class="no-print">
                        <button type="button" class="ks-btn-primary" onclick="ksPd42BukaModalPembinaan('', '')">
                            + Catat Pembinaan Baru
                        </button>
                        <button type="button" class="ks-btn-outline" onclick="ksPd42Cetak()">
                            🖨️ Cetak Buku Pembinaan
                        </button>
                    </div>
                </div>

                <div class="ks-gtk-filter-row no-print" style="margin-bottom:12px;">
                    <input type="text" class="form-control ks-gtk-search ks-pd42-buku-search"
                        placeholder="🔍 Cari nama siswa, kategori pembinaan, atau isi tindak lanjut..."
                        value="${pd42Esc(st.bukuSearch)}"
                        oninput="ksPd42SetFilter('bukuSearch', this.value)">

                    <select class="form-control ks-gtk-sel" style="max-width:190px;" onchange="ksPd42SetFilter('pembinaanFilterStatus', this.value)">
                        <option value="all" ${st.pembinaanFilterStatus === 'all' ? 'selected' : ''}>Semua Status</option>
                        <option value="Proses" ${st.pembinaanFilterStatus === 'Proses' ? 'selected' : ''}>⏳ Proses</option>
                        <option value="Dipantau" ${st.pembinaanFilterStatus === 'Dipantau' ? 'selected' : ''}>👁️ Dipantau</option>
                        <option value="Selesai" ${st.pembinaanFilterStatus === 'Selesai' ? 'selected' : ''}>✓ Selesai</option>
                    </select>
                </div>

                ${list.length === 0 ? `
                    <div class="ks-pf-empty-box" style="padding:26px;">
                        Belum ada catatan pembinaan siswa. Anda dapat menambahkannya dari tombol di atas atau langsung dari Radar Risiko (EWS).
                    </div>
                ` : `
                    <div class="ks-pd42-ews-list">
                        ${list.map(b => `
                            <article class="ks-gtk-card">
                                <div class="ks-gtk-card-top" style="margin-bottom:8px;">
                                    <div>
                                        <div class="ks-gtk-name-row">
                                            <h4 style="margin:0; font-size:0.96rem;">${pd42Esc(b.namaSiswa)}</h4>
                                            <span class="ks-group-chip">${pd42Esc(b.namaKelas || '-')}</span>
                                            <span class="ks-pd42-cat-chip">${pd42Esc(b.kategori)}</span>
                                        </div>
                                        <div class="ks-gtk-subline" style="margin-top:3px;">
                                            <span>📅 ${pd42Esc(pd42FormatTanggal(b.tanggal))}</span>
                                            <span>• 🔒 Disimpan ${pd42Esc(pd42FormatWaktu(b.updatedAt))}</span>
                                        </div>
                                    </div>
                                    <span class="ks-pd42-fu-pill st-${b.status.toLowerCase()}">${pd42Esc(b.status)}</span>
                                </div>

                                <div class="ks-pd42-pem-body">
                                    <p><strong>Uraian / Permasalahan:</strong> ${pd42Esc(b.uraian)}</p>
                                    <p style="margin-bottom:0;"><strong>Tindak Lanjut / Keputusan:</strong> ${pd42Esc(b.tindakLanjut)}</p>
                                </div>

                                <div class="ks-gtk-card-foot no-print" style="margin-top:10px;">
                                    <div class="ks-gtk-foot-info">
                                        ${b.classId && b.siswaId ? `
                                            <button type="button" class="btn-sm btn-soft-neutral"
                                                onclick="ksPdBukaProfil360('${pd42Esc(b.classId)}', '${pd42Esc(b.siswaId)}')">
                                                🔍 Profil 360° Siswa
                                            </button>
                                        ` : '<span>Arsip Pembinaan Kepsek</span>'}
                                    </div>
                                    <div class="ks-gtk-foot-acts">
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="ksPd42BukaModalPembinaan('${pd42Esc(b.id)}', '')">
                                            ✏️ Edit / Perbarui Status
                                        </button>
                                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus"
                                            onclick="ksPd42HapusRecord('pembinaan', '${pd42Esc(b.id)}')">
                                            🗑️
                                        </button>
                                    </div>
                                </div>
                            </article>
                        `).join('')}
                    </div>
                `}
            </section>
        `;
    }

    return `
        <section class="ks-pkg-summary-grid no-print">
            <div class="ks-pkg-sum-card">
                <span>Arsip Prestasi Lomba</span>
                <strong>${store.prestasi.length}</strong>
                <small>🥇 ${jmlJuara1} diantaranya Juara 1</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Mutasi Masuk</span>
                <strong style="color:#059669;">${jmlMutMasuk}</strong>
                <small>Peserta didik pindahan masuk</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Mutasi Keluar</span>
                <strong style="color:#b45309;">${jmlMutKeluar}</strong>
                <small>Peserta didik pindah keluar</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Catatan Pembinaan</span>
                <strong>${store.pembinaan.length}</strong>
                <small>✓ ${jmlPemSelesai} kasus tuntas / selesai</small>
            </div>
        </section>

        <div class="ks-pd42-subpills no-print" role="tablist">
            <button type="button" class="ks-pd42-pill ${activeSub === 'prestasi' ? 'active' : ''}"
                onclick="ksPd42SwitchSubBuku('prestasi')">
                🏅 Buku Prestasi Lomba (${store.prestasi.length})
            </button>
            <button type="button" class="ks-pd42-pill ${activeSub === 'mutasi' ? 'active' : ''}"
                onclick="ksPd42SwitchSubBuku('mutasi')">
                🔄 Buku Mutasi Siswa (${store.mutasi.length})
            </button>
            <button type="button" class="ks-pd42-pill ${activeSub === 'pembinaan' ? 'active' : ''}"
                onclick="ksPd42SwitchSubBuku('pembinaan')">
                ✍️ Catatan Pembinaan Kepsek (${store.pembinaan.length})
            </button>
        </div>

        ${bodyHTML}

        <div class="ks-pkg-print-sign ks-pd42-print-only">
            <div>
                <p>Mengetahui,<br>Kepala ${pd42Esc(ctx.school.nama)}</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${pd42Esc(syncedKepsek.nama)}</strong>
            </div>
        </div>
    `;
}

// =========================================================
// 4. MODAL FORM SIMPAN & KUNCI: PRESTASI, MUTASI, PEMBINAAN
// =========================================================
function ksPd42TutupModal() {
    const root = document.getElementById('ks-pd-modal-root');
    if (root) root.innerHTML = '';
}

function ksPd42OnStudentSelectChange(selEl, manualWrapId) {
    const wrap = document.getElementById(manualWrapId);
    if (!wrap) return;
    wrap.style.display = selEl.value === '__manual__' ? 'grid' : 'none';
}

function ksPd42BukaModalPrestasi(editId = '') {
    if (!window._ksPdLastCtx) return;
    const { ctx } = window._ksPdLastCtx;
    const pack = ksPdCollectAllData(ctx);
    const store = pd42GetSchoolStore(ctx.school.id);
    const cur = editId ? store.prestasi.find(p => p.id === editId) : null;

    const selKey = cur ? (cur.studentKey || '__manual__') : '';
    const showManual = selKey === '__manual__' || pack.students.length === 0;

    const root = document.getElementById('ks-pd-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksPd42TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 580px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#fef3c7; color:#92400e;">BUKU PRESTASI LOMBA</span>
                        <h3>${cur ? '✏️ Edit Catatan Prestasi' : '🏅 Catat Prestasi Lomba Siswa'}</h3>
                        <p>Data yang disimpan akan otomatis terkunci dan masuk arsip prestasi sekolah.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksPd42TutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksPd42SimpanPrestasi(event, '${pd42Esc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="pr-sw-sel">Peserta Didik *</label>
                            <select id="pr-sw-sel" class="form-control" required
                                onchange="ksPd42OnStudentSelectChange(this, 'pr-manual-wrap')">
                                ${pd42BuildStudentSelectOptionsHTML(pack, selKey)}
                            </select>
                        </div>

                        <div id="pr-manual-wrap" class="ks-pf-grid-2" style="display:${showManual ? 'grid' : 'none'};">
                            <div class="form-group">
                                <label for="pr-man-nama">Nama Peserta Didik (Manual)</label>
                                <input type="text" id="pr-man-nama" class="form-control" placeholder="Nama lengkap siswa" value="${pd42Esc(cur?.namaSiswa || '')}">
                            </div>
                            <div class="form-group">
                                <label for="pr-man-kls">Kelas / Rombel</label>
                                <input type="text" id="pr-man-kls" class="form-control" placeholder="Contoh: Kelas IV" value="${pd42Esc(cur?.namaKelas || '')}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="pr-lomba">Nama Lomba / Kejuaraan *</label>
                            <input type="text" id="pr-lomba" class="form-control" placeholder="Contoh: Olimpiade Sains Nasional (OSN) Matematika SD" value="${pd42Esc(cur?.namaLomba || '')}" required>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="pr-bidang">Bidang *</label>
                                <select id="pr-bidang" class="form-control" required>
                                    ${KS_PD_PRESTASI_BIDANG.map(b => `<option value="${b}" ${cur?.bidang === b ? 'selected' : ''}>${b}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="pr-tingkat">Tingkat *</label>
                                <select id="pr-tingkat" class="form-control" required>
                                    ${KS_PD_PRESTASI_TINGKAT.map(t => `<option value="${t}" ${(cur?.tingkat || 'Kecamatan') === t ? 'selected' : ''}>${t}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="pr-juara">Peringkat *</label>
                                <select id="pr-juara" class="form-control" required>
                                    ${KS_PD_PRESTASI_JUARA.map(j => `<option value="${j}" ${(cur?.peringkat || 'Juara 1') === j ? 'selected' : ''}>${j}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="pr-tgl">Tanggal / Pelaksanaan *</label>
                                <input type="date" id="pr-tgl" class="form-control" value="${pd42Esc(cur?.tanggal || pd42TodayStr())}" required>
                            </div>
                            <div class="form-group">
                                <label for="pr-peny">Penyelenggara</label>
                                <input type="text" id="pr-peny" class="form-control" placeholder="Contoh: Dinas Dikbud Kab. Sumbawa" value="${pd42Esc(cur?.penyelenggara || '')}">
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksPd42TutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan & Kunci Prestasi</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksPd42SimpanPrestasi(event, editId) {
    event.preventDefault();
    if (!window._ksPdLastCtx) return;
    const { sess, ctx } = window._ksPdLastCtx;
    const pack = ksPdCollectAllData(ctx);
    const store = pd42GetSchoolStore(ctx.school.id);

    const selVal = document.getElementById('pr-sw-sel')?.value || '';
    let studentKey = '', classId = '', siswaId = '', namaSiswa = '', namaKelas = '';

    if (selVal && selVal !== '__manual__') {
        const sw = pack.students.find(x => x.key === selVal);
        if (sw) {
            studentKey = sw.key;
            classId = sw.classId;
            siswaId = sw.id;
            namaSiswa = sw.nama;
            namaKelas = sw.namaKelas;
        }
    } else {
        namaSiswa = (document.getElementById('pr-man-nama')?.value || '').trim();
        namaKelas = (document.getElementById('pr-man-kls')?.value || '').trim();
    }

    if (!namaSiswa) {
        if (typeof showToast === 'function') showToast('Pilih peserta didik atau isi nama siswa terlebih dahulu.', 'warning');
        return;
    }

    const payload = {
        id: editId || ('pr_' + Date.now()),
        studentKey,
        classId,
        siswaId,
        namaSiswa,
        namaKelas,
        namaLomba:     (document.getElementById('pr-lomba')?.value || '').trim(),
        bidang:        document.getElementById('pr-bidang')?.value || 'Lainnya',
        tingkat:       document.getElementById('pr-tingkat')?.value || 'Kecamatan',
        peringkat:     document.getElementById('pr-juara')?.value || 'Juara 1',
        tanggal:       document.getElementById('pr-tgl')?.value || pd42TodayStr(),
        penyelenggara: (document.getElementById('pr-peny')?.value || '').trim(),
        locked:        true,
        updatedAt:     new Date().toISOString()
    };

    const idx = editId ? store.prestasi.findIndex(p => p.id === editId) : -1;
    if (idx !== -1) store.prestasi[idx] = payload;
    else store.prestasi.unshift(payload);

    pd42SaveSchoolStore(ctx.school.id, store);
    ksPd42TutupModal();
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Catat Prestasi Siswa', 'Portal Kepala Sekolah', `${namaSiswa} — ${payload.peringkat} ${payload.namaLomba}`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Data prestasi lomba berhasil disimpan dan dikunci.', 'success');
    if (typeof ksPdRefreshUI === 'function') ksPdRefreshUI();
}

function ksPd42BukaModalMutasi(editId = '') {
    if (!window._ksPdLastCtx) return;
    const { ctx } = window._ksPdLastCtx;
    const store = pd42GetSchoolStore(ctx.school.id);
    const cur = editId ? store.mutasi.find(m => m.id === editId) : null;

    const root = document.getElementById('ks-pd-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksPd42TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 560px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#e0f2fe; color:#0369a1;">BUKU MUTASI PESERTA DIDIK</span>
                        <h3>${cur ? '✏️ Edit Catatan Mutasi' : '🔄 Catat Mutasi Siswa Masuk / Keluar'}</h3>
                        <p>Catatan mutasi disimpan dan otomatis terkunci sebagai arsip resmi sekolah.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksPd42TutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksPd42SimpanMutasi(event, '${pd42Esc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="mut-jenis">Jenis Mutasi *</label>
                                <select id="mut-jenis" class="form-control" required>
                                    <option value="Masuk" ${(cur?.jenis || 'Masuk') === 'Masuk' ? 'selected' : ''}>📥 Mutasi Masuk</option>
                                    <option value="Keluar" ${cur?.jenis === 'Keluar' ? 'selected' : ''}>📤 Mutasi Keluar</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="mut-tgl">Tanggal Mutasi *</label>
                                <input type="date" id="mut-tgl" class="form-control" value="${pd42Esc(cur?.tanggal || pd42TodayStr())}" required>
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="mut-nama">Nama Lengkap Siswa *</label>
                                <input type="text" id="mut-nama" class="form-control" placeholder="Nama lengkap peserta didik" value="${pd42Esc(cur?.namaSiswa || '')}" required autofocus>
                            </div>
                            <div class="form-group">
                                <label for="mut-nisn">NISN</label>
                                <input type="text" id="mut-nisn" class="form-control" placeholder="10 digit NISN (opsional)" value="${pd42Esc(cur?.nisn || '')}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="mut-jk">Jenis Kelamin</label>
                                <select id="mut-jk" class="form-control">
                                    <option value="L" ${(cur?.jk || 'L') === 'L' ? 'selected' : ''}>Laki-laki (L)</option>
                                    <option value="P" ${cur?.jk === 'P' ? 'selected' : ''}>Perempuan (P)</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="mut-kelas">Kelas / Rombel *</label>
                                <input type="text" id="mut-kelas" class="form-control" placeholder="Contoh: Kelas IV" value="${pd42Esc(cur?.namaKelas || '')}" required>
                            </div>
                            <div class="form-group">
                                <label for="mut-nosurat">No. Surat Mutasi</label>
                                <input type="text" id="mut-nosurat" class="form-control" placeholder="Opsional" value="${pd42Esc(cur?.noSurat || '')}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="mut-sekolah">Sekolah Asal (jika Masuk) / Sekolah Tujuan (jika Keluar) *</label>
                            <input type="text" id="mut-sekolah" class="form-control" placeholder="Contoh: SDN 1 Utan" value="${pd42Esc(cur?.sekolahAsalTujuan || '')}" required>
                        </div>

                        <div class="form-group">
                            <label for="mut-alasan">Alasan / Keterangan Mutasi *</label>
                            <textarea id="mut-alasan" class="form-control" rows="2" placeholder="Contoh: Mengikuti kepindahan tugas orang tua" required>${pd42Esc(cur?.alasan || '')}</textarea>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksPd42TutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan & Kunci Mutasi</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksPd42SimpanMutasi(event, editId) {
    event.preventDefault();
    if (!window._ksPdLastCtx) return;
    const { sess, ctx } = window._ksPdLastCtx;
    const store = pd42GetSchoolStore(ctx.school.id);

    const payload = {
        id:                editId || ('mut_' + Date.now()),
        jenis:             document.getElementById('mut-jenis')?.value || 'Masuk',
        tanggal:           document.getElementById('mut-tgl')?.value || pd42TodayStr(),
        namaSiswa:         (document.getElementById('mut-nama')?.value || '').trim(),
        nisn:              (document.getElementById('mut-nisn')?.value || '').trim(),
        jk:                document.getElementById('mut-jk')?.value || 'L',
        namaKelas:         (document.getElementById('mut-kelas')?.value || '').trim(),
        noSurat:           (document.getElementById('mut-nosurat')?.value || '').trim(),
        sekolahAsalTujuan: (document.getElementById('mut-sekolah')?.value || '').trim(),
        alasan:            (document.getElementById('mut-alasan')?.value || '').trim(),
        locked:            true,
        updatedAt:         new Date().toISOString()
    };

    const idx = editId ? store.mutasi.findIndex(m => m.id === editId) : -1;
    if (idx !== -1) store.mutasi[idx] = payload;
    else store.mutasi.unshift(payload);

    pd42SaveSchoolStore(ctx.school.id, store);
    ksPd42TutupModal();
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin(`Catat Mutasi ${payload.jenis}`, 'Portal Kepala Sekolah', `${payload.namaSiswa} (${payload.namaKelas})`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Data mutasi peserta didik berhasil disimpan dan dikunci.', 'success');
    if (typeof ksPdRefreshUI === 'function') ksPdRefreshUI();
}

function ksPd42BukaModalPembinaan(editId = '', preselectStudentKey = '') {
    if (!window._ksPdLastCtx) return;
    const { ctx } = window._ksPdLastCtx;
    const pack = ksPdCollectAllData(ctx);
    const store = pd42GetSchoolStore(ctx.school.id);
    const cur = editId ? store.pembinaan.find(b => b.id === editId) : null;

    const selKey = cur ? (cur.studentKey || '__manual__') : (preselectStudentKey || '');
    const showManual = selKey === '__manual__' || pack.students.length === 0;

    const root = document.getElementById('ks-pd-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksPd42TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 580px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#dcfce7; color:#166534;">PEMBINAAN & TINDAK LANJUT</span>
                        <h3>${cur ? '✏️ Edit Catatan Pembinaan' : '✍️ Catat Tindak Lanjut Pembinaan Siswa'}</h3>
                        <p>Terhubung langsung dengan Radar Risiko (EWS) untuk melacak penyelesaian kasus siswa.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksPd42TutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksPd42SimpanPembinaan(event, '${pd42Esc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="pem-sw-sel">Peserta Didik *</label>
                            <select id="pem-sw-sel" class="form-control" required
                                onchange="ksPd42OnStudentSelectChange(this, 'pem-manual-wrap')">
                                ${pd42BuildStudentSelectOptionsHTML(pack, selKey)}
                            </select>
                        </div>

                        <div id="pem-manual-wrap" class="ks-pf-grid-2" style="display:${showManual ? 'grid' : 'none'};">
                            <div class="form-group">
                                <label for="pem-man-nama">Nama Siswa (Manual)</label>
                                <input type="text" id="pem-man-nama" class="form-control" value="${pd42Esc(cur?.namaSiswa || '')}">
                            </div>
                            <div class="form-group">
                                <label for="pem-man-kls">Kelas / Rombel</label>
                                <input type="text" id="pem-man-kls" class="form-control" value="${pd42Esc(cur?.namaKelas || '')}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="pem-tgl">Tanggal *</label>
                                <input type="date" id="pem-tgl" class="form-control" value="${pd42Esc(cur?.tanggal || pd42TodayStr())}" required>
                            </div>
                            <div class="form-group">
                                <label for="pem-kat">Kategori *</label>
                                <select id="pem-kat" class="form-control" required>
                                    ${KS_PD_PEMBINAAN_KAT.map(k => `<option value="${k}" ${cur?.kategori === k ? 'selected' : ''}>${k}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="pem-status">Status *</label>
                                <select id="pem-status" class="form-control" required>
                                    ${['Proses', 'Dipantau', 'Selesai'].map(stOpt => `<option value="${stOpt}" ${(cur?.status || 'Dipantau') === stOpt ? 'selected' : ''}>${stOpt}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="pem-uraian">Uraian Permasalahan / Temuan *</label>
                            <textarea id="pem-uraian" class="form-control" rows="2" placeholder="Contoh: Siswa tercatat Alpa 3 kali dalam sebulan dan nilai Matematika di bawah KKTP." required>${pd42Esc(cur?.uraian || '')}</textarea>
                        </div>

                        <div class="form-group">
                            <label for="pem-tindak">Rencana / Hasil Tindak Lanjut *</label>
                            <textarea id="pem-tindak" class="form-control" rows="2" placeholder="Contoh: Koordinasi dengan Wali Kelas dan menghubungi orang tua untuk pendampingan belajar di rumah." required>${pd42Esc(cur?.tindakLanjut || '')}</textarea>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksPd42TutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan & Kunci Pembinaan</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksPd42SimpanPembinaan(event, editId) {
    event.preventDefault();
    if (!window._ksPdLastCtx) return;
    const { sess, ctx } = window._ksPdLastCtx;
    const pack = ksPdCollectAllData(ctx);
    const store = pd42GetSchoolStore(ctx.school.id);

    const selVal = document.getElementById('pem-sw-sel')?.value || '';
    let studentKey = '', classId = '', siswaId = '', namaSiswa = '', namaKelas = '';

    if (selVal && selVal !== '__manual__') {
        const sw = pack.students.find(x => x.key === selVal);
        if (sw) {
            studentKey = sw.key;
            classId = sw.classId;
            siswaId = sw.id;
            namaSiswa = sw.nama;
            namaKelas = sw.namaKelas;
        }
    } else {
        namaSiswa = (document.getElementById('pem-man-nama')?.value || '').trim();
        namaKelas = (document.getElementById('pem-man-kls')?.value || '').trim();
    }

    if (!namaSiswa) {
        if (typeof showToast === 'function') showToast('Pilih peserta didik atau isi nama siswa terlebih dahulu.', 'warning');
        return;
    }

    const payload = {
        id:           editId || ('pem_' + Date.now()),
        studentKey,
        classId,
        siswaId,
        namaSiswa,
        namaKelas,
        tanggal:      document.getElementById('pem-tgl')?.value || pd42TodayStr(),
        kategori:     document.getElementById('pem-kat')?.value || 'Koordinasi Wali Kelas',
        status:       document.getElementById('pem-status')?.value || 'Dipantau',
        uraian:       (document.getElementById('pem-uraian')?.value || '').trim(),
        tindakLanjut: (document.getElementById('pem-tindak')?.value || '').trim(),
        locked:       true,
        updatedAt:    new Date().toISOString()
    };

    const idx = editId ? store.pembinaan.findIndex(b => b.id === editId) : -1;
    if (idx !== -1) store.pembinaan[idx] = payload;
    else store.pembinaan.unshift(payload);

    pd42SaveSchoolStore(ctx.school.id, store);
    ksPd42TutupModal();
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Catat Pembinaan Siswa', 'Portal Kepala Sekolah', `${namaSiswa} (${payload.kategori} • ${payload.status})`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Catatan pembinaan & tindak lanjut berhasil disimpan dan dikunci.', 'success');
    if (typeof ksPdRefreshUI === 'function') ksPdRefreshUI();
}

function ksPd42HapusRecord(bucket, recId) {
    if (!window._ksPdLastCtx) return;
    if (!confirm('Hapus catatan ini dari arsip sekolah?')) return;
    const { ctx } = window._ksPdLastCtx;
    const store = pd42GetSchoolStore(ctx.school.id);
    if (!Array.isArray(store[bucket])) return;
    store[bucket] = store[bucket].filter(x => x.id !== recId);
    pd42SaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') showToast('Catatan berhasil dihapus.', 'info');
    if (typeof ksPdRefreshUI === 'function') ksPdRefreshUI();
}

// =========================================================
// 5. AKSI FILTER, PENGATURAN EWS, SUB-BUKU & CETAK
// =========================================================
function ksPd42ToggleEditEwsCfg(flag) {
    window._ksPd42State.editEwsConfig = Boolean(flag);
    if (typeof ksPdRefreshUI === 'function') ksPdRefreshUI();
}

function ksPd42SimpanEwsCfg(event) {
    event.preventDefault();
    if (!window._ksPdLastCtx) return;
    const { sess, ctx } = window._ksPdLastCtx;
    const store = pd42GetSchoolStore(ctx.school.id);

    store.ewsConfig = {
        maxAlpa:       Math.max(1, Math.min(20, Number(document.getElementById('ews-cfg-alpa')?.value || 3))),
        minHadirPct:   Math.max(50, Math.min(98, Number(document.getElementById('ews-cfg-hadir')?.value || 85))),
        maxDropPoints: Math.max(2, Math.min(30, Number(document.getElementById('ews-cfg-drop')?.value || 5))),
        configured:    true,
        updatedAt:     new Date().toISOString()
    };

    pd42SaveSchoolStore(ctx.school.id, store);
    window._ksPd42State.editEwsConfig = false;
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Atur Ambang Batas EWS', 'Portal Kepala Sekolah', `Alpa ≥ ${store.ewsConfig.maxAlpa} • Hadir < ${store.ewsConfig.minHadirPct}% • Turun ≥ ${store.ewsConfig.maxDropPoints}`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Ambang batas Radar EWS berhasil disimpan dan dikunci.', 'success');
    if (typeof ksPdRefreshUI === 'function') ksPdRefreshUI();
}

function ksPd42SwitchSubBuku(subId) {
    window._ksPd42State.subBuku = subId;
    window._ksPd42State.bukuSearch = '';
    if (typeof ksPdRefreshUI === 'function') ksPdRefreshUI();
}

function ksPd42SetFilter(key, val) {
    window._ksPd42State[key] = val;
    if (typeof ksPdRefreshUI === 'function') ksPdRefreshUI();
    if (key === 'ewsSearch' || key === 'bukuSearch') {
        const cls = key === 'ewsSearch' ? '.ks-pd42-ews-search' : '.ks-pd42-buku-search';
        const inp = document.querySelector(cls);
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksPd42Cetak() {
    if (window._ksPd42State.editEwsConfig) {
        if (typeof showToast === 'function') showToast('Simpan atau batalkan pengaturan EWS terlebih dahulu sebelum mencetak.', 'warning');
        return;
    }
    document.body.classList.remove('ks-pd-printing-single');
    window.print();
}

// =========================================================
// 6. DAFTARKAN SUB-TAB 3 & 4 KE MANAJEMEN PESERTA DIDIK
// =========================================================
window.KEPSEK_PD_TAB_RENDERERS = window.KEPSEK_PD_TAB_RENDERERS || {};
window.KEPSEK_PD_TAB_RENDERERS.ews = function (sess, ctx, pack) {
    return ksPdBuildTabEwsHTML(sess, ctx, pack);
};
window.KEPSEK_PD_TAB_RENDERERS.pembinaan = function (sess, ctx, pack) {
    return ksPdBuildTabPembinaanHTML(sess, ctx, pack);
};