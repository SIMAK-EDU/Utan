/* =========================================================
   TAHAP 26: KAMUS MATA PELAJARAN BAKU SD (KURIKULUM MERDEKA)
   & PONDASI ISOLASI DATA MULTI-SEKOLAH / MULTI-KELAS (EduDB)
   ========================================================= */

const ACTIVE_CLASS_STORAGE_KEY = 'edusmart_active_class_id';
const ACTIVE_SCHOOL_STORAGE_KEY = 'edusmart_active_school_id';

// =========================================================
// 1. KAMUS MATA PELAJARAN BAKU SD (3 LAPIS PENAMAAN + URUTAN)
// =========================================================
const MAPEL_BAKU_SD = [
    {
        kode: 'PAI',
        namaResmi: 'Pendidikan Agama dan Budi Pekerti',
        labelSingkat: 'PAI',
        urutan: 1,
        alias: ['pai', 'agama', 'agama islam', 'pabp', 'pendidikan agama', 'pendidikan agama islam', 'pend. agama', 'budi pekerti']
    },
    {
        kode: 'PP',
        namaResmi: 'Pendidikan Pancasila',
        labelSingkat: 'Pancasila',
        urutan: 2,
        alias: ['pp', 'pkn', 'ppkn', 'pancasila', 'pend. pancasila', 'pendidikan kewarganegaraan']
    },
    {
        kode: 'BIND',
        namaResmi: 'Bahasa Indonesia',
        labelSingkat: 'B. Ind',
        urutan: 3,
        alias: ['bind', 'b.ind', 'b. ind', 'b indo', 'b. indo', 'b.indo', 'bahasa indonesia', 'bhs indonesia', 'bhs. indonesia', 'indonesia']
    },
    {
        kode: 'MTK',
        namaResmi: 'Matematika',
        labelSingkat: 'MTK',
        urutan: 4,
        alias: ['mtk', 'mat', 'matematika', 'math']
    },
    {
        kode: 'IPAS',
        namaResmi: 'Ilmu Pengetahuan Alam dan Sosial',
        labelSingkat: 'IPAS',
        urutan: 5,
        alias: ['ipas', 'ipa', 'ips', 'ilmu pengetahuan alam', 'ilmu pengetahuan sosial', 'ilmu pengetahuan alam dan sosial', 'sains']
    },
    {
        kode: 'SENI',
        namaResmi: 'Seni dan Budaya',
        labelSingkat: 'Seni',
        urutan: 6,
        alias: ['seni', 'sbdp', 'sbk', 'seni budaya', 'seni dan budaya', 'seni rupa', 'seni musik', 'seni tari', 'seni teater']
    },
    {
        kode: 'PJOK',
        namaResmi: 'Pendidikan Jasmani, Olahraga, dan Kesehatan',
        labelSingkat: 'PJOK',
        urutan: 7,
        alias: ['pjok', 'penjas', 'penjasorkes', 'olahraga', 'olah raga', 'pendidikan jasmani', 'jasmani']
    },
    {
        kode: 'BING',
        namaResmi: 'Bahasa Inggris',
        labelSingkat: 'B. Ing',
        urutan: 8,
        alias: ['bing', 'b.ing', 'b. ing', 'b inggris', 'b. inggris', 'b.inggris', 'bahasa inggris', 'bhs inggris', 'english']
    },
    {
        kode: 'MULOK',
        namaResmi: 'Muatan Lokal',
        labelSingkat: 'Mulok',
        urutan: 9,
        alias: ['mulok', 'muatan lokal']
    }
];

const SINGKATAN_TETAP_UPPER = new Set([
    'SD', 'SDN', 'SDI', 'SDIT', 'MI', 'MIN', 'PAI', 'PABP', 'PPKN', 'PKN',
    'MTK', 'IPAS', 'IPA', 'IPS', 'PJOK', 'SBDP', 'BTQ', 'BTA', 'TIK', 'PBB', 'NKRI'
]);

// Merapikan teks ke Title Case rapi (tahan huruf besar semua / kecil semua / spasi ganda)
function formatTitleCaseIndo(teks = '') {
    const bersih = String(teks || '').trim().replace(/\s+/g, ' ');
    if (!bersih) return '';
    return bersih.split(' ').map((kata, idx) => {
        const upper = kata.toUpperCase();
        const lower = kata.toLowerCase();
        if (SINGKATAN_TETAP_UPPER.has(upper)) return upper;
        if (idx > 0 && ['dan', 'di', 'ke', 'dari', 'yang', 'untuk', 'pada'].includes(lower)) return lower;
        return lower.charAt(0).toUpperCase() + lower.slice(1);
    }).join(' ');
}

// Kunci pembanding anti-typo untuk nama sekolah (abaikan huruf besar/kecil, spasi, tanda baca)
function normalisasiKunciSekolah(nama = '') {
    return String(nama || '')
        .toLowerCase()
        .replace(/sekolah dasar negeri/g, 'sdn')
        .replace(/sd negeri/g, 'sdn')
        .replace(/[^a-z0-9]/g, '');
}

// Normalisasi input mata pelajaran ke Kamus Mapel Baku SD
function normalisasiMapelSD(inputNama = '') {
    const raw = String(inputNama || '').trim().replace(/\s+/g, ' ');
    if (!raw) {
        return { kode: '', namaResmi: '', labelSingkat: '', urutan: 99, isMulok: false };
    }

    const low = raw.toLowerCase();

    // 1. Cek kecocokan kode, nama resmi, label singkat, atau alias
    for (const m of MAPEL_BAKU_SD) {
        if (
            low === m.kode.toLowerCase() ||
            low === m.namaResmi.toLowerCase() ||
            low === m.labelSingkat.toLowerCase() ||
            m.alias.includes(low)
        ) {
            return {
                kode: m.kode,
                namaResmi: m.namaResmi,
                labelSingkat: m.labelSingkat,
                urutan: m.urutan,
                isMulok: m.kode === 'MULOK'
            };
        }
    }

    // 2. Cek jika berformat "Muatan Lokal (Bahasa Daerah)" atau "Mulok - BTQ"
    const mulokMatch = raw.match(/^(?:muatan\s+lokal|mulok)\s*[\(\-:]\s*([^\)]+)\)?$/i);
    if (mulokMatch) {
        const sub = formatTitleCaseIndo(mulokMatch[1]);
        const singkat = sub.length <= 10 ? sub : (sub.slice(0, 9).trim() + '.');
        const slug = sub.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'KHUSUS';
        return {
            kode: `MULOK_${slug}`,
            namaResmi: `Muatan Lokal (${sub})`,
            labelSingkat: singkat,
            urutan: 9,
            isMulok: true
        };
    }

    // 3. Mapel lokal/khusus lainnya (Title Case rapi & label tabel maks 10 karakter)
    const rapi = formatTitleCaseIndo(raw);
    const labelPendek = rapi.length <= 10 ? rapi : (rapi.slice(0, 9).trim() + '.');
    const slug = rapi.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8) || 'LAIN';
    return {
        kode: `MULOK_${slug}`,
        namaResmi: rapi,
        labelSingkat: labelPendek,
        urutan: 10,
        isMulok: true
    };
}

function getNamaResmiMapel(nama) {
    return normalisasiMapelSD(nama).namaResmi;
}

function formatLabelTabelMapel(nama) {
    return normalisasiMapelSD(nama).labelSingkat;
}

function getKodeMapelBaku(nama) {
    return normalisasiMapelSD(nama).kode;
}

function samaMapelBaku(namaA, namaB) {
    const a = normalisasiMapelSD(namaA);
    const b = normalisasiMapelSD(namaB);
    if (!a.namaResmi || !b.namaResmi) return false;
    return a.kode === b.kode && a.namaResmi.toLowerCase() === b.namaResmi.toLowerCase();
}

// Mengurutkan & menggabungkan daftar mapel sesuai urutan resmi Kurikulum Merdeka SD
function urutkanDaftarMapelBaku(daftarNama = []) {
    const unikMap = new Map();
    (daftarNama || []).forEach(nm => {
        const info = normalisasiMapelSD(nm);
        if (!info.namaResmi) return;
        const key = `${info.kode}__${info.namaResmi.toLowerCase()}`;
        if (!unikMap.has(key)) {
            unikMap.set(key, info);
        }
    });

    return Array.from(unikMap.values())
        .sort((a, b) => a.urutan - b.urutan || a.namaResmi.localeCompare(b.namaResmi, 'id'))
        .map(item => item.namaResmi);
}

// =========================================================
// 2. ATURAN FASE OTOMATIS, KUOTA JP & ID HIERARKIS SEKOLAH/KELAS
// =========================================================
function hitungFaseDariTingkat(tingkat = 'IV') {
    const t = String(tingkat || 'IV').toUpperCase().trim();
    if (t === 'I' || t === 'II' || t === '1' || t === '2') return 'Fase A';
    if (t === 'III' || t === 'IV' || t === '3' || t === '4') return 'Fase B';
    return 'Fase C';
}

function hitungKuotaJpDariTingkat(tingkat = 'IV') {
    const t = String(tingkat || 'IV').toUpperCase().trim();
    if (t === 'I' || t === 'II') return 216;
    if (t === 'VI') return 224;
    return 252;
}

function formatLabelKelasLengkap(tingkat = 'IV', rombel = '') {
    const t = String(tingkat || 'IV').toUpperCase().trim();
    const r = String(rombel || '').toUpperCase().trim();
    return r ? `Kelas ${t}-${r}` : `Kelas ${t}`;
}

function buatSchoolId(npsn) {
    const clean = String(npsn || '50200001').replace(/[^0-9A-Za-z]/g, '').toUpperCase() || '50200001';
    return `sch_${clean}`;
}

function buatClassId(npsn, tingkat, rombel = '') {
    const cleanNpsn = String(npsn || '50200001').replace(/[^0-9A-Za-z]/g, '').toUpperCase() || '50200001';
    const t = String(tingkat || 'IV').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'IV';
    const r = String(rombel || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    return `cls_${cleanNpsn}_${t}${r}`;
}

function buatKodeGabungSekolah(namaSekolah = 'SDN') {
    const huruf = String(namaSekolah || 'SDN')
        .toUpperCase()
        .replace(/[^A-Z]/g, '')
        .slice(0, 3)
        .padEnd(3, 'S');
    const angka = Math.floor(100 + Math.random() * 900);
    return `${huruf}-${angka}`;
}

// =========================================================
// 3. PEMISAHAN KUNCI GLOBAL vs KUNCI TERISOLASI PER KELAS (EduDB)
// =========================================================
const CLASS_SCOPED_EDUDB_KEYS = new Set([
    'siswa',
    'jadwal',
    'ekskul',
    'presensi',
    'penilaian_akademik',
    'dpl_penilaian',
    'raport_config',
    'kokurikuler_config',
    'kokurikuler_program',
    'kokurikuler_formatif',
    'kokurikuler_jurnal_7kaih',
    'kokurikuler_sumatif',
    'kokurikuler_rapor_custom',
    'kokurikuler_evaluasi',
    'ekskul_config',
    'ekskul_presensi',
    'ekskul_penilaian',
    'ekskul_rapor_custom',
    'asesmen_paket',
    'asesmen_jawaban'
]);

let tenantCoreInitialized = false;
let _rawEduGet = null;
let _rawEduSet = null;

function initTenantAndMapelCore() {
    if (typeof EduDB === 'undefined' || typeof EduDB.get !== 'function' || typeof EduDB.set !== 'function') {
        return;
    }

    if (!tenantCoreInitialized) {
        tenantCoreInitialized = true;
        _rawEduGet = EduDB.get.bind(EduDB);
        _rawEduSet = EduDB.set.bind(EduDB);

        // Sediakan metode akses langsung & lintas kelas pada EduDB
        EduDB.getRaw = (key, fallback) => _rawEduGet(key, fallback);
        EduDB.setRaw = (key, val) => _rawEduSet(key, val);
        EduDB.getForClass = (classId, key, fallback) => {
            if (!classId || !CLASS_SCOPED_EDUDB_KEYS.has(key)) return _rawEduGet(key, fallback);
            return _rawEduGet(`${classId}__${key}`, fallback);
        };
        EduDB.setForClass = (classId, key, val) => {
            if (!classId || !CLASS_SCOPED_EDUDB_KEYS.has(key)) return _rawEduSet(key, val);
            return _rawEduSet(`${classId}__${key}`, val);
        };

        // Jalankan migrasi otomatis 1x (Zero Data Loss) sebelum membungkus EduDB
        migrasiDataLamaKeTenantDefault();

        // Bungkus EduDB.get dan EduDB.set agar otomatis terisolasi per classId aktif
        pasangWrapperScopedEduDB();

        // Pasang peningkatan UI ringan (Kamus Mapel di 1.2 Jadwal & Pita Konteks di Dashboard)
        pasangListenerEnhancerTenant();
    }

    // Jalankan enhancer UI untuk rute yang sedang dibuka
    setTimeout(terapkanEnhancerUIRuteAktif, 45);
}

// =========================================================
// 4. MIGRASI OTOMATIS DATA LAMA KE STRUKTUR MULTI-SEKOLAH (AMAN)
// =========================================================
function migrasiDataLamaKeTenantDefault() {
    const sudahMigrasi = _rawEduGet('tenant_migration_v26_done', false);
    const now = new Date().toISOString();

    let schools = _rawEduGet('admin_schools', []);
    let classes = _rawEduGet('admin_classes', []);
    const settings = _rawEduGet('admin_settings', {}) || {};
    const kokuCfgLama = _rawEduGet('kokurikuler_config', null) || {};

    // 1. Pastikan minimal ada 1 sekolah default dari pengaturan saat ini
    if (!Array.isArray(schools) || schools.length === 0) {
        const namaSekolah = formatTitleCaseIndo(settings.namaSekolah || 'Sekolah Dasar Negeri');
        const npsn = String(settings.npsn || '50200001').replace(/[^0-9]/g, '') || '50200001';
        const schoolId = buatSchoolId(npsn);

        schools = [{
            id: schoolId,
            npsn,
            nama: namaSekolah,
            namaKey: normalisasiKunciSekolah(namaSekolah),
            joinCode: buatKodeGabungSekolah(namaSekolah),
            createdAt: now,
            updatedAt: now
        }];
        _rawEduSet('admin_schools', schools);
    }

    const defaultSchool = schools[0];

    // 2. Pastikan minimal ada 1 kelas/rombel default
    if (!Array.isArray(classes) || classes.length === 0) {
        const tingkatAwal = kokuCfgLama.kelasSD || 'IV';
        const rombelAwal = '';
        const classId = buatClassId(defaultSchool.npsn, tingkatAwal, rombelAwal);

        classes = [{
            id: classId,
            schoolId: defaultSchool.id,
            tingkat: tingkatAwal,
            rombel: rombelAwal,
            namaKelas: formatLabelKelasLengkap(tingkatAwal, rombelAwal),
            fase: hitungFaseDariTingkat(tingkatAwal),
            waliKelasId: 'usr_guru_default',
            createdAt: now,
            updatedAt: now
        }];
        _rawEduSet('admin_classes', classes);
    }

    const defaultClass = classes[0];

    // 3. Pindahkan data lama (Tahap 1–25) ke namespace kelas default (hanya 1x)
    if (!sudahMigrasi) {
        const SENTINEL = '__EDUDB_MISSING__';

        CLASS_SCOPED_EDUDB_KEYS.forEach(key => {
            const scopedKey = `${defaultClass.id}__${key}`;
            const sudahAdaScoped = _rawEduGet(scopedKey, SENTINEL);
            if (sudahAdaScoped !== SENTINEL) return;

            const dataLama = _rawEduGet(key, SENTINEL);
            if (dataLama !== SENTINEL) {
                let dataFinal = dataLama;
                // Sekalian rapikan nama mata pelajaran pada jadwal & penilaian lama
                if (key === 'jadwal' && Array.isArray(dataLama)) {
                    dataFinal = normalisasiArrayJadwalMapel(dataLama);
                } else if (key === 'penilaian_akademik' && Array.isArray(dataLama)) {
                    dataFinal = normalisasiArrayPenilaianMapel(dataLama);
                }
                _rawEduSet(scopedKey, dataFinal);
            }
        });

        // Lengkapi metadata schoolId, classId, rombel, fase pada semua akun di admin_users
        const users = _rawEduGet('admin_users', []);
        if (Array.isArray(users) && users.length > 0) {
            const updatedUsers = users.map(u => {
                const tingkat = ['I', 'II', 'III', 'IV', 'V', 'VI'].includes(u.kelasDiampu)
                    ? u.kelasDiampu
                    : defaultClass.tingkat;
                const mapelInfo = u.subRole === 'Guru Mapel' && u.mapelDiampu && u.mapelDiampu !== '-'
                    ? normalisasiMapelSD(u.mapelDiampu)
                    : null;

                return {
                    ...u,
                    schoolId: u.schoolId || defaultSchool.id,
                    sekolah: u.sekolah || defaultSchool.nama,
                    tingkat: u.role === 'guru' ? (u.tingkat || tingkat) : '-',
                    rombel: u.rombel || '',
                    fase: u.role === 'guru' ? (u.fase || hitungFaseDariTingkat(tingkat)) : '-',
                    classId: u.role === 'guru' && u.subRole !== 'Guru Mapel'
                        ? (u.classId || defaultClass.id)
                        : (u.classId || ''),
                    mapelKode: mapelInfo ? mapelInfo.kode : (u.mapelKode || ''),
                    mapelDiampu: mapelInfo ? mapelInfo.namaResmi : (u.mapelDiampu || '-')
                };
            });
            _rawEduSet('admin_users', updatedUsers);
        }

        _rawEduSet('tenant_migration_v26_done', true);
    }
}

function normalisasiArrayJadwalMapel(arr) {
    if (!Array.isArray(arr)) return arr;
    return arr.map(item => {
        if (!item || !item.mapel) return item;
        const info = normalisasiMapelSD(item.mapel);
        return {
            ...item,
            mapel: info.namaResmi,
            mapelKode: info.kode,
            mapelSingkat: info.labelSingkat
        };
    });
}

function normalisasiArrayPenilaianMapel(arr) {
    if (!Array.isArray(arr)) return arr;
    return arr.map(item => {
        if (!item || !item.mapel) return item;
        const info = normalisasiMapelSD(item.mapel);
        return {
            ...item,
            mapel: info.namaResmi,
            mapelKode: info.kode
        };
    });
}

// =========================================================
// 5. KONTEKS AKTIF & WRAPPER SCOPED EduDB
// =========================================================
function getDaftarSekolahTerdaftar() {
    return _rawEduGet ? _rawEduGet('admin_schools', []) : EduDB.get('admin_schools', []);
}

function getDaftarKelasTerdaftar(schoolId = null) {
    const all = _rawEduGet ? _rawEduGet('admin_classes', []) : EduDB.get('admin_classes', []);
    if (!schoolId) return all;
    return all.filter(c => c.schoolId === schoolId);
}

function setKonteksKelasAktif(classId) {
    if (!classId) {
        sessionStorage.removeItem(ACTIVE_CLASS_STORAGE_KEY);
        return;
    }
    const cls = getDaftarKelasTerdaftar().find(c => c.id === classId);
    if (cls) {
        sessionStorage.setItem(ACTIVE_CLASS_STORAGE_KEY, cls.id);
        sessionStorage.setItem(ACTIVE_SCHOOL_STORAGE_KEY, cls.schoolId);
    }
}

function getActiveTenantContext() {
    const schools = getDaftarSekolahTerdaftar();
    const classes = getDaftarKelasTerdaftar();
    const defaultSchool = schools[0] || { id: 'sch_50200001', npsn: '50200001', nama: 'Sekolah Dasar Negeri', joinCode: 'SDN-001' };
    const defaultClass = classes[0] || { id: 'cls_50200001_IV', schoolId: defaultSchool.id, tingkat: 'IV', rombel: '', namaKelas: 'Kelas IV', fase: 'Fase B' };

    const session = _rawEduGet ? _rawEduGet('session', null) : null;
    const overrideClassId = sessionStorage.getItem(ACTIVE_CLASS_STORAGE_KEY);

    let activeClass = null;

    // 1. Jika ada override kelas aktif (misal dipakai Guru Mapel / Admin / Kepsek)
    if (overrideClassId) {
        activeClass = classes.find(c => c.id === overrideClassId) || null;
    }

    // 2. Tentukan berdasarkan sesi login saat ini
    if (!activeClass && session) {
        if (session.role === 'siswa') {
            if (session.classId) {
                activeClass = classes.find(c => c.id === session.classId) || null;
            }
            if (!activeClass && session.siswaId) {
                // Cari kelas yang memiliki siswaId tersebut
                for (const c of classes) {
                    const listSw = _rawEduGet(`${c.id}__siswa`, []);
                    if (Array.isArray(listSw) && listSw.some(sw => sw.id === session.siswaId)) {
                        activeClass = c;
                        break;
                    }
                }
            }
        } else if (session.role === 'guru') {
            const users = _rawEduGet('admin_users', []);
            const u = users.find(x => (session.userId && x.id === session.userId) || (session.username && x.username === session.username));
            if (u && u.classId) {
                activeClass = classes.find(c => c.id === u.classId) || null;
            } else if (u && u.schoolId) {
                activeClass = classes.find(c => c.schoolId === u.schoolId) || null;
            }
        } else if (session.role === 'kepsek') {
            const users = _rawEduGet('admin_users', []);
            const u = users.find(x => (session.userId && x.id === session.userId) || (session.username && x.username === session.username));
            if (u && u.schoolId) {
                activeClass = classes.find(c => c.schoolId === u.schoolId) || null;
            }
        }
    }

    if (!activeClass) activeClass = defaultClass;
    const activeSchool = schools.find(s => s.id === activeClass.schoolId) || defaultSchool;

    return {
        school: activeSchool,
        kelas: activeClass,
        schoolId: activeSchool.id,
        classId: activeClass.id
    };
}

function pasangWrapperScopedEduDB() {
    EduDB.get = function (key, fallback) {
        if (!CLASS_SCOPED_EDUDB_KEYS.has(key)) {
            return _rawEduGet(key, fallback);
        }

        const session = _rawEduGet('session', null);

        // Khusus saat belum login (Halaman Login): gabungkan daftar siswa semua kelas agar siswa rombel mana pun bisa login
        if (!session && key === 'siswa') {
            const classes = getDaftarKelasTerdaftar();
            const gabungan = [];
            classes.forEach(c => {
                const list = _rawEduGet(`${c.id}__siswa`, []);
                if (Array.isArray(list)) {
                    list.forEach(sw => gabungan.push({ ...sw, _classId: c.id, _schoolId: c.schoolId }));
                }
            });
            return gabungan.length > 0 ? gabungan : fallback;
        }

        const ctx = getActiveTenantContext();
        const val = _rawEduGet(`${ctx.classId}__${key}`, '__EDUDB_MISSING__');
        if (val !== '__EDUDB_MISSING__') return val;

        return fallback;
    };

    EduDB.set = function (key, value) {
        if (!CLASS_SCOPED_EDUDB_KEYS.has(key)) {
            return _rawEduSet(key, value);
        }

        let payload = value;
        // Terapkan aturan penulisan Mapel Baku otomatis saat menyimpan Jadwal, Penilaian, atau Asesmen
        if (key === 'jadwal' && Array.isArray(value)) {
            payload = normalisasiArrayJadwalMapel(value);
        } else if (key === 'penilaian_akademik' && Array.isArray(value)) {
            payload = normalisasiArrayPenilaianMapel(value);
        } else if (key === 'asesmen_paket' && Array.isArray(value)) {
            payload = value.map(p => {
                if (!p || !p.mapel) return p;
                const info = normalisasiMapelSD(p.mapel);
                return { ...p, mapel: info.namaResmi, mapelKode: info.kode };
            });
        }

        const ctx = getActiveTenantContext();
        return _rawEduSet(`${ctx.classId}__${key}`, payload);
    };
}

// =========================================================
// 6. PENINGKATAN UI OTOMATIS (TANPA MERUSAK FILE LAMA)
//    - Kamus Mapel Baku di 1.2 Jadwal Pelajaran
//    - Pita Identitas Sekolah, Kelas & Fase di Dashboard Guru
// =========================================================
let tenantEnhancerListenerInstalled = false;

function pasangListenerEnhancerTenant() {
    if (tenantEnhancerListenerInstalled) return;
    tenantEnhancerListenerInstalled = true;
    window.addEventListener('hashchange', () => {
        setTimeout(terapkanEnhancerUIRuteAktif, 50);
    });
}

function terapkanEnhancerUIRuteAktif() {
    const hash = window.location.hash.replace(/^#/, '').split('?')[0];

    // 1. Tampilkan pita konteks Sekolah, Rombel & Fase di Dashboard Guru
    if (hash === '/guru/dashboard') {
        sisipkanPitaKonteksDashboardGuru();
    }

    // 2. Pasang pemilih cepat Kamus Mapel Baku SD pada halaman 1.2 Jadwal Pelajaran
    if (hash === '/guru/data-kelas/jadwal') {
        pasangPickerMapelBakuDiJadwal();
    }
}

function sisipkanPitaKonteksDashboardGuru() {
    if (document.getElementById('tenant-context-pill-bar')) return;
    const container = document.querySelector('#app main') || document.querySelector('.guru-main') || document.querySelector('.content-body');
    if (!container) return;

    const ctx = getActiveTenantContext();
    const bar = document.createElement('div');
    bar.id = 'tenant-context-pill-bar';
    bar.className = 'tenant-ctx-bar';
    bar.innerHTML = `
        <div class="tenant-ctx-left">
            <span class="tenant-ctx-icon">🏫</span>
            <div>
                <strong>${escapeHtml(ctx.school.nama)}</strong>
                <span>NPSN: <code>${escapeHtml(ctx.school.npsn)}</code> • Kode Gabung: <code>${escapeHtml(ctx.school.joinCode)}</code></span>
            </div>
        </div>
        <div class="tenant-ctx-badges">
            <span class="day-badge">${escapeHtml(ctx.kelas.namaKelas)}</span>
            <span class="koku-bentuk-pill koku-badge-lintas">${escapeHtml(ctx.kelas.fase)}</span>
            <span class="ek-sifat-tag sifat-pilihan">Ruang Data Terisolasi ✓</span>
        </div>
    `;
    container.prepend(bar);
}

function pasangPickerMapelBakuDiJadwal() {
    if (document.getElementById('kamus-mapel-picker-box')) return;

    // Cari input nama mata pelajaran di halaman 1.2 Jadwal Pelajaran
    const inputMapel =
        document.getElementById('jadwal-mapel') ||
        document.querySelector('input[id*="mapel"]') ||
        document.querySelector('input[name*="mapel"]');

    if (!inputMapel) return;

    // Pasang datalist kamus baku pada input
    let dl = document.getElementById('kamus-mapel-baku-datalist');
    if (!dl) {
        dl = document.createElement('datalist');
        dl.id = 'kamus-mapel-baku-datalist';
        dl.innerHTML = MAPEL_BAKU_SD.map(m => `<option value="${escapeHtml(m.namaResmi)}">`).join('');
        document.body.appendChild(dl);
    }
    inputMapel.setAttribute('list', 'kamus-mapel-baku-datalist');

    // Rapikan otomatis saat input kehilangan fokus
    inputMapel.addEventListener('blur', () => {
        if (inputMapel.value.trim()) {
            inputMapel.value = normalisasiMapelSD(inputMapel.value).namaResmi;
        }
    });

    // Sisipkan kotak chip klik cepat Kamus Mapel Baku tepat di bawah input
    const box = document.createElement('div');
    box.id = 'kamus-mapel-picker-box';
    box.className = 'mapel-baku-picker';
    box.innerHTML = `
        <div class="mapel-baku-head">
            <span>📚 <strong>Pilih Mapel Baku Kurikulum Merdeka SD</strong> (agar tabel Raport & sinkronisasi Guru Mapel selalu rapi):</span>
        </div>
        <div class="mapel-baku-chips">
            ${MAPEL_BAKU_SD.map(m => `
                <button type="button" class="mapel-baku-chip"
                    title="${escapeHtml(m.namaResmi)} (Label Tabel: ${escapeHtml(m.labelSingkat)})"
                    onclick="pilihMapelBakuKeInput('${escapeHtml(m.namaResmi)}')">
                    <strong>${escapeHtml(m.labelSingkat)}</strong>
                    <span>${escapeHtml(m.kode)}</span>
                </button>
            `).join('')}
        </div>
    `;

    const parentGroup = inputMapel.closest('.form-group') || inputMapel.parentElement;
    if (parentGroup) {
        parentGroup.appendChild(box);
    }
}

function pilihMapelBakuKeInput(namaResmi) {
    const inputMapel =
        document.getElementById('jadwal-mapel') ||
        document.querySelector('input[id*="mapel"]') ||
        document.querySelector('input[name*="mapel"]');

    if (!inputMapel) return;
    inputMapel.value = namaResmi;
    inputMapel.dispatchEvent(new Event('input', { bubbles: true }));
    inputMapel.focus();
}