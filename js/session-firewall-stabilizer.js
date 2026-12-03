/* =========================================================
   TAHAP 94: SESSION FIREWALL (ANTI-BENTURAN AKUN) &
   ANTI-JITTER RENDER STABILIZER (js/session-firewall-stabilizer.js)
   - HARUS DIMUAT SEBELUM js/cloud-sync-db.js DI index.html!
   - NETWORK FETCH FIREWALL: BLOKIR KEY SESI PADA PUSH & PULL SUPABASE
   - ISOLASI SESI PER-TAB (sessionStorage) + GERBANG NIAT PENGGUNA
   - ANTI-JITTER: SCROLLBAR GUTTER, MIN-HEIGHT & SCROLL LOCK
   - INTERACTION FREEZE: TAHAN RE-RENDER SAAT GURU MENGETIK / BUKA MODAL
   - DATA-DIFF FILTER: ABAIKAN REFRESH LATAR BELAKANG JIKA DATA SAMA
   - DIAGNOSTIK 1-BARIS DI CONSOLE: sf94Inspect()
   ========================================================= */

(function initSessionFirewallAndStabilizerTahap94() {
    if (window._sf94Initialized) return;
    window._sf94Initialized = true;

    const TAB_SESS_PREFIX = 'sf94_tab_sess::';
    const LEGACY_LEAKED_KEY = 'edusmart_siswa_direct_v1';
    const DIRECT_SISWA_KEY  = 'simak_local_siswa_sess_v2';

    const EXPLICIT_SESSION_KEYS = new Set([
        'edusmart_session',
        'session',
        'portal_session',
        'currentuser',
        'edusmart_current_user',
        'edusmart_siswa_direct_v1',
        'simak_local_siswa_sess_v2',
        'admin_session',
        'edusmart_admin_session',
        'guru_session',
        'siswa_session',
        'kepsek_session',
        'auth_session',
        'active_session',
        'logged_in_user'
    ]);

    const state = {
        authIntentUntil: 0,
        lastUserClickAt: 0,
        lastHashChangeAt: 0,
        blockedPushCount: 0,
        blockedPullCount: 0,
        blockedBgSessionWrites: 0,
        skippedIdenticalRenders: 0,
        deferredRenders: 0,
        pendingRefresh: false,
        lastRenderedRoute: '',
        lastRenderedDataSig: '',
        routeStabilizerInstalled: false,
        lastMinHeightTimer: 0
    };
    window._sf94State = state;

    // Simpan referensi native sebelum dibungkus
    const nativeGetItem    = Storage.prototype.getItem;
    const nativeSetItem    = Storage.prototype.setItem;
    const nativeRemoveItem = Storage.prototype.removeItem;
    const nativeFetch      = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;

    // =========================================================
    // 1. DETEKTOR KEY SESI & PENANDA NIAT PENGGUNA (AUTH INTENT)
    // =========================================================
    function isSessionStorageKey(key) {
        const low = String(key || '').trim().toLowerCase();
        if (!low) return false;
        if (low.startsWith('sb-') || low.startsWith(TAB_SESS_PREFIX.toLowerCase())) return false;
        if (EXPLICIT_SESSION_KEYS.has(low)) return true;
        if (low.endsWith('_session') || low.startsWith('session_') || low.includes('siswa_direct')) return true;
        return false;
    }

    function isStaffRole(r) {
        const s = String(r || '').toLowerCase().trim();
        return ['admin', 'guru', 'guru_kelas', 'guru_mapel', 'kepsek', 'kepala_sekolah', 'operator'].includes(s);
    }

    function isStudentRole(r) {
        const s = String(r || '').toLowerCase().trim();
        return s === 'siswa' || s === 'student';
    }

    function markAuthIntent(ms = 15000) {
        state.authIntentUntil = Math.max(state.authIntentUntil, Date.now() + ms);
    }

    function isAuthIntentActive() {
        const p = getHashPath().toLowerCase();
        if (p === '/siswa/magic') return true;
        return Date.now() <= state.authIntentUntil;
    }

    function getHashPath() {
        return (String(window.location.hash || '').replace(/^#/, '').split('?')[0] || '/').trim();
    }

    function isStaffWorkspaceRoute(path) {
        const p = String(path || '').toLowerCase();
        return p.startsWith('/guru') || p.startsWith('/admin') || p.startsWith('/kepsek');
    }

    function looksLikeSessionPayload(val) {
        if (!val) return false;
        if (typeof val === 'string') {
            const s = val.trim();
            if (!s.startsWith('{')) return false;
            return /"(?:role|peran|siswaId|userId|username)"\s*:/.test(s);
        }
        if (typeof val === 'object' && !Array.isArray(val)) {
            return Boolean(val.role || val.peran || val.siswaId || val.userId || val.username);
        }
        return false;
    }

    // Catat niat klik/submit pengguna secara pasif di capture phase
    function onUserInteraction(ev) {
        state.lastUserClickAt = Date.now();
        const el = ev.target?.closest?.('button, a, form, [role="button"], input[type="submit"]');
        if (!el) return;
        const txt = (el.textContent || el.value || '').toLowerCase();
        const isLoginForm = Boolean(el.closest?.('form')?.querySelector?.('input[type="password"], input[data-sl91-pwd="1"]'));
        if (
            isLoginForm ||
            /masuk|login|sign\s*in|keluar|logout|sign\s*out|ganti\s*akun|imperson|pantau|masuk\s*sebagai|kembali\s*ke\s*admin/i.test(txt)
        ) {
            markAuthIntent(16000);
        }
    }

    document.addEventListener('pointerdown', onUserInteraction, true);
    document.addEventListener('click', onUserInteraction, true);
    document.addEventListener('submit', () => {
        state.lastUserClickAt = Date.now();
        markAuthIntent(16000);
    }, true);

    // =========================================================
    // 2. ISOLASI SESI PER-TAB (sessionStorage) & GUARD localStorage
    // =========================================================
    function getTabCopy(key) {
        try {
            return nativeGetItem.call(window.sessionStorage, TAB_SESS_PREFIX + key);
        } catch (e) {
            return null;
        }
    }

    function setTabCopy(key, val) {
        try {
            if (val === null || val === undefined || val === '') {
                nativeRemoveItem.call(window.sessionStorage, TAB_SESS_PREFIX + key);
            } else {
                nativeSetItem.call(window.sessionStorage, TAB_SESS_PREFIX + key, String(val));
            }
        } catch (e) {}
    }

    function clearAllTabSessions() {
        try {
            const toDel = [];
            for (let i = 0; i < window.sessionStorage.length; i++) {
                const k = window.sessionStorage.key(i) || '';
                if (k.startsWith(TAB_SESS_PREFIX)) toDel.push(k);
            }
            toDel.forEach(k => nativeRemoveItem.call(window.sessionStorage, k));
        } catch (e) {}
    }

    function hasAnyTabSession() {
        try {
            for (let i = 0; i < window.sessionStorage.length; i++) {
                const k = window.sessionStorage.key(i) || '';
                if (k.startsWith(TAB_SESS_PREFIX)) return true;
            }
        } catch (e) {}
        return false;
    }

    // Saat awal tab dibuka (SEBELUM cloud-sync-db.js jalan):
    // 1) Hapus key bocor lama, 2) Kunci sesi lokal sah perangkat ini ke sessionStorage tab
    function bootstrapTabSessionLock() {
        try {
            const hadLeaked = nativeGetItem.call(window.localStorage, LEGACY_LEAKED_KEY) !== null;
            if (hadLeaked) {
                nativeRemoveItem.call(window.localStorage, LEGACY_LEAKED_KEY);
            }

            if (hasAnyTabSession()) return;

            const pathLow = getHashPath().toLowerCase();
            // Jangan adopsi sesi lama jika membuka halaman utama dengan URL bersih namun berasal dari kebocoran
            const candidates = [DIRECT_SISWA_KEY, 'edusmart_session', 'session', 'portal_session', 'currentUser'];
            candidates.forEach(k => {
                const raw = nativeGetItem.call(window.localStorage, k);
                if (!raw || raw[0] !== '{') return;
                try {
                    const obj = JSON.parse(raw);
                    if (!obj || typeof obj !== 'object') return;
                    const role = String(obj.role || obj.peran || '').toLowerCase().trim();
                    if (!role) return;

                    // Jika sisa sesi siswa berasal dari key bocor lama saat di #/ -> bersihkan
                    if (isStudentRole(role) && hadLeaked && (pathLow === '/' || pathLow === '')) {
                        nativeRemoveItem.call(window.localStorage, k);
                        return;
                    }
                    setTabCopy(k, raw);
                } catch (e) {}
            });
        } catch (e) {}
    }
    bootstrapTabSessionLock();

    // Bungkus Storage.prototype untuk menjaga isolasi sesi per-tab & blokir timpa latar belakang
    Storage.prototype.getItem = function (key) {
        const kStr = String(key || '');
        if (this === window.localStorage && isSessionStorageKey(kStr)) {
            if (kStr === LEGACY_LEAKED_KEY) return null;
            const tabVal = getTabCopy(kStr);
            if (tabVal !== null) return tabVal;
            // Jika tab ini sudah punya sesi terkunci untuk key sesi lain (misal Guru di edusmart_session),
            // jangan ambil key sesi siswa dari localStorage milik tab lain!
            if (hasAnyTabSession()) return null;
        }
        return nativeGetItem.call(this, key);
    };

    Storage.prototype.setItem = function (key, val) {
        const kStr = String(key || '');
        if (this === window.localStorage && isSessionStorageKey(kStr)) {
            if (kStr === LEGACY_LEAKED_KEY) {
                state.blockedBgSessionWrites++;
                return;
            }

            const strVal = String(val ?? '');
            const intentOk = isAuthIntentActive();
            const curTabVal = getTabCopy(kStr) || getTabCopy('edusmart_session') || getTabCopy(DIRECT_SISWA_KEY);

            // Jika bukan berasal dari aksi login/logout pengguna:
            // tolak jika mencoba mengganti role / userId berbeda atau menyusupkan sesi ke tab kosong!
            if (!intentOk) {
                try {
                    const nextObj = strVal.startsWith('{') ? JSON.parse(strVal) : null;
                    if (!curTabVal && nextObj && (nextObj.role || nextObj.peran)) {
                        // Ada proses latar belakang mencoba memasukkan sesi baru ke tab yang sedang logout/login
                        const curPath = getHashPath().toLowerCase();
                        if (curPath === '/' || curPath === '' || curPath.includes('login')) {
                            state.blockedBgSessionWrites++;
                            return;
                        }
                    }
                    if (curTabVal && nextObj) {
                        const curObj = JSON.parse(curTabVal);
                        const curRole = String(curObj?.role || curObj?.peran || '').toLowerCase();
                        const nxtRole = String(nextObj?.role || nextObj?.peran || '').toLowerCase();
                        const curUid  = String(curObj?.userId || curObj?.siswaId || curObj?.id || curObj?.username || '');
                        const nxtUid  = String(nextObj?.userId || nextObj?.siswaId || nextObj?.id || nextObj?.username || '');
                        if ((curRole && nxtRole && curRole !== nxtRole) || (curUid && nxtUid && curUid !== nxtUid)) {
                            state.blockedBgSessionWrites++;
                            return;
                        }
                    }
                } catch (e) {}
            }

            // Jika menulis sesi Staff -> pastikan sesi Direct Siswa di tab ini dibersihkan (dan sebaliknya)
            try {
                const parsed = strVal.startsWith('{') ? JSON.parse(strVal) : null;
                if (parsed && isStaffRole(parsed.role || parsed.peran)) {
                    setTabCopy(DIRECT_SISWA_KEY, null);
                    nativeRemoveItem.call(window.localStorage, DIRECT_SISWA_KEY);
                }
            } catch (e) {}

            // Kunci di sessionStorage tab ini + simpan ke localStorage
            setTabCopy(kStr, strVal);
            return nativeSetItem.call(this, key, val);
        }
        return nativeSetItem.call(this, key, val);
    };

    Storage.prototype.removeItem = function (key) {
        const kStr = String(key || '');
        if (this === window.localStorage && isSessionStorageKey(kStr)) {
            // Jika pengguna yang mengklik keluar / ganti akun -> bersihkan tab ini & localStorage
            if (isAuthIntentActive() || kStr === LEGACY_LEAKED_KEY) {
                setTabCopy(kStr, null);
                return nativeRemoveItem.call(this, key);
            }
            // Abaikan penghapusan sesi nyasar dari sinkronisasi latar belakang saat tab sedang aktif bekerja
            if (hasAnyTabSession()) {
                state.blockedBgSessionWrites++;
                return;
            }
        }
        return nativeRemoveItem.call(this, key);
    };

    // =========================================================
    // 3. NETWORK FETCH FIREWALL (BLOKIR KEY SESI DI SUPABASE)
    // =========================================================
    function isKvSessionRow(row) {
        if (!row || typeof row !== 'object' || Array.isArray(row)) return false;
        const keyFields = ['key', 'k', 'storage_key', 'item_key', 'name', 'id'];
        for (const f of keyFields) {
            if (typeof row[f] === 'string' && isSessionStorageKey(row[f])) {
                return true;
            }
        }
        return false;
    }

    function stripSessionDataDeep(node, depth = 0) {
        if (!node || typeof node !== 'object' || depth > 6) {
            return { changed: false, value: node };
        }

        if (Array.isArray(node)) {
            let changed = false;
            const out = [];
            for (const item of node) {
                if (isKvSessionRow(item)) {
                    changed = true;
                    continue;
                }
                const sub = stripSessionDataDeep(item, depth + 1);
                if (sub.changed) changed = true;
                out.push(sub.value);
            }
            return { changed, value: changed ? out : node };
        }

        // Single object
        let changed = false;
        const out = {};
        for (const [k, v] of Object.entries(node)) {
            if (isSessionStorageKey(k) && (EXPLICIT_SESSION_KEYS.has(k.toLowerCase()) || looksLikeSessionPayload(v))) {
                changed = true;
                continue;
            }
            // Jika properti berisi string JSON yang membungkus map key-value (misal payload/state/data)
            if (typeof v === 'string' && v.length > 20 && (v.includes('edusmart_session') || v.includes('edusmart_siswa_direct'))) {
                try {
                    const innerParsed = JSON.parse(v);
                    const innerRes = stripSessionDataDeep(innerParsed, depth + 1);
                    if (innerRes.changed) {
                        changed = true;
                        out[k] = JSON.stringify(innerRes.value);
                        continue;
                    }
                } catch (e) {}
            }
            const sub = stripSessionDataDeep(v, depth + 1);
            if (sub.changed) changed = true;
            out[k] = sub.value;
        }
        return { changed, value: changed ? out : node };
    }

    function shouldFilterSupabaseUrl(urlStr) {
        const u = String(urlStr || '').toLowerCase();
        if (!u.includes('/rest/v1/')) return false;
        // Jangan sentuh tabel khusus Tahap 92 (bukan tabel session sync)
        if (u.includes('portal_student_accounts') || u.includes('portal_cbt_submissions')) return false;
        return true;
    }

    if (nativeFetch) {
        window.fetch = async function sf94GuardedFetch(input, init) {
            const urlStr = typeof input === 'string' ? input : (input?.url || '');
            if (!shouldFilterSupabaseUrl(urlStr)) {
                return nativeFetch(input, init);
            }

            const method = String(init?.method || (input && typeof input === 'object' ? input.method : 'GET') || 'GET').toUpperCase();

            // A. FILTER PUSH (POST / PUT / PATCH): cegah key sesi naik ke Supabase
            if (['POST', 'PUT', 'PATCH'].includes(method) && init && typeof init.body === 'string' && init.body.trim()) {
                const rawBody = init.body.trim();
                if (rawBody[0] === '{' || rawBody[0] === '[') {
                    try {
                        const parsed = JSON.parse(rawBody);
                        if (isKvSessionRow(parsed)) {
                            state.blockedPushCount++;
                            return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
                        }
                        const res = stripSessionDataDeep(parsed, 0);
                        if (res.changed) {
                            state.blockedPushCount++;
                            if (Array.isArray(res.value) && res.value.length === 0) {
                                return new Response('[]', { status: 200, headers: { 'Content-Type': 'application/json' } });
                            }
                            init = { ...init, body: JSON.stringify(res.value) };
                        }
                    } catch (e) {}
                }
            }

            // Kirim request ke Supabase
            const resp = await nativeFetch(input, init);

            // B. FILTER PULL (GET): buang sisa key sesi yang terlanjur ada di Supabase sebelum dibaca browser!
            if (method === 'GET' && resp && resp.ok && resp.status !== 204 && resp.status !== 304) {
                const ct = (resp.headers.get('content-type') || '').toLowerCase();
                if (ct.includes('application/json')) {
                    try {
                        const text = await resp.text();
                        if (!text || (!text.includes('session') && !text.includes('currentUser') && !text.includes('siswa_direct'))) {
                            const h0 = new Headers(resp.headers);
                            h0.delete('content-length');
                            h0.delete('content-encoding');
                            return new Response(text, { status: resp.status, statusText: resp.statusText, headers: h0 });
                        }
                        const parsed = JSON.parse(text);
                        const cleaned = stripSessionDataDeep(parsed, 0);
                        if (cleaned.changed) state.blockedPullCount++;
                        const outText = cleaned.changed ? JSON.stringify(cleaned.value) : text;
                        const h = new Headers(resp.headers);
                        h.delete('content-length');
                        h.delete('content-encoding');
                        return new Response(outText, { status: resp.status, statusText: resp.statusText, headers: h });
                    } catch (e) {
                        return resp;
                    }
                }
            }

            return resp;
        };
    }

    // =========================================================
    // 4. ANTI-JITTER RENDER STABILIZER (LAYAR GURU BEBAS GOYANG)
    // =========================================================
    function injectAntiJitterStyles() {
        if (document.getElementById('sf94-stabilizer-css')) return;
        const style = document.createElement('style');
        style.id = 'sf94-stabilizer-css';
        style.textContent = `
            html {
                scrollbar-gutter: stable;
                overflow-y: scroll;
            }
            body {
                overflow-x: hidden;
                overflow-anchor: auto;
            }
            #app {
                overflow-anchor: auto;
            }
            #sf94-update-pill {
                position: fixed;
                right: 18px;
                bottom: 20px;
                z-index: 1300;
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 9px 14px;
                border-radius: 999px;
                background: #0f172a;
                color: #ffffff;
                border: 1.5px solid #38bdf8;
                box-shadow: 0 10px 28px rgba(15, 23, 42, 0.28);
                font-size: 0.79rem;
                font-weight: 700;
                cursor: pointer;
                transition: transform 0.14s ease, background 0.14s ease;
            }
            #sf94-update-pill:hover {
                background: #1e293b;
                transform: translateY(-2px);
            }
            #sf94-update-pill span.sf94-dot {
                width: 8px;
                height: 8px;
                border-radius: 50%;
                background: #38bdf8;
                display: inline-block;
            }
            @media print {
                #sf94-update-pill { display: none !important; }
                html { overflow-y: visible !important; }
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    // Hitung sidik jari ringan seluruh data non-sesi di localStorage untuk deteksi perubahan nyata
    function computeLocalDataSignature() {
        try {
            const parts = [];
            for (let i = 0; i < window.localStorage.length; i++) {
                const k = window.localStorage.key(i) || '';
                if (!k || isSessionStorageKey(k) || k.startsWith('gp79_') || k.startsWith('sb-')) continue;
                const v = nativeGetItem.call(window.localStorage, k) || '';
                parts.push(`${k}:${v.length}:${v.slice(-32)}`);
            }
            parts.sort();
            const raw = parts.join('|');
            let h = 2166136261 >>> 0;
            for (let i = 0; i < raw.length; i++) {
                h ^= raw.charCodeAt(i);
                h = Math.imul(h, 16777619);
            }
            return (h >>> 0).toString(36) + '_' + raw.length;
        } catch (e) {
            return String(Date.now());
        }
    }

    function isTeacherActivelyInteracting() {
        const ae = document.activeElement;
        if (ae && ae !== document.body && ae !== document.documentElement) {
            const tag = (ae.tagName || '').toUpperCase();
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ae.isContentEditable) {
                return true;
            }
        }
        // Modal terbuka di #app atau root modal modul
        const modal = document.querySelector('.modal-backdrop, .modal-box');
        if (modal) {
            const r = modal.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) return true;
        }
        return false;
    }

    function captureScrollPositions() {
        const scrollers = [];
        const nodes = document.querySelectorAll(
            '#app .rt83-matrix-scroll, #app .al82-table-scroll, #app .table-responsive, #app .ks-setor-wrap'
        );
        nodes.forEach((el, idx) => {
            if (el.scrollLeft > 0 || el.scrollTop > 0) {
                scrollers.push({ idx, left: el.scrollLeft, top: el.scrollTop });
            }
        });
        return {
            winX: window.scrollX || window.pageXOffset || 0,
            winY: window.scrollY || window.pageYOffset || 0,
            scrollers
        };
    }

    function restoreScrollPositions(snap) {
        if (!snap) return;
        const apply = () => {
            try {
                if (snap.winY > 0 || snap.winX > 0) {
                    window.scrollTo(snap.winX, snap.winY);
                }
                if (snap.scrollers && snap.scrollers.length > 0) {
                    const nodes = document.querySelectorAll(
                        '#app .rt83-matrix-scroll, #app .al82-table-scroll, #app .table-responsive, #app .ks-setor-wrap'
                    );
                    snap.scrollers.forEach(s => {
                        const el = nodes[s.idx];
                        if (el) {
                            el.scrollLeft = s.left;
                            el.scrollTop = s.top;
                        }
                    });
                }
            } catch (e) {}
        };
        requestAnimationFrame(() => {
            apply();
            setTimeout(apply, 95);
        });
    }

    function lockAppHeightBriefly() {
        const appEl = document.getElementById('app');
        if (!appEl) return;
        const h = appEl.offsetHeight;
        if (h > 200) {
            appEl.style.minHeight = h + 'px';
            if (state.lastMinHeightTimer) clearTimeout(state.lastMinHeightTimer);
            state.lastMinHeightTimer = setTimeout(() => {
                appEl.style.minHeight = '';
            }, 340);
        }
    }

    function showDeferredRefreshPill() {
        state.pendingRefresh = true;
        if (document.getElementById('sf94-update-pill')) return;
        const btn = document.createElement('button');
        btn.id = 'sf94-update-pill';
        btn.type = 'button';
        btn.className = 'no-print';
        btn.innerHTML = `<span class="sf94-dot"></span><span>Pembaruan data tersedia — Klik untuk segarkan</span>`;
        btn.onclick = () => window.sf94ApplyDeferredRefresh();
        document.body.appendChild(btn);
    }

    function removeDeferredRefreshPill() {
        state.pendingRefresh = false;
        const el = document.getElementById('sf94-update-pill');
        if (el) el.remove();
    }

    window.sf94ApplyDeferredRefresh = function () {
        removeDeferredRefreshPill();
        state.lastUserClickAt = Date.now();
        state.lastRenderedDataSig = '';
        const snap = captureScrollPositions();
        lockAppHeightBriefly();
        if (typeof window.handleRouteChange === 'function') {
            window.handleRouteChange();
        }
        restoreScrollPositions(snap);
    };

    // Bungkus handleRouteChange di lapisan paling luar agar seluruh layar Guru/Admin/Kepsek stabil
    function installOuterRouteStabilizer() {
        if (state.routeStabilizerInstalled) return;
        if (typeof window.handleRouteChange !== 'function') return;

        const origHandleRoute = window.handleRouteChange;
        window.handleRouteChange = function sf94StabilizedRouteChange(...args) {
            const curPath = getHashPath();
            const isStaff = isStaffWorkspaceRoute(curPath);
            const isSameRoute = curPath === state.lastRenderedRoute;
            const now = Date.now();
            const isUserDriven = (now - state.lastUserClickAt) < 1300 || (now - state.lastHashChangeAt) < 900;

            // Terapkan proteksi anti-goyang hanya pada pembaruan latar belakang di rute Guru/Admin/Kepsek yang sama
            if (isStaff && isSameRoute && !isUserDriven) {
                const curSig = computeLocalDataSignature();
                if (curSig === state.lastRenderedDataSig) {
                    state.skippedIdenticalRenders++;
                    return; // Data tidak berubah -> nol kedipan, nol goyang!
                }
                if (isTeacherActivelyInteracting()) {
                    state.deferredRenders++;
                    showDeferredRefreshPill();
                    return; // Guru sedang mengetik / buka modal -> tunda & tampilkan pil tenang!
                }

                // Data memang berubah & guru sedang tidak mengetik -> render mulus dengan Scroll & Height Lock
                const snap = captureScrollPositions();
                lockAppHeightBriefly();
                removeDeferredRefreshPill();
                const res = origHandleRoute.apply(this, args);
                state.lastRenderedRoute = curPath;
                state.lastRenderedDataSig = curSig;
                restoreScrollPositions(snap);
                return res;
            }

            // Navigasi normal oleh pengguna
            removeDeferredRefreshPill();
            if (isStaff && isSameRoute) {
                const snap = captureScrollPositions();
                lockAppHeightBriefly();
                const res = origHandleRoute.apply(this, args);
                state.lastRenderedRoute = curPath;
                state.lastRenderedDataSig = computeLocalDataSignature();
                restoreScrollPositions(snap);
                return res;
            }

            const res = origHandleRoute.apply(this, args);
            state.lastRenderedRoute = curPath;
            state.lastRenderedDataSig = computeLocalDataSignature();
            return res;
        };

        state.routeStabilizerInstalled = true;
    }

    // =========================================================
    // 5. DIAGNOSTIK CONSOLE (Ketik: sf94Inspect())
    // =========================================================
    window.sf94Inspect = function () {
        let tabKeys = [];
        try {
            for (let i = 0; i < window.sessionStorage.length; i++) {
                const k = window.sessionStorage.key(i) || '';
                if (k.startsWith(TAB_SESS_PREFIX)) tabKeys.push(k.slice(TAB_SESS_PREFIX.length));
            }
        } catch (e) {}

        const info = {
            versi: 'Tahap 94 (Session Firewall + Anti-Jitter)',
            sesiTerkunciDiTabIni: tabKeys.join(', ') || '(belum login)',
            pushSesiDiblokirKeCloud: state.blockedPushCount,
            pullSesiDisaringDariCloud: state.blockedPullCount,
            timpaSesiLatarDitolak: state.blockedBgSessionWrites,
            refreshSiaSiaDicegah: state.skippedIdenticalRenders,
            refreshDitundaSaatKetik: state.deferredRenders,
            stabilizerAktif: state.routeStabilizerInstalled
        };
        console.table([info]);
        return info;
    };

    window.addEventListener('hashchange', () => {
        state.lastHashChangeAt = Date.now();
        removeDeferredRefreshPill();
    }, true);

    window.addEventListener('DOMContentLoaded', () => {
        injectAntiJitterStyles();
        setTimeout(installOuterRouteStabilizer, 650);
    });

    window.addEventListener('load', () => {
        injectAntiJitterStyles();
        setTimeout(installOuterRouteStabilizer, 250);
    });
})();