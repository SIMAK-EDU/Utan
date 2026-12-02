/* =========================================================
   TAHAP 83: EFFECTIVE DATE REKAP PENILAIAN, CROSS-CHECK PRESENSI,
   ATURAN REMEDIAL, SMART CALENDAR, PROYEKSI RAPOR & KUNCI PERIODE
   - NON-DESTRUKTIF: MEMBUNGKUS BANK SOAL (78) & ANALISIS LIVE (82)
   - SINKRON IDEMPOTEN BERBASIS sourcePaketId (PINDAH TANGGAL TANPA DUPLIKAT)
   - AUTO-SORT KRONOLOGIS DI REKAP PENILAIAN + AUDIT TRAIL 2 TANGGAL
   - CROSS-CHECK PRESENSI HARIAN PADA TANGGAL ASESMEN
   - KEBIJAKAN REMEDIAL: TERTINGGI | BATAS KKTP | RATA-RATA
   - KUNCI PERIODE BULAN (FREEZE) + CETAK LEGAL PUTIH HEMAT TINTA
   ========================================================= */

(function initRekapTanggalSyncTahap83() {
    if (window._rt83Initialized) return;
    window._rt83Initialized = true;

    const LEDGER_KEY = 'guru_rekap_tanggal_v1';      // { [classId]: { entries: [...], policy, weights } }
    const LOCKS_KEY  = 'guru_rekap_locks_v1';        // { [classId]: { '2026-11': { locked:true, at, by } } }

    const POLICY_LABELS = {
        max:  'Nilai Tertinggi',
        kktp: 'Maks. Batas KKTP',
        avg:  'Rata-Rata Asli & Remedial'
    };

    const state = {
        selectedClassId: '',
        filterMapel: 'all',
        filterMonth: 'all',     // 'all' | 'YYYY-MM'
        filterJenis: 'all',     // 'all' | 'formatif' | 'sumatif' | 'sas'
        showAuditDates: false,
        lastRekapSig: '',
        lastAnalisisSig: '',
        hooksInstalled: false
    };
    window._rt83State = state;

    // =========================================================
    // 1. HELPER PENYIMPANAN, TANGGAL & FORMATTER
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
            console.error('[Tahap 83 - Simpan]', key, e);
        }
    }

    function getAllLedgers() {
        const obj = readKey(LEDGER_KEY, {});
        return (obj && typeof obj === 'object') ? obj : {};
    }

    function getClassLedger(classId) {
        const all = getAllLedgers();
        const raw = all[classId];
        if (raw && typeof raw === 'object') {
            return {
                entries: Array.isArray(raw.entries) ? raw.entries : [],
                policy: ['max', 'kktp', 'avg'].includes(raw.policy) ? raw.policy : 'max',
                weights: {
                    formatif: Number(raw.weights?.formatif) || 30,
                    sumatif:  Number(raw.weights?.sumatif)  || 40,
                    sas:      Number(raw.weights?.sas)      || 30
                }
            };
        }
        return { entries: [], policy: 'max', weights: { formatif: 30, sumatif: 40, sas: 30 } };
    }

    function saveClassLedger(classId, ledger) {
        if (!classId) return;
        const all = getAllLedgers();
        all[classId] = ledger;
        writeKey(LEDGER_KEY, all);
    }

    function getClassLocks(classId) {
        const all = readKey(LOCKS_KEY, {});
        return (all && typeof all === 'object' && all[classId] && typeof all[classId] === 'object')
            ? all[classId]
            : {};
    }

    function isMonthLocked(classId, isoDate) {
        const ym = String(isoDate || '').slice(0, 7);
        if (!classId || !/^\d{4}-\d{2}$/.test(ym)) return false;
        const locks = getClassLocks(classId);
        return Boolean(locks[ym]?.locked);
    }

    function toggleMonthLock(classId, ym) {
        if (!classId || !/^\d{4}-\d{2}$/.test(ym)) return;
        const all = readKey(LOCKS_KEY, {});
        if (!all[classId] || typeof all[classId] !== 'object') all[classId] = {};
        const cur = Boolean(all[classId][ym]?.locked);
        const sess = core()?.getSession();

        if (cur) {
            if (!confirm(`Buka kembali kunci periode ${formatMonthLabel(ym)} agar nilai pada bulan tersebut dapat diubah/disinkronkan?`)) return;
            delete all[classId][ym];
            if (typeof showToast === 'function') showToast(`🔓 Periode ${formatMonthLabel(ym)} dibuka kembali.`, 'info');
        } else {
            if (!confirm(`Kunci periode ${formatMonthLabel(ym)}?\n\nNilai pada bulan ini akan terlindungi dari perubahan tanggal maupun timpaan sinkronisasi.`)) return;
            all[classId][ym] = { locked: true, at: new Date().toISOString(), by: sess?.nama || 'Guru' };
            if (typeof showToast === 'function') showToast(`🔒 Periode ${formatMonthLabel(ym)} dikunci (Freeze aktif).`, 'success');
        }
        writeKey(LOCKS_KEY, all);
        state.lastRekapSig = '';
        state.lastAnalisisSig = '';
        tickPageSync();
    }

    function getAllTestsSafe() {
        if (typeof window.bk78GetAllTests === 'function') return window.bk78GetAllTests();
        const arr = readKey('guru_cbt_tests_v1', []);
        return Array.isArray(arr) ? arr : [];
    }

    function getHashPath() {
        return (window.location.hash.replace(/^#/, '').split('?')[0] || '/').trim();
    }

    // =========================================================
    // 2. CROSS-CHECK OTOMATIS PRESENSI HARIAN PADA TANGGAL ASESMEN
    // =========================================================
    function normalizeAttStatus(rawVal) {
        if (!rawVal) return '';
        const s = typeof rawVal === 'object'
            ? String(rawVal.status || rawVal.ket || rawVal.keterangan || rawVal.kehadiran || '').trim().toUpperCase()
            : String(rawVal).trim().toUpperCase();
        if (!s) return '';
        if (s === 'H' || s.startsWith('HADIR')) return 'H';
        if (s === 'S' || s.startsWith('SAKIT')) return 'S';
        if (s === 'I' || s.startsWith('IZIN') || s.startsWith('IJIN')) return 'I';
        if (s === 'A' || s.startsWith('ALFA') || s.startsWith('ALPHA') || s.startsWith('TANPA')) return 'A';
        return '';
    }

    // Memindai storage presensi kelas pada tanggal YYYY-MM-DD secara aman & fleksibel
    function getAttendanceMapForDate(classId, isoDate, students) {
        const result = {}; // { [studentId]: 'H' | 'S' | 'I' | 'A' }
        if (!classId || !isoDate) return result;

        const nameToId = new Map();
        const idSet = new Set();
        (students || []).forEach(sw => {
            idSet.add(String(sw.id));
            nameToId.set(String(sw.nama || '').trim().toLowerCase(), String(sw.id));
        });

        const applyRecordMap = (recMap) => {
            if (!recMap || typeof recMap !== 'object') return;
            if (Array.isArray(recMap)) {
                recMap.forEach(item => {
                    if (!item || typeof item !== 'object') return;
                    const sid = String(item.studentId || item.siswaId || item.id || '');
                    const byName = nameToId.get(String(item.nama || item.namaSiswa || '').trim().toLowerCase());
                    const finalId = idSet.has(sid) ? sid : (byName || '');
                    const st = normalizeAttStatus(item);
                    if (finalId && st) result[finalId] = st;
                });
                return;
            }
            Object.entries(recMap).forEach(([k, v]) => {
                const st = normalizeAttStatus(v);
                if (!st) return;
                if (idSet.has(k)) {
                    result[k] = st;
                } else {
                    const byName = nameToId.get(k.trim().toLowerCase());
                    if (byName) result[byName] = st;
                }
            });
        };

        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i) || '';
                if (!/presensi|absen|kehadiran|att/i.test(k)) continue;
                const raw = localStorage.getItem(k);
                if (!raw || (raw[0] !== '{' && raw[0] !== '[')) continue;
                let parsed;
                try { parsed = JSON.parse(raw); } catch { continue; }

                // Pola 1: { [classId]: { [isoDate]: { [studentId]: 'S' } } }
                if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                    if (parsed[classId]?.[isoDate]) {
                        applyRecordMap(parsed[classId][isoDate]);
                    }
                    // Pola 2: { [isoDate]: { [classId]: { ... } } } atau { [isoDate]: { [studentId]: 'S' } }
                    if (parsed[isoDate]) {
                        if (parsed[isoDate][classId]) applyRecordMap(parsed[isoDate][classId]);
                        else applyRecordMap(parsed[isoDate]);
                    }
                    // Pola 3: Key gabungan `${classId}_${isoDate}` atau `${classId}::${isoDate}`
                    if (parsed[`${classId}_${isoDate}`]) applyRecordMap(parsed[`${classId}_${isoDate}`]);
                    if (parsed[`${classId}::${isoDate}`]) applyRecordMap(parsed[`${classId}::${isoDate}`]);
                    // Pola 4: Key localStorage sendiri sudah mengandung classId & isoDate
                    if (k.includes(classId) && k.includes(isoDate)) {
                        applyRecordMap(parsed.records || parsed.data || parsed.siswa || parsed);
                    }
                } else if (Array.isArray(parsed)) {
                    // Pola 5: Array log harian [{ classId, tanggal, records/siswa }]
                    parsed.forEach(row => {
                        if (!row || typeof row !== 'object') return;
                        const rClass = String(row.classId || row.kelasId || '');
                        const rDate = String(row.tanggal || row.date || '').slice(0, 10);
                        if (rDate === isoDate && (!rClass || rClass === classId)) {
                            applyRecordMap(row.records || row.data || row.absensi || row.siswa || [row]);
                        }
                    });
                }
            }
        } catch (e) {}

        return result;
    }

    function formatAttBadgeHTML(status, shortDate) {
        if (status === 'S') return `<span class="rt83-att rt83-att-s" title="Presensi ${esc(shortDate)}: Sakit">🏥 S</span>`;
        if (status === 'I') return `<span class="rt83-att rt83-att-i" title="Presensi ${esc(shortDate)}: Izin">📩 I</span>`;
        if (status === 'A') return `<span class="rt83-att rt83-att-a" title="Presensi ${esc(shortDate)}: Alfa">⚠️ A</span>`;
        return '';
    }

    // =========================================================
    // 3. MESIN HITUNG KEBIJAKAN REMEDIAL & SINKRON IDEMPOTEN
    // =========================================================
    function applyRemedialPolicy(origVal, remVal, kktp, policy) {
        const hasOrig = origVal !== null && origVal !== undefined && origVal !== '' && !isNaN(Number(origVal));
        const hasRem  = remVal !== null && remVal !== undefined && remVal !== '' && !isNaN(Number(remVal));
        if (!hasOrig && !hasRem) return null;
        if (!hasRem) return Math.round(Number(origVal));
        if (!hasOrig) return Math.round(Number(remVal));

        const o = Number(origVal);
        const r = Number(remVal);
        const cap = Number(kktp) || 75;

        if (policy === 'kktp') {
            return Math.round(Math.max(o, Math.min(r, cap)));
        }
        if (policy === 'avg') {
            return Math.round((o + r) / 2);
        }
        // default 'max': nilai tertinggi
        return Math.round(Math.max(o, r));
    }

    // Hitung nilai setiap siswa dari paket Analisis Nilai (Tahap 73) + data CBT (78/82) + remedial
    function computePaketEffectiveGrades(paket, linkedTest, students, existingEntry, policy) {
        const scores = paket.scores || {};
        const qs = paket.questions || [];
        const kktp = Number(paket.kktpAmbang) || 75;
        const subs = linkedTest?.submissions || {};
        const grades = {};
        let latestExecIso = existingEntry?.lastExecutionAt || '';

        students.forEach(sw => {
            const stuScores = scores[sw.id] || {};
            const sub = subs[sw.id] || null;
            if (sub?.submittedAt && (!latestExecIso || sub.submittedAt > latestExecIso)) {
                latestExecIso = sub.submittedAt;
            }

            let earned = 0;
            let maxSkor = 0;
            let answeredAny = false;
            let pendingEssay = 0;

            qs.forEach(q => {
                const b = Number(q.bobot) || 1;
                const v = stuScores[q.id];
                const isEssay = String(q.tipe || '').toUpperCase() === 'UR';

                if (v !== undefined && v !== null && v !== '') {
                    answeredAny = true;
                    earned += Number(v) || 0;
                    maxSkor += b;
                } else if (isEssay && sub) {
                    pendingEssay++;
                } else {
                    maxSkor += b;
                }
            });

            const origNilai = answeredAny && maxSkor > 0 ? Math.round((earned * 100) / maxSkor) : null;

            // Baca nilai remedial dari entry ledger sebelumnya atau dari paket.remedial (Tahap 74/75)
            const prevRec = existingEntry?.grades?.[sw.id] || null;
            const paketRemObj = paket.remedial?.[sw.id];
            const remFromPaket = typeof paketRemObj === 'object'
                ? (paketRemObj?.nilaiAkhir ?? paketRemObj?.nilaiRemedial ?? paketRemObj?.nilai ?? null)
                : (paketRemObj ?? null);
            const remNilai = prevRec?.remedial !== undefined && prevRec?.remedial !== null && prevRec?.remedial !== ''
                ? Number(prevRec.remedial)
                : (remFromPaket !== null && remFromPaket !== '' && !isNaN(Number(remFromPaket)) ? Number(remFromPaket) : null);

            const finalNilai = applyRemedialPolicy(origNilai, remNilai, kktp, policy);

            if (origNilai !== null || remNilai !== null || sub) {
                grades[sw.id] = {
                    orig: origNilai,
                    remedial: remNilai,
                    final: finalNilai,
                    pendingEssay,
                    executedAt: sub?.submittedAt || prevRec?.executedAt || (answeredAny ? (paket.updatedAt || new Date().toISOString()) : '')
                };
            }
        });

        return { grades, latestExecIso };
    }

    // SINKRON IDEMPOTEN: 1 paket = 1 kolom pada tanggalAsesmen (ganti tanggal -> pindah, bukan duplikat)
    function syncPaketToRekap(classId, paketId, opts = {}) {
        const c = core();
        if (!c || !classId || !paketId) return { ok: false, reason: 'Konteks tidak valid.' };

        const pakets = c.getClassPackages(classId);
        const pIdx = pakets.findIndex(p => p.id === paketId);
        if (pIdx === -1) return { ok: false, reason: 'Paket tidak ditemukan.' };
        const paket = pakets[pIdx];

        const ledger = getClassLedger(classId);
        const existingIdx = ledger.entries.findIndex(e => e.sourcePaketId === paket.id);
        const existingEntry = existingIdx !== -1 ? ledger.entries[existingIdx] : null;
        const targetDate = String(paket.tanggal || todayISO()).slice(0, 10);

        // Cek Kunci Periode (Freeze) pada bulan lama maupun bulan tujuan
        if (existingEntry && existingEntry.tanggalAsesmen !== targetDate && isMonthLocked(classId, existingEntry.tanggalAsesmen)) {
            if (!opts.silent && typeof showToast === 'function') {
                showToast(`🔒 Periode ${formatMonthLabel(existingEntry.tanggalAsesmen.slice(0, 7))} sedang dikunci. Buka kunci dulu untuk memindahkan tanggal.`, 'warning');
            }
            return { ok: false, reason: 'Bulan asal terkunci.' };
        }
        if (isMonthLocked(classId, targetDate)) {
            if (!opts.silent && typeof showToast === 'function') {
                showToast(`🔒 Periode ${formatMonthLabel(targetDate.slice(0, 7))} sedang dikunci (Freeze).`, 'warning');
            }
            return { ok: false, reason: 'Bulan tujuan terkunci.' };
        }

        const students = c.getStudentsForClass(classId);
        const allTests = getAllTestsSafe();
        const linkedTest = allTests.find(t => t.id === paket.linkedCbtTestId || t.paketId === paket.id) || null;
        const policy = existingEntry?.policyOverride || ledger.policy || 'max';

        const { grades, latestExecIso } = computePaketEffectiveGrades(paket, linkedTest, students, existingEntry, policy);
        const nowIso = new Date().toISOString();

        const entryPayload = {
            id: existingEntry?.id || ('rkp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
            sourcePaketId: paket.id,
            linkedCbtTestId: linkedTest?.id || paket.linkedCbtTestId || '',
            classId,
            className: paket.className || '',
            mapel: paket.mapel || 'Umum',
            jenis: paket.jenis || 'formatif',
            judul: paket.judul || 'Asesmen',
            semester: paket.semester || '1',
            kktpAmbang: Number(paket.kktpAmbang) || 75,
            tanggalAsesmen: targetDate,
            lastExecutionAt: latestExecIso || existingEntry?.lastExecutionAt || nowIso,
            policyOverride: existingEntry?.policyOverride || '',
            grades,
            syncedAt: nowIso
        };

        if (existingIdx !== -1) ledger.entries[existingIdx] = entryPayload;
        else ledger.entries.push(entryPayload);

        // Auto-Sort Kronologis berdasarkan tanggalAsesmen (terlama -> terbaru)
        ledger.entries.sort((a, b) =>
            String(a.tanggalAsesmen || '').localeCompare(String(b.tanggalAsesmen || '')) ||
            String(a.syncedAt || '').localeCompare(String(b.syncedAt || ''))
        );
        saveClassLedger(classId, ledger);

        // Tandai waktu sinkron pada paket Analisis Nilai
        paket.syncedAt = nowIso;
        c.saveClassPackages(classId, pakets);

        if (!opts.silent && typeof showToast === 'function') {
            const movedNote = existingEntry && existingEntry.tanggalAsesmen !== targetDate
                ? ` (dipindahkan dari ${formatShortDate(existingEntry.tanggalAsesmen)})`
                : '';
            showToast(`✅ Nilai "${paket.judul}" tersinkron ke Rekap tanggal ${formatFullDate(targetDate)}${movedNote}!`, 'success');
        }

        state.lastRekapSig = '';
        state.lastAnalisisSig = '';
        return { ok: true, entry: entryPayload };
    }

    // Sinkron otomatis semua paket kelas yang memiliki skor agar Rekap selalu terisi lengkap
    function ensureSyncedPackagesInLedger(classId) {
        const c = core();
        if (!c || !classId) return;
        const pakets = c.getClassPackages(classId);
        const ledger = getClassLedger(classId);
        const syncedMap = new Map(ledger.entries.map(e => [e.sourcePaketId, e]));

        pakets.forEach(p => {
            const hasScores = p.scores && Object.keys(p.scores).length > 0;
            const existing = syncedMap.get(p.id);
            if (!hasScores && !existing) return;
            if (isMonthLocked(classId, p.tanggal)) return;
            // Perbarui diam-diam bila belum pernah masuk ledger atau paket baru berubah
            if (!existing || String(p.updatedAt || '') > String(existing.syncedAt || '')) {
                syncPaketToRekap(classId, p.id, { silent: true });
            }
        });
    }

    // Deteksi bentrok jadwal asesmen pada kelas & tanggal tertentu (Smart Calendar)
    function findScheduleConflicts(classId, isoDate, excludePaketId = '') {
        const c = core();
        if (!c || !classId || !isoDate) return [];
        const pakets = c.getClassPackages(classId);
        return pakets.filter(p => p.id !== excludePaketId && String(p.tanggal || '').slice(0, 10) === isoDate);
    }

    // =========================================================
    // 4. WRAPPER NON-DESTRUKTIF: MODAL TERBITKAN BANK SOAL (78)
    //    + GANTI TANGGAL / SUBMIT CBT / NILAI URAIAN (82)
    // =========================================================
    function installIntegrationHooks() {
        if (state.hooksInstalled) return;

        // A. Tambahkan Input Tanggal Asesmen + Smart Calendar Conflict Check di Modal Terbitkan Bank Soal (78)
        if (typeof window.bk78BukaModalTerbitkan === 'function' && !window.bk78BukaModalTerbitkan._isRt83Wrapped) {
            const origBukaTerbit = window.bk78BukaModalTerbitkan;
            window.bk78BukaModalTerbitkan = function (...args) {
                const res = origBukaTerbit.apply(this, args);
                setTimeout(() => {
                    const judulInp = document.getElementById('bk78-pub-judul');
                    const judulGroup = judulInp?.closest('.form-group');
                    if (!judulGroup || document.getElementById('rt83-pub-date-wrap')) return;

                    const classId = window._bk78State?.selectedClassId || '';
                    const defDate = todayISO();
                    const wrap = document.createElement('div');
                    wrap.id = 'rt83-pub-date-wrap';
                    wrap.className = 'form-group';
                    wrap.innerHTML = `
                        <label for="rt83-pub-tanggal">📅 Tanggal Asesmen (Masuk Kolom Rekap Penilaian) *</label>
                        <input type="date" id="rt83-pub-tanggal" class="form-control" value="${esc(defDate)}" required
                            onchange="window.rt83CheckModalDateConflict('${esc(classId)}', this.value)">
                        <small style="color:#64748b; display:block; margin-top:3px;">
                            Walau siswa mengerjakan hari lain, nilainya akan tetap tersinkron tepat ke tanggal yang dipilih di sini.
                        </small>
                        <div id="rt83-pub-conflict-box"></div>
                    `;
                    judulGroup.insertAdjacentElement('afterend', wrap);
                    window.rt83CheckModalDateConflict(classId, defDate);
                }, 20);
                return res;
            };
            window.bk78BukaModalTerbitkan._isRt83Wrapped = true;
        }

        // B. Tangkap tanggal pilihan saat proses Terbitkan Tes (78)
        if (typeof window.bk78ProsesTerbitkanTes === 'function' && !window.bk78ProsesTerbitkanTes._isRt83Wrapped) {
            const origProses = window.bk78ProsesTerbitkanTes;
            window.bk78ProsesTerbitkanTes = function (event) {
                const chosenDate = (document.getElementById('rt83-pub-tanggal')?.value || todayISO()).slice(0, 10);
                const classId = window._bk78State?.selectedClassId || '';

                if (classId && isMonthLocked(classId, chosenDate)) {
                    event.preventDefault();
                    if (typeof showToast === 'function') {
                        showToast(`🔒 Periode ${formatMonthLabel(chosenDate.slice(0, 7))} sedang dikunci. Pilih tanggal di bulan yang aktif atau buka kuncinya terlebih dahulu.`, 'warning');
                    }
                    return;
                }

                const c = core();
                const prevTopPaketId = c && classId ? (c.getClassPackages(classId)[0]?.id || '') : '';
                const prevTopTestId = getAllTestsSafe()[0]?.id || '';

                const res = origProses.apply(this, arguments);

                // Terapkan tanggalAsesmen pilihan ke paket & tes CBT yang baru saja dibuat
                if (c && classId) {
                    const pakets = c.getClassPackages(classId);
                    if (pakets[0] && pakets[0].id !== prevTopPaketId) {
                        pakets[0].tanggal = chosenDate;
                        c.saveClassPackages(classId, pakets);
                        syncPaketToRekap(classId, pakets[0].id, { silent: true });
                    }
                }
                const tests = getAllTestsSafe();
                if (tests[0] && tests[0].id !== prevTopTestId) {
                    tests[0].tanggal = chosenDate;
                    if (typeof window.bk78SaveAllTests === 'function') window.bk78SaveAllTests(tests);
                    else writeKey('guru_cbt_tests_v1', tests);
                }
                return res;
            };
            window.bk78ProsesTerbitkanTes._isRt83Wrapped = true;
        }

        // C. Bungkus ubah tanggal di Analisis Live (82) agar menghormati Kunci Periode & otomatis memindahkan kolom Rekap
        if (typeof window.al82UpdatePaketTanggal === 'function' && !window.al82UpdatePaketTanggal._isRt83Wrapped) {
            const origUpdDate = window.al82UpdatePaketTanggal;
            window.al82UpdatePaketTanggal = function (classId, paketId, newDate) {
                const c = core();
                const curPaket = c ? c.getClassPackages(classId).find(p => p.id === paketId) : null;
                const oldDate = curPaket?.tanggal || '';

                if (oldDate && isMonthLocked(classId, oldDate)) {
                    if (typeof showToast === 'function') {
                        showToast(`🔒 Tanggal lama (${formatMonthLabel(oldDate.slice(0, 7))}) sedang dikunci. Buka kunci periode dulu untuk memindahkan asesmen ini.`, 'warning');
                    }
                    tickPageSync();
                    return;
                }
                if (isMonthLocked(classId, newDate)) {
                    if (typeof showToast === 'function') {
                        showToast(`🔒 Periode tujuan (${formatMonthLabel(String(newDate).slice(0, 7))}) sedang dikunci.`, 'warning');
                    }
                    tickPageSync();
                    return;
                }

                const res = origUpdDate.apply(this, arguments);
                syncPaketToRekap(classId, paketId, { silent: false });
                return res;
            };
            window.al82UpdatePaketTanggal._isRt83Wrapped = true;
        }

        // D. Auto-sinkron ke tanggalAsesmen saat siswa mengumpulkan CBT online (walau dikerjakan di hari berbeda!)
        if (typeof window.bk78SubmitStudentCbt === 'function' && !window.bk78SubmitStudentCbt._isRt83Wrapped) {
            const origSubmit = window.bk78SubmitStudentCbt;
            window.bk78SubmitStudentCbt = function (testId) {
                const res = origSubmit.apply(this, arguments);
                try {
                    const test = getAllTestsSafe().find(t => t.id === testId);
                    if (test?.classId && test?.paketId) {
                        syncPaketToRekap(test.classId, test.paketId, { silent: true });
                    }
                } catch (e) {}
                return res;
            };
            window.bk78SubmitStudentCbt._isRt83Wrapped = true;
        }

        // E. Auto-sinkron saat guru memberi skor uraian di panel Koreksi Uraian (82)
        if (typeof window.al82SetEssayScore === 'function' && !window.al82SetEssayScore._isRt83Wrapped) {
            const origEssay = window.al82SetEssayScore;
            window.al82SetEssayScore = function (testId, classId, paketId) {
                const res = origEssay.apply(this, arguments);
                if (classId && paketId) syncPaketToRekap(classId, paketId, { silent: true });
                return res;
            };
            window.al82SetEssayScore._isRt83Wrapped = true;
        }

        state.hooksInstalled = true;
    }

    window.rt83CheckModalDateConflict = function (classId, isoDate) {
        const box = document.getElementById('rt83-pub-conflict-box');
        if (!box) return;
        const locked = isMonthLocked(classId, isoDate);
        if (locked) {
            box.innerHTML = `<div class="rt83-conflict-alert is-lock">🔒 Bulan <strong>${esc(formatMonthLabel(String(isoDate).slice(0, 7)))}</strong> sedang dikunci (Freeze). Pilih tanggal lain atau buka kunci di Rekap Penilaian.</div>`;
            return;
        }
        const conflicts = findScheduleConflicts(classId, isoDate);
        if (conflicts.length === 0) {
            box.innerHTML = `<div class="rt83-conflict-alert is-ok">✓ Jadwal tanggal ${esc(formatFullDate(isoDate))} masih kosong untuk kelas ini.</div>`;
            return;
        }
        const listTxt = conflicts.map(p => `${p.mapel}: ${p.judul}`).slice(0, 3).join(' • ');
        box.innerHTML = `<div class="rt83-conflict-alert is-warn">📅 Info Jadwal: Sudah ada <strong>${conflicts.length} asesmen</strong> di tanggal ${esc(formatShortDate(isoDate))} (${esc(listTxt)}). Tetap dapat diterbitkan.</div>`;
    };

    // =========================================================
    // 5. PITA SINKRON TANGGAL & PRESENSI DI HALAMAN ANALISIS NILAI
    // =========================================================
    function injectAnalisisDateBridge() {
        const path = getHashPath().toLowerCase();
        if (!path.startsWith('/guru/analisis-nilai')) {
            state.lastAnalisisSig = '';
            return;
        }
        const hub = document.getElementById('al82-command-hub');
        const c = core();
        if (!hub || !c) return;

        const sess = c.getSession();
        if (!sess) return;
        const { allowedClasses } = c.getSchoolAndClasses(sess);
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
        if (!activePaket) return;

        const targetDate = String(activePaket.tanggal || todayISO()).slice(0, 10);
        const students = c.getStudentsForClass(classId);
        const attMap = getAttendanceMapForDate(classId, targetDate, students);
        const absentNames = students
            .filter(sw => ['S', 'I', 'A'].includes(attMap[sw.id]))
            .map(sw => `${sw.nama} (${attMap[sw.id]})`);
        const locked = isMonthLocked(classId, targetDate);
        const conflicts = findScheduleConflicts(classId, targetDate, activePaket.id);
        const ledger = getClassLedger(classId);
        const entry = ledger.entries.find(e => e.sourcePaketId === activePaket.id);

        const sig = `${classId}|${activePaket.id}|${targetDate}|${locked}|${absentNames.length}|${conflicts.length}|${entry?.syncedAt || ''}`;
        let bar = document.getElementById('rt83-analisis-bridge');
        if (bar && state.lastAnalisisSig === sig) return;
        state.lastAnalisisSig = sig;

        if (!bar) {
            bar = document.createElement('div');
            bar.id = 'rt83-analisis-bridge';
            bar.className = 'rt83-bridge-bar';
            hub.appendChild(bar);
        }

        const isReadOnly = c.isReadOnly();
        bar.innerHTML = `
            <div class="rt83-bridge-left">
                <span class="rt83-bridge-pill ${locked ? 'is-lock' : 'is-date'}">
                    ${locked ? '🔒 Terkunci' : '📅 Effective Date'}: <strong>${esc(formatFullDate(targetDate))}</strong>
                </span>
                ${absentNames.length > 0 ? `
                    <span class="rt83-bridge-pill is-att" title="${esc(absentNames.join(', '))}">
                        🏥 Presensi ${esc(formatShortDate(targetDate))}: <strong>${absentNames.length} tidak hadir</strong>
                    </span>
                ` : `<span class="siswa-cell-sub">✓ Cross-Check Presensi ${esc(formatShortDate(targetDate))}: tidak ada catatan absen</span>`}
                ${conflicts.length > 0 ? `
                    <span class="rt83-bridge-pill is-warn" title="${esc(conflicts.map(x => x.judul).join(', '))}">
                        📅 +${conflicts.length} asesmen lain di tgl ini
                    </span>
                ` : ''}
            </div>
            <div class="rt83-bridge-right">
                ${!isReadOnly ? `
                    <button type="button" class="ks-btn-primary" style="padding:6px 12px; font-size:0.77rem;"
                        ${locked ? 'disabled' : ''}
                        onclick="window.rt83SyncNowAndNotify('${esc(classId)}', '${esc(activePaket.id)}')">
                        🔄 Sinkron ke Rekap (${esc(formatShortDate(targetDate))})
                    </button>
                ` : ''}
                <button type="button" class="btn-sm btn-soft-primary"
                    onclick="window.rt83OpenRekapKronologis('${esc(classId)}')">
                    📋 Buka Tabel Rekap Tanggal
                </button>
            </div>
        `;
    }

    // =========================================================
    // 6. PANEL MATRIKS REKAP PENILAIAN KRONOLOGIS PER TANGGAL
    //    (TAMPIL OTOMATIS DI HALAMAN REKAP PENILAIAN & RUTE KHUSUS)
    // =========================================================
    function isRekapPenilaianPath(path) {
        const p = String(path || '').toLowerCase();
        if (p === '/guru/rekap-kronologis' || p.startsWith('/guru/rekap-kronologis/')) return true;
        if (!p.startsWith('/guru/')) return false;
        if (p.includes('presensi') || p.includes('absen') || p.includes('brankas')) return false;
        return p.includes('rekap');
    }

    function buildRekapKronologisHTML(ctx) {
        const { school, allowedClasses, activeClass, students, ledger, locks, isReadOnly, isStandalone } = ctx;
        const classId = activeClass.id;
        const allEntries = ledger.entries || [];

        const mapels = Array.from(new Set(allEntries.map(e => e.mapel).filter(Boolean))).sort();
        const months = Array.from(new Set(allEntries.map(e => String(e.tanggalAsesmen || '').slice(0, 7)).filter(x => /^\d{4}-\d{2}$/.test(x)))).sort();

        const filteredEntries = allEntries.filter(e => {
            if (state.filterMapel !== 'all' && e.mapel !== state.filterMapel) return false;
            if (state.filterMonth !== 'all' && String(e.tanggalAsesmen || '').slice(0, 7) !== state.filterMonth) return false;
            if (state.filterJenis !== 'all' && e.jenis !== state.filterJenis) return false;
            return true;
        }).sort((a, b) => String(a.tanggalAsesmen || '').localeCompare(String(b.tanggalAsesmen || '')));

        // Peta presensi per tanggal unik yang tampil
        const attByDate = new Map();
        filteredEntries.forEach(e => {
            const d = e.tanggalAsesmen;
            if (d && !attByDate.has(d)) attByDate.set(d, getAttendanceMapForDate(classId, d, students));
        });

        // Ringkasan kelengkapan komponen & bobot proyeksi rapor
        const cntFmt = filteredEntries.filter(e => e.jenis === 'formatif').length;
        const cntSum = filteredEntries.filter(e => e.jenis === 'sumatif').length;
        const cntSas = filteredEntries.filter(e => e.jenis === 'sas').length;
        const w = ledger.weights || { formatif: 30, sumatif: 40, sas: 30 };

        const computeStudentProjection = (swId) => {
            const buckets = { formatif: [], sumatif: [], sas: [] };
            filteredEntries.forEach(e => {
                const g = e.grades?.[swId];
                const val = g?.final;
                if (val !== null && val !== undefined && !isNaN(Number(val))) {
                    const j = ['formatif', 'sumatif', 'sas'].includes(e.jenis) ? e.jenis : 'formatif';
                    buckets[j].push(Number(val));
                }
            });
            const avgOf = (arr) => arr.length ? (arr.reduce((a, b) => a + b, 0) / arr.length) : null;
            const aF = avgOf(buckets.formatif);
            const aS = avgOf(buckets.sumatif);
            const aA = avgOf(buckets.sas);

            let num = 0;
            let den = 0;
            if (aF !== null) { num += aF * w.formatif; den += w.formatif; }
            if (aS !== null) { num += aS * w.sumatif;  den += w.sumatif; }
            if (aA !== null) { num += aA * w.sas;      den += w.sas; }
            return {
                proj: den > 0 ? Math.round(num / den) : null,
                avgFmt: aF !== null ? Math.round(aF) : null,
                avgSum: aS !== null ? Math.round(aS) : null,
                avgSas: aA !== null ? Math.round(aA) : null
            };
        };

        const activeMonthLocked = state.filterMonth !== 'all' ? Boolean(locks[state.filterMonth]?.locked) : false;

        return `
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3 style="margin:0;">📅 Rekap Penilaian Kronologis per Tanggal Asesmen</h3>
                        <span class="ks-active-pill">${esc(activeClass.namaKelas)}</span>
                        <span class="ks-group-chip">${cntFmt} Formatif • ${cntSum} Sumatif • ${cntSas} SAS</span>
                    </div>
                    <p style="margin:3px 0 0; font-size:0.79rem; color:#64748b;">
                        Nilai otomatis tersusun urut berdasarkan <strong>Tanggal Asesmen</strong> (bukan tanggal siswa klik kumpulkan), lengkap dengan status presensi, kebijakan remedial & proyeksi rapor.
                    </p>
                </div>

                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                    ${allowedClasses.length > 1 ? `
                        <select class="form-control" style="width:auto; padding:5px 9px; font-size:0.78rem;"
                            onchange="window.rt83SwitchClass(this.value)">
                            ${allowedClasses.map(cl => `<option value="${esc(cl.id)}" ${cl.id === classId ? 'selected' : ''}>${esc(cl.namaKelas)}</option>`).join('')}
                        </select>
                    ` : ''}
                    ${!isReadOnly ? `
                        <button type="button" class="btn-sm btn-soft-primary" onclick="window.rt83SyncAllPackages('${esc(classId)}')">
                            🔄 Tarik Semua dari Analisis
                        </button>
                    ` : ''}
                    <button type="button" class="ks-btn-outline" style="padding:6px 11px; font-size:0.78rem;"
                        onclick="window.rt83PrintRekapLegal('${esc(classId)}')">
                        🖨️ Cetak Rekap (Legal)
                    </button>
                    ${isStandalone ? `
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="navigateTo('/guru/analisis-nilai')">
                            ← Analisis Nilai
                        </button>
                    ` : ''}
                </div>
            </div>

            <!-- BAR FILTER, KEBIJAKAN REMEDIAL, BOBOT PROYEKSI & KUNCI PERIODE -->
            <div class="rt83-controls-grid">
                <div class="rt83-ctrl-group">
                    <select class="form-control" style="max-width:170px;" onchange="window.rt83SetFilter('filterMapel', this.value)">
                        <option value="all" ${state.filterMapel === 'all' ? 'selected' : ''}>Semua Mapel</option>
                        ${mapels.map(m => `<option value="${esc(m)}" ${state.filterMapel === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}
                    </select>

                    <select class="form-control" style="max-width:165px;" onchange="window.rt83SetFilter('filterMonth', this.value)">
                        <option value="all" ${state.filterMonth === 'all' ? 'selected' : ''}>Semua Bulan</option>
                        ${months.map(ym => `<option value="${esc(ym)}" ${state.filterMonth === ym ? 'selected' : ''}>${locks[ym]?.locked ? '🔒 ' : ''}${esc(formatMonthLabel(ym))}</option>`).join('')}
                    </select>

                    <select class="form-control" style="max-width:135px;" onchange="window.rt83SetFilter('filterJenis', this.value)">
                        <option value="all" ${state.filterJenis === 'all' ? 'selected' : ''}>Semua Jenis</option>
                        <option value="formatif" ${state.filterJenis === 'formatif' ? 'selected' : ''}>Formatif</option>
                        <option value="sumatif" ${state.filterJenis === 'sumatif' ? 'selected' : ''}>Sumatif</option>
                        <option value="sas" ${state.filterJenis === 'sas' ? 'selected' : ''}>SAS</option>
                    </select>

                    ${state.filterMonth !== 'all' && !isReadOnly ? `
                        <button type="button" class="btn-sm ${activeMonthLocked ? 'btn-soft-success' : 'btn-soft-neutral'}"
                            onclick="window.rt83ToggleMonthLock('${esc(classId)}', '${esc(state.filterMonth)}')">
                            ${activeMonthLocked ? '🔓 Buka Kunci Bulan Ini' : '🔒 Kunci Bulan Ini'}
                        </button>
                    ` : ''}
                </div>

                <div class="rt83-ctrl-group">
                    <label class="rt83-inline-cfg" title="Aturan nilai akhir ketika siswa mengikuti remedial/susulan">
                        <span>Aturan Remedial:</span>
                        <select class="form-control" ${isReadOnly ? 'disabled' : ''}
                            onchange="window.rt83SetPolicy('${esc(classId)}', this.value)">
                            ${Object.entries(POLICY_LABELS).map(([k, lbl]) => `<option value="${k}" ${ledger.policy === k ? 'selected' : ''}>${lbl}</option>`).join('')}
                        </select>
                    </label>

                    <label class="an73-toggle-label" style="font-size:0.76rem; margin:0;">
                        <input type="checkbox" ${state.showAuditDates ? 'checked' : ''}
                            onchange="window.rt83SetFilter('showAuditDates', this.checked)">
                        <span>Tampilkan Audit 2 Tanggal</span>
                    </label>

                    ${!isReadOnly ? `
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="window.rt83ConfigureWeights('${esc(classId)}')">
                            ⚖️ Bobot (${w.formatif}/${w.sumatif}/${w.sas})
                        </button>
                    ` : ''}
                </div>
            </div>

            ${filteredEntries.length === 0 ? `
                <div class="ks-pf-empty-box" style="margin-top:10px; padding:24px;">
                    Belum ada nilai asesmen yang tersinkron untuk filter ini. Klik <strong>🔄 Tarik Semua dari Analisis</strong> atau sinkronkan paket dari <strong>Analisis Nilai</strong>.
                </div>
            ` : `
                <div class="rt83-matrix-scroll">
                    <table class="data-table rt83-matrix-table">
                        <thead>
                            <tr>
                                <th class="col-center rt83-sticky-no" style="width:36px;">No</th>
                                <th class="rt83-sticky-name" style="min-width:170px;">Nama Siswa</th>
                                ${filteredEntries.map(e => {
                                    const ym = String(e.tanggalAsesmen || '').slice(0, 7);
                                    const isLk = Boolean(locks[ym]?.locked);
                                    const execShort = e.lastExecutionAt ? formatShortDate(e.lastExecutionAt.slice(0, 10)) : '-';
                                    const diffExec = e.lastExecutionAt && e.lastExecutionAt.slice(0, 10) !== e.tanggalAsesmen;
                                    const tip = `Judul: ${e.judul}\nMapel: ${e.mapel}\nJadwal Asesmen: ${formatFullDate(e.tanggalAsesmen)}\nEksekusi Online Terakhir: ${execShort}`;
                                    return `
                                        <th class="col-center rt83-col-head" title="${esc(tip)}">
                                            <div class="rt83-th-date">
                                                ${isLk ? '🔒 ' : ''}${esc(formatShortDate(e.tanggalAsesmen))}
                                            </div>
                                            <div class="rt83-th-tag tag-${esc(e.jenis)}">${esc((e.jenis || 'fmt').toUpperCase())} • ${esc(e.mapel.slice(0, 10))}</div>
                                            <div class="rt83-th-title">${esc(e.judul.slice(0, 22))}${e.judul.length > 22 ? '…' : ''}</div>
                                            ${state.showAuditDates && diffExec ? `<div class="rt83-th-audit">Online: ${esc(execShort)}</div>` : ''}
                                        </th>
                                    `;
                                }).join('')}
                                <th class="col-center rt83-col-proj" style="min-width:96px;" title="Bobot Formatif ${w.formatif}% • Sumatif ${w.sumatif}% • SAS ${w.sas}%">
                                    Proyeksi Rapor
                                    <div style="font-size:0.65rem; font-weight:600; color:#64748b;">(${w.formatif}/${w.sumatif}/${w.sas})</div>
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            ${students.map((sw, idx) => {
                                const projInfo = computeStudentProjection(sw.id);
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
                                            const belowKktp = hasFinal && Number(g.final) < kktp;
                                            const hasRem = g && g.remedial !== null && g.remedial !== undefined;
                                            const execDay = g?.executedAt ? g.executedAt.slice(0, 10) : '';
                                            const diffDay = execDay && execDay !== e.tanggalAsesmen;

                                            const cellTip = [
                                                `Jadwal: ${formatFullDate(e.tanggalAsesmen)}`,
                                                execDay ? `Dikerjakan: ${formatFullDate(execDay)}` : '',
                                                g?.orig !== null && g?.orig !== undefined ? `Nilai Asli: ${g.orig}` : '',
                                                hasRem ? `Remedial: ${g.remedial} (Aturan: ${POLICY_LABELS[ledger.policy]})` : '',
                                                att ? `Presensi ${formatShortDate(e.tanggalAsesmen)}: ${att}` : ''
                                            ].filter(Boolean).join('\n');

                                            return `
                                                <td class="col-center rt83-grade-cell ${belowKktp ? 'is-low' : (hasFinal ? 'is-ok' : '')}"
                                                    title="${esc(cellTip)}"
                                                    ${!isReadOnly && !isLk ? `onclick="window.rt83EditRemedialCell('${esc(classId)}', '${esc(e.id)}', '${esc(sw.id)}', '${esc(sw.nama)}')"` : ''}>
                                                    <div class="rt83-cell-val">
                                                        ${hasFinal ? `<strong>${g.final}</strong>` : `<span style="color:#94a3b8;">-</span>`}
                                                        ${g?.pendingEssay > 0 ? `<span class="rt83-pend-dot" title="${g.pendingEssay} uraian belum dinilai">⏳</span>` : ''}
                                                    </div>
                                                    <div class="rt83-cell-badges">
                                                        ${formatAttBadgeHTML(att, formatShortDate(e.tanggalAsesmen))}
                                                        ${hasRem ? `<span class="rt83-rem-pill" title="Asli ${g.orig ?? '-'} → Remedial ${g.remedial}">R</span>` : ''}
                                                        ${state.showAuditDates && diffDay ? `<span class="rt83-exec-mini">${esc(formatShortDate(execDay))}</span>` : ''}
                                                    </div>
                                                </td>
                                            `;
                                        }).join('')}
                                        <td class="col-center rt83-col-proj">
                                            ${projInfo.proj !== null
                                                ? `<strong style="font-size:0.9rem; color:${projInfo.proj >= 75 ? '#047857' : '#b91c1c'};">${projInfo.proj}</strong>`
                                                : `<span style="color:#94a3b8;">-</span>`}
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
                <div class="rt83-legend-bar">
                    <span>💡 Klik sel nilai siswa untuk mencatat/mengubah <strong>Nilai Remedial / Susulan</strong> yang terikat pada tanggal tersebut.</span>
                    <span>🏥 S = Sakit • 📩 I = Izin • ⚠️ A = Alfa • <strong style="color:#1d4ed8;">R</strong> = Ada Remedial • 🔒 = Periode Terkunci</span>
                </div>
            `}
        `;
    }

    function injectRekapKronologisPanel() {
        const path = getHashPath().toLowerCase();
        if (!isRekapPenilaianPath(path) || path.startsWith('/guru/rekap-kronologis')) {
            state.lastRekapSig = '';
            return;
        }
        const c = core();
        if (!c) return;
        const sess = c.getSession();
        if (!sess) return;

        const { school, allowedClasses } = c.getSchoolAndClasses(sess);
        if (!state.selectedClassId || !allowedClasses.some(cl => cl.id === state.selectedClassId)) {
            state.selectedClassId = allowedClasses[0]?.id || sess.classId || '';
        }
        const activeClass = allowedClasses.find(cl => cl.id === state.selectedClassId) || { id: state.selectedClassId, namaKelas: 'Kelas' };

        ensureSyncedPackagesInLedger(activeClass.id);

        const ledger = getClassLedger(activeClass.id);
        const locks = getClassLocks(activeClass.id);
        const students = c.getStudentsForClass(activeClass.id);

        const sig = [
            activeClass.id,
            ledger.entries.length,
            ledger.policy,
            JSON.stringify(ledger.weights),
            JSON.stringify(locks),
            state.filterMapel,
            state.filterMonth,
            state.filterJenis,
            state.showAuditDates ? '1' : '0',
            ledger.entries.map(e => `${e.id}:${e.tanggalAsesmen}:${e.syncedAt}`).join(',')
        ].join('|');

        let panel = document.getElementById('rt83-rekap-panel');
        if (panel && state.lastRekapSig === sig) return;
        state.lastRekapSig = sig;

        const target =
            document.querySelector('#app main') ||
            document.querySelector('#app .ks-setor-wrap') ||
            document.querySelector('#app .container') ||
            document.getElementById('app');
        if (!target) return;

        if (!panel) {
            panel = document.createElement('section');
            panel.id = 'rt83-rekap-panel';
            panel.className = 'ks-pf-card rt83-rekap-panel no-print';
            const topHeader = target.id === 'app' ? target.querySelector(':scope > header, :scope > .navbar, :scope > .topbar') : null;
            if (topHeader) topHeader.insertAdjacentElement('afterend', panel);
            else target.prepend(panel);
        }

        panel.innerHTML = buildRekapKronologisHTML({
            school,
            allowedClasses,
            activeClass,
            students,
            ledger,
            locks,
            isReadOnly: c.isReadOnly(),
            isStandalone: false
        });
    }

    function renderStandaloneRekapKronologis() {
        const appEl = document.getElementById('app');
        const c = core();
        if (!appEl || !c) return false;
        const sess = c.getSession();
        if (!sess) return false;

        const { school, allowedClasses } = c.getSchoolAndClasses(sess);
        if (!state.selectedClassId || !allowedClasses.some(cl => cl.id === state.selectedClassId)) {
            state.selectedClassId = allowedClasses[0]?.id || sess.classId || '';
        }
        const activeClass = allowedClasses.find(cl => cl.id === state.selectedClassId) || { id: state.selectedClassId, namaKelas: 'Kelas' };

        ensureSyncedPackagesInLedger(activeClass.id);

        const ledger = getClassLedger(activeClass.id);
        const locks = getClassLocks(activeClass.id);
        const students = c.getStudentsForClass(activeClass.id);

        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <main class="ks-setor-wrap" style="max-width:1380px; padding-top:16px;">
                    <section id="rt83-rekap-panel" class="ks-pf-card rt83-rekap-panel no-print">
                        ${buildRekapKronologisHTML({
                            school,
                            allowedClasses,
                            activeClass,
                            students,
                            ledger,
                            locks,
                            isReadOnly: c.isReadOnly(),
                            isStandalone: true
                        })}
                    </section>
                </main>
            </div>
        `;
        return true;
    }

    // =========================================================
    // 7. AKSI INTERAKTIF & CETAK LEGAL PUTIH HEMAT TINTA (TANPA KOP)
    // =========================================================
    window.rt83SyncNowAndNotify = function (classId, paketId) {
        syncPaketToRekap(classId, paketId, { silent: false });
        tickPageSync();
    };

    window.rt83SyncAllPackages = function (classId) {
        const c = core();
        if (!c) return;
        const pakets = c.getClassPackages(classId);
        let okCnt = 0;
        let lockedCnt = 0;
        pakets.forEach(p => {
            if (!p.scores || Object.keys(p.scores).length === 0) return;
            const res = syncPaketToRekap(classId, p.id, { silent: true });
            if (res.ok) okCnt++;
            else lockedCnt++;
        });
        if (typeof showToast === 'function') {
            showToast(
                lockedCnt > 0
                    ? `✅ ${okCnt} paket disinkronkan ke Rekap Tanggal (${lockedCnt} dilewati karena bulan terkunci).`
                    : `✅ ${okCnt} paket penilaian berhasil disinkronkan kronologis per tanggal!`,
                'success'
            );
        }
        state.lastRekapSig = '';
        tickPageSync();
    };

    window.rt83OpenRekapKronologis = function (classId) {
        if (classId) state.selectedClassId = classId;
        if (typeof navigateTo === 'function') navigateTo('/guru/rekap-kronologis');
        else window.location.hash = '#/guru/rekap-kronologis';
    };

    window.rt83SwitchClass = function (classId) {
        state.selectedClassId = classId;
        state.lastRekapSig = '';
        tickPageSync();
    };

    window.rt83SetFilter = function (key, val) {
        state[key] = val;
        state.lastRekapSig = '';
        tickPageSync();
    };

    window.rt83ToggleMonthLock = function (classId, ym) {
        toggleMonthLock(classId, ym);
    };

    window.rt83SetPolicy = function (classId, policy) {
        if (!['max', 'kktp', 'avg'].includes(policy)) return;
        const ledger = getClassLedger(classId);
        ledger.policy = policy;
        // Hitung ulang nilai final seluruh entri pada bulan yang tidak terkunci
        ledger.entries.forEach(e => {
            if (isMonthLocked(classId, e.tanggalAsesmen)) return;
            const kktp = Number(e.kktpAmbang) || 75;
            Object.values(e.grades || {}).forEach(g => {
                if (!g) return;
                g.final = applyRemedialPolicy(g.orig, g.remedial, kktp, policy);
            });
        });
        saveClassLedger(classId, ledger);
        if (typeof showToast === 'function') showToast(`⚙️ Aturan nilai remedial diubah ke: ${POLICY_LABELS[policy]}.`, 'success');
        state.lastRekapSig = '';
        tickPageSync();
    };

    window.rt83ConfigureWeights = function (classId) {
        const ledger = getClassLedger(classId);
        const w = ledger.weights || { formatif: 30, sumatif: 40, sas: 30 };
        const inp = prompt(
            'Atur bobot proyeksi nilai rapor dengan format: Formatif,Sumatif,SAS\n(Contoh: 30,40,30 atau 20,50,30):',
            `${w.formatif},${w.sumatif},${w.sas}`
        );
        if (!inp) return;
        const parts = inp.split(',').map(x => Number(x.trim()));
        if (parts.length !== 3 || parts.some(n => isNaN(n) || n < 0) || (parts[0] + parts[1] + parts[2]) <= 0) {
            if (typeof showToast === 'function') showToast('Format bobot tidak valid. Gunakan 3 angka dipisah koma, misal 30,40,30.', 'warning');
            return;
        }
        ledger.weights = { formatif: parts[0], sumatif: parts[1], sas: parts[2] };
        saveClassLedger(classId, ledger);
        if (typeof showToast === 'function') showToast(`⚖️ Bobot proyeksi diperbarui (${parts.join('/')}).`, 'success');
        state.lastRekapSig = '';
        tickPageSync();
    };

    window.rt83EditRemedialCell = function (classId, entryId, studentId, studentName) {
        const ledger = getClassLedger(classId);
        const entry = ledger.entries.find(e => e.id === entryId);
        if (!entry) return;
        if (isMonthLocked(classId, entry.tanggalAsesmen)) {
            if (typeof showToast === 'function') showToast('🔒 Periode bulan ini terkunci.', 'warning');
            return;
        }

        const cur = entry.grades?.[studentId] || { orig: null, remedial: null, final: null };
        const val = prompt(
            `Catat Nilai Remedial / Susulan\nSiswa: ${studentName}\nAsesmen: ${entry.judul} (${formatFullDate(entry.tanggalAsesmen)})\nNilai Asli: ${cur.orig ?? '-'} | KKTP: ${entry.kktpAmbang} | Aturan: ${POLICY_LABELS[ledger.policy]}\n\nMasukkan nilai remedial (0–100) atau kosongkan untuk menghapus remedial:`,
            cur.remedial !== null && cur.remedial !== undefined ? String(cur.remedial) : ''
        );
        if (val === null) return;

        const trimmed = val.trim();
        let nextRem = null;
        if (trimmed !== '') {
            const num = Number(trimmed);
            if (isNaN(num) || num < 0 || num > 100) {
                if (typeof showToast === 'function') showToast('Masukkan angka nilai 0 sampai 100.', 'warning');
                return;
            }
            nextRem = Math.round(num);
        }

        if (!entry.grades) entry.grades = {};
        const nextFinal = applyRemedialPolicy(cur.orig, nextRem, entry.kktpAmbang, ledger.policy);
        entry.grades[studentId] = {
            ...cur,
            remedial: nextRem,
            final: nextFinal,
            executedAt: cur.executedAt || new Date().toISOString()
        };
        entry.syncedAt = new Date().toISOString();
        saveClassLedger(classId, ledger);

        if (typeof showToast === 'function') {
            showToast(`✅ Nilai ${studentName} pada ${formatShortDate(entry.tanggalAsesmen)} diperbarui → Akhir: ${nextFinal ?? '-'}`, 'success');
        }
        state.lastRekapSig = '';
        tickPageSync();
    };

    window.rt83PrintRekapLegal = function (classId) {
        const c = core();
        if (!c) return;
        const sess = c.getSession();
        const { school, allowedClasses } = c.getSchoolAndClasses(sess);
        const activeClass = allowedClasses.find(cl => cl.id === classId) || { id: classId, namaKelas: 'Kelas' };
        const students = c.getStudentsForClass(classId);
        const ledger = getClassLedger(classId);
        const w = ledger.weights || { formatif: 30, sumatif: 40, sas: 30 };

        const entries = (ledger.entries || []).filter(e => {
            if (state.filterMapel !== 'all' && e.mapel !== state.filterMapel) return false;
            if (state.filterMonth !== 'all' && String(e.tanggalAsesmen || '').slice(0, 7) !== state.filterMonth) return false;
            if (state.filterJenis !== 'all' && e.jenis !== state.filterJenis) return false;
            return true;
        }).sort((a, b) => String(a.tanggalAsesmen || '').localeCompare(String(b.tanggalAsesmen || '')));

        if (entries.length === 0) {
            if (typeof showToast === 'function') showToast('Tidak ada data asesmen untuk dicetak.', 'warning');
            return;
        }

        const attByDate = new Map();
        entries.forEach(e => {
            if (e.tanggalAsesmen && !attByDate.has(e.tanggalAsesmen)) {
                attByDate.set(e.tanggalAsesmen, getAttendanceMapForDate(classId, e.tanggalAsesmen, students));
            }
        });

        const html = `
            <div class="an74-print-doc rt83-print-legal">
                <style>
                    @page { size: 8.5in 14in landscape; margin: 10mm; }
                    .rt83-print-legal { background: #ffffff !important; color: #0f172a !important; font-family: Arial, sans-serif; }
                    .rt83-print-legal table { width: 100%; border-collapse: collapse; font-size: 9pt; background: #ffffff !important; }
                    .rt83-print-legal th, .rt83-print-legal td { border: 1px solid #334155 !important; padding: 4px 5px !important; background: #ffffff !important; color: #0f172a !important; }
                    .rt83-print-legal th { font-weight: 700; }
                </style>
                <h2 style="margin:0 0 4px; font-size:13pt; text-align:center;">REKAPITULASI PENILAIAN AKADEMIK KRONOLOGIS</h2>
                <p style="margin:0 0 10px; font-size:9.5pt; text-align:center;">
                    <strong>${esc(school.nama)}</strong> • ${esc(activeClass.namaKelas)} •
                    Mapel: <strong>${esc(state.filterMapel === 'all' ? 'Semua Mapel' : state.filterMapel)}</strong> •
                    Periode: <strong>${esc(state.filterMonth === 'all' ? 'Semua Bulan' : formatMonthLabel(state.filterMonth))}</strong> •
                    Aturan Remedial: ${esc(POLICY_LABELS[ledger.policy])}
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
                            <th class="col-center" style="width:68px;">Proyeksi<br><span style="font-size:7pt; font-weight:normal;">(${w.formatif}/${w.sumatif}/${w.sas})</span></th>
                        </tr>
                    </thead>
                    <tbody>
                        ${students.map((sw, idx) => {
                            const b = { formatif: [], sumatif: [], sas: [] };
                            entries.forEach(e => {
                                const v = e.grades?.[sw.id]?.final;
                                if (v !== null && v !== undefined && !isNaN(Number(v))) {
                                    const j = ['formatif', 'sumatif', 'sas'].includes(e.jenis) ? e.jenis : 'formatif';
                                    b[j].push(Number(v));
                                }
                            });
                            const avg = arr => arr.length ? arr.reduce((x, y) => x + y, 0) / arr.length : null;
                            const aF = avg(b.formatif), aS = avg(b.sumatif), aA = avg(b.sas);
                            let num = 0, den = 0;
                            if (aF !== null) { num += aF * w.formatif; den += w.formatif; }
                            if (aS !== null) { num += aS * w.sumatif;  den += w.sumatif; }
                            if (aA !== null) { num += aA * w.sas;      den += w.sas; }
                            const proj = den > 0 ? Math.round(num / den) : '-';

                            return `
                                <tr>
                                    <td class="col-center">${idx + 1}</td>
                                    <td>${esc(sw.nama)}</td>
                                    ${entries.map(e => {
                                        const g = e.grades?.[sw.id];
                                        const att = attByDate.get(e.tanggalAsesmen)?.[sw.id] || '';
                                        const attTag = ['S', 'I', 'A'].includes(att) ? ` [${att}]` : '';
                                        const remTag = g?.remedial !== null && g?.remedial !== undefined ? '*' : '';
                                        return `<td class="col-center">${g?.final !== null && g?.final !== undefined ? `${g.final}${remTag}` : '-'}${attTag}</td>`;
                                    }).join('')}
                                    <td class="col-center"><strong>${proj}</strong></td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
                <p style="margin-top:8px; font-size:8pt;">
                    Keterangan: * = nilai sudah memperhitungkan remedial (${esc(POLICY_LABELS[ledger.policy])}); [S]/[I]/[A] = status presensi pada tanggal asesmen.
                </p>
            </div>
        `;

        if (typeof window.an74RunIsolatedPrint === 'function') {
            window.an74RunIsolatedPrint(html);
        } else {
            const wPrint = window.open('', '_blank');
            if (wPrint) {
                wPrint.document.write(`<!DOCTYPE html><html><head><title>Rekap Penilaian Kronologis</title></head><body>${html}</body></html>`);
                wPrint.document.close();
                wPrint.focus();
                setTimeout(() => wPrint.print(), 250);
            }
        }
    };

    // =========================================================
    // 8. ROUTER (#/guru/rekap-kronologis) & INISIALISASI
    // =========================================================
    function rt83HandleRoute(path) {
        if (!path) return false;
        const p = path.toLowerCase();
        if (p === '/guru/rekap-kronologis' || p.startsWith('/guru/rekap-kronologis/')) {
            return renderStandaloneRekapKronologis();
        }
        return false;
    }
    window.rt83HandleRoute = rt83HandleRoute;

    function tickPageSync() {
        installIntegrationHooks();
        const path = getHashPath().toLowerCase();
        if (path === '/guru/rekap-kronologis' || path.startsWith('/guru/rekap-kronologis/')) {
            renderStandaloneRekapKronologis();
        } else if (path.startsWith('/guru/analisis-nilai')) {
            injectAnalisisDateBridge();
        } else if (isRekapPenilaianPath(path)) {
            injectRekapKronologisPanel();
        }
    }

    window.addEventListener('hashchange', (event) => {
        const p = getHashPath().toLowerCase();
        state.lastRekapSig = '';
        state.lastAnalisisSig = '';
        if (p === '/guru/rekap-kronologis' || p.startsWith('/guru/rekap-kronologis/')) {
            event.stopImmediatePropagation();
            rt83HandleRoute(p);
            return;
        }
        setTimeout(tickPageSync, 180);
    }, true);

    window.addEventListener('DOMContentLoaded', () => {
        installIntegrationHooks();

        if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isRt83Wrapped) {
            const origRoute = window.handleRouteChange;
            window.handleRouteChange = function (...args) {
                const p = getHashPath().toLowerCase();
                if (p === '/guru/rekap-kronologis' || p.startsWith('/guru/rekap-kronologis/')) {
                    return rt83HandleRoute(p);
                }
                const res = origRoute.apply(this, args);
                setTimeout(tickPageSync, 200);
                return res;
            };
            window.handleRouteChange._isRt83Wrapped = true;
        }

        const appEl = document.getElementById('app');
        if (appEl && typeof MutationObserver !== 'undefined') {
            let t = 0;
            const obs = new MutationObserver(() => {
                if (t) clearTimeout(t);
                t = setTimeout(tickPageSync, 190);
            });
            obs.observe(appEl, { childList: true, subtree: true });
        }

        setTimeout(() => {
            const p = getHashPath().toLowerCase();
            if (p === '/guru/rekap-kronologis' || p.startsWith('/guru/rekap-kronologis/')) {
                rt83HandleRoute(p);
            } else {
                tickPageSync();
            }
        }, 420);
    });
})();