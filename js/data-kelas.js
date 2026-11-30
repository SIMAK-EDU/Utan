/* =========================================================
   TAHAP 3: MODUL DATA KELAS (SISWA, JADWAL & EKSTRAKURIKULER)
   ========================================================= */

// Fungsi keamanan teks agar input tidak merusak struktur HTML
function escapeHtml(text) {
    if (text === null || text === undefined) return '';
    return String(text)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

// =========================================================
// 1.1 HALAMAN DATA SISWA (#/guru/data-kelas/siswa)
// =========================================================
function renderDataSiswaPage() {
    const daftarSiswa = EduDB.get('siswa', []);
    const totalPunyaAkun = daftarSiswa.filter(s => s.account).length;

    const rowsHTML = daftarSiswa.length === 0
        ? `
            <tr>
                <td colspan="6" class="table-empty">
                    Belum ada data siswa. Tambahkan siswa melalui formulir di atas.
                </td>
            </tr>
        `
        : daftarSiswa.map((siswa, index) => {
            const akunHTML = siswa.account
                ? `
                    <div class="account-pill">
                        <span><strong>User:</strong> <code>${escapeHtml(siswa.account.username)}</code></span>
                        <span><strong>Pass:</strong> <code>${escapeHtml(siswa.account.password)}</code></span>
                    </div>
                `
                : `<span class="status-pill status-neutral">Belum dibuat</span>`;

            const btnAkunLabel = siswa.account ? 'Generate Ulang' : 'Generate Akun';

            return `
                <tr>
                    <td class="col-center">${index + 1}</td>
                    <td><strong>${escapeHtml(siswa.nisn || '-')}</strong></td>
                    <td>${escapeHtml(siswa.nama)}</td>
                    <td class="col-center">
                        <span class="gender-tag ${siswa.jk === 'L' ? 'gender-l' : 'gender-p'}">
                            ${siswa.jk === 'L' ? 'Laki-laki' : 'Perempuan'}
                        </span>
                    </td>
                    <td>${akunHTML}</td>
                    <td>
                        <div class="action-group">
                            <button type="button" class="btn-sm btn-soft-primary" onclick="generateAkunSiswa('${siswa.id}')">
                                ${btnAkunLabel}
                            </button>
                            <button type="button" class="btn-sm btn-soft-danger" onclick="hapusSiswa('${siswa.id}')">
                                Hapus
                            </button>
                        </div>
                    </td>
                </tr>
            `;
        }).join('');

    const content = `
        <!-- Form Tambah Siswa -->
        <section class="panel-card">
            <div class="panel-header">
                <div>
                    <h2>Tambah Siswa Baru</h2>
                    <p>Masukkan identitas siswa untuk ditambahkan ke daftar kelas.</p>
                </div>
            </div>

            <form id="form-tambah-siswa" class="form-grid-4" onsubmit="tambahSiswa(event)">
                <div class="form-group">
                    <label for="siswa-nisn">NIS / NISN</label>
                    <input type="text" id="siswa-nisn" class="form-control" placeholder="Contoh: 0123456789" required>
                </div>

                <div class="form-group span-2">
                    <label for="siswa-nama">Nama Lengkap Siswa</label>
                    <input type="text" id="siswa-nama" class="form-control" placeholder="Contoh: Ahmad Pratama" required>
                </div>

                <div class="form-group">
                    <label for="siswa-jk">Jenis Kelamin</label>
                    <select id="siswa-jk" class="form-control" required>
                        <option value="L">Laki-laki</option>
                        <option value="P">Perempuan</option>
                    </select>
                </div>

                <div class="form-actions-full">
                    <button type="submit" class="btn btn-primary">+ Tambah Siswa</button>
                </div>
            </form>
        </section>

        <!-- Tabel Daftar Siswa & Akun -->
        <section class="panel-card">
            <div class="panel-header panel-header-flex">
                <div>
                    <h2>Daftar Siswa Kelas (${daftarSiswa.length} Siswa)</h2>
                    <p>Akun aktif: <strong>${totalPunyaAkun}</strong> dari <strong>${daftarSiswa.length}</strong> siswa. Akun dapat langsung digunakan di Login Siswa.</p>
                </div>
                ${daftarSiswa.length > 0 ? `
                    <button type="button" class="btn btn-secondary" onclick="generateSemuaAkunSiswa()">
                        Generate Semua Akun Kosong
                    </button>
                ` : ''}
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 56px;" class="col-center">No</th>
                            <th style="width: 150px;">NIS / NISN</th>
                            <th>Nama Lengkap</th>
                            <th style="width: 130px;" class="col-center">Jenis Kelamin</th>
                            <th style="width: 240px;">Akun Login Siswa</th>
                            <th style="width: 210px;">Aksi</th>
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
        title: '1.1 Data Siswa',
        subtitle: 'Kelola daftar siswa di kelas Anda serta buat akun login siswa secara otomatis.',
        backUrl: '/guru/data-kelas',
        backLabel: 'Kembali ke Data Kelas',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Data Kelas', url: '/guru/data-kelas' },
            { label: 'Data Siswa' }
        ],
        content
    });
}

function tambahSiswa(event) {
    event.preventDefault();
    const nisn = document.getElementById('siswa-nisn').value.trim();
    const nama = document.getElementById('siswa-nama').value.trim();
    const jk = document.getElementById('siswa-jk').value;

    if (!nama || !nisn) return;

    const daftarSiswa = EduDB.get('siswa', []);
    const duplikat = daftarSiswa.some(s => s.nisn.toLowerCase() === nisn.toLowerCase());
    if (duplikat) {
        showToast('NIS/NISN tersebut sudah terdaftar di kelas ini.', 'warning');
        return;
    }

    daftarSiswa.push({
        id: 'sw_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        nisn,
        nama,
        jk,
        account: null
    });

    EduDB.set('siswa', daftarSiswa);
    showToast(`Siswa "${nama}" berhasil ditambahkan.`, 'success');
    renderDataSiswaPage();
}

function buatKredensialSiswa(siswa, semuaSiswa) {
    // Ambil kata pertama dari nama (hanya huruf) + 3 angka unik
    const kataPertama = siswa.nama
        .toLowerCase()
        .replace(/[^a-z\s]/g, '')
        .trim()
        .split(/\s+/)[0] || 'siswa';

    const awalan = kataPertama.slice(0, 8);
    let username = '';
    let percobaan = 0;

    do {
        const angka = Math.floor(100 + Math.random() * 900);
        username = `${awalan}${angka}`;
        percobaan++;
    } while (
        semuaSiswa.some(s => s.id !== siswa.id && s.account && s.account.username === username) &&
        percobaan < 20
    );

    const password = String(Math.floor(100000 + Math.random() * 900000));
    return { username, password };
}

function generateAkunSiswa(id) {
    const daftarSiswa = EduDB.get('siswa', []);
    const idx = daftarSiswa.findIndex(s => s.id === id);
    if (idx === -1) return;

    daftarSiswa[idx].account = buatKredensialSiswa(daftarSiswa[idx], daftarSiswa);
    EduDB.set('siswa', daftarSiswa);

    showToast(`Akun untuk ${daftarSiswa[idx].nama} berhasil dibuat.`, 'success');
    renderDataSiswaPage();
}

function generateSemuaAkunSiswa() {
    const daftarSiswa = EduDB.get('siswa', []);
    let dibuat = 0;

    daftarSiswa.forEach((siswa, idx) => {
        if (!siswa.account) {
            daftarSiswa[idx].account = buatKredensialSiswa(siswa, daftarSiswa);
            dibuat++;
        }
    });

    if (dibuat === 0) {
        showToast('Semua siswa sudah memiliki akun login.', 'info');
        return;
    }

    EduDB.set('siswa', daftarSiswa);
    showToast(`${dibuat} akun siswa berhasil digenerate sekaligus.`, 'success');
    renderDataSiswaPage();
}

function hapusSiswa(id) {
    const daftarSiswa = EduDB.get('siswa', []);
    const target = daftarSiswa.find(s => s.id === id);
    if (!target) return;

    if (!confirm(`Hapus siswa "${target.nama}" beserta akun loginnya?`)) return;

    const sisa = daftarSiswa.filter(s => s.id !== id);
    EduDB.set('siswa', sisa);
    showToast(`Data siswa "${target.nama}" telah dihapus.`, 'info');
    renderDataSiswaPage();
}

// =========================================================
// 1.2 HALAMAN JADWAL PELAJARAN (#/guru/data-kelas/jadwal)
// =========================================================
const URUTAN_HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
let filterHariJadwal = 'Semua';

function renderJadwalPelajaranPage() {
    const semuaJadwal = EduDB.get('jadwal', []);

    // Urutkan jadwal berdasarkan urutan hari, lalu jam mulai
    const jadwalTerurut = [...semuaJadwal].sort((a, b) => {
        const diffHari = URUTAN_HARI.indexOf(a.hari) - URUTAN_HARI.indexOf(b.hari);
        if (diffHari !== 0) return diffHari;
        return a.jamMulai.localeCompare(b.jamMulai);
    });

    const jadwalTampil = filterHariJadwal === 'Semua'
        ? jadwalTerurut
        : jadwalTerurut.filter(j => j.hari === filterHariJadwal);

    const filterButtonsHTML = ['Semua', ...URUTAN_HARI].map(hari => `
        <button type="button"
            class="filter-chip ${filterHariJadwal === hari ? 'active' : ''}"
            onclick="ubahFilterHariJadwal('${hari}')">
            ${hari}
        </button>
    `).join('');

    const rowsHTML = jadwalTampil.length === 0
        ? `
            <tr>
                <td colspan="5" class="table-empty">
                    ${filterHariJadwal === 'Semua'
                        ? 'Belum ada jadwal pelajaran. Tambahkan jadwal kelas pada formulir di atas.'
                        : `Tidak ada jadwal pelajaran untuk hari ${filterHariJadwal}.`}
                </td>
            </tr>
        `
        : jadwalTampil.map(item => `
            <tr>
                <td><span class="day-badge">${escapeHtml(item.hari)}</span></td>
                <td><strong>${escapeHtml(item.jamMulai)} – ${escapeHtml(item.jamSelesai)}</strong></td>
                <td><strong>${escapeHtml(item.mapel)}</strong></td>
                <td>${escapeHtml(item.keterangan || '-')}</td>
                <td class="col-center">
                    <button type="button" class="btn-sm btn-soft-danger" onclick="hapusJadwal('${item.id}')">
                        Hapus
                    </button>
                </td>
            </tr>
        `).join('');

    const content = `
        <!-- Form Tambah Jadwal Pelajaran -->
        <section class="panel-card">
            <div class="panel-header">
                <div>
                    <h2>Tambah Jadwal Pelajaran</h2>
                    <p>Susun mata pelajaran beserta hari dan rentang waktu pembelajaran.</p>
                </div>
            </div>

            <form id="form-tambah-jadwal" class="form-grid-4" onsubmit="tambahJadwal(event)">
                <div class="form-group">
                    <label for="jadwal-hari">Hari</label>
                    <select id="jadwal-hari" class="form-control" required>
                        ${URUTAN_HARI.map(h => `<option value="${h}">${h}</option>`).join('')}
                    </select>
                </div>

                <div class="form-group">
                    <label for="jadwal-mulai">Jam Mulai</label>
                    <input type="time" id="jadwal-mulai" class="form-control" value="07:30" required>
                </div>

                <div class="form-group">
                    <label for="jadwal-selesai">Jam Selesai</label>
                    <input type="time" id="jadwal-selesai" class="form-control" value="08:40" required>
                </div>

                <div class="form-group">
                    <label for="jadwal-mapel">Mata Pelajaran</label>
                    <input type="text" id="jadwal-mapel" class="form-control" placeholder="Contoh: Matematika" required>
                </div>

                <div class="form-group span-4">
                    <label for="jadwal-ket">Guru Pengampu / Keterangan (Opsional)</label>
                    <input type="text" id="jadwal-ket" class="form-control" placeholder="Contoh: Ruang Kelas IV / Guru Kelas">
                </div>

                <div class="form-actions-full">
                    <button type="submit" class="btn btn-primary">+ Tambah ke Jadwal</button>
                </div>
            </form>
        </section>

        <!-- Daftar Jadwal Pelajaran -->
        <section class="panel-card">
            <div class="panel-header">
                <div>
                    <h2>Jadwal Pelajaran Kelas (${semuaJadwal.length} Sesi)</h2>
                    <p>Filter berdasarkan hari untuk melihat susunan jadwal lebih cepat.</p>
                </div>
            </div>

            <div class="filter-bar">
                ${filterButtonsHTML}
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width: 120px;">Hari</th>
                            <th style="width: 165px;">Waktu</th>
                            <th>Mata Pelajaran</th>
                            <th>Pengampu / Keterangan</th>
                            <th style="width: 110px;" class="col-center">Aksi</th>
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
        title: '1.2 Jadwal Pelajaran',
        subtitle: 'Atur dan perbarui jadwal mata pelajaran kelas untuk setiap hari sekolah.',
        backUrl: '/guru/data-kelas',
        backLabel: 'Kembali ke Data Kelas',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Data Kelas', url: '/guru/data-kelas' },
            { label: 'Jadwal Pelajaran' }
        ],
        content
    });
}

function ubahFilterHariJadwal(hari) {
    filterHariJadwal = hari;
    renderJadwalPelajaranPage();
}

function tambahJadwal(event) {
    event.preventDefault();
    const hari = document.getElementById('jadwal-hari').value;
    const jamMulai = document.getElementById('jadwal-mulai').value;
    const jamSelesai = document.getElementById('jadwal-selesai').value;
    const mapel = document.getElementById('jadwal-mapel').value.trim();
    const keterangan = document.getElementById('jadwal-ket').value.trim();

    if (jamSelesai <= jamMulai) {
        showToast('Jam selesai harus lebih akhir daripada jam mulai.', 'warning');
        return;
    }

    const daftarJadwal = EduDB.get('jadwal', []);
    daftarJadwal.push({
        id: 'jd_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        hari,
        jamMulai,
        jamSelesai,
        mapel,
        keterangan
    });

    EduDB.set('jadwal', daftarJadwal);
    showToast(`Jadwal "${mapel}" (${hari}) berhasil ditambahkan.`, 'success');
    renderJadwalPelajaranPage();
}

function hapusJadwal(id) {
    const daftarJadwal = EduDB.get('jadwal', []);
    const target = daftarJadwal.find(j => j.id === id);
    if (!target) return;

    if (!confirm(`Hapus jadwal "${target.mapel}" pada hari ${target.hari}?`)) return;

    EduDB.set('jadwal', daftarJadwal.filter(j => j.id !== id));
    showToast(`Jadwal "${target.mapel}" telah dihapus.`, 'info');
    renderJadwalPelajaranPage();
}

// =========================================================
// 1.3 HALAMAN EKSTRAKURIKULER (#/guru/data-kelas/ekstrakurikuler)
// =========================================================
function renderEkskulKelasPage() {
    const daftarEkskul = EduDB.get('ekskul', []);

    const listHTML = daftarEkskul.length === 0
        ? `
            <div class="table-empty-box">
                Belum ada data ekstrakurikuler. Tambahkan kegiatan ekstrakurikuler pada formulir di atas.
            </div>
        `
        : `
            <div class="ekskul-grid">
                ${daftarEkskul.map(item => `
                    <article class="ekskul-card">
                        <div class="ekskul-card-head">
                            <h3>${escapeHtml(item.nama)}</h3>
                            <span class="day-badge">${escapeHtml(item.hari || 'Belum diatur')}</span>
                        </div>

                        <div class="ekskul-meta">
                            <div><span>Jadwal Waktu</span><strong>${item.jamMulai && item.jamSelesai ? `${escapeHtml(item.jamMulai)} – ${escapeHtml(item.jamSelesai)}` : 'Belum diatur'}</strong></div>
                            <div><span>Pembina</span><strong>${escapeHtml(item.pembina || '-')}</strong></div>
                            <div><span>Lokasi / Tempat</span><strong>${escapeHtml(item.lokasi || '-')}</strong></div>
                        </div>

                        <div class="ekskul-card-actions">
                            <button type="button" class="btn-sm btn-soft-primary" onclick="bukaModalJadwalEkskul('${item.id}')">
                                Atur Jadwal
                            </button>
                            <button type="button" class="btn-sm btn-soft-danger" onclick="hapusEkskul('${item.id}')">
                                Hapus
                            </button>
                        </div>
                    </article>
                `).join('')}
            </div>
        `;

    const content = `
        <!-- Form Tambah Ekstrakurikuler -->
        <section class="panel-card">
            <div class="panel-header">
                <div>
                    <h2>Tambah Ekstrakurikuler</h2>
                    <p>Tambahkan kegiatan ekstrakurikuler beserta jadwal pelaksanaannya.</p>
                </div>
            </div>

            <form id="form-tambah-ekskul" class="form-grid-4" onsubmit="tambahEkskul(event)">
                <div class="form-group span-2">
                    <label for="ekskul-nama">Nama Ekstrakurikuler</label>
                    <input type="text" id="ekskul-nama" class="form-control" placeholder="Contoh: Pramuka / Seni Tari / Futsal" required>
                </div>

                <div class="form-group span-2">
                    <label for="ekskul-pembina">Nama Pembina</label>
                    <input type="text" id="ekskul-pembina" class="form-control" placeholder="Contoh: Bapak/Ibu Pembina">
                </div>

                <div class="form-group">
                    <label for="ekskul-hari">Hari Pelaksanaan</label>
                    <select id="ekskul-hari" class="form-control" required>
                        ${URUTAN_HARI.map(h => `<option value="${h}">${h}</option>`).join('')}
                    </select>
                </div>

                <div class="form-group">
                    <label for="ekskul-mulai">Jam Mulai</label>
                    <input type="time" id="ekskul-mulai" class="form-control" value="14:00" required>
                </div>

                <div class="form-group">
                    <label for="ekskul-selesai">Jam Selesai</label>
                    <input type="time" id="ekskul-selesai" class="form-control" value="15:30" required>
                </div>

                <div class="form-group">
                    <label for="ekskul-lokasi">Lokasi / Tempat</label>
                    <input type="text" id="ekskul-lokasi" class="form-control" placeholder="Contoh: Lapangan Sekolah">
                </div>

                <div class="form-actions-full">
                    <button type="submit" class="btn btn-primary">+ Tambah Ekstrakurikuler</button>
                </div>
            </form>
        </section>

        <!-- Daftar Kartu Ekstrakurikuler -->
        <section class="panel-card">
            <div class="panel-header">
                <div>
                    <h2>Daftar Ekstrakurikuler (${daftarEkskul.length} Kegiatan)</h2>
                    <p>Klik <strong>Atur Jadwal</strong> pada kartu kegiatan untuk memperbarui hari, jam, pembina, atau lokasi.</p>
                </div>
            </div>

            ${listHTML}
        </section>

        <!-- Wadah Modal Atur Jadwal Ekstrakurikuler -->
        <div id="modal-ekskul-root"></div>
    `;

    renderGuruLayout({
        title: '1.3 Ekstrakurikuler',
        subtitle: 'Tambah, hapus, dan atur jadwal kegiatan ekstrakurikuler kelas.',
        backUrl: '/guru/data-kelas',
        backLabel: 'Kembali ke Data Kelas',
        breadcrumbs: [
            { label: 'Dashboard Guru', url: '/guru/dashboard' },
            { label: 'Data Kelas', url: '/guru/data-kelas' },
            { label: 'Ekstrakurikuler' }
        ],
        content
    });
}

function tambahEkskul(event) {
    event.preventDefault();
    const nama = document.getElementById('ekskul-nama').value.trim();
    const pembina = document.getElementById('ekskul-pembina').value.trim();
    const hari = document.getElementById('ekskul-hari').value;
    const jamMulai = document.getElementById('ekskul-mulai').value;
    const jamSelesai = document.getElementById('ekskul-selesai').value;
    const lokasi = document.getElementById('ekskul-lokasi').value.trim();

    if (jamSelesai <= jamMulai) {
        showToast('Jam selesai ekstrakurikuler harus lebih akhir dari jam mulai.', 'warning');
        return;
    }

    const daftarEkskul = EduDB.get('ekskul', []);
    daftarEkskul.push({
        id: 'ek_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        nama,
        pembina,
        hari,
        jamMulai,
        jamSelesai,
        lokasi
    });

    EduDB.set('ekskul', daftarEkskul);
    showToast(`Ekstrakurikuler "${nama}" berhasil ditambahkan.`, 'success');
    renderEkskulKelasPage();
}

function bukaModalJadwalEkskul(id) {
    const daftarEkskul = EduDB.get('ekskul', []);
    const item = daftarEkskul.find(e => e.id === id);
    if (!item) return;

    const modalRoot = document.getElementById('modal-ekskul-root');
    if (!modalRoot) return;

    modalRoot.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalEkskul(event)">
            <div class="modal-box" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <h3>Atur Jadwal Ekstrakurikuler</h3>
                        <p>${escapeHtml(item.nama)}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalEkskul()">✕</button>
                </div>

                <form onsubmit="simpanJadwalEkskul(event, '${item.id}')">
                    <div class="form-group">
                        <label for="edit-ekskul-hari">Hari Pelaksanaan</label>
                        <select id="edit-ekskul-hari" class="form-control" required>
                            ${URUTAN_HARI.map(h => `<option value="${h}" ${item.hari === h ? 'selected' : ''}>${h}</option>`).join('')}
                        </select>
                    </div>

                    <div class="form-grid-2">
                        <div class="form-group">
                            <label for="edit-ekskul-mulai">Jam Mulai</label>
                            <input type="time" id="edit-ekskul-mulai" class="form-control" value="${escapeHtml(item.jamMulai || '14:00')}" required>
                        </div>
                        <div class="form-group">
                            <label for="edit-ekskul-selesai">Jam Selesai</label>
                            <input type="time" id="edit-ekskul-selesai" class="form-control" value="${escapeHtml(item.jamSelesai || '15:30')}" required>
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="edit-ekskul-pembina">Pembina</label>
                        <input type="text" id="edit-ekskul-pembina" class="form-control" value="${escapeHtml(item.pembina || '')}">
                    </div>

                    <div class="form-group">
                        <label for="edit-ekskul-lokasi">Lokasi / Tempat</label>
                        <input type="text" id="edit-ekskul-lokasi" class="form-control" value="${escapeHtml(item.lokasi || '')}">
                    </div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalEkskul()">Batal</button>
                        <button type="submit" class="btn btn-primary">Simpan Jadwal</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function tutupModalEkskul() {
    const modalRoot = document.getElementById('modal-ekskul-root');
    if (modalRoot) modalRoot.innerHTML = '';
}

function simpanJadwalEkskul(event, id) {
    event.preventDefault();
    const hari = document.getElementById('edit-ekskul-hari').value;
    const jamMulai = document.getElementById('edit-ekskul-mulai').value;
    const jamSelesai = document.getElementById('edit-ekskul-selesai').value;
    const pembina = document.getElementById('edit-ekskul-pembina').value.trim();
    const lokasi = document.getElementById('edit-ekskul-lokasi').value.trim();

    if (jamSelesai <= jamMulai) {
        showToast('Jam selesai harus lebih akhir dari jam mulai.', 'warning');
        return;
    }

    const daftarEkskul = EduDB.get('ekskul', []);
    const idx = daftarEkskul.findIndex(e => e.id === id);
    if (idx === -1) return;

    daftarEkskul[idx] = {
        ...daftarEkskul[idx],
        hari,
        jamMulai,
        jamSelesai,
        pembina,
        lokasi
    };

    EduDB.set('ekskul', daftarEkskul);
    tutupModalEkskul();
    showToast(`Jadwal "${daftarEkskul[idx].nama}" berhasil diperbarui.`, 'success');
    renderEkskulKelasPage();
}

function hapusEkskul(id) {
    const daftarEkskul = EduDB.get('ekskul', []);
    const target = daftarEkskul.find(e => e.id === id);
    if (!target) return;

    if (!confirm(`Hapus ekstrakurikuler "${target.nama}"?`)) return;

    EduDB.set('ekskul', daftarEkskul.filter(e => e.id !== id));
    showToast(`Ekstrakurikuler "${target.nama}" telah dihapus.`, 'info');
    renderEkskulKelasPage();
}