/* =========================================================
   TAHAP 92: SUPABASE DIRECT STUDENT ACCOUNTS & CBT SUBMISSIONS
   + PORTAL SISWA ANTI-MENTAL (js/supabase-siswa-direct.js)
   - NON-DESTRUKTIF: TANPA MEMBONGKAR js/app.js & FILE LAMA
   - DIRECT REST QUERY KE public.portal_student_accounts (< 0.5 dtk)
   - DIRECT ROW UPSERT KE public.portal_cbt_submissions (ANTI TIMPA)
   - PORTAL SISWA MANDIRI (#/siswa/portal) ANTI-BOUNCE ROUTER
   - MIGRASI 1-KLIK AKUN SISWA DARI BROWSER GURU KE SUPABASE
   - AUTO-PULL JAWABAN CBT DIRECT DI HALAMAN ANALISIS NILAI GURU
   - DIAGNOSTIK 1-BARIS DI CONSOLE: sb92Inspect()
   ========================================================= */

(function initSupabaseSiswaDirectTahap92() {
    if (window._sb92Initialized) return;
    window._sb92Initialized = true;

    const DIRECT_SESSION_KEY = 'edusmart_siswa_direct_v1';
    const TBL_ACCOUNTS       = 'portal_student_accounts';
    const TBL_SUBMISSIONS    = 'portal_cbt_submissions';

    const state = {
        loggingIn: false,
        migrating: false,
        lastMigratedInfo: '',
        lastPullTestKey: '',
        lastPullTestAt: 0,
        cbtHooksInstalled: false,
        lastGuruBarSig: ''
    };
    window._sb92State = state;

    // =========================================================
    // 1. KONEKSI REST SUPABASE OTOMATIS (BACA cloud-config.js)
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
        if (!creds) return { ok: false, status: 0, error: 'Konfigurasi Supabase (cloud-config.js) belum terbaca.', data: null };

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
    // 2. HELPER UMUM & SESI DIRECT SISWA (ANTI-MENTAL)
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

    function getDirectStudentSession() {
        try {
            const raw = localStorage.getItem(DIRECT_SESSION_KEY);
            if (!raw) return null;
            const obj = JSON.parse(raw);
            if (obj && obj.role === 'siswa' && (obj.username || obj.siswaId || obj.nama)) return obj;
        } catch (e) {}
        return null;
    }

    function getAnyActiveRole() {
        try {
            if (typeof window.PortalCloudDB?.isAdminSession === 'function' && window.PortalCloudDB.isAdminSession()) {
                return 'admin';
            }
            for (const k of ['edusmart_session', 'session']) {
                const raw = localStorage.getItem(k);
                if (!raw) continue;
                const obj = JSON.parse(raw);
                if (obj?.role) return String(obj.role).toLowerCase().trim();
            }
        } catch (e) {}
        return '';
    }

    function saveDirectStudentSession(row) {
        const nowIso = new Date().toISOString();
        const sessObj = {
            role: 'siswa',
            userId: row.student_id || row.student_key,
            id: row.student_id || row.student_key,
            siswaId: row.student_id || row.student_key,
            studentId: row.student_id || row.student_key,
            nama: row.nama || row.username,
            name: row.nama || row.username,
            username: row.username || '',
            nisn: row.nisn || '',
            classId: row.class_id || '',
            kelasId: row.class_id || '',
            className: row.class_name || '',
            namaKelas: row.class_name || '',
            schoolId: row.school_id || '',
            schoolName: row.school_name || '',
            source: 'supabase_direct_92',
            loginAt: nowIso
        };

        const json = JSON.stringify(sessObj);
        [DIRECT_SESSION_KEY, 'edusmart_session', 'session', 'portal_session'].forEach(k => {
            try { localStorage.setItem(k, json); } catch (e) {}
        });
        try {
            if (typeof EduDB !== 'undefined' && typeof EduDB.setSession === 'function') {
                EduDB.setSession(sessObj);
            }
        } catch (e) {}
        return sessObj;
    }

    function clearDirectStudentSession() {
        [DIRECT_SESSION_KEY, 'edusmart_session', 'session', 'portal_session'].forEach(k => {
            try { localStorage.removeItem(k); } catch (e) {}
        });
        try {
            if (typeof EduDB !== 'undefined' && typeof EduDB.clearSession === 'function') {
                EduDB.clearSession();
            }
        } catch (e) {}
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

    // =========================================================
    // 3. DIRECT QUERY LOGIN SISWA KE TABEL SUPABASE (< 0,5 DTK)
    // =========================================================
    async function queryStudentAccountDirect(rawUser, rawPass, preferClassId = '') {
        const uTrim = String(rawUser || '').trim();
        const uNorm = uTrim.toLowerCase();
        const pTrim = String(rawPass || '').trim();
        if (!uNorm || !pTrim) return { status: 'empty' };

        const orFilters = [`username_norm.eq.${encodeURIComponent(uNorm)}`, `nisn.eq.${encodeURIComponent(uTrim)}`];
        if (/^\d{4,}$/.test(uTrim)) {
            const noZero = uTrim.replace(/^0+/, '');
            if (noZero && noZero !== uTrim) {
                orFilters.push(`username_norm.eq.${encodeURIComponent(noZero)}`);
                orFilters.push(`nisn.eq.${encodeURIComponent(noZero)}`);
            }
        }

        const qs = `select=*&or=(${orFilters.join(',')})&limit=10`;
        const res = await sbRest('GET', TBL_ACCOUNTS, qs);

        if (!res.ok) {
            return { status: 'table_error', error: res.error, httpStatus: res.status };
        }
        const rows = Array.isArray(res.data) ? res.data : [];
        if (rows.length === 0) {
            return { status: 'not_found' };
        }

        const ordered = preferClassId
            ? [...rows].sort((a, b) => Number(b.class_id === preferClassId) - Number(a.class_id === preferClassId))
            : rows;

        const matched = ordered.find(r => matchPasswordLoose(pTrim, r.password));
        if (matched) {
            return { status: 'ok', row: matched };
        }
        return { status: 'wrong_password', row: ordered[0] };
    }

    // =========================================================
    // 4. PORTAL SISWA MANDIRI ANTI-MENTAL (#/siswa/portal)
    // =========================================================
    async function pullStudentCloudAndSubmissions(stu) {
        if (!stu) return;
        // 1. Tarik daftar tes terbaru (guru_cbt_tests_v1) & rekap dari Cloud Sync
        try {
            const hosts = [window.PortalCloudDB, window.EduCloudSync, window.CloudSync];
            const names = ['forcePull', 'pullFromCloud', 'pullAll', 'pullNow', 'hydrateFromCloud', 'refreshFromCloud', 'pull'];
            for (const h of hosts) {
                if (!h || typeof h !== 'object') continue;
                for (const fn of names) {
                    if (typeof h[fn] === 'function') {
                        await Promise.race([
                            Promise.resolve(h[fn](true)).catch(() => {}),
                            new Promise(r => setTimeout(r, 4200))
                        ]);
                        break;
                    }
                }
            }
        } catch (e) {}

        // 2. Tarik juga riwayat jawaban langsung milik siswa ini dari tabel portal_cbt_submissions
        try {
            const sid = encodeURIComponent(String(stu.siswaId || stu.id || ''));
            if (sid) {
                const res = await sbRest('GET', TBL_SUBMISSIONS, `select=*&student_id=eq.${sid}&order=submitted_at.desc&limit=50`);
                if (res.ok && Array.isArray(res.data) && res.data.length > 0) {
                    mergeDirectSubmissionsIntoLocalTests(res.data);
                }
            }
        } catch (e) {}

        // Segarkan panel Tahap 85 setelah data turun
        if (window._sph85State) {
            window._sph85State.lastPanelSig = '';
            window._sph85State.lastBarSig = '';
        }
        if (typeof window.bk78InjectStudentActiveTestsWidget === 'function') {
            window.bk78InjectStudentActiveTestsWidget();
        }
    }

    function renderDirectStudentPortal() {
        const stu = getDirectStudentSession();
        const appEl = document.getElementById('app');
        if (!stu || !appEl) return false;

        // Pastikan sesi standar tetap tersinkron agar modul CBT (78/82/85) membacanya mulus
        try {
            const j = JSON.stringify(stu);
            localStorage.setItem('edusmart_session', j);
            localStorage.setItem('session', j);
        } catch (e) {}

        appEl.innerHTML = `
            <div id="sb92-student-portal" class="ks-setor-shell sb92-portal-shell">
                <header class="ks-setor-topbar no-print">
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
                            <span class="sb92-cloud-badge">☁️ Supabase Direct</span>
                            <button type="button" class="btn-sm btn-soft-primary" onclick="window.sb92RefreshStudentData()">
                                ↻ Cek Tes & Nilai
                            </button>
                            <button type="button" class="ks-btn-outline" onclick="window.sb92LogoutStudent()">
                                🔄 Ganti Akun / Keluar
                            </button>
                        </div>
                    </div>
                </header>

                <main class="ks-setor-wrap" style="max-width:1120px; padding-top:12px;">
                    <section class="sb92-welcome-card no-print">
                        <div>
                            <h2 style="margin:0 0 3px; font-size:1.12rem; color:#0f172a;">
                                Halo, ${esc(stu.nama)}! 👋
                            </h2>
                            <p style="margin:0; font-size:0.81rem; color:#475569;">
                                ${stu.className ? `<strong>${esc(stu.className)}</strong>` : 'Siswa'}
                                ${stu.nisn ? ` • NISN: <code>${esc(stu.nisn)}</code>` : ''}
                                ${stu.username ? ` • Akun: <code>${esc(stu.username)}</code>` : ''}
                            </p>
                        </div>
                        <div style="font-size:0.76rem; color:#065f46; font-weight:700;">
                            ✓ Terhubung langsung ke server sekolah
                        </div>
                    </section>
                </main>
            </div>
        `;

        // Panggil Portal Siswa Live Hub (Tahap 85) agar panel Tes Aktif, Riwayat & Detail Nilai langsung tampil
        if (window._sph85State) {
            window._sph85State.lastPanelSig = '';
            window._sph85State.lastBarSig = '';
        }
        if (typeof window.bk78InjectStudentActiveTestsWidget === 'function') {
            window.bk78InjectStudentActiveTestsWidget();
        }

        // Tarik tes & nilai terbaru dari Cloud di latar belakang
        setTimeout(() => pullStudentCloudAndSubmissions(stu), 120);
        return true;
    }

    function openDirectStudentPortal(row) {
        saveDirectStudentSession(row);
        window.location.hash = '#/siswa/portal';
        setTimeout(() => {
            if (!document.getElementById('sb92-student-portal')) {
                renderDirectStudentPortal();
            }
        }, 50);
    }

    window.sb92RefreshStudentData = async function () {
        const stu = getDirectStudentSession();
        if (!stu) return;
        await pullStudentCloudAndSubmissions(stu);
        if (typeof window.showToast === 'function') {
            window.showToast('✓ Daftar tes & nilai terbaru dari guru telah diperiksa.', 'success');
        }
    };

    window.sb92LogoutStudent = function () {
        if (!confirm('Keluar dari akun siswa saat ini?')) return;
        clearDirectStudentSession();
        window.location.hash = '#/';
        setTimeout(() => window.location.reload(), 100);
    };

    // =========================================================
    // 5. PENCEGAT FORM LOGIN SISWA & MAGIC LINK (DIRECT SUPABASE)
    // =========================================================
    function isNonStudentExplicit(container) {
        const p = getHashPath().toLowerCase();
        if (p.includes('admin') || p.includes('kepsek')) return true;
        const activeTab = document.querySelector('#app .active, #app [aria-selected="true"]');
        if (activeTab && /(admin|kepsek|kepala sekolah)/i.test(activeTab.textContent || '')) return true;
        return false;
    }

    function isStudentExplicit(container) {
        const p = getHashPath().toLowerCase();
        if (p.includes('siswa') || p.includes('student')) return true;
        const activeTab = document.querySelector('#app .active, #app [aria-selected="true"]');
        if (activeTab && /siswa|student/i.test(activeTab.textContent || '')) return true;
        const txt = ((container?.closest('section, .card, .login-card, #app')?.textContent) || '').toLowerCase();
        return txt.includes('login siswa') || txt.includes('portal siswa') || txt.includes('masuk siswa');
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

    async function tryDirectSupabaseStudentLogin(uVal, pVal, isStudentTab, eventToStop = null) {
        if (state.loggingIn || !uVal || !pVal) return;
        state.loggingIn = true;

        try {
            const res = await queryStudentAccountDirect(uVal, pVal);

            if (res.status === 'ok' && res.row) {
                if (typeof window.showToast === 'function') {
                    window.showToast(`✅ Selamat datang, ${res.row.nama}!`, 'success');
                }
                openDirectStudentPortal(res.row);
                return true;
            }

            if (isStudentTab) {
                if (res.status === 'wrong_password') {
                    if (typeof window.showToast === 'function') {
                        window.showToast(`🔑 Username "${uVal}" ditemukan di Supabase, tetapi password belum cocok. Klik ikon 👁️ untuk cek ketikan.`, 'warning');
                    }
                    return false;
                }
                if (res.status === 'table_error') {
                    if (typeof window.showToast === 'function') {
                        window.showToast(`⚠️ Tabel Supabase belum siap (${res.error}). Pastikan SQL Tahap 92 sudah dijalankan di Supabase.`, 'warning');
                    }
                    return false;
                }
                if (res.status === 'not_found') {
                    // Fallback: jika guru belum sempat klik migrasi, coba cocokkan dari penyimpanan lokal Tahap 91
                    if (typeof window.sl91InspectLogin === 'function') {
                        const localAccs = window.sl91InspectLogin(uVal) || [];
                        const hit = localAccs.find(a => matchPasswordLoose(pVal, a.password));
                        if (hit) {
                            openDirectStudentPortal({
                                student_key: hit.id || hit.username,
                                student_id: hit.siswaId || hit.id,
                                school_id: hit.schoolId || '',
                                school_name: hit.schoolName || '',
                                class_id: hit.classId || '',
                                class_name: hit.className || '',
                                nama: hit.nama,
                                nisn: hit.nisn || '',
                                username: hit.username,
                                password: hit.password
                            });
                            return true;
                        }
                    }
                    if (typeof window.showToast === 'function') {
                        window.showToast(`⚠️ Akun "${uVal}" belum ada di tabel Supabase. Minta Guru Kelas menekan tombol "🚀 Migrasi Akun ke Tabel Supabase".`, 'warning');
                    }
                }
            }
            return false;
        } finally {
            state.loggingIn = false;
        }
    }

    // Jika sedang di tab/halaman Login Siswa -> langsung intercept & autentikasi ke Supabase < 0,5 detik!
    document.addEventListener('submit', (event) => {
        if (document.getElementById('sb92-student-portal')) return;
        const formEl = event.target;
        if (!formEl || !formEl.querySelector('input[type="password"], input[data-sl91-pwd="1"]')) return;
        if (isNonStudentExplicit(formEl)) return;

        const { uVal, pVal } = readFormCreds(formEl);
        if (!uVal || !pVal) return;

        if (isStudentExplicit(formEl)) {
            event.preventDefault();
            event.stopImmediatePropagation();
            tryDirectSupabaseStudentLogin(uVal, pVal, true);
        } else {
            // Form login umum: tunggu 450ms; jika login guru/admin tidak berhasil, cek tabel siswa Supabase
            setTimeout(() => {
                const role = getAnyActiveRole();
                if (role && role !== 'siswa') return;
                if (document.getElementById('sb92-student-portal')) return;
                tryDirectSupabaseStudentLogin(uVal, pVal, false);
            }, 450);
        }
    }, true);

    document.addEventListener('click', (event) => {
        if (document.getElementById('sb92-student-portal')) return;
        const btn = event.target?.closest?.('button[type="button"]');
        if (!btn || btn.classList.contains('sl91-eye-btn')) return;
        if (!/^(masuk|login|sign\s*in)/i.test((btn.textContent || '').trim())) return;

        const box = btn.closest('form, .login-card, .card, section, #app');
        if (!box || !box.querySelector('input[type="password"], input[data-sl91-pwd="1"]')) return;
        if (isNonStudentExplicit(box)) return;

        const { uVal, pVal } = readFormCreds(box);
        if (!uVal || !pVal) return;

        if (isStudentExplicit(box)) {
            event.preventDefault();
            event.stopImmediatePropagation();
            tryDirectSupabaseStudentLogin(uVal, pVal, true);
        } else {
            setTimeout(() => {
                const role = getAnyActiveRole();
                if (role && role !== 'siswa') return;
                if (document.getElementById('sb92-student-portal')) return;
                tryDirectSupabaseStudentLogin(uVal, pVal, false);
            }, 450);
        }
    }, true);

    // Dukung Magic Link / QR Code (#/siswa/magic?m=...) langsung via tabel Supabase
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

            const res = await queryStudentAccountDirect(payload.u, payload.p, payload.c || '');
            if (res.status === 'ok' && res.row) {
                if (typeof window.showToast === 'function') {
                    window.showToast(`✅ Berhasil masuk sebagai ${res.row.nama}!`, 'success');
                }
                openDirectStudentPortal(res.row);
                return true;
            }
        } catch (e) {}
        return false;
    }

    // =========================================================
    // 6. MIGRASI 1-KLIK & AUTO-SYNC AKUN SISWA DARI GURU KE SUPABASE
    // =========================================================
    function collectTeacherClassStudentsForSupabase() {
        const c = core();
        const sess = c?.getSession();
        if (!c || !sess) return [];
        const { school, allowedClasses } = c.getSchoolAndClasses(sess);

        // Gabungkan dari GuruAsesmenCore + pemindai lintas sumber Tahap 91
        const scannedAll = typeof window.sl91InspectLogin === 'function'
            ? (() => {
                // Panggil tanpa spam console
                const origLog = console.log;
                const origTbl = console.table;
                console.log = () => {};
                console.table = () => {};
                try { return window.sl91InspectLogin(''); } finally { console.log = origLog; console.table = origTbl; }
            })()
            : [];

        const rowsByKey = new Map();
        const allowedIdSet = new Set(allowedClasses.map(cl => String(cl.id)));

        const pushAccount = (acc) => {
            const u = String(acc.username || '').trim();
            const p = String(acc.password || '').trim();
            if (!u || !p) return;
            const cid = String(acc.classId || '');
            const sid = String(acc.schoolId || school?.id || '');
            const stuId = String(acc.siswaId || acc.id || u);
            const studentKey = `${sid || 'sch'}::${cid || 'cls'}::${stuId}`;

            rowsByKey.set(studentKey, {
                student_key: studentKey,
                school_id: sid,
                school_name: String(acc.schoolName || school?.nama || ''),
                class_id: cid,
                class_name: String(acc.className || allowedClasses.find(cl => String(cl.id) === cid)?.namaKelas || ''),
                student_id: stuId,
                nama: String(acc.nama || u).trim(),
                nisn: String(acc.nisn || '').trim(),
                username: u,
                username_norm: u.toLowerCase(),
                password: p,
                meta: { migratedBy: sess.nama || 'Guru', role: 'siswa' },
                updated_at: new Date().toISOString()
            });
        };

        // 1. Dari pemindai akun lintas sumber yang masuk kelas diizinkan / sekolah guru
        (scannedAll || []).forEach(a => {
            if (!a) return;
            if (allowedIdSet.size > 0 && a.classId && !allowedIdSet.has(String(a.classId))) return;
            if (school?.id && a.schoolId && a.schoolId !== school.id) return;
            pushAccount(a);
        });

        // 2. Pastikan daftar siswa di setiap kelas guru ikut tercakup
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
                    window.showToast('Belum ditemukan akun siswa (username & password) untuk dimigrasi di kelas ini.', 'warning');
                }
                return { ok: false, count: 0 };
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
                    window.showToast(`❌ Gagal migrasi ke Supabase: ${res.error}. Pastikan SQL Tahap 92 sudah dijalankan.`, 'warning');
                }
                return { ok: false, count: 0, error: res.error };
            }

            const clk = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            state.lastMigratedInfo = `${payloadRows.length} akun tersimpan ke tabel Supabase (${clk})`;
            if (!silent && typeof window.showToast === 'function') {
                window.showToast(`🚀 Sukses! ${payloadRows.length} akun siswa kini aktif di tabel khusus Supabase — siswa bisa langsung login dari HP mana pun!`, 'success');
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
    // 7. DIRECT CBT SUBMISSIONS: 1 BARIS = 1 SISWA (ANTI TIMPA)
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
        if (!force && state.lastPullTestKey === linked.id && (now - state.lastPullTestAt) < 12000) {
            return 0;
        }
        state.lastPullTestKey = linked.id;
        state.lastPullTestAt = now;

        const res = await sbRest('GET', TBL_SUBMISSIONS, `select=*&test_id=eq.${encodeURIComponent(linked.id)}&limit=300`);
        if (!res.ok || !Array.isArray(res.data) || res.data.length === 0) return 0;

        const merged = mergeDirectSubmissionsIntoLocalTests(res.data);
        if (merged > 0 && typeof window.sr84ForcePullAndReconcile === 'function' && !force) {
            // Jalankan rekonsiliasi lokal agar langsung masuk ke matriks Analisis Nilai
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
        if (state.cbtHooksInstalled) return;
        if (typeof window.bk78SubmitStudentCbt !== 'function') return;

        // A. Kirim 1 baris langsung ke portal_cbt_submissions saat siswa menekan Kumpulkan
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

        // B. Saat guru klik "🔄 Tarik Cloud & Sinkron Jawaban" (Tahap 84) -> ikut tarik portal_cbt_submissions
        if (typeof window.sr84ForcePullAndReconcile === 'function' && !window.sr84ForcePullAndReconcile._isSb92Wrapped) {
            const origRec = window.sr84ForcePullAndReconcile;
            window.sr84ForcePullAndReconcile = async function () {
                await pullDirectSubmissionsForActiveAnalisis(true);
                return origRec.apply(this, arguments);
            };
            window.sr84ForcePullAndReconcile._isSb92Wrapped = true;
        }

        // C. Saat guru klik tombol "← Kembali ke Portal Siswa" di layar CBT selesai -> arahkan ke #/siswa/portal bila sesi direct aktif
        document.addEventListener('click', (event) => {
            if (!getDirectStudentSession()) return;
            const btn = event.target?.closest?.('button');
            if (!btn) return;
            const onclk = btn.getAttribute('onclick') || '';
            if (onclk.includes('#/siswa/dashboard')) {
                event.preventDefault();
                event.stopImmediatePropagation();
                window.location.hash = '#/siswa/portal';
                renderDirectStudentPortal();
            }
        }, true);

        // D. Auto-sync ke tabel Supabase saat guru menyimpan/generate akun siswa di Data Kelas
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
    // 8. ROUTER ANTI-BOUNCE & DIAGNOSTIK CONSOLE (sb92Inspect)
    // =========================================================
    function isDirectStudentRoute(path) {
        const p = String(path || '').toLowerCase().replace(/\/+$/, '');
        if (p === '/siswa/portal') return true;
        if ((p === '/siswa/dashboard' || p === '/siswa') && getDirectStudentSession()) return true;
        return false;
    }

    window.sb92Inspect = async function () {
        const creds = getSupabaseCreds();
        const accRes = creds ? await sbRest('GET', TBL_ACCOUNTS, 'select=student_key,nama,username,class_name&limit=5') : { ok: false, error: 'No creds' };
        const subRes = creds ? await sbRest('GET', TBL_SUBMISSIONS, 'select=submission_key,student_name,nilai&limit=5') : { ok: false, error: 'No creds' };
        const info = {
            supabaseUrlTerbaca: creds ? creds.url : 'TIDAK TERBACA',
            tabelAkunSiswaSiap: accRes.ok ? `YA (sampel ${accRes.data?.length || 0} baris)` : `BELUM (${accRes.error})`,
            tabelJawabanCbtSiap: subRes.ok ? `YA (sampel ${subRes.data?.length || 0} baris)` : `BELUM (${subRes.error})`,
            sesiDirectSiswaAktif: getDirectStudentSession()?.nama || 'Tidak'
        };
        console.table([info]);
        return { info, sampleAccounts: accRes.data, sampleSubmissions: subRes.data };
    };

    window.addEventListener('hashchange', (event) => {
        const p = getHashPath();
        if (p.toLowerCase() === '/siswa/magic') {
            event.stopImmediatePropagation();
            handleMagicDirectRoute();
            return;
        }
        if (isDirectStudentRoute(p)) {
            event.stopImmediatePropagation();
            renderDirectStudentPortal();
            return;
        }
        if (p.toLowerCase().startsWith('/guru/analisis-nilai')) {
            setTimeout(() => pullDirectSubmissionsForActiveAnalisis(false), 300);
        }
        setTimeout(injectGuruMigrationButton, 220);
    }, true);

    window.addEventListener('DOMContentLoaded', () => {
        installCbtDirectHooks();

        if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isSb92Wrapped) {
            const origRoute = window.handleRouteChange;
            window.handleRouteChange = function (...args) {
                const p = getHashPath();
                if (p.toLowerCase() === '/siswa/magic') {
                    handleMagicDirectRoute();
                    return true;
                }
                if (isDirectStudentRoute(p)) {
                    return renderDirectStudentPortal();
                }
                return origRoute.apply(this, args);
            };
            window.handleRouteChange._isSb92Wrapped = true;
        }

        // Penjaga DOM: jika sesi Direct Siswa aktif di #/siswa/portal tetapi tertimpa render lain -> pulihkan instan
        const obs = new MutationObserver(() => {
            if (!state.cbtHooksInstalled) installCbtDirectHooks();
            const p = getHashPath();
            if (isDirectStudentRoute(p) && !document.getElementById('sb92-student-portal')) {
                renderDirectStudentPortal();
                return;
            }
            if (p.toLowerCase().startsWith('/guru')) {
                injectGuruMigrationButton();
            }
        });
        obs.observe(document.body, { childList: true, subtree: true });

        setTimeout(() => {
            installCbtDirectHooks();
            const p = getHashPath();
            if (p.toLowerCase() === '/siswa/magic') {
                handleMagicDirectRoute();
            } else if (isDirectStudentRoute(p)) {
                renderDirectStudentPortal();
            } else if (p.toLowerCase().startsWith('/guru/analisis-nilai')) {
                pullDirectSubmissionsForActiveAnalisis(false);
            } else {
                injectGuruMigrationButton();
            }
        }, 280);
    });
})();