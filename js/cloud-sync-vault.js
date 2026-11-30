/* =========================================================
   TAHAP 71: ADAPTER SUPABASE STORAGE UNTUK EduFileVault
   - AUTO-UPLOAD FILE (PDF, WORD, EXCEL, FOTO) KE BUCKET 'portal-files'
   - AUTO-DOWNLOAD + CACHE LOKAL (IndexedDB) SAAT DIBUKA DI PERANGKAT LAIN
   - ANTREAN UPLOAD OFFLINE OTOMATIS + MIGRASI 1-KLIK FILE LAMA
   - PANEL MINI STATUS CLOUD (DATABASE + STORAGE) DARI LENCANA BAWAH
   ========================================================= */

(function () {
    const CACHE_DB_NAME = 'EduCloudVaultCache_v1';
    const CACHE_STORE_NAME = 'files';
    const UPLOAD_QUEUE_KEY = 'portal_vault_upload_queue_v1';
    const DELETE_QUEUE_KEY = 'portal_vault_delete_queue_v1';
    const INDEX_TABLE = 'portal_file_index';

    const pendingDownloads = new Map();
    const pendingUploads = new Set();

    let origSaveFile = null;
    let origGetFile = null;
    let origDeleteFile = null;
    let origDownloadFile = null;
    let cacheDbPromise = null;

    // =========================================================
    // 1. HELPER INDEXEDDB CACHE LOKAL UNTUK FILE DARI CLOUD
    // =========================================================
    function openCacheDB() {
        if (cacheDbPromise) return cacheDbPromise;
        cacheDbPromise = new Promise((resolve, reject) => {
            try {
                const req = indexedDB.open(CACHE_DB_NAME, 1);
                req.onupgradeneeded = (ev) => {
                    const db = ev.target.result;
                    if (!db.objectStoreNames.contains(CACHE_STORE_NAME)) {
                        db.createObjectStore(CACHE_STORE_NAME, { keyPath: 'fileId' });
                    }
                };
                req.onsuccess = () => resolve(req.result);
                req.onerror = () => reject(req.error);
            } catch (err) {
                reject(err);
            }
        });
        return cacheDbPromise;
    }

    async function cacheGet(fileId) {
        if (!fileId) return null;
        try {
            const db = await openCacheDB();
            return await new Promise((resolve) => {
                const tx = db.transaction(CACHE_STORE_NAME, 'readonly');
                const req = tx.objectStore(CACHE_STORE_NAME).get(String(fileId));
                req.onsuccess = () => resolve(req.result || null);
                req.onerror = () => resolve(null);
            });
        } catch (e) {
            return null;
        }
    }

    async function cachePut(record) {
        if (!record || !record.fileId || !record.blob) return;
        try {
            const db = await openCacheDB();
            await new Promise((resolve) => {
                const tx = db.transaction(CACHE_STORE_NAME, 'readwrite');
                tx.objectStore(CACHE_STORE_NAME).put({ ...record, fileId: String(record.fileId) });
                tx.oncomplete = () => resolve(true);
                tx.onerror = () => resolve(false);
            });
        } catch (e) {}
    }

    async function cacheDelete(fileId) {
        if (!fileId) return;
        try {
            const db = await openCacheDB();
            await new Promise((resolve) => {
                const tx = db.transaction(CACHE_STORE_NAME, 'readwrite');
                tx.objectStore(CACHE_STORE_NAME).delete(String(fileId));
                tx.oncomplete = () => resolve(true);
                tx.onerror = () => resolve(false);
            });
        } catch (e) {}
    }

    // =========================================================
    // 2. HELPER ANTREAN OFFLINE, PATH STORAGE & MIME
    // =========================================================
    function readQueue(key) {
        try {
            const raw = localStorage.getItem(key);
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch (e) {
            return [];
        }
    }

    function writeQueue(key, arr) {
        try {
            localStorage.setItem(key, JSON.stringify(arr));
        } catch (e) {}
    }

    function enqueueUpload(entry) {
        if (!entry || !entry.fileId) return;
        const q = readQueue(UPLOAD_QUEUE_KEY).filter(x => x.fileId !== entry.fileId);
        q.push(entry);
        writeQueue(UPLOAD_QUEUE_KEY, q);
    }

    function dequeueUpload(fileId) {
        const q = readQueue(UPLOAD_QUEUE_KEY);
        if (q.some(x => x.fileId === fileId)) {
            writeQueue(UPLOAD_QUEUE_KEY, q.filter(x => x.fileId !== fileId));
        }
    }

    function enqueueDelete(fileId) {
        if (!fileId) return;
        const q = readQueue(DELETE_QUEUE_KEY);
        if (!q.includes(fileId)) {
            q.push(fileId);
            writeQueue(DELETE_QUEUE_KEY, q);
        }
    }

    function dequeueDelete(fileId) {
        const q = readQueue(DELETE_QUEUE_KEY);
        if (q.includes(fileId)) {
            writeQueue(DELETE_QUEUE_KEY, q.filter(x => x !== fileId));
        }
    }

    function getBucketName() {
        return window.PORTAL_CLOUD_CONFIG?.storageBucket || 'portal-files';
    }

    function buildStoragePath(fileId) {
        const safe = encodeURIComponent(String(fileId || '').trim()).replace(/%/g, '_');
        return `vault/${safe}`;
    }

    function guessMimeFromExt(ext = '') {
        const map = {
            pdf: 'application/pdf',
            docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            xls: 'application/vnd.ms-excel',
            jpg: 'image/jpeg',
            jpeg: 'image/jpeg',
            png: 'image/png',
            webp: 'image/webp',
            gif: 'image/gif',
            txt: 'text/plain',
            csv: 'text/csv'
        };
        return map[String(ext || '').toLowerCase().replace(/^\./, '')] || 'application/octet-stream';
    }

    function extractExt(name = '', fallback = '') {
        const clean = String(name || '').trim();
        const dot = clean.lastIndexOf('.');
        if (dot > 0 && dot < clean.length - 1) return clean.slice(dot + 1).toLowerCase();
        return String(fallback || '').toLowerCase().replace(/^\./, '');
    }

    // =========================================================
    // 3. UPLOAD, DOWNLOAD & HAPUS DI SUPABASE STORAGE
    // =========================================================
    async function uploadBlobToSupabase(meta, blob) {
        const client = typeof window.getPortalSupabaseClient === 'function' ? window.getPortalSupabaseClient() : null;
        if (!client || !meta?.fileId || !blob) return { ok: false, reason: 'unavailable' };

        if (!navigator.onLine) {
            enqueueUpload({
                fileId: meta.fileId,
                name: meta.name || '',
                ext: meta.ext || '',
                type: meta.type || blob.type || '',
                size: meta.size || blob.size || 0,
                schoolId: meta.schoolId || '',
                category: meta.category || ''
            });
            return { ok: false, reason: 'offline' };
        }

        if (pendingUploads.has(meta.fileId)) return { ok: false, reason: 'busy' };
        pendingUploads.add(meta.fileId);

        const bucket = getBucketName();
        const path = buildStoragePath(meta.fileId);
        const ext = extractExt(meta.name, meta.ext);
        const mimeType = meta.type || blob.type || guessMimeFromExt(ext);

        try {
            const { error: upErr } = await client.storage
                .from(bucket)
                .upload(path, blob, {
                    contentType: mimeType,
                    cacheControl: '3600',
                    upsert: true
                });

            if (upErr) throw upErr;

            // Catat metadata di tabel indeks agar nama asli & tipe file selalu utuh di perangkat lain
            const { error: idxErr } = await client
                .from(INDEX_TABLE)
                .upsert({
                    file_id: String(meta.fileId),
                    storage_path: path,
                    file_name: meta.name || `berkas.${ext || 'bin'}`,
                    ext: ext || '',
                    mime_type: mimeType,
                    size_bytes: Number(meta.size || blob.size || 0),
                    school_id: String(meta.schoolId || ''),
                    category: String(meta.category || ''),
                    uploaded_at: new Date().toISOString()
                }, { onConflict: 'file_id' });

            if (idxErr) {
                console.warn('[Cloud Vault Index]', idxErr.message);
            }

            dequeueUpload(meta.fileId);
            return { ok: true, path };
        } catch (err) {
            console.error('[Cloud Vault Upload]', meta.fileId, err);
            enqueueUpload({
                fileId: meta.fileId,
                name: meta.name || '',
                ext: meta.ext || '',
                type: mimeType,
                size: meta.size || blob.size || 0,
                schoolId: meta.schoolId || '',
                category: meta.category || ''
            });
            return { ok: false, error: err };
        } finally {
            pendingUploads.delete(meta.fileId);
        }
    }

    async function downloadFromSupabase(fileId) {
        const client = typeof window.getPortalSupabaseClient === 'function' ? window.getPortalSupabaseClient() : null;
        if (!client || !fileId || !navigator.onLine) return null;

        if (pendingDownloads.has(fileId)) {
            return pendingDownloads.get(fileId);
        }

        const task = (async () => {
            const bucket = getBucketName();
            let path = buildStoragePath(fileId);
            let idxMeta = null;

            try {
                const { data: metaRow } = await client
                    .from(INDEX_TABLE)
                    .select('file_id, storage_path, file_name, ext, mime_type, size_bytes, school_id, category, uploaded_at')
                    .eq('file_id', String(fileId))
                    .maybeSingle();

                if (metaRow) {
                    idxMeta = metaRow;
                    if (metaRow.storage_path) path = metaRow.storage_path;
                }
            } catch (e) {}

            try {
                const { data: blob, error } = await client.storage
                    .from(bucket)
                    .download(path);

                if (error || !blob) return null;

                const name = idxMeta?.file_name || String(fileId);
                const ext = idxMeta?.ext || extractExt(name, '');
                const mimeType = idxMeta?.mime_type || blob.type || guessMimeFromExt(ext);
                const typedBlob = (blob.type === mimeType)
                    ? blob
                    : new Blob([blob], { type: mimeType });

                const record = {
                    id: String(fileId),
                    fileId: String(fileId),
                    name,
                    ext,
                    type: mimeType,
                    mimeType,
                    size: Number(idxMeta?.size_bytes || typedBlob.size || 0),
                    schoolId: idxMeta?.school_id || '',
                    category: idxMeta?.category || '',
                    uploadedAt: idxMeta?.uploaded_at || new Date().toISOString(),
                    blob: typedBlob,
                    fromCloud: true
                };

                await cachePut(record);
                return record;
            } catch (err) {
                console.warn('[Cloud Vault Download]', fileId, err);
                return null;
            } finally {
                pendingDownloads.delete(fileId);
            }
        })();

        pendingDownloads.set(fileId, task);
        return task;
    }

    async function deleteFromSupabase(fileId) {
        const client = typeof window.getPortalSupabaseClient === 'function' ? window.getPortalSupabaseClient() : null;
        if (!client || !fileId) return;

        if (!navigator.onLine) {
            enqueueDelete(fileId);
            return;
        }

        const bucket = getBucketName();
        const path = buildStoragePath(fileId);

        try {
            await client.storage.from(bucket).remove([path]);
            await client.from(INDEX_TABLE).delete().eq('file_id', String(fileId));
            dequeueDelete(fileId);
        } catch (err) {
            console.warn('[Cloud Vault Delete]', fileId, err);
            enqueueDelete(fileId);
        }
    }

    async function flushVaultQueues() {
        const client = typeof window.getPortalSupabaseClient === 'function' ? window.getPortalSupabaseClient() : null;
        if (!client || !navigator.onLine) return { uploaded: 0, deleted: 0 };

        let uploaded = 0;
        let deleted = 0;

        const upQueue = readQueue(UPLOAD_QUEUE_KEY);
        for (const item of upQueue) {
            let rec = origGetFile ? await origGetFile(item.fileId) : null;
            if (!rec?.blob) rec = await cacheGet(item.fileId);
            if (!rec?.blob) {
                dequeueUpload(item.fileId);
                continue;
            }
            const res = await uploadBlobToSupabase({ ...item, ...rec, fileId: item.fileId }, rec.blob);
            if (res.ok) uploaded++;
        }

        const delQueue = readQueue(DELETE_QUEUE_KEY);
        for (const fid of delQueue) {
            await deleteFromSupabase(fid);
            deleted++;
        }

        return { uploaded, deleted };
    }

    // =========================================================
    // 4. MIGRASI 1-KLIK: PINDAI SEMUA FILE LOKAL LAMA -> SUPABASE STORAGE
    // =========================================================
    function collectAllReferencedFileMetas() {
        const found = new Map();

        function walk(node) {
            if (!node || typeof node !== 'object') return;
            if (Array.isArray(node)) {
                for (const item of node) walk(item);
                return;
            }
            if (typeof node.fileId === 'string' && node.fileId.trim()) {
                const fid = node.fileId.trim();
                if (!found.has(fid)) {
                    found.set(fid, {
                        fileId: fid,
                        name: node.name || '',
                        ext: node.ext || '',
                        type: node.type || node.mimeType || '',
                        size: Number(node.size) || 0
                    });
                }
            }
            for (const val of Object.values(node)) {
                if (val && typeof val === 'object') walk(val);
            }
        }

        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i);
                if (!k || !k.startsWith('edusmart_')) continue;
                const raw = localStorage.getItem(k);
                if (!raw || !raw.includes('fileId')) continue;
                try {
                    walk(JSON.parse(raw));
                } catch (e) {}
            }
        } catch (e) {}

        return Array.from(found.values());
    }

    async function migrateLocalFilesToCloud(onProgress) {
        const client = typeof window.getPortalSupabaseClient === 'function' ? window.getPortalSupabaseClient() : null;
        if (!client) {
            if (typeof showToast === 'function') showToast('Konfigurasi Supabase belum aktif.', 'warning');
            return { ok: false, uploaded: 0, skipped: 0, total: 0 };
        }
        if (!navigator.onLine) {
            if (typeof showToast === 'function') showToast('Perangkat sedang offline. Sambungkan internet terlebih dahulu.', 'warning');
            return { ok: false, uploaded: 0, skipped: 0, total: 0 };
        }

        // Ambil daftar file_id yang sudah ada di cloud agar tidak mengunggah ulang
        const existingSet = new Set();
        try {
            const { data: rows } = await client.from(INDEX_TABLE).select('file_id');
            (rows || []).forEach(r => existingSet.add(String(r.file_id)));
        } catch (e) {}

        const refs = collectAllReferencedFileMetas();
        let uploaded = 0;
        let skipped = 0;
        let missingLocal = 0;

        for (let i = 0; i < refs.length; i++) {
            const meta = refs[i];
            if (existingSet.has(meta.fileId)) {
                skipped++;
                continue;
            }
            let localRec = origGetFile ? await origGetFile(meta.fileId) : null;
            if (!localRec?.blob) localRec = await cacheGet(meta.fileId);
            if (!localRec?.blob) {
                missingLocal++;
                continue;
            }

            if (typeof onProgress === 'function') {
                onProgress(`Mengunggah ${i + 1}/${refs.length}: ${meta.name || meta.fileId}`);
            }

            const res = await uploadBlobToSupabase({
                ...meta,
                name: localRec.name || meta.name,
                ext: localRec.ext || meta.ext,
                type: localRec.type || meta.type || localRec.blob.type,
                size: localRec.size || meta.size || localRec.blob.size
            }, localRec.blob);

            if (res.ok) uploaded++;
        }

        await flushVaultQueues();

        if (typeof showToast === 'function') {
            showToast(
                uploaded > 0
                    ? `☁️ ${uploaded} file lokal berhasil diunggah ke Supabase Storage (${skipped} sudah di cloud).`
                    : `✓ Semua file lokal (${skipped} file) sudah berada di Supabase Storage.`,
                'success'
            );
        }

        return { ok: true, uploaded, skipped, missingLocal, total: refs.length };
    }

    // =========================================================
    // 5. PATCH EduFileVault SECARA TRANSPARAN (TANPA UBAH MODUL LAMA)
    // =========================================================
    function patchEduFileVault() {
        if (typeof window.EduFileVault === 'undefined' || window.EduFileVault._isCloudVault71Patched) {
            return;
        }

        const vault = window.EduFileVault;
        origSaveFile = vault.saveFile ? vault.saveFile.bind(vault) : null;
        origGetFile = vault.getFile ? vault.getFile.bind(vault) : null;
        origDeleteFile = vault.deleteFile ? vault.deleteFile.bind(vault) : null;
        origDownloadFile = vault.downloadFile ? vault.downloadFile.bind(vault) : null;

        if (origSaveFile) {
            vault.saveFile = async function (file, meta = {}) {
                const savedMeta = await origSaveFile(file, meta);
                if (savedMeta && savedMeta.fileId) {
                    const uploadRes = await uploadBlobToSupabase({
                        ...meta,
                        ...savedMeta
                    }, file);

                    if (!uploadRes.ok && uploadRes.reason === 'offline' && typeof showToast === 'function') {
                        showToast('📦 File disimpan lokal & masuk antrean unggah Supabase saat online.', 'info');
                    }
                }
                return savedMeta;
            };
        }

        if (origGetFile) {
            vault.getFile = async function (fileId) {
                if (!fileId) return null;

                // 1. Cek IndexedDB asli perangkat ini
                const localRec = await origGetFile(fileId);
                if (localRec && localRec.blob) return localRec;

                // 2. Cek Cache Cloud lokal
                const cachedRec = await cacheGet(fileId);
                if (cachedRec && cachedRec.blob) return cachedRec;

                // 3. Unduh dari Supabase Storage & simpan ke cache lokal
                return await downloadFromSupabase(fileId);
            };
        }

        if (origDeleteFile) {
            vault.deleteFile = async function (fileId) {
                const res = await origDeleteFile(fileId);
                await cacheDelete(fileId);
                deleteFromSupabase(fileId).catch(() => {});
                return res;
            };
        }

        // Pastikan tombol Unduh selalu mampu mengambil file dari Cloud di perangkat baru
        vault.downloadFile = async function (fileId, fallbackName = '') {
            if (!fileId) return;
            const rec = await vault.getFile(fileId);
            if (!rec || !rec.blob) {
                if (origDownloadFile) return origDownloadFile(fileId, fallbackName);
                if (typeof showToast === 'function') showToast('File tidak ditemukan di perangkat maupun cloud.', 'error');
                return;
            }
            const url = URL.createObjectURL(rec.blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = fallbackName || rec.name || `berkas_${fileId}`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 1500);
        };

        vault._isCloudVault71Patched = true;
    }

    // =========================================================
    // 6. MODAL MINI PUSAT CLOUD (DATABASE + STORAGE) DARI LENCANA BAWAH
    // =========================================================
    function closeCloudHubModal() {
        document.getElementById('cloud71-hub-modal')?.remove();
    }

    async function openCloudHubModal() {
        closeCloudHubModal();
        const dbSt = typeof window.PortalCloudDB?.getStatus === 'function'
            ? window.PortalCloudDB.getStatus()
            : { status: 'unknown', detail: '-' };
        const pendingUp = readQueue(UPLOAD_QUEUE_KEY).length;
        const localFileRefs = collectAllReferencedFileMetas().length;

        let cloudFileCount = '...';
        const client = typeof window.getPortalSupabaseClient === 'function' ? window.getPortalSupabaseClient() : null;

        const root = document.createElement('div');
        root.id = 'cloud71-hub-modal';
        root.innerHTML = `
            <div class="modal-backdrop" onclick="PortalCloudVault.closeHub()">
                <div class="modal-box adm-modal-compact" style="max-width: 500px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#dcfce7; color:#166534;">SUPABASE CLOUD • DATABASE & STORAGE</span>
                            <h3>☁️ Status Sinkronisasi Cloud Portal</h3>
                            <p>Database anti-timpa & brankas file lintas perangkat (PDF, Word, Excel, Foto).</p>
                        </div>
                        <button type="button" class="modal-close" onclick="PortalCloudVault.closeHub()">✕</button>
                    </div>

                    <div class="adm-modal-scroll" style="display:flex; flex-direction:column; gap:10px;">
                        <div class="cloud71-stat-box">
                            <div class="cloud71-stat-row">
                                <span>Database JSON (Tahap 70)</span>
                                <strong>${dbSt.status === 'synced' ? '🟢 Tersinkron' : dbSt.detail}</strong>
                            </div>
                            <div class="cloud71-stat-row">
                                <span>File Terindeks di Storage</span>
                                <strong id="cloud71-file-cnt">${cloudFileCount}</strong>
                            </div>
                            <div class="cloud71-stat-row">
                                <span>Referensi File di Portal</span>
                                <strong>${localFileRefs} berkas</strong>
                            </div>
                            <div class="cloud71-stat-row">
                                <span>Antrean Upload Offline</span>
                                <strong style="color:${pendingUp > 0 ? '#d97706' : '#059669'};">${pendingUp} file</strong>
                            </div>
                        </div>

                        <div id="cloud71-mig-progress" class="siswa-cell-sub" style="display:none; color:#0369a1; font-weight:700;"></div>

                        <div style="display:flex; flex-direction:column; gap:8px;">
                            <button type="button" class="ks-btn-primary" style="width:100%;"
                                onclick="PortalCloudDB && PortalCloudDB.syncNow().then(() => PortalCloudVault.flushQueues())">
                                🔄 Sinkronkan Data & Antrean Sekarang
                            </button>
                            <button type="button" id="btn-cloud71-mig-files" class="ks-btn-outline" style="width:100%;"
                                onclick="PortalCloudVault.runMigrationFromModal()">
                                ⬆️ Migrasi / Unggah File Lokal Lama ke Supabase Storage
                            </button>
                            <button type="button" class="btn-sm btn-soft-neutral" style="width:100%; padding:8px;"
                                onclick="PortalCloudDB && PortalCloudDB.pushAllLocalToCloud(true)">
                                📦 Dorong Ulang Semua Data Teks Lokal ke Database Cloud
                            </button>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="PortalCloudVault.closeHub()">Tutup</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(root);

        if (client && navigator.onLine) {
            try {
                const { count } = await client
                    .from(INDEX_TABLE)
                    .select('file_id', { count: 'exact', head: true });
                const el = document.getElementById('cloud71-file-cnt');
                if (el) el.textContent = `${Number(count) || 0} file di bucket ${getBucketName()}`;
            } catch (e) {
                const el = document.getElementById('cloud71-file-cnt');
                if (el) el.textContent = 'Bucket belum dibuat (jalankan SQL Tahap 71)';
            }
        }
    }

    async function runMigrationFromModal() {
        const btn = document.getElementById('btn-cloud71-mig-files');
        const prog = document.getElementById('cloud71-mig-progress');
        if (btn) { btn.disabled = true; btn.textContent = '⏳ Memeriksa & mengunggah file...'; }
        if (prog) { prog.style.display = 'block'; prog.textContent = 'Memindai brankas file lokal...'; }

        const res = await migrateLocalFilesToCloud((msg) => {
            if (prog) prog.textContent = '⏳ ' + msg;
        });

        if (prog) {
            prog.textContent = `✓ Selesai: ${res.uploaded} diunggah, ${res.skipped} sudah di cloud${res.missingLocal ? `, ${res.missingLocal} ada di perangkat lain` : ''}.`;
        }
        if (btn) { btn.disabled = false; btn.textContent = '⬆️ Migrasi / Unggah File Lokal Lama ke Supabase Storage'; }
    }

    // Izinkan klik pada teks lencana pojok kanan bawah untuk membuka Panel Mini Status Cloud
    function attachPillHubTrigger() {
        const pill = document.getElementById('portal-cloud70-pill');
        if (!pill || pill.dataset.vault71Click === '1') return;
        pill.dataset.vault71Click = '1';
        pill.style.cursor = 'pointer';
        pill.addEventListener('click', (ev) => {
            if (ev.target.closest('button')) return;
            openCloudHubModal();
        });
    }

    window.PortalCloudVault = {
        uploadBlobToSupabase,
        downloadFromSupabase,
        deleteFromSupabase,
        flushQueues: flushVaultQueues,
        migrateLocalFilesToCloud,
        openHub: openCloudHubModal,
        closeHub: closeCloudHubModal,
        runMigrationFromModal
    };

    // Pasang patch sesegera mungkin
    patchEduFileVault();

    window.addEventListener('online', () => {
        flushVaultQueues();
    });

    window.addEventListener('DOMContentLoaded', () => {
        patchEduFileVault();
        setTimeout(() => {
            attachPillHubTrigger();
            flushVaultQueues();
        }, 450);

        // Pastikan trigger tetap terpasang jika lencana dibuat ulang
        const obs = new MutationObserver(attachPillHubTrigger);
        if (document.body) obs.observe(document.body, { childList: true });
    });
})();