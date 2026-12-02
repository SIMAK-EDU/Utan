/* =========================================================
   TAHAP 84: MESIN REKONSILIASI JAWABAN CBT -> ANALISIS NILAI
   - NON-DESTRUKTIF: MEMBUNGKUS CBT (78/82) & ANALISIS (73/82/83)
   - PENCOCOKAN IDENTITAS SISWA 4 LAPIS (ID, NISN, NAMA, FUZZY)
   - AUTO-BACKFILL test.submissions -> paket.scores (AKURAT DGN ACAK OPSI)
   - PANEL PEMETAAN MANUAL BILA NAMA/ID SISWA TIDAK COCOK ROSTER
   - FLUSH CLOUD INSTAN SAAT SISWA MENGUMPULKAN JAWABAN
   - DIAGNOSTIK 1-BARIS DI CONSOLE: sr84InspectSubmissions()
   ========================================================= */

(function initCbtSyncRepairTahap84() {
    if (window._sr84Initialized) return;
    window._sr84Initialized = true;

    const state = {
        hooksInstalled: false,
        reconciling: false,
        lastAutoPullKey: '',
        lastAutoPullAt: 0,
        lastBannerSig: '',
        lastReport: null
    };
    window._sr84State = state;

    // =========================================================
    // 1. HELPER NORMALISASI NAMA, DATA & CLOUD PULL/PUSH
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

    function normName(str) {
        return String(str || '')
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function normId(val) {
        return String(val ?? '').trim();
    }

    function getAllTestsMerged() {
        const sources = [];
        try {
            if (typeof window.bk78GetAllTests === 'function') {
                const a = window.bk78GetAllTests();
                if (Array.isArray(a)) sources.push(a);
            }
        } catch (e) {}

        ['edusmart_guru_cbt_tests_v1', 'guru_cbt_tests_v1'].forEach(k => {
            try {
                const raw = localStorage.getItem(k);
                if (!raw) return;
                const p = JSON.parse(raw);
                if (Array.isArray(p)) sources.push(p);
            } catch (e) {}
        });

        // Gabungkan submission dari semua sumber key agar tidak ada yang tertinggal
        const byId = new Map();
        sources.forEach(list => {
            list.forEach(t => {
                if (!t || !t.id) return;
                if (!byId.has(t.id)) {
                    byId.set(t.id, JSON.parse(JSON.stringify(t)));
                    return;
                }
                const cur = byId.get(t.id);
                const mergedSubs = { ...(cur.submissions || {}) };
                Object.entries(t.submissions || {}).forEach(([sk, sv]) => {
                    if (!sv) return;
                    const prev = mergedSubs[sk];
                    if (!prev || String(sv.submittedAt || '') > String(prev.submittedAt || '')) {
                        mergedSubs[sk] = sv;
                    }
                });
                cur.submissions = mergedSubs;
                if (String(t.updatedAt || '') > String(cur.updatedAt || '')) {
                    cur.updatedAt = t.updatedAt;
                }
            });
        });

        return Array.from(byId.values());
    }

    function saveAllTestsSafe(arr) {
        if (typeof window.bk78SaveAllTests === 'function') {
            window.bk78SaveAllTests(arr);
            return;
        }
        try {
            if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
                EduDB.setRaw('guru_cbt_tests_v1', arr);
            } else {
                localStorage.setItem('edusmart_guru_cbt_tests_v1', JSON.stringify(arr));
            }
        } catch (e) {}
    }

    async function pullCloudFresh(timeoutMs = 4500) {
        try {
            const hosts = [window.PortalCloudDB, window.EduCloudSync, window.CloudSync];
            const names = ['forcePull', 'pullFromCloud', 'pullAll', 'pullNow', 'hydrateFromCloud', 'refreshFromCloud', 'loadFromCloud', 'pull'];
            for (const h of hosts) {
                if (!h || typeof h !== 'object') continue;
                for (const fn of names) {
                    if (typeof h[fn] === 'function') {
                        await Promise.race([
                            Promise.resolve(h[fn](true)).catch(() => {}),
                            new Promise(r => setTimeout(r, timeoutMs))
                        ]);
                        await new Promise(r => setTimeout(r, 140));
                        return true;
                    }
                }
            }
        } catch (e) {}
        return false;
    }

    async function flushCloudPush(timeoutMs = 4000) {
        try {
            const hosts = [window.PortalCloudDB, window.EduCloudSync, window.CloudSync];
            const names = ['flush', 'pushNow', 'forcePush', 'pushToCloud', 'pushAll', 'syncNow', 'syncToCloud', 'saveToCloud', 'push'];
            for (const h of hosts) {
                if (!h || typeof h !== 'object') continue;
                for (const fn of names) {
                    if (typeof h[fn] === 'function') {
                        await Promise.race([
                            Promise.resolve(h[fn](true)).catch(() => {}),
                            new Promise(r => setTimeout(r, timeoutMs))
                        ]);
                        break;
                    }
                }
            }

            // Tunggu juga antrean tulis Tahap 81 (delete-sync-guard) selesai mendarat
            const dg = window._dg81State;
            if (dg && dg.writeQueue && typeof dg.writeQueue.then === 'function') {
                await Promise.race([
                    dg.writeQueue.catch(() => {}),
                    new Promise(r => setTimeout(r, 2500))
                ]);
            }
            return true;
        } catch (e) {
            return false;
        }
    }

    // =========================================================
    // 2. PENCOCOKAN IDENTITAS SISWA 4 LAPIS (ANTI-ID MISMATCH)
    // =========================================================
    function matchSubmissionToRoster(subKey, sub, students, manualMap) {
        if (!Array.isArray(students) || students.length === 0) return null;

        // Lapis 0: Pemetaan manual guru yang sudah tersimpan
        const manualTargetId = manualMap?.[subKey] || manualMap?.[sub?.studentId];
        if (manualTargetId) {
            const hit = students.find(sw => normId(sw.id) === normId(manualTargetId));
            if (hit) return { student: hit, via: 'manual' };
        }

        const candIds = [subKey, sub?.studentId, sub?.siswaId, sub?.userId]
            .map(normId)
            .filter(Boolean);

        // Lapis 1: Kecocokan ID persis
        for (const cid of candIds) {
            const hit = students.find(sw => normId(sw.id) === cid || normId(sw.siswaId) === cid || normId(sw.userId) === cid);
            if (hit) return { student: hit, via: 'id' };
        }

        // Lapis 2: Kecocokan NISN / NIS / Username
        const candCodes = [sub?.nisn, sub?.nis, sub?.username, subKey]
            .map(x => String(x || '').trim().toLowerCase())
            .filter(x => x.length >= 4);
        if (candCodes.length > 0) {
            const hit = students.find(sw => {
                const swCodes = [sw.nisn, sw.nis, sw.username]
                    .map(x => String(x || '').trim().toLowerCase())
                    .filter(Boolean);
                return swCodes.some(c => candCodes.includes(c));
            });
            if (hit) return { student: hit, via: 'nisn' };
        }

        // Lapis 3: Kecocokan nama ternormalisasi (abaikan kapital & spasi ganda)
        const sName = normName(sub?.studentName || sub?.nama || '');
        if (sName) {
            const exact = students.find(sw => normName(sw.nama) === sName);
            if (exact) return { student: exact, via: 'name-exact' };

            // Lapis 4: Kecocokan parsial yang unik (tidak ambigu)
            const sTokens = sName.split(' ').filter(w => w.length >= 2);
            if (sTokens.length >= 1) {
                const fuzzyHits = students.filter(sw => {
                    const rName = normName(sw.nama);
                    if (!rName) return false;
                    if (rName.includes(sName) || sName.includes(rName)) return true;
                    const rTokens = rName.split(' ').filter(w => w.length >= 2);
                    const overlap = sTokens.filter(t => rTokens.includes(t)).length;
                    const minLen = Math.min(sTokens.length, rTokens.length);
                    return minLen >= 2 && overlap >= minLen;
                });
                if (fuzzyHits.length === 1) {
                    return { student: fuzzyHits[0], via: 'name-fuzzy' };
                }
            }
        }

        return null;
    }

    // =========================================================
    // 3. KOREKSI ULANG OBJEKTIF PRESISI (DUKUNG ACAK OPSI ANTI-CONTEK)
    // =========================================================
    function resolvePaketQuestionId(testQ, paketQuestions) {
        if (!Array.isArray(paketQuestions) || paketQuestions.length === 0) return testQ?.paketQuestionId || '';
        if (testQ?.paketQuestionId && paketQuestions.some(pq => pq.id === testQ.paketQuestionId)) {
            return testQ.paketQuestionId;
        }
        if (testQ?.id) {
            const byBank = paketQuestions.find(pq => pq.bankItemId && pq.bankItemId === testQ.id);
            if (byBank) return byBank.id;
        }
        const byNo = paketQuestions.find(pq => Number(pq.no) === Number(testQ?.nomor));
        return byNo ? byNo.id : (testQ?.paketQuestionId || '');
    }

    function gradeSubmissionToPaketScores(test, paket, origSeedId, sub) {
        const paketQs = paket?.questions || [];
        const objScoresMap = {};
        let objSkor = 0;
        let objMaxSkor = 0;
        let maxSkor = 0;
        let essayPendingCount = 0;

        // Jika submission sudah membawa qScores presisi dari saat submit -> pakai langsung
        if (sub?.qScores && typeof sub.qScores === 'object' && Object.keys(sub.qScores).length > 0) {
            paketQs.forEach(pq => {
                const b = Number(pq.bobot) || 1;
                maxSkor += b;
                const tipe = String(pq.tipe || 'PG').toUpperCase();
                if (tipe === 'UR') {
                    essayPendingCount++;
                    return;
                }
                objMaxSkor += b;
                if (sub.qScores[pq.id] !== undefined && sub.qScores[pq.id] !== null) {
                    const earned = Number(sub.qScores[pq.id]) || 0;
                    objScoresMap[pq.id] = earned;
                    objSkor += earned;
                }
            });
            return { objScoresMap, objSkor, objMaxSkor, maxSkor, essayPendingCount };
        }

        // Untuk submission lama: bangun ulang varian acak deterministik yang sama persis
        const seedKey = `${test.id}_${sub?.origSeedId || sub?.studentId || origSeedId}`;
        const variantQs = typeof window.bk78BuildShuffledVariant === 'function'
            ? window.bk78BuildShuffledVariant(test.questions || [], {
                shuffleQuestions: Boolean(test.shuffleQuestions),
                shuffleOptions: Boolean(test.shuffleOptions),
                seed: seedKey
            })
            : (test.questions || []);

        const answers = sub?.answers || {};

        variantQs.forEach(q => {
            const pqId = resolvePaketQuestionId(q, paketQs);
            const pqObj = paketQs.find(x => x.id === pqId);
            const bobot = Number(pqObj?.bobot ?? q.bobot) || 1;
            maxSkor += bobot;
            const tipe = String(q.tipe || pqObj?.tipe || 'PG').toUpperCase();

            if (tipe === 'UR') {
                essayPendingCount++;
                return; // Jangan isi 0 sebelum dinilai guru
            }

            objMaxSkor += bobot;
            const ans = answers[q.id];
            let earned = 0;

            if (tipe === 'PG') {
                earned = String(ans || '').trim().toUpperCase() === String(q.kunci || '').trim().toUpperCase() ? bobot : 0;
            } else if (tipe === 'PGK') {
                const ansArr = Array.isArray(ans)
                    ? [...ans].map(x => String(x).trim().toUpperCase()).sort()
                    : String(ans || '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean).sort();
                const keyArr = Array.isArray(q.kunciMulti) && q.kunciMulti.length > 0
                    ? [...q.kunciMulti].map(x => String(x).trim().toUpperCase()).sort()
                    : String(q.kunci || '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean).sort();
                earned = (ansArr.length > 0 && ansArr.join(',') === keyArr.join(',')) ? bobot : 0;
            } else if (tipe === 'BS') {
                earned = String(ans || '').trim().toLowerCase() === String(q.kunci || '').trim().toLowerCase() ? bobot : 0;
            } else if (tipe === 'IS') {
                const aClean = String(ans || '').trim().toLowerCase();
                const kClean = String(q.kunci || '').trim().toLowerCase();
                earned = (aClean && kClean && aClean === kClean) ? bobot : 0;
            }

            objSkor += earned;
            if (pqId) objScoresMap[pqId] = earned;
        });

        return { objScoresMap, objSkor, objMaxSkor, maxSkor, essayPendingCount };
    }

    // =========================================================
    // 4. MESIN REKONSILIASI UTAMA (ANALISIS NILAI <-> CBT)
    // =========================================================
    function findLinkedTestForPaket(paket, allTests) {
        if (!paket || !Array.isArray(allTests)) return null;
        if (paket.linkedCbtTestId) {
            const byId = allTests.find(t => t.id === paket.linkedCbtTestId);
            if (byId) return byId;
        }
        const byPaket = allTests.find(t => t.paketId === paket.id);
        if (byPaket) return byPaket;

        // Fallback aman: cocokkan kelas + mapel + judul sama persis
        const pTitle = normName(paket.judul);
        const pMapel = normName(paket.mapel);
        return allTests.find(t =>
            t.classId === paket.classId &&
            normName(t.judul) === pTitle &&
            normName(t.mapel) === pMapel
        ) || null;
    }

    function reconcilePaketWithCbt(classId, paketId) {
        const c = core();
        if (!c || !classId || !paketId) return null;

        const pakets = c.getClassPackages(classId);
        const pIdx = pakets.findIndex(p => p.id === paketId);
        if (pIdx === -1) return null;
        const paket = pakets[pIdx];

        const allTests = getAllTestsMerged();
        const linkedTest = findLinkedTestForPaket(paket, allTests);
        if (!linkedTest) {
            return { linkedTest: null, totalSubs: 0, matchedCount: 0, healedCount: 0, orphans: [] };
        }

        const students = c.getStudentsForClass(classId);
        const rawSubs = linkedTest.submissions || {};
        const subEntries = Object.entries(rawSubs);

        let paketDirty = false;
        let testDirty = false;
        let matchedCount = 0;
        let healedCount = 0;
        const orphans = [];

        if (paket.linkedCbtTestId !== linkedTest.id) {
            paket.linkedCbtTestId = linkedTest.id;
            paketDirty = true;
        }
        if (linkedTest.paketId !== paket.id) {
            linkedTest.paketId = paket.id;
            testDirty = true;
        }

        if (!paket.scores || typeof paket.scores !== 'object') {
            paket.scores = {};
        }

        // Proses pemetaan & pemulihan skor per siswa
        const nextSubs = { ...rawSubs };

        subEntries.forEach(([subKey, sub]) => {
            if (!sub || typeof sub !== 'object') return;
            const match = matchSubmissionToRoster(subKey, sub, students, linkedTest.manualStudentMap);

            if (!match) {
                orphans.push({ subKey, sub });
                return;
            }

            matchedCount++;
            const sw = match.student;
            const canonicalId = normId(sw.id);
            const graded = gradeSubmissionToPaketScores(linkedTest, paket, subKey, sub);

            if (!paket.scores[canonicalId] || typeof paket.scores[canonicalId] !== 'object') {
                paket.scores[canonicalId] = {};
            }
            const stuRow = paket.scores[canonicalId];
            let studentRowHealed = false;

            // 1. Isi skor objektif yang hilang/belum sinkron ke matriks Analisis Nilai
            Object.entries(graded.objScoresMap).forEach(([pqId, val]) => {
                if (stuRow[pqId] === undefined || stuRow[pqId] === null || stuRow[pqId] === '') {
                    stuRow[pqId] = val;
                    studentRowHealed = true;
                }
            });

            // 2. Isi skor uraian dari sub.essayScores hanya jika di matriks belum terisi
            if (sub.essayScores && typeof sub.essayScores === 'object') {
                Object.entries(sub.essayScores).forEach(([pqId, val]) => {
                    if ((stuRow[pqId] === undefined || stuRow[pqId] === null || stuRow[pqId] === '') && val !== '' && val !== null && val !== undefined) {
                        stuRow[pqId] = Number(val);
                        studentRowHealed = true;
                    }
                });
            }

            // 3. Jika sebelumnya skor tersimpan di key lama yang salah, pindahkan lalu bersihkan
            if (subKey !== canonicalId && paket.scores[subKey]) {
                Object.entries(paket.scores[subKey]).forEach(([pqId, val]) => {
                    if ((stuRow[pqId] === undefined || stuRow[pqId] === null || stuRow[pqId] === '') && val !== '' && val !== null && val !== undefined) {
                        stuRow[pqId] = val;
                        studentRowHealed = true;
                    }
                });
                delete paket.scores[subKey];
                paketDirty = true;
            }

            if (studentRowHealed) {
                healedCount++;
                paketDirty = true;
            }

            // 4. Hitung ulang status Final/Pending pada submission & kanonisasi key di linkedTest.submissions
            let totalSkor = 0;
            let maxSkor = 0;
            let pendingEssay = 0;
            (paket.questions || []).forEach(pq => {
                const b = Number(pq.bobot) || 1;
                maxSkor += b;
                const v = stuRow[pq.id];
                if (v === undefined || v === null || v === '') {
                    if (String(pq.tipe || '').toUpperCase() === 'UR') pendingEssay++;
                } else {
                    totalSkor += Number(v) || 0;
                }
            });

            const normalizedSub = {
                ...sub,
                origSeedId: sub.origSeedId || sub.studentId || subKey,
                studentId: canonicalId,
                studentName: sw.nama,
                qScores: { ...(sub.qScores || {}), ...graded.objScoresMap },
                essayPendingCount: pendingEssay,
                isFinal: pendingEssay === 0,
                totalSkor,
                maxSkor,
                nilai: pendingEssay === 0
                    ? (maxSkor > 0 ? Math.round((totalSkor * 100) / maxSkor) : 0)
                    : (graded.objMaxSkor > 0 ? Math.round((graded.objSkor * 100) / graded.objMaxSkor) : 0)
            };

            if (subKey !== canonicalId) {
                const prevCanon = nextSubs[canonicalId];
                if (!prevCanon || String(normalizedSub.submittedAt || '') >= String(prevCanon.submittedAt || '')) {
                    nextSubs[canonicalId] = normalizedSub;
                }
                delete nextSubs[subKey];
                testDirty = true;
            } else if (
                sub.isFinal !== normalizedSub.isFinal ||
                sub.essayPendingCount !== normalizedSub.essayPendingCount ||
                sub.totalSkor !== normalizedSub.totalSkor
            ) {
                nextSubs[canonicalId] = normalizedSub;
                testDirty = true;
            }
        });

        const nowIso = new Date().toISOString();
        if (testDirty) {
            linkedTest.submissions = nextSubs;
            linkedTest.updatedAt = nowIso;
            saveAllTestsSafe(allTests);
        }

        if (paketDirty) {
            paket.updatedAt = nowIso;
            c.saveClassPackages(classId, pakets);
        }

        const report = {
            classId,
            paketId,
            linkedTest,
            students,
            totalSubs: Object.keys(linkedTest.submissions || {}).length,
            matchedCount,
            healedCount,
            orphans
        };
        state.lastReport = report;
        return report;
    }

    // =========================================================
    // 5. WRAPPER CBT SISWA: SIMPAN qScores + FLUSH CLOUD INSTAN
    // =========================================================
    function installStudentSubmitEnhancer() {
        if (state.hooksInstalled) return;
        if (typeof window.bk78SubmitStudentCbt !== 'function') return;

        // A. Perbaiki pencocokan siswa saat klik Mulai Mengerjakan (tautan WA maupun Login Siswa)
        if (typeof window.bk78StartStudentCbt === 'function' && !window.bk78StartStudentCbt._isSr84Wrapped) {
            const origStart = window.bk78StartStudentCbt;
            window.bk78StartStudentCbt = function (event, testId) {
                const res = origStart.apply(this, arguments);
                try {
                    const cbt = window._bk78State?.cbtSession;
                    const test = getAllTestsMerged().find(t => t.id === testId);
                    const c = core();
                    if (cbt && test && c) {
                        const stuSess = typeof window.bk78GetStudentSessionSafe === 'function' ? window.bk78GetStudentSessionSafe() : null;
                        const students = c.getStudentsForClass(test.classId);
                        const match = matchSubmissionToRoster(
                            cbt.studentId,
                            {
                                studentId: cbt.studentId,
                                studentName: cbt.studentName,
                                nisn: stuSess?.nisn,
                                nis: stuSess?.nis,
                                username: stuSess?.username
                            },
                            students,
                            test.manualStudentMap
                        );
                        cbt.origSeedId = cbt.studentId;
                        if (stuSess) {
                            cbt.nisn = stuSess.nisn || '';
                            cbt.username = stuSess.username || '';
                        }
                        if (match?.student) {
                            cbt.studentId = match.student.id;
                            cbt.studentName = match.student.nama;
                        }
                    }
                } catch (e) {}
                return res;
            };
            window.bk78StartStudentCbt._isSr84Wrapped = true;
        }

        // B. Bungkus bk78SubmitStudentCbt: simpan qScores presisi + paksa kirim Cloud
        if (!window.bk78SubmitStudentCbt._isSr84Wrapped) {
            const origSubmit = window.bk78SubmitStudentCbt;
            window.bk78SubmitStudentCbt = function (testId) {
                const cbtSnap = window._bk78State?.cbtSession
                    ? {
                        studentId: window._bk78State.cbtSession.studentId,
                        origSeedId: window._bk78State.cbtSession.origSeedId || window._bk78State.cbtSession.studentId,
                        studentName: window._bk78State.cbtSession.studentName,
                        nisn: window._bk78State.cbtSession.nisn || '',
                        username: window._bk78State.cbtSession.username || '',
                        variantQuestions: window._bk78State.cbtSession.variantQuestions || [],
                        answers: { ...(window._bk78State.cbtSession.answers || {}) }
                    }
                    : null;

                const res = origSubmit.apply(this, arguments);

                // Jika siswa benar-benar selesai (bukan menekan Cancel pada confirm)
                if (window._bk78State?.cbtSession?.finished && cbtSnap) {
                    try {
                        const allTests = getAllTestsMerged();
                        const test = allTests.find(t => t.id === testId);
                        if (test && test.submissions?.[cbtSnap.studentId]) {
                            const sub = test.submissions[cbtSnap.studentId];
                            const qScores = {};
                            (cbtSnap.variantQuestions || []).forEach(q => {
                                const tipe = String(q.tipe || 'PG').toUpperCase();
                                if (tipe === 'UR' || !q.paketQuestionId) return;
                                const bobot = Number(q.bobot) || 1;
                                const ans = cbtSnap.answers[q.id];
                                let earned = 0;
                                if (tipe === 'PG') {
                                    earned = String(ans || '').trim().toUpperCase() === String(q.kunci || '').trim().toUpperCase() ? bobot : 0;
                                } else if (tipe === 'PGK') {
                                    const a = Array.isArray(ans) ? [...ans].sort() : [];
                                    const k = Array.isArray(q.kunciMulti) && q.kunciMulti.length
                                        ? [...q.kunciMulti].sort()
                                        : String(q.kunci || '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean).sort();
                                    earned = (a.length > 0 && a.join(',') === k.join(',')) ? bobot : 0;
                                } else if (tipe === 'BS') {
                                    earned = String(ans || '').trim().toLowerCase() === String(q.kunci || '').trim().toLowerCase() ? bobot : 0;
                                } else if (tipe === 'IS') {
                                    const ac = String(ans || '').trim().toLowerCase();
                                    const kc = String(q.kunci || '').trim().toLowerCase();
                                    earned = (ac && kc && ac === kc) ? bobot : 0;
                                }
                                qScores[q.paketQuestionId] = earned;
                            });
                            sub.qScores = qScores;
                            sub.origSeedId = cbtSnap.origSeedId;
                            if (cbtSnap.nisn) sub.nisn = cbtSnap.nisn;
                            if (cbtSnap.username) sub.username = cbtSnap.username;
                            test.updatedAt = new Date().toISOString();
                            saveAllTestsSafe(allTests);
                        }
                    } catch (e) {}

                    // Tampilkan status upload Cloud di layar selesai siswa & paksa flush
                    showStudentUploadStatusAndFlush();
                }

                return res;
            };
            window.bk78SubmitStudentCbt._isSr84Wrapped = true;
        }

        // C. Bungkus tombol "↻ Cek Masuk" di Tahap 82 agar sekalian menjalankan rekonsiliasi
        if (typeof window.al82ManualPullLive === 'function' && !window.al82ManualPullLive._isSr84Wrapped) {
            const origPull = window.al82ManualPullLive;
            window.al82ManualPullLive = async function () {
                await origPull.apply(this, arguments);
                await runActiveAnalisisReconcile(false, true);
            };
            window.al82ManualPullLive._isSr84Wrapped = true;
        }

        state.hooksInstalled = true;
    }

    async function showStudentUploadStatusAndFlush() {
        const card = document.querySelector('#app .ks-pf-card');
        let pill = document.getElementById('sr84-upload-pill');
        if (card && !pill) {
            pill = document.createElement('div');
            pill.id = 'sr84-upload-pill';
            pill.className = 'sr84-upload-pill is-sending';
            pill.innerHTML = '⏳ Mengirim jawaban ke server Cloud guru... Mohon jangan tutup halaman dulu.';
            card.prepend(pill);
        }

        await flushCloudPush(4500);

        const pillAfter = document.getElementById('sr84-upload-pill');
        if (pillAfter) {
            pillAfter.className = 'sr84-upload-pill is-done';
            pillAfter.innerHTML = '✅ Jawaban berhasil dikirim ke server guru. Anda sudah boleh menutup halaman ini.';
        }
    }

    // =========================================================
    // 6. PANEL REKONSILIASI & PEMETAAN ORPHAN DI ANALISIS NILAI
    // =========================================================
    function getActiveAnalisisTarget() {
        const c = core();
        if (!c) return null;
        const sess = c.getSession();
        if (!sess) return null;
        const { allowedClasses } = c.getSchoolAndClasses(sess);
        const path = getHashPath();
        const urlPid = path.startsWith('/guru/analisis-nilai/')
            ? decodeURIComponent(path.slice('/guru/analisis-nilai/'.length).replace(/^\/+/, ''))
            : '';

        let classId = window._an73State?.selectedClassId || allowedClasses[0]?.id || sess.classId || '';
        let activePaket = null;

        if (urlPid) {
            for (const cl of allowedClasses) {
                const hit = c.getClassPackages(cl.id).find(p => p.id === urlPid);
                if (hit) { classId = cl.id; activePaket = hit; break; }
            }
        }
        if (!activePaket) {
            const list = c.getClassPackages(classId);
            activePaket = list.find(p => p.id === window._an73State?.selectedPaketId) || list[0] || null;
        }
        return activePaket ? { classId, activePaket, isReadOnly: c.isReadOnly() } : null;
    }

    async function runActiveAnalisisReconcile(shouldPullCloud = false, notifyUser = false) {
        if (state.reconciling) return;
        const target = getActiveAnalisisTarget();
        if (!target) return;

        state.reconciling = true;
        try {
            if (shouldPullCloud) {
                await pullCloudFresh(4500);
            }
            const report = reconcilePaketWithCbt(target.classId, target.activePaket.id);
            if (!report) return;

            if (report.healedCount > 0) {
                if (typeof window.showToast === 'function') {
                    window.showToast(`✅ ${report.healedCount} jawaban online siswa berhasil disinkronkan ke Matriks Analisis Nilai!`, 'success');
                }
                // Segarkan tampilan Matriks Analisis Nilai (Tahap 73) & Hub Live (Tahap 82)
                if (window._al82State) window._al82State.lastHubSig = '';
                if (window._rt83State) window._rt83State.lastAnalisisSig = '';
                if (typeof window.an73HandleRoute === 'function') {
                    window.an73HandleRoute(`/guru/analisis-nilai/${encodeURIComponent(target.activePaket.id)}`);
                }
            } else if (notifyUser && typeof window.showToast === 'function') {
                window.showToast(
                    report.totalSubs > 0
                        ? `✓ Rekonsiliasi selesai: ${report.matchedCount}/${report.totalSubs} jawaban siswa sudah sinkron di Analisis Nilai.`
                        : '✓ Data Cloud diperiksa — belum ada jawaban online baru untuk paket ini.',
                    'info'
                );
            }

            state.lastBannerSig = '';
            setTimeout(() => renderReconcileBanner(report, target.isReadOnly), 90);
        } finally {
            state.reconciling = false;
        }
    }

    function renderReconcileBanner(report, isReadOnly) {
        const path = getHashPath().toLowerCase();
        if (!path.startsWith('/guru/analisis-nilai')) return;
        if (!report || !report.linkedTest) {
            const old = document.getElementById('sr84-reconcile-banner');
            if (old) old.remove();
            return;
        }

        const anchor =
            document.getElementById('al82-command-hub') ||
            document.querySelector('#app main.ks-setor-wrap') ||
            document.querySelector('#app main');
        if (!anchor) return;

        const sig = `${report.paketId}|${report.totalSubs}|${report.matchedCount}|${report.orphans.length}`;
        let box = document.getElementById('sr84-reconcile-banner');
        if (box && state.lastBannerSig === sig) return;
        state.lastBannerSig = sig;

        if (!box) {
            box = document.createElement('div');
            box.id = 'sr84-reconcile-banner';
            box.className = 'sr84-banner no-print';
            if (anchor.id === 'al82-command-hub') anchor.insertAdjacentElement('afterend', box);
            else anchor.prepend(box);
        }

        const hasOrphans = report.orphans.length > 0;
        box.className = `sr84-banner no-print ${hasOrphans ? 'has-orphan' : ''}`;
        box.innerHTML = `
            <div class="sr84-banner-row">
                <div class="sr84-banner-info">
                    <strong>${hasOrphans ? '⚠️' : '🔗'} Sinkronisasi Jawaban Online: ${report.matchedCount}/${report.totalSubs} Siswa Terdeteksi di Matriks</strong>
                    <span>
                        ${hasOrphans
                            ? `Ada ${report.orphans.length} jawaban masuk yang nama/ID-nya belum cocok dengan daftar kelas. Petakan di bawah agar skornya langsung masuk!`
                            : (report.totalSubs > 0
                                ? 'Semua jawaban siswa yang mengumpulkan sudah terpetakan ke baris nilai & koreksi uraian.'
                                : 'Jika siswa baru saja mengumpulkan di HP/tablet lain, klik tombol Tarik & Sinkron di kanan.')}
                    </span>
                </div>
                <button type="button" class="btn-sm btn-soft-primary" onclick="window.sr84ForcePullAndReconcile()">
                    🔄 Tarik Cloud & Sinkron Jawaban
                </button>
            </div>

            ${hasOrphans && !isReadOnly ? `
                <div class="sr84-orphan-list">
                    ${report.orphans.map((o, idx) => `
                        <div class="sr84-orphan-row">
                            <div>
                                <strong>${esc(o.sub?.studentName || o.subKey)}</strong>
                                <small style="display:block; color:#64748b;">
                                    ID Kiriman: <code>${esc(o.subKey)}</code> • Nilai Sementara: <strong>${o.sub?.nilai ?? '-'}</strong>
                                </small>
                            </div>
                            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                                <select id="sr84-map-sel-${idx}" class="form-control" style="width:auto; min-width:190px; padding:5px 8px; font-size:0.78rem;">
                                    <option value="">-- Pilih Siswa di Daftar Kelas --</option>
                                    ${(report.students || []).map(sw => `<option value="${esc(sw.id)}">${esc(sw.nama)}</option>`).join('')}
                                </select>
                                <button type="button" class="ks-btn-primary" style="padding:6px 11px; font-size:0.76rem;"
                                    onclick="window.sr84MapOrphanStudent('${esc(report.classId)}', '${esc(report.paketId)}', '${esc(report.linkedTest.id)}', '${esc(o.subKey)}', 'sr84-map-sel-${idx}')">
                                    ✓ Petakan & Masuk Nilai
                                </button>
                            </div>
                        </div>
                    `).join('')}
                </div>
            ` : ''}
        `;
    }

    window.sr84ForcePullAndReconcile = async function () {
        await runActiveAnalisisReconcile(true, true);
    };

    window.sr84MapOrphanStudent = function (classId, paketId, testId, orphanKey, selectElId) {
        const targetSwId = document.getElementById(selectElId)?.value || '';
        if (!targetSwId) {
            if (typeof showToast === 'function') showToast('Pilih nama siswa di daftar kelas terlebih dahulu.', 'warning');
            return;
        }
        const allTests = getAllTestsMerged();
        const t = allTests.find(x => x.id === testId);
        if (!t) return;
        if (!t.manualStudentMap) t.manualStudentMap = {};
        t.manualStudentMap[orphanKey] = targetSwId;
        t.updatedAt = new Date().toISOString();
        saveAllTestsSafe(allTests);

        runActiveAnalisisReconcile(false, true);
    };

    // Diagnostik 1-baris di Console (F12): ketik sr84InspectSubmissions()
    window.sr84InspectSubmissions = function () {
        const target = getActiveAnalisisTarget();
        const allTests = getAllTestsMerged();
        const linked = target ? findLinkedTestForPaket(target.activePaket, allTests) : null;
        const c = core();
        const students = target && c ? c.getStudentsForClass(target.classId) : [];

        console.log('=== DIAGNOSTIK TAHAP 84 (CBT -> ANALISIS NILAI) ===');
        console.log('Paket Aktif:', target?.activePaket?.id, target?.activePaket?.judul);
        console.log('Tes CBT Terhubung:', linked?.id, 'Jumlah Submissions:', Object.keys(linked?.submissions || {}).length);
        console.table(Object.entries(linked?.submissions || {}).map(([k, v]) => {
            const m = matchSubmissionToRoster(k, v, students, linked?.manualStudentMap);
            return {
                subKey: k,
                namaDiSubmit: v?.studentName,
                cocokDenganSiswa: m ? `${m.student.nama} (${m.student.id}) [${m.via}]` : 'TIDAK COCOK',
                nilai: v?.nilai,
                waktuKumpul: v?.submittedAt
            };
        }));
        return { target, linked, totalTestsInBrowser: allTests.length };
    };

    // =========================================================
    // 7. HOOK OTOMATIS SAAT MEMBUKA HALAMAN ANALISIS NILAI
    // =========================================================
    function onRouteTick() {
        installStudentSubmitEnhancer();
        const path = getHashPath().toLowerCase();
        if (!path.startsWith('/guru/analisis-nilai')) {
            state.lastBannerSig = '';
            return;
        }
        const target = getActiveAnalisisTarget();
        if (!target) return;

        const key = `${target.classId}|${target.activePaket.id}`;
        const now = Date.now();
        const needCloudPull = (state.lastAutoPullKey !== key) || (now - state.lastAutoPullAt > 15000);

        if (needCloudPull) {
            state.lastAutoPullKey = key;
            state.lastAutoPullAt = now;
            runActiveAnalisisReconcile(true, false);
        } else {
            const rep = reconcilePaketWithCbt(target.classId, target.activePaket.id);
            renderReconcileBanner(rep, target.isReadOnly);
        }
    }

    window.addEventListener('hashchange', () => {
        state.lastBannerSig = '';
        setTimeout(onRouteTick, 220);
    });

    window.addEventListener('DOMContentLoaded', () => {
        installStudentSubmitEnhancer();
        const appEl = document.getElementById('app');
        if (appEl && typeof MutationObserver !== 'undefined') {
            let t = 0;
            const obs = new MutationObserver(() => {
                if (!state.hooksInstalled) installStudentSubmitEnhancer();
                const p = getHashPath().toLowerCase();
                if (!p.startsWith('/guru/analisis-nilai')) return;
                if (t) clearTimeout(t);
                t = setTimeout(() => {
                    const target = getActiveAnalisisTarget();
                    if (!target) return;
                    if (!document.getElementById('sr84-reconcile-banner') && state.lastReport?.paketId === target.activePaket.id) {
                        state.lastBannerSig = '';
                        renderReconcileBanner(state.lastReport, target.isReadOnly);
                    }
                }, 220);
            });
            obs.observe(appEl, { childList: true, subtree: true });
        }
        setTimeout(onRouteTick, 450);
    });
})();