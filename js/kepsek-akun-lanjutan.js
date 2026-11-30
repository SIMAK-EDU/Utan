/* =========================================================
   TAHAP 69: KANVAS TANDA TANGAN DIGITAL, PREFERENSI CETAK,
   CADANGAN DATA 13 MODUL (.JSON) & TIKET BANTUAN ADMIN
   - SUB-TAB 3: KANVAS TTD SENTUH/MOUSE, SCAN TTD & STEMPEL,
                AUTO-EMBED CETAK, KERTAS LEGAL-F4/A4 & FONT BESAR
   - SUB-TAB 4: MONITOR KESEHATAN 13/13 MODUL, EKSPOR/IMPOR
                BACKUP JSON & TIKET BANTUAN KE DASHBOARD ADMIN
   ========================================================= */

const KS_AK69_TICKET_KATEGORI = [
    'Permintaan Akun / Reset Password Guru',
    'Kendala Teknis / Sinkronisasi Data',
    'Pembaruan Identitas Sekolah / NPSN',
    'Usulan Pengembangan Fitur / Lainnya'
];

// Daftar kunci penyimpanan modul sekolah untuk Ekspor / Impor Cadangan JSON
const KS_AK69_SCHOOL_MAP_KEYS = [
    { key: 'kepsek_profil_sekolah_v1',    label: 'Profil Sekolah' },
    { key: 'kepsek_gtk_att_v1',           label: 'Kehadiran & Log GTK' },
    { key: 'kepsek_kurikulum_v1',         label: 'Kurikulum & Pembelajaran' },
    { key: 'kepsek_supervisi_v1',         label: 'Supervisi Akademik' },
    { key: 'kepsek_proker_v1',            label: 'Program Kerja Kepala Sekolah' },
    { key: 'kepsek_monev_v1',             label: 'Monitoring & Evaluasi (Monev)' },
    { key: 'kepsek_sarpras_v1',           label: 'Sarana & Prasarana' },
    { key: 'kepsek_keuangan_v1',          label: 'Keuangan & Anggaran' },
    { key: 'kepsek_persuratan_v1',        label: 'Administrasi & Persuratan' },
    { key: 'kepsek_rapat_agenda_v1',      label: 'Rapat & Agenda Sekolah' },
    { key: 'kepsek_laporan_dokumentasi_v1', label: 'Laporan & Dokumentasi' },
    { key: 'kepsek_akun_v1',              label: 'Pengaturan Akun & TTD' }
];

window._ksAk69State = {
    penColor: '#0f172a',
    penWidth: 2.6,
    hasDrawn: false,
    canvasStrokes: []
};

// =========================================================
// 1. HELPER KOMPRESI PNG/JPEG TTD & STEMPEL + TERAPKAN PREFERENSI
// =========================================================
function ak69CompressOverlayImage(file, maxW = 420, maxH = 200) {
    return new Promise((resolve, reject) => {
        if (!file || !String(file.type || '').startsWith('image/')) {
            reject(new Error('Pilih file gambar berformat PNG, JPG, atau WEBP.'));
            return;
        }
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            try {
                let w = img.naturalWidth || img.width;
                let h = img.naturalHeight || img.height;
                const scale = Math.min(1, maxW / w, maxH / h);
                w = Math.max(1, Math.round(w * scale));
                h = Math.max(1, Math.round(h * scale));

                const canvas = document.createElement('canvas');
                canvas.width = w;
                canvas.height = h;
                const ctx2d = canvas.getContext('2d');
                ctx2d.clearRect(0, 0, w, h);
                ctx2d.drawImage(img, 0, 0, w, h);

                const isPng = String(file.type || '').includes('png') || String(file.type || '').includes('webp');
                const dataUrl = isPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.85);
                URL.revokeObjectURL(url);
                resolve(dataUrl);
            } catch (err) {
                URL.revokeObjectURL(url);
                reject(err);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Gagal memproses file gambar.'));
        };
        img.src = url;
    });
}

function ak69GetActiveKepsekSchoolId() {
    if (window._ksAkunLastCtx?.ctx?.school?.id) return window._ksAkunLastCtx.ctx.school.id;
    const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
    if (sess?.role === 'kepsek' && sess.schoolId) return sess.schoolId;
    return '';
}

function ksAk69ApplyDisplayAndPrintPrefs() {
    try {
        const path = window.location.hash.replace(/^#/, '').split('?')[0];
        const schoolId = ak69GetActiveKepsekSchoolId();
        if (!path.startsWith('/kepsek') || !schoolId || typeof ksAkunGetSchoolStore !== 'function') {
            document.body.classList.remove('ks-ak69-font-large');
            return;
        }

        const store = ksAkunGetSchoolStore(schoolId);
        const sig = store.signature || {};

        // 1. Terapkan ukuran huruf baca portal
        document.body.classList.toggle('ks-ak69-font-large', sig.fontScale === 'large');

        // 2. Terapkan ukuran kertas cetak default (Legal/F4 vs A4 portrait)
        let styleEl = document.getElementById('ks-ak69-page-style');
        if (!styleEl) {
            styleEl = document.createElement('style');
            styleEl.id = 'ks-ak69-page-style';
            document.head.appendChild(styleEl);
        }
        const pageDecl = sig.paperSize === 'a4' ? 'A4 portrait' : 'legal portrait';
        styleEl.textContent = `@media print { @page { size: ${pageDecl}; margin: 12mm; } }`;
    } catch (e) {}
}

// Otomatis menyematkan TTD Digital & Stempel ke blok tanda tangan Kepala Sekolah saat cetak
function ksAk69InjectPrintSignature() {
    try {
        const schoolId = ak69GetActiveKepsekSchoolId();
        if (!schoolId || typeof ksAkunGetSchoolStore !== 'function') return;
        const sig = ksAkunGetSchoolStore(schoolId).signature || {};
        if (!sig.autoEmbedPrint || (!sig.ttdDataUrl && !sig.stempelDataUrl)) return;

        // Bersihkan injeksi sebelumnya
        ksAk69CleanupPrintSignature();

        const buildStampMarkup = () => `
            <span class="ks-ak69-print-sig-inject" aria-hidden="true">
                ${sig.stempelDataUrl ? `<img src="${sig.stempelDataUrl}" class="ks-ak69-ps-stamp" alt="">` : ''}
                ${sig.ttdDataUrl ? `<img src="${sig.ttdDataUrl}" class="ks-ak69-ps-ttd" alt="">` : ''}
            </span>
        `;

        // 1. Blok tanda tangan tunggal Kepala Sekolah (.ks-pkg-print-sign)
        document.querySelectorAll('.ks-pkg-print-sign .ks-pkg-sign-space').forEach(sp => {
            sp.classList.add('has-ak69-sig');
            sp.insertAdjacentHTML('beforeend', buildStampMarkup());
        });

        // 2. Blok tanda tangan ganda (.ks-sup47-print-dual-sign): Kepala Sekolah selalu di kolom kanan (terakhir)
        document.querySelectorAll('.ks-sup47-print-dual-sign').forEach(dual => {
            const spaces = dual.querySelectorAll('.ks-pkg-sign-space');
            const kepsekSpace = spaces[spaces.length - 1];
            if (kepsekSpace && !kepsekSpace.classList.contains('has-ak69-sig')) {
                kepsekSpace.classList.add('has-ak69-sig');
                kepsekSpace.insertAdjacentHTML('beforeend', buildStampMarkup());
            }
        });
    } catch (e) {}
}

function ksAk69CleanupPrintSignature() {
    document.querySelectorAll('.ks-ak69-print-sig-inject').forEach(el => el.remove());
    document.querySelectorAll('.ks-pkg-sign-space.has-ak69-sig').forEach(el => el.classList.remove('has-ak69-sig'));
}

// =========================================================
// 2. SUB-TAB 3: KANVAS TANDA TANGAN DIGITAL & PREFERENSI CETAK
// =========================================================
function ksAk69BuildTabTtdHTML(sess, ctx, store, user) {
    const sig = store.signature || {};
    const displayNama = store.profil?.nama || user?.nama || sess?.nama || 'Kepala Sekolah';
    const displayNip = store.profil?.nip || user?.nip || '';
    const st = window._ksAk69State;

    setTimeout(ksAk69InitCanvas, 55);

    return `
        <div class="ks-ak68-sec-grid">
            <!-- Kiri: Kanvas Tanda Tangan Langsung + Unggah Scan TTD & Stempel -->
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row">
                            <h3>✍️ Kanvas Tanda Tangan Digital & Stempel Sekolah</h3>
                            ${sig.ttdDataUrl
                                ? `<span class="ks-pf-lock-badge is-locked">✓ TTD Tersimpan</span>`
                                : `<span class="ks-pf-lock-badge is-empty">Belum Dibuat</span>`}
                        </div>
                        <p>Goreskan tanda tangan langsung dengan jari/mouse di kanvas, atau unggah scan tanda tangan (PNG transparan/JPG) beserta cap stempel sekolah.</p>
                    </div>
                </div>

                <!-- Toolbar Pena Kanvas -->
                <div class="ks-ak69-canvas-tools">
                    <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                        <span class="siswa-cell-sub" style="font-weight:800;">Tinta:</span>
                        <button type="button" class="ks-ak69-swatch ${st.penColor === '#0f172a' ? 'active' : ''}"
                            style="background:#0f172a;" title="Hitam" onclick="ksAk69SetPen('#0f172a', null)"></button>
                        <button type="button" class="ks-ak69-swatch ${st.penColor === '#1e3a8a' ? 'active' : ''}"
                            style="background:#1e3a8a;" title="Biru Tinta" onclick="ksAk69SetPen('#1e3a8a', null)"></button>

                        <span class="siswa-cell-sub" style="font-weight:800; margin-left:6px;">Tebal:</span>
                        <button type="button" class="btn-sm ${st.penWidth === 1.8 ? 'btn-soft-primary' : 'btn-soft-neutral'}" onclick="ksAk69SetPen(null, 1.8)">Tipis</button>
                        <button type="button" class="btn-sm ${st.penWidth === 2.6 ? 'btn-soft-primary' : 'btn-soft-neutral'}" onclick="ksAk69SetPen(null, 2.6)">Sedang</button>
                        <button type="button" class="btn-sm ${st.penWidth === 4.0 ? 'btn-soft-primary' : 'btn-soft-neutral'}" onclick="ksAk69SetPen(null, 4.0)">Tebal</button>
                    </div>
                    <div style="display:flex; gap:5px;">
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="ksAk69UndoStroke()">↺ Ulangi</button>
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="ksAk69ClearCanvas()">🧹 Bersihkan</button>
                    </div>
                </div>

                <!-- Area Kanvas Sentuh / Mouse -->
                <div class="ks-ak69-canvas-wrap">
                    <canvas id="ks-ak69-sig-canvas" width="520" height="170"></canvas>
                    <div id="ks-ak69-canvas-hint" class="ks-ak69-canvas-hint">Tanda tangan di sini menggunakan jari atau mouse</div>
                </div>

                <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">
                    <button type="button" class="ks-btn-primary" onclick="ksAk69SimpanDariKanvas()">
                        💾 Simpan Goresan Kanvas
                    </button>

                    <input type="file" id="ak69-up-ttd" accept=".png,.jpg,.jpeg,.webp,image/*" style="display:none;"
                        onchange="ksAk69UploadGambar('ttd', this.files[0])">
                    <button type="button" class="ks-btn-outline" onclick="document.getElementById('ak69-up-ttd').click()">
                        ⬆️ Unggah Scan TTD
                    </button>

                    <input type="file" id="ak69-up-stempel" accept=".png,.jpg,.jpeg,.webp,image/*" style="display:none;"
                        onchange="ksAk69UploadGambar('stempel', this.files[0])">
                    <button type="button" class="ks-btn-outline" onclick="document.getElementById('ak69-up-stempel').click()">
                        🏛️ Unggah Stempel Sekolah
                    </button>
                </div>

                <!-- Pratinjau Langsung Blok Tanda Tangan Cetak -->
                <div class="ks-pf-subbox" style="margin-top:16px; background:#ffffff;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
                        <div class="ks-pf-subbox-title" style="margin:0;">👁️ Pratinjau Blok Tanda Tangan pada Dokumen Cetak</div>
                        <div style="display:flex; gap:6px;">
                            ${sig.ttdDataUrl ? `<button type="button" class="btn-sm btn-soft-neutral" onclick="ksAk69HapusGambar('ttd')">Hapus TTD</button>` : ''}
                            ${sig.stempelDataUrl ? `<button type="button" class="btn-sm btn-soft-neutral" onclick="ksAk69HapusGambar('stempel')">Hapus Stempel</button>` : ''}
                        </div>
                    </div>

                    <div class="ks-ak69-sig-preview-paper">
                        <p>Mengetahui,<br>Kepala ${akEsc(ctx.school.nama)}</p>
                        <div class="ks-ak69-sig-preview-slot">
                            ${sig.stempelDataUrl ? `<img src="${sig.stempelDataUrl}" class="ks-ak69-ps-stamp" alt="Stempel">` : ''}
                            ${sig.ttdDataUrl ? `<img src="${sig.ttdDataUrl}" class="ks-ak69-ps-ttd" alt="TTD Kepala Sekolah">` : ''}
                            ${(!sig.ttdDataUrl && !sig.stempelDataUrl) ? `<span class="ks-pf-empty-txt">(Ruang Tanda Tangan Basah)</span>` : ''}
                        </div>
                        <strong>${akEsc(displayNama)}</strong>
                        ${displayNip ? `<div style="font-size:0.75rem; color:#475569;">NIP. ${akEsc(displayNip)}</div>` : ''}
                    </div>
                </div>
            </section>

            <!-- Kanan: Preferensi Mode Cetak & Keterbacaan Layar -->
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row"><h3>🖨️ Preferensi Cetak & Kenyamanan Baca</h3></div>
                        <p>Pengaturan ini otomatis diterapkan pada seluruh tombol <strong>🖨️ Cetak</strong> di 13 modul Portal Kepala Sekolah.</p>
                    </div>
                </div>

                <form onsubmit="ksAk69SimpanPreferensi(event)">
                    <div class="form-group">
                        <label>Mode Tanda Tangan Saat Mencetak Dokumen</label>
                        <label class="ks-pk49-prio-check" style="background:${sig.autoEmbedPrint ? '#f0fdf4' : '#f8fafc'}; border-color:${sig.autoEmbedPrint ? '#86efac' : '#cbd5e1'}; color:#0f172a;">
                            <input type="checkbox" id="ak69-pref-embed" ${sig.autoEmbedPrint ? 'checked' : ''}>
                            <span>✍️ Otomatis tampilkan <strong>TTD Digital & Stempel</strong> di blok Kepala Sekolah saat cetak / ekspor PDF (kosongkan centang bila ingin tanda tangan basah pulpen)</span>
                        </label>
                    </div>

                    <div class="form-group">
                        <label for="ak69-pref-paper">Ukuran Kertas Cetak Default (Berlatar Putih Hemat Tinta)</label>
                        <select id="ak69-pref-paper" class="form-control">
                            <option value="legal" ${(sig.paperSize || 'legal') === 'legal' ? 'selected' : ''}>📄 Legal / F4 Portrait (21.6 × 33 cm — Standar Administrasi Sekolah)</option>
                            <option value="a4" ${sig.paperSize === 'a4' ? 'selected' : ''}>📄 A4 Portrait (21 × 29.7 cm)</option>
                        </select>
                    </div>

                    <div class="form-group">
                        <label for="ak69-pref-font">Ukuran Huruf Tampilan Portal Kepala Sekolah</label>
                        <select id="ak69-pref-font" class="form-control">
                            <option value="normal" ${(sig.fontScale || 'normal') === 'normal' ? 'selected' : ''}>Aa Normal (100% — Standar Ringkas)</option>
                            <option value="large" ${sig.fontScale === 'large' ? 'selected' : ''}>Aa Besar & Nyaman Baca (108%)</option>
                        </select>
                    </div>

                    <button type="submit" class="ks-btn-primary" style="width:100%; padding:10px;">
                        💾 Simpan Preferensi Cetak & Tampilan
                    </button>
                </form>

                <div class="ks-pf-subbox" style="margin-top:14px;">
                    <div class="ks-pf-subbox-title" style="margin-bottom:4px;">💡 Tips Cetak Hemat Tinta</div>
                    <p style="margin:0; font-size:0.79rem; color:#475569; line-height:1.5;">
                        Seluruh modul Portal Kepala Sekolah sudah dirancang berlatar putih bersih saat dicetak. Bila mengirim dokumen ke Pengawas atau Dinas dalam format PDF lewat WhatsApp, aktifkan opsi <strong>TTD Digital & Stempel</strong> lalu pilih <em>Save as PDF</em> pada dialog cetak.
                    </p>
                </div>
            </section>
        </div>
    `;
}

// =========================================================
// 3. MESIN KANVAS TANDA TANGAN (MOUSE + TOUCH SUPPORT)
// =========================================================
function ksAk69InitCanvas() {
    const canvas = document.getElementById('ks-ak69-sig-canvas');
    if (!canvas || canvas.dataset.bound === '1') return;
    canvas.dataset.bound = '1';

    const ctx2d = canvas.getContext('2d');
    let drawing = false;
    let currentStroke = [];
    window._ksAk69State.canvasStrokes = [];
    window._ksAk69State.hasDrawn = false;

    const getPos = (e) => {
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;
        const clientX = e.touches ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches ? e.touches[0].clientY : e.clientY;
        return {
            x: (clientX - rect.left) * scaleX,
            y: (clientY - rect.top) * scaleY
        };
    };

    const startDraw = (e) => {
        if (e.cancelable) e.preventDefault();
        drawing = true;
        const pos = getPos(e);
        currentStroke = {
            color: window._ksAk69State.penColor,
            width: window._ksAk69State.penWidth,
            points: [pos]
        };
        ctx2d.beginPath();
        ctx2d.moveTo(pos.x, pos.y);
        ctx2d.strokeStyle = currentStroke.color;
        ctx2d.lineWidth = currentStroke.width;
        ctx2d.lineCap = 'round';
        ctx2d.lineJoin = 'round';

        const hint = document.getElementById('ks-ak69-canvas-hint');
        if (hint) hint.style.display = 'none';
    };

    const moveDraw = (e) => {
        if (!drawing) return;
        if (e.cancelable) e.preventDefault();
        const pos = getPos(e);
        currentStroke.points.push(pos);
        ctx2d.lineTo(pos.x, pos.y);
        ctx2d.stroke();
    };

    const endDraw = () => {
        if (!drawing) return;
        drawing = false;
        if (currentStroke.points && currentStroke.points.length > 0) {
            // Titik tunggal tetap tergambar
            if (currentStroke.points.length === 1) {
                const p = currentStroke.points[0];
                ctx2d.beginPath();
                ctx2d.arc(p.x, p.y, currentStroke.width / 2, 0, Math.PI * 2);
                ctx2d.fillStyle = currentStroke.color;
                ctx2d.fill();
            }
            window._ksAk69State.canvasStrokes.push(currentStroke);
            window._ksAk69State.hasDrawn = true;
        }
        currentStroke = [];
    };

    canvas.addEventListener('mousedown', startDraw);
    canvas.addEventListener('mousemove', moveDraw);
    window.addEventListener('mouseup', endDraw);

    canvas.addEventListener('touchstart', startDraw, { passive: false });
    canvas.addEventListener('touchmove', moveDraw, { passive: false });
    canvas.addEventListener('touchend', endDraw);
}

function ak69RedrawCanvasStrokes() {
    const canvas = document.getElementById('ks-ak69-sig-canvas');
    if (!canvas) return;
    const ctx2d = canvas.getContext('2d');
    ctx2d.clearRect(0, 0, canvas.width, canvas.height);

    const strokes = window._ksAk69State.canvasStrokes || [];
    strokes.forEach(s => {
        if (!s.points || !s.points.length) return;
        ctx2d.beginPath();
        ctx2d.strokeStyle = s.color;
        ctx2d.lineWidth = s.width;
        ctx2d.lineCap = 'round';
        ctx2d.lineJoin = 'round';
        ctx2d.moveTo(s.points[0].x, s.points[0].y);
        for (let i = 1; i < s.points.length; i++) {
            ctx2d.lineTo(s.points[i].x, s.points[i].y);
        }
        ctx2d.stroke();
    });

    window._ksAk69State.hasDrawn = strokes.length > 0;
    const hint = document.getElementById('ks-ak69-canvas-hint');
    if (hint) hint.style.display = strokes.length > 0 ? 'none' : 'flex';
}

function ksAk69SetPen(color, width) {
    if (color) window._ksAk69State.penColor = color;
    if (width) window._ksAk69State.penWidth = width;
    // Perbarui highlight tombol tanpa menghapus goresan kanvas
    document.querySelectorAll('.ks-ak69-swatch').forEach(btn => {
        btn.classList.toggle('active', btn.style.backgroundColor && (
            (window._ksAk69State.penColor === '#0f172a' && btn.title === 'Hitam') ||
            (window._ksAk69State.penColor === '#1e3a8a' && btn.title === 'Biru Tinta')
        ));
    });
}

function ksAk69UndoStroke() {
    if (!window._ksAk69State.canvasStrokes.length) return;
    window._ksAk69State.canvasStrokes.pop();
    ak69RedrawCanvasStrokes();
}

function ksAk69ClearCanvas() {
    window._ksAk69State.canvasStrokes = [];
    ak69RedrawCanvasStrokes();
}

function ksAk69SimpanDariKanvas() {
    if (!window._ksAkunLastCtx) return;
    if (!window._ksAk69State.hasDrawn) {
        if (typeof showToast === 'function') showToast('Goreskan tanda tangan di kanvas terlebih dahulu sebelum menyimpan.', 'warning');
        return;
    }
    const canvas = document.getElementById('ks-ak69-sig-canvas');
    if (!canvas) return;

    const { ctx } = window._ksAkunLastCtx;
    const store = ksAkunGetSchoolStore(ctx.school.id);
    store.signature.ttdDataUrl = canvas.toDataURL('image/png');
    store.signature.updatedAt = new Date().toISOString();
    ksAkunSaveSchoolStore(ctx.school.id, store);

    if (typeof showToast === 'function') showToast('✍️ Tanda tangan digital berhasil disimpan!', 'success');
    if (typeof ksAkunRefreshUI === 'function') ksAkunRefreshUI();
}

async function ksAk69UploadGambar(which, file) {
    if (!file || !window._ksAkunLastCtx) return;
    try {
        const isStamp = which === 'stempel';
        const dataUrl = await ak69CompressOverlayImage(file, isStamp ? 240 : 420, isStamp ? 240 : 180);
        const { ctx } = window._ksAkunLastCtx;
        const store = ksAkunGetSchoolStore(ctx.school.id);
        if (isStamp) store.signature.stempelDataUrl = dataUrl;
        else store.signature.ttdDataUrl = dataUrl;
        store.signature.updatedAt = new Date().toISOString();
        ksAkunSaveSchoolStore(ctx.school.id, store);

        if (typeof showToast === 'function') {
            showToast(isStamp ? '🏛️ Stempel sekolah berhasil disimpan!' : '✍️ Scan tanda tangan berhasil disimpan!', 'success');
        }
        if (typeof ksAkunRefreshUI === 'function') ksAkunRefreshUI();
    } catch (err) {
        if (typeof showToast === 'function') showToast(err?.message || 'Gagal mengunggah gambar.', 'error');
    }
}

function ksAk69HapusGambar(which) {
    if (!window._ksAkunLastCtx) return;
    if (!confirm(which === 'stempel' ? 'Hapus gambar stempel sekolah?' : 'Hapus tanda tangan digital?')) return;
    const { ctx } = window._ksAkunLastCtx;
    const store = ksAkunGetSchoolStore(ctx.school.id);
    if (which === 'stempel') store.signature.stempelDataUrl = '';
    else store.signature.ttdDataUrl = '';
    store.signature.updatedAt = new Date().toISOString();
    ksAkunSaveSchoolStore(ctx.school.id, store);
    if (typeof ksAkunRefreshUI === 'function') ksAkunRefreshUI();
}

function ksAk69SimpanPreferensi(event) {
    event.preventDefault();
    if (!window._ksAkunLastCtx) return;
    const { ctx } = window._ksAkunLastCtx;
    const store = ksAkunGetSchoolStore(ctx.school.id);

    store.signature.autoEmbedPrint = Boolean(document.getElementById('ak69-pref-embed')?.checked);
    store.signature.paperSize = document.getElementById('ak69-pref-paper')?.value || 'legal';
    store.signature.fontScale = document.getElementById('ak69-pref-font')?.value || 'normal';
    store.signature.updatedAt = new Date().toISOString();

    ksAkunSaveSchoolStore(ctx.school.id, store);
    ksAk69ApplyDisplayAndPrintPrefs();

    if (typeof showToast === 'function') showToast('✅ Preferensi cetak & ukuran teks berhasil diterapkan!', 'success');
    if (typeof ksAkunRefreshUI === 'function') ksAkunRefreshUI();
}

// =========================================================
// 4. SUB-TAB 4: MONITOR 13 MODUL, BACKUP JSON & TIKET ADMIN
// =========================================================
function ak69CollectHealth13Modules(ctx) {
    const sid = ctx.school.id;
    const classes = Array.isArray(ctx.classes) ? ctx.classes : [];
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const guruCount = users.filter(u => u.schoolId === sid && u.role === 'guru' && u.status !== 'nonaktif').length;

    let siswaCount = 0;
    classes.forEach(c => {
        const arr = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
            ? EduDB.getForClass(c.id, 'siswa', [])
            : [];
        if (Array.isArray(arr)) siswaCount += arr.length;
    });

    const profilData = typeof ksProfilGetData === 'function' ? ksProfilGetData(sid) : null;
    const kurStore = typeof ksKurGetSchoolStore === 'function' ? ksKurGetSchoolStore(sid) : null;
    const supStore = typeof ksSupGetSchoolStore === 'function' ? ksSupGetSchoolStore(sid) : null;
    const pkStore = typeof ksProkerGetSchoolStore === 'function' ? ksProkerGetSchoolStore(sid) : null;
    const mvStore = typeof ksMonevGetSchoolStore === 'function' ? ksMonevGetSchoolStore(sid) : null;
    const spStore = typeof ksSarprasGetSchoolStore === 'function' ? ksSarprasGetSchoolStore(sid) : null;
    const keuStore = typeof ksKeuGetSchoolStore === 'function' ? ksKeuGetSchoolStore(sid) : null;
    const srStore = typeof ksSuratGetSchoolStore === 'function' ? ksSuratGetSchoolStore(sid, ctx.school.nama) : null;
    const rpStore = typeof ksRapatGetSchoolStore === 'function' ? ksRapatGetSchoolStore(sid) : null;
    const ldStore = typeof ksLapdokGetSchoolStore === 'function' ? ksLapdokGetSchoolStore(sid) : null;
    const akStore = ksAkunGetSchoolStore(sid);

    const keuYr = keuStore?.years?.[keuStore.activeYear];
    const srYr = srStore?.years?.[srStore.activeYear];
    const ldYr = ldStore?.years?.[ldStore.activeYear];

    return [
        { nama: '1. Profil Sekolah',            route: '/kepsek/profil-sekolah',          info: profilData?.visiMisi?.visi ? 'Visi & Misi terisi' : 'Siap dilengkapi' },
        { nama: '2. Manajemen GTK',             route: '/kepsek/gtk',                     info: `${guruCount} GTK aktif` },
        { nama: '3. Manajemen Peserta Didik',   route: '/kepsek/peserta-didik',           info: `${siswaCount} siswa • ${classes.length} kelas` },
        { nama: '4. Kurikulum & Pembelajaran',  route: '/kepsek/kurikulum-pembelajaran',  info: `${(kurStore?.submissions || []).length} perangkat disetor` },
        { nama: '5. Supervisi Akademik',        route: '/kepsek/supervisi-akademik',      info: `${(supStore?.schedules || []).length} jadwal supervisi` },
        { nama: '6. Program Kerja Kepsek',      route: '/kepsek/program-kerja',           info: `${(pkStore?.programs || []).length} program RKT/RKS` },
        { nama: '7. Monitoring & Evaluasi',     route: '/kepsek/monev',                   info: `${(mvStore?.findings || []).length} temuan • ${(mvStore?.rtlList || []).length} RTL` },
        { nama: '8. Sarana & Prasarana',        route: '/kepsek/sarana-prasarana',        info: `${(spStore?.facilities || []).length} fasilitas • ${(spStore?.inventory || []).length} aset` },
        { nama: '9. Keuangan & Anggaran',       route: '/kepsek/keuangan',                info: `${(keuYr?.rkasItems || []).length} pos RKAS • ${(keuYr?.realizations || []).length} BKU` },
        { nama: '10. Administrasi & Persuratan',route: '/kepsek/administrasi-persuratan', info: `${(srYr?.masuk || []).length} masuk • ${(srYr?.keluar || []).length} keluar` },
        { nama: '11. Rapat & Agenda Sekolah',   route: '/kepsek/rapat-agenda',            info: `${(rpStore?.meetings || []).length} rapat • ${(rpStore?.events || []).length} kegiatan` },
        { nama: '12. Laporan & Dokumentasi',    route: '/kepsek/laporan-dokumentasi',     info: `${(ldYr?.reports || []).length} laporan • ${(ldYr?.albums || []).length} album` },
        { nama: '13. Pengaturan Akun',          route: '/kepsek/pengaturan-akun',         info: akStore.signature?.ttdDataUrl ? 'Profil & TTD aktif' : 'Profil pimpinan aktif' }
    ];
}

function ak69EstimateLocalStorageBytes() {
    let total = 0;
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            const v = localStorage.getItem(k);
            total += ((k?.length || 0) + (v?.length || 0)) * 2;
        }
    } catch (e) {}
    return total;
}

function ksAk69BuildTabCadanganHTML(sess, ctx, store, user) {
    const schoolId = ctx.school.id;
    const modHealth = ak69CollectHealth13Modules(ctx);
    const lsBytes = ak69EstimateLocalStorageBytes();
    const lsKb = Math.round(lsBytes / 1024);

    const myTickets = ksAkunGetAdminSecurityAlerts()
        .filter(a => a.type === 'support_ticket' && a.schoolId === schoolId)
        .slice(0, 8);

    return `
        <!-- Bagian 1: Ekspor / Impor Cadangan Data Sekolah + Monitor 13 Modul -->
        <div class="ks-ak68-sec-grid" style="margin-bottom:16px;">
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row">
                            <h3>💾 Cadangan & Pemulihan Data Sekolah (.JSON)</h3>
                            <span class="ks-active-pill">13 / 13 Modul</span>
                        </div>
                        <p>Unduh salinan data seluruh modul Kepala Sekolah untuk arsip pribadi di flashdisk/Drive atau pindahkan antar-komputer dengan aman.</p>
                    </div>
                </div>

                <div class="ks-ak69-backup-box">
                    <div>
                        <strong>⬇️ Ekspor Cadangan Data Sekolah</strong>
                        <div class="siswa-cell-sub">Menyimpan seluruh data teks & konfigurasi 12 brankas modul ${akEsc(ctx.school.nama)} ke 1 file <code>.json</code> bertanggal.</div>
                    </div>
                    <button type="button" class="ks-btn-primary" onclick="ksAk69DownloadBackupJson()">
                        ⬇️ Unduh Cadangan (.JSON)
                    </button>
                </div>

                <div class="ks-ak69-backup-box" style="margin-top:10px; background:#fffbeb; border-color:#fcd34d;">
                    <div>
                        <strong>⬆️ Pulihkan dari File Cadangan (.JSON)</strong>
                        <div class="siswa-cell-sub">Mengembalikan data modul sekolah dari file cadangan resmi yang pernah diunduh sebelumnya.</div>
                    </div>
                    <div>
                        <input type="file" id="ak69-restore-in" accept=".json,application/json" style="display:none;"
                            onchange="ksAk69RestoreFromJson(this.files[0])">
                        <button type="button" class="ks-btn-outline" style="border-color:#d97706; color:#92400e;"
                            onclick="document.getElementById('ak69-restore-in').click()">
                            ⬆️ Pilih File Backup
                        </button>
                    </div>
                </div>

                <div class="ks-pf-subbox" style="margin-top:12px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                        <span class="siswa-cell-sub" style="font-weight:700; color:#334155;">Estimasi Memori Lokal Browser (Seluruh Portal)</span>
                        <strong>${lsKb >= 1024 ? (lsKb / 1024).toFixed(2) + ' MB' : lsKb + ' KB'}</strong>
                    </div>
                    <div class="siswa-cell-sub" style="margin-top:4px;">Catatan: Lampiran file biner (PDF/Word/Excel/Foto besar) tersimpan terpisah di brankas IndexedDB (<code>EduFileVault</code>).</div>
                </div>
            </section>

            <!-- Kanan: Jalur Cepat Kirim Pesan / Tiket Bantuan ke Dashboard Admin -->
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row">
                            <h3>📩 Kirim Pesan / Tiket Bantuan ke Admin</h3>
                            <span class="ks-pf-lock-badge is-locked">Langsung Tampil di Dashboard Admin</span>
                        </div>
                        <p>Sampaikan permintaan reset akun guru, pembaruan data sekolah, atau kendala teknis langsung kepada Admin Portal.</p>
                    </div>
                </div>

                <form onsubmit="ksAk69KirimTiketAdmin(event)">
                    <div class="ks-pf-grid-2">
                        <div class="form-group">
                            <label for="ak69-tk-kat">Kategori Permintaan *</label>
                            <select id="ak69-tk-kat" class="form-control" required>
                                ${KS_AK69_TICKET_KATEGORI.map(k => `<option value="${akEsc(k)}">${akEsc(k)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="ak69-tk-subj">Subjek Singkat *</label>
                            <input type="text" id="ak69-tk-subj" class="form-control" required
                                placeholder="Contoh: Mohon reset akun Guru Kelas II">
                        </div>
                    </div>
                    <div class="form-group">
                        <label for="ak69-tk-msg">Uraian Pesan / Kendala *</label>
                        <textarea id="ak69-tk-msg" class="form-control" rows="3" required
                            placeholder="Jelaskan detail permintaan atau kendala agar Admin dapat segera menindaklanjuti..."></textarea>
                    </div>
                    <button type="submit" class="ks-btn-primary" style="width:100%;">
                        📨 Kirim Notifikasi ke Dashboard Admin
                    </button>
                </form>

                ${myTickets.length > 0 ? `
                    <div style="margin-top:14px; padding-top:12px; border-top:1px dashed #cbd5e1;">
                        <div class="siswa-cell-sub" style="font-weight:800; color:#334155; margin-bottom:7px;">
                            Riwayat Pesan Terkirim (${myTickets.length}):
                        </div>
                        <div class="ks-ak68-hist-list">
                            ${myTickets.map(tk => `
                                <div class="ks-ak68-hist-item" style="border-left-color:${tk.read ? '#059669' : '#f59e0b'};">
                                    <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                                        <strong>${akEsc(tk.subject || tk.kategori)}</strong>
                                        <span class="${tk.read ? 'ks-active-pill' : 'ks-dev-pill'}" style="font-size:0.68rem;">
                                            ${tk.read ? '✓ Dibaca Admin' : '⏳ Terkirim'}
                                        </span>
                                    </div>
                                    <div class="siswa-cell-sub" style="margin-top:2px;">${akEsc(tk.message)}</div>
                                    <div class="siswa-cell-sub" style="margin-top:2px;">🕒 ${akEsc(akFormatWaktu(tk.timestamp))}</div>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                ` : ''}
            </section>
        </div>

        <!-- Bagian 2: Monitor Kesehatan Seluruh 13 / 13 Modul Portal Kepala Sekolah -->
        <section class="ks-pf-card">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🟢 Status Kesehatan 13 / 13 Modul Portal Kepala Sekolah</h3>
                        <span class="ks-active-pill">✓ 100% Modul Aktif</span>
                    </div>
                    <p>Klik kartu modul mana saja untuk langsung melompat ke halaman terkait.</p>
                </div>
            </div>

            <div class="ks-ak69-mod-grid">
                ${modHealth.map(m => `
                    <button type="button" class="ks-ak69-mod-tile" onclick="ksNavigate('${akEsc(m.route)}')">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:6px; width:100%;">
                            <strong>${akEsc(m.nama)}</strong>
                            <span class="ks-ak69-green-dot" title="Aktif"></span>
                        </div>
                        <small>${akEsc(m.info)}</small>
                    </button>
                `).join('')}
            </div>
        </section>
    `;
}

// =========================================================
// 5. AKSI EKSPOR / IMPOR BACKUP JSON & KIRIM TIKET ADMIN
// =========================================================
function ak69ReadRawBucket(key) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            return EduDB.getRaw(key, {});
        }
        const raw = localStorage.getItem('edusmart_' + key);
        return raw ? JSON.parse(raw) : {};
    } catch (e) {
        return {};
    }
}

function ak69WriteRawBucket(key, val) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(key, val);
        } else {
            localStorage.setItem('edusmart_' + key, JSON.stringify(val));
        }
    } catch (e) {}
}

function ksAk69DownloadBackupJson() {
    if (!window._ksAkunLastCtx) return;
    const { sess, ctx } = window._ksAkunLastCtx;
    const sid = ctx.school.id;

    const modulesPayload = {};
    KS_AK69_SCHOOL_MAP_KEYS.forEach(({ key }) => {
        const all = ak69ReadRawBucket(key);
        if (all && typeof all === 'object' && all[sid] !== undefined) {
            modulesPayload[key] = all[sid];
        }
    });

    const backupObj = {
        format: 'EduSmart_Kepsek_School_Backup_v1',
        exportedAt: new Date().toISOString(),
        exportedBy: sess?.nama || 'Kepala Sekolah',
        school: {
            id: sid,
            nama: ctx.school.nama,
            npsn: ctx.school.npsn || ''
        },
        modules: modulesPayload
    };

    const blob = new Blob([JSON.stringify(backupObj, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const safeName = String(ctx.school.nama || 'Sekolah').replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
    const today = new Date().toISOString().slice(0, 10);

    const a = document.createElement('a');
    a.href = url;
    a.download = `Backup_PortalKepsek_${safeName}_${today}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Unduh Backup Data Sekolah', 'Pengaturan Akun', `${ctx.school.nama} (${Object.keys(modulesPayload).length} modul)`, sess);
    }
    if (typeof showToast === 'function') {
        showToast(`⬇️ Cadangan data ${ctx.school.nama} (${Object.keys(modulesPayload).length} brankas modul) berhasil diunduh!`, 'success');
    }
}

function ksAk69RestoreFromJson(file) {
    if (!file || !window._ksAkunLastCtx) return;
    const { sess, ctx } = window._ksAkunLastCtx;
    const sid = ctx.school.id;

    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(String(reader.result || '{}'));
            if (parsed.format !== 'EduSmart_Kepsek_School_Backup_v1' || !parsed.modules || typeof parsed.modules !== 'object') {
                if (typeof showToast === 'function') showToast('❌ Format file cadangan tidak valid.', 'error');
                return;
            }

            const srcName = parsed.school?.nama || 'Sekolah';
            const srcDate = parsed.exportedAt ? akFormatWaktu(parsed.exportedAt) : '-';
            const modKeys = Object.keys(parsed.modules).filter(k => KS_AK69_SCHOOL_MAP_KEYS.some(x => x.key === k));
            if (modKeys.length === 0) {
                if (typeof showToast === 'function') showToast('File cadangan tidak memiliki data modul yang dapat dipulihkan.', 'warning');
                return;
            }

            const sameSchool = !parsed.school?.id || parsed.school.id === sid;
            const warnMsg = sameSchool
                ? `Pulihkan ${modKeys.length} brankas modul untuk ${ctx.school.nama} dari cadangan tanggal ${srcDate}? Data teks modul saat ini akan ditimpa oleh isi file cadangan.`
                : `⚠️ PERHATIAN: File cadangan ini berasal dari "${srcName}" (${srcDate}), bukan "${ctx.school.nama}". Tetap pulihkan ${modKeys.length} modul ke sekolah aktif ini?`;

            if (!confirm(warnMsg)) return;

            modKeys.forEach(key => {
                const all = ak69ReadRawBucket(key);
                const nextAll = (all && typeof all === 'object') ? { ...all } : {};
                nextAll[sid] = parsed.modules[key];
                ak69WriteRawBucket(key, nextAll);
            });

            if (typeof catatLogAktivitasAdmin === 'function') {
                catatLogAktivitasAdmin('Pulihkan Backup Data Sekolah', 'Pengaturan Akun', `${ctx.school.nama} (${modKeys.length} modul dari ${srcDate})`, sess);
            }
            ksAk69ApplyDisplayAndPrintPrefs();
            if (typeof showToast === 'function') {
                showToast(`✅ Berhasil memulihkan ${modKeys.length} brankas modul dari cadangan!`, 'success');
            }
            if (typeof ksAkunRefreshUI === 'function') ksAkunRefreshUI();
        } catch (err) {
            console.error('[Tahap 69 - Restore Backup]', err);
            if (typeof showToast === 'function') showToast('❌ Gagal membaca file JSON cadangan.', 'error');
        }
    };
    reader.readAsText(file);
}

function ksAk69KirimTiketAdmin(event) {
    event.preventDefault();
    if (!window._ksAkunLastCtx) return;
    const { sess, ctx } = window._ksAkunLastCtx;
    const schoolId = ctx.school.id;

    const kategori = document.getElementById('ak69-tk-kat')?.value || KS_AK69_TICKET_KATEGORI[0];
    const subject = (document.getElementById('ak69-tk-subj')?.value || '').trim();
    const message = (document.getElementById('ak69-tk-msg')?.value || '').trim();
    if (!subject || !message) return;

    const store = ksAkunGetSchoolStore(schoolId);
    const displayNama = store.profil?.nama || sess?.nama || 'Kepala Sekolah';
    const nowIso = new Date().toISOString();

    const alerts = ksAkunGetAdminSecurityAlerts();
    alerts.unshift({
        id: 'admtk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        type: 'support_ticket',
        schoolId,
        schoolName: ctx.school.nama,
        npsn: ctx.school.npsn || '',
        userName: displayNama,
        kategori,
        subject: `[${kategori}] ${subject}`,
        message,
        device: typeof akDetectDeviceLabel === 'function' ? akDetectDeviceLabel() : '',
        timestamp: nowIso,
        read: false,
        readAt: ''
    });
    ksAkunSaveAdminSecurityAlerts(alerts);

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Tiket Bantuan Kepala Sekolah', 'Pengaturan Akun', `${displayNama} (${ctx.school.nama}): ${subject}`, sess);
    }
    if (typeof showToast === 'function') {
        showToast('📨 Pesan bantuan berhasil dikirim & langsung muncul di Dashboard Admin!', 'success');
    }
    if (typeof ksAkunRefreshUI === 'function') ksAkunRefreshUI();
}

// =========================================================
// 6. DAFTARKAN SUB-TAB 3 & 4 + HOOK CETAK TTD DIGITAL & PREFERENSI
// =========================================================
window.KEPSEK_AKUN_TAB_RENDERERS = window.KEPSEK_AKUN_TAB_RENDERERS || {};
window.KEPSEK_AKUN_TAB_RENDERERS.ttd = function (sess, ctx, store, user) {
    return ksAk69BuildTabTtdHTML(sess, ctx, store, user);
};
window.KEPSEK_AKUN_TAB_RENDERERS.cadangan = function (sess, ctx, store, user) {
    return ksAk69BuildTabCadanganHTML(sess, ctx, store, user);
};

window.addEventListener('beforeprint', ksAk69InjectPrintSignature);
window.addEventListener('afterprint', ksAk69CleanupPrintSignature);

window.addEventListener('hashchange', () => {
    setTimeout(ksAk69ApplyDisplayAndPrintPrefs, 180);
});

window.addEventListener('DOMContentLoaded', () => {
    setTimeout(ksAk69ApplyDisplayAndPrintPrefs, 220);
});