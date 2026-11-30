/* =========================================================
   TAHAP 16: MODUL 3.4 NILAI & RAPOR KOKURIKULER + 3.5 EVALUASI
   & INTEGRASI RAPORT TERPADU, PORTAL SISWA & KEPALA SEKOLAH
   ========================================================= */

const GAYA_NARASI_KOKURIKULER = {
    gaya1: 'Gaya 1 — Detail Indikator Rubrik',
    gaya2: 'Gaya 2 — Kontekstual Aktivitas',
    gaya3: 'Gaya 3 — Ringkas Tema Kegiatan'
};

const REKOMENDASI_EVALUASI_KOKU = [
    'Lanjutkan Program',
    'Lanjutkan dengan Perbaikan',
    'Modifikasi Kegiatan',
    'Hentikan / Ganti Program'
];

const SKALA_EVALUASI_PROGRAM = ['Sangat Baik', 'Baik', 'Cukup', 'Perlu Perbaikan'];

// =========================================================
// MESIN PENGGABUNG NILAI KOKURIKULER 1 SEMESTER (PER SISWA)
// =========================================================
function konversiRataBobotKePredikatKoku(avgBobot) {
    if (!avgBobot || avgBobot <= 0) return '';
    if (avgBobot >= 3.5) return 'SB';
    if (avgBobot >= 2.5) return 'B';
    if (avgBobot >= 1.5) return 'C';
    return 'K';
}

function hurufKecilAwal(teks) {
    if (!teks) return '';
    const bersih = teks.trim().replace(/\.$/, '');
    if (/^[A-Z][a-z]/.test(bersih)) {
        return bersih.charAt(0).toLowerCase() + bersih.slice(1);
    }
    return bersih;
}

function gabungDaftarBahasaIndo(arr) {
    if (!arr || arr.length === 0) return '';
    if (arr.length === 1) return arr[0];
    if (arr.length === 2) return `${arr[0]} dan ${arr[1]}`;
    return `${arr.slice(0, -1).join(', ')}, serta ${arr[arr.length - 1]}`;
}

// Menggabungkan hasil sumatif dari seluruh program kokurikuler pada 1 semester
function hitungRekapKokurikulerSiswaSemester(siswaId, semester) {
    const semuaProgram = EduDB.get('kokurikuler_program', []).filter(p => String(p.semester) === String(semester));
    const semuaSumatif = EduDB.get('kokurikuler_sumatif', {});

    const rincianProgram = [];
    const agregasiDimensi = new Map(); // dimId -> { dimInfo, list: [{ kode, bobot, indikator, aspek, tema, bentuk }] }
    const catatanPendidikList = [];

    semuaProgram.forEach(prog => {
        const sumProg = semuaSumatif[prog.id];
        if (!sumProg || !sumProg.nilaiSiswa || !sumProg.nilaiSiswa[siswaId]) return;

        const rec = sumProg.nilaiSiswa[siswaId];
        const rubrik = sumProg.rubrik || [];
        const predikatMap = rec.predikat || {};
        const hasilDimProg = [];

        (prog.dimensiFokus || []).forEach(dimId => {
            const kode = predikatMap[dimId];
            if (!kode || !KOKU_SKALA_MAP[kode]) return;

            const dimInfo = getDimensiInfoById(dimId);
            const rb = rubrik.find(r => r.dimensiId === dimId);
            const indikator = rb ? (rb[kode.toLowerCase()] || '') : '';
            const aspek = rb ? (rb.aspek || '') : '';

            const entry = {
                dimId,
                dimInfo,
                kode,
                bobot: KOKU_SKALA_MAP[kode].bobot,
                indikator,
                aspek,
                tema: prog.tema,
                bentuk: prog.bentuk
            };

            hasilDimProg.push(entry);

            if (!agregasiDimensi.has(dimId)) {
                agregasiDimensi.set(dimId, { dimInfo, items: [] });
            }
            agregasiDimensi.get(dimId).items.push(entry);
        });

        if (hasilDimProg.length > 0) {
            rincianProgram.push({
                program: prog,
                hasilDimensi: hasilDimProg,
                catatan: rec.catatan || ''
            });
            if (rec.catatan && rec.catatan.trim()) {
                catatanPendidikList.push(`${prog.tema}: ${rec.catatan.trim()}`);
            }
        }
    });

    // Ringkas predikat akhir per dimensi unik dalam semester tersebut
    const dimensiRingkas = Array.from(agregasiDimensi.values()).map(group => {
        const avgBobot = group.items.reduce((sum, it) => sum + it.bobot, 0) / group.items.length;
        const predikatAkhir = konversiRataBobotKePredikatKoku(avgBobot);
        // Ambil item yang paling representatif (tertinggi jika kuat, terendah jika perlu penguatan)
        const urut = [...group.items].sort((a, b) => b.bobot - a.bobot);
        const refItem = (predikatAkhir === 'SB' || predikatAkhir === 'B') ? urut[0] : urut[urut.length - 1];

        return {
            dimId: group.dimInfo.id,
            dimInfo: group.dimInfo,
            predikat: predikatAkhir,
            labelPredikat: KOKU_SKALA_MAP[predikatAkhir]?.label || predikatAkhir,
            indikator: refItem.indikator,
            aspek: refItem.aspek,
            tema: refItem.tema,
            items: group.items
        };
    });

    const temaList = [...new Set(rincianProgram.map(r => r.program.tema))];

    return {
        semester: String(semester),
        programAktifSemester: semuaProgram,
        rincianProgram,
        dimensiRingkas,
        temaList,
        catatanPendidikList,
        adaNilai: dimensiRingkas.length > 0
    };
}

// Menyusun 1 Paragraf Deskripsi Rapor Kokurikuler Resmi (3 Gaya Sesuai Lampiran Hal. 67)
function rakitNarasiKokurikuler(namaSiswa, rekap, gaya = 'gaya1') {
    if (!rekap || !rekap.adaNilai) return '';

    const kuat = rekap.dimensiRingkas.filter(d => d.predikat === 'SB' || d.predikat === 'B');
    const perluLatih = rekap.dimensiRingkas.filter(d => d.predikat === 'C' || d.predikat === 'K');

    const namaPanggil = namaSiswa.trim();
    const temaGabung = gabungDaftarBahasaIndo(rekap.temaList.map(t => `"${t}"`));

    // GAYA 1: Detail Rubrik (Menyebut dimensi + indikator rubrik capaiannya)
    if (gaya === 'gaya1') {
        const kalimat = [];

        if (kuat.length > 0) {
            const frasaKuat = kuat.map(d => {
                const predKata = d.predikat === 'SB' ? 'sangat baik' : 'baik';
                const ind = d.indikator ? ` dengan ${hurufKecilAwal(d.indikator)}` : '';
                return `sudah ${predKata} dalam ${d.dimInfo.singkat.toLowerCase()}${ind}`;
            });
            kalimat.push(`Ananda ${namaPanggil} ${gabungDaftarBahasaIndo(frasaKuat)}.`);
        }

        if (perluLatih.length > 0) {
            const frasaLatih = perluLatih.map(d => {
                const detail = d.aspek ? ` khususnya dalam ${hurufKecilAwal(d.aspek)}` : '';
                return `${d.dimInfo.singkat.toLowerCase()}${detail}`;
            });
            if (kuat.length > 0) {
                kalimat.push(`Selain itu, Ananda masih perlu berlatih dalam menguatkan ${gabungDaftarBahasaIndo(frasaLatih)}.`);
            } else {
                kalimat.push(`Ananda ${namaPanggil} mulai menunjukkan perkembangan dan masih perlu berlatih secara bertahap dalam menguatkan ${gabungDaftarBahasaIndo(frasaLatih)}.`);
            }
        } else if (kuat.length > 0) {
            kalimat.push(`Terus pertahankan semangat dan konsistensi dalam kegiatan kokurikuler berikutnya.`);
        }

        return kalimat.join(' ');
    }

    // GAYA 2: Kontekstual Aktivitas (Mengaitkan dimensi dengan aktivitas/kegiatan tema)
    if (gaya === 'gaya2') {
        const bagian = [];

        if (kuat.length > 0) {
            const frasaKuat = kuat.map(d => {
                const predKata = d.predikat === 'SB' ? 'sangat baik' : 'baik';
                return `sudah ${predKata} dalam ${d.dimInfo.singkat.toLowerCase()} saat mengikuti kegiatan ${d.tema}`;
            });
            bagian.push(`Ananda ${namaPanggil} ${gabungDaftarBahasaIndo(frasaKuat)}`);
        }

        if (perluLatih.length > 0) {
            const frasaLatih = perluLatih.map(d => `${d.dimInfo.singkat.toLowerCase()} pada kegiatan ${d.tema}`);
            if (bagian.length > 0) {
                return `${bagian.join(', ')}, dan masih perlu berlatih dalam menguatkan ${gabungDaftarBahasaIndo(frasaLatih)}.`;
            }
            return `Ananda ${namaPanggil} mulai menunjukkan partisipasi aktif dan masih perlu terus berlatih dalam menguatkan ${gabungDaftarBahasaIndo(frasaLatih)}.`;
        }

        return `${bagian.join(', ')}. Ananda diharapkan terus menjaga konsistensi perilaku positif tersebut di sekolah maupun di rumah.`;
    }

    // GAYA 3: Ringkas Tema (Paling padat & rapi untuk kolom e-Rapor)
    const sbList = kuat.filter(d => d.predikat === 'SB').map(d => d.dimInfo.singkat.toLowerCase());
    const bList = kuat.filter(d => d.predikat === 'B').map(d => d.dimInfo.singkat.toLowerCase());
    const latihList = perluLatih.map(d => d.dimInfo.singkat.toLowerCase());

    const klausa = [];
    if (sbList.length > 0) klausa.push(`sangat baik dalam ${gabungDaftarBahasaIndo(sbList)}`);
    if (bList.length > 0) klausa.push(`baik dalam ${gabungDaftarBahasaIndo(bList)}`);

    if (klausa.length > 0 && latihList.length > 0) {
        return `Ananda ${namaPanggil} sudah ${klausa.join(' serta ')} dan masih perlu berlatih dalam ${gabungDaftarBahasaIndo(latihList)} pada kegiatan kokurikuler bertema ${temaGabung}.`;
    }
    if (klausa.length > 0) {
        return `Ananda ${namaPanggil} sudah ${klausa.join(' serta ')} pada kegiatan kokurikuler bertema ${temaGabung}.`;
    }
    return `Ananda ${namaPanggil} mulai berkembang dan masih perlu terus berlatih dalam ${gabungDaftarBahasaIndo(latihList)} pada kegiatan kokurikuler bertema ${temaGabung}.`;
}

// Mengambil teks deskripsi final siswa (prioritas: teks suntingan guru, fallback: rakitan otomatis)
function getDeskripsiFinalKokurikulerSiswa(siswa, semester, gayaFallback = 'gaya1') {
    const customStore = EduDB.get('kokurikuler_rapor_custom', {});
    const saved = customStore[semester] && customStore[semester][siswa.id] ? customStore[semester][siswa.id] : null;
    const rekap = hitungRekapKokurikulerSiswaSemester(siswa.id, semester);

    if (saved && saved.teksCustom && saved.teksCustom.trim()) {
        return {
            rekap,
            teks: saved.teksCustom.trim(),
            isCustom: true,
            gaya: saved.gaya || gayaFallback
        };
    }

    const gayaPakai = (saved && saved.gaya) || gayaFallback;
    return {
        rekap,
        teks: rakitNarasiKokurikuler(siswa.nama, rekap, gayaPakai),
        isCustom: false,
        gaya: gayaPakai
    };
}

// =========================================================
// HALAMAN 3.4 NILAI & RAPOR KOKURIKULER (#/guru/kokurikuler/rapor)
// =========================================================
function renderKokurikulerRaporPage(params = {}) {
    const semesterAktif = params.semester === '2' ? '2' : '1';
    const gayaAktif = GAYA_NARASI_KOKURIKULER[params.gaya] ? params.gaya : 'gaya1';

    const cfg = getKokuConfig();
    const daftarSiswa = EduDB.get('siswa', []);
    const programSemester = EduDB.get('kokurikuler_program', []).filter(p => String(p.semester) === semesterAktif);
    const totalJpSemester = programSemester.reduce((sum, p) => sum + (Number(p.alokasiJP) || 0), 0);

    if (daftarSiswa.length === 0) {
        renderGuruLayout({
            title: '3.4 Nilai & Rapor Kokurikuler',
            subtitle: 'Penggabungan nilai & 1 paragraf deskripsi rapor kokurikuler per semester.',
            backUrl: '/guru/kokurikuler',
            backLabel: 'Kembali ke Kokurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Kokurikuler', url: '/guru/kokurikuler' },
                { label: 'Nilai & Rapor' }
            ],
            content: `<section class="empty-page-card"><h2>Belum Ada Data Siswa</h2><p>Tambahkan siswa pada menu 1.1 Data Siswa terlebih dahulu.</p></section>`
        });
        return;
    }

    let siswaSudahDinilai = 0;
    let totalSB = 0;
    let totalB = 0;
    let totalPerluLatih = 0;

    const kartuSiswaHTML = daftarSiswa.map((sw, idx) => {
        const data = getDeskripsiFinalKokurikulerSiswa(sw, semesterAktif, gayaAktif);
        const rekap = data.rekap;

        if (rekap.adaNilai) {
            siswaSudahDinilai++;
            rekap.dimensiRingkas.forEach(d => {
                if (d.predikat === 'SB') totalSB++;
                else if (d.predikat === 'B') totalB++;
                else totalPerluLatih++;
            });
        }

        const predikatChipsHTML = rekap.dimensiRingkas.length === 0
            ? `<span class="status-pill status-neutral">Belum ada nilai sumatif pada Semester ${semesterAktif}</span>`
            : rekap.dimensiRingkas.map(d => `
                <span class="koku-rapor-dim-pill ${KOKU_SKALA_MAP[d.predikat]?.cls || ''}">
                    <strong>${d.dimInfo.kode}</strong> ${escapeHtml(d.dimInfo.singkat)}: <strong>${d.predikat}</strong>
                </span>
            `).join('');

        const rincianProgBadges = rekap.rincianProgram.map(rp =>
            `<span class="koku-mini-tag">${escapeHtml(rp.program.tema)} (${rp.program.alokasiJP} JP)</span>`
        ).join('');

        return `
            <article class="panel-card koku-rapor-student-card">
                <div class="koku-rapor-stu-head">
                    <div class="koku-rapor-stu-title">
                        <span class="menu-number">${idx + 1}</span>
                        <div>
                            <h3>${escapeHtml(sw.nama)}</h3>
                            <span class="siswa-cell-sub">NISN: ${escapeHtml(sw.nisn || '-')} • Kelas ${cfg.kelasSD} • Semester ${semesterAktif}</span>
                        </div>
                    </div>

                    <div class="action-group no-print">
                        ${data.isCustom ? `<span class="saved-mini-tag">✓ Diedit Manual</span>` : `<span class="status-pill status-neutral">Otomatis (${gayaAktif.toUpperCase()})</span>`}
                        <button type="button" class="btn-sm btn-soft-primary" onclick="salinTeksLangsung('koku-narasi-${sw.id}')">
                            📋 Salin ke e-Rapor
                        </button>
                    </div>
                </div>

                <!-- Predikat Gabungan per Dimensi Fokus -->
                <div class="koku-rapor-dims-row">
                    ${predikatChipsHTML}
                </div>

                ${rincianProgBadges ? `
                    <div class="koku-rapor-progs-row">
                        <span class="siswa-cell-sub">Program tergabung:</span>
                        ${rincianProgBadges}
                    </div>
                ` : ''}

                <!-- Kotak 1 Paragraf Deskripsi Kolom Kokurikuler di Rapor -->
                <div class="koku-rapor-desc-box">
                    <label for="koku-narasi-${sw.id}">Deskripsi Kolom Kokurikuler pada Rapor:</label>
                    <textarea id="koku-narasi-${sw.id}" class="form-control koku-rapor-textarea" rows="3"
                        placeholder="Nilai sumatif pada 3.3 belum diisi untuk siswa ini...">${escapeHtml(data.teks)}</textarea>

                    <div class="koku-rapor-desc-actions no-print">
                        <span class="field-hint">
                            ${rekap.catatanPendidikList.length > 0
                                ? `Catatan pendidik: ${escapeHtml(rekap.catatanPendidikList.join(' | '))}`
                                : 'Anda bebas menyunting kalimat di atas agar makin personal lalu klik Simpan Edit.'}
                        </span>
                        <div class="action-group">
                            ${data.isCustom ? `
                                <button type="button" class="btn-sm btn-soft-neutral" onclick="resetNarasiKokurikulerSiswa('${sw.id}', '${semesterAktif}', '${gayaAktif}')">
                                    Reset Otomatis
                                </button>
                            ` : ''}
                            <button type="button" class="btn-sm btn-soft-success" onclick="simpanNarasiCustomKoku('${sw.id}', '${semesterAktif}', '${gayaAktif}')">
                                ✓ Simpan Edit
                            </button>
                        </div>
                    </div>
                </div>
            </article>
        `;
    }).join('');

    const content = `
        <!-- PANEL KONTROL SEMESTER, GAYA NARASI & EKSPOR -->
        <section class="panel-card rekap-filter-card no-print">
            <div class="profil-toolbar">
                <div class="profil-select-group">
                    <div class="form-group" style="margin-bottom: 0; min-width: 190px;">
                        <label for="koku-rapor-sem">Pilih Semester Rapor</label>
                        <select id="koku-rapor-sem" class="form-control"
                            onchange="navigateTo('/guru/kokurikuler/rapor?semester=' + this.value + '&gaya=${gayaAktif}')">
                            <option value="1" ${semesterAktif === '1' ? 'selected' : ''}>Semester 1 (Ganjil)</option>
                            <option value="2" ${semesterAktif === '2' ? 'selected' : ''}>Semester 2 (Genap)</option>
                        </select>
                    </div>

                    <div class="form-group" style="margin-bottom: 0; min-width: 260px;">
                        <label for="koku-rapor-gaya">Gaya Deskripsi Rapor (Lampiran Panduan Hal. 67)</label>
                        <select id="koku-rapor-gaya" class="form-control"
                            onchange="navigateTo('/guru/kokurikuler/rapor?semester=${semesterAktif}&gaya=' + this.value)">
                            ${Object.entries(GAYA_NARASI_KOKURIKULER).map(([kode, label]) => `
                                <option value="${kode}" ${gayaAktif === kode ? 'selected' : ''}>${label}</option>
                            `).join('')}
                        </select>
                    </div>
                </div>

                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="unduhRaporKokurikulerCSV('${semesterAktif}', '${gayaAktif}')">
                        📥 Unduh Rekap (.csv)
                    </button>
                    <button type="button" class="btn btn-primary" onclick="window.print()">
                        🖨️ Cetak Rapor Kokurikuler (PDF)
                    </button>
                </div>
            </div>

            <div class="koku-fmt-program-meta">
                <span class="day-badge">Kelas ${cfg.kelasSD} • Tahun Ajaran ${escapeHtml(cfg.tahunAjaran)}</span>
                <span class="bobot-pill">${programSemester.length} Program • ${totalJpSemester} JP</span>
                <span class="siswa-cell-sub">
                    Aturan Panduan 2025: Seluruh kegiatan kokurikuler dalam 1 semester digabung menjadi <strong>1 deskripsi terpadu</strong> per murid.
                </span>
            </div>
        </section>

        <!-- STATISTIK RINGKAS SEMESTER -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Program Semester ${semesterAktif}</span>
                <strong class="stat-value">${programSemester.length} Program</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Siswa Sudah Dinilai</span>
                <strong class="stat-value">${siswaSudahDinilai} / ${daftarSiswa.length}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Dimensi SB / B</span>
                <strong class="stat-value" style="color: #166534;">${totalSB} / ${totalB}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Perlu Penguatan (C/K)</span>
                <strong class="stat-value" style="color: #b45309;">${totalPerluLatih}</strong>
            </div>
        </section>

        ${programSemester.length === 0 ? `
            <section class="empty-page-card">
                <div class="empty-icon">📑</div>
                <h2>Belum Ada Program pada Semester ${semesterAktif}</h2>
                <p>Tambahkan program kokurikuler untuk Semester ${semesterAktif} di <strong>3.1 Perencanaan</strong> lalu beri nilai di <strong>3.3 Asesmen Sumatif</strong>.</p>
                <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/kokurikuler/program')">
                    Buka 3.1 Perencanaan Kokurikuler →
                </button>
            </section>
        ` : `
            <div class="dpl-printable-area">
                ${kartuSiswaHTML}
            </div>
        `}
    `;

    renderGuruLayout({
        title: `3.4 Nilai & Rapor Kokurikuler — Semester ${semesterAktif}`,
        subtitle: 'Penggabungan predikat dimensi fokus dan 1 paragraf deskripsi rapor kokurikuler setiap siswa.',
        backUrl: '/guru/kokurikuler',
        backLabel: 'Kembali ke Kokurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Kokurikuler', url: '/guru/kokurikuler' },
            { label: 'Nilai & Rapor Kokurikuler' }
        ],
        content
    });
}

function simpanNarasiCustomKoku(siswaId, semester, gaya) {
    const teks = (document.getElementById(`koku-narasi-${siswaId}`)?.value || '').trim();
    if (!teks) {
        showToast('Teks deskripsi tidak boleh kosong.', 'warning');
        return;
    }

    const store = EduDB.get('kokurikuler_rapor_custom', {});
    if (!store[semester]) store[semester] = {};
    store[semester][siswaId] = {
        gaya,
        teksCustom: teks,
        updatedAt: new Date().toISOString()
    };

    EduDB.set('kokurikuler_rapor_custom', store);
    showToast('✓ Deskripsi rapor kokurikuler siswa berhasil disimpan!', 'success');
    renderKokurikulerRaporPage({ semester, gaya });
}

function resetNarasiKokurikulerSiswa(siswaId, semester, gaya) {
    const store = EduDB.get('kokurikuler_rapor_custom', {});
    if (store[semester] && store[semester][siswaId]) {
        delete store[semester][siswaId];
        EduDB.set('kokurikuler_rapor_custom', store);
    }
    showToast('Deskripsi dikembalikan ke susunan otomatis dari rubrik.', 'info');
    renderKokurikulerRaporPage({ semester, gaya });
}

function unduhRaporKokurikulerCSV(semester, gaya) {
    const daftarSiswa = EduDB.get('siswa', []);
    if (daftarSiswa.length === 0) return;

    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = ['No', 'NISN', 'Nama Siswa', 'Semester', 'Predikat Dimensi Fokus', 'Deskripsi Rapor Kokurikuler'];
    const lines = [headers.map(escapeCsv).join(',')];

    daftarSiswa.forEach((sw, idx) => {
        const data = getDeskripsiFinalKokurikulerSiswa(sw, semester, gaya);
        const predStr = data.rekap.dimensiRingkas
            .map(d => `${d.dimInfo.singkat}: ${d.predikat}`)
            .join('; ');
        lines.push([idx + 1, sw.nisn || '-', sw.nama, `Semester ${semester}`, predStr, data.teks].map(escapeCsv).join(','));
    });

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Rapor-Kokurikuler-Semester-${semester}-${getTodayDateString()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('✓ File Rapor Kokurikuler (.csv) berhasil diunduh!', 'success');
}

// =========================================================
// HALAMAN 3.5 EVALUASI & TINDAK LANJUT (#/guru/kokurikuler/evaluasi)
// (MODEL MASUKAN - PROSES - KELUARAN - HASIL, PANDUAN HAL. 60-62)
// =========================================================
function renderKokurikulerEvaluasiPage(params = {}) {
    const semuaProgram = EduDB.get('kokurikuler_program', []);

    if (semuaProgram.length === 0) {
        renderGuruLayout({
            title: '3.5 Evaluasi & Tindak Lanjut Kokurikuler',
            subtitle: 'Evaluasi program model Masukan, Proses, Keluaran, dan Hasil beserta rencana tindak lanjut.',
            backUrl: '/guru/kokurikuler',
            backLabel: 'Kembali ke Kokurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Kokurikuler', url: '/guru/kokurikuler' },
                { label: 'Evaluasi & Tindak Lanjut' }
            ],
            content: `
                <section class="empty-page-card">
                    <div class="empty-icon">🔍</div>
                    <h2>Belum Ada Program untuk Dievaluasi</h2>
                    <p>Buat program pada <strong>3.1 Perencanaan Kokurikuler</strong> terlebih dahulu.</p>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/kokurikuler/program')">
                        Buka 3.1 Perencanaan Kokurikuler →
                    </button>
                </section>
            `
        });
        return;
    }

    const programAktif = semuaProgram.find(p => p.id === params.program) || semuaProgram[0];
    const semuaEval = EduDB.get('kokurikuler_evaluasi', {});
    const saved = semuaEval[programAktif.id] || null;

    // Tarik data realisasi otomatis dari 3.2 Formatif & 3.3 Sumatif sebagai bukti autentik
    const arsipFmt = (EduDB.get('kokurikuler_formatif', {})[programAktif.id]) || {};
    const jumlahSesiFmt = Object.keys(arsipFmt).length;

    const sumProg = (EduDB.get('kokurikuler_sumatif', {})[programAktif.id]) || null;
    let totalEntriSum = 0;
    let totalBaikKeAtas = 0;
    let siswaSumDinilai = 0;

    if (sumProg && sumProg.nilaiSiswa) {
        Object.values(sumProg.nilaiSiswa).forEach(rec => {
            const vals = Object.values(rec.predikat || {}).filter(Boolean);
            if (vals.length > 0) siswaSumDinilai++;
            vals.forEach(v => {
                totalEntriSum++;
                if (v === 'SB' || v === 'B') totalBaikKeAtas++;
            });
        });
    }
    const persenTuntasKoku = totalEntriSum > 0 ? Math.round((totalBaikKeAtas / totalEntriSum) * 100) : 0;

    const evalData = {
        tanggal: saved?.tanggal || getTodayDateString(),
        pelaksana: saved?.pelaksana || 'Koordinator Kokurikuler & Guru Kelas',
        rekomendasi: saved?.rekomendasi || 'Lanjutkan dengan Perbaikan',
        masukan: saved?.masukan || { skala: 'Baik', catatan: '' },
        proses: saved?.proses || { skala: 'Baik', catatan: '' },
        keluaran: saved?.keluaran || { skala: 'Baik', catatan: '' },
        hasil: saved?.hasil || { skala: 'Baik', catatan: '' },
        tindakLanjut: saved?.tindakLanjut || {
            perencanaan: '',
            kompetensiGuru: '',
            sarpras: '',
            partisipasi: ''
        },
        savedAt: saved?.savedAt || null
    };

    const buatBlokKomponenEval = (kode, judul, panduan, dataKomp) => `
        <div class="eval-comp-card">
            <div class="eval-comp-head">
                <div>
                    <h3>${judul}</h3>
                    <p>${panduan}</p>
                </div>
                <select id="eval-skala-${kode}" class="form-control eval-skala-select">
                    ${SKALA_EVALUASI_PROGRAM.map(sk => `
                        <option value="${sk}" ${dataKomp.skala === sk ? 'selected' : ''}>${sk}</option>
                    `).join('')}
                </select>
            </div>
            <textarea id="eval-cat-${kode}" class="form-control" rows="2"
                placeholder="Tulis temuan kekuatan, hambatan, atau bukti autentik pada aspek ${judul.toLowerCase()}...">${escapeHtml(dataKomp.catatan || '')}</textarea>
        </div>
    `;

    const content = `
        <!-- PEMILIH PROGRAM & BUKTI AUTENTIK OTOMATIS -->
        <section class="panel-card rekap-filter-card no-print">
            <div class="rekap-filter-inner">
                <div class="form-group" style="margin-bottom:0; flex: 1; min-width: 260px;">
                    <label for="eval-select-prog">Pilih Program Kokurikuler yang Dievaluasi</label>
                    <select id="eval-select-prog" class="form-control"
                        onchange="navigateTo('/guru/kokurikuler/evaluasi?program=' + this.value)">
                        ${semuaProgram.map(p => `
                            <option value="${p.id}" ${p.id === programAktif.id ? 'selected' : ''}>
                                [Sem ${p.semester}] ${escapeHtml(p.tema)} ${semuaEval[p.id] ? '✓' : ''}
                            </option>
                        `).join('')}
                    </select>
                </div>

                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="window.print()">
                        🖨️ Cetak Laporan Evaluasi (PDF)
                    </button>
                </div>
            </div>
        </section>

        <!-- RINGKASAN BUKTI OTOMATIS DARI 3.1 - 3.3 -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Alokasi Waktu</span>
                <strong class="stat-value">${programAktif.alokasiJP} JP</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Observasi Formatif (3.2)</span>
                <strong class="stat-value">${jumlahSesiFmt} Sesi</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Siswa Dinilai Sumatif (3.3)</span>
                <strong class="stat-value">${siswaSumDinilai} Siswa</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Capaian Baik & Sangat Baik</span>
                <strong class="stat-value" style="color: #166534;">${totalEntriSum > 0 ? persenTuntasKoku + '%' : '—'}</strong>
            </div>
        </section>

        <!-- FORMULIR EVALUASI 4 KOMPONEN & TINDAK LANJUT -->
        <div class="dpl-printable-area">
            <form id="form-eval-koku" onsubmit="simpanEvaluasiKokurikuler(event, '${programAktif.id}')">
                <section class="panel-card">
                    <div class="panel-header panel-header-flex">
                        <div>
                            <h2>1. Identitas & Keputusan Evaluasi</h2>
                            <p>Program: <strong>${escapeHtml(programAktif.tema)}</strong> (Semester ${programAktif.semester})</p>
                        </div>
                        ${evalData.savedAt ? `
                            <span class="saved-mini-tag">✓ Evaluasi tersimpan (${formatJamSimpan(evalData.savedAt)})</span>
                        ` : ''}
                    </div>

                    <div class="form-grid-4">
                        <div class="form-group">
                            <label for="eval-tanggal">Tanggal Evaluasi</label>
                            <input type="date" id="eval-tanggal" class="form-control" value="${evalData.tanggal}" required>
                        </div>
                        <div class="form-group span-2">
                            <label for="eval-pelaksana">Pelaksana / Tim Evaluasi</label>
                            <input type="text" id="eval-pelaksana" class="form-control" value="${escapeHtml(evalData.pelaksana)}" required>
                        </div>
                        <div class="form-group">
                            <label for="eval-rekomendasi">Keputusan Rekomendasi</label>
                            <select id="eval-rekomendasi" class="form-control" required>
                                ${REKOMENDASI_EVALUASI_KOKU.map(rk => `
                                    <option value="${rk}" ${evalData.rekomendasi === rk ? 'selected' : ''}>${rk}</option>
                                `).join('')}
                            </select>
                        </div>
                    </div>
                </section>

                <section class="panel-card">
                    <div class="panel-header">
                        <h2>2. Evaluasi 4 Komponen (Model Panduan Kokurikuler 2025)</h2>
                        <p>Nilai keterlaksanaan berdasarkan Masukan (Input), Proses (Process), Keluaran (Output), dan Hasil (Outcome).</p>
                    </div>

                    <div class="eval-4-stack">
                        ${buatBlokKomponenEval(
                            'masukan',
                            'A. Masukan (Input)',
                            'Kesesuaian perencanaan, pemanfaatan sumber daya fisik/lingkungan/mitra, dan kesiapan fasilitator.',
                            evalData.masukan
                        )}
                        ${buatBlokKomponenEval(
                            'proses',
                            'B. Proses (Process)',
                            'Keterlibatan aktif & antusiasme seluruh murid, ketepatan jadwal, serta pelaksanaan alur Memahami–Mengaplikasi–Merefleksi.',
                            evalData.proses
                        )}
                        ${buatBlokKomponenEval(
                            'keluaran',
                            'C. Keluaran (Output)',
                            `Kelancaran kegiatan dan perubahan sikap, keterampilan, serta pengetahuan murid (Data sumatif 3.3: ${persenTuntasKoku}% predikat B/SB).`,
                            evalData.keluaran
                        )}
                        ${buatBlokKomponenEval(
                            'hasil',
                            'D. Hasil (Outcome)',
                            'Dampak jangka panjang pembiasaan positif pada murid di sekolah, rumah (umpan balik orang tua), dan masyarakat.',
                            evalData.hasil
                        )}
                    </div>
                </section>

                <section class="panel-card">
                    <div class="panel-header">
                        <h2>3. Rencana Tindak Lanjut (4 Pilar Perbaikan)</h2>
                        <p>Langkah konkret untuk memperkuat keunggulan dan memperbaiki hambatan pada semester/tahun ajaran berikutnya.</p>
                    </div>

                    <div class="form-grid-2">
                        <div class="form-group">
                            <label for="tl-perencanaan">1) Perbaikan Perencanaan Kegiatan</label>
                            <textarea id="tl-perencanaan" class="form-control" rows="2"
                                placeholder="Penyesuaian tujuan, dimensi yang belum tercapai, strategi, atau alokasi JP...">${escapeHtml(evalData.tindakLanjut.perencanaan || '')}</textarea>
                        </div>
                        <div class="form-group">
                            <label for="tl-guru">2) Peningkatan Kompetensi Guru</label>
                            <textarea id="tl-guru" class="form-control" rows="2"
                                placeholder="Kebutuhan diskusi Hari Belajar Guru, pelatihan, atau kolaborasi lintas guru...">${escapeHtml(evalData.tindakLanjut.kompetensiGuru || '')}</textarea>
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="tl-sarpras">3) Pengadaan Sarana & Prasarana</label>
                            <textarea id="tl-sarpras" class="form-control" rows="2"
                                placeholder="Alat peraga, fasilitas pendukung, atau dukungan mitra yang diperlukan...">${escapeHtml(evalData.tindakLanjut.sarpras || '')}</textarea>
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="tl-partisipasi">4) Peningkatan Partisipasi Murid & Kemitraan</label>
                            <textarea id="tl-partisipasi" class="form-control" rows="2"
                                placeholder="Pendekatan kreatif, pelibatan orang tua, dan suasana belajar lebih inklusif...">${escapeHtml(evalData.tindakLanjut.partisipasi || '')}</textarea>
                        </div>
                    </div>

                    <div class="presensi-save-bar no-print">
                        <span class="paket-save-note">Hasil evaluasi ini juga otomatis terpantau pada <strong>Portal Kepala Sekolah</strong>.</span>
                        <button type="submit" class="btn btn-primary btn-save-presensi">
                            ✓ Simpan Evaluasi & Tindak Lanjut
                        </button>
                    </div>
                </section>
            </form>
        </div>
    `;

    renderGuruLayout({
        title: '3.5 Evaluasi & Tindak Lanjut Kokurikuler',
        subtitle: `Instrumen evaluasi Masukan–Proses–Keluaran–Hasil untuk program "${programAktif.tema}".`,
        backUrl: '/guru/kokurikuler',
        backLabel: 'Kembali ke Kokurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Kokurikuler', url: '/guru/kokurikuler' },
            { label: 'Evaluasi & Tindak Lanjut' }
        ],
        content
    });
}

function simpanEvaluasiKokurikuler(event, programId) {
    event.preventDefault();
    const semuaEval = EduDB.get('kokurikuler_evaluasi', {});

    semuaEval[programId] = {
        programId,
        tanggal: document.getElementById('eval-tanggal')?.value || getTodayDateString(),
        pelaksana: (document.getElementById('eval-pelaksana')?.value || '').trim(),
        rekomendasi: document.getElementById('eval-rekomendasi')?.value || 'Lanjutkan Program',
        masukan: {
            skala: document.getElementById('eval-skala-masukan')?.value || 'Baik',
            catatan: (document.getElementById('eval-cat-masukan')?.value || '').trim()
        },
        proses: {
            skala: document.getElementById('eval-skala-proses')?.value || 'Baik',
            catatan: (document.getElementById('eval-cat-proses')?.value || '').trim()
        },
        keluaran: {
            skala: document.getElementById('eval-skala-keluaran')?.value || 'Baik',
            catatan: (document.getElementById('eval-cat-keluaran')?.value || '').trim()
        },
        hasil: {
            skala: document.getElementById('eval-skala-hasil')?.value || 'Baik',
            catatan: (document.getElementById('eval-cat-hasil')?.value || '').trim()
        },
        tindakLanjut: {
            perencanaan: (document.getElementById('tl-perencanaan')?.value || '').trim(),
            kompetensiGuru: (document.getElementById('tl-guru')?.value || '').trim(),
            sarpras: (document.getElementById('tl-sarpras')?.value || '').trim(),
            partisipasi: (document.getElementById('tl-partisipasi')?.value || '').trim()
        },
        savedAt: new Date().toISOString()
    };

    EduDB.set('kokurikuler_evaluasi', semuaEval);
    showToast('✓ Evaluasi & tindak lanjut kokurikuler berhasil disimpan!', 'success');
    renderKokurikulerEvaluasiPage({ program: programId });
}

// =========================================================
// HOOK INTEGRASI 1: BAGIAN D PADA 2.7 RINGKASAN RAPORT SISWA
// =========================================================
function buatSectionKokurikulerUntukRaportSiswa(siswa) {
    if (!siswa) return '';
    const dSem1 = getDeskripsiFinalKokurikulerSiswa(siswa, '1', 'gaya1');
    const dSem2 = getDeskripsiFinalKokurikulerSiswa(siswa, '2', 'gaya1');

    const blokSemester = (sem, data) => {
        if (!data.rekap.adaNilai && !data.isCustom) return '';
        return `
            <div class="raport-koku-sem-box">
                <div class="raport-koku-sem-head">
                    <strong>Semester ${sem}</strong>
                    <div class="bentuk-tags">
                        ${data.rekap.dimensiRingkas.map(d => `
                            <span class="koku-rapor-dim-pill ${KOKU_SKALA_MAP[d.predikat]?.cls || ''}">
                                ${escapeHtml(d.dimInfo.singkat)}: <strong>${d.predikat}</strong>
                            </span>
                        `).join('')}
                    </div>
                </div>
                <p class="raport-koku-sem-text">${escapeHtml(data.teks)}</p>
            </div>
        `;
    };

    const isi = blokSemester('1', dSem1) + blokSemester('2', dSem2);

    return `
        <section class="panel-card">
            <h3 class="section-mini-title">D. Nilai & Deskripsi Kokurikuler (Sinkron 3.4 Rapor Kokurikuler)</h3>
            ${isi || `<div class="dpl-desc-empty">Belum ada nilai sumatif kokurikuler yang dicatat untuk siswa ini.</div>`}
        </section>
    `;
}

// =========================================================
// HOOK INTEGRASI 2: KARTU NILAI KOKURIKULER DI PORTAL SISWA
// =========================================================
function buatSectionNilaiKokurikulerPortalSiswa(siswaAktif) {
    if (!siswaAktif) return '';
    const dSem1 = getDeskripsiFinalKokurikulerSiswa(siswaAktif, '1', 'gaya1');
    const dSem2 = getDeskripsiFinalKokurikulerSiswa(siswaAktif, '2', 'gaya1');

    if (!dSem1.rekap.adaNilai && !dSem2.rekap.adaNilai && !dSem1.isCustom && !dSem2.isCustom) {
        return '';
    }

    const renderBlok = (sem, data) => {
        if (!data.rekap.adaNilai && !data.isCustom) return '';
        return `
            <div class="raport-koku-sem-box">
                <div class="raport-koku-sem-head">
                    <span class="day-badge">Kokurikuler Semester ${sem}</span>
                    <div class="bentuk-tags">
                        ${data.rekap.dimensiRingkas.map(d => `
                            <span class="koku-rapor-dim-pill ${KOKU_SKALA_MAP[d.predikat]?.cls || ''}">
                                ${escapeHtml(d.dimInfo.singkat)}: <strong>${d.predikat}</strong>
                            </span>
                        `).join('')}
                    </div>
                </div>
                <p class="raport-koku-sem-text">${escapeHtml(data.teks)}</p>
            </div>
        `;
    };

    return `
        <section class="panel-card">
            <div class="panel-header">
                <h2>Hasil & Capaian Kokurikuler Saya</h2>
                <p>Ringkasan predikat dimensi profil lulusan dan umpan balik kegiatan kokurikuler dari guru kelas.</p>
            </div>
            ${renderBlok('1', dSem1)}
            ${renderBlok('2', dSem2)}
        </section>
    `;
}

// =========================================================
// HOOK INTEGRASI 3: MONITORING KOKURIKULER DI PORTAL KEPSEK
// =========================================================
function buatSectionEvaluasiKokurikulerKepsek() {
    const cfg = getKokuConfig();
    const kuotaMax = KUOTA_JP_KOKURIKULER_SD[cfg.kelasSD] || 252;
    const semuaProgram = EduDB.get('kokurikuler_program', []);
    const semuaEval = EduDB.get('kokurikuler_evaluasi', {});
    const totalJP = semuaProgram.reduce((s, p) => s + (Number(p.alokasiJP) || 0), 0);

    const rowsHTML = semuaProgram.length === 0
        ? `<tr><td colspan="5" class="table-empty">Belum ada program kokurikuler yang direncanakan guru.</td></tr>`
        : semuaProgram.map(p => {
            const ev = semuaEval[p.id];
            const bentuk = BENTUK_KOKURIKULER[p.bentuk]?.singkat || p.bentuk;
            return `
                <tr>
                    <td>
                        <strong>${escapeHtml(p.tema)}</strong>
                        <div class="siswa-cell-sub">Semester ${p.semester} • ${bentuk}</div>
                    </td>
                    <td class="col-center"><strong>${p.alokasiJP} JP</strong></td>
                    <td class="col-center"><span class="rekap-status status-draft">${escapeHtml(p.status || 'Direncanakan')}</span></td>
                    <td class="col-center">
                        ${ev ? `<span class="saved-mini-tag">✓ ${escapeHtml(ev.rekomendasi)}</span>` : `<span class="status-pill status-neutral">Belum Dievaluasi</span>`}
                    </td>
                    <td>${ev ? escapeHtml(ev.tindakLanjut?.perencanaan || ev.keluaran?.catatan || '-') : '-'}</td>
                </tr>
            `;
        }).join('');

    return `
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Monitoring Program & Evaluasi Kokurikuler (Kelas ${cfg.kelasSD} SD)</h2>
                    <p>Realisasi kuota tahunan: <strong>${totalJP} / ${kuotaMax} JP</strong> • Tahun Ajaran ${escapeHtml(cfg.tahunAjaran)}.</p>
                </div>
            </div>
            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Program Kokurikuler</th>
                            <th style="width:95px;" class="col-center">Alokasi</th>
                            <th style="width:125px;" class="col-center">Status</th>
                            <th style="width:205px;" class="col-center">Rekomendasi Evaluasi</th>
                            <th>Catatan Tindak Lanjut</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHTML}
                    </tbody>
                </table>
            </div>
        </section>
    `;
}