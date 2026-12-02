/* =========================================================
   TAHAP 82: HUB ANALISIS SOAL LIVE, KOREKSI URAIAN HORIZONTAL,
   PENGUASAAN MULTI-TOPIK, RIWAYAT TANGGAL & NOTIFIKASI SISWA
   - NON-DESTRUKTIF: MEMBUNGKUS CBT (78) & MEMPERKAYA ANALISIS (73)
   - PEMISAHAN SKOR OBJEKTIF VS URAIAN PENDING (TIDAK JADI 0 PALSU)
   - KUNCI 1X KIRIM + IZIN ULANG PER SISWA + DURASI PENGERJAAN
   - KOREKSI URAIAN PER NOMOR + DETEKSI KEMIRIPAN + SARAN RUBRIK
   - ANALISIS PENGUASAAN MULTI-TOPIK + FILTER RIWAYAT TANGGAL
   - PANTAU LIVE (AUTO-REFRESH 20 DTK) + GUARD SINKRON NILAI
   ========================================================= */

(function initAnalisisLiveTahap82() {
    if (window._al82Initialized) return;
    window._al82Initialized = true;

    const STOPWORDS_ID = new Set([
        'yang', 'dan', 'di', 'ke', 'dari', 'pada', 'dalam', 'untuk', 'dengan', 'adalah',
        'atau', 'ini', 'itu', 'sebagai', 'oleh', 'karena', 'agar', 'bisa', 'dapat',
        'akan', 'telah', 'sudah', 'juga', 'tidak', 'bukan', 'ada', 'jika', 'saat',
        'ketika', 'seperti', 'yaitu', 'yakni', 'antara', 'secara', 'harus', 'sangat',
        'lebih', 'serta', 'bahwa', 'para', 'kita', 'kami', 'mereka', 'siswa', 'anak'
    ]);

    const state = {
        activeTab: 'live',          // 'riwayat' | 'live' | 'topik' | 'uraian'
        datePreset: 'all',          // 'today' | '7d' | 'month' | 'all' | 'custom'
        customDate: '',
        liveAuto: false,
        liveTimer: 0,
        lastLiveRefreshAt: '',
        selectedEssayQId: '',
        siswaWidgetTab: 'aktif',    // 'aktif' | 'selesai'
        lastHubSig: '',
        cbtWrapped: false
    };
    window._al82State = state;

    // =========================================================
    // 1. HELPER UMUM, FORMAT TANGGAL & KONTEKS PAKET AKTIF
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

    function todayISO() {
        const d = new Date();
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    function formatTanggalId(isoDate) {
        if (!isoDate) return 'Tanpa Tanggal';
        const m = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return String(isoDate);
        const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
        const hari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][dt.getDay()] || '';
        const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][dt.getMonth()] || '';
        return `${hari}, ${dt.getDate()} ${bln} ${dt.getFullYear()}`;
    }

    function formatDuration(sec) {
        const s = Math.max(0, Math.round(Number(sec) || 0));
        if (!s) return '-';
        const m = Math.floor(s / 60);
        const r = s % 60;
        if (m === 0) return `${r} dtk`;
        return r > 0 ? `${m} mnt ${r} dtk` : `${m} mnt`;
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

    function getAllTests() {
        if (typeof window.bk78GetAllTests === 'function') return window.bk78GetAllTests();
        try {
            if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
                const v = EduDB.getRaw('guru_cbt_tests_v1', []);
                return Array.isArray(v) ? v : [];
            }
            const raw = localStorage.getItem('edusmart_guru_cbt_tests_v1');
            const p = raw ? JSON.parse(raw) : [];
            return Array.isArray(p) ? p : [];
        } catch (e) {
            return [];
        }
    }

    function saveAllTests(arr) {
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

    function getHashPath() {
        return (window.location.hash.replace(/^#/, '').split('?')[0] || '/').trim();
    }

    function summarizeQuestionMix(questions) {
        const counts = {};
        (questions || []).forEach(q => {
            const t = String(q?.tipe || 'PG').toUpperCase();
            counts[t] = (counts[t] || 0) + 1;
        });
        return Object.entries(counts).map(([t, c]) => `${c} ${t}`).join(' • ');
    }

    function extractUniqueTopics(questions, kisiKisi) {
        const set = new Set();
        (questions || []).forEach(q => {
            const m = String(q?.materi || '').trim();
            if (m) set.add(m);
        });
        (kisiKisi || []).forEach(k => {
            const m = String(k?.materi || '').trim();
            if (m) set.add(m);
        });
        return Array.from(set);
    }

    // Temukan kelas & paket aktif di halaman #/guru/analisis-nilai
    function resolveAnalisisContext() {
        const c = core();
        if (!c) return null;
        const sess = c.getSession();
        if (!sess) return null;

        const { school, allowedClasses } = c.getSchoolAndClasses(sess);
        const path = getHashPath();
        const urlPaketId = path.startsWith('/guru/analisis-nilai/')
            ? decodeURIComponent(path.slice('/guru/analisis-nilai/'.length).replace(/^\/+/, ''))
            : '';

        let classId = window._an73State?.selectedClassId || allowedClasses[0]?.id || sess.classId || '';
        let activePaket = null;
        let pakets = [];

        // Cari paket berdasarkan URL terlebih dahulu lintas kelas yang diizinkan
        if (urlPaketId) {
            for (const cls of allowedClasses) {
                const list = c.getClassPackages(cls.id);
                const hit = list.find(p => p.id === urlPaketId);
                if (hit) {
                    classId = cls.id;
                    pakets = list;
                    activePaket = hit;
                    break;
                }
            }
        }

        if (!activePaket) {
            pakets = c.getClassPackages(classId);
            const stPid = window._an73State?.selectedPaketId || window._an73State?.activePaketId || '';
            activePaket = (stPid && pakets.find(p => p.id === stPid)) || pakets[0] || null;
        }

        const activeClass = allowedClasses.find(cl => cl.id === classId) || { id: classId, namaKelas: 'Kelas' };
        const students = c.getStudentsForClass(classId);
        const allTests = getAllTests();
        const linkedTest = activePaket
            ? allTests.find(t => t.id === activePaket.linkedCbtTestId || t.paketId === activePaket.id) || null
            : null;

        return { sess, school, allowedClasses, activeClass, classId, pakets, activePaket, students, linkedTest, isReadOnly: c.isReadOnly() };
    }

    // Resolusi topik/bab tiap nomor soal (mendukung campuran multi-topik dari Bank Soal)
    function resolveQuestionTopic(paket, q, linkedTest) {
        if (q?.materi && String(q.materi).trim()) return String(q.materi).trim();
        const kisi = (paket?.kisiKisi || []).find(k => k.questionId === q.id || Number(k.noSoal) === Number(q.no));
        if (kisi?.materi && String(kisi.materi).trim()) return String(kisi.materi).trim();
        const tq = (linkedTest?.questions || []).find(x => x.paketQuestionId === q.id || Number(x.nomor) === Number(q.no));
        if (tq?.materi && String(tq.materi).trim()) return String(tq.materi).trim();
        if (q?.tp && String(q.tp).trim()) return String(q.tp).trim().slice(0, 48);
        if (kisi?.tp && String(kisi.tp).trim() && kisi.tp !== '-') return String(kisi.tp).trim().slice(0, 48);
        return 'Topik Umum';
    }

    // Hitung status uraian pending pada sebuah paket
    function getPendingEssayInfo(paket, linkedTest, students) {
        if (!paket || !linkedTest) return { totalPendingCells: 0, pendingStudents: 0, essayQuestions: [] };
        const essayQuestions = (paket.questions || []).filter(q => String(q.tipe || '').toUpperCase() === 'UR');
        if (essayQuestions.length === 0) return { totalPendingCells: 0, pendingStudents: 0, essayQuestions: [] };

        const subs = linkedTest.submissions || {};
        let totalPendingCells = 0;
        let pendingStudents = 0;

        students.forEach(sw => {
            const sub = subs[sw.id];
            if (!sub) return;
            const sScores = paket.scores?.[sw.id] || {};
            let stuPending = 0;
            essayQuestions.forEach(eq => {
                const v = sScores[eq.id];
                if (v === undefined || v === null || v === '') stuPending++;
            });
            if (stuPending > 0) {
                pendingStudents++;
                totalPendingCells += stuPending;
            }
        });

        return { totalPendingCells, pendingStudents, essayQuestions };
    }

    // =========================================================
    // 2. ANALISIS KEMIRIPAN JAWABAN URAIAN & SARAN SKOR RUBRIK
    // =========================================================
    function tokenizeId(text) {
        return String(text || '')
            .toLowerCase()
            .replace(/[^a-z0-9\s]/g, ' ')
            .split(/\s+/)
            .filter(w => w.length >= 2);
    }

    function computeTextSimilarity(a, b) {
        const strA = String(a || '').trim().toLowerCase();
        const strB = String(b || '').trim().toLowerCase();
        if (strA.length < 20 || strB.length < 20) return 0;
        if (strA === strB) return 1;

        const tokA = tokenizeId(strA);
        const tokB = tokenizeId(strB);
        if (tokA.length < 4 || tokB.length < 4) return 0;

        const makeBigrams = (toks) => {
            const s = new Set();
            for (let i = 0; i < toks.length; i++) {
                s.add(toks[i]);
                if (i < toks.length - 1) s.add(`${toks[i]}_${toks[i + 1]}`);
            }
            return s;
        };

        const setA = makeBigrams(tokA);
        const setB = makeBigrams(tokB);
        let inter = 0;
        setA.forEach(x => { if (setB.has(x)) inter++; });
        const union = setA.size + setB.size - inter;
        return union > 0 ? inter / union : 0;
    }

    function findSimilarEssayMatches(entries) {
        // entries: [{ studentId, studentName, answerText }]
        const map = new Map();
        for (let i = 0; i < entries.length; i++) {
            for (let j = i + 1; j < entries.length; j++) {
                const sim = computeTextSimilarity(entries[i].answerText, entries[j].answerText);
                if (sim >= 0.76) {
                    const pct = Math.round(sim * 100);
                    const curI = map.get(entries[i].studentId);
                    if (!curI || pct > curI.pct) map.set(entries[i].studentId, { name: entries[j].studentName, pct });
                    const curJ = map.get(entries[j].studentId);
                    if (!curJ || pct > curJ.pct) map.set(entries[j].studentId, { name: entries[i].studentName, pct });
                }
            }
        }
        return map;
    }

    function suggestEssayScoreFromRubric(studentAnswer, rubricText, pembahasanText, maxBobot) {
        const ans = String(studentAnswer || '').trim();
        const maxB = Number(maxBobot) || 3;
        if (!ans) return { score: 0, reason: 'Jawaban kosong.' };

        const refSource = `${rubricText || ''} ${pembahasanText || ''}`.trim();
        const refKeywords = Array.from(new Set(
            tokenizeId(refSource).filter(w => w.length >= 3 && !STOPWORDS_ID.has(w))
        ));
        const ansTokens = new Set(tokenizeId(ans));

        if (refKeywords.length === 0) {
            const wordCnt = ansTokens.size;
            const est = wordCnt >= 12 ? maxB : (wordCnt >= 5 ? Math.round(maxB * 0.65) : Math.max(1, Math.round(maxB * 0.35)));
            return { score: Math.min(maxB, est), reason: 'Rubrik kunci kosong — estimasi berdasar kelengkapan uraian.' };
        }

        const matched = refKeywords.filter(kw => {
            if (ansTokens.has(kw)) return true;
            for (const at of ansTokens) {
                if (at.length >= 4 && kw.length >= 4 && (at.includes(kw) || kw.includes(at))) return true;
            }
            return false;
        });

        const ratio = matched.length / refKeywords.length;
        let suggested = 0;
        if (ratio >= 0.72) suggested = maxB;
        else if (ratio >= 0.45) suggested = Math.round(maxB * 0.75 * 2) / 2;
        else if (ratio >= 0.22) suggested = Math.round(maxB * 0.5 * 2) / 2;
        else if (matched.length >= 1) suggested = Math.min(maxB, Math.max(0.5, Math.round(maxB * 0.25 * 2) / 2));

        // Bulatkan ke integer jika maxBobot <= 5 agar selaras dengan tombol skor cepat
        if (maxB <= 5) suggested = Math.round(suggested);
        suggested = Math.max(0, Math.min(maxB, suggested));

        const topHits = matched.slice(0, 5).join(', ');
        return {
            score: suggested,
            reason: matched.length > 0
                ? `Cocok ${matched.length}/${refKeywords.length} kata kunci rubrik (${topHits}).`
                : 'Belum memuat kata kunci utama dari rubrik kunci.'
        };
    }

    // =========================================================
    // 3. WRAPPER CBT TAHAP 78: KUNCI 1X KIRIM, DURASI,
    //    URAIAN PENDING & NOTIFIKASI PORTAL SISWA
    // =========================================================
    function installCbtAndStudentUpgrades() {
        if (state.cbtWrapped) return;
        if (typeof window.renderHalamanTesSiswaBank !== 'function') return;

        // A. Bungkus submit CBT agar Uraian TIDAK diisi 0 & catat durasi pengerjaan
        window.bk78SubmitStudentCbt = function (testId) {
            const cbt = window._bk78State?.cbtSession;
            if (!cbt || !confirm('Yakin ingin mengumpulkan semua jawaban sekarang? Setelah dikumpulkan, jawaban tidak dapat diubah lagi.')) return;

            const tests = getAllTests();
            const tIdx = tests.findIndex(t => t.id === testId);
            if (tIdx === -1) return;
            const test = tests[tIdx];

            let objSkor = 0;
            let objMaxSkor = 0;
            let maxSkor = 0;
            let essayPendingCount = 0;
            const perPaketQScore = {};
            const essayQIds = [];

            (cbt.variantQuestions || []).forEach(q => {
                const bobot = Number(q.bobot) || 1;
                maxSkor += bobot;
                const ans = cbt.answers[q.id];
                const tipe = String(q.tipe || 'PG').toUpperCase();

                if (tipe === 'UR') {
                    essayPendingCount++;
                    if (q.paketQuestionId) essayQIds.push(q.paketQuestionId);
                    return; // JANGAN isi 0 sebelum guru menilai!
                }

                objMaxSkor += bobot;
                let earned = 0;
                if (tipe === 'PG') {
                    earned = String(ans || '').toUpperCase() === String(q.kunci || '').toUpperCase() ? bobot : 0;
                } else if (tipe === 'PGK') {
                    const ansArr = Array.isArray(ans) ? [...ans].sort() : [];
                    const keyArr = Array.isArray(q.kunciMulti)
                        ? [...q.kunciMulti].sort()
                        : String(q.kunci || '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean).sort();
                    earned = (ansArr.length > 0 && ansArr.join(',') === keyArr.join(',')) ? bobot : 0;
                } else if (tipe === 'BS') {
                    earned = String(ans || '').toLowerCase() === String(q.kunci || '').toLowerCase() ? bobot : 0;
                } else if (tipe === 'IS') {
                    const aClean = String(ans || '').trim().toLowerCase();
                    const kClean = String(q.kunci || '').trim().toLowerCase();
                    earned = (aClean && kClean && aClean === kClean) ? bobot : 0;
                }

                objSkor += earned;
                if (q.paketQuestionId) {
                    perPaketQScore[q.paketQuestionId] = earned;
                }
            });

            const nowIso = new Date().toISOString();
            const startMs = cbt.startedAt ? new Date(cbt.startedAt).getTime() : Date.now();
            const durationSec = Math.max(1, Math.round((Date.now() - startMs) / 1000));
            const nilaiObjektif = objMaxSkor > 0 ? Math.round((objSkor * 100) / objMaxSkor) : 0;
            const nilaiFinalSementara = maxSkor > 0 ? Math.round((objSkor * 100) / maxSkor) : 0;

            if (!test.submissions) test.submissions = {};
            test.submissions[cbt.studentId] = {
                studentId: cbt.studentId,
                studentName: cbt.studentName,
                answers: cbt.answers,
                objSkor,
                objMaxSkor,
                essayScores: {},
                essayPendingCount,
                isFinal: essayPendingCount === 0,
                totalSkor: objSkor,
                maxSkor,
                nilai: essayPendingCount === 0 ? nilaiFinalSementara : nilaiObjektif,
                startedAt: cbt.startedAt || nowIso,
                submittedAt: nowIso,
                durationSec
            };

            // Konsumsi izin ulang bila sebelumnya dibuka oleh guru
            if (test.retakeAllowed && test.retakeAllowed[cbt.studentId]) {
                delete test.retakeAllowed[cbt.studentId];
            }
            test.updatedAt = nowIso;
            saveAllTests(tests);

            // Sinkron skor objektif per nomor ke Meja Analisis Nilai (Tahap 73) tanpa mengisi 0 pada Uraian
            const c = core();
            if (c && test.paketId) {
                const pakets = c.getClassPackages(test.classId);
                const pIdx = pakets.findIndex(p => p.id === test.paketId);
                if (pIdx !== -1) {
                    if (!pakets[pIdx].scores) pakets[pIdx].scores = {};
                    const existingStuScores = { ...(pakets[pIdx].scores[cbt.studentId] || {}), ...perPaketQScore };
                    essayQIds.forEach(eqId => { delete existingStuScores[eqId]; });
                    pakets[pIdx].scores[cbt.studentId] = existingStuScores;
                    pakets[pIdx].updatedAt = nowIso;
                    c.saveClassPackages(test.classId, pakets);
                }
            }

            cbt.finished = true;
            cbt.result = {
                totalSkor: objSkor,
                maxSkor: essayPendingCount > 0 ? objMaxSkor : maxSkor,
                nilai: essayPendingCount === 0 ? nilaiFinalSementara : nilaiObjektif,
                hasUraian: essayPendingCount > 0,
                essayPendingCount,
                durationSec
            };
            window.renderHalamanTesSiswaBank(testId);
        };

        // B. Bungkus halaman Tes Siswa untuk menegakkan Kunci 1x Kirim (Anti-Ulang Sembarangan)
        const origRenderTes = window.renderHalamanTesSiswaBank;
        window.renderHalamanTesSiswaBank = function (testId) {
            const cleanId = decodeURIComponent(String(testId || ''));
            const test = getAllTests().find(t => t.id === cleanId);
            const st = window._bk78State;
            const stuSess = typeof window.bk78GetStudentSessionSafe === 'function' ? window.bk78GetStudentSessionSafe() : null;

            if (test && stuSess && (!st?.cbtSession || st.cbtSession.testId !== test.id)) {
                const c = core();
                const students = c ? c.getStudentsForClass(test.classId) : [];
                const sName = String(stuSess.nama || stuSess.name || '').toLowerCase().trim();
                const matched = students.find(sw =>
                    sw.id === String(stuSess.siswaId || stuSess.userId || stuSess.id || '') ||
                    sw.nama.toLowerCase().trim() === sName
                );
                const sid = matched?.id || String(stuSess.siswaId || stuSess.userId || stuSess.id || '');
                const prevSub = sid ? test.submissions?.[sid] : null;
                const allowedRetake = Boolean(sid && test.retakeAllowed?.[sid]);

                if (prevSub && !allowedRetake) {
                    const appEl = document.getElementById('app');
                    if (appEl) {
                        const isFinal = prevSub.isFinal !== false && !(prevSub.essayPendingCount > 0);
                        appEl.innerHTML = `
                            <div class="ks-setor-shell">
                                <div class="ks-setor-wrap" style="max-width:560px; padding-top:28px;">
                                    <section class="ks-pf-card" style="text-align:center; padding:30px 24px;">
                                        <div style="font-size:2.6rem; margin-bottom:8px;">🔒</div>
                                        <span class="an73-badge ${isFinal ? 'an73-badge-fmt' : 'an73-badge-sum'}">
                                            ${isFinal ? '✅ Sudah Dinilai Final' : '⏳ Menunggu Koreksi Uraian Guru'}
                                        </span>
                                        <h2 style="margin:10px 0 4px;">${esc(test.judul)}</h2>
                                        <p style="color:#475569; font-size:0.86rem; margin:0 0 16px;">
                                            Anda sudah mengumpulkan jawaban pada <strong>${formatClock(prevSub.submittedAt)}</strong>
                                            ${prevSub.durationSec ? ` (Durasi: ${formatDuration(prevSub.durationSec)})` : ''}.
                                        </p>
                                        ${test.showScoreToStudent ? `
                                            <div class="an73-stats-bar" style="grid-template-columns:repeat(2,1fr); margin-bottom:16px;">
                                                <div class="an73-stat-tile is-ok">
                                                    <span>${isFinal ? 'Total Skor' : 'Skor Objektif Sementara'}</span>
                                                    <strong>${prevSub.totalSkor ?? prevSub.objSkor ?? 0} / ${isFinal ? prevSub.maxSkor : (prevSub.objMaxSkor || prevSub.maxSkor)}</strong>
                                                </div>
                                                <div class="an73-stat-tile">
                                                    <span>${isFinal ? 'Nilai Akhir' : 'Nilai Objektif'}</span>
                                                    <strong>${prevSub.nilai ?? 0}</strong>
                                                </div>
                                            </div>
                                        ` : ''}
                                        <div class="ks-kur44-clean-banner" style="margin-bottom:16px; text-align:left;">
                                            Pengerjaan dibatasi <strong>1 kali kirim</strong>. Jika perlu mengulang (misal remedial atau kendala sinyal), silakan minta guru membuka akses ulang dari Meja Analisis Nilai.
                                        </div>
                                        <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/siswa/dashboard'">
                                            ← Kembali ke Portal Siswa
                                        </button>
                                    </section>
                                </div>
                            </div>
                        `;
                        return true;
                    }
                }
            }

            return origRenderTes.apply(this, arguments);
        };

        // Juga cek kunci 1x kirim saat siswa memilih nama di mode tautan langsung WA
        const origStartCbt = window.bk78StartStudentCbt;
        if (typeof origStartCbt === 'function') {
            window.bk78StartStudentCbt = function (event, testId) {
                const sid = document.getElementById('bk78-cbt-sid')?.value || '';
                const test = getAllTests().find(t => t.id === testId);
                if (test && sid && test.submissions?.[sid] && !test.retakeAllowed?.[sid]) {
                    event.preventDefault();
                    if (typeof showToast === 'function') {
                        showToast('🔒 Nama Anda sudah mengumpulkan tes ini. Hubungi guru jika perlu izin ulang.', 'warning');
                    } else {
                        alert('Nama Anda sudah mengumpulkan tes ini. Hubungi guru jika perlu izin ulang.');
                    }
                    return;
                }
                return origStartCbt.apply(this, arguments);
            };
        }

        // C. Upgrade Widget Portal Siswa menjadi Panel Notifikasi + Tab Aktif & Riwayat
        window.bk78InjectStudentActiveTestsWidget = function () {
            renderStudentNotificationPanel();
        };

        state.cbtWrapped = true;
    }

    // =========================================================
    // 4. PANEL NOTIFIKASI & RIWAYAT TES DI PORTAL SISWA
    // =========================================================
    function renderStudentNotificationPanel() {
        try {
            const path = getHashPath().toLowerCase();
            if (!path.startsWith('/siswa') || path.startsWith('/siswa/tes-bank')) return;
            const stuSess = typeof window.bk78GetStudentSessionSafe === 'function' ? window.bk78GetStudentSessionSafe() : null;
            if (!stuSess) return;

            const oldWidget = document.getElementById('siswa-bk78-tests-widget');
            if (oldWidget) oldWidget.remove();

            const target = document.querySelector('#app main') || document.querySelector('#app .container') || document.getElementById('app');
            if (!target) return;

            const c = core();
            const allClassTests = getAllTests().filter(t => !stuSess.classId || t.classId === stuSess.classId);
            if (allClassTests.length === 0) return;

            // Cocokkan ID siswa di kelas
            const students = c && stuSess.classId ? c.getStudentsForClass(stuSess.classId) : [];
            const sName = String(stuSess.nama || stuSess.name || '').toLowerCase().trim();
            const matched = students.find(sw =>
                sw.id === String(stuSess.siswaId || stuSess.userId || stuSess.id || '') ||
                sw.nama.toLowerCase().trim() === sName
            );
            const sid = matched?.id || String(stuSess.siswaId || stuSess.userId || stuSess.id || '');

            const today = todayISO();
            const pendingTests = [];
            const finishedTests = [];

            allClassTests.forEach(t => {
                const sub = sid ? t.submissions?.[sid] : null;
                const retakeOpen = Boolean(sid && t.retakeAllowed?.[sid]);
                if (t.active && (!sub || retakeOpen)) {
                    pendingTests.push({ test: t, retakeOpen, prevSub: sub });
                } else if (sub) {
                    finishedTests.push({ test: t, sub });
                }
            });

            if (pendingTests.length === 0 && finishedTests.length === 0) return;

            const todayPendingCount = pendingTests.filter(x => x.test.tanggal === today).length;
            const activeTab = (state.siswaWidgetTab === 'selesai' && finishedTests.length > 0) || pendingTests.length === 0
                ? 'selesai'
                : 'aktif';

            let box = document.getElementById('siswa-al82-notif-panel');
            if (!box) {
                box = document.createElement('section');
                box.id = 'siswa-al82-notif-panel';
                box.className = 'al82-siswa-panel no-print';
                const topHeader = target.id === 'app' ? target.querySelector(':scope > header, :scope > .navbar, :scope > .topbar') : null;
                if (topHeader) topHeader.insertAdjacentElement('afterend', box);
                else target.prepend(box);
            }

            const renderListHTML = activeTab === 'aktif'
                ? pendingTests.map(({ test: t, retakeOpen }) => {
                    const topics = extractUniqueTopics(t.questions);
                    const isToday = t.tanggal === today;
                    const mix = summarizeQuestionMix(t.questions);
                    return `
                        <article class="al82-siswa-card ${isToday ? 'is-today' : ''}">
                            <div style="display:flex; justify-content:space-between; gap:6px; align-items:center; flex-wrap:wrap;">
                                <span class="an73-badge an73-badge-fmt">${esc((t.jenis || 'tes').toUpperCase())} • ${esc(t.mapel)}</span>
                                ${retakeOpen
                                    ? `<span class="al82-pill-unlock">🔓 Izin Ulang Aktif</span>`
                                    : (isToday ? `<span class="al82-pill-today">🔔 Hari Ini</span>` : `<span class="ks-group-chip">📅 ${esc(formatTanggalId(t.tanggal))}</span>`)}
                            </div>
                            <strong class="al82-siswa-title">${esc(t.judul)}</strong>
                            <div class="siswa-cell-sub">
                                ${esc(mix || `${(t.questions || []).length} Soal`)} • ⏱️ ${t.durasiMenit} menit
                            </div>
                            ${topics.length > 0 ? `
                                <div class="al82-topic-chips">
                                    ${topics.slice(0, 3).map(tp => `<span>${esc(tp)}</span>`).join('')}
                                    ${topics.length > 3 ? `<span>+${topics.length - 3} topik</span>` : ''}
                                </div>
                            ` : ''}
                            <button type="button" class="ks-btn-primary" style="width:100%; margin-top:auto;"
                                onclick="window.location.hash='#/siswa/tes-bank/${encodeURIComponent(t.id)}'">
                                ${retakeOpen ? '🔄 Kerjakan Ulang Sekarang' : '▶️ Kerjakan Tes Sekarang'}
                            </button>
                        </article>
                    `;
                }).join('')
                : finishedTests.map(({ test: t, sub }) => {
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
                                <span>${testScoreLabel(t, sub, isFinal)}</span>
                                <span style="font-size:0.72rem; color:#64748b;">🔒 Terkunci</span>
                            </div>
                        </article>
                    `;
                }).join('');

            box.innerHTML = `
                ${pendingTests.length > 0 ? `
                    <div class="al82-notif-banner">
                        <div class="al82-notif-bell">🔔</div>
                        <div style="flex:1; min-width:200px;">
                            <strong>Ada ${pendingTests.length} Tes Online Aktif untuk Kelas Anda${todayPendingCount > 0 ? ` (${todayPendingCount} Baru Hari Ini)` : ''}!</strong>
                            <span>Klik tombol <em>Kerjakan Tes Sekarang</em> pada kartu di bawah untuk langsung masuk ke halaman soal.</span>
                        </div>
                    </div>
                ` : ''}

                <div class="al82-siswa-head">
                    <div class="al82-siswa-tabs">
                        <button type="button" class="al82-stab ${activeTab === 'aktif' ? 'active' : ''}"
                            onclick="window.al82SetSiswaTab('aktif')">
                            📝 Perlu Dikerjakan <em>${pendingTests.length}</em>
                        </button>
                        <button type="button" class="al82-stab ${activeTab === 'selesai' ? 'active' : ''}"
                            onclick="window.al82SetSiswaTab('selesai')">
                            ✅ Riwayat Selesai <em>${finishedTests.length}</em>
                        </button>
                    </div>
                </div>

                <div class="al82-siswa-grid">
                    ${renderListHTML}
                </div>
            `;
        } catch (e) {
            console.error('[Tahap 82 - Siswa Panel]', e);
        }
    }

    function testScoreLabel(test, sub, isFinal) {
        if (!test.showScoreToStudent) return '✓ Jawaban tersimpan di sistem guru';
        return isFinal
            ? `Nilai Akhir: <strong>${sub.nilai ?? 0}</strong> (${sub.totalSkor ?? 0}/${sub.maxSkor ?? 0})`
            : `Objektif Sementara: <strong>${sub.nilai ?? 0}</strong> (Uraian diproses guru)`;
    }

    window.al82SetSiswaTab = function (tab) {
        state.siswaWidgetTab = tab;
        renderStudentNotificationPanel();
    };

    // =========================================================
    // 5. HUB ANALISIS SOAL LIVE DI #/guru/analisis-nilai
    // =========================================================
    function injectAnalisisLiveHub() {
        const path = getHashPath().toLowerCase();
        if (!path.startsWith('/guru/analisis-nilai')) {
            stopLiveTimer();
            state.lastHubSig = '';
            return;
        }

        const ctx = resolveAnalisisContext();
        if (!ctx) return;

        const target =
            document.querySelector('#app main.ks-setor-wrap') ||
            document.querySelector('#app .ks-setor-wrap') ||
            document.querySelector('#app main');
        if (!target) return;

        const { activePaket, linkedTest, students, pakets, activeClass, isReadOnly } = ctx;
        const pendingInfo = getPendingEssayInfo(activePaket, linkedTest, students);
        const subsCount = linkedTest ? Object.keys(linkedTest.submissions || {}).length : 0;

        // Signature ringan agar MutationObserver tidak memicu render berulang tanpa perubahan
        const sig = [
            ctx.classId,
            activePaket?.id || 'none',
            activePaket?.updatedAt || '',
            activePaket?.tanggal || '',
            linkedTest?.updatedAt || '',
            subsCount,
            pendingInfo.totalPendingCells,
            state.activeTab,
            state.datePreset,
            state.customDate,
            state.liveAuto ? '1' : '0',
            state.selectedEssayQId,
            pakets.length
        ].join('|');

        let hub = document.getElementById('al82-command-hub');
        if (hub && state.lastHubSig === sig) return;
        state.lastHubSig = sig;

        if (!hub) {
            hub = document.createElement('section');
            hub.id = 'al82-command-hub';
            hub.className = 'ks-pf-card al82-hub no-print';
            target.prepend(hub);
        }

        const mixText = activePaket ? summarizeQuestionMix(activePaket.questions) : '';
        const topicCount = activePaket ? extractUniqueTopics(activePaket.questions, activePaket.kisiKisi).length : 0;

        hub.innerHTML = `
            <div class="al82-hub-top">
                <div>
                    <div class="ks-pf-title-row">
                        <h3 style="margin:0;">📡 Pusat Pantau Live, Multi-Topik & Riwayat Tanggal</h3>
                        ${activePaket ? `
                            <span class="ks-group-chip">📅 ${esc(formatTanggalId(activePaket.tanggal))}</span>
                            ${mixText ? `<span class="ks-active-pill">${esc(mixText)}</span>` : ''}
                        ` : ''}
                    </div>
                    <p style="margin:3px 0 0; font-size:0.79rem; color:#64748b;">
                        ${activePaket
                            ? `Paket Aktif: <strong>${esc(activePaket.judul)}</strong> (${esc(activePaket.mapel)} • ${esc(activeClass.namaKelas)})`
                            : `Belum ada paket asesmen di ${esc(activeClass.namaKelas)}. Terbitkan tes dari Gudang Bank Soal atau buat paket baru di bawah.`}
                    </p>
                </div>

                <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                    ${activePaket && !isReadOnly ? `
                        <label class="al82-date-inline" title="Ubah tanggal pelaksanaan tes ini">
                            <span>📅 Tanggal Tes:</span>
                            <input type="date" value="${esc(activePaket.tanggal || todayISO())}"
                                onchange="window.al82UpdatePaketTanggal('${esc(ctx.classId)}', '${esc(activePaket.id)}', this.value)">
                        </label>
                    ` : ''}
                    ${linkedTest ? `
                        <button type="button" class="btn-sm ${state.liveAuto ? 'btn-soft-success' : 'btn-soft-neutral'}"
                            onclick="window.al82ToggleLiveAuto()">
                            ${state.liveAuto ? '🟢 Pantau Live: AKTIF (20 dtk)' : '⚪ Pantau Live: OFF'}
                        </button>
                        <button type="button" class="btn-sm btn-soft-primary" onclick="window.al82ManualPullLive()">
                            ↻ Cek Masuk
                        </button>
                    ` : ''}
                </div>
            </div>

            <!-- TAB NAVIGASI HUB TAHAP 82 -->
            <nav class="al82-tabs" role="tablist">
                <button type="button" class="al82-tab ${state.activeTab === 'live' ? 'active' : ''}"
                    onclick="window.al82SwitchTab('live')">
                    🟢 Pantau Siswa Live
                    ${linkedTest ? `<em>${subsCount}/${students.length}</em>` : ''}
                </button>
                <button type="button" class="al82-tab ${state.activeTab === 'uraian' ? 'active' : ''} ${pendingInfo.totalPendingCells > 0 ? 'has-alert' : ''}"
                    onclick="window.al82SwitchTab('uraian')">
                    ✍️ Koreksi Uraian
                    ${pendingInfo.totalPendingCells > 0 ? `<em class="is-warn">${pendingInfo.pendingStudents} siswa</em>` : (pendingInfo.essayQuestions.length > 0 ? `<em>Selesai</em>` : '')}
                </button>
                <button type="button" class="al82-tab ${state.activeTab === 'topik' ? 'active' : ''}"
                    onclick="window.al82SwitchTab('topik')">
                    🎯 Penguasaan Multi-Topik
                    ${topicCount > 0 ? `<em>${topicCount}</em>` : ''}
                </button>
                <button type="button" class="al82-tab ${state.activeTab === 'riwayat' ? 'active' : ''}"
                    onclick="window.al82SwitchTab('riwayat')">
                    📅 Riwayat per Tanggal
                    <em>${pakets.length}</em>
                </button>
            </nav>

            <div class="al82-tab-body">
                ${state.activeTab === 'live' ? buildTabLiveHTML(ctx, pendingInfo) : ''}
                ${state.activeTab === 'uraian' ? buildTabUraianHTML(ctx, pendingInfo) : ''}
                ${state.activeTab === 'topik' ? buildTabTopikHTML(ctx) : ''}
                ${state.activeTab === 'riwayat' ? buildTabRiwayatHTML(ctx) : ''}
            </div>
        `;
    }

    // --- TAB 1: PANTAU LIVE & KONTROL 1X KIRIM / IZIN ULANG ---
    function buildTabLiveHTML(ctx, pendingInfo) {
        const { activePaket, linkedTest, students, isReadOnly } = ctx;
        if (!activePaket) {
            return `<div class="ks-pf-empty-box">Pilih atau buat paket asesmen terlebih dahulu.</div>`;
        }
        if (!linkedTest) {
            return `
                <div class="al82-empty-hint">
                    <div>
                        <strong>Paket ini belum terhubung ke Tes Online Siswa (CBT).</strong>
                        <p>Untuk mengisi Analisis Soal otomatis saat siswa mengerjakan secara online & menerima notifikasi di Portal Siswa, rakit lalu terbitkan soal lewat <strong>Gudang Bank Soal</strong>.</p>
                    </div>
                    <button type="button" class="ks-btn-primary" onclick="navigateTo('/guru/bank-soal')">
                        📦 Buka Gudang Bank Soal
                    </button>
                </div>
            `;
        }

        const subs = linkedTest.submissions || {};
        const retakes = linkedTest.retakeAllowed || {};
        const essayQs = pendingInfo.essayQuestions || [];

        let cntFinal = 0;
        let cntWait = 0;
        let cntNotYet = 0;

        const rows = students.map((sw, idx) => {
            const sub = subs[sw.id];
            const retakeOpen = Boolean(retakes[sw.id]);
            const sScores = activePaket.scores?.[sw.id] || {};
            let stuPending = 0;
            if (sub && essayQs.length > 0) {
                essayQs.forEach(eq => {
                    const v = sScores[eq.id];
                    if (v === undefined || v === null || v === '') stuPending++;
                });
            }

            let statusTag = 'belum';
            if (!sub) {
                cntNotYet++;
            } else if (stuPending > 0) {
                statusTag = 'wait';
                cntWait++;
            } else {
                statusTag = 'final';
                cntFinal++;
            }

            // Hitung skor terkini dari matriks Analisis Nilai
            let curSkor = 0;
            let curMax = 0;
            (activePaket.questions || []).forEach(q => {
                const v = sScores[q.id];
                const b = Number(q.bobot) || 1;
                if (statusTag === 'wait' && String(q.tipe).toUpperCase() === 'UR' && (v === undefined || v === null || v === '')) {
                    return; // jangan masukkan bobot uraian yg belum dinilai ke pembagi nilai sementara
                }
                curMax += b;
                if (v !== undefined && v !== null && v !== '') curSkor += Number(v) || 0;
            });
            const curNilai = curMax > 0 ? Math.round((curSkor * 100) / curMax) : 0;

            return { idx: idx + 1, sw, sub, statusTag, stuPending, retakeOpen, curSkor, curMax, curNilai };
        });

        const baseHref = window.location.origin + window.location.pathname;
        const shareUrl = `${baseHref}#/siswa/tes-bank/${encodeURIComponent(linkedTest.id)}`;

        return `
            <div class="al82-live-summary">
                <div class="al82-kpi is-green"><span>🟢 Selesai & Final</span><strong>${cntFinal}</strong></div>
                <div class="al82-kpi is-amber"><span>🟡 Cek Uraian</span><strong>${cntWait}</strong></div>
                <div class="al82-kpi is-slate"><span>⚪ Belum Mengumpulkan</span><strong>${cntNotYet}</strong></div>
                <div class="al82-kpi-actions">
                    <button type="button" class="btn-sm btn-soft-primary" onclick="window.bk78CopyTestLink && window.bk78CopyTestLink('${esc(shareUrl)}')">
                        🔗 Salin Link Tes
                    </button>
                    ${cntWait > 0 ? `
                        <button type="button" class="ks-btn-primary" style="padding:6px 12px; font-size:0.77rem;"
                            onclick="window.al82SwitchTab('uraian')">
                            ✍️ Koreksi ${cntWait} Uraian Sekarang
                        </button>
                    ` : ''}
                    ${state.lastLiveRefreshAt ? `<small style="color:#64748b;">Diperbarui: ${esc(state.lastLiveRefreshAt)}</small>` : ''}
                </div>
            </div>

            <div class="al82-table-scroll">
                <table class="data-table al82-mini-table">
                    <thead>
                        <tr>
                            <th style="width:36px;" class="col-center">No</th>
                            <th>Nama Siswa</th>
                            <th>Status Pengerjaan</th>
                            <th class="col-center">Selesai & Durasi</th>
                            <th class="col-center">Nilai</th>
                            ${!isReadOnly ? `<th class="col-center" style="width:140px;">Akses Ulang</th>` : ''}
                        </tr>
                    </thead>
                    <tbody>
                        ${rows.map(r => `
                            <tr>
                                <td class="col-center">${r.idx}</td>
                                <td><strong>${esc(r.sw.nama)}</strong></td>
                                <td>
                                    ${r.statusTag === 'final'
                                        ? `<span class="al82-pill-final">🟢 Selesai & Final</span>`
                                        : (r.statusTag === 'wait'
                                            ? `<span class="al82-pill-wait">🟡 Sementara (${r.stuPending} uraian belum dinilai)</span>`
                                            : `<span class="ks-group-chip">⚪ Belum mengumpulkan</span>`)}
                                    ${r.retakeOpen ? `<span class="al82-pill-unlock" style="margin-left:4px;">🔓 Izin Ulang</span>` : ''}
                                </td>
                                <td class="col-center">
                                    ${r.sub ? `${formatClock(r.sub.submittedAt)} • <small>${formatDuration(r.sub.durationSec)}</small>` : '-'}
                                </td>
                                <td class="col-center">
                                    ${r.sub ? `<strong>${r.curNilai}</strong> <small style="color:#64748b;">(${r.curSkor}/${r.curMax})</small>` : '-'}
                                </td>
                                ${!isReadOnly ? `
                                    <td class="col-center">
                                        ${r.sub ? `
                                            <button type="button" class="btn-sm ${r.retakeOpen ? 'btn-soft-neutral' : 'btn-soft-primary'}"
                                                onclick="window.al82ToggleRetake('${esc(linkedTest.id)}', '${esc(r.sw.id)}')">
                                                ${r.retakeOpen ? '🔒 Kunci Lagi' : '🔓 Izinkan Ulang'}
                                            </button>
                                        ` : `<small style="color:#94a3b8;">Menunggu</small>`}
                                    </td>
                                ` : ''}
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // --- TAB 2: KOREKSI URAIAN HORIZONTAL PER NOMOR + DETEKSI KEMIRIPAN + SARAN RUBRIK ---
    function buildTabUraianHTML(ctx, pendingInfo) {
        const { activePaket, linkedTest, students, isReadOnly } = ctx;
        const essayQs = pendingInfo.essayQuestions || [];

        if (!activePaket || essayQs.length === 0) {
            return `<div class="ks-pf-empty-box">Paket asesmen aktif tidak memiliki soal tipe <strong>Uraian (UR)</strong>. Semua soal objektif dikoreksi otomatis.</div>`;
        }
        if (!linkedTest) {
            return `<div class="ks-pf-empty-box">Koreksi jawaban ketikan siswa hanya tersedia untuk paket yang diterbitkan sebagai Tes Online (CBT) dari Gudang Bank Soal.</div>`;
        }

        if (!state.selectedEssayQId || !essayQs.some(q => q.id === state.selectedEssayQId)) {
            state.selectedEssayQId = essayQs[0].id;
        }
        const curPaketQ = essayQs.find(q => q.id === state.selectedEssayQId) || essayQs[0];
        const testQ = (linkedTest.questions || []).find(tq => tq.paketQuestionId === curPaketQ.id || Number(tq.nomor) === Number(curPaketQ.no)) || {};
        const maxBobot = Number(curPaketQ.bobot) || Number(testQ.bobot) || 3;
        const subs = linkedTest.submissions || {};

        // Kumpulkan seluruh jawaban siswa untuk soal uraian aktif
        const submittedRows = [];
        students.forEach(sw => {
            const sub = subs[sw.id];
            if (!sub) return;
            const ansText = String(sub.answers?.[testQ.id] ?? '').trim();
            const curScoreRaw = activePaket.scores?.[sw.id]?.[curPaketQ.id];
            const isGraded = curScoreRaw !== undefined && curScoreRaw !== null && curScoreRaw !== '';
            submittedRows.push({
                studentId: sw.id,
                studentName: sw.nama,
                answerText: ansText,
                score: isGraded ? Number(curScoreRaw) : null,
                isGraded
            });
        });

        const simMap = findSimilarEssayMatches(submittedRows);
        const quickSteps = maxBobot <= 6 && Number.isInteger(maxBobot)
            ? Array.from({ length: maxBobot + 1 }, (_, i) => i)
            : [0, Math.round(maxBobot * 0.25), Math.round(maxBobot * 0.5), Math.round(maxBobot * 0.75), maxBobot];

        return `
            <div class="al82-essay-qtabs">
                ${essayQs.map(eq => {
                    let ungradedCnt = 0;
                    students.forEach(sw => {
                        if (!subs[sw.id]) return;
                        const v = activePaket.scores?.[sw.id]?.[eq.id];
                        if (v === undefined || v === null || v === '') ungradedCnt++;
                    });
                    return `
                        <button type="button" class="al82-eq-btn ${eq.id === curPaketQ.id ? 'active' : ''}"
                            onclick="window.al82SelectEssayQ('${esc(eq.id)}')">
                            <span>Uraian #${eq.no}</span>
                            <small>Bbt ${eq.bobot || 3}</small>
                            ${ungradedCnt > 0 ? `<em class="al82-eq-pend">${ungradedCnt}</em>` : `<em class="al82-eq-ok">✓</em>`}
                        </button>
                    `;
                }).join('')}
            </div>

            <div class="al82-essay-prompt-box">
                <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:5px;">
                    <strong>Soal No. ${curPaketQ.no} — Topik: ${esc(resolveQuestionTopic(activePaket, curPaketQ, linkedTest))}</strong>
                    <span class="ks-group-chip">Skor Maksimal: <strong>${maxBobot}</strong></span>
                </div>
                <div style="font-size:0.88rem; color:#0f172a; margin-bottom:6px;">
                    ${esc(testQ.pertanyaan || '(Pertanyaan tidak tersimpan)')}
                </div>
                <div class="al82-rubric-line">
                    🔑 <strong>Kunci / Rubrik Guru:</strong> ${esc(testQ.kunci || '(Belum diisi)')}
                    ${testQ.pembahasan ? `<div style="margin-top:3px; color:#475569;">💡 ${esc(testQ.pembahasan)}</div>` : ''}
                </div>
            </div>

            ${submittedRows.length === 0 ? `
                <div class="ks-pf-empty-box" style="margin-top:10px;">Belum ada siswa yang mengumpulkan jawaban untuk tes ini.</div>
            ` : `
                <div class="al82-essay-list">
                    ${submittedRows.map(r => {
                        const sim = simMap.get(r.studentId);
                        const sug = suggestEssayScoreFromRubric(r.answerText, testQ.kunci, testQ.pembahasan, maxBobot);
                        return `
                            <article class="al82-essay-card ${r.isGraded ? 'is-graded' : 'is-pending'}">
                                <div class="al82-essay-card-head">
                                    <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
                                        <strong>${esc(r.studentName)}</strong>
                                        ${r.isGraded
                                            ? `<span class="al82-pill-final">✓ Skor: ${r.score} / ${maxBobot}</span>`
                                            : `<span class="al82-pill-wait">⏳ Belum dinilai</span>`}
                                        ${sim ? `<span class="al82-pill-sim" title="Kemiripan kalimat tinggi — periksa indikasi menyalin">⚠️ Mirip ${sim.pct}% dengan ${esc(sim.name)}</span>` : ''}
                                    </div>
                                    ${!isReadOnly ? `
                                        <button type="button" class="btn-sm btn-soft-primary" title="${esc(sug.reason)}"
                                            onclick="window.al82ApplyRubricSuggestion('${esc(linkedTest.id)}', '${esc(ctx.classId)}', '${esc(activePaket.id)}', '${esc(r.studentId)}', '${esc(curPaketQ.id)}', ${sug.score}, '${esc(sug.reason)}')">
                                            ✨ Saran Rubrik: ${sug.score}/${maxBobot}
                                        </button>
                                    ` : ''}
                                </div>

                                <div class="al82-student-ans">
                                    ${r.answerText ? esc(r.answerText) : '<em style="color:#94a3b8;">(Siswa tidak mengisi jawaban)</em>'}
                                </div>

                                ${!isReadOnly ? `
                                    <div class="al82-quick-score-bar">
                                        <span class="siswa-cell-sub">Pilih Skor Cepat:</span>
                                        <div class="al82-score-btns">
                                            ${quickSteps.map(val => `
                                                <button type="button" class="al82-sc-btn ${r.isGraded && Number(r.score) === val ? 'active' : ''}"
                                                    onclick="window.al82SetEssayScore('${esc(linkedTest.id)}', '${esc(ctx.classId)}', '${esc(activePaket.id)}', '${esc(r.studentId)}', '${esc(curPaketQ.id)}', ${val})">
                                                    ${val}
                                                </button>
                                            `).join('')}
                                            <input type="number" step="0.5" min="0" max="${maxBobot}"
                                                class="form-control al82-sc-inp"
                                                value="${r.isGraded ? r.score : ''}"
                                                placeholder="Lain"
                                                onchange="window.al82SetEssayScore('${esc(linkedTest.id)}', '${esc(ctx.classId)}', '${esc(activePaket.id)}', '${esc(r.studentId)}', '${esc(curPaketQ.id)}', this.value)">
                                        </div>
                                    </div>
                                ` : ''}
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        `;
    }

    // --- TAB 3: PENGELOMPOKAN JENIS SOAL & PENGUASAAN MULTI-TOPIK ---
    function buildTabTopikHTML(ctx) {
        const { activePaket, linkedTest, students } = ctx;
        if (!activePaket || !(activePaket.questions || []).length) {
            return `<div class="ks-pf-empty-box">Belum ada butir soal pada paket aktif.</div>`;
        }

        const qs = activePaket.questions;
        const scores = activePaket.scores || {};

        // 1. Pita Pengelompokan Jenis Soal (misal PG #1-10 Auto-Koreksi | UR #11-15 Koreksi Guru)
        const byType = new Map();
        qs.forEach(q => {
            const t = String(q.tipe || 'PG').toUpperCase();
            if (!byType.has(t)) byType.set(t, []);
            byType.get(t).push(q.no);
        });

        // 2. Pengelompokan Lintas Topik / Bab dari Bank Soal
        const topicMap = new Map();
        qs.forEach(q => {
            const topic = resolveQuestionTopic(activePaket, q, linkedTest);
            if (!topicMap.has(topic)) {
                topicMap.set(topic, { topic, nos: [], earnedSum: 0, maxSum: 0, gradedCount: 0 });
            }
            const bucket = topicMap.get(topic);
            bucket.nos.push(`#${q.no}`);
            const b = Number(q.bobot) || 1;
            students.forEach(sw => {
                const v = scores[sw.id]?.[q.id];
                if (v !== undefined && v !== null && v !== '') {
                    bucket.earnedSum += Number(v) || 0;
                    bucket.maxSum += b;
                    bucket.gradedCount++;
                }
            });
        });

        const kktp = Number(activePaket.kktpAmbang) || 75;
        const topicRows = Array.from(topicMap.values()).map(b => {
            const pct = b.maxSum > 0 ? Math.round((b.earnedSum * 100) / b.maxSum) : null;
            let statusCls = 'ks-group-chip';
            let statusTxt = 'Belum ada skor';
            if (pct !== null) {
                if (pct >= kktp) { statusCls = 'al82-pill-final'; statusTxt = '🟢 Tuntas Merata'; }
                else if (pct >= Math.max(55, kktp - 15)) { statusCls = 'al82-pill-wait'; statusTxt = '🟡 Perlu Penguatan'; }
                else { statusCls = 'al82-pill-danger'; statusTxt = '🔴 Prioritas Remedial'; }
            }
            return { ...b, pct, statusCls, statusTxt };
        });

        return `
            <div class="al82-group-strip">
                ${Array.from(byType.entries()).map(([tipe, nos]) => {
                    const isUr = tipe === 'UR';
                    const rangeTxt = nos.length > 1 ? `#${nos[0]}–#${nos[nos.length - 1]}` : `#${nos[0]}`;
                    return `
                        <div class="al82-type-pill ${isUr ? 'is-ur' : 'is-obj'}">
                            <strong>${esc(tipe)} (${nos.length} soal • ${rangeTxt})</strong>
                            <span>${isUr ? '✍️ Koreksi Guru' : '⚡ Auto-Koreksi'}</span>
                        </div>
                    `;
                }).join('')}
            </div>

            <div class="al82-table-scroll" style="margin-top:10px;">
                <table class="data-table al82-mini-table">
                    <thead>
                        <tr>
                            <th>Topik / Bab (Dari Bank Soal)</th>
                            <th>Nomor Soal Terkait</th>
                            <th style="width:190px;">Penguasaan Kelas</th>
                            <th class="col-center" style="width:165px;">Status Tindak Lanjut</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${topicRows.map(r => `
                            <tr>
                                <td><strong>${esc(r.topic)}</strong></td>
                                <td><small style="color:#475569;">${esc(r.nos.join(', '))}</small></td>
                                <td>
                                    ${r.pct !== null ? `
                                        <div style="display:flex; align-items:center; gap:8px;">
                                            <div class="ks-att-pct-track" style="flex:1; height:8px;">
                                                <div class="ks-att-pct-fill" style="width:${r.pct}%; background:${r.pct >= kktp ? '#10b981' : (r.pct >= 55 ? '#f59e0b' : '#ef4444')};"></div>
                                            </div>
                                            <strong style="font-size:0.8rem; min-width:36px;">${r.pct}%</strong>
                                        </div>
                                    ` : `<small style="color:#94a3b8;">Menunggu skor masuk</small>`}
                                </td>
                                <td class="col-center"><span class="${r.statusCls}">${r.statusTxt}</span></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    // --- TAB 4: FILTER TANGGAL & RIWAYAT TES LINTAS HARI ---
    function buildTabRiwayatHTML(ctx) {
        const { pakets, activePaket } = ctx;
        const today = todayISO();
        const nowMs = Date.now();
        const allTests = getAllTests();

        const filtered = pakets.filter(p => {
            const dStr = p.tanggal || '';
            if (state.datePreset === 'today') return dStr === today;
            if (state.datePreset === '7d') {
                if (!dStr) return false;
                const diffDays = (nowMs - new Date(dStr + 'T00:00:00').getTime()) / 86400000;
                return diffDays >= -1 && diffDays <= 7;
            }
            if (state.datePreset === 'month') return dStr.slice(0, 7) === today.slice(0, 7);
            if (state.datePreset === 'custom' && state.customDate) return dStr === state.customDate;
            return true;
        });

        // Kelompokkan kronologis per tanggal (terbaru di atas)
        const sorted = [...filtered].sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
        const grouped = new Map();
        sorted.forEach(p => {
            const key = p.tanggal || 'Tanpa Tanggal';
            if (!grouped.has(key)) grouped.set(key, []);
            grouped.get(key).push(p);
        });

        return `
            <div class="al82-date-filter-bar">
                <div style="display:flex; gap:5px; flex-wrap:wrap;">
                    <button type="button" class="btn-sm ${state.datePreset === 'today' ? 'btn-soft-primary' : 'btn-soft-neutral'}"
                        onclick="window.al82SetDatePreset('today')">Hari Ini</button>
                    <button type="button" class="btn-sm ${state.datePreset === '7d' ? 'btn-soft-primary' : 'btn-soft-neutral'}"
                        onclick="window.al82SetDatePreset('7d')">7 Hari Terakhir</button>
                    <button type="button" class="btn-sm ${state.datePreset === 'month' ? 'btn-soft-primary' : 'btn-soft-neutral'}"
                        onclick="window.al82SetDatePreset('month')">Bulan Ini</button>
                    <button type="button" class="btn-sm ${state.datePreset === 'all' ? 'btn-soft-primary' : 'btn-soft-neutral'}"
                        onclick="window.al82SetDatePreset('all')">Semua Riwayat (${pakets.length})</button>
                </div>
                <label class="al82-date-inline">
                    <span>🔍 Pilih Tanggal:</span>
                    <input type="date" value="${esc(state.customDate)}"
                        onchange="window.al82SetCustomDate(this.value)">
                </label>
            </div>

            ${grouped.size === 0 ? `
                <div class="ks-pf-empty-box" style="margin-top:10px;">Tidak ada riwayat tes pada rentang tanggal yang dipilih.</div>
            ` : `
                <div class="al82-timeline">
                    ${Array.from(grouped.entries()).map(([tgl, list]) => `
                        <div class="al82-day-group">
                            <div class="al82-day-label">
                                📅 ${esc(formatTanggalId(tgl))} ${tgl === today ? '<span class="al82-pill-today">Hari Ini</span>' : ''}
                            </div>
                            <div class="al82-day-cards">
                                ${list.map(p => {
                                    const isCur = activePaket && activePaket.id === p.id;
                                    const tObj = allTests.find(t => t.id === p.linkedCbtTestId || t.paketId === p.id);
                                    const subCnt = tObj ? Object.keys(tObj.submissions || {}).length : Object.keys(p.scores || {}).length;
                                    return `
                                        <button type="button" class="al82-hist-item ${isCur ? 'is-active' : ''}"
                                            onclick="window.al82OpenPaket('${esc(p.id)}')">
                                            <div style="display:flex; justify-content:space-between; gap:6px; align-items:center;">
                                                <strong>${esc(p.judul)}</strong>
                                                <span class="ks-group-chip">${esc(p.mapel)}</span>
                                            </div>
                                            <small>
                                                ${esc(summarizeQuestionMix(p.questions) || `${(p.questions || []).length} soal`)}
                                                • ${tObj ? `🖥️ CBT Online (${subCnt} masuk)` : `📝 Input (${subCnt} siswa)`}
                                            </small>
                                        </button>
                                    `;
                                }).join('')}
                            </div>
                        </div>
                    `).join('')}
                </div>
            `}
        `;
    }

    // =========================================================
    // 6. AKSI INTERAKTIF GURU, PANTAU LIVE & GUARD SINKRON NILAI
    // =========================================================
    function refreshAnalisisAfterMutation() {
        state.lastHubSig = '';
        const ctx = resolveAnalisisContext();
        if (ctx?.activePaket && typeof window.an73HandleRoute === 'function') {
            window.an73HandleRoute(`/guru/analisis-nilai/${encodeURIComponent(ctx.activePaket.id)}`);
        }
        setTimeout(injectAnalisisLiveHub, 60);
    }

    window.al82SwitchTab = function (tab) {
        state.activeTab = tab;
        state.lastHubSig = '';
        injectAnalisisLiveHub();
    };

    window.al82SetDatePreset = function (preset) {
        state.datePreset = preset;
        if (preset !== 'custom') state.customDate = '';
        state.lastHubSig = '';
        injectAnalisisLiveHub();
    };

    window.al82SetCustomDate = function (val) {
        state.customDate = val || '';
        state.datePreset = val ? 'custom' : 'all';
        state.lastHubSig = '';
        injectAnalisisLiveHub();
    };

    window.al82OpenPaket = function (paketId) {
        state.lastHubSig = '';
        const route = `/guru/analisis-nilai/${encodeURIComponent(paketId)}`;
        if (typeof navigateTo === 'function') navigateTo(route);
        else window.location.hash = '#' + route;
    };

    window.al82SelectEssayQ = function (qId) {
        state.selectedEssayQId = qId;
        state.lastHubSig = '';
        injectAnalisisLiveHub();
    };

    window.al82UpdatePaketTanggal = function (classId, paketId, newDate) {
        if (!newDate) return;
        const c = core();
        if (!c) return;
        const pakets = c.getClassPackages(classId);
        const p = pakets.find(x => x.id === paketId);
        if (!p) return;

        p.tanggal = newDate;
        p.updatedAt = new Date().toISOString();
        c.saveClassPackages(classId, pakets);

        const tests = getAllTests();
        const t = tests.find(x => x.id === p.linkedCbtTestId || x.paketId === p.id);
        if (t) {
            t.tanggal = newDate;
            t.updatedAt = p.updatedAt;
            saveAllTests(tests);
        }

        if (typeof showToast === 'function') showToast(`📅 Tanggal pelaksanaan diperbarui ke ${formatTanggalId(newDate)}.`, 'success');
        refreshAnalisisAfterMutation();
    };

    window.al82ToggleRetake = function (testId, studentId) {
        const tests = getAllTests();
        const t = tests.find(x => x.id === testId);
        if (!t) return;
        if (!t.retakeAllowed) t.retakeAllowed = {};
        if (t.retakeAllowed[studentId]) {
            delete t.retakeAllowed[studentId];
            if (typeof showToast === 'function') showToast('🔒 Akses ulang siswa dikunci kembali.', 'info');
        } else {
            t.retakeAllowed[studentId] = true;
            if (typeof showToast === 'function') showToast('🔓 Siswa diizinkan mengerjakan ulang 1 kali di Portal Siswa.', 'success');
        }
        t.updatedAt = new Date().toISOString();
        saveAllTests(tests);
        state.lastHubSig = '';
        injectAnalisisLiveHub();
    };

    window.al82SetEssayScore = function (testId, classId, paketId, studentId, paketQId, rawVal) {
        const c = core();
        if (!c) return;
        const pakets = c.getClassPackages(classId);
        const p = pakets.find(x => x.id === paketId);
        if (!p) return;

        const qObj = (p.questions || []).find(q => q.id === paketQId);
        const maxB = Number(qObj?.bobot) || 100;
        const parsed = Math.max(0, Math.min(maxB, Number(rawVal)));
        if (isNaN(parsed)) return;

        const nowIso = new Date().toISOString();
        if (!p.scores) p.scores = {};
        if (!p.scores[studentId]) p.scores[studentId] = {};
        p.scores[studentId][paketQId] = parsed;
        p.updatedAt = nowIso;
        c.saveClassPackages(classId, pakets);

        // Perbarui status Final & nilai siswa pada record CBT agar langsung tampil di Portal Siswa
        const tests = getAllTests();
        const t = tests.find(x => x.id === testId);
        if (t && t.submissions?.[studentId]) {
            const sub = t.submissions[studentId];
            if (!sub.essayScores) sub.essayScores = {};
            sub.essayScores[paketQId] = parsed;

            let totalSkor = 0;
            let maxSkor = 0;
            let pending = 0;
            (p.questions || []).forEach(q => {
                const b = Number(q.bobot) || 1;
                maxSkor += b;
                const v = p.scores[studentId]?.[q.id];
                if (v === undefined || v === null || v === '') {
                    if (String(q.tipe).toUpperCase() === 'UR') pending++;
                } else {
                    totalSkor += Number(v) || 0;
                }
            });

            sub.essayPendingCount = pending;
            sub.isFinal = pending === 0;
            sub.totalSkor = totalSkor;
            sub.maxSkor = maxSkor;
            sub.nilai = maxSkor > 0 ? Math.round((totalSkor * 100) / maxSkor) : 0;
            t.updatedAt = nowIso;
            saveAllTests(tests);
        }

        refreshAnalisisAfterMutation();
    };

    window.al82ApplyRubricSuggestion = function (testId, classId, paketId, studentId, paketQId, score, reason) {
        window.al82SetEssayScore(testId, classId, paketId, studentId, paketQId, score);
        if (typeof showToast === 'function') {
            showToast(`✨ Skor ${score} diterapkan — ${reason}`, 'success');
        }
    };

    async function pullCloudForLiveMonitor() {
        try {
            const hosts = [window.PortalCloudDB, window.EduCloudSync, window.CloudSync];
            const names = ['forcePull', 'pullFromCloud', 'pullAll', 'pullNow', 'hydrateFromCloud', 'refreshFromCloud', 'pull'];
            for (const h of hosts) {
                if (!h || typeof h !== 'object') continue;
                for (const fn of names) {
                    if (typeof h[fn] === 'function') {
                        await Promise.race([Promise.resolve(h[fn](true)).catch(() => {}), new Promise(r => setTimeout(r, 4000))]);
                        return;
                    }
                }
            }
        } catch (e) {}
    }

    window.al82ManualPullLive = async function () {
        await pullCloudForLiveMonitor();
        state.lastLiveRefreshAt = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        refreshAnalisisAfterMutation();
        if (typeof showToast === 'function') showToast('↻ Data jawaban siswa terbaru dari Cloud telah diperiksa.', 'info');
    };

    function stopLiveTimer() {
        if (state.liveTimer) {
            clearInterval(state.liveTimer);
            state.liveTimer = 0;
        }
    }

    window.al82ToggleLiveAuto = function () {
        state.liveAuto = !state.liveAuto;
        stopLiveTimer();
        if (state.liveAuto) {
            window.al82ManualPullLive();
            state.liveTimer = setInterval(() => {
                if (!getHashPath().toLowerCase().startsWith('/guru/analisis-nilai')) {
                    stopLiveTimer();
                    state.liveAuto = false;
                    return;
                }
                window.al82ManualPullLive();
            }, 20000);
        }
        state.lastHubSig = '';
        injectAnalisisLiveHub();
    };

    // Pengaman: beri peringatan jika guru menekan Sinkron ke Penilaian sementara masih ada Uraian belum dinilai
    document.addEventListener('click', (event) => {
        const btn = event.target?.closest?.('button');
        if (!btn) return;
        const path = getHashPath().toLowerCase();
        if (!path.startsWith('/guru/analisis-nilai')) return;
        const txt = (btn.textContent || '').toLowerCase();
        if (!txt.includes('sinkron') || !txt.includes('penilaian')) return;

        const ctx = resolveAnalisisContext();
        if (!ctx?.activePaket || !ctx.linkedTest) return;
        const pending = getPendingEssayInfo(ctx.activePaket, ctx.linkedTest, ctx.students);
        if (pending.pendingStudents > 0) {
            const ok = confirm(
                `⚠️ Peringatan Koreksi Uraian:\n\nMasih ada ${pending.pendingStudents} siswa (${pending.totalPendingCells} jawaban uraian) yang belum diberi skor.\n\nDisarankan selesaikan koreksi di tab "✍️ Koreksi Uraian" terlebih dahulu agar nilai di Penilaian Akademik sudah final.\n\nTetap lanjutkan sinkronisasi sekarang?`
            );
            if (!ok) {
                event.preventDefault();
                event.stopImmediatePropagation();
                window.al82SwitchTab('uraian');
            }
        }
    }, true);

    // =========================================================
    // 7. INISIALISASI & HOOK ROUTER
    // =========================================================
    function tickRouteHook() {
        installCbtAndStudentUpgrades();
        const path = getHashPath().toLowerCase();
        if (path.startsWith('/guru/analisis-nilai')) {
            injectAnalisisLiveHub();
        } else if (path.startsWith('/siswa') && !path.startsWith('/siswa/tes-bank')) {
            renderStudentNotificationPanel();
        } else {
            stopLiveTimer();
        }
    }

    installCbtAndStudentUpgrades();

    window.addEventListener('hashchange', () => {
        state.lastHubSig = '';
        setTimeout(tickRouteHook, 140);
    });

    window.addEventListener('DOMContentLoaded', () => {
        installCbtAndStudentUpgrades();
        const appEl = document.getElementById('app');
        if (appEl && typeof MutationObserver !== 'undefined') {
            let t = 0;
            const obs = new MutationObserver(() => {
                if (t) clearTimeout(t);
                t = setTimeout(tickRouteHook, 180);
            });
            obs.observe(appEl, { childList: true, subtree: true });
        }
        setTimeout(tickRouteHook, 320);
        setTimeout(tickRouteHook, 800);
    });
})();