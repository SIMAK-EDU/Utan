/* =========================================================
   TAHAP 8: MODUL 2.3 PENILAIAN AKADEMIK (LURING & SKEMA TERPADU)
   ========================================================= */

const JENIS_PENILAIAN_LIST = [
    'Formatif',
    'Sumatif Lingkup Materi',
    'Sumatif Akhir Semester (SAS)'
];

const BENTUK_SOAL_PENGETAHUAN = [
    'Pilihan Ganda',
    'Uraian',
    'Isian Singkat',
    'Menjodohkan',
    'Tes Lisan',
    'Campuran'
];

const TEKNIK_KETERAMPILAN_LIST = [
    'Praktik',
    'Proyek',
    'Produk',
    'Portofolio',
    'Unjuk Kerja'
];

const RUBRIK_CEPAT_KETERAMPILAN = [
    { label: 'SB', nilai: 92, title: 'Sangat Baik (92)' },
    { label: 'B',  nilai: 84, title: 'Baik (84)' },
    { label: 'C',  nilai: 75, title: 'Cukup (75)' },
    { label: 'PB', nilai: 65, title: 'Perlu Bimbingan (65)' }
];

let penilaianState = null;

// =========================================================
// FUNGSI KALKULASI BERSAMA (DIPAKAI DI 2.3 & 2.4 REKAP)
// =========================================================
function hitungSkorAkhirTerpadu(nilaiP, nilaiK, aktifP, aktifK, bobotP = 70, bobotK = 30) {
    const validP = nilaiP !== null && nilaiP !== '' && !isNaN(Number(nilaiP));
    const validK = nilaiK !== null && nilaiK !== '' && !isNaN(Number(nilaiK));

    if (aktifP && !aktifK) {
        return validP ? Math.round(Number(nilaiP)) : null;
    }
    if (!aktifP && aktifK) {
        return validK ? Math.round(Number(nilaiK)) : null;
    }
    if (aktifP && aktifK) {
        if (!validP || !validK) return null;
        const hasil = ((Number(bobotP) / 100) * Number(nilaiP)) + ((Number(bobotK) / 100) * Number(nilaiK));
        return Math.round(hasil);
    }
    return null;
}

function konversiSkorMentah(skorMentah, skorMaks) {
    if (skorMentah === '' || skorMentah === null || isNaN(Number(skorMentah))) return null;
    const maks = Math.max(1, Number(skorMaks) || 100);
    const mentah = Math.max(0, Number(skorMentah));
    return Math.min(100, Math.round((mentah / maks) * 100));
}

function hitungStatistikPenilaian(daftarNilai, kktp = 75) {
    const skorValid = daftarNilai
        .map(r => r.skorAkhir)
        .filter(v => v !== null && v !== undefined && !isNaN(Number(v)))
        .map(Number);

    if (skorValid.length === 0) {
        return { dinilai: 0, total: daftarNilai.length, rataRata: 0, tertinggi: 0, terendah: 0, tuntas: 0, persenTuntas: 0 };
    }

    const totalSkor = skorValid.reduce((a, b) => a + b, 0);
    const tuntas = skorValid.filter(v => v >= Number(kktp)).length;

    return {
        dinilai: skorValid.length,
        total: daftarNilai.length,
        rataRata: (totalSkor / skorValid.length).toFixed(1),
        tertinggi: Math.max(...skorValid),
        terendah: Math.min(...skorValid),
        tuntas,
        persenTuntas: Math.round((tuntas / skorValid.length) * 100)
    };
}

// =========================================================
// HALAMAN 2.3 PENILAIAN AKADEMIK (#/guru/intrakurikuler/penilaian)
// =========================================================
function renderPenilaianAkademikPage(params = {}) {
    const daftarSiswa = EduDB.get('siswa', []);
    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const daftarMapel = getMapelSinkronDariJadwal();

    // Cek apakah mode Edit penilaian luring
    if (params.id) {
        const existing = semuaPenilaian.find(p => p.id === params.id);
        if (!existing) {
            showToast('Data penilaian tidak ditemukan.', 'error');
            navigateTo('/guru/intrakurikuler/rekap-penilaian');
            return;
        }
        if (existing.sumber === 'website') {
            showToast('Penilaian dari Asesmen Website diperbarui otomatis dari halaman Pemantauan Asesmen.', 'info');
            navigateTo(`/guru/intrakurikuler/rekap-penilaian?tanggal=${existing.tanggal}`);
            return;
        }

        const recordsMap = {};
        daftarSiswa.forEach(sw => {
            const match = (existing.nilaiSiswa || []).find(n => n.siswaId === sw.id);
            recordsMap[sw.id] = {
                skorMentah: match && match.skorMentah !== null && match.skorMentah !== undefined ? match.skorMentah : '',
                nilaiPengetahuan: match && match.nilaiPengetahuan !== null && match.nilaiPengetahuan !== undefined ? match.nilaiPengetahuan : '',
                nilaiKeterampilan: match && match.nilaiKeterampilan !== null && match.nilaiKeterampilan !== undefined ? match.nilaiKeterampilan : '',
                catatan: match ? (match.catatan || '') : ''
            };
        });

        penilaianState = {
            id: existing.id,
            isEditMode: true,
            createdAt: existing.createdAt,
            tanggal: existing.tanggal || getTodayDateString(),
            mapel: existing.mapel || (daftarMapel[0] ? daftarMapel[0].nama : ''),
            jenis: existing.jenis || 'Formatif',
            judulMateri: existing.judulMateri || '',
            kktp: existing.kktp ?? 75,
            bobotPengetahuan: existing.bobotPengetahuan ?? 70,
            bobotKeterampilan: existing.bobotKeterampilan ?? 30,
            pengetahuan: {
                aktif: existing.pengetahuan ? Boolean(existing.pengetahuan.aktif) : true,
                tp: existing.pengetahuan?.tp || '',
                bentukSoal: existing.pengetahuan?.bentukSoal || 'Pilihan Ganda',
                modeInput: existing.pengetahuan?.modeInput || 'nilai',
                skorMaks: existing.pengetahuan?.skorMaks || 40
            },
            keterampilan: {
                aktif: existing.keterampilan ? Boolean(existing.keterampilan.aktif) : false,
                tp: existing.keterampilan?.tp || '',
                teknik: existing.keterampilan?.teknik || 'Praktik'
            },
            records: recordsMap
        };
    } else {
        // Mode Input Penilaian Baru (mendukung tanggal masa lampau dari ?tanggal=YYYY-MM-DD)
        const tanggalAwal = (params.tanggal && /^\d{4}-\d{2}-\d{2}$/.test(params.tanggal))
            ? params.tanggal
            : getTodayDateString();

        const recordsMap = {};
        daftarSiswa.forEach(sw => {
            recordsMap[sw.id] = {
                skorMentah: '',
                nilaiPengetahuan: '',
                nilaiKeterampilan: '',
                catatan: ''
            };
        });

        penilaianState = {
            id: 'pn_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
            isEditMode: false,
            createdAt: new Date().toISOString(),
            tanggal: tanggalAwal,
            mapel: params.mapel || (daftarMapel[0] ? daftarMapel[0].nama : ''),
            jenis: 'Formatif',
            judulMateri: '',
            kktp: 75,
            bobotPengetahuan: 70,
            bobotKeterampilan: 30,
            pengetahuan: {
                aktif: true,
                tp: '',
                bentukSoal: 'Pilihan Ganda',
                modeInput: 'nilai',
                skorMaks: 40
            },
            keterampilan: {
                aktif: true,
                tp: '',
                teknik: 'Praktik'
            },
            records: recordsMap
        };
    }

    renderPenilaianFormUI();
}

function sinkronHeaderPenilaian() {
    if (!penilaianState) return;
    const s = penilaianState;

    const elTgl = document.getElementById('pn-tanggal');
    const elMapel = document.getElementById('pn-mapel');
    const elJenis = document.getElementById('pn-jenis');
    const elMateri = document.getElementById('pn-materi');
    const elKktp = document.getElementById('pn-kktp');

    if (elTgl && elTgl.value) s.tanggal = elTgl.value;
    if (elMapel) s.mapel = elMapel.value;
    if (elJenis) s.jenis = elJenis.value;
    if (elMateri) s.judulMateri = elMateri.value;
    if (elKktp) s.kktp = Math.min(100, Math.max(1, Number(elKktp.value) || 75));

    const elTpP = document.getElementById('pn-tp-pengetahuan');
    const elBentukP = document.getElementById('pn-bentuk-pengetahuan');
    const elSkorMaks = document.getElementById('pn-skor-maks');

    if (elTpP) s.pengetahuan.tp = elTpP.value;
    if (elBentukP) s.pengetahuan.bentukSoal = elBentukP.value;
    if (elSkorMaks) s.pengetahuan.skorMaks = Math.max(1, Number(elSkorMaks.value) || 40);

    const elTpK = document.getElementById('pn-tp-keterampilan');
    const elTeknikK = document.getElementById('pn-teknik-keterampilan');

    if (elTpK) s.keterampilan.tp = elTpK.value;
    if (elTeknikK) s.keterampilan.teknik = elTeknikK.value;
}

function renderPenilaianFormUI() {
    const daftarSiswa = EduDB.get('siswa', []);
    const daftarMapelJadwal = getMapelSinkronDariJadwal().map(m => m.nama);
    const s = penilaianState;

    if (s.mapel && !daftarMapelJadwal.includes(s.mapel)) {
        daftarMapelJadwal.unshift(s.mapel);
    }

    // Jika data siswa masih kosong
    if (daftarSiswa.length === 0) {
        renderGuruLayout({
            title: '2.3 Penilaian Akademik',
            subtitle: 'Input nilai hasil asesmen luring lengkap dengan materi, tujuan pembelajaran, dan ranah penilaian.',
            backUrl: '/guru/intrakurikuler',
            backLabel: 'Kembali ke Intrakurikuler',
            breadcrumbs: [
                { label: 'Dashboard Guru', url: '/guru/dashboard' },
                { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
                { label: 'Penilaian Akademik' }
            ],
            content: `
                <section class="empty-page-card">
                    <div class="empty-icon">📋</div>
                    <h2>Belum Ada Data Siswa</h2>
                    <p>Tambahkan siswa terlebih dahulu pada menu <strong>1.1 Data Siswa</strong> sebelum menginput Penilaian Akademik.</p>
                    <button type="button" class="btn btn-primary" onclick="navigateTo('/guru/data-kelas/siswa')">
                        Buka 1.1 Data Siswa →
                    </button>
                </section>
            `
        });
        return;
    }

    const aktifP = s.pengetahuan.aktif;
    const aktifK = s.keterampilan.aktif;
    const keduaAktif = aktifP && aktifK;
    const modeSkorMentah = aktifP && s.pengetahuan.modeInput === 'skor';

    // Hitung statistik live
    const ringkasanData = daftarSiswa.map(sw => {
        const rec = s.records[sw.id] || {};
        const skorAkhir = hitungSkorAkhirTerpadu(
            rec.nilaiPengetahuan, rec.nilaiKeterampilan,
            aktifP, aktifK, s.bobotPengetahuan, s.bobotKeterampilan
        );
        return { skorAkhir };
    });
    const stat = hitungStatistikPenilaian(ringkasanData, s.kktp);

    // Bangun baris tabel siswa
    const rowsHTML = daftarSiswa.map((sw, idx) => {
        const rec = s.records[sw.id] || { skorMentah: '', nilaiPengetahuan: '', nilaiKeterampilan: '', catatan: '' };
        const skorAkhir = hitungSkorAkhirTerpadu(
            rec.nilaiPengetahuan, rec.nilaiKeterampilan,
            aktifP, aktifK, s.bobotPengetahuan, s.bobotKeterampilan
        );

        const kolPengetahuanHTML = aktifP ? `
            <td>
                ${modeSkorMentah ? `
                    <div class="raw-score-wrap">
                        <input type="number"
                            class="form-control score-input"
                            data-col="p"
                            data-row="${idx}"
                            min="0" max="${s.pengetahuan.skorMaks}"
                            placeholder="0–${s.pengetahuan.skorMaks}"
                            value="${escapeHtml(rec.skorMentah)}"
                            oninput="ubahSkorMentahPengetahuan('${sw.id}', this.value)"
                            onkeydown="navigasiSpreadsheet(event, 'p', ${idx}, ${daftarSiswa.length})">
                        <span class="raw-converted" id="conv-p-${sw.id}">
                            = <strong>${rec.nilaiPengetahuan !== '' ? rec.nilaiPengetahuan : '—'}</strong>
                        </span>
                    </div>
                ` : `
                    <input type="number"
                        class="form-control score-input"
                        data-col="p"
                        data-row="${idx}"
                        min="0" max="100"
                        placeholder="0–100"
                        value="${escapeHtml(rec.nilaiPengetahuan)}"
                        oninput="ubahNilaiPengetahuan('${sw.id}', this.value)"
                        onkeydown="navigasiSpreadsheet(event, 'p', ${idx}, ${daftarSiswa.length})">
                `}
            </td>
        ` : '';

        const kolKeterampilanHTML = aktifK ? `
            <td>
                <div class="skill-input-wrap">
                    <input type="number"
                        id="input-k-${sw.id}"
                        class="form-control score-input"
                        data-col="k"
                        data-row="${idx}"
                        min="0" max="100"
                        placeholder="0–100"
                        value="${escapeHtml(rec.nilaiKeterampilan)}"
                        oninput="ubahNilaiKeterampilan('${sw.id}', this.value)"
                        onkeydown="navigasiSpreadsheet(event, 'k', ${idx}, ${daftarSiswa.length})">
                    <div class="rubrik-quick-group">
                        ${RUBRIK_CEPAT_KETERAMPILAN.map(rb => `
                            <button type="button"
                                class="rubrik-chip-btn"
                                title="${rb.title}"
                                onclick="pilihRubrikCepat('${sw.id}', ${rb.nilai})">
                                ${rb.label}
                            </button>
                        `).join('')}
                    </div>
                </div>
            </td>
        ` : '';

        return `
            <tr>
                <td class="col-center">${idx + 1}</td>
                <td>
                    <div class="siswa-cell-name">${escapeHtml(sw.nama)}</div>
                    <div class="siswa-cell-sub">NISN: ${escapeHtml(sw.nisn || '-')}</div>
                </td>
                ${kolPengetahuanHTML}
                ${kolKeterampilanHTML}
                <td class="col-center" id="cell-akhir-${sw.id}">
                    ${buatBadgeSkorAkhirHTML(skorAkhir, s.kktp)}
                </td>
                <td>
                    <input type="text"
                        class="form-control input-catatan-sm"
                        placeholder="Catatan opsional..."
                        value="${escapeHtml(rec.catatan || '')}"
                        oninput="ubahCatatanPenilaian('${sw.id}', this.value)">
                </td>
            </tr>
        `;
    }).join('');

    const content = `
        <!-- BAGIAN 1: IDENTITAS UMUM PENILAIAN LURING -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>1. Identitas Kegiatan Penilaian (Luring)</h2>
                    <p>Isi detail materi dan tanggal pelaksanaan (mendukung pengisian tanggal masa lampau).</p>
                </div>
                <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/rekap-penilaian')">
                    Lihat 2.4 Rekap Penilaian →
                </button>
            </div>

            <div class="form-grid-4">
                <div class="form-group">
                    <label for="pn-mapel">Mata Pelajaran *</label>
                    <select id="pn-mapel" class="form-control" onchange="sinkronHeaderPenilaian()">
                        ${daftarMapelJadwal.length === 0
                            ? `<option value="Umum">Umum (Tambah Mapel di Jadwal)</option>`
                            : daftarMapelJadwal.map(m => `<option value="${escapeHtml(m)}" ${s.mapel === m ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
                    </select>
                </div>

                <div class="form-group">
                    <label for="pn-jenis">Jenis Asesmen *</label>
                    <select id="pn-jenis" class="form-control" onchange="sinkronHeaderPenilaian()">
                        ${JENIS_PENILAIAN_LIST.map(j => `<option value="${j}" ${s.jenis === j ? 'selected' : ''}>${j}</option>`).join('')}
                    </select>
                </div>

                <div class="form-group">
                    <label for="pn-tanggal">Tanggal Pelaksanaan *</label>
                    <input type="date" id="pn-tanggal" class="form-control" value="${s.tanggal}" onchange="sinkronHeaderPenilaian()">
                </div>

                <div class="form-group">
                    <label for="pn-kktp">Batas KKTP</label>
                    <input type="number" id="pn-kktp" class="form-control" min="1" max="100" value="${s.kktp}" oninput="ubahKktpLive(this.value)">
                </div>

                <div class="form-group span-4">
                    <label for="pn-materi">Judul Materi / Topik Penilaian *</label>
                    <input type="text" id="pn-materi" class="form-control"
                        placeholder="Contoh: Bab 2 — Operasi Hitung Pecahan"
                        value="${escapeHtml(s.judulMateri)}"
                        oninput="sinkronHeaderPenilaian()">
                </div>
            </div>
        </section>

        <!-- BAGIAN 2: SAKELAR MANDIRI PENGETAHUAN & KETERAMPILAN -->
        <section class="domain-toggle-grid">
            <!-- Kartu Pengetahuan -->
            <article class="panel-card domain-card ${aktifP ? 'domain-active' : 'domain-skipped'}">
                <div class="domain-card-head">
                    <div>
                        <span class="domain-tag tag-p">RANAH PENGETAHUAN</span>
                        <h3>Penilaian Pengetahuan</h3>
                    </div>
                    <label class="switch-toggle">
                        <input type="checkbox" ${aktifP ? 'checked' : ''} onchange="toggleRanahPenilaian('pengetahuan', this.checked)">
                        <span class="switch-slider"></span>
                        <span class="switch-text">${aktifP ? 'Aktif' : 'Dilewati'}</span>
                    </label>
                </div>

                ${aktifP ? `
                    <div class="domain-fields">
                        <div class="form-group">
                            <label for="pn-tp-pengetahuan">Tujuan Pembelajaran (TP) Pengetahuan *</label>
                            <textarea id="pn-tp-pengetahuan" class="form-control" rows="2"
                                placeholder="Contoh: Peserta didik mampu menyelesaikan soal cerita pecahan dengan tepat."
                                oninput="sinkronHeaderPenilaian()">${escapeHtml(s.pengetahuan.tp)}</textarea>
                        </div>

                        <div class="form-grid-2">
                            <div class="form-group">
                                <label for="pn-bentuk-pengetahuan">Bentuk Soal</label>
                                <select id="pn-bentuk-pengetahuan" class="form-control" onchange="sinkronHeaderPenilaian()">
                                    ${BENTUK_SOAL_PENGETAHUAN.map(b => `<option value="${b}" ${s.pengetahuan.bentukSoal === b ? 'selected' : ''}>${b}</option>`).join('')}
                                </select>
                            </div>

                            <div class="form-group">
                                <label>Mode Input Nilai</label>
                                <div class="mode-mini-switch">
                                    <button type="button" class="mode-btn ${!modeSkorMentah ? 'active' : ''}" onclick="ubahModeInputPengetahuan('nilai')">Nilai 0–100</button>
                                    <button type="button" class="mode-btn ${modeSkorMentah ? 'active' : ''}" onclick="ubahModeInputPengetahuan('skor')">Skor Mentah</button>
                                </div>
                            </div>
                        </div>

                        ${modeSkorMentah ? `
                            <div class="raw-config-bar">
                                <label for="pn-skor-maks">Skor Maksimal Ulangan:</label>
                                <input type="number" id="pn-skor-maks" class="form-control" min="1" max="500"
                                    value="${s.pengetahuan.skorMaks}" oninput="ubahSkorMaksLive(this.value)">
                                <span>Sistem otomatis mengonversi skor mentah ke skala 0–100.</span>
                            </div>
                        ` : ''}
                    </div>
                ` : `
                    <p class="domain-skipped-note">
                        Penilaian Pengetahuan <strong>dilewati</strong> pada sesi ini. Skor akhir otomatis diambil 100% dari Keterampilan.
                    </p>
                `}
            </article>

            <!-- Kartu Keterampilan -->
            <article class="panel-card domain-card ${aktifK ? 'domain-active' : 'domain-skipped'}">
                <div class="domain-card-head">
                    <div>
                        <span class="domain-tag tag-k">RANAH KETERAMPILAN</span>
                        <h3>Penilaian Keterampilan</h3>
                    </div>
                    <label class="switch-toggle">
                        <input type="checkbox" ${aktifK ? 'checked' : ''} onchange="toggleRanahPenilaian('keterampilan', this.checked)">
                        <span class="switch-slider"></span>
                        <span class="switch-text">${aktifK ? 'Aktif' : 'Dilewati'}</span>
                    </label>
                </div>

                ${aktifK ? `
                    <div class="domain-fields">
                        <div class="form-group">
                            <label for="pn-tp-keterampilan">Tujuan Pembelajaran (TP) Keterampilan *</label>
                            <textarea id="pn-tp-keterampilan" class="form-control" rows="2"
                                placeholder="Contoh: Peserta didik mampu mempraktikkan pembagian pecahan menggunakan alat peraga."
                                oninput="sinkronHeaderPenilaian()">${escapeHtml(s.keterampilan.tp)}</textarea>
                        </div>

                        <div class="form-group" style="margin-bottom: 0;">
                            <label for="pn-teknik-keterampilan">Teknik Penilaian Keterampilan</label>
                            <select id="pn-teknik-keterampilan" class="form-control" onchange="sinkronHeaderPenilaian()">
                                ${TEKNIK_KETERAMPILAN_LIST.map(t => `<option value="${t}" ${s.keterampilan.teknik === t ? 'selected' : ''}>${t}</option>`).join('')}
                            </select>
                            <span class="field-hint">Tersedia tombol pintas rubrik cepat <strong>SB (92), B (84), C (75), PB (65)</strong> pada tabel input di bawah.</span>
                        </div>
                    </div>
                ` : `
                    <p class="domain-skipped-note">
                        Penilaian Keterampilan <strong>dilewati</strong> pada sesi ini. Skor akhir otomatis diambil 100% dari Pengetahuan.
                    </p>
                `}
            </article>
        </section>

        <!-- BAGIAN 3: PENGATURAN BOBOT PERSENTASE SKOR AKHIR -->
        ${keduaAktif ? `
            <section class="panel-card bobot-formula-card">
                <div class="bobot-formula-inner">
                    <div>
                        <h2>Pengaturan Bobot Skor Akhir (Total 100%)</h2>
                        <p>Atur persentase kontribusi Pengetahuan dan Keterampilan sesuai kebutuhan penilaian ini.</p>
                    </div>
                    <div class="bobot-controls">
                        <div class="bobot-field">
                            <label for="pn-bobot-p">Pengetahuan (%)</label>
                            <input type="number" id="pn-bobot-p" class="form-control" min="0" max="100"
                                value="${s.bobotPengetahuan}" oninput="ubahBobotPersen('p', this.value)">
                        </div>
                        <span class="bobot-plus">+</span>
                        <div class="bobot-field">
                            <label for="pn-bobot-k">Keterampilan (%)</label>
                            <input type="number" id="pn-bobot-k" class="form-control" min="0" max="100"
                                value="${s.bobotKeterampilan}" oninput="ubahBobotPersen('k', this.value)">
                        </div>
                        <div class="bobot-presets">
                            <button type="button" class="btn-sm btn-soft-primary" onclick="terapkanPresetBobot(70, 30)">70 / 30</button>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="terapkanPresetBobot(60, 40)">60 / 40</button>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="terapkanPresetBobot(50, 50)">50 / 50</button>
                        </div>
                    </div>
                </div>
            </section>
        ` : ''}

        <!-- STATISTIK LIVE KELAS -->
        <section class="stats-strip" id="pn-live-stats">
            ${buatMarkupStatistikPenilaian(stat, s.kktp)}
        </section>

        <!-- BAGIAN 4: TABEL INPUT NILAI SISWA -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>2. Input Nilai Siswa (${daftarSiswa.length} Siswa)</h2>
                    <p>Tekan <strong>Enter</strong> atau <strong>Panah Bawah (↓)</strong> setelah mengetik angka untuk langsung pindah ke siswa berikutnya.</p>
                </div>

                <div class="uniform-tools">
                    ${aktifP ? `
                        <button type="button" class="btn-sm btn-soft-primary" onclick="terapkanNilaiSeragam('pengetahuan')">
                            Isi Seragam Pengetahuan
                        </button>
                    ` : ''}
                    ${aktifK ? `
                        <button type="button" class="btn-sm btn-soft-primary" onclick="terapkanNilaiSeragam('keterampilan')">
                            Isi Seragam Keterampilan
                        </button>
                    ` : ''}
                </div>
            </div>

            ${(!aktifP && !aktifK) ? `
                <div class="table-empty-box">
                    Aktifkan minimal satu ranah (<strong>Pengetahuan</strong> atau <strong>Keterampilan</strong>) pada sakelar di atas untuk mulai menginput nilai.
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width: 50px;" class="col-center">No</th>
                                <th style="min-width: 180px;">Nama Siswa</th>
                                ${aktifP ? `<th style="min-width: 170px;">${modeSkorMentah ? `Skor Mentah (Maks ${s.pengetahuan.skorMaks})` : 'Nilai Pengetahuan'}</th>` : ''}
                                ${aktifK ? `<th style="min-width: 245px;">Nilai Keterampilan</th>` : ''}
                                <th style="width: 135px;" class="col-center">Skor Akhir</th>
                                <th style="min-width: 170px;">Catatan</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHTML}
                        </tbody>
                    </table>
                </div>

                <div class="presensi-save-bar">
                    <div class="paket-save-note">
                        ${keduaAktif
                            ? `Rumus aktif: <strong>${s.bobotPengetahuan}% Pengetahuan + ${s.bobotKeterampilan}% Keterampilan</strong>`
                            : aktifP
                                ? `Rumus aktif: <strong>100% Pengetahuan</strong> (Keterampilan dilewati)`
                                : `Rumus aktif: <strong>100% Keterampilan</strong> (Pengetahuan dilewati)`}
                    </div>
                    <div class="action-group">
                        ${s.isEditMode ? `
                            <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/intrakurikuler/rekap-penilaian?tanggal=${s.tanggal}')">Batal</button>
                        ` : ''}
                        <button type="button" class="btn btn-primary btn-save-presensi" onclick="simpanPenilaianAkademik()">
                            ✓ ${s.isEditMode ? 'Simpan Perubahan Penilaian' : 'Simpan ke Rekap Penilaian'}
                        </button>
                    </div>
                </div>
            `}
        </section>
    `;

    renderGuruLayout({
        title: s.isEditMode ? 'Edit Penilaian Akademik' : '2.3 Penilaian Akademik',
        subtitle: `Pencatatan nilai asesmen luring — ${formatTanggalIndo(s.tanggal)}.`,
        backUrl: s.isEditMode ? `/guru/intrakurikuler/rekap-penilaian?tanggal=${s.tanggal}` : '/guru/intrakurikuler',
        backLabel: s.isEditMode ? 'Kembali ke Rekap Tanggal Ini' : 'Kembali ke Intrakurikuler',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Intrakurikuler', url: '/guru/intrakurikuler' },
            { label: s.isEditMode ? 'Edit Penilaian' : 'Penilaian Akademik' }
        ],
        content
    });
}

function buatBadgeSkorAkhirHTML(skorAkhir, kktp) {
    if (skorAkhir === null || skorAkhir === undefined || isNaN(skorAkhir)) {
        return `<span class="status-pill status-neutral">—</span>`;
    }
    const tuntas = skorAkhir >= Number(kktp);
    return `
        <div class="final-score-pill ${tuntas ? 'score-tuntas' : 'score-belum'}">
            <strong>${skorAkhir}</strong>
            <span>${tuntas ? 'Tuntas' : 'Bimbingan'}</span>
        </div>
    `;
}

function buatMarkupStatistikPenilaian(stat, kktp) {
    return `
        <div class="stat-box">
            <span class="stat-label">Siswa Dinilai</span>
            <strong class="stat-value">${stat.dinilai} / ${stat.total}</strong>
        </div>
        <div class="stat-box">
            <span class="stat-label">Rata-rata Kelas</span>
            <strong class="stat-value">${stat.dinilai > 0 ? stat.rataRata : '—'}</strong>
        </div>
        <div class="stat-box">
            <span class="stat-label">Tertinggi / Terendah</span>
            <strong class="stat-value">${stat.dinilai > 0 ? `${stat.tertinggi} / ${stat.terendah}` : '—'}</strong>
        </div>
        <div class="stat-box">
            <span class="stat-label">Tuntas (KKTP ≥ ${kktp})</span>
            <strong class="stat-value" style="color: #15803d;">${stat.dinilai > 0 ? `${stat.tuntas} (${stat.persenTuntas}%)` : '—'}</strong>
        </div>
    `;
}

function perbaruiBarisDanStatistik(siswaId) {
    const s = penilaianState;
    const rec = s.records[siswaId];
    if (rec) {
        const skorAkhir = hitungSkorAkhirTerpadu(
            rec.nilaiPengetahuan, rec.nilaiKeterampilan,
            s.pengetahuan.aktif, s.keterampilan.aktif,
            s.bobotPengetahuan, s.bobotKeterampilan
        );
        const cell = document.getElementById(`cell-akhir-${siswaId}`);
        if (cell) cell.innerHTML = buatBadgeSkorAkhirHTML(skorAkhir, s.kktp);
    }

    const daftarSiswa = EduDB.get('siswa', []);
    const ringkasanData = daftarSiswa.map(sw => {
        const r = s.records[sw.id] || {};
        return {
            skorAkhir: hitungSkorAkhirTerpadu(
                r.nilaiPengetahuan, r.nilaiKeterampilan,
                s.pengetahuan.aktif, s.keterampilan.aktif,
                s.bobotPengetahuan, s.bobotKeterampilan
            )
        };
    });
    const stat = hitungStatistikPenilaian(ringkasanData, s.kktp);
    const statEl = document.getElementById('pn-live-stats');
    if (statEl) statEl.innerHTML = buatMarkupStatistikPenilaian(stat, s.kktp);
}

function perbaruiSemuaSelSkorAkhir() {
    const daftarSiswa = EduDB.get('siswa', []);
    daftarSiswa.forEach(sw => perbaruiBarisDanStatistik(sw.id));
}

function toggleRanahPenilaian(ranah, aktif) {
    sinkronHeaderPenilaian();
    penilaianState[ranah].aktif = aktif;
    renderPenilaianFormUI();
}

function ubahModeInputPengetahuan(mode) {
    sinkronHeaderPenilaian();
    penilaianState.pengetahuan.modeInput = mode;
    if (mode === 'skor') {
        Object.keys(penilaianState.records).forEach(id => {
            const rec = penilaianState.records[id];
            if (rec.skorMentah !== '') {
                const conv = konversiSkorMentah(rec.skorMentah, penilaianState.pengetahuan.skorMaks);
                rec.nilaiPengetahuan = conv !== null ? conv : '';
            }
        });
    }
    renderPenilaianFormUI();
}

function ubahSkorMaksLive(nilaiBaru) {
    const maks = Math.max(1, Number(nilaiBaru) || 1);
    penilaianState.pengetahuan.skorMaks = maks;

    const daftarSiswa = EduDB.get('siswa', []);
    daftarSiswa.forEach(sw => {
        const rec = penilaianState.records[sw.id];
        if (rec && rec.skorMentah !== '') {
            const conv = konversiSkorMentah(rec.skorMentah, maks);
            rec.nilaiPengetahuan = conv !== null ? conv : '';
            const convEl = document.getElementById(`conv-p-${sw.id}`);
            if (convEl) convEl.innerHTML = `= <strong>${conv !== null ? conv : '—'}</strong>`;
        }
    });
    perbaruiSemuaSelSkorAkhir();
}

function ubahBobotPersen(sumber, nilaiRaw) {
    const angka = Math.min(100, Math.max(0, Number(nilaiRaw) || 0));
    if (sumber === 'p') {
        penilaianState.bobotPengetahuan = angka;
        penilaianState.bobotKeterampilan = 100 - angka;
        const elK = document.getElementById('pn-bobot-k');
        if (elK) elK.value = penilaianState.bobotKeterampilan;
    } else {
        penilaianState.bobotKeterampilan = angka;
        penilaianState.bobotPengetahuan = 100 - angka;
        const elP = document.getElementById('pn-bobot-p');
        if (elP) elP.value = penilaianState.bobotPengetahuan;
    }
    perbaruiSemuaSelSkorAkhir();
}

function terapkanPresetBobot(p, k) {
    penilaianState.bobotPengetahuan = p;
    penilaianState.bobotKeterampilan = k;
    const elP = document.getElementById('pn-bobot-p');
    const elK = document.getElementById('pn-bobot-k');
    if (elP) elP.value = p;
    if (elK) elK.value = k;
    perbaruiSemuaSelSkorAkhir();
    showToast(`Bobot diatur menjadi ${p}% Pengetahuan + ${k}% Keterampilan.`, 'info');
}

function ubahKktpLive(val) {
    penilaianState.kktp = Math.min(100, Math.max(1, Number(val) || 75));
    perbaruiSemuaSelSkorAkhir();
}

function ubahNilaiPengetahuan(siswaId, val) {
    const rec = penilaianState.records[siswaId];
    if (!rec) return;
    if (val === '') {
        rec.nilaiPengetahuan = '';
    } else {
        rec.nilaiPengetahuan = Math.min(100, Math.max(0, Number(val)));
    }
    perbaruiBarisDanStatistik(siswaId);
}

function ubahSkorMentahPengetahuan(siswaId, val) {
    const rec = penilaianState.records[siswaId];
    if (!rec) return;
    rec.skorMentah = val;
    const conv = konversiSkorMentah(val, penilaianState.pengetahuan.skorMaks);
    rec.nilaiPengetahuan = conv !== null ? conv : '';

    const convEl = document.getElementById(`conv-p-${siswaId}`);
    if (convEl) convEl.innerHTML = `= <strong>${conv !== null ? conv : '—'}</strong>`;
    perbaruiBarisDanStatistik(siswaId);
}

function ubahNilaiKeterampilan(siswaId, val) {
    const rec = penilaianState.records[siswaId];
    if (!rec) return;
    if (val === '') {
        rec.nilaiKeterampilan = '';
    } else {
        rec.nilaiKeterampilan = Math.min(100, Math.max(0, Number(val)));
    }
    perbaruiBarisDanStatistik(siswaId);
}

function pilihRubrikCepat(siswaId, nilai) {
    const input = document.getElementById(`input-k-${siswaId}`);
    if (input) input.value = nilai;
    ubahNilaiKeterampilan(siswaId, String(nilai));
}

function ubahCatatanPenilaian(siswaId, val) {
    if (penilaianState.records[siswaId]) {
        penilaianState.records[siswaId].catatan = val;
    }
}

function terapkanNilaiSeragam(ranah) {
    const label = ranah === 'pengetahuan' ? 'Pengetahuan' : 'Keterampilan';
    const isSkorMentah = ranah === 'pengetahuan' && penilaianState.pengetahuan.modeInput === 'skor';
    const batas = isSkorMentah ? penilaianState.pengetahuan.skorMaks : 100;

    const inputStr = prompt(`Masukkan nilai seragam untuk seluruh siswa pada ranah ${label} (0 – ${batas}):`, isSkorMentah ? String(Math.round(batas * 0.85)) : '85');
    if (inputStr === null || inputStr.trim() === '') return;

    const angka = Number(inputStr);
    if (isNaN(angka) || angka < 0 || angka > batas) {
        showToast(`Nilai harus berupa angka antara 0 sampai ${batas}.`, 'warning');
        return;
    }

    sinkronHeaderPenilaian();
    Object.keys(penilaianState.records).forEach(id => {
        const rec = penilaianState.records[id];
        if (isSkorMentah) {
            rec.skorMentah = angka;
            rec.nilaiPengetahuan = konversiSkorMentah(angka, batas);
        } else if (ranah === 'pengetahuan') {
            rec.nilaiPengetahuan = Math.round(angka);
        } else {
            rec.nilaiKeterampilan = Math.round(angka);
        }
    });

    showToast(`Nilai seragam ${label} (${angka}) diterapkan ke seluruh siswa.`, 'success');
    renderPenilaianFormUI();
}

// Navigasi Spreadsheet: Enter / Panah Bawah / Panah Atas berpindah antar baris siswa
function navigasiSpreadsheet(event, col, rowIdx, totalRows) {
    if (event.key === 'Enter' || event.key === 'ArrowDown') {
        event.preventDefault();
        const nextRow = Math.min(totalRows - 1, rowIdx + 1);
        const nextInput = document.querySelector(`input[data-col="${col}"][data-row="${nextRow}"]`);
        if (nextInput) {
            nextInput.focus();
            nextInput.select();
        }
    } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        const prevRow = Math.max(0, rowIdx - 1);
        const prevInput = document.querySelector(`input[data-col="${col}"][data-row="${prevRow}"]`);
        if (prevInput) {
            prevInput.focus();
            prevInput.select();
        }
    }
}

// Simpan Penilaian Akademik ke Skema Data Terpadu
function simpanPenilaianAkademik() {
    sinkronHeaderPenilaian();
    const s = penilaianState;

    if (!s.pengetahuan.aktif && !s.keterampilan.aktif) {
        showToast('Aktifkan minimal satu ranah (Pengetahuan atau Keterampilan).', 'warning');
        return;
    }
    if (!s.mapel) {
        showToast('Mata pelajaran wajib dipilih.', 'warning');
        return;
    }
    if (!s.judulMateri.trim()) {
        showToast('Judul Materi / Topik Penilaian wajib diisi.', 'warning');
        document.getElementById('pn-materi')?.focus();
        return;
    }
    if (s.pengetahuan.aktif && !s.pengetahuan.tp.trim()) {
        showToast('Tujuan Pembelajaran (TP) Pengetahuan wajib diisi.', 'warning');
        document.getElementById('pn-tp-pengetahuan')?.focus();
        return;
    }
    if (s.keterampilan.aktif && !s.keterampilan.tp.trim()) {
        showToast('Tujuan Pembelajaran (TP) Keterampilan wajib diisi.', 'warning');
        document.getElementById('pn-tp-keterampilan')?.focus();
        return;
    }

    const daftarSiswa = EduDB.get('siswa', []);
    const nilaiSiswa = daftarSiswa.map(sw => {
        const rec = s.records[sw.id] || {};
        const nP = s.pengetahuan.aktif && rec.nilaiPengetahuan !== '' ? Number(rec.nilaiPengetahuan) : null;
        const nK = s.keterampilan.aktif && rec.nilaiKeterampilan !== '' ? Number(rec.nilaiKeterampilan) : null;
        const skorAkhir = hitungSkorAkhirTerpadu(
            nP, nK, s.pengetahuan.aktif, s.keterampilan.aktif,
            s.bobotPengetahuan, s.bobotKeterampilan
        );

        return {
            siswaId: sw.id,
            nisn: sw.nisn || '-',
            nama: sw.nama,
            jk: sw.jk,
            skorMentah: s.pengetahuan.aktif && s.pengetahuan.modeInput === 'skor' && rec.skorMentah !== '' ? Number(rec.skorMentah) : null,
            nilaiPengetahuan: nP,
            nilaiKeterampilan: nK,
            skorAkhir,
            catatan: (rec.catatan || '').trim()
        };
    });

    const adaYangDinilai = nilaiSiswa.some(n => n.nilaiPengetahuan !== null || n.nilaiKeterampilan !== null);
    if (!adaYangDinilai) {
        showToast('Isi nilai minimal untuk 1 siswa sebelum menyimpan.', 'warning');
        return;
    }

    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const now = new Date().toISOString();

    const recordFinal = {
        id: s.id,
        sumber: 'luring',
        paketId: null,
        tanggal: s.tanggal,
        mapel: s.mapel,
        jenis: s.jenis,
        judulMateri: s.judulMateri.trim(),
        kktp: Number(s.kktp) || 75,
        bobotPengetahuan: s.pengetahuan.aktif && s.keterampilan.aktif ? Number(s.bobotPengetahuan) : (s.pengetahuan.aktif ? 100 : 0),
        bobotKeterampilan: s.pengetahuan.aktif && s.keterampilan.aktif ? Number(s.bobotKeterampilan) : (s.keterampilan.aktif ? 100 : 0),
        pengetahuan: {
            aktif: s.pengetahuan.aktif,
            tp: s.pengetahuan.aktif ? s.pengetahuan.tp.trim() : '',
            bentukSoal: s.pengetahuan.aktif ? s.pengetahuan.bentukSoal : '',
            modeInput: s.pengetahuan.modeInput,
            skorMaks: Number(s.pengetahuan.skorMaks) || 40
        },
        keterampilan: {
            aktif: s.keterampilan.aktif,
            tp: s.keterampilan.aktif ? s.keterampilan.tp.trim() : '',
            teknik: s.keterampilan.aktif ? s.keterampilan.teknik : ''
        },
        nilaiSiswa,
        createdAt: s.createdAt || now,
        updatedAt: now
    };

    const idx = semuaPenilaian.findIndex(p => p.id === s.id);
    if (idx !== -1) {
        semuaPenilaian[idx] = recordFinal;
    } else {
        semuaPenilaian.push(recordFinal);
    }

    EduDB.set('penilaian_akademik', semuaPenilaian);
    showToast(`✓ Penilaian "${recordFinal.judulMateri}" tersimpan ke Rekap Penilaian!`, 'success');
    navigateTo(`/guru/intrakurikuler/rekap-penilaian?tanggal=${recordFinal.tanggal}`);
}

// =========================================================
// JEMBATAN SINKRONISASI OTOMATIS: ASESMEN WEBSITE → REKAP PENILAIAN
// (Otomatis tanpa nilai keterampilan, langsung terhubung ke 2.4)
// =========================================================
function sinkronAsesmenWebsiteKeRekapPenilaian(paketId) {
    const semuaPaket = EduDB.get('asesmen_paket', []);
    const paket = semuaPaket.find(p => p.id === paketId);
    if (!paket) return;

    const daftarSiswa = EduDB.get('siswa', []);
    const semuaJawaban = EduDB.get('asesmen_jawaban', {});
    const jawabanPaket = semuaJawaban[paketId] || {};

    const tanggalPelaksanaan = (paket.startedAt ? paket.startedAt.slice(0, 10) : getTodayDateString());
    const bentukRingkas = getRingkasanBentukSoal(paket.soal || []).join(', ') || 'Asesmen Online';
    const jenisLabel = paket.jenis === 'formatif'
        ? 'Formatif'
        : (paket.subJenis === 'SAS' ? 'Sumatif Akhir Semester (SAS)' : 'Sumatif Lingkup Materi');

    const nilaiSiswa = daftarSiswa.map(sw => {
        const jwb = jawabanPaket[sw.id];
        const nilaiWeb = (jwb && typeof jwb.nilaiAkhir === 'number') ? Math.round(jwb.nilaiAkhir) : null;
        return {
            siswaId: sw.id,
            nisn: sw.nisn || '-',
            nama: sw.nama,
            jk: sw.jk,
            skorMentah: null,
            nilaiPengetahuan: nilaiWeb,
            nilaiKeterampilan: null,
            skorAkhir: nilaiWeb,
            catatan: jwb && jwb.perluKoreksiUraian ? 'Menunggu koreksi uraian' : ''
        };
    });

    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const now = new Date().toISOString();
    const recordId = 'pn_web_' + paket.id;

    const recordWeb = {
        id: recordId,
        sumber: 'website',
        paketId: paket.id,
        tanggal: tanggalPelaksanaan,
        mapel: paket.mapel,
        jenis: jenisLabel,
        judulMateri: paket.judulMateri,
        kktp: 75,
        bobotPengetahuan: 100,
        bobotKeterampilan: 0,
        pengetahuan: {
            aktif: true,
            tp: paket.tujuanPembelajaran || '-',
            bentukSoal: bentukRingkas,
            modeInput: 'nilai',
            skorMaks: 100
        },
        keterampilan: {
            aktif: false,
            tp: '',
            teknik: ''
        },
        nilaiSiswa,
        createdAt: paket.startedAt || now,
        updatedAt: now
    };

    const idx = semuaPenilaian.findIndex(p => p.id === recordId || p.paketId === paket.id);
    if (idx !== -1) {
        recordWeb.kktp = semuaPenilaian[idx].kktp || 75;
        semuaPenilaian[idx] = recordWeb;
    } else {
        semuaPenilaian.push(recordWeb);
    }

    EduDB.set('penilaian_akademik', semuaPenilaian);
}