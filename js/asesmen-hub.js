/* =========================================================
   TAHAP 6: SINKRONISASI MAPEL ASESMEN, REKAP SOAL & KOMPRESOR FOTO
   (100% MANUAL — TANPA AI)
   ========================================================= */

// Label ramah dibaca untuk 5 bentuk soal
const LABEL_BENTUK_SOAL = {
    pg: 'Pilihan Ganda',
    uraian: 'Uraian',
    matching: 'Matching',
    dragdrop: 'Drag & Drop',
    fillblank: 'Fill in the Blank'
};

// 1. AMBIL MATA PELAJARAN UNIK YANG SINKRON DENGAN 1.2 JADWAL PELAJARAN
function getMapelSinkronDariJadwal() {
    const semuaJadwal = EduDB.get('jadwal', []);
    const mapelMap = new Map();

    semuaJadwal.forEach(item => {
        const namaAsli = (item.mapel || '').trim();
        if (!namaAsli) return;

        const key = namaAsli.toLowerCase();
        if (!mapelMap.has(key)) {
            mapelMap.set(key, {
                nama: namaAsli,
                jumlahSesi: 1,
                hariList: [item.hari]
            });
        } else {
            const existing = mapelMap.get(key);
            existing.jumlahSesi += 1;
            if (!existing.hariList.includes(item.hari)) {
                existing.hariList.push(item.hari);
            }
        }
    });

    return Array.from(mapelMap.values()).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
}

// 2. MESIN KOMPRESI FOTO OTOMATIS (DIGUNAKAN SAAT UPLOAD FOTO SOAL DI TAHAP 7)
function compressImageToDataURL(file, maxWidth = 840, quality = 0.72) {
    return new Promise((resolve, reject) => {
        if (!file || !file.type.startsWith('image/')) {
            reject(new Error('File harus berupa gambar (JPG, PNG, atau WEBP).'));
            return;
        }

        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
        reader.onload = (e) => {
            const img = new Image();
            img.onerror = () => reject(new Error('Format gambar tidak valid.'));
            img.onload = () => {
                let width = img.width;
                let height = img.height;

                if (width > maxWidth) {
                    height = Math.round((height * maxWidth) / width);
                    width = maxWidth;
                }

                const canvas = document.createElement('canvas');
                canvas.width = width;
                canvas.height = height;

                const ctx = canvas.getContext('2d');
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(0, 0, width, height);
                ctx.drawImage(img, 0, 0, width, height);

                const compressedDataUrl = canvas.toDataURL('image/jpeg', quality);
                resolve(compressedDataUrl);
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
    });
}

// Helper: merangkum bentuk soal unik di dalam satu paket asesmen
function getRingkasanBentukSoal(daftarSoal = []) {
    const unik = [...new Set(daftarSoal.map(s => s.tipe).filter(Boolean))];
    return unik.map(t => LABEL_BENTUK_SOAL[t] || t);
}

// Helper: menghitung total bobot poin dalam satu paket asesmen
function hitungTotalBobotPaket(daftarSoal = []) {
    return daftarSoal.reduce((sum, s) => sum + (Number(s.bobot) || 10), 0);
}

// =========================================================
// HALAMAN 5.1 FORMATIF & 5.2 SUMATIF (PILIH MAPEL SINKRON)
// =========================================================
function renderPilihMapelAsesmenPage(jenis) {
    const isFormatif = jenis === 'formatif';
    const judulJenis = isFormatif ? '5.1 Asesmen Formatif' : '5.2 Asesmen Sumatif';
    const subJenisDesc = isFormatif
        ? 'Pilih mata pelajaran (sinkron dengan Jadwal Pelajaran) untuk menyusun soal formatif harian.'
        : 'Pilih mata pelajaran (sinkron dengan Jadwal Pelajaran) untuk menyusun soal Sumatif Lingkup Materi atau Sumatif Akhir Semester (SAS).';

    const daftarMapel = getMapelSinkronDariJadwal();
    const semuaPaket = EduDB.get('asesmen_paket', []);
    const paketJenisIni = semuaPaket.filter(p => p.jenis === jenis);

    let mapelSectionHTML = '';

    if (daftarMapel.length === 0) {
        mapelSectionHTML = `
            <section class="empty-page-card">
                <div class="empty-icon">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                        <line x1="16" y1="2" x2="16" y2="6"></line>
                        <line x1="8" y1="2" x2="8" y2="6"></line>
                        <line x1="3" y1="10" x2="21" y2="10"></line>
                    </svg>
                </div>
                <h2>Belum Ada Mata Pelajaran di Jadwal Kelas</h2>
                <p>
                    Daftar mata pelajaran di halaman ini otomatis tersinkronisasi dari menu
                    <strong>1.2 Jadwal Pelajaran</strong>. Tambahkan jadwal mata pelajaran terlebih dahulu agar muncul di sini.
                </p>
                <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/data-kelas/jadwal')">
                    Buka 1.2 Jadwal Pelajaran →
                </button>
            </section>
        `;
    } else {
        const cardsHTML = daftarMapel.map((m, idx) => {
            const jumlahPaketMapel = paketJenisIni.filter(
                p => (p.mapel || '').toLowerCase() === m.nama.toLowerCase()
            ).length;
            const adaSesiAktif = paketJenisIni.some(
                p => (p.mapel || '').toLowerCase() === m.nama.toLowerCase() && p.status === 'aktif'
            );

            return `
                <article class="mapel-select-card" onclick="bukaHalamanBuatSoal('${jenis}', '${encodeURIComponent(m.nama)}')">
                    <div class="mapel-card-head">
                        <span class="menu-number">${String(idx + 1).padStart(2, '0')}</span>
                        ${adaSesiAktif
                            ? `<span class="menu-badge badge-live">● Sedang Berlangsung</span>`
                            : `<span class="menu-badge badge-neutral">${jumlahPaketMapel} Paket Soal</span>`}
                    </div>

                    <h3>${escapeHtml(m.nama)}</h3>
                    <p class="mapel-schedule-meta">
                        Jadwal Kelas: <strong>${escapeHtml(m.hariList.join(', '))}</strong> (${m.jumlahSesi} sesi/minggu)
                    </p>

                    <div class="mapel-card-foot">
                        <span>Buat Soal ${isFormatif ? 'Formatif' : 'Sumatif / SAS'}</span>
                        <span class="mapel-arrow">→</span>
                    </div>
                </article>
            `;
        }).join('');

        mapelSectionHTML = `
            <section class="panel-card">
                <div class="panel-header panel-header-flex">
                    <div>
                        <h2>Mata Pelajaran Tersedia (${daftarMapel.length} Mapel)</h2>
                        <p>Klik salah satu mata pelajaran di bawah untuk langsung masuk ke halaman penyusunan soal.</p>
                    </div>
                    <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/data-kelas/jadwal')">
                        Kelola Jadwal Mapel
                    </button>
                </div>

                <div class="mapel-grid">
                    ${cardsHTML}
                </div>
            </section>
        `;
    }

    const content = `
        <!-- Banner Pintasan Rekap Soal Asesmen -->
        <section class="panel-card asesmen-shortcut-bar">
            <div class="shortcut-info">
                <span class="shortcut-tag">${isFormatif ? 'ASESMEN FORMATIF' : 'ASESMEN SUMATIF & SAS'}</span>
                <h2>Rekap Soal Asesmen ${isFormatif ? 'Formatif' : 'Sumatif'}</h2>
                <p>
                    Tersimpan <strong>${paketJenisIni.length} paket soal</strong> ${isFormatif ? 'formatif' : 'sumatif'} siap pakai.
                    Buka rekap untuk mengedit, melihat pratinjau, atau memulai tes ke Portal Siswa.
                </p>
            </div>
            <div class="shortcut-actions">
                <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/asesmen/rekap?jenis=${jenis}')">
                    Buka Rekap Soal Asesmen →
                </button>
            </div>
        </section>

        ${mapelSectionHTML}
    `;

    renderGuruLayout({
        title: judulJenis,
        subtitle: subJenisDesc,
        backUrl: '/guru/asesmen',
        backLabel: 'Kembali ke Menu Asesmen',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Asesmen', url: '/guru/asesmen' },
            { label: isFormatif ? 'Formatif' : 'Sumatif' }
        ],
        content
    });
}

function bukaHalamanBuatSoal(jenis, encodedMapel) {
    navigateTo(`/guru/asesmen/buat?jenis=${jenis}&mapel=${encodedMapel}`);
}

// =========================================================
// HALAMAN REKAP SOAL ASESMEN (#/guru/asesmen/rekap)
// =========================================================
function renderRekapSoalAsesmenPage(params = {}) {
    const filterJenis = ['formatif', 'sumatif'].includes(params.jenis) ? params.jenis : 'semua';
    const filterMapel = params.mapel || 'semua';

    const semuaPaket = EduDB.get('asesmen_paket', []);
    const daftarMapelJadwal = getMapelSinkronDariJadwal().map(m => m.nama);
    const daftarMapelPaket = [...new Set(semuaPaket.map(p => p.mapel).filter(Boolean))];
    const semuaOpsiMapel = [...new Set([...daftarMapelJadwal, ...daftarMapelPaket])].sort((a, b) => a.localeCompare(b, 'id'));

    // Terapkan filter
    const paketTersaring = semuaPaket
        .filter(p => filterJenis === 'semua' || p.jenis === filterJenis)
        .filter(p => filterMapel === 'semua' || (p.mapel || '').toLowerCase() === filterMapel.toLowerCase())
        .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));

    const totalAktif = semuaPaket.filter(p => p.status === 'aktif').length;
    const totalFormatif = semuaPaket.filter(p => p.jenis === 'formatif').length;
    const totalSumatif = semuaPaket.filter(p => p.jenis === 'sumatif').length;

    const rowsHTML = paketTersaring.length === 0
        ? `
            <tr>
                <td colspan="6" class="table-empty">
                    Belum ada soal asesmen yang tersimpan pada filter ini.<br>
                    Pilih mata pelajaran di menu <strong>Formatif</strong> atau <strong>Sumatif</strong> untuk mulai menyusun soal.
                </td>
            </tr>
        `
        : paketTersaring.map((paket, idx) => {
            const bentukList = getRingkasanBentukSoal(paket.soal || []);
            const jumlahSoal = (paket.soal || []).length;
            const totalBobot = hitungTotalBobotPaket(paket.soal || []);

            const labelJenis = paket.jenis === 'formatif'
                ? 'Formatif'
                : (paket.subJenis === 'SAS' ? 'Sumatif (SAS)' : 'Sumatif');

            const statusBadge = paket.status === 'aktif'
                ? `<span class="rekap-status status-live">● Sedang Berlangsung</span>`
                : paket.status === 'selesai'
                    ? `<span class="rekap-status status-done">✓ Selesai</span>`
                    : `<span class="rekap-status status-draft">Siap Diujikan</span>`;

            const tombolUtama = paket.status === 'aktif'
                ? `<button type="button" class="btn-sm btn-live-monitor" onclick="navigateTo('/guru/asesmen/pantau?id=${paket.id}')">Pantau Langsung</button>`
                : `<button type="button" class="btn-sm btn-soft-success" onclick="mulaiTestAsesmen('${paket.id}')">Test / Mulai</button>`;

            return `
                <tr>
                    <td class="col-center">${idx + 1}</td>
                    <td>
                        <div class="rekap-materi-title">${escapeHtml(paket.judulMateri)}</div>
                        <div class="rekap-tp-text">
                            <strong>TP:</strong> ${escapeHtml(paket.tujuanPembelajaran || '-')}
                        </div>
                        <div class="rekap-meta-row">
                            <span class="day-badge">${escapeHtml(paket.mapel)}</span>
                            <span class="rekap-meta-dot">•</span>
                            <span>${paket.durasiMenit || 30} Menit</span>
                        </div>
                    </td>
                    <td>
                        <span class="jenis-pill ${paket.jenis === 'formatif' ? 'jenis-formatif' : 'jenis-sumatif'}">
                            ${labelJenis}
                        </span>
                        <div class="bentuk-tags">
                            ${bentukList.length > 0
                                ? bentukList.map(b => `<span class="bentuk-chip">${escapeHtml(b)}</span>`).join('')
                                : `<span class="bentuk-chip">Belum ada butir</span>`}
                        </div>
                    </td>
                    <td class="col-center">
                        <strong>${jumlahSoal}</strong>
                        <div class="siswa-cell-sub">${totalBobot} poin</div>
                    </td>
                    <td class="col-center">${statusBadge}</td>
                    <td>
                        <div class="action-group">
                            ${tombolUtama}
                            <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/asesmen/buat?id=${paket.id}')">
                                Edit
                            </button>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="navigateTo('/guru/asesmen/preview?id=${paket.id}')">
                                Preview
                            </button>
                            <button type="button" class="btn-sm btn-soft-danger" onclick="hapusPaketAsesmen('${paket.id}')">
                                Hapus
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

    const content = `
        <!-- Ringkasan Singkat Rekap -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Total Paket Soal</span>
                <strong class="stat-value">${semuaPaket.length}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Formatif</span>
                <strong class="stat-value" style="color: #1d4ed8;">${totalFormatif}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Sumatif / SAS</span>
                <strong class="stat-value" style="color: #7c3aed;">${totalSumatif}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Sesi Berlangsung</span>
                <strong class="stat-value" style="color: #15803d;">${totalAktif}</strong>
            </div>
        </section>

        <!-- Panel Utama Rekap Soal -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Daftar Soal Asesmen Tersimpan</h2>
                    <p>Tampilan ringkas judul materi, tujuan pembelajaran, jenis soal, dan peluncuran asesmen ke siswa.</p>
                </div>
                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/asesmen/formatif')">
                        + Buat Formatif
                    </button>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/asesmen/sumatif')">
                        + Buat Sumatif
                    </button>
                </div>
            </div>

            <!-- Bar Filter Sederhana -->
            <div class="rekap-toolbar-filter">
                <div class="filter-bar" style="margin-bottom: 0;">
                    <button type="button" class="filter-chip ${filterJenis === 'semua' ? 'active' : ''}" onclick="terapkanFilterRekapSoal('semua', '${encodeURIComponent(filterMapel)}')">Semua Jenis</button>
                    <button type="button" class="filter-chip ${filterJenis === 'formatif' ? 'active' : ''}" onclick="terapkanFilterRekapSoal('formatif', '${encodeURIComponent(filterMapel)}')">Formatif</button>
                    <button type="button" class="filter-chip ${filterJenis === 'sumatif' ? 'active' : ''}" onclick="terapkanFilterRekapSoal('sumatif', '${encodeURIComponent(filterMapel)}')">Sumatif / SAS</button>
                </div>

                <div class="rekap-mapel-select">
                    <select class="form-control" aria-label="Filter Mata Pelajaran" onchange="terapkanFilterRekapSoal('${filterJenis}', encodeURIComponent(this.value))">
                        <option value="semua" ${filterMapel === 'semua' ? 'selected' : ''}>Semua Mata Pelajaran</option>
                        ${semuaOpsiMapel.map(m => `
                            <option value="${escapeHtml(m)}" ${filterMapel.toLowerCase() === m.toLowerCase() ? 'selected' : ''}>
                                ${escapeHtml(m)}
                            </option>
                        `).join('')}
                    </select>
                </div>
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 50px;" class="col-center">No</th>
                            <th style="min-width: 260px;">Materi, Mapel & Tujuan Pembelajaran</th>
                            <th style="min-width: 190px;">Jenis & Bentuk Soal</th>
                            <th style="width: 90px;" class="col-center">Soal</th>
                            <th style="width: 145px;" class="col-center">Status</th>
                            <th style="width: 270px;">Aksi</th>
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
        title: 'Rekap Soal Asesmen',
        subtitle: 'Wadah arsip seluruh soal formatif, sumatif, dan sumatif akhir semester.',
        backUrl: '/guru/asesmen',
        backLabel: 'Kembali ke Menu Asesmen',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Asesmen', url: '/guru/asesmen' },
            { label: 'Rekap Soal Asesmen' }
        ],
        content
    });
}

function terapkanFilterRekapSoal(jenis, encodedMapel) {
    const queryParts = [];
    if (jenis && jenis !== 'semua') queryParts.push(`jenis=${jenis}`);
    const decodedMapel = decodeURIComponent(encodedMapel || 'semua');
    if (decodedMapel && decodedMapel !== 'semua') {
        queryParts.push(`mapel=${encodeURIComponent(decodedMapel)}`);
    }
    const qs = queryParts.length > 0 ? '?' + queryParts.join('&') : '';
    navigateTo(`/guru/asesmen/rekap${qs}`);
}

function mulaiTestAsesmen(paketId) {
    const semuaPaket = EduDB.get('asesmen_paket', []);
    const idx = semuaPaket.findIndex(p => p.id === paketId);
    if (idx === -1) return;

    const paket = semuaPaket[idx];
    if (!paket.soal || paket.soal.length === 0) {
        showToast('Paket ini belum memiliki butir soal. Tambahkan soal terlebih dahulu.', 'warning');
        return;
    }

    if (!confirm(`Aktifkan dan mulai asesmen "${paket.judulMateri}" sekarang?\nNotifikasi wajib kerjakan akan langsung muncul di Portal Siswa.`)) {
        return;
    }

    semuaPaket[idx].status = 'aktif';
    semuaPaket[idx].startedAt = new Date().toISOString();
    semuaPaket[idx].endedAt = null;
    EduDB.set('asesmen_paket', semuaPaket);

    showToast(`Asesmen "${paket.judulMateri}" aktif! Membuka halaman pemantauan...`, 'success');
    navigateTo(`/guru/asesmen/pantau?id=${paketId}`);
}

function hapusPaketAsesmen(paketId) {
    const semuaPaket = EduDB.get('asesmen_paket', []);
    const target = semuaPaket.find(p => p.id === paketId);
    if (!target) return;

    if (!confirm(`Hapus paket asesmen "${target.judulMateri}" beserta data jawabannya?`)) return;

    EduDB.set('asesmen_paket', semuaPaket.filter(p => p.id !== paketId));

    // Bersihkan juga data jawaban terkait paket yang dihapus
    const semuaJawaban = EduDB.get('asesmen_jawaban', {});
    if (semuaJawaban[paketId]) {
        delete semuaJawaban[paketId];
        EduDB.set('asesmen_jawaban', semuaJawaban);
    }

    showToast(`Paket asesmen "${target.judulMateri}" berhasil dihapus.`, 'info');
    handleRouteChange();
}