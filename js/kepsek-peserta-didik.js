/* =========================================================
   TAHAP 41: HALAMAN MANAJEMEN PESERTA DIDIK (PORTAL KEPSEK)
   - DIREKTORI LINTAS ROMBEL & MATRIKS L/P (SINKRON GURU KELAS)
   - PERINGKAT KELAS, TOP 3, MOST IMPROVED & GRAFIK ANTAR-ROMBEL
   - MODAL PROFIL 360° SISWA + GRAFIK GARIS SVG TREN PER MAPEL
   ========================================================= */

// Kait modular untuk Tahap 42 (Sub-Tab EWS & Pembinaan/Mutasi)
window.KEPSEK_PD_TAB_RENDERERS = window.KEPSEK_PD_TAB_RENDERERS || {};

window._ksPdState = {
    activeTab: 'direktori',
    search: '',
    filterClassId: 'all',
    filterJk: 'all',
    rankClassId: 'all',
    modalMapelFilter: 'all',
    modalTarget: null // { classId, siswaId }
};
window._ksPdLastCtx = null;

// =========================================================
// 1. HELPER FORMAT, NORMALISASI & EKSTRAKTOR DATA KELAS
// =========================================================
function pdEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function pdRound1(num) {
    const n = Number(num);
    if (!isFinite(n)) return 0;
    return Math.round(n * 10) / 10;
}

function pdFormatDec(num) {
    return String(pdRound1(num)).replace('.', ',');
}

function pdNormalizeJk(raw) {
    const s = String(raw || '').trim().toUpperCase();
    if (s === 'P' || s.startsWith('PEREMPUAN') || s === 'W' || s === 'F') return 'P';
    if (s === 'L' || s.startsWith('LAKI') || s === 'M') return 'L';
    return '';
}

function pdGetSchoolKktp(schoolId) {
    try {
        if (typeof pkgGetSchoolStore === 'function') {
            const st = pkgGetSchoolStore(schoolId);
            const k = Number(st?.config?.kktp);
            if (isFinite(k) && k >= 50 && k <= 95) return k;
        }
    } catch (e) {}
    return 75;
}

// Ekstraktor presensi fleksibel (mendukung array tanggal, object map tanggal, maupun array log)
function pdCollectAttendanceMapForClass(classId) {
    const map = new Map(); // siswaId -> { H, S, I, A, total }
    const addStatus = (swId, rawStatus) => {
        if (!swId || !rawStatus) return;
        const id = String(swId);
        const s = String(rawStatus).trim().toUpperCase();
        let code = '';
        if (s === 'H' || s.startsWith('HADIR')) code = 'H';
        else if (s === 'S' || s.startsWith('SAKIT')) code = 'S';
        else if (s === 'I' || s.startsWith('IZIN')) code = 'I';
        else if (s === 'A' || s.startsWith('ALPA') || s.startsWith('ALPHA') || s === 'TK') code = 'A';
        if (!code) return;

        if (!map.has(id)) map.set(id, { H: 0, S: 0, I: 0, A: 0, total: 0 });
        const rec = map.get(id);
        rec[code]++;
        rec.total++;
    };

    const rawPres = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
        ? EduDB.getForClass(classId, 'presensi', [])
        : [];

    const parseDayBucket = (bucket) => {
        if (!bucket || typeof bucket !== 'object') return;
        // Format: { tanggal, data: { [siswaId]: 'H' } } atau { status: { ... } } atau { records: { ... } }
        const nestedObj = bucket.data || bucket.statusMap || bucket.records || bucket.kehadiran ||
            (bucket.status && typeof bucket.status === 'object' ? bucket.status : null);

        if (nestedObj && !Array.isArray(nestedObj) && typeof nestedObj === 'object') {
            Object.entries(nestedObj).forEach(([swId, val]) => {
                const st = (val && typeof val === 'object') ? (val.status || val.kode || val.ket) : val;
                addStatus(swId, st);
            });
            return;
        }

        // Format array di dalam bucket: { tanggal, daftar: [{ siswaId, status }] }
        const nestedArr = Array.isArray(nestedObj)
            ? nestedObj
            : (Array.isArray(bucket.daftar) ? bucket.daftar : (Array.isArray(bucket.siswa) ? bucket.siswa : null));

        if (nestedArr) {
            nestedArr.forEach(item => {
                if (!item || typeof item !== 'object') return;
                addStatus(item.siswaId || item.studentId || item.id, item.status || item.kode);
            });
            return;
        }

        // Format langsung per baris: { siswaId, status, tanggal }
        if (bucket.siswaId || bucket.studentId) {
            addStatus(bucket.siswaId || bucket.studentId, bucket.status || bucket.kode);
            return;
        }

        // Format langsung map siswa: { [siswaId]: 'H' }
        Object.entries(bucket).forEach(([k, v]) => {
            if (/^(id|tanggal|tgl|date|createdAt|updatedAt|catatan|keterangan)$/i.test(k)) return;
            const st = (v && typeof v === 'object') ? (v.status || v.kode) : v;
            if (typeof st === 'string') addStatus(k, st);
        });
    };

    if (Array.isArray(rawPres)) {
        rawPres.forEach(parseDayBucket);
    } else if (rawPres && typeof rawPres === 'object') {
        Object.values(rawPres).forEach(parseDayBucket);
    }

    return map;
}

function pdExtractScoresFromSession(sesi) {
    if (typeof pkgExtractScoresFromSession === 'function') {
        return pkgExtractScoresFromSession(sesi);
    }
    const out = [];
    if (!sesi || typeof sesi !== 'object') return out;

    const pushValid = (swId, rawVal) => {
        if (!swId) return;
        let num = null;
        if (typeof rawVal === 'number') num = rawVal;
        else if (typeof rawVal === 'string' && rawVal.trim() !== '') num = Number(rawVal.replace(',', '.'));
        else if (rawVal && typeof rawVal === 'object') {
            const k = rawVal.nilai ?? rawVal.skor ?? rawVal.score ?? rawVal.nilaiAkhir ?? rawVal.total;
            if (k !== undefined && k !== null && String(k).trim() !== '') num = Number(String(k).replace(',', '.'));
        }
        if (num !== null && isFinite(num) && num >= 0 && num <= 100) {
            out.push({ siswaId: String(swId), score: num });
        }
    };

    const mapSrc = sesi.nilai || sesi.scores || sesi.dataNilai || sesi.nilaiSiswa || null;
    if (mapSrc && !Array.isArray(mapSrc) && typeof mapSrc === 'object') {
        Object.entries(mapSrc).forEach(([swId, val]) => pushValid(swId, val));
        return out;
    }

    const arrSrc = Array.isArray(mapSrc)
        ? mapSrc
        : (Array.isArray(sesi.daftarNilai) ? sesi.daftarNilai : (Array.isArray(sesi.hasil) ? sesi.hasil : null));

    if (arrSrc) {
        arrSrc.forEach(r => {
            if (!r || typeof r !== 'object') return;
            pushValid(r.siswaId || r.studentId || r.idSiswa || r.id, r);
        });
    }
    return out;
}

function pdCollectSessionsForClass(clsObj) {
    if (typeof pkgCollectSessionsForClass === 'function') {
        return pkgCollectSessionsForClass(clsObj).sessions;
    }
    const sessions = [];
    const rawNilai = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
        ? EduDB.getForClass(clsObj.id, 'penilaian_akademik', [])
        : [];
    if (Array.isArray(rawNilai)) {
        rawNilai.forEach((p, idx) => {
            const scores = pdExtractScoresFromSession(p);
            if (!scores.length) return;
            const tanggal = String(p.tanggal || p.tgl || p.date || p.createdAt || '').slice(0, 10) || '1970-01-01';
            sessions.push({
                id: String(p.id || `pa_${clsObj.id}_${idx}`),
                classId: clsObj.id,
                namaKelas: clsObj.namaKelas,
                mapel: String(p.mapel || p.mataPelajaran || 'Umum').trim(),
                judul: String(p.judul || p.materi || p.topik || p.namaSesi || `Sesi ${idx + 1}`).trim(),
                tanggal,
                sortKey: `${tanggal}_${String(idx).padStart(4, '0')}`,
                scores
            });
        });
    }
    sessions.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    return sessions;
}

// =========================================================
// 2. MESIN PENGUMPUL DATA TERPADU PESERTA DIDIK SATU SEKOLAH
//    (DIEKSPOR UNTUK TAHAP 41 & TAHAP 42)
// =========================================================
function ksPdCollectAllData(ctx) {
    const kktp = pdGetSchoolKktp(ctx.school.id);
    const ambangTren = 2;
    const classes = Array.isArray(ctx.classes) ? ctx.classes : [];
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];

    const students = [];
    const classSummaries = [];

    classes.forEach(cls => {
        const waliObj = users.find(u =>
            u.role === 'guru' &&
            u.subRole !== 'Guru Mapel' &&
            u.status !== 'nonaktif' &&
            (u.classId === cls.id || (cls.waliUserId && u.id === cls.waliUserId))
        );
        const namaWali = waliObj ? waliObj.nama : 'Belum ditetapkan';

        const rawSiswa = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
            ? EduDB.getForClass(cls.id, 'siswa', [])
            : [];
        const swArr = Array.isArray(rawSiswa) ? rawSiswa : [];

        const attMap = pdCollectAttendanceMapForClass(cls.id);
        const sessions = pdCollectSessionsForClass(cls);

        // Ambil info ekstrakurikuler (opsional)
        const rawEkskul = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
            ? EduDB.getForClass(cls.id, 'ekskul_list', [])
            : [];

        // Peta nilai kronologis per siswa
        const scoresByStudent = new Map();
        sessions.forEach(s => {
            s.scores.forEach(sc => {
                if (!scoresByStudent.has(sc.siswaId)) scoresByStudent.set(sc.siswaId, []);
                scoresByStudent.get(sc.siswaId).push({
                    sesiId: s.id,
                    tanggal: s.tanggal,
                    mapel: s.mapel,
                    judul: s.judul,
                    score: sc.score
                });
            });
        });

        let clsL = 0, clsP = 0;
        const clsStudents = [];

        swArr.forEach((sw, idx) => {
            if (!sw || typeof sw !== 'object') return;
            const swId = String(sw.id || sw.nisn || `sw_${cls.id}_${idx}`);
            const jk = pdNormalizeJk(sw.jk || sw.jenisKelamin || sw.kelamin || sw.gender);
            if (jk === 'L') clsL++;
            else if (jk === 'P') clsP++;

            const att = attMap.get(swId) || { H: 0, S: 0, I: 0, A: 0, total: 0 };
            const pctHadir = att.total > 0 ? Math.round((att.H / att.total) * 100) : null;

            const hist = scoresByStudent.get(swId) || [];
            const jumlahSesi = hist.length;
            const avg = jumlahSesi > 0
                ? pdRound1(hist.reduce((a, b) => a + b.score, 0) / jumlahSesi)
                : null;
            const tuntas = avg !== null ? avg >= kktp : null;

            // Hitung tren peningkatan/penurunan (paruh awal vs paruh akhir sesi)
            let trenStatus = jumlahSesi === 1 ? 'awal' : 'belum';
            let trenDelta = 0;
            let avgAwal = avg || 0;
            let avgAkhir = avg || 0;
            if (jumlahSesi >= 2) {
                const mid = Math.floor(jumlahSesi / 2);
                const first = hist.slice(0, mid);
                const second = hist.slice(mid);
                avgAwal = pdRound1(first.reduce((a, b) => a + b.score, 0) / first.length);
                avgAkhir = pdRound1(second.reduce((a, b) => a + b.score, 0) / second.length);
                trenDelta = pdRound1(avgAkhir - avgAwal);
                if (trenDelta >= ambangTren) trenStatus = 'naik';
                else if (trenDelta <= -ambangTren) trenStatus = 'turun';
                else trenStatus = 'stabil';
            }

            // Rincian nilai per mata pelajaran
            const mapelMap = new Map();
            hist.forEach(h => {
                if (!mapelMap.has(h.mapel)) mapelMap.set(h.mapel, []);
                mapelMap.get(h.mapel).push(h.score);
            });
            const perMapel = Array.from(mapelMap.entries()).map(([mapel, arr]) => {
                const mAvg = pdRound1(arr.reduce((a, b) => a + b, 0) / arr.length);
                let mDelta = 0;
                if (arr.length >= 2) {
                    const mid = Math.floor(arr.length / 2);
                    const a1 = arr.slice(0, mid).reduce((x, y) => x + y, 0) / mid;
                    const a2 = arr.slice(mid).reduce((x, y) => x + y, 0) / (arr.length - mid);
                    mDelta = pdRound1(a2 - a1);
                }
                return {
                    mapel,
                    sesi: arr.length,
                    avg: mAvg,
                    min: Math.min(...arr),
                    max: Math.max(...arr),
                    tuntas: mAvg >= kktp,
                    delta: mDelta
                };
            }).sort((a, b) => a.mapel.localeCompare(b.mapel));

            // Ekskul yang diikuti (jika tercantum)
            const ekskulDiikuti = [];
            if (Array.isArray(rawEkskul)) {
                rawEkskul.forEach(ek => {
                    if (!ek) return;
                    const anggota = Array.isArray(ek.anggota) ? ek.anggota : (Array.isArray(ek.peserta) ? ek.peserta : []);
                    const ikut = anggota.some(a =>
                        String(typeof a === 'object' ? (a.siswaId || a.id) : a) === swId
                    );
                    if (ikut && (ek.nama || ek.judul)) ekskulDiikuti.push(ek.nama || ek.judul);
                });
            }

            // Sinyal Risiko Dini (dipakai ringkasan Tahap 41 & penuh di Tahap 42 EWS)
            const risiko = [];
            if (att.A >= 3) risiko.push(`Alpa ${att.A}x`);
            if (pctHadir !== null && pctHadir < 85) risiko.push(`Kehadiran ${pctHadir}%`);
            if (avg !== null && avg < kktp) risiko.push(`Nilai di bawah KKTP (${pdFormatDec(avg)})`);
            if (jumlahSesi >= 2 && trenDelta <= -5) risiko.push(`Nilai turun ${pdFormatDec(Math.abs(trenDelta))} poin`);

            const studentObj = {
                key: `${cls.id}__${swId}`,
                id: swId,
                classId: cls.id,
                namaKelas: cls.namaKelas,
                fase: cls.fase || '',
                namaWali,
                nama: sw.nama || 'Siswa',
                nisn: String(sw.nisn || sw.nis || '').trim(),
                jk,
                agama: sw.agama || '',
                tempatLahir: sw.tempatLahir || '',
                tanggalLahir: sw.tanggalLahir || '',
                namaOrtu: sw.namaOrtu || sw.namaWali || sw.orangTua || '',
                noHpOrtu: sw.noHpOrtu || sw.noHp || sw.telepon || '',
                att,
                pctHadir,
                jumlahSesi,
                avg,
                tuntas,
                trenStatus,
                trenDelta,
                avgAwal,
                avgAkhir,
                history: hist,
                perMapel,
                ekskulDiikuti,
                risiko,
                isBerisiko: risiko.length > 0,
                rank: null,
                totalRankedInClass: 0,
                totalInClass: swArr.length
            };

            clsStudents.push(studentObj);
        });

        // Hitung Peringkat (Ranking) di dalam rombel ini secara objektif
        const ranked = clsStudents
            .filter(s => s.avg !== null)
            .sort((a, b) => (b.avg - a.avg) || (b.jumlahSesi - a.jumlahSesi) || a.nama.localeCompare(b.nama));

        let lastAvg = null;
        let lastRank = 0;
        ranked.forEach((s, idx) => {
            if (lastAvg !== null && s.avg === lastAvg) {
                s.rank = lastRank;
            } else {
                s.rank = idx + 1;
                lastRank = s.rank;
                lastAvg = s.avg;
            }
            s.totalRankedInClass = ranked.length;
        });

        // Agregat per Rombel
        const hadirValid = clsStudents.filter(s => s.pctHadir !== null);
        const avgHadirCls = hadirValid.length > 0
            ? Math.round(hadirValid.reduce((a, b) => a + b.pctHadir, 0) / hadirValid.length)
            : null;
        const avgNilaiCls = ranked.length > 0
            ? pdRound1(ranked.reduce((a, b) => a + b.avg, 0) / ranked.length)
            : null;
        const tuntasCls = ranked.filter(s => s.tuntas).length;
        const pctTuntasCls = ranked.length > 0 ? Math.round((tuntasCls / ranked.length) * 100) : null;

        classSummaries.push({
            classId: cls.id,
            namaKelas: cls.namaKelas,
            fase: cls.fase || '',
            namaWali,
            total: clsStudents.length,
            L: clsL,
            P: clsP,
            padat: clsStudents.length > 28,
            avgHadir: avgHadirCls,
            avgNilai: avgNilaiCls,
            pctTuntas: pctTuntasCls,
            rankedCount: ranked.length,
            berisikoCount: clsStudents.filter(s => s.isBerisiko).length,
            top3: ranked.slice(0, 3)
        });

        clsStudents.forEach(s => students.push(s));
    });

    // Agregat Tingkat Sekolah
    const totalSiswa = students.length;
    const totalL = students.filter(s => s.jk === 'L').length;
    const totalP = students.filter(s => s.jk === 'P').length;
    const hadirValidAll = students.filter(s => s.pctHadir !== null);
    const avgHadirSekolah = hadirValidAll.length > 0
        ? Math.round(hadirValidAll.reduce((a, b) => a + b.pctHadir, 0) / hadirValidAll.length)
        : null;
    const nilaiValidAll = students.filter(s => s.avg !== null);
    const avgNilaiSekolah = nilaiValidAll.length > 0
        ? pdRound1(nilaiValidAll.reduce((a, b) => a + b.avg, 0) / nilaiValidAll.length)
        : null;
    const totalBerisiko = students.filter(s => s.isBerisiko).length;

    return {
        kktp,
        students,
        classSummaries,
        stats: {
            totalSiswa,
            totalL,
            totalP,
            totalRombel: classes.length,
            avgHadirSekolah,
            avgNilaiSekolah,
            totalBerisiko
        }
    };
}
window.ksPdCollectAllData = ksPdCollectAllData;

function pdBuildTrenBadgeHTML(s) {
    if (s.trenStatus === 'naik') {
        return `<span class="ks-pkg-tren tren-naik">📈 +${pdFormatDec(s.trenDelta)}</span>`;
    }
    if (s.trenStatus === 'turun') {
        return `<span class="ks-pkg-tren tren-turun">📉 ${pdFormatDec(s.trenDelta)}</span>`;
    }
    if (s.trenStatus === 'stabil') {
        return `<span class="ks-pkg-tren tren-stabil">➡️ Stabil</span>`;
    }
    if (s.trenStatus === 'awal') {
        return `<span class="ks-pkg-tren tren-awal">⚪ 1 Sesi</span>`;
    }
    return `<span class="ks-pkg-tren tren-none">—</span>`;
}

function pdBuildRankBadgeHTML(rank, totalRanked) {
    if (!rank) return `<span class="ks-pf-empty-txt">—</span>`;
    if (rank === 1) return `<span class="ks-pd-rank-badge rank-1">🥇 #1</span>`;
    if (rank === 2) return `<span class="ks-pd-rank-badge rank-2">🥈 #2</span>`;
    if (rank === 3) return `<span class="ks-pd-rank-badge rank-3">🥉 #3</span>`;
    return `<span class="ks-pd-rank-badge rank-n">#${rank}${totalRanked ? `<small>/${totalRanked}</small>` : ''}</span>`;
}

// =========================================================
// 3. RENDER HALAMAN UTAMA MANAJEMEN PESERTA DIDIK (4 SUB-TAB)
// =========================================================
function ksPdBuildFullHTML(sess, ctx) {
    const pack = ksPdCollectAllData(ctx);
    const st = window._ksPdState;

    const tabs = [
        { id: 'direktori', label: '🎓 Direktori & Rekap Rombel', badge: String(pack.stats.totalSiswa) },
        { id: 'peringkat', label: '🏆 Peringkat & Capaian Akademik', badge: '' },
        { id: 'ews',       label: '🚨 Kehadiran & Radar Risiko (EWS)', badge: typeof window.KEPSEK_PD_TAB_RENDERERS.ews === 'function' ? (pack.stats.totalBerisiko > 0 ? String(pack.stats.totalBerisiko) : '') : 'Tahap 42' },
        { id: 'pembinaan', label: '🏅 Prestasi, Mutasi & Pembinaan', badge: typeof window.KEPSEK_PD_TAB_RENDERERS.pembinaan === 'function' ? '' : 'Tahap 42' }
    ];

    let tabHTML = '';
    if (st.activeTab === 'direktori') {
        tabHTML = ksPdBuildTabDirektoriHTML(ctx, pack);
    } else if (st.activeTab === 'peringkat') {
        tabHTML = ksPdBuildTabPeringkatHTML(ctx, pack);
    } else if (st.activeTab === 'ews') {
        tabHTML = typeof window.KEPSEK_PD_TAB_RENDERERS.ews === 'function'
            ? window.KEPSEK_PD_TAB_RENDERERS.ews(sess, ctx, pack)
            : ksPdBuildUpcomingTabHTML(
                '🚨',
                'Pemantauan Kehadiran Lintas Kelas & Early Warning System (EWS)',
                'Tahap 42',
                `Mendeteksi otomatis siswa yang memerlukan perhatian khusus (Alpa ≥ 3x, kehadiran < 85%, di bawah KKTP ${pack.kktp}, atau nilai turun ≥ 5 poin). Saat ini terdeteksi ${pack.stats.totalBerisiko} siswa perlu perhatian.`
            );
    } else if (st.activeTab === 'pembinaan') {
        tabHTML = typeof window.KEPSEK_PD_TAB_RENDERERS.pembinaan === 'function'
            ? window.KEPSEK_PD_TAB_RENDERERS.pembinaan(sess, ctx, pack)
            : ksPdBuildUpcomingTabHTML(
                '🏅',
                'Buku Prestasi Lomba, Mutasi & Catatan Pembinaan',
                'Tahap 42',
                'Mencatat arsip prestasi lomba (OSN, O2SN, FLS2N, MTQ), mutasi masuk/keluar, serta tindak lanjut pembinaan Kepala Sekolah dengan mekanisme Simpan & Kunci.'
            );
    }

    return `
        <section class="ks-gtk-kpi-strip no-print">
            <div class="ks-gtk-kpi">
                <span>Total Peserta Didik</span>
                <strong>${pack.stats.totalSiswa}</strong>
                <small>👦 ${pack.stats.totalL} Laki-laki • 👧 ${pack.stats.totalP} Perempuan</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Jumlah Rombel Aktif</span>
                <strong>${pack.stats.totalRombel}</strong>
                <small>${pdEsc(ctx.school.nama)}</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Rata-rata Nilai & Kehadiran</span>
                <strong>${pack.stats.avgNilaiSekolah !== null ? pdFormatDec(pack.stats.avgNilaiSekolah) : '—'} <small style="display:inline; font-size:0.85rem; color:#059669;">(${pack.stats.avgHadirSekolah !== null ? pack.stats.avgHadirSekolah + '% Hadir' : 'Presensi —'})</small></strong>
                <small>Standar Ketuntasan KKTP ≥ ${pack.kktp}</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Radar Siswa Perlu Perhatian</span>
                <strong style="${pack.stats.totalBerisiko > 0 ? 'color:#b45309;' : 'color:#059669;'}">${pack.stats.totalBerisiko}</strong>
                <small>Alpa tinggi / di bawah KKTP / turun</small>
            </div>
        </section>

        <nav class="ks-gtk-tabs no-print" role="tablist" aria-label="Sub-Menu Manajemen Peserta Didik">
            ${tabs.map(t => `
                <button type="button" role="tab"
                    class="ks-gtk-tab-btn ${st.activeTab === t.id ? 'active' : ''}"
                    onclick="ksPdSwitchTab('${t.id}')">
                    <span>${t.label}</span>
                    ${t.badge ? `<em class="ks-gtk-tab-badge ${t.badge.startsWith('Tahap') ? 'is-soon' : ''}">${t.badge}</em>` : ''}
                </button>
            `).join('')}
        </nav>

        <div id="ks-pd-tab-panel">
            ${tabHTML}
        </div>

        <div id="ks-pd-modal-root"></div>
        <div id="ks-pd-single-print-root" class="ks-pd-single-print-only"></div>
    `;
}

function ksPdBuildUpcomingTabHTML(icon, title, tahapLabel, desc) {
    return `
        <section class="ks-placeholder-card">
            <div class="ks-ph-header">
                <div class="ks-ph-icon" style="background:#d1fae5; color:#047857;">${icon}</div>
                <div class="ks-ph-meta">
                    <div class="ks-ph-badges">
                        <span class="ks-dev-pill">⏳ Siap Diaktifkan pada ${pdEsc(tahapLabel)}</span>
                    </div>
                    <h2>${pdEsc(title)}</h2>
                    <p>${pdEsc(desc)}</p>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 4. SUB-TAB 1: DIREKTORI LINTAS ROMBEL & REKAP L/P
// =========================================================
function ksPdBuildTabDirektoriHTML(ctx, pack) {
    const st = window._ksPdState;
    const q = (st.search || '').trim().toLowerCase();

    const filtered = pack.students.filter(s => {
        if (st.filterClassId !== 'all' && s.classId !== st.filterClassId) return false;
        if (st.filterJk !== 'all' && s.jk !== st.filterJk) return false;
        if (q) {
            const hay = `${s.nama} ${s.nisn} ${s.namaKelas} ${s.namaWali}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    // Matriks Ringkasan Rombel
    const rombelCardsHTML = pack.classSummaries.length === 0 ? `
        <div class="ks-pf-empty-box">Belum ada rombel terdaftar di sekolah ini.</div>
    ` : `
        <div class="ks-pd-rombel-grid">
            ${pack.classSummaries.map(c => `
                <article class="ks-pd-rombel-card ${st.filterClassId === c.classId ? 'is-selected' : ''}"
                    onclick="ksPdSetFilter('filterClassId', '${st.filterClassId === c.classId ? 'all' : pdEsc(c.classId)}')">
                    <div class="ks-pd-rc-top">
                        <strong>${pdEsc(c.namaKelas)}</strong>
                        <span class="ks-group-chip">${pdEsc(c.fase || 'SD')}</span>
                        ${c.padat ? `<span class="ks-att-late-tag" title="Melebihi 28 siswa per rombel ideal SD">Padat</span>` : ''}
                    </div>
                    <div class="ks-pd-rc-wali">Wali: ${pdEsc(c.namaWali)}</div>
                    <div class="ks-pd-rc-nums">
                        <span><strong>${c.total}</strong> Siswa <small>(L:${c.L} • P:${c.P})</small></span>
                        <span>Nilai: <strong>${c.avgNilai !== null ? pdFormatDec(c.avgNilai) : '—'}</strong></span>
                    </div>
                    <div class="ks-pd-rc-foot">
                        <span>Hadir: <strong>${c.avgHadir !== null ? c.avgHadir + '%' : '—'}</strong></span>
                        <span>${c.berisikoCount > 0 ? `<em style="font-style:normal; color:#b45309; font-weight:700;">⚠️ ${c.berisikoCount} perhatian</em>` : `<em style="font-style:normal; color:#059669; font-weight:700;">✓ Aman</em>`}</span>
                    </div>
                </article>
            `).join('')}
        </div>
    `;

    return `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🏫 Rekapitulasi Per Rombel (Klik Kartu untuk Menyaring)</h3>
                    </div>
                    <p>Data jumlah siswa L/P, kehadiran, dan rata-rata nilai ditarik otomatis dari setiap Guru Kelas.</p>
                </div>
                ${st.filterClassId !== 'all' ? `
                    <button type="button" class="ks-btn-outline" onclick="ksPdSetFilter('filterClassId', 'all')">
                        Tampilkan Semua Rombel
                    </button>
                ` : ''}
            </div>
            ${rombelCardsHTML}
        </section>

        <section class="ks-gtk-toolbar-card no-print">
            <div class="ks-gtk-filter-row">
                <input type="text" class="form-control ks-gtk-search ks-pd-search-in"
                    placeholder="🔍 Cari nama siswa, NISN, atau wali kelas..."
                    value="${pdEsc(st.search)}"
                    oninput="ksPdSetFilter('search', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksPdSetFilter('filterClassId', this.value)">
                    <option value="all" ${st.filterClassId === 'all' ? 'selected' : ''}>Semua Rombel (${pack.stats.totalRombel})</option>
                    ${pack.classSummaries.map(c => `
                        <option value="${pdEsc(c.classId)}" ${st.filterClassId === c.classId ? 'selected' : ''}>${pdEsc(c.namaKelas)} (${c.total} siswa)</option>
                    `).join('')}
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:170px;" onchange="ksPdSetFilter('filterJk', this.value)">
                    <option value="all" ${st.filterJk === 'all' ? 'selected' : ''}>Semua L/P</option>
                    <option value="L" ${st.filterJk === 'L' ? 'selected' : ''}>Laki-laki (${pack.stats.totalL})</option>
                    <option value="P" ${st.filterJk === 'P' ? 'selected' : ''}>Perempuan (${pack.stats.totalP})</option>
                </select>

                <button type="button" class="ks-btn-primary" style="white-space:nowrap;" onclick="ksPdCetakDaftar()">
                    🖨️ Cetak Daftar Siswa
                </button>
            </div>
        </section>

        <div class="ks-pf-print-head">
            <h1>DIREKTORI PESERTA DIDIK & CAPAIAN BELAJAR</h1>
            <h2>${pdEsc(ctx.school.nama)} (NPSN: ${pdEsc(ctx.school.npsn)})</h2>
            <p>Total Ditampilkan: ${filtered.length} Peserta Didik • Standar KKTP ≥ ${pack.kktp}</p>
        </div>

        <section class="ks-pf-card">
            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:26px;">
                    ${pack.stats.totalSiswa === 0
                        ? `Belum ada data peserta didik yang diinput Guru Kelas di <strong>${pdEsc(ctx.school.nama)}</strong>.`
                        : 'Tidak ada peserta didik yang cocok dengan pencarian atau filter Anda.'}
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:40px;" class="col-center">No</th>
                                <th style="min-width:205px;">Nama Siswa & NISN</th>
                                <th style="width:95px;">Rombel</th>
                                <th style="width:52px;" class="col-center">L/P</th>
                                <th style="width:145px;">Kehadiran (H/S/I/A)</th>
                                <th style="width:95px;" class="col-center">Rata-rata</th>
                                <th style="width:90px;" class="col-center">Ranking</th>
                                <th style="width:105px;" class="col-center">Tren Nilai</th>
                                <th style="width:130px;" class="col-center no-print">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filtered.map((s, idx) => `
                                <tr>
                                    <td class="col-center">${idx + 1}</td>
                                    <td>
                                        <strong>${pdEsc(s.nama)}</strong>
                                        <div class="siswa-cell-sub">
                                            ${s.nisn ? `NISN: ${pdEsc(s.nisn)}` : 'NISN belum diisi'}
                                            ${s.isBerisiko ? ` • <span style="color:#b45309; font-weight:700;">⚠️ Perlu perhatian</span>` : ''}
                                        </div>
                                    </td>
                                    <td>
                                        <strong>${pdEsc(s.namaKelas)}</strong>
                                        <div class="siswa-cell-sub">${pdEsc(s.fase)}</div>
                                    </td>
                                    <td class="col-center">${pdEsc(s.jk || '-')}</td>
                                    <td>
                                        ${s.pctHadir !== null ? `
                                            <strong>${s.pctHadir}%</strong>
                                            <div class="siswa-cell-sub">H:${s.att.H} S:${s.att.S} I:${s.att.I} <span style="${s.att.A > 0 ? 'color:#dc2626; font-weight:700;' : ''}">A:${s.att.A}</span></div>
                                        ` : `<span class="ks-pf-empty-txt">Belum ada presensi</span>`}
                                    </td>
                                    <td class="col-center">
                                        ${s.avg !== null ? `
                                            <strong style="${s.tuntas ? 'color:#059669;' : 'color:#dc2626;'}">${pdFormatDec(s.avg)}</strong>
                                            <div class="siswa-cell-sub">${s.jumlahSesi} sesi</div>
                                        ` : `<span class="ks-pf-empty-txt">—</span>`}
                                    </td>
                                    <td class="col-center">${pdBuildRankBadgeHTML(s.rank, s.totalRankedInClass)}</td>
                                    <td class="col-center">${pdBuildTrenBadgeHTML(s)}</td>
                                    <td class="col-center no-print">
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="ksPdBukaProfil360('${pdEsc(s.classId)}', '${pdEsc(s.id)}')">
                                            🔍 Profil 360°
                                        </button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </section>
    `;
}

// =========================================================
// 5. SUB-TAB 2: PERINGKAT KELAS, TOP 3, MOST IMPROVED & GRAFIK
// =========================================================
function ksPdBuildTabPeringkatHTML(ctx, pack) {
    const st = window._ksPdState;
    const activeClsId = st.rankClassId || 'all';

    // Grafik Perbandingan Rata-rata Nilai Antar-Rombel
    const validClassAvg = pack.classSummaries.filter(c => c.avgNilai !== null);
    const classCompareChartHTML = validClassAvg.length === 0 ? `
        <div class="ks-pf-empty-box">Belum ada rombel yang memiliki data nilai untuk dibandingkan.</div>
    ` : `
        <div class="ks-pd-compare-chart">
            ${pack.classSummaries.map(c => {
                const val = c.avgNilai !== null ? c.avgNilai : 0;
                const hPct = c.avgNilai !== null ? Math.max(10, Math.min(100, Math.round(val))) : 4;
                const col = c.avgNilai === null ? '#cbd5e1' : (val >= pack.kktp ? '#059669' : '#f59e0b');
                return `
                    <div class="ks-pd-cmp-col" onclick="ksPdSetFilter('rankClassId', '${pdEsc(c.classId)}')" title="Klik untuk melihat peringkat ${pdEsc(c.namaKelas)}">
                        <span class="ks-pd-cmp-val">${c.avgNilai !== null ? pdFormatDec(val) : '—'}</span>
                        <div class="ks-pd-cmp-bar-wrap">
                            <div class="ks-pd-cmp-bar" style="height:${hPct}%; background:${col};"></div>
                        </div>
                        <strong>${pdEsc(c.namaKelas)}</strong>
                        <small>${c.pctTuntas !== null ? c.pctTuntas + '% tuntas' : 'Belum nilai'}</small>
                    </div>
                `;
            }).join('')}
        </div>
    `;

    // Saring siswa untuk papan ranking
    const pool = activeClsId === 'all'
        ? pack.students
        : pack.students.filter(s => s.classId === activeClsId);

    const rankedList = pool
        .filter(s => s.avg !== null)
        .sort((a, b) => {
            if (activeClsId !== 'all') return (a.rank || 999) - (b.rank || 999);
            return (b.avg - a.avg) || a.nama.localeCompare(b.nama);
        });

    // Siswa Paling Berkembang (Most Improved: minimal 2 sesi & kenaikan > 0)
    const mostImproved = pool
        .filter(s => s.jumlahSesi >= 2 && s.trenDelta > 0)
        .sort((a, b) => b.trenDelta - a.trenDelta)
        .slice(0, 5);

    const top3Cards = rankedList.slice(0, 3);
    const activeClassObj = pack.classSummaries.find(c => c.classId === activeClsId);

    return `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📊 Perbandingan Rata-rata Nilai Antar-Rombel</h3>
                        <span class="ks-pf-lock-badge is-locked">KKTP ≥ ${pack.kktp}</span>
                    </div>
                    <p>Klik batang grafik atau pilih rombel di bawah untuk melihat papan peringkat spesifik kelas tersebut.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                    <select class="form-control" style="width:auto; min-width:190px;" onchange="ksPdSetFilter('rankClassId', this.value)">
                        <option value="all" ${activeClsId === 'all' ? 'selected' : ''}>Semua Rombel (Sekolah)</option>
                        ${pack.classSummaries.map(c => `
                            <option value="${pdEsc(c.classId)}" ${activeClsId === c.classId ? 'selected' : ''}>${pdEsc(c.namaKelas)} (${c.rankedCount} dinilai)</option>
                        `).join('')}
                    </select>
                    <button type="button" class="ks-btn-primary" onclick="ksPdCetakDaftar()">
                        🖨️ Cetak Rekap Peringkat
                    </button>
                </div>
            </div>
            ${classCompareChartHTML}
        </section>

        <div class="ks-pd-highlight-grid no-print">
            <!-- Top 3 Akademik -->
            <section class="ks-pf-card">
                <div class="ks-pf-title-row" style="margin-bottom:12px;">
                    <h3>🏆 Top 3 Capaian Akademik ${activeClassObj ? '— ' + pdEsc(activeClassObj.namaKelas) : '(Lintas Kelas)'}</h3>
                </div>
                ${top3Cards.length === 0 ? `
                    <div class="ks-pf-empty-box">Belum ada data nilai untuk menentukan Top 3.</div>
                ` : `
                    <div class="ks-pd-top3-list">
                        ${top3Cards.map((s, i) => `
                            <div class="ks-pd-top3-item rank-card-${i + 1}" onclick="ksPdBukaProfil360('${pdEsc(s.classId)}', '${pdEsc(s.id)}')">
                                <div class="ks-pd-medal">${i === 0 ? '🥇' : (i === 1 ? '🥈' : '🥉')}</div>
                                <div style="flex:1; min-width:0;">
                                    <strong>${pdEsc(s.nama)}</strong>
                                    <div class="siswa-cell-sub">${pdEsc(s.namaKelas)} • ${s.jumlahSesi} sesi dinilai</div>
                                </div>
                                <div style="text-align:right;">
                                    <strong style="font-size:1.1rem; color:#059669;">${pdFormatDec(s.avg)}</strong>
                                    <div class="siswa-cell-sub">Rank #${s.rank} kelas</div>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                `}
            </section>

            <!-- Most Improved (Paling Berkembang) -->
            <section class="ks-pf-card">
                <div class="ks-pf-title-row" style="margin-bottom:12px;">
                    <h3>🚀 Siswa Paling Berkembang (Most Improved)</h3>
                </div>
                ${mostImproved.length === 0 ? `
                    <div class="ks-pf-empty-box">Diperlukan minimal 2 sesi penilaian untuk mendeteksi lonjakan kenaikan nilai siswa.</div>
                ` : `
                    <div class="ks-pd-improved-list">
                        ${mostImproved.map(s => `
                            <div class="ks-pd-imp-row" onclick="ksPdBukaProfil360('${pdEsc(s.classId)}', '${pdEsc(s.id)}')">
                                <div>
                                    <strong>${pdEsc(s.nama)}</strong> <span class="siswa-cell-sub">(${pdEsc(s.namaKelas)})</span>
                                    <div class="siswa-cell-sub">Paruh awal ${pdFormatDec(s.avgAwal)} → Paruh akhir ${pdFormatDec(s.avgAkhir)}</div>
                                </div>
                                <span class="ks-pkg-tren tren-naik">📈 +${pdFormatDec(s.trenDelta)} poin</span>
                            </div>
                        `).join('')}
                    </div>
                `}
            </section>
        </div>

        <div class="ks-pf-print-head">
            <h1>REKAPITULASI PERINGKAT & CAPAIAN AKADEMIK PESERTA DIDIK</h1>
            <h2>${pdEsc(ctx.school.nama)} ${activeClassObj ? '— ' + pdEsc(activeClassObj.namaKelas) : '(Seluruh Rombel)'}</h2>
            <p>Standar Ketuntasan KKTP ≥ ${pack.kktp} • Dicetak pada ${pdEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <section class="ks-pf-card" style="margin-top:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📋 Papan Peringkat Lengkap ${activeClassObj ? '— ' + pdEsc(activeClassObj.namaKelas) : '(Seluruh Rombel)'}</h3>
                        <span class="ks-pf-lock-badge is-locked">${rankedList.length} Siswa Dinilai</span>
                    </div>
                    <p>Klik tombol <strong>📈 Lihat Grafik</strong> pada baris siswa untuk membuka grafik perkembangan nilai per sesi & per mapel.</p>
                </div>
            </div>

            ${rankedList.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:24px;">Belum ada nilai siswa yang tercatat pada pilihan kelas ini.</div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:95px;" class="col-center">Rank Kelas</th>
                                <th style="min-width:205px;">Nama Peserta Didik</th>
                                <th style="width:105px;">Rombel</th>
                                <th style="width:75px;" class="col-center">Sesi</th>
                                <th style="width:95px;" class="col-center">Rata-rata</th>
                                <th style="width:110px;" class="col-center">Status KKTP</th>
                                <th style="width:130px;" class="col-center">Perkembangan</th>
                                <th style="width:135px;" class="col-center no-print">Grafik & Detail</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rankedList.map(s => `
                                <tr>
                                    <td class="col-center">${pdBuildRankBadgeHTML(s.rank, s.totalRankedInClass)}</td>
                                    <td>
                                        <strong>${pdEsc(s.nama)}</strong>
                                        <div class="siswa-cell-sub">${s.nisn ? 'NISN: ' + pdEsc(s.nisn) : ''}</div>
                                    </td>
                                    <td><strong>${pdEsc(s.namaKelas)}</strong></td>
                                    <td class="col-center">${s.jumlahSesi}</td>
                                    <td class="col-center"><strong style="font-size:0.95rem;">${pdFormatDec(s.avg)}</strong></td>
                                    <td class="col-center">
                                        ${s.tuntas
                                            ? `<span class="ks-active-pill">✓ Tuntas</span>`
                                            : `<span class="ks-gtk-off-pill">Belum Tuntas</span>`}
                                    </td>
                                    <td class="col-center">
                                        ${pdBuildTrenBadgeHTML(s)}
                                        ${s.jumlahSesi >= 2 ? `<div class="siswa-cell-sub">${pdFormatDec(s.avgAwal)} → ${pdFormatDec(s.avgAkhir)}</div>` : ''}
                                    </td>
                                    <td class="col-center no-print">
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="ksPdBukaProfil360('${pdEsc(s.classId)}', '${pdEsc(s.id)}')">
                                            📈 Lihat Grafik
                                        </button>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </section>
    `;
}

// =========================================================
// 6. GRAFIK GARIS SVG PERKEMBANGAN NILAI SISWA (DENGAN KKTP)
// =========================================================
function pdBuildStudentTrendSvgHTML(points, kktp) {
    if (!Array.isArray(points) || points.length === 0) {
        return `<div class="ks-pf-empty-box">Belum ada data nilai pada pilihan mata pelajaran ini untuk digambarkan ke grafik.</div>`;
    }

    const W = 620, H = 225;
    const padL = 40, padR = 24, padT = 22, padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const n = points.length;

    const getX = (i) => (n === 1 ? padL + plotW / 2 : padL + (i / (n - 1)) * plotW);
    const getY = (score) => padT + plotH - (Math.max(0, Math.min(100, score)) / 100) * plotH;

    const kktpY = getY(kktp);
    const coords = points.map((p, i) => ({
        x: Math.round(getX(i) * 10) / 10,
        y: Math.round(getY(p.score) * 10) / 10,
        p
    }));

    const linePts = coords.map(c => `${c.x},${c.y}`).join(' ');
    const areaPts = n >= 2
        ? `${coords[0].x},${padT + plotH} ${linePts} ${coords[n - 1].x},${padT + plotH}`
        : '';

    const gridLines = [0, 25, 50, 75, 100].map(val => {
        const y = getY(val);
        return `
            <line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#e2e8f0" stroke-width="1" />
            <text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-size="10" fill="#64748b">${val}</text>
        `;
    }).join('');

    const dotsHTML = coords.map((c, i) => {
        const fillCol = c.p.score >= kktp ? '#059669' : '#dc2626';
        const shortLbl = `S${i + 1}`;
        const tooltip = `${c.p.judul} (${c.p.mapel}) • ${c.p.tanggal !== '1970-01-01' ? c.p.tanggal : ''} • Nilai: ${pdFormatDec(c.p.score)}`;
        return `
            <g>
                <title>${pdEsc(tooltip)}</title>
                <circle cx="${c.x}" cy="${c.y}" r="5.5" fill="${fillCol}" stroke="#ffffff" stroke-width="2" />
                <text x="${c.x}" y="${Math.max(12, c.y - 10)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="#0f172a">${pdFormatDec(c.p.score)}</text>
                <text x="${c.x}" y="${padT + plotH + 17}" text-anchor="middle" font-size="10" font-weight="600" fill="#475569">${shortLbl}</text>
            </g>
        `;
    }).join('');

    return `
        <div class="ks-pd-svg-wrap">
            <svg viewBox="0 0 ${W} ${H}" class="ks-pd-svg" role="img" aria-label="Grafik Perkembangan Nilai Siswa">
                <defs>
                    <linearGradient id="ksPdAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stop-color="#10b981" stop-opacity="0.28" />
                        <stop offset="100%" stop-color="#10b981" stop-opacity="0.02" />
                    </linearGradient>
                </defs>

                ${gridLines}

                <!-- Garis Batas KKTP -->
                <line x1="${padL}" y1="${kktpY}" x2="${W - padR}" y2="${kktpY}"
                    stroke="#f59e0b" stroke-width="1.6" stroke-dasharray="5,4" />
                <text x="${W - padR}" y="${kktpY - 5}" text-anchor="end" font-size="10" font-weight="700" fill="#b45309">
                    KKTP (${kktp})
                </text>

                ${areaPts ? `<polygon points="${areaPts}" fill="url(#ksPdAreaGrad)" />` : ''}
                ${n >= 2 ? `<polyline points="${linePts}" fill="none" stroke="#059669" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round" />` : ''}

                ${dotsHTML}
            </svg>
            <div class="ks-pd-svg-legend">
                <span><i style="background:#059669;"></i> Tuntas (≥ ${kktp})</span>
                <span><i style="background:#dc2626;"></i> Belum Tuntas (&lt; ${kktp})</span>
                <span><i style="background:#f59e0b;"></i> Garis Putus-putus = Batas KKTP</span>
                <span>Arahkan kursor pada titik untuk judul materi</span>
            </div>
        </div>
    `;
}

// =========================================================
// 7. MODAL PROFIL 360° SISWA & CETAK 1 HALAMAN INDIVIDU
// =========================================================
function ksPdBuildProfil360InnerHTML(s, ctx, kktp, mapelFilter = 'all') {
    const mapelList = Array.from(new Set(s.history.map(h => h.mapel))).sort();
    const filteredPoints = mapelFilter === 'all'
        ? s.history
        : s.history.filter(h => h.mapel === mapelFilter);

    // Hitung tren spesifik untuk filter grafik yang sedang dipilih
    let chartSummaryTxt = 'Belum ada data penilaian.';
    if (filteredPoints.length === 1) {
        chartSummaryTxt = `Baru 1 sesi penilaian tercatat dengan skor ${pdFormatDec(filteredPoints[0].score)}.`;
    } else if (filteredPoints.length >= 2) {
        const mid = Math.floor(filteredPoints.length / 2);
        const a1 = pdRound1(filteredPoints.slice(0, mid).reduce((x, y) => x + y.score, 0) / mid);
        const a2 = pdRound1(filteredPoints.slice(mid).reduce((x, y) => x + y.score, 0) / (filteredPoints.length - mid));
        const d = pdRound1(a2 - a1);
        const arah = d >= 2 ? `meningkat +${pdFormatDec(d)} poin` : (d <= -2 ? `menurun ${pdFormatDec(Math.abs(d))} poin` : 'cenderung stabil');
        chartSummaryTxt = `Rata-rata paruh awal ${pdFormatDec(a1)} → paruh akhir ${pdFormatDec(a2)} (${arah}).`;
    }

    return `
        <div class="ks-pd-p360-kpi">
            <div class="ks-pd-p360-box">
                <label>Peringkat di Kelas</label>
                <strong>${s.rank ? `#${s.rank}` : '—'}</strong>
                <small>${s.rank ? `dari ${s.totalRankedInClass} siswa dinilai` : 'Belum ada peringkat'}</small>
            </div>
            <div class="ks-pd-p360-box">
                <label>Rata-rata Nilai</label>
                <strong style="${s.tuntas === true ? 'color:#059669;' : (s.tuntas === false ? 'color:#dc2626;' : '')}">${s.avg !== null ? pdFormatDec(s.avg) : '—'}</strong>
                <small>${s.tuntas === true ? `✓ Tuntas KKTP (≥${kktp})` : (s.tuntas === false ? `Di bawah KKTP (${kktp})` : 'Belum ada nilai')}</small>
            </div>
            <div class="ks-pd-p360-box">
                <label>Kehadiran</label>
                <strong>${s.pctHadir !== null ? s.pctHadir + '%' : '—'}</strong>
                <small>H:${s.att.H} • S:${s.att.S} • I:${s.att.I} • A:${s.att.A}</small>
            </div>
            <div class="ks-pd-p360-box">
                <label>Tren Perkembangan</label>
                <div>${pdBuildTrenBadgeHTML(s)}</div>
                <small>${s.jumlahSesi >= 2 ? `${pdFormatDec(s.avgAwal)} → ${pdFormatDec(s.avgAkhir)}` : `${s.jumlahSesi} sesi nilai`}</small>
            </div>
        </div>

        ${s.isBerisiko ? `
            <div class="ks-att-cross-alert" style="margin-bottom:12px;">
                ⚠️ <strong>Sinyal Perlu Perhatian:</strong> ${pdEsc(s.risiko.join(' • '))}
            </div>
        ` : ''}

        <!-- Grafik Garis SVG Perkembangan Nilai -->
        <div class="ks-pf-subbox" style="margin-bottom:12px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
                <div>
                    <div class="ks-pf-subbox-title" style="margin:0;">📈 Grafik Perkembangan Nilai Siswa</div>
                    <small style="color:#475569;">${pdEsc(chartSummaryTxt)}</small>
                </div>
                ${mapelList.length > 0 ? `
                    <select class="form-control no-print" style="width:auto; min-width:190px; padding:5px 10px; font-size:0.8rem;"
                        onchange="ksPdUbahFilterMapelProfil360(this.value)">
                        <option value="all" ${mapelFilter === 'all' ? 'selected' : ''}>Semua Mata Pelajaran (${s.history.length} sesi)</option>
                        ${mapelList.map(m => `<option value="${pdEsc(m)}" ${mapelFilter === m ? 'selected' : ''}>${pdEsc(m)}</option>`).join('')}
                    </select>
                ` : ''}
            </div>
            ${pdBuildStudentTrendSvgHTML(filteredPoints, kktp)}
        </div>

        <!-- Rincian Nilai per Mata Pelajaran -->
        <div class="ks-pf-subbox" style="margin-bottom:12px;">
            <div class="ks-pf-subbox-title">📚 Rincian Capaian per Mata Pelajaran (${s.perMapel.length} Mapel)</div>
            ${s.perMapel.length === 0 ? `
                <p style="margin:0; font-size:0.82rem; color:#64748b;">Belum ada nilai per mata pelajaran yang tercatat.</p>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>Mata Pelajaran</th>
                                <th class="col-center" style="width:65px;">Sesi</th>
                                <th class="col-center" style="width:85px;">Terendah</th>
                                <th class="col-center" style="width:85px;">Tertinggi</th>
                                <th class="col-center" style="width:85px;">Rata-rata</th>
                                <th class="col-center" style="width:105px;">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${s.perMapel.map(m => `
                                <tr>
                                    <td><strong>${pdEsc(m.mapel)}</strong></td>
                                    <td class="col-center">${m.sesi}</td>
                                    <td class="col-center">${pdFormatDec(m.min)}</td>
                                    <td class="col-center">${pdFormatDec(m.max)}</td>
                                    <td class="col-center"><strong>${pdFormatDec(m.avg)}</strong></td>
                                    <td class="col-center">
                                        ${m.tuntas
                                            ? `<span class="ks-active-pill">✓ Tuntas</span>`
                                            : `<span class="ks-gtk-off-pill">Belum</span>`}
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </div>

        <!-- Informasi Tambahan & Ekskul -->
        <div class="ks-pf-subbox" style="margin-bottom:0;">
            <div class="ks-pf-subbox-title">🪪 Biodata Ringkas & Ekstrakurikuler</div>
            <div class="ks-pf-dl-grid ks-pf-dl-3">
                <div class="ks-pf-field">
                    <label>NISN & Jenis Kelamin</label>
                    <div class="ks-pf-val">${pdEsc(s.nisn || '-')} • ${s.jk === 'P' ? 'Perempuan' : (s.jk === 'L' ? 'Laki-laki' : '-')}</div>
                </div>
                <div class="ks-pf-field">
                    <label>Rombel & Wali Kelas</label>
                    <div class="ks-pf-val">${pdEsc(s.namaKelas)} (${pdEsc(s.namaWali)})</div>
                </div>
                <div class="ks-pf-field">
                    <label>Orang Tua / Wali</label>
                    <div class="ks-pf-val">${pdEsc(s.namaOrtu || '-')}${s.noHpOrtu ? ' • ' + pdEsc(s.noHpOrtu) : ''}</div>
                </div>
                <div class="ks-pf-field ks-pf-field-full">
                    <label>Ekstrakurikuler Diikuti</label>
                    <div class="ks-pf-val">${s.ekskulDiikuti.length > 0 ? pdEsc(s.ekskulDiikuti.join(', ')) : '<span class="ks-pf-empty-txt">Belum terdata mengikuti ekstrakurikuler</span>'}</div>
                </div>
            </div>
        </div>
    `;
}

function ksPdBukaProfil360(classId, siswaId) {
    if (!window._ksPdLastCtx) return;
    const { ctx } = window._ksPdLastCtx;
    const pack = ksPdCollectAllData(ctx);
    const s = pack.students.find(x => x.classId === classId && x.id === siswaId);
    if (!s) return;

    window._ksPdState.modalTarget = { classId, siswaId };
    window._ksPdState.modalMapelFilter = 'all';
    ksPdRenderModalProfil360(s, ctx, pack.kktp, 'all');
}
window.ksPdBukaProfil360 = ksPdBukaProfil360;

function ksPdRenderModalProfil360(s, ctx, kktp, mapelFilter) {
    const root = document.getElementById('ks-pd-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksPdTutupProfil360()">
            <div class="modal-box adm-modal-compact" style="max-width: 760px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">
                            PROFIL 360° PESERTA DIDIK
                        </span>
                        <h3>${pdEsc(s.nama)}</h3>
                        <p>${pdEsc(s.namaKelas)} (${pdEsc(s.fase)}) • NISN: <strong>${pdEsc(s.nisn || '-')}</strong> • Wali Kelas: ${pdEsc(s.namaWali)}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksPdTutupProfil360()">✕</button>
                </div>

                <div class="adm-modal-scroll" style="padding: 4px 2px;">
                    ${ksPdBuildProfil360InnerHTML(s, ctx, kktp, mapelFilter)}
                </div>

                <div class="modal-actions adm-modal-footer-sticky">
                    <button type="button" class="btn btn-secondary" onclick="ksPdTutupProfil360()">Tutup</button>
                    <button type="button" class="btn btn-primary" onclick="ksPdCetakProfilTunggal()">
                        🖨️ Cetak Profil Siswa
                    </button>
                </div>
            </div>
        </div>
    `;
}

function ksPdUbahFilterMapelProfil360(mapelVal) {
    if (!window._ksPdLastCtx || !window._ksPdState.modalTarget) return;
    const { ctx } = window._ksPdLastCtx;
    const { classId, siswaId } = window._ksPdState.modalTarget;
    const pack = ksPdCollectAllData(ctx);
    const s = pack.students.find(x => x.classId === classId && x.id === siswaId);
    if (!s) return;

    window._ksPdState.modalMapelFilter = mapelVal || 'all';
    ksPdRenderModalProfil360(s, ctx, pack.kktp, window._ksPdState.modalMapelFilter);
}

function ksPdTutupProfil360() {
    window._ksPdState.modalTarget = null;
    const root = document.getElementById('ks-pd-modal-root');
    if (root) root.innerHTML = '';
}

function ksPdCetakDaftar() {
    document.body.classList.remove('ks-pd-printing-single');
    window.print();
}

function ksPdCetakProfilTunggal() {
    if (!window._ksPdLastCtx || !window._ksPdState.modalTarget) return;
    const { sess, ctx } = window._ksPdLastCtx;
    const { classId, siswaId } = window._ksPdState.modalTarget;
    const pack = ksPdCollectAllData(ctx);
    const s = pack.students.find(x => x.classId === classId && x.id === siswaId);
    if (!s) return;

    const printBox = document.getElementById('ks-pd-single-print-root');
    if (!printBox) return;

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    printBox.innerHTML = `
        <div class="ks-pf-print-head" style="display:block;">
            <h1>PROFIL CAPAIAN & PERKEMBANGAN PESERTA DIDIK</h1>
            <h2>${pdEsc(ctx.school.nama)} (NPSN: ${pdEsc(ctx.school.npsn)})</h2>
            <p>Nama: <strong>${pdEsc(s.nama)}</strong> • NISN: ${pdEsc(s.nisn || '-')} • ${pdEsc(s.namaKelas)} • Dicetak ${pdEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>
        ${ksPdBuildProfil360InnerHTML(s, ctx, pack.kktp, window._ksPdState.modalMapelFilter)}
        <div class="ks-pkg-print-sign">
            <div>
                <p>Mengetahui,<br>Kepala ${pdEsc(ctx.school.nama)}</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${pdEsc(syncedKepsek.nama)}</strong>
            </div>
        </div>
    `;

    document.body.classList.add('ks-pd-printing-single');
    const cleanup = () => {
        document.body.classList.remove('ks-pd-printing-single');
        window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1200);
}

// =========================================================
// 8. NAVIGASI SUB-TAB, FILTER & REGISTRASI ROUTER KEPSEK
// =========================================================
function ksPdSwitchTab(tabId) {
    window._ksPdState.activeTab = tabId;
    ksPdRefreshUI();
}

function ksPdSetFilter(key, val) {
    window._ksPdState[key] = val;
    ksPdRefreshUI();
    if (key === 'search') {
        const inp = document.querySelector('.ks-pd-search-in');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksPdRefreshUI() {
    const root = document.getElementById('ks-pd-root');
    if (!root || !window._ksPdLastCtx) return;
    const { sess, ctx } = window._ksPdLastCtx;
    root.innerHTML = ksPdBuildFullHTML(sess, ctx);
}
window.ksPdRefreshUI = ksPdRefreshUI;

window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};
window.KEPSEK_PAGE_RENDERERS['/kepsek/manajemen-peserta-didik'] = function (sess, ctx) {
    window._ksPdLastCtx = { sess, ctx };
    window._ksPdState.modalTarget = null;
    return `<div id="ks-pd-root">${ksPdBuildFullHTML(sess, ctx)}</div>`;
};