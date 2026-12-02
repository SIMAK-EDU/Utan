/* =========================================================
   TAHAP 34 (PERBAIKAN): LOGIN SISWA MULTI-KELAS + PEMINDAI
   KREDENSIAL OTOMATIS (ANTI-SHADOWING & TABEL AKUN TERPISAH)
   ========================================================= */

let siswaLoginHookInstalled = false;

function sisEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function normKeyNamaSiswa(teks = '') {
    return String(teks || '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// Simpan referensi fungsi lama secara aman (anti-rekursi)
if (
    typeof window._origProsesLoginPeranV34 === 'undefined' &&
    typeof window.prosesLoginPeranTerpadu === 'function' &&
    !window.prosesLoginPeranTerpadu._isV34Wrapper
) {
    window._origProsesLoginPeranV34 = window.prosesLoginPeranTerpadu;
}

if (
    typeof window._origSinkronLoginV34 === 'undefined' &&
    typeof window.sinkronElemenLoginGuruV2 === 'function' &&
    !window.sinkronElemenLoginGuruV2._isV34Wrapper
) {
    window._origSinkronLoginV34 = window.sinkronElemenLoginGuruV2;
}

// =========================================================
// 1. EKSTRAKTOR KREDENSIAL CERDAS (MENDETEKSI SEMUA VARIASI KOLOM)
// =========================================================
function ekstrakKredensialSiswa(sw) {
    if (!sw || typeof sw !== 'object') {
        return { username: '', password: '', nisn: '' };
    }

    // Kumpulkan objek utama + kemungkinan sub-objek tempat akun disimpan
    const kandidatObj = [sw];
    const subKeys = ['akun', 'akunSiswa', 'account', 'login', 'credentials', 'auth', 'userAccount', 'dataAkun'];
    subKeys.forEach(k => {
        if (sw[k] && typeof sw[k] === 'object' && !Array.isArray(sw[k])) {
            kandidatObj.push(sw[k]);
        }
    });

    // Cek juga sub-objek lain yang namanya mengandung kata akun/login/auth/cred
    Object.keys(sw).forEach(k => {
        if (
            !subKeys.includes(k) &&
            /akun|account|login|auth|cred/i.test(k) &&
            sw[k] && typeof sw[k] === 'object' && !Array.isArray(sw[k])
        ) {
            kandidatObj.push(sw[k]);
        }
    });

    const ambilNilai = (daftarNama) => {
        for (const obj of kandidatObj) {
            for (const key of daftarNama) {
                if (obj[key] !== undefined && obj[key] !== null && String(obj[key]).trim() !== '') {
                    return String(obj[key]).trim();
                }
            }
        }
        return '';
    };

    let username = ambilNilai([
        'username', 'user', 'uname', 'userLogin', 'usernameLogin',
        'akunUsername', 'siswaUsername', 'idLogin', 'loginId', 'kodeUser'
    ]);

    let password = ambilNilai([
        'password', 'pass', 'sandi', 'kataSandi', 'katasandi',
        'akunPassword', 'passwordSiswa', 'passwordLogin', 'passLogin',
        'sandiLogin', 'pwd', 'pw', 'pin', 'kodeAkses', 'kodeLogin',
        'passcode', 'passCode', 'plainPassword', 'rawPassword', 'tokenLogin'
    ]);

    const nisn = ambilNilai(['nisn', 'nis', 'noInduk', 'nomorInduk']);

    // Pemindaian pola cadangan (jika nama kolom tidak umum, misal "siswa_pass" / "login_pwd")
    if (!password || !username) {
        for (const obj of kandidatObj) {
            for (const [k, v] of Object.entries(obj)) {
                if (v === null || v === undefined || typeof v === 'object' || typeof v === 'boolean') continue;
                const valStr = String(v).trim();
                if (!valStr) continue;

                // Abaikan timestamp atau status
                if (/updated|created|date|tgl|tanggal|status|aktif|active|has|is/i.test(k)) continue;

                if (!password && /pass|sandi|pwd|pin|kode.*akses|kode.*login|secret/i.test(k)) {
                    password = valStr;
                } else if (!username && /user|uname|login.*id|id.*login/i.test(k)) {
                    username = valStr;
                }
            }
        }
    }

    return { username, password, nisn };
}

function gabungKredensial(base, tambahan) {
    return {
        username: base.username || tambahan.username || '',
        password: base.password || tambahan.password || '',
        nisn: base.nisn || tambahan.nisn || ''
    };
}

// =========================================================
// 2. PEMINDAI TABEL AKUN TERPISAH DI LOCALSTORAGE
//    (akun_siswa, siswa_akun, users, accounts, dll.)
// =========================================================
function kumpulkanPetaAkunTerpisah() {
    const byId = new Map();
    const byNisn = new Map();
    const byNama = new Map();

    const simpanKePeta = (idKey, nisnKey, namaKey, cred) => {
        if (!cred || (!cred.username && !cred.password)) return;

        const mergeInto = (map, k) => {
            if (!k) return;
            const lama = map.get(k) || { username: '', password: '', nisn: '' };
            map.set(k, gabungKredensial(cred, lama));
        };

        if (idKey) mergeInto(byId, String(idKey).trim());
        if (nisnKey) mergeInto(byNisn, String(nisnKey).trim().toLowerCase());
        if (namaKey) mergeInto(byNama, normKeyNamaSiswa(namaKey));
    };

    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key) continue;
            const kLow = key.toLowerCase();

            // Lewati kunci non-akun agar pemindaian cepat dan bersih
            if (
                kLow.includes('admin_logs') ||
                kLow.includes('admin_settings') ||
                kLow.includes('admin_page_controls') ||
                kLow.includes('admin_schools') ||
                kLow.includes('admin_classes') ||
                kLow.includes('admin_substitutes') ||
                kLow.includes('presensi') ||
                kLow.includes('penilaian') ||
                kLow.includes('kokurikuler') ||
                kLow.includes('ekskul') ||
                kLow.includes('asesmen') ||
                kLow.includes('jadwal') ||
                kLow.includes('raport') ||
                kLow.includes('session')
            ) {
                continue;
            }

            // Hanya periksa key yang terkait akun / siswa / user / login
            if (!/(akun|account|siswa|student|user|login|cred)/i.test(kLow)) continue;

            const raw = localStorage.getItem(key);
            if (!raw || (raw[0] !== '[' && raw[0] !== '{')) continue;

            let parsed = null;
            try { parsed = JSON.parse(raw); } catch (e) { continue; }
            if (!parsed) continue;

            if (Array.isArray(parsed)) {
                parsed.forEach(item => {
                    if (!item || typeof item !== 'object') return;
                    // Jika dari tabel users campuran, ambil hanya yang bukan admin/guru/kepsek
                    if (item.role && !['siswa', 'student'].includes(String(item.role).toLowerCase())) return;

                    const cred = ekstrakKredensialSiswa(item);
                    if (!cred.password && !cred.username) return;

                    const idRef = item.siswaId || item.studentId || item.idSiswa || item.id || '';
                    const nisnRef = item.nisn || cred.nisn || '';
                    const namaRef = item.nama || item.namaSiswa || item.name || '';
                    simpanKePeta(idRef, nisnRef, namaRef, cred);
                });
            } else if (typeof parsed === 'object') {
                // Format dictionary: { [siswaId]: { username, password } } atau { [nisn]: { ... } }
                Object.entries(parsed).forEach(([mapKey, val]) => {
                    if (!val || typeof val !== 'object') return;
                    if (val.role && !['siswa', 'student'].includes(String(val.role).toLowerCase())) return;

                    const cred = ekstrakKredensialSiswa(val);
                    if (!cred.password && !cred.username) return;

                    const idRef = val.siswaId || val.studentId || val.idSiswa || val.id || mapKey;
                    const nisnRef = val.nisn || cred.nisn || (/^\d{6,}$/.test(mapKey) ? mapKey : '');
                    const namaRef = val.nama || val.namaSiswa || val.name || '';
                    simpanKePeta(idRef, nisnRef, namaRef, cred);
                });
            }
        }
    } catch (e) { /* abaikan error parsing */ }

    return { byId, byNisn, byNama };
}

// =========================================================
// 3. PENGUMPUL SEMUA AKUN SISWA LINTAS ROMBEL (ANTI-SHADOWING)
// =========================================================
function kumpulkanSemuaAkunSiswaTerdaftar() {
    if (typeof initTenantAndMapelCore === 'function') initTenantAndMapelCore();

    const schools = typeof getDaftarSekolahTerdaftar === 'function' ? getDaftarSekolahTerdaftar() : [];
    const classes = typeof getDaftarKelasTerdaftar === 'function' ? getDaftarKelasTerdaftar() : [];
    const defaultSchool = schools[0] || { id: '', nama: 'Sekolah Dasar Negeri', npsn: '' };
    const defaultClass = classes[0] || { id: '', schoolId: defaultSchool.id, namaKelas: 'Kelas IV', fase: 'Fase B' };

    const petaTerpisah = kumpulkanPetaAkunTerpisah();
    const hasilMap = new Map();

    const tambahkanDaftar = (list, clsObj, schObj) => {
        if (!Array.isArray(list)) return;
        list.forEach((sw, idx) => {
            if (!sw || typeof sw !== 'object') return;
            const namaSiswa = String(sw.nama || sw.namaSiswa || sw.name || '').trim();
            if (!namaSiswa && !sw.nisn && !sw.username) return;

            const swId = String(sw.id || sw.siswaId || sw.nisn || `sw_${idx}`);
            const clsId = clsObj?.id || sw._classId || defaultClass.id || '';
            const unikKey = `${clsId}__${swId}`;

            let cred = ekstrakKredensialSiswa(sw);

            // Gabungkan jika kredensial hasil generate tersimpan di tabel akun terpisah
            const dariId = petaTerpisah.byId.get(swId);
            const dariNisn = cred.nisn ? petaTerpisah.byNisn.get(cred.nisn.toLowerCase()) : null;
            const dariNama = namaSiswa ? petaTerpisah.byNama.get(normKeyNamaSiswa(namaSiswa)) : null;

            if (dariId) cred = gabungKredensial(cred, dariId);
            if (dariNisn) cred = gabungKredensial(cred, dariNisn);
            if (dariNama) cred = gabungKredensial(cred, dariNama);

            const kandidatBaru = {
                sw: { ...sw, id: sw.id || swId, nama: namaSiswa || sw.nama || 'Siswa' },
                cred,
                classId: clsId,
                schoolId: clsObj?.schoolId || schObj?.id || sw._schoolId || defaultSchool.id || '',
                namaKelas: clsObj?.namaKelas || defaultClass.namaKelas || 'Kelas',
                fase: clsObj?.fase || defaultClass.fase || '',
                namaSekolah: schObj?.nama || defaultSchool.nama || 'Sekolah'
            };

            // ANTI-SHADOWING: jika entri sudah ada, gabungkan kredensial agar data yang punya password TIDAK hilang
            if (hasilMap.has(unikKey)) {
                const lama = hasilMap.get(unikKey);
                lama.cred = gabungKredensial(kandidatBaru.cred, lama.cred);
                if (!lama.sw.password && kandidatBaru.cred.password) {
                    lama.sw = { ...lama.sw, ...kandidatBaru.sw };
                }
                hasilMap.set(unikKey, lama);
            } else {
                hasilMap.set(unikKey, kandidatBaru);
            }
        });
    };

    // 1. Pindai seluruh rombel terdaftar pada admin_classes (termasuk 1A, 1B, IV, dst.)
    classes.forEach(cls => {
        const sch = schools.find(s => s.id === cls.schoolId) || defaultSchool;
        const list = typeof EduDB.getForClass === 'function'
            ? EduDB.getForClass(cls.id, 'siswa', [])
            : [];
        tambahkanDaftar(list, cls, sch);
    });

    // 2. Pindai kunci mentah 'siswa' (cadangan data sebelum migrasi)
    if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
        const rawList = EduDB.getRaw('siswa', []);
        tambahkanDaftar(rawList, defaultClass, defaultSchool);
    }

    // 3. Pindai cadangan langsung di localStorage untuk semua key berakhiran 'siswa'
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (!k || !k.toLowerCase().endsWith('siswa')) continue;
            const rawVal = localStorage.getItem(k);
            if (!rawVal || !rawVal.trim().startsWith('[')) continue;

            const parsed = JSON.parse(rawVal);
            if (!Array.isArray(parsed) || parsed.length === 0) continue;

            const clsMatch = classes.find(c => k.includes(c.id)) || defaultClass;
            const schMatch = schools.find(s => s.id === clsMatch?.schoolId) || defaultSchool;
            tambahkanDaftar(parsed, clsMatch, schMatch);
        }
    } catch (e) { /* abaikan key non-JSON */ }

    return Array.from(hasilMap.values());
}

// =========================================================
// 4. DETEKSI INPUT FORM LOGIN LEBIH AKURAT (TAHAN TOGGLE SANDI)
// =========================================================
window.ambilInputUsernamePasswordLogin = function (formEl) {
    if (!formEl) return { userInput: null, passInput: null };

    const visibleInputs = Array.from(formEl.querySelectorAll('input')).filter(inp => {
        const t = (inp.type || 'text').toLowerCase();
        return !['hidden', 'checkbox', 'radio', 'submit', 'button', 'file'].includes(t) &&
               inp.offsetParent !== null;
    });

    const passInput =
        formEl.querySelector('input[type="password"]') ||
        visibleInputs.find(inp => /pass|sandi|pin|pwd/i.test(`${inp.id} ${inp.name} ${inp.placeholder}`)) ||
        (visibleInputs.length >= 2 ? visibleInputs[1] : null);

    const userInput =
        visibleInputs.find(inp =>
            inp !== passInput &&
            /user|nisn|nis|nama|akun|login/i.test(`${inp.id} ${inp.name} ${inp.placeholder}`)
        ) ||
        visibleInputs.find(inp => inp !== passInput) ||
        null;

    return { userInput, passInput };
};

// =========================================================
// 5. MESIN LOGIN SISWA MULTI-KELAS (USERNAME / NISN + PASSWORD)
// =========================================================
function prosesLoginSiswaV34(rawUser, rawPass) {
    try {
        const uname = String(rawUser || '').trim().toLowerCase();
        const pass = String(rawPass || '').trim();

        if (!uname || !pass) {
            showToast('Username/NISN dan password siswa wajib diisi.', 'warning');
            return;
        }

        const cfg = typeof getAdminSettingsRingkas === 'function'
            ? getAdminSettingsRingkas()
            : { maintenance: false };

        if (cfg.maintenance) {
            showToast('Website sedang dalam Mode Maintenance. Silakan coba kembali nanti.', 'warning');
            return;
        }

        const semuaSiswa = kumpulkanSemuaAkunSiswaTerdaftar();
        if (semuaSiswa.length === 0) {
            showToast('Belum ada data siswa terdaftar. Minta Guru Kelas mengisi 1.1 Data Siswa terlebih dahulu.', 'warning');
            return;
        }

        // Cari semua kandidat berdasarkan Username atau NISN
        const kandidat = semuaSiswa.filter(item => {
            const u = item.cred.username.toLowerCase();
            const n = item.cred.nisn.toLowerCase();
            return (u && u === uname) || (n && n === uname);
        });

        if (kandidat.length === 0) {
            showToast('Username atau NISN siswa tidak ditemukan. Klik "🔍 Cek Akun Siswa" untuk memastikan akun Anda.', 'error');
            return;
        }

        // 1. Cocokkan password persis terlebih dahulu
        let cocok = kandidat.find(item => item.cred.password && item.cred.password === pass);

        // 2. Cadangan: cocokkan tanpa sensitif kapital (mengatasi auto-kapital keyboard HP)
        if (!cocok) {
            cocok = kandidat.find(item =>
                item.cred.password &&
                item.cred.password.toLowerCase() === pass.toLowerCase()
            );
        }

        if (!cocok) {
            const adaBelumGenerate = kandidat.some(item => !item.cred.password);
            if (adaBelumGenerate) {
                const contoh = kandidat[0];
                showToast(
                    `Data siswa "${contoh.sw.nama}" (${contoh.namaKelas}) ditemukan, tetapi password belum terdeteksi. Pastikan Guru sudah klik Generate & Simpan di 1.1 Data Siswa.`,
                    'warning'
                );
            } else {
                showToast('Password siswa salah. Periksa kembali huruf dan angka password dari Guru Kelas Anda.', 'error');
            }
            return;
        }

        // Bersihkan sisa konteks sesi lama
        sessionStorage.removeItem('edusmart_admin_impersonator');
        sessionStorage.removeItem('edusmart_gm_autorouted_for');
        if (typeof hapusBannerImpersonasiDOM === 'function') hapusBannerImpersonasiDOM();
        if (typeof hapusPitaGuruMapelDOM === 'function') hapusPitaGuruMapelDOM();
        if (typeof hapusPitaPenggantiDOM === 'function') hapusPitaPenggantiDOM();
        if (typeof hentikanObserverRbac === 'function') hentikanObserverRbac();

        // Kunci konteks ruang data tepat ke rombel siswa ini
        if (cocok.classId && typeof setKonteksKelasAktif === 'function') {
            setKonteksKelasAktif(cocok.classId);
        }

        // Sinkronkan identitas siswa untuk Portal Siswa (portal-siswa.js)
        sessionStorage.setItem('edusmart_portal_siswa_id', cocok.sw.id);
        window._portalSiswaAktif = cocok.sw;

        const sessSiswa = {
            role: 'siswa',
            id: cocok.sw.id,
            siswaId: cocok.sw.id,
            userId: cocok.sw.id,
            classId: cocok.classId || '',
            schoolId: cocok.schoolId || '',
            nama: cocok.sw.nama,
            name: cocok.sw.nama,
            username: cocok.cred.username || cocok.cred.nisn || cocok.sw.id,
            nisn: cocok.cred.nisn || '-',
            kelas: cocok.namaKelas,
            fase: cocok.fase,
            sekolah: cocok.namaSekolah
        };

        if (typeof simpanSesiAplikasiUniversal === 'function') {
            simpanSesiAplikasiUniversal(sessSiswa);
        }
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw('session', sessSiswa);
        }

        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin(
                'Login Siswa',
                'Autentikasi',
                `${cocok.sw.nama} (${cocok.namaKelas} — ${cocok.namaSekolah})`,
                sessSiswa
            );
        }

        showToast(`Selamat datang, ${cocok.sw.nama} (${cocok.namaKelas})!`, 'success');

        const currentPath = window.location.hash.replace(/^#/, '').split('?')[0];
        if (currentPath === '/siswa/dashboard' && typeof handleRouteChange === 'function') {
            handleRouteChange();
        } else {
            navigateTo('/siswa/dashboard');
        }
    } catch (err) {
        console.error('[Tahap 34 - Login Siswa]', err);
        showToast('Terjadi kendala saat memproses login siswa. Coba muat ulang halaman.', 'error');
    }
}

window.prosesLoginPeranTerpadu = function (roleTarget, rawUser, rawPass) {
    if (roleTarget === 'siswa') {
        prosesLoginSiswaV34(rawUser, rawPass);
        return;
    }
    if (typeof window._origProsesLoginPeranV34 === 'function') {
        window._origProsesLoginPeranV34(roleTarget, rawUser, rawPass);
    }
};
window.prosesLoginPeranTerpadu._isV34Wrapper = true;

// =========================================================
// 6. INTERCEPTOR CADANGAN (ANTI-LEWAT PADA FORM LOGIN SISWA)
// =========================================================
function pasangGuardSubmitLoginSiswaV34() {
    if (siswaLoginHookInstalled) return;
    siswaLoginHookInstalled = true;

    window.addEventListener('submit', (event) => {
        const form = event.target;
        if (!form || form.tagName !== 'FORM') return;
        if (!form.closest('#app')) return;
        if (form.closest('#adm-login-modal-root') || form.closest('.modal-backdrop')) return;

        const isOnLoginScreen = Boolean(
            form.closest('.login-card, .login-box') ||
            ['', '/', '/login'].includes(window.location.hash.replace(/^#/, '').split('?')[0])
        );
        if (!isOnLoginScreen) return;

        const roleTarget = typeof deteksiPeranFormLogin === 'function' ? deteksiPeranFormLogin(form) : '';
        if (roleTarget !== 'siswa') return;

        const { userInput, passInput } = window.ambilInputUsernamePasswordLogin(form);
        if (!userInput || !passInput) return;

        event.preventDefault();
        event.stopImmediatePropagation();
        prosesLoginSiswaV34(userInput.value, passInput.value);
    }, true);
}

// =========================================================
// 7. FITUR "🔍 CEK AKUN SISWA" DI BAWAH PASSWORD LOGIN SISWA
// =========================================================
window.sinkronElemenLoginGuruV2 = function () {
    if (typeof window._origSinkronLoginV34 === 'function') {
        window._origSinkronLoginV34();
    }
    pasangTombolCekAkunSiswaDiLogin();
};
window.sinkronElemenLoginGuruV2._isV34Wrapper = true;

function pasangTombolCekAkunSiswaDiLogin() {
    const loginHost = typeof getLoginHostEl === 'function'
        ? getLoginHostEl()
        : (document.querySelector('.login-card') || document.querySelector('.login-box'));
    if (!loginHost) return;

    const formEl = typeof getMainLoginFormEl === 'function' ? getMainLoginFormEl() : loginHost.querySelector('form');
    const roleAktif = typeof deteksiPeranFormLogin === 'function' ? deteksiPeranFormLogin(formEl) : '';

    const existing = document.getElementById('v34-cek-siswa-wrap');
    if (roleAktif !== 'siswa') {
        if (existing) existing.remove();
        return;
    }

    if (existing) return;

    const { passInput } = window.ambilInputUsernamePasswordLogin(formEl);
    const anchor = passInput?.closest('.form-group') || passInput?.parentElement || formEl;
    if (!anchor) return;

    const wrap = document.createElement('div');
    wrap.id = 'v34-cek-siswa-wrap';
    wrap.className = 'v31-cek-akun-row';
    wrap.innerHTML = `
        <span>Lupa Username / Password?</span>
        <button type="button" class="v31-cek-akun-inline" onclick="bukaModalCekAkunSiswa()">
            🔍 Cek Akun Siswa
        </button>
    `;

    if (anchor === formEl) formEl.appendChild(wrap);
    else anchor.insertAdjacentElement('afterend', wrap);
}

function bukaModalCekAkunSiswa() {
    let root = document.getElementById('adm-login-modal-root');
    if (!root) {
        root = document.createElement('div');
        root.id = 'adm-login-modal-root';
        document.getElementById('app')?.appendChild(root);
    }

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalLoginExt()">
            <div class="modal-box adm-modal-compact" style="max-width: 480px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#dbeafe; color:#1e40af;">CEK KREDENSIAL SISWA</span>
                        <h3>🔍 Cek Akun Siswa</h3>
                        <p>Masukkan <strong>Nama Lengkap</strong> atau <strong>NISN</strong> Anda untuk melihat kelas, status akun, serta Username & Password login.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalLoginExt()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="prosesCekAkunSiswa(event)">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="cek-siswa-query">Nama Lengkap atau NISN *</label>
                            <div style="display:flex; gap:8px;">
                                <input type="text" id="cek-siswa-query" class="form-control"
                                    placeholder="Ketik nama lengkap atau NISN..."
                                    autocomplete="off" required autofocus>
                                <button type="submit" class="btn btn-primary" style="white-space:nowrap;">
                                    🔍 Cari
                                </button>
                            </div>
                        </div>

                        <div id="cek-siswa-hasil-box">
                            <div class="v31-cek-empty">
                                Ketik nama lengkap atau NISN siswa di atas lalu tekan <strong>Cari</strong>.
                            </div>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalLoginExt()">Tutup</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function prosesCekAkunSiswa(event) {
    event.preventDefault();
    const rawQ = (document.getElementById('cek-siswa-query')?.value || '').trim();
    const qLower = normKeyNamaSiswa(rawQ);
    const box = document.getElementById('cek-siswa-hasil-box');
    if (!box) return;

    if (qLower.length < 3) {
        box.innerHTML = `<div class="adm-conflict-note">⚠️ Masukkan minimal 3 huruf nama atau NISN siswa.</div>`;
        return;
    }

    const semua = kumpulkanSemuaAkunSiswaTerdaftar();
    const matches = semua.filter(item => {
        const namaLow = normKeyNamaSiswa(item.sw.nama);
        const nisnLow = item.cred.nisn.toLowerCase();
        const userLow = item.cred.username.toLowerCase();
        return (
            (nisnLow && nisnLow === qLower) ||
            (userLow && userLow === qLower) ||
            namaLow === qLower ||
            (qLower.length >= 4 && namaLow.includes(qLower))
        );
    });

    if (matches.length === 0) {
        box.innerHTML = `
            <div class="v31-cek-result res-notfound">
                <strong>Data Siswa Tidak Ditemukan</strong>
                <p>Nama atau NISN <strong>"${sisEsc(rawQ)}"</strong> belum terdaftar di kelas mana pun. Silakan hubungi Guru Kelas Anda.</p>
            </div>
        `;
        return;
    }

    if (matches.length > 5) {
        box.innerHTML = `
            <div class="adm-conflict-note">
                Ditemukan ${matches.length} siswa dengan nama mirip. Ketik <strong>Nama Lengkap</strong> atau <strong>NISN</strong> agar hasilnya tepat.
            </div>
        `;
        return;
    }

    box.innerHTML = matches.map((item, idx) => {
        const hasCred = Boolean(item.cred.password && (item.cred.username || item.cred.nisn));
        const loginId = item.cred.username || item.cred.nisn || '-';
        const passId = `v34-pw-${idx}`;

        if (!hasCred) {
            return `
                <div class="v31-cek-result res-pending">
                    <span class="ek-sifat-tag sifat-wajib">⏳ AKUN BELUM DIGENERATE GURU</span>
                    <h4>${sisEsc(item.sw.nama)}</h4>
                    <p>🏫 ${sisEsc(item.namaSekolah)} • <strong>${sisEsc(item.namaKelas)}</strong> ${item.cred.nisn ? '• NISN: ' + sisEsc(item.cred.nisn) : ''}</p>
                    <p style="margin-top:6px;">Data Anda sudah ada di kelas, tetapi Guru Kelas belum menekan tombol <strong>Generate Akun</strong> di menu <strong>1.1 Data Siswa</strong>.</p>
                </div>
            `;
        }

        return `
            <div class="v31-cek-result res-active">
                <span class="rekap-status status-done">✓ AKUN SISWA AKTIF</span>
                <h4>${sisEsc(item.sw.nama)}</h4>
                <p>🏫 ${sisEsc(item.namaSekolah)} • <strong>${sisEsc(item.namaKelas)}</strong> ${item.cred.nisn ? '• NISN: ' + sisEsc(item.cred.nisn) : ''}</p>

                <div class="adm-cred-card" style="margin: 10px 0;">
                    <div class="adm-cred-row">
                        <span>Username</span>
                        <strong>${sisEsc(loginId)}</strong>
                    </div>
                    <div class="adm-cred-row">
                        <span>Password</span>
                        <div class="v34-pw-wrap">
                            <strong id="${passId}" data-real="${sisEsc(item.cred.password)}" data-shown="0">••••••</strong>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="toggleLihatSandiSiswa('${passId}', this)">
                                👁️ Lihat
                            </button>
                        </div>
                    </div>
                </div>

                <div class="v31-cek-actions">
                    <button type="button" class="btn-sm btn-soft-success"
                        onclick="pakaiKredensialKeFormLogin('${encodeURIComponent(loginId)}', '${encodeURIComponent(item.cred.password)}')">
                        ➡️ Pakai untuk Login
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

function toggleLihatSandiSiswa(elId, btn) {
    const el = document.getElementById(elId);
    if (!el) return;
    const isShown = el.dataset.shown === '1';
    if (isShown) {
        el.textContent = '••••••';
        el.dataset.shown = '0';
        if (btn) btn.textContent = '👁️ Lihat';
    } else {
        el.textContent = el.dataset.real || '-';
        el.dataset.shown = '1';
        if (btn) btn.textContent = '🙈 Tutup';
    }
}

window.addEventListener('DOMContentLoaded', () => {
    pasangGuardSubmitLoginSiswaV34();
});
pasangGuardSubmitLoginSiswaV34();