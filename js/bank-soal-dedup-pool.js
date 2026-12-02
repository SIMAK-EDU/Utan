/* =========================================================
   TAHAP 86: BANK SOAL ANTI-DUPLIKAT OTOMATIS & QUESTION POOL
   SOAL UNIK ANTAR-SISWA (js/bank-soal-dedup-pool.js)
   - NON-DESTRUKTIF: MEMBUNGKUS BANK SOAL (78), CBT (82/84), REKAP (83)
   - AUTO-DEDUP (EXACT FINGERPRINT + SIMILARITY >= 88%) + TOMBSTONE (81)
   - CEGAH DUPLIKAT INTERNAL NASKAH & PERINGATAN SOAL LAMA LINTAS TES
   - MODE QUESTION POOL: KUOTA TAMPIL PER JENIS + ROTASI ANTAR-SISWA
   - KALKULASI NILAI AKURAT BERDASAR BUTIR SOAL YANG DITERIMA SISWA
   - DIAGNOSTIK 1-BARIS DI CONSOLE: dd86InspectPool()
   ========================================================= */

(function initBankSoalDedupPoolTahap86() {
    if (window._dd86Initialized) return;
    window._dd86Initialized = true;

    const TOMBSTONE_KEY = 'guru_item_bank_deleted_v1';
    const SIMILARITY_THRESHOLD = 0.88;

    const state = {
        hooksInstalled: false,
        lastDedupCount: 0,
        lastDedupAt: 0,
        dedupRunning: false,
        lastBarSig: ''
    };
    window._dd86State = state;

    // =========================================================
    // 1. HELPER NORMALISASI, SIDIK JARI SOAL & KEMIRIPAN TEKS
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

    function normalizeQuestionText(str) {
        return String(str || '')
            .toLowerCase()
            .replace(/^\s*(?:no\.?\s*)?\d+\s*[.)\-:]\s*/i, '') // hapus nomor soal di awal
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function buildItemFingerprint(it) {
        if (!it || typeof it !== 'object') return '';
        const tipe = String(it.tipe || 'PG').toUpperCase();
        const qNorm = normalizeQuestionText(it.pertanyaan);
        const stimNorm = normalizeQuestionText(it.stimulus);
        const opsiNorm = Array.isArray(it.opsi)
            ? it.opsi.map(normalizeQuestionText).filter(Boolean).sort().join('|')
            : '';

        // Untuk soal murni gambar tanpa teks pertanyaan, bedakan berdasarkan ID gambar/SVG
        if (!qNorm && !stimNorm) {
            const mediaId = it.imageFileId || (it.svgMarkup ? `svg_${it.svgMarkup.length}_${it.svgMarkup.slice(0, 60)}` : '');
            if (!mediaId) return '';
            return `${tipe}::MEDIA::${mediaId}`;
        }

        return `${tipe}::${stimNorm}::${qNorm}::${opsiNorm}`;
    }

    function buildTokenSet(str) {
        const toks = normalizeQuestionText(str).split(' ').filter(w => w.length >= 2);
        const set = new Set();
        for (let i = 0; i < toks.length; i++) {
            set.add(toks[i]);
            if (i < toks.length - 1) set.add(`${toks[i]}_${toks[i + 1]}`);
        }
        return set;
    }

    function computeQuestionSimilarity(itA, itB) {
        if (!itA || !itB) return 0;
        if (String(itA.tipe || 'PG').toUpperCase() !== String(itB.tipe || 'PG').toUpperCase()) return 0;

        const fpA = buildItemFingerprint(itA);
        const fpB = buildItemFingerprint(itB);
        if (fpA && fpB && fpA === fpB) return 1;

        const textA = `${itA.stimulus || ''} ${itA.pertanyaan || ''}`.trim();
        const textB = `${itB.stimulus || ''} ${itB.pertanyaan || ''}`.trim();
        const normA = normalizeQuestionText(textA);
        const normB = normalizeQuestionText(textB);

        if (normA.length < 18 || normB.length < 18) {
            // Soal pendek (misal "2 + 3 = ...") hanya dianggap duplikat jika teks + opsi persis sama
            return (normA && normA === normB && fpA === fpB) ? 1 : 0;
        }
        if (normA === normB) return 1;

        const setA = buildTokenSet(normA);
        const setB = buildTokenSet(normB);
        if (setA.size < 3 || setB.size < 3) return 0;

        let inter = 0;
        setA.forEach(t => { if (setB.has(t)) inter++; });
        const union = setA.size + setB.size - inter;
        return union > 0 ? inter / union : 0;
    }

    // Skor kelengkapan butir soal: pertahankan versi terbaik saat menggabungkan duplikat
    function scoreItemQuality(it) {
        let s = 0;
        if (Array.isArray(it.usageHistory) && it.usageHistory.length > 0) s += 40 + it.usageHistory.length * 5;
        if (it.imageFileId || it.imageDataUrl) s += 20;
        if (it.svgMarkup) s += 15;
        if (it.pembahasan && String(it.pembahasan).trim()) s += 10;
        if (it.indikator && String(it.indikator).trim()) s += 8;
        if (it.tp && String(it.tp).trim()) s += 6;
        if (it.kunci && String(it.kunci).trim()) s += 10;
        if (Array.isArray(it.opsi) && it.opsi.length >= 4) s += 6;
        if (it.sharedToSchool) s += 5;
        if (it.source === 'manual') s += 4;
        return s;
    }

    function mergeUsageHistory(keeper, dup) {
        const a = Array.isArray(keeper.usageHistory) ? keeper.usageHistory : [];
        const b = Array.isArray(dup.usageHistory) ? dup.usageHistory : [];
        if (b.length === 0) return;
        const seen = new Set(a.map(u => `${u.testId || ''}|${u.paketId || ''}|${u.tanggal || ''}|${u.judul || ''}`));
        b.forEach(u => {
            const k = `${u.testId || ''}|${u.paketId || ''}|${u.tanggal || ''}|${u.judul || ''}`;
            if (!seen.has(k)) {
                a.push(u);
                seen.add(k);
            }
        });
        keeper.usageHistory = a;
    }

    function addTombstonesForRemoved(removedItems) {
        const uids = (removedItems || []).map(x => x && x.sourceUid).filter(Boolean);
        if (uids.length === 0) return;
        try {
            let prev = [];
            if (typeof window.bk78ReadKey === 'function') {
                prev = window.bk78ReadKey(TOMBSTONE_KEY, []);
            } else {
                const raw = localStorage.getItem('edusmart_' + TOMBSTONE_KEY);
                prev = raw ? JSON.parse(raw) : [];
            }
            const set = new Set(Array.isArray(prev) ? prev : []);
            uids.forEach(u => set.add(u));
            const next = Array.from(set).slice(-2500);
            if (typeof window.bk78WriteKey === 'function') {
                window.bk78WriteKey(TOMBSTONE_KEY, next);
            } else {
                localStorage.setItem('edusmart_' + TOMBSTONE_KEY, JSON.stringify(next));
            }
        } catch (e) {}
    }

    // =========================================================
    // 2. MESIN PEMBERSIH DUPLIKAT OTOMATIS BANK SOAL
    // =========================================================
    function runAutoDedupBankSoal(opts = {}) {
        if (state.dedupRunning) return { removed: 0, totalAfter: 0 };
        if (typeof window.bk78GetAllItems !== 'function' || typeof window.bk78SaveAllItems !== 'function') {
            return { removed: 0, totalAfter: 0 };
        }

        state.dedupRunning = true;
        try {
            const items = window.bk78GetAllItems();
            if (!Array.isArray(items) || items.length < 2) {
                return { removed: 0, totalAfter: items.length || 0 };
            }

            // Urutkan sementara berdasar kualitas tertinggi agar yang terbaik selalu jadi "keeper"
            const ranked = items
                .map((it, origIdx) => ({ it, origIdx, quality: scoreItemQuality(it) }))
                .sort((a, b) => b.quality - a.quality || a.origIdx - b.origIdx);

            const keepersByBucket = new Map(); // `${classId}|${mapel}|${tipe}` -> Array<item>
            const keptList = [];
            const removedList = [];
            const removedIdSet = new Set();

            ranked.forEach(({ it }) => {
                if (!it || typeof it !== 'object') return;
                const bucketKey = `${it.classId || ''}|${String(it.mapel || '').toLowerCase()}|${String(it.tipe || 'PG').toUpperCase()}`;
                if (!keepersByBucket.has(bucketKey)) keepersByBucket.set(bucketKey, []);
                const bucket = keepersByBucket.get(bucketKey);

                const duplicateOf = bucket.find(existing => computeQuestionSimilarity(existing, it) >= SIMILARITY_THRESHOLD);
                if (duplicateOf) {
                    mergeUsageHistory(duplicateOf, it);
                    if (!duplicateOf.pembahasan && it.pembahasan) duplicateOf.pembahasan = it.pembahasan;
                    if (!duplicateOf.indikator && it.indikator) duplicateOf.indikator = it.indikator;
                    if (!duplicateOf.svgMarkup && it.svgMarkup) duplicateOf.svgMarkup = it.svgMarkup;
                    if (!duplicateOf.imageFileId && it.imageFileId) {
                        duplicateOf.imageFileId = it.imageFileId;
                        duplicateOf.imageDataUrl = it.imageDataUrl || '';
                    }
                    removedList.push(it);
                    if (it.id) removedIdSet.add(it.id);
                } else {
                    bucket.push(it);
                    keptList.push(it);
                }
            });

            if (removedList.length > 0) {
                // Pertahankan urutan kronologis terbaru di atas
                keptList.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
                addTombstonesForRemoved(removedList);
                window.bk78SaveAllItems(keptList);

                if (window._bk78State && Array.isArray(window._bk78State.selectedIds)) {
                    window._bk78State.selectedIds = window._bk78State.selectedIds.filter(id => !removedIdSet.has(id));
                }

                state.lastDedupCount = removedList.length;
                state.lastDedupAt = Date.now();

                if (!opts.silent && typeof window.showToast === 'function') {
                    window.showToast(`🧹 Anti-Duplikat: ${removedList.length} soal ganda otomatis dibersihkan (versi terbaik dipertahankan).`, 'success');
                }
            } else if (opts.notifyZero && typeof window.showToast === 'function') {
                window.showToast(`✅ Bank Soal bersih — tidak ditemukan soal ganda dari ${items.length} butir.`, 'info');
            }

            return { removed: removedList.length, totalAfter: keptList.length };
        } finally {
            state.dedupRunning = false;
        }
    }

    // Deduplikasi daftar soal terpilih sebelum diterbitkan sebagai 1 naskah tes
    function deduplicateItemList(list) {
        const clean = [];
        (list || []).forEach(it => {
            if (!it) return;
            const dup = clean.some(ex => computeQuestionSimilarity(ex, it) >= SIMILARITY_THRESHOLD);
            if (!dup) clean.push(it);
        });
        return clean;
    }

    // =========================================================
    // 3. ENGINE QUESTION POOL: PEMBAGIAN SOAL UNIK ANTAR-SISWA
    // =========================================================
    function getAllTestsSafe() {
        if (typeof window.bk78GetAllTests === 'function') return window.bk78GetAllTests();
        try {
            const raw = localStorage.getItem('edusmart_guru_cbt_tests_v1');
            const p = raw ? JSON.parse(raw) : [];
            return Array.isArray(p) ? p : [];
        } catch (e) {
            return [];
        }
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

    function hashSeed32(str) {
        let h = 2166136261 >>> 0;
        const s = String(str || 'pool');
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return h >>> 0;
    }

    function makeRng(seedStr) {
        let a = hashSeed32(seedStr) || 987654;
        return function () {
            a |= 0;
            a = (a + 0x6D2B79F5) | 0;
            let t = Math.imul(a ^ (a >>> 15), 1 | a);
            t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    function shuffleWithRng(arr, rng) {
        const out = [...arr];
        for (let i = out.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            [out[i], out[j]] = [out[j], out[i]];
        }
        return out;
    }

    // Pilih subset soal unik untuk seorang siswa memakai Rotasi Berimbang (minim soal sama antar-siswa berdekatan)
    function selectUniquePoolSubsetForStudent(test, studentId) {
        const allQs = deduplicateItemList(test?.questions || []);
        const cfg = test?.poolConfig;
        if (!cfg || !cfg.enabled || !cfg.quotas) return allQs;

        // Jika siswa ini sudah pernah dikunci daftar soalnya, pakai yang sama persis agar konsisten
        const lockedIds = test.assignedMap?.[studentId];
        if (Array.isArray(lockedIds) && lockedIds.length > 0) {
            const byId = new Map(allQs.map(q => [q.id, q]));
            const restored = lockedIds.map(id => byId.get(id)).filter(Boolean);
            if (restored.length > 0) return restored;
        }

        // Tentukan indeks rotasi siswa dari daftar kelas (atau hash stabil jika tidak di roster)
        const c = core();
        const students = c && test.classId ? c.getStudentsForClass(test.classId) : [];
        let slotIdx = students.findIndex(sw => String(sw.id) === String(studentId));
        if (slotIdx < 0) slotIdx = hashSeed32(`${test.id}_${studentId}`) % 97;

        const typeOrder = ['PG', 'PGK', 'BS', 'JD', 'IS', 'UR'];
        const picked = [];

        typeOrder.forEach(tipe => {
            const bucket = allQs.filter(q => String(q.tipe || 'PG').toUpperCase() === tipe);
            if (bucket.length === 0) return;

            const quotaRaw = cfg.quotas[tipe];
            const quota = quotaRaw === undefined ? bucket.length : Math.max(0, Math.min(bucket.length, parseInt(quotaRaw, 10) || 0));
            if (quota <= 0) return;
            if (quota >= bucket.length) {
                picked.push(...bucket);
                return;
            }

            // Permutasi dasar per tes + geseran rotasi sebesar (slotIdx * quota) agar siswa bertetangga berbeda total
            const basePerm = shuffleWithRng(bucket, makeRng(`${test.id}_BASE_${tipe}`));
            const startOffset = (slotIdx * quota) % basePerm.length;
            const roundNo = Math.floor((slotIdx * quota) / basePerm.length);
            const activePerm = roundNo === 0
                ? basePerm
                : shuffleWithRng(basePerm, makeRng(`${test.id}_R${roundNo}_${tipe}`));

            const chosen = [];
            const chosenIds = new Set();
            for (let k = 0; k < quota; k++) {
                const candidate = activePerm[(startOffset + k) % activePerm.length];
                if (candidate && !chosenIds.has(candidate.id)) {
                    chosen.push(candidate);
                    chosenIds.add(candidate.id);
                }
            }
            picked.push(...chosen);
        });

        return picked.length > 0 ? picked : allQs;
    }

    // Hitung ulang nilai final siswa di Rekap Tanggal khusus tes Question Pool (hanya dari soal yang diterima siswa!)
    function syncPooledStudentScoreToRekap(test, studentId) {
        if (!test?.poolConfig?.enabled || !test.classId || !test.paketId) return;
        const sub = test.submissions?.[studentId];
        if (!sub) return;

        const c = core();
        const pakets = c ? c.getClassPackages(test.classId) : [];
        const paket = pakets.find(p => p.id === test.paketId);
        if (!paket) return;

        const assignedPaketQIds = Array.isArray(sub.assignedPaketQIds) && sub.assignedPaketQIds.length > 0
            ? new Set(sub.assignedPaketQIds)
            : null;
        if (!assignedPaketQIds) return;

        const stuRow = paket.scores?.[studentId] || {};
        let earned = 0;
        let maxSkor = 0;
        let pendingEssay = 0;

        (paket.questions || []).forEach(pq => {
            if (!assignedPaketQIds.has(pq.id)) return;
            const b = Number(pq.bobot) || 1;
            const v = stuRow[pq.id];
            const isUr = String(pq.tipe || '').toUpperCase() === 'UR';
            if (v !== undefined && v !== null && v !== '') {
                earned += Number(v) || 0;
                maxSkor += b;
            } else if (isUr) {
                pendingEssay++;
            } else {
                maxSkor += b;
            }
        });

        const trueNilai = maxSkor > 0 ? Math.round((earned * 100) / maxSkor) : 0;

        // Perbarui record submission CBT
        sub.totalSkor = earned;
        sub.maxSkor = maxSkor;
        sub.essayPendingCount = pendingEssay;
        sub.isFinal = pendingEssay === 0;
        sub.nilai = trueNilai;

        // Perbarui juga entri Rekap Tanggal (Tahap 83) agar angka di Rekap & Portal Siswa 100% akurat
        try {
            const rawLedgers = typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function'
                ? EduDB.getRaw('guru_rekap_tanggal_v1', {})
                : JSON.parse(localStorage.getItem('edusmart_guru_rekap_tanggal_v1') || '{}');
            const ledger = rawLedgers?.[test.classId];
            const entry = Array.isArray(ledger?.entries)
                ? ledger.entries.find(e => e.sourcePaketId === test.paketId)
                : null;
            if (entry) {
                if (!entry.grades) entry.grades = {};
                const prev = entry.grades[studentId] || {};
                const rem = prev.remedial !== undefined && prev.remedial !== null ? Number(prev.remedial) : null;
                let finalVal = trueNilai;
                if (rem !== null) {
                    const pol = ledger.policy || 'max';
                    const kktp = Number(entry.kktpAmbang) || 75;
                    if (pol === 'kktp') finalVal = Math.round(Math.max(trueNilai, Math.min(rem, kktp)));
                    else if (pol === 'avg') finalVal = Math.round((trueNilai + rem) / 2);
                    else finalVal = Math.round(Math.max(trueNilai, rem));
                }
                entry.grades[studentId] = {
                    ...prev,
                    orig: trueNilai,
                    final: finalVal,
                    pendingEssay,
                    executedAt: sub.submittedAt || prev.executedAt || new Date().toISOString()
                };
                entry.syncedAt = new Date().toISOString();
                if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
                    EduDB.setRaw('guru_rekap_tanggal_v1', rawLedgers);
                } else {
                    localStorage.setItem('edusmart_guru_rekap_tanggal_v1', JSON.stringify(rawLedgers));
                }
            }
        } catch (e) {}
    }

    // =========================================================
    // 4. WRAPPER NON-DESTRUKTIF BANK SOAL (78) & CBT (82/83/84)
    // =========================================================
    function installDedupAndPoolHooks() {
        if (state.hooksInstalled) return;
        if (typeof window.bk78SyncFromAiAndPdfBanks !== 'function') return;

        // A. Auto-dedup setiap selesai tarik soal dari AI / Upload PDF
        const origSync = window.bk78SyncFromAiAndPdfBanks;
        window.bk78SyncFromAiAndPdfBanks = function (...args) {
            const added = origSync.apply(this, args);
            if (added > 0 || !state.lastDedupAt) {
                runAutoDedupBankSoal({ silent: added === 0 });
            }
            return added;
        };

        // B. Cegah duplikat saat guru menambah soal manual baru
        if (typeof window.bk78SimpanManualItem === 'function' && !window.bk78SimpanManualItem._isDd86Wrapped) {
            const origManual = window.bk78SimpanManualItem;
            window.bk78SimpanManualItem = function (event, editId) {
                if (!editId) {
                    const tipe = document.getElementById('bk78-m-tipe')?.value || 'PG';
                    const mapel = document.getElementById('bk78-m-mapel')?.value || 'Umum';
                    const qText = (document.getElementById('bk78-m-q')?.value || '').trim();
                    const stim = (document.getElementById('bk78-m-stim')?.value || '').trim();
                    const opsi = (tipe === 'PG' || tipe === 'PGK')
                        ? [0, 1, 2, 3].map(i => (document.getElementById(`bk78-m-op-${i}`)?.value || '').trim()).filter(Boolean)
                        : [];
                    const probe = { tipe, mapel, pertanyaan: qText, stimulus: stim, opsi };
                    const cid = window._bk78State?.selectedClassId || '';
                    const dup = (window.bk78GetAllItems() || []).find(ex =>
                        ex.classId === cid &&
                        String(ex.mapel || '').toLowerCase() === String(mapel).toLowerCase() &&
                        computeQuestionSimilarity(ex, probe) >= SIMILARITY_THRESHOLD
                    );
                    if (dup) {
                        event.preventDefault();
                        if (typeof window.showToast === 'function') {
                            window.showToast('🛡️ Soal yang sama/mirip sudah ada di Gudang Bank Soal. Penyimpanan dibatalkan agar tidak ganda.', 'warning');
                        }
                        return;
                    }
                }
                const res = origManual.apply(this, arguments);
                setTimeout(() => runAutoDedupBankSoal({ silent: false }), 60);
                return res;
            };
            window.bk78SimpanManualItem._isDd86Wrapped = true;
        }

        // C. Cegah AI Twin Clone menyimpan soal yang kebetulan identik dengan induknya
        if (typeof window.bk78CloneTwinWithAI === 'function' && !window.bk78CloneTwinWithAI._isDd86Wrapped) {
            const origClone = window.bk78CloneTwinWithAI;
            window.bk78CloneTwinWithAI = async function (...args) {
                const res = await origClone.apply(this, args);
                const dedup = runAutoDedupBankSoal({ silent: true });
                if (dedup.removed > 0 && typeof window.showToast === 'function') {
                    window.showToast('🛡️ Variasi AI terdeteksi terlalu mirip dengan soal asli & dibersihkan otomatis. Klik Soal Kembar lagi untuk variasi baru.', 'warning');
                    if (typeof window.renderHalamanBankSoal === 'function') window.renderHalamanBankSoal();
                }
                return res;
            };
            window.bk78CloneTwinWithAI._isDd86Wrapped = true;
        }

        // D. Bersihkan duplikat internal sebelum soal terpilih diterbitkan
        if (typeof window.bk78GetSelectedItemsOrdered === 'function' && !window.bk78GetSelectedItemsOrdered._isDd86Wrapped) {
            const origGetSel = window.bk78GetSelectedItemsOrdered;
            window.bk78GetSelectedItemsOrdered = function () {
                const list = origGetSel.apply(this, arguments);
                return deduplicateItemList(list);
            };
            window.bk78GetSelectedItemsOrdered._isDd86Wrapped = true;
        }

        // E. Sisipkan Pengaturan "🎲 Mode Question Pool" ke Modal Terbitkan Tes (78)
        if (typeof window.bk78BukaModalTerbitkan === 'function' && !window.bk78BukaModalTerbitkan._isDd86Wrapped) {
            const origOpenPub = window.bk78BukaModalTerbitkan;
            window.bk78BukaModalTerbitkan = function (...args) {
                const res = origOpenPub.apply(this, args);
                setTimeout(injectQuestionPoolControlsIntoModal, 45);
                return res;
            };
            window.bk78BukaModalTerbitkan._isDd86Wrapped = true;
        }

        // F. Simpan konfigurasi poolConfig saat proses Terbitkan Tes (78)
        if (typeof window.bk78ProsesTerbitkanTes === 'function' && !window.bk78ProsesTerbitkanTes._isDd86Wrapped) {
            const origPub = window.bk78ProsesTerbitkanTes;
            window.bk78ProsesTerbitkanTes = function (event) {
                const poolEnabled = Boolean(document.getElementById('dd86-pool-enable')?.checked);
                const quotas = {};
                let totalDisplay = 0;
                if (poolEnabled) {
                    document.querySelectorAll('.dd86-quota-inp').forEach(inp => {
                        const tipe = inp.dataset.tipe;
                        const max = parseInt(inp.max, 10) || 0;
                        const val = Math.max(0, Math.min(max, parseInt(inp.value, 10) || 0));
                        if (tipe) {
                            quotas[tipe] = val;
                            totalDisplay += val;
                        }
                    });
                    if (totalDisplay <= 0) {
                        event.preventDefault();
                        if (typeof window.showToast === 'function') {
                            window.showToast('Atur minimal 1 soal tampil per siswa untuk Mode Question Pool.', 'warning');
                        }
                        return;
                    }
                }

                const prevTopTestId = getAllTestsSafe()[0]?.id || '';
                const res = origPub.apply(this, arguments);

                if (poolEnabled) {
                    const tests = getAllTestsSafe();
                    if (tests[0] && tests[0].id !== prevTopTestId) {
                        tests[0].poolConfig = {
                            enabled: true,
                            quotas,
                            totalDisplay,
                            totalPool: (tests[0].questions || []).length
                        };
                        tests[0].assignedMap = {};
                        // Pastikan acak soal & acak opsi aktif untuk efektivitas anti-contek maksimal
                        tests[0].shuffleQuestions = true;
                        saveAllTestsSafe(tests);
                        if (typeof window.showToast === 'function') {
                            window.showToast(`🎲 Mode Question Pool aktif: tiap siswa menerima ${totalDisplay} soal unik dari stok ${tests[0].questions.length} soal!`, 'success');
                        }
                    }
                }
                return res;
            };
            window.bk78ProsesTerbitkanTes._isDd86Wrapped = true;
        }

        // G. Bungkus bk78BuildShuffledVariant agar otomatis menerapkan Question Pool unik per siswa
        // (Otomatis bekerja baik saat siswa mulai tes di Tahap 78 maupun saat rekonsiliasi ulang di Tahap 84!)
        if (typeof window.bk78BuildShuffledVariant === 'function' && !window.bk78BuildShuffledVariant._isDd86Wrapped) {
            const origBuild = window.bk78BuildShuffledVariant;
            window.bk78BuildShuffledVariant = function (items, opts = {}) {
                let targetItems = deduplicateItemList(items || []);
                const seedStr = String(opts?.seed || '');
                const m = seedStr.match(/^(cbt_[^_]+_[^_]+)_(.+)$/);
                if (m) {
                    const testId = m[1];
                    const stuId = m[2];
                    const test = getAllTestsSafe().find(t => t.id === testId);
                    if (test?.poolConfig?.enabled) {
                        targetItems = selectUniquePoolSubsetForStudent(test, stuId);
                    }
                }
                return origBuild.call(this, targetItems, opts);
            };
            window.bk78BuildShuffledVariant._isDd86Wrapped = true;
        }

        // H. Kunci assignedMap[studentId] saat siswa memulai & mengumpulkan tes Question Pool
        if (typeof window.bk78StartStudentCbt === 'function' && !window.bk78StartStudentCbt._isDd86Wrapped) {
            const origStart = window.bk78StartStudentCbt;
            window.bk78StartStudentCbt = function (event, testId) {
                const res = origStart.apply(this, arguments);
                try {
                    const cbt = window._bk78State?.cbtSession;
                    if (cbt && cbt.testId === testId && Array.isArray(cbt.variantQuestions)) {
                        const tests = getAllTestsSafe();
                        const t = tests.find(x => x.id === testId);
                        if (t?.poolConfig?.enabled && cbt.studentId) {
                            if (!t.assignedMap) t.assignedMap = {};
                            if (!t.assignedMap[cbt.studentId]) {
                                t.assignedMap[cbt.studentId] = cbt.variantQuestions.map(q => q.id).filter(Boolean);
                                saveAllTestsSafe(tests);
                            }
                        }
                    }
                } catch (e) {}
                return res;
            };
            window.bk78StartStudentCbt._isDd86Wrapped = true;
        }

        if (typeof window.bk78SubmitStudentCbt === 'function' && !window.bk78SubmitStudentCbt._isDd86Wrapped) {
            const origSub = window.bk78SubmitStudentCbt;
            window.bk78SubmitStudentCbt = function (testId) {
                const cbtSnap = window._bk78State?.cbtSession
                    ? {
                        studentId: window._bk78State.cbtSession.studentId,
                        assignedQIds: (window._bk78State.cbtSession.variantQuestions || []).map(q => q.id).filter(Boolean),
                        assignedPaketQIds: (window._bk78State.cbtSession.variantQuestions || []).map(q => q.paketQuestionId).filter(Boolean)
                    }
                    : null;

                const res = origSub.apply(this, arguments);

                if (window._bk78State?.cbtSession?.finished && cbtSnap) {
                    try {
                        const tests = getAllTestsSafe();
                        const t = tests.find(x => x.id === testId);
                        if (t?.poolConfig?.enabled && t.submissions?.[cbtSnap.studentId]) {
                            t.submissions[cbtSnap.studentId].assignedQIds = cbtSnap.assignedQIds;
                            t.submissions[cbtSnap.studentId].assignedPaketQIds = cbtSnap.assignedPaketQIds;
                            if (!t.assignedMap) t.assignedMap = {};
                            t.assignedMap[cbtSnap.studentId] = cbtSnap.assignedQIds;
                            syncPooledStudentScoreToRekap(t, cbtSnap.studentId);
                            saveAllTestsSafe(tests);
                        }
                    } catch (e) {}
                }
                return res;
            };
            window.bk78SubmitStudentCbt._isDd86Wrapped = true;
        }

        // I. Saat guru memberi skor uraian pada tes Question Pool -> sinkron ulang nilai siswa secara presisi
        if (typeof window.al82SetEssayScore === 'function' && !window.al82SetEssayScore._isDd86Wrapped) {
            const origEssay = window.al82SetEssayScore;
            window.al82SetEssayScore = function (testId, classId, paketId, studentId) {
                const res = origEssay.apply(this, arguments);
                try {
                    const tests = getAllTestsSafe();
                    const t = tests.find(x => x.id === testId);
                    if (t?.poolConfig?.enabled && studentId) {
                        syncPooledStudentScoreToRekap(t, studentId);
                        saveAllTestsSafe(tests);
                    }
                } catch (e) {}
                return res;
            };
            window.al82SetEssayScore._isDd86Wrapped = true;
        }

        state.hooksInstalled = true;
    }

    // =========================================================
    // 5. UI TAMBAHAN: MODAL QUESTION POOL & BAR ANTI-DUPLIKAT
    // =========================================================
    function injectQuestionPoolControlsIntoModal() {
        const subbox = document.querySelector('#bk78-modal-root .ks-pf-subbox');
        if (!subbox || document.getElementById('dd86-pool-box')) return;

        const selected = typeof window.bk78GetSelectedItemsOrdered === 'function'
            ? window.bk78GetSelectedItemsOrdered()
            : [];
        if (selected.length < 2) return;

        // Hitung stok soal terpilih per jenis
        const countsByType = {};
        selected.forEach(it => {
            const t = String(it.tipe || 'PG').toUpperCase();
            countsByType[t] = (countsByType[t] || 0) + 1;
        });

        const usedCount = selected.filter(it => Array.isArray(it.usageHistory) && it.usageHistory.length > 0).length;
        const canSplit = Object.values(countsByType).some(c => c >= 2);
        const typeRows = Object.entries(countsByType);

        const box = document.createElement('div');
        box.id = 'dd86-pool-box';
        box.className = 'dd86-pool-box';
        box.innerHTML = `
            <div class="dd86-pool-head">
                <label class="an73-toggle-label" style="margin:0; font-weight:800; color:#1e3a8a;">
                    <input type="checkbox" id="dd86-pool-enable" ${!canSplit ? 'disabled' : ''}
                        onchange="window.dd86TogglePoolInputs(this.checked)">
                    <span>🎲 Mode Question Pool (Setiap Siswa Dapat Soal Berbeda)</span>
                </label>
                <span class="ks-group-chip">Stok: ${selected.length} soal</span>
            </div>
            <p class="dd86-pool-desc">
                Centang stok soal lebih banyak dari target tampil (misal pilih 20 PG, tampilkan 10 PG/siswa). Sistem otomatis membagi kombinasi soal unik agar siswa tidak mendapat soal yang sama.
            </p>
            ${usedCount > 0 ? `
                <div class="dd86-used-warn">
                    ⚠️ <strong>${usedCount} soal</strong> dari pilihan ini pernah dipakai pada tes sebelumnya.
                </div>
            ` : ''}

            <div id="dd86-pool-quotas-wrap" style="display:none; margin-top:8px;">
                <div class="dd86-quota-grid">
                    ${typeRows.map(([tipe, maxCnt]) => {
                        const recVal = maxCnt >= 4 ? Math.ceil(maxCnt / 2) : maxCnt;
                        return `
                            <label class="dd86-quota-card">
                                <span>Tampil <strong>${esc(tipe)}</strong> / siswa</span>
                                <div style="display:flex; align-items:center; gap:5px;">
                                    <input type="number" class="form-control dd86-quota-inp"
                                        data-tipe="${esc(tipe)}" min="0" max="${maxCnt}" value="${recVal}"
                                        oninput="window.dd86UpdatePoolPreview()">
                                    <small>/ ${maxCnt}</small>
                                </div>
                            </label>
                        `;
                    }).join('')}
                </div>
                <div id="dd86-pool-preview" class="dd86-pool-preview"></div>
            </div>
        `;

        subbox.insertAdjacentElement('afterend', box);
        window.dd86UpdatePoolPreview();
    }

    window.dd86TogglePoolInputs = function (checked) {
        const wrap = document.getElementById('dd86-pool-quotas-wrap');
        if (wrap) wrap.style.display = checked ? 'block' : 'none';
        if (checked) window.dd86UpdatePoolPreview();
    };

    window.dd86UpdatePoolPreview = function () {
        const el = document.getElementById('dd86-pool-preview');
        if (!el) return;
        let totalTampil = 0;
        let totalStok = 0;
        const parts = [];
        document.querySelectorAll('.dd86-quota-inp').forEach(inp => {
            const max = parseInt(inp.max, 10) || 0;
            const val = Math.max(0, Math.min(max, parseInt(inp.value, 10) || 0));
            totalTampil += val;
            totalStok += max;
            if (val > 0) parts.push(`${val} ${inp.dataset.tipe}`);
        });

        const ratio = totalTampil > 0 ? (totalStok / totalTampil) : 1;
        const levelTxt = ratio >= 2
            ? '🛡️ Sangat Kuat (Siswa bertetangga mendapat paket soal berbeda total)'
            : (ratio > 1.25 ? '✅ Baik (Kombinasi soal bervariasi antar-siswa)' : 'ℹ️ Tambah stok soal di Bank Soal agar variasi makin besar');

        el.innerHTML = `Setiap siswa mengerjakan <strong>${totalTampil} soal</strong> (${esc(parts.join(' + ') || '0')}) dari stok ${totalStok} soal. <br>${levelTxt}`;
    };

    // Sisipkan tombol "🧹 Pindai Duplikat" di Header Bank Soal & tombol "🆕 Lepas Soal Lama" di Keranjang
    function injectBankSoalDedupUI() {
        const path = getHashPath().toLowerCase();
        if (!path.startsWith('/guru/bank-soal')) {
            state.lastBarSig = '';
            return;
        }

        // 1. Tombol Pindai & Hapus Duplikat di kartu kontrol atas Bank Soal
        const headBtnGroup = document.querySelector('#app .ks-pf-card .ks-pf-card-head > div:last-child');
        if (headBtnGroup && !document.getElementById('btn-dd86-dedup')) {
            const btn = document.createElement('button');
            btn.id = 'btn-dd86-dedup';
            btn.type = 'button';
            btn.className = 'btn-sm btn-soft-neutral';
            btn.title = 'Pindai dan hapus otomatis semua soal ganda di Gudang Bank Soal';
            btn.textContent = '🧹 Cek Duplikat';
            btn.onclick = () => {
                const res = runAutoDedupBankSoal({ silent: false, notifyZero: true });
                if (res.removed > 0 && typeof window.renderHalamanBankSoal === 'function') {
                    window.renderHalamanBankSoal();
                }
            };
            headBtnGroup.appendChild(btn);
        }

        // 2. Peringatan soal lama di keranjang rakit + tombol 1-klik "🆕 Lepas Soal Lama"
        const cartActions = document.querySelector('.bk78-floating-cart .bk78-cart-actions');
        if (cartActions && typeof window.bk78GetSelectedItemsOrdered === 'function') {
            const selected = window.bk78GetSelectedItemsOrdered();
            const usedIds = selected
                .filter(it => Array.isArray(it.usageHistory) && it.usageHistory.length > 0)
                .map(it => it.id);

            const oldBtn = document.getElementById('btn-dd86-drop-used');
            if (usedIds.length > 0) {
                if (!oldBtn) {
                    const b = document.createElement('button');
                    b.id = 'btn-dd86-drop-used';
                    b.type = 'button';
                    b.className = 'btn-sm';
                    b.style.cssText = 'padding:6px 10px; font-size:0.75rem; font-weight:700; border-radius:8px; border:1px solid #f59e0b; background:#78350f; color:#fef3c7; cursor:pointer;';
                    b.onclick = () => window.dd86DropUsedFromSelection();
                    cartActions.prepend(b);
                }
                const targetBtn = document.getElementById('btn-dd86-drop-used');
                if (targetBtn) targetBtn.textContent = `🆕 Lepas ${usedIds.length} Soal Lama`;
            } else if (oldBtn) {
                oldBtn.remove();
            }
        }
    }

    window.dd86DropUsedFromSelection = function () {
        if (typeof window.bk78GetAllItems !== 'function' || !window._bk78State) return;
        const allMap = new Map(window.bk78GetAllItems().map(it => [it.id, it]));
        const before = window._bk78State.selectedIds.length;
        window._bk78State.selectedIds = window._bk78State.selectedIds.filter(id => {
            const it = allMap.get(id);
            return !(it && Array.isArray(it.usageHistory) && it.usageHistory.length > 0);
        });
        const dropped = before - window._bk78State.selectedIds.length;
        if (typeof window.showToast === 'function') {
            showToast(`🆕 ${dropped} soal yang pernah dipakai dikeluarkan dari pilihan. Tersisa hanya soal baru (Fresh).`, 'info');
        }
        if (typeof window.renderHalamanBankSoal === 'function') window.renderHalamanBankSoal();
    };

    // Diagnostik 1-baris di Console (F12): ketik dd86InspectPool()
    window.dd86InspectPool = function () {
        const tests = getAllTestsSafe().filter(t => t?.poolConfig?.enabled);
        console.log('=== DIAGNOSTIK TAHAP 86 (ANTI-DUPLIKAT & QUESTION POOL) ===');
        console.table(tests.map(t => ({
            testId: t.id,
            judul: t.judul,
            stokSoal: t.poolConfig.totalPool,
            tampilPerSiswa: t.poolConfig.totalDisplay,
            kuota: JSON.stringify(t.poolConfig.quotas),
            siswaSudahDapatPaketUnik: Object.keys(t.assignedMap || {}).length
        })));
        return { lastDedupCount: state.lastDedupCount, pooledTests: tests };
    };

    // =========================================================
    // 6. INISIALISASI & OBSERVER
    // =========================================================
    function onTick() {
        installDedupAndPoolHooks();
        injectBankSoalDedupUI();
    }

    window.addEventListener('hashchange', () => {
        setTimeout(() => {
            onTick();
            if (getHashPath().toLowerCase().startsWith('/guru/bank-soal')) {
                const res = runAutoDedupBankSoal({ silent: false });
                if (res.removed > 0 && typeof window.renderHalamanBankSoal === 'function') {
                    window.renderHalamanBankSoal();
                }
            }
        }, 160);
    });

    window.addEventListener('DOMContentLoaded', () => {
        installDedupAndPoolHooks();
        const appEl = document.getElementById('app');
        if (appEl && typeof MutationObserver !== 'undefined') {
            let t = 0;
            const obs = new MutationObserver(() => {
                if (!state.hooksInstalled) installDedupAndPoolHooks();
                if (t) clearTimeout(t);
                t = setTimeout(injectBankSoalDedupUI, 110);
            });
            obs.observe(appEl, { childList: true, subtree: true });
        }
        setTimeout(() => {
            onTick();
            if (getHashPath().toLowerCase().startsWith('/guru/bank-soal')) {
                const res = runAutoDedupBankSoal({ silent: false });
                if (res.removed > 0 && typeof window.renderHalamanBankSoal === 'function') {
                    window.renderHalamanBankSoal();
                }
            }
        }, 420);
    });
})();