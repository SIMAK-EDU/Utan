/* =========================================================
   TAHAP 53: INSTRUMEN MONITORING PROSES & EVALUASI DAMPAK CIPP
   - SIDE-BY-SIDE LIVE EVIDENCE (BUKTI NYATA DARI PROGRAM KERJA)
   - INSTRUMEN MONITORING PROSES (5 DIMENSI + KUSTOMISASI MANUAL)
   - INSTRUMEN EVALUASI MODEL CIPP (CONTEXT, INPUT, PROCESS, PRODUCT)
   - KEPUTUSAN KEBERLANJUTAN PROGRAM, SIMPAN-KUNCI & CETAK LEMBAR
   ========================================================= */

const KS_MV53_DEFAULT_MONITORING = [
    {
        id: 'mon_jadwal',
        dimensi: 'Waktu & Jadwal',
        nama: 'Ketepatan Jadwal Pelaksanaan',
        deskripsi: 'Program berjalan sesuai rentang tanggal mulai dan target selesai yang ditetapkan.',
        autoKey: 'jadwal'
    },
    {
        id: 'mon_indikator',
        dimensi: 'Tahapan Kerja',
        nama: 'Keterlaksanaan Tahapan & Indikator Guru PIC',
        deskripsi: 'Indikator keberhasilan telah dirumuskan dan menunjukkan kemajuan terukur.',
        autoKey: 'indikator'
    },
    {
        id: 'mon_logbook',
        dimensi: 'Dokumentasi Proses',
        nama: 'Keaktifan Logbook & Koordinasi Tim',
        deskripsi: 'Pelaksanaan lapangan direkam berkala pada logbook kegiatan oleh PIC/tim.',
        autoKey: 'logbook'
    },
    {
        id: 'mon_bukti',
        dimensi: 'Bukti Fisik',
        nama: 'Ketersediaan Bukti Fisik Sementara (Foto/Dokumen)',
        deskripsi: 'Tersedia bukti visual foto kegiatan atau dokumen pendukung yang dapat diverifikasi.',
        autoKey: 'bukti'
    },
    {
        id: 'mon_respons',
        dimensi: 'Pengendalian',
        nama: 'Respons terhadap Kendala & Arahan Lapangan',
        deskripsi: 'Tindak lanjut terhadap arahan Kepala Sekolah dan ketanggapan mengatasi hambatan.',
        autoKey: 'respons'
    }
];

const KS_MV53_DEFAULT_EVALUASI_CIPP = [
    {
        id: 'cipp_c1',
        pilar: 'Context',
        nama: 'Keselarasan dengan Visi, Misi & Kebutuhan Sekolah',
        deskripsi: 'Program menjawab permasalahan nyata sekolah dan selaras dengan misi satuan pendidikan.',
        autoKey: 'context_misi'
    },
    {
        id: 'cipp_c2',
        pilar: 'Context',
        nama: 'Kejelasan Target & Prioritas Sasaran',
        deskripsi: 'Target kegiatan realistis, terukur, dan menyasar kebutuhan peserta didik/GTK.',
        autoKey: 'context_target'
    },
    {
        id: 'cipp_i1',
        pilar: 'Input',
        nama: 'Kesiapan SDM Penanggung Jawab (PIC) & Tim Pendukung',
        deskripsi: 'Pembagian peran PIC dan tim jelas serta didukung kapasitas pelaksana yang memadai.',
        autoKey: 'input_sdm'
    },
    {
        id: 'cipp_i2',
        pilar: 'Input',
        nama: 'Kelengkapan Perencanaan Indikator & Dukungan Sarana',
        deskripsi: 'Indikator keberhasilan, jadwal, dan dukungan sarana/media tersedia sebelum eksekusi.',
        autoKey: 'input_rencana'
    },
    {
        id: 'cipp_p1',
        pilar: 'Process',
        nama: 'Kesesuaian Pelaksanaan dengan Rencana & Jadwal',
        deskripsi: 'Tahapan program berjalan tertib sesuai jadwal tanpa hambatan administratif berarti.',
        autoKey: 'process_jadwal'
    },
    {
        id: 'cipp_p2',
        pilar: 'Process',
        nama: 'Kualitas Dokumentasi, Logbook & Akuntabilitas Bukti',
        deskripsi: 'Seluruh proses terdokumentasi dengan bukti fisik (foto/dokumen) yang autentik.',
        autoKey: 'process_bukti'
    },
    {
        id: 'cipp_pr1',
        pilar: 'Product',
        nama: 'Tingkat Ketercapaian Target & Indikator Keberhasilan',
        deskripsi: 'Persentase realisasi indikator memenuhi atau melampaui standar ketercapaian sekolah.',
        autoKey: 'product_capai'
    },
    {
        id: 'cipp_pr2',
        pilar: 'Product',
        nama: 'Dampak Nyata bagi Mutu Pembelajaran / Budaya Sekolah',
        deskripsi: 'Program memberi perubahan positif yang terasa bagi siswa, guru, atau lingkungan sekolah.',
        autoKey: 'product_dampak'
    }
];

const KS_MV53_SCALE = [
    { val: 1, label: 'Kurang' },
    { val: 2, label: 'Cukup' },
    { val: 3, label: 'Baik' },
    { val: 4, label: 'Sangat Baik' }
];

const KS_MV53_KEPUTUSAN_LIST = [
    { code: 'lanjut',           label: 'Dilanjutkan (Pertahankan & Replikasi)', cls: 'mv53-dec-ok' },
    { code: 'lanjut_perbaikan', label: 'Dilanjutkan dengan Perbaikan',          cls: 'mv53-dec-warn' },
    { code: 'jadwalkan_ulang',  label: 'Ditunda / Dijadwalkan Ulang',           cls: 'mv53-dec-info' },
    { code: 'henti_ganti',      label: 'Dihentikan / Diganti Program Baru',     cls: 'mv53-dec-bad' }
];

const KS_MV53_CIPP_PILARS = [
    { code: 'Context', label: 'Context (Konteks)', color: '#0284c7' },
    { code: 'Input',   label: 'Input (Masukan)',   color: '#7c3aed' },
    { code: 'Process', label: 'Process (Proses)',  color: '#d97706' },
    { code: 'Product', label: 'Product (Dampak)',  color: '#059669' }
];

window._ksMv53State = {
    selectedProgId: '',
    activeMode: 'monitoring', // 'monitoring' | 'evaluasi'
    editMon: false,
    editEval: false,
    draftMonScores: null,
    draftEvalScores: null,
    rubrikModalType: '', // 'monitoring' | 'evaluasi'
    rubrikDraft: null
};

// =========================================================
// 1. HELPER RUBRIK, SKOR, PREDIKAT & BREAKDOWN CIPP (DIEKSPOR KE TAHAP 54)
// =========================================================
function mv53Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function mv53TodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function mv53FormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof mvFormatTanggal === 'function') return mvFormatTanggal(dateStr);
    return dateStr;
}

function mv53FormatWaktu(isoStr) {
    if (!isoStr) return '';
    if (typeof mvFormatWaktu === 'function') return mvFormatWaktu(isoStr);
    return String(isoStr).slice(0, 16);
}

function ksMv53GetMonitoringAspek(store) {
    if (Array.isArray(store?.monitoringAspek) && store.monitoringAspek.length > 0) {
        return store.monitoringAspek;
    }
    return KS_MV53_DEFAULT_MONITORING.map(x => ({ ...x }));
}
window.ksMv53GetMonitoringAspek = ksMv53GetMonitoringAspek;

function ksMv53GetEvaluasiAspek(store) {
    if (Array.isArray(store?.evaluasiAspek) && store.evaluasiAspek.length > 0) {
        return store.evaluasiAspek;
    }
    return KS_MV53_DEFAULT_EVALUASI_CIPP.map(x => ({ ...x }));
}
window.ksMv53GetEvaluasiAspek = ksMv53GetEvaluasiAspek;

function ksMv53GetEvalPredikat(pct, isMonitoring = false) {
    if (pct === null || pct === undefined || !isFinite(Number(pct))) {
        return { code: 'belum', label: 'Belum Dinilai', cls: 'sup-pred-none' };
    }
    const n = Number(pct);
    if (isMonitoring) {
        if (n >= 85) return { code: 'sb', label: 'Sangat Terkendali', cls: 'sup-pred-ab' };
        if (n >= 70) return { code: 'b',  label: 'Terkendali Baik',   cls: 'sup-pred-b' };
        if (n >= 55) return { code: 'c',  label: 'Perlu Percepatan',  cls: 'sup-pred-c' };
        return { code: 'k', label: 'Terkendala Kritis', cls: 'sup-pred-k' };
    }
    if (n >= 88) return { code: 'sb', label: 'Sangat Berhasil', cls: 'sup-pred-ab' };
    if (n >= 75) return { code: 'b',  label: 'Berhasil',        cls: 'sup-pred-b' };
    if (n >= 60) return { code: 'c',  label: 'Cukup Berhasil',  cls: 'sup-pred-c' };
    return { code: 'k', label: 'Perlu Redesain', cls: 'sup-pred-k' };
}
window.ksMv53GetEvalPredikat = ksMv53GetEvalPredikat;

function ksMv53GetKeputusanMeta(code) {
    return KS_MV53_KEPUTUSAN_LIST.find(k => k.code === code) || KS_MV53_KEPUTUSAN_LIST[1];
}
window.ksMv53GetKeputusanMeta = ksMv53GetKeputusanMeta;

function ksMv53ComputeRubrikScore(aspekList, scoresMap = {}, isMonitoring = false) {
    const list = Array.isArray(aspekList) ? aspekList : [];
    const maxScore = list.length * 4;
    if (maxScore === 0) {
        return { total: 0, maxScore: 0, pct: 0, terisi: 0, predikat: ksMv53GetEvalPredikat(null, isMonitoring), byPilar: {} };
    }

    let total = 0;
    let terisi = 0;
    const pilarAcc = {};

    list.forEach(a => {
        const raw = scoresMap?.[a.id];
        if (raw !== undefined && raw !== null && raw !== '') {
            const v = Math.max(1, Math.min(4, Number(raw) || 1));
            total += v;
            terisi++;
            if (!isMonitoring) {
                const pKey = a.pilar || 'Process';
                if (!pilarAcc[pKey]) pilarAcc[pKey] = { sum: 0, max: 0 };
                pilarAcc[pKey].sum += v;
                pilarAcc[pKey].max += 4;
            }
        }
    });

    const pct = terisi > 0 ? Math.round((total / maxScore) * 100) : 0;
    const byPilar = {};
    Object.entries(pilarAcc).forEach(([k, obj]) => {
        byPilar[k] = obj.max > 0 ? Math.round((obj.sum / obj.max) * 100) : 0;
    });

    return {
        total,
        maxScore,
        pct,
        terisi,
        predikat: terisi > 0 ? ksMv53GetEvalPredikat(pct, isMonitoring) : ksMv53GetEvalPredikat(null, isMonitoring),
        byPilar
    };
}
window.ksMv53ComputeRubrikScore = ksMv53ComputeRubrikScore;

// Rekomendasi skor awal otomatis berbasis bukti nyata program
function mv53ComputeAutoScores(prog) {
    const m = prog.metrics;
    const timCount = Array.isArray(prog.timPendukung) ? prog.timPendukung.length : 0;

    // Monitoring Proses (1–4)
    const mon = {
        jadwal:    m.status === 'selesai' ? 4 : (m.isOverdue ? 1 : (m.isDueSoon && m.progress < 70 ? 2 : (m.status === 'berjalan' ? 4 : 2))),
        indikator: m.indTotal === 0 ? 1 : (m.progress >= 85 ? 4 : (m.progress >= 60 ? 3 : (m.progress >= 25 ? 2 : 1))),
        logbook:   m.logCount >= 3 ? 4 : (m.logCount >= 1 ? 3 : 1),
        bukti:     m.buktiCount >= 3 ? 4 : (m.buktiCount >= 1 ? 3 : 1),
        respons:   m.status === 'selesai' ? 4 : (m.status === 'menunggu_verifikasi' ? 4 : (m.status === 'berjalan' && !m.isOverdue ? 3 : 2))
    };

    // Evaluasi Dampak CIPP (1–4)
    const cipp = {
        context_misi:   prog.misiTerkait ? 4 : 3,
        context_target: (prog.targetKegiatan && prog.targetKegiatan.length >= 12) ? (prog.isPrioritas ? 4 : 3) : 2,
        input_sdm:      (prog.picId && prog.picId !== '__kepsek__') ? (timCount > 0 ? 4 : 3) : 3,
        input_rencana:  m.indTotal >= 3 ? 4 : (m.indTotal >= 1 ? 3 : 1),
        process_jadwal: mon.jadwal,
        process_bukti:  (m.buktiCount >= 2 && m.logCount >= 1) ? 4 : ((m.buktiCount + m.logCount) > 0 ? 3 : 1),
        product_capai:  m.progress >= 85 && !prog.noEvidenceFlag ? 4 : (m.progress >= 65 ? 3 : (m.progress >= 40 ? 2 : 1)),
        product_dampak: m.status === 'selesai' && m.buktiCount > 0 ? 4 : (m.progress >= 70 ? 3 : (m.progress >= 40 ? 2 : 1))
    };

    const suggestedDecision = m.progress >= 85 && !prog.noEvidenceFlag
        ? 'lanjut'
        : (m.progress >= 55 ? 'lanjut_perbaikan' : (m.isOverdue ? 'jadwalkan_ulang' : 'lanjut_perbaikan'));

    return { mon, cipp, suggestedDecision };
}

function mv53BuktiHint(autoKey, prog) {
    const m = prog.metrics;
    const map = {
        jadwal:         m.isOverdue ? `Terlambat ${Math.abs(m.daysLeft)} hari dari tenggat.` : (m.daysLeft !== null ? `Sisa ${m.daysLeft} hari menuju tenggat.` : 'Jadwal tercatat.'),
        indikator:      m.indTotal > 0 ? `${m.indTercapai}/${m.indTotal} indikator tercapai (${m.progress}%).` : 'Guru PIC belum menyusun indikator.',
        logbook:        `Tercatat ${m.logCount} entri logbook pelaksanaan.`,
        bukti:          `Tersedia ${m.buktiCount} file bukti (${m.fotoCount} foto).`,
        respons:        prog.kepsekReview?.arahan ? 'Terdapat arahan Kepsek pada program ini.' : `Status saat ini: ${m.statusMeta.label}.`,
        context_misi:   prog.misiTerkait ? `Selaras misi: "${prog.misiTerkait.slice(0, 65)}..."` : 'Belum ditautkan ke butir Misi Profil Sekolah.',
        context_target: `Target: ${prog.targetKegiatan || '-'}`,
        input_sdm:      `PIC: ${prog.picNameLive}${Array.isArray(prog.timPendukung) && prog.timPendukung.length > 0 ? ` + ${prog.timPendukung.length} anggota tim` : ''}.`,
        input_rencana:  `${m.indTotal} butir indikator disusun untuk program ini.`,
        process_jadwal: m.isOverdue ? `Melewati jadwal ${Math.abs(m.daysLeft)} hari.` : `Rentang: ${mv53FormatTanggal(prog.tanggalMulai)} – ${mv53FormatTanggal(prog.tanggalSelesai)}.`,
        process_bukti:  `${m.buktiCount} bukti dokumentasi & ${m.logCount} logbook tercatat.`,
        product_capai:  `Realisasi ${m.progress}% (${prog.light.label}).`,
        product_dampak: m.status === 'selesai' ? 'Program telah diverifikasi selesai oleh Kepsek.' : `Status: ${m.statusMeta.label}.`
    };
    return map[autoKey] || '';
}

// =========================================================
// 2. RENDER SUB-TAB 2: INSTRUMEN MONITORING & EVALUASI CIPP
// =========================================================
function ksMonevBuildTabInstrumenHTML(sess, ctx, pack) {
    const programs = pack.programs || [];
    const store = pack.store;
    const st = window._ksMv53State;

    if (programs.length === 0) {
        return `
            <section class="ks-pf-card">
                <div class="ks-pf-empty-box" style="padding:30px;">
                    Belum ada Program Kerja (RKT/RKS/Prioritas) yang dapat dimonitor atau dievaluasi.
                    Silakan buat program terlebih dahulu pada modul
                    <button type="button" class="ks-kur45-link-inline" onclick="ksNavigate('/kepsek/program-kerja')">
                        Program Kerja Kepala Sekolah →
                    </button>
                </div>
            </section>
        `;
    }

    if (!st.selectedProgId || !programs.some(p => p.id === st.selectedProgId)) {
        st.selectedProgId = programs[0].id;
        st.editMon = false;
        st.editEval = false;
        st.draftMonScores = null;
        st.draftEvalScores = null;
    }

    const prog = programs.find(p => p.id === st.selectedProgId) || programs[0];
    const monAspek = ksMv53GetMonitoringAspek(store);
    const evalAspek = ksMv53GetEvaluasiAspek(store);

    const savedMon = store.monitoringRecords?.[prog.id] || {};
    const savedEval = store.evaluasiRecords?.[prog.id] || {};

    const activeMonScores = st.editMon ? (st.draftMonScores || { ...(savedMon.scores || {}) }) : (savedMon.scores || {});
    const activeEvalScores = st.editEval ? (st.draftEvalScores || { ...(savedEval.scores || {}) }) : (savedEval.scores || {});

    const monSummary = ksMv53ComputeRubrikScore(monAspek, activeMonScores, true);
    const evalSummary = ksMv53ComputeRubrikScore(evalAspek, activeEvalScores, false);

    const monLocked = Boolean(savedMon.locked && savedMon.updatedAt);
    const evalLocked = Boolean(savedEval.locked && savedEval.updatedAt);

    const jmlMonSelesai = programs.filter(p => store.monitoringRecords?.[p.id]?.locked).length;
    const jmlEvalSelesai = programs.filter(p => store.evaluasiRecords?.[p.id]?.locked).length;

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    // A. PEMILIH PROGRAM CEPAT
    const pickerHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📌 Pilih Program Kerja untuk Monitoring & Evaluasi (${programs.length})</h3>
                        <span class="ks-pf-lock-badge is-locked">Monitoring: ${jmlMonSelesai}/${programs.length} • CIPP: ${jmlEvalSelesai}/${programs.length}</span>
                    </div>
                    <p>Pilih program di bawah, periksa bukti nyatanya pada panel samping, lalu isi Instrumen Monitoring Proses atau Evaluasi Dampak CIPP.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-outline"
                        onclick="ksMv53BukaModalRubrik('${st.activeMode === 'evaluasi' ? 'evaluasi' : 'monitoring'}')">
                        ⚙️ Kelola Aspek ${st.activeMode === 'evaluasi' ? 'CIPP (' + evalAspek.length + ')' : 'Monitoring (' + monAspek.length + ')'}
                    </button>
                    <button type="button" class="ks-btn-primary" onclick="ksMv53CetakLembar()">
                        🖨️ Cetak Lembar Instrumen
                    </button>
                </div>
            </div>

            <div class="ks-sup47-teacher-pills">
                ${programs.map(p => {
                    const isSel = p.id === prog.id;
                    const mOk = Boolean(store.monitoringRecords?.[p.id]?.locked);
                    const eOk = Boolean(store.evaluasiRecords?.[p.id]?.locked);
                    return `
                        <button type="button" class="ks-sup47-tpill ${isSel ? 'active' : ''}"
                            onclick="ksMv53PilihProgram('${mv53Esc(p.id)}')">
                            <strong>${p.isPrioritas ? '⭐ ' : ''}${mv53Esc(p.nama)}</strong>
                            <small>${mv53Esc(p.picNameLive)} • Realisasi ${p.metrics.progress}%</small>
                            <div class="ks-sup47-tpill-tags">
                                <span class="${mOk ? 'ok' : ''}">${mOk ? '✓ Mon' : '○ Mon'}</span>
                                <span class="${eOk ? 'ok' : ''}">${eOk ? '✓ CIPP' : '○ CIPP'}</span>
                            </div>
                        </button>
                    `;
                }).join('')}
            </div>
        </section>
    `;

    // B. PILL SWITCHER MODE: MONITORING PROSES VS EVALUASI CIPP
    const modeSwitchHTML = `
        <div class="ks-pd42-subpills no-print">
            <button type="button" class="ks-pd42-pill ${st.activeMode === 'monitoring' ? 'active' : ''}"
                onclick="ksMv53SwitchMode('monitoring')">
                🔍 1. Instrumen Monitoring Proses ${monLocked ? `(${monSummary.pct}%)` : '(Belum Diisi)'}
            </button>
            <button type="button" class="ks-pd42-pill ${st.activeMode === 'evaluasi' ? 'active' : ''}"
                onclick="ksMv53SwitchMode('evaluasi')">
                🎓 2. Instrumen Evaluasi Dampak — Model CIPP ${evalLocked ? `(${evalSummary.pct}%)` : '(Belum Diisi)'}
            </button>
        </div>
    `;

    // C. PANEL SIDE-BY-SIDE LIVE EVIDENCE (BUKTI NYATA PROGRAM TERPILIH)
    const m = prog.metrics;
    const evs = Array.isArray(prog.evidences) ? prog.evidences : [];
    const logs = Array.isArray(prog.logbook) ? prog.logbook : [];

    const evidencePanelHTML = `
        <aside class="ks-pf-card ks-mv53-evidence-aside no-print">
            <div class="ks-mv53-ev-head">
                <span class="ks-hero-eyebrow" style="background:#ecfdf5; color:#065f46; border-color:#a7f3d0;">LIVE EVIDENCE</span>
                <h4>Bukti Nyata Sistem</h4>
                <p>${mv53Esc(prog.nama)}</p>
            </div>

            <div class="ks-mv53-ev-kpis">
                <div>
                    <small>Realisasi</small>
                    <strong style="color:${prog.light.color};">${m.progress}%</strong>
                </div>
                <div>
                    <small>Indikator</small>
                    <strong>${m.indTercapai}/${m.indTotal}</strong>
                </div>
                <div>
                    <small>Logbook</small>
                    <strong>${m.logCount}</strong>
                </div>
                <div>
                    <small>File Bukti</small>
                    <strong>${m.buktiCount}</strong>
                </div>
            </div>

            <div class="ks-mv53-ev-meta">
                <div><span>👨‍🏫 PIC:</span> <strong>${mv53Esc(prog.picNameLive)}</strong></div>
                <div><span>🗓️ Jadwal:</span> <strong>${mv53Esc(mv53FormatTanggal(prog.tanggalMulai))} – ${mv53Esc(mv53FormatTanggal(prog.tanggalSelesai))}</strong></div>
                <div><span>📌 Status:</span> <span class="ks-pk49-st-chip ${m.statusMeta.cls}">${m.statusMeta.ico} ${m.statusMeta.label}</span></div>
                ${m.isOverdue ? `<div style="color:#dc2626; font-weight:700;">⚠️ Melewati tenggat ${Math.abs(m.daysLeft)} hari</div>` : ''}
                ${prog.noEvidenceFlag ? `<div class="ks-mv52-noev-tag">⚠️ Progres Belum Didukung Bukti</div>` : ''}
            </div>

            ${prog.misiTerkait ? `
                <div class="ks-pk49-misi-strip" style="margin-top:8px;">
                    <span>🏛️ <strong>Misi:</strong> ${mv53Esc(prog.misiTerkait)}</span>
                </div>
            ` : ''}

            <div class="ks-mv53-ev-sub">
                <h5>📎 Pratinjau Bukti (${evs.length})</h5>
                ${evs.length === 0 ? `
                    <p class="ks-pf-empty-txt" style="margin:0; font-size:0.78rem;">Belum ada foto atau dokumen diunggah PIC.</p>
                ` : `
                    <div class="ks-pk50-mini-ev-list">
                        ${evs.slice(0, 4).map(ev => {
                            const ico = typeof EduFileVault !== 'undefined' ? EduFileVault.getFileIcon(ev.file?.ext) : '📄';
                            return `
                                <div class="ks-pk50-mini-ev-row">
                                    <span style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:0.76rem;">
                                        ${ico} ${mv53Esc(ev.judul)}
                                    </span>
                                    <button type="button" class="btn-sm btn-soft-primary" style="padding:3px 8px; font-size:0.71rem;"
                                        onclick="EduDocViewer.openModal('${mv53Esc(ev.file?.fileId || '')}', '${mv53Esc(ev.judul)}')">
                                        👁️
                                    </button>
                                </div>
                            `;
                        }).join('')}
                    </div>
                `}
            </div>

            <div class="ks-mv53-ev-sub">
                <h5>📝 Logbook Terakhir (${logs.length})</h5>
                ${logs.length === 0 ? `
                    <p class="ks-pf-empty-txt" style="margin:0; font-size:0.78rem;">Belum ada catatan logbook.</p>
                ` : `
                    <div style="font-size:0.76rem; color:#334155; line-height:1.45;">
                        <strong>${mv53Esc(mv53FormatTanggal(logs[0].tanggal))}</strong> — ${mv53Esc(logs[0].kegiatan)}
                    </div>
                `}
            </div>
        </aside>
    `;

    // D. KONTEN UTAMA: FORM / DOKUMEN TERKUNCI MONITORING ATAU EVALUASI CIPP
    let mainFormHTML = '';
    if (st.activeMode === 'monitoring') {
        mainFormHTML = mv53BuildMonitoringCardHTML(prog, monAspek, savedMon, activeMonScores, monSummary, monLocked, st.editMon);
    } else {
        mainFormHTML = mv53BuildEvaluasiCippCardHTML(prog, evalAspek, savedEval, activeEvalScores, evalSummary, evalLocked, st.editEval);
    }

    // E. KEPALA & TANDA TANGAN KHUSUS CETAK
    const printHeadHTML = `
        <div class="ks-pf-print-head">
            <h1>LEMBAR ${st.activeMode === 'evaluasi' ? 'EVALUASI DAMPAK PROGRAM (MODEL CIPP)' : 'INSTRUMEN MONITORING PROSES PROGRAM'}</h1>
            <h2>${mv53Esc(ctx.school.nama)} (NPSN: ${mv53Esc(ctx.school.npsn)})</h2>
            <p>Program: <strong>${mv53Esc(prog.nama)}</strong> • PIC: ${mv53Esc(prog.picNameLive)} • Periode: ${mv53Esc(pack.cfg.periode)}</p>
        </div>
    `;

    const printSignHTML = `
        <div class="ks-sup47-print-dual-sign ks-pd42-print-only">
            <div>
                <p>Penanggung Jawab Program (PIC),</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${mv53Esc(prog.picNameLive)}</strong>
            </div>
            <div>
                <p>Kepala ${mv53Esc(ctx.school.nama)},</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${mv53Esc(syncedKepsek.nama)}</strong>
            </div>
        </div>
    `;

    return `
        ${pickerHTML}
        ${modeSwitchHTML}
        ${printHeadHTML}
        <div class="ks-mv53-workspace">
            <div class="ks-mv53-main-col">
                ${mainFormHTML}
            </div>
            ${evidencePanelHTML}
        </div>
        ${printSignHTML}
    `;
}

// =========================================================
// 3. KARTU INSTRUMEN MONITORING PROSES (5 DIMENSI)
// =========================================================
function mv53BuildMonitoringCardHTML(prog, aspekList, savedRec, activeScores, summary, isLocked, isEditing) {
    return `
        <section class="ks-pf-card ${isEditing ? 'is-editing-card' : ''}">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🔍 Instrumen Monitoring Proses Pelaksanaan</h3>
                        ${isEditing
                            ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Monitoring</span>`
                            : (isLocked
                                ? `<span class="ks-pf-lock-badge is-locked">🔒 Terkunci • ${mv53Esc(mv53FormatWaktu(savedRec.updatedAt))}</span>`
                                : `<span class="ks-pf-lock-badge is-empty">📝 Belum Dimonitor</span>`)}
                    </div>
                    <p>Menilai keterlaksanaan proses saat program berjalan (Skala <strong>1</strong>=Kurang • <strong>2</strong>=Cukup • <strong>3</strong>=Baik • <strong>4</strong>=Sangat Baik).</p>
                </div>

                <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                    <div class="ks-sup47-score-pill ${summary.predikat.cls}">
                        <span>Skor Monitoring</span>
                        <strong>${summary.terisi > 0 ? summary.pct + '%' : '—'}</strong>
                        <small>${summary.terisi > 0 ? `${summary.predikat.label} (${summary.total}/${summary.maxScore})` : 'Belum diisi'}</small>
                    </div>
                    ${!isEditing ? `
                        <button type="button" class="ks-pf-edit-btn no-print" onclick="ksMv53StartEdit('monitoring')">
                            ✏️ ${isLocked ? 'Edit Monitoring' : 'Isi Instrumen Monitoring'}
                        </button>
                    ` : ''}
                </div>
            </div>

            ${isEditing ? `
                <form onsubmit="ksMv53SimpanMonitoring(event)">
                    <div class="ks-sup47-assist-bar">
                        <span>🤖 Asisten skor membaca progres <strong>${prog.metrics.progress}%</strong>, <strong>${prog.metrics.logCount}</strong> logbook & <strong>${prog.metrics.buktiCount}</strong> bukti.</span>
                        <button type="button" class="btn-sm btn-soft-primary" onclick="ksMv53BantuIsiSkor('monitoring')">
                            ✨ Bantu Isi Skor Awal dari Bukti
                        </button>
                    </div>

                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th style="width:36px;" class="col-center">No</th>
                                    <th>Dimensi & Aspek Monitoring Proses</th>
                                    <th style="width:210px;" class="col-center">Skor (1 – 4)</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${aspekList.map((a, idx) => {
                                    const curVal = activeScores[a.id] !== undefined && activeScores[a.id] !== '' ? Number(activeScores[a.id]) : null;
                                    const hint = a.autoKey ? mv53BuktiHint(a.autoKey, prog) : '';
                                    return `
                                        <tr>
                                            <td class="col-center">${idx + 1}</td>
                                            <td>
                                                ${a.dimensi ? `<span class="ks-group-chip" style="margin-bottom:3px; display:inline-block;">${mv53Esc(a.dimensi)}</span><br>` : ''}
                                                <strong>${mv53Esc(a.nama)}</strong>
                                                ${a.deskripsi ? `<div class="siswa-cell-sub">${mv53Esc(a.deskripsi)}</div>` : ''}
                                                ${hint ? `<div class="ks-sup47-bukti-hint">🔎 ${mv53Esc(hint)}</div>` : ''}
                                            </td>
                                            <td class="col-center">
                                                <div class="ks-sup47-scale-group">
                                                    ${KS_MV53_SCALE.map(sc => `
                                                        <button type="button"
                                                            class="ks-sup47-scale-btn ${curVal === sc.val ? 'active sc-' + sc.val : ''}"
                                                            title="${sc.val} = ${sc.label}"
                                                            onclick="ksMv53SetDraftScore('monitoring', '${mv53Esc(a.id)}', ${sc.val})">
                                                            ${sc.val}
                                                        </button>
                                                    `).join('')}
                                                </div>
                                                <div class="siswa-cell-sub" style="margin-top:3px;">
                                                    ${curVal ? (KS_MV53_SCALE.find(x => x.val === curVal)?.label || '') : 'Pilih skor'}
                                                </div>
                                            </td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>

                    <div class="ks-pf-grid-2" style="margin-top:14px;">
                        <div class="form-group">
                            <label for="mv53-mon-tgl">Tanggal Monitoring *</label>
                            <input type="date" id="mv53-mon-tgl" class="form-control" value="${mv53Esc(savedRec.tanggal || mv53TodayStr())}" required>
                        </div>
                        <div class="form-group">
                            <label for="mv53-mon-kendala">Kendala Lapangan yang Teramati</label>
                            <input type="text" id="mv53-mon-kendala" class="form-control"
                                placeholder="Contoh: Pengumpulan foto bukti terlambat 1 minggu"
                                value="${mv53Esc(savedRec.kendala || '')}">
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="mv53-mon-catatan">Catatan Pengawasan Proses & Saran Cepat Kepala Sekolah *</label>
                        <textarea id="mv53-mon-catatan" class="form-control" rows="3" required
                            placeholder="Tuliskan hasil pemantauan proses dan langkah percepatan yang diperlukan...">${mv53Esc(savedRec.catatan || '')}</textarea>
                    </div>

                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksMv53CancelEdit('monitoring')">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Hasil Monitoring</button>
                    </div>
                </form>
            ` : (summary.terisi === 0 ? `
                <div class="ks-pf-empty-box" style="padding:22px;">
                    Instrumen monitoring proses untuk <strong>${mv53Esc(prog.nama)}</strong> belum diisi.
                    Klik <strong>✏️ Isi Instrumen Monitoring</strong> di kanan atas untuk mulai menilai dengan dukungan bukti sistem.
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:36px;" class="col-center">No</th>
                                <th>Aspek Monitoring Proses</th>
                                <th style="width:76px;" class="col-center">Skor</th>
                                <th style="width:120px;" class="col-center">Kategori</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${aspekList.map((a, idx) => {
                                const v = activeScores[a.id];
                                const hasV = v !== undefined && v !== null && v !== '';
                                const num = hasV ? Number(v) : 0;
                                const lbl = hasV ? (KS_MV53_SCALE.find(x => x.val === num)?.label || '-') : 'Belum dinilai';
                                return `
                                    <tr>
                                        <td class="col-center">${idx + 1}</td>
                                        <td>
                                            <strong>${mv53Esc(a.nama)}</strong>
                                            ${a.dimensi ? `<div class="siswa-cell-sub">${mv53Esc(a.dimensi)}</div>` : ''}
                                        </td>
                                        <td class="col-center"><strong>${hasV ? num + ' / 4' : '—'}</strong></td>
                                        <td class="col-center"><span class="ks-sup47-lvl-pill lv-${hasV ? num : 'x'}">${mv53Esc(lbl)}</span></td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>

                <div class="ks-pf-subbox" style="margin-top:12px; background:#f0fdf4; border-color:#86efac;">
                    <div class="ks-pkg-eval-doc">
                        <p><strong>Tanggal Monitoring:</strong> ${mv53Esc(mv53FormatTanggal(savedRec.tanggal))}</p>
                        ${savedRec.kendala ? `<p><strong>Kendala Lapangan:</strong> ${mv53Esc(savedRec.kendala)}</p>` : ''}
                        <p style="margin-bottom:0;"><strong>Catatan Pengawasan Proses:</strong> ${mv53Esc(savedRec.catatan || '-')}</p>
                    </div>
                </div>
            `)}
        </section>
    `;
}

// =========================================================
// 4. KARTU INSTRUMEN EVALUASI DAMPAK MODEL CIPP
// =========================================================
function mv53BuildEvaluasiCippCardHTML(prog, aspekList, savedRec, activeScores, summary, isLocked, isEditing) {
    const decMeta = ksMv53GetKeputusanMeta(savedRec.keputusan || 'lanjut_perbaikan');

    // Ringkasan 4 Pilar CIPP (Context, Input, Process, Product)
    const cippStripHTML = `
        <div class="ks-mv53-cipp-grid">
            ${KS_MV53_CIPP_PILARS.map(pl => {
                const val = summary.byPilar[pl.code];
                const hasVal = val !== undefined;
                return `
                    <div class="ks-mv53-cipp-box" style="border-top-color:${pl.color};">
                        <span>${pl.label}</span>
                        <strong>${hasVal ? val + '%' : '—'}</strong>
                        <div class="ks-att-pct-track" style="margin-top:5px;">
                            <div class="ks-att-pct-fill" style="width:${hasVal ? val : 0}%; background:${pl.color};"></div>
                        </div>
                    </div>
                `;
            }).join('')}
        </div>
    `;

    return `
        <section class="ks-pf-card ${isEditing ? 'is-editing-card' : ''}">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🎓 Instrumen Evaluasi Dampak Program (Model CIPP)</h3>
                        ${isEditing
                            ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Evaluasi CIPP</span>`
                            : (isLocked
                                ? `<span class="ks-pf-lock-badge is-locked">🔒 Terkunci • ${mv53Esc(mv53FormatWaktu(savedRec.updatedAt))}</span>`
                                : `<span class="ks-pf-lock-badge is-empty">📝 Belum Dievaluasi</span>`)}
                    </div>
                    <p>Evaluasi menyeluruh berbasis <strong>Context, Input, Process, dan Product</strong> untuk menentukan dampak nyata serta keputusan keberlanjutan program.</p>
                </div>

                <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                    <div class="ks-sup47-score-pill ${summary.predikat.cls}">
                        <span>Skor Evaluasi CIPP</span>
                        <strong>${summary.terisi > 0 ? summary.pct + '%' : '—'}</strong>
                        <small>${summary.terisi > 0 ? `${summary.predikat.label} (${summary.total}/${summary.maxScore})` : 'Belum diisi'}</small>
                    </div>
                    ${!isEditing ? `
                        <button type="button" class="ks-pf-edit-btn no-print" onclick="ksMv53StartEdit('evaluasi')">
                            ✏️ ${isLocked ? 'Edit Evaluasi CIPP' : 'Mulai Evaluasi CIPP'}
                        </button>
                    ` : ''}
                </div>
            </div>

            ${cippStripHTML}

            ${isEditing ? `
                <form onsubmit="ksMv53SimpanEvaluasi(event)">
                    <div class="ks-sup47-assist-bar">
                        <span>🤖 Asisten CIPP memetakan keselarasan misi, kesiapan PIC/indikator, bukti dokumentasi, dan capaian realisasi <strong>${prog.metrics.progress}%</strong>.</span>
                        <button type="button" class="btn-sm btn-soft-primary" onclick="ksMv53BantuIsiSkor('evaluasi')">
                            ✨ Bantu Isi Skor CIPP dari Data
                        </button>
                    </div>

                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th style="width:92px;" class="col-center">Pilar CIPP</th>
                                    <th>Indikator Evaluasi Program</th>
                                    <th style="width:210px;" class="col-center">Skor (1 – 4)</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${aspekList.map(a => {
                                    const curVal = activeScores[a.id] !== undefined && activeScores[a.id] !== '' ? Number(activeScores[a.id]) : null;
                                    const pInfo = KS_MV53_CIPP_PILARS.find(x => x.code === a.pilar) || KS_MV53_CIPP_PILARS[2];
                                    const hint = a.autoKey ? mv53BuktiHint(a.autoKey, prog) : '';
                                    return `
                                        <tr>
                                            <td class="col-center">
                                                <span class="ks-mv53-pilar-tag" style="background:${pInfo.color}18; color:${pInfo.color};">
                                                    ${mv53Esc(a.pilar || 'Process')}
                                                </span>
                                            </td>
                                            <td>
                                                <strong>${mv53Esc(a.nama)}</strong>
                                                ${a.deskripsi ? `<div class="siswa-cell-sub">${mv53Esc(a.deskripsi)}</div>` : ''}
                                                ${hint ? `<div class="ks-sup47-bukti-hint">🔎 ${mv53Esc(hint)}</div>` : ''}
                                            </td>
                                            <td class="col-center">
                                                <div class="ks-sup47-scale-group">
                                                    ${KS_MV53_SCALE.map(sc => `
                                                        <button type="button"
                                                            class="ks-sup47-scale-btn ${curVal === sc.val ? 'active sc-' + sc.val : ''}"
                                                            title="${sc.val} = ${sc.label}"
                                                            onclick="ksMv53SetDraftScore('evaluasi', '${mv53Esc(a.id)}', ${sc.val})">
                                                            ${sc.val}
                                                        </button>
                                                    `).join('')}
                                                </div>
                                                <div class="siswa-cell-sub" style="margin-top:3px;">
                                                    ${curVal ? (KS_MV53_SCALE.find(x => x.val === curVal)?.label || '') : 'Pilih skor'}
                                                </div>
                                            </td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>

                    <div class="ks-pf-subbox" style="margin-top:14px; background:#f0fdf4; border-color:#86efac;">
                        <div class="ks-pf-subbox-title">🏛️ Keputusan Keberlanjutan & Kesimpulan Evaluasi</div>
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="mv53-ev-keputusan">Keputusan Strategis Program *</label>
                                <select id="mv53-ev-keputusan" class="form-control" required>
                                    ${KS_MV53_KEPUTUSAN_LIST.map(k => `<option value="${k.code}" ${(savedRec.keputusan || 'lanjut_perbaikan') === k.code ? 'selected' : ''}>${k.label}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="mv53-ev-tgl">Tanggal Evaluasi *</label>
                                <input type="date" id="mv53-ev-tgl" class="form-control" value="${mv53Esc(savedRec.tanggal || mv53TodayStr())}" required>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="mv53-ev-dampak">Uraian Dampak Nyata yang Terlihat</label>
                            <textarea id="mv53-ev-dampak" class="form-control" rows="2"
                                placeholder="Contoh: Lingkungan halaman sekolah lebih tertata dan partisipasi siswa dalam piket perawatan meningkat.">${mv53Esc(savedRec.dampak || '')}</textarea>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label for="mv53-ev-kesimpulan">Kesimpulan & Rekomendasi Evaluasi Akhir *</label>
                            <textarea id="mv53-ev-kesimpulan" class="form-control" rows="3" required
                                placeholder="Tuliskan kesimpulan menyeluruh serta penyesuaian untuk periode semester/tahun berikutnya...">${mv53Esc(savedRec.kesimpulan || '')}</textarea>
                        </div>
                    </div>

                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksMv53CancelEdit('evaluasi')">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Evaluasi CIPP</button>
                    </div>
                </form>
            ` : (summary.terisi === 0 ? `
                <div class="ks-pf-empty-box" style="padding:22px;">
                    Instrumen evaluasi dampak model <strong>CIPP</strong> untuk <strong>${mv53Esc(prog.nama)}</strong> belum diisi.
                    Klik <strong>✏️ Mulai Evaluasi CIPP</strong> di kanan atas untuk mengevaluasi keberhasilan program dan menetapkan keputusan keberlanjutannya.
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:92px;" class="col-center">Pilar CIPP</th>
                                <th>Indikator Evaluasi</th>
                                <th style="width:76px;" class="col-center">Skor</th>
                                <th style="width:120px;" class="col-center">Kategori</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${aspekList.map(a => {
                                const v = activeScores[a.id];
                                const hasV = v !== undefined && v !== null && v !== '';
                                const num = hasV ? Number(v) : 0;
                                const lbl = hasV ? (KS_MV53_SCALE.find(x => x.val === num)?.label || '-') : 'Belum dinilai';
                                const pInfo = KS_MV53_CIPP_PILARS.find(x => x.code === a.pilar) || KS_MV53_CIPP_PILARS[2];
                                return `
                                    <tr>
                                        <td class="col-center">
                                            <span class="ks-mv53-pilar-tag" style="background:${pInfo.color}18; color:${pInfo.color};">${mv53Esc(a.pilar || 'Process')}</span>
                                        </td>
                                        <td><strong>${mv53Esc(a.nama)}</strong></td>
                                        <td class="col-center"><strong>${hasV ? num + ' / 4' : '—'}</strong></td>
                                        <td class="col-center"><span class="ks-sup47-lvl-pill lv-${hasV ? num : 'x'}">${mv53Esc(lbl)}</span></td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>

                <div class="ks-pf-subbox" style="margin-top:12px; background:#f0fdf4; border-color:#86efac;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:8px;">
                        <span class="ks-mv53-dec-pill ${decMeta.cls}">🏛️ Keputusan: ${mv53Esc(decMeta.label)}</span>
                        <small style="color:#475569;">Tanggal Evaluasi: ${mv53Esc(mv53FormatTanggal(savedRec.tanggal))}</small>
                    </div>
                    <div class="ks-pkg-eval-doc">
                        ${savedRec.dampak ? `<p><strong>Dampak Nyata:</strong> ${mv53Esc(savedRec.dampak)}</p>` : ''}
                        <p style="margin-bottom:0;"><strong>Kesimpulan & Rekomendasi:</strong> ${mv53Esc(savedRec.kesimpulan || '-')}</p>
                    </div>
                </div>
            `)}
        </section>
    `;
}

// =========================================================
// 5. AKSI PENILAIAN MONITORING & EVALUASI CIPP
// =========================================================
function ksMv53PilihProgram(progId) {
    window._ksMv53State.selectedProgId = progId;
    window._ksMv53State.editMon = false;
    window._ksMv53State.editEval = false;
    window._ksMv53State.draftMonScores = null;
    window._ksMv53State.draftEvalScores = null;
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
}

function ksMv53SwitchMode(mode) {
    window._ksMv53State.activeMode = mode === 'evaluasi' ? 'evaluasi' : 'monitoring';
    window._ksMv53State.editMon = false;
    window._ksMv53State.editEval = false;
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
}

function ksMv53StartEdit(mode) {
    if (!window._ksMonevLastCtx) return;
    const { ctx } = window._ksMonevLastCtx;
    const store = ksMonevGetSchoolStore(ctx.school.id);
    const pid = window._ksMv53State.selectedProgId;

    if (mode === 'monitoring') {
        const saved = store.monitoringRecords?.[pid] || {};
        window._ksMv53State.draftMonScores = { ...(saved.scores || {}) };
        window._ksMv53State.editMon = true;
    } else {
        const saved = store.evaluasiRecords?.[pid] || {};
        window._ksMv53State.draftEvalScores = { ...(saved.scores || {}) };
        window._ksMv53State.editEval = true;
    }
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
}

function ksMv53CancelEdit(mode) {
    if (mode === 'monitoring') {
        window._ksMv53State.editMon = false;
        window._ksMv53State.draftMonScores = null;
    } else {
        window._ksMv53State.editEval = false;
        window._ksMv53State.draftEvalScores = null;
    }
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
}

function ksMv53SetDraftScore(mode, aspekId, val) {
    if (mode === 'monitoring') {
        if (!window._ksMv53State.draftMonScores) window._ksMv53State.draftMonScores = {};
        window._ksMv53State.draftMonScores[aspekId] = val;
    } else {
        if (!window._ksMv53State.draftEvalScores) window._ksMv53State.draftEvalScores = {};
        window._ksMv53State.draftEvalScores[aspekId] = val;
    }
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
}

function ksMv53BantuIsiSkor(mode) {
    if (!window._ksMonevLastCtx) return;
    const { ctx } = window._ksMonevLastCtx;
    const pack = ksMonevCollectAllMetrics(ctx);
    const prog = pack.programs.find(p => p.id === window._ksMv53State.selectedProgId);
    if (!prog) return;

    const auto = mv53ComputeAutoScores(prog);
    if (mode === 'monitoring') {
        const aspek = ksMv53GetMonitoringAspek(pack.store);
        const draft = { ...(window._ksMv53State.draftMonScores || {}) };
        aspek.forEach(a => {
            draft[a.id] = (a.autoKey && auto.mon[a.autoKey] !== undefined) ? auto.mon[a.autoKey] : 3;
        });
        window._ksMv53State.draftMonScores = draft;
    } else {
        const aspek = ksMv53GetEvaluasiAspek(pack.store);
        const draft = { ...(window._ksMv53State.draftEvalScores || {}) };
        aspek.forEach(a => {
            draft[a.id] = (a.autoKey && auto.cipp[a.autoKey] !== undefined) ? auto.cipp[a.autoKey] : 3;
        });
        window._ksMv53State.draftEvalScores = draft;
    }

    if (typeof showToast === 'function') {
        showToast('✨ Skor awal diisi otomatis dari bukti nyata sistem. Sesuaikan setiap indikator sesuai pengamatan Anda.', 'info');
    }
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();

    if (mode === 'evaluasi') {
        setTimeout(() => {
            const decEl = document.getElementById('mv53-ev-keputusan');
            if (decEl) decEl.value = auto.suggestedDecision;
        }, 40);
    }
}

function ksMv53SimpanMonitoring(event) {
    event.preventDefault();
    if (!window._ksMonevLastCtx) return;
    const { sess, ctx } = window._ksMonevLastCtx;
    const pid = window._ksMv53State.selectedProgId;
    if (!pid) return;

    const store = ksMonevGetSchoolStore(ctx.school.id);
    const aspek = ksMv53GetMonitoringAspek(store);
    const scores = window._ksMv53State.draftMonScores || {};
    const sum = ksMv53ComputeRubrikScore(aspek, scores, true);

    if (sum.terisi === 0) {
        if (typeof showToast === 'function') showToast('Pilih minimal satu skor aspek monitoring terlebih dahulu.', 'warning');
        return;
    }

    store.monitoringRecords[pid] = {
        scores:   { ...scores },
        pct:      sum.pct,
        predikat: sum.predikat.label,
        tanggal:  document.getElementById('mv53-mon-tgl')?.value || mv53TodayStr(),
        kendala:  (document.getElementById('mv53-mon-kendala')?.value || '').trim(),
        catatan:  (document.getElementById('mv53-mon-catatan')?.value || '').trim(),
        locked:   true,
        updatedAt: new Date().toISOString()
    };

    ksMonevSaveSchoolStore(ctx.school.id, store);
    window._ksMv53State.editMon = false;
    window._ksMv53State.draftMonScores = null;

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Simpan Instrumen Monitoring', 'Portal Kepala Sekolah', `Skor monitoring ${sum.pct}% (${sum.predikat.label})`, sess);
    }
    if (typeof showToast === 'function') showToast(`🔒 Instrumen Monitoring (${sum.pct}% • ${sum.predikat.label}) disimpan & dikunci.`, 'success');
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
}

function ksMv53SimpanEvaluasi(event) {
    event.preventDefault();
    if (!window._ksMonevLastCtx) return;
    const { sess, ctx } = window._ksMonevLastCtx;
    const pid = window._ksMv53State.selectedProgId;
    if (!pid) return;

    const store = ksMonevGetSchoolStore(ctx.school.id);
    const aspek = ksMv53GetEvaluasiAspek(store);
    const scores = window._ksMv53State.draftEvalScores || {};
    const sum = ksMv53ComputeRubrikScore(aspek, scores, false);

    if (sum.terisi === 0) {
        if (typeof showToast === 'function') showToast('Pilih minimal satu skor indikator evaluasi CIPP terlebih dahulu.', 'warning');
        return;
    }

    const keputusan = document.getElementById('mv53-ev-keputusan')?.value || 'lanjut_perbaikan';
    store.evaluasiRecords[pid] = {
        scores:     { ...scores },
        pct:        sum.pct,
        predikat:   sum.predikat.label,
        byPilar:    sum.byPilar,
        keputusan,
        tanggal:    document.getElementById('mv53-ev-tgl')?.value || mv53TodayStr(),
        dampak:     (document.getElementById('mv53-ev-dampak')?.value || '').trim(),
        kesimpulan: (document.getElementById('mv53-ev-kesimpulan')?.value || '').trim(),
        locked:     true,
        updatedAt:  new Date().toISOString()
    };

    ksMonevSaveSchoolStore(ctx.school.id, store);
    window._ksMv53State.editEval = false;
    window._ksMv53State.draftEvalScores = null;

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Simpan Evaluasi CIPP', 'Portal Kepala Sekolah', `Skor CIPP ${sum.pct}% (${sum.predikat.label})`, sess);
    }
    if (typeof showToast === 'function') showToast(`🔒 Evaluasi Dampak CIPP (${sum.pct}% • ${sum.predikat.label}) disimpan & dikunci.`, 'success');
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
}

function ksMv53CetakLembar() {
    if (window._ksMv53State.editMon || window._ksMv53State.editEval) {
        if (typeof showToast === 'function') showToast('Simpan atau batalkan mode edit instrumen terlebih dahulu sebelum mencetak.', 'warning');
        return;
    }
    window.print();
}

// =========================================================
// 6. MODAL KUSTOMISASI ASPEK MONITORING & EVALUASI CIPP
// =========================================================
function ksMv53BukaModalRubrik(type) {
    if (!window._ksMonevLastCtx) return;
    const { ctx } = window._ksMonevLastCtx;
    const store = ksMonevGetSchoolStore(ctx.school.id);
    window._ksMv53State.rubrikModalType = type === 'evaluasi' ? 'evaluasi' : 'monitoring';
    window._ksMv53State.rubrikDraft = (type === 'evaluasi' ? ksMv53GetEvaluasiAspek(store) : ksMv53GetMonitoringAspek(store))
        .map(x => ({ ...x }));
    ksMv53RenderModalRubrik();
}

function ksMv53SyncRubrikDraft() {
    const rows = document.querySelectorAll('#mv53-rubrik-rows .ks-sup47-rub-row');
    if (!rows.length) return window._ksMv53State.rubrikDraft || [];
    const isEval = window._ksMv53State.rubrikModalType === 'evaluasi';
    window._ksMv53State.rubrikDraft = Array.from(rows).map((r, i) => ({
        id:        r.dataset.id || ((isEval ? 'cipp_custom_' : 'mon_custom_') + Date.now() + '_' + i),
        ...(isEval
            ? { pilar: r.querySelector('.mv-rub-pilar')?.value || 'Process' }
            : { dimensi: (r.querySelector('.mv-rub-dim')?.value || '').trim() || 'Aspek Khusus' }),
        nama:      (r.querySelector('.mv-rub-nama')?.value || '').trim(),
        deskripsi: (r.querySelector('.mv-rub-desc')?.value || '').trim(),
        autoKey:   r.dataset.autokey || ''
    }));
    return window._ksMv53State.rubrikDraft;
}

function ksMv53RenderModalRubrik() {
    const root = document.getElementById('ks-monev-modal-root');
    if (!root) return;
    const isEval = window._ksMv53State.rubrikModalType === 'evaluasi';
    const draft = Array.isArray(window._ksMv53State.rubrikDraft) ? window._ksMv53State.rubrikDraft : [];

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksMonevTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 700px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">KUSTOMISASI INSTRUMEN MONEV</span>
                        <h3>⚙️ Kelola Aspek ${isEval ? 'Evaluasi CIPP' : 'Monitoring Proses'} (${draft.length})</h3>
                        <p>Ubah indikator bawaan, hapus aspek, atau tambah butir instrumen khusus sesuai kebutuhan sekolah Anda.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksMonevTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksMv53SimpanRubrik(event)">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-struktur-toolbar">
                            <button type="button" class="btn-sm btn-soft-success" onclick="ksMv53TambahAspek()">
                                + Tambah Butir Manual
                            </button>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="ksMv53ResetRubrik()">
                                ↺ Kembalikan Standar Bawaan
                            </button>
                        </div>

                        <div id="mv53-rubrik-rows" class="ks-pf-str-edit-list">
                            ${draft.map((r, idx) => `
                                <div class="ks-sup47-rub-row" data-id="${mv53Esc(r.id)}" data-autokey="${mv53Esc(r.autoKey || '')}">
                                    <span class="ks-sup47-rub-num">${idx + 1}</span>
                                    <div style="flex:1; display:flex; flex-direction:column; gap:5px;">
                                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                            ${isEval ? `
                                                <select class="form-control mv-rub-pilar" style="max-width:140px; font-size:0.78rem;">
                                                    ${KS_MV53_CIPP_PILARS.map(pl => `<option value="${pl.code}" ${(r.pilar || 'Process') === pl.code ? 'selected' : ''}>${pl.code}</option>`).join('')}
                                                </select>
                                            ` : `
                                                <input type="text" class="form-control mv-rub-dim" style="max-width:160px; font-size:0.78rem;" placeholder="Dimensi" value="${mv53Esc(r.dimensi || '')}">
                                            `}
                                            <input type="text" class="form-control mv-rub-nama" style="flex:1; min-width:200px;" placeholder="Nama Indikator *" value="${mv53Esc(r.nama)}" required>
                                        </div>
                                        <input type="text" class="form-control mv-rub-desc" style="font-size:0.77rem;" placeholder="Deskripsi singkat indikator (opsional)" value="${mv53Esc(r.deskripsi || '')}">
                                    </div>
                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus" onclick="ksMv53HapusAspek(${idx})" ${draft.length <= 1 ? 'disabled' : ''}>✕</button>
                                </div>
                            `).join('')}
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksMonevTutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan & Kunci Instrumen</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksMv53TambahAspek() {
    const list = ksMv53SyncRubrikDraft();
    const isEval = window._ksMv53State.rubrikModalType === 'evaluasi';
    list.push({
        id: (isEval ? 'cipp_custom_' : 'mon_custom_') + Date.now(),
        ...(isEval ? { pilar: 'Product' } : { dimensi: 'Aspek Khusus' }),
        nama: '',
        deskripsi: '',
        autoKey: ''
    });
    ksMv53RenderModalRubrik();
}

function ksMv53HapusAspek(idx) {
    const list = ksMv53SyncRubrikDraft();
    if (list.length <= 1) return;
    list.splice(idx, 1);
    ksMv53RenderModalRubrik();
}

function ksMv53ResetRubrik() {
    const isEval = window._ksMv53State.rubrikModalType === 'evaluasi';
    if (!confirm(`Kembalikan daftar aspek ${isEval ? 'Evaluasi CIPP' : 'Monitoring Proses'} ke standar bawaan?`)) return;
    window._ksMv53State.rubrikDraft = (isEval ? KS_MV53_DEFAULT_EVALUASI_CIPP : KS_MV53_DEFAULT_MONITORING).map(x => ({ ...x }));
    ksMv53RenderModalRubrik();
}

function ksMv53SimpanRubrik(event) {
    event.preventDefault();
    if (!window._ksMonevLastCtx) return;
    const { ctx } = window._ksMonevLastCtx;
    const items = ksMv53SyncRubrikDraft().filter(x => x.nama);
    if (!items.length) return;

    const store = ksMonevGetSchoolStore(ctx.school.id);
    if (window._ksMv53State.rubrikModalType === 'evaluasi') {
        store.evaluasiAspek = items;
    } else {
        store.monitoringAspek = items;
    }
    ksMonevSaveSchoolStore(ctx.school.id, store);
    window._ksMv53State.rubrikDraft = null;
    if (typeof ksMonevTutupModal === 'function') ksMonevTutupModal();
    if (typeof showToast === 'function') showToast(`🔒 Instrumen (${items.length} aspek) berhasil disimpan.`, 'success');
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
}

// =========================================================
// 7. DAFTARKAN SUB-TAB 2 KE HALAMAN MONEV
// =========================================================
window.KEPSEK_MONEV_TAB_RENDERERS = window.KEPSEK_MONEV_TAB_RENDERERS || {};
window.KEPSEK_MONEV_TAB_RENDERERS.instrumen = function (sess, ctx, pack) {
    return ksMonevBuildTabInstrumenHTML(sess, ctx, pack);
};