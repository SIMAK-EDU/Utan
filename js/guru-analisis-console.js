/* =========================================================
   TAHAP 90: CONSOLE SIKLUS HIDUP ANALISIS NILAI & BOBOT
   (js/guru-analisis-console.js)
   - NON-DESTRUKTIF: MEMBUNGKUS ANALISIS (73), LIVE (82), REKAP (83/87)
   - 3 STATUS: STANDBY (ALUR 4 LANGKAH) | LIVE ACTIVE | REVIEW ARSIP
   - PANEL KENDALI SESI LIVE (+10 MENIT, JEDA, AKHIRI & FINALISASI)
   - RADAR KUALITAS BUTIR SOAL + BEDAH SOAL 1-KLIK
   - AKSI PENYELAMAT: PERBAIKI KUNCI (RE-GRADE), BONUS, ANULIR, REVISI
   - SMART WEIGHTING PRESET + SIMULASI DAMPAK KETUNTASAN REAL-TIME
   - LENCANA DINAMIS SIDEBAR TAHAP 79 (🟢 LIVE / Standby)
   ========================================================= */

(function initAnalisisConsoleTahap90() {
    if (window._ac90Initialized) return;
    window._ac90Initialized = true;

    const ITEM_BANK_KEY = 'guru_item_bank_v1';
    const REKAP_KEY     = 'guru_rekap_tanggal_v1';
    const OVERRIDES_KEY = 'guru_rekap_overrides_v1';

    const state = {
        selectedClassId: '',
        forceStandby: false,
        manualLuringMode: false,
        hooksInstalled: false,
        lastDeckSig: '',
        weightDraft: null // { classId, paketId, weightsMap: { [qId]: number } }
    };
    window._ac90State = state;

    // =========================================================
    // 1. HELPER DATA, TANGGAL & PEMBACAAN SESI TES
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

    function formatTanggalId(iso) {
        const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return String(iso || '-');
        const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        return `${parseInt(m[3], 10)} ${bln[parseInt(m[2], 10) - 1] || m[2]} ${m[1]}`;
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

    function writeRaw(key, val) {
        try {
            if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
                EduDB.setRaw(key, val);
            } else {
                localStorage.setItem('edusmart_' + key, JSON.stringify(val));
            }
        } catch (e) {}
    }

    function getAllTests() {
        if (typeof window.bk78GetAllTests === 'function') return window.bk78GetAllTests();
        const arr = readRaw('guru_cbt_tests_v1', []);
        return Array.isArray(arr) ? arr : [];
    }

    function saveAllTests(arr) {
        if (typeof window.bk78SaveAllTests === 'function') {
            window.bk78SaveAllTests(arr);
            return;
        }
        writeRaw('guru_cbt_tests_v1', arr);
    }

    function getTeacherMeta() {
        const c = core();
        if (!c) return null;
        const sess = c.getSession();
        if (!sess) return null;
        const { school, allowedClasses, isGuruMapel } = c.getSchoolAndClasses(sess);
        const classIds = new Set(allowedClasses.map(cl => cl.id));
        if (!state.selectedClassId || !classIds.has(state.selectedClassId)) {
            state.selectedClassId = allowedClasses[0]?.id || sess.classId || '';
        }
        const activeClass = allowedClasses.find(cl => cl.id === state.selectedClassId) || { id: state.selectedClassId, namaKelas: 'Kelas' };
        return { sess, school, allowedClasses, classIds, activeClass, isGuruMapel, isReadOnly: c.isReadOnly() };
    }

    function getScopedTests(meta) {
        if (!meta) return { all: [], active: [], archive: [] };
        const all = getAllTests()
            .filter(t => t && (meta.classIds.has(t.classId) || (t.schoolId === meta.school.id && t.guruId === meta.sess.userId)))
            .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
        return {
            all,
            active: all.filter(t => Boolean(t.active)),
            archive: all.filter(t => !t.active)
        };
    }

    function summarizeMix(questions) {
        const cnt = {};
        (questions || []).forEach(q => {
            const t = String(q?.tipe || 'PG').toUpperCase();
            cnt[t] = (cnt[t] || 0) + 1;
        });
        return Object.entries(cnt).map(([t, c]) => `${c} ${t}`).join(' • ');
    }

    function resolveActivePaketContext() {
        const meta = getTeacherMeta();
        const c = core();
        if (!meta || !c) return null;

        const path = getHashPath();
        const urlPid = path.startsWith('/guru/analisis-nilai/')
            ? decodeURIComponent(path.slice('/guru/analisis-nilai/'.length).replace(/^\/+/, ''))
            : '';

        let classId = window._an73State?.selectedClassId || meta.activeClass.id;
        let paket = null;

        if (urlPid) {
            for (const cl of meta.allowedClasses) {
                const hit = c.getClassPackages(cl.id).find(p => p.id === urlPid);
                if (hit) { classId = cl.id; paket = hit; break; }
            }
        }
        if (!paket) {
            const list = c.getClassPackages(classId);
            paket = list.find(p => p.id === window._an73State?.selectedPaketId) || list[0] || null;
        }
        if (!paket) return null;

        const activeClass = meta.allowedClasses.find(cl => cl.id === classId) || { id: classId, namaKelas: 'Kelas' };
        const students = c.getStudentsForClass(classId);
        const scoped = getScopedTests(meta);
        const linkedTest = scoped.all.find(t => t.id === paket.linkedCbtTestId || t.paketId === paket.id) || null;

        return { meta, classId, activeClass, paket, students, linkedTest, activeTests: scoped.active, archiveTests: scoped.archive };
    }

    // =========================================================
    // 2. MESIN STATISTIK RADAR BUTIR SOAL & REKALKULASI NILAI
    // =========================================================
    function buildQuestionQualityRadar(paket, linkedTest, students) {
        const qs = paket?.questions || [];
        const scores = paket?.scores || {};
        const subs = linkedTest?.submissions || {};
        const isPool = Boolean(linkedTest?.poolConfig?.enabled);

        // Hitung skor total masing-masing siswa untuk mengecek anomali daya beda
        const stuTotals = new Map();
        students.forEach(sw => {
            const row = scores[sw.id] || {};
            const sub = subs[sw.id];
            const poolSet = isPool && Array.isArray(sub?.assignedPaketQIds) && sub.assignedPaketQIds.length > 0
                ? new Set(sub.assignedPaketQIds) : null;
            let earned = 0, max = 0, any = false;
            qs.forEach(q => {
                if (poolSet && !poolSet.has(q.id)) return;
                const b = Number(q.bobot) || 0;
                const v = row[q.id];
                if (v !== undefined && v !== null && v !== '') {
                    any = true;
                    earned += Number(v) || 0;
                    max += b;
                }
            });
            if (any && max > 0) stuTotals.set(sw.id, (earned * 100) / max);
        });

        const sortedStuIds = Array.from(stuTotals.entries()).sort((a, b) => b[1] - a[1]).map(x => x[0]);
        const half = Math.max(1, Math.floor(sortedStuIds.length / 2));
        const topSet = new Set(sortedStuIds.slice(0, half));
        const botSet = new Set(sortedStuIds.slice(-half));

        const tqList = linkedTest?.questions || [];
        const bankItems = readRaw(ITEM_BANK_KEY, []);
        const bankById = new Map((Array.isArray(bankItems) ? bankItems : []).map(it => [it.id, it]));

        return qs.map((q, idx) => {
            const tq = tqList.find(x => x.paketQuestionId === q.id || Number(x.nomor) === Number(q.no)) || {};
            const bankItem = bankById.get(q.bankItemId || tq.id) || null;
            const kisi = (paket.kisiKisi || []).find(k => k.questionId === q.id || Number(k.noSoal) === Number(q.no)) || {};
            const bobot = Number(q.bobot ?? tq.bobot ?? 1);

            let nGraded = 0;
            let ratioSum = 0;
            let topSum = 0, topN = 0;
            let botSum = 0, botN = 0;

            students.forEach(sw => {
                const sub = subs[sw.id];
                if (isPool && sub && Array.isArray(sub.assignedPaketQIds) && !sub.assignedPaketQIds.includes(q.id)) {
                    return; // tidak mendapat soal ini pada Question Pool
                }
                const v = scores[sw.id]?.[q.id];
                if (v === undefined || v === null || v === '') return;
                const r = bobot > 0 ? Math.max(0, Math.min(1, Number(v) / bobot)) : 1;
                nGraded++;
                ratioSum += r;
                if (topSet.has(sw.id)) { topSum += r; topN++; }
                if (botSet.has(sw.id)) { botSum += r; botN++; }
            });

            const pct = nGraded > 0 ? Math.round((ratioSum * 100) / nGraded) : null;
            const topPct = topN > 0 ? (topSum / topN) : null;
            const botPct = botN > 0 ? (botSum / botN) : null;
            const anomaly = nGraded >= 4 && (
                (pct !== null && pct < 30) ||
                (topPct !== null && botPct !== null && (topPct - botPct) < -0.1)
            );

            let tone = 'idle';
            let diffLabel = 'Belum ada data';
            if (q.statusKhusus === 'anulir' || bobot === 0) {
                tone = 'anulir';
                diffLabel = 'Dianulir (Bobot 0)';
            } else if (q.statusKhusus === 'bonus') {
                tone = 'bonus';
                diffLabel = 'Soal Bonus';
            } else if (pct !== null) {
                if (pct >= 70) { tone = 'easy'; diffLabel = 'Mudah / Terkuasai'; }
                else if (pct >= 35) { tone = 'mid'; diffLabel = 'Sedang (Ideal)'; }
                else { tone = 'hard'; diffLabel = 'Sukar / Cek Kunci'; }
            }

            return {
                index: idx,
                q,
                tq,
                bankItem,
                no: q.no || (idx + 1),
                tipe: String(q.tipe || tq.tipe || 'PG').toUpperCase(),
                level: String(q.level || tq.level || kisi.level || 'L2').toUpperCase(),
                materi: q.materi || tq.materi || kisi.materi || 'Umum',
                bobot,
                nGraded,
                pct,
                anomaly,
                tone,
                diffLabel,
                needsRevision: Boolean(bankItem?.needsRevision || q.needsRevision)
            };
        });
    }

    function simulateClassStatsWithWeights(paket, linkedTest, students, weightsMap) {
        const qs = paket?.questions || [];
        const scores = paket?.scores || {};
        const subs = linkedTest?.submissions || {};
        const isPool = Boolean(linkedTest?.poolConfig?.enabled);
        const kktp = Number(paket?.kktpAmbang) || 75;

        const nilaiList = [];
        students.forEach(sw => {
            const row = scores[sw.id] || {};
            const sub = subs[sw.id];
            const poolSet = isPool && Array.isArray(sub?.assignedPaketQIds) && sub.assignedPaketQIds.length > 0
                ? new Set(sub.assignedPaketQIds) : null;

            let earned = 0, max = 0, any = false;
            qs.forEach(q => {
                if (poolSet && !poolSet.has(q.id)) return;
                const oldB = Number(q.bobot) || 0;
                const newB = weightsMap ? Number(weightsMap[q.id] ?? oldB) : oldB;
                if (newB <= 0) return;

                const rawV = row[q.id];
                const isUr = String(q.tipe || '').toUpperCase() === 'UR';
                if (rawV !== undefined && rawV !== null && rawV !== '') {
                    any = true;
                    const ratio = oldB > 0 ? Math.max(0, Math.min(1, Number(rawV) / oldB)) : (Number(rawV) > 0 ? 1 : 0);
                    earned += ratio * newB;
                    max += newB;
                } else if (!(isUr && sub)) {
                    max += newB;
                }
            });

            if (any && max > 0) {
                nilaiList.push(Math.round((earned * 100) / max));
            }
        });

        if (nilaiList.length === 0) return { count: 0, avg: 0, tuntasPct: 0, tuntasCount: 0 };
        const avg = Math.round((nilaiList.reduce((a, b) => a + b, 0) / nilaiList.length) * 10) / 10;
        const tuntasCount = nilaiList.filter(v => v >= kktp).length;
        const tuntasPct = Math.round((tuntasCount * 100) / nilaiList.length);
        return { count: nilaiList.length, avg, tuntasPct, tuntasCount };
    }

    // Sinkronkan ulang seluruh skor paket -> linkedTest.submissions & Rekap Tanggal (hormati Override Tahap 87)
    function cascadeRecalculateToTestAndRekap(classId, paket, linkedTest, students) {
        const nowIso = new Date().toISOString();
        const qs = paket.questions || [];
        const scores = paket.scores || {};

        if (linkedTest && linkedTest.submissions) {
            const isPool = Boolean(linkedTest.poolConfig?.enabled);
            Object.entries(linkedTest.submissions).forEach(([sid, sub]) => {
                if (!sub) return;
                const row = scores[sid] || {};
                const poolSet = isPool && Array.isArray(sub.assignedPaketQIds) && sub.assignedPaketQIds.length > 0
                    ? new Set(sub.assignedPaketQIds) : null;

                let totalSkor = 0, maxSkor = 0, pending = 0;
                const nextQScores = {};
                qs.forEach(q => {
                    if (poolSet && !poolSet.has(q.id)) return;
                    const b = Number(q.bobot) || 0;
                    const v = row[q.id];
                    const isUr = String(q.tipe || '').toUpperCase() === 'UR';
                    if (v !== undefined && v !== null && v !== '') {
                        const numV = Number(v) || 0;
                        totalSkor += numV;
                        maxSkor += b;
                        if (!isUr) nextQScores[q.id] = numV;
                    } else if (isUr) {
                        pending++;
                    } else {
                        maxSkor += b;
                    }
                });

                sub.qScores = nextQScores;
                sub.totalSkor = Math.round(totalSkor * 10) / 10;
                sub.maxSkor = Math.round(maxSkor * 10) / 10;
                sub.essayPendingCount = pending;
                sub.isFinal = pending === 0;
                sub.nilai = maxSkor > 0 ? Math.round((totalSkor * 100) / maxSkor) : 0;
            });
            linkedTest.updatedAt = nowIso;
        }

        // Perbarui juga entri di Rekap Penilaian Tanggal (Tahap 83/87) tanpa menimpa Manual Override guru
        try {
            const allLedgers = readRaw(REKAP_KEY, {});
            const ledger = allLedgers?.[classId];
            const entry = Array.isArray(ledger?.entries)
                ? ledger.entries.find(e => e.sourcePaketId === paket.id)
                : null;
            if (entry) {
                const overrides = (readRaw(OVERRIDES_KEY, {})?.[classId]) || {};
                const isPool = Boolean(linkedTest?.poolConfig?.enabled);
                students.forEach(sw => {
                    const ovKey = `${paket.id}::${sw.id}`;
                    if (overrides[ovKey]) return; // Pertahankan nilai edit mandiri guru

                    const row = scores[sw.id] || {};
                    const sub = linkedTest?.submissions?.[sw.id];
                    const poolSet = isPool && Array.isArray(sub?.assignedPaketQIds) && sub.assignedPaketQIds.length > 0
                        ? new Set(sub.assignedPaketQIds) : null;

                    let earned = 0, max = 0, any = false, pend = 0;
                    qs.forEach(q => {
                        if (poolSet && !poolSet.has(q.id)) return;
                        const b = Number(q.bobot) || 0;
                        const v = row[q.id];
                        const isUr = String(q.tipe || '').toUpperCase() === 'UR';
                        if (v !== undefined && v !== null && v !== '') {
                            any = true;
                            earned += Number(v) || 0;
                            max += b;
                        } else if (isUr && sub) {
                            pend++;
                        } else {
                            max += b;
                        }
                    });

                    if (!any) return;
                    const newOrig = max > 0 ? Math.round((earned * 100) / max) : 0;
                    if (!entry.grades) entry.grades = {};
                    const prev = entry.grades[sw.id] || {};
                    const rem = prev.remedial !== null && prev.remedial !== undefined ? Number(prev.remedial) : null;
                    let newFinal = newOrig;
                    if (rem !== null) {
                        const pol = ledger.policy || 'max';
                        const cap = Number(entry.kktpAmbang) || 75;
                        if (pol === 'kktp') newFinal = Math.round(Math.max(newOrig, Math.min(rem, cap)));
                        else if (pol === 'avg') newFinal = Math.round((newOrig + rem) / 2);
                        else newFinal = Math.round(Math.max(newOrig, rem));
                    }
                    entry.grades[sw.id] = { ...prev, orig: newOrig, final: newFinal, pendingEssay: pend };
                });
                entry.syncedAt = nowIso;
                writeRaw(REKAP_KEY, allLedgers);
            }
        } catch (e) {}
    }

    // =========================================================
    // 3. TAMPILAN STATUS 1: LAYAR STANDBY (BELUM ADA TES AKTIF)
    // =========================================================
    function buildWorkflowStepperHTML(activeStep) {
        const steps = [
            { num: 1, title: 'Rakit & Mulai Tes', sub: 'Gudang Bank Soal', route: '/guru/bank-soal' },
            { num: 2, title: 'Pantau Live & Bobot', sub: 'Analisis Nilai (Ini)', route: '/guru/analisis-nilai' },
            { num: 3, title: 'Buku Induk Tanggal', sub: 'Rekap Penilaian', route: '/guru/rekap-penilaian' },
            { num: 4, title: 'Leger & Deskripsi', sub: 'Analisis Raport', route: '/guru/analisis-raport' }
        ];
        return `
            <div class="ac90-stepper no-print">
                ${steps.map(s => `
                    <button type="button" class="ac90-step ${s.num === activeStep ? 'is-current' : (s.num < activeStep ? 'is-done' : '')}"
                        onclick="navigateTo('${s.route}')">
                        <span class="ac90-step-num">${s.num}</span>
                        <div class="ac90-step-txt">
                            <strong>${s.title}</strong>
                            <small>${s.sub}</small>
                        </div>
                    </button>
                `).join('')}
            </div>
        `;
    }

    function renderStandbyConsole() {
        const appEl = document.getElementById('app');
        const meta = getTeacherMeta();
        if (!appEl || !meta) return false;

        document.body.classList.add('ac90-standby-active');
        const scoped = getScopedTests(meta);
        const c = core();

        appEl.innerHTML = `
            <div class="ks-setor-shell ac90-standby-shell">
                <header class="ks-setor-topbar no-print">
                    <div class="ks-setor-topbar-inner" style="max-width:1280px;">
                        <div class="ks-setor-brand">
                            <span class="ks-brand-badge" style="background:linear-gradient(135deg,#334155,#0f172a);">📊</span>
                            <div>
                                <strong>Analisis Nilai & Bobot Soal</strong>
                                <span>${esc(meta.school.nama)} • ${esc(meta.activeClass.namaKelas)} • Status: ${scoped.active.length > 0 ? `🟢 ${scoped.active.length} Tes Aktif` : '⚪ Standby'}</span>
                            </div>
                        </div>
                        <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                            <button type="button" class="ks-btn-primary" onclick="navigateTo('/guru/bank-soal')">
                                📦 Mulai Tes dari Bank Soal
                            </button>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="window.ac90OpenManualLuring()">
                                📝 Analisis Tes Kertas (Luring)
                            </button>
                        </div>
                    </div>
                </header>

                <div class="ac90-standby-wrap">
                    ${buildWorkflowStepperHTML(2)}

                    ${scoped.active.length > 0 ? `
                        <section class="ks-pf-card ac90-live-picker-card">
                            <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:8px;">
                                <div>
                                    <div class="ks-pf-title-row">
                                        <h3 style="margin:0;">🟢 Tes Online Sedang Berlangsung (${scoped.active.length})</h3>
                                        <span class="ac90-live-badge"><i></i> LIVE</span>
                                    </div>
                                    <p style="margin:3px 0 0; font-size:0.8rem; color:#475569;">Klik salah satu sesi aktif di bawah untuk membuka Ruang Kendali Live, Koreksi Uraian & Pengaturan Bobot.</p>
                                </div>
                            </div>
                            <div class="ac90-test-grid">
                                ${scoped.active.map(t => {
                                    const totalSw = c.getStudentsForClass(t.classId).length;
                                    const subCnt = Object.keys(t.submissions || {}).length;
                                    return `
                                        <article class="ac90-test-card is-live">
                                            <div style="display:flex; justify-content:space-between; gap:6px; align-items:center;">
                                                <span class="an73-badge an73-badge-fmt">${esc((t.jenis || 'tes').toUpperCase())} • ${esc(t.mapel)}</span>
                                                <span class="ac90-live-badge"><i></i> LIVE</span>
                                            </div>
                                            <strong>${esc(t.judul)}</strong>
                                            <small>📅 ${esc(formatTanggalId(t.tanggal))} • ${esc(summarizeMix(t.questions))} • Masuk: <strong>${subCnt}/${totalSw} siswa</strong></small>
                                            <button type="button" class="ks-btn-primary" style="width:100%; margin-top:auto;"
                                                onclick="window.ac90OpenTestSession('${esc(t.paketId)}')">
                                                📡 Masuk Ruang Pantau & Bobot →
                                            </button>
                                        </article>
                                    `;
                                }).join('')}
                            </div>
                        </section>
                    ` : `
                        <section class="ks-pf-card ac90-standby-hero">
                            <div class="ac90-standby-ico">📡</div>
                            <span class="ac90-standby-pill">⚪ MODE STANDBY — MENUNGGU TES DIMULAI</span>
                            <h2>Halaman Analisis Nilai & Bobot Aktif Otomatis Saat Tes Dimulai</h2>
                            <p>
                                Halaman ini berfungsi sebagai <strong>Ruang Kendali Ujian Live, Koreksi Uraian, Pengatur Bobot Butir Soal, dan Radar Kualitas Soal</strong>.
                                Setiap nomor soal yang Anda terbitkan dari <strong>Gudang Bank Soal</strong> akan otomatis tersinkron 1:1 di sini begitu tes dimulai.
                            </p>
                            <div class="ac90-hero-actions">
                                <button type="button" class="ks-btn-primary" style="padding:10px 18px; font-size:0.88rem;"
                                    onclick="navigateTo('/guru/bank-soal')">
                                    📦 Buka Gudang Bank Soal untuk Mulai Tes
                                </button>
                                <button type="button" class="btn-sm btn-soft-primary" style="padding:9px 14px;"
                                    onclick="navigateTo('/guru/rekap-penilaian')">
                                    📋 Lihat Rekap Penilaian
                                </button>
                            </div>
                            <div class="ac90-luring-hint">
                                Melaksanakan ulangan tertulis di kertas (tanpa CBT online)?
                                <button type="button" class="ac90-link-btn" onclick="window.ac90OpenManualLuring()">
                                    Buka Mode Analisis Tes Kertas (Luring) →
                                </button>
                            </div>
                        </section>
                    `}

                    <!-- ARSIP RIWAYAT TES SELESAI -->
                    <section class="ks-pf-card" style="padding:16px 18px; margin-top:14px;">
                        <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:8px;">
                            <div>
                                <div class="ks-pf-title-row">
                                    <h3 style="margin:0;">🗂️ Arsip Tes Selesai (${scoped.archive.length})</h3>
                                    <span class="ks-group-chip">Buka kembali untuk koreksi uraian, ubah bobot, atau bedah soal</span>
                                </div>
                            </div>
                        </div>
                        ${scoped.archive.length === 0 ? `
                            <div class="ks-pf-empty-box" style="padding:18px; text-align:center;">
                                Belum ada riwayat tes online yang selesai. Tes yang Anda akhiri akan tersimpan rapi di sini.
                            </div>
                        ` : `
                            <div class="ac90-test-grid">
                                ${scoped.archive.map(t => {
                                    const totalSw = c.getStudentsForClass(t.classId).length;
                                    const subCnt = Object.keys(t.submissions || {}).length;
                                    return `
                                        <article class="ac90-test-card">
                                            <div style="display:flex; justify-content:space-between; gap:6px; align-items:center;">
                                                <span class="ks-group-chip">${esc(t.mapel)} • ${esc((t.jenis || 'tes').toUpperCase())}</span>
                                                <span class="al82-pill-final">✅ Selesai</span>
                                            </div>
                                            <strong>${esc(t.judul)}</strong>
                                            <small>📅 ${esc(formatTanggalId(t.tanggal))} • ${esc(summarizeMix(t.questions))} • ${subCnt}/${totalSw} siswa</small>
                                            <button type="button" class="btn-sm btn-soft-primary" style="width:100%; margin-top:auto;"
                                                onclick="window.ac90OpenTestSession('${esc(t.paketId)}')">
                                                🔍 Buka Analisis & Bobot Arsip
                                            </button>
                                        </article>
                                    `;
                                }).join('')}
                            </div>
                        `}
                    </section>
                </div>
            </div>
        `;
        return true;
    }

    // =========================================================
    // 4. DECK KENDALI LIVE + RADAR KUALITAS SOAL (STATUS 2 & 3)
    // =========================================================
    function injectActiveConsoleDeck() {
        const path = getHashPath().toLowerCase();
        if (!path.startsWith('/guru/analisis-nilai') || document.body.classList.contains('ac90-standby-active')) {
            state.lastDeckSig = '';
            return;
        }

        const ctx = resolveActivePaketContext();
        const wrap =
            document.querySelector('#app main.ks-setor-wrap') ||
            document.querySelector('#app .ks-setor-wrap') ||
            document.querySelector('#app main');
        if (!ctx || !wrap) return;

        const { meta, classId, paket, students, linkedTest, activeTests } = ctx;
        const radar = buildQuestionQualityRadar(paket, linkedTest, students);
        const curStats = simulateClassStatsWithWeights(paket, linkedTest, students, null);
        const subCnt = linkedTest ? Object.keys(linkedTest.submissions || {}).length : 0;
        const isLive = Boolean(linkedTest && linkedTest.active);
        const isArchive = Boolean(linkedTest && !linkedTest.active);
        const anomalyCnt = radar.filter(r => r.anomaly).length;

        const sig = [
            paket.id,
            paket.updatedAt || '',
            linkedTest?.id || 'manual',
            linkedTest?.active ? '1' : '0',
            linkedTest?.durasiMenit || 0,
            subCnt,
            curStats.avg,
            curStats.tuntasPct,
            radar.map(r => `${r.bobot}:${r.pct}:${r.q.statusKhusus || ''}:${r.needsRevision ? 1 : 0}`).join(',')
        ].join('|');

        let deck = document.getElementById('ac90-console-deck');
        if (deck && state.lastDeckSig === sig) return;
        state.lastDeckSig = sig;

        if (!deck) {
            deck = document.createElement('section');
            deck.id = 'ac90-console-deck';
            deck.className = 'ac90-deck-wrap no-print';
            wrap.prepend(deck);
        }

        const pctMasuk = students.length > 0 ? Math.round((subCnt * 100) / students.length) : 0;
        const totalMaxBobot = Math.round(radar.reduce((s, r) => s + (Number(r.bobot) || 0), 0) * 10) / 10;

        deck.innerHTML = `
            ${buildWorkflowStepperHTML(2)}

            <div class="ks-pf-card ac90-deck-card ${isLive ? 'is-live' : (isArchive ? 'is-archive' : 'is-luring')}">
                <!-- BARIS 1: STATUS SIKLUS HIDUP & KENDALI SESI -->
                <div class="ac90-deck-head">
                    <div>
                        <div class="ks-pf-title-row">
                            ${isLive
                                ? `<span class="ac90-live-badge"><i></i> TES SEDANG BERLANGSUNG (LIVE)</span>`
                                : (isArchive
                                    ? `<span class="al82-pill-final">🗂️ MODE ARSIP / REVIEW TES SELESAI</span>`
                                    : `<span class="ks-group-chip">📝 MODE ANALISIS TES KERTAS (LURING)</span>`)}
                            <span class="ks-group-chip">📅 ${esc(formatTanggalId(paket.tanggal))}</span>
                            ${linkedTest?.poolConfig?.enabled ? `<span class="al82-pill-unlock">🎲 Question Pool (${linkedTest.poolConfig.totalDisplay}/${linkedTest.poolConfig.totalPool})</span>` : ''}
                        </div>
                        <h3 style="margin:5px 0 2px; font-size:1.05rem;">${esc(paket.judul)} — ${esc(paket.mapel)}</h3>
                        <small style="color:#475569;">
                            ${radar.length} Butir Soal • Total Bobot: <strong>${totalMaxBobot}</strong> •
                            Rata-rata Kelas: <strong>${curStats.avg}</strong> •
                            Ketuntasan (≥${paket.kktpAmbang || 75}): <strong>${curStats.tuntasPct}% (${curStats.tuntasCount}/${curStats.count})</strong>
                        </small>
                    </div>

                    <div class="ac90-deck-actions">
                        ${!meta.isReadOnly ? `
                            <button type="button" class="ks-btn-primary" style="padding:7px 13px; font-size:0.79rem; background:linear-gradient(135deg,#7c3aed,#2563eb);"
                                onclick="window.ac90BukaModalBobotCerdas('${esc(classId)}', '${esc(paket.id)}')">
                                ⚖️ Bobot Cerdas & Simulasi
                            </button>
                        ` : ''}

                        ${isLive && !meta.isReadOnly ? `
                            <button type="button" class="btn-sm btn-soft-primary"
                                onclick="window.ac90AddDuration('${esc(linkedTest.id)}', 10)">
                                ⏱️ +10 Mnt (${linkedTest.durasiMenit || 45}m)
                            </button>
                            <button type="button" class="btn-sm btn-soft-neutral"
                                onclick="window.ac90ToggleTestActive('${esc(linkedTest.id)}', false)">
                                ⏸️ Tutup Sementara
                            </button>
                            <button type="button" class="btn-sm ac90-btn-finish"
                                onclick="window.ac90FinishAndFinalizeTest('${esc(classId)}', '${esc(paket.id)}', '${esc(linkedTest.id)}')">
                                ✅ Akhiri & Finalisasi
                            </button>
                        ` : ''}

                        ${isArchive && !meta.isReadOnly ? `
                            <button type="button" class="btn-sm btn-soft-success"
                                onclick="window.ac90ToggleTestActive('${esc(linkedTest.id)}', true)">
                                ▶️ Aktifkan Kembali Tes
                            </button>
                        ` : ''}

                        <button type="button" class="btn-sm btn-soft-neutral" onclick="window.ac90BackToStandby()">
                            🗂️ Daftar Sesi / Standby
                        </button>
                    </div>
                </div>

                ${activeTests.length > 1 ? `
                    <div class="ac90-multi-live-bar">
                        <span>🟢 Sesi LIVE lain:</span>
                        ${activeTests.map(t => `
                            <button type="button" class="btn-sm ${t.paketId === paket.id ? 'btn-soft-primary' : 'btn-soft-neutral'}"
                                onclick="window.ac90OpenTestSession('${esc(t.paketId)}')">
                                ${esc(t.mapel)}: ${esc(t.judul.slice(0, 26))} (${Object.keys(t.submissions || {}).length})
                            </button>
                        `).join('')}
                    </div>
                ` : ''}

                ${linkedTest ? `
                    <div class="ac90-progress-row">
                        <span style="font-size:0.76rem; font-weight:700; color:#334155;">
                            Progres Pengumpulan Siswa: <strong>${subCnt} / ${students.length}</strong> (${pctMasuk}%)
                        </span>
                        <div class="ks-att-pct-track" style="flex:1; height:8px;">
                            <div class="ks-att-pct-fill" style="width:${pctMasuk}%; background:${isLive ? '#10b981' : '#2563eb'};"></div>
                        </div>
                    </div>
                ` : ''}

                <!-- BARIS 2: RADAR KUALITAS BUTIR SOAL (KLIK UNTUK BEDAH SOAL / GANTI KUNCI / BONUS) -->
                <div class="ac90-radar-box">
                    <div class="ac90-radar-head">
                        <div>
                            <strong>🎯 Radar Kualitas Butir Soal (Sinkron 1:1 dengan Naskah Tes)</strong>
                            <small style="display:block; color:#64748b;">
                                Klik nomor soal untuk melihat isi soal, <strong>perbaiki kunci jawaban</strong>, jadikan <strong>bonus/anulir</strong>, atau tandai revisi di Bank Soal.
                            </small>
                        </div>
                        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                            ${anomalyCnt > 0 ? `<span class="al82-pill-danger">⚠️ ${anomalyCnt} soal perlu cek kunci/redaksi</span>` : ''}
                            <span class="ks-group-chip">🟢 ≥70% • 🔵 35–69% • 🔴 &lt;35%</span>
                        </div>
                    </div>

                    <div class="ac90-radar-grid">
                        ${radar.map(r => `
                            <button type="button"
                                class="ac90-q-chip tone-${r.tone} ${r.anomaly ? 'is-anomaly' : ''}"
                                title="Soal #${r.no} (${r.tipe} • ${r.level})\nTopik: ${esc(r.materi)}\nBobot: ${r.bobot} | Penguasaan: ${r.pct !== null ? r.pct + '% (' + r.nGraded + ' siswa)' : 'Belum ada'}\nStatus: ${r.diffLabel}\nKlik untuk bedah soal & aksi cepat"
                                onclick="window.ac90BukaModalBedahSoal('${esc(classId)}', '${esc(paket.id)}', '${esc(r.q.id)}')">
                                <div class="ac90-q-top">
                                    <strong>#${r.no}</strong>
                                    <span>${esc(r.tipe)}</span>
                                </div>
                                <div class="ac90-q-mid">
                                    ${r.tone === 'anulir' ? 'Anulir' : (r.tone === 'bonus' ? '🎁 Bonus' : (r.pct !== null ? `${r.pct}%` : '—'))}
                                </div>
                                <div class="ac90-q-bot">
                                    <span>Bbt ${r.bobot}</span>
                                    ${r.anomaly ? '<em>⚠️</em>' : (r.needsRevision ? '<em>🚩</em>' : '')}
                                </div>
                            </button>
                        `).join('')}
                    </div>
                </div>
            </div>
            <div id="ac90-modal-root"></div>
        `;
    }

    // =========================================================
    // 5. MODAL BEDAH BUTIR SOAL (GANTI KUNCI / BONUS / ANULIR / REVISI)
    // =========================================================
    window.ac90TutupModal = function () {
        const root = document.getElementById('ac90-modal-root');
        if (root) root.innerHTML = '';
    };

    window.ac90BukaModalBedahSoal = function (classId, paketId, qId) {
        const ctx = resolveActivePaketContext();
        const root = document.getElementById('ac90-modal-root');
        if (!ctx || !root) return;

        const radar = buildQuestionQualityRadar(ctx.paket, ctx.linkedTest, ctx.students);
        const item = radar.find(r => r.q.id === qId);
        if (!item) return;

        const { q, tq, no, tipe, level, materi, bobot, pct, nGraded, anomaly, diffLabel, needsRevision } = item;
        const opsi = Array.isArray(tq.opsi) ? tq.opsi : [];
        const isObjEditable = ['PG', 'BS', 'IS'].includes(tipe);
        const curKey = String(tq.kunci ?? q.kunci ?? '').trim();
        const isReadOnly = ctx.meta.isReadOnly;

        root.innerHTML = `
            <div class="modal-backdrop" onclick="window.ac90TutupModal()">
                <div class="modal-box adm-modal-compact" style="max-width:640px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#dbeafe; color:#1d4ed8;">BEDAH BUTIR SOAL #${no} • ${esc(tipe)} • ${esc(level)}</span>
                            <h3>🔍 Topik: ${esc(materi)}</h3>
                            <p>Bobot: <strong>${bobot}</strong> • Keberhasilan: <strong>${pct !== null ? `${pct}% (${nGraded} siswa)` : 'Belum ada data'}</strong> • ${esc(diffLabel)}</p>
                        </div>
                        <button type="button" class="modal-close" onclick="window.ac90TutupModal()">✕</button>
                    </div>

                    <div class="adm-modal-scroll" style="display:flex; flex-direction:column; gap:10px;">
                        ${anomaly ? `
                            <div class="rt83-conflict-alert is-lock" style="margin:0;">
                                ⚠️ <strong>Peringatan Radar Kualitas:</strong> Tingkat keberhasilan soal ini rendah atau siswa berperingkat tinggi ikut banyak yang salah. Periksa kunci jawaban dan kejelasan kalimat soal di bawah.
                            </div>
                        ` : ''}

                        <div class="al82-essay-prompt-box" style="margin:0;">
                            ${tq.stimulus ? `<div style="font-size:0.8rem; color:#475569; margin-bottom:6px; padding-bottom:6px; border-bottom:1px dashed #cbd5e1;">${esc(tq.stimulus)}</div>` : ''}
                            ${tq.svgMarkup ? `<div style="margin-bottom:8px; max-width:340px;">${tq.svgMarkup}</div>` : ''}
                            <div style="font-size:0.89rem; font-weight:600; color:#0f172a; white-space:pre-wrap;">${esc(tq.pertanyaan || '(Teks soal tidak tersimpan pada paket manual luring)')}</div>

                            ${opsi.length > 0 ? `
                                <ol type="A" style="margin:8px 0 0 18px; padding:0; font-size:0.83rem; color:#334155;">
                                    ${opsi.map((op, i) => {
                                        const letter = String.fromCharCode(65 + i);
                                        const isRight = curKey.toUpperCase() === letter;
                                        return `<li style="margin-bottom:3px; ${isRight ? 'font-weight:800; color:#065f46;' : ''}">${esc(op)} ${isRight ? '✅' : ''}</li>`;
                                    }).join('')}
                                </ol>
                            ` : ''}

                            <div class="al82-rubric-line" style="margin-top:8px;">
                                🔑 <strong>Kunci / Rubrik Aktif:</strong> ${esc(curKey || '(Belum diisi)')}
                                ${tq.pembahasan ? `<div style="margin-top:3px; color:#475569;">💡 ${esc(tq.pembahasan)}</div>` : ''}
                            </div>
                        </div>

                        ${!isReadOnly ? `
                            <div class="ac90-rescue-box">
                                <strong style="display:block; font-size:0.81rem; margin-bottom:8px; color:#0f172a;">🛠️ Aksi Penyelamat & Koreksi Otomatis (Langsung Hitung Ulang Nilai Siswa)</strong>

                                ${isObjEditable && ctx.linkedTest ? `
                                    <div class="ac90-key-fix-row">
                                        <label for="ac90-new-key" style="font-size:0.78rem; font-weight:700; margin:0;">🔑 Ganti Kunci Jawaban:</label>
                                        ${tipe === 'PG' ? `
                                            <select id="ac90-new-key" class="form-control" style="width:auto; min-width:90px;">
                                                ${['A', 'B', 'C', 'D', 'E'].slice(0, Math.max(4, opsi.length)).map(l => `<option value="${l}" ${curKey.toUpperCase() === l ? 'selected' : ''}>${l}</option>`).join('')}
                                            </select>
                                        ` : (tipe === 'BS' ? `
                                            <select id="ac90-new-key" class="form-control" style="width:auto;">
                                                <option value="Benar" ${curKey.toLowerCase() === 'benar' ? 'selected' : ''}>Benar</option>
                                                <option value="Salah" ${curKey.toLowerCase() === 'salah' ? 'selected' : ''}>Salah</option>
                                            </select>
                                        ` : `
                                            <input type="text" id="ac90-new-key" class="form-control" style="max-width:210px;" value="${esc(curKey)}">
                                        `)}
                                        <button type="button" class="ks-btn-primary" style="padding:6px 12px; font-size:0.77rem;"
                                            onclick="window.ac90ApplyNewAnswerKey('${esc(classId)}', '${esc(paketId)}', '${esc(qId)}')">
                                            Terapkan & Koreksi Ulang
                                        </button>
                                    </div>
                                ` : ''}

                                <div style="display:flex; gap:7px; flex-wrap:wrap; margin-top:8px;">
                                    <button type="button" class="btn-sm btn-soft-success"
                                        onclick="window.ac90ApplyQuestionSpecialAction('${esc(classId)}', '${esc(paketId)}', '${esc(qId)}', 'bonus')">
                                        🎁 Jadikan Bonus (Semua Benar)
                                    </button>
                                    <button type="button" class="btn-sm btn-soft-neutral"
                                        onclick="window.ac90ApplyQuestionSpecialAction('${esc(classId)}', '${esc(paketId)}', '${esc(qId)}', 'anulir')">
                                        🚫 Anulir Soal (Bobot 0)
                                    </button>
                                    ${q.statusKhusus ? `
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="window.ac90ApplyQuestionSpecialAction('${esc(classId)}', '${esc(paketId)}', '${esc(qId)}', 'restore')">
                                            ↺ Kembalikan Normal
                                        </button>
                                    ` : ''}
                                    <button type="button" class="btn-sm ${needsRevision ? 'btn-soft-success' : 'btn-soft-neutral'}"
                                        onclick="window.ac90FlagRevisionInBank('${esc(classId)}', '${esc(paketId)}', '${esc(qId)}')">
                                        ${needsRevision ? '🚩 Sudah Ditandai Revisi' : '🚩 Tandai Perlu Revisi di Bank Soal'}
                                    </button>
                                </div>
                            </div>
                        ` : ''}
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="window.ac90TutupModal()">Tutup</button>
                    </div>
                </div>
            </div>
        `;
    };

    window.ac90ApplyNewAnswerKey = function (classId, paketId, qId) {
        const newKey = (document.getElementById('ac90-new-key')?.value || '').trim();
        if (!newKey) return;

        const c = core();
        const pakets = c.getClassPackages(classId);
        const paket = pakets.find(p => p.id === paketId);
        if (!paket) return;
        const pq = (paket.questions || []).find(x => x.id === qId);
        if (!pq) return;

        const tests = getAllTests();
        const linkedTest = tests.find(t => t.id === paket.linkedCbtTestId || t.paketId === paket.id);
        if (!linkedTest) return;

        const tq = (linkedTest.questions || []).find(x => x.paketQuestionId === qId || Number(x.nomor) === Number(pq.no));
        if (!tq) return;

        pq.kunci = newKey;
        tq.kunci = newKey;
        delete pq.statusKhusus;

        // Koreksi ulang setiap siswa dengan varian acak opsi yang sama persis!
        const bobot = Number(pq.bobot) || 1;
        const tipe = String(pq.tipe || tq.tipe || 'PG').toUpperCase();
        const students = c.getStudentsForClass(classId);
        if (!paket.scores) paket.scores = {};

        Object.entries(linkedTest.submissions || {}).forEach(([sid, sub]) => {
            if (!sub || !sub.answers) return;
            const seedKey = `${linkedTest.id}_${sub.origSeedId || sub.studentId || sid}`;
            const variantQs = typeof window.bk78BuildShuffledVariant === 'function'
                ? window.bk78BuildShuffledVariant(linkedTest.questions || [], {
                    shuffleQuestions: Boolean(linkedTest.shuffleQuestions),
                    shuffleOptions: Boolean(linkedTest.shuffleOptions),
                    seed: seedKey
                })
                : (linkedTest.questions || []);

            const vq = variantQs.find(v => v.id === tq.id || v.paketQuestionId === qId);
            if (!vq) return; // siswa tidak mendapat soal ini (Question Pool)

            const ans = sub.answers[vq.id];
            let earned = 0;
            if (tipe === 'PG') {
                earned = String(ans || '').trim().toUpperCase() === String(vq.kunci || '').trim().toUpperCase() ? bobot : 0;
            } else if (tipe === 'BS') {
                earned = String(ans || '').trim().toLowerCase() === String(vq.kunci || '').trim().toLowerCase() ? bobot : 0;
            } else if (tipe === 'IS') {
                const aC = String(ans || '').trim().toLowerCase();
                const kC = String(vq.kunci || '').trim().toLowerCase();
                earned = (aC && kC && aC === kC) ? bobot : 0;
            }

            if (!paket.scores[sid]) paket.scores[sid] = {};
            paket.scores[sid][qId] = earned;
        });

        paket.updatedAt = new Date().toISOString();
        cascadeRecalculateToTestAndRekap(classId, paket, linkedTest, students);
        c.saveClassPackages(classId, pakets);
        saveAllTests(tests);

        window.ac90TutupModal();
        if (typeof showToast === 'function') showToast(`🔑 Kunci soal #${pq.no} diperbarui ke "${newKey}" — seluruh nilai siswa otomatis dikoreksi ulang!`, 'success');
        refreshWorkspaceNow(paketId);
    };

    window.ac90ApplyQuestionSpecialAction = function (classId, paketId, qId, mode) {
        const c = core();
        const pakets = c.getClassPackages(classId);
        const paket = pakets.find(p => p.id === paketId);
        if (!paket) return;
        const pq = (paket.questions || []).find(x => x.id === qId);
        if (!pq) return;

        const tests = getAllTests();
        const linkedTest = tests.find(t => t.id === paket.linkedCbtTestId || t.paketId === paket.id) || null;
        const tq = linkedTest ? (linkedTest.questions || []).find(x => x.paketQuestionId === qId || Number(x.nomor) === Number(pq.no)) : null;
        const students = c.getStudentsForClass(classId);
        if (!paket.scores) paket.scores = {};

        if (mode === 'bonus') {
            if (pq.origBobot === undefined) pq.origBobot = Number(pq.bobot) || 1;
            const b = Number(pq.bobot) > 0 ? Number(pq.bobot) : (Number(pq.origBobot) || 1);
            pq.bobot = b;
            if (tq) tq.bobot = b;
            pq.statusKhusus = 'bonus';

            students.forEach(sw => {
                const sub = linkedTest?.submissions?.[sw.id];
                const hasRow = paket.scores[sw.id] && Object.keys(paket.scores[sw.id]).length > 0;
                if (!sub && !hasRow) return;
                if (linkedTest?.poolConfig?.enabled && sub && Array.isArray(sub.assignedPaketQIds) && !sub.assignedPaketQIds.includes(qId)) return;
                if (!paket.scores[sw.id]) paket.scores[sw.id] = {};
                paket.scores[sw.id][qId] = b;
            });
            if (typeof showToast === 'function') showToast(`🎁 Soal #${pq.no} dijadikan BONUS (skor penuh ${b} untuk semua siswa peserta).`, 'success');
        } else if (mode === 'anulir') {
            if (pq.origBobot === undefined && Number(pq.bobot) > 0) pq.origBobot = Number(pq.bobot);
            pq.bobot = 0;
            if (tq) tq.bobot = 0;
            pq.statusKhusus = 'anulir';
            Object.keys(paket.scores).forEach(sid => {
                if (paket.scores[sid] && paket.scores[sid][qId] !== undefined) {
                    paket.scores[sid][qId] = 0;
                }
            });
            if (typeof showToast === 'function') showToast(`🚫 Soal #${pq.no} dianulir (bobot 0) — tidak mengurangi nilai siswa.`, 'info');
        } else if (mode === 'restore') {
            const origB = Number(pq.origBobot) || 1;
            pq.bobot = origB;
            if (tq) tq.bobot = origB;
            delete pq.statusKhusus;
            if (typeof showToast === 'function') showToast(`↺ Soal #${pq.no} dikembalikan ke bobot normal (${origB}).`, 'info');
        }

        paket.updatedAt = new Date().toISOString();
        cascadeRecalculateToTestAndRekap(classId, paket, linkedTest, students);
        c.saveClassPackages(classId, pakets);
        if (linkedTest) saveAllTests(tests);

        window.ac90TutupModal();
        refreshWorkspaceNow(paketId);
    };

    window.ac90FlagRevisionInBank = function (classId, paketId, qId) {
        const c = core();
        const pakets = c.getClassPackages(classId);
        const paket = pakets.find(p => p.id === paketId);
        const pq = paket?.questions?.find(x => x.id === qId);
        if (!pq) return;

        pq.needsRevision = !pq.needsRevision;
        paket.updatedAt = new Date().toISOString();
        c.saveClassPackages(classId, pakets);

        const items = readRaw(ITEM_BANK_KEY, []);
        if (Array.isArray(items)) {
            const target = items.find(it => it && (it.id === pq.bankItemId));
            if (target) {
                target.needsRevision = pq.needsRevision;
                target.updatedAt = new Date().toISOString();
                writeRaw(ITEM_BANK_KEY, items);
            }
        }

        if (typeof showToast === 'function') {
            showToast(pq.needsRevision ? `🚩 Soal #${pq.no} ditandai perlu revisi di Bank Soal.` : `✓ Tanda revisi soal #${pq.no} dihapus.`, 'info');
        }
        window.ac90BukaModalBedahSoal(classId, paketId, qId);
    };

    // =========================================================
    // 6. MODAL BOBOT CERDAS + SIMULASI DAMPAK KETUNTASAN REAL-TIME
    // =========================================================
    window.ac90BukaModalBobotCerdas = function (classId, paketId) {
        const ctx = resolveActivePaketContext();
        const root = document.getElementById('ac90-modal-root');
        if (!ctx || !root) return;

        const weightsMap = {};
        (ctx.paket.questions || []).forEach(q => {
            weightsMap[q.id] = Number(q.bobot) || 0;
        });
        state.weightDraft = { classId, paketId, weightsMap };

        const curStats = simulateClassStatsWithWeights(ctx.paket, ctx.linkedTest, ctx.students, null);
        const hasEssay = (ctx.paket.questions || []).some(q => String(q.tipe).toUpperCase() === 'UR' && q.statusKhusus !== 'anulir');
        const hasObj   = (ctx.paket.questions || []).some(q => String(q.tipe).toUpperCase() !== 'UR' && q.statusKhusus !== 'anulir');

        root.innerHTML = `
            <div class="modal-backdrop" onclick="window.ac90TutupModal()">
                <div class="modal-box adm-modal-compact" style="max-width:720px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#ede9fe; color:#6d28d9;">SMART WEIGHTING & SIMULASI</span>
                            <h3>⚖️ Atur Bobot Butir Soal & Simulasi Ketuntasan</h3>
                            <p>Pilih preset otomatis atau sesuaikan bobot per nomor — dampak ke ketuntasan kelas langsung terhitung sebelum disimpan.</p>
                        </div>
                        <button type="button" class="modal-close" onclick="window.ac90TutupModal()">✕</button>
                    </div>

                    <div class="adm-modal-scroll">
                        <div class="ac90-preset-row">
                            <button type="button" class="btn-sm btn-soft-primary" onclick="window.ac90ApplyWeightPreset('standar')">
                                📌 Standar (PG 1 • IS 2 • UR 3)
                            </button>
                            <button type="button" class="btn-sm btn-soft-primary" onclick="window.ac90ApplyWeightPreset('hots')">
                                🧠 Berbasis HOTS (L1=1 • L2=2 • L3=3)
                            </button>
                            ${hasObj && hasEssay ? `
                                <button type="button" class="btn-sm btn-soft-primary" onclick="window.ac90ApplyWeightPreset('pct6040')">
                                    📊 Proporsi 60% Objektif / 40% Uraian
                                </button>
                                <button type="button" class="btn-sm btn-soft-neutral" onclick="window.ac90ApplyWeightPreset('pct7030')">
                                    📊 Proporsi 70% Objektif / 30% Uraian
                                </button>
                            ` : ''}
                        </div>

                        <div id="ac90-sim-box" class="ac90-sim-box">
                            <div>
                                <span>Saat Ini</span>
                                <strong>Rata-rata ${curStats.avg} • Tuntas ${curStats.tuntasPct}%</strong>
                            </div>
                            <div class="ac90-sim-arrow">→</div>
                            <div>
                                <span>Simulasi Bobot Baru</span>
                                <strong id="ac90-sim-next">Rata-rata ${curStats.avg} • Tuntas ${curStats.tuntasPct}%</strong>
                            </div>
                        </div>

                        <div class="al82-table-scroll" style="max-height:290px;">
                            <table class="data-table al82-mini-table">
                                <thead>
                                    <tr>
                                        <th style="width:48px;" class="col-center">No</th>
                                        <th style="width:66px;" class="col-center">Jenis</th>
                                        <th style="width:58px;" class="col-center">Level</th>
                                        <th>Topik / Materi</th>
                                        <th style="width:100px;" class="col-center">Bobot</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${(ctx.paket.questions || []).map((q, i) => {
                                        const isAnulir = q.statusKhusus === 'anulir';
                                        const kisi = (ctx.paket.kisiKisi || []).find(k => k.questionId === q.id || Number(k.noSoal) === Number(q.no));
                                        return `
                                            <tr>
                                                <td class="col-center"><strong>#${q.no || (i + 1)}</strong></td>
                                                <td class="col-center"><span class="an73-q-type type-${String(q.tipe || 'pg').toLowerCase()}">${esc(q.tipe || 'PG')}</span></td>
                                                <td class="col-center">${esc(q.level || kisi?.level || 'L2')}</td>
                                                <td>${esc(q.materi || kisi?.materi || 'Umum')} ${isAnulir ? '<em style="color:#b91c1c;">(Anulir)</em>' : ''}</td>
                                                <td class="col-center">
                                                    <input type="number" step="0.5" min="0" max="50"
                                                        class="form-control ac90-w-inp"
                                                        data-qid="${esc(q.id)}"
                                                        value="${weightsMap[q.id]}"
                                                        ${isAnulir ? 'disabled' : ''}
                                                        oninput="window.ac90OnWeightInput('${esc(q.id)}', this.value)">
                                                </td>
                                            </tr>
                                        `;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="window.ac90TutupModal()">Batal</button>
                        <button type="button" class="btn btn-primary" onclick="window.ac90CommitWeights()">
                            💾 Terapkan Bobot & Hitung Ulang Nilai
                        </button>
                    </div>
                </div>
            </div>
        `;
    };

    function updateWeightSimulationUI() {
        const ctx = resolveActivePaketContext();
        if (!ctx || !state.weightDraft) return;
        const sim = simulateClassStatsWithWeights(ctx.paket, ctx.linkedTest, ctx.students, state.weightDraft.weightsMap);
        const totalB = Math.round(Object.values(state.weightDraft.weightsMap).reduce((a, b) => a + (Number(b) || 0), 0) * 10) / 10;
        const el = document.getElementById('ac90-sim-next');
        if (el) {
            el.innerHTML = `Rata-rata ${sim.avg} • Tuntas ${sim.tuntasPct}% <small style="font-weight:600; color:#475569;">(Total Bobot: ${totalB})</small>`;
        }
    }

    window.ac90OnWeightInput = function (qId, val) {
        if (!state.weightDraft) return;
        const num = Math.max(0, Number(val) || 0);
        state.weightDraft.weightsMap[qId] = num;
        updateWeightSimulationUI();
    };

    window.ac90ApplyWeightPreset = function (preset) {
        const ctx = resolveActivePaketContext();
        if (!ctx || !state.weightDraft) return;

        const qs = ctx.paket.questions || [];
        const activeObj = qs.filter(q => q.statusKhusus !== 'anulir' && String(q.tipe).toUpperCase() !== 'UR');
        const activeUr  = qs.filter(q => q.statusKhusus !== 'anulir' && String(q.tipe).toUpperCase() === 'UR');

        qs.forEach(q => {
            if (q.statusKhusus === 'anulir') {
                state.weightDraft.weightsMap[q.id] = 0;
                return;
            }
            const t = String(q.tipe || 'PG').toUpperCase();
            const lv = String(q.level || 'L2').toUpperCase();
            let w = 1;

            if (preset === 'standar') {
                w = t === 'UR' ? 3 : (t === 'IS' || t === 'PGK' || t === 'JD' ? 2 : 1);
            } else if (preset === 'hots') {
                w = lv.includes('L3') ? 3 : (lv.includes('L1') ? 1 : 2);
            } else if (preset === 'pct6040' || preset === 'pct7030') {
                const pObj = preset === 'pct6040' ? 60 : 70;
                const pUr  = 100 - pObj;
                if (t === 'UR') w = activeUr.length > 0 ? Math.round((pUr / activeUr.length) * 10) / 10 : 3;
                else w = activeObj.length > 0 ? Math.round((pObj / activeObj.length) * 10) / 10 : 1;
            }
            state.weightDraft.weightsMap[q.id] = w;
            const inp = document.querySelector(`.ac90-w-inp[data-qid="${q.id}"]`);
            if (inp) inp.value = String(w);
        });

        updateWeightSimulationUI();
    };

    window.ac90CommitWeights = function () {
        if (!state.weightDraft) return;
        const { classId, paketId, weightsMap } = state.weightDraft;
        const c = core();
        const pakets = c.getClassPackages(classId);
        const paket = pakets.find(p => p.id === paketId);
        if (!paket) return;

        const tests = getAllTests();
        const linkedTest = tests.find(t => t.id === paket.linkedCbtTestId || t.paketId === paket.id) || null;
        const students = c.getStudentsForClass(classId);

        // Skalakan skor tiap siswa secara proporsional sesuai perubahan bobot (0 tetap 0, penuh tetap penuh!)
        const scores = paket.scores || {};
        (paket.questions || []).forEach(q => {
            const oldB = Number(q.bobot) || 0;
            const newB = Math.max(0, Number(weightsMap[q.id] ?? oldB));
            if (oldB === newB) return;

            Object.keys(scores).forEach(sid => {
                const rawV = scores[sid]?.[q.id];
                if (rawV === undefined || rawV === null || rawV === '') return;
                const ratio = oldB > 0 ? Math.max(0, Math.min(1, Number(rawV) / oldB)) : 0;
                const scaled = Math.round(ratio * newB * 10) / 10;
                scores[sid][q.id] = Number.isInteger(scaled) ? scaled : scaled;
            });

            q.bobot = newB;
            if (linkedTest) {
                const tq = (linkedTest.questions || []).find(x => x.paketQuestionId === q.id || Number(x.nomor) === Number(q.no));
                if (tq) tq.bobot = newB;
            }
        });

        paket.updatedAt = new Date().toISOString();
        cascadeRecalculateToTestAndRekap(classId, paket, linkedTest, students);
        c.saveClassPackages(classId, pakets);
        if (linkedTest) saveAllTests(tests);

        window.ac90TutupModal();
        if (typeof showToast === 'function') showToast('⚖️ Bobot baru diterapkan — seluruh nilai di Analisis, Rekap & Portal Siswa otomatis diperbarui!', 'success');
        refreshWorkspaceNow(paketId);
    };

    // =========================================================
    // 7. AKSI KENDALI SESI LIVE & LENCANA DINAMIS SIDEBAR (79)
    // =========================================================
    function refreshWorkspaceNow(paketId) {
        state.lastDeckSig = '';
        if (window._al82State) window._al82State.lastHubSig = '';
        if (window._rt83State) window._rt83State.lastAnalisisSig = '';
        if (typeof window._ac90OrigAn73Route === 'function') {
            window._ac90OrigAn73Route(`/guru/analisis-nilai/${encodeURIComponent(paketId)}`);
        }
        setTimeout(() => {
            injectActiveConsoleDeck();
            updateSidebarLivePill();
        }, 80);
    }

    window.ac90OpenTestSession = function (paketId) {
        if (!paketId) return;
        state.forceStandby = false;
        state.manualLuringMode = false;
        document.body.classList.remove('ac90-standby-active');
        const route = `/guru/analisis-nilai/${encodeURIComponent(paketId)}`;
        if (typeof navigateTo === 'function') navigateTo(route);
        else window.location.hash = '#' + route;
    };

    window.ac90OpenManualLuring = function () {
        state.forceStandby = false;
        state.manualLuringMode = true;
        document.body.classList.remove('ac90-standby-active');
        if (typeof window._ac90OrigAn73Route === 'function') {
            window._ac90OrigAn73Route('/guru/analisis-nilai');
        }
        setTimeout(injectActiveConsoleDeck, 120);
    };

    window.ac90BackToStandby = function () {
        state.forceStandby = true;
        state.manualLuringMode = false;
        if (getHashPath().toLowerCase() !== '/guru/analisis-nilai') {
            if (typeof navigateTo === 'function') navigateTo('/guru/analisis-nilai');
            else window.location.hash = '#/guru/analisis-nilai';
        } else {
            renderStandbyConsole();
        }
    };

    window.ac90AddDuration = function (testId, addMinutes) {
        const tests = getAllTests();
        const t = tests.find(x => x.id === testId);
        if (!t) return;
        t.durasiMenit = (Number(t.durasiMenit) || 45) + Number(addMinutes || 10);
        t.updatedAt = new Date().toISOString();
        saveAllTests(tests);
        if (typeof showToast === 'function') showToast(`⏱️ Durasi tes ditambah +${addMinutes} menit (Total: ${t.durasiMenit} menit).`, 'success');
        state.lastDeckSig = '';
        injectActiveConsoleDeck();
    };

    window.ac90ToggleTestActive = function (testId, activeFlag) {
        const tests = getAllTests();
        const t = tests.find(x => x.id === testId);
        if (!t) return;
        t.active = Boolean(activeFlag);
        t.updatedAt = new Date().toISOString();
        saveAllTests(tests);
        if (typeof showToast === 'function') {
            showToast(t.active ? '▶️ Sesi tes dibuka kembali untuk siswa.' : '⏸️ Sesi tes ditutup sementara.', 'info');
        }
        state.lastDeckSig = '';
        injectActiveConsoleDeck();
        updateSidebarLivePill();
    };

    window.ac90FinishAndFinalizeTest = function (classId, paketId, testId) {
        if (!confirm('Akhiri sesi tes ini sekarang & finalisasi nilai ke Rekap Penilaian?\n\nSiswa yang belum mengumpulkan tidak lagi bisa masuk mengerjakan (kecuali Anda buka izin ulang).')) return;
        const tests = getAllTests();
        const t = tests.find(x => x.id === testId);
        if (t) {
            t.active = false;
            t.endedAt = new Date().toISOString();
            t.updatedAt = t.endedAt;
            saveAllTests(tests);
        }

        if (typeof window.rt83SyncNowAndNotify === 'function') {
            window.rt83SyncNowAndNotify(classId, paketId);
        } else if (typeof showToast === 'function') {
            showToast('✅ Sesi tes diakhiri & nilai difinalisasi ke Rekap Penilaian!', 'success');
        }
        state.lastDeckSig = '';
        injectActiveConsoleDeck();
        updateSidebarLivePill();
    };

    // Perbarui lencana Sidebar Tahap 79 untuk menu Analisis Nilai & Bobot (🟢 LIVE / Standby)
    function updateSidebarLivePill() {
        const sb = document.getElementById('gp79-sidebar');
        if (!sb) return;
        const meta = getTeacherMeta();
        if (!meta) return;

        const activeCount = getScopedTests(meta).active.length;
        const navBtn = Array.from(sb.querySelectorAll('.gp79-nav-item')).find(btn =>
            (btn.getAttribute('onclick') || '').includes("'analisis'")
        );
        if (!navBtn) return;

        let pill = navBtn.querySelector('.gp79-nav-pill');
        if (!pill) {
            pill = document.createElement('span');
            pill.className = 'gp79-nav-pill';
            navBtn.appendChild(pill);
        }

        if (activeCount > 0) {
            const lbl = activeCount > 1 ? `LIVE ${activeCount}` : 'LIVE';
            if (pill.textContent !== lbl || !pill.classList.contains('ac90-sb-live')) {
                pill.textContent = lbl;
                pill.className = 'gp79-nav-pill ac90-sb-live';
            }
        } else {
            if (pill.textContent !== 'Standby' || !pill.classList.contains('ac90-sb-standby')) {
                pill.textContent = 'Standby';
                pill.className = 'gp79-nav-pill ac90-sb-standby';
            }
        }
    }

    // =========================================================
    // 8. HOOK ROUTER SIKLUS HIDUP (STANDBY VS LIVE VS ARSIP)
    // =========================================================
    function handleAnalisisLifecycleRoute(path) {
        const clean = String(path || '').trim();
        const low = clean.toLowerCase();
        if (!low.startsWith('/guru/analisis-nilai')) {
            document.body.classList.remove('ac90-standby-active');
            return false;
        }

        const isBaseRoute = low === '/guru/analisis-nilai' || low === '/guru/analisis-nilai/';
        const meta = getTeacherMeta();
        if (!meta) return false;

        if (isBaseRoute && !state.manualLuringMode) {
            const scoped = getScopedTests(meta);
            if (state.forceStandby || scoped.active.length === 0) {
                return renderStandbyConsole();
            }
            // Ada tes aktif -> otomatis masuk ke ruang kendali tes aktif terbaru!
            const targetTest = scoped.active[0];
            document.body.classList.remove('ac90-standby-active');
            const targetRoute = targetTest.paketId
                ? `/guru/analisis-nilai/${encodeURIComponent(targetTest.paketId)}`
                : '/guru/analisis-nilai';
            const res = typeof window._ac90OrigAn73Route === 'function'
                ? window._ac90OrigAn73Route(targetRoute)
                : false;
            setTimeout(injectActiveConsoleDeck, 90);
            return res;
        }

        document.body.classList.remove('ac90-standby-active');
        const res = typeof window._ac90OrigAn73Route === 'function'
            ? window._ac90OrigAn73Route(clean)
            : false;
        setTimeout(injectActiveConsoleDeck, 90);
        return res;
    }

    function installLifecycleHooks() {
        if (state.hooksInstalled) return;
        if (typeof window.an73HandleRoute !== 'function') return;

        window._ac90OrigAn73Route = window.an73HandleRoute;
        window.an73HandleRoute = function (path) {
            return handleAnalisisLifecycleRoute(path);
        };

        // Klik menu sidebar "Analisis Nilai & Bobot" otomatis reset forceStandby agar tes LIVE langsung terbuka
        document.addEventListener('click', (event) => {
            const btn = event.target?.closest?.('.gp79-nav-item');
            if (btn && (btn.getAttribute('onclick') || '').includes("'analisis'")) {
                state.forceStandby = false;
                state.manualLuringMode = false;
            }
        }, true);

        state.hooksInstalled = true;
    }

    window.addEventListener('hashchange', () => {
        const p = getHashPath().toLowerCase();
        if (!p.startsWith('/guru/analisis-nilai')) {
            document.body.classList.remove('ac90-standby-active');
            state.lastDeckSig = '';
        }
        setTimeout(() => {
            updateSidebarLivePill();
            if (getHashPath().toLowerCase().startsWith('/guru/analisis-nilai')) {
                injectActiveConsoleDeck();
            }
        }, 160);
    });

    window.addEventListener('DOMContentLoaded', () => {
        installLifecycleHooks();

        const sbObsTarget = document.body;
        if (sbObsTarget && typeof MutationObserver !== 'undefined') {
            let t = 0;
            const obs = new MutationObserver(() => {
                if (!state.hooksInstalled) installLifecycleHooks();
                if (t) clearTimeout(t);
                t = setTimeout(() => {
                    updateSidebarLivePill();
                    const p = getHashPath().toLowerCase();
                    if (p.startsWith('/guru/analisis-nilai') && !document.body.classList.contains('ac90-standby-active')) {
                        if (!document.getElementById('ac90-console-deck')) {
                            state.lastDeckSig = '';
                            injectActiveConsoleDeck();
                        }
                    }
                }, 180);
            });
            obs.observe(sbObsTarget, { childList: true, subtree: true });
        }

        setTimeout(() => {
            installLifecycleHooks();
            updateSidebarLivePill();
            const p = getHashPath();
            if (p.toLowerCase().startsWith('/guru/analisis-nilai')) {
                handleAnalisisLifecycleRoute(p);
            }
        }, 480);
    });
})();