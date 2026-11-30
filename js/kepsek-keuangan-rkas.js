/* =========================================================
   TAHAP 59: RKAS, PERENCANAAN ANGGARAN & REALISASI BUKU KAS (BKU)
   - MODE HIBRIDA: INPUT MANUAL + UNGGAH & BACA EXCEL/WORD/PDF
   - TAUTAN PROGRAM KERJA + TARIK 1-KLIK BELANJA SARPRAS
   - ALUR MAKER-CHECKER (PENGESAHAN & PARAF KUNCI KEPALA SEKOLAH)
   - SIAP REUSE OLEH PORTAL KHUSUS BENDAHARA (TAHAP 60)
   ========================================================= */

window._ksKeu59State = {
    editPagu: false,
    // Filter Sub-Tab 2 (RKAS)
    rkasSearch: '',
    rkasFilterSumber: 'all',
    rkasFilterKomponen: 'all',
    rkasFilterTriwulan: 'all',
    rkasFilterStatus: 'all',
    // Filter Sub-Tab 3 (Realisasi / BKU)
    realSearch: '',
    realFilterSumber: 'all',
    realFilterKomponen: 'all',
    realFilterTriwulan: 'all',
    realFilterStatus: 'all',
    // Pending file uploads
    pendingDocFile: null,
    pendingReceiptFile: null,
    // Konteks aktor aktif (default: Kepala Sekolah; di-override Tahap 60 saat Portal Bendahara aktif)
    actorCtx: null
};

// =========================================================
// 1. HELPER KONTEKS AKTOR (MAKER–CHECKER), TRIWULAN & NOMOR BUKTI
// =========================================================
function keu59GetActorCtx() {
    if (window._ksKeu59State.actorCtx) return window._ksKeu59State.actorCtx;
    const base = window._ksKeuLastCtx;
    if (!base) return null;
    return {
        role: 'Kepala Sekolah', // 'Kepala Sekolah' | 'Bendahara' | 'Tim BOS' | 'Komite'
        actorName: base.sess?.nama || 'Kepala Sekolah',
        schoolId: base.ctx.school.id,
        school: base.ctx.school,
        sess: base.sess,
        ctx: base.ctx,
        modalRootId: 'ks-keu-modal-root',
        refreshFn: () => { if (typeof ksKeuRefreshUI === 'function') ksKeuRefreshUI(); }
    };
}

function keu59CanApprove(role) { return role === 'Kepala Sekolah'; }
function keu59CanWriteData(role) { return role === 'Kepala Sekolah' || role === 'Bendahara'; }
function keu59CanUploadDocs(role) { return role === 'Kepala Sekolah' || role === 'Bendahara' || role === 'Tim BOS'; }

function keu59TodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function keu59TriwulanFromDate(dateStr) {
    const m = parseInt(String(dateStr || '').split('-')[1], 10);
    if (!isFinite(m) || m < 1 || m > 12) return 'TW1';
    if (m <= 3) return 'TW1';
    if (m <= 6) return 'TW2';
    if (m <= 9) return 'TW3';
    return 'TW4';
}

function keu59GenerateNoBukti(realizations, tahun) {
    const prefix = `BKU-${tahun}-`;
    let maxSeq = 0;
    (realizations || []).forEach(r => {
        const nb = String(r.nomorBukti || '');
        if (nb.startsWith(prefix)) {
            const num = parseInt(nb.slice(prefix.length), 10);
            if (isFinite(num) && num > maxSeq) maxSeq = num;
        }
    });
    return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}

function keu59GetModalRoot() {
    const act = keu59GetActorCtx();
    return document.getElementById(act?.modalRootId || 'ks-keu-modal-root');
}

function ksKeu59TutupModal() {
    window._ksKeu59State.pendingDocFile = null;
    window._ksKeu59State.pendingReceiptFile = null;
    const root = keu59GetModalRoot();
    if (root) root.innerHTML = '';
}
window.ksKeu59TutupModal = ksKeu59TutupModal;

function keu59Refresh() {
    const act = keu59GetActorCtx();
    if (act && typeof act.refreshFn === 'function') act.refreshFn();
}

function keu59GetProkerOptions(schoolId) {
    if (typeof ksProkerGetSchoolStore !== 'function') return [];
    const pkStore = ksProkerGetSchoolStore(schoolId);
    return Array.isArray(pkStore?.programs) ? pkStore.programs : [];
}

// =========================================================
// 2. SUB-TAB 2: RKAS & PERENCANAAN ANGGARAN
// =========================================================
function ksKeu59BuildTabRkasHTML(sess, ctx, pack, actorOverride = null) {
    if (actorOverride) window._ksKeu59State.actorCtx = actorOverride;
    else window._ksKeu59State.actorCtx = null;

    const act = keu59GetActorCtx();
    const role = act?.role || 'Kepala Sekolah';
    const isKepsek = keu59CanApprove(role);
    const canWrite = keu59CanWriteData(role);
    const canUpload = keu59CanUploadDocs(role);

    const yr = pack.yr;
    const t = pack.totals;
    const st = window._ksKeu59State;
    const rkasItems = pack.rkasItems || [];
    const realizations = pack.realizations || [];

    // Hitung realisasi per pos RKAS
    const spentByRkas = new Map();
    realizations.forEach(tr => {
        if (!tr.rkasId) return;
        spentByRkas.set(tr.rkasId, (spentByRkas.get(tr.rkasId) || 0) + (Number(tr.jumlah) || 0));
    });

    const q = (st.rkasSearch || '').trim().toLowerCase();
    const filteredRkas = rkasItems.filter(it => {
        if (st.rkasFilterSumber !== 'all' && it.sumberDana !== st.rkasFilterSumber) return false;
        if (st.rkasFilterKomponen !== 'all' && it.komponen !== st.rkasFilterKomponen) return false;
        if (st.rkasFilterTriwulan !== 'all' && it.triwulan !== st.rkasFilterTriwulan) return false;
        if (st.rkasFilterStatus === 'disahkan' && !(it.status === 'disahkan' || it.locked)) return false;
        if (st.rkasFilterStatus === 'menunggu' && (it.status === 'disahkan' || it.locked)) return false;
        if (q) {
            const hay = `${it.namaKegiatan} ${it.programNama || ''} ${it.catatan || ''} ${ksKeuGetKomponenMeta(it.komponen).label}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const filteredTotalPagu = filteredRkas.reduce((a, b) => a + (Number(b.pagu) || 0), 0);
    const selisihPaguRkas = t.totalPaguSumber - t.totalRkasAll;

    // Dokumen RKAS & Perencanaan (Excel, Word, PDF)
    const rkasDocs = (pack.documents || []).filter(d => d.kategori === 'rkas' || d.kategori === 'perencanaan');

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };
    const bendaharaNama = pack.store.access?.bendaharaNama || '( .................................... )';

    // A. KARTU PAGU ANGGARAN PER SUMBER DANA
    const canEditPagu = isKepsek || (role === 'Bendahara' && !yr.paguLocked);
    const paguCardHTML = `
        <section class="ks-pf-card ${st.editPagu ? 'is-editing-card' : ''} no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>💰 1. Perencanaan Pagu Anggaran per Sumber Dana (TA ${keuEsc(pack.activeYear)})</h3>
                        ${st.editPagu
                            ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Edit Pagu</span>`
                            : (yr.paguLocked
                                ? `<span class="ks-pf-lock-badge is-locked">🔒 Disahkan & Terkunci • ${keuEsc(keuFormatWaktu(yr.paguUpdatedAt))}</span>`
                                : `<span class="ks-pf-lock-badge is-empty">📝 Pagu Belum Dikunci</span>`)}
                    </div>
                    <p>Tetapkan plafon penerimaan dana sekolah tahun ini agar alokasi rincian pos RKAS tetap seimbang.</p>
                </div>
                ${!st.editPagu && canEditPagu ? `
                    <button type="button" class="ks-pf-edit-btn" onclick="ksKeu59ToggleEditPagu(true)">
                        ✏️ ${yr.paguLocked ? 'Revisi Pagu' : 'Atur Pagu Dana'}
                    </button>
                ` : ''}
            </div>

            ${st.editPagu ? `
                <form onsubmit="ksKeu59SimpanPagu(event)">
                    <div class="ks-keu59-pagu-form-grid">
                        ${KS_KEU_SUMBER_DANA.map(s => `
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="keu59-pg-${s.code}">${keuEsc(s.label)} (Rp)</label>
                                <input type="number" id="keu59-pg-${s.code}" class="form-control" min="0" step="10000"
                                    value="${keuEsc(yr.paguSumber?.[s.code] || 0)}">
                            </div>
                        `).join('')}
                    </div>
                    <div class="ks-pf-form-actions" style="margin-top:14px;">
                        <button type="button" class="ks-btn-outline" onclick="ksKeu59ToggleEditPagu(false)">Batal</button>
                        <button type="submit" class="ks-btn-primary">
                            ${isKepsek ? '💾 Simpan & Kunci Pagu Anggaran' : '💾 Simpan Draf Pagu'}
                        </button>
                    </div>
                </form>
            ` : `
                <div class="ks-keu59-pagu-cards">
                    ${KS_KEU_SUMBER_DANA.map(s => {
                        const val = Number(yr.paguSumber?.[s.code]) || 0;
                        return `
                            <div class="ks-keu59-pagu-item" style="border-top-color:${s.color};">
                                <small>${keuEsc(s.short)}</small>
                                <strong>${val > 0 ? keuRupiah(val) : 'Rp 0'}</strong>
                            </div>
                        `;
                    }).join('')}
                </div>

                <div class="ks-sp56-table-foot" style="margin-top:11px;">
                    <span>Total Pagu Sumber Dana: <strong>${keuRupiah(t.totalPaguSumber)}</strong></span>
                    <span>Total Alokasi Pos RKAS: <strong>${keuRupiah(t.totalRkasAll)}</strong></span>
                    <span>
                        Sisa Belum Dialokasikan:
                        <strong style="${selisihPaguRkas < 0 ? 'color:#dc2626;' : 'color:#059669;'}">
                            ${keuRupiah(selisihPaguRkas)} ${selisihPaguRkas < 0 ? '(Melebihi Pagu!)' : ''}
                        </strong>
                    </span>
                </div>
            `}
        </section>
    `;

    // B. MATRIKS POS RKAS & PERENCANAAN KEGIATAN
    const rkasTableCardHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📑 2. Rincian Pos RKAS & Perencanaan Kegiatan (${filteredRkas.length} Pos)</h3>
                        ${t.rkasPendingCount > 0
                            ? `<span class="ks-dev-pill">⏳ ${t.rkasPendingCount} Menunggu Pengesahan Kepsek</span>`
                            : `<span class="ks-active-pill">✓ Seluruh Pos RKAS Disahkan</span>`}
                    </div>
                    <p>Input manual rincian kegiatan per Komponen BOSP/8 SNP dan Triwulan, dapat ditautkan ke Program Kerja Sekolah.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    ${canWrite ? `
                        <button type="button" class="ks-btn-primary" onclick="ksKeu59BukaModalRkas('')">
                            + Tambah Pos RKAS
                        </button>
                    ` : ''}
                    ${isKepsek && t.rkasPendingCount > 0 ? `
                        <button type="button" class="btn-sm btn-soft-success" style="padding:7px 12px;" onclick="ksKeu59SahkanSemuaRkas()">
                            ✅ Sahkan Semua (${t.rkasPendingCount})
                        </button>
                    ` : ''}
                    <button type="button" class="ks-btn-outline" onclick="window.print()">
                        🖨️ Cetak Matriks RKAS
                    </button>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:12px;">
                <input type="text" class="form-control ks-gtk-search ks-keu59-rkas-search"
                    placeholder="🔍 Cari uraian kegiatan, komponen BOSP, atau program kerja terkait..."
                    value="${keuEsc(st.rkasSearch)}"
                    oninput="ksKeu59SetFilter('rkasSearch', this.value)">

                <select class="form-control ks-gtk-sel" style="max-width:175px;" onchange="ksKeu59SetFilter('rkasFilterSumber', this.value)">
                    <option value="all" ${st.rkasFilterSumber === 'all' ? 'selected' : ''}>Semua Sumber Dana</option>
                    ${KS_KEU_SUMBER_DANA.map(s => `<option value="${s.code}" ${st.rkasFilterSumber === s.code ? 'selected' : ''}>${keuEsc(s.short)}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksKeu59SetFilter('rkasFilterKomponen', this.value)">
                    <option value="all" ${st.rkasFilterKomponen === 'all' ? 'selected' : ''}>Semua Komponen BOSP</option>
                    ${KS_KEU_KOMPONEN_BOSP.map(k => `<option value="${k.code}" ${st.rkasFilterKomponen === k.code ? 'selected' : ''}>${keuEsc(k.short)}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:140px;" onchange="ksKeu59SetFilter('rkasFilterTriwulan', this.value)">
                    <option value="all" ${st.rkasFilterTriwulan === 'all' ? 'selected' : ''}>Semua TW</option>
                    ${KS_KEU_TRIWULAN.map(tw => `<option value="${tw.code}" ${st.rkasFilterTriwulan === tw.code ? 'selected' : ''}>${tw.short}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:165px;" onchange="ksKeu59SetFilter('rkasFilterStatus', this.value)">
                    <option value="all" ${st.rkasFilterStatus === 'all' ? 'selected' : ''}>Semua Status</option>
                    <option value="disahkan" ${st.rkasFilterStatus === 'disahkan' ? 'selected' : ''}>✅ Disahkan</option>
                    <option value="menunggu" ${st.rkasFilterStatus === 'menunggu' ? 'selected' : ''}>⏳ Menunggu</option>
                </select>
            </div>

            ${filteredRkas.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:26px;">
                    ${rkasItems.length === 0
                        ? 'Belum ada rincian pos RKAS untuk TA ' + keuEsc(pack.activeYear) + '. Klik <strong>+ Tambah Pos RKAS</strong> atau unggah file RKAS (Excel/Word/PDF) pada brankas di bawah.'
                        : 'Tidak ada pos RKAS yang cocok dengan filter pencarian Anda.'}
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:34px;" class="col-center">No</th>
                                <th style="min-width:210px;">Kegiatan, Komponen & Sumber</th>
                                <th style="width:115px;" class="col-center">Volume & Harga</th>
                                <th style="width:128px;" class="col-right">Pagu Pos</th>
                                <th style="width:130px;" class="col-right">Realisasi & Sisa</th>
                                <th style="width:120px;" class="col-center">Status</th>
                                <th style="width:155px;" class="col-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filteredRkas.map((it, idx) => {
                                const sMeta = ksKeuGetSumberMeta(it.sumberDana);
                                const kMeta = ksKeuGetKomponenMeta(it.komponen);
                                const isApproved = Boolean(it.status === 'disahkan' || it.locked);
                                const spent = spentByRkas.get(it.id) || 0;
                                const sisaPos = (Number(it.pagu) || 0) - spent;
                                const isOver = spent > (Number(it.pagu) || 0);
                                const canEditRow = isKepsek || (role === 'Bendahara' && !isApproved);

                                return `
                                    <tr>
                                        <td class="col-center">${idx + 1}</td>
                                        <td>
                                            <strong>${keuEsc(it.namaKegiatan)}</strong>
                                            <div class="siswa-cell-sub">
                                                <span class="ks-group-chip" style="padding:1px 6px;">${keuEsc(sMeta.short)}</span>
                                                <span>• ${keuEsc(kMeta.short)} • ${keuEsc(it.triwulan || 'TW1')}</span>
                                            </div>
                                            ${it.programNama ? `<div class="siswa-cell-sub" style="color:#059669;">🎯 Program: ${keuEsc(it.programNama)}</div>` : ''}
                                            ${it.catatan ? `<div class="siswa-cell-sub">📝 ${keuEsc(it.catatan)}</div>` : ''}
                                        </td>
                                        <td class="col-center">
                                            <strong>${keuEsc(it.volume || 1)} ${keuEsc(it.satuan || 'Paket')}</strong>
                                            <div class="siswa-cell-sub">@ ${keuRupiah(it.hargaSatuan || 0)}</div>
                                        </td>
                                        <td style="text-align:right;">
                                            <strong>${keuRupiah(it.pagu || 0)}</strong>
                                        </td>
                                        <td style="text-align:right;">
                                            <div>${spent > 0 ? keuRupiah(spent) : '<span class="ks-pf-empty-txt">Rp 0</span>'}</div>
                                            <div class="siswa-cell-sub" style="${isOver ? 'color:#dc2626; font-weight:800;' : 'color:#059669;'}">
                                                ${isOver ? `⚠️ Over ${keuShortRp(Math.abs(sisaPos))}` : `Sisa: ${keuShortRp(sisaPos)}`}
                                            </div>
                                        </td>
                                        <td class="col-center">
                                            ${isApproved
                                                ? `<span class="ks-active-pill">🔒 Disahkan</span>`
                                                : `<span class="ks-dev-pill">⏳ Menunggu</span>`}
                                            <div class="siswa-cell-sub" style="margin-top:2px;">Oleh: ${keuEsc(it.createdRole || 'Kepsek')}</div>
                                        </td>
                                        <td class="col-center">
                                            <div style="display:inline-flex; gap:4px; flex-wrap:wrap; justify-content:center;">
                                                ${isKepsek && !isApproved ? `
                                                    <button type="button" class="btn-sm btn-soft-success" title="Sahkan & Kunci Pos RKAS"
                                                        onclick="ksKeu59ToggleSahRkas('${keuEsc(it.id)}', true)">✓ Sahkan</button>
                                                ` : ''}
                                                ${isKepsek && isApproved ? `
                                                    <button type="button" class="btn-sm btn-soft-neutral" title="Buka Kunci untuk Revisi"
                                                        onclick="ksKeu59ToggleSahRkas('${keuEsc(it.id)}', false)">🔓</button>
                                                ` : ''}
                                                ${canEditRow ? `
                                                    <button type="button" class="btn-sm btn-soft-primary" title="Edit Pos"
                                                        onclick="ksKeu59BukaModalRkas('${keuEsc(it.id)}')">✏️</button>
                                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Pos"
                                                        onclick="ksKeu59HapusRkas('${keuEsc(it.id)}')">🗑️</button>
                                                ` : `<span class="siswa-cell-sub">Terkunci</span>`}
                                            </div>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>

                <div class="ks-sp56-table-foot">
                    <span>Menampilkan <strong>${filteredRkas.length} pos kegiatan RKAS</strong></span>
                    <span>Total Pagu Ditampilkan: <strong>${keuRupiah(filteredTotalPagu)}</strong></span>
                </div>
            `}
        </section>
    `;

    // C. BRANKAS FILE RKAS & PERENCANAAN (EXCEL, WORD, PDF)
    const rkasDocsCardHTML = keu59BuildDocVaultSectionHTML(
        '📂 3. Berkas RKAS & Perencanaan Anggaran (Excel / Word / PDF)',
        'Unggah file RKAS ekspor ARKAS (.xlsx/.xls), rancangan perencanaan (.docx), atau lembar RKAS bertanda tangan (.pdf). Semua file dapat langsung dibaca di layar.',
        rkasDocs,
        ['rkas', 'perencanaan'],
        canUpload,
        isKepsek
    );

    // D. LEMBAR CETAK MATRIKS RKAS (HEMAT TINTA)
    const printHTML = `
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>RENCANA KEGIATAN DAN ANGGARAN SEKOLAH (RKAS)</h1>
            <h2>${keuEsc(ctx.school.nama)} (NPSN: ${keuEsc(ctx.school.npsn)})</h2>
            <p>
                Tahun Anggaran ${keuEsc(pack.activeYear)} • Total Pagu Sumber Dana: ${keuRupiah(t.totalPaguSumber)} • Total Alokasi RKAS: ${keuRupiah(filteredTotalPagu)} •
                Dicetak: ${keuEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}
            </p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th>Uraian Kegiatan & Komponen</th>
                        <th style="width:80px;">Sumber</th>
                        <th style="width:48px;" class="col-center">TW</th>
                        <th style="width:76px;" class="col-center">Vol</th>
                        <th style="width:92px;" class="col-right">Harga Satuan</th>
                        <th style="width:102px;" class="col-right">Jumlah Pagu</th>
                        <th style="width:72px;" class="col-center">Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${filteredRkas.length === 0 ? `
                        <tr><td colspan="8" class="col-center">Belum ada rincian pos RKAS.</td></tr>
                    ` : filteredRkas.map((it, i) => `
                        <tr>
                            <td class="col-center">${i + 1}</td>
                            <td>
                                <strong>${keuEsc(it.namaKegiatan)}</strong><br>
                                <small>${keuEsc(ksKeuGetKomponenMeta(it.komponen).label)}</small>
                            </td>
                            <td><small>${keuEsc(ksKeuGetSumberMeta(it.sumberDana).short)}</small></td>
                            <td class="col-center">${keuEsc(it.triwulan || 'TW1')}</td>
                            <td class="col-center">${keuEsc(it.volume || 1)} ${keuEsc(it.satuan || '')}</td>
                            <td style="text-align:right;">${keuRupiah(it.hargaSatuan || 0)}</td>
                            <td style="text-align:right;"><strong>${keuRupiah(it.pagu || 0)}</strong></td>
                            <td class="col-center">${(it.status === 'disahkan' || it.locked) ? 'Disahkan' : 'Draf'}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="ks-sup47-print-dual-sign" style="display:flex; margin-top:26px;">
                <div>
                    <p>Disusun oleh,<br>Bendahara Sekolah</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${keuEsc(bendaharaNama)}</strong>
                </div>
                <div>
                    <p>Disahkan oleh,<br>Kepala ${keuEsc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${keuEsc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;

    return paguCardHTML + rkasTableCardHTML + rkasDocsCardHTML + printHTML;
}
window.ksKeu59BuildTabRkasHTML = ksKeu59BuildTabRkasHTML;

// =========================================================
// 3. SUB-TAB 3: REALISASI ANGGARAN & BUKU KAS UMUM (BKU)
// =========================================================
function ksKeu59BuildTabRealisasiHTML(sess, ctx, pack, actorOverride = null) {
    if (actorOverride) window._ksKeu59State.actorCtx = actorOverride;
    else window._ksKeu59State.actorCtx = null;

    const act = keu59GetActorCtx();
    const role = act?.role || 'Kepala Sekolah';
    const isKepsek = keu59CanApprove(role);
    const canWrite = keu59CanWriteData(role);
    const canUpload = keu59CanUploadDocs(role);

    const t = pack.totals;
    const st = window._ksKeu59State;
    const realizations = pack.realizations || [];
    const rkasMap = new Map((pack.rkasItems || []).map(r => [r.id, r]));

    const q = (st.realSearch || '').trim().toLowerCase();
    const filteredReal = realizations.filter(tr => {
        if (st.realFilterSumber !== 'all' && tr.sumberDana !== st.realFilterSumber) return false;
        if (st.realFilterKomponen !== 'all' && tr.komponen !== st.realFilterKomponen) return false;
        if (st.realFilterTriwulan !== 'all' && tr.triwulan !== st.realFilterTriwulan) return false;
        if (st.realFilterStatus === 'terverifikasi' && !(tr.status === 'terverifikasi' || tr.locked)) return false;
        if (st.realFilterStatus === 'menunggu' && (tr.status === 'terverifikasi' || tr.locked)) return false;
        if (st.realFilterStatus === 'no_spj' && tr.file?.fileId) return false;
        if (q) {
            const hay = `${tr.nomorBukti} ${tr.uraian} ${tr.penerima || ''} ${tr.catatan || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const filteredTotalReal = filteredReal.reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
    const realDocs = (pack.documents || []).filter(d => d.kategori === 'realisasi');

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };
    const bendaharaNama = pack.store.access?.bendaharaNama || '( .................................... )';

    // A. PANEL TARIK 1-KLIK BELANJA SARPRAS (JIKA ADA)
    const radarHTML = (pack.sarprasRadar.length > 0 && canWrite) ? `
        <section class="ks-pf-card no-print" style="margin-bottom:16px; border-color:#7dd3fc; background:linear-gradient(135deg,#f0f9ff 0%,#ffffff 100%);">
            <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📡 Tarik 1-Klik Belanja dari Modul Sarana & Prasarana (${pack.sarprasRadar.length})</h3>
                        <span class="ks-pf-lock-badge is-locked">Total ${keuRupiah(pack.sarprasRadarTotal)}</span>
                    </div>
                    <p>Pengadaan dan pemeliharaan fasilitas yang sudah tercatat di Sarpras dapat langsung ditarik menjadi transaksi realisasi kas tanpa mengetik ulang.</p>
                </div>
            </div>
            <div class="ks-keu59-radar-chips">
                ${pack.sarprasRadar.slice(0, 6).map(item => `
                    <div class="ks-keu59-radar-item">
                        <div style="flex:1; min-width:190px;">
                            <span class="ks-group-chip" style="margin-bottom:2px; display:inline-block;">${keuEsc(item.jenis)}</span>
                            <strong style="display:block; font-size:0.84rem; color:#0f172a;">${keuEsc(item.judul)}</strong>
                            <div class="siswa-cell-sub">${keuEsc(keuFormatTanggal(item.tanggal))} • ${keuEsc(item.sumberLabel)} • <strong>${keuRupiah(item.jumlah)}</strong></div>
                        </div>
                        <button type="button" class="ks-btn-primary" style="padding:6px 12px; font-size:0.78rem; white-space:nowrap;"
                            onclick="ksKeu59TarikDariSarpras('${keuEsc(item.key)}')">
                            📥 Tarik ke Realisasi Kas
                        </button>
                    </div>
                `).join('')}
            </div>
        </section>
    ` : '';

    // B. TABEL BUKU KAS UMUM (BKU) & TRANSAKSI REALISASI
    const bkuCardHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>💳 1. Realisasi Anggaran & Buku Kas Umum (BKU) — TA ${keuEsc(pack.activeYear)}</h3>
                        ${t.pendingTransCount > 0
                            ? `<span class="ks-dev-pill">⏳ ${t.pendingTransCount} Menunggu Paraf Kepsek</span>`
                            : `<span class="ks-active-pill">✓ Seluruh Transaksi Terverifikasi</span>`}
                    </div>
                    <p>Catat pengeluaran harian lengkap dengan bukti kwitansi/nota. Transaksi tanpa nota otomatis ditandai oleh <em>No-Receipt Guard</em>.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    ${canWrite ? `
                        <button type="button" class="ks-btn-primary" onclick="ksKeu59BukaModalRealisasi('')">
                            + Catat Transaksi Realisasi
                        </button>
                    ` : ''}
                    ${isKepsek && t.pendingTransCount > 0 ? `
                        <button type="button" class="btn-sm btn-soft-success" style="padding:7px 12px;" onclick="ksKeu59VerifikasiSemuaRealisasi()">
                            ✅ Paraf Semua (${t.pendingTransCount})
                        </button>
                    ` : ''}
                    <button type="button" class="ks-btn-outline" onclick="window.print()">
                        🖨️ Cetak BKU / Realisasi
                    </button>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:12px;">
                <input type="text" class="form-control ks-gtk-search ks-keu59-real-search"
                    placeholder="🔍 Cari nomor bukti, uraian belanja, penerima/toko, atau catatan..."
                    value="${keuEsc(st.realSearch)}"
                    oninput="ksKeu59SetFilter('realSearch', this.value)">

                <select class="form-control ks-gtk-sel" style="max-width:170px;" onchange="ksKeu59SetFilter('realFilterSumber', this.value)">
                    <option value="all" ${st.realFilterSumber === 'all' ? 'selected' : ''}>Semua Sumber Dana</option>
                    ${KS_KEU_SUMBER_DANA.map(s => `<option value="${s.code}" ${st.realFilterSumber === s.code ? 'selected' : ''}>${keuEsc(s.short)}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksKeu59SetFilter('realFilterKomponen', this.value)">
                    <option value="all" ${st.realFilterKomponen === 'all' ? 'selected' : ''}>Semua Komponen</option>
                    ${KS_KEU_KOMPONEN_BOSP.map(k => `<option value="${k.code}" ${st.realFilterKomponen === k.code ? 'selected' : ''}>${keuEsc(k.short)}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:135px;" onchange="ksKeu59SetFilter('realFilterTriwulan', this.value)">
                    <option value="all" ${st.realFilterTriwulan === 'all' ? 'selected' : ''}>Semua TW</option>
                    ${KS_KEU_TRIWULAN.map(tw => `<option value="${tw.code}" ${st.realFilterTriwulan === tw.code ? 'selected' : ''}>${tw.short}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:175px;" onchange="ksKeu59SetFilter('realFilterStatus', this.value)">
                    <option value="all" ${st.realFilterStatus === 'all' ? 'selected' : ''}>Semua Status</option>
                    <option value="terverifikasi" ${st.realFilterStatus === 'terverifikasi' ? 'selected' : ''}>✅ Terverifikasi</option>
                    <option value="menunggu" ${st.realFilterStatus === 'menunggu' ? 'selected' : ''}>⏳ Menunggu Paraf</option>
                    <option value="no_spj" ${st.realFilterStatus === 'no_spj' ? 'selected' : ''}>⚠️ Tanpa Bukti SPJ (${t.noReceiptCount})</option>
                </select>
            </div>

            ${filteredReal.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:26px;">
                    ${realizations.length === 0
                        ? 'Belum ada transaksi realisasi anggaran untuk TA ' + keuEsc(pack.activeYear) + '. Klik <strong>+ Catat Transaksi Realisasi</strong>, tarik belanja dari Sarpras, atau unggah file BKU Excel/Word/PDF di bawah.'
                        : 'Tidak ada transaksi realisasi yang cocok dengan filter pencarian Anda.'}
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:118px;">Tanggal & No. Bukti</th>
                                <th style="min-width:215px;">Uraian Transaksi & Penerima</th>
                                <th style="width:130px;">Sumber & Komponen</th>
                                <th style="width:128px;" class="col-right">Nominal (Rp)</th>
                                <th style="width:120px;" class="col-center">Bukti SPJ</th>
                                <th style="width:115px;" class="col-center">Verifikasi</th>
                                <th style="width:150px;" class="col-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filteredReal.map(tr => {
                                const sMeta = ksKeuGetSumberMeta(tr.sumberDana);
                                const kMeta = ksKeuGetKomponenMeta(tr.komponen);
                                const linkedRkas = tr.rkasId ? rkasMap.get(tr.rkasId) : null;
                                const isVerified = Boolean(tr.status === 'terverifikasi' || tr.locked);
                                const canEditRow = isKepsek || (role === 'Bendahara' && !isVerified);

                                return `
                                    <tr>
                                        <td>
                                            <code class="ks-sp56-code-badge">${keuEsc(tr.nomorBukti || '-')}</code>
                                            <div class="siswa-cell-sub">${keuEsc(keuFormatTanggal(tr.tanggal))} • ${keuEsc(tr.triwulan || 'TW1')}</div>
                                        </td>
                                        <td>
                                            <strong>${keuEsc(tr.uraian)}</strong>
                                            <div class="siswa-cell-sub">
                                                ${tr.penerima ? `Penerima: <strong>${keuEsc(tr.penerima)}</strong>` : ''}
                                                ${tr.fromSarprasKey ? ` • <span style="color:#0284c7; font-weight:700;">📡 Dari Sarpras</span>` : ''}
                                            </div>
                                            ${linkedRkas ? `<div class="siswa-cell-sub" style="color:#059669;">📑 Pos RKAS: ${keuEsc(linkedRkas.namaKegiatan)}</div>` : ''}
                                            ${tr.catatan ? `<div class="siswa-cell-sub">📝 ${keuEsc(tr.catatan)}</div>` : ''}
                                        </td>
                                        <td>
                                            <span class="ks-group-chip" style="display:inline-block; margin-bottom:2px;">${keuEsc(sMeta.short)}</span>
                                            <div class="siswa-cell-sub">${keuEsc(kMeta.short)}</div>
                                        </td>
                                        <td style="text-align:right;">
                                            <strong>${keuRupiah(tr.jumlah || 0)}</strong>
                                        </td>
                                        <td class="col-center">
                                            ${tr.file?.fileId ? `
                                                <button type="button" class="btn-sm btn-soft-primary"
                                                    onclick="EduDocViewer.openModal('${keuEsc(tr.file.fileId)}', '${keuEsc(tr.nomorBukti)} — ${keuEsc(tr.uraian)}')">
                                                    👁️ Lihat Bukti
                                                </button>
                                            ` : `
                                                <span class="ks-sp55-alert-chip">⚠️ Belum Ada SPJ</span>
                                            `}
                                        </td>
                                        <td class="col-center">
                                            ${isVerified
                                                ? `<span class="ks-active-pill">🔒 Paraf OK</span>`
                                                : `<span class="ks-dev-pill">⏳ Menunggu</span>`}
                                            <div class="siswa-cell-sub" style="margin-top:2px;">${keuEsc(tr.createdRole || 'Kepsek')}</div>
                                        </td>
                                        <td class="col-center">
                                            <div style="display:inline-flex; gap:4px; flex-wrap:wrap; justify-content:center;">
                                                ${isKepsek && !isVerified ? `
                                                    <button type="button" class="btn-sm btn-soft-success" title="Paraf Verifikasi & Kunci"
                                                        onclick="ksKeu59ToggleVerifRealisasi('${keuEsc(tr.id)}', true)">✓ Paraf</button>
                                                ` : ''}
                                                ${isKepsek && isVerified ? `
                                                    <button type="button" class="btn-sm btn-soft-neutral" title="Buka Kunci Transaksi"
                                                        onclick="ksKeu59ToggleVerifRealisasi('${keuEsc(tr.id)}', false)">🔓</button>
                                                ` : ''}
                                                ${canEditRow ? `
                                                    <button type="button" class="btn-sm btn-soft-primary" title="Edit Transaksi"
                                                        onclick="ksKeu59BukaModalRealisasi('${keuEsc(tr.id)}')">✏️</button>
                                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Transaksi"
                                                        onclick="ksKeu59HapusRealisasi('${keuEsc(tr.id)}')">🗑️</button>
                                                ` : `<span class="siswa-cell-sub">Terkunci</span>`}
                                            </div>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>

                <div class="ks-sp56-table-foot">
                    <span>Menampilkan <strong>${filteredReal.length} transaksi realisasi</strong></span>
                    <span>Total Realisasi Ditampilkan: <strong>${keuRupiah(filteredTotalReal)}</strong> • Sisa Saldo TA ${keuEsc(pack.activeYear)}: <strong style="${t.sisaSaldo < 0 ? 'color:#dc2626;' : 'color:#059669;'}">${keuRupiah(t.sisaSaldo)}</strong></span>
                </div>
            `}
        </section>
    `;

    // C. BRANKAS FILE REALISASI / BKU (EXCEL, WORD, PDF)
    const realDocsCardHTML = keu59BuildDocVaultSectionHTML(
        '📂 2. Berkas Realisasi & Buku Kas Umum (Excel / Word / PDF)',
        'Unggah file BKU ekspor ARKAS (.xlsx/.xls), register kwitansi (.docx), atau laporan realisasi bulanan/triwulan (.pdf) untuk dibaca langsung di layar.',
        realDocs,
        ['realisasi'],
        canUpload,
        isKepsek
    );

    // D. LEMBAR CETAK BUKU KAS UMUM (BKU) HEMAT TINTA
    const printHTML = `
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>BUKU KAS UMUM (BKU) & REALISASI ANGGARAN SEKOLAH</h1>
            <h2>${keuEsc(ctx.school.nama)} (NPSN: ${keuEsc(ctx.school.npsn)})</h2>
            <p>
                Tahun Anggaran ${keuEsc(pack.activeYear)} • Pagu: ${keuRupiah(t.paguAcuan)} • Total Realisasi Ditampilkan: ${keuRupiah(filteredTotalReal)} • Sisa Saldo: ${keuRupiah(t.sisaSaldo)} •
                Dicetak: ${keuEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}
            </p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th style="width:76px;">Tanggal</th>
                        <th style="width:94px;">No. Bukti</th>
                        <th>Uraian Pengeluaran & Penerima</th>
                        <th style="width:90px;">Sumber / TW</th>
                        <th style="width:105px;" class="col-right">Nominal (Rp)</th>
                        <th style="width:65px;" class="col-center">SPJ</th>
                    </tr>
                </thead>
                <tbody>
                    ${filteredReal.length === 0 ? `
                        <tr><td colspan="7" class="col-center">Belum ada transaksi realisasi tercatat.</td></tr>
                    ` : filteredReal.map((tr, i) => `
                        <tr>
                            <td class="col-center">${i + 1}</td>
                            <td>${keuEsc(keuFormatTanggal(tr.tanggal))}</td>
                            <td><strong>${keuEsc(tr.nomorBukti || '-')}</strong></td>
                            <td>
                                <strong>${keuEsc(tr.uraian)}</strong>
                                ${tr.penerima ? `<br><small>Penerima: ${keuEsc(tr.penerima)}</small>` : ''}
                            </td>
                            <td><small>${keuEsc(ksKeuGetSumberMeta(tr.sumberDana).short)} • ${keuEsc(tr.triwulan || 'TW1')}</small></td>
                            <td style="text-align:right;"><strong>${keuRupiah(tr.jumlah || 0)}</strong></td>
                            <td class="col-center">${tr.file?.fileId ? 'Ada' : 'Belum'}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="ks-sup47-print-dual-sign" style="display:flex; margin-top:26px;">
                <div>
                    <p>Bendahara Sekolah,</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${keuEsc(bendaharaNama)}</strong>
                </div>
                <div>
                    <p>Mengetahui & Menyetujui,<br>Kepala ${keuEsc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${keuEsc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;

    return radarHTML + bkuCardHTML + realDocsCardHTML + printHTML;
}
window.ksKeu59BuildTabRealisasiHTML = ksKeu59BuildTabRealisasiHTML;

// =========================================================
// 4. KOMPONEN REUSABLE: BRANKAS BERKAS EXCEL / WORD / PDF
// =========================================================
function keu59BuildDocVaultSectionHTML(title, desc, docsList, allowedCategories, canUpload, canDelete) {
    const catParam = allowedCategories.join(',');
    const catLabels = {
        rkas: 'RKAS Resmi',
        perencanaan: 'Perencanaan Anggaran',
        realisasi: 'Realisasi / BKU',
        laporan: 'Laporan Penggunaan Dana',
        rekap: 'Rekapitulasi Anggaran'
    };

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>${title}</h3>
                        <span class="ks-pf-lock-badge is-locked">${docsList.length} Berkas</span>
                    </div>
                    <p>${desc}</p>
                </div>
                ${canUpload ? `
                    <button type="button" class="ks-btn-primary" onclick="ksKeu59BukaModalUploadDokumen('${keuEsc(catParam)}')">
                        ⬆️ Unggah Excel / Word / PDF
                    </button>
                ` : ''}
            </div>

            ${docsList.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:20px;">
                    Belum ada berkas Excel, Word, atau PDF yang diunggah pada bagian ini.
                </div>
            ` : `
                <div class="ks-sup46-file-grid">
                    ${docsList.map(d => {
                        const ico = typeof EduFileVault !== 'undefined' ? EduFileVault.getFileIcon(d.file?.ext) : '📄';
                        const sz = typeof EduFileVault !== 'undefined' ? EduFileVault.formatSize(d.file?.size) : '';
                        return `
                            <article class="ks-sup46-file-item">
                                <div class="ks-sup46-fi-top">
                                    <span class="ks-sup46-fi-ico">${ico}</span>
                                    <div style="flex:1; min-width:0;">
                                        <span class="ks-group-chip" style="margin-bottom:3px; display:inline-block;">${keuEsc(catLabels[d.kategori] || d.kategori)}</span>
                                        <strong class="ks-sup46-fi-title">${keuEsc(d.judul)}</strong>
                                        <div class="siswa-cell-sub">${keuEsc(d.file?.name || '')} • ${(d.file?.ext || '').toUpperCase()} (${keuEsc(sz)})</div>
                                        <div class="siswa-cell-sub">${d.periode ? keuEsc(d.periode) + ' • ' : ''}Oleh ${keuEsc(d.uploadedBy || 'Kepsek')} (${keuEsc(d.uploadedRole || '')})</div>
                                        ${d.keterangan ? `<div class="siswa-cell-sub" style="color:#334155; margin-top:2px;">📝 ${keuEsc(d.keterangan)}</div>` : ''}
                                    </div>
                                </div>
                                <div class="ks-sup46-fi-acts">
                                    <button type="button" class="btn-sm btn-soft-primary"
                                        onclick="EduDocViewer.openModal('${keuEsc(d.file?.fileId || '')}', '${keuEsc(d.judul)}')">
                                        👁️ Baca File
                                    </button>
                                    <button type="button" class="btn-sm btn-soft-neutral"
                                        onclick="EduFileVault.downloadFile('${keuEsc(d.file?.fileId || '')}', '${keuEsc(d.file?.name || '')}')">
                                        ⬇️ Unduh
                                    </button>
                                    ${canDelete ? `
                                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Berkas"
                                            onclick="ksKeu59HapusDokumen('${keuEsc(d.id)}')">
                                            🗑️
                                        </button>
                                    ` : ''}
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>
    `;
}
window.keu59BuildDocVaultSectionHTML = keu59BuildDocVaultSectionHTML;

// =========================================================
// 5. AKSI PAGU SUMBER DANA & MODAL POS RKAS
// =========================================================
function ksKeu59ToggleEditPagu(flag) {
    window._ksKeu59State.editPagu = Boolean(flag);
    keu59Refresh();
}

function ksKeu59SimpanPagu(event) {
    event.preventDefault();
    const act = keu59GetActorCtx();
    if (!act) return;
    const isKepsek = keu59CanApprove(act.role);
    const store = ksKeuGetSchoolStore(act.schoolId);
    const yr = store.years[store.activeYear];
    if (!isKepsek && yr.paguLocked) {
        if (typeof showToast === 'function') showToast('🔒 Pagu sudah dikunci Kepala Sekolah.', 'warning');
        return;
    }

    let total = 0;
    KS_KEU_SUMBER_DANA.forEach(s => {
        const val = Math.max(0, Number(document.getElementById(`keu59-pg-${s.code}`)?.value || 0));
        yr.paguSumber[s.code] = val;
        total += val;
    });

    yr.paguLocked = isKepsek ? true : yr.paguLocked;
    yr.paguUpdatedAt = new Date().toISOString();
    ksKeuSaveSchoolStore(act.schoolId, store);

    ksKeuLogAudit(act.schoolId, act.actorName, act.role, isKepsek ? 'Sahkan Pagu Sumber Dana' : 'Simpan Draf Pagu', `TA ${store.activeYear} • Total Pagu ${keuRupiah(total)}`);
    window._ksKeu59State.editPagu = false;
    if (typeof showToast === 'function') showToast(`✅ Pagu TA ${store.activeYear} (${keuRupiah(total)}) berhasil disimpan.`, 'success');
    keu59Refresh();
}

function ksKeu59CalcRkasModalTotal() {
    const vol = Math.max(1, Number(document.getElementById('keu59-rk-vol')?.value || 1));
    const hrg = Math.max(0, Number(document.getElementById('keu59-rk-hrg')?.value || 0));
    const el = document.getElementById('keu59-rk-total-bar');
    if (el) el.innerHTML = `<span>💰 Total Pagu Pos Kegiatan: <strong>${keuRupiah(vol * hrg)}</strong></span>`;
}

function ksKeu59BukaModalRkas(editId = '') {
    const act = keu59GetActorCtx();
    if (!act || !keu59CanWriteData(act.role)) return;
    const isKepsek = keu59CanApprove(act.role);

    const store = ksKeuGetSchoolStore(act.schoolId);
    const yr = store.years[store.activeYear];
    const cur = editId ? (yr.rkasItems || []).find(x => x.id === editId) : null;
    if (cur && !isKepsek && (cur.status === 'disahkan' || cur.locked)) {
        if (typeof showToast === 'function') showToast('🔒 Pos RKAS yang sudah disahkan Kepala Sekolah tidak dapat diubah Bendahara.', 'warning');
        return;
    }

    const prokerList = keu59GetProkerOptions(act.schoolId);
    const root = keu59GetModalRoot();
    if (!root) return;

    const initVol = cur?.volume || 1;
    const initHrg = cur?.hargaSatuan || 0;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksKeu59TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 630px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">RKAS & PERENCANAAN • TA ${keuEsc(store.activeYear)}</span>
                        <h3>${cur ? '✏️ Edit Pos Kegiatan RKAS' : '📑 Tambah Pos Kegiatan RKAS Baru'}</h3>
                        <p>${isKepsek ? 'Anda masuk sebagai Kepala Sekolah (dapat langsung mengesahkan & mengunci).' : 'Draf Bendahara akan berstatus Menunggu Pengesahan Kepala Sekolah.'}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksKeu59TutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksKeu59SimpanRkas(event, '${keuEsc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="keu59-rk-sumber">Sumber Dana *</label>
                                <select id="keu59-rk-sumber" class="form-control" required>
                                    ${KS_KEU_SUMBER_DANA.map(s => `<option value="${s.code}" ${(cur?.sumberDana || 'BOS_REG') === s.code ? 'selected' : ''}>${keuEsc(s.label)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="keu59-rk-tw">Jadwal Triwulan *</label>
                                <select id="keu59-rk-tw" class="form-control" required>
                                    ${KS_KEU_TRIWULAN.map(tw => `<option value="${tw.code}" ${(cur?.triwulan || 'TW1') === tw.code ? 'selected' : ''}>${keuEsc(tw.label)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="keu59-rk-komp">Komponen BOSP / 8 SNP *</label>
                                <select id="keu59-rk-komp" class="form-control" required>
                                    ${KS_KEU_KOMPONEN_BOSP.map(k => `<option value="${k.code}" ${(cur?.komponen || 'PEMB') === k.code ? 'selected' : ''}>${keuEsc(k.short)} — ${keuEsc(k.label)}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="keu59-rk-nama">Uraian Kegiatan / Rincian Belanja RKAS *</label>
                            <input type="text" id="keu59-rk-nama" class="form-control" required autofocus
                                placeholder="Contoh: Pengadaan Buku Teks & Pengayaan Fase A–C / Belanja ATK Asesmen"
                                value="${keuEsc(cur?.namaKegiatan || '')}">
                        </div>

                        ${prokerList.length > 0 ? `
                            <div class="form-group">
                                <label for="keu59-rk-prog">Tautkan ke Program Kerja Kepala Sekolah (Opsional)</label>
                                <select id="keu59-rk-prog" class="form-control">
                                    <option value="">-- Tanpa Tautan Program Kerja --</option>
                                    ${prokerList.map(p => `<option value="${keuEsc(p.id)}" data-nama="${keuEsc(p.nama)}" ${cur?.programId === p.id ? 'selected' : ''}>${p.isPrioritas ? '⭐ ' : ''}${keuEsc(p.nama)}</option>`).join('')}
                                </select>
                            </div>
                        ` : ''}

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="keu59-rk-vol">Volume *</label>
                                <input type="number" id="keu59-rk-vol" class="form-control" min="1" step="1"
                                    value="${keuEsc(initVol)}" oninput="ksKeu59CalcRkasModalTotal()" required>
                            </div>
                            <div class="form-group">
                                <label for="keu59-rk-sat">Satuan</label>
                                <input type="text" id="keu59-rk-sat" class="form-control" placeholder="Paket / Unit / Rim / Bulan" value="${keuEsc(cur?.satuan || 'Paket')}">
                            </div>
                            <div class="form-group">
                                <label for="keu59-rk-hrg">Harga Satuan (Rp) *</label>
                                <input type="number" id="keu59-rk-hrg" class="form-control" min="0" step="1000"
                                    value="${keuEsc(initHrg)}" oninput="ksKeu59CalcRkasModalTotal()" required>
                            </div>
                        </div>

                        <div id="keu59-rk-total-bar" class="ks-pf-sj-meta" style="margin-bottom:12px;">
                            <span>💰 Total Pagu Pos Kegiatan: <strong>${keuRupiah(initVol * initHrg)}</strong></span>
                        </div>

                        <div class="form-group">
                            <label for="keu59-rk-cat">Catatan / Kode Rekening (Opsional)</label>
                            <input type="text" id="keu59-rk-cat" class="form-control" placeholder="Contoh: Kode ARKAS 05.05.01" value="${keuEsc(cur?.catatan || '')}">
                        </div>

                        ${isKepsek ? `
                            <div class="form-group" style="margin-bottom:0;">
                                <label class="ks-pk49-prio-check" style="background:#f0fdf4; border-color:#86efac; color:#166534;">
                                    <input type="checkbox" id="keu59-rk-approve" ${(!cur || cur.status === 'disahkan' || cur.locked) ? 'checked' : ''}>
                                    <span>🔒 Langsung Sahkan & Kunci Pos RKAS ini (Otoritas Kepala Sekolah)</span>
                                </label>
                            </div>
                        ` : ''}
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksKeu59TutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 ${isKepsek ? 'Simpan Pos RKAS' : 'Simpan Draf RKAS'}</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}
window.ksKeu59BukaModalRkas = ksKeu59BukaModalRkas;

function ksKeu59SimpanRkas(event, editId) {
    event.preventDefault();
    const act = keu59GetActorCtx();
    if (!act || !keu59CanWriteData(act.role)) return;
    const isKepsek = keu59CanApprove(act.role);

    const store = ksKeuGetSchoolStore(act.schoolId);
    const yr = store.years[store.activeYear];
    const idx = editId ? yr.rkasItems.findIndex(x => x.id === editId) : -1;
    const existing = idx !== -1 ? yr.rkasItems[idx] : null;

    if (existing && !isKepsek && (existing.status === 'disahkan' || existing.locked)) {
        if (typeof showToast === 'function') showToast('🔒 Pos RKAS sudah terkunci.', 'warning');
        return;
    }

    const vol = Math.max(1, Number(document.getElementById('keu59-rk-vol')?.value || 1));
    const hrg = Math.max(0, Number(document.getElementById('keu59-rk-hrg')?.value || 0));
    const pagu = vol * hrg;

    const progSel = document.getElementById('keu59-rk-prog');
    const progId = progSel?.value || '';
    const progNama = progId ? (progSel?.options[progSel.selectedIndex]?.dataset?.nama || '') : '';

    const approveNow = isKepsek && Boolean(document.getElementById('keu59-rk-approve')?.checked);
    const nowIso = new Date().toISOString();

    const payload = {
        id:           existing?.id || ('rkas_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
        sumberDana:   document.getElementById('keu59-rk-sumber')?.value || 'BOS_REG',
        triwulan:     document.getElementById('keu59-rk-tw')?.value || 'TW1',
        komponen:     document.getElementById('keu59-rk-komp')?.value || 'PEMB',
        namaKegiatan: (document.getElementById('keu59-rk-nama')?.value || '').trim(),
        programId:    progId,
        programNama:  progNama,
        volume:       vol,
        satuan:       (document.getElementById('keu59-rk-sat')?.value || 'Paket').trim(),
        hargaSatuan:  hrg,
        pagu,
        catatan:      (document.getElementById('keu59-rk-cat')?.value || '').trim(),
        status:       approveNow ? 'disahkan' : 'menunggu',
        locked:       approveNow,
        createdBy:    existing?.createdBy || act.actorName,
        createdRole:  existing?.createdRole || act.role,
        approvedBy:   approveNow ? act.actorName : '',
        approvedAt:   approveNow ? nowIso : '',
        updatedAt:    nowIso
    };

    if (idx !== -1) yr.rkasItems[idx] = payload;
    else yr.rkasItems.unshift(payload);

    ksKeuSaveSchoolStore(act.schoolId, store);
    ksKeuLogAudit(act.schoolId, act.actorName, act.role, idx !== -1 ? 'Edit Pos RKAS' : 'Tambah Pos RKAS', `${payload.namaKegiatan} (${keuRupiah(pagu)}) — ${payload.status}`);
    ksKeu59TutupModal();
    if (typeof showToast === 'function') {
        showToast(approveNow ? `🔒 Pos RKAS "${payload.namaKegiatan}" disimpan & disahkan.` : `📝 Draf RKAS "${payload.namaKegiatan}" disimpan (menunggu pengesahan Kepsek).`, 'success');
    }
    keu59Refresh();
}

function ksKeu59ToggleSahRkas(rkasId, approveFlag) {
    const act = keu59GetActorCtx();
    if (!act || !keu59CanApprove(act.role)) {
        if (typeof showToast === 'function') showToast('🔒 Hanya Kepala Sekolah yang berwenang mengesahkan atau membuka kunci RKAS.', 'error');
        return;
    }
    const store = ksKeuGetSchoolStore(act.schoolId);
    const yr = store.years[store.activeYear];
    const item = (yr.rkasItems || []).find(x => x.id === rkasId);
    if (!item) return;

    const nowIso = new Date().toISOString();
    item.status = approveFlag ? 'disahkan' : 'menunggu';
    item.locked = Boolean(approveFlag);
    item.approvedBy = approveFlag ? act.actorName : '';
    item.approvedAt = approveFlag ? nowIso : '';
    item.updatedAt = nowIso;

    ksKeuSaveSchoolStore(act.schoolId, store);
    ksKeuLogAudit(act.schoolId, act.actorName, act.role, approveFlag ? 'Sahkan & Kunci RKAS' : 'Buka Kunci RKAS', `${item.namaKegiatan} (${keuRupiah(item.pagu)})`);
    if (typeof showToast === 'function') showToast(approveFlag ? `🔒 Pos RKAS "${item.namaKegiatan}" disahkan.` : `🔓 Kunci RKAS "${item.namaKegiatan}" dibuka.`, 'success');
    keu59Refresh();
}

function ksKeu59SahkanSemuaRkas() {
    const act = keu59GetActorCtx();
    if (!act || !keu59CanApprove(act.role)) return;
    if (!confirm('Sahkan dan kunci seluruh pos RKAS yang masih berstatus Menunggu?')) return;

    const store = ksKeuGetSchoolStore(act.schoolId);
    const yr = store.years[store.activeYear];
    const nowIso = new Date().toISOString();
    let cnt = 0;
    (yr.rkasItems || []).forEach(it => {
        if (it.status !== 'disahkan' && !it.locked) {
            it.status = 'disahkan';
            it.locked = true;
            it.approvedBy = act.actorName;
            it.approvedAt = nowIso;
            cnt++;
        }
    });
    ksKeuSaveSchoolStore(act.schoolId, store);
    ksKeuLogAudit(act.schoolId, act.actorName, act.role, 'Sahkan Massal RKAS', `${cnt} pos RKAS disahkan sekaligus`);
    if (typeof showToast === 'function') showToast(`✅ ${cnt} pos RKAS berhasil disahkan & dikunci.`, 'success');
    keu59Refresh();
}

function ksKeu59HapusRkas(rkasId) {
    const act = keu59GetActorCtx();
    if (!act || !keu59CanWriteData(act.role)) return;
    const isKepsek = keu59CanApprove(act.role);

    const store = ksKeuGetSchoolStore(act.schoolId);
    const yr = store.years[store.activeYear];
    const target = (yr.rkasItems || []).find(x => x.id === rkasId);
    if (!target) return;
    if (!isKepsek && (target.status === 'disahkan' || target.locked)) {
        if (typeof showToast === 'function') showToast('🔒 Pos RKAS terkunci tidak dapat dihapus Bendahara.', 'warning');
        return;
    }
    if (!confirm(`Hapus pos RKAS "${target.namaKegiatan}"?`)) return;

    yr.rkasItems = yr.rkasItems.filter(x => x.id !== rkasId);
    ksKeuSaveSchoolStore(act.schoolId, store);
    ksKeuLogAudit(act.schoolId, act.actorName, act.role, 'Hapus Pos RKAS', `${target.namaKegiatan} (${keuRupiah(target.pagu)})`);
    if (typeof showToast === 'function') showToast('Pos RKAS dihapus.', 'info');
    keu59Refresh();
}

// =========================================================
// 6. MODAL TRANSAKSI REALISASI (BKU) & TARIK 1-KLIK SARPRAS
// =========================================================
function ksKeu59PickReceiptFile(file) {
    if (!file || typeof EduFileVault === 'undefined') return;
    const check = EduFileVault.validateFile(file, ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'docx', 'xlsx', 'xls']);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    window._ksKeu59State.pendingReceiptFile = file;
    const lbl = document.getElementById('keu59-rcp-lbl');
    if (lbl) lbl.innerHTML = `<strong>✓ Bukti siap disimpan:</strong> ${keuEsc(file.name)} (${EduFileVault.formatSize(file.size)})`;
}

function ksKeu59SyncFromRkasSelect(selEl) {
    const opt = selEl.options[selEl.selectedIndex];
    if (!opt || !opt.value) return;
    const sumber = opt.dataset.sumber || '';
    const komp = opt.dataset.komponen || '';
    if (sumber && document.getElementById('keu59-tr-sumber')) document.getElementById('keu59-tr-sumber').value = sumber;
    if (komp && document.getElementById('keu59-tr-komp')) document.getElementById('keu59-tr-komp').value = komp;
}

function ksKeu59BukaModalRealisasi(editId = '') {
    const act = keu59GetActorCtx();
    if (!act || !keu59CanWriteData(act.role)) return;
    const isKepsek = keu59CanApprove(act.role);

    const store = ksKeuGetSchoolStore(act.schoolId);
    const yr = store.years[store.activeYear];
    const cur = editId ? (yr.realizations || []).find(x => x.id === editId) : null;
    if (cur && !isKepsek && (cur.status === 'terverifikasi' || cur.locked)) {
        if (typeof showToast === 'function') showToast('🔒 Transaksi yang sudah diparaf Kepala Sekolah tidak dapat diubah Bendahara.', 'warning');
        return;
    }

    window._ksKeu59State.pendingReceiptFile = null;
    const root = keu59GetModalRoot();
    if (!root) return;

    const defTgl = cur?.tanggal || keu59TodayStr();
    const defTw = cur?.triwulan || keu59TriwulanFromDate(defTgl);
    const defNo = cur?.nomorBukti || keu59GenerateNoBukti(yr.realizations, store.activeYear);

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksKeu59TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 630px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#e0f2fe; color:#0369a1;">REALISASI & BUKU KAS UMUM • TA ${keuEsc(store.activeYear)}</span>
                        <h3>${cur ? '✏️ Edit Transaksi Realisasi' : '💳 Catat Transaksi Realisasi Belanja'}</h3>
                        <p>Lampirkan foto kwitansi/nota atau dokumen bukti agar bebas peringatan <em>No-Receipt Guard</em>.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksKeu59TutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksKeu59SimpanRealisasi(event, '${keuEsc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="keu59-tr-tgl">Tanggal Transaksi *</label>
                                <input type="date" id="keu59-tr-tgl" class="form-control" value="${keuEsc(defTgl)}"
                                    onchange="document.getElementById('keu59-tr-tw').value = keu59TriwulanFromDate(this.value)" required>
                            </div>
                            <div class="form-group">
                                <label for="keu59-tr-no">Nomor Bukti / BKU *</label>
                                <input type="text" id="keu59-tr-no" class="form-control" value="${keuEsc(defNo)}" required>
                            </div>
                            <div class="form-group">
                                <label for="keu59-tr-tw">Triwulan *</label>
                                <select id="keu59-tr-tw" class="form-control" required>
                                    ${KS_KEU_TRIWULAN.map(tw => `<option value="${tw.code}" ${defTw === tw.code ? 'selected' : ''}>${tw.short} (${tw.tahap})</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        ${(yr.rkasItems || []).length > 0 ? `
                            <div class="form-group">
                                <label for="keu59-tr-rkas">Tautkan ke Pos RKAS (Opsional — Otomatis Cek Over-Budget)</label>
                                <select id="keu59-tr-rkas" class="form-control" onchange="ksKeu59SyncFromRkasSelect(this)">
                                    <option value="">-- Tanpa Tautan Pos RKAS Spesifik --</option>
                                    ${yr.rkasItems.map(r => `<option value="${keuEsc(r.id)}" data-sumber="${keuEsc(r.sumberDana)}" data-komponen="${keuEsc(r.komponen)}" ${cur?.rkasId === r.id ? 'selected' : ''}>${keuEsc(r.namaKegiatan)} (Pagu ${keuRupiah(r.pagu)})</option>`).join('')}
                                </select>
                            </div>
                        ` : ''}

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="keu59-tr-sumber">Sumber Dana *</label>
                                <select id="keu59-tr-sumber" class="form-control" required>
                                    ${KS_KEU_SUMBER_DANA.map(s => `<option value="${s.code}" ${(cur?.sumberDana || 'BOS_REG') === s.code ? 'selected' : ''}>${keuEsc(s.label)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="keu59-tr-komp">Komponen BOSP / 8 SNP *</label>
                                <select id="keu59-tr-komp" class="form-control" required>
                                    ${KS_KEU_KOMPONEN_BOSP.map(k => `<option value="${k.code}" ${(cur?.komponen || 'PEMB') === k.code ? 'selected' : ''}>${keuEsc(k.short)} — ${keuEsc(k.label)}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="keu59-tr-uraian">Uraian Pengeluaran / Transaksi *</label>
                            <input type="text" id="keu59-tr-uraian" class="form-control" required autofocus
                                placeholder="Contoh: Pembelian Kertas HVS F4 5 Rim & Tinta Printer Epson"
                                value="${keuEsc(cur?.uraian || '')}">
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="keu59-tr-jml">Nominal Pengeluaran (Rp) *</label>
                                <input type="number" id="keu59-tr-jml" class="form-control" min="1" step="500"
                                    value="${keuEsc(cur?.jumlah || '')}" placeholder="Contoh: 750000" required>
                            </div>
                            <div class="form-group">
                                <label for="keu59-tr-penerima">Penerima / Toko / Penyedia</label>
                                <input type="text" id="keu59-tr-penerima" class="form-control" placeholder="Nama Toko / SIPLah / Nama Penerima" value="${keuEsc(cur?.penerima || '')}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="keu59-tr-cat">Catatan SPJ / Pajak (Opsional)</label>
                            <input type="text" id="keu59-tr-cat" class="form-control" placeholder="Contoh: Sudah termasuk PPN / Bukti transfer terlampir" value="${keuEsc(cur?.catatan || '')}">
                        </div>

                        <div class="form-group">
                            <label>Lampiran Bukti SPJ / Kwitansi (Foto JPG/PNG, PDF, Word, atau Excel)</label>
                            <div class="ks-kur-dropzone" style="padding:11px;"
                                onclick="document.getElementById('keu59-rcp-in').click()">
                                <input type="file" id="keu59-rcp-in" accept=".jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.xls" style="display:none;"
                                    onchange="ksKeu59PickReceiptFile(this.files[0])">
                                <div id="keu59-rcp-lbl" class="ks-kur-dz-text" style="font-size:0.78rem;">
                                    ${cur?.file?.name
                                        ? `📎 Tersimpan: <strong>${keuEsc(cur.file.name)}</strong> (klik untuk ganti)`
                                        : '📷 Klik untuk melampirkan foto nota/kwitansi atau file bukti SPJ'}
                                </div>
                            </div>
                        </div>

                        ${isKepsek ? `
                            <div class="form-group" style="margin-bottom:0;">
                                <label class="ks-pk49-prio-check" style="background:#f0fdf4; border-color:#86efac; color:#166534;">
                                    <input type="checkbox" id="keu59-tr-verif" ${(!cur || cur.status === 'terverifikasi' || cur.locked) ? 'checked' : ''}>
                                    <span>🔒 Langsung Beri Paraf Verifikasi & Kunci Transaksi (Otoritas Kepala Sekolah)</span>
                                </label>
                            </div>
                        ` : ''}
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksKeu59TutupModal()">Batal</button>
                        <button type="submit" id="btn-keu59-tr-save" class="btn btn-primary">💾 Simpan Transaksi</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}
window.ksKeu59BukaModalRealisasi = ksKeu59BukaModalRealisasi;

async function ksKeu59SimpanRealisasi(event, editId) {
    event.preventDefault();
    const act = keu59GetActorCtx();
    if (!act || !keu59CanWriteData(act.role)) return;
    const isKepsek = keu59CanApprove(act.role);

    const store = ksKeuGetSchoolStore(act.schoolId);
    const yr = store.years[store.activeYear];
    const idx = editId ? yr.realizations.findIndex(x => x.id === editId) : -1;
    const existing = idx !== -1 ? yr.realizations[idx] : null;

    if (existing && !isKepsek && (existing.status === 'terverifikasi' || existing.locked)) {
        if (typeof showToast === 'function') showToast('🔒 Transaksi terkunci tidak dapat diubah Bendahara.', 'warning');
        return;
    }

    const btn = document.getElementById('btn-keu59-tr-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

    try {
        let fileMeta = existing?.file || null;
        if (window._ksKeu59State.pendingReceiptFile && typeof EduFileVault !== 'undefined') {
            const oldId = (!existing?.fromSarprasKey && fileMeta?.fileId) ? fileMeta.fileId : '';
            fileMeta = await EduFileVault.saveFile(window._ksKeu59State.pendingReceiptFile, {
                schoolId: act.schoolId,
                category: 'keu_spj_nota'
            });
            if (oldId && oldId !== fileMeta.fileId) EduFileVault.deleteFile(oldId).catch(() => {});
        }

        const verifyNow = isKepsek && Boolean(document.getElementById('keu59-tr-verif')?.checked);
        const nowIso = new Date().toISOString();
        const jumlah = Math.max(0, Number(document.getElementById('keu59-tr-jml')?.value || 0));

        const payload = {
            id:             existing?.id || ('tr_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
            tanggal:        document.getElementById('keu59-tr-tgl')?.value || keu59TodayStr(),
            nomorBukti:     (document.getElementById('keu59-tr-no')?.value || '').trim().toUpperCase(),
            triwulan:       document.getElementById('keu59-tr-tw')?.value || 'TW1',
            rkasId:         document.getElementById('keu59-tr-rkas')?.value || '',
            sumberDana:     document.getElementById('keu59-tr-sumber')?.value || 'BOS_REG',
            komponen:       document.getElementById('keu59-tr-komp')?.value || 'PEMB',
            uraian:         (document.getElementById('keu59-tr-uraian')?.value || '').trim(),
            jumlah,
            penerima:       (document.getElementById('keu59-tr-penerima')?.value || '').trim(),
            catatan:        (document.getElementById('keu59-tr-cat')?.value || '').trim(),
            file:           fileMeta,
            fromSarprasKey: existing?.fromSarprasKey || '',
            status:         verifyNow ? 'terverifikasi' : 'menunggu',
            locked:         verifyNow,
            createdBy:      existing?.createdBy || act.actorName,
            createdRole:    existing?.createdRole || act.role,
            verifiedBy:     verifyNow ? act.actorName : '',
            verifiedAt:     verifyNow ? nowIso : '',
            updatedAt:      nowIso
        };

        if (idx !== -1) yr.realizations[idx] = payload;
        else yr.realizations.unshift(payload);

        ksKeuSaveSchoolStore(act.schoolId, store);
        ksKeuLogAudit(act.schoolId, act.actorName, act.role, idx !== -1 ? 'Edit Realisasi Kas' : 'Catat Realisasi Kas', `${payload.nomorBukti} • ${payload.uraian} (${keuRupiah(jumlah)})`);
        ksKeu59TutupModal();
        if (typeof showToast === 'function') {
            showToast(verifyNow ? `🔒 Transaksi ${payload.nomorBukti} disimpan & diparaf.` : `📝 Transaksi ${payload.nomorBukti} disimpan (menunggu paraf Kepsek).`, 'success');
        }
        keu59Refresh();
    } catch (err) {
        console.error('[Tahap 59 - Simpan Realisasi]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan transaksi realisasi.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan Transaksi'; }
    }
}

function ksKeu59ToggleVerifRealisasi(trId, verifyFlag) {
    const act = keu59GetActorCtx();
    if (!act || !keu59CanApprove(act.role)) {
        if (typeof showToast === 'function') showToast('🔒 Hanya Kepala Sekolah yang berwenang memverifikasi transaksi.', 'error');
        return;
    }
    const store = ksKeuGetSchoolStore(act.schoolId);
    const yr = store.years[store.activeYear];
    const tr = (yr.realizations || []).find(x => x.id === trId);
    if (!tr) return;

    const nowIso = new Date().toISOString();
    tr.status = verifyFlag ? 'terverifikasi' : 'menunggu';
    tr.locked = Boolean(verifyFlag);
    tr.verifiedBy = verifyFlag ? act.actorName : '';
    tr.verifiedAt = verifyFlag ? nowIso : '';
    tr.updatedAt = nowIso;

    ksKeuSaveSchoolStore(act.schoolId, store);
    ksKeuLogAudit(act.schoolId, act.actorName, act.role, verifyFlag ? 'Paraf Verifikasi Kas' : 'Buka Kunci Kas', `${tr.nomorBukti} • ${tr.uraian} (${keuRupiah(tr.jumlah)})`);
    if (typeof showToast === 'function') showToast(verifyFlag ? `✅ Transaksi ${tr.nomorBukti} diparaf & dikunci.` : `🔓 Kunci transaksi ${tr.nomorBukti} dibuka.`, 'success');
    keu59Refresh();
}

function ksKeu59VerifikasiSemuaRealisasi() {
    const act = keu59GetActorCtx();
    if (!act || !keu59CanApprove(act.role)) return;
    if (!confirm('Beri paraf verifikasi & kunci seluruh transaksi yang masih berstatus Menunggu?')) return;

    const store = ksKeuGetSchoolStore(act.schoolId);
    const yr = store.years[store.activeYear];
    const nowIso = new Date().toISOString();
    let cnt = 0;
    (yr.realizations || []).forEach(tr => {
        if (tr.status !== 'terverifikasi' && !tr.locked) {
            tr.status = 'terverifikasi';
            tr.locked = true;
            tr.verifiedBy = act.actorName;
            tr.verifiedAt = nowIso;
            cnt++;
        }
    });
    ksKeuSaveSchoolStore(act.schoolId, store);
    ksKeuLogAudit(act.schoolId, act.actorName, act.role, 'Verifikasi Massal Kas', `${cnt} transaksi diparaf sekaligus`);
    if (typeof showToast === 'function') showToast(`✅ ${cnt} transaksi realisasi berhasil diparaf & dikunci.`, 'success');
    keu59Refresh();
}

function ksKeu59HapusRealisasi(trId) {
    const act = keu59GetActorCtx();
    if (!act || !keu59CanWriteData(act.role)) return;
    const isKepsek = keu59CanApprove(act.role);

    const store = ksKeuGetSchoolStore(act.schoolId);
    const yr = store.years[store.activeYear];
    const target = (yr.realizations || []).find(x => x.id === trId);
    if (!target) return;
    if (!isKepsek && (target.status === 'terverifikasi' || target.locked)) {
        if (typeof showToast === 'function') showToast('🔒 Transaksi terverifikasi tidak dapat dihapus Bendahara.', 'warning');
        return;
    }
    if (!confirm(`Hapus transaksi ${target.nomorBukti} (${target.uraian})?`)) return;

    yr.realizations = yr.realizations.filter(x => x.id !== trId);
    ksKeuSaveSchoolStore(act.schoolId, store);

    // Lindungi file jika merupakan referensi bersama dari modul Sarpras
    if (target.file?.fileId && !target.fromSarprasKey && typeof EduFileVault !== 'undefined') {
        EduFileVault.deleteFile(target.file.fileId).catch(() => {});
    }
    ksKeuLogAudit(act.schoolId, act.actorName, act.role, 'Hapus Realisasi Kas', `${target.nomorBukti} • ${target.uraian}`);
    if (typeof showToast === 'function') showToast('Transaksi realisasi dihapus.', 'info');
    keu59Refresh();
}

// Tarik 1-Klik Belanja Sarpras (Dipanggil dari Sub-Tab 1 Monitoring maupun Sub-Tab 3 Realisasi)
function ksKeu59TarikDariSarpras(radarKey) {
    const act = keu59GetActorCtx();
    if (!act || !keu59CanWriteData(act.role)) return;
    const isKepsek = keu59CanApprove(act.role);

    const pack = ksKeuCollectMetrics(act.ctx);
    const item = (pack.sarprasRadar || []).find(x => x.key === radarKey);
    if (!item) {
        if (typeof showToast === 'function') showToast('Item belanja Sarpras sudah ditarik atau tidak ditemukan.', 'info');
        return;
    }

    const store = ksKeuGetSchoolStore(act.schoolId);
    const yr = store.years[store.activeYear];
    const noBukti = keu59GenerateNoBukti(yr.realizations, store.activeYear);
    const nowIso = new Date().toISOString();

    yr.realizations.unshift({
        id:             'tr_sp_' + Date.now(),
        tanggal:        item.tanggal || keu59TodayStr(),
        nomorBukti:     noBukti,
        triwulan:       keu59TriwulanFromDate(item.tanggal),
        rkasId:         '',
        sumberDana:     item.sumberCode || 'BOS_REG',
        komponen:       item.komponenCode || 'SARPRAS',
        uraian:         `[${item.jenis}] ${item.judul}`,
        jumlah:         item.jumlah,
        penerima:       item.penerima || 'Penyedia Sarpras',
        catatan:        `Ditarik otomatis dari Modul Sarana & Prasarana (Status Sarpras: ${item.statusSarpras || '-'}).`,
        file:           item.file || null,
        fromSarprasKey: item.key,
        status:         isKepsek ? 'terverifikasi' : 'menunggu',
        locked:         isKepsek,
        createdBy:      act.actorName,
        createdRole:    act.role,
        verifiedBy:     isKepsek ? act.actorName : '',
        verifiedAt:     isKepsek ? nowIso : '',
        updatedAt:      nowIso
    });

    ksKeuSaveSchoolStore(act.schoolId, store);
    ksKeuLogAudit(act.schoolId, act.actorName, act.role, 'Tarik Belanja Sarpras', `${noBukti} • ${item.judul} (${keuRupiah(item.jumlah)})`);
    if (typeof showToast === 'function') {
        showToast(`📥 Belanja Sarpras berhasil ditarik ke Buku Kas (${noBukti} • ${keuRupiah(item.jumlah)})!`, 'success');
    }
    keu59Refresh();
}
window.ksKeu59TarikDariSarpras = ksKeu59TarikDariSarpras;

// =========================================================
// 7. MODAL UNGGAH BERKAS EXCEL / WORD / PDF (RKAS, PERENCANAAN, REALISASI, LAPORAN, REKAP)
// =========================================================
function ksKeu59PickDocFile(file) {
    if (!file || typeof EduFileVault === 'undefined') return;
    const check = EduFileVault.validateFile(file, ['xlsx', 'xls', 'docx', 'pdf']);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    window._ksKeu59State.pendingDocFile = file;
    const lbl = document.getElementById('keu59-doc-lbl');
    if (lbl) lbl.innerHTML = `<strong>✓ Siap diunggah:</strong> ${keuEsc(file.name)} (${EduFileVault.formatSize(file.size)})`;
}

function ksKeu59BukaModalUploadDokumen(allowedCatsCsv = 'rkas,perencanaan') {
    const act = keu59GetActorCtx();
    if (!act || !keu59CanUploadDocs(act.role)) return;

    const cats = String(allowedCatsCsv || 'rkas').split(',').map(s => s.trim()).filter(Boolean);
    const catMeta = {
        rkas:        '📑 RKAS Resmi (ARKAS / Excel / Word / PDF)',
        perencanaan: '📝 Perencanaan Anggaran Sekolah',
        realisasi:   '💳 Realisasi Anggaran / Buku Kas Umum (BKU)',
        laporan:     '📄 Laporan Penggunaan Dana (BOSP / BOS)',
        rekap:       '📊 Rekapitulasi Anggaran Sekolah'
    };

    window._ksKeu59State.pendingDocFile = null;
    const root = keu59GetModalRoot();
    if (!root) return;

    const store = ksKeuGetSchoolStore(act.schoolId);

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksKeu59TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 550px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">UNGGAH BERKAS KEUANGAN • TA ${keuEsc(store.activeYear)}</span>
                        <h3>⬆️ Unggah File Excel, Word, atau PDF</h3>
                        <p>Mendukung <strong>.XLSX / .XLS</strong> (baca multi-sheet), <strong>.DOCX</strong>, dan <strong>.PDF</strong> (maks 25 MB).</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksKeu59TutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksKeu59SubmitUploadDokumen(event)">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="keu59-doc-kat">Kategori Dokumen *</label>
                                <select id="keu59-doc-kat" class="form-control" required>
                                    ${cats.map(c => `<option value="${keuEsc(c)}">${keuEsc(catMeta[c] || c)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="keu59-doc-per">Periode / Tahap</label>
                                <input type="text" id="keu59-doc-per" class="form-control" placeholder="Contoh: Tahap I / Triwulan II 2026" value="TA ${keuEsc(store.activeYear)}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="keu59-doc-judul">Judul Dokumen Keuangan *</label>
                            <input type="text" id="keu59-doc-judul" class="form-control" required autofocus
                                placeholder="Contoh: RKAS BOS Reguler TA ${keuEsc(store.activeYear)} (Ekspor ARKAS)">
                        </div>

                        <div class="form-group">
                            <label for="keu59-doc-ket">Keterangan Singkat (Opsional)</label>
                            <input type="text" id="keu59-doc-ket" class="form-control" placeholder="Contoh: Revisi Pergeseran ke-1 sudah disetujui Dinas">
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label>Pilih File (<strong>.XLSX, .XLS, .DOCX, .PDF</strong>) *</label>
                            <div class="ks-kur-dropzone"
                                onclick="document.getElementById('keu59-doc-in').click()"
                                ondragover="event.preventDefault(); this.classList.add('is-drag');"
                                ondragleave="this.classList.remove('is-drag');"
                                ondrop="event.preventDefault(); this.classList.remove('is-drag'); if(event.dataTransfer.files[0]) ksKeu59PickDocFile(event.dataTransfer.files[0]);">
                                <input type="file" id="keu59-doc-in" accept=".xlsx,.xls,.docx,.pdf" style="display:none;"
                                    onchange="ksKeu59PickDocFile(this.files[0])">
                                <div class="ks-kur-dz-ico">📗 📘 📕</div>
                                <div id="keu59-doc-lbl" class="ks-kur-dz-text">
                                    <strong>Klik atau seret file Excel / Word / PDF</strong> ke area ini
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksKeu59TutupModal()">Batal</button>
                        <button type="submit" id="btn-keu59-doc-save" class="btn btn-primary">⬆️ Simpan ke Brankas Keuangan</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}
window.ksKeu59BukaModalUploadDokumen = ksKeu59BukaModalUploadDokumen;

async function ksKeu59SubmitUploadDokumen(event) {
    event.preventDefault();
    const act = keu59GetActorCtx();
    const file = window._ksKeu59State.pendingDocFile;
    if (!act || !keu59CanUploadDocs(act.role)) return;
    if (!file) {
        if (typeof showToast === 'function') showToast('Pilih file Excel, Word, atau PDF terlebih dahulu.', 'warning');
        return;
    }

    const btn = document.getElementById('btn-keu59-doc-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Mengunggah...'; }

    try {
        const fileMeta = await EduFileVault.saveFile(file, {
            schoolId: act.schoolId,
            category: 'keuangan_dokumen'
        });
        const store = ksKeuGetSchoolStore(act.schoolId);
        const yr = store.years[store.activeYear];

        const kategori = document.getElementById('keu59-doc-kat')?.value || 'rkas';
        const judul = (document.getElementById('keu59-doc-judul')?.value || file.name).trim();
        const periode = (document.getElementById('keu59-doc-per')?.value || '').trim();
        const keterangan = (document.getElementById('keu59-doc-ket')?.value || '').trim();

        yr.documents.unshift({
            id:           'kdoc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            kategori,
            judul,
            periode,
            keterangan,
            file:         fileMeta,
            uploadedBy:   act.actorName,
            uploadedRole: act.role,
            uploadedAt:   new Date().toISOString()
        });

        ksKeuSaveSchoolStore(act.schoolId, store);
        ksKeuLogAudit(act.schoolId, act.actorName, act.role, `Unggah Dokumen (${kategori.toUpperCase()})`, `${judul} — ${fileMeta.name}`);
        ksKeu59TutupModal();
        if (typeof showToast === 'function') showToast(`✅ Berkas "${judul}" tersimpan & siap dibaca langsung di layar.`, 'success');
        keu59Refresh();
    } catch (err) {
        console.error('[Tahap 59 - Upload Dokumen Keuangan]', err);
        if (typeof showToast === 'function') showToast('Gagal mengunggah dokumen keuangan.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '⬆️ Simpan ke Brankas Keuangan'; }
    }
}

function ksKeu59HapusDokumen(docId) {
    const act = keu59GetActorCtx();
    if (!act || !keu59CanApprove(act.role)) {
        if (typeof showToast === 'function') showToast('🔒 Hanya Kepala Sekolah yang berwenang menghapus arsip berkas keuangan.', 'warning');
        return;
    }
    if (!confirm('Hapus berkas dokumen keuangan ini beserta filenya dari brankas?')) return;

    const store = ksKeuGetSchoolStore(act.schoolId);
    const yr = store.years[store.activeYear];
    const target = (yr.documents || []).find(d => d.id === docId);
    yr.documents = (yr.documents || []).filter(d => d.id !== docId);
    ksKeuSaveSchoolStore(act.schoolId, store);

    if (target?.file?.fileId && typeof EduFileVault !== 'undefined') {
        EduFileVault.deleteFile(target.file.fileId).catch(() => {});
    }
    ksKeuLogAudit(act.schoolId, act.actorName, act.role, 'Hapus Dokumen Keuangan', target?.judul || docId);
    if (typeof showToast === 'function') showToast('Dokumen keuangan dihapus.', 'info');
    keu59Refresh();
}
window.ksKeu59HapusDokumen = ksKeu59HapusDokumen;

// =========================================================
// 8. FILTER & REGISTRASI SUB-TAB 2 & 3 KE KEUANGAN
// =========================================================
function ksKeu59SetFilter(key, val) {
    window._ksKeu59State[key] = val;
    keu59Refresh();
    if (key === 'rkasSearch' || key === 'realSearch') {
        const cls = key === 'rkasSearch' ? '.ks-keu59-rkas-search' : '.ks-keu59-real-search';
        const inp = document.querySelector(cls);
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

window.KEPSEK_KEU_TAB_RENDERERS = window.KEPSEK_KEU_TAB_RENDERERS || {};
window.KEPSEK_KEU_TAB_RENDERERS.rkas = function (sess, ctx, pack) {
    return ksKeu59BuildTabRkasHTML(sess, ctx, pack, null);
};
window.KEPSEK_KEU_TAB_RENDERERS.realisasi = function (sess, ctx, pack) {
    return ksKeu59BuildTabRealisasiHTML(sess, ctx, pack, null);
};