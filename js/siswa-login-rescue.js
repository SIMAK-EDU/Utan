/* =========================================================
   TAHAP 91.1: SMART STUDENT LOGIN RESCUE + AUTO-DETECT ROUTER
   & PORTAL SISWA ANTI-BOUNCE (js/siswa-login-rescue.js)
   - NON-DESTRUKTIF: BERJALAN HARMONIS DENGAN TAHAP 80 & 85
   - DETEKSI OTOMATIS KEY SESI & RUTE SISWA ASLI DI js/app.js
   - AUTO-HYDRATE 1X RELOAD AMAN + FALLBACK PORTAL SISWA TERPADU
   - NORMALISASI INPUT (TRIM SPASI, CASE USERNAME, LEADING ZERO NISN)
   - TOMBOL MATA (👁️) PASSWORD + NONAKTIF AUTOCAPITALIZE USERNAME
   - MAGIC LINK & QR AUTO-LOGIN (#/siswa/magic?m=...)
   - CLEAN SWITCH (🔄 GANTI AKUN) + KARTU QR LEGAL PUTIH HEMAT TINTA
   - DIAGNOSTIK CONSOLE: sl91InspectLogin() & sl91DebugAppRouter()
   ========================================================= */

(function initSiswaLoginRescueTahap91() {
    if (window._sl91Initialized) return;
    window._sl91Initialized = true;

    const SKIP_STORAGE_KEYS = [
        'edusmart_session', 'session', 'portal_session', 'currentUser',
        'guru_item_bank', 'guru_pdf_soal_bank', 'guru_cbt_tests',
        'guru_rekap_tanggal', 'guru_rekap_overrides', 'guru_rekap_locks',
        'guru_bank_trash', 'guru_bank_templates', 'gp79_', 'sb-'
    ];
    const RELOAD_FLAG_KEY = 'sl91_reloaded_once_v1';

    const state = {
        rescuing: false,
        magicRunning: false,
        lastClassBarSig: '',
        lastCloudFlushAt: '',
        appMetaLoaded: false,
        detectedSessionKeys: ['edusmart_session', 'session'],
        detectedStudentRoute: '/siswa/dashboard',
        detectedStudentRoutes: []
    };
    window._sl91State = state;

    // =========================================================
    // 1. HELPER UMUM, BASE64 URL-SAFE & CLOUD PULL/PUSH
    // =========================================================
    function core() {
        return window.GuruAsesmenCore || null;
    }

    function esc(str) {
        if (typeof escapeHtml === 'function') return escapeHtml(str);
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    function getHashFull() {
        return String(window.location.hash || '').replace(/^#/, '');
    }

    function getHashPath() {
        return (getHashFull().split('?')[0] || '/').trim();
    }

    function getHashQueryParam(paramName) {
        const full = getHashFull();
        const qIdx = full.indexOf('?');
        if (qIdx === -1) return '';
        try {
            return new URLSearchParams(full.slice(qIdx + 1)).get(paramName) || '';
        } catch (e) {
            return '';
        }
    }

    function encodeMagicToken(obj) {
        try {
            const json = JSON.stringify(obj);
            const b64 = btoa(unescape(encodeURIComponent(json)));
            return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        } catch (e) {
            return '';
        }
    }

    function decodeMagicToken(token) {
        try {
            let b64 = String(token || '').replace(/-/g, '+').replace(/_/g, '/');
            while (b64.length % 4) b64 += '=';
            const json = decodeURIComponent(escape(atob(b64)));
            return JSON.parse(json);
        } catch (e) {
            return null;
        }
    }

    function isElementVisible(el) {
        if (!el || !el.isConnected) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    }

    function isLoginScreenStillVisible() {
        const appEl = document.getElementById('app');
        if (!appEl) return true;
        if (document.getElementById('sl91-fallback-portal')) return false;
        const pwd = appEl.querySelector('input[type="password"], input[data-sl91-pwd="1"]');
        if (pwd && isElementVisible(pwd)) return true;
        const txt = (appEl.textContent || '').trim();
        return txt.length < 25;
    }

    function getAllKnownSessionKeys() {
        return Array.from(new Set([
            'edusmart_session',
            'session',
            'portal_session',
            'currentUser',
            ...(state.detectedSessionKeys || [])
        ])).filter(Boolean);
    }

    function hasActiveSession() {
        try {
            if (typeof window.PortalCloudDB?.isAdminSession === 'function' && window.PortalCloudDB.isAdminSession()) {
                return true;
            }
            for (const k of getAllKnownSessionKeys()) {
                const raw = localStorage.getItem(k);
                if (!raw) continue;
                const obj = JSON.parse(raw);
                if (obj && typeof obj === 'object' && (obj.role || obj.userId || obj.siswaId || obj.username)) {
                    return true;
                }
            }
            return false;
        } catch (e) {
            return false;
        }
    }

    function getStudentSessionSafe() {
        for (const k of getAllKnownSessionKeys()) {
            try {
                const raw = localStorage.getItem(k);
                if (!raw) continue;
                const obj = JSON.parse(raw);
                const role = String(obj?.role || obj?.peran || '').toLowerCase().trim();
                if (role === 'siswa' || role === 'student') return obj;
            } catch (e) {}
        }
        return null;
    }

    // Pindai js/app.js (read-only) untuk menemukan key sesi & rute siswa asli
    async function discoverAppSessionAndRoute() {
        if (state.appMetaLoaded) return;
        state.appMetaLoaded = true;

        try {
            const origin = window.location.origin;
            const scriptEls = Array.from(document.querySelectorAll('script[src]'));
            const appUrls = scriptEls
                .map(el => {
                    try {
                        const u = new URL(el.getAttribute('src'), window.location.href);
                        if (u.origin !== origin) return '';
                        if (/\/js\/(app|auth|login|router)[^/]*\.js$/i.test(u.pathname)) return u.href;
                        return '';
                    } catch {
                        return '';
                    }
                })
                .filter(Boolean);

            const texts = await Promise.all(
                appUrls.map(u => fetch(u, { cache: 'force-cache' }).then(r => (r.ok ? r.text() : '')).catch(() => ''))
            );

            const sessKeySet = new Set(['edusmart_session', 'session']);
            const routeSet = new Set();

            const sessRx = /(?:localStorage|sessionStorage)\.(?:getItem|setItem)\s*\(\s*['"`]([^'"`]{3,60})['"`]/gi;
            const routeRx = /['"`]#?(\/(?:siswa|student|portal-siswa)(?:\/[a-zA-Z0-9_-]+)*)\/?['"`]/gi;

            texts.forEach(txt => {
                if (!txt) return;
                let m;
                while ((m = sessRx.exec(txt)) !== null) {
                    const key = String(m[1] || '').trim();
                    if (/sess|auth|login_user|current_?user|active_?user/i.test(key) && !/theme|cache|route|guard/i.test(key)) {
                        sessKeySet.add(key);
                    }
                }
                while ((m = routeRx.exec(txt)) !== null) {
                    const r = String(m[1] || '').replace(/\/+$/, '');
                    if (!r || r.includes('tes-bank') || r.includes('magic') || r.includes('login')) continue;
                    routeSet.add(r);
                }
            });

            state.detectedSessionKeys = Array.from(sessKeySet);
            const routes = Array.from(routeSet);
            state.detectedStudentRoutes = routes;

            if (routes.length > 0) {
                const preferred =
                    routes.find(r => /\/dashboard$/i.test(r)) ||
                    routes.find(r => /^\/(siswa|student|portal-siswa)$/i.test(r)) ||
                    routes.find(r => /home|beranda|portal/i.test(r)) ||
                    routes[0];
                if (preferred) state.detectedStudentRoute = preferred;
            }
        } catch (e) {
            console.warn('[Tahap 91.1 - Deteksi Router]', e);
        }
    }

    async function deepCloudPull(timeoutMs = 5500) {
        try {
            const hosts = [window.PortalCloudDB, window.EduCloudSync, window.CloudSync];
            const names = ['forcePull', 'pullFromCloud', 'pullAll', 'pullNow', 'hydrateFromCloud', 'refreshFromCloud', 'loadFromCloud', 'pull'];
            for (const h of hosts) {
                if (!h || typeof h !== 'object') continue;
                for (const fn of names) {
                    if (typeof h[fn] === 'function') {
                        await Promise.race([
                            Promise.resolve(h[fn](true)).catch(() => {}),
                            sleep(timeoutMs)
                        ]);
                        await sleep(180);
                        return true;
                    }
                }
            }
            const readyP = window.PortalCloudDB?.ready || window.PortalCloudDB?.initPromise;
            if (readyP && typeof readyP.then === 'function') {
                await Promise.race([readyP.catch(() => {}), sleep(timeoutMs)]);
                await sleep(150);
                return true;
            }
        } catch (e) {}
        return false;
    }

    async function instantCloudFlush(timeoutMs = 4500) {
        try {
            const hosts = [window.PortalCloudDB, window.EduCloudSync, window.CloudSync];
            const names = ['flush', 'pushNow', 'forcePush', 'pushToCloud', 'pushAll', 'syncNow', 'syncToCloud', 'saveToCloud', 'push'];
            for (const h of hosts) {
                if (!h || typeof h !== 'object') continue;
                for (const fn of names) {
                    if (typeof h[fn] === 'function') {
                        await Promise.race([
                            Promise.resolve(h[fn](true)).catch(() => {}),
                            sleep(timeoutMs)
                        ]);
                        state.lastCloudFlushAt = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
                        return true;
                    }
                }
            }
            if (window._dg81State?.writeQueue) {
                await Promise.race([window._dg81State.writeQueue.catch(() => {}), sleep(2500)]);
            }
            state.lastCloudFlushAt = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            return true;
        } catch (e) {
            return false;
        }
    }

    // =========================================================
    // 2. PEMINDAI AKUN SISWA LINTAS SUMBER (SEMUA KEY STORAGE)
    // =========================================================
    function shouldSkipKey(k) {
        const low = String(k || '').toLowerCase();
        return SKIP_STORAGE_KEYS.some(prefix => low.includes(prefix));
    }

    function extractClassAndSchoolMeta() {
        const classMeta = new Map();
        const schoolMeta = new Map();

        const registerSchool = (sc) => {
            if (!sc || typeof sc !== 'object' || !sc.id) return;
            const sid = String(sc.id);
            const sNama = String(sc.nama || sc.name || sc.namaSekolah || '').trim();
            if (!schoolMeta.has(sid) || (!schoolMeta.get(sid).nama && sNama)) {
                schoolMeta.set(sid, { id: sid, nama: sNama || schoolMeta.get(sid)?.nama || '' });
            }
            const nestedClasses = sc.classes || sc.kelas || sc.daftarKelas || [];
            if (Array.isArray(nestedClasses)) {
                nestedClasses.forEach(cl => registerClass(cl, sid, sNama));
            }
        };

        const registerClass = (cl, fallbackSchoolId = '', fallbackSchoolName = '') => {
            if (!cl || typeof cl !== 'object' || !cl.id) return;
            const cid = String(cl.id);
            const sid = String(cl.schoolId || cl.sekolahId || fallbackSchoolId || '');
            const cNama = String(cl.namaKelas || cl.nama || cl.name || '').trim();
            const sNama = String(cl.schoolName || cl.namaSekolah || fallbackSchoolName || schoolMeta.get(sid)?.nama || '').trim();
            const prev = classMeta.get(cid) || {};
            classMeta.set(cid, {
                id: cid,
                namaKelas: cNama || prev.namaKelas || '',
                schoolId: sid || prev.schoolId || '',
                schoolName: sNama || prev.schoolName || ''
            });
        };

        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i) || '';
                if (shouldSkipKey(k)) continue;
                const raw = localStorage.getItem(k);
                if (!raw || (raw[0] !== '[' && raw[0] !== '{')) continue;
                if (!/school|sekolah|class|kelas|db|data/i.test(k)) continue;

                let p;
                try { p = JSON.parse(raw); } catch { continue; }
                if (Array.isArray(p)) {
                    if (/school|sekolah/i.test(k)) p.forEach(registerSchool);
                    if (/class|kelas/i.test(k)) p.forEach(cl => registerClass(cl));
                } else if (p && typeof p === 'object') {
                    if (Array.isArray(p.schools)) p.schools.forEach(registerSchool);
                    if (Array.isArray(p.sekolah)) p.sekolah.forEach(registerSchool);
                    if (Array.isArray(p.classes)) p.classes.forEach(cl => registerClass(cl));
                    if (Array.isArray(p.kelas)) p.kelas.forEach(cl => registerClass(cl));
                }
            }
        } catch (e) {}

        classMeta.forEach(cm => {
            if (cm.schoolId && !cm.schoolName && schoolMeta.has(cm.schoolId)) {
                cm.schoolName = schoolMeta.get(cm.schoolId).nama;
            }
        });

        return { classMeta, schoolMeta };
    }

    function collectAllStudentAccounts() {
        const { classMeta, schoolMeta } = extractClassAndSchoolMeta();
        const merged = new Map();

        const ingestRecord = (rawRec, ctx = {}) => {
            if (!rawRec || typeof rawRec !== 'object') return;
            const roleStr = String(rawRec.role || rawRec.peran || ctx.assumedRole || '').toLowerCase().trim();
            if (roleStr && !['siswa', 'student'].includes(roleStr)) return;

            const username = String(rawRec.username || rawRec.user || rawRec.loginUser || rawRec.akun?.username || '').trim();
            const password = String(rawRec.password ?? rawRec.pass ?? rawRec.sandi ?? rawRec.pin ?? rawRec.kodeAkses ?? rawRec.akun?.password ?? '').trim();
            const nisn = String(rawRec.nisn || rawRec.nis || '').trim();
            const nama = String(rawRec.nama || rawRec.name || rawRec.namaSiswa || rawRec.fullName || '').trim();
            const id = String(rawRec.siswaId || rawRec.studentId || rawRec.id || rawRec.userId || '').trim();
            const userId = String(rawRec.userId || rawRec.id || id || '').trim();

            if (!username && !nisn && !nama) return;
            if (!username && !password && !ctx.fromStudentList) return;

            const classId = String(rawRec.classId || rawRec.kelasId || rawRec.idKelas || ctx.classId || '').trim();
            const cm = classMeta.get(classId) || {};
            const schoolId = String(rawRec.schoolId || rawRec.sekolahId || ctx.schoolId || cm.schoolId || '').trim();
            const className = String(rawRec.className || rawRec.namaKelas || rawRec.kelas || ctx.className || cm.namaKelas || '').trim();
            const schoolName = String(rawRec.schoolName || rawRec.namaSekolah || ctx.schoolName || cm.schoolName || schoolMeta.get(schoolId)?.nama || '').trim();

            const canonKey = id
                ? `id:${id}`
                : (username ? `u:${username.toLowerCase()}|c:${classId}` : `n:${nama.toLowerCase()}|c:${classId}`);

            let targetKey = canonKey;
            if (!merged.has(targetKey)) {
                for (const [mk, mv] of merged.entries()) {
                    const sameUser = username && mv.username && mv.username.toLowerCase() === username.toLowerCase();
                    const sameNisn = nisn && mv.nisn && mv.nisn === nisn;
                    const sameNameClass = nama && classId && mv.nama && mv.classId === classId && mv.nama.toLowerCase() === nama.toLowerCase();
                    if (sameUser || sameNisn || sameNameClass) {
                        targetKey = mk;
                        break;
                    }
                }
            }

            const prev = merged.get(targetKey) || {};
            merged.set(targetKey, {
                id: prev.id || id || userId,
                siswaId: prev.siswaId || id || userId,
                userId: prev.userId || userId || id,
                nama: nama || prev.nama || username,
                username: username || prev.username || '',
                password: password || prev.password || '',
                nisn: nisn || prev.nisn || '',
                nis: String(rawRec.nis || prev.nis || '').trim(),
                classId: classId || prev.classId || '',
                className: className || prev.className || '',
                schoolId: schoolId || prev.schoolId || '',
                schoolName: schoolName || prev.schoolName || '',
                sources: Array.from(new Set([...(prev.sources || []), ctx.sourceKey || 'storage']))
            });
        };

        const walkPossibleStudentContainer = (obj, sourceKey, ctx = {}) => {
            if (!obj) return;
            if (Array.isArray(obj)) {
                obj.forEach(item => {
                    if (!item || typeof item !== 'object') return;
                    if (Array.isArray(item.students) || Array.isArray(item.siswa) || Array.isArray(item.daftarSiswa)) {
                        const subCtx = {
                            sourceKey,
                            assumedRole: 'siswa',
                            fromStudentList: true,
                            classId: String(item.id || item.classId || ctx.classId || ''),
                            className: String(item.namaKelas || item.nama || item.name || ctx.className || ''),
                            schoolId: String(item.schoolId || item.sekolahId || ctx.schoolId || ''),
                            schoolName: String(item.schoolName || ctx.schoolName || '')
                        };
                        (item.students || item.siswa || item.daftarSiswa || []).forEach(sw => ingestRecord(sw, subCtx));
                        return;
                    }
                    if (Array.isArray(item.classes) || Array.isArray(item.kelas)) {
                        walkPossibleStudentContainer(item.classes || item.kelas, sourceKey, {
                            schoolId: String(item.id || ''),
                            schoolName: String(item.nama || item.name || '')
                        });
                        return;
                    }
                    ingestRecord(item, { ...ctx, sourceKey });
                });
                return;
            }

            if (typeof obj === 'object') {
                if (Array.isArray(obj.users)) walkPossibleStudentContainer(obj.users, `${sourceKey}.users`, {});
                if (Array.isArray(obj.students)) walkPossibleStudentContainer(obj.students, `${sourceKey}.students`, { assumedRole: 'siswa', fromStudentList: true });
                if (Array.isArray(obj.siswa)) walkPossibleStudentContainer(obj.siswa, `${sourceKey}.siswa`, { assumedRole: 'siswa', fromStudentList: true });
                if (Array.isArray(obj.studentAccounts)) walkPossibleStudentContainer(obj.studentAccounts, `${sourceKey}.studentAccounts`, { assumedRole: 'siswa', fromStudentList: true });
                if (Array.isArray(obj.classes)) walkPossibleStudentContainer(obj.classes, `${sourceKey}.classes`, {});
                if (Array.isArray(obj.schools)) walkPossibleStudentContainer(obj.schools, `${sourceKey}.schools`, {});

                Object.entries(obj).forEach(([k, v]) => {
                    if (!Array.isArray(v) || v.length === 0) return;
                    if (['users', 'students', 'siswa', 'studentAccounts', 'classes', 'schools'].includes(k)) return;
                    const first = v[0];
                    if (first && typeof first === 'object' && (first.nama || first.username || first.nisn)) {
                        const cm = classMeta.get(k);
                        const inferredClassId = cm ? k : '';
                        v.forEach(item => ingestRecord(item, {
                            sourceKey: `${sourceKey}.${k}`,
                            assumedRole: /siswa|student/i.test(sourceKey) ? 'siswa' : '',
                            fromStudentList: /siswa|student/i.test(sourceKey),
                            classId: inferredClassId || ctx.classId || '',
                            className: cm?.namaKelas || ctx.className || '',
                            schoolId: cm?.schoolId || ctx.schoolId || ''
                        }));
                    }
                });
            }
        };

        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i) || '';
                if (shouldSkipKey(k)) continue;
                const raw = localStorage.getItem(k);
                if (!raw || (raw[0] !== '[' && raw[0] !== '{')) continue;
                if (!/user|akun|siswa|student|class|kelas|school|sekolah|db|data/i.test(k)) continue;
                let parsed;
                try { parsed = JSON.parse(raw); } catch { continue; }
                const isExplicitStudentKey = /siswa|student/i.test(k) && !/guru|admin|kepsek/i.test(k);
                walkPossibleStudentContainer(parsed, k, isExplicitStudentKey ? { assumedRole: 'siswa', fromStudentList: true } : {});
            }
        } catch (e) {}

        const c = core();
        if (c && typeof c.getStudentsForClass === 'function') {
            classMeta.forEach((cm, cid) => {
                try {
                    const list = c.getStudentsForClass(cid);
                    if (Array.isArray(list)) {
                        list.forEach(sw => ingestRecord(sw, {
                            sourceKey: 'GuruAsesmenCore',
                            assumedRole: 'siswa',
                            fromStudentList: true,
                            classId: cid,
                            className: cm.namaKelas,
                            schoolId: cm.schoolId,
                            schoolName: cm.schoolName
                        }));
                    }
                } catch (e) {}
            });
        }

        return Array.from(merged.values());
    }

    // =========================================================
    // 3. SMART CREDENTIAL MATCHER, SESSION WRITER & PORTAL FALLBACK
    // =========================================================
    function matchUsernameLoose(inputLow, inputNoZero, candidateRaw) {
        const c = String(candidateRaw || '').trim().toLowerCase();
        if (!c) return false;
        if (c === inputLow) return true;
        if (inputNoZero && /^\d{4,}$/.test(c) && c.replace(/^0+/, '') === inputNoZero) return true;
        return false;
    }

    function matchPasswordSmart(inputTrim, storedRaw) {
        const s = String(storedRaw ?? '').trim();
        if (!s || !inputTrim) return false;
        if (s === inputTrim) return true;
        if (/^\d{4,}$/.test(inputTrim) && /^\d{4,}$/.test(s)) {
            if (inputTrim.replace(/^0+/, '') === s.replace(/^0+/, '')) return true;
        }
        return false;
    }

    function matchStudentCredentials(rawUser, rawPass, accounts, preferClassId = '') {
        const uTrim = String(rawUser || '').trim();
        const uLow = uTrim.toLowerCase();
        const uNoZero = /^\d{4,}$/.test(uLow) ? uLow.replace(/^0+/, '') : '';
        const pTrim = String(rawPass || '').trim();

        if (!uTrim) return { status: 'empty', account: null, candidates: [] };

        const candidates = (accounts || []).filter(acc =>
            matchUsernameLoose(uLow, uNoZero, acc.username) ||
            matchUsernameLoose(uLow, uNoZero, acc.nisn) ||
            matchUsernameLoose(uLow, uNoZero, acc.nis)
        );

        if (candidates.length === 0) return { status: 'not_found', account: null, candidates: [] };

        const ordered = preferClassId
            ? [...candidates].sort((a, b) => Number(b.classId === preferClassId) - Number(a.classId === preferClassId))
            : candidates;

        const passHit = ordered.find(acc => matchPasswordSmart(pTrim, acc.password));
        if (passHit) return { status: 'ok', account: passHit, candidates: ordered };

        return { status: 'wrong_password', account: ordered[0], candidates: ordered };
    }

    // Portal Siswa Terpadu Mandiri (Anti-Bounce) bila router app.js menolak sesi
    function renderFallbackStudentPortal(stu) {
        const appEl = document.getElementById('app');
        if (!appEl || !stu) return;

        appEl.innerHTML = `
            <div id="sl91-fallback-portal" class="ks-setor-shell">
                <header class="ks-setor-topbar no-print">
                    <div class="ks-setor-topbar-inner" style="max-width:1120px;">
                        <div class="ks-setor-brand">
                            <span class="ks-brand-badge" style="background:linear-gradient(135deg,#2563eb,#4f46e5);">🎓</span>
                            <div>
                                <strong>Portal Belajar Siswa</strong>
                                <span>${esc(stu.nama || 'Siswa')}${stu.className ? ` • ${esc(stu.className)}` : ''}${stu.schoolName ? ` • ${esc(stu.schoolName)}` : ''}</span>
                            </div>
                        </div>
                        <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                            <button type="button" class="btn-sm btn-soft-primary" onclick="window.sph85RefreshNow && window.sph85RefreshNow()">
                                ↻ Cek Tes & Nilai Baru
                            </button>
                            <button type="button" class="ks-btn-outline" onclick="window.sl91CleanSwitchStudent()">
                                🔄 Ganti Akun / Keluar
                            </button>
                        </div>
                    </div>
                </header>
                <main class="ks-setor-wrap" style="max-width:1120px; padding-top:10px;">
                    <div id="sl91-fallback-mount-note" style="font-size:0.78rem; color:#64748b; margin-bottom:6px;">
                        Selamat belajar, <strong>${esc(stu.nama || 'Siswa')}</strong>! Pilih tes aktif atau pantau detail nilai Anda di panel bawah.
                    </div>
                </main>
            </div>
        `;

        // Paksa Tahap 85 (Portal Siswa Live Hub) langsung mengisi panel Tes Aktif, Riwayat & Detail Nilai
        if (window._sph85State) {
            window._sph85State.lastPanelSig = '';
            window._sph85State.lastBarSig = '';
        }
        if (typeof window.bk78InjectStudentActiveTestsWidget === 'function') {
            window.bk78InjectStudentActiveTestsWidget();
        }
        setTimeout(() => {
            if (typeof window.sph85RefreshNow === 'function' && (!window._sph85State?.lastPullAt)) {
                window.sph85RefreshNow();
            }
        }, 180);
    }

    function writeSessionEverywhere(healed) {
        const json = JSON.stringify(healed);
        // 1. Tulis ke semua key sesi standar & key hasil deteksi js/app.js
        getAllKnownSessionKeys().forEach(k => {
            try { localStorage.setItem(k, json); } catch (e) {}
        });
        // 2. Panggil API sesi bawaan EduDB / global bila tersedia
        try {
            if (typeof EduDB !== 'undefined') {
                if (typeof EduDB.setSession === 'function') EduDB.setSession(healed);
                else if (typeof EduDB.saveSession === 'function') EduDB.saveSession(healed);
            }
            if (typeof window.setSession === 'function') window.setSession(healed);
            if (typeof window.saveSession === 'function') window.saveSession(healed);
        } catch (e) {}
    }

    async function createHealedStudentSession(acc) {
        await discoverAppSessionAndRoute();
        const nowIso = new Date().toISOString();
        const healed = {
            role: 'siswa',
            userId: acc.userId || acc.id,
            id: acc.id || acc.userId,
            siswaId: acc.siswaId || acc.id || acc.userId,
            studentId: acc.siswaId || acc.id || acc.userId,
            nama: acc.nama || acc.username || 'Siswa',
            name: acc.nama || acc.username || 'Siswa',
            username: acc.username || acc.nisn || '',
            nisn: acc.nisn || '',
            nis: acc.nis || '',
            classId: acc.classId || '',
            kelasId: acc.classId || '',
            className: acc.className || '',
            namaKelas: acc.className || '',
            schoolId: acc.schoolId || '',
            schoolName: acc.schoolName || '',
            healedBy: 'sl91',
            loginAt: nowIso
        };

        writeSessionEverywhere(healed);

        const targetRoute = state.detectedStudentRoute || '/siswa/dashboard';
        if (typeof window.navigateTo === 'function') {
            try { window.navigateTo(targetRoute); } catch (e) { window.location.hash = '#' + targetRoute; }
        } else {
            window.location.hash = '#' + targetRoute;
        }
        if (typeof window.handleRouteChange === 'function') {
            try { window.handleRouteChange(); } catch (e) {}
        }

        // Tunggu sebentar lalu cek apakah dashboard asli sudah benar-benar tampil
        await sleep(360);
        if (!isLoginScreenStillVisible()) {
            try { sessionStorage.removeItem(RELOAD_FLAG_KEY); } catch (e) {}
            if (typeof window.bk78InjectStudentActiveTestsWidget === 'function') {
                try { window.bk78InjectStudentActiveTestsWidget(); } catch (e) {}
            }
            return healed;
        }

        // Masih di layar Login: coba 1x reload bersih agar js/app.js membaca sesi dari awal
        let alreadyReloaded = false;
        try { alreadyReloaded = sessionStorage.getItem(RELOAD_FLAG_KEY) === '1'; } catch (e) {}

        if (!alreadyReloaded) {
            try { sessionStorage.setItem(RELOAD_FLAG_KEY, '1'); } catch (e) {}
            window.location.hash = '#' + targetRoute;
            window.location.reload();
            return healed;
        }

        // Jika sesudah 1x reload masih ditolak router app.js -> langsung buka Portal Siswa Terpadu Mandiri!
        try { sessionStorage.removeItem(RELOAD_FLAG_KEY); } catch (e) {}
        window.location.hash = '#' + targetRoute;
        renderFallbackStudentPortal(healed);
        return healed;
    }

    // =========================================================
    // 4. PENCEGAT & PENYELAMAT FORM LOGIN SISWA
    // =========================================================
    function isStudentLoginContext(formEl) {
        const path = getHashPath().toLowerCase();
        if (path.includes('siswa') || path.includes('student')) return true;
        if (path.includes('admin') || path.includes('kepsek')) return false;
        const scopeText = ((formEl?.closest('section, .card, .login-card, #app')?.textContent) || '').toLowerCase();
        if (scopeText.includes('login siswa') || scopeText.includes('portal siswa') || scopeText.includes('masuk siswa')) return true;
        const activeTab = document.querySelector('#app .active, #app [aria-selected="true"]');
        if (activeTab && /siswa|student/i.test(activeTab.textContent || '')) return true;
        return false;
    }

    function isNonStudentStrictContext(formEl) {
        const path = getHashPath().toLowerCase();
        if (path.includes('admin') || path.includes('kepsek')) return true;
        const activeTab = document.querySelector('#app .active, #app [aria-selected="true"]');
        if (activeTab && /(admin|kepsek|kepala sekolah)/i.test(activeTab.textContent || '')) return true;
        return false;
    }

    function sanitizeLoginInputs(container) {
        if (!container) return { userVal: '', passVal: '' };
        const uInp = container.querySelector('input[type="text"], input[type="email"], input:not([type])');
        const pInp = container.querySelector('input[type="password"], input[data-sl91-pwd="1"]');
        if (uInp && typeof uInp.value === 'string') {
            const trimmed = uInp.value.trim();
            if (uInp.value !== trimmed) uInp.value = trimmed;
        }
        if (pInp && typeof pInp.value === 'string') {
            const trimmedP = pInp.value.trim();
            if (pInp.value !== trimmedP) pInp.value = trimmedP;
        }
        return {
            userVal: uInp ? String(uInp.value || '').trim() : '',
            passVal: pInp ? String(pInp.value || '').trim() : ''
        };
    }

    async function watchAndRescueStudentLogin(rawUser, rawPass, studentCtx, strictNonStudent) {
        if (state.rescuing || !rawUser || !rawPass) return;
        state.rescuing = true;

        try {
            const startWait = Date.now();
            while (window._lg80State?.busy && (Date.now() - startWait) < 9500) {
                await sleep(90);
            }
            await sleep(280);

            // Jika sesi sudah aktif DAN layar login sudah benar-benar hilang -> selesai!
            if (hasActiveSession() && !isLoginScreenStillVisible()) return;
            if (strictNonStudent) return;

            let accounts = collectAllStudentAccounts();
            let result = matchStudentCredentials(rawUser, rawPass, accounts);

            if (result.status !== 'ok') {
                await deepCloudPull(5500);
                accounts = collectAllStudentAccounts();
                result = matchStudentCredentials(rawUser, rawPass, accounts);
            }

            if (hasActiveSession() && !isLoginScreenStillVisible()) return;

            if (result.status === 'ok' && result.account) {
                if (typeof window.showToast === 'function') {
                    window.showToast(`✅ Selamat datang, ${result.account.nama}! Membuka Portal Siswa...`, 'success');
                }
                await createHealedStudentSession(result.account);
                return;
            }

            if (result.status === 'wrong_password') {
                if (typeof window.showToast === 'function') {
                    window.showToast(`🔑 Username "${rawUser}" ditemukan, tetapi password belum cocok. Klik ikon 👁️ untuk cek huruf besar/kecil.`, 'warning');
                }
            } else if (studentCtx && result.status === 'not_found') {
                if (typeof window.showToast === 'function') {
                    window.showToast(`⚠️ Akun siswa "${rawUser}" belum ditemukan di Cloud sekolah. Pastikan Guru Kelas sudah menekan "☁️ Sinkron Akun" di menu Data Kelas.`, 'warning');
                }
            }
        } catch (err) {
            console.error('[Tahap 91.1 - Login Rescue]', err);
        } finally {
            state.rescuing = false;
        }
    }

    document.addEventListener('submit', (event) => {
        if (hasActiveSession() && !isLoginScreenStillVisible()) return;
        const formEl = event.target;
        if (!formEl || !formEl.querySelector('input[type="password"], input[data-sl91-pwd="1"]')) return;
        const { userVal, passVal } = sanitizeLoginInputs(formEl);
        if (!userVal || !passVal) return;
        watchAndRescueStudentLogin(userVal, passVal, isStudentLoginContext(formEl), isNonStudentStrictContext(formEl));
    }, true);

    document.addEventListener('click', (event) => {
        if (hasActiveSession() && !isLoginScreenStillVisible()) return;
        const btn = event.target?.closest?.('button[type="button"]');
        if (!btn || btn.classList.contains('sl91-eye-btn')) return;
        if (!/^(masuk|login|sign\s*in)/i.test((btn.textContent || '').trim())) return;

        const container = btn.closest('form, .login-card, .card, section, #app');
        if (!container || !container.querySelector('input[type="password"], input[data-sl91-pwd="1"]')) return;
        const { userVal, passVal } = sanitizeLoginInputs(container);
        if (!userVal || !passVal) return;
        watchAndRescueStudentLogin(userVal, passVal, isStudentLoginContext(container), isNonStudentStrictContext(container));
    }, true);

    // =========================================================
    // 5. MAGIC LINK & QR AUTO-LOGIN (#/siswa/magic?m=...)
    // =========================================================
    async function handleMagicLoginRoute() {
        const path = getHashPath().toLowerCase();
        if (path !== '/siswa/magic') return false;
        if (state.magicRunning) return true;
        state.magicRunning = true;

        const appEl = document.getElementById('app');
        const token = getHashQueryParam('m');
        const payload = decodeMagicToken(token);

        if (appEl) {
            appEl.innerHTML = `
                <div class="ks-setor-shell">
                    <div class="ks-setor-wrap" style="max-width:480px; padding-top:46px;">
                        <section class="ks-pf-card" style="text-align:center; padding:32px 24px;">
                            <div style="font-size:2.6rem; margin-bottom:10px;">🪪</div>
                            <h2 style="margin:0 0 8px;">Masuk Otomatis Portal Siswa</h2>
                            <p id="sl91-magic-msg" style="color:#475569; font-size:0.86rem; margin:0 0 14px;">
                                ⏳ Menyinkronkan data akun siswa dari Cloud sekolah...
                            </p>
                        </section>
                    </div>
                </div>
            `;
        }

        try {
            if (!payload || !payload.u || !payload.p) {
                throw new Error('Tautan atau QR Kartu Login tidak valid.');
            }

            let accounts = collectAllStudentAccounts();
            let res = matchStudentCredentials(payload.u, payload.p, accounts, payload.c || '');

            if (res.status !== 'ok') {
                await deepCloudPull(5500);
                accounts = collectAllStudentAccounts();
                res = matchStudentCredentials(payload.u, payload.p, accounts, payload.c || '');
            }

            if (res.status === 'ok' && res.account) {
                if (typeof window.showToast === 'function') {
                    window.showToast(`✅ Berhasil masuk sebagai ${res.account.nama}!`, 'success');
                }
                await createHealedStudentSession(res.account);
            } else {
                const msgEl = document.getElementById('sl91-magic-msg');
                if (msgEl) {
                    msgEl.innerHTML = `
                        <strong style="color:#b91c1c;">Kartu QR / Tautan ini sudah tidak cocok.</strong><br>
                        Kemungkinan Guru Kelas telah mengubah password atau belum menyinkronkan akun ke Cloud.<br><br>
                        <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/'">
                            ← Masuk Secara Manual
                        </button>
                    `;
                }
            }
        } catch (err) {
            const msgEl = document.getElementById('sl91-magic-msg');
            if (msgEl) {
                msgEl.innerHTML = `
                    <strong style="color:#b91c1c;">${esc(err.message || 'Gagal memproses tautan login.')}</strong><br><br>
                    <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/'">
                        ← Kembali ke Halaman Login
                    </button>
                `;
            }
        } finally {
            state.magicRunning = false;
        }
        return true;
    }

    // =========================================================
    // 6. UI LOGIN: TOMBOL MATA (👁️), ANTI-SPASI & CLEAN SWITCH
    // =========================================================
    function enhanceLoginFormUI() {
        const appEl = document.getElementById('app');
        if (!appEl) return;

        appEl.querySelectorAll('input[type="password"]').forEach(pwd => {
            if (pwd.dataset.sl91Enhanced === '1') return;
            pwd.dataset.sl91Enhanced = '1';
            pwd.dataset.sl91Pwd = '1';
            pwd.setAttribute('autocapitalize', 'none');
            pwd.setAttribute('autocorrect', 'off');
            pwd.setAttribute('spellcheck', 'false');

            const parent = pwd.parentElement;
            if (!parent) return;

            const wrap = document.createElement('div');
            wrap.className = 'sl91-pwd-wrap';
            parent.insertBefore(wrap, pwd);
            wrap.appendChild(pwd);

            const eye = document.createElement('button');
            eye.type = 'button';
            eye.className = 'sl91-eye-btn';
            eye.title = 'Tampilkan / Sembunyikan Password';
            eye.setAttribute('aria-label', 'Tampilkan Password');
            eye.textContent = '👁️';
            eye.onclick = (ev) => {
                ev.preventDefault();
                const isHidden = pwd.type === 'password';
                pwd.type = isHidden ? 'text' : 'password';
                eye.textContent = isHidden ? '🙈' : '👁️';
                pwd.focus();
            };
            wrap.appendChild(eye);

            const form = pwd.closest('form, .login-card, .card, section') || parent.parentElement;
            const uInp = form?.querySelector('input[type="text"], input[type="email"], input:not([type])');
            if (uInp && uInp.dataset.sl91UserEnhanced !== '1') {
                uInp.dataset.sl91UserEnhanced = '1';
                uInp.setAttribute('autocapitalize', 'none');
                uInp.setAttribute('autocorrect', 'off');
                uInp.setAttribute('spellcheck', 'false');
                uInp.addEventListener('blur', () => {
                    const t = String(uInp.value || '').trim();
                    if (uInp.value !== t) uInp.value = t;
                });
                uInp.addEventListener('paste', () => {
                    setTimeout(() => {
                        const t = String(uInp.value || '').trim();
                        if (uInp.value !== t) uInp.value = t;
                    }, 10);
                });
            }
        });
    }

    function injectStudentCleanSwitchButton() {
        const stu = getStudentSessionSafe();
        if (!stu) return;
        const barRight = document.querySelector('#sph85-bar-root .sph85-bar-right');
        if (!barRight || document.getElementById('btn-sl91-clean-switch')) return;

        const btn = document.createElement('button');
        btn.id = 'btn-sl91-clean-switch';
        btn.type = 'button';
        btn.className = 'sph85-ghost-btn';
        btn.title = 'Keluar bersih untuk berganti akun siswa lain di perangkat yang sama';
        btn.textContent = '🔄 Ganti Akun';
        btn.onclick = () => window.sl91CleanSwitchStudent();
        barRight.appendChild(btn);
    }

    window.sl91CleanSwitchStudent = function () {
        if (!confirm('Keluar dari akun siswa saat ini untuk berganti ke akun siswa lain?')) return;
        try {
            getAllKnownSessionKeys().forEach(k => localStorage.removeItem(k));
            sessionStorage.removeItem(RELOAD_FLAG_KEY);
            if (typeof EduDB !== 'undefined' && typeof EduDB.clearSession === 'function') {
                EduDB.clearSession();
            }
        } catch (e) {}
        if (typeof window.showToast === 'function') {
            window.showToast('🔄 Sesi dibersihkan. Silakan masuk dengan akun siswa berikutnya.', 'info');
        }
        window.location.hash = '#/';
        setTimeout(() => window.location.reload(), 120);
    };

    // Penjaga Anti-Bounce: jika ada sesi siswa aktif tetapi app.js melempar balik ke form Login -> buka Portal Siswa Mandiri
    function enforceStudentPortalIfBounced() {
        const path = getHashPath().toLowerCase();
        if (path.startsWith('/siswa/tes-bank') || path === '/siswa/magic') return;
        if (path.startsWith('/guru') || path.startsWith('/admin') || path.startsWith('/kepsek')) return;

        const stu = getStudentSessionSafe();
        if (!stu || stu.healedBy !== 'sl91') return;

        if (isLoginScreenStillVisible()) {
            renderFallbackStudentPortal(stu);
        }
    }

    // =========================================================
    // 7. PANEL DATA KELAS GURU: INDIKATOR CLOUD + KARTU QR LEGAL
    // =========================================================
    function isTeacherDataKelasRoute() {
        const p = getHashPath().toLowerCase();
        if (!p.startsWith('/guru')) return false;
        return /(data-?kelas|\/kelas$|\/siswa$|daftar-?siswa)/i.test(p);
    }

    function getClassStudentAccountsForTeacher() {
        const c = core();
        const sess = c?.getSession();
        if (!c || !sess) return null;
        const { school, allowedClasses } = c.getSchoolAndClasses(sess);
        const activeClass = allowedClasses[0] || { id: sess.classId || '', namaKelas: sess.className || 'Kelas' };
        const roster = c.getStudentsForClass(activeClass.id);
        const allAccs = collectAllStudentAccounts();

        const rows = roster.map(sw => {
            const hit = allAccs.find(a =>
                a.id === String(sw.id) ||
                a.siswaId === String(sw.id) ||
                (sw.nisn && a.nisn && a.nisn === String(sw.nisn)) ||
                (a.classId === activeClass.id && a.nama.toLowerCase() === String(sw.nama || '').toLowerCase())
            );
            return {
                id: sw.id,
                nama: sw.nama,
                nisn: sw.nisn || hit?.nisn || '',
                username: hit?.username || sw.username || '',
                password: hit?.password || sw.password || '',
                classId: activeClass.id,
                className: activeClass.namaKelas,
                schoolName: school.nama || ''
            };
        });

        const seenIds = new Set(rows.map(r => String(r.id)));
        allAccs
            .filter(a => a.classId === activeClass.id && a.username && !seenIds.has(String(a.id)))
            .forEach(a => rows.push({
                id: a.id,
                nama: a.nama,
                nisn: a.nisn,
                username: a.username,
                password: a.password,
                classId: activeClass.id,
                className: activeClass.namaKelas,
                schoolName: school.nama || ''
            }));

        return { school, activeClass, rows, readyCount: rows.filter(r => r.username && r.password).length };
    }

    function buildMagicUrlForStudent(row) {
        const base = window.location.origin + window.location.pathname;
        const token = encodeMagicToken({ u: row.username, p: row.password, c: row.classId });
        return `${base}#/siswa/magic?m=${encodeURIComponent(token)}`;
    }

    function injectTeacherDataKelasCloudBar() {
        if (!isTeacherDataKelasRoute()) {
            state.lastClassBarSig = '';
            return;
        }
        const info = getClassStudentAccountsForTeacher();
        if (!info) return;

        const target =
            document.querySelector('#app main') ||
            document.querySelector('#app .ks-setor-wrap') ||
            document.querySelector('#app .container') ||
            document.getElementById('app');
        if (!target) return;

        const sig = `${info.activeClass.id}|${info.rows.length}|${info.readyCount}|${state.lastCloudFlushAt}`;
        let bar = document.getElementById('sl91-teacher-cloud-bar');
        if (bar && state.lastClassBarSig === sig) return;
        state.lastClassBarSig = sig;

        if (!bar) {
            bar = document.createElement('section');
            bar.id = 'sl91-teacher-cloud-bar';
            bar.className = 'sl91-teacher-bar no-print';
            const topHdr = target.id === 'app' ? target.querySelector(':scope > header, :scope > .navbar, :scope > .topbar') : null;
            if (topHdr) topHdr.insertAdjacentElement('afterend', bar);
            else target.prepend(bar);
        }

        bar.innerHTML = `
            <div class="sl91-tb-left">
                <span class="sl91-cloud-ok">☁️ ${info.readyCount}/${info.rows.length} Akun Siswa Siap Login</span>
                <small>
                    ${state.lastCloudFlushAt ? `Tersinkron ke Cloud pukul ${esc(state.lastCloudFlushAt)} • ` : ''}
                    Cetak <strong>Kartu QR</strong> atau bagikan <strong>Link Login 1-Klik</strong> agar siswa tidak salah ketik di HP.
                </small>
            </div>
            <div class="sl91-tb-right">
                <button type="button" class="btn-sm btn-soft-success" onclick="window.sl91FlushTeacherAccountsNow()">
                    ☁️ Sinkron Akun ke Cloud
                </button>
                <button type="button" class="ks-btn-primary" style="padding:7px 13px; font-size:0.79rem;"
                    onclick="window.sl91BukaModalKartuQR()">
                    🪪 Kartu Login QR & Link (Legal)
                </button>
            </div>
        `;
    }

    window.sl91FlushTeacherAccountsNow = async function () {
        const ok = await instantCloudFlush(5000);
        if (typeof window.showToast === 'function') {
            window.showToast(
                ok ? '☁️ Seluruh akun siswa berhasil disinkronkan ke Cloud — siswa sudah bisa langsung login!' : 'Sinkronisasi Cloud selesai diperiksa.',
                ok ? 'success' : 'info'
            );
        }
        state.lastClassBarSig = '';
        injectTeacherDataKelasCloudBar();
    };

    window.sl91TutupModal = function () {
        const root = document.getElementById('sl91-modal-root');
        if (root) root.remove();
    };

    window.sl91CopyMagicLink = function (idx) {
        const rows = window._sl91ModalRows || [];
        const r = rows[idx];
        if (!r) return;
        const url = buildMagicUrlForStudent(r);
        const msg = `Kartu Login Portal Siswa\nNama: ${r.nama} (${r.className})\nUsername: ${r.username}\nPassword: ${r.password}\n\nLink Masuk 1-Klik:\n${url}`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(msg).then(() => {
                if (typeof window.showToast === 'function') showToast(`🔗 Link & info login ${r.nama} berhasil disalin! Siap kirim ke WA.`, 'success');
            }).catch(() => prompt('Salin link login berikut:', url));
        } else {
            prompt('Salin link login berikut:', url);
        }
    };

    window.sl91BukaModalKartuQR = function () {
        const info = getClassStudentAccountsForTeacher();
        if (!info) return;
        const readyRows = info.rows.filter(r => r.username && r.password);
        window._sl91ModalRows = readyRows;

        let root = document.getElementById('sl91-modal-root');
        if (!root) {
            root = document.createElement('div');
            root.id = 'sl91-modal-root';
            document.body.appendChild(root);
        }

        root.innerHTML = `
            <div class="modal-backdrop" onclick="window.sl91TutupModal()">
                <div class="modal-box adm-modal-compact" style="max-width:740px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#dcfce7; color:#166534;">KARTU AKSES SISWA & MAGIC LINK</span>
                            <h3>🪪 Kartu Login QR — ${esc(info.activeClass.namaKelas)} (${readyRows.length} Akun)</h3>
                            <p>Bagikan tautan 1-klik lewat WA atau cetak kartu QR (kertas Legal Portrait, putih bersih hemat tinta).</p>
                        </div>
                        <button type="button" class="modal-close" onclick="window.sl91TutupModal()">✕</button>
                    </div>

                    <div class="adm-modal-scroll">
                        ${readyRows.length === 0 ? `
                            <div class="ks-pf-empty-box" style="padding:24px; text-align:center;">
                                Belum ada akun siswa (username & password) yang dibuat di kelas ini. Buat/Generate akun siswa terlebih dahulu lalu klik <strong>☁️ Sinkron Akun ke Cloud</strong>.
                            </div>
                        ` : `
                            <div class="al82-table-scroll">
                                <table class="data-table al82-mini-table">
                                    <thead>
                                        <tr>
                                            <th style="width:36px;" class="col-center">No</th>
                                            <th>Nama Siswa</th>
                                            <th>Username</th>
                                            <th>Password</th>
                                            <th class="col-center" style="width:140px;">Magic Link WA</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${readyRows.map((r, i) => `
                                            <tr>
                                                <td class="col-center">${i + 1}</td>
                                                <td><strong>${esc(r.nama)}</strong></td>
                                                <td><code>${esc(r.username)}</code></td>
                                                <td><code>${esc(r.password)}</code></td>
                                                <td class="col-center">
                                                    <button type="button" class="btn-sm btn-soft-primary" onclick="window.sl91CopyMagicLink(${i})">
                                                        🔗 Salin Link
                                                    </button>
                                                </td>
                                            </tr>
                                        `).join('')}
                                    </tbody>
                                </table>
                            </div>
                        `}
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="window.sl91TutupModal()">Tutup</button>
                        ${readyRows.length > 0 ? `
                            <button type="button" class="btn btn-primary" onclick="window.sl91PrintKartuQRLegal()">
                                🖨️ Cetak Kartu QR (Legal Portrait)
                            </button>
                        ` : ''}
                    </div>
                </div>
            </div>
        `;
    };

    window.sl91PrintKartuQRLegal = function () {
        const info = getClassStudentAccountsForTeacher();
        const readyRows = (info?.rows || []).filter(r => r.username && r.password);
        if (readyRows.length === 0) return;

        instantCloudFlush(3500);

        const cardsHtml = readyRows.map((r, idx) => {
            const magicUrl = buildMagicUrlForStudent(r);
            const qrSrc = `https://api.qrserver.com/v1/create-qr-code/?size=120x120&margin=1&ecc=M&data=${encodeURIComponent(magicUrl)}`;
            return `
                <div class="sl91-pcard">
                    <div class="sl91-pcard-info">
                        <div class="sl91-pcard-top">KARTU LOGIN PORTAL SISWA • #${idx + 1}</div>
                        <div class="sl91-pcard-name">${esc(r.nama)}</div>
                        <div class="sl91-pcard-sub">${esc(r.schoolName)} • ${esc(r.className)}</div>
                        <table class="sl91-cred-tbl">
                            <tr><td>Username</td><td>: <strong>${esc(r.username)}</strong></td></tr>
                            <tr><td>Password</td><td>: <strong>${esc(r.password)}</strong></td></tr>
                        </table>
                        <div class="sl91-pcard-foot">Scan QR di kanan untuk masuk 1-klik tanpa ketik.</div>
                    </div>
                    <div class="sl91-pcard-qr">
                        <img src="${qrSrc}" alt="QR ${esc(r.username)}" width="86" height="86"
                            onerror="this.style.display='none'; this.nextElementSibling.style.display='flex';">
                        <div class="sl91-qr-fallback" style="display:none;">Gunakan<br>Username &<br>Password</div>
                    </div>
                </div>
            `;
        }).join('');

        const docHtml = `
            <!DOCTYPE html>
            <html lang="id">
            <head>
                <meta charset="UTF-8">
                <title>Kartu Login Siswa — ${esc(info.activeClass.namaKelas)}</title>
                <style>
                    @page { size: 8.5in 14in portrait; margin: 10mm; }
                    * { box-sizing: border-box; }
                    body { margin: 0; font-family: Arial, sans-serif; background: #ffffff; color: #0f172a; }
                    .sl91-phead { text-align: center; margin-bottom: 10px; padding-bottom: 6px; border-bottom: 1.5px solid #334155; }
                    .sl91-phead h2 { margin: 0; font-size: 12.5pt; }
                    .sl91-phead p  { margin: 3px 0 0; font-size: 9pt; color: #334155; }
                    .sl91-pgrid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
                    .sl91-pcard {
                        border: 1.2px solid #334155;
                        border-radius: 6px;
                        padding: 8px 10px;
                        background: #ffffff;
                        display: flex;
                        align-items: center;
                        justify-content: space-between;
                        gap: 8px;
                        page-break-inside: avoid;
                        break-inside: avoid;
                    }
                    .sl91-pcard-info { flex: 1; min-width: 0; }
                    .sl91-pcard-top  { font-size: 7pt; font-weight: 700; letter-spacing: 0.04em; color: #334155; margin-bottom: 2px; }
                    .sl91-pcard-name { font-size: 10.5pt; font-weight: 800; color: #0f172a; margin-bottom: 2px; }
                    .sl91-pcard-sub  { font-size: 7.5pt; color: #475569; margin-bottom: 5px; }
                    .sl91-cred-tbl   { border-collapse: collapse; font-size: 8.5pt; }
                    .sl91-cred-tbl td { padding: 1px 4px 1px 0; }
                    .sl91-pcard-foot { margin-top: 5px; font-size: 6.8pt; color: #475569; }
                    .sl91-pcard-qr   { width: 88px; height: 88px; flex-shrink: 0; display: flex; align-items: center; justify-content: center; border: 1px solid #cbd5e1; border-radius: 4px; background: #ffffff; }
                    .sl91-qr-fallback { width: 100%; height: 100%; align-items: center; justify-content: center; text-align: center; font-size: 7pt; color: #475569; }
                </style>
            </head>
            <body>
                <div class="sl91-phead">
                    <h2>KARTU LOGIN PORTAL SISWA — ${esc(info.activeClass.namaKelas)}</h2>
                    <p>${esc(info.school.nama)} • Total ${readyRows.length} Kartu Akses (Gunting mengikuti garis kotak)</p>
                </div>
                <div class="sl91-pgrid">${cardsHtml}</div>
                <script>
                    window.onload = function() { setTimeout(function() { window.print(); }, 550); };
                <\/script>
            </body>
            </html>
        `;

        const w = window.open('', '_blank');
        if (w) {
            w.document.open();
            w.document.write(docHtml);
            w.document.close();
        } else if (typeof window.showToast === 'function') {
            showToast('Izinkan popup browser untuk mencetak Kartu Login QR.', 'warning');
        }
    };

    document.addEventListener('click', (event) => {
        if (!isTeacherDataKelasRoute()) return;
        const btn = event.target?.closest?.('button');
        if (!btn) return;
        const txt = (btn.textContent || '').toLowerCase();
        if (/generate|buat akun|simpan|reset|tambah siswa/i.test(txt)) {
            setTimeout(() => {
                instantCloudFlush(4000).then(() => {
                    state.lastClassBarSig = '';
                    injectTeacherDataKelasCloudBar();
                });
            }, 350);
        }
    }, false);

    // =========================================================
    // 8. DIAGNOSTIK CONSOLE & HOOK ROUTER
    // =========================================================
    window.sl91InspectLogin = function (testUsername = '') {
        const accs = collectAllStudentAccounts();
        console.log('=== DIAGNOSTIK TAHAP 91.1 (STUDENT LOGIN RESCUE) ===');
        console.log(`Total akun siswa terdeteksi lintas sumber: ${accs.length}`);
        if (testUsername) {
            const uLow = String(testUsername).trim().toLowerCase();
            const hits = accs.filter(a =>
                a.username.toLowerCase() === uLow ||
                a.nisn.toLowerCase() === uLow ||
                a.nama.toLowerCase().includes(uLow)
            );
            console.table(hits.map(h => ({
                nama: h.nama,
                username: h.username,
                punyaPassword: Boolean(h.password),
                className: h.className || h.classId,
                sumber: h.sources.join(', ')
            })));
            return hits;
        }
        console.table(accs.slice(0, 25).map(a => ({
            nama: a.nama,
            username: a.username,
            punyaPassword: Boolean(a.password),
            className: a.className || a.classId,
            sumber: a.sources.join(', ')
        })));
        return accs;
    };

    // Diagnostik Router & Key Sesi di Console (F12): ketik sl91DebugAppRouter()
    window.sl91DebugAppRouter = async function () {
        await discoverAppSessionAndRoute();
        const info = {
            hashSekarang: window.location.hash,
            ruteSiswaDipakai: state.detectedStudentRoute,
            semuaRuteSiswaDiApp: state.detectedStudentRoutes.join(', ') || '(tidak ditemukan)',
            keySesiTerdeteksi: state.detectedSessionKeys.join(', '),
            adaSesiSiswaAktif: Boolean(getStudentSessionSafe()),
            layarLoginMasihTampil: isLoginScreenStillVisible()
        };
        console.table([info]);
        return info;
    };

    function tickUI() {
        const p = getHashPath().toLowerCase();
        if (p === '/siswa/magic') {
            handleMagicLoginRoute();
            return;
        }
        enhanceLoginFormUI();
        injectStudentCleanSwitchButton();
        injectTeacherDataKelasCloudBar();
    }

    window.addEventListener('hashchange', (event) => {
        if (getHashPath().toLowerCase() === '/siswa/magic') {
            event.stopImmediatePropagation();
            handleMagicLoginRoute();
            return;
        }
        state.lastClassBarSig = '';
        setTimeout(() => {
            tickUI();
            enforceStudentPortalIfBounced();
        }, 260);
    }, true);

    window.addEventListener('DOMContentLoaded', () => {
        discoverAppSessionAndRoute();

        if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isSl91Wrapped) {
            const origRoute = window.handleRouteChange;
            window.handleRouteChange = function (...args) {
                if (getHashPath().toLowerCase() === '/siswa/magic') {
                    return handleMagicLoginRoute();
                }
                const res = origRoute.apply(this, args);
                setTimeout(() => {
                    tickUI();
                    enforceStudentPortalIfBounced();
                }, 260);
                return res;
            };
            window.handleRouteChange._isSl91Wrapped = true;
        }

        const obs = new MutationObserver(() => {
            if (state._obsTimer) clearTimeout(state._obsTimer);
            state._obsTimer = setTimeout(tickUI, 140);
        });
        obs.observe(document.body, { childList: true, subtree: true });

        setTimeout(() => {
            tickUI();
            // Jika baru saja reload 1x dari createHealedStudentSession, langsung evaluasi anti-bounce
            let wasReloaded = false;
            try { wasReloaded = sessionStorage.getItem(RELOAD_FLAG_KEY) === '1'; } catch (e) {}
            if (wasReloaded) {
                try { sessionStorage.removeItem(RELOAD_FLAG_KEY); } catch (e) {}
            }
            enforceStudentPortalIfBounced();
        }, 550);
    });
})();
