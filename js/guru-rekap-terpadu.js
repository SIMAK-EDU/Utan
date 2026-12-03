/* =========================================================
   TAHAP 95.1: REKAP PENILAIAN AKADEMIK TUNGGAL (FIXED-COLUMN)
   (js/guru-rekap-terpadu.js)
   - MENGGANTIKAN TAMPILAN LAMA DI #/guru/rekap-penilaian (ANTI DOBEL)
   - MODE 1 (DEFAULT): FOKUS PER MAPEL -> KOLOM TETAP SESUAI SKEMA BOBOT
   - MODE 2: LEGER SEMUA MAPEL (HEADER KODE SINGKAT + STICKY KIRI-KANAN)
   - TAB 3: DAFTAR SESI VERTIKAL (FILTER BULAN, MAPEL & SUMBER)
   - KLIK ANGKA NILAI -> MODAL RIWAYAT PENILAIAN + FILTER KATEGORI
   - DUAL-ENTRY: INPUT MANUAL BACKDATE + UBAH TANGGAL ASESMEN ONLINE
   - CETAK LEGAL PUTIH HEMAT TINTA (MENGIKUTI MODE AKTIF, TANPA KOP)
   ========================================================= */

(function initRekapPenilaianTerpaduTahap95_1() {
    if (window._rt95Initialized) return;
    window._rt95Initialized = true;

    const REKAP_KEY     = 'guru_rekap_tanggal_v1';
    const OVERRIDES_KEY = 'guru_rekap_overrides_v1';
    const CBT_TESTS_KEY = 'guru_cbt_tests_v1';

    const DEFAULT_MAPELS = [
        'Bahasa Indonesia',
        'Matematika',
        'IPAS',
        'Pendidikan Pancasila',
        'PAI & Budi Pekerti',
        'PJOK',
        'Seni Budaya',
        'Bahasa Inggris'
    ];

    const MAPEL_ABBR_MAP = {
        'bahasa indonesia': 'B.IND',
        'matematika': 'MTK',
        'ipas': 'IPAS',
        'ipa': 'IPA',
        'ips': 'IPS',
        'pendidikan pancasila': 'PANC',
        'ppkn': 'PPKN',
        'pkn': 'PKN',
        'pai & budi pekerti': 'PAI',
        'pendidikan agama islam': 'PAI',
        'pai': 'PAI',
        'pjok': 'PJOK',
        'seni budaya': 'SBDP',
        'sbdp': 'SBDP',
        'seni rupa': 'S.RUPA',
        'seni musik': 'S.MUSIK',
        'bahasa inggris': 'B.ING',
        'muatan lokal': 'MULOK',
        'mulok': 'MULOK'
    };

    const DEFAULT_WEIGHT_CONFIG = {
        mode: 'kurmer', // 'kurmer' | 'pk7030'
        kurmer: { formatif: 30, sumatif: 30, sts: 20, sas: 20 },
        pk7030: { pengetahuan: 70, keterampilan: 30 },
        policy: 'max'   // 'max' | 'avg' | 'kktp'
    };

    const state = {
        selectedClassId: '',
        activeViewTab: 'mapel',     // 'mapel' (Mode 1) | 'leger' (Mode 2) | 'sesi' (Daftar Vertikal)
        selectedMapel: '',
        filterMonth: 'all',         // 'all' | 'YYYY-MM'
        filterSesiMapel: 'all',
        filterSource: 'all',        // 'all' | 'manual' | 'online'
        lastMountSig: '',
        mountTimer: 0
    };
    window._rt95State = state;

    // =========================================================
    // 1. INJEKSI CSS MANDIRI (SEMBUNYIKAN PANEL LAMA + FIXED COLUMN)
    // =========================================================
    function ensureStyles() {
        if (document.getElementById('rt95-terpadu-css')) return;
        const style = document.createElement('style');
        style.id = 'rt95-terpadu-css';
        style.textContent = `
            /* Jadikan Rekap Terpadu sebagai tampilan tunggal di #/guru/rekap-penilaian */
            [data-rt95-host="1"] > :not(#rt95-terpadu-root):not(header):not(.ks-setor-topbar):not(.topbar):not(.navbar):not(nav) {
                display: none !important;
            }

            #rt95-terpadu-root {
                max-width: 1280px;
                margin: 0 auto 24px;
            }
            .rt95-shell-card {
                padding: 16px 18px;
                border-radius: 16px;
                background: #ffffff;
                border: 1.5px solid #cbd5e1;
                box-shadow: 0 6px 22px rgba(15, 23, 42, 0.06);
            }
            .rt95-head {
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                gap: 12px;
                flex-wrap: wrap;
                padding-bottom: 12px;
                margin-bottom: 12px;
                border-bottom: 1px solid #e2e8f0;
            }
            .rt95-head h2 {
                margin: 4px 0 3px;
                font-size: 1.12rem;
                color: #0f172a;
            }
            .rt95-head-actions {
                display: flex;
                gap: 7px;
                flex-wrap: wrap;
                align-items: center;
            }

            .rt95-kpi-strip {
                display: grid;
                grid-template-columns: repeat(4, minmax(0, 1fr));
                gap: 9px;
                margin-bottom: 12px;
            }
            .rt95-kpi {
                padding: 9px 12px;
                border-radius: 11px;
                border: 1px solid #e2e8f0;
                background: #f8fafc;
            }
            .rt95-kpi span   { display: block; font-size: 0.7rem; color: #64748b; font-weight: 700; }
            .rt95-kpi strong { display: block; font-size: 1.05rem; color: #0f172a; margin-top: 2px; }
            .rt95-kpi small  { display: block; font-size: 0.69rem; color: #475569; margin-top: 2px; }

            .rt95-toolbar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                flex-wrap: wrap;
                margin-bottom: 10px;
                padding: 9px 12px;
                border-radius: 12px;
                background: #f8fafc;
                border: 1px solid #e2e8f0;
            }
            .rt95-tabs {
                display: flex;
                gap: 6px;
                flex-wrap: wrap;
            }
            .rt95-tab {
                padding: 6px 12px;
                border-radius: 9px;
                border: 1.5px solid #cbd5e1;
                background: #ffffff;
                color: #334155;
                font-size: 0.79rem;
                font-weight: 700;
                cursor: pointer;
                transition: all 0.13s ease;
            }
            .rt95-tab:hover { border-color: #93c5fd; background: #eff6ff; }
            .rt95-tab.active {
                background: #0f172a;
                border-color: #0f172a;
                color: #ffffff;
            }
            .rt95-filters {
                display: flex;
                gap: 7px;
                flex-wrap: wrap;
                align-items: center;
            }
            .rt95-filters select {
                padding: 5px 9px;
                border-radius: 8px;
                border: 1px solid #cbd5e1;
                background: #ffffff;
                font-size: 0.78rem;
                color: #0f172a;
            }

            /* Bar Pil Mapel untuk Mode 1 Fokus Mapel */
            .rt95-mapel-bar {
                display: flex;
                gap: 6px;
                flex-wrap: wrap;
                align-items: center;
                margin-bottom: 11px;
            }
            .rt95-mapel-pill {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                padding: 5px 11px;
                border-radius: 999px;
                border: 1.5px solid #cbd5e1;
                background: #ffffff;
                color: #334155;
                font-size: 0.76rem;
                font-weight: 700;
                cursor: pointer;
            }
            .rt95-mapel-pill:hover { border-color: #60a5fa; background: #eff6ff; }
            .rt95-mapel-pill.active {
                background: #2563eb;
                border-color: #2563eb;
                color: #ffffff;
            }
            .rt95-mapel-pill em {
                font-style: normal;
                padding: 1px 6px;
                border-radius: 999px;
                font-size: 0.66rem;
                background: rgba(148, 163, 184, 0.24);
            }
            .rt95-mapel-pill.active em { background: rgba(255, 255, 255, 0.24); }

            /* Tabel Fixed-Column & Leger Sticky Kiri-Kanan */
            .rt95-matrix-wrap {
                overflow-x: auto;
                border-radius: 12px;
                border: 1px solid #cbd5e1;
                background: #ffffff;
            }
            .rt95-table {
                width: 100%;
                border-collapse: collapse;
                font-size: 0.81rem;
            }
            .rt95-table th, .rt95-table td {
                padding: 7px 8px;
                border-bottom: 1px solid #e2e8f0;
                border-right: 1px solid #f1f5f9;
                vertical-align: middle;
            }
            .rt95-table thead th {
                background: #f1f5f9;
                color: #1e293b;
                font-weight: 800;
                font-size: 0.74rem;
                position: sticky;
                top: 0;
                z-index: 2;
                white-space: nowrap;
            }
            .rt95-table th.col-sticky-left, .rt95-table td.col-sticky-left {
                position: sticky;
                left: 0;
                z-index: 3;
                background: #ffffff;
                border-right: 1.5px solid #cbd5e1;
                min-width: 175px;
            }
            .rt95-table thead th.col-sticky-left {
                background: #f1f5f9;
                z-index: 5;
            }
            .rt95-table th.col-sticky-right, .rt95-table td.col-sticky-right {
                position: sticky;
                right: 0;
                z-index: 3;
                background: #f8faff;
                border-left: 1.5px solid #c7d2fe;
                min-width: 86px;
            }
            .rt95-table thead th.col-sticky-right {
                background: #e0e7ff;
                color: #312e81;
                z-index: 5;
            }
            .rt95-table tbody tr:hover td { background: #f8fbff; }
            .rt95-table tbody tr:hover td.col-sticky-left { background: #f8fbff; }
            .rt95-table tbody tr:hover td.col-sticky-right { background: #eef2ff; }
            .rt95-col-fixed-score {
                width: 96px;
                min-width: 84px;
                text-align: center;
            }

            /* Tombol Nilai Klik -> Riwayat */
            .rt95-score-btn {
                display: inline-flex;
                flex-direction: column;
                align-items: center;
                justify-content: center;
                min-width: 56px;
                padding: 4px 8px;
                border-radius: 9px;
                border: 1.5px solid #bfdbfe;
                background: #eff6ff;
                color: #1e3a8a;
                cursor: pointer;
                transition: transform 0.12s ease, box-shadow 0.12s ease;
            }
            .rt95-score-btn:hover {
                transform: translateY(-1px);
                box-shadow: 0 3px 10px rgba(37, 99, 235, 0.18);
                border-color: #2563eb;
            }
            .rt95-score-btn strong { font-size: 0.91rem; line-height: 1.1; }
            .rt95-score-btn small  { font-size: 0.62rem; opacity: 0.82; margin-top: 1px; white-space: nowrap; }
            .rt95-score-btn.is-tuntas { background: #ecfdf5; border-color: #86efac; color: #065f46; }
            .rt95-score-btn.is-bimbing { background: #fef2f2; border-color: #fca5a5; color: #991b1b; }
            .rt95-score-btn.is-empty {
                background: #f8fafc;
                border: 1px dashed #cbd5e1;
                color: #94a3b8;
                min-width: 44px;
                padding: 5px 8px;
            }

            .rt95-final-btn {
                display: inline-flex;
                flex-direction: column;
                align-items: center;
                min-width: 62px;
                padding: 4px 9px;
                border-radius: 9px;
                border: 1.5px solid #6366f1;
                background: linear-gradient(135deg, #eef2ff 0%, #eff6ff 100%);
                color: #312e81;
                cursor: pointer;
                font-weight: 800;
            }
            .rt95-final-btn:hover {
                background: #e0e7ff;
                box-shadow: 0 3px 10px rgba(79, 70, 229, 0.18);
            }
            .rt95-final-btn strong { font-size: 0.94rem; line-height: 1.1; }
            .rt95-final-btn small  { font-size: 0.61rem; font-weight: 700; color: #4338ca; }

            .rt95-src-badge {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                padding: 2px 8px;
                border-radius: 999px;
                font-size: 0.68rem;
                font-weight: 800;
                white-space: nowrap;
            }
            .rt95-src-badge.is-manual { background: #fef3c7; color: #92400e; border: 1px solid #fcd34d; }
            .rt95-src-badge.is-online { background: #dbeafe; color: #1d4ed8; border: 1px solid #93c5fd; }

            /* Pintasan Ringkas di Halaman Analisis Nilai */
            #rt95-analisis-toggle-wrap {
                margin: 0 0 12px;
            }
            .rt95-analisis-banner {
                padding: 10px 14px;
                border-radius: 13px;
                background: linear-gradient(135deg, #eff6ff 0%, #f5f3ff 100%);
                border: 1.5px solid #a5b4fc;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                flex-wrap: wrap;
            }

            /* Modal Form & History */
            .rt95-form-grid {
                display: grid;
                grid-template-columns: repeat(2, minmax(0, 1fr));
                gap: 9px;
                margin-bottom: 10px;
            }
            .rt95-form-group label {
                display: block;
                font-size: 0.74rem;
                font-weight: 700;
                color: #334155;
                margin-bottom: 3px;
            }
            .rt95-num-inp {
                width: 78px !important;
                text-align: center;
                font-weight: 800;
                padding: 4px 6px !important;
            }
            .rt95-hist-item {
                padding: 10px 12px;
                border-radius: 11px;
                border: 1px solid #e2e8f0;
                background: #f8fafc;
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                flex-wrap: wrap;
            }
            .rt95-formula-box {
                padding: 10px 13px;
                border-radius: 11px;
                background: #eff6ff;
                border: 1.5px solid #93c5fd;
                font-size: 0.8rem;
                color: #1e3a8a;
            }
            @media (max-width: 780px) {
                .rt95-kpi-strip { grid-template-columns: repeat(2, 1fr); }
                .rt95-form-grid { grid-template-columns: 1fr; }
            }
        `;
        document.head.appendChild(style);
    }

    // =========================================================
    // 2. HELPER DATA, SINGKATAN MAPEL, BULAN & CLOUD FLUSH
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
        return (String(window.location.hash || '').replace(/^#/, '').split('?')[0] || '/').trim();
    }

    function todayISO() {
        const d = new Date();
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    }

    function formatTanggalId(iso) {
        const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return String(iso || '-');
        const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        return `${parseInt(m[3], 10)} ${bln[parseInt(m[2], 10) - 1] || m[2]} ${m[1]}`;
    }

    function formatMonthId(ym) {
        const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
        if (!m) return ym || '-';
        const bln = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
        return `${bln[parseInt(m[2], 10) - 1] || m[2]} ${m[1]}`;
    }

    function getMapelShortCode(mapel) {
        const raw = String(mapel || '').trim();
        const low = raw.toLowerCase();
        if (MAPEL_ABBR_MAP[low]) return MAPEL_ABBR_MAP[low];
        for (const [k, v] of Object.entries(MAPEL_ABBR_MAP)) {
            if (low.includes(k)) return v;
        }
        const words = raw.split(/\s+/).filter(Boolean);
        if (words.length >= 2) {
            return (words[0].slice(0, 2) + '.' + words[1].slice(0, 3)).toUpperCase();
        }
        return raw.slice(0, 5).toUpperCase();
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

    function triggerGentleCloudPush() {
        try {
            const hosts = [window.PortalCloudDB, window.EduCloudSync, window.CloudSync];
            const names = ['flush', 'pushNow', 'pushToCloud', 'syncNow', 'saveToCloud'];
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

    function getAllTests() {
        if (typeof window.bk78GetAllTests === 'function') return window.bk78GetAllTests();
        const arr = readRaw(CBT_TESTS_KEY, []);
        return Array.isArray(arr) ? arr : [];
    }

    function saveAllTests(arr) {
        if (typeof window.bk78SaveAllTests === 'function') {
            window.bk78SaveAllTests(arr);
            return;
        }
        writeRaw(CBT_TESTS_KEY, arr);
    }

    function getTeacherContext() {
        const c = core();
        if (!c) return null;
        const sess = c.getSession();
        if (!sess) return null;
        const { school, allowedClasses, isGuruMapel } = c.getSchoolAndClasses(sess);
        if (!allowedClasses || allowedClasses.length === 0) return null;

        const idSet = new Set(allowedClasses.map(cl => String(cl.id)));
        if (!state.selectedClassId || !idSet.has(String(state.selectedClassId))) {
            state.selectedClassId = allowedClasses[0].id;
        }
        const activeClass = allowedClasses.find(cl => String(cl.id) === String(state.selectedClassId)) || allowedClasses[0];
        const students = c.getStudentsForClass(activeClass.id) || [];
        return { sess, school, allowedClasses, activeClass, students, isGuruMapel, isReadOnly: c.isReadOnly() };
    }

    // =========================================================
    // 3. BUKU INDUK TERPADU: SINKRON ONLINE + MANUAL & BOBOT
    // =========================================================
    function getNormalizedWeightConfig(ledger) {
        const wc = ledger?.weightConfig || {};
        return {
            mode: wc.mode === 'pk7030' ? 'pk7030' : 'kurmer',
            kurmer: {
                formatif: Number(wc.kurmer?.formatif ?? DEFAULT_WEIGHT_CONFIG.kurmer.formatif),
                sumatif: Number(wc.kurmer?.sumatif ?? DEFAULT_WEIGHT_CONFIG.kurmer.sumatif),
                sts: Number(wc.kurmer?.sts ?? DEFAULT_WEIGHT_CONFIG.kurmer.sts),
                sas: Number(wc.kurmer?.sas ?? DEFAULT_WEIGHT_CONFIG.kurmer.sas)
            },
            pk7030: {
                pengetahuan: Number(wc.pk7030?.pengetahuan ?? DEFAULT_WEIGHT_CONFIG.pk7030.pengetahuan),
                keterampilan: Number(wc.pk7030?.keterampilan ?? DEFAULT_WEIGHT_CONFIG.pk7030.keterampilan)
            },
            policy: ['max', 'avg', 'kktp'].includes(wc.policy || ledger?.policy) ? (wc.policy || ledger?.policy) : 'max'
        };
    }

    function getActiveCategoryDefs(weightConfig) {
        if (weightConfig.mode === 'pk7030') {
            return [
                { key: 'pengetahuan', label: 'Pengetahuan', shortLabel: 'Pengetahuan', weight: weightConfig.pk7030.pengetahuan },
                { key: 'keterampilan', label: 'Keterampilan', shortLabel: 'Keterampilan', weight: weightConfig.pk7030.keterampilan }
            ];
        }
        return [
            { key: 'formatif', label: 'Formatif', shortLabel: 'Formatif', weight: weightConfig.kurmer.formatif },
            { key: 'sumatif', label: 'Sumatif', shortLabel: 'Sumatif', weight: weightConfig.kurmer.sumatif },
            { key: 'sts', label: 'STS / PTS', shortLabel: 'STS', weight: weightConfig.kurmer.sts },
            { key: 'sas', label: 'SAS / PAS', shortLabel: 'SAS', weight: weightConfig.kurmer.sas }
        ];
    }

    function classifyCategory(entry) {
        const j = String(entry?.jenis || 'formatif').toLowerCase().trim();
        const r = String(entry?.ranah || '').toLowerCase().trim();
        const isSkill = r === 'keterampilan' || /keterampilan|praktik|proyek|produk|portofolio|unjuk/i.test(j);

        let kurmerCat = 'formatif';
        if (j === 'sas' || j === 'pas' || j === 'uas' || j.includes('akhir')) kurmerCat = 'sas';
        else if (j === 'sts' || j === 'pts' || j === 'uts' || j.includes('tengah')) kurmerCat = 'sts';
        else if (j === 'sumatif' || j.includes('sumatif') || j === 'uh' || j.includes('lingkup')) kurmerCat = 'sumatif';
        else kurmerCat = 'formatif';

        return { kurmerCat, pkCat: isSkill ? 'keterampilan' : 'pengetahuan' };
    }

    function getEntryActiveCategoryKey(entry, weightConfig) {
        const cat = classifyCategory(entry);
        return weightConfig.mode === 'pk7030' ? cat.pkCat : cat.kurmerCat;
    }

    function computeEffectiveScore(gradeObj, kktp, policy) {
        if (!gradeObj || typeof gradeObj !== 'object') return null;
        if (gradeObj.manualOverride !== null && gradeObj.manualOverride !== undefined && gradeObj.manualOverride !== '') {
            return Number(gradeObj.manualOverride);
        }
        const orig = (gradeObj.orig !== null && gradeObj.orig !== undefined && gradeObj.orig !== '')
            ? Number(gradeObj.orig)
            : ((gradeObj.final !== null && gradeObj.final !== undefined && gradeObj.final !== '') ? Number(gradeObj.final) : null);
        const rem = (gradeObj.remedial !== null && gradeObj.remedial !== undefined && gradeObj.remedial !== '')
            ? Number(gradeObj.remedial)
            : null;

        if (orig === null && rem === null) return null;
        if (orig === null) return rem;
        if (rem === null) return orig;

        const cap = Number(kktp) || 75;
        if (policy === 'kktp') return Math.round(Math.max(orig, Math.min(rem, cap)));
        if (policy === 'avg') return Math.round((orig + rem) / 2);
        return Math.round(Math.max(orig, rem));
    }

    function loadAndSyncClassLedger(classId, students) {
        const allLedgers = readRaw(REKAP_KEY, {});
        const ledger = (allLedgers && typeof allLedgers === 'object' && allLedgers[classId])
            ? allLedgers[classId]
            : { entries: [], policy: 'max', weightConfig: { ...DEFAULT_WEIGHT_CONFIG } };

        if (!Array.isArray(ledger.entries)) ledger.entries = [];
        const weightConfig = getNormalizedWeightConfig(ledger);
        ledger.weightConfig = weightConfig;
        ledger.policy = weightConfig.policy;

        const overrides = (readRaw(OVERRIDES_KEY, {})?.[classId]) || {};
        const c = core();
        const pakets = c ? (c.getClassPackages(classId) || []) : [];
        const tests = getAllTests();
        const testsByPaketId = new Map();
        tests.forEach(t => {
            if (t?.paketId) testsByPaketId.set(t.paketId, t);
            if (t?.id) testsByPaketId.set(t.id, t);
        });

        let dirty = false;

        pakets.forEach(paket => {
            if (!paket || !paket.id) return;
            const linkedTest = testsByPaketId.get(paket.linkedCbtTestId) || testsByPaketId.get(paket.id) || null;
            const qs = paket.questions || [];
            const scores = paket.scores || {};
            const subs = linkedTest?.submissions || {};
            const isPool = Boolean(linkedTest?.poolConfig?.enabled);

            const computedGrades = {};
            let hasAnyScore = false;

            students.forEach(sw => {
                const row = scores[sw.id] || {};
                const sub = subs[sw.id];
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

                let origVal = null;
                if (any && max > 0) origVal = Math.round((earned * 100) / max);
                else if (sub && sub.nilai !== undefined && sub.nilai !== null) {
                    origVal = Math.round(Number(sub.nilai) || 0);
                    pend = Number(sub.essayPendingCount) || 0;
                }

                const ov = overrides[`${paket.id}::${sw.id}`];
                if (origVal !== null || ov) {
                    hasAnyScore = true;
                    computedGrades[sw.id] = {
                        orig: origVal,
                        pendingEssay: pend,
                        manualOverride: ov?.nilai ?? null,
                        overrideNote: ov?.note || ''
                    };
                }
            });

            if (!hasAnyScore && !linkedTest) return;

            let entry = ledger.entries.find(e => e.sourcePaketId === paket.id);
            const resolvedDate = String(
                (entry?.customDateLocked ? entry.tanggalAsesmen : '') ||
                linkedTest?.tanggal ||
                paket.tanggal ||
                todayISO()
            ).slice(0, 10);

            if (!entry) {
                entry = {
                    id: `onl_${paket.id}`,
                    sourcePaketId: paket.id,
                    sourceType: 'online',
                    linkedCbtTestId: linkedTest?.id || paket.linkedCbtTestId || '',
                    tanggalAsesmen: resolvedDate,
                    mapel: paket.mapel || linkedTest?.mapel || 'Umum',
                    jenis: String(paket.jenis || linkedTest?.jenis || 'formatif').toLowerCase(),
                    ranah: String(paket.ranah || 'pengetahuan').toLowerCase(),
                    judul: paket.judul || linkedTest?.judul || 'Asesmen Online',
                    kktpAmbang: Number(paket.kktpAmbang || linkedTest?.kktpAmbang) || 75,
                    grades: {},
                    syncedAt: new Date().toISOString()
                };
                ledger.entries.push(entry);
                dirty = true;
            } else {
                if (!entry.sourceType) entry.sourceType = 'online';
                if (!entry.customDateLocked && entry.tanggalAsesmen !== resolvedDate) {
                    entry.tanggalAsesmen = resolvedDate;
                    dirty = true;
                }
                if (linkedTest?.id && entry.linkedCbtTestId !== linkedTest.id) {
                    entry.linkedCbtTestId = linkedTest.id;
                    dirty = true;
                }
            }

            if (!entry.grades) entry.grades = {};
            students.forEach(sw => {
                const cg = computedGrades[sw.id];
                if (!cg) return;
                const prev = entry.grades[sw.id] || {};
                const nextObj = {
                    ...prev,
                    orig: cg.orig !== null ? cg.orig : (prev.orig ?? null),
                    pendingEssay: cg.pendingEssay,
                    manualOverride: cg.manualOverride !== null ? cg.manualOverride : (prev.manualOverride ?? null),
                    overrideNote: cg.overrideNote || prev.overrideNote || ''
                };
                nextObj.final = computeEffectiveScore(nextObj, entry.kktpAmbang, weightConfig.policy);
                if (prev.orig !== nextObj.orig || prev.final !== nextObj.final || prev.pendingEssay !== nextObj.pendingEssay) {
                    entry.grades[sw.id] = nextObj;
                    dirty = true;
                }
            });
        });

        ledger.entries.forEach(e => {
            if (!e.sourceType) e.sourceType = e.sourcePaketId ? 'online' : 'manual';
            if (!e.ranah) e.ranah = /keterampilan|praktik|proyek/i.test(String(e.jenis || '')) ? 'keterampilan' : 'pengetahuan';
            if (!e.grades) e.grades = {};
            Object.keys(e.grades).forEach(sid => {
                const g = e.grades[sid];
                if (!g) return;
                const eff = computeEffectiveScore(g, e.kktpAmbang, weightConfig.policy);
                if (g.final !== eff) {
                    g.final = eff;
                    dirty = true;
                }
            });
        });

        ledger.entries.sort((a, b) => String(b.tanggalAsesmen || '').localeCompare(String(a.tanggalAsesmen || '')));

        if (dirty) {
            allLedgers[classId] = ledger;
            writeRaw(REKAP_KEY, allLedgers);
        }
        return { allLedgers, ledger, weightConfig };
    }

    function saveClassLedger(classId, ledger) {
        const allLedgers = readRaw(REKAP_KEY, {});
        allLedgers[classId] = ledger;
        writeRaw(REKAP_KEY, allLedgers);
        triggerGentleCloudPush();
        state.lastMountSig = '';
    }

    // =========================================================
    // 4. MESIN HITUNG FIXED-COLUMN (MODE 1) & LEGER (MODE 2)
    // =========================================================
    function computeWeightedGrade(items, weightConfig) {
        const catDefs = getActiveCategoryDefs(weightConfig);
        if (!items || items.length === 0) {
            return {
                finalValue: null,
                simpleAvg: null,
                activeWeightTotal: 0,
                mode: weightConfig.mode,
                breakdown: catDefs.map(d => ({ ...d, count: 0, avg: null, exactAvg: null, contrib: 0 }))
            };
        }

        const simpleAvg = Math.round((items.reduce((s, it) => s + it.nilai, 0) / items.length) * 10) / 10;
        const bucketMap = new Map(catDefs.map(d => [d.key, { ...d, vals: [] }]));

        items.forEach(it => {
            const k = getEntryActiveCategoryKey(it.entry, weightConfig);
            const b = bucketMap.get(k);
            if (b) b.vals.push(it.nilai);
        });

        let weightedSum = 0;
        let activeWeightTotal = 0;
        const breakdown = [];

        catDefs.forEach(d => {
            const b = bucketMap.get(d.key);
            if (!b || b.vals.length === 0) {
                breakdown.push({ ...d, count: 0, avg: null, exactAvg: null, contrib: 0 });
                return;
            }
            const exactAvg = Math.round((b.vals.reduce((a, c) => a + c, 0) / b.vals.length) * 10) / 10;
            const avg = Math.round(exactAvg);
            if (b.weight > 0) {
                weightedSum += exactAvg * b.weight;
                activeWeightTotal += b.weight;
            }
            breakdown.push({ ...d, count: b.vals.length, avg, exactAvg, contrib: exactAvg * b.weight });
        });

        const finalValue = activeWeightTotal > 0
            ? Math.round((weightedSum / activeWeightTotal) * 10) / 10
            : simpleAvg;

        return { finalValue, simpleAvg, activeWeightTotal, mode: weightConfig.mode, breakdown };
    }

    function buildTerpaduAnalytics(students, ledger, weightConfig) {
        const allEntries = ledger.entries || [];
        const srcFilteredEntries = state.filterSource === 'all'
            ? allEntries
            : allEntries.filter(e => e.sourceType === state.filterSource);

        // Daftar mapel yang ada nilainya + urutan rapi
        const mapelCounts = new Map();
        srcFilteredEntries.forEach(e => {
            if (!e.mapel) return;
            mapelCounts.set(e.mapel, (mapelCounts.get(e.mapel) || 0) + 1);
        });
        const recordedMapels = Array.from(mapelCounts.keys()).sort();

        if (!state.selectedMapel || (recordedMapels.length > 0 && !recordedMapels.includes(state.selectedMapel))) {
            state.selectedMapel = recordedMapels[0] || DEFAULT_MAPELS[0];
        }
        const activeMapel = state.selectedMapel;

        // Daftar bulan unik untuk filter Tab Sesi
        const months = Array.from(new Set(
            allEntries.map(e => String(e.tanggalAsesmen || '').slice(0, 7)).filter(m => /^\d{4}-\d{2}$/.test(m))
        )).sort((a, b) => b.localeCompare(a));

        // 1. Data Mode 1 (Fokus Per Mapel — Kolom Tetap sesuai Skema Bobot!)
        const activeMapelEntries = srcFilteredEntries.filter(e => e.mapel === activeMapel);
        const activeMapelKktp = activeMapelEntries.length > 0 ? (Number(activeMapelEntries[0].kktpAmbang) || 75) : 75;
        const catDefs = getActiveCategoryDefs(weightConfig);

        const mode1Rows = students.map(sw => {
            const items = [];
            activeMapelEntries.forEach(e => {
                const g = e.grades?.[sw.id];
                const val = computeEffectiveScore(g, e.kktpAmbang, weightConfig.policy);
                if (val !== null) items.push({ entry: e, gradeObj: g, nilai: val });
            });
            const calc = computeWeightedGrade(items, weightConfig);
            const catMap = {};
            calc.breakdown.forEach(b => { catMap[b.key] = b; });
            return { student: sw, items, calc, catMap, kktp: activeMapelKktp };
        });

        // 2. Data Mode 2 (Leger Ringkas Semua Mapel)
        const legerRows = students.map(sw => {
            const mapelStats = {};
            const allItems = [];
            recordedMapels.forEach(m => { mapelStats[m] = []; });

            srcFilteredEntries.forEach(e => {
                const g = e.grades?.[sw.id];
                const val = computeEffectiveScore(g, e.kktpAmbang, weightConfig.policy);
                if (val === null) return;
                const rec = { entry: e, gradeObj: g, nilai: val };
                allItems.push(rec);
                if (!mapelStats[e.mapel]) mapelStats[e.mapel] = [];
                mapelStats[e.mapel].push(rec);
            });

            const summaryByMapel = {};
            const perMapelFinals = [];
            recordedMapels.forEach(m => {
                const list = mapelStats[m] || [];
                if (list.length === 0) {
                    summaryByMapel[m] = { count: 0, avg: null, exactAvg: null, kktp: 75 };
                } else {
                    const calcM = computeWeightedGrade(list, weightConfig);
                    const kktp = Number(list[0].entry?.kktpAmbang) || 75;
                    summaryByMapel[m] = {
                        count: list.length,
                        avg: Math.round(calcM.simpleAvg),
                        exactAvg: calcM.simpleAvg,
                        weighted: calcM.finalValue,
                        kktp
                    };
                    if (calcM.finalValue !== null) perMapelFinals.push(calcM.finalValue);
                }
            });

            const overallFinal = perMapelFinals.length > 0
                ? Math.round((perMapelFinals.reduce((a, b) => a + b, 0) / perMapelFinals.length) * 10) / 10
                : null;

            return { student: sw, summaryByMapel, overallFinal, totalItems: allItems.length };
        });

        // 3. Data Tab Sesi Vertikal (Filter Bulan + Mapel + Sumber)
        const sesiEntries = srcFilteredEntries.filter(e => {
            if (state.filterMonth !== 'all' && String(e.tanggalAsesmen || '').slice(0, 7) !== state.filterMonth) return false;
            if (state.filterSesiMapel !== 'all' && e.mapel !== state.filterSesiMapel) return false;
            return true;
        });

        // KPI Kelas (ikuti Mode 1 mapel aktif jika ada, atau keseluruhan)
        const m1Finals = mode1Rows.map(r => r.calc.finalValue).filter(v => v !== null);
        const activeMapelAvg = m1Finals.length > 0
            ? Math.round((m1Finals.reduce((a, b) => a + b, 0) / m1Finals.length) * 10) / 10
            : 0;
        const tuntasCount = m1Finals.filter(v => v >= activeMapelKktp).length;
        const manualCnt = allEntries.filter(e => e.sourceType === 'manual').length;
        const onlineCnt = allEntries.filter(e => e.sourceType === 'online').length;

        return {
            recordedMapels,
            mapelCounts,
            activeMapel,
            activeMapelEntries,
            activeMapelKktp,
            activeMapelAvg,
            tuntasCount,
            filledM1Count: m1Finals.length,
            catDefs,
            mode1Rows,
            legerRows,
            months,
            sesiEntries,
            manualCnt,
            onlineCnt,
            totalAllSessions: allEntries.length
        };
    }

    // =========================================================
    // 5. RENDER WORKSPACE TUNGGAL REKAP PENILAIAN AKADEMIK
    // =========================================================
    function buildMode1TableHTML(cid, an) {
        const { activeMapel, activeMapelEntries, catDefs, mode1Rows, recordedMapels, mapelCounts } = an;
        const encMapel = encodeURIComponent(activeMapel);

        const mapelBarHtml = `
            <div class="rt95-mapel-bar">
                <span style="font-size:0.74rem; font-weight:800; color:#475569;">📚 Pilih Mapel:</span>
                ${recordedMapels.length === 0 ? `
                    <span class="ks-group-chip">Belum ada mapel tersimpan</span>
                ` : recordedMapels.map(m => `
                    <button type="button" class="rt95-mapel-pill ${m === activeMapel ? 'active' : ''}"
                        onclick="window.rt95SelectActiveMapel('${encodeURIComponent(m)}')">
                        <span>${esc(m)}</span>
                        <em>${mapelCounts.get(m) || 0}</em>
                    </button>
                `).join('')}
            </div>
        `;

        if (activeMapelEntries.length === 0) {
            return `
                ${mapelBarHtml}
                <div class="ks-pf-empty-box" style="padding:28px; text-align:center;">
                    <div style="font-size:1.7rem; margin-bottom:6px;">📝</div>
                    <strong>Belum ada rekapan nilai untuk ${esc(activeMapel)}.</strong>
                    <p style="margin:6px 0 14px; font-size:0.81rem; color:#64748b;">
                        Klik <strong>✍️ + Tambah Rekap Manual</strong> (bebas pilih tanggal mundur misal 1 Desember) atau terbitkan <strong>💻 Asesmen Online</strong> dari Bank Soal.
                    </p>
                    <button type="button" class="ks-btn-primary" onclick="window.rt95OpenManualModal('${esc(cid)}', '', '${esc(activeMapel)}')">
                        ✍️ + Input Nilai Manual ${esc(activeMapel)}
                    </button>
                </div>
            `;
        }

        return `
            ${mapelBarHtml}
            <div class="rt95-matrix-wrap">
                <table class="rt95-table">
                    <thead>
                        <tr>
                            <th style="width:40px; text-align:center;">No</th>
                            <th class="col-sticky-left">Nama Siswa</th>
                            ${catDefs.map(d => `
                                <th class="rt95-col-fixed-score">
                                    <div>${esc(d.shortLabel)}</div>
                                    <small style="font-weight:600; color:#64748b;">Bobot ${d.weight}%</small>
                                </th>
                            `).join('')}
                            <th class="col-sticky-right" style="text-align:center;">
                                <div>Nilai Akhir</div>
                                <small style="font-weight:600; color:#4338ca;">Klik Rincian</small>
                            </th>
                            <th style="width:118px; text-align:center;">Status KKTP</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${mode1Rows.map((r, idx) => {
                            const fv = r.calc.finalValue;
                            const isTuntas = fv !== null && fv >= r.kktp;
                            return `
                                <tr>
                                    <td style="text-align:center; color:#64748b;">${idx + 1}</td>
                                    <td class="col-sticky-left">
                                        <strong>${esc(r.student.nama)}</strong>
                                        ${r.student.nisn ? `<small style="display:block; color:#64748b; font-size:0.68rem;">NISN: ${esc(r.student.nisn)}</small>` : ''}
                                    </td>
                                    ${catDefs.map(d => {
                                        const cell = r.catMap[d.key];
                                        if (!cell || cell.count === 0) {
                                            return `
                                                <td class="rt95-col-fixed-score">
                                                    <button type="button" class="rt95-score-btn is-empty"
                                                        title="Belum ada nilai ${esc(d.label)} pada ${esc(activeMapel)} — Klik untuk melihat riwayat mapel"
                                                        onclick="window.rt95OpenHistoryModal('${esc(cid)}', '${esc(r.student.id)}', '${encMapel}', '${esc(d.key)}')">
                                                        <strong>—</strong>
                                                    </button>
                                                </td>
                                            `;
                                        }
                                        const tone = cell.exactAvg >= r.kktp ? 'is-tuntas' : 'is-bimbing';
                                        return `
                                            <td class="rt95-col-fixed-score">
                                                <button type="button" class="rt95-score-btn ${tone}"
                                                    title="${esc(d.label)} (${esc(activeMapel)}): rata-rata ${cell.exactAvg} dari ${cell.count} penilaian — Klik untuk melihat riwayat"
                                                    onclick="window.rt95OpenHistoryModal('${esc(cid)}', '${esc(r.student.id)}', '${encMapel}', '${esc(d.key)}')">
                                                    <strong>${cell.avg}</strong>
                                                    <small>${cell.count} nilai</small>
                                                </button>
                                            </td>
                                        `;
                                    }).join('')}
                                    <td class="col-sticky-right" style="text-align:center;">
                                        ${fv === null ? `<span style="color:#94a3b8;">—</span>` : `
                                            <button type="button" class="rt95-final-btn"
                                                title="Nilai Akhir ${esc(activeMapel)}: ${fv} — Klik untuk melihat rumus bobot"
                                                onclick="window.rt95OpenFinalBreakdownModal('${esc(cid)}', '${esc(r.student.id)}', '${encMapel}')">
                                                <strong>${Math.round(fv)}</strong>
                                                <small>${fv}</small>
                                            </button>
                                        `}
                                    </td>
                                    <td style="text-align:center;">
                                        ${fv === null
                                            ? `<span style="color:#94a3b8; font-size:0.74rem;">Belum ada</span>`
                                            : (isTuntas
                                                ? `<span class="al82-pill-final">🟢 Tuntas</span>`
                                                : `<span class="al82-pill-danger">🔴 Bimbingan</span>`)}
                                    </td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    function buildMode2LegerHTML(cid, an) {
        const { recordedMapels, legerRows } = an;
        if (recordedMapels.length === 0) {
            return `
                <div class="ks-pf-empty-box" style="padding:26px; text-align:center;">
                    Belum ada nilai mata pelajaran tercatat untuk ditampilkan pada Leger Ringkas.
                </div>
            `;
        }

        return `
            <div style="font-size:0.75rem; color:#475569; margin-bottom:8px;">
                💡 Arahkan kursor ke kode mapel untuk nama lengkap. <strong>Klik angka rata-rata</strong> di sel mana pun untuk membuka riwayat penilaian penyusunnya.
            </div>
            <div class="rt95-matrix-wrap">
                <table class="rt95-table">
                    <thead>
                        <tr>
                            <th style="width:40px; text-align:center;">No</th>
                            <th class="col-sticky-left">Nama Siswa</th>
                            ${recordedMapels.map(m => `
                                <th class="rt95-col-fixed-score" title="${esc(m)}">
                                    <div>${esc(getMapelShortCode(m))}</div>
                                    <small style="font-weight:600; color:#64748b;">Rata-rata</small>
                                </th>
                            `).join('')}
                            <th class="col-sticky-right" style="text-align:center;">
                                <div>Rata Akhir</div>
                                <small style="font-weight:600; color:#4338ca;">Semua Mapel</small>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        ${legerRows.map((r, idx) => `
                            <tr>
                                <td style="text-align:center; color:#64748b;">${idx + 1}</td>
                                <td class="col-sticky-left"><strong>${esc(r.student.nama)}</strong></td>
                                ${recordedMapels.map(m => {
                                    const st = r.summaryByMapel[m];
                                    const encM = encodeURIComponent(m);
                                    if (!st || st.count === 0) {
                                        return `
                                            <td class="rt95-col-fixed-score">
                                                <button type="button" class="rt95-score-btn is-empty"
                                                    onclick="window.rt95OpenHistoryModal('${esc(cid)}', '${esc(r.student.id)}', '${encM}', 'all')">
                                                    <strong>—</strong>
                                                </button>
                                            </td>
                                        `;
                                    }
                                    const tone = st.exactAvg >= st.kktp ? 'is-tuntas' : 'is-bimbing';
                                    return `
                                        <td class="rt95-col-fixed-score">
                                            <button type="button" class="rt95-score-btn ${tone}"
                                                title="${esc(m)}: rata-rata ${st.exactAvg} dari ${st.count} penilaian — Klik riwayat"
                                                onclick="window.rt95OpenHistoryModal('${esc(cid)}', '${esc(r.student.id)}', '${encM}', 'all')">
                                                <strong>${st.avg}</strong>
                                                <small>${st.count} nilai</small>
                                            </button>
                                        </td>
                                    `;
                                }).join('')}
                                <td class="col-sticky-right" style="text-align:center;">
                                    ${r.overallFinal === null ? `<span style="color:#94a3b8;">—</span>` : `
                                        <button type="button" class="rt95-final-btn"
                                            title="Klik rincian Nilai Akhir semua mapel"
                                            onclick="window.rt95OpenFinalBreakdownModal('${esc(cid)}', '${esc(r.student.id)}', '')">
                                            <strong>${Math.round(r.overallFinal)}</strong>
                                            <small>${r.overallFinal}</small>
                                        </button>
                                    `}
                                </td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    function buildSesiVerticalTableHTML(ctx, an, weightConfig) {
        const cid = ctx.activeClass.id;
        const { sesiEntries, months, recordedMapels } = an;

        return `
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin-bottom:10px;">
                <select class="form-control" style="width:auto; padding:5px 10px; font-size:0.78rem;"
                    onchange="window.rt95SetFilterMonth(this.value)">
                    <option value="all" ${state.filterMonth === 'all' ? 'selected' : ''}>📅 Semua Bulan</option>
                    ${months.map(m => `<option value="${esc(m)}" ${state.filterMonth === m ? 'selected' : ''}>${esc(formatMonthId(m))}</option>`).join('')}
                </select>
                <select class="form-control" style="width:auto; padding:5px 10px; font-size:0.78rem;"
                    onchange="window.rt95SetFilterSesiMapel(this.value)">
                    <option value="all" ${state.filterSesiMapel === 'all' ? 'selected' : ''}>📚 Semua Mapel</option>
                    ${recordedMapels.map(m => `<option value="${esc(m)}" ${state.filterSesiMapel === m ? 'selected' : ''}>${esc(m)}</option>`).join('')}
                </select>
                <span style="font-size:0.75rem; color:#64748b;">Menampilkan <strong>${sesiEntries.length}</strong> sesi penilaian.</span>
            </div>

            ${sesiEntries.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:24px; text-align:center;">
                    Tidak ada sesi penilaian yang sesuai filter bulan/mapel saat ini.
                </div>
            ` : `
                <div class="rt95-matrix-wrap">
                    <table class="rt95-table">
                        <thead>
                            <tr>
                                <th style="width:112px;">Tanggal</th>
                                <th style="width:105px;">Sumber</th>
                                <th style="width:145px;">Mata Pelajaran</th>
                                <th>Judul Penilaian / TP</th>
                                <th style="width:105px; text-align:center;">Kategori</th>
                                <th style="width:108px; text-align:center;">Terisi / Rata</th>
                                ${!ctx.isReadOnly ? `<th style="width:175px; text-align:center;">Aksi</th>` : ''}
                            </tr>
                        </thead>
                        <tbody>
                            ${sesiEntries.map(e => {
                                const isMan = e.sourceType === 'manual';
                                const vals = ctx.students
                                    .map(sw => computeEffectiveScore(e.grades?.[sw.id], e.kktpAmbang, weightConfig.policy))
                                    .filter(v => v !== null);
                                const avgSesi = vals.length > 0 ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : '-';
                                return `
                                    <tr>
                                        <td><strong>${esc(formatTanggalId(e.tanggalAsesmen))}</strong></td>
                                        <td>
                                            <span class="rt95-src-badge ${isMan ? 'is-manual' : 'is-online'}">
                                                ${isMan ? '✍️ Manual' : '💻 Online'}
                                            </span>
                                        </td>
                                        <td><strong>${esc(e.mapel)}</strong></td>
                                        <td>
                                            <div>${esc(e.judul)}</div>
                                            <small style="color:#64748b;">KKTP: ${e.kktpAmbang || 75} • Ranah: ${esc(e.ranah || 'pengetahuan')}</small>
                                        </td>
                                        <td style="text-align:center;">
                                            <span class="ks-group-chip">${esc(String(e.jenis || 'formatif').toUpperCase())}</span>
                                        </td>
                                        <td style="text-align:center;">
                                            <strong>${avgSesi}</strong>
                                            <small style="display:block; color:#64748b; font-size:0.68rem;">${vals.length}/${ctx.students.length} siswa</small>
                                        </td>
                                        ${!ctx.isReadOnly ? `
                                            <td style="text-align:center; white-space:nowrap;">
                                                ${isMan ? `
                                                    <button type="button" class="btn-sm btn-soft-primary"
                                                        onclick="window.rt95OpenManualModal('${esc(cid)}', '${esc(e.id)}')">
                                                        ✏️ Edit
                                                    </button>
                                                    <button type="button" class="btn-sm btn-soft-neutral" style="color:#b91c1c;"
                                                        onclick="window.rt95DeleteManualEntry('${esc(cid)}', '${esc(e.id)}')">
                                                        🗑️
                                                    </button>
                                                ` : `
                                                    <button type="button" class="btn-sm btn-soft-primary"
                                                        onclick="window.rt95PromptChangeEntryDate('${esc(cid)}', '${esc(e.id)}')">
                                                        🗓️ Tanggal
                                                    </button>
                                                    ${e.sourcePaketId ? `
                                                        <button type="button" class="btn-sm btn-soft-neutral"
                                                            onclick="navigateTo('/guru/analisis-nilai/${encodeURIComponent(e.sourcePaketId)}')">
                                                            🔍 Bedah
                                                        </button>
                                                    ` : ''}
                                                `}
                                            </td>
                                        ` : ''}
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        `;
    }

    function buildWorkspaceHTML(ctx, weightConfig, an) {
        const { allowedClasses, activeClass, isReadOnly } = ctx;
        const cid = activeClass.id;
        const modeLabel = weightConfig.mode === 'pk7030'
            ? `Pengetahuan ${weightConfig.pk7030.pengetahuan}% • Keterampilan ${weightConfig.pk7030.keterampilan}%`
            : `Fmt ${weightConfig.kurmer.formatif}% • Smt ${weightConfig.kurmer.sumatif}% • STS ${weightConfig.kurmer.sts}% • SAS ${weightConfig.kurmer.sas}%`;

        return `
            <div class="rt95-shell-card">
                <div class="rt95-head">
                    <div>
                        <div class="ks-pf-title-row">
                            <span class="shortcut-tag" style="background:#dbeafe; color:#1d4ed8;">REKAP PENILAIAN AKADEMIK TERPADU</span>
                            <span class="ks-group-chip">⚖️ ${esc(modeLabel)}</span>
                        </div>
                        <h2>📊 Rekap Penilaian Akademik — ${esc(activeClass.namaKelas)}</h2>
                        <small style="color:#475569;">
                            Kolom tabel selalu rapi meski puluhan penilaian masuk. <strong>Klik angka nilai</strong> untuk melihat riwayat penilaian manual & online penyusunnya.
                        </small>
                    </div>

                    <div class="rt95-head-actions">
                        ${!isReadOnly ? `
                            <button type="button" class="ks-btn-primary" style="padding:8px 14px; font-size:0.81rem;"
                                onclick="window.rt95OpenManualModal('${esc(cid)}', '', '${esc(an.activeMapel)}')">
                                ✍️ + Tambah Rekap Manual
                            </button>
                            <button type="button" class="btn-sm btn-soft-primary"
                                onclick="navigateTo('/guru/bank-soal')">
                                💻 Asesmen Online
                            </button>
                            <button type="button" class="btn-sm btn-soft-neutral"
                                onclick="window.rt95OpenWeightModal('${esc(cid)}')">
                                ⚖️ Atur Bobot
                            </button>
                        ` : ''}
                        <button type="button" class="btn-sm btn-soft-neutral"
                            onclick="window.rt95PrintRekapLegal('${esc(cid)}')">
                            🖨️ Cetak Legal
                        </button>
                    </div>
                </div>

                <!-- KPI RINGKAS -->
                <div class="rt95-kpi-strip">
                    <div class="rt95-kpi">
                        <span>Total Sesi Kelas</span>
                        <strong>${an.totalAllSessions} Sesi</strong>
                        <small>✍️ ${an.manualCnt} Manual • 💻 ${an.onlineCnt} Online</small>
                    </div>
                    <div class="rt95-kpi">
                        <span>Rata-Rata ${esc(getMapelShortCode(an.activeMapel))}</span>
                        <strong>${an.activeMapelAvg || '—'}</strong>
                        <small>${an.activeMapelEntries.length} sesi pada ${esc(an.activeMapel)}</small>
                    </div>
                    <div class="rt95-kpi">
                        <span>Ketuntasan ${esc(getMapelShortCode(an.activeMapel))}</span>
                        <strong>${an.filledM1Count > 0 ? `${an.tuntasCount}/${an.filledM1Count} Siswa` : '—'}</strong>
                        <small>Ambang KKTP ≥ ${an.activeMapelKktp}</small>
                    </div>
                    <div class="rt95-kpi">
                        <span>Skema Bobot Aktif</span>
                        <strong style="font-size:0.88rem;">${weightConfig.mode === 'pk7030' ? '70% P / 30% K' : 'Kurmer (4 Bobot)'}</strong>
                        <small>Remedial: ${weightConfig.policy.toUpperCase()}</small>
                    </div>
                </div>

                <!-- TOOLBAR MODE TAMPILAN & FILTER -->
                <div class="rt95-toolbar">
                    <div class="rt95-tabs">
                        <button type="button" class="rt95-tab ${state.activeViewTab === 'mapel' ? 'active' : ''}"
                            onclick="window.rt95SetViewTab('mapel')">
                            🎯 Fokus Per Mapel (Kolom Tetap)
                        </button>
                        <button type="button" class="rt95-tab ${state.activeViewTab === 'leger' ? 'active' : ''}"
                            onclick="window.rt95SetViewTab('leger')">
                            📋 Leger Semua Mapel (${an.recordedMapels.length})
                        </button>
                        <button type="button" class="rt95-tab ${state.activeViewTab === 'sesi' ? 'active' : ''}"
                            onclick="window.rt95SetViewTab('sesi')">
                            📅 Daftar Sesi & Tanggal (${an.totalAllSessions})
                        </button>
                    </div>

                    <div class="rt95-filters">
                        ${allowedClasses.length > 1 ? `
                            <select onchange="window.rt95SelectClass(this.value)" title="Pilih Kelas">
                                ${allowedClasses.map(cl => `<option value="${esc(cl.id)}" ${String(cl.id) === String(cid) ? 'selected' : ''}>${esc(cl.namaKelas)}</option>`).join('')}
                            </select>
                        ` : ''}
                        <select onchange="window.rt95SetFilterSource(this.value)" title="Filter Sumber Penilaian">
                            <option value="all" ${state.filterSource === 'all' ? 'selected' : ''}>Semua Sumber (Manual & Online)</option>
                            <option value="manual" ${state.filterSource === 'manual' ? 'selected' : ''}>✍️ Manual Saja</option>
                            <option value="online" ${state.filterSource === 'online' ? 'selected' : ''}>💻 Online CBT Saja</option>
                        </select>
                    </div>
                </div>

                ${state.activeViewTab === 'mapel' ? buildMode1TableHTML(cid, an) : ''}
                ${state.activeViewTab === 'leger' ? buildMode2LegerHTML(cid, an) : ''}
                ${state.activeViewTab === 'sesi' ? buildSesiVerticalTableHTML(ctx, an, weightConfig) : ''}
            </div>
        `;
    }

    function clearHostFlags() {
        document.querySelectorAll('[data-rt95-host="1"]').forEach(el => el.removeAttribute('data-rt95-host'));
    }

    function mountTerpaduWorkspace(force = false) {
        const p = getHashPath().toLowerCase();
        const isRekapRoute = p.startsWith('/guru/rekap-penilaian') || p.startsWith('/guru/rekap-nilai');
        const isAnalisisRoute = p.startsWith('/guru/analisis-nilai');

        if (!isRekapRoute) clearHostFlags();
        if (!isRekapRoute && !isAnalisisRoute) {
            state.lastMountSig = '';
            return;
        }

        const ctx = getTeacherContext();
        if (!ctx) return;

        ensureStyles();
        const { ledger, weightConfig } = loadAndSyncClassLedger(ctx.activeClass.id, ctx.students);
        const an = buildTerpaduAnalytics(ctx.students, ledger, weightConfig);

        const sig = [
            p,
            ctx.activeClass.id,
            state.activeViewTab,
            state.selectedMapel,
            state.filterMonth,
            state.filterSesiMapel,
            state.filterSource,
            an.totalAllSessions,
            an.activeMapelAvg,
            JSON.stringify(weightConfig)
        ].join('|');

        // A. HALAMAN REKAP PENILAIAN AKADEMIK (TAMPILAN TUNGGAL)
        if (isRekapRoute) {
            const target =
                document.querySelector('#app main.ks-setor-wrap') ||
                document.querySelector('#app .ks-setor-wrap') ||
                document.querySelector('#app main') ||
                document.getElementById('app');
            if (!target) return;

            target.setAttribute('data-rt95-host', '1');

            let root = document.getElementById('rt95-terpadu-root');
            if (root && !force && state.lastMountSig === sig) return;
            state.lastMountSig = sig;

            if (!root) {
                root = document.createElement('section');
                root.id = 'rt95-terpadu-root';
                root.className = 'no-print';
                const topHdr = target.id === 'app' ? target.querySelector(':scope > header, :scope > .ks-setor-topbar') : null;
                if (topHdr) topHdr.insertAdjacentElement('afterend', root);
                else target.prepend(root);
            }
            root.innerHTML = buildWorkspaceHTML(ctx, weightConfig, an);
            return;
        }

        // B. HALAMAN ANALISIS NILAI (PITA PINTAS RINGKAS, TIDAK DOBEL TABEL)
        if (isAnalisisRoute) {
            const target =
                document.querySelector('#app .ac90-standby-wrap') ||
                document.querySelector('#app main.ks-setor-wrap') ||
                document.querySelector('#app .ks-setor-wrap') ||
                document.querySelector('#app main');
            if (!target) return;

            let wrap = document.getElementById('rt95-analisis-toggle-wrap');
            if (wrap && !force && state.lastMountSig === sig) return;
            state.lastMountSig = sig;

            if (!wrap) {
                wrap = document.createElement('section');
                wrap.id = 'rt95-analisis-toggle-wrap';
                wrap.className = 'no-print';
                const deck = document.getElementById('ac90-console-deck');
                if (deck) deck.insertAdjacentElement('afterend', wrap);
                else target.prepend(wrap);
            }

            wrap.innerHTML = `
                <div class="rt95-analisis-banner">
                    <div>
                        <strong style="font-size:0.85rem; color:#1e3a8a;">
                            📊 Rekap Akademik Terpadu (${an.recordedMapels.length} Mapel • ✍️ ${an.manualCnt} Manual • 💻 ${an.onlineCnt} Online)
                        </strong>
                        <small style="display:block; color:#475569; font-size:0.74rem;">
                            Nilai analisis otomatis mengalir ke Rekap Penilaian Akademik (kolom tetap per mapel & leger).
                        </small>
                    </div>
                    <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                        ${!ctx.isReadOnly ? `
                            <button type="button" class="btn-sm btn-soft-primary"
                                onclick="window.rt95OpenManualModal('${esc(ctx.activeClass.id)}', '', '')">
                                ✍️ + Input Manual
                            </button>
                        ` : ''}
                        <button type="button" class="ks-btn-primary" style="padding:6px 12px; font-size:0.78rem;"
                            onclick="navigateTo('/guru/rekap-penilaian')">
                            📊 Buka Rekap Penilaian →
                        </button>
                    </div>
                </div>
            `;
        }
    }

    // =========================================================
    // 6. MODAL 1: INPUT / EDIT REKAP MANUAL (DUKUNG BACKDATE!)
    // =========================================================
    function getModalRoot() {
        let root = document.getElementById('rt95-modal-root');
        if (!root) {
            root = document.createElement('div');
            root.id = 'rt95-modal-root';
            document.body.appendChild(root);
        }
        return root;
    }

    window.rt95CloseModal = function () {
        const r = document.getElementById('rt95-modal-root');
        if (r) r.innerHTML = '';
    };

    window.rt95OpenManualModal = function (classId, entryId = '', prefillMapel = '') {
        const ctx = getTeacherContext();
        if (!ctx) return;
        const students = core().getStudentsForClass(classId) || ctx.students;
        const { ledger } = loadAndSyncClassLedger(classId, students);
        const existing = entryId ? (ledger.entries || []).find(e => e.id === entryId) : null;

        const mapelSuggestions = Array.from(new Set([
            ...DEFAULT_MAPELS,
            ...(ledger.entries || []).map(e => e.mapel).filter(Boolean)
        ]));

        const curTanggal = existing?.tanggalAsesmen || todayISO();
        const curMapel   = existing?.mapel || prefillMapel || state.selectedMapel || mapelSuggestions[0] || 'Bahasa Indonesia';
        const curJenis   = existing?.jenis || 'formatif';
        const curRanah   = existing?.ranah || (curJenis === 'keterampilan' ? 'keterampilan' : 'pengetahuan');
        const curJudul   = existing?.judul || '';
        const curKktp    = Number(existing?.kktpAmbang) || 75;

        const root = getModalRoot();
        root.innerHTML = `
            <div class="modal-backdrop" onclick="window.rt95CloseModal()">
                <div class="modal-box adm-modal-compact" style="max-width:740px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#fef3c7; color:#92400e;">✍️ REKAP PENILAIAN MANUAL (BEBAS TANGGAL)</span>
                            <h3>${existing ? '✏️ Edit Rekap Nilai Manual' : '➕ Tambah Rekap Nilai Manual'}</h3>
                            <p>Bebas pilih tanggal mundur (misal 1 Desember) — otomatis tergabung ke rata-rata mapel, Nilai Akhir & Portal Siswa.</p>
                        </div>
                        <button type="button" class="modal-close" onclick="window.rt95CloseModal()">✕</button>
                    </div>

                    <div class="adm-modal-scroll">
                        <div class="rt95-form-grid">
                            <div class="rt95-form-group">
                                <label for="rt95-m-tgl">📅 Tanggal Penilaian (Bebas Mundur)</label>
                                <input type="date" id="rt95-m-tgl" class="form-control" value="${esc(curTanggal)}">
                            </div>
                            <div class="rt95-form-group">
                                <label for="rt95-m-mapel">📚 Mata Pelajaran</label>
                                <input type="text" id="rt95-m-mapel" list="rt95-mapel-list" class="form-control" value="${esc(curMapel)}" placeholder="Pilih atau ketik Mapel">
                                <datalist id="rt95-mapel-list">
                                    ${mapelSuggestions.map(m => `<option value="${esc(m)}"></option>`).join('')}
                                </datalist>
                            </div>
                            <div class="rt95-form-group">
                                <label for="rt95-m-jenis">🏷️ Kategori / Jenis Penilaian</label>
                                <select id="rt95-m-jenis" class="form-control" onchange="window.rt95AutoSyncRanah(this.value)">
                                    <option value="formatif" ${curJenis === 'formatif' ? 'selected' : ''}>Formatif (Harian / Tugas / Kuis)</option>
                                    <option value="sumatif" ${curJenis === 'sumatif' ? 'selected' : ''}>Sumatif Lingkup Materi (UH)</option>
                                    <option value="keterampilan" ${curJenis === 'keterampilan' ? 'selected' : ''}>Keterampilan / Praktik / Proyek</option>
                                    <option value="sts" ${curJenis === 'sts' ? 'selected' : ''}>STS / PTS (Tengah Semester)</option>
                                    <option value="sas" ${curJenis === 'sas' ? 'selected' : ''}>SAS / PAS (Akhir Semester)</option>
                                </select>
                            </div>
                            <div class="rt95-form-group">
                                <label for="rt95-m-ranah">⚖️ Ranah (untuk Skema 70/30)</label>
                                <select id="rt95-m-ranah" class="form-control">
                                    <option value="pengetahuan" ${curRanah === 'pengetahuan' ? 'selected' : ''}>Pengetahuan (70%)</option>
                                    <option value="keterampilan" ${curRanah === 'keterampilan' ? 'selected' : ''}>Keterampilan (30%)</option>
                                </select>
                            </div>
                            <div class="rt95-form-group">
                                <label for="rt95-m-judul">📝 Judul Penilaian / TP</label>
                                <input type="text" id="rt95-m-judul" class="form-control" value="${esc(curJudul)}" placeholder="Contoh: Tugas Ide Pokok Paragraf">
                            </div>
                            <div class="rt95-form-group">
                                <label for="rt95-m-kktp">🎯 Ambang KKTP</label>
                                <input type="number" id="rt95-m-kktp" class="form-control" min="0" max="100" value="${curKktp}">
                            </div>
                        </div>

                        <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; margin:8px 0; padding:8px 10px; border-radius:9px; background:#f1f5f9;">
                            <small style="font-weight:700; color:#334155;">⚡ Isi Cepat (Tekan Enter untuk pindah siswa):</small>
                            <div style="display:flex; gap:6px; align-items:center;">
                                <input type="number" id="rt95-batch-val" class="form-control rt95-num-inp" min="0" max="100" placeholder="80">
                                <button type="button" class="btn-sm btn-soft-primary" onclick="window.rt95BatchFillEmpty()">Isi yg Kosong</button>
                                <button type="button" class="btn-sm btn-soft-neutral" onclick="window.rt95BatchFillAll()">Isi Semua</button>
                            </div>
                        </div>

                        <div class="al82-table-scroll" style="max-height:300px;">
                            <table class="data-table al82-mini-table">
                                <thead>
                                    <tr>
                                        <th style="width:42px;" class="col-center">No</th>
                                        <th>Nama Siswa</th>
                                        <th style="width:110px;" class="col-center">Nilai (0–100)</th>
                                        <th>Catatan (Opsional)</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    ${students.map((sw, idx) => {
                                        const g = existing?.grades?.[sw.id] || {};
                                        const curVal = g.orig !== null && g.orig !== undefined ? g.orig : (g.final ?? '');
                                        const curNote = g.overrideNote || '';
                                        return `
                                            <tr>
                                                <td class="col-center">${idx + 1}</td>
                                                <td><strong>${esc(sw.nama)}</strong></td>
                                                <td class="col-center">
                                                    <input type="number" min="0" max="100" step="1"
                                                        class="form-control rt95-num-inp rt95-stu-score-inp"
                                                        data-sid="${esc(sw.id)}"
                                                        value="${esc(curVal)}"
                                                        placeholder="-"
                                                        onkeydown="window.rt95ScoreKeyNav(event, ${idx})">
                                                </td>
                                                <td>
                                                    <input type="text" class="form-control rt95-stu-note-inp"
                                                        data-sid="${esc(sw.id)}"
                                                        value="${esc(curNote)}"
                                                        placeholder="Tuntas / perlu bimbingan..."
                                                        style="font-size:0.78rem; padding:4px 8px;">
                                                </td>
                                            </tr>
                                        `;
                                    }).join('')}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="window.rt95CloseModal()">Batal</button>
                        <button type="button" class="btn btn-primary"
                            onclick="window.rt95SaveManualEntry('${esc(classId)}', '${esc(entryId)}')">
                            💾 Simpan Rekap Manual
                        </button>
                    </div>
                </div>
            </div>
        `;
    };

    window.rt95AutoSyncRanah = function (jenis) {
        const rEl = document.getElementById('rt95-m-ranah');
        if (rEl) rEl.value = jenis === 'keterampilan' ? 'keterampilan' : 'pengetahuan';
    };

    window.rt95ScoreKeyNav = function (ev, idx) {
        if (ev.key === 'Enter' || ev.key === 'ArrowDown') {
            ev.preventDefault();
            const list = document.querySelectorAll('.rt95-stu-score-inp');
            if (list[idx + 1]) { list[idx + 1].focus(); list[idx + 1].select(); }
        } else if (ev.key === 'ArrowUp') {
            ev.preventDefault();
            const list = document.querySelectorAll('.rt95-stu-score-inp');
            if (list[idx - 1]) { list[idx - 1].focus(); list[idx - 1].select(); }
        }
    };

    window.rt95BatchFillEmpty = function () {
        const v = document.getElementById('rt95-batch-val')?.value;
        if (v === '' || v === undefined) return;
        const num = Math.max(0, Math.min(100, Number(v)));
        document.querySelectorAll('.rt95-stu-score-inp').forEach(inp => {
            if (String(inp.value || '').trim() === '') inp.value = String(num);
        });
    };

    window.rt95BatchFillAll = function () {
        const v = document.getElementById('rt95-batch-val')?.value;
        if (v === '' || v === undefined) return;
        const num = Math.max(0, Math.min(100, Number(v)));
        document.querySelectorAll('.rt95-stu-score-inp').forEach(inp => { inp.value = String(num); });
    };

    window.rt95SaveManualEntry = function (classId, entryId) {
        const tanggal = (document.getElementById('rt95-m-tgl')?.value || todayISO()).slice(0, 10);
        const mapel   = (document.getElementById('rt95-m-mapel')?.value || '').trim();
        const jenis   = (document.getElementById('rt95-m-jenis')?.value || 'formatif').trim();
        const ranah   = (document.getElementById('rt95-m-ranah')?.value || 'pengetahuan').trim();
        const judul   = (document.getElementById('rt95-m-judul')?.value || '').trim() || `Penilaian ${jenis.toUpperCase()} (${formatTanggalId(tanggal)})`;
        const kktp    = Math.max(1, Math.min(100, Number(document.getElementById('rt95-m-kktp')?.value) || 75));

        if (!mapel) {
            if (typeof showToast === 'function') showToast('Mata pelajaran wajib diisi.', 'warning');
            return;
        }

        const students = core().getStudentsForClass(classId) || [];
        const { ledger, weightConfig } = loadAndSyncClassLedger(classId, students);
        const grades = {};
        let filledCount = 0;

        document.querySelectorAll('.rt95-stu-score-inp').forEach(inp => {
            const sid = inp.getAttribute('data-sid');
            const raw = String(inp.value || '').trim();
            const noteEl = document.querySelector(`.rt95-stu-note-inp[data-sid="${sid}"]`);
            const note = noteEl ? String(noteEl.value || '').trim() : '';
            if (raw === '') return;
            const num = Math.max(0, Math.min(100, Math.round(Number(raw))));
            if (isNaN(num)) return;
            filledCount++;
            grades[sid] = {
                orig: num,
                final: num,
                remedial: null,
                manualOverride: null,
                overrideNote: note,
                pendingEssay: 0
            };
        });

        if (filledCount === 0) {
            if (typeof showToast === 'function') showToast('Isi minimal 1 nilai siswa terlebih dahulu.', 'warning');
            return;
        }

        const nowIso = new Date().toISOString();
        let target = entryId ? (ledger.entries || []).find(e => e.id === entryId) : null;
        if (target) {
            target.tanggalAsesmen = tanggal;
            target.mapel = mapel;
            target.jenis = jenis;
            target.ranah = ranah;
            target.judul = judul;
            target.kktpAmbang = kktp;
            target.grades = grades;
            target.syncedAt = nowIso;
        } else {
            ledger.entries.push({
                id: `man_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                sourcePaketId: '',
                sourceType: 'manual',
                tanggalAsesmen: tanggal,
                mapel,
                jenis,
                ranah,
                judul,
                kktpAmbang: kktp,
                grades,
                createdAt: nowIso,
                syncedAt: nowIso
            });
        }

        state.selectedMapel = mapel;
        ledger.weightConfig = weightConfig;
        saveClassLedger(classId, ledger);
        window.rt95CloseModal();
        if (typeof showToast === 'function') {
            showToast(`✅ Rekap manual "${judul}" (${formatTanggalId(tanggal)}) disimpan untuk ${filledCount} siswa!`, 'success');
        }
        mountTerpaduWorkspace(true);
    };

    window.rt95DeleteManualEntry = function (classId, entryId) {
        if (!confirm('Hapus sesi rekap manual ini secara permanen? Rata-rata siswa akan otomatis dihitung ulang.')) return;
        const students = core().getStudentsForClass(classId) || [];
        const { ledger } = loadAndSyncClassLedger(classId, students);
        ledger.entries = (ledger.entries || []).filter(e => e.id !== entryId);
        saveClassLedger(classId, ledger);
        if (typeof showToast === 'function') showToast('🗑️ Sesi rekap manual dihapus.', 'info');
        mountTerpaduWorkspace(true);
    };

    window.rt95PromptChangeEntryDate = function (classId, entryId) {
        const students = core().getStudentsForClass(classId) || [];
        const { ledger } = loadAndSyncClassLedger(classId, students);
        const entry = (ledger.entries || []).find(e => e.id === entryId);
        if (!entry) return;

        const nextDate = prompt(
            `Ubah tanggal penilaian untuk "${entry.judul}" (${entry.mapel}).\nFormat YYYY-MM-DD (contoh: 2026-12-01):`,
            entry.tanggalAsesmen || todayISO()
        );
        if (!nextDate) return;
        const cleanDate = nextDate.trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(cleanDate)) {
            if (typeof showToast === 'function') showToast('Format tanggal tidak valid. Gunakan YYYY-MM-DD.', 'warning');
            return;
        }

        entry.tanggalAsesmen = cleanDate;
        entry.customDateLocked = true;
        entry.syncedAt = new Date().toISOString();
        saveClassLedger(classId, ledger);

        if (entry.sourcePaketId && core()) {
            const pakets = core().getClassPackages(classId) || [];
            const p = pakets.find(x => x.id === entry.sourcePaketId);
            if (p) {
                p.tanggal = cleanDate;
                p.updatedAt = new Date().toISOString();
                core().saveClassPackages(classId, pakets);
            }
            const tests = getAllTests();
            let tChanged = false;
            tests.forEach(t => {
                if (t && (t.paketId === entry.sourcePaketId || t.id === entry.linkedCbtTestId)) {
                    t.tanggal = cleanDate;
                    t.updatedAt = new Date().toISOString();
                    tChanged = true;
                }
            });
            if (tChanged) saveAllTests(tests);
        }

        if (typeof showToast === 'function') {
            showToast(`📅 Tanggal "${entry.judul}" diubah ke ${formatTanggalId(cleanDate)}!`, 'success');
        }
        mountTerpaduWorkspace(true);
    };

    // =========================================================
    // 7. MODAL 2: RIWAYAT PENILAIAN (DENGAN FILTER KATEGORI)
    // =========================================================
    window.rt95OpenHistoryModal = function (classId, studentId, encodedMapel, categoryFilter = 'all') {
        const mapel = decodeURIComponent(encodedMapel || '');
        const ctx = getTeacherContext();
        if (!ctx) return;
        const students = core().getStudentsForClass(classId) || ctx.students;
        const sw = students.find(s => String(s.id) === String(studentId));
        if (!sw) return;

        const { ledger, weightConfig } = loadAndSyncClassLedger(classId, students);
        const catDefs = getActiveCategoryDefs(weightConfig);
        const matchingEntries = (ledger.entries || [])
            .filter(e => e.mapel === mapel)
            .sort((a, b) => String(b.tanggalAsesmen || '').localeCompare(String(a.tanggalAsesmen || '')));

        const allMapelItems = [];
        matchingEntries.forEach(e => {
            const g = e.grades?.[sw.id];
            const val = computeEffectiveScore(g, e.kktpAmbang, weightConfig.policy);
            if (val !== null) {
                allMapelItems.push({
                    entry: e,
                    gradeObj: g,
                    nilai: val,
                    catKey: getEntryActiveCategoryKey(e, weightConfig)
                });
            }
        });

        const activeFilter = (categoryFilter && categoryFilter !== 'all') ? categoryFilter : 'all';
        const visibleItems = activeFilter === 'all'
            ? allMapelItems
            : allMapelItems.filter(it => it.catKey === activeFilter);

        const activeCatLabel = activeFilter === 'all'
            ? 'Semua Kategori'
            : (catDefs.find(d => d.key === activeFilter)?.label || activeFilter.toUpperCase());

        const avgVisible = visibleItems.length > 0
            ? Math.round((visibleItems.reduce((s, x) => s + x.nilai, 0) / visibleItems.length) * 10) / 10
            : null;
        const fullCalc = computeWeightedGrade(allMapelItems, weightConfig);
        const sumExpr = visibleItems.map(it => it.nilai).join(' + ');

        const root = getModalRoot();
        root.innerHTML = `
            <div class="modal-backdrop" onclick="window.rt95CloseModal()">
                <div class="modal-box adm-modal-compact" style="max-width:700px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#dbeafe; color:#1d4ed8;">RIWAYAT PENILAIAN • ${esc(mapel.toUpperCase())}</span>
                            <h3>🔎 ${esc(sw.nama)} — ${esc(activeCatLabel)}: ${avgVisible !== null ? Math.round(avgVisible) : '—'}</h3>
                            <p>Rincian seluruh penilaian manual & online yang membentuk nilai ini.</p>
                        </div>
                        <button type="button" class="modal-close" onclick="window.rt95CloseModal()">✕</button>
                    </div>

                    <div class="adm-modal-scroll" style="display:flex; flex-direction:column; gap:10px;">
                        <div class="rt95-mapel-bar" style="margin-bottom:0;">
                            <button type="button" class="rt95-mapel-pill ${activeFilter === 'all' ? 'active' : ''}"
                                onclick="window.rt95OpenHistoryModal('${esc(classId)}', '${esc(studentId)}', '${encodeURIComponent(mapel)}', 'all')">
                                Semua <em>${allMapelItems.length}</em>
                            </button>
                            ${catDefs.map(d => {
                                const cnt = allMapelItems.filter(it => it.catKey === d.key).length;
                                return `
                                    <button type="button" class="rt95-mapel-pill ${activeFilter === d.key ? 'active' : ''}"
                                        onclick="window.rt95OpenHistoryModal('${esc(classId)}', '${esc(studentId)}', '${encodeURIComponent(mapel)}', '${esc(d.key)}')">
                                        ${esc(d.shortLabel)} <em>${cnt}</em>
                                    </button>
                                `;
                            }).join('')}
                        </div>

                        ${visibleItems.length > 0 ? `
                            <div class="rt95-formula-box">
                                <div><strong>📐 Rumus (${esc(activeCatLabel)}):</strong> (${esc(sumExpr)}) ÷ ${visibleItems.length} = <strong>${avgVisible}</strong> (dibulatkan <strong>${Math.round(avgVisible)}</strong>)</div>
                                <div style="margin-top:4px; font-size:0.76rem;">
                                    ⚖️ Nilai Akhir Berbobot Mapel ${esc(mapel)}: <strong>${fullCalc.finalValue ?? '-'}</strong>
                                </div>
                            </div>
                        ` : ''}

                        ${visibleItems.length === 0 ? `
                            <div class="ks-pf-empty-box" style="padding:20px; text-align:center;">
                                Belum ada catatan nilai <strong>${esc(activeCatLabel)}</strong> untuk <strong>${esc(sw.nama)}</strong> pada mapel <strong>${esc(mapel)}</strong>.
                            </div>
                        ` : visibleItems.map(({ entry: e, gradeObj: g, nilai }) => {
                            const isMan = e.sourceType === 'manual';
                            return `
                                <div class="rt95-hist-item">
                                    <div style="flex:1; min-width:210px;">
                                        <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap; margin-bottom:3px;">
                                            <span class="rt95-src-badge ${isMan ? 'is-manual' : 'is-online'}">
                                                ${isMan ? '✍️ Manual' : '💻 Online'}
                                            </span>
                                            <strong style="font-size:0.78rem; color:#334155;">📅 ${esc(formatTanggalId(e.tanggalAsesmen))}</strong>
                                            <span class="ks-group-chip">${esc(String(e.jenis || 'formatif').toUpperCase())}</span>
                                        </div>
                                        <div style="font-weight:700; color:#0f172a; font-size:0.86rem;">${esc(e.judul)}</div>
                                        ${g?.overrideNote ? `<small style="color:#64748b;">Catatan: ${esc(g.overrideNote)}</small>` : ''}
                                    </div>

                                    <div style="display:flex; align-items:center; gap:8px;">
                                        <div style="text-align:center; min-width:48px; padding:5px 9px; border-radius:9px; background:#ffffff; border:1.5px solid #93c5fd;">
                                            <strong style="font-size:1rem; color:#1e3a8a;">${nilai}</strong>
                                        </div>
                                        ${!ctx.isReadOnly ? (
                                            isMan ? `
                                                <button type="button" class="btn-sm btn-soft-primary"
                                                    onclick="window.rt95QuickEditSingleManualScore('${esc(classId)}', '${esc(e.id)}', '${esc(sw.id)}', '${encodeURIComponent(mapel)}', '${esc(activeFilter)}')">
                                                    ✏️ Ubah
                                                </button>
                                            ` : (e.sourcePaketId ? `
                                                <button type="button" class="btn-sm btn-soft-neutral"
                                                    onclick="window.rt95CloseModal(); navigateTo('/guru/analisis-nilai/${encodeURIComponent(e.sourcePaketId)}')">
                                                    🔍 Bedah
                                                </button>
                                            ` : '')
                                        ) : ''}
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        ${!ctx.isReadOnly ? `
                            <button type="button" class="btn-sm btn-soft-primary"
                                onclick="window.rt95OpenManualModal('${esc(classId)}', '', '${esc(mapel)}')">
                                ✍️ + Tambah Nilai Manual ${esc(mapel)}
                            </button>
                        ` : ''}
                        <button type="button" class="btn btn-secondary" onclick="window.rt95CloseModal()">Tutup</button>
                    </div>
                </div>
            </div>
        `;
    };

    window.rt95QuickEditSingleManualScore = function (classId, entryId, studentId, encodedMapel, catFilter = 'all') {
        const students = core().getStudentsForClass(classId) || [];
        const { ledger } = loadAndSyncClassLedger(classId, students);
        const entry = (ledger.entries || []).find(e => e.id === entryId);
        if (!entry) return;
        const cur = entry.grades?.[studentId]?.orig ?? entry.grades?.[studentId]?.final ?? '';
        const input = prompt(`Ubah nilai untuk "${entry.judul}" (${formatTanggalId(entry.tanggalAsesmen)}):`, String(cur));
        if (input === null) return;
        const num = Math.max(0, Math.min(100, Math.round(Number(input))));
        if (isNaN(num)) return;

        if (!entry.grades) entry.grades = {};
        entry.grades[studentId] = {
            ...(entry.grades[studentId] || {}),
            orig: num,
            final: num,
            manualOverride: null
        };
        entry.syncedAt = new Date().toISOString();
        saveClassLedger(classId, ledger);
        if (typeof showToast === 'function') showToast(`✓ Nilai diperbarui menjadi ${num}.`, 'success');
        mountTerpaduWorkspace(true);
        window.rt95OpenHistoryModal(classId, studentId, encodedMapel, catFilter);
    };

    // =========================================================
    // 8. MODAL 3 & 4: PENGATURAN BOBOT & RINCIAN NILAI AKHIR
    // =========================================================
    window.rt95OpenWeightModal = function (classId) {
        const students = core().getStudentsForClass(classId) || [];
        const { weightConfig } = loadAndSyncClassLedger(classId, students);
        const m = weightConfig.mode;

        const root = getModalRoot();
        root.innerHTML = `
            <div class="modal-backdrop" onclick="window.rt95CloseModal()">
                <div class="modal-box adm-modal-compact" style="max-width:540px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#ede9fe; color:#6d28d9;">PENGATURAN PEMBOBOTAN NILAI AKHIR</span>
                            <h3>⚖️ Atur Skema Bobot Nilai Akhir Siswa</h3>
                            <p>Kolom pada tampilan Fokus Per Mapel otomatis menyesuaikan skema bobot yang Anda pilih.</p>
                        </div>
                        <button type="button" class="modal-close" onclick="window.rt95CloseModal()">✕</button>
                    </div>

                    <div class="adm-modal-scroll" style="display:flex; flex-direction:column; gap:12px;">
                        <div class="rt95-form-group">
                            <label for="rt95-w-mode">Skema Pembobotan Utama</label>
                            <select id="rt95-w-mode" class="form-control" onchange="window.rt95ToggleWeightModeUI(this.value)">
                                <option value="kurmer" ${m === 'kurmer' ? 'selected' : ''}>Skema Kurikulum Merdeka (Formatif / Sumatif / STS / SAS)</option>
                                <option value="pk7030" ${m === 'pk7030' ? 'selected' : ''}>Skema Pengetahuan (70%) & Keterampilan (30%)</option>
                            </select>
                        </div>

                        <div id="rt95-box-kurmer" style="display:${m === 'kurmer' ? 'grid' : 'none'};" class="rt95-form-grid">
                            <div class="rt95-form-group">
                                <label>Formatif (%)</label>
                                <input type="number" id="rt95-w-fmt" class="form-control" min="0" max="100" value="${weightConfig.kurmer.formatif}">
                            </div>
                            <div class="rt95-form-group">
                                <label>Sumatif Lingkup Materi (%)</label>
                                <input type="number" id="rt95-w-smt" class="form-control" min="0" max="100" value="${weightConfig.kurmer.sumatif}">
                            </div>
                            <div class="rt95-form-group">
                                <label>STS / PTS (%)</label>
                                <input type="number" id="rt95-w-sts" class="form-control" min="0" max="100" value="${weightConfig.kurmer.sts}">
                            </div>
                            <div class="rt95-form-group">
                                <label>SAS / PAS (%)</label>
                                <input type="number" id="rt95-w-sas" class="form-control" min="0" max="100" value="${weightConfig.kurmer.sas}">
                            </div>
                        </div>

                        <div id="rt95-box-pk7030" style="display:${m === 'pk7030' ? 'grid' : 'none'};" class="rt95-form-grid">
                            <div class="rt95-form-group">
                                <label>Pengetahuan (%)</label>
                                <input type="number" id="rt95-w-peng" class="form-control" min="0" max="100" value="${weightConfig.pk7030.pengetahuan}">
                            </div>
                            <div class="rt95-form-group">
                                <label>Keterampilan (%)</label>
                                <input type="number" id="rt95-w-ket" class="form-control" min="0" max="100" value="${weightConfig.pk7030.keterampilan}">
                            </div>
                        </div>

                        <div class="rt95-form-group">
                            <label for="rt95-w-policy">Kebijakan Nilai Remedial</label>
                            <select id="rt95-w-policy" class="form-control">
                                <option value="max" ${weightConfig.policy === 'max' ? 'selected' : ''}>Ambil Nilai Tertinggi (Asli vs Remedial)</option>
                                <option value="kktp" ${weightConfig.policy === 'kktp' ? 'selected' : ''}>Batas Maksimal KKTP</option>
                                <option value="avg" ${weightConfig.policy === 'avg' ? 'selected' : ''}>Rata-Rata (Asli + Remedial) ÷ 2</option>
                            </select>
                        </div>

                        <div class="rt95-formula-box" style="font-size:0.76rem;">
                            💡 Jika salah satu kategori belum memiliki nilai (misal SAS belum dilaksanakan), bobot kategori yang sudah ada otomatis dinormalisasi secara proporsional.
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="window.rt95CloseModal()">Batal</button>
                        <button type="button" class="btn btn-primary" onclick="window.rt95SaveWeightConfig('${esc(classId)}')">
                            💾 Simpan Bobot & Hitung Ulang
                        </button>
                    </div>
                </div>
            </div>
        `;
    };

    window.rt95ToggleWeightModeUI = function (mode) {
        const b1 = document.getElementById('rt95-box-kurmer');
        const b2 = document.getElementById('rt95-box-pk7030');
        if (b1) b1.style.display = mode === 'kurmer' ? 'grid' : 'none';
        if (b2) b2.style.display = mode === 'pk7030' ? 'grid' : 'none';
    };

    window.rt95SaveWeightConfig = function (classId) {
        const mode = document.getElementById('rt95-w-mode')?.value === 'pk7030' ? 'pk7030' : 'kurmer';
        const kurmer = {
            formatif: Math.max(0, Number(document.getElementById('rt95-w-fmt')?.value) || 0),
            sumatif: Math.max(0, Number(document.getElementById('rt95-w-smt')?.value) || 0),
            sts: Math.max(0, Number(document.getElementById('rt95-w-sts')?.value) || 0),
            sas: Math.max(0, Number(document.getElementById('rt95-w-sas')?.value) || 0)
        };
        const pk7030 = {
            pengetahuan: Math.max(0, Number(document.getElementById('rt95-w-peng')?.value) || 0),
            keterampilan: Math.max(0, Number(document.getElementById('rt95-w-ket')?.value) || 0)
        };
        const policy = document.getElementById('rt95-w-policy')?.value || 'max';

        const sumActive = mode === 'pk7030'
            ? (pk7030.pengetahuan + pk7030.keterampilan)
            : (kurmer.formatif + kurmer.sumatif + kurmer.sts + kurmer.sas);

        if (sumActive <= 0) {
            if (typeof showToast === 'function') showToast('Total bobot tidak boleh 0%.', 'warning');
            return;
        }

        const students = core().getStudentsForClass(classId) || [];
        const { ledger } = loadAndSyncClassLedger(classId, students);
        ledger.weightConfig = { mode, kurmer, pk7030, policy };
        ledger.policy = policy;
        saveClassLedger(classId, ledger);

        window.rt95CloseModal();
        if (typeof showToast === 'function') showToast('⚖️ Pengaturan bobot diterapkan — tabel & Nilai Akhir diperbarui!', 'success');
        mountTerpaduWorkspace(true);
    };

    window.rt95OpenFinalBreakdownModal = function (classId, studentId, encodedMapel = '') {
        const mapel = decodeURIComponent(encodedMapel || '');
        const ctx = getTeacherContext();
        if (!ctx) return;
        const students = core().getStudentsForClass(classId) || ctx.students;
        const sw = students.find(s => String(s.id) === String(studentId));
        if (!sw) return;

        const { ledger, weightConfig } = loadAndSyncClassLedger(classId, students);
        const scopedEntries = (ledger.entries || []).filter(e => (!mapel || e.mapel === mapel));
        const items = [];
        scopedEntries.forEach(e => {
            const g = e.grades?.[sw.id];
            const val = computeEffectiveScore(g, e.kktpAmbang, weightConfig.policy);
            if (val !== null) items.push({ entry: e, gradeObj: g, nilai: val });
        });

        const fc = computeWeightedGrade(items, weightConfig);
        const root = getModalRoot();
        root.innerHTML = `
            <div class="modal-backdrop" onclick="window.rt95CloseModal()">
                <div class="modal-box adm-modal-compact" style="max-width:580px;" onclick="event.stopPropagation()">
                    <div class="modal-head">
                        <div>
                            <span class="shortcut-tag" style="background:#e0e7ff; color:#312e81;">RINCIAN PEMBOBOTAN NILAI AKHIR</span>
                            <h3>🏆 ${esc(sw.nama)} ${mapel ? `— ${esc(mapel)}` : '(Semua Mapel)'}</h3>
                            <p>Skema aktif: ${fc.mode === 'pk7030' ? 'Pengetahuan & Keterampilan' : 'Kurikulum Merdeka (Formatif / Sumatif / STS / SAS)'}</p>
                        </div>
                        <button type="button" class="modal-close" onclick="window.rt95CloseModal()">✕</button>
                    </div>

                    <div class="adm-modal-scroll">
                        <table class="data-table al82-mini-table">
                            <thead>
                                <tr>
                                    <th>Komponen Bobot</th>
                                    <th class="col-center">Jumlah Nilai</th>
                                    <th class="col-center">Rata-Rata</th>
                                    <th class="col-center">Bobot</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${fc.breakdown.map(b => `
                                    <tr>
                                        <td><strong>${esc(b.label)}</strong></td>
                                        <td class="col-center">${b.count}</td>
                                        <td class="col-center">${b.exactAvg !== null ? `<strong>${b.exactAvg}</strong>` : '<span style="color:#94a3b8;">Belum ada</span>'}</td>
                                        <td class="col-center">${b.weight}%</td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>

                        <div class="rt95-formula-box" style="margin-top:10px;">
                            <strong>Nilai Akhir Berbobot:</strong> ${fc.finalValue ?? '-'} (dibulatkan <strong>${fc.finalValue !== null ? Math.round(fc.finalValue) : '-'}</strong>)<br>
                            <small>Total bobot komponen terisi: ${fc.activeWeightTotal || 0}% • Total penilaian masuk: ${items.length} sesi.</small>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="window.rt95CloseModal()">Tutup</button>
                    </div>
                </div>
            </div>
        `;
    };

    // =========================================================
    // 9. CETAK REKAP LEGAL PUTIH HEMAT TINTA (TANPA KOP SURAT)
    // =========================================================
    window.rt95PrintRekapLegal = function (classId) {
        const ctx = getTeacherContext();
        if (!ctx) return;
        const students = core().getStudentsForClass(classId) || ctx.students;
        const activeClass = ctx.allowedClasses.find(c => String(c.id) === String(classId)) || ctx.activeClass;
        const { ledger, weightConfig } = loadAndSyncClassLedger(classId, students);
        const an = buildTerpaduAnalytics(students, ledger, weightConfig);

        const isLeger = state.activeViewTab === 'leger';
        const isLandscape = isLeger && an.recordedMapels.length > 6;
        const pageSize = isLandscape ? '14in 8.5in landscape' : '8.5in 14in portrait';

        const titleText = isLeger
            ? `LEGER REKAP PENILAIAN SEMUA MAPEL — ${activeClass.namaKelas.toUpperCase()}`
            : `REKAP PENILAIAN ${an.activeMapel.toUpperCase()} — ${activeClass.namaKelas.toUpperCase()}`;

        const tableHtml = isLeger
            ? `
                <table>
                    <thead>
                        <tr>
                            <th style="width:28px;">No</th>
                            <th style="text-align:left;">Nama Siswa</th>
                            ${an.recordedMapels.map(m => `<th>${esc(getMapelShortCode(m))}</th>`).join('')}
                            <th>Rata Akhir</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${an.legerRows.map((r, i) => `
                            <tr>
                                <td class="c">${i + 1}</td>
                                <td>${esc(r.student.nama)}</td>
                                ${an.recordedMapels.map(m => {
                                    const st = r.summaryByMapel[m];
                                    return `<td class="c">${st && st.count > 0 ? st.avg : '-'}</td>`;
                                }).join('')}
                                <td class="c"><strong>${r.overallFinal !== null ? Math.round(r.overallFinal) : '-'}</strong></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            `
            : `
                <table>
                    <thead>
                        <tr>
                            <th style="width:30px;">No</th>
                            <th style="text-align:left;">Nama Siswa</th>
                            ${an.catDefs.map(d => `<th>${esc(d.shortLabel)} (${d.weight}%)</th>`).join('')}
                            <th>Nilai Akhir</th>
                            <th>Ket. KKTP</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${an.mode1Rows.map((r, i) => {
                            const fv = r.calc.finalValue;
                            const ket = fv === null ? '-' : (fv >= r.kktp ? 'Tuntas' : 'Bimbingan');
                            return `
                                <tr>
                                    <td class="c">${i + 1}</td>
                                    <td>${esc(r.student.nama)}</td>
                                    ${an.catDefs.map(d => {
                                        const c = r.catMap[d.key];
                                        return `<td class="c">${c && c.count > 0 ? c.avg : '-'}</td>`;
                                    }).join('')}
                                    <td class="c"><strong>${fv !== null ? Math.round(fv) : '-'}</strong></td>
                                    <td class="c">${ket}</td>
                                </tr>
                            `;
                        }).join('')}
                    </tbody>
                </table>
            `;

        const html = `
            <!DOCTYPE html>
            <html lang="id">
            <head>
                <meta charset="UTF-8">
                <title>${esc(titleText)}</title>
                <style>
                    @page { size: ${pageSize}; margin: 12mm; }
                    body { margin: 0; font-family: Arial, sans-serif; background: #ffffff; color: #0f172a; font-size: 9.5pt; }
                    h2 { margin: 0 0 3px; font-size: 12.5pt; text-align: center; }
                    .sub { text-align: center; font-size: 8.6pt; color: #334155; margin-bottom: 12px; }
                    table { width: 100%; border-collapse: collapse; }
                    th, td { border: 1px solid #334155; padding: 5px 6px; }
                    th { background: #ffffff; font-weight: 700; text-align: center; font-size: 8.5pt; }
                    td.c { text-align: center; }
                    .sign-row { margin-top: 22px; display: flex; justify-content: flex-end; }
                    .sign-box { width: 220px; text-align: center; font-size: 9pt; }
                    .sign-space { height: 52px; }
                </style>
            </head>
            <body>
                <h2>${esc(titleText)}</h2>
                <div class="sub">${esc(ctx.school.nama || '')} • Dicetak ${esc(formatTanggalId(todayISO()))} • Gabungan Manual & Online</div>
                ${tableHtml}
                <div class="sign-row">
                    <div class="sign-box">
                        <div>Guru Kelas / Pengampu,</div>
                        <div class="sign-space"></div>
                        <div><strong>${esc(ctx.sess.nama || '________________')}</strong></div>
                    </div>
                </div>
                <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 300); };<\/script>
            </body>
            </html>
        `;

        const w = window.open('', '_blank');
        if (w) {
            w.document.open();
            w.document.write(html);
            w.document.close();
        }
    };

    // =========================================================
    // 10. KONTROL UI & PENJAGA MOUNT (ANTI-JITTER)
    // =========================================================
    window.rt95SetViewTab = function (tab) {
        state.activeViewTab = tab;
        mountTerpaduWorkspace(true);
    };

    window.rt95SelectActiveMapel = function (encodedMapel) {
        state.selectedMapel = decodeURIComponent(encodedMapel || '');
        mountTerpaduWorkspace(true);
    };

    window.rt95SelectClass = function (cid) {
        state.selectedClassId = cid;
        state.selectedMapel = '';
        state.filterSesiMapel = 'all';
        mountTerpaduWorkspace(true);
    };

    window.rt95SetFilterSource = function (src) {
        state.filterSource = src || 'all';
        mountTerpaduWorkspace(true);
    };

    window.rt95SetFilterMonth = function (ym) {
        state.filterMonth = ym || 'all';
        mountTerpaduWorkspace(true);
    };

    window.rt95SetFilterSesiMapel = function (m) {
        state.filterSesiMapel = m || 'all';
        mountTerpaduWorkspace(true);
    };

    function scheduleMount() {
        if (state.mountTimer) clearTimeout(state.mountTimer);
        state.mountTimer = setTimeout(() => mountTerpaduWorkspace(false), 120);
    }

    window.addEventListener('hashchange', () => {
        state.lastMountSig = '';
        setTimeout(() => mountTerpaduWorkspace(true), 160);
    });

    window.addEventListener('DOMContentLoaded', () => {
        const obs = new MutationObserver((mutations) => {
            const p = getHashPath().toLowerCase();
            if (!p.startsWith('/guru/rekap-penilaian') && !p.startsWith('/guru/rekap-nilai') && !p.startsWith('/guru/analisis-nilai')) {
                clearHostFlags();
                return;
            }
            const touchedInternal = mutations.every(m =>
                m.target && m.target.closest && (m.target.closest('#rt95-modal-root') || m.target.closest('#rt95-terpadu-root') || m.target.closest('#rt95-analisis-toggle-wrap'))
            );
            if (touchedInternal) return;
            scheduleMount();
        });
        obs.observe(document.body, { childList: true, subtree: true });

        setTimeout(() => mountTerpaduWorkspace(true), 320);
    });
})();
