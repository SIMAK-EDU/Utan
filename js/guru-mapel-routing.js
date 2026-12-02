/* =========================================================
   TAHAP 28: ALUR CERDAS GURU MAPEL (AUTO-ROUTING JADWAL HARI INI,
   PITA PINDAH KELAS LINTAS ROMBEL & STEMPEL PENILAI RAPORT)
   ========================================================= */

const GM_AUTOROUTED_KEY = 'edusmart_gm_autorouted_for';
const URUTAN_HARI_GM = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

let gmStamperInstalled = false;
let gmUiObserverInstalled = false;

// =========================================================
// 1. DETEKSI SESI GURU MAPEL & WAKTU LOKAL SAAT INI
// =========================================================
function getHariIniIndoGM() {
    const namaHari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    return namaHari[new Date().getDay()];
}

function getJamSekarangHHMM() {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${mm}`;
}

// Mengambil profil lengkap Guru Mapel yang sedang login (null jika bukan Guru Mapel)
function getGuruMapelAktif() {
    const sess = typeof getSesiAktifAdminSafe === 'function'
        ? getSesiAktifAdminSafe()
        : (typeof EduDB.getRaw === 'function' ? EduDB.getRaw('session', null) : null);

    if (!sess || sess.role !== 'guru') return null;

    const users = typeof initAdminUsersIfEmpty === 'function'
        ? initAdminUsersIfEmpty()
        : (typeof EduDB.getRaw === 'function' ? EduDB.getRaw('admin_users', []) : []);

    const found = users.find(u =>
        (sess.userId && u.id === sess.userId) ||
        (sess.username && u.username && u.username.toLowerCase() === String(sess.username).toLowerCase())
    );

    const subRole = found?.subRole || sess.subRole || 'Guru Kelas';
    if (subRole !== 'Guru Mapel') return null;

    const mapelRaw = found?.mapelDiampu || sess.mapelDiampu || '';
    const mapelInfo = typeof normalisasiMapelSD === 'function'
        ? normalisasiMapelSD(mapelRaw)
        : { kode: found?.mapelKode || sess.mapelKode || '', namaResmi: mapelRaw, labelSingkat: mapelRaw };

    const defaultSchool = typeof getDaftarSekolahTerdaftar === 'function'
        ? getDaftarSekolahTerdaftar()[0]
        : null;

    return {
        id: found?.id || sess.userId || sess.username || 'gm_aktif',
        nama: found?.nama || sess.nama || 'Guru Mapel',
        username: found?.username || sess.username || '',
        subRole: 'Guru Mapel',
        schoolId: found?.schoolId || sess.schoolId || defaultSchool?.id || '',
        sekolah: found?.sekolah || defaultSchool?.nama || '',
        kelasDiampu: found?.kelasDiampu || sess.kelasDiampu || 'Kelas I–VI',
        mapelKode: found?.mapelKode || sess.mapelKode || mapelInfo.kode,
        mapelDiampu: mapelInfo.namaResmi || mapelRaw,
        mapelSingkat: mapelInfo.labelSingkat || mapelRaw
    };
}

// Cek apakah tingkat kelas masuk ke cakupan kelasDiampu Guru Mapel
function cekKelasMasukCakupanGM(tingkat, cakupan = 'Kelas I–VI') {
    const t = String(tingkat || '').toUpperCase().trim();
    const c = String(cakupan || 'Kelas I–VI');
    if (c.includes('I–III') || c.includes('I-III')) return ['I', 'II', 'III'].includes(t);
    if (c.includes('IV–VI') || c.includes('IV-VI')) return ['IV', 'V', 'VI'].includes(t);
    return true;
}

// Cek apakah satu slot jadwal cocok dengan mapel Guru Mapel (berbasis Kode Mapel Baku)
function isSlotCocokMapelGM(slotMapel, slotKode, guruMapel) {
    if (!guruMapel) return false;
    if (guruMapel.mapelKode && slotKode && slotKode === guruMapel.mapelKode) return true;
    if (typeof samaMapelBaku === 'function' && samaMapelBaku(slotMapel, guruMapel.mapelDiampu)) return true;
    if (typeof getKodeMapelBaku === 'function' && guruMapel.mapelKode) {
        return getKodeMapelBaku(slotMapel) === guruMapel.mapelKode;
    }
    return String(slotMapel || '').trim().toLowerCase() === String(guruMapel.mapelDiampu || '').trim().toLowerCase();
}

// =========================================================
// 2. PEMINDAI JADWAL LINTAS ROMBEL & AUTO-SELECT KELAS HARI INI
// =========================================================
function pindaiJadwalGuruMapelSekolah(gm) {
    if (!gm || typeof getDaftarKelasTerdaftar !== 'function') {
        return { semuaKelas: [], kelasCakupan: [], semuaSlot: [], hariIniSlot: [], perHari: {}, kelasTerjadwalSet: new Set() };
    }

    const urutanTingkat = ['I', 'II', 'III', 'IV', 'V', 'VI'];
    const semuaKelas = getDaftarKelasTerdaftar(gm.schoolId).sort((a, b) =>
        urutanTingkat.indexOf(a.tingkat) - urutanTingkat.indexOf(b.tingkat) ||
        (a.rombel || '').localeCompare(b.rombel || '')
    );

    const kelasCakupan = semuaKelas.filter(c => cekKelasMasukCakupanGM(c.tingkat, gm.kelasDiampu));
    const semuaSlot = [];
    const perHari = {};
    URUTAN_HARI_GM.forEach(h => { perHari[h] = []; });
    const kelasTerjadwalSet = new Set();

    semuaKelas.forEach(cls => {
        const jadwalKelas = typeof EduDB.getForClass === 'function'
            ? EduDB.getForClass(cls.id, 'jadwal', [])
            : [];
        if (!Array.isArray(jadwalKelas)) return;

        jadwalKelas.forEach(slot => {
            if (!slot || !slot.mapel) return;
            if (!isSlotCocokMapelGM(slot.mapel, slot.mapelKode, gm)) return;

            const hariRapih = URUTAN_HARI_GM.find(h => h.toLowerCase() === String(slot.hari || '').trim().toLowerCase()) || slot.hari || '';
            const item = {
                cls,
                classId: cls.id,
                namaKelas: cls.namaKelas,
                fase: cls.fase,
                hari: hariRapih,
                jamMulai: slot.jamMulai || '07:00',
                jamSelesai: slot.jamSelesai || '08:00',
                mapel: slot.mapel
            };

            semuaSlot.push(item);
            kelasTerjadwalSet.add(cls.id);
            if (perHari[hariRapih]) perHari[hariRapih].push(item);
        });
    });

    URUTAN_HARI_GM.forEach(h => {
        perHari[h].sort((a, b) => a.jamMulai.localeCompare(b.jamMulai));
    });

    const hariIni = getHariIniIndoGM();
    const hariIniSlot = perHari[hariIni] ? [...perHari[hariIni]] : [];

    return {
        semuaKelas,
        kelasCakupan: kelasCakupan.length > 0 ? kelasCakupan : semuaKelas,
        semuaSlot,
        hariIni,
        hariIniSlot,
        perHari,
        kelasTerjadwalSet
    };
}

function pilihKelasOtomatisGuruMapel(gm, hasilScan) {
    const nowHHMM = getJamSekarangHHMM();
    const hariIniSlot = hasilScan.hariIniSlot || [];

    // Prioritas 1: Kelas yang sedang berlangsung pada jam saat ini
    const sedangBerlangsung = hariIniSlot.find(s => s.jamMulai <= nowHHMM && nowHHMM <= s.jamSelesai);
    if (sedangBerlangsung) {
        return { classId: sedangBerlangsung.classId, slot: sedangBerlangsung, status: 'sedang_berlangsung' };
    }

    // Prioritas 2: Jadwal terdekat berikutnya pada hari ini
    const berikutnyaHariIni = hariIniSlot.find(s => s.jamMulai > nowHHMM);
    if (berikutnyaHariIni) {
        return { classId: berikutnyaHariIni.classId, slot: berikutnyaHariIni, status: 'jadwal_berikutnya' };
    }

    // Prioritas 3: Jadwal pertama pada hari ini (jika guru login setelah jam pelajaran usai)
    if (hariIniSlot.length > 0) {
        return { classId: hariIniSlot[0].classId, slot: hariIniSlot[0], status: 'jadwal_hari_ini' };
    }

    // Prioritas 4: Kelas pertama di sekolah yang memiliki jadwal mapel ini
    if (hasilScan.semuaSlot.length > 0) {
        return { classId: hasilScan.semuaSlot[0].classId, slot: hasilScan.semuaSlot[0], status: 'fallback_terjadwal' };
    }

    // Prioritas 5: Kelas pertama dalam cakupan sekolah
    const firstCls = hasilScan.kelasCakupan[0] || hasilScan.semuaKelas[0];
    return { classId: firstCls ? firstCls.id : null, slot: null, status: 'fallback_umum' };
}

// =========================================================
// 3. INISIALISASI ROUTING GURU MAPEL (DIPANGGIL DI app.js)
// =========================================================
function initGuruMapelRouting() {
    pasangStamperPenilaiEduDB();

    const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
    if (!sess) {
        sessionStorage.removeItem(GM_AUTOROUTED_KEY);
        hapusPitaGuruMapelDOM();
        return;
    }

    const gm = getGuruMapelAktif();
    if (!gm) {
        hapusPitaGuruMapelDOM();
        // Jalankan penampil stempel penilai untuk Wali Kelas (saat membuka 2.4 Rekap Penilaian)
        jadwalkanEnhancerStempelWaliKelas();
        return;
    }

    const hasilScan = pindaiJadwalGuruMapelSekolah(gm);

    // Jalankan Auto-Routing ke kelas jadwal hari ini 1x di awal sesi login Guru Mapel
    if (sessionStorage.getItem(GM_AUTOROUTED_KEY) !== gm.id) {
        sessionStorage.setItem(GM_AUTOROUTED_KEY, gm.id);
        const pilihan = pilihKelasOtomatisGuruMapel(gm, hasilScan);

        if (pilihan.classId && typeof setKonteksKelasAktif === 'function') {
            setKonteksKelasAktif(pilihan.classId);

            if (pilihan.status === 'sedang_berlangsung') {
                showToast(`🎯 Jam mengajar aktif! Anda diarahkan ke ${pilihan.slot.namaKelas} (${gm.mapelSingkat} • ${pilihan.slot.jamMulai}–${pilihan.slot.jamSelesai}).`, 'success');
            } else if (pilihan.status === 'jadwal_berikutnya' || pilihan.status === 'jadwal_hari_ini') {
                showToast(`📅 Jadwal ${hasilScan.hariIni} terdeteksi! Masuk ke ${pilihan.slot.namaKelas} (${gm.mapelSingkat} • ${pilihan.slot.jamMulai}).`, 'info');
            } else {
                showToast(`ℹ️ Tidak ada jadwal ${gm.mapelSingkat} hari ${hasilScan.hariIni}. Gunakan Pita Pindah Kelas untuk memilih rombel.`, 'info');
            }
        }
    }

    // Pastikan pita pindah kelas selalu tampil di atas halaman Guru Mapel
    renderPitaPindahKelasGuruMapel(gm, hasilScan);

    // Pra-pilih otomatis mata pelajaran Guru Mapel pada dropdown input nilai/asesmen
 setTimeout(() => praPilihMapelOtomatisGM(gm), 65);
 setTimeout(() => sisipkanPanelPilihKelasGuruMapel(gm, hasilScan), 80);
 jadwalkanEnhancerStempelWaliKelas();
}

// =========================================================
// 4. PITA PINDAH KELAS CEPAT (CLASS SWITCHER BAR) & MODAL JADWAL
// =========================================================
function renderPitaPindahKelasGuruMapel(gm, hasilScan) {
    const ctx = typeof getActiveTenantContext === 'function' ? getActiveTenantContext() : null;
    if (!ctx) return;

    let bar = document.getElementById('guru-mapel-switcher-bar');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'guru-mapel-switcher-bar';
        bar.className = 'gm-switcher-bar no-print';

        const bcBar = document.getElementById('global-broadcast-banner');
        const impBar = document.getElementById('admin-impersonate-banner');
        const anchor = bcBar || impBar;
        if (anchor && anchor.nextSibling) {
            anchor.parentNode.insertBefore(bar, anchor.nextSibling);
        } else if (anchor) {
            anchor.parentNode.appendChild(bar);
        } else {
            document.body.prepend(bar);
        }
    }

    const nowHHMM = getJamSekarangHHMM();
    const hariIniSlots = hasilScan.hariIniSlot || [];

    // Kelompokkan tombol hari ini berdasarkan kelas unik (simpan slot jam pertama/aktifnya)
    const hariIniUnik = [];
    const seenCls = new Set();
    hariIniSlots.forEach(sl => {
        if (!seenCls.has(sl.classId)) {
            seenCls.add(sl.classId);
            hariIniUnik.push(sl);
        }
    });

    const tombolHariIniHTML = hariIniUnik.length === 0
        ? `<span class="gm-no-today-pill">📅 Tidak ada jadwal ${escapeHtml(gm.mapelSingkat)} hari ${hasilScan.hariIni}</span>`
        : hariIniUnik.map(sl => {
            const isAktif = sl.classId === ctx.classId;
            const isLiveNow = sl.jamMulai <= nowHHMM && nowHHMM <= sl.jamSelesai;
            return `
                <button type="button"
                    class="gm-today-btn ${isAktif ? 'active' : ''} ${isLiveNow ? 'is-live' : ''}"
                    title="Pindah ke ${escapeHtml(sl.namaKelas)} (${sl.jamMulai}–${sl.jamSelesai})"
                    onclick="pindahKelasGuruMapel('${sl.classId}')">
                    ${isLiveNow ? `<i class="gm-live-dot"></i>` : ''}
                    <strong>${escapeHtml(sl.namaKelas)}</strong>
                    <span>${escapeHtml(sl.jamMulai)}</span>
                </button>
            `;
        }).join('');

    const semuaKelasDropdownHTML = hasilScan.semuaKelas.map(cls => {
        const adaJadwal = hasilScan.kelasTerjadwalSet.has(cls.id);
        return `
            <option value="${cls.id}" ${cls.id === ctx.classId ? 'selected' : ''}>
                ${escapeHtml(cls.namaKelas)} (${cls.fase})${adaJadwal ? ' ★ Terjadwal' : ''}
            </option>
        `;
    }).join('');

    bar.innerHTML = `
        <div class="gm-switcher-inner">
            <div class="gm-sw-identity">
                <span class="gm-role-pill">📚 GURU MAPEL: ${escapeHtml(gm.mapelSingkat.toUpperCase())}</span>
                <span class="gm-active-cls">
                    Ruang Aktif: <strong>${escapeHtml(ctx.kelas.namaKelas)}</strong> (${escapeHtml(ctx.kelas.fase)})
                </span>
            </div>

            <div class="gm-sw-today-strip">
                <span class="gm-today-label">${hasilScan.hariIni}:</span>
                ${tombolHariIniHTML}
            </div>

            <div class="gm-sw-controls">
                <select class="gm-cls-select" title="Pindah ke rombel mana pun di sekolah"
                    onchange="pindahKelasGuruMapel(this.value)">
                    ${semuaKelasDropdownHTML}
                </select>
                <button type="button" class="gm-sched-btn" onclick="bukaModalJadwalMengajarGM()">
                    📅 Jadwal Saya (${hasilScan.semuaSlot.length})
                </button>
            </div>
        </div>
    `;
}

function hapusPitaGuruMapelDOM() {
    document.getElementById('guru-mapel-switcher-bar')?.remove();
    document.getElementById('gm-jadwal-modal-root')?.remove();
}

function pindahKelasGuruMapel(classId) {
    if (!classId || typeof setKonteksKelasAktif !== 'function') return;

    const cls = getDaftarKelasTerdaftar().find(c => c.id === classId);
    if (!cls) return;

    setKonteksKelasAktif(classId);
    tutupModalJadwalGM();
    showToast(`✓ Berpindah ke ruang kerja ${cls.namaKelas} (${cls.fase})`, 'success');

    // Jika sedang di halaman detail spesifik siswa/paket milik kelas sebelumnya, arahkan ke halaman induknya
    const rawHash = window.location.hash.replace(/^#/, '');
    const [path, query] = rawHash.split('?');
    if (query && (query.includes('siswa=') || query.includes('id=') || query.includes('edit='))) {
        navigateTo(path || '/guru/dashboard');
    } else if (typeof handleRouteChange === 'function') {
        handleRouteChange();
    }
}

// Modal Jadwal Mengajar Mingguan Guru Mapel (Lintas Semua Rombel)
function bukaModalJadwalMengajarGM() {
    const gm = getGuruMapelAktif();
    if (!gm) return;
    const hasilScan = pindaiJadwalGuruMapelSekolah(gm);
    const ctx = getActiveTenantContext();

    let root = document.getElementById('gm-jadwal-modal-root');
    if (!root) {
        root = document.createElement('div');
        root.id = 'gm-jadwal-modal-root';
        document.body.appendChild(root);
    }

    const cardsHariHTML = URUTAN_HARI_GM.map(hari => {
        const slots = hasilScan.perHari[hari] || [];
        const isToday = hari === hasilScan.hariIni;

        return `
            <div class="gm-week-day-card ${isToday ? 'is-today' : ''}">
                <div class="gm-wdc-head">
                    <strong>${hari}</strong>
                    ${isToday ? `<span class="sp-today-badge">Hari Ini</span>` : `<span>${slots.length} kelas</span>`}
                </div>
                <div class="gm-wdc-body">
                    ${slots.length === 0
                        ? `<span class="siswa-cell-sub">Tidak ada jadwal</span>`
                        : slots.map(sl => `
                            <button type="button"
                                class="gm-wdc-slot ${sl.classId === ctx.classId ? 'is-current' : ''}"
                                onclick="pindahKelasGuruMapel('${sl.classId}')">
                                <div>
                                    <strong>${escapeHtml(sl.namaKelas)}</strong>
                                    <small>${escapeHtml(sl.fase)}</small>
                                </div>
                                <span class="gm-wdc-time">${escapeHtml(sl.jamMulai)}–${escapeHtml(sl.jamSelesai)}</span>
                            </button>
                        `).join('')}
                </div>
            </div>
        `;
    }).join('');

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalJadwalGM()">
            <div class="modal-box modal-box-lg" style="max-width: 820px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#ede9fe; color:#5b21b6;">JADWAL MENGAJAR LINTAS ROMBEL</span>
                        <h3>📅 Jadwal ${escapeHtml(gm.mapelDiampu)} — ${escapeHtml(gm.nama)}</h3>
                        <p>🏫 ${escapeHtml(gm.sekolah)} • Total <strong>${hasilScan.semuaSlot.length} jam pelajaran</strong> tersebar di <strong>${hasilScan.kelasTerjadwalSet.size} rombel</strong>. Klik rombel untuk langsung masuk.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalJadwalGM()">✕</button>
                </div>

                ${hasilScan.semuaSlot.length === 0 ? `
                    <div class="table-empty-box" style="margin-bottom: 14px;">
                        Belum ada Guru Kelas yang memasukkan mata pelajaran <strong>${escapeHtml(gm.mapelDiampu)}</strong> pada <strong>1.2 Jadwal Pelajaran</strong> di rombel mereka.<br>
                        Anda tetap dapat berpindah kelas manual melalui dropdown <strong>Pindah Kelas</strong> pada pita di atas.
                    </div>
                ` : ''}

                <div class="gm-week-grid">
                    ${cardsHariHTML}
                </div>

                <div class="modal-actions">
                    <button type="button" class="btn btn-primary" onclick="tutupModalJadwalGM()">Tutup</button>
                </div>
            </div>
        </div>
    `;
}

function tutupModalJadwalGM() {
    const root = document.getElementById('gm-jadwal-modal-root');
    if (root) root.innerHTML = '';
}

// Bantu pilih otomatis mapel milik Guru Mapel saat membuka form 2.3 Penilaian Akademik
function praPilihMapelOtomatisGM(gm) {
    const hash = window.location.hash.replace(/^#/, '').split('?')[0];
    if (hash !== '/guru/intrakurikuler/penilaian') return;

    const selMapel = document.getElementById('pn-mapel') || document.querySelector('select[id*="mapel"]');
    if (!selMapel) return;

    const matchOpt = Array.from(selMapel.options).find(opt =>
        typeof samaMapelBaku === 'function'
            ? samaMapelBaku(opt.value, gm.mapelDiampu)
            : opt.value.toLowerCase() === gm.mapelDiampu.toLowerCase()
    );
    if (matchOpt && selMapel.value !== matchOpt.value) {
        selMapel.value = matchOpt.value;
        selMapel.dispatchEvent(new Event('change', { bubbles: true }));
    }
}

// =========================================================
// 5. STEMPEL PENILAI OTOMATIS (GURU MAPEL → RAPORT WALI KELAS)
// =========================================================
function pasangStamperPenilaiEduDB() {
    if (gmStamperInstalled) return;
    if (typeof EduDB === 'undefined' || typeof EduDB.set !== 'function') return;
    gmStamperInstalled = true;

    const prevSet = EduDB.set.bind(EduDB);

    EduDB.set = function (key, value) {
        if ((key === 'penilaian_akademik' || key === 'asesmen_paket') && Array.isArray(value)) {
            const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
            const existingArr = EduDB.get(key, []);
            const oldById = new Map((Array.isArray(existingArr) ? existingArr : []).map(x => [x?.id, x]));

            if (sess && sess.role === 'guru') {
                const stampObj = {
                    userId: sess.userId || '',
                    nama: sess.nama || sess.username || 'Guru',
                    subRole: sess.subRole || 'Guru Kelas',
                    mapelDiampu: sess.mapelDiampu || '',
                    mapelKode: sess.mapelKode || ''
                };

                value = value.map(item => {
                    if (!item || typeof item !== 'object') return item;
                    const old = oldById.get(item.id);
                    const isBaru = !old;
                    const berubah = old && (old.updatedAt !== item.updatedAt);
                    if (isBaru || berubah || !item.diinputOleh) {
                        return { ...item, diinputOleh: stampObj };
                    }
                    return item;
                });
            } else if (sess && sess.role === 'siswa' && key === 'penilaian_akademik') {
                // Jika siswa mengumpulkan asesmen online, warisi stempel pembuat soal dari paket asesmennya
                const semuaPaket = EduDB.get('asesmen_paket', []);
                value = value.map(item => {
                    if (!item || item.diinputOleh || !item.paketId) return item;
                    const pkt = semuaPaket.find(p => p.id === item.paketId);
                    if (pkt && pkt.diinputOleh) {
                        return { ...item, diinputOleh: pkt.diinputOleh };
                    }
                    return item;
                });
            }
        }

        return prevSet(key, value);
    };
}

// Menampilkan ringkasan kontribusi nilai dari Guru Mapel pada 2.4 Rekap Penilaian Akademik
function jadwalkanEnhancerStempelWaliKelas() {
    if (!gmUiObserverInstalled) {
        gmUiObserverInstalled = true;
        window.addEventListener('hashchange', () => {
            setTimeout(sisipkanRingkasanKontribusiGuruMapel, 70);
        });
    }
    setTimeout(sisipkanRingkasanKontribusiGuruMapel, 70);
}

function sisipkanRingkasanKontribusiGuruMapel() {
    const hash = window.location.hash.replace(/^#/, '').split('?')[0];
    if (hash !== '/guru/intrakurikuler/rekap-penilaian') return;
    if (document.getElementById('gm-contrib-summary-card')) return;

    const semuaPenilaian = EduDB.get('penilaian_akademik', []);
    const dariGuruMapel = semuaPenilaian.filter(p => p.diinputOleh && p.diinputOleh.subRole === 'Guru Mapel');
    if (dariGuruMapel.length === 0) return;

    const container = document.querySelector('#app main') || document.querySelector('.guru-main');
    if (!container) return;

    // Kelompokkan per Guru Mapel
    const grup = new Map();
    dariGuruMapel.forEach(p => {
        const key = `${p.diinputOleh.nama}__${p.mapel}`;
        if (!grup.has(key)) {
            grup.set(key, { nama: p.diinputOleh.nama, mapel: p.mapel, count: 0, terbaru: p.tanggal });
        }
        const g = grup.get(key);
        g.count++;
        if (p.tanggal && p.tanggal > g.terbaru) g.terbaru = p.tanggal;
    });

    const card = document.createElement('section');
    card.id = 'gm-contrib-summary-card';
    card.className = 'panel-card gm-contrib-card';
    card.innerHTML = `
        <div class="gm-contrib-head">
            <div>
                <span class="shortcut-tag" style="background:#ede9fe; color:#5b21b6;">SINKRONISASI NILAI GURU MAPEL</span>
                <h3>Nilai Masuk Otomatis dari Guru Mata Pelajaran (${dariGuruMapel.length} Sesi)</h3>
                <p>Nilai di bawah otomatis tergabung dalam tabel Rekap Penilaian dan 2.7 Analisis Raport kelas ini.</p>
            </div>
        </div>
        <div class="gm-contrib-chips">
            ${Array.from(grup.values()).map(g => `
                <div class="gm-contrib-pill">
                    <strong>${escapeHtml(g.mapel)}</strong>
                    <span>✍️ ${escapeHtml(g.nama)} • ${g.count} sesi (terakhir ${formatTanggalIndo(g.terbaru)})</span>
                </div>
            `).join('')}
        </div>
    `;

    // Sisipkan tepat setelah elemen header / filter pertama di main
    const firstPanel = container.querySelector('.panel-card');
    if (firstPanel && firstPanel.parentNode) {
        firstPanel.parentNode.insertBefore(card, firstPanel);
    } else {
        container.prepend(card);
    }
}

// =========================================================
// TAHAP 32: KARTU PILIH KELAS FLEKSIBEL DI DASHBOARD GURU MAPEL
// =========================================================
function sisipkanPanelPilihKelasGuruMapel(gm, hasilScan) {
    const hash = window.location.hash.replace(/^#/, '').split('?')[0];
    if (hash !== '/guru/dashboard') return;
    if (!gm || !hasilScan) return;

    const main = document.querySelector('#app main') || document.querySelector('.guru-main');
    if (!main) return;

    // Hapus versi lama agar selalu segar saat pindah kelas
    document.getElementById('gm-quick-class-picker')?.remove();

    const ctx = typeof getActiveTenantContext === 'function' ? getActiveTenantContext() : null;
    const semuaKelas = hasilScan.semuaKelas || [];
    if (semuaKelas.length === 0) return;

    const hariIniSet = new Set((hasilScan.hariIniSlot || []).map(s => s.classId));

    const cardsHTML = semuaKelas.map(cls => {
        const isAktif = ctx && ctx.classId === cls.id;
        const isJadwalHariIni = hariIniSet.has(cls.id);
        const listSiswa = typeof EduDB.getForClass === 'function' ? EduDB.getForClass(cls.id, 'siswa', []) : [];
        const listNilai = typeof EduDB.getForClass === 'function' ? EduDB.getForClass(cls.id, 'penilaian_akademik', []) : [];

        // Hitung khusus sesi penilaian milik mapel yang diampu Guru Mapel ini
        const sesiMapelIni = (Array.isArray(listNilai) ? listNilai : []).filter(p =>
            p && p.mapel && (typeof samaMapelBaku === 'function'
                ? samaMapelBaku(p.mapel, gm.mapelDiampu)
                : String(p.mapel).toLowerCase() === gm.mapelDiampu.toLowerCase())
        ).length;

        return `
            <article class="gm-cls-card ${isAktif ? 'is-active' : ''} ${isJadwalHariIni ? 'is-today-sched' : ''}">
                <div class="gm-cls-card-top">
                    <div>
                        <strong>${escapeHtml(cls.namaKelas)}</strong>
                        <span class="koku-bentuk-pill koku-badge-lintas" style="margin-left:5px;">${escapeHtml(cls.fase)}</span>
                    </div>
                    ${isJadwalHariIni
                        ? `<span class="gm-today-tag">● Jadwal Hari Ini</span>`
                        : (isAktif ? `<span class="rekap-status status-done">Aktif</span>` : '')}
                </div>

                <div class="gm-cls-card-meta">
                    <span>👥 <strong>${Array.isArray(listSiswa) ? listSiswa.length : 0}</strong> Siswa</span>
                    <span>📝 <strong>${sesiMapelIni}</strong> Sesi ${escapeHtml(gm.mapelSingkat)}</span>
                </div>

                <div class="gm-cls-quick-btns">
                    <button type="button" class="btn-sm btn-soft-primary"
                        onclick="bukaKelasDanMenuGM('${cls.id}', '/guru/intrakurikuler/penilaian')">
                        + Nilai (2.3)
                    </button>
                    <button type="button" class="btn-sm btn-soft-success"
                        onclick="bukaKelasDanMenuGM('${cls.id}', '/guru/intrakurikuler/rekap-penilaian')">
                        📊 Rekap (2.4)
                    </button>
                    <button type="button" class="btn-sm btn-soft-neutral"
                        onclick="bukaKelasDanMenuGM('${cls.id}', '/guru/asesmen')">
                        Asesmen
                    </button>
                </div>
            </article>
        `;
    }).join('');

    const panel = document.createElement('section');
    panel.id = 'gm-quick-class-picker';
    panel.className = 'panel-card gm-picker-panel';
    panel.innerHTML = `
        <div class="panel-header panel-header-flex">
            <div>
                <span class="shortcut-tag" style="background:#ede9fe; color:#5b21b6;">AKSES FLEKSIBEL LINTAS HARI & KELAS</span>
                <h2 style="margin-top:4px;">🎯 Pilih Kelas — Mata Pelajaran ${escapeHtml(gm.mapelDiampu)}</h2>
                <p>Anda bebas memilih kelas mana saja di hari apa pun untuk menginput nilai <strong>${escapeHtml(gm.mapelSingkat)}</strong>, melihat rekap penilaian, atau membuat soal asesmen.</p>
            </div>
            <button type="button" class="btn-sm btn-soft-primary" onclick="bukaModalJadwalMengajarGM()">
                📅 Lihat Jadwal Mingguan
            </button>
        </div>

        <div class="gm-picker-grid">
            ${cardsHTML}
        </div>
    `;

    const rbacBanner = document.getElementById('gm-rbac-banner');
    const ctxBar = document.getElementById('tenant-context-pill-bar');
    const anchor = rbacBanner || ctxBar;
    if (anchor && anchor.nextSibling) {
        anchor.parentNode.insertBefore(panel, anchor.nextSibling);
    } else {
        main.prepend(panel);
    }
}

function bukaKelasDanMenuGM(classId, targetUrl) {
    if (!classId || typeof setKonteksKelasAktif !== 'function') return;
    const cls = getDaftarKelasTerdaftar().find(c => c.id === classId);
    if (!cls) return;

    setKonteksKelasAktif(classId);
    showToast(`✓ Membuka ${cls.namaKelas} — siap untuk ${targetUrl.includes('rekap') ? 'Rekap Penilaian' : (targetUrl.includes('asesmen') ? 'Asesmen' : 'Penilaian')}`, 'success');
    navigateTo(targetUrl);
}