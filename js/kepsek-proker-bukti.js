/* =========================================================
   TAHAP 51: GALERI BUKTI DOKUMENTASI VISUAL, ALUR VERIFIKASI
   SELESAI KEPALA SEKOLAH & CETAK LAPORAN REALISASI PROGRAM
   ========================================================= */

window._ksPk51State = {
    filterProgId: 'all',
    filterJenis: 'all', // 'all' | 'foto' | 'dokumen'
    filterPicId: 'all',
    search: '',
    pendingUploadFile: null
};

const ksPk51ThumbUrls = new Set();

function pk51Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function pk51TodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function pk51FormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof pkFormatTanggal === 'function') return pkFormatTanggal(dateStr);
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    return dateStr;
}

function pk51FormatWaktu(isoStr) {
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

function pk51RevokeThumbUrls() {
    ksPk51ThumbUrls.forEach(u => {
        try { URL.revokeObjectURL(u); } catch (e) {}
    });
    ksPk51ThumbUrls.clear();
}

// =========================================================
// 1. RENDER SUB-TAB 4: GALERI BUKTI, VERIFIKASI & LAPORAN REALISASI
// =========================================================
function ksProkerBuildTabBuktiHTML(sess, ctx, store, enriched, staffList) {
    const st = window._ksPk51State;

    // Kumpulkan seluruh bukti dokumentasi lintas program
    const allEvidences = [];
    enriched.forEach(p => {
        const jMeta = (typeof KS_PROKER_JENIS !== 'undefined' && KS_PROKER_JENIS[p.jenis])
            ? KS_PROKER_JENIS[p.jenis]
            : { short: p.jenis, cls: 'jenis-rkt' };
        (p.evidences || []).forEach(ev => {
            allEvidences.push({
                ...ev,
                progId: p.id,
                progNama: p.nama,
                progJenisShort: jMeta.short,
                progJenisCls: jMeta.cls,
                progIsPrioritas: Boolean(p.isPrioritas),
                progStatus: p.metrics.status,
                picId: p.picId,
                picName: p.picNameLive
            });
        });
    });

    allEvidences.sort((a, b) => String(b.uploadedAt || b.tanggal || '').localeCompare(String(a.uploadedAt || a.tanggal || '')));

    const waitingVerify = enriched.filter(p => p.metrics.status === 'menunggu_verifikasi');
    const verifiedList = enriched.filter(p => p.metrics.status === 'selesai');
    const activePrograms = enriched.filter(p => p.metrics.status === 'berjalan');

    // Filter Galeri & Arsip
    const q = (st.search || '').trim().toLowerCase();
    const filteredEv = allEvidences.filter(ev => {
        if (st.filterProgId !== 'all' && ev.progId !== st.filterProgId) return false;
        if (st.filterJenis !== 'all' && ev.jenis !== st.filterJenis) return false;
        if (st.filterPicId !== 'all' && ev.picId !== st.filterPicId) return false;
        if (q) {
            const hay = `${ev.judul} ${ev.progNama} ${ev.indicatorLabel || ''} ${ev.uploadedBy || ''} ${ev.file?.name || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const fotoList = filteredEv.filter(ev => ev.jenis === 'foto');
    const docList = filteredEv.filter(ev => ev.jenis !== 'foto');
    const totalFotoAll = allEvidences.filter(e => e.jenis === 'foto').length;
    const totalDocAll = allEvidences.length - totalFotoAll;

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    // A. PANEL ANTREAN VERIFIKASI & STATUS PENGESAHAN PROGRAM
    const verifyQueueHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>✅ Verifikasi & Pengesahan Selesai Program Kerja</h3>
                        ${waitingVerify.length > 0
                            ? `<span class="ks-dev-pill">📨 ${waitingVerify.length} Menunggu Verifikasi Anda</span>`
                            : `<span class="ks-active-pill">✓ Tidak Ada Antrean Menunggu</span>`}
                    </div>
                    <p>Periksa capaian indikator dan bukti dokumentasi guru sebelum mengunci status program menjadi <strong>Selesai Terverifikasi</strong>.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-outline" onclick="ksPk51BukaModalUploadKepsek()" ${enriched.length === 0 ? 'disabled' : ''}>
                        + Unggah Bukti Langsung
                    </button>
                    <button type="button" class="ks-btn-primary" onclick="window.print()">
                        🖨️ Cetak Laporan Realisasi
                    </button>
                </div>
            </div>

            ${waitingVerify.length > 0 ? `
                <div class="ks-pk51-verify-list">
                    ${waitingVerify.map(p => {
                        const m = p.metrics;
                        return `
                            <article class="ks-pk51-verify-card">
                                <div class="ks-pk51-vc-info">
                                    <div class="ks-gtk-name-row">
                                        <span class="ks-pk49-st-chip pk-st-verify">📨 Diajukan Selesai oleh Guru</span>
                                        ${p.isPrioritas ? `<span class="ks-pk49-prio-mini">⭐ Prioritas</span>` : ''}
                                        <h4 style="margin:0; font-size:0.96rem;">${pk51Esc(p.nama)}</h4>
                                    </div>
                                    <div class="ks-gtk-subline" style="margin-top:4px;">
                                        <span>👨‍🏫 PIC: <strong>${pk51Esc(p.picNameLive)}</strong></span>
                                        <span>• 🎯 Indikator: <strong>${m.indTercapai}/${m.indTotal} tercapai</strong></span>
                                        <span>• 🖼️ Bukti: <strong>${m.buktiCount} file</strong> (${m.fotoCount} foto)</span>
                                        <span>• 📝 Logbook: <strong>${m.logCount}</strong></span>
                                    </div>
                                </div>
                                <div class="ks-pk51-vc-acts">
                                    <button type="button" class="btn-sm btn-soft-neutral"
                                        onclick="ksPk51FilterKeProgram('${pk51Esc(p.id)}')">
                                        🖼️ Lihat Bukti (${m.buktiCount})
                                    </button>
                                    <button type="button" class="btn-sm btn-soft-neutral" style="color:#b45309; border-color:#fcd34d; background:#fffbeb;"
                                        onclick="ksPk51BukaModalVerifikasi('${pk51Esc(p.id)}', 'kembalikan')">
                                        ↩️ Kembalikan
                                    </button>
                                    <button type="button" class="ks-btn-primary" style="padding:6px 13px; font-size:0.79rem;"
                                        onclick="ksPk51BukaModalVerifikasi('${pk51Esc(p.id)}', 'selesai')">
                                        ✅ Verifikasi & Kunci Selesai
                                    </button>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            ` : `
                <div class="ks-pk51-verify-summary-row">
                    <span>✅ Terverifikasi Selesai: <strong>${verifiedList.length} program</strong></span>
                    <span>• 🔄 Sedang Dilaksanakan: <strong>${activePrograms.length} program</strong></span>
                    <span>• 📷 Foto Kegiatan: <strong>${totalFotoAll}</strong></span>
                    <span>• 📄 Dokumen Pendukung: <strong>${totalDocAll}</strong></span>
                </div>
            `}

            ${(verifiedList.length > 0 || activePrograms.length > 0) ? `
                <details class="ks-pk51-quick-verif-details">
                    <summary>📋 Kelola Pengesahan Program Berjalan (${activePrograms.length}) & Terverifikasi Selesai (${verifiedList.length})</summary>
                    <div class="table-responsive" style="margin-top:10px;">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th>Nama Program Kerja</th>
                                    <th style="width:165px;">PIC</th>
                                    <th style="width:95px;" class="col-center">Progres</th>
                                    <th style="width:80px;" class="col-center">Bukti</th>
                                    <th style="width:145px;" class="col-center">Status</th>
                                    <th style="width:190px;" class="col-center">Aksi Pengesahan</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${[...activePrograms, ...verifiedList].map(p => {
                                    const m = p.metrics;
                                    const isDone = m.status === 'selesai';
                                    return `
                                        <tr>
                                            <td>
                                                <strong>${p.isPrioritas ? '⭐ ' : ''}${pk51Esc(p.nama)}</strong>
                                                ${p.kepsekReview?.catatanVerifikasi && isDone
                                                    ? `<div class="siswa-cell-sub" style="color:#065f46;">✓ ${pk51Esc(p.kepsekReview.catatanVerifikasi)}</div>` : ''}
                                            </td>
                                            <td>${pk51Esc(p.picNameLive)}</td>
                                            <td class="col-center"><strong>${m.progress}%</strong></td>
                                            <td class="col-center">${m.buktiCount}</td>
                                            <td class="col-center"><span class="ks-pk49-st-chip ${m.statusMeta.cls}">${m.statusMeta.ico} ${m.statusMeta.label}</span></td>
                                            <td class="col-center">
                                                ${isDone ? `
                                                    <button type="button" class="btn-sm btn-soft-neutral"
                                                        onclick="ksPk51BukaKunciSelesai('${pk51Esc(p.id)}')">
                                                        🔓 Buka Kunci
                                                    </button>
                                                ` : `
                                                    <button type="button" class="btn-sm btn-soft-success"
                                                        onclick="ksPk51BukaModalVerifikasi('${pk51Esc(p.id)}', 'selesai')">
                                                        ✅ Sahkan Selesai
                                                    </button>
                                                `}
                                            </td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                </details>
            ` : ''}
        </section>
    `;

    // B. TOOLBAR FILTER GALERI & ARSIP BUKTI
    const toolbarHTML = `
        <section class="ks-gtk-toolbar-card no-print">
            <div class="ks-gtk-filter-row">
                <input type="text" class="form-control ks-gtk-search ks-pk51-search"
                    placeholder="🔍 Cari judul foto, nama dokumen, program kerja, atau pengunggah..."
                    value="${pk51Esc(st.search)}"
                    oninput="ksPk51SetFilter('search', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksPk51SetFilter('filterProgId', this.value)">
                    <option value="all" ${st.filterProgId === 'all' ? 'selected' : ''}>Semua Program (${enriched.length})</option>
                    ${enriched.map(p => `<option value="${pk51Esc(p.id)}" ${st.filterProgId === p.id ? 'selected' : ''}>${pk51Esc(p.nama)} (${p.metrics.buktiCount})</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:175px;" onchange="ksPk51SetFilter('filterJenis', this.value)">
                    <option value="all" ${st.filterJenis === 'all' ? 'selected' : ''}>Semua Bukti (${allEvidences.length})</option>
                    <option value="foto" ${st.filterJenis === 'foto' ? 'selected' : ''}>📷 Foto Saja (${totalFotoAll})</option>
                    <option value="dokumen" ${st.filterJenis === 'dokumen' ? 'selected' : ''}>📄 Dokumen Saja (${totalDocAll})</option>
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksPk51SetFilter('filterPicId', this.value)">
                    <option value="all" ${st.filterPicId === 'all' ? 'selected' : ''}>Semua PIC</option>
                    ${staffList.map(g => `<option value="${pk51Esc(g.id)}" ${st.filterPicId === g.id ? 'selected' : ''}>${pk51Esc(g.nama)}</option>`).join('')}
                    <option value="__kepsek__" ${st.filterPicId === '__kepsek__' ? 'selected' : ''}>Kepala Sekolah (Langsung)</option>
                </select>
            </div>
        </section>
    `;

    // C. GALERI FOTO KEGIATAN VISUAL (THUMBNAIL LIVE DARI EduFileVault)
    const galleryHTML = (st.filterJenis === 'dokumen') ? '' : `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📷 Galeri Foto Dokumentasi Kegiatan (${fotoList.length})</h3>
                    </div>
                    <p>Klik foto untuk memperbesar layar penuh (<em>zoom</em>) melalui pembaca visual <strong>EduDocViewer</strong>.</p>
                </div>
            </div>

            ${fotoList.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:24px;">
                    ${totalFotoAll === 0
                        ? 'Belum ada foto kegiatan program kerja yang diunggah oleh Guru PIC maupun Kepala Sekolah.'
                        : 'Tidak ada foto dokumentasi yang cocok dengan filter pencarian Anda.'}
                </div>
            ` : `
                <div class="ks-pk51-photo-grid">
                    ${fotoList.map(ev => {
                        const fileId = ev.file?.fileId || '';
                        const sz = typeof EduFileVault !== 'undefined' ? EduFileVault.formatSize(ev.file?.size) : '';
                        return `
                            <article class="ks-pk51-photo-card">
                                <div class="ks-pk51-photo-stage"
                                    onclick="EduDocViewer.openModal('${pk51Esc(fileId)}', '${pk51Esc(ev.judul)} — ${pk51Esc(ev.progNama)}')">
                                    <img class="ks-pk51-thumb-img"
                                        data-pk51-thumb-id="${pk51Esc(fileId)}"
                                        alt="${pk51Esc(ev.judul)}"
                                        style="display:none;">
                                    <div class="ks-pk51-thumb-ph" data-pk51-ph-id="${pk51Esc(fileId)}">
                                        <span>🖼️</span>
                                        <small>Memuat foto...</small>
                                    </div>
                                    <span class="ks-pk51-photo-date">${pk51Esc(pk51FormatTanggal(ev.tanggal))}</span>
                                </div>

                                <div class="ks-pk51-photo-body">
                                    <div style="display:flex; gap:5px; flex-wrap:wrap; margin-bottom:4px;">
                                        <span class="ks-pk49-jenis-mini ${ev.progJenisCls}">${pk51Esc(ev.progJenisShort)}</span>
                                        <span class="ks-group-chip" style="max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${pk51Esc(ev.progNama)}</span>
                                    </div>
                                    <strong class="ks-pk51-photo-title">${pk51Esc(ev.judul)}</strong>
                                    ${ev.indicatorLabel ? `<div class="siswa-cell-sub" style="color:#059669;">🎯 ${pk51Esc(ev.indicatorLabel)}</div>` : ''}
                                    <div class="siswa-cell-sub">Oleh ${pk51Esc(ev.uploadedBy || ev.picName)} • ${pk51Esc(sz)}</div>
                                </div>

                                <div class="ks-pk51-photo-foot">
                                    <button type="button" class="btn-sm btn-soft-primary"
                                        onclick="EduDocViewer.openModal('${pk51Esc(fileId)}', '${pk51Esc(ev.judul)} — ${pk51Esc(ev.progNama)}')">
                                        🔍 Perbesar
                                    </button>
                                    <button type="button" class="btn-sm btn-soft-neutral"
                                        onclick="EduFileVault.downloadFile('${pk51Esc(fileId)}', '${pk51Esc(ev.file?.name || '')}')">
                                        ⬇️ Unduh
                                    </button>
                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Bukti"
                                        onclick="ksPk51HapusBuktiKepsek('${pk51Esc(ev.progId)}', '${pk51Esc(ev.id)}')">
                                        🗑️
                                    </button>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>
    `;

    // D. ARSIP DOKUMEN PENDUKUNG (PDF, DOCX, EXCEL)
    const docsHTML = (st.filterJenis === 'foto') ? '' : `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📄 Arsip Dokumen Pendukung Program (${docList.length})</h3>
                    </div>
                    <p>Daftar hadir, notulensi, laporan kegiatan, SK panitia, atau rekap data dalam format <strong>PDF, Word (.docx), dan Excel (.xlsx/.xls)</strong>.</p>
                </div>
            </div>

            ${docList.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:24px;">
                    ${totalDocAll === 0
                        ? 'Belum ada dokumen pendukung (PDF/DOCX/Excel) yang diunggah pada program kerja.'
                        : 'Tidak ada dokumen pendukung yang cocok dengan filter pencarian Anda.'}
                </div>
            ` : `
                <div class="ks-sup46-file-grid">
                    ${docList.map(ev => {
                        const fileId = ev.file?.fileId || '';
                        const ico = typeof EduFileVault !== 'undefined' ? EduFileVault.getFileIcon(ev.file?.ext) : '📄';
                        const sz = typeof EduFileVault !== 'undefined' ? EduFileVault.formatSize(ev.file?.size) : '';
                        return `
                            <article class="ks-sup46-file-item">
                                <div class="ks-sup46-fi-top">
                                    <span class="ks-sup46-fi-ico">${ico}</span>
                                    <div style="flex:1; min-width:0;">
                                        <span class="ks-group-chip" style="margin-bottom:3px; display:inline-block;">${pk51Esc(ev.progNama)}</span>
                                        <strong class="ks-sup46-fi-title">${pk51Esc(ev.judul)}</strong>
                                        <div class="siswa-cell-sub">${pk51Esc(ev.file?.name || '')} • ${(ev.file?.ext || '').toUpperCase()} (${pk51Esc(sz)})</div>
                                        <div class="siswa-cell-sub">📅 ${pk51Esc(pk51FormatTanggal(ev.tanggal))} • Oleh ${pk51Esc(ev.uploadedBy || ev.picName)}</div>
                                        ${ev.indicatorLabel ? `<div class="siswa-cell-sub" style="color:#059669; margin-top:2px;">🎯 ${pk51Esc(ev.indicatorLabel)}</div>` : ''}
                                    </div>
                                </div>
                                <div class="ks-sup46-fi-acts">
                                    <button type="button" class="btn-sm btn-soft-primary"
                                        onclick="EduDocViewer.openModal('${pk51Esc(fileId)}', '${pk51Esc(ev.judul)} — ${pk51Esc(ev.progNama)}')">
                                        👁️ Baca File
                                    </button>
                                    <button type="button" class="btn-sm btn-soft-neutral"
                                        onclick="EduFileVault.downloadFile('${pk51Esc(fileId)}', '${pk51Esc(ev.file?.name || '')}')">
                                        ⬇️ Unduh
                                    </button>
                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Dokumen"
                                        onclick="ksPk51HapusBuktiKepsek('${pk51Esc(ev.progId)}', '${pk51Esc(ev.id)}')">
                                        🗑️
                                    </button>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>
    `;

    // E. LAPORAN REALISASI PROGRAM KERJA LENGKAP (KHUSUS MODE CETAK HEMAT TINTA)
    const avgProgresAll = enriched.length > 0
        ? Math.round(enriched.reduce((a, p) => a + p.metrics.progress, 0) / enriched.length)
        : 0;

    const printReportHTML = `
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>LAPORAN REALISASI PROGRAM KERJA KEPALA SEKOLAH</h1>
            <h2>${pk51Esc(ctx.school.nama)} (NPSN: ${pk51Esc(ctx.school.npsn)})</h2>
            <p>
                Tahun Pelajaran ${pk51Esc(store.config.tahunPelajaran)} •
                Total: ${enriched.length} Program (${verifiedList.length} Selesai Terverifikasi • Rata-rata Realisasi ${avgProgresAll}% • ${allEvidences.length} Bukti Dokumentasi) •
                Dicetak: ${pk51Esc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}
            </p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th style="width:165px;">Program & Jenis</th>
                        <th style="width:115px;">PIC & Jadwal</th>
                        <th>Capaian Indikator Keberhasilan</th>
                        <th style="width:75px;" class="col-center">Bukti</th>
                        <th style="width:92px;" class="col-center">Realisasi</th>
                        <th style="width:145px;">Catatan Verifikasi Kepsek</th>
                    </tr>
                </thead>
                <tbody>
                    ${enriched.length === 0 ? `
                        <tr><td colspan="7" class="col-center">Belum ada data program kerja.</td></tr>
                    ` : enriched.map((p, idx) => {
                        const m = p.metrics;
                        const jMeta = (typeof KS_PROKER_JENIS !== 'undefined' && KS_PROKER_JENIS[p.jenis])
                            ? KS_PROKER_JENIS[p.jenis]
                            : { short: p.jenis };
                        const indList = Array.isArray(p.indicators) ? p.indicators : [];
                        const indText = indList.length > 0
                            ? indList.map(i => `${i.status === 'tercapai' ? '[✓]' : (i.status === 'berjalan' ? '[~]' : '[ ]')} ${i.judul}`).join('<br>')
                            : `Target: ${pk51Esc(p.targetKegiatan || '-')}`;
                        return `
                            <tr>
                                <td class="col-center">${idx + 1}</td>
                                <td>
                                    <strong>${p.isPrioritas ? '★ ' : ''}${pk51Esc(p.nama)}</strong><br>
                                    <small>${pk51Esc(jMeta.short)} • ${pk51Esc(p.bidang)}</small>
                                </td>
                                <td>
                                    <strong>${pk51Esc(p.picNameLive)}</strong><br>
                                    <small>${pk51Esc(pk51FormatTanggal(p.tanggalMulai))} – ${pk51Esc(pk51FormatTanggal(p.tanggalSelesai))}</small>
                                </td>
                                <td>
                                    <small>${indList.length > 0 ? indList.map(i => `${i.status === 'tercapai' ? '✓' : (i.status === 'berjalan' ? '•' : '○')} ${pk51Esc(i.judul)}`).join('<br>') : pk51Esc(p.targetKegiatan || '-')}</small>
                                </td>
                                <td class="col-center">
                                    <strong>${m.buktiCount}</strong><br>
                                    <small>${m.fotoCount} foto<br>${m.buktiCount - m.fotoCount} dok</small>
                                </td>
                                <td class="col-center">
                                    <strong>${m.progress}%</strong><br>
                                    <small>${pk51Esc(m.statusMeta.label)}</small>
                                </td>
                                <td>
                                    <small>${pk51Esc(p.kepsekReview?.catatanVerifikasi || p.kepsekReview?.arahan || (m.status === 'selesai' ? 'Selesai & terverifikasi.' : '-'))}</small>
                                </td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Mengetahui,<br>Kepala ${pk51Esc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${pk51Esc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;

    setTimeout(ksPk51HydrateThumbnails, 50);
    return verifyQueueHTML + toolbarHTML + galleryHTML + docsHTML + printReportHTML;
}

// =========================================================
// 2. HYDRATION THUMBNAIL FOTO VISUAL DARI EduFileVault (INDEXEDDB)
// =========================================================
async function ksPk51HydrateThumbnails() {
    if (typeof EduFileVault === 'undefined') return;
    const imgs = document.querySelectorAll('img[data-pk51-thumb-id]');
    if (!imgs.length) return;

    pk51RevokeThumbUrls();

    for (const img of imgs) {
        const fileId = img.getAttribute('data-pk51-thumb-id');
        const ph = document.querySelector(`[data-pk51-ph-id="${CSS.escape(fileId)}"]`);
        if (!fileId) continue;
        try {
            const rec = await EduFileVault.getFile(fileId);
            if (!rec || !rec.blob) {
                if (ph) ph.innerHTML = '<span>⚠️</span><small>File lokal tidak ditemukan</small>';
                continue;
            }
            const url = URL.createObjectURL(rec.blob);
            ksPk51ThumbUrls.add(url);
            img.src = url;
            img.style.display = 'block';
            if (ph) ph.style.display = 'none';
        } catch (err) {
            if (ph) ph.innerHTML = '<span>⚠️</span><small>Gagal memuat foto</small>';
        }
    }
}

// =========================================================
// 3. MODAL VERIFIKASI SELESAI / KEMBALIKAN & BUKA KUNCI
// =========================================================
function ksPk51BukaModalVerifikasi(progId, mode) {
    if (!window._ksProkerLastCtx) return;
    const { ctx } = window._ksProkerLastCtx;
    const store = ksProkerGetSchoolStore(ctx.school.id);
    const prog = store.programs.find(p => p.id === progId);
    if (!prog) return;

    const root = document.getElementById('ks-proker-modal-root');
    if (!root) return;

    const m = ksProkerComputeMetrics(prog);
    const isSelesai = mode === 'selesai';

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksProkerTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 520px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:${isSelesai ? '#dcfce7' : '#fef3c7'}; color:${isSelesai ? '#166534' : '#92400e'};">
                            ${isSelesai ? 'PENGESAHAN KEPALA SEKOLAH' : 'ARAHAN PERBAIKAN PROGRAM'}
                        </span>
                        <h3>${isSelesai ? '✅ Verifikasi & Kunci Program Selesai' : '↩️ Kembalikan ke Guru PIC untuk Perbaikan'}</h3>
                        <p><strong>${pk51Esc(prog.nama)}</strong> • PIC: ${pk51Esc(prog.picName || 'Guru')}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksProkerTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksPk51SimpanVerifikasi(event, '${pk51Esc(progId)}', '${pk51Esc(mode)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-sj-meta" style="margin-bottom:12px;">
                            <span>🎯 Indikator: <strong>${m.indTercapai}/${m.indTotal}</strong></span>
                            <span>🖼️ Bukti: <strong>${m.buktiCount} file</strong></span>
                            <span>📝 Logbook: <strong>${m.logCount}</strong></span>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label for="pk51-verif-note">
                                ${isSelesai ? 'Catatan Apresiasi / Evaluasi Akhir Kepala Sekolah (Opsional)' : 'Catatan Arahan Perbaikan untuk Guru PIC *'}
                            </label>
                            <textarea id="pk51-verif-note" class="form-control" rows="3"
                                placeholder="${isSelesai ? 'Contoh: Program terlaksana dengan sangat baik, seluruh indikator tercapai dan bukti dokumentasi lengkap.' : 'Contoh: Mohon lengkapi minimal 2 foto kegiatan terbaru dan perbarui indikator nomor 3 sebelum diajukan kembali.'}"
                                ${isSelesai ? '' : 'required'}>${pk51Esc(isSelesai ? (prog.kepsekReview?.catatanVerifikasi || '') : (prog.kepsekReview?.arahan || ''))}</textarea>
                            <span class="field-hint">
                                ${isSelesai
                                    ? 'Program akan dikunci menjadi 100% Selesai Terverifikasi dan masuk Laporan Realisasi resmi.'
                                    : 'Status program akan kembali ke "Sedang Dilaksanakan" dan arahan langsung muncul di Ruang Kerja Guru.'}
                            </span>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksProkerTutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">
                            ${isSelesai ? '🔒 Sahkan & Kunci Selesai' : '📨 Kirim Arahan & Kembalikan'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksPk51SimpanVerifikasi(event, progId, mode) {
    event.preventDefault();
    if (!window._ksProkerLastCtx) return;
    const { sess, ctx } = window._ksProkerLastCtx;
    const store = ksProkerGetSchoolStore(ctx.school.id);
    const idx = store.programs.findIndex(p => p.id === progId);
    if (idx === -1) return;

    const note = (document.getElementById('pk51-verif-note')?.value || '').trim();
    const nowIso = new Date().toISOString();
    const prog = store.programs[idx];

    if (mode === 'selesai') {
        prog.status = 'selesai';
        prog.kepsekReview = {
            ...(prog.kepsekReview || {}),
            verified: true,
            verifiedAt: nowIso,
            verifiedBy: sess?.nama || 'Kepala Sekolah',
            catatanVerifikasi: note || 'Program terlaksana dengan baik dan telah diverifikasi Kepala Sekolah.'
        };
    } else {
        prog.status = 'berjalan';
        prog.kepsekReview = {
            ...(prog.kepsekReview || {}),
            verified: false,
            arahan: note,
            arahanAt: nowIso,
            arahanBy: sess?.nama || 'Kepala Sekolah'
        };
    }
    prog.updatedAt = nowIso;

    ksProkerSaveSchoolStore(ctx.school.id, store);
    if (typeof ksProkerTutupModal === 'function') ksProkerTutupModal();

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin(
            mode === 'selesai' ? 'Verifikasi Program Selesai' : 'Kembalikan Program Kerja',
            'Portal Kepala Sekolah',
            prog.nama,
            sess
        );
    }
    if (typeof showToast === 'function') {
        showToast(mode === 'selesai'
            ? `✅ Program "${prog.nama}" telah disahkan & dikunci Selesai (100%).`
            : `↩️ Program "${prog.nama}" dikembalikan ke Guru PIC beserta arahan perbaikan.`, 'success');
    }
    if (typeof ksProkerRefreshUI === 'function') ksProkerRefreshUI();
}

function ksPk51BukaKunciSelesai(progId) {
    if (!window._ksProkerLastCtx) return;
    if (!confirm('Buka kunci verifikasi selesai program ini agar Guru PIC dapat menambah bukti atau memperbarui indikator kembali?')) return;

    const { ctx } = window._ksProkerLastCtx;
    const store = ksProkerGetSchoolStore(ctx.school.id);
    const prog = store.programs.find(p => p.id === progId);
    if (!prog) return;

    prog.status = 'berjalan';
    prog.kepsekReview = {
        ...(prog.kepsekReview || {}),
        verified: false
    };
    prog.updatedAt = new Date().toISOString();
    ksProkerSaveSchoolStore(ctx.school.id, store);

    if (typeof showToast === 'function') showToast('🔓 Kunci verifikasi dibuka; status kembali ke Sedang Dilaksanakan.', 'info');
    if (typeof ksProkerRefreshUI === 'function') ksProkerRefreshUI();
}

// =========================================================
// 4. MODAL UNGGAH BUKTI LANGSUNG OLEH KEPALA SEKOLAH & HAPUS BUKTI
// =========================================================
function ksPk51BukaModalUploadKepsek() {
    if (!window._ksProkerLastCtx) return;
    const { ctx } = window._ksProkerLastCtx;
    const store = ksProkerGetSchoolStore(ctx.school.id);
    if (!store.programs.length) return;

    window._ksPk51State.pendingUploadFile = null;
    const root = document.getElementById('ks-proker-modal-root');
    if (!root) return;

    const preProgId = window._ksPk51State.filterProgId !== 'all'
        ? window._ksPk51State.filterProgId
        : store.programs[0].id;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksProkerTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 540px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">UNGGAH BUKTI DOKUMENTASI</span>
                        <h3>🖼️ Tambah Foto / Dokumen Bukti Program</h3>
                        <p>Tambahkan dokumentasi resmi langsung ke salah satu program kerja sekolah.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksProkerTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksPk51SubmitUploadKepsek(event)">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="pk51-up-prog">Pilih Program Kerja *</label>
                            <select id="pk51-up-prog" class="form-control" required>
                                ${store.programs.map(p => `<option value="${pk51Esc(p.id)}" ${p.id === preProgId ? 'selected' : ''}>${pk51Esc(p.nama)}</option>`).join('')}
                            </select>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="pk51-up-judul">Judul Foto / Dokumen *</label>
                                <input type="text" id="pk51-up-judul" class="form-control" placeholder="Contoh: Foto Monitoring Kepala Sekolah" required>
                            </div>
                            <div class="form-group">
                                <label for="pk51-up-tgl">Tanggal Kegiatan *</label>
                                <input type="date" id="pk51-up-tgl" class="form-control" value="${pk51TodayStr()}" required>
                            </div>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label>Pilih File (<strong>JPG, PNG, WEBP, PDF, DOCX, XLSX/XLS</strong> — maks 25 MB) *</label>
                            <div class="ks-kur-dropzone"
                                onclick="document.getElementById('pk51-up-file-in').click()"
                                ondragover="event.preventDefault(); this.classList.add('is-drag');"
                                ondragleave="this.classList.remove('is-drag');"
                                ondrop="ksPk51HandleDropUpload(event)">
                                <input type="file" id="pk51-up-file-in"
                                    accept=".jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.xls"
                                    style="display:none;" onchange="ksPk51HandlePickUpload(this.files[0])">
                                <div class="ks-kur-dz-ico">📷 📕 📘 📗</div>
                                <div id="pk51-up-pick-lbl" class="ks-kur-dz-text">
                                    <strong>Klik untuk memilih file</strong> atau seret file bukti ke area ini
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksProkerTutupModal()">Batal</button>
                        <button type="submit" id="btn-pk51-up-save" class="btn btn-primary">⬆️ Simpan ke Galeri Bukti</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksPk51HandleDropUpload(event) {
    event.preventDefault();
    event.currentTarget?.classList?.remove('is-drag');
    const file = event.dataTransfer?.files?.[0];
    if (file) ksPk51HandlePickUpload(file);
}

function ksPk51HandlePickUpload(file) {
    if (!file) return;
    const check = EduFileVault.validateFile(file, ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'docx', 'xlsx', 'xls']);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    window._ksPk51State.pendingUploadFile = file;
    const lbl = document.getElementById('pk51-up-pick-lbl');
    if (lbl) lbl.innerHTML = `<strong>✓ Siap disimpan:</strong> ${pk51Esc(file.name)} (${EduFileVault.formatSize(file.size)})`;
}

async function ksPk51SubmitUploadKepsek(event) {
    event.preventDefault();
    if (!window._ksProkerLastCtx) return;
    const file = window._ksPk51State.pendingUploadFile;
    if (!file) {
        if (typeof showToast === 'function') showToast('Pilih file foto atau dokumen terlebih dahulu.', 'warning');
        return;
    }

    const { sess, ctx } = window._ksProkerLastCtx;
    const progId = document.getElementById('pk51-up-prog')?.value || '';
    const store = ksProkerGetSchoolStore(ctx.school.id);
    const prog = store.programs.find(p => p.id === progId);
    if (!prog) return;

    const btn = document.getElementById('btn-pk51-up-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

    try {
        const fileMeta = await EduFileVault.saveFile(file, {
            schoolId: ctx.school.id,
            category: 'proker_bukti'
        });
        const ext = (fileMeta.ext || '').toLowerCase();
        const isImg = ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext);

        if (!Array.isArray(prog.evidences)) prog.evidences = [];
        prog.evidences.unshift({
            id:             'ev_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            jenis:          isImg ? 'foto' : 'dokumen',
            judul:          (document.getElementById('pk51-up-judul')?.value || file.name).trim(),
            tanggal:        document.getElementById('pk51-up-tgl')?.value || pk51TodayStr(),
            indicatorId:    '',
            indicatorLabel: '',
            uploadedBy:     (sess?.nama || 'Kepala Sekolah') + ' (Kepsek)',
            file:           fileMeta,
            uploadedAt:     new Date().toISOString()
        });
        prog.updatedAt = new Date().toISOString();

        ksProkerSaveSchoolStore(ctx.school.id, store);
        window._ksPk51State.pendingUploadFile = null;
        if (typeof ksProkerTutupModal === 'function') ksProkerTutupModal();
        if (typeof showToast === 'function') showToast('✅ Bukti dokumentasi berhasil ditambahkan ke Galeri.', 'success');
        if (typeof ksProkerRefreshUI === 'function') ksProkerRefreshUI();
    } catch (err) {
        console.error('[Tahap 51 - Upload Kepsek]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan file: ' + (err?.message || ''), 'error');
        if (btn) { btn.disabled = false; btn.textContent = '⬆️ Simpan ke Galeri Bukti'; }
    }
}

function ksPk51HapusBuktiKepsek(progId, evId) {
    if (!window._ksProkerLastCtx) return;
    if (!confirm('Hapus bukti dokumentasi ini dari galeri dan brankas file?')) return;

    const { ctx } = window._ksProkerLastCtx;
    const store = ksProkerGetSchoolStore(ctx.school.id);
    const prog = store.programs.find(p => p.id === progId);
    if (!prog || !Array.isArray(prog.evidences)) return;

    const target = prog.evidences.find(e => e.id === evId);
    prog.evidences = prog.evidences.filter(e => e.id !== evId);
    ksProkerSaveSchoolStore(ctx.school.id, store);

    if (target?.file?.fileId && typeof EduFileVault !== 'undefined') {
        EduFileVault.deleteFile(target.file.fileId).catch(() => {});
    }
    if (typeof showToast === 'function') showToast('Bukti dokumentasi dihapus.', 'info');
    if (typeof ksProkerRefreshUI === 'function') ksProkerRefreshUI();
}

// =========================================================
// 5. FILTER & REGISTRASI SUB-TAB 4 KE PROGRAM KERJA KEPSEK
// =========================================================
function ksPk51SetFilter(key, val) {
    window._ksPk51State[key] = val;
    if (typeof ksProkerRefreshUI === 'function') ksProkerRefreshUI();
    if (key === 'search') {
        const inp = document.querySelector('.ks-pk51-search');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksPk51FilterKeProgram(progId) {
    window._ksPk51State.filterProgId = progId;
    window._ksPk51State.filterJenis = 'all';
    if (typeof ksProkerRefreshUI === 'function') ksProkerRefreshUI();
}

window.KEPSEK_PROKER_TAB_RENDERERS = window.KEPSEK_PROKER_TAB_RENDERERS || {};
window.KEPSEK_PROKER_TAB_RENDERERS.bukti = function (sess, ctx, store, enriched, staffList) {
    return ksProkerBuildTabBuktiHTML(sess, ctx, store, enriched, staffList);
};

// Pastikan thumbnail foto selalu di-hydrate ulang saat refresh / pindah tab
window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.ksProkerRefreshUI === 'function' && !window.ksProkerRefreshUI._isPk51Wrapped) {
        const origRefresh = window.ksProkerRefreshUI;
        window.ksProkerRefreshUI = function (...args) {
            const res = origRefresh.apply(this, args);
            if (window._ksProkerState?.activeTab === 'bukti') {
                setTimeout(ksPk51HydrateThumbnails, 50);
            } else {
                pk51RevokeThumbUrls();
            }
            return res;
        };
        window.ksProkerRefreshUI._isPk51Wrapped = true;
    }
});