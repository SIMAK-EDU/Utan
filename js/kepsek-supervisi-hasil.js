/* =========================================================
   TAHAP 48: PENILAIAN KINERJA AKHIR SUPERVISI, LINK RAPOR
   HASIL GURU (#/hasil-supervisi/:token) & INTEGRASI KURIKULUM
   ========================================================= */

const KS_SUP48_PREDIKAT_LIST = [
    { label: 'Amat Baik', range: '91–100', cls: 'sup-pred-ab', code: 'ab', desc: 'Melampaui standar; layak menjadi praktik baik (role model) sekolah.' },
    { label: 'Baik',      range: '76–90',  cls: 'sup-pred-b',  code: 'b',  desc: 'Memenuhi standar mutu pembelajaran dan administrasi dengan konsisten.' },
    { label: 'Cukup',     range: '61–75',  cls: 'sup-pred-c',  code: 'c',  desc: 'Memenuhi sebagian indikator; memerlukan pendampingan terfokus.' },
    { label: 'Kurang',    range: '≤ 60',   cls: 'sup-pred-k',  code: 'k',  desc: 'Belum memenuhi standar minimal; memerlukan pembinaan intensif berkala.' }
];

window._ksSup48State = {
    filterStatus: 'all', // 'all' | 'sudah' | 'belum' | 'ab' | 'b' | 'c' | 'k'
    search: ''
};

function sup48Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sup48FormatWaktu(isoStr) {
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

function sup48FormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof supFormatTanggalPanjang === 'function') return supFormatTanggalPanjang(dateStr);
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    return dateStr;
}

function sup48GetHashPath() {
    return window.location.hash.replace(/^#/, '').split('?')[0] || '/';
}

function sup48GetPredikatMetaByLabel(label) {
    const found = KS_SUP48_PREDIKAT_LIST.find(p => p.label.toLowerCase() === String(label || '').toLowerCase());
    return found || { label: 'Belum Dinilai', range: '—', cls: 'sup-pred-none', code: 'belum', desc: '' };
}

function sup48PredikatFromScore(score) {
    const n = Number(score);
    if (!isFinite(n)) return 'Baik';
    if (n >= 91) return 'Amat Baik';
    if (n >= 76) return 'Baik';
    if (n >= 61) return 'Cukup';
    return 'Kurang';
}

function ksSupBuildHasilUrl(userObj) {
    const token = typeof ksSupGetTeacherToken === 'function' ? ksSupGetTeacherToken(userObj) : (userObj?.id || '');
    const base = window.location.href.split('#')[0];
    return `${base}#/hasil-supervisi/${token}`;
}
window.ksSupBuildHasilUrl = ksSupBuildHasilUrl;

// =========================================================
// 1. RENDER SUB-TAB 4: PENILAIAN KINERJA AKHIR & LINK HASIL GURU
// =========================================================
function ksSupBuildTabHasilHTML(sess, ctx, store, teachers) {
    const st = window._ksSup48State;
    const rubrikList = typeof ksSup47GetRubrikList === 'function' ? ksSup47GetRubrikList(store) : [];

    // Hitung distribusi predikat sekolah
    const jmlSudah = teachers.filter(t => t.supStatus === 'sudah').length;
    const jmlBelum = teachers.length - jmlSudah;
    const jmlAB = teachers.filter(t => t.finalResult?.locked && t.finalResult.predikat === 'Amat Baik').length;
    const jmlB  = teachers.filter(t => t.finalResult?.locked && t.finalResult.predikat === 'Baik').length;
    const jmlC  = teachers.filter(t => t.finalResult?.locked && t.finalResult.predikat === 'Cukup').length;
    const jmlK  = teachers.filter(t => t.finalResult?.locked && t.finalResult.predikat === 'Kurang').length;
    const jmlAck = teachers.filter(t => t.finalResult?.locked && t.finalResult?.teacherAck?.confirmed).length;

    const q = (st.search || '').trim().toLowerCase();
    const filtered = teachers.filter(t => {
        const res = t.finalResult;
        const isDone = Boolean(res && res.locked && res.predikat);

        if (st.filterStatus === 'sudah' && !isDone) return false;
        if (st.filterStatus === 'belum' && isDone) return false;
        if (st.filterStatus === 'ab' && (!isDone || res.predikat !== 'Amat Baik')) return false;
        if (st.filterStatus === 'b'  && (!isDone || res.predikat !== 'Baik')) return false;
        if (st.filterStatus === 'c'  && (!isDone || res.predikat !== 'Cukup')) return false;
        if (st.filterStatus === 'k'  && (!isDone || res.predikat !== 'Kurang')) return false;

        if (q) {
            const hay = `${t.nama} ${t.tugasLabel} ${res?.predikat || ''} ${res?.saran || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    const cardsHTML = filtered.length === 0 ? `
        <section class="ks-pf-card">
            <div class="ks-pf-empty-box" style="padding:28px;">
                ${teachers.length === 0
                    ? `Belum ada guru aktif terdaftar pada <strong>${sup48Esc(ctx.school.nama)}</strong>.`
                    : 'Tidak ada guru yang cocok dengan filter predikat atau pencarian Anda.'}
            </div>
        </section>
    ` : `
        <div class="ks-sup48-card-list no-print">
            ${filtered.map(t => {
                const res = t.finalResult || null;
                const isDone = Boolean(res && res.locked && res.predikat);
                const predMeta = isDone ? sup48GetPredikatMetaByLabel(res.predikat) : sup48GetPredikatMetaByLabel('');

                const admRec = store.adminScores?.[t.id] || {};
                const admSummary = (admRec.scores && typeof ksSup47ComputeAdminScore === 'function')
                    ? ksSup47ComputeAdminScore(rubrikList, admRec.scores)
                    : null;
                const admPct = isDone ? res.skorAdministrasi : (admSummary && admSummary.terisi > 0 ? admSummary.pct : null);
                const obsSkor = isDone ? res.skorObservasi : (admRec.obsLocked ? admRec.obsSkorKelas : null);

                const hasilUrl = ksSupBuildHasilUrl(t.user);
                const waText = encodeURIComponent(
                    `Assalamualaikum/Salam Bapak/Ibu ${t.nama},\n\nHasil Penilaian Supervisi Akademik ${ctx.school.nama} (${store.config.periode}) telah diterbitkan.\nPredikat: ${isDone ? res.predikat : '-'}\n\nSilakan buka Rapor Hasil Supervisi beserta saran pembinaan dan konfirmasi tindak lanjut melalui tautan resmi berikut:\n${hasilUrl}\n\nTerima kasih.`
                );

                return `
                    <article class="ks-sup48-card ${isDone ? 'is-done' : 'is-pending'}">
                        <div class="ks-sup48-card-top">
                            <div>
                                <div class="ks-gtk-name-row">
                                    <h3>${sup48Esc(t.nama)}</h3>
                                    <span class="ks-gtk-kat-pill ${t.isMapel ? 'kat-gm' : 'kat-gk'}">${sup48Esc(t.kategoriLabel)}</span>
                                    ${isDone
                                        ? `<span class="ks-active-pill">✅ Sudah Disupervisi</span>`
                                        : `<span class="ks-dev-pill">⏳ Belum Disupervisi</span>`}
                                    ${res?.teacherAck?.confirmed
                                        ? `<span class="ks-pd42-fu-pill st-dipantau">✓ Dibaca & Dikonfirmasi Guru</span>`
                                        : ''}
                                </div>
                                <div class="ks-gtk-subline" style="margin-top:3px;">
                                    <span><strong>${sup48Esc(t.tugasLabel)}</strong></span>
                                    ${isDone && res.tanggalPenilaian ? `<span>• Tgl Penilaian: ${sup48Esc(sup48FormatTanggal(res.tanggalPenilaian))}</span>` : ''}
                                </div>
                            </div>

                            <div class="ks-sup47-score-pill ${predMeta.cls}">
                                <span>Predikat Akhir</span>
                                <strong>${isDone ? sup48Esc(res.predikat) : '—'}</strong>
                                <small>${isDone ? `Skor Akhir: ${sup48Esc(res.skorAkhir)} / 100` : 'Belum Ditetapkan'}</small>
                            </div>
                        </div>

                        <div class="ks-sup48-mini-row">
                            <span>📋 Administrasi: <strong>${admPct !== null && admPct !== '' && admPct !== undefined ? admPct + '%' : 'Belum dinilai'}</strong></span>
                            <span>🔍 Observasi Kelas: <strong>${obsSkor !== null && obsSkor !== '' && obsSkor !== undefined ? obsSkor : 'Belum diisi'}</strong></span>
                            <span>📂 Berkas Supervisi: <strong>${t.files.length} file</strong></span>
                            ${isDone ? `<span>🔒 Dikunci: <strong>${sup48Esc(sup48FormatWaktu(res.updatedAt))}</strong></span>` : ''}
                        </div>

                        ${isDone ? `
                            <div class="ks-sup48-saran-preview">
                                <p><strong>💡 Saran Resmi Kepala Sekolah:</strong> ${sup48Esc(res.saran || '-')}</p>
                                ${res.teacherAck?.confirmed ? `
                                    <p class="ks-sup48-ack-line">
                                        💬 <strong>Refleksi & Komitmen Guru (${sup48Esc(sup48FormatWaktu(res.teacherAck.confirmedAt))}):</strong>
                                        ${sup48Esc(res.teacherAck.refleksi || 'Guru telah membaca dan siap menindaklanjuti saran.')}
                                    </p>
                                ` : ''}
                            </div>
                        ` : ''}

                        <div class="ks-gtk-card-foot" style="margin-top:12px;">
                            <div class="ks-sup48-link-strip">
                                <code class="ks-kur45-url-code" style="margin:0; max-width:250px;" title="${sup48Esc(hasilUrl)}">
                                    #/hasil-supervisi/${sup48Esc(t.token)}
                                </code>
                                <button type="button" class="btn-sm btn-soft-neutral"
                                    onclick="ksSup48SalinLinkHasil('${encodeURIComponent(hasilUrl)}', '${sup48Esc(t.nama)}')">
                                    📋 Salin Link
                                </button>
                                ${isDone ? `
                                    <a class="btn-sm btn-soft-success" style="text-decoration:none;"
                                        href="https://wa.me/?text=${waText}" target="_blank" rel="noopener">
                                        💬 Kirim WA
                                    </a>
                                ` : ''}
                                <button type="button" class="btn-sm btn-soft-primary"
                                    onclick="ksSup48BukaRaporHasil('${sup48Esc(t.token)}')">
                                    🔗 Buka Rapor
                                </button>
                            </div>

                            <div style="display:flex; gap:7px; flex-wrap:wrap;">
                                <button type="button" class="ks-btn-primary"
                                    onclick="ksSup48BukaModalPenilaian('${sup48Esc(t.id)}')">
                                    ${isDone ? '✏️ Edit Penilaian Akhir' : '🏅 Beri Penilaian & Terbitkan'}
                                </button>
                            </div>
                        </div>
                    </article>
                `;
            }).join('')}
        </div>
    `;

    // Tabel Resmi Khusus Cetak Rekap Supervisi Sekolah
    const printReportHTML = `
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>REKAPITULASI HASIL SUPERVISI AKADEMIK & PENILAIAN KINERJA GURU</h1>
            <h2>${sup48Esc(ctx.school.nama)} (NPSN: ${sup48Esc(ctx.school.npsn)})</h2>
            <p>Periode: ${sup48Esc(store.config.periode)} • Sudah Disupervisi: ${jmlSudah}/${teachers.length} Guru • Dicetak: ${sup48Esc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:32px;" class="col-center">No</th>
                        <th>Nama Guru & Tugas</th>
                        <th class="col-center">Status</th>
                        <th class="col-center">Admin</th>
                        <th class="col-center">Obs</th>
                        <th class="col-center">Skor Akhir</th>
                        <th class="col-center">Predikat</th>
                        <th>Saran Perbaikan Kepala Sekolah</th>
                        <th class="col-center">Konfirmasi Guru</th>
                    </tr>
                </thead>
                <tbody>
                    ${teachers.map((t, idx) => {
                        const res = t.finalResult;
                        const isDone = Boolean(res && res.locked && res.predikat);
                        return `
                            <tr>
                                <td class="col-center">${idx + 1}</td>
                                <td>
                                    <strong>${sup48Esc(t.nama)}</strong><br>
                                    <small>${sup48Esc(t.tugasLabel)}</small>
                                </td>
                                <td class="col-center">${isDone ? 'Sudah' : 'Belum'}</td>
                                <td class="col-center">${isDone && res.skorAdministrasi !== '' ? res.skorAdministrasi + '%' : '-'}</td>
                                <td class="col-center">${isDone && res.skorObservasi !== '' ? res.skorObservasi : '-'}</td>
                                <td class="col-center"><strong>${isDone ? res.skorAkhir : '-'}</strong></td>
                                <td class="col-center"><strong>${isDone ? sup48Esc(res.predikat) : '-'}</strong></td>
                                <td>${isDone ? sup48Esc(res.saran || '-') : '-'}</td>
                                <td class="col-center">${res?.teacherAck?.confirmed ? 'Sudah Dibaca' : (isDone ? 'Menunggu' : '-')}</td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Mengetahui,<br>Kepala ${sup48Esc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${sup48Esc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;

    return `
        <!-- Distribusi Predikat Supervisi Sekolah -->
        <section class="ks-sup48-dist-grid no-print">
            <div class="ks-pkg-sum-card">
                <span>Sudah / Belum Disupervisi</span>
                <strong><span style="color:#059669;">${jmlSudah}</span> / <span style="color:#b45309;">${jmlBelum}</span></strong>
                <small>${jmlAck} guru telah membaca & konfirmasi</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Amat Baik (91–100)</span>
                <strong style="color:#059669;">${jmlAB}</strong>
                <small>Predikat tertinggi</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Baik (76–90)</span>
                <strong style="color:#2563eb;">${jmlB}</strong>
                <small>Memenuhi standar mutu</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Cukup (61–75) & Kurang (≤ 60)</span>
                <strong><span style="color:#d97706;">${jmlC}</span> &nbsp;•&nbsp; <span style="color:#dc2626;">${jmlK}</span></strong>
                <small>${jmlC} Cukup • ${jmlK} Kurang</small>
            </div>
        </section>

        <!-- Filter & Cetak -->
        <section class="ks-gtk-toolbar-card no-print">
            <div class="ks-pd42-subpills" style="margin-bottom:10px;">
                <button type="button" class="ks-pd42-pill ${st.filterStatus === 'all' ? 'active' : ''}"
                    onclick="ksSup48SetFilter('filterStatus', 'all')">Semua (${teachers.length})</button>
                <button type="button" class="ks-pd42-pill ${st.filterStatus === 'sudah' ? 'active' : ''}"
                    onclick="ksSup48SetFilter('filterStatus', 'sudah')">✅ Sudah Disupervisi (${jmlSudah})</button>
                <button type="button" class="ks-pd42-pill ${st.filterStatus === 'belum' ? 'active' : ''}"
                    onclick="ksSup48SetFilter('filterStatus', 'belum')">⏳ Belum Disupervisi (${jmlBelum})</button>
                <button type="button" class="ks-pd42-pill ${st.filterStatus === 'ab' ? 'active' : ''}"
                    onclick="ksSup48SetFilter('filterStatus', 'ab')">Amat Baik (${jmlAB})</button>
                <button type="button" class="ks-pd42-pill ${st.filterStatus === 'b' ? 'active' : ''}"
                    onclick="ksSup48SetFilter('filterStatus', 'b')">Baik (${jmlB})</button>
                <button type="button" class="ks-pd42-pill ${st.filterStatus === 'c' ? 'active' : ''}"
                    onclick="ksSup48SetFilter('filterStatus', 'c')">Cukup (${jmlC})</button>
                <button type="button" class="ks-pd42-pill ${st.filterStatus === 'k' ? 'active' : ''}"
                    onclick="ksSup48SetFilter('filterStatus', 'k')">Kurang (${jmlK})</button>
            </div>

            <div class="ks-gtk-filter-row">
                <input type="text" class="form-control ks-gtk-search ks-sup48-search"
                    placeholder="🔍 Cari nama guru, predikat, atau isi saran..."
                    value="${sup48Esc(st.search)}"
                    oninput="ksSup48SetFilter('search', this.value)">

                <button type="button" class="ks-btn-primary" style="white-space:nowrap;" onclick="window.print()">
                    🖨️ Cetak Rekap Hasil Supervisi
                </button>
            </div>
        </section>

        ${cardsHTML}
        ${printReportHTML}
    `;
}

// =========================================================
// 2. MODAL PENILAIAN KINERJA AKHIR (SIMPAN & KUNCI -> STATUS SUDAH)
// =========================================================
function ksSup48BukaModalPenilaian(teacherId) {
    if (!window._ksSupLastCtx) return;
    const { ctx } = window._ksSupLastCtx;
    const { store, teachers } = ksSupGetSchoolTeachers(ctx);
    const t = teachers.find(x => x.id === teacherId);
    if (!t) return;

    const root = document.getElementById('ks-sup-modal-root');
    if (!root) return;

    const existing = store.results?.[t.id] || null;
    const admRec = store.adminScores?.[t.id] || {};
    const rubrikList = typeof ksSup47GetRubrikList === 'function' ? ksSup47GetRubrikList(store) : [];
    const admSum = (admRec.scores && typeof ksSup47ComputeAdminScore === 'function')
        ? ksSup47ComputeAdminScore(rubrikList, admRec.scores)
        : null;
    const diag = typeof ksSup47AnalyzeTeacherData === 'function'
        ? ksSup47AnalyzeTeacherData(t, ctx, store)
        : null;

    // Hitung saran nilai awal otomatis dari Tahap 47
    const autoAdmin = (admSum && admSum.terisi > 0) ? admSum.pct : (diag ? diag.skorAdminAcuan : '');
    const autoObs = admRec.obsLocked ? admRec.obsSkorKelas : (diag ? diag.skorDataKeseluruhan : '');
    const autoData = diag ? diag.skorDataKeseluruhan : '';

    const parts = [autoAdmin, autoObs, autoData].filter(v => v !== '' && v !== null && isFinite(Number(v))).map(Number);
    const autoFinal = parts.length > 0 ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : 82;

    const valAdmin = existing ? existing.skorAdministrasi : autoAdmin;
    const valObs   = existing ? existing.skorObservasi : autoObs;
    const valAkhir = existing ? existing.skorAkhir : autoFinal;
    const valPred  = existing ? existing.predikat : sup48PredikatFromScore(valAkhir);
    const valTgl   = existing?.tanggalPenilaian || admRec.obsTanggal || t.schedule?.tanggal || (typeof supTodayStr === 'function' ? supTodayStr() : '');

    const valApresiasi = existing ? existing.apresiasi : (admRec.obsApresiasi || (diag?.kekuatan?.join(' ') || ''));
    const valPerbaikan = existing ? existing.perbaikan : (admRec.obsPerbaikan || (diag?.perbaikan?.map((p, i) => `${i + 1}. ${p}`).join('\n') || ''));
    const valSaran     = existing ? existing.saran     : (admRec.obsSaran     || (diag?.saran?.map((s, i) => `${i + 1}. ${s}`).join('\n') || ''));
    const valRtl       = existing ? (existing.tindakLanjut || '') : '';

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksSupTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 650px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">PENILAIAN KINERJA SUPERVISI AKADEMIK</span>
                        <h3>${existing?.locked ? '✏️ Edit Penilaian Akhir Guru' : '🏅 Tetapkan Predikat & Saran Supervisi'}</h3>
                        <p><strong>${sup48Esc(t.nama)}</strong> • ${sup48Esc(t.tugasLabel)}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSupTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksSup48SimpanPenilaian(event, '${sup48Esc(t.id)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-sup47-assist-bar" style="margin-bottom:12px;">
                            <span>📊 Acuan Tahap 47: Admin <strong>${autoAdmin !== '' ? autoAdmin + '%' : '-'}</strong> • Observasi <strong>${autoObs !== '' ? autoObs : '-'}</strong> • Data Guru <strong>${autoData !== '' ? autoData : '-'}</strong></span>
                            <button type="button" class="btn-sm btn-soft-primary" onclick="ksSup48TarikDariTahap47('${sup48Esc(t.id)}')">
                                🔄 Tarik Ulang dari Tahap 47
                            </button>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sup48-in-adm">Skor Administrasi (%)</label>
                                <input type="number" id="sup48-in-adm" class="form-control" min="0" max="100"
                                    value="${sup48Esc(valAdmin)}" oninput="ksSup48RecalcPreview()">
                            </div>
                            <div class="form-group">
                                <label for="sup48-in-obs">Skor Observasi Kelas</label>
                                <input type="number" id="sup48-in-obs" class="form-control" min="0" max="100"
                                    value="${sup48Esc(valObs)}" oninput="ksSup48RecalcPreview()">
                            </div>
                            <div class="form-group">
                                <label for="sup48-in-tgl">Tanggal Penetapan *</label>
                                <input type="date" id="sup48-in-tgl" class="form-control" value="${sup48Esc(valTgl)}" required>
                            </div>
                        </div>

                        <div class="ks-pf-subbox" style="margin-top:0; margin-bottom:12px; background:#f0fdf4; border-color:#86efac;">
                            <div class="ks-pf-subbox-title">🏅 Keputusan Skor Akhir & Predikat Kinerja Guru</div>
                            <div class="ks-pf-grid-2">
                                <div class="form-group" style="margin-bottom:0;">
                                    <label for="sup48-in-akhir">Skor Akhir Supervisi (0–100) *</label>
                                    <input type="number" id="sup48-in-akhir" class="form-control" min="0" max="100"
                                        value="${sup48Esc(valAkhir)}" required
                                        oninput="ksSup48SyncPredikatDariSkor(this.value)">
                                    <span class="field-hint">91–100: Amat Baik • 76–90: Baik • 61–75: Cukup • ≤60: Kurang</span>
                                </div>
                                <div class="form-group" style="margin-bottom:0;">
                                    <label for="sup48-in-predikat">Predikat Resmi Guru *</label>
                                    <select id="sup48-in-predikat" class="form-control" required>
                                        ${KS_SUP48_PREDIKAT_LIST.map(p => `<option value="${p.label}" ${valPred === p.label ? 'selected' : ''}>${p.label} (${p.range})</option>`).join('')}
                                    </select>
                                    <span class="field-hint">Ditampilkan besar pada halaman rapor hasil guru.</span>
                                </div>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="sup48-in-apresiasi">Apresiasi / Kekuatan Guru</label>
                            <textarea id="sup48-in-apresiasi" class="form-control" rows="2"
                                placeholder="Hal baik yang patut diapresiasi dan dipertahankan...">${sup48Esc(valApresiasi)}</textarea>
                        </div>

                        <div class="form-group">
                            <label for="sup48-in-perbaikan">Hal yang Perlu Diperbaiki</label>
                            <textarea id="sup48-in-perbaikan" class="form-control" rows="3"
                                placeholder="Catatan temuan dari administrasi, observasi kelas, maupun capaian nilai murid...">${sup48Esc(valPerbaikan)}</textarea>
                        </div>

                        <div class="form-group">
                            <label for="sup48-in-saran">Saran Resmi Kepala Sekolah untuk Guru *</label>
                            <textarea id="sup48-in-saran" class="form-control" rows="3" required
                                placeholder="Tuliskan saran konkret yang perlu dilakukan guru sebagai tindak lanjut supervisi...">${sup48Esc(valSaran)}</textarea>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label for="sup48-in-rtl">Rencana Tindak Lanjut / Jadwal Pendampingan (Opsional)</label>
                            <input type="text" id="sup48-in-rtl" class="form-control"
                                placeholder="Contoh: Diskusi refleksi bersama pada Hari Belajar Guru pekan depan"
                                value="${sup48Esc(valRtl)}">
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksSupTutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan, Kunci & Terbitkan Hasil</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksSup48SyncPredikatDariSkor(val) {
    const sel = document.getElementById('sup48-in-predikat');
    if (sel && val !== '') {
        sel.value = sup48PredikatFromScore(val);
    }
}

function ksSup48RecalcPreview() {
    const a = document.getElementById('sup48-in-adm')?.value;
    const o = document.getElementById('sup48-in-obs')?.value;
    const arr = [a, o].filter(x => x !== '' && x !== undefined && isFinite(Number(x))).map(Number);
    if (arr.length === 0) return;
    const avg = Math.round(arr.reduce((x, y) => x + y, 0) / arr.length);
    const akhirEl = document.getElementById('sup48-in-akhir');
    if (akhirEl) {
        akhirEl.value = avg;
        ksSup48SyncPredikatDariSkor(avg);
    }
}

function ksSup48TarikDariTahap47(teacherId) {
    if (!window._ksSupLastCtx) return;
    const { ctx } = window._ksSupLastCtx;
    const { store, teachers } = ksSupGetSchoolTeachers(ctx);
    const t = teachers.find(x => x.id === teacherId);
    if (!t) return;

    const admRec = store.adminScores?.[t.id] || {};
    const rubrikList = typeof ksSup47GetRubrikList === 'function' ? ksSup47GetRubrikList(store) : [];
    const admSum = (admRec.scores && typeof ksSup47ComputeAdminScore === 'function')
        ? ksSup47ComputeAdminScore(rubrikList, admRec.scores)
        : null;
    const diag = typeof ksSup47AnalyzeTeacherData === 'function'
        ? ksSup47AnalyzeTeacherData(t, ctx, store)
        : null;

    const autoAdmin = (admSum && admSum.terisi > 0) ? admSum.pct : (diag ? diag.skorAdminAcuan : '');
    const autoObs = admRec.obsLocked ? admRec.obsSkorKelas : (diag ? diag.skorDataKeseluruhan : '');
    const parts = [autoAdmin, autoObs].filter(v => v !== '' && isFinite(Number(v))).map(Number);
    const autoFinal = parts.length > 0 ? Math.round(parts.reduce((a, b) => a + b, 0) / parts.length) : 80;

    if (document.getElementById('sup48-in-adm')) document.getElementById('sup48-in-adm').value = autoAdmin;
    if (document.getElementById('sup48-in-obs')) document.getElementById('sup48-in-obs').value = autoObs;
    if (document.getElementById('sup48-in-akhir')) {
        document.getElementById('sup48-in-akhir').value = autoFinal;
        ksSup48SyncPredikatDariSkor(autoFinal);
    }
    if (document.getElementById('sup48-in-apresiasi')) {
        document.getElementById('sup48-in-apresiasi').value = admRec.obsApresiasi || (diag?.kekuatan?.join(' ') || '');
    }
    if (document.getElementById('sup48-in-perbaikan')) {
        document.getElementById('sup48-in-perbaikan').value = admRec.obsPerbaikan || (diag?.perbaikan?.map((p, i) => `${i + 1}. ${p}`).join('\n') || '');
    }
    if (document.getElementById('sup48-in-saran')) {
        document.getElementById('sup48-in-saran').value = admRec.obsSaran || (diag?.saran?.map((s, i) => `${i + 1}. ${s}`).join('\n') || '');
    }
    if (typeof showToast === 'function') showToast('🔄 Skor dan catatan terbaru dari Tahap 47 berhasil ditarik.', 'info');
}

function ksSup48SimpanPenilaian(event, teacherId) {
    event.preventDefault();
    if (!window._ksSupLastCtx) return;
    const { sess, ctx } = window._ksSupLastCtx;
    const { store, teachers } = ksSupGetSchoolTeachers(ctx);
    const t = teachers.find(x => x.id === teacherId);
    if (!t) return;

    const diag = typeof ksSup47AnalyzeTeacherData === 'function'
        ? ksSup47AnalyzeTeacherData(t, ctx, store)
        : null;

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    const rawAdm = (document.getElementById('sup48-in-adm')?.value || '').trim();
    const rawObs = (document.getElementById('sup48-in-obs')?.value || '').trim();
    const skorAkhir = Math.max(0, Math.min(100, Number(document.getElementById('sup48-in-akhir')?.value || 0)));
    const predikat = document.getElementById('sup48-in-predikat')?.value || sup48PredikatFromScore(skorAkhir);

    const prevAck = store.results?.[teacherId]?.teacherAck || null;

    store.results[teacherId] = {
        skorAdministrasi: rawAdm !== '' ? Math.max(0, Math.min(100, Number(rawAdm))) : '',
        skorObservasi:    rawObs !== '' ? Math.max(0, Math.min(100, Number(rawObs))) : '',
        skorDataGuru:     diag ? diag.skorDataKeseluruhan : '',
        ketuntasanSnap:   diag?.akademik?.pctTuntasKKTP ?? null,
        kehadiranSnap:    diag?.kehadiranGuruPct ?? null,
        skorAkhir,
        predikat,
        tanggalPenilaian: document.getElementById('sup48-in-tgl')?.value || (typeof supTodayStr === 'function' ? supTodayStr() : ''),
        apresiasi:        (document.getElementById('sup48-in-apresiasi')?.value || '').trim(),
        perbaikan:        (document.getElementById('sup48-in-perbaikan')?.value || '').trim(),
        saran:            (document.getElementById('sup48-in-saran')?.value || '').trim(),
        tindakLanjut:     (document.getElementById('sup48-in-rtl')?.value || '').trim(),
        penilaiNama:      syncedKepsek.nama,
        locked:           true,
        updatedAt:        new Date().toISOString(),
        teacherAck:       prevAck
    };

    ksSupSaveSchoolStore(ctx.school.id, store);
    if (typeof ksSupTutupModal === 'function') ksSupTutupModal();

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Terbitkan Hasil Supervisi', 'Portal Kepala Sekolah', `${t.nama} — Predikat ${predikat} (${skorAkhir})`, sess);
    }
    if (typeof showToast === 'function') {
        showToast(`✅ Hasil supervisi ${t.nama} (${predikat}) terkunci! Status kini "Sudah Disupervisi" & siap dibuka melalui link hasil guru.`, 'success');
    }
    if (typeof ksSupRefreshUI === 'function') ksSupRefreshUI();
}

// =========================================================
// 3. HALAMAN RAPOR HASIL SUPERVISI GURU (#/hasil-supervisi/:token)
// =========================================================
function renderHalamanRaporHasilSupervisiGuru(token) {
    const appEl = document.getElementById('app');
    if (!appEl) return false;

    const resolved = typeof ksSupResolveToken === 'function' ? ksSupResolveToken(token) : null;
    if (!resolved) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <div class="ks-setor-wrap">
                    <section class="ks-placeholder-card" style="text-align:center; padding:36px 24px;">
                        <div style="font-size:2.4rem; margin-bottom:10px;">🏅</div>
                        <h2 style="margin:0 0 8px;">Tautan Hasil Supervisi Tidak Valid</h2>
                        <p style="color:#64748b; max-width:480px; margin:0 auto 18px;">
                            Link rapor hasil supervisi tidak ditemukan atau akun guru sedang nonaktif. Hubungi Kepala Sekolah untuk mendapatkan tautan terbaru.
                        </p>
                        <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/'">
                            ← Kembali ke Halaman Utama
                        </button>
                    </section>
                </div>
            </div>
        `;
        return true;
    }

    const store = ksSupGetSchoolStore(resolved.school.id);
    const res = store.results?.[resolved.teacher.id] || null;
    const schedule = store.schedules?.[resolved.teacher.id] || null;
    const isPublished = Boolean(res && res.locked && res.predikat);

    const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
    const isKepsekPreview = sess?.role === 'kepsek';
    const isGuruSelf = sess?.role === 'guru' && sess?.userId === resolved.teacher.id;
    const isReadOnlyMon = typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive();

    const backAction = isKepsekPreview
        ? `ksNavigate('/kepsek/supervisi-akademik')`
        : (isGuruSelf ? `navigateTo('/guru/dashboard')` : `window.location.hash='#/'`);
    const backLabel = isKepsekPreview
        ? '← Kembali ke Supervisi Akademik'
        : (isGuruSelf ? '← Kembali ke Dashboard Guru' : '← Halaman Login');

    if (!isPublished) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <header class="ks-setor-topbar no-print">
                    <div class="ks-setor-topbar-inner">
                        <div class="ks-setor-brand">
                            <span class="ks-brand-badge">🏅</span>
                            <div>
                                <strong>Rapor Hasil Supervisi Akademik</strong>
                                <span>${sup48Esc(resolved.school.nama)} • NPSN ${sup48Esc(resolved.school.npsn)}</span>
                            </div>
                        </div>
                        <button type="button" class="ks-btn-outline" onclick="${backAction}">${backLabel}</button>
                    </div>
                </header>

                <main class="ks-setor-wrap">
                    <section class="ks-placeholder-card" style="text-align:center; padding:38px 24px;">
                        <div style="font-size:2.6rem; margin-bottom:10px;">⏳</div>
                        <span class="ks-dev-pill" style="margin-bottom:10px;">Menunggu Penilaian Akhir Kepala Sekolah</span>
                        <h2 style="margin:6px 0 8px;">Hasil Supervisi untuk ${sup48Esc(resolved.teacher.nama)} Belum Diterbitkan</h2>
                        <p style="color:#475569; max-width:540px; margin:0 auto 18px; line-height:1.6;">
                            ${schedule?.tanggal
                                ? `Anda terjadwal supervisi pada <strong>${sup48Esc(sup48FormatTanggal(schedule.tanggal))}</strong> pukul <strong>${sup48Esc(schedule.jamMulai || '08:00')}</strong>. Predikat dan saran resmi akan tampil otomatis di halaman ini setelah Kepala Sekolah mengunci hasil penilaian.`
                                : `Kepala Sekolah belum menerbitkan penilaian akhir supervisi untuk periode <strong>${sup48Esc(store.config.periode)}</strong>.`}
                        </p>
                        <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
                            <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/supervisi-upload/${sup48Esc(resolved.token)}'">
                                📤 Unggah Berkas Supervisi
                            </button>
                            <button type="button" class="ks-btn-outline" onclick="${backAction}">${backLabel}</button>
                        </div>
                    </section>
                </main>
            </div>
        `;
        window.scrollTo({ top: 0, behavior: 'instant' });
        return true;
    }

    const predMeta = sup48GetPredikatMetaByLabel(res.predikat);
    const ack = res.teacherAck || null;

    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar no-print">
                <div class="ks-setor-topbar-inner">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge">🏅</span>
                        <div>
                            <strong>Rapor Hasil Supervisi Akademik Guru</strong>
                            <span>${sup48Esc(resolved.school.nama)} • ${sup48Esc(store.config.periode)}</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap;">
                        <button type="button" class="ks-btn-primary" onclick="window.print()">
                            🖨️ Cetak Rapor Supervisi
                        </button>
                        <button type="button" class="ks-btn-outline" onclick="${backAction}">${backLabel}</button>
                    </div>
                </div>
            </header>

            <main class="ks-setor-wrap">
                ${isKepsekPreview ? `
                    <div class="ks-att-cross-alert no-print" style="margin-bottom:16px;">
                        👁️ <strong>Pratinjau Rapor Hasil Guru (Sesi Kepala Sekolah):</strong> Tampilan inilah yang dilihat oleh <strong>${sup48Esc(resolved.teacher.nama)}</strong> saat membuka link hasil supervisinya.
                    </div>
                ` : ''}

                <!-- Kartu Rapor Resmi Supervisi Akademik -->
                <article class="ks-sup48-rapor-sheet">
                    <div class="ks-sup48-rapor-head">
                        <div class="ks-sup48-rh-left">
                            <span class="ks-sup48-eyebrow">LEMBAR HASIL SUPERVISI AKADEMIK • ${sup48Esc(store.config.periode.toUpperCase())}</span>
                            <h1>${sup48Esc(resolved.school.nama)}</h1>
                            <p>NPSN: <strong>${sup48Esc(resolved.school.npsn)}</strong> • Tanggal Penetapan: <strong>${sup48Esc(sup48FormatTanggal(res.tanggalPenilaian))}</strong></p>
                        </div>
                        <div class="ks-sup48-pred-hero ${predMeta.cls}">
                            <small>PREDIKAT KINERJA</small>
                            <strong>${sup48Esc(res.predikat)}</strong>
                            <span>Skor Akhir: ${sup48Esc(res.skorAkhir)} / 100 (${sup48Esc(predMeta.range)})</span>
                        </div>
                    </div>

                    <div class="ks-sup48-rapor-id">
                        <div>
                            <label>Nama Guru</label>
                            <strong>${sup48Esc(resolved.teacher.nama)}</strong>
                        </div>
                        <div>
                            <label>Tugas / Jabatan</label>
                            <strong>${sup48Esc(resolved.tugasLabel)}</strong>
                        </div>
                        <div>
                            <label>Supervisor / Penilai</label>
                            <strong>${sup48Esc(res.penilaiNama || 'Kepala Sekolah')}</strong>
                        </div>
                    </div>

                    <div class="ks-sup48-rapor-desc">
                        <span>📌 <strong>Keterangan Predikat (${sup48Esc(res.predikat)}):</strong> ${sup48Esc(predMeta.desc)}</span>
                    </div>

                    <!-- Rincian Skor -->
                    <div class="ks-sup48-rapor-scores">
                        <div class="ks-sup48-rs-box">
                            <label>Administrasi Pembelajaran</label>
                            <strong>${res.skorAdministrasi !== '' && res.skorAdministrasi !== undefined ? res.skorAdministrasi + '%' : '—'}</strong>
                            <small>Kelengkapan perangkat ajar</small>
                        </div>
                        <div class="ks-sup48-rs-box">
                            <label>Observasi Pelaksanaan</label>
                            <strong>${res.skorObservasi !== '' && res.skorObservasi !== undefined ? res.skorObservasi : '—'}</strong>
                            <small>Pengamatan pembelajaran kelas</small>
                        </div>
                        <div class="ks-sup48-rs-box">
                            <label>Capaian Nilai Murid (KKTP)</label>
                            <strong>${res.ketuntasanSnap !== null && res.ketuntasanSnap !== undefined ? res.ketuntasanSnap + '%' : '—'}</strong>
                            <small>Ketuntasan belajar peserta didik</small>
                        </div>
                        <div class="ks-sup48-rs-box">
                            <label>Skor Akhir Supervisi</label>
                            <strong style="color:#059669;">${sup48Esc(res.skorAkhir)}</strong>
                            <small>Predikat: ${sup48Esc(res.predikat)}</small>
                        </div>
                    </div>

                    <!-- Isi Evaluasi, Perbaikan & Saran Kepala Sekolah -->
                    <div class="ks-sup48-rapor-sections">
                        ${res.apresiasi ? `
                            <div class="ks-sup48-rsec rsec-good">
                                <h3>✅ Kekuatan & Apresiasi</h3>
                                <p>${sup48Esc(res.apresiasi).replace(/\n/g, '<br>')}</p>
                            </div>
                        ` : ''}

                        ${res.perbaikan ? `
                            <div class="ks-sup48-rsec rsec-warn">
                                <h3>⚠️ Hal yang Perlu Diperbaiki</h3>
                                <p>${sup48Esc(res.perbaikan).replace(/\n/g, '<br>')}</p>
                            </div>
                        ` : ''}

                        <div class="ks-sup48-rsec rsec-saran">
                            <h3>💡 Saran Resmi & Rekomendasi Kepala Sekolah</h3>
                            <p>${sup48Esc(res.saran || '-').replace(/\n/g, '<br>')}</p>
                            ${res.tindakLanjut ? `
                                <div class="ks-sup48-rtl-strip">
                                    <strong>🗓️ Rencana Tindak Lanjut:</strong> ${sup48Esc(res.tindakLanjut)}
                                </div>
                            ` : ''}
                        </div>
                    </div>

                    <!-- Konfirmasi Refleksi Guru (Umpan Balik Dua Arah) -->
                    <div class="ks-sup48-ack-box">
                        <h3>🤝 Konfirmasi & Refleksi Tindak Lanjut Guru</h3>
                        ${ack?.confirmed ? `
                            <div class="ks-sup48-ack-done">
                                <span class="ks-active-pill">✓ Sudah Dibaca & Dikonfirmasi Guru • ${sup48Esc(sup48FormatWaktu(ack.confirmedAt))}</span>
                                <p style="margin:8px 0 0; font-size:0.86rem; color:#0f172a;">
                                    <strong>Refleksi / Komitmen Guru:</strong> ${sup48Esc(ack.refleksi || 'Siap menindaklanjuti seluruh saran pembinaan Kepala Sekolah.')}
                                </p>
                            </div>
                        ` : (isKepsekPreview || isReadOnlyMon ? `
                            <p class="ks-pf-empty-txt" style="margin:0;">Menunggu guru membuka tautan ini dan menekan tombol konfirmasi tindak lanjut.</p>
                        ` : `
                            <form class="no-print" onsubmit="ksSup48KonfirmasiGuru(event, '${sup48Esc(resolved.school.id)}', '${sup48Esc(resolved.teacher.id)}', '${sup48Esc(resolved.token)}')">
                                <div class="form-group" style="margin-bottom:10px;">
                                    <label for="sup48-ack-refleksi">Tuliskan refleksi singkat & komitmen perbaikan Anda *</label>
                                    <textarea id="sup48-ack-refleksi" class="form-control" rows="2" required
                                        placeholder="Contoh: Terima kasih atas masukannya. Saya akan melengkapi program remedial dan memperkaya media pembelajaran pada pertemuan berikutnya."></textarea>
                                </div>
                                <button type="submit" class="ks-btn-primary">
                                    ✓ Konfirmasi Sudah Dibaca & Siap Tindak Lanjut
                                </button>
                            </form>
                        `)}
                    </div>

                    <!-- Blok Tanda Tangan Cetak Resmi -->
                    <div class="ks-sup47-print-dual-sign ks-pd42-print-only" style="margin-top:26px;">
                        <div>
                            <p>Guru yang Disupervisi,</p>
                            <div class="ks-pkg-sign-space"></div>
                            <strong>${sup48Esc(resolved.teacher.nama)}</strong>
                        </div>
                        <div>
                            <p>Kepala ${sup48Esc(resolved.school.nama)},</p>
                            <div class="ks-pkg-sign-space"></div>
                            <strong>${sup48Esc(res.penilaiNama || 'Kepala Sekolah')}</strong>
                        </div>
                    </div>
                </article>
            </main>
        </div>
    `;

    window.scrollTo({ top: 0, behavior: 'instant' });
    return true;
}

function ksSup48KonfirmasiGuru(event, schoolId, teacherId, token) {
    event.preventDefault();
    if (typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive()) {
        if (typeof ksMonitorNotifyBlocked === 'function') ksMonitorNotifyBlocked();
        return;
    }
    const refleksi = (document.getElementById('sup48-ack-refleksi')?.value || '').trim();
    if (!refleksi) return;

    const store = ksSupGetSchoolStore(schoolId);
    if (!store.results?.[teacherId]) return;

    store.results[teacherId].teacherAck = {
        confirmed: true,
        refleksi,
        confirmedAt: new Date().toISOString()
    };
    ksSupSaveSchoolStore(schoolId, store);

    const resolved = typeof ksSupResolveToken === 'function' ? ksSupResolveToken(token) : null;
    if (resolved && typeof gtkLogRecordActivity === 'function') {
        gtkLogRecordActivity(
            schoolId,
            teacherId,
            resolved.teacher.nama,
            resolved.teacher.subRole || 'Guru',
            'Konfirmasi Hasil Supervisi',
            'Supervisi Akademik',
            `Predikat ${store.results[teacherId].predikat}`
        );
    }

    if (typeof showToast === 'function') {
        showToast('✅ Konfirmasi & refleksi tindak lanjut Anda berhasil dicatat dan langsung tampil di Portal Kepala Sekolah.', 'success');
    }
    renderHalamanRaporHasilSupervisiGuru(token);
}

// =========================================================
// 4. AKSI FILTER, SALIN LINK & BUKA RAPOR HASIL
// =========================================================
function ksSup48SetFilter(key, val) {
    window._ksSup48State[key] = val;
    if (typeof ksSupRefreshUI === 'function') ksSupRefreshUI();
    if (key === 'search') {
        const inp = document.querySelector('.ks-sup48-search');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksSup48SalinLinkHasil(encUrl, namaGuru) {
    const url = decodeURIComponent(encUrl || '');
    const done = () => {
        if (typeof showToast === 'function') {
            showToast(`📋 Link Rapor Hasil Supervisi ${namaGuru} berhasil disalin!`, 'success');
        }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(() => prompt('Salin link hasil supervisi:', url));
    } else {
        prompt('Salin link hasil supervisi:', url);
    }
}

function ksSup48BukaRaporHasil(token) {
    if (typeof navigateTo === 'function') navigateTo('/hasil-supervisi/' + token);
    else window.location.hash = '#/hasil-supervisi/' + token;
}

// =========================================================
// 5. PENGAKTIFAN OTOMATIS SUB-TAB 5 DI KURIKULUM & PEMBELAJARAN
//    (MENGGANTIKAN PLACEHOLDER "BELUM BERFUNGSI" TAHAP 43)
// =========================================================
function ksSup48SyncKurikulumSupervisiBadge() {
    try {
        const btn = document.querySelector('#ks-kur-root button[onclick*="ksKurSwitchTab(\'supervisi\')"]');
        if (!btn) return;
        const badge = btn.querySelector('.ks-gtk-tab-badge');
        if (badge && window._ksKurLastCtx?.ctx) {
            const { teachers } = ksSupGetSchoolTeachers(window._ksKurLastCtx.ctx);
            const done = teachers.filter(t => t.supStatus === 'sudah').length;
            badge.textContent = `${done}/${teachers.length}`;
            badge.classList.remove('is-soon');
        }
    } catch (e) {}
}

window.ksKurNotifySupervisiBelumBerfungsi = function () {
    // Sub-tab Supervisi Pelaksanaan di Kurikulum kini sudah terhubung aktif ke Modul Supervisi Akademik
};

window.ksKurBuildTabSupervisiPlaceholderHTML = function (ctx) {
    const { store, teachers } = ksSupGetSchoolTeachers(ctx);
    const total = teachers.length;
    const done = teachers.filter(t => t.supStatus === 'sudah').length;
    const sched = teachers.filter(t => t.supStatus === 'terjadwal').length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    setTimeout(ksSup48SyncKurikulumSupervisiBadge, 30);

    return `
        <section class="ks-pf-card" style="margin-bottom:16px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🔍 Supervisi Pelaksanaan Pembelajaran</h3>
                        <span class="ks-active-pill">✓ Terhubung Modul Supervisi Akademik</span>
                    </div>
                    <p>Ringkasan pelaksanaan supervisi pembelajaran periode <strong>${sup48Esc(store.config.periode)}</strong> di ${sup48Esc(ctx.school.nama)} (${done}/${total} guru selesai • ${pct}%).</p>
                </div>
                <button type="button" class="ks-btn-primary" onclick="ksNavigate('/kepsek/supervisi-akademik')">
                    🚀 Buka Halaman Supervisi Akademik →
                </button>
            </div>

            ${total === 0 ? `
                <div class="ks-pf-empty-box">Belum ada guru aktif terdaftar di sekolah ini.</div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:40px;" class="col-center">No</th>
                                <th>Nama Guru & Tugas</th>
                                <th class="col-center">Status Supervisi</th>
                                <th>Jadwal Pelaksanaan</th>
                                <th class="col-center">Predikat Akhir</th>
                                <th class="col-center">Rapor</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${teachers.map((t, idx) => {
                                const res = t.finalResult;
                                const isDone = Boolean(res && res.locked && res.predikat);
                                return `
                                    <tr>
                                        <td class="col-center">${idx + 1}</td>
                                        <td>
                                            <strong>${sup48Esc(t.nama)}</strong>
                                            <div class="siswa-cell-sub">${sup48Esc(t.tugasLabel)}</div>
                                        </td>
                                        <td class="col-center">
                                            ${isDone
                                                ? `<span class="ks-active-pill">✅ Sudah Disupervisi</span>`
                                                : (t.supStatus === 'terjadwal'
                                                    ? `<span class="ks-pd42-fu-pill st-dipantau">🗓️ Terjadwal</span>`
                                                    : `<span class="ks-dev-pill">⏳ Belum Disupervisi</span>`)}
                                        </td>
                                        <td>${t.schedule?.tanggal ? sup48Esc(sup48FormatTanggal(t.schedule.tanggal)) : '<span class="ks-pf-empty-txt">Belum dijadwalkan</span>'}</td>
                                        <td class="col-center">${isDone ? `<strong>${sup48Esc(res.predikat)}</strong> (${res.skorAkhir})` : '<span class="ks-pf-empty-txt">—</span>'}</td>
                                        <td class="col-center">
                                            ${isDone
                                                ? `<button type="button" class="btn-sm btn-soft-primary" onclick="ksSup48BukaRaporHasil('${sup48Esc(t.token)}')">🔗 Rapor</button>`
                                                : `<button type="button" class="btn-sm btn-soft-neutral" onclick="ksNavigate('/kepsek/supervisi-akademik')">Kelola</button>`}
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
};

// =========================================================
// 6. DAFTARKAN SUB-TAB 4 & ROUTER HALAMAN RAPOR HASIL GURU
// =========================================================
window.KEPSEK_SUP_TAB_RENDERERS = window.KEPSEK_SUP_TAB_RENDERERS || {};
window.KEPSEK_SUP_TAB_RENDERERS.hasil = function (sess, ctx, store, teachers) {
    return ksSupBuildTabHasilHTML(sess, ctx, store, teachers);
};

function sup48HandleHasilRoute(path) {
    if (!path || !path.startsWith('/hasil-supervisi/')) return false;
    const token = path.slice('/hasil-supervisi/'.length);
    return renderHalamanRaporHasilSupervisiGuru(token);
}

window.addEventListener('hashchange', (event) => {
    const p = sup48GetHashPath();
    if (p.startsWith('/hasil-supervisi/')) {
        event.stopImmediatePropagation();
        sup48HandleHasilRoute(p);
        return;
    }
    if (p === '/kepsek/kurikulum-pembelajaran') {
        setTimeout(ksSup48SyncKurikulumSupervisiBadge, 90);
    }
}, true);

window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isSup48Wrapped) {
        const origRoute = window.handleRouteChange;
        window.handleRouteChange = function (...args) {
            const p = sup48GetHashPath();
            if (p.startsWith('/hasil-supervisi/')) {
                return sup48HandleHasilRoute(p);
            }
            return origRoute.apply(this, args);
        };
        window.handleRouteChange._isSup48Wrapped = true;
    }

    if (typeof window.ksKurRefreshUI === 'function' && !window.ksKurRefreshUI._isSup48Wrapped) {
        const origKurRefresh = window.ksKurRefreshUI;
        window.ksKurRefreshUI = function (...args) {
            const r = origKurRefresh.apply(this, args);
            setTimeout(ksSup48SyncKurikulumSupervisiBadge, 40);
            return r;
        };
        window.ksKurRefreshUI._isSup48Wrapped = true;
    }

    setTimeout(() => {
        const p = sup48GetHashPath();
        if (p.startsWith('/hasil-supervisi/')) {
            sup48HandleHasilRoute(p);
        } else if (p === '/kepsek/kurikulum-pembelajaran') {
            ksSup48SyncKurikulumSupervisiBadge();
        }
    }, 230);
});