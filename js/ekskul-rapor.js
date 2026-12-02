/* =========================================================
   TAHAP 19: MODUL 4.4 REKAP NILAI & RAPOR EKSKUL
   + INTEGRASI 2.7 RAPORT TERPADU, PORTAL SISWA & KEPSEK
   ========================================================= */

// Helper format teks natural Bahasa Indonesia
function ekHurufKecilAwal(teks) {
    if (!teks) return '';
    const bersih = String(teks).trim().replace(/\.$/, '');
    if (/^[A-Z][a-z]/.test(bersih)) {
        return bersih.charAt(0).toLowerCase() + bersih.slice(1);
    }
    return bersih;
}

function ekGabungDaftar(arr) {
    if (!arr || arr.length === 0) return '';
    if (arr.length === 1) return arr[0];
    if (arr.length === 2) return `${arr[0]} dan ${arr[1]}`;
    return `${arr.slice(0, -1).join(', ')}, serta ${arr[arr.length - 1]}`;
}

function getPredikatClassEk(kode) {
    if (kode === 'A') return 'ks-sb';
    if (kode === 'B') return 'ks-b';
    if (kode === 'C') return 'ks-c';
    if (kode === 'D') return 'ks-k';
    return 'dpl-kosong';
}

// =========================================================
// GENERATOR DESKRIPSI RAPOR EKSKUL OTOMATIS (100% MANUAL)
// =========================================================
function rakitDeskripsiRaporEkskul(siswa, ekskul, cfgEk, nilaiRec, rekapHadir, indikatorList) {
    if (!nilaiRec || !nilaiRec.predikatKode) return '';

    const nama = siswa.nama.trim();
    const namaEk = ekskul.nama.trim();
    const predFrasa = {
        A: 'sangat baik',
        B: 'baik',
        C: 'cukup baik',
        D: 'masih perlu bimbingan'
    }[nilaiRec.predikatKode] || 'baik';

    const kalimat = [];

    // 1. Kalimat Pembuka (Predikat + Kehadiran dari 4.2)
    const infoHadir = rekapHadir && rekapHadir.totalSesi > 0
        ? ` dengan tingkat kehadiran ${rekapHadir.persen}%`
        : '';
    kalimat.push(`Ananda ${nama} mengikuti kegiatan ekstrakurikuler ${namaEk} secara ${predFrasa}${infoHadir}.`);

    // 2. Kalimat Khusus Kepramukaan (SKU & SKK/TKK)
    if (cfgEk.kategori === 'pramuka') {
        const skuTuntas = nilaiRec.sku && nilaiRec.sku !== 'Belum Tuntas' ? nilaiRec.sku : '';
        const skkExtra = (nilaiRec.skkLain || '')
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);
        const semuaSkk = [...new Set([...(nilaiRec.skkList || []), ...skkExtra])];

        if (skuTuntas && semuaSkk.length > 0) {
            kalimat.push(`Dalam uji kecakapan, Ananda telah menuntaskan SKU tingkat ${skuTuntas} serta meraih TKK/SKK ${ekGabungDaftar(semuaSkk)}.`);
        } else if (skuTuntas) {
            kalimat.push(`Dalam uji kecakapan, Ananda telah menuntaskan SKU tingkat ${skuTuntas}.`);
        } else if (semuaSkk.length > 0) {
            kalimat.push(`Ananda telah meraih kecakapan khusus (TKK/SKK) di bidang ${ekGabungDaftar(semuaSkk)}.`);
        }
    }

    // 3. Sorotan Indikator Keterampilan Tertinggi & Saran Pengembangan Terendah
    const skorIndikator = (indikatorList || [])
        .map((teks, idx) => ({
            teks,
            skor: Number(nilaiRec.keterampilan?.[idx]) || 0
        }))
        .filter(item => item.skor > 0);

    const skorUniversal = [
        { teks: 'kedisiplinan dan ketertiban latihan', skor: Number(nilaiRec.universal?.kehadiran) || 0 },
        { teks: 'sikap kerja sama dan tanggung jawab', skor: Number(nilaiRec.universal?.sikap) || 0 },
        { teks: 'keaktifan berpartisipasi dalam latihan', skor: Number(nilaiRec.universal?.keaktifan) || 0 }
    ].filter(item => item.skor > 0);

    if (skorIndikator.length > 0) {
        const urutInd = [...skorIndikator].sort((a, b) => b.skor - a.skor);
        const terbaik = urutInd[0];
        const terendah = urutInd[urutInd.length - 1];

        if (terbaik.skor >= 3) {
            kalimat.push(`Ananda menunjukkan keterampilan menonjol dalam ${ekHurufKecilAwal(terbaik.teks)}.`);
        } else {
            kalimat.push(`Ananda mulai memahami dasar ${ekHurufKecilAwal(terbaik.teks)}.`);
        }

        // 4. Prestasi / Pentas (jika diisi pembina)
        if (nilaiRec.prestasi && nilaiRec.prestasi.trim()) {
            kalimat.push(`Selain itu, Ananda mencatatkan capaian membanggakan berupa ${ekHurufKecilAwal(nilaiRec.prestasi)}.`);
        }

        // 5. Saran Pengembangan
        const gabungSemua = [...skorIndikator, ...skorUniversal].sort((a, b) => a.skor - b.skor);
        const palingPerlu = gabungSemua[0];

        if (palingPerlu && palingPerlu.skor <= 2) {
            kalimat.push(`Ke depan, Ananda disarankan untuk lebih tekun berlatih dalam meningkatkan ${ekHurufKecilAwal(palingPerlu.teks)}.`);
        } else if (urutInd.length > 1 && terendah.teks !== terbaik.teks && (terbaik.skor - terendah.skor) >= 1) {
            kalimat.push(`Terus kembangkan konsistensi latihan terutama pada ${ekHurufKecilAwal(terendah.teks)}.`);
        } else {
            kalimat.push(`Pertahankan semangat, kedisiplinan, dan prestasi pada semester berikutnya.`);
        }
    } else {
        if (nilaiRec.prestasi && nilaiRec.prestasi.trim()) {
            kalimat.push(`Ananda juga mencatatkan capaian berupa ${ekHurufKecilAwal(nilaiRec.prestasi)}.`);
        }
        kalimat.push(`Terus pertahankan semangat dan keaktifan dalam setiap latihan.`);
    }

    return kalimat.join(' ');
}

// Mengambil seluruh data ekskul yang diikuti seorang siswa pada 1 semester
function getDataEkskulSiswaSemester(siswa, semester) {
    const daftarEkskul = EduDB.get('ekskul', []);
    const semuaCfg = EduDB.get('ekskul_config', {});
    const semuaNilai = EduDB.get('ekskul_penilaian', {});
    const customStore = EduDB.get('ekskul_rapor_custom', {});
    const nilaiSemester = semuaNilai[String(semester)] || {};

    const hasil = [];

    daftarEkskul.forEach(ek => {
        const cfgEk = getOrInitEkskulConfig(ek);
        const terdaftar = (semuaCfg[ek.id]?.pesertaIds || []).includes(siswa.id);
        const paketNilaiEk = nilaiSemester[ek.id] || null;
        const nilaiRec = paketNilaiEk?.nilaiSiswa?.[siswa.id] || null;

        // Tampilkan jika siswa terdaftar aktif atau sudah memiliki riwayat nilai di semester ini
        if (!terdaftar && !nilaiRec) return;

        const indikatorPakai = (paketNilaiEk?.indikatorSnapshot && paketNilaiEk.indikatorSnapshot.length > 0)
            ? paketNilaiEk.indikatorSnapshot
            : cfgEk.indikatorKeterampilan;

        const rekapHadir = typeof hitungRekapKehadiranEkskul === 'function'
            ? hitungRekapKehadiranEkskul(ek.id, siswa.id)
            : { Hadir: 0, Sakit: 0, Izin: 0, Alpa: 0, totalSesi: 0, persen: null };

        const teksOtomatis = nilaiRec
            ? rakitDeskripsiRaporEkskul(siswa, ek, cfgEk, nilaiRec, rekapHadir, indikatorPakai)
            : '';

        const customKey = `${ek.id}__${siswa.id}`;
        const savedCustom = customStore[String(semester)]?.[customKey] || null;
        const teksFinal = (savedCustom && savedCustom.trim()) ? savedCustom.trim() : teksOtomatis;

        hasil.push({
            ekskul: ek,
            cfgEk,
            nilaiRec,
            rekapHadir,
            indikatorPakai,
            teksOtomatis,
            teksFinal,
            isCustom: Boolean(savedCustom && savedCustom.trim()),
            predikatKode: nilaiRec?.predikatKode || '',
            predikatLabel: nilaiRec?.predikatLabel || '',
            rataSkor: nilaiRec?.rataSkor || null
        });
    });

    return hasil;
}

// =========================================================
// HALAMAN 4.4 REKAP NILAI & RAPOR EKSKUL
// (#/guru/ekstrakurikuler/rapor)
// =========================================================
function renderEkskulRaporPage(params = {}) {
    const semesterAktif = params.semester === '2' ? '2' : '1';
    const modeTampilan = params.mode === 'cabang' ? 'cabang' : 'siswa';
    const filterEkskul = params.ekskul || 'semua';

    const daftarEkskul = EduDB.get('ekskul', []);
    const daftarSiswa = EduDB.get('siswa', []);

    if (daftarEkskul.length === 0 || daftarSiswa.length === 0) {
        renderGuruLayout({
            title: '4.4 Rekap Nilai & Rapor Ekskul',
            subtitle: 'Rekapitulasi predikat dan deskripsi rapor ekstrakurikuler per semester.',
            backUrl: '/guru/ekstrakurikuler',
            backLabel: 'Kembali ke Ekstrakurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Ekstrakurikuler', url: '/guru/ekstrakurikuler' },
                { label: 'Rekap & Rapor Ekskul' }
            ],
            content: `
                <section class="empty-page-card">
                    <div class="empty-icon">📑</div>
                    <h2>Data Ekstrakurikuler atau Siswa Belum Lengkap</h2>
                    <p>Pastikan Anda telah mengisi <strong>1.1 Data Siswa</strong> dan <strong>1.3 Ekstrakurikuler</strong>, lalu memetakan anggota di <strong>4.1</strong>.</p>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/ekstrakurikuler/peserta')">
                        Buka 4.1 Peserta & Konfigurasi →
                    </button>
                </section>
            `
        });
        return;
    }

    // Hitung statistik keseluruhan semester
    let totalEntriNilai = 0;
    const sebaran = { A: 0, B: 0, C: 0, D: 0 };
    let siswaPunyaEkskul = 0;

    const dataPerSiswa = daftarSiswa.map(sw => {
        const listEk = getDataEkskulSiswaSemester(sw, semesterAktif);
        if (listEk.length > 0) siswaPunyaEkskul++;
        listEk.forEach(item => {
            if (item.predikatKode && sebaran[item.predikatKode] !== undefined) {
                sebaran[item.predikatKode]++;
                totalEntriNilai++;
            }
        });
        return { siswa: sw, items: listEk };
    });

    const bodyHTML = modeTampilan === 'siswa'
        ? buatTampilanRaporEkskulPerSiswa(dataPerSiswa, semesterAktif, filterEkskul)
        : buatTampilanRaporEkskulPerCabang(daftarEkskul, dataPerSiswa, semesterAktif, filterEkskul);

    const content = `
        <!-- TAB MODE TAMPILAN -->
        <div class="rekap-mode-tabs no-print">
            <button type="button" class="mode-tab-btn ${modeTampilan === 'siswa' ? 'active' : ''}"
                onclick="navigateTo('/guru/ekstrakurikuler/rapor?semester=${semesterAktif}&mode=siswa&ekskul=${filterEkskul}')">
                👤 Mode Per Siswa (Siap Rapor)
            </button>
            <button type="button" class="mode-tab-btn ${modeTampilan === 'cabang' ? 'active' : ''}"
                onclick="navigateTo('/guru/ekstrakurikuler/rapor?semester=${semesterAktif}&mode=cabang&ekskul=${filterEkskul}')">
                ⛺ Mode Per Cabang Ekskul
            </button>
        </div>

        <!-- PANEL FILTER SEMESTER, CABANG & EKSPOR -->
        <section class="panel-card rekap-filter-card no-print">
            <div class="profil-toolbar">
                <div class="profil-select-group">
                    <div class="form-group" style="margin-bottom: 0; min-width: 185px;">
                        <label for="ekrapor-sem">Pilih Semester</label>
                        <select id="ekrapor-sem" class="form-control"
                            onchange="navigateTo('/guru/ekstrakurikuler/rapor?semester=' + this.value + '&mode=${modeTampilan}&ekskul=${filterEkskul}')">
                            <option value="1" ${semesterAktif === '1' ? 'selected' : ''}>Semester 1 (Ganjil)</option>
                            <option value="2" ${semesterAktif === '2' ? 'selected' : ''}>Semester 2 (Genap)</option>
                        </select>
                    </div>

                    <div class="form-group" style="margin-bottom: 0; min-width: 225px;">
                        <label for="ekrapor-filter-ek">Filter Cabang Ekskul</label>
                        <select id="ekrapor-filter-ek" class="form-control"
                            onchange="navigateTo('/guru/ekstrakurikuler/rapor?semester=${semesterAktif}&mode=${modeTampilan}&ekskul=' + this.value)">
                            <option value="semua" ${filterEkskul === 'semua' ? 'selected' : ''}>Semua Ekstrakurikuler (${daftarEkskul.length})</option>
                            ${daftarEkskul.map(ek => `
                                <option value="${ek.id}" ${filterEkskul === ek.id ? 'selected' : ''}>${escapeHtml(ek.nama)}</option>
                            `).join('')}
                        </select>
                    </div>
                </div>

                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="unduhRaporEkskulCSV('${semesterAktif}', '${filterEkskul}')">
                        📥 Unduh Rekap (.csv)
                    </button>
                    <button type="button" class="btn btn-primary" onclick="window.print()">
                        🖨️ Cetak Rapor Ekskul (PDF)
                    </button>
                </div>
            </div>
        </section>

        <!-- STATISTIK SEBARAN PREDIKAT -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Siswa Ikut Ekskul</span>
                <strong class="stat-value">${siswaPunyaEkskul} / ${daftarSiswa.length}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Total Nilai Tercatat</span>
                <strong class="stat-value">${totalEntriNilai}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Sangat Baik (A) / Baik (B)</span>
                <strong class="stat-value" style="color: #166534;">${sebaran.A} / ${sebaran.B}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Cukup (C) / Kurang (D)</span>
                <strong class="stat-value" style="color: #b45309;">${sebaran.C} / ${sebaran.D}</strong>
            </div>
        </section>

        <div class="dpl-printable-area">
            ${bodyHTML}
        </div>
    `;

    renderGuruLayout({
        title: `4.4 Rekap Nilai & Rapor Ekskul — Semester ${semesterAktif}`,
        subtitle: 'Penggabungan seluruh ekstrakurikuler (Wajib & Pilihan) per siswa lengkap dengan deskripsi rapor otomatis.',
        backUrl: '/guru/ekstrakurikuler',
        backLabel: 'Kembali ke Ekstrakurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Ekstrakurikuler', url: '/guru/ekstrakurikuler' },
            { label: 'Rekap & Rapor Ekskul' }
        ],
        content
    });
}

// MODE A: PER SISWA (SIAP RAPOR — MENAMPILKAN MULTI-ENROLLMENT DALAM 1 KARTU SISWA)
function buatTampilanRaporEkskulPerSiswa(dataPerSiswa, semester, filterEkskul) {
    return dataPerSiswa.map((entry, idx) => {
        const sw = entry.siswa;
        const itemsTampil = filterEkskul === 'semua'
            ? entry.items
            : entry.items.filter(it => it.ekskul.id === filterEkskul);

        if (filterEkskul !== 'semua' && itemsTampil.length === 0) return '';

        const isiEkskulHTML = itemsTampil.length === 0
            ? `<div class="dpl-desc-empty">Siswa ini belum terdaftar pada cabang ekstrakurikuler mana pun.</div>`
            : itemsTampil.map(it => {
                const katInfo = EKSKUL_KATEGORI_TEMPLAT[it.cfgEk.kategori] || EKSKUL_KATEGORI_TEMPLAT.kustom;
                const textareaId = `ek-narasi-${it.ekskul.id}-${sw.id}`;
                const isPramuka = it.cfgEk.kategori === 'pramuka';
                const skuBadge = isPramuka && it.nilaiRec?.sku && it.nilaiRec.sku !== 'Belum Tuntas'
                    ? `<span class="ek-sifat-tag sifat-wajib">★ SKU: ${escapeHtml(it.nilaiRec.sku)}</span>`
                    : '';
                const skkAll = isPramuka
                    ? [...(it.nilaiRec?.skkList || []), ...(it.nilaiRec?.skkLain || '').split(',').map(x => x.trim()).filter(Boolean)]
                    : [];

                return `
                    <div class="ek-rapor-entry">
                        <div class="ek-rapor-entry-head">
                            <div class="sesi-badges-row" style="margin-bottom: 0;">
                                <strong>${escapeHtml(it.ekskul.nama)}</strong>
                                <span class="koku-bentuk-pill ${katInfo.badgeClass}">${katInfo.label}</span>
                                <span class="ek-sifat-tag ${it.cfgEk.sifat === 'Wajib' ? 'sifat-wajib' : 'sifat-pilihan'}">${it.cfgEk.sifat}</span>
                                ${skuBadge}
                                ${it.rekapHadir.totalSesi > 0
                                    ? `<span class="bentuk-chip">Hadir: ${it.rekapHadir.persen}% (${it.rekapHadir.Hadir}/${it.rekapHadir.totalSesi})</span>`
                                    : ''}
                            </div>

                            <div class="action-group">
                                ${it.predikatKode
                                    ? `<span class="koku-rapor-dim-pill ${getPredikatClassEk(it.predikatKode)}"><strong>${it.predikatLabel} (${it.predikatKode})</strong> • ${it.rataSkor}</span>`
                                    : `<span class="status-pill status-neutral">Belum Dinilai</span>`}
                                <button type="button" class="btn-sm btn-soft-neutral no-print"
                                    onclick="navigateTo('/guru/ekstrakurikuler/penilaian?ekskul=${it.ekskul.id}&semester=${semester}&siswa=${sw.id}')">
                                    Edit Nilai
                                </button>
                            </div>
                        </div>

                        ${skkAll.length > 0 ? `
                            <div class="siswa-cell-sub" style="margin-bottom: 6px;">
                                <strong>TKK / SKK Diraih:</strong> ${escapeHtml(skkAll.join(', '))}
                            </div>
                        ` : ''}

                        ${it.nilaiRec?.prestasi ? `
                            <div class="siswa-cell-sub" style="margin-bottom: 6px; color: #166534;">
                                🏆 <strong>Prestasi / Pentas:</strong> ${escapeHtml(it.nilaiRec.prestasi)}
                            </div>
                        ` : ''}

                        ${it.predikatKode || it.isCustom ? `
                            <div class="ek-rapor-desc-wrap">
                                <textarea id="${textareaId}" class="form-control koku-rapor-textarea" rows="2">${escapeHtml(it.teksFinal)}</textarea>
                                <div class="koku-rapor-desc-actions no-print">
                                    <span class="field-hint">
                                        ${it.isCustom ? '✓ Deskripsi disunting manual' : 'Dirakit otomatis dari 4.2 & 4.3 (bebas disunting)'}
                                        ${it.nilaiRec?.catatan ? ` • Catatan pembina: ${escapeHtml(it.nilaiRec.catatan)}` : ''}
                                    </span>
                                    <div class="action-group">
                                        ${it.isCustom ? `
                                            <button type="button" class="btn-sm btn-soft-neutral"
                                                onclick="resetNarasiEkskulSiswa('${it.ekskul.id}', '${sw.id}', '${semester}')">
                                                Reset Otomatis
                                            </button>
                                        ` : ''}
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="salinNarasiEkskul('${textareaId}')">
                                            📋 Salin
                                        </button>
                                        <button type="button" class="btn-sm btn-soft-success"
                                            onclick="simpanNarasiCustomEkskul('${it.ekskul.id}', '${sw.id}', '${semester}', '${textareaId}')">
                                            ✓ Simpan Edit
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ` : `
                            <div class="dpl-desc-empty compact">
                                Deskripsi rapor otomatis muncul setelah pembina menyimpan penilaian pada <strong>4.3 Penilaian Ekskul</strong>.
                            </div>
                        `}
                    </div>
                `;
            }).join('');

        return `
            <article class="panel-card koku-rapor-student-card">
                <div class="koku-rapor-stu-head">
                    <div class="koku-rapor-stu-title">
                        <span class="menu-number">${idx + 1}</span>
                        <div>
                            <h3>${escapeHtml(sw.nama)}</h3>
                            <span class="siswa-cell-sub">NISN: ${escapeHtml(sw.nisn || '-')} • Mengikuti ${itemsTampil.length} ekstrakurikuler (Semester ${semester})</span>
                        </div>
                    </div>
                    <button type="button" class="btn-sm btn-soft-primary no-print"
                        onclick="navigateTo('/guru/intrakurikuler/analisis-raport?siswa=${sw.id}')">
                        Lihat Raport Terpadu →
                    </button>
                </div>

                <div class="ek-rapor-entry-stack">
                    ${isiEkskulHTML}
                </div>
            </article>
        `;
    }).join('') || `<section class="empty-page-card"><h2>Belum Ada Anggota pada Cabang Ini</h2></section>`;
}

// MODE B: PER CABANG EKSKUL (TABEL LEGER RINGKAS)
function buatTampilanRaporEkskulPerCabang(daftarEkskul, dataPerSiswa, semester, filterEkskul) {
    const ekskulTampil = filterEkskul === 'semua'
        ? daftarEkskul
        : daftarEkskul.filter(e => e.id === filterEkskul);

    return ekskulTampil.map(ek => {
        const cfgEk = getOrInitEkskulConfig(ek);
        const katInfo = EKSKUL_KATEGORI_TEMPLAT[cfgEk.kategori] || EKSKUL_KATEGORI_TEMPLAT.kustom;
        const isPramuka = cfgEk.kategori === 'pramuka';

        const barisAnggota = [];
        dataPerSiswa.forEach(entry => {
            const match = entry.items.find(it => it.ekskul.id === ek.id);
            if (match) barisAnggota.push({ siswa: entry.siswa, item: match });
        });

        const rowsHTML = barisAnggota.length === 0
            ? `<tr><td colspan="${isPramuka ? 6 : 5}" class="table-empty">Belum ada anggota terdaftar di ${escapeHtml(ek.nama)}.</td></tr>`
            : barisAnggota.map((row, idx) => {
                const it = row.item;
                return `
                    <tr>
                        <td class="col-center">${idx + 1}</td>
                        <td>
                            <div class="siswa-cell-name">${escapeHtml(row.siswa.nama)}</div>
                            <div class="siswa-cell-sub">NISN: ${escapeHtml(row.siswa.nisn || '-')}</div>
                        </td>
                        <td class="col-center">
                            ${it.rekapHadir.totalSesi > 0
                                ? `<strong>${it.rekapHadir.persen}%</strong><div class="siswa-cell-sub">${it.rekapHadir.Hadir}/${it.rekapHadir.totalSesi}</div>`
                                : `<span class="dash-muted">—</span>`}
                        </td>
                        ${isPramuka ? `
                            <td class="col-center">
                                ${it.nilaiRec?.sku && it.nilaiRec.sku !== 'Belum Tuntas'
                                    ? `<span class="ek-sifat-tag sifat-wajib">${escapeHtml(it.nilaiRec.sku)}</span>`
                                    : `<span class="dash-muted">—</span>`}
                            </td>
                        ` : ''}
                        <td class="col-center">
                            ${it.predikatKode
                                ? `<span class="koku-rapor-dim-pill ${getPredikatClassEk(it.predikatKode)}">${it.predikatLabel} (${it.predikatKode})</span>`
                                : `<span class="status-pill status-neutral">Belum</span>`}
                        </td>
                        <td class="raport-desc-cell">${escapeHtml(it.teksFinal || '-')}</td>
                    </tr>
                `;
            }).join('');

        return `
            <section class="panel-card">
                <div class="panel-header panel-header-flex">
                    <div>
                        <div class="sesi-badges-row" style="margin-bottom:6px;">
                            <span class="koku-bentuk-pill ${katInfo.badgeClass}">${katInfo.label}</span>
                            <span class="ek-sifat-tag ${cfgEk.sifat === 'Wajib' ? 'sifat-wajib' : 'sifat-pilihan'}">${cfgEk.sifat}</span>
                            <span class="day-badge">${barisAnggota.length} Anggota</span>
                        </div>
                        <h2>${escapeHtml(ek.nama)} — Semester ${semester}</h2>
                    </div>
                    <button type="button" class="btn-sm btn-soft-primary no-print"
                        onclick="navigateTo('/guru/ekstrakurikuler/penilaian?ekskul=${ek.id}&semester=${semester}')">
                        Buka 4.3 Penilaian →
                    </button>
                </div>

                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:46px;" class="col-center">No</th>
                                <th style="min-width:170px;">Nama Siswa</th>
                                <th style="width:95px;" class="col-center">Hadir</th>
                                ${isPramuka ? `<th style="width:140px;" class="col-center">SKU</th>` : ''}
                                <th style="width:145px;" class="col-center">Predikat</th>
                                <th>Deskripsi Rapor Ekskul</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHTML}
                        </tbody>
                    </table>
                </div>
            </section>
        `;
    }).join('');
}

// =========================================================
// AKSI SIMPAN EDIT NARASI, SALIN & EKSPOR CSV
// =========================================================
function simpanNarasiCustomEkskul(ekskulId, siswaId, semester, textareaId) {
    const teks = (document.getElementById(textareaId)?.value || '').trim();
    if (!teks) {
        showToast('Teks deskripsi rapor tidak boleh kosong.', 'warning');
        return;
    }

    const store = EduDB.get('ekskul_rapor_custom', {});
    if (!store[semester]) store[semester] = {};
    store[semester][`${ekskulId}__${siswaId}`] = teks;
    EduDB.set('ekskul_rapor_custom', store);

    showToast('✓ Deskripsi rapor ekstrakurikuler berhasil disimpan!', 'success');
    handleRouteChange();
}

function resetNarasiEkskulSiswa(ekskulId, siswaId, semester) {
    const store = EduDB.get('ekskul_rapor_custom', {});
    const key = `${ekskulId}__${siswaId}`;
    if (store[semester] && store[semester][key]) {
        delete store[semester][key];
        EduDB.set('ekskul_rapor_custom', store);
    }
    showToast('Deskripsi dikembalikan ke rakitan otomatis.', 'info');
    handleRouteChange();
}

async function salinNarasiEkskul(elementId) {
    if (typeof salinTeksLangsung === 'function') {
        await salinTeksLangsung(elementId);
        return;
    }
    const el = document.getElementById(elementId);
    if (!el || !el.value.trim()) return;
    try {
        await navigator.clipboard.writeText(el.value);
    } catch (e) {
        el.select();
        document.execCommand('copy');
    }
    showToast('✓ Deskripsi rapor berhasil disalin!', 'success');
}

function unduhRaporEkskulCSV(semester, filterEkskul = 'semua') {
    const daftarSiswa = EduDB.get('siswa', []);
    if (daftarSiswa.length === 0) return;

    const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const headers = ['No', 'NISN', 'Nama Siswa', 'Semester', 'Ekstrakurikuler', 'Sifat', 'Kehadiran (%)', 'SKU/SKK', 'Predikat', 'Skor', 'Deskripsi Rapor'];
    const lines = [headers.map(escapeCsv).join(',')];

    let no = 1;
    daftarSiswa.forEach(sw => {
        const items = getDataEkskulSiswaSemester(sw, semester)
            .filter(it => filterEkskul === 'semua' || it.ekskul.id === filterEkskul);

        items.forEach(it => {
            const skuInfo = it.cfgEk.kategori === 'pramuka' && it.nilaiRec?.sku && it.nilaiRec.sku !== 'Belum Tuntas'
                ? it.nilaiRec.sku
                : '-';
            lines.push([
                no++,
                sw.nisn || '-',
                sw.nama,
                `Semester ${semester}`,
                it.ekskul.nama,
                it.cfgEk.sifat,
                it.rekapHadir.totalSesi > 0 ? `${it.rekapHadir.persen}%` : '-',
                skuInfo,
                it.predikatKode ? `${it.predikatLabel} (${it.predikatKode})` : 'Belum Dinilai',
                it.rataSkor ?? '-',
                it.teksFinal || ''
            ].map(escapeCsv).join(','));
        });
    });

    if (lines.length === 1) {
        showToast('Belum ada data ekstrakurikuler yang dapat diekspor.', 'warning');
        return;
    }

    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Rapor-Ekstrakurikuler-Semester-${semester}-${getTodayDateString()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    showToast('✓ File Rapor Ekstrakurikuler (.csv) berhasil diunduh!', 'success');
}

// =========================================================
// HOOK INTEGRASI 1: BAGIAN E PADA 2.7 RINGKASAN RAPORT SISWA
// =========================================================
function buatSectionEkskulUntukRaportSiswa(siswa) {
    if (!siswa) return '';
    const sem1 = getDataEkskulSiswaSemester(siswa, '1');
    const sem2 = getDataEkskulSiswaSemester(siswa, '2');

    // Prioritaskan menampilkan semester yang memiliki nilai; jika keduanya kosong tampilkan daftar keikutsertaan
    const gabungRows = [];
    sem1.forEach(it => { if (it.predikatKode || it.isCustom) gabungRows.push({ sem: '1', it }); });
    sem2.forEach(it => { if (it.predikatKode || it.isCustom) gabungRows.push({ sem: '2', it }); });

    const isiHTML = gabungRows.length === 0
        ? (sem1.length > 0
            ? `<div class="dpl-desc-empty">Terdaftar di: <strong>${sem1.map(x => escapeHtml(x.ekskul.nama)).join(', ')}</strong> — belum dinilai pada 4.3 Penilaian Ekskul.</div>`
            : `<div class="dpl-desc-empty">Belum ada data keikutsertaan ekstrakurikuler untuk siswa ini.</div>`)
        : `
            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 44px;" class="col-center">No</th>
                            <th style="min-width: 155px;">Ekstrakurikuler</th>
                            <th style="width: 130px;" class="col-center">Predikat</th>
                            <th>Deskripsi Capaian Ekstrakurikuler</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${gabungRows.map((row, idx) => `
                            <tr>
                                <td class="col-center">${idx + 1}</td>
                                <td>
                                    <strong>${escapeHtml(row.it.ekskul.nama)}</strong>
                                    <div class="siswa-cell-sub">Semester ${row.sem} • ${row.it.cfgEk.sifat}</div>
                                </td>
                                <td class="col-center">
                                    <span class="koku-rapor-dim-pill ${getPredikatClassEk(row.it.predikatKode)}">
                                        ${row.it.predikatLabel} (${row.it.predikatKode})
                                    </span>
                                </td>
                                <td class="raport-desc-cell">${escapeHtml(row.it.teksFinal)}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;

    return `
        <section class="panel-card">
            <h3 class="section-mini-title">E. Kegiatan & Nilai Ekstrakurikuler (Sinkron 4.4 Rapor Ekskul)</h3>
            ${isiHTML}
        </section>
    `;
}

// =========================================================
// HOOK INTEGRASI 2: KARTU EKSKUL PRIBADI DI PORTAL SISWA
// =========================================================
function buatSectionEkskulPortalSiswa(siswaAktif) {
    if (!siswaAktif) return '';
    const sem1 = getDataEkskulSiswaSemester(siswaAktif, '1');
    const sem2 = getDataEkskulSiswaSemester(siswaAktif, '2');

    // Gabungkan daftar ekskul unik yang diikuti siswa, tampilkan nilai terbaru (Sem 2 jika ada, else Sem 1)
    const mapEk = new Map();
    sem1.forEach(it => mapEk.set(it.ekskul.id, { sem: '1', it }));
    sem2.forEach(it => {
        if (!mapEk.has(it.ekskul.id) || it.predikatKode) {
            mapEk.set(it.ekskul.id, { sem: '2', it });
        }
    });

    const list = Array.from(mapEk.values());
    if (list.length === 0) return '';

    const cardsHTML = list.map(({ sem, it }) => {
        const isPramuka = it.cfgEk.kategori === 'pramuka';
        const skkAll = isPramuka
            ? [...(it.nilaiRec?.skkList || []), ...(it.nilaiRec?.skkLain || '').split(',').map(x => x.trim()).filter(Boolean)]
            : [];

        return `
            <div class="raport-koku-sem-box">
                <div class="raport-koku-sem-head">
                    <div class="sesi-badges-row" style="margin-bottom: 0;">
                        <strong>${escapeHtml(it.ekskul.nama)}</strong>
                        <span class="ek-sifat-tag ${it.cfgEk.sifat === 'Wajib' ? 'sifat-wajib' : 'sifat-pilihan'}">${it.cfgEk.sifat}</span>
                        <span class="day-badge">${escapeHtml(it.ekskul.hari || '-')} (${escapeHtml(it.ekskul.jamMulai || '')}–${escapeHtml(it.ekskul.jamSelesai || '')})</span>
                        ${it.rekapHadir.totalSesi > 0 ? `<span class="bentuk-chip">Hadir: ${it.rekapHadir.persen}%</span>` : ''}
                    </div>
                    ${it.predikatKode
                        ? `<span class="koku-rapor-dim-pill ${getPredikatClassEk(it.predikatKode)}">Sem ${sem}: ${it.predikatLabel} (${it.predikatKode})</span>`
                        : `<span class="status-pill status-neutral">Aktif Mengikuti</span>`}
                </div>

                ${isPramuka && it.nilaiRec?.sku && it.nilaiRec.sku !== 'Belum Tuntas' ? `
                    <div class="siswa-cell-sub" style="margin-bottom: 5px; color: #92400e;">
                        ★ <strong>Tingkat SKU Pramuka:</strong> ${escapeHtml(it.nilaiRec.sku)}
                        ${skkAll.length > 0 ? ` • <strong>TKK/SKK:</strong> ${escapeHtml(skkAll.join(', '))}` : ''}
                    </div>
                ` : ''}

                ${it.nilaiRec?.prestasi ? `
                    <div class="siswa-cell-sub" style="margin-bottom: 5px; color: #166534;">
                        🏆 <strong>Prestasi / Pentas:</strong> ${escapeHtml(it.nilaiRec.prestasi)}
                    </div>
                ` : ''}

                ${it.teksFinal ? `<p class="raport-koku-sem-text">${escapeHtml(it.teksFinal)}</p>` : ''}
            </div>
        `;
    }).join('');

    return `
        <section class="panel-card">
            <div class="panel-header">
                <h2>Ekstrakurikuler yang Saya Ikuti (${list.length} Kegiatan)</h2>
                <p>Rekap kehadiran latihan, tingkat kecakapan (SKU/SKK), prestasi, dan umpan balik pembina.</p>
            </div>
            ${cardsHTML}
        </section>
    `;
}

// =========================================================
// HOOK INTEGRASI 3: MONITORING EKSKUL DI PORTAL KEPALA SEKOLAH
// =========================================================
function buatSectionMonitoringEkskulKepsek() {
    const daftarEkskul = EduDB.get('ekskul', []);
    const semuaPresensi = EduDB.get('ekskul_presensi', {});
    const semuaNilai = EduDB.get('ekskul_penilaian', {});

    const rowsHTML = daftarEkskul.length === 0
        ? `<tr><td colspan="5" class="table-empty">Belum ada ekstrakurikuler yang terdaftar di 1.3 Data Kelas.</td></tr>`
        : daftarEkskul.map(ek => {
            const cfgEk = getOrInitEkskulConfig(ek);
            const peserta = getPesertaAktifEkskul(ek.id);
            const jumlahLatihan = Object.keys(semuaPresensi[ek.id] || {}).length;

            // Gabungkan sebaran predikat dari Semester 2 atau Semester 1 yang terbaru
            const nilaiTerbaru = (semuaNilai['2']?.[ek.id]?.nilaiSiswa && Object.keys(semuaNilai['2'][ek.id].nilaiSiswa).length > 0)
                ? semuaNilai['2'][ek.id].nilaiSiswa
                : (semuaNilai['1']?.[ek.id]?.nilaiSiswa || {});

            const cnt = { A: 0, B: 0, C: 0, D: 0 };
            Object.values(nilaiTerbaru).forEach(r => {
                if (r.predikatKode && cnt[r.predikatKode] !== undefined) cnt[r.predikatKode]++;
            });
            const adaNilai = (cnt.A + cnt.B + cnt.C + cnt.D) > 0;

            return `
                <tr>
                    <td>
                        <strong>${escapeHtml(ek.nama)}</strong>
                        <div class="siswa-cell-sub">${escapeHtml(ek.hari || '-')} • Pembina: ${escapeHtml(ek.pembina || '-')}</div>
                    </td>
                    <td class="col-center">
                        <span class="ek-sifat-tag ${cfgEk.sifat === 'Wajib' ? 'sifat-wajib' : 'sifat-pilihan'}">${cfgEk.sifat}</span>
                    </td>
                    <td class="col-center"><strong>${peserta.length}</strong> Siswa</td>
                    <td class="col-center"><strong>${jumlahLatihan}</strong> Sesi</td>
                    <td>
                        ${adaNilai ? `
                            <div class="mini-rekap-pills">
                                <span class="mini-pill ks-sb">A: ${cnt.A}</span>
                                <span class="mini-pill ks-b">B: ${cnt.B}</span>
                                <span class="mini-pill ks-c">C: ${cnt.C}</span>
                                <span class="mini-pill ks-k">D: ${cnt.D}</span>
                            </div>
                        ` : `<span class="status-pill status-neutral">Belum Dinilai</span>`}
                    </td>
                </tr>
            `;
        }).join('');

    return `
        <section class="panel-card">
            <div class="panel-header">
                <h2>Monitoring Ekstrakurikuler Sekolah (${daftarEkskul.length} Cabang)</h2>
                <p>Pemantauan jumlah anggota, realisasi pertemuan latihan, dan sebaran capaian predikat siswa.</p>
            </div>
            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th>Cabang Ekstrakurikuler</th>
                            <th style="width: 95px;" class="col-center">Sifat</th>
                            <th style="width: 105px;" class="col-center">Anggota</th>
                            <th style="width: 105px;" class="col-center">Latihan</th>
                            <th style="min-width: 185px;">Sebaran Predikat</th>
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