/* =========================================================
   TAHAP 88: BANK SOAL ZERO-ZOMBIE DELETE, FOLDER NASKAH/MATERI,
   TEMPAT SAMPAH, BLUEPRINT LINTAS MATERI & TEMPLATE NASKAH
   (js/guru-bank-folder.js)
   - NON-DESTRUKTIF: MEMBUNGKUS BANK SOAL (78), GUARD (81) & POOL (86)
   - CASCADING DELETE (ITEM BANK + SUMBER AI/PDF) + FLUSH CLOUD
   - DUAL TOMBSTONE (sourceUid + CONTENT FINGERPRINT) -> ANTI ZOMBIE
   - 3 MODE TAMPILAN: PER JUDUL NASKAH | PER NAMA MATERI | DATAR
   - SUB-PEMISAHAN JENIS SOAL (PG/PGK/BS/JD/IS/UR) DI DALAM FOLDER
   - TEMPAT SAMPAH (PULIHKAN / HAPUS PERMANEN) + SOAL BINTANG (⭐)
   - RESEP SAS LINTAS MATERI + PINDAH FOLDER MASSAL + TEMPLATE
   ========================================================= */

(function initBankSoalFolderTahap88() {
    if (window._bf88Initialized) return;
    window._bf88Initialized = true;

    const PDF_AI_BANK_KEY = 'guru_pdf_soal_bank_v1';
    const DEL_UID_KEY     = 'guru_item_bank_deleted_v1';
    const DEL_FP_KEY      = 'guru_item_bank_deleted_fp_v1';
    const TRASH_KEY       = 'guru_bank_trash_v1';
    const TEMPLATES_KEY   = 'guru_bank_templates_v1';
    const MAX_TOMBSTONES  = 2500;
    const MAX_TRASH       = 300;

    const TYPE_ORDER = ['PG', 'PGK', 'BS', 'JD', 'IS', 'UR'];
    const TYPE_NAMES = {
        PG:  'Pilihan Ganda',
        PGK: 'Pilihan Ganda Kompleks',
        BS:  'Benar / Salah',
        JD:  'Menjodohkan',
        IS:  'Isian Singkat',
        UR:  'Uraian / Esai'
    };

    const state = {
        groupMode: 'naskah',      // 'naskah' | 'materi' | 'flat'
        viewTrash: false,
        onlyStarred: false,
        expandedMap: {},          // { [groupKey]: boolean }
        firstAutoAllApplied: false,
        hooksInstalled: false,
        inMaskedSync: false,
        groupLookup: []           // indeks aman untuk onclick folder (bebas kutip)
    };
    window._bf88State = state;

    // =========================================================
    // 1. HELPER PENYIMPANAN, SIDIK JARI KONTEN & CLOUD FLUSH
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

    function readRaw(key, fallback) {
        try {
            if (typeof window.bk78ReadKey === 'function') {
                return window.bk78ReadKey(key, fallback);
            }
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
            if (typeof window.bk78WriteKey === 'function') {
                window.bk78WriteKey(key, val);
            } else if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
                EduDB.setRaw(key, val);
            } else {
                localStorage.setItem('edusmart_' + key, JSON.stringify(val));
            }
        } catch (e) {
            console.error('[Tahap 88 - Simpan]', key, e);
        }
    }

    function normQText(str) {
        return String(str || '')
            .toLowerCase()
            .replace(/^\s*(?:no\.?\s*)?\d+\s*[.)\-:]\s*/i, '')
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function computeContentFp(q) {
        if (!q || typeof q !== 'object') return '';
        const tipe = String(q.tipe || 'PG').toUpperCase();
        const stim = normQText(q.stimulus);
        const pert = normQText(q.pertanyaan);
        const opsi = Array.isArray(q.opsi)
            ? q.opsi.map(normQText).filter(Boolean).sort().join('|')
            : '';

        if (!pert && !stim) {
            const media = q.imageFileId || (q.svgMarkup ? `svg_${q.svgMarkup.length}_${q.svgMarkup.slice(0, 50)}` : '');
            return media ? `${tipe}::MEDIA::${media}` : '';
        }
        return `${tipe}::${stim}::${pert}::${opsi}`;
    }

    function getDeletedUidSet() {
        const arr = readRaw(DEL_UID_KEY, []);
        return new Set(Array.isArray(arr) ? arr.filter(Boolean) : []);
    }

    function saveDeletedUidSet(set) {
        writeRaw(DEL_UID_KEY, Array.from(set).slice(-MAX_TOMBSTONES));
    }

    function getDeletedFpList() {
        const arr = readRaw(DEL_FP_KEY, []);
        return Array.isArray(arr) ? arr : [];
    }

    function getDeletedFpSet() {
        const set = new Set();
        getDeletedFpList().forEach(entry => {
            if (typeof entry === 'string' && entry) set.add(entry);
            else if (entry && entry.fp) set.add(entry.fp);
        });
        return set;
    }

    function addDeletedFps(items) {
        const prev = getDeletedFpList();
        const seen = new Set(prev.map(x => (typeof x === 'string' ? x : x?.fp)).filter(Boolean));
        const nowIso = new Date().toISOString();
        let added = 0;

        (items || []).forEach(it => {
            const fp = computeContentFp(it);
            if (fp && !seen.has(fp)) {
                prev.push({ fp, classId: it.classId || '', mapel: it.mapel || '', at: nowIso });
                seen.add(fp);
                added++;
            }
        });
        if (added > 0) {
            writeRaw(DEL_FP_KEY, prev.slice(-MAX_TOMBSTONES));
        }
    }

    function removeDeletedFp(fp) {
        if (!fp) return;
        const next = getDeletedFpList().filter(x => (typeof x === 'string' ? x : x?.fp) !== fp);
        writeRaw(DEL_FP_KEY, next);
    }

    function getTrashItems() {
        const arr = readRaw(TRASH_KEY, []);
        return Array.isArray(arr) ? arr : [];
    }

    function saveTrashItems(arr) {
        writeRaw(TRASH_KEY, (Array.isArray(arr) ? arr : []).slice(0, MAX_TRASH));
    }

    function getSavedTemplates() {
        const arr = readRaw(TEMPLATES_KEY, []);
        return Array.isArray(arr) ? arr : [];
    }

    function saveTemplates(arr) {
        writeRaw(TEMPLATES_KEY, Array.isArray(arr) ? arr : []);
    }

    function flushCloudAsync() {
        try {
            const hosts = [window.PortalCloudDB, window.EduCloudSync, window.CloudSync];
            const names = ['flush', 'pushNow', 'forcePush', 'pushToCloud', 'pushAll', 'syncNow', 'syncToCloud', 'push'];
            for (const h of hosts) {
                if (!h || typeof h !== 'object') continue;
                for (const fn of names) {
                    if (typeof h[fn] === 'function') {
                        Promise.resolve(h[fn](true)).catch(() => {});
                        return;
                    }
                }
            }
        } catch (e) {}
    }

    // =========================================================
    // 2. ZERO-ZOMBIE CASCADING DELETE, MASKING & BACKFILL JUDUL
    // =========================================================
    function buildSourceBankTitleMap() {
        const map = new Map();
        const rawBanks = readRaw(PDF_AI_BANK_KEY, {});
        if (!rawBanks || typeof rawBanks !== 'object') return map;
        Object.values(rawBanks).forEach(list => {
            if (!Array.isArray(list)) return;
            list.forEach(b => {
                if (b?.id && b?.judul) map.set(b.id, String(b.judul).trim());
            });
        });
        return map;
    }

    function resolveNaskahJudul(it, bankTitleMap) {
        if (it?.naskahJudul && String(it.naskahJudul).trim()) return String(it.naskahJudul).trim();
        if (it?.sourceBankId && bankTitleMap && bankTitleMap.has(it.sourceBankId)) {
            return bankTitleMap.get(it.sourceBankId);
        }
        if (it?.source === 'manual') {
            return it.materi ? `Manual — ${it.materi}` : `Soal Manual — ${it.mapel || 'Umum'}`;
        }
        if (it?.materi && String(it.materi).trim()) return String(it.materi).trim();
        return `Naskah ${it?.mapel || 'Umum'}`;
    }

    function resolveMateriLabel(it) {
        const m = String(it?.materi || '').trim();
        if (m) return m;
        const t = String(it?.tp || '').trim();
        if (t) return t.slice(0, 56);
        return `Materi Umum — ${it?.mapel || 'Umum'}`;
    }

    // Hapus berantai: cabut soal yang dihapus dari brankas asal AI/PDF (guru_pdf_soal_bank_v1)
    function pruneRemovedFromSourceAiPdfBanks(removedItems) {
        if (!Array.isArray(removedItems) || removedItems.length === 0) return;
        const rawBanks = readRaw(PDF_AI_BANK_KEY, {});
        if (!rawBanks || typeof rawBanks !== 'object') return;

        const removedUids = new Set(removedItems.map(x => x?.sourceUid).filter(Boolean));
        const removedFps  = new Set(removedItems.map(computeContentFp).filter(Boolean));
        let mutated = false;

        Object.keys(rawBanks).forEach(cid => {
            const list = rawBanks[cid];
            if (!Array.isArray(list)) return;

            list.forEach(bank => {
                if (!bank || !Array.isArray(bank.questions)) return;
                // Pastikan semua soal tersisa punya ID stabil sebelum disaring agar indeks tak bergeser
                const keptQs = [];
                bank.questions.forEach((q, idx) => {
                    if (!q) return;
                    const uid = `${bank.id}::${q.id || idx}`;
                    const fp = computeContentFp(q);
                    if (removedUids.has(uid) || (fp && removedFps.has(fp))) {
                        mutated = true;
                        return;
                    }
                    if (!q.id) q.id = `qst_${bank.id}_${idx}`;
                    keptQs.push(q);
                });
                if (keptQs.length !== bank.questions.length) {
                    bank.questions = keptQs;
                    bank.updatedAt = new Date().toISOString();
                }
            });
        });

        if (mutated) {
            writeRaw(PDF_AI_BANK_KEY, rawBanks);
        }
    }

    // Saring salinan sumber saat auto-sync berjalan (blokir baik ID maupun Content Fingerprint)
    function maskSourceBanksWithDualTombstones(rawBanks) {
        if (!rawBanks || typeof rawBanks !== 'object') return rawBanks;
        const uidSet = getDeletedUidSet();
        const fpSet = getDeletedFpSet();
        if (uidSet.size === 0 && fpSet.size === 0) return rawBanks;

        const out = {};
        Object.entries(rawBanks).forEach(([cid, list]) => {
            if (!Array.isArray(list)) { out[cid] = list; return; }
            out[cid] = list.map(bank => {
                if (!bank || !Array.isArray(bank.questions)) return bank;
                const masked = bank.questions.map((q, idx) => {
                    if (!q) return null;
                    const uid = `${bank.id}::${q.id || idx}`;
                    if (uidSet.has(uid)) return null;
                    const fp = computeContentFp(q);
                    if (fp && fpSet.has(fp)) return null;
                    return q;
                });
                return { ...bank, questions: masked };
            });
        });
        return out;
    }

    // Bersihkan item aktif yang sudah masuk Dual Tombstone & lengkapi naskahJudul
    function purgeZombiesAndBackfillTitles() {
        if (typeof window.bk78GetAllItems !== 'function' || typeof window.bk78SaveAllItems !== 'function') return;
        const all = window.bk78GetAllItems();
        if (!Array.isArray(all) || all.length === 0) return;

        const uidSet = getDeletedUidSet();
        const fpSet = getDeletedFpSet();
        const titleMap = buildSourceBankTitleMap();

        let changed = false;
        const cleaned = [];

        all.forEach(it => {
            if (!it || typeof it !== 'object') { changed = true; return; }
            const fp = computeContentFp(it);
            if ((it.sourceUid && uidSet.has(it.sourceUid)) || (fp && fpSet.has(fp))) {
                changed = true;
                return;
            }
            if (!it.naskahJudul) {
                const resolved = resolveNaskahJudul(it, titleMap);
                if (resolved) {
                    it.naskahJudul = resolved;
                    changed = true;
                }
            }
            cleaned.push(it);
        });

        if (changed) {
            window.bk78SaveAllItems(cleaned);
        }
    }

    // Eksekusi Hapus Berantai + Dual Tombstone + Pindah ke Tempat Sampah + Flush Cloud
    function deleteItemsZeroZombie(itemIds) {
        if (typeof window.bk78GetAllItems !== 'function' || typeof window.bk78SaveAllItems !== 'function') return 0;
        const idSet = new Set(itemIds || []);
        if (idSet.size === 0) return 0;

        const all = window.bk78GetAllItems();
        const removed = all.filter(it => it && idSet.has(it.id));
        if (removed.length === 0) return 0;
        const kept = all.filter(it => !it || !idSet.has(it.id));

        const nowIso = new Date().toISOString();
        const sess = core()?.getSession();

        // 1. Catat Dual Tombstone (sourceUid + Content Fingerprint)
        const uidSet = getDeletedUidSet();
        removed.forEach(it => { if (it.sourceUid) uidSet.add(it.sourceUid); });
        saveDeletedUidSet(uidSet);
        addDeletedFps(removed);

        // 2. Hapus Berantai dari brankas asal AI/PDF (guru_pdf_soal_bank_v1)
        pruneRemovedFromSourceAiPdfBanks(removed);

        // 3. Pindahkan ke Tempat Sampah agar bisa dipulihkan bila salah hapus
        const trash = getTrashItems();
        const trashIds = new Set(trash.map(t => t.id));
        removed.forEach(it => {
            if (trashIds.has(it.id)) return;
            trash.unshift({
                ...JSON.parse(JSON.stringify(it)),
                contentFp: computeContentFp(it),
                deletedAt: nowIso,
                deletedBy: sess?.nama || 'Guru'
            });
        });
        saveTrashItems(trash);

        // 4. Simpan Bank Soal aktif & bersihkan centangan
        window.bk78SaveAllItems(kept);
        if (window._bk78State && Array.isArray(window._bk78State.selectedIds)) {
            window._bk78State.selectedIds = window._bk78State.selectedIds.filter(id => !idSet.has(id));
        }

        // 5. Segera flush ke Supabase Cloud
        flushCloudAsync();
        return removed.length;
    }

    // =========================================================
    // 3. FILTERING, GROUPING AKORDEON & RENDER UTAMA BANK SOAL
    // =========================================================
    function getScopedAndFilteredContext() {
        const c = core();
        const sess = c?.getSession();
        if (!c || !sess) return null;

        const { school, allowedClasses, isGuruMapel } = c.getSchoolAndClasses(sess);
        const st = window._bk78State;

        if (!st.selectedClassId || !allowedClasses.some(cl => cl.id === st.selectedClassId)) {
            st.selectedClassId = allowedClasses[0]?.id || sess.classId || '';
        }
        const activeClass = allowedClasses.find(cl => cl.id === st.selectedClassId) || { id: st.selectedClassId, namaKelas: 'Kelas' };

        // Saat pertama kali masuk mode folder, tampilkan tab 'ALL' agar semua jenis soal dalam folder langsung terlihat terpisah rapi
        if (!state.firstAutoAllApplied) {
            state.firstAutoAllApplied = true;
            if (st.activeTypeTab === 'PG') st.activeTypeTab = 'ALL';
        }

        // Tarik soal baru dari AI/PDF (sudah terproteksi Dual Tombstone!)
        if (typeof window.bk78SyncFromAiAndPdfBanks === 'function') {
            window.bk78SyncFromAiAndPdfBanks(sess, school.id);
        }
        purgeZombiesAndBackfillTitles();

        const isReadOnly = c.isReadOnly();
        const allItems = typeof window.bk78GetAllItems === 'function' ? window.bk78GetAllItems() : [];
        const empMap = typeof window.bk78ComputeEmpiricalMap === 'function' ? window.bk78ComputeEmpiricalMap(activeClass.id) : new Map();

        const scopedItems = allItems.filter(it => {
            if (st.filterScope === 'school') {
                return it.schoolId === school.id && (it.sharedToSchool || it.classId === activeClass.id || it.guruId === sess.userId);
            }
            return it.classId === activeClass.id || (it.schoolId === school.id && it.guruId === sess.userId);
        });

        const baseFiltered = scopedItems.filter(it => {
            if (st.filterMapel !== 'all' && it.mapel !== st.filterMapel) return false;
            if (st.filterLevel !== 'all' && it.level !== st.filterLevel) return false;
            if (st.filterSource !== 'all' && it.source !== st.filterSource) return false;
            if (state.onlyStarred && !it.starred) return false;
            const usedCnt = Array.isArray(it.usageHistory) ? it.usageHistory.length : 0;
            if (st.filterUsage === 'fresh' && usedCnt > 0) return false;
            if (st.filterUsage === 'used' && usedCnt === 0) return false;
            const q = (st.searchQuery || '').trim().toLowerCase();
            if (q) {
                const hay = `${it.pertanyaan} ${it.naskahJudul || ''} ${it.materi} ${it.tp} ${it.mapel} ${it.indikator}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        const tabCounts = { ALL: baseFiltered.length };
        TYPE_ORDER.forEach(code => {
            tabCounts[code] = baseFiltered.filter(it => it.tipe === code).length;
        });

        const visibleItems = st.activeTypeTab === 'ALL'
            ? baseFiltered
            : baseFiltered.filter(it => it.tipe === st.activeTypeTab);

        const allIdMap = new Map(allItems.map(it => [it.id, it]));
        st.selectedIds = (st.selectedIds || []).filter(id => allIdMap.has(id));
        const selectedSet = new Set(st.selectedIds);
        const selectedItems = st.selectedIds.map(id => allIdMap.get(id)).filter(Boolean);

        const trashForScope = getTrashItems().filter(t =>
            t && (t.classId === activeClass.id || (t.schoolId === school.id && t.guruId === sess.userId))
        );
        const templatesForScope = getSavedTemplates().filter(tpl =>
            tpl && (tpl.classId === activeClass.id || tpl.schoolId === school.id)
        );

        return {
            sess, school, allowedClasses, activeClass, isGuruMapel, isReadOnly,
            allItems, scopedItems, baseFiltered, visibleItems, tabCounts,
            empMap, selectedSet, selectedItems, trashForScope, templatesForScope
        };
    }

    function buildEnhancedItemCardHTML(it, idx, isChecked, empMap, isReadOnly, sess) {
        let html = typeof window.bk78BuildItemCardHTML === 'function'
            ? window.bk78BuildItemCardHTML(it, idx, isChecked, empMap, isReadOnly, sess)
            : '';
        if (!html) return '';

        // Sisipkan tombol Bintang (⭐) di baris meta & label Naskah bila sedang di mode Materi/Datar
        const starBtn = !isReadOnly
            ? `<button type="button" class="bf88-star-btn ${it.starred ? 'is-on' : ''}" title="${it.starred ? 'Hapus dari Soal Unggulan' : 'Tandai sebagai Soal Unggulan (⭐)'}" onclick="window.bf88ToggleStar('${esc(it.id)}')">${it.starred ? '⭐' : '☆'}</button>`
            : (it.starred ? `<span class="bf88-star-badge" title="Soal Unggulan">⭐</span>` : '');

        html = html.replace(
            '<div class="bk78-item-check-col">',
            `<div class="bk78-item-check-col bf88-check-stack">${starBtn}`
        );

        if (state.groupMode !== 'naskah' && it.naskahJudul) {
            html = html.replace(
                '</div>\n        </article>',
                `<div class="siswa-cell-sub" style="margin-top:3px; color:#4f46e5;">📄 Naskah: <strong>${esc(it.naskahJudul)}</strong></div></div>\n        </article>`
            );
        }
        return html;
    }

    function buildGroupedFoldersHTML(visibleItems, ctx) {
        const { selectedSet, empMap, isReadOnly, sess } = ctx;
        const st = window._bk78State;
        const titleMap = buildSourceBankTitleMap();

        // Kelompokkan soal berdasarkan Judul Naskah atau Nama Materi
        const groupMap = new Map(); // groupKey -> { key, title, mapels: Set, sources: Set, items: [] }
        visibleItems.forEach(it => {
            const label = state.groupMode === 'materi'
                ? resolveMateriLabel(it)
                : resolveNaskahJudul(it, titleMap);
            const gKey = `${state.groupMode}::${label.toLowerCase()}`;
            if (!groupMap.has(gKey)) {
                groupMap.set(gKey, {
                    key: gKey,
                    title: label,
                    mapels: new Set(),
                    sources: new Set(),
                    items: []
                });
            }
            const g = groupMap.get(gKey);
            if (it.mapel) g.mapels.add(it.mapel);
            if (it.source) g.sources.add(it.source);
            g.items.push(it);
        });

        const groups = Array.from(groupMap.values());
        state.groupLookup = groups.map(g => ({
            key: g.key,
            title: g.title,
            itemIds: g.items.map(x => x.id)
        }));

        // Default buka 2 folder teratas saat belum diatur user
        groups.forEach((g, idx) => {
            if (state.expandedMap[g.key] === undefined) {
                state.expandedMap[g.key] = idx < 2 || groups.length <= 3;
            }
        });

        return `
            <section class="bf88-folder-list no-print">
                ${groups.map((g, gIdx) => {
                    const isOpen = Boolean(state.expandedMap[g.key]);
                    const typeCounts = {};
                    let selInFolder = 0;
                    g.items.forEach(it => {
                        typeCounts[it.tipe] = (typeCounts[it.tipe] || 0) + 1;
                        if (selectedSet.has(it.id)) selInFolder++;
                    });
                    const allSelected = selInFolder === g.items.length && g.items.length > 0;
                    const mixBadges = TYPE_ORDER
                        .filter(t => typeCounts[t] > 0)
                        .map(t => `<span class="bf88-mix-chip">${typeCounts[t]} ${t}</span>`)
                        .join('');

                    const srcBadges = Array.from(g.sources).map(s =>
                        s === 'ai' ? '<span class="bk78-src-pill bk78-src-ai">✨ AI</span>'
                            : (s === 'pdf' ? '<span class="bk78-src-pill bk78-src-pdf">📄 PDF</span>'
                                : '<span class="bk78-src-pill bk78-src-man">✍️ Manual</span>')
                    ).join('');

                    const mapelTxt = Array.from(g.mapels).slice(0, 2).join(', ');
                    const folderIco = state.groupMode === 'materi' ? '📚' : '📄';

                    // Sub-pemisahan berdasarkan Jenis Soal di dalam folder saat tab 'ALL' aktif
                    let bodyHTML = '';
                    if (isOpen) {
                        if (st.activeTypeTab === 'ALL') {
                            bodyHTML = TYPE_ORDER.map(tCode => {
                                const subItems = g.items.filter(x => x.tipe === tCode);
                                if (subItems.length === 0) return '';
                                const subSel = subItems.filter(x => selectedSet.has(x.id)).length;
                                const subAll = subSel === subItems.length;
                                return `
                                    <div class="bf88-subtype-block">
                                        <div class="bf88-subtype-head">
                                            <div style="display:flex; align-items:center; gap:7px;">
                                                <span class="an73-q-type type-${tCode.toLowerCase()}">${tCode}</span>
                                                <strong>${esc(TYPE_NAMES[tCode] || tCode)} (${subItems.length})</strong>
                                                ${subSel > 0 ? `<span class="bf88-sel-pill">✓ ${subSel} dipilih</span>` : ''}
                                            </div>
                                            ${!isReadOnly ? `
                                                <button type="button" class="btn-sm btn-soft-neutral" style="padding:3px 9px; font-size:0.72rem;"
                                                    onclick="window.bf88ToggleSubTypeInGroup(${gIdx}, '${tCode}', ${!subAll})">
                                                    ${subAll ? '☐ Lepas' : '☑ Pilih Semua'} ${tCode}
                                                </button>
                                            ` : ''}
                                        </div>
                                        <div class="bk78-item-list">
                                            ${subItems.map((it, i) => buildEnhancedItemCardHTML(it, i, selectedSet.has(it.id), empMap, isReadOnly, sess)).join('')}
                                        </div>
                                    </div>
                                `;
                            }).join('');
                        } else {
                            bodyHTML = `
                                <div class="bk78-item-list">
                                    ${g.items.map((it, i) => buildEnhancedItemCardHTML(it, i, selectedSet.has(it.id), empMap, isReadOnly, sess)).join('')}
                                </div>
                            `;
                        }
                    }

                    return `
                        <div class="bf88-folder ${isOpen ? 'is-open' : ''} ${selInFolder > 0 ? 'has-sel' : ''}">
                            <div class="bf88-folder-head" onclick="window.bf88ToggleFolder(${gIdx})">
                                <div class="bf88-fh-left">
                                    <span class="bf88-chev">${isOpen ? '▾' : '▸'}</span>
                                    <span class="bf88-folder-ico">${folderIco}</span>
                                    <div class="bf88-fh-meta">
                                        <div class="bf88-fh-title-row">
                                            <strong>${esc(g.title)}</strong>
                                            ${mapelTxt ? `<span class="ks-group-chip">${esc(mapelTxt)}</span>` : ''}
                                            ${srcBadges}
                                            ${selInFolder > 0 ? `<span class="bf88-sel-pill">✓ ${selInFolder}/${g.items.length} dicentang</span>` : ''}
                                        </div>
                                        <div class="bf88-fh-mix">
                                            <span>Total ${g.items.length} soal:</span> ${mixBadges}
                                        </div>
                                    </div>
                                </div>

                                ${!isReadOnly ? `
                                    <div class="bf88-fh-actions" onclick="event.stopPropagation()">
                                        <button type="button" class="btn-sm ${allSelected ? 'btn-soft-neutral' : 'btn-soft-primary'}"
                                            onclick="window.bf88ToggleSelectFolder(${gIdx}, ${!allSelected})">
                                            ${allSelected ? '☐ Lepas Folder' : '☑ Pilih Folder'}
                                        </button>
                                        <button type="button" class="btn-sm btn-soft-neutral" title="Ubah nama ${state.groupMode === 'materi' ? 'materi' : 'naskah'} folder ini"
                                            onclick="window.bf88RenameFolder(${gIdx})">✏️</button>
                                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus seluruh soal di folder ini"
                                            onclick="window.bf88DeleteFolder(${gIdx})">🗑️</button>
                                    </div>
                                ` : ''}
                            </div>
                            ${isOpen ? `<div class="bf88-folder-body">${bodyHTML}</div>` : ''}
                        </div>
                    `;
                }).join('')}
            </section>
        `;
    }

    function buildTrashViewHTML(trashList, isReadOnly) {
        return `
            <section class="ks-pf-card no-print" style="padding:16px 18px; border:1.5px solid #fecaca;">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row">
                            <h3 style="margin:0;">🗑️ Tempat Sampah Bank Soal (${trashList.length} Butir)</h3>
                            <span class="ks-group-chip">Dilindungi Zero-Zombie Delete</span>
                        </div>
                        <p style="margin:4px 0 0; font-size:0.79rem; color:#64748b;">
                            Soal di sini sudah diblokir permanen dari impor ulang AI/PDF. Klik <strong>Pulihkan</strong> jika ingin mengembalikannya ke Bank Soal, atau <strong>Kosongkan Sampah</strong> untuk menghapus riwayat sampah.
                        </p>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                        <button type="button" class="btn-sm btn-soft-primary" onclick="window.bf88SetViewTrash(false)">
                            ← Kembali ke Bank Soal
                        </button>
                        ${trashList.length > 0 && !isReadOnly ? `
                            <button type="button" class="btn-sm" style="background:#991b1b; color:#fff; border:none; border-radius:8px; padding:6px 11px; font-weight:700; cursor:pointer;"
                                onclick="window.bf88EmptyTrash()">
                                🔥 Kosongkan Sampah
                            </button>
                        ` : ''}
                    </div>
                </div>

                ${trashList.length === 0 ? `
                    <div class="ks-pf-empty-box" style="padding:26px; text-align:center;">
                        ✨ Tempat Sampah kosong.
                    </div>
                ` : `
                    <div style="display:flex; flex-direction:column; gap:8px;">
                        ${trashList.map(t => `
                            <div class="bf88-trash-row">
                                <div style="flex:1; min-width:220px;">
                                    <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap; margin-bottom:4px;">
                                        <span class="an73-q-type type-${String(t.tipe || 'pg').toLowerCase()}">${esc(t.tipe)}</span>
                                        <span class="ks-group-chip">${esc(t.mapel || 'Umum')}</span>
                                        ${t.naskahJudul ? `<span class="ks-group-chip">📄 ${esc(t.naskahJudul)}</span>` : ''}
                                        <small style="color:#64748b;">Dihapus: ${t.deletedAt ? new Date(t.deletedAt).toLocaleString('id-ID') : '-'}</small>
                                    </div>
                                    <div style="font-size:0.86rem; font-weight:600; color:#1e293b;">${esc((t.pertanyaan || '(Soal bergambar)').slice(0, 180))}</div>
                                </div>
                                ${!isReadOnly ? `
                                    <div style="display:flex; gap:6px; align-items:center;">
                                        <button type="button" class="btn-sm btn-soft-success" onclick="window.bf88RestoreTrashItem('${esc(t.id)}')">
                                            ↺ Pulihkan
                                        </button>
                                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus permanen dari sampah"
                                            onclick="window.bf88PurgeSingleTrash('${esc(t.id)}')">✕</button>
                                    </div>
                                ` : ''}
                            </div>
                        `).join('')}
                    </div>
                `}
            </section>
        `;
    }

    function renderBankSoalTahap88(preJenis = '') {
        const appEl = document.getElementById('app');
        const ctx = getScopedAndFilteredContext();
        if (!appEl || !ctx) {
            if (typeof window._bf88OrigRender === 'function') return window._bf88OrigRender(preJenis);
            return false;
        }

        const {
            sess, school, allowedClasses, activeClass, isGuruMapel, isReadOnly,
            scopedItems, visibleItems, tabCounts, empMap, selectedSet, selectedItems,
            trashForScope, templatesForScope
        } = ctx;
        const st = window._bk78State;

        const selByType = {};
        let selMaxSkor = 0;
        let selL3 = 0;
        selectedItems.forEach(it => {
            selByType[it.tipe] = (selByType[it.tipe] || 0) + 1;
            selMaxSkor += Number(it.bobot) || 1;
            if (it.level === 'L3') selL3++;
        });
        const selHotsPct = selectedItems.length > 0 ? Math.round((selL3 / selectedItems.length) * 100) : 0;
        const selKompText = Object.entries(selByType).map(([t, cnt]) => `${cnt} ${t}`).join(' • ');

        const mapelOptions = Array.from(new Set(scopedItems.map(it => it.mapel).filter(Boolean))).sort();
        const activeTests = (typeof window.bk78GetAllTests === 'function' ? window.bk78GetAllTests() : []).filter(t => t.classId === activeClass.id);
        const backRoute = sess.role === 'kepsek' ? '/kepsek/dashboard' : '/guru/dashboard';
        const starredTotal = scopedItems.filter(x => x.starred).length;

        const tabDefs = [
            { code: 'ALL', label: 'Semua Jenis' },
            { code: 'PG',  label: 'Pilihan Ganda' },
            { code: 'PGK', label: 'PG Kompleks' },
            { code: 'BS',  label: 'Benar / Salah' },
            { code: 'JD',  label: 'Menjodohkan' },
            { code: 'IS',  label: 'Isian Singkat' },
            { code: 'UR',  label: 'Uraian / Esai' }
        ];

        appEl.innerHTML = `
            <div class="ks-setor-shell bk78-shell">
                <header class="ks-setor-topbar no-print">
                    <div class="ks-setor-topbar-inner" style="max-width:1380px;">
                        <div class="ks-setor-brand">
                            <span class="ks-brand-badge" style="background:linear-gradient(135deg,#0284c7,#4f46e5);">📦</span>
                            <div>
                                <strong>Gudang Bank Soal & Rakit Asesmen</strong>
                                <span>${esc(school.nama)} • ${esc(activeClass.namaKelas)} • ${esc(sess.nama || 'Guru')}</span>
                            </div>
                        </div>
                        <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                            ${isGuruMapel && allowedClasses.length > 1 ? `
                                <select class="form-control" style="width:auto; padding:6px 10px; font-size:0.8rem;"
                                    onchange="bk78SwitchClass(this.value)">
                                    ${allowedClasses.map(cl => `<option value="${esc(cl.id)}" ${cl.id === activeClass.id ? 'selected' : ''}>${esc(cl.namaKelas)}</option>`).join('')}
                                </select>
                            ` : ''}
                            <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/ai-soal')">✨ Buat Soal AI</button>
                            <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/upload-pdf-soal')">📄 Upload PDF</button>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="bk78BukaModalTesAktif()">
                                🖥️ Tes Siswa (${activeTests.length})
                            </button>
                            <button type="button" class="ks-btn-outline" onclick="navigateTo('${backRoute}')">← Dashboard</button>
                        </div>
                    </div>
                </header>

                <main class="ks-setor-wrap" style="max-width:1380px; padding-bottom:110px;">
                    ${isReadOnly ? `
                        <div class="ks-att-cross-alert no-print" style="margin-bottom:14px;">
                            🔒 Mode Pemantauan Kepala Sekolah (Hanya Lihat): Pengeditan bank soal & penerbitan tes dinonaktifkan.
                        </div>
                    ` : ''}

                    ${state.viewTrash ? buildTrashViewHTML(trashForScope, isReadOnly) : `
                        <!-- PANEL KONTROL, MODE FOLDER & FILTER -->
                        <section class="ks-pf-card no-print" style="margin-bottom:14px; padding:16px 18px;">
                            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                                <div>
                                    <div class="ks-pf-title-row">
                                        <h3>🗂️ Gudang Butir Soal (${scopedItems.length} Butir)</h3>
                                        <span class="ks-active-pill">Terpisah per Naskah / Materi & Jenis Soal</span>
                                    </div>
                                    <p>Soal hasil AI, PDF, dan Manual otomatis tersusun dalam folder. Centang lintas folder atau gunakan <strong>Resep SAS Lintas Materi</strong> lalu terbitkan langsung ke siswa.</p>
                                </div>
                                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                                    ${!isReadOnly ? `
                                        <button type="button" class="ks-btn-primary" style="background:linear-gradient(135deg,#7c3aed,#2563eb);"
                                            onclick="window.bf88BukaModalBlueprintSAS()">
                                            🧩 Resep SAS Lintas Materi
                                        </button>
                                        <button type="button" class="btn-sm btn-soft-primary" onclick="bk78BukaModalAutoPicker()">
                                            ⚡ Auto-Picker
                                        </button>
                                        <button type="button" class="btn-sm btn-soft-neutral" onclick="window.bf88BukaModalTemplates()">
                                            🔖 Template (${templatesForScope.length})
                                        </button>
                                        <button type="button" class="btn-sm btn-soft-primary" onclick="bk78BukaModalManualItem('')">
                                            + Manual
                                        </button>
                                    ` : ''}
                                    <button type="button" class="btn-sm btn-soft-neutral" onclick="window.bf88SetViewTrash(true)">
                                        🗑️ Sampah (${trashForScope.length})
                                    </button>
                                </div>
                            </div>

                            <!-- BAR SAKELAR MODE PENGELOMPOKAN -->
                            <div class="bf88-mode-bar">
                                <div class="bf88-mode-pills">
                                    <span class="bf88-mode-lbl">📂 Kelompokkan:</span>
                                    <button type="button" class="bf88-mode-btn ${state.groupMode === 'naskah' ? 'active' : ''}"
                                        onclick="window.bf88SetGroupMode('naskah')">
                                        📄 Per Judul Naskah
                                    </button>
                                    <button type="button" class="bf88-mode-btn ${state.groupMode === 'materi' ? 'active' : ''}"
                                        onclick="window.bf88SetGroupMode('materi')">
                                        📚 Per Nama Materi
                                    </button>
                                    <button type="button" class="bf88-mode-btn ${state.groupMode === 'flat' ? 'active' : ''}"
                                        onclick="window.bf88SetGroupMode('flat')">
                                        📃 Daftar Datar
                                    </button>
                                </div>

                                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                                    <button type="button" class="bf88-mode-btn ${state.onlyStarred ? 'is-star-active' : ''}"
                                        onclick="window.bf88ToggleOnlyStarred()">
                                        ⭐ Unggulan (${starredTotal})
                                    </button>
                                    ${state.groupMode !== 'flat' ? `
                                        <button type="button" class="btn-sm btn-soft-neutral" onclick="window.bf88ExpandAllFolders(true)">📂 Buka Semua</button>
                                        <button type="button" class="btn-sm btn-soft-neutral" onclick="window.bf88ExpandAllFolders(false)">📁 Tutup Semua</button>
                                    ` : ''}
                                </div>
                            </div>

                            <!-- BAR FILTER MULTI-DIMENSI -->
                            <div class="ks-gtk-filter-row" style="margin-bottom:12px;">
                                <input type="text" class="form-control ks-gtk-search bk78-search-inp"
                                    placeholder="🔍 Cari isi soal, judul naskah, TP, atau nama materi..."
                                    value="${esc(st.searchQuery)}"
                                    oninput="bk78SetFilter('searchQuery', this.value)">

                                <select class="form-control ks-gtk-sel" style="max-width:170px;"
                                    onchange="bk78SetFilter('filterMapel', this.value)">
                                    <option value="all" ${st.filterMapel === 'all' ? 'selected' : ''}>Semua Mapel</option>
                                    ${mapelOptions.map(m => `<option value="${esc(m)}" ${st.filterMapel === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}
                                </select>

                                <select class="form-control ks-gtk-sel" style="max-width:128px;"
                                    onchange="bk78SetFilter('filterLevel', this.value)">
                                    <option value="all" ${st.filterLevel === 'all' ? 'selected' : ''}>Semua Level</option>
                                    <option value="L1" ${st.filterLevel === 'L1' ? 'selected' : ''}>L1 (C1–C2)</option>
                                    <option value="L2" ${st.filterLevel === 'L2' ? 'selected' : ''}>L2 (C3)</option>
                                    <option value="L3" ${st.filterLevel === 'L3' ? 'selected' : ''}>L3 HOTS</option>
                                </select>

                                <select class="form-control ks-gtk-sel" style="max-width:130px;"
                                    onchange="bk78SetFilter('filterSource', this.value)">
                                    <option value="all" ${st.filterSource === 'all' ? 'selected' : ''}>Semua Sumber</option>
                                    <option value="ai" ${st.filterSource === 'ai' ? 'selected' : ''}>✨ Hasil AI</option>
                                    <option value="pdf" ${st.filterSource === 'pdf' ? 'selected' : ''}>📄 Hasil PDF</option>
                                    <option value="manual" ${st.filterSource === 'manual' ? 'selected' : ''}>✍️ Manual</option>
                                </select>

                                <select class="form-control ks-gtk-sel" style="max-width:148px;"
                                    onchange="bk78SetFilter('filterUsage', this.value)">
                                    <option value="all" ${st.filterUsage === 'all' ? 'selected' : ''}>Semua Riwayat</option>
                                    <option value="fresh" ${st.filterUsage === 'fresh' ? 'selected' : ''}>🆕 Belum Dipakai</option>
                                    <option value="used" ${st.filterUsage === 'used' ? 'selected' : ''}>📌 Pernah Dipakai</option>
                                </select>

                                <select class="form-control ks-gtk-sel" style="max-width:150px;"
                                    onchange="bk78SetFilter('filterScope', this.value)">
                                    <option value="mine" ${st.filterScope === 'mine' ? 'selected' : ''}>👤 Bank Kelas Saya</option>
                                    <option value="school" ${st.filterScope === 'school' ? 'selected' : ''}>🏫 Bank Sekolah</option>
                                </select>
                            </div>

                            <!-- TAB PEMISAHAN JENIS SOAL -->
                            <nav class="bk78-type-tabs" role="tablist">
                                ${tabDefs.map(t => {
                                    const cnt = tabCounts[t.code] || 0;
                                    const selInTab = t.code === 'ALL'
                                        ? selectedItems.length
                                        : selectedItems.filter(x => x.tipe === t.code).length;
                                    return `
                                        <button type="button" role="tab"
                                            class="bk78-tab-btn ${st.activeTypeTab === t.code ? 'active' : ''}"
                                            onclick="bk78SwitchTypeTab('${t.code}')">
                                            <span>${t.label}</span>
                                            <em class="bk78-tab-cnt">${cnt}</em>
                                            ${selInTab > 0 ? `<em class="bk78-tab-sel">✓${selInTab}</em>` : ''}
                                        </button>
                                    `;
                                }).join('')}
                            </nav>
                        </section>

                        <!-- DAFTAR SOAL (MODE FOLDER AKORDEON ATAU DATAR) -->
                        ${visibleItems.length === 0 ? `
                            <section class="ks-pf-card no-print" style="text-align:center; padding:38px 22px;">
                                <div style="font-size:2.3rem; margin-bottom:8px;">📦</div>
                                <h3 style="margin:0 0 6px;">Belum Ada Soal pada Filter Ini</h3>
                                <p style="color:#64748b; max-width:520px; margin:0 auto 14px;">
                                    ${scopedItems.length === 0
                                        ? 'Gudang Bank Soal masih kosong. Buat soal lewat <strong>✨ Buat Soal AI</strong>, <strong>📄 Upload PDF</strong>, atau <strong>+ Manual</strong>.'
                                        : 'Coba ubah tab jenis soal ke <strong>Semua Jenis</strong> atau longgarkan filter pencarian di atas.'}
                                </p>
                                <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                                    <button type="button" class="ks-btn-primary" onclick="navigateTo('/guru/ai-soal')">✨ Buat Soal AI</button>
                                    <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/upload-pdf-soal')">📄 Upload PDF Soal</button>
                                </div>
                            </section>
                        ` : (state.groupMode === 'flat'
                            ? `<section class="bk78-item-list no-print">${visibleItems.map((it, i) => buildEnhancedItemCardHTML(it, i, selectedSet.has(it.id), empMap, isReadOnly, sess)).join('')}</section>`
                            : buildGroupedFoldersHTML(visibleItems, ctx))}
                    `}
                </main>

                <!-- KERANJANG RAKIT MENGAMBANG -->
                ${!state.viewTrash && selectedItems.length > 0 && !isReadOnly ? `
                    <div class="bk78-floating-cart no-print">
                        <div class="bk78-cart-info">
                            <strong>✅ ${selectedItems.length} Soal Terpilih</strong>
                            <span>${esc(selKompText)} • Max Skor: <strong>${selMaxSkor}</strong> • HOTS L3: <strong>${selHotsPct}%</strong></span>
                        </div>
                        <div class="bk78-cart-actions">
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="bk78ClearSelection()">✕ Reset</button>
                            <button type="button" class="btn-sm" style="padding:6px 10px; font-size:0.75rem; font-weight:700; border-radius:8px; border:1px solid #475569; background:#1e293b; color:#e2e8f0; cursor:pointer;"
                                onclick="window.bf88BukaModalPindahFolder()">
                                📁 Pindah Folder
                            </button>
                            <button type="button" class="btn-sm" style="padding:6px 10px; font-size:0.75rem; font-weight:700; border-radius:8px; border:1px solid #475569; background:#1e293b; color:#e2e8f0; cursor:pointer;"
                                onclick="window.bf88SimpanTemplateDariPilihan()">
                                🔖 Simpan Template
                            </button>
                            <button type="button" class="ks-btn-outline" style="padding:7px 12px; font-size:0.78rem;"
                                onclick="bk78PrintPaketAB()">
                                🖨️ Paket A & B
                            </button>
                            <button type="button" class="ks-btn-primary" style="padding:8px 14px; font-size:0.81rem;"
                                onclick="bk78BukaModalTerbitkan('${esc(preJenis || '')}')">
                                🚀 Terbitkan Tes
                            </button>
                        </div>
                    </div>
                ` : ''}
            </div>
            <div id="bk78-modal-root"></div>
        `;

        if (typeof window.bk78HydrateVisibleImages === 'function') {
            window.bk78HydrateVisibleImages();
        }
        return true;
    }

    // =========================================================
    // 4. AKSI INTERAKTIF: FOLDER, BINTANG, SAMPAH, PINDAH FOLDER,
    //    RESEP SAS LINTAS MATERI & TEMPLATE NASKAH
    // =========================================================
    window.bf88SetGroupMode = function (mode) {
        if (!['naskah', 'materi', 'flat'].includes(mode)) return;
        state.groupMode = mode;
        state.viewTrash = false;
        renderBankSoalTahap88();
    };

    window.bf88SetViewTrash = function (flag) {
        state.viewTrash = Boolean(flag);
        renderBankSoalTahap88();
    };

    window.bf88ToggleOnlyStarred = function () {
        state.onlyStarred = !state.onlyStarred;
        renderBankSoalTahap88();
    };

    window.bf88ToggleFolder = function (gIdx) {
        const g = state.groupLookup[gIdx];
        if (!g) return;
        state.expandedMap[g.key] = !state.expandedMap[g.key];
        renderBankSoalTahap88();
    };

    window.bf88ExpandAllFolders = function (openFlag) {
        state.groupLookup.forEach(g => {
            state.expandedMap[g.key] = Boolean(openFlag);
        });
        renderBankSoalTahap88();
    };

    window.bf88ToggleSelectFolder = function (gIdx, selectFlag) {
        const g = state.groupLookup[gIdx];
        if (!g || !window._bk78State) return;
        const set = new Set(window._bk78State.selectedIds || []);
        g.itemIds.forEach(id => {
            if (selectFlag) set.add(id);
            else set.delete(id);
        });
        window._bk78State.selectedIds = Array.from(set);
        renderBankSoalTahap88();
    };

    window.bf88ToggleSubTypeInGroup = function (gIdx, tipe, selectFlag) {
        const g = state.groupLookup[gIdx];
        if (!g || !window._bk78State || typeof window.bk78GetAllItems !== 'function') return;
        const gIdSet = new Set(g.itemIds);
        const all = window.bk78GetAllItems();
        const targetIds = all.filter(it => gIdSet.has(it.id) && it.tipe === tipe).map(it => it.id);
        const sel = new Set(window._bk78State.selectedIds || []);
        targetIds.forEach(id => {
            if (selectFlag) sel.add(id);
            else sel.delete(id);
        });
        window._bk78State.selectedIds = Array.from(sel);
        renderBankSoalTahap88();
    };

    window.bf88ToggleStar = function (itemId) {
        if (typeof window.bk78GetAllItems !== 'function' || typeof window.bk78SaveAllItems !== 'function') return;
        const all = window.bk78GetAllItems();
        const it = all.find(x => x.id === itemId);
        if (!it) return;
        it.starred = !it.starred;
        it.updatedAt = new Date().toISOString();
        window.bk78SaveAllItems(all);
        renderBankSoalTahap88();
    };

    window.bf88RenameFolder = function (gIdx) {
        const g = state.groupLookup[gIdx];
        if (!g || typeof window.bk78GetAllItems !== 'function') return;
        const fieldLabel = state.groupMode === 'materi' ? 'Nama Materi / Topik' : 'Judul Naskah';
        const nextTitle = prompt(`Ubah ${fieldLabel} untuk ${g.itemIds.length} soal di folder ini:`, g.title);
        if (!nextTitle || !nextTitle.trim() || nextTitle.trim() === g.title) return;

        const clean = nextTitle.trim();
        const idSet = new Set(g.itemIds);
        const all = window.bk78GetAllItems();
        const nowIso = new Date().toISOString();
        all.forEach(it => {
            if (!idSet.has(it.id)) return;
            if (state.groupMode === 'materi') it.materi = clean;
            else it.naskahJudul = clean;
            it.updatedAt = nowIso;
        });
        window.bk78SaveAllItems(all);
        state.expandedMap[`${state.groupMode}::${clean.toLowerCase()}`] = true;
        if (typeof showToast === 'function') showToast(`✏️ ${fieldLabel} diperbarui menjadi "${clean}".`, 'success');
        renderBankSoalTahap88();
    };

    window.bf88DeleteFolder = function (gIdx) {
        const g = state.groupLookup[gIdx];
        if (!g) return;
        if (!confirm(`Hapus seluruh ${g.itemIds.length} soal pada folder "${g.title}"?\n\nSoal akan dibersihkan dari Bank Soal & sumber AI/PDF (dapat dipulihkan dari tab Sampah).`)) return;
        const cnt = deleteItemsZeroZombie(g.itemIds);
        if (typeof showToast === 'function') showToast(`🗑️ ${cnt} soal dari folder "${g.title}" dipindahkan ke Sampah (Zero-Zombie aktif).`, 'success');
        renderBankSoalTahap88();
    };

    // Tempat Sampah: Pulihkan / Hapus Permanen / Kosongkan
    window.bf88RestoreTrashItem = function (trashId) {
        const trash = getTrashItems();
        const idx = trash.findIndex(t => t.id === trashId);
        if (idx === -1) return;
        const item = trash[idx];

        // Cabut dari Dual Tombstone agar tidak langsung terblokir lagi
        if (item.sourceUid) {
            const uidSet = getDeletedUidSet();
            uidSet.delete(item.sourceUid);
            saveDeletedUidSet(uidSet);
        }
        removeDeletedFp(item.contentFp || computeContentFp(item));

        trash.splice(idx, 1);
        saveTrashItems(trash);

        const restored = { ...item };
        delete restored.deletedAt;
        delete restored.deletedBy;
        delete restored.contentFp;
        restored.updatedAt = new Date().toISOString();

        const all = window.bk78GetAllItems();
        if (!all.some(x => x.id === restored.id)) {
            all.unshift(restored);
            window.bk78SaveAllItems(all);
        }
        flushCloudAsync();
        if (typeof showToast === 'function') showToast('↺ Soal berhasil dipulihkan kembali ke Gudang Bank Soal!', 'success');
        renderBankSoalTahap88();
    };

    window.bf88PurgeSingleTrash = function (trashId) {
        saveTrashItems(getTrashItems().filter(t => t.id !== trashId));
        flushCloudAsync();
        renderBankSoalTahap88();
    };

    window.bf88EmptyTrash = function () {
        if (!confirm('Kosongkan seluruh Tempat Sampah? (Soal tetap terblokir dari impor ulang AI/PDF).')) return;
        const ctx = getScopedAndFilteredContext();
        if (!ctx) return;
        const activeTrashIds = new Set(ctx.trashForScope.map(t => t.id));
        saveTrashItems(getTrashItems().filter(t => !activeTrashIds.has(t.id)));
        flushCloudAsync();
        if (typeof showToast === 'function') showToast('🔥 Tempat Sampah berhasil dikosongkan.', 'info');
        renderBankSoalTahap88();
    };

    // Modal Pindah Folder / Rapikan Materi & Naskah Massal
    window.bf88BukaModalPindahFolder = function () {
        const selIds = window._bk78State?.selectedIds || [];
        if (selIds.length === 0) return;
        const root = document.getElementById('bk78-modal-root');
        if (!root) return;

        const all = window.bk78GetAllItems();
        const titleMap = buildSourceBankTitleMap();
        const existingNaskah = Array.from(new Set(all.map(x => resolveNaskahJudul(x, titleMap)).filter(Boolean))).sort();
        const existingMateri = Array.from(new Set(all.map(x => String(x.materi || '').trim()).filter(Boolean))).sort();

        root.innerHTML = `
            <div class="modal-backdrop" onclick="bk78TutupModal()">
                <div class="modal-box adm-modal-compact" style="max-width:500px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#e0f2fe; color:#0369a1;">RAPIKAN FOLDER MASSAL</span>
                            <h3>📁 Pindahkan ${selIds.length} Soal Terpilih</h3>
                            <p>Isi Judul Naskah dan/atau Nama Materi baru (kosongkan salah satu bila tidak ingin diubah).</p>
                        </div>
                        <button type="button" class="modal-close" onclick="bk78TutupModal()">✕</button>
                    </div>
                    <form class="adm-modal-form" onsubmit="window.bf88ProsesPindahFolder(event)">
                        <div class="adm-modal-scroll">
                            <div class="form-group">
                                <label for="bf88-mv-naskah">📄 Judul Naskah Baru (Opsional)</label>
                                <input type="text" id="bf88-mv-naskah" list="bf88-dl-naskah" class="form-control"
                                    placeholder="Ketik judul baru atau pilih naskah yang sudah ada...">
                                <datalist id="bf88-dl-naskah">
                                    ${existingNaskah.map(n => `<option value="${esc(n)}"></option>`).join('')}
                                </datalist>
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="bf88-mv-materi">📚 Nama Materi / Bab Baru (Opsional)</label>
                                <input type="text" id="bf88-mv-materi" list="bf88-dl-materi" class="form-control"
                                    placeholder="Ketik nama materi seragam atau pilih yang sudah ada...">
                                <datalist id="bf88-dl-materi">
                                    ${existingMateri.map(m => `<option value="${esc(m)}"></option>`).join('')}
                                </datalist>
                            </div>
                        </div>
                        <div class="modal-actions adm-modal-footer-sticky">
                            <button type="button" class="btn btn-secondary" onclick="bk78TutupModal()">Batal</button>
                            <button type="submit" class="btn btn-primary">📁 Pindahkan Sekarang</button>
                        </div>
                    </form>
                </div>
            </div>
        `;
    };

    window.bf88ProsesPindahFolder = function (event) {
        event.preventDefault();
        const newNaskah = (document.getElementById('bf88-mv-naskah')?.value || '').trim();
        const newMateri = (document.getElementById('bf88-mv-materi')?.value || '').trim();
        if (!newNaskah && !newMateri) {
            if (typeof showToast === 'function') showToast('Isi minimal Judul Naskah atau Nama Materi tujuan.', 'warning');
            return;
        }
        const idSet = new Set(window._bk78State?.selectedIds || []);
        const all = window.bk78GetAllItems();
        const nowIso = new Date().toISOString();
        let moved = 0;
        all.forEach(it => {
            if (!idSet.has(it.id)) return;
            if (newNaskah) it.naskahJudul = newNaskah;
            if (newMateri) it.materi = newMateri;
            it.updatedAt = nowIso;
            moved++;
        });
        window.bk78SaveAllItems(all);
        if (newNaskah) state.expandedMap[`naskah::${newNaskah.toLowerCase()}`] = true;
        if (newMateri) state.expandedMap[`materi::${newMateri.toLowerCase()}`] = true;
        if (typeof window.bk78TutupModal === 'function') window.bk78TutupModal();
        if (typeof showToast === 'function') showToast(`📁 ${moved} soal berhasil dirapikan ke folder tujuan!`, 'success');
        renderBankSoalTahap88();
    };

    // Modal Blueprint Rakit SAS Lintas Materi
    window.bf88BukaModalBlueprintSAS = function () {
        const root = document.getElementById('bk78-modal-root');
        const ctx = getScopedAndFilteredContext();
        if (!root || !ctx) return;

        const mapelFilter = window._bk78State.filterMapel;
        const pool = ctx.scopedItems.filter(it => mapelFilter === 'all' || it.mapel === mapelFilter);

        const byMateri = new Map();
        pool.forEach(it => {
            const mat = resolveMateriLabel(it);
            if (!byMateri.has(mat)) {
                byMateri.set(mat, { materi: mat, PG: [], IS: [], UR: [], OTHER: [] });
            }
            const b = byMateri.get(mat);
            if (it.tipe === 'PG') b.PG.push(it);
            else if (it.tipe === 'IS') b.IS.push(it);
            else if (it.tipe === 'UR') b.UR.push(it);
            else b.OTHER.push(it);
        });
        const rows = Array.from(byMateri.values()).sort((a, b) => a.materi.localeCompare(b.materi));
        window._bf88BpRows = rows;

        root.innerHTML = `
            <div class="modal-backdrop" onclick="bk78TutupModal()">
                <div class="modal-box adm-modal-compact" style="max-width:740px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#ede9fe; color:#6d28d9;">BLUEPRINT RAKIT SAS LINTAS MATERI</span>
                            <h3>🧩 Resep Soal Proporsional per Bab / Materi</h3>
                            <p>Tentukan jumlah soal yang diambil dari tiap materi. Sistem otomatis mencentangkan soal terbaik di keranjang rakit.</p>
                        </div>
                        <button type="button" class="modal-close" onclick="bk78TutupModal()">✕</button>
                    </div>
                    <form class="adm-modal-form" onsubmit="window.bf88RunBlueprintSAS(event)">
                        <div class="adm-modal-scroll">
                            ${rows.length === 0 ? `
                                <div class="ks-pf-empty-box">Belum ada stok soal di Bank Soal untuk dirakit.</div>
                            ` : `
                                <div class="al82-table-scroll">
                                    <table class="data-table al82-mini-table">
                                        <thead>
                                            <tr>
                                                <th>Materi / Bab</th>
                                                <th class="col-center" style="width:92px;">PG</th>
                                                <th class="col-center" style="width:92px;">Isian</th>
                                                <th class="col-center" style="width:92px;">Uraian</th>
                                                <th class="col-center" style="width:92px;">Lainnya</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            ${rows.map((r, i) => `
                                                <tr>
                                                    <td><strong>${esc(r.materi)}</strong></td>
                                                    ${['PG', 'IS', 'UR', 'OTHER'].map(k => {
                                                        const max = r[k].length;
                                                        return `
                                                            <td class="col-center">
                                                                <div style="display:inline-flex; align-items:center; gap:3px;">
                                                                    <input type="number" class="form-control bf88-bp-inp"
                                                                        data-row="${i}" data-kind="${k}"
                                                                        min="0" max="${max}" value="0" ${max === 0 ? 'disabled' : ''}
                                                                        oninput="window.bf88UpdateBpTotal()">
                                                                    <small style="color:#64748b;">/${max}</small>
                                                                </div>
                                                            </td>
                                                        `;
                                                    }).join('')}
                                                </tr>
                                            `).join('')}
                                        </tbody>
                                    </table>
                                </div>
                                <div style="display:flex; gap:14px; flex-wrap:wrap; margin-top:10px;">
                                    <label class="an73-toggle-label" style="margin:0;">
                                        <input type="checkbox" id="bf88-bp-fresh" checked>
                                        <span>🆕 Prioritaskan soal Fresh (belum dipakai)</span>
                                    </label>
                                    <label class="an73-toggle-label" style="margin:0;">
                                        <input type="checkbox" id="bf88-bp-star" checked>
                                        <span>⭐ Prioritaskan soal Unggulan (Bintang)</span>
                                    </label>
                                </div>
                                <div id="bf88-bp-total" class="dd86-pool-preview" style="margin-top:8px;">
                                    Total target rakit: <strong>0 soal</strong>
                                </div>
                            `}
                        </div>
                        <div class="modal-actions adm-modal-footer-sticky">
                            <button type="button" class="btn btn-secondary" onclick="bk78TutupModal()">Batal</button>
                            <button type="submit" class="btn btn-primary" ${rows.length === 0 ? 'disabled' : ''}>🧩 Centang Sesuai Resep</button>
                        </div>
                    </form>
                </div>
            </div>
        `;
    };

    window.bf88UpdateBpTotal = function () {
        const el = document.getElementById('bf88-bp-total');
        if (!el) return;
        const sums = { PG: 0, IS: 0, UR: 0, OTHER: 0 };
        document.querySelectorAll('.bf88-bp-inp').forEach(inp => {
            const v = Math.max(0, Math.min(parseInt(inp.max, 10) || 0, parseInt(inp.value, 10) || 0));
            sums[inp.dataset.kind] += v;
        });
        const total = sums.PG + sums.IS + sums.UR + sums.OTHER;
        el.innerHTML = `Total target rakit: <strong>${total} soal</strong> (${sums.PG} PG • ${sums.IS} Isian • ${sums.UR} Uraian • ${sums.OTHER} Lainnya)`;
    };

    window.bf88RunBlueprintSAS = function (event) {
        event.preventDefault();
        const rows = window._bf88BpRows || [];
        const preferFresh = Boolean(document.getElementById('bf88-bp-fresh')?.checked);
        const preferStar  = Boolean(document.getElementById('bf88-bp-star')?.checked);
        const pickedIds = [];

        const scoreCand = (it) => {
            let s = Math.random();
            if (preferFresh && (!it.usageHistory || it.usageHistory.length === 0)) s += 20;
            if (preferStar && it.starred) s += 10;
            return s;
        };

        document.querySelectorAll('.bf88-bp-inp').forEach(inp => {
            const rowIdx = parseInt(inp.dataset.row, 10);
            const kind = inp.dataset.kind;
            const want = Math.max(0, Math.min(parseInt(inp.max, 10) || 0, parseInt(inp.value, 10) || 0));
            if (want <= 0 || !rows[rowIdx]) return;
            const bucket = [...(rows[rowIdx][kind] || [])].sort((a, b) => scoreCand(b) - scoreCand(a));
            bucket.slice(0, want).forEach(it => pickedIds.push(it.id));
        });

        if (pickedIds.length === 0) {
            if (typeof showToast === 'function') showToast('Isi minimal 1 jumlah soal pada salah satu materi.', 'warning');
            return;
        }
        window._bk78State.selectedIds = Array.from(new Set(pickedIds));
        if (typeof window.bk78TutupModal === 'function') window.bk78TutupModal();
        if (typeof showToast === 'function') showToast(`🧩 ${window._bk78State.selectedIds.length} soal lintas materi berhasil dicentang sesuai resep!`, 'success');
        renderBankSoalTahap88();
    };

    // Simpan & Muat Template Naskah
    window.bf88SimpanTemplateDariPilihan = function () {
        const selIds = window._bk78State?.selectedIds || [];
        if (selIds.length === 0) return;
        const nama = prompt('Beri nama Template Naskah ini (misal: Template SAS Sem 1 — Matematika):', `Template ${selIds.length} Soal`);
        if (!nama || !nama.trim()) return;

        const ctx = getScopedAndFilteredContext();
        const list = getSavedTemplates();
        list.unshift({
            id: 'tpl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            nama: nama.trim(),
            schoolId: ctx?.school?.id || '',
            classId: ctx?.activeClass?.id || '',
            itemIds: [...selIds],
            createdAt: new Date().toISOString()
        });
        saveTemplates(list);
        if (typeof showToast === 'function') showToast(`🔖 Template "${nama.trim()}" (${selIds.length} soal) tersimpan!`, 'success');
        renderBankSoalTahap88();
    };

    window.bf88BukaModalTemplates = function () {
        const root = document.getElementById('bk78-modal-root');
        const ctx = getScopedAndFilteredContext();
        if (!root || !ctx) return;
        const tpls = ctx.templatesForScope;
        const activeIdSet = new Set(ctx.allItems.map(x => x.id));

        root.innerHTML = `
            <div class="modal-backdrop" onclick="bk78TutupModal()">
                <div class="modal-box adm-modal-compact" style="max-width:560px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#dbeafe; color:#1d4ed8;">SAVED BLUEPRINT</span>
                            <h3>🔖 Template Naskah Tersimpan (${tpls.length})</h3>
                            <p>Muat ulang kombinasi soal lintas materi ke keranjang rakit dalam 1 klik.</p>
                        </div>
                        <button type="button" class="modal-close" onclick="bk78TutupModal()">✕</button>
                    </div>
                    <div class="adm-modal-scroll" style="display:flex; flex-direction:column; gap:8px;">
                        ${tpls.length === 0 ? `
                            <div class="ks-pf-empty-box" style="padding:22px;">
                                Belum ada template tersimpan. Centang beberapa soal lalu klik <strong>🔖 Simpan Template</strong> di keranjang bawah.
                            </div>
                        ` : tpls.map(t => {
                            const validCnt = (t.itemIds || []).filter(id => activeIdSet.has(id)).length;
                            return `
                                <div class="bf88-trash-row">
                                    <div>
                                        <strong>${esc(t.nama)}</strong>
                                        <small style="display:block; color:#64748b;">
                                            ${validCnt} dari ${(t.itemIds || []).length} soal tersedia • ${t.createdAt ? new Date(t.createdAt).toLocaleDateString('id-ID') : ''}
                                        </small>
                                    </div>
                                    <div style="display:flex; gap:6px;">
                                        <button type="button" class="btn-sm btn-soft-primary" ${validCnt === 0 ? 'disabled' : ''}
                                            onclick="window.bf88LoadTemplate('${esc(t.id)}')">
                                            📥 Muat (${validCnt})
                                        </button>
                                        <button type="button" class="ks-icon-btn ks-icon-del" onclick="window.bf88DeleteTemplate('${esc(t.id)}')">🗑️</button>
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="bk78TutupModal()">Tutup</button>
                    </div>
                </div>
            </div>
        `;
    };

    window.bf88LoadTemplate = function (tplId) {
        const tpl = getSavedTemplates().find(t => t.id === tplId);
        if (!tpl) return;
        const activeSet = new Set(window.bk78GetAllItems().map(x => x.id));
        const valid = (tpl.itemIds || []).filter(id => activeSet.has(id));
        window._bk78State.selectedIds = valid;
        if (typeof window.bk78TutupModal === 'function') window.bk78TutupModal();
        if (typeof showToast === 'function') showToast(`📥 ${valid.length} soal dari "${tpl.nama}" dimuat ke keranjang rakit!`, 'success');
        renderBankSoalTahap88();
    };

    window.bf88DeleteTemplate = function (tplId) {
        saveTemplates(getSavedTemplates().filter(t => t.id !== tplId));
        window.bf88BukaModalTemplates();
    };

    // =========================================================
    // 5. PASANG WRAPPER NON-DESTRUKTIF PADA TAHAP 78, 81 & 86
    // =========================================================
    function installBankFolderWrappers() {
        if (state.hooksInstalled) return;
        if (typeof window.renderHalamanBankSoal !== 'function') return;

        // A. Bungkus bk78ReadKey agar auto-sync menyaring Dual Tombstone (ID + Content Fingerprint)
        if (typeof window.bk78ReadKey === 'function' && !window.bk78ReadKey._isBf88Wrapped) {
            const origRead = window.bk78ReadKey;
            window.bk78ReadKey = function (key, fallback) {
                const res = origRead.apply(this, arguments);
                if (state.inMaskedSync && key === PDF_AI_BANK_KEY) {
                    return maskSourceBanksWithDualTombstones(res);
                }
                return res;
            };
            window.bk78ReadKey._isBf88Wrapped = true;
        }

        // B. Bungkus bk78SyncFromAiAndPdfBanks dengan Dual Tombstone + Backfill naskahJudul
        if (typeof window.bk78SyncFromAiAndPdfBanks === 'function' && !window.bk78SyncFromAiAndPdfBanks._isBf88Wrapped) {
            const origSync = window.bk78SyncFromAiAndPdfBanks;
            window.bk78SyncFromAiAndPdfBanks = function (...args) {
                state.inMaskedSync = true;
                let added = 0;
                try {
                    added = origSync.apply(this, args);
                } finally {
                    state.inMaskedSync = false;
                }
                purgeZombiesAndBackfillTitles();
                return added;
            };
            window.bk78SyncFromAiAndPdfBanks._isBf88Wrapped = true;
        }

        // C. Ganti bk78DeleteItem & dg81DeleteSelectedBulk dengan Zero-Zombie Cascading Delete
        window.bk78DeleteItem = function (itemId) {
            if (!confirm('Hapus butir soal ini dari Gudang Bank Soal? (Bisa dipulihkan lewat tab Sampah).')) return;
            const cnt = deleteItemsZeroZombie([itemId]);
            if (cnt > 0 && typeof showToast === 'function') {
                showToast('🗑️ Soal dihapus bersih (Zero-Zombie aktif) & dipindahkan ke Sampah.', 'info');
            }
            renderBankSoalTahap88();
        };

        window.dg81DeleteSelectedBulk = function () {
            const selIds = Array.isArray(window._bk78State?.selectedIds) ? [...window._bk78State.selectedIds] : [];
            if (selIds.length === 0) return;
            if (!confirm(`Hapus ${selIds.length} soal terpilih dari Bank Soal & sumber AI/PDF?`)) return;
            const cnt = deleteItemsZeroZombie(selIds);
            if (typeof showToast === 'function') {
                showToast(`🗑️ ${cnt} soal berhasil dihapus sekaligus (Zero-Zombie aktif).`, 'success');
            }
            renderBankSoalTahap88();
        };

        // D. Tambahkan input Judul Naskah di modal Tambah/Edit Soal Manual (78)
        if (typeof window.bk78BukaModalManualItem === 'function' && !window.bk78BukaModalManualItem._isBf88Wrapped) {
            const origManModal = window.bk78BukaModalManualItem;
            window.bk78BukaModalManualItem = function (editId = '') {
                const res = origManModal.apply(this, arguments);
                setTimeout(() => {
                    const matInp = document.getElementById('bk78-m-materi');
                    const matGroup = matInp?.closest('.form-group');
                    if (!matGroup || document.getElementById('bf88-m-naskah')) return;

                    const cur = editId ? window.bk78GetAllItems().find(x => x.id === editId) : null;
                    const titleMap = buildSourceBankTitleMap();
                    const allTitles = Array.from(new Set(window.bk78GetAllItems().map(x => resolveNaskahJudul(x, titleMap)).filter(Boolean))).sort();

                    const div = document.createElement('div');
                    div.className = 'form-group';
                    div.innerHTML = `
                        <label for="bf88-m-naskah">📄 Judul Naskah / Folder</label>
                        <input type="text" id="bf88-m-naskah" list="bf88-m-naskah-dl" class="form-control"
                            value="${esc(cur?.naskahJudul || '')}" placeholder="Contoh: Latihan Bab 2 Pecahan">
                        <datalist id="bf88-m-naskah-dl">
                            ${allTitles.map(t => `<option value="${esc(t)}"></option>`).join('')}
                        </datalist>
                    `;
                    matGroup.parentElement?.insertAdjacentElement('afterend', div);
                }, 20);
                return res;
            };
            window.bk78BukaModalManualItem._isBf88Wrapped = true;
        }

        if (typeof window.bk78SimpanManualItem === 'function' && !window.bk78SimpanManualItem._isBf88Wrapped) {
            const origSaveMan = window.bk78SimpanManualItem;
            window.bk78SimpanManualItem = function (event, editId) {
                const naskahVal = (document.getElementById('bf88-m-naskah')?.value || '').trim();
                const res = origSaveMan.apply(this, arguments);
                // Simpan naskahJudul & izinkan soal yang sengaja diketik ulang secara manual
                const all = window.bk78GetAllItems();
                const target = editId ? all.find(x => x.id === editId) : all[0];
                if (target) {
                    if (naskahVal) target.naskahJudul = naskahVal;
                    removeDeletedFp(computeContentFp(target));
                    window.bk78SaveAllItems(all);
                    renderBankSoalTahap88();
                }
                return res;
            };
            window.bk78SimpanManualItem._isBf88Wrapped = true;
        }

        // E. Upgrade renderHalamanBankSoal dengan Tampilan Folder Akordeon Tahap 88
        window._bf88OrigRender = window.renderHalamanBankSoal;
        window.renderHalamanBankSoal = function (preJenis = '') {
            return renderBankSoalTahap88(preJenis);
        };

        state.hooksInstalled = true;
    }

    window.addEventListener('DOMContentLoaded', () => {
        installBankFolderWrappers();
        setTimeout(() => {
            installBankFolderWrappers();
            const p = (window.location.hash.replace(/^#/, '').split('?')[0] || '/').toLowerCase();
            if (p === '/guru/bank-soal' || p.startsWith('/guru/bank-soal/')) {
                const rest = p.slice('/guru/bank-soal'.length).replace(/^\/+/, '');
                renderBankSoalTahap88(rest);
            }
        }, 460);
    });
})();