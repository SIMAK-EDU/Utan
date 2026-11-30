/* =========================================================
   TAHAP 70: MESIN SINKRONISASI CLOUD ANTI-TIMPA (SUPABASE)
   - HYDRATION OTOMATIS SAAT WEB DIBUKA (PERANGKAT BARU TIDAK KOSONG)
   - INTERCEPT STORAGE 'edusmart_*' TANPA UBAH FILE LAMA
   - OCC (VERSION CHECK) + 3-WAY SMART AUTO-MERGE + OFFLINE QUEUE
   - TOMBOL 1-KLIK MIGRASI DATA LAPTOP LAMA -> SUPABASE CLOUD
   ========================================================= */

(function () {
    const META_VERSIONS_KEY = 'portal_cloud_versions_v1';
    const META_QUEUE_KEY = 'portal_cloud_queue_v1';

    // Kunci yang TIDAK BOLEH disinkronkan (khusus sesi perangkat lokal)
    const LOCAL_ONLY_KEYS = new Set([
        'edusmart_session',
        'edusmart_kepsek_monitor_mode',
        'edusmart_monitor_session',
        META_VERSIONS_KEY,
        META_QUEUE_KEY
    ]);

    const origSetItem = Storage.prototype.setItem;
    const origGetItem = Storage.prototype.getItem;
    const origRemoveItem = Storage.prototype.removeItem;

    // Baseline 3-way disimpan di RAM agar tidak membebani kuota localStorage
    const sessionBaselines = new Map();
    const debounceTimers = new Map();
    const inFlightKeys = new Set();

    let suppressHook = false;
    let cloudStatus = 'init'; // 'unconfigured' | 'syncing' | 'synced' | 'offline' | 'error' | 'empty_cloud'
    let cloudDetailText = '';

    // =========================================================
    // 1. HELPER METADATA, PARSER & DETEKSI AKTOR
    // =========================================================
    function isSyncableKey(key) {
        if (!key || typeof key !== 'string') return false;
        if (!key.startsWith('edusmart_')) return false;
        if (LOCAL_ONLY_KEYS.has(key)) return false;
        if (
            key.startsWith('edusmart_cloud_') ||
            key.startsWith('edusmart_rp65_auth_') ||
            key.startsWith('edusmart_keu60_auth_') ||
            key.startsWith('edusmart_ld67_setor_auth_')
        ) {
            return false;
        }
        return true;
    }

    function safeJsonParse(raw) {
        if (raw === null || raw === undefined) return null;
        try {
            return JSON.parse(raw);
        } catch (e) {
            return raw;
        }
    }

    function deepClone(val) {
        if (val === null || val === undefined || typeof val !== 'object') return val;
        try {
            return JSON.parse(JSON.stringify(val));
        } catch (e) {
            return val;
        }
    }

    function deepEqual(a, b) {
        if (a === b) return true;
        try {
            return JSON.stringify(a) === JSON.stringify(b);
        } catch (e) {
            return false;
        }
    }

    function readVersionsMap() {
        const raw = origGetItem.call(localStorage, META_VERSIONS_KEY);
        const parsed = safeJsonParse(raw);
        return (parsed && typeof parsed === 'object') ? parsed : {};
    }

    function writeVersionsMap(mapObj) {
        origSetItem.call(localStorage, META_VERSIONS_KEY, JSON.stringify(mapObj));
    }

    function readOfflineQueue() {
        const raw = origGetItem.call(localStorage, META_QUEUE_KEY);
        const parsed = safeJsonParse(raw);
        return Array.isArray(parsed) ? parsed : [];
    }

    function writeOfflineQueue(arr) {
        const uniq = Array.from(new Set(arr.filter(Boolean)));
        origSetItem.call(localStorage, META_QUEUE_KEY, JSON.stringify(uniq));
    }

    function enqueueOfflineKey(key) {
        const q = readOfflineQueue();
        if (!q.includes(key)) {
            q.push(key);
            writeOfflineQueue(q);
        }
    }

    function dequeueOfflineKey(key) {
        const q = readOfflineQueue();
        if (q.includes(key)) {
            writeOfflineQueue(q.filter(k => k !== key));
        }
    }

    function getCurrentActorLabel() {
        try {
            const rawSess = origGetItem.call(localStorage, 'edusmart_session');
            const s = safeJsonParse(rawSess);
            if (s && s.nama) return `${s.nama} (${s.role || 'user'})`;
        } catch (e) {}
        return 'Pengguna Portal';
    }

    function isUserTypingOrInModal() {
        const active = document.activeElement;
        if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT')) {
            return true;
        }
        if (document.querySelector('.modal-backdrop, .is-editing-card')) return true;
        return false;
    }

    function writeLocalSilently(key, valueObj) {
        suppressHook = true;
        try {
            const serialized = typeof valueObj === 'string' ? valueObj : JSON.stringify(valueObj);
            origSetItem.call(localStorage, key, serialized);
        } finally {
            suppressHook = false;
        }
    }

    // =========================================================
    // 2. MESIN 3-WAY SMART AUTO-MERGE (ANTI-TIMPA KONKURENSI)
    // =========================================================
    function isPlainObject(v) {
        return v !== null && typeof v === 'object' && !Array.isArray(v);
    }

    function isIdArray(arr) {
        if (!Array.isArray(arr) || arr.length === 0) return false;
        return arr.every(item => isPlainObject(item) && (item.id !== undefined && item.id !== null && item.id !== ''));
    }

    function getTimestampScore(obj) {
        if (!isPlainObject(obj)) return 0;
        const ts = obj.updatedAt || obj.timestamp || obj.createdAt || obj.submittedAt || '';
        const ms = Date.parse(ts);
        return isFinite(ms) ? ms : 0;
    }

    function mergeIdArrays3Way(baseArr, serverArr, localArr) {
        const baseMap = new Map((Array.isArray(baseArr) ? baseArr : []).filter(x => x?.id).map(x => [String(x.id), x]));
        const serverMap = new Map((Array.isArray(serverArr) ? serverArr : []).filter(x => x?.id).map(x => [String(x.id), x]));
        const localMap = new Map((Array.isArray(localArr) ? localArr : []).filter(x => x?.id).map(x => [String(x.id), x]));

        const orderedIds = [];
        const addId = (id) => { if (!orderedIds.includes(id)) orderedIds.push(id); };
        localMap.forEach((_, id) => addId(id));
        serverMap.forEach((_, id) => addId(id));

        const result = [];
        for (const id of orderedIds) {
            const b = baseMap.get(id);
            const s = serverMap.get(id);
            const l = localMap.get(id);

            if (l && !s) {
                if (!b || !deepEqual(b, l)) result.push(deepClone(l));
                continue;
            }
            if (s && !l) {
                if (!b || !deepEqual(b, s)) result.push(deepClone(s));
                continue;
            }
            if (s && l) {
                if (deepEqual(s, l)) {
                    result.push(deepClone(l));
                } else if (b && deepEqual(b, l)) {
                    result.push(deepClone(s));
                } else if (b && deepEqual(b, s)) {
                    result.push(deepClone(l));
                } else {
                    result.push(smartMerge3Way(b, s, l));
                }
            }
        }
        return result;
    }

    function smartMerge3Way(baseVal, serverVal, localVal) {
        if (deepEqual(serverVal, localVal)) return deepClone(localVal);
        if (baseVal !== undefined && deepEqual(baseVal, localVal)) return deepClone(serverVal);
        if (baseVal !== undefined && deepEqual(baseVal, serverVal)) return deepClone(localVal);

        if (Array.isArray(serverVal) && Array.isArray(localVal)) {
            if (isIdArray(serverVal) || isIdArray(localVal)) {
                return mergeIdArrays3Way(baseVal, serverVal, localVal);
            }
            return Array.from(new Set([...serverVal, ...localVal]));
        }

        if (isPlainObject(serverVal) && isPlainObject(localVal)) {
            const baseObj = isPlainObject(baseVal) ? baseVal : {};
            const allKeys = new Set([...Object.keys(serverVal), ...Object.keys(localVal)]);
            const out = {};

            for (const k of allKeys) {
                const inB = Object.prototype.hasOwnProperty.call(baseObj, k);
                const inS = Object.prototype.hasOwnProperty.call(serverVal, k);
                const inL = Object.prototype.hasOwnProperty.call(localVal, k);

                if (inL && !inS) {
                    if (!inB || !deepEqual(baseObj[k], localVal[k])) out[k] = deepClone(localVal[k]);
                } else if (inS && !inL) {
                    if (!inB || !deepEqual(baseObj[k], serverVal[k])) out[k] = deepClone(serverVal[k]);
                } else if (inS && inL) {
                    out[k] = smartMerge3Way(inB ? baseObj[k] : undefined, serverVal[k], localVal[k]);
                }
            }

            if (getTimestampScore(serverVal) > getTimestampScore(localVal) && serverVal.updatedAt) {
                out.updatedAt = serverVal.updatedAt;
            }
            return out;
        }

        return deepClone(localVal);
    }

    // =========================================================
    // 3. PUSH ATOMIK (OCC + AUTO-RETRY MERGE) & PULL HYDRATION
    // =========================================================
    async function pushKeyToCloud(key, forceOverwrite = false) {
        const client = typeof window.getPortalSupabaseClient === 'function' ? window.getPortalSupabaseClient() : null;
        if (!client) {
            setCloudBadge('unconfigured', 'Supabase belum dikonfigurasi');
            return { ok: false, reason: 'unconfigured' };
        }

        if (!navigator.onLine) {
            enqueueOfflineKey(key);
            setCloudBadge('offline', `${readOfflineQueue().length} perubahan menunggu internet`);
            return { ok: false, reason: 'offline' };
        }

        if (inFlightKeys.has(key)) return { ok: false, reason: 'busy' };
        inFlightKeys.add(key);
        setCloudBadge('syncing', 'Menyimpan ke cloud...');

        try {
            const rawLocal = origGetItem.call(localStorage, key);
            if (rawLocal === null) {
                dequeueOfflineKey(key);
                return { ok: true };
            }

            let localVal = safeJsonParse(rawLocal);
            const versions = readVersionsMap();
            let expectedVersion = forceOverwrite ? -1 : (Number(versions[key]) || 0);
            const actor = getCurrentActorLabel();

            for (let attempt = 1; attempt <= 3; attempt++) {
                const { data, error } = await client.rpc('portal_atomic_upsert_kv', {
                    p_key: key,
                    p_payload: localVal,
                    p_expected_version: expectedVersion,
                    p_actor: actor
                });

                if (error) throw error;

                if (data && data.status === 'ok') {
                    versions[key] = Number(data.version) || 1;
                    writeVersionsMap(versions);
                    sessionBaselines.set(key, deepClone(localVal));
                    dequeueOfflineKey(key);

                    const rem = readOfflineQueue().length;
                    setCloudBadge(rem > 0 ? 'syncing' : 'synced', rem > 0 ? `${rem} antrean tersisa` : 'Cloud Tersinkron');
                    return { ok: true, version: versions[key] };
                }

                if (data && data.status === 'conflict') {
                    const serverVal = data.payload;
                    const serverVersion = Number(data.version) || 1;
                    const baseVal = sessionBaselines.get(key);
                    const mergedVal = smartMerge3Way(baseVal, serverVal, localVal);

                    writeLocalSilently(key, mergedVal);
                    localVal = mergedVal;
                    expectedVersion = serverVersion;

                    if (attempt === 1 && typeof showToast === 'function') {
                        showToast(`🔄 Data digabungkan otomatis dengan pembaruan dari ${data.updated_by || 'pengguna lain'} (tanpa menimpa).`, 'info');
                    }
                    continue;
                }

                break;
            }

            enqueueOfflineKey(key);
            setCloudBadge('error', 'Gagal menyelesaikan konflik versi');
            return { ok: false, reason: 'conflict_retry_exceeded' };
        } catch (err) {
            console.error('[Cloud Sync Push]', key, err);
            enqueueOfflineKey(key);
            setCloudBadge(navigator.onLine ? 'error' : 'offline', navigator.onLine ? 'Kendala koneksi Supabase' : 'Offline — tersimpan di antrean');
            return { ok: false, error: err };
        } finally {
            inFlightKeys.delete(key);
        }
    }

    function schedulePushKey(key) {
        if (!isSyncableKey(key)) return;
        const client = typeof window.getPortalSupabaseClient === 'function' ? window.getPortalSupabaseClient() : null;
        if (!client) return;

        if (debounceTimers.has(key)) clearTimeout(debounceTimers.get(key));
        const t = setTimeout(() => {
            debounceTimers.delete(key);
            pushKeyToCloud(key, false);
        }, 650);
        debounceTimers.set(key, t);
    }

    async function flushOfflineQueue() {
        const q = readOfflineQueue();
        if (q.length === 0) return;
        for (const k of q) {
            await pushKeyToCloud(k, false);
        }
    }

    function listLocalSyncableKeys() {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (isSyncableKey(k)) keys.push(k);
        }
        return keys;
    }

    async function hydrateFromCloud(silent = false) {
        const client = typeof window.getPortalSupabaseClient === 'function' ? window.getPortalSupabaseClient() : null;
        if (!client) {
            setCloudBadge('unconfigured', 'Isi URL & Key di js/cloud-config.js');
            return { ok: false, reason: 'unconfigured' };
        }

        if (!navigator.onLine) {
            setCloudBadge('offline', 'Mode Offline (data lokal aktif)');
            return { ok: false, reason: 'offline' };
        }

        const tableName = window.PORTAL_CLOUD_CONFIG?.tableName || 'portal_kv_store';
        setCloudBadge('syncing', 'Memuat data dari cloud...');

        try {
            const { data: rows, error } = await client
                .from(tableName)
                .select('key, payload, version, updated_by, updated_at');

            if (error) throw error;

            const cloudRows = Array.isArray(rows) ? rows : [];
            const localKeys = listLocalSyncableKeys();

            if (cloudRows.length === 0 && localKeys.length > 0) {
                setCloudBadge('empty_cloud', `Cloud kosong • ${localKeys.length} data lokal siap diunggah`);
                return { ok: true, count: 0, needsMigration: true };
            }

            const versions = readVersionsMap();
            const queuedSet = new Set(readOfflineQueue());
            let updatedLocalCount = 0;

            for (const row of cloudRows) {
                if (!isSyncableKey(row.key)) continue;
                const localRaw = origGetItem.call(localStorage, row.key);
                const localVal = safeJsonParse(localRaw);
                const serverVal = row.payload;
                const serverVer = Number(row.version) || 1;
                const knownVer = Number(versions[row.key]) || 0;

                if (queuedSet.has(row.key) && localRaw !== null) {
                    const merged = smartMerge3Way(sessionBaselines.get(row.key), serverVal, localVal);
                    writeLocalSilently(row.key, merged);
                    versions[row.key] = serverVer;
                    sessionBaselines.set(row.key, deepClone(serverVal));
                    updatedLocalCount++;
                } else if (localRaw === null || serverVer > knownVer || !deepEqual(localVal, serverVal)) {
                    writeLocalSilently(row.key, serverVal);
                    versions[row.key] = serverVer;
                    sessionBaselines.set(row.key, deepClone(serverVal));
                    updatedLocalCount++;
                } else {
                    versions[row.key] = serverVer;
                    sessionBaselines.set(row.key, deepClone(serverVal));
                }
            }

            writeVersionsMap(versions);

            if (queuedSet.size > 0) {
                await flushOfflineQueue();
            }

            setCloudBadge('synced', `Cloud Tersinkron (${cloudRows.length} data)`);

            if (updatedLocalCount > 0 && !isUserTypingOrInModal()) {
                if (typeof window.handleRouteChange === 'function') {
                    window.handleRouteChange();
                }
            }

            if (!silent && updatedLocalCount > 0 && typeof showToast === 'function') {
                showToast(`☁️ ${updatedLocalCount} data terbaru berhasil disinkronkan dari Supabase Cloud.`, 'success');
            }
            return { ok: true, count: cloudRows.length, updatedLocalCount };
        } catch (err) {
            console.error('[Cloud Sync Hydrate]', err);
            setCloudBadge('error', 'Gagal terhubung ke Supabase');
            return { ok: false, error: err };
        }
    }

    async function pushAllLocalToCloud(forceMode = false) {
        const client = typeof window.getPortalSupabaseClient === 'function' ? window.getPortalSupabaseClient() : null;
        if (!client) {
            if (typeof showToast === 'function') showToast('Konfigurasi Supabase belum diisi.', 'warning');
            return;
        }

        const keys = listLocalSyncableKeys();
        if (keys.length === 0) {
            if (typeof showToast === 'function') showToast('Tidak ada data lokal untuk diunggah.', 'info');
            return;
        }

        if (!confirm(`Unggah ${keys.length} paket data dari perangkat ini ke Supabase Cloud?`)) return;

        setCloudBadge('syncing', `Mengunggah ${keys.length} data ke cloud...`);
        let okCount = 0;
        for (const k of keys) {
            const res = await pushKeyToCloud(k, forceMode);
            if (res.ok) okCount++;
        }

        setCloudBadge('synced', `Cloud Tersinkron (${okCount} data diunggah)`);
        if (typeof showToast === 'function') {
            showToast(`☁️ Berhasil mengunggah ${okCount}/${keys.length} paket data ke Supabase Cloud!`, 'success');
        }
    }

    // =========================================================
    // 4. INTERCEPT STORAGE OTOMATIS
    // =========================================================
    Storage.prototype.setItem = function (key, value) {
        if (this === window.localStorage && !suppressHook && isSyncableKey(key)) {
            if (!sessionBaselines.has(key)) {
                const prevRaw = origGetItem.call(localStorage, key);
                if (prevRaw !== null) {
                    sessionBaselines.set(key, deepClone(safeJsonParse(prevRaw)));
                }
            }
            origSetItem.call(this, key, value);
            schedulePushKey(key);
            return;
        }
        origSetItem.call(this, key, value);
    };

    Storage.prototype.removeItem = function (key) {
        origRemoveItem.call(this, key);
        if (this === window.localStorage && !suppressHook && isSyncableKey(key)) {
            sessionBaselines.delete(key);
        }
    };

    // =========================================================
    // 5. LENCANA STATUS CLOUD DI POJOK KANAN BAWAH
    // =========================================================
    function setCloudBadge(status, detail = '') {
        cloudStatus = status;
        cloudDetailText = detail;
        renderCloudStatusPill();
    }

    function renderCloudStatusPill() {
        let el = document.getElementById('portal-cloud70-pill');
        if (!el) {
            if (!document.body) return;
            el = document.createElement('div');
            el.id = 'portal-cloud70-pill';
            el.className = 'cloud70-status-pill no-print';
            document.body.appendChild(el);
        }

        const metaMap = {
            init:         { ico: '☁️', text: 'Menghubungkan Cloud...', cls: 'is-sync' },
            unconfigured: { ico: '⚙️', text: 'Cloud Belum Diatur',      cls: 'is-warn' },
            syncing:      { ico: '🔄', text: 'Menyinkronkan...',        cls: 'is-sync' },
            synced:       { ico: '🟢', text: 'Cloud Aktif',             cls: 'is-ok' },
            empty_cloud:  { ico: '⬆️', text: 'Unggah Data ke Cloud',    cls: 'is-mig' },
            offline:      { ico: '🟡', text: 'Mode Offline',            cls: 'is-warn' },
            error:        { ico: '🔴', text: 'Gangguan Cloud',          cls: 'is-err' }
        };
        const m = metaMap[cloudStatus] || metaMap.init;

        el.className = `cloud70-status-pill no-print ${m.cls}`;
        el.title = cloudDetailText || m.text;
        el.innerHTML = `
            <span>${m.ico} <strong>${m.text}</strong></span>
            ${cloudStatus === 'empty_cloud'
                ? `<button type="button" class="cloud70-mini-act" onclick="PortalCloudDB.pushAllLocalToCloud(true)">Migrasi Sekarang</button>`
                : (cloudStatus !== 'unconfigured'
                    ? `<button type="button" class="cloud70-mini-act" title="Sinkronkan Sekarang" onclick="PortalCloudDB.syncNow()">↻</button>`
                    : '')}
        `;
    }

    window.PortalCloudDB = {
        hydrateFromCloud,
        pushKeyToCloud,
        pushAllLocalToCloud,
        flushOfflineQueue,
        syncNow: async () => {
            await flushOfflineQueue();
            await hydrateFromCloud(false);
        },
        getStatus: () => ({ status: cloudStatus, detail: cloudDetailText })
    };

    window.addEventListener('online', () => {
        if (typeof showToast === 'function') showToast('🌐 Koneksi internet kembali aktif — menyinkronkan antrean cloud...', 'info');
        flushOfflineQueue().then(() => hydrateFromCloud(true));
    });

    window.addEventListener('offline', () => {
        setCloudBadge('offline', 'Offline — perubahan disimpan sementara di perangkat');
    });

    window.addEventListener('DOMContentLoaded', () => {
        renderCloudStatusPill();
        setTimeout(() => hydrateFromCloud(true), 120);
    });
})();