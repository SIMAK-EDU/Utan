/* =========================================================
   TAHAP 50: RUANG KERJA PELAKSANAAN PROGRAM GURU (#/guru/program-tugas),
   INDIKATOR KEBERHASILAN DINAMIS, LOGBOOK, UNGGAH BUKTI (EduFileVault)
   & SUB-TAB 3 PANTAUAN DELEGASI DI PORTAL KEPALA SEKOLAH
   ========================================================= */

window._ksPk50State = {
    // State Sub-Tab 3 (Portal Kepala Sekolah)
    filterPicId: 'all',
    filterStatus: 'all',
    search: '',
    // State Ruang Kerja Program Guru (#/guru/program-tugas)
    selectedProgId: '',
    pendingEvidenceFile: null,
    evidenceJenis: 'foto', // 'foto' | 'dokumen'
    workspaceContext: null // { mode: 'guru'|'kepsek_self', schoolId, schoolName, schoolNpsn, userId, userName, userRoleLabel }
};

function pk50Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function pk50TodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function pk50FormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof pkFormatTanggal === 'function') return pkFormatTanggal(dateStr);
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    return dateStr;
}

function pk50FormatWaktu(isoStr) {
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

function pk50GetHashPath() {
    return window.location.hash.replace(/^#/, '').split('?')[0] || '/';
}

function pk50IsReadOnlyMonitor() {
    return typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive();
}

function pk50GetProgramsForUser(schoolId, userId, isKepsekSelf = false) {
    if (typeof ksProkerGetSchoolStore !== 'function') return [];
    const store = ksProkerGetSchoolStore(schoolId);
    return (store.programs || []).filter(p => {
        if (isKepsekSelf) return p.picId === '__kepsek__';
        if (p.picId === userId) return true;
        return Array.isArray(p.timPendukung) && p.timPendukung.some(t => t.id === userId);
    });
}

// =========================================================
// 1. SUB-TAB 3 DI PORTAL KEPSEK: PANTAUAN INDIKATOR & DELEGASI GURU
// =========================================================
function ksProkerBuildTabPantauanHTML(sess, ctx, store, enriched, staffList) {
    const st = window._ksPk50State;
    const q = (st.search || '').trim().toLowerCase();

    const filtered = enriched.filter(p => {
        if (st.filterPicId !== 'all' && p.picId !== st.filterPicId) return false;
        if (st.filterStatus !== 'all' && p.metrics.status !== st.filterStatus) return false;
        if (q) {
            const indTxt = (p.indicators || []).map(i => `${i.judul} ${i.targetUkuran}`).join(' ');
            const hay = `${p.nama} ${p.picNameLive} ${p.bidang} ${indTxt}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const totalInd = enriched.reduce((a, p) => a + p.metrics.indTotal, 0);
    const totalIndDone = enriched.reduce((a, p) => a + p.metrics.indTercapai, 0);
    const totalLog = enriched.reduce((a, p) => a + p.metrics.logCount, 0);
    const jmlMenungguVerif = enriched.filter(p => p.metrics.status === 'menunggu_verifikasi').length;
    const jmlKepsekSelf = enriched.filter(p => p.picId === '__kepsek__').length;

    return `
        <section class="ks-pkg-summary-grid no-print">
            <div class="ks-pkg-sum-card">
                <span>Total Indikator Disusun Guru</span>
                <strong>${totalInd}</strong>
                <small>✅ ${totalIndDone} indikator sudah tercapai</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Catatan Logbook Pelaksanaan</span>
                <strong>${totalLog}</strong>
                <small>Laporan aktivitas dari ruang kerja guru</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Menunggu Verifikasi Selesai</span>
                <strong style="${jmlMenungguVerif > 0 ? 'color:#d97706;' : 'color:#059669;'}">${jmlMenungguVerif}</strong>
                <small>Program diajukan selesai oleh guru</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Program Dipegang Kepsek</span>
                <strong>${jmlKepsekSelf}</strong>
                <small>${jmlKepsekSelf > 0 ? 'Dapat dikelola langsung dari sini' : 'Seluruh program didelegasikan ke guru'}</small>
            </div>
        </section>

        <section class="ks-gtk-toolbar-card no-print">
            <div class="ks-gtk-filter-row">
                <input type="text" class="form-control ks-gtk-search ks-pk50-search"
                    placeholder="🔍 Cari program, guru PIC, atau bunyi indikator keberhasilan..."
                    value="${pk50Esc(st.search)}"
                    oninput="ksPk50SetFilter('search', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksPk50SetFilter('filterPicId', this.value)">
                    <option value="all" ${st.filterPicId === 'all' ? 'selected' : ''}>Semua Penanggung Jawab</option>
                    ${staffList.map(g => `<option value="${pk50Esc(g.id)}" ${st.filterPicId === g.id ? 'selected' : ''}>${pk50Esc(g.nama)}</option>`).join('')}
                    ${jmlKepsekSelf > 0 ? `<option value="__kepsek__" ${st.filterPicId === '__kepsek__' ? 'selected' : ''}>Kepala Sekolah (Langsung)</option>` : ''}
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksPk50SetFilter('filterStatus', this.value)">
                    <option value="all" ${st.filterStatus === 'all' ? 'selected' : ''}>Semua Status</option>
                    <option value="belum" ${st.filterStatus === 'belum' ? 'selected' : ''}>⏳ Belum Dimulai</option>
                    <option value="berjalan" ${st.filterStatus === 'berjalan' ? 'selected' : ''}>🔄 Sedang Dilaksanakan</option>
                    <option value="menunggu_verifikasi" ${st.filterStatus === 'menunggu_verifikasi' ? 'selected' : ''}>📨 Menunggu Verifikasi</option>
                    <option value="selesai" ${st.filterStatus === 'selesai' ? 'selected' : ''}>✅ Selesai Terverifikasi</option>
                </select>
            </div>

            <div class="ks-gtk-info-strip">
                <span>🔄 <strong>Sinkronisasi Dua Arah:</strong> Setiap butir indikator yang disusun dan dicentang oleh Guru PIC pada menu <strong>Kelola Pelaksanaan Program</strong> di Dashboard Gurunya langsung muncul secara <em>real-time</em> di bawah ini.</span>
            </div>
        </section>

        ${filtered.length === 0 ? `
            <section class="ks-pf-card">
                <div class="ks-pf-empty-box" style="padding:28px;">
                    ${enriched.length === 0
                        ? 'Belum ada program kerja yang dibuat. Tambahkan program pada tab <strong>📋 RKT, RKS & Prioritas</strong> terlebih dahulu.'
                        : 'Tidak ada program kerja yang cocok dengan filter atau pencarian Anda.'}
                </div>
            </section>
        ` : `
            <div class="ks-pk50-monitor-stack">
                ${filtered.map(p => {
                    const m = p.metrics;
                    const jMeta = (typeof KS_PROKER_JENIS !== 'undefined' && KS_PROKER_JENIS[p.jenis])
                        ? KS_PROKER_JENIS[p.jenis]
                        : { short: p.jenis, cls: 'jenis-rkt' };
                    const inds = Array.isArray(p.indicators) ? p.indicators : [];
                    const logs = Array.isArray(p.logbook) ? p.logbook : [];
                    const evs = Array.isArray(p.evidences) ? p.evidences : [];
                    const arahan = p.kepsekReview?.arahan || '';

                    return `
                        <article class="ks-pf-card ks-pk50-mon-card">
                            <div class="ks-pk49-card-head" style="margin-bottom:12px;">
                                <div>
                                    <div class="ks-gtk-name-row">
                                        <span class="ks-pk49-jenis-pill ${jMeta.cls}">${pk50Esc(jMeta.short)}</span>
                                        ${p.isPrioritas ? `<span class="ks-pk49-prio-pill">⭐ Prioritas</span>` : ''}
                                        <span class="ks-pk49-st-chip ${m.statusMeta.cls}">${m.statusMeta.ico} ${m.statusMeta.label}</span>
                                        ${m.isOverdue ? `<span class="ks-pk49-due-pill is-late">⚠️ Terlambat ${Math.abs(m.daysLeft)} hr</span>` : ''}
                                    </div>
                                    <h3 class="ks-pk49-card-title">${pk50Esc(p.nama)}</h3>
                                    <div class="ks-gtk-subline">
                                        <span>👨‍🏫 PIC: <strong>${pk50Esc(p.picNameLive)}</strong>${p.picTugasLive ? ' (' + pk50Esc(p.picTugasLive) + ')' : ''}</span>
                                        <span>• 🗓️ ${pk50Esc(pk50FormatTanggal(p.tanggalMulai))} – ${pk50Esc(pk50FormatTanggal(p.tanggalSelesai))}</span>
                                    </div>
                                </div>

                                <div class="ks-pk49-status-box">
                                    <strong>${m.progress}%</strong>
                                    <div class="ks-att-pct-track" style="width:120px;">
                                        <div class="ks-att-pct-fill ${m.status === 'selesai' ? 'bar-great' : (m.isOverdue ? 'bar-low' : 'bar-good')}" style="width:${m.progress}%;"></div>
                                    </div>
                                    <span class="siswa-cell-sub">${m.indTercapai}/${m.indTotal} indikator • ${m.buktiCount} bukti</span>
                                </div>
                            </div>

                            <!-- Daftar Indikator Keberhasilan yang Disusun Guru -->
                            <div class="ks-pf-subbox" style="margin-top:0; margin-bottom:11px;">
                                <div class="ks-pf-subbox-title">🎯 Indikator Keberhasilan (${m.indTercapai}/${m.indTotal} Tercapai)</div>
                                ${inds.length === 0 ? `
                                    <p class="ks-pf-empty-txt" style="margin:0; font-size:0.82rem;">
                                        Penanggung jawab belum menyusun butir indikator keberhasilan untuk program ini.
                                    </p>
                                ` : `
                                    <div class="ks-pk50-ind-list">
                                        ${inds.map((ind, idx) => {
                                            const stCls = ind.status === 'tercapai' ? 'ind-done' : (ind.status === 'berjalan' ? 'ind-run' : 'ind-wait');
                                            const stLbl = ind.status === 'tercapai' ? '✅ Tercapai' : (ind.status === 'berjalan' ? '🔄 Dilaksanakan' : '○ Belum');
                                            return `
                                                <div class="ks-pk50-ind-row ${stCls}">
                                                    <span class="ks-pk50-ind-num">${idx + 1}</span>
                                                    <div style="flex:1; min-width:0;">
                                                        <strong>${pk50Esc(ind.judul)}</strong>
                                                        ${ind.targetUkuran ? `<div class="siswa-cell-sub">Target: ${pk50Esc(ind.targetUkuran)}</div>` : ''}
                                                        ${ind.catatan ? `<div class="siswa-cell-sub" style="color:#334155;">Catatan: ${pk50Esc(ind.catatan)}</div>` : ''}
                                                    </div>
                                                    <span class="ks-pk50-ind-pill ${stCls}">${stLbl}</span>
                                                </div>
                                            `;
                                        }).join('')}
                                    </div>
                                `}
                            </div>

                            <!-- Logbook Terbaru & Pratinjau Bukti -->
                            <div class="ks-pk50-two-col">
                                <div class="ks-pf-subbox" style="margin:0;">
                                    <div class="ks-pf-subbox-title">📝 Logbook Kegiatan Terbaru (${logs.length})</div>
                                    ${logs.length === 0 ? `
                                        <p class="ks-pf-empty-txt" style="margin:0; font-size:0.8rem;">Belum ada catatan pelaksanaan kegiatan.</p>
                                    ` : `
                                        <div class="ks-pk50-mini-logs">
                                            ${logs.slice(0, 3).map(lg => `
                                                <div class="ks-pk50-mini-log-item">
                                                    <strong>${pk50Esc(pk50FormatTanggal(lg.tanggal))} — ${pk50Esc(lg.kegiatan)}</strong>
                                                    ${lg.capaian ? `<div class="siswa-cell-sub">${pk50Esc(lg.capaian)}</div>` : ''}
                                                </div>
                                            `).join('')}
                                        </div>
                                    `}
                                </div>

                                <div class="ks-pf-subbox" style="margin:0;">
                                    <div class="ks-pf-subbox-title">📎 Bukti Dokumentasi Masuk (${evs.length})</div>
                                    ${evs.length === 0 ? `
                                        <p class="ks-pf-empty-txt" style="margin:0; font-size:0.8rem;">Belum ada foto atau dokumen bukti diunggah.</p>
                                    ` : `
                                        <div class="ks-pk50-mini-ev-list">
                                            ${evs.slice(0, 3).map(ev => {
                                                const ico = typeof EduFileVault !== 'undefined' ? EduFileVault.getFileIcon(ev.file?.ext) : '📄';
                                                return `
                                                    <div class="ks-pk50-mini-ev-row">
                                                        <span style="min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
                                                            ${ico} <strong>${pk50Esc(ev.judul)}</strong>
                                                        </span>
                                                        <button type="button" class="btn-sm btn-soft-primary"
                                                            onclick="EduDocViewer.openModal('${pk50Esc(ev.file?.fileId || '')}', '${pk50Esc(ev.judul)} — ${pk50Esc(p.nama)}')">
                                                            👁️ Lihat
                                                        </button>
                                                    </div>
                                                `;
                                            }).join('')}
                                            ${evs.length > 3 ? `<div class="siswa-cell-sub">+${evs.length - 3} bukti lainnya (lihat lengkap di tab Galeri Bukti)</div>` : ''}
                                        </div>
                                    `}
                                </div>
                            </div>

                            ${arahan ? `
                                <div class="ks-pkg-note-preview" style="margin-top:11px;">
                                    <span><strong>💬 Arahan Kepala Sekolah (${pk50Esc(pk50FormatWaktu(p.kepsekReview?.arahanAt))}):</strong> ${pk50Esc(arahan)}</span>
                                </div>
                            ` : ''}

                            <div class="ks-gtk-card-foot no-print" style="margin-top:12px;">
                                <div class="ks-gtk-foot-info">
                                    <span>Target: ${pk50Esc(p.targetKegiatan || '-')}</span>
                                </div>
                                <div class="ks-gtk-foot-acts">
                                    <button type="button" class="btn-sm btn-soft-neutral"
                                        onclick="ksPk50BukaModalArahan('${pk50Esc(p.id)}')">
                                        💬 ${arahan ? 'Ubah Arahan' : 'Beri Arahan ke PIC'}
                                    </button>
                                    ${p.picId === '__kepsek__' ? `
                                        <button type="button" class="ks-btn-primary" style="padding:6px 13px; font-size:0.79rem;"
                                            onclick="ksPk50BukaRuangKerjaKepsek('${pk50Esc(p.id)}')">
                                            📋 Kelola Indikator & Bukti
                                        </button>
                                    ` : ''}
                                </div>
                            </div>
                        </article>
                    `;
                }).join('')}
            </div>
        `}
    `;
}

function ksPk50SetFilter(key, val) {
    window._ksPk50State[key] = val;
    if (typeof ksProkerRefreshUI === 'function') ksProkerRefreshUI();
    if (key === 'search') {
        const inp = document.querySelector('.ks-pk50-search');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksPk50BukaModalArahan(progId) {
    if (!window._ksProkerLastCtx) return;
    const { ctx } = window._ksProkerLastCtx;
    const store = ksProkerGetSchoolStore(ctx.school.id);
    const prog = store.programs.find(p => p.id === progId);
    if (!prog) return;

    const root = document.getElementById('ks-proker-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksProkerTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 500px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">ARAHAN KEPALA SEKOLAH</span>
                        <h3>💬 Kirim Arahan ke Penanggung Jawab</h3>
                        <p><strong>${pk50Esc(prog.nama)}</strong> • PIC: ${pk50Esc(prog.picName || 'Guru')}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksProkerTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksPk50SimpanArahan(event, '${pk50Esc(progId)}')">
                    <div class="adm-modal-scroll">
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="pk50-arahan-txt">Isi Arahan / Catatan Dukungan *</label>
                            <textarea id="pk50-arahan-txt" class="form-control" rows="4" required
                                placeholder="Contoh: Mohon lampirkan foto dokumentasi kegiatan pekan ini dan koordinasikan jadwal penanaman bersama wali kelas IV dan VI.">${pk50Esc(prog.kepsekReview?.arahan || '')}</textarea>
                            <span class="field-hint">Arahan ini langsung muncul pada Ruang Kerja Program & Dashboard Guru PIC.</span>
                        </div>
                    </div>
                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksProkerTutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">📨 Simpan & Kirim Arahan</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksPk50SimpanArahan(event, progId) {
    event.preventDefault();
    if (!window._ksProkerLastCtx) return;
    const { sess, ctx } = window._ksProkerLastCtx;
    const store = ksProkerGetSchoolStore(ctx.school.id);
    const idx = store.programs.findIndex(p => p.id === progId);
    if (idx === -1) return;

    const arahan = (document.getElementById('pk50-arahan-txt')?.value || '').trim();
    store.programs[idx].kepsekReview = {
        ...(store.programs[idx].kepsekReview || {}),
        arahan,
        arahanAt: new Date().toISOString(),
        arahanBy: sess?.nama || 'Kepala Sekolah'
    };
    ksProkerSaveSchoolStore(ctx.school.id, store);
    if (typeof ksProkerTutupModal === 'function') ksProkerTutupModal();
    if (typeof showToast === 'function') showToast('📨 Arahan Kepala Sekolah berhasil dikirim ke ruang tugas guru.', 'success');
    if (typeof ksProkerRefreshUI === 'function') ksProkerRefreshUI();
}

function ksPk50BukaRuangKerjaKepsek(progId) {
    window._ksPk50State.selectedProgId = progId || '';
    if (typeof navigateTo === 'function') navigateTo('/guru/program-tugas');
    else window.location.hash = '#/guru/program-tugas';
}

// =========================================================
// 2. RUANG KERJA PELAKSANAAN PROGRAM GURU (#/guru/program-tugas)
// =========================================================
function pk50ResolveWorkspaceContext() {
    const sess = typeof getSesiAktifAdminSafe === 'function'
        ? getSesiAktifAdminSafe()
        : (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function' ? EduDB.getRaw('session', null) : null);
    if (!sess) return null;

    const schools = typeof getDaftarSekolahTerdaftar === 'function' ? getDaftarSekolahTerdaftar() : [];

    // A. Jika yang membuka adalah Guru (atau Kepsek dalam mode pantau read-only)
    if (sess.role === 'guru' && sess.userId) {
        let schoolId = sess.schoolId || '';
        if (!schoolId && typeof initAdminUsersIfEmpty === 'function') {
            const u = initAdminUsersIfEmpty().find(x => x.id === sess.userId);
            if (u?.schoolId) schoolId = u.schoolId;
        }
        const sch = schools.find(s => s.id === schoolId) || schools[0] || { id: schoolId, nama: 'Sekolah', npsn: '-' };
        return {
            mode: 'guru',
            schoolId: sch.id,
            schoolName: sch.nama,
            schoolNpsn: sch.npsn || '-',
            userId: sess.userId,
            userName: sess.nama || 'Guru',
            userRoleLabel: sess.subRole || 'Guru'
        };
    }

    // B. Jika Kepala Sekolah membuka langsung untuk mengelola program yang PIC-nya Kepala Sekolah
    if (sess.role === 'kepsek') {
        const ksCtx = typeof ksGetSchoolContext === 'function' ? ksGetSchoolContext(sess) : null;
        const sch = ksCtx?.school || schools[0] || { id: sess.schoolId || '', nama: 'Sekolah', npsn: '-' };
        return {
            mode: 'kepsek_self',
            schoolId: sch.id,
            schoolName: sch.nama,
            schoolNpsn: sch.npsn || '-',
            userId: '__kepsek__',
            userName: sess.nama || 'Kepala Sekolah',
            userRoleLabel: 'Kepala Sekolah'
        };
    }

    return null;
}

function renderRuangKerjaProgramGuru() {
    const appEl = document.getElementById('app');
    if (!appEl) return false;

    const wctx = pk50ResolveWorkspaceContext();
    if (!wctx || !wctx.schoolId) {
        if (typeof showToast === 'function') showToast('Silakan login sebagai Guru atau Kepala Sekolah terlebih dahulu.', 'warning');
        window.location.hash = '#/';
        return true;
    }

    window._ksPk50State.workspaceContext = wctx;
    const isReadOnly = pk50IsReadOnlyMonitor();
    const isKepsekSelf = wctx.mode === 'kepsek_self';

    const myPrograms = pk50GetProgramsForUser(wctx.schoolId, wctx.userId, isKepsekSelf);
    const enrichedMine = myPrograms.map(p => ({ ...p, metrics: ksProkerComputeMetrics(p) }));

    // Pilih program aktif
    if (!window._ksPk50State.selectedProgId || !enrichedMine.some(p => p.id === window._ksPk50State.selectedProgId)) {
        window._ksPk50State.selectedProgId = enrichedMine[0]?.id || '';
    }
    const activeProg = enrichedMine.find(p => p.id === window._ksPk50State.selectedProgId) || null;

    const backAction = isKepsekSelf
        ? `ksNavigate('/kepsek/program-kerja')`
        : `navigateTo('/guru/dashboard')`;
    const backLabel = isKepsekSelf
        ? '← Kembali ke Program Kerja Kepsek'
        : '← Kembali ke Dashboard Guru';

    const totalDone = enrichedMine.filter(p => p.metrics.status === 'selesai').length;
    const totalActive = enrichedMine.filter(p => p.metrics.status === 'berjalan' || p.metrics.status === 'menunggu_verifikasi').length;

    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar no-print">
                <div class="ks-setor-topbar-inner">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge">🎯</span>
                        <div>
                            <strong>Ruang Kerja Pelaksanaan Program Sekolah</strong>
                            <span>${pk50Esc(wctx.schoolName)} • ${pk50Esc(wctx.userName)} (${pk50Esc(wctx.userRoleLabel)})</span>
                        </div>
                    </div>
                    <button type="button" class="ks-btn-outline" onclick="${backAction}">${backLabel}</button>
                </div>
            </header>

            <main class="ks-setor-wrap">
                ${isReadOnly ? `
                    <div class="ks-att-cross-alert" style="margin-bottom:16px;">
                        🔒 <strong>Mode Pemantauan Kepala Sekolah (Hanya Lihat):</strong> Anda dapat melihat seluruh indikator, logbook, dan bukti guru ini tanpa mengubah data.
                    </div>
                ` : ''}

                <!-- Hero Ringkasan Tugas Guru -->
                <section class="ks-hero-banner" style="margin-bottom:18px;">
                    <div class="ks-hero-text">
                        <span class="ks-hero-eyebrow">${isKepsekSelf ? 'PELAKSANAAN PROGRAM LANGSUNG KEPSEK' : 'DELEGASI PROGRAM KERJA SEKOLAH'}</span>
                        <h2>${pk50Esc(wctx.userName)}</h2>
                        <p>
                            Susun <strong>Indikator Keberhasilan</strong> sesuai kondisi riil sekolah, tandai tahapan yang sedang dilaksanakan atau tercapai, catat <strong>Logbook</strong>, dan unggah <strong>Bukti Dokumentasi</strong>. Seluruh progres langsung tersinkron ke grafik Kepala Sekolah.
                        </p>
                    </div>
                    <div class="ks-hero-status-box">
                        <span class="ks-hero-status-label">Amanah Program Anda</span>
                        <strong>${enrichedMine.length} Program Kerja</strong>
                        <small>🔄 ${totalActive} Berjalan • ✅ ${totalDone} Selesai</small>
                    </div>
                </section>

                ${enrichedMine.length === 0 ? `
                    <section class="ks-pf-card">
                        <div class="ks-pf-empty-box" style="padding:32px;">
                            Belum ada Program Kerja Sekolah yang didelegasikan kepada Anda saat ini.
                        </div>
                    </section>
                ` : `
                    <!-- Strip Pemilih Program yang Didelegasikan -->
                    <section class="ks-pf-card" style="margin-bottom:16px;">
                        <div class="ks-pf-title-row" style="margin-bottom:10px;">
                            <h3 style="margin:0; font-size:0.96rem;">📌 Pilih Program yang Dikelola (${enrichedMine.length})</h3>
                        </div>
                        <div class="ks-sup47-teacher-pills">
                            ${enrichedMine.map(p => {
                                const m = p.metrics;
                                const isSel = activeProg && activeProg.id === p.id;
                                const isMainPic = p.picId === wctx.userId;
                                return `
                                    <button type="button"
                                        class="ks-sup47-tpill ${isSel ? 'active' : ''}"
                                        onclick="ksPk50PilihProgramGuru('${pk50Esc(p.id)}')">
                                        <strong>${p.isPrioritas ? '⭐ ' : ''}${pk50Esc(p.nama)}</strong>
                                        <small>${isMainPic ? 'Penanggung Jawab Utama' : 'Tim Pendukung'} • ${m.progress}%</small>
                                        <div class="ks-sup47-tpill-tags">
                                            <span class="${m.status === 'selesai' ? 'ok' : ''}">${m.statusMeta.ico} ${m.statusMeta.label}</span>
                                            <span>${m.indTercapai}/${m.indTotal} ind</span>
                                        </div>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    </section>

                    ${activeProg ? pk50BuildActiveProgramWorkspaceHTML(activeProg, wctx, isReadOnly) : ''}
                `}
            </main>
        </div>
        <div id="pk50-guru-modal-root"></div>
    `;

    return true;
}

function pk50BuildActiveProgramWorkspaceHTML(prog, wctx, isReadOnly) {
    const m = prog.metrics;
    const isLockedDone = m.status === 'selesai';
    const canEdit = !isReadOnly && !isLockedDone;
    const inds = Array.isArray(prog.indicators) ? prog.indicators : [];
    const logs = Array.isArray(prog.logbook) ? prog.logbook : [];
    const evs = Array.isArray(prog.evidences) ? prog.evidences : [];
    const st = window._ksPk50State;
    const jMeta = (typeof KS_PROKER_JENIS !== 'undefined' && KS_PROKER_JENIS[prog.jenis])
        ? KS_PROKER_JENIS[prog.jenis]
        : { label: prog.jenis, short: prog.jenis, cls: 'jenis-rkt' };

    // A. Kartu Header & Kontrol Status Pelaksanaan
    let statusActionHTML = '';
    if (!isReadOnly) {
        if (m.status === 'belum') {
            statusActionHTML = `
                <button type="button" class="guru-att-btn-hadir" onclick="ksPk50UbahStatusProgram('${pk50Esc(prog.id)}', 'berjalan')">
                    ▶️ Mulai Laksanakan Program
                </button>
            `;
        } else if (m.status === 'berjalan') {
            statusActionHTML = `
                <button type="button" class="ks-btn-primary" onclick="ksPk50AjukanVerifikasi('${pk50Esc(prog.id)}')">
                    📨 Ajukan Verifikasi Selesai ke Kepsek
                </button>
            `;
        } else if (m.status === 'menunggu_verifikasi') {
            statusActionHTML = `
                <button type="button" class="ks-btn-outline" onclick="ksPk50UbahStatusProgram('${pk50Esc(prog.id)}', 'berjalan')">
                    ↩️ Kembali ke Sedang Dilaksanakan
                </button>
            `;
        }
    }

    const headerCardHTML = `
        <section class="ks-pf-card" style="margin-bottom:16px;">
            <div class="ks-pk49-card-head">
                <div>
                    <div class="ks-gtk-name-row">
                        <span class="ks-pk49-jenis-pill ${jMeta.cls}">${pk50Esc(jMeta.short)}</span>
                        ${prog.isPrioritas ? `<span class="ks-pk49-prio-pill">⭐ Program Prioritas</span>` : ''}
                        <span class="ks-group-chip">${pk50Esc(prog.bidang)}</span>
                        <span class="ks-pk49-st-chip ${m.statusMeta.cls}">${m.statusMeta.ico} ${m.statusMeta.label}</span>
                    </div>
                    <h2 style="margin:8px 0 4px; font-size:1.22rem; color:#0f172a;">${pk50Esc(prog.nama)}</h2>
                    ${prog.deskripsi ? `<p class="ks-pk49-card-desc">${pk50Esc(prog.deskripsi)}</p>` : ''}
                </div>

                <div style="display:flex; flex-direction:column; align-items:flex-end; gap:8px;">
                    ${statusActionHTML}
                    <div style="text-align:right;">
                        <strong style="font-size:1.3rem; color:#059669;">${m.progress}%</strong>
                        <div class="ks-att-pct-track" style="width:140px; margin-top:3px;">
                            <div class="ks-att-pct-fill ${m.status === 'selesai' ? 'bar-great' : 'bar-good'}" style="width:${m.progress}%;"></div>
                        </div>
                    </div>
                </div>
            </div>

            <div class="ks-pk49-meta-grid">
                <div class="ks-pk49-meta-item">
                    <label>🎯 Target Kegiatan dari Kepala Sekolah</label>
                    <div>${pk50Esc(prog.targetKegiatan || '-')}</div>
                </div>
                <div class="ks-pk49-meta-item">
                    <label>🗓️ Jadwal Pelaksanaan</label>
                    <div>
                        <strong>${pk50Esc(pk50FormatTanggal(prog.tanggalMulai))} – ${pk50Esc(pk50FormatTanggal(prog.tanggalSelesai))}</strong>
                        ${prog.jadwalKeterangan ? `<div class="siswa-cell-sub">${pk50Esc(prog.jadwalKeterangan)}</div>` : ''}
                    </div>
                </div>
                <div class="ks-pk49-meta-item">
                    <label>📊 Ringkasan Capaian Anda</label>
                    <div>
                        <strong>${m.indTercapai} / ${m.indTotal} Indikator Tercapai</strong>
                        <div class="siswa-cell-sub">${m.logCount} logbook • ${m.buktiCount} bukti dokumentasi</div>
                    </div>
                </div>
            </div>

            ${prog.kepsekReview?.arahan ? `
                <div class="ks-att-cross-alert" style="margin-top:12px; margin-bottom:0;">
                    💬 <strong>Arahan Kepala Sekolah (${pk50Esc(pk50FormatWaktu(prog.kepsekReview.arahanAt))}):</strong>
                    ${pk50Esc(prog.kepsekReview.arahan)}
                </div>
            ` : ''}

            ${isLockedDone ? `
                <div class="ks-kur44-clean-banner" style="margin-top:12px; margin-bottom:0;">
                    ✅ <strong>Program Selesai & Terverifikasi Kepala Sekolah</strong> (${pk50Esc(pk50FormatWaktu(prog.kepsekReview?.verifiedAt))}). Data indikator dan bukti dokumentasi telah dikunci sebagai arsip resmi sekolah.
                </div>
            ` : ''}
        </section>
    `;

    // B. Papan Indikator Keberhasilan Dinamis (Disusun & Ditandai oleh Guru)
    const indikatorCardHTML = `
        <section class="ks-pf-card" style="margin-bottom:16px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🎯 1. Indikator Keberhasilan Program (${m.indTercapai}/${m.indTotal} Tercapai)</h3>
                    </div>
                    <p>Susun sendiri tahapan & indikator keberhasilan sesuai kondisi sekolah Anda, lalu tandai status pelaksanaannya agar grafik progres terhitung otomatis.</p>
                </div>
                ${canEdit ? `
                    <button type="button" class="ks-btn-primary" onclick="ksPk50BukaModalIndikator('${pk50Esc(prog.id)}', '')">
                        + Tambah Indikator Keberhasilan
                    </button>
                ` : ''}
            </div>

            ${inds.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:22px;">
                    Belum ada butir indikator keberhasilan. Klik <strong>+ Tambah Indikator Keberhasilan</strong> untuk merumuskan ukuran keberhasilan program ini (misal: <em>"Terlaksana sosialisasi & pembagian tugas"</em>, <em>"Tertanam 20 bibit tanaman buah & toga"</em>, dst.).
                </div>
            ` : `
                <div class="ks-pk50-ind-list">
                    ${inds.map((ind, idx) => {
                        const stCls = ind.status === 'tercapai' ? 'ind-done' : (ind.status === 'berjalan' ? 'ind-run' : 'ind-wait');
                        return `
                            <div class="ks-pk50-ind-card ${stCls}">
                                <div class="ks-pk50-ind-card-main">
                                    <span class="ks-pk50-ind-num">${idx + 1}</span>
                                    <div style="flex:1; min-width:0;">
                                        <strong>${pk50Esc(ind.judul)}</strong>
                                        ${ind.targetUkuran ? `<div class="siswa-cell-sub">Ukuran Keberhasilan: <strong>${pk50Esc(ind.targetUkuran)}</strong></div>` : ''}
                                        ${ind.catatan ? `<div class="siswa-cell-sub" style="color:#334155;">Catatan: ${pk50Esc(ind.catatan)}</div>` : ''}
                                    </div>
                                </div>

                                <div class="ks-pk50-ind-controls">
                                    <div class="ks-pk50-st-toggle">
                                        <button type="button" class="ks-pk50-stbtn ${ind.status === 'belum' ? 'active st-b' : ''}"
                                            ${!canEdit ? 'disabled' : ''}
                                            onclick="ksPk50SetStatusIndikator('${pk50Esc(prog.id)}', '${pk50Esc(ind.id)}', 'belum')">
                                            ○ Belum
                                        </button>
                                        <button type="button" class="ks-pk50-stbtn ${ind.status === 'berjalan' ? 'active st-r' : ''}"
                                            ${!canEdit ? 'disabled' : ''}
                                            onclick="ksPk50SetStatusIndikator('${pk50Esc(prog.id)}', '${pk50Esc(ind.id)}', 'berjalan')">
                                            🔄 Dilaksanakan
                                        </button>
                                        <button type="button" class="ks-pk50-stbtn ${ind.status === 'tercapai' ? 'active st-d' : ''}"
                                            ${!canEdit ? 'disabled' : ''}
                                            onclick="ksPk50SetStatusIndikator('${pk50Esc(prog.id)}', '${pk50Esc(ind.id)}', 'tercapai')">
                                            ✅ Tercapai
                                        </button>
                                    </div>

                                    ${canEdit ? `
                                        <div style="display:inline-flex; gap:5px;">
                                            <button type="button" class="ks-icon-btn" title="Edit Indikator"
                                                onclick="ksPk50BukaModalIndikator('${pk50Esc(prog.id)}', '${pk50Esc(ind.id)}')">✏️</button>
                                            <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Indikator"
                                                onclick="ksPk50HapusIndikator('${pk50Esc(prog.id)}', '${pk50Esc(ind.id)}')">✕</button>
                                        </div>
                                    ` : ''}
                                </div>
                            </div>
                        `;
                    }).join('')}
                </div>
            `}
        </section>
    `;

    // C. Logbook Pelaksanaan & Unggah Bukti Dokumentasi (2 Kolom)
    const acceptAttr = st.evidenceJenis === 'foto'
        ? '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp'
        : '.pdf,.docx,.xlsx,.xls,.jpg,.jpeg,.png';

    const logbookAndEvidenceHTML = `
        <div class="ks-pk50-two-col">
            <!-- Panel 2: Logbook Pelaksanaan Kegiatan -->
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row"><h3>📝 2. Logbook Pelaksanaan (${logs.length})</h3></div>
                        <p>Rekam jejak kegiatan yang sudah dilaksanakan.</p>
                    </div>
                </div>

                ${canEdit ? `
                    <form onsubmit="ksPk50TambahLogbook(event, '${pk50Esc(prog.id)}')" class="ks-pf-subbox" style="margin-top:0; margin-bottom:12px;">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="pk50-lg-tgl">Tanggal Kegiatan *</label>
                                <input type="date" id="pk50-lg-tgl" class="form-control" value="${pk50TodayStr()}" required>
                            </div>
                            <div class="form-group">
                                <label for="pk50-lg-keg">Nama Aktivitas *</label>
                                <input type="text" id="pk50-lg-keg" class="form-control" placeholder="Contoh: Kerja bakti & penanaman bibit" required>
                            </div>
                        </div>
                        <div class="form-group" style="margin-bottom:9px;">
                            <label for="pk50-lg-cap">Capaian / Catatan Lapangan</label>
                            <textarea id="pk50-lg-cap" class="form-control" rows="2" placeholder="Contoh: 12 pohon buah tertanam di halaman kelas IV dan VI dengan bantuan siswa."></textarea>
                        </div>
                        <button type="submit" class="btn-sm btn-soft-primary" style="width:100%; padding:7px;">
                            + Catat ke Logbook Pelaksanaan
                        </button>
                    </form>
                ` : ''}

                ${logs.length === 0 ? `
                    <div class="ks-pf-empty-box">Belum ada catatan logbook pelaksanaan.</div>
                ` : `
                    <div class="ks-pk50-log-list">
                        ${logs.map(lg => `
                            <div class="ks-pk50-log-item">
                                <div style="display:flex; justify-content:space-between; gap:8px; align-items:flex-start;">
                                    <div>
                                        <span class="ks-group-chip" style="margin-bottom:3px; display:inline-block;">📅 ${pk50Esc(pk50FormatTanggal(lg.tanggal))}</span>
                                        <strong style="display:block; font-size:0.86rem; color:#0f172a;">${pk50Esc(lg.kegiatan)}</strong>
                                        ${lg.capaian ? `<p style="margin:3px 0 0; font-size:0.8rem; color:#475569; line-height:1.45;">${pk50Esc(lg.capaian)}</p>` : ''}
                                        <small style="color:#94a3b8; font-size:0.7rem;">Dicatat oleh ${pk50Esc(lg.oleh || wctx.userName)}</small>
                                    </div>
                                    ${canEdit ? `
                                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Log"
                                            onclick="ksPk50HapusLogbook('${pk50Esc(prog.id)}', '${pk50Esc(lg.id)}')">✕</button>
                                    ` : ''}
                                </div>
                            </div>
                        `).join('')}
                    </div>
                `}
            </section>

            <!-- Panel 3: Unggah Bukti Dokumentasi (Foto / Dokumen) -->
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row"><h3>🖼️ 3. Bukti Dokumentasi (${evs.length})</h3></div>
                        <p>Unggah foto kegiatan atau laporan (PDF/DOCX/Excel).</p>
                    </div>
                </div>

                ${canEdit ? `
                    <form onsubmit="ksPk50UploadBukti(event, '${pk50Esc(prog.id)}')" class="ks-pf-subbox" style="margin-top:0; margin-bottom:12px;">
                        <div class="ks-pk50-st-toggle" style="margin-bottom:10px; width:100%;">
                            <button type="button" style="flex:1;"
                                class="ks-pk50-stbtn ${st.evidenceJenis === 'foto' ? 'active st-d' : ''}"
                                onclick="ksPk50PilihJenisBukti('foto')">
                                📷 Foto Kegiatan (JPG/PNG)
                            </button>
                            <button type="button" style="flex:1;"
                                class="ks-pk50-stbtn ${st.evidenceJenis === 'dokumen' ? 'active st-r' : ''}"
                                onclick="ksPk50PilihJenisBukti('dokumen')">
                                📄 Dokumen (PDF/DOCX/Excel)
                            </button>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="pk50-ev-judul">Judul Bukti / Foto *</label>
                                <input type="text" id="pk50-ev-judul" class="form-control"
                                    placeholder="${st.evidenceJenis === 'foto' ? 'Contoh: Foto Penanaman Pohon' : 'Contoh: Daftar Hadir / Notulensi'}" required>
                            </div>
                            <div class="form-group">
                                <label for="pk50-ev-tgl">Tanggal Bukti</label>
                                <input type="date" id="pk50-ev-tgl" class="form-control" value="${pk50TodayStr()}">
                            </div>
                        </div>

                        ${inds.length > 0 ? `
                            <div class="form-group">
                                <label for="pk50-ev-ind">Tautkan ke Indikator Keberhasilan (Opsional)</label>
                                <select id="pk50-ev-ind" class="form-control">
                                    <option value="">-- Bukti Umum Program --</option>
                                    ${inds.map((ind, i) => `<option value="${pk50Esc(ind.id)}">${i + 1}. ${pk50Esc(ind.judul)}</option>`).join('')}
                                </select>
                            </div>
                        ` : ''}

                        <div class="form-group" style="margin-bottom:9px;">
                            <div class="ks-kur-dropzone" style="padding:13px 12px;"
                                onclick="document.getElementById('pk50-ev-file-in').click()"
                                ondragover="event.preventDefault(); this.classList.add('is-drag');"
                                ondragleave="this.classList.remove('is-drag');"
                                ondrop="ksPk50HandleDropBukti(event)">
                                <input type="file" id="pk50-ev-file-in" accept="${acceptAttr}" style="display:none;"
                                    onchange="ksPk50HandlePickBukti(this.files[0])">
                                <div id="pk50-ev-pick-lbl" class="ks-kur-dz-text" style="font-size:0.79rem;">
                                    ${st.pendingEvidenceFile
                                        ? `<strong>✓ Siap unggah:</strong> ${pk50Esc(st.pendingEvidenceFile.name)} (${EduFileVault.formatSize(st.pendingEvidenceFile.size)})`
                                        : (st.evidenceJenis === 'foto'
                                            ? '📷 <strong>Klik atau seret Foto (JPG/PNG/WEBP)</strong> ke sini'
                                            : '📄 <strong>Klik atau seret Dokumen (PDF/DOCX/XLSX)</strong> ke sini')}
                                </div>
                            </div>
                        </div>

                        <button type="submit" id="btn-pk50-ev-upload" class="ks-btn-primary" style="width:100%; padding:8px; font-size:0.82rem;">
                            ⬆️ Unggah Bukti ke Brankas Program
                        </button>
                    </form>
                ` : ''}

                ${evs.length === 0 ? `
                    <div class="ks-pf-empty-box">Belum ada bukti dokumentasi yang diunggah.</div>
                ` : `
                    <div class="ks-pk50-log-list">
                        ${evs.map(ev => {
                            const ico = typeof EduFileVault !== 'undefined' ? EduFileVault.getFileIcon(ev.file?.ext) : '📄';
                            const sz = typeof EduFileVault !== 'undefined' ? EduFileVault.formatSize(ev.file?.size) : '';
                            return `
                                <div class="ks-pk50-log-item">
                                    <div style="display:flex; justify-content:space-between; gap:8px; align-items:flex-start;">
                                        <div style="min-width:0; flex:1;">
                                            <span class="ks-group-chip" style="margin-bottom:3px; display:inline-block;">
                                                ${ev.jenis === 'foto' ? '📷 Foto' : '📄 Dokumen'} • ${pk50Esc(pk50FormatTanggal(ev.tanggal))}
                                            </span>
                                            <strong style="display:block; font-size:0.85rem; color:#0f172a;">${ico} ${pk50Esc(ev.judul)}</strong>
                                            <div class="siswa-cell-sub">${pk50Esc(ev.file?.name || '')} (${pk50Esc(sz)})</div>
                                            ${ev.indicatorLabel ? `<div class="siswa-cell-sub" style="color:#059669;">🎯 ${pk50Esc(ev.indicatorLabel)}</div>` : ''}
                                        </div>
                                        <div style="display:inline-flex; gap:5px; flex-shrink:0;">
                                            <button type="button" class="btn-sm btn-soft-primary"
                                                onclick="EduDocViewer.openModal('${pk50Esc(ev.file?.fileId || '')}', '${pk50Esc(ev.judul)}')">
                                                👁️
                                            </button>
                                            ${canEdit ? `
                                                <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Bukti"
                                                    onclick="ksPk50HapusBukti('${pk50Esc(prog.id)}', '${pk50Esc(ev.id)}')">✕</button>
                                            ` : ''}
                                        </div>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                `}
            </section>
        </div>
    `;

    return headerCardHTML + indikatorCardHTML + logbookAndEvidenceHTML;
}

// =========================================================
// 3. AKSI GURU PADA RUANG KERJA PROGRAM (STATUS, INDIKATOR, LOG, BUKTI)
// =========================================================
function ksPk50PilihProgramGuru(progId) {
    window._ksPk50State.selectedProgId = progId;
    window._ksPk50State.pendingEvidenceFile = null;
    renderRuangKerjaProgramGuru();
}

function ksPk50TutupModalGuru() {
    const root = document.getElementById('pk50-guru-modal-root');
    if (root) root.innerHTML = '';
}

function ksPk50UbahStatusProgram(progId, newStatus) {
    if (pk50IsReadOnlyMonitor()) {
        if (typeof ksMonitorNotifyBlocked === 'function') ksMonitorNotifyBlocked();
        return;
    }
    const wctx = window._ksPk50State.workspaceContext;
    if (!wctx) return;

    const store = ksProkerGetSchoolStore(wctx.schoolId);
    const idx = store.programs.findIndex(p => p.id === progId);
    if (idx === -1) return;

    store.programs[idx].status = newStatus;
    store.programs[idx].updatedAt = new Date().toISOString();
    ksProkerSaveSchoolStore(wctx.schoolId, store);

    if (wctx.mode === 'guru' && typeof gtkLogRecordActivity === 'function') {
        gtkLogRecordActivity(
            wctx.schoolId, wctx.userId, wctx.userName, wctx.userRoleLabel,
            newStatus === 'berjalan' ? 'Mulai Melaksanakan Program Kerja' : 'Perbarui Status Program Kerja',
            'Program Sekolah',
            store.programs[idx].nama
        );
    }

    if (typeof showToast === 'function') {
        showToast(newStatus === 'berjalan'
            ? '🔄 Status program diperbarui menjadi "Sedang Dilaksanakan" dan tersinkron ke Portal Kepala Sekolah.'
            : '✓ Status program diperbarui.', 'success');
    }
    renderRuangKerjaProgramGuru();
}

function ksPk50AjukanVerifikasi(progId) {
    if (pk50IsReadOnlyMonitor()) {
        if (typeof ksMonitorNotifyBlocked === 'function') ksMonitorNotifyBlocked();
        return;
    }
    const wctx = window._ksPk50State.workspaceContext;
    if (!wctx) return;
    const store = ksProkerGetSchoolStore(wctx.schoolId);
    const prog = store.programs.find(p => p.id === progId);
    if (!prog) return;

    const m = ksProkerComputeMetrics(prog);
    if (m.indTotal === 0 && m.buktiCount === 0) {
        if (!confirm('Belum ada indikator maupun bukti dokumentasi pada program ini. Tetap ajukan verifikasi selesai ke Kepala Sekolah?')) return;
    } else if (m.indTotal > 0 && m.indTercapai < m.indTotal) {
        if (!confirm(`Baru ${m.indTercapai} dari ${m.indTotal} indikator yang ditandai Tercapai. Tetap ajukan verifikasi selesai?`)) return;
    }

    prog.status = 'menunggu_verifikasi';
    prog.updatedAt = new Date().toISOString();
    ksProkerSaveSchoolStore(wctx.schoolId, store);

    if (wctx.mode === 'guru' && typeof gtkLogRecordActivity === 'function') {
        gtkLogRecordActivity(
            wctx.schoolId, wctx.userId, wctx.userName, wctx.userRoleLabel,
            'Ajukan Verifikasi Selesai Program',
            'Program Sekolah',
            prog.nama
        );
    }
    if (typeof showToast === 'function') {
        showToast('📨 Pengajuan verifikasi selesai berhasil dikirim ke Kepala Sekolah!', 'success');
    }
    renderRuangKerjaProgramGuru();
}

function ksPk50BukaModalIndikator(progId, editIndId = '') {
    if (pk50IsReadOnlyMonitor()) {
        if (typeof ksMonitorNotifyBlocked === 'function') ksMonitorNotifyBlocked();
        return;
    }
    const wctx = window._ksPk50State.workspaceContext;
    if (!wctx) return;

    const store = ksProkerGetSchoolStore(wctx.schoolId);
    const prog = store.programs.find(p => p.id === progId);
    if (!prog) return;
    const cur = editIndId ? (prog.indicators || []).find(i => i.id === editIndId) : null;

    const root = document.getElementById('pk50-guru-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksPk50TutupModalGuru()">
            <div class="modal-box adm-modal-compact" style="max-width: 520px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">INDIKATOR KEBERHASILAN</span>
                        <h3>${cur ? '✏️ Edit Indikator Keberhasilan' : '🎯 Tambah Indikator Keberhasilan'}</h3>
                        <p>${pk50Esc(prog.nama)}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksPk50TutupModalGuru()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksPk50SimpanIndikator(event, '${pk50Esc(progId)}', '${pk50Esc(editIndId)}')">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="pk50-ind-judul">Uraian Indikator / Tahapan Keberhasilan *</label>
                            <input type="text" id="pk50-ind-judul" class="form-control"
                                placeholder="Contoh: Penyiapan lahan & penanaman bibit pohon buah"
                                value="${pk50Esc(cur?.judul || '')}" required autofocus>
                        </div>
                        <div class="form-group">
                            <label for="pk50-ind-target">Ukuran / Target Capaian</label>
                            <input type="text" id="pk50-ind-target" class="form-control"
                                placeholder="Contoh: Minimal 15 pohon tertanam dan terawat di halaman kelas"
                                value="${pk50Esc(cur?.targetUkuran || '')}">
                        </div>
                        <div class="form-group">
                            <label for="pk50-ind-status">Status Awal</label>
                            <select id="pk50-ind-status" class="form-control">
                                <option value="belum" ${(cur?.status || 'belum') === 'belum' ? 'selected' : ''}>○ Belum Dilaksanakan</option>
                                <option value="berjalan" ${cur?.status === 'berjalan' ? 'selected' : ''}>🔄 Sedang Dilaksanakan</option>
                                <option value="tercapai" ${cur?.status === 'tercapai' ? 'selected' : ''}>✅ Sudah Tercapai</option>
                            </select>
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="pk50-ind-cat">Catatan Pelaksanaan (Opsional)</label>
                            <textarea id="pk50-ind-cat" class="form-control" rows="2"
                                placeholder="Catatan singkat atau kendala di lapangan...">${pk50Esc(cur?.catatan || '')}</textarea>
                        </div>
                    </div>
                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksPk50TutupModalGuru()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan Indikator</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksPk50SimpanIndikator(event, progId, editIndId) {
    event.preventDefault();
    if (pk50IsReadOnlyMonitor()) return;
    const wctx = window._ksPk50State.workspaceContext;
    if (!wctx) return;

    const store = ksProkerGetSchoolStore(wctx.schoolId);
    const prog = store.programs.find(p => p.id === progId);
    if (!prog) return;
    if (!Array.isArray(prog.indicators)) prog.indicators = [];

    const statusInd = document.getElementById('pk50-ind-status')?.value || 'belum';
    const payload = {
        id:           editIndId || ('ind_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
        judul:        (document.getElementById('pk50-ind-judul')?.value || '').trim(),
        targetUkuran: (document.getElementById('pk50-ind-target')?.value || '').trim(),
        status:       statusInd,
        catatan:      (document.getElementById('pk50-ind-cat')?.value || '').trim(),
        updatedAt:    new Date().toISOString()
    };

    const idx = editIndId ? prog.indicators.findIndex(i => i.id === editIndId) : -1;
    if (idx !== -1) prog.indicators[idx] = payload;
    else prog.indicators.push(payload);

    // Jika guru menandai indikator berjalan/tercapai saat program masih "belum", otomatis aktifkan ke "berjalan"
    if (prog.status === 'belum' && (statusInd === 'berjalan' || statusInd === 'tercapai')) {
        prog.status = 'berjalan';
    }
    prog.updatedAt = new Date().toISOString();

    ksProkerSaveSchoolStore(wctx.schoolId, store);
    ksPk50TutupModalGuru();
    if (typeof showToast === 'function') showToast('✓ Indikator keberhasilan berhasil disimpan.', 'success');
    renderRuangKerjaProgramGuru();
}

function ksPk50SetStatusIndikator(progId, indId, newStatus) {
    if (pk50IsReadOnlyMonitor()) {
        if (typeof ksMonitorNotifyBlocked === 'function') ksMonitorNotifyBlocked();
        return;
    }
    const wctx = window._ksPk50State.workspaceContext;
    if (!wctx) return;

    const store = ksProkerGetSchoolStore(wctx.schoolId);
    const prog = store.programs.find(p => p.id === progId);
    if (!prog || !Array.isArray(prog.indicators)) return;
    const ind = prog.indicators.find(i => i.id === indId);
    if (!ind) return;

    ind.status = newStatus;
    ind.updatedAt = new Date().toISOString();
    if (prog.status === 'belum' && (newStatus === 'berjalan' || newStatus === 'tercapai')) {
        prog.status = 'berjalan';
    }
    prog.updatedAt = new Date().toISOString();
    ksProkerSaveSchoolStore(wctx.schoolId, store);

    if (wctx.mode === 'guru' && typeof gtkLogRecordActivity === 'function') {
        gtkLogRecordActivity(
            wctx.schoolId, wctx.userId, wctx.userName, wctx.userRoleLabel,
            `Update Indikator (${newStatus})`,
            'Program Sekolah',
            `${prog.nama}: ${ind.judul}`
        );
    }
    renderRuangKerjaProgramGuru();
}

function ksPk50HapusIndikator(progId, indId) {
    if (pk50IsReadOnlyMonitor()) return;
    if (!confirm('Hapus butir indikator keberhasilan ini?')) return;
    const wctx = window._ksPk50State.workspaceContext;
    if (!wctx) return;

    const store = ksProkerGetSchoolStore(wctx.schoolId);
    const prog = store.programs.find(p => p.id === progId);
    if (!prog || !Array.isArray(prog.indicators)) return;
    prog.indicators = prog.indicators.filter(i => i.id !== indId);
    prog.updatedAt = new Date().toISOString();
    ksProkerSaveSchoolStore(wctx.schoolId, store);
    renderRuangKerjaProgramGuru();
}

function ksPk50TambahLogbook(event, progId) {
    event.preventDefault();
    if (pk50IsReadOnlyMonitor()) {
        if (typeof ksMonitorNotifyBlocked === 'function') ksMonitorNotifyBlocked();
        return;
    }
    const wctx = window._ksPk50State.workspaceContext;
    if (!wctx) return;

    const store = ksProkerGetSchoolStore(wctx.schoolId);
    const prog = store.programs.find(p => p.id === progId);
    if (!prog) return;
    if (!Array.isArray(prog.logbook)) prog.logbook = [];

    const kegiatan = (document.getElementById('pk50-lg-keg')?.value || '').trim();
    if (!kegiatan) return;

    prog.logbook.unshift({
        id:        'lg_' + Date.now(),
        tanggal:   document.getElementById('pk50-lg-tgl')?.value || pk50TodayStr(),
        kegiatan,
        capaian:   (document.getElementById('pk50-lg-cap')?.value || '').trim(),
        oleh:      wctx.userName,
        createdAt: new Date().toISOString()
    });
    if (prog.status === 'belum') prog.status = 'berjalan';
    prog.updatedAt = new Date().toISOString();
    ksProkerSaveSchoolStore(wctx.schoolId, store);

    if (wctx.mode === 'guru' && typeof gtkLogRecordActivity === 'function') {
        gtkLogRecordActivity(
            wctx.schoolId, wctx.userId, wctx.userName, wctx.userRoleLabel,
            'Catat Logbook Program',
            'Program Sekolah',
            `${prog.nama}: ${kegiatan}`
        );
    }
    if (typeof showToast === 'function') showToast('📝 Logbook kegiatan berhasil ditambahkan.', 'success');
    renderRuangKerjaProgramGuru();
}

function ksPk50HapusLogbook(progId, logId) {
    if (pk50IsReadOnlyMonitor()) return;
    if (!confirm('Hapus catatan logbook ini?')) return;
    const wctx = window._ksPk50State.workspaceContext;
    if (!wctx) return;

    const store = ksProkerGetSchoolStore(wctx.schoolId);
    const prog = store.programs.find(p => p.id === progId);
    if (!prog || !Array.isArray(prog.logbook)) return;
    prog.logbook = prog.logbook.filter(l => l.id !== logId);
    ksProkerSaveSchoolStore(wctx.schoolId, store);
    renderRuangKerjaProgramGuru();
}

function ksPk50PilihJenisBukti(jenis) {
    window._ksPk50State.evidenceJenis = jenis === 'dokumen' ? 'dokumen' : 'foto';
    window._ksPk50State.pendingEvidenceFile = null;
    renderRuangKerjaProgramGuru();
}

function ksPk50HandleDropBukti(event) {
    event.preventDefault();
    event.currentTarget?.classList?.remove('is-drag');
    const file = event.dataTransfer?.files?.[0];
    if (file) ksPk50HandlePickBukti(file);
}

function ksPk50HandlePickBukti(file) {
    if (!file) return;
    const allowed = window._ksPk50State.evidenceJenis === 'foto'
        ? ['jpg', 'jpeg', 'png', 'webp']
        : ['pdf', 'docx', 'xlsx', 'xls', 'jpg', 'jpeg', 'png'];
    const check = EduFileVault.validateFile(file, allowed);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    window._ksPk50State.pendingEvidenceFile = file;
    const lbl = document.getElementById('pk50-ev-pick-lbl');
    if (lbl) lbl.innerHTML = `<strong>✓ Siap unggah:</strong> ${pk50Esc(file.name)} (${EduFileVault.formatSize(file.size)})`;
}

async function ksPk50UploadBukti(event, progId) {
    event.preventDefault();
    if (pk50IsReadOnlyMonitor()) {
        if (typeof ksMonitorNotifyBlocked === 'function') ksMonitorNotifyBlocked();
        return;
    }
    const wctx = window._ksPk50State.workspaceContext;
    const file = window._ksPk50State.pendingEvidenceFile;
    if (!wctx) return;
    if (!file) {
        if (typeof showToast === 'function') showToast('Pilih file foto atau dokumen bukti terlebih dahulu.', 'warning');
        return;
    }

    const btn = document.getElementById('btn-pk50-ev-upload');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Mengunggah bukti...'; }

    try {
        const store = ksProkerGetSchoolStore(wctx.schoolId);
        const prog = store.programs.find(p => p.id === progId);
        if (!prog) return;
        if (!Array.isArray(prog.evidences)) prog.evidences = [];

        const fileMeta = await EduFileVault.saveFile(file, {
            schoolId: wctx.schoolId,
            category: 'proker_bukti'
        });

        const indId = document.getElementById('pk50-ev-ind')?.value || '';
        const indObj = indId ? (prog.indicators || []).find(i => i.id === indId) : null;
        const ext = (fileMeta.ext || '').toLowerCase();
        const isImg = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext);

        const judul = (document.getElementById('pk50-ev-judul')?.value || file.name).trim();
        prog.evidences.unshift({
            id:             'ev_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            jenis:          isImg ? 'foto' : 'dokumen',
            judul,
            tanggal:        document.getElementById('pk50-ev-tgl')?.value || pk50TodayStr(),
            indicatorId:    indId,
            indicatorLabel: indObj ? indObj.judul : '',
            uploadedBy:     wctx.userName,
            file:           fileMeta,
            uploadedAt:     new Date().toISOString()
        });

        if (prog.status === 'belum') prog.status = 'berjalan';
        prog.updatedAt = new Date().toISOString();
        ksProkerSaveSchoolStore(wctx.schoolId, store);
        window._ksPk50State.pendingEvidenceFile = null;

        if (wctx.mode === 'guru' && typeof gtkLogRecordActivity === 'function') {
            gtkLogRecordActivity(
                wctx.schoolId, wctx.userId, wctx.userName, wctx.userRoleLabel,
                'Unggah Bukti Program Kerja',
                'Program Sekolah',
                `${prog.nama}: ${judul}`
            );
        }
        if (typeof showToast === 'function') {
            showToast('✅ Bukti dokumentasi berhasil diunggah dan langsung tampil di Portal Kepala Sekolah!', 'success');
        }
        renderRuangKerjaProgramGuru();
    } catch (err) {
        console.error('[Tahap 50 - Upload Bukti Proker]', err);
        if (typeof showToast === 'function') showToast('Gagal mengunggah bukti: ' + (err?.message || ''), 'error');
        if (btn) { btn.disabled = false; btn.textContent = '⬆️ Unggah Bukti ke Brankas Program'; }
    }
}

function ksPk50HapusBukti(progId, evId) {
    if (pk50IsReadOnlyMonitor()) return;
    if (!confirm('Hapus bukti dokumentasi ini dari brankas?')) return;
    const wctx = window._ksPk50State.workspaceContext;
    if (!wctx) return;

    const store = ksProkerGetSchoolStore(wctx.schoolId);
    const prog = store.programs.find(p => p.id === progId);
    if (!prog || !Array.isArray(prog.evidences)) return;
    const target = prog.evidences.find(e => e.id === evId);
    prog.evidences = prog.evidences.filter(e => e.id !== evId);
    ksProkerSaveSchoolStore(wctx.schoolId, store);

    if (target?.file?.fileId && typeof EduFileVault !== 'undefined') {
        EduFileVault.deleteFile(target.file.fileId).catch(() => {});
    }
    if (typeof showToast === 'function') showToast('Bukti dokumentasi dihapus.', 'info');
    renderRuangKerjaProgramGuru();
}

// =========================================================
// 4. PITA TUGAS PROGRAM KERJA DI DASHBOARD GURU (#/guru/dashboard)
// =========================================================
function sisipkanPitaProgramKerjaDiDashboardGuru() {
    try {
        if (pk50GetHashPath() !== '/guru/dashboard') return;
        const sess = typeof getSesiGuruAktifUntukPresensi === 'function'
            ? getSesiGuruAktifUntukPresensi()
            : null;
        if (!sess || !sess.userId || !sess.schoolId) return;

        const main = document.querySelector('#app main') || document.querySelector('.guru-main');
        if (!main) return;

        document.getElementById('guru-proker50-strip')?.remove();

        const myPrograms = pk50GetProgramsForUser(sess.schoolId, sess.userId, false);
        if (myPrograms.length === 0) return;

        const enriched = myPrograms.map(p => ({ ...p, metrics: ksProkerComputeMetrics(p) }));
        const jmlAktif = enriched.filter(p => p.metrics.status !== 'selesai').length;
        const jmlSelesai = enriched.filter(p => p.metrics.status === 'selesai').length;
        const adaArahan = enriched.some(p => Boolean(p.kepsekReview?.arahan));
        const avgPct = Math.round(enriched.reduce((a, b) => a + b.metrics.progress, 0) / enriched.length);

        const strip = document.createElement('section');
        strip.id = 'guru-proker50-strip';
        strip.className = 'guru-proker50-strip no-print';
        strip.innerHTML = `
            <div class="guru-att-left">
                <span class="guru-att-ico">🎯</span>
                <div>
                    <strong>Anda Menjadi Penanggung Jawab ${enriched.length} Program Kerja Sekolah (Progres ${avgPct}%)</strong>
                    <span>
                        ${jmlAktif} program aktif • ${jmlSelesai} selesai terverifikasi
                        ${adaArahan ? ` • <strong style="display:inline; color:#047857;">💬 Ada arahan Kepala Sekolah</strong>` : ''}
                    </span>
                </div>
            </div>
            <div class="guru-att-right">
                <button type="button" class="ks-btn-primary" style="padding:7px 14px; font-size:0.8rem;"
                    onclick="navigateTo('/guru/program-tugas')">
                    📋 Kelola Pelaksanaan Program
                </button>
            </div>
        `;

        const anchor =
            document.getElementById('guru-sup46-reminder-strip') ||
            document.getElementById('guru-setor-kur45-strip') ||
            document.getElementById('guru-daily-att-widget') ||
            document.getElementById('gm-workspace-strip') ||
            document.getElementById('tenant-context-pill-bar');

        if (anchor && anchor.parentNode === main) {
            anchor.insertAdjacentElement('afterend', strip);
        } else {
            main.prepend(strip);
        }
    } catch (err) {
        console.error('[Tahap 50 - Pita Proker Guru]', err);
    }
}

// =========================================================
// 5. REGISTRASI SUB-TAB 3 & ROUTER #/guru/program-tugas
// =========================================================
window.KEPSEK_PROKER_TAB_RENDERERS = window.KEPSEK_PROKER_TAB_RENDERERS || {};
window.KEPSEK_PROKER_TAB_RENDERERS.pantauan = function (sess, ctx, store, enriched, staffList) {
    return ksProkerBuildTabPantauanHTML(sess, ctx, store, enriched, staffList);
};

function pk50HandleWorkspaceRoute(path) {
    if (path !== '/guru/program-tugas') return false;
    return renderRuangKerjaProgramGuru();
}

window.addEventListener('hashchange', (event) => {
    const p = pk50GetHashPath();
    if (p === '/guru/program-tugas') {
        event.stopImmediatePropagation();
        pk50HandleWorkspaceRoute(p);
        return;
    }
    setTimeout(sisipkanPitaProgramKerjaDiDashboardGuru, 240);
}, true);

window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isPk50Wrapped) {
        const origRoute = window.handleRouteChange;
        window.handleRouteChange = function (...args) {
            const p = pk50GetHashPath();
            if (p === '/guru/program-tugas') {
                return pk50HandleWorkspaceRoute(p);
            }
            return origRoute.apply(this, args);
        };
        window.handleRouteChange._isPk50Wrapped = true;
    }

    setTimeout(() => {
        const p = pk50GetHashPath();
        if (p === '/guru/program-tugas') {
            pk50HandleWorkspaceRoute(p);
        } else {
            sisipkanPitaProgramKerjaDiDashboardGuru();
        }
    }, 250);
});