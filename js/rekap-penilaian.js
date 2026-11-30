/* =========================================================
   TAHAP 9: MODUL 2.4 REKAP PENILAIAN AKADEMIK
   (TERPADU WEBSITE & LURING, MASA LAMPAU & LEGER MAPEL)
   ========================================================= */

// Helper Sinkronisasi Hybrid: utamakan identitas terbaru dari 1.1 Data Siswa,
// jika siswa sudah dihapus/pindah tetap tampilkan arsip dengan label Nonaktif
function getIdentitasSiswaHybrid(rec, siswaMap) {
    const aktif = siswaMap.get(rec.siswaId);
    if (aktif) {
        return {
            nama: aktif.nama,
            nisn: aktif.nisn || '-',
            nonaktif: false
        };
    }
    return {
        nama: rec.nama || 'Siswa',
        nisn: rec.nisn || '-',
        nonaktif: true
    };
}

// Helper Daftar Opsi Mapel (Gabungan Jadwal Pelajaran + Riwayat Penilaian)
function getSemuaOpsiMapelRekap(semuaPenilaian) {
    const dariJadwal = getMapelSinkronDariJadwal().map(m => m.nama);
    const dariRiwayat = semuaPenilaian.map(p => p.mapel).filter(Boolean);
    return [...new Set([...dariJadwal, ...dariRiwayat])].sort((a, b) => a.localeCompare(b, 'id'));
}

// =========================================================
// ROUTER INTERNAL 2.4 REKAP PENILAIAN AKADEMIK
// =========================================================
function renderRekapPenilaianAkademikPage(params = {}) {
    const tanggalDipilih = (params.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(params.tanggal))
        ? params.tanggal
        : null;

    if (tanggalDipilih) {
        renderDetailRekapPenilaianTanggal(tanggalDipilih);
        return;
    }

    if (params.mode === 'leger') {
        renderLegerMapelPenilaian(params);
        return;
    }

    renderDaftarRekapPenilaian(params);
}

// =========================================================
// KOMPONEN PEMILIH TANGGAL MASA LAMPAU (BAGIAN ATAS)
// =========================================================
function buatKartuPilihTanggalPenilaian(defaultTanggal, sedangDiDetail = false) {
    return `
        <section class="panel-card rekap-filter-card">
            <div class="rekap-filter-inner">
                <div class="rekap-filter-info">
                    <h2>Atur Tanggal Rekap Penilaian</h2>
                    <p>Pilih tanggal hari ini atau tanggal masa lampau, lalu klik <strong>Rekap Tanggal Ini</strong> untuk membuka rekap penilaian pada tanggal tersebut.</p>
                </div>

                <div class="rekap-filter-controls">
                    <input type="date"
                        id="rekap-pn-tanggal"
                        class="form-control"
                        value="${defaultTanggal}">
                    <button type="button" class="btn btn-primary" onclick="bukaRekapPenilaianTanggalTerpilih()">
                        Rekap Tanggal Ini
                    </button>
                    ${sedangDiDetail ? `
                        <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/rekap-penilaian')">
                            Semua Riwayat
                        </button>
                    ` : ''}
                </div>
            </div>
        </section>
    `;
}

function bukaRekapPenilaianTanggalTerpilih() {
    const input = document.getElementById('rekap-pn-tanggal');
    const tgl = input ? input.value : '';
    if (!tgl) {
        showToast('Silakan pilih tanggal terlebih dahulu.', 'warning');
        return;
    }

    const targetPath = `/guru/intrakurikuler/rekap-penilaian?tanggal=${tgl}`;
    const currentHash = window.location.hash.replace(/^#/, '');
    if (currentHash === targetPath) {
        renderDetailRekapPenilaianTanggal(tgl);
    } else {
        navigateTo(targetPath);
    }
}

// =========================================================
// TAMPILAN A: DAFTAR RIWAYAT TERPADU (WEBSITE + LURING)
// =========================================================
function renderDaftarRekapPenilaian(params = {}) {
    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const semuaMapel = getSemuaOpsiMapelRekap(semuaPenilaian);

    const filterSumber = ['website', 'luring'].includes(params.sumber) ? params.sumber : 'semua';
    const filterJenis = params.jenis || 'semua';
    const filterMapel = params.mapel || 'semua';

    const daftarTersaring = semuaPenilaian
        .filter(p => filterSumber === 'semua' || p.sumber === filterSumber)
        .filter(p => filterJenis === 'semua' || p.jenis === filterJenis)
        .filter(p => filterMapel === 'semua' || (p.mapel || '').toLowerCase() === filterMapel.toLowerCase())
        .sort((a, b) => {
            const diffTgl = (b.tanggal || '').localeCompare(a.tanggal || '');
            if (diffTgl !== 0) return diffTgl;
            return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
        });

    const totalWeb = semuaPenilaian.filter(p => p.sumber === 'website').length;
    const totalLuring = semuaPenilaian.filter(p => p.sumber === 'luring').length;
    const totalTanggalUnik = new Set(semuaPenilaian.map(p => p.tanggal).filter(Boolean)).size;

    const rowsHTML = daftarTersaring.length === 0
        ? `
            <tr>
                <td colspan="6" class="table-empty">
                    Belum ada rekapan penilaian akademik pada filter ini.<br>
                    Input nilai luring di <strong>2.3 Penilaian Akademik</strong> atau laksanakan tes melalui <strong>5. Asesmen</strong>.
                </td>
            </tr>
        `
        : daftarTersaring.map((item, idx) => {
            const stat = hitungStatistikPenilaian(item.nilaiSiswa || [], item.kktp || 75);
            const isWeb = item.sumber === 'website';
            const aktifP = Boolean(item.pengetahuan?.aktif);
            const aktifK = Boolean(item.keterampilan?.aktif);

            const ranahBadges = [];
            if (aktifP) {
                ranahBadges.push(`<span class="ranah-chip chip-p">Pengetahuan ${item.bobotPengetahuan ?? 100}%</span>`);
            }
            if (aktifK) {
                ranahBadges.push(`<span class="ranah-chip chip-k">Keterampilan ${item.bobotKeterampilan ?? 0}%</span>`);
            }

            const tpRingkas = aktifP && item.pengetahuan.tp
                ? `<strong>TP Pengetahuan:</strong> ${escapeHtml(item.pengetahuan.tp)}`
                : (aktifK && item.keterampilan.tp ? `<strong>TP Keterampilan:</strong> ${escapeHtml(item.keterampilan.tp)}` : '');

            return `
                <tr>
                    <td class="col-center">${idx + 1}</td>
                    <td>
                        <div class="siswa-cell-name">${formatTanggalIndo(item.tanggal)}</div>
                        <div class="siswa-cell-sub">${item.tanggal}</div>
                        <div style="margin-top: 6px;">
                            <span class="source-pill ${isWeb ? 'source-web' : 'source-luring'}">
                                ${isWeb ? '🌐 Website' : '📝 Luring'}
                            </span>
                        </div>
                    </td>
                    <td>
                        <div class="rekap-materi-title">${escapeHtml(item.judulMateri)}</div>
                        ${tpRingkas ? `<div class="rekap-tp-text">${tpRingkas}</div>` : ''}
                        <div class="rekap-meta-row">
                            <span class="day-badge">${escapeHtml(item.mapel)}</span>
                            <span class="jenis-pill ${item.jenis === 'Formatif' ? 'jenis-formatif' : 'jenis-sumatif'}" style="margin-bottom:0;">
                                ${escapeHtml(item.jenis)}
                            </span>
                        </div>
                    </td>
                    <td>
                        <div class="ranah-chip-stack">
                            ${ranahBadges.join('')}
                        </div>
                        <div class="siswa-cell-sub" style="margin-top: 6px;">
                            ${aktifP && item.pengetahuan.bentukSoal ? `Soal: ${escapeHtml(item.pengetahuan.bentukSoal)}` : ''}
                            ${aktifP && aktifK ? '<br>' : ''}
                            ${aktifK && item.keterampilan.teknik ? `Teknik: ${escapeHtml(item.keterampilan.teknik)}` : ''}
                        </div>
                    </td>
                    <td class="col-center">
                        <div class="avg-score-box">
                            <strong>${stat.dinilai > 0 ? stat.rataRata : '—'}</strong>
                            <span>Tuntas ${stat.tuntas}/${stat.dinilai}</span>
                        </div>
                    </td>
                    <td>
                        <div class="action-group">
                            <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/intrakurikuler/rekap-penilaian?tanggal=${item.tanggal}')">
                                Lihat Rekap
                            </button>
                            ${!isWeb ? `
                                <button type="button" class="btn-sm btn-soft-neutral" onclick="navigateTo('/guru/intrakurikuler/penilaian?id=${item.id}')">
                                    Edit
                                </button>
                            ` : `
                                <button type="button" class="btn-sm btn-soft-neutral" onclick="navigateTo('/guru/asesmen/pantau?id=${item.paketId}')">
                                    Pantau
                                </button>
                            `}
                            <button type="button" class="btn-sm btn-soft-danger" onclick="hapusPenilaianAkademik('${item.id}', null)">
                                Hapus
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

    const content = `
        <!-- Pemilih Mode Tampilan (Riwayat & Tanggal vs Leger Mapel) -->
        <div class="rekap-mode-tabs">
            <button type="button" class="mode-tab-btn active" onclick="navigateTo('/guru/intrakurikuler/rekap-penilaian')">
                📅 Riwayat & Rekap Tanggal
            </button>
            <button type="button" class="mode-tab-btn" onclick="navigateTo('/guru/intrakurikuler/rekap-penilaian?mode=leger')">
                📊 Leger Nilai Per Mata Pelajaran
            </button>
        </div>

        ${buatKartuPilihTanggalPenilaian(getTodayDateString(), false)}

        <!-- Ringkasan Statistik -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Total Sesi Penilaian</span>
                <strong class="stat-value">${semuaPenilaian.length}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Dari Website (Otomatis)</span>
                <strong class="stat-value" style="color: #0369a1;">${totalWeb}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Dari Luring (Input 2.3)</span>
                <strong class="stat-value" style="color: #6d28d9;">${totalLuring}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Hari Terdokumentasi</span>
                <strong class="stat-value">${totalTanggalUnik} Hari</strong>
            </div>
        </section>

        <!-- Daftar Sesi Penilaian Terpadu -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Daftar Rekap Penilaian Akademik</h2>
                    <p>Seluruh hasil asesmen website dan penilaian luring tersimpan dalam satu arsip yang seragam.</p>
                </div>
                <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/intrakurikuler/penilaian')">
                    + Input Penilaian Luring
                </button>
            </div>

            <!-- Bar Filter Sumber, Mapel & Jenis -->
            <div class="rekap-toolbar-filter">
                <div class="filter-bar" style="margin-bottom: 0;">
                    <button type="button" class="filter-chip ${filterSumber === 'semua' ? 'active' : ''}" onclick="terapkanFilterRekapPn('semua')">Semua Sumber</button>
                    <button type="button" class="filter-chip ${filterSumber === 'website' ? 'active' : ''}" onclick="terapkanFilterRekapPn('website')">Website</button>
                    <button type="button" class="filter-chip ${filterSumber === 'luring' ? 'active' : ''}" onclick="terapkanFilterRekapPn('luring')">Luring</button>
                </div>

                <div class="rekap-select-group">
                    <select id="filter-pn-mapel" class="form-control" onchange="terapkanFilterRekapPn('${filterSumber}')">
                        <option value="semua" ${filterMapel === 'semua' ? 'selected' : ''}>Semua Mapel</option>
                        ${semuaMapel.map(m => `
                            <option value="${escapeHtml(m)}" ${filterMapel.toLowerCase() === m.toLowerCase() ? 'selected' : ''}>${escapeHtml(m)}</option>
                        `).join('')}
                    </select>

                    <select id="filter-pn-jenis" class="form-control" onchange="terapkanFilterRekapPn('${filterSumber}')">
                        <option value="semua" ${filterJenis === 'semua' ? 'selected' : ''}>Semua Jenis</option>
                        ${JENIS_PENILAIAN_LIST.map(j => `
                            <option value="${escapeHtml(j)}" ${filterJenis === j ? 'selected' : ''}>${escapeHtml(j)}</option>
                        `).join('')}
                    </select>
                </div>
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 48px;" class="col-center">No</th>
                            <th style="width: 175px;">Tanggal & Sumber</th>
                            <th style="min-width: 240px;">Materi, TP & Mapel</th>
                            <th style="min-width: 175px;">Ranah & Bentuk</th>
                            <th style="width: 115px;" class="col-center">Rata-rata</th>
                            <th style="width: 225px;">Aksi</th>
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
        title: '2.4 Rekap Penilaian Akademik',
        subtitle: 'Wadah terpadu hasil asesmen website & penilaian luring, rekap tanggal masa lampau, serta leger mapel.',
        backUrl: '/guru/intrakurikuler',
        backLabel: 'Kembali ke Intrakurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
            { label: 'Rekap Penilaian Akademik' }
        ],
        content
    });
}

function terapkanFilterRekapPn(sumber) {
    const mapel = document.getElementById('filter-pn-mapel')?.value || 'semua';
    const jenis = document.getElementById('filter-pn-jenis')?.value || 'semua';

    const parts = [];
    if (sumber && sumber !== 'semua') parts.push(`sumber=${encodeURIComponent(sumber)}`);
    if (mapel && mapel !== 'semua') parts.push(`mapel=${encodeURIComponent(mapel)}`);
    if (jenis && jenis !== 'semua') parts.push(`jenis=${encodeURIComponent(jenis)}`);

    const qs = parts.length > 0 ? '?' + parts.join('&') : '';
    navigateTo(`/guru/intrakurikuler/rekap-penilaian${qs}`);
}

// =========================================================
// TAMPILAN B: DETAIL REKAP PENILAIAN PER TANGGAL (?tanggal=...)
// =========================================================
function renderDetailRekapPenilaianTanggal(tanggal) {
    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const daftarSiswaAktif = EduDB.get('siswa', []);
    const siswaMap = new Map(daftarSiswaAktif.map(s => [s.id, s]));

    const sesiPadaTanggal = semuaPenilaian
        .filter(p => p.tanggal === tanggal)
        .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));

    const tanggalLabel = formatTanggalIndo(tanggal);
    let detailContentHTML = '';

    if (sesiPadaTanggal.length === 0) {
        detailContentHTML = `
            <section class="empty-page-card">
                <div class="empty-icon">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                        <line x1="16" y1="2" x2="16" y2="6"></line>
                        <line x1="8" y1="2" x2="8" y2="6"></line>
                        <line x1="3" y1="10" x2="21" y2="10"></line>
                    </svg>
                </div>
                <h2>Belum Ada Rekap Penilaian pada Tanggal Ini</h2>
                <p>
                    Tidak ditemukan catatan penilaian (Website maupun Luring) pada <strong>${tanggalLabel}</strong> (${tanggal}).
                    Anda dapat langsung menginput penilaian luring untuk tanggal masa lampau ini sekarang.
                </p>
                <div class="empty-actions">
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/intrakurikuler/penilaian?tanggal=${tanggal}')">
                        + Input Penilaian Tanggal Ini →
                    </button>
                    <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/rekap-penilaian')">
                        Kembali ke Semua Riwayat
                    </button>
                </div>
            </section>
        `;
    } else {
        detailContentHTML = `
            <div class="date-session-bar">
                <div>
                    Ditemukan <strong>${sesiPadaTanggal.length} sesi penilaian</strong> pada <strong>${tanggalLabel}</strong>.
                </div>
                <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/penilaian?tanggal=${tanggal}')">
                    + Tambah Penilaian Luring di Tanggal Ini
                </button>
            </div>

            ${sesiPadaTanggal.map((sesi, indexSesi) => buatKartuDetailSesiPenilaian(sesi, indexSesi, siswaMap, tanggal)).join('')}
        `;
    }

    const content = `
        ${buatKartuPilihTanggalPenilaian(tanggal, true)}
        ${detailContentHTML}
    `;

    renderGuruLayout({
        title: `Rekap Penilaian — ${tanggalLabel}`,
        subtitle: `Arsip lengkap nilai pengetahuan, keterampilan, dan skor akhir pada kode tanggal ${tanggal}.`,
        backUrl: '/guru/intrakurikuler/rekap-penilaian',
        backLabel: 'Kembali ke Daftar Rekap Penilaian',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
            { label: 'Rekap Penilaian', url: '/guru/intrakurikuler/rekap-penilaian' },
            { label: tanggal }
        ],
        content
    });
}

function buatKartuDetailSesiPenilaian(sesi, indexSesi, siswaMap, tanggal) {
    const isWeb = sesi.sumber === 'website';
    const aktifP = Boolean(sesi.pengetahuan?.aktif);
    const aktifK = Boolean(sesi.keterampilan?.aktif);
    const keduaAktif = aktifP && aktifK;
    const kktp = Number(sesi.kktp) || 75;
    const stat = hitungStatistikPenilaian(sesi.nilaiSiswa || [], kktp);

    const rowsHTML = (sesi.nilaiSiswa || []).map((rec, idx) => {
        const identitas = getIdentitasSiswaHybrid(rec, siswaMap);
        const nilaiPDisplay = aktifP && rec.nilaiPengetahuan !== null && rec.nilaiPengetahuan !== undefined
            ? `<strong>${rec.nilaiPengetahuan}</strong>`
            : `<span class="dash-muted">—</span>`;
        const nilaiKDisplay = aktifK && rec.nilaiKeterampilan !== null && rec.nilaiKeterampilan !== undefined
            ? `<strong>${rec.nilaiKeterampilan}</strong>`
            : `<span class="dash-muted">—</span>`;

        return `
            <tr>
                <td class="col-center">${idx + 1}</td>
                <td>
                    <div class="siswa-cell-name">
                        ${escapeHtml(identitas.nama)}
                        ${identitas.nonaktif ? `<span class="nonaktif-tag">Nonaktif</span>` : ''}
                    </div>
                    <div class="siswa-cell-sub">NISN: ${escapeHtml(identitas.nisn)}</div>
                </td>
                <td class="col-center">${nilaiPDisplay}</td>
                <td class="col-center">${nilaiKDisplay}</td>
                <td class="col-center">${buatBadgeSkorAkhirHTML(rec.skorAkhir, kktp)}</td>
                <td>${escapeHtml(rec.catatan || '-')}</td>
            </tr>
        `;
    }).join('');

    return `
        <section class="panel-card sesi-rekap-card">
            <div class="sesi-rekap-head">
                <div>
                    <div class="sesi-badges-row">
                        <span class="menu-number">#${indexSesi + 1}</span>
                        <span class="source-pill ${isWeb ? 'source-web' : 'source-luring'}">
                            ${isWeb ? '🌐 Asesmen Website (Otomatis)' : '📝 Penilaian Luring'}
                        </span>
                        <span class="day-badge">${escapeHtml(sesi.mapel)}</span>
                        <span class="jenis-pill ${sesi.jenis === 'Formatif' ? 'jenis-formatif' : 'jenis-sumatif'}" style="margin-bottom:0;">
                            ${escapeHtml(sesi.jenis)}
                        </span>
                    </div>
                    <h2 class="sesi-materi-heading">${escapeHtml(sesi.judulMateri)}</h2>
                </div>

                <div class="action-group">
                    ${isWeb ? `
                        <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/asesmen/pantau?id=${sesi.paketId}')">
                            Buka Pemantauan Website
                        </button>
                    ` : `
                        <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/intrakurikuler/penilaian?id=${sesi.id}')">
                            Edit Nilai
                        </button>
                    `}
                    <button type="button" class="btn-sm btn-soft-danger" onclick="hapusPenilaianAkademik('${sesi.id}', '${tanggal}')">
                        Hapus Rekapan
                    </button>
                </div>
            </div>

            <!-- Rincian Tujuan Pembelajaran & Bentuk Soal per Ranah -->
            <div class="sesi-meta-grid">
                <div class="sesi-meta-box ${aktifP ? '' : 'meta-box-off'}">
                    <span class="domain-tag tag-p">PENGETAHUAN (${aktifP ? (sesi.bobotPengetahuan ?? 100) + '%' : 'Dilewati'})</span>
                    ${aktifP ? `
                        <p><strong>Tujuan Pembelajaran:</strong> ${escapeHtml(sesi.pengetahuan.tp || '-')}</p>
                        <p><strong>Bentuk Soal:</strong> ${escapeHtml(sesi.pengetahuan.bentukSoal || '-')}</p>
                    ` : `<p class="dash-muted">Tidak dinilai pada sesi ini.</p>`}
                </div>

                <div class="sesi-meta-box ${aktifK ? '' : 'meta-box-off'}">
                    <span class="domain-tag tag-k">KETERAMPILAN (${aktifK ? (sesi.bobotKeterampilan ?? 0) + '%' : 'Tidak Diperlukan / Dilewati'})</span>
                    ${aktifK ? `
                        <p><strong>Tujuan Pembelajaran:</strong> ${escapeHtml(sesi.keterampilan.tp || '-')}</p>
                        <p><strong>Teknik Penilaian:</strong> ${escapeHtml(sesi.keterampilan.teknik || '-')}</p>
                    ` : `<p class="dash-muted">${isWeb ? 'Asesmen melalui website otomatis tidak memerlukan nilai keterampilan.' : 'Dilewati pada sesi ini.'}</p>`}
                </div>
            </div>

            <!-- Atur Ulang Persentase Skor Akhir Langsung di Rekap (Khusus Jika Keduanya Aktif) -->
            ${keduaAktif ? `
                <div class="inline-bobot-editor">
                    <div class="inline-bobot-label">
                        <strong>Atur Bobot Skor Akhir:</strong>
                        <span>Ubah persentase untuk langsung menghitung ulang seluruh Skor Akhir siswa.</span>
                    </div>
                    <div class="inline-bobot-inputs">
                        <label>P:
                            <input type="number" id="rekap-bp-${sesi.id}" class="form-control mini-pct-input"
                                min="0" max="100" value="${sesi.bobotPengetahuan ?? 70}"
                                oninput="sinkronMiniBobot('${sesi.id}', 'p', this.value)">%
                        </label>
                        <label>K:
                            <input type="number" id="rekap-bk-${sesi.id}" class="form-control mini-pct-input"
                                min="0" max="100" value="${sesi.bobotKeterampilan ?? 30}"
                                oninput="sinkronMiniBobot('${sesi.id}', 'k', this.value)">%
                        </label>
                        <button type="button" class="btn-sm btn-soft-primary" onclick="simpanBobotBaruDiRekap('${sesi.id}', '${tanggal}')">
                            Terapkan Bobot
                        </button>
                    </div>
                </div>
            ` : ''}

            <!-- Strip Statistik Sesi -->
            <div class="mini-stat-strip">
                <span>Rata-rata: <strong>${stat.dinilai > 0 ? stat.rataRata : '—'}</strong></span>
                <span>Tertinggi: <strong>${stat.dinilai > 0 ? stat.tertinggi : '—'}</strong></span>
                <span>Terendah: <strong>${stat.dinilai > 0 ? stat.terendah : '—'}</strong></span>
                <span>KKTP ≥ ${kktp}: <strong style="color:#166534;">${stat.tuntas}/${stat.dinilai} (${stat.persenTuntas}%)</strong></span>
            </div>

            <!-- Tabel Siswa | Pengetahuan | Keterampilan | Skor Akhir -->
            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 50px;" class="col-center">No</th>
                            <th>Nama Siswa</th>
                            <th style="width: 150px;" class="col-center">
                                Nilai Pengetahuan ${aktifP ? `(${sesi.bobotPengetahuan ?? 100}%)` : ''}
                            </th>
                            <th style="width: 160px;" class="col-center">
                                Nilai Keterampilan ${aktifK ? `(${sesi.bobotKeterampilan ?? 0}%)` : ''}
                            </th>
                            <th style="width: 130px;" class="col-center">Skor Akhir</th>
                            <th>Catatan</th>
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

function sinkronMiniBobot(sesiId, sumber, rawVal) {
    const val = Math.min(100, Math.max(0, Number(rawVal) || 0));
    const elP = document.getElementById(`rekap-bp-${sesiId}`);
    const elK = document.getElementById(`rekap-bk-${sesiId}`);
    if (sumber === 'p' && elK) elK.value = 100 - val;
    if (sumber === 'k' && elP) elP.value = 100 - val;
}

function simpanBobotBaruDiRekap(sesiId, tanggal) {
    const elP = document.getElementById(`rekap-bp-${sesiId}`);
    const elK = document.getElementById(`rekap-bk-${sesiId}`);
    if (!elP || !elK) return;

    const bobotP = Math.min(100, Math.max(0, Number(elP.value) || 0));
    const bobotK = 100 - bobotP;

    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const idx = semuaPenilaian.findIndex(p => p.id === sesiId);
    if (idx === -1) return;

    const sesi = semuaPenilaian[idx];
    sesi.bobotPengetahuan = bobotP;
    sesi.bobotKeterampilan = bobotK;
    sesi.updatedAt = new Date().toISOString();

    sesi.nilaiSiswa = (sesi.nilaiSiswa || []).map(rec => ({
        ...rec,
        skorAkhir: hitungSkorAkhirTerpadu(
            rec.nilaiPengetahuan,
            rec.nilaiKeterampilan,
            Boolean(sesi.pengetahuan?.aktif),
            Boolean(sesi.keterampilan?.aktif),
            bobotP,
            bobotK
        )
    }));

    semuaPenilaian[idx] = sesi;
    EduDB.set('penilaian_akademik', semuaPenilaian);
    showToast(`Bobot diperbarui (${bobotP}% Pengetahuan / ${bobotK}% Keterampilan). Skor Akhir dihitung ulang!`, 'success');
    renderDetailRekapPenilaianTanggal(tanggal);
}

function hapusPenilaianAkademik(sesiId, tanggalAktif) {
    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const target = semuaPenilaian.find(p => p.id === sesiId);
    if (!target) return;

    const catatanWeb = target.sumber === 'website'
        ? '\n(Catatan: Soal di Rekap Asesmen tidak ikut terhapus, hanya rekapan nilainya saja.)'
        : '';

    if (!confirm(`Hapus rekapan penilaian "${target.judulMateri}" (${target.mapel}) tanggal ${target.tanggal}?${catatanWeb}`)) {
        return;
    }

    EduDB.set('penilaian_akademik', semuaPenilaian.filter(p => p.id !== sesiId));
    showToast(`Rekapan "${target.judulMateri}" berhasil dihapus.`, 'info');

    if (tanggalAktif) {
        renderDetailRekapPenilaianTanggal(tanggalAktif);
    } else {
        handleRouteChange();
    }
}

// =========================================================
// TAMPILAN C: LEGER NILAI PER MATA PELAJARAN (?mode=leger)
// =========================================================
function renderLegerMapelPenilaian(params = {}) {
    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const daftarSiswa = EduDB.get('siswa', []);
    const semuaMapel = getSemuaOpsiMapelRekap(semuaPenilaian);

    const mapelTerpilih = params.mapel && semuaMapel.some(m => m.toLowerCase() === params.mapel.toLowerCase())
        ? semuaMapel.find(m => m.toLowerCase() === params.mapel.toLowerCase())
        : (semuaMapel[0] || '');

    const sesiMapel = mapelTerpilih
        ? semuaPenilaian
            .filter(p => (p.mapel || '').toLowerCase() === mapelTerpilih.toLowerCase())
            .sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || ''))
        : [];

    let bodyLegerHTML = '';

    if (!mapelTerpilih) {
        bodyLegerHTML = `
            <div class="table-empty-box">
                Belum ada mata pelajaran di Jadwal Pelajaran maupun riwayat penilaian.
            </div>
        `;
    } else if (sesiMapel.length === 0) {
        bodyLegerHTML = `
            <div class="table-empty-box">
                Belum ada data penilaian (Website maupun Luring) untuk mata pelajaran <strong>${escapeHtml(mapelTerpilih)}</strong>.
                <div style="margin-top: 14px;">
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/intrakurikuler/penilaian?mapel=${encodeURIComponent(mapelTerpilih)}')">
                        + Input Penilaian ${escapeHtml(mapelTerpilih)}
                    </button>
                </div>
            </div>
        `;
    } else if (daftarSiswa.length === 0) {
        bodyLegerHTML = `<div class="table-empty-box">Belum ada data siswa di kelas.</div>`;
    } else {
        const headerKolomSesi = sesiMapel.map((s, idx) => {
            const singkatan = s.jenis === 'Formatif' ? 'F' : (s.jenis.includes('SAS') ? 'SAS' : 'S');
            return `
                <th class="col-center leger-col-head" title="${escapeHtml(s.judulMateri)} (${s.tanggal})">
                    <a href="#/guru/intrakurikuler/rekap-penilaian?tanggal=${s.tanggal}" class="leger-head-link">
                        <span class="leger-col-code">${singkatan}${idx + 1} ${s.sumber === 'website' ? '🌐' : '📝'}</span>
                        <span class="leger-col-title">${escapeHtml(s.judulMateri.slice(0, 18))}${s.judulMateri.length > 18 ? '…' : ''}</span>
                        <span class="leger-col-date">${s.tanggal.slice(5)}</span>
                    </a>
                </th>
            `;
        }).join('');

        const rowsLegerHTML = daftarSiswa.map((sw, idx) => {
            const skorList = [];

            const selSesiHTML = sesiMapel.map(sesi => {
                const match = (sesi.nilaiSiswa || []).find(n => n.siswaId === sw.id);
                const val = match && match.skorAkhir !== null && match.skorAkhir !== undefined ? Number(match.skorAkhir) : null;
                if (val !== null && !isNaN(val)) skorList.push(val);

                if (val === null) return `<td class="col-center"><span class="dash-muted">—</span></td>`;
                const tuntas = val >= (Number(sesi.kktp) || 75);
                return `<td class="col-center"><span class="leger-cell-val ${tuntas ? 'val-ok' : 'val-low'}">${val}</span></td>`;
            }).join('');

            const rataSiswa = skorList.length > 0
                ? Math.round(skorList.reduce((a, b) => a + b, 0) / skorList.length)
                : null;

            return `
                <tr>
                    <td class="col-center">${idx + 1}</td>
                    <td>
                        <div class="siswa-cell-name">${escapeHtml(sw.nama)}</div>
                        <div class="siswa-cell-sub">NISN: ${escapeHtml(sw.nisn || '-')}</div>
                    </td>
                    ${selSesiHTML}
                    <td class="col-center">
                        ${buatBadgeSkorAkhirHTML(rataSiswa, 75)}
                    </td>
                </tr>
            `;
        }).join('');

        bodyLegerHTML = `
            <div class="leger-legend">
                <span><strong>Keterangan Kolom:</strong> F = Formatif • S = Sumatif Lingkup Materi • SAS = Sumatif Akhir Semester • 🌐 = Website • 📝 = Luring (Klik judul kolom untuk membuka detail tanggalnya)</span>
            </div>
            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 48px;" class="col-center">No</th>
                            <th style="min-width: 190px;">Nama Siswa</th>
                            ${headerKolomSesi}
                            <th style="width: 130px;" class="col-center">Rata-rata Akhir</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsLegerHTML}
                    </tbody>
                </table>
            </div>
        `;
    }

    const content = `
        <div class="rekap-mode-tabs">
            <button type="button" class="mode-tab-btn" onclick="navigateTo('/guru/intrakurikuler/rekap-penilaian')">
                📅 Riwayat & Rekap Tanggal
            </button>
            <button type="button" class="mode-tab-btn active" onclick="navigateTo('/guru/intrakurikuler/rekap-penilaian?mode=leger')">
                📊 Leger Nilai Per Mata Pelajaran
            </button>
        </div>

        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Leger Nilai — ${escapeHtml(mapelTerpilih || 'Belum Ada Mapel')}</h2>
                    <p>Rekapitulasi menyeluruh nilai akhir siswa (gabungan Website & Luring) sebagai dasar Analisis Raport.</p>
                </div>

                <div class="rekap-mapel-select">
                    <select class="form-control" onchange="navigateTo('/guru/intrakurikuler/rekap-penilaian?mode=leger&mapel=' + encodeURIComponent(this.value))">
                        ${semuaMapel.map(m => `
                            <option value="${escapeHtml(m)}" ${mapelTerpilih === m ? 'selected' : ''}>${escapeHtml(m)}</option>
                        `).join('')}
                    </select>
                </div>
            </div>

            ${bodyLegerHTML}
        </section>
    `;

    renderGuruLayout({
        title: '2.4 Rekap Penilaian — Leger Mapel',
        subtitle: 'Pemetaan rata-rata skor akhir setiap siswa berdasarkan mata pelajaran.',
        backUrl: '/guru/intrakurikuler',
        backLabel: 'Kembali ke Intrakurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
            { label: 'Rekap Penilaian', url: '/guru/intrakurikuler/rekap-penilaian' },
            { label: 'Leger Mapel' }
        ],
        content
    });
}