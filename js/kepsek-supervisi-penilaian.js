/* =========================================================
   TAHAP 47: PENILAIAN ADMINISTRASI PEMBELAJARAN (RUBRIK KUSTOM)
   & OBSERVASI KEGIATAN PEMBELAJARAN BERBASIS DATA NYATA GURU
   ========================================================= */

const KS_SUP47_DEFAULT_RUBRIK = [
    {
        id: 'adm_kaldik',
        nama: 'Kalender Pendidikan & Rincian Minggu Efektif',
        deskripsi: 'Kesesuaian perencanaan pembelajaran dengan Kalender Pendidikan sekolah.',
        autoKey: 'kaldik'
    },
    {
        id: 'adm_prota',
        nama: 'Program Tahunan (Prota)',
        deskripsi: 'Kelengkapan alokasi waktu dan pemetaan materi selama satu tahun pelajaran.',
        autoKey: 'prota'
    },
    {
        id: 'adm_prosem',
        nama: 'Program Semester (Prosem)',
        deskripsi: 'Distribusi materi, jadwal asesmen, dan minggu efektif per semester.',
        autoKey: 'prosem'
    },
    {
        id: 'adm_cp_atp',
        nama: 'Analisis Capaian Pembelajaran (CP) & ATP',
        deskripsi: 'Kesesuaian Alur Tujuan Pembelajaran dengan fase dan karakteristik siswa.',
        autoKey: 'cp'
    },
    {
        id: 'adm_rpm',
        nama: 'Modul Ajar / Rencana Pembelajaran Mendalam (RPM)',
        deskripsi: 'Kelengkapan tujuan, langkah pembelajaran bermakna, asesmen, dan refleksi.',
        autoKey: 'rpm'
    },
    {
        id: 'adm_jadwal',
        nama: 'Jadwal Pelajaran & Pengelolaan Waktu Mengajar',
        deskripsi: 'Keteraturan jadwal mingguan dan sinkronisasi lintas guru mapel.',
        autoKey: 'jadwal'
    },
    {
        id: 'adm_presensi',
        nama: 'Buku Daftar Hadir / Presensi Harian Peserta Didik',
        deskripsi: 'Konsistensi pencatatan kehadiran siswa (H/S/I/A) setiap hari efektif.',
        autoKey: 'presensi'
    },
    {
        id: 'adm_nilai',
        nama: 'Daftar Nilai, Instrumen Asesmen & Analisis KKTP',
        deskripsi: 'Kelengkapan perekaman nilai formatif/sumatif dan pemetaan ketuntasan belajar.',
        autoKey: 'nilai'
    },
    {
        id: 'adm_remedial',
        nama: 'Program Tindak Lanjut (Remedial & Pengayaan)',
        deskripsi: 'Upaya pendampingan khusus bagi murid di bawah KKTP dan pengayaan murid unggul.',
        autoKey: 'remedial'
    },
    {
        id: 'adm_media',
        nama: 'Bahan Ajar, LKPD & Dokumentasi Media Pembelajaran',
        deskripsi: 'Ketersediaan LKPD, media kontekstual, serta bukti foto kegiatan belajar.',
        autoKey: 'media'
    }
];

const KS_SUP47_SCALE_LABELS = [
    { val: 0, short: '0', label: 'Tidak Ada' },
    { val: 1, short: '1', label: 'Kurang' },
    { val: 2, short: '2', label: 'Cukup' },
    { val: 3, short: '3', label: 'Baik' },
    { val: 4, short: '4', label: 'Sangat Baik' }
];

window._ksSup47State = {
    selectedTeacherId: '',
    editAdmin: false,
    editObs: false,
    rubrikDraft: null,
    draftScores: null
};

// =========================================================
// 1. HELPER PREDIKAT, RUBRIK & SKOR ADMINISTRASI (DIEKSPOR KE TAHAP 48)
// =========================================================
function sup47Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sup47Round1(num) {
    const n = Number(num);
    return isFinite(n) ? Math.round(n * 10) / 10 : 0;
}

function sup47FormatDec(num) {
    return String(sup47Round1(num)).replace('.', ',');
}

function sup47FormatWaktu(isoStr) {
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

function ksSup47GetPredikatInfo(score) {
    const n = Number(score);
    if (!isFinite(n) || score === null || score === undefined || score === '') {
        return { code: 'belum', label: 'Belum Dinilai', cls: 'sup-pred-none', range: '—' };
    }
    if (n >= 91) return { code: 'ab', label: 'Amat Baik', cls: 'sup-pred-ab', range: '91–100' };
    if (n >= 76) return { code: 'b',  label: 'Baik',      cls: 'sup-pred-b',  range: '76–90' };
    if (n >= 61) return { code: 'c',  label: 'Cukup',     cls: 'sup-pred-c',  range: '61–75' };
    return { code: 'k', label: 'Kurang', cls: 'sup-pred-k', range: '≤ 60' };
}
window.ksSup47GetPredikatInfo = ksSup47GetPredikatInfo;

function ksSup47GetRubrikList(store) {
    if (Array.isArray(store?.rubrikAspek) && store.rubrikAspek.length > 0) {
        return store.rubrikAspek;
    }
    return KS_SUP47_DEFAULT_RUBRIK.map(x => ({ ...x }));
}
window.ksSup47GetRubrikList = ksSup47GetRubrikList;

function ksSup47ComputeAdminScore(rubrikList, scoresMap = {}) {
    const list = Array.isArray(rubrikList) ? rubrikList : [];
    const maxScore = list.length * 4;
    if (maxScore === 0) return { total: 0, maxScore: 0, pct: 0, terisi: 0, predikat: ksSup47GetPredikatInfo(null) };

    let total = 0;
    let terisi = 0;
    list.forEach(aspek => {
        const v = scoresMap?.[aspek.id];
        if (v !== undefined && v !== null && v !== '') {
            const num = Math.max(0, Math.min(4, Number(v) || 0));
            total += num;
            terisi++;
        }
    });

    const pct = Math.round((total / maxScore) * 100);
    return {
        total,
        maxScore,
        pct,
        terisi,
        predikat: terisi > 0 ? ksSup47GetPredikatInfo(pct) : ksSup47GetPredikatInfo(null)
    };
}
window.ksSup47ComputeAdminScore = ksSup47ComputeAdminScore;

// =========================================================
// 2. MESIN DIAGNOSIS OBSERVASI OTOMATIS BERBASIS DATA NYATA GURU
//    (MENARIK DATA NILAI MURID, KKTP, TREN, RPM, JADWAL, PRESENSI, GTK)
// =========================================================
function ksSup47AnalyzeTeacherData(teacherObj, ctx, supStore) {
    const classes = Array.isArray(ctx.classes) ? ctx.classes : [];
    const kurStore = typeof ksKurGetSchoolStore === 'function' ? ksKurGetSchoolStore(ctx.school.id) : null;
    const targetClasses = teacherObj.isMapel
        ? classes
        : classes.filter(c => c.id === teacherObj.classId);

    // A. Cek Dokumen Kurikulum, Perangkat (Tahap 45), RPM (2.2), Jadwal (1.2), Presensi Siswa (2.1)
    const hasKaldikSekolah = Boolean(kurStore?.kaldik?.file?.fileId);
    const hasCpSekolah = Array.isArray(kurStore?.cpList) && kurStore.cpList.length > 0;
    const mySubs = Array.isArray(kurStore?.submissions)
        ? kurStore.submissions.filter(s => s.teacherId === teacherObj.id)
        : [];

    const jmlProta = mySubs.filter(s => s.category === 'prota').length;
    const jmlProsem = mySubs.filter(s => s.category === 'prosem').length;
    const jmlPerangkatUpload = mySubs.filter(s => s.category === 'perangkat').length;
    const jmlFotoUpload = mySubs.filter(s => s.category === 'foto').length;
    const jmlRevisiPerangkat = mySubs.filter(s => s.status === 'revisi').length;
    const jmlBerkasSupervisi = (teacherObj.files || []).length;

    let jmlRpmSistem = 0;
    let jmlSlotJadwal = 0;
    let jmlHariPresensiSiswa = 0;

    targetClasses.forEach(cls => {
        // 2.2 RPM
        const rawRpm = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
            ? EduDB.getForClass(cls.id, 'rpm_list', [])
            : [];
        if (Array.isArray(rawRpm)) {
            if (teacherObj.isMapel) {
                jmlRpmSistem += rawRpm.filter(r =>
                    r && (r.createdByUserId === teacherObj.id ||
                        (typeof kur44CocokMapel === 'function'
                            ? kur44CocokMapel(r.mapel || r.mataPelajaran, teacherObj.mapelDiampu)
                            : String(r.mapel || '').toLowerCase().includes(String(teacherObj.mapelDiampu || '').toLowerCase())))
                ).length;
            } else {
                jmlRpmSistem += rawRpm.length;
            }
        }

        // 1.2 Jadwal
        if (typeof kur44ExtractClassSchedule === 'function') {
            const slots = kur44ExtractClassSchedule(cls);
            if (teacherObj.isMapel) {
                jmlSlotJadwal += slots.filter(sl =>
                    typeof kur44CocokMapel === 'function'
                        ? kur44CocokMapel(sl.mapel, teacherObj.mapelDiampu)
                        : String(sl.mapel || '').toLowerCase().includes(String(teacherObj.mapelDiampu || '').toLowerCase())
                ).length;
            } else {
                jmlSlotJadwal += slots.length;
            }
        } else {
            const rawJad = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
                ? EduDB.getForClass(cls.id, 'jadwal', [])
                : [];
            if (Array.isArray(rawJad)) jmlSlotJadwal += rawJad.length;
            else if (rawJad && typeof rawJad === 'object') jmlSlotJadwal += Object.keys(rawJad).length;
        }

        // 2.1 Presensi Siswa (khususnya relevan untuk Guru Kelas)
        if (!teacherObj.isMapel) {
            const rawPres = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
                ? EduDB.getForClass(cls.id, 'presensi', [])
                : [];
            if (Array.isArray(rawPres)) jmlHariPresensiSiswa += rawPres.length;
            else if (rawPres && typeof rawPres === 'object') jmlHariPresensiSiswa += Object.keys(rawPres).length;
        }
    });

    // B. Cek Kehadiran Guru & Log Aktivitas (Tahap 39)
    let kehadiranGuruPct = null;
    let hariEfektifGuru = 0;
    let totalAktivitasLog = 0;
    let attCtx = null;

    if (typeof gtkAttGetSchoolStore === 'function' && typeof gtkAttGetEffectiveDates === 'function') {
        const attStore = gtkAttGetSchoolStore(ctx.school.id);
        const today = typeof gtkAttLocalDateStr === 'function' ? gtkAttLocalDateStr() : supTodayStr();
        const effectiveDates = gtkAttGetEffectiveDates(attStore.config.startDate, today, attStore.config);
        const logs = typeof gtkLogGetSchoolLogs === 'function' ? gtkLogGetSchoolLogs(ctx.school.id) : [];
        const logsByUser = new Map();
        logs.forEach(l => {
            if (!logsByUser.has(l.userId)) logsByUser.set(l.userId, []);
            logsByUser.get(l.userId).push(l);
        });
        attCtx = { store: attStore, effectiveDates, logsByUser };

        if (typeof gtkAttComputeSummaryForItem === 'function') {
            const sumAtt = gtkAttComputeSummaryForItem({ id: teacherObj.id, lastLoginAt: teacherObj.user?.lastLoginAt }, effectiveDates, attStore.records, logsByUser);
            hariEfektifGuru = sumAtt.totalEfektif;
            totalAktivitasLog = sumAtt.totalLogs;
            if (sumAtt.totalEfektif > 0 && (sumAtt.H + sumAtt.DL + sumAtt.I + sumAtt.S + sumAtt.A) > 0) {
                kehadiranGuruPct = sumAtt.persen;
            }
        }
    }

    // C. Cek Capaian Nilai Murid, Ketuntasan KKTP & Tren (Tahap 40)
    let akademik = {
        kktp: 75,
        totalSiswa: 0,
        jumlahSiswaDinilai: 0,
        siswaTuntasCount: 0,
        siswaBelumTuntasCount: 0,
        pctTuntasKKTP: null,
        rataRataNilai: null,
        jumlahSesi: 0,
        totalPaketAsesmen: 0,
        trenStatus: 'belum',
        trenDelta: 0,
        avgParuhAwal: 0,
        avgParuhAkhir: 0,
        siswaPerluPerhatian: []
    };

    try {
        if (typeof pkgGetSchoolStore === 'function' && typeof pkgAnalyzeSingleGuru === 'function') {
            const pkgStore = pkgGetSchoolStore(ctx.school.id);
            const compatItem = {
                id: teacherObj.id,
                nama: teacherObj.nama,
                kategori: teacherObj.kategori,
                kategoriLabel: teacherObj.kategoriLabel,
                classId: teacherObj.classId,
                mapelDiampu: teacherObj.mapelDiampu,
                tugasPokok: teacherObj.tugasLabel,
                canMonitor: true
            };
            const res = pkgAnalyzeSingleGuru(compatItem, ctx, pkgStore, attCtx);
            akademik = {
                kktp: res.kktp,
                totalSiswa: res.totalSiswa,
                jumlahSiswaDinilai: res.jumlahSiswaDinilai,
                siswaTuntasCount: res.siswaTuntasCount,
                siswaBelumTuntasCount: res.siswaBelumTuntasCount,
                pctTuntasKKTP: res.jumlahSiswaDinilai > 0 ? res.pctTuntasKKTP : null,
                rataRataNilai: res.jumlahSesi > 0 ? res.rataRataNilai : null,
                jumlahSesi: res.jumlahSesi,
                totalPaketAsesmen: res.totalPaketAsesmen,
                trenStatus: res.trenStatus,
                trenDelta: res.trenDelta,
                avgParuhAwal: res.avgParuhAwal,
                avgParuhAkhir: res.avgParuhAkhir,
                siswaPerluPerhatian: res.siswaPerluPerhatian || []
            };
        }
    } catch (e) {
        console.error('[Tahap 47 - Analisis PKG]', e);
    }

    // D. Skor Administrasi (Jika sudah dinilai Kepsek gunakan skor resmi; jika belum estimasi dari bukti sistem)
    const rubrikList = ksSup47GetRubrikList(supStore);
    const savedAdmin = supStore.adminScores?.[teacherObj.id] || null;
    const adminRes = savedAdmin?.scores
        ? ksSup47ComputeAdminScore(rubrikList, savedAdmin.scores)
        : null;

    // Hitung kelengkapan bukti sistem (0-100) sebagai indikator administrasi awal
    const buktiChecks = [
        jmlProta > 0,
        jmlProsem > 0,
        (jmlRpmSistem + jmlPerangkatUpload) > 0,
        jmlSlotJadwal > 0,
        teacherObj.isMapel ? (akademik.jumlahSesi > 0) : (jmlHariPresensiSiswa > 0),
        akademik.jumlahSesi > 0,
        (jmlFotoUpload + jmlBerkasSupervisi) > 0
    ];
    const buktiTerpenuhi = buktiChecks.filter(Boolean).length;
    const buktiPct = Math.round((buktiTerpenuhi / buktiChecks.length) * 100);
    const skorAdminAcuan = (adminRes && adminRes.terisi > 0) ? adminRes.pct : buktiPct;

    // E. Hitung Indikasi Skor Kinerja Data (0–100) & Predikat Sejauh Ini
    const komponenSkor = [];
    // 1. Pilar Administrasi / Perangkat (bobot 30)
    komponenSkor.push({ weight: 30, score: skorAdminAcuan });

    // 2. Pilar Ketuntasan Nilai Murid (bobot 35, bila ada data nilai)
    if (akademik.pctTuntasKKTP !== null) {
        komponenSkor.push({ weight: 35, score: akademik.pctTuntasKKTP });
    }

    // 3. Pilar Tren & Konsistensi Penilaian (bobot 20, bila ada data nilai)
    if (akademik.jumlahSesi > 0) {
        const trenScore = akademik.trenStatus === 'naik'
            ? Math.min(100, 88 + Math.min(12, Math.round(akademik.trenDelta * 2)))
            : (akademik.trenStatus === 'stabil' ? 82 : (akademik.trenStatus === 'awal' ? 76 : Math.max(45, 70 + Math.round(akademik.trenDelta * 2))));
        const sesiScore = Math.min(100, Math.round((akademik.jumlahSesi / 4) * 100));
        komponenSkor.push({ weight: 20, score: Math.round(trenScore * 0.6 + sesiScore * 0.4) });
    }

    // 4. Pilar Kehadiran Guru (bobot 15, bila ada presensi GTK)
    if (kehadiranGuruPct !== null) {
        komponenSkor.push({ weight: 15, score: kehadiranGuruPct });
    }

    const totalWeight = komponenSkor.reduce((a, b) => a + b.weight, 0);
    const skorDataKeseluruhan = totalWeight > 0
        ? Math.round(komponenSkor.reduce((a, b) => a + (b.score * b.weight), 0) / totalWeight)
        : 0;
    const predikatSejauhIni = totalWeight > 0
        ? ksSup47GetPredikatInfo(skorDataKeseluruhan)
        : ksSup47GetPredikatInfo(null);

    // F. Bangun Temuan Otomatis (Kekuatan, Hal Perlu Diperbaiki & Saran Konkret)
    const kekuatan = [];
    const perbaikan = [];
    const saran = [];

    // 1. Evaluasi Ketuntasan Nilai & Tren Murid
    if (akademik.jumlahSesi === 0) {
        perbaikan.push('Belum terdapat data penilaian akademik (2.3 Penilaian) maupun asesmen online yang terekam pada akun guru.');
        saran.push('Segera rekam hasil asesmen formatif dan sumatif peserta didik pada menu 2.3 Penilaian Akademik agar perkembangan belajar murid dapat dipantau.');
    } else {
        if (akademik.pctTuntasKKTP >= 85) {
            kekuatan.push(`Ketuntasan belajar murid sangat baik (${akademik.pctTuntasKKTP}% tuntas KKTP ≥ ${akademik.kktp} dengan rata-rata ${sup47FormatDec(akademik.rataRataNilai)}).`);
        } else if (akademik.pctTuntasKKTP >= 70) {
            kekuatan.push(`Mayoritas peserta didik telah mencapai ketuntasan belajar (${akademik.pctTuntasKKTP}% tuntas KKTP ≥ ${akademik.kktp}).`);
            if (akademik.siswaBelumTuntasCount > 0) {
                perbaikan.push(`Masih terdapat ${akademik.siswaBelumTuntasCount} peserta didik yang rata-rata nilainya di bawah KKTP (${akademik.kktp}).`);
                saran.push(`Laksanakan pembelajaran remedial terfokus dan pengelompokan bimbingan bagi ${akademik.siswaBelumTuntasCount} siswa yang belum mencapai KKTP.`);
            }
        } else {
            perbaikan.push(`Tingkat ketuntasan belajar masih rendah (${akademik.pctTuntasKKTP}% tuntas; ${akademik.siswaBelumTuntasCount} dari ${akademik.jumlahSiswaDinilai} murid di bawah KKTP ${akademik.kktp}).`);
            saran.push('Lakukan evaluasi metode mengajar, sederhanakan media ajar konkret, serta susun jadwal pendampingan remedial terstruktur untuk menaikkan ketuntasan belajar.');
        }

        if (akademik.trenStatus === 'naik') {
            kekuatan.push(`Tren nilai peserta didik meningkat +${sup47FormatDec(akademik.trenDelta)} poin (${sup47FormatDec(akademik.avgParuhAwal)} → ${sup47FormatDec(akademik.avgParuhAkhir)}).`);
        } else if (akademik.trenStatus === 'turun') {
            perbaikan.push(`Terdeteksi tren penurunan rata-rata nilai sebesar ${sup47FormatDec(Math.abs(akademik.trenDelta))} poin (${sup47FormatDec(akademik.avgParuhAwal)} → ${sup47FormatDec(akademik.avgParuhAkhir)}).`);
            saran.push('Identifikasi materi terakhir yang menyebabkan penurunan skor murid, lakukan asesmen diagnostik singkat, dan terapkan umpan balik langsung di kelas.');
        }

        if (akademik.siswaPerluPerhatian.length > 0) {
            const contohNama = akademik.siswaPerluPerhatian.slice(0, 3).map(x => x.nama).join(', ');
            perbaikan.push(`Terdapat ${akademik.siswaPerluPerhatian.length} siswa masuk kategori perlu perhatian khusus (antara lain: ${contohNama}).`);
            saran.push(`Berikan perhatian individual dan komunikasikan progres belajar dengan orang tua dari ${contohNama}${akademik.siswaPerluPerhatian.length > 3 ? ' dkk.' : ''}.`);
        }

        if (akademik.jumlahSesi < 3) {
            perbaikan.push(`Frekuensi perekaman penilaian baru ${akademik.jumlahSesi} sesi sehingga analisis perkembangan jangka panjang belum optimal.`);
            saran.push('Tingkatkan konsistensi asesmen formatif berkala minimal setiap akhir lingkup materi.');
        }
    }

    // 2. Evaluasi Perangkat, RPM, Prota, Prosem & Berkas Supervisi
    const dokKurang = [];
    if (jmlProta === 0) dokKurang.push('Program Tahunan (Prota)');
    if (jmlProsem === 0) dokKurang.push('Program Semester (Prosem)');
    if (jmlRpmSistem + jmlPerangkatUpload === 0) dokKurang.push('Modul Ajar / RPM');
    if (jmlFotoUpload + jmlBerkasSupervisi === 0) dokKurang.push('Foto Kegiatan / Berkas Supervisi');

    if (dokKurang.length === 0) {
        kekuatan.push(`Kelengkapan administrasi perangkat sangat baik (Prota, Prosem, ${jmlRpmSistem + jmlPerangkatUpload} RPM/Perangkat, serta dokumentasi telah tersedia).`);
    } else {
        perbaikan.push(`Perangkat pembelajaran berikut belum tersedia/disetor: ${dokKurang.join(', ')}.`);
        saran.push(`Lengkapi dan unggah ${dokKurang.join(', ')} melalui halaman setor guru atau lengkapi penyusunan modul di menu 2.2 RPM.`);
    }

    if (jmlRevisiPerangkat > 0) {
        perbaikan.push(`Masih ada ${jmlRevisiPerangkat} dokumen perangkat yang berstatus "Perlu Revisi" dari Kepala Sekolah.`);
        saran.push('Segera tindak lanjuti catatan revisi perangkat ajar dan unggah versi perbaikan sebelum evaluasi akhir semester.');
    }

    // 3. Evaluasi Jadwal & Presensi Siswa
    if (jmlSlotJadwal === 0) {
        perbaikan.push('Jadwal pelajaran (1.2 Jadwal) belum terisi atau belum tersinkron.');
        saran.push('Lengkapi jadwal pelajaran mingguan pada menu 1.2 Jadwal agar pemantauan keterlaksanaan pembelajaran berjalan tertib.');
    } else {
        kekuatan.push(`Jadwal pelajaran sudah tersusun rapi (${jmlSlotJadwal} sesi pelajaran aktif).`);
    }

    if (!teacherObj.isMapel) {
        if (jmlHariPresensiSiswa === 0) {
            perbaikan.push('Catatan presensi harian peserta didik (2.1 Presensi) belum mulai direkam.');
            saran.push('Biasakan mengisi presensi harian murid setiap pagi di menu 2.1 Presensi untuk mendukung deteksi dini ketidakhadiran (EWS).');
        } else {
            kekuatan.push(`Pencatatan presensi harian peserta didik berjalan aktif (${jmlHariPresensiSiswa} hari tercatat).`);
        }
    }

    // 4. Evaluasi Kehadiran Guru (Tahap 39)
    if (kehadiranGuruPct !== null) {
        if (kehadiranGuruPct >= 90) {
            kekuatan.push(`Kedisiplinan kehadiran guru sangat baik (${kehadiranGuruPct}% dari ${hariEfektifGuru} hari efektif).`);
        } else if (kehadiranGuruPct < 80) {
            perbaikan.push(`Persentase kehadiran guru masih di bawah target ideal (${kehadiranGuruPct}% dari ${hariEfektifGuru} hari efektif).`);
            saran.push('Tingkatkan kedisiplinan kehadiran dan ketepatan waktu klik presensi harian guru di Dashboard setiap pagi.');
        }
    }

    if (saran.length === 0) {
        saran.push('Pertahankan kualitas perencanaan, konsistensi penilaian, dan praktik pembelajaran mendalam; bagikan praktik baik kepada rekan guru pada forum Hari Belajar Guru.');
    }

    // Rekomendasi skor bantu per autoKey untuk Rubrik Administrasi
    const autoScores = {
        kaldik:   hasKaldikSekolah ? 4 : 2,
        prota:    jmlProta > 0 ? 4 : 0,
        prosem:   jmlProsem > 0 ? 4 : 0,
        cp:       hasCpSekolah ? 4 : 2,
        rpm:      (jmlRpmSistem + jmlPerangkatUpload) >= 3 ? 4 : ((jmlRpmSistem + jmlPerangkatUpload) > 0 ? 3 : 0),
        jadwal:   jmlSlotJadwal >= 4 ? 4 : (jmlSlotJadwal > 0 ? 3 : 0),
        presensi: teacherObj.isMapel ? (akademik.jumlahSesi > 0 ? 3 : 2) : (jmlHariPresensiSiswa >= 5 ? 4 : (jmlHariPresensiSiswa > 0 ? 3 : 0)),
        nilai:    akademik.jumlahSesi >= 3 ? 4 : (akademik.jumlahSesi > 0 ? 3 : 0),
        remedial: akademik.jumlahSesi > 0 ? (akademik.pctTuntasKKTP >= 85 ? 4 : 2) : 0,
        media:    (jmlFotoUpload + jmlBerkasSupervisi) >= 2 ? 4 : ((jmlFotoUpload + jmlBerkasSupervisi) > 0 ? 3 : 1)
    };

    return {
        akademik,
        bukti: {
            hasKaldikSekolah,
            hasCpSekolah,
            jmlProta,
            jmlProsem,
            jmlPerangkatUpload,
            jmlRpmSistem,
            jmlFotoUpload,
            jmlBerkasSupervisi,
            jmlSlotJadwal,
            jmlHariPresensiSiswa,
            buktiTerpenuhi,
            buktiTotal: buktiChecks.length,
            buktiPct
        },
        kehadiranGuruPct,
        hariEfektifGuru,
        totalAktivitasLog,
        adminRes,
        skorAdminAcuan,
        skorDataKeseluruhan,
        predikatSejauhIni,
        kekuatan,
        perbaikan,
        saran,
        autoScores
    };
}
window.ksSup47AnalyzeTeacherData = ksSup47AnalyzeTeacherData;

// =========================================================
// 3. RENDER SUB-TAB 3: PENILAIAN ADMINISTRASI & OBSERVASI DATA
// =========================================================
function ksSupBuildTabPenilaianHTML(sess, ctx, store, teachers) {
    if (!teachers || teachers.length === 0) {
        return `
            <section class="ks-pf-card">
                <div class="ks-pf-empty-box" style="padding:28px;">
                    Belum ada akun Guru Kelas atau Guru Mapel aktif pada <strong>${sup47Esc(ctx.school.nama)}</strong>.
                </div>
            </section>
        `;
    }

    const st = window._ksSup47State;
    if (!st.selectedTeacherId || !teachers.some(t => t.id === st.selectedTeacherId)) {
        st.selectedTeacherId = teachers[0].id;
        st.editAdmin = false;
        st.editObs = false;
        st.draftScores = null;
    }

    const t = teachers.find(x => x.id === st.selectedTeacherId) || teachers[0];
    const rubrikList = ksSup47GetRubrikList(store);
    const savedRec = store.adminScores?.[t.id] || {};
    const diag = ksSup47AnalyzeTeacherData(t, ctx, store);

    const activeScores = st.editAdmin
        ? (st.draftScores || { ...(savedRec.scores || {}) })
        : (savedRec.scores || {});
    const scoreSummary = ksSup47ComputeAdminScore(rubrikList, activeScores);
    const adminLocked = Boolean(savedRec.locked && savedRec.updatedAt);
    const obsLocked = Boolean(savedRec.obsLocked && savedRec.obsUpdatedAt);

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    // A. PEMILIH GURU CEPAT (CHIPS)
    const pickerHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>👨‍🏫 Pilih Guru untuk Penilaian Administrasi & Observasi</h3>
                    </div>
                    <p>Klik nama guru di bawah untuk menilai kelengkapan administrasinya sekaligus melihat diagnosis observasi otomatis dari data halaman guru.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-outline" onclick="ksSup47BukaModalRubrik()">
                        ⚙️ Kelola / Tambah Aspek Rubrik (${rubrikList.length})
                    </button>
                    <button type="button" class="ks-btn-primary" onclick="ksSup47CetakLembar()">
                        🖨️ Cetak Lembar Supervisi
                    </button>
                </div>
            </div>

            <div class="ks-sup47-teacher-pills">
                ${teachers.map(g => {
                    const gRec = store.adminScores?.[g.id] || {};
                    const gAdmOk = Boolean(gRec.locked && gRec.updatedAt);
                    const gObsOk = Boolean(gRec.obsLocked && gRec.obsUpdatedAt);
                    const isSel = g.id === t.id;
                    return `
                        <button type="button"
                            class="ks-sup47-tpill ${isSel ? 'active' : ''}"
                            onclick="ksSup47PilihGuru('${sup47Esc(g.id)}')">
                            <strong>${sup47Esc(g.nama)}</strong>
                            <small>${sup47Esc(g.tugasLabel)}</small>
                            <div class="ks-sup47-tpill-tags">
                                <span class="${gAdmOk ? 'ok' : ''}">${gAdmOk ? '✓ Admin' : '○ Admin'}</span>
                                <span class="${gObsOk ? 'ok' : ''}">${gObsOk ? '✓ Obs' : '○ Obs'}</span>
                            </div>
                        </button>
                    `;
                }).join('')}
            </div>
        </section>
    `;

    // B. PITA IDENTITAS GURU AKTIF + TOMBOL PANTAU & BERKAS
    const teacherBannerHTML = `
        <section class="ks-sup47-active-bar no-print">
            <div>
                <div class="ks-gtk-name-row">
                    <h3 style="margin:0; font-size:1.05rem;">${sup47Esc(t.nama)}</h3>
                    <span class="ks-gtk-kat-pill ${t.isMapel ? 'kat-gm' : 'kat-gk'}">${sup47Esc(t.kategoriLabel)}</span>
                    ${t.schedule?.tanggal ? `<span class="ks-pd42-fu-pill st-dipantau">🗓️ Jadwal: ${sup47Esc(supFormatTanggalPanjang(t.schedule.tanggal))}</span>` : ''}
                </div>
                <div class="ks-gtk-subline" style="margin-top:3px;">
                    <span><strong>${sup47Esc(t.tugasLabel)}</strong></span>
                    <span>• ${t.files.length} berkas supervisi masuk</span>
                    <span>• ${diag.bukti.jmlRpmSistem + diag.bukti.jmlPerangkatUpload} RPM/Perangkat</span>
                </div>
            </div>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
                <button type="button" class="btn-sm btn-soft-neutral" onclick="ksSupLihatFolderGuru('${sup47Esc(t.id)}')">
                    📂 Berkas Supervisi (${t.files.length})
                </button>
                <button type="button" class="ks-gtk-btn-monitor" style="padding:6px 12px; font-size:0.78rem;"
                    onclick="mulaiPantauGuruDariKepsek('${sup47Esc(t.id)}')">
                    👁️ Pantau Halaman Guru
                </button>
            </div>
        </section>
    `;

    // C. BAGIAN 1: PENILAIAN ADMINISTRASI PEMBELAJARAN (RUBRIK 0-4, SIMPAN & KUNCI)
    const adminSectionHTML = `
        <section class="ks-pf-card ${st.editAdmin ? 'is-editing-card' : ''}" style="margin-bottom:18px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📋 1. Penilaian Administrasi Pembelajaran</h3>
                        ${st.editAdmin
                            ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Penilaian</span>`
                            : (adminLocked
                                ? `<span class="ks-pf-lock-badge is-locked">🔒 Terkunci • Disimpan ${sup47Esc(sup47FormatWaktu(savedRec.updatedAt))}</span>`
                                : `<span class="ks-pf-lock-badge is-empty">📝 Belum Dinilai</span>`)}
                    </div>
                    <p>Skala penilaian: <strong>0</strong> = Tidak Ada • <strong>1</strong> = Kurang • <strong>2</strong> = Cukup • <strong>3</strong> = Baik • <strong>4</strong> = Sangat Baik. Anda dapat menambah/mengubah indikator lewat tombol Kelola Aspek Rubrik.</p>
                </div>

                <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
                    <div class="ks-sup47-score-pill ${scoreSummary.predikat.cls}">
                        <span>Skor Administrasi</span>
                        <strong>${scoreSummary.terisi > 0 ? scoreSummary.pct + '%' : '—'}</strong>
                        <small>${scoreSummary.terisi > 0 ? `${scoreSummary.predikat.label} (${scoreSummary.total}/${scoreSummary.maxScore})` : 'Belum diisi'}</small>
                    </div>
                    ${!st.editAdmin ? `
                        <button type="button" class="ks-pf-edit-btn no-print" onclick="ksSup47StartEditAdmin()">
                            ✏️ ${adminLocked ? 'Edit Penilaian' : 'Mulai Menilai'}
                        </button>
                    ` : ''}
                </div>
            </div>

            ${st.editAdmin ? `
                <form onsubmit="ksSup47SimpanAdmin(event)">
                    <div class="ks-sup47-assist-bar">
                        <span>🤖 <strong>Asisten Deteksi Bukti:</strong> Sistem mendeteksi <strong>${diag.bukti.buktiTerpenuhi}/${diag.bukti.buktiTotal}</strong> bukti perangkat guru di aplikasi.</span>
                        <button type="button" class="btn-sm btn-soft-primary" onclick="ksSup47TerapkanSkorOtomatis()">
                            ✨ Bantu Isi Skor Awal dari Bukti Sistem
                        </button>
                    </div>

                    <div class="table-responsive">
                        <table class="data-table ks-sup47-rubrik-table">
                            <thead>
                                <tr>
                                    <th style="width:36px;" class="col-center">No</th>
                                    <th style="min-width:250px;">Aspek Administrasi Pembelajaran</th>
                                    <th style="width:270px;" class="col-center">Skor (0 – 4)</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rubrikList.map((aspek, idx) => {
                                    const curVal = activeScores[aspek.id] !== undefined && activeScores[aspek.id] !== '' ? Number(activeScores[aspek.id]) : null;
                                    const autoHint = aspek.autoKey ? ksSup47BuildBuktiHintText(aspek.autoKey, diag) : '';
                                    return `
                                        <tr>
                                            <td class="col-center">${idx + 1}</td>
                                            <td>
                                                <strong>${sup47Esc(aspek.nama)}</strong>
                                                ${aspek.deskripsi ? `<div class="siswa-cell-sub">${sup47Esc(aspek.deskripsi)}</div>` : ''}
                                                ${autoHint ? `<div class="ks-sup47-bukti-hint">🔎 ${sup47Esc(autoHint)}</div>` : ''}
                                            </td>
                                            <td class="col-center">
                                                <div class="ks-sup47-scale-group">
                                                    ${KS_SUP47_SCALE_LABELS.map(sc => `
                                                        <button type="button"
                                                            class="ks-sup47-scale-btn ${curVal === sc.val ? 'active sc-' + sc.val : ''}"
                                                            title="${sc.val} = ${sc.label}"
                                                            onclick="ksSup47SetDraftScore('${sup47Esc(aspek.id)}', ${sc.val})">
                                                            ${sc.val}
                                                        </button>
                                                    `).join('')}
                                                </div>
                                                <div class="siswa-cell-sub" style="margin-top:3px;">
                                                    ${curVal !== null ? KS_SUP47_SCALE_LABELS[curVal].label : 'Pilih skor'}
                                                </div>
                                            </td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>

                    <div class="form-group" style="margin-top:14px;">
                        <label for="sup47-adm-catatan">Catatan Telaah Administrasi Kepala Sekolah (Opsional)</label>
                        <textarea id="sup47-adm-catatan" class="form-control" rows="2"
                            placeholder="Contoh: Prota, Prosem, dan RPM sudah lengkap; perlu melampirkan lembar analisis remedial.">${sup47Esc(savedRec.catatanAdmin || '')}</textarea>
                    </div>

                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksSup47CancelEditAdmin()">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Penilaian Administrasi</button>
                    </div>
                </form>
            ` : `
                ${scoreSummary.terisi === 0 ? `
                    <div class="ks-pf-empty-box" style="padding:20px;">
                        Penilaian administrasi pembelajaran untuk <strong>${sup47Esc(t.nama)}</strong> belum dilakukan.
                        Klik <strong>✏️ Mulai Menilai</strong> di kanan atas (tersedia asisten deteksi otomatis bukti sistem).
                    </div>
                ` : `
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th style="width:36px;" class="col-center">No</th>
                                    <th>Aspek Administrasi Pembelajaran</th>
                                    <th style="width:80px;" class="col-center">Skor</th>
                                    <th style="width:125px;" class="col-center">Keterangan</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${rubrikList.map((aspek, idx) => {
                                    const v = activeScores[aspek.id];
                                    const hasV = v !== undefined && v !== null && v !== '';
                                    const num = hasV ? Number(v) : 0;
                                    const lbl = hasV ? (KS_SUP47_SCALE_LABELS[num]?.label || '-') : 'Belum dinilai';
                                    return `
                                        <tr>
                                            <td class="col-center">${idx + 1}</td>
                                            <td>
                                                <strong>${sup47Esc(aspek.nama)}</strong>
                                                ${aspek.deskripsi ? `<div class="siswa-cell-sub">${sup47Esc(aspek.deskripsi)}</div>` : ''}
                                            </td>
                                            <td class="col-center"><strong>${hasV ? num + ' / 4' : '—'}</strong></td>
                                            <td class="col-center">
                                                <span class="ks-sup47-lvl-pill lv-${hasV ? num : 'x'}">${sup47Esc(lbl)}</span>
                                            </td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                    ${savedRec.catatanAdmin ? `
                        <div class="ks-pkg-note-preview" style="margin-top:12px;">
                            <span><strong>📝 Catatan Telaah Administrasi:</strong> ${sup47Esc(savedRec.catatanAdmin)}</span>
                        </div>
                    ` : ''}
                `}
            `}
        </section>
    `;

    // D. BAGIAN 2: OBSERVASI KEGIATAN PEMBELAJARAN BERBASIS DATA GURU
    const obsSectionHTML = `
        <section class="ks-pf-card ${st.editObs ? 'is-editing-card' : ''}">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🔍 2. Observasi Kegiatan Pembelajaran (Diagnosis Berbasis Data Guru)</h3>
                        ${st.editObs
                            ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Edit Catatan Observasi</span>`
                            : (obsLocked
                                ? `<span class="ks-pf-lock-badge is-locked">🔒 Observasi Terkunci • ${sup47Esc(sup47FormatWaktu(savedRec.obsUpdatedAt))}</span>`
                                : `<span class="ks-pf-lock-badge is-empty">📊 Analisis Data Otomatis Aktif</span>`)}
                    </div>
                    <p>Menarik seluruh data nyata dari halaman guru (nilai murid, KKTP, tren, perangkat/RPM, presensi & kehadiran) untuk memunculkan predikat sejauh ini, poin perbaikan, dan rekomendasi saran.</p>
                </div>

                <div class="ks-sup47-score-pill ${diag.predikatSejauhIni.cls}">
                    <span>Predikat Sejauh Ini (Data)</span>
                    <strong>${diag.skorDataKeseluruhan}</strong>
                    <small>${sup47Esc(diag.predikatSejauhIni.label)} (${sup47Esc(diag.predikatSejauhIni.range)})</small>
                </div>
            </div>

            <!-- 4 Metrik Data Nyata Guru -->
            <div class="ks-pkg-metrics-grid" style="margin-bottom:14px;">
                <div class="ks-pkg-metric">
                    <label>Ketuntasan Nilai Murid (KKTP ≥ ${diag.akademik.kktp})</label>
                    <strong style="${diag.akademik.pctTuntasKKTP !== null && diag.akademik.pctTuntasKKTP >= 75 ? 'color:#059669;' : 'color:#b45309;'}">
                        ${diag.akademik.pctTuntasKKTP !== null ? diag.akademik.pctTuntasKKTP + '%' : '—'}
                    </strong>
                    <small>${diag.akademik.jumlahSesi > 0 ? `Rata2 ${sup47FormatDec(diag.akademik.rataRataNilai)} • ${diag.akademik.jumlahSesi} sesi` : 'Belum ada data nilai'}</small>
                </div>

                <div class="ks-pkg-metric">
                    <label>Tren Perkembangan Murid</label>
                    <strong>
                        ${diag.akademik.trenStatus === 'naik' ? `📈 Naik +${sup47FormatDec(diag.akademik.trenDelta)}` :
                          (diag.akademik.trenStatus === 'turun' ? `📉 Turun ${sup47FormatDec(diag.akademik.trenDelta)}` :
                          (diag.akademik.trenStatus === 'stabil' ? '➡️ Stabil' : '—'))}
                    </strong>
                    <small>${diag.akademik.siswaPerluPerhatian.length > 0 ? `⚠️ ${diag.akademik.siswaPerluPerhatian.length} siswa perlu perhatian` : 'Tidak ada siswa penurunan tajam'}</small>
                </div>

                <div class="ks-pkg-metric">
                    <label>Perangkat & Aktivitas Kelas</label>
                    <strong>${diag.bukti.buktiTerpenuhi} / ${diag.bukti.buktiTotal} Bukti</strong>
                    <small>RPM:${diag.bukti.jmlRpmSistem + diag.bukti.jmlPerangkatUpload} • Prota:${diag.bukti.jmlProta} • Prosem:${diag.bukti.jmlProsem}</small>
                </div>

                <div class="ks-pkg-metric">
                    <label>Kehadiran Guru (Tahap 39)</label>
                    <strong>${diag.kehadiranGuruPct !== null ? diag.kehadiranGuruPct + '%' : '—'}</strong>
                    <small>${diag.kehadiranGuruPct !== null ? `${diag.hariEfektifGuru} hari efektif • ${diag.totalAktivitasLog} log` : 'Belum ada catatan presensi GTK'}</small>
                </div>
            </div>

            <!-- 3 Panel Diagnosis Otomatis: Kekuatan, Hal Perlu Diperbaiki, Saran Otomatis -->
            <div class="ks-sup47-diag-grid">
                <div class="ks-sup47-diag-box box-good">
                    <h4>✅ Kekuatan & Capaian Baik (Dari Data)</h4>
                    ${diag.kekuatan.length === 0 ? `<p class="ks-pf-empty-txt" style="margin:0;">Belum cukup data untuk menyimpulkan kekuatan utama guru.</p>` : `
                        <ul>${diag.kekuatan.map(k => `<li>${sup47Esc(k)}</li>`).join('')}</ul>
                    `}
                </div>

                <div class="ks-sup47-diag-box box-warn">
                    <h4>⚠️ Temuan: Apa yang Perlu Diperbaiki</h4>
                    ${diag.perbaikan.length === 0 ? `<p style="margin:0; color:#166534; font-size:0.82rem;">✓ Seluruh indikator data utama berada dalam kondisi baik.</p>` : `
                        <ul>${diag.perbaikan.map(p => `<li>${sup47Esc(p)}</li>`).join('')}</ul>
                    `}
                </div>
            </div>

            <div class="ks-sup47-diag-box box-saran" style="margin-top:12px;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                    <h4 style="margin:0;">💡 Rekomendasi Saran Otomatis Sistem</h4>
                    ${!st.editObs ? `
                        <button type="button" class="btn-sm btn-soft-primary no-print" onclick="ksSup47StartEditObs(true)">
                            📥 Adopsi ke Catatan Observasi Resmi
                        </button>
                    ` : ''}
                </div>
                <ol>${diag.saran.map(sr => `<li>${sup47Esc(sr)}</li>`).join('')}</ol>
            </div>

            <!-- Form / Tampilan Terkunci Catatan Observasi Kelas Kepala Sekolah -->
            <div class="ks-pf-subbox" style="margin-top:14px; ${obsLocked && !st.editObs ? 'background:#f0fdf4; border-color:#86efac;' : ''}">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:10px;">
                    <div class="ks-pf-subbox-title" style="margin:0;">
                        ✍️ Catatan Observasi Pelaksanaan Pembelajaran & Saran Resmi Kepala Sekolah
                    </div>
                    ${!st.editObs ? `
                        <button type="button" class="ks-pf-edit-btn no-print" onclick="ksSup47StartEditObs(false)">
                            ✏️ ${obsLocked ? 'Edit Observasi' : 'Isi Catatan Observasi'}
                        </button>
                    ` : ''}
                </div>

                ${st.editObs ? `
                    <form onsubmit="ksSup47SimpanObs(event)">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sup47-obs-skor">Skor Observasi Pelaksanaan di Kelas (0–100) *</label>
                                <input type="number" id="sup47-obs-skor" class="form-control" min="0" max="100"
                                    value="${sup47Esc(savedRec.obsSkorKelas !== undefined && savedRec.obsSkorKelas !== '' ? savedRec.obsSkorKelas : diag.skorDataKeseluruhan)}" required>
                                <span class="field-hint">Bawaan diisi otomatis dari skor data (${diag.skorDataKeseluruhan}); sesuaikan dengan pengamatan langsung di kelas.</span>
                            </div>
                            <div class="form-group">
                                <label for="sup47-obs-tgl">Tanggal Observasi Kelas</label>
                                <input type="date" id="sup47-obs-tgl" class="form-control"
                                    value="${sup47Esc(savedRec.obsTanggal || t.schedule?.tanggal || supTodayStr())}">
                            </div>
                        </div>

                        <div class="form-group">
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;">
                                <label for="sup47-obs-perbaikan" style="margin:0;">Hal yang Perlu Diperbaiki *</label>
                                <button type="button" class="ks-kur45-link-inline" onclick="ksSup47IsiOtomatisFormObs()">
                                    📥 Isi Otomatis dari Diagnosis Data
                                </button>
                            </div>
                            <textarea id="sup47-obs-perbaikan" class="form-control" rows="3" required
                                placeholder="Tuliskan poin perbaikan dari pengamatan kelas dan temuan data guru...">${sup47Esc(savedRec.obsPerbaikan || '')}</textarea>
                        </div>

                        <div class="form-group">
                            <label for="sup47-obs-saran">Saran & Tindak Lanjut Pembinaan *</label>
                            <textarea id="sup47-obs-saran" class="form-control" rows="3" required
                                placeholder="Tuliskan saran konkret yang perlu dilakukan guru...">${sup47Esc(savedRec.obsSaran || '')}</textarea>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label for="sup47-obs-apresiasi">Apresiasi / Praktik Baik yang Sudah Tampak</label>
                            <textarea id="sup47-obs-apresiasi" class="form-control" rows="2"
                                placeholder="Contoh: Pengelolaan kelas kondusif, murid aktif berdiskusi kelompok.">${sup47Esc(savedRec.obsApresiasi || '')}</textarea>
                        </div>

                        <div class="ks-pf-form-actions">
                            <button type="button" class="ks-btn-outline" onclick="ksSup47CancelEditObs()">Batal</button>
                            <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Catatan Observasi</button>
                        </div>
                    </form>
                ` : (obsLocked ? `
                    <div class="ks-pkg-eval-doc">
                        <p><strong>Skor Observasi Kelas:</strong> ${sup47Esc(savedRec.obsSkorKelas)} / 100 (${sup47Esc(ksSup47GetPredikatInfo(savedRec.obsSkorKelas).label)}) • Tanggal: ${sup47Esc(typeof supFormatTanggalPanjang === 'function' ? supFormatTanggalPanjang(savedRec.obsTanggal) : (savedRec.obsTanggal || '-'))}</p>
                        ${savedRec.obsApresiasi ? `<p><strong>Apresiasi / Praktik Baik:</strong> ${sup47Esc(savedRec.obsApresiasi)}</p>` : ''}
                        <p><strong>Hal yang Perlu Diperbaiki:</strong><br>${sup47Esc(savedRec.obsPerbaikan).replace(/\n/g, '<br>')}</p>
                        <p><strong>Saran & Tindak Lanjut:</strong><br>${sup47Esc(savedRec.obsSaran).replace(/\n/g, '<br>')}</p>
                    </div>
                ` : `
                    <p style="margin:0; font-size:0.83rem; color:#64748b;">
                        Belum ada catatan observasi resmi yang dikunci untuk <strong>${sup47Esc(t.nama)}</strong>.
                        Klik <strong>📥 Adopsi ke Catatan Observasi Resmi</strong> di atas atau <strong>✏️ Isi Catatan Observasi</strong> untuk menyimpannya (otomatis terhubung ke Penilaian Kinerja Akhir Tahap 48).
                    </p>
                `)}
            </div>
        </section>
    `;

    // E. KEPALA & TANDA TANGAN KHUSUS CETAK
    const printHeadHTML = `
        <div class="ks-pf-print-head">
            <h1>LEMBAR PENILAIAN ADMINISTRASI & OBSERVASI SUPERVISI AKADEMIK</h1>
            <h2>${sup47Esc(ctx.school.nama)} (NPSN: ${sup47Esc(ctx.school.npsn)})</h2>
            <p>Guru Disupervisi: <strong>${sup47Esc(t.nama)}</strong> (${sup47Esc(t.tugasLabel)}) • Periode: ${sup47Esc(store.config.periode)}</p>
        </div>
    `;

    const printSignHTML = `
        <div class="ks-sup47-print-dual-sign ks-pd42-print-only">
            <div>
                <p>Guru yang Disupervisi,</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${sup47Esc(t.nama)}</strong>
            </div>
            <div>
                <p>Kepala ${sup47Esc(ctx.school.nama)},</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${sup47Esc(syncedKepsek.nama)}</strong>
            </div>
        </div>
    `;

    return pickerHTML + teacherBannerHTML + printHeadHTML + adminSectionHTML + obsSectionHTML + printSignHTML;
}

function ksSup47BuildBuktiHintText(autoKey, diag) {
    const b = diag.bukti;
    const a = diag.akademik;
    if (autoKey === 'kaldik')   return b.hasKaldikSekolah ? 'Kaldik sekolah sudah terunggah di Kurikulum.' : 'Kaldik sekolah belum diunggah.';
    if (autoKey === 'prota')    return b.jmlProta > 0 ? `Tersedia ${b.jmlProta} file Prota yang disetor guru.` : 'Guru belum menyetor file Prota.';
    if (autoKey === 'prosem')   return b.jmlProsem > 0 ? `Tersedia ${b.jmlProsem} file Prosem yang disetor guru.` : 'Guru belum menyetor file Prosem.';
    if (autoKey === 'cp')       return b.hasCpSekolah ? 'Bank CP sekolah telah terisi.' : 'Bank CP sekolah belum diisi.';
    if (autoKey === 'rpm')      return `Terdeteksi ${b.jmlRpmSistem} RPM (2.2) & ${b.jmlPerangkatUpload} file perangkat.`;
    if (autoKey === 'jadwal')   return b.jmlSlotJadwal > 0 ? `Terdeteksi ${b.jmlSlotJadwal} slot jadwal aktif.` : 'Jadwal pelajaran belum diisi.';
    if (autoKey === 'presensi') return b.jmlHariPresensiSiswa > 0 ? `Tercatat ${b.jmlHariPresensiSiswa} hari presensi siswa.` : 'Presensi siswa belum terekam.';
    if (autoKey === 'nilai')    return a.jumlahSesi > 0 ? `${a.jumlahSesi} sesi nilai • Ketuntasan KKTP ${a.pctTuntasKKTP}%.` : 'Belum ada data penilaian siswa.';
    if (autoKey === 'remedial') return a.siswaBelumTuntasCount > 0 ? `${a.siswaBelumTuntasCount} siswa di bawah KKTP memerlukan remedial.` : 'Tidak ada siswa di bawah KKTP.';
    if (autoKey === 'media')    return `Tersedia ${b.jmlFotoUpload} foto kegiatan & ${b.jmlBerkasSupervisi} berkas supervisi.`;
    return '';
}

// =========================================================
// 4. AKSI PENILAIAN ADMINISTRASI & OBSERVASI (SIMPAN & KUNCI)
// =========================================================
function ksSup47PilihGuru(teacherId) {
    window._ksSup47State.selectedTeacherId = teacherId;
    window._ksSup47State.editAdmin = false;
    window._ksSup47State.editObs = false;
    window._ksSup47State.draftScores = null;
    if (typeof ksSupRefreshUI === 'function') ksSupRefreshUI();
}

function ksSup47StartEditAdmin() {
    if (!window._ksSupLastCtx) return;
    const { ctx } = window._ksSupLastCtx;
    const store = ksSupGetSchoolStore(ctx.school.id);
    const tid = window._ksSup47State.selectedTeacherId;
    const saved = store.adminScores?.[tid] || {};
    window._ksSup47State.draftScores = { ...(saved.scores || {}) };
    window._ksSup47State.editAdmin = true;
    if (typeof ksSupRefreshUI === 'function') ksSupRefreshUI();
}

function ksSup47CancelEditAdmin() {
    window._ksSup47State.editAdmin = false;
    window._ksSup47State.draftScores = null;
    if (typeof ksSupRefreshUI === 'function') ksSupRefreshUI();
}

function ksSup47SetDraftScore(aspekId, val) {
    if (!window._ksSup47State.draftScores) window._ksSup47State.draftScores = {};
    window._ksSup47State.draftScores[aspekId] = val;
    if (typeof ksSupRefreshUI === 'function') ksSupRefreshUI();
}

function ksSup47TerapkanSkorOtomatis() {
    if (!window._ksSupLastCtx) return;
    const { ctx } = window._ksSupLastCtx;
    const { store, teachers } = ksSupGetSchoolTeachers(ctx);
    const t = teachers.find(x => x.id === window._ksSup47State.selectedTeacherId);
    if (!t) return;

    const rubrikList = ksSup47GetRubrikList(store);
    const diag = ksSup47AnalyzeTeacherData(t, ctx, store);
    if (!window._ksSup47State.draftScores) window._ksSup47State.draftScores = {};

    rubrikList.forEach(aspek => {
        if (aspek.autoKey && diag.autoScores[aspek.autoKey] !== undefined) {
            window._ksSup47State.draftScores[aspek.id] = diag.autoScores[aspek.autoKey];
        } else if (window._ksSup47State.draftScores[aspek.id] === undefined) {
            window._ksSup47State.draftScores[aspek.id] = 3;
        }
    });

    if (typeof showToast === 'function') {
        showToast('✨ Skor awal diisi otomatis dari bukti sistem. Anda tetap dapat menyesuaikan tiap baris sebelum menyimpan.', 'info');
    }
    if (typeof ksSupRefreshUI === 'function') ksSupRefreshUI();
}

function ksSup47SimpanAdmin(event) {
    event.preventDefault();
    if (!window._ksSupLastCtx) return;
    const { sess, ctx } = window._ksSupLastCtx;
    const tid = window._ksSup47State.selectedTeacherId;
    if (!tid) return;

    const store = ksSupGetSchoolStore(ctx.school.id);
    const rubrikList = ksSup47GetRubrikList(store);
    const scores = window._ksSup47State.draftScores || {};
    const summary = ksSup47ComputeAdminScore(rubrikList, scores);

    if (summary.terisi === 0) {
        if (typeof showToast === 'function') showToast('Pilih minimal satu skor aspek administrasi terlebih dahulu.', 'warning');
        return;
    }

    const prev = store.adminScores?.[tid] || {};
    store.adminScores[tid] = {
        ...prev,
        scores: { ...scores },
        pct: summary.pct,
        predikatAdmin: summary.predikat.label,
        catatanAdmin: (document.getElementById('sup47-adm-catatan')?.value || '').trim(),
        locked: true,
        updatedAt: new Date().toISOString()
    };

    ksSupSaveSchoolStore(ctx.school.id, store);
    window._ksSup47State.editAdmin = false;
    window._ksSup47State.draftScores = null;

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Simpan Penilaian Administrasi', 'Portal Kepala Sekolah', `Skor administrasi ${summary.pct}% (${summary.predikat.label})`, sess);
    }
    if (typeof showToast === 'function') showToast(`🔒 Penilaian administrasi (${summary.pct}% • ${summary.predikat.label}) disimpan & dikunci.`, 'success');
    if (typeof ksSupRefreshUI === 'function') ksSupRefreshUI();
}

function ksSup47StartEditObs(autoAdopt = false) {
    window._ksSup47State.editObs = true;
    if (typeof ksSupRefreshUI === 'function') ksSupRefreshUI();
    if (autoAdopt) {
        setTimeout(ksSup47IsiOtomatisFormObs, 50);
    }
}

function ksSup47CancelEditObs() {
    window._ksSup47State.editObs = false;
    if (typeof ksSupRefreshUI === 'function') ksSupRefreshUI();
}

function ksSup47IsiOtomatisFormObs() {
    if (!window._ksSupLastCtx) return;
    const { ctx } = window._ksSupLastCtx;
    const { store, teachers } = ksSupGetSchoolTeachers(ctx);
    const t = teachers.find(x => x.id === window._ksSup47State.selectedTeacherId);
    if (!t) return;

    const diag = ksSup47AnalyzeTeacherData(t, ctx, store);
    const elPerbaikan = document.getElementById('sup47-obs-perbaikan');
    const elSaran = document.getElementById('sup47-obs-saran');
    const elApresiasi = document.getElementById('sup47-obs-apresiasi');
    const elSkor = document.getElementById('sup47-obs-skor');

    if (elSkor) elSkor.value = diag.skorDataKeseluruhan;
    if (elPerbaikan) {
        elPerbaikan.value = diag.perbaikan.length > 0
            ? diag.perbaikan.map((p, i) => `${i + 1}. ${p}`).join('\n')
            : 'Seluruh indikator utama berada dalam kategori baik; pertahankan konsistensi pelaksanaan pembelajaran.';
    }
    if (elSaran) {
        elSaran.value = diag.saran.map((s, i) => `${i + 1}. ${s}`).join('\n');
    }
    if (elApresiasi && diag.kekuatan.length > 0) {
        elApresiasi.value = diag.kekuatan.join(' ');
    }
    if (typeof showToast === 'function') showToast('📥 Temuan perbaikan & saran otomatis telah disalin ke form observasi.', 'info');
}

function ksSup47SimpanObs(event) {
    event.preventDefault();
    if (!window._ksSupLastCtx) return;
    const { sess, ctx } = window._ksSupLastCtx;
    const tid = window._ksSup47State.selectedTeacherId;
    if (!tid) return;

    const store = ksSupGetSchoolStore(ctx.school.id);
    const prev = store.adminScores?.[tid] || {};
    const skorObs = Math.max(0, Math.min(100, Number(document.getElementById('sup47-obs-skor')?.value || 0)));

    store.adminScores[tid] = {
        ...prev,
        obsSkorKelas: skorObs,
        obsTanggal:   document.getElementById('sup47-obs-tgl')?.value || supTodayStr(),
        obsPerbaikan: (document.getElementById('sup47-obs-perbaikan')?.value || '').trim(),
        obsSaran:     (document.getElementById('sup47-obs-saran')?.value || '').trim(),
        obsApresiasi: (document.getElementById('sup47-obs-apresiasi')?.value || '').trim(),
        obsLocked:    true,
        obsUpdatedAt: new Date().toISOString()
    };

    ksSupSaveSchoolStore(ctx.school.id, store);
    window._ksSup47State.editObs = false;

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Simpan Observasi Supervisi', 'Portal Kepala Sekolah', `Skor observasi ${skorObs} (${ksSup47GetPredikatInfo(skorObs).label})`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Catatan observasi & saran perbaikan berhasil disimpan dan dikunci.', 'success');
    if (typeof ksSupRefreshUI === 'function') ksSupRefreshUI();
}

function ksSup47CetakLembar() {
    if (window._ksSup47State.editAdmin || window._ksSup47State.editObs) {
        if (typeof showToast === 'function') showToast('Simpan atau batalkan bagian yang sedang diedit terlebih dahulu sebelum mencetak.', 'warning');
        return;
    }
    window.print();
}

// =========================================================
// 5. MODAL KELOLA RUBRIK ADMINISTRASI (EDIT / HAPUS / TAMBAH MANUAL)
// =========================================================
function ksSup47BukaModalRubrik() {
    if (!window._ksSupLastCtx) return;
    const { ctx } = window._ksSupLastCtx;
    const store = ksSupGetSchoolStore(ctx.school.id);
    window._ksSup47State.rubrikDraft = ksSup47GetRubrikList(store).map(x => ({ ...x }));
    ksSup47RenderModalRubrik();
}

function ksSup47SyncRubrikDraftFromDOM() {
    const rows = document.querySelectorAll('#sup47-rubrik-rows .ks-sup47-rub-row');
    if (!rows.length) return window._ksSup47State.rubrikDraft || [];
    window._ksSup47State.rubrikDraft = Array.from(rows).map((r, i) => ({
        id:        r.dataset.id || ('adm_custom_' + Date.now() + '_' + i),
        nama:      (r.querySelector('.rub-in-nama')?.value || '').trim(),
        deskripsi: (r.querySelector('.rub-in-desc')?.value || '').trim(),
        autoKey:   r.dataset.autokey || ''
    }));
    return window._ksSup47State.rubrikDraft;
}

function ksSup47RenderModalRubrik() {
    const root = document.getElementById('ks-sup-modal-root');
    if (!root) return;
    const draft = Array.isArray(window._ksSup47State.rubrikDraft) ? window._ksSup47State.rubrikDraft : [];

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksSupTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 680px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">KUSTOMISASI RUBRIK SEKOLAH</span>
                        <h3>⚙️ Kelola Aspek Penilaian Administrasi (${draft.length})</h3>
                        <p>Ubah indikator bawaan, hapus aspek yang tidak diperlukan, atau tambahkan aspek penilaian manual sesuai kebutuhan sekolah Anda.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSupTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksSup47SimpanRubrik(event)">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-struktur-toolbar">
                            <button type="button" class="btn-sm btn-soft-success" onclick="ksSup47TambahAspekRubrik()">
                                + Tambah Aspek Manual
                            </button>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="ksSup47ResetRubrikDefault()">
                                ↺ Kembalikan 10 Aspek Standar
                            </button>
                        </div>

                        <div id="sup47-rubrik-rows" class="ks-pf-str-edit-list">
                            ${draft.map((r, idx) => `
                                <div class="ks-sup47-rub-row" data-id="${sup47Esc(r.id)}" data-autokey="${sup47Esc(r.autoKey || '')}">
                                    <span class="ks-sup47-rub-num">${idx + 1}</span>
                                    <div style="flex:1; display:flex; flex-direction:column; gap:5px;">
                                        <input type="text" class="form-control rub-in-nama" placeholder="Nama Aspek Penilaian *" value="${sup47Esc(r.nama)}" required>
                                        <input type="text" class="form-control rub-in-desc" placeholder="Deskripsi / indikator singkat (opsional)" value="${sup47Esc(r.deskripsi || '')}" style="font-size:0.78rem;">
                                    </div>
                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Aspek" onclick="ksSup47HapusAspekRubrik(${idx})" ${draft.length <= 1 ? 'disabled' : ''}>✕</button>
                                </div>
                            `).join('')}
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksSupTutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan & Kunci Rubrik Sekolah</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksSup47TambahAspekRubrik() {
    const list = ksSup47SyncRubrikDraftFromDOM();
    list.push({
        id: 'adm_custom_' + Date.now(),
        nama: '',
        deskripsi: '',
        autoKey: ''
    });
    ksSup47RenderModalRubrik();
}

function ksSup47HapusAspekRubrik(idx) {
    const list = ksSup47SyncRubrikDraftFromDOM();
    if (list.length <= 1) return;
    list.splice(idx, 1);
    ksSup47RenderModalRubrik();
}

function ksSup47ResetRubrikDefault() {
    if (!confirm('Kembalikan daftar aspek ke 10 indikator standar Kurikulum Merdeka SD?')) return;
    window._ksSup47State.rubrikDraft = KS_SUP47_DEFAULT_RUBRIK.map(x => ({ ...x }));
    ksSup47RenderModalRubrik();
}

function ksSup47SimpanRubrik(event) {
    event.preventDefault();
    if (!window._ksSupLastCtx) return;
    const { ctx } = window._ksSupLastCtx;
    const items = ksSup47SyncRubrikDraftFromDOM().filter(x => x.nama);
    if (items.length === 0) return;

    const store = ksSupGetSchoolStore(ctx.school.id);
    store.rubrikAspek = items;
    ksSupSaveSchoolStore(ctx.school.id, store);
    window._ksSup47State.rubrikDraft = null;
    if (typeof ksSupTutupModal === 'function') ksSupTutupModal();
    if (typeof showToast === 'function') showToast(`🔒 Rubrik administrasi (${items.length} aspek) berhasil disimpan.`, 'success');
    if (typeof ksSupRefreshUI === 'function') ksSupRefreshUI();
}

// =========================================================
// 6. DAFTARKAN SUB-TAB 3 KE HALAMAN SUPERVISI AKADEMIK
// =========================================================
window.KEPSEK_SUP_TAB_RENDERERS = window.KEPSEK_SUP_TAB_RENDERERS || {};
window.KEPSEK_SUP_TAB_RENDERERS.penilaian = function (sess, ctx, store, teachers) {
    return ksSupBuildTabPenilaianHTML(sess, ctx, store, teachers);
};