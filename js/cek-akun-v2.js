/* =========================================================
   TAHAP 35: FITUR "CEK AKUN" PROFESIONAL (NPSN/KODE + NAMA),
   AUTO-CLAIM LOGIN PERTAMA, VISUAL STEPPER, AUTO-HIDE 15 DETIK,
   RATE LIMITER 5x/30d & KEBIJAKAN PANEL ADMIN
   ========================================================= */

const CEK35_FAIL_KEY = 'edusmart_cek35_fail_count';
const CEK35_LOCK_KEY = 'edusmart_cek35_lock_until';
const CEK35_MAX_FAIL = 5;
const CEK35_LOCK_SECONDS = 30;
const CEK35_AUTOHIDE_SECONDS = 15;

let cek35LockTimer = null;
const cek35AutoHideTimers = new Map();

function esc35(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function sensorSandi35(pw = '') {
    const s = String(pw || '');
    if (s.length <= 2) return '••••••';
    return `${s[0]}${'•'.repeat(Math.max(4, s.length - 2))}${s[s.length - 1]}`;
}

function normNamaCek35(teks = '', buangGelar = false) {
    if (typeof normalisasiNamaUntukCekAkun === 'function') {
        return normalisasiNamaUntukCekAkun(teks, buangGelar);
    }
    let s = String(teks || '').toLowerCase().replace(/[.,'"`]/g, ' ').replace(/\s+/g, ' ').trim();
    if (buangGelar) {
        s = s
            .replace(/^(ibu|bapak|pak|bu|ustadz|ustadzah|drs|dra|dr|h|hj)\s+/g, '')
            .replace(/\b(s\s*pd\s*sd|s\s*pd\s*i|s\s*pd|m\s*pd|s\s*ag|s\s*si|s\s*kom|s\s*or|gr|m\s*si|se)\b/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }
    return s;
}

// =========================================================
// 1. KEBIJAKAN CEK AKUN DI PANEL ADMIN ('auto_claim' | 'open' | 'strict')
// =========================================================
function getKebijakanCekAkun() {
    const cfg = EduDB.get('admin_settings', {}) || {};
    const mode = cfg.cekAkunMode || 'auto_claim';
    return ['auto_claim', 'open', 'strict'].includes(mode) ? mode : 'auto_claim';
}

function setKebijakanCekAkun(mode) {
    if (!['auto_claim', 'open', 'strict'].includes(mode)) return;
    const cfg = typeof getAdminSettingsLengkap === 'function'
        ? getAdminSettingsLengkap()
        : (EduDB.get('admin_settings', {}) || {});
    cfg.cekAkunMode = mode;
    EduDB.set('admin_settings', cfg);

    const labelMap = {
        auto_claim: 'Auto-Claim (Buka 1x s.d. Login Pertama)',
        open: 'Masa Sosialisasi (Selalu Bisa Dilihat 15d)',
        strict: 'Mode Ketat (Sandi Selalu Tersensor)'
    };

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Ubah Kebijakan Cek Akun', 'Keamanan & Akses', `Kebijakan Cek Akun: ${labelMap[mode]}`);
    }
    showToast(`✓ Kebijakan Cek Akun diubah ke: ${labelMap[mode]}`, 'success');
    if (typeof renderAdminAkunPage === 'function') renderAdminAkunPage();
}

// Buka ulang akses klaim 1x secara manual dari Panel Admin atau otomatis saat reset sandi
function tandaiGuruSudahLoginPertama(userId) {
    if (!userId) return;
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const idx = users.findIndex(u => u.id === userId);
    if (idx === -1) return;

    const now = new Date().toISOString();
    users[idx].sudahLoginPertama = true;
    users[idx].claimedAt = users[idx].claimedAt || now;
    users[idx].lastLoginAt = now;
    EduDB.set('admin_users', users);
}

// =========================================================
// 2. HOOK AMAN (ANTI-HOISTING): AUTO-CLAIM SAAT LOGIN PERTAMA
//    & AUTO-REOPEN SAAT ADMIN MERESET/MENGUBAH SANDI
// =========================================================
if (
    typeof window._origLoginPeranV35 === 'undefined' &&
    typeof window.prosesLoginPeranTerpadu === 'function' &&
    !window.prosesLoginPeranTerpadu._isV35Wrapper
) {
    window._origLoginPeranV35 = window.prosesLoginPeranTerpadu;
}

window.prosesLoginPeranTerpadu = function (roleTarget, rawUser, rawPass) {
    const res = typeof window._origLoginPeranV35 === 'function'
        ? window._origLoginPeranV35(roleTarget, rawUser, rawPass)
        : undefined;

    if (roleTarget === 'guru' || roleTarget === 'kepsek') {
        const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
        if (sess && sess.role === roleTarget && sess.userId && !sess.impersonatedByAdmin) {
            tandaiGuruSudahLoginPertama(sess.userId);
        }
    }
    return res;
};
window.prosesLoginPeranTerpadu._isV35Wrapper = true;

if (
    typeof window._origSimpanStafV35 === 'undefined' &&
    typeof window.simpanAkunStafAdmin === 'function' &&
    !window.simpanAkunStafAdmin._isV35Wrapper
) {
    window._origSimpanStafV35 = window.simpanAkunStafAdmin;
}

window.simpanAkunStafAdmin = function (event, editId) {
    let oldPass = null;
    if (editId && typeof initAdminUsersIfEmpty === 'function') {
        const lama = initAdminUsersIfEmpty().find(u => u.id === editId);
        if (lama) oldPass = lama.password;
    }

    const res = typeof window._origSimpanStafV35 === 'function'
        ? window._origSimpanStafV35(event, editId)
        : undefined;

    // Jika Admin mengubah/mereset sandi akun, buka lagi kesempatan Cek Akun 1x (Auto-Claim reset)
    if (editId && oldPass !== null && typeof initAdminUsersIfEmpty === 'function') {
        const users = initAdminUsersIfEmpty();
        const idx = users.findIndex(u => u.id === editId);
        if (idx !== -1 && users[idx].password !== oldPass) {
            users[idx].sudahLoginPertama = false;
            users[idx].claimedAt = null;
            EduDB.set('admin_users', users);
            showToast(`🔓 Sandi baru "${users[idx].nama}" kini dapat diambil 1x lewat fitur Cek Akun.`, 'info');
        }
    }
    return res;
};
window.simpanAkunStafAdmin._isV35Wrapper = true;

if (
    typeof window._origRenderAdminAkunV35 === 'undefined' &&
    typeof window.renderAdminAkunPage === 'function' &&
    !window.renderAdminAkunPage._isV35Wrapper
) {
    window._origRenderAdminAkunV35 = window.renderAdminAkunPage;
}

window.renderAdminAkunPage = function (params = {}) {
    const res = typeof window._origRenderAdminAkunV35 === 'function'
        ? window._origRenderAdminAkunV35(params)
        : undefined;
    setTimeout(sisipkanBarKebijakanCekAkunAdmin, 30);
    return res;
};
window.renderAdminAkunPage._isV35Wrapper = true;

if (
    typeof window._origTutupModalLoginExtV35 === 'undefined' &&
    typeof window.tutupModalLoginExt === 'function' &&
    !window.tutupModalLoginExt._isV35Wrapper
) {
    window._origTutupModalLoginExtV35 = window.tutupModalLoginExt;
}

window.tutupModalLoginExt = function () {
    bersihkanTimerCek35();
    if (typeof window._origTutupModalLoginExtV35 === 'function') {
        window._origTutupModalLoginExtV35();
    } else {
        const root = document.getElementById('adm-login-modal-root');
        if (root) root.innerHTML = '';
    }
};
window.tutupModalLoginExt._isV35Wrapper = true;

// Sisipkan kartu kendali Kebijakan Cek Akun tepat di bawah sakelar Pendaftaran Mandiri pada Panel Admin
function sisipkanBarKebijakanCekAkunAdmin() {
    const regBar = document.querySelector('.adm-reg-toggle-bar');
    if (!regBar || document.getElementById('adm-cek35-policy-bar')) return;

    const mode = getKebijakanCekAkun();
    const deskripsiMap = {
        auto_claim: 'Sandi tampil di Cek Akun <strong>1x sampai guru berhasil login pertama</strong>, lalu terkunci tersensor otomatis agar aman dari siswa.',
        open: 'Cocok saat awal peluncuran: sandi selalu dapat dibuka lewat tombol <strong>Lihat (15 detik)</strong> dengan verifikasi NPSN + Nama.',
        strict: 'Keamanan maksimal: Cek Akun hanya menampilkan <strong>Status + Username</strong>; sandi selalu tersensor dan hanya bisa direset Admin.'
    };

    const bar = document.createElement('section');
    bar.id = 'adm-cek35-policy-bar';
    bar.className = 'panel-card cek35-policy-bar';
    bar.innerHTML = `
        <div class="cek35-policy-inner">
            <div>
                <strong>🔐 Kebijakan Fitur "Cek Akun" Guru (Verifikasi NPSN + Nama)</strong>
                <p>${deskripsiMap[mode]}</p>
            </div>
            <div class="cek35-policy-btns" role="group" aria-label="Pilih Kebijakan Cek Akun">
                <button type="button" class="cek35-pol-btn ${mode === 'auto_claim' ? 'active' : ''}"
                    onclick="setKebijakanCekAkun('auto_claim')">
                    🛡️ Auto-Claim
                </button>
                <button type="button" class="cek35-pol-btn ${mode === 'open' ? 'active' : ''}"
                    onclick="setKebijakanCekAkun('open')">
                    📢 Sosialisasi
                </button>
                <button type="button" class="cek35-pol-btn ${mode === 'strict' ? 'active' : ''}"
                    onclick="setKebijakanCekAkun('strict')">
                    🔒 Mode Ketat
                </button>
            </div>
        </div>
    `;
    regBar.insertAdjacentElement('afterend', bar);
}

// =========================================================
// 3. RATE LIMITER (ANTI-TEBAK 5x GAGAL -> KUNCI 30 DETIK)
// =========================================================
function getSisaDetikKunciCek35() {
    const until = Number(sessionStorage.getItem(CEK35_LOCK_KEY) || 0);
    const diff = Math.ceil((until - Date.now()) / 1000);
    return diff > 0 ? diff : 0;
}

function catatKegagalanCek35() {
    const nextFail = Number(sessionStorage.getItem(CEK35_FAIL_KEY) || 0) + 1;
    if (nextFail >= CEK35_MAX_FAIL) {
        sessionStorage.setItem(CEK35_FAIL_KEY, '0');
        sessionStorage.setItem(CEK35_LOCK_KEY, String(Date.now() + CEK35_LOCK_SECONDS * 1000));
        return { locked: true, sisaPercobaan: 0, sisaDetik: CEK35_LOCK_SECONDS };
    }
    sessionStorage.setItem(CEK35_FAIL_KEY, String(nextFail));
    return { locked: false, sisaPercobaan: CEK35_MAX_FAIL - nextFail, sisaDetik: 0 };
}

function resetKegagalanCek35() {
    sessionStorage.removeItem(CEK35_FAIL_KEY);
    sessionStorage.removeItem(CEK35_LOCK_KEY);
}

function bersihkanTimerCek35() {
    if (cek35LockTimer) {
        clearInterval(cek35LockTimer);
        cek35LockTimer = null;
    }
    cek35AutoHideTimers.forEach(t => clearInterval(t));
    cek35AutoHideTimers.clear();
}

function jalankanHitungMundurKunciCek35() {
    if (cek35LockTimer) {
        clearInterval(cek35LockTimer);
        cek35LockTimer = null;
    }

    const updateUI = () => {
        const sisa = getSisaDetikKunciCek35();
        const btn = document.getElementById('cek35-submit-btn');
        const warn = document.getElementById('cek35-lock-banner');

        if (sisa <= 0) {
            if (cek35LockTimer) {
                clearInterval(cek35LockTimer);
                cek35LockTimer = null;
            }
            if (btn) {
                btn.disabled = false;
                btn.textContent = '🔍 Verifikasi & Cek Akun';
            }
            if (warn) warn.innerHTML = '';
            return;
        }

        if (btn) {
            btn.disabled = true;
            btn.textContent = `⏳ Tunggu ${sisa}d`;
        }
        if (warn) {
            warn.innerHTML = `
                <div class="adm-conflict-note" style="margin-bottom:10px;">
                    🛡️ Terlalu banyak percobaan tidak cocok. Pencarian dikunci sementara selama <strong>${sisa} detik</strong> untuk keamanan akun.
                </div>
            `;
        }
    };

    updateUI();
    if (getSisaDetikKunciCek35() > 0) {
        cek35LockTimer = setInterval(updateUI, 1000);
    }
}

// =========================================================
// 4. OVERRIDE MODAL "CEK AKUN GURU" (VERIFIKASI NPSN + NAMA)
// =========================================================
window.bukaModalCekAkunGuru = function () {
    bersihkanTimerCek35();

    let root = document.getElementById('adm-login-modal-root');
    if (!root) {
        root = document.createElement('div');
        root.id = 'adm-login-modal-root';
        document.getElementById('app')?.appendChild(root);
    }

    const mode = getKebijakanCekAkun();
    const badgeMode = mode === 'strict'
        ? 'MODE KETAT • STATUS & USERNAME'
        : (mode === 'open' ? 'VERIFIKASI 2 LAPIS • MASA SOSIALISASI' : 'VERIFIKASI 2 LAPIS • AUTO-CLAIM AMAN');

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalLoginExt()">
            <div class="modal-box adm-modal-compact" style="max-width: 520px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#dbeafe; color:#1e40af;">${badgeMode}</span>
                        <h3>🔍 Cek Akun Guru</h3>
                        <p>Masukkan <strong>NPSN Sekolah</strong> (atau <strong>Kode Gabung</strong>) dan <strong>Nama Lengkap</strong> yang Anda daftarkan untuk mengecek status & kredensial login.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalLoginExt()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="prosesCekAkunGuruV35(event)">
                    <div class="adm-modal-scroll">
                        <div id="cek35-lock-banner"></div>

                        <div class="form-grid-2">
                            <div class="form-group">
                                <label for="cek35-npsn">NPSN / Kode Gabung Sekolah *</label>
                                <input type="text" id="cek35-npsn" class="form-control"
                                    placeholder="Contoh: 50200001 / SDN-416"
                                    autocomplete="off" required autofocus>
                            </div>

                            <div class="form-group">
                                <label for="cek35-nama">Nama Lengkap Pendaftaran *</label>
                                <input type="text" id="cek35-nama" class="form-control"
                                    placeholder="Contoh: Ibu Kamariah, S.Pd"
                                    autocomplete="off" required>
                            </div>
                        </div>

                        <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:12px; flex-wrap:wrap;">
                            <span class="field-hint" style="margin:0;">Huruf besar/kecil & titik koma gelar otomatis disesuaikan.</span>
                            <button type="submit" id="cek35-submit-btn" class="btn btn-primary" style="padding: 8px 16px;">
                                🔍 Verifikasi & Cek Akun
                            </button>
                        </div>

                        <div id="cek-akun-hasil-box">
                            <div class="v31-cek-empty">
                                Isi <strong>NPSN / Kode Gabung Sekolah</strong> dan <strong>Nama Lengkap</strong> Anda di atas, lalu klik <strong>Verifikasi & Cek Akun</strong>.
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

    jalankanHitungMundurKunciCek35();
};

// =========================================================
// 5. MESIN VERIFIKASI NPSN + NAMA & TAMPILAN VISUAL STEPPER
// =========================================================
function buatVisualStepperCek35(status) {
    const s1 = 'is-done';
    const s2 = status === 'pending' ? 'is-current' : 'is-done';
    const s3 = status === 'aktif' ? 'is-done' : (status === 'nonaktif' ? 'is-blocked' : 'is-wait');
    const lbl3 = status === 'nonaktif' ? 'Dinonaktifkan' : 'Akun Aktif';

    return `
        <div class="cek35-stepper" aria-label="Status Pendaftaran Akun">
            <div class="cek35-step ${s1}">
                <span class="cek35-step-num">✓</span>
                <small>Pendaftaran Masuk</small>
            </div>
            <div class="cek35-step-line ${status !== 'pending' ? 'is-done' : ''}"></div>
            <div class="cek35-step ${s2}">
                <span class="cek35-step-num">${status === 'pending' ? '2' : '✓'}</span>
                <small>Verifikasi Admin</small>
            </div>
            <div class="cek35-step-line ${status === 'aktif' ? 'is-done' : ''}"></div>
            <div class="cek35-step ${s3}">
                <span class="cek35-step-num">${status === 'aktif' ? '✓' : (status === 'nonaktif' ? '!' : '3')}</span>
                <small>${lbl3}</small>
            </div>
        </div>
    `;
}

function prosesCekAkunGuruV35(event) {
    event.preventDefault();

    const sisaKunci = getSisaDetikKunciCek35();
    if (sisaKunci > 0) {
        jalankanHitungMundurKunciCek35();
        return;
    }

    const rawKodeSekolah = (document.getElementById('cek35-npsn')?.value || '').trim();
    const rawNama = (document.getElementById('cek35-nama')?.value || '').trim();
    const box = document.getElementById('cek-akun-hasil-box');
    if (!box) return;

    const cleanNpsn = rawKodeSekolah.replace(/[^0-9]/g, '');
    const cleanJoin = rawKodeSekolah.toLowerCase().replace(/[^a-z0-9]/g, '');
    const qFull = normNamaCek35(rawNama, false);
    const qInti = normNamaCek35(rawNama, true);

    if (rawKodeSekolah.length < 4 || qInti.replace(/\s+/g, '').length < 4) {
        box.innerHTML = `
            <div class="adm-conflict-note">
                ⚠️ Masukkan <strong>NPSN / Kode Gabung Sekolah</strong> dan <strong>Nama Lengkap</strong> minimal 4 huruf agar verifikasi akurat.
            </div>
        `;
        return;
    }

    const schools = typeof getDaftarSekolahTerdaftar === 'function' ? getDaftarSekolahTerdaftar() : [];
    const allUsers = (typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [])
        .filter(u => u.role === 'guru' || u.role === 'kepsek');

    // 1. Cocokkan Sekolah berdasarkan NPSN atau Kode Gabung
    const matchedSchool = schools.find(s => {
        const sNpsn = String(s.npsn || '').replace(/[^0-9]/g, '');
        const sJoin = String(s.joinCode || '').toLowerCase().replace(/[^a-z0-9]/g, '');
        return (cleanNpsn.length >= 6 && sNpsn === cleanNpsn) || (cleanJoin && sJoin === cleanJoin);
    }) || null;

    // 2. Saring pengguna milik sekolah tersebut (termasuk pendaftar sekolah baru yang pendingNpsn-nya cocok)
    let kandidatSekolah = [];
    if (matchedSchool) {
        kandidatSekolah = allUsers.filter(u =>
            u.schoolId === matchedSchool.id ||
            (u.pendingNpsn && String(u.pendingNpsn).replace(/[^0-9]/g, '') === String(matchedSchool.npsn))
        );
    } else if (cleanNpsn.length >= 6) {
        kandidatSekolah = allUsers.filter(u =>
            u.pendingNpsn && String(u.pendingNpsn).replace(/[^0-9]/g, '') === cleanNpsn
        );
    }

    if (kandidatSekolah.length === 0) {
        const failInfo = catatKegagalanCek35();
        box.innerHTML = `
            <div class="v31-cek-result res-notfound">
                <strong>NPSN / Kode Gabung Sekolah Tidak Ditemukan</strong>
                <p>Kode <strong>"${esc35(rawKodeSekolah)}"</strong> belum terdaftar pada sekolah mana pun. Pastikan NPSN 8 digit atau Kode Gabung dari Admin sudah benar.</p>
                ${!failInfo.locked ? `<p class="cek35-attempt-note">Sisa percobaan sebelum jeda keamanan: <strong>${failInfo.sisaPercobaan}x</strong></p>` : ''}
            </div>
        `;
        if (failInfo.locked) jalankanHitungMundurKunciCek35();
        return;
    }

    // 3. Cocokkan Nama Lengkap di dalam sekolah yang sudah terverifikasi
    let matches = kandidatSekolah.filter(u => {
        const uFull = normNamaCek35(u.nama, false);
        const uInti = normNamaCek35(u.nama, true);
        return uFull === qFull || uInti === qInti;
    });

    if (matches.length === 0 && qInti.length >= 6) {
        const tokens = qInti.split(' ').filter(t => t.length >= 2);
        matches = kandidatSekolah.filter(u => {
            const uFull = normNamaCek35(u.nama, false);
            return tokens.length > 0 && tokens.every(tk => uFull.includes(tk));
        });
    }

    if (matches.length === 0) {
        const failInfo = catatKegagalanCek35();
        const regAktif = typeof isPendaftaranMandiriAktif === 'function' && isPendaftaranMandiriAktif();
        box.innerHTML = `
            <div class="v31-cek-result res-notfound">
                <strong>Kombinasi Sekolah & Nama Tidak Cocok</strong>
                <p>Nama <strong>"${esc35(rawNama)}"</strong> belum terdaftar pada <strong>${esc35(matchedSchool ? matchedSchool.nama : ('NPSN ' + cleanNpsn))}</strong>. Periksa ejaan nama atau pastikan Anda memilih sekolah yang benar.</p>
                ${!failInfo.locked ? `<p class="cek35-attempt-note">Sisa percobaan sebelum jeda keamanan: <strong>${failInfo.sisaPercobaan}x</strong></p>` : ''}
                ${regAktif ? `
                    <button type="button" class="btn-sm btn-soft-primary" style="margin-top:8px;" onclick="bukaModalDaftarGuruMandiri()">
                        📝 Daftar Akun Guru Baru →
                    </button>
                ` : ''}
            </div>
        `;
        if (failInfo.locked) jalankanHitungMundurKunciCek35();
        return;
    }

    // Verifikasi berhasil → reset penghitung gagal & bersihkan timer auto-hide lama
    resetKegagalanCek35();
    bersihkanTimerCek35();

    const mode = getKebijakanCekAkun();

    box.innerHTML = matches.slice(0, 2).map((u, idx) => {
        const namaSekolah = matchedSchool ? matchedSchool.nama : (u.sekolah || '-');
        const npsnTampil = matchedSchool ? matchedSchool.npsn : (u.pendingNpsn || cleanNpsn);
        const infoTugas = u.role === 'kepsek'
            ? 'Kepala Sekolah'
            : (u.subRole === 'Guru Mapel'
                ? `Guru Mapel • ${u.mapelDiampu || '-'}`
                : `Guru Kelas • ${typeof formatLabelKelasLengkap === 'function'
                    ? formatLabelKelasLengkap(u.tingkat || u.kelasDiampu || 'IV', u.rombel || '')
                    : ('Kelas ' + (u.kelasDiampu || '-'))}`);

        const stepperHTML = buatVisualStepperCek35(u.status || 'aktif');

        // A. STATUS PENDING (MENUNGGU PERSETUJUAN ADMIN)
        if (u.status === 'pending') {
            return `
                <div class="v31-cek-result res-pending">
                    ${stepperHTML}
                    <h4>${esc35(u.nama)}</h4>
                    <p>🏫 ${esc35(namaSekolah)} (NPSN ${esc35(npsnTampil)}) • <strong>${esc35(infoTugas)}</strong></p>
                    <p style="margin-top:6px;">Data Anda sudah diterima pada <strong>${formatTanggalIndo((u.createdAt || '').slice(0, 10))}</strong> dan sedang menunggu verifikasi Administrator sekolah untuk menerbitkan Username & Password.</p>
                </div>
            `;
        }

        // B. STATUS NONAKTIF
        if (u.status === 'nonaktif') {
            return `
                <div class="v31-cek-result res-disabled">
                    ${stepperHTML}
                    <h4>${esc35(u.nama)}</h4>
                    <p>🏫 ${esc35(namaSekolah)} (NPSN ${esc35(npsnTampil)}) • <strong>${esc35(infoTugas)}</strong></p>
                    <p style="margin-top:6px;">Akun Anda sedang dinonaktifkan sementara oleh Administrator sekolah.</p>
                </div>
            `;
        }

        // C. STATUS AKTIF — CEK KEBIJAKAN TAMPIL SANDI (AUTO-CLAIM / OPEN / STRICT)
        const bolehLihatPenuh =
            mode === 'open' ||
            (mode === 'auto_claim' && !u.sudahLoginPertama);

        const safeUser = esc35(u.username || '');
        const safePass = esc35(u.password || '');
        const pwElId = `cek35-pw-${idx}`;
        const btnEyeId = `cek35-eye-${idx}`;
        const copyId = `cek35-copy-${idx}`;

        if (!bolehLihatPenuh) {
            const alasanKunci = mode === 'strict'
                ? 'Kebijakan Mode Ketat Admin aktif — sandi disensor demi keamanan. Hubungi Admin jika lupa password.'
                : 'Akun ini sudah pernah digunakan login (Auto-Claim aktif), sehingga sandi otomatis dikunci agar tidak dapat diintip orang lain. Jika lupa sandi, minta Admin mereset password agar akses pengambilan terbuka kembali.';

            return `
                <div class="v31-cek-result res-active">
                    ${stepperHTML}
                    <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                        <h4 style="margin:0;">${esc35(u.nama)}</h4>
                        <span class="cek35-claimed-badge">🔒 Sandi Terlindungi</span>
                    </div>
                    <p style="margin-top:3px;">🏫 ${esc35(namaSekolah)} (NPSN ${esc35(npsnTampil)}) • <strong>${esc35(infoTugas)}</strong></p>

                    <div class="adm-cred-card" style="margin: 10px 0;">
                        <div class="adm-cred-row"><span>Username</span><strong>${safeUser}</strong></div>
                        <div class="adm-cred-row"><span>Password</span><strong>${esc35(sensorSandi35(u.password))}</strong></div>
                    </div>

                    <p class="cek35-sec-note">🛡️ ${alasanKunci}</p>

                    <div class="v31-cek-actions" style="margin-top:10px;">
                        <button type="button" class="btn-sm btn-soft-primary"
                            onclick="isiUsernameSajaKeLogin35('${encodeURIComponent(u.username || '')}')">
                            ➡️ Isi Username ke Login
                        </button>
                    </div>
                </div>
            `;
        }

        return `
            <div class="v31-cek-result res-active">
                ${stepperHTML}
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap;">
                    <h4 style="margin:0;">${esc35(u.nama)}</h4>
                    <span class="rekap-status status-done">✓ Siap Login</span>
                </div>
                <p style="margin-top:3px;">🏫 ${esc35(namaSekolah)} (NPSN ${esc35(npsnTampil)}) • <strong>${esc35(infoTugas)}</strong></p>

                <div class="adm-cred-card" style="margin: 10px 0;">
                    <div class="adm-cred-row">
                        <span>Username</span>
                        <strong>${safeUser}</strong>
                    </div>
                    <div class="adm-cred-row">
                        <span>Password</span>
                        <div class="v34-pw-wrap">
                            <strong id="${pwElId}" data-real="${safePass}" data-shown="0">••••••••</strong>
                            <button type="button" id="${btnEyeId}" class="btn-sm btn-soft-neutral"
                                onclick="toggleLihatSandiAutoHide35('${pwElId}', '${btnEyeId}')">
                                👁️ Lihat (${CEK35_AUTOHIDE_SECONDS}d)
                            </button>
                        </div>
                    </div>
                </div>

                ${mode === 'auto_claim' ? `
                    <p class="cek35-sec-note">
                        ℹ️ Segera catat kredensial Anda. Setelah Anda <strong>berhasil login pertama kali</strong>, tampilan sandi di Cek Akun akan otomatis dikunci demi keamanan.
                    </p>
                ` : ''}

                <textarea id="${copyId}" style="position:absolute; left:-9999px;">AKUN GURU\nNama: ${esc35(u.nama)}\nSekolah: ${esc35(namaSekolah)} (NPSN ${esc35(npsnTampil)})\nUsername: ${safeUser}\nPassword: ${safePass}</textarea>

                <div class="v31-cek-actions" style="margin-top:10px;">
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="salinHasilCekAkun('${copyId}')">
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

// Toggle Lihat Sandi dengan Auto-Hide 15 Detik
function toggleLihatSandiAutoHide35(pwElId, btnId) {
    const pwEl = document.getElementById(pwElId);
    const btn = document.getElementById(btnId);
    if (!pwEl || !btn) return;

    const existingTimer = cek35AutoHideTimers.get(pwElId);
    if (existingTimer) {
        clearInterval(existingTimer);
        cek35AutoHideTimers.delete(pwElId);
    }

    if (pwEl.dataset.shown === '1') {
        pwEl.textContent = '••••••••';
        pwEl.dataset.shown = '0';
        btn.textContent = `👁️ Lihat (${CEK35_AUTOHIDE_SECONDS}d)`;
        return;
    }

    let sisa = CEK35_AUTOHIDE_SECONDS;
    pwEl.textContent = pwEl.dataset.real || '-';
    pwEl.dataset.shown = '1';
    btn.textContent = `🙈 Tutup (${sisa}d)`;

    const timer = setInterval(() => {
        sisa--;
        const curPw = document.getElementById(pwElId);
        const curBtn = document.getElementById(btnId);
        if (!curPw || !curBtn) {
            clearInterval(timer);
            cek35AutoHideTimers.delete(pwElId);
            return;
        }
        if (sisa <= 0) {
            clearInterval(timer);
            cek35AutoHideTimers.delete(pwElId);
            curPw.textContent = '••••••••';
            curPw.dataset.shown = '0';
            curBtn.textContent = `👁️ Lihat (${CEK35_AUTOHIDE_SECONDS}d)`;
        } else {
            curBtn.textContent = `🙈 Tutup (${sisa}d)`;
        }
    }, 1000);

    cek35AutoHideTimers.set(pwElId, timer);
}

function isiUsernameSajaKeLogin35(encUser) {
    const uname = decodeURIComponent(encUser || '');
    const formEl = typeof getMainLoginFormEl === 'function' ? getMainLoginFormEl() : null;
    const { userInput, passInput } = typeof ambilInputUsernamePasswordLogin === 'function'
        ? ambilInputUsernamePasswordLogin(formEl)
        : { userInput: null, passInput: null };

    tutupModalLoginExt();

    if (userInput) {
        userInput.value = uname;
        userInput.dispatchEvent(new Event('input', { bubbles: true }));
        if (passInput) {
            passInput.value = '';
            passInput.focus();
        }
        showToast('✓ Username terisi otomatis! Silakan masukkan password Anda.', 'info');
    }
}

// =========================================================
// 6. PENYATUAN 1 TOMBOL "CEK AKUN" (HAPUS DUPLIKAT & PAKAI BAWAAN)
// =========================================================
let cek35DelegateInstalled = false;

function isElemenCekAkunBawaan(el) {
    if (!el || el.nodeType !== 1) return false;
    if (
        el.closest('#adm-login-ext-bar') ||
        el.closest('#adm-login-modal-root') ||
        el.closest('.modal-backdrop') ||
        el.id === 'v31-cek-akun-btn' ||
        el.id === 'v35-cek-akun-fallback' ||
        el.closest('#v31-cek-akun-wrap') ||
        el.closest('#v34-cek-siswa-wrap') ||
        el.closest('#v35-cek-akun-fallback-wrap')
    ) {
        return false;
    }

    const teks = (el.textContent || '').trim().toLowerCase();
    const oc = (el.getAttribute('onclick') || '').toLowerCase();
    const href = (el.getAttribute('href') || '').toLowerCase();
    const idCls = `${el.id || ''} ${typeof el.className === 'string' ? el.className : ''}`.toLowerCase();

    if (teks.includes('daftar') && !teks.includes('cek akun')) return false;

    return (
        teks.includes('cek akun') ||
        oc.includes('cekakun') ||
        oc.includes('cek_akun') ||
        href.includes('cek-akun') ||
        idCls.includes('cek-akun') ||
        idCls.includes('cekakun')
    );
}

function bukaModalCekAkunSesuaiPeran(teksTombol = '') {
    const formEl = typeof getMainLoginFormEl === 'function' ? getMainLoginFormEl() : null;
    const roleAktif = typeof deteksiPeranFormLogin === 'function' ? deteksiPeranFormLogin(formEl) : '';
    const lowBtn = String(teksTombol || '').toLowerCase();

    if (roleAktif === 'siswa' || lowBtn.includes('siswa')) {
        if (typeof bukaModalCekAkunSiswa === 'function') {
            bukaModalCekAkunSiswa();
            return;
        }
    }

    if (typeof window.bukaModalCekAkunGuru === 'function') {
        window.bukaModalCekAkunGuru();
    }
}

function sinkronSatuTombolCekAkunTerpadu() {
    try {
        // 1. Hapus semua tombol Cek Akun tambahan dari Tahap 31 & 34 agar tidak dobel
        document.getElementById('v31-cek-akun-btn')?.remove();
        document.getElementById('v31-cek-akun-wrap')?.remove();
        document.getElementById('v34-cek-siswa-wrap')?.remove();
        document.getElementById('v35-cek-akun-fallback-wrap')?.remove();

        const loginHost = typeof getLoginHostEl === 'function'
            ? getLoginHostEl()
            : (document.querySelector('.login-card') || document.querySelector('.login-box') || document.getElementById('app'));
        if (!loginHost) return;

        // 2. Temukan tombol/tautan "Cek Akun" bawaan halaman Login
        const semuaBawaan = Array.from(loginHost.querySelectorAll('a, button, span[onclick], div[onclick]'))
            .filter(isElemenCekAkunBawaan);

        const terlihatBawaan = semuaBawaan.filter(el => el.offsetParent !== null);

        semuaBawaan.forEach(el => {
            if (el.getAttribute('onclick')) el.removeAttribute('onclick');
            if (el.tagName === 'A') el.setAttribute('href', 'javascript:void(0)');
            el.dataset.v35CekBound = '1';
        });

        // Jika ada lebih dari 1 tombol bawaan tampil bersamaan, sisakan 1 saja
        if (terlihatBawaan.length > 1) {
            terlihatBawaan.slice(1).forEach(extra => {
                extra.style.display = 'none';
            });
        }

        // 3. Jika tombol bawaan sudah terlihat, selesai (tidak perlu tambah tombol lagi)
        if (terlihatBawaan.length >= 1) return;

        // 4. Fallback: tampilkan 1 tombol hanya jika peran Guru/Siswa memang tidak punya tombol bawaan
        const formEl = typeof getMainLoginFormEl === 'function' ? getMainLoginFormEl() : loginHost.querySelector('form');
        const roleAktif = typeof deteksiPeranFormLogin === 'function' ? deteksiPeranFormLogin(formEl) : '';
        if (roleAktif !== 'guru' && roleAktif !== 'siswa') return;

        const { passInput } = typeof ambilInputUsernamePasswordLogin === 'function'
            ? ambilInputUsernamePasswordLogin(formEl)
            : { passInput: null };
        const anchor = passInput?.closest('.form-group') || passInput?.parentElement || formEl;
        if (!anchor) return;

        const wrap = document.createElement('div');
        wrap.id = 'v35-cek-akun-fallback-wrap';
        wrap.className = 'v31-cek-akun-row';
        wrap.innerHTML = `
            <span>${roleAktif === 'siswa' ? 'Lupa Username / Password?' : 'Sudah daftar atau lupa akun?'}</span>
            <button type="button" id="v35-cek-akun-fallback" class="v31-cek-akun-inline"
                onclick="bukaModalCekAkunSesuaiPeran('${roleAktif}')">
                🔍 ${roleAktif === 'siswa' ? 'Cek Akun Siswa' : 'Cek Akun'}
            </button>
        `;

        if (anchor === formEl) formEl.appendChild(wrap);
        else anchor.insertAdjacentElement('afterend', wrap);
    } catch (err) {
        console.error('[Tahap 35 - Penyatuan Cek Akun]', err);
    }
}

// Override fungsi penyisip tombol lama (Tahap 31 & 34) agar tidak pernah menyisipkan duplikat
window.pasangTautanCekAkunDiLoginGuru = function () {
    sinkronSatuTombolCekAkunTerpadu();
};
window.pasangTombolCekAkunSiswaDiLogin = function () {
    sinkronSatuTombolCekAkunTerpadu();
};

// Tangkap klik tombol "Cek Akun" bawaan secara langsung (capture phase)
function pasangDelegateKlikCekAkun35() {
    if (cek35DelegateInstalled) return;
    cek35DelegateInstalled = true;

    document.addEventListener('click', (event) => {
        const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
        if (sess) return;

        const targetEl = event.target?.closest?.('a, button, span[onclick], div[onclick], [data-v35-cek-bound="1"]');
        if (targetEl && (targetEl.dataset.v35CekBound === '1' || isElemenCekAkunBawaan(targetEl))) {
            event.preventDefault();
            event.stopImmediatePropagation();
            bukaModalCekAkunSesuaiPeran(targetEl.textContent || '');
            return;
        }

        if (!event.target?.closest?.('#adm-login-modal-root') && !event.target?.closest?.('.modal-backdrop')) {
            setTimeout(sinkronSatuTombolCekAkunTerpadu, 70);
        }
    }, true);

    window.addEventListener('hashchange', () => {
        setTimeout(sinkronSatuTombolCekAkunTerpadu, 80);
    });
}

pasangDelegateKlikCekAkun35();
window.addEventListener('DOMContentLoaded', () => {
    setTimeout(sinkronSatuTombolCekAkunTerpadu, 100);
});