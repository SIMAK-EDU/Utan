/* =========================================================
   TAHAP 92.5: STRICT STUDENT LOGIN MATCH (ANTI A -> B) +
   SUPABASE DIRECT ACCOUNTS & CBT SUBMISSIONS
   (js/supabase-siswa-direct.js)
   - LOGIN SISWA LANGSUNG COCOK PERSIS USERNAME/NISN (TANPA BALAPAN app.js)
   - RESET SESI LAMA OTOMATIS SEBELUM LOGIN AKUN BARU
   - ANTI-MERGING NISN KOSONG ("-", "0") PADA MIGRASI SUPABASE
   - TAMPILAN PORTAL (92.2) & PELENGKAP JADWAL (93) TETAP UTUH
   - DIAGNOSTIK CONSOLE: sb92Inspect('username_opsional')
   ========================================================= */

(function initSupabaseSiswaDirectTahap92_5() {
    if (window._sb92Initialized) return;
    window._sb92Initialized = true;

    const DIRECT_SESSION_KEY = 'simak_local_siswa_sess_v2';
    const LEGACY_LEAKED_KEY  = 'edusmart_siswa_direct_v1';
    const TBL_ACCOUNTS       = 'portal_student_accounts';
    const TBL_SUBMISSIONS    = 'portal_cbt_submissions';

    const state = {
        loggingIn: false,
        migrating: false,
        lastLoginAttemptAt: 0,
        pendingLoginUser: '',
        activeTab: 'aktif',     // 'aktif' | 'selesai' | 'nilai'
        filterMapel: 'all',
        isPulling: false,
        lastCheckText: '',
        lastPullAt: 0,
        lastMigratedInfo: '',
        lastPullTestKey: '',
        lastPullTestAt: 0,
        cbtHooksInstalled: false,
        routeWrapped: false,
        lastGuruBarSig: '',
        pollTimer: 0
    };
    window._sb92State = state;

    const prevSetItem = Storage.prototype.setItem;

    function silenceTahap91LoginLoop() {
        if (window._sl91State && typeof window._sl91State === 'object') {
            window._sl91State.rescuing = true;
            window._sl91State.magicRunning = true;
        }
    }
    silenceTahap91LoginLoop();

    // =========================================================
    // 1. INJEKSI CSS OVERLAY MANDIRI (RESPONSIF HP & DESKTOP)
    // =========================================================
    function ensureOverlayStyles() {
        if (document.getElementById('sb92-overlay-css')) return;
        const style = document.createElement('style');
        style.id = 'sb92-overlay-css';
        style.textContent = `
            body.sb92-overlay-open {
                overflow: hidden !important;
                padding-top: 0 !important;
            }
            body.sb92-overlay-open #sph85-bar-root {
                display: none !important;
            }
            #sb92-portal-overlay {
                position: fixed;
                inset: 0;
                z-index: 1250;
                background: #f1f5f9;
                overflow-y: auto;
                -webkit-overflow-scrolling: touch;
                font-family: inherit;
                color: #0f172a;
            }
            .sb92-top-alert {
                background: linear-gradient(135deg, #1d4ed8, #4f46e5);
                color: #ffffff;
                padding: 12px 15px;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                flex-wrap: wrap;
                border-radius: 13px;
                margin-bottom: 12px;
                box-shadow: 0 6px 18px rgba(37, 99, 235, 0.22);
            }
            .sb92-top-alert strong { display: block; font-size: 0.92rem; }
            .sb92-top-alert span   { font-size: 0.77rem; opacity: 0.92; }
            .sb92-top-cta {
                padding: 8px 15px;
                border-radius: 10px;
                border: none;
                background: #ffffff;
                color: #1d4ed8;
                font-size: 0.82rem;
                font-weight: 800;
                cursor: pointer;
                box-shadow: 0 2px 8px rgba(15, 23, 42, 0.16);
            }
            .sb92-top-cta:hover { background: #eff6ff; }
            .sb92-cloud-badge {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 4px 10px;
                border-radius: 999px;
                background: #ecfdf5;
                color: #065f46;
                border: 1px solid #a7f3d0;
                font-size: 0.72rem;
                font-weight: 800;
            }
            .sb92-welcome-card {
                margin-bottom: 12px;
                padding: 13px 16px;
                border-radius: 14px;
                background: linear-gradient(135deg, #ffffff 0%, #eff6ff 100%);
                border: 1.5px solid #bfdbfe;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                flex-wrap: wrap;
            }
            @media (max-width: 640px) {
                #sb92-portal-overlay .ks-setor-topbar-inner { padding: 8px 12px; }
                #sb92-portal-overlay .ks-setor-wrap { padding: 10px 10px 36px; }
                #sb92-portal-overlay .sph85-dash-panel { padding: 12px; }
                .sb92-top-cta { width: 100%; text-align: center; }
            }
            @media print {
                #sb92-portal-overlay { display: none !important; }
            }
        `;
        document.head.appendChild(style);
    }

    // =========================================================
    // 2. KONEKSI REST SUPABASE OTOMATIS (BACA cloud-config.js)
    // =========================================================
    function getSupabaseCreds() {
        const cfg = window.PORTAL_CLOUD_CONFIG || window.CLOUD_CONFIG || window.SUPABASE_CONFIG || {};
        const url = String(
            cfg.url || cfg.supabaseUrl || cfg.SUPABASE_URL ||
            window.SUPABASE_URL || ''
        ).trim().replace(/\/+$/, '');
        const key = String(
            cfg.anonKey || cfg.key || cfg.supabaseAnonKey || cfg.supabaseKey ||
            cfg.SUPABASE_ANON_KEY || window.SUPABASE_ANON_KEY || ''
        ).trim();
        if (!url || !key) return null;
        return { url, key };
    }

    async function sbRest(method, table, queryStr = '', bodyObj = null, extraHeaders = {}) {
        const creds = getSupabaseCreds();
        if (!creds) return { ok: false, status: 0, error: 'Konfigurasi Supabase belum terbaca.', data: null };

        const endpoint = `${creds.url}/rest/v1/${table}${queryStr ? '?' + queryStr : ''}`;
        const headers = {
            apikey: creds.key,
            Authorization: `Bearer ${creds.key}`,
            ...extraHeaders
        };
        const init = { method, headers };

        if (bodyObj !== null && bodyObj !== undefined) {
            headers['Content-Type'] = 'application/json';
            init.body = JSON.stringify(bodyObj);
        }

        try {
            const resp = await fetch(endpoint, init);
            const text = await resp.text();
            let data = null;
            try { data = text ? JSON.parse(text) : null; } catch { data = text; }
            if (!resp.ok) {
                return {
                    ok: false,
                    status: resp.status,
                    error: (data && (data.message || data.hint || data.details)) || `HTTP ${resp.status}`,
                    data
                };
            }
            return { ok: true, status: resp.status, data };
        } catch (err) {
            return { ok: false, status: 0, error: err?.message || 'Koneksi jaringan terputus.', data: null };
        }
    }

    // =========================================================
    // 3. HELPER UMUM, NORMALISASI & VALIDASI IDENTITAS PERSIS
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

    function getHashPath() {
        return (String(window.location.hash || '').replace(/^#/, '').split('?')[0] || '/').trim();
    }

    function todayISO() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function formatTanggalId(iso) {
        const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return String(iso || '-');
        const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        return `${parseInt(m[3], 10)} ${bln[parseInt(m[2], 10) - 1] || m[2]} ${m[1]}`;
    }

    function formatClock(isoStr) {
        if (!isoStr) return '-';
        try {
            const d = new Date(isoStr);
            if (isNaN(d.getTime())) return '-';
            return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        } catch (e) {
            return '-';
        }
    }

    function normText(str) {
        return String(str || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function normClassName(str) {
        let s = normText(str).replace(/\bkelas\b/g, '').replace(/\bkls\b/g, '').trim();
        [[/\bvi\b/g, '6'], [/\bv\b/g, '5'], [/\biv\b/g, '4'], [/\biii\b/g, '3'], [/\bii\b/g, '2'], [/\bi\b/g, '1']]
            .forEach(([rx, num]) => { s = s.replace(rx, num); });
        return s.replace(/\s+/g, '');
    }

    function isValidNisn(val) {
        const s = String(val || '').trim();
        return /^\d{6,}$/.test(s) && !/^0+$/.test(s);
    }

    function readRaw(key, fallback) {
        try {
            if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
                const v = EduDB.getRaw(key, null);
                if (v !== null && v !== undefined) return v;
            }
            const raw = localStorage.getItem('edusmart_' + key) || localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function isStudentRole(r) {
        const s = String(r || '').toLowerCase().trim();
        return s === 'siswa' || s === 'student';
    }

    function isStaffRole(r) {
        const s = String(r || '').toLowerCase().trim();
        return ['admin', 'guru', 'guru_kelas', 'guru_mapel', 'kepsek', 'kepala_sekolah', 'operator'].includes(s);
    }

    function getStaffSessionActive() {
        try {
            if (typeof window.PortalCloudDB?.isAdminSession === 'function' && window.PortalCloudDB.isAdminSession()) {
                return true;
            }
            for (const k of ['edusmart_session', 'session', 'portal_session', 'currentUser']) {
                const raw = localStorage.getItem(k);
                if (!raw) continue;
                const obj = JSON.parse(raw);
                if (obj && isStaffRole(obj.role || obj.peran)) return true;
            }
        } catch (e) {}
        return false;
    }

    function normalizeStudentSessionObject(rawObj) {
        const id = String(rawObj.student_id || rawObj.siswaId || rawObj.studentId || rawObj.id || rawObj.userId || rawObj.student_key || rawObj.username || '').trim();
        const nama = String(rawObj.nama || rawObj.name || rawObj.fullName || rawObj.username || 'Siswa').trim();
        const classId = String(rawObj.class_id || rawObj.classId || rawObj.kelasId || rawObj.idKelas || '').trim();
        const className = String(rawObj.class_name || rawObj.className || rawObj.namaKelas || rawObj.kelas || '').trim();
        const schoolId = String(rawObj.school_id || rawObj.schoolId || rawObj.sekolahId || '').trim();
        const schoolName = String(rawObj.school_name || rawObj.schoolName || rawObj.namaSekolah || '').trim();

        return {
            role: 'siswa',
            userId: id,
            id,
            siswaId: id,
            studentId: id,
            nama,
            name: nama,
            username: String(rawObj.username || '').trim(),
            nisn: String(rawObj.nisn || rawObj.nis || '').trim(),
            classId,
            kelasId: classId,
            className,
            namaKelas: className,
            schoolId,
            schoolName,
            source: rawObj.source || 'supabase_direct_925',
            loginAt: rawObj.loginAt || new Date().toISOString()
        };
    }

    function sessionMatchesTypedUser(sessObj, typedUser) {
        const exp = String(typedUser || '').trim().toLowerCase();
        if (!exp || !sessObj) return false;
        const expNoZero = /^\d{4,}$/.test(exp) ? exp.replace(/^0+/, '') : '';
        const u = String(sessObj.username || '').trim().toLowerCase();
        const n = String(sessObj.nisn || '').trim().toLowerCase();
        if (u && (u === exp || (expNoZero && /^\d{4,}$/.test(u) && u.replace(/^0+/, '') === expNoZero))) return true;
        if (isValidNisn(n) && (n === exp || (expNoZero && n.replace(/^0+/, '') === expNoZero))) return true;
        return false;
    }

    function getAnyStudentSession() {
        if (getStaffSessionActive()) return null;
        const keys = [DIRECT_SESSION_KEY, 'edusmart_session', 'session', 'portal_session', 'currentUser'];
        for (const k of keys) {
            try {
                const raw = localStorage.getItem(k);
                if (!raw || raw[0] !== '{') continue;
                const obj = JSON.parse(raw);
                if (obj && isStudentRole(obj.role || obj.peran) && (obj.nama || obj.name || obj.username || obj.siswaId || obj.id)) {
                    return normalizeStudentSessionObject(obj);
                }
            } catch (e) {}
        }
        return null;
    }

    function saveDirectStudentSession(rawObj) {
        const sessObj = normalizeStudentSessionObject(rawObj);
        // Pastikan firewall Tahap 94.2 mengizinkan akun tepat ini
        if (typeof window.sf94PrepareFreshLogin === 'function') {
            window.sf94PrepareFreshLogin(sessObj.username || sessObj.nisn || '');
        }
        const json = JSON.stringify(sessObj);
        [DIRECT_SESSION_KEY, 'edusmart_session', 'session'].forEach(k => {
            try { prevSetItem.call(window.localStorage, k, json); } catch (e) {}
        });
        return sessObj;
    }

    function clearDirectStudentSession(alsoCloseOverlay = true) {
        [DIRECT_SESSION_KEY, LEGACY_LEAKED_KEY, 'edusmart_session', 'session', 'portal_session', 'currentUser'].forEach(k => {
            try { localStorage.removeItem(k); } catch (e) {}
        });
        try {
            if (typeof EduDB !== 'undefined' && typeof EduDB.clearSession === 'function') {
                EduDB.clearSession();
            }
        } catch (e) {}
        if (alsoCloseOverlay) closeOverlay();
    }

    function matchPasswordLoose(inputRaw, storedRaw) {
        const a = String(inputRaw ?? '').trim();
        const b = String(storedRaw ?? '').trim();
        if (!a || !b) return false;
        if (a === b) return true;
        if (/^\d{4,}$/.test(a) && /^\d{4,}$/.test(b)) {
            if (a.replace(/^0+/, '') === b.replace(/^0+/, '')) return true;
        }
        return false;
    }

    function isStudentDashboardRoute(path) {
        const p = String(path || '').toLowerCase().replace(/\/+$/, '');
        return p === '/siswa/dashboard' || p === '/siswa/portal' || p === '/siswa';
    }

    // Tangkap sesi siswa yang ditulis app.js HANYA jika cocok dengan username yang baru diketik!
    if (!Storage.prototype.setItem._isSb925Wrapped) {
        Storage.prototype.setItem = function (key, val) {
            const kStr = String(key || '');
            if (this === window.localStorage && kStr === LEGACY_LEAKED_KEY) return;

            const res = prevSetItem.call(this, key, val);
            try {
                if (this === window.localStorage && kStr !== DIRECT_SESSION_KEY && /sess|user/i.test(kStr)) {
                    const s = String(val || '');
                    if (s.startsWith('{') && (s.includes('"role"') || s.includes('"peran"'))) {
                        const obj = JSON.parse(s);
                        if (obj && isStaffRole(obj.role || obj.peran)) {
                            closeOverlay();
                        } else if (obj && isStudentRole(obj.role || obj.peran)) {
                            const justTriedLogin = (Date.now() - state.lastLoginAttemptAt) < 12000;
                            const matchesTyped = state.pendingLoginUser && sessionMatchesTypedUser(obj, state.pendingLoginUser);
                            if (justTriedLogin && matchesTyped) {
                                const norm = normalizeStudentSessionObject({ ...obj, source: 'app_session_synced_925' });
                                prevSetItem.call(window.localStorage, DIRECT_SESSION_KEY, JSON.stringify(norm));
                                setTimeout(() => {
                                    if (!isStudentDashboardRoute(getHashPath())) {
                                        window.location.hash = '#/siswa/dashboard';
                                    }
                                    if (shouldShowStudentOverlay()) {
                                        renderStudentOverlay();
                                        window.sb92RefreshStudentData(false);
                                    }
                                }, 40);
                            }
                        }
                    }
                }
            } catch (e) {}
            return res;
        };
        Storage.prototype.setItem._isSb925Wrapped = true;
    }

    // =========================================================
    // 4. PEMINDAI AKUN SISWA BERSIH (ANTI-MERGE NISN KOSONG) & DIRECT QUERY
    // =========================================================
    function scanCleanLocalStudentAccounts() {
        const classMeta = new Map();
        const schoolMeta = new Map();
        const skipRx = /session|guru_item_bank|guru_pdf_soal_bank|guru_cbt_tests|guru_rekap|guru_bank|gp79_|sb-/i;

        // Pass 1: meta sekolah & kelas
        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i) || '';
                if (skipRx.test(k) || !/school|sekolah|class|kelas|db|data/i.test(k)) continue;
                const raw = localStorage.getItem(k);
                if (!raw || (raw[0] !== '[' && raw[0] !== '{')) continue;
                let p;
                try { p = JSON.parse(raw); } catch { continue; }
                const regClass = (cl, sid = '', sNama = '') => {
                    if (!cl || typeof cl !== 'object' || !cl.id) return;
                    const cid = String(cl.id);
                    const prev = classMeta.get(cid) || {};
                    classMeta.set(cid, {
                        id: cid,
                        namaKelas: String(cl.namaKelas || cl.nama || cl.name || prev.namaKelas || '').trim(),
                        schoolId: String(cl.schoolId || cl.sekolahId || sid || prev.schoolId || '').trim(),
                        schoolName: String(cl.schoolName || cl.namaSekolah || sNama || prev.schoolName || '').trim()
                    });
                };
                const regSchool = (sc) => {
                    if (!sc || typeof sc !== 'object' || !sc.id) return;
                    const sid = String(sc.id);
                    const sNama = String(sc.nama || sc.name || sc.namaSekolah || '').trim();
                    if (sNama || !schoolMeta.has(sid)) schoolMeta.set(sid, { id: sid, nama: sNama || schoolMeta.get(sid)?.nama || '' });
                    (sc.classes || sc.kelas || []).forEach(cl => regClass(cl, sid, sNama));
                };
                if (Array.isArray(p)) {
                    if (/school|sekolah/i.test(k)) p.forEach(regSchool);
                    if (/class|kelas/i.test(k)) p.forEach(cl => regClass(cl));
                } else if (p && typeof p === 'object') {
                    if (Array.isArray(p.schools)) p.schools.forEach(regSchool);
                    if (Array.isArray(p.classes)) p.classes.forEach(cl => regClass(cl));
                }
            }
        } catch (e) {}

        classMeta.forEach(cm => {
            if (cm.schoolId && !cm.schoolName && schoolMeta.has(cm.schoolId)) {
                cm.schoolName = schoolMeta.get(cm.schoolId).nama;
            }
        });

        // Pass 2: kumpulkan akun siswa (kunci unik HANYA dari username atau classId+studentId, TIDAK PERNAH NISN kosong!)
        const byKey = new Map();
        const ingest = (rec, ctx = {}) => {
            if (!rec || typeof rec !== 'object') return;
            const roleStr = String(rec.role || rec.peran || ctx.assumedRole || '').toLowerCase().trim();
            if (roleStr && !isStudentRole(roleStr)) return;

            const username = String(rec.username || rec.user || rec.loginUser || rec.akun?.username || '').trim();
            const password = String(rec.password ?? rec.pass ?? rec.sandi ?? rec.pin ?? rec.kodeAkses ?? rec.akun?.password ?? '').trim();
            const nama = String(rec.nama || rec.name || rec.namaSiswa || rec.fullName || '').trim();
            const rawNisn = String(rec.nisn || '').trim();
            const nisn = isValidNisn(rawNisn) ? rawNisn : '';
            const id = String(rec.siswaId || rec.studentId || rec.id || rec.userId || '').trim();
            const classId = String(rec.classId || rec.kelasId || rec.idKelas || ctx.classId || '').trim();

            if (!username) return; // Akun login wajib punya username
            const cm = classMeta.get(classId) || {};
            const schoolId = String(rec.schoolId || rec.sekolahId || ctx.schoolId || cm.schoolId || '').trim();
            const className = String(rec.className || rec.namaKelas || rec.kelas || ctx.className || cm.namaKelas || '').trim();
            const schoolName = String(rec.schoolName || rec.namaSekolah || ctx.schoolName || cm.schoolName || schoolMeta.get(schoolId)?.nama || '').trim();

            const k = `${classId || 'any'}::${username.toLowerCase()}`;
            const prev = byKey.get(k) || {};
            byKey.set(k, {
                id: id || prev.id || username,
                siswaId: id || prev.siswaId || username,
                userId: id || prev.userId || username,
                nama: nama || prev.nama || username,
                username,
                password: password || prev.password || '',
                nisn: nisn || prev.nisn || '',
                classId: classId || prev.classId || '',
                className: className || prev.className || '',
                schoolId: schoolId || prev.schoolId || '',
                schoolName: schoolName || prev.schoolName || ''
            });
        };

        const walk = (obj, srcKey, ctx = {}) => {
            if (!obj) return;
            if (Array.isArray(obj)) {
                obj.forEach(item => {
                    if (!item || typeof item !== 'object') return;
                    if (Array.isArray(item.students) || Array.isArray(item.siswa) || Array.isArray(item.daftarSiswa)) {
                        const subCtx = {
                            assumedRole: 'siswa',
                            classId: String(item.id || item.classId || ctx.classId || ''),
                            className: String(item.namaKelas || item.nama || item.name || ctx.className || ''),
                            schoolId: String(item.schoolId || item.sekolahId || ctx.schoolId || ''),
                            schoolName: String(item.schoolName || ctx.schoolName || '')
                        };
                        (item.students || item.siswa || item.daftarSiswa || []).forEach(sw => ingest(sw, subCtx));
                        return;
                    }
                    if (Array.isArray(item.classes) || Array.isArray(item.kelas)) {
                        walk(item.classes || item.kelas, srcKey, { schoolId: String(item.id || ''), schoolName: String(item.nama || '') });
                        return;
                    }
                    ingest(item, ctx);
                });
                return;
            }
            if (typeof obj === 'object') {
                if (Array.isArray(obj.users)) walk(obj.users, srcKey, {});
                if (Array.isArray(obj.students)) walk(obj.students, srcKey, { assumedRole: 'siswa' });
                if (Array.isArray(obj.siswa)) walk(obj.siswa, srcKey, { assumedRole: 'siswa' });
                if (Array.isArray(obj.studentAccounts)) walk(obj.studentAccounts, srcKey, { assumedRole: 'siswa' });
                if (Array.isArray(obj.classes)) walk(obj.classes, srcKey, {});
                if (Array.isArray(obj.schools)) walk(obj.schools, srcKey, {});
                Object.entries(obj).forEach(([k, v]) => {
                    if (!Array.isArray(v) || v.length === 0) return;
                    if (['users', 'students', 'siswa', 'studentAccounts', 'classes', 'schools'].includes(k)) return;
                    if (v[0] && typeof v[0] === 'object' && (v[0].username || v[0].nama)) {
                        const cm = classMeta.get(k);
                        v.forEach(it => ingest(it, {
                            assumedRole: /siswa|student/i.test(srcKey) ? 'siswa' : '',
                            classId: cm ? k : (ctx.classId || ''),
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
                if (skipRx.test(k) || !/user|akun|siswa|student|class|kelas|school|sekolah|db|data/i.test(k)) continue;
                const raw = localStorage.getItem(k);
                if (!raw || (raw[0] !== '[' && raw[0] !== '{')) continue;
                let parsed;
                try { parsed = JSON.parse(raw); } catch { continue; }
                const isExplicitStu = /siswa|student/i.test(k) && !/guru|admin|kepsek/i.test(k);
                walk(parsed, k, isExplicitStu ? { assumedRole: 'siswa' } : {});
            }
        } catch (e) {}

        const c = core();
        if (c && typeof c.getStudentsForClass === 'function') {
            classMeta.forEach((cm, cid) => {
                (c.getStudentsForClass(cid) || []).forEach(sw => ingest(sw, {
                    assumedRole: 'siswa',
                    classId: cid,
                    className: cm.namaKelas,
                    schoolId: cm.schoolId,
                    schoolName: cm.schoolName
                }));
            });
        }

        return Array.from(byKey.values());
    }

    function searchLocalStudentExact(uVal, pVal, preferClassId = '') {
        const uLow = String(uVal || '').trim().toLowerCase();
        const uNoZero = /^\d{4,}$/.test(uLow) ? uLow.replace(/^0+/, '') : '';
        if (!uLow || !pVal) return { status: 'empty', account: null };

        const accs = scanCleanLocalStudentAccounts();
        const candidates = accs.filter(a => {
            const au = String(a.username || '').trim().toLowerCase();
            const an = String(a.nisn || '').trim().toLowerCase();
            if (au === uLow) return true;
            if (uNoZero && /^\d{4,}$/.test(au) && au.replace(/^0+/, '') === uNoZero) return true;
            if (isValidNisn(an) && (an === uLow || (uNoZero && an.replace(/^0+/, '') === uNoZero))) return true;
            return false;
        });

        if (candidates.length === 0) return { status: 'not_found', account: null };
        const ordered = preferClassId
            ? [...candidates].sort((a, b) => Number(b.classId === preferClassId) - Number(a.classId === preferClassId))
            : candidates;

        const hit = ordered.find(a => matchPasswordLoose(pVal, a.password));
        if (hit) return { status: 'ok', account: hit };
        return { status: 'wrong_password', account: ordered[0] };
    }

    async function queryStudentAccountDirect(rawUser, rawPass, preferClassId = '') {
        const uTrim = String(rawUser || '').trim();
        const uNorm = uTrim.toLowerCase();
        const pTrim = String(rawPass || '').trim();
        if (!uNorm || !pTrim) return { status: 'empty' };

        const orFilters = [`username_norm.eq.${encodeURIComponent(uNorm)}`];
        if (/^\d{4,}$/.test(uTrim)) {
            orFilters.push(`nisn.eq.${encodeURIComponent(uTrim)}`);
            const noZero = uTrim.replace(/^0+/, '');
            if (noZero && noZero !== uTrim) {
                orFilters.push(`username_norm.eq.${encodeURIComponent(noZero)}`);
                orFilters.push(`nisn.eq.${encodeURIComponent(noZero)}`);
            }
        }

        const qs = `select=*&or=(${orFilters.join(',')})&limit=10`;
        const res = await sbRest('GET', TBL_ACCOUNTS, qs);
        if (!res.ok) return { status: 'table_error', error: res.error, httpStatus: res.status };

        const rows = Array.isArray(res.data) ? res.data : [];
        if (rows.length === 0) return { status: 'not_found' };

        const ordered = preferClassId
            ? [...rows].sort((a, b) => Number(b.class_id === preferClassId) - Number(a.class_id === preferClassId))
            : rows;

        const matched = ordered.find(r => matchPasswordLoose(pTrim, r.password));
        if (matched) return { status: 'ok', row: matched };
        return { status: 'wrong_password', row: ordered[0] };
    }

    async function triggerCloudPullOnce(timeoutMs = 4500) {
        try {
            const hosts = [window.PortalCloudDB, window.EduCloudSync, window.CloudSync];
            const names = ['forcePull', 'pullFromCloud', 'pullAll', 'pullNow', 'hydrateFromCloud', 'refreshFromCloud', 'pull'];
            for (const h of hosts) {
                if (!h || typeof h !== 'object') continue;
                for (const fn of names) {
                    if (typeof h[fn] === 'function') {
                        await Promise.race([
                            Promise.resolve(h[fn](true)).catch(() => {}),
                            new Promise(r => setTimeout(r, timeoutMs))
                        ]);
                        return true;
                    }
                }
            }
        } catch (e) {}
        return false;
    }

    // =========================================================
    // 5. PENGUMPUL TES AKTIF, RIWAYAT & DETAIL NILAI SISWA
    // =========================================================
    function getAllTestsMerged() {
        const arr = [];
        try {
            if (typeof window.bk78GetAllTests === 'function') {
                const a = window.bk78GetAllTests();
                if (Array.isArray(a)) arr.push(...a);
            }
        } catch (e) {}
        ['edusmart_guru_cbt_tests_v1', 'guru_cbt_tests_v1'].forEach(k => {
            try {
                const raw = localStorage.getItem(k);
                if (!raw) return;
                const p = JSON.parse(raw);
                if (Array.isArray(p)) arr.push(...p);
            } catch (e) {}
        });
        const byId = new Map();
        arr.forEach(t => {
            if (!t || !t.id) return;
            const prev = byId.get(t.id);
            if (!prev || String(t.updatedAt || '') > String(prev.updatedAt || '')) byId.set(t.id, t);
        });
        return Array.from(byId.values());
    }

    function buildStudentDataSnapshot(stu) {
        const classIds = new Set([stu.classId, stu.kelasId].filter(Boolean).map(String));
        const studentIds = new Set([stu.siswaId, stu.studentId, stu.id, stu.userId].filter(Boolean).map(String));
        const myName = normText(stu.nama);
        const myClass = normClassName(stu.className);
        const myNisn = isValidNisn(stu.nisn) ? String(stu.nisn).trim().toLowerCase() : '';

        const c = core();
        const allTests = getAllTestsMerged();
        const candidateClassIds = new Set([...classIds, ...allTests.map(t => t.classId).filter(Boolean)]);
        if (c) {
            candidateClassIds.forEach(cid => {
                (c.getStudentsForClass(cid) || []).forEach(sw => {
                    if (!sw) return;
                    const hit =
                        studentIds.has(String(sw.id)) ||
                        (myNisn && String(sw.nisn || '').trim().toLowerCase() === myNisn) ||
                        (myName && normText(sw.nama) === myName);
                    if (hit) {
                        classIds.add(String(cid));
                        studentIds.add(String(sw.id));
                    }
                });
            });
        }

        const findSub = (test) => {
            const subs = test?.submissions || {};
            for (const sid of studentIds) {
                if (subs[sid]) return { key: sid, sub: subs[sid] };
            }
            for (const [k, v] of Object.entries(subs)) {
                if (!v || typeof v !== 'object') continue;
                if (myName && normText(v.studentName || v.nama) === myName) return { key: k, sub: v };
                if (myNisn && String(v.nisn || '').trim().toLowerCase() === myNisn) return { key: k, sub: v };
            }
            return null;
        };

        const isMyTest = (t) => {
            if (!t) return false;
            if (stu.schoolId && t.schoolId && t.schoolId !== stu.schoolId) return false;
            if (classIds.size > 0 && t.classId && classIds.has(String(t.classId))) return true;
            if (myClass && t.className && normClassName(t.className) === myClass) return true;
            if (findSub(t)) return true;
            return false;
        };

        const matchedTests = allTests.filter(isMyTest);
        const today = todayISO();
        const pendingTests = [];
        const finishedTests = [];

        matchedTests.forEach(t => {
            const hit = findSub(t);
            const retakes = t.retakeAllowed || {};
            const retakeOpen = Boolean((hit?.key && retakes[hit.key]) || Array.from(studentIds).some(sid => retakes[sid]));
            if (t.active && (!hit || retakeOpen)) {
                pendingTests.push({ test: t, retakeOpen, isToday: t.tanggal === today });
            } else if (hit) {
                finishedTests.push({ test: t, sub: hit.sub });
            }
        });

        pendingTests.sort((a, b) => Number(b.isToday) - Number(a.isToday) || String(b.test.updatedAt || '').localeCompare(String(a.test.updatedAt || '')));
        finishedTests.sort((a, b) => String(b.sub?.submittedAt || '').localeCompare(String(a.sub?.submittedAt || '')));

        const gradeMap = new Map();
        const putGrade = (key, rec) => {
            const prev = gradeMap.get(key);
            if (!prev || rec.priority > prev.priority) gradeMap.set(key, rec);
        };

        const ledgers = readRaw('guru_rekap_tanggal_v1', {});
        if (ledgers && typeof ledgers === 'object') {
            Object.entries(ledgers).forEach(([cid, ldg]) => {
                if (classIds.size > 0 && !classIds.has(cid)) return;
                (ldg?.entries || []).forEach(e => {
                    let g = null;
                    for (const sid of studentIds) {
                        if (e.grades?.[sid]) { g = e.grades[sid]; break; }
                    }
                    if (!g || (g.final === null && g.orig === null && !(g.pendingEssay > 0))) return;
                    putGrade(e.sourcePaketId || e.id, {
                        key: e.sourcePaketId || e.id,
                        priority: 3,
                        tanggal: e.tanggalAsesmen || today,
                        mapel: e.mapel || 'Umum',
                        jenis: e.jenis || 'formatif',
                        judul: e.judul || 'Asesmen',
                        nilai: g.final !== null && g.final !== undefined ? Number(g.final) : Number(g.orig),
                        kktp: Number(e.kktpAmbang) || 75,
                        isPending: (g.pendingEssay > 0) && (g.manualOverride === null || g.manualOverride === undefined) && (g.remedial === null || g.remedial === undefined),
                        note: g.overrideNote || g.overrideReason || (g.remedial !== null && g.remedial !== undefined ? `Remedial (${g.remedial})` : '')
                    });
                });
            });
        }

        finishedTests.forEach(({ test: t, sub }) => {
            putGrade(t.paketId || t.id, {
                key: t.paketId || t.id,
                priority: 2,
                tanggal: t.tanggal || (sub.submittedAt || '').slice(0, 10) || today,
                mapel: t.mapel || 'Umum',
                jenis: t.jenis || 'formatif',
                judul: t.judul || 'Tes Online',
                nilai: t.showScoreToStudent === false ? null : Number(sub.nilai ?? 0),
                kktp: Number(t.kktpAmbang) || 75,
                isPending: sub.isFinal === false || (sub.essayPendingCount > 0),
                hiddenScore: t.showScoreToStudent === false,
                note: (sub.isFinal === false || sub.essayPendingCount > 0) ? 'Menunggu koreksi uraian guru' : ''
            });
        });

        const grades = Array.from(gradeMap.values()).sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));
        return { pendingTests, finishedTests, grades };
    }

    // =========================================================
    // 6. OVERLAY PORTAL SISWA (HANYA DI RUTE DASHBOARD SISWA!)
    // =========================================================
    function shouldShowStudentOverlay() {
        const p = getHashPath();
        if (!isStudentDashboardRoute(p)) return false;
        return Boolean(getAnyStudentSession());
    }

    function closeOverlay() {
        document.body.classList.remove('sb92-overlay-open');
        const el = document.getElementById('sb92-portal-overlay');
        if (el) el.remove();
        if (state.pollTimer) {
            clearInterval(state.pollTimer);
            state.pollTimer = 0;
        }
    }

    function renderStudentOverlay() {
        if (!shouldShowStudentOverlay()) {
            closeOverlay();
            return false;
        }
        ensureOverlayStyles();

        const stu = getAnyStudentSession();
        if (!stu) return false;

        const snap = buildStudentDataSnapshot(stu);
        const { pendingTests, finishedTests, grades } = snap;
        const tab = state.activeTab;

        let overlay = document.getElementById('sb92-portal-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'sb92-portal-overlay';
            document.body.appendChild(overlay);
        }
        document.body.classList.add('sb92-overlay-open');

        const mapels = Array.from(new Set(grades.map(g => g.mapel).filter(Boolean))).sort();
        const filteredGrades = state.filterMapel === 'all' ? grades : grades.filter(g => g.mapel === state.filterMapel);

        overlay.innerHTML = `
            <div class="ks-setor-shell" style="min-height:100vh;">
                <header class="ks-setor-topbar no-print" style="position:sticky; top:0; z-index:20;">
                    <div class="ks-setor-topbar-inner" style="max-width:1120px;">
                        <div class="ks-setor-brand">
                            <span class="ks-brand-badge" style="background:linear-gradient(135deg,#2563eb,#059669);">🎓</span>
                            <div>
                                <strong>Portal Belajar Siswa</strong>
                                <span>
                                    ${esc(stu.nama)}${stu.className ? ` • ${esc(stu.className)}` : ''}${stu.schoolName ? ` • ${esc(stu.schoolName)}` : ''}
                                </span>
                            </div>
                        </div>
                        <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                            <span class="sb92-cloud-badge">☁️ Online</span>
                            <button type="button" class="btn-sm btn-soft-primary" ${state.isPulling ? 'disabled' : ''}
                                onclick="window.sb92RefreshStudentData(true)">
                                ${state.isPulling ? '⏳ Memeriksa...' : '↻ Cek Tes & Nilai'}
                            </button>
                            <button type="button" class="ks-btn-outline" onclick="window.sb92LogoutStudent()">
                                🔄 Ganti Akun / Keluar
                            </button>
                        </div>
                    </div>
                </header>

                <main class="ks-setor-wrap" style="max-width:1120px; padding-top:14px; padding-bottom:40px;">
                    ${pendingTests.length > 0 ? `
                        <div class="sb92-top-alert">
                            <div>
                                <strong>🔔 Ada ${pendingTests.length} Tes Online Aktif Siap Dikerjakan!</strong>
                                <span>
                                    ${pendingTests.length === 1
                                        ? `${esc(pendingTests[0].test.mapel)} — ${esc(pendingTests[0].test.judul)}`
                                        : 'Pilih tes yang ingin dikerjakan pada daftar di bawah.'}
                                </span>
                            </div>
                            <button type="button" class="sb92-top-cta"
                                onclick="${pendingTests.length === 1
                                    ? `window.sb92OpenTest('${esc(pendingTests[0].test.id)}')`
                                    : `window.sb92SetTab('aktif')`}">
                                ${pendingTests.length === 1 ? '▶️ Kerjakan Sekarang' : '📝 Lihat Tes Aktif'}
                            </button>
                        </div>
                    ` : ''}

                    <section class="sb92-welcome-card">
                        <div>
                            <h2 style="margin:0 0 3px; font-size:1.1rem; color:#0f172a;">Halo, ${esc(stu.nama)}! 👋</h2>
                            <p style="margin:0; font-size:0.8rem; color:#475569;">
                                ${stu.className ? `<strong>${esc(stu.className)}</strong>` : 'Siswa'}
                                ${stu.nisn ? ` • NISN: <code>${esc(stu.nisn)}</code>` : ''}
                                ${stu.username ? ` • Akun: <code>${esc(stu.username)}</code>` : ''}
                            </p>
                        </div>
                        <small style="color:#065f46; font-weight:700;">
                            ${state.lastCheckText ? `✓ Sinkron Cloud pukul ${esc(state.lastCheckText)}` : '✓ Terhubung ke server sekolah'}
                        </small>
                    </section>

                    <section class="sph85-dash-panel" style="margin-top:0;">
                        <div class="sph85-dash-head">
                            <div>
                                <h3 style="margin:0; font-size:1rem; color:#0f172a;">📚 Pusat Asesmen & Nilai Belajar</h3>
                                <small style="color:#64748b;">Klik tes aktif untuk langsung mengerjakan atau pantau nilai asesmen Anda.</small>
                            </div>
                            <div class="sph85-tabs">
                                <button type="button" class="sph85-tab ${tab === 'aktif' ? 'active' : ''} ${pendingTests.length > 0 ? 'has-new' : ''}"
                                    onclick="window.sb92SetTab('aktif')">
                                    📝 Tes Aktif <em>${pendingTests.length}</em>
                                </button>
                                <button type="button" class="sph85-tab ${tab === 'selesai' ? 'active' : ''}"
                                    onclick="window.sb92SetTab('selesai')">
                                    ✅ Riwayat Selesai <em>${finishedTests.length}</em>
                                </button>
                                <button type="button" class="sph85-tab ${tab === 'nilai' ? 'active' : ''}"
                                    onclick="window.sb92SetTab('nilai')">
                                    📊 Detail Nilai <em>${grades.length}</em>
                                </button>
                            </div>
                        </div>

                        <div class="sph85-dash-body">
                            ${tab === 'aktif' ? (
                                pendingTests.length === 0 ? `
                                    <div class="sph85-empty">
                                        <div>✨ Belum ada tes online aktif dari guru saat ini.</div>
                                        <button type="button" class="btn-sm btn-soft-primary" onclick="window.sb92RefreshStudentData(true)">
                                            ↻ Periksa Tes Baru
                                        </button>
                                    </div>
                                ` : `
                                    <div class="al82-siswa-grid">
                                        ${pendingTests.map(({ test: t, retakeOpen, isToday }) => `
                                            <article class="al82-siswa-card ${isToday ? 'is-today' : ''}">
                                                <div style="display:flex; justify-content:space-between; gap:6px; align-items:center; flex-wrap:wrap;">
                                                    <span class="an73-badge an73-badge-fmt">${esc((t.jenis || 'tes').toUpperCase())} • ${esc(t.mapel)}</span>
                                                    ${retakeOpen
                                                        ? `<span class="al82-pill-unlock">🔓 Izin Ulang</span>`
                                                        : (isToday ? `<span class="al82-pill-today">🔔 Hari Ini</span>` : `<span class="ks-group-chip">📅 ${esc(formatTanggalId(t.tanggal))}</span>`)}
                                                </div>
                                                <strong class="al82-siswa-title">${esc(t.judul)}</strong>
                                                <div class="siswa-cell-sub">
                                                    ${(t.poolConfig?.enabled ? t.poolConfig.totalDisplay : (t.questions || []).length)} Soal • ⏱️ ${t.durasiMenit || 45} menit
                                                </div>
                                                <button type="button" class="ks-btn-primary" style="width:100%; margin-top:auto;"
                                                    onclick="window.sb92OpenTest('${esc(t.id)}')">
                                                    ${retakeOpen ? '🔄 Kerjakan Ulang Sekarang' : '▶️ Kerjakan Tes Sekarang'}
                                                </button>
                                            </article>
                                        `).join('')}
                                    </div>
                                `
                            ) : ''}

                            ${tab === 'selesai' ? (
                                finishedTests.length === 0 ? `
                                    <div class="sph85-empty">Belum ada tes online yang selesai dikerjakan.</div>
                                ` : `
                                    <div class="al82-siswa-grid">
                                        ${finishedTests.map(({ test: t, sub }) => {
                                            const isFinal = sub.isFinal !== false && !(sub.essayPendingCount > 0);
                                            return `
                                                <article class="al82-siswa-card is-done">
                                                    <div style="display:flex; justify-content:space-between; gap:6px; align-items:center; flex-wrap:wrap;">
                                                        <span class="ks-group-chip">${esc(t.mapel)} • 📅 ${esc(formatTanggalId(t.tanggal))}</span>
                                                        <span class="${isFinal ? 'al82-pill-final' : 'al82-pill-wait'}">
                                                            ${isFinal ? '✅ Final' : '⏳ Cek Uraian'}
                                                        </span>
                                                    </div>
                                                    <strong class="al82-siswa-title">${esc(t.judul)}</strong>
                                                    <div class="siswa-cell-sub">Dikumpulkan pukul ${formatClock(sub.submittedAt)}</div>
                                                    <div class="al82-done-score-row">
                                                        <span>
                                                            ${t.showScoreToStudent === false
                                                                ? '✓ Tersimpan di sistem guru'
                                                                : (isFinal
                                                                    ? `Nilai Akhir: <strong>${sub.nilai ?? 0}</strong>`
                                                                    : `Objektif Sementara: <strong>${sub.nilai ?? 0}</strong>`)}
                                                        </span>
                                                        <span style="font-size:0.72rem; color:#64748b;">🔒 Terkunci</span>
                                                    </div>
                                                </article>
                                            `;
                                        }).join('')}
                                    </div>
                                `
                            ) : ''}

                            ${tab === 'nilai' ? (
                                grades.length === 0 ? `
                                    <div class="sph85-empty">Belum ada nilai asesmen tercatat. Nilai akan tampil otomatis setelah asesmen selesai.</div>
                                ` : `
                                    <div class="sph85-mapel-summary">
                                        ${mapels.map(m => `
                                            <button type="button" class="sph85-mapel-chip ${state.filterMapel === m ? 'active' : ''}"
                                                onclick="window.sb92SetMapelFilter('${esc(state.filterMapel === m ? 'all' : m)}')">
                                                <span>${esc(m)}</span>
                                            </button>
                                        `).join('')}
                                        ${state.filterMapel !== 'all' ? `
                                            <button type="button" class="btn-sm btn-soft-neutral" onclick="window.sb92SetMapelFilter('all')">✕ Semua</button>
                                        ` : ''}
                                    </div>
                                    <div class="al82-table-scroll">
                                        <table class="data-table al82-mini-table">
                                            <thead>
                                                <tr>
                                                    <th style="width:110px;">Tanggal</th>
                                                    <th>Mata Pelajaran</th>
                                                    <th class="col-center" style="width:82px;">Jenis</th>
                                                    <th>Judul Asesmen</th>
                                                    <th class="col-center" style="width:70px;">Nilai</th>
                                                    <th class="col-center" style="width:125px;">Status KKTP</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                ${filteredGrades.map(g => {
                                                    const hasVal = g.nilai !== null && !g.hiddenScore;
                                                    const tuntas = hasVal && Number(g.nilai) >= (Number(g.kktp) || 75);
                                                    return `
                                                        <tr>
                                                            <td><strong>${esc(formatTanggalId(g.tanggal))}</strong></td>
                                                            <td>${esc(g.mapel)}</td>
                                                            <td class="col-center"><span class="rt83-th-tag tag-${esc(g.jenis)}">${esc((g.jenis || 'fmt').toUpperCase())}</span></td>
                                                            <td>
                                                                <div>${esc(g.judul)}</div>
                                                                ${g.note ? `<small style="color:#64748b;">${esc(g.note)}</small>` : ''}
                                                            </td>
                                                            <td class="col-center">${g.hiddenScore ? '<small>-</small>' : (hasVal ? `<strong>${g.nilai}</strong>` : '-')}</td>
                                                            <td class="col-center">
                                                                ${g.isPending
                                                                    ? `<span class="al82-pill-wait">⏳ Cek Uraian</span>`
                                                                    : (hasVal
                                                                        ? (tuntas
                                                                            ? `<span class="al82-pill-final">🟢 Tuntas (≥${g.kktp})</span>`
                                                                            : `<span class="al82-pill-danger">🔴 Bimbingan (<${g.kktp})</span>`)
                                                                        : `<span class="ks-group-chip">Tersimpan</span>`)}
                                                            </td>
                                                        </tr>
                                                    `;
                                                }).join('')}
                                            </tbody>
                                        </table>
                                    </div>
                                `
                            ) : ''}
                        </div>
                    </section>
                </main>
            </div>
        `;

        if (!state.pollTimer) {
            state.pollTimer = setInterval(() => {
                if (document.visibilityState === 'visible' && shouldShowStudentOverlay()) {
                    window.sb92RefreshStudentData(false);
                }
            }, 30000);
        }
        return true;
    }

    function enterStudentPortalNow(rawAccObj, showWelcomeToast = true) {
        const sessObj = saveDirectStudentSession(rawAccObj);
        state.pendingLoginUser = '';
        if (showWelcomeToast && typeof window.showToast === 'function') {
            window.showToast(`✅ Selamat datang, ${sessObj.nama}!`, 'success');
        }
        window.location.hash = '#/siswa/dashboard';
        renderStudentOverlay();
        window.sb92RefreshStudentData(false);
    }

    window.sb92SetTab = function (tab) {
        state.activeTab = tab;
        renderStudentOverlay();
    };

    window.sb92SetMapelFilter = function (mapel) {
        state.filterMapel = mapel || 'all';
        renderStudentOverlay();
    };

    window.sb92OpenTest = function (testId) {
        closeOverlay();
        const route = `/siswa/tes-bank/${encodeURIComponent(testId)}`;
        if (window._bk78State) window._bk78State.cbtSession = null;
        window.location.hash = '#' + route;
        setTimeout(() => {
            if (typeof window.bk78HandleRoute === 'function') {
                window.bk78HandleRoute(route);
            }
        }, 50);
    };

    window.sb92RefreshStudentData = async function (notifyUser = false) {
        const stu = getAnyStudentSession();
        if (!stu || state.isPulling) return;
        state.isPulling = true;
        if (shouldShowStudentOverlay()) renderStudentOverlay();

        try {
            await triggerCloudPullOnce(4500);

            const sid = encodeURIComponent(String(stu.siswaId || stu.id || ''));
            if (sid) {
                const res = await sbRest('GET', TBL_SUBMISSIONS, `select=*&student_id=eq.${sid}&order=submitted_at.desc&limit=50`);
                if (res.ok && Array.isArray(res.data) && res.data.length > 0) {
                    mergeDirectSubmissionsIntoLocalTests(res.data);
                }
            }

            state.lastPullAt = Date.now();
            state.lastCheckText = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            if (notifyUser && typeof window.showToast === 'function') {
                window.showToast('✓ Daftar tes & nilai terbaru berhasil diperiksa.', 'success');
            }
        } catch (e) {
            console.warn('[Tahap 92.5 - Refresh Siswa]', e);
        } finally {
            state.isPulling = false;
            if (shouldShowStudentOverlay()) renderStudentOverlay();
        }
    };

    window.sb92LogoutStudent = function () {
        if (!confirm('Keluar dari akun siswa saat ini?')) return;
        clearDirectStudentSession(true);
        window.location.hash = '#/';
        setTimeout(() => window.location.reload(), 100);
    };

    // =========================================================
    // 7. LOGIN SISWA LANGSUNG (STRICT MATCH, TANPA BALAPAN app.js)
    // =========================================================
    function isStudentLoginForm(container) {
        const p = getHashPath().toLowerCase();
        if (p.includes('admin') || p.includes('kepsek') || p.includes('guru')) return false;
        if (p.includes('siswa') || p.includes('student')) return true;
        const cardText = ((container?.closest('.login-card, .card, section') || container)?.textContent || '').toLowerCase();
        if (cardText.includes('login siswa') || cardText.includes('cek akun siswa') || cardText.includes('akun siswa dibuat')) {
            return true;
        }
        const activeTab = document.querySelector('#app .active, #app [aria-selected="true"]');
        if (activeTab && /siswa|student/i.test(activeTab.textContent || '')) return true;
        return false;
    }

    function readFormCreds(container) {
        const uInp = container?.querySelector('input[type="text"], input[type="email"], input:not([type])');
        const pInp = container?.querySelector('input[type="password"], input[data-sl91-pwd="1"]');
        const uVal = uInp ? String(uInp.value || '').trim() : '';
        const pVal = pInp ? String(pInp.value || '').trim() : '';
        if (uInp && uInp.value !== uVal) uInp.value = uVal;
        if (pInp && pInp.value !== pVal) pInp.value = pVal;
        return { uVal, pVal };
    }

    async function runStrictStudentLogin(uVal, pVal) {
        if (state.loggingIn || !uVal || !pVal) return;
        state.loggingIn = true;
        state.lastLoginAttemptAt = Date.now();
        state.pendingLoginUser = uVal.toLowerCase();

        // Hapus tuntas bekas sesi akun B sebelum memverifikasi akun A!
        if (typeof window.sf94PrepareFreshLogin === 'function') {
            window.sf94PrepareFreshLogin(uVal);
        }
        clearDirectStudentSession(false);

        try {
            // 1. Cek langsung tabel Supabase portal_student_accounts (< 0,5 detik)
            const sbRes = await queryStudentAccountDirect(uVal, pVal);
            if (sbRes.status === 'ok' && sbRes.row) {
                enterStudentPortalNow(sbRes.row, true);
                return;
            }
            if (sbRes.status === 'wrong_password') {
                if (typeof window.showToast === 'function') {
                    window.showToast(`🔑 Username "${uVal}" ditemukan, tetapi kata sandi belum cocok. Klik ikon 👁️ untuk cek ketikan.`, 'warning');
                }
                return;
            }

            // 2. Fallback: cek daftar akun siswa lokal (pencocokan persis username/NISN saja)
            let localRes = searchLocalStudentExact(uVal, pVal);
            if (localRes.status === 'not_found') {
                await triggerCloudPullOnce(4500);
                localRes = searchLocalStudentExact(uVal, pVal);
            }

            if (localRes.status === 'ok' && localRes.account) {
                enterStudentPortalNow(localRes.account, true);
                return;
            }
            if (localRes.status === 'wrong_password') {
                if (typeof window.showToast === 'function') {
                    window.showToast(`🔑 Username "${uVal}" ditemukan, tetapi kata sandi belum cocok. Klik ikon 👁️ untuk cek ketikan.`, 'warning');
                }
                return;
            }

            if (typeof window.showToast === 'function') {
                window.showToast(`⚠️ Akun siswa "${uVal}" tidak ditemukan. Pastikan Guru Kelas sudah menekan "🚀 Migrasi Akun ke Tabel Supabase".`, 'warning');
            }
        } finally {
            state.loggingIn = false;
        }
    }

    function handleLoginFormAction(container, event) {
        if (document.getElementById('sb92-portal-overlay')) return;
        const { uVal, pVal } = readFormCreds(container);
        if (!uVal || !pVal) return;

        silenceTahap91LoginLoop();

        if (isStudentLoginForm(container)) {
            // Cegat penuh khusus Login Siswa -> tidak ada balapan dengan app.js dan tidak mungkin lari ke akun B!
            event.preventDefault();
            event.stopImmediatePropagation();
            runStrictStudentLogin(uVal, pVal);
            return;
        }

        // Form login Staff (Guru/Admin/Kepsek): biarkan app.js memproses, cukup siapkan firewall bersih
        state.lastLoginAttemptAt = Date.now();
        state.pendingLoginUser = uVal.toLowerCase();
        if (typeof window.sf94PrepareFreshLogin === 'function') {
            window.sf94PrepareFreshLogin(uVal);
        }
    }

    document.addEventListener('submit', (event) => {
        const formEl = event.target;
        if (!formEl || !formEl.querySelector('input[type="password"], input[data-sl91-pwd="1"]')) return;
        handleLoginFormAction(formEl, event);
    }, true);

    document.addEventListener('click', (event) => {
        const btn = event.target?.closest?.('button');
        if (!btn || btn.classList.contains('sl91-eye-btn')) return;
        if (!/masuk/i.test((btn.textContent || '').trim())) return;
        const box = btn.closest('form, .login-card, .card, section');
        if (!box || !box.querySelector('input[type="password"], input[data-sl91-pwd="1"]')) return;
        handleLoginFormAction(box, event);
    }, true);

    async function handleMagicDirectRoute() {
        const full = String(window.location.hash || '').replace(/^#/, '');
        if (!full.toLowerCase().startsWith('/siswa/magic')) return false;
        const qIdx = full.indexOf('?');
        if (qIdx === -1) return false;
        const token = new URLSearchParams(full.slice(qIdx + 1)).get('m') || '';
        if (!token) return false;

        try {
            let b64 = token.replace(/-/g, '+').replace(/_/g, '/');
            while (b64.length % 4) b64 += '=';
            const payload = JSON.parse(decodeURIComponent(escape(atob(b64))));
            if (!payload?.u || !payload?.p) return false;

            if (typeof window.sf94PrepareFreshLogin === 'function') {
                window.sf94PrepareFreshLogin(payload.u);
            }
            clearDirectStudentSession(false);

            const res = await queryStudentAccountDirect(payload.u, payload.p, payload.c || '');
            if (res.status === 'ok' && res.row) {
                enterStudentPortalNow(res.row, true);
                return true;
            }
            const localRes = searchLocalStudentExact(payload.u, payload.p, payload.c || '');
            if (localRes.status === 'ok' && localRes.account) {
                enterStudentPortalNow(localRes.account, true);
                return true;
            }
        } catch (e) {}
        return false;
    }

    function installSafeStudentRouteGuard() {
        if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isSb925Wrapped) {
            const origRoute = window.handleRouteChange;
            window.handleRouteChange = function (...args) {
                const p = getHashPath();
                if (p.toLowerCase() === '/siswa/magic') {
                    handleMagicDirectRoute();
                    return true;
                }
                if (isStudentDashboardRoute(p) && getAnyStudentSession()) {
                    renderStudentOverlay();
                    if (!state.lastPullAt) window.sb92RefreshStudentData(false);
                    return true;
                }
                try {
                    return origRoute.apply(this, args);
                } catch (err) {
                    window._sb92LastAppError = err;
                    if (isStudentDashboardRoute(p) && getAnyStudentSession()) {
                        renderStudentOverlay();
                        return true;
                    }
                    throw err;
                }
            };
            window.handleRouteChange._isSb925Wrapped = true;
            state.routeWrapped = true;
        }
    }

    // =========================================================
    // 8. MIGRASI 1-KLIK AKUN SISWA BERSIH KE TABEL SUPABASE
    // =========================================================
    function collectTeacherClassStudentsForSupabase() {
        const c = core();
        const sess = c?.getSession();
        if (!c || !sess) return [];
        const { school, allowedClasses } = c.getSchoolAndClasses(sess);

        const scannedAll = scanCleanLocalStudentAccounts();
        const rowsByKey = new Map();
        const allowedIdSet = new Set(allowedClasses.map(cl => String(cl.id)));

        const pushAccount = (acc) => {
            const u = String(acc.username || '').trim();
            const p = String(acc.password || '').trim();
            if (!u || !p) return;
            const cid = String(acc.classId || '');
            const sid = String(acc.schoolId || school?.id || '');
            const stuId = String(acc.siswaId || acc.id || u);
            // Gunakan username_norm di student_key agar 2 siswa berbeda mustahil saling menimpa!
            const studentKey = `${sid || 'sch'}::${cid || 'cls'}::${u.toLowerCase()}`;

            rowsByKey.set(studentKey, {
                student_key: studentKey,
                school_id: sid,
                school_name: String(acc.schoolName || school?.nama || ''),
                class_id: cid,
                class_name: String(acc.className || allowedClasses.find(cl => String(cl.id) === cid)?.namaKelas || ''),
                student_id: stuId,
                nama: String(acc.nama || u).trim(),
                nisn: isValidNisn(acc.nisn) ? String(acc.nisn).trim() : '',
                username: u,
                username_norm: u.toLowerCase(),
                password: p,
                meta: { migratedBy: sess.nama || 'Guru', role: 'siswa' },
                updated_at: new Date().toISOString()
            });
        };

        scannedAll.forEach(a => {
            if (!a) return;
            if (allowedIdSet.size > 0 && a.classId && !allowedIdSet.has(String(a.classId))) return;
            if (school?.id && a.schoolId && a.schoolId !== school.id) return;
            pushAccount(a);
        });

        allowedClasses.forEach(cl => {
            (c.getStudentsForClass(cl.id) || []).forEach(sw => {
                if (sw?.username && sw?.password) {
                    pushAccount({
                        ...sw,
                        classId: cl.id,
                        className: cl.namaKelas,
                        schoolId: school?.id || '',
                        schoolName: school?.nama || ''
                    });
                }
            });
        });

        return Array.from(rowsByKey.values());
    }

    async function migrateTeacherStudentAccountsToSupabase(silent = false) {
        if (state.migrating) return { ok: false, count: 0 };
        state.migrating = true;

        try {
            const payloadRows = collectTeacherClassStudentsForSupabase();
            if (payloadRows.length === 0) {
                if (!silent && typeof window.showToast === 'function') {
                    window.showToast('Belum ditemukan akun siswa (username & password) di kelas ini.', 'warning');
                }
                return { ok: false, count: 0 };
            }

            // Bersihkan baris lama milik kelas ini terlebih dahulu agar tidak ada sisa baris hasil migrasi korup lama
            const cIds = Array.from(new Set(payloadRows.map(r => r.class_id).filter(Boolean)));
            for (const cid of cIds) {
                await sbRest('DELETE', TBL_ACCOUNTS, `class_id=eq.${encodeURIComponent(cid)}`);
            }

            const res = await sbRest(
                'POST',
                TBL_ACCOUNTS,
                'on_conflict=student_key',
                payloadRows,
                { Prefer: 'resolution=merge-duplicates,return=minimal' }
            );

            if (!res.ok) {
                if (!silent && typeof window.showToast === 'function') {
                    window.showToast(`❌ Gagal migrasi ke Supabase: ${res.error}.`, 'warning');
                }
                return { ok: false, count: 0, error: res.error };
            }

            const clk = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            state.lastMigratedInfo = `${payloadRows.length} akun bersih di Supabase (${clk})`;
            if (!silent && typeof window.showToast === 'function') {
                window.showToast(`🚀 Sukses! ${payloadRows.length} akun siswa dimigrasi bersih ke tabel Supabase!`, 'success');
            }
            state.lastGuruBarSig = '';
            injectGuruMigrationButton();
            return { ok: true, count: payloadRows.length };
        } finally {
            state.migrating = false;
        }
    }

    window.sb92MigrateAccountsNow = function () {
        migrateTeacherStudentAccountsToSupabase(false);
    };

    function injectGuruMigrationButton() {
        const p = getHashPath().toLowerCase();
        if (!p.startsWith('/guru') || !/(data-?kelas|\/kelas$|\/siswa$|daftar-?siswa)/i.test(p)) {
            state.lastGuruBarSig = '';
            return;
        }
        const bar91 = document.getElementById('sl91-teacher-cloud-bar');
        const rightBox = bar91?.querySelector('.sl91-tb-right');
        if (!rightBox) return;

        const sig = `${state.lastMigratedInfo}|${state.migrating ? 1 : 0}`;
        let btn = document.getElementById('btn-sb92-migrate');
        if (btn && state.lastGuruBarSig === sig) return;
        state.lastGuruBarSig = sig;

        if (!btn) {
            btn = document.createElement('button');
            btn.id = 'btn-sb92-migrate';
            btn.type = 'button';
            btn.className = 'ks-btn-primary';
            btn.style.cssText = 'padding:7px 13px; font-size:0.79rem; background:linear-gradient(135deg,#059669,#0284c7);';
            btn.onclick = () => window.sb92MigrateAccountsNow();
            rightBox.prepend(btn);
        }
        btn.disabled = state.migrating;
        btn.textContent = state.migrating ? '⏳ Memigrasi...' : '🚀 Migrasi Akun ke Tabel Supabase';

        if (state.lastMigratedInfo) {
            let note = document.getElementById('sb92-mig-note');
            const leftBox = bar91.querySelector('.sl91-tb-left');
            if (leftBox && !note) {
                note = document.createElement('small');
                note.id = 'sb92-mig-note';
                note.style.cssText = 'color:#0369a1; font-weight:700;';
                leftBox.appendChild(note);
            }
            if (note) note.textContent = `✓ ${state.lastMigratedInfo}`;
        }
    }

    // =========================================================
    // 9. DIRECT CBT SUBMISSIONS: 1 BARIS = 1 SISWA (ANTI TIMPA)
    // =========================================================
    async function pushSingleCbtSubmissionToSupabase(test, studentId, sub) {
        if (!test?.id || !studentId || !sub) return false;
        const row = {
            submission_key: `${test.id}::${studentId}`,
            test_id: String(test.id),
            paket_id: String(test.paketId || ''),
            school_id: String(test.schoolId || ''),
            class_id: String(test.classId || ''),
            student_id: String(studentId),
            student_name: String(sub.studentName || ''),
            nilai: Number(sub.nilai) || 0,
            total_skor: Number(sub.totalSkor) || 0,
            max_skor: Number(sub.maxSkor) || 0,
            is_final: sub.isFinal !== false && !(sub.essayPendingCount > 0),
            essay_pending_count: Number(sub.essayPendingCount) || 0,
            payload: sub,
            submitted_at: sub.submittedAt || new Date().toISOString(),
            updated_at: new Date().toISOString()
        };

        const res = await sbRest(
            'POST',
            TBL_SUBMISSIONS,
            'on_conflict=submission_key',
            [row],
            { Prefer: 'resolution=merge-duplicates,return=minimal' }
        );
        return res.ok;
    }

    function mergeDirectSubmissionsIntoLocalTests(rows) {
        if (!Array.isArray(rows) || rows.length === 0) return 0;
        const tests = typeof window.bk78GetAllTests === 'function' ? window.bk78GetAllTests() : [];
        if (!Array.isArray(tests) || tests.length === 0) return 0;

        let mergedCnt = 0;
        const byTestId = new Map(tests.map(t => [t.id, t]));

        rows.forEach(r => {
            const t = byTestId.get(r.test_id);
            if (!t) return;
            if (!t.submissions) t.submissions = {};
            const subObj = (r.payload && typeof r.payload === 'object' && Object.keys(r.payload).length > 0)
                ? r.payload
                : {
                    studentId: r.student_id,
                    studentName: r.student_name,
                    nilai: Number(r.nilai) || 0,
                    totalSkor: Number(r.total_skor) || 0,
                    maxSkor: Number(r.max_skor) || 0,
                    isFinal: Boolean(r.is_final),
                    essayPendingCount: Number(r.essay_pending_count) || 0,
                    submittedAt: r.submitted_at
                };

            const existing = t.submissions[r.student_id];
            if (!existing || String(subObj.submittedAt || '') >= String(existing.submittedAt || '')) {
                t.submissions[r.student_id] = subObj;
                mergedCnt++;
            }
        });

        if (mergedCnt > 0 && typeof window.bk78SaveAllTests === 'function') {
            window.bk78SaveAllTests(tests);
        }
        return mergedCnt;
    }

    async function pullDirectSubmissionsForActiveAnalisis(force = false) {
        const p = getHashPath().toLowerCase();
        if (!p.startsWith('/guru/analisis-nilai')) return 0;
        const c = core();
        const sess = c?.getSession();
        if (!c || !sess) return 0;

        const { allowedClasses } = c.getSchoolAndClasses(sess);
        const urlPid = p.startsWith('/guru/analisis-nilai/')
            ? decodeURIComponent(getHashPath().slice('/guru/analisis-nilai/'.length).replace(/^\/+/, ''))
            : '';

        let targetPaket = null;
        for (const cl of allowedClasses) {
            const list = c.getClassPackages(cl.id);
            const hit = urlPid ? list.find(x => x.id === urlPid) : list[0];
            if (hit) { targetPaket = hit; break; }
        }
        if (!targetPaket) return 0;

        const tests = typeof window.bk78GetAllTests === 'function' ? window.bk78GetAllTests() : [];
        const linked = tests.find(t => t.id === targetPaket.linkedCbtTestId || t.paketId === targetPaket.id);
        if (!linked) return 0;

        const now = Date.now();
        if (!force && state.lastPullTestKey === linked.id && (now - state.lastPullTestAt) < 12000) return 0;
        state.lastPullTestKey = linked.id;
        state.lastPullTestAt = now;

        const res = await sbRest('GET', TBL_SUBMISSIONS, `select=*&test_id=eq.${encodeURIComponent(linked.id)}&limit=300`);
        if (!res.ok || !Array.isArray(res.data) || res.data.length === 0) return 0;

        const merged = mergeDirectSubmissionsIntoLocalTests(res.data);
        if (merged > 0 && !force) {
            if (window._al82State) window._al82State.lastHubSig = '';
            if (window._ac90State) window._ac90State.lastDeckSig = '';
            setTimeout(() => {
                if (typeof window.an73HandleRoute === 'function') {
                    window.an73HandleRoute(`/guru/analisis-nilai/${encodeURIComponent(targetPaket.id)}`);
                }
            }, 80);
        }
        return merged;
    }

    function installCbtDirectHooks() {
        if (state.cbtHooksInstalled || typeof window.bk78SubmitStudentCbt !== 'function') return;

        if (!window.bk78SubmitStudentCbt._isSb92Wrapped) {
            const origSubmit = window.bk78SubmitStudentCbt;
            window.bk78SubmitStudentCbt = function (testId) {
                const sidBefore = window._bk78State?.cbtSession?.studentId || '';
                const res = origSubmit.apply(this, arguments);

                if (window._bk78State?.cbtSession?.finished) {
                    const tests = typeof window.bk78GetAllTests === 'function' ? window.bk78GetAllTests() : [];
                    const t = tests.find(x => x.id === testId);
                    const sid = window._bk78State?.cbtSession?.studentId || sidBefore;
                    const sub = t?.submissions?.[sid];
                    if (t && sid && sub) {
                        pushSingleCbtSubmissionToSupabase(t, sid, sub).then(ok => {
                            const pill = document.getElementById('sr84-upload-pill');
                            if (ok && pill) {
                                pill.className = 'sr84-upload-pill is-done';
                                pill.innerHTML = '✅ Jawaban tersimpan langsung di tabel Supabase guru (Anti-Hilang). Anda sudah boleh kembali ke Portal Siswa.';
                            }
                        });
                    }
                }
                return res;
            };
            window.bk78SubmitStudentCbt._isSb92Wrapped = true;
        }

        if (typeof window.sr84ForcePullAndReconcile === 'function' && !window.sr84ForcePullAndReconcile._isSb92Wrapped) {
            const origRec = window.sr84ForcePullAndReconcile;
            window.sr84ForcePullAndReconcile = async function () {
                await pullDirectSubmissionsForActiveAnalisis(true);
                return origRec.apply(this, arguments);
            };
            window.sr84ForcePullAndReconcile._isSb92Wrapped = true;
        }

        document.addEventListener('click', (event) => {
            if (!getAnyStudentSession()) return;
            const btn = event.target?.closest?.('button');
            if (!btn) return;
            const onclk = btn.getAttribute('onclick') || '';
            const txt = (btn.textContent || '').toLowerCase();
            if (onclk.includes('/siswa/dashboard') || onclk.includes('/siswa/portal') || txt.includes('kembali ke portal')) {
                event.preventDefault();
                event.stopImmediatePropagation();
                window.location.hash = '#/siswa/dashboard';
                renderStudentOverlay();
                window.sb92RefreshStudentData(false);
            }
        }, true);

        document.addEventListener('click', (event) => {
            const p = getHashPath().toLowerCase();
            if (!p.startsWith('/guru') || !/(data-?kelas|\/kelas$|\/siswa$|daftar-?siswa)/i.test(p)) return;
            const btn = event.target?.closest?.('button');
            if (!btn || btn.id === 'btn-sb92-migrate') return;
            if (/generate|buat akun|simpan|reset|tambah siswa/i.test((btn.textContent || '').toLowerCase())) {
                setTimeout(() => migrateTeacherStudentAccountsToSupabase(true), 600);
            }
        }, false);

        state.cbtHooksInstalled = true;
    }

    // =========================================================
    // 10. DIAGNOSTIK & INISIALISASI
    // =========================================================
    window.sb92Inspect = async function (checkUsername = '') {
        const creds = getSupabaseCreds();
        const qs = checkUsername
            ? `select=student_key,nama,username,class_name,nisn&username_norm=eq.${encodeURIComponent(String(checkUsername).trim().toLowerCase())}&limit=10`
            : 'select=student_key,nama,username,class_name&limit=10';
        const accRes = creds ? await sbRest('GET', TBL_ACCOUNTS, qs) : { ok: false, error: 'No creds' };
        const stu = getAnyStudentSession();
        console.log('=== DIAGNOSTIK TAHAP 92.5 (STRICT STUDENT LOGIN) ===');
        console.table([{
            versiScript: '92.5 (Strict Login Match)',
            sesiAktifSekarang: stu ? `${stu.nama} (${stu.username})` : '(belum login)',
            hasilCekSupabase: accRes.ok ? `${accRes.data?.length || 0} baris cocok` : `ERROR: ${accRes.error}`,
            overlayTampil: Boolean(document.getElementById('sb92-portal-overlay'))
        }]);
        if (accRes.ok && Array.isArray(accRes.data) && accRes.data.length > 0) {
            console.table(accRes.data);
        }
        return { stu, supabaseRows: accRes.data };
    };

    window.addEventListener('hashchange', (event) => {
        silenceTahap91LoginLoop();
        installSafeStudentRouteGuard();
        const p = getHashPath().toLowerCase();
        if (p === '/siswa/magic') {
            event.stopImmediatePropagation();
            handleMagicDirectRoute();
            return;
        }
        if (shouldShowStudentOverlay()) {
            event.stopImmediatePropagation();
            renderStudentOverlay();
            if (!state.lastPullAt) window.sb92RefreshStudentData(false);
            return;
        }
        closeOverlay();
        if (p.startsWith('/guru/analisis-nilai')) {
            setTimeout(() => pullDirectSubmissionsForActiveAnalisis(false), 300);
        }
        setTimeout(injectGuruMigrationButton, 220);
    }, true);

    window.addEventListener('DOMContentLoaded', () => {
        silenceTahap91LoginLoop();
        installSafeStudentRouteGuard();
        installCbtDirectHooks();

        const obs = new MutationObserver(() => {
            silenceTahap91LoginLoop();
            if (!state.routeWrapped) installSafeStudentRouteGuard();
            if (!state.cbtHooksInstalled) installCbtDirectHooks();
            if (shouldShowStudentOverlay() && !document.getElementById('sb92-portal-overlay')) {
                renderStudentOverlay();
                return;
            }
            if (!shouldShowStudentOverlay() && document.getElementById('sb92-portal-overlay')) {
                closeOverlay();
            }
            if (getHashPath().toLowerCase().startsWith('/guru')) {
                injectGuruMigrationButton();
            }
        });
        obs.observe(document.body, { childList: true, subtree: true });

        setTimeout(() => {
            silenceTahap91LoginLoop();
            installSafeStudentRouteGuard();
            installCbtDirectHooks();
            const p = getHashPath().toLowerCase();
            if (p === '/siswa/magic') {
                handleMagicDirectRoute();
            } else if (shouldShowStudentOverlay()) {
                renderStudentOverlay();
                window.sb92RefreshStudentData(false);
            } else if (p.startsWith('/guru/analisis-nilai')) {
                pullDirectSubmissionsForActiveAnalisis(false);
            } else {
                injectGuruMigrationButton();
            }
        }, 120);
    });

    window.addEventListener('load', () => {
        installSafeStudentRouteGuard();
        if (shouldShowStudentOverlay() && !document.getElementById('sb92-portal-overlay')) {
            renderStudentOverlay();
        }
    });
})();
