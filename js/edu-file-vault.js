/* =========================================================
   TAHAP 43 (INTI): BRANKAS FILE SIAP MIGRASI CLOUD (EduFileVault)
   & PEMBACA DOKUMEN UNIVERSAL (PDF, DOCX, XLSX/XLS, JPG/PNG)
   =========================================================
   Catatan Arsitektur Migrasi Supabase / Firebase:
   Seluruh halaman hanya memanggil API standar:
   - EduFileVault.saveFile(file, meta)
   - EduFileVault.getFile(fileId)
   - EduFileVault.deleteFile(fileId)
   - EduFileVault.downloadFile(fileId, fallbackName)
   Kelak saat migrasi cloud, cukup ganti driver di bagian #1 ini.
   ========================================================= */

(function () {
    const IDB_NAME = 'EduSmartFileVaultDB';
    const IDB_VERSION = 1;
    const IDB_STORE = 'files';
    const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB (ramah batas upload cloud)

    let idbPromise = null;
    const activeObjectUrls = new Set();

    function evEsc(str) {
        if (typeof escapeHtml === 'function') return escapeHtml(str);
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function sanitizeRenderedHtml(htmlStr = '') {
        return String(htmlStr || '')
            .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
            .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
            .replace(/\son\w+\s*=\s*(['"]).*?\1/gi, '')
            .replace(/javascript:/gi, '');
    }

    // =========================================================
    // 1. DRIVER PENYIMPANAN (INDEXEDDB — SIAP TUKAR KE SUPABASE/FIREBASE)
    // =========================================================
    function openVaultDB() {
        if (idbPromise) return idbPromise;
        idbPromise = new Promise((resolve, reject) => {
            if (!('indexedDB' in window)) {
                reject(new Error('Browser ini tidak mendukung IndexedDB untuk penyimpanan file.'));
                return;
            }
            const req = indexedDB.open(IDB_NAME, IDB_VERSION);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(IDB_STORE)) {
                    db.createObjectStore(IDB_STORE, { keyPath: 'id' });
                }
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error || new Error('Gagal membuka brankas file IndexedDB.'));
        });
        return idbPromise;
    }

    function getExt(filename = '') {
        const clean = String(filename || '').trim().toLowerCase();
        const dot = clean.lastIndexOf('.');
        return dot !== -1 ? clean.slice(dot + 1) : '';
    }

    function formatSize(bytes = 0) {
        const b = Number(bytes) || 0;
        if (b < 1024) return `${b} B`;
        if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
        return `${(b / (1024 * 1024)).toFixed(2)} MB`;
    }

    function getFileIcon(ext = '') {
        const e = String(ext || '').toLowerCase();
        if (e === 'pdf') return '📕';
        if (e === 'docx' || e === 'doc') return '📘';
        if (e === 'xlsx' || e === 'xls' || e === 'csv') return '📗';
        if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(e)) return '🖼️';
        return '📄';
    }

    function guessMime(ext = '', fallbackMime = '') {
        if (fallbackMime) return fallbackMime;
        const map = {
            pdf:  'application/pdf',
            docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            doc:  'application/msword',
            xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            xls:  'application/vnd.ms-excel',
            csv:  'text/csv',
            jpg:  'image/jpeg',
            jpeg: 'image/jpeg',
            png:  'image/png',
            webp: 'image/webp'
        };
        return map[ext] || 'application/octet-stream';
    }

    function trackObjectUrl(blob) {
        const url = URL.createObjectURL(blob);
        activeObjectUrls.add(url);
        return url;
    }

    function revokeTrackedUrls() {
        activeObjectUrls.forEach(u => {
            try { URL.revokeObjectURL(u); } catch (e) {}
        });
        activeObjectUrls.clear();
    }

    const EduFileVault = {
        driver: 'indexeddb',
        maxFileSizeBytes: MAX_FILE_SIZE_BYTES,
        getExt,
        formatSize,
        getFileIcon,

        validateFile(file, allowedExts = []) {
            if (!file) return { ok: false, message: 'Belum ada file yang dipilih.' };
            const ext = getExt(file.name);
            if (allowedExts.length > 0 && !allowedExts.includes(ext)) {
                return {
                    ok: false,
                    message: `Format file ".${ext || '?'}" tidak didukung. Gunakan format: ${allowedExts.map(x => '.' + x).join(', ')}.`
                };
            }
            if (file.size > MAX_FILE_SIZE_BYTES) {
                return {
                    ok: false,
                    message: `Ukuran file (${formatSize(file.size)}) melebihi batas maksimal ${formatSize(MAX_FILE_SIZE_BYTES)}.`
                };
            }
            return { ok: true, ext };
        },

        async saveFile(file, meta = {}) {
            if (!file) throw new Error('File tidak valid.');
            const ext = getExt(file.name || meta.name || '');
            const mime = guessMime(ext, file.type);
            const fileId = meta.fileId || ('fv_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8));
            const createdAt = new Date().toISOString();

            // Simpan sebagai ArrayBuffer agar stabil lintas sesi browser & kompatibel penuh dengan Safari/Chrome/Edge
            const buffer = await file.arrayBuffer();
            const record = {
                id: fileId,
                name: file.name || meta.name || ('dokumen.' + (ext || 'bin')),
                ext,
                mime,
                size: file.size || buffer.byteLength || 0,
                schoolId: meta.schoolId || '',
                category: meta.category || 'umum',
                buffer,
                createdAt
            };

            const db = await openVaultDB();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_STORE, 'readwrite');
                tx.objectStore(IDB_STORE).put(record);
                tx.oncomplete = () => resolve(true);
                tx.onerror = () => reject(tx.error || new Error('Gagal menyimpan file ke brankas.'));
            });

            return {
                fileId,
                name: record.name,
                ext: record.ext,
                mime: record.mime,
                size: record.size,
                uploadedAt: createdAt
            };
        },

        async getFile(fileId) {
            if (!fileId) return null;
            const db = await openVaultDB();
            const rec = await new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_STORE, 'readonly');
                const req = tx.objectStore(IDB_STORE).get(fileId);
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => reject(req.error || new Error('Gagal membaca file dari brankas.'));
            });
            if (!rec) return null;

            const blob = rec.blob instanceof Blob
                ? rec.blob
                : new Blob([rec.buffer], { type: guessMime(rec.ext, rec.mime) });
            return { ...rec, blob };
        },

        async deleteFile(fileId) {
            if (!fileId) return false;
            const db = await openVaultDB();
            await new Promise((resolve, reject) => {
                const tx = db.transaction(IDB_STORE, 'readwrite');
                tx.objectStore(IDB_STORE).delete(fileId);
                tx.oncomplete = () => resolve(true);
                tx.onerror = () => reject(tx.error || new Error('Gagal menghapus file dari brankas.'));
            });
            return true;
        },

        async downloadFile(fileId, fallbackName = '') {
            try {
                const rec = await this.getFile(fileId);
                if (!rec) {
                    if (typeof showToast === 'function') {
                        showToast('File tidak ditemukan di penyimpanan browser perangkat ini.', 'warning');
                    }
                    return;
                }
                const url = URL.createObjectURL(rec.blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = rec.name || fallbackName || 'dokumen';
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(() => URL.revokeObjectURL(url), 1500);
            } catch (err) {
                console.error('[EduFileVault - Download]', err);
                if (typeof showToast === 'function') showToast('Gagal mengunduh file.', 'error');
            }
        },

        async openInNewTab(fileId) {
            try {
                const rec = await this.getFile(fileId);
                if (!rec) {
                    if (typeof showToast === 'function') showToast('File tidak ditemukan di perangkat ini.', 'warning');
                    return;
                }
                const url = trackObjectUrl(rec.blob);
                window.open(url, '_blank', 'noopener');
            } catch (err) {
                console.error('[EduFileVault - OpenTab]', err);
            }
        }
    };

    // =========================================================
    // 2. PEMBACA DOKUMEN UNIVERSAL (PDF, DOCX, EXCEL, GAMBAR)
    // =========================================================
    const EduDocViewer = {
        _excelWorkbooks: new Map(),

        async renderIntoContainer(fileId, containerEl, options = {}) {
            if (!containerEl) return;
            const height = options.height || '460px';

            containerEl.innerHTML = `
                <div class="edv-loading">
                    <span class="edv-spinner"></span>
                    <span>Membaca isi dokumen dari brankas...</span>
                </div>
            `;

            try {
                const rec = await EduFileVault.getFile(fileId);
                if (!rec) {
                    containerEl.innerHTML = `
                        <div class="edv-fallback">
                            <strong>⚠️ File Tidak Ditemukan di Browser Ini</strong>
                            <p>File tersimpan secara lokal pada perangkat/browser tempat dokumen diunggah. Unggah ulang atau tunggu integrasi penyimpanan Cloud (Supabase/Firebase).</p>
                        </div>
                    `;
                    return;
                }

                const ext = (rec.ext || getExt(rec.name)).toLowerCase();

                // A. PDF VIEWER
                if (ext === 'pdf' || rec.mime === 'application/pdf') {
                    const blobUrl = trackObjectUrl(new Blob([rec.blob], { type: 'application/pdf' }));
                    containerEl.innerHTML = `
                        <div class="edv-pdf-wrap" style="height:${height};">
                            <iframe src="${blobUrl}#view=FitH" class="edv-pdf-frame" title="${evEsc(rec.name)}"></iframe>
                        </div>
                    `;
                    return;
                }

                // B. IMAGE VIEWER (JPG / PNG / WEBP) + ZOOM
                if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext) || rec.mime.startsWith('image/')) {
                    const imgUrl = trackObjectUrl(rec.blob);
                    const imgId = 'edv-img-' + Math.random().toString(36).slice(2, 8);
                    containerEl.innerHTML = `
                        <div class="edv-img-toolbar">
                            <span>🖼️ Pratinjau Gambar (${evEsc(rec.name)})</span>
                            <div class="edv-zoom-btns">
                                <button type="button" onclick="EduDocViewer.zoomImg('${imgId}', -0.2)">− Perkecil</button>
                                <button type="button" onclick="EduDocViewer.zoomImg('${imgId}', 0)">100%</button>
                                <button type="button" onclick="EduDocViewer.zoomImg('${imgId}', 0.2)">+ Perbesar</button>
                            </div>
                        </div>
                        <div class="edv-img-stage" style="max-height:${height};">
                            <img id="${imgId}" src="${imgUrl}" alt="${evEsc(rec.name)}" data-zoom="1" class="edv-img-el">
                        </div>
                    `;
                    return;
                }

                // C. WORD (.docx) READER MENGGUNAKAN MAMMOTH.JS
                if (ext === 'docx') {
                    if (typeof window.mammoth === 'undefined' || typeof window.mammoth.convertToHtml !== 'function') {
                        containerEl.innerHTML = `
                            <div class="edv-fallback">
                                <strong>📘 Pustaka Pembaca DOCX Belum Dimuat</strong>
                                <p>Pastikan perangkat terhubung internet agar <code>Mammoth.js</code> dapat merender isi <strong>${evEsc(rec.name)}</strong> langsung di layar, atau klik tombol unduh di bawah.</p>
                                <button type="button" class="ks-btn-primary" onclick="EduFileVault.downloadFile('${evEsc(fileId)}')">
                                    ⬇️ Unduh File Word
                                </button>
                            </div>
                        `;
                        return;
                    }

                    const arrBuf = rec.buffer || await rec.blob.arrayBuffer();
                    const res = await window.mammoth.convertToHtml({ arrayBuffer: arrBuf });
                    const cleanHtml = sanitizeRenderedHtml(res.value || '');

                    containerEl.innerHTML = `
                        <div class="edv-docx-stage" style="max-height:${height};">
                            <div class="edv-docx-paper">
                                ${cleanHtml || '<p style="color:#64748b; font-style:italic;">Dokumen Word kosong atau hanya berisi objek grafis yang tidak dapat dikonversi ke teks.</p>'}
                            </div>
                        </div>
                    `;
                    return;
                }

                // D. EXCEL (.xlsx / .xls / .csv) READER MENGGUNAKAN SHEETJS
                if (['xlsx', 'xls', 'csv'].includes(ext)) {
                    if (typeof window.XLSX === 'undefined') {
                        containerEl.innerHTML = `
                            <div class="edv-fallback">
                                <strong>📗 Pustaka Pembaca Excel Belum Dimuat</strong>
                                <p>Pastikan perangkat terhubung internet agar <code>SheetJS</code> dapat membaca <strong>${evEsc(rec.name)}</strong>, atau unduh file langsung.</p>
                                <button type="button" class="ks-btn-primary" onclick="EduFileVault.downloadFile('${evEsc(fileId)}')">
                                    ⬇️ Unduh File Excel
                                </button>
                            </div>
                        `;
                        return;
                    }

                    const arrBuf = rec.buffer || await rec.blob.arrayBuffer();
                    const wb = window.XLSX.read(new Uint8Array(arrBuf), { type: 'array' });
                    const wbKey = 'wb_' + Math.random().toString(36).slice(2, 8);
                    this._excelWorkbooks.set(wbKey, wb);

                    const sheetNames = wb.SheetNames || [];
                    const firstSheet = sheetNames[0] || '';
                    const firstHtml = firstSheet
                        ? sanitizeRenderedHtml(window.XLSX.utils.sheet_to_html(wb.Sheets[firstSheet], { editable: false }))
                        : '<p>Sheet kosong.</p>';

                    containerEl.innerHTML = `
                        ${sheetNames.length > 1 ? `
                            <div class="edv-sheet-tabs" data-wb="${wbKey}">
                                ${sheetNames.map((sn, i) => `
                                    <button type="button" class="edv-sheet-btn ${i === 0 ? 'active' : ''}"
                                        onclick="EduDocViewer.switchExcelSheet('${wbKey}', ${i}, this)">
                                        📑 ${evEsc(sn)}
                                    </button>
                                `).join('')}
                            </div>
                        ` : ''}
                        <div id="edv-sheet-body-${wbKey}" class="edv-excel-stage" style="max-height:${height};">
                            ${firstHtml}
                        </div>
                    `;
                    return;
                }

                // E. FORMAT LAIN / .doc LAMA
                containerEl.innerHTML = `
                    <div class="edv-fallback">
                        <strong>${getFileIcon(ext)} Pratinjau Langsung Tidak Tersedia untuk ".${evEsc(ext || 'file')}"</strong>
                        <p>${ext === 'doc'
                            ? 'Format Word lama (.doc) tidak dapat dibaca langsung di browser. Simpan ulang sebagai <strong>.docx</strong> atau <strong>.pdf</strong> agar tampil langsung, atau unduh file di bawah.'
                            : 'Gunakan tombol unduh di bawah untuk membuka file ini di perangkat Anda.'}</p>
                        <button type="button" class="ks-btn-primary" onclick="EduFileVault.downloadFile('${evEsc(fileId)}')">
                            ⬇️ Unduh ${evEsc(rec.name)}
                        </button>
                    </div>
                `;
            } catch (err) {
                console.error('[EduDocViewer]', err);
                containerEl.innerHTML = `
                    <div class="edv-fallback">
                        <strong>⚠️ Gagal Menampilkan Isi File</strong>
                        <p>Terjadi kendala saat membaca file (${evEsc(err?.message || 'Format rusak')}). Anda tetap dapat mengunduhnya langsung.</p>
                        <button type="button" class="ks-btn-primary" onclick="EduFileVault.downloadFile('${evEsc(fileId)}')">
                            ⬇️ Unduh File
                        </button>
                    </div>
                `;
            }
        },

        switchExcelSheet(wbKey, sheetIdx, btnEl) {
            const wb = this._excelWorkbooks.get(wbKey);
            const body = document.getElementById(`edv-sheet-body-${wbKey}`);
            if (!wb || !body) return;
            const sheetName = wb.SheetNames[sheetIdx];
            if (!sheetName) return;

            body.innerHTML = sanitizeRenderedHtml(
                window.XLSX.utils.sheet_to_html(wb.Sheets[sheetName], { editable: false })
            );
            const tabs = btnEl?.closest?.('.edv-sheet-tabs');
            if (tabs) {
                tabs.querySelectorAll('.edv-sheet-btn').forEach(b => b.classList.remove('active'));
                btnEl.classList.add('active');
            }
        },

        zoomImg(imgId, delta) {
            const img = document.getElementById(imgId);
            if (!img) return;
            let cur = parseFloat(img.dataset.zoom || '1');
            cur = delta === 0 ? 1 : Math.max(0.4, Math.min(2.6, Math.round((cur + delta) * 10) / 10));
            img.dataset.zoom = String(cur);
            img.style.width = `${Math.round(cur * 100)}%`;
        },

        async openModal(fileId, titleOverride = '') {
            if (!fileId) return;
            let root = document.getElementById('edv-global-modal-root');
            if (!root) {
                root = document.createElement('div');
                root.id = 'edv-global-modal-root';
                document.body.appendChild(root);
            }

            const rec = await EduFileVault.getFile(fileId).catch(() => null);
            const title = titleOverride || rec?.name || 'Pratinjau Dokumen';
            const metaTxt = rec
                ? `${getFileIcon(rec.ext)} ${rec.name} • ${(rec.ext || '').toUpperCase()} • ${formatSize(rec.size)}`
                : 'Memuat informasi dokumen...';
            const canNewTab = rec && (rec.ext === 'pdf' || ['jpg', 'jpeg', 'png', 'webp'].includes(rec.ext));

            root.innerHTML = `
                <div class="modal-backdrop edv-modal-backdrop" onclick="EduDocViewer.closeModal()">
                    <div class="edv-modal-box" onclick="event.stopPropagation()">
                        <div class="edv-modal-head">
                            <div style="min-width:0;">
                                <h3>${evEsc(title)}</h3>
                                <p>${evEsc(metaTxt)}</p>
                            </div>
                            <div class="edv-modal-acts">
                                ${canNewTab ? `
                                    <button type="button" class="ks-btn-outline" onclick="EduFileVault.openInNewTab('${evEsc(fileId)}')">
                                        ↗️ Tab Baru
                                    </button>
                                ` : ''}
                                <button type="button" class="ks-btn-primary" onclick="EduFileVault.downloadFile('${evEsc(fileId)}')">
                                    ⬇️ Unduh
                                </button>
                                <button type="button" class="modal-close" onclick="EduDocViewer.closeModal()">✕</button>
                            </div>
                        </div>
                        <div id="edv-modal-stage" class="edv-modal-stage"></div>
                    </div>
                </div>
            `;

            const stage = document.getElementById('edv-modal-stage');
            await this.renderIntoContainer(fileId, stage, { height: 'calc(86vh - 84px)' });
        },

        closeModal() {
            const root = document.getElementById('edv-global-modal-root');
            if (root) root.innerHTML = '';
        },

        cleanupUrls() {
            revokeTrackedUrls();
            this._excelWorkbooks.clear();
        }
    };

    window.EduFileVault = EduFileVault;
    window.EduDocViewer = EduDocViewer;
})();