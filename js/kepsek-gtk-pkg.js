/* =========================================================
   TAHAP 40: PENILAIAN KINERJA GURU (PKG) BERBASIS NILAI SISWA
   - PEMINDAI OTOMATIS NILAI SISWA (GURU KELAS & GURU MAPEL)
   - KETUNTASAN KKTP, DETEKTOR TREN NAIK/TURUN & SISWA PERLU PERHATIAN
   - CATATAN PEMBINAAN KEPSEK (SIMPAN & KUNCI) + CETAK LAPORAN PKG
   ========================================================= */

const KS_GTK_PKG_DB_KEY = 'kepsek_gtk_pkg_v1';

window._ksGtkPkgState = {
    editConfig: false,
    filterPredikat: 'all',
    filterTren: 'all',
    search: ''
};

// =========================================================
// 1. HELPER ESCAPE, FORMAT ANGKA & PENYIMPANAN PER SEKOLAH
// =========================================================
function pkgEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function pkgRound1(num) {
    const n = Number(num);
    if (!isFinite(n)) return 0;
    return Math.round(n * 10) / 10;
}

function pkgFormatDec(num) {
    return String(pkgRound1(num)).replace('.', ',');
}

function pkgFormatWaktu(isoStr) {
    if (!isoStr) return '';
    try {
        return new Date(isoStr).toLocaleString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch (e) {
        return String(isoStr).slice(0, 16);
    }
}

function pkgReadAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(KS_GTK_PKG_DB_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + KS_GTK_PKG_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function pkgWriteAll(mapObj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(KS_GTK_PKG_DB_KEY, mapObj);
        } else {
            localStorage.setItem('edusmart_' + KS_GTK_PKG_DB_KEY, JSON.stringify(mapObj));
        }
    } catch (e) {
        console.error('[Tahap 40 - Simpan PKG]', e);
    }
}

function pkgGetSchoolStore(schoolId) {
    const all = pkgReadAll();
    const cur = (schoolId && all[schoolId]) ? all[schoolId] : {};
    return {
        config: {
            kktp: 75,
            ambangTren: 2,
            targetSesi: 4,
            periode: 'Semester Ganjil 2026/2027',
            configured: false,
            updatedAt: '',
            ...(cur.config || {})
        },
        evaluations: (cur.evaluations && typeof cur.evaluations === 'object') ? cur.evaluations : {}
        // evaluations[gtkId] = { apresiasi, pembinaan, rtl, skorObservasi, updatedAt }
    };
}

function pkgSaveSchoolStore(schoolId, store) {
    if (!schoolId) return;
    const all = pkgReadAll();
    all[schoolId] = store;
    pkgWriteAll(all);
}

// =========================================================
// 2. EKSTRAKTOR NILAI SISWA MULTI-FORMAT (2.3 & 5. ASESMEN)
// =========================================================
function pkgCocokMapel(namaMapelData, targetMapelGuru) {
    if (!namaMapelData || !targetMapelGuru) return false;
    if (typeof samaMapelBaku === 'function') {
        return samaMapelBaku(namaMapelData, targetMapelGuru);
    }
    const a = String(namaMapelData).toLowerCase().trim();
    const b = String(targetMapelGuru).toLowerCase().trim();
    return a === b || a.includes(b) || b.includes(a);
}

function pkgExtractScoresFromSession(sesi) {
    // Menghasilkan array [{ siswaId, score }] dari berbagai struktur objek sesi penilaian
    const out = [];
    if (!sesi || typeof sesi !== 'object') return out;

    const pushIfValid = (swId, rawVal) => {
        if (!swId) return;
        let num = null;
        if (typeof rawVal === 'number') {
            num = rawVal;
        } else if (typeof rawVal === 'string' && rawVal.trim() !== '') {
            num = Number(rawVal.replace(',', '.'));
        } else if (rawVal && typeof rawVal === 'object') {
            const kandidat = rawVal.nilai ?? rawVal.skor ?? rawVal.score ?? rawVal.nilaiAkhir ?? rawVal.total;
            if (kandidat !== undefined && kandidat !== null && String(kandidat).trim() !== '') {
                num = Number(String(kandidat).replace(',', '.'));
            }
        }
        if (num !== null && isFinite(num) && num >= 0 && num <= 100) {
            out.push({ siswaId: String(swId), score: num });
        }
    };

    // Format 1: objek map sesi.nilai / sesi.scores / sesi.dataNilai = { [siswaId]: 85 }
    const mapSource = sesi.nilai || sesi.scores || sesi.dataNilai || sesi.nilaiSiswa || null;
    if (mapSource && !Array.isArray(mapSource) && typeof mapSource === 'object') {
        Object.entries(mapSource).forEach(([swId, val]) => pushIfValid(swId, val));
        return out;
    }

    // Format 2: array daftar nilai = [{ siswaId, nilai }]
    const arrSource = Array.isArray(mapSource)
        ? mapSource
        : (Array.isArray(sesi.daftarNilai) ? sesi.daftarNilai : (Array.isArray(sesi.hasil) ? sesi.hasil : null));

    if (arrSource) {
        arrSource.forEach(row => {
            if (!row || typeof row !== 'object') return;
            const swId = row.siswaId || row.studentId || row.idSiswa || row.id || '';
            pushIfValid(swId, row);
        });
    }

    return out;
}

function pkgCollectSessionsForClass(clsObj) {
    const sessions = [];
    const paketSudahAda = new Set();

    // 1. Sesi dari 2.3 Penilaian Akademik
    const rawNilai = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
        ? EduDB.getForClass(clsObj.id, 'penilaian_akademik', [])
        : [];

    if (Array.isArray(rawNilai)) {
        rawNilai.forEach((p, idx) => {
            if (!p || typeof p !== 'object') return;
            const scores = pkgExtractScoresFromSession(p);
            if (scores.length === 0) return;

            if (p.paketId) paketSudahAda.add(String(p.paketId));
            const tanggal = String(p.tanggal || p.tgl || p.date || p.createdAt || '').slice(0, 10) || '1970-01-01';
            sessions.push({
                id: String(p.id || `pa_${clsObj.id}_${idx}`),
                classId: clsObj.id,
                namaKelas: clsObj.namaKelas,
                mapel: String(p.mapel || p.mataPelajaran || 'Umum').trim(),
                judul: String(p.judul || p.materi || p.topik || p.namaSesi || p.jenis || `Sesi ${idx + 1}`).trim(),
                tanggal,
                sortKey: `${tanggal}_${String(idx).padStart(4, '0')}`,
                sumber: 'penilaian',
                scores
            });
        });
    }

    // 2. Sesi tambahan dari 5. Asesmen Online (jika belum tersinkron ke penilaian_akademik)
    const rawPaket = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
        ? EduDB.getForClass(clsObj.id, 'asesmen_paket', [])
        : [];
    const rawJawab = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
        ? EduDB.getForClass(clsObj.id, 'asesmen_jawaban', [])
        : [];

    if (Array.isArray(rawJawab) && rawJawab.length > 0) {
        const paketMap = new Map();
        if (Array.isArray(rawPaket)) {
            rawPaket.forEach(pk => { if (pk && pk.id) paketMap.set(String(pk.id), pk); });
        }

        const grupJawaban = new Map();
        rawJawab.forEach(jw => {
            if (!jw || !jw.paketId) return;
            const pid = String(jw.paketId);
            if (paketSudahAda.has(pid)) return;
            const skor = Number(jw.nilai ?? jw.skor ?? jw.score ?? jw.nilaiAkhir);
            if (!isFinite(skor) || skor < 0 || skor > 100) return;
            const swId = String(jw.siswaId || jw.studentId || jw.idSiswa || '');
            if (!swId) return;

            if (!grupJawaban.has(pid)) grupJawaban.set(pid, []);
            grupJawaban.get(pid).push({ siswaId: swId, score: skor });
        });

        let aIdx = 0;
        grupJawaban.forEach((scores, pid) => {
            const pk = paketMap.get(pid) || {};
            const tanggal = String(pk.tanggal || pk.tgl || pk.createdAt || '').slice(0, 10) || '1970-01-01';
            sessions.push({
                id: `asm_${pid}`,
                classId: clsObj.id,
                namaKelas: clsObj.namaKelas,
                mapel: String(pk.mapel || pk.mataPelajaran || 'Asesmen Online').trim(),
                judul: String(pk.judul || pk.nama || 'Asesmen Online').trim(),
                tanggal,
                sortKey: `${tanggal}_9${String(aIdx++).padStart(3, '0')}`,
                sumber: 'asesmen',
                scores
            });
        });
    }

    sessions.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
    return {
        sessions,
        jumlahPaketAsesmen: Array.isArray(rawPaket) ? rawPaket.length : 0
    };
}

// =========================================================
// 3. MESIN ANALITIK PKG PER GURU (KKTP, TREN, SKOR & PERHATIAN)
// =========================================================
function pkgAnalyzeSingleGuru(item, ctx, pkgStore, attCtx) {
    const cfg = pkgStore.config;
    const kktp = Number(cfg.kktp) || 75;
    const ambangTren = Number(cfg.ambangTren) || 2;
    const targetSesi = Math.max(1, Number(cfg.targetSesi) || 4);
    const evalNote = pkgStore.evaluations[item.id] || null;

    const allClasses = Array.isArray(ctx.classes) ? ctx.classes : [];
    const targetClasses = item.kategori === 'guru_mapel'
        ? allClasses
        : allClasses.filter(c => c.id === item.classId);

    // Peta siswa target (unik per classId__siswaId)
    const studentMap = new Map();
    const sessions = [];
    let totalPaketAsesmen = 0;
    let totalHariPresensiSiswa = 0;

    targetClasses.forEach(cls => {
        const swList = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
            ? EduDB.getForClass(cls.id, 'siswa', [])
            : [];
        if (Array.isArray(swList)) {
            swList.forEach(sw => {
                if (!sw || !sw.id) return;
                const key = `${cls.id}__${sw.id}`;
                studentMap.set(key, {
                    key,
                    id: String(sw.id),
                    nama: sw.nama || 'Siswa',
                    namaKelas: cls.namaKelas,
                    scores: [] // [{ tanggal, judul, mapel, score }]
                });
            });
        }

        const clsPack = pkgCollectSessionsForClass(cls);
        if (item.kategori === 'guru_mapel') {
            clsPack.sessions.forEach(s => {
                if (pkgCocokMapel(s.mapel, item.mapelDiampu)) {
                    sessions.push(s);
                }
            });
            const rawPaket = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
                ? EduDB.getForClass(cls.id, 'asesmen_paket', [])
                : [];
            if (Array.isArray(rawPaket)) {
                totalPaketAsesmen += rawPaket.filter(pk => pk && pkgCocokMapel(pk.mapel, item.mapelDiampu)).length;
            }
        } else {
            clsPack.sessions.forEach(s => sessions.push(s));
            totalPaketAsesmen += clsPack.jumlahPaketAsesmen;

            const rawPres = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
                ? EduDB.getForClass(cls.id, 'presensi', [])
                : [];
            if (Array.isArray(rawPres)) totalHariPresensiSiswa += rawPres.length;
            else if (rawPres && typeof rawPres === 'object') totalHariPresensiSiswa += Object.keys(rawPres).length;
        }
    });

    sessions.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

    // Hitung statistik per sesi, per siswa, dan per kelompok (mapel / kelas)
    const sessionSummaries = [];
    const breakdownMap = new Map(); // Guru Kelas -> per mapel; Guru Mapel -> per kelas

    sessions.forEach(s => {
        let sum = 0, tuntas = 0;
        s.scores.forEach(sc => {
            sum += sc.score;
            if (sc.score >= kktp) tuntas++;

            const swKey = `${s.classId}__${sc.siswaId}`;
            if (!studentMap.has(swKey)) {
                studentMap.set(swKey, {
                    key: swKey,
                    id: sc.siswaId,
                    nama: `Siswa (${sc.siswaId})`,
                    namaKelas: s.namaKelas,
                    scores: []
                });
            }
            studentMap.get(swKey).scores.push({
                tanggal: s.tanggal,
                judul: s.judul,
                mapel: s.mapel,
                score: sc.score
            });
        });

        const avg = s.scores.length > 0 ? sum / s.scores.length : 0;
        const pctTuntas = s.scores.length > 0 ? Math.round((tuntas / s.scores.length) * 100) : 0;

        sessionSummaries.push({
            id: s.id,
            judul: s.judul,
            mapel: s.mapel,
            namaKelas: s.namaKelas,
            tanggal: s.tanggal,
            jumlahDinilai: s.scores.length,
            avg: pkgRound1(avg),
            pctTuntas
        });

        const grpKey = item.kategori === 'guru_mapel' ? s.namaKelas : s.mapel;
        if (!breakdownMap.has(grpKey)) {
            breakdownMap.set(grpKey, { label: grpKey, sesi: 0, totalScore: 0, countScore: 0, tuntasScore: 0 });
        }
        const g = breakdownMap.get(grpKey);
        g.sesi++;
        g.totalScore += sum;
        g.countScore += s.scores.length;
        g.tuntasScore += tuntas;
    });

    const breakdownList = Array.from(breakdownMap.values()).map(g => ({
        label: g.label,
        sesi: g.sesi,
        avg: g.countScore > 0 ? pkgRound1(g.totalScore / g.countScore) : 0,
        pctTuntas: g.countScore > 0 ? Math.round((g.tuntasScore / g.countScore) * 100) : 0
    }));

    // Analisis Per Siswa (Rata-rata, Ketuntasan KKTP & Tren Pribadi)
    const siswaList = Array.from(studentMap.values());
    const siswaDinilai = [];
    const siswaPerluPerhatian = [];
    let siswaTuntasCount = 0;
    let totalAvgSiswa = 0;

    siswaList.forEach(sw => {
        if (sw.scores.length === 0) return;
        const sum = sw.scores.reduce((a, b) => a + b.score, 0);
        const avg = pkgRound1(sum / sw.scores.length);
        const tuntas = avg >= kktp;
        if (tuntas) siswaTuntasCount++;
        totalAvgSiswa += avg;

        let delta = 0;
        let trenSiswa = 'awal';
        if (sw.scores.length >= 2) {
            const mid = Math.floor(sw.scores.length / 2);
            const awalArr = sw.scores.slice(0, mid);
            const akhirArr = sw.scores.slice(mid);
            const avgAwal = awalArr.reduce((a, b) => a + b.score, 0) / awalArr.length;
            const avgAkhir = akhirArr.reduce((a, b) => a + b.score, 0) / akhirArr.length;
            delta = pkgRound1(avgAkhir - avgAwal);
            if (delta >= ambangTren) trenSiswa = 'naik';
            else if (delta <= -ambangTren) trenSiswa = 'turun';
            else trenSiswa = 'stabil';
        }

        const swStat = {
            id: sw.id,
            nama: sw.nama,
            namaKelas: sw.namaKelas,
            jumlahSesi: sw.scores.length,
            avg,
            tuntas,
            delta,
            trenSiswa,
            nilaiTerakhir: sw.scores[sw.scores.length - 1].score
        };
        siswaDinilai.push(swStat);

        // Tandai siswa perlu perhatian jika di bawah KKTP ATAU turun >= 5 poin
        if (!tuntas || delta <= -5) {
            const alasan = [];
            if (!tuntas) alasan.push(`Di bawah KKTP (${pkgFormatDec(avg)} < ${kktp})`);
            if (delta <= -5) alasan.push(`Nilai turun ${pkgFormatDec(Math.abs(delta))} poin`);
            siswaPerluPerhatian.push({ ...swStat, alasan: alasan.join(' • ') });
        }
    });

    siswaPerluPerhatian.sort((a, b) => a.avg - b.avg);

    const totalSiswa = siswaList.length;
    const jumlahSiswaDinilai = siswaDinilai.length;
    const rataRataNilai = jumlahSiswaDinilai > 0 ? pkgRound1(totalAvgSiswa / jumlahSiswaDinilai) : 0;
    const pctTuntasKKTP = jumlahSiswaDinilai > 0 ? Math.round((siswaTuntasCount / jumlahSiswaDinilai) * 100) : 0;

    // Detektor Tren Nilai Kelas/Mapel (Paruh Awal vs Paruh Akhir Sesi)
    let trenStatus = 'belum'; // 'naik' | 'stabil' | 'turun' | 'awal' | 'belum'
    let trenDelta = 0;
    let avgParuhAwal = 0;
    let avgParuhAkhir = 0;

    if (sessionSummaries.length === 1) {
        trenStatus = 'awal';
        avgParuhAwal = sessionSummaries[0].avg;
        avgParuhAkhir = sessionSummaries[0].avg;
    } else if (sessionSummaries.length >= 2) {
        const mid = Math.floor(sessionSummaries.length / 2);
        const firstHalf = sessionSummaries.slice(0, mid);
        const secondHalf = sessionSummaries.slice(mid);
        avgParuhAwal = pkgRound1(firstHalf.reduce((a, b) => a + b.avg, 0) / firstHalf.length);
        avgParuhAkhir = pkgRound1(secondHalf.reduce((a, b) => a + b.avg, 0) / secondHalf.length);
        trenDelta = pkgRound1(avgParuhAkhir - avgParuhAwal);

        if (trenDelta >= ambangTren) trenStatus = 'naik';
        else if (trenDelta <= -ambangTren) trenStatus = 'turun';
        else trenStatus = 'stabil';
    }

    // Ambil Persentase Kehadiran Guru dari Tahap 39 (jika tersedia)
    let kehadiranPct = null;
    if (attCtx && typeof gtkAttComputeSummaryForItem === 'function') {
        const attSum = gtkAttComputeSummaryForItem(item, attCtx.effectiveDates, attCtx.store.records, attCtx.logsByUser);
        if (attSum.totalEfektif > 0 && (attSum.H + attSum.DL + attSum.I + attSum.S + attSum.A) > 0) {
            kehadiranPct = attSum.persen;
        }
    }

    // Hitung Skor Komposit PKG (0-100) & Predikat
    let skorKomposit = null;
    let predikat = { code: 'belum', label: 'Menunggu Data Nilai', cls: 'pred-none' };

    if (sessionSummaries.length > 0 && jumlahSiswaDinilai > 0) {
        const skorKetuntasan = pctTuntasKKTP; // 0-100
        const skorTren = trenStatus === 'naik'
            ? Math.min(100, 85 + Math.min(15, Math.round(trenDelta * 2)))
            : (trenStatus === 'stabil' ? 82 : (trenStatus === 'awal' ? 78 : Math.max(45, 70 + Math.round(trenDelta * 2))));
        const skorKonsistensi = Math.min(100, Math.round((sessionSummaries.length / targetSesi) * 85) + (totalPaketAsesmen > 0 ? 15 : 0));

        if (kehadiranPct !== null) {
            skorKomposit = Math.round(
                skorKetuntasan * 0.40 +
                skorTren * 0.20 +
                skorKonsistensi * 0.20 +
                kehadiranPct * 0.20
            );
        } else {
            skorKomposit = Math.round(
                skorKetuntasan * 0.50 +
                skorTren * 0.25 +
                skorKonsistensi * 0.25
            );
        }

        // Jika Kepala Sekolah mengisi skor observasi pembinaan manual (opsional), gabungkan 30%
        if (evalNote && evalNote.skorObservasi !== '' && evalNote.skorObservasi !== undefined && evalNote.skorObservasi !== null) {
            const obs = Number(evalNote.skorObservasi);
            if (isFinite(obs) && obs >= 0 && obs <= 100) {
                skorKomposit = Math.round(skorKomposit * 0.70 + obs * 0.30);
            }
        }

        if (skorKomposit >= 90) predikat = { code: 'sb', label: 'Sangat Baik', cls: 'pred-sb' };
        else if (skorKomposit >= 76) predikat = { code: 'b', label: 'Baik', cls: 'pred-b' };
        else if (skorKomposit >= 60) predikat = { code: 'c', label: 'Cukup', cls: 'pred-c' };
        else predikat = { code: 'pb', label: 'Perlu Pembinaan', cls: 'pred-pb' };
    }

    return {
        item,
        kktp,
        totalSiswa,
        jumlahSiswaDinilai,
        siswaTuntasCount,
        siswaBelumTuntasCount: Math.max(0, jumlahSiswaDinilai - siswaTuntasCount),
        pctTuntasKKTP,
        rataRataNilai,
        jumlahSesi: sessionSummaries.length,
        totalPaketAsesmen,
        totalHariPresensiSiswa,
        trenStatus,
        trenDelta,
        avgParuhAwal,
        avgParuhAkhir,
        kehadiranPct,
        skorKomposit,
        predikat,
        sessionSummaries,
        breakdownList,
        siswaPerluPerhatian,
        evalNote
    };
}

function pkgBuildTrenBadgeHTML(stat) {
    if (stat.trenStatus === 'naik') {
        return `<span class="ks-pkg-tren tren-naik">📈 Naik +${pkgFormatDec(stat.trenDelta)}</span>`;
    }
    if (stat.trenStatus === 'turun') {
        return `<span class="ks-pkg-tren tren-turun">📉 Turun ${pkgFormatDec(stat.trenDelta)}</span>`;
    }
    if (stat.trenStatus === 'stabil') {
        return `<span class="ks-pkg-tren tren-stabil">➡️ Stabil (${stat.trenDelta >= 0 ? '+' : ''}${pkgFormatDec(stat.trenDelta)})</span>`;
    }
    if (stat.trenStatus === 'awal') {
        return `<span class="ks-pkg-tren tren-awal">⚪ 1 Sesi (Data Awal)</span>`;
    }
    return `<span class="ks-pkg-tren tren-none">— Belum Ada Nilai</span>`;
}

// =========================================================
// 4. RENDER SUB-TAB 4: PENILAIAN KINERJA GURU (PKG)
// =========================================================
function ksGtkBuildTabPkgHTML(sess, ctx, list) {
    const pkgStore = pkgGetSchoolStore(ctx.school.id);
    const cfg = pkgStore.config;
    const st = window._ksGtkPkgState;

    // Siapkan konteks kehadiran Tahap 39 (jika modulnya aktif)
    let attCtx = null;
    if (typeof gtkAttGetSchoolStore === 'function' && typeof gtkAttGetEffectiveDates === 'function') {
        const attStore = gtkAttGetSchoolStore(ctx.school.id);
        const today = typeof gtkAttLocalDateStr === 'function' ? gtkAttLocalDateStr() : new Date().toISOString().slice(0, 10);
        const effectiveDates = gtkAttGetEffectiveDates(attStore.config.startDate, today, attStore.config);
        const logs = typeof gtkLogGetSchoolLogs === 'function' ? gtkLogGetSchoolLogs(ctx.school.id) : [];
        const logsByUser = new Map();
        logs.forEach(l => {
            if (!logsByUser.has(l.userId)) logsByUser.set(l.userId, []);
            logsByUser.get(l.userId).push(l);
        });
        attCtx = { store: attStore, effectiveDates, logsByUser };
    }

    // Analisis khusus untuk Guru Kelas & Guru Mapel
    const guruList = list.filter(x => x.kategori === 'guru_kelas' || x.kategori === 'guru_mapel');
    const allStats = guruList.map(g => pkgAnalyzeSingleGuru(g, ctx, pkgStore, attCtx));

    // Statistik Agregat Sekolah
    const adaNilai = allStats.filter(s => s.skorKomposit !== null);
    const avgNilaiSekolah = adaNilai.length > 0
        ? pkgRound1(adaNilai.reduce((a, b) => a + b.rataRataNilai, 0) / adaNilai.length)
        : 0;
    const avgTuntasSekolah = adaNilai.length > 0
        ? Math.round(adaNilai.reduce((a, b) => a + b.pctTuntasKKTP, 0) / adaNilai.length)
        : 0;
    const jmlTrenNaik = allStats.filter(s => s.trenStatus === 'naik').length;
    const jmlTrenTurun = allStats.filter(s => s.trenStatus === 'turun').length;
    const jmlSudahCatatan = allStats.filter(s => s.evalNote && s.evalNote.updatedAt).length;

    // Terapkan filter pencarian
    const q = (st.search || '').trim().toLowerCase();
    const filtered = allStats.filter(s => {
        if (st.filterPredikat !== 'all' && s.predikat.code !== st.filterPredikat) return false;
        if (st.filterTren !== 'all' && s.trenStatus !== st.filterTren) return false;
        if (q) {
            const hay = `${s.item.nama} ${s.item.tugasPokok} ${s.item.kategoriLabel}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    // A. KARTU PENGATURAN STANDAR KKTP & PERIODE PKG
    const configCardHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🎯 Standar Penilaian Kinerja Guru (PKG) & KKTP</h3>
                        ${cfg.configured && !st.editConfig
                            ? `<span class="ks-pf-lock-badge is-locked">🔒 Terkunci • Disimpan ${pkgEsc(pkgFormatWaktu(cfg.updatedAt))}</span>`
                            : (st.editConfig
                                ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Edit Standar</span>`
                                : `<span class="ks-pf-lock-badge is-empty">⚙️ Menggunakan Standar Bawaan (KKTP 75)</span>`)}
                    </div>
                    <p>Skor PKG dihitung otomatis dari ketuntasan nilai murid (KKTP), tren kenaikan/penurunan nilai, konsistensi penilaian, dan kehadiran guru.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    ${!st.editConfig ? `
                        <button type="button" class="ks-pf-edit-btn" onclick="ksGtkPkgToggleEditConfig(true)">
                            ✏️ Atur Standar KKTP
                        </button>
                    ` : ''}
                    <button type="button" class="ks-btn-primary" onclick="ksGtkPkgCetakLaporan()">
                        🖨️ Cetak Laporan PKG
                    </button>
                </div>
            </div>

            ${st.editConfig ? `
                <form onsubmit="ksGtkPkgSimpanConfig(event)">
                    <div class="ks-pf-grid-3">
                        <div class="form-group">
                            <label for="pkg-cfg-kktp">Batas Nilai Ketuntasan (KKTP) *</label>
                            <input type="number" id="pkg-cfg-kktp" class="form-control" min="50" max="95" value="${pkgEsc(cfg.kktp)}" required>
                            <span class="field-hint">Siswa dengan rata-rata ≥ KKTP dihitung Tuntas.</span>
                        </div>
                        <div class="form-group">
                            <label for="pkg-cfg-tren">Ambang Deteksi Tren (± Poin)</label>
                            <input type="number" id="pkg-cfg-tren" class="form-control" min="1" max="15" step="0.5" value="${pkgEsc(cfg.ambangTren)}">
                            <span class="field-hint">Selisih paruh awal vs akhir sesi untuk label Naik/Turun.</span>
                        </div>
                        <div class="form-group">
                            <label for="pkg-cfg-target">Target Minimal Sesi Nilai / Semester</label>
                            <input type="number" id="pkg-cfg-target" class="form-control" min="1" max="30" value="${pkgEsc(cfg.targetSesi)}">
                        </div>
                    </div>
                    <div class="form-group">
                        <label for="pkg-cfg-periode">Periode Evaluasi PKG *</label>
                        <input type="text" id="pkg-cfg-periode" class="form-control" placeholder="Contoh: Semester Ganjil 2026/2027" value="${pkgEsc(cfg.periode)}" required>
                    </div>
                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksGtkPkgToggleEditConfig(false)">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Standar PKG</button>
                    </div>
                </form>
            ` : `
                <div class="ks-pf-sj-meta" style="margin-bottom:0;">
                    <span>📆 Periode: <strong>${pkgEsc(cfg.periode)}</strong></span>
                    <span>✅ Standar KKTP: <strong>≥ ${pkgEsc(cfg.kktp)}</strong></span>
                    <span>📈 Ambang Tren: <strong>±${pkgEsc(cfg.ambangTren)} poin</strong></span>
                    <span>📝 Target Sesi: <strong>${pkgEsc(cfg.targetSesi)} sesi</strong></span>
                    <span>⚖️ Bobot: <strong>KKTP 40% • Tren 20% • Penilaian 20% • Kehadiran 20%</strong></span>
                </div>
            `}
        </section>
    `;

    // B. 4 KARTU RINGKASAN PKG SEKOLAH
    const summaryStripHTML = `
        <section class="ks-pkg-summary-grid no-print">
            <div class="ks-pkg-sum-card">
                <span>Rata-rata Nilai Siswa</span>
                <strong>${adaNilai.length > 0 ? pkgFormatDec(avgNilaiSekolah) : '-'}</strong>
                <small>Dari ${adaNilai.length} guru yang sudah menilai</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Rata-rata Ketuntasan KKTP</span>
                <strong style="color:#059669;">${adaNilai.length > 0 ? avgTuntasSekolah + '%' : '-'}</strong>
                <small>Standar ketuntasan ≥ ${pkgEsc(cfg.kktp)}</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Tren Perkembangan Nilai</span>
                <strong>📈 ${jmlTrenNaik} &nbsp;•&nbsp; 📉 ${jmlTrenTurun}</strong>
                <small>${jmlTrenNaik} guru tren naik • ${jmlTrenTurun} perlu perhatian</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Catatan Pembinaan Kepsek</span>
                <strong>${jmlSudahCatatan} / ${allStats.length}</strong>
                <small>Guru sudah diberi evaluasi resmi</small>
            </div>
        </section>
    `;

    // C. FILTER & DAFTAR KARTU ANALITIK PKG PER GURU
    const cardsHTML = filtered.length === 0 ? `
        <div class="ks-pf-empty-box" style="padding:26px;">
            ${allStats.length === 0
                ? `Belum ada akun Guru Kelas atau Guru Mapel pada <strong>${pkgEsc(ctx.school.nama)}</strong>.`
                : 'Tidak ada data PKG guru yang cocok dengan filter Anda.'}
        </div>
    ` : filtered.map(s => {
        const katCls = s.item.kategori === 'guru_kelas' ? 'kat-gk' : 'kat-gm';
        const pctCls = s.pctTuntasKKTP >= 85 ? 'bar-great' : (s.pctTuntasKKTP >= 70 ? 'bar-good' : (s.pctTuntasKKTP >= 55 ? 'bar-warn' : 'bar-low'));

        return `
            <article class="ks-pkg-card">
                <div class="ks-pkg-card-head">
                    <div>
                        <div class="ks-gtk-name-row">
                            <h3>${pkgEsc(s.item.nama)}</h3>
                            <span class="ks-gtk-kat-pill ${katCls}">${pkgEsc(s.item.kategoriLabel)}</span>
                            ${pkgBuildTrenBadgeHTML(s)}
                        </div>
                        <div class="ks-gtk-subline">
                            <span><strong>${pkgEsc(s.item.tugasPokok)}</strong></span>
                            <span>• ${s.totalSiswa} Siswa (${s.jumlahSiswaDinilai} dinilai)</span>
                            <span>• ${s.jumlahSesi} Sesi Nilai</span>
                            ${s.totalPaketAsesmen > 0 ? `<span>• ${s.totalPaketAsesmen} Paket Asesmen</span>` : ''}
                        </div>
                    </div>

                    <div class="ks-pkg-score-box ${s.predikat.cls}">
                        <small>SKOR PKG</small>
                        <strong>${s.skorKomposit !== null ? s.skorKomposit : '—'}</strong>
                        <span>${pkgEsc(s.predikat.label)}</span>
                    </div>
                </div>

                <div class="ks-pkg-metrics-grid">
                    <div class="ks-pkg-metric">
                        <label>Rata-rata Nilai Murid</label>
                        <strong>${s.jumlahSesi > 0 ? pkgFormatDec(s.rataRataNilai) : '—'}</strong>
                        <small>${s.jumlahSesi >= 2
                            ? `Awal ${pkgFormatDec(s.avgParuhAwal)} → Akhir ${pkgFormatDec(s.avgParuhAkhir)}`
                            : (s.jumlahSesi === 1 ? 'Baru 1 sesi penilaian' : 'Belum ada data nilai')}</small>
                    </div>

                    <div class="ks-pkg-metric">
                        <label>Ketuntasan Belajar (KKTP ≥ ${s.kktp})</label>
                        <strong>${s.jumlahSiswaDinilai > 0 ? s.pctTuntasKKTP + '%' : '—'}</strong>
                        <div class="ks-att-pct-track" style="margin:4px 0;">
                            <div class="ks-att-pct-fill ${pctCls}" style="width:${s.jumlahSiswaDinilai > 0 ? s.pctTuntasKKTP : 0}%;"></div>
                        </div>
                        <small>${s.siswaTuntasCount} tuntas • ${s.siswaBelumTuntasCount} belum tuntas</small>
                    </div>

                    <div class="ks-pkg-metric">
                        <label>Kehadiran Guru (Tahap 39)</label>
                        <strong>${s.kehadiranPct !== null ? s.kehadiranPct + '%' : '—'}</strong>
                        <small>${s.kehadiranPct !== null ? 'Tersinkron dari presensi GTK' : 'Belum ada presensi GTK'}</small>
                    </div>

                    <div class="ks-pkg-metric">
                        <label>Siswa Perlu Perhatian</label>
                        <strong style="${s.siswaPerluPerhatian.length > 0 ? 'color:#b45309;' : 'color:#059669;'}">
                            ${s.siswaPerluPerhatian.length} Siswa
                        </strong>
                        <small>${s.siswaPerluPerhatian.length > 0 ? 'Di bawah KKTP / nilai turun' : (s.jumlahSiswaDinilai > 0 ? 'Seluruh murid aman & tuntas' : 'Menunggu penilaian')}</small>
                    </div>
                </div>

                ${s.evalNote && s.evalNote.updatedAt ? `
                    <div class="ks-pkg-note-preview">
                        <span class="ks-pf-lock-badge is-locked">🔒 Catatan Kepsek Terkunci</span>
                        <span><strong>Catatan Pembinaan:</strong> ${pkgEsc(s.evalNote.pembinaan || s.evalNote.apresiasi || 'Evaluasi tersimpan.')}</span>
                    </div>
                ` : ''}

                <div class="ks-gtk-card-foot no-print" style="margin-top:12px;">
                    <div class="ks-gtk-foot-info">
                        ${s.breakdownList.length > 0
                            ? `<span>📚 Cakupan: ${s.breakdownList.slice(0, 3).map(b => `${pkgEsc(b.label)} (${pkgFormatDec(b.avg)})`).join(', ')}${s.breakdownList.length > 3 ? ` +${s.breakdownList.length - 3} lainnya` : ''}</span>`
                            : `<span>ℹ️ Guru belum menginput nilai di 2.3 Penilaian Akademik atau 5. Asesmen.</span>`}
                    </div>

                    <div class="ks-gtk-foot-acts">
                        ${s.item.canMonitor ? `
                            <button type="button" class="ks-btn-outline"
                                onclick="mulaiPantauGuruDariKepsek('${pkgEsc(s.item.id)}')">
                                👁️ Pantau Kelas
                            </button>
                        ` : ''}
                        <button type="button" class="ks-btn-primary"
                            onclick="ksGtkPkgBukaDetailModal('${pkgEsc(s.item.id)}', false)">
                            🔍 Bedah Nilai & Pembinaan
                        </button>
                    </div>
                </div>
            </article>
        `;
    }).join('');

    // D. TABEL RESMI KHUSUS MODE CETAK (BERLATAR PUTIH HEMAT TINTA)
    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    const printReportHTML = `
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>LAPORAN PENILAIAN KINERJA GURU (PKG) BERBASIS CAPAIAN BELAJAR</h1>
            <h2>${pkgEsc(ctx.school.nama)} (NPSN: ${pkgEsc(ctx.school.npsn)})</h2>
            <p>Periode: ${pkgEsc(cfg.periode)} • Standar Ketuntasan (KKTP): ≥ ${pkgEsc(cfg.kktp)} • Dicetak: ${pkgEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:32px;" class="col-center">No</th>
                        <th>Nama Guru & Tugas</th>
                        <th class="col-center">Sesi</th>
                        <th class="col-center">Rata2</th>
                        <th class="col-center">Tuntas KKTP</th>
                        <th class="col-center">Tren Nilai</th>
                        <th class="col-center">Hadir GTK</th>
                        <th class="col-center">Skor & Predikat</th>
                        <th>Catatan Pembinaan Kepsek</th>
                    </tr>
                </thead>
                <tbody>
                    ${allStats.map((s, idx) => `
                        <tr>
                            <td class="col-center">${idx + 1}</td>
                            <td>
                                <strong>${pkgEsc(s.item.nama)}</strong><br>
                                <small>${pkgEsc(s.item.tugasPokok)}</small>
                            </td>
                            <td class="col-center">${s.jumlahSesi}</td>
                            <td class="col-center">${s.jumlahSesi > 0 ? pkgFormatDec(s.rataRataNilai) : '-'}</td>
                            <td class="col-center">${s.jumlahSiswaDinilai > 0 ? `${s.pctTuntasKKTP}% (${s.siswaTuntasCount}/${s.jumlahSiswaDinilai})` : '-'}</td>
                            <td class="col-center">${s.trenStatus === 'naik' ? `Naik (+${pkgFormatDec(s.trenDelta)})` : (s.trenStatus === 'turun' ? `Turun (${pkgFormatDec(s.trenDelta)})` : (s.trenStatus === 'stabil' ? 'Stabil' : '-'))}</td>
                            <td class="col-center">${s.kehadiranPct !== null ? s.kehadiranPct + '%' : '-'}</td>
                            <td class="col-center"><strong>${s.skorKomposit !== null ? s.skorKomposit : '-'}</strong><br><small>${pkgEsc(s.predikat.label)}</small></td>
                            <td>${s.evalNote ? pkgEsc(s.evalNote.pembinaan || s.evalNote.apresiasi || '-') : '-'}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Mengetahui,<br>Kepala ${pkgEsc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${pkgEsc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;

    return `
        ${configCardHTML}
        ${summaryStripHTML}

        <section class="ks-gtk-toolbar-card no-print">
            <div class="ks-gtk-filter-row">
                <input type="text" class="form-control ks-gtk-search ks-pkg-search-in"
                    placeholder="🔍 Cari nama guru, kelas, atau mata pelajaran..."
                    value="${pkgEsc(st.search)}"
                    oninput="ksGtkPkgSetFilter('search', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksGtkPkgSetFilter('filterPredikat', this.value)">
                    <option value="all" ${st.filterPredikat === 'all' ? 'selected' : ''}>Semua Predikat PKG</option>
                    <option value="sb" ${st.filterPredikat === 'sb' ? 'selected' : ''}>Sangat Baik (90–100)</option>
                    <option value="b" ${st.filterPredikat === 'b' ? 'selected' : ''}>Baik (76–89)</option>
                    <option value="c" ${st.filterPredikat === 'c' ? 'selected' : ''}>Cukup (60–75)</option>
                    <option value="pb" ${st.filterPredikat === 'pb' ? 'selected' : ''}>Perlu Pembinaan (&lt;60)</option>
                    <option value="belum" ${st.filterPredikat === 'belum' ? 'selected' : ''}>Menunggu Data Nilai</option>
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksGtkPkgSetFilter('filterTren', this.value)">
                    <option value="all" ${st.filterTren === 'all' ? 'selected' : ''}>Semua Tren Nilai</option>
                    <option value="naik" ${st.filterTren === 'naik' ? 'selected' : ''}>📈 Tren Meningkat</option>
                    <option value="stabil" ${st.filterTren === 'stabil' ? 'selected' : ''}>➡️ Tren Stabil</option>
                    <option value="turun" ${st.filterTren === 'turun' ? 'selected' : ''}>📉 Tren Menurun</option>
                </select>
            </div>
        </section>

        <div class="ks-gtk-list no-print">
            ${cardsHTML}
        </div>

        ${printReportHTML}
    `;
}

// =========================================================
// 5. MODAL BEDAH DETAIL NILAI, GRAFIK TREN & CATATAN PEMBINAAN
// =========================================================
function ksGtkPkgBukaDetailModal(gtkId, editNoteMode = false) {
    if (!window._ksGtkLastCtx) return;
    const { ctx } = window._ksGtkLastCtx;
    const { list } = ksGtkCollectList(ctx);
    const item = list.find(x => x.id === gtkId);
    if (!item) return;

    const pkgStore = pkgGetSchoolStore(ctx.school.id);
    let attCtx = null;
    if (typeof gtkAttGetSchoolStore === 'function' && typeof gtkAttGetEffectiveDates === 'function') {
        const attStore = gtkAttGetSchoolStore(ctx.school.id);
        const today = typeof gtkAttLocalDateStr === 'function' ? gtkAttLocalDateStr() : new Date().toISOString().slice(0, 10);
        const effectiveDates = gtkAttGetEffectiveDates(attStore.config.startDate, today, attStore.config);
        const logs = typeof gtkLogGetSchoolLogs === 'function' ? gtkLogGetSchoolLogs(ctx.school.id) : [];
        const logsByUser = new Map();
        logs.forEach(l => {
            if (!logsByUser.has(l.userId)) logsByUser.set(l.userId, []);
            logsByUser.get(l.userId).push(l);
        });
        attCtx = { store: attStore, effectiveDates, logsByUser };
    }

    const s = pkgAnalyzeSingleGuru(item, ctx, pkgStore, attCtx);
    const note = s.evalNote || {};
    const isEditingNote = editNoteMode || !note.updatedAt;

    const root = document.getElementById('ks-gtk-modal-root');
    if (!root) return;

    // Grafik Batang Mini Tren per Sesi (maks 10 sesi terakhir)
    const recentSessions = s.sessionSummaries.slice(-10);
    const chartHTML = recentSessions.length === 0 ? `
        <div class="ks-pf-empty-box">Belum ada sesi penilaian yang tercatat untuk guru ini.</div>
    ` : `
        <div class="ks-pkg-chart">
            ${recentSessions.map((ses, i) => {
                const tinggi = Math.max(8, Math.min(100, Math.round(ses.avg)));
                const barColor = ses.avg >= s.kktp ? '#059669' : '#f59e0b';
                return `
                    <div class="ks-pkg-bar-col" title="${pkgEsc(ses.judul)} (${pkgEsc(ses.mapel)} • ${pkgEsc(ses.namaKelas)}) — Rata-rata: ${pkgFormatDec(ses.avg)} | Tuntas: ${ses.pctTuntas}%">
                        <span class="ks-pkg-bar-val">${pkgFormatDec(ses.avg)}</span>
                        <div class="ks-pkg-bar-wrap">
                            <div class="ks-pkg-bar-fill" style="height:${tinggi}%; background:${barColor};"></div>
                        </div>
                        <small>S${i + 1}</small>
                    </div>
                `;
            }).join('')}
        </div>
        <p class="field-hint" style="margin:6px 0 0;">Arahkan kursor pada batang grafik untuk melihat judul materi. Hijau = rata-rata ≥ KKTP (${s.kktp}), Kuning = di bawah KKTP.</p>
    `;

    const breakdownHTML = s.breakdownList.length === 0 ? '' : `
        <div class="ks-pf-subbox" style="margin-bottom:12px;">
            <div class="ks-pf-subbox-title">📚 Rincian Capaian per ${item.kategori === 'guru_mapel' ? 'Rombel Kelas' : 'Mata Pelajaran'}</div>
            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>${item.kategori === 'guru_mapel' ? 'Rombel' : 'Mata Pelajaran'}</th>
                            <th class="col-center" style="width:75px;">Sesi</th>
                            <th class="col-center" style="width:95px;">Rata-rata</th>
                            <th class="col-center" style="width:110px;">Tuntas KKTP</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${s.breakdownList.map(b => `
                            <tr>
                                <td><strong>${pkgEsc(b.label)}</strong></td>
                                <td class="col-center">${b.sesi}</td>
                                <td class="col-center"><strong>${pkgFormatDec(b.avg)}</strong></td>
                                <td class="col-center"><strong>${b.pctTuntas}%</strong></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
    `;

    const attentionHTML = `
        <div class="ks-pf-subbox" style="margin-bottom:12px;">
            <div class="ks-pf-subbox-title">⚠️ Siswa Perlu Perhatian (${s.siswaPerluPerhatian.length} Siswa)</div>
            ${s.siswaPerluPerhatian.length === 0 ? `
                <p style="margin:0; font-size:0.82rem; color:#065f46;">
                    ${s.jumlahSiswaDinilai > 0
                        ? '✓ Tidak ada siswa yang berada di bawah KKTP maupun mengalami penurunan nilai signifikan.'
                        : 'Belum ada data nilai siswa untuk dianalisis.'}
                </p>
            ` : `
                <div class="ks-pkg-att-list">
                    ${s.siswaPerluPerhatian.slice(0, 12).map(sw => `
                        <div class="ks-pkg-att-row">
                            <div>
                                <strong>${pkgEsc(sw.nama)}</strong> <span class="siswa-cell-sub">(${pkgEsc(sw.namaKelas)})</span>
                                <div class="siswa-cell-sub" style="color:#b45309;">${pkgEsc(sw.alasan)}</div>
                            </div>
                            <div style="text-align:right;">
                                <strong>Rata2: ${pkgFormatDec(sw.avg)}</strong>
                                <div class="siswa-cell-sub">Terakhir: ${pkgFormatDec(sw.nilaiTerakhir)}</div>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `}
        </div>
    `;

    const evalSectionHTML = isEditingNote ? `
        <form onsubmit="ksGtkPkgSimpanCatatan(event, '${pkgEsc(item.id)}')" class="ks-pf-subbox" style="border-color:#059669; background:#f0fdf4;">
            <div class="ks-pf-subbox-title">✍️ Lembar Catatan Pembinaan & Evaluasi Kepala Sekolah</div>
            <div class="form-group">
                <label for="pkg-ed-obs">Skor Observasi Kepala Sekolah (Opsional, 0–100 — bobot 30%)</label>
                <input type="number" id="pkg-ed-obs" class="form-control" min="0" max="100"
                    placeholder="Kosongkan jika ingin memakai 100% skor otomatis data nilai"
                    value="${note.skorObservasi !== undefined && note.skorObservasi !== null ? pkgEsc(note.skorObservasi) : ''}">
            </div>
            <div class="form-group">
                <label for="pkg-ed-apresiasi">Kekuatan / Apresiasi</label>
                <textarea id="pkg-ed-apresiasi" class="form-control" rows="2"
                    placeholder="Contoh: Konsisten mengisi penilaian formatif dan nilai mayoritas siswa meningkat.">${pkgEsc(note.apresiasi || '')}</textarea>
            </div>
            <div class="form-group">
                <label for="pkg-ed-pembinaan">Catatan Evaluasi & Pembinaan *</label>
                <textarea id="pkg-ed-pembinaan" class="form-control" rows="2"
                    placeholder="Contoh: Perlu pendampingan remedial terfokus untuk siswa yang masih di bawah KKTP." required>${pkgEsc(note.pembinaan || '')}</textarea>
            </div>
            <div class="form-group" style="margin-bottom:10px;">
                <label for="pkg-ed-rtl">Rencana Tindak Lanjut (RTL)</label>
                <input type="text" id="pkg-ed-rtl" class="form-control"
                    placeholder="Contoh: Diskusi strategi diferensiasi pada Hari Belajar Guru pekan depan"
                    value="${pkgEsc(note.rtl || '')}">
            </div>
            <div style="display:flex; justify-content:flex-end; gap:8px;">
                ${note.updatedAt ? `
                    <button type="button" class="btn btn-secondary" onclick="ksGtkPkgBukaDetailModal('${pkgEsc(item.id)}', false)">Batal</button>
                ` : ''}
                <button type="submit" class="btn btn-primary">💾 Simpan & Kunci Evaluasi PKG</button>
            </div>
        </form>
    ` : `
        <div class="ks-pf-subbox" style="background:#f0fdf4; border-color:#86efac;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px; flex-wrap:wrap;">
                <div class="ks-pf-subbox-title" style="margin:0;">🔒 Catatan Pembinaan Kepala Sekolah (Terkunci)</div>
                <button type="button" class="btn-sm btn-soft-primary" onclick="ksGtkPkgBukaDetailModal('${pkgEsc(item.id)}', true)">
                    ✏️ Edit Catatan
                </button>
            </div>
            <div class="ks-pkg-eval-doc">
                ${note.skorObservasi !== '' && note.skorObservasi !== undefined && note.skorObservasi !== null
                    ? `<p><strong>Skor Observasi Kepsek:</strong> ${pkgEsc(note.skorObservasi)} / 100</p>` : ''}
                ${note.apresiasi ? `<p><strong>Apresiasi / Kekuatan:</strong> ${pkgEsc(note.apresiasi)}</p>` : ''}
                <p><strong>Catatan Pembinaan:</strong> ${pkgEsc(note.pembinaan || '-')}</p>
                ${note.rtl ? `<p><strong>Rencana Tindak Lanjut (RTL):</strong> ${pkgEsc(note.rtl)}</p>` : ''}
                <small style="color:#64748b;">Disimpan & dikunci pada ${pkgEsc(pkgFormatWaktu(note.updatedAt))}</small>
            </div>
        </div>
    `;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksGtkPkgTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 720px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">
                            ANALISIS KINERJA BERBASIS NILAI MURID
                        </span>
                        <h3>${pkgEsc(item.nama)}</h3>
                        <p>${pkgEsc(item.tugasPokok)} • Skor PKG: <strong>${s.skorKomposit !== null ? s.skorKomposit + ' (' + s.predikat.label + ')' : 'Menunggu Data Nilai'}</strong></p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksGtkPkgTutupModal()">✕</button>
                </div>

                <div class="adm-modal-scroll" style="padding: 4px 2px;">
                    <div class="ks-pf-subbox" style="margin-top:0; margin-bottom:12px;">
                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
                            <div class="ks-pf-subbox-title" style="margin:0;">📈 Tren Rata-rata Nilai per Sesi Penilaian</div>
                            ${pkgBuildTrenBadgeHTML(s)}
                        </div>
                        ${chartHTML}
                    </div>

                    ${breakdownHTML}
                    ${attentionHTML}
                    ${evalSectionHTML}
                </div>

                <div class="modal-actions adm-modal-footer-sticky">
                    <button type="button" class="btn btn-secondary" onclick="ksGtkPkgTutupModal()">Tutup</button>
                </div>
            </div>
        </div>
    `;
}

function ksGtkPkgTutupModal() {
    const root = document.getElementById('ks-gtk-modal-root');
    if (root) root.innerHTML = '';
}

function ksGtkPkgSimpanCatatan(event, gtkId) {
    event.preventDefault();
    if (!window._ksGtkLastCtx) return;
    const { sess, ctx } = window._ksGtkLastCtx;

    const rawObs = (document.getElementById('pkg-ed-obs')?.value || '').trim();
    const store = pkgGetSchoolStore(ctx.school.id);
    store.evaluations[gtkId] = {
        skorObservasi: rawObs !== '' ? Math.max(0, Math.min(100, Number(rawObs))) : '',
        apresiasi:     (document.getElementById('pkg-ed-apresiasi')?.value || '').trim(),
        pembinaan:     (document.getElementById('pkg-ed-pembinaan')?.value || '').trim(),
        rtl:           (document.getElementById('pkg-ed-rtl')?.value || '').trim(),
        updatedAt:     new Date().toISOString()
    };

    pkgSaveSchoolStore(ctx.school.id, store);
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Simpan Evaluasi PKG Guru', 'Portal Kepala Sekolah', `Pembaruan catatan pembinaan PKG (${ctx.school.nama})`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Catatan pembinaan PKG berhasil disimpan dan dikunci.', 'success');

    if (typeof ksGtkRefreshUI === 'function') ksGtkRefreshUI();
    setTimeout(() => ksGtkPkgBukaDetailModal(gtkId, false), 40);
}

// =========================================================
// 6. AKSI PENGATURAN STANDAR, FILTER & CETAK LAPORAN PKG
// =========================================================
function ksGtkPkgToggleEditConfig(flag) {
    window._ksGtkPkgState.editConfig = Boolean(flag);
    if (typeof ksGtkRefreshUI === 'function') ksGtkRefreshUI();
}

function ksGtkPkgSimpanConfig(event) {
    event.preventDefault();
    if (!window._ksGtkLastCtx) return;
    const { sess, ctx } = window._ksGtkLastCtx;

    const store = pkgGetSchoolStore(ctx.school.id);
    store.config = {
        ...store.config,
        kktp:       Math.max(50, Math.min(95, Number(document.getElementById('pkg-cfg-kktp')?.value || 75))),
        ambangTren: Math.max(0.5, Math.min(15, Number(document.getElementById('pkg-cfg-tren')?.value || 2))),
        targetSesi: Math.max(1, Math.min(30, Number(document.getElementById('pkg-cfg-target')?.value || 4))),
        periode:    (document.getElementById('pkg-cfg-periode')?.value || 'Semester Ganjil 2026/2027').trim(),
        configured: true,
        updatedAt:  new Date().toISOString()
    };

    pkgSaveSchoolStore(ctx.school.id, store);
    window._ksGtkPkgState.editConfig = false;
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Atur Standar PKG & KKTP', 'Portal Kepala Sekolah', `KKTP ≥ ${store.config.kktp} (${store.config.periode})`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Standar PKG & KKTP berhasil disimpan dan dikunci.', 'success');
    if (typeof ksGtkRefreshUI === 'function') ksGtkRefreshUI();
}

function ksGtkPkgSetFilter(key, val) {
    window._ksGtkPkgState[key] = val;
    if (typeof ksGtkRefreshUI === 'function') ksGtkRefreshUI();
    if (key === 'search') {
        const inp = document.querySelector('.ks-pkg-search-in');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksGtkPkgCetakLaporan() {
    if (window._ksGtkPkgState.editConfig) {
        if (typeof showToast === 'function') showToast('Simpan atau batalkan pengaturan KKTP terlebih dahulu sebelum mencetak.', 'warning');
        return;
    }
    window.print();
}

// =========================================================
// 7. DAFTARKAN SUB-TAB PKG KE HALAMAN MANAJEMEN GTK
// =========================================================
window.KEPSEK_GTK_TAB_RENDERERS = window.KEPSEK_GTK_TAB_RENDERERS || {};
window.KEPSEK_GTK_TAB_RENDERERS.pkg = function (sess, ctx, list) {
    return ksGtkBuildTabPkgHTML(sess, ctx, list);
};