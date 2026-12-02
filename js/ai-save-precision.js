/* =========================================================
   TAHAP 89: PRESISI SIMPAN SOAL AI (APPEND-ONLY), DETEKTOR
   DUPLIKAT PEKA ANGKA & PELACAK "GANTI SOAL INI"
   (js/ai-save-precision.js)
   - NON-DESTRUKTIF: TANPA MEMBONGKAR FILE LAMA (76-88)
   - GANTI AUTO-DEDUP 88% (TAHAP 86) -> PRESISI >= 96% + NUMERIC GUARD
   - ISOLASI STIMULUS: BACAAN SAMA, PERTANYAAN BEDA = TETAP 5/5 TERSIMPAN
   - APPEND-ONLY BERBASIS ID KONTEN (qfp_): GANTI SOAL -> TAMBAH +1/+2
   - LENCANA LIVE DI LAYAR AI (✅ TERSIMPAN vs 🆕 SOAL BARU)
   - LAPORAN TRANSPARAN SAAT SIMPAN + DIAGNOSTIK ap89InspectAiSave()
   ========================================================= */

(function initAiSavePrecisionTahap89() {
    if (window._ap89Initialized) return;
    window._ap89Initialized = true;

    const PDF_AI_BANK_KEY = 'guru_pdf_soal_bank_v1';
    const ITEM_BANK_KEY   = 'guru_item_bank_v1';
    const DEL_UID_KEY     = 'guru_item_bank_deleted_v1';
    const DEL_FP_KEY      = 'guru_item_bank_deleted_fp_v1';
    const STRICT_SIM_THRESHOLD = 0.96;

    const state = {
        hooksInstalled: false,
        processingSync: false,
        lastBankRawSig: '',
        lastSyncStats: null,
        uiTickTimer: 0
    };
    window._ap89State = state;

    // =========================================================
    // 1. HELPER NORMALISASI, NUMERIC GUARD & SIDIK JARI PRESISI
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

    function normClean(str) {
        return String(str || '')
            .toLowerCase()
            .replace(/^\s*(?:no\.?\s*)?\d+\s*[.)\-:]\s*/i, '')
            .replace(/[^a-z0-9\s/.,%+-]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function normAlphaNum(str) {
        return String(str || '')
            .toLowerCase()
            .replace(/^\s*(?:no\.?\s*)?\d+\s*[.)\-:]\s*/i, '')
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    // Ekstrak seluruh angka, pecahan (2/4), desimal (0,5 / 0.5), dan persen (25%) secara berurutan
    function extractNumericSignature(text) {
        const matches = String(text || '').match(/\d+(?:[.,/]\d+)*%?/g);
        if (!matches || matches.length === 0) return '';
        return matches.map(m => m.replace(/,/g, '.')).join('|');
    }

    function hash32Hex(str) {
        let h = 2166136261 >>> 0;
        const s = String(str || '');
        for (let i = 0; i < s.length; i++) {
            h ^= s.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return (h >>> 0).toString(36);
    }

    function normalizeOpsiArray(opsi) {
        if (!Array.isArray(opsi)) return [];
        return opsi
            .map(o => {
                if (typeof o === 'string') return o;
                if (o && typeof o === 'object') return o.text || o.label || o.teks || '';
                return '';
            })
            .map(s => String(s || '').replace(/^\s*[a-eA-E]\s*[.)\-:]\s*/, '').trim())
            .filter(Boolean);
    }

    function getNormalizedKunci(q) {
        if (!q || typeof q !== 'object') return '';
        if (Array.isArray(q.kunciMulti) && q.kunciMulti.length > 0) {
            return [...q.kunciMulti].map(x => String(x || '').trim().toUpperCase()).filter(Boolean).sort().join(',');
        }
        return normAlphaNum(q.kunci || '');
    }

    // Sidik Jari Presisi: pisahkan stimulus (agar 5 soal 1 bacaan tidak bentrok) & kunci urutan angka
    function buildPrecisionFingerprint(q) {
        if (!q || typeof q !== 'object') return '';
        const tipe = String(q.tipe || 'PG').toUpperCase();
        const qNorm = normAlphaNum(q.pertanyaan);
        const opsiArr = normalizeOpsiArray(q.opsi);
        const opsiNorm = opsiArr.map(normAlphaNum).filter(Boolean).sort().join('|');
        const kunciNorm = getNormalizedKunci(q);
        const numSig = extractNumericSignature(`${q.pertanyaan || ''} ${opsiArr.join(' ')} ${q.kunci || ''}`);

        // Jika pertanyaan kosong (soal murni gambar/stimulus), pakai stimulus + media agar tetap unik
        if (!qNorm) {
            const stimNorm = normAlphaNum(q.stimulus);
            const media = q.imageFileId || (q.svgMarkup ? `svg_${q.svgMarkup.length}_${hash32Hex(q.svgMarkup)}` : '');
            if (!stimNorm && !media) return '';
            return `${tipe}::MEDIA::${stimNorm}::${media}::K[${kunciNorm}]`;
        }

        return `${tipe}::Q[${qNorm}]::N[${numSig}]::O[${opsiNorm}]::K[${kunciNorm}]`;
    }

    // Sidik jari kompatibel Tahap 88 (untuk tetap menghormati Zero-Zombie Tombstone)
    function buildLegacyTahap88Fp(q) {
        if (!q || typeof q !== 'object') return '';
        const tipe = String(q.tipe || 'PG').toUpperCase();
        const stim = normAlphaNum(q.stimulus);
        const pert = normAlphaNum(q.pertanyaan);
        const opsi = normalizeOpsiArray(q.opsi).map(normAlphaNum).filter(Boolean).sort().join('|');
        if (!pert && !stim) {
            const media = q.imageFileId || (q.svgMarkup ? `svg_${q.svgMarkup.length}_${q.svgMarkup.slice(0, 50)}` : '');
            return media ? `${tipe}::MEDIA::${media}` : '';
        }
        return `${tipe}::${stim}::${pert}::${opsi}`;
    }

    function buildBigramSet(str) {
        const toks = normAlphaNum(str).split(' ').filter(w => w.length >= 2);
        const set = new Set();
        for (let i = 0; i < toks.length; i++) {
            set.add(toks[i]);
            if (i < toks.length - 1) set.add(`${toks[i]}_${toks[i + 1]}`);
        }
        return set;
    }

    function jaccardSet(setA, setB) {
        if (setA.size === 0 || setB.size === 0) return 0;
        let inter = 0;
        setA.forEach(x => { if (setB.has(x)) inter++; });
        const union = setA.size + setB.size - inter;
        return union > 0 ? inter / union : 0;
    }

    // Detektor Duplikat Presisi Tinggi:
    // 1) Beda tipe -> BUKAN duplikat
    // 2) Beda angka/pecahan -> BUKAN duplikat (Numeric Guard)
    // 3) Stimulus tidak pernah memicu duplikat palsu
    // 4) Hanya dianggap duplikat jika identik persis ATAU kemiripan pertanyaan >= 96% + opsi & kunci sama
    function isStrictDuplicateQuestion(a, b) {
        if (!a || !b) return false;
        const tipeA = String(a.tipe || 'PG').toUpperCase();
        const tipeB = String(b.tipe || 'PG').toUpperCase();
        if (tipeA !== tipeB) return false;

        const fpA = buildPrecisionFingerprint(a);
        const fpB = buildPrecisionFingerprint(b);
        if (fpA && fpB && fpA === fpB) return true;

        // Numeric Guard: beda angka/pecahan/persen = soal berbeda!
        const opsiA = normalizeOpsiArray(a.opsi);
        const opsiB = normalizeOpsiArray(b.opsi);
        const numA = extractNumericSignature(`${a.pertanyaan || ''} ${opsiA.join(' ')}`);
        const numB = extractNumericSignature(`${b.pertanyaan || ''} ${opsiB.join(' ')}`);
        if ((numA || numB) && numA !== numB) return false;

        // Kunci jawaban berbeda = soal berbeda
        const kA = getNormalizedKunci(a);
        const kB = getNormalizedKunci(b);
        if (kA && kB && kA !== kB) return false;

        const qA = normAlphaNum(a.pertanyaan);
        const qB = normAlphaNum(b.pertanyaan);
        if (qA.length < 24 || qB.length < 24) return false;

        const simQ = jaccardSet(buildBigramSet(qA), buildBigramSet(qB));
        if (simQ < STRICT_SIM_THRESHOLD) return false;

        // Untuk PG / PGK, pastikan pilihan jawabannya juga sangat mirip (>= 90%)
        if (tipeA === 'PG' || tipeA === 'PGK') {
            if (opsiA.length > 0 && opsiB.length > 0) {
                const simO = jaccardSet(buildBigramSet(opsiA.join(' ')), buildBigramSet(opsiB.join(' ')));
                if (simO < 0.90) return false;
            }
        }
        return true;
    }

    // =========================================================
    // 2. HELPER BACA/TULIS DATABASE & TOMBSTONE ZERO-ZOMBIE
    // =========================================================
    function readKeySafe(key, fallback) {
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

    function writeKeySafe(key, val) {
        try {
            if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
                EduDB.setRaw(key, val);
            } else {
                localStorage.setItem('edusmart_' + key, JSON.stringify(val));
            }
        } catch (e) {
            console.error('[Tahap 89 - Simpan]', key, e);
        }
    }

    function getAllBankItems() {
        if (typeof window.bk78GetAllItems === 'function') return window.bk78GetAllItems();
        const arr = readKeySafe(ITEM_BANK_KEY, []);
        return Array.isArray(arr) ? arr : [];
    }

    function saveAllBankItems(arr) {
        if (typeof window.bk78SaveAllItems === 'function') {
            window.bk78SaveAllItems(arr);
            return;
        }
        writeKeySafe(ITEM_BANK_KEY, arr);
    }

    function getDeletedTombstones() {
        const uids = readKeySafe(DEL_UID_KEY, []);
        const fpsRaw = readKeySafe(DEL_FP_KEY, []);
        const uidSet = new Set(Array.isArray(uids) ? uids.filter(Boolean) : []);
        const fpSet = new Set();
        (Array.isArray(fpsRaw) ? fpsRaw : []).forEach(entry => {
            if (typeof entry === 'string' && entry) fpSet.add(entry);
            else if (entry && entry.fp) fpSet.add(entry.fp);
        });
        return { uidSet, fpSet };
    }

    function scoreItemQuality(it) {
        let s = 0;
        if (Array.isArray(it.usageHistory) && it.usageHistory.length > 0) s += 40 + it.usageHistory.length * 5;
        if (it.starred) s += 15;
        if (it.imageFileId || it.imageDataUrl) s += 20;
        if (it.svgMarkup) s += 15;
        if (it.pembahasan && String(it.pembahasan).trim()) s += 10;
        if (it.indikator && String(it.indikator).trim()) s += 8;
        if (it.kunci && String(it.kunci).trim()) s += 10;
        if (it.naskahJudul && String(it.naskahJudul).trim()) s += 6;
        return s;
    }

    // =========================================================
    // 3. NONAKTIFKAN AUTO-DEDUP 88% LAMA (TAHAP 86) & GANTI PRESISI
    // =========================================================
    function disableAggressiveTahap86Dedup() {
        // Mengunci runAutoDedupBankSoal lama di Tahap 86 tanpa mematikan Question Pool
        if (window._dd86State && typeof window._dd86State === 'object') {
            window._dd86State.dedupRunning = true;
        }
    }

    function runPrecisionDedupBankSoal(opts = {}) {
        const items = getAllBankItems();
        if (!Array.isArray(items) || items.length < 2) {
            if (opts.notifyZero && typeof window.showToast === 'function') {
                window.showToast(`✅ Bank Soal bersih (${items.length} butir).`, 'info');
            }
            return { removed: 0, totalAfter: items.length };
        }

        const ranked = items
            .map((it, origIdx) => ({ it, origIdx, quality: scoreItemQuality(it) }))
            .sort((a, b) => b.quality - a.quality || a.origIdx - b.origIdx);

        const buckets = new Map();
        const kept = [];
        const removed = [];
        const removedIds = new Set();

        ranked.forEach(({ it }) => {
            if (!it || typeof it !== 'object') return;
            const bKey = `${it.classId || ''}|${String(it.mapel || '').toLowerCase()}|${String(it.tipe || 'PG').toUpperCase()}`;
            if (!buckets.has(bKey)) buckets.set(bKey, []);
            const list = buckets.get(bKey);

            const hit = list.find(ex => isStrictDuplicateQuestion(ex, it));
            if (hit) {
                // Gabungkan metadata berharga sebelum membuang salinan kembar 100%
                if (!hit.pembahasan && it.pembahasan) hit.pembahasan = it.pembahasan;
                if (!hit.naskahJudul && it.naskahJudul) hit.naskahJudul = it.naskahJudul;
                if (!hit.svgMarkup && it.svgMarkup) hit.svgMarkup = it.svgMarkup;
                if (it.starred) hit.starred = true;
                removed.push(it);
                if (it.id) removedIds.add(it.id);
            } else {
                list.push(it);
                kept.push(it);
            }
        });

        if (removed.length > 0) {
            kept.sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
            saveAllBankItems(kept);
            if (window._bk78State && Array.isArray(window._bk78State.selectedIds)) {
                window._bk78State.selectedIds = window._bk78State.selectedIds.filter(id => !removedIds.has(id));
            }
            if (!opts.silent && typeof window.showToast === 'function') {
                window.showToast(`🧹 Pindai Presisi: ${removed.length} soal benar-benar identik dibersihkan (soal beda angka/pertanyaan tetap aman).`, 'success');
            }
        } else if (opts.notifyZero && typeof window.showToast === 'function') {
            window.showToast(`✅ Bank Soal bersih — tidak ada soal identik dari ${items.length} butir.`, 'info');
        }

        return { removed: removed.length, totalAfter: kept.length };
    }

    // =========================================================
    // 4. MESIN APPEND-ONLY SAAT SIMPAN DARI GENERATOR AI / PDF
    // =========================================================
    function normalizeTipeCode(raw) {
        const s = String(raw || 'PG').toUpperCase().trim();
        if (['PG', 'PGK', 'BS', 'JD', 'IS', 'UR'].includes(s)) return s;
        if (s.includes('KOMPLEKS')) return 'PGK';
        if (s.includes('BENAR') || s.includes('SALAH')) return 'BS';
        if (s.includes('JODOH')) return 'JD';
        if (s.includes('ISIAN') || s.includes('SINGKAT')) return 'IS';
        if (s.includes('URAIAN') || s.includes('ESAI') || s.includes('ESSAY')) return 'UR';
        return 'PG';
    }

    function normalizeLevelCode(raw) {
        const s = String(raw || 'L2').toUpperCase();
        if (s.includes('L3') || s.includes('C4') || s.includes('C5') || s.includes('C6') || s.includes('HOTS')) return 'L3';
        if (s.includes('L1') || s.includes('C1') || s.includes('C2')) return 'L1';
        return 'L2';
    }

    function defaultBobotByTipe(tipe) {
        if (tipe === 'UR') return 3;
        if (tipe === 'PGK' || tipe === 'JD') return 2;
        return 1;
    }

    function syncAiPdfBanksAppendOnly(opts = {}) {
        if (state.processingSync) return null;
        state.processingSync = true;

        try {
            const rawBanks = readKeySafe(PDF_AI_BANK_KEY, {});
            if (!rawBanks || typeof rawBanks !== 'object') return null;

            const c = core();
            const sess = c ? c.getSession() : null;
            const existingItems = getAllBankItems();
            const { uidSet, fpSet } = getDeletedTombstones();

            // Indeks semua soal yang sudah ada di Gudang Bank Soal (per kelas + mapel)
            const existingByBucket = new Map();
            const existingUidSet = new Set();
            existingItems.forEach(it => {
                if (!it || typeof it !== 'object') return;
                if (it.sourceUid) existingUidSet.add(it.sourceUid);
                const bk = `${it.classId || ''}|${String(it.mapel || '').toLowerCase()}`;
                if (!existingByBucket.has(bk)) existingByBucket.set(bk, []);
                existingByBucket.get(bk).push(it);
            });

            let banksMutated = false;
            const newlyAppended = [];
            let latestBankMeta = null;
            let latestBankAdded = 0;
            let latestBankAlready = 0;
            let latestBankBlockedZombie = 0;

            // Temukan bank terbaru (yang baru saja disimpan guru) untuk laporan toast yang akurat
            let newestBankId = '';
            let newestStamp = '';
            Object.values(rawBanks).forEach(list => {
                if (!Array.isArray(list)) return;
                list.forEach(b => {
                    if (!b || !b.id) return;
                    const stmp = String(b.updatedAt || b.createdAt || '');
                    if (!newestStamp || stmp >= newestStamp) {
                        newestStamp = stmp;
                        newestBankId = b.id;
                    }
                });
            });

            const nowIso = new Date().toISOString();

            Object.entries(rawBanks).forEach(([bucketClassId, bankList]) => {
                if (!Array.isArray(bankList)) return;

                bankList.forEach(bank => {
                    if (!bank || !Array.isArray(bank.questions)) return;
                    const isNewest = bank.id === newestBankId;
                    const classId = bank.classId || bucketClassId || sess?.classId || '';
                    const schoolId = bank.schoolId || sess?.schoolId || '';
                    const mapel = String(bank.mapel || 'Umum').trim();
                    const naskahJudul = String(bank.judul || bank.title || `Naskah ${mapel}`).trim();
                    const sourceType = bank.source || (String(bank.id || '').toLowerCase().includes('ai') || String(bank.asal || '').toLowerCase().includes('ai') ? 'ai' : 'pdf');
                    const bkKey = `${classId}|${mapel.toLowerCase()}`;
                    if (!existingByBucket.has(bkKey)) existingByBucket.set(bkKey, []);
                    const bucketList = existingByBucket.get(bkKey);

                    if (isNewest) {
                        latestBankMeta = { id: bank.id, judul: naskahJudul, classId, mapel, draftCount: bank.questions.filter(Boolean).length };
                    }

                    bank.questions.forEach((q, idx) => {
                        if (!q || typeof q !== 'object') return;
                        const tipe = normalizeTipeCode(q.tipe || q.jenis);
                        const probe = { ...q, tipe };
                        const pfp = buildPrecisionFingerprint(probe);
                        if (!pfp) return;

                        // Beri ID stabil berbasis konten (qfp_...) agar "Ganti Soal Ini" selalu menghasilkan ID baru!
                        const expectedQId = 'qfp_' + hash32Hex(pfp);
                        if (q.id !== expectedQId) {
                            q.id = expectedQId;
                            banksMutated = true;
                        }

                        const stableUid = `${bank.id}::${expectedQId}`;
                        const legacyFp = buildLegacyTahap88Fp(probe);

                        // 1. Hormati Zero-Zombie Delete (Tahap 88): jangan hidupkan soal yg sudah dihapus guru
                        if (uidSet.has(stableUid) || (legacyFp && fpSet.has(legacyFp))) {
                            if (isNewest) latestBankBlockedZombie++;
                            return;
                        }

                        // 2. Cek apakah soal yang persis sama sudah ada di Gudang Bank Soal (misal A2 yang tidak diganti)
                        const alreadyExists =
                            existingUidSet.has(stableUid) ||
                            bucketList.some(ex => isStrictDuplicateQuestion(ex, probe));

                        if (alreadyExists) {
                            if (isNewest) latestBankAlready++;
                            return;
                        }

                        // 3. Soal BENAR-BENAR BARU (generate awal / hasil "Ganti Soal Ini") -> APPEND ke folder naskah yang sama!
                        const newItem = {
                            id: 'itm_ai89_' + Date.now() + '_' + idx + '_' + Math.random().toString(36).slice(2, 5),
                            sourceUid: stableUid,
                            sourceBankId: bank.id,
                            naskahJudul,
                            source: sourceType,
                            schoolId,
                            classId,
                            guruId: bank.guruId || sess?.userId || '',
                            guruNama: bank.guruNama || sess?.nama || 'Guru',
                            mapel,
                            materi: String(q.materi || bank.materi || naskahJudul).trim(),
                            tp: String(q.tp || bank.tp || '').trim(),
                            indikator: String(q.indikator || '').trim(),
                            level: normalizeLevelCode(q.level || q.kognitif),
                            tipe,
                            bobot: Number(q.bobot) || defaultBobotByTipe(tipe),
                            stimulus: String(q.stimulus || '').trim(),
                            pertanyaan: String(q.pertanyaan || '').trim(),
                            opsi: normalizeOpsiArray(q.opsi),
                            kunci: String(q.kunci || '').trim(),
                            kunciMulti: Array.isArray(q.kunciMulti) ? q.kunciMulti : [],
                            pembahasan: String(q.pembahasan || '').trim(),
                            svgMarkup: q.svgMarkup || '',
                            imageFileId: q.imageFileId || '',
                            imageDataUrl: q.imageDataUrl || '',
                            sharedToSchool: Boolean(bank.sharedToSchool),
                            usageHistory: [],
                            createdAt: nowIso,
                            updatedAt: nowIso
                        };

                        newlyAppended.push(newItem);
                        bucketList.push(newItem);
                        existingUidSet.add(stableUid);
                        if (isNewest) latestBankAdded++;
                    });
                });
            });

            if (banksMutated) {
                writeKeySafe(PDF_AI_BANK_KEY, rawBanks);
            }

            if (newlyAppended.length > 0) {
                const merged = [...newlyAppended, ...existingItems];
                saveAllBankItems(merged);
            }

            // Hitung total soal terkini di folder naskah terbaru
            let folderTotal = 0;
            if (latestBankMeta) {
                const finalAll = newlyAppended.length > 0 ? getAllBankItems() : existingItems;
                const targetTitleLow = latestBankMeta.judul.toLowerCase();
                folderTotal = finalAll.filter(it =>
                    it &&
                    it.classId === latestBankMeta.classId &&
                    (it.sourceBankId === latestBankMeta.id || String(it.naskahJudul || '').toLowerCase() === targetTitleLow)
                ).length;
            }

            const stats = {
                totalAdded: newlyAppended.length,
                latestBankMeta,
                latestBankAdded,
                latestBankAlready,
                latestBankBlockedZombie,
                folderTotal,
                at: nowIso
            };
            state.lastSyncStats = stats;

            if (opts.notify && latestBankMeta && typeof window.showToast === 'function') {
                if (latestBankAdded > 0 && latestBankAlready > 0) {
                    window.showToast(
                        `✅ ${latestBankAdded} soal baru ditambahkan • ${latestBankAlready} soal sebelumnya sudah tersimpan (Total folder "${latestBankMeta.judul}": ${folderTotal} soal).`,
                        'success'
                    );
                } else if (latestBankAdded > 0) {
                    window.showToast(
                        `✅ ${latestBankAdded} soal baru tersimpan ke Bank Soal (Total folder "${latestBankMeta.judul}": ${folderTotal} soal).`,
                        'success'
                    );
                } else if (latestBankAlready > 0) {
                    window.showToast(
                        `ℹ️ Semua ${latestBankAlready} soal di layar sudah tersimpan di Bank Soal (Total folder "${latestBankMeta.judul}": ${folderTotal} soal). Klik "Ganti Soal Ini" untuk menambah variasi baru.`,
                        'info'
                    );
                }
            }

            return stats;
        } catch (err) {
            console.error('[Tahap 89 - Append Sync]', err);
            return null;
        } finally {
            state.processingSync = false;
            scheduleAiPageBadgesRefresh();
        }
    }

    // =========================================================
    // 5. LENCANA LIVE DI LAYAR GENERATOR AI (#/guru/ai-soal)
    // =========================================================
    function findAiQuestionCardsOnPage() {
        const appEl = document.getElementById('app');
        if (!appEl) return [];

        const buttons = Array.from(appEl.querySelectorAll('button')).filter(btn => {
            const txt = (btn.textContent || '').trim();
            return /ganti\s*soal|tukar\s*soal|buat\s*ulang\s*soal|regenerat/i.test(txt);
        });

        const cards = [];
        const seen = new Set();
        buttons.forEach(btn => {
            const card =
                btn.closest('article, .bk78-item-card, .ai-soal-card, .soal-card, .ks-pf-subbox, .ks-pf-card, [data-q-index], [data-idx]') ||
                btn.parentElement?.parentElement;
            if (!card || card === appEl || seen.has(card)) return;
            seen.add(card);
            cards.push(card);
        });
        return cards;
    }

    function extractVisibleCardSignature(card) {
        const clone = card.cloneNode(true);
        clone.querySelectorAll('button, .ap89-card-badge, script, style').forEach(el => el.remove());
        const rawText = (clone.textContent || '').replace(/\s+/g, ' ').trim();
        return {
            normText: normAlphaNum(rawText),
            nums: extractNumericSignature(rawText)
        };
    }

    function isCardSavedInBank(cardSig, bankMatchers) {
        if (!cardSig.normText || cardSig.normText.length < 12) return false;
        for (const m of bankMatchers) {
            if (!m.qNorm || m.qNorm.length < 10) continue;
            if (cardSig.normText.includes(m.qNorm)) {
                // Pastikan angka pada pertanyaan juga muncul di kartu agar beda angka tidak salah hijau
                if (!m.qNums || cardSig.nums.includes(m.qNums)) {
                    return true;
                }
            }
        }
        return false;
    }

    function refreshAiPageLiveBadges() {
        const path = getHashPath().toLowerCase();
        if (!path.startsWith('/guru/ai-soal')) return;

        const cards = findAiQuestionCardsOnPage();
        const existingStrip = document.getElementById('ap89-ai-status-bar');
        if (cards.length === 0) {
            if (existingStrip) existingStrip.remove();
            return;
        }

        const c = core();
        const sess = c ? c.getSession() : null;
        const allItems = getAllBankItems().filter(it =>
            it && (!sess?.schoolId || !it.schoolId || it.schoolId === sess.schoolId)
        );
        const bankMatchers = allItems.map(it => ({
            qNorm: normAlphaNum(it.pertanyaan),
            qNums: extractNumericSignature(it.pertanyaan)
        }));

        let savedCnt = 0;
        let unsavedCnt = 0;

        cards.forEach(card => {
            const sig = extractVisibleCardSignature(card);
            const isSaved = isCardSavedInBank(sig, bankMatchers);
            if (isSaved) savedCnt++;
            else unsavedCnt++;

            let badge = card.querySelector(':scope > .ap89-card-badge');
            if (!badge) {
                badge = document.createElement('div');
                badge.className = 'ap89-card-badge';
                card.prepend(badge);
            }
            const nextCls = `ap89-card-badge ${isSaved ? 'is-saved' : 'is-new'}`;
            const nextTxt = isSaved ? '✅ Tersimpan di Bank Soal' : '🆕 Soal Baru (Belum Disimpan)';
            if (badge.className !== nextCls || badge.textContent !== nextTxt) {
                badge.className = nextCls;
                badge.textContent = nextTxt;
            }
        });

        // Pita ringkasan di atas kartu soal pertama
        let strip = document.getElementById('ap89-ai-status-bar');
        const firstCardParent = cards[0].parentElement;
        if (!strip && firstCardParent) {
            strip = document.createElement('div');
            strip.id = 'ap89-ai-status-bar';
            strip.className = 'ap89-status-bar no-print';
            firstCardParent.insertBefore(strip, cards[0]);
        }

        if (strip) {
            const html = `
                <div class="ap89-sb-left">
                    <strong>📊 Pelacak Simpan Presisi (${cards.length} Soal di Layar):</strong>
                    <span class="ap89-pill-new">🆕 ${unsavedCnt} Soal Baru</span>
                    <span class="ap89-pill-saved">✅ ${savedCnt} Sudah di Bank</span>
                    <small style="color:#475569;">Klik "Ganti Soal Ini" lalu <strong>Simpan</strong> untuk menambah stok tanpa menimpa soal lama.</small>
                </div>
            `;
            if (strip.innerHTML !== html) strip.innerHTML = html;
        }
    }

    function scheduleAiPageBadgesRefresh() {
        if (state.uiTickTimer) clearTimeout(state.uiTickTimer);
        state.uiTickTimer = setTimeout(refreshAiPageLiveBadges, 120);
    }

    // =========================================================
    // 6. HOOK NON-DESTRUKTIF: STORAGE, EDUDB, SYNC & PILIHAN SOAL
    // =========================================================
    function handlePdfBankWritten() {
        if (state.processingSync) return;
        const onAiPage = getHashPath().toLowerCase().startsWith('/guru/ai-soal');
        setTimeout(() => {
            syncAiPdfBanksAppendOnly({ notify: onAiPage });
        }, 70);
    }

    function installPrecisionHooks() {
        disableAggressiveTahap86Dedup();
        if (state.hooksInstalled) return;

        // A. Pantau penulisan ke guru_pdf_soal_bank_v1 lewat EduDB.setRaw
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function' && !EduDB.setRaw._isAp89Wrapped) {
            const origSetRaw = EduDB.setRaw.bind(EduDB);
            EduDB.setRaw = function (key, val) {
                const res = origSetRaw(key, val);
                if (!state.processingSync && String(key) === PDF_AI_BANK_KEY) {
                    handlePdfBankWritten();
                }
                return res;
            };
            EduDB.setRaw._isAp89Wrapped = true;
        }

        // B. Pantau penulisan langsung ke localStorage (fallback bila modul tidak lewat EduDB)
        if (!Storage.prototype.setItem._isAp89Wrapped) {
            const origSetItem = Storage.prototype.setItem;
            Storage.prototype.setItem = function (key, val) {
                const res = origSetItem.call(this, key, val);
                if (!state.processingSync && this === window.localStorage && String(key || '').includes(PDF_AI_BANK_KEY)) {
                    const sig = `${String(val || '').length}_${hash32Hex(String(val || '').slice(0, 400))}`;
                    if (sig !== state.lastBankRawSig) {
                        state.lastBankRawSig = sig;
                        handlePdfBankWritten();
                    }
                }
                return res;
            };
            Storage.prototype.setItem._isAp89Wrapped = true;
        }

        // C. Bungkus bk78SyncFromAiAndPdfBanks agar memakai mesin Append-Only + Presisi >= 96%
        if (typeof window.bk78SyncFromAiAndPdfBanks === 'function' && !window.bk78SyncFromAiAndPdfBanks._isAp89Wrapped) {
            const origSync = window.bk78SyncFromAiAndPdfBanks;
            window.bk78SyncFromAiAndPdfBanks = function (...args) {
                disableAggressiveTahap86Dedup();
                const stats = syncAiPdfBanksAppendOnly({ notify: false });
                const origAdded = origSync.apply(this, args);
                runPrecisionDedupBankSoal({ silent: true });
                return (stats?.totalAdded || 0) + (Number(origAdded) || 0);
            };
            window.bk78SyncFromAiAndPdfBanks._isAp89Wrapped = true;
        }

        // D. Ganti filter 88% pada bk78GetSelectedItemsOrdered (Tahap 86) menjadi filter Presisi
        if (typeof window.bk78GetSelectedItemsOrdered === 'function' && !window.bk78GetSelectedItemsOrdered._isAp89Wrapped) {
            window.bk78GetSelectedItemsOrdered = function () {
                const all = getAllBankItems();
                const map = new Map(all.map(it => [it.id, it]));
                const selIds = Array.isArray(window._bk78State?.selectedIds) ? window._bk78State.selectedIds : [];
                const clean = [];
                selIds.forEach(id => {
                    const it = map.get(id);
                    if (!it) return;
                    if (!clean.some(ex => isStrictDuplicateQuestion(ex, it))) clean.push(it);
                });
                return clean;
            };
            window.bk78GetSelectedItemsOrdered._isAp89Wrapped = true;
        }

        // E. Arahkan tombol "🧹 Cek Duplikat" (Tahap 86) agar menjalankan Pindai Presisi
        document.addEventListener('click', (event) => {
            const btn = event.target?.closest?.('#btn-dd86-dedup');
            if (!btn) return;
            event.preventDefault();
            event.stopImmediatePropagation();
            const res = runPrecisionDedupBankSoal({ silent: false, notifyZero: true });
            if (res.removed > 0 && typeof window.renderHalamanBankSoal === 'function') {
                window.renderHalamanBankSoal();
            }
        }, true);

        // F. Pastikan klik tombol Simpan di #/guru/ai-soal langsung memicu sync presisi & segarkan lencana
        document.addEventListener('click', (event) => {
            if (!getHashPath().toLowerCase().startsWith('/guru/ai-soal')) return;
            const btn = event.target?.closest?.('button');
            if (!btn) return;
            const txt = (btn.textContent || '').toLowerCase();
            if (txt.includes('simpan')) {
                setTimeout(() => {
                    syncAiPdfBanksAppendOnly({ notify: true });
                }, 220);
            } else if (/ganti\s*soal|regenerat/i.test(txt)) {
                setTimeout(scheduleAiPageBadgesRefresh, 1200);
                setTimeout(scheduleAiPageBadgesRefresh, 3200);
            }
        }, false);

        state.hooksInstalled = true;
    }

    // Diagnostik 1-baris di Console (F12): ketik ap89InspectAiSave()
    window.ap89InspectAiSave = function () {
        const items = getAllBankItems();
        const byFolder = {};
        items.forEach(it => {
            const k = it.naskahJudul || it.materi || 'Lainnya';
            byFolder[k] = (byFolder[k] || 0) + 1;
        });
        console.log('=== DIAGNOSTIK TAHAP 89 (PRESISI SIMPAN AI) ===');
        console.table([{
            totalBankSoal: items.length,
            dedup88LamaDimatikan: Boolean(window._dd86State?.dedupRunning),
            ambangPresisiBaru: '96% + Numeric Guard + Pisah Stimulus',
            syncTerakhir: state.lastSyncStats ? `${state.lastSyncStats.latestBankAdded} baru / ${state.lastSyncStats.latestBankAlready} lama` : 'belum'
        }]);
        console.table(Object.entries(byFolder).map(([folder, jumlah]) => ({ folder, jumlah })));
        return { totalItems: items.length, lastSyncStats: state.lastSyncStats, byFolder };
    };

    window.addEventListener('hashchange', () => {
        disableAggressiveTahap86Dedup();
        scheduleAiPageBadgesRefresh();
    });

    window.addEventListener('DOMContentLoaded', () => {
        installPrecisionHooks();
        const appEl = document.getElementById('app');
        if (appEl && typeof MutationObserver !== 'undefined') {
            const obs = new MutationObserver(() => {
                disableAggressiveTahap86Dedup();
                if (getHashPath().toLowerCase().startsWith('/guru/ai-soal')) {
                    scheduleAiPageBadgesRefresh();
                }
            });
            obs.observe(appEl, { childList: true, subtree: true });
        }
        setTimeout(() => {
            installPrecisionHooks();
            scheduleAiPageBadgesRefresh();
        }, 500);
    });
})();