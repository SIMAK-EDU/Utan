/* =========================================================
   TAHAP 57: LAPORAN KERUSAKAN (FOTO BEFORE) & PEMELIHARAAN
   FASILITAS (FOTO AFTER) — SIKLUS CLOSED-LOOP SARPRAS
   - SINKRON OTOMATIS KONDISI RUANG KELAS / FASILITAS / INVENTARIS
   - KONVERSI 1-KLIK: KERUSAKAN -> PEMELIHARAAN ATAU PENGADAAN
   - PERBANDINGAN VISUAL FOTO BEFORE VS AFTER (EduFileVault)
   - CETAK LAPORAN KERUSAKAN & BERITA ACARA PEMELIHARAAN
   ========================================================= */

const KS_SP57_BAHAYA = {
    darurat: { code: 'darurat', label: 'Darurat / Berbahaya', short: 'Darurat', cls: 'mv54-urg-kritis', ico: '🔴' },
    segera:  { code: 'segera',  label: 'Segera Ditangani',    short: 'Segera',  cls: 'mv54-urg-tinggi', ico: '🟠' },
    rutin:   { code: 'rutin',   label: 'Rutin / Terjadwal',   short: 'Rutin',   cls: 'mv54-urg-sedang', ico: '🔵' }
};

const KS_SP57_DMG_STATUS = {
    terbuka:   { code: 'terbuka',   label: 'Terbuka (Menunggu)', cls: 'sp57-ds-open', ico: '⏳' },
    ditangani: { code: 'ditangani', label: 'Sedang Ditangani',   cls: 'sp57-ds-prog', ico: '🔧' },
    selesai:   { code: 'selesai',   label: 'Selesai Diperbaiki', cls: 'sp57-ds-done', ico: '✅' }
};

const KS_SP57_MAINT_JENIS = [
    'Perbaikan Kerusakan',
    'Pemeliharaan Berkala / Rutin',
    'Rehabilitasi Ringan & Pengecatan',
    'Servis Peralatan TIK / Elektronik',
    'Perawatan Sanitasi, Air & Listrik',
    'Perawatan Taman & Lingkungan Sekolah'
];

const KS_SP57_MAINT_STATUS = {
    dijadwalkan: { code: 'dijadwalkan', label: 'Dijadwalkan',       cls: 'sp56-ps-ok',   ico: '🗓️' },
    dikerjakan:  { code: 'dikerjakan',  label: 'Sedang Dikerjakan', cls: 'sp56-ps-beli', ico: '🔧' },
    selesai:     { code: 'selesai',     label: 'Selesai',           cls: 'sp56-ps-done', ico: '✅' }
};

window._ksSp57State = {
    subView: 'kerusakan', // 'kerusakan' | 'pemeliharaan'
    dmgSearch: '',
    dmgFilterBahaya: 'all',
    dmgFilterStatus: 'all',
    mntSearch: '',
    mntFilterStatus: 'all',
    mntFilterDana: 'all',
    pendingBeforeFile: null,
    pendingAfterFile: null
};

const ksSp57ThumbUrls = new Set();

// =========================================================
// 1. HELPER FORMAT, THUMBNAIL & SINKRONISASI OBJEK ASET
// =========================================================
function sp57Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sp57Rupiah(num) {
    if (typeof sp56Rupiah === 'function') return sp56Rupiah(num);
    return 'Rp ' + Math.round(Number(num) || 0).toLocaleString('id-ID');
}

function sp57TodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function sp57FormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    return dateStr;
}

function sp57RevokeThumbs() {
    ksSp57ThumbUrls.forEach(u => {
        try { URL.revokeObjectURL(u); } catch (e) {}
    });
    ksSp57ThumbUrls.clear();
}

function sp57IsFileSharedInStore(store, fileId, ignoreId = '') {
    if (!fileId) return false;
    let count = 0;
    (store.damages || []).forEach(d => {
        if (d.id === ignoreId) return;
        if (d.fotoBefore?.fileId === fileId || d.fotoAfter?.fileId === fileId) count++;
    });
    (store.maintenances || []).forEach(m => {
        if (m.id === ignoreId) return;
        if (m.fotoBefore?.fileId === fileId || m.fotoAfter?.fileId === fileId) count++;
    });
    (store.procurements || []).forEach(p => {
        if (p.file?.fileId === fileId) count++;
    });
    (store.inventory || []).forEach(i => {
        if (i.file?.fileId === fileId) count++;
    });
    return count > 0;
}

// Kumpulkan seluruh objek Sarpras (Ruang Kelas, Perpus, Fasilitas, Inventaris) untuk ditautkan
function sp57CollectTargetAssets(ctx, store) {
    const groups = {
        kelas: [],
        perpus: [],
        fasilitas: [],
        inventaris: []
    };

    (ctx.classes || []).forEach(c => {
        const saved = store.classrooms?.[c.id];
        const label = saved?.namaRuang || `Ruang ${c.namaKelas}`;
        groups.kelas.push({
            key: `kelas::${c.id}`,
            type: 'kelas',
            id: c.id,
            label,
            lokasi: label
        });
    });

    (store.extraClassrooms || []).forEach(ec => {
        groups.kelas.push({
            key: `kelas_extra::${ec.id}`,
            type: 'kelas_extra',
            id: ec.id,
            label: ec.namaRuang || 'Ruang Tambahan',
            lokasi: ec.namaRuang || 'Ruang Tambahan'
        });
    });

    const libName = store.library?.namaRuang || 'Perpustakaan Sekolah';
    groups.perpus.push({
        key: 'perpus::library',
        type: 'perpus',
        id: 'library',
        label: libName,
        lokasi: libName
    });

    (store.facilities || []).forEach(f => {
        groups.fasilitas.push({
            key: `fasilitas::${f.id}`,
            type: 'fasilitas',
            id: f.id,
            label: `${f.nama} (${f.kategori})`,
            lokasi: f.nama
        });
    });

    (store.inventory || []).forEach(inv => {
        groups.inventaris.push({
            key: `inventaris::${inv.id}`,
            type: 'inventaris',
            id: inv.id,
            label: `[${inv.kode}] ${inv.nama} — ${inv.lokasi}`,
            lokasi: inv.lokasi,
            namaSingkat: inv.nama
        });
    });

    return groups;
}

function sp57BuildTargetSelectHTML(groups, selectedKey = '') {
    let html = `<option value="umum::" ${!selectedKey || selectedKey === 'umum::' ? 'selected' : ''}>🏫 Objek / Area Umum (Input Manual)</option>`;

    if (groups.kelas.length > 0) {
        html += `<optgroup label="🏫 Ruang Kelas">`;
        groups.kelas.forEach(it => {
            html += `<option value="${sp57Esc(it.key)}" data-lokasi="${sp57Esc(it.lokasi)}" ${selectedKey === it.key ? 'selected' : ''}>${sp57Esc(it.label)}</option>`;
        });
        html += `</optgroup>`;
    }

    if (groups.perpus.length > 0) {
        html += `<optgroup label="📚 Perpustakaan">`;
        groups.perpus.forEach(it => {
            html += `<option value="${sp57Esc(it.key)}" data-lokasi="${sp57Esc(it.lokasi)}" ${selectedKey === it.key ? 'selected' : ''}>${sp57Esc(it.label)}</option>`;
        });
        html += `</optgroup>`;
    }

    if (groups.fasilitas.length > 0) {
        html += `<optgroup label="🏛️ Fasilitas Umum Sekolah">`;
        groups.fasilitas.forEach(it => {
            html += `<option value="${sp57Esc(it.key)}" data-lokasi="${sp57Esc(it.lokasi)}" ${selectedKey === it.key ? 'selected' : ''}>${sp57Esc(it.label)}</option>`;
        });
        html += `</optgroup>`;
    }

    if (groups.inventaris.length > 0) {
        html += `<optgroup label="📦 Barang Inventaris">`;
        groups.inventaris.forEach(it => {
            html += `<option value="${sp57Esc(it.key)}" data-lokasi="${sp57Esc(it.lokasi)}" ${selectedKey === it.key ? 'selected' : ''}>${sp57Esc(it.label)}</option>`;
        });
        html += `</optgroup>`;
    }

    return html;
}

// Perbarui otomatis kondisi objek asli (Ruang Kelas / Perpus / Fasilitas / Inventaris)
function sp57ApplyTargetCondition(store, targetType, targetId, newKondisi) {
    if (!targetType || targetType === 'umum' || !newKondisi) return false;
    const nowIso = new Date().toISOString();

    if (targetType === 'kelas' && targetId) {
        if (!store.classrooms) store.classrooms = {};
        const prev = store.classrooms[targetId] || {};
        store.classrooms[targetId] = {
            ...prev,
            kondisi: newKondisi,
            locked: true,
            updatedAt: nowIso
        };
        return true;
    }

    if (targetType === 'kelas_extra' && targetId) {
        const ec = (store.extraClassrooms || []).find(x => x.id === targetId);
        if (ec) { ec.kondisi = newKondisi; ec.updatedAt = nowIso; return true; }
    }

    if (targetType === 'perpus') {
        if (store.library) {
            store.library.kondisi = newKondisi;
            store.library.locked = true;
            store.library.updatedAt = nowIso;
            return true;
        }
    }

    if (targetType === 'fasilitas' && targetId) {
        const f = (store.facilities || []).find(x => x.id === targetId);
        if (f) { f.kondisi = newKondisi; f.updatedAt = nowIso; return true; }
    }

    if (targetType === 'inventaris' && targetId) {
        const inv = (store.inventory || []).find(x => x.id === targetId);
        if (inv) { inv.kondisi = newKondisi; inv.updatedAt = nowIso; return true; }
    }

    return false;
}

// =========================================================
// 2. RENDER SUB-TAB 4: KERUSAKAN & PEMELIHARAAN FASILITAS
// =========================================================
function ksSarprasBuildTabPemeliharaanHTML(sess, ctx, pack) {
    const store = pack.store;
    const damages = Array.isArray(store.damages) ? store.damages : [];
    const maintenances = Array.isArray(store.maintenances) ? store.maintenances : [];
    const st = window._ksSp57State;

    const dmgTerbuka = damages.filter(d => d.status !== 'selesai').length;
    const dmgDarurat = damages.filter(d => d.status !== 'selesai' && (d.bahaya === 'darurat' || d.bahaya === 'segera')).length;
    const mntAktif = maintenances.filter(m => m.status !== 'selesai').length;
    const mntSelesai = maintenances.filter(m => m.status === 'selesai').length;
    const totalBiayaMnt = maintenances.reduce((a, b) => a + (Number(b.biayaRealisasi) || Number(b.biayaEstimasi) || 0), 0);

    const kpiAndTabsHTML = `
        <section class="ks-pkg-summary-grid no-print">
            <div class="ks-pkg-sum-card">
                <span>Laporan Kerusakan</span>
                <strong>${damages.length}</strong>
                <small style="${dmgTerbuka > 0 ? 'color:#d97706;' : 'color:#059669;'}">${dmgTerbuka} belum selesai • ${damages.length - dmgTerbuka} tuntas</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Prioritas Darurat / Segera</span>
                <strong style="${dmgDarurat > 0 ? 'color:#dc2626;' : 'color:#059669;'}">${dmgDarurat}</strong>
                <small>${dmgDarurat > 0 ? 'Perlu penanganan cepat Kepala Sekolah' : '✓ Tidak ada kerusakan darurat'}</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Pemeliharaan Fasilitas</span>
                <strong>${maintenances.length}</strong>
                <small>🔧 ${mntAktif} berjalan/terjadwal • ✅ ${mntSelesai} selesai</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Total Biaya Pemeliharaan</span>
                <strong style="font-size:1.18rem; color:#0284c7;">${sp57Rupiah(totalBiayaMnt)}</strong>
                <small>Akumulasi estimasi & realisasi perbaikan</small>
            </div>
        </section>

        <div class="ks-pd42-subpills no-print" role="tablist">
            <button type="button" class="ks-pd42-pill ${st.subView === 'kerusakan' ? 'active' : ''}"
                onclick="ksSp57SwitchSubView('kerusakan')">
                🚨 Laporan Kerusakan (${damages.length})${dmgTerbuka > 0 ? ` • ${dmgTerbuka} Aktif` : ''}
            </button>
            <button type="button" class="ks-pd42-pill ${st.subView === 'pemeliharaan' ? 'active' : ''}"
                onclick="ksSp57SwitchSubView('pemeliharaan')">
                🛠️ Pemeliharaan & Perbaikan Fasilitas (${maintenances.length})
            </button>
        </div>
    `;

    const viewHTML = st.subView === 'pemeliharaan'
        ? sp57BuildViewPemeliharaanHTML(sess, ctx, store, maintenances)
        : sp57BuildViewKerusakanHTML(sess, ctx, store, damages);

    setTimeout(ksSp57HydrateThumbnails, 55);
    return kpiAndTabsHTML + viewHTML;
}

// =========================================================
// 3. VIEW A: LAPORAN KERUSAKAN (FOTO BEFORE + 1-KLIK TINDAK LANJUT)
// =========================================================
function sp57BuildViewKerusakanHTML(sess, ctx, store, damages) {
    const st = window._ksSp57State;
    const q = (st.dmgSearch || '').trim().toLowerCase();

    const filtered = damages.filter(d => {
        if (st.dmgFilterBahaya !== 'all' && d.bahaya !== st.dmgFilterBahaya) return false;
        if (st.dmgFilterStatus !== 'all' && d.status !== st.dmgFilterStatus) return false;
        if (q) {
            const hay = `${d.judul} ${d.lokasi} ${d.targetLabel || ''} ${d.uraian || ''} ${d.pelapor || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🚨 Buku Laporan Kerusakan Fasilitas & Aset (${filtered.length})</h3>
                        <span class="ks-pf-lock-badge is-locked">🔄 Terhubung ke Pemeliharaan & Pengadaan</span>
                    </div>
                    <p>Catat kerusakan disertai <strong>Foto Before</strong> dan tingkat bahaya. Gunakan tombol 1-klik untuk menjadwalkan <strong>Pemeliharaan</strong> atau mengusulkan <strong>Pengadaan Pengganti</strong>.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-primary" onclick="ksSp57BukaModalKerusakan('')">
                        + Laporkan Kerusakan Baru
                    </button>
                    <button type="button" class="ks-btn-outline" onclick="window.print()">
                        🖨️ Cetak Laporan Kerusakan
                    </button>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-sp57-dsearch"
                    placeholder="🔍 Cari judul kerusakan, lokasi ruang, nama barang, atau pelapor..."
                    value="${sp57Esc(st.dmgSearch)}"
                    oninput="ksSp57SetFilter('dmgSearch', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksSp57SetFilter('dmgFilterBahaya', this.value)">
                    <option value="all" ${st.dmgFilterBahaya === 'all' ? 'selected' : ''}>Semua Tingkat Bahaya</option>
                    ${Object.values(KS_SP57_BAHAYA).map(b => `<option value="${b.code}" ${st.dmgFilterBahaya === b.code ? 'selected' : ''}>${b.ico} ${b.label}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksSp57SetFilter('dmgFilterStatus', this.value)">
                    <option value="all" ${st.dmgFilterStatus === 'all' ? 'selected' : ''}>Semua Status (${damages.length})</option>
                    ${Object.values(KS_SP57_DMG_STATUS).map(ds => `<option value="${ds.code}" ${st.dmgFilterStatus === ds.code ? 'selected' : ''}>${ds.ico} ${ds.label}</option>`).join('')}
                </select>
            </div>

            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:28px;">
                    ${damages.length === 0
                        ? 'Belum ada laporan kerusakan tercatat. Klik <strong>+ Laporkan Kerusakan Baru</strong> jika ditemukan fasilitas atau barang yang rusak.'
                        : 'Tidak ada laporan kerusakan yang cocok dengan filter pencarian Anda.'}
                </div>
            ` : `
                <div class="ks-mv54-finding-stack">
                    ${filtered.map(d => {
                        const bh = KS_SP57_BAHAYA[d.bahaya] || KS_SP57_BAHAYA.segera;
                        const ds = KS_SP57_DMG_STATUS[d.status] || KS_SP57_DMG_STATUS.terbuka;
                        const km = spGetKondisiMeta(d.tingkatRusak || 'rusak_sedang');
                        const hasPhotoPair = Boolean(d.fotoBefore?.fileId || d.fotoAfter?.fileId);

                        return `
                            <article class="ks-sp57-card st-${ds.code} urg-${bh.code}">
                                <div class="ks-sp57-card-body">
                                    <div style="flex:1; min-width:240px;">
                                        <div class="ks-gtk-name-row">
                                            <span class="ks-mv54-urg-pill ${bh.cls}">${bh.ico} ${sp57Esc(bh.short)}</span>
                                            <span class="ks-sp55-kond-pill ${km.cls}">${km.ico} ${sp57Esc(km.label)}</span>
                                            <span class="ks-sp57-ds-pill ${ds.cls}">${ds.ico} ${sp57Esc(ds.label)}</span>
                                            ${d.linkedMaintId ? `<span class="ks-group-chip">🔧 Masuk Pemeliharaan</span>` : ''}
                                            ${d.linkedProcId ? `<span class="ks-group-chip">🛒 Masuk Pengadaan</span>` : ''}
                                        </div>

                                        <h4 style="margin:7px 0 3px; font-size:0.99rem; color:#0f172a;">${sp57Esc(d.judul)}</h4>
                                        <div class="ks-gtk-subline">
                                            <span>📍 Lokasi: <strong>${sp57Esc(d.lokasi)}</strong></span>
                                            ${d.targetLabel && d.targetType !== 'umum' ? `<span>• Objek: ${sp57Esc(d.targetLabel)}</span>` : ''}
                                            <span>• 📅 ${sp57Esc(sp57FormatTanggal(d.tanggal))}</span>
                                            ${d.pelapor ? `<span>• Pelapor: ${sp57Esc(d.pelapor)}</span>` : ''}
                                        </div>

                                        <p class="ks-sp55-note" style="margin-top:8px;">${sp57Esc(d.uraian)}</p>

                                        ${d.estimasiBiaya > 0 ? `<div class="siswa-cell-sub">💰 Estimasi Penanganan: <strong>${sp57Rupiah(d.estimasiBiaya)}</strong></div>` : ''}
                                    </div>

                                    ${hasPhotoPair ? `
                                        <div class="ks-sp57-photo-pair">
                                            ${d.fotoBefore?.fileId ? `
                                                <div class="ks-sp57-thumb-box" onclick="EduDocViewer.openModal('${sp57Esc(d.fotoBefore.fileId)}', 'Foto BEFORE — ${sp57Esc(d.judul)}')">
                                                    <img data-sp57-thumb-id="${sp57Esc(d.fotoBefore.fileId)}" alt="Foto Before" style="display:none;">
                                                    <div class="ks-sp57-thumb-ph" data-sp57-ph-id="${sp57Esc(d.fotoBefore.fileId)}">📷</div>
                                                    <span class="ks-sp57-thumb-tag tag-before">BEFORE</span>
                                                </div>
                                            ` : ''}
                                            ${d.fotoAfter?.fileId ? `
                                                <div class="ks-sp57-thumb-box" onclick="EduDocViewer.openModal('${sp57Esc(d.fotoAfter.fileId)}', 'Foto AFTER — ${sp57Esc(d.judul)}')">
                                                    <img data-sp57-thumb-id="${sp57Esc(d.fotoAfter.fileId)}" alt="Foto After" style="display:none;">
                                                    <div class="ks-sp57-thumb-ph" data-sp57-ph-id="${sp57Esc(d.fotoAfter.fileId)}">✅</div>
                                                    <span class="ks-sp57-thumb-tag tag-after">AFTER</span>
                                                </div>
                                            ` : ''}
                                        </div>
                                    ` : ''}
                                </div>

                                <div class="ks-gtk-card-foot" style="margin-top:11px;">
                                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                        ${d.status !== 'selesai' ? `
                                            ${!d.linkedMaintId ? `
                                                <button type="button" class="ks-btn-primary" style="padding:6px 12px; font-size:0.78rem;"
                                                    onclick="ksSp57JadwalkanPemeliharaanDariKerusakan('${sp57Esc(d.id)}')">
                                                    🔧 Jadwalkan Pemeliharaan
                                                </button>
                                            ` : `
                                                <button type="button" class="btn-sm btn-soft-primary"
                                                    onclick="ksSp57SwitchSubView('pemeliharaan')">
                                                    ↗️ Lihat di Pemeliharaan
                                                </button>
                                            `}
                                            ${!d.linkedProcId ? `
                                                <button type="button" class="btn-sm btn-soft-neutral" style="color:#0369a1; border-color:#7dd3fc; background:#f0f9ff;"
                                                    onclick="ksSp57BukaModalUsulPengadaan('${sp57Esc(d.id)}')">
                                                    🛒 Usulkan Pengadaan Baru
                                                </button>
                                            ` : `
                                                <button type="button" class="btn-sm btn-soft-neutral"
                                                    onclick="ksSp57LompatKePengadaan()">
                                                    ↗️ Lihat di Pengadaan
                                                </button>
                                            `}
                                        ` : `
                                            <span class="siswa-cell-sub" style="color:#059669; font-weight:700;">
                                                ✓ Kerusakan telah dituntaskan ${d.selesaiAt ? 'pada ' + sp57Esc(sp57FormatTanggal(d.selesaiAt.slice(0, 10))) : ''}
                                            </span>
                                        `}
                                    </div>

                                    <div style="display:flex; gap:5px; align-items:center;">
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="ksSp57BukaModalKerusakan('${sp57Esc(d.id)}')">✏️ Edit</button>
                                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Laporan"
                                            onclick="ksSp57HapusKerusakan('${sp57Esc(d.id)}')">🗑️</button>
                                    </div>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>

        <!-- LEMBAR CETAK LAPORAN KERUSAKAN (HEMAT TINTA) -->
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>LAPORAN KERUSAKAN SARANA DAN PRASARANA SEKOLAH</h1>
            <h2>${sp57Esc(ctx.school.nama)} (NPSN: ${sp57Esc(ctx.school.npsn)})</h2>
            <p>Total Laporan: ${filtered.length} • Dicetak pada ${sp57Esc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th style="width:82px;">Tanggal</th>
                        <th>Uraian Kerusakan & Lokasi</th>
                        <th style="width:86px;" class="col-center">Tingkat</th>
                        <th style="width:76px;" class="col-center">Prioritas</th>
                        <th style="width:92px;" class="col-right">Estimasi</th>
                        <th style="width:95px;" class="col-center">Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.length === 0 ? `
                        <tr><td colspan="7" class="col-center">Tidak ada laporan kerusakan tercatat.</td></tr>
                    ` : filtered.map((d, i) => `
                        <tr>
                            <td class="col-center">${i + 1}</td>
                            <td>${sp57Esc(sp57FormatTanggal(d.tanggal))}</td>
                            <td>
                                <strong>${sp57Esc(d.judul)}</strong> (${sp57Esc(d.lokasi)})<br>
                                <small>${sp57Esc(d.uraian)}</small>
                            </td>
                            <td class="col-center">${sp57Esc(spGetKondisiMeta(d.tingkatRusak).label)}</td>
                            <td class="col-center"><strong>${sp57Esc((KS_SP57_BAHAYA[d.bahaya] || KS_SP57_BAHAYA.segera).short)}</strong></td>
                            <td style="text-align:right;">${d.estimasiBiaya > 0 ? sp57Rupiah(d.estimasiBiaya) : '-'}</td>
                            <td class="col-center"><strong>${sp57Esc((KS_SP57_DMG_STATUS[d.status] || KS_SP57_DMG_STATUS.terbuka).label)}</strong></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Mengetahui,<br>Kepala ${sp57Esc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${sp57Esc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 4. VIEW B: PEMELIHARAAN FASILITAS (FOTO AFTER + PULIHKAN KONDISI)
// =========================================================
function sp57BuildViewPemeliharaanHTML(sess, ctx, store, maintenances) {
    const st = window._ksSp57State;
    const q = (st.mntSearch || '').trim().toLowerCase();

    const filtered = maintenances.filter(m => {
        if (st.mntFilterStatus !== 'all' && m.status !== st.mntFilterStatus) return false;
        if (st.mntFilterDana !== 'all' && m.sumberDana !== st.mntFilterDana) return false;
        if (q) {
            const hay = `${m.judul} ${m.jenis} ${m.lokasi} ${m.pelaksana || ''} ${m.catatan || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const totalBiayaFiltered = filtered.reduce((a, b) => a + (Number(b.biayaRealisasi) || Number(b.biayaEstimasi) || 0), 0);

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🛠️ Jadwal & Realisasi Pemeliharaan Fasilitas (${filtered.length})</h3>
                        <span class="ks-pf-lock-badge is-locked">✅ Selesai → Kondisi Aset Otomatis Pulih "Baik"</span>
                    </div>
                    <p>Kelola pemeliharaan berkala maupun perbaikan kerusakan. Saat klik <strong>✅ Selesaikan & Foto After</strong>, kondisi fasilitas otomatis pulih dan laporan kerusakan terkait tertutup.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-primary" onclick="ksSp57BukaModalPemeliharaan('', null)">
                        + Jadwalkan Pemeliharaan
                    </button>
                    <button type="button" class="ks-btn-outline" onclick="window.print()">
                        🖨️ Cetak Rekap Pemeliharaan
                    </button>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-sp57-msearch"
                    placeholder="🔍 Cari pekerjaan pemeliharaan, lokasi, pelaksana/tukang, atau catatan..."
                    value="${sp57Esc(st.mntSearch)}"
                    oninput="ksSp57SetFilter('mntSearch', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksSp57SetFilter('mntFilterStatus', this.value)">
                    <option value="all" ${st.mntFilterStatus === 'all' ? 'selected' : ''}>Semua Status (${maintenances.length})</option>
                    ${Object.values(KS_SP57_MAINT_STATUS).map(ms => `<option value="${ms.code}" ${st.mntFilterStatus === ms.code ? 'selected' : ''}>${ms.ico} ${ms.label}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksSp57SetFilter('mntFilterDana', this.value)">
                    <option value="all" ${st.mntFilterDana === 'all' ? 'selected' : ''}>Semua Sumber Dana</option>
                    ${KS_SARPRAS_SUMBER_DANA.map(d => `<option value="${sp57Esc(d)}" ${st.mntFilterDana === d ? 'selected' : ''}>${sp57Esc(d)}</option>`).join('')}
                </select>
            </div>

            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:28px;">
                    ${maintenances.length === 0
                        ? 'Belum ada kegiatan pemeliharaan fasilitas tercatat. Klik <strong>+ Jadwalkan Pemeliharaan</strong> atau buat langsung dari tab <strong>🚨 Laporan Kerusakan</strong>.'
                        : 'Tidak ada data pemeliharaan yang cocok dengan filter pencarian Anda.'}
                </div>
            ` : `
                <div class="ks-mv54-finding-stack">
                    ${filtered.map(m => {
                        const ms = KS_SP57_MAINT_STATUS[m.status] || KS_SP57_MAINT_STATUS.dijadwalkan;
                        const biayaTampil = Number(m.biayaRealisasi) > 0 ? Number(m.biayaRealisasi) : Number(m.biayaEstimasi || 0);
                        const hasPhotoPair = Boolean(m.fotoBefore?.fileId || m.fotoAfter?.fileId);

                        return `
                            <article class="ks-sp57-card mnt-${ms.code}">
                                <div class="ks-sp57-card-body">
                                    <div style="flex:1; min-width:240px;">
                                        <div class="ks-gtk-name-row">
                                            <span class="ks-sp56-ps-pill ${ms.cls}">${ms.ico} ${sp57Esc(ms.label)}</span>
                                            <span class="ks-group-chip">${sp57Esc(m.jenis)}</span>
                                            <span class="ks-group-chip">${sp57Esc(m.sumberDana)}</span>
                                            ${m.restoredCondition ? `<span class="ks-active-pill">🟢 Kondisi Aset Dipulihkan Baik</span>` : ''}
                                        </div>

                                        <h4 style="margin:7px 0 3px; font-size:0.99rem; color:#0f172a;">${sp57Esc(m.judul)}</h4>
                                        <div class="ks-gtk-subline">
                                            <span>📍 Lokasi: <strong>${sp57Esc(m.lokasi)}</strong></span>
                                            <span>• 📅 Jadwal: ${sp57Esc(sp57FormatTanggal(m.tanggalMulai))}${m.tanggalSelesai ? ' s.d. ' + sp57Esc(sp57FormatTanggal(m.tanggalSelesai)) : ''}</span>
                                            ${m.pelaksana ? `<span>• Pelaksana: <strong>${sp57Esc(m.pelaksana)}</strong></span>` : ''}
                                        </div>

                                        <div style="margin-top:6px; font-size:0.83rem; color:#0f172a;">
                                            💰 ${Number(m.biayaRealisasi) > 0 ? 'Realisasi Biaya:' : 'Estimasi Biaya:'}
                                            <strong>${biayaTampil > 0 ? sp57Rupiah(biayaTampil) : 'Swadaya / Rp 0'}</strong>
                                        </div>

                                        ${m.catatan ? `<p class="ks-sp55-note" style="margin-top:6px;">📝 ${sp57Esc(m.catatan)}</p>` : ''}
                                        ${m.hasilPerbaikan ? `<div class="ks-pkg-note-preview" style="margin-top:6px;"><span><strong>✅ Hasil Perbaikan:</strong> ${sp57Esc(m.hasilPerbaikan)}</span></div>` : ''}
                                    </div>

                                    ${hasPhotoPair ? `
                                        <div class="ks-sp57-photo-pair">
                                            ${m.fotoBefore?.fileId ? `
                                                <div class="ks-sp57-thumb-box" onclick="EduDocViewer.openModal('${sp57Esc(m.fotoBefore.fileId)}', 'Foto BEFORE — ${sp57Esc(m.judul)}')">
                                                    <img data-sp57-thumb-id="${sp57Esc(m.fotoBefore.fileId)}" alt="Foto Before" style="display:none;">
                                                    <div class="ks-sp57-thumb-ph" data-sp57-ph-id="${sp57Esc(m.fotoBefore.fileId)}">📷</div>
                                                    <span class="ks-sp57-thumb-tag tag-before">BEFORE</span>
                                                </div>
                                            ` : ''}
                                            ${m.fotoAfter?.fileId ? `
                                                <div class="ks-sp57-thumb-box" onclick="EduDocViewer.openModal('${sp57Esc(m.fotoAfter.fileId)}', 'Foto AFTER — ${sp57Esc(m.judul)}')">
                                                    <img data-sp57-thumb-id="${sp57Esc(m.fotoAfter.fileId)}" alt="Foto After" style="display:none;">
                                                    <div class="ks-sp57-thumb-ph" data-sp57-ph-id="${sp57Esc(m.fotoAfter.fileId)}">✅</div>
                                                    <span class="ks-sp57-thumb-tag tag-after">AFTER</span>
                                                </div>
                                            ` : ''}
                                        </div>
                                    ` : ''}
                                </div>

                                <div class="ks-gtk-card-foot" style="margin-top:11px;">
                                    <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                                        ${m.status !== 'selesai' ? `
                                            <button type="button" class="ks-btn-primary" style="padding:6px 13px; font-size:0.79rem;"
                                                onclick="ksSp57BukaModalSelesaiPemeliharaan('${sp57Esc(m.id)}')">
                                                ✅ Selesaikan & Unggah Foto After
                                            </button>
                                        ` : `
                                            <span class="siswa-cell-sub" style="color:#059669; font-weight:700;">
                                                🔒 Pemeliharaan tuntas & terdokumentasi
                                            </span>
                                        `}
                                    </div>

                                    <div style="display:flex; gap:5px; align-items:center;">
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="ksSp57BukaModalPemeliharaan('${sp57Esc(m.id)}', null)">✏️ Edit</button>
                                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus"
                                            onclick="ksSp57HapusPemeliharaan('${sp57Esc(m.id)}')">🗑️</button>
                                    </div>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>

                <div class="ks-sp56-table-foot">
                    <span>Total Kegiatan Pemeliharaan Ditampilkan: <strong>${filtered.length}</strong></span>
                    <span>Total Biaya: <strong>${sp57Rupiah(totalBiayaFiltered)}</strong></span>
                </div>
            `}
        </section>

        <!-- LEMBAR CETAK REKAP & BERITA ACARA PEMELIHARAAN (HEMAT TINTA) -->
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>REKAPITULASI & BERITA ACARA PEMELIHARAAN FASILITAS SEKOLAH</h1>
            <h2>${sp57Esc(ctx.school.nama)} (NPSN: ${sp57Esc(ctx.school.npsn)})</h2>
            <p>Total Kegiatan: ${filtered.length} • Total Biaya: ${sp57Rupiah(totalBiayaFiltered)} • Dicetak: ${sp57Esc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th style="width:88px;">Tanggal</th>
                        <th>Uraian Pekerjaan & Lokasi</th>
                        <th style="width:110px;">Pelaksana</th>
                        <th style="width:95px;">Sumber Dana</th>
                        <th style="width:95px;" class="col-right">Biaya</th>
                        <th style="width:85px;" class="col-center">Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.length === 0 ? `
                        <tr><td colspan="7" class="col-center">Belum ada kegiatan pemeliharaan fasilitas tercatat.</td></tr>
                    ` : filtered.map((m, i) => {
                        const biaya = Number(m.biayaRealisasi) > 0 ? Number(m.biayaRealisasi) : Number(m.biayaEstimasi || 0);
                        return `
                            <tr>
                                <td class="col-center">${i + 1}</td>
                                <td>${sp57Esc(sp57FormatTanggal(m.tanggalMulai))}${m.tanggalSelesai ? `<br><small>s.d. ${sp57Esc(sp57FormatTanggal(m.tanggalSelesai))}</small>` : ''}</td>
                                <td>
                                    <strong>${sp57Esc(m.judul)}</strong> (${sp57Esc(m.lokasi)})<br>
                                    <small>${sp57Esc(m.jenis)}${m.hasilPerbaikan ? ' — ' + sp57Esc(m.hasilPerbaikan) : ''}</small>
                                </td>
                                <td><small>${sp57Esc(m.pelaksana || '-')}</small></td>
                                <td><small>${sp57Esc(m.sumberDana)}</small></td>
                                <td style="text-align:right;"><strong>${biaya > 0 ? sp57Rupiah(biaya) : '-'}</strong></td>
                                <td class="col-center"><strong>${sp57Esc((KS_SP57_MAINT_STATUS[m.status] || KS_SP57_MAINT_STATUS.dijadwalkan).label)}</strong></td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Mengetahui,<br>Kepala ${sp57Esc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${sp57Esc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 5. HYDRATION THUMBNAIL FOTO BEFORE & AFTER DARI EduFileVault
// =========================================================
async function ksSp57HydrateThumbnails() {
    if (typeof EduFileVault === 'undefined') return;
    const imgs = document.querySelectorAll('img[data-sp57-thumb-id]');
    if (!imgs.length) return;

    sp57RevokeThumbs();
    for (const img of imgs) {
        const fileId = img.getAttribute('data-sp57-thumb-id');
        const ph = document.querySelector(`[data-sp57-ph-id="${CSS.escape(fileId)}"]`);
        if (!fileId) continue;
        try {
            const rec = await EduFileVault.getFile(fileId);
            if (!rec || !rec.blob) continue;
            const url = URL.createObjectURL(rec.blob);
            ksSp57ThumbUrls.add(url);
            img.src = url;
            img.style.display = 'block';
            if (ph) ph.style.display = 'none';
        } catch (e) {}
    }
}

// =========================================================
// 6. MODAL LAPORAN KERUSAKAN & KONVERSI 1-KLIK PENGADAAN
// =========================================================
function ksSp57PickFile(which, file) {
    if (!file || typeof EduFileVault === 'undefined') return;
    const check = EduFileVault.validateFile(file, ['jpg', 'jpeg', 'png', 'webp', 'pdf']);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    if (which === 'before') {
        window._ksSp57State.pendingBeforeFile = file;
        const lbl = document.getElementById('sp57-before-lbl');
        if (lbl) lbl.innerHTML = `<strong>✓ Foto Before siap:</strong> ${sp57Esc(file.name)} (${EduFileVault.formatSize(file.size)})`;
    } else {
        window._ksSp57State.pendingAfterFile = file;
        const lbl = document.getElementById('sp57-after-lbl');
        if (lbl) lbl.innerHTML = `<strong>✓ Foto After siap:</strong> ${sp57Esc(file.name)} (${EduFileVault.formatSize(file.size)})`;
    }
}

function ksSp57OnTargetChange(selEl, lokasiInputId) {
    const opt = selEl.options[selEl.selectedIndex];
    const lok = opt?.dataset?.lokasi || '';
    const inp = document.getElementById(lokasiInputId);
    if (inp && lok) inp.value = lok;
}

function ksSp57BukaModalKerusakan(editId = '') {
    if (!window._ksSarprasLastCtx) return;
    const { sess, ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const cur = editId ? (store.damages || []).find(d => d.id === editId) : null;
    const groups = sp57CollectTargetAssets(ctx, store);

    window._ksSp57State.pendingBeforeFile = null;
    window._ksSp57State.pendingAfterFile = null;

    const selKey = cur && cur.targetType ? `${cur.targetType}::${cur.targetId || ''}` : 'umum::';
    const root = document.getElementById('ks-sarpras-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksSarprasTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 620px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#fee2e2; color:#991b1b;">LAPORAN KERUSAKAN SARPRAS</span>
                        <h3>${cur ? '✏️ Edit Laporan Kerusakan' : '🚨 Catat Laporan Kerusakan Baru'}</h3>
                        <p>Tautkan ke ruang/fasilitas/barang agar skor kelayakan aset otomatis terbarui.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSarprasTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksSp57SimpanKerusakan(event, '${sp57Esc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="sp57-d-target">Objek Aset / Ruang yang Rusak</label>
                            <select id="sp57-d-target" class="form-control" onchange="ksSp57OnTargetChange(this, 'sp57-d-lokasi')">
                                ${sp57BuildTargetSelectHTML(groups, selKey)}
                            </select>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sp57-d-judul">Judul / Nama Kerusakan *</label>
                                <input type="text" id="sp57-d-judul" class="form-control"
                                    placeholder="Contoh: Atap Plafon Bocor / 3 Kursi Patah"
                                    value="${sp57Esc(cur?.judul || '')}" required autofocus>
                            </div>
                            <div class="form-group">
                                <label for="sp57-d-lokasi">Lokasi Spesifik *</label>
                                <input type="text" id="sp57-d-lokasi" class="form-control"
                                    placeholder="Contoh: Ruang Kelas IV"
                                    value="${sp57Esc(cur?.lokasi || '')}" required>
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp57-d-tingkat">Tingkat Kerusakan *</label>
                                <select id="sp57-d-tingkat" class="form-control" required>
                                    <option value="rusak_ringan" ${(cur?.tingkatRusak || 'rusak_sedang') === 'rusak_ringan' ? 'selected' : ''}>🟡 Rusak Ringan</option>
                                    <option value="rusak_sedang" ${(cur?.tingkatRusak || 'rusak_sedang') === 'rusak_sedang' ? 'selected' : ''}>🟠 Rusak Sedang</option>
                                    <option value="rusak_berat" ${cur?.tingkatRusak === 'rusak_berat' ? 'selected' : ''}>🔴 Rusak Berat</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="sp57-d-bahaya">Tingkat Bahaya / Prioritas *</label>
                                <select id="sp57-d-bahaya" class="form-control" required>
                                    ${Object.values(KS_SP57_BAHAYA).map(b => `<option value="${b.code}" ${(cur?.bahaya || 'segera') === b.code ? 'selected' : ''}>${b.ico} ${b.label}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="sp57-d-tgl">Tanggal Ditemukan *</label>
                                <input type="date" id="sp57-d-tgl" class="form-control" value="${sp57Esc(cur?.tanggal || sp57TodayStr())}" required>
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sp57-d-biaya">Estimasi Biaya Perbaikan (Rp)</label>
                                <input type="number" id="sp57-d-biaya" class="form-control" min="0" step="10000" value="${sp57Esc(cur?.estimasiBiaya || 0)}">
                            </div>
                            <div class="form-group">
                                <label for="sp57-d-pelapor">Pelapor</label>
                                <input type="text" id="sp57-d-pelapor" class="form-control" value="${sp57Esc(cur?.pelapor || sess?.nama || 'Kepala Sekolah')}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="sp57-d-uraian">Uraian Detail Kerusakan *</label>
                            <textarea id="sp57-d-uraian" class="form-control" rows="2" required
                                placeholder="Jelaskan bagian yang rusak, penyebab, dan dampaknya terhadap kegiatan belajar...">${sp57Esc(cur?.uraian || '')}</textarea>
                        </div>

                        <div class="form-group">
                            <label class="ks-pk49-prio-check" style="background:#fffbeb; border-color:#fcd34d; color:#92400e;">
                                <input type="checkbox" id="sp57-d-sync" ${!cur ? 'checked' : ''}>
                                <span>🔄 Otomatis perbarui kondisi objek tertaut di Ruang Kelas / Fasilitas / Inventaris sesuai tingkat kerusakan di atas</span>
                            </label>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label>Foto Bukti Kerusakan — <strong>BEFORE</strong> (Opsional — JPG, PNG, WEBP, PDF)</label>
                            <div class="ks-kur-dropzone" style="padding:11px;"
                                onclick="document.getElementById('sp57-before-in').click()">
                                <input type="file" id="sp57-before-in" accept=".jpg,.jpeg,.png,.webp,.pdf" style="display:none;"
                                    onchange="ksSp57PickFile('before', this.files[0])">
                                <div id="sp57-before-lbl" class="ks-kur-dz-text" style="font-size:0.78rem;">
                                    ${cur?.fotoBefore?.name
                                        ? `📷 Foto Before tersimpan: <strong>${sp57Esc(cur.fotoBefore.name)}</strong> (klik untuk ganti)`
                                        : '📷 Klik untuk mengunggah foto kondisi kerusakan (Before)'}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksSarprasTutupModal()">Batal</button>
                        <button type="submit" id="btn-sp57-d-save" class="btn btn-primary">💾 Simpan Laporan Kerusakan</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

async function ksSp57SimpanKerusakan(event, editId) {
    event.preventDefault();
    if (!window._ksSarprasLastCtx) return;
    const { sess, ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    if (!Array.isArray(store.damages)) store.damages = [];

    const btn = document.getElementById('btn-sp57-d-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

    try {
        const idx = editId ? store.damages.findIndex(d => d.id === editId) : -1;
        const existing = idx !== -1 ? store.damages[idx] : null;
        let fotoBefore = existing?.fotoBefore || null;

        if (window._ksSp57State.pendingBeforeFile && typeof EduFileVault !== 'undefined') {
            const oldId = fotoBefore?.fileId || '';
            fotoBefore = await EduFileVault.saveFile(window._ksSp57State.pendingBeforeFile, {
                schoolId: ctx.school.id,
                category: 'sarpras_rusak_before'
            });
            if (oldId && oldId !== fotoBefore.fileId && !sp57IsFileSharedInStore(store, oldId, existing?.id)) {
                EduFileVault.deleteFile(oldId).catch(() => {});
            }
        }

        const targetSel = document.getElementById('sp57-d-target');
        const rawTarget = targetSel?.value || 'umum::';
        const [targetType, targetId] = rawTarget.split('::');
        const targetLabel = targetType !== 'umum' ? (targetSel?.options[targetSel.selectedIndex]?.text || '') : '';

        const tingkatRusak = document.getElementById('sp57-d-tingkat')?.value || 'rusak_sedang';
        const syncChecked = Boolean(document.getElementById('sp57-d-sync')?.checked);

        const payload = {
            id:            existing?.id || ('dmg_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
            targetType:    targetType || 'umum',
            targetId:      targetId || '',
            targetLabel,
            judul:         (document.getElementById('sp57-d-judul')?.value || '').trim(),
            lokasi:        (document.getElementById('sp57-d-lokasi')?.value || '').trim(),
            tingkatRusak,
            bahaya:        document.getElementById('sp57-d-bahaya')?.value || 'segera',
            tanggal:       document.getElementById('sp57-d-tgl')?.value || sp57TodayStr(),
            estimasiBiaya: Math.max(0, Number(document.getElementById('sp57-d-biaya')?.value || 0)),
            pelapor:       (document.getElementById('sp57-d-pelapor')?.value || '').trim(),
            uraian:        (document.getElementById('sp57-d-uraian')?.value || '').trim(),
            fotoBefore,
            fotoAfter:     existing?.fotoAfter || null,
            status:        existing?.status || 'terbuka',
            linkedMaintId: existing?.linkedMaintId || '',
            linkedProcId:  existing?.linkedProcId || '',
            selesaiAt:     existing?.selesaiAt || '',
            updatedAt:     new Date().toISOString()
        };

        if (idx !== -1) store.damages[idx] = payload;
        else store.damages.unshift(payload);

        let syncedMsg = '';
        if (syncChecked && targetType !== 'umum') {
            if (sp57ApplyTargetCondition(store, targetType, targetId, tingkatRusak)) {
                syncedMsg = ' & kondisi objek otomatis diperbarui';
            }
        }

        ksSarprasSaveSchoolStore(ctx.school.id, store);
        window._ksSp57State.pendingBeforeFile = null;
        if (typeof ksSarprasTutupModal === 'function') ksSarprasTutupModal();

        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Lapor Kerusakan Sarpras', 'Portal Kepala Sekolah', `${payload.judul} (${payload.lokasi})`, sess);
        }
        if (typeof showToast === 'function') {
            showToast(`🚨 Laporan kerusakan "${payload.judul}" disimpan${syncedMsg}.`, 'success');
        }
        if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
    } catch (err) {
        console.error('[Tahap 57 - Simpan Kerusakan]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan laporan kerusakan.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan Laporan Kerusakan'; }
    }
}

function ksSp57HapusKerusakan(dmgId) {
    if (!window._ksSarprasLastCtx) return;
    if (!confirm('Hapus laporan kerusakan ini dari arsip?')) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const target = (store.damages || []).find(d => d.id === dmgId);
    store.damages = (store.damages || []).filter(d => d.id !== dmgId);
    ksSarprasSaveSchoolStore(ctx.school.id, store);

    if (target && typeof EduFileVault !== 'undefined') {
        [target.fotoBefore?.fileId, target.fotoAfter?.fileId].forEach(fid => {
            if (fid && !sp57IsFileSharedInStore(store, fid, target.id)) {
                EduFileVault.deleteFile(fid).catch(() => {});
            }
        });
    }
    if (typeof showToast === 'function') showToast('Laporan kerusakan dihapus.', 'info');
    if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
}

// Konversi 1-Klik: Kerusakan -> Usulan Pengadaan Barang (Masuk Tab Pengadaan Tahap 56)
function ksSp57BukaModalUsulPengadaan(dmgId) {
    if (!window._ksSarprasLastCtx) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const d = (store.damages || []).find(x => x.id === dmgId);
    if (!d) return;

    const katList = (typeof KS_SP56_KATEGORI !== 'undefined' && Array.isArray(KS_SP56_KATEGORI))
        ? KS_SP56_KATEGORI
        : [{ label: 'Mebelair (Meja, Kursi, Lemari)' }, { label: 'Elektronik & TIK' }, { label: 'Perlengkapan Lainnya' }];
    const roomOptions = typeof ksSarprasGetRoomOptions === 'function' ? ksSarprasGetRoomOptions(ctx, store) : [d.lokasi || 'Ruang Sekolah'];
    const defaultRoom = roomOptions.includes(d.lokasi) ? d.lokasi : roomOptions[0];

    const root = document.getElementById('ks-sarpras-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksSarprasTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 560px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#e0f2fe; color:#0369a1;">KONVERSI 1-KLIK KE PENGADAAN</span>
                        <h3>🛒 Usulkan Pengadaan Pengganti</h3>
                        <p>Dari Laporan Kerusakan: <strong>${sp57Esc(d.judul)}</strong> (${sp57Esc(d.lokasi)})</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSarprasTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksSp57SimpanKonversiPengadaan(event, '${sp57Esc(d.id)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sp57-kp-nama">Nama Barang Pengganti *</label>
                                <input type="text" id="sp57-kp-nama" class="form-control"
                                    value="${sp57Esc(`Pengganti: ${d.judul}`)}" required>
                            </div>
                            <div class="form-group">
                                <label for="sp57-kp-kat">Kategori *</label>
                                <select id="sp57-kp-kat" class="form-control" required>
                                    ${katList.map(k => `<option value="${sp57Esc(k.label)}">${sp57Esc(k.label)}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp57-kp-jml">Jumlah *</label>
                                <input type="number" id="sp57-kp-jml" class="form-control" min="1" value="1" required>
                            </div>
                            <div class="form-group">
                                <label for="sp57-kp-sat">Satuan</label>
                                <input type="text" id="sp57-kp-sat" class="form-control" value="Unit">
                            </div>
                            <div class="form-group">
                                <label for="sp57-kp-harga">Estimasi Satuan (Rp)</label>
                                <input type="number" id="sp57-kp-harga" class="form-control" min="0" step="10000" value="${sp57Esc(d.estimasiBiaya || 0)}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="sp57-kp-room">Ruangan Tujuan *</label>
                                <select id="sp57-kp-room" class="form-control" required>
                                    ${roomOptions.map(rm => `<option value="${sp57Esc(rm)}" ${rm === defaultRoom ? 'selected' : ''}>${sp57Esc(rm)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="sp57-kp-dana">Sumber Dana *</label>
                                <select id="sp57-kp-dana" class="form-control" required>
                                    ${KS_SARPRAS_SUMBER_DANA.map(dn => `<option value="${sp57Esc(dn)}">${sp57Esc(dn)}</option>`).join('')}
                                </select>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksSarprasTutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">🛒 Kirim ke Daftar Pengadaan</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksSp57SimpanKonversiPengadaan(event, dmgId) {
    event.preventDefault();
    if (!window._ksSarprasLastCtx) return;
    const { sess, ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const dmg = (store.damages || []).find(x => x.id === dmgId);
    if (!dmg) return;
    if (!Array.isArray(store.procurements)) store.procurements = [];

    const procId = 'proc_dmg_' + Date.now();
    const nowIso = new Date().toISOString();

    store.procurements.unshift({
        id:               procId,
        nama:             (document.getElementById('sp57-kp-nama')?.value || dmg.judul).trim(),
        kategori:         document.getElementById('sp57-kp-kat')?.value || 'Perlengkapan Lainnya',
        jumlah:           Math.max(1, Number(document.getElementById('sp57-kp-jml')?.value || 1)),
        satuan:           (document.getElementById('sp57-kp-sat')?.value || 'Unit').trim(),
        hargaSatuan:      Math.max(0, Number(document.getElementById('sp57-kp-harga')?.value || 0)),
        lokasiTujuan:     document.getElementById('sp57-kp-room')?.value || dmg.lokasi,
        sumberDana:       document.getElementById('sp57-kp-dana')?.value || KS_SARPRAS_SUMBER_DANA[0],
        tanggal:          sp57TodayStr(),
        prioritas:        dmg.bahaya === 'darurat' ? 'tinggi' : 'sedang',
        status:           'usulan',
        vendor:           '',
        keterangan:       `Usulan pengganti dari Laporan Kerusakan (${sp57FormatTanggal(dmg.tanggal)}): ${dmg.uraian}`,
        file:             dmg.fotoBefore || null,
        transferredInvId: '',
        transferredKode:  '',
        fromDamageId:     dmg.id,
        locked:           true,
        updatedAt:        nowIso
    });

    dmg.linkedProcId = procId;
    if (dmg.status === 'terbuka') dmg.status = 'ditangani';
    dmg.updatedAt = nowIso;

    ksSarprasSaveSchoolStore(ctx.school.id, store);
    if (typeof ksSarprasTutupModal === 'function') ksSarprasTutupModal();
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Konversi Kerusakan ke Pengadaan', 'Portal Kepala Sekolah', dmg.judul, sess);
    }
    if (typeof showToast === 'function') {
        showToast('🛒 Usulan pengadaan pengganti berhasil dibuat dan masuk ke tab Pengadaan Barang!', 'success');
    }
    if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
}

function ksSp57LompatKePengadaan() {
    if (typeof ksSp56SwitchSubView === 'function') window._ksSp56State.subView = 'pengadaan';
    if (typeof ksSarprasSwitchTab === 'function') ksSarprasSwitchTab('inventaris');
}

// =========================================================
// 7. MODAL PEMELIHARAAN FASILITAS & MODAL SELESAI (FOTO AFTER)
// =========================================================
function ksSp57JadwalkanPemeliharaanDariKerusakan(dmgId) {
    if (!window._ksSarprasLastCtx) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const d = (store.damages || []).find(x => x.id === dmgId);
    if (!d) return;

    ksSp57BukaModalPemeliharaan('', {
        fromDamageId:  d.id,
        targetType:    d.targetType,
        targetId:      d.targetId,
        targetLabel:   d.targetLabel,
        jenis:         'Perbaikan Kerusakan',
        judul:         `Perbaikan: ${d.judul}`,
        lokasi:        d.lokasi,
        biayaEstimasi: d.estimasiBiaya || 0,
        catatan:       d.uraian,
        fotoBefore:    d.fotoBefore || null
    });
}

function ksSp57BukaModalPemeliharaan(editId = '', preset = null) {
    if (!window._ksSarprasLastCtx) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const cur = editId ? (store.maintenances || []).find(m => m.id === editId) : null;
    const src = cur || preset || {};
    const groups = sp57CollectTargetAssets(ctx, store);

    window._ksSp57State.pendingBeforeFile = null;
    window._ksSp57State.pendingAfterFile = null;
    window._ksSp57State._presetBeforeMeta = (!cur && preset?.fotoBefore) ? preset.fotoBefore : null;

    const selKey = src.targetType ? `${src.targetType}::${src.targetId || ''}` : 'umum::';
    const root = document.getElementById('ks-sarpras-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksSarprasTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 620px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">PEMELIHARAAN FASILITAS SEKOLAH</span>
                        <h3>${cur ? '✏️ Edit Pemeliharaan Fasilitas' : '🛠️ Jadwalkan Pemeliharaan / Perbaikan'}</h3>
                        <p>${src.fromDamageId ? 'Tertaut ke Laporan Kerusakan (foto Before otomatis disertakan).' : 'Catat jadwal perawatan berkala atau perbaikan fasilitas sekolah.'}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSarprasTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksSp57SimpanPemeliharaan(event, '${sp57Esc(editId)}', '${sp57Esc(src.fromDamageId || '')}')">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="sp57-m-target">Objek Fasilitas / Ruang / Barang</label>
                            <select id="sp57-m-target" class="form-control" onchange="ksSp57OnTargetChange(this, 'sp57-m-lokasi')">
                                ${sp57BuildTargetSelectHTML(groups, selKey)}
                            </select>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sp57-m-jenis">Jenis Pemeliharaan *</label>
                                <select id="sp57-m-jenis" class="form-control" required>
                                    ${KS_SP57_MAINT_JENIS.map(j => `<option value="${sp57Esc(j)}" ${(src.jenis || KS_SP57_MAINT_JENIS[0]) === j ? 'selected' : ''}>${sp57Esc(j)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="sp57-m-status">Status Pengerjaan *</label>
                                <select id="sp57-m-status" class="form-control" required>
                                    ${Object.values(KS_SP57_MAINT_STATUS).map(ms => `<option value="${ms.code}" ${(src.status || 'dijadwalkan') === ms.code ? 'selected' : ''}>${ms.ico} ${ms.label}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sp57-m-judul">Nama Pekerjaan Pemeliharaan *</label>
                                <input type="text" id="sp57-m-judul" class="form-control"
                                    placeholder="Contoh: Pengecatan Dinding & Perbaikan Pintu Kelas IV"
                                    value="${sp57Esc(src.judul || '')}" required autofocus>
                            </div>
                            <div class="form-group">
                                <label for="sp57-m-lokasi">Lokasi *</label>
                                <input type="text" id="sp57-m-lokasi" class="form-control"
                                    placeholder="Contoh: Ruang Kelas IV"
                                    value="${sp57Esc(src.lokasi || '')}" required>
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp57-m-mulai">Tanggal Mulai *</label>
                                <input type="date" id="sp57-m-mulai" class="form-control" value="${sp57Esc(src.tanggalMulai || sp57TodayStr())}" required>
                            </div>
                            <div class="form-group">
                                <label for="sp57-m-selesai">Target / Tgl Selesai</label>
                                <input type="date" id="sp57-m-selesai" class="form-control" value="${sp57Esc(src.tanggalSelesai || '')}">
                            </div>
                            <div class="form-group">
                                <label for="sp57-m-pelaksana">Pelaksana / Teknisi</label>
                                <input type="text" id="sp57-m-pelaksana" class="form-control" placeholder="Tukang / Penjaga Sekolah" value="${sp57Esc(src.pelaksana || '')}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sp57-m-dana">Sumber Dana *</label>
                                <select id="sp57-m-dana" class="form-control" required>
                                    ${KS_SARPRAS_SUMBER_DANA.map(d => `<option value="${sp57Esc(d)}" ${(src.sumberDana || KS_SARPRAS_SUMBER_DANA[0]) === d ? 'selected' : ''}>${sp57Esc(d)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="sp57-m-est">Estimasi Biaya (Rp)</label>
                                <input type="number" id="sp57-m-est" class="form-control" min="0" step="10000" value="${sp57Esc(src.biayaEstimasi || 0)}">
                            </div>
                            <div class="form-group">
                                <label for="sp57-m-real">Realisasi Biaya (Rp)</label>
                                <input type="number" id="sp57-m-real" class="form-control" min="0" step="10000" value="${sp57Esc(src.biayaRealisasi || 0)}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="sp57-m-cat">Rincian Pekerjaan / Catatan</label>
                            <textarea id="sp57-m-cat" class="form-control" rows="2" placeholder="Rincian bahan, sparepart, atau catatan pengerjaan...">${sp57Esc(src.catatan || '')}</textarea>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group" style="margin-bottom:0;">
                                <label>Foto Sebelum (BEFORE)</label>
                                <div class="ks-kur-dropzone" style="padding:10px;"
                                    onclick="document.getElementById('sp57-before-in').click()">
                                    <input type="file" id="sp57-before-in" accept=".jpg,.jpeg,.png,.webp,.pdf" style="display:none;"
                                        onchange="ksSp57PickFile('before', this.files[0])">
                                    <div id="sp57-before-lbl" class="ks-kur-dz-text" style="font-size:0.75rem;">
                                        ${src.fotoBefore?.name ? `📷 <strong>${sp57Esc(src.fotoBefore.name)}</strong>` : '📷 Pilih Foto Before'}
                                    </div>
                                </div>
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                                <label>Foto Sesudah (AFTER)</label>
                                <div class="ks-kur-dropzone" style="padding:10px;"
                                    onclick="document.getElementById('sp57-after-in').click()">
                                    <input type="file" id="sp57-after-in" accept=".jpg,.jpeg,.png,.webp,.pdf" style="display:none;"
                                        onchange="ksSp57PickFile('after', this.files[0])">
                                    <div id="sp57-after-lbl" class="ks-kur-dz-text" style="font-size:0.75rem;">
                                        ${src.fotoAfter?.name ? `✅ <strong>${sp57Esc(src.fotoAfter.name)}</strong>` : '✅ Pilih Foto After'}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksSarprasTutupModal()">Batal</button>
                        <button type="submit" id="btn-sp57-m-save" class="btn btn-primary">💾 Simpan Pemeliharaan</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

async function ksSp57SimpanPemeliharaan(event, editId, fromDamageId) {
    event.preventDefault();
    if (!window._ksSarprasLastCtx) return;
    const { sess, ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    if (!Array.isArray(store.maintenances)) store.maintenances = [];

    const btn = document.getElementById('btn-sp57-m-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

    try {
        const idx = editId ? store.maintenances.findIndex(m => m.id === editId) : -1;
        const existing = idx !== -1 ? store.maintenances[idx] : null;
        let fotoBefore = existing?.fotoBefore || window._ksSp57State._presetBeforeMeta || null;
        let fotoAfter = existing?.fotoAfter || null;

        if (window._ksSp57State.pendingBeforeFile && typeof EduFileVault !== 'undefined') {
            fotoBefore = await EduFileVault.saveFile(window._ksSp57State.pendingBeforeFile, {
                schoolId: ctx.school.id,
                category: 'sarpras_maint_before'
            });
        }
        if (window._ksSp57State.pendingAfterFile && typeof EduFileVault !== 'undefined') {
            fotoAfter = await EduFileVault.saveFile(window._ksSp57State.pendingAfterFile, {
                schoolId: ctx.school.id,
                category: 'sarpras_maint_after'
            });
        }

        const targetSel = document.getElementById('sp57-m-target');
        const rawTarget = targetSel?.value || 'umum::';
        const [targetType, targetId] = rawTarget.split('::');
        const targetLabel = targetType !== 'umum' ? (targetSel?.options[targetSel.selectedIndex]?.text || '') : '';
        const statusVal = document.getElementById('sp57-m-status')?.value || 'dijadwalkan';
        const nowIso = new Date().toISOString();

        const mId = existing?.id || ('mnt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5));
        const linkedDmgId = existing?.fromDamageId || fromDamageId || '';

        const payload = {
            id:                mId,
            fromDamageId:      linkedDmgId,
            targetType:        targetType || 'umum',
            targetId:          targetId || '',
            targetLabel,
            jenis:             document.getElementById('sp57-m-jenis')?.value || KS_SP57_MAINT_JENIS[0],
            status:            statusVal,
            judul:             (document.getElementById('sp57-m-judul')?.value || '').trim(),
            lokasi:            (document.getElementById('sp57-m-lokasi')?.value || '').trim(),
            tanggalMulai:      document.getElementById('sp57-m-mulai')?.value || sp57TodayStr(),
            tanggalSelesai:    document.getElementById('sp57-m-selesai')?.value || '',
            pelaksana:         (document.getElementById('sp57-m-pelaksana')?.value || '').trim(),
            sumberDana:        document.getElementById('sp57-m-dana')?.value || KS_SARPRAS_SUMBER_DANA[0],
            biayaEstimasi:     Math.max(0, Number(document.getElementById('sp57-m-est')?.value || 0)),
            biayaRealisasi:    Math.max(0, Number(document.getElementById('sp57-m-real')?.value || 0)),
            catatan:           (document.getElementById('sp57-m-cat')?.value || '').trim(),
            hasilPerbaikan:    existing?.hasilPerbaikan || '',
            fotoBefore,
            fotoAfter,
            restoredCondition: existing?.restoredCondition || false,
            updatedAt:         nowIso
        };

        if (idx !== -1) store.maintenances[idx] = payload;
        else store.maintenances.unshift(payload);

        // Sinkronisasi ke Laporan Kerusakan tertaut
        if (linkedDmgId) {
            const dmg = (store.damages || []).find(d => d.id === linkedDmgId);
            if (dmg) {
                dmg.linkedMaintId = mId;
                if (statusVal === 'selesai') {
                    dmg.status = 'selesai';
                    dmg.selesaiAt = nowIso;
                    if (fotoAfter) dmg.fotoAfter = fotoAfter;
                } else if (dmg.status === 'terbuka') {
                    dmg.status = 'ditangani';
                }
                dmg.updatedAt = nowIso;
            }
        }

        // Jika langsung disimpan dengan status "selesai", pulihkan kondisi objek
        if (statusVal === 'selesai' && !payload.restoredCondition && targetType !== 'umum') {
            if (sp57ApplyTargetCondition(store, targetType, targetId, 'baik')) {
                payload.restoredCondition = true;
            }
        }

        ksSarprasSaveSchoolStore(ctx.school.id, store);
        window._ksSp57State.pendingBeforeFile = null;
        window._ksSp57State.pendingAfterFile = null;
        window._ksSp57State._presetBeforeMeta = null;
        window._ksSp57State.subView = 'pemeliharaan';
        if (typeof ksSarprasTutupModal === 'function') ksSarprasTutupModal();

        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Simpan Pemeliharaan Sarpras', 'Portal Kepala Sekolah', `${payload.judul} (${payload.status})`, sess);
        }
        if (typeof showToast === 'function') showToast(`🛠️ Data pemeliharaan "${payload.judul}" berhasil disimpan.`, 'success');
        if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
    } catch (err) {
        console.error('[Tahap 57 - Simpan Pemeliharaan]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan pemeliharaan.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan Pemeliharaan'; }
    }
}

// Modal Khusus Penyelesaian Pemeliharaan (Upload Foto After + Pulihkan Kondisi Aset Jadi "Baik")
function ksSp57BukaModalSelesaiPemeliharaan(mntId) {
    if (!window._ksSarprasLastCtx) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const m = (store.maintenances || []).find(x => x.id === mntId);
    if (!m) return;

    window._ksSp57State.pendingAfterFile = null;
    const root = document.getElementById('ks-sarpras-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksSarprasTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 560px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#dcfce7; color:#166534;">PENYELESAIAN PEMELIHARAAN</span>
                        <h3>✅ Selesaikan Perbaikan & Unggah Foto After</h3>
                        <p><strong>${sp57Esc(m.judul)}</strong> • ${sp57Esc(m.lokasi)}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSarprasTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksSp57SubmitSelesaiPemeliharaan(event, '${sp57Esc(m.id)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sp57-fin-tgl">Tanggal Selesai *</label>
                                <input type="date" id="sp57-fin-tgl" class="form-control" value="${sp57TodayStr()}" required>
                            </div>
                            <div class="form-group">
                                <label for="sp57-fin-biaya">Realisasi Biaya Akhir (Rp)</label>
                                <input type="number" id="sp57-fin-biaya" class="form-control" min="0" step="10000"
                                    value="${sp57Esc(m.biayaRealisasi || m.biayaEstimasi || 0)}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="sp57-fin-hasil">Catatan Hasil Perbaikan *</label>
                            <textarea id="sp57-fin-hasil" class="form-control" rows="2" required
                                placeholder="Contoh: Atap sudah ditambal rapi, plafon diganti baru dan dicat ulang.">${sp57Esc(m.hasilPerbaikan || '')}</textarea>
                        </div>

                        ${m.targetType && m.targetType !== 'umum' ? `
                            <div class="form-group">
                                <label class="ks-pk49-prio-check" style="background:#f0fdf4; border-color:#86efac; color:#166534;">
                                    <input type="checkbox" id="sp57-fin-restore" checked>
                                    <span>🟢 Pulihkan kondisi <strong>${sp57Esc(m.targetLabel || m.lokasi)}</strong> otomatis menjadi <strong>Baik</strong></span>
                                </label>
                            </div>
                        ` : ''}

                        <div class="form-group" style="margin-bottom:0;">
                            <label>Foto Bukti Sesudah Perbaikan — <strong>AFTER</strong> (JPG, PNG, WEBP, PDF)</label>
                            <div class="ks-kur-dropzone" style="padding:12px;"
                                onclick="document.getElementById('sp57-after-in').click()">
                                <input type="file" id="sp57-after-in" accept=".jpg,.jpeg,.png,.webp,.pdf" style="display:none;"
                                    onchange="ksSp57PickFile('after', this.files[0])">
                                <div id="sp57-after-lbl" class="ks-kur-dz-text" style="font-size:0.79rem;">
                                    ${m.fotoAfter?.name
                                        ? `✅ Tersimpan: <strong>${sp57Esc(m.fotoAfter.name)}</strong> (klik untuk ganti)`
                                        : '📷 Klik untuk mengunggah foto hasil perbaikan (After)'}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksSarprasTutupModal()">Batal</button>
                        <button type="submit" id="btn-sp57-fin-save" class="btn btn-primary">✅ Sahkan Selesai & Pulihkan Kondisi</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

async function ksSp57SubmitSelesaiPemeliharaan(event, mntId) {
    event.preventDefault();
    if (!window._ksSarprasLastCtx) return;
    const { sess, ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const m = (store.maintenances || []).find(x => x.id === mntId);
    if (!m) return;

    const btn = document.getElementById('btn-sp57-fin-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

    try {
        let fotoAfter = m.fotoAfter || null;
        if (window._ksSp57State.pendingAfterFile && typeof EduFileVault !== 'undefined') {
            fotoAfter = await EduFileVault.saveFile(window._ksSp57State.pendingAfterFile, {
                schoolId: ctx.school.id,
                category: 'sarpras_maint_after'
            });
        }

        const nowIso = new Date().toISOString();
        m.status = 'selesai';
        m.tanggalSelesai = document.getElementById('sp57-fin-tgl')?.value || sp57TodayStr();
        m.biayaRealisasi = Math.max(0, Number(document.getElementById('sp57-fin-biaya')?.value || 0));
        m.hasilPerbaikan = (document.getElementById('sp57-fin-hasil')?.value || '').trim();
        m.fotoAfter = fotoAfter;
        m.updatedAt = nowIso;

        const shouldRestore = Boolean(document.getElementById('sp57-fin-restore')?.checked);
        let extraMsg = '';
        if (shouldRestore && m.targetType && m.targetType !== 'umum') {
            if (sp57ApplyTargetCondition(store, m.targetType, m.targetId, 'baik')) {
                m.restoredCondition = true;
                extraMsg = ' & kondisi aset otomatis dipulihkan menjadi Baik';
            }
        }

        // Tutup otomatis Laporan Kerusakan tertaut & salin Foto After
        if (m.fromDamageId) {
            const dmg = (store.damages || []).find(d => d.id === m.fromDamageId);
            if (dmg) {
                dmg.status = 'selesai';
                dmg.selesaiAt = nowIso;
                if (fotoAfter) dmg.fotoAfter = fotoAfter;
                dmg.updatedAt = nowIso;
            }
        }

        ksSarprasSaveSchoolStore(ctx.school.id, store);
        window._ksSp57State.pendingAfterFile = null;
        if (typeof ksSarprasTutupModal === 'function') ksSarprasTutupModal();

        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Selesaikan Pemeliharaan Sarpras', 'Portal Kepala Sekolah', m.judul, sess);
        }
        if (typeof showToast === 'function') {
            showToast(`✅ Pemeliharaan "${m.judul}" selesai${extraMsg}!`, 'success');
        }
        if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
    } catch (err) {
        console.error('[Tahap 57 - Selesai Pemeliharaan]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan penyelesaian pemeliharaan.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '✅ Sahkan Selesai & Pulihkan Kondisi'; }
    }
}

function ksSp57HapusPemeliharaan(mntId) {
    if (!window._ksSarprasLastCtx) return;
    if (!confirm('Hapus catatan pemeliharaan fasilitas ini?')) return;
    const { ctx } = window._ksSarprasLastCtx;
    const store = ksSarprasGetSchoolStore(ctx.school.id);
    const target = (store.maintenances || []).find(m => m.id === mntId);
    store.maintenances = (store.maintenances || []).filter(m => m.id !== mntId);

    if (target?.fromDamageId) {
        const dmg = (store.damages || []).find(d => d.id === target.fromDamageId);
        if (dmg && dmg.linkedMaintId === mntId) {
            dmg.linkedMaintId = '';
            if (dmg.status === 'ditangani' && !dmg.linkedProcId) dmg.status = 'terbuka';
        }
    }

    ksSarprasSaveSchoolStore(ctx.school.id, store);
    if (target && typeof EduFileVault !== 'undefined') {
        [target.fotoBefore?.fileId, target.fotoAfter?.fileId].forEach(fid => {
            if (fid && !sp57IsFileSharedInStore(store, fid, target.id)) {
                EduFileVault.deleteFile(fid).catch(() => {});
            }
        });
    }
    if (typeof showToast === 'function') showToast('Data pemeliharaan dihapus.', 'info');
    if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
}

// =========================================================
// 8. FILTER, SUB-VIEW & REGISTRASI SUB-TAB 4 SARPRAS
// =========================================================
function ksSp57SwitchSubView(viewId) {
    window._ksSp57State.subView = viewId === 'pemeliharaan' ? 'pemeliharaan' : 'kerusakan';
    if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
}
window.ksSp57SwitchSubView = ksSp57SwitchSubView;

function ksSp57SetFilter(key, val) {
    window._ksSp57State[key] = val;
    if (typeof ksSarprasRefreshUI === 'function') ksSarprasRefreshUI();
    if (key === 'dmgSearch' || key === 'mntSearch') {
        const cls = key === 'dmgSearch' ? '.ks-sp57-dsearch' : '.ks-sp57-msearch';
        const inp = document.querySelector(cls);
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

window.KEPSEK_SARPRAS_TAB_RENDERERS = window.KEPSEK_SARPRAS_TAB_RENDERERS || {};
window.KEPSEK_SARPRAS_TAB_RENDERERS.pemeliharaan = function (sess, ctx, pack) {
    return ksSarprasBuildTabPemeliharaanHTML(sess, ctx, pack);
};

// Pastikan thumbnail Before-After selalu termuat ulang saat pindah tab / refresh Sarpras
window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.ksSarprasRefreshUI === 'function' && !window.ksSarprasRefreshUI._isSp57Wrapped) {
        const origRefresh = window.ksSarprasRefreshUI;
        window.ksSarprasRefreshUI = function (...args) {
            const res = origRefresh.apply(this, args);
            if (window._ksSarprasState?.activeTab === 'pemeliharaan') {
                setTimeout(ksSp57HydrateThumbnails, 55);
            } else {
                sp57RevokeThumbs();
            }
            return res;
        };
        window.ksSarprasRefreshUI._isSp57Wrapped = true;
    }
});