/* =========================================================
   TAHAP 11: MODUL 2.6 REKAP PENILAIAN DPL (JENJANG SD)
   (RIWAYAT MASA LAMPAU, PETA 8 DIMENSI, PROGRES & NARASI RAPORT)
   ========================================================= */

const ATURAN_REKAP_DPL = {
    terbaru: 'Capaian Terbaru (Default)',
    modus: 'Paling Sering Muncul (Modus)',
    tertinggi: 'Capaian Tertinggi'
};

// =========================================================
// MESIN ANALISIS & KALKULASI REKAP DPL (100% MANUAL)
// =========================================================

// Mengambil riwayat observasi terurut kronologis (lama → baru) untuk 1 siswa
function getRiwayatSubdimensiSiswa(siswaId, semuaDpl) {
    const tanggalUrut = Object.keys(semuaDpl).sort((a, b) => a.localeCompare(b));
    const riwayatPerSub = {}; // { [subId]: [{ tanggal, level }] }
    const anekdotList = [];

    tanggalUrut.forEach(tgl => {
        const sesi = semuaDpl[tgl];
        const rec = sesi && sesi.records ? sesi.records[siswaId] : null;
        if (!rec) return;

        if (rec.catatan && rec.catatan.trim()) {
            anekdotList.push({
                tanggal: tgl,
                kegiatan: sesi.kegiatan || '',
                catatan: rec.catatan.trim()
            });
        }

        if (rec.penilaian) {
            Object.entries(rec.penilaian).forEach(([subId, level]) => {
                if (!level || !DPL_LEVEL_RANK[level]) return;
                if (!riwayatPerSub[subId]) riwayatPerSub[subId] = [];
                riwayatPerSub[subId].push({ tanggal: tgl, level });
            });
        }
    });

    return { riwayatPerSub, anekdotList };
}

// Menentukan capaian akhir 1 subdimensi berdasarkan aturan (terbaru / modus / tertinggi)
function hitungCapaianSubdimensi(riwayatArr, aturan = 'terbaru') {
    if (!riwayatArr || riwayatArr.length === 0) return '';

    if (aturan === 'tertinggi') {
        return riwayatArr.reduce((best, item) =>
            DPL_LEVEL_RANK[item.level] > DPL_LEVEL_RANK[best.level] ? item : best
        ).level;
    }

    if (aturan === 'modus') {
        const freq = { Berkembang: 0, Cakap: 0, Mahir: 0 };
        riwayatArr.forEach(item => {
            if (freq[item.level] !== undefined) freq[item.level]++;
        });

        // Jika jumlah kemunculan seri, utamakan yang muncul paling baru
        let bestLevel = riwayatArr[riwayatArr.length - 1].level;
        let maxCount = 0;

        for (let i = riwayatArr.length - 1; i >= 0; i--) {
            const lvl = riwayatArr[i].level;
            if (freq[lvl] > maxCount) {
                maxCount = freq[lvl];
                bestLevel = lvl;
            }
        }
        return bestLevel;
    }

    // Default: Capaian Terbaru
    return riwayatArr[riwayatArr.length - 1].level;
}

// Mengubah rata-rata skor dimensi (1–3) menjadi tahap Berkembang / Cakap / Mahir
function konversiRataRankKeLevel(avgRank) {
    if (!avgRank || avgRank <= 0) return '';
    if (avgRank >= 2.5) return 'Mahir';
    if (avgRank >= 1.5) return 'Cakap';
    return 'Berkembang';
}

// Menghitung ringkasan 8 dimensi untuk 1 siswa
function hitungRingkasan8DimensiSiswa(siswaId, semuaDpl, aturan = 'terbaru') {
    const { riwayatPerSub, anekdotList } = getRiwayatSubdimensiSiswa(siswaId, semuaDpl);

    const hasilDimensi = DPL_SD_DATA.map(dim => {
        const subResults = dim.subdimensi.map(sub => {
            const history = riwayatPerSub[sub.id] || [];
            const levelAkhir = hitungCapaianSubdimensi(history, aturan);

            let delta = null;
            if (history.length >= 2) {
                const awal = history[0];
                const akhir = history[history.length - 1];
                const diff = DPL_LEVEL_RANK[akhir.level] - DPL_LEVEL_RANK[awal.level];
                delta = {
                    awal: awal.level,
                    akhir: akhir.level,
                    tglAwal: awal.tanggal,
                    tglAkhir: akhir.tanggal,
                    diff
                };
            }

            return {
                sub,
                history,
                levelAkhir,
                deskripsi: levelAkhir ? sub.deskripsi[levelAkhir] : '',
                delta
            };
        });

        const terisi = subResults.filter(r => r.levelAkhir);
        const avgRank = terisi.length > 0
            ? terisi.reduce((sum, r) => sum + DPL_LEVEL_RANK[r.levelAkhir], 0) / terisi.length
            : 0;

        return {
            dimensi: dim,
            subResults,
            terisiCount: terisi.length,
            totalSub: dim.subdimensi.length,
            avgRank,
            persenBar: avgRank > 0 ? Math.round((avgRank / 3) * 100) : 0,
            levelDimensi: konversiRataRankKeLevel(avgRank)
        };
    });

    return { hasilDimensi, anekdotList };
}

// Menghitung sebaran Mahir / Cakap / Berkembang dalam satu tanggal sesi
function hitungSebaranSesiDpl(sesi) {
    const stat = { Mahir: 0, Cakap: 0, Berkembang: 0, siswaDinilai: 0, totalEntri: 0 };
    if (!sesi || !sesi.records) return stat;

    Object.values(sesi.records).forEach(rec => {
        const entri = rec.penilaian ? Object.values(rec.penilaian).filter(Boolean) : [];
        if (entri.length > 0) stat.siswaDinilai++;
        entri.forEach(lvl => {
            if (stat[lvl] !== undefined) {
                stat[lvl]++;
                stat.totalEntri++;
            }
        });
    });

    return stat;
}

// Detektor cakupan 25 subdimensi kelas secara keseluruhan
function hitungCakupan25Subdimensi(semuaDpl) {
    const semuaSub = getDplSubdimensiFlat();
    const tercoverSet = new Set();

    Object.values(semuaDpl).forEach(sesi => {
        if (!sesi || !sesi.records) return;
        Object.values(sesi.records).forEach(rec => {
            if (!rec.penilaian) return;
            Object.entries(rec.penilaian).forEach(([subId, lvl]) => {
                if (lvl) tercoverSet.add(subId);
            });
        });
    });

    const belumDinilai = semuaSub.filter(s => !tercoverSet.has(s.id));
    return {
        total: semuaSub.length,
        sudah: tercoverSet.size,
        persen: Math.round((tercoverSet.size / semuaSub.length) * 100),
        belumDinilai
    };
}

// =========================================================
// ROUTER INTERNAL 2.6 REKAP PENILAIAN DPL
// =========================================================
function renderRekapDplPage(params = {}) {
    const tanggalDipilih = (params.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(params.tanggal))
        ? params.tanggal
        : null;

    if (tanggalDipilih) {
        renderDetailRekapDplTanggal(tanggalDipilih);
        return;
    }

    if (params.tab === 'peta') {
        renderPetaKelasDplTab(params);
        return;
    }

    if (params.tab === 'profil') {
        renderProfilSiswaDplTab(params);
        return;
    }

    renderDaftarRekapDplTab();
}

// Komponen Tab Navigasi 3 Bagian Rekap DPL
function buatTabNavigasiRekapDpl(aktifTab) {
    return `
        <div class="rekap-mode-tabs no-print">
            <button type="button" class="mode-tab-btn ${aktifTab === 'riwayat' ? 'active' : ''}" onclick="navigateTo('/guru/intrakurikuler/rekap-dpl')">
                📅 1. Riwayat & Rekap Tanggal
            </button>
            <button type="button" class="mode-tab-btn ${aktifTab === 'peta' ? 'active' : ''}" onclick="navigateTo('/guru/intrakurikuler/rekap-dpl?tab=peta')">
                🗺️ 2. Peta Kelas (8 Dimensi)
            </button>
            <button type="button" class="mode-tab-btn ${aktifTab === 'profil' ? 'active' : ''}" onclick="navigateTo('/guru/intrakurikuler/rekap-dpl?tab=profil')">
                👤 3. Profil & Progres Siswa
            </button>
        </div>
    `;
}

// Komponen Pemilih Tanggal Masa Lampau di Bagian Atas
function buatKartuPilihTanggalDpl(defaultTanggal, sedangDiDetail = false) {
    return `
        <section class="panel-card rekap-filter-card no-print">
            <div class="rekap-filter-inner">
                <div class="rekap-filter-info">
                    <h2>Atur Tanggal Rekap Penilaian DPL</h2>
                    <p>Pilih tanggal hari ini atau tanggal masa lampau, lalu klik <strong>Rekap Tanggal Ini</strong> untuk membuka detail capaian DPL tanggal tersebut.</p>
                </div>

                <div class="rekap-filter-controls">
                    <input type="date" id="rekap-dpl-tanggal" class="form-control" value="${defaultTanggal}">
                    <button type="button" class="btn btn-primary" onclick="bukaRekapDplTanggalTerpilih()">
                        Rekap Tanggal Ini
                    </button>
                    ${sedangDiDetail ? `
                        <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/rekap-dpl')">
                            Semua Riwayat
                        </button>
                    ` : ''}
                </div>
            </div>
        </section>
    `;
}

function bukaRekapDplTanggalTerpilih() {
    const tgl = document.getElementById('rekap-dpl-tanggal')?.value || '';
    if (!tgl) {
        showToast('Silakan pilih tanggal terlebih dahulu.', 'warning');
        return;
    }
    const targetPath = `/guru/intrakurikuler/rekap-dpl?tanggal=${tgl}`;
    const currentHash = window.location.hash.replace(/^#/, '');
    if (currentHash === targetPath) {
        renderDetailRekapDplTanggal(tgl);
    } else {
        navigateTo(targetPath);
    }
}

// =========================================================
// TAB 1A: DAFTAR RIWAYAT SIMPANAN PENILAIAN DPL
// =========================================================
function renderDaftarRekapDplTab() {
    const semuaDpl = EduDB.get('dpl_penilaian', {});
    const daftarTanggal = Object.keys(semuaDpl).sort((a, b) => b.localeCompare(a));
    const cakupan = hitungCakupan25Subdimensi(semuaDpl);
    const hariIni = getTodayDateString();

    let totalEntri = { Mahir: 0, Cakap: 0, Berkembang: 0 };
    daftarTanggal.forEach(tgl => {
        const s = hitungSebaranSesiDpl(semuaDpl[tgl]);
        totalEntri.Mahir += s.Mahir;
        totalEntri.Cakap += s.Cakap;
        totalEntri.Berkembang += s.Berkembang;
    });

    const rowsHTML = daftarTanggal.length === 0
        ? `
            <tr>
                <td colspan="6" class="table-empty">
                    Belum ada rekapan Penilaian DPL yang tersimpan.<br>
                    Lakukan pencatatan di <strong>2.5 Penilaian DPL</strong> atau pilih tanggal masa lampau di atas.
                </td>
            </tr>
        `
        : daftarTanggal.map((tgl, idx) => {
            const sesi = semuaDpl[tgl];
            const stat = hitungSebaranSesiDpl(sesi);
            const jamSimpan = formatJamSimpan(sesi.savedAt);
            const fokusLabel = (sesi.dimensiFokus || [])
                .map(id => DPL_SD_DATA.find(d => d.id === id)?.kode || '')
                .filter(Boolean);

            return `
                <tr>
                    <td class="col-center">${idx + 1}</td>
                    <td>
                        <div class="siswa-cell-name">${formatTanggalIndo(tgl)}</div>
                        <div class="siswa-cell-sub">${tgl} ${jamSimpan ? `• Simpan ${jamSimpan}` : ''}</div>
                    </td>
                    <td>
                        <div class="rekap-materi-title" style="font-size:0.9rem;">${escapeHtml(sesi.kegiatan || 'Observasi Pembelajaran Harian')}</div>
                        <div class="bentuk-tags" style="margin-top:5px;">
                            ${fokusLabel.length === 8
                                ? `<span class="bentuk-chip">Semua 8 Dimensi</span>`
                                : fokusLabel.map(k => `<span class="bentuk-chip">${k}</span>`).join('')}
                        </div>
                    </td>
                    <td class="col-center"><strong>${stat.siswaDinilai}</strong> Siswa</td>
                    <td>
                        <div class="mini-rekap-pills">
                            <span class="mini-pill dpl-mahir">M: ${stat.Mahir}</span>
                            <span class="mini-pill dpl-cakap">C: ${stat.Cakap}</span>
                            <span class="mini-pill dpl-berkembang">B: ${stat.Berkembang}</span>
                        </div>
                    </td>
                    <td>
                        <div class="action-group">
                            <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/intrakurikuler/rekap-dpl?tanggal=${tgl}')">
                                Lihat Rekap
                            </button>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="navigateTo('/guru/intrakurikuler/penilaian-dpl?tanggal=${tgl}')">
                                Edit
                            </button>
                            <button type="button" class="btn-sm btn-soft-success" title="Salin capaian tanggal ini sebagai dasar penilaian hari ini" onclick="navigateTo('/guru/intrakurikuler/penilaian-dpl?tanggal=${hariIni}&salinDari=${tgl}')">
                                Dasar Hari Ini
                            </button>
                            <button type="button" class="btn-sm btn-soft-danger" onclick="hapusRekapDpl('${tgl}', false)">
                                Hapus
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

    const content = `
        ${buatTabNavigasiRekapDpl('riwayat')}
        ${buatKartuPilihTanggalDpl(hariIni, false)}

        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Total Sesi DPL</span>
                <strong class="stat-value">${daftarTanggal.length} Hari</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Cakupan Subdimensi SD</span>
                <strong class="stat-value">${cakupan.sudah} / ${cakupan.total}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Capaian Mahir / Cakap</span>
                <strong class="stat-value" style="color: #15803d;">${totalEntri.Mahir} / ${totalEntri.Cakap}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Tahap Berkembang</span>
                <strong class="stat-value" style="color: #b45309;">${totalEntri.Berkembang}</strong>
            </div>
        </section>

        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Arsip Simpanan Penilaian DPL</h2>
                    <p>Setiap simpanan dari <strong>2.5 Penilaian DPL</strong> otomatis tersimpan di sini. Gunakan <strong>Dasar Hari Ini</strong> untuk melanjutkan perkembangan dari tanggal sebelumnya.</p>
                </div>
                <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/intrakurikuler/penilaian-dpl')">
                    + Nilai DPL Hari Ini
                </button>
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 48px;" class="col-center">No</th>
                            <th style="min-width: 185px;">Tanggal Observasi</th>
                            <th style="min-width: 210px;">Konteks & Dimensi Fokus</th>
                            <th style="width: 95px;" class="col-center">Siswa</th>
                            <th style="min-width: 170px;">Sebaran Capaian</th>
                            <th style="width: 315px;">Aksi</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHTML}
                    </tbody>
                </table>
            </div>
        </section>
    `;

    renderGuruLayout({
        title: '2.6 Rekap Penilaian DPL',
        subtitle: 'Wadah arsip hasil Penilaian DPL, rekap tanggal masa lampau, peta kelas 8 dimensi, dan profil raport siswa.',
        backUrl: '/guru/intrakurikuler',
        backLabel: 'Kembali ke Intrakurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
            { label: 'Rekap Penilaian DPL' }
        ],
        content
    });
}

// =========================================================
// TAB 1B: DETAIL REKAP DPL PADA TANGGAL TERPILIH (?tanggal=...)
// =========================================================
function renderDetailRekapDplTanggal(tanggal) {
    const semuaDpl = EduDB.get('dpl_penilaian', {});
    const sesi = semuaDpl[tanggal] || null;
    const tanggalLabel = formatTanggalIndo(tanggal);
    const hariIni = getTodayDateString();

    let bodyHTML = '';

    if (!sesi || !sesi.records) {
        bodyHTML = `
            <section class="empty-page-card">
                <div class="empty-icon">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                        <line x1="16" y1="2" x2="16" y2="6"></line>
                        <line x1="8" y1="2" x2="8" y2="6"></line>
                        <line x1="3" y1="10" x2="21" y2="10"></line>
                    </svg>
                </div>
                <h2>Belum Ada Rekap Penilaian DPL pada Tanggal Ini</h2>
                <p>
                    Tidak ditemukan catatan Penilaian DPL untuk <strong>${tanggalLabel}</strong> (${tanggal}).
                    Anda dapat langsung melakukan penilaian DPL untuk tanggal masa lampau ini sekarang.
                </p>
                <div class="empty-actions">
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/intrakurikuler/penilaian-dpl?tanggal=${tanggal}')">
                        + Input Penilaian DPL Tanggal Ini →
                    </button>
                    <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/rekap-dpl')">
                        Kembali ke Semua Riwayat
                    </button>
                </div>
            </section>
        `;
    } else {
        const stat = hitungSebaranSesiDpl(sesi);
        const jamSimpan = formatJamSimpan(sesi.savedAt);
        const daftarSiswaAktif = EduDB.get('siswa', []);
        const siswaMap = new Map(daftarSiswaAktif.map(s => [s.id, s]));
        const recordList = Object.values(sesi.records);

        const kartuSiswaHTML = recordList.map((rec, idx) => {
            const identitas = typeof getIdentitasSiswaHybrid === 'function'
                ? getIdentitasSiswaHybrid(rec, siswaMap)
                : { nama: rec.nama, nisn: rec.nisn || '-', nonaktif: false };

            const entriList = Object.entries(rec.penilaian || {}).filter(([, lvl]) => Boolean(lvl));

            const daftarSubHTML = entriList.length === 0
                ? `<div class="dpl-desc-empty compact">Belum ada subdimensi dinilai untuk siswa ini pada tanggal tersebut.</div>`
                : entriList.map(([subId, lvl]) => {
                    const subInfo = getDplSubdimensiById(subId);
                    if (!subInfo) return '';
                    return `
                        <div class="rekap-dpl-subrow">
                            <div class="rekap-dpl-subhead">
                                <span><strong>${subInfo.dimensiKode}</strong> • ${escapeHtml(subInfo.nama)}</span>
                                <span class="dpl-badge-pill ${getDplLevelClass(lvl)}">${lvl}</span>
                            </div>
                            <p class="rekap-dpl-subdesc">${escapeHtml(subInfo.deskripsi[lvl] || '')}</p>
                        </div>
                    `;
                }).join('');

            return `
                <article class="rekap-dpl-student-card">
                    <div class="rekap-dpl-student-head">
                        <div>
                            <span class="menu-number">${idx + 1}</span>
                            <strong>${escapeHtml(identitas.nama)}</strong>
                            ${identitas.nonaktif ? `<span class="nonaktif-tag">Nonaktif</span>` : ''}
                            <span class="siswa-cell-sub" style="margin-left: 6px;">NISN: ${escapeHtml(identitas.nisn)}</span>
                        </div>
                        <button type="button" class="btn-sm btn-soft-primary no-print" onclick="navigateTo('/guru/intrakurikuler/rekap-dpl?tab=profil&siswa=${rec.siswaId}')">
                            Lihat Profil & Raport →
                        </button>
                    </div>

                    ${rec.catatan ? `
                        <div class="rekap-dpl-anecdote">
                            <strong>Catatan Perilaku:</strong> ${escapeHtml(rec.catatan)}
                        </div>
                    ` : ''}

                    <div class="rekap-dpl-sublist">
                        ${daftarSubHTML}
                    </div>
                </article>
            `;
        }).join('');

        bodyHTML = `
            <section class="dpl-summary-3">
                <div class="summary-card dpl-mahir">
                    <span>Mahir (Melampaui Standar)</span>
                    <strong>${stat.Mahir}</strong>
                </div>
                <div class="summary-card dpl-cakap">
                    <span>Cakap (Standar Kelulusan)</span>
                    <strong>${stat.Cakap}</strong>
                </div>
                <div class="summary-card dpl-berkembang">
                    <span>Berkembang (Menuju Standar)</span>
                    <strong>${stat.Berkembang}</strong>
                </div>
            </section>

            <section class="panel-card">
                <div class="panel-header panel-header-flex">
                    <div>
                        <h2>Detail Rekap DPL — ${tanggalLabel}</h2>
                        <p>
                            Konteks: <strong>${escapeHtml(sesi.kegiatan || 'Observasi Pembelajaran Harian')}</strong>
                            ${jamSimpan ? ` • Tersimpan pukul <strong>${jamSimpan}</strong>` : ''}
                        </p>
                    </div>
                    <div class="action-group no-print">
                        <button type="button" class="btn-sm btn-soft-success" onclick="navigateTo('/guru/intrakurikuler/penilaian-dpl?tanggal=${hariIni}&salinDari=${tanggal}')">
                            Jadikan Dasar Hari Ini
                        </button>
                        <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/intrakurikuler/penilaian-dpl?tanggal=${tanggal}')">
                            Edit Tanggal Ini
                        </button>
                        <button type="button" class="btn-sm btn-soft-danger" onclick="hapusRekapDpl('${tanggal}', true)">
                            Hapus Rekapan
                        </button>
                    </div>
                </div>

                <div class="rekap-dpl-student-stack">
                    ${kartuSiswaHTML}
                </div>
            </section>
        `;
    }

    const content = `
        ${buatKartuPilihTanggalDpl(tanggal, true)}
        ${bodyHTML}
    `;

    renderGuruLayout({
        title: `Rekap DPL — ${tanggalLabel}`,
        subtitle: `Dokumentasi capaian dan deskripsi resmi SK BSKAP 058/H/KR/2025 untuk kode tanggal ${tanggal}.`,
        backUrl: '/guru/intrakurikuler/rekap-dpl',
        backLabel: 'Kembali ke Daftar Rekap DPL',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
            { label: 'Rekap DPL', url: '/guru/intrakurikuler/rekap-dpl' },
            { label: tanggal }
        ],
        content
    });
}

function hapusRekapDpl(tanggal, kembaliKeDaftar) {
    const semuaDpl = EduDB.get('dpl_penilaian', {});
    if (!semuaDpl[tanggal]) return;

    if (!confirm(`Hapus rekapan Penilaian DPL tanggal ${formatTanggalIndo(tanggal)} (${tanggal}) secara permanen?`)) {
        return;
    }

    delete semuaDpl[tanggal];
    EduDB.set('dpl_penilaian', semuaDpl);
    showToast(`Rekapan DPL tanggal ${tanggal} berhasil dihapus.`, 'info');

    if (kembaliKeDaftar) {
        navigateTo('/guru/intrakurikuler/rekap-dpl');
    } else {
        renderDaftarRekapDplTab();
    }
}

// =========================================================
// TAB 2: PETA WARNA KELAS (HEATMAP 8 DIMENSI) & DETEKTOR 25 SUBDIMENSI
// =========================================================
function renderPetaKelasDplTab(params = {}) {
    const aturan = ATURAN_REKAP_DPL[params.aturan] ? params.aturan : 'terbaru';
    const semuaDpl = EduDB.get('dpl_penilaian', {});
    const daftarSiswa = EduDB.get('siswa', []);
    const cakupan = hitungCakupan25Subdimensi(semuaDpl);

    const heatmapRowsHTML = daftarSiswa.length === 0
        ? `<tr><td colspan="10" class="table-empty">Belum ada data siswa di kelas.</td></tr>`
        : daftarSiswa.map((sw, idx) => {
            const { hasilDimensi } = hitungRingkasan8DimensiSiswa(sw.id, semuaDpl, aturan);
            const totalSubTerisi = hasilDimensi.reduce((sum, d) => sum + d.terisiCount, 0);

            const selDimensiHTML = hasilDimensi.map(d => {
                if (!d.levelDimensi) {
                    return `<td class="col-center"><span class="hm-cell dpl-kosong" title="${escapeHtml(d.dimensi.nama)}: Belum dinilai">—</span></td>`;
                }
                const singkatLvl = d.levelDimensi === 'Mahir' ? 'M' : (d.levelDimensi === 'Cakap' ? 'C' : 'B');
                return `
                    <td class="col-center">
                        <span class="hm-cell ${getDplLevelClass(d.levelDimensi)}"
                            title="${escapeHtml(d.dimensi.nama)}: ${d.levelDimensi} (${d.terisiCount}/${d.totalSub} subdimensi)">
                            ${singkatLvl}
                            <small>${d.terisiCount}/${d.totalSub}</small>
                        </span>
                    </td>
                `;
            }).join('');

            return `
                <tr>
                    <td class="col-center">${idx + 1}</td>
                    <td>
                        <a href="#/guru/intrakurikuler/rekap-dpl?tab=profil&siswa=${sw.id}&aturan=${aturan}" class="hm-student-link">
                            ${escapeHtml(sw.nama)}
                        </a>
                        <div class="siswa-cell-sub">${totalSubTerisi}/25 subdimensi</div>
                    </td>
                    ${selDimensiHTML}
                </tr>
            `;
        }).join('');

    const content = `
        ${buatTabNavigasiRekapDpl('peta')}

        <!-- Detektor Cakupan 25 Subdimensi -->
        <section class="panel-card">
            <div class="coverage-head">
                <div>
                    <h2>Detektor Cakupan 25 Subdimensi Jenjang SD</h2>
                    <p>Memantau subdimensi mana saja yang sudah pernah diamati dan mana yang masih perlu dijadwalkan.</p>
                </div>
                <strong class="coverage-pct">${cakupan.sudah} / ${cakupan.total} (${cakupan.persen}%)</strong>
            </div>

            <div class="coverage-bar-track">
                <div class="coverage-bar-fill" style="width: ${cakupan.persen}%;"></div>
            </div>

            ${cakupan.belumDinilai.length === 0 ? `
                <div class="coverage-complete-note">
                    ✓ Luar biasa! Seluruh 25 subdimensi profil lulusan SD telah memiliki catatan observasi.
                </div>
            ` : `
                <div class="coverage-missing-wrap">
                    <span class="coverage-missing-label">Belum dinilai (${cakupan.belumDinilai.length} subdimensi — klik untuk langsung menilai):</span>
                    <div class="coverage-chip-list">
                        ${cakupan.belumDinilai.map(sub => `
                            <button type="button" class="coverage-missing-chip"
                                onclick="navigateTo('/guru/intrakurikuler/penilaian-dpl?subdimensi=${sub.id}')">
                                <strong>${sub.dimensiKode}</strong> ${escapeHtml(sub.nama)} →
                            </button>
                        `).join('')}
                    </div>
                </div>
            `}
        </section>

        <!-- Matriks Heatmap 8 Dimensi Kelas -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Peta Warna 8 Dimensi Profil Lulusan Kelas</h2>
                    <p>Klik nama siswa untuk membuka profil lengkap, grafik progres lintas tanggal, dan narasi raportnya.</p>
                </div>

                <div class="dpl-rule-picker">
                    <label for="dpl-aturan-peta">Aturan Rekap Akhir:</label>
                    <select id="dpl-aturan-peta" class="form-control"
                        onchange="navigateTo('/guru/intrakurikuler/rekap-dpl?tab=peta&aturan=' + this.value)">
                        ${Object.entries(ATURAN_REKAP_DPL).map(([kode, label]) => `
                            <option value="${kode}" ${aturan === kode ? 'selected' : ''}>${label}</option>
                        `).join('')}
                    </select>
                </div>
            </div>

            <div class="legend-strip" style="padding-top: 0; border-top: none; margin-bottom: 14px;">
                <span class="legend-title">Keterangan Sel:</span>
                <span class="legend-item dpl-mahir"><strong>M</strong> = Mahir</span>
                <span class="legend-item dpl-cakap"><strong>C</strong> = Cakap</span>
                <span class="legend-item dpl-berkembang"><strong>B</strong> = Berkembang</span>
                <span class="legend-item dpl-kosong"><strong>—</strong> = Belum Dinilai</span>
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 46px;" class="col-center">No</th>
                            <th style="min-width: 185px;">Nama Siswa</th>
                            ${DPL_SD_DATA.map(d => `
                                <th class="col-center" title="${escapeHtml(d.nama)}">
                                    <div>${d.kode}</div>
                                    <div style="font-size:0.66rem; font-weight:600; text-transform:none;">${d.singkat}</div>
                                </th>
                            `).join('')}
                        </tr>
                    </thead>
                    <tbody>
                        ${heatmapRowsHTML}
                    </tbody>
                </table>
            </div>
        </section>
    `;

    renderGuruLayout({
        title: '2.6 Rekap DPL — Peta Kelas',
        subtitle: 'Pemetaan capaian 8 dimensi seluruh kelas dan pelacakan cakupan 25 subdimensi SD.',
        backUrl: '/guru/intrakurikuler',
        backLabel: 'Kembali ke Intrakurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
            { label: 'Rekap DPL', url: '/guru/intrakurikuler/rekap-dpl' },
            { label: 'Peta Kelas' }
        ],
        content
    });
}

// =========================================================
// TAB 3: PROFIL SISWA, PELACAK PROGRES, NARASI RAPORT & CETAK PDF
// =========================================================
function buatNarasiRaportResmiSiswa(namaSiswa, hasilDimensi) {
    const kelompok = { Mahir: [], Cakap: [], Berkembang: [] };

    hasilDimensi.forEach(d => {
        d.subResults.forEach(r => {
            if (r.levelAkhir && kelompok[r.levelAkhir]) {
                kelompok[r.levelAkhir].push({
                    dimensi: d.dimensi.singkat,
                    subdimensi: r.sub.nama,
                    deskripsi: r.deskripsi
                });
            }
        });
    });

    const totalAda = kelompok.Mahir.length + kelompok.Cakap.length + kelompok.Berkembang.length;
    if (totalAda === 0) return '';

    const bagian = [];
    bagian.push(`LAPORAN PERKEMBANGAN DIMENSI PROFIL LULUSAN — ${namaSiswa.toUpperCase()}`);

    if (kelompok.Mahir.length > 0) {
        bagian.push(
            '\n[CAPAIAN MAHIR — MELAMPAUI STANDAR]\n' +
            kelompok.Mahir.map(item => `• ${item.dimensi} (${item.subdimensi}): ${item.deskripsi}`).join('\n')
        );
    }
    if (kelompok.Cakap.length > 0) {
        bagian.push(
            '\n[CAPAIAN CAKAP — MEMENUHI STANDAR KELULUSAN]\n' +
            kelompok.Cakap.map(item => `• ${item.dimensi} (${item.subdimensi}): ${item.deskripsi}`).join('\n')
        );
    }
    if (kelompok.Berkembang.length > 0) {
        bagian.push(
            '\n[CAPAIAN BERKEMBANG — PERLU PENGUATAN]\n' +
            kelompok.Berkembang.map(item => `• ${item.dimensi} (${item.subdimensi}): ${item.deskripsi}`).join('\n')
        );
    }

    return bagian.join('\n');
}

function renderProfilSiswaDplTab(params = {}) {
    const daftarSiswa = EduDB.get('siswa', []);
    const semuaDpl = EduDB.get('dpl_penilaian', {});
    const aturan = ATURAN_REKAP_DPL[params.aturan] ? params.aturan : 'terbaru';

    if (daftarSiswa.length === 0) {
        renderGuruLayout({
            title: '2.6 Rekap DPL — Profil Siswa',
            subtitle: 'Profil perkembangan 8 dimensi dan narasi raport siswa.',
            backUrl: '/guru/intrakurikuler',
            backLabel: 'Kembali ke Intrakurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Rekap DPL', url: '/guru/intrakurikuler/rekap-dpl' },
                { label: 'Profil Siswa' }
            ],
            content: `${buatTabNavigasiRekapDpl('profil')}<section class="empty-page-card"><h2>Belum Ada Data Siswa</h2></section>`
        });
        return;
    }

    const siswaAktif = daftarSiswa.find(s => s.id === params.siswa) || daftarSiswa[0];
    const { hasilDimensi, anekdotList } = hitungRingkasan8DimensiSiswa(siswaAktif.id, semuaDpl, aturan);
    const narasiRaport = buatNarasiRaportResmiSiswa(siswaAktif.nama, hasilDimensi);

    // Kumpulkan semua subdimensi yang punya riwayat lintas tanggal (Progress Delta)
    const daftarDelta = [];
    hasilDimensi.forEach(d => {
        d.subResults.forEach(r => {
            if (r.delta) {
                daftarDelta.push({
                    dimensiKode: d.dimensi.kode,
                    subNama: r.sub.nama,
                    ...r.delta
                });
            }
        });
    });

    // Bar Kemajuan 8 Dimensi
    const barsHTML = hasilDimensi.map(d => `
        <div class="dpl-bar-row">
            <div class="dpl-bar-meta">
                <span><strong>${d.dimensi.kode}</strong> ${escapeHtml(d.dimensi.nama)}</span>
                <span class="dpl-badge-pill ${getDplLevelClass(d.levelDimensi)}">
                    ${d.levelDimensi || 'Belum Dinilai'} (${d.terisiCount}/${d.totalSub})
                </span>
            </div>
            <div class="dpl-bar-track">
                <div class="dpl-bar-fill ${getDplLevelClass(d.levelDimensi)}" style="width: ${d.persenBar}%;"></div>
            </div>
        </div>
    `).join('');

    // Pelacak Lonjakan Lintas Tanggal
    const deltaHTML = daftarDelta.length === 0
        ? `<div class="dpl-desc-empty">Pelacak lonjakan perkembangan otomatis muncul jika siswa telah dinilai pada minimal 2 tanggal berbeda untuk subdimensi yang sama.</div>`
        : `
            <div class="delta-grid">
                ${daftarDelta.map(item => {
                    const statusBadge = item.diff > 0
                        ? `<span class="delta-pill delta-up">↑ Meningkat</span>`
                        : item.diff < 0
                            ? `<span class="delta-pill delta-down">↓ Perlu Perhatian</span>`
                            : `<span class="delta-pill delta-flat">= Konsisten</span>`;

                    return `
                        <div class="delta-card">
                            <div class="delta-card-top">
                                <strong>${item.dimensiKode} • ${escapeHtml(item.subNama)}</strong>
                                ${statusBadge}
                            </div>
                            <div class="delta-flow">
                                <span class="dpl-badge-pill ${getDplLevelClass(item.awal)}">${item.awal}</span>
                                <span class="delta-arrow">→</span>
                                <span class="dpl-badge-pill ${getDplLevelClass(item.akhir)}">${item.akhir}</span>
                            </div>
                            <div class="delta-dates">${item.tglAwal} → ${item.tglAkhir}</div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;

    // Rincian Resmi 8 Dimensi & Deskripsi
    const detailDimensiHTML = hasilDimensi.map(d => `
        <div class="profil-dim-block">
            <div class="profil-dim-head">
                <span class="menu-number">${d.dimensi.kode}</span>
                <h3>${escapeHtml(d.dimensi.nama)}</h3>
            </div>
            <div class="profil-sub-grid">
                ${d.subResults.map(r => `
                    <div class="rekap-dpl-subrow">
                        <div class="rekap-dpl-subhead">
                            <strong>${escapeHtml(r.sub.nama)}</strong>
                            <span class="dpl-badge-pill ${getDplLevelClass(r.levelAkhir)}">
                                ${r.levelAkhir || 'Belum Dinilai'}
                            </span>
                        </div>
                        <p class="rekap-dpl-subdesc">
                            ${r.levelAkhir ? escapeHtml(r.deskripsi) : '<em style="color:#94a3b8;">Belum ada catatan observasi untuk subdimensi ini.</em>'}
                        </p>
                    </div>
                `).join('')}
            </div>
        </div>
    `).join('');

    const content = `
        ${buatTabNavigasiRekapDpl('profil')}

        <!-- Kontrol Pilih Siswa, Aturan & Tombol Cetak -->
        <section class="panel-card no-print">
            <div class="profil-toolbar">
                <div class="profil-select-group">
                    <div class="form-group" style="margin-bottom: 0; min-width: 220px;">
                        <label for="profil-select-siswa">Pilih Siswa</label>
                        <select id="profil-select-siswa" class="form-control"
                            onchange="navigateTo('/guru/intrakurikuler/rekap-dpl?tab=profil&siswa=' + this.value + '&aturan=${aturan}')">
                            ${daftarSiswa.map(sw => `
                                <option value="${sw.id}" ${sw.id === siswaAktif.id ? 'selected' : ''}>${escapeHtml(sw.nama)} (${escapeHtml(sw.nisn || '-')})</option>
                            `).join('')}
                        </select>
                    </div>

                    <div class="form-group" style="margin-bottom: 0; min-width: 220px;">
                        <label for="profil-select-aturan">Aturan Capaian Akhir</label>
                        <select id="profil-select-aturan" class="form-control"
                            onchange="navigateTo('/guru/intrakurikuler/rekap-dpl?tab=profil&siswa=${siswaAktif.id}&aturan=' + this.value)">
                            ${Object.entries(ATURAN_REKAP_DPL).map(([kode, label]) => `
                                <option value="${kode}" ${aturan === kode ? 'selected' : ''}>${label}</option>
                            `).join('')}
                        </select>
                    </div>
                </div>

                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="salinNarasiRaportDpl()">
                        📋 Salin Narasi Raport
                    </button>
                    <button type="button" class="btn btn-primary" onclick="window.print()">
                        🖨️ Cetak / Simpan PDF
                    </button>
                </div>
            </div>
        </section>

        <!-- AREA KARTU PROFIL SIAP CETAK -->
        <div class="dpl-printable-area">
            <section class="panel-card">
                <div class="profil-identity-banner">
                    <div>
                        <span class="shortcut-tag">PROFIL 8 DIMENSI LULUSAN (SD)</span>
                        <h2>${escapeHtml(siswaAktif.nama)}</h2>
                        <p>NISN: <strong>${escapeHtml(siswaAktif.nisn || '-')}</strong> • Dasar Kalkulasi: <strong>${ATURAN_REKAP_DPL[aturan]}</strong></p>
                    </div>
                </div>

                <h3 class="section-mini-title">Peta Kemajuan 8 Dimensi</h3>
                <div class="dpl-bars-stack">
                    ${barsHTML}
                </div>
            </section>

            <!-- Pelacak Lonjakan Perkembangan Lintas Tanggal -->
            <section class="panel-card">
                <div class="panel-header">
                    <h2>Pelacak Perkembangan Lintas Tanggal</h2>
                    <p>Membandingkan observasi pertama dengan observasi terbaru siswa pada subdimensi yang dinilai berulang.</p>
                </div>
                ${deltaHTML}
            </section>

            <!-- Kotak Narasi Raport Siap Salin -->
            <section class="panel-card">
                <div class="panel-header panel-header-flex">
                    <div>
                        <h2>Narasi Deskripsi Raport (Teks Resmi SK BSKAP)</h2>
                        <p>Tersusun otomatis dari deskripsi resmi yang telah Anda klik tanpa perubahan redaksi.</p>
                    </div>
                    <button type="button" class="btn-sm btn-soft-primary no-print" onclick="salinNarasiRaportDpl()">
                        Salin Teks
                    </button>
                </div>
                ${narasiRaport
                    ? `<textarea id="dpl-narasi-textarea" class="form-control dpl-narasi-box" rows="9" readonly>${escapeHtml(narasiRaport)}</textarea>`
                    : `<div class="dpl-desc-empty">Belum ada penilaian DPL yang tercatat untuk siswa ini.</div>`}
            </section>

            <!-- Riwayat Catatan Perilaku Nyata (Anekdot) -->
            ${anekdotList.length > 0 ? `
                <section class="panel-card">
                    <div class="panel-header">
                        <h2>Riwayat Catatan Perilaku Nyata (Anekdot)</h2>
                        <p>Bukti autentik observasi keseharian siswa di kelas.</p>
                    </div>
                    <div class="anecdote-timeline">
                        ${anekdotList.map(an => `
                            <div class="anecdote-item">
                                <span class="day-badge">${formatTanggalIndo(an.tanggal)}</span>
                                <div>
                                    ${an.kegiatan ? `<div class="siswa-cell-sub" style="margin-bottom:3px;">${escapeHtml(an.kegiatan)}</div>` : ''}
                                    <p>${escapeHtml(an.catatan)}</p>
                                </div>
                            </div>
                        `).join('')}
                    </div>
                </section>
            ` : ''}

            <!-- Rincian Lengkap 8 Dimensi & 25 Subdimensi -->
            <section class="panel-card">
                <div class="panel-header">
                    <h2>Rincian Capaian 25 Subdimensi Profil Lulusan</h2>
                    <p>Seluruh deskripsi mengacu utuh pada SK BSKAP Nomor 058/H/KR/2025 jenjang Sekolah Dasar.</p>
                </div>
                <div class="profil-dim-stack">
                    ${detailDimensiHTML}
                </div>
            </section>
        </div>
    `;

    renderGuruLayout({
        title: `Profil DPL — ${siswaAktif.nama}`,
        subtitle: 'Ringkasan perkembangan 8 dimensi, lonjakan capaian, dan narasi raport siap salin/cetak.',
        backUrl: '/guru/intrakurikuler',
        backLabel: 'Kembali ke Intrakurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
            { label: 'Rekap DPL', url: '/guru/intrakurikuler/rekap-dpl' },
            { label: siswaAktif.nama }
        ],
        content
    });
}

// Salin Narasi Raport ke Clipboard (dengan fallback aman untuk Live Server lokal)
async function salinNarasiRaportDpl() {
    const textarea = document.getElementById('dpl-narasi-textarea');
    if (!textarea || !textarea.value.trim()) {
        showToast('Belum ada narasi raport untuk disalin.', 'warning');
        return;
    }

    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(textarea.value);
        } else {
            textarea.select();
            document.execCommand('copy');
        }
        showToast('✓ Narasi raport DPL berhasil disalin ke clipboard!', 'success');
    } catch (e) {
        textarea.select();
        document.execCommand('copy');
        showToast('✓ Narasi raport DPL berhasil disalin!', 'success');
    }
}