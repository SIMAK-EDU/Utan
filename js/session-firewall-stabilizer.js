/* =========================================================
   TAHAP 94.2: SESSION FIREWALL STRICT LOGIN MATCH
   & ANTI-JITTER RENDER STABILIZER (js/session-firewall-stabilizer.js)
   - HARUS DIMUAT SEBELUM js/login-sync-guard.js & js/cloud-sync-db.js!
   - RESET SESI LAMA OTOMATIS SAAT SUBMIT FORM LOGIN BARU
   - COCOKKAN SESI MASUK DENGAN USERNAME YANG DIKETIK (ANTI A -> B)
   - VIRTUALISASI SESI KE sessionStorage (0% DI localStorage FISIK)
   - FETCH FIREWALL UNTUK OBJEK URL (@supabase/supabase-js@2)
   - ANTI-JITTER LAYAR GURU + DIAGNOSTIK: sf94Inspect()
   ========================================================= */

(function initSessionFirewallAndStabilizerTahap94_2() {
    if (window._sf94Initialized) return;
    window._sf94Initialized = true;

    const TAB_SESS_PREFIX    = 'sf94_tab_sess::';
    const STAFF_PERSIST_KEY  = 'simak_staff_persist_v2';
    const LEGACY_LEAKED_KEY  = 'edusmart_siswa_direct_v1';
    const DIRECT_SISWA_KEY   = 'simak_local_siswa_sess_v2';

    const EXPLICIT_SESSION_KEYS = new Set([
        'edusmart_session',
        'session',
        'portal_session',
        'currentuser',
        'edusmart_current_user',
        'edusmart_user',
        'edusmart_auth',
        'edusmart_login',
        'active_user',
        'logged_in_user',
        'edusmart_siswa_direct_v1',
        'simak_local_siswa_sess_v2',
        'simak_staff_persist_v2',
        'admin_session',
        'edusmart_admin_session',
        'guru_session',
        'siswa_session',
        'kepsek_session',
        'auth_session',
        'active_session'
    ]);

    const state = {
        loginFormIntentUntil: 0,
        switchAccountUntil: 0,
        expectedLoginUser: '',
        lockedIdentity: null,     // { role, username, nisn, ids: Set, name }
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

    const nativeGetItem    = Storage.prototype.getItem;
    const nativeSetItem    = Storage.prototype.setItem;
    const nativeRemoveItem = Storage.prototype.removeItem;
    const nativeFetch      = typeof window.fetch === 'function' ? window.fetch.bind(window) : null;

    // =========================================================
    // 1. DETEKTOR KEY SESI, IDENTITAS & PENCOCOKAN AKUN
    // =========================================================
    function isSessionStorageKey(key) {
        const low = String(key || '').trim().toLowerCase();
        if (!low) return false;
        if (low.startsWith('sb-') || low.startsWith(TAB_SESS_PREFIX.toLowerCase())) return false;
        if (['users', 'edusmart_users', 'students', 'edusmart_students', 'siswa', 'edusmart_siswa'].includes(low)) {
            return false;
        }
        if (EXPLICIT_SESSION_KEYS.has(low)) return true;
        if (low.endsWith('_session') || low.startsWith('session_') || low.includes('siswa_direct') || low.includes('local_siswa_sess')) {
            return true;
        }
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

    function getHashPath() {
        return (String(window.location.hash || '').replace(/^#/, '').split('?')[0] || '/').trim();
    }

    function isStaffWorkspaceRoute(path) {
        const p = String(path || '').toLowerCase();
        return p.startsWith('/guru') || p.startsWith('/admin') || p.startsWith('/kepsek');
    }

    function parseSessionJson(str) {
        const s = String(str || '').trim();
        if (!s.startsWith('{')) return null;
        try {
            const obj = JSON.parse(s);
            return (obj && typeof obj === 'object' && !Array.isArray(obj)) ? obj : null;
        } catch (e) {
            return null;
        }
    }

    function extractIdentityFromObj(obj) {
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
        const role = String(obj.role || obj.peran || '').toLowerCase().trim();
        const username = String(obj.username || obj.user || obj.email || '').trim().toLowerCase();
        const nisn = String(obj.nisn || '').trim().toLowerCase();
        const name = String(obj.nama || obj.name || obj.fullName || '').trim();
        const nameLow = name.toLowerCase();
        const ids = new Set(
            [obj.siswaId, obj.studentId, obj.userId, obj.id]
                .map(v => String(v || '').trim().toLowerCase())
                .filter(Boolean)
        );
        if (!role && !username && ids.size === 0 && !nameLow) return null;
        return { role, username, nisn, ids, name, nameLow };
    }

    function isSameIdentity(a, b) {
        if (!a || !b) return false;
        if (a.role && b.role && a.role !== b.role) return false;
        if (a.username && b.username) return a.username === b.username;
        for (const id of a.ids) {
            if (b.ids.has(id)) return true;
        }
        if (a.nameLow && b.nameLow && a.nameLow === b.nameLow) return true;
        return false;
    }

    function matchesExpectedLoginUser(obj, expectedUser) {
        const exp = String(expectedUser || '').trim().toLowerCase();
        if (!exp || !obj) return true;

        const role = String(obj.role || obj.peran || '').toLowerCase().trim();
        const u = String(obj.username || obj.user || '').trim().toLowerCase();
        const email = String(obj.email || '').trim().toLowerCase();
        const nisn = String(obj.nisn || '').trim().toLowerCase();
        const expNoZero = /^\d{4,}$/.test(exp) ? exp.replace(/^0+/, '') : '';

        if (u) {
            if (u === exp) return true;
            if (expNoZero && /^\d{4,}$/.test(u) && u.replace(/^0+/, '') === expNoZero) return true;
            if (nisn && (nisn === exp || (expNoZero && /^\d{4,}$/.test(nisn) && nisn.replace(/^0+/, '') === expNoZero))) return true;
            if (email && email === exp) return true;
            // Username ada tetapi berbeda dengan yang diketik pengguna -> TOLAK!
            return false;
        }
        if (nisn && expNoZero) {
            return nisn === exp || (/^\d{4,}$/.test(nisn) && nisn.replace(/^0+/, '') === expNoZero);
        }
        if (email) return email === exp;
        // Fallback aman untuk sesi admin/guru lama yang tidak mencantumkan field username
        return isStaffRole(role);
    }

    function looksLikeSessionPayload(val) {
        if (!val || Array.isArray(val)) return false;
        if (typeof val === 'string') {
            const s = val.trim();
            if (!s.startsWith('{')) return false;
            return /"(?:role|peran)"\s*:\s*"(?:siswa|student|guru|guru_kelas|guru_mapel|admin|kepsek)"/i.test(s);
        }
        if (typeof val === 'object') {
            const r = String(val.role || val.peran || '').toLowerCase().trim();
            return isStudentRole(r) || isStaffRole(r);
        }
        return false;
    }

    function isLoginIntentActive() {
        if (getHashPath().toLowerCase() === '/siswa/magic') return true;
        return Date.now() <= state.loginFormIntentUntil;
    }

    function isSwitchOrLogoutActive() {
        if (getHashPath().toLowerCase() === '/siswa/magic') return true;
        return Date.now() <= state.switchAccountUntil;
    }

    // =========================================================
    // 2. VIRTUALISASI SESI KE sessionStorage (0% DI localStorage FISIK)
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

    function clearAllTabCopies() {
        try {
            const toDel = [];
            for (let i = 0; i < window.sessionStorage.length; i++) {
                const k = window.sessionStorage.key(i) || '';
                if (k.startsWith(TAB_SESS_PREFIX)) toDel.push(k);
            }
            toDel.forEach(k => nativeRemoveItem.call(window.sessionStorage, k));
        } catch (e) {}
        state.lockedIdentity = null;
    }

    function scrubAllPhysicalSessionKeys() {
        try {
            const keysToPurge = [];
            for (let i = 0; i < window.localStorage.length; i++) {
                const k = window.localStorage.key(i) || '';
                if (!k || k === STAFF_PERSIST_KEY) continue;
                if (isSessionStorageKey(k)) keysToPurge.push(k);
            }
            keysToPurge.forEach(k => {
                try { nativeRemoveItem.call(window.localStorage, k); } catch (e) {}
            });
        } catch (e) {}
    }

    // Dipanggil tepat saat pengguna submit/klik Masuk di form login agar bekas akun B 100% terhapus
    function prepareFreshLoginAttempt(typedUser) {
        const cleanU = String(typedUser || '').trim().toLowerCase();
        clearAllTabCopies();
        try { nativeRemoveItem.call(window.localStorage, STAFF_PERSIST_KEY); } catch (e) {}
        scrubAllPhysicalSessionKeys();
        state.expectedLoginUser = cleanU;
        state.loginFormIntentUntil = Date.now() + 12000;
        state.switchAccountUntil = Date.now() + 12000;
    }
    window.sf94PrepareFreshLogin = prepareFreshLoginAttempt;

    function readUsernameFromFormContainer(box) {
        if (!box) return '';
        const uInp = box.querySelector('input[type="text"], input[type="email"], input:not([type])');
        return uInp ? String(uInp.value || '').trim() : '';
    }

    function onUserInteraction(ev) {
        state.lastUserClickAt = Date.now();
        const el = ev.target?.closest?.('button, a, form, [role="button"], input[type="submit"]');
        if (!el) return;
        const txt = (el.textContent || el.value || '').toLowerCase().trim();

        // 1. Tombol Keluar / Ganti Akun / Impersonate Admin
        if (/keluar|logout|sign\s*out|ganti\s*akun|imperson|pantau|masuk\s*sebagai|kembali\s*ke\s*admin/i.test(txt)) {
            state.expectedLoginUser = '';
            state.switchAccountUntil = Date.now() + 12000;
            return;
        }

        // 2. Tombol Masuk di form login (berisi input password) -> reset sesi lama & kunci ke username yang diketik
        if (!document.getElementById('sb92-portal-overlay')) {
            const box = el.closest?.('form, .login-card, .card, section');
            const hasPwd = Boolean(box?.querySelector?.('input[type="password"], input[data-sl91-pwd="1"]'));
            if (hasPwd && /masuk|login|sign\s*in/i.test(txt)) {
                const uVal = readUsernameFromFormContainer(box);
                if (uVal) prepareFreshLoginAttempt(uVal);
            }
        }
    }

    document.addEventListener('pointerdown', onUserInteraction, true);
    document.addEventListener('click', onUserInteraction, true);
    document.addEventListener('submit', (ev) => {
        state.lastUserClickAt = Date.now();
        const formEl = ev.target;
        if (!document.getElementById('sb92-portal-overlay') && formEl?.querySelector?.('input[type="password"], input[data-sl91-pwd="1"]')) {
            const uVal = readUsernameFromFormContainer(formEl);
            if (uVal) prepareFreshLoginAttempt(uVal);
        }
    }, true);

    function bootstrapTabSessionVirtualization() {
        try {
            // 1. Jika tab ini sudah punya sesi di sessionStorage (misal F5 di tab yang sama), pertahankan
            const existingKeys = [DIRECT_SISWA_KEY, 'edusmart_session', 'session'];
            for (const k of existingKeys) {
                const tabRaw = getTabCopy(k);
                const obj = parseSessionJson(tabRaw);
                const ident = extractIdentityFromObj(obj);
                if (ident) {
                    state.lockedIdentity = ident;
                    break;
                }
            }

            // 2. Jika tab baru dibuka: pulihkan HANYA sesi Staff (Guru/Admin/Kepsek), JANGAN pernah adopsi sesi siswa dari tab lain
            if (!state.lockedIdentity) {
                const staffRaw = nativeGetItem.call(window.localStorage, STAFF_PERSIST_KEY)
                    || nativeGetItem.call(window.localStorage, 'edusmart_session');
                const obj = parseSessionJson(staffRaw);
                if (obj && isStaffRole(obj.role || obj.peran)) {
                    const ident = extractIdentityFromObj(obj);
                    if (ident) {
                        setTabCopy('edusmart_session', staffRaw);
                        setTabCopy('session', staffRaw);
                        nativeSetItem.call(window.localStorage, STAFF_PERSIST_KEY, staffRaw);
                        state.lockedIdentity = ident;
                    }
                }
            }

            // 3. Pastikan localStorage fisik 100% bersih dari key sesi agar tidak pernah naik ke Supabase
            scrubAllPhysicalSessionKeys();
        } catch (e) {}
    }
    bootstrapTabSessionVirtualization();

    Storage.prototype.getItem = function (key) {
        const kStr = String(key || '');
        if (this === window.localStorage && isSessionStorageKey(kStr)) {
            if (kStr === LEGACY_LEAKED_KEY) return null;
            if (kStr === STAFF_PERSIST_KEY) return nativeGetItem.call(this, kStr);
            return getTabCopy(kStr);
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
            if (kStr === STAFF_PERSIST_KEY) {
                return nativeSetItem.call(this, kStr, val);
            }

            const strVal = String(val ?? '');
            const nextObj = parseSessionJson(strVal);
            const nextIdent = extractIdentityFromObj(nextObj);

            // A. Jika pengguna baru mengetik username di form login, pastikan sesi yang masuk COCOK dengan username itu!
            if (nextIdent && state.expectedLoginUser && !matchesExpectedLoginUser(nextObj, state.expectedLoginUser)) {
                state.blockedBgSessionWrites++;
                return;
            }

            // B. Jika tab sudah terkunci pada satu akun (misal Siswa A), tolak penimpaan oleh akun berbeda (B)!
            if (state.lockedIdentity && nextIdent && !isSameIdentity(state.lockedIdentity, nextIdent)) {
                if (!isSwitchOrLogoutActive()) {
                    state.blockedBgSessionWrites++;
                    return;
                }
                clearAllTabCopies();
            }

            // C. Jika tab masih kosong (belum login), hanya terima penulisan sesi dari niat Login/Magic Link pengguna!
            if (!state.lockedIdentity && nextIdent) {
                if (!isLoginIntentActive() && !isSwitchOrLogoutActive()) {
                    state.blockedBgSessionWrites++;
                    return;
                }
            }

            // Simpan HANYA ke sessionStorage tab ini
            setTabCopy(kStr, strVal);

            if (nextIdent) {
                state.lockedIdentity = nextIdent;
                // Tutup segera jendela ganti akun begitu identitas valid terkunci agar tidak bisa ditimpa di 12 detik berikutnya
                state.switchAccountUntil = 0;
                if (isStaffRole(nextIdent.role)) {
                    setTabCopy(DIRECT_SISWA_KEY, null);
                    try { nativeSetItem.call(window.localStorage, STAFF_PERSIST_KEY, strVal); } catch (e) {}
                } else if (isStudentRole(nextIdent.role)) {
                    try { nativeRemoveItem.call(window.localStorage, STAFF_PERSIST_KEY); } catch (e) {}
                }
            }

            try { nativeRemoveItem.call(window.localStorage, kStr); } catch (e) {}
            return;
        }
        return nativeSetItem.call(this, key, val);
    };

    Storage.prototype.removeItem = function (key) {
        const kStr = String(key || '');
        if (this === window.localStorage && isSessionStorageKey(kStr)) {
            if (kStr === LEGACY_LEAKED_KEY) {
                try { nativeRemoveItem.call(this, kStr); } catch (e) {}
                return;
            }
            if (isSwitchOrLogoutActive() || isLoginIntentActive() || !state.lockedIdentity) {
                setTabCopy(kStr, null);
                try { nativeRemoveItem.call(this, kStr); } catch (e) {}
                if (kStr === 'edusmart_session' || kStr === DIRECT_SISWA_KEY) {
                    clearAllTabCopies();
                    try { nativeRemoveItem.call(this, STAFF_PERSIST_KEY); } catch (e) {}
                }
                return;
            }
            state.blockedBgSessionWrites++;
            return;
        }
        return nativeRemoveItem.call(this, key);
    };

    // =========================================================
    // 3. NETWORK FETCH FIREWALL (FIX OBJEK URL @supabase/supabase-js@2)
    // =========================================================
    function resolveFetchUrl(input) {
        if (typeof input === 'string') return input;
        if (typeof URL !== 'undefined' && input instanceof URL) return input.href;
        if (input && typeof input === 'object') {
            if (typeof input.url === 'string') return input.url;
            if (typeof input.href === 'string') return input.href;
        }
        return String(input || '');
    }

    function isKvSessionRow(row) {
        if (!row || typeof row !== 'object' || Array.isArray(row)) return false;
        const keyFields = ['key', 'k', 'storage_key', 'item_key', 'doc_key', 'data_key', 'name', 'id'];
        for (const f of keyFields) {
            if (typeof row[f] === 'string' && isSessionStorageKey(row[f])) {
                return true;
            }
        }
        return false;
    }

    function stripSessionDataDeep(node, depth = 0) {
        if (!node || typeof node !== 'object' || depth > 7) {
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

        let changed = false;
        const out = {};
        for (const [k, v] of Object.entries(node)) {
            if (isSessionStorageKey(k) && !Array.isArray(v) && (EXPLICIT_SESSION_KEYS.has(k.toLowerCase()) || looksLikeSessionPayload(v))) {
                changed = true;
                continue;
            }
            if (typeof v === 'string' && v.length > 15 && /edusmart_session|siswa_direct|portal_session|currentUser|local_siswa_sess/i.test(v)) {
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
        if (u.includes('portal_student_accounts') || u.includes('portal_cbt_submissions')) return false;
        return true;
    }

    if (nativeFetch) {
        window.fetch = async function sf94GuardedFetch(input, init) {
            const urlStr = resolveFetchUrl(input);
            if (!shouldFilterSupabaseUrl(urlStr)) {
                return nativeFetch(input, init);
            }

            const method = String(init?.method || (input && typeof input === 'object' ? input.method : 'GET') || 'GET').toUpperCase();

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

            const resp = await nativeFetch(input, init);

            if (method === 'GET' && resp && resp.ok && resp.status !== 204 && resp.status !== 304) {
                const ct = (resp.headers.get('content-type') || '').toLowerCase();
                if (ct.includes('application/json')) {
                    try {
                        const text = await resp.text();
                        if (!text || !/session|currentUser|siswa_direct|local_siswa_sess/i.test(text)) {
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
            html { scrollbar-gutter: stable; overflow-y: scroll; }
            body { overflow-x: hidden; overflow-anchor: auto; }
            #app { overflow-anchor: auto; }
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
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || ae.isContentEditable) return true;
        }
        const modal = document.querySelector('.modal-backdrop, .modal-box');
        if (modal) {
            const r = modal.getBoundingClientRect();
            if (r.width > 0 && r.height > 0) return true;
        }
        return false;
    }

    function captureScrollPositions() {
        const scrollers = [];
        const nodes = document.querySelectorAll('#app .rt83-matrix-scroll, #app .al82-table-scroll, #app .table-responsive, #app .ks-setor-wrap');
        nodes.forEach((el, idx) => {
            if (el.scrollLeft > 0 || el.scrollTop > 0) scrollers.push({ idx, left: el.scrollLeft, top: el.scrollTop });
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
                if (snap.winY > 0 || snap.winX > 0) window.scrollTo(snap.winX, snap.winY);
                if (snap.scrollers && snap.scrollers.length > 0) {
                    const nodes = document.querySelectorAll('#app .rt83-matrix-scroll, #app .al82-table-scroll, #app .table-responsive, #app .ks-setor-wrap');
                    snap.scrollers.forEach(s => {
                        const el = nodes[s.idx];
                        if (el) { el.scrollLeft = s.left; el.scrollTop = s.top; }
                    });
                }
            } catch (e) {}
        };
        requestAnimationFrame(() => { apply(); setTimeout(apply, 95); });
    }

    function lockAppHeightBriefly() {
        const appEl = document.getElementById('app');
        if (!appEl) return;
        const h = appEl.offsetHeight;
        if (h > 200) {
            appEl.style.minHeight = h + 'px';
            if (state.lastMinHeightTimer) clearTimeout(state.lastMinHeightTimer);
            state.lastMinHeightTimer = setTimeout(() => { appEl.style.minHeight = ''; }, 340);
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
        if (typeof window.handleRouteChange === 'function') window.handleRouteChange();
        restoreScrollPositions(snap);
    };

    function installOuterRouteStabilizer() {
        if (state.routeStabilizerInstalled || typeof window.handleRouteChange !== 'function') return;
        const origHandleRoute = window.handleRouteChange;
        window.handleRouteChange = function sf94StabilizedRouteChange(...args) {
            const curPath = getHashPath();
            const isStaff = isStaffWorkspaceRoute(curPath);
            const isSameRoute = curPath === state.lastRenderedRoute;
            const now = Date.now();
            const isUserDriven = (now - state.lastUserClickAt) < 1300 || (now - state.lastHashChangeAt) < 900;

            if (isStaff && isSameRoute && !isUserDriven) {
                const curSig = computeLocalDataSignature();
                if (curSig === state.lastRenderedDataSig) {
                    state.skippedIdenticalRenders++;
                    return;
                }
                if (isTeacherActivelyInteracting()) {
                    state.deferredRenders++;
                    showDeferredRefreshPill();
                    return;
                }
                const snap = captureScrollPositions();
                lockAppHeightBriefly();
                removeDeferredRefreshPill();
                const res = origHandleRoute.apply(this, args);
                state.lastRenderedRoute = curPath;
                state.lastRenderedDataSig = curSig;
                restoreScrollPositions(snap);
                return res;
            }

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
        const hasPhysicalSession = nativeGetItem.call(window.localStorage, 'edusmart_session') !== null;
        const info = {
            versi: 'Tahap 94.2 (Strict Login Match)',
            usernameLoginTerakhir: state.expectedLoginUser || '-',
            akunTerkunciDiTabIni: state.lockedIdentity
                ? `${state.lockedIdentity.role} | ${state.lockedIdentity.username || state.lockedIdentity.name}`
                : '(belum login)',
            edusmartSessionDiLocalStorageFisik: hasPhysicalSession ? 'BAHAYA (ADA)' : 'AMAN (TIDAK ADA)',
            pushSesiDiblokirKeCloud: state.blockedPushCount,
            pullSesiDisaringDariCloud: state.blockedPullCount,
            timpaAkunBedaDitolak: state.blockedBgSessionWrites,
            refreshSiaSiaDicegah: state.skippedIdenticalRenders
        };
        console.table([info]);
        return info;
    };

    window.addEventListener('hashchange', () => {
        state.lastHashChangeAt = Date.now();
        removeDeferredRefreshPill();
    }, true);

    window.addEventListener('DOMContentLoaded', () => {
        scrubAllPhysicalSessionKeys();
        injectAntiJitterStyles();
        setTimeout(installOuterRouteStabilizer, 650);
    });

    window.addEventListener('load', () => {
        scrubAllPhysicalSessionKeys();
        injectAntiJitterStyles();
        setTimeout(installOuterRouteStabilizer, 250);
    });
})();
