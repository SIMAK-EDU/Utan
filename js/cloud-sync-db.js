/* =========================================================
   TAHAP 72: MESIN CLOUD UNIVERSAL + REALTIME + ADMIN-ONLY GUARD
   - UNIVERSAL KEY SYNC (SEKOLAH/NPSN, USER, KELAS & 13 MODUL)
   - BOOT-LOCK ANTI-TIMPA DATA KOSONG DARI PERANGKAT BARU
   - SUPABASE REALTIME + AUTO-SYNC SAAT PINDAH TAB (WA -> WEB)
   - OCC + 3-WAY SMART AUTO-MERGE + FORM-SAFE BANNER
   - LENCANA CLOUD INTERAKTIF KHUSUS ADMIN (NON-ADMIN PASIF)
   ========================================================= */

(function () {
    const META_VERSIONS_KEY = 'portal_cloud_versions_v1';
    const META_QUEUE_KEY = 'portal_cloud_queue_v1';

    // Pola kunci KHUSUS LOKAL (tidak pernah disinkronkan antar perangkat)
    const LOCAL_ONLY_EXACT = new Set([
        'session',
        'edusmart_session',
        'currentUser',
        'loggedInUser',
        'activeSession',
        'auth',
        'theme',
        'darkMode',
        META_VERSIONS_KEY,
        META_QUEUE_KEY
    ]);

    const LOCAL_ONLY_REGEX = /^(portal_cloud_|portal_vault_|sb-|supabase\.|firebase:|ally-|loglevel|debug|__)|(_session$|session_|monitor_mode|monitor_session|rp65_auth_|keu60_auth_|ld67_setor_auth_|auth_token|oauth)/i;

    // Kunci prioritas tinggi (Sekolah, NPSN, Akun User, Kelas) -> kirim cepat 150ms
    const CRITICAL_KEY_REGEX = /(school|sekolah|npsn|user|akun|account|guru|kepsek|class|kelas|siswa)/i;

    const origSetItem = Storage.prototype.setItem;
    const origGetItem = Storage.prototype.getItem;
    const origRemoveItem = Storage.prototype.removeItem;

    const sessionBaselines = new Map();
    const debounceTimers = new Map();
    const inFlightKeys = new Set();

    let suppressHook = false;
    let initialHydrationDone = false;
    let realtimeChannel = null;
    let cloudStatus = 'init'; // 'unconfigured' | 'syncing' | 'synced' | 'offline' | 'error' | 'empty_cloud'
    let cloudDetailText = '';
    let lastHydrateAt = 0;

    // =========================================================
    // 1. HELPER ROLE ADMIN, FILTER KUNCI UNIVERSAL & PARSER
    // =========================================================
    function safeJsonParse(raw) {
        if (raw === null || raw === undefined) return null;
        try {
            return JSON.parse(raw);
        } catch (e) {
            return raw;
        }
    }

    function readActiveSessionSafe() {
        try {
            if (typeof getSesiAktifAdminSafe === 'function') {
                const s = getSesiAktifAdminSafe();
                if (s && s.role) return s;
            }
        } catch (e) {}

        for (const k of ['edusmart_session', 'session', 'currentUser']) {
            const raw = origGetItem.call(localStorage, k);
            const obj = safeJsonParse(raw);
            if (obj && typeof obj === 'object' && obj.role) return obj;
        }
        return null;
    }

    function isAdminSession() {
        const s = readActiveSessionSafe();
        const role = String(s?.role || '').toLowerCase();
        if (role !== 'admin') return false;

        // Pastikan sedang tidak berada di halaman login publik
        const path = (window.location.hash.replace(/^#/, '').split('?')[0] || '/').toLowerCase();
        if (path === '/' || path === '/login' || path === '/masuk') return false;
        return true;
    }

    function isSyncableKey(key) {
        if (!key || typeof key !== 'string') return false;
        if (LOCAL_ONLY_EXACT.has(key)) return false;
        if (LOCAL_ONLY_REGEX.test(key)) return false;
        return true;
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
        const s = readActiveSessionSafe();
        if (s && s.nama) return `${s.nama} (${s.role || 'user'})`;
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

    function listLocalSyncableKeys() {
        const keys = [];
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (isSyncableKey(k)) keys.push(k);
        }
        return keys.sort();
    }

    function refreshAppScreenSafely() {
        try {
            if (typeof initTenantAndMapelCore === 'function') initTenantAndMapelCore();
        } catch (e) {}
        try {
            if (typeof window.handleRouteChange === 'function') window.handleRouteChange();
        } catch (e) {}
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
    // 3. PUSH ATOMIK (OCC + AUTO-MERGE) & PULL HYDRATION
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
        // BOOT-LOCK: Jangan dorong data seed kosong sebelum pull awal dari cloud tuntas!
        if (!initialHydrationDone) return;

        const client = typeof window.getPortalSupabaseClient === 'function' ? window.getPortalSupabaseClient() : null;
        if (!client) return;

        if (debounceTimers.has(key)) clearTimeout(debounceTimers.get(key));
        const delayMs = CRITICAL_KEY_REGEX.test(key) ? 150 : 500;
        const t = setTimeout(() => {
            debounceTimers.delete(key);
            pushKeyToCloud(key, false);
        }, delayMs);
        debounceTimers.set(key, t);
    }

    async function flushOfflineQueue() {
        const q = readOfflineQueue();
        if (q.length === 0) return;
        for (const k of q) {
            await pushKeyToCloud(k, false);
        }
    }

    async function hydrateFromCloud(silent = false) {
        const client = typeof window.getPortalSupabaseClient === 'function' ? window.getPortalSupabaseClient() : null;
        if (!client) {
            initialHydrationDone = true;
            setCloudBadge('unconfigured', 'Konfigurasi Supabase belum aktif');
            return { ok: false, reason: 'unconfigured' };
        }

        if (!navigator.onLine) {
            initialHydrationDone = true;
            setCloudBadge('offline', 'Mode Offline (data lokal aktif)');
            return { ok: false, reason: 'offline' };
        }

        const tableName = window.PORTAL_CLOUD_CONFIG?.tableName || 'portal_kv_store';
        setCloudBadge('syncing', 'Menyinkronkan data dari cloud...');

        try {
            const { data: rows, error } = await client
                .from(tableName)
                .select('key, payload, version, updated_by, updated_at');

            if (error) throw error;

            const cloudRows = Array.isArray(rows) ? rows : [];
            const localKeys = listLocalSyncableKeys();
            lastHydrateAt = Date.now();

            // Jika cloud masih benar-benar kosong & di laptop Admin ada data -> siapkan migrasi (khusus Admin)
            if (cloudRows.length === 0 && localKeys.length > 0) {
                initialHydrationDone = true;
                setCloudBadge('empty_cloud', `Cloud kosong • ${localKeys.length} data lokal siap diunggah Admin`);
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
            initialHydrationDone = true;

            if (queuedSet.size > 0) {
                await flushOfflineQueue();
            }

            setCloudBadge('synced', `Cloud Tersinkron (${cloudRows.length} paket data)`);

            if (updatedLocalCount > 0) {
                if (!isUserTypingOrInModal()) {
                    refreshAppScreenSafely();
                } else {
                    showFormSafeUpdateBanner('Perubahan terbaru dari cloud sudah diterima di latar belakang.');
                }
            }

            if (!silent && updatedLocalCount > 0 && typeof showToast === 'function') {
                showToast(`☁️ ${updatedLocalCount} data terbaru berhasil disinkronkan dari Cloud.`, 'success');
            }

            return { ok: true, count: cloudRows.length, updatedLocalCount };
        } catch (err) {
            console.error('[Cloud Sync Hydrate]', err);
            initialHydrationDone = true;
            setCloudBadge('error', 'Gagal terhubung ke Supabase');
            return { ok: false, error: err };
        }
    }

    // =========================================================
    // 4. SUPABASE REALTIME (UPDATE OTOMATIS LINTAS PERANGKAT < 1 DETIK)
    // =========================================================
    function startRealtimeSubscription() {
        const client = typeof window.getPortalSupabaseClient === 'function' ? window.getPortalSupabaseClient() : null;
        if (!client || realtimeChannel) return;

        const tableName = window.PORTAL_CLOUD_CONFIG?.tableName || 'portal_kv_store';

        try {
            realtimeChannel = client
                .channel('portal-kv-realtime-v2')
                .on(
                    'postgres_changes',
                    { event: '*', schema: 'public', table: tableName },
                    (payload) => handleRealtimeRowChange(payload)
                )
                .subscribe();
        } catch (err) {
            console.warn('[Cloud Realtime]', err);
        }
    }

    function handleRealtimeRowChange(change) {
        const row = change?.new;
        if (!row || !row.key || !isSyncableKey(row.key)) return;

        const versions = readVersionsMap();
        const knownVer = Number(versions[row.key]) || 0;
        const incomingVer = Number(row.version) || 1;

        // Abaikan echo dari penyimpanan perangkat ini sendiri
        if (incomingVer <= knownVer) return;

        const localRaw = origGetItem.call(localStorage, row.key);
        const localVal = safeJsonParse(localRaw);
        const serverVal = row.payload;

        if (deepEqual(localVal, serverVal)) {
            versions[row.key] = incomingVer;
            writeVersionsMap(versions);
            sessionBaselines.set(row.key, deepClone(serverVal));
            return;
        }

        // Jika key sedang dalam antrean ketikan lokal, gabungkan 3-way agar tidak menimpa
        const hasPendingLocal = debounceTimers.has(row.key) || readOfflineQueue().includes(row.key);
        const finalVal = (hasPendingLocal && localRaw !== null)
            ? smartMerge3Way(sessionBaselines.get(row.key), serverVal, localVal)
            : serverVal;

        writeLocalSilently(row.key, finalVal);
        versions[row.key] = incomingVer;
        writeVersionsMap(versions);
        sessionBaselines.set(row.key, deepClone(serverVal));

        if (!isUserTypingOrInModal()) {
            refreshAppScreenSafely();
        } else {
            const who = row.updated_by ? ` dari ${row.updated_by}` : '';
            showFormSafeUpdateBanner(`Pembaruan baru${who} diterima — ketikan Anda tetap aman.`);
        }
    }

    function showFormSafeUpdateBanner(msg) {
        let box = document.getElementById('cloud72-formsafe-banner');
        if (!box) {
            box = document.createElement('div');
            box.id = 'cloud72-formsafe-banner';
            box.className = 'cloud72-formsafe-banner no-print';
            document.body.appendChild(box);
        }
        box.innerHTML = `
            <span>🔄 ${String(msg || 'Pembaruan data diterima.')}</span>
            <button type="button" class="cloud70-mini-act" onclick="PortalCloudDB.applyPendingRefresh()">Segarkan</button>
            <button type="button" class="cloud72-x-btn" onclick="document.getElementById('cloud72-formsafe-banner')?.remove()">✕</button>
        `;
    }

    // Migrasi 1-Klik (KHUSUS ADMIN)
    async function pushAllLocalToCloud(forceMode = false) {
        if (!isAdminSession()) {
            if (typeof showToast === 'function') showToast('🔒 Pengaturan migrasi cloud hanya dapat diakses oleh Admin.', 'warning');
            return;
        }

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

        if (!confirm(`Unggah seluruh ${keys.length} paket data dari perangkat Admin ini ke Supabase Cloud?`)) return;

        setCloudBadge('syncing', `Mengunggah ${keys.length} paket data...`);
        let okCount = 0;
        for (const k of keys) {
            const res = await pushKeyToCloud(k, forceMode);
            if (res.ok) okCount++;
        }

        setCloudBadge('synced', `Cloud Tersinkron (${okCount} paket data)`);
        if (typeof showToast === 'function') {
            showToast(`☁️ Berhasil menyinkronkan ${okCount}/${keys.length} paket data (termasuk sekolah & akun) ke Supabase Cloud!`, 'success');
        }
    }

    // =========================================================
    // 5. INTERCEPT STORAGE OTOMATIS (SEMUA KUNCI DATA)
    // =========================================================
    Storage.prototype.setItem = function (key, value) {
        if (this === window.localStorage && !suppressHook && isSyncableKey(key)) {
            if (initialHydrationDone && !sessionBaselines.has(key)) {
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
    // 6. LENCANA STATUS CLOUD (ADMIN INTERAKTIF, NON-ADMIN PASIF TOTAL)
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

        const adminMode = isAdminSession();

        const metaMap = {
            init:         { ico: '☁️', text: 'Menghubungkan...',       cls: 'is-sync' },
            unconfigured: { ico: '⚙️', text: 'Cloud Belum Diatur',      cls: 'is-warn' },
            syncing:      { ico: '🔄', text: 'Menyinkronkan...',        cls: 'is-sync' },
            synced:       { ico: '🟢', text: 'Cloud Aktif',             cls: 'is-ok' },
            empty_cloud:  { ico: '⬆️', text: adminMode ? 'Unggah Data ke Cloud' : 'Cloud Siap', cls: adminMode ? 'is-mig' : 'is-ok' },
            offline:      { ico: '🟡', text: 'Mode Offline',            cls: 'is-warn' },
            error:        { ico: '🔴', text: 'Gangguan Cloud',          cls: 'is-err' }
        };
        const m = metaMap[cloudStatus] || metaMap.init;

        // NON-ADMIN (Guru, Kepsek, Siswa, Login): PASIF TOTAL, TIDAK BISA DIKLIK
        if (!adminMode) {
            el.className = `cloud70-status-pill cloud72-passive no-print ${m.cls}`;
            el.removeAttribute('title');
            el.innerHTML = `<span>${m.ico} <strong>${m.text}</strong></span>`;
            return;
        }

        // ADMIN: INTERAKTIF PENUH (BISA KLIK HUB, REFRESH, DAN MIGRASI)
        el.className = `cloud70-status-pill cloud72-admin-interactive no-print ${m.cls}`;
        el.title = (cloudDetailText || m.text) + ' (Klik untuk membuka Pusat Cloud Admin)';
        el.innerHTML = `
            <span>${m.ico} <strong>${m.text}</strong></span>
            ${cloudStatus === 'empty_cloud'
                ? `<button type="button" class="cloud70-mini-act" onclick="PortalCloudDB.pushAllLocalToCloud(true)">Migrasi Sekarang</button>`
                : (cloudStatus !== 'unconfigured'
                    ? `<button type="button" class="cloud70-mini-act" title="Sinkronkan Sekarang" onclick="PortalCloudDB.syncNow()">↻</button>`
                    : '')}
        `;
    }

    // =========================================================
    // 7. API PUBLIK & TRIGGER SINKRONISASI CERDAS
    // =========================================================
    window.PortalCloudDB = {
        hydrateFromCloud,
        pushKeyToCloud,
        pushAllLocalToCloud,
        flushOfflineQueue,
        isAdminSession,
        listLocalSyncableKeys,
        renderCloudStatusPill,
        applyPendingRefresh: () => {
            document.getElementById('cloud72-formsafe-banner')?.remove();
            refreshAppScreenSafely();
        },
        syncNow: async () => {
            if (!isAdminSession()) return;
            await flushOfflineQueue();
            await hydrateFromCloud(false);
        },
        getStatus: () => ({ status: cloudStatus, detail: cloudDetailText })
    };

    window.addEventListener('online', () => {
        flushOfflineQueue().then(() => hydrateFromCloud(true));
    });

    window.addEventListener('offline', () => {
        setCloudBadge('offline', 'Offline — perubahan disimpan sementara di perangkat');
    });

    // Otomatis tarik data terbaru setiap kali guru kembali ke tab (misal habis lihat WA)
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine && Date.now() - lastHydrateAt > 5000) {
            hydrateFromCloud(true);
        }
    });

    // Pastikan perubahan terakhir langsung terkirim jika tab hendak ditutup
    window.addEventListener('pagehide', () => {
        debounceTimers.forEach((timerId, key) => {
            clearTimeout(timerId);
            debounceTimers.delete(key);
            pushKeyToCloud(key, false);
        });
    });

    // Perbarui status Admin/Non-Admin pada lencana tiap kali rute berpindah (Login <-> Admin <-> Guru)
    window.addEventListener('hashchange', () => {
        setTimeout(renderCloudStatusPill, 60);
        const path = (window.location.hash.replace(/^#/, '').split('?')[0] || '/').toLowerCase();
        if ((path === '/' || path === '/login' || path.includes('daftar')) && Date.now() - lastHydrateAt > 4000) {
            hydrateFromCloud(true);
        }
    });

    window.addEventListener('DOMContentLoaded', () => {
        renderCloudStatusPill();
        hydrateFromCloud(true).then(() => {
            startRealtimeSubscription();
            renderCloudStatusPill();
        });
    });

   // =========================================================
    // 8. PRE-LOGIN SYNC GUARD & AUTO-TRIM (CEGAH GAGAL LOGIN)
    // =========================================================
    function isLoginFormElement(form) {
        if (!form) return false;
        return Boolean(form.querySelector('input[type="password"]'));
    }

    function sanitizeLoginInputs(container) {
        if (!container) return;
        container.querySelectorAll('input[type="text"], input[type="email"], input[type="password"], input[type="tel"]').forEach((inp) => {
            if (typeof inp.value === 'string' && inp.value !== inp.value.trim()) {
                inp.value = inp.value.trim();
                inp.dispatchEvent(new Event('input', { bubbles: true }));
            }
        });
    }

    // Hapus spasi tidak sengaja saat pengguna selesai mengetik / paste di halaman login
    document.addEventListener('blur', (ev) => {
        const el = ev.target;
        if (!el || el.tagName !== 'INPUT') return;
        const form = el.closest('form');
        if (!isLoginFormElement(form)) return;
        if (typeof el.value === 'string' && el.value !== el.value.trim()) {
            el.value = el.value.trim();
            el.dispatchEvent(new Event('input', { bubbles: true }));
        }
    }, true);

    // Tahan submit login sejenak jika sinkronisasi data akun dari Supabase belum selesai
    document.addEventListener('submit', async (ev) => {
        const form = ev.target;
        if (!isLoginFormElement(form)) return;

        // 1. Bersihkan spasi tersembunyi hasil copy-paste WA sebelum divalidasi
        sanitizeLoginInputs(form);

        // 2. Jika sudah dipastikan sinkron barusan, lanjutkan login normal
        if (form.dataset.cloud72Ready === '1') {
            delete form.dataset.cloud72Ready;
            return;
        }

        const needsFreshSync = !initialHydrationDone || (Date.now() - lastHydrateAt > 8000);
        if (!needsFreshSync || !navigator.onLine) return;

        ev.preventDefault();
        ev.stopImmediatePropagation();

        const submitBtn = form.querySelector('button[type="submit"], input[type="submit"], button:not([type="button"])');
        const prevText = submitBtn ? submitBtn.textContent : '';
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = '⏳ Menyinkronkan akun...';
        }

        try {
            await hydrateFromCloud(true);
        } finally {
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = prevText;
            }
            form.dataset.cloud72Ready = '1';
            if (typeof form.requestSubmit === 'function') {
                form.requestSubmit(submitBtn || undefined);
            } else {
                form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
            }
        }
    }, true);
})();
