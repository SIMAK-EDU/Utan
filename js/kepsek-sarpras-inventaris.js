/* =========================================================
   TAHAP 56: BUKU INVENTARIS BARANG (KODE ASET OTOMATIS + KIR)
   & PENGADAAN BARANG (1-KLIK MASUK BUKU INVENTARIS)
   ========================================================= */

const KS_SP56_KATEGORI = [
    { code: 'MBL', label: 'Mebelair (Meja, Kursi, Lemari)' },
    { code: 'ELK', label: 'Elektronik & TIK' },
    { code: 'PRG', label: 'Alat Peraga & Media Belajar' },
    { code: 'OLG', label: 'Olahraga & Seni' },
    { code: 'KBR', label: 'Kebersihan & Taman Sekolah' },
    { code: 'ATK', label: 'Alat Kantor & Administrasi' },
    { code: 'LIN', label: 'Perlengkapan Lainnya' }
];
window.KS_SP56_KATEGORI = KS_SP56_KATEGORI;

const KS_SP56_PROC_STATUS = {
    usulan:      { code: 'usulan',      label: 'Usulan',           cls: 'sp56-ps-usulan', ico: '📝' },
    disetujui:   { code: 'disetujui',   label: 'Disetujui',        cls: 'sp56-ps-ok',     ico: '✓' },
    proses_beli: { code: 'proses_beli', label: 'Proses Pembelian', cls: 'sp56-ps-beli',   ico: '🚚' },
    diterima:    { code: 'diterima',    label: 'Diterima',         cls: 'sp56-ps-done',   ico: '✅' },
    ditolak:     { code: 'ditolak',     label: 'Ditunda / Ditolak',cls: 'sp56-ps-tolak',  ico: '✕' }
};

const KS_SP56_PRIORITAS = {
    tinggi: { code: 'tinggi', label: 'Prioritas Tinggi', cls: 'mv54-urg-kritis', ico: '🔴' },
    sedang: { code: 'sedang', label: 'Prioritas Sedang', cls: 'mv54-urg-tinggi', ico: '🟠' },
    rendah: { code: 'rendah', label: 'Prioritas Rendah', cls: 'mv54-urg-sedang', ico: '🔵' }
};

window._ksSp56State = {
    subView: 'inventaris', // 'inventaris' | 'pengadaan'
    invSearch: '',
    invFilterRoom: 'all',
    invFilterKat: 'all',
    invFilterKondisi: 'all',
    procSearch: '',
    procFilterStatus: 'all',
    procFilterDana: 'all',
    pendingFile: null
};

// =========================================================
// 1. HELPER FORMAT RUPIAH, TANGGAL & GENERATOR KODE ASET
// =========================================================
function sp56Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sp56Rupiah(num) {
    const n = Math.round(Number(num) || 0);
    return 'Rp ' + n.toLocaleString('id-ID');
}
window.sp56Rupiah = sp56Rupiah;

function sp56TodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function sp56FormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    return dateStr;
}

function sp56GetKatCode(katLabel) {
    const found = KS_SP56_KATEGORI.find(k => k.label === katLabel || k.code === katLabel);
    return found ? found.code : 'LIN';
}

function ksSp56GenerateKodeAset(inventoryList, katLabel, tahunStr = '') {
    const katCode = sp56GetKatCode(katLabel);
    const thn = String(tahunStr || new Date().getFullYear()).replace(/\D/g, '').slice(0, 4) || String(new Date().getFullYear());
    const prefix = `INV-${katCode}-${thn}-`;

    let maxSeq = 0;
    (inventoryList || []).forEach(it => {
        const k = String(it.kode || '');
        if (k.startsWith(prefix)) {
            const num = parseInt(k.slice(prefix.length), 10);
            if (isFinite(num) && num > maxSeq) maxSeq = num;
        }
    });

    return `${prefix}${String(maxSeq + 1).padStart(3, '0')}`;
}
window.ksSp56GenerateKodeAset = ksSp56GenerateKodeAset;

// =========================================================
// 2. RENDER SUB-TAB 3: INVENTARIS BARANG (KIR) & PENGADAAN
// =========================================================
function ksSarprasBuildTabInventarisHTML(sess, ctx, pack) {
    const store = pack.store;
    const invList = Array.isArray(store.inventory) ? store.inventory : [];
    const procList = Array.isArray(store.procurements) ? store.procurements : [];
    const st = window._ksSp56State;

    const totalJenisAset = invList.length;
    const totalUnitAset = invList.reduce((a, b) => a + Math.max(1, Number(b.jumlah) || 1), 0);
    const totalNilaiAset = invList.reduce((a, b) => a + (Math.max(1, Number(b.jumlah) || 1) * (Number(b.hargaSatuan) || 0)), 0);
    const jmlProcSiapTransfer = procList.filter(p => p.status === 'diterima' && !p.transferredInvId).length;
    const totalNilaiPengadaan = procList
        .filter(p => p.status !== 'ditolak')
        .reduce((a, b) => a + (Math.max(1, Number(b.jumlah) || 1) * (Number(b.hargaSatuan) || 0)), 0);

    const kpiStripHTML = `
        <section class="ks-pkg-summary-grid no-print">
            <div class="ks-pkg-sum-card">
                <span>Total Aset Inventaris</span>
                <strong>${totalJenisAset} <small style="display:inline; font-size:0.82rem; color:#64748b;">(${totalUnitAset} unit)</small></strong>
                <small>Tercatat & terkunci dengan kode aset</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Estimasi Total Nilai Aset</span>
                <strong style="font-size:1.18rem; color:#059669;">${sp56Rupiah(totalNilaiAset)}</strong>
                <small>Akumulasi seluruh barang inventaris</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Daftar Pengadaan Barang</span>
                <strong>${procList.length}</strong>
                <small>Total rencana/realisasi ${sp56Rupiah(totalNilaiPengadaan)}</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Siap Masuk Buku Inventaris</span>
                <strong style="${jmlProcSiapTransfer > 0 ? 'color:#0284c7;' : 'color:#059669;'}">${jmlProcSiapTransfer}</strong>
                <small>${jmlProcSiapTransfer > 0 ? 'Barang diterima siap transfer 1-klik' : 'Semua barang diterima sudah terinventaris'}</small>
            </div>
        </section>

        <div class="ks-pd42-subpills no-print" role="tablist">
            <button type="button" class="ks-pd42-pill ${st.subView === 'inventaris' ? 'active' : ''}"
                onclick="ksSp56SwitchSubView('inventaris')">
                📦 Buku Inventaris & KIR Ruangan (${invList.length})
            </button>
            <button type="button" class="ks-pd42-pill ${st.subView === 'pengadaan' ? 'active' : ''}"
                onclick="ksSp56SwitchSubView('pengadaan')">
                🛒 Pengadaan Barang (${procList.length})${jmlProcSiapTransfer > 0 ? ` • ${jmlProcSiapTransfer} Siap Masuk` : ''}
            </button>
        </div>
    `;

    const viewHTML = st.subView === 'pengadaan'
        ? sp56BuildViewPengadaanHTML(sess, ctx, store, procList)
        : sp56BuildViewInventarisHTML(sess, ctx, store, invList);

    return kpiStripHTML + viewHTML;
}

// =========================================================
// 3. VIEW A: BUKU INVENTARIS BARANG & CETAK KIR PER RUANGAN
// =========================================================
function sp56BuildViewInventarisHTML(sess, ctx, store, invList) {
    const st = window._ksSp56State;
    const roomOptions = typeof ksSarprasGetRoomOptions === 'function' ? ksSarprasGetRoomOptions(ctx, store) : [];
    const q = (st.invSearch || '').trim().toLowerCase();

    const filtered = invList.filter(it => {
        if (st.invFilterRoom !== 'all' && it.lokasi !== st.invFilterRoom) return false;
        if (st.invFilterKat !== 'all' && it.kategori !== st.invFilterKat) return false;
        if (st.invFilterKondisi !== 'all' && it.kondisi !== st.invFilterKondisi) return false;
        if (q) {
            const hay = `${it.kode} ${it.nama} ${it.merk || ''} ${it.lokasi} ${it.kategori} ${it.sumberDana || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const isKirMode = st.invFilterRoom !== 'all';
    const filteredUnit = filtered.reduce((a, b) => a + Math.max(1, Number(b.jumlah) || 1), 0);
    const filteredVal = filtered.reduce((a, b) => a + (Math.max(1, Number(b.jumlah) || 1) * (Number(b.hargaSatuan) || 0)), 0);

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📦 Buku Inventaris Barang Sekolah (${filtered.length} Item)</h3>
                        <span class="ks-pf-lock-badge is-locked">🔒 Kode Aset Otomatis & Tersinkron Skor Sarpras</span>
                    </div>
                    <p>Pilih salah satu ruangan pada filter di bawah untuk mencetak <strong>Kartu Inventaris Ruangan (KIR)</strong> siap tempel di dinding kelas/ruang.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-primary" onclick="ksSp56BukaModalInventaris('')">
                        + Tambah Barang Inventaris
                    </button>
                    <button type="button" class="ks-btn-outline" onclick="window.print()">
                        🖨️ ${isKirMode ? `Cetak KIR: ${sp56Esc(st.invFilterRoom)}` : 'Cetak Buku Inventaris'}
                    </button>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-sp56-isearch"
                    placeholder="🔍 Cari kode aset, nama barang, merk, lokasi ruang, atau sumber dana..."
                    value="${sp56Esc(st.invSearch)}"
                    oninput="ksSp56SetFilter('invSearch', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksSp56SetFilter('invFilterRoom', this.value)">
                    <option value="all" ${st.invFilterRoom === 'all' ? 'selected' : ''}>Semua Ruangan (Buku Induk)</option>
                    ${roomOptions.map(rm => `<option value="${sp56Esc(rm)}" ${st.invFilterRoom === rm ? 'selected' : ''}>📍 KIR: ${sp56Esc(rm)}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksSp56SetFilter('invFilterKat', this.value)">
                    <option value="all" ${st.invFilterKat === 'all' ? 'selected' : ''}>Semua Kategori</option>
                    ${KS_SP56_KATEGORI.map(k => `<option value="${sp56Esc(k.label)}" ${st.invFilterKat === k.label ? 'selected' : ''}>${sp56Esc(k.label)}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:170px;" onchange="ksSp56SetFilter('invFilterKondisi', this.value)">
                    <option value="all" ${st.invFilterKondisi === 'all' ? 'selected' : ''}>Semua Kondisi</option>
                    ${Object.values(KS_SARPRAS_KONDISI).map(k => `<option value="${k.code}" ${st.invFilterKondisi === k.code ? 'selected' : ''}>${k.ico} ${k.label}</option>`).join('')}
                </select>
            </div>

            ${isKirMode ? `
                <div class="ks-kur44-clean-banner" style="margin-bottom:12px;">
                    📍 <strong>Mode KIR Ruangan Aktif:</strong> Menampilkan <strong>${filtered.length} aset (${filteredUnit} unit)</strong> di <strong>${sp56Esc(st.invFilterRoom)}</strong>. Klik tombol <strong>🖨️ Cetak KIR</strong> di kanan atas untuk mencetak lembar resmi tempel dinding.
                </div>
            ` : ''}

            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:28px;">
                    ${invList.length === 0
                        ? 'Belum ada barang inventaris tercatat. Klik <strong>+ Tambah Barang Inventaris</strong> atau transfer langsung dari tab <strong>🛒 Pengadaan Barang</strong>.'
                        : 'Tidak ada aset inventaris yang cocok dengan filter ruangan, kategori, atau pencarian Anda.'}
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:36px;" class="col-center">No</th>
                                <th style="width:135px;">Kode Aset</th>
                                <th style="min-width:190px;">Nama Barang & Merk</th>
                                <th style="width:140px;">Lokasi Ruang</th>
                                <th style="width:72px;" class="col-center">Jumlah</th>
                                <th style="width:120px;" class="col-center">Kondisi</th>
                                <th style="width:135px;">Nilai & Sumber</th>
                                <th style="width:140px;" class="col-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filtered.map((it, idx) => {
                                const km = spGetKondisiMeta(it.kondisi);
                                const jml = Math.max(1, Number(it.jumlah) || 1);
                                const totalRp = jml * (Number(it.hargaSatuan) || 0);
                                return `
                                    <tr>
                                        <td class="col-center">${idx + 1}</td>
                                        <td>
                                            <code class="ks-sp56-code-badge">${sp56Esc(it.kode)}</code>
                                            <div class="siswa-cell-sub">Thn ${sp56Esc(it.tahunPerolehan || '-')}</div>
                                        </td>
                                        <td>
                                            <strong>${sp56Esc(it.nama)}</strong>
                                            <div class="siswa-cell-sub">${sp56Esc(it.kategori)}${it.merk ? ' • ' + sp56Esc(it.merk) : ''}</div>
                                            ${it.catatan ? `<div class="siswa-cell-sub" style="color:#334155;">📝 ${sp56Esc(it.catatan)}</div>` : ''}
                                        </td>
                                        <td>
                                            <strong>${sp56Esc(it.lokasi)}</strong>
                                        </td>
                                        <td class="col-center">
                                            <strong>${jml}</strong>
                                            <div class="siswa-cell-sub">${sp56Esc(it.satuan || 'Unit')}</div>
                                        </td>
                                        <td class="col-center">
                                            <span class="ks-sp55-kond-pill ${km.cls}">${km.ico} ${sp56Esc(km.label)}</span>
                                        </td>
                                        <td>
                                            <strong>${totalRp > 0 ? sp56Rupiah(totalRp) : '—'}</strong>
                                            <div class="siswa-cell-sub">${sp56Esc(it.sumberDana || '-')}</div>
                                        </td>
                                        <td class="col-center">
                                            <div style="display:inline-flex; gap:5px; align-items:center;">
                                                ${it.file?.fileId ? `
                                                    <button type="button" class="btn-sm btn-soft-neutral" title="Lihat Foto / Nota"
                                                        onclick="EduDocViewer.openModal('${sp56Esc(it.file.fileId)}', '${sp56Esc(it.kode)} — ${sp56Esc(it.nama)}')">
                                                        👁️
                                                    </button>
                                                ` : ''}
                                                <button type="button" class="btn-sm btn-soft-primary"
                                                    onclick="ksSp56BukaModalInventaris('${sp56Esc(it.id)}')">✏️ Edit</button>
                                                <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus"
                                                    onclick="ksSp56HapusInventaris('${sp56Esc(it.id)}')">🗑️</button>
                                            </div>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>

                <div class="ks-sp56-table-foot">
                    <span>Menampilkan <strong>${filtered.length} jenis barang</strong> (${filteredUnit} total unit)</span>
                    <span>Total Nilai Tercatat: <strong>${sp56Rupiah(filteredVal)}</strong></span>
                </div>
            `}
        </section>

        <!-- LEMBAR CETAK RESMI: KIR RUANGAN ATAU BUKU INDUK INVENTARIS (HEMAT TINTA) -->
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>${isKirMode ? 'KARTU INVENTARIS RUANGAN (KIR)' : 'BUKU INDUK INVENTARIS BARANG SEKOLAH'}</h1>
            <h2>${sp56Esc(ctx.school.nama)} (NPSN: ${sp56Esc(ctx.school.npsn)})</h2>
            <p>
                ${isKirMode ? `Lokasi Ruangan: <strong>${sp56Esc(st.invFilterRoom)}</strong> • ` : 'Cakupan: Seluruh Ruangan Sekolah • '}
                Total: ${filtered.length} Jenis (${filteredUnit} Unit) • Nilai: ${sp56Rupiah(filteredVal)} •
                Dicetak: ${sp56Esc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}
            </p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th style="width:110px;">Kode Aset</th>
                        <th>Nama Barang, Merk & Kategori</th>
                        ${!isKirMode ? '<th style="width:110px;">Ruangan</th>' : ''}
                        <th style="width:52px;" class="col-center">Thn</th>
                        <th style="width:58px;" class="col-center">Jml</th>
                        <th style="width:82px;" class="col-center">Kondisi</th>
                        <th style="width:98px;">Sumber Dana</th>
                        <th style="width:95px;" class="col-right">Total Nilai</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.length === 0 ? `
                        <tr><td colspan="${isKirMode ? 8 : 9}" class="col-center">Belum ada barang inventaris pada lokasi ini.</td></tr>
                    ` : filtered.map((it, idx) => {
                        const jml = Math.max(1, Number(it.jumlah) || 1);
                        const totalRp = jml * (Number(it.hargaSatuan) || 0);
                        return `
                            <tr>
                                <td class="col-center">${idx + 1}</td>
                                <td><strong>${sp56Esc(it.kode)}</strong></td>
                                <td>
                                    <strong>${sp56Esc(it.nama)}</strong>${it.merk ? ' (' + sp56Esc(it.merk) + ')' : ''}<br>
                                    <small>${sp56Esc(it.kategori)}</small>
                                </td>
                                ${!isKirMode ? `<td>${sp56Esc(it.lokasi)}</td>` : ''}
                                <td class="col-center">${sp56Esc(it.tahunPerolehan || '-')}</td>
                                <td class="col-center">${jml} ${sp56Esc(it.satuan || '')}</td>
                                <td class="col-center"><strong>${sp56Esc(spGetKondisiMeta(it.kondisi).label)}</strong></td>
                                <td><small>${sp56Esc(it.sumberDana || '-')}</small></td>
                                <td style="text-align:right;">${totalRp > 0 ? sp56Rupiah(totalRp) : '-'}</td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>

            ${isKirMode ? `
                <div class="ks-sup47-print-dual-sign" style="display:flex; margin-top:26px;">
                    <div>
                        <p>Penanggung Jawab Ruangan,<br>${sp56Esc(st.invFilterRoom)}</p>
                        <div class="ks-pkg-sign-space"></div>
                        <strong>( .......................................... )</strong>
                    </div>
                    <div>
                        <p>Mengetahui,<br>Kepala ${sp56Esc(ctx.school.nama)}</p>
                        <div class="ks-pkg-sign-space"></div>
                        <strong>${sp56Esc(syncedKepsek.nama)}</strong>
                    </div>
                </div>
            ` : `
                <div class="ks-pkg-print-sign">
                    <div>
                        <p>Mengetahui,<br>Kepala ${sp56Esc(ctx.school.nama)}</p>
                        <div class="ks-pkg-sign-space"></div>
                        <strong>${sp56Esc(syncedKepsek.nama)}</strong>
                    </div>
                </div>
            `}
        </section>
    `;
}

// =========================================================
// 4. VIEW B: PENGADAAN BARANG (USULAN -> DITERIMA -> 1-KLIK INVENTARIS)
// =========================================================
function sp56BuildViewPengadaanHTML(sess, ctx, store, procList) {
    const st = window._ksSp56State;
    const q = (st.procSearch || '').trim().toLowerCase();

    const filtered = procList.filter(p => {
        if (st.procFilterStatus !== 'all' && p.status !== st.procFilterStatus) return false;
        if (st.procFilterDana !== 'all' && p.sumberDana !== st.procFilterDana) return false;
        if (q) {
            const hay = `${p.nama} ${p.kategori} ${p.lokasiTujuan} ${p.sumberDana} ${p.keterangan || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const totalBiayaFiltered = filtered.reduce((a, b) => a + (Math.max(1, Number(b.jumlah) || 1) * (Number(b.hargaSatuan) || 0)), 0);
    const totalDiterimaRp = procList
        .filter(p => p.status === 'diterima')
        .reduce((a, b) => a + (Math.max(1, Number(b.jumlah) || 1) * (Number(b.hargaSatuan) || 0)), 0);

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🛒 Pengadaan Barang & Rencana Belanja Sarpras (${filtered.length})</h3>
                        <span class="ks-pf-lock-badge is-locked">🔄 Alur: Usulan → Disetujui → Diterima → Masuk Inventaris</span>
                    </div>
                    <p>Kelola kebutuhan pengadaan barang sekolah. Saat status diubah menjadi <strong>✅ Diterima</strong>, klik <strong>📦 Masukkan ke Inventaris</strong> agar barang otomatis masuk Buku Inventaris beserta kode asetnya.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-primary" onclick="ksSp56BukaModalPengadaan('')">
                        + Tambah Usulan Pengadaan
                    </button>
                    <button type="button" class="ks-btn-outline" onclick="window.print()">
                        🖨️ Cetak Daftar Pengadaan
                    </button>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-sp56-psearch"
                    placeholder="🔍 Cari nama barang pengadaan, ruangan tujuan, atau keterangan..."
                    value="${sp56Esc(st.procSearch)}"
                    oninput="ksSp56SetFilter('procSearch', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksSp56SetFilter('procFilterStatus', this.value)">
                    <option value="all" ${st.procFilterStatus === 'all' ? 'selected' : ''}>Semua Status (${procList.length})</option>
                    ${Object.values(KS_SP56_PROC_STATUS).map(ps => `<option value="${ps.code}" ${st.procFilterStatus === ps.code ? 'selected' : ''}>${ps.ico} ${ps.label}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksSp56SetFilter('procFilterDana', this.value)">
                    <option value="all" ${st.procFilterDana === 'all' ? 'selected' : ''}>Semua Sumber Dana</option>
                    ${KS_SARPRAS_SUMBER_DANA.map(d => `<option value="${sp56Esc(d)}" ${st.procFilterDana === d ? 'selected' : ''}>${sp56Esc(d)}</option>`).join('')}
                </select>
            </div>

            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:28px;">
                    ${procList.length === 0
                        ? 'Belum ada data usulan atau realisasi pengadaan barang. Klik <strong>+ Tambah Usulan Pengadaan</strong> untuk mulai mencatat kebutuhan pengadaan sekolah.'
                        : 'Tidak ada data pengadaan yang cocok dengan filter status atau pencarian Anda.'}
                </div>
            ` : `
                <div class="ks-mv54-finding-stack">
                    ${filtered.map(p => {
                        const ps = KS_SP56_PROC_STATUS[p.status] || KS_SP56_PROC_STATUS.usulan;
                        const pr = KS_SP56_PRIORITAS[p.prioritas] || KS_SP56_PRIORITAS.sedang;
                        const jml = Math.max(1, Number(p.jumlah) || 1);
                        const totalRp = jml * (Number(p.hargaSatuan) || 0);
                        const canTransfer = p.status === 'diterima' && !p.transferredInvId;

                        return `
                            <article class="ks-sp56-proc-card st-${ps.code}">
                                <div class="ks-pk49-card-head" style="margin-bottom:9px;">
                                    <div>
                                        <div class="ks-gtk-name-row">
                                            <span class="ks-sp56-ps-pill ${ps.cls}">${ps.ico} ${sp56Esc(ps.label)}</span>
                                            <span class="ks-mv54-urg-pill ${pr.cls}">${pr.ico} ${sp56Esc(pr.label)}</span>
                                            <span class="ks-group-chip">${sp56Esc(p.sumberDana)}</span>
                                            ${p.transferredInvId ? `<span class="ks-active-pill">📦 Masuk Inventaris (${sp56Esc(p.transferredKode || 'Tercatat')})</span>` : ''}
                                        </div>
                                        <h4 style="margin:6px 0 3px; font-size:0.98rem; color:#0f172a;">
                                            ${sp56Esc(p.nama)} — <span style="color:#059669;">${jml} ${sp56Esc(p.satuan || 'Unit')}</span>
                                        </h4>
                                        <div class="ks-gtk-subline">
                                            <span>📍 Tujuan: <strong>${sp56Esc(p.lokasiTujuan)}</strong></span>
                                            <span>• ${sp56Esc(p.kategori)}</span>
                                            <span>• 📅 ${sp56Esc(sp56FormatTanggal(p.tanggal))}</span>
                                            ${p.vendor ? `<span>• Penyedia: ${sp56Esc(p.vendor)}</span>` : ''}
                                        </div>
                                    </div>

                                    <div style="text-align:right; flex-shrink:0;">
                                        <div style="font-size:1.05rem; font-weight:900; color:#0f172a;">${totalRp > 0 ? sp56Rupiah(totalRp) : 'Belum diestimasi'}</div>
                                        <div class="siswa-cell-sub">${Number(p.hargaSatuan) > 0 ? `${sp56Rupiah(p.hargaSatuan)} / ${sp56Esc(p.satuan || 'unit')}` : ''}</div>
                                    </div>
                                </div>

                                ${p.keterangan ? `<p class="ks-sp55-note" style="margin-bottom:8px;">💬 ${sp56Esc(p.keterangan)}</p>` : ''}

                                <div class="ks-gtk-card-foot" style="margin-top:8px;">
                                    <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                                        ${p.file?.fileId ? `
                                            <button type="button" class="btn-sm btn-soft-neutral"
                                                onclick="EduDocViewer.openModal('${sp56Esc(p.file.fileId)}', 'Dokumen Pengadaan — ${sp56Esc(p.nama)}')">
                                                📎 Lihat Nota/Proposal
                                            </button>
                                        ` : ''}

                                        ${!p.transferredInvId ? `
                                            <select class="form-control ks-sp56-quick-st" title="Ubah Status Cepat"
                                                onchange="ksSp56UbahStatusPengadaan('${sp56Esc(p.id)}', this.value)">
                                                ${Object.values(KS_SP56_PROC_STATUS).map(opt => `<option value="${opt.code}" ${p.status === opt.code ? 'selected' : ''}>Status: ${opt.ico} ${opt.label}</option>`).join('')}
                                            </select>
                                        ` : ''}
                                    </div>

                                    <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                                        ${canTransfer ? `
                                            <button type="button" class="ks-btn-primary" style="padding:6px 13px; font-size:0.79rem;"
                                                onclick="ksSp56TransferKeInventaris('${sp56Esc(p.id)}')">
                                                📦 Masukkan ke Inventaris
                                            </button>
                                        ` : ''}
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="ksSp56BukaModalPengadaan('${sp56Esc(p.id)}')">✏️ Edit</button>
                                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus"
                                            onclick="ksSp56HapusPengadaan('${sp56Esc(p.id)}')">🗑️</button>
                                    </div>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>

                <div class="ks-sp56-table-foot">
                    <span>Total Nilai Pengadaan Ditampilkan: <strong>${sp56Rupiah(totalBiayaFiltered)}</strong></span>
                    <span>Realisasi Diterima Keseluruhan: <strong style="color:#059669;">${sp56Rupiah(totalDiterimaRp)}</strong></span>
                </div>
            `}
        </section>

        <!-- LEMBAR CETAK DAFTAR PENGADAAN BARANG (HEMAT TINTA) -->
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>DAFTAR USULAN & REALISASI PENGADAAN BARANG SARPRAS</h1>
            <h2>${sp56Esc(ctx.school.nama)} (NPSN: ${sp56Esc(ctx.school.npsn)})</h2>
            <p>Total Item: ${filtered.length} • Total Nilai: ${sp56Rupiah(totalBiayaFiltered)} • Dicetak: ${sp56Esc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th>Nama Barang & Lokasi Tujuan</th>
                        <th style="width:62px;" class="col-center">Jml</th>
                        <th style="width:95px;" class="col-right">Harga Satuan</th>
                        <th style="width:105px;" class="col-right">Total Biaya</th>
                        <th style="width:100px;">Sumber Dana</th>
                        <th style="width:90px;" class="col-center">Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.length === 0 ? `
                        <tr><td colspan="7" class="col-center">Belum ada data pengadaan barang.</td></tr>
                    ` : filtered.map((p, i) => {
                        const jml = Math.max(1, Number(p.jumlah) || 1);
                        const totalRp = jml * (Number(p.hargaSatuan) || 0);
                        const ps = KS_SP56_PROC_STATUS[p.status] || KS_SP56_PROC_STATUS.usulan;
                        return `
                            <tr>
                                <td class="col-center">${i + 1}</td>
                                <td>
                                    <strong>${sp56Esc(p.nama)}</strong><br>
                                    <small>${sp56Esc(p.lokasiTujuan)} • ${sp56Esc(p.kategori)}</small>
                                </td>
                                <td class="col-center">${jml} ${sp56Esc(p.satuan || '')}</td>
                                <td style="text-align:right;">${Number(p.hargaSatuan) > 0 ? sp56Rupiah(p.hargaSatuan) : '-'}</td>
                                <td style="text-align:right;"><strong>${totalRp > 0 ? sp56Rupiah(totalRp) : '-'}</strong></td>
                                <td><small>${sp56Esc(p.sumberDana)}</small></td>
                                <td class="col-center"><strong>${sp56Esc(ps.label)}</strong>${p.transferredKode ? `<br><small>${sp56Esc(p.transferredKode)}</small>` : ''}</td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Mengetahui,<br>Kepala ${sp56Esc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${sp56Esc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 5. MODAL TAMBAH / EDIT INVENTARIS BARANG (SIMPAN & KUNCI)
// =========================================================
function ksSp56PickModalFile(file) {
    if (!file || typeof EduFileVault === 'undefined') return;
    const check = EduFileVault.validateFile(file, ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'docx']);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    window._ksSp56State.pendingFile = file;
    const lbl = document.getElementById('sp56-mod-file-lbl');
    if (lbl) lbl.innerHTML = `<strong>✓ Siap disimpan:</strong> ${sp56Esc(file.name)} (${EduFileVault.formatSize(file.size)})`;
}

function ksSp56UpdateAutoKodePreview() {
    if (!window._ksSarprasLastCtx) return;
    const kodeEl = document.getElementById('sp56-inv-kode');
    if (!kodeEl || kodeEl.dataset.manual === '1') return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const kat = document.getElementById('sp56-inv-kat')?.value || KS_SP56_KATEGORI[0].label;
    const thn = document.getElementById('sp56-inv-thn')?.value || String(new Date().getFullYear());
    kodeEl.value = ksSp56GenerateKodeAset(store.inventory, kat, thn);
}

function ksSp56BukaModalInventaris(editId = '') {
    if (!window._ksSarprasLastCtx) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const cur = editId ? (store.inventory || []).find(x => x.id === editId) : null;
    const roomOptions = typeof ksSarprasGetRoomOptions === 'function' ? ksSarprasGetRoomOptions(ctx, store) : ['Ruang Kepala Sekolah'];
    window._ksSp56State.pendingFile = null;

    const defaultKat = cur?.kategori || KS_SP56_KATEGORI[0].label;
    const defaultThn = cur?.tahunPerolehan || String(new Date().getFullYear());
    const defaultKode = cur?.kode || ksSp56GenerateKodeAset(store.inventory, defaultKat, defaultThn);
    const defaultRoom = cur?.lokasi || (window._ksSp56State.invFilterRoom !== 'all' ? window._ksSp56State.invFilterRoom : roomOptions[0]);

    const root = document.getElementById('ks-sarpras-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksSarprasTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 620px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">BUKU INVENTARIS BARANG</span>
                        <h3>${cur ? '✏️ Edit Data Barang Inventaris' : '📦 Tambah Barang Inventaris Baru'}</h3>
                        <p>Kode aset dibuat otomatis dan data langsung muncul pada Kartu Inventaris Ruangan (KIR).</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSarprasTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksSp56SimpanInventaris(event, '${sp56Esc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp56-inv-kode">Kode Aset (Otomatis) *</label>
                                <input type="text" id="sp56-inv-kode" class="form-control"
                                    value="${sp56Esc(defaultKode)}" data-manual="${cur ? '1' : '0'}"
                                    oninput="this.dataset.manual='1'" required>
                            </div>
                            <div class="form-group">
                                <label for="sp56-inv-kat">Kategori *</label>
                                <select id="sp56-inv-kat" class="form-control" required onchange="ksSp56UpdateAutoKodePreview()">
                                    ${KS_SP56_KATEGORI.map(k => `<option value="${sp56Esc(k.label)}" ${defaultKat === k.label ? 'selected' : ''}>${sp56Esc(k.label)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="sp56-inv-thn">Tahun Perolehan *</label>
                                <input type="number" id="sp56-inv-thn" class="form-control" min="1990" max="2040"
                                    value="${sp56Esc(defaultThn)}" oninput="ksSp56UpdateAutoKodePreview()" required>
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sp56-inv-nama">Nama Barang *</label>
                                <input type="text" id="sp56-inv-nama" class="form-control"
                                    placeholder="Contoh: Printer Epson L3250 / Meja Siswa Kayu"
                                    value="${sp56Esc(cur?.nama || '')}" required autofocus>
                            </div>
                            <div class="form-group">
                                <label for="sp56-inv-merk">Merk / Tipe / Spesifikasi</label>
                                <input type="text" id="sp56-inv-merk" class="form-control"
                                    placeholder="Contoh: Epson EcoTank / Kayu Jati"
                                    value="${sp56Esc(cur?.merk || '')}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sp56-inv-room">Lokasi Ruangan (KIR) *</label>
                                <select id="sp56-inv-room" class="form-control" required>
                                    ${roomOptions.map(rm => `<option value="${sp56Esc(rm)}" ${defaultRoom === rm ? 'selected' : ''}>${sp56Esc(rm)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="sp56-inv-kond">Kondisi Barang *</label>
                                <select id="sp56-inv-kond" class="form-control" required>
                                    ${Object.values(KS_SARPRAS_KONDISI).map(k => `<option value="${k.code}" ${(cur?.kondisi || 'baik') === k.code ? 'selected' : ''}>${k.ico} ${k.label}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp56-inv-jml">Jumlah *</label>
                                <input type="number" id="sp56-inv-jml" class="form-control" min="1" value="${sp56Esc(cur?.jumlah || 1)}" required>
                            </div>
                            <div class="form-group">
                                <label for="sp56-inv-sat">Satuan</label>
                                <input type="text" id="sp56-inv-sat" class="form-control" placeholder="Unit / Set / Buah" value="${sp56Esc(cur?.satuan || 'Unit')}">
                            </div>
                            <div class="form-group">
                                <label for="sp56-inv-harga">Harga Satuan (Rp)</label>
                                <input type="number" id="sp56-inv-harga" class="form-control" min="0" step="1000" value="${sp56Esc(cur?.hargaSatuan || 0)}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sp56-inv-dana">Sumber Dana Perolehan</label>
                                <select id="sp56-inv-dana" class="form-control">
                                    ${KS_SARPRAS_SUMBER_DANA.map(d => `<option value="${sp56Esc(d)}" ${(cur?.sumberDana || KS_SARPRAS_SUMBER_DANA[0]) === d ? 'selected' : ''}>${sp56Esc(d)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="sp56-inv-cat">Catatan / Nomor Seri</label>
                                <input type="text" id="sp56-inv-cat" class="form-control" placeholder="Opsional" value="${sp56Esc(cur?.catatan || '')}">
                            </div>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label>Foto Barang / Scan Nota Bukti (Opsional — JPG, PNG, PDF)</label>
                            <div class="ks-kur-dropzone" style="padding:11px;"
                                onclick="document.getElementById('sp56-mod-file-in').click()">
                                <input type="file" id="sp56-mod-file-in" accept=".jpg,.jpeg,.png,.webp,.pdf" style="display:none;"
                                    onchange="ksSp56PickModalFile(this.files[0])">
                                <div id="sp56-mod-file-lbl" class="ks-kur-dz-text" style="font-size:0.78rem;">
                                    ${cur?.file?.name
                                        ? `📎 Tersimpan: <strong>${sp56Esc(cur.file.name)}</strong> (klik untuk ganti)`
                                        : '📎 Klik untuk melampirkan foto fisik barang atau bukti nota'}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksSarprasTutupModal()">Batal</button>
                        <button type="submit" id="btn-sp56-inv-save" class="btn btn-primary">💾 Simpan & Kunci Aset</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

async function ksSp56SimpanInventaris(event, editId) {
    event.preventDefault();
    if (!window._ksSarprasLastCtx) return;
    const { sess, ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    if (!Array.isArray(store.inventory)) store.inventory = [];

    const btn = document.getElementById('btn-sp56-inv-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

    try {
        const idx = editId ? store.inventory.findIndex(x => x.id === editId) : -1;
        const existing = idx !== -1 ? store.inventory[idx] : null;
        let fileMeta = existing?.file || null;

        if (window._ksSp56State.pendingFile && typeof EduFileVault !== 'undefined') {
            const oldId = fileMeta?.fileId || '';
            fileMeta = await EduFileVault.saveFile(window._ksSp56State.pendingFile, {
                schoolId: ctx.school.id,
                category: 'sarpras_inventaris'
            });
            if (oldId && oldId !== fileMeta.fileId) EduFileVault.deleteFile(oldId).catch(() => {});
        }

        const payload = {
            id:             existing?.id || ('inv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
            kode:           (document.getElementById('sp56-inv-kode')?.value || '').trim().toUpperCase(),
            kategori:       document.getElementById('sp56-inv-kat')?.value || KS_SP56_KATEGORI[0].label,
            tahunPerolehan: (document.getElementById('sp56-inv-thn')?.value || String(new Date().getFullYear())).trim(),
            nama:           (document.getElementById('sp56-inv-nama')?.value || '').trim(),
            merk:           (document.getElementById('sp56-inv-merk')?.value || '').trim(),
            lokasi:         document.getElementById('sp56-inv-room')?.value || 'Ruang Kepala Sekolah',
            kondisi:        document.getElementById('sp56-inv-kond')?.value || 'baik',
            jumlah:         Math.max(1, Number(document.getElementById('sp56-inv-jml')?.value || 1)),
            satuan:         (document.getElementById('sp56-inv-sat')?.value || 'Unit').trim(),
            hargaSatuan:    Math.max(0, Number(document.getElementById('sp56-inv-harga')?.value || 0)),
            sumberDana:     document.getElementById('sp56-inv-dana')?.value || KS_SARPRAS_SUMBER_DANA[0],
            catatan:        (document.getElementById('sp56-inv-cat')?.value || '').trim(),
            file:           fileMeta,
            locked:         true,
            updatedAt:      new Date().toISOString()
        };

        if (idx !== -1) store.inventory[idx] = payload;
        else store.inventory.unshift(payload);

        ksSarprasSaveSchoolStore(ctx.school.id, store);
        window._ksSp56State.pendingFile = null;
        if (typeof ksSarprasTutupModal === 'function') ksSarprasTutupModal();

        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Simpan Inventaris Aset', 'Portal Kepala Sekolah', `${payload.kode} — ${payload.nama} (${payload.lokasi})`, sess);
        }
        if (typeof showToast === 'function') showToast(`🔒 Aset "${payload.nama}" (${payload.kode}) disimpan & dikunci.`, 'success');
        if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
    } catch (err) {
        console.error('[Tahap 56 - Simpan Inventaris]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan barang inventaris.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan & Kunci Aset'; }
    }
}

function ksSp56HapusInventaris(invId) {
    if (!window._ksSarprasLastCtx) return;
    if (!confirm('Hapus aset ini dari Buku Inventaris Sekolah?')) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const target = (store.inventory || []).find(x => x.id === invId);
    store.inventory = (store.inventory || []).filter(x => x.id !== invId);
    ksSarprasSaveSchoolStore(ctx.school.id, store);
    if (target?.file?.fileId && typeof EduFileVault !== 'undefined') {
        EduFileVault.deleteFile(target.file.fileId).catch(() => {});
    }
    if (typeof showToast === 'function') showToast('Barang inventaris dihapus.', 'info');
    if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
}

// =========================================================
// 6. MODAL PENGADAAN BARANG & TRANSFER 1-KLIK KE INVENTARIS
// =========================================================
function ksSp56BukaModalPengadaan(editId = '', preset = null) {
    if (!window._ksSarprasLastCtx) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const cur = editId ? (store.procurements || []).find(x => x.id === editId) : null;
    const src = cur || preset || {};
    const roomOptions = typeof ksSarprasGetRoomOptions === 'function' ? ksSarprasGetRoomOptions(ctx, store) : ['Ruang Kepala Sekolah'];
    window._ksSp56State.pendingFile = null;

    const root = document.getElementById('ks-sarpras-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksSarprasTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 620px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#e0f2fe; color:#0369a1;">PENGADAAN BARANG SARPRAS</span>
                        <h3>${cur ? '✏️ Edit Data Pengadaan Barang' : '🛒 Tambah Usulan / Realisasi Pengadaan'}</h3>
                        <p>Bila status diubah menjadi <strong>Diterima</strong>, barang dapat langsung dimasukkan ke Buku Inventaris dengan 1 klik.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSarprasTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksSp56SimpanPengadaan(event, '${sp56Esc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sp56-pr-nama">Nama Barang yang Diadakan *</label>
                                <input type="text" id="sp56-pr-nama" class="form-control"
                                    placeholder="Contoh: Kursi Siswa Kayu / Proyektor Kelas"
                                    value="${sp56Esc(src.nama || '')}" required autofocus>
                            </div>
                            <div class="form-group">
                                <label for="sp56-pr-kat">Kategori *</label>
                                <select id="sp56-pr-kat" class="form-control" required>
                                    ${KS_SP56_KATEGORI.map(k => `<option value="${sp56Esc(k.label)}" ${(src.kategori || KS_SP56_KATEGORI[0].label) === k.label ? 'selected' : ''}>${sp56Esc(k.label)}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp56-pr-jml">Jumlah *</label>
                                <input type="number" id="sp56-pr-jml" class="form-control" min="1"
                                    value="${sp56Esc(src.jumlah || 1)}" oninput="ksSp56CalcProcTotal()" required>
                            </div>
                            <div class="form-group">
                                <label for="sp56-pr-sat">Satuan</label>
                                <input type="text" id="sp56-pr-sat" class="form-control" value="${sp56Esc(src.satuan || 'Unit')}">
                            </div>
                            <div class="form-group">
                                <label for="sp56-pr-harga">Estimasi / Harga Satuan (Rp)</label>
                                <input type="number" id="sp56-pr-harga" class="form-control" min="0" step="1000"
                                    value="${sp56Esc(src.hargaSatuan || 0)}" oninput="ksSp56CalcProcTotal()">
                            </div>
                        </div>

                        <div id="sp56-pr-total-bar" class="ks-pf-sj-meta" style="margin-bottom:12px;">
                            <span>💰 Total Estimasi / Biaya: <strong>${sp56Rupiah((Number(src.jumlah || 1)) * (Number(src.hargaSatuan || 0)))}</strong></span>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp56-pr-room">Ruangan Tujuan *</label>
                                <select id="sp56-pr-room" class="form-control" required>
                                    ${roomOptions.map(rm => `<option value="${sp56Esc(rm)}" ${(src.lokasiTujuan || roomOptions[0]) === rm ? 'selected' : ''}>${sp56Esc(rm)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="sp56-pr-dana">Sumber Dana *</label>
                                <select id="sp56-pr-dana" class="form-control" required>
                                    ${KS_SARPRAS_SUMBER_DANA.map(d => `<option value="${sp56Esc(d)}" ${(src.sumberDana || KS_SARPRAS_SUMBER_DANA[0]) === d ? 'selected' : ''}>${sp56Esc(d)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="sp56-pr-tgl">Tanggal *</label>
                                <input type="date" id="sp56-pr-tgl" class="form-control" value="${sp56Esc(src.tanggal || sp56TodayStr())}" required>
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp56-pr-prio">Prioritas *</label>
                                <select id="sp56-pr-prio" class="form-control" required>
                                    <option value="tinggi" ${(src.prioritas || 'sedang') === 'tinggi' ? 'selected' : ''}>🔴 Tinggi (Mendesak)</option>
                                    <option value="sedang" ${(src.prioritas || 'sedang') === 'sedang' ? 'selected' : ''}>🟠 Sedang</option>
                                    <option value="rendah" ${src.prioritas === 'rendah' ? 'selected' : ''}>🔵 Rendah</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="sp56-pr-st">Status Pengadaan *</label>
                                <select id="sp56-pr-st" class="form-control" required>
                                    ${Object.values(KS_SP56_PROC_STATUS).map(ps => `<option value="${ps.code}" ${(src.status || 'usulan') === ps.code ? 'selected' : ''}>${ps.ico} ${ps.label}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="sp56-pr-vendor">Penyedia / Toko (Opsional)</label>
                                <input type="text" id="sp56-pr-vendor" class="form-control" placeholder="SIPLah / Nama Toko" value="${sp56Esc(src.vendor || '')}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="sp56-pr-ket">Alasan Kebutuhan / Spesifikasi</label>
                            <textarea id="sp56-pr-ket" class="form-control" rows="2" placeholder="Contoh: Penggantian kursi rusak berat di Kelas IV agar rasio duduk tercukupi.">${sp56Esc(src.keterangan || '')}</textarea>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label>Lampiran Proposal / Nota Pembelian (Opsional — PDF, DOCX, JPG, PNG)</label>
                            <div class="ks-kur-dropzone" style="padding:11px;"
                                onclick="document.getElementById('sp56-mod-file-in').click()">
                                <input type="file" id="sp56-mod-file-in" accept=".pdf,.docx,.jpg,.jpeg,.png" style="display:none;"
                                    onchange="ksSp56PickModalFile(this.files[0])">
                                <div id="sp56-mod-file-lbl" class="ks-kur-dz-text" style="font-size:0.78rem;">
                                    ${cur?.file?.name
                                        ? `📎 Tersimpan: <strong>${sp56Esc(cur.file.name)}</strong> (klik untuk ganti)`
                                        : '📎 Klik untuk melampirkan proposal atau nota pembelian'}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksSarprasTutupModal()">Batal</button>
                        <button type="submit" id="btn-sp56-pr-save" class="btn btn-primary">💾 Simpan & Kunci Pengadaan</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}
window.ksSp56BukaModalPengadaan = ksSp56BukaModalPengadaan;

function ksSp56CalcProcTotal() {
    const jml = Math.max(1, Number(document.getElementById('sp56-pr-jml')?.value || 1));
    const hrg = Math.max(0, Number(document.getElementById('sp56-pr-harga')?.value || 0));
    const bar = document.getElementById('sp56-pr-total-bar');
    if (bar) bar.innerHTML = `<span>💰 Total Estimasi / Biaya: <strong>${sp56Rupiah(jml * hrg)}</strong></span>`;
}

async function ksSp56SimpanPengadaan(event, editId) {
    event.preventDefault();
    if (!window._ksSarprasLastCtx) return;
    const { sess, ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    if (!Array.isArray(store.procurements)) store.procurements = [];

    const btn = document.getElementById('btn-sp56-pr-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

    try {
        const idx = editId ? store.procurements.findIndex(x => x.id === editId) : -1;
        const existing = idx !== -1 ? store.procurements[idx] : null;
        let fileMeta = existing?.file || null;

        if (window._ksSp56State.pendingFile && typeof EduFileVault !== 'undefined') {
            const oldId = fileMeta?.fileId || '';
            fileMeta = await EduFileVault.saveFile(window._ksSp56State.pendingFile, {
                schoolId: ctx.school.id,
                category: 'sarpras_pengadaan'
            });
            if (oldId && oldId !== fileMeta.fileId) EduFileVault.deleteFile(oldId).catch(() => {});
        }

        const payload = {
            id:               existing?.id || ('proc_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
            nama:             (document.getElementById('sp56-pr-nama')?.value || '').trim(),
            kategori:         document.getElementById('sp56-pr-kat')?.value || KS_SP56_KATEGORI[0].label,
            jumlah:           Math.max(1, Number(document.getElementById('sp56-pr-jml')?.value || 1)),
            satuan:           (document.getElementById('sp56-pr-sat')?.value || 'Unit').trim(),
            hargaSatuan:      Math.max(0, Number(document.getElementById('sp56-pr-harga')?.value || 0)),
            lokasiTujuan:     document.getElementById('sp56-pr-room')?.value || 'Ruang Kepala Sekolah',
            sumberDana:       document.getElementById('sp56-pr-dana')?.value || KS_SARPRAS_SUMBER_DANA[0],
            tanggal:          document.getElementById('sp56-pr-tgl')?.value || sp56TodayStr(),
            prioritas:        document.getElementById('sp56-pr-prio')?.value || 'sedang',
            status:           document.getElementById('sp56-pr-st')?.value || 'usulan',
            vendor:           (document.getElementById('sp56-pr-vendor')?.value || '').trim(),
            keterangan:       (document.getElementById('sp56-pr-ket')?.value || '').trim(),
            file:             fileMeta,
            transferredInvId: existing?.transferredInvId || '',
            transferredKode:  existing?.transferredKode || '',
            fromDamageId:     existing?.fromDamageId || '',
            locked:           true,
            updatedAt:        new Date().toISOString()
        };

        if (idx !== -1) store.procurements[idx] = payload;
        else store.procurements.unshift(payload);

        ksSarprasSaveSchoolStore(ctx.school.id, store);
        window._ksSp56State.pendingFile = null;
        if (typeof ksSarprasTutupModal === 'function') ksSarprasTutupModal();

        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Simpan Pengadaan Barang', 'Portal Kepala Sekolah', `${payload.nama} (${payload.jumlah} ${payload.satuan} • ${payload.status})`, sess);
        }
        if (typeof showToast === 'function') showToast(`🔒 Pengadaan "${payload.nama}" berhasil disimpan.`, 'success');
        if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
    } catch (err) {
        console.error('[Tahap 56 - Simpan Pengadaan]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan pengadaan barang.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan & Kunci Pengadaan'; }
    }
}

function ksSp56UbahStatusPengadaan(procId, newStatus) {
    if (!window._ksSarprasLastCtx) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const p = (store.procurements || []).find(x => x.id === procId);
    if (!p) return;

    p.status = newStatus;
    p.updatedAt = new Date().toISOString();
    ksSarprasSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') {
        showToast(newStatus === 'diterima'
            ? `✅ "${p.nama}" ditandai Diterima! Klik "📦 Masukkan ke Inventaris" untuk memindahkannya ke Buku Inventaris.`
            : `✓ Status pengadaan "${p.nama}" diperbarui.`, 'success');
    }
    if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
}

function ksSp56TransferKeInventaris(procId) {
    if (!window._ksSarprasLastCtx) return;
    const { sess, ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const p = (store.procurements || []).find(x => x.id === procId);
    if (!p || p.transferredInvId) return;

    if (!Array.isArray(store.inventory)) store.inventory = [];
    const tahun = String(p.tanggal || '').slice(0, 4) || String(new Date().getFullYear());
    const kodeBaru = ksSp56GenerateKodeAset(store.inventory, p.kategori, tahun);
    const invId = 'inv_pr_' + Date.now();
    const nowIso = new Date().toISOString();

    store.inventory.unshift({
        id:             invId,
        kode:           kodeBaru,
        kategori:       p.kategori,
        tahunPerolehan: tahun,
        nama:           p.nama,
        merk:           p.vendor ? `Pengadaan via ${p.vendor}` : 'Pengadaan Baru',
        lokasi:         p.lokasiTujuan,
        kondisi:        'baik',
        jumlah:         Math.max(1, Number(p.jumlah) || 1),
        satuan:         p.satuan || 'Unit',
        hargaSatuan:    Math.max(0, Number(p.hargaSatuan) || 0),
        sumberDana:     p.sumberDana,
        catatan:        `Hasil pengadaan tanggal ${sp56FormatTanggal(p.tanggal)}. ${p.keterangan || ''}`.trim(),
        file:           p.file || null,
        fromProcId:     p.id,
        locked:         true,
        updatedAt:      nowIso
    });

    p.transferredInvId = invId;
    p.transferredKode = kodeBaru;
    p.updatedAt = nowIso;

    ksSarprasSaveSchoolStore(ctx.school.id, store);
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Transfer Pengadaan ke Inventaris', 'Portal Kepala Sekolah', `${kodeBaru} — ${p.nama}`, sess);
    }
    if (typeof showToast === 'function') {
        showToast(`📦 "${p.nama}" berhasil masuk ke Buku Inventaris dengan kode aset ${kodeBaru}!`, 'success');
    }
    if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
}

function ksSp56HapusPengadaan(procId) {
    if (!window._ksSarprasLastCtx) return;
    if (!confirm('Hapus data pengadaan barang ini?')) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const target = (store.procurements || []).find(x => x.id === procId);
    store.procurements = (store.procurements || []).filter(x => x.id !== procId);
    ksSarprasSaveSchoolStore(ctx.school.id, store);

    // Hanya hapus file jika tidak dipakai oleh aset yang sudah ditransfer ke inventaris
    if (target?.file?.fileId && !target.transferredInvId && typeof EduFileVault !== 'undefined') {
        EduFileVault.deleteFile(target.file.fileId).catch(() => {});
    }
    if (typeof showToast === 'function') showToast('Data pengadaan dihapus.', 'info');
    if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
}

// =========================================================
// 7. AKSI SUB-VIEW, FILTER & REGISTRASI SUB-TAB 3 SARPRAS
// =========================================================
function ksSp56SwitchSubView(viewId) {
    window._ksSp56State.subView = viewId === 'pengadaan' ? 'pengadaan' : 'inventaris';
    if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
}
window.ksSp56SwitchSubView = ksSp56SwitchSubView;

function ksSp56SetFilter(key, val) {
    window._ksSp56State[key] = val;
    if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
    if (key === 'invSearch' || key === 'procSearch') {
        const cls = key === 'invSearch' ? '.ks-sp56-isearch' : '.ks-sp56-psearch';
        const inp = document.querySelector(cls);
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

window.KEPSEK_SARPRAS_TAB_RENDERERS = window.KEPSEK_SARPRAS_TAB_RENDERERS || {};
window.KEPSEK_SARPRAS_TAB_RENDERERS.inventaris = function (sess, ctx, pack) {
    return ksSarprasBuildTabInventarisHTML(sess, ctx, pack);
};