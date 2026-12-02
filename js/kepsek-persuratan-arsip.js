/* =========================================================
   TAHAP 62: ARSIP DIGITAL TERPADU, PENCARIAN KILAT, GRAFIK SVG
   KORESPONDENSI BULANAN & DISPOSISI SURAT DI DASHBOARD GURU
   ========================================================= */

const KS_SR62_BULAN = [
    { num: '01', short: 'Jan', label: 'Januari' },
    { num: '02', short: 'Feb', label: 'Februari' },
    { num: '03', short: 'Mar', label: 'Maret' },
    { num: '04', short: 'Apr', label: 'April' },
    { num: '05', short: 'Mei', label: 'Mei' },
    { num: '06', short: 'Jun', label: 'Juni' },
    { num: '07', short: 'Jul', label: 'Juli' },
    { num: '08', short: 'Agt', label: 'Agustus' },
    { num: '09', short: 'Sep', label: 'September' },
    { num: '10', short: 'Okt', label: 'Oktober' },
    { num: '11', short: 'Nov', label: 'November' },
    { num: '12', short: 'Des', label: 'Desember' }
];

window._ksSr62State = {
    scopeYear: 'active',    // 'active' | 'all'
    search: '',
    filterJenis: 'all',     // 'all' | 'masuk' | 'keluar'
    filterBulan: 'all',     // 'all' | '01'..'12'
    filterKlas: 'all',
    filterSifat: 'all',
    filterOdner: 'all',
    filterScan: 'all'       // 'all' | 'with_scan' | 'code_only'
};

// =========================================================
// 1. HELPER PENGGABUNGAN INDEKS ARSIP MASUK & KELUAR
// =========================================================
function sr62ExtractMonth(dateStr) {
    const parts = String(dateStr || '').split('-');
    return (parts[1] && parts[1].length === 2) ? parts[1] : '';
}

function sr62CollectUnifiedArchive(store, scopeYear = 'active') {
    const yearKeys = scopeYear === 'all'
        ? Object.keys(store.years || {}).sort().reverse()
        : [store.activeYear];

    const records = [];
    yearKeys.forEach(yk => {
        const bucket = store.years?.[yk];
        if (!bucket) return;

        (bucket.masuk || []).forEach(m => {
            const refDate = m.tanggalTerima || m.tanggalSurat || '';
            records.push({
                uid: `in_${yk}_${m.id}`,
                id: m.id,
                tahun: yk,
                jenis: 'masuk',
                nomorAgenda: m.nomorAgenda || '',
                nomorSurat: m.nomorSurat || '-',
                klasifikasi: m.klasifikasi || '-',
                tanggal: refDate,
                tanggalSurat: m.tanggalSurat || refDate,
                bulan: sr62ExtractMonth(refDate),
                pihak: m.pengirim || '-',
                perihal: m.perihal || '-',
                sifat: m.sifat || 'biasa',
                status: m.status || 'baru',
                lokasiOdner: (m.lokasiOdner || '').trim(),
                catatan: m.catatan || '',
                tautanInfo: m.balasanKeluarNomor
                    ? `Dibalas: ${m.balasanKeluarNomor}`
                    : (m.disposisiNama ? `Disposisi: ${m.disposisiNama}${m.disposisiStatus === 'selesai' ? ' (✓)' : ''}` : ''),
                file: m.file || null,
                updatedAt: m.updatedAt || ''
            });
        });

        (bucket.keluar || []).forEach(k => {
            const refDate = k.tanggalSurat || '';
            records.push({
                uid: `out_${yk}_${k.id}`,
                id: k.id,
                tahun: yk,
                jenis: 'keluar',
                nomorAgenda: `URUT-${String(k.urut || 0).padStart(3, '0')}`,
                nomorSurat: k.nomorSurat || '-',
                klasifikasi: k.klasifikasi || '-',
                tanggal: refDate,
                tanggalSurat: refDate,
                bulan: sr62ExtractMonth(refDate),
                pihak: k.tujuan || '-',
                perihal: k.perihal || '-',
                sifat: k.sifat || 'biasa',
                status: 'terkirim',
                lokasiOdner: (k.lokasiOdner || '').trim(),
                catatan: k.catatan || '',
                tautanInfo: k.balasanSuratMasukNomor
                    ? `Balasan dari: ${k.balasanSuratMasukNomor}`
                    : (k.pengolah ? `Pengolah: ${k.pengolah}` : ''),
                file: k.file || null,
                updatedAt: k.updatedAt || ''
            });
        });
    });

    records.sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    return records;
}

// =========================================================
// 2. GRAFIK KORESPONDENSI BULANAN SVG (MASUK VS KELUAR JAN–DES)
// =========================================================
function sr62BuildMonthlySvgHTML(yr, activeYear) {
    const countsIn = new Array(12).fill(0);
    const countsOut = new Array(12).fill(0);

    (yr.masuk || []).forEach(m => {
        const idx = parseInt(sr62ExtractMonth(m.tanggalTerima || m.tanggalSurat), 10) - 1;
        if (idx >= 0 && idx < 12) countsIn[idx]++;
    });
    (yr.keluar || []).forEach(k => {
        const idx = parseInt(sr62ExtractMonth(k.tanggalSurat), 10) - 1;
        if (idx >= 0 && idx < 12) countsOut[idx]++;
    });

    const maxVal = Math.max(4, ...countsIn, ...countsOut);
    const W = 680, H = 205;
    const padL = 34, padR = 14, padT = 24, padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const colW = plotW / 12;

    const steps = [0, Math.ceil(maxVal / 2), maxVal];
    const gridHTML = steps.map(v => {
        const y = padT + plotH - (v / maxVal) * plotH;
        return `
            <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />
            <text x="${padL - 7}" y="${y + 4}" text-anchor="end" font-size="9.5" fill="#64748b">${v}</text>
        `;
    }).join('');

    const barsHTML = KS_SR62_BULAN.map((bl, i) => {
        const cx = padL + colW * i + colW / 2;
        const bw = Math.min(14, colW * 0.34);
        const vIn = countsIn[i];
        const vOut = countsOut[i];
        const hIn = (vIn / maxVal) * plotH;
        const hOut = (vOut / maxVal) * plotH;
        const yIn = padT + plotH - hIn;
        const yOut = padT + plotH - hOut;

        return `
            <g>
                <title>${bl.label} ${srEsc(activeYear)} — Surat Masuk: ${vIn} | Surat Keluar: ${vOut}</title>
                <rect x="${cx - bw - 1.5}" y="${yIn}" width="${bw}" height="${vIn > 0 ? Math.max(3, hIn) : 0}" rx="3" fill="#059669" />
                <rect x="${cx + 1.5}" y="${yOut}" width="${bw}" height="${vOut > 0 ? Math.max(3, hOut) : 0}" rx="3" fill="#0284c7" />
                ${(vIn + vOut) > 0 ? `
                    <text x="${cx}" y="${Math.min(yIn, yOut) - 4}" text-anchor="middle" font-size="8.5" font-weight="800" fill="#334155">${vIn + vOut}</text>
                ` : ''}
                <text x="${cx}" y="${padT + plotH + 16}" text-anchor="middle" font-size="9.5" font-weight="700" fill="#475569">${bl.short}</text>
            </g>
        `;
    }).join('');

    return `
        <div class="ks-pd-svg-wrap">
            <svg viewBox="0 0 ${W} ${H}" class="ks-pd-svg" role="img" aria-label="Grafik Korespondensi Bulanan Surat Masuk dan Keluar">
                ${gridHTML}
                ${barsHTML}
                <g transform="translate(${padL}, 11)">
                    <rect x="0" y="-7" width="10" height="8" rx="2" fill="#059669" />
                    <text x="14" y="0" font-size="9.5" fill="#334155" font-weight="700">Surat Masuk (${(yr.masuk || []).length})</text>
                    <rect x="120" y="-7" width="10" height="8" rx="2" fill="#0284c7" />
                    <text x="134" y="0" font-size="9.5" fill="#334155" font-weight="700">Surat Keluar (${(yr.keluar || []).length})</text>
                </g>
            </svg>
        </div>
    `;
}

// =========================================================
// 3. RENDER SUB-TAB 3: ARSIP DIGITAL TERPADU & PENCARIAN KILAT
// =========================================================
function ksSuratBuildTabArsipHTML(sess, ctx, store, yr) {
    const st = window._ksSr62State;
    const allRecords = sr62CollectUnifiedArchive(store, st.scopeYear);

    // Kumpulkan daftar Odner Fisik & Kode Klasifikasi unik dari arsip
    const odnerCounts = new Map();
    const klasCounts = new Map();
    allRecords.forEach(r => {
        const od = r.lokasiOdner || 'Belum Ditentukan Odner';
        odnerCounts.set(od, (odnerCounts.get(od) || 0) + 1);
        const kl = r.klasifikasi || '-';
        klasCounts.set(kl, (klasCounts.get(kl) || 0) + 1);
    });
    const odnerList = Array.from(odnerCounts.entries()).sort((a, b) => b[1] - a[1]);
    const topKlas = Array.from(klasCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 6);

    const q = (st.search || '').trim().toLowerCase();
    const filtered = allRecords.filter(r => {
        if (st.filterJenis !== 'all' && r.jenis !== st.filterJenis) return false;
        if (st.filterBulan !== 'all' && r.bulan !== st.filterBulan) return false;
        if (st.filterKlas !== 'all' && r.klasifikasi !== st.filterKlas) return false;
        if (st.filterSifat !== 'all' && r.sifat !== st.filterSifat) return false;
        if (st.filterOdner !== 'all') {
            const odName = r.lokasiOdner || 'Belum Ditentukan Odner';
            if (odName !== st.filterOdner) return false;
        }
        if (st.filterScan === 'with_scan' && !r.file?.fileId) return false;
        if (st.filterScan === 'code_only' && r.file?.fileId) return false;
        if (q) {
            const hay = `${r.nomorAgenda} ${r.nomorSurat} ${r.klasifikasi} ${r.pihak} ${r.perihal} ${r.lokasiOdner} ${r.catatan} ${r.tautanInfo} ${r.tahun}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const jmlMasukFilt = filtered.filter(r => r.jenis === 'masuk').length;
    const jmlKeluarFilt = filtered.filter(r => r.jenis === 'keluar').length;
    const jmlScanFilt = filtered.filter(r => Boolean(r.file?.fileId)).length;
    const hasActiveFilter = Boolean(
        q || st.filterJenis !== 'all' || st.filterBulan !== 'all' || st.filterKlas !== 'all' ||
        st.filterSifat !== 'all' || st.filterOdner !== 'all' || st.filterScan !== 'all'
    );

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    const allYearCount = Object.keys(store.years || {}).length;

    // A. PANEL GRAFIK KORESPONDENSI BULANAN + PELACAK ODNER FISIK
    const analyticsHTML = `
        <div class="ks-pk49-dash-grid no-print" style="margin-bottom:16px;">
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row"><h3>📊 Grafik Korespondensi Bulanan — Tahun ${srEsc(store.activeYear)}</h3></div>
                        <p>Perbandingan volume pencatatan Surat Masuk dan Surat Keluar per bulan (Jan–Des).</p>
                    </div>
                </div>
                ${sr62BuildMonthlySvgHTML(yr, store.activeYear)}
            </section>

            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row">
                            <h3>📁 Pelacak Lokasi Odner & Kode Klasifikasi</h3>
                        </div>
                        <p>Klik salah satu odner fisik di bawah untuk langsung menyaring surat yang tersimpan di dalamnya.</p>
                    </div>
                </div>

                ${odnerList.length === 0 ? `
                    <div class="ks-pf-empty-box" style="padding:20px;">
                        Belum ada arsip surat tercatat untuk melacak lokasi odner fisik.
                    </div>
                ` : `
                    <div class="ks-sr62-odner-chips">
                        <button type="button" class="ks-sr62-odner-chip ${st.filterOdner === 'all' ? 'active' : ''}"
                            onclick="ksSr62SetFilter('filterOdner', 'all')">
                            🗂️ Semua Odner <strong>(${allRecords.length})</strong>
                        </button>
                        ${odnerList.map(([odName, cnt]) => `
                            <button type="button" class="ks-sr62-odner-chip ${st.filterOdner === odName ? 'active' : ''}"
                                onclick="ksSr62SetFilter('filterOdner', '${srEsc(odName.replace(/'/g, "\\'"))}')">
                                📁 ${srEsc(odName)} <strong>(${cnt})</strong>
                            </button>
                        `).join('')}
                    </div>

                    ${topKlas.length > 0 ? `
                        <div class="ks-sr62-klas-strip">
                            <span class="siswa-cell-sub" style="font-weight:800; color:#475569;">Kode Terbanyak:</span>
                            ${topKlas.map(([kl, cnt]) => `
                                <button type="button" class="ks-sr62-klas-mini ${st.filterKlas === kl ? 'active' : ''}"
                                    onclick="ksSr62SetFilter('filterKlas', '${st.filterKlas === kl ? 'all' : srEsc(kl)}')">
                                    <code>${srEsc(kl)}</code> (${cnt})
                                </button>
                            `).join('')}
                        </div>
                    ` : ''}
                `}
            </section>
        </div>
    `;

    // B. MESIN PENCARIAN KILAT & TABEL INDEKS ARSIP DIGITAL TERPADU
    const searchAndTableHTML = `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🗄️ Arsip Digital Kode Surat Masuk & Keluar (${filtered.length} Arsip)</h3>
                        <span class="ks-pf-lock-badge is-locked">
                            📥 ${jmlMasukFilt} Masuk • 📤 ${jmlKeluarFilt} Keluar • 📎 ${jmlScanFilt} Scan
                        </span>
                    </div>
                    <p>Cari cepat berdasarkan kode klasifikasi, nomor surat, nomor agenda, instansi, perihal, maupun nama map/odner fisik.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    ${allYearCount > 1 ? `
                        <div class="ks-pk50-st-toggle">
                            <button type="button" class="ks-pk50-stbtn ${st.scopeYear === 'active' ? 'active st-d' : ''}"
                                onclick="ksSr62SetFilter('scopeYear', 'active')">Tahun ${srEsc(store.activeYear)}</button>
                            <button type="button" class="ks-pk50-stbtn ${st.scopeYear === 'all' ? 'active st-r' : ''}"
                                onclick="ksSr62SetFilter('scopeYear', 'all')">Semua Tahun (${allYearCount})</button>
                        </div>
                    ` : ''}
                    <button type="button" class="ks-btn-primary" onclick="window.print()">
                        🖨️ Cetak Indeks Arsip
                    </button>
                </div>
            </div>

            <!-- Baris Pencarian Utama -->
            <div class="ks-gtk-filter-row" style="margin-bottom:10px;">
                <input type="text" class="form-control ks-gtk-search ks-sr62-search"
                    placeholder="🔍 Ketik kode surat (misal 421.2 / 001), nomor agenda, nama instansi, perihal, atau odner fisik..."
                    value="${srEsc(st.search)}"
                    oninput="ksSr62SetFilter('search', this.value)">

                ${hasActiveFilter ? `
                    <button type="button" class="btn-sm btn-soft-neutral" style="white-space:nowrap;" onclick="ksSr62ResetFilter()">
                        ↺ Reset Filter
                    </button>
                ` : ''}
            </div>

            <!-- Baris Filter Multi-Dimensi -->
            <div class="ks-sr62-filter-grid">
                <select class="form-control" onchange="ksSr62SetFilter('filterJenis', this.value)">
                    <option value="all" ${st.filterJenis === 'all' ? 'selected' : ''}>Semua Jenis (${allRecords.length})</option>
                    <option value="masuk" ${st.filterJenis === 'masuk' ? 'selected' : ''}>📥 Surat Masuk Saja</option>
                    <option value="keluar" ${st.filterJenis === 'keluar' ? 'selected' : ''}>📤 Surat Keluar Saja</option>
                </select>

                <select class="form-control" onchange="ksSr62SetFilter('filterBulan', this.value)">
                    <option value="all" ${st.filterBulan === 'all' ? 'selected' : ''}>Semua Bulan (Jan–Des)</option>
                    ${KS_SR62_BULAN.map(b => `<option value="${b.num}" ${st.filterBulan === b.num ? 'selected' : ''}>${b.label}</option>`).join('')}
                </select>

                <select class="form-control" onchange="ksSr62SetFilter('filterKlas', this.value)">
                    <option value="all" ${st.filterKlas === 'all' ? 'selected' : ''}>Semua Kode Klasifikasi</option>
                    ${Array.from(klasCounts.keys()).sort().map(kl => `<option value="${srEsc(kl)}" ${st.filterKlas === kl ? 'selected' : ''}>Kode ${srEsc(kl)} (${klasCounts.get(kl)})</option>`).join('')}
                </select>

                <select class="form-control" onchange="ksSr62SetFilter('filterSifat', this.value)">
                    <option value="all" ${st.filterSifat === 'all' ? 'selected' : ''}>Semua Sifat Surat</option>
                    ${Object.values(KS_SURAT_SIFAT).map(sf => `<option value="${sf.code}" ${st.filterSifat === sf.code ? 'selected' : ''}>${sf.ico} ${sf.short}</option>`).join('')}
                </select>

                <select class="form-control" onchange="ksSr62SetFilter('filterScan', this.value)">
                    <option value="all" ${st.filterScan === 'all' ? 'selected' : ''}>Semua Lampiran</option>
                    <option value="with_scan" ${st.filterScan === 'with_scan' ? 'selected' : ''}>📎 Ada File Scan</option>
                    <option value="code_only" ${st.filterScan === 'code_only' ? 'selected' : ''}>🏷️ Hanya Catatan Kode</option>
                </select>
            </div>

            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:28px; margin-top:12px;">
                    ${allRecords.length === 0
                        ? `Belum ada kode Surat Masuk maupun Surat Keluar pada Arsip Digital Tahun ${srEsc(store.activeYear)}.`
                        : 'Tidak ditemukan kode surat yang cocok dengan kriteria pencarian Anda.'}
                </div>
            ` : `
                <div class="table-responsive" style="margin-top:13px;">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:94px;" class="col-center">Jenis & Thn</th>
                                <th style="min-width:190px;">Kode & Nomor Surat</th>
                                <th style="min-width:215px;">Perihal & Instansi</th>
                                <th style="width:105px;">Tanggal</th>
                                <th style="width:145px;">Odner Fisik & Tautan</th>
                                <th style="width:130px;" class="col-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filtered.map(r => {
                                const isIn = r.jenis === 'masuk';
                                const sf = KS_SURAT_SIFAT[r.sifat] || KS_SURAT_SIFAT.biasa;
                                return `
                                    <tr>
                                        <td class="col-center">
                                            <span class="ks-sr62-dir-pill ${isIn ? 'dir-in' : 'dir-out'}">
                                                ${isIn ? '📥 Masuk' : '📤 Keluar'}
                                            </span>
                                            <div class="siswa-cell-sub" style="margin-top:3px;">${srEsc(r.tahun)}</div>
                                        </td>
                                        <td>
                                            <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                                                <code class="ks-sp56-code-badge">${srEsc(r.nomorSurat)}</code>
                                                <button type="button" class="ks-sr61-copy-mini" title="Salin Nomor Surat"
                                                    onclick="ksSuratSalinNomor('${encodeURIComponent(r.nomorSurat)}')">📋</button>
                                            </div>
                                            <div class="siswa-cell-sub" style="margin-top:3px;">
                                                Kode <strong>${srEsc(r.klasifikasi)}</strong> • ${srEsc(r.nomorAgenda)}
                                            </div>
                                        </td>
                                        <td>
                                            <strong style="color:#0f172a;">${srEsc(r.perihal)}</strong>
                                            <div class="siswa-cell-sub">
                                                ${isIn ? 'Dari:' : 'Kepada:'} <strong>${srEsc(r.pihak)}</strong>
                                                • <span class="ks-sr61-sf-pill ${sf.cls}">${sf.ico} ${sf.short}</span>
                                            </div>
                                            ${r.catatan ? `<div class="siswa-cell-sub">📝 ${srEsc(r.catatan)}</div>` : ''}
                                        </td>
                                        <td>
                                            <strong>${srEsc(srFormatTanggal(r.tanggal))}</strong>
                                        </td>
                                        <td>
                                            <div style="font-size:0.79rem; color:#0f172a;">
                                                ${r.lokasiOdner ? `📁 <strong>${srEsc(r.lokasiOdner)}</strong>` : '<span class="ks-pf-empty-txt">Belum atur odner</span>'}
                                            </div>
                                            ${r.tautanInfo ? `<div class="siswa-cell-sub" style="color:#0369a1; margin-top:2px;">${srEsc(r.tautanInfo)}</div>` : ''}
                                        </td>
                                        <td class="col-center">
                                            <div style="display:inline-flex; gap:4px; flex-wrap:wrap; justify-content:center;">
                                                ${r.file?.fileId ? `
                                                    <button type="button" class="btn-sm btn-soft-primary" title="Baca File Scan"
                                                        onclick="EduDocViewer.openModal('${srEsc(r.file.fileId)}', '${srEsc(r.nomorSurat)} — ${srEsc(r.perihal)}')">
                                                        👁️ Scan
                                                    </button>
                                                ` : ''}
                                                ${r.tahun === store.activeYear ? `
                                                    <button type="button" class="btn-sm btn-soft-neutral" title="Edit di Buku Agenda"
                                                        onclick="${isIn ? `ksSuratBukaModalMasuk('${srEsc(r.id)}')` : `ksSuratBukaModalKeluar('${srEsc(r.id)}', null)`}">
                                                        ✏️
                                                    </button>
                                                ` : ''}
                                            </div>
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

    // C. LEMBAR CETAK INDEKS ARSIP DIGITAL GABUNGAN (HEMAT TINTA)
    const printHTML = `
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>INDEKS ARSIP DIGITAL KODE SURAT MASUK & SURAT KELUAR</h1>
            <h2>${srEsc(ctx.school.nama)} (NPSN: ${srEsc(ctx.school.npsn)})</h2>
            <p>
                Cakupan: <strong>${st.scopeYear === 'all' ? 'Lintas Semua Tahun' : 'Tahun ' + srEsc(store.activeYear)}</strong> •
                Total: ${filtered.length} Arsip (${jmlMasukFilt} Masuk • ${jmlKeluarFilt} Keluar • ${jmlScanFilt} Berkas Scan) •
                Dicetak: ${srEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}
            </p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th style="width:56px;" class="col-center">Jenis</th>
                        <th style="width:74px;">Tanggal</th>
                        <th style="width:145px;">Nomor & Kode Surat</th>
                        <th style="width:125px;">Pengirim / Tujuan</th>
                        <th>Perihal Ringkas</th>
                        <th style="width:105px;">Lokasi Odner</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.length === 0 ? `
                        <tr><td colspan="7" class="col-center">Belum ada arsip kode surat tercatat.</td></tr>
                    ` : filtered.map((r, i) => `
                        <tr>
                            <td class="col-center">${i + 1}</td>
                            <td class="col-center"><strong>${r.jenis === 'masuk' ? 'MASUK' : 'KELUAR'}</strong></td>
                            <td>${srEsc(srFormatTanggal(r.tanggal))}</td>
                            <td><strong>${srEsc(r.nomorSurat)}</strong><br><small>Kode: ${srEsc(r.klasifikasi)} • ${srEsc(r.nomorAgenda)}</small></td>
                            <td>${srEsc(r.pihak)}</td>
                            <td><strong>${srEsc(r.perihal)}</strong>${r.tautanInfo ? `<br><small>${srEsc(r.tautanInfo)}</small>` : ''}</td>
                            <td><small>${srEsc(r.lokasiOdner || '-')}</small></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Mengetahui,<br>Kepala ${srEsc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${srEsc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;

    return analyticsHTML + searchAndTableHTML + printHTML;
}

function ksSr62SetFilter(key, val) {
    window._ksSr62State[key] = val;
    if (typeof ksSuratRefreshUI === 'function') ksSuratRefreshUI();
    if (key === 'search') {
        const inp = document.querySelector('.ks-sr62-search');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksSr62ResetFilter() {
    window._ksSr62State = {
        ...window._ksSr62State,
        search: '',
        filterJenis: 'all',
        filterBulan: 'all',
        filterKlas: 'all',
        filterSifat: 'all',
        filterOdner: 'all',
        filterScan: 'all'
    };
    if (typeof ksSuratRefreshUI === 'function') ksSuratRefreshUI();
}

// =========================================================
// 4. SINKRONISASI DISPOSISI SURAT MASUK DI DASHBOARD GURU
// =========================================================
function sr62CollectDisposisiForGuru(schoolId, userId) {
    if (typeof ksSuratGetSchoolStore !== 'function' || !schoolId || !userId) return [];
    const store = ksSuratGetSchoolStore(schoolId);
    const items = [];

    Object.entries(store.years || {}).forEach(([yrKey, bucket]) => {
        (bucket.masuk || []).forEach(m => {
            if (m.disposisiUserId === userId) {
                items.push({ ...m, _yearKey: yrKey });
            }
        });
    });

    items.sort((a, b) => {
        const aDone = a.disposisiStatus === 'selesai' || a.status === 'selesai' ? 1 : 0;
        const bDone = b.disposisiStatus === 'selesai' || b.status === 'selesai' ? 1 : 0;
        if (aDone !== bDone) return aDone - bDone;
        return String(b.tanggalTerima || '').localeCompare(String(a.tanggalTerima || ''));
    });

    return items;
}

function sisipkanPitaDisposisiSuratDiDashboardGuru() {
    try {
        const path = window.location.hash.replace(/^#/, '').split('?')[0];
        if (path !== '/guru/dashboard') return;

        const sess = typeof getSesiGuruAktifUntukPresensi === 'function'
            ? getSesiGuruAktifUntukPresensi()
            : null;
        if (!sess || !sess.userId || !sess.schoolId) return;

        const main = document.querySelector('#app main') || document.querySelector('.guru-main');
        if (!main) return;

        document.getElementById('guru-disp62-strip')?.remove();

        const myDisps = sr62CollectDisposisiForGuru(sess.schoolId, sess.userId);
        if (myDisps.length === 0) return;

        const aktifList = myDisps.filter(d => d.disposisiStatus !== 'selesai' && d.status !== 'selesai');
        const selesaiCount = myDisps.length - aktifList.length;
        const mendesakCount = aktifList.filter(d => {
            if (d.sifat === 'segera') return true;
            const dl = d.tenggat ? srDiffDays(d.tenggat) : null;
            return dl !== null && dl <= 3;
        }).length;

        const strip = document.createElement('section');
        strip.id = 'guru-disp62-strip';
        strip.className = `guru-disp62-strip no-print ${aktifList.length === 0 ? 'is-all-done' : (mendesakCount > 0 ? 'is-urgent' : '')}`;
        strip.innerHTML = `
            <div class="guru-att-left">
                <span class="guru-att-ico">📨</span>
                <div>
                    <strong>Disposisi Surat Masuk dari Kepala Sekolah — ${aktifList.length > 0 ? `${aktifList.length} Tugas Surat Aktif` : 'Seluruh Disposisi Selesai'}</strong>
                    <span>
                        Total ${myDisps.length} disposisi • ${selesaiCount} sudah dikonfirmasi selesai
                        ${mendesakCount > 0 ? ` • <strong style="display:inline; color:#b91c1c;">⏰ ${mendesakCount} mendesak / mendekati tenggat</strong>` : ''}
                    </span>
                </div>
            </div>
            <div class="guru-att-right">
                <button type="button" class="ks-btn-primary" style="padding:7px 14px; font-size:0.8rem;"
                    onclick="ksSr62BukaModalDisposisiGuru()">
                    📋 Lihat & Konfirmasi Disposisi
                </button>
            </div>
        `;

        const anchor =
            document.getElementById('guru-bendahara60-strip') ||
            document.getElementById('guru-rtl54-strip') ||
            document.getElementById('guru-proker50-strip') ||
            document.getElementById('guru-sup46-reminder-strip') ||
            document.getElementById('guru-setor-kur45-strip') ||
            document.getElementById('guru-daily-att-widget');

        if (anchor && anchor.parentNode === main) {
            anchor.insertAdjacentElement('afterend', strip);
        } else {
            main.prepend(strip);
        }
    } catch (err) {
        console.error('[Tahap 62 - Pita Disposisi Guru]', err);
    }
}

function ksSr62TutupModalDisposisiGuru() {
    document.getElementById('sr62-guru-disp-modal-root')?.remove();
}

function ksSr62BukaModalDisposisiGuru(selectedKey = '') {
    const sess = typeof getSesiGuruAktifUntukPresensi === 'function' ? getSesiGuruAktifUntukPresensi() : null;
    if (!sess) return;

    const isReadOnly = typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive();
    const myDisps = sr62CollectDisposisiForGuru(sess.schoolId, sess.userId);
    if (myDisps.length === 0) return;

    const getKey = (d) => `${d._yearKey}::${d.id}`;
    const activeItem = (selectedKey && myDisps.find(d => getKey(d) === selectedKey)) || myDisps[0];
    const isDone = activeItem.disposisiStatus === 'selesai' || activeItem.status === 'selesai';
    const sf = KS_SURAT_SIFAT[activeItem.sifat] || KS_SURAT_SIFAT.biasa;

    let root = document.getElementById('sr62-guru-disp-modal-root');
    if (!root) {
        root = document.createElement('div');
        root.id = 'sr62-guru-disp-modal-root';
        document.body.appendChild(root);
    }

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksSr62TutupModalDisposisiGuru()">
            <div class="modal-box adm-modal-compact" style="max-width: 630px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">DISPOSISI SURAT MASUK</span>
                        <h3>📨 Tugas Disposisi untuk ${srEsc(sess.nama)}</h3>
                        <p>Baca instruksi Kepala Sekolah dan konfirmasi setelah tugas surat selesai dilaksanakan.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSr62TutupModalDisposisiGuru()">✕</button>
                </div>

                <div class="adm-modal-scroll" style="padding:6px 2px;">
                    ${myDisps.length > 1 ? `
                        <div class="ks-pd42-subpills" style="margin-bottom:12px;">
                            ${myDisps.map((d, i) => `
                                <button type="button" class="ks-pd42-pill ${getKey(d) === getKey(activeItem) ? 'active' : ''}"
                                    onclick="ksSr62BukaModalDisposisiGuru('${srEsc(getKey(d))}')">
                                    ${d.disposisiStatus === 'selesai' ? '✓ ' : ''}${i + 1}. ${srEsc(d.perihal.slice(0, 24))}${d.perihal.length > 24 ? '...' : ''}
                                </button>
                            `).join('')}
                        </div>
                    ` : ''}

                    <div class="ks-pf-subbox" style="margin-top:0; margin-bottom:12px;">
                        <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:7px;">
                            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                                <code class="ks-sp56-code-badge">${srEsc(activeItem.nomorAgenda)}</code>
                                <span class="ks-sr61-sf-pill ${sf.cls}">${sf.ico} ${sf.label}</span>
                            </div>
                            ${activeItem.tenggat ? `<span class="ks-pk49-due-pill is-soon">⏰ Batas: ${srEsc(srFormatTanggal(activeItem.tenggat))}</span>` : ''}
                        </div>

                        <strong style="display:block; font-size:0.96rem; color:#0f172a; margin-bottom:3px;">${srEsc(activeItem.perihal)}</strong>
                        <div class="siswa-cell-sub">Nomor Surat: <strong>${srEsc(activeItem.nomorSurat)}</strong> • Dari: <strong>${srEsc(activeItem.pengirim)}</strong></div>
                        <div class="siswa-cell-sub">Tanggal Surat: ${srEsc(srFormatTanggal(activeItem.tanggalSurat))} • Diterima: ${srEsc(srFormatTanggal(activeItem.tanggalTerima))}</div>

                        <div class="ks-att-cross-alert" style="margin-top:10px; margin-bottom:0;">
                            📌 <strong>Instruksi Kepala Sekolah:</strong> ${srEsc(activeItem.disposisiInstruksi || 'Mohon ditindaklanjuti sesuai perihal surat.')}
                        </div>
                    </div>

                    ${activeItem.file?.fileId ? `
                        <div class="ks-kur-doc-bar" style="margin-bottom:12px;">
                            <span class="ks-kur-file-chip">📎 Scan Surat: <strong>${srEsc(activeItem.file.name)}</strong></span>
                            <button type="button" class="btn-sm btn-soft-primary"
                                onclick="EduDocViewer.openModal('${srEsc(activeItem.file.fileId)}', 'Scan ${srEsc(activeItem.nomorSurat)}')">
                                👁️ Baca Scan Surat
                            </button>
                        </div>
                    ` : ''}

                    ${isDone ? `
                        <div class="ks-kur44-clean-banner" style="margin-bottom:0;">
                            ✅ <strong>Disposisi Telah Dilaksanakan</strong>
                            ${activeItem.disposisiDoneAt ? ` (${srEsc(srFormatWaktu(activeItem.disposisiDoneAt))})` : ''}.
                            ${activeItem.disposisiCatatanGuru ? `<div style="margin-top:4px; color:#0f172a;">💬 Catatan Anda: ${srEsc(activeItem.disposisiCatatanGuru)}</div>` : ''}
                        </div>
                    ` : (isReadOnly ? `
                        <div class="ks-pf-empty-box">🔒 Konfirmasi dinonaktifkan selama Mode Pemantauan Kepala Sekolah.</div>
                    ` : `
                        <form onsubmit="ksSr62KonfirmasiDisposisiGuru(event, '${srEsc(activeItem._yearKey)}', '${srEsc(activeItem.id)}')">
                            <div class="form-group" style="margin-bottom:11px;">
                                <label for="sr62-gr-cat">Catatan Pelaksanaan / Laporan Singkat untuk Kepala Sekolah *</label>
                                <textarea id="sr62-gr-cat" class="form-control" rows="2" required
                                    placeholder="Contoh: Sudah menghadiri rapat sosialisasi dan berkas materi telah diserahkan ke kantor.">${srEsc(activeItem.disposisiCatatanGuru || '')}</textarea>
                            </div>
                            <button type="submit" class="ks-btn-primary" style="width:100%;">
                                ✅ Konfirmasi Disposisi Sudah Dilaksanakan
                            </button>
                        </form>
                    `)}
                </div>

                <div class="modal-actions adm-modal-footer-sticky">
                    <button type="button" class="btn btn-secondary" onclick="ksSr62TutupModalDisposisiGuru()">Tutup</button>
                </div>
            </div>
        </div>
    `;
}

function ksSr62KonfirmasiDisposisiGuru(event, yearKey, inId) {
    event.preventDefault();
    if (typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive()) {
        if (typeof ksMonitorNotifyBlocked === 'function') ksMonitorNotifyBlocked();
        return;
    }

    const sess = typeof getSesiGuruAktifUntukPresensi === 'function' ? getSesiGuruAktifUntukPresensi() : null;
    if (!sess) return;

    const catatan = (document.getElementById('sr62-gr-cat')?.value || '').trim();
    if (!catatan) return;

    const store = ksSuratGetSchoolStore(sess.schoolId);
    const bucket = store.years?.[yearKey];
    const target = (bucket?.masuk || []).find(m => m.id === inId);
    if (!target) return;

    const nowIso = new Date().toISOString();
    target.disposisiStatus = 'selesai';
    target.disposisiCatatanGuru = catatan;
    target.disposisiDoneAt = nowIso;
    if (target.status === 'didisposisi' || target.status === 'baru') {
        target.status = 'selesai';
    }
    target.updatedAt = nowIso;

    ksSuratSaveSchoolStore(sess.schoolId, store);

    if (typeof gtkLogRecordActivity === 'function') {
        gtkLogRecordActivity(
            sess.schoolId, sess.userId, sess.nama, sess.subRole || 'Guru',
            'Konfirmasi Disposisi Surat', 'Administrasi & Persuratan',
            `${target.nomorAgenda}: ${target.perihal}`
        );
    }

    if (typeof showToast === 'function') {
        showToast('✅ Konfirmasi pelaksanaan disposisi berhasil dikirim ke Portal Kepala Sekolah!', 'success');
    }
    ksSr62TutupModalDisposisiGuru();
    sisipkanPitaDisposisiSuratDiDashboardGuru();
}

// =========================================================
// 5. DAFTARKAN SUB-TAB 3 ARSIP DIGITAL & HOOK DASHBOARD GURU
// =========================================================
window.KEPSEK_SURAT_TAB_RENDERERS = window.KEPSEK_SURAT_TAB_RENDERERS || {};
window.KEPSEK_SURAT_TAB_RENDERERS.arsip = function (sess, ctx, store, yr) {
    return ksSuratBuildTabArsipHTML(sess, ctx, store, yr);
};

window.addEventListener('hashchange', () => {
    setTimeout(sisipkanPitaDisposisiSuratDiDashboardGuru, 310);
});

window.addEventListener('DOMContentLoaded', () => {
    setTimeout(sisipkanPitaDisposisiSuratDiDashboardGuru, 320);
});