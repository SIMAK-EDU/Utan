/* =========================================================
   TAHAP 67: GALERI ALBUM FOTO (MULTI-UPLOAD + AUTO-KOMPRESI
   + CETAK LAMPIRAN 2-KOLOM), MODERASI SETORAN GURU & PORTAL
   SETOR DOKUMENTASI TERPISAH (#/setor-dokumentasi/:token)
   ========================================================= */

const KS_LD67_ALBUM_KATEGORI = [
    'Pembelajaran & Asesmen Kelas',
    'Hari Belajar Guru (HBG)',
    'Program Sekolah Hijau & Lingkungan',
    'Upacara & Peringatan Hari Besar',
    'Ekstrakurikuler, Kokurikuler & Lomba',
    'Rapat, Kemitraan & Komite Sekolah',
    'Sarpras, Kerja Bakti & Kegiatan Umum'
];
window.KS_LD67_ALBUM_KATEGORI = KS_LD67_ALBUM_KATEGORI;

window._ksLd67State = {
    // Sub-Tab 2 (Galeri Album)
    albumSearch: '',
    albumFilterKat: 'all',
    selectedAlbumId: '',
    pendingBatchFiles: [],
    // Sub-Tab 4 (Moderasi Setoran Guru)
    subSearch: '',
    subFilterStatus: 'all', // 'all' | 'pending' | 'approved' | 'rejected'
    // Portal Setor Guru (#/setor-dokumentasi/:token)
    portalJenis: 'foto',    // 'foto' | 'laporan'
    portalPendingFiles: []
};

const ksLd67ThumbUrls = new Set();
const ksLd67PrintUrls = new Set();

// =========================================================
// 1. HELPER AUTO-KOMPRESI FOTO CANVAS, THUMBNAIL & REFERENSI FILE
// =========================================================
function ld67RevokeThumbs() {
    ksLd67ThumbUrls.forEach(u => {
        try { URL.revokeObjectURL(u); } catch (e) {}
    });
    ksLd67ThumbUrls.clear();
}

function ld67RevokePrintUrls() {
    ksLd67PrintUrls.forEach(u => {
        try { URL.revokeObjectURL(u); } catch (e) {}
    });
    ksLd67PrintUrls.clear();
}

function ld67GetKepsekName(schoolId, fallback = 'Kepala Sekolah') {
    try {
        if (typeof ksProfilGetData === 'function') {
            const pf = ksProfilGetData(schoolId);
            if (pf?.identitas?.kepalaSekolah) return pf.identitas.kepalaSekolah;
        }
        const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
        const ks = users.find(u => u.schoolId === schoolId && u.role === 'kepsek' && u.status !== 'nonaktif');
        if (ks?.nama) return ks.nama;
    } catch (e) {}
    return fallback;
}

function ld67IsFileReferencedInBucket(yr, fileId, ignoreSubId = '') {
    if (!fileId || !yr) return false;
    for (const r of (yr.reports || [])) {
        if (r.file?.fileId === fileId) return true;
    }
    for (const a of (yr.albums || [])) {
        for (const p of (a.photos || [])) {
            if (p.file?.fileId === fileId) return true;
        }
    }
    for (const s of (yr.submissions || [])) {
        if (s.id === ignoreSubId) continue;
        for (const f of (s.files || [])) {
            if ((f.file?.fileId || f.fileId) === fileId) return true;
        }
    }
    return false;
}

// Auto-kompresi gambar via HTML5 Canvas (menjaga ketajaman cetak 2-kolom sekaligus hemat kuota)
function ksLd67CompressImageFile(file, maxDim = 1400, quality = 0.8) {
    return new Promise((resolve) => {
        if (!file || !String(file.type || '').startsWith('image/') || file.size < 220 * 1024) {
            resolve({ file, savedBytes: 0 });
            return;
        }
        const objUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            try {
                let w = img.naturalWidth || img.width;
                let h = img.naturalHeight || img.height;
                if (w > maxDim || h > maxDim) {
                    if (w >= h) {
                        h = Math.round((h * maxDim) / w);
                        w = maxDim;
                    } else {
                        w = Math.round((w * maxDim) / h);
                        h = maxDim;
                    }
                }
                const canvas = document.createElement('canvas');
                canvas.width = Math.max(1, w);
                canvas.height = Math.max(1, h);
                const ctx2d = canvas.getContext('2d');
                ctx2d.fillStyle = '#ffffff';
                ctx2d.fillRect(0, 0, canvas.width, canvas.height);
                ctx2d.drawImage(img, 0, 0, canvas.width, canvas.height);

                canvas.toBlob((blob) => {
                    URL.revokeObjectURL(objUrl);
                    if (!blob || blob.size >= file.size) {
                        resolve({ file, savedBytes: 0 });
                        return;
                    }
                    const baseName = String(file.name || 'foto').replace(/\.[^.]+$/, '');
                    const outFile = new File([blob], `${baseName}.jpg`, {
                        type: 'image/jpeg',
                        lastModified: Date.now()
                    });
                    resolve({ file: outFile, savedBytes: Math.max(0, file.size - outFile.size) });
                }, 'image/jpeg', quality);
            } catch (e) {
                URL.revokeObjectURL(objUrl);
                resolve({ file, savedBytes: 0 });
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(objUrl);
            resolve({ file, savedBytes: 0 });
        };
        img.src = objUrl;
    });
}

async function ksLd67HydrateThumbnails() {
    if (typeof EduFileVault === 'undefined') return;
    const imgs = document.querySelectorAll('img[data-ld67-thumb-id]');
    if (!imgs.length) return;

    ld67RevokeThumbs();
    for (const img of imgs) {
        const fid = img.getAttribute('data-ld67-thumb-id');
        if (!fid) continue;
        try {
            const rec = await EduFileVault.getFile(fid);
            if (!rec || !rec.blob) continue;
            const url = URL.createObjectURL(rec.blob);
            ksLd67ThumbUrls.add(url);
            img.src = url;
            img.style.display = 'block';
            const ph = img.parentElement?.querySelector('.ks-ld67-thumb-ph');
            if (ph) ph.style.display = 'none';
        } catch (e) {}
    }
}

// =========================================================
// 2. SUB-TAB 2: GALERI ALBUM DOKUMENTASI KEGIATAN
// =========================================================
function ksLapdokBuildTabGaleriHTML(sess, ctx, store, yr) {
    const st = window._ksLd67State;
    const albums = Array.isArray(yr.albums) ? yr.albums : [];

    // Jika sedang membuka ruang detail sebuah album
    if (st.selectedAlbumId) {
        const activeAlbum = albums.find(a => a.id === st.selectedAlbumId);
        if (activeAlbum) {
            setTimeout(ksLd67HydrateThumbnails, 55);
            return ld67BuildAlbumDetailHTML(sess, ctx, store, activeAlbum);
        }
        st.selectedAlbumId = '';
    }

    const q = (st.albumSearch || '').trim().toLowerCase();
    const filtered = albums.filter(a => {
        if (st.albumFilterKat !== 'all' && a.kategori !== st.albumFilterKat) return false;
        if (q) {
            const hay = `${a.judul} ${a.kategori} ${a.lokasi || ''} ${a.picNama || ''} ${a.ringkasan || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const totalFotoAll = albums.reduce((acc, a) => acc + (Array.isArray(a.photos) ? a.photos.length : 0), 0);
    setTimeout(ksLd67HydrateThumbnails, 55);

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🖼️ Galeri Album Dokumentasi Kegiatan — Tahun ${ldEsc(store.activeYear)} (${filtered.length} Album)</h3>
                        <span class="ks-pf-lock-badge is-locked">📷 ${totalFotoAll} Foto Terkompresi Otomatis</span>
                    </div>
                    <p>Kelompokkan foto per kegiatan agar rapi, ringan disimpan, dan siap dicetak menjadi <strong>Lembar Lampiran Foto 2-Kolom</strong> hemat tinta.</p>
                </div>
                <button type="button" class="ks-btn-primary" onclick="ksLd67BukaModalAlbum('')">
                    + Buat Album Kegiatan Baru
                </button>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:14px;">
                <input type="text" class="form-control ks-gtk-search ks-ld67-asearch"
                    placeholder="🔍 Cari judul kegiatan, lokasi, penanggung jawab, atau ringkasan album..."
                    value="${ldEsc(st.albumSearch)}"
                    oninput="ksLd67SetFilter('albumSearch', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksLd67SetFilter('albumFilterKat', this.value)">
                    <option value="all" ${st.albumFilterKat === 'all' ? 'selected' : ''}>Semua Kategori (${albums.length})</option>
                    ${KS_LD67_ALBUM_KATEGORI.map(k => `<option value="${ldEsc(k)}" ${st.albumFilterKat === k ? 'selected' : ''}>${ldEsc(k)}</option>`).join('')}
                </select>
            </div>

            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:32px;">
                    ${albums.length === 0
                        ? `Belum ada album foto kegiatan untuk Tahun ${ldEsc(store.activeYear)}. Klik <strong>+ Buat Album Kegiatan Baru</strong> untuk mulai mengunggah foto dokumentasi.`
                        : 'Tidak ada album kegiatan yang cocok dengan filter atau pencarian Anda.'}
                </div>
            ` : `
                <div class="ks-ld67-album-grid">
                    ${filtered.map(alb => {
                        const photos = Array.isArray(alb.photos) ? alb.photos : [];
                        const coverPhoto = (alb.coverPhotoId && photos.find(p => p.id === alb.coverPhotoId)) || photos[0] || null;
                        const coverFileId = coverPhoto?.file?.fileId || '';
                        return `
                            <article class="ks-ld67-album-card">
                                <div class="ks-ld67-album-cover" onclick="ksLd67BukaAlbum('${ldEsc(alb.id)}')">
                                    ${coverFileId ? `
                                        <img data-ld67-thumb-id="${ldEsc(coverFileId)}" alt="${ldEsc(alb.judul)}" style="display:none;">
                                        <div class="ks-ld67-thumb-ph"><span>🖼️</span><small>Memuat sampul...</small></div>
                                    ` : `
                                        <div class="ks-ld67-thumb-ph"><span>📷</span><small>Belum ada foto</small></div>
                                    `}
                                    <span class="ks-ld67-album-count">📷 ${photos.length} Foto</span>
                                </div>

                                <div class="ks-ld67-album-body">
                                    <span class="ks-group-chip" style="margin-bottom:5px; display:inline-block;">${ldEsc(alb.kategori)}</span>
                                    <h4 onclick="ksLd67BukaAlbum('${ldEsc(alb.id)}')">${ldEsc(alb.judul)}</h4>
                                    <div class="siswa-cell-sub">
                                        📅 ${ldEsc(ldFormatTanggal(alb.tanggal))}${alb.lokasi ? ` • 📍 ${ldEsc(alb.lokasi)}` : ''}
                                    </div>
                                    ${alb.ringkasan ? `<p class="ks-ld67-album-desc">${ldEsc(alb.ringkasan)}</p>` : ''}

                                    <div class="ks-ld67-album-foot">
                                        <button type="button" class="ks-btn-primary" style="padding:6px 11px; font-size:0.77rem;"
                                            onclick="ksLd67BukaAlbum('${ldEsc(alb.id)}')">
                                            📂 Buka Album
                                        </button>
                                        <div style="display:flex; gap:5px;">
                                            ${photos.length > 0 ? `
                                                <button type="button" class="btn-sm btn-soft-neutral" title="Cetak Lembar Lampiran Foto 2-Kolom"
                                                    onclick="ksLd67CetakLampiranFoto('${ldEsc(alb.id)}')">🖨️</button>
                                            ` : ''}
                                            <button type="button" class="btn-sm btn-soft-primary" title="Edit Info Album"
                                                onclick="ksLd67BukaModalAlbum('${ldEsc(alb.id)}')">✏️</button>
                                            <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Album"
                                                onclick="ksLd67HapusAlbum('${ldEsc(alb.id)}')">🗑️</button>
                                        </div>
                                    </div>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>
    `;
}

// Tampilan Detail Album: Multi-Upload Foto + Grid Foto + Cetak Lampiran 2-Kolom
function ld67BuildAlbumDetailHTML(sess, ctx, store, alb) {
    const photos = Array.isArray(alb.photos) ? alb.photos : [];
    const totalBytes = photos.reduce((a, p) => a + (Number(p.file?.size) || 0), 0);

    return `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <button type="button" class="btn-sm btn-soft-neutral" style="margin-bottom:8px;" onclick="ksLd67TutupAlbum()">
                        ← Kembali ke Daftar Album
                    </button>
                    <div class="ks-pf-title-row">
                        <h3>📂 ${ldEsc(alb.judul)}</h3>
                        <span class="ks-group-chip">${ldEsc(alb.kategori)}</span>
                        <span class="ks-pf-lock-badge is-locked">📷 ${photos.length} Foto (${ldEsc(ldFormatBytes(totalBytes))})</span>
                    </div>
                    <p>
                        📅 ${ldEsc(ldFormatTanggal(alb.tanggal))}
                        ${alb.lokasi ? ` • 📍 ${ldEsc(alb.lokasi)}` : ''}
                        ${alb.picNama ? ` • 👨‍🏫 PIC: <strong>${ldEsc(alb.picNama)}</strong>` : ''}
                    </p>
                    ${alb.ringkasan ? `<p style="margin-top:4px; color:#334155;">${ldEsc(alb.ringkasan)}</p>` : ''}
                </div>

                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:flex-start;">
                    <button type="button" class="ks-btn-primary" onclick="ksLd67BukaModalUploadFoto('${ldEsc(alb.id)}')">
                        ⬆️ Unggah Banyak Foto
                    </button>
                    ${photos.length > 0 ? `
                        <button type="button" class="ks-btn-outline" onclick="ksLd67CetakLampiranFoto('${ldEsc(alb.id)}')">
                            🖨️ Cetak Lampiran 2-Kolom
                        </button>
                    ` : ''}
                    <button type="button" class="btn-sm btn-soft-primary" style="padding:7px 11px;" onclick="ksLd67BukaModalAlbum('${ldEsc(alb.id)}')">
                        ✏️ Edit Info
                    </button>
                </div>
            </div>

            ${photos.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:32px;">
                    Album ini belum berisi foto. Klik <strong>⬆️ Unggah Banyak Foto</strong> di kanan atas untuk memilih 1 atau beberapa foto sekaligus (otomatis dikompres agar ringan).
                </div>
            ` : `
                <div class="ks-ld67-photo-grid">
                    ${photos.map((ph, idx) => {
                        const isCover = (alb.coverPhotoId && alb.coverPhotoId === ph.id) || (!alb.coverPhotoId && idx === 0);
                        return `
                            <article class="ks-ld67-photo-card ${isCover ? 'is-cover' : ''}">
                                <div class="ks-ld67-photo-img-wrap"
                                    onclick="EduDocViewer.openModal('${ldEsc(ph.file?.fileId || '')}', '${ldEsc(ph.caption || alb.judul)}')">
                                    <img data-ld67-thumb-id="${ldEsc(ph.file?.fileId || '')}" alt="${ldEsc(ph.caption || 'Foto Kegiatan')}" style="display:none;">
                                    <div class="ks-ld67-thumb-ph"><span>🖼️</span><small>Memuat...</small></div>
                                    <span class="ks-ld67-photo-idx">#${idx + 1}</span>
                                    ${isCover ? `<span class="ks-ld67-cover-pill">⭐ Sampul</span>` : ''}
                                </div>
                                <div class="ks-ld67-photo-meta">
                                    <div class="ks-ld67-photo-cap" title="${ldEsc(ph.caption || '')}">
                                        ${ph.caption ? ldEsc(ph.caption) : `<span class="ks-pf-empty-txt">Tanpa keterangan foto</span>`}
                                    </div>
                                    <div class="siswa-cell-sub">
                                        ${ldEsc(ldFormatBytes(ph.file?.size))} • ${ldEsc(ph.uploadedBy || 'Kepsek')}
                                    </div>
                                    <div class="ks-ld67-photo-acts">
                                        <button type="button" class="btn-sm btn-soft-primary" title="Perbesar"
                                            onclick="EduDocViewer.openModal('${ldEsc(ph.file?.fileId || '')}', '${ldEsc(ph.caption || alb.judul)}')">🔍</button>
                                        <button type="button" class="btn-sm btn-soft-neutral" title="Ubah Keterangan (Caption)"
                                            onclick="ksLd67EditCaptionFoto('${ldEsc(alb.id)}', '${ldEsc(ph.id)}')">✏️</button>
                                        ${!isCover ? `
                                            <button type="button" class="btn-sm btn-soft-neutral" title="Jadikan Foto Sampul Album"
                                                onclick="ksLd67SetCoverAlbum('${ldEsc(alb.id)}', '${ldEsc(ph.id)}')">⭐</button>
                                        ` : ''}
                                        <button type="button" class="btn-sm btn-soft-neutral" title="Unduh Foto"
                                            onclick="EduFileVault.downloadFile('${ldEsc(ph.file?.fileId || '')}', '${ldEsc(ph.file?.name || 'foto.jpg')}')">⬇️</button>
                                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Foto"
                                            onclick="ksLd67HapusFoto('${ldEsc(alb.id)}', '${ldEsc(ph.id)}')">🗑️</button>
                                    </div>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>
    `;
}

// =========================================================
// 3. GENERATOR CETAK LEMBAR LAMPIRAN FOTO 2-KOLOM (HEMAT TINTA)
// =========================================================
async function ksLd67CetakLampiranFoto(albumId) {
    if (!window._ksLapdokLastCtx || typeof EduFileVault === 'undefined') return;
    const { sess, ctx } = window._ksLapdokLastCtx;
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const yr = store.years[store.activeYear];
    const alb = (yr.albums || []).find(a => a.id === albumId);
    if (!alb || !Array.isArray(alb.photos) || alb.photos.length === 0) {
        if (typeof showToast === 'function') showToast('Album belum memiliki foto untuk dicetak.', 'warning');
        return;
    }

    if (typeof showToast === 'function') showToast('🖨️ Menyiapkan lembar lampiran foto 2-kolom...', 'info');
    ld67RevokePrintUrls();

    const loadedPhotos = [];
    for (const ph of alb.photos) {
        if (!ph.file?.fileId) continue;
        try {
            const rec = await EduFileVault.getFile(ph.file.fileId);
            if (rec?.blob) {
                const u = URL.createObjectURL(rec.blob);
                ksLd67PrintUrls.add(u);
                loadedPhotos.push({ url: u, caption: ph.caption || '', name: ph.file.name || '' });
            }
        } catch (e) {}
    }

    if (loadedPhotos.length === 0) {
        if (typeof showToast === 'function') showToast('File foto tidak ditemukan di penyimpanan perangkat ini.', 'error');
        return;
    }

    const kepsekName = ld67GetKepsekName(ctx.school.id, sess?.nama || 'Kepala Sekolah');

    let stage = document.getElementById('ld67-photo-print-stage');
    if (!stage) {
        stage = document.createElement('div');
        stage.id = 'ld67-photo-print-stage';
        stage.className = 'ld67-photo-print-stage';
        document.body.appendChild(stage);
    }

    stage.innerHTML = `
        <div class="ks-ld67-print-sheet">
            <div class="ks-rp64-print-kop">
                <h1>LAMPIRAN DOKUMENTASI FOTO KEGIATAN</h1>
                <h2>${ldEsc(ctx.school.nama)} (NPSN: ${ldEsc(ctx.school.npsn)})</h2>
            </div>

            <table class="ks-sr61-disp-table" style="margin-bottom:14px;">
                <tbody>
                    <tr>
                        <td style="width:19%;"><strong>Nama Kegiatan</strong></td>
                        <td style="width:39%;"><strong>${ldEsc(alb.judul)}</strong></td>
                        <td style="width:16%;"><strong>Tanggal</strong></td>
                        <td style="width:26%;">${ldEsc(ldFormatTanggal(alb.tanggal))}</td>
                    </tr>
                    <tr>
                        <td><strong>Kategori</strong></td>
                        <td>${ldEsc(alb.kategori)}</td>
                        <td><strong>Lokasi / PIC</strong></td>
                        <td>${ldEsc(alb.lokasi || '-')}${alb.picNama ? ` • ${ldEsc(alb.picNama)}` : ''}</td>
                    </tr>
                    ${alb.ringkasan ? `
                        <tr>
                            <td><strong>Ringkasan</strong></td>
                            <td colspan="3">${ldEsc(alb.ringkasan)}</td>
                        </tr>
                    ` : ''}
                </tbody>
            </table>

            <div class="ks-ld67-print-grid">
                ${loadedPhotos.map((p, idx) => `
                    <figure class="ks-ld67-print-fig">
                        <div class="ks-ld67-print-img-box">
                            <img src="${p.url}" alt="Dokumentasi ${idx + 1}">
                        </div>
                        <figcaption>
                            <strong>Gambar ${idx + 1}.</strong> ${ldEsc(p.caption || alb.judul)}
                        </figcaption>
                    </figure>
                `).join('')}
            </div>

            <div class="ks-pkg-print-sign" style="display:flex; margin-top:24px;">
                <div>
                    <p>Mengetahui,<br>Kepala ${ldEsc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${ldEsc(kepsekName)}</strong>
                </div>
            </div>
        </div>
    `;

    // Tunggu seluruh gambar siap ter-render sebelum dialog cetak dibuka
    const imgEls = Array.from(stage.querySelectorAll('img'));
    await Promise.all(imgEls.map(img => img.complete ? Promise.resolve() : new Promise(res => {
        img.onload = res;
        img.onerror = res;
    })));

    document.body.classList.add('ld67-print-photosheet');
    const cleanup = () => {
        document.body.classList.remove('ld67-print-photosheet');
        window.removeEventListener('afterprint', cleanup);
        setTimeout(ld67RevokePrintUrls, 1500);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1500);
}

// =========================================================
// 4. MODAL ALBUM BARU / EDIT & MODAL MULTI-UPLOAD FOTO
// =========================================================
function ksLd67BukaModalAlbum(editId = '') {
    if (!window._ksLapdokLastCtx) return;
    const { sess, ctx } = window._ksLapdokLastCtx;
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const yr = store.years[store.activeYear];
    const cur = editId ? (yr.albums || []).find(a => a.id === editId) : null;
    const staffList = typeof ksProkerGetSchoolStaffOptions === 'function' ? ksProkerGetSchoolStaffOptions(ctx) : [];

    const root = document.getElementById('ks-lapdok-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksLapdokTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 580px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">GALERI ALBUM KEGIATAN • ${ldEsc(store.activeYear)}</span>
                        <h3>${cur ? '✏️ Edit Info Album Kegiatan' : '🖼️ Buat Album Foto Kegiatan Baru'}</h3>
                        <p>Setelah album dibuat, Anda dapat langsung mengunggah banyak foto sekaligus dengan auto-kompresi.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksLapdokTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksLd67SimpanAlbum(event, '${ldEsc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="ld67-a-judul">Judul Album / Nama Kegiatan *</label>
                            <input type="text" id="ld67-a-judul" class="form-control" required autofocus
                                placeholder="Contoh: Penanaman Pohon Sekolah Hijau / Hari Belajar Guru Senin"
                                value="${ldEsc(cur?.judul || '')}">
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="ld67-a-kat">Kategori Kegiatan *</label>
                                <select id="ld67-a-kat" class="form-control" required>
                                    ${KS_LD67_ALBUM_KATEGORI.map(k => `<option value="${ldEsc(k)}" ${(cur?.kategori || KS_LD67_ALBUM_KATEGORI[0]) === k ? 'selected' : ''}>${ldEsc(k)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="ld67-a-tgl">Tanggal Kegiatan *</label>
                                <input type="date" id="ld67-a-tgl" class="form-control" value="${ldEsc(cur?.tanggal || ldTodayStr())}" required>
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="ld67-a-lok">Lokasi Kegiatan</label>
                                <input type="text" id="ld67-a-lok" class="form-control" placeholder="Halaman Sekolah / Ruang Kelas" value="${ldEsc(cur?.lokasi || 'Lingkungan Sekolah')}">
                            </div>
                            <div class="form-group">
                                <label for="ld67-a-pic">Koordinator / Penanggung Jawab</label>
                                <input type="text" id="ld67-a-pic" class="form-control" list="ld67-staff-dl" value="${ldEsc(cur?.picNama || sess?.nama || '')}">
                                <datalist id="ld67-staff-dl">
                                    ${staffList.map(g => `<option value="${ldEsc(g.nama)}"></option>`).join('')}
                                </datalist>
                            </div>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label for="ld67-a-ringkas">Ringkasan Kegiatan (Tampil di Lembar Cetak Foto)</label>
                            <textarea id="ld67-a-ringkas" class="form-control" rows="2"
                                placeholder="Ringkasan singkat pelaksanaan kegiatan, peserta yang terlibat, dan hasilnya...">${ldEsc(cur?.ringkasan || '')}</textarea>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksLapdokTutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan Album Kegiatan</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksLd67SimpanAlbum(event, editId) {
    event.preventDefault();
    if (!window._ksLapdokLastCtx) return;
    const { ctx } = window._ksLapdokLastCtx;
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const yr = store.years[store.activeYear];

    const idx = editId ? yr.albums.findIndex(a => a.id === editId) : -1;
    const existing = idx !== -1 ? yr.albums[idx] : null;
    const albId = existing?.id || ('alb_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5));

    const payload = {
        id:           albId,
        judul:        (document.getElementById('ld67-a-judul')?.value || '').trim(),
        kategori:     document.getElementById('ld67-a-kat')?.value || KS_LD67_ALBUM_KATEGORI[0],
        tanggal:      document.getElementById('ld67-a-tgl')?.value || ldTodayStr(),
        lokasi:       (document.getElementById('ld67-a-lok')?.value || '').trim(),
        picNama:      (document.getElementById('ld67-a-pic')?.value || '').trim(),
        ringkasan:    (document.getElementById('ld67-a-ringkas')?.value || '').trim(),
        coverPhotoId: existing?.coverPhotoId || '',
        photos:       Array.isArray(existing?.photos) ? existing.photos : [],
        updatedAt:    new Date().toISOString()
    };

    if (idx !== -1) yr.albums[idx] = payload;
    else yr.albums.unshift(payload);

    ksLapdokSaveSchoolStore(ctx.school.id, store);
    window._ksLd67State.selectedAlbumId = albId;
    ksLapdokTutupModal();
    if (typeof showToast === 'function') showToast(`🖼️ Album "${payload.judul}" siap digunakan.`, 'success');
    ksLapdokRefreshUI();
}

function ksLd67BukaAlbum(albumId) {
    window._ksLd67State.selectedAlbumId = albumId;
    ksLapdokRefreshUI();
}

function ksLd67TutupAlbum() {
    window._ksLd67State.selectedAlbumId = '';
    ksLapdokRefreshUI();
}

function ksLd67HapusAlbum(albumId) {
    if (!window._ksLapdokLastCtx) return;
    if (!confirm('Hapus album kegiatan ini beserta seluruh foto di dalamnya?')) return;
    const { ctx } = window._ksLapdokLastCtx;
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const yr = store.years[store.activeYear];
    const target = (yr.albums || []).find(a => a.id === albumId);
    yr.albums = (yr.albums || []).filter(a => a.id !== albumId);
    ksLapdokSaveSchoolStore(ctx.school.id, store);

    if (target && typeof EduFileVault !== 'undefined') {
        (target.photos || []).forEach(p => {
            if (p.file?.fileId && !ld67IsFileReferencedInBucket(yr, p.file.fileId)) {
                EduFileVault.deleteFile(p.file.fileId).catch(() => {});
            }
        });
    }
    if (window._ksLd67State.selectedAlbumId === albumId) window._ksLd67State.selectedAlbumId = '';
    if (typeof showToast === 'function') showToast('Album kegiatan dihapus.', 'info');
    ksLapdokRefreshUI();
}

// Multi-Upload Foto + Auto-Kompresi Canvas
function ksLd67PickBatchPhotos(fileList) {
    if (!fileList || !fileList.length || typeof EduFileVault === 'undefined') return;
    const valid = [];
    for (const f of Array.from(fileList)) {
        const chk = EduFileVault.validateFile(f, ['jpg', 'jpeg', 'png', 'webp']);
        if (chk.ok) {
            valid.push({ file: f, caption: '' });
        }
    }
    if (valid.length === 0) {
        if (typeof showToast === 'function') showToast('Pilih file foto berformat JPG, PNG, atau WEBP.', 'warning');
        return;
    }
    window._ksLd67State.pendingBatchFiles = valid.slice(0, 15);
    ksLd67RenderBatchPreviewList();
}

function ksLd67RenderBatchPreviewList() {
    const box = document.getElementById('ld67-batch-list');
    if (!box) return;
    const list = window._ksLd67State.pendingBatchFiles || [];
    if (list.length === 0) {
        box.innerHTML = '';
        return;
    }
    box.innerHTML = `
        <div class="ks-pf-subbox" style="margin-top:10px;">
            <div class="ks-pf-subbox-title">📷 ${list.length} Foto Siap Dikompresi & Diunggah (Isi Keterangan Opsional)</div>
            <div style="display:flex; flex-direction:column; gap:7px;">
                ${list.map((it, i) => `
                    <div class="ks-ld67-batch-row">
                        <span class="ks-sup47-rub-num">${i + 1}</span>
                        <div style="flex:1; min-width:0;">
                            <div class="siswa-cell-sub" style="margin-bottom:3px; color:#0f172a; font-weight:700;">
                                ${ldEsc(it.file.name)} (${ldEsc(ldFormatBytes(it.file.size))})
                            </div>
                            <input type="text" class="form-control ld67-cap-input" data-idx="${i}"
                                style="padding:5px 9px; font-size:0.79rem;"
                                placeholder="Keterangan foto (misal: Guru & siswa menanam bibit kelengkeng)"
                                value="${ldEsc(it.caption)}">
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

function ksLd67BukaModalUploadFoto(albumId) {
    window._ksLd67State.pendingBatchFiles = [];
    const root = document.getElementById('ks-lapdok-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksLapdokTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 600px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">MULTI-UPLOAD + AUTO-KOMPRESI CERDAS</span>
                        <h3>⬆️ Unggah Banyak Foto ke Album</h3>
                        <p>Pilih hingga 15 foto sekaligus (JPG/PNG/WEBP). Foto besar otomatis dikompresi agar brankas tetap ringan namun tajam saat dicetak.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksLapdokTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksLd67SubmitBatchUpload(event, '${ldEsc(albumId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-kur-dropzone"
                            onclick="document.getElementById('ld67-batch-in').click()"
                            ondragover="event.preventDefault(); this.classList.add('is-drag');"
                            ondragleave="this.classList.remove('is-drag');"
                            ondrop="event.preventDefault(); this.classList.remove('is-drag'); if(event.dataTransfer.files.length) ksLd67PickBatchPhotos(event.dataTransfer.files);">
                            <input type="file" id="ld67-batch-in" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple style="display:none;"
                                onchange="ksLd67PickBatchPhotos(this.files)">
                            <div class="ks-kur-dz-ico">📷 🖼️</div>
                            <div class="ks-kur-dz-text">
                                <strong>Klik atau seret beberapa foto sekaligus</strong> ke area ini
                            </div>
                        </div>

                        <div id="ld67-batch-list"></div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksLapdokTutupModal()">Batal</button>
                        <button type="submit" id="btn-ld67-batch-save" class="btn btn-primary">⬆️ Kompres & Simpan Foto</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

async function ksLd67SubmitBatchUpload(event, albumId) {
    event.preventDefault();
    if (!window._ksLapdokLastCtx) return;
    const { sess, ctx } = window._ksLapdokLastCtx;
    const list = window._ksLd67State.pendingBatchFiles || [];
    if (list.length === 0) {
        if (typeof showToast === 'function') showToast('Pilih minimal 1 foto terlebih dahulu.', 'warning');
        return;
    }

    const capInputs = document.querySelectorAll('.ld67-cap-input');
    capInputs.forEach(inp => {
        const idx = parseInt(inp.dataset.idx, 10);
        if (list[idx]) list[idx].caption = inp.value.trim();
    });

    const btn = document.getElementById('btn-ld67-batch-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Mengompresi & menyimpan...'; }

    try {
        const store = ksLapdokGetSchoolStore(ctx.school.id);
        const yr = store.years[store.activeYear];
        const alb = (yr.albums || []).find(a => a.id === albumId);
        if (!alb) return;
        if (!Array.isArray(alb.photos)) alb.photos = [];

        let totalSaved = 0;
        let uploadedCount = 0;

        for (const item of list) {
            const comp = await ksLd67CompressImageFile(item.file, 1400, 0.8);
            totalSaved += comp.savedBytes;
            const fileMeta = await EduFileVault.saveFile(comp.file, {
                schoolId: ctx.school.id,
                category: 'dokumentasi_foto'
            });
            alb.photos.push({
                id: 'ph_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
                caption: item.caption || '',
                file: fileMeta,
                uploadedBy: sess?.nama || 'Kepala Sekolah',
                uploadedAt: new Date().toISOString()
            });
            uploadedCount++;
        }

        alb.updatedAt = new Date().toISOString();
        ksLapdokSaveSchoolStore(ctx.school.id, store);
        window._ksLd67State.pendingBatchFiles = [];
        ksLapdokTutupModal();

        const hematTxt = totalSaved > 50 * 1024 ? ` (hemat ${ldFormatBytes(totalSaved)} lewat auto-kompresi)` : '';
        if (typeof showToast === 'function') showToast(`📷 ${uploadedCount} foto berhasil disimpan ke album${hematTxt}!`, 'success');
        ksLapdokRefreshUI();
    } catch (err) {
        console.error('[Tahap 67 - Batch Upload Foto]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan foto dokumentasi.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '⬆️ Kompres & Simpan Foto'; }
    }
}

function ksLd67EditCaptionFoto(albumId, photoId) {
    if (!window._ksLapdokLastCtx) return;
    const { ctx } = window._ksLapdokLastCtx;
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const yr = store.years[store.activeYear];
    const alb = (yr.albums || []).find(a => a.id === albumId);
    const ph = (alb?.photos || []).find(p => p.id === photoId);
    if (!ph) return;

    const val = prompt('Masukkan keterangan (caption) foto untuk lembar dokumentasi:', ph.caption || '');
    if (val === null) return;
    ph.caption = val.trim();
    alb.updatedAt = new Date().toISOString();
    ksLapdokSaveSchoolStore(ctx.school.id, store);
    ksLapdokRefreshUI();
}

function ksLd67SetCoverAlbum(albumId, photoId) {
    if (!window._ksLapdokLastCtx) return;
    const { ctx } = window._ksLapdokLastCtx;
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const yr = store.years[store.activeYear];
    const alb = (yr.albums || []).find(a => a.id === albumId);
    if (!alb) return;
    alb.coverPhotoId = photoId;
    alb.updatedAt = new Date().toISOString();
    ksLapdokSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') showToast('⭐ Foto sampul album diperbarui.', 'success');
    ksLapdokRefreshUI();
}

function ksLd67HapusFoto(albumId, photoId) {
    if (!window._ksLapdokLastCtx) return;
    if (!confirm('Hapus foto ini dari album kegiatan?')) return;
    const { ctx } = window._ksLapdokLastCtx;
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const yr = store.years[store.activeYear];
    const alb = (yr.albums || []).find(a => a.id === albumId);
    if (!alb) return;
    const target = (alb.photos || []).find(p => p.id === photoId);
    alb.photos = (alb.photos || []).filter(p => p.id !== photoId);
    if (alb.coverPhotoId === photoId) alb.coverPhotoId = '';
    ksLapdokSaveSchoolStore(ctx.school.id, store);

    if (target?.file?.fileId && !ld67IsFileReferencedInBucket(yr, target.file.fileId) && typeof EduFileVault !== 'undefined') {
        EduFileVault.deleteFile(target.file.fileId).catch(() => {});
    }
    ksLapdokRefreshUI();
}

// =========================================================
// 5. SUB-TAB 4: KOTAK MASUK MODERASI SETORAN DOKUMENTASI GURU
// =========================================================
function ksLapdokBuildTabSetoranHTML(sess, ctx, store, yr) {
    const st = window._ksLd67State;
    const subs = Array.isArray(yr.submissions) ? yr.submissions : [];
    const pendingCount = subs.filter(s => s.status === 'pending').length;
    const approvedCount = subs.filter(s => s.status === 'approved').length;

    const q = (st.subSearch || '').trim().toLowerCase();
    const filtered = subs.filter(s => {
        if (st.subFilterStatus !== 'all' && s.status !== st.subFilterStatus) return false;
        if (q) {
            const hay = `${s.judul} ${s.teacherName} ${s.kategori || ''} ${s.keterangan || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const albumMap = new Map((yr.albums || []).map(a => [a.id, a.judul]));
    setTimeout(ksLd67HydrateThumbnails, 55);

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📨 Kotak Masuk Moderasi Setoran Dokumentasi Guru (${filtered.length})</h3>
                        <span class="${pendingCount > 0 ? 'ks-dev-pill' : 'ks-active-pill'}">
                            ${pendingCount > 0 ? `⏳ ${pendingCount} Menunggu Moderasi` : `✓ ${approvedCount} Diterbitkan`}
                        </span>
                    </div>
                    <p>Foto kegiatan dan laporan yang diunggah guru via Link Setor Dokumentasi atau Dashboard Guru masuk ke sini. Klik <strong>✅ Terima & Terbitkan</strong> untuk langsung memasukkannya ke Galeri Album atau Brankas Laporan.</p>
                </div>
                <button type="button" class="ks-btn-outline" onclick="ksLapdokBukaPortalSetor()">
                    🔗 Pratinjau Portal Setor Guru
                </button>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-ld67-ssearch"
                    placeholder="🔍 Cari judul kiriman, nama guru pengirim, atau kategori..."
                    value="${ldEsc(st.subSearch)}"
                    oninput="ksLd67SetFilter('subSearch', this.value)">

                <select class="form-control ks-gtk-sel" style="max-width:205px;" onchange="ksLd67SetFilter('subFilterStatus', this.value)">
                    <option value="all" ${st.subFilterStatus === 'all' ? 'selected' : ''}>Semua Status (${subs.length})</option>
                    <option value="pending" ${st.subFilterStatus === 'pending' ? 'selected' : ''}>⏳ Menunggu Moderasi (${pendingCount})</option>
                    <option value="approved" ${st.subFilterStatus === 'approved' ? 'selected' : ''}>✅ Diterima & Diterbitkan</option>
                    <option value="rejected" ${st.subFilterStatus === 'rejected' ? 'selected' : ''}>✕ Ditolak</option>
                </select>
            </div>

            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:28px;">
                    ${subs.length === 0
                        ? 'Belum ada setoran foto atau laporan dari guru pada tahun ini. Bagikan <strong>Link Setoran Dokumentasi</strong> di bagian atas ke grup WhatsApp sekolah.'
                        : 'Tidak ada setoran guru yang cocok dengan filter pencarian Anda.'}
                </div>
            ` : `
                <div class="ks-mv54-finding-stack">
                    ${filtered.map(s => {
                        const isFoto = s.jenis === 'foto';
                        const files = Array.isArray(s.files) ? s.files : [];
                        const targetAlbumTitle = s.targetAlbumId ? (albumMap.get(s.targetAlbumId) || 'Album Baru') : 'Buat Album Baru Otomatis';

                        return `
                            <article class="ks-ld67-sub-card st-${s.status}">
                                <div class="ks-pk49-card-head" style="margin-bottom:8px;">
                                    <div>
                                        <div class="ks-gtk-name-row">
                                            <span class="${s.status === 'approved' ? 'ks-active-pill' : (s.status === 'rejected' ? 'ks-sp55-alert-chip' : 'ks-dev-pill')}">
                                                ${s.status === 'approved' ? '✅ Diterbitkan' : (s.status === 'rejected' ? '✕ Ditolak' : '⏳ Menunggu Moderasi')}
                                            </span>
                                            <span class="ks-group-chip">${isFoto ? '📷 Setoran Foto (' + files.length + ')' : '📄 Setoran Laporan'}</span>
                                            <span class="ks-group-chip">${ldEsc(s.kategori || 'Umum')}</span>
                                        </div>
                                        <h4 style="margin:6px 0 3px; font-size:0.98rem; color:#0f172a;">${ldEsc(s.judul)}</h4>
                                        <div class="ks-gtk-subline">
                                            <span>👨‍🏫 Pengirim: <strong>${ldEsc(s.teacherName)}</strong> (${ldEsc(s.teacherTugas || 'Guru')})</span>
                                            <span>• 📅 Kegiatan: ${ldEsc(ldFormatTanggal(s.tanggal))}</span>
                                            <span>• Dikirim: ${ldEsc(ldFormatWaktu(s.submittedAt))}</span>
                                        </div>
                                        ${isFoto ? `<div class="siswa-cell-sub" style="color:#0369a1; margin-top:2px;">📂 Tujuan Galeri: <strong>${ldEsc(targetAlbumTitle)}</strong></div>` : ''}
                                        ${s.keterangan ? `<p class="ks-sp55-note" style="margin-top:5px; margin-bottom:0;">💬 ${ldEsc(s.keterangan)}</p>` : ''}
                                        ${s.rejectNote ? `<div class="siswa-cell-sub" style="color:#b91c1c; margin-top:4px;">Catatan Penolakan: ${ldEsc(s.rejectNote)}</div>` : ''}
                                    </div>
                                </div>

                                <!-- Pratinjau File Kiriman Guru -->
                                ${isFoto ? `
                                    <div class="ks-ld67-sub-thumbs">
                                        ${files.map((f, i) => {
                                            const fObj = f.file || f;
                                            return `
                                                <div class="ks-sp57-thumb-box" style="width:94px; height:70px;"
                                                    onclick="EduDocViewer.openModal('${ldEsc(fObj.fileId || '')}', '${ldEsc(f.caption || s.judul)} #${i + 1}')">
                                                    <img data-ld67-thumb-id="${ldEsc(fObj.fileId || '')}" alt="Foto ${i + 1}" style="display:none;">
                                                    <div class="ks-ld67-thumb-ph" style="font-size:1.1rem;">📷</div>
                                                </div>
                                            `;
                                        }).join('')}
                                    </div>
                                ` : `
                                    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:8px;">
                                        ${files.map(f => {
                                            const fObj = f.file || f;
                                            return `
                                                <button type="button" class="btn-sm btn-soft-primary"
                                                    onclick="EduDocViewer.openModal('${ldEsc(fObj.fileId || '')}', '${ldEsc(s.judul)}')">
                                                    👁️ Baca File (${ldEsc(fObj.name || 'Berkas')})
                                                </button>
                                            `;
                                        }).join('')}
                                    </div>
                                `}

                                <div class="ks-gtk-card-foot" style="margin-top:11px;">
                                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                        ${s.status === 'pending' ? `
                                            <button type="button" class="ks-btn-primary" style="padding:6px 13px; font-size:0.79rem;"
                                                onclick="ksLd67ModerasiSetoran('${ldEsc(s.id)}', 'approve')">
                                                ✅ Terima & Terbitkan ke ${isFoto ? 'Galeri Album' : 'Brankas Laporan'}
                                            </button>
                                            <button type="button" class="btn-sm btn-soft-neutral" style="color:#b91c1c; border-color:#fecaca;"
                                                onclick="ksLd67ModerasiSetoran('${ldEsc(s.id)}', 'reject')">
                                                ✕ Tolak
                                            </button>
                                        ` : `
                                            <span class="siswa-cell-sub">Dimoderasi pada ${ldEsc(ldFormatWaktu(s.reviewedAt))}</span>
                                        `}
                                    </div>

                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Riwayat Setoran"
                                        onclick="ksLd67HapusSetoran('${ldEsc(s.id)}')">🗑️</button>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>
    `;
}

function ksLd67ModerasiSetoran(subId, action) {
    if (!window._ksLapdokLastCtx) return;
    const { sess, ctx } = window._ksLapdokLastCtx;
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const yr = store.years[store.activeYear];
    const sub = (yr.submissions || []).find(s => s.id === subId);
    if (!sub || sub.status !== 'pending') return;

    const nowIso = new Date().toISOString();

    if (action === 'reject') {
        const note = prompt('Catatan alasan penolakan (opsional, agar guru dapat memperbaiki):', 'Foto kurang jelas / mohon unggah ulang');
        if (note === null) return;
        sub.status = 'rejected';
        sub.rejectNote = note.trim();
        sub.reviewedAt = nowIso;
        ksLapdokSaveSchoolStore(ctx.school.id, store);
        if (typeof showToast === 'function') showToast('Setoran ditandai Ditolak.', 'info');
        ksLapdokRefreshUI();
        return;
    }

    // Terima & Terbitkan Otomatis ke Galeri Album atau Brankas Laporan
    const files = Array.isArray(sub.files) ? sub.files : [];
    if (sub.jenis === 'foto') {
        let targetAlb = sub.targetAlbumId ? (yr.albums || []).find(a => a.id === sub.targetAlbumId) : null;
        if (!targetAlb) {
            targetAlb = {
                id:           'alb_sub_' + Date.now(),
                judul:        sub.judul,
                kategori:     sub.kategori || KS_LD67_ALBUM_KATEGORI[0],
                tanggal:      sub.tanggal || ldTodayStr(),
                lokasi:       'Lingkungan Sekolah',
                picNama:      sub.teacherName || '',
                ringkasan:    sub.keterangan || `Dokumentasi kegiatan dari ${sub.teacherName}`,
                coverPhotoId: '',
                photos:       [],
                updatedAt:    nowIso
            };
            yr.albums.unshift(targetAlb);
        }
        if (!Array.isArray(targetAlb.photos)) targetAlb.photos = [];
        files.forEach(f => {
            const fObj = f.file || f;
            targetAlb.photos.push({
                id:         'ph_sub_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
                caption:    f.caption || sub.keterangan || sub.judul,
                file:       fObj,
                uploadedBy: sub.teacherName || 'Guru',
                uploadedAt: sub.submittedAt || nowIso
            });
        });
        targetAlb.updatedAt = nowIso;
    } else {
        const firstFile = files[0]?.file || files[0] || null;
        yr.reports.unshift({
            id:           'lap_sub_' + Date.now(),
            judul:        sub.judul,
            kategori:     sub.kategori || KS_LAPDOK_KATEGORI[0],
            periode:      `Tahun ${store.activeYear}`,
            tanggal:      sub.tanggal || ldTodayStr(),
            penyusun:     sub.teacherName || 'Guru',
            status:       'final',
            tujuanSerah:  '',
            tanggalSerah: '',
            snpTags:      ['PRS', 'PGL'],
            ringkasan:    sub.keterangan || `Setoran laporan dari ${sub.teacherName} (${sub.teacherTugas || 'Guru'}).`,
            file:         firstFile,
            locked:       true,
            updatedAt:    nowIso
        });
    }

    sub.status = 'approved';
    sub.reviewedAt = nowIso;
    ksLapdokSaveSchoolStore(ctx.school.id, store);

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Terbitkan Setoran Dokumentasi Guru', 'Portal Kepala Sekolah', `${sub.judul} (dari ${sub.teacherName})`, sess);
    }
    if (typeof showToast === 'function') {
        showToast(sub.jenis === 'foto'
            ? `✅ ${files.length} foto dari ${sub.teacherName} berhasil diterbitkan ke Galeri Album!`
            : `✅ Laporan "${sub.judul}" dari ${sub.teacherName} berhasil diterbitkan ke Brankas Laporan Resmi!`, 'success');
    }
    ksLapdokRefreshUI();
}

function ksLd67HapusSetoran(subId) {
    if (!window._ksLapdokLastCtx) return;
    if (!confirm('Hapus riwayat setoran guru ini? (File yang sudah diterbitkan ke Galeri/Brankas tetap aman).')) return;
    const { ctx } = window._ksLapdokLastCtx;
    const store = ksLapdokGetSchoolStore(ctx.school.id);
    const yr = store.years[store.activeYear];
    const target = (yr.submissions || []).find(s => s.id === subId);
    yr.submissions = (yr.submissions || []).filter(s => s.id !== subId);
    ksLapdokSaveSchoolStore(ctx.school.id, store);

    if (target && typeof EduFileVault !== 'undefined') {
        (target.files || []).forEach(f => {
            const fid = f.file?.fileId || f.fileId;
            if (fid && !ld67IsFileReferencedInBucket(yr, fid, subId)) {
                EduFileVault.deleteFile(fid).catch(() => {});
            }
        });
    }
    ksLapdokRefreshUI();
}

// =========================================================
// 6. PORTAL TERPISAH SETOR DOKUMENTASI GURU (#/setor-dokumentasi/:token)
// =========================================================
function ld67GetHashPath() {
    return window.location.hash.replace(/^#/, '').split('?')[0] || '/';
}

function ld67SessionKey(schoolId) {
    return `edusmart_ld67_setor_auth_${schoolId}`;
}

function ld67GetAuth(schoolId) {
    try {
        const raw = sessionStorage.getItem(ld67SessionKey(schoolId));
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

function ld67SetAuth(schoolId, obj) {
    try {
        if (!obj) sessionStorage.removeItem(ld67SessionKey(schoolId));
        else sessionStorage.setItem(ld67SessionKey(schoolId), JSON.stringify(obj));
    } catch (e) {}
}

function ld67ResolveSchool(rawToken) {
    if (typeof initTenantAndMapelCore === 'function') initTenantAndMapelCore();
    const clean = decodeURIComponent(String(rawToken || '').trim()).replace(/\/+$/, '');
    if (!clean) return null;
    const schools = typeof getDaftarSekolahTerdaftar === 'function' ? getDaftarSekolahTerdaftar() : [];
    const school = schools.find(s =>
        typeof ksLapdokBuildSetorToken === 'function' &&
        ksLapdokBuildSetorToken(s.id).toLowerCase() === clean.toLowerCase()
    );
    if (!school) return null;
    return { token: ksLapdokBuildSetorToken(school.id), school };
}

function ld67AuthFromMain(schoolId) {
    const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
    if (!sess || !sess.userId) return null;
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const u = users.find(x => x.id === sess.userId);
    const uSchool = sess.schoolId || u?.schoolId || '';
    if (uSchool && uSchool !== schoolId) return null;
    if (sess.role !== 'guru' && sess.role !== 'kepsek') return null;

    const classes = typeof getDaftarKelasTerdaftar === 'function' ? getDaftarKelasTerdaftar(schoolId) : [];
    let tugas = sess.role === 'kepsek' ? 'Kepala Sekolah' : (sess.subRole || 'Guru');
    if (sess.role === 'guru') {
        if (sess.subRole === 'Guru Mapel') tugas = `Guru ${sess.mapelDiampu || u?.mapelDiampu || 'Mapel'}`;
        else {
            const cls = classes.find(c => c.id === (sess.classId || u?.classId));
            if (cls) tugas = `Wali ${cls.namaKelas}`;
        }
    }
    return { userId: sess.userId, nama: sess.nama || u?.nama || 'Guru', role: sess.role, tugas };
}

function renderPortalSetorDokumentasi(token) {
    const appEl = document.getElementById('app');
    if (!appEl) return false;

    const resolved = ld67ResolveSchool(token);
    if (!resolved) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <div class="ks-setor-wrap" style="max-width:540px;">
                    <section class="ks-placeholder-card" style="text-align:center; padding:36px 24px;">
                        <div style="font-size:2.4rem; margin-bottom:10px;">📷</div>
                        <h2>Tautan Setor Dokumentasi Tidak Valid</h2>
                        <p style="color:#64748b; margin-bottom:16px;">Minta tautan terbaru dari Kepala Sekolah.</p>
                        <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/'">← Halaman Utama</button>
                    </section>
                </div>
            </div>
        `;
        return true;
    }

    const mainSess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
    const backAction = mainSess?.role === 'kepsek'
        ? `ksNavigate('/kepsek/laporan-dokumentasi')`
        : (mainSess?.role === 'guru' ? `navigateTo('/guru/dashboard')` : `window.location.hash='#/'`);
    const backLabel = mainSess?.role === 'kepsek'
        ? '← Kembali ke Laporan & Dokumentasi'
        : (mainSess?.role === 'guru' ? '← Kembali ke Dashboard Guru' : '← Halaman Login');

    let auth = ld67GetAuth(resolved.school.id) || ld67AuthFromMain(resolved.school.id);

    if (!auth) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <header class="ks-setor-topbar">
                    <div class="ks-setor-topbar-inner">
                        <div class="ks-setor-brand">
                            <span class="ks-brand-badge">📷</span>
                            <div>
                                <strong>Portal Setor Foto & Laporan Dokumentasi</strong>
                                <span>${ldEsc(resolved.school.nama)} • NPSN ${ldEsc(resolved.school.npsn)}</span>
                            </div>
                        </div>
                        <button type="button" class="ks-btn-outline" onclick="${backAction}">${backLabel}</button>
                    </div>
                </header>

                <main class="ks-setor-wrap" style="max-width:520px;">
                    <section class="ks-pf-card ks-keu60-pin-card">
                        <div style="text-align:center; margin-bottom:16px;">
                            <div class="ks-keu60-pin-ico">📷</div>
                            <span class="ks-pf-lock-badge is-locked">SETORAN DOKUMENTASI KEGIATAN</span>
                            <h2 style="margin:8px 0 5px; font-size:1.22rem;">Login Akun Guru / GTK</h2>
                            <p style="margin:0; font-size:0.82rem; color:#475569;">Masuk menggunakan username & password akun ${ldEsc(resolved.school.nama)} untuk mengirim foto atau laporan kegiatan.</p>
                        </div>

                        <form onsubmit="ksLd67LoginSetor(event, '${ldEsc(resolved.school.id)}', '${ldEsc(resolved.token)}')">
                            <div class="form-group">
                                <label for="ld67-l-user">Username *</label>
                                <input type="text" id="ld67-l-user" class="form-control" required autofocus>
                            </div>
                            <div class="form-group">
                                <label for="ld67-l-pass">Password *</label>
                                <input type="password" id="ld67-l-pass" class="form-control" required>
                            </div>
                            <button type="submit" class="ks-btn-primary" style="width:100%; padding:10px;">🔓 Masuk & Unggah Dokumentasi</button>
                        </form>
                    </section>
                </main>
            </div>
        `;
        window.scrollTo({ top: 0, behavior: 'instant' });
        return true;
    }

    const isReadOnly = typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive();
    const store = ksLapdokGetSchoolStore(resolved.school.id);
    const yr = store.years[store.activeYear];
    const albums = yr.albums || [];
    const mySubs = (yr.submissions || []).filter(s => s.teacherId === auth.userId);
    const st = window._ksLd67State;
    const isFoto = st.portalJenis !== 'laporan';
    window._ksLd67State.portalPendingFiles = [];

    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar no-print">
                <div class="ks-setor-topbar-inner">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge">📷</span>
                        <div>
                            <strong>Setor Dokumentasi — ${ldEsc(auth.nama)}</strong>
                            <span>${ldEsc(resolved.school.nama)} • ${ldEsc(auth.tugas)}</span>
                        </div>
                    </div>
                    <button type="button" class="ks-btn-outline" onclick="${backAction}">${backLabel}</button>
                </div>
            </header>

            <main class="ks-setor-wrap" style="max-width:820px;">
                ${isReadOnly ? `
                    <div class="ks-att-cross-alert" style="margin-bottom:14px;">
                        🔒 Mode Pemantauan Kepala Sekolah (Hanya Lihat): Pengunggahan dinonaktifkan sementara.
                    </div>
                ` : ''}

                <section class="ks-pf-card" style="margin-bottom:16px;">
                    <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                        <div>
                            <div class="ks-pf-title-row"><h3>⬆️ Kirim Foto Kegiatan atau Berkas Laporan ke Sekolah</h3></div>
                            <p>Foto yang Anda kirim otomatis dikompresi agar hemat kuota dan langsung masuk ke Kotak Moderasi Kepala Sekolah.</p>
                        </div>
                    </div>

                    <div class="ks-pd42-subpills" style="margin-bottom:14px;">
                        <button type="button" class="ks-pd42-pill ${isFoto ? 'active' : ''}"
                            onclick="ksLd67SwitchPortalJenis('foto', '${ldEsc(resolved.token)}')">
                            📷 1. Kirim Foto Kegiatan (Multi-Foto)
                        </button>
                        <button type="button" class="ks-pd42-pill ${!isFoto ? 'active' : ''}"
                            onclick="ksLd67SwitchPortalJenis('laporan', '${ldEsc(resolved.token)}')">
                            📄 2. Kirim Berkas Laporan (PDF / Word / Excel)
                        </button>
                    </div>

                    <form onsubmit="ksLd67SubmitSetoranGuru(event, '${ldEsc(resolved.school.id)}', '${ldEsc(resolved.token)}')">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="ld67-p-judul">${isFoto ? 'Judul Kegiatan / Dokumentasi *' : 'Judul Laporan Kegiatan *'}</label>
                                <input type="text" id="ld67-p-judul" class="form-control" required
                                    placeholder="${isFoto ? 'Contoh: Praktik Membuat Poster Energi Kelas IV' : 'Contoh: Laporan Ekstrakurikuler Pramuka Bulan Ini'}">
                            </div>
                            <div class="form-group">
                                <label for="ld67-p-tgl">Tanggal Kegiatan *</label>
                                <input type="date" id="ld67-p-tgl" class="form-control" value="${ldTodayStr()}" required>
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="ld67-p-kat">Kategori *</label>
                                <select id="ld67-p-kat" class="form-control" required>
                                    ${(isFoto ? KS_LD67_ALBUM_KATEGORI : KS_LAPDOK_KATEGORI).map(k => `<option value="${ldEsc(k)}">${ldEsc(k)}</option>`).join('')}
                                </select>
                            </div>
                            ${isFoto ? `
                                <div class="form-group">
                                    <label for="ld67-p-alb">Masukkan ke Album (Opsional)</label>
                                    <select id="ld67-p-alb" class="form-control">
                                        <option value="">✨ Usulkan Sebagai Album Baru</option>
                                        ${albums.map(a => `<option value="${ldEsc(a.id)}">📂 ${ldEsc(a.judul)} (${ldEsc(ldFormatTanggal(a.tanggal))})</option>`).join('')}
                                    </select>
                                </div>
                            ` : `
                                <div class="form-group">
                                    <label for="ld67-p-ket-short">Keterangan Singkat</label>
                                    <input type="text" id="ld67-p-ket-short" class="form-control" placeholder="Periode / kelas terkait">
                                </div>
                            `}
                        </div>

                        <div class="form-group">
                            <label for="ld67-p-ket">Keterangan / Deskripsi Kegiatan</label>
                            <textarea id="ld67-p-ket" class="form-control" rows="2"
                                placeholder="Ceritakan singkat kegiatan yang difoto atau isi laporan yang dikirim..."></textarea>
                        </div>

                        <div class="form-group">
                            <label>${isFoto ? 'Pilih 1–10 Foto Kegiatan (JPG / PNG / WEBP) *' : 'Pilih File Laporan (PDF / DOCX / XLSX / XLS) *'}</label>
                            <div class="ks-kur-dropzone" onclick="document.getElementById('ld67-p-file').click()">
                                <input type="file" id="ld67-p-file"
                                    accept="${isFoto ? '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp' : '.pdf,.docx,.xlsx,.xls'}"
                                    ${isFoto ? 'multiple' : ''} style="display:none;"
                                    onchange="ksLd67PickPortalFiles(this.files, ${isFoto ? 'true' : 'false'})">
                                <div class="ks-kur-dz-ico">${isFoto ? '📷 🖼️' : '📕 📘 📗'}</div>
                                <div id="ld67-p-file-lbl" class="ks-kur-dz-text">
                                    <strong>${isFoto ? 'Klik untuk memilih beberapa foto dari galeri HP/komputer' : 'Klik untuk memilih file laporan PDF / Word / Excel'}</strong>
                                </div>
                            </div>
                        </div>

                        <button type="submit" id="btn-ld67-p-send" class="ks-btn-primary" style="width:100%; padding:10px;" ${isReadOnly ? 'disabled' : ''}>
                            📨 Kirim ke Kotak Dokumentasi Kepala Sekolah
                        </button>
                    </form>
                </section>

                <!-- Riwayat Kiriman Guru Sendiri -->
                <section class="ks-pf-card">
                    <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:10px;">
                        <div>
                            <div class="ks-pf-title-row"><h3>📋 Riwayat Setoran Saya Tahun ${ldEsc(store.activeYear)} (${mySubs.length})</h3></div>
                        </div>
                    </div>
                    ${mySubs.length === 0 ? `
                        <div class="ks-pf-empty-box" style="padding:18px;">Anda belum mengirimkan foto atau laporan dokumentasi tahun ini.</div>
                    ` : `
                        <div class="table-responsive">
                            <table class="data-table">
                                <thead>
                                    <tr>
                                        <th>Judul & Jenis</th>
                                        <th style="width:105px;">Tanggal</th>
                                        <th style="width:85px;" class="col-center">Berkas</th>
                                        <th style="width:140px;" class="col-center">Status Moderasi</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${mySubs.map(s => `
                                        <tr>
                                            <td>
                                                <strong>${ldEsc(s.judul)}</strong>
                                                <div class="siswa-cell-sub">${s.jenis === 'foto' ? '📷 Foto' : '📄 Laporan'} • ${ldEsc(s.kategori)}</div>
                                                ${s.rejectNote ? `<div class="siswa-cell-sub" style="color:#b91c1c;">Catatan: ${ldEsc(s.rejectNote)}</div>` : ''}
                                            </td>
                                            <td><small>${ldEsc(ldFormatTanggal(s.tanggal))}</small></td>
                                            <td class="col-center"><strong>${(s.files || []).length}</strong></td>
                                            <td class="col-center">
                                                <span class="${s.status === 'approved' ? 'ks-active-pill' : (s.status === 'rejected' ? 'ks-sp55-alert-chip' : 'ks-dev-pill')}">
                                                    ${s.status === 'approved' ? '✅ Diterbitkan' : (s.status === 'rejected' ? '✕ Ditolak' : '⏳ Menunggu')}
                                                </span>
                                            </td>
                                        </tr>
                                    `).join('')}
                                </tbody>
                            </table>
                        </div>
                    `}
                </section>
            </main>
        </div>
    `;
    return true;
}

function ksLd67LoginSetor(event, schoolId, token) {
    event.preventDefault();
    const uname = (document.getElementById('ld67-l-user')?.value || '').trim().toLowerCase();
    const pass = document.getElementById('ld67-l-pass')?.value || '';
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const u = users.find(x =>
        x.schoolId === schoolId &&
        (x.role === 'guru' || x.role === 'kepsek') &&
        x.status !== 'nonaktif' && x.status !== 'pending' &&
        String(x.username || '').trim().toLowerCase() === uname &&
        String(x.password || '') === pass
    );
    if (!u) {
        if (typeof showToast === 'function') showToast('❌ Username atau password tidak cocok.', 'error');
        return;
    }
    ld67SetAuth(schoolId, { userId: u.id, nama: u.nama, role: u.role, tugas: u.role === 'kepsek' ? 'Kepala Sekolah' : (u.subRole || 'Guru') });
    renderPortalSetorDokumentasi(token);
}

function ksLd67SwitchPortalJenis(jenis, token) {
    window._ksLd67State.portalJenis = jenis === 'laporan' ? 'laporan' : 'foto';
    renderPortalSetorDokumentasi(token);
}

function ksLd67PickPortalFiles(fileList, isFoto) {
    if (!fileList || !fileList.length || typeof EduFileVault === 'undefined') return;
    const exts = isFoto ? ['jpg', 'jpeg', 'png', 'webp'] : ['pdf', 'docx', 'xlsx', 'xls'];
    const valid = Array.from(fileList).filter(f => EduFileVault.validateFile(f, exts).ok).slice(0, isFoto ? 10 : 1);
    if (valid.length === 0) {
        if (typeof showToast === 'function') showToast('Format file tidak sesuai.', 'warning');
        return;
    }
    window._ksLd67State.portalPendingFiles = valid;
    const lbl = document.getElementById('ld67-p-file-lbl');
    if (lbl) {
        lbl.innerHTML = `<strong>✓ ${valid.length} file siap dikirim:</strong> ${ldEsc(valid.map(f => f.name).join(', '))}`;
    }
}

async function ksLd67SubmitSetoranGuru(event, schoolId, token) {
    event.preventDefault();
    if (typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive()) return;

    const auth = ld67GetAuth(schoolId) || ld67AuthFromMain(schoolId);
    const files = window._ksLd67State.portalPendingFiles || [];
    if (!auth || files.length === 0) {
        if (typeof showToast === 'function') showToast('Pilih file foto atau laporan terlebih dahulu.', 'warning');
        return;
    }

    const btn = document.getElementById('btn-ld67-p-send');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Mengompresi & mengirim...'; }

    try {
        const isFoto = window._ksLd67State.portalJenis !== 'laporan';
        const savedFiles = [];
        for (const f of files) {
            const finalFile = isFoto ? (await ksLd67CompressImageFile(f, 1400, 0.8)).file : f;
            const meta = await EduFileVault.saveFile(finalFile, {
                schoolId,
                category: isFoto ? 'setoran_foto_guru' : 'setoran_laporan_guru'
            });
            savedFiles.push({ file: meta, caption: '' });
        }

        const store = ksLapdokGetSchoolStore(schoolId);
        const yr = store.years[store.activeYear];
        const judul = (document.getElementById('ld67-p-judul')?.value || '').trim();
        const ket = (document.getElementById('ld67-p-ket')?.value || '').trim();

        yr.submissions.unshift({
            id:            'sub_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            jenis:         isFoto ? 'foto' : 'laporan',
            judul,
            kategori:      document.getElementById('ld67-p-kat')?.value || 'Umum',
            targetAlbumId: isFoto ? (document.getElementById('ld67-p-alb')?.value || '') : '',
            tanggal:       document.getElementById('ld67-p-tgl')?.value || ldTodayStr(),
            keterangan:    ket,
            teacherId:     auth.userId,
            teacherName:   auth.nama,
            teacherTugas:  auth.tugas || 'Guru',
            files:         savedFiles,
            status:        'pending',
            rejectNote:    '',
            reviewedAt:    '',
            submittedAt:   new Date().toISOString()
        });

        ksLapdokSaveSchoolStore(schoolId, store);
        window._ksLd67State.portalPendingFiles = [];

        if (auth.role === 'guru' && typeof gtkLogRecordActivity === 'function') {
            gtkLogRecordActivity(schoolId, auth.userId, auth.nama, auth.tugas, `Setor ${isFoto ? 'Foto' : 'Laporan'} Dokumentasi`, 'Laporan & Dokumentasi', judul);
        }
        if (typeof showToast === 'function') {
            showToast(`✅ Kiriman "${judul}" berhasil masuk ke Kotak Moderasi Kepala Sekolah!`, 'success');
        }
        renderPortalSetorDokumentasi(token);
    } catch (err) {
        console.error('[Tahap 67 - Submit Setoran Guru]', err);
        if (typeof showToast === 'function') showToast('Gagal mengirim dokumentasi.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '📨 Kirim ke Kotak Dokumentasi Kepala Sekolah'; }
    }
}

// =========================================================
// 7. PITA PINTAS SETOR DOKUMENTASI DI DASHBOARD GURU
// =========================================================
function sisipkanPitaSetorDokumentasiDiDashboardGuru() {
    try {
        if (ld67GetHashPath() !== '/guru/dashboard') return;
        const sess = typeof getSesiGuruAktifUntukPresensi === 'function' ? getSesiGuruAktifUntukPresensi() : null;
        if (!sess || !sess.userId || !sess.schoolId) return;

        const main = document.querySelector('#app main') || document.querySelector('.guru-main');
        if (!main) return;

        document.getElementById('guru-lapdok67-strip')?.remove();

        const store = ksLapdokGetSchoolStore(sess.schoolId);
        const yr = store.years[store.activeYear];
        const mySubs = (yr?.submissions || []).filter(s => s.teacherId === sess.userId);
        const token = ksLapdokBuildSetorToken(sess.schoolId);

        const strip = document.createElement('section');
        strip.id = 'guru-lapdok67-strip';
        strip.className = 'guru-lapdok67-strip no-print';
        strip.innerHTML = `
            <div class="guru-att-left">
                <span class="guru-att-ico">📷</span>
                <div>
                    <strong>Setor Foto & Laporan Dokumentasi Kegiatan Sekolah</strong>
                    <span>
                        Unggah foto pembelajaran, kokurikuler, atau laporan kegiatan langsung ke Galeri & Arsip Kepala Sekolah
                        ${mySubs.length > 0 ? ` • <strong>${mySubs.length} kiriman Anda tercatat</strong>` : ''}
                    </span>
                </div>
            </div>
            <div class="guru-att-right">
                <button type="button" class="btn-sm btn-soft-primary" style="padding:7px 13px; font-size:0.8rem;"
                    onclick="navigateTo('/setor-dokumentasi/${ldEsc(token)}')">
                    ⬆️ Setor Foto / Laporan
                </button>
            </div>
        `;

        const anchor =
            document.getElementById('guru-rapat65-rtl-strip') ||
            document.getElementById('guru-rapat65-today-strip') ||
            document.getElementById('guru-disp62-strip') ||
            document.getElementById('guru-bendahara60-strip') ||
            document.getElementById('guru-rtl54-strip') ||
            document.getElementById('guru-proker50-strip') ||
            document.getElementById('guru-daily-att-widget');

        if (anchor && anchor.parentNode === main) {
            anchor.insertAdjacentElement('afterend', strip);
        } else {
            main.prepend(strip);
        }
    } catch (err) {
        console.error('[Tahap 67 - Pita Setor Dokumentasi Guru]', err);
    }
}

// =========================================================
// 8. FILTER, REGISTRASI SUB-TAB 2 & 4 + ROUTER PORTAL SETOR
// =========================================================
function ksLd67SetFilter(key, val) {
    window._ksLd67State[key] = val;
    if (typeof ksLapdokRefreshUI === 'function') ksLapdokRefreshUI();
    if (key === 'albumSearch' || key === 'subSearch') {
        const cls = key === 'albumSearch' ? '.ks-ld67-asearch' : '.ks-ld67-ssearch';
        const inp = document.querySelector(cls);
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

window.KEPSEK_LAPDOK_TAB_RENDERERS = window.KEPSEK_LAPDOK_TAB_RENDERERS || {};
window.KEPSEK_LAPDOK_TAB_RENDERERS.galeri = function (sess, ctx, store, yr) {
    return ksLapdokBuildTabGaleriHTML(sess, ctx, store, yr);
};
window.KEPSEK_LAPDOK_TAB_RENDERERS.setoran = function (sess, ctx, store, yr) {
    return ksLapdokBuildTabSetoranHTML(sess, ctx, store, yr);
};

function ksLapdok67HandleExternalRoute(path) {
    if (!path || !path.startsWith('/setor-dokumentasi/')) return false;
    const token = path.slice('/setor-dokumentasi/'.length).split('/')[0] || '';
    return renderPortalSetorDokumentasi(token);
}
window.ksLapdok67HandleExternalRoute = ksLapdok67HandleExternalRoute;

window.addEventListener('hashchange', (event) => {
    const p = ld67GetHashPath();
    if (p.startsWith('/setor-dokumentasi/')) {
        event.stopImmediatePropagation();
        ksLapdok67HandleExternalRoute(p);
        return;
    }
    setTimeout(sisipkanPitaSetorDokumentasiDiDashboardGuru, 350);
}, true);

window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.ksLapdokRefreshUI === 'function' && !window.ksLapdokRefreshUI._isLd67Wrapped) {
        const origRef = window.ksLapdokRefreshUI;
        window.ksLapdokRefreshUI = function (...args) {
            const res = origRef.apply(this, args);
            const tab = window._ksLapdokState?.activeTab;
            if (tab === 'galeri' || tab === 'setoran') setTimeout(ksLd67HydrateThumbnails, 55);
            else ld67RevokeThumbs();
            return res;
        };
        window.ksLapdokRefreshUI._isLd67Wrapped = true;
    }

    if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isLd67Wrapped) {
        const origRoute = window.handleRouteChange;
        window.handleRouteChange = function (...args) {
            const p = ld67GetHashPath();
            if (p.startsWith('/setor-dokumentasi/')) return ksLapdok67HandleExternalRoute(p);
            return origRoute.apply(this, args);
        };
        window.handleRouteChange._isLd67Wrapped = true;
    }

    setTimeout(() => {
        const p = ld67GetHashPath();
        if (p.startsWith('/setor-dokumentasi/')) ksLapdok67HandleExternalRoute(p);
        else sisipkanPitaSetorDokumentasiDiDashboardGuru();
    }, 360);
});