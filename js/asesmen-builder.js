/* =========================================================
   TAHAP 7: PENYUSUN SOAL (5 JENIS SOAL + FOTO) & PREVIEW
   (100% MANUAL — TANPA AI)
   ========================================================= */

let builderState = null;

function buatDraftSoalKosong(tipe = 'pg') {
    return {
        tipe,
        pertanyaan: '',
        bobot: tipe === 'pg' ? 10 : 20,
        foto: null,
        // Khusus Pilihan Ganda
        opsi: { A: '', B: '', C: '', D: '' },
        kunciPG: 'A',
        // Khusus Uraian
        pedomanJawaban: '',
        kataKunci: '',
        // Khusus Matching
        pasangan: [
            { kiri: '', kanan: '' },
            { kiri: '', kanan: '' },
            { kiri: '', kanan: '' }
        ],
        // Khusus Drag & Drop
        dropItems: [
            { soal: '', jawaban: '' },
            { soal: '', jawaban: '' }
        ],
        pengecoh: ''
    };
}

// =========================================================
// 1. HALAMAN PENYUSUN SOAL (#/guru/asesmen/buat)
// =========================================================
function renderBuatSoalPage(params = {}) {
    const semuaPaket = EduDB.get('asesmen_paket', []);

    if (params.id) {
        // Mode Edit Paket Soal yang Sudah Ada
        const paket = semuaPaket.find(p => p.id === params.id);
        if (!paket) {
            showToast('Paket soal tidak ditemukan.', 'error');
            navigateTo('/guru/asesmen/rekap');
            return;
        }

        builderState = {
            id: paket.id,
            isEditMode: true,
            jenis: paket.jenis || 'formatif',
            subJenis: paket.subJenis || 'Sumatif Lingkup Materi',
            semester: paket.semester || '1',
            tokenSAS: paket.tokenSAS || '',
            mapel: paket.mapel || '',
            judulMateri: paket.judulMateri || '',
            tujuanPembelajaran: paket.tujuanPembelajaran || '',
            durasiMenit: paket.durasiMenit || 30,
            status: paket.status || 'draft',
            createdAt: paket.createdAt || new Date().toISOString(),
            soal: JSON.parse(JSON.stringify(paket.soal || [])),
            editingSoalIndex: null,
            draft: buatDraftSoalKosong('pg')
        };
    } else {
        // Mode Buat Paket Soal Baru
        const jenis = params.jenis === 'sumatif' ? 'sumatif' : 'formatif';
        const isSasMode = params.subjenis === 'SAS';
        const daftarMapel = getMapelSinkronDariJadwal();
        const mapelAwal = params.mapel || (daftarMapel[0] ? daftarMapel[0].nama : '');

        builderState = {
            id: (isSasMode ? 'asm_sas_' : 'asm_') + Date.now() + '_' + Math.floor(Math.random() * 1000),
            isEditMode: false,
            jenis,
            subJenis: isSasMode ? 'SAS' : (jenis === 'sumatif' ? 'Sumatif Lingkup Materi' : 'Formatif'),
            semester: params.semester || '1',
            tokenSAS: '',
            mapel: mapelAwal,
            judulMateri: isSasMode && mapelAwal ? `Sumatif Akhir Semester ${params.semester || '1'} — ${mapelAwal}` : '',
            tujuanPembelajaran: isSasMode && mapelAwal ? `Mengukur ketercapaian seluruh tujuan pembelajaran ${mapelAwal} Semester ${params.semester || '1'}.` : '',
            durasiMenit: isSasMode ? 60 : (jenis === 'sumatif' ? 45 : 25),
            status: 'draft',
            createdAt: new Date().toISOString(),
            soal: [],
            editingSoalIndex: null,
            draft: buatDraftSoalKosong('pg')
        };
    }

    renderBuilderUI();
}

// Menyimpan sementara input header paket agar tidak hilang saat form dirender ulang
function sinkronInputHeaderPaket() {
    if (!builderState) return;
    const elMapel = document.getElementById('paket-mapel');
    const elSub = document.getElementById('paket-subjenis');
    const elJudul = document.getElementById('paket-judul');
    const elTP = document.getElementById('paket-tp');
    const elDurasi = document.getElementById('paket-durasi');

    if (elMapel) builderState.mapel = elMapel.value;
    if (elSub) builderState.subJenis = elSub.value;
    if (elJudul) builderState.judulMateri = elJudul.value;
    if (elTP) builderState.tujuanPembelajaran = elTP.value;
    if (elDurasi) builderState.durasiMenit = Math.max(5, Number(elDurasi.value) || 30);
}

// Menyimpan sementara input form butir soal agar tidak hilang saat tambah baris/upload foto
function sinkronInputDraftSoal() {
    if (!builderState) return;
    const d = builderState.draft;

    const elTeks = document.getElementById('soal-teks');
    const elBobot = document.getElementById('soal-bobot');
    if (elTeks) d.pertanyaan = elTeks.value;
    if (elBobot) d.bobot = Math.max(1, Number(elBobot.value) || 10);

    if (d.tipe === 'pg') {
        ['A', 'B', 'C', 'D'].forEach(huruf => {
            const el = document.getElementById(`pg-opsi-${huruf}`);
            if (el) d.opsi[huruf] = el.value;
        });
        const radioAktif = document.querySelector('input[name="pg-kunci"]:checked');
        if (radioAktif) d.kunciPG = radioAktif.value;
    } else if (d.tipe === 'uraian') {
        const elPedoman = document.getElementById('uraian-pedoman');
        const elKata = document.getElementById('uraian-katakunci');
        if (elPedoman) d.pedomanJawaban = elPedoman.value;
        if (elKata) d.kataKunci = elKata.value;
    } else if (d.tipe === 'matching') {
        d.pasangan = d.pasangan.map((p, idx) => ({
            kiri: document.getElementById(`match-kiri-${idx}`)?.value ?? p.kiri,
            kanan: document.getElementById(`match-kanan-${idx}`)?.value ?? p.kanan
        }));
    } else if (d.tipe === 'dragdrop') {
        d.dropItems = d.dropItems.map((it, idx) => ({
            soal: document.getElementById(`dd-soal-${idx}`)?.value ?? it.soal,
            jawaban: document.getElementById(`dd-jawaban-${idx}`)?.value ?? it.jawaban
        }));
        const elPengecoh = document.getElementById('dd-pengecoh');
        if (elPengecoh) d.pengecoh = elPengecoh.value;
    }
}

// Merender seluruh antarmuka Penyusun Soal
function renderBuilderUI() {
    const s = builderState;
    const d = s.draft;
    const daftarMapelJadwal = getMapelSinkronDariJadwal().map(m => m.nama);
    if (s.mapel && !daftarMapelJadwal.includes(s.mapel)) {
        daftarMapelJadwal.unshift(s.mapel);
    }

    const totalBobot = hitungTotalBobotPaket(s.soal);
    const isFormatif = s.jenis === 'formatif';
    const backUrl = s.isEditMode ? '/guru/asesmen/rekap' : `/guru/asesmen/${s.jenis}`;
    const backLabel = s.isEditMode ? 'Kembali ke Rekap Soal' : `Kembali ke Pilih Mapel ${isFormatif ? 'Formatif' : 'Sumatif'}`;

    const tipeButtonsHTML = Object.entries(LABEL_BENTUK_SOAL).map(([kode, label]) => `
        <button type="button"
            class="type-tab-btn ${d.tipe === kode ? 'active' : ''}"
            onclick="pilihTipeSoalBuilder('${kode}')">
            ${label}
        </button>
    `).join('');

    const content = `
        <!-- BAGIAN 1: IDENTITAS PAKET ASESMEN -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>1. Identitas Materi & Tujuan Pembelajaran</h2>
                    <p>Informasi ini akan ditampilkan secara ringkas dan rapi pada halaman <strong>Rekap Soal Asesmen</strong>.</p>
                </div>
                <span class="jenis-pill ${isFormatif ? 'jenis-formatif' : 'jenis-sumatif'}">
                    ${isFormatif ? 'Asesmen Formatif' : 'Asesmen Sumatif / SAS'}
                </span>
            </div>

            <div class="form-grid-4">
                <div class="form-group span-2">
                    <label for="paket-mapel">Mata Pelajaran (Sinkron Jadwal)</label>
                    <select id="paket-mapel" class="form-control" onchange="sinkronInputHeaderPaket()">
                        ${daftarMapelJadwal.length === 0
                            ? `<option value="${escapeHtml(s.mapel || 'Umum')}">${escapeHtml(s.mapel || 'Umum')}</option>`
                            : daftarMapelJadwal.map(m => `<option value="${escapeHtml(m)}" ${s.mapel === m ? 'selected' : ''}>${escapeHtml(m)}</option>`).join('')}
                    </select>
                </div>

                ${!isFormatif ? `
                    <div class="form-group">
                        <label for="paket-subjenis">Kategori Sumatif</label>
                        <select id="paket-subjenis" class="form-control" onchange="sinkronInputHeaderPaket()">
                            <option value="Sumatif Lingkup Materi" ${s.subJenis !== 'SAS' ? 'selected' : ''}>Sumatif Lingkup Materi</option>
                            <option value="SAS" ${s.subJenis === 'SAS' ? 'selected' : ''}>Sumatif Akhir Semester (SAS)</option>
                        </select>
                    </div>
                ` : `
                    <div class="form-group">
                        <label>Kategori</label>
                        <input type="text" class="form-control" value="Formatif Harian" disabled>
                    </div>
                `}

                <div class="form-group">
                    <label for="paket-durasi">Durasi Pengerjaan (Menit)</label>
                    <input type="number" id="paket-durasi" class="form-control" min="5" max="180" value="${s.durasiMenit}" oninput="sinkronInputHeaderPaket()">
                </div>

                <div class="form-group span-2">
                    <label for="paket-judul">Judul Materi / Nama Asesmen *</label>
                    <input type="text" id="paket-judul" class="form-control"
                        placeholder="Contoh: Bab 3 — Perubahan Wujud Benda"
                        value="${escapeHtml(s.judulMateri)}"
                        oninput="sinkronInputHeaderPaket()">
                </div>

                <div class="form-group span-2">
                    <label for="paket-tp">Tujuan Pembelajaran (TP) *</label>
                    <input type="text" id="paket-tp" class="form-control"
                        placeholder="Contoh: Peserta didik mampu mengidentifikasi perubahan wujud zat."
                        value="${escapeHtml(s.tujuanPembelajaran)}"
                        oninput="sinkronInputHeaderPaket()">
                </div>
            </div>
        </section>

        <!-- BAGIAN 2: PENYUSUN BUTIR SOAL DINAMIS -->
        <section class="panel-card builder-editor-card" id="builder-editor-section">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>
                        ${s.editingSoalIndex !== null
                            ? `Edit Butir Soal Nomor ${s.editingSoalIndex + 1}`
                            : `2. Tambah Butir Soal (Nomor ${s.soal.length + 1})`}
                    </h2>
                    <p>Pilih jenis soal di bawah, lalu isi pertanyaan, foto (opsional), dan kunci jawabannya.</p>
                </div>
                ${s.editingSoalIndex !== null ? `
                    <button type="button" class="btn btn-secondary" onclick="batalEditButir()">Batal Edit</button>
                ` : ''}
            </div>

            <!-- Pemilih 5 Bentuk Soal -->
            <div class="type-selector-bar">
                ${tipeButtonsHTML}
            </div>

            <form id="form-butir-soal" onsubmit="simpanButirSoal(event)">
                <!-- Pertanyaan & Bobot -->
                <div class="builder-top-row">
                    <div class="form-group" style="flex: 1;">
                        <label for="soal-teks">${getLabelPertanyaanByTipe(d.tipe)}</label>
                        ${d.tipe === 'fillblank' ? `
                            <div class="fillblank-helper-bar">
                                <button type="button" class="btn-sm btn-soft-primary" onclick="sisipkanBlankFill()">
                                    + Sisipkan Isian Kosong [[jawaban]]
                                </button>
                                <span>Gunakan tanda <code>[[kata]]</code> untuk bagian yang harus diisi siswa. Pisahkan sinonim dengan <code>|</code> (contoh: <code>[[Jakarta|DKI Jakarta]]</code>).</span>
                            </div>
                        ` : ''}
                        <textarea id="soal-teks" class="form-control soal-textarea" rows="3"
                            placeholder="${getPlaceholderByTipe(d.tipe)}"
                            oninput="${d.tipe === 'fillblank' ? 'updatePreviewFillBlank()' : ''}"
                            required>${escapeHtml(d.pertanyaan)}</textarea>
                        ${d.tipe === 'fillblank' ? `<div id="fillblank-live-preview" class="fillblank-preview-box">${buatPreviewFillBlankHTML(d.pertanyaan)}</div>` : ''}
                    </div>

                    <div class="form-group bobot-box">
                        <label for="soal-bobot">Bobot Poin</label>
                        <input type="number" id="soal-bobot" class="form-control" min="1" max="100" value="${d.bobot}" required>
                        <span class="field-hint">Untuk perhitungan nilai akhir 0–100.</span>
                    </div>
                </div>

                <!-- Upload Foto Soal (Opsional + Kompresi Otomatis) -->
                <div class="foto-upload-box">
                    <div class="foto-upload-left">
                        <label for="soal-foto-input" class="foto-upload-label">
                            📷 ${d.foto ? 'Ganti Foto Soal' : 'Tambahkan Foto Soal (Opsional)'}
                        </label>
                        <input type="file" id="soal-foto-input" accept="image/*" style="display:none" onchange="handleUploadFotoSoal(this)">
                        <span class="field-hint">Otomatis dikompresi agar ringan saat dibuka siswa.</span>
                    </div>

                    ${d.foto ? `
                        <div class="foto-preview-wrap">
                            <img src="${d.foto}" alt="Pratinjau foto soal" class="foto-thumb">
                            <button type="button" class="btn-sm btn-soft-danger" onclick="hapusFotoDraftSoal()">Hapus Foto</button>
                        </div>
                    ` : ''}
                </div>

                <!-- Area Fitur Spesifik Menyesuaikan Jenis Soal -->
                <div class="dynamic-type-panel">
                    ${buatFormKhususTipeSoal(d)}
                </div>

                <div class="builder-form-footer">
                    ${s.editingSoalIndex !== null
                        ? `<button type="button" class="btn btn-secondary" onclick="batalEditButir()">Batal</button>`
                        : ''}
                    <button type="submit" class="btn btn-primary">
                        ${s.editingSoalIndex !== null ? '✓ Simpan Perubahan Butir Soal' : '+ Masukkan Butir Soal ke Daftar'}
                    </button>
                </div>
            </form>
        </section>

        <!-- BAGIAN 3: DAFTAR BUTIR SOAL YANG TELAH DISUSUN -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>3. Daftar Soal dalam Paket Ini (${s.soal.length} Butir)</h2>
                    <p>Total bobot seluruh soal: <strong>${totalBobot} poin</strong>. Anda dapat mengedit, mengatur urutan, atau menghapus butir soal.</p>
                </div>
            </div>

            ${s.soal.length === 0
                ? `<div class="table-empty-box">Belum ada butir soal ditambahkan. Susun soal pada formulir di atas lalu klik <strong>Masukkan Butir Soal ke Daftar</strong>.</div>`
                : `<div class="soal-list-stack">
                    ${s.soal.map((item, idx) => buatKartuRingkasButirSoal(item, idx, s.soal.length)).join('')}
                   </div>`}

            <!-- Bar Aksi Simpan Paket & Test Asesmen -->
            <div class="paket-save-bar">
                <div class="paket-save-note">
                    Pastikan <strong>Judul Materi</strong>, <strong>Tujuan Pembelajaran</strong>, dan minimal 1 butir soal telah diisi.
                </div>
                <div class="action-group">
                    <button type="button" class="btn btn-secondary" onclick="simpanPaketAsesmen(false)">
                        💾 Simpan ke Rekap Soal
                    </button>
                    <button type="button" class="btn btn-primary" onclick="simpanPaketAsesmen(true)">
                        🚀 Simpan & Test Asesmen Sekarang
                    </button>
                </div>
            </div>
        </section>
    `;

    renderGuruLayout({
        title: s.isEditMode ? 'Edit Paket Soal Asesmen' : `Buat Soal ${isFormatif ? 'Formatif' : 'Sumatif'}`,
        subtitle: `Mata Pelajaran: ${s.mapel || 'Belum dipilih'} — Susun soal interaktif dan simpan ke Rekap Soal Asesmen.`,
        backUrl,
        backLabel,
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Asesmen', url: '/guru/asesmen' },
            { label: s.isEditMode ? 'Edit Soal' : 'Buat Soal' }
        ],
        content
    });
}

function getLabelPertanyaanByTipe(tipe) {
    switch (tipe) {
        case 'pg':        return 'Pertanyaan Pilihan Ganda *';
        case 'uraian':    return 'Pertanyaan Uraian *';
        case 'matching':  return 'Instruksi / Pertanyaan Matching *';
        case 'dragdrop':  return 'Instruksi / Pertanyaan Drag & Drop *';
        case 'fillblank': return 'Kalimat Soal Fill in the Blank (Gunakan [[jawaban]]) *';
        default:          return 'Pertanyaan *';
    }
}

function getPlaceholderByTipe(tipe) {
    switch (tipe) {
        case 'pg':        return 'Tulis pertanyaan pilihan ganda dengan jelas...';
        case 'uraian':    return 'Tulis pertanyaan uraian yang meminta penjelasan siswa...';
        case 'matching':  return 'Contoh: Pasangkan nama sumber energi di sebelah kiri dengan contohnya di sebelah kanan!';
        case 'dragdrop':  return 'Contoh: Seret kartu jawaban yang tepat ke masing-masing pernyataan di bawah ini!';
        case 'fillblank': return 'Contoh: Proses tumbuhan membuat makanan sendiri dengan bantuan cahaya matahari disebut [[fotosintesis]].';
        default:          return 'Tulis pertanyaan...';
    }
}

// Merender form dinamis sesuai 5 jenis soal
function buatFormKhususTipeSoal(d) {
    if (d.tipe === 'pg') {
        return `
            <div class="dynamic-head">
                <h3>Opsi Jawaban Pilihan Ganda</h3>
                <p>Isi keempat pilihan jawaban, lalu centang bulatan di sebelah kiri untuk menandai <strong>Kunci Jawaban</strong> yang benar.</p>
            </div>
            <div class="pg-options-grid">
                ${['A', 'B', 'C', 'D'].map(huruf => `
                    <div class="pg-option-row ${d.kunciPG === huruf ? 'is-key' : ''}">
                        <label class="pg-radio-wrap" title="Tandai sebagai kunci jawaban">
                            <input type="radio" name="pg-kunci" value="${huruf}"
                                ${d.kunciPG === huruf ? 'checked' : ''}
                                onchange="pilihKunciPGRadio('${huruf}')">
                            <span class="pg-letter">${huruf}</span>
                        </label>
                        <input type="text" id="pg-opsi-${huruf}" class="form-control"
                            placeholder="Tulis pilihan jawaban ${huruf}..."
                            value="${escapeHtml(d.opsi[huruf] || '')}" required>
                    </div>
                `).join('')}
            </div>
        `;
    }

    if (d.tipe === 'uraian') {
        return `
            <div class="dynamic-head">
                <h3>Pedoman Koreksi Manual Soal Uraian</h3>
                <p>Soal uraian akan dikoreksi secara manual oleh guru dengan tombol skor bertingkat (100%, 75%, 50%, 25%, 0%).</p>
            </div>
            <div class="form-group">
                <label for="uraian-pedoman">Pedoman / Kunci Jawaban Referensi Guru *</label>
                <textarea id="uraian-pedoman" class="form-control" rows="3"
                    placeholder="Tulis jawaban ideal sebagai acuan guru saat mengoreksi..." required>${escapeHtml(d.pedomanJawaban || '')}</textarea>
            </div>
            <div class="form-group" style="margin-bottom: 0;">
                <label for="uraian-katakunci">Kata Kunci Penyorot (Opsional, pisahkan dengan koma)</label>
                <input type="text" id="uraian-katakunci" class="form-control"
                    placeholder="Contoh: matahari, panas, fotosintesis"
                    value="${escapeHtml(d.kataKunci || '')}">
                <span class="field-hint">Saat guru mengoreksi manual, kata kunci yang ditulis siswa akan otomatis diberi stabilo hijau agar lebih cepat dibaca.</span>
            </div>
        `;
    }

    if (d.tipe === 'matching') {
        return `
            <div class="dynamic-head dynamic-head-flex">
                <div>
                    <h3>Pasangan Matching (Klik Soal ↔ Klik Jawaban)</h3>
                    <p>Isi pasangan yang benar sejajar kiri dan kanan. Saat dikerjakan siswa, kolom kanan akan diacak otomatis dan siswa menarik garis dengan mengklik keduanya.</p>
                </div>
                <button type="button" class="btn-sm btn-soft-primary" onclick="tambahBarisMatching()">+ Tambah Pasangan</button>
            </div>
            <div class="pair-rows-stack">
                ${d.pasangan.map((p, idx) => `
                    <div class="pair-row-item">
                        <span class="pair-num">${idx + 1}</span>
                        <input type="text" id="match-kiri-${idx}" class="form-control"
                            placeholder="Soal / Item Kiri ${idx + 1}"
                            value="${escapeHtml(p.kiri)}" required>
                        <span class="pair-connector">↔</span>
                        <input type="text" id="match-kanan-${idx}" class="form-control"
                            placeholder="Pasangan Jawaban Kanan ${idx + 1}"
                            value="${escapeHtml(p.kanan)}" required>
                        <button type="button" class="btn-sm btn-soft-danger" onclick="hapusBarisMatching(${idx})"
                            ${d.pasangan.length <= 2 ? 'disabled title="Minimal 2 pasangan"' : ''}>✕</button>
                    </div>
                `).join('')}
            </div>
        `;
    }

    if (d.tipe === 'dragdrop') {
        return `
            <div class="dynamic-head dynamic-head-flex">
                <div>
                    <h3>Target Pernyataan & Kartu Jawaban Drag and Drop</h3>
                    <p>Tulis pernyataan di kiri dan kartu jawaban yang benar di kanan. Semua kartu jawaban akan diacak untuk diseret siswa ke kotak targetnya.</p>
                </div>
                <button type="button" class="btn-sm btn-soft-primary" onclick="tambahBarisDragDrop()">+ Tambah Target</button>
            </div>
            <div class="pair-rows-stack">
                ${d.dropItems.map((it, idx) => `
                    <div class="pair-row-item">
                        <span class="pair-num">${idx + 1}</span>
                        <input type="text" id="dd-soal-${idx}" class="form-control"
                            placeholder="Pernyataan / Kotak Target ${idx + 1}"
                            value="${escapeHtml(it.soal)}" required>
                        <span class="pair-connector">←</span>
                        <input type="text" id="dd-jawaban-${idx}" class="form-control"
                            placeholder="Kartu Jawaban Benar ${idx + 1}"
                            value="${escapeHtml(it.jawaban)}" required>
                        <button type="button" class="btn-sm btn-soft-danger" onclick="hapusBarisDragDrop(${idx})"
                            ${d.dropItems.length <= 2 ? 'disabled title="Minimal 2 target"' : ''}>✕</button>
                    </div>
                `).join('')}
            </div>
            <div class="form-group" style="margin-top: 14px; margin-bottom: 0;">
                <label for="dd-pengecoh">Kartu Jawaban Pengecoh (Opsional, pisahkan dengan koma)</label>
                <input type="text" id="dd-pengecoh" class="form-control"
                    placeholder="Contoh: Energi Nuklir, Energi Kimia"
                    value="${escapeHtml(d.pengecoh || '')}">
                <span class="field-hint">Tambahkan jawaban pengecoh jika ingin meningkatkan ketelitian siswa.</span>
            </div>
        `;
    }

    if (d.tipe === 'fillblank') {
        return `
            <div class="dynamic-head" style="margin-bottom: 0;">
                <h3>Koreksi Otomatis Fill in the Blank</h3>
                <p>Sistem akan mencocokkan isian siswa tanpa membedakan huruf besar/kecil (<em>case-insensitive</em>) dan spasi berlebih. Pastikan minimal ada satu tanda <code>[[jawaban]]</code> pada kalimat soal di atas.</p>
            </div>
        `;
    }

    return '';
}

// Pratinjau langsung Fill in the Blank
function buatPreviewFillBlankHTML(teks) {
    if (!teks || !teks.trim()) {
        return `<span class="preview-empty-hint">Pratinjau kotak isian akan muncul di sini saat Anda mengetik kalimat dengan tanda [[jawaban]]...</span>`;
    }
    const regex = /\[\[([^\]]+)\]\]/g;
    let jumlah = 0;
    const escaped = escapeHtml(teks).replace(regex, (_, isi) => {
        jumlah++;
        return `<span class="blank-chip-preview">[ Isian ${jumlah}: ${isi} ]</span>`;
    });

    if (jumlah === 0) {
        return `<span class="preview-warn-hint">Belum ada tanda [[jawaban]]. Klik tombol <strong>+ Sisipkan Isian Kosong</strong> di atas.</span>`;
    }
    return `<strong>Pratinjau (${jumlah} kotak isian):</strong> ${escaped}`;
}

function updatePreviewFillBlank() {
    const elTeks = document.getElementById('soal-teks');
    const elPrev = document.getElementById('fillblank-live-preview');
    if (elTeks && elPrev) {
        elPrev.innerHTML = buatPreviewFillBlankHTML(elTeks.value);
    }
}

function sisipkanBlankFill() {
    const el = document.getElementById('soal-teks');
    if (!el) return;
    const start = el.selectionStart || el.value.length;
    const end = el.selectionEnd || el.value.length;
    const terpilih = el.value.substring(start, end) || 'jawaban';
    const sisipan = `[[${terpilih}]]`;

    el.value = el.value.substring(0, start) + sisipan + el.value.substring(end);
    el.focus();
    el.setSelectionRange(start + 2, start + 2 + terpilih.length);
    updatePreviewFillBlank();
}

function pilihTipeSoalBuilder(tipeBaru) {
    sinkronInputHeaderPaket();
    sinkronInputDraftSoal();
    builderState.draft.tipe = tipeBaru;
    if (builderState.editingSoalIndex === null) {
        builderState.draft.bobot = tipeBaru === 'pg' ? 10 : 20;
    }
    renderBuilderUI();
}

function pilihKunciPGRadio(huruf) {
    builderState.draft.kunciPG = huruf;
    document.querySelectorAll('.pg-option-row').forEach(row => row.classList.remove('is-key'));
    const checkedInput = document.querySelector(`input[name="pg-kunci"][value="${huruf}"]`);
    if (checkedInput) checkedInput.closest('.pg-option-row')?.classList.add('is-key');
}

function tambahBarisMatching() {
    sinkronInputHeaderPaket();
    sinkronInputDraftSoal();
    builderState.draft.pasangan.push({ kiri: '', kanan: '' });
    renderBuilderUI();
}

function hapusBarisMatching(idx) {
    if (builderState.draft.pasangan.length <= 2) return;
    sinkronInputHeaderPaket();
    sinkronInputDraftSoal();
    builderState.draft.pasangan.splice(idx, 1);
    renderBuilderUI();
}

function tambahBarisDragDrop() {
    sinkronInputHeaderPaket();
    sinkronInputDraftSoal();
    builderState.draft.dropItems.push({ soal: '', jawaban: '' });
    renderBuilderUI();
}

function hapusBarisDragDrop(idx) {
    if (builderState.draft.dropItems.length <= 2) return;
    sinkronInputHeaderPaket();
    sinkronInputDraftSoal();
    builderState.draft.dropItems.splice(idx, 1);
    renderBuilderUI();
}

// Upload Foto Soal dengan Kompresi Otomatis dari Tahap 6
async function handleUploadFotoSoal(input) {
    const file = input.files && input.files[0];
    if (!file) return;

    sinkronInputHeaderPaket();
    sinkronInputDraftSoal();

    try {
        const compressed = await compressImageToDataURL(file, 840, 0.72);
        builderState.draft.foto = compressed;
        showToast('Foto soal berhasil ditambahkan dan dikompresi.', 'success');
        renderBuilderUI();
    } catch (err) {
        showToast(err.message || 'Gagal memproses foto.', 'error');
    }
}

function hapusFotoDraftSoal() {
    sinkronInputHeaderPaket();
    sinkronInputDraftSoal();
    builderState.draft.foto = null;
    renderBuilderUI();
}

// Simpan 1 Butir Soal ke Daftar Paket
function simpanButirSoal(event) {
    event.preventDefault();
    sinkronInputHeaderPaket();
    sinkronInputDraftSoal();

    const d = builderState.draft;
    const teks = (d.pertanyaan || '').trim();
    if (!teks) {
        showToast('Pertanyaan soal tidak boleh kosong.', 'warning');
        return;
    }

    const butirBaru = {
        id: builderState.editingSoalIndex !== null
            ? builderState.soal[builderState.editingSoalIndex].id
            : 'q_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        tipe: d.tipe,
        pertanyaan: teks,
        bobot: Math.max(1, Number(d.bobot) || 10),
        foto: d.foto || null
    };

    if (d.tipe === 'pg') {
        butirBaru.opsi = {
            A: (d.opsi.A || '').trim(),
            B: (d.opsi.B || '').trim(),
            C: (d.opsi.C || '').trim(),
            D: (d.opsi.D || '').trim()
        };
        butirBaru.kunciPG = d.kunciPG || 'A';
    } else if (d.tipe === 'uraian') {
        butirBaru.pedomanJawaban = (d.pedomanJawaban || '').trim();
        butirBaru.kataKunci = (d.kataKunci || '')
            .split(',')
            .map(k => k.trim())
            .filter(Boolean);
    } else if (d.tipe === 'matching') {
        const pasanganValid = d.pasangan
            .map(p => ({ kiri: p.kiri.trim(), kanan: p.kanan.trim() }))
            .filter(p => p.kiri && p.kanan);
        if (pasanganValid.length < 2) {
            showToast('Minimal harus ada 2 pasangan Matching yang terisi lengkap.', 'warning');
            return;
        }
        butirBaru.pasangan = pasanganValid;
    } else if (d.tipe === 'dragdrop') {
        const itemsValid = d.dropItems
            .map(it => ({ soal: it.soal.trim(), jawaban: it.jawaban.trim() }))
            .filter(it => it.soal && it.jawaban);
        if (itemsValid.length < 2) {
            showToast('Minimal harus ada 2 target Drag & Drop yang terisi lengkap.', 'warning');
            return;
        }
        butirBaru.dropItems = itemsValid;
        butirBaru.pengecoh = (d.pengecoh || '')
            .split(',')
            .map(x => x.trim())
            .filter(Boolean);
    } else if (d.tipe === 'fillblank') {
        const matches = [...teks.matchAll(/\[\[([^\]]+)\]\]/g)];
        if (matches.length === 0) {
            showToast('Kalimat Fill in the Blank harus mengandung minimal satu tanda [[jawaban]].', 'warning');
            return;
        }
        butirBaru.kunciBlanks = matches.map(m =>
            m[1].split('|').map(v => v.trim()).filter(Boolean)
        );
    }

    const tipeSebelumnya = d.tipe;

    if (builderState.editingSoalIndex !== null) {
        builderState.soal[builderState.editingSoalIndex] = butirBaru;
        showToast(`Butir soal nomor ${builderState.editingSoalIndex + 1} berhasil diperbarui.`, 'success');
        builderState.editingSoalIndex = null;
    } else {
        builderState.soal.push(butirBaru);
        showToast(`Butir soal (${LABEL_BENTUK_SOAL[butirBaru.tipe]}) ditambahkan.`, 'success');
    }

    builderState.draft = buatDraftSoalKosong(tipeSebelumnya);
    renderBuilderUI();
}

function editButirSoal(idx) {
    sinkronInputHeaderPaket();
    const item = builderState.soal[idx];
    if (!item) return;

    const draft = buatDraftSoalKosong(item.tipe);
    draft.pertanyaan = item.pertanyaan || '';
    draft.bobot = item.bobot || 10;
    draft.foto = item.foto || null;

    if (item.tipe === 'pg') {
        draft.opsi = { ...item.opsi };
        draft.kunciPG = item.kunciPG || 'A';
    } else if (item.tipe === 'uraian') {
        draft.pedomanJawaban = item.pedomanJawaban || '';
        draft.kataKunci = Array.isArray(item.kataKunci) ? item.kataKunci.join(', ') : '';
    } else if (item.tipe === 'matching') {
        draft.pasangan = item.pasangan.map(p => ({ ...p }));
    } else if (item.tipe === 'dragdrop') {
        draft.dropItems = item.dropItems.map(it => ({ ...it }));
        draft.pengecoh = Array.isArray(item.pengecoh) ? item.pengecoh.join(', ') : '';
    }

    builderState.editingSoalIndex = idx;
    builderState.draft = draft;
    renderBuilderUI();

    const editor = document.getElementById('builder-editor-section');
    if (editor) editor.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function batalEditButir() {
    sinkronInputHeaderPaket();
    builderState.editingSoalIndex = null;
    builderState.draft = buatDraftSoalKosong('pg');
    renderBuilderUI();
}

function hapusButirSoal(idx) {
    if (!confirm(`Hapus butir soal nomor ${idx + 1}?`)) return;
    sinkronInputHeaderPaket();
    builderState.soal.splice(idx, 1);
    if (builderState.editingSoalIndex === idx) {
        builderState.editingSoalIndex = null;
        builderState.draft = buatDraftSoalKosong('pg');
    } else if (builderState.editingSoalIndex !== null && builderState.editingSoalIndex > idx) {
        builderState.editingSoalIndex -= 1;
    }
    showToast('Butir soal dihapus.', 'info');
    renderBuilderUI();
}

function geserButirSoal(idx, arah) {
    const targetIdx = idx + arah;
    if (targetIdx < 0 || targetIdx >= builderState.soal.length) return;
    sinkronInputHeaderPaket();
    const temp = builderState.soal[idx];
    builderState.soal[idx] = builderState.soal[targetIdx];
    builderState.soal[targetIdx] = temp;
    renderBuilderUI();
}

// Kartu Ringkas Daftar Soal di Bagian 3
function buatKartuRingkasButirSoal(item, idx, total) {
    let ringkasanKunci = '';

    if (item.tipe === 'pg') {
        ringkasanKunci = `Kunci: <strong>${item.kunciPG}. ${escapeHtml(item.opsi[item.kunciPG] || '')}</strong>`;
    } else if (item.tipe === 'uraian') {
        const kw = (item.kataKunci || []).length > 0 ? ` • Kata kunci: ${escapeHtml(item.kataKunci.join(', '))}` : '';
        ringkasanKunci = `Pedoman: <em>${escapeHtml(item.pedomanJawaban || '-')}</em>${kw}`;
    } else if (item.tipe === 'matching') {
        ringkasanKunci = `${item.pasangan.length} pasangan garis (${item.pasangan.map(p => `${escapeHtml(p.kiri)} ↔ ${escapeHtml(p.kanan)}`).join(' | ')})`;
    } else if (item.tipe === 'dragdrop') {
        const pen = (item.pengecoh || []).length > 0 ? ` + ${item.pengecoh.length} pengecoh` : '';
        ringkasanKunci = `${item.dropItems.length} target seret${pen}`;
    } else if (item.tipe === 'fillblank') {
        ringkasanKunci = `${(item.kunciBlanks || []).length} kotak isian (${(item.kunciBlanks || []).map(arr => escapeHtml(arr[0])).join(', ')})`;
    }

    return `
        <article class="soal-summary-card">
            <div class="soal-summary-top">
                <div class="soal-summary-badges">
                    <span class="menu-number">No. ${idx + 1}</span>
                    <span class="bentuk-chip">${LABEL_BENTUK_SOAL[item.tipe] || item.tipe}</span>
                    <span class="bobot-pill">${item.bobot} poin</span>
                    ${item.foto ? `<span class="foto-chip">📷 Ada Foto</span>` : ''}
                </div>
                <div class="action-group">
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="geserButirSoal(${idx}, -1)" ${idx === 0 ? 'disabled' : ''} title="Pindah ke atas">↑</button>
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="geserButirSoal(${idx}, 1)" ${idx === total - 1 ? 'disabled' : ''} title="Pindah ke bawah">↓</button>
                    <button type="button" class="btn-sm btn-soft-primary" onclick="editButirSoal(${idx})">Edit</button>
                    <button type="button" class="btn-sm btn-soft-danger" onclick="hapusButirSoal(${idx})">Hapus</button>
                </div>
            </div>

            <div class="soal-summary-body">
                ${item.foto ? `<img src="${item.foto}" alt="Foto soal ${idx + 1}" class="soal-mini-img">` : ''}
                <div>
                    <div class="soal-summary-text">${escapeHtml(item.pertanyaan)}</div>
                    <div class="soal-summary-key">${ringkasanKunci}</div>
                </div>
            </div>
        </article>
    `;
}

// Simpan Keseluruhan Paket ke LocalStorage (Menuju Rekap Soal atau Langsung Test Asesmen)
function simpanPaketAsesmen(langsungMulai = false) {
    sinkronInputHeaderPaket();

    const s = builderState;
    if (!s.mapel) {
        showToast('Mata pelajaran wajib dipilih.', 'warning');
        return;
    }
    if (!s.judulMateri.trim()) {
        showToast('Judul Materi / Nama Asesmen wajib diisi.', 'warning');
        document.getElementById('paket-judul')?.focus();
        return;
    }
    if (!s.tujuanPembelajaran.trim()) {
        showToast('Tujuan Pembelajaran (TP) wajib diisi.', 'warning');
        document.getElementById('paket-tp')?.focus();
        return;
    }
    if (s.soal.length === 0) {
        showToast('Tambahkan minimal 1 butir soal terlebih dahulu.', 'warning');
        return;
    }

    const semuaPaket = EduDB.get('asesmen_paket', []);
    const now = new Date().toISOString();

    const paketFinal = {
        id: s.id,
        jenis: s.jenis,
        subJenis: s.jenis === 'sumatif' ? s.subJenis : 'Formatif',
        semester: s.semester || '1',
        tokenSAS: s.tokenSAS || '',
        mapel: s.mapel,
        judulMateri: s.judulMateri.trim(),
        tujuanPembelajaran: s.tujuanPembelajaran.trim(),
        durasiMenit: s.durasiMenit || 30,
        status: s.status || 'draft',
        soal: s.soal,
        createdAt: s.createdAt || now,
        updatedAt: now
    };

    const existingIdx = semuaPaket.findIndex(p => p.id === s.id);
    if (existingIdx !== -1) {
        paketFinal.startedAt = semuaPaket[existingIdx].startedAt || null;
        paketFinal.endedAt = semuaPaket[existingIdx].endedAt || null;
        semuaPaket[existingIdx] = paketFinal;
    } else {
        semuaPaket.push(paketFinal);
    }

    try {
        EduDB.set('asesmen_paket', semuaPaket);
    } catch (e) {
        showToast('Penyimpanan browser penuh. Kurangi ukuran atau jumlah foto soal.', 'error');
        return;
    }

    if (langsungMulai) {
        mulaiTestAsesmen(paketFinal.id);
    } else {
        showToast(`Paket soal "${paketFinal.judulMateri}" tersimpan!`, 'success');
        if (paketFinal.subJenis === 'SAS') {
            navigateTo(`/guru/asesmen/sas?semester=${paketFinal.semester || '1'}`);
        } else {
            navigateTo(`/guru/asesmen/rekap?jenis=${paketFinal.jenis}`);
        }
    }
}

// =========================================================
// 2. HALAMAN PRATINJAU SOAL (#/guru/asesmen/preview?id=...)
// =========================================================
function renderPreviewAsesmenPage(params = {}) {
    const semuaPaket = EduDB.get('asesmen_paket', []);
    const paket = semuaPaket.find(p => p.id === params.id);

    if (!paket) {
        showToast('Paket soal tidak ditemukan.', 'error');
        navigateTo('/guru/asesmen/rekap');
        return;
    }

    const totalBobot = hitungTotalBobotPaket(paket.soal || []);

    const soalPreviewHTML = (paket.soal || []).map((q, idx) => {
        let isiKhusus = '';

        if (q.tipe === 'pg') {
            isiKhusus = `
                <div class="preview-pg-list">
                    ${['A', 'B', 'C', 'D'].map(h => `
                        <div class="preview-pg-item ${q.kunciPG === h ? 'is-correct-key' : ''}">
                            <span class="pg-letter">${h}</span>
                            <span>${escapeHtml(q.opsi[h] || '')}</span>
                            ${q.kunciPG === h ? `<span class="key-tag">✓ Kunci</span>` : ''}
                        </div>
                    `).join('')}
                </div>
            `;
        } else if (q.tipe === 'uraian') {
            isiKhusus = `
                <div class="preview-uraian-box">
                    <div class="preview-uraian-field">Area ketikan jawaban siswa...</div>
                    <div class="preview-rubric">
                        <strong>Pedoman Guru:</strong> ${escapeHtml(q.pedomanJawaban || '-')}
                        ${(q.kataKunci || []).length > 0 ? `<br><strong>Kata Kunci Sorotan:</strong> ${q.kataKunci.map(k => `<span class="kw-chip">${escapeHtml(k)}</span>`).join(' ')}` : ''}
                    </div>
                </div>
            `;
        } else if (q.tipe === 'matching') {
            isiKhusus = `
                <div class="preview-pair-table">
                    ${q.pasangan.map((p, i) => `
                        <div class="preview-pair-row">
                            <div class="preview-node">${i + 1}. ${escapeHtml(p.kiri)}</div>
                            <span class="pair-connector">———↔———</span>
                            <div class="preview-node node-right">${escapeHtml(p.kanan)}</div>
                        </div>
                    `).join('')}
                </div>
            `;
        } else if (q.tipe === 'dragdrop') {
            const semuaKartu = [...q.dropItems.map(i => i.jawaban), ...(q.pengecoh || [])];
            isiKhusus = `
                <div class="preview-dd-bank">
                    <strong>Bank Kartu Jawaban:</strong>
                    <div class="bentuk-tags" style="margin-top: 6px;">
                        ${semuaKartu.map(k => `<span class="dd-chip-sample">${escapeHtml(k)}</span>`).join('')}
                    </div>
                </div>
                <div class="preview-pair-table" style="margin-top: 10px;">
                    ${q.dropItems.map((it, i) => `
                        <div class="preview-pair-row">
                            <div class="preview-node">${i + 1}. ${escapeHtml(it.soal)}</div>
                            <span class="pair-connector">→</span>
                            <div class="preview-node node-right">[ ${escapeHtml(it.jawaban)} ]</div>
                        </div>
                    `).join('')}
                </div>
            `;
        } else if (q.tipe === 'fillblank') {
            const teksHTML = escapeHtml(q.pertanyaan).replace(/\[\[([^\]]+)\]\]/g, (_, isi) =>
                `<span class="blank-chip-preview">${isi}</span>`
            );
            isiKhusus = `<div class="preview-fill-sentence">${teksHTML}</div>`;
        }

        return `
            <article class="panel-card preview-soal-card">
                <div class="soal-summary-top" style="margin-bottom: 12px;">
                    <div class="soal-summary-badges">
                        <span class="menu-number">Soal ${idx + 1}</span>
                        <span class="bentuk-chip">${LABEL_BENTUK_SOAL[q.tipe] || q.tipe}</span>
                        <span class="bobot-pill">${q.bobot} poin</span>
                    </div>
                </div>

                ${q.foto ? `<img src="${q.foto}" alt="Gambar soal ${idx + 1}" class="preview-soal-img">` : ''}
                ${q.tipe !== 'fillblank' ? `<div class="preview-soal-question">${escapeHtml(q.pertanyaan)}</div>` : ''}
                ${isiKhusus}
            </article>
        `;
    }).join('');

    const content = `
        <section class="panel-card asesmen-shortcut-bar">
            <div class="shortcut-info">
                <span class="shortcut-tag">${paket.jenis === 'formatif' ? 'FORMATIF' : (paket.subJenis === 'SAS' ? 'SUMATIF AKHIR SEMESTER' : 'SUMATIF')} • ${escapeHtml(paket.mapel)}</span>
                <h2>${escapeHtml(paket.judulMateri)}</h2>
                <p><strong>Tujuan Pembelajaran:</strong> ${escapeHtml(paket.tujuanPembelajaran)}</p>
                <p style="margin-top: 6px; font-size: 0.84rem;">
                    Jumlah Soal: <strong>${paket.soal.length} Butir</strong> • Total Bobot: <strong>${totalBobot} Poin</strong> • Durasi: <strong>${paket.durasiMenit || 30} Menit</strong>
                </p>
            </div>
            <div class="action-group">
                <button type="button" class="btn btn-secondary" onclick="navigateTo('/guru/asesmen/buat?id=${paket.id}')">
                    Edit Soal
                </button>
                ${paket.status === 'aktif'
                    ? `<button type="button" class="btn btn-primary" onclick="navigateTo('/guru/asesmen/pantau?id=${paket.id}')">Buka Pemantauan →</button>`
                    : `<button type="button" class="btn btn-primary" onclick="mulaiTestAsesmen('${paket.id}')">🚀 Mulai / Test Asesmen</button>`}
            </div>
        </section>

        ${soalPreviewHTML}
    `;

    renderGuruLayout({
        title: 'Pratinjau Paket Asesmen',
        subtitle: 'Periksa tampilan pertanyaan, gambar, dan kunci jawaban sebelum asesmen diujikan ke siswa.',
        backUrl: '/guru/asesmen/rekap',
        backLabel: 'Kembali ke Rekap Soal',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Asesmen', url: '/guru/asesmen' },
            { label: 'Rekap Soal', url: '/guru/asesmen/rekap' },
            { label: 'Pratinjau' }
        ],
        content
    });
}