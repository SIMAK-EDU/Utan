/* =========================================================
   TAHAP 74: STUDIO PERANGKAT ASESMEN (#/guru/perangkat-asesmen)
   - TAB 1: KKTP KURIKULUM MERDEKA (INTERVAL + RUBRIK + SEBARAN)
   - TAB 2: KISI-KISI SOAL (SINKRON 2 ARAH KE ANALISIS NILAI)
   - TAB 3: ANALISIS KOGNITIF OTOMATIS (L1-L3 / C1-C6 / SOLO +
            ANALISIS EMPIRIS KESUKARAN & TOP 5 SOAL TERSULIT)
   - TAB 4: TATA TERTIB UJIAN (TEMPLATE + CETAK RINGKAS & POSTER)
   - KAIT MODULAR TAB 5 SIAP SAMBUNG TAHAP 75 (PENGAYAAN & REMEDIAL)
   ========================================================= */

const AN74_LEVEL_META = {
    L1: { code: 'L1', label: 'L1 (Pemahaman / C1–C2)', short: 'L1 Dasar',     cls: 'an74-lv-l1', color: '#0284c7' },
    L2: { code: 'L2', label: 'L2 (Penerapan / C3)',    short: 'L2 Penerapan', cls: 'an74-lv-l2', color: '#d97706' },
    L3: { code: 'L3', label: 'L3 (Penalaran / C4–C6)', short: 'L3 HOTS',      cls: 'an74-lv-l3', color: '#7c3aed' }
};

const AN74_BLOOM_LIST = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'];

const AN74_SOLO_LIST = [
    'Prastruktural',
    'Unistruktural',
    'Multistruktural',
    'Relasional',
    'Extended Abstract'
];

// Kait modular untuk Tahap 75 (Pengayaan & Remedial Otomatis)
window.GURU_PERANGKAT_TAB_RENDERERS = window.GURU_PERANGKAT_TAB_RENDERERS || {};

window._an74State = {
    selectedClassId: '',
    selectedPaketId: '',
    activeTab: 'kktp', // 'kktp' | 'kisikisi' | 'kognitif' | 'tatatertib' | 'remedial'
    filterJenis: 'all'
};

// =========================================================
// 1. HELPER DEFAULT KKTP, KISI-KISI & TATA TERTIB
// =========================================================
function an74Core() {
    return window.GuruAsesmenCore || null;
}

function an74GetDefaultKktp(ambang = 75) {
    const k = Math.max(50, Math.min(90, Number(ambang) || 75));
    const b1 = Math.max(30, k - 15);
    const b3 = Math.min(95, Math.max(k + 14, 89));
    return {
        mode: 'interval', // 'interval' | 'rubrik' | 'keduanya'
        ambang: k,
        pengayaanMin: Math.min(98, b3 + 1),
        intervals: [
            { id: 'int_1', min: 0,      max: b1,     label: 'Belum Mencapai Ketuntasan',   tindakLanjut: 'Remedial di seluruh bagian (pendampingan intensif)', tone: 'danger' },
            { id: 'int_2', min: b1 + 1, max: k - 1,  label: 'Belum Mencapai Ketuntasan',   tindakLanjut: 'Remedial di bagian/TP yang belum dikuasai',           tone: 'warn' },
            { id: 'int_3', min: k,      max: b3,     label: 'Sudah Mencapai Ketuntasan',   tindakLanjut: 'Tidak perlu remedial (lanjut materi berikutnya)',      tone: 'ok' },
            { id: 'int_4', min: b3 + 1, max: 100,    label: 'Sangat Baik / Mahir',         tindakLanjut: 'Diberikan program pengayaan & tantangan HOTS',         tone: 'excel' }
        ],
        rubrik: [
            { tingkat: 'Baru Berkembang', rentang: `0 – ${b1}`,        kriteria: 'Membutuhkan bimbingan penuh guru untuk memahami konsep dasar dan menyelesaikan soal sederhana.' },
            { tingkat: 'Layak',           rentang: `${b1 + 1} – ${k - 1}`, kriteria: 'Mampu memahami sebagian konsep dasar namun masih keliru pada penerapan atau soal bertingkat.' },
            { tingkat: 'Cakap (Tuntas)',  rentang: `${k} – ${b3}`,     kriteria: 'Mampu memahami konsep, menerapkan prosedur dengan tepat, dan mencapai tujuan pembelajaran.' },
            { tingkat: 'Mahir',           rentang: `${b3 + 1} – 100`,  kriteria: 'Mampu menganalisis, menyimpulkan, memecahkan masalah kontekstual, dan membantu teman sebaya.' }
        ]
    };
}

function an74EnsureKktp(paket) {
    if (paket.kktpConfig && Array.isArray(paket.kktpConfig.intervals) && paket.kktpConfig.intervals.length === 4) {
        return paket.kktpConfig;
    }
    return an74GetDefaultKktp(paket.kktpAmbang || 75);
}

function an74GetDefaultTataTertib(paket) {
    const jenis = paket?.jenis || 'formatif';
    const isSas = jenis === 'sas';
    const isSum = jenis === 'sumatif';

    const durasi = isSas ? '90 Menit' : (isSum ? '60 Menit' : '45 Menit');
    const judulDok = isSas
        ? 'TATA TERTIB PELAKSANAAN SUMATIF AKHIR SEMESTER (SAS)'
        : (isSum ? 'TATA TERTIB PELAKSANAAN SUMATIF LINGKUP MATERI' : 'TATA TERTIB PELAKSANAAN ASESMEN FORMATIF');

    const rules = isSas ? [
        'Peserta didik memasuki ruang ujian 10 menit sebelum asesmen dimulai dan duduk sesuai nomor/tempat duduk masing-masing.',
        'Peserta didik wajib berdoa sebelum mengerjakan soal dan mengisi identitas (Nama Lengkap, Kelas, dan Tanggal) secara jelas.',
        'Alat tulis yang diperbolehkan di atas meja hanya pensil/bolpoin, penghapus, dan penggaris; buku dan catatan disimpan di dalam tas.',
        'Dilarang keras bekerja sama, menyontek, meminjam alat tulis tanpa izin pengawas, atau membuat kegaduhan selama ujian berlangsung.',
        'Jika terdapat soal yang kurang jelas cetakannya, peserta didik mengangkat tangan dengan tertib dan bertanya hanya kepada guru pengawas.',
        'Peserta didik memeriksa kembali seluruh jawaban sebelum mengumpulkan lembar jawaban kepada guru pengawas.'
    ] : [
        'Peserta didik menyiapkan alat tulis sendiri di atas meja dan merapikan buku catatan ke dalam tas.',
        'Berdoa terlebih dahulu lalu tuliskan Nama Lengkap dan Tanggal pada lembar jawaban sebelum mulai mengerjakan.',
        'Bacalah petunjuk dan setiap butir soal dengan teliti; kerjakan soal yang dianggap paling mudah terlebih dahulu.',
        'Kerjakan soal secara jujur dan mandiri tanpa bertanya atau melihat pekerjaan teman di sebelah.',
        'Angkat tangan dengan tenang jika ingin bertanya kepada guru mengenai maksud petunjuk soal.',
        'Periksa kembali kelengkapan jawaban sebelum dikumpulkan kepada guru.'
    ];

    return {
        judul: judulDok,
        durasi,
        alatTulis: 'Pensil / Bolpoin, Penghapus, Penggaris',
        catatanSelesai: 'Siswa yang selesai lebih awal memeriksa kembali jawabannya, mengumpulkan dengan tertib, lalu membaca buku bacaan dengan tenang tanpa mengganggu teman.',
        rules
    };
}

function an74EnsureTataTertib(paket) {
    if (paket.tataTertib && Array.isArray(paket.tataTertib.rules)) {
        return paket.tataTertib;
    }
    return an74GetDefaultTataTertib(paket);
}

function an74BloomToLevel(bloom = 'C2') {
    const b = String(bloom || 'C2').toUpperCase();
    if (b === 'C1' || b === 'C2') return 'L1';
    if (b === 'C3') return 'L2';
    return 'L3';
}

function an74EnsureKisiFromQuestions(paket) {
    const existing = Array.isArray(paket.kisiKisi) ? paket.kisiKisi : [];
    if (existing.length > 0) return existing;

    const qs = Array.isArray(paket.questions) ? paket.questions : [];
    return qs.map(q => ({
        id: 'ks_' + q.no + '_' + (q.id || ''),
        noSoal: Number(q.no) || 1,
        questionId: q.id || '',
        tp: q.tp || paket.tpText || '',
        materi: '',
        indikator: '',
        tipe: q.tipe || 'PG',
        kognitif: q.kognitif || (q.tipe === 'UR' ? 'C4' : (q.tipe === 'IS' ? 'C3' : 'C2')),
        level: q.level || an74BloomToLevel(q.kognitif || (q.tipe === 'UR' ? 'C4' : (q.tipe === 'IS' ? 'C3' : 'C2'))),
        solo: q.solo || (q.tipe === 'UR' ? 'Relasional' : 'Multistruktural'),
        bobot: Number(q.bobot) || 1
    }));
}

// =========================================================
// 2. RENDER UTAMA STUDIO PERANGKAT ASESMEN
// =========================================================
function renderHalamanPerangkatAsesmen(prePaketId = '', preTab = '') {
    const appEl = document.getElementById('app');
    const core = an74Core();
    if (!appEl || !core) return false;

    const sess = core.getSession();
    if (!sess) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <div class="ks-setor-wrap" style="max-width:540px;">
                    <section class="ks-placeholder-card" style="text-align:center; padding:36px 24px;">
                        <div style="font-size:2.4rem; margin-bottom:10px;">📑</div>
                        <h2>Login Diperlukan</h2>
                        <p style="color:#64748b; margin-bottom:16px;">Silakan login sebagai Guru terlebih dahulu untuk membuka Studio Perangkat Asesmen.</p>
                        <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/'">← Ke Halaman Login</button>
                    </section>
                </div>
            </div>
        `;
        return true;
    }

    const { school, allowedClasses, isGuruMapel } = core.getSchoolAndClasses(sess);
    const st = window._an74State;

    if (preTab && ['kktp', 'kisikisi', 'kognitif', 'tatatertib', 'remedial'].includes(preTab)) {
        st.activeTab = preTab;
    }

    if (prePaketId) {
        const cleanPid = decodeURIComponent(prePaketId);
        const allMap = core.readAllStore();
        for (const [cid, arr] of Object.entries(allMap)) {
            if (Array.isArray(arr) && arr.some(p => p.id === cleanPid)) {
                st.selectedClassId = cid;
                st.selectedPaketId = cleanPid;
                break;
            }
        }
    } else if (!st.selectedClassId && window._an73State?.selectedClassId) {
        st.selectedClassId = window._an73State.selectedClassId;
        if (!st.selectedPaketId && window._an73State?.selectedPaketId) {
            st.selectedPaketId = window._an73State.selectedPaketId;
        }
    }

    if (!st.selectedClassId || !allowedClasses.some(c => c.id === st.selectedClassId)) {
        st.selectedClassId = allowedClasses[0]?.id || sess.classId || '';
    }

    const activeClass = allowedClasses.find(c => c.id === st.selectedClassId) || { id: st.selectedClassId, namaKelas: 'Kelas' };
    const students = core.getStudentsForClass(activeClass.id);
    const allPakets = core.getClassPackages(activeClass.id).sort((a, b) =>
        String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );

    const filteredPakets = allPakets.filter(p => st.filterJenis === 'all' || p.jenis === st.filterJenis);
    let activePaket = filteredPakets.find(p => p.id === st.selectedPaketId)
        || allPakets.find(p => p.id === st.selectedPaketId)
        || filteredPakets[0]
        || null;

    if (activePaket) st.selectedPaketId = activePaket.id;
    else st.selectedPaketId = '';

    const isReadOnly = core.isReadOnly();
    const backRoute = sess.role === 'kepsek' ? '/kepsek/dashboard' : '/guru/dashboard';
    const analisisRoute = activePaket ? `/guru/analisis-nilai/${encodeURIComponent(activePaket.id)}` : '/guru/analisis-nilai';

    // Hitung lencana kelengkapan untuk tab
    const kisiCount = activePaket ? (Array.isArray(activePaket.kisiKisi) ? activePaket.kisiKisi.length : 0) : 0;
    const hasKktp = Boolean(activePaket?.kktpConfig);
    const hasTT = Boolean(activePaket?.tataTertib);

    const tabs = [
        { id: 'kktp',       label: '🎯 KKTP (Kurikulum Merdeka)', badge: hasKktp ? '✓' : '' },
        { id: 'kisikisi',   label: '📋 Kisi-Kisi Soal',           badge: kisiCount > 0 ? `${kisiCount} Butir` : '' },
        { id: 'kognitif',   label: '🧠 Analisis Kognitif Soal',   badge: activePaket ? `${(activePaket.questions || []).length} Soal` : '' },
        { id: 'tatatertib', label: '📜 Tata Tertib Ujian',        badge: hasTT ? '✓' : '' },
        { id: 'remedial',   label: '🚀 Pengayaan & Remedial',     badge: typeof window.GURU_PERANGKAT_TAB_RENDERERS.remedial === 'function' ? 'Auto' : 'Tahap 75' }
    ];

    let tabBodyHTML = '';
    if (activePaket) {
        if (st.activeTab === 'kktp') {
            tabBodyHTML = an74BuildTabKktpHTML(activePaket, students, activeClass, school, sess, isReadOnly);
        } else if (st.activeTab === 'kisikisi') {
            tabBodyHTML = an74BuildTabKisiKisiHTML(activePaket, activeClass, school, sess, isReadOnly);
        } else if (st.activeTab === 'kognitif') {
            tabBodyHTML = an74BuildTabKognitifHTML(activePaket, students, activeClass, school, sess);
        } else if (st.activeTab === 'tatatertib') {
            tabBodyHTML = an74BuildTabTataTertibHTML(activePaket, activeClass, school, sess, isReadOnly);
        } else if (st.activeTab === 'remedial') {
            tabBodyHTML = typeof window.GURU_PERANGKAT_TAB_RENDERERS.remedial === 'function'
                ? window.GURU_PERANGKAT_TAB_RENDERERS.remedial(activePaket, students, activeClass, school, sess, isReadOnly)
                : `
                    <section class="ks-placeholder-card">
                        <div class="ks-ph-header">
                            <div class="ks-ph-icon" style="background:#dbeafe; color:#1d4ed8;">🚀</div>
                            <div class="ks-ph-meta">
                                <div class="ks-ph-badges"><span class="ks-dev-pill">⏳ Siap Diaktifkan pada Tahap 75</span></div>
                                <h2>Pengayaan & Remedial Otomatis + Brankas Rekap Penilaian</h2>
                                <p>Memilah siswa remedial & pengayaan otomatis berdasarkan KKTP, menampilkan nomor soal/TP yang belum dikuasai, input nilai perbaikan tersinkron ke Penilaian Akademik, serta Brankas Paket Asesmen di Rekap Penilaian.</p>
                            </div>
                        </div>
                    </section>
                `;
        }
    }

    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar no-print">
                <div class="ks-setor-topbar-inner" style="max-width:1300px;">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge" style="background:linear-gradient(135deg,#0f766e,#059669);">📑</span>
                        <div>
                            <strong>Studio Perangkat Asesmen & Tindak Lanjut</strong>
                            <span>${core.esc(school.nama)} • ${core.esc(activeClass.namaKelas)} • ${core.esc(sess.nama || 'Guru')}</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                        ${isGuruMapel && allowedClasses.length > 1 ? `
                            <select class="form-control" style="width:auto; padding:6px 10px; font-size:0.8rem;"
                                onchange="an74SwitchClass(this.value)">
                                ${allowedClasses.map(c => `<option value="${core.esc(c.id)}" ${c.id === activeClass.id ? 'selected' : ''}>${core.esc(c.namaKelas)}</option>`).join('')}
                            </select>
                        ` : ''}
                        <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('${core.esc(analisisRoute)}')">
                            📊 Ke Meja Analisis Nilai
                        </button>
                        <button type="button" class="ks-btn-outline" onclick="navigateTo('${backRoute}')">
                            ← Dashboard Guru
                        </button>
                    </div>
                </div>
            </header>

            <main class="ks-setor-wrap" style="max-width:1300px;">
                ${isReadOnly ? `
                    <div class="ks-att-cross-alert no-print" style="margin-bottom:14px;">
                        🔒 Mode Pemantauan Kepala Sekolah (Hanya Lihat): Pengeditan perangkat asesmen dinonaktifkan.
                    </div>
                ` : ''}

                <!-- Selektor Paket Asesmen Aktif -->
                <section class="ks-pf-card no-print" style="margin-bottom:16px; padding:15px 18px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
                        <div>
                            <strong style="font-size:0.94rem; color:#0f172a;">🗂️ Pilih Paket Asesmen (${filteredPakets.length} Paket Tersedia)</strong>
                            <div class="siswa-cell-sub">Semua perangkat (KKTP, Kisi-Kisi, Analisis Kognitif, Tata Tertib, & Remedial) langsung mengikat pada paket nilai yang dipilih.</div>
                        </div>
                        <div style="display:flex; gap:6px; flex-wrap:wrap;">
                            <div class="ks-pd42-subpills" style="margin:0;">
                                <button type="button" class="ks-pd42-pill ${st.filterJenis === 'all' ? 'active' : ''}" onclick="an74SetFilterJenis('all')">Semua</button>
                                <button type="button" class="ks-pd42-pill ${st.filterJenis === 'formatif' ? 'active' : ''}" onclick="an74SetFilterJenis('formatif')">Formatif</button>
                                <button type="button" class="ks-pd42-pill ${st.filterJenis === 'sumatif' ? 'active' : ''}" onclick="an74SetFilterJenis('sumatif')">Sumatif</button>
                                <button type="button" class="ks-pd42-pill ${st.filterJenis === 'sas' ? 'active' : ''}" onclick="an74SetFilterJenis('sas')">SAS</button>
                            </div>
                        </div>
                    </div>

                    ${filteredPakets.length === 0 ? `
                        <div class="ks-pf-empty-box" style="padding:24px;">
                            Belum ada paket penilaian pada <strong>${core.esc(activeClass.namaKelas)}</strong>. Buat paket soal terlebih dahulu di <strong>Meja Analisis Nilai</strong>.
                            <div style="margin-top:10px;">
                                <button type="button" class="ks-btn-primary" onclick="navigateTo('/guru/analisis-nilai')">
                                    📊 Buat Paket Analisis Nilai Sekarang
                                </button>
                            </div>
                        </div>
                    ` : `
                        <div class="an73-paket-pills">
                            ${filteredPakets.map(p => {
                                const jm = core.JENIS_ASESMEN[p.jenis] || core.JENIS_ASESMEN.formatif;
                                const isSel = activePaket && p.id === activePaket.id;
                                return `
                                    <button type="button" class="an73-paket-pill ${isSel ? 'active' : ''}"
                                        onclick="an74SelectPaket('${core.esc(p.id)}')">
                                        <div style="display:flex; justify-content:space-between; gap:6px; width:100%; align-items:center;">
                                            <span class="an73-badge ${jm.cls}">${jm.ico} ${jm.label}</span>
                                            <span class="siswa-cell-sub">${(p.questions || []).length} soal</span>
                                        </div>
                                        <strong>${core.esc(p.judul)}</strong>
                                        <small>${core.esc(p.mapel)} • Sem ${core.esc(p.semester || '1')} • ${core.esc(core.formatTanggal(p.tanggal))}</small>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    `}
                </section>

                ${activePaket ? `
                    <nav class="ks-gtk-tabs no-print" role="tablist">
                        ${tabs.map(t => `
                            <button type="button" role="tab"
                                class="ks-gtk-tab-btn ${st.activeTab === t.id ? 'active' : ''}"
                                onclick="an74SwitchTab('${t.id}')">
                                <span>${t.label}</span>
                                ${t.badge ? `<em class="ks-gtk-tab-badge ${t.badge.startsWith('Tahap') ? 'is-soon' : ''}">${t.badge}</em>` : ''}
                            </button>
                        `).join('')}
                    </nav>

                    <div id="an74-tab-panel">${tabBodyHTML}</div>
                ` : ''}
            </main>
        </div>
        <div id="an74-modal-root"></div>
    `;

    return true;
}

// =========================================================
// 3. TAB 1: KKTP KURIKULUM MERDEKA (INTERVAL & RUBRIK)
// =========================================================
function an74BuildTabKktpHTML(paket, students, activeClass, school, sess, isReadOnly) {
    const core = an74Core();
    const cfg = an74EnsureKktp(paket);
    const stats = core.computeClassStats(paket, students, 'round');

    // Hitung jumlah siswa di masing-masing 4 interval
    const countsByIdx = [0, 0, 0, 0];
    students.forEach(sw => {
        const res = stats.results.get(sw.id);
        if (!res || !res.hasAnyScore) return;
        const n = res.nilai;
        const foundIdx = cfg.intervals.findIndex(iv => n >= Number(iv.min) && n <= Number(iv.max));
        if (foundIdx !== -1) countsByIdx[foundIdx]++;
    });

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:14px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🎯 Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)</h3>
                        <span class="ks-active-pill">Ambang Tuntas: ≥ ${cfg.ambang}</span>
                    </div>
                    <p>Sesuai Kurikulum Merdeka, KKTP dapat ditetapkan melalui <strong>Interval Nilai</strong> dan/atau <strong>Rubrik Deskriptif</strong>. Perubahan ambang tuntas otomatis menyelaraskan Analisis Nilai dan daftar Remedial/Pengayaan.</p>
                </div>
                <div style="display:flex; gap:7px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-outline" onclick="an74PrintKktp()">
                        🖨️ Cetak KKTP
                    </button>
                </div>
            </div>

            <form onsubmit="an74SimpanKktp(event)">
                <div class="ks-pf-grid-3" style="margin-bottom:14px;">
                    <div class="form-group">
                        <label for="an74-kktp-mode">Pendekatan KKTP</label>
                        <select id="an74-kktp-mode" class="form-control" ${isReadOnly ? 'disabled' : ''}>
                            <option value="keduanya" ${(cfg.mode || 'keduanya') === 'keduanya' ? 'selected' : ''}>Interval Nilai + Rubrik Deskriptif</option>
                            <option value="interval" ${cfg.mode === 'interval' ? 'selected' : ''}>Interval Nilai Saja</option>
                            <option value="rubrik" ${cfg.mode === 'rubrik' ? 'selected' : ''}>Rubrik Deskriptif Saja</option>
                        </select>
                    </div>
                    <div class="form-group">
                        <label for="an74-kktp-ambang">Ambang Minimal Tuntas (KKTP) *</label>
                        <input type="number" id="an74-kktp-ambang" class="form-control" min="40" max="95"
                            value="${cfg.ambang}" ${isReadOnly ? 'disabled' : ''} required>
                    </div>
                    <div class="form-group">
                        <label for="an74-kktp-pengayaan">Ambang Minimal Pengayaan *</label>
                        <input type="number" id="an74-kktp-pengayaan" class="form-control" min="75" max="100"
                            value="${cfg.pengayaanMin || 90}" ${isReadOnly ? 'disabled' : ''} required>
                    </div>
                </div>

                <!-- Tabel 4 Interval Nilai + Live Distribusi Siswa -->
                <div class="ks-pf-subbox" style="margin-top:0; margin-bottom:14px;">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
                        <div class="ks-pf-subbox-title" style="margin:0;">📊 Pendekatan 1: Interval Nilai & Tindak Lanjut</div>
                        ${!isReadOnly ? `
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="an74ResetIntervalOtomatis()">
                                ↺ Susun Ulang Interval dari Ambang KKTP
                            </button>
                        ` : ''}
                    </div>
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th style="width:140px;" class="col-center">Rentang Nilai</th>
                                    <th style="width:210px;">Status Ketercapaian</th>
                                    <th>Rekomendasi Tindak Lanjut</th>
                                    <th style="width:95px;" class="col-center">Sebaran Siswa</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${cfg.intervals.map((iv, i) => `
                                    <tr>
                                        <td class="col-center">
                                            <div style="display:inline-flex; align-items:center; gap:4px;">
                                                <input type="number" id="an74-iv-min-${i}" class="form-control" style="width:56px; padding:4px 5px; text-align:center;"
                                                    min="0" max="100" value="${iv.min}" ${isReadOnly ? 'disabled' : ''}>
                                                <span>–</span>
                                                <input type="number" id="an74-iv-max-${i}" class="form-control" style="width:56px; padding:4px 5px; text-align:center;"
                                                    min="0" max="100" value="${iv.max}" ${isReadOnly ? 'disabled' : ''}>
                                            </div>
                                        </td>
                                        <td>
                                            <input type="text" id="an74-iv-lbl-${i}" class="form-control" style="padding:5px 8px; font-size:0.8rem;"
                                                value="${core.esc(iv.label)}" ${isReadOnly ? 'disabled' : ''}>
                                        </td>
                                        <td>
                                            <input type="text" id="an74-iv-tl-${i}" class="form-control" style="padding:5px 8px; font-size:0.8rem;"
                                                value="${core.esc(iv.tindakLanjut)}" ${isReadOnly ? 'disabled' : ''}>
                                        </td>
                                        <td class="col-center">
                                            <span class="an74-iv-cnt tone-${iv.tone || 'ok'}">${countsByIdx[i]} siswa</span>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>

                <!-- Tabel Rubrik Deskriptif 4 Tingkat -->
                <div class="ks-pf-subbox" style="margin-top:0; margin-bottom:14px;">
                    <div class="ks-pf-subbox-title">📝 Pendekatan 2: Rubrik Deskriptif Ketercapaian</div>
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th style="width:165px;">Tingkat Capaian</th>
                                    <th style="width:110px;" class="col-center">Rentang</th>
                                    <th>Deskripsi Kriteria Ketercapaian</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${(cfg.rubrik || []).map((rb, i) => `
                                    <tr>
                                        <td><strong>${core.esc(rb.tingkat)}</strong></td>
                                        <td class="col-center"><span class="ks-group-chip">${core.esc(rb.rentang)}</span></td>
                                        <td>
                                            <input type="text" id="an74-rb-krit-${i}" class="form-control" style="padding:5px 8px; font-size:0.8rem;"
                                                value="${core.esc(rb.kriteria)}" ${isReadOnly ? 'disabled' : ''}>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                </div>

                ${!isReadOnly ? `
                    <div style="display:flex; justify-content:flex-end;">
                        <button type="submit" class="ks-btn-primary">💾 Simpan KKTP & Sinkronkan Ambang Nilai</button>
                    </div>
                ` : ''}
            </form>
        </section>
    `;
}

function an74ResetIntervalOtomatis() {
    const ambang = Math.max(40, Math.min(95, Number(document.getElementById('an74-kktp-ambang')?.value) || 75));
    const def = an74GetDefaultKktp(ambang);
    const pengEl = document.getElementById('an74-kktp-pengayaan');
    if (pengEl) pengEl.value = String(def.pengayaanMin);
    def.intervals.forEach((iv, i) => {
        const mn = document.getElementById(`an74-iv-min-${i}`);
        const mx = document.getElementById(`an74-iv-max-${i}`);
        if (mn) mn.value = String(iv.min);
        if (mx) mx.value = String(iv.max);
    });
    if (typeof showToast === 'function') showToast(`↺ Interval otomatis disusun untuk ambang KKTP ${ambang}.`, 'info');
}

function an74SimpanKktp(event) {
    event.preventDefault();
    const ctx = an74GetActiveContext();
    if (!ctx || !ctx.paket) return;

    const cur = an74EnsureKktp(ctx.paket);
    const ambang = Math.max(40, Math.min(95, Number(document.getElementById('an74-kktp-ambang')?.value) || 75));
    const pengayaanMin = Math.max(ambang + 1, Math.min(100, Number(document.getElementById('an74-kktp-pengayaan')?.value) || 90));
    const mode = document.getElementById('an74-kktp-mode')?.value || 'keduanya';

    const intervals = cur.intervals.map((iv, i) => ({
        ...iv,
        min: Number(document.getElementById(`an74-iv-min-${i}`)?.value ?? iv.min),
        max: Number(document.getElementById(`an74-iv-max-${i}`)?.value ?? iv.max),
        label: (document.getElementById(`an74-iv-lbl-${i}`)?.value || iv.label).trim(),
        tindakLanjut: (document.getElementById(`an74-iv-tl-${i}`)?.value || iv.tindakLanjut).trim()
    }));

    const rubrik = (cur.rubrik || []).map((rb, i) => ({
        ...rb,
        rentang: intervals[i] ? `${intervals[i].min} – ${intervals[i].max}` : rb.rentang,
        kriteria: (document.getElementById(`an74-rb-krit-${i}`)?.value || rb.kriteria).trim()
    }));

    ctx.paket.kktpAmbang = ambang;
    ctx.paket.kktpConfig = { mode, ambang, pengayaanMin, intervals, rubrik, updatedAt: new Date().toISOString() };
    ctx.paket.updatedAt = new Date().toISOString();

    an74Core().saveClassPackages(ctx.classId, ctx.list);
    if (typeof showToast === 'function') showToast(`🎯 KKTP disimpan (Ambang Tuntas ≥ ${ambang}, Pengayaan ≥ ${pengayaanMin}).`, 'success');
    an74RefreshUI();
}

// =========================================================
// 4. TAB 2: KISI-KISI SOAL (SINKRON 2 ARAH KE ANALISIS NILAI)
// =========================================================
function an74BuildTabKisiKisiHTML(paket, activeClass, school, sess, isReadOnly) {
    const core = an74Core();
    const kisiList = Array.isArray(paket.kisiKisi) ? [...paket.kisiKisi].sort((a, b) => Number(a.noSoal) - Number(b.noSoal)) : [];
    const totalBobot = kisiList.reduce((a, k) => a + (Number(k.bobot) || 0), 0);
    const qCount = (paket.questions || []).length;

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📋 Kisi-Kisi Penulisan Soal (${kisiList.length} Butir)</h3>
                        <span class="ks-group-chip">Total Bobot: ${totalBobot}</span>
                    </div>
                    <p>Susun kisi-kisi lengkap dengan TP, materi, indikator, level kognitif (<strong>C1–C6 / L1–L3 / SOLO</strong>), dan bobot — lalu klik <strong>🔄 Terapkan ke Analisis Nilai</strong> agar matriks skor ikut tersinkron otomatis.</p>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    ${!isReadOnly ? `
                        <button type="button" class="btn-sm btn-soft-primary" onclick="an74TarikDariAnalisis()">
                            ⚡ Tarik dari Struktur Soal (${qCount})
                        </button>
                        <button type="button" class="ks-btn-primary" onclick="an74BukaModalKisi('')">
                            + Tambah Baris Kisi-Kisi
                        </button>
                        ${kisiList.length > 0 ? `
                            <button type="button" class="btn-sm btn-soft-success" onclick="an74TerapkanKisiKeAnalisis()">
                                🔄 Terapkan ke Analisis Nilai
                            </button>
                        ` : ''}
                    ` : ''}
                    <button type="button" class="ks-btn-outline" onclick="an74PrintKisiKisi()">
                        🖨️ Cetak Kisi-Kisi
                    </button>
                </div>
            </div>

            ${kisiList.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:28px;">
                    Kisi-kisi soal belum diisi. Klik <strong>⚡ Tarik dari Struktur Soal (${qCount})</strong> untuk otomatis membentuk baris kisi-kisi sesuai nomor & bobot di Analisis Nilai, atau klik <strong>+ Tambah Baris Kisi-Kisi</strong>.
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:52px;" class="col-center">No Soal</th>
                                <th style="min-width:170px;">Tujuan Pembelajaran (TP) & Materi</th>
                                <th style="min-width:190px;">Indikator Soal</th>
                                <th style="width:74px;" class="col-center">Bentuk</th>
                                <th style="width:125px;" class="col-center">Kognitif & SOLO</th>
                                <th style="width:62px;" class="col-center">Bobot</th>
                                ${!isReadOnly ? `<th style="width:86px;" class="col-center">Aksi</th>` : ''}
                            </tr>
                        </thead>
                        <tbody>
                            ${kisiList.map(k => {
                                const lvMeta = AN74_LEVEL_META[k.level] || AN74_LEVEL_META.L1;
                                return `
                                    <tr>
                                        <td class="col-center"><strong>#${k.noSoal}</strong></td>
                                        <td>
                                            <strong>${core.esc(k.tp || paket.tpText || '-')}</strong>
                                            ${k.materi ? `<div class="siswa-cell-sub">Materi: ${core.esc(k.materi)}</div>` : ''}
                                        </td>
                                        <td>
                                            ${k.indikator ? core.esc(k.indikator) : `<span class="ks-pf-empty-txt">Klik ✏️ untuk melengkapi indikator soal</span>`}
                                        </td>
                                        <td class="col-center"><span class="an73-q-type type-${String(k.tipe || 'PG').toLowerCase()}">${core.esc(k.tipe)}</span></td>
                                        <td class="col-center">
                                            <span class="an74-lv-pill ${lvMeta.cls}">${core.esc(k.level)} • ${core.esc(k.kognitif)}</span>
                                            <div class="siswa-cell-sub">${core.esc(k.solo || 'Multistruktural')}</div>
                                        </td>
                                        <td class="col-center"><strong>${k.bobot}</strong></td>
                                        ${!isReadOnly ? `
                                            <td class="col-center">
                                                <div style="display:inline-flex; gap:4px;">
                                                    <button type="button" class="btn-sm btn-soft-primary" onclick="an74BukaModalKisi('${core.esc(k.id)}')">✏️</button>
                                                    <button type="button" class="ks-icon-btn ks-icon-del" onclick="an74HapusKisi('${core.esc(k.id)}')">🗑️</button>
                                                </div>
                                            </td>
                                        ` : ''}
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </section>
    `;
}

function an74TarikDariAnalisis() {
    const ctx = an74GetActiveContext();
    if (!ctx || !ctx.paket) return;
    const qs = Array.isArray(ctx.paket.questions) ? ctx.paket.questions : [];
    if (qs.length === 0) {
        if (typeof showToast === 'function') showToast('Struktur soal di Analisis Nilai masih kosong.', 'warning');
        return;
    }

    const existingByNo = new Map((ctx.paket.kisiKisi || []).map(k => [Number(k.noSoal), k]));
    ctx.paket.kisiKisi = qs.map(q => {
        const prev = existingByNo.get(Number(q.no));
        const bloom = prev?.kognitif || q.kognitif || (q.tipe === 'UR' ? 'C4' : (q.tipe === 'IS' ? 'C3' : 'C2'));
        return {
            id:         prev?.id || ('ks_' + q.no + '_' + Date.now().toString(36).slice(-3)),
            noSoal:     Number(q.no),
            questionId: q.id,
            tp:         prev?.tp || q.tp || ctx.paket.tpText || '',
            materi:     prev?.materi || '',
            indikator:  prev?.indikator || '',
            tipe:       q.tipe || 'PG',
            kognitif:   bloom,
            level:      an74BloomToLevel(bloom),
            solo:       prev?.solo || q.solo || (q.tipe === 'UR' ? 'Relasional' : 'Multistruktural'),
            bobot:      Number(q.bobot) || 1
        };
    });

    ctx.paket.updatedAt = new Date().toISOString();
    an74Core().saveClassPackages(ctx.classId, ctx.list);
    if (typeof showToast === 'function') showToast(`⚡ ${ctx.paket.kisiKisi.length} baris kisi-kisi berhasil ditarik dari Analisis Nilai!`, 'success');
    an74RefreshUI();
}

function an74TerapkanKisiKeAnalisis() {
    const ctx = an74GetActiveContext();
    if (!ctx || !ctx.paket) return;
    const kisi = Array.isArray(ctx.paket.kisiKisi) ? [...ctx.paket.kisiKisi].sort((a, b) => Number(a.noSoal) - Number(b.noSoal)) : [];
    if (kisi.length === 0) return;

    const prevByNo = new Map((ctx.paket.questions || []).map(q => [Number(q.no), q]));
    ctx.paket.questions = kisi.map((k, idx) => {
        const no = Number(k.noSoal) || (idx + 1);
        const prev = prevByNo.get(no);
        const keepId = (k.questionId && prev && prev.id === k.questionId)
            ? prev.id
            : (prev && prev.tipe === k.tipe ? prev.id : `q_${no}_${String(k.tipe || 'pg').toLowerCase()}`);
        return {
            id:          keepId,
            no,
            tipe:        k.tipe || 'PG',
            bobot:       Number(k.bobot) || 1,
            customBobot: true,
            tp:          k.tp || '',
            level:       k.level || an74BloomToLevel(k.kognitif),
            kognitif:    k.kognitif || 'C2',
            solo:        k.solo || 'Multistruktural'
        };
    });

    // Ringkas ulang blocks berdasarkan tipe berurutan agar konfigurator Tahap 73 tetap selaras
    const blocks = [];
    ctx.paket.questions.forEach(q => {
        const last = blocks[blocks.length - 1];
        if (last && last.tipe === q.tipe && Number(last.bobot) === Number(q.bobot)) {
            last.jumlah += 1;
        } else {
            blocks.push({ tipe: q.tipe, jumlah: 1, bobot: Number(q.bobot) || 1 });
        }
    });
    ctx.paket.blocks = blocks;
    ctx.paket.updatedAt = new Date().toISOString();
    an74Core().saveClassPackages(ctx.classId, ctx.list);

    if (typeof showToast === 'function') {
        showToast(`🔄 ${ctx.paket.questions.length} butir kisi-kisi & bobot berhasil diterapkan ke Matriks Analisis Nilai!`, 'success');
    }
    an74RefreshUI();
}

function an74TutupModal() {
    const root = document.getElementById('an74-modal-root');
    if (root) root.innerHTML = '';
}

function an74BukaModalKisi(editId = '') {
    const ctx = an74GetActiveContext();
    if (!ctx || !ctx.paket) return;
    const core = an74Core();
    const list = Array.isArray(ctx.paket.kisiKisi) ? ctx.paket.kisiKisi : [];
    const cur = editId ? list.find(k => k.id === editId) : null;
    const nextNo = list.length > 0 ? Math.max(...list.map(k => Number(k.noSoal) || 0)) + 1 : 1;

    const root = document.getElementById('an74-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="an74TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 600px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">KISI-KISI SOAL</span>
                        <h3>${cur ? `✏️ Edit Kisi-Kisi No. ${cur.noSoal}` : '📋 Tambah Baris Kisi-Kisi Soal'}</h3>
                    </div>
                    <button type="button" class="modal-close" onclick="an74TutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="an74SimpanKisi(event, '${core.esc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="an74-k-no">No. Soal *</label>
                                <input type="number" id="an74-k-no" class="form-control" min="1" max="100" value="${cur?.noSoal || nextNo}" required>
                            </div>
                            <div class="form-group">
                                <label for="an74-k-tipe">Bentuk Soal *</label>
                                <select id="an74-k-tipe" class="form-control" required>
                                    ${core.TIPE_SOAL.map(t => `<option value="${t.code}" ${(cur?.tipe || 'PG') === t.code ? 'selected' : ''}>${t.label} (${t.short})</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="an74-k-bobot">Bobot Skor *</label>
                                <input type="number" step="0.5" id="an74-k-bobot" class="form-control" min="0.5" max="100" value="${cur?.bobot || 1}" required>
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="an74-k-bloom">Ranah Kognitif (Bloom C1–C6) *</label>
                                <select id="an74-k-bloom" class="form-control" required>
                                    ${AN74_BLOOM_LIST.map(b => `<option value="${b}" ${(cur?.kognitif || 'C2') === b ? 'selected' : ''}>${b} (${an74BloomToLevel(b)})</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="an74-k-solo">Taksonomi SOLO</label>
                                <select id="an74-k-solo" class="form-control">
                                    ${AN74_SOLO_LIST.map(s => `<option value="${s}" ${(cur?.solo || 'Multistruktural') === s ? 'selected' : ''}>${s}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="an74-k-tp">Tujuan Pembelajaran (TP) *</label>
                            <input type="text" id="an74-k-tp" class="form-control" required
                                placeholder="Contoh: Peserta didik mampu membedakan hak dan kewajiban di rumah"
                                value="${core.esc(cur?.tp || ctx.paket.tpText || '')}">
                        </div>

                        <div class="form-group">
                            <label for="an74-k-mat">Materi Pokok</label>
                            <input type="text" id="an74-k-mat" class="form-control"
                                placeholder="Contoh: Hak dan Kewajiban sebagai Anggota Keluarga"
                                value="${core.esc(cur?.materi || '')}">
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label for="an74-k-ind">Indikator Soal *</label>
                            <textarea id="an74-k-ind" class="form-control" rows="2" required
                                placeholder="Contoh: Disajikan ilustrasi kegiatan di rumah, siswa dapat menentukan bentuk kewajiban dengan tepat.">${core.esc(cur?.indikator || '')}</textarea>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="an74TutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan Baris Kisi-Kisi</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function an74SimpanKisi(event, editId) {
    event.preventDefault();
    const ctx = an74GetActiveContext();
    if (!ctx || !ctx.paket) return;

    if (!Array.isArray(ctx.paket.kisiKisi)) ctx.paket.kisiKisi = [];
    const idx = editId ? ctx.paket.kisiKisi.findIndex(k => k.id === editId) : -1;
    const bloom = document.getElementById('an74-k-bloom')?.value || 'C2';

    const row = {
        id:         idx !== -1 ? ctx.paket.kisiKisi[idx].id : ('ks_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
        noSoal:     parseInt(document.getElementById('an74-k-no')?.value, 10) || 1,
        questionId: idx !== -1 ? (ctx.paket.kisiKisi[idx].questionId || '') : '',
        tipe:       document.getElementById('an74-k-tipe')?.value || 'PG',
        bobot:      Math.max(0.5, Number(document.getElementById('an74-k-bobot')?.value) || 1),
        kognitif:   bloom,
        level:      an74BloomToLevel(bloom),
        solo:       document.getElementById('an74-k-solo')?.value || 'Multistruktural',
        tp:         (document.getElementById('an74-k-tp')?.value || '').trim(),
        materi:     (document.getElementById('an74-k-mat')?.value || '').trim(),
        indikator:  (document.getElementById('an74-k-ind')?.value || '').trim()
    };

    if (idx !== -1) ctx.paket.kisiKisi[idx] = row;
    else ctx.paket.kisiKisi.push(row);

    ctx.paket.kisiKisi.sort((a, b) => Number(a.noSoal) - Number(b.noSoal));

    // Sinkronkan metadata kognitif/TP/bobot langsung bila nomor soal sudah ada di questions
    const matchQ = (ctx.paket.questions || []).find(q => Number(q.no) === Number(row.noSoal));
    if (matchQ) {
        matchQ.tp = row.tp;
        matchQ.kognitif = row.kognitif;
        matchQ.level = row.level;
        matchQ.solo = row.solo;
        matchQ.bobot = row.bobot;
        matchQ.customBobot = true;
    }

    ctx.paket.updatedAt = new Date().toISOString();
    an74Core().saveClassPackages(ctx.classId, ctx.list);
    an74TutupModal();
    if (typeof showToast === 'function') showToast(`📋 Kisi-kisi No. ${row.noSoal} disimpan.`, 'success');
    an74RefreshUI();
}

function an74HapusKisi(kisiId) {
    const ctx = an74GetActiveContext();
    if (!ctx || !ctx.paket) return;
    if (!confirm('Hapus baris kisi-kisi ini?')) return;
    ctx.paket.kisiKisi = (ctx.paket.kisiKisi || []).filter(k => k.id !== kisiId);
    ctx.paket.updatedAt = new Date().toISOString();
    an74Core().saveClassPackages(ctx.classId, ctx.list);
    an74RefreshUI();
}

// =========================================================
// 5. TAB 3: ANALISIS KOGNITIF SOAL OTOMATIS (PRA & PASCA-UJIAN)
// =========================================================
function an74ComputeCognitiveReport(paket, students) {
    const core = an74Core();
    const kisiList = an74EnsureKisiFromQuestions(paket);
    const qStats = core.computeQuestionStats(paket, students);
    const qByNo = new Map((paket.questions || []).map(q => [Number(q.no), q]));

    const lvCounts = { L1: 0, L2: 0, L3: 0 };
    const bloomCounts = { C1: 0, C2: 0, C3: 0, C4: 0, C5: 0, C6: 0 };
    const soloCounts = {};
    AN74_SOLO_LIST.forEach(s => soloCounts[s] = 0);

    let mudahCnt = 0;
    let sedangCnt = 0;
    let sukarCnt = 0;

    const itemRows = kisiList.map(k => {
        const bloom = String(k.kognitif || 'C2').toUpperCase();
        const lv = an74BloomToLevel(bloom);
        const solo = k.solo || 'Multistruktural';

        lvCounts[lv] = (lvCounts[lv] || 0) + 1;
        if (bloomCounts[bloom] !== undefined) bloomCounts[bloom]++;
        soloCounts[solo] = (soloCounts[solo] || 0) + 1;

        const matchQ = qByNo.get(Number(k.noSoal));
        const st = matchQ ? qStats.get(matchQ.id) : null;
        const pIndex = st ? st.pIndex : null;
        const kesukaran = st ? st.kategori : '-';

        if (kesukaran === 'Mudah') mudahCnt++;
        else if (kesukaran === 'Sedang') sedangCnt++;
        else if (kesukaran === 'Sukar') sukarCnt++;

        let rekomendasi = 'Belum diujikan';
        if (pIndex !== null) {
            if (pIndex < 31) rekomendasi = 'Prioritas Remedial & Pembahasan';
            else if (pIndex <= 70) rekomendasi = 'Daya Pembeda Baik (Pertahankan)';
            else if (pIndex <= 90) rekomendasi = 'Tuntas Baik (Pertahankan)';
            else rekomendasi = 'Sangat Mudah (Cek Variasi HOTS)';
        }

        return {
            noSoal: Number(k.noSoal),
            tipe: k.tipe || 'PG',
            bobot: Number(k.bobot) || 1,
            tp: k.tp || paket.tpText || '-',
            bloom,
            level: lv,
            solo,
            pIndex,
            kesukaran,
            rekomendasi
        };
    });

    const total = itemRows.length || 1;
    const pctL1 = Math.round((lvCounts.L1 / total) * 100);
    const pctL2 = Math.round((lvCounts.L2 / total) * 100);
    const pctL3 = Math.round((lvCounts.L3 / total) * 100);

    let balanceNote = 'Proporsi soal L1–L3 sudah seimbang (mengandung unsur penalaran HOTS).';
    let balanceTone = 'ok';
    if (itemRows.length === 0) {
        balanceNote = 'Tambahkan soal di Analisis Nilai atau Kisi-Kisi untuk melihat analisis kognitif.';
        balanceTone = 'neutral';
    } else if (pctL3 < 15) {
        balanceNote = `Proporsi soal Penalaran HOTS (L3 / C4–C6) masih ${pctL3}%. Disarankan minimal 20% agar melatih berpikir tingkat tinggi.`;
        balanceTone = 'warn';
    } else if (pctL1 > 65) {
        balanceNote = `Soal hafalan/pemahaman dasar (L1 / C1–C2) cukup dominan (${pctL1}%). Pertimbangkan meningkatkan porsi penerapan (L2).`;
        balanceTone = 'warn';
    }

    const hardestTop5 = itemRows
        .filter(r => r.pIndex !== null)
        .sort((a, b) => a.pIndex - b.pIndex)
        .slice(0, 5);

    return {
        totalItems: itemRows.length,
        lvCounts,
        pctL1,
        pctL2,
        pctL3,
        bloomCounts,
        soloCounts,
        mudahCnt,
        sedangCnt,
        sukarCnt,
        balanceNote,
        balanceTone,
        hardestTop5,
        itemRows
    };
}

function an74BuildTabKognitifHTML(paket, students, activeClass, school, sess) {
    const core = an74Core();
    const rep = an74ComputeCognitiveReport(paket, students);

    return `
        <!-- Dimensi 1: Keseimbangan Naskah Kognitif (Pra-Ujian) -->
        <div class="ks-ak68-sec-grid no-print" style="margin-bottom:16px;">
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row">
                            <h3>🧠 Sebaran Level Kognitif (L1–L3 & Bloom C1–C6)</h3>
                        </div>
                        <p>Mengukur keseimbangan naskah soal sebelum dan sesudah diujikan kepada siswa.</p>
                    </div>
                    <button type="button" class="ks-btn-outline" onclick="an74PrintKognitif()">
                        🖨️ Cetak Analisis Kognitif
                    </button>
                </div>

                <div class="an74-cog-bars">
                    ${[
                        { key: 'L1', pct: rep.pctL1, cnt: rep.lvCounts.L1, meta: AN74_LEVEL_META.L1 },
                        { key: 'L2', pct: rep.pctL2, cnt: rep.lvCounts.L2, meta: AN74_LEVEL_META.L2 },
                        { key: 'L3', pct: rep.pctL3, cnt: rep.lvCounts.L3, meta: AN74_LEVEL_META.L3 }
                    ].map(b => `
                        <div class="an74-bar-item">
                            <div class="an74-bar-head">
                                <span><strong>${b.meta.label}</strong></span>
                                <strong>${b.cnt} soal (${b.pct}%)</strong>
                            </div>
                            <div class="ks-att-pct-track" style="height:10px;">
                                <div class="ks-att-pct-fill" style="width:${b.pct}%; background:${b.meta.color};"></div>
                            </div>
                        </div>
                    `).join('')}
                </div>

                <div class="an74-bloom-pills">
                    ${AN74_BLOOM_LIST.map(b => `
                        <div class="an74-bloom-box">
                            <span>${b}</span>
                            <strong>${rep.bloomCounts[b] || 0}</strong>
                        </div>
                    `).join('')}
                </div>

                <div class="${rep.balanceTone === 'ok' ? 'ks-kur44-clean-banner' : 'ks-att-cross-alert'}" style="margin-top:12px; margin-bottom:0;">
                    ${rep.balanceTone === 'ok' ? '✅' : '💡'} <strong>Catatan Keseimbangan Soal:</strong> ${core.esc(rep.balanceNote)}
                </div>
            </section>

            <!-- Sebaran SOLO + Top 5 Soal Paling Banyak Salah -->
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row"><h3>🔥 Prioritas Pembahasan (Soal Tersulit)</h3></div>
                        <p>Otomatis membaca skor dari Analisis Nilai (${rep.mudahCnt} Mudah • ${rep.sedangCnt} Sedang • ${rep.sukarCnt} Sukar).</p>
                    </div>
                </div>

                ${rep.hardestTop5.length === 0 ? `
                    <div class="ks-pf-empty-box" style="padding:16px; margin-bottom:12px;">
                        Skor siswa belum diisi di <strong>Meja Analisis Nilai</strong>. Begitu skor terisi, peringkat soal paling banyak salah langsung muncul otomatis di sini.
                    </div>
                ` : `
                    <div class="ks-ak68-hist-list" style="margin-bottom:12px;">
                        ${rep.hardestTop5.map((it, idx) => `
                            <div class="ks-ak68-hist-item" style="border-left-color:${it.pIndex < 40 ? '#dc2626' : '#f59e0b'};">
                                <div style="display:flex; justify-content:space-between; gap:8px; align-items:center;">
                                    <strong>${idx + 1}. Soal No. #${it.noSoal} (${it.tipe} • ${it.bloom})</strong>
                                    <span class="${it.pIndex < 40 ? 'ks-sp55-alert-chip' : 'ks-dev-pill'}">Benar ${it.pIndex}% (${it.kesukaran})</span>
                                </div>
                                <div class="siswa-cell-sub" style="margin-top:3px;">TP: ${core.esc(it.tp)}</div>
                            </div>
                        `).join('')}
                    </div>
                `}

                <div class="ks-pf-subbox" style="margin-top:0;">
                    <div class="ks-pf-subbox-title" style="margin-bottom:6px;">📐 Sebaran Taksonomi SOLO</div>
                    <div style="display:flex; flex-wrap:wrap; gap:6px;">
                        ${AN74_SOLO_LIST.map(s => `
                            <span class="ks-group-chip">${s}: <strong>${rep.soloCounts[s] || 0}</strong></span>
                        `).join('')}
                    </div>
                </div>
            </section>
        </div>

        <!-- Dimensi 2: Tabel Lengkap Analisis Kualitas per Nomor Soal -->
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row"><h3>📊 Tabel Analisis Kognitif & Daya Serap per Butir Soal</h3></div>
                </div>
            </div>

            ${rep.itemRows.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:24px;">Belum ada butir soal untuk dianalisis.</div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:54px;" class="col-center">No</th>
                                <th style="width:72px;" class="col-center">Bentuk</th>
                                <th style="width:125px;" class="col-center">Level / Bloom</th>
                                <th style="width:125px;">SOLO</th>
                                <th>Tujuan Pembelajaran (TP)</th>
                                <th style="width:76px;" class="col-center">% Benar</th>
                                <th style="width:92px;" class="col-center">Kesukaran</th>
                                <th style="width:190px;">Rekomendasi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rep.itemRows.map(r => {
                                const lvM = AN74_LEVEL_META[r.level] || AN74_LEVEL_META.L1;
                                return `
                                    <tr>
                                        <td class="col-center"><strong>#${r.noSoal}</strong></td>
                                        <td class="col-center"><span class="an73-q-type type-${r.tipe.toLowerCase()}">${r.tipe}</span></td>
                                        <td class="col-center"><span class="an74-lv-pill ${lvM.cls}">${r.level} • ${r.bloom}</span></td>
                                        <td><small>${core.esc(r.solo)}</small></td>
                                        <td><small>${core.esc(r.tp)}</small></td>
                                        <td class="col-center"><strong>${r.pIndex !== null ? r.pIndex + '%' : '-'}</strong></td>
                                        <td class="col-center">
                                            ${r.kesukaran === 'Sukar'
                                                ? `<span class="ks-sp55-alert-chip">Sukar</span>`
                                                : (r.kesukaran === 'Mudah'
                                                    ? `<span class="ks-active-pill">Mudah</span>`
                                                    : `<span class="ks-group-chip">${r.kesukaran}</span>`)}
                                        </td>
                                        <td><small>${core.esc(r.rekomendasi)}</small></td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </section>
    `;
}

// =========================================================
// 6. TAB 4: TATA TERTIB UJIAN (TEMPLATE + 2 MODE CETAK HEMAT TINTA)
// =========================================================
function an74BuildTabTataTertibHTML(paket, activeClass, school, sess, isReadOnly) {
    const core = an74Core();
    const tt = an74EnsureTataTertib(paket);

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:14px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📜 Tata Tertib Pelaksanaan Asesmen / Ujian</h3>
                        <span class="ks-active-pill">2 Mode Cetak Hemat Tinta</span>
                    </div>
                    <p>Sesuaikan butir aturan untuk kelas Anda, lalu cetak sebagai <strong>Lembar Ringkas</strong> (ditempel di naskah soal) atau <strong>Poster Ruang</strong> (huruf besar untuk pintu/papan kelas).</p>
                </div>
                <div style="display:flex; gap:7px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-outline" onclick="an74PrintTataTertib('ringkas')">
                        🖨️ Cetak Mode Ringkas
                    </button>
                    <button type="button" class="ks-btn-primary" onclick="an74PrintTataTertib('poster')">
                        🖨️ Cetak Poster Ruang
                    </button>
                </div>
            </div>

            <form onsubmit="an74SimpanTataTertib(event)">
                <div class="form-group">
                    <label for="an74-tt-judul">Judul Dokumen Tata Tertib *</label>
                    <input type="text" id="an74-tt-judul" class="form-control" value="${core.esc(tt.judul)}" ${isReadOnly ? 'disabled' : ''} required>
                </div>

                <div class="ks-pf-grid-2">
                    <div class="form-group">
                        <label for="an74-tt-durasi">Alokasi Waktu Ujian</label>
                        <input type="text" id="an74-tt-durasi" class="form-control" value="${core.esc(tt.durasi)}" ${isReadOnly ? 'disabled' : ''}>
                    </div>
                    <div class="form-group">
                        <label for="an74-tt-alat">Alat Tulis yang Diizinkan</label>
                        <input type="text" id="an74-tt-alat" class="form-control" value="${core.esc(tt.alatTulis)}" ${isReadOnly ? 'disabled' : ''}>
                    </div>
                </div>

                <div class="form-group">
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:6px;">
                        <label style="margin:0;">Daftar Butir Tata Tertib (1 Baris = 1 Poin Aturan) *</label>
                        ${!isReadOnly ? `
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="an74ResetTataTertibTemplate()">
                                ↺ Gunakan Template Bawaan
                            </button>
                        ` : ''}
                    </div>
                    <textarea id="an74-tt-rules" class="form-control" rows="7" ${isReadOnly ? 'disabled' : ''} required>${core.esc((tt.rules || []).join('\n'))}</textarea>
                </div>

                <div class="form-group">
                    <label for="an74-tt-selesai">Ketentuan Bagi Siswa yang Selesai Lebih Awal</label>
                    <textarea id="an74-tt-selesai" class="form-control" rows="2" ${isReadOnly ? 'disabled' : ''}>${core.esc(tt.catatanSelesai || '')}</textarea>
                </div>

                ${!isReadOnly ? `
                    <div style="display:flex; justify-content:flex-end;">
                        <button type="submit" class="ks-btn-primary">💾 Simpan Tata Tertib Ujian</button>
                    </div>
                ` : ''}
            </form>
        </section>
    `;
}

function an74ResetTataTertibTemplate() {
    const ctx = an74GetActiveContext();
    if (!ctx || !ctx.paket) return;
    const def = an74GetDefaultTataTertib(ctx.paket);
    const setV = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
    setV('an74-tt-judul', def.judul);
    setV('an74-tt-durasi', def.durasi);
    setV('an74-tt-alat', def.alatTulis);
    setV('an74-tt-rules', def.rules.join('\n'));
    setV('an74-tt-selesai', def.catatanSelesai);
}

function an74SimpanTataTertib(event) {
    event.preventDefault();
    const ctx = an74GetActiveContext();
    if (!ctx || !ctx.paket) return;

    const rules = (document.getElementById('an74-tt-rules')?.value || '')
        .split('\n')
        .map(s => s.trim())
        .filter(Boolean);

    ctx.paket.tataTertib = {
        judul: (document.getElementById('an74-tt-judul')?.value || '').trim(),
        durasi: (document.getElementById('an74-tt-durasi')?.value || '').trim(),
        alatTulis: (document.getElementById('an74-tt-alat')?.value || '').trim(),
        catatanSelesai: (document.getElementById('an74-tt-selesai')?.value || '').trim(),
        rules,
        updatedAt: new Date().toISOString()
    };
    ctx.paket.updatedAt = new Date().toISOString();
    an74Core().saveClassPackages(ctx.classId, ctx.list);
    if (typeof showToast === 'function') showToast('📜 Tata Tertib Ujian disimpan & siap dicetak!', 'success');
    an74RefreshUI();
}

// =========================================================
// 7. MESIN CETAK PUTIH BERSIH HEMAT TINTA (TANPA KOP SURAT)
// =========================================================
function an74RunIsolatedPrint(innerHTML) {
    let stage = document.getElementById('an74-print-stage');
    if (!stage) {
        stage = document.createElement('div');
        stage.id = 'an74-print-stage';
        stage.className = 'an74-print-stage';
        document.body.appendChild(stage);
    }
    stage.innerHTML = innerHTML;

    document.body.classList.add('an74-printing');
    const cleanup = () => {
        document.body.classList.remove('an74-printing');
        window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1200);
}
window.an74RunIsolatedPrint = an74RunIsolatedPrint;

function an74BuildPrintSignBlock(activeClass, sess) {
    const core = an74Core();
    return `
        <div class="ks-pkg-print-sign" style="display:flex; margin-top:24px;">
            <div>
                <p>Guru ${core.esc(activeClass.namaKelas)},</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${core.esc(sess?.nama || 'Guru')}</strong>
            </div>
        </div>
    `;
}

function an74PrintKktp() {
    const ctx = an74GetActiveContext();
    if (!ctx || !ctx.paket) return;
    const core = an74Core();
    const cfg = an74EnsureKktp(ctx.paket);
    const jm = core.JENIS_ASESMEN[ctx.paket.jenis] || core.JENIS_ASESMEN.formatif;

    an74RunIsolatedPrint(`
        <div class="an74-print-doc">
            <h2>KRITERIA KETERCAPAIAN TUJUAN PEMBELAJARAN (KKTP)</h2>
            <p class="an74-print-meta">
                <strong>${core.esc(ctx.school.nama)}</strong> • ${core.esc(ctx.activeClass.namaKelas)} •
                Mata Pelajaran: <strong>${core.esc(ctx.paket.mapel)}</strong> • Semester ${core.esc(ctx.paket.semester || '1')}<br>
                Penilaian: <strong>${core.esc(jm.label)} — ${core.esc(ctx.paket.judul)}</strong> • Ambang Tuntas: <strong>≥ ${cfg.ambang}</strong>
            </p>

            ${cfg.mode !== 'rubrik' ? `
                <h3>A. Pendekatan Interval Nilai</h3>
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:100px;" class="col-center">Interval</th>
                            <th style="width:190px;">Ketercapaian</th>
                            <th>Tindak Lanjut</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${cfg.intervals.map(iv => `
                            <tr>
                                <td class="col-center"><strong>${iv.min} – ${iv.max}</strong></td>
                                <td>${core.esc(iv.label)}</td>
                                <td>${core.esc(iv.tindakLanjut)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            ` : ''}

            ${cfg.mode !== 'interval' ? `
                <h3 style="margin-top:14px;">B. Pendekatan Rubrik Deskriptif</h3>
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:130px;">Tingkat</th>
                            <th style="width:90px;" class="col-center">Rentang</th>
                            <th>Kriteria Ketercapaian</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${(cfg.rubrik || []).map(rb => `
                            <tr>
                                <td><strong>${core.esc(rb.tingkat)}</strong></td>
                                <td class="col-center">${core.esc(rb.rentang)}</td>
                                <td>${core.esc(rb.kriteria)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            ` : ''}

            ${an74BuildPrintSignBlock(ctx.activeClass, ctx.sess)}
        </div>
    `);
}

function an74PrintKisiKisi() {
    const ctx = an74GetActiveContext();
    if (!ctx || !ctx.paket) return;
    const core = an74Core();
    const kisiList = an74EnsureKisiFromQuestions(ctx.paket);
    const jm = core.JENIS_ASESMEN[ctx.paket.jenis] || core.JENIS_ASESMEN.formatif;

    an74RunIsolatedPrint(`
        <div class="an74-print-doc">
            <h2>KISI-KISI PENULISAN SOAL (${core.esc(jm.label.toUpperCase())})</h2>
            <p class="an74-print-meta">
                <strong>${core.esc(ctx.school.nama)}</strong> • ${core.esc(ctx.activeClass.namaKelas)} •
                Mata Pelajaran: <strong>${core.esc(ctx.paket.mapel)}</strong> • Semester ${core.esc(ctx.paket.semester || '1')}<br>
                Judul: <strong>${core.esc(ctx.paket.judul)}</strong> • Jumlah Soal: ${kisiList.length} • Max Skor: ${core.computeMaxSkor(ctx.paket)}
            </p>

            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:36px;" class="col-center">No</th>
                        <th>Tujuan Pembelajaran & Materi</th>
                        <th>Indikator Soal</th>
                        <th style="width:55px;" class="col-center">Bentuk</th>
                        <th style="width:76px;" class="col-center">Level/SOLO</th>
                        <th style="width:45px;" class="col-center">Bobot</th>
                    </tr>
                </thead>
                <tbody>
                    ${kisiList.map(k => `
                        <tr>
                            <td class="col-center"><strong>${k.noSoal}</strong></td>
                            <td><strong>${core.esc(k.tp || '-')}</strong>${k.materi ? `<br><small>${core.esc(k.materi)}</small>` : ''}</td>
                            <td>${core.esc(k.indikator || '-')}</td>
                            <td class="col-center">${core.esc(k.tipe)}</td>
                            <td class="col-center">${core.esc(k.level)} (${core.esc(k.kognitif)})<br><small>${core.esc(k.solo || '')}</small></td>
                            <td class="col-center">${k.bobot}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            ${an74BuildPrintSignBlock(ctx.activeClass, ctx.sess)}
        </div>
    `);
}

function an74PrintKognitif() {
    const ctx = an74GetActiveContext();
    if (!ctx || !ctx.paket) return;
    const core = an74Core();
    const rep = an74ComputeCognitiveReport(ctx.paket, ctx.students);
    const jm = core.JENIS_ASESMEN[ctx.paket.jenis] || core.JENIS_ASESMEN.formatif;

    an74RunIsolatedPrint(`
        <div class="an74-print-doc">
            <h2>ANALISIS KOGNITIF & KUALITAS BUTIR SOAL</h2>
            <p class="an74-print-meta">
                <strong>${core.esc(ctx.school.nama)}</strong> • ${core.esc(ctx.activeClass.namaKelas)} •
                ${core.esc(ctx.paket.mapel)} (${core.esc(jm.label)}: ${core.esc(ctx.paket.judul)})<br>
                Sebaran Kognitif: <strong>L1: ${rep.lvCounts.L1} (${rep.pctL1}%)</strong> |
                <strong>L2: ${rep.lvCounts.L2} (${rep.pctL2}%)</strong> |
                <strong>L3 HOTS: ${rep.lvCounts.L3} (${rep.pctL3}%)</strong>
            </p>
            <p style="font-size:8.8pt; margin:0 0 10px;">Catatan Keseimbangan: ${core.esc(rep.balanceNote)}</p>

            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:36px;" class="col-center">No</th>
                        <th style="width:52px;" class="col-center">Bentuk</th>
                        <th style="width:74px;" class="col-center">Kognitif</th>
                        <th style="width:92px;">SOLO</th>
                        <th>Tujuan Pembelajaran</th>
                        <th style="width:56px;" class="col-center">% Benar</th>
                        <th style="width:68px;" class="col-center">Kesukaran</th>
                        <th style="width:130px;">Rekomendasi</th>
                    </tr>
                </thead>
                <tbody>
                    ${rep.itemRows.map(r => `
                        <tr>
                            <td class="col-center">${r.noSoal}</td>
                            <td class="col-center">${r.tipe}</td>
                            <td class="col-center">${r.level} (${r.bloom})</td>
                            <td><small>${core.esc(r.solo)}</small></td>
                            <td><small>${core.esc(r.tp)}</small></td>
                            <td class="col-center">${r.pIndex !== null ? r.pIndex + '%' : '-'}</td>
                            <td class="col-center">${r.kesukaran}</td>
                            <td><small>${core.esc(r.rekomendasi)}</small></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            ${an74BuildPrintSignBlock(ctx.activeClass, ctx.sess)}
        </div>
    `);
}

function an74PrintTataTertib(mode = 'ringkas') {
    const ctx = an74GetActiveContext();
    if (!ctx || !ctx.paket) return;
    const core = an74Core();
    const tt = an74EnsureTataTertib(ctx.paket);
    const isPoster = mode === 'poster';

    an74RunIsolatedPrint(`
        <div class="an74-print-doc ${isPoster ? 'is-poster-mode' : 'is-ringkas-mode'}">
            <h2>${core.esc(tt.judul)}</h2>
            <p class="an74-print-meta">
                <strong>${core.esc(ctx.school.nama)}</strong> • ${core.esc(ctx.activeClass.namaKelas)} •
                ${core.esc(ctx.paket.mapel)} — ${core.esc(ctx.paket.judul)}<br>
                Waktu: <strong>${core.esc(tt.durasi || '-')}</strong> • Alat Tulis: <strong>${core.esc(tt.alatTulis || '-')}</strong>
            </p>

            <ol class="an74-print-rules-ol">
                ${(tt.rules || []).map(r => `<li>${core.esc(r)}</li>`).join('')}
            </ol>

            ${tt.catatanSelesai ? `
                <div class="an74-print-note-box">
                    <strong>Ketentuan Selesai Lebih Awal:</strong> ${core.esc(tt.catatanSelesai)}
                </div>
            ` : ''}

            ${an74BuildPrintSignBlock(ctx.activeClass, ctx.sess)}
        </div>
    `);
}

// =========================================================
// 8. NAVIGASI, CONTEXT HELPER & REGISTRASI ROUTER
// =========================================================
function an74GetActiveContext() {
    const core = an74Core();
    if (!core) return null;
    const sess = core.getSession();
    if (!sess) return null;
    const { school, allowedClasses } = core.getSchoolAndClasses(sess);
    const classId = window._an74State.selectedClassId;
    const activeClass = allowedClasses.find(c => c.id === classId) || { id: classId, namaKelas: 'Kelas' };
    const list = core.getClassPackages(classId);
    const paket = list.find(p => p.id === window._an74State.selectedPaketId) || null;
    const students = core.getStudentsForClass(classId);
    return { sess, school, activeClass, classId, list, paket, students };
}

function an74SwitchClass(classId) {
    window._an74State.selectedClassId = classId;
    window._an74State.selectedPaketId = '';
    an74RefreshUI();
}

function an74SelectPaket(paketId) {
    window._an74State.selectedPaketId = paketId;
    an74RefreshUI();
}

function an74SetFilterJenis(val) {
    window._an74State.filterJenis = val;
    an74RefreshUI();
}

function an74SwitchTab(tabId) {
    window._an74State.activeTab = tabId;
    an74RefreshUI();
}

function an74RefreshUI() {
    renderHalamanPerangkatAsesmen();
}
window.an74RefreshUI = an74RefreshUI;
window.an74EnsureKktp = an74EnsureKktp;
window.an74EnsureKisiFromQuestions = an74EnsureKisiFromQuestions;
window.an74ComputeCognitiveReport = an74ComputeCognitiveReport;

function an74HandlePerangkatRoute(path) {
    if (!path) return false;
    if (path === '/guru/perangkat-asesmen' || path.startsWith('/guru/perangkat-asesmen/')) {
        const rest = path.slice('/guru/perangkat-asesmen'.length).replace(/^\/+/, '');
        const parts = rest.split('/').filter(Boolean);
        return renderHalamanPerangkatAsesmen(parts[0] || '', parts[1] || '');
    }
    return false;
}
window.an74HandlePerangkatRoute = an74HandlePerangkatRoute;

window.addEventListener('hashchange', (event) => {
    const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
    if (p === '/guru/perangkat-asesmen' || p.startsWith('/guru/perangkat-asesmen/')) {
        event.stopImmediatePropagation();
        an74HandlePerangkatRoute(p);
    }
}, true);

window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isAn74Wrapped) {
        const origRoute = window.handleRouteChange;
        window.handleRouteChange = function (...args) {
            const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
            if (p === '/guru/perangkat-asesmen' || p.startsWith('/guru/perangkat-asesmen/')) {
                return an74HandlePerangkatRoute(p);
            }
            return origRoute.apply(this, args);
        };
        window.handleRouteChange._isAn74Wrapped = true;
    }

    setTimeout(() => {
        const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
        if (p === '/guru/perangkat-asesmen' || p.startsWith('/guru/perangkat-asesmen/')) {
            an74HandlePerangkatRoute(p);
        }
    }, 350);
});