/* =========================================================
   TAHAP 78: GUDANG BANK SOAL PERMANEN, RAKIT CEKLIS PER JENIS
   & PENERBITAN TES SISWA (#/guru/bank-soal & #/siswa/tes-bank)
   - AUTO-INDEKS DARI GENERATOR AI (77) & UPLOAD PDF (76)
   - TAB TERPISAH: PG | PGK | BS | JD | IS | UR
   - CEKLIS LINTAS TAB + KERANJANG RAKIT MENGAMBANG
   - SMART AUTO-PICKER + RIWAYAT PAKAI + MEMORI EMPIRIS
   - SOAL KEMBAR AI (CLONE VARIATION) + BANK PRIBADI/SEKOLAH
   - ANTI-CONTEK (ACAK SOAL/OPSI CBT + CETAK PAKET A & B)
   - RUANG UJIAN SISWA + AUTO-KOREKSI KE ANALISIS NILAI (73)
   ========================================================= */

const BK78_ITEM_BANK_KEY = 'guru_item_bank_v1';
const BK78_CBT_TESTS_KEY = 'guru_cbt_tests_v1';
const BK78_PDF_AI_SOURCE_KEY = 'guru_pdf_soal_bank_v1';
const BK78_EDGE_FUNC_NAME = 'generate-soal-ai';
const BK78_LETTERS = ['A', 'B', 'C', 'D', 'E'];

const BK78_TABS = [
    { code: 'ALL', label: 'Semua Jenis',      short: 'Semua' },
    { code: 'PG',  label: 'Pilihan Ganda',    short: 'PG' },
    { code: 'PGK', label: 'PG Kompleks',      short: 'PGK' },
    { code: 'BS',  label: 'Benar / Salah',    short: 'B/S' },
    { code: 'JD',  label: 'Menjodohkan',      short: 'JDH' },
    { code: 'IS',  label: 'Isian Singkat',    short: 'Isian' },
    { code: 'UR',  label: 'Uraian / Esai',    short: 'Uraian' }
];

const BK78_DEFAULT_BOBOT = { PG: 1, PGK: 2, BS: 1, JD: 1, IS: 2, UR: 3 };

window._bk78State = {
    selectedClassId: '',
    activeTypeTab: 'PG',
    filterMapel: 'all',
    filterLevel: 'all',     // 'all' | 'L1' | 'L2' | 'L3'
    filterSource: 'all',    // 'all' | 'ai' | 'pdf' | 'manual'
    filterUsage: 'all',     // 'all' | 'fresh' | 'used'
    filterScope: 'mine',    // 'mine' | 'school'
    searchQuery: '',
    selectedIds: [],        // urutan centangan lintas tab
    cloningItemId: '',
    imgUrlCache: new Map(),
    // State Ujian Daring Siswa (CBT)
    cbtSession: null
};

// =========================================================
// 1. HELPER INTI, PENYIMPANAN & PRNG ACAK ANTI-CONTEK
// =========================================================
function bk78Core() {
    return window.GuruAsesmenCore || null;
}

function bk78Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function bk78SanitizeSvg(raw) {
    const s = String(raw || '').trim();
    if (!s || !s.toLowerCase().includes('<svg')) return '';
    return s
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
        .replace(/\son\w+\s*=\s*"[^"]*"/gi, '')
        .replace(/\son\w+\s*=\s*'[^']*'/gi, '')
        .replace(/javascript:/gi, '');
}

function bk78ReadKey(key, fallback) {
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

function bk78WriteKey(key, value) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(key, value);
        } else {
            localStorage.setItem('edusmart_' + key, JSON.stringify(value));
        }
    } catch (e) {
        console.error('[Tahap 78 - Simpan]', key, e);
    }
}

function bk78GetAllItems() {
    const arr = bk78ReadKey(BK78_ITEM_BANK_KEY, []);
    return Array.isArray(arr) ? arr : [];
}

function bk78SaveAllItems(arr) {
    bk78WriteKey(BK78_ITEM_BANK_KEY, Array.isArray(arr) ? arr : []);
}

function bk78GetAllTests() {
    const arr = bk78ReadKey(BK78_CBT_TESTS_KEY, []);
    return Array.isArray(arr) ? arr : [];
}

function bk78SaveAllTests(arr) {
    bk78WriteKey(BK78_CBT_TESTS_KEY, Array.isArray(arr) ? arr : []);
}

// Seeded PRNG (Mulberry32) agar acakan Paket B & per siswa deterministik dan akurat
function bk78HashSeed(str) {
    let h = 2166136261 >>> 0;
    const s = String(str || 'seed');
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function bk78MakeRng(seedStr) {
    let a = bk78HashSeed(seedStr) || 123456;
    return function () {
        a |= 0;
        a = (a + 0x6D2B79F5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function bk78ShuffleArray(list, rng) {
    const arr = [...list];
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

// Acak urutan soal & acak opsi PG/PGK sambil memetakan ulang Kunci Jawaban secara presisi
function bk78BuildShuffledVariant(items, { shuffleQuestions = false, shuffleOptions = false, seed = 'A' }) {
    const rng = bk78MakeRng(seed);
    let ordered = items.map(it => JSON.parse(JSON.stringify(it)));

    if (shuffleQuestions) {
        // Acak tetap dikelompokkan per jenis soal (PG bersama PG, Isian bersama Isian, Uraian bersama Uraian) agar rapi!
        const orderRank = { PG: 1, PGK: 2, BS: 3, JD: 4, IS: 5, UR: 6 };
        const grouped = new Map();
        ordered.forEach(it => {
            const t = it.tipe || 'PG';
            if (!grouped.has(t)) grouped.set(t, []);
            grouped.get(t).push(it);
        });
        const sortedTypes = Array.from(grouped.keys()).sort((a, b) => (orderRank[a] || 9) - (orderRank[b] || 9));
        ordered = [];
        sortedTypes.forEach(t => {
            ordered.push(...bk78ShuffleArray(grouped.get(t), rng));
        });
    }

    return ordered.map((q, idx) => {
        const out = { ...q, displayNo: idx + 1 };
        if (shuffleOptions && (q.tipe === 'PG' || q.tipe === 'PGK') && Array.isArray(q.opsi) && q.opsi.length >= 2) {
            const tagged = q.opsi.map((text, oIdx) => ({
                origLetter: BK78_LETTERS[oIdx] || String(oIdx + 1),
                text
            }));
            const shuf = bk78ShuffleArray(tagged, rng);
            out.opsi = shuf.map(x => x.text);

            if (q.tipe === 'PG') {
                const origKey = String(q.kunci || '').trim().toUpperCase();
                const newIdx = shuf.findIndex(x => x.origLetter === origKey);
                out.kunci = newIdx !== -1 ? (BK78_LETTERS[newIdx] || '') : origKey;
            } else if (q.tipe === 'PGK') {
                const origKeys = Array.isArray(q.kunciMulti) ? q.kunciMulti : String(q.kunci || '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean);
                const mapped = origKeys.map(ok => {
                    const ni = shuf.findIndex(x => x.origLetter === ok);
                    return ni !== -1 ? BK78_LETTERS[ni] : '';
                }).filter(Boolean).sort();
                out.kunciMulti = mapped;
                out.kunci = mapped.join(',');
            }
        }
        return out;
    });
}

// =========================================================
// 2. AUTO-INDEKS DARI AI (77) & PDF (76) + MEMORI EMPIRIS (73)
// =========================================================
function bk78SyncFromAiAndPdfBanks(sess, schoolId) {
    const rawBanks = bk78ReadKey(BK78_PDF_AI_SOURCE_KEY, {});
    if (!rawBanks || typeof rawBanks !== 'object') return 0;

    const existing = bk78GetAllItems();
    const bySourceUid = new Map();
    existing.forEach((it, idx) => {
        if (it.sourceUid) bySourceUid.set(it.sourceUid, idx);
    });

    let added = 0;
    const nowIso = new Date().toISOString();

    Object.entries(rawBanks).forEach(([classId, bankList]) => {
        if (!Array.isArray(bankList)) return;
        bankList.forEach(bank => {
            if (!bank || !Array.isArray(bank.questions)) return;
            const srcTag = bank.sourceType === 'ai_generator' ? 'ai' : 'pdf';
            const bankSchoolId = bank.schoolId || schoolId || sess?.schoolId || 'default_school';

            bank.questions.forEach((q, idx) => {
                if (!q || (!q.pertanyaan && !q.imageFileId && !q.svgMarkup)) return;
                const uid = `${bank.id}::${q.id || idx}`;
                const tipe = ['PG', 'PGK', 'BS', 'JD', 'IS', 'UR'].includes(String(q.tipe || '').toUpperCase())
                    ? String(q.tipe).toUpperCase()
                    : 'PG';
                const bloom = String(q.kognitif || (tipe === 'UR' ? 'C4' : (tipe === 'IS' ? 'C3' : 'C2'))).toUpperCase();
                const level = q.level || ((bloom === 'C1' || bloom === 'C2') ? 'L1' : (bloom === 'C3' ? 'L2' : 'L3'));

                if (bySourceUid.has(uid)) {
                    // Perbarui konten jika guru mengeditnya di AI/PDF Workbench tanpa menghapus riwayat pakai
                    const pos = bySourceUid.get(uid);
                    const cur = existing[pos];
                    existing[pos] = {
                        ...cur,
                        pertanyaan: q.pertanyaan || cur.pertanyaan,
                        opsi: Array.isArray(q.opsi) ? q.opsi : cur.opsi,
                        kunci: q.kunci ?? cur.kunci,
                        kunciMulti: Array.isArray(q.kunciMulti) ? q.kunciMulti : cur.kunciMulti,
                        bobot: Number(q.bobot) || cur.bobot || 1,
                        imageFileId: q.imageFileId || cur.imageFileId || '',
                        imageDataUrl: q.imageDataUrl || cur.imageDataUrl || '',
                        svgMarkup: q.svgMarkup || cur.svgMarkup || '',
                        linkedPaketId: bank.linkedPaketId || cur.linkedPaketId || ''
                    };
                    return;
                }

                existing.unshift({
                    id: 'bi_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6) + '_' + idx,
                    sourceUid: uid,
                    sourceBankId: bank.id,
                    linkedPaketId: bank.linkedPaketId || '',
                    sourceQuestionNo: Number(q.nomor) || (idx + 1),
                    schoolId: bankSchoolId,
                    classId: bank.classId || classId,
                    className: bank.className || '',
                    guruId: bank.guruId || sess?.userId || '',
                    guruNama: bank.guruNama || sess?.nama || 'Guru',
                    mapel: bank.mapel || 'Umum',
                    semester: bank.semester || '1',
                    tp: q.tp || bank.tpText || '',
                    materi: q.materi || bank.judul || '',
                    indikator: q.indikator || '',
                    tipe,
                    bobot: Number(q.bobot) || BK78_DEFAULT_BOBOT[tipe] || 1,
                    kognitif: bloom,
                    level,
                    solo: q.solo || (level === 'L3' ? 'Relasional' : 'Multistruktural'),
                    stimulus: q.stimulus || '',
                    pertanyaan: q.pertanyaan || '',
                    opsi: Array.isArray(q.opsi) ? q.opsi : [],
                    kunci: String(q.kunci || ''),
                    kunciMulti: Array.isArray(q.kunciMulti) ? q.kunciMulti : [],
                    pembahasan: q.pembahasan || '',
                    svgMarkup: bk78SanitizeSvg(q.svgMarkup || ''),
                    imageFileId: q.imageFileId || '',
                    imageDataUrl: q.imageDataUrl || '',
                    imagePos: q.imagePos || 'atas',
                    source: srcTag,
                    sharedToSchool: false,
                    usageHistory: [],
                    createdAt: bank.updatedAt || nowIso,
                    updatedAt: nowIso
                });
                bySourceUid.set(uid, 0);
                added++;
            });
        });
    });

    if (added > 0) {
        bk78SaveAllItems(existing);
    }
    return added;
}

// Ambil memori tingkat kesukaran empiris (% benar) dari skor Tahap 73 bila soal pernah diujikan
function bk78ComputeEmpiricalMap(classId) {
    const core = bk78Core();
    const map = new Map(); // key: bankItemId atau `${paketId}::${no}` -> { pIndex, kategori, cnt }
    if (!core || !classId) return map;

    const students = core.getStudentsForClass(classId);
    const pakets = core.getClassPackages(classId);

    pakets.forEach(p => {
        const qStats = core.computeQuestionStats(p, students);
        (p.questions || []).forEach(q => {
            const st = qStats.get(q.id);
            if (!st || st.pIndex === null) return;
            if (q.bankItemId) map.set(q.bankItemId, st);
            map.set(`${p.id}::${q.no}`, st);
        });
    });

    return map;
}

// =========================================================
// 3. RENDER HALAMAN GUDANG BANK SOAL & RAKIT CEKLIS (#/guru/bank-soal)
// =========================================================
function renderHalamanBankSoal(preJenis = '') {
    const appEl = document.getElementById('app');
    const core = bk78Core();
    if (!appEl || !core) return false;

    const sess = core.getSession();
    if (!sess) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <div class="ks-setor-wrap" style="max-width:540px;">
                    <section class="ks-placeholder-card" style="text-align:center; padding:36px 24px;">
                        <div style="font-size:2.4rem; margin-bottom:10px;">📦</div>
                        <h2>Login Guru Diperlukan</h2>
                        <p style="color:#64748b; margin-bottom:16px;">Silakan login sebagai Guru untuk mengakses Gudang Bank Soal & Rakit Asesmen.</p>
                        <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/'">← Ke Halaman Login</button>
                    </section>
                </div>
            </div>
        `;
        return true;
    }

    const { school, allowedClasses, isGuruMapel } = core.getSchoolAndClasses(sess);
    const st = window._bk78State;

    if (!st.selectedClassId || !allowedClasses.some(c => c.id === st.selectedClassId)) {
        st.selectedClassId = allowedClasses[0]?.id || sess.classId || '';
    }
    const activeClass = allowedClasses.find(c => c.id === st.selectedClassId) || { id: st.selectedClassId, namaKelas: 'Kelas' };

    // Auto-tarik soal baru dari AI (77) & PDF (76) ke Gudang Permanen
    bk78SyncFromAiAndPdfBanks(sess, school.id);

    const isReadOnly = core.isReadOnly();
    const allItems = bk78GetAllItems();
    const empMap = bk78ComputeEmpiricalMap(activeClass.id);

    // Filter ruang lingkup: Pribadi (milik kelas/guru ini) vs Bank Sekolah (dibagikan di sekolah yang sama)
    const scopedItems = allItems.filter(it => {
        if (st.filterScope === 'school') {
            return it.schoolId === school.id && (it.sharedToSchool || it.classId === activeClass.id || it.guruId === sess.userId);
        }
        return it.classId === activeClass.id || (it.schoolId === school.id && it.guruId === sess.userId);
    });

    // Hitung jumlah per jenis soal SEBELUM filter tab agar lencana tab akurat
    const baseFiltered = scopedItems.filter(it => {
        if (st.filterMapel !== 'all' && it.mapel !== st.filterMapel) return false;
        if (st.filterLevel !== 'all' && it.level !== st.filterLevel) return false;
        if (st.filterSource !== 'all' && it.source !== st.filterSource) return false;
        const usedCnt = Array.isArray(it.usageHistory) ? it.usageHistory.length : 0;
        if (st.filterUsage === 'fresh' && usedCnt > 0) return false;
        if (st.filterUsage === 'used' && usedCnt === 0) return false;
        const q = (st.searchQuery || '').trim().toLowerCase();
        if (q) {
            const hay = `${it.pertanyaan} ${it.materi} ${it.tp} ${it.mapel} ${it.indikator}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const tabCounts = { ALL: baseFiltered.length };
    BK78_TABS.forEach(t => {
        if (t.code !== 'ALL') tabCounts[t.code] = baseFiltered.filter(it => it.tipe === t.code).length;
    });

    // Jika tab aktif kosong tapi ada soal di tab lain saat pertama buka, tetap biarkan guru memilih bebas
    const visibleItems = st.activeTypeTab === 'ALL'
        ? baseFiltered
        : baseFiltered.filter(it => it.tipe === st.activeTypeTab);

    // Bersihkan selectedIds dari item yang sudah dihapus
    const allIdMap = new Map(allItems.map(it => [it.id, it]));
    st.selectedIds = st.selectedIds.filter(id => allIdMap.has(id));
    const selectedSet = new Set(st.selectedIds);
    const selectedItems = st.selectedIds.map(id => allIdMap.get(id)).filter(Boolean);

    // Ringkasan keranjang rakit (lintas semua jenis!)
    const selByType = {};
    let selMaxSkor = 0;
    let selL3 = 0;
    selectedItems.forEach(it => {
        selByType[it.tipe] = (selByType[it.tipe] || 0) + 1;
        selMaxSkor += Number(it.bobot) || 1;
        if (it.level === 'L3') selL3++;
    });
    const selHotsPct = selectedItems.length > 0 ? Math.round((selL3 / selectedItems.length) * 100) : 0;
    const selKompText = Object.entries(selByType).map(([t, c]) => `${c} ${t}`).join(' • ');

    const mapelOptions = Array.from(new Set(scopedItems.map(it => it.mapel).filter(Boolean))).sort();
    const activeTests = bk78GetAllTests().filter(t => t.classId === activeClass.id);
    const backRoute = sess.role === 'kepsek' ? '/kepsek/dashboard' : '/guru/dashboard';

    appEl.innerHTML = `
        <div class="ks-setor-shell bk78-shell">
            <header class="ks-setor-topbar no-print">
                <div class="ks-setor-topbar-inner" style="max-width:1380px;">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge" style="background:linear-gradient(135deg,#0284c7,#4f46e5);">📦</span>
                        <div>
                            <strong>Gudang Bank Soal & Rakit Asesmen</strong>
                            <span>${bk78Esc(school.nama)} • ${bk78Esc(activeClass.namaKelas)} • ${bk78Esc(sess.nama || 'Guru')}</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                        ${isGuruMapel && allowedClasses.length > 1 ? `
                            <select class="form-control" style="width:auto; padding:6px 10px; font-size:0.8rem;"
                                onchange="bk78SwitchClass(this.value)">
                                ${allowedClasses.map(c => `<option value="${bk78Esc(c.id)}" ${c.id === activeClass.id ? 'selected' : ''}>${bk78Esc(c.namaKelas)}</option>`).join('')}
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

            <main class="ks-setor-wrap" style="max-width:1380px; padding-bottom:105px;">
                ${isReadOnly ? `
                    <div class="ks-att-cross-alert no-print" style="margin-bottom:14px;">
                        🔒 Mode Pemantauan Kepala Sekolah (Hanya Lihat): Pengeditan bank soal & penerbitan tes dinonaktifkan.
                    </div>
                ` : ''}

                <!-- PANEL KONTROL & FILTER MULTI-DIMENSI -->
                <section class="ks-pf-card no-print" style="margin-bottom:14px; padding:16px 18px;">
                    <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                        <div>
                            <div class="ks-pf-title-row">
                                <h3>🗂️ Gudang Butir Soal Terpisah per Jenis (${scopedItems.length} Butir)</h3>
                                <span class="ks-active-pill">Ceklis Lintas Tab → Tes Siswa & Analisis Nilai</span>
                            </div>
                            <p>Semua soal hasil <strong>AI</strong>, <strong>Upload PDF</strong>, dan <strong>Manual</strong> tersimpan permanen di sini. Centang soal yang diinginkan lalu terbitkan langsung ke siswa atau cetak Paket A & B.</p>
                        </div>
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            ${!isReadOnly ? `
                                <button type="button" class="ks-btn-primary" style="background:linear-gradient(135deg,#7c3aed,#2563eb);"
                                    onclick="bk78BukaModalAutoPicker()">
                                    ⚡ Rakit Otomatis (Auto-Picker)
                                </button>
                                <button type="button" class="btn-sm btn-soft-primary" onclick="bk78BukaModalManualItem('')">
                                    + Tambah Soal Manual
                                </button>
                            ` : ''}
                        </div>
                    </div>

                    <!-- Bar Filter -->
                    <div class="ks-gtk-filter-row" style="margin-bottom:12px;">
                        <input type="text" class="form-control ks-gtk-search bk78-search-inp"
                            placeholder="🔍 Cari isi soal, TP, atau materi pokok..."
                            value="${bk78Esc(st.searchQuery)}"
                            oninput="bk78SetFilter('searchQuery', this.value)">

                        <select class="form-control ks-gtk-sel" style="max-width:175px;"
                            onchange="bk78SetFilter('filterMapel', this.value)">
                            <option value="all" ${st.filterMapel === 'all' ? 'selected' : ''}>Semua Mapel</option>
                            ${mapelOptions.map(m => `<option value="${bk78Esc(m)}" ${st.filterMapel === m ? 'selected' : ''}>${bk78Esc(m)}</option>`).join('')}
                        </select>

                        <select class="form-control ks-gtk-sel" style="max-width:130px;"
                            onchange="bk78SetFilter('filterLevel', this.value)">
                            <option value="all" ${st.filterLevel === 'all' ? 'selected' : ''}>Semua Level</option>
                            <option value="L1" ${st.filterLevel === 'L1' ? 'selected' : ''}>L1 (C1–C2)</option>
                            <option value="L2" ${st.filterLevel === 'L2' ? 'selected' : ''}>L2 (C3)</option>
                            <option value="L3" ${st.filterLevel === 'L3' ? 'selected' : ''}>L3 HOTS</option>
                        </select>

                        <select class="form-control ks-gtk-sel" style="max-width:135px;"
                            onchange="bk78SetFilter('filterSource', this.value)">
                            <option value="all" ${st.filterSource === 'all' ? 'selected' : ''}>Semua Sumber</option>
                            <option value="ai" ${st.filterSource === 'ai' ? 'selected' : ''}>✨ Hasil AI</option>
                            <option value="pdf" ${st.filterSource === 'pdf' ? 'selected' : ''}>📄 Hasil PDF</option>
                            <option value="manual" ${st.filterSource === 'manual' ? 'selected' : ''}>✍️ Manual</option>
                        </select>

                        <select class="form-control ks-gtk-sel" style="max-width:155px;"
                            onchange="bk78SetFilter('filterUsage', this.value)">
                            <option value="all" ${st.filterUsage === 'all' ? 'selected' : ''}>Semua Riwayat</option>
                            <option value="fresh" ${st.filterUsage === 'fresh' ? 'selected' : ''}>🆕 Belum Dipakai</option>
                            <option value="used" ${st.filterUsage === 'used' ? 'selected' : ''}>📌 Pernah Dipakai</option>
                        </select>

                        <select class="form-control ks-gtk-sel" style="max-width:155px;"
                            onchange="bk78SetFilter('filterScope', this.value)">
                            <option value="mine" ${st.filterScope === 'mine' ? 'selected' : ''}>👤 Bank Kelas Saya</option>
                            <option value="school" ${st.filterScope === 'school' ? 'selected' : ''}>🏫 Bank Sekolah</option>
                        </select>
                    </div>

                    <!-- TAB PEMISAHAN JENIS SOAL (PG, PGK, BS, JD, IS, UR) -->
                    <nav class="bk78-type-tabs" role="tablist">
                        ${BK78_TABS.map(t => {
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
                                    ${selInTab > 0 ? `<em class="bk78-tab-sel" title="${selInTab} soal dicentang">✓${selInTab}</em>` : ''}
                                </button>
                            `;
                        }).join('')}
                    </nav>

                    ${visibleItems.length > 0 && !isReadOnly ? `
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-top:10px;">
                            <span class="siswa-cell-sub">Menampilkan <strong>${visibleItems.length}</strong> butir soal pada tab <strong>${bk78Esc(BK78_TABS.find(x => x.code === st.activeTypeTab)?.label || '')}</strong>.</span>
                            <div style="display:flex; gap:6px;">
                                <button type="button" class="btn-sm btn-soft-primary" onclick="bk78SelectAllVisible(true)">☑ Centang Semua di Tab Ini</button>
                                <button type="button" class="btn-sm btn-soft-neutral" onclick="bk78SelectAllVisible(false)">☐ Lepas Centang Tab Ini</button>
                            </div>
                        </div>
                    ` : ''}
                </section>

                <!-- DAFTAR BUTIR SOAL DENGAN CEKLIS -->
                ${visibleItems.length === 0 ? `
                    <section class="ks-pf-card no-print" style="text-align:center; padding:38px 22px;">
                        <div style="font-size:2.3rem; margin-bottom:8px;">📦</div>
                        <h3 style="margin:0 0 6px;">Belum Ada Soal pada Tab / Filter Ini</h3>
                        <p style="color:#64748b; max-width:520px; margin:0 auto 14px;">
                            ${scopedItems.length === 0
                                ? 'Gudang Bank Soal masih kosong. Buat soal otomatis lewat <strong>✨ Buat Soal AI</strong>, unggah dari <strong>📄 Upload PDF</strong>, atau tambahkan secara manual — semuanya otomatis masuk ke sini.'
                                : 'Coba pindah ke tab jenis soal lain (misal Pilihan Ganda / Uraian) atau longgarkan filter pencarian di atas.'}
                        </p>
                        <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
                            <button type="button" class="ks-btn-primary" onclick="navigateTo('/guru/ai-soal')">✨ Buat Soal AI</button>
                            <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/upload-pdf-soal')">📄 Upload PDF Soal</button>
                            ${!isReadOnly ? `<button type="button" class="btn-sm btn-soft-neutral" onclick="bk78BukaModalManualItem('')">+ Soal Manual</button>` : ''}
                        </div>
                    </section>
                ` : `
                    <section class="bk78-item-list no-print">
                        ${visibleItems.map((it, idx) => bk78BuildItemCardHTML(it, idx, selectedSet.has(it.id), empMap, isReadOnly, sess)).join('')}
                    </section>
                `}
            </main>

            <!-- KERANJANG RAKIT MENGAMBANG (FLOATING ASSEMBLY BAR) -->
            ${selectedItems.length > 0 && !isReadOnly ? `
                <div class="bk78-floating-cart no-print">
                    <div class="bk78-cart-info">
                        <strong>✅ ${selectedItems.length} Soal Terpilih</strong>
                        <span>${bk78Esc(selKompText)} • Max Skor: <strong>${selMaxSkor}</strong> • HOTS L3: <strong>${selHotsPct}%</strong></span>
                    </div>
                    <div class="bk78-cart-actions">
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="bk78ClearSelection()">✕ Reset</button>
                        <button type="button" class="ks-btn-outline" style="padding:7px 12px; font-size:0.79rem;"
                            onclick="bk78PrintPaketAB()">
                            🖨️ Cetak Paket A & B
                        </button>
                        <button type="button" class="ks-btn-primary" style="padding:8px 15px; font-size:0.82rem;"
                            onclick="bk78BukaModalTerbitkan('${bk78Esc(preJenis || '')}')">
                            🚀 Pasang & Terbitkan Tes ke Siswa
                        </button>
                    </div>
                </div>
            ` : ''}
        </div>
        <div id="bk78-modal-root"></div>
    `;

    bk78HydrateVisibleImages();
    return true;
}

function bk78BuildItemCardHTML(it, idx, isChecked, empMap, isReadOnly, sess) {
    const usedList = Array.isArray(it.usageHistory) ? it.usageHistory : [];
    const emp = empMap.get(it.id) || (it.linkedPaketId ? empMap.get(`${it.linkedPaketId}::${it.sourceQuestionNo}`) : null);
    const lvCls = it.level === 'L3' ? 'an74-lv-l3' : (it.level === 'L2' ? 'an74-lv-l2' : 'an74-lv-l1');
    const srcMeta = it.source === 'ai'
        ? { ico: '✨', label: 'AI', cls: 'bk78-src-ai' }
        : (it.source === 'pdf' ? { ico: '📄', label: 'PDF', cls: 'bk78-src-pdf' } : { ico: '✍️', label: 'Manual', cls: 'bk78-src-man' });
    const isCloning = window._bk78State.cloningItemId === it.id;
    const isOwner = !it.guruId || it.guruId === sess?.userId || sess?.role === 'admin';

    return `
        <article class="bk78-item-card ${isChecked ? 'is-selected' : ''} ${isCloning ? 'ai77-card-loading' : ''}">
            <div class="bk78-item-check-col">
                <input type="checkbox" class="bk78-big-checkbox" ${isChecked ? 'checked' : ''} ${isReadOnly ? 'disabled' : ''}
                    onchange="bk78ToggleSelect('${bk78Esc(it.id)}', this.checked)">
            </div>

            <div class="bk78-item-body">
                <div class="bk78-item-meta-row">
                    <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
                        <span class="an73-q-type type-${String(it.tipe || 'pg').toLowerCase()}">${bk78Esc(it.tipe)}</span>
                        <span class="an74-lv-pill ${lvCls}">${bk78Esc(it.level)} • ${bk78Esc(it.kognitif)}</span>
                        <span class="bk78-src-pill ${srcMeta.cls}">${srcMeta.ico} ${srcMeta.label}</span>
                        <span class="ks-group-chip">${bk78Esc(it.mapel)}</span>
                        <span class="ks-group-chip">Bbt: <strong>${it.bobot || 1}</strong></span>
                        ${usedList.length === 0
                            ? `<span class="bk78-fresh-pill">🆕 Fresh</span>`
                            : `<span class="bk78-used-pill" title="Terakhir: ${bk78Esc(usedList[0]?.judul || '')}">📌 Dipakai ${usedList.length}x</span>`}
                        ${emp ? `<span class="ks-group-chip" title="Hasil empiris dari skor siswa">📊 Empiris: ${emp.pIndex}% (${emp.kategori})</span>` : ''}
                        ${it.sharedToSchool ? `<span class="ks-active-pill" style="font-size:0.66rem;">🏫 Sekolah</span>` : ''}
                    </div>

                    ${!isReadOnly ? `
                        <div style="display:flex; gap:4px; flex-wrap:wrap;">
                            <button type="button" class="btn-sm btn-soft-primary" title="Buat 1 soal kembar (variasi baru) via AI"
                                ${isCloning ? 'disabled' : ''}
                                onclick="bk78CloneTwinWithAI('${bk78Esc(it.id)}')">
                                ${isCloning ? '⏳...' : '🧬 Soal Kembar'}
                            </button>
                            ${isOwner ? `
                                <button type="button" class="btn-sm btn-soft-neutral" title="${it.sharedToSchool ? 'Tarik dari Bank Sekolah' : 'Bagikan ke Bank Sekolah'}"
                                    onclick="bk78ToggleShareSchool('${bk78Esc(it.id)}')">
                                    ${it.sharedToSchool ? '🔒 Pribadi' : '🏫 Share'}
                                </button>
                                <button type="button" class="btn-sm btn-soft-neutral" title="Edit soal"
                                    onclick="bk78BukaModalManualItem('${bk78Esc(it.id)}')">✏️</button>
                                <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus dari Bank Soal"
                                    onclick="bk78DeleteItem('${bk78Esc(it.id)}')">🗑️</button>
                            ` : ''}
                        </div>
                    ` : ''}
                </div>

                ${it.stimulus ? `<div class="bk78-stim-preview">${bk78Esc(it.stimulus)}</div>` : ''}

                <div class="bk78-q-content">
                    ${(it.imageFileId || it.imageDataUrl) ? `
                        <div class="bk78-mini-img"><img id="bk78-img-${bk78Esc(it.id)}" src="" alt="Gambar soal"></div>
                    ` : (it.svgMarkup ? `<div class="bk78-mini-svg">${bk78SanitizeSvg(it.svgMarkup)}</div>` : '')}
                    <div class="bk78-q-text" onclick="${!isReadOnly ? `bk78ToggleSelect('${bk78Esc(it.id)}')` : ''}">
                        ${bk78Esc(it.pertanyaan || '(Soal bergambar tanpa teks)')}
                    </div>
                </div>

                ${(it.tipe === 'PG' || it.tipe === 'PGK') && Array.isArray(it.opsi) && it.opsi.length > 0 ? `
                    <div class="bk78-opsi-preview">
                        ${it.opsi.map((opt, oIdx) => {
                            const L = BK78_LETTERS[oIdx] || String(oIdx + 1);
                            const isKey = it.tipe === 'PGK'
                                ? (Array.isArray(it.kunciMulti) && it.kunciMulti.includes(L))
                                : (String(it.kunci || '').toUpperCase() === L);
                            return `<div class="bk78-op-chip ${isKey ? 'is-key' : ''}"><strong>${L}.</strong> ${bk78Esc(opt)}</div>`;
                        }).join('')}
                    </div>
                ` : `
                    <div class="siswa-cell-sub" style="margin-top:5px;">
                        🔑 <strong>Kunci:</strong> ${bk78Esc(it.kunci || '(Belum diisi)')}
                    </div>
                `}

                ${(it.materi || it.tp) ? `
                    <div class="siswa-cell-sub" style="margin-top:5px; color:#64748b;">
                        ${it.materi ? `Materi: <strong>${bk78Esc(it.materi)}</strong>` : ''}
                        ${it.tp ? ` • TP: ${bk78Esc(it.tp)}` : ''}
                    </div>
                ` : ''}
            </div>
        </article>
    `;
}

function bk78HydrateVisibleImages() {
    const items = bk78GetAllItems();
    items.forEach(async (it) => {
        if (!it.imageFileId && !it.imageDataUrl) return;
        const el = document.getElementById(`bk78-img-${it.id}`);
        if (!el || el.dataset.loaded === '1') return;
        const url = await bk78ResolveImgUrl(it);
        if (url) {
            el.src = url;
            el.dataset.loaded = '1';
        }
    });
}

async function bk78ResolveImgUrl(it) {
    if (!it) return '';
    if (it.imageFileId) {
        const c = window._bk78State.imgUrlCache.get(it.imageFileId);
        if (c) return c;
        if (typeof window.EduFileVault?.getFile === 'function') {
            try {
                const rec = await window.EduFileVault.getFile(it.imageFileId);
                if (rec?.blob) {
                    const u = URL.createObjectURL(rec.blob);
                    window._bk78State.imgUrlCache.set(it.imageFileId, u);
                    return u;
                }
            } catch (e) {}
        }
    }
    return it.imageDataUrl || '';
}

// =========================================================
// 4. AKSI CEKLIS, AUTO-PICKER, SOAL KEMBAR AI & MANUAL ITEM
// =========================================================
function bk78ToggleSelect(itemId, forceVal) {
    const list = window._bk78State.selectedIds;
    const exists = list.includes(itemId);
    const shouldAdd = forceVal !== undefined ? Boolean(forceVal) : !exists;
    if (shouldAdd && !exists) list.push(itemId);
    else if (!shouldAdd && exists) window._bk78State.selectedIds = list.filter(x => x !== itemId);
    renderHalamanBankSoal();
}

function bk78SelectAllVisible(selectFlag) {
    const checkboxes = document.querySelectorAll('.bk78-big-checkbox');
    const st = window._bk78State;
    const core = bk78Core();
    const sess = core?.getSession();
    const { school } = core.getSchoolAndClasses(sess);
    const allItems = bk78GetAllItems();
    const visible = allItems.filter(it => {
        const inScope = st.filterScope === 'school'
            ? (it.schoolId === school.id && (it.sharedToSchool || it.classId === st.selectedClassId || it.guruId === sess.userId))
            : (it.classId === st.selectedClassId || (it.schoolId === school.id && it.guruId === sess.userId));
        if (!inScope) return false;
        if (st.filterMapel !== 'all' && it.mapel !== st.filterMapel) return false;
        if (st.filterLevel !== 'all' && it.level !== st.filterLevel) return false;
        if (st.filterSource !== 'all' && it.source !== st.filterSource) return false;
        const usedCnt = Array.isArray(it.usageHistory) ? it.usageHistory.length : 0;
        if (st.filterUsage === 'fresh' && usedCnt > 0) return false;
        if (st.filterUsage === 'used' && usedCnt === 0) return false;
        if (st.activeTypeTab !== 'ALL' && it.tipe !== st.activeTypeTab) return false;
        const q = (st.searchQuery || '').trim().toLowerCase();
        if (q && !`${it.pertanyaan} ${it.materi} ${it.tp} ${it.mapel}`.toLowerCase().includes(q)) return false;
        return true;
    });

    const visIds = new Set(visible.map(x => x.id));
    if (selectFlag) {
        visible.forEach(x => { if (!st.selectedIds.includes(x.id)) st.selectedIds.push(x.id); });
    } else {
        st.selectedIds = st.selectedIds.filter(id => !visIds.has(id));
    }
    if (checkboxes.length >= 0) renderHalamanBankSoal();
}

function bk78ClearSelection() {
    window._bk78State.selectedIds = [];
    renderHalamanBankSoal();
}

function bk78SwitchClass(classId) {
    window._bk78State.selectedClassId = classId;
    window._bk78State.selectedIds = [];
    renderHalamanBankSoal();
}

function bk78SwitchTypeTab(code) {
    window._bk78State.activeTypeTab = code;
    renderHalamanBankSoal();
}

function bk78SetFilter(key, val) {
    window._bk78State[key] = val;
    renderHalamanBankSoal();
    if (key === 'searchQuery') {
        const inp = document.querySelector('.bk78-search-inp');
        if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
    }
}

function bk78ToggleShareSchool(itemId) {
    const items = bk78GetAllItems();
    const it = items.find(x => x.id === itemId);
    if (!it) return;
    it.sharedToSchool = !it.sharedToSchool;
    it.updatedAt = new Date().toISOString();
    bk78SaveAllItems(items);
    if (typeof showToast === 'function') {
        showToast(it.sharedToSchool ? '🏫 Soal dibagikan ke Bank Soal Sekolah.' : '🔒 Soal dikembalikan ke Bank Pribadi.', 'info');
    }
    renderHalamanBankSoal();
}

function bk78DeleteItem(itemId) {
    if (!confirm('Hapus butir soal ini dari Gudang Bank Soal?')) return;
    const items = bk78GetAllItems().filter(x => x.id !== itemId);
    bk78SaveAllItems(items);
    window._bk78State.selectedIds = window._bk78State.selectedIds.filter(x => x !== itemId);
    renderHalamanBankSoal();
}

// INOVASI 5: BUAT SOAL KEMBAR AI (CLONE VARIATION)
async function bk78CloneTwinWithAI(itemId) {
    const st = window._bk78State;
    if (st.cloningItemId) return;
    const items = bk78GetAllItems();
    const src = items.find(x => x.id === itemId);
    if (!src) return;

    const cfg = window.PORTAL_CLOUD_CONFIG || {};
    const baseUrl = String(cfg.url || '').replace(/\/+$/, '');
    const apiKey = String(cfg.publishableKey || '').trim();
    if (!baseUrl || !apiKey) {
        if (typeof showToast === 'function') showToast('Konfigurasi Supabase belum aktif.', 'warning');
        return;
    }

    st.cloningItemId = itemId;
    renderHalamanBankSoal();

    try {
        const res = await fetch(`${baseUrl}/functions/v1/${BK78_EDGE_FUNC_NAME}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'apikey': apiKey },
            body: JSON.stringify({
                mode: 'regenerate_one',
                jenjang: 'SD',
                kelas: src.className || 'Kelas SD',
                mapel: src.mapel,
                jenis: 'Variasi Soal Kembar',
                tp: src.tp,
                materi: src.materi,
                includeSvg: Boolean(src.svgMarkup),
                existingQuestion: src.pertanyaan,
                tipe: src.tipe,
                bobot: src.bobot || 1,
                nomor: 1,
                instruksiKhusus: `Buat 1 soal kembar yang menguji indikator & level kognitif sama (${src.kognitif}/${src.level}), tetapi gunakan angka, konteks, atau cerita yang sepenuhnya baru.`
            })
        });
        const data = await res.json();
        if (!res.ok || !Array.isArray(data?.questions) || data.questions.length === 0) {
            throw new Error(data?.error || 'AI gagal membuat soal kembar.');
        }

        const rq = data.questions[0];
        const core = bk78Core();
        const sess = core?.getSession();
        const nowIso = new Date().toISOString();
        const cloneItem = {
            ...JSON.parse(JSON.stringify(src)),
            id: 'bi_twin_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
            sourceUid: '',
            guruId: sess?.userId || src.guruId,
            guruNama: sess?.nama || src.guruNama,
            stimulus: String(rq.stimulus || '').trim(),
            pertanyaan: String(rq.pertanyaan || '').trim(),
            opsi: Array.isArray(rq.opsi) ? rq.opsi : src.opsi,
            kunci: String(rq.kunci || ''),
            kunciMulti: Array.isArray(rq.kunciMulti) ? rq.kunciMulti : [],
            pembahasan: String(rq.pembahasan || '').trim(),
            svgMarkup: bk78SanitizeSvg(rq.svg_markup || ''),
            imageFileId: '',
            imageDataUrl: '',
            source: 'ai',
            usageHistory: [],
            createdAt: nowIso,
            updatedAt: nowIso
        };

        items.unshift(cloneItem);
        bk78SaveAllItems(items);
        if (typeof showToast === 'function') showToast('🧬 1 Soal Kembar baru berhasil dibuat AI & disimpan di Bank Soal!', 'success');
    } catch (err) {
        if (typeof showToast === 'function') showToast(`❌ Gagal buat soal kembar: ${err.message || err}`, 'error');
    } finally {
        st.cloningItemId = '';
        renderHalamanBankSoal();
    }
}

function bk78TutupModal() {
    const root = document.getElementById('bk78-modal-root');
    if (root) root.innerHTML = '';
}

// INOVASI 1: SMART AUTO-PICKER ("RAKIT OTOMATIS")
function bk78BukaModalAutoPicker() {
    const root = document.getElementById('bk78-modal-root');
    if (!root) return;
    const core = bk78Core();
    const sess = core?.getSession();
    const mapels = core ? core.getMapelOptions(sess) : [];

    root.innerHTML = `
        <div class="modal-backdrop" onclick="bk78TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width:520px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#ede9fe; color:#6d28d9;">SMART AUTO-PICKER</span>
                        <h3>⚡ Rakit Otomatis dari Bank Soal</h3>
                        <p>Sistem akan memilihkan soal secara acak sesuai target jumlah per jenis & prioritas soal baru (Fresh).</p>
                    </div>
                    <button type="button" class="modal-close" onclick="bk78TutupModal()">✕</button>
                </div>
                <form class="adm-modal-form" onsubmit="bk78RunAutoPicker(event)">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label>Filter Mata Pelajaran</label>
                            <select id="bk78-ap-mapel" class="form-control">
                                <option value="all">Semua Mapel di Bank Soal</option>
                                ${mapels.map(m => `<option value="${bk78Esc(m)}" ${window._bk78State.filterMapel === m ? 'selected' : ''}>${bk78Esc(m)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label>Jumlah PG</label>
                                <input type="number" id="bk78-ap-pg" class="form-control" min="0" max="50" value="10">
                            </div>
                            <div class="form-group">
                                <label>Jumlah Isian</label>
                                <input type="number" id="bk78-ap-is" class="form-control" min="0" max="30" value="5">
                            </div>
                            <div class="form-group">
                                <label>Jumlah Uraian</label>
                                <input type="number" id="bk78-ap-ur" class="form-control" min="0" max="20" value="3">
                            </div>
                        </div>
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label>Jumlah PGK / B-S</label>
                                <input type="number" id="bk78-ap-other" class="form-control" min="0" max="20" value="0">
                            </div>
                            <div class="form-group">
                                <label>Target Minimal L3 HOTS (%)</label>
                                <input type="number" id="bk78-ap-hots" class="form-control" min="0" max="100" value="30">
                            </div>
                        </div>
                        <label class="an73-toggle-label">
                            <input type="checkbox" id="bk78-ap-fresh" checked>
                            <span>🆕 Prioritaskan soal yang belum pernah dipakai sebelumnya</span>
                        </label>
                    </div>
                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="bk78TutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">⚡ Centang Otomatis Sekarang</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function bk78RunAutoPicker(event) {
    event.preventDefault();
    const core = bk78Core();
    const sess = core?.getSession();
    const { school } = core.getSchoolAndClasses(sess);
    const st = window._bk78State;

    const mapel = document.getElementById('bk78-ap-mapel')?.value || 'all';
    const want = {
        PG: parseInt(document.getElementById('bk78-ap-pg')?.value, 10) || 0,
        IS: parseInt(document.getElementById('bk78-ap-is')?.value, 10) || 0,
        UR: parseInt(document.getElementById('bk78-ap-ur')?.value, 10) || 0,
        OTHER: parseInt(document.getElementById('bk78-ap-other')?.value, 10) || 0
    };
    const hotsPct = Math.max(0, Math.min(100, Number(document.getElementById('bk78-ap-hots')?.value) || 30));
    const preferFresh = Boolean(document.getElementById('bk78-ap-fresh')?.checked);

    const pool = bk78GetAllItems().filter(it => {
        const inScope = st.filterScope === 'school'
            ? (it.schoolId === school.id && (it.sharedToSchool || it.classId === st.selectedClassId || it.guruId === sess.userId))
            : (it.classId === st.selectedClassId || (it.schoolId === school.id && it.guruId === sess.userId));
        if (!inScope) return false;
        if (mapel !== 'all' && it.mapel !== mapel) return false;
        return true;
    });

    const rng = bk78MakeRng(String(Date.now()));
    const pickFromBucket = (bucket, count) => {
        if (count <= 0 || bucket.length === 0) return [];
        const sorted = bk78ShuffleArray(bucket, rng).sort((a, b) => {
            if (preferFresh) {
                const uA = (a.usageHistory || []).length > 0 ? 1 : 0;
                const uB = (b.usageHistory || []).length > 0 ? 1 : 0;
                if (uA !== uB) return uA - uB;
            }
            return 0;
        });
        const wantHots = Math.round((count * hotsPct) / 100);
        const hotsItems = sorted.filter(x => x.level === 'L3').slice(0, wantHots);
        const hotsSet = new Set(hotsItems.map(x => x.id));
        const rest = sorted.filter(x => !hotsSet.has(x.id)).slice(0, Math.max(0, count - hotsItems.length));
        return [...hotsItems, ...rest];
    };

    const picked = [
        ...pickFromBucket(pool.filter(x => x.tipe === 'PG'), want.PG),
        ...pickFromBucket(pool.filter(x => ['PGK', 'BS', 'JD'].includes(x.tipe)), want.OTHER),
        ...pickFromBucket(pool.filter(x => x.tipe === 'IS'), want.IS),
        ...pickFromBucket(pool.filter(x => x.tipe === 'UR'), want.UR)
    ];

    st.selectedIds = picked.map(x => x.id);
    bk78TutupModal();
    if (typeof showToast === 'function') {
        showToast(
            picked.length > 0
                ? `⚡ ${picked.length} soal berhasil dicentang otomatis! Tinjau lalu klik Terbitkan Tes ke Siswa.`
                : 'Stok soal di Bank Soal belum mencukupi untuk filter mapel tersebut.',
            picked.length > 0 ? 'success' : 'warning'
        );
    }
    renderHalamanBankSoal();
}

// MODAL TAMBAH / EDIT SOAL MANUAL DI BANK SOAL
function bk78BukaModalManualItem(editId = '') {
    const root = document.getElementById('bk78-modal-root');
    const core = bk78Core();
    if (!root || !core) return;
    const sess = core.getSession();
    const mapels = core.getMapelOptions(sess);
    const cur = editId ? bk78GetAllItems().find(x => x.id === editId) : null;
    const opsi = Array.isArray(cur?.opsi) && cur.opsi.length >= 4 ? cur.opsi : ['', '', '', ''];

    root.innerHTML = `
        <div class="modal-backdrop" onclick="bk78TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width:600px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#dbeafe; color:#1d4ed8;">BANK SOAL MANUAL</span>
                        <h3>${cur ? '✏️ Edit Butir Bank Soal' : '✍️ Tambah Butir Soal Manual'}</h3>
                    </div>
                    <button type="button" class="modal-close" onclick="bk78TutupModal()">✕</button>
                </div>
                <form class="adm-modal-form" onsubmit="bk78SimpanManualItem(event, '${bk78Esc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label>Jenis Soal *</label>
                                <select id="bk78-m-tipe" class="form-control" onchange="bk78ToggleManualOpsiBox(this.value)">
                                    ${BK78_TABS.filter(t => t.code !== 'ALL').map(t => `<option value="${t.code}" ${(cur?.tipe || window._bk78State.activeTypeTab || 'PG') === t.code ? 'selected' : ''}>${t.label}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Mata Pelajaran *</label>
                                <select id="bk78-m-mapel" class="form-control">
                                    ${mapels.map(m => `<option value="${bk78Esc(m)}" ${(cur?.mapel || mapels[0]) === m ? 'selected' : ''}>${bk78Esc(m)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Bobot Skor *</label>
                                <input type="number" step="0.5" id="bk78-m-bobot" class="form-control" min="0.5" max="100" value="${cur?.bobot || 1}" required>
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label>Ranah Bloom</label>
                                <select id="bk78-m-bloom" class="form-control">
                                    ${['C1', 'C2', 'C3', 'C4', 'C5', 'C6'].map(b => `<option value="${b}" ${(cur?.kognitif || 'C2') === b ? 'selected' : ''}>${b}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Materi Pokok</label>
                                <input type="text" id="bk78-m-materi" class="form-control" value="${bk78Esc(cur?.materi || '')}" placeholder="Bab / Topik">
                            </div>
                            <div class="form-group">
                                <label>TP Ringkas</label>
                                <input type="text" id="bk78-m-tp" class="form-control" value="${bk78Esc(cur?.tp || '')}" placeholder="Tujuan Pembelajaran">
                            </div>
                        </div>

                        <div class="form-group">
                            <label>Teks Bacaan / Stimulus (Opsional)</label>
                            <textarea id="bk78-m-stim" class="form-control" rows="2">${bk78Esc(cur?.stimulus || '')}</textarea>
                        </div>

                        <div class="form-group">
                            <label>Pertanyaan *</label>
                            <textarea id="bk78-m-q" class="form-control" rows="3" required>${bk78Esc(cur?.pertanyaan || '')}</textarea>
                        </div>

                        <div id="bk78-m-opsi-wrap" style="display:${['PG', 'PGK'].includes(cur?.tipe || window._bk78State.activeTypeTab || 'PG') ? 'block' : 'none'};">
                            <div class="ks-pf-grid-2">
                                ${['A', 'B', 'C', 'D'].map((L, i) => `
                                    <div class="form-group">
                                        <label>Pilihan ${L}</label>
                                        <input type="text" id="bk78-m-op-${i}" class="form-control" value="${bk78Esc(opsi[i] || '')}">
                                    </div>
                                `).join('')}
                            </div>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label>🔑 Kunci Jawaban * (Untuk PG isi A/B/C/D; PGK isi A,C; B/S isi Benar/Salah)</label>
                            <input type="text" id="bk78-m-kunci" class="form-control" value="${bk78Esc(cur?.kunci || '')}" required>
                        </div>
                    </div>
                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="bk78TutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan ke Bank Soal</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function bk78ToggleManualOpsiBox(tipe) {
    const el = document.getElementById('bk78-m-opsi-wrap');
    if (el) el.style.display = (tipe === 'PG' || tipe === 'PGK') ? 'block' : 'none';
    const bEl = document.getElementById('bk78-m-bobot');
    if (bEl) bEl.value = String(BK78_DEFAULT_BOBOT[tipe] || 1);
}

function bk78SimpanManualItem(event, editId) {
    event.preventDefault();
    const core = bk78Core();
    const sess = core?.getSession();
    const { school, allowedClasses } = core.getSchoolAndClasses(sess);
    const classId = window._bk78State.selectedClassId;
    const cls = allowedClasses.find(c => c.id === classId) || { id: classId, namaKelas: 'Kelas' };

    const tipe = document.getElementById('bk78-m-tipe')?.value || 'PG';
    const bloom = document.getElementById('bk78-m-bloom')?.value || 'C2';
    const level = (bloom === 'C1' || bloom === 'C2') ? 'L1' : (bloom === 'C3' ? 'L2' : 'L3');
    const opsi = (tipe === 'PG' || tipe === 'PGK')
        ? [0, 1, 2, 3].map(i => (document.getElementById(`bk78-m-op-${i}`)?.value || '').trim()).filter(Boolean)
        : [];
    const kunciRaw = (document.getElementById('bk78-m-kunci')?.value || '').trim();
    const kunciMulti = tipe === 'PGK' ? kunciRaw.split(',').map(x => x.trim().toUpperCase()).filter(Boolean) : [];

    const items = bk78GetAllItems();
    const idx = editId ? items.findIndex(x => x.id === editId) : -1;
    const nowIso = new Date().toISOString();

    const record = {
        ...(idx !== -1 ? items[idx] : {}),
        id: idx !== -1 ? items[idx].id : ('bi_man_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
        schoolId: school.id,
        classId,
        className: cls.namaKelas,
        guruId: sess?.userId || '',
        guruNama: sess?.nama || 'Guru',
        mapel: document.getElementById('bk78-m-mapel')?.value || 'Umum',
        semester: '1',
        tp: (document.getElementById('bk78-m-tp')?.value || '').trim(),
        materi: (document.getElementById('bk78-m-materi')?.value || '').trim(),
        indikator: idx !== -1 ? (items[idx].indikator || '') : '',
        tipe,
        bobot: Math.max(0.5, Number(document.getElementById('bk78-m-bobot')?.value) || 1),
        kognitif: bloom,
        level,
        solo: level === 'L3' ? 'Relasional' : 'Multistruktural',
        stimulus: (document.getElementById('bk78-m-stim')?.value || '').trim(),
        pertanyaan: (document.getElementById('bk78-m-q')?.value || '').trim(),
        opsi,
        kunci: tipe === 'PGK' ? kunciMulti.join(',') : (tipe === 'PG' ? kunciRaw.toUpperCase() : kunciRaw),
        kunciMulti,
        source: idx !== -1 ? (items[idx].source || 'manual') : 'manual',
        sharedToSchool: idx !== -1 ? Boolean(items[idx].sharedToSchool) : false,
        usageHistory: idx !== -1 ? (items[idx].usageHistory || []) : [],
        createdAt: idx !== -1 ? (items[idx].createdAt || nowIso) : nowIso,
        updatedAt: nowIso
    };

    if (idx !== -1) items[idx] = record;
    else items.unshift(record);

    bk78SaveAllItems(items);
    bk78TutupModal();
    if (typeof showToast === 'function') showToast('💾 Butir soal disimpan ke Gudang Bank Soal!', 'success');
    renderHalamanBankSoal();
}

// =========================================================
// 5. PENERBITAN TES KE SISWA (CBT + ANALISIS NILAI + KISI-KISI)
//    & CETAK PAKET A / PAKET B (PUTIH HEMAT TINTA)
// =========================================================
function bk78GetSelectedItemsOrdered() {
    const allMap = new Map(bk78GetAllItems().map(it => [it.id, it]));
    const rank = { PG: 1, PGK: 2, BS: 3, JD: 4, IS: 5, UR: 6 };
    return window._bk78State.selectedIds
        .map(id => allMap.get(id))
        .filter(Boolean)
        .sort((a, b) => (rank[a.tipe] || 9) - (rank[b.tipe] || 9));
}

function bk78BukaModalTerbitkan(preJenis = '') {
    const selected = bk78GetSelectedItemsOrdered();
    if (selected.length === 0) return;
    const core = bk78Core();
    const sess = core?.getSession();
    const mapels = core.getMapelOptions(sess);
    const defaultMapel = selected[0]?.mapel || mapels[0] || 'Matematika';
    const root = document.getElementById('bk78-modal-root');
    if (!root) return;

    const maxSkor = selected.reduce((a, b) => a + (Number(b.bobot) || 1), 0);

    root.innerHTML = `
        <div class="modal-backdrop" onclick="bk78TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width:560px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#dcfce7; color:#166534;">TERBITKAN TES KE SISWA</span>
                        <h3>🚀 Pasang & Terbitkan ${selected.length} Soal Terpilih</h3>
                        <p>Otomatis aktif di akun <strong>Login Siswa</strong> + membentuk paket di <strong>Analisis Nilai (73)</strong> & <strong>Kisi-Kisi (74)</strong>.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="bk78TutupModal()">✕</button>
                </div>
                <form class="adm-modal-form" onsubmit="bk78ProsesTerbitkanTes(event)">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label>Kategori Asesmen *</label>
                                <select id="bk78-pub-jenis" class="form-control">
                                    <option value="formatif" ${preJenis === 'formatif' ? 'selected' : ''}>📝 Formatif</option>
                                    <option value="sumatif" ${preJenis === 'sumatif' ? 'selected' : ''}>📘 Sumatif Lingkup Materi</option>
                                    <option value="sas" ${preJenis === 'sas' ? 'selected' : ''}>🎓 SAS (Sumatif Akhir)</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Mata Pelajaran *</label>
                                <select id="bk78-pub-mapel" class="form-control">
                                    ${mapels.map(m => `<option value="${bk78Esc(m)}" ${m === defaultMapel ? 'selected' : ''}>${bk78Esc(m)}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="form-group">
                            <label>Judul Ujian / Tes *</label>
                            <input type="text" id="bk78-pub-judul" class="form-control" required autofocus
                                placeholder="Contoh: Sumatif Bab 3 — ${bk78Esc(defaultMapel)}">
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label>Semester</label>
                                <select id="bk78-pub-sem" class="form-control">
                                    <option value="1">Semester 1</option>
                                    <option value="2">Semester 2</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label>Durasi (Menit)</label>
                                <input type="number" id="bk78-pub-durasi" class="form-control" min="5" max="180" value="45">
                            </div>
                            <div class="form-group">
                                <label>Ambang KKTP</label>
                                <input type="number" id="bk78-pub-kktp" class="form-control" min="40" max="95" value="75">
                            </div>
                        </div>

                        <div class="ks-pf-subbox" style="margin-top:4px;">
                            <div class="ks-pf-subbox-title">🛡️ Pengaturan Anti-Contek & Pelaksanaan (Max Skor: ${maxSkor})</div>
                            <div style="display:flex; flex-direction:column; gap:7px;">
                                <label class="an73-toggle-label">
                                    <input type="checkbox" id="bk78-pub-shufq" checked>
                                    <span>🔀 Acak Urutan Soal per Siswa (tetap rapi per kelompok jenis soal)</span>
                                </label>
                                <label class="an73-toggle-label">
                                    <input type="checkbox" id="bk78-pub-shufopt" checked>
                                    <span>🔀 Acak Urutan Pilihan A–D (kunci jawaban otomatis menyesuaikan)</span>
                                </label>
                                <label class="an73-toggle-label">
                                    <input type="checkbox" id="bk78-pub-showscore" checked>
                                    <span>📊 Tampilkan skor langsung ke siswa setelah selesai mengerjakan</span>
                                </label>
                            </div>
                        </div>
                    </div>
                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="bk78TutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">🚀 Terbitkan Sekarang ke Siswa</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function bk78ProsesTerbitkanTes(event) {
    event.preventDefault();
    const core = bk78Core();
    const sess = core?.getSession();
    const { school, allowedClasses } = core.getSchoolAndClasses(sess);
    const classId = window._bk78State.selectedClassId;
    const cls = allowedClasses.find(c => c.id === classId) || { id: classId, namaKelas: 'Kelas' };

    const selected = bk78GetSelectedItemsOrdered();
    if (selected.length === 0) return;

    const jenis = document.getElementById('bk78-pub-jenis')?.value || 'formatif';
    const mapel = document.getElementById('bk78-pub-mapel')?.value || selected[0].mapel || 'Umum';
    const judul = (document.getElementById('bk78-pub-judul')?.value || '').trim();
    const semester = document.getElementById('bk78-pub-sem')?.value || '1';
    const durasiMenit = Math.max(5, Math.min(180, parseInt(document.getElementById('bk78-pub-durasi')?.value, 10) || 45));
    const kktpAmbang = Math.max(40, Math.min(95, Number(document.getElementById('bk78-pub-kktp')?.value) || 75));
    const shuffleQuestions = Boolean(document.getElementById('bk78-pub-shufq')?.checked);
    const shuffleOptions = Boolean(document.getElementById('bk78-pub-shufopt')?.checked);
    const showScoreToStudent = Boolean(document.getElementById('bk78-pub-showscore')?.checked);

    const nowIso = new Date().toISOString();
    const today = core.todayStr();
    const paketId = 'asmpkt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
    const testId = 'cbt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);

    // 1. Buat Paket di Analisis Nilai (Tahap 73) & Kisi-Kisi (Tahap 74)
    const blocks = [];
    const mappedQuestions = [];
    const mappedKisi = [];
    const testQuestions = [];

    selected.forEach((it, idx) => {
        const no = idx + 1;
        const bobot = Number(it.bobot) || BK78_DEFAULT_BOBOT[it.tipe] || 1;
        const qId = `q_${no}_${String(it.tipe || 'pg').toLowerCase()}`;

        const last = blocks[blocks.length - 1];
        if (last && last.tipe === it.tipe && Number(last.bobot) === bobot) last.jumlah += 1;
        else blocks.push({ tipe: it.tipe, jumlah: 1, bobot });

        mappedQuestions.push({
            id: qId,
            bankItemId: it.id,
            no,
            tipe: it.tipe,
            bobot,
            customBobot: true,
            tp: it.tp || '',
            level: it.level || 'L1',
            kognitif: it.kognitif || 'C2',
            solo: it.solo || 'Multistruktural'
        });

        mappedKisi.push({
            id: `ks_${no}_${Date.now().toString(36).slice(-3)}`,
            noSoal: no,
            questionId: qId,
            tp: it.tp || '-',
            materi: it.materi || '',
            indikator: it.indikator || '',
            tipe: it.tipe,
            kognitif: it.kognitif || 'C2',
            level: it.level || 'L1',
            solo: it.solo || 'Multistruktural',
            bobot
        });

        testQuestions.push({
            ...JSON.parse(JSON.stringify(it)),
            paketQuestionId: qId,
            nomor: no,
            bobot
        });
    });

    const pakets = core.getClassPackages(classId);
    pakets.unshift({
        id: paketId,
        schoolId: school.id,
        classId,
        className: cls.namaKelas,
        guruId: sess?.userId || '',
        guruNama: sess?.nama || 'Guru',
        jenis,
        mapel,
        judul,
        semester,
        tanggal: today,
        kktpAmbang,
        tpText: selected[0]?.tp || '',
        blocks,
        questions: mappedQuestions,
        scores: {},
        kktpConfig: null,
        kisiKisi: mappedKisi,
        tataTertib: null,
        remedial: {},
        pengayaan: {},
        linkedCbtTestId: testId,
        syncedAt: '',
        updatedAt: nowIso
    });
    core.saveClassPackages(classId, pakets);

    // 2. Simpan Tes Daring Siswa (CBT) yang Aktif di Cloud
    const tests = bk78GetAllTests();
    tests.unshift({
        id: testId,
        paketId,
        schoolId: school.id,
        schoolName: school.nama,
        classId,
        className: cls.namaKelas,
        guruId: sess?.userId || '',
        guruNama: sess?.nama || 'Guru',
        jenis,
        mapel,
        judul,
        semester,
        tanggal: today,
        durasiMenit,
        kktpAmbang,
        shuffleQuestions,
        shuffleOptions,
        showScoreToStudent,
        active: true,
        questions: testQuestions,
        submissions: {},
        createdAt: nowIso,
        updatedAt: nowIso
    });
    bk78SaveAllTests(tests);

    // 3. Catat Riwayat Pakai pada setiap butir di Bank Soal
    const selectedSet = new Set(selected.map(x => x.id));
    const allItems = bk78GetAllItems();
    allItems.forEach(it => {
        if (!selectedSet.has(it.id)) return;
        if (!Array.isArray(it.usageHistory)) it.usageHistory = [];
        it.usageHistory.unshift({ judul, jenis, tanggal: today, testId, paketId });
        it.updatedAt = nowIso;
    });
    bk78SaveAllItems(allItems);

    window._bk78State.selectedIds = [];
    bk78TutupModal();
    if (typeof showToast === 'function') {
        showToast(`🚀 Tes "${judul}" (${selected.length} soal) AKTIF di akun Siswa & tersinkron ke Analisis Nilai!`, 'success');
    }
    bk78BukaModalTesAktif(testId);
}

// MODAL MANAJEMEN TES SISWA AKTIF (BUKA/TUTUP, SALIN LINK, LIHAT HASIL)
function bk78BukaModalTesAktif(highlightId = '') {
    const root = document.getElementById('bk78-modal-root');
    if (!root) return;
    const classId = window._bk78State.selectedClassId;
    const tests = bk78GetAllTests().filter(t => t.classId === classId);
    const core = bk78Core();
    const baseHref = window.location.origin + window.location.pathname;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="bk78TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width:680px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#dbeafe; color:#1d4ed8;">TES DARING SISWA (CBT)</span>
                        <h3>🖥️ Daftar Tes Diterbitkan dari Bank Soal (${tests.length})</h3>
                        <p>Tes berstatus <strong>Aktif</strong> otomatis tampil saat siswa masuk lewat <strong>Login Siswa</strong>, atau bagikan tautan langsungnya.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="bk78TutupModal()">✕</button>
                </div>
                <div class="adm-modal-scroll" style="display:flex; flex-direction:column; gap:10px;">
                    ${tests.length === 0 ? `
                        <div class="ks-pf-empty-box" style="padding:24px;">
                            Belum ada tes yang diterbitkan dari Bank Soal. Centang beberapa soal lalu klik <strong>🚀 Pasang & Terbitkan Tes ke Siswa</strong>.
                        </div>
                    ` : tests.map(t => {
                        const subCount = Object.keys(t.submissions || {}).length;
                        const jm = core?.JENIS_ASESMEN?.[t.jenis] || { label: t.jenis, cls: 'an73-badge-fmt', ico: '📝' };
                        const shareUrl = `${baseHref}#/siswa/tes-bank/${encodeURIComponent(t.id)}`;
                        return `
                            <div class="bk78-test-row ${t.id === highlightId ? 'is-new' : ''}">
                                <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; align-items:center;">
                                    <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
                                        <span class="an73-badge ${jm.cls}">${jm.ico} ${jm.label}</span>
                                        <strong>${bk78Esc(t.judul)}</strong>
                                    </div>
                                    <span class="${t.active ? 'ks-active-pill' : 'ks-group-chip'}">${t.active ? '🟢 Aktif' : '⏸️ Ditutup'}</span>
                                </div>
                                <div class="siswa-cell-sub" style="margin:4px 0 8px;">
                                    ${bk78Esc(t.mapel)} • ${(t.questions || []).length} soal • ${t.durasiMenit} menit •
                                    <strong>${subCount} siswa sudah mengumpulkan</strong>
                                    ${t.shuffleQuestions ? ' • 🔀 Acak Soal' : ''}${t.shuffleOptions ? ' • 🔀 Acak Opsi' : ''}
                                </div>
                                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                    <button type="button" class="btn-sm btn-soft-primary" onclick="bk78CopyTestLink('${bk78Esc(shareUrl)}')">
                                        🔗 Salin Link Tes Siswa
                                    </button>
                                    <button type="button" class="btn-sm btn-soft-success"
                                        onclick="bk78TutupModal(); navigateTo('/guru/analisis-nilai/${encodeURIComponent(t.paketId)}')">
                                        📊 Lihat Skor di Analisis Nilai
                                    </button>
                                    <button type="button" class="btn-sm btn-soft-neutral" onclick="bk78ToggleTestActive('${bk78Esc(t.id)}')">
                                        ${t.active ? '⏸️ Tutup Tes' : '▶️ Buka Tes'}
                                    </button>
                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Tes"
                                        onclick="bk78DeleteTest('${bk78Esc(t.id)}')">🗑️</button>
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
}

function bk78CopyTestLink(url) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => {
            if (typeof showToast === 'function') showToast('🔗 Tautan tes siswa disalin! Bisa langsung dibagikan ke WA grup kelas.', 'success');
        }).catch(() => prompt('Salin tautan tes siswa berikut:', url));
    } else {
        prompt('Salin tautan tes siswa berikut:', url);
    }
}

function bk78ToggleTestActive(testId) {
    const tests = bk78GetAllTests();
    const t = tests.find(x => x.id === testId);
    if (!t) return;
    t.active = !t.active;
    t.updatedAt = new Date().toISOString();
    bk78SaveAllTests(tests);
    bk78BukaModalTesAktif(testId);
}

function bk78DeleteTest(testId) {
    if (!confirm('Hapus tes daring ini? (Nilai yang sudah masuk di Analisis Nilai tetap aman).')) return;
    bk78SaveAllTests(bk78GetAllTests().filter(x => x.id !== testId));
    bk78BukaModalTesAktif();
}

// INOVASI 4: CETAK PAKET A & PAKET B + KUNCI A/B (PUTIH HEMAT TINTA, TANPA KOP SURAT)
async function bk78PrintPaketAB() {
    const selected = bk78GetSelectedItemsOrdered();
    if (selected.length === 0) return;
    const core = bk78Core();
    const sess = core?.getSession();
    const { school, allowedClasses } = core.getSchoolAndClasses(sess);
    const cls = allowedClasses.find(c => c.id === window._bk78State.selectedClassId) || { namaKelas: 'Kelas' };
    const judul = prompt('Judul naskah cetak Paket A & Paket B:', `Asesmen ${selected[0]?.mapel || ''}`) || 'Naskah Asesmen';

    const imgMap = new Map();
    for (const it of selected) {
        if (it.imageFileId || it.imageDataUrl) {
            const u = await bk78ResolveImgUrl(it);
            if (u) imgMap.set(it.id, u);
        }
    }

    const paketA = bk78BuildShuffledVariant(selected, { shuffleQuestions: false, shuffleOptions: false, seed: 'A' });
    const paketB = bk78BuildShuffledVariant(selected, { shuffleQuestions: true, shuffleOptions: true, seed: 'B_' + selected.length });

    const renderPaketHTML = (kode, list) => `
        <div class="an74-print-doc">
            <h2>NASKAH SOAL — PAKET ${kode}</h2>
            <p class="an74-print-meta">
                <strong>${bk78Esc(school.nama)}</strong> • ${bk78Esc(cls.namaKelas)} •
                <strong>${bk78Esc(judul)}</strong> (${list.length} Soal)<br>
                Nama Siswa: _______________________________ • Tanggal: _________________ • Kode: <strong>PAKET ${kode}</strong>
            </p>
            <div class="pdf76-print-q-list">
                ${list.map(q => {
                    const imgSrc = imgMap.get(q.id) || '';
                    const visual = imgSrc
                        ? `<div class="pdf76-print-img"><img src="${imgSrc}" alt="Gambar ${q.displayNo}"></div>`
                        : (q.svgMarkup ? `<div class="pdf76-print-img ai77-print-svg">${bk78SanitizeSvg(q.svgMarkup)}</div>` : '');
                    return `
                        <div class="pdf76-print-q-item">
                            ${q.stimulus ? `<div class="pdf76-print-stim">${bk78Esc(q.stimulus)}</div>` : ''}
                            ${visual}
                            <div class="pdf76-print-q-text"><strong>${q.displayNo}.</strong> ${bk78Esc(q.pertanyaan)}</div>
                            ${(q.tipe === 'PG' || q.tipe === 'PGK') && Array.isArray(q.opsi) ? `
                                <div class="pdf76-print-opsi">
                                    ${q.opsi.map((op, i) => `<div><strong>${BK78_LETTERS[i] || i + 1}.</strong> ${bk78Esc(op)}</div>`).join('')}
                                </div>
                            ` : (q.tipe === 'BS' ? `
                                <div class="pdf76-print-opsi"><div>( &nbsp; ) Benar &nbsp;&nbsp;&nbsp;&nbsp; ( &nbsp; ) Salah</div></div>
                            ` : `
                                <div class="pdf76-print-lines">Jawaban: ____________________________________________________________________</div>
                            `)}
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;

    const renderKeyTable = (kode, list) => `
        <h3>Kunci Jawaban — Paket ${kode}</h3>
        <table class="data-table" style="margin-bottom:14px;">
            <thead>
                <tr><th style="width:42px;" class="col-center">No</th><th style="width:58px;" class="col-center">Tipe</th><th>Kunci Jawaban</th><th style="width:52px;" class="col-center">Bobot</th></tr>
            </thead>
            <tbody>
                ${list.map(q => `
                    <tr>
                        <td class="col-center"><strong>${q.displayNo}</strong></td>
                        <td class="col-center">${bk78Esc(q.tipe)}</td>
                        <td><strong>${bk78Esc(q.tipe === 'PGK' ? (q.kunciMulti || []).join(', ') : (q.kunci || '-'))}</strong></td>
                        <td class="col-center">${q.bobot || 1}</td>
                    </tr>
                `).join('')}
            </tbody>
        </table>
    `;

    const fullHtml = `
        ${renderPaketHTML('A', paketA)}
        <div class="re75-page-break"></div>
        ${renderPaketHTML('B', paketB)}
        <div class="re75-page-break"></div>
        <div class="an74-print-doc">
            <h2>KUNCI JAWABAN PAKET A & PAKET B</h2>
            <p class="an74-print-meta"><strong>${bk78Esc(school.nama)}</strong> • ${bk78Esc(cls.namaKelas)} • ${bk78Esc(judul)}</p>
            ${renderKeyTable('A', paketA)}
            ${renderKeyTable('B', paketB)}
        </div>
    `;

    if (typeof window.an74RunIsolatedPrint === 'function') window.an74RunIsolatedPrint(fullHtml);
    else window.print();
}

// =========================================================
// 6. RUANG UJIAN SISWA (CBT) + AUTO-KOREKSI KE ANALISIS NILAI (73)
// =========================================================
function bk78GetStudentSessionSafe() {
    try {
        const raw = localStorage.getItem('edusmart_session') || localStorage.getItem('session');
        const s = raw ? JSON.parse(raw) : null;
        if (s && String(s.role || '').toLowerCase() === 'siswa') return s;
    } catch (e) {}
    return null;
}

function renderHalamanTesSiswaBank(testId) {
    const appEl = document.getElementById('app');
    const core = bk78Core();
    if (!appEl || !core) return false;

    const cleanId = decodeURIComponent(String(testId || ''));
    const tests = bk78GetAllTests();
    const test = tests.find(t => t.id === cleanId);

    if (!test) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <div class="ks-setor-wrap" style="max-width:520px;">
                    <section class="ks-placeholder-card" style="text-align:center; padding:36px 22px;">
                        <div style="font-size:2.4rem; margin-bottom:8px;">📝</div>
                        <h2>Tes Tidak Ditemukan</h2>
                        <p style="color:#64748b; margin-bottom:16px;">Tautan ujian tidak valid atau sudah dihapus oleh guru.</p>
                        <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/'">← Kembali</button>
                    </section>
                </div>
            </div>
        `;
        return true;
    }

    const students = core.getStudentsForClass(test.classId);
    const stuSess = bk78GetStudentSessionSafe();
    const st = window._bk78State;

    // Jika sesi CBT belum dibuat untuk tes ini -> cek identitas siswa
    if (!st.cbtSession || st.cbtSession.testId !== test.id) {
        let matchedStudent = null;
        if (stuSess) {
            const sName = String(stuSess.nama || stuSess.name || '').toLowerCase().trim();
            matchedStudent = students.find(sw =>
                sw.id === String(stuSess.siswaId || stuSess.userId || stuSess.id || '') ||
                sw.nama.toLowerCase().trim() === sName
            ) || { id: String(stuSess.siswaId || stuSess.userId || 'sw_login'), nama: stuSess.nama || 'Siswa' };
        }

        if (!test.active) {
            appEl.innerHTML = `
                <div class="ks-setor-shell">
                    <div class="ks-setor-wrap" style="max-width:520px;">
                        <section class="ks-placeholder-card" style="text-align:center; padding:36px 22px;">
                            <div style="font-size:2.4rem; margin-bottom:8px;">⏸️</div>
                            <h2>Ujian Sedang Ditutup</h2>
                            <p style="color:#64748b; margin-bottom:16px;"><strong>${bk78Esc(test.judul)}</strong> saat ini sedang ditutup oleh guru.</p>
                            <button type="button" class="ks-btn-primary" onclick="window.history.back()">← Kembali</button>
                        </section>
                    </div>
                </div>
            `;
            return true;
        }

        // Layar Persiapan / Pilih Nama (jika dibuka langsung lewat tautan WA tanpa Login Siswa)
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <div class="ks-setor-wrap" style="max-width:540px; padding-top:28px;">
                    <section class="ks-pf-card" style="padding:24px;">
                        <div style="text-align:center; margin-bottom:16px;">
                            <span class="an73-badge an73-badge-sum" style="margin-bottom:6px;">${bk78Esc((test.jenis || 'formatif').toUpperCase())} • ${bk78Esc(test.mapel)}</span>
                            <h2 style="margin:6px 0 4px;">${bk78Esc(test.judul)}</h2>
                            <p style="color:#64748b; font-size:0.86rem; margin:0;">
                                ${bk78Esc(test.schoolName)} • ${bk78Esc(test.className)} • ${(test.questions || []).length} Soal • ${test.durasiMenit} Menit
                            </p>
                        </div>

                        <form onsubmit="bk78StartStudentCbt(event, '${bk78Esc(test.id)}')">
                            ${matchedStudent ? `
                                <div class="ks-kur44-clean-banner" style="margin-bottom:14px;">
                                    👤 Masuk sebagai: <strong>${bk78Esc(matchedStudent.nama)}</strong>
                                </div>
                                <input type="hidden" id="bk78-cbt-sid" value="${bk78Esc(matchedStudent.id)}">
                                <input type="hidden" id="bk78-cbt-sname" value="${bk78Esc(matchedStudent.nama)}">
                            ` : `
                                <div class="form-group">
                                    <label for="bk78-cbt-sid">Pilih Nama Lengkap Anda *</label>
                                    <select id="bk78-cbt-sid" class="form-control" required>
                                        <option value="">-- Pilih Nama Siswa ${bk78Esc(test.className)} --</option>
                                        ${students.map(sw => `<option value="${bk78Esc(sw.id)}">${bk78Esc(sw.nama)}</option>`).join('')}
                                    </select>
                                </div>
                            `}
                            <button type="submit" class="ks-btn-primary" style="width:100%; padding:11px;">
                                ▶️ Mulai Mengerjakan Soal
                            </button>
                        </form>
                    </section>
                </div>
            </div>
        `;
        return true;
    }

    const cbt = st.cbtSession;
    // Jika sudah selesai mengerjakan -> tampilkan layar hasil
    if (cbt.finished) {
        const res = cbt.result || {};
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <div class="ks-setor-wrap" style="max-width:560px; padding-top:28px;">
                    <section class="ks-pf-card" style="text-align:center; padding:30px 24px;">
                        <div style="font-size:2.8rem; margin-bottom:8px;">🎉</div>
                        <h2 style="margin:0 0 6px;">Jawaban Berhasil Dikumpulkan!</h2>
                        <p style="color:#475569; margin:0 0 16px;">
                            <strong>${bk78Esc(cbt.studentName)}</strong> • ${bk78Esc(test.judul)} (${bk78Esc(test.mapel)})
                        </p>
                        ${test.showScoreToStudent ? `
                            <div class="an73-stats-bar" style="grid-template-columns:repeat(2, 1fr); margin-bottom:16px;">
                                <div class="an73-stat-tile is-ok">
                                    <span>Skor Objektif Sementara</span>
                                    <strong>${res.totalSkor} / ${res.maxSkor}</strong>
                                    <small>${res.hasUraian ? 'Uraian akan dinilai guru' : 'Koreksi otomatis selesai'}</small>
                                </div>
                                <div class="an73-stat-tile">
                                    <span>Nilai Sementara</span>
                                    <strong>${res.nilai}</strong>
                                    <small>Tersinkron ke Analisis Guru</small>
                                </div>
                            </div>
                        ` : `
                            <div class="ks-kur44-clean-banner" style="margin-bottom:16px;">
                                ✓ Jawaban Anda sudah tersimpan aman di sistem guru.
                            </div>
                        `}
                        <button type="button" class="ks-btn-primary" onclick="window._bk78State.cbtSession=null; window.location.hash='#/siswa/dashboard'">
                            ← Kembali ke Portal Siswa
                        </button>
                    </section>
                </div>
            </div>
        `;
        return true;
    }

    // Tampilan Pengerjaan Soal CBT
    const answeredCnt = cbt.variantQuestions.filter(q => {
        const a = cbt.answers[q.id];
        return Array.isArray(a) ? a.length > 0 : String(a ?? '').trim().length > 0;
    }).length;

    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar">
                <div class="ks-setor-topbar-inner" style="max-width:920px;">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge" style="background:#2563eb;">📝</span>
                        <div>
                            <strong>${bk78Esc(test.judul)}</strong>
                            <span>${bk78Esc(cbt.studentName)} • ${bk78Esc(test.mapel)}</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:8px; align-items:center;">
                        <span class="ks-active-pill" id="bk78-cbt-prog">Terjawab: ${answeredCnt}/${cbt.variantQuestions.length}</span>
                    </div>
                </div>
            </header>

            <main class="ks-setor-wrap" style="max-width:920px; padding-bottom:40px;">
                <div class="pdf76-q-list">
                    ${cbt.variantQuestions.map(q => {
                        const ans = cbt.answers[q.id];
                        return `
                            <article class="pdf76-q-card">
                                <div class="pdf76-q-head" style="margin-bottom:8px;">
                                    <span class="pdf76-q-num">Soal ${q.displayNo}</span>
                                    <span class="ks-group-chip">${bk78Esc(q.tipe)} • Bobot ${q.bobot || 1}</span>
                                </div>
                                ${q.stimulus ? `<div class="bk78-stim-preview">${bk78Esc(q.stimulus)}</div>` : ''}
                                ${(q.imageFileId || q.imageDataUrl) ? `<div class="pdf76-img-slot"><img id="bk78-cbtimg-${bk78Esc(q.id)}" src="" alt="Gambar"></div>` : ''}
                                ${q.svgMarkup ? `<div class="pdf76-img-slot ai77-svg-slot"><div class="ai77-svg-inner">${bk78SanitizeSvg(q.svgMarkup)}</div></div>` : ''}
                                <p style="font-size:0.96rem; font-weight:600; color:#0f172a; margin:8px 0 12px; line-height:1.5;">
                                    ${bk78Esc(q.pertanyaan)}
                                </p>

                                ${q.tipe === 'PG' ? `
                                    <div style="display:flex; flex-direction:column; gap:7px;">
                                        ${(q.opsi || []).map((op, i) => {
                                            const L = BK78_LETTERS[i] || String(i + 1);
                                            const sel = ans === L;
                                            return `
                                                <button type="button" class="bk78-cbt-opt ${sel ? 'is-selected' : ''}"
                                                    onclick="bk78SetCbtAnswer('${bk78Esc(q.id)}', '${L}', 'PG')">
                                                    <span class="bk78-cbt-letter">${L}</span>
                                                    <span>${bk78Esc(op)}</span>
                                                </button>
                                            `;
                                        }).join('')}
                                    </div>
                                ` : (q.tipe === 'PGK' ? `
                                    <div style="display:flex; flex-direction:column; gap:7px;">
                                        <small style="color:#64748b;">(Boleh memilih lebih dari satu jawaban)</small>
                                        ${(q.opsi || []).map((op, i) => {
                                            const L = BK78_LETTERS[i] || String(i + 1);
                                            const sel = Array.isArray(ans) && ans.includes(L);
                                            return `
                                                <button type="button" class="bk78-cbt-opt ${sel ? 'is-selected' : ''}"
                                                    onclick="bk78SetCbtAnswer('${bk78Esc(q.id)}', '${L}', 'PGK')">
                                                    <span class="bk78-cbt-letter">${sel ? '✓' : L}</span>
                                                    <span>${bk78Esc(op)}</span>
                                                </button>
                                            `;
                                        }).join('')}
                                    </div>
                                ` : (q.tipe === 'BS' ? `
                                    <div style="display:flex; gap:10px;">
                                        <button type="button" class="pdf76-bs-btn ${ans === 'Benar' ? 'is-selected' : ''}"
                                            onclick="bk78SetCbtAnswer('${bk78Esc(q.id)}', 'Benar', 'BS')">✓ Benar</button>
                                        <button type="button" class="pdf76-bs-btn ${ans === 'Salah' ? 'is-selected' : ''}"
                                            onclick="bk78SetCbtAnswer('${bk78Esc(q.id)}', 'Salah', 'BS')">✕ Salah</button>
                                    </div>
                                ` : `
                                    <textarea class="form-control" rows="${q.tipe === 'UR' ? 3 : 1}"
                                        placeholder="Tulis jawaban Anda di sini..."
                                        oninput="bk78SetCbtAnswer('${bk78Esc(q.id)}', this.value, 'TEXT')">${bk78Esc(ans || '')}</textarea>
                                `))}
                            </article>
                        `;
                    }).join('')}
                </div>

                <div style="margin-top:18px; text-align:center;">
                    <button type="button" class="ks-btn-primary" style="padding:12px 28px; font-size:0.95rem;"
                        onclick="bk78SubmitStudentCbt('${bk78Esc(test.id)}')">
                        ✅ Kumpulkan Jawaban Sekarang
                    </button>
                </div>
            </main>
        </div>
    `;

    // Muat gambar soal CBT dari EduFileVault
    cbt.variantQuestions.forEach(async (q) => {
        if (!q.imageFileId && !q.imageDataUrl) return;
        const el = document.getElementById(`bk78-cbtimg-${q.id}`);
        if (!el) return;
        const u = await bk78ResolveImgUrl(q);
        if (u) el.src = u;
    });

    return true;
}

function bk78StartStudentCbt(event, testId) {
    event.preventDefault();
    const core = bk78Core();
    const test = bk78GetAllTests().find(t => t.id === testId);
    if (!test) return;

    const sid = document.getElementById('bk78-cbt-sid')?.value || '';
    if (!sid) return;
    const students = core.getStudentsForClass(test.classId);
    const sw = students.find(x => x.id === sid);
    const sname = document.getElementById('bk78-cbt-sname')?.value || sw?.nama || 'Siswa';

    const variantQuestions = bk78BuildShuffledVariant(test.questions || [], {
        shuffleQuestions: Boolean(test.shuffleQuestions),
        shuffleOptions: Boolean(test.shuffleOptions),
        seed: `${test.id}_${sid}`
    });

    window._bk78State.cbtSession = {
        testId: test.id,
        studentId: sid,
        studentName: sname,
        variantQuestions,
        answers: {},
        startedAt: new Date().toISOString(),
        finished: false,
        result: null
    };
    renderHalamanTesSiswaBank(testId);
}

function bk78SetCbtAnswer(qId, val, mode) {
    const cbt = window._bk78State.cbtSession;
    if (!cbt) return;
    if (mode === 'PGK') {
        const cur = Array.isArray(cbt.answers[qId]) ? [...cbt.answers[qId]] : [];
        const next = cur.includes(val) ? cur.filter(x => x !== val) : [...cur, val].sort();
        cbt.answers[qId] = next;
        renderHalamanTesSiswaBank(cbt.testId);
    } else if (mode === 'TEXT') {
        cbt.answers[qId] = val;
        const prog = document.getElementById('bk78-cbt-prog');
        if (prog) {
            const cnt = cbt.variantQuestions.filter(q => {
                const a = cbt.answers[q.id];
                return Array.isArray(a) ? a.length > 0 : String(a ?? '').trim().length > 0;
            }).length;
            prog.textContent = `Terjawab: ${cnt}/${cbt.variantQuestions.length}`;
        }
    } else {
        cbt.answers[qId] = val;
        renderHalamanTesSiswaBank(cbt.testId);
    }
}

function bk78SubmitStudentCbt(testId) {
    const cbt = window._bk78State.cbtSession;
    if (!cbt || !confirm('Yakin ingin mengumpulkan semua jawaban sekarang?')) return;

    const tests = bk78GetAllTests();
    const tIdx = tests.findIndex(t => t.id === testId);
    if (tIdx === -1) return;
    const test = tests[tIdx];

    let totalSkor = 0;
    let maxSkor = 0;
    let hasUraian = false;
    const perPaketQScore = {};

    cbt.variantQuestions.forEach(q => {
        const bobot = Number(q.bobot) || 1;
        maxSkor += bobot;
        const ans = cbt.answers[q.id];
        let earned = 0;

        if (q.tipe === 'PG') {
            earned = String(ans || '').toUpperCase() === String(q.kunci || '').toUpperCase() ? bobot : 0;
        } else if (q.tipe === 'PGK') {
            const ansArr = Array.isArray(ans) ? [...ans].sort() : [];
            const keyArr = Array.isArray(q.kunciMulti) ? [...q.kunciMulti].sort() : String(q.kunci || '').split(',').map(x => x.trim().toUpperCase()).filter(Boolean).sort();
            earned = (ansArr.length > 0 && ansArr.join(',') === keyArr.join(',')) ? bobot : 0;
        } else if (q.tipe === 'BS') {
            earned = String(ans || '').toLowerCase() === String(q.kunci || '').toLowerCase() ? bobot : 0;
        } else if (q.tipe === 'IS') {
            const aClean = String(ans || '').trim().toLowerCase();
            const kClean = String(q.kunci || '').trim().toLowerCase();
            earned = (aClean && kClean && aClean === kClean) ? bobot : 0;
        } else {
            hasUraian = true;
            earned = 0; // Guru menilai skor uraian langsung di Meja Analisis Nilai Tahap 73
        }

        totalSkor += earned;
        if (q.paketQuestionId) {
            perPaketQScore[q.paketQuestionId] = earned;
        }
    });

    const nilai = maxSkor > 0 ? Math.round((totalSkor * 100) / maxSkor) : 0;
    const nowIso = new Date().toISOString();

    if (!test.submissions) test.submissions = {};
    test.submissions[cbt.studentId] = {
        studentId: cbt.studentId,
        studentName: cbt.studentName,
        answers: cbt.answers,
        totalSkor,
        maxSkor,
        nilai,
        submittedAt: nowIso
    };
    test.updatedAt = nowIso;
    bk78SaveAllTests(tests);

    // SINKRON OTOMATIS SKOR PER NOMOR KE MEJA ANALISIS NILAI (TAHAP 73)
    const core = bk78Core();
    if (core && test.paketId) {
        const pakets = core.getClassPackages(test.classId);
        const pIdx = pakets.findIndex(p => p.id === test.paketId);
        if (pIdx !== -1) {
            if (!pakets[pIdx].scores) pakets[pIdx].scores = {};
            pakets[pIdx].scores[cbt.studentId] = {
                ...(pakets[pIdx].scores[cbt.studentId] || {}),
                ...perPaketQScore
            };
            pakets[pIdx].updatedAt = nowIso;
            core.saveClassPackages(test.classId, pakets);
        }
    }

    cbt.finished = true;
    cbt.result = { totalSkor, maxSkor, nilai, hasUraian };
    renderHalamanTesSiswaBank(testId);
}

// WIDGET OTOMATIS DI PORTAL SISWA (MENAMPILKAN TES AKTIF DARI BANK SOAL)
function bk78InjectStudentActiveTestsWidget() {
    try {
        const path = (window.location.hash.replace(/^#/, '').split('?')[0] || '/').toLowerCase();
        if (!path.startsWith('/siswa') || path.startsWith('/siswa/tes-bank')) return;
        const stuSess = bk78GetStudentSessionSafe();
        if (!stuSess) return;

        const activeTests = bk78GetAllTests().filter(t => t.active && (!stuSess.classId || t.classId === stuSess.classId));
        if (activeTests.length === 0) return;

        const target = document.querySelector('#app main') || document.querySelector('#app .container') || document.getElementById('app');
        if (!target || document.getElementById('siswa-bk78-tests-widget')) return;

        const box = document.createElement('section');
        box.id = 'siswa-bk78-tests-widget';
        box.className = 'ks-pf-card';
        box.style.cssText = 'max-width:1100px; margin:14px auto 16px; border:1.5px solid #93c5fd; background:linear-gradient(135deg,#eff6ff 0%,#ffffff 100%);';
        box.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:10px; flex-wrap:wrap;">
                <strong>📝 Ujian / Asesmen Aktif untuk Kelas Anda (${activeTests.length})</strong>
                <span class="ks-active-pill">Siap Dikerjakan</span>
            </div>
            <div style="display:grid; grid-template-columns:repeat(auto-fill, minmax(260px, 1fr)); gap:10px;">
                ${activeTests.map(t => {
                    const sid = String(stuSess.siswaId || stuSess.userId || stuSess.id || '');
                    const done = Boolean(t.submissions && t.submissions[sid]);
                    return `
                        <div style="padding:12px; border-radius:11px; background:#ffffff; border:1px solid #cbd5e1; display:flex; flex-direction:column; gap:6px;">
                            <span class="an73-badge an73-badge-fmt" style="align-self:flex-start;">${bk78Esc((t.jenis || 'tes').toUpperCase())} • ${bk78Esc(t.mapel)}</span>
                            <strong style="font-size:0.9rem; color:#0f172a;">${bk78Esc(t.judul)}</strong>
                            <small style="color:#64748b;">${(t.questions || []).length} Soal • ${t.durasiMenit} Menit</small>
                            <button type="button" class="${done ? 'btn-sm btn-soft-success' : 'ks-btn-primary'}" style="margin-top:4px; width:100%;"
                                onclick="window.location.hash='#/siswa/tes-bank/${encodeURIComponent(t.id)}'">
                                ${done ? '✓ Sudah Dikerjakan (Lihat / Ulang)' : '▶️ Kerjakan Sekarang'}
                            </button>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
        const topHeader = target.id === 'app' ? target.querySelector(':scope > header, :scope > .navbar, :scope > .topbar') : null;
        if (topHeader) topHeader.insertAdjacentElement('afterend', box);
        else target.prepend(box);
    } catch (e) {}
}

// =========================================================
// 7. TOMBOL PINTAS "RAKIT DARI BANK SOAL" & ROUTER
// =========================================================
function bk78InjectBankShortcutButtons() {
    try {
        const path = (window.location.hash.replace(/^#/, '').split('?')[0] || '/').toLowerCase();
        if (path.startsWith('/guru/bank-soal')) return;

        if (path.startsWith('/siswa')) {
            bk78InjectStudentActiveTestsWidget();
            return;
        }

        const preJenis = path.includes('sas') ? 'sas' : (path.includes('sumatif') ? 'sumatif' : (path.includes('formatif') ? 'formatif' : ''));
        const targetRoute = preJenis ? `/guru/bank-soal/${preJenis}` : '/guru/bank-soal';

        // 1. Pasang tombol di Pita Tahap 73 atau Pita Asesmen Tahap 77 (termasuk halaman Buat Soal Manual!)
        const strip = document.getElementById('guru-an73-shortcut-strip') || document.getElementById('guru-ai77-asesmen-bar');
        if (strip && !strip.querySelector('#btn-bk78-jump')) {
            const rightBox = strip.querySelector('.guru-att-right');
            if (rightBox) {
                const btn = document.createElement('button');
                btn.id = 'btn-bk78-jump';
                btn.type = 'button';
                btn.className = 'btn-sm btn-soft-primary';
                btn.style.cssText = 'padding:7px 12px; font-size:0.8rem; background:#e0f2fe; color:#0369a1; border-color:#7dd3fc;';
                btn.textContent = '📦 Rakit dari Bank Soal';
                btn.onclick = () => {
                    if (typeof navigateTo === 'function') navigateTo(targetRoute);
                    else window.location.hash = '#' + targetRoute;
                };
                rightBox.prepend(btn);
            }
        }
    } catch (e) {}
}

function bk78HandleRoute(path) {
    if (!path) return false;
    if (path === '/guru/bank-soal' || path.startsWith('/guru/bank-soal/')) {
        const rest = path.slice('/guru/bank-soal'.length).replace(/^\/+/, '');
        return renderHalamanBankSoal(rest);
    }
    if (path.startsWith('/siswa/tes-bank/')) {
        const rest = path.slice('/siswa/tes-bank/'.length).replace(/^\/+/, '');
        return renderHalamanTesSiswaBank(rest);
    }
    return false;
}
window.bk78HandleRoute = bk78HandleRoute;

window.addEventListener('hashchange', (event) => {
    const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
    if (p === '/guru/bank-soal' || p.startsWith('/guru/bank-soal/') || p.startsWith('/siswa/tes-bank/')) {
        event.stopImmediatePropagation();
        bk78HandleRoute(p);
        return;
    }
    setTimeout(bk78InjectBankShortcutButtons, 300);
}, true);

window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isBk78Wrapped) {
        const origRoute = window.handleRouteChange;
        window.handleRouteChange = function (...args) {
            const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
            if (p === '/guru/bank-soal' || p.startsWith('/guru/bank-soal/') || p.startsWith('/siswa/tes-bank/')) {
                return bk78HandleRoute(p);
            }
            const res = origRoute.apply(this, args);
            setTimeout(bk78InjectBankShortcutButtons, 250);
            return res;
        };
        window.handleRouteChange._isBk78Wrapped = true;
    }

    const appEl = document.getElementById('app');
    if (appEl && typeof MutationObserver !== 'undefined') {
        let t = 0;
        const obs = new MutationObserver(() => {
            if (t) clearTimeout(t);
            t = setTimeout(bk78InjectBankShortcutButtons, 220);
        });
        obs.observe(appEl, { childList: true, subtree: true });
    }

    setTimeout(() => {
        const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
        if (p === '/guru/bank-soal' || p.startsWith('/guru/bank-soal/') || p.startsWith('/siswa/tes-bank/')) {
            bk78HandleRoute(p);
        } else {
            bk78InjectBankShortcutButtons();
        }
    }, 430);
});