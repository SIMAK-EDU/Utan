/* =========================================================
   TAHAP 54: MESIN PINDAI TEMUAN OTOMATIS LINTAS 6 MODUL,
   ANALISIS AKAR MASALAH 5-FAKTOR, REKOMENDASI PERBAIKAN,
   PELACAK RTL (SINKRON DASHBOARD GURU) & LAPORAN MONEV OTOMATIS
   ========================================================= */

const KS_MV54_FAKTOR_AKAR = [
    { code: 'SDM / Kompetensi',            desc: 'Kapasitas pelaksana, pemahaman kurikulum, atau kebutuhan pelatihan/HBG.' },
    { code: 'Waktu / Penjadwalan',         desc: 'Bentrok agenda, durasi terlalu sempit, atau manajemen waktu kurang efektif.' },
    { code: 'Sarana / Media / Anggaran',   desc: 'Keterbatasan alat peraga, fasilitas pendukung, atau dukungan biaya.' },
    { code: 'Perencanaan / SOP',           desc: 'Target kurang terukur, alur kerja belum jelas, atau indikator belum rinci.' },
    { code: 'Partisipasi / Koordinasi',    desc: 'Kurangnya keterlibatan tim pendukung, komunikasi wali kelas, atau orang tua.' }
];

const KS_MV54_SUMBER_MODUL = [
    'Program Kerja Sekolah',
    'Kurikulum & Administrasi',
    'Supervisi Akademik',
    'Capaian Belajar & Peserta Didik',
    'Kehadiran & Kedisiplinan GTK',
    'Observasi Lapangan / Umum'
];

const KS_MV54_URGENSI = {
    kritis: { code: 'kritis', label: 'Kritis', cls: 'mv54-urg-kritis', ico: '🔴' },
    tinggi: { code: 'tinggi', label: 'Tinggi', cls: 'mv54-urg-tinggi', ico: '🟠' },
    sedang: { code: 'sedang', label: 'Sedang', cls: 'mv54-urg-sedang', ico: '🔵' }
};

const KS_MV54_RTL_STATUS = {
    belum:               { code: 'belum',               label: 'Belum Dikerjakan',    cls: 'pk-st-belum',    ico: '⏳' },
    proses:              { code: 'proses',              label: 'Sedang Dikerjakan',   cls: 'pk-st-berjalan', ico: '🔄' },
    menunggu_verifikasi: { code: 'menunggu_verifikasi', label: 'Menunggu Verifikasi', cls: 'pk-st-verify',   ico: '📨' },
    selesai:             { code: 'selesai',             label: 'Selesai Terverifikasi', cls: 'pk-st-selesai', ico: '✅' }
};

window._ksMv54State = {
    // Sub-Tab 3
    findingSearch: '',
    findingFilterSumber: 'all',
    findingFilterUrgensi: 'all',
    pendingFindingFile: null,
    // Sub-Tab 4
    rtlSearch: '',
    rtlFilterStatus: 'all',
    rtlFilterPicId: 'all',
    // Modal Guru Dashboard
    guruPendingRtlFile: null,
    guruActiveRtlId: ''
};

// =========================================================
// 1. HELPER ESCAPE, TANGGAL & DRAF REKOMENDASI CERDAS
// =========================================================
function mv54Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function mv54TodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function mv54AddDays(days = 14) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function mv54FormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof mvFormatTanggal === 'function') return mvFormatTanggal(dateStr);
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    return dateStr;
}

function mv54FormatWaktu(isoStr) {
    if (!isoStr) return '';
    if (typeof mvFormatWaktu === 'function') return mvFormatWaktu(isoStr);
    return String(isoStr).slice(0, 16);
}

function mv54BuildSmartRecommendation(sumber, faktor, judulTemuan = '') {
    const f = String(faktor || '');
    const s = String(sumber || '');

    if (s.includes('Capaian Belajar')) {
        if (f.includes('SDM')) return 'Agendakan bedah strategi pembelajaran terdiferensiasi dan penyusunan instrumen remedial pada sesi Hari Belajar Guru (HBG) bersama wali kelas terkait.';
        if (f.includes('Partisipasi')) return 'Lakukan koordinasi wali kelas dan pemanggilan orang tua murid yang masuk radar EWS untuk menyusun komitmen pendampingan belajar di rumah.';
        return 'Tetapkan jadwal jam tambahan remedial terfokus untuk siswa di bawah KKTP serta pantau grafik perkembangan nilai tiap 2 minggu melalui Profil 360°.';
    }
    if (s.includes('Kurikulum')) {
        if (f.includes('Waktu')) return 'Lakukan penataan ulang jadwal pelajaran lintas rombel bersama Guru Kelas dan Guru Mapel agar seluruh bentrok jam mengajar terselesaikan.';
        return 'Tetapkan batas waktu penyetoran perangkat (Prota, Prosem, RPM) melalui link setor guru dan lakukan pendampingan penyusunan pada forum HBG sekolah.';
    }
    if (s.includes('Supervisi')) {
        return 'Segera jadwalkan supervisi akademik bagi guru yang belum tersupervisi serta lakukan coaching/pendampingan klinis pasca-observasi bagi guru berpredikat Cukup/Kurang.';
    }
    if (s.includes('Kehadiran')) {
        return 'Lakukan pembinaan kedisiplinan secara persuasif, aktifkan pengingat presensi harian setiap pagi, serta evaluasi kendala kehadiran bersama GTK terkait.';
    }
    if (f.includes('Sarana')) {
        return 'Inventarisasi kebutuhan media/sarana minimal yang mendesak, optimalkan pemanfaatan bahan kontekstual lingkungan sekolah, dan usulkan pada prioritas anggaran berikutnya.';
    }
    if (f.includes('Perencanaan')) {
        return 'Perjelas kembali tahapan indikator keberhasilan, bagi peran anggota tim pendukung secara tertulis, dan tetapkan target mingguan yang terukur bersama PIC.';
    }
    if (f.includes('Waktu')) {
        return 'Lakukan penjadwalan ulang target penyelesaian yang realistis dengan pemantauan progres mingguan (logbook dan unggahan bukti fisik) bersama Kepala Sekolah.';
    }
    return `Lakukan evaluasi bersama penanggung jawab terkait "${judulTemuan || 'temuan ini'}", tetapkan langkah korektif terukur beserta bukti dukungnya dalam 2 minggu ke depan.`;
}

// =========================================================
// 2. MESIN PINDAI TEMUAN OTOMATIS LINTAS 6 MODUL (AUTO-AUDIT)
// =========================================================
function ksMv54RunAutoAudit(pack) {
    const detected = [];
    const cfg = pack.cfg;
    const raw = pack.auditRaw || {};

    // 1. Audit Program Kerja (Terlambat, Tanpa Bukti, Kritis, Skor Monev/CIPP Rendah)
    (pack.programs || []).forEach(p => {
        const m = p.metrics;
        if (m.isOverdue) {
            detected.push({
                autoKey: `proker_late_${p.id}`,
                sumber: 'Program Kerja Sekolah',
                urgensi: Math.abs(m.daysLeft) >= 7 ? 'kritis' : 'tinggi',
                judul: `Program "${p.nama}" melewati jadwal ${Math.abs(m.daysLeft)} hari`,
                buktiData: `PIC: ${p.picNameLive} • Realisasi baru ${m.progress}% • Indikator ${m.indTercapai}/${m.indTotal} • Tenggat ${mv54FormatTanggal(p.tanggalSelesai)}`,
                faktor: 'Waktu / Penjadwalan',
                analisis: `Pelaksanaan program tertinggal dari target selesai sehingga berisiko tidak tuntas pada ${cfg.periode}.`,
                dampak: 'Menurunkan persentase realisasi RKT/RKS sekolah.',
                rekomendasi: `Koordinasikan percepatan dengan ${p.picNameLive}, pecah sisa indikator menjadi target mingguan, dan tetapkan jadwal evaluasi ulang.`,
                suggestedPicId: p.picId || '__kepsek__',
                relatedProgId: p.id
            });
        }
        if (p.noEvidenceFlag) {
            detected.push({
                autoKey: `proker_noev_${p.id}`,
                sumber: 'Program Kerja Sekolah',
                urgensi: 'tinggi',
                judul: `Program "${p.nama}" belum memiliki bukti dokumentasi (No-Evidence)`,
                buktiData: `PIC: ${p.picNameLive} • Progres tercatat ${m.progress}% namun 0 file bukti dan 0 logbook.`,
                faktor: 'Perencanaan / SOP',
                analisis: 'Pelaksanaan lapangan belum disertai perekaman logbook dan pengunggahan bukti fisik sehingga akuntabilitas kegiatan belum terverifikasi.',
                dampak: 'Status ketercapaian tertahan dan lemah saat audit pengawas/akreditasi.',
                rekomendasi: `Instruksikan ${p.picNameLive} segera mengunggah minimal 2 foto kegiatan atau dokumen pendukung melalui Ruang Kerja Program Guru.`,
                suggestedPicId: p.picId || '__kepsek__',
                relatedProgId: p.id
            });
        }
        if (p.evalRec?.locked && Number(p.evalRec.pct) < 60) {
            detected.push({
                autoKey: `proker_cipp_low_${p.id}`,
                sumber: 'Program Kerja Sekolah',
                urgensi: 'kritis',
                judul: `Hasil Evaluasi CIPP "${p.nama}" rendah (${p.evalRec.pct}%)`,
                buktiData: `Predikat CIPP: ${p.evalRec.predikat} • PIC: ${p.picNameLive}`,
                faktor: 'Perencanaan / SOP',
                analisis: p.evalRec.kesimpulan || 'Desain dan dampak program belum memenuhi standar keberhasilan sekolah.',
                dampak: 'Program belum memberi dampak optimal bagi mutu satuan pendidikan.',
                rekomendasi: 'Lakukan redesain mekanisme program sebelum diusulkan kembali pada RKS semester berikutnya.',
                suggestedPicId: p.picId || '__kepsek__',
                relatedProgId: p.id
            });
        }
    });

    // 2. Audit Kurikulum & Administrasi
    if (!raw.hasKsp || !raw.hasKaldik) {
        const kurang = [!raw.hasKsp ? 'Dokumen Kurikulum (KSP)' : '', !raw.hasKaldik ? 'Kalender Pendidikan (Kaldik)' : ''].filter(Boolean).join(' & ');
        detected.push({
            autoKey: 'kur_dok_inti',
            sumber: 'Kurikulum & Administrasi',
            urgensi: 'tinggi',
            judul: `${kurang} belum diunggah di Portal Kurikulum`,
            buktiData: `KSP: ${raw.hasKsp ? 'Tersedia' : 'Kosong'} • Kaldik: ${raw.hasKaldik ? 'Tersedia' : 'Kosong'} • Bank CP: ${raw.jmlCp} entri`,
            faktor: 'Perencanaan / SOP',
            analisis: 'Dokumen acuan resmi kurikulum satuan pendidikan belum terarsip secara digital pada portal.',
            dampak: 'Guru dan Kepala Sekolah belum memiliki rujukan kalender & kurikulum terpadu di satu sistem.',
            rekomendasi: `Segera unggah file resmi ${kurang} (PDF/DOCX) pada halaman Kurikulum dan Pembelajaran.`,
            suggestedPicId: '__kepsek__'
        });
    }

    if (raw.conflictCount > 0) {
        detected.push({
            autoKey: 'kur_bentrok_jadwal',
            sumber: 'Kurikulum & Administrasi',
            urgensi: 'kritis',
            judul: `Terdeteksi ${raw.conflictCount} bentrok jam mengajar pada Jadwal Pelajaran`,
            buktiData: `Detektor Jadwal menemukan ${raw.conflictCount} jadwal Guru Mapel/Kelas yang saling tumpang tindih.`,
            faktor: 'Waktu / Penjadwalan',
            analisis: 'Penyusunan jadwal antar-rombel belum disinkronkan khusus pada jam mengajar Guru Mata Pelajaran lintas kelas.',
            dampak: 'Mengganggu efektivitas jam tatap muka di kelas yang terjadwal bersamaan.',
            rekomendasi: 'Lakukan rapat penyelarasan jadwal pada tab Jadwal Pelajaran dan revisi slot yang ditandai merah.',
            suggestedPicId: '__kepsek__'
        });
    }

    const totalGuruAktif = (raw.activeTeachers || []).length;
    if (totalGuruAktif > 0) {
        const belumProta = totalGuruAktif - (raw.guruProtaCount || 0);
        const belumProsem = totalGuruAktif - (raw.guruProsemCount || 0);
        if (belumProta > 0 || belumProsem > 0) {
            detected.push({
                autoKey: 'kur_prota_prosem',
                sumber: 'Kurikulum & Administrasi',
                urgensi: (belumProta === totalGuruAktif && belumProsem === totalGuruAktif) ? 'tinggi' : 'sedang',
                judul: `Kepatuhan setor Prota/Prosem guru belum 100%`,
                buktiData: `Prota: ${raw.guruProtaCount}/${totalGuruAktif} guru • Prosem: ${raw.guruProsemCount}/${totalGuruAktif} guru • Perangkat: ${raw.guruPerangkatCount}/${totalGuruAktif} guru`,
                faktor: 'Perencanaan / SOP',
                analisis: 'Sebagian guru belum mengirimkan dokumen Program Tahunan dan Program Semester melalui link setor perangkat.',
                dampak: 'Kelengkapan administrasi pembelajaran sekolah belum utuh untuk kebutuhan supervisi & akreditasi.',
                rekomendasi: 'Bagikan ulang link setor khusus per guru via WhatsApp dan tetapkan tenggat pengumpulan dalam 7 hari kerja.',
                suggestedPicId: '__kepsek__'
            });
        }
    }

    // 3. Audit Supervisi Akademik
    if (raw.supTotalGuru > 0 && raw.supSudah < raw.supTotalGuru) {
        const belumSup = raw.supTotalGuru - raw.supSudah;
        detected.push({
            autoKey: 'sup_belum_tuntas',
            sumber: 'Supervisi Akademik',
            urgensi: belumSup >= Math.ceil(raw.supTotalGuru / 2) ? 'tinggi' : 'sedang',
            judul: `${belumSup} dari ${raw.supTotalGuru} guru belum selesai disupervisi`,
            buktiData: `Sudah disupervisi: ${raw.supSudah} • Sedang terjadwal: ${raw.supTerjadwal} • Belum tuntas: ${belumSup}`,
            faktor: 'Waktu / Penjadwalan',
            analisis: 'Siklus supervisi akademik (penjadwalan, penilaian administrasi, observasi, dan penetapan hasil) belum menjangkau seluruh guru.',
            dampak: 'Pembinaan kualitas pembelajaran antar-kelas belum merata.',
            rekomendasi: 'Lengkapi jadwal supervisi bagi seluruh guru tersisa dan terbitkan rapor hasil supervisi sebelum akhir semester.',
            suggestedPicId: '__kepsek__'
        });
    }

    if (raw.supCukupKurang > 0) {
        detected.push({
            autoKey: 'sup_predikat_rendah',
            sumber: 'Supervisi Akademik',
            urgensi: 'kritis',
            judul: `Terdapat ${raw.supCukupKurang} guru memperoleh predikat supervisi Cukup/Kurang`,
            buktiData: `Rata-rata skor supervisi sekolah: ${raw.supAvgSkor ?? '-'} • ${raw.supCukupKurang} guru memerlukan pembinaan klinis.`,
            faktor: 'SDM / Kompetensi',
            analisis: 'Ditemukan kesenjangan pada kesiapan perangkat ajar atau pelaksanaan pembelajaran aktif di kelas.',
            dampak: 'Berpotensi memengaruhi ketercapaian hasil belajar murid pada kelas/mapel yang diampu.',
            rekomendasi: 'Laksanakan pendampingan klinis individual dan praktik mengajar kolaboratif (peer teaching) pada agenda Hari Belajar Guru.',
            suggestedPicId: '__kepsek__'
        });
    }

    // 4. Audit Peserta Didik (KKTP & EWS)
    if (raw.pctTuntasKktp !== null && raw.pctTuntasKktp < cfg.ambangOptimal) {
        detected.push({
            autoKey: 'pd_kktp_rendah',
            sumber: 'Capaian Belajar & Peserta Didik',
            urgensi: raw.pctTuntasKktp < cfg.ambangPercepatan ? 'kritis' : 'tinggi',
            judul: `Ketuntasan belajar sekolah baru ${raw.pctTuntasKktp}% (di bawah target ${cfg.ambangOptimal}%)`,
            buktiData: `Rata-rata nilai sekolah: ${String(raw.avgNilaiSekolah ?? '-').replace('.', ',')} • Standar KKTP ≥ ${raw.kktp}`,
            faktor: 'SDM / Kompetensi',
            analisis: 'Masih terdapat cukup banyak peserta didik yang capaian rata-ratanya belum mencapai batas ketuntasan KKTP.',
            dampak: 'Menurunkan mutu akademik sekolah dan risiko ketertinggalan kompetensi dasar murid.',
            rekomendasi: 'Susun program penguatan literasi-numerasi dan pembelajaran remedial terstruktur berbasis daftar "Siswa Perlu Perhatian" pada PKG.',
            suggestedPicId: '__kepsek__'
        });
    }

    if (raw.totalEws > 0) {
        detected.push({
            autoKey: 'pd_ews_alert',
            sumber: 'Capaian Belajar & Peserta Didik',
            urgensi: raw.totalEws >= 5 ? 'kritis' : 'tinggi',
            judul: `${raw.totalEws} peserta didik masuk Radar Peringatan Dini (EWS)`,
            buktiData: `Total siswa sekolah: ${raw.totalSiswa} • Terdeteksi berisiko (Alpa tinggi / di bawah KKTP / penurunan nilai): ${raw.totalEws} siswa.`,
            faktor: 'Partisipasi / Koordinasi',
            analisis: 'Diperlukan deteksi penyebab ketidakhadiran maupun penurunan skor murid melalui sinergi wali kelas dan orang tua.',
            dampak: 'Berisiko terhadap kelanjutan belajar dan prestasi peserta didik jika tidak segera ditangani.',
            rekomendasi: 'Koordinasikan wali kelas untuk melakukan pendampingan individual, kunjungan/komunikasi orang tua, dan catat pada Buku Pembinaan.',
            suggestedPicId: '__kepsek__'
        });
    }

    // 5. Audit Kehadiran GTK & Siswa
    if (raw.gtkHadirPct !== null && raw.gtkHadirPct < 85) {
        detected.push({
            autoKey: 'gtk_hadir_rendah',
            sumber: 'Kehadiran & Kedisiplinan GTK',
            urgensi: raw.gtkHadirPct < 75 ? 'kritis' : 'tinggi',
            judul: `Rata-rata kehadiran efektif GTK baru ${raw.gtkHadirPct}%`,
            buktiData: `Dihitung dari ${raw.gtkHariEfektif} hari kerja efektif pada Manajemen GTK (Tahap 39).`,
            faktor: 'Partisipasi / Koordinasi',
            analisis: 'Tingkat kehadiran tercatat masih rendah atau sebagian guru belum rutin menekan tombol presensi harian di Dashboard.',
            dampak: 'Mengganggu kelancaran layanan pembelajaran serta akurasi data kedisiplinan sekolah.',
            rekomendasi: 'Evaluasi rekap kehadiran GTK per individu, konfirmasi log aktivitas sistem, dan tegakkan disiplin presensi harian pagi.',
            suggestedPicId: '__kepsek__'
        });
    }

    return detected;
}

// =========================================================
// 3. RENDER SUB-TAB 3: TEMUAN, ANALISIS MASALAH & REKOMENDASI
// =========================================================
function ksMonevBuildTabTemuanHTML(sess, ctx, pack) {
    const store = pack.store;
    const st = window._ksMv54State;
    const findings = Array.isArray(store.findings) ? store.findings : [];
    const rtlList = Array.isArray(store.rtlList) ? store.rtlList : [];

    const autoDetected = ksMv54RunAutoAudit(pack);
    const existingAutoKeys = new Set(findings.map(f => f.autoKey).filter(Boolean));
    const unpromotedCount = autoDetected.filter(a => !existingAutoKeys.has(a.autoKey)).length;

    const q = (st.findingSearch || '').trim().toLowerCase();
    const filtered = findings.filter(f => {
        if (st.findingFilterSumber !== 'all' && f.sumber !== st.findingFilterSumber) return false;
        if (st.findingFilterUrgensi !== 'all' && f.urgensi !== st.findingFilterUrgensi) return false;
        if (q) {
            const hay = `${f.judul} ${f.sumber} ${f.faktor} ${f.analisis} ${f.rekomendasi} ${f.buktiData || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const jmlKritis = findings.filter(f => f.urgensi === 'kritis').length;
    const jmlSudahRtl = findings.filter(f => rtlList.some(r => r.findingId === f.id)).length;

    // A. PANEL HASIL PINDAI OTOMATIS LINTAS 6 MODUL
    const autoAuditHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🔎 Mesin Pindai Temuan Otomatis Lintas 6 Modul</h3>
                        <span class="ks-pf-lock-badge ${unpromotedCount > 0 ? 'is-editing' : 'is-locked'}">
                            ${autoDetected.length} Terdeteksi • ${unpromotedCount} Belum Diangkat
                        </span>
                    </div>
                    <p>Memindai data nyata dari Program Kerja, Kurikulum, Supervisi, Peserta Didik/EWS, dan Kehadiran GTK agar setiap temuan Monev memiliki bukti objektif.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-outline" onclick="ksMv54RefreshAudit()">
                        🔄 Pindai Ulang Data
                    </button>
                    <button type="button" class="ks-btn-primary" onclick="ksMv54BukaModalTemuan('', null)">
                        + Tambah Temuan Manual
                    </button>
                </div>
            </div>

            ${autoDetected.length === 0 ? `
                <div class="ks-kur44-clean-banner" style="margin-bottom:0;">
                    ✅ <strong>Hasil Audit Sistem Bersih:</strong> Tidak ditemukan pelanggaran tenggat, bentrok jadwal, maupun kesenjangan mutu kritis lintas modul saat ini. Anda tetap dapat mencatat temuan observasi lapangan lewat tombol <strong>+ Tambah Temuan Manual</strong>.
                </div>
            ` : `
                <div class="ks-mv54-auto-grid">
                    ${autoDetected.map((item, idx) => {
                        const already = existingAutoKeys.has(item.autoKey);
                        const uMeta = KS_MV54_URGENSI[item.urgensi] || KS_MV54_URGENSI.sedang;
                        return `
                            <article class="ks-mv54-auto-card ${already ? 'is-promoted' : ''} urg-${uMeta.code}">
                                <div class="ks-mv54-auto-top">
                                    <span class="ks-mv54-urg-pill ${uMeta.cls}">${uMeta.ico} ${uMeta.label}</span>
                                    <span class="ks-group-chip">${mv54Esc(item.sumber)}</span>
                                </div>
                                <h4>${mv54Esc(item.judul)}</h4>
                                <p class="ks-mv54-auto-ev">📊 ${mv54Esc(item.buktiData)}</p>
                                <div class="ks-mv54-auto-foot">
                                    <span class="siswa-cell-sub">Akar: ${mv54Esc(item.faktor)}</span>
                                    ${already
                                        ? `<span class="ks-active-pill">✓ Sudah Jadi Temuan</span>`
                                        : `<button type="button" class="btn-sm btn-soft-primary" onclick="ksMv54AngkatTemuanOtomatis(${idx})">+ Angkat ke Temuan Resmi</button>`}
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>
    `;
    window._ksMv54LastAutoDetected = autoDetected;

    // B. DAFTAR TEMUAN RESMI, ANALISIS AKAR MASALAH & REKOMENDASI PERBAIKAN
    const findingsListHTML = `
        <section class="ks-gtk-toolbar-card no-print">
            <div class="ks-gtk-filter-row">
                <input type="text" class="form-control ks-gtk-search ks-mv54-fsearch"
                    placeholder="🔍 Cari judul temuan, akar masalah, atau rekomendasi perbaikan..."
                    value="${mv54Esc(st.findingSearch)}"
                    oninput="ksMv54SetFilter('findingSearch', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksMv54SetFilter('findingFilterSumber', this.value)">
                    <option value="all" ${st.findingFilterSumber === 'all' ? 'selected' : ''}>Semua Sumber Modul (${findings.length})</option>
                    ${KS_MV54_SUMBER_MODUL.map(s => `<option value="${mv54Esc(s)}" ${st.findingFilterSumber === s ? 'selected' : ''}>${mv54Esc(s)}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:190px;" onchange="ksMv54SetFilter('findingFilterUrgensi', this.value)">
                    <option value="all" ${st.findingFilterUrgensi === 'all' ? 'selected' : ''}>Semua Urgensi</option>
                    <option value="kritis" ${st.findingFilterUrgensi === 'kritis' ? 'selected' : ''}>🔴 Kritis (${jmlKritis})</option>
                    <option value="tinggi" ${st.findingFilterUrgensi === 'tinggi' ? 'selected' : ''}>🟠 Tinggi</option>
                    <option value="sedang" ${st.findingFilterUrgensi === 'sedang' ? 'selected' : ''}>🔵 Sedang</option>
                </select>
            </div>

            <div class="ks-gtk-info-strip">
                <span>📌 Tercatat <strong>${findings.length} Temuan Resmi</strong> (${jmlKritis} Kritis • <strong>${jmlSudahRtl}/${findings.length}</strong> sudah diturunkan menjadi Tindak Lanjut / RTL).</span>
            </div>
        </section>

        ${filtered.length === 0 ? `
            <section class="ks-pf-card">
                <div class="ks-pf-empty-box" style="padding:28px;">
                    ${findings.length === 0
                        ? 'Belum ada Temuan Resmi yang dikunci. Klik <strong>+ Angkat ke Temuan Resmi</strong> pada kartu audit otomatis di atas atau klik <strong>+ Tambah Temuan Manual</strong>.'
                        : 'Tidak ada temuan resmi yang cocok dengan filter pencarian Anda.'}
                </div>
            </section>
        ` : `
            <div class="ks-mv54-finding-stack">
                ${filtered.map((f, idx) => {
                    const uMeta = KS_MV54_URGENSI[f.urgensi] || KS_MV54_URGENSI.sedang;
                    const linkedRtls = rtlList.filter(r => r.findingId === f.id);
                    const hasRtl = linkedRtls.length > 0;

                    return `
                        <article class="ks-pf-card ks-mv54-finding-card urg-${uMeta.code}">
                            <div class="ks-pk49-card-head" style="margin-bottom:10px;">
                                <div>
                                    <div class="ks-gtk-name-row">
                                        <span class="ks-mv54-urg-pill ${uMeta.cls}">${uMeta.ico} Urgensi ${uMeta.label}</span>
                                        <span class="ks-group-chip">${mv54Esc(f.sumber)}</span>
                                        <span class="ks-pd42-cat-chip">Faktor: ${mv54Esc(f.faktor)}</span>
                                        <span class="ks-pf-lock-badge is-locked">🔒 Terkunci</span>
                                    </div>
                                    <h3 class="ks-pk49-card-title">${idx + 1}. ${mv54Esc(f.judul)}</h3>
                                    ${f.buktiData ? `<div class="siswa-cell-sub" style="color:#0369a1; font-weight:600;">📊 Bukti Data: ${mv54Esc(f.buktiData)}</div>` : ''}
                                </div>

                                <div>
                                    ${hasRtl
                                        ? `<span class="ks-active-pill">✓ ${linkedRtls.length} RTL Aktif</span>`
                                        : `<span class="ks-dev-pill">⏳ Belum Ada RTL</span>`}
                                </div>
                            </div>

                            <div class="ks-mv54-analysis-grid">
                                <div class="ks-mv54-an-box box-prob">
                                    <h5>🧩 Analisis Akar Permasalahan (${mv54Esc(f.faktor)})</h5>
                                    <p>${mv54Esc(f.analisis)}</p>
                                    ${f.dampak ? `<div class="siswa-cell-sub" style="margin-top:5px;"><strong>Dampak Mutu:</strong> ${mv54Esc(f.dampak)}</div>` : ''}
                                </div>
                                <div class="ks-mv54-an-box box-rec">
                                    <h5>💡 Rekomendasi Perbaikan</h5>
                                    <p>${mv54Esc(f.rekomendasi)}</p>
                                </div>
                            </div>

                            <div class="ks-gtk-card-foot no-print" style="margin-top:12px;">
                                <div class="ks-gtk-foot-info">
                                    <span>📅 ${mv54Esc(mv54FormatTanggal(f.tanggal))}</span>
                                    ${f.file?.fileId ? `
                                        <button type="button" class="btn-sm btn-soft-neutral"
                                            onclick="EduDocViewer.openModal('${mv54Esc(f.file.fileId)}', 'Bukti Temuan — ${mv54Esc(f.judul)}')">
                                            📎 Lihat Lampiran (${mv54Esc(f.file.name)})
                                        </button>
                                    ` : ''}
                                </div>

                                <div class="ks-gtk-foot-acts">
                                    <button type="button" class="ks-btn-primary" style="padding:6px 12px; font-size:0.79rem;"
                                        onclick="ksMv54BukaModalRtl('', '${mv54Esc(f.id)}')">
                                        🚀 ${hasRtl ? 'Tambah RTL Lagi' : 'Buat Tindak Lanjut (RTL)'}
                                    </button>
                                    <button type="button" class="btn-sm btn-soft-primary"
                                        onclick="ksMv54BukaModalTemuan('${mv54Esc(f.id)}', null)">
                                        ✏️ Edit
                                    </button>
                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Temuan"
                                        onclick="ksMv54HapusTemuan('${mv54Esc(f.id)}')">
                                        🗑️
                                    </button>
                                </div>
                            </div>
                        </article>
                    `;
                }).join('')}
            </div>
        `}
    `;

    return autoAuditHTML + findingsListHTML;
}

// =========================================================
// 4. MODAL TEMUAN, ANALISIS AKAR MASALAH & REKOMENDASI
// =========================================================
function ksMv54RefreshAudit() {
    if (typeof showToast === 'function') showToast('🔄 Pemindaian data lintas 6 modul selesai diperbarui.', 'info');
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
}

function ksMv54AngkatTemuanOtomatis(idx) {
    const arr = window._ksMv54LastAutoDetected || [];
    const preset = arr[idx];
    if (!preset) return;
    ksMv54BukaModalTemuan('', preset);
}

function ksMv54BukaModalTemuan(editId = '', presetObj = null) {
    if (!window._ksMonevLastCtx) return;
    const { ctx } = window._ksMonevLastCtx;
    const store = ksMonevGetSchoolStore(ctx.school.id);
    const cur = editId ? (store.findings || []).find(f => f.id === editId) : null;
    const src = cur || presetObj || {};

    window._ksMv54State.pendingFindingFile = null;
    const root = document.getElementById('ks-monev-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksMonevTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 650px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#fef3c7; color:#92400e;">TEMUAN, ANALISIS & REKOMENDASI MONEV</span>
                        <h3>${cur ? '✏️ Edit Temuan & Analisis' : (presetObj ? '🔎 Angkat Temuan Otomatis ke Arsip Resmi' : '📝 Tambah Temuan Monitoring Manual')}</h3>
                        <p>Analisis akar masalah menggunakan kerangka 5 faktor agar rekomendasi perbaikan tepat sasaran.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksMonevTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksMv54SimpanTemuan(event, '${mv54Esc(editId)}', '${mv54Esc(src.autoKey || '')}', '${mv54Esc(src.suggestedPicId || '')}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="mv54-f-sumber">Sumber / Lingkup Modul *</label>
                                <select id="mv54-f-sumber" class="form-control" required>
                                    ${KS_MV54_SUMBER_MODUL.map(s => `<option value="${mv54Esc(s)}" ${(src.sumber || KS_MV54_SUMBER_MODUL[0]) === s ? 'selected' : ''}>${mv54Esc(s)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="mv54-f-urg">Tingkat Urgensi *</label>
                                <select id="mv54-f-urg" class="form-control" required>
                                    <option value="kritis" ${(src.urgensi || 'tinggi') === 'kritis' ? 'selected' : ''}>🔴 Kritis (Segera)</option>
                                    <option value="tinggi" ${(src.urgensi || 'tinggi') === 'tinggi' ? 'selected' : ''}>🟠 Tinggi</option>
                                    <option value="sedang" ${src.urgensi === 'sedang' ? 'selected' : ''}>🔵 Sedang</option>
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="mv54-f-tgl">Tanggal Temuan *</label>
                                <input type="date" id="mv54-f-tgl" class="form-control" value="${mv54Esc(src.tanggal || mv54TodayStr())}" required>
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="mv54-f-judul">Uraian Temuan Hasil Monitoring *</label>
                            <input type="text" id="mv54-f-judul" class="form-control" required
                                placeholder="Contoh: Ketuntasan belajar Matematika Kelas IV baru 65%"
                                value="${mv54Esc(src.judul || '')}">
                        </div>

                        <div class="form-group">
                            <label for="mv54-f-bukti">Dasar Data / Bukti Faktual</label>
                            <input type="text" id="mv54-f-bukti" class="form-control"
                                placeholder="Contoh: Rekap nilai 2.3 Penilaian & Radar EWS menunjukkan 7 siswa di bawah KKTP 75"
                                value="${mv54Esc(src.buktiData || '')}">
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="mv54-f-faktor">Faktor Akar Masalah (5-Faktor) *</label>
                                <select id="mv54-f-faktor" class="form-control" required>
                                    ${KS_MV54_FAKTOR_AKAR.map(fk => `<option value="${mv54Esc(fk.code)}" ${(src.faktor || KS_MV54_FAKTOR_AKAR[0].code) === fk.code ? 'selected' : ''}>${mv54Esc(fk.code)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="mv54-f-dampak">Dampak terhadap Mutu Sekolah</label>
                                <input type="text" id="mv54-f-dampak" class="form-control"
                                    placeholder="Contoh: Menurunkan capaian kompetensi dasar murid"
                                    value="${mv54Esc(src.dampak || '')}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="mv54-f-analisis">Analisis Permasalahan (Mengapa Ini Terjadi?) *</label>
                            <textarea id="mv54-f-analisis" class="form-control" rows="2" required
                                placeholder="Jelaskan akar penyebab permasalahan berdasarkan data dan pengamatan...">${mv54Esc(src.analisis || '')}</textarea>
                        </div>

                        <div class="form-group">
                            <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:4px;">
                                <label for="mv54-f-rekom" style="margin:0;">Rekomendasi Perbaikan *</label>
                                <button type="button" class="ks-kur45-link-inline" onclick="ksMv54IsiDrafRekomendasi()">
                                    ✨ Buat Draf Rekomendasi Otomatis
                                </button>
                            </div>
                            <textarea id="mv54-f-rekom" class="form-control" rows="3" required
                                placeholder="Tuliskan solusi konkret yang dapat ditindaklanjuti menjadi RTL...">${mv54Esc(src.rekomendasi || '')}</textarea>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label>Lampiran Bukti Tambahan (Opsional — PDF, DOCX, JPG, PNG)</label>
                            <div class="ks-kur-dropzone" style="padding:11px;"
                                onclick="document.getElementById('mv54-f-file-in').click()">
                                <input type="file" id="mv54-f-file-in" accept=".pdf,.docx,.jpg,.jpeg,.png" style="display:none;"
                                    onchange="ksMv54PickFindingFile(this.files[0])">
                                <div id="mv54-f-file-lbl" class="ks-kur-dz-text" style="font-size:0.78rem;">
                                    ${cur?.file?.name
                                        ? `📎 Lampiran tersimpan: <strong>${mv54Esc(cur.file.name)}</strong> (klik untuk ganti)`
                                        : '📎 Klik untuk melampirkan foto atau dokumen bukti temuan (opsional)'}
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksMonevTutupModal()">Batal</button>
                        <button type="submit" id="btn-mv54-save-f" class="btn btn-primary">💾 Simpan & Kunci Temuan</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksMv54IsiDrafRekomendasi() {
    const sumber = document.getElementById('mv54-f-sumber')?.value || '';
    const faktor = document.getElementById('mv54-f-faktor')?.value || '';
    const judul = document.getElementById('mv54-f-judul')?.value || '';
    const el = document.getElementById('mv54-f-rekom');
    if (el) {
        el.value = mv54BuildSmartRecommendation(sumber, faktor, judul);
        if (typeof showToast === 'function') showToast('✨ Draf rekomendasi otomatis diisi sesuai sumber & akar masalah.', 'info');
    }
}

function ksMv54PickFindingFile(file) {
    if (!file || typeof EduFileVault === 'undefined') return;
    const check = EduFileVault.validateFile(file, ['pdf', 'docx', 'jpg', 'jpeg', 'png']);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    window._ksMv54State.pendingFindingFile = file;
    const lbl = document.getElementById('mv54-f-file-lbl');
    if (lbl) lbl.innerHTML = `<strong>✓ Siap dilampirkan:</strong> ${mv54Esc(file.name)} (${EduFileVault.formatSize(file.size)})`;
}

async function ksMv54SimpanTemuan(event, editId, autoKey, suggestedPicId) {
    event.preventDefault();
    if (!window._ksMonevLastCtx) return;
    const { sess, ctx } = window._ksMonevLastCtx;
    const store = ksMonevGetSchoolStore(ctx.school.id);
    if (!Array.isArray(store.findings)) store.findings = [];

    const btn = document.getElementById('btn-mv54-save-f');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan...'; }

    try {
        const idx = editId ? store.findings.findIndex(f => f.id === editId) : -1;
        const existing = idx !== -1 ? store.findings[idx] : null;
        let fileMeta = existing?.file || null;

        if (window._ksMv54State.pendingFindingFile && typeof EduFileVault !== 'undefined') {
            const oldId = fileMeta?.fileId || '';
            fileMeta = await EduFileVault.saveFile(window._ksMv54State.pendingFindingFile, {
                schoolId: ctx.school.id,
                category: 'monev_temuan'
            });
            if (oldId && oldId !== fileMeta.fileId) EduFileVault.deleteFile(oldId).catch(() => {});
        }

        const payload = {
            id:             existing?.id || ('mvf_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
            autoKey:        existing?.autoKey || autoKey || '',
            suggestedPicId: existing?.suggestedPicId || suggestedPicId || '',
            sumber:         document.getElementById('mv54-f-sumber')?.value || KS_MV54_SUMBER_MODUL[0],
            urgensi:        document.getElementById('mv54-f-urg')?.value || 'tinggi',
            tanggal:        document.getElementById('mv54-f-tgl')?.value || mv54TodayStr(),
            judul:          (document.getElementById('mv54-f-judul')?.value || '').trim(),
            buktiData:      (document.getElementById('mv54-f-bukti')?.value || '').trim(),
            faktor:         document.getElementById('mv54-f-faktor')?.value || KS_MV54_FAKTOR_AKAR[0].code,
            dampak:         (document.getElementById('mv54-f-dampak')?.value || '').trim(),
            analisis:       (document.getElementById('mv54-f-analisis')?.value || '').trim(),
            rekomendasi:    (document.getElementById('mv54-f-rekom')?.value || '').trim(),
            file:           fileMeta,
            locked:         true,
            updatedAt:      new Date().toISOString()
        };

        if (idx !== -1) store.findings[idx] = payload;
        else store.findings.unshift(payload);

        ksMonevSaveSchoolStore(ctx.school.id, store);
        window._ksMv54State.pendingFindingFile = null;
        if (typeof ksMonevTutupModal === 'function') ksMonevTutupModal();

        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Simpan Temuan Monev', 'Portal Kepala Sekolah', `${payload.judul} (${payload.faktor})`, sess);
        }
        if (typeof showToast === 'function') showToast('🔒 Temuan, analisis akar masalah & rekomendasi berhasil dikunci.', 'success');
        if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
    } catch (err) {
        console.error('[Tahap 54 - Simpan Temuan]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan temuan: ' + (err?.message || ''), 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan & Kunci Temuan'; }
    }
}

function ksMv54HapusTemuan(findingId) {
    if (!window._ksMonevLastCtx) return;
    if (!confirm('Hapus temuan ini dari arsip Monev sekolah?')) return;
    const { ctx } = window._ksMonevLastCtx;
    const store = ksMonevGetSchoolStore(ctx.school.id);
    const target = (store.findings || []).find(f => f.id === findingId);
    store.findings = (store.findings || []).filter(f => f.id !== findingId);
    ksMonevSaveSchoolStore(ctx.school.id, store);

    if (target?.file?.fileId && typeof EduFileVault !== 'undefined') {
        EduFileVault.deleteFile(target.file.fileId).catch(() => {});
    }
    if (typeof showToast === 'function') showToast('Temuan Monev dihapus.', 'info');
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
}

// =========================================================
// 5. RENDER SUB-TAB 4: PELACAK RTL & LAPORAN MONEV OTOMATIS
// =========================================================
function ksMonevBuildTabLaporanHTML(sess, ctx, pack) {
    const store = pack.store;
    const st = window._ksMv54State;
    const rtlList = Array.isArray(store.rtlList) ? store.rtlList : [];
    const findings = Array.isArray(store.findings) ? store.findings : [];
    const staffList = typeof ksProkerGetSchoolStaffOptions === 'function' ? ksProkerGetSchoolStaffOptions(ctx) : [];
    const staffMap = new Map(staffList.map(s => [s.id, s]));

    const enrichedRtl = rtlList.map(r => {
        const freshStaff = r.picId ? staffMap.get(r.picId) : null;
        const linkedF = r.findingId ? findings.find(f => f.id === r.findingId) : null;
        const stMeta = KS_MV54_RTL_STATUS[r.status] || KS_MV54_RTL_STATUS.belum;
        const daysLeft = r.tenggat && typeof pkDiffDays === 'function' ? pkDiffDays(r.tenggat) : null;
        const isOverdue = Boolean(daysLeft !== null && daysLeft < 0 && r.status !== 'selesai');
        return {
            ...r,
            picNameLive: freshStaff ? freshStaff.nama : (r.picName || 'Kepala Sekolah'),
            linkedFindingTitle: linkedF ? linkedF.judul : (r.findingJudul || ''),
            stMeta,
            daysLeft,
            isOverdue
        };
    });

    const jmlTotal = enrichedRtl.length;
    const jmlSelesai = enrichedRtl.filter(r => r.status === 'selesai').length;
    const jmlMenunggu = enrichedRtl.filter(r => r.status === 'menunggu_verifikasi').length;
    const jmlKonversi = enrichedRtl.filter(r => Boolean(r.convertedToProkerId)).length;

    const q = (st.rtlSearch || '').trim().toLowerCase();
    const filteredRtl = enrichedRtl.filter(r => {
        if (st.rtlFilterStatus !== 'all' && r.status !== st.rtlFilterStatus) return false;
        if (st.rtlFilterPicId !== 'all' && r.picId !== st.rtlFilterPicId) return false;
        if (q) {
            const hay = `${r.aksi} ${r.picNameLive} ${r.linkedFindingTitle} ${r.targetOutput || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    // A. PANEL PELACAK TINDAK LANJUT HASIL EVALUASI (RTL)
    const rtlPanelHTML = `
        <section class="ks-pkg-summary-grid no-print">
            <div class="ks-pkg-sum-card">
                <span>Total Tindak Lanjut (RTL)</span>
                <strong>${jmlTotal}</strong>
                <small>Tersinkron otomatis ke Dashboard Guru</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Selesai Terverifikasi</span>
                <strong style="color:#059669;">${jmlSelesai} / ${jmlTotal}</strong>
                <small>${jmlTotal > 0 ? Math.round((jmlSelesai / jmlTotal) * 100) + '% tuntas ditindaklanjuti' : 'Belum ada RTL'}</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Laporan Guru Menunggu Verifikasi</span>
                <strong style="${jmlMenunggu > 0 ? 'color:#d97706;' : 'color:#059669;'}">${jmlMenunggu}</strong>
                <small>Pengajuan selesai dari guru PIC</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Dikonversi ke Program RKS</span>
                <strong style="color:#0284c7;">${jmlKonversi}</strong>
                <small>Masuk ke Program Kerja Kepala Sekolah</small>
            </div>
        </section>

        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🚀 Pelacak Rencana Tindak Lanjut (RTL) Hasil Evaluasi</h3>
                    </div>
                    <p>Tugaskan langkah perbaikan ke Guru PIC (langsung tampil di Dashboard Guru) atau konversi 1-klik menjadi Program Kerja RKS semester berikutnya.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-primary" onclick="ksMv54BukaModalRtl('', '')">
                        + Tambah RTL Baru
                    </button>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-mv54-rsearch"
                    placeholder="🔍 Cari aksi tindak lanjut, nama PIC, atau temuan terkait..."
                    value="${mv54Esc(st.rtlSearch)}"
                    oninput="ksMv54SetFilter('rtlSearch', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksMv54SetFilter('rtlFilterPicId', this.value)">
                    <option value="all" ${st.rtlFilterPicId === 'all' ? 'selected' : ''}>Semua PIC</option>
                    ${staffList.map(g => `<option value="${mv54Esc(g.id)}" ${st.rtlFilterPicId === g.id ? 'selected' : ''}>${mv54Esc(g.nama)}</option>`).join('')}
                    <option value="__kepsek__" ${st.rtlFilterPicId === '__kepsek__' ? 'selected' : ''}>Kepala Sekolah (Langsung)</option>
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksMv54SetFilter('rtlFilterStatus', this.value)">
                    <option value="all" ${st.rtlFilterStatus === 'all' ? 'selected' : ''}>Semua Status RTL</option>
                    <option value="belum" ${st.rtlFilterStatus === 'belum' ? 'selected' : ''}>⏳ Belum Dikerjakan</option>
                    <option value="proses" ${st.rtlFilterStatus === 'proses' ? 'selected' : ''}>🔄 Sedang Dikerjakan</option>
                    <option value="menunggu_verifikasi" ${st.rtlFilterStatus === 'menunggu_verifikasi' ? 'selected' : ''}>📨 Menunggu Verifikasi</option>
                    <option value="selesai" ${st.rtlFilterStatus === 'selesai' ? 'selected' : ''}>✅ Selesai Terverifikasi</option>
                </select>
            </div>

            ${filteredRtl.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:26px;">
                    ${enrichedRtl.length === 0
                        ? 'Belum ada Rencana Tindak Lanjut (RTL). Anda dapat membuatnya dari tombol <strong>+ Tambah RTL Baru</strong> atau klik <strong>🚀 Buat Tindak Lanjut (RTL)</strong> pada salah satu temuan di Sub-Tab 3.'
                        : 'Tidak ada RTL yang cocok dengan filter pencarian Anda.'}
                </div>
            ` : `
                <div class="ks-mv54-finding-stack">
                    ${filteredRtl.map(r => `
                        <article class="ks-mv54-rtl-card st-${r.status}">
                            <div class="ks-pk49-card-head" style="margin-bottom:8px;">
                                <div>
                                    <div class="ks-gtk-name-row">
                                        <span class="ks-pk49-st-chip ${r.stMeta.cls}">${r.stMeta.ico} ${r.stMeta.label}</span>
                                        ${r.isOverdue ? `<span class="ks-pk49-due-pill is-late">⚠️ Lewat ${Math.abs(r.daysLeft)} hr</span>` : ''}
                                        ${r.convertedToProkerId ? `<span class="ks-active-pill">📋 Masuk Program Kerja</span>` : ''}
                                    </div>
                                    <h4 style="margin:6px 0 3px; font-size:0.96rem; color:#0f172a;">${mv54Esc(r.aksi)}</h4>
                                    <div class="ks-gtk-subline">
                                        <span>👨‍🏫 PIC: <strong>${mv54Esc(r.picNameLive)}</strong></span>
                                        <span>• 🗓️ Tenggat: <strong>${mv54Esc(mv54FormatTanggal(r.tenggat))}</strong></span>
                                        ${r.linkedFindingTitle ? `<span>• 🔎 Temuan: ${mv54Esc(r.linkedFindingTitle)}</span>` : ''}
                                    </div>
                                </div>
                            </div>

                            ${r.targetOutput ? `<div class="siswa-cell-sub" style="margin-bottom:6px; color:#334155;">🎯 <strong>Target Bukti / Output:</strong> ${mv54Esc(r.targetOutput)}</div>` : ''}

                            ${r.teacherReport?.catatan ? `
                                <div class="ks-pkg-note-preview" style="margin-top:6px;">
                                    <span>
                                        <strong>📝 Laporan Pelaksanaan PIC (${mv54Esc(mv54FormatWaktu(r.teacherReport.updatedAt))}):</strong>
                                        ${mv54Esc(r.teacherReport.catatan)}
                                    </span>
                                    ${r.teacherReport.file?.fileId ? `
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="EduDocViewer.openModal('${mv54Esc(r.teacherReport.file.fileId)}', 'Bukti RTL — ${mv54Esc(r.aksi)}')">
                                            👁️ Lihat Bukti (${mv54Esc(r.teacherReport.file.name)})
                                        </button>
                                    ` : ''}
                                </div>
                            ` : ''}

                            <div class="ks-gtk-card-foot" style="margin-top:10px;">
                                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                    ${r.status !== 'selesai' ? `
                                        <button type="button" class="btn-sm btn-soft-success"
                                            onclick="ksMv54VerifikasiRtlSelesai('${mv54Esc(r.id)}')">
                                            ✅ Verifikasi Selesai
                                        </button>
                                    ` : `
                                        <button type="button" class="btn-sm btn-soft-neutral"
                                            onclick="ksMv54UbahStatusRtlKepsek('${mv54Esc(r.id)}', 'proses')">
                                            🔓 Buka Kembali
                                        </button>
                                    `}
                                    ${!r.convertedToProkerId ? `
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="ksMv54KonversiKeProker('${mv54Esc(r.id)}')">
                                            📋 Jadikan Program Kerja RKS
                                        </button>
                                    ` : `
                                        <button type="button" class="btn-sm btn-soft-neutral"
                                            onclick="ksNavigate('/kepsek/program-kerja')">
                                            ↗️ Lihat di Program Kerja
                                        </button>
                                    `}
                                </div>

                                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                    <button type="button" class="btn-sm btn-soft-neutral"
                                        onclick="ksMv54BukaModalRtl('${mv54Esc(r.id)}', '')">
                                        ✏️ Edit
                                    </button>
                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus RTL"
                                        onclick="ksMv54HapusRtl('${mv54Esc(r.id)}')">
                                        🗑️
                                    </button>
                                </div>
                            </div>
                        </article>
                    `).join('')}
                </div>
            `}
        </section>
    `;

    // B. GENERATOR LAPORAN MONEV OTOMATIS (PRATINJAU KERTAS + SIAP CETAK 1-KLIK)
    const monDoneCount = pack.programs.filter(p => p.monRec?.locked).length;
    const evalDoneCount = pack.programs.filter(p => p.evalRec?.locked).length;

    const autoReportHTML = `
        <section class="ks-pf-card ks-mv54-report-sheet">
            <div class="ks-pf-card-head no-print" style="margin-bottom:16px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📄 Laporan Monitoring & Evaluasi (Monev) Otomatis</h3>
                        <span class="ks-active-pill">✓ Dirakit Otomatis dari Seluruh Data Sekolah</span>
                    </div>
                    <p>Siap cetak berlatar putih bersih hemat tinta untuk arsip sekolah, akreditasi, dan pelaporan kepada Pengawas/Dinas Pendidikan.</p>
                </div>
                <button type="button" class="ks-btn-primary" onclick="window.print()">
                    🖨️ Cetak Laporan Monev Lengkap
                </button>
            </div>

            <!-- KOP LAPORAN RESMI -->
            <div class="ks-mv54-rep-kop">
                <h1>LAPORAN MONITORING DAN EVALUASI (MONEV) PROGRAM SEKOLAH</h1>
                <h2>${mv54Esc(ctx.school.nama)} (NPSN: ${mv54Esc(ctx.school.npsn)})</h2>
                <p>
                    Periode: <strong>${mv54Esc(pack.cfg.periode)}</strong> •
                    Indeks Ketercapaian Mutu: <strong>${pack.schoolQualityIndex !== null ? pack.schoolQualityIndex + '% (' + pack.indexLight.label + ')' : '-'}</strong> •
                    Dicetak: ${mv54Esc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}
                </p>
            </div>

            <!-- BAB I: RINGKASAN EKSEKUTIF 5 PILAR MUTU -->
            <div class="ks-mv54-rep-sec">
                <h4>I. Ringkasan Eksekutif & Capaian 5 Pilar Mutu Sekolah</h4>
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:32px;" class="col-center">No</th>
                                <th>Pilar Mutu Sekolah</th>
                                <th style="width:70px;" class="col-center">Bobot</th>
                                <th style="width:90px;" class="col-center">Capaian</th>
                                <th style="width:130px;" class="col-center">Status</th>
                                <th>Bukti Dukung Sistem</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${pack.pillars.map((pl, i) => `
                                <tr>
                                    <td class="col-center">${i + 1}</td>
                                    <td><strong>${mv54Esc(pl.label)}</strong></td>
                                    <td class="col-center">${pl.weight}%</td>
                                    <td class="col-center"><strong>${pl.pct !== null ? pl.pct + '%' : '-'}</strong></td>
                                    <td class="col-center">${mv54Esc(pl.light.label)}</td>
                                    <td><small>${mv54Esc(pl.evidenceText)}</small></td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            </div>

            <!-- BAB II: REALISASI PROGRAM, SKOR MONITORING & EVALUASI CIPP -->
            <div class="ks-mv54-rep-sec">
                <h4>II. Rekap Realisasi Program Kerja, Monitoring Proses (${monDoneCount}/${pack.programs.length}) & Evaluasi CIPP (${evalDoneCount}/${pack.programs.length})</h4>
                ${pack.programs.length === 0 ? `
                    <p class="ks-pf-empty-txt">Belum ada program kerja yang tercatat pada periode ini.</p>
                ` : `
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th style="width:30px;" class="col-center">No</th>
                                    <th>Program Kerja & PIC</th>
                                    <th style="width:72px;" class="col-center">Realisasi</th>
                                    <th style="width:75px;" class="col-center">Bukti</th>
                                    <th style="width:82px;" class="col-center">Monitoring</th>
                                    <th style="width:82px;" class="col-center">CIPP</th>
                                    <th style="width:165px;">Keputusan Evaluasi</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${pack.programs.map((p, i) => {
                                    const dec = p.evalRec?.locked && typeof ksMv53GetKeputusanMeta === 'function'
                                        ? ksMv53GetKeputusanMeta(p.evalRec.keputusan).label
                                        : '-';
                                    return `
                                        <tr>
                                            <td class="col-center">${i + 1}</td>
                                            <td>
                                                <strong>${p.isPrioritas ? '★ ' : ''}${mv54Esc(p.nama)}</strong><br>
                                                <small>PIC: ${mv54Esc(p.picNameLive)} • Indikator ${p.metrics.indTercapai}/${p.metrics.indTotal}</small>
                                            </td>
                                            <td class="col-center"><strong>${p.metrics.progress}%</strong></td>
                                            <td class="col-center">${p.metrics.buktiCount} file</td>
                                            <td class="col-center">${p.monRec?.locked ? `<strong>${p.monRec.pct}%</strong>` : '-'}</td>
                                            <td class="col-center">${p.evalRec?.locked ? `<strong>${p.evalRec.pct}%</strong>` : '-'}</td>
                                            <td><small>${mv54Esc(dec)}</small></td>
                                        </tr>
                                    `;
                                }).join('')}
                            </tbody>
                        </table>
                    </div>
                `}
            </div>

            <!-- BAB III: MATRIKS TEMUAN, ANALISIS AKAR MASALAH & REKOMENDASI -->
            <div class="ks-mv54-rep-sec">
                <h4>III. Temuan Monitoring, Analisis Permasalahan & Rekomendasi Perbaikan (${findings.length} Temuan)</h4>
                ${findings.length === 0 ? `
                    <p class="ks-pf-empty-txt">Belum ada temuan resmi yang dicatat pada periode ini.</p>
                ` : `
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th style="width:30px;" class="col-center">No</th>
                                    <th style="width:190px;">Temuan & Sumber</th>
                                    <th style="width:190px;">Akar Masalah & Analisis</th>
                                    <th>Rekomendasi Perbaikan</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${findings.map((f, i) => `
                                    <tr>
                                        <td class="col-center">${i + 1}</td>
                                        <td>
                                            <strong>${mv54Esc(f.judul)}</strong><br>
                                            <small>${mv54Esc(f.sumber)} • Urgensi: ${mv54Esc((f.urgensi || '').toUpperCase())}</small>
                                        </td>
                                        <td>
                                            <strong>${mv54Esc(f.faktor)}</strong><br>
                                            <small>${mv54Esc(f.analisis)}</small>
                                        </td>
                                        <td><small>${mv54Esc(f.rekomendasi)}</small></td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `}
            </div>

            <!-- BAB IV: MATRIKS TINDAK LANJUT HASIL EVALUASI (RTL) -->
            <div class="ks-mv54-rep-sec">
                <h4>IV. Rencana & Realisasi Tindak Lanjut Hasil Evaluasi (${jmlSelesai}/${jmlTotal} Selesai)</h4>
                ${enrichedRtl.length === 0 ? `
                    <p class="ks-pf-empty-txt">Belum ada rencana tindak lanjut (RTL) yang tercatat.</p>
                ` : `
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th style="width:30px;" class="col-center">No</th>
                                    <th>Aksi Tindak Lanjut & Output</th>
                                    <th style="width:140px;">Penanggung Jawab</th>
                                    <th style="width:105px;" class="col-center">Tenggat</th>
                                    <th style="width:125px;" class="col-center">Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${enrichedRtl.map((r, i) => `
                                    <tr>
                                        <td class="col-center">${i + 1}</td>
                                        <td>
                                            <strong>${mv54Esc(r.aksi)}</strong>
                                            ${r.targetOutput ? `<br><small>Output: ${mv54Esc(r.targetOutput)}</small>` : ''}
                                            ${r.teacherReport?.catatan ? `<br><small>Laporan PIC: ${mv54Esc(r.teacherReport.catatan)}</small>` : ''}
                                        </td>
                                        <td>${mv54Esc(r.picNameLive)}</td>
                                        <td class="col-center">${mv54Esc(mv54FormatTanggal(r.tenggat))}</td>
                                        <td class="col-center"><strong>${mv54Esc(r.stMeta.label)}</strong></td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `}
            </div>

            <!-- BLOK TANDA TANGAN PENGESAHAN -->
            <div class="ks-pkg-print-sign" style="display:flex;">
                <div>
                    <p>Disahkan oleh,<br>Kepala ${mv54Esc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${mv54Esc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;

    return rtlPanelHTML + autoReportHTML;
}

// =========================================================
// 6. MODAL TAMBAH/EDIT RTL, VERIFIKASI & KONVERSI 1-KLIK KE RKS
// =========================================================
function ksMv54BukaModalRtl(editId = '', preFindingId = '') {
    if (!window._ksMonevLastCtx) return;
    const { ctx } = window._ksMonevLastCtx;
    const store = ksMonevGetSchoolStore(ctx.school.id);
    const staffList = typeof ksProkerGetSchoolStaffOptions === 'function' ? ksProkerGetSchoolStaffOptions(ctx) : [];
    const findings = Array.isArray(store.findings) ? store.findings : [];

    const cur = editId ? (store.rtlList || []).find(r => r.id === editId) : null;
    const preFinding = (!cur && preFindingId) ? findings.find(f => f.id === preFindingId) : null;

    const valFindingId = cur ? (cur.findingId || '') : (preFinding?.id || '');
    const valAksi = cur ? cur.aksi : (preFinding?.rekomendasi || '');
    const valPicId = cur ? (cur.picId || '__kepsek__') : (preFinding?.suggestedPicId || '__kepsek__');
    const valTenggat = cur ? cur.tenggat : mv54AddDays(14);
    const valOutput = cur ? (cur.targetOutput || '') : '';
    const valStatus = cur ? (cur.status || 'belum') : 'belum';

    const root = document.getElementById('ks-monev-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksMonevTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 580px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">TINDAK LANJUT HASIL EVALUASI (RTL)</span>
                        <h3>${cur ? '✏️ Edit Rencana Tindak Lanjut' : '🚀 Buat Rencana Tindak Lanjut (RTL)'}</h3>
                        <p>Jika PIC adalah Guru, tugas RTL ini akan otomatis tampil pada Dashboard Gurunya untuk dilaporkan.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksMonevTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksMv54SimpanRtl(event, '${mv54Esc(editId)}')">
                    <div class="adm-modal-scroll">
                        ${findings.length > 0 ? `
                            <div class="form-group">
                                <label for="mv54-rtl-find">Tautkan ke Temuan Monev (Opsional)</label>
                                <select id="mv54-rtl-find" class="form-control">
                                    <option value="">-- RTL Umum / Tanpa Tautan Temuan --</option>
                                    ${findings.map(f => `<option value="${mv54Esc(f.id)}" ${valFindingId === f.id ? 'selected' : ''}>${mv54Esc(f.judul)} (${mv54Esc(f.sumber)})</option>`).join('')}
                                </select>
                            </div>
                        ` : ''}

                        <div class="form-group">
                            <label for="mv54-rtl-aksi">Langkah / Aksi Nyata Tindak Lanjut *</label>
                            <textarea id="mv54-rtl-aksi" class="form-control" rows="3" required
                                placeholder="Tuliskan aksi perbaikan konkret yang harus dikerjakan...">${mv54Esc(valAksi)}</textarea>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="mv54-rtl-pic">Penanggung Jawab (PIC) *</label>
                                <select id="mv54-rtl-pic" class="form-control" required>
                                    <option value="__kepsek__" ${valPicId === '__kepsek__' ? 'selected' : ''}>Kepala Sekolah (Langsung)</option>
                                    ${staffList.map(g => `<option value="${mv54Esc(g.id)}" ${valPicId === g.id ? 'selected' : ''}>${mv54Esc(g.nama)} — ${mv54Esc(g.tugas)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="mv54-rtl-tgl">Tenggat Waktu *</label>
                                <input type="date" id="mv54-rtl-tgl" class="form-control" value="${mv54Esc(valTenggat)}" required>
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="mv54-rtl-out">Target Output / Bukti Penyelesaian</label>
                                <input type="text" id="mv54-rtl-out" class="form-control"
                                    placeholder="Contoh: Daftar hadir HBG & hasil remedial tuntas"
                                    value="${mv54Esc(valOutput)}">
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="mv54-rtl-st">Status Pelaksanaan</label>
                                <select id="mv54-rtl-st" class="form-control">
                                    ${Object.values(KS_MV54_RTL_STATUS).map(s => `<option value="${s.code}" ${valStatus === s.code ? 'selected' : ''}>${s.ico} ${s.label}</option>`).join('')}
                                </select>
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksMonevTutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan & Tugaskan RTL</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksMv54SimpanRtl(event, editId) {
    event.preventDefault();
    if (!window._ksMonevLastCtx) return;
    const { sess, ctx } = window._ksMonevLastCtx;
    const store = ksMonevGetSchoolStore(ctx.school.id);
    if (!Array.isArray(store.rtlList)) store.rtlList = [];

    const staffList = typeof ksProkerGetSchoolStaffOptions === 'function' ? ksProkerGetSchoolStaffOptions(ctx) : [];
    const picId = document.getElementById('mv54-rtl-pic')?.value || '__kepsek__';
    const picObj = staffList.find(g => g.id === picId);
    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    const findingId = document.getElementById('mv54-rtl-find')?.value || '';
    const findingObj = findingId ? (store.findings || []).find(f => f.id === findingId) : null;

    const idx = editId ? store.rtlList.findIndex(r => r.id === editId) : -1;
    const existing = idx !== -1 ? store.rtlList[idx] : null;
    const nowIso = new Date().toISOString();

    const payload = {
        id:                  existing?.id || ('rtl_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
        findingId,
        findingJudul:        findingObj ? findingObj.judul : (existing?.findingJudul || ''),
        aksi:                (document.getElementById('mv54-rtl-aksi')?.value || '').trim(),
        picId,
        picName:             picObj ? picObj.nama : syncedKepsek.nama,
        picTugas:            picObj ? picObj.tugas : 'Kepala Sekolah',
        tenggat:             document.getElementById('mv54-rtl-tgl')?.value || mv54AddDays(14),
        targetOutput:        (document.getElementById('mv54-rtl-out')?.value || '').trim(),
        status:              document.getElementById('mv54-rtl-st')?.value || 'belum',
        teacherReport:       existing?.teacherReport || null,
        convertedToProkerId: existing?.convertedToProkerId || '',
        createdAt:           existing?.createdAt || nowIso,
        updatedAt:           nowIso
    };

    if (idx !== -1) store.rtlList[idx] = payload;
    else store.rtlList.unshift(payload);

    ksMonevSaveSchoolStore(ctx.school.id, store);
    if (typeof ksMonevTutupModal === 'function') ksMonevTutupModal();

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Simpan RTL Monev', 'Portal Kepala Sekolah', `${payload.aksi.slice(0, 60)} (PIC: ${payload.picName})`, sess);
    }
    if (typeof showToast === 'function') {
        showToast(`🚀 RTL berhasil disimpan & ditugaskan ke ${payload.picName}!`, 'success');
    }
    window._ksMonevState.activeTab = 'laporan';
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
}

function ksMv54VerifikasiRtlSelesai(rtlId) {
    ksMv54UbahStatusRtlKepsek(rtlId, 'selesai');
}

function ksMv54UbahStatusRtlKepsek(rtlId, newStatus) {
    if (!window._ksMonevLastCtx) return;
    const { ctx } = window._ksMonevLastCtx;
    const store = ksMonevGetSchoolStore(ctx.school.id);
    const rtl = (store.rtlList || []).find(r => r.id === rtlId);
    if (!rtl) return;

    rtl.status = newStatus;
    rtl.updatedAt = new Date().toISOString();
    ksMonevSaveSchoolStore(ctx.school.id, store);

    if (typeof showToast === 'function') {
        showToast(newStatus === 'selesai'
            ? '✅ Tindak lanjut (RTL) telah diverifikasi Selesai.'
            : '🔓 Status RTL dibuka kembali ke Sedang Dikerjakan.', 'success');
    }
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
}

function ksMv54KonversiKeProker(rtlId) {
    if (!window._ksMonevLastCtx) return;
    if (typeof ksProkerGetSchoolStore !== 'function' || typeof ksProkerSaveSchoolStore !== 'function') {
        if (typeof showToast === 'function') showToast('Modul Program Kerja belum termuat.', 'warning');
        return;
    }

    const { sess, ctx } = window._ksMonevLastCtx;
    const mvStore = ksMonevGetSchoolStore(ctx.school.id);
    const rtl = (mvStore.rtlList || []).find(r => r.id === rtlId);
    if (!rtl) return;
    if (rtl.convertedToProkerId) {
        if (typeof showToast === 'function') showToast('RTL ini sudah dikonversi ke Program Kerja.', 'info');
        return;
    }

    const pkStore = ksProkerGetSchoolStore(ctx.school.id);
    const nextJenis = mvStore.config.semester === 'Ganjil' ? 'RKS_GENAP' : 'RKS_GANJIL';
    const newProgId = 'pk_rtl_' + Date.now();
    const nowIso = new Date().toISOString();

    pkStore.programs.unshift({
        id:               newProgId,
        jenis:            nextJenis,
        isPrioritas:      true,
        nama:             `Tindak Lanjut Monev: ${rtl.aksi.slice(0, 75)}${rtl.aksi.length > 75 ? '...' : ''}`,
        bidang:           'Tata Kelola, Akreditasi & Mutu',
        targetKegiatan:   rtl.targetOutput || 'Tindak lanjut hasil Monev terlaksana 100% disertai bukti dukung',
        misiTerkait:      '',
        picId:            rtl.picId || '__kepsek__',
        picName:          rtl.picName || 'Kepala Sekolah',
        picTugas:         rtl.picTugas || '',
        timPendukung:     [],
        tanggalMulai:     mv54TodayStr(),
        tanggalSelesai:   rtl.tenggat && rtl.tenggat >= mv54TodayStr() ? rtl.tenggat : mv54AddDays(30),
        jadwalKeterangan: 'Program turunan hasil Evaluasi Monev',
        deskripsi:        `Program prioritas hasil konversi RTL Monev (${mvStore.config.periode}).${rtl.findingJudul ? ' Menjawab temuan: ' + rtl.findingJudul : ''}`,
        status:           'belum',
        indicators:       [{
            id: 'ind_rtl_' + Date.now(),
            judul: rtl.aksi,
            targetUkuran: rtl.targetOutput || 'Tercapai dengan bukti dokumentasi',
            status: 'belum',
            catatan: '',
            updatedAt: nowIso
        }],
        logbook:          [],
        evidences:        [],
        kepsekReview:     { verified: false, verifiedAt: '', verifiedBy: '', arahan: '', arahanAt: '' },
        locked:           true,
        createdAt:        nowIso,
        updatedAt:        nowIso
    });

    ksProkerSaveSchoolStore(ctx.school.id, pkStore);

    rtl.convertedToProkerId = newProgId;
    rtl.updatedAt = nowIso;
    ksMonevSaveSchoolStore(ctx.school.id, mvStore);

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Konversi RTL ke Program Kerja', 'Portal Kepala Sekolah', rtl.aksi.slice(0, 65), sess);
    }
    if (typeof showToast === 'function') {
        showToast('📋 RTL berhasil dikonversi menjadi Program Prioritas baru di halaman Program Kerja Kepala Sekolah!', 'success');
    }
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
}

function ksMv54HapusRtl(rtlId) {
    if (!window._ksMonevLastCtx) return;
    if (!confirm('Hapus catatan Rencana Tindak Lanjut (RTL) ini?')) return;
    const { ctx } = window._ksMonevLastCtx;
    const store = ksMonevGetSchoolStore(ctx.school.id);
    const target = (store.rtlList || []).find(r => r.id === rtlId);
    store.rtlList = (store.rtlList || []).filter(r => r.id !== rtlId);
    ksMonevSaveSchoolStore(ctx.school.id, store);

    if (target?.teacherReport?.file?.fileId && typeof EduFileVault !== 'undefined') {
        EduFileVault.deleteFile(target.teacherReport.file.fileId).catch(() => {});
    }
    if (typeof showToast === 'function') showToast('RTL berhasil dihapus.', 'info');
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
}

function ksMv54SetFilter(key, val) {
    window._ksMv54State[key] = val;
    if (typeof ksMonevRefreshUI === 'function') ksMonevRefreshUI();
    if (key === 'findingSearch' || key === 'rtlSearch') {
        const cls = key === 'findingSearch' ? '.ks-mv54-fsearch' : '.ks-mv54-rsearch';
        const inp = document.querySelector(cls);
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

// =========================================================
// 7. SINKRON DASHBOARD GURU: PITA PENGINGAT & LAPOR PROGRES RTL
// =========================================================
function sisipkanPitaRtlMonevDiDashboardGuru() {
    try {
        const path = window.location.hash.replace(/^#/, '').split('?')[0];
        if (path !== '/guru/dashboard') return;

        const sess = typeof getSesiGuruAktifUntukPresensi === 'function'
            ? getSesiGuruAktifUntukPresensi()
            : null;
        if (!sess || !sess.userId || !sess.schoolId) return;

        const main = document.querySelector('#app main') || document.querySelector('.guru-main');
        if (!main) return;

        document.getElementById('guru-rtl54-strip')?.remove();

        const store = ksMonevGetSchoolStore(sess.schoolId);
        const myRtls = (store.rtlList || []).filter(r => r.picId === sess.userId);
        if (myRtls.length === 0) return;

        const aktifCount = myRtls.filter(r => r.status !== 'selesai').length;
        const selesaiCount = myRtls.length - aktifCount;
        if (aktifCount === 0 && selesaiCount === 0) return;

        const strip = document.createElement('section');
        strip.id = 'guru-rtl54-strip';
        strip.className = `guru-rtl54-strip no-print ${aktifCount === 0 ? 'is-all-done' : ''}`;
        strip.innerHTML = `
            <div class="guru-att-left">
                <span class="guru-att-ico">🚀</span>
                <div>
                    <strong>Tindak Lanjut (RTL) Hasil Monev Sekolah — ${aktifCount > 0 ? aktifCount + ' Tugas Aktif' : 'Seluruh RTL Selesai'}</strong>
                    <span>
                        Total ${myRtls.length} RTL ditugaskan Kepala Sekolah • ${selesaiCount} selesai terverifikasi
                    </span>
                </div>
            </div>
            <div class="guru-att-right">
                <button type="button" class="ks-btn-primary" style="padding:7px 14px; font-size:0.8rem;"
                    onclick="ksMv54BukaModalRtlGuru()">
                    📝 Lihat & Lapor Progres RTL
                </button>
            </div>
        `;

        const anchor =
            document.getElementById('guru-proker50-strip') ||
            document.getElementById('guru-sup46-reminder-strip') ||
            document.getElementById('guru-setor-kur45-strip') ||
            document.getElementById('guru-daily-att-widget') ||
            document.getElementById('gm-workspace-strip') ||
            document.getElementById('tenant-context-pill-bar');

        if (anchor && anchor.parentNode === main) {
            anchor.insertAdjacentElement('afterend', strip);
        } else {
            main.prepend(strip);
        }
    } catch (err) {
        console.error('[Tahap 54 - Pita RTL Guru]', err);
    }
}

function ksMv54TutupModalRtlGuru() {
    document.getElementById('mv54-guru-rtl-modal-root')?.remove();
    window._ksMv54State.guruPendingRtlFile = null;
    window._ksMv54State.guruActiveRtlId = '';
}

function ksMv54BukaModalRtlGuru(selectedRtlId = '') {
    const sess = typeof getSesiGuruAktifUntukPresensi === 'function' ? getSesiGuruAktifUntukPresensi() : null;
    if (!sess) return;

    const isReadOnly = typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive();
    const store = ksMonevGetSchoolStore(sess.schoolId);
    const myRtls = (store.rtlList || []).filter(r => r.picId === sess.userId);
    if (myRtls.length === 0) return;

    const activeId = (selectedRtlId && myRtls.some(r => r.id === selectedRtlId))
        ? selectedRtlId
        : (myRtls.find(r => r.status !== 'selesai')?.id || myRtls[0].id);
    const activeRtl = myRtls.find(r => r.id === activeId) || myRtls[0];
    window._ksMv54State.guruActiveRtlId = activeRtl.id;
    window._ksMv54State.guruPendingRtlFile = null;

    let root = document.getElementById('mv54-guru-rtl-modal-root');
    if (!root) {
        root = document.createElement('div');
        root.id = 'mv54-guru-rtl-modal-root';
        document.body.appendChild(root);
    }

    const stMeta = KS_MV54_RTL_STATUS[activeRtl.status] || KS_MV54_RTL_STATUS.belum;
    const canEdit = !isReadOnly && activeRtl.status !== 'selesai';

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksMv54TutupModalRtlGuru()">
            <div class="modal-box adm-modal-compact" style="max-width: 640px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">TINDAK LANJUT HASIL MONEV SEKOLAH</span>
                        <h3>🚀 Pelaporan Progres RTL — ${mv54Esc(sess.nama)}</h3>
                        <p>Laporkan perkembangan penyelesaian tindak lanjut dan lampirkan bukti perbaikan langsung ke Kepala Sekolah.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksMv54TutupModalRtlGuru()">✕</button>
                </div>

                <div class="adm-modal-scroll" style="padding: 6px 2px;">
                    ${myRtls.length > 1 ? `
                        <div class="ks-pd42-subpills" style="margin-bottom:12px;">
                            ${myRtls.map((r, i) => `
                                <button type="button" class="ks-pd42-pill ${r.id === activeRtl.id ? 'active' : ''}"
                                    onclick="ksMv54BukaModalRtlGuru('${mv54Esc(r.id)}')">
                                    ${i + 1}. ${mv54Esc(r.aksi.slice(0, 26))}${r.aksi.length > 26 ? '...' : ''}
                                </button>
                            `).join('')}
                        </div>
                    ` : ''}

                    <div class="ks-pf-subbox" style="margin-top:0; margin-bottom:12px;">
                        <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                            <span class="ks-pk49-st-chip ${stMeta.cls}">${stMeta.ico} ${stMeta.label}</span>
                            <span class="siswa-cell-sub">🗓️ Tenggat: <strong>${mv54Esc(mv54FormatTanggal(activeRtl.tenggat))}</strong></span>
                        </div>
                        <strong style="display:block; font-size:0.94rem; color:#0f172a; margin-bottom:4px;">${mv54Esc(activeRtl.aksi)}</strong>
                        ${activeRtl.targetOutput ? `<div class="siswa-cell-sub">🎯 Target Output: <strong>${mv54Esc(activeRtl.targetOutput)}</strong></div>` : ''}
                        ${activeRtl.findingJudul ? `<div class="siswa-cell-sub">🔎 Temuan Terkait: ${mv54Esc(activeRtl.findingJudul)}</div>` : ''}
                    </div>

                    ${activeRtl.teacherReport?.file?.fileId ? `
                        <div class="ks-kur-doc-bar" style="margin-bottom:12px;">
                            <span class="ks-kur-file-chip">📎 <strong>${mv54Esc(activeRtl.teacherReport.file.name)}</strong></span>
                            <button type="button" class="btn-sm btn-soft-primary"
                                onclick="EduDocViewer.openModal('${mv54Esc(activeRtl.teacherReport.file.fileId)}', 'Bukti RTL')">
                                👁️ Lihat Bukti
                            </button>
                        </div>
                    ` : ''}

                    ${canEdit ? `
                        <form onsubmit="ksMv54SubmitLaporanRtlGuru(event, '${mv54Esc(activeRtl.id)}')">
                            <div class="form-group">
                                <label for="mv54-gr-st">Perbarui Status Pelaksanaan *</label>
                                <select id="mv54-gr-st" class="form-control" required>
                                    <option value="proses" ${(activeRtl.status === 'belum' || activeRtl.status === 'proses') ? 'selected' : ''}>🔄 Sedang Dikerjakan</option>
                                    <option value="menunggu_verifikasi" ${activeRtl.status === 'menunggu_verifikasi' ? 'selected' : ''}>📨 Selesai Dikerjakan (Ajukan Verifikasi Kepsek)</option>
                                </select>
                            </div>

                            <div class="form-group">
                                <label for="mv54-gr-cat">Catatan Progres / Hasil Perbaikan *</label>
                                <textarea id="mv54-gr-cat" class="form-control" rows="3" required
                                    placeholder="Jelaskan langkah perbaikan yang sudah dilaksanakan beserta hasilnya...">${mv54Esc(activeRtl.teacherReport?.catatan || '')}</textarea>
                            </div>

                            <div class="form-group" style="margin-bottom:12px;">
                                <label>Unggah Bukti Penyelesaian (Opsional — Foto JPG/PNG atau Dokumen PDF/DOCX/XLSX)</label>
                                <div class="ks-kur-dropzone" style="padding:11px;"
                                    onclick="document.getElementById('mv54-gr-file').click()">
                                    <input type="file" id="mv54-gr-file" accept=".jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.xls" style="display:none;"
                                        onchange="ksMv54PickGuruRtlFile(this.files[0])">
                                    <div id="mv54-gr-file-lbl" class="ks-kur-dz-text" style="font-size:0.78rem;">
                                        📎 Klik untuk memilih foto atau dokumen bukti penyelesaian RTL
                                    </div>
                                </div>
                            </div>

                            <button type="submit" id="btn-mv54-gr-save" class="ks-btn-primary" style="width:100%;">
                                📨 Kirim Laporan Progres ke Kepala Sekolah
                            </button>
                        </form>
                    ` : `
                        <div class="ks-kur44-clean-banner" style="margin-bottom:0;">
                            ${isReadOnly
                                ? '🔒 Mode Pemantauan Kepala Sekolah (Hanya Lihat).'
                                : '✅ RTL ini telah diverifikasi Selesai oleh Kepala Sekolah.'}
                        </div>
                    `}
                </div>

                <div class="modal-actions adm-modal-footer-sticky">
                    <button type="button" class="btn btn-secondary" onclick="ksMv54TutupModalRtlGuru()">Tutup</button>
                </div>
            </div>
        </div>
    `;
}

function ksMv54PickGuruRtlFile(file) {
    if (!file || typeof EduFileVault === 'undefined') return;
    const check = EduFileVault.validateFile(file, ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'docx', 'xlsx', 'xls']);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    window._ksMv54State.guruPendingRtlFile = file;
    const lbl = document.getElementById('mv54-gr-file-lbl');
    if (lbl) lbl.innerHTML = `<strong>✓ Siap diunggah:</strong> ${mv54Esc(file.name)} (${EduFileVault.formatSize(file.size)})`;
}

async function ksMv54SubmitLaporanRtlGuru(event, rtlId) {
    event.preventDefault();
    if (typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive()) {
        if (typeof ksMonitorNotifyBlocked === 'function') ksMonitorNotifyBlocked();
        return;
    }

    const sess = typeof getSesiGuruAktifUntukPresensi === 'function' ? getSesiGuruAktifUntukPresensi() : null;
    if (!sess) return;

    const btn = document.getElementById('btn-mv54-gr-save');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Mengirim laporan...'; }

    try {
        const store = ksMonevGetSchoolStore(sess.schoolId);
        const rtl = (store.rtlList || []).find(r => r.id === rtlId);
        if (!rtl) return;

        let fileMeta = rtl.teacherReport?.file || null;
        if (window._ksMv54State.guruPendingRtlFile && typeof EduFileVault !== 'undefined') {
            const oldId = fileMeta?.fileId || '';
            fileMeta = await EduFileVault.saveFile(window._ksMv54State.guruPendingRtlFile, {
                schoolId: sess.schoolId,
                category: 'monev_rtl_bukti'
            });
            if (oldId && oldId !== fileMeta.fileId) EduFileVault.deleteFile(oldId).catch(() => {});
        }

        const newStatus = document.getElementById('mv54-gr-st')?.value || 'proses';
        const catatan = (document.getElementById('mv54-gr-cat')?.value || '').trim();
        const nowIso = new Date().toISOString();

        rtl.status = newStatus;
        rtl.teacherReport = {
            catatan,
            file: fileMeta,
            updatedAt: nowIso,
            oleh: sess.nama
        };
        rtl.updatedAt = nowIso;

        ksMonevSaveSchoolStore(sess.schoolId, store);
        window._ksMv54State.guruPendingRtlFile = null;

        if (typeof gtkLogRecordActivity === 'function') {
            gtkLogRecordActivity(
                sess.schoolId, sess.userId, sess.nama, sess.subRole || 'Guru',
                'Lapor Progres RTL Monev', 'Monitoring & Evaluasi', rtl.aksi.slice(0, 60)
            );
        }
        if (typeof showToast === 'function') {
            showToast('✅ Laporan progres RTL berhasil dikirim dan langsung tersinkron ke Portal Kepala Sekolah!', 'success');
        }
        ksMv54TutupModalRtlGuru();
        sisipkanPitaRtlMonevDiDashboardGuru();
    } catch (err) {
        console.error('[Tahap 54 - Lapor RTL Guru]', err);
        if (typeof showToast === 'function') showToast('Gagal mengirim laporan RTL: ' + (err?.message || ''), 'error');
        if (btn) { btn.disabled = false; btn.textContent = '📨 Kirim Laporan Progres ke Kepala Sekolah'; }
    }
}

// =========================================================
// 8. DAFTARKAN SUB-TAB 3 & 4 KE MONEV + HOOK DASHBOARD GURU
// =========================================================
window.KEPSEK_MONEV_TAB_RENDERERS = window.KEPSEK_MONEV_TAB_RENDERERS || {};
window.KEPSEK_MONEV_TAB_RENDERERS.temuan = function (sess, ctx, pack) {
    return ksMonevBuildTabTemuanHTML(sess, ctx, pack);
};
window.KEPSEK_MONEV_TAB_RENDERERS.laporan = function (sess, ctx, pack) {
    return ksMonevBuildTabLaporanHTML(sess, ctx, pack);
};

window.addEventListener('hashchange', () => {
    setTimeout(sisipkanPitaRtlMonevDiDashboardGuru, 270);
});

window.addEventListener('DOMContentLoaded', () => {
    setTimeout(sisipkanPitaRtlMonevDiDashboardGuru, 280);
});