// =========================================================
    // 6. MODAL MINI PUSAT CLOUD (KHUSUS ADMIN SAJA)
    // =========================================================
    function isAdminAllowed() {
        return typeof window.PortalCloudDB?.isAdminSession === 'function'
            ? window.PortalCloudDB.isAdminSession()
            : false;
    }

    function closeCloudHubModal() {
        document.getElementById('cloud71-hub-modal')?.remove();
    }

    async function openCloudHubModal() {
        if (!isAdminAllowed()) return;
        closeCloudHubModal();

        const dbSt = typeof window.PortalCloudDB?.getStatus === 'function'
            ? window.PortalCloudDB.getStatus()
            : { status: 'unknown', detail: '-' };
        const pendingUp = readQueue(UPLOAD_QUEUE_KEY).length;
        const localFileRefs = collectAllReferencedFileMetas().length;
        const syncedKeys = typeof window.PortalCloudDB?.listLocalSyncableKeys === 'function'
            ? window.PortalCloudDB.listLocalSyncableKeys()
            : [];

        let cloudFileCount = '...';
        const client = typeof window.getPortalSupabaseClient === 'function' ? window.getPortalSupabaseClient() : null;

        const root = document.createElement('div');
        root.id = 'cloud71-hub-modal';
        root.innerHTML = `
            <div class="modal-backdrop" onclick="PortalCloudVault.closeHub()">
                <div class="modal-box adm-modal-compact" style="max-width: 520px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#dcfce7; color:#166534;">KHUSUS ADMIN • SUPABASE CLOUD</span>
                            <h3>☁️ Pusat Kendali Sinkronisasi Cloud</h3>
                            <p>Database anti-timpa real-time & brankas file lintas perangkat (PDF, Word, Excel, Foto).</p>
                        </div>
                        <button type="button" class="modal-close" onclick="PortalCloudVault.closeHub()">✕</button>
                    </div>

                    <div class="adm-modal-scroll" style="display:flex; flex-direction:column; gap:10px;">
                        <div class="cloud71-stat-box">
                            <div class="cloud71-stat-row">
                                <span>Database JSON & Realtime</span>
                                <strong>${dbSt.status === 'synced' ? '🟢 Tersinkron' : dbSt.detail}</strong>
                            </div>
                            <div class="cloud71-stat-row">
                                <span>Paket Data Lokal Terdeteksi</span>
                                <strong>${syncedKeys.length} kunci data</strong>
                            </div>
                            <div class="cloud71-stat-row">
                                <span>File Terindeks di Storage</span>
                                <strong id="cloud71-file-cnt">${cloudFileCount}</strong>
                            </div>
                            <div class="cloud71-stat-row">
                                <span>Referensi File / Antrean Offline</span>
                                <strong>${localFileRefs} berkas • ${pendingUp} antrean</strong>
                            </div>
                        </div>

                        <details style="font-size:0.76rem; color:#475569; background:#f8fafc; border:1px solid #e2e8f0; border-radius:10px; padding:8px 10px;">
                            <summary style="cursor:pointer; font-weight:700; color:#0f172a;">🔍 Lihat Daftar ${syncedKeys.length} Kunci Data yang Disinkronkan</summary>
                            <div style="margin-top:6px; max-height:110px; overflow:auto; font-family:monospace; line-height:1.5;">
                                ${syncedKeys.length > 0 ? syncedKeys.join('<br>') : 'Belum ada kunci data lokal.'}
                            </div>
                        </details>

                        <div id="cloud71-mig-progress" class="siswa-cell-sub" style="display:none; color:#0369a1; font-weight:700;"></div>

                        <div style="display:flex; flex-direction:column; gap:8px;">
                            <button type="button" class="ks-btn-primary" style="width:100%;"
                                onclick="PortalCloudDB && PortalCloudDB.pushAllLocalToCloud(true)">
                                📦 Dorong Semua Data (Sekolah, NPSN, Akun & Modul) ke Cloud
                            </button>
                            <button type="button" class="ks-btn-outline" style="width:100%;"
                                onclick="PortalCloudDB && PortalCloudDB.syncNow().then(() => PortalCloudVault.flushQueues())">
                                🔄 Tarik & Sinkronkan Data Terbaru dari Cloud
                            </button>
                            <button type="button" id="btn-cloud71-mig-files" class="btn-sm btn-soft-neutral" style="width:100%; padding:8px;"
                                onclick="PortalCloudVault.runMigrationFromModal()">
                                ⬆️ Migrasi / Unggah File Lokal Lama ke Supabase Storage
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
        if (!isAdminAllowed()) return;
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

    // Klik lencana pojok kanan bawah HANYA merespons bila yang login adalah ADMIN
    function attachPillHubTrigger() {
        const pill = document.getElementById('portal-cloud70-pill');
        if (!pill || pill.dataset.vault71Click === '1') return;
        pill.dataset.vault71Click = '1';
        pill.addEventListener('click', (ev) => {
            if (!isAdminAllowed()) return;
            if (ev.target.closest('button')) return;
            openCloudHubModal();
        });
    }