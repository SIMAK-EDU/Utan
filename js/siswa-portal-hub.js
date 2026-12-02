/* =========================================================
   TAHAP 85: PORTAL SISWA LIVE HUB (js/siswa-portal-hub.js)
   - NON-DESTRUKTIF: TANPA MEMBONGKAR js/app.js & FILE LAMA
   - NOTIFIKASI TES PERSISTEN 1-KLIK DI LUAR #app (ANTI-TERTIMPA)
   - AUTO-PULL SUPABASE CLOUD (LOGIN + FOCUS + INTERVAL 30 DTK)
   - PENCOCOKAN KELAS & SISWA 4 LAPIS (ID, ROSTER, ROMAWI IV/4)
   - PANEL DETAIL NILAI & PROGRES SISWA (TANGGAL, MAPEL, KKTP)
   - DIAGNOSTIK 1-BARIS DI CONSOLE: sph85InspectStudent()
   ========================================================= */

(function initSiswaPortalHubTahap85() {
    if (window._sph85Initialized) return;
    window._sph85Initialized = true;

    const POLL_INTERVAL_MS = 30000;

    const state = {
        activeTab: 'aktif',        // 'aktif' | 'selesai' | 'nilai'
        filterMapel: 'all',
        drawerOpen: false,
        isPulling: false,
        lastPullAt: 0,
        lastCheckText: '',
        pollTimer: 0,
        lastPanelSig: '',
        lastBarSig: ''
    };
    window._sph85State = state;

    // =========================================================
    // 1. HELPER UMUM, FORMAT TANGGAL & NORMALISASI KELAS ROMAWI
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
        return (window.location.hash.replace(/^#/, '').split('?')[0] || '/').trim();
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

    function formatDuration(sec) {
        const s = Math.max(0, Math.round(Number(sec) || 0));
        if (!s) return '';
        const m = Math.floor(s / 60);
        const r = s % 60;
        if (m === 0) return `${r} dtk`;
        return r > 0 ? `${m} mnt ${r} dtk` : `${m} mnt`;
    }

    function normText(str) {
        return String(str || '')
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    // Setarakan "Kelas IV", "Kelas 4", "IV A", "4A" agar pencocokan nama kelas akurat
    function normClassName(str) {
        let s = normText(str)
            .replace(/\bkelas\b/g, '')
            .replace(/\bkls\b/g, '')
            .trim();
        const romanMap = [
            [/\bvi\b/g, '6'],
            [/\bv\b/g, '5'],
            [/\biv\b/g, '4'],
            [/\biii\b/g, '3'],
            [/\bii\b/g, '2'],
            [/\bi\b/g, '1']
        ];
        romanMap.forEach(([rx, num]) => { s = s.replace(rx, num); });
        return s.replace(/\s+/g, '');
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

    function getStudentSession() {
        const keys = ['edusmart_session', 'session', 'portal_session', 'currentUser'];
        for (const k of keys) {
            try {
                const raw = localStorage.getItem(k);
                if (!raw) continue;
                const obj = JSON.parse(raw);
                if (!obj || typeof obj !== 'object') continue;
                const role = String(obj.role || obj.peran || '').toLowerCase().trim();
                if (role === 'siswa' || role === 'student') return obj;
            } catch (e) {}
        }
        return null;
    }

    // =========================================================
    // 2. RESOLUSI IDENTITAS SISWA & KELAS 4 LAPIS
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
            if (!prev || String(t.updatedAt || '') > String(prev.updatedAt || '')) {
                byId.set(t.id, t);
            }
        });
        return Array.from(byId.values());
    }

    function collectAllKnownClassesAndRosters() {
        const c = core();
        const classMap = new Map(); // classId -> { id, namaKelas, schoolId, students }

        const addClass = (cid, namaKelas, schoolId) => {
            if (!cid) return;
            const prev = classMap.get(cid);
            if (!prev) {
                classMap.set(cid, {
                    id: String(cid),
                    namaKelas: String(namaKelas || ''),
                    schoolId: String(schoolId || ''),
                    students: c ? c.getStudentsForClass(String(cid)) : []
                });
            } else {
                if (!prev.namaKelas && namaKelas) prev.namaKelas = String(namaKelas);
                if (!prev.schoolId && schoolId) prev.schoolId = String(schoolId);
            }
        };

        // Sumber 1: Daftar kelas dari data sekolah/database utama
        try {
            const schools = readRaw('schools', []);
            if (Array.isArray(schools)) {
                schools.forEach(sc => {
                    (sc?.classes || sc?.kelas || []).forEach(cl => {
                        if (cl?.id) addClass(cl.id, cl.namaKelas || cl.nama || cl.name, sc.id);
                    });
                });
            }
            const classes = readRaw('classes', []);
            if (Array.isArray(classes)) {
                classes.forEach(cl => {
                    if (cl?.id) addClass(cl.id, cl.namaKelas || cl.nama || cl.name, cl.schoolId);
                });
            }
        } catch (e) {}

        // Sumber 2: Semua kelas yang pernah menerbitkan Tes CBT atau Rekap Tanggal
        getAllTestsMerged().forEach(t => {
            if (t?.classId) addClass(t.classId, t.className, t.schoolId);
        });
        const ledgers = readRaw('guru_rekap_tanggal_v1', {});
        if (ledgers && typeof ledgers === 'object') {
            Object.entries(ledgers).forEach(([cid, ldg]) => {
                const first = Array.isArray(ldg?.entries) ? ldg.entries[0] : null;
                addClass(cid, first?.className || '', '');
            });
        }

        return Array.from(classMap.values());
    }

    function resolveStudentIdentity(stuSess) {
        const rawIds = [stuSess.siswaId, stuSess.studentId, stuSess.userId, stuSess.id]
            .map(x => String(x || '').trim())
            .filter(Boolean);
        const rawClassId = String(stuSess.classId || stuSess.kelasId || stuSess.idKelas || '').trim();
        const rawClassName = String(stuSess.className || stuSess.namaKelas || stuSess.kelas || '').trim();
        const rawSchoolId = String(stuSess.schoolId || stuSess.sekolahId || '').trim();
        const rawName = String(stuSess.nama || stuSess.name || stuSess.fullName || 'Siswa').trim();
        const rawNisn = String(stuSess.nisn || stuSess.nis || '').trim().toLowerCase();
        const rawUser = String(stuSess.username || '').trim().toLowerCase();

        const normMyName = normText(rawName);
        const normMyClass = normClassName(rawClassName);
        const allClasses = collectAllKnownClassesAndRosters();

        const matchedClassIds = new Set();
        const matchedStudentIds = new Set(rawIds);
        let resolvedClassName = rawClassName;
        let resolvedSchoolId = rawSchoolId;

        if (rawClassId) matchedClassIds.add(rawClassId);

        // Lapis 1 & 2: Pindai roster seluruh kelas untuk menemukan kecocokan siswa (ID / NISN / Nama)
        allClasses.forEach(cl => {
            if (rawSchoolId && cl.schoolId && cl.schoolId !== rawSchoolId) return;

            const isClassIdHit = rawClassId && cl.id === rawClassId;
            const isClassNameHit = normMyClass && cl.namaKelas && normClassName(cl.namaKelas) === normMyClass;

            const hitSw = (cl.students || []).find(sw => {
                if (!sw) return false;
                const swIds = [sw.id, sw.siswaId, sw.userId].map(x => String(x || '').trim()).filter(Boolean);
                if (swIds.some(x => rawIds.includes(x))) return true;
                const swNisn = String(sw.nisn || sw.nis || '').trim().toLowerCase();
                if (rawNisn && swNisn && rawNisn === swNisn) return true;
                const swUser = String(sw.username || '').trim().toLowerCase();
                if (rawUser && swUser && rawUser === swUser) return true;
                if (normMyName && normText(sw.nama) === normMyName) return true;
                return false;
            });

            if (hitSw) {
                matchedClassIds.add(cl.id);
                matchedStudentIds.add(String(hitSw.id));
                if (!resolvedClassName && cl.namaKelas) resolvedClassName = cl.namaKelas;
                if (!resolvedSchoolId && cl.schoolId) resolvedSchoolId = cl.schoolId;
            } else if (isClassIdHit || isClassNameHit) {
                matchedClassIds.add(cl.id);
                if (!resolvedClassName && cl.namaKelas) resolvedClassName = cl.namaKelas;
                if (!resolvedSchoolId && cl.schoolId) resolvedSchoolId = cl.schoolId;
            }
        });

        return {
            nama: rawName,
            normName: normMyName,
            nisn: rawNisn,
            username: rawUser,
            schoolId: resolvedSchoolId,
            className: resolvedClassName,
            normClass: normClassName(resolvedClassName),
            classIds: Array.from(matchedClassIds),
            studentIds: Array.from(matchedStudentIds)
        };
    }

    function isTestForStudent(test, ident) {
        if (!test || !ident) return false;
        if (ident.schoolId && test.schoolId && test.schoolId !== ident.schoolId) return false;
        if (ident.classIds.length > 0 && test.classId && ident.classIds.includes(String(test.classId))) return true;
        if (ident.normClass && test.className && normClassName(test.className) === ident.normClass) return true;
        // Fallback: jika siswa tidak membawa classId sama sekali namun sudah pernah submit di tes ini
        if (findStudentSubmission(test, ident)) return true;
        return false;
    }

    function findStudentSubmission(test, ident) {
        const subs = test?.submissions || {};
        for (const sid of ident.studentIds) {
            if (subs[sid]) return { key: sid, sub: subs[sid] };
        }
        // Cek pencocokan berdasarkan nama atau NISN pada nilai submission
        for (const [k, v] of Object.entries(subs)) {
            if (!v || typeof v !== 'object') continue;
            if (ident.normName && normText(v.studentName || v.nama) === ident.normName) {
                return { key: k, sub: v };
            }
            if (ident.nisn && String(v.nisn || '').trim().toLowerCase() === ident.nisn) {
                return { key: k, sub: v };
            }
        }
        return null;
    }

    function isRetakeAllowedForStudent(test, ident, subKey) {
        const retakes = test?.retakeAllowed || {};
        if (subKey && retakes[subKey]) return true;
        return ident.studentIds.some(sid => Boolean(retakes[sid]));
    }

    // =========================================================
    // 3. KUMPULKAN DETAIL NILAI TERPADU SISWA (REKAP + CBT + PAKET)
    // =========================================================
    function collectStudentGradeHistory(ident, matchedTests) {
        const recordsByKey = new Map(); // sourcePaketId / testId -> record

        const putRecord = (key, rec) => {
            const prev = recordsByKey.get(key);
            if (!prev || rec.priority > prev.priority) {
                recordsByKey.set(key, rec);
            }
        };

        // 1. Dari Rekap Penilaian Kronologis Tahap 83 (Prioritas tertinggi: sudah punya Effective Date & Remedial)
        const allLedgers = readRaw('guru_rekap_tanggal_v1', {});
        if (allLedgers && typeof allLedgers === 'object') {
            Object.entries(allLedgers).forEach(([cid, ledger]) => {
                if (ident.classIds.length > 0 && !ident.classIds.includes(cid)) return;
                (ledger?.entries || []).forEach(e => {
                    let g = null;
                    for (const sid of ident.studentIds) {
                        if (e.grades?.[sid]) { g = e.grades[sid]; break; }
                    }
                    if (!g || (g.final === null && g.orig === null && !(g.pendingEssay > 0))) return;

                    const isPending = (g.pendingEssay > 0) && (g.remedial === null || g.remedial === undefined);
                    putRecord(e.sourcePaketId || e.id, {
                        key: e.sourcePaketId || e.id,
                        priority: 3,
                        tanggal: e.tanggalAsesmen || todayISO(),
                        executedAt: g.executedAt || e.lastExecutionAt || '',
                        mapel: e.mapel || 'Umum',
                        jenis: e.jenis || 'formatif',
                        judul: e.judul || 'Asesmen',
                        nilai: g.final !== null && g.final !== undefined ? Number(g.final) : (g.orig !== null ? Number(g.orig) : null),
                        orig: g.orig,
                        remedial: g.remedial,
                        kktp: Number(e.kktpAmbang) || 75,
                        isPending,
                        note: g.overrideReason || (g.remedial !== null && g.remedial !== undefined ? `Remedial (${g.remedial})` : '')
                    });
                });
            });
        }

        // 2. Dari Tes CBT Online (Tahap 78/82/84)
        matchedTests.forEach(t => {
            const found = findStudentSubmission(t, ident);
            if (!found) return;
            const sub = found.sub;
            const isPending = sub.isFinal === false || (sub.essayPendingCount > 0);
            putRecord(t.paketId || t.id, {
                key: t.paketId || t.id,
                priority: 2,
                tanggal: t.tanggal || (sub.submittedAt || '').slice(0, 10) || todayISO(),
                executedAt: sub.submittedAt || '',
                mapel: t.mapel || 'Umum',
                jenis: t.jenis || 'formatif',
                judul: t.judul || 'Tes Online',
                nilai: t.showScoreToStudent === false ? null : (sub.nilai !== undefined ? Number(sub.nilai) : null),
                orig: sub.nilai,
                remedial: null,
                kktp: Number(t.kktpAmbang) || 75,
                isPending,
                hiddenScore: t.showScoreToStudent === false,
                note: isPending ? 'Menunggu koreksi uraian guru' : ''
            });
        });

        // 3. Dari Paket Analisis Nilai (Tahap 73) — menangkap asesmen luring / input manual guru
        const c = core();
        if (c) {
            ident.classIds.forEach(cid => {
                c.getClassPackages(cid).forEach(p => {
                    let stuRow = null;
                    for (const sid of ident.studentIds) {
                        if (p.scores?.[sid] && Object.keys(p.scores[sid]).length > 0) {
                            stuRow = p.scores[sid];
                            break;
                        }
                    }
                    if (!stuRow) return;
                    let earned = 0;
                    let maxSkor = 0;
                    let any = false;
                    (p.questions || []).forEach(q => {
                        const b = Number(q.bobot) || 1;
                        maxSkor += b;
                        const v = stuRow[q.id];
                        if (v !== undefined && v !== null && v !== '') {
                            any = true;
                            earned += Number(v) || 0;
                        }
                    });
                    if (!any || maxSkor <= 0) return;
                    putRecord(p.id, {
                        key: p.id,
                        priority: 1,
                        tanggal: p.tanggal || todayISO(),
                        executedAt: p.updatedAt || '',
                        mapel: p.mapel || 'Umum',
                        jenis: p.jenis || 'formatif',
                        judul: p.judul || 'Asesmen',
                        nilai: Math.round((earned * 100) / maxSkor),
                        orig: Math.round((earned * 100) / maxSkor),
                        remedial: null,
                        kktp: Number(p.kktpAmbang) || 75,
                        isPending: false,
                        note: ''
                    });
                });
            });
        }

        return Array.from(recordsByKey.values()).sort((a, b) =>
            String(b.tanggal || '').localeCompare(String(a.tanggal || '')) ||
            String(b.executedAt || '').localeCompare(String(a.executedAt || ''))
        );
    }

    // =========================================================
    // 4. AUTO-PULL SUPABASE CLOUD UNTUK PORTAL SISWA
    // =========================================================
    async function pullCloudForStudent(manual = false) {
        if (state.isPulling) return;
        const path = getHashPath().toLowerCase();
        // Jangan ganggu siswa saat sedang aktif mengerjakan tes
        if (path.startsWith('/siswa/tes-bank')) return;
        if (!getStudentSession()) return;

        state.isPulling = true;
        renderPersistentNotifBar();

        try {
            const hosts = [window.PortalCloudDB, window.EduCloudSync, window.CloudSync];
            const names = ['forcePull', 'pullFromCloud', 'pullAll', 'pullNow', 'hydrateFromCloud', 'refreshFromCloud', 'loadFromCloud', 'pull'];
            for (const h of hosts) {
                if (!h || typeof h !== 'object') continue;
                for (const fn of names) {
                    if (typeof h[fn] === 'function') {
                        await Promise.race([
                            Promise.resolve(h[fn](true)).catch(() => {}),
                            new Promise(r => setTimeout(r, 4500))
                        ]);
                        break;
                    }
                }
            }
            state.lastPullAt = Date.now();
            state.lastCheckText = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
            if (manual && typeof window.showToast === 'function') {
                window.showToast('✓ Daftar tes & nilai terbaru dari guru berhasil diperiksa.', 'info');
            }
        } catch (e) {
            console.warn('[Tahap 85 - Pull Siswa]', e);
        } finally {
            state.isPulling = false;
            state.lastBarSig = '';
            state.lastPanelSig = '';
            syncStudentHubUI();
        }
    }

    function ensureStudentPolling() {
        const stuSess = getStudentSession();
        const path = getHashPath().toLowerCase();
        if (!stuSess || path.startsWith('/siswa/tes-bank')) {
            if (state.pollTimer) {
                clearInterval(state.pollTimer);
                state.pollTimer = 0;
            }
            return;
        }
        if (!state.pollTimer) {
            state.pollTimer = setInterval(() => {
                if (document.visibilityState === 'visible') {
                    pullCloudForStudent(false);
                }
            }, POLL_INTERVAL_MS);
        }
    }

    // =========================================================
    // 5. COMPUTE DATA & RENDER PITA NOTIFIKASI PERSISTEN (LUAR #app)
    // =========================================================
    function buildStudentSnapshot() {
        const stuSess = getStudentSession();
        if (!stuSess) return null;

        const ident = resolveStudentIdentity(stuSess);
        const allTests = getAllTestsMerged();
        const matchedTests = allTests.filter(t => isTestForStudent(t, ident));
        const today = todayISO();

        const pendingTests = [];
        const finishedTests = [];

        matchedTests.forEach(t => {
            const subHit = findStudentSubmission(t, ident);
            const retakeOpen = isRetakeAllowedForStudent(t, ident, subHit?.key);
            if (t.active && (!subHit || retakeOpen)) {
                pendingTests.push({ test: t, retakeOpen, isToday: t.tanggal === today });
            } else if (subHit) {
                finishedTests.push({ test: t, sub: subHit.sub });
            }
        });

        pendingTests.sort((a, b) => Number(b.isToday) - Number(a.isToday) || String(b.test.updatedAt || '').localeCompare(String(a.test.updatedAt || '')));
        finishedTests.sort((a, b) => String(b.sub?.submittedAt || '').localeCompare(String(a.sub?.submittedAt || '')));

        const grades = collectStudentGradeHistory(ident, matchedTests);

        return { stuSess, ident, matchedTests, pendingTests, finishedTests, grades };
    }

    function teardownBar() {
        document.body.classList.remove('sph85-has-bar');
        const root = document.getElementById('sph85-bar-root');
        if (root) root.remove();
        state.lastBarSig = '';
    }

    function renderPersistentNotifBar(snapArg) {
        const path = getHashPath().toLowerCase();
        const stuSess = getStudentSession();

        // Sembunyikan saat tidak login siswa atau sedang di tengah pengerjaan soal CBT
        if (!stuSess || path.startsWith('/siswa/tes-bank')) {
            teardownBar();
            return;
        }

        const snap = snapArg || buildStudentSnapshot();
        if (!snap) {
            teardownBar();
            return;
        }

        const { ident, pendingTests, grades } = snap;
        const sig = [
            ident.nama,
            pendingTests.map(x => x.test.id).join(','),
            grades.length,
            state.drawerOpen ? '1' : '0',
            state.isPulling ? '1' : '0',
            state.lastCheckText
        ].join('|');

        let root = document.getElementById('sph85-bar-root');
        if (root && state.lastBarSig === sig) return;
        state.lastBarSig = sig;

        if (!root) {
            root = document.createElement('div');
            root.id = 'sph85-bar-root';
            root.className = 'sph85-bar-root no-print';
            document.body.appendChild(root);
        }
        document.body.classList.add('sph85-has-bar');

        const countPending = pendingTests.length;
        const firstPending = pendingTests[0]?.test || null;

        root.innerHTML = `
            <div class="sph85-bar ${countPending > 0 ? 'has-tests' : ''}">
                <div class="sph85-bar-left" onclick="${countPending > 0 ? 'window.sph85ToggleDrawer()' : ''}">
                    <span class="sph85-bell ${countPending > 0 ? 'is-ring' : ''}">🔔</span>
                    <div class="sph85-bar-text">
                        ${countPending > 0
                            ? `<strong>Ada ${countPending} Tes Online Aktif${ident.className ? ` (${esc(ident.className)})` : ''}!</strong>
                               <span>${countPending === 1 ? `${esc(firstPending.mapel)} — ${esc(firstPending.judul)}` : 'Klik untuk melihat daftar tes & mulai mengerjakan'}</span>`
                            : `<strong>Portal Siswa • ${esc(ident.nama)}${ident.className ? ` (${esc(ident.className)})` : ''}</strong>
                               <span>Tidak ada tes aktif baru${state.lastCheckText ? ` • Dicek ${esc(state.lastCheckText)}` : ''}</span>`}
                    </div>
                </div>

                <div class="sph85-bar-right">
                    ${countPending === 1 ? `
                        <button type="button" class="sph85-cta-btn"
                            onclick="window.sph85OpenTest('${esc(firstPending.id)}')">
                            ▶️ Kerjakan Sekarang
                        </button>
                    ` : (countPending > 1 ? `
                        <button type="button" class="sph85-cta-btn" onclick="window.sph85ToggleDrawer()">
                            📝 Pilih Tes (${countPending})
                        </button>
                    ` : '')}
                    <button type="button" class="sph85-ghost-btn" onclick="window.sph85JumpToNilai()">
                        📊 Nilai (${grades.length})
                    </button>
                    <button type="button" class="sph85-ghost-btn" ${state.isPulling ? 'disabled' : ''}
                        onclick="window.sph85RefreshNow()" title="Periksa tes & nilai terbaru dari guru">
                        ${state.isPulling ? '⏳...' : '↻ Cek Tes'}
                    </button>
                </div>
            </div>

            ${state.drawerOpen && countPending > 0 ? `
                <div class="sph85-drawer">
                    <div class="sph85-drawer-head">
                        <strong>🔔 Daftar Tes Online Siap Dikerjakan (${countPending})</strong>
                        <button type="button" class="sph85-close-x" onclick="window.sph85ToggleDrawer(false)">✕</button>
                    </div>
                    <div class="sph85-drawer-list">
                        ${pendingTests.map(({ test: t, retakeOpen, isToday }) => `
                            <div class="sph85-drawer-item">
                                <div>
                                    <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap; margin-bottom:2px;">
                                        <span class="an73-badge an73-badge-fmt">${esc((t.jenis || 'tes').toUpperCase())} • ${esc(t.mapel)}</span>
                                        ${retakeOpen ? `<span class="al82-pill-unlock">🔓 Izin Ulang</span>` : (isToday ? `<span class="al82-pill-today">Baru Hari Ini</span>` : '')}
                                    </div>
                                    <strong>${esc(t.judul)}</strong>
                                    <small style="display:block; color:#64748b;">
                                        📅 ${esc(formatTanggalId(t.tanggal))} • ${(t.questions || []).length} soal • ⏱️ ${t.durasiMenit || 45} menit
                                    </small>
                                </div>
                                <button type="button" class="ks-btn-primary" style="padding:7px 13px; font-size:0.78rem; white-space:nowrap;"
                                    onclick="window.sph85OpenTest('${esc(t.id)}')">
                                    ▶️ Kerjakan
                                </button>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}
        `;
    }

    // =========================================================
    // 6. PANEL UTAMA DI DASHBOARD SISWA (TES AKTIF, RIWAYAT & NILAI)
    // =========================================================
    function summarizeMix(questions) {
        const cnt = {};
        (questions || []).forEach(q => {
            const t = String(q?.tipe || 'PG').toUpperCase();
            cnt[t] = (cnt[t] || 0) + 1;
        });
        return Object.entries(cnt).map(([t, c]) => `${c} ${t}`).join(' • ');
    }

    function extractTopics(questions) {
        return Array.from(new Set((questions || []).map(q => String(q?.materi || '').trim()).filter(Boolean)));
    }

    function renderDashboardHubPanel(snapArg) {
        const path = getHashPath().toLowerCase();
        if (path.startsWith('/siswa/tes-bank')) return;
        const stuSess = getStudentSession();
        if (!stuSess) return;

        // Bersihkan widget lama Tahap 78/82 agar tampilan bersih tanpa duplikat
        ['siswa-bk78-tests-widget', 'siswa-al82-notif-panel'].forEach(id => {
            const old = document.getElementById(id);
            if (old) old.remove();
        });

        const snap = snapArg || buildStudentSnapshot();
        if (!snap) return;

        const target =
            document.querySelector('#app main') ||
            document.querySelector('#app .container') ||
            document.getElementById('app');
        if (!target) return;

        const { ident, pendingTests, finishedTests, grades } = snap;
        const sig = [
            ident.nama,
            state.activeTab,
            state.filterMapel,
            pendingTests.map(x => x.test.id).join(','),
            finishedTests.map(x => x.test.id + ':' + x.sub?.nilai).join(','),
            grades.map(g => g.key + ':' + g.nilai + ':' + g.tanggal).join(',')
        ].join('|');

        let panel = document.getElementById('sph85-dashboard-panel');
        if (panel && state.lastPanelSig === sig) return;
        state.lastPanelSig = sig;

        if (!panel) {
            panel = document.createElement('section');
            panel.id = 'sph85-dashboard-panel';
            panel.className = 'sph85-dash-panel no-print';
            const topHeader = target.id === 'app' ? target.querySelector(':scope > header, :scope > .navbar, :scope > .topbar') : null;
            if (topHeader) topHeader.insertAdjacentElement('afterend', panel);
            else target.prepend(panel);
        }

        const tab = state.activeTab;

        panel.innerHTML = `
            <div class="sph85-dash-head">
                <div>
                    <h3 style="margin:0; font-size:1.02rem; color:#0f172a;">🎓 Pusat Asesmen & Nilai Belajar</h3>
                    <small style="color:#64748b;">
                        ${esc(ident.nama)}${ident.className ? ` • ${esc(ident.className)}` : ''}
                        ${state.lastCheckText ? ` • Sinkron Cloud ${esc(state.lastCheckText)}` : ''}
                    </small>
                </div>
                <div class="sph85-tabs">
                    <button type="button" class="sph85-tab ${tab === 'aktif' ? 'active' : ''} ${pendingTests.length > 0 ? 'has-new' : ''}"
                        onclick="window.sph85SetTab('aktif')">
                        📝 Tes Aktif <em>${pendingTests.length}</em>
                    </button>
                    <button type="button" class="sph85-tab ${tab === 'selesai' ? 'active' : ''}"
                        onclick="window.sph85SetTab('selesai')">
                        ✅ Riwayat Selesai <em>${finishedTests.length}</em>
                    </button>
                    <button type="button" class="sph85-tab ${tab === 'nilai' ? 'active' : ''}"
                        onclick="window.sph85SetTab('nilai')">
                        📊 Detail Nilai <em>${grades.length}</em>
                    </button>
                </div>
            </div>

            <div class="sph85-dash-body">
                ${tab === 'aktif' ? buildTabAktifHTML(pendingTests) : ''}
                ${tab === 'selesai' ? buildTabSelesaiHTML(finishedTests) : ''}
                ${tab === 'nilai' ? buildTabNilaiHTML(grades) : ''}
            </div>
        `;
    }

    function buildTabAktifHTML(pendingTests) {
        if (pendingTests.length === 0) {
            return `
                <div class="sph85-empty">
                    <div>✨ Belum ada tes online aktif yang perlu dikerjakan saat ini.</div>
                    <button type="button" class="btn-sm btn-soft-primary" onclick="window.sph85RefreshNow()">
                        ↻ Periksa Tes Baru dari Guru
                    </button>
                </div>
            `;
        }
        return `
            <div class="al82-siswa-grid">
                ${pendingTests.map(({ test: t, retakeOpen, isToday }) => {
                    const topics = extractTopics(t.questions);
                    return `
                        <article class="al82-siswa-card ${isToday ? 'is-today' : ''}">
                            <div style="display:flex; justify-content:space-between; gap:6px; align-items:center; flex-wrap:wrap;">
                                <span class="an73-badge an73-badge-fmt">${esc((t.jenis || 'tes').toUpperCase())} • ${esc(t.mapel)}</span>
                                ${retakeOpen
                                    ? `<span class="al82-pill-unlock">🔓 Izin Ulang</span>`
                                    : (isToday ? `<span class="al82-pill-today">🔔 Hari Ini</span>` : `<span class="ks-group-chip">📅 ${esc(formatTanggalId(t.tanggal))}</span>`)}
                            </div>
                            <strong class="al82-siswa-title">${esc(t.judul)}</strong>
                            <div class="siswa-cell-sub">
                                ${esc(summarizeMix(t.questions) || `${(t.questions || []).length} Soal`)} • ⏱️ ${t.durasiMenit || 45} menit
                            </div>
                            ${topics.length > 0 ? `
                                <div class="al82-topic-chips">
                                    ${topics.slice(0, 3).map(tp => `<span>${esc(tp)}</span>`).join('')}
                                    ${topics.length > 3 ? `<span>+${topics.length - 3} topik</span>` : ''}
                                </div>
                            ` : ''}
                            <button type="button" class="ks-btn-primary" style="width:100%; margin-top:auto;"
                                onclick="window.sph85OpenTest('${esc(t.id)}')">
                                ${retakeOpen ? '🔄 Kerjakan Ulang Sekarang' : '▶️ Kerjakan Tes Sekarang'}
                            </button>
                        </article>
                    `;
                }).join('')}
            </div>
        `;
    }

    function buildTabSelesaiHTML(finishedTests) {
        if (finishedTests.length === 0) {
            return `<div class="sph85-empty">Belum ada tes online yang selesai dikerjakan.</div>`;
        }
        return `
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
                            <div class="siswa-cell-sub">
                                Dikumpulkan pukul ${formatClock(sub.submittedAt)}${sub.durationSec ? ` • Durasi ${formatDuration(sub.durationSec)}` : ''}
                            </div>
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
        `;
    }

    function buildTabNilaiHTML(grades) {
        if (grades.length === 0) {
            return `<div class="sph85-empty">Belum ada nilai asesmen yang tercatat. Nilai akan otomatis tampil di sini setelah asesmen dilaksanakan.</div>`;
        }

        const mapels = Array.from(new Set(grades.map(g => g.mapel).filter(Boolean))).sort();
        const filtered = state.filterMapel === 'all' ? grades : grades.filter(g => g.mapel === state.filterMapel);

        // Ringkasan rata-rata per mata pelajaran
        const avgByMapel = mapels.map(m => {
            const vals = grades
                .filter(g => g.mapel === m && g.nilai !== null && !g.hiddenScore && !g.isPending)
                .map(g => Number(g.nilai));
            const avg = vals.length > 0 ? Math.round(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
            return { mapel: m, count: grades.filter(g => g.mapel === m).length, avg };
        });

        return `
            <div class="sph85-mapel-summary">
                ${avgByMapel.map(m => `
                    <button type="button" class="sph85-mapel-chip ${state.filterMapel === m.mapel ? 'active' : ''}"
                        onclick="window.sph85SetMapelFilter('${esc(state.filterMapel === m.mapel ? 'all' : m.mapel)}')">
                        <span>${esc(m.mapel)}</span>
                        <strong>${m.avg !== null ? m.avg : '-'}</strong>
                        <small>${m.count} tes</small>
                    </button>
                `).join('')}
                ${state.filterMapel !== 'all' ? `
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="window.sph85SetMapelFilter('all')">
                        ✕ Semua Mapel
                    </button>
                ` : ''}
            </div>

            <div class="al82-table-scroll">
                <table class="data-table al82-mini-table">
                    <thead>
                        <tr>
                            <th style="width:115px;">Tanggal</th>
                            <th>Mata Pelajaran</th>
                            <th class="col-center" style="width:85px;">Jenis</th>
                            <th>Judul / Materi Asesmen</th>
                            <th class="col-center" style="width:80px;">Nilai</th>
                            <th class="col-center" style="width:130px;">Status KKTP</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${filtered.map(g => {
                            const hasVal = g.nilai !== null && !g.hiddenScore;
                            const tuntas = hasVal && Number(g.nilai) >= (Number(g.kktp) || 75);
                            return `
                                <tr>
                                    <td><strong>${esc(formatTanggalId(g.tanggal))}</strong></td>
                                    <td>${esc(g.mapel)}</td>
                                    <td class="col-center">
                                        <span class="rt83-th-tag tag-${esc(g.jenis)}">${esc((g.jenis || 'fmt').toUpperCase())}</span>
                                    </td>
                                    <td>
                                        <div>${esc(g.judul)}</div>
                                        ${g.note ? `<small style="color:#64748b;">${esc(g.note)}</small>` : ''}
                                    </td>
                                    <td class="col-center">
                                        ${g.hiddenScore
                                            ? `<small style="color:#64748b;">Disembunyikan</small>`
                                            : (hasVal ? `<strong style="font-size:0.92rem;">${g.nilai}</strong>` : '-')}
                                    </td>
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
        `;
    }

    // =========================================================
    // 7. AKSI INTERAKTIF, NAVIGASI 1-KLIK & DIAGNOSTIK
    // =========================================================
    window.sph85OpenTest = function (testId) {
        state.drawerOpen = false;
        const route = `/siswa/tes-bank/${encodeURIComponent(testId)}`;
        if (window._bk78State) window._bk78State.cbtSession = null;
        window.location.hash = '#' + route;
        setTimeout(() => {
            if (typeof window.bk78HandleRoute === 'function') {
                window.bk78HandleRoute(route);
            }
        }, 40);
    };

    window.sph85ToggleDrawer = function (forceVal) {
        state.drawerOpen = forceVal !== undefined ? Boolean(forceVal) : !state.drawerOpen;
        state.lastBarSig = '';
        renderPersistentNotifBar();
    };

    window.sph85SetTab = function (tab) {
        state.activeTab = tab;
        state.lastPanelSig = '';
        renderDashboardHubPanel();
    };

    window.sph85SetMapelFilter = function (mapel) {
        state.filterMapel = mapel || 'all';
        state.lastPanelSig = '';
        renderDashboardHubPanel();
    };

    window.sph85JumpToNilai = function () {
        state.drawerOpen = false;
        state.activeTab = 'nilai';
        state.lastBarSig = '';
        state.lastPanelSig = '';
        syncStudentHubUI();
        setTimeout(() => {
            document.getElementById('sph85-dashboard-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 80);
    };

    window.sph85RefreshNow = function () {
        pullCloudForStudent(true);
    };

    // Diagnostik 1-baris di Console (F12): ketik sph85InspectStudent()
    window.sph85InspectStudent = function () {
        const snap = buildStudentSnapshot();
        if (!snap) {
            console.log('Tidak ada sesi siswa aktif.');
            return null;
        }
        console.log('=== DIAGNOSTIK TAHAP 85 (PORTAL SISWA LIVE HUB) ===');
        console.table([{
            namaSiswa: snap.ident.nama,
            schoolId: snap.ident.schoolId || '(kosong)',
            className: snap.ident.className || '(kosong)',
            classIdsCocok: snap.ident.classIds.join(', ') || '(kosong)',
            studentIdsCocok: snap.ident.studentIds.join(', '),
            totalTesDiBrowser: getAllTestsMerged().length,
            tesCocokUntukSiswa: snap.matchedTests.length,
            tesAktifBelumDikerjakan: snap.pendingTests.length,
            jumlahRiwayatNilai: snap.grades.length
        }]);
        return snap;
    };

    function syncStudentHubUI() {
        const stuSess = getStudentSession();
        if (!stuSess) {
            teardownBar();
            ensureStudentPolling();
            return;
        }
        const snap = buildStudentSnapshot();
        renderPersistentNotifBar(snap);
        renderDashboardHubPanel(snap);
        ensureStudentPolling();
    }

    // Hook navigasi, visibilitas tab & perubahan DOM
    window.addEventListener('hashchange', () => {
        state.drawerOpen = false;
        state.lastBarSig = '';
        state.lastPanelSig = '';
        setTimeout(syncStudentHubUI, 140);
    });

    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && getStudentSession()) {
            if (Date.now() - state.lastPullAt > 12000) {
                pullCloudForStudent(false);
            }
        }
    });

    window.addEventListener('DOMContentLoaded', () => {
        // Override widget lama Tahap 78/82 agar seluruh tampilan terpusat rapi di Tahap 85
        window.bk78InjectStudentActiveTestsWidget = function () {
            syncStudentHubUI();
        };

        const appEl = document.getElementById('app');
        if (appEl && typeof MutationObserver !== 'undefined') {
            let t = 0;
            const obs = new MutationObserver(() => {
                if (!getStudentSession()) {
                    if (document.getElementById('sph85-bar-root')) teardownBar();
                    return;
                }
                if (t) clearTimeout(t);
                t = setTimeout(syncStudentHubUI, 180);
            });
            obs.observe(appEl, { childList: true, subtree: true });
        }

        setTimeout(() => {
            syncStudentHubUI();
            if (getStudentSession()) pullCloudForStudent(false);
        }, 380);
    });
})();