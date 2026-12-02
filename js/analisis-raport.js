/* =========================================================
   TAHAP 12: MODUL 2.7 ANALISIS RAPORT
   (BOBOT F/S/SAS, HISTORY NILAI, DESKRIPSI TP, RAPORT TERPADU & CSV)
   ========================================================= */

const DEFAULT_RAPORT_CONFIG = {
    bobotF: 20,
    bobotS: 50,
    bobotSAS: 30,
    normalisasi: true,
    pembulatan: 'standar', // 'standar' | 'atas' | 'desimal'
    kktp: 75,
    tampilPeringkat: false
};

function getRaportConfig() {
    const saved = EduDB.get('raport_config', null);
    if (!saved || typeof saved !== 'object') return { ...DEFAULT_RAPORT_CONFIG };
    return { ...DEFAULT_RAPORT_CONFIG, ...saved };
}

function saveRaportConfig(cfg) {
    EduDB.set('raport_config', cfg);
}

// Helper encode aman untuk parameter onclick
function encParam(str) {
    return encodeURIComponent(String(str || '')).replace(/'/g, '%27');
}

// Klasifikasi jenis penilaian menjadi 3 komponen: 'F' | 'S' | 'SAS'
function klasifikasiKomponenRaport(jenis = '') {
    const j = String(jenis).toLowerCase();
    if (j.includes('formatif')) return 'F';
    if (j.includes('sas') || j.includes('akhir semester')) return 'SAS';
    return 'S';
}

// Pembulatan nilai akhir sesuai pilihan guru
function bulatkanNilaiRaport(angka, mode = 'standar') {
    if (angka === null || angka === undefined || isNaN(angka)) return null;
    if (mode === 'atas') return Math.ceil(angka);
    if (mode === 'desimal') return Number(angka.toFixed(1));
    return Math.round(angka);
}

// Ambil semua mata pelajaran (prioritas urut dari 1.2 Jadwal Pelajaran + mapel tambahan jika ada di riwayat nilai)
function getDaftarMapelRaport(semuaPenilaian) {
    const mapelJadwal = typeof getMapelSinkronDariJadwal === 'function'
        ? getMapelSinkronDariJadwal().map(m => m.nama)
        : [];
    const mentah = [...mapelJadwal];

    semuaPenilaian.forEach(p => {
        const nama = (p.mapel || '').trim();
        if (nama) mentah.push(nama);
    });

    if (typeof urutkanDaftarMapelBaku === 'function') {
        return urutkanDaftarMapelBaku(mentah);
    }

    const seen = new Set();
    return mentah.filter(m => {
        const k = m.toLowerCase();
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
    });
}

// =========================================================
// MESIN KALKULASI NILAI RAPORT PER [SISWA × MAPEL]
// =========================================================
function hitungAnalisisSiswaMapel(siswaId, mapelNama, semuaPenilaian, cfg) {
    const mapelKey = (mapelNama || '').toLowerCase();
    const sesiMapel = semuaPenilaian
     .filter(p => typeof samaMapelBaku === 'function'
         ? samaMapelBaku(p.mapel, mapelNama)
         : (p.mapel || '').toLowerCase() === mapelKey)
     .sort((a, b) => (a.tanggal || '').localeCompare(b.tanggal || ''));

    const history = [];
    const skorF = [];
    const skorS = [];
    const skorSAS = [];

    sesiMapel.forEach(sesi => {
        const match = (sesi.nilaiSiswa || []).find(n => n.siswaId === siswaId);
        if (!match || match.skorAkhir === null || match.skorAkhir === undefined || isNaN(Number(match.skorAkhir))) {
            return;
        }

        const skor = Number(match.skorAkhir);
        const komp = klasifikasiKomponenRaport(sesi.jenis);

        if (komp === 'F') skorF.push(skor);
        else if (komp === 'SAS') skorSAS.push(skor);
        else skorS.push(skor);

        // Kumpulkan TP yang relevan dari sesi tersebut
        const tpList = [];
        if (sesi.pengetahuan?.aktif && sesi.pengetahuan?.tp) tpList.push(sesi.pengetahuan.tp.trim());
        if (sesi.keterampilan?.aktif && sesi.keterampilan?.tp) {
            const tpK = sesi.keterampilan.tp.trim();
            if (!tpList.includes(tpK)) tpList.push(tpK);
        }

        history.push({
            id: sesi.id,
            tanggal: sesi.tanggal,
            sumber: sesi.sumber || 'luring',
            jenis: sesi.jenis,
            komponen: komp,
            judulMateri: sesi.judulMateri,
            tpList,
            nilaiPengetahuan: match.nilaiPengetahuan,
            nilaiKeterampilan: match.nilaiKeterampilan,
            skorAkhir: skor,
            kktp: Number(sesi.kktp) || cfg.kktp,
            catatan: match.catatan || '',
            diinputOleh: sesi.diinputOleh || null
        });
    });

    const avg = arr => arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : null;
    const avgF = avg(skorF);
    const avgS = avg(skorS);
    const avgSAS = avg(skorSAS);

    // Hitung nilai akhir dengan dukungan Normalisasi Bobot Cerdas
    const komponenList = [
        { key: 'F',   avg: avgF,   bobotAsli: Number(cfg.bobotF) || 0 },
        { key: 'S',   avg: avgS,   bobotAsli: Number(cfg.bobotS) || 0 },
        { key: 'SAS', avg: avgSAS, bobotAsli: Number(cfg.bobotSAS) || 0 }
    ];

    const bobotAktifAdaNilai = komponenList
        .filter(k => k.bobotAsli > 0 && k.avg !== null)
        .reduce((sum, k) => sum + k.bobotAsli, 0);

    const totalBobotAsli = komponenList.reduce((sum, k) => sum + k.bobotAsli, 0);
    const adaKomponenKosong = komponenList.some(k => k.bobotAsli > 0 && k.avg === null);

    let nilaiMentah = null;
    let isSementara = false;
    const bobotEfektif = { F: cfg.bobotF, S: cfg.bobotS, SAS: cfg.bobotSAS };

    if (history.length > 0 && totalBobotAsli === 100) {
        if (cfg.normalisasi) {
            if (bobotAktifAdaNilai > 0) {
                isSementara = adaKomponenKosong;
                nilaiMentah = 0;
                komponenList.forEach(k => {
                    if (k.bobotAsli > 0 && k.avg !== null) {
                        const eff = (k.bobotAsli / bobotAktifAdaNilai) * 100;
                        bobotEfektif[k.key] = Math.round(eff * 10) / 10;
                        nilaiMentah += (eff / 100) * k.avg;
                    } else {
                        bobotEfektif[k.key] = 0;
                    }
                });
            }
        } else {
            // Mode ketat: komponen kosong dianggap 0
            nilaiMentah = 0;
            komponenList.forEach(k => {
                nilaiMentah += (k.bobotAsli / 100) * (k.avg !== null ? k.avg : 0);
            });
        }
    }

    const nilaiAkhir = bulatkanNilaiRaport(nilaiMentah, cfg.pembulatan);

    return {
        mapel: mapelNama,
        history,
        countF: skorF.length,
        countS: skorS.length,
        countSAS: skorSAS.length,
        avgF: avgF !== null ? Number(avgF.toFixed(1)) : null,
        avgS: avgS !== null ? Number(avgS.toFixed(1)) : null,
        avgSAS: avgSAS !== null ? Number(avgSAS.toFixed(1)) : null,
        bobotEfektif,
        isSementara,
        nilaiMentah: nilaiMentah !== null ? Number(nilaiMentah.toFixed(2)) : null,
        nilaiAkhir
    };
}

// Generator Deskripsi Capaian TP Otomatis untuk e-Rapor (Berbasis Aturan, Tanpa AI)
function buatDeskripsiTpOtomatis(history, kktp = 75) {
    const tpEntries = [];
    history.forEach(h => {
        if (h.tpList && h.tpList.length > 0) {
            h.tpList.forEach(tp => {
                tpEntries.push({ tp, skor: h.skorAkhir, materi: h.judulMateri });
            });
        } else if (h.judulMateri) {
            tpEntries.push({ tp: `materi ${h.judulMateri}`, skor: h.skorAkhir, materi: h.judulMateri });
        }
    });

    if (tpEntries.length === 0) return '';

    const urut = [...tpEntries].sort((a, b) => b.skor - a.skor);
    const tertinggi = urut[0];
    const terendah = urut[urut.length - 1];

    const rapikanTp = (teks) => {
        let bersih = teks.trim().replace(/\.$/, '');
        // Ubah huruf awal menjadi huruf kecil jika bukan singkatan (seperti NKRI/IPA)
        if (/^[A-Z][a-z]/.test(bersih)) {
            bersih = bersih.charAt(0).toLowerCase() + bersih.slice(1);
        }
        return bersih;
    };

    const predikatTinggi = tertinggi.skor >= 90
        ? 'Menunjukkan penguasaan yang sangat baik dalam'
        : tertinggi.skor >= kktp
            ? 'Menunjukkan penguasaan yang baik dalam'
            : 'Mulai menunjukkan pemahaman dalam';

    const kalimat = [`${predikatTinggi} ${rapikanTp(tertinggi.tp)}.`];

    if (urut.length > 1 && terendah.tp !== tertinggi.tp) {
        if (terendah.skor < kktp) {
            kalimat.push(`Perlu bimbingan lebih lanjut dalam ${rapikanTp(terendah.tp)}.`);
        } else if (tertinggi.skor - terendah.skor >= 10) {
            kalimat.push(`Perlu penguatan agar lebih optimal dalam ${rapikanTp(terendah.tp)}.`);
        }
    }

    return kalimat.join(' ');
}

// Menghitung seluruh matriks kelas + peringkat + daftar remedial
function hitungDataLegerKelas(daftarSiswa, daftarMapel, semuaPenilaian, cfg) {
    const barisSiswa = daftarSiswa.map(sw => {
        const perMapel = {};
        const nilaiValid = [];
        const remedialMapel = [];

        daftarMapel.forEach(mapel => {
            const hasil = hitungAnalisisSiswaMapel(sw.id, mapel, semuaPenilaian, cfg);
            perMapel[mapel] = hasil;
            if (hasil.nilaiAkhir !== null) {
                nilaiValid.push(hasil.nilaiAkhir);
                if (hasil.nilaiAkhir < cfg.kktp) {
                    remedialMapel.push({ mapel, nilai: hasil.nilaiAkhir });
                }
            }
        });

        const totalNilai = nilaiValid.length > 0
            ? Number(nilaiValid.reduce((a, b) => a + b, 0).toFixed(1))
            : null;
        const rataRata = nilaiValid.length > 0
            ? Number((totalNilai / nilaiValid.length).toFixed(1))
            : null;

        return {
            siswa: sw,
            perMapel,
            jumlahMapelDinilai: nilaiValid.length,
            totalNilai,
            rataRata,
            remedialMapel,
            peringkat: null
        };
    });

    // Hitung peringkat (Standard Competition Ranking: 1, 2, 2, 4)
    const punyaNilai = barisSiswa
        .filter(b => b.rataRata !== null)
        .sort((a, b) => {
            if (b.rataRata !== a.rataRata) return b.rataRata - a.rataRata;
            return (b.totalNilai || 0) - (a.totalNilai || 0);
        });

    let lastRank = 0;
    let lastAvg = null;
    punyaNilai.forEach((item, idx) => {
        if (item.rataRata !== lastAvg) {
            lastRank = idx + 1;
            lastAvg = item.rataRata;
        }
        item.peringkat = lastRank;
    });

    // Hitung rata-rata kelas per mata pelajaran
    const rataPerMapel = {};
    daftarMapel.forEach(mapel => {
        const vals = barisSiswa
            .map(b => b.perMapel[mapel]?.nilaiAkhir)
            .filter(v => v !== null && v !== undefined);
        rataPerMapel[mapel] = vals.length > 0
            ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(1))
            : null;
    });

    return { barisSiswa, rataPerMapel };
}

// =========================================================
// ROUTER INTERNAL 2.7 ANALISIS RAPORT
// =========================================================
function renderAnalisisRaportPage(params = {}) {
    if (params.siswa) {
        renderRingkasanRaportSiswaPage(params.siswa);
        return;
    }
    renderLegerAnalisisRaportPage();
}

// =========================================================
// TAMPILAN UTAMA: LEGER ANALISIS RAPORT KELAS
// =========================================================
function renderLegerAnalisisRaportPage() {
    const cfg = getRaportConfig();
    const daftarSiswa = EduDB.get('siswa', []);
    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const daftarMapel = getDaftarMapelRaport(semuaPenilaian);

    if (daftarSiswa.length === 0) {
        renderGuruLayout({
            title: '2.7 Analisis Raport',
            subtitle: 'Pengolahan nilai akhir raport dari gabungan Formatif, Sumatif, dan SAS.',
            backUrl: '/guru/intrakurikuler',
            backLabel: 'Kembali ke Intrakurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
                { label: 'Analisis Raport' }
            ],
            content: `
                <section class="empty-page-card">
                    <div class="empty-icon">📊</div>
                    <h2>Belum Ada Data Siswa</h2>
                    <p>Tambahkan siswa di <strong>1.1 Data Siswa</strong> dan mata pelajaran di <strong>1.2 Jadwal Pelajaran</strong> terlebih dahulu.</p>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/data-kelas/siswa')">
                        Buka 1.1 Data Siswa →
                    </button>
                </section>
            `
        });
        return;
    }

    const totalBobot = (Number(cfg.bobotF) || 0) + (Number(cfg.bobotS) || 0) + (Number(cfg.bobotSAS) || 0);
    const bobotValid = totalBobot === 100;

    const { barisSiswa, rataPerMapel } = hitungDataLegerKelas(daftarSiswa, daftarMapel, semuaPenilaian, cfg);

    // Statistik keseluruhan kelas
    const siswaPunyaNilai = barisSiswa.filter(b => b.rataRata !== null);
    const rataKelas = siswaPunyaNilai.length > 0
        ? (siswaPunyaNilai.reduce((sum, b) => sum + b.rataRata, 0) / siswaPunyaNilai.length).toFixed(1)
        : '—';
    const siswaPerluRemedial = barisSiswa.filter(b => b.remedialMapel.length > 0);
    const siswaTuntasSemua = siswaPunyaNilai.filter(b => b.remedialMapel.length === 0).length;

    // Header kolom mata pelajaran
    const headerMapelHTML = daftarMapel.map(m => {
     const labelPendek = typeof formatLabelTabelMapel === 'function' ? formatLabelTabelMapel(m) : m;
     return `
         <th class="col-center raport-mapel-th" title="${escapeHtml(m)}">
             <div>${escapeHtml(labelPendek)}</div>
             <div class="raport-mapel-avg">
                 Rata: ${rataPerMapel[m] !== null ? rataPerMapel[m] : '—'}
             </div>
         </th>
     `;
 }).join('');

    // Baris tabel leger
    const rowsHTML = barisSiswa.map((row, idx) => {
        const sw = row.siswa;

        const selMapelHTML = daftarMapel.map(mapel => {
            const res = row.perMapel[mapel];
            if (res.nilaiAkhir === null) {
                return `
                    <td class="col-center">
                        <button type="button" class="raport-cell-btn cell-empty"
                            title="Belum ada nilai ${escapeHtml(mapel)} — klik untuk lihat rincian"
                            onclick="bukaModalHistoryRaport('${sw.id}', '${encParam(mapel)}')">
                            —
                        </button>
                    </td>
                `;
            }

            const tuntas = res.nilaiAkhir >= cfg.kktp;
            return `
                <td class="col-center">
                    <button type="button"
                        class="raport-cell-btn ${tuntas ? 'cell-ok' : 'cell-low'}"
                        title="Klik untuk melihat riwayat ${res.history.length} penilaian & deskripsi TP"
                        onclick="bukaModalHistoryRaport('${sw.id}', '${encParam(mapel)}')">
                        <strong>${res.nilaiAkhir}</strong>
                        ${res.isSementara ? `<span class="temp-dot" title="Nilai sementara (dinormalisasi karena komponen belum lengkap)">*</span>` : ''}
                    </button>
                </td>
            `;
        }).join('');

        const statusHTML = row.jumlahMapelDinilai === 0
            ? `<span class="status-pill status-neutral">Belum Ada</span>`
            : row.remedialMapel.length === 0
                ? `<span class="status-pill score-tuntas">Tuntas</span>`
                : `<span class="status-pill score-belum">${row.remedialMapel.length} Remedial</span>`;

        return `
            <tr>
                <td class="col-center">${idx + 1}</td>
                <td>
                    <a href="#/guru/intrakurikuler/analisis-raport?siswa=${sw.id}" class="hm-student-link" title="Buka Ringkasan Raport Terpadu ${escapeHtml(sw.nama)}">
                        ${escapeHtml(sw.nama)}
                    </a>
                    <div class="siswa-cell-sub">NISN: ${escapeHtml(sw.nisn || '-')}</div>
                </td>
                ${selMapelHTML}
                <td class="col-center"><strong>${row.totalNilai !== null ? row.totalNilai : '—'}</strong></td>
                <td class="col-center">
                    ${row.rataRata !== null
                        ? `<span class="raport-final-badge ${row.rataRata >= cfg.kktp ? 'score-tuntas' : 'score-belum'}">${row.rataRata}</span>`
                        : `<span class="dash-muted">—</span>`}
                </td>
                ${cfg.tampilPeringkat ? `
                    <td class="col-center">
                        ${row.peringkat ? `<span class="rank-badge">#${row.peringkat}</span>` : `<span class="dash-muted">—</span>`}
                    </td>
                ` : ''}
                <td class="col-center">${statusHTML}</td>
            </tr>
        `;
    }).join('');

    // Bagian Detektor Remedial
    const remedialHTML = siswaPerluRemedial.length === 0
        ? `<div class="coverage-complete-note">✓ Tidak ada siswa yang memiliki nilai akhir di bawah KKTP (${cfg.kktp}) pada data penilaian saat ini.</div>`
        : `
            <div class="remedial-list">
                ${siswaPerluRemedial.map(row => `
                    <div class="remedial-item">
                        <div>
                            <strong>${escapeHtml(row.siswa.nama)}</strong>
                            <span class="siswa-cell-sub"> (Rata-rata: ${row.rataRata})</span>
                        </div>
                        <div class="remedial-chips">
                            ${row.remedialMapel.map(rm => `
                                <button type="button" class="remedial-chip-btn"
                                    onclick="bukaModalHistoryRaport('${row.siswa.id}', '${encParam(rm.mapel)}')">
                                    ${escapeHtml(rm.mapel)}: <strong>${rm.nilai}</strong>
                                </button>
                            `).join('')}
                        </div>
                    </div>
                `).join('')}
            </div>
        `;

    const content = `
        <!-- PANEL 1: PENGATURAN BOBOT FORMATIF, SUMATIF & SAS -->
        <section class="panel-card raport-config-card no-print">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Pengaturan Rumus Nilai Akhir Raport</h2>
                    <p>Atur persentase bobot <strong>Formatif</strong>, <strong>Sumatif</strong>, dan <strong>SAS</strong> (total harus 100%). Tabel di bawah otomatis menghitung ulang.</p>
                </div>
                <div class="bobot-presets">
                    <button type="button" class="btn-sm btn-soft-primary" onclick="terapkanPresetRaport(0, 60, 40)">0 / 60 / 40 (KM)</button>
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="terapkanPresetRaport(20, 50, 30)">20 / 50 / 30</button>
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="terapkanPresetRaport(30, 40, 30)">30 / 40 / 30</button>
                </div>
            </div>

            <div class="raport-bobot-row">
                <div class="raport-bobot-inputs">
                    <div class="bobot-field">
                        <label for="rp-bobot-f">Formatif (%)</label>
                        <input type="number" id="rp-bobot-f" class="form-control" min="0" max="100" value="${cfg.bobotF}" oninput="ubahBobotRaportManual()">
                    </div>
                    <span class="bobot-plus">+</span>
                    <div class="bobot-field">
                        <label for="rp-bobot-s">Sumatif (%)</label>
                        <input type="number" id="rp-bobot-s" class="form-control" min="0" max="100" value="${cfg.bobotS}" oninput="ubahBobotRaportManual()">
                    </div>
                    <span class="bobot-plus">+</span>
                    <div class="bobot-field">
                        <label for="rp-bobot-sas">SAS (%)</label>
                        <input type="number" id="rp-bobot-sas" class="form-control" min="0" max="100" value="${cfg.bobotSAS}" oninput="ubahBobotRaportManual()">
                    </div>
                    <div id="rp-total-badge" class="raport-total-pill ${bobotValid ? 'total-ok' : 'total-err'}">
                        Total: ${totalBobot}% ${bobotValid ? '✓' : '(Harus 100%)'}
                    </div>
                </div>

                <div class="raport-extra-settings">
                    <div class="bobot-field">
                        <label for="rp-kktp">KKTP</label>
                        <input type="number" id="rp-kktp" class="form-control" min="1" max="100" value="${cfg.kktp}" onchange="ubahOpsiRaport('kktp', Math.min(100, Math.max(1, Number(this.value) || 75)))">
                    </div>

                    <div class="bobot-field" style="min-width: 155px;">
                        <label for="rp-pembulatan">Pembulatan Nilai</label>
                        <select id="rp-pembulatan" class="form-control" style="padding: 8px 10px; font-size:0.84rem;" onchange="ubahOpsiRaport('pembulatan', this.value)">
                            <option value="standar" ${cfg.pembulatan === 'standar' ? 'selected' : ''}>Bulat Standar</option>
                            <option value="atas" ${cfg.pembulatan === 'atas' ? 'selected' : ''}>Bulat ke Atas</option>
                            <option value="desimal" ${cfg.pembulatan === 'desimal' ? 'selected' : ''}>1 Angka Desimal</option>
                        </select>
                    </div>
                </div>
            </div>

            <!-- 2 Sakelar Pintar: Normalisasi Otomatis & Tampilkan Peringkat -->
            <div class="raport-switches-bar">
                <label class="switch-toggle">
                    <input type="checkbox" ${cfg.normalisasi ? 'checked' : ''} onchange="ubahOpsiRaport('normalisasi', this.checked)">
                    <span class="switch-slider"></span>
                    <span class="switch-text" style="min-width:auto;">
                        <strong>Normalisasi Otomatis</strong> (Jika SAS/komponen belum ada, bobot komponen yang ada diskalakan ke 100%)
                    </span>
                </label>

                <label class="switch-toggle">
                    <input type="checkbox" ${cfg.tampilPeringkat ? 'checked' : ''} onchange="ubahOpsiRaport('tampilPeringkat', this.checked)">
                    <span class="switch-slider"></span>
                    <span class="switch-text" style="min-width:auto;">
                        <strong>Tampilkan Kolom Peringkat Kelas</strong>
                    </span>
                </label>
            </div>
        </section>

        <!-- STATISTIK RINGKAS -->
        <section class="stats-strip">
            <div class="stat-box">
                <span class="stat-label">Total Siswa / Mapel</span>
                <strong class="stat-value">${daftarSiswa.length} / ${daftarMapel.length}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Rata-rata Kelas</span>
                <strong class="stat-value">${rataKelas}</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Tuntas Semua Mapel</span>
                <strong class="stat-value" style="color:#15803d;">${siswaTuntasSemua} Siswa</strong>
            </div>
            <div class="stat-box">
                <span class="stat-label">Perlu Remedial (< ${cfg.kktp})</span>
                <strong class="stat-value" style="color:#b91c1c;">${siswaPerluRemedial.length} Siswa</strong>
            </div>
        </section>

        <!-- PANEL 2: TABEL LEGER ANALISIS NILAI RAPORT -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Tabel Leger Nilai Akhir Raport</h2>
                    <p>
                        <strong>Klik angka nilai</strong> pada mata pelajaran untuk melihat <em>history</em> penilaian & deskripsi e-Rapor.
                        <strong>Klik nama siswa</strong> untuk membuka Ringkasan Raport Terpadu (Akademik + Presensi + DPL).
                    </p>
                </div>
                <div class="action-group no-print">
                    <button type="button" class="btn btn-secondary" onclick="unduhLegerRaportCSV()">
                        📥 Unduh Leger (Excel/CSV)
                    </button>
                    <button type="button" class="btn btn-primary" onclick="window.print()">
                        🖨️ Cetak Leger (PDF)
                    </button>
                </div>
            </div>

            ${daftarMapel.length === 0 ? `
                <div class="table-empty-box">
                    Belum ada mata pelajaran di <strong>1.2 Jadwal Pelajaran</strong>. Tambahkan jadwal pelajaran terlebih dahulu agar kolom mata pelajaran muncul otomatis.
                </div>
            ` : `
                <div class="leger-legend">
                    <span>
                        <strong>Rumus Aktif:</strong> Formatif ${cfg.bobotF}% + Sumatif ${cfg.bobotS}% + SAS ${cfg.bobotSAS}% •
                        Tanda <strong>*</strong> = Nilai sementara (otomatis dinormalisasi karena sebagian komponen belum dinilai).
                    </span>
                </div>

                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width: 46px;" class="col-center">No</th>
                                <th style="min-width: 185px;">Nama Siswa</th>
                                ${headerMapelHTML}
                                <th style="width: 86px;" class="col-center">Total</th>
                                <th style="width: 105px;" class="col-center">Nilai Akhir</th>
                                ${cfg.tampilPeringkat ? `<th style="width: 85px;" class="col-center">Peringkat</th>` : ''}
                                <th style="width: 115px;" class="col-center">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHTML}
                        </tbody>
                    </table>
                </div>
            `}
        </section>

        <!-- PANEL 3: DETEKTOR REMEDIAL -->
        <section class="panel-card no-print">
            <div class="panel-header">
                <h2>Detektor Siswa Perlu Remedial (KKTP &lt; ${cfg.kktp})</h2>
                <p>Klik chip mata pelajaran di bawah untuk langsung mengecek riwayat penilaian siswa tersebut.</p>
            </div>
            ${remedialHTML}
        </section>

        <!-- Wadah Modal History Penilaian -->
        <div id="raport-modal-root"></div>
    `;

    renderGuruLayout({
        title: '2.7 Analisis Raport',
        subtitle: 'Pengolahan nilai akhir raport dari gabungan Formatif, Sumatif, dan SAS seluruh mata pelajaran kelas.',
        backUrl: '/guru/intrakurikuler',
        backLabel: 'Kembali ke Intrakurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
            { label: 'Analisis Raport' }
        ],
        content
    });
}

// =========================================================
// KONTROL PENGATURAN BOBOT & OPSI RAPORT
// =========================================================
function ubahBobotRaportManual() {
    const f = Math.min(100, Math.max(0, Number(document.getElementById('rp-bobot-f')?.value) || 0));
    const s = Math.min(100, Math.max(0, Number(document.getElementById('rp-bobot-s')?.value) || 0));
    const sas = Math.min(100, Math.max(0, Number(document.getElementById('rp-bobot-sas')?.value) || 0));
    const total = f + s + sas;

    const badge = document.getElementById('rp-total-badge');
    if (badge) {
        badge.className = `raport-total-pill ${total === 100 ? 'total-ok' : 'total-err'}`;
        badge.textContent = `Total: ${total}% ${total === 100 ? '✓' : '(Harus 100%)'}`;
    }

    if (total === 100) {
        const cfg = getRaportConfig();
        cfg.bobotF = f;
        cfg.bobotS = s;
        cfg.bobotSAS = sas;
        saveRaportConfig(cfg);
        renderLegerAnalisisRaportPage();
    }
}

function terapkanPresetRaport(f, s, sas) {
    const cfg = getRaportConfig();
    cfg.bobotF = f;
    cfg.bobotS = s;
    cfg.bobotSAS = sas;
    saveRaportConfig(cfg);
    showToast(`Bobot raport diatur: Formatif ${f}% • Sumatif ${s}% • SAS ${sas}%.`, 'success');
    renderLegerAnalisisRaportPage();
}

function ubahOpsiRaport(key, value) {
    const cfg = getRaportConfig();
    cfg[key] = value;
    saveRaportConfig(cfg);
    renderLegerAnalisisRaportPage();
}

// =========================================================
// MODAL DRILL-DOWN: HISTORY PENILAIAN & DESKRIPSI TP OTOMATIS
// =========================================================
function bukaModalHistoryRaport(siswaId, encodedMapel) {
    const mapel = decodeURIComponent(encodedMapel);
    const daftarSiswa = EduDB.get('siswa', []);
    const siswa = daftarSiswa.find(s => s.id === siswaId);
    if (!siswa) return;

    const cfg = getRaportConfig();
    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const res = hitungAnalisisSiswaMapel(siswaId, mapel, semuaPenilaian, cfg);
    const deskripsiTp = buatDeskripsiTpOtomatis(res.history, cfg.kktp);

    const historyRowsHTML = res.history.length === 0
        ? `<tr><td colspan="6" class="table-empty">Belum ada riwayat penilaian pada mata pelajaran ${escapeHtml(mapel)} untuk siswa ini.</td></tr>`
        : res.history.map(h => `
            <tr>
                <td>
                    <div><strong>${formatTanggalIndo(h.tanggal)}</strong></div>
                    <span class="source-pill ${h.sumber === 'website' ? 'source-web' : 'source-luring'}" style="margin-top:4px;">
                        ${h.sumber === 'website' ? '🌐 Website' : '📝 Luring'}
                    </span>
                </td>
                <td>
                    <span class="jenis-pill ${h.komponen === 'F' ? 'jenis-formatif' : 'jenis-sumatif'}" style="margin-bottom:0;">
                        ${escapeHtml(h.jenis)}
                    </span>
                </td>
                <td>
                 <div class="rekap-materi-title" style="font-size:0.86rem;">${escapeHtml(h.judulMateri)}</div>
                 ${h.tpList.length > 0 ? `<div class="siswa-cell-sub">TP: ${escapeHtml(h.tpList.join(' | '))}</div>` : ''}
                 ${h.diinputOleh ? `<div class="gm-stamp-badge">✍️ Diinput oleh: <strong>${escapeHtml(h.diinputOleh.nama)}</strong> (${escapeHtml(h.diinputOleh.subRole || 'Guru')})</div>` : ''}
                </td>
                <td class="col-center">${h.nilaiPengetahuan !== null && h.nilaiPengetahuan !== undefined ? h.nilaiPengetahuan : '—'}</td>
                <td class="col-center">${h.nilaiKeterampilan !== null && h.nilaiKeterampilan !== undefined ? h.nilaiKeterampilan : '—'}</td>
                <td class="col-center">
                    <span class="leger-cell-val ${h.skorAkhir >= cfg.kktp ? 'val-ok' : 'val-low'}">${h.skorAkhir}</span>
                </td>
            </tr>
        `).join('');

    const root = document.getElementById('raport-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalHistoryRaport()">
            <div class="modal-box modal-box-lg" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag">${escapeHtml(mapel)}</span>
                        <h3>History Penilaian — ${escapeHtml(siswa.nama)}</h3>
                        <p>NISN: ${escapeHtml(siswa.nisn || '-')} • Total ${res.history.length} catatan penilaian</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalHistoryRaport()">✕</button>
                </div>

                <!-- Rincian Perhitungan 3 Komponen -->
                <div class="history-calc-grid">
                    <div class="calc-box">
                        <span>Formatif (${res.bobotEfektif.F}%)</span>
                        <strong>${res.avgF !== null ? res.avgF : '—'}</strong>
                        <small>${res.countF} nilai</small>
                    </div>
                    <div class="calc-box">
                        <span>Sumatif (${res.bobotEfektif.S}%)</span>
                        <strong>${res.avgS !== null ? res.avgS : '—'}</strong>
                        <small>${res.countS} nilai</small>
                    </div>
                    <div class="calc-box">
                        <span>SAS (${res.bobotEfektif.SAS}%)</span>
                        <strong>${res.avgSAS !== null ? res.avgSAS : '—'}</strong>
                        <small>${res.countSAS} nilai</small>
                    </div>
                    <div class="calc-box calc-box-final">
                        <span>Nilai Akhir Raport</span>
                        <strong>${res.nilaiAkhir !== null ? res.nilaiAkhir : '—'}</strong>
                        <small>${res.isSementara ? 'Dinormalisasi (Sementara)' : 'Final Sesuai Bobot'}</small>
                    </div>
                </div>

                <!-- Draf Deskripsi Capaian TP untuk e-Rapor -->
                ${deskripsiTp ? `
                    <div class="tp-desc-copy-box">
                        <div class="tp-desc-copy-head">
                            <strong>Draf Deskripsi Capaian e-Rapor (Otomatis dari TP):</strong>
                            <button type="button" class="btn-sm btn-soft-primary" onclick="salinTeksLangsung('modal-tp-desc-text')">
                                📋 Salin Deskripsi
                            </button>
                        </div>
                        <textarea id="modal-tp-desc-text" class="form-control" rows="2" readonly>${escapeHtml(deskripsiTp)}</textarea>
                    </div>
                ` : ''}

                <!-- Tabel History Penilaian -->
                <div class="table-responsive" style="max-height: 300px; overflow-y: auto;">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th>Tanggal & Sumber</th>
                                <th>Jenis</th>
                                <th>Materi & TP</th>
                                <th class="col-center">P</th>
                                <th class="col-center">K</th>
                                <th class="col-center">Skor</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${historyRowsHTML}
                        </tbody>
                    </table>
                </div>

                <div class="modal-actions">
                    <button type="button" class="btn btn-secondary" onclick="tutupModalHistoryRaport(); navigateTo('/guru/intrakurikuler/penilaian?mapel=${encParam(mapel)}')">
                        + Input Penilaian ${escapeHtml(mapel)}
                    </button>
                    <button type="button" class="btn btn-primary" onclick="tutupModalHistoryRaport()">Tutup</button>
                </div>
            </div>
        </div>
    `;
}

function tutupModalHistoryRaport() {
    const root = document.getElementById('raport-modal-root');
    if (root) root.innerHTML = '';
}

async function salinTeksLangsung(elementId) {
    const el = document.getElementById(elementId);
    if (!el || !el.value.trim()) return;
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(el.value);
        } else {
            el.select();
            document.execCommand('copy');
        }
        showToast('✓ Deskripsi e-Rapor berhasil disalin!', 'success');
    } catch (e) {
        el.select();
        document.execCommand('copy');
        showToast('✓ Deskripsi e-Rapor berhasil disalin!', 'success');
    }
}

// =========================================================
// HALAMAN RINGKASAN RAPORT TERPADU PER SISWA (?siswa=...)
// (MENYATUKAN AKADEMIK + PRESENSI + DPL SIAP CETAK PDF)
// =========================================================
function renderRingkasanRaportSiswaPage(siswaId) {
    const daftarSiswa = EduDB.get('siswa', []);
    const siswa = daftarSiswa.find(s => s.id === siswaId);
    if (!siswa) {
        showToast('Data siswa tidak ditemukan.', 'error');
        navigateTo('/guru/intrakurikuler/analisis-raport');
        return;
    }

    const cfg = getRaportConfig();
    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const daftarMapel = getDaftarMapelRaport(semuaPenilaian);
    const semuaPresensi = EduDB.get('presensi', {});
    const semuaDpl = EduDB.get('dpl_penilaian', {});

    // 1. Akademik per Mapel
    const hasilMapelList = daftarMapel.map(mapel => {
        const res = hitungAnalisisSiswaMapel(siswa.id, mapel, semuaPenilaian, cfg);
        return {
            ...res,
            deskripsiTp: buatDeskripsiTpOtomatis(res.history, cfg.kktp)
        };
    });

    const nilaiValid = hasilMapelList.map(r => r.nilaiAkhir).filter(v => v !== null);
    const rataAkhir = nilaiValid.length > 0
        ? (nilaiValid.reduce((a, b) => a + b, 0) / nilaiValid.length).toFixed(1)
        : '—';

    // 2. Rekap Presensi Pribadi
    const absen = { Hadir: 0, Sakit: 0, Izin: 0, Alpa: 0 };
    Object.values(semuaPresensi).forEach(hari => {
        const match = (hari.records || []).find(r => r.siswaId === siswa.id);
        if (match && absen[match.status] !== undefined) absen[match.status]++;
    });

    // 3. Ringkasan 8 Dimensi DPL
    const ringkasanDpl = typeof hitungRingkasan8DimensiSiswa === 'function'
        ? hitungRingkasan8DimensiSiswa(siswa.id, semuaDpl, 'terbaru').hasilDimensi
        : [];

    const akademikRowsHTML = hasilMapelList.length === 0
        ? `<tr><td colspan="5" class="table-empty">Belum ada mata pelajaran di Jadwal Pelajaran.</td></tr>`
        : hasilMapelList.map((r, idx) => `
            <tr>
                <td class="col-center">${idx + 1}</td>
                <td><strong>${escapeHtml(r.mapel)}</strong></td>
                <td class="col-center">
                    ${r.nilaiAkhir !== null
                        ? `<span class="raport-final-badge ${r.nilaiAkhir >= cfg.kktp ? 'score-tuntas' : 'score-belum'}">${r.nilaiAkhir}</span>`
                        : `<span class="dash-muted">—</span>`}
                </td>
                <td>
                    ${r.deskripsiTp
                        ? `<div class="raport-desc-cell">${escapeHtml(r.deskripsiTp)}</div>`
                        : `<span class="dash-muted">Belum ada catatan capaian TP.</span>`}
                </td>
                <td class="col-center no-print">
                    <button type="button" class="btn-sm btn-soft-primary" onclick="bukaModalHistoryRaport('${siswa.id}', '${encParam(r.mapel)}')">
                        History (${r.history.length})
                    </button>
                </td>
            </tr>
        `).join('');

    const dplChipsHTML = ringkasanDpl.length === 0
        ? `<div class="dpl-desc-empty">Belum ada catatan Penilaian DPL.</div>`
        : `
            <div class="raport-dpl-grid">
                ${ringkasanDpl.map(d => `
                    <div class="raport-dpl-item">
                        <div>
                            <strong>${d.dimensi.kode} • ${escapeHtml(d.dimensi.singkat)}</strong>
                            <div class="siswa-cell-sub">${d.terisiCount}/${d.totalSub} subdimensi</div>
                        </div>
                        <span class="dpl-badge-pill ${getDplLevelClass(d.levelDimensi)}">
                            ${d.levelDimensi || 'Belum Dinilai'}
                        </span>
                    </div>
                `).join('')}
            </div>
        `;

    const content = `
        <!-- Toolbar Pindah Siswa & Cetak -->
        <section class="panel-card no-print">
            <div class="profil-toolbar">
                <div class="form-group" style="margin-bottom: 0; min-width: 240px;">
                    <label for="raport-switch-siswa">Ganti Siswa</label>
                    <select id="raport-switch-siswa" class="form-control"
                        onchange="navigateTo('/guru/intrakurikuler/analisis-raport?siswa=' + this.value)">
                        ${daftarSiswa.map(sw => `
                            <option value="${sw.id}" ${sw.id === siswa.id ? 'selected' : ''}>${escapeHtml(sw.nama)} (${escapeHtml(sw.nisn || '-')})</option>
                        `).join('')}
                    </select>
                </div>

                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/rekap-dpl?tab=profil&siswa=${siswa.id}')">
                        Buka Narasi DPL Lengkap
                    </button>
                    <button type="button" class="btn btn-primary" onclick="window.print()">
                        🖨️ Cetak Ringkasan Raport (PDF)
                    </button>
                </div>
            </div>
        </section>

        <!-- LEMBAR RINGKASAN RAPORT TERPADU -->
        <div class="dpl-printable-area">
            <section class="panel-card">
                <div class="profil-identity-banner">
                    <span class="shortcut-tag">RINGKASAN RAPORT TERPADU SISWA</span>
                    <h2>${escapeHtml(siswa.nama)}</h2>
                    <p>
                        NISN: <strong>${escapeHtml(siswa.nisn || '-')}</strong> •
                        Rata-rata Nilai Akhir: <strong>${rataAkhir}</strong> •
                        Bobot Aktif: <strong>F ${cfg.bobotF}% / S ${cfg.bobotS}% / SAS ${cfg.bobotSAS}%</strong>
                    </p>
                </div>

                <h3 class="section-mini-title">A. Capaian Nilai Akademik & Deskripsi TP</h3>
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width: 46px;" class="col-center">No</th>
                                <th style="min-width: 155px;">Mata Pelajaran</th>
                                <th style="width: 105px;" class="col-center">Nilai Akhir</th>
                                <th>Draf Deskripsi Capaian Kompetensi (e-Rapor)</th>
                                <th style="width: 115px;" class="col-center no-print">Rincian</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${akademikRowsHTML}
                        </tbody>
                    </table>
                </div>
            </section>

            <section class="panel-card">
                <h3 class="section-mini-title">B. Rekapitulasi Kehadiran (Sinkron 2.2 Rekap Presensi)</h3>
                <div class="presensi-summary-grid" style="margin-bottom: 0;">
                    <div class="summary-card st-hadir"><span>Hadir</span><strong>${absen.Hadir}</strong></div>
                    <div class="summary-card st-sakit"><span>Sakit</span><strong>${absen.Sakit}</strong></div>
                    <div class="summary-card st-izin"><span>Izin</span><strong>${absen.Izin}</strong></div>
                    <div class="summary-card st-alpa"><span>Alpa</span><strong>${absen.Alpa}</strong></div>
                </div>
            </section>

            <section class="panel-card">
                <h3 class="section-mini-title">C. Ringkasan 8 Dimensi Profil Lulusan (Sinkron 2.6 Rekap DPL)</h3>
                ${dplChipsHTML}
            </section>
            ${typeof buatSectionKokurikulerUntukRaportSiswa === 'function' ? buatSectionKokurikulerUntukRaportSiswa(siswa) : ''}
            ${typeof buatSectionEkskulUntukRaportSiswa === 'function' ? buatSectionEkskulUntukRaportSiswa(siswa) : ''}
        </div>

        <div id="raport-modal-root"></div>
    `;

    renderGuruLayout({
        title: `Ringkasan Raport — ${siswa.nama}`,
        subtitle: 'Integrasi nilai akhir akademik, deskripsi capaian TP, kehadiran, dan 8 Dimensi Profil Lulusan.',
        backUrl: '/guru/intrakurikuler/analisis-raport',
        backLabel: 'Kembali ke Leger Analisis Raport',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
            { label: 'Analisis Raport', url: '/guru/intrakurikuler/analisis-raport' },
            { label: siswa.nama }
        ],
        content
    });
}

// =========================================================
// EKSPOR LEGER ANALISIS RAPORT KE EXCEL (.CSV UTF-8)
// =========================================================
function unduhLegerRaportCSV() {
    const cfg = getRaportConfig();
    const daftarSiswa = EduDB.get('siswa', []);
    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const semuaPresensi = EduDB.get('presensi', {});
    const daftarMapel = getDaftarMapelRaport(semuaPenilaian);

    if (daftarSiswa.length === 0) {
        showToast('Belum ada data siswa untuk diekspor.', 'warning');
        return;
    }

    const { barisSiswa } = hitungDataLegerKelas(daftarSiswa, daftarMapel, semuaPenilaian, cfg);

    const escapeCsv = (val) => {
        const str = val === null || val === undefined ? '' : String(val);
        return `"${str.replace(/"/g, '""')}"`;
    };

    const headers = [
        'No', 'NISN', 'Nama Siswa',
        ...daftarMapel,
        'Total Nilai', 'Nilai Akhir (Rata-rata)',
        ...(cfg.tampilPeringkat ? ['Peringkat'] : []),
        'Sakit', 'Izin', 'Alpa'
    ];

    const lines = [headers.map(escapeCsv).join(',')];

    barisSiswa.forEach((row, idx) => {
        const sw = row.siswa;
        const absen = { Sakit: 0, Izin: 0, Alpa: 0 };
        Object.values(semuaPresensi).forEach(hari => {
            const match = (hari.records || []).find(r => r.siswaId === sw.id);
            if (match && absen[match.status] !== undefined) absen[match.status]++;
        });

        const cols = [
            idx + 1,
            sw.nisn || '-',
            sw.nama,
            ...daftarMapel.map(m => row.perMapel[m]?.nilaiAkhir ?? ''),
            row.totalNilai ?? '',
            row.rataRata ?? '',
            ...(cfg.tampilPeringkat ? [row.peringkat ?? ''] : []),
            absen.Sakit,
            absen.Izin,
            absen.Alpa
        ];

        lines.push(cols.map(escapeCsv).join(','));
    });

    const csvContent = '\uFEFF' + lines.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.download = `Leger-Analisis-Raport-${getTodayDateString()}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast('✓ File Leger Raport (.csv) berhasil diunduh!', 'success');
}