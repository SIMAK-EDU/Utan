/* =========================================================
   TAHAP 81: DELETE & SYNC GUARD (js/delete-sync-guard.js)
   - NON-DESTRUKTIF: TANPA MEMBONGKAR FILE LAMA & style.css
   - TOMBSTONE PERMANEN BANK SOAL AI/PDF (ANTI-IMPOR ULANG)
   - TOMBOL HAPUS MASSAL 1-KLIK DI KERANJANG BANK SOAL
   - ANTREAN KIRIM BERURUTAN (FIFO) KE SUPABASE /rest/v1/
   - PERISAI ANTI-GEMA REALTIME / STALE PULL SAAT HAPUS CEPAT
   ========================================================= */

(function initDeleteSyncGuard() {
    if (window._dg81Initialized) return;
    window._dg81Initialized = true;

    const DELETED_UIDS_KEY = 'guru_item_bank_deleted_v1';
    const PDF_AI_BANK_KEY = 'guru_pdf_soal_bank_v1';
    const SHIELD_WINDOW_MS = 8000;
    const MAX_TOMBSTONES = 2000;

    const state = {
        userTurnActive: false,
        userTurnTimer: 0,
        pendingWrites: 0,
        writeQueue: Promise.resolve(),
        lastWriteDoneAt: 0,
        shieldMap: new Map(), // key -> { deletedIds: Set<string>, until: number }
        inBankSync: false,
        bankWrapped: false,
        blockedResurrections: 0
    };
    window._dg81State = state;

    // =========================================================
    // 1. PELACAK AKSI PENGGUNA (BEDAKAN KLIK USER VS ECHO CLOUD)
    // =========================================================
    function markUserTurn() {
        state.userTurnActive = true;
        if (state.userTurnTimer) clearTimeout(state.userTurnTimer);
        state.userTurnTimer = setTimeout(() => {
            state.userTurnActive = false;
        }, 0);
    }

    ['click', 'submit', 'change', 'keydown'].forEach((evName) => {
        document.addEventListener(evName, markUserTurn, true);
    });

    // Pastikan penghapusan tepat sesudah popup confirm() tetap terdeteksi sebagai aksi user
    if (typeof window.confirm === 'function' && !window.confirm._isDg81Wrapped) {
        const origConfirm = window.confirm.bind(window);
        window.confirm = function (...args) {
            const res = origConfirm(...args);
            if (res) markUserTurn();
            return res;
        };
        window.confirm._isDg81Wrapped = true;
    }

    // =========================================================
    // 2. ANTREAN KIRIM BERURUTAN (FIFO) KE SUPABASE /rest/v1/
    // =========================================================
    function isSupabaseRestUrl(input) {
        try {
            const cfgUrl = String(window.PORTAL_CLOUD_CONFIG?.url || '').replace(/\/+$/, '');
            if (!cfgUrl) return false;
            const reqUrl = typeof input === 'string' ? input : (input?.url || '');
            return Boolean(reqUrl && reqUrl.startsWith(cfgUrl + '/rest/v1/'));
        } catch (e) {
            return false;
        }
    }

    function getFetchMethod(input, init) {
        return String(init?.method || (typeof input !== 'string' ? input?.method : '') || 'GET').toUpperCase();
    }

    function waitWithTimeout(promise, ms) {
        return Promise.race([
            Promise.resolve(promise).catch(() => {}),
            new Promise((resolve) => setTimeout(resolve, ms))
        ]);
    }

    if (typeof window.fetch === 'function' && !window.fetch._isDg81Wrapped) {
        const origFetch = window.fetch.bind(window);
        window.fetch = function (input, init) {
            if (!isSupabaseRestUrl(input)) {
                return origFetch(input, init);
            }

            const method = getFetchMethod(input, init);
            const isWrite = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method);

            if (isWrite) {
                const runWrite = () => {
                    state.pendingWrites++;
                    return origFetch(input, init).finally(() => {
                        state.pendingWrites = Math.max(0, state.pendingWrites - 1);
                        state.lastWriteDoneAt = Date.now();
                    });
                };
                const resPromise = state.writeQueue.then(runWrite, runWrite);
                state.writeQueue = resPromise.catch(() => {});
                return resPromise;
            }

            // Jika ada GET (pull) saat antrean tulis belum selesai, tunggu antrean tulis beres dulu
            if (method === 'GET' && state.pendingWrites > 0) {
                return waitWithTimeout(state.writeQueue, 4500).then(() => origFetch(input, init));
            }

            return origFetch(input, init);
        };
        window.fetch._isDg81Wrapped = true;
    }

    // =========================================================
    // 3. PERISAI ANTI-GEMA DI Storage.prototype.setItem
    // =========================================================
    const nativeGetItem = Storage.prototype.getItem;
    const nativeSetItem = Storage.prototype.setItem;

    function shouldInspectStorageKey(key) {
        const k = String(key || '');
        if (!k) return false;
        if (k.includes(DELETED_UIDS_KEY)) return false;
        if (k === 'edusmart_session' || k === 'session') return false;
        if (k.startsWith('gp79_') || k.startsWith('sb-')) return false;
        return true;
    }

    function safeParseJson(str) {
        if (typeof str !== 'string') return null;
        const s = str.trim();
        if (!s || (s[0] !== '[' && s[0] !== '{')) return null;
        try {
            return JSON.parse(s);
        } catch (e) {
            return null;
        }
    }

    // Ekstrak ID item dari Array objek ([{id:...}]) maupun Object peta kelas ({ classId: [{id:...}] })
    function extractCollectionIds(parsed) {
        const ids = new Set();
        if (!parsed || typeof parsed !== 'object') return ids;

        if (Array.isArray(parsed)) {
            parsed.forEach((it) => {
                if (it && typeof it === 'object' && it.id !== undefined && it.id !== null && it.id !== '') {
                    ids.add(`arr::${String(it.id)}`);
                }
            });
            return ids;
        }

        Object.entries(parsed).forEach(([bucketKey, val]) => {
            if (!Array.isArray(val)) return;
            val.forEach((it) => {
                if (it && typeof it === 'object' && it.id !== undefined && it.id !== null && it.id !== '') {
                    ids.add(`map::${bucketKey}::${String(it.id)}`);
                }
            });
        });
        return ids;
    }

    function stripResurrectedIds(parsed, deletedIdsSet) {
        if (!parsed || typeof parsed !== 'object' || deletedIdsSet.size === 0) {
            return { changed: false, data: parsed };
        }

        if (Array.isArray(parsed)) {
            let changed = false;
            const filtered = parsed.filter((it) => {
                if (it && typeof it === 'object' && it.id !== undefined && deletedIdsSet.has(`arr::${String(it.id)}`)) {
                    changed = true;
                    return false;
                }
                return true;
            });
            return { changed, data: filtered };
        }

        let changed = false;
        const out = { ...parsed };
        Object.keys(out).forEach((bucketKey) => {
            if (!Array.isArray(out[bucketKey])) return;
            const origArr = out[bucketKey];
            const filtered = origArr.filter((it) => {
                if (it && typeof it === 'object' && it.id !== undefined && deletedIdsSet.has(`map::${bucketKey}::${String(it.id)}`)) {
                    changed = true;
                    return false;
                }
                return true;
            });
            if (filtered.length !== origArr.length) out[bucketKey] = filtered;
        });
        return { changed, data: out };
    }

    if (!Storage.prototype.setItem._isDg81Wrapped) {
        Storage.prototype.setItem = function (key, value) {
            try {
                if (this === window.localStorage && shouldInspectStorageKey(key)) {
                    const nextParsed = safeParseJson(String(value));
                    if (nextParsed) {
                        const prevRaw = nativeGetItem.call(this, key);
                        const prevParsed = safeParseJson(prevRaw);
                        const now = Date.now();
                        const existingShield = state.shieldMap.get(key);

                        if (state.userTurnActive) {
                            // Aksi langsung dari pengguna: catat ID yang baru saja dihapus ke perisai
                            if (prevParsed) {
                                const prevIds = extractCollectionIds(prevParsed);
                                const nextIds = extractCollectionIds(nextParsed);
                                const newlyRemoved = [];
                                prevIds.forEach((idTag) => {
                                    if (!nextIds.has(idTag)) newlyRemoved.push(idTag);
                                });

                                if (newlyRemoved.length > 0) {
                                    const entry = existingShield || { deletedIds: new Set(), until: 0 };
                                    newlyRemoved.forEach((idTag) => entry.deletedIds.add(idTag));
                                    entry.until = now + SHIELD_WINDOW_MS;
                                    state.shieldMap.set(key, entry);
                                } else if (existingShield) {
                                    // Jika user sengaja menambahkan ulang ID tertentu, lepaskan dari daftar blokir
                                    nextIds.forEach((idTag) => existingShield.deletedIds.delete(idTag));
                                }
                            }
                        } else if (existingShield) {
                            // Penulisan asinkron (Realtime echo / background pull)
                            const stillProtected = now < existingShield.until || state.pendingWrites > 0;
                            if (stillProtected && existingShield.deletedIds.size > 0) {
                                const res = stripResurrectedIds(nextParsed, existingShield.deletedIds);
                                if (res.changed) {
                                    state.blockedResurrections++;
                                    return nativeSetItem.call(this, key, JSON.stringify(res.data));
                                }
                            } else if (!stillProtected) {
                                state.shieldMap.delete(key);
                            }
                        }
                    }
                }
            } catch (e) {}

            return nativeSetItem.call(this, key, value);
        };
        Storage.prototype.setItem._isDg81Wrapped = true;
    }

    // =========================================================
    // 4. TOMBSTONE PERMANEN BANK SOAL AI/PDF + HAPUS MASSAL
    // =========================================================
    function dg81GetDeletedUids() {
        try {
            if (typeof window.bk78ReadKey === 'function') {
                const list = window.bk78ReadKey(DELETED_UIDS_KEY, []);
                return new Set(Array.isArray(list) ? list : []);
            }
            const raw = localStorage.getItem('edusmart_' + DELETED_UIDS_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            return new Set(Array.isArray(parsed) ? parsed : []);
        } catch (e) {
            return new Set();
        }
    }

    function dg81SaveDeletedUids(uidSet) {
        const arr = Array.from(uidSet).slice(-MAX_TOMBSTONES);
        try {
            if (typeof window.bk78WriteKey === 'function') {
                window.bk78WriteKey(DELETED_UIDS_KEY, arr);
            } else {
                localStorage.setItem('edusmart_' + DELETED_UIDS_KEY, JSON.stringify(arr));
            }
        } catch (e) {}
    }

    function dg81MarkItemsDeleted(removedItems) {
        const uids = (removedItems || [])
            .map((it) => it && it.sourceUid)
            .filter(Boolean);
        if (uids.length === 0) return;

        const set = dg81GetDeletedUids();
        let added = 0;
        uids.forEach((u) => {
            if (!set.has(u)) {
                set.add(u);
                added++;
            }
        });
        if (added > 0) dg81SaveDeletedUids(set);
    }

    function dg81FilterDeletedFromSourceBanks(rawBanks, deletedSet) {
        if (!rawBanks || typeof rawBanks !== 'object' || deletedSet.size === 0) return rawBanks;
        const cloned = {};
        Object.entries(rawBanks).forEach(([classId, bankList]) => {
            if (!Array.isArray(bankList)) {
                cloned[classId] = bankList;
                return;
            }
            cloned[classId] = bankList.map((bank) => {
                if (!bank || !Array.isArray(bank.questions)) return bank;
                // Ganti soal yang sudah dihapus dengan null agar urutan idx soal lain tetap identik
                const maskedQuestions = bank.questions.map((q, idx) => {
                    if (!q) return null;
                    const uid = `${bank.id}::${q.id || idx}`;
                    return deletedSet.has(uid) ? null : q;
                });
                return { ...bank, questions: maskedQuestions };
            });
        });
        return cloned;
    }

    function dg81PurgeTombstonedBankItems() {
        if (typeof window.bk78GetAllItems !== 'function' || typeof window.bk78SaveAllItems !== 'function') return;
        const deletedSet = dg81GetDeletedUids();
        if (deletedSet.size === 0) return;

        const all = window.bk78GetAllItems();
        const cleaned = all.filter((it) => !(it && it.sourceUid && deletedSet.has(it.sourceUid)));
        if (cleaned.length !== all.length) {
            markUserTurn();
            window.bk78SaveAllItems(cleaned);
        }
    }

    function installBankSoalGuards() {
        if (state.bankWrapped) return;
        if (typeof window.bk78SyncFromAiAndPdfBanks !== 'function') return;

        // A. Bungkus bk78ReadKey agar saat auto-sync Bank Soal melewati soal yang sudah di-tombstone
        if (typeof window.bk78ReadKey === 'function' && !window.bk78ReadKey._isDg81Wrapped) {
            const origReadKey = window.bk78ReadKey;
            window.bk78ReadKey = function (key, fallback) {
                const res = origReadKey.apply(this, arguments);
                if (state.inBankSync && key === PDF_AI_BANK_KEY) {
                    const deletedSet = dg81GetDeletedUids();
                    if (deletedSet.size > 0) {
                        return dg81FilterDeletedFromSourceBanks(res, deletedSet);
                    }
                }
                return res;
            };
            window.bk78ReadKey._isDg81Wrapped = true;
        }

        // B. Bungkus bk78SyncFromAiAndPdfBanks
        const origSync = window.bk78SyncFromAiAndPdfBanks;
        window.bk78SyncFromAiAndPdfBanks = function (...args) {
            dg81PurgeTombstonedBankItems();
            state.inBankSync = true;
            try {
                return origSync.apply(this, args);
            } finally {
                state.inBankSync = false;
            }
        };
        window.bk78SyncFromAiAndPdfBanks._isDg81Wrapped = true;

        // C. Bungkus bk78DeleteItem agar mencatat sourceUid ke tombstone sebelum menghapus
        window.bk78DeleteItem = function (itemId) {
            if (!confirm('Hapus butir soal ini secara permanen dari Gudang Bank Soal?')) return;
            markUserTurn();

            const all = typeof window.bk78GetAllItems === 'function' ? window.bk78GetAllItems() : [];
            const target = all.find((x) => x && x.id === itemId);
            if (target) dg81MarkItemsDeleted([target]);

            const next = all.filter((x) => x && x.id !== itemId);
            if (typeof window.bk78SaveAllItems === 'function') window.bk78SaveAllItems(next);
            if (window._bk78State && Array.isArray(window._bk78State.selectedIds)) {
                window._bk78State.selectedIds = window._bk78State.selectedIds.filter((x) => x !== itemId);
            }
            if (typeof window.showToast === 'function') {
                window.showToast('🗑️ Soal dihapus permanen dari Gudang Bank Soal.', 'info');
            }
            if (typeof window.renderHalamanBankSoal === 'function') {
                window.renderHalamanBankSoal();
            }
        };

        // D. Fungsi Hapus Massal 1-Klik untuk semua soal yang dicentang
        window.dg81DeleteSelectedBulk = function () {
            const selIds = Array.isArray(window._bk78State?.selectedIds) ? window._bk78State.selectedIds : [];
            if (selIds.length === 0) return;
            if (!confirm(`Hapus permanen ${selIds.length} soal yang dicentang dari Gudang Bank Soal?`)) return;
            markUserTurn();

            const selSet = new Set(selIds);
            const all = typeof window.bk78GetAllItems === 'function' ? window.bk78GetAllItems() : [];
            const removed = all.filter((x) => x && selSet.has(x.id));
            dg81MarkItemsDeleted(removed);

            const next = all.filter((x) => x && !selSet.has(x.id));
            if (typeof window.bk78SaveAllItems === 'function') window.bk78SaveAllItems(next);
            window._bk78State.selectedIds = [];

            if (typeof window.showToast === 'function') {
                window.showToast(`🗑️ ${removed.length} soal berhasil dihapus sekaligus.`, 'success');
            }
            if (typeof window.renderHalamanBankSoal === 'function') {
                window.renderHalamanBankSoal();
            }
        };

        state.bankWrapped = true;
    }

    // Sisipkan tombol "🗑️ Hapus Terpilih" ke keranjang mengambang Bank Soal tanpa mengubah style.css
    function injectBulkDeleteButton() {
        try {
            const actionsBox = document.querySelector('.bk78-floating-cart .bk78-cart-actions');
            if (!actionsBox || document.getElementById('btn-dg81-bulk-del')) return;

            const btn = document.createElement('button');
            btn.id = 'btn-dg81-bulk-del';
            btn.type = 'button';
            btn.className = 'btn-sm';
            btn.style.cssText = 'padding:6px 11px; font-size:0.77rem; font-weight:700; border-radius:8px; border:1px solid #991b1b; background:#7f1d1d; color:#fecaca; cursor:pointer;';
            btn.textContent = '🗑️ Hapus Terpilih';
            btn.onclick = () => {
                if (typeof window.dg81DeleteSelectedBulk === 'function') window.dg81DeleteSelectedBulk();
            };

            const resetBtn = actionsBox.firstElementChild;
            if (resetBtn) resetBtn.insertAdjacentElement('afterend', btn);
            else actionsBox.prepend(btn);
        } catch (e) {}
    }

    // Alat cek cepat di Console (F12): ketik dg81InspectStatus()
    window.dg81InspectStatus = function () {
        const info = {
            bankGuardAktif: state.bankWrapped,
            jumlahTombstoneBankSoal: dg81GetDeletedUids().size,
            antreanTulisCloud: state.pendingWrites,
            keySedangDilindungi: state.shieldMap.size,
            gemaDataLamaDicegah: state.blockedResurrections
        };
        console.table([info]);
        return info;
    };

    window.addEventListener('DOMContentLoaded', () => {
        installBankSoalGuards();
        injectBulkDeleteButton();

        const appEl = document.getElementById('app');
        if (appEl && typeof MutationObserver !== 'undefined') {
            let t = 0;
            const obs = new MutationObserver(() => {
                if (!state.bankWrapped) installBankSoalGuards();
                if (t) clearTimeout(t);
                t = setTimeout(injectBulkDeleteButton, 90);
            });
            obs.observe(appEl, { childList: true, subtree: true });
        }
    });
})();