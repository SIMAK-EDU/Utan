/* =========================================================
   TAHAP 31: PENYATUAN LOGIN GURU (KELAS & MAPEL), KEPSEK & SISWA,
   FITUR "CEK AKUN" (NAMA LENGKAP) & PERAPIHAN HALAMAN LOGIN
   ========================================================= */

let unifiedLoginListenerInstalled = false;

// =========================================================
// 1. HELPER DETEKSI PERAN & ELEMEN FORM LOGIN BAWAAN
// =========================================================
function getLoginHostEl() {
    return document.querySelector('.login-card') ||
           document.querySelector('.login-box') ||
           document.getElementById('app');
}

function getMainLoginFormEl() {
    const host = getLoginHostEl();
    if (!host) return null;
    const forms = Array.from(host.querySelectorAll('form'));
    return forms.find(f => !f.closest('#adm-login-modal-root')) || null;
}

function deteksiPeranFormLogin(formEl) {
    const host = getLoginHostEl();
    if (!host) return '';

    // 1. Cek atribut onsubmit pada form (jika menyebut 'guru' / 'kepsek' / 'siswa')
    const onsubmitStr = (formEl?.getAttribute('onsubmit') || '').toLowerCase();
    if (onsubmitStr.includes('kepsek')) return 'kepsek';
    if (onsubmitStr.includes('siswa')) return 'siswa';
    if (onsubmitStr.includes('guru')) return 'guru';

    // 2. Cek hidden input role jika ada
    const roleInput = formEl?.querySelector('input[name="role"], input[id*="role"]');
    if (roleInput && roleInput.value) {
        const v = roleInput.value.toLowerCase();
        if (v.includes('kepsek')) return 'kepsek';
        if (v.includes('siswa')) return 'siswa';
        if (v.includes('guru')) return 'guru';
    }

    // 3. Cek tab/tombol peran yang sedang aktif (.active / .selected / aria-selected)
    const activeTabs = host.querySelectorAll('.active, .selected, [aria-selected="true"]');
    for (const tab of activeTabs) {
        if (tab.closest('#adm-login-ext-bar') || tab.closest('#adm-login-modal-root')) continue;
        const t = (tab.textContent || '').toLowerCase();
        if (t.includes('kepala') || t.includes('kepsek')) return 'kepsek';
        if (t.includes('siswa')) return 'siswa';
        if (t.includes('guru')) return 'guru';
    }

    // 4. Cek teks judul atau tombol submit di dalam kartu login
    const teksHeader = Array.from(host.querySelectorAll('h1, h2, h3, button[type="submit"]'))
        .filter(el => !el.closest('#adm-login-ext-bar') && !el.closest('#adm-login-modal-root'))
        .map(el => (el.textContent || '').toLowerCase())
        .join(' ');

    if (teksHeader.includes('kepala sekolah') || teksHeader.includes('kepsek')) return 'kepsek';
    if (teksHeader.includes('siswa')) return 'siswa';
    if (teksHeader.includes('guru')) return 'guru';

    // 5. Fallback cek query hash URL
    const hash = window.location.hash.toLowerCase();
    if (hash.includes('role=kepsek')) return 'kepsek';
    if (hash.includes('role=siswa')) return 'siswa';
    if (hash.includes('role=guru')) return 'guru';

    return '';
}

function ambilInputUsernamePasswordLogin(formEl) {
    if (!formEl) return { userInput: null, passInput: null };
    const passInput = formEl.querySelector('input[type="password"]');
    const textInputs = Array.from(formEl.querySelectorAll('input[type="text"], input:not([type])'))
        .filter(inp => inp.type !== 'hidden' && inp.type !== 'checkbox' && inp.type !== 'radio');
    const userInput =
        formEl.querySelector('input[id*="user"], input[name*="user"], input[id*="nisn"]') ||
        textInputs[0] ||
        null;

    return { userInput, passInput };
}

// =========================================================
// 2. INTERCEPTOR LOGIN TERPADU (GURU KELAS, GURU MAPEL, KEPSEK, SISWA)
// =========================================================
function pasangInterceptorLoginTerpadu() {
    if (unifiedLoginListenerInstalled) return;
    unifiedLoginListenerInstalled = true;

    document.addEventListener('submit', (event) => {
        const form = event.target;
        if (!form || form.tagName !== 'FORM') return;
        if (!form.closest('#app')) return;
        // Abaikan form modal (Login Admin, Daftar Guru, Cek Akun, dll.)
        if (form.closest('#adm-login-modal-root') || form.closest('.modal-backdrop')) return;

        // Hanya aktif saat berada di halaman Login (belum ada sesi login aktif)
        const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
        if (sess) return;

        const roleTarget = deteksiPeranFormLogin(form);
        if (!['guru', 'kepsek', 'siswa'].includes(roleTarget)) return;

        const { userInput, passInput } = ambilInputUsernamePasswordLogin(form);
        if (!userInput || !passInput) return;

        event.preventDefault();
        event.stopImmediatePropagation();

        prosesLoginPeranTerpadu(roleTarget, userInput.value, passInput.value);
    }, true);
}

function prosesLoginPeranTerpadu(roleTarget, rawUser, rawPass) {
    if (typeof initTenantAndMapelCore === 'function') initTenantAndMapelCore();
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];

    const uname = String(rawUser || '').trim().toLowerCase();
    const pass = String(rawPass || '').trim();

    if (!uname || !pass) {
        showToast('Username dan password wajib diisi.', 'warning');
        return;
    }

    const cfg = typeof getAdminSettingsRingkas === 'function' ? getAdminSettingsRingkas() : { maintenance: false };

    // A. LOGIN GURU (GURU KELAS & GURU MAPEL) atau KEPALA SEKOLAH
    if (roleTarget === 'guru' || roleTarget === 'kepsek') {
        if (cfg.maintenance) {
            showToast('Website sedang dalam Mode Maintenance. Hanya Admin yang dapat masuk saat ini.', 'warning');
            return;
        }

        const akunMatch = users.find(u =>
            u.username &&
            u.username.toLowerCase() === uname &&
            u.password === pass
        );

        if (!akunMatch) {
            // Cek apakah ada akun dengan username sama tapi masih pending / salah sandi
            const byUser = users.find(u => u.username && u.username.toLowerCase() === uname);
            if (byUser && byUser.status === 'pending') {
                showToast('Akun Anda masih menunggu persetujuan Admin.', 'warning');
                return;
            }
            showToast(
                roleTarget === 'guru'
                    ? 'Username atau password Guru tidak cocok. Gunakan tombol "Cek Akun" jika lupa kredensial Anda.'
                    : 'Username atau password Kepala Sekolah tidak cocok.',
                'error'
            );
            return;
        }

        if (akunMatch.role === 'admin') {
            showToast('Akun Administrator silakan masuk melalui tombol "🛡️ Login Admin" di bagian bawah.', 'info');
            return;
        }

        if (akunMatch.role !== roleTarget) {
            const labelAsli = akunMatch.role === 'kepsek' ? 'Kepala Sekolah' : 'Guru';
            showToast(`Akun ini terdaftar sebagai ${labelAsli}. Silakan pindah ke tab Login ${labelAsli}.`, 'warning');
            return;
        }

        if (akunMatch.status === 'pending') {
            showToast('Akun Anda masih menunggu persetujuan Admin sekolah.', 'warning');
            return;
        }
        if (akunMatch.status === 'nonaktif') {
            showToast('Akun ini sedang dinonaktifkan oleh Admin sekolah.', 'error');
            return;
        }

        // Bersihkan status pratinjau / auto-routing sesi sebelumnya
        sessionStorage.removeItem('edusmart_gm_autorouted_for');
        sessionStorage.removeItem('edusmart_portal_siswa_id');
        window._portalSiswaAktif = null;

        const schools = typeof getDaftarSekolahTerdaftar === 'function' ? getDaftarSekolahTerdaftar() : [];
        const schObj = schools.find(s => s.id === akunMatch.schoolId) || schools[0];
        let resolvedClassId = akunMatch.classId || '';

        if (akunMatch.role === 'guru' && akunMatch.subRole !== 'Guru Mapel') {
            // Guru Kelas: kunci ruang data tepat ke rombel miliknya
            let clsObj = typeof getDaftarKelasTerdaftar === 'function'
                ? getDaftarKelasTerdaftar().find(c => c.id === resolvedClassId)
                : null;
            if (!clsObj && schObj && typeof pastikanRombelTersedia === 'function') {
                clsObj = pastikanRombelTersedia(schObj.id, akunMatch.tingkat || akunMatch.kelasDiampu || 'IV', akunMatch.rombel || '', akunMatch.id);
            }
            if (clsObj) {
                resolvedClassId = clsObj.id;
                if (typeof setKonteksKelasAktif === 'function') setKonteksKelasAktif(clsObj.id);
            }
        } else if (schObj && typeof getDaftarKelasTerdaftar === 'function') {
            // Guru Mapel atau Kepsek: arahkan awal ke rombel pertama di sekolahnya (Guru Mapel akan otomatis di-route oleh Tahap 28)
            const firstCls = getDaftarKelasTerdaftar(schObj.id)[0] || getDaftarKelasTerdaftar()[0];
            if (firstCls && typeof setKonteksKelasAktif === 'function') setKonteksKelasAktif(firstCls.id);
        }

        const sessObj = {
            role: akunMatch.role,
            userId: akunMatch.id,
            schoolId: schObj?.id || akunMatch.schoolId || '',
            classId: resolvedClassId,
            nama: akunMatch.nama,
            subRole: akunMatch.subRole || (akunMatch.role === 'kepsek' ? 'Kepala Sekolah' : 'Guru Kelas'),
            kelasDiampu: akunMatch.kelasDiampu || '',
            mapelKode: akunMatch.mapelKode || '',
            mapelDiampu: akunMatch.mapelDiampu || '',
            username: akunMatch.username
        };

        simpanSesiAplikasiUniversal(sessObj);
        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Login Berhasil', 'Autentikasi', `${akunMatch.nama} (${sessObj.subRole})`, sessObj);
        }

        showToast(`Selamat datang, ${akunMatch.nama}!`, 'success');
        navigateTo(akunMatch.role === 'kepsek' ? '/kepsek/dashboard' : '/guru/dashboard');
        return;
    }

    // B. LOGIN SISWA LINTAS KELAS PARALEL (1A, 1B, IV, DST.)
    if (roleTarget === 'siswa') {
        if (cfg.maintenance) {
            showToast('Website sedang dalam Mode Maintenance. Silakan coba kembali nanti.', 'warning');
            return;
        }

        const semuaSiswa = EduDB.get('siswa', []);
        const sw = Array.isArray(semuaSiswa)
            ? semuaSiswa.find(s =>
                ((s.username && s.username.toLowerCase() === uname) || (s.nisn && String(s.nisn).trim().toLowerCase() === uname)) &&
                String(s.password || '').trim() === pass
            )
            : null;

        if (!sw) {
            showToast('Username/NISN atau password siswa tidak cocok.', 'error');
            return;
        }

        const clsId = sw._classId || (typeof getActiveTenantContext === 'function' ? getActiveTenantContext().classId : '');
        if (clsId && typeof setKonteksKelasAktif === 'function') {
            setKonteksKelasAktif(clsId);
        }

        sessionStorage.setItem('edusmart_portal_siswa_id', sw.id);
        window._portalSiswaAktif = sw;

        const sessSiswa = {
            role: 'siswa',
            siswaId: sw.id,
            classId: clsId,
            schoolId: sw._schoolId || '',
            nama: sw.nama,
            username: sw.username || sw.nisn || sw.id,
            nisn: sw.nisn || '-'
        };

        simpanSesiAplikasiUniversal(sessSiswa);
        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Login Siswa', 'Autentikasi', `${sw.nama} masuk ke Portal Siswa`, sessSiswa);
        }

        showToast(`Selamat datang, ${sw.nama}!`, 'success');
        navigateTo('/siswa/dashboard');
    }
}

// =========================================================
// 3. OVERRIDE TAMPILAN LOGIN: TOMBOL ADMIN + TAUTAN "CEK AKUN"
//    + PENYIMPANAN RAPI INFO "AKUN UJI COBA"
// =========================================================
function pasangTombolAdminPadaLogin() {
    if (typeof initTenantAndMapelCore === 'function') initTenantAndMapelCore();
    initAdminUsersIfEmpty();
    pasangInterceptorLoginTerpadu();

    hapusBannerImpersonasiDOM();
    if (typeof hapusBroadcastBannerDOM === 'function') hapusBroadcastBannerDOM();
    if (typeof hapusPitaGuruMapelDOM === 'function') hapusPitaGuruMapelDOM();
    if (typeof hapusPitaPenggantiDOM === 'function') hapusPitaPenggantiDOM();
    if (typeof hentikanObserverRbac === 'function') hentikanObserverRbac();

    document.getElementById('adm-login-ext-bar')?.remove();
    document.getElementById('adm-login-modal-root')?.remove();

    const targetHost = getLoginHostEl();
    if (!targetHost) return;

    // 1. Tombol bawah diringkas khusus untuk Login Admin
    const bar = document.createElement('div');
    bar.id = 'adm-login-ext-bar';
    bar.className = 'adm-login-ext-bar';
    bar.innerHTML = `
        <div class="adm-login-divider"><span>Akses Administrator</span></div>
        <div class="adm-login-ext-btns" style="grid-template-columns: 1fr;">
            <button type="button" class="adm-ext-btn adm-ext-dark" onclick="bukaModalLoginAdminDanStaf()">
                🛡️ Login Admin
            </button>
        </div>
    `;
    targetHost.appendChild(bar);

    const modalRoot = document.createElement('div');
    modalRoot.id = 'adm-login-modal-root';
    document.getElementById('app')?.appendChild(modalRoot);

    // 2. Sinkronkan tombol Daftar Akun, Cek Akun, dan lipatan info Akun Uji Coba
    sinkronElemenLoginGuruV2();
    setTimeout(sinkronElemenLoginGuruV2, 80);

    if (!targetHost.dataset.v31LoginWatch) {
        targetHost.dataset.v31LoginWatch = '1';
        targetHost.addEventListener('click', (e) => {
            if (e.target.closest('#adm-login-modal-root') || e.target.closest('#adm-login-ext-bar')) return;
            setTimeout(sinkronElemenLoginGuruV2, 65);
        });
    }
}

function sinkronElemenLoginGuruV2() {
    const loginHost = getLoginHostEl();
    if (!loginHost) return;

    const formEl = getMainLoginFormEl();
    const roleAktif = deteksiPeranFormLogin(formEl);

    // A. Tetap sambungkan tombol "Daftar Akun" bawaan ke modal pendaftaran cerdas Tahap 27
    if (typeof hubungkanTombolDaftarGuruBawaan === 'function') {
        hubungkanTombolDaftarGuruBawaan();
    }

    // B. Pasang atau sembunyikan tautan "🔍 Cek Akun" khusus di menu Login Guru
    pasangTautanCekAkunDiLoginGuru(loginHost, formEl, roleAktif);

    // C. Simpan rapi teks "Akun Uji Coba" ke dalam lipatan (accordion) agar tampilan tetap bersih
    rapikanInfoAkunUjiCobaDiLogin(loginHost);
}

function pasangTautanCekAkunDiLoginGuru(loginHost, formEl, roleAktif) {
    // Jika sedang bukan di Login Guru (misal Siswa / Kepsek), sembunyikan tombol Cek Akun
    const existingBtn = document.getElementById('v31-cek-akun-btn');
    const existingWrap = document.getElementById('v31-cek-akun-wrap');

    if (roleAktif !== 'guru') {
        if (existingBtn) existingBtn.remove();
        if (existingWrap) existingWrap.remove();
        return;
    }

    // Cari tombol/tautan "Daftar Akun" bawaan yang sudah diikat oleh Tahap 27
    const daftarEl = loginHost.querySelector('[data-v27-daftar-bound="1"]');

    if (daftarEl && daftarEl.style.display !== 'none' && daftarEl.parentElement) {
        if (existingWrap) existingWrap.remove();
        if (existingBtn) return;

        const btn = document.createElement('button');
        btn.id = 'v31-cek-akun-btn';
        btn.type = 'button';
        btn.className = 'v31-cek-akun-inline';
        btn.innerHTML = '🔍 Cek Akun';
        btn.title = 'Lihat status persetujuan, Username & Password berdasarkan Nama Lengkap Anda';
        btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            bukaModalCekAkunGuru();
        });

        daftarEl.insertAdjacentElement('afterend', btn);
        return;
    }

    // Jika tautan "Daftar Akun" sedang disembunyikan Admin (atau belum ketemu), tempatkan tepat di bawah kolom password
    if (existingBtn) existingBtn.remove();
    if (existingWrap) return;

    const { passInput } = ambilInputUsernamePasswordLogin(formEl);
    const anchor = passInput?.closest('.form-group') || passInput?.parentElement || formEl;
    if (!anchor) return;

    const wrap = document.createElement('div');
    wrap.id = 'v31-cek-akun-wrap';
    wrap.className = 'v31-cek-akun-row';
    wrap.innerHTML = `
        <span>Sudah pernah mendaftar?</span>
        <button type="button" class="v31-cek-akun-inline" onclick="bukaModalCekAkunGuru()">
            🔍 Cek Akun (Username & Password)
        </button>
    `;

    if (anchor === formEl) {
        formEl.appendChild(wrap);
    } else {
        anchor.insertAdjacentElement('afterend', wrap);
    }
}

// Menyimpan teks "Akun Uji Coba" bawaan secara rapi di dalam lipatan 1-klik (tidak dihapus, tapi tidak mengganggu)
function rapikanInfoAkunUjiCobaDiLogin(loginHost) {
    if (!loginHost) return;
    if (loginHost.querySelector('.v31-demo-accordion')) return;

    const kandidat = Array.from(loginHost.querySelectorAll('div, p, small, aside'))
        .filter(el =>
            !el.closest('#adm-login-ext-bar') &&
            !el.closest('#adm-login-modal-root') &&
            !el.closest('.v31-demo-accordion') &&
            !el.querySelector('form, input, button[type="submit"]')
        );

    // Pilih elemen terdalam yang berisi teks "uji coba" atau "akun demo"
    const cocok = kandidat.filter(el => {
        const txt = (el.textContent || '').toLowerCase();
        return txt.includes('uji coba') || txt.includes('akun demo');
    });
    if (cocok.length === 0) return;

    const target = cocok[cocok.length - 1];
    const details = document.createElement('details');
    details.className = 'v31-demo-accordion';

    const summary = document.createElement('summary');
    summary.textContent = '💡 Info Akun Uji Coba';
    details.appendChild(summary);

    const body = document.createElement('div');
    body.className = 'v31-demo-accordion-body';
    target.parentNode.insertBefore(details, target);
    body.appendChild(target);
    details.appendChild(body);
}

// =========================================================
// 4. OVERRIDE MODAL LOGIN ADMIN (FOKUS ADMINISTRATOR)
// =========================================================
function bukaModalLoginAdminDanStaf() {
    let root = document.getElementById('adm-login-modal-root');
    if (!root) {
        root = document.createElement('div');
        root.id = 'adm-login-modal-root';
        document.getElementById('app')?.appendChild(root);
    }

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalLoginExt()">
            <div class="modal-box adm-modal-compact" style="max-width: 420px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#e2e8f0; color:#0f172a;">PUSAT KENDALI SISTEM</span>
                        <h3>🛡️ Login Administrator</h3>
                        <p>Khusus Administrator pengelola akun, sekolah, halaman, dan database. (Guru & Kepsek silakan login langsung dari menu utama).</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalLoginExt()">✕</button>
                </div>

                <form onsubmit="prosesLoginAdminDanStaf(event)">
                    <div class="form-group">
                        <label for="adm-in-user">Username Admin</label>
                        <input type="text" id="adm-in-user" class="form-control" placeholder="Contoh: admin" required autofocus>
                    </div>
                    <div class="form-group">
                        <label for="adm-in-pass">Password Admin</label>
                        <input type="password" id="adm-in-pass" class="form-control" placeholder="Masukkan password" required>
                    </div>

                    <details class="v31-demo-accordion" style="margin-bottom: 10px;">
                        <summary>💡 Default Admin Awal</summary>
                        <div class="v31-demo-accordion-body">
                            Username: <code>admin</code> • Password: <code>admin123</code> (dapat diubah di Manajemen Akun).
                        </div>
                    </details>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalLoginExt()">Batal</button>
                        <button type="submit" class="btn btn-primary">Masuk Panel Admin →</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

// =========================================================
// 5. FITUR "CEK AKUN" BERDASARKAN NAMA LENGKAP GURU
// =========================================================
function normalisasiNamaUntukCekAkun(teks = '', buangGelar = false) {
    let s = String(teks || '')
        .toLowerCase()
        .replace(/[.,'"`]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();

    if (buangGelar) {
        // Buang sapaan & gelar umum pendidikan agar pencocokan tetap akurat walau guru tidak mengetik gelar
        s = s
            .replace(/^(ibu|bapak|pak|bu|ustadz|ustadzah|drs|dra|dr|h|hj)\s+/g, '')
            .replace(/\b(s\s*pd\s*sd|s\s*pd\s*i|s\s*pd|m\s*pd|s\s*ag|s\s*si|s\s*kom|s\s*or|gr|m\s*si|se)\b/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }
    return s;
}

function bukaModalCekAkunGuru() {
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
                        <span class="shortcut-tag" style="background:#dbeafe; color:#1e40af;">VERIFIKASI KREDENSIAL GURU</span>
                        <h3>🔍 Cek Akun Guru</h3>
                        <p>Masukkan <strong>Nama Lengkap</strong> yang sebelumnya Anda daftarkan untuk melihat status persetujuan serta Username & Password login Anda.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalLoginExt()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="prosesCekAkunGuru(event)">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="cek-akun-nama-in">Nama Lengkap Sesuai Pendaftaran *</label>
                            <div style="display:flex; gap:8px;">
                                <input type="text" id="cek-akun-nama-in" class="form-control"
                                    placeholder="Contoh: Ibu Kamariah, S.Pd"
                                    autocomplete="off" required autofocus>
                                <button type="submit" class="btn btn-primary" style="white-space:nowrap;">
                                    🔍 Cari
                                </button>
                            </div>
                            <span class="field-hint">Penulisan huruf besar/kecil maupun titik koma gelar otomatis disesuaikan.</span>
                        </div>

                        <div id="cek-akun-hasil-box">
                            <div class="v31-cek-empty">
                                Ketik nama lengkap Anda di atas lalu tekan <strong>Cari</strong>.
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

function prosesCekAkunGuru(event) {
    event.preventDefault();
    const rawQuery = (document.getElementById('cek-akun-nama-in')?.value || '').trim();
    const box = document.getElementById('cek-akun-hasil-box');
    if (!box) return;

    const qFull = normalisasiNamaUntukCekAkun(rawQuery, false);
    const qInti = normalisasiNamaUntukCekAkun(rawQuery, true);

    if (qInti.replace(/\s+/g, '').length < 4) {
        box.innerHTML = `
            <div class="adm-conflict-note">
                ⚠️ Masukkan <strong>Nama Lengkap</strong> minimal 4 huruf agar sistem dapat menemukan akun Anda dengan tepat.
            </div>
        `;
        return;
    }

    const users = initAdminUsersIfEmpty().filter(u => u.role === 'guru' || u.role === 'kepsek');
    const schools = typeof getDaftarSekolahTerdaftar === 'function' ? getDaftarSekolahTerdaftar() : [];

    // 1. Utamakan kecocokan persis (dengan atau tanpa gelar)
    let matches = users.filter(u => {
        const uFull = normalisasiNamaUntukCekAkun(u.nama, false);
        const uInti = normalisasiNamaUntukCekAkun(u.nama, true);
        return uFull === qFull || uInti === qInti;
    });

    // 2. Jika belum ketemu, cari yang semua kata inputnya terkandung dalam nama lengkap (minimal 2 kata / 6 karakter)
    if (matches.length === 0 && qInti.length >= 6) {
        const tokens = qInti.split(' ').filter(t => t.length >= 2);
        matches = users.filter(u => {
            const uFull = normalisasiNamaUntukCekAkun(u.nama, false);
            return tokens.length > 0 && tokens.every(tk => uFull.includes(tk));
        });
    }

    if (matches.length === 0) {
        const regAktif = typeof isPendaftaranMandiriAktif === 'function' && isPendaftaranMandiriAktif();
        box.innerHTML = `
            <div class="v31-cek-result res-notfound">
                <strong>Akun Tidak Ditemukan</strong>
                <p>Nama <strong>"${escapeHtml(rawQuery)}"</strong> belum terdaftar di sistem. Periksa kembali ejaan nama lengkap Anda atau ajukan pendaftaran akun baru.</p>
                ${regAktif ? `
                    <button type="button" class="btn-sm btn-soft-primary" style="margin-top:8px;" onclick="bukaModalDaftarGuruMandiri()">
                        📝 Daftar Akun Guru Baru →
                    </button>
                ` : ''}
            </div>
        `;
        return;
    }

    // Jika ada lebih dari 1 nama sangat mirip, minta nama lebih spesifik (kecuali maksimal 3 hasil)
    if (matches.length > 3) {
        box.innerHTML = `
            <div class="adm-conflict-note">
                Ditemukan beberapa nama yang mirip (${matches.length} akun). Ketik <strong>Nama Lengkap beserta gelar</strong> Anda agar hasilnya spesifik.
            </div>
        `;
        return;
    }

    box.innerHTML = matches.map((u, idx) => {
        const sch = schools.find(s => s.id === u.schoolId);
        const namaSekolah = sch ? sch.nama : (u.sekolah || '-');
        const infoTugas = u.role === 'kepsek'
            ? 'Kepala Sekolah'
            : (u.subRole === 'Guru Mapel'
                ? `Guru Mapel • ${u.mapelDiampu || '-'}`
                : `Guru Kelas • ${typeof formatLabelKelasLengkap === 'function' ? formatLabelKelasLengkap(u.tingkat || u.kelasDiampu || 'IV', u.rombel || '') : ('Kelas ' + (u.kelasDiampu || '-'))}`);

        if (u.status === 'pending') {
            return `
                <div class="v31-cek-result res-pending">
                    <span class="ek-sifat-tag sifat-wajib">⏳ MENUNGGU PERSETUJUAN ADMIN</span>
                    <h4>${escapeHtml(u.nama)}</h4>
                    <p>🏫 ${escapeHtml(namaSekolah)} • ${escapeHtml(infoTugas)}</p>
                    <p style="margin-top:6px;">Pendaftaran Anda sudah masuk pada <strong>${formatTanggalIndo((u.createdAt || '').slice(0, 10))}</strong>. Hubungi Administrator sekolah untuk persetujuan dan penerbitan Username & Password.</p>
                </div>
            `;
        }

        if (u.status === 'nonaktif') {
            return `
                <div class="v31-cek-result res-disabled">
                    <span class="rekap-status adm-st-off">🔒 AKUN DINONAKTIFKAN</span>
                    <h4>${escapeHtml(u.nama)}</h4>
                    <p>🏫 ${escapeHtml(namaSekolah)} • ${escapeHtml(infoTugas)}</p>
                    <p style="margin-top:6px;">Akun ini sedang dibekukan sementara oleh Administrator sekolah.</p>
                </div>
            `;
        }

        const safeUser = escapeHtml(u.username || '');
        const safePass = escapeHtml(u.password || '');
        const teksCopyId = `v31-copy-txt-${idx}`;

        return `
            <div class="v31-cek-result res-active">
                <span class="rekap-status status-done">✓ AKUN AKTIF & SIAP LOGIN</span>
                <h4>${escapeHtml(u.nama)}</h4>
                <p>🏫 ${escapeHtml(namaSekolah)} • <strong>${escapeHtml(infoTugas)}</strong></p>

                <div class="adm-cred-card" style="margin: 10px 0;">
                    <div class="adm-cred-row"><span>Username</span><strong>${safeUser}</strong></div>
                    <div class="adm-cred-row"><span>Password</span><strong>${safePass}</strong></div>
                </div>

                <textarea id="${teksCopyId}" style="position:absolute; left:-9999px;">AKUN GURU\nNama: ${escapeHtml(u.nama)}\nSekolah: ${escapeHtml(namaSekolah)}\nUsername: ${safeUser}\nPassword: ${safePass}</textarea>

                <div class="v31-cek-actions">
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="salinHasilCekAkun('${teksCopyId}')">
                        📋 Salin
                    </button>
                    <button type="button" class="btn-sm btn-soft-success"
                        onclick="pakaiKredensialKeFormLogin('${encodeURIComponent(u.username || '')}', '${encodeURIComponent(u.password || '')}')">
                        ➡️ Pakai untuk Login
                    </button>
                </div>
            </div>
        `;
    }).join('');
}

async function salinHasilCekAkun(textareaId) {
    const el = document.getElementById(textareaId);
    if (!el) return;
    try {
        await navigator.clipboard.writeText(el.value);
    } catch (e) {
        el.select();
        document.execCommand('copy');
    }
    showToast('✓ Username & Password berhasil disalin!', 'success');
}

function pakaiKredensialKeFormLogin(encUser, encPass) {
    const uname = decodeURIComponent(encUser || '');
    const pass = decodeURIComponent(encPass || '');
    const formEl = getMainLoginFormEl();
    const { userInput, passInput } = ambilInputUsernamePasswordLogin(formEl);

    tutupModalLoginExt();

    if (userInput && passInput) {
        userInput.value = uname;
        passInput.value = pass;
        userInput.dispatchEvent(new Event('input', { bubbles: true }));
        passInput.dispatchEvent(new Event('input', { bubbles: true }));
        formEl.querySelector('button[type="submit"]')?.focus();
        showToast('✓ Username & Password terisi otomatis! Klik tombol Masuk untuk login.', 'success');
    } else {
        showToast(`Username: ${uname} | Password: ${pass}`, 'info');
    }
}