/* =========================================================
   TAHAP 73: MEJA ANALISIS NILAI & BUTIR SOAL (#/guru/analisis-nilai)
   - KONFIGURATOR JENIS SOAL & BOBOT FLEKSIBEL PER NOMOR
   - MATRIKS FROZEN COLUMNS + INPUT KILAT + NAVIGASI KEYBOARD
   - RUMUS OTOMATIS: (JUMLAH SKOR x 100) / MAX SKOR
   - SINKRONISASI LANGSUNG KE HALAMAN PENILAIAN AKADEMIK
     (FORMATIF, SUMATIF & SAS) + PITA PINTAS DASHBOARD GURU
   - FONDASI BERSAMA window.GuruAsesmenCore UNTUK TAHAP 74 & 75
   ========================================================= */

const GURU_ASESMEN_DB_KEY = 'guru_asesmen_paket_v1';

const AN73_JENIS_ASESMEN = {
    formatif: { code: 'formatif', label: 'Formatif', cls: 'an73-badge-fmt', ico: '📝' },
    sumatif:  { code: 'sumatif',  label: 'Sumatif',  cls: 'an73-badge-sum', ico: '📘' },
    sas:      { code: 'sas',      label: 'SAS / Sumatif Akhir', cls: 'an73-badge-sas', ico: '🎓' }
};

const AN73_TIPE_SOAL = [
    { code: 'PG',   label: 'Pilihan Ganda',    short: 'PG',   defaultBobot: 1 },
    { code: 'PGK',  label: 'PG Kompleks',      short: 'PGK',  defaultBobot: 2 },
    { code: 'BS',   label: 'Benar / Salah',    short: 'B/S',  defaultBobot: 1 },
    { code: 'JD',   label: 'Menjodohkan',      short: 'JDH',  defaultBobot: 1 },
    { code: 'IS',   label: 'Isian Singkat',    short: 'IS',   defaultBobot: 2 },
    { code: 'UR',   label: 'Uraian',           short: 'UR',   defaultBobot: 3 }
];

const AN73_DEFAULT_MAPEL = [
    'Pendidikan Pancasila',
    'Bahasa Indonesia',
    'Matematika',
    'IPAS',
    'Seni Budaya',
    'PJOK',
    'Pendidikan Agama & Budi Pekerti',
    'Bahasa Inggris',
    'Muatan Lokal'
];

window._an73State = {
    selectedClassId: '',
    selectedPaketId: '',
    filterJenis: 'all',
    filterMapel: 'all',
    quickTapMode: true,
    roundingMode: 'round', // 'round' | 'dec1'
    draftBlocks: []
};

// =========================================================
// 1. CORE HELPERS & SHARED DATA STORE (DIPAKAI TAHAP 73, 74, 75)
// =========================================================
function anEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function anTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function anFormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    const [y, m, d] = String(dateStr).split('-').map(Number);
    if (!y || !m || !d) return dateStr;
    try {
        return new Date(y, m - 1, d).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
        return dateStr;
    }
}

function anGetHashPath() {
    return (window.location.hash.replace(/^#/, '').split('?')[0] || '/');
}

function anIsReadOnly() {
    return typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive();
}

function anGetTeacherSession() {
    try {
        if (typeof getSesiGuruAktifUntukPresensi === 'function') {
            const s = getSesiGuruAktifUntukPresensi();
            if (s && s.userId) return s;
        }
    } catch (e) {}
    try {
        if (typeof getSesiAktifAdminSafe === 'function') {
            const s = getSesiAktifAdminSafe();
            if (s && (s.role === 'guru' || s.role === 'kepsek' || s.role === 'admin')) return s;
        }
    } catch (e) {}
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            return EduDB.getRaw('session', null);
        }
        const raw = localStorage.getItem('edusmart_session');
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

function anGetSchoolAndClasses(sess) {
    if (typeof initTenantAndMapelCore === 'function') initTenantAndMapelCore();
    const schools = typeof getDaftarSekolahTerdaftar === 'function' ? getDaftarSekolahTerdaftar() : [];
    const school = schools.find(s => s.id === sess?.schoolId) || schools[0] || {
        id: sess?.schoolId || 'default_school',
        nama: sess?.schoolName || 'Sekolah',
        npsn: ''
    };

    let classes = typeof getDaftarKelasTerdaftar === 'function' ? getDaftarKelasTerdaftar(school.id) : [];
    if (!Array.isArray(classes)) classes = [];

    // Guru Kelas difokuskan ke kelas binaannya; Guru Mapel / Kepsek bisa pilih semua kelas
    const isGuruMapel = sess?.subRole === 'Guru Mapel' || sess?.role === 'kepsek' || sess?.role === 'admin';
    let allowedClasses = classes;
    if (!isGuruMapel && sess?.classId) {
        const own = classes.filter(c => c.id === sess.classId);
        if (own.length > 0) allowedClasses = own;
    }

    if (allowedClasses.length === 0 && sess?.classId) {
        allowedClasses = [{ id: sess.classId, namaKelas: sess.kelasDiampu ? `Kelas ${sess.kelasDiampu}` : 'Kelas Saya' }];
    }

    return { school, classes, allowedClasses, isGuruMapel };
}

function anGetStudentsForClass(classId) {
    if (!classId) return [];
    let list = [];
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function') {
            const arr = EduDB.getForClass(classId, 'siswa', []);
            if (Array.isArray(arr) && arr.length > 0) list = arr;
        }
    } catch (e) {}

    if (list.length === 0) {
        // Fallback cari key localStorage yang menyimpan data siswa untuk classId tersebut
        try {
            const candidates = [
                `edusmart_${classId}_siswa`,
                `edusmart_siswa_${classId}`,
                `siswa_${classId}`
            ];
            for (const k of candidates) {
                const raw = localStorage.getItem(k);
                if (!raw) continue;
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                    list = parsed;
                    break;
                }
            }
        } catch (e) {}
    }

    return list
        .filter(s => s && (s.nama || s.name))
        .map((s, idx) => ({
            id: String(s.id || s.nisn || s.nis || `sw_${idx + 1}`),
            nama: String(s.nama || s.name || '').trim(),
            nisn: String(s.nisn || s.nis || ''),
            jk: String(s.jk || s.jenisKelamin || '')
        }))
        .sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

function anGetMapelOptions(sess) {
    const set = new Set();
    if (sess?.subRole === 'Guru Mapel' && sess?.mapelDiampu) {
        set.add(sess.mapelDiampu);
    }
    try {
        if (typeof getDaftarMapelSekolah === 'function') {
            (getDaftarMapelSekolah(sess?.schoolId) || []).forEach(m => {
                if (typeof m === 'string') set.add(m);
                else if (m?.nama) set.add(m.nama);
            });
        }
    } catch (e) {}
    AN73_DEFAULT_MAPEL.forEach(m => set.add(m));
    return Array.from(set);
}

function anReadAllStore() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(GURU_ASESMEN_DB_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + GURU_ASESMEN_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function anWriteAllStore(obj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(GURU_ASESMEN_DB_KEY, obj);
        } else {
            localStorage.setItem('edusmart_' + GURU_ASESMEN_DB_KEY, JSON.stringify(obj));
        }
    } catch (e) {
        console.error('[Tahap 73 - Simpan Paket Asesmen]', e);
    }
}

function anGetClassPackages(classId) {
    if (!classId) return [];
    const all = anReadAllStore();
    const list = all[classId];
    return Array.isArray(list) ? list : [];
}

function anSaveClassPackages(classId, list) {
    if (!classId) return;
    const all = anReadAllStore();
    all[classId] = Array.isArray(list) ? list : [];
    anWriteAllStore(all);
}

// =========================================================
// 2. MESIN PERHITUNGAN SKOR, MAX SKOR, NILAI & STATISTIK KELAS
// =========================================================
function anBuildQuestionsFromBlocks(blocks, existingQuestions = []) {
    const prevByNo = new Map((existingQuestions || []).map(q => [Number(q.no), q]));
    const questions = [];
    let no = 1;

    (blocks || []).forEach(blk => {
        const jumlah = Math.max(0, Math.min(60, parseInt(blk.jumlah, 10) || 0));
        const bobotDef = Math.max(0.5, Number(blk.bobot) || 1);
        const tipe = blk.tipe || 'PG';

        for (let i = 0; i < jumlah; i++) {
            const prev = prevByNo.get(no);
            const sameType = prev && prev.tipe === tipe;
            questions.push({
                id: sameType ? prev.id : `q_${no}_${tipe.toLowerCase()}`,
                no,
                tipe,
                bobot: sameType && prev.customBobot ? Number(prev.bobot) : bobotDef,
                customBobot: Boolean(sameType && prev.customBobot),
                tp: sameType ? (prev.tp || '') : '',
                level: sameType ? (prev.level || 'L1') : (tipe === 'UR' ? 'L3' : (tipe === 'IS' || tipe === 'PGK' ? 'L2' : 'L1')),
                kognitif: sameType ? (prev.kognitif || 'C2') : (tipe === 'UR' ? 'C4' : (tipe === 'IS' ? 'C3' : 'C2')),
                solo: sameType ? (prev.solo || 'Multistruktural') : (tipe === 'UR' ? 'Relasional' : 'Multistruktural')
            });
            no++;
        }
    });

    return questions;
}

function anComputeMaxSkor(paket) {
    const qs = Array.isArray(paket?.questions) ? paket.questions : [];
    return qs.reduce((acc, q) => acc + (Number(q.bobot) || 0), 0);
}

function anComputeStudentResult(paket, studentId, roundingMode = 'round') {
    const qs = Array.isArray(paket?.questions) ? paket.questions : [];
    const maxSkor = anComputeMaxSkor(paket);
    const rowScores = (paket?.scores && paket.scores[studentId]) ? paket.scores[studentId] : {};

    let totalSkor = 0;
    let filledCount = 0;

    qs.forEach(q => {
        const raw = rowScores[q.id];
        if (raw !== undefined && raw !== null && raw !== '') {
            filledCount++;
            const num = Math.max(0, Math.min(Number(q.bobot) || 0, Number(raw) || 0));
            totalSkor += num;
        }
    });

    totalSkor = Math.round(totalSkor * 100) / 100;
    const rawNilai = maxSkor > 0 ? (totalSkor * 100) / maxSkor : 0;
    const nilai = roundingMode === 'dec1'
        ? Math.round(rawNilai * 10) / 10
        : Math.round(rawNilai);

    const kktp = Number(paket?.kktpAmbang) || 75;
    const tuntas = filledCount > 0 && rawNilai >= kktp;

    return {
        totalSkor,
        maxSkor,
        rawNilai: Math.round(rawNilai * 10) / 10,
        nilai,
        filledCount,
        hasAnyScore: filledCount > 0,
        kktp,
        tuntas
    };
}

function anComputeClassStats(paket, students, roundingMode = 'round') {
    const maxSkor = anComputeMaxSkor(paket);
    const kktp = Number(paket?.kktpAmbang) || 75;
    const results = new Map();

    let sumNilai = 0;
    let countDinilai = 0;
    let countTuntas = 0;
    let countRemedial = 0;
    let maxNilai = null;
    let minNilai = null;

    (students || []).forEach(sw => {
        const res = anComputeStudentResult(paket, sw.id, roundingMode);
        results.set(sw.id, res);
        if (res.hasAnyScore) {
            countDinilai++;
            sumNilai += res.nilai;
            if (res.tuntas) countTuntas++;
            else countRemedial++;
            if (maxNilai === null || res.nilai > maxNilai) maxNilai = res.nilai;
            if (minNilai === null || res.nilai < minNilai) minNilai = res.nilai;
        }
    });

    const rataRata = countDinilai > 0 ? Math.round((sumNilai / countDinilai) * 10) / 10 : 0;
    const pctTuntas = countDinilai > 0 ? Math.round((countTuntas / countDinilai) * 100) : 0;

    return {
        maxSkor,
        kktp,
        countSiswa: (students || []).length,
        countDinilai,
        countTuntas,
        countRemedial,
        rataRata,
        pctTuntas,
        maxNilai: maxNilai !== null ? maxNilai : '-',
        minNilai: minNilai !== null ? minNilai : '-',
        results
    };
}

function anComputeQuestionStats(paket, students) {
    const qs = Array.isArray(paket?.questions) ? paket.questions : [];
    const map = new Map();

    qs.forEach(q => {
        const bobot = Number(q.bobot) || 1;
        let sum = 0;
        let cnt = 0;
        let fullCnt = 0;

        (students || []).forEach(sw => {
            const raw = paket?.scores?.[sw.id]?.[q.id];
            if (raw !== undefined && raw !== null && raw !== '') {
                const v = Math.max(0, Math.min(bobot, Number(raw) || 0));
                sum += v;
                cnt++;
                if (v >= bobot * 0.75) fullCnt++;
            }
        });

        const pIndex = cnt > 0 && bobot > 0 ? Math.round((sum / (cnt * bobot)) * 100) : null;
        let kategori = '-';
        if (pIndex !== null) {
            if (pIndex >= 71) kategori = 'Mudah';
            else if (pIndex >= 31) kategori = 'Sedang';
            else kategori = 'Sukar';
        }
        map.set(q.id, { pIndex, cnt, fullCnt, kategori });
    });

    return map;
}

// =========================================================
// 3. JEMBATAN SINKRONISASI KE HALAMAN PENILAIAN AKADEMIK
// =========================================================
function anSyncPaketToPenilaianAkademik(paket, students, sess, silent = false) {
    if (!paket || !paket.classId) return { ok: false, count: 0 };

    const nilaiMap = {};
    let syncedCount = 0;

    (students || []).forEach(sw => {
        const res = anComputeStudentResult(paket, sw.id, window._an73State.roundingMode);
        if (res.hasAnyScore) {
            // Hormati nilai akhir remedial bila sudah disinkronkan di Tahap 75
            const remFinal = paket.remedial?.[sw.id]?.nilaiAkhir;
            const finalVal = (remFinal !== undefined && remFinal !== null && remFinal !== '')
                ? Number(remFinal)
                : res.nilai;
            nilaiMap[sw.id] = {
                siswaId: sw.id,
                nama: sw.nama,
                skor: res.totalSkor,
                maxSkor: res.maxSkor,
                nilaiAwal: res.nilai,
                nilai: finalVal,
                tuntas: finalVal >= (Number(paket.kktpAmbang) || 75)
            };
            syncedCount++;
        }
    });

    if (syncedCount === 0) {
        if (!silent && typeof showToast === 'function') {
            showToast('Belum ada skor siswa yang diinput untuk disinkronkan.', 'warning');
        }
        return { ok: false, count: 0 };
    }

    const nowIso = new Date().toISOString();

    // 1. Simpan rekaman sinkron kanonik per kelas untuk dibaca halaman Penilaian & Rekap
    try {
        const syncKey = `edusmart_${paket.classId}_analisis_nilai_sync`;
        const curRaw = localStorage.getItem(syncKey);
        const curMap = curRaw ? JSON.parse(curRaw) : {};
        curMap[paket.id] = {
            paketId: paket.id,
            classId: paket.classId,
            mapel: paket.mapel,
            semester: paket.semester,
            jenis: paket.jenis,
            judul: paket.judul,
            tanggal: paket.tanggal,
            kktp: Number(paket.kktpAmbang) || 75,
            maxSkor: anComputeMaxSkor(paket),
            nilaiBySiswa: nilaiMap,
            syncedAt: nowIso,
            syncedBy: sess?.nama || 'Guru'
        };
        localStorage.setItem(syncKey, JSON.stringify(curMap));
    } catch (e) {}

    // 2. Dorong langsung ke store Penilaian Akademik eksisting (Formatif / Sumatif / SAS)
    let pushedTargets = 0;
    try {
        const jenisUpper = paket.jenis === 'sas' ? 'SAS' : (paket.jenis === 'sumatif' ? 'Sumatif' : 'Formatif');
        const nilaiSimpleObj = {};
        Object.entries(nilaiMap).forEach(([sid, info]) => {
            nilaiSimpleObj[sid] = info.nilai;
        });

        // A. Coba integrasi ke key EduDB per kelas yang umum dipakai modul penilaian
        if (typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function' && typeof EduDB.setForClass === 'function') {
            const candidateKeys = ['penilaian', 'nilai', 'asesmen_nilai', 'penilaian_akademik'];
            for (const cKey of candidateKeys) {
                const existing = EduDB.getForClass(paket.classId, cKey, null);
                if (existing === null) continue;

                // Format Array of Assessment Objects (paling umum)
                if (Array.isArray(existing)) {
                    const entry = {
                        id: `sync_${paket.id}`,
                        sourcePaketId: paket.id,
                        fromAnalisis: true,
                        classId: paket.classId,
                        mapel: paket.mapel,
                        semester: paket.semester,
                        jenis: jenisUpper,
                        kategori: paket.jenis,
                        tipe: paket.jenis,
                        judul: paket.judul,
                        nama: paket.judul,
                        tp: paket.tpText || paket.judul,
                        tanggal: paket.tanggal,
                        kktp: Number(paket.kktpAmbang) || 75,
                        maxSkor: anComputeMaxSkor(paket),
                        nilai: nilaiSimpleObj,
                        scores: nilaiSimpleObj,
                        nilaiSiswa: nilaiSimpleObj,
                        updatedAt: nowIso
                    };

                    const idx = existing.findIndex(x =>
                        x && (x.sourcePaketId === paket.id || x.id === `sync_${paket.id}`)
                    );
                    if (idx !== -1) existing[idx] = { ...existing[idx], ...entry };
                    else existing.push(entry);

                    EduDB.setForClass(paket.classId, cKey, existing);
                    pushedTargets++;
                }
            }
        }
    } catch (e) {
        console.warn('[Tahap 73 - Auto Push Penilaian]', e);
    }

    // 3. Tandai status sinkron pada paket
    const list = anGetClassPackages(paket.classId);
    const pIdx = list.findIndex(p => p.id === paket.id);
    if (pIdx !== -1) {
        list[pIdx].syncedAt = nowIso;
        list[pIdx].syncedCount = syncedCount;
        list[pIdx].updatedAt = nowIso;
        anSaveClassPackages(paket.classId, list);
    }

    // Catat log aktivitas GTK agar terpantau di Portal Kepala Sekolah
    if (sess?.role === 'guru' && sess?.schoolId && typeof gtkLogRecordActivity === 'function') {
        gtkLogRecordActivity(
            sess.schoolId, sess.userId, sess.nama, sess.subRole || 'Guru',
            `Analisis & Sinkron Nilai (${AN73_JENIS_ASESMEN[paket.jenis]?.label || paket.jenis})`,
            'Penilaian Akademik',
            `${paket.mapel} — ${paket.judul} (${syncedCount} siswa)`
        );
    }

    if (!silent && typeof showToast === 'function') {
        showToast(
            `✅ ${syncedCount} nilai akhir (${paket.mapel} • ${AN73_JENIS_ASESMEN[paket.jenis]?.label}) tersinkron ke Penilaian Akademik & Cloud!`,
            'success'
        );
    }

    return { ok: true, count: syncedCount, pushedTargets };
}

// =========================================================
// 4. RENDER HALAMAN TERPISAH: MEJA ANALISIS NILAI (#/guru/analisis-nilai)
// =========================================================
function renderHalamanAnalisisNilai(prePaketId = '') {
    const appEl = document.getElementById('app');
    if (!appEl) return false;

    const sess = anGetTeacherSession();
    if (!sess) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <div class="ks-setor-wrap" style="max-width:540px;">
                    <section class="ks-placeholder-card" style="text-align:center; padding:36px 24px;">
                        <div style="font-size:2.4rem; margin-bottom:10px;">📊</div>
                        <h2>Login Diperlukan</h2>
                        <p style="color:#64748b; margin-bottom:16px;">Silakan login terlebih dahulu sebagai Guru untuk membuka Meja Analisis Nilai & Butir Soal.</p>
                        <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/'">← Ke Halaman Login</button>
                    </section>
                </div>
            </div>
        `;
        return true;
    }

    const { school, allowedClasses, isGuruMapel } = anGetSchoolAndClasses(sess);
    const st = window._an73State;

    // Jika dibuka dengan parameter paketId di URL (#/guru/analisis-nilai/:paketId)
    if (prePaketId) {
        const cleanPid = decodeURIComponent(prePaketId);
        const allMap = anReadAllStore();
        for (const [cid, arr] of Object.entries(allMap)) {
            if (Array.isArray(arr) && arr.some(p => p.id === cleanPid)) {
                st.selectedClassId = cid;
                st.selectedPaketId = cleanPid;
                break;
            }
        }
    }

    if (!st.selectedClassId || !allowedClasses.some(c => c.id === st.selectedClassId)) {
        st.selectedClassId = allowedClasses[0]?.id || sess.classId || '';
    }

    const activeClass = allowedClasses.find(c => c.id === st.selectedClassId) || { id: st.selectedClassId, namaKelas: 'Kelas' };
    const students = anGetStudentsForClass(activeClass.id);
    const allPakets = anGetClassPackages(activeClass.id).sort((a, b) =>
        String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );

    // Filter daftar paket
    const filteredPakets = allPakets.filter(p => {
        if (st.filterJenis !== 'all' && p.jenis !== st.filterJenis) return false;
        if (st.filterMapel !== 'all' && p.mapel !== st.filterMapel) return false;
        return true;
    });

    let activePaket = filteredPakets.find(p => p.id === st.selectedPaketId)
        || allPakets.find(p => p.id === st.selectedPaketId)
        || filteredPakets[0]
        || null;

    if (activePaket) st.selectedPaketId = activePaket.id;
    else st.selectedPaketId = '';

    const isReadOnly = anIsReadOnly();
    const mapelUsed = Array.from(new Set(allPakets.map(p => p.mapel).filter(Boolean))).sort();
    const backRoute = sess.role === 'kepsek' ? '/kepsek/dashboard' : '/guru/dashboard';
    const perangkatRoute = activePaket ? `/guru/perangkat-asesmen/${encodeURIComponent(activePaket.id)}` : '/guru/perangkat-asesmen';

    appEl.innerHTML = `
        <div class="ks-setor-shell an73-shell">
            <header class="ks-setor-topbar no-print">
                <div class="ks-setor-topbar-inner" style="max-width:1360px;">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge" style="background:linear-gradient(135deg,#2563eb,#4f46e5);">📊</span>
                        <div>
                            <strong>Meja Analisis Nilai & Butir Soal</strong>
                            <span>${anEsc(school.nama)} • ${anEsc(activeClass.namaKelas)} • ${anEsc(sess.nama || 'Guru')}</span>
                        </div>
                    </div>

                    <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                        ${isGuruMapel && allowedClasses.length > 1 ? `
                            <select class="form-control" style="width:auto; padding:6px 10px; font-size:0.8rem;"
                                onchange="an73SwitchClass(this.value)">
                                ${allowedClasses.map(c => `<option value="${anEsc(c.id)}" ${c.id === activeClass.id ? 'selected' : ''}>${anEsc(c.namaKelas)}</option>`).join('')}
                            </select>
                        ` : ''}
                        <button type="button" class="btn-sm btn-soft-primary" onclick="an73OpenPerangkat('${anEsc(perangkatRoute)}')">
                            📑 Studio Perangkat Asesmen
                        </button>
                        <button type="button" class="ks-btn-outline" onclick="navigateTo('${backRoute}')">
                            ← Dashboard Guru
                        </button>
                    </div>
                </div>
            </header>

            <main class="ks-setor-wrap" style="max-width:1360px;">
                ${isReadOnly ? `
                    <div class="ks-att-cross-alert no-print" style="margin-bottom:14px;">
                        🔒 Mode Pemantauan Kepala Sekolah (Hanya Lihat): Perubahan skor & bobot dinonaktifkan.
                    </div>
                ` : ''}

                <!-- Pita Selektor Paket Penilaian (Formatif / Sumatif / SAS) -->
                <section class="ks-pf-card no-print" style="margin-bottom:16px; padding:16px 18px;">
                    <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                        <div>
                            <div class="ks-pf-title-row">
                                <h3>🗂️ Daftar Paket Analisis Nilai — ${anEsc(activeClass.namaKelas)} (${filteredPakets.length})</h3>
                                <span class="ks-active-pill">Formatif • Sumatif • SAS</span>
                            </div>
                            <p>Atur jenis soal dan bobot per nomor dengan fleksibel. Rumus <code>(Skor × 100) ÷ Max Skor</code> otomatis tersinkron ke <strong>Penilaian Akademik</strong>.</p>
                        </div>
                        <button type="button" class="ks-btn-primary" ${isReadOnly ? 'disabled' : ''} onclick="an73BukaModalPaket('')">
                            + Buat Analisis Nilai Baru
                        </button>
                    </div>

                    <div class="ks-gtk-filter-row" style="margin-bottom:11px;">
                        <div class="ks-pd42-subpills" style="margin:0;">
                            <button type="button" class="ks-pd42-pill ${st.filterJenis === 'all' ? 'active' : ''}" onclick="an73SetFilter('filterJenis', 'all')">Semua (${allPakets.length})</button>
                            <button type="button" class="ks-pd42-pill ${st.filterJenis === 'formatif' ? 'active' : ''}" onclick="an73SetFilter('filterJenis', 'formatif')">📝 Formatif</button>
                            <button type="button" class="ks-pd42-pill ${st.filterJenis === 'sumatif' ? 'active' : ''}" onclick="an73SetFilter('filterJenis', 'sumatif')">📘 Sumatif</button>
                            <button type="button" class="ks-pd42-pill ${st.filterJenis === 'sas' ? 'active' : ''}" onclick="an73SetFilter('filterJenis', 'sas')">🎓 SAS</button>
                        </div>

                        ${mapelUsed.length > 1 ? `
                            <select class="form-control ks-gtk-sel" style="max-width:220px;" onchange="an73SetFilter('filterMapel', this.value)">
                                <option value="all" ${st.filterMapel === 'all' ? 'selected' : ''}>Semua Mata Pelajaran</option>
                                ${mapelUsed.map(m => `<option value="${anEsc(m)}" ${st.filterMapel === m ? 'selected' : ''}>${anEsc(m)}</option>`).join('')}
                            </select>
                        ` : ''}
                    </div>

                    ${filteredPakets.length === 0 ? `
                        <div class="ks-pf-empty-box" style="padding:26px;">
                            Belum ada paket analisis nilai untuk filter ini. Klik <strong>+ Buat Analisis Nilai Baru</strong> untuk menentukan jenis soal (PG, Isian, Uraian, dll.) dan bobot per soalnya.
                        </div>
                    ` : `
                        <div class="an73-paket-pills">
                            ${filteredPakets.map(p => {
                                const jm = AN73_JENIS_ASESMEN[p.jenis] || AN73_JENIS_ASESMEN.formatif;
                                const isSel = activePaket && p.id === activePaket.id;
                                const maxS = anComputeMaxSkor(p);
                                return `
                                    <button type="button" class="an73-paket-pill ${isSel ? 'active' : ''}"
                                        onclick="an73SelectPaket('${anEsc(p.id)}')">
                                        <div style="display:flex; justify-content:space-between; gap:6px; align-items:center; width:100%;">
                                            <span class="an73-badge ${jm.cls}">${jm.ico} ${jm.label}</span>
                                            ${p.syncedAt ? `<span class="an73-sync-dot" title="Sudah disinkronkan">✓ Sync</span>` : ''}
                                        </div>
                                        <strong>${anEsc(p.judul)}</strong>
                                        <small>${anEsc(p.mapel)} • ${(p.questions || []).length} soal (Max ${maxS}) • ${anEsc(anFormatTanggal(p.tanggal))}</small>
                                    </button>
                                `;
                            }).join('')}
                        </div>
                    `}
                </section>

                <!-- Ruang Kerja Matriks Analisis Nilai Aktif -->
                ${activePaket ? an73BuildWorkspaceHTML(activePaket, students, activeClass, school, sess, isReadOnly) : ''}
            </main>
        </div>
        <div id="an73-modal-root"></div>
    `;

    return true;
}

function an73BuildWorkspaceHTML(paket, students, activeClass, school, sess, isReadOnly) {
    const st = window._an73State;
    const qs = Array.isArray(paket.questions) ? paket.questions : [];
    const jm = AN73_JENIS_ASESMEN[paket.jenis] || AN73_JENIS_ASESMEN.formatif;
    const stats = anComputeClassStats(paket, students, st.roundingMode);
    const qStats = anComputeQuestionStats(paket, students);

    // Hitung ringkasan blok jenis soal
    const typeCounts = new Map();
    qs.forEach(q => typeCounts.set(q.tipe, (typeCounts.get(q.tipe) || 0) + 1));
    const komposisiTxt = Array.from(typeCounts.entries()).map(([t, c]) => `${t}: ${c}`).join(' • ');

    return `
        <!-- Pita Metrik Kelas Real-Time -->
        <section class="an73-stats-bar no-print">
            <div class="an73-stat-tile">
                <span>Max Skor Total</span>
                <strong id="an73-st-maxskor">${stats.maxSkor}</strong>
                <small>${qs.length} butir soal</small>
            </div>
            <div class="an73-stat-tile">
                <span>Rata-rata Kelas</span>
                <strong id="an73-st-avg">${stats.rataRata}</strong>
                <small>${stats.countDinilai}/${stats.countSiswa} siswa dinilai</small>
            </div>
            <div class="an73-stat-tile">
                <span>Tertinggi / Terendah</span>
                <strong id="an73-st-minmax">${stats.maxNilai} / ${stats.minNilai}</strong>
                <small>Skala 0 – 100</small>
            </div>
            <div class="an73-stat-tile is-ok">
                <span>Tuntas KKTP (≥ ${stats.kktp})</span>
                <strong id="an73-st-tuntas">${stats.countTuntas} (${stats.pctTuntas}%)</strong>
                <small>Mencapai tujuan</small>
            </div>
            <div class="an73-stat-tile ${stats.countRemedial > 0 ? 'is-warn' : ''}">
                <span>Perlu Remedial</span>
                <strong id="an73-st-remedial">${stats.countRemedial} siswa</strong>
                <small>Di bawah KKTP ${stats.kktp}</small>
            </div>
        </section>

        <!-- Kartu Matriks Input Skor & Bobot Fleksibel -->
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <span class="an73-badge ${jm.cls}">${jm.ico} ${jm.label}</span>
                        <h3>${anEsc(paket.judul)}</h3>
                        <span class="ks-group-chip">${anEsc(paket.mapel)}</span>
                        <span class="ks-group-chip">Sem ${anEsc(paket.semester || '1')}</span>
                    </div>
                    <p>
                        Komposisi: <strong>${anEsc(komposisiTxt || 'Belum ada soal')}</strong> •
                        Rumus: <code>(Total Skor × 100) ÷ ${stats.maxSkor}</code> •
                        Klik angka <strong>bobot di kepala kolom nomor</strong> untuk mengubah bobot per soal kapan saja.
                    </p>
                </div>

                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                    <button type="button" class="ks-btn-primary" ${isReadOnly ? 'disabled' : ''}
                        onclick="an73SyncActiveNow()">
                        🔄 Sinkronkan ke Penilaian Akademik
                    </button>
                    <button type="button" class="ks-btn-outline" onclick="window.print()">
                        🖨️ Cetak Analisis
                    </button>
                    <button type="button" class="btn-sm btn-soft-primary" ${isReadOnly ? 'disabled' : ''}
                        onclick="an73BukaModalPaket('${anEsc(paket.id)}')">
                        ⚙️ Atur Soal & Bobot
                    </button>
                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Paket Analisis" ${isReadOnly ? 'disabled' : ''}
                        onclick="an73HapusPaket('${anEsc(paket.id)}')">🗑️</button>
                </div>
            </div>

            <!-- Toolbar Mode Input Kilat & Pembulatan -->
            <div class="an73-toolbar">
                <div style="display:flex; gap:10px; flex-wrap:wrap; align-items:center;">
                    <label class="an73-toggle-label">
                        <input type="checkbox" ${st.quickTapMode ? 'checked' : ''} onchange="an73ToggleQuickTap(this.checked)">
                        <span>⚡ Mode Ketuk 1-Klik untuk Soal Bobot 1 (PG / B-S)</span>
                    </label>
                    <select class="form-control" style="width:auto; padding:4px 9px; font-size:0.78rem;"
                        onchange="an73SetRounding(this.value)">
                        <option value="round" ${st.roundingMode === 'round' ? 'selected' : ''}>Nilai Bulat (0–100)</option>
                        <option value="dec1" ${st.roundingMode === 'dec1' ? 'selected' : ''}>Nilai 1 Desimal (0.0–100.0)</option>
                    </select>
                </div>
                <div class="siswa-cell-sub">
                    ${paket.syncedAt ? `✅ Terakhir sinkron ke Penilaian Akademik: <strong>${anEsc(new Date(paket.syncedAt).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }))}</strong>` : '⏳ Belum disinkronkan ke Penilaian Akademik'}
                </div>
            </div>

            ${students.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:26px;">
                    Daftar siswa untuk <strong>${anEsc(activeClass.namaKelas)}</strong> belum terisi. Tambahkan data siswa terlebih dahulu di menu <strong>Data Kelas / Siswa</strong>.
                </div>
            ` : (qs.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:26px;">
                    Paket ini belum memiliki butir soal. Klik <strong>⚙️ Atur Soal & Bobot</strong> untuk menambahkan jenis dan jumlah soal.
                </div>
            ` : `
                <div class="an73-matrix-scroll">
                    <table class="an73-matrix-table">
                        <thead>
                            <tr>
                                <th class="an73-col-sticky-l1">No</th>
                                <th class="an73-col-sticky-l2">Nama Siswa</th>
                                ${qs.map(q => `
                                    <th class="an73-q-head">
                                        <div class="an73-qh-top">
                                            <span class="an73-q-no">${q.no}</span>
                                            <span class="an73-q-type type-${q.tipe.toLowerCase()}">${q.tipe}</span>
                                        </div>
                                        <button type="button" class="an73-bobot-btn ${q.customBobot ? 'is-custom' : ''}"
                                            title="Klik untuk ubah bobot soal nomor ${q.no}" ${isReadOnly ? 'disabled' : ''}
                                            onclick="an73UbahBobotNomor('${anEsc(paket.id)}', '${anEsc(q.id)}')">
                                            Bbt: ${q.bobot}
                                        </button>
                                        ${!isReadOnly ? `
                                            <button type="button" class="an73-col-fill-btn" title="Isi semua siswa skor penuh (${q.bobot}) pada nomor ${q.no}"
                                                onclick="an73IsiPenuhKolom('${anEsc(paket.id)}', '${anEsc(q.id)}')">✓ All</button>
                                        ` : ''}
                                    </th>
                                `).join('')}
                                <th class="an73-col-sticky-r3">Skor<br><small>/${stats.maxSkor}</small></th>
                                <th class="an73-col-sticky-r2">Nilai<br><small>(0–100)</small></th>
                                <th class="an73-col-sticky-r1">Status<br><small>KKTP ${stats.kktp}</small></th>
                            </tr>
                        </thead>
                        <tbody>
                            ${students.map((sw, rIdx) => {
                                const res = stats.results.get(sw.id);
                                return `
                                    <tr data-sw-row="${anEsc(sw.id)}">
                                        <td class="an73-col-sticky-l1 col-center">${rIdx + 1}</td>
                                        <td class="an73-col-sticky-l2">
                                            <strong class="an73-sw-name">${anEsc(sw.nama)}</strong>
                                        </td>
                                        ${qs.map((q, cIdx) => {
                                            const rawVal = paket.scores?.[sw.id]?.[q.id];
                                            const hasVal = rawVal !== undefined && rawVal !== null && rawVal !== '';
                                            const numVal = hasVal ? Number(rawVal) : '';
                                            const useTap = st.quickTapMode && Number(q.bobot) === 1;

                                            if (useTap) {
                                                const stateCls = !hasVal ? 'is-empty' : (numVal >= 1 ? 'is-right' : 'is-wrong');
                                                const sym = !hasVal ? '·' : (numVal >= 1 ? '1' : '0');
                                                return `
                                                    <td class="an73-cell-td">
                                                        <button type="button" class="an73-tap-btn ${stateCls}"
                                                            data-r="${rIdx}" data-c="${cIdx}" ${isReadOnly ? 'disabled' : ''}
                                                            onclick="an73TapCell('${anEsc(paket.id)}', '${anEsc(sw.id)}', '${anEsc(q.id)}', this)"
                                                            onkeydown="an73CellKeyNav(event, ${rIdx}, ${cIdx})">${sym}</button>
                                                    </td>
                                                `;
                                            }

                                            return `
                                                <td class="an73-cell-td">
                                                    <input type="number" step="0.5" min="0" max="${q.bobot}"
                                                        class="an73-score-input ${hasVal && numVal >= q.bobot ? 'is-max' : (hasVal && numVal === 0 ? 'is-zero' : '')}"
                                                        value="${hasVal ? numVal : ''}"
                                                        placeholder="0-${q.bobot}"
                                                        data-r="${rIdx}" data-c="${cIdx}"
                                                        ${isReadOnly ? 'disabled' : ''}
                                                        oninput="an73InputCell('${anEsc(paket.id)}', '${anEsc(sw.id)}', '${anEsc(q.id)}', ${q.bobot}, this)"
                                                        onkeydown="an73CellKeyNav(event, ${rIdx}, ${cIdx})">
                                                </td>
                                            `;
                                        }).join('')}
                                        <td class="an73-col-sticky-r3 col-center" id="an73-skor-${anEsc(sw.id)}">
                                            <strong>${res.hasAnyScore ? res.totalSkor : '-'}</strong>
                                        </td>
                                        <td class="an73-col-sticky-r2 col-center" id="an73-nilai-${anEsc(sw.id)}" title="Nilai eksak: ${res.rawNilai}">
                                            <strong class="an73-nilai-val ${res.hasAnyScore ? (res.tuntas ? 'is-ok' : 'is-rem') : ''}">
                                                ${res.hasAnyScore ? res.nilai : '-'}
                                            </strong>
                                        </td>
                                        <td class="an73-col-sticky-r1 col-center" id="an73-st-${anEsc(sw.id)}">
                                            ${res.hasAnyScore
                                                ? (res.tuntas
                                                    ? `<span class="ks-active-pill" style="font-size:0.68rem;">✓ Tuntas</span>`
                                                    : `<span class="ks-sp55-alert-chip" style="font-size:0.68rem;">Remedial</span>`)
                                                : `<span class="siswa-cell-sub">-</span>`}
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                        <tfoot>
                            <tr class="an73-qstat-row">
                                <td class="an73-col-sticky-l1"></td>
                                <td class="an73-col-sticky-l2"><strong>% Benar / Kesukaran</strong></td>
                                ${qs.map(q => {
                                    const qsInfo = qStats.get(q.id);
                                    const cls = qsInfo?.kategori === 'Sukar' ? 'is-hard' : (qsInfo?.kategori === 'Mudah' ? 'is-easy' : '');
                                    return `
                                        <td class="col-center an73-qstat-cell ${cls}" id="an73-qst-${anEsc(q.id)}">
                                            ${qsInfo && qsInfo.pIndex !== null ? `<strong>${qsInfo.pIndex}%</strong><small>${qsInfo.kategori}</small>` : '-'}
                                        </td>
                                    `;
                                }).join('')}
                                <td class="an73-col-sticky-r3 col-center"><strong>Avg</strong></td>
                                <td class="an73-col-sticky-r2 col-center"><strong id="an73-foot-avg">${stats.rataRata}</strong></td>
                                <td class="an73-col-sticky-r1 col-center"><strong id="an73-foot-pct">${stats.pctTuntas}%</strong></td>
                            </tr>
                        </tfoot>
                    </table>
                </div>
            `)}
        </section>

        <!-- LEMBAR CETAK PUTIH BERSIH HEMAT TINTA (TANPA KOP SURAT) -->
        <section class="an73-print-sheet ks-pkg-print-only">
            <h2 style="margin:0 0 4px; font-size:13pt; text-align:center;">REKAP ANALISIS NILAI & BUTIR SOAL (${anEsc(jm.label.toUpperCase())})</h2>
            <p style="margin:0 0 12px; font-size:9pt; text-align:center;">
                <strong>${anEsc(school.nama)}</strong> • ${anEsc(activeClass.namaKelas)} • Mata Pelajaran: <strong>${anEsc(paket.mapel)}</strong> •
                Semester ${anEsc(paket.semester || '1')} • Tanggal: ${anEsc(anFormatTanggal(paket.tanggal))}
            </p>
            <p style="margin:0 0 10px; font-size:8.5pt;">
                Judul: <strong>${anEsc(paket.judul)}</strong> | Jumlah Soal: ${qs.length} (${anEsc(komposisiTxt)}) | Max Skor: ${stats.maxSkor} |
                KKTP: ${stats.kktp} | Rata-rata Kelas: ${stats.rataRata} | Ketuntasan: ${stats.countTuntas}/${stats.countDinilai} (${stats.pctTuntas}%)
            </p>

            <table class="data-table an73-print-table">
                <thead>
                    <tr>
                        <th style="width:24px;" class="col-center">No</th>
                        <th>Nama Siswa</th>
                        <th style="width:65px;" class="col-center">Skor (/${stats.maxSkor})</th>
                        <th style="width:65px;" class="col-center">Nilai</th>
                        <th style="width:90px;" class="col-center">Keterangan</th>
                    </tr>
                </thead>
                <tbody>
                    ${students.map((sw, i) => {
                        const r = stats.results.get(sw.id);
                        return `
                            <tr>
                                <td class="col-center">${i + 1}</td>
                                <td>${anEsc(sw.nama)}</td>
                                <td class="col-center">${r.hasAnyScore ? r.totalSkor : '-'}</td>
                                <td class="col-center"><strong>${r.hasAnyScore ? r.nilai : '-'}</strong></td>
                                <td class="col-center">${r.hasAnyScore ? (r.tuntas ? 'Tuntas' : 'Perlu Remedial') : '-'}</td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign" style="display:flex; margin-top:22px;">
                <div>
                    <p>Guru ${anEsc(activeClass.namaKelas)},</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${anEsc(sess.nama || 'Guru')}</strong>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 5. AKSI INPUT SKOR REAL-TIME, BOBOT PER SOAL & MODAL KONFIGURATOR
// =========================================================
function an73GetActiveContext() {
    const sess = anGetTeacherSession();
    if (!sess) return null;
    const classId = window._an73State.selectedClassId;
    const paketId = window._an73State.selectedPaketId;
    const list = anGetClassPackages(classId);
    const idx = list.findIndex(p => p.id === paketId);
    const paket = idx !== -1 ? list[idx] : null;
    const students = anGetStudentsForClass(classId);
    return { sess, classId, list, idx, paket, students };
}

function an73RefreshRowAndSummaryDOM(paket, students, studentId, questionId) {
    const st = window._an73State;
    const stats = anComputeClassStats(paket, students, st.roundingMode);
    const res = stats.results.get(studentId);

    if (res) {
        const skorEl = document.getElementById(`an73-skor-${studentId}`);
        const nilaiEl = document.getElementById(`an73-nilai-${studentId}`);
        const stEl = document.getElementById(`an73-st-${studentId}`);

        if (skorEl) skorEl.innerHTML = `<strong>${res.hasAnyScore ? res.totalSkor : '-'}</strong>`;
        if (nilaiEl) {
            nilaiEl.title = `Nilai eksak: ${res.rawNilai}`;
            nilaiEl.innerHTML = `<strong class="an73-nilai-val ${res.hasAnyScore ? (res.tuntas ? 'is-ok' : 'is-rem') : ''}">${res.hasAnyScore ? res.nilai : '-'}</strong>`;
        }
        if (stEl) {
            stEl.innerHTML = res.hasAnyScore
                ? (res.tuntas
                    ? `<span class="ks-active-pill" style="font-size:0.68rem;">✓ Tuntas</span>`
                    : `<span class="ks-sp55-alert-chip" style="font-size:0.68rem;">Remedial</span>`)
                : `<span class="siswa-cell-sub">-</span>`;
        }
    }

    // Update pita metrik atas & footer tanpa merusak fokus input keyboard
    const setTxt = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
    setTxt('an73-st-maxskor', String(stats.maxSkor));
    setTxt('an73-st-avg', String(stats.rataRata));
    setTxt('an73-st-minmax', `${stats.maxNilai} / ${stats.minNilai}`);
    setTxt('an73-st-tuntas', `${stats.countTuntas} (${stats.pctTuntas}%)`);
    setTxt('an73-st-remedial', `${stats.countRemedial} siswa`);
    setTxt('an73-foot-avg', String(stats.rataRata));
    setTxt('an73-foot-pct', `${stats.pctTuntas}%`);

    if (questionId) {
        const qStats = anComputeQuestionStats(paket, students);
        const info = qStats.get(questionId);
        const qEl = document.getElementById(`an73-qst-${questionId}`);
        if (qEl && info) {
            qEl.className = `col-center an73-qstat-cell ${info.kategori === 'Sukar' ? 'is-hard' : (info.kategori === 'Mudah' ? 'is-easy' : '')}`;
            qEl.innerHTML = info.pIndex !== null ? `<strong>${info.pIndex}%</strong><small>${info.kategori}</small>` : '-';
        }
    }
}

function an73TapCell(paketId, studentId, questionId, btnEl) {
    if (anIsReadOnly()) return;
    const ctx = an73GetActiveContext();
    if (!ctx || !ctx.paket || ctx.paket.id !== paketId) return;

    if (!ctx.paket.scores) ctx.paket.scores = {};
    if (!ctx.paket.scores[studentId]) ctx.paket.scores[studentId] = {};

    const cur = ctx.paket.scores[studentId][questionId];
    // Siklus 1-klik: kosong -> 1 (Benar) -> 0 (Salah) -> kosong
    let nextVal;
    if (cur === undefined || cur === null || cur === '') nextVal = 1;
    else if (Number(cur) >= 1) nextVal = 0;
    else nextVal = '';

    if (nextVal === '') delete ctx.paket.scores[studentId][questionId];
    else ctx.paket.scores[studentId][questionId] = nextVal;

    ctx.paket.updatedAt = new Date().toISOString();
    anSaveClassPackages(ctx.classId, ctx.list);

    if (btnEl) {
        btnEl.textContent = nextVal === '' ? '·' : String(nextVal);
        btnEl.className = `an73-tap-btn ${nextVal === '' ? 'is-empty' : (nextVal >= 1 ? 'is-right' : 'is-wrong')}`;
    }
    an73RefreshRowAndSummaryDOM(ctx.paket, ctx.students, studentId, questionId);
}

function an73InputCell(paketId, studentId, questionId, maxBobot, inputEl) {
    if (anIsReadOnly()) return;
    const ctx = an73GetActiveContext();
    if (!ctx || !ctx.paket || ctx.paket.id !== paketId) return;

    if (!ctx.paket.scores) ctx.paket.scores = {};
    if (!ctx.paket.scores[studentId]) ctx.paket.scores[studentId] = {};

    const raw = String(inputEl.value ?? '').trim();
    if (raw === '') {
        delete ctx.paket.scores[studentId][questionId];
        inputEl.className = 'an73-score-input';
    } else {
        let num = Number(raw);
        if (isNaN(num) || num < 0) num = 0;
        if (num > maxBobot) {
            num = maxBobot;
            inputEl.value = String(maxBobot);
        }
        ctx.paket.scores[studentId][questionId] = num;
        inputEl.className = `an73-score-input ${num >= maxBobot ? 'is-max' : (num === 0 ? 'is-zero' : '')}`;
    }

    ctx.paket.updatedAt = new Date().toISOString();
    anSaveClassPackages(ctx.classId, ctx.list);
    an73RefreshRowAndSummaryDOM(ctx.paket, ctx.students, studentId, questionId);
}

// Navigasi keyboard ala Excel (Enter = turun, Panah = pindah sel)
function an73CellKeyNav(event, r, c) {
    let nr = r;
    let nc = c;
    if (event.key === 'Enter' || event.key === 'ArrowDown') nr = r + 1;
    else if (event.key === 'ArrowUp') nr = r - 1;
    else if (event.key === 'ArrowRight') nc = c + 1;
    else if (event.key === 'ArrowLeft') nc = c - 1;
    else return;

    const target = document.querySelector(`[data-r="${nr}"][data-c="${nc}"]`);
    if (target) {
        event.preventDefault();
        target.focus();
        if (target.tagName === 'INPUT') target.select();
    }
}

function an73UbahBobotNomor(paketId, questionId) {
    if (anIsReadOnly()) return;
    const ctx = an73GetActiveContext();
    if (!ctx || !ctx.paket || ctx.paket.id !== paketId) return;

    const q = (ctx.paket.questions || []).find(x => x.id === questionId);
    if (!q) return;

    const val = prompt(`Ubah bobot maksimal khusus untuk Soal No. ${q.no} (${q.tipe}):`, String(q.bobot));
    if (val === null) return;
    const num = Number(String(val).replace(',', '.'));
    if (isNaN(num) || num <= 0 || num > 100) {
        if (typeof showToast === 'function') showToast('Masukkan bobot angka antara 0.5 hingga 100.', 'warning');
        return;
    }

    q.bobot = Math.round(num * 10) / 10;
    q.customBobot = true;
    ctx.paket.updatedAt = new Date().toISOString();
    anSaveClassPackages(ctx.classId, ctx.list);
    if (typeof showToast === 'function') showToast(`⚙️ Bobot Soal No. ${q.no} diubah menjadi ${q.bobot}. Max Skor & nilai dihitung ulang otomatis.`, 'success');
    renderHalamanAnalisisNilai();
}

function an73IsiPenuhKolom(paketId, questionId) {
    if (anIsReadOnly()) return;
    const ctx = an73GetActiveContext();
    if (!ctx || !ctx.paket || ctx.paket.id !== paketId) return;

    const q = (ctx.paket.questions || []).find(x => x.id === questionId);
    if (!q) return;
    if (!ctx.paket.scores) ctx.paket.scores = {};

    // Jika semua sudah penuh -> kosongkan; jika belum -> isi semua skor penuh
    const allFull = ctx.students.length > 0 && ctx.students.every(sw => Number(ctx.paket.scores[sw.id]?.[q.id]) === Number(q.bobot));
    ctx.students.forEach(sw => {
        if (!ctx.paket.scores[sw.id]) ctx.paket.scores[sw.id] = {};
        if (allFull) delete ctx.paket.scores[sw.id][q.id];
        else ctx.paket.scores[sw.id][q.id] = Number(q.bobot);
    });

    ctx.paket.updatedAt = new Date().toISOString();
    anSaveClassPackages(ctx.classId, ctx.list);
    renderHalamanAnalisisNilai();
}

function an73SyncActiveNow() {
    if (anIsReadOnly()) return;
    const ctx = an73GetActiveContext();
    if (!ctx || !ctx.paket) return;
    anSyncPaketToPenilaianAkademik(ctx.paket, ctx.students, ctx.sess, false);
    renderHalamanAnalisisNilai();
}

// =========================================================
// 6. MODAL KONFIGURATOR PAKET SOAL & BOBOT FLEKSIBEL
// =========================================================
function an73TutupModal() {
    const root = document.getElementById('an73-modal-root');
    if (root) root.innerHTML = '';
}

function an73RenderBlockRowsHTML() {
    const blocks = window._an73State.draftBlocks || [];
    const totalSoal = blocks.reduce((a, b) => a + (parseInt(b.jumlah, 10) || 0), 0);
    const maxSkor = blocks.reduce((a, b) => a + ((parseInt(b.jumlah, 10) || 0) * (Number(b.bobot) || 0)), 0);

    return `
        <div style="display:flex; flex-direction:column; gap:8px;">
            ${blocks.map((b, i) => `
                <div class="an73-block-row">
                    <select class="form-control" style="flex:1.4;" onchange="an73UpdateDraftBlock(${i}, 'tipe', this.value)">
                        ${AN73_TIPE_SOAL.map(t => `<option value="${t.code}" ${b.tipe === t.code ? 'selected' : ''}>${t.label} (${t.short})</option>`).join('')}
                    </select>
                    <div class="an73-blk-num">
                        <small>Jml Soal</small>
                        <input type="number" class="form-control" min="1" max="50" value="${b.jumlah}"
                            oninput="an73UpdateDraftBlock(${i}, 'jumlah', this.value)">
                    </div>
                    <div class="an73-blk-num">
                        <small>Bobot/Soal</small>
                        <input type="number" step="0.5" class="form-control" min="0.5" max="50" value="${b.bobot}"
                            oninput="an73UpdateDraftBlock(${i}, 'bobot', this.value)">
                    </div>
                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus jenis soal ini"
                        onclick="an73RemoveDraftBlock(${i})" ${blocks.length <= 1 ? 'disabled' : ''}>🗑️</button>
                </div>
            `).join('')}
        </div>

        <div class="an73-block-foot">
            <button type="button" class="btn-sm btn-soft-primary" onclick="an73AddDraftBlock()">+ Tambah Jenis Soal</button>
            <div style="font-size:0.8rem; color:#0f172a;">
                Total: <strong>${totalSoal} soal</strong> • Estimasi Max Skor: <strong>${maxSkor}</strong>
            </div>
        </div>
    `;
}

function an73RefreshDraftBlocksDOM() {
    const el = document.getElementById('an73-draft-blocks-wrap');
    if (el) el.innerHTML = an73RenderBlockRowsHTML();
}

function an73AddDraftBlock() {
    const used = new Set((window._an73State.draftBlocks || []).map(b => b.tipe));
    const nextType = AN73_TIPE_SOAL.find(t => !used.has(t.code)) || AN73_TIPE_SOAL[5];
    window._an73State.draftBlocks.push({ tipe: nextType.code, jumlah: 5, bobot: nextType.defaultBobot });
    an73RefreshDraftBlocksDOM();
}

function an73RemoveDraftBlock(idx) {
    if (window._an73State.draftBlocks.length <= 1) return;
    window._an73State.draftBlocks.splice(idx, 1);
    an73RefreshDraftBlocksDOM();
}

function an73UpdateDraftBlock(idx, field, val) {
    const blk = window._an73State.draftBlocks[idx];
    if (!blk) return;
    if (field === 'tipe') {
        blk.tipe = val;
        const meta = AN73_TIPE_SOAL.find(t => t.code === val);
        if (meta) blk.bobot = meta.defaultBobot;
        an73RefreshDraftBlocksDOM();
    } else if (field === 'jumlah') {
        blk.jumlah = Math.max(0, parseInt(val, 10) || 0);
        const foot = document.querySelector('.an73-block-foot div');
        if (foot) {
            const totalSoal = window._an73State.draftBlocks.reduce((a, b) => a + (parseInt(b.jumlah, 10) || 0), 0);
            const maxSkor = window._an73State.draftBlocks.reduce((a, b) => a + ((parseInt(b.jumlah, 10) || 0) * (Number(b.bobot) || 0)), 0);
            foot.innerHTML = `Total: <strong>${totalSoal} soal</strong> • Estimasi Max Skor: <strong>${maxSkor}</strong>`;
        }
    } else if (field === 'bobot') {
        blk.bobot = Math.max(0.5, Number(val) || 1);
        const foot = document.querySelector('.an73-block-foot div');
        if (foot) {
            const totalSoal = window._an73State.draftBlocks.reduce((a, b) => a + (parseInt(b.jumlah, 10) || 0), 0);
            const maxSkor = window._an73State.draftBlocks.reduce((a, b) => a + ((parseInt(b.jumlah, 10) || 0) * (Number(b.bobot) || 0)), 0);
            foot.innerHTML = `Total: <strong>${totalSoal} soal</strong> • Estimasi Max Skor: <strong>${maxSkor}</strong>`;
        }
    }
}

function an73BukaModalPaket(editId = '') {
    if (anIsReadOnly()) return;
    const sess = anGetTeacherSession();
    if (!sess) return;
    const classId = window._an73State.selectedClassId;
    const list = anGetClassPackages(classId);
    const cur = editId ? list.find(p => p.id === editId) : null;
    const mapels = anGetMapelOptions(sess);

    window._an73State.draftBlocks = cur && Array.isArray(cur.blocks) && cur.blocks.length > 0
        ? JSON.parse(JSON.stringify(cur.blocks))
        : [
            { tipe: 'PG', jumlah: 10, bobot: 1 },
            { tipe: 'IS', jumlah: 5, bobot: 2 },
            { tipe: 'UR', jumlah: 5, bobot: 3 }
        ];

    const root = document.getElementById('an73-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="an73TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 630px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#dbeafe; color:#1d4ed8;">KONFIGURATOR ANALISIS NILAI</span>
                        <h3>${cur ? '⚙️ Edit Struktur Soal & Bobot' : '📊 Buat Paket Analisis Nilai Baru'}</h3>
                        <p>Tentukan jenis soal, jumlah tiap jenis, serta bobot defaultnya. Setelah disimpan, bobot tiap nomor tetap bisa diubah satuan.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="an73TutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="an73SimpanPaket(event, '${anEsc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="an73-f-jenis">Kategori Penilaian *</label>
                                <select id="an73-f-jenis" class="form-control" required>
                                    <option value="formatif" ${(cur?.jenis || 'formatif') === 'formatif' ? 'selected' : ''}>📝 Formatif</option>
                                    <option value="sumatif" ${cur?.jenis === 'sumatif' ? 'selected' : ''}>📘 Sumatif Lingkup Materi</option>
                                    <option value="sas" ${cur?.jenis === 'sas' ? 'selected' : ''}>🎓 SAS (Sumatif Akhir Semester)</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="an73-f-mapel">Mata Pelajaran *</label>
                                <select id="an73-f-mapel" class="form-control" required>
                                    ${mapels.map(m => `<option value="${anEsc(m)}" ${(cur?.mapel || mapels[0]) === m ? 'selected' : ''}>${anEsc(m)}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="an73-f-judul">Judul / Nama Penilaian *</label>
                            <input type="text" id="an73-f-judul" class="form-control" required autofocus
                                placeholder="Contoh: Sumatif Bab 2 Pecahan / Formatif Hak & Kewajiban"
                                value="${anEsc(cur?.judul || '')}">
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="an73-f-sem">Semester</label>
                                <select id="an73-f-sem" class="form-control">
                                    <option value="1" ${(cur?.semester || '1') === '1' ? 'selected' : ''}>Semester 1 (Ganjil)</option>
                                    <option value="2" ${cur?.semester === '2' ? 'selected' : ''}>Semester 2 (Genap)</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="an73-f-tgl">Tanggal Pelaksanaan</label>
                                <input type="date" id="an73-f-tgl" class="form-control" value="${anEsc(cur?.tanggal || anTodayStr())}">
                            </div>
                            <div class="form-group">
                                <label for="an73-f-kktp">Ambang KKTP (0–100)</label>
                                <input type="number" id="an73-f-kktp" class="form-control" min="40" max="95" value="${cur?.kktpAmbang || 75}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="an73-f-tp">Tujuan Pembelajaran / Materi Pokok (Opsional)</label>
                            <input type="text" id="an73-f-tp" class="form-control"
                                placeholder="Ringkasan TP atau lingkup materi yang diujikan"
                                value="${anEsc(cur?.tpText || '')}">
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label>Komposisi Jenis Soal & Bobot Skor Default per Soal *</label>
                            <div id="an73-draft-blocks-wrap" class="ks-pf-subbox" style="margin-top:4px;">
                                ${an73RenderBlockRowsHTML()}
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="an73TutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan & Buka Matriks Nilai</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function an73SimpanPaket(event, editId) {
    event.preventDefault();
    const sess = anGetTeacherSession();
    if (!sess) return;
    const { school, allowedClasses } = anGetSchoolAndClasses(sess);
    const classId = window._an73State.selectedClassId;
    const cls = allowedClasses.find(c => c.id === classId) || { id: classId, namaKelas: 'Kelas' };

    const blocks = (window._an73State.draftBlocks || []).filter(b => (parseInt(b.jumlah, 10) || 0) > 0);
    if (blocks.length === 0) {
        if (typeof showToast === 'function') showToast('Tambahkan minimal 1 jenis soal dengan jumlah > 0.', 'warning');
        return;
    }

    const list = anGetClassPackages(classId);
    const idx = editId ? list.findIndex(p => p.id === editId) : -1;
    const existing = idx !== -1 ? list[idx] : null;
    const nowIso = new Date().toISOString();

    const questions = anBuildQuestionsFromBlocks(blocks, existing?.questions || []);
    const paketId = existing?.id || ('asmpkt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5));

    const payload = {
        id:            paketId,
        schoolId:      school.id,
        classId,
        className:     cls.namaKelas,
        guruId:        sess.userId || '',
        guruNama:      sess.nama || 'Guru',
        jenis:         document.getElementById('an73-f-jenis')?.value || 'formatif',
        mapel:         document.getElementById('an73-f-mapel')?.value || AN73_DEFAULT_MAPEL[0],
        judul:         (document.getElementById('an73-f-judul')?.value || '').trim(),
        semester:      document.getElementById('an73-f-sem')?.value || '1',
        tanggal:       document.getElementById('an73-f-tgl')?.value || anTodayStr(),
        kktpAmbang:    Math.max(40, Math.min(95, Number(document.getElementById('an73-f-kktp')?.value) || 75)),
        tpText:        (document.getElementById('an73-f-tp')?.value || '').trim(),
        blocks,
        questions,
        scores:        existing?.scores || {},
        // Field siap pakai untuk Tahap 74 & 75
        kktpIntervals: existing?.kktpIntervals || null,
        kisiKisi:      existing?.kisiKisi || [],
        tataTertib:    existing?.tataTertib || null,
        remedial:      existing?.remedial || {},
        pengayaan:     existing?.pengayaan || {},
        syncedAt:      existing?.syncedAt || '',
        updatedAt:     nowIso
    };

    if (idx !== -1) list[idx] = payload;
    else list.unshift(payload);

    anSaveClassPackages(classId, list);
    window._an73State.selectedPaketId = paketId;
    an73TutupModal();
    if (typeof showToast === 'function') showToast(`📊 Paket "${payload.judul}" (${questions.length} soal) siap diisi skornya!`, 'success');
    renderHalamanAnalisisNilai();
}

function an73HapusPaket(paketId) {
    if (anIsReadOnly()) return;
    if (!confirm('Hapus paket analisis nilai ini beserta seluruh skor butir soalnya?')) return;
    const classId = window._an73State.selectedClassId;
    const list = anGetClassPackages(classId).filter(p => p.id !== paketId);
    anSaveClassPackages(classId, list);
    window._an73State.selectedPaketId = list[0]?.id || '';
    if (typeof showToast === 'function') showToast('Paket analisis nilai dihapus.', 'info');
    renderHalamanAnalisisNilai();
}

function an73SwitchClass(classId) {
    window._an73State.selectedClassId = classId;
    window._an73State.selectedPaketId = '';
    renderHalamanAnalisisNilai();
}

function an73SelectPaket(paketId) {
    window._an73State.selectedPaketId = paketId;
    renderHalamanAnalisisNilai();
}

function an73SetFilter(key, val) {
    window._an73State[key] = val;
    renderHalamanAnalisisNilai();
}

function an73ToggleQuickTap(flag) {
    window._an73State.quickTapMode = Boolean(flag);
    renderHalamanAnalisisNilai();
}

function an73SetRounding(mode) {
    window._an73State.roundingMode = mode === 'dec1' ? 'dec1' : 'round';
    renderHalamanAnalisisNilai();
}

function an73OpenPerangkat(route) {
    if (typeof window.an74HandlePerangkatRoute !== 'function') {
        if (typeof showToast === 'function') {
            showToast('📑 Studio Perangkat Asesmen (KKTP, Kisi-Kisi, Kognitif & Tata Tertib) siap aktif penuh pada Tahap 74.', 'info');
        }
        return;
    }
    if (typeof navigateTo === 'function') navigateTo(route);
    else window.location.hash = '#' + route;
}

// =========================================================
// 7. PITA PINTAS DI DASHBOARD GURU & HALAMAN PENILAIAN AKADEMIK
// =========================================================
function sisipkanPitaAnalisisDiHalamanGuru() {
    try {
        const path = anGetHashPath().toLowerCase();
        const isDashboard = path === '/guru/dashboard';
        const isPenilaian = path.startsWith('/guru/') && (path.includes('penilaian') || path.includes('nilai')) && !path.includes('analisis-nilai');

        if (!isDashboard && !isPenilaian) return;

        const sess = anGetTeacherSession();
        if (!sess || sess.role !== 'guru') return;

        const main = document.querySelector('#app main') || document.querySelector('.guru-main') || document.querySelector('#app .container');
        if (!main) return;

        document.getElementById('guru-an73-shortcut-strip')?.remove();

        const { allowedClasses } = anGetSchoolAndClasses(sess);
        const classId = allowedClasses[0]?.id || sess.classId || '';
        const pakets = anGetClassPackages(classId);
        const syncedPakets = pakets.filter(p => p.syncedAt);

        const strip = document.createElement('section');
        strip.id = 'guru-an73-shortcut-strip';
        strip.className = 'guru-an73-strip no-print';
        strip.innerHTML = `
            <div class="guru-att-left">
                <span class="guru-att-ico">📊</span>
                <div>
                    <strong>Analisis Butir Soal & Studio Perangkat Asesmen (${pakets.length} Paket)</strong>
                    <span>
                        Hitung nilai dari skor per soal (PG, Isian, Uraian) dengan bobot fleksibel — otomatis tersinkron ke Formatif, Sumatif & SAS
                        ${syncedPakets.length > 0 ? ` • <strong style="display:inline; color:#047857;">✓ ${syncedPakets.length} paket tersinkron</strong>` : ''}
                    </span>
                </div>
            </div>
            <div class="guru-att-right" style="display:flex; gap:7px; flex-wrap:wrap;">
                <button type="button" class="ks-btn-primary" style="padding:7px 13px; font-size:0.8rem;"
                    onclick="navigateTo('/guru/analisis-nilai')">
                    📊 Analisis Nilai & Bobot Soal
                </button>
                <button type="button" class="btn-sm btn-soft-primary" style="padding:7px 12px; font-size:0.8rem;"
                    onclick="an73OpenPerangkat('/guru/perangkat-asesmen')">
                    📑 Kisi-Kisi, KKTP & Remedial
                </button>
                ${isPenilaian && syncedPakets.length > 0 ? `
                    <button type="button" class="btn-sm btn-soft-success" style="padding:7px 12px; font-size:0.8rem;"
                        onclick="an73TerapkanNilaiKeTabelLayar('${anEsc(classId)}')">
                        📥 Isi Otomatis ke Kolom Nilai Ini
                    </button>
                ` : ''}
            </div>
        `;

        if (isPenilaian) {
            main.prepend(strip);
        } else {
            const anchor =
                document.getElementById('guru-lapdok67-strip') ||
                document.getElementById('guru-rapat65-rtl-strip') ||
                document.getElementById('guru-rapat65-today-strip') ||
                document.getElementById('guru-daily-att-widget');
            if (anchor && anchor.parentNode === main) anchor.insertAdjacentElement('afterend', strip);
            else main.prepend(strip);
        }
    } catch (err) {
        console.error('[Tahap 73 - Pita Pintas Analisis]', err);
    }
}

// Helper cerdas: bantu isikan hasil analisis langsung ke tabel input Penilaian Akademik yang sedang dibuka
function an73TerapkanNilaiKeTabelLayar(classId) {
    const pakets = anGetClassPackages(classId).filter(p => p.syncedAt);
    if (pakets.length === 0) return;

    const daftar = pakets.map((p, i) => `${i + 1}. [${(AN73_JENIS_ASESMEN[p.jenis]?.label || p.jenis)}] ${p.mapel} — ${p.judul}`).join('\n');
    const pick = prompt(`Pilih nomor paket analisis nilai yang ingin diisikan ke kolom nilai yang sedang terbuka:\n\n${daftar}`, '1');
    if (!pick) return;

    const chosen = pakets[(parseInt(pick, 10) || 1) - 1];
    if (!chosen) return;

    const students = anGetStudentsForClass(classId);
    const nilaiByNama = new Map();
    students.forEach(sw => {
        const res = anComputeStudentResult(chosen, sw.id, window._an73State.roundingMode);
        if (res.hasAnyScore) {
            const remFinal = chosen.remedial?.[sw.id]?.nilaiAkhir;
            const finalVal = (remFinal !== undefined && remFinal !== null && remFinal !== '') ? Number(remFinal) : res.nilai;
            nilaiByNama.set(sw.nama.toLowerCase().trim(), finalVal);
        }
    });

    let filled = 0;
    document.querySelectorAll('#app table tbody tr').forEach(tr => {
        const rowTxt = (tr.textContent || '').toLowerCase();
        for (const [namaLower, val] of nilaiByNama.entries()) {
            if (rowTxt.includes(namaLower)) {
                const numInputs = tr.querySelectorAll('input[type="number"]:not([disabled])');
                const targetInp = numInputs[numInputs.length - 1];
                if (targetInp) {
                    targetInp.value = String(val);
                    targetInp.dispatchEvent(new Event('input', { bubbles: true }));
                    targetInp.dispatchEvent(new Event('change', { bubbles: true }));
                    filled++;
                }
                break;
            }
        }
    });

    if (typeof showToast === 'function') {
        showToast(
            filled > 0
                ? `📥 ${filled} nilai dari "${chosen.judul}" berhasil diisikan ke tabel Penilaian Akademik!`
                : 'Buka tab/form input nilai siswa di halaman Penilaian Akademik terlebih dahulu, lalu tekan tombol ini lagi.',
            filled > 0 ? 'success' : 'info'
        );
    }
}

// =========================================================
// 8. EKSPOR API BERSAMA (TAHAP 74 & 75) & REGISTRASI ROUTER
// =========================================================
window.GuruAsesmenCore = {
    DB_KEY: GURU_ASESMEN_DB_KEY,
    JENIS_ASESMEN: AN73_JENIS_ASESMEN,
    TIPE_SOAL: AN73_TIPE_SOAL,
    DEFAULT_MAPEL: AN73_DEFAULT_MAPEL,
    esc: anEsc,
    todayStr: anTodayStr,
    formatTanggal: anFormatTanggal,
    isReadOnly: anIsReadOnly,
    getSession: anGetTeacherSession,
    getSchoolAndClasses: anGetSchoolAndClasses,
    getStudentsForClass: anGetStudentsForClass,
    getMapelOptions: anGetMapelOptions,
    readAllStore: anReadAllStore,
    writeAllStore: anWriteAllStore,
    getClassPackages: anGetClassPackages,
    saveClassPackages: anSaveClassPackages,
    buildQuestionsFromBlocks: anBuildQuestionsFromBlocks,
    computeMaxSkor: anComputeMaxSkor,
    computeStudentResult: anComputeStudentResult,
    computeClassStats: anComputeClassStats,
    computeQuestionStats: anComputeQuestionStats,
    syncToPenilaian: anSyncPaketToPenilaianAkademik
};

function an73HandleExternalRoute(path) {
    if (!path) return false;
    if (path === '/guru/analisis-nilai' || path.startsWith('/guru/analisis-nilai/')) {
        const rest = path.slice('/guru/analisis-nilai'.length).replace(/^\/+/, '');
        return renderHalamanAnalisisNilai(rest);
    }
    return false;
}
window.an73HandleExternalRoute = an73HandleExternalRoute;

window.addEventListener('hashchange', (event) => {
    const p = anGetHashPath();
    if (p === '/guru/analisis-nilai' || p.startsWith('/guru/analisis-nilai/')) {
        event.stopImmediatePropagation();
        an73HandleExternalRoute(p);
        return;
    }
    setTimeout(sisipkanPitaAnalisisDiHalamanGuru, 320);
}, true);

window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isAn73Wrapped) {
        const origRoute = window.handleRouteChange;
        window.handleRouteChange = function (...args) {
            const p = anGetHashPath();
            if (p === '/guru/analisis-nilai' || p.startsWith('/guru/analisis-nilai/')) {
                return an73HandleExternalRoute(p);
            }
            return origRoute.apply(this, args);
        };
        window.handleRouteChange._isAn73Wrapped = true;
    }

    setTimeout(() => {
        const p = anGetHashPath();
        if (p === '/guru/analisis-nilai' || p.startsWith('/guru/analisis-nilai/')) {
            an73HandleExternalRoute(p);
        } else {
            sisipkanPitaAnalisisDiHalamanGuru();
        }
    }, 340);
});