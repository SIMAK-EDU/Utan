/* =========================================================
   TAHAP 87: REKAP PENILAIAN TERPADU, EDIT MANDIRI PER SEL
   & ANALISIS NILAI RAPORT (js/guru-rekap-raport.js)
   - NON-DESTRUKTIF: TANPA MEMBONGKAR js/app.js & FILE LAMA
   - PERBAIKAN TOTAL RUTE REKAP PENILAIAN & ANALISIS RAPORT
   - SINGLE SOURCE OF TRUTH: ASESMEN -> REKAP -> RAPORT & SISWA
   - EDIT NILAI MANDIRI PER SEL + ALASAN + AUDIT TRAIL (ANTI-TIMPA)
   - INTEGRASI OTOMATIS NILAI GURU MAPEL KE RAPORT GURU KELAS
   - REPORT READINESS CHECKER + GENERATOR DESKRIPSI TP E-RAPOR
   - 2 MODE PEMBOBOTAN (30/40/30 KURMER & 70/30) + CETAK LEGAL
   ========================================================= */

(function initRekapRaportTahap87() {
    if (window._rr87Initialized) return;
    window._rr87Initialized = true;

    const LEDGER_KEY    = 'guru_rekap_tanggal_v1';
    const LOCKS_KEY     = 'guru_rekap_locks_v1';
    const OVERRIDES_KEY = 'guru_rekap_overrides_v1'; // { [classId]: { [`${paketId}::${studentId}`]: { val, reason, note, at, by } } }

    const POLICY_LABELS = {
        max:  'Nilai Tertinggi',
        kktp: 'Maks. Batas KKTP',
        avg:  'Rata-Rata Asli & Remedial'
    };

    const OVERRIDE_REASONS = [
        'Kendala Sinyal / Teknis CBT',
        'Ujian Susulan Luring / Kertas',
        'Koreksi Manual Guru',
        'Penyesuaian Nilai Remedial',
        'Lainnya'
    ];

    const state = {
        selectedClassId: '',
        // Filter Rekap Penilaian
        rekapMapel: 'all',
        rekapMonth: 'all',
        rekapJenis: 'all',
        rekapSemester: 'all',
        showAuditDates: false,
        // Filter Analisis Raport
        raportSemester: 'all',
        showRank: true,
        descFilterMapel: ''
    };
    window._rr87State = state;

    // =========================================================
    // 1. HELPER INTI, PENYIMPANAN & FORMATTER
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

    function formatShortDate(iso) {
        const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return String(iso || '-');
        const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        return `${parseInt(m[3], 10)} ${bln[parseInt(m[2], 10) - 1] || m[2]}`;
    }

    function formatFullDate(iso) {
        const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return String(iso || '-');
        const bln = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        return `${parseInt(m[3], 10)} ${bln[parseInt(m[2], 10) - 1] || m[2]} ${m[1]}`;
    }

    function formatMonthLabel(ym) {
        const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
        if (!m) return String(ym || 'Semua Bulan');
        const bln = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        return `${bln[parseInt(m[2], 10) - 1] || m[2]} ${m[1]}`;
    }

    function readKey(key, fallback) {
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

    function writeKey(key, val) {
        try {
            if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
                EduDB.setRaw(key, val);
            } else {
                localStorage.setItem('edusmart_' + key, JSON.stringify(val));
            }
        } catch (e) {
            console.error('[Tahap 87 - Simpan]', key, e);
        }
    }

    function getAllTestsSafe() {
        if (typeof window.bk78GetAllTests === 'function') return window.bk78GetAllTests();
        const arr = readKey('guru_cbt_tests_v1', []);
        return Array.isArray(arr) ? arr : [];
    }

    function getClassLedger(classId) {
        const all = readKey(LEDGER_KEY, {});
        const raw = all && typeof all === 'object' ? all[classId] : null;
        if (raw && typeof raw === 'object') {
            return {
                entries: Array.isArray(raw.entries) ? raw.entries : [],
                policy: ['max', 'kktp', 'avg'].includes(raw.policy) ? raw.policy : 'max',
                weightMode: raw.weightMode === '70_30' ? '70_30' : 'kurmer',
                weights: {
                    formatif: Number(raw.weights?.formatif ?? 30),
                    sumatif:  Number(raw.weights?.sumatif  ?? 40),
                    sas:      Number(raw.weights?.sas      ?? 30)
                },
                weights7030: {
                    harianSumatif: Number(raw.weights7030?.harianSumatif ?? 70),
                    sas:           Number(raw.weights7030?.sas           ?? 30)
                }
            };
        }
        return {
            entries: [],
            policy: 'max',
            weightMode: 'kurmer',
            weights: { formatif: 30, sumatif: 40, sas: 30 },
            weights7030: { harianSumatif: 70, sas: 30 }
        };
    }

    function saveClassLedger(classId, ledger) {
        if (!classId) return;
        const all = readKey(LEDGER_KEY, {});
        const safeAll = (all && typeof all === 'object') ? all : {};
        safeAll[classId] = ledger;
        writeKey(LEDGER_KEY, safeAll);
    }

    function getClassLocks(classId) {
        const all = readKey(LOCKS_KEY, {});
        return (all && typeof all === 'object' && all[classId] && typeof all[classId] === 'object') ? all[classId] : {};
    }

    function isMonthLocked(classId, isoDate) {
        const ym = String(isoDate || '').slice(0, 7);
        if (!classId || !/^\d{4}-\d{2}$/.test(ym)) return false;
        return Boolean(getClassLocks(classId)[ym]?.locked);
    }

    function getClassOverrides(classId) {
        const all = readKey(OVERRIDES_KEY, {});
        return (all && typeof all === 'object' && all[classId] && typeof all[classId] === 'object') ? all[classId] : {};
    }

    function saveClassOverrides(classId, map) {
        if (!classId) return;
        const all = readKey(OVERRIDES_KEY, {});
        const safeAll = (all && typeof all === 'object') ? all : {};
        safeAll[classId] = map;
        writeKey(OVERRIDES_KEY, safeAll);
    }

    // =========================================================
    // 2. PEMINDAAAN PRESENSI & MESIN SINKRONISASI + OVERRIDE
    // =========================================================
    function normalizeAtt(rawVal) {
        if (!rawVal) return '';
        const s = typeof rawVal === 'object'
            ? String(rawVal.status || rawVal.ket || rawVal.keterangan || rawVal.kehadiran || '').trim().toUpperCase()
            : String(rawVal).trim().toUpperCase();
        if (s === 'S' || s.startsWith('SAKIT')) return 'S';
        if (s === 'I' || s.startsWith('IZIN') || s.startsWith('IJIN')) return 'I';
        if (s === 'A' || s.startsWith('ALFA') || s.startsWith('ALPHA') || s.startsWith('TANPA')) return 'A';
        return '';
    }

    function getAttendanceMap(classId, isoDate, students) {
        const out = {};
        if (!classId || !isoDate) return out;
        const idSet = new Set((students || []).map(sw => String(sw.id)));
        const nameToId = new Map((students || []).map(sw => [String(sw.nama || '').trim().toLowerCase(), String(sw.id)]));

        const consume = (rec) => {
            if (!rec || typeof rec !== 'object') return;
            if (Array.isArray(rec)) {
                rec.forEach(item => {
                    if (!item || typeof item !== 'object') return;
                    const sid = String(item.studentId || item.siswaId || item.id || '');
                    const hitId = idSet.has(sid) ? sid : (nameToId.get(String(item.nama || item.namaSiswa || '').trim().toLowerCase()) || '');
                    const st = normalizeAtt(item);
                    if (hitId && st) out[hitId] = st;
                });
                return;
            }
            Object.entries(rec).forEach(([k, v]) => {
                const st = normalizeAtt(v);
                if (!st) return;
                if (idSet.has(k)) out[k] = st;
                else {
                    const hit = nameToId.get(k.trim().toLowerCase());
                    if (hit) out[hit] = st;
                }
            });
        };

        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i) || '';
                if (!/presensi|absen|kehadiran|att/i.test(k)) continue;
                const raw = localStorage.getItem(k);
                if (!raw || (raw[0] !== '{' && raw[0] !== '[')) continue;
                let p;
                try { p = JSON.parse(raw); } catch { continue; }
                if (p && !Array.isArray(p)) {
                    if (p[classId]?.[isoDate]) consume(p[classId][isoDate]);
                    if (p[isoDate]?.[classId]) consume(p[isoDate][classId]);
                    else if (p[isoDate]) consume(p[isoDate]);
                    if (p[`${classId}_${isoDate}`]) consume(p[`${classId}_${isoDate}`]);
                    if (k.includes(classId) && k.includes(isoDate)) consume(p.records || p.data || p.siswa || p);
                } else if (Array.isArray(p)) {
                    p.forEach(row => {
                        if (!row || typeof row !== 'object') return;
                        const rClass = String(row.classId || row.kelasId || '');
                        const rDate = String(row.tanggal || row.date || '').slice(0, 10);
                        if (rDate === isoDate && (!rClass || rClass === classId)) {
                            consume(row.records || row.data || row.absensi || row.siswa || [row]);
                        }
                    });
                }
            }
        } catch (e) {}
        return out;
    }

    function applyRemedialPolicy(origVal, remVal, kktp, policy) {
        const hasO = origVal !== null && origVal !== undefined && origVal !== '' && !isNaN(Number(origVal));
        const hasR = remVal !== null && remVal !== undefined && remVal !== '' && !isNaN(Number(remVal));
        if (!hasO && !hasR) return null;
        if (!hasR) return Math.round(Number(origVal));
        if (!hasO) return Math.round(Number(remVal));
        const o = Number(origVal);
        const r = Number(remVal);
        const cap = Number(kktp) || 75;
        if (policy === 'kktp') return Math.round(Math.max(o, Math.min(r, cap)));
        if (policy === 'avg')  return Math.round((o + r) / 2);
        return Math.round(Math.max(o, r));
    }

    // Sinkronkan semua paket Analisis Nilai kelas ke Ledger sambil mempertahankan Edit Mandiri (Override)
    function syncAllClassPackagesWithOverrides(classId, forceAll = false) {
        const c = core();
        if (!c || !classId) return { synced: 0, locked: 0 };

        const pakets = c.getClassPackages(classId);
        const students = c.getStudentsForClass(classId);
        const allTests = getAllTestsSafe();
        const ledger = getClassLedger(classId);
        const overrides = getClassOverrides(classId);
        const bySourceId = new Map(ledger.entries.map((e, idx) => [e.sourcePaketId, { e, idx }]));

        let synced = 0;
        let locked = 0;
        let changed = false;
        const nowIso = new Date().toISOString();

        pakets.forEach(paket => {
            const existingWrap = bySourceId.get(paket.id);
            const existing = existingWrap ? existingWrap.e : null;
            const hasScores = paket.scores && Object.keys(paket.scores).length > 0;
            const linkedTest = allTests.find(t => t.id === paket.linkedCbtTestId || t.paketId === paket.id) || null;
            const hasSubs = linkedTest && Object.keys(linkedTest.submissions || {}).length > 0;

            if (!hasScores && !hasSubs && !existing) return;

            const targetDate = String(paket.tanggal || todayISO()).slice(0, 10);
            if (isMonthLocked(classId, targetDate)) {
                locked++;
                return;
            }
            if (!forceAll && existing && String(paket.updatedAt || '') <= String(existing.syncedAt || '')) {
                // Tetap pastikan override diterapkan ke entri yang ada
                if (applyStoredOverridesToEntry(existing, overrides, ledger.policy)) changed = true;
                return;
            }

            const qs = paket.questions || [];
            const subs = linkedTest?.submissions || {};
            const grades = {};
            let latestExec = existing?.lastExecutionAt || '';

            students.forEach(sw => {
                const stuRow = paket.scores?.[sw.id] || {};
                const sub = subs[sw.id] || null;
                if (sub?.submittedAt && (!latestExec || sub.submittedAt > latestExec)) {
                    latestExec = sub.submittedAt;
                }

                // Hormati subset Question Pool (Tahap 86) bila aktif
                const poolSet = linkedTest?.poolConfig?.enabled && Array.isArray(sub?.assignedPaketQIds) && sub.assignedPaketQIds.length > 0
                    ? new Set(sub.assignedPaketQIds)
                    : null;

                let earned = 0;
                let maxSkor = 0;
                let answered = false;
                let pendingEssay = 0;

                qs.forEach(q => {
                    if (poolSet && !poolSet.has(q.id)) return;
                    const b = Number(q.bobot) || 1;
                    const v = stuRow[q.id];
                    const isUr = String(q.tipe || '').toUpperCase() === 'UR';
                    if (v !== undefined && v !== null && v !== '') {
                        answered = true;
                        earned += Number(v) || 0;
                        maxSkor += b;
                    } else if (isUr && sub) {
                        pendingEssay++;
                    } else {
                        maxSkor += b;
                    }
                });

                const origVal = answered && maxSkor > 0 ? Math.round((earned * 100) / maxSkor) : null;
                const prevG = existing?.grades?.[sw.id] || null;
                const remVal = prevG?.remedial !== undefined && prevG?.remedial !== null && prevG?.remedial !== ''
                    ? Number(prevG.remedial)
                    : null;

                const ovKey = `${paket.id}::${sw.id}`;
                const ov = overrides[ovKey] || null;

                let finalVal = applyRemedialPolicy(origVal, remVal, paket.kktpAmbang || 75, ledger.policy);
                if (ov && ov.val !== null && ov.val !== undefined && !isNaN(Number(ov.val))) {
                    finalVal = Math.round(Number(ov.val));
                }

                if (origVal !== null || remVal !== null || ov || sub) {
                    grades[sw.id] = {
                        orig: origVal,
                        remedial: remVal,
                        final: finalVal,
                        manualOverride: ov ? Math.round(Number(ov.val)) : null,
                        overrideReason: ov ? (ov.reason || '') : '',
                        overrideNote: ov ? (ov.note || '') : '',
                        overrideAt: ov ? (ov.at || '') : '',
                        overrideBy: ov ? (ov.by || '') : '',
                        pendingEssay: ov ? 0 : pendingEssay,
                        executedAt: sub?.submittedAt || prevG?.executedAt || (answered ? (paket.updatedAt || nowIso) : '')
                    };
                }
            });

            // Ekstrak daftar topik/TP untuk Generator Deskripsi Raport
            const topicList = Array.from(new Set([
                ...(paket.kisiKisi || []).map(k => String(k?.materi || '').trim()),
                ...(paket.questions || []).map(q => String(q?.materi || '').trim()),
                String(paket.tpText || '').trim(),
                String(paket.judul || '').trim()
            ].filter(Boolean)));

            const entry = {
                id: existing?.id || ('rkp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
                sourcePaketId: paket.id,
                linkedCbtTestId: linkedTest?.id || paket.linkedCbtTestId || '',
                classId,
                className: paket.className || '',
                guruId: paket.guruId || existing?.guruId || '',
                guruNama: paket.guruNama || existing?.guruNama || '',
                mapel: paket.mapel || 'Umum',
                jenis: paket.jenis || 'formatif',
                judul: paket.judul || 'Asesmen',
                tpText: paket.tpText || existing?.tpText || '',
                topics: topicList,
                semester: String(paket.semester || '1'),
                kktpAmbang: Number(paket.kktpAmbang) || 75,
                tanggalAsesmen: targetDate,
                lastExecutionAt: latestExec || existing?.lastExecutionAt || nowIso,
                grades,
                syncedAt: nowIso
            };

            if (existingWrap) ledger.entries[existingWrap.idx] = entry;
            else ledger.entries.push(entry);
            synced++;
            changed = true;
        });

        // Pastikan override tetap menempel di seluruh entri lama (termasuk yang tidak berubah paketnya)
        ledger.entries.forEach(e => {
            if (applyStoredOverridesToEntry(e, overrides, ledger.policy)) changed = true;
        });

        if (changed) {
            ledger.entries.sort((a, b) =>
                String(a.tanggalAsesmen || '').localeCompare(String(b.tanggalAsesmen || '')) ||
                String(a.syncedAt || '').localeCompare(String(b.syncedAt || ''))
            );
            saveClassLedger(classId, ledger);
        }

        return { synced, locked };
    }

    function applyStoredOverridesToEntry(entry, overrides, policy) {
        if (!entry || !overrides) return false;
        let touched = false;
        const prefix = `${entry.sourcePaketId}::`;
        Object.entries(overrides).forEach(([k, ov]) => {
            if (!k.startsWith(prefix) || !ov) return;
            const swId = k.slice(prefix.length);
            if (!entry.grades) entry.grades = {};
            const cur = entry.grades[swId] || { orig: null, remedial: null, final: null };
            const ovNum = Math.round(Number(ov.val));
            if (isNaN(ovNum)) return;
            if (cur.final !== ovNum || cur.manualOverride !== ovNum || cur.overrideReason !== (ov.reason || '')) {
                entry.grades[swId] = {
                    ...cur,
                    final: ovNum,
                    manualOverride: ovNum,
                    overrideReason: ov.reason || '',
                    overrideNote: ov.note || '',
                    overrideAt: ov.at || '',
                    overrideBy: ov.by || '',
                    pendingEssay: 0
                };
                touched = true;
            }
        });
        return touched;
    }

    // Hitung Nilai Akhir Raport per Siswa untuk satu daftar entri (mendukung 2 mode pembobotan)
    function computeWeightedFinalScore(entries, studentId, ledger) {
        const b = { formatif: [], sumatif: [], sas: [] };
        (entries || []).forEach(e => {
            const v = e.grades?.[studentId]?.final;
            if (v !== null && v !== undefined && !isNaN(Number(v))) {
                const j = ['formatif', 'sumatif', 'sas'].includes(e.jenis) ? e.jenis : 'formatif';
                b[j].push(Number(v));
            }
        });

        const avg = (arr) => arr.length ? (arr.reduce((x, y) => x + y, 0) / arr.length) : null;

        if (ledger.weightMode === '70_30') {
            const w70 = Number(ledger.weights7030?.harianSumatif ?? 70);
            const w30 = Number(ledger.weights7030?.sas ?? 30);
            const harianCombined = [...b.formatif, ...b.sumatif];
            const aH = avg(harianCombined);
            const aS = avg(b.sas);
            let num = 0;
            let den = 0;
            if (aH !== null) { num += aH * w70; den += w70; }
            if (aS !== null) { num += aS * w30; den += w30; }
            return den > 0 ? Math.round(num / den) : null;
        }

        const wF = Number(ledger.weights?.formatif ?? 30);
        const wS = Number(ledger.weights?.sumatif  ?? 40);
        const wA = Number(ledger.weights?.sas      ?? 30);
        const aF = avg(b.formatif);
        const aS = avg(b.sumatif);
        const aA = avg(b.sas);
        let num = 0;
        let den = 0;
        if (aF !== null) { num += aF * wF; den += wF; }
        if (aS !== null) { num += aS * wS; den += wS; }
        if (aA !== null) { num += aA * wA; den += wA; }
        return den > 0 ? Math.round(num / den) : null;
    }

    function getWeightSummaryText(ledger) {
        if (ledger.weightMode === '70_30') {
            const w = ledger.weights7030 || { harianSumatif: 70, sas: 30 };
            return `70/30 (${w.harianSumatif}% Harian+Sumatif • ${w.sas}% SAS)`;
        }
        const w = ledger.weights || { formatif: 30, sumatif: 40, sas: 30 };
        return `KurMer (${w.formatif}/${w.sumatif}/${w.sas})`;
    }

    // =========================================================
    // 3. HALAMAN 1: REKAP PENILAIAN TERPADU (TANPA INPUT GANDA)
    // =========================================================
    function resolveTeacherContext() {
        const c = core();
        if (!c) return null;
        const sess = c.getSession();
        if (!sess) return null;
        const { school, allowedClasses, isGuruMapel } = c.getSchoolAndClasses(sess);
        if (!state.selectedClassId || !allowedClasses.some(cl => cl.id === state.selectedClassId)) {
            state.selectedClassId = allowedClasses[0]?.id || sess.classId || '';
        }
        const activeClass = allowedClasses.find(cl => cl.id === state.selectedClassId) || { id: state.selectedClassId, namaKelas: 'Kelas' };
        return { sess, school, allowedClasses, activeClass, isGuruMapel, isReadOnly: c.isReadOnly() };
    }

    function renderHalamanRekapPenilaian() {
        const appEl = document.getElementById('app');
        const ctx = resolveTeacherContext();
        if (!appEl || !ctx) return false;

        const { sess, school, allowedClasses, activeClass, isGuruMapel, isReadOnly } = ctx;
        const classId = activeClass.id;
        syncAllClassPackagesWithOverrides(classId, false);

        const c = core();
        const students = c.getStudentsForClass(classId);
        const ledger = getClassLedger(classId);
        const locks = getClassLocks(classId);

        const allEntries = ledger.entries || [];
        const mapels = Array.from(new Set(allEntries.map(e => e.mapel).filter(Boolean))).sort();
        const months = Array.from(new Set(allEntries.map(e => String(e.tanggalAsesmen || '').slice(0, 7)).filter(x => /^\d{4}-\d{2}$/.test(x)))).sort();

        const filteredEntries = allEntries.filter(e => {
            if (state.rekapMapel !== 'all' && e.mapel !== state.rekapMapel) return false;
            if (state.rekapMonth !== 'all' && String(e.tanggalAsesmen || '').slice(0, 7) !== state.rekapMonth) return false;
            if (state.rekapJenis !== 'all' && e.jenis !== state.rekapJenis) return false;
            if (state.rekapSemester !== 'all' && String(e.semester || '1') !== state.rekapSemester) return false;
            return true;
        }).sort((a, b) => String(a.tanggalAsesmen || '').localeCompare(String(b.tanggalAsesmen || '')));

        const attByDate = new Map();
        filteredEntries.forEach(e => {
            if (e.tanggalAsesmen && !attByDate.has(e.tanggalAsesmen)) {
                attByDate.set(e.tanggalAsesmen, getAttendanceMap(classId, e.tanggalAsesmen, students));
            }
        });

        const cntFmt = filteredEntries.filter(e => e.jenis === 'formatif').length;
        const cntSum = filteredEntries.filter(e => e.jenis === 'sumatif').length;
        const cntSas = filteredEntries.filter(e => e.jenis === 'sas').length;
        const activeMonthLocked = state.rekapMonth !== 'all' ? Boolean(locks[state.rekapMonth]?.locked) : false;

        // Hitung berapa sel yang telah diedit mandiri guru
        let editedCellCount = 0;
        filteredEntries.forEach(e => {
            Object.values(e.grades || {}).forEach(g => {
                if (g && g.manualOverride !== null && g.manualOverride !== undefined) editedCellCount++;
            });
        });

        appEl.innerHTML = `
            <div class="ks-setor-shell rr87-shell">
                <!-- Penahan tersembunyi agar panel Tahap 83 tidak ikut tertumpuk ganda -->
                <div id="rt83-rekap-panel" style="display:none !important;" aria-hidden="true"></div>

                <header class="ks-setor-topbar no-print">
                    <div class="ks-setor-topbar-inner" style="max-width:1380px;">
                        <div class="ks-setor-brand">
                            <span class="ks-brand-badge" style="background:linear-gradient(135deg,#0284c7,#2563eb);">📋</span>
                            <div>
                                <strong>Rekap Penilaian Akademik Terpadu</strong>
                                <span>${esc(school.nama)} • ${esc(activeClass.namaKelas)} • Otomatis dari Asesmen (Edit Mandiri per Sel)</span>
                            </div>
                        </div>
                        <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                            ${allowedClasses.length > 1 ? `
                                <select class="form-control" style="width:auto; padding:6px 10px; font-size:0.8rem;"
                                    onchange="window.rr87SwitchClass(this.value, 'rekap')">
                                    ${allowedClasses.map(cl => `<option value="${esc(cl.id)}" ${cl.id === classId ? 'selected' : ''}>${esc(cl.namaKelas)}</option>`).join('')}
                                </select>
                            ` : ''}
                            <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/analisis-nilai')">
                                📊 Analisis Nilai
                            </button>
                            <button type="button" class="ks-btn-primary" style="padding:7px 13px; font-size:0.8rem;"
                                onclick="navigateTo('/guru/analisis-raport')">
                                🎓 Analisis Nilai Raport →
                            </button>
                        </div>
                    </div>
                </header>

                <main class="ks-setor-wrap" style="max-width:1380px;">
                    ${isReadOnly ? `
                        <div class="ks-att-cross-alert no-print" style="margin-bottom:14px;">
                            🔒 Mode Pantau Kepala Sekolah (Hanya Lihat): Seluruh data rekap & riwayat edit guru (*Audit Trail*) tampil lengkap.
                        </div>
                    ` : ''}

                    <section class="ks-pf-card no-print" style="padding:16px 18px;">
                        <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                            <div>
                                <div class="ks-pf-title-row">
                                    <h3 style="margin:0;">📅 Matriks Rekap Kronologis (${filteredEntries.length} Asesmen)</h3>
                                    <span class="ks-active-pill">${cntFmt} Formatif • ${cntSum} Sumatif • ${cntSas} SAS</span>
                                    ${editedCellCount > 0 ? `<span class="rr87-edit-pill">✏️ ${editedCellCount} nilai diedit mandiri</span>` : ''}
                                </div>
                                <p style="margin:4px 0 0; font-size:0.8rem; color:#64748b;">
                                    Nilai otomatis masuk dari hasil <strong>Asesmen Online / Analisis Nilai</strong> tepat pada tanggal asesmennya. <strong>Klik langsung sel nilai siswa</strong> bila ingin mengedit nilai bermasalah atau mencatat remedial — otomatis menyinkron ke <strong>Analisis Raport</strong> & <strong>Portal Siswa</strong>.
                                </p>
                            </div>
                            <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                ${!isReadOnly ? `
                                    <button type="button" class="btn-sm btn-soft-primary" onclick="window.rr87ForceSyncRekap('${esc(classId)}')">
                                        🔄 Sinkron Terbaru
                                    </button>
                                ` : ''}
                                <button type="button" class="ks-btn-outline" style="padding:6px 12px; font-size:0.79rem;"
                                    onclick="window.rr87PrintRekapLegal('${esc(classId)}')">
                                    🖨️ Cetak Rekap (Legal)
                                </button>
                            </div>
                        </div>

                        <!-- BAR FILTER & KONFIGURASI -->
                        <div class="rt83-controls-grid">
                            <div class="rt83-ctrl-group">
                                <select class="form-control" style="max-width:165px;" onchange="window.rr87SetFilter('rekapMapel', this.value, 'rekap')">
                                    <option value="all" ${state.rekapMapel === 'all' ? 'selected' : ''}>Semua Mapel</option>
                                    ${mapels.map(m => `<option value="${esc(m)}" ${state.rekapMapel === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}
                                </select>

                                <select class="form-control" style="max-width:130px;" onchange="window.rr87SetFilter('rekapSemester', this.value, 'rekap')">
                                    <option value="all" ${state.rekapSemester === 'all' ? 'selected' : ''}>Semua Sem.</option>
                                    <option value="1" ${state.rekapSemester === '1' ? 'selected' : ''}>Semester 1</option>
                                    <option value="2" ${state.rekapSemester === '2' ? 'selected' : ''}>Semester 2</option>
                                </select>

                                <select class="form-control" style="max-width:155px;" onchange="window.rr87SetFilter('rekapMonth', this.value, 'rekap')">
                                    <option value="all" ${state.rekapMonth === 'all' ? 'selected' : ''}>Semua Bulan</option>
                                    ${months.map(ym => `<option value="${esc(ym)}" ${state.rekapMonth === ym ? 'selected' : ''}>${locks[ym]?.locked ? '🔒 ' : ''}${esc(formatMonthLabel(ym))}</option>`).join('')}
                                </select>

                                <select class="form-control" style="max-width:130px;" onchange="window.rr87SetFilter('rekapJenis', this.value, 'rekap')">
                                    <option value="all" ${state.rekapJenis === 'all' ? 'selected' : ''}>Semua Jenis</option>
                                    <option value="formatif" ${state.rekapJenis === 'formatif' ? 'selected' : ''}>Formatif</option>
                                    <option value="sumatif" ${state.rekapJenis === 'sumatif' ? 'selected' : ''}>Sumatif</option>
                                    <option value="sas" ${state.rekapJenis === 'sas' ? 'selected' : ''}>SAS</option>
                                </select>

                                ${state.rekapMonth !== 'all' && !isReadOnly ? `
                                    <button type="button" class="btn-sm ${activeMonthLocked ? 'btn-soft-success' : 'btn-soft-neutral'}"
                                        onclick="window.rr87ToggleMonthLock('${esc(classId)}', '${esc(state.rekapMonth)}')">
                                        ${activeMonthLocked ? '🔓 Buka Kunci Bulan' : '🔒 Kunci Bulan'}
                                    </button>
                                ` : ''}
                            </div>

                            <div class="rt83-ctrl-group">
                                <label class="rt83-inline-cfg">
                                    <span>Remedial:</span>
                                    <select class="form-control" ${isReadOnly ? 'disabled' : ''}
                                        onchange="window.rr87SetRemedialPolicy('${esc(classId)}', this.value)">
                                        ${Object.entries(POLICY_LABELS).map(([k, lbl]) => `<option value="${k}" ${ledger.policy === k ? 'selected' : ''}>${lbl}</option>`).join('')}
                                    </select>
                                </label>

                                <label class="an73-toggle-label" style="font-size:0.76rem; margin:0;">
                                    <input type="checkbox" ${state.showAuditDates ? 'checked' : ''}
                                        onchange="window.rr87SetFilter('showAuditDates', this.checked, 'rekap')">
                                    <span>Audit 2 Tanggal</span>
                                </label>

                                ${!isReadOnly ? `
                                    <button type="button" class="btn-sm btn-soft-neutral" onclick="window.rr87BukaModalBobot('${esc(classId)}', 'rekap')">
                                        ⚖️ ${esc(getWeightSummaryText(ledger))}
                                    </button>
                                ` : ''}
                            </div>
                        </div>

                        ${filteredEntries.length === 0 ? `
                            <div class="ks-pf-empty-box" style="padding:32px 20px; text-align:center;">
                                <div style="font-size:2rem; margin-bottom:6px;">📋</div>
                                <strong>Belum Ada Nilai Asesmen pada Filter Ini</strong>
                                <p style="color:#64748b; margin:6px auto 12px; max-width:480px;">
                                    Terbitkan tes dari <strong>Gudang Bank Soal</strong> atau isi skor di <strong>Analisis Nilai</strong> — hasilnya akan otomatis muncul rapi di sini tanpa perlu input ulang.
                                </p>
                                <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                                    <button type="button" class="ks-btn-primary" onclick="navigateTo('/guru/bank-soal')">📦 Gudang Bank Soal</button>
                                    <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/analisis-nilai')">📊 Analisis Nilai</button>
                                </div>
                            </div>
                        ` : `
                            <div class="rt83-matrix-scroll">
                                <table class="data-table rt83-matrix-table">
                                    <thead>
                                        <tr>
                                            <th class="col-center rt83-sticky-no" style="width:36px;">No</th>
                                            <th class="rt83-sticky-name" style="min-width:175px;">Nama Siswa</th>
                                            ${filteredEntries.map(e => {
                                                const ym = String(e.tanggalAsesmen || '').slice(0, 7);
                                                const isLk = Boolean(locks[ym]?.locked);
                                                const execDay = e.lastExecutionAt ? e.lastExecutionAt.slice(0, 10) : '';
                                                const diffDay = execDay && execDay !== e.tanggalAsesmen;
                                                const isOtherTeacher = e.guruId && sess.userId && e.guruId !== sess.userId && !isGuruMapel;
                                                const tip = `${e.judul}\nMapel: ${e.mapel}\nJadwal Asesmen: ${formatFullDate(e.tanggalAsesmen)}${execDay ? `\nEksekusi Online: ${formatFullDate(execDay)}` : ''}${e.guruNama ? `\nPengampu: ${e.guruNama}` : ''}`;
                                                return `
                                                    <th class="col-center rt83-col-head" title="${esc(tip)}">
                                                        <div class="rt83-th-date">
                                                            ${isLk ? '🔒 ' : ''}${esc(formatShortDate(e.tanggalAsesmen))}
                                                        </div>
                                                        <div class="rt83-th-tag tag-${esc(e.jenis)}">${esc((e.jenis || 'fmt').toUpperCase())} • ${esc(e.mapel.slice(0, 11))}</div>
                                                        <div class="rt83-th-title">${esc(e.judul.slice(0, 22))}${e.judul.length > 22 ? '…' : ''}</div>
                                                        ${isOtherTeacher ? `<div class="rr87-mapel-tag">👨‍🏫 ${esc((e.guruNama || 'Guru Mapel').slice(0, 14))}</div>` : ''}
                                                        ${state.showAuditDates && diffDay ? `<div class="rt83-th-audit">Online: ${esc(formatShortDate(execDay))}</div>` : ''}
                                                    </th>
                                                `;
                                            }).join('')}
                                            <th class="col-center rt83-col-proj" style="min-width:98px;">
                                                Nilai Akhir
                                                <div style="font-size:0.63rem; font-weight:600; color:#64748b;">${ledger.weightMode === '70_30' ? '70 / 30' : `${ledger.weights.formatif}/${ledger.weights.sumatif}/${ledger.weights.sas}`}</div>
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${students.map((sw, idx) => {
                                            const proj = computeWeightedFinalScore(filteredEntries, sw.id, ledger);
                                            return `
                                                <tr>
                                                    <td class="col-center rt83-sticky-no">${idx + 1}</td>
                                                    <td class="rt83-sticky-name"><strong>${esc(sw.nama)}</strong></td>
                                                    ${filteredEntries.map(e => {
                                                        const g = e.grades?.[sw.id] || null;
                                                        const att = attByDate.get(e.tanggalAsesmen)?.[sw.id] || '';
                                                        const ym = String(e.tanggalAsesmen || '').slice(0, 7);
                                                        const isLk = Boolean(locks[ym]?.locked);
                                                        const kktp = Number(e.kktpAmbang) || 75;
                                                        const hasFinal = g && g.final !== null && g.final !== undefined;
                                                        const isEdited = g && g.manualOverride !== null && g.manualOverride !== undefined;
                                                        const hasRem = g && g.remedial !== null && g.remedial !== undefined;
                                                        const below = hasFinal && Number(g.final) < kktp;
                                                        const execDay = g?.executedAt ? g.executedAt.slice(0, 10) : '';
                                                        const diffDay = execDay && execDay !== e.tanggalAsesmen;

                                                        // Guru kelas tidak mengedit paksa nilai Guru Mapel lain kecuali Admin
                                                        const canEdit = !isReadOnly && !isLk && (!e.guruId || !sess.userId || e.guruId === sess.userId || sess.role === 'admin');

                                                        const tipLines = [
                                                            `Jadwal: ${formatFullDate(e.tanggalAsesmen)}`,
                                                            execDay ? `Dikerjakan: ${formatFullDate(execDay)}` : '',
                                                            g?.orig !== null && g?.orig !== undefined ? `Nilai Asli Asesmen: ${g.orig}` : 'Nilai Asli Asesmen: belum ada',
                                                            hasRem ? `Nilai Remedial: ${g.remedial}` : '',
                                                            isEdited ? `✏️ Diedit Mandiri: ${g.manualOverride} (${g.overrideReason || 'Koreksi Guru'}${g.overrideNote ? ' — ' + g.overrideNote : ''})` : '',
                                                            att ? `Presensi ${formatShortDate(e.tanggalAsesmen)}: ${att}` : '',
                                                            canEdit ? 'Klik sel untuk edit mandiri / remedial' : (isLk ? 'Periode bulan terkunci' : 'Diisi oleh Guru Pengampu Mapel')
                                                        ].filter(Boolean).join('\n');

                                                        return `
                                                            <td class="col-center rt83-grade-cell ${below ? 'is-low' : (hasFinal ? 'is-ok' : '')} ${isEdited ? 'rr87-is-edited' : ''}"
                                                                title="${esc(tipLines)}"
                                                                ${canEdit ? `onclick="window.rr87BukaModalEditNilai('${esc(classId)}', '${esc(e.id)}', '${esc(sw.id)}', '${esc(sw.nama)}')"` : ''}>
                                                                <div class="rt83-cell-val">
                                                                    ${hasFinal ? `<strong>${g.final}</strong>` : `<span style="color:#94a3b8;">-</span>`}
                                                                    ${isEdited ? `<span class="rr87-edit-dot" title="Diedit mandiri guru">✏️</span>` : ''}
                                                                    ${!isEdited && g?.pendingEssay > 0 ? `<span class="rt83-pend-dot" title="${g.pendingEssay} uraian belum dinilai">⏳</span>` : ''}
                                                                </div>
                                                                <div class="rt83-cell-badges">
                                                                    ${att === 'S' ? `<span class="rt83-att rt83-att-s">🏥 S</span>` : (att === 'I' ? `<span class="rt83-att rt83-att-i">📩 I</span>` : (att === 'A' ? `<span class="rt83-att rt83-att-a">⚠️ A</span>` : ''))}
                                                                    ${hasRem && !isEdited ? `<span class="rt83-rem-pill">R</span>` : ''}
                                                                    ${state.showAuditDates && diffDay ? `<span class="rt83-exec-mini">${esc(formatShortDate(execDay))}</span>` : ''}
                                                                </div>
                                                            </td>
                                                        `;
                                                    }).join('')}
                                                    <td class="col-center rt83-col-proj">
                                                        ${proj !== null
                                                            ? `<strong style="font-size:0.9rem; color:${proj >= 75 ? '#047857' : '#b91c1c'};">${proj}</strong>`
                                                            : `<span style="color:#94a3b8;">-</span>`}
                                                    </td>
                                                </tr>
                                            `;
                                        }).join('')}
                                    </tbody>
                                </table>
                            </div>
                            <div class="rt83-legend-bar">
                                <span>💡 <strong>Klik langsung sel nilai</strong> untuk Edit Mandiri (kendala sinyal/susulan) atau mencatat Remedial.</span>
                                <span>✏️ = Diedit Guru (Audit Trail) • R = Remedial • ⏳ = Uraian Pending • 🏥/📩/⚠️ = Presensi</span>
                            </div>
                        `}
                    </section>
                </main>
            </div>
            <div id="rr87-modal-root"></div>
        `;
        return true;
    }

    // =========================================================
    // 4. MODAL EDIT NILAI MANDIRI PER SEL & MODAL ATUR BOBOT
    // =========================================================
    window.rr87TutupModal = function () {
        const root = document.getElementById('rr87-modal-root');
        if (root) root.innerHTML = '';
    };

    window.rr87BukaModalEditNilai = function (classId, entryId, studentId, studentName) {
        const root = document.getElementById('rr87-modal-root');
        if (!root) return;
        const ledger = getClassLedger(classId);
        const entry = ledger.entries.find(e => e.id === entryId);
        if (!entry) return;

        if (isMonthLocked(classId, entry.tanggalAsesmen)) {
            if (typeof showToast === 'function') showToast('🔒 Periode bulan ini sedang dikunci.', 'warning');
            return;
        }

        const g = entry.grades?.[studentId] || { orig: null, remedial: null, final: null, manualOverride: null, overrideReason: '', overrideNote: '' };
        const hasOv = g.manualOverride !== null && g.manualOverride !== undefined;

        root.innerHTML = `
            <div class="modal-backdrop" onclick="window.rr87TutupModal()">
                <div class="modal-box adm-modal-compact" style="max-width:520px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#dbeafe; color:#1d4ed8;">EDIT NILAI MANDIRI & REMEDIAL</span>
                            <h3>✏️ ${esc(studentName)}</h3>
                            <p>${esc(entry.mapel)} • ${esc(entry.judul)} • 📅 ${esc(formatFullDate(entry.tanggalAsesmen))}</p>
                        </div>
                        <button type="button" class="modal-close" onclick="window.rr87TutupModal()">✕</button>
                    </div>
                    <form class="adm-modal-form" onsubmit="window.rr87SimpanEditNilai(event, '${esc(classId)}', '${esc(entryId)}', '${esc(studentId)}')">
                        <div class="adm-modal-scroll">
                            <div class="rr87-orig-summary">
                                <div><span>Nilai Asli Asesmen</span><strong>${g.orig !== null && g.orig !== undefined ? g.orig : 'Belum ada'}</strong></div>
                                <div><span>Nilai Akhir Saat Ini</span><strong>${g.final !== null && g.final !== undefined ? g.final : '-'}</strong></div>
                                <div><span>KKTP</span><strong>${entry.kktpAmbang || 75}</strong></div>
                            </div>

                            <div class="form-group">
                                <label for="rr87-ed-val"><strong>Edit Nilai Akhir Mandiri (0–100)</strong></label>
                                <input type="number" id="rr87-ed-val" class="form-control" min="0" max="100" step="1"
                                    value="${hasOv ? g.manualOverride : (g.final !== null && g.final !== undefined ? g.final : '')}"
                                    placeholder="Kosongkan untuk kembali ke hitungan otomatis asesmen">
                                <small style="color:#64748b;">Gunakan kolom ini jika siswa terkendala sinyal, ujian susulan kertas, atau perlu koreksi langsung dari guru.</small>
                            </div>

                            <div class="ks-pf-grid-2">
                                <div class="form-group">
                                    <label for="rr87-ed-reason">Alasan Perubahan (Audit Trail)</label>
                                    <select id="rr87-ed-reason" class="form-control">
                                        ${OVERRIDE_REASONS.map(r => `<option value="${esc(r)}" ${g.overrideReason === r ? 'selected' : ''}>${esc(r)}</option>`).join('')}
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label for="rr87-ed-rem">Nilai Remedial (Opsional)</label>
                                    <input type="number" id="rr87-ed-rem" class="form-control" min="0" max="100" step="1"
                                        value="${g.remedial !== null && g.remedial !== undefined ? g.remedial : ''}"
                                        placeholder="0–100">
                                </div>
                            </div>

                            <div class="form-group" style="margin-bottom:0;">
                                <label for="rr87-ed-note">Catatan Singkat (Opsional — tampil di Portal Siswa)</label>
                                <input type="text" id="rr87-ed-note" class="form-control"
                                    value="${esc(g.overrideNote || '')}"
                                    placeholder="Contoh: Susulan tertulis di kelas">
                            </div>
                        </div>
                        <div class="modal-actions adm-modal-footer-sticky" style="justify-content:space-between;">
                            ${hasOv ? `
                                <button type="button" class="btn-sm btn-soft-neutral"
                                    onclick="window.rr87ResetOverride('${esc(classId)}', '${esc(entryId)}', '${esc(studentId)}')">
                                    ↺ Pakai Nilai Otomatis
                                </button>
                            ` : '<span></span>'}
                            <div style="display:flex; gap:8px;">
                                <button type="button" class="btn btn-secondary" onclick="window.rr87TutupModal()">Batal</button>
                                <button type="submit" class="btn btn-primary">💾 Simpan & Sinkron</button>
                            </div>
                        </div>
                    </form>
                </div>
            </div>
        `;
    };

    window.rr87SimpanEditNilai = function (event, classId, entryId, studentId) {
        event.preventDefault();
        const ledger = getClassLedger(classId);
        const entry = ledger.entries.find(e => e.id === entryId);
        if (!entry) return;

        const sess = core()?.getSession();
        const valRaw = (document.getElementById('rr87-ed-val')?.value || '').trim();
        const remRaw = (document.getElementById('rr87-ed-rem')?.value || '').trim();
        const reason = document.getElementById('rr87-ed-reason')?.value || 'Koreksi Manual Guru';
        const note   = (document.getElementById('rr87-ed-note')?.value || '').trim();

        const overrides = getClassOverrides(classId);
        const ovKey = `${entry.sourcePaketId}::${studentId}`;
        const nowIso = new Date().toISOString();

        const cur = entry.grades?.[studentId] || { orig: null, remedial: null, final: null };
        const nextRem = remRaw !== '' && !isNaN(Number(remRaw)) ? Math.max(0, Math.min(100, Math.round(Number(remRaw)))) : null;

        let nextFinal = applyRemedialPolicy(cur.orig, nextRem, entry.kktpAmbang || 75, ledger.policy);
        let manualOv = null;

        if (valRaw !== '' && !isNaN(Number(valRaw))) {
            const num = Math.max(0, Math.min(100, Math.round(Number(valRaw))));
            // Jika sama persis dengan hitungan otomatis & belum ada override sebelumnya, tidak perlu ditandai override
            const isManualDiff = (num !== nextFinal) || Boolean(overrides[ovKey]);
            if (isManualDiff) {
                manualOv = num;
                nextFinal = num;
                overrides[ovKey] = { val: num, reason, note, at: nowIso, by: sess?.nama || 'Guru' };
            }
        } else {
            delete overrides[ovKey];
        }

        if (!entry.grades) entry.grades = {};
        entry.grades[studentId] = {
            ...cur,
            remedial: nextRem,
            final: nextFinal,
            manualOverride: manualOv,
            overrideReason: manualOv !== null ? reason : '',
            overrideNote: manualOv !== null ? note : '',
            overrideAt: manualOv !== null ? nowIso : '',
            overrideBy: manualOv !== null ? (sess?.nama || 'Guru') : '',
            pendingEssay: manualOv !== null ? 0 : (cur.pendingEssay || 0),
            executedAt: cur.executedAt || nowIso
        };
        entry.syncedAt = nowIso;

        saveClassOverrides(classId, overrides);
        saveClassLedger(classId, ledger);
        window.rr87TutupModal();

        if (typeof showToast === 'function') {
            showToast(`✅ Nilai berhasil diperbarui (${nextFinal ?? '-'}) & otomatis tersinkron ke Raport & Portal Siswa!`, 'success');
        }
        renderHalamanRekapPenilaian();
    };

    window.rr87ResetOverride = function (classId, entryId, studentId) {
        const ledger = getClassLedger(classId);
        const entry = ledger.entries.find(e => e.id === entryId);
        if (!entry) return;
        const overrides = getClassOverrides(classId);
        delete overrides[`${entry.sourcePaketId}::${studentId}`];
        saveClassOverrides(classId, overrides);

        const cur = entry.grades?.[studentId];
        if (cur) {
            cur.manualOverride = null;
            cur.overrideReason = '';
            cur.overrideNote = '';
            cur.final = applyRemedialPolicy(cur.orig, cur.remedial, entry.kktpAmbang || 75, ledger.policy);
            entry.syncedAt = new Date().toISOString();
            saveClassLedger(classId, ledger);
        }
        window.rr87TutupModal();
        if (typeof showToast === 'function') showToast('↺ Nilai dikembalikan ke hitungan otomatis asesmen.', 'info');
        renderHalamanRekapPenilaian();
    };

    window.rr87BukaModalBobot = function (classId, fromPage) {
        const root = document.getElementById('rr87-modal-root');
        if (!root) return;
        const ledger = getClassLedger(classId);

        root.innerHTML = `
            <div class="modal-backdrop" onclick="window.rr87TutupModal()">
                <div class="modal-box adm-modal-compact" style="max-width:480px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#ede9fe; color:#6d28d9;">PEMBOBOTAN NILAI RAPORT</span>
                            <h3>⚖️ Atur Rumus Nilai Akhir Raport</h3>
                        </div>
                        <button type="button" class="modal-close" onclick="window.rr87TutupModal()">✕</button>
                    </div>
                    <form class="adm-modal-form" onsubmit="window.rr87SimpanBobot(event, '${esc(classId)}', '${esc(fromPage)}')">
                        <div class="adm-modal-scroll">
                            <div class="form-group">
                                <label>Mode Pembobotan *</label>
                                <select id="rr87-w-mode" class="form-control" onchange="window.rr87ToggleBobotBox(this.value)">
                                    <option value="kurmer" ${ledger.weightMode === 'kurmer' ? 'selected' : ''}>Kurikulum Merdeka (Formatif / Sumatif / SAS)</option>
                                    <option value="70_30" ${ledger.weightMode === '70_30' ? 'selected' : ''}>Komponen 70 / 30 (Harian+Sumatif / SAS)</option>
                                </select>
                            </div>

                            <div id="rr87-w-kurmer" style="display:${ledger.weightMode === 'kurmer' ? 'grid' : 'none'};" class="ks-pf-grid-3">
                                <div class="form-group">
                                    <label>Formatif (%)</label>
                                    <input type="number" id="rr87-wf" class="form-control" min="0" max="100" value="${ledger.weights.formatif}">
                                </div>
                                <div class="form-group">
                                    <label>Sumatif (%)</label>
                                    <input type="number" id="rr87-ws" class="form-control" min="0" max="100" value="${ledger.weights.sumatif}">
                                </div>
                                <div class="form-group">
                                    <label>SAS (%)</label>
                                    <input type="number" id="rr87-wa" class="form-control" min="0" max="100" value="${ledger.weights.sas}">
                                </div>
                            </div>

                            <div id="rr87-w-7030" style="display:${ledger.weightMode === '70_30' ? 'grid' : 'none'};" class="ks-pf-grid-2">
                                <div class="form-group">
                                    <label>Formatif + Sumatif / Harian (%)</label>
                                    <input type="number" id="rr87-w70" class="form-control" min="0" max="100" value="${ledger.weights7030.harianSumatif}">
                                </div>
                                <div class="form-group">
                                    <label>SAS / Penilaian Akhir (%)</label>
                                    <input type="number" id="rr87-w30" class="form-control" min="0" max="100" value="${ledger.weights7030.sas}">
                                </div>
                            </div>
                        </div>
                        <div class="modal-actions adm-modal-footer-sticky">
                            <button type="button" class="btn btn-secondary" onclick="window.rr87TutupModal()">Batal</button>
                            <button type="submit" class="btn btn-primary">💾 Terapkan Pembobotan</button>
                        </div>
                    </form>
                </div>
            </div>
        `;
    };

    window.rr87ToggleBobotBox = function (mode) {
        const a = document.getElementById('rr87-w-kurmer');
        const b = document.getElementById('rr87-w-7030');
        if (a) a.style.display = mode === 'kurmer' ? 'grid' : 'none';
        if (b) b.style.display = mode === '70_30' ? 'grid' : 'none';
    };

    window.rr87SimpanBobot = function (event, classId, fromPage) {
        event.preventDefault();
        const ledger = getClassLedger(classId);
        const mode = document.getElementById('rr87-w-mode')?.value || 'kurmer';
        ledger.weightMode = mode;

        if (mode === '70_30') {
            const w70 = Math.max(0, Number(document.getElementById('rr87-w70')?.value) || 0);
            const w30 = Math.max(0, Number(document.getElementById('rr87-w30')?.value) || 0);
            if (w70 + w30 <= 0) return;
            ledger.weights7030 = { harianSumatif: w70, sas: w30 };
        } else {
            const wf = Math.max(0, Number(document.getElementById('rr87-wf')?.value) || 0);
            const ws = Math.max(0, Number(document.getElementById('rr87-ws')?.value) || 0);
            const wa = Math.max(0, Number(document.getElementById('rr87-wa')?.value) || 0);
            if (wf + ws + wa <= 0) return;
            ledger.weights = { formatif: wf, sumatif: ws, sas: wa };
        }

        saveClassLedger(classId, ledger);
        window.rr87TutupModal();
        if (typeof showToast === 'function') showToast(`⚖️ Rumus pembobotan diperbarui: ${getWeightSummaryText(ledger)}.`, 'success');
        if (fromPage === 'raport') renderHalamanAnalisisRaport();
        else renderHalamanRekapPenilaian();
    };

    // =========================================================
    // 5. HALAMAN 2: ANALISIS NILAI RAPORT TERPADU + DESKRIPSI TP
    // =========================================================
    function buildRaportDataModel(classId, semesterFilter) {
        const c = core();
        const students = c.getStudentsForClass(classId);
        const ledger = getClassLedger(classId);
        const entries = (ledger.entries || []).filter(e =>
            semesterFilter === 'all' || String(e.semester || '1') === String(semesterFilter)
        );

        // Kelompokkan seluruh entri berdasarkan Mata Pelajaran (otomatis mencakup Guru Kelas + Guru Mapel!)
        const byMapel = new Map();
        entries.forEach(e => {
            const m = e.mapel || 'Umum';
            if (!byMapel.has(m)) byMapel.set(m, []);
            byMapel.get(m).push(e);
        });
        const mapelList = Array.from(byMapel.keys()).sort();

        // Kesiapan Rapor (Readiness Checker)
        const pendingEssayPackets = [];
        const missingByMapel = [];
        entries.forEach(e => {
            let pendCnt = 0;
            Object.values(e.grades || {}).forEach(g => {
                if (g && g.pendingEssay > 0 && (g.manualOverride === null || g.manualOverride === undefined)) pendCnt++;
            });
            if (pendCnt > 0) {
                pendingEssayPackets.push({ paketId: e.sourcePaketId, judul: e.judul, mapel: e.mapel, count: pendCnt });
            }
        });

        // Hitung nilai akhir per siswa × per mapel
        const rows = students.map(sw => {
            const mapelScores = {};
            let sum = 0;
            let cnt = 0;
            mapelList.forEach(m => {
                const sc = computeWeightedFinalScore(byMapel.get(m), sw.id, ledger);
                mapelScores[m] = sc;
                if (sc !== null) {
                    sum += sc;
                    cnt++;
                }
            });
            const avg = cnt > 0 ? Math.round((sum / cnt) * 10) / 10 : null;
            return { student: sw, mapelScores, total: sum, filledCount: cnt, avg, rank: null };
        });

        // Cek kelengkapan per mapel
        mapelList.forEach(m => {
            const emptyStu = rows.filter(r => r.mapelScores[m] === null).length;
            if (emptyStu > 0) missingByMapel.push({ mapel: m, emptyCount: emptyStu });
        });

        // Hitung Peringkat Kelas (tie-aware)
        const ranked = [...rows]
            .filter(r => r.avg !== null)
            .sort((a, b) => (b.avg - a.avg) || (b.total - a.total));
        ranked.forEach((r, i) => {
            if (i > 0 && ranked[i - 1].avg === r.avg && ranked[i - 1].total === r.total) {
                r.rank = ranked[i - 1].rank;
            } else {
                r.rank = i + 1;
            }
        });

        // Statistik Kelas
        const validAvgs = rows.map(r => r.avg).filter(v => v !== null);
        const classAvg = validAvgs.length ? Math.round((validAvgs.reduce((a, b) => a + b, 0) / validAvgs.length) * 10) / 10 : 0;
        const maxAvg = validAvgs.length ? Math.max(...validAvgs) : 0;
        const tuntasCnt = validAvgs.filter(v => v >= 75).length;
        const tuntasPct = validAvgs.length ? Math.round((tuntasCnt * 100) / validAvgs.length) : 0;

        return { students, ledger, entries, byMapel, mapelList, rows, pendingEssayPackets, missingByMapel, classAvg, maxAvg, tuntasPct };
    }

    function generateNarrativeForStudentMapel(studentName, mapel, mapelEntries, studentId, finalScore) {
        const scored = [];
        (mapelEntries || []).forEach(e => {
            const v = e.grades?.[studentId]?.final;
            if (v !== null && v !== undefined && !isNaN(Number(v))) {
                const topicLabel = (Array.isArray(e.topics) && e.topics[0]) || e.tpText || e.judul || mapel;
                scored.push({ val: Number(v), topic: topicLabel, kktp: Number(e.kktpAmbang) || 75 });
            }
        });

        if (scored.length === 0) {
            return `Belum terdapat catatan asesmen yang cukup pada mata pelajaran ${mapel} untuk menyusun deskripsi capaian.`;
        }

        scored.sort((a, b) => b.val - a.val);
        const best = scored[0];
        const worst = scored[scored.length - 1];
        const refScore = finalScore !== null ? finalScore : best.val;

        const predikat = refScore >= 88 ? 'sangat baik' : (refScore >= 75 ? 'baik' : 'cukup baik');
        const kalimat1 = `Menunjukkan penguasaan yang ${predikat} dalam memahami materi ${best.topic}.`;

        if (scored.length === 1 || best.topic === worst.topic) {
            const kalimat2 = refScore >= 75
                ? `Terus pertahankan konsistensi belajar pada mata pelajaran ${mapel}.`
                : `Perlu bimbingan dan latihan tambahan secara terstruktur pada materi ${best.topic}.`;
            return `${kalimat1} ${kalimat2}`;
        }

        const kalimat2 = worst.val < worst.kktp
            ? `Perlu bimbingan dan penguatan lebih lanjut dalam materi ${worst.topic}.`
            : `Dapat lebih meningkatkan ketelitian dan pendalaman pada materi ${worst.topic}.`;

        return `${kalimat1} ${kalimat2}`;
    }

    function renderHalamanAnalisisRaport() {
        const appEl = document.getElementById('app');
        const ctx = resolveTeacherContext();
        if (!appEl || !ctx) return false;

        const { sess, school, allowedClasses, activeClass, isGuruMapel, isReadOnly } = ctx;
        const classId = activeClass.id;
        syncAllClassPackagesWithOverrides(classId, false);

        const data = buildRaportDataModel(classId, state.raportSemester);
        const { ledger, byMapel, mapelList, rows, pendingEssayPackets, missingByMapel, classAvg, maxAvg, tuntasPct } = data;

        // Identifikasi mapel mana yang diisi oleh Guru Mapel lain
        const mapelOwnerMeta = {};
        let externalMapelCount = 0;
        mapelList.forEach(m => {
            const list = byMapel.get(m) || [];
            const other = list.find(e => e.guruId && sess.userId && e.guruId !== sess.userId);
            if (other) {
                mapelOwnerMeta[m] = other.guruNama || 'Guru Mapel';
                externalMapelCount++;
            }
        });

        const hasAlerts = pendingEssayPackets.length > 0 || missingByMapel.length > 0;

        appEl.innerHTML = `
            <div class="ks-setor-shell rr87-shell">
                <header class="ks-setor-topbar no-print">
                    <div class="ks-setor-topbar-inner" style="max-width:1380px;">
                        <div class="ks-setor-brand">
                            <span class="ks-brand-badge" style="background:linear-gradient(135deg,#059669,#0284c7);">🎓</span>
                            <div>
                                <strong>Analisis Nilai Raport Terpadu</strong>
                                <span>${esc(school.nama)} • ${esc(activeClass.namaKelas)} • Integrasi Lintas Mapel & Deskripsi TP</span>
                            </div>
                        </div>
                        <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                            ${allowedClasses.length > 1 ? `
                                <select class="form-control" style="width:auto; padding:6px 10px; font-size:0.8rem;"
                                    onchange="window.rr87SwitchClass(this.value, 'raport')">
                                    ${allowedClasses.map(cl => `<option value="${esc(cl.id)}" ${cl.id === classId ? 'selected' : ''}>${esc(cl.namaKelas)}</option>`).join('')}
                                </select>
                            ` : ''}
                            <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/rekap-penilaian')">
                                ← Rekap Penilaian
                            </button>
                            <button type="button" class="ks-btn-primary" style="padding:7px 13px; font-size:0.8rem; background:linear-gradient(135deg,#7c3aed,#2563eb);"
                                onclick="window.rr87BukaModalDeskripsiMassal('${esc(classId)}')">
                                📝 Deskripsi e-Rapor
                            </button>
                            <button type="button" class="ks-btn-outline" style="padding:6px 12px; font-size:0.79rem;"
                                onclick="window.rr87PrintRaportLegal('${esc(classId)}')">
                                🖨️ Cetak Leger (Legal)
                            </button>
                        </div>
                    </div>
                </header>

                <main class="ks-setor-wrap" style="max-width:1380px;">
                    <!-- PEMERIKSA KESIAPAN RAPOR (REPORT READINESS CHECKER) -->
                    <section class="rr87-readiness ${hasAlerts ? 'has-warn' : 'is-clean'} no-print">
                        <div class="rr87-ready-head">
                            <strong>${hasAlerts ? '⚠️ Pemeriksa Kesiapan Rapor: Perlu Perhatian Sebelum Cetak' : '✅ Kesiapan Rapor 100% Lengkap — Siap Rekap ke e-Rapor!'}</strong>
                            <span class="ks-group-chip">⚖️ ${esc(getWeightSummaryText(ledger))}</span>
                        </div>
                        ${hasAlerts ? `
                            <div class="rr87-ready-pills">
                                ${pendingEssayPackets.map(p => `
                                    <button type="button" class="rr87-alert-chip is-essay"
                                        onclick="navigateTo('/guru/analisis-nilai/${encodeURIComponent(p.paketId)}')">
                                        ⏳ ${p.count} uraian belum dinilai: <strong>${esc(p.mapel)} — ${esc(p.judul)}</strong> →
                                    </button>
                                `).join('')}
                                ${missingByMapel.map(m => `
                                    <button type="button" class="rr87-alert-chip is-miss"
                                        onclick="window.rr87JumpRekapMapel('${esc(m.mapel)}')">
                                        📋 ${m.emptyCount} siswa belum ada nilai: <strong>${esc(m.mapel)}</strong> →
                                    </button>
                                `).join('')}
                            </div>
                        ` : `
                            <div style="font-size:0.77rem; color:#065f46; margin-top:3px;">
                                Seluruh nilai asesmen${externalMapelCount > 0 ? ` (termasuk ${externalMapelCount} mapel dari Guru Mapel)` : ''} telah lengkap tanpa uraian pending.
                            </div>
                        `}
                    </section>

                    <!-- 4 KARTU KPI STATISTIK RAPORT -->
                    <section class="rr87-kpi-grid no-print">
                        <div class="rr87-kpi-card">
                            <span>Rata-Rata Kelas</span>
                            <strong>${classAvg}</strong>
                            <small>${rows.length} siswa aktif</small>
                        </div>
                        <div class="rr87-kpi-card">
                            <span>Rata-Rata Tertinggi</span>
                            <strong>${maxAvg}</strong>
                            <small>Skala 0–100</small>
                        </div>
                        <div class="rr87-kpi-card">
                            <span>Ketuntasan (≥ 75)</span>
                            <strong style="color:${tuntasPct >= 75 ? '#047857' : '#b91c1c'};">${tuntasPct}%</strong>
                            <small>Berdasarkan rata-rata lintas mapel</small>
                        </div>
                        <div class="rr87-kpi-card">
                            <span>Mapel Terintegrasi</span>
                            <strong>${mapelList.length} Mapel</strong>
                            <small>${externalMapelCount > 0 ? `Termasuk ${externalMapelCount} dari Guru Mapel` : 'Otomatis dari Rekap Penilaian'}</small>
                        </div>
                    </section>

                    <!-- TABEL LEGER ANALISIS RAPORT -->
                    <section class="ks-pf-card no-print" style="padding:16px 18px;">
                        <div class="rt83-controls-grid" style="margin-bottom:12px;">
                            <div class="rt83-ctrl-group">
                                <select class="form-control" style="max-width:155px;" onchange="window.rr87SetFilter('raportSemester', this.value, 'raport')">
                                    <option value="all" ${state.raportSemester === 'all' ? 'selected' : ''}>Semua Semester</option>
                                    <option value="1" ${state.raportSemester === '1' ? 'selected' : ''}>Semester 1</option>
                                    <option value="2" ${state.raportSemester === '2' ? 'selected' : ''}>Semester 2</option>
                                </select>

                                <label class="an73-toggle-label" style="font-size:0.78rem; margin:0;">
                                    <input type="checkbox" ${state.showRank ? 'checked' : ''}
                                        onchange="window.rr87SetFilter('showRank', this.checked, 'raport')">
                                    <span>🏆 Tampilkan Peringkat</span>
                                </label>
                            </div>

                            <div class="rt83-ctrl-group">
                                ${!isReadOnly ? `
                                    <button type="button" class="btn-sm btn-soft-primary" onclick="window.rr87BukaModalBobot('${esc(classId)}', 'raport')">
                                        ⚖️ Ubah Pembobotan (${esc(ledger.weightMode === '70_30' ? '70/30' : '30/40/30')})
                                    </button>
                                ` : ''}
                            </div>
                        </div>

                        ${mapelList.length === 0 ? `
                            <div class="ks-pf-empty-box" style="padding:32px 20px; text-align:center;">
                                <div style="font-size:2rem; margin-bottom:6px;">🎓</div>
                                <strong>Belum Ada Data Nilai untuk Analisis Raport</strong>
                                <p style="color:#64748b; margin:6px auto 12px; max-width:480px;">
                                    Nilai di halaman ini otomatis mengalir dari <strong>Rekap Penilaian</strong> setelah guru menerbitkan asesmen atau mengoreksi hasil tes siswa.
                                </p>
                                <button type="button" class="ks-btn-primary" onclick="navigateTo('/guru/rekap-penilaian')">📋 Buka Rekap Penilaian</button>
                            </div>
                        ` : `
                            <div class="rt83-matrix-scroll">
                                <table class="data-table rt83-matrix-table">
                                    <thead>
                                        <tr>
                                            <th class="col-center rt83-sticky-no" style="width:36px;">No</th>
                                            <th class="rt83-sticky-name" style="min-width:175px;">Nama Siswa</th>
                                            ${mapelList.map(m => `
                                                <th class="col-center rt83-col-head" style="min-width:94px;">
                                                    <div style="font-size:0.77rem; font-weight:800; color:#0f172a;">${esc(m)}</div>
                                                    <div style="font-size:0.64rem; color:#64748b;">${(byMapel.get(m) || []).length} asesmen</div>
                                                    ${mapelOwnerMeta[m] ? `<div class="rr87-mapel-tag">👨‍🏫 ${esc(mapelOwnerMeta[m].slice(0, 13))}</div>` : ''}
                                                </th>
                                            `).join('')}
                                            <th class="col-center rt83-col-proj" style="width:74px;">Jumlah</th>
                                            <th class="col-center rt83-col-proj" style="width:76px;">Rata-Rata</th>
                                            ${state.showRank ? `<th class="col-center rt83-col-proj" style="width:68px;">Rank</th>` : ''}
                                            <th class="col-center" style="width:128px; background:#f8fafc;">Kategori</th>
                                            <th class="col-center" style="width:105px; background:#f8fafc;">Deskripsi TP</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        ${rows.map((r, idx) => {
                                            const kat = r.avg === null
                                                ? { cls: 'ks-group-chip', txt: 'Belum Ada' }
                                                : (r.avg >= 88
                                                    ? { cls: 'al82-pill-unlock', txt: '🌟 Pengayaan' }
                                                    : (r.avg >= 75
                                                        ? { cls: 'al82-pill-final', txt: '🟢 Tuntas' }
                                                        : { cls: 'al82-pill-danger', txt: '🔴 Pendampingan' }));
                                            return `
                                                <tr>
                                                    <td class="col-center rt83-sticky-no">${idx + 1}</td>
                                                    <td class="rt83-sticky-name"><strong>${esc(r.student.nama)}</strong></td>
                                                    ${mapelList.map(m => {
                                                        const sc = r.mapelScores[m];
                                                        const low = sc !== null && sc < 75;
                                                        return `
                                                            <td class="col-center ${low ? 'rt83-grade-cell is-low' : (sc !== null ? 'rt83-grade-cell is-ok' : '')}">
                                                                ${sc !== null ? `<strong>${sc}</strong>` : `<span style="color:#94a3b8;">-</span>`}
                                                            </td>
                                                        `;
                                                    }).join('')}
                                                    <td class="col-center rt83-col-proj">${r.filledCount > 0 ? r.total : '-'}</td>
                                                    <td class="col-center rt83-col-proj">
                                                        ${r.avg !== null ? `<strong style="color:${r.avg >= 75 ? '#047857' : '#b91c1c'};">${r.avg}</strong>` : '-'}
                                                    </td>
                                                    ${state.showRank ? `
                                                        <td class="col-center rt83-col-proj">
                                                            ${r.rank !== null ? `<span class="rr87-rank-pill ${r.rank <= 3 ? 'is-top' : ''}">#${r.rank}</span>` : '-'}
                                                        </td>
                                                    ` : ''}
                                                    <td class="col-center"><span class="${kat.cls}">${kat.txt}</span></td>
                                                    <td class="col-center">
                                                        <button type="button" class="btn-sm btn-soft-primary"
                                                            onclick="window.rr87BukaModalDeskripsiSiswa('${esc(classId)}', '${esc(r.student.id)}')">
                                                            📝 Lihat
                                                        </button>
                                                    </td>
                                                </tr>
                                            `;
                                        }).join('')}
                                    </tbody>
                                </table>
                            </div>
                        `}
                    </section>
                </main>
            </div>
            <div id="rr87-modal-root"></div>
        `;
        return true;
    }

    // =========================================================
    // 6. GENERATOR DESKRIPSI CAPAIAN TP (PER SISWA & MASSAL)
    // =========================================================
    window.rr87CopyText = function (text, label = 'Deskripsi') {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(() => {
                if (typeof showToast === 'function') showToast(`📋 ${label} berhasil disalin! Siap ditempel ke e-Rapor.`, 'success');
            }).catch(() => prompt('Salin teks berikut:', text));
        } else {
            prompt('Salin teks berikut:', text);
        }
    };

    window.rr87BukaModalDeskripsiSiswa = function (classId, studentId) {
        const root = document.getElementById('rr87-modal-root');
        if (!root) return;
        const data = buildRaportDataModel(classId, state.raportSemester);
        const row = data.rows.find(r => r.student.id === studentId);
        if (!row) return;

        const cards = data.mapelList.map(m => {
            const sc = row.mapelScores[m];
            const desc = generateNarrativeForStudentMapel(row.student.nama, m, data.byMapel.get(m), studentId, sc);
            return { mapel: m, score: sc, desc };
        });

        const allCombined = cards.map(c => `[${c.mapel} - Nilai ${c.score ?? '-'}]\n${c.desc}`).join('\n\n');
        window._rr87LastCopyAll = allCombined;
        window._rr87LastCardDescs = cards.map(c => c.desc);

        root.innerHTML = `
            <div class="modal-backdrop" onclick="window.rr87TutupModal()">
                <div class="modal-box adm-modal-compact" style="max-width:650px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#dcfce7; color:#166534;">GENERATOR DESKRIPSI KURIKULUM MERDEKA</span>
                            <h3>📝 Deskripsi Capaian — ${esc(row.student.nama)}</h3>
                            <p>Disusun otomatis dari nilai tertinggi & terendah topik/TP asesmen harian siswa.</p>
                        </div>
                        <button type="button" class="modal-close" onclick="window.rr87TutupModal()">✕</button>
                    </div>
                    <div class="adm-modal-scroll" style="display:flex; flex-direction:column; gap:10px;">
                        ${cards.map((c, idx) => `
                            <div class="rr87-desc-card">
                                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:5px;">
                                    <strong>${esc(c.mapel)} <span class="ks-group-chip" style="margin-left:4px;">Nilai: ${c.score ?? '-'}</span></strong>
                                    <button type="button" class="btn-sm btn-soft-primary"
                                        onclick="window.rr87CopyText(window._rr87LastCardDescs[${idx}], 'Deskripsi ${esc(c.mapel)}')">
                                        📋 Salin
                                    </button>
                                </div>
                                <p style="margin:0; font-size:0.83rem; color:#1e293b; line-height:1.48;">${esc(c.desc)}</p>
                            </div>
                        `).join('')}
                    </div>
                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="window.rr87TutupModal()">Tutup</button>
                        <button type="button" class="btn btn-primary" onclick="window.rr87CopyText(window._rr87LastCopyAll, 'Semua deskripsi siswa')">
                            📋 Salin Semua Mapel
                        </button>
                    </div>
                </div>
            </div>
        `;
    };

    window.rr87BukaModalDeskripsiMassal = function (classId, chosenMapel) {
        const root = document.getElementById('rr87-modal-root');
        if (!root) return;
        const data = buildRaportDataModel(classId, state.raportSemester);
        if (data.mapelList.length === 0) {
            if (typeof showToast === 'function') showToast('Belum ada nilai mapel untuk dibuatkan deskripsi.', 'warning');
            return;
        }

        const activeMapel = (chosenMapel && data.mapelList.includes(chosenMapel))
            ? chosenMapel
            : (state.descFilterMapel && data.mapelList.includes(state.descFilterMapel) ? state.descFilterMapel : data.mapelList[0]);
        state.descFilterMapel = activeMapel;

        const mEntries = data.byMapel.get(activeMapel) || [];
        const items = data.rows.map(r => {
            const sc = r.mapelScores[activeMapel];
            return {
                nama: r.student.nama,
                score: sc,
                desc: generateNarrativeForStudentMapel(r.student.nama, activeMapel, mEntries, r.student.id, sc)
            };
        });
        window._rr87BulkDescs = items.map(x => x.desc);

        root.innerHTML = `
            <div class="modal-backdrop" onclick="window.rr87TutupModal()">
                <div class="modal-box adm-modal-compact" style="max-width:740px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#ede9fe; color:#6d28d9;">DESKRIPSI MASSAL E-RAPOR</span>
                            <h3>📝 Deskripsi Capaian Satu Kelas (${items.length} Siswa)</h3>
                        </div>
                        <button type="button" class="modal-close" onclick="window.rr87TutupModal()">✕</button>
                    </div>
                    <div class="adm-modal-scroll">
                        <div style="display:flex; align-items:center; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
                            <label style="font-size:0.8rem; font-weight:700; margin:0;">Pilih Mata Pelajaran:</label>
                            <select class="form-control" style="max-width:220px;"
                                onchange="window.rr87BukaModalDeskripsiMassal('${esc(classId)}', this.value)">
                                ${data.mapelList.map(m => `<option value="${esc(m)}" ${m === activeMapel ? 'selected' : ''}>${esc(m)}</option>`).join('')}
                            </select>
                        </div>
                        <div style="display:flex; flex-direction:column; gap:8px;">
                            ${items.map((it, i) => `
                                <div class="rr87-desc-card">
                                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;">
                                        <strong>${i + 1}. ${esc(it.nama)} <span class="ks-group-chip">Nilai: ${it.score ?? '-'}</span></strong>
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="window.rr87CopyText(window._rr87BulkDescs[${i}], 'Deskripsi ${esc(it.nama)}')">
                                            📋 Salin
                                        </button>
                                    </div>
                                    <p style="margin:0; font-size:0.81rem; color:#1e293b; line-height:1.45;">${esc(it.desc)}</p>
                                </div>
                            `).join('')}
                        </div>
                    </div>
                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="window.rr87TutupModal()">Tutup</button>
                    </div>
                </div>
            </div>
        `;
    };

    // =========================================================
    // 7. AKSI INTERAKTIF & CETAK LEGAL HEMAT TINTA (TANPA KOP)
    // =========================================================
    window.rr87SwitchClass = function (classId, page) {
        state.selectedClassId = classId;
        if (page === 'raport') renderHalamanAnalisisRaport();
        else renderHalamanRekapPenilaian();
    };

    window.rr87SetFilter = function (key, val, page) {
        state[key] = val;
        if (page === 'raport') renderHalamanAnalisisRaport();
        else renderHalamanRekapPenilaian();
    };

    window.rr87JumpRekapMapel = function (mapel) {
        state.rekapMapel = mapel || 'all';
        if (typeof navigateTo === 'function') navigateTo('/guru/rekap-penilaian');
        else window.location.hash = '#/guru/rekap-penilaian';
    };

    window.rr87ForceSyncRekap = function (classId) {
        const res = syncAllClassPackagesWithOverrides(classId, true);
        if (typeof showToast === 'function') {
            showToast(`✅ ${res.synced} paket penilaian disinkronkan${res.locked > 0 ? ` (${res.locked} bulan terkunci dilewati)` : ''}. Edit mandiri tetap aman!`, 'success');
        }
        renderHalamanRekapPenilaian();
    };

    window.rr87SetRemedialPolicy = function (classId, policy) {
        if (!['max', 'kktp', 'avg'].includes(policy)) return;
        const ledger = getClassLedger(classId);
        ledger.policy = policy;
        ledger.entries.forEach(e => {
            if (isMonthLocked(classId, e.tanggalAsesmen)) return;
            Object.values(e.grades || {}).forEach(g => {
                if (!g || (g.manualOverride !== null && g.manualOverride !== undefined)) return;
                g.final = applyRemedialPolicy(g.orig, g.remedial, e.kktpAmbang || 75, policy);
            });
        });
        saveClassLedger(classId, ledger);
        if (typeof showToast === 'function') showToast(`⚙️ Aturan remedial diperbarui: ${POLICY_LABELS[policy]}.`, 'success');
        renderHalamanRekapPenilaian();
    };

    window.rr87ToggleMonthLock = function (classId, ym) {
        if (typeof window.rt83ToggleMonthLock === 'function') {
            window.rt83ToggleMonthLock(classId, ym);
        } else {
            const all = readKey(LOCKS_KEY, {});
            if (!all[classId]) all[classId] = {};
            if (all[classId][ym]?.locked) delete all[classId][ym];
            else all[classId][ym] = { locked: true, at: new Date().toISOString() };
            writeKey(LOCKS_KEY, all);
        }
        renderHalamanRekapPenilaian();
    };

    function runCleanPrint(html, title) {
        if (typeof window.an74RunIsolatedPrint === 'function') {
            window.an74RunIsolatedPrint(html);
            return;
        }
        const w = window.open('', '_blank');
        if (w) {
            w.document.write(`<!DOCTYPE html><html><head><title>${esc(title)}</title></head><body>${html}</body></html>`);
            w.document.close();
            w.focus();
            setTimeout(() => w.print(), 250);
        }
    }

    window.rr87PrintRekapLegal = function (classId) {
        const ctx = resolveTeacherContext();
        if (!ctx) return;
        const c = core();
        const students = c.getStudentsForClass(classId);
        const ledger = getClassLedger(classId);
        const entries = (ledger.entries || []).filter(e => {
            if (state.rekapMapel !== 'all' && e.mapel !== state.rekapMapel) return false;
            if (state.rekapMonth !== 'all' && String(e.tanggalAsesmen || '').slice(0, 7) !== state.rekapMonth) return false;
            if (state.rekapJenis !== 'all' && e.jenis !== state.rekapJenis) return false;
            if (state.rekapSemester !== 'all' && String(e.semester || '1') !== state.rekapSemester) return false;
            return true;
        }).sort((a, b) => String(a.tanggalAsesmen || '').localeCompare(String(b.tanggalAsesmen || '')));

        if (entries.length === 0) {
            if (typeof showToast === 'function') showToast('Tidak ada data rekap untuk dicetak.', 'warning');
            return;
        }

        const html = `
            <div class="an74-print-doc rr87-print-legal">
                <style>
                    @page { size: 8.5in 14in landscape; margin: 10mm; }
                    .rr87-print-legal { background:#ffffff !important; color:#0f172a !important; font-family:Arial,sans-serif; }
                    .rr87-print-legal table { width:100%; border-collapse:collapse; font-size:9pt; background:#ffffff !important; }
                    .rr87-print-legal th, .rr87-print-legal td { border:1px solid #334155 !important; padding:4px 6px !important; background:#ffffff !important; color:#0f172a !important; }
                </style>
                <h2 style="margin:0 0 4px; font-size:13pt; text-align:center;">REKAPITULASI PENILAIAN AKADEMIK</h2>
                <p style="margin:0 0 10px; font-size:9.5pt; text-align:center;">
                    <strong>${esc(ctx.school.nama)}</strong> • ${esc(ctx.activeClass.namaKelas)} •
                    Mapel: <strong>${esc(state.rekapMapel === 'all' ? 'Semua Mapel' : state.rekapMapel)}</strong> •
                    Pembobotan: ${esc(getWeightSummaryText(ledger))}
                </p>
                <table>
                    <thead>
                        <tr>
                            <th style="width:28px;" class="col-center">No</th>
                            <th style="min-width:155px; text-align:left;">Nama Siswa</th>
                            ${entries.map(e => `
                                <th class="col-center">
                                    <div>${esc(formatShortDate(e.tanggalAsesmen))}</div>
                                    <div style="font-size:7.5pt; font-weight:normal;">${esc((e.jenis || '').toUpperCase())} • ${esc(e.mapel.slice(0, 10))}</div>
                                </th>
                            `).join('')}
                            <th class="col-center" style="width:66px;">Nilai Akhir</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${students.map((sw, idx) => {
                            const proj = computeWeightedFinalScore(entries, sw.id, ledger);
                            return `
                                <tr>
                                    <td class="col-center">${idx + 1}</td>
                                    <td>${esc(sw.nama)}</td>
                                    ${entries.map(e => {
                                        const v = e.grades?.[sw.id]?.final;
                                        return `<td class="col-center">${v !== null && v !== undefined ? v : '-'}</td>`;
                                    }).join('')}
                                    <td class="col-center"><strong>${proj !== null ? proj : '-'}</strong></td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
        runCleanPrint(html, 'Rekap Penilaian Akademik');
    };

    window.rr87PrintRaportLegal = function (classId) {
        const ctx = resolveTeacherContext();
        if (!ctx) return;
        const data = buildRaportDataModel(classId, state.raportSemester);
        if (data.mapelList.length === 0) {
            if (typeof showToast === 'function') showToast('Tidak ada data raport untuk dicetak.', 'warning');
            return;
        }

        const html = `
            <div class="an74-print-doc rr87-print-legal">
                <style>
                    @page { size: 8.5in 14in landscape; margin: 10mm; }
                    .rr87-print-legal { background:#ffffff !important; color:#0f172a !important; font-family:Arial,sans-serif; }
                    .rr87-print-legal table { width:100%; border-collapse:collapse; font-size:9pt; background:#ffffff !important; }
                    .rr87-print-legal th, .rr87-print-legal td { border:1px solid #334155 !important; padding:4px 6px !important; background:#ffffff !important; color:#0f172a !important; }
                </style>
                <h2 style="margin:0 0 4px; font-size:13pt; text-align:center;">LEGER ANALISIS NILAI RAPORT</h2>
                <p style="margin:0 0 10px; font-size:9.5pt; text-align:center;">
                    <strong>${esc(ctx.school.nama)}</strong> • ${esc(ctx.activeClass.namaKelas)} •
                    Semester: <strong>${esc(state.raportSemester === 'all' ? 'Semua' : state.raportSemester)}</strong> •
                    Pembobotan: ${esc(getWeightSummaryText(data.ledger))}
                </p>
                <table>
                    <thead>
                        <tr>
                            <th style="width:28px;" class="col-center">No</th>
                            <th style="min-width:160px; text-align:left;">Nama Siswa</th>
                            ${data.mapelList.map(m => `<th class="col-center">${esc(m)}</th>`).join('')}
                            <th class="col-center" style="width:58px;">Jumlah</th>
                            <th class="col-center" style="width:62px;">Rata-Rata</th>
                            ${state.showRank ? `<th class="col-center" style="width:46px;">Rank</th>` : ''}
                            <th class="col-center" style="width:92px;">Kategori</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${data.rows.map((r, idx) => {
                            const kat = r.avg === null ? '-' : (r.avg >= 88 ? 'Pengayaan' : (r.avg >= 75 ? 'Tuntas' : 'Pendampingan'));
                            return `
                                <tr>
                                    <td class="col-center">${idx + 1}</td>
                                    <td>${esc(r.student.nama)}</td>
                                    ${data.mapelList.map(m => `<td class="col-center">${r.mapelScores[m] !== null ? r.mapelScores[m] : '-'}</td>`).join('')}
                                    <td class="col-center">${r.filledCount > 0 ? r.total : '-'}</td>
                                    <td class="col-center"><strong>${r.avg !== null ? r.avg : '-'}</strong></td>
                                    ${state.showRank ? `<td class="col-center">${r.rank !== null ? r.rank : '-'}</td>` : ''}
                                    <td class="col-center">${kat}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
        runCleanPrint(html, 'Leger Analisis Nilai Raport');
    };

    // =========================================================
    // 8. ROUTER MANDIRI + PENGUNCIAN SIDEBAR TAHAP 79
    // =========================================================
    function isRekapRoute(path) {
        const p = String(path || '').toLowerCase().replace(/\/+$/, '');
        return [
            '/guru/rekap-penilaian',
            '/guru/intrakurikuler/rekap-penilaian',
            '/guru/intrakurikuler/rekap-nilai',
            '/guru/intrakurikuler/rekap',
            '/guru/rekap-nilai',
            '/guru/rekap-kronologis'
        ].includes(p);
    }

    function isRaportRoute(path) {
        const p = String(path || '').toLowerCase().replace(/\/+$/, '');
        return [
            '/guru/analisis-raport',
            '/guru/intrakurikuler/raport',
            '/guru/intrakurikuler/rapor',
            '/guru/intrakurikuler/analisis-raport',
            '/guru/intrakurikuler/analisis-rapor',
            '/guru/raport',
            '/guru/rapor'
        ].includes(p);
    }

    function rr87HandleRoute(path) {
        if (isRekapRoute(path)) return renderHalamanRekapPenilaian();
        if (isRaportRoute(path)) return renderHalamanAnalisisRaport();
        return false;
    }
    window.rr87HandleRoute = rr87HandleRoute;

    // Arahkan tombol "Buka Tabel Rekap Tanggal" dari Tahap 83 langsung ke Rekap Penilaian Terpadu
    function lockSidebarAndBridgeRoutes() {
        window.rt83OpenRekapKronologis = function (classId) {
            if (classId) state.selectedClassId = classId;
            if (typeof navigateTo === 'function') navigateTo('/guru/rekap-penilaian');
            else window.location.hash = '#/guru/rekap-penilaian';
        };

        // Pastikan Sidebar Tahap 79 selalu memiliki rute aktif yang tepat untuk Rekap & Raport
        if (window._gp79State && window._gp79State.resolvedRouteMap) {
            window._gp79State.resolvedRouteMap.rekap = { route: '/guru/rekap-penilaian', verified: true, hidden: false, source: 'rr87-fixed' };
            window._gp79State.resolvedRouteMap.raport = { route: '/guru/analisis-raport', verified: true, hidden: false, source: 'rr87-fixed' };
        }
    }

    window.addEventListener('hashchange', (event) => {
        const p = getHashPath();
        if (isRekapRoute(p) || isRaportRoute(p)) {
            event.stopImmediatePropagation();
            rr87HandleRoute(p);
        }
    }, true);

    window.addEventListener('DOMContentLoaded', () => {
        lockSidebarAndBridgeRoutes();

        if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isRr87Wrapped) {
            const origRoute = window.handleRouteChange;
            window.handleRouteChange = function (...args) {
                const p = getHashPath();
                if (isRekapRoute(p) || isRaportRoute(p)) {
                    return rr87HandleRoute(p);
                }
                return origRoute.apply(this, args);
            };
            window.handleRouteChange._isRr87Wrapped = true;
        }

        // Tangkap bila Tahap 83 lebih dulu mencegat /guru/rekap-kronologis -> langsung alihkan ke /guru/rekap-penilaian
        const appEl = document.getElementById('app');
        if (appEl && typeof MutationObserver !== 'undefined') {
            let t = 0;
            const obs = new MutationObserver(() => {
                lockSidebarAndBridgeRoutes();
                const p = getHashPath();
                if (!isRekapRoute(p) && !isRaportRoute(p)) return;
                if (document.querySelector('#app .rr87-shell')) return;
                if (t) clearTimeout(t);
                t = setTimeout(() => rr87HandleRoute(p), 60);
            });
            obs.observe(appEl, { childList: true });
        }

        setTimeout(() => {
            lockSidebarAndBridgeRoutes();
            const p = getHashPath();
            if (isRekapRoute(p) || isRaportRoute(p)) {
                rr87HandleRoute(p);
            }
        }, 360);
    });
})();