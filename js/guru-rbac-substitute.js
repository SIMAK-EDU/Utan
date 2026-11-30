/* =========================================================
   TAHAP 29: PENGUNCIAN KETAT READ-ONLY GURU MAPEL (UI + DATA)
   & FITUR GURU PENGGANTI SEMENTARA (SUBSTITUTE ACCESS)
   ========================================================= */

let rbacDataGuardInstalled = false;
let rbacMutationObserver = null;
let sedangTerapkanRbacUI = false;
let rbacUiTimer = null;

// Daftar kunci EduDB yang mutlak milik Wali Kelas (terkunci bagi Guru Mapel)
const KEYS_KHUSUS_WALI_KELAS = new Set([
    'siswa',
    'jadwal',
    'ekskul',
    'presensi',
    'dpl_penilaian',
    'raport_config',
    'kokurikuler_config',
    'kokurikuler_program',
    'kokurikuler_formatif',
    'kokurikuler_jurnal_7kaih',
    'kokurikuler_sumatif',
    'kokurikuler_rapor_custom',
    'kokurikuler_evaluasi',
    'ekskul_config',
    'ekskul_presensi',
    'ekskul_penilaian',
    'ekskul_rapor_custom'
]);

// =========================================================
// 1. MANAJEMEN DATA GURU PENGGANTI SEMENTARA (SUBSTITUTE)
// =========================================================
function getSemuaPenugasanPengganti() {
    const raw = typeof EduDB.getRaw === 'function'
        ? EduDB.getRaw('admin_substitutes', [])
        : EduDB.get('admin_substitutes', []);
    return Array.isArray(raw) ? raw : [];
}

function simpanSemuaPenugasanPengganti(list) {
    if (typeof EduDB.setRaw === 'function') {
        EduDB.setRaw('admin_substitutes', list);
    } else {
        EduDB.set('admin_substitutes', list);
    }
}

function getGuruLoginProfilLengkap() {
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

    return found || {
        id: sess.userId || sess.username || '',
        nama: sess.nama || 'Guru',
        role: 'guru',
        subRole: sess.subRole || 'Guru Kelas',
        schoolId: sess.schoolId || '',
        classId: sess.classId || '',
        mapelKode: sess.mapelKode || '',
        mapelDiampu: sess.mapelDiampu || ''
    };
}

// Ambil daftar penugasan pengganti yang masih aktif & belum kedaluwarsa untuk seorang guru
function getTugasPenggantiAktifUser(userId) {
    if (!userId) return [];
    const today = typeof getTodayDateString === 'function'
        ? getTodayDateString()
        : new Date().toISOString().slice(0, 10);

    return getSemuaPenugasanPengganti().filter(item =>
        item &&
        item.aktif === true &&
        item.guruPenggantiId === userId &&
        (!item.mulaiTanggal || today >= item.mulaiTanggal) &&
        (!item.sampaiTanggal || today <= item.sampaiTanggal)
    );
}

// Cek apakah guru yang sedang login sedang menjadi Guru Pengganti aktif di kelas aktif saat ini
function getStatusPenggantiDiKelasAktif() {
    const guru = getGuruLoginProfilLengkap();
    if (!guru) return null;
    const ctx = typeof getActiveTenantContext === 'function' ? getActiveTenantContext() : null;
    if (!ctx) return null;

    const tugasAktif = getTugasPenggantiAktifUser(guru.id);
    return tugasAktif.find(t => t.classId === ctx.classId) || null;
}

// Cek apakah sesi saat ini wajib terkena Mode Read-Only Guru Mapel
function getKonteksReadOnlyGuruMapel() {
    const gm = typeof getGuruMapelAktif === 'function' ? getGuruMapelAktif() : null;
    if (!gm) return null;

    // Jika Guru Mapel sedang ditugaskan sebagai Guru Pengganti di kelas ini → beri akses penuh wali kelas!
    if (getStatusPenggantiDiKelasAktif()) return null;

    return gm;
}

// =========================================================
// 2. PENJAGA DATA LAPIS GANDA PADA EduDB.set()
// =========================================================
function cekPerubahanHanyaMapelSendiri(oldArr, newArr, mapelDiampu) {
    const isMilikSendiri = (item) => {
        if (!item || !item.mapel) return false;
        return typeof samaMapelBaku === 'function'
            ? samaMapelBaku(item.mapel, mapelDiampu)
            : String(item.mapel).trim().toLowerCase() === String(mapelDiampu).trim().toLowerCase();
    };

    const oldOther = (Array.isArray(oldArr) ? oldArr : []).filter(x => !isMilikSendiri(x));
    const newOther = (Array.isArray(newArr) ? newArr : []).filter(x => !isMilikSendiri(x));
    return JSON.stringify(oldOther) === JSON.stringify(newOther);
}

function pasangGuardDataRbacEduDB() {
    if (rbacDataGuardInstalled) return;
    if (typeof EduDB === 'undefined' || typeof EduDB.set !== 'function') return;
    rbacDataGuardInstalled = true;

    const prevSet = EduDB.set.bind(EduDB);

    EduDB.set = function (key, value) {
        const gm = getKonteksReadOnlyGuruMapel();

        if (gm) {
            // 1. Blokir total penulisan pada modul khusus Wali Kelas
            if (KEYS_KHUSUS_WALI_KELAS.has(key)) {
                showToast(`🔒 Akses ditolak: Mode Hanya Lihat. Hanya Wali Kelas yang dapat mengubah data ini.`, 'warning');
                return false;
            }

            // 2. Pada Penilaian Akademik & Paket Asesmen: hanya izinkan ubah item milik mapel sendiri
            if (key === 'penilaian_akademik' || key === 'asesmen_paket') {
                const oldArr = EduDB.get(key, []);
                if (!cekPerubahanHanyaMapelSendiri(oldArr, value, gm.mapelDiampu)) {
                    showToast(`🔒 Akses ditolak: Anda hanya dapat mengubah data mata pelajaran ${gm.mapelDiampu}.`, 'warning');
                    return false;
                }
            }

            // 3. Pada Jawaban Asesmen: hanya izinkan koreksi/reset untuk paket mapel sendiri
            if (key === 'asesmen_jawaban' && value && typeof value === 'object') {
                const oldObj = EduDB.get('asesmen_jawaban', {}) || {};
                const semuaPaket = EduDB.get('asesmen_paket', []);
                const semuaPaketIds = new Set([...Object.keys(oldObj), ...Object.keys(value)]);

                for (const pId of semuaPaketIds) {
                    if (JSON.stringify(oldObj[pId] || null) === JSON.stringify(value[pId] || null)) continue;
                    const pkt = semuaPaket.find(p => p.id === pId);
                    const cocok = pkt && (typeof samaMapelBaku === 'function'
                        ? samaMapelBaku(pkt.mapel, gm.mapelDiampu)
                        : String(pkt.mapel || '').toLowerCase() === gm.mapelDiampu.toLowerCase());
                    if (!cocok) {
                        showToast(`🔒 Akses ditolak: Anda hanya dapat mengoreksi asesmen mata pelajaran ${gm.mapelDiampu}.`, 'warning');
                        return false;
                    }
                }
            }
        }

        // Jika Guru Pengganti yang menyimpan penilaian/asesmen, sematkan stempel Guru Pengganti
        const subAktif = getStatusPenggantiDiKelasAktif();
        if (subAktif && (key === 'penilaian_akademik' || key === 'asesmen_paket') && Array.isArray(value)) {
            const guru = getGuruLoginProfilLengkap();
            const existingArr = EduDB.get(key, []);
            const oldById = new Map((Array.isArray(existingArr) ? existingArr : []).map(x => [x?.id, x]));

            value = value.map(item => {
                if (!item || typeof item !== 'object') return item;
                const old = oldById.get(item.id);
                if (!old || old.updatedAt !== item.updatedAt) {
                    return {
                        ...item,
                        diinputOleh: {
                            userId: guru?.id || '',
                            nama: guru?.nama || 'Guru Pengganti',
                            subRole: 'Guru Pengganti',
                            mapelDiampu: item.mapel || ''
                        }
                    };
                }
                return item;
            });
        }

        return prevSet(key, value);
    };
}

// =========================================================
// 3. INISIALISASI UTAMA TAHAP 29 (DIPANGGIL DI js/app.js)
// =========================================================
function initGuruRbacAndSubstitute() {
    pasangGuardDataRbacEduDB();

    const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
    if (!sess) {
        hapusPitaPenggantiDOM();
        hentikanObserverRbac();
        return;
    }

    const hashPath = window.location.hash.replace(/^#/, '').split('?')[0];

    // 1. Jika di Panel Admin -> Akun & Peran: sisipkan panel kelola Guru Pengganti Sementara
    if (sess.role === 'admin') {
        hapusPitaPenggantiDOM();
        hentikanObserverRbac();
        if (hashPath === '/admin/akun') {
            setTimeout(sisipkanPanelGuruPenggantiDiAdmin, 65);
        }
        return;
    }

    // 2. Jika bukan Guru: bersihkan UI RBAC & Substitute
    if (sess.role !== 'guru') {
        hapusPitaPenggantiDOM();
        hentikanObserverRbac();
        return;
    }

    // 3. Render Pita Guru Pengganti Sementara (jika guru ini memiliki penugasan pengganti aktif)
    const guru = getGuruLoginProfilLengkap();
    const tugasAktif = guru ? getTugasPenggantiAktifUser(guru.id) : [];
    if (tugasAktif.length > 0) {
        renderPitaGuruPengganti(guru, tugasAktif);
    } else {
        hapusPitaPenggantiDOM();
    }

    // 4. Jalankan Penguncian UI Read-Only bila sedang dalam mode Guru Mapel (bukan pengganti di kelas aktif)
    const gm = getKonteksReadOnlyGuruMapel();
    if (gm) {
        pasangObserverRbacUI();
        jadwalkanTerapkanRbacUI();
    } else {
        hentikanObserverRbac();
        hapusBannerRbacDOM();
    }
}

// =========================================================
// 4. PITA PINDAH RUANG GURU PENGGANTI SEMENTARA
// =========================================================
function renderPitaGuruPengganti(guru, tugasAktif) {
    const ctx = typeof getActiveTenantContext === 'function' ? getActiveTenantContext() : null;
    if (!ctx) return;

    let bar = document.getElementById('guru-substitute-bar');
    if (!bar) {
        bar = document.createElement('div');
        bar.id = 'guru-substitute-bar';
        bar.className = 'sub-switcher-bar no-print';

        const anchor =
            document.getElementById('guru-mapel-switcher-bar') ||
            document.getElementById('global-broadcast-banner') ||
            document.getElementById('admin-impersonate-banner');

        if (anchor && anchor.nextSibling) {
            anchor.parentNode.insertBefore(bar, anchor.nextSibling);
        } else if (anchor) {
            anchor.parentNode.appendChild(bar);
        } else {
            document.body.prepend(bar);
        }
    }

    const kelasAsli = guru.classId
        ? getDaftarKelasTerdaftar().find(c => c.id === guru.classId)
        : null;
    const sedangDiPengganti = tugasAktif.find(t => t.classId === ctx.classId) || null;

    bar.innerHTML = `
        <div class="sub-switcher-inner">
            <div class="sub-sw-left">
                <span class="sub-role-pill">🤝 GURU PENGGANTI SEMENTARA</span>
                <span class="sub-status-text">
                    ${sedangDiPengganti
                        ? `Akses Penuh Wali Kelas aktif di <strong>${escapeHtml(sedangDiPengganti.namaKelas)}</strong> (s.d. ${formatTanggalIndo(sedangDiPengganti.sampaiTanggal)})`
                        : `Anda memiliki <strong>${tugasAktif.length}</strong> penugasan pengganti aktif`}
                </span>
            </div>

            <div class="sub-sw-buttons">
                ${kelasAsli ? `
                    <button type="button"
                        class="sub-cls-btn ${ctx.classId === kelasAsli.id ? 'active' : ''}"
                        onclick="pindahKeRuangKelasPengganti('${kelasAsli.id}', false)">
                        🏠 Kelas Asli: ${escapeHtml(kelasAsli.namaKelas)}
                    </button>
                ` : ''}

                ${tugasAktif.map(t => `
                    <button type="button"
                        class="sub-cls-btn ${ctx.classId === t.classId ? 'active' : ''}"
                        title="Alasan: ${escapeHtml(t.alasan || '-')} • Berlaku s.d. ${formatTanggalIndo(t.sampaiTanggal)}"
                        onclick="pindahKeRuangKelasPengganti('${t.classId}', true)">
                        🤝 ${escapeHtml(t.namaKelas)} <small>(s.d. ${t.sampaiTanggal.slice(5)})</small>
                    </button>
                `).join('')}
            </div>
        </div>
    `;
}

function pindahKeRuangKelasPengganti(classId, isPengganti) {
    if (typeof setKonteksKelasAktif !== 'function') return;
    const cls = getDaftarKelasTerdaftar().find(c => c.id === classId);
    if (!cls) return;

    setKonteksKelasAktif(classId);
    showToast(
        isPengganti
            ? `🤝 Masuk ruang ${cls.namaKelas} dengan akses penuh Guru Pengganti Sementara.`
            : `🏠 Kembali ke ruang kelas asli Anda (${cls.namaKelas}).`,
        'success'
    );
    navigateTo('/guru/dashboard');
}

function hapusPitaPenggantiDOM() {
    document.getElementById('guru-substitute-bar')?.remove();
}

// =========================================================
// 5. MESIN PENGUNCIAN UI READ-ONLY GURU MAPEL
// =========================================================
function pasangObserverRbacUI() {
    if (rbacMutationObserver) return;
    const appEl = document.getElementById('app');
    if (!appEl || typeof MutationObserver === 'undefined') return;

    rbacMutationObserver = new MutationObserver(() => {
        if (sedangTerapkanRbacUI) return;
        jadwalkanTerapkanRbacUI();
    });
    rbacMutationObserver.observe(appEl, { childList: true, subtree: true });
}

function hentikanObserverRbac() {
    if (rbacMutationObserver) {
        rbacMutationObserver.disconnect();
        rbacMutationObserver = null;
    }
    if (rbacUiTimer) {
        clearTimeout(rbacUiTimer);
        rbacUiTimer = null;
    }
}

function jadwalkanTerapkanRbacUI() {
    if (rbacUiTimer) clearTimeout(rbacUiTimer);
    rbacUiTimer = setTimeout(() => {
        terapkanModeReadOnlyGuruMapelUI();
    }, 65);
}

function hapusBannerRbacDOM() {
    document.getElementById('gm-rbac-banner')?.remove();
}

function sisipkanBannerRbac(tipe, judul, deskripsi) {
    const main = document.querySelector('#app main') || document.querySelector('.guru-main');
    if (!main) return;

    let banner = document.getElementById('gm-rbac-banner');
    if (!banner) {
        banner = document.createElement('div');
        banner.id = 'gm-rbac-banner';
        main.prepend(banner);
    }

    const nextClass = `gm-rbac-banner ${tipe === 'full' ? 'rbac-full' : 'rbac-readonly'}`;
    const nextHTML = `
        <div class="gm-rbac-icon">${tipe === 'full' ? '✅' : '🔒'}</div>
        <div>
            <strong>${escapeHtml(judul)}</strong>
            <p>${escapeHtml(deskripsi)}</p>
        </div>
    `;
    if (banner.className !== nextClass) banner.className = nextClass;
    if (banner.innerHTML !== nextHTML) banner.innerHTML = nextHTML;
}

function isElemenFilterAtauNavigasi(el) {
    if (!el) return true;
    if (el.closest('.rekap-filter-card, .rekap-toolbar-filter, .profil-toolbar, .filter-bar, .rekap-mode-tabs, .guru-topbar, .breadcrumb-nav, .gm-switcher-bar, .sub-switcher-bar')) {
        return true;
    }
    const idCls = `${el.id || ''} ${el.className || ''}`.toLowerCase();
    if (/filter|search|cari|select-sem|select-ek|select-prog|select-siswa|rekap-tgl|mode-tab|back-btn|btn-back|modal-close/.test(idCls)) {
        return true;
    }
    return false;
}

function isTombolMutasiData(btn) {
    if (!btn) return false;
    if (btn.closest('.gm-switcher-bar, .sub-switcher-bar, .guru-topbar, .breadcrumb-nav, .rekap-mode-tabs, .filter-bar')) {
        return false;
    }
    const txt = (btn.textContent || '').trim().toLowerCase();
    const oc = (btn.getAttribute('onclick') || '').toLowerCase();

    // Tombol baca/navigasi/cetak/ekspor selalu tetap AKTIF
    if (
        txt.includes('kembali') || txt.includes('tutup') || txt.includes('preview') ||
        txt.includes('pratinjau') || txt.includes('unduh') || txt.includes('cetak') ||
        txt.includes('salin') || txt.includes('lihat') || txt.includes('detail') ||
        txt.includes('segarkan') || txt.includes('sebelumnya') || txt.includes('berikutnya') ||
        txt.includes('buka tanggal') || txt.includes('buka 2.') || txt.includes('buka 3.') ||
        txt.includes('buka 4.') || txt.includes('buka 5.') || txt.includes('buka halaman') ||
        oc.includes('window.print') || oc.includes('csv') || oc.includes('tutupmodal') ||
        oc.includes('bukamodalhistory') || oc.includes('bukamodaldetail') || oc.includes('navigateTo('.toLowerCase())
    ) {
        // Kecuali tombol navigateTo yang khusus membuat/mengedit soal
        if (oc.includes('/guru/asesmen/buat') || oc.includes('bukabuildersoal')) return true;
        return false;
    }

    if (
        btn.type === 'submit' ||
        btn.classList.contains('btn-save-presensi') ||
        btn.classList.contains('btn-soft-danger') ||
        btn.classList.contains('btn-danger-solid') ||
        btn.classList.contains('status-btn') ||
        btn.classList.contains('koku-scale-btn') ||
        btn.classList.contains('ek-sku-btn') ||
        btn.classList.contains('dpl-focus-chip') ||
        btn.classList.contains('koku-hist-del')
    ) {
        return true;
    }

    return /(simpan|tambah|hapus|edit|ubah|setel|reset|generate|buat |akhiri|tugaskan|rakit|mulai|isi skor|koreksi|terapkan|pilih semua|\+ )/.test(txt);
}

function kunciSeluruhKontrolEditDalam(containerEl) {
    if (!containerEl) return;

    containerEl.querySelectorAll('button').forEach(btn => {
        if (btn.dataset.rbacLocked === '1') return;
        if (isTombolMutasiData(btn)) {
            btn.disabled = true;
            btn.dataset.rbacLocked = '1';
            btn.classList.add('rbac-locked-btn');
            btn.title = 'Terkunci — Mode Hanya Lihat (Khusus Wali Kelas / Mapel Diampu)';
        }
    });

    containerEl.querySelectorAll('input, textarea, select').forEach(inp => {
        if (inp.dataset.rbacLocked === '1') return;
        if (isElemenFilterAtauNavigasi(inp)) return;
        inp.disabled = true;
        inp.dataset.rbacLocked = '1';
        inp.classList.add('rbac-locked-input');
    });
}

function kunciDropdownMapelKeMilikGM(selectEl, gm) {
    if (!selectEl || !gm) return;

    const options = Array.from(selectEl.options);
    let matchOpt = options.find(opt =>
        typeof samaMapelBaku === 'function'
            ? samaMapelBaku(opt.value, gm.mapelDiampu)
            : opt.value.toLowerCase() === gm.mapelDiampu.toLowerCase()
    );

    // Jika Guru Kelas belum memasukkan mapel ini ke 1.2 Jadwal, tambahkan opsi mapel milik GM agar tetap bisa menilai
    if (!matchOpt) {
        const optBaru = document.createElement('option');
        optBaru.value = gm.mapelDiampu;
        optBaru.textContent = `${gm.mapelDiampu} (Mapel Anda)`;
        selectEl.appendChild(optBaru);
        matchOpt = optBaru;
    }

    if (selectEl.value !== matchOpt.value) {
        selectEl.value = matchOpt.value;
        selectEl.dispatchEvent(new Event('change', { bubbles: true }));
    }

    Array.from(selectEl.options).forEach(opt => {
        const boleh = opt.value === matchOpt.value;
        opt.disabled = !boleh;
    });

    selectEl.dataset.rbacMapelLocked = '1';
    selectEl.title = `Terkunci khusus mata pelajaran ${gm.mapelDiampu}`;
}

function cocokMapelTeksDenganGM(teks, gm) {
    if (!teks || !gm) return false;
    if (typeof samaMapelBaku === 'function' && samaMapelBaku(teks, gm.mapelDiampu)) return true;
    const low = String(teks).toLowerCase();
    return low.includes(gm.mapelDiampu.toLowerCase()) || (gm.mapelSingkat && low.includes(gm.mapelSingkat.toLowerCase()));
}

function sematkanLencanaTerkunciPadaElemen(el, teks = '🔒 Hanya Lihat') {
    if (!el || el.querySelector('.rbac-mini-lock-tag')) return;
    const badge = document.createElement('span');
    badge.className = 'rbac-mini-lock-tag';
    badge.textContent = teks;
    el.appendChild(badge);
}

function terapkanModeReadOnlyGuruMapelUI() {
    const gm = getKonteksReadOnlyGuruMapel();
    if (!gm) return;

    const rawHash = window.location.hash.replace(/^#/, '');
    const [path, queryStr] = rawHash.split('?');
    const params = new URLSearchParams(queryStr || '');
    const main = document.querySelector('#app main') || document.querySelector('.guru-main');
    if (!main) return;

    sedangTerapkanRbacUI = true;
    try {
        // 1. DASHBOARD GURU & MENU HUB: Tampilkan info panduan hak akses
        if (path === '/guru/dashboard' || path === '/guru/intrakurikuler' || path === '/guru/asesmen') {
            sisipkanBannerRbac(
                'full',
                `Akses Guru Mapel: ${gm.mapelDiampu}`,
                `Anda memiliki akses penuh (buat, edit, nilai, asesmen, SAS) khusus untuk mata pelajaran ${gm.mapelDiampu}. Mapel lain dan administrasi wali kelas tetap dapat dilihat dalam mode 🔒 Hanya Lihat.`
            );
            return;
        }

        // 2. HALAMAN 2.3 PENILAIAN AKADEMIK (KUNCI DROPDOWN MAPEL KE MAPEL SENDIRI)
        if (path === '/guru/intrakurikuler/penilaian') {
            const editId = params.get('edit');
            if (editId) {
                const sesi = EduDB.get('penilaian_akademik', []).find(p => p.id === editId);
                if (sesi && !cocokMapelTeksDenganGM(sesi.mapel, gm)) {
                    sisipkanBannerRbac(
                        'readonly',
                        `Mode 🔒 Hanya Lihat — Penilaian Mapel ${sesi.mapel}`,
                        `Sesi penilaian ini milik mata pelajaran ${sesi.mapel}. Anda hanya dapat mengubah penilaian mata pelajaran ${gm.mapelDiampu}.`
                    );
                    kunciSeluruhKontrolEditDalam(main);
                    return;
                }
            }

            sisipkanBannerRbac(
                'full',
                `Akses Penuh Penilaian: ${gm.mapelDiampu}`,
                `Pilihan mata pelajaran otomatis dikunci ke ${gm.mapelDiampu}. Nilai yang Anda simpan akan langsung masuk ke Rekap & Raport Wali Kelas.`
            );
            const selMapel = document.getElementById('pn-mapel') || main.querySelector('select[id*="mapel"]');
            if (selMapel) kunciDropdownMapelKeMilikGM(selMapel, gm);
            return;
        }

        // 3. HALAMAN 2.4 REKAP PENILAIAN AKADEMIK (FOKUS EKSKLUSIF MAPEL DIAMPU)
        if (path === '/guru/intrakurikuler/rekap-penilaian') {
            const ctx = typeof getActiveTenantContext === 'function' ? getActiveTenantContext() : null;
            const namaKelasAktif = ctx ? ctx.kelas.namaKelas : 'kelas ini';

            // Kunci filter mapel di halaman 2.4 jika ada
            const selFilterMapel = main.querySelector('select[id*="mapel"]');
            if (selFilterMapel && selFilterMapel.dataset.rbacMapelLocked !== '1') {
                kunciDropdownMapelKeMilikGM(selFilterMapel, gm);
            }

            let jumlahTersembunyi = 0;
            const tampilkanLain = sessionStorage.getItem('gm_rekap_show_other') === '1';

            main.querySelectorAll('.sesi-card, .panel-card article, tbody tr').forEach(row => {
                const badgeEl = row.querySelector('.day-badge');
                if (!badgeEl) return;
                const mapelText = (badgeEl.textContent || '').trim();
                if (!mapelText || cocokMapelTeksDenganGM(mapelText, gm)) {
                    row.classList.remove('rbac-row-hidden-gm');
                    return;
                }

                jumlahTersembunyi++;
                row.classList.add('rbac-row-locked');
                kunciSeluruhKontrolEditDalam(row);
                sematkanLencanaTerkunciPadaElemen(badgeEl.parentElement, '🔒 Hanya Lihat');

                if (tampilkanLain) {
                    row.classList.remove('rbac-row-hidden-gm');
                } else {
                    row.classList.add('rbac-row-hidden-gm');
                }
            });

            sisipkanBannerRbac(
                'full',
                `Rekap Penilaian ${gm.mapelDiampu} — ${namaKelasAktif}`,
                jumlahTersembunyi > 0
                    ? (tampilkanLain
                        ? `Menampilkan semua mapel (${jumlahTersembunyi} sesi mapel lain dalam mode 🔒 Hanya Lihat).`
                        : `Menampilkan khusus rekap mata pelajaran ${gm.mapelDiampu} (${jumlahTersembunyi} sesi mapel guru lain disembunyikan agar rapi). Gunakan Pita Pindah Kelas di atas untuk melihat kelas lain.`)
                    : `Menampilkan rekap mata pelajaran ${gm.mapelDiampu} di ${namaKelasAktif}. Gunakan Pita Pindah Kelas di atas untuk berpindah ke kelas lain kapan saja.`
            );

            // Tambahkan tombol sakelar kecil di banner jika ada sesi mapel lain
            const bannerEl = document.getElementById('gm-rbac-banner');
            if (bannerEl && jumlahTersembunyi > 0 && !bannerEl.querySelector('.gm-toggle-other-btn')) {
                const btnToggle = document.createElement('button');
                btnToggle.type = 'button';
                btnToggle.className = 'btn-sm btn-soft-neutral gm-toggle-other-btn';
                btnToggle.textContent = tampilkanLain ? 'Sembunyikan Mapel Lain' : `Intip ${jumlahTersembunyi} Mapel Lain`;
                btnToggle.onclick = () => {
                    sessionStorage.setItem('gm_rekap_show_other', tampilkanLain ? '0' : '1');
                    terapkanModeReadOnlyGuruMapelUI();
                };
                bannerEl.appendChild(btnToggle);
            }
            return;
        }

        // 4. HALAMAN 5.1 FORMATIF, 5.2 SUMATIF, 5.3 SAS (PILIH MAPEL / KARTU MAPEL)
        if (path === '/guru/asesmen/formatif' || path === '/guru/asesmen/sumatif' || path === '/guru/asesmen/sas') {
            sisipkanBannerRbac(
                'full',
                `Asesmen Online — Akses Penuh Khusus ${gm.mapelDiampu}`,
                `Kartu mata pelajaran ${gm.mapelDiampu} aktif penuh untuk menyusun soal & menugaskan ke siswa. Mata pelajaran lain terkunci dalam mode 🔒 Hanya Lihat.`
            );

            main.querySelectorAll('.sas-card, .mapel-card, .menu-card').forEach(card => {
                const judulEl = card.querySelector('h3');
                if (!judulEl) return;
                const namaMapelCard = (judulEl.textContent || '').trim();
                if (!namaMapelCard) return;

                if (cocokMapelTeksDenganGM(namaMapelCard, gm)) {
                    card.classList.add('rbac-card-owned');
                } else {
                    card.classList.add('rbac-row-locked');
                    kunciSeluruhKontrolEditDalam(card);
                    sematkanLencanaTerkunciPadaElemen(judulEl, '🔒 Hanya Lihat');
                }
            });
            return;
        }

        // 5. HALAMAN 5.4 REKAP SOAL ASESMEN
        if (path === '/guru/asesmen/rekap') {
            sisipkanBannerRbac(
                'full',
                `Arsip Soal Asesmen — Edit & Mulai Khusus ${gm.mapelDiampu}`,
                `Anda dapat melihat pratinjau semua soal, namun tombol Edit, Hapus, dan Mulai Ujian hanya aktif untuk paket soal ${gm.mapelDiampu}.`
            );

            main.querySelectorAll('tbody tr').forEach(tr => {
                const badgeEl = tr.querySelector('.day-badge');
                if (!badgeEl) return;
                const mapelText = (badgeEl.textContent || '').trim();
                if (!mapelText || cocokMapelTeksDenganGM(mapelText, gm)) return;

                tr.classList.add('rbac-row-locked');
                kunciSeluruhKontrolEditDalam(tr);
                sematkanLencanaTerkunciPadaElemen(badgeEl.parentElement, '🔒 Hanya Lihat');
            });
            return;
        }

        // 6. HALAMAN PENYUSUN SOAL (#/guru/asesmen/buat) & PEMANTAUAN (#/guru/asesmen/pantau)
        if (path === '/guru/asesmen/buat' || path === '/guru/asesmen/pantau') {
            const paketId = params.get('id');
            if (paketId) {
                const pkt = EduDB.get('asesmen_paket', []).find(p => p.id === paketId);
                if (pkt && !cocokMapelTeksDenganGM(pkt.mapel, gm)) {
                    sisipkanBannerRbac(
                        'readonly',
                        `Mode 🔒 Hanya Lihat — Paket Asesmen ${pkt.mapel}`,
                        `Paket asesmen ini milik mata pelajaran ${pkt.mapel}. Anda hanya dapat melihat hasil tanpa mengubah soal, mengoreksi, atau menutup sesi.`
                    );
                    kunciSeluruhKontrolEditDalam(main);
                    return;
                }
            }

            sisipkanBannerRbac(
                'full',
                `Akses Penuh Asesmen: ${gm.mapelDiampu}`,
                `Anda dapat menyusun soal, menugaskan ke siswa, dan mengoreksi hasil ujian khusus mata pelajaran ${gm.mapelDiampu}.`
            );
            const selPaketMapel = document.getElementById('paket-mapel') || main.querySelector('select[id*="mapel"]');
            if (selPaketMapel) kunciDropdownMapelKeMilikGM(selPaketMapel, gm);
            return;
        }

        // 7. HALAMAN PRATINJAU SOAL (#/guru/asesmen/preview) — Bebas dilihat
        if (path === '/guru/asesmen/preview') {
            return;
        }

        // 8. SELURUH HALAMAN LAINNYA (1.1–1.3 Data Kelas, 2.1–2.2 Presensi, 2.5–2.6 DPL, 2.7 Raport, 3. Koku, 4. Ekskul)
        sisipkanBannerRbac(
            'readonly',
            `Mode 🔒 Hanya Lihat (Read-Only) — Akses Wali Kelas`,
            `Anda login sebagai Guru Mapel ${gm.mapelDiampu}. Anda dapat melihat data kelas, jadwal, presensi, dan posisi nilai di raport, tetapi tombol perubahan data dikunci khusus untuk Wali Kelas.`
        );
        kunciSeluruhKontrolEditDalam(main);
    } finally {
        sedangTerapkanRbacUI = false;
    }
}

// =========================================================
// 6. PANEL KELOLA GURU PENGGANTI SEMENTARA DI PANEL ADMIN (#/admin/akun)
// =========================================================
function sisipkanPanelGuruPenggantiDiAdmin() {
    const hash = window.location.hash.replace(/^#/, '').split('?')[0];
    if (hash !== '/admin/akun') return;
    if (document.getElementById('adm-substitute-panel')) return;

    const admMain = document.querySelector('.adm-main');
    if (!admMain) return;

    const semuaTugas = getSemuaPenugasanPengganti();
    const today = typeof getTodayDateString === 'function' ? getTodayDateString() : new Date().toISOString().slice(0, 10);
    const aktifList = semuaTugas.filter(t => t.aktif && (!t.sampaiTanggal || today <= t.sampaiTanggal));
    const schools = getDaftarSekolahTerdaftar();

    const rowsHTML = semuaTugas.length === 0
        ? `<div class="sp-empty-mini" style="padding:14px;">Belum ada penugasan Guru Pengganti Sementara. Gunakan tombol di kanan atas jika ada wali kelas yang cuti atau dinas luar.</div>`
        : `
            <div class="adm-sub-list">
                ${semuaTugas.map(t => {
                    const sch = schools.find(s => s.id === t.schoolId);
                    const kadaluarsa = t.sampaiTanggal && today > t.sampaiTanggal;
                    const masihAktif = t.aktif && !kadaluarsa;

                    return `
                        <div class="adm-sub-row ${masihAktif ? 'sub-is-active' : 'sub-is-ended'}">
                            <div>
                                <div class="sesi-badges-row" style="margin-bottom:4px;">
                                    ${masihAktif
                                        ? `<span class="rekap-status status-live">● Aktif Menggantikan</span>`
                                        : `<span class="rekap-status status-draft">${kadaluarsa ? 'Masa Tugas Berakhir' : 'Dicabut'}</span>`}
                                    <span class="day-badge">${escapeHtml(t.namaKelas)} (${escapeHtml(t.fase || '')})</span>
                                    ${sch ? `<span class="bentuk-chip">🏫 ${escapeHtml(sch.nama)}</span>` : ''}
                                </div>
                                <strong>🤝 ${escapeHtml(t.guruPenggantiNama)}</strong>
                                <span class="siswa-cell-sub"> menggantikan <strong>${escapeHtml(t.waliAsliNama || 'Wali Kelas')}</strong></span>
                                <div class="siswa-cell-sub">
                                    Berlaku: <strong>${formatTanggalIndo(t.mulaiTanggal)}</strong> s.d. <strong>${formatTanggalIndo(t.sampaiTanggal)}</strong>
                                    ${t.alasan ? ` • Keterangan: ${escapeHtml(t.alasan)}` : ''}
                                </div>
                            </div>

                            <div class="action-group">
                                ${masihAktif ? `
                                    <button type="button" class="btn-sm btn-soft-danger" onclick="cabutTugasGuruPengganti('${t.id}')">
                                        Cabut Akses
                                    </button>
                                ` : `
                                    <button type="button" class="btn-sm btn-soft-neutral" onclick="hapusRiwayatGuruPengganti('${t.id}')">
                                        Hapus Riwayat
                                    </button>
                                `}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;

    const panel = document.createElement('section');
    panel.id = 'adm-substitute-panel';
    panel.className = 'panel-card adm-sub-panel';
    panel.innerHTML = `
        <div class="panel-header panel-header-flex">
            <div>
                <span class="shortcut-tag" style="background:#ccfbf1; color:#0f766e;">INOVASI OPERASIONAL • SUBSTITUTE ACCESS</span>
                <h2 style="margin-top:4px;">🤝 Mode Guru Pengganti Sementara (${aktifList.length} Aktif)</h2>
                <p>Berikan akses penuh sementara suatu rombel kepada rekan guru pengganti saat wali kelas cuti/dinas luar tanpa membagikan password.</p>
            </div>
            <button type="button" class="btn btn-primary" onclick="bukaModalTugaskanGuruPengganti()">
                + Tugaskan Guru Pengganti
            </button>
        </div>
        ${rowsHTML}
    `;

    admMain.appendChild(panel);
}

function bukaModalTugaskanGuruPengganti() {
    const schools = getDaftarSekolahTerdaftar();
    const classes = getDaftarKelasTerdaftar();
    const users = initAdminUsersIfEmpty().filter(u => u.role === 'guru' && u.status === 'aktif');

    if (classes.length === 0 || users.length === 0) {
        showToast('Minimal harus ada 1 rombel kelas dan 1 akun guru aktif.', 'warning');
        return;
    }

    const today = typeof getTodayDateString === 'function' ? getTodayDateString() : new Date().toISOString().slice(0, 10);
    const plus7 = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

    const root = document.getElementById('admin-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="tutupModalAdmin()">
            <div class="modal-box" style="max-width: 540px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#ccfbf1; color:#0f766e;">GURU PENGGANTI SEMENTARA</span>
                        <h3>🤝 Tugaskan Akses Sementara Rombel</h3>
                        <p>Guru terpilih akan memiliki akses penuh wali kelas pada rombel tujuan hingga tanggal berakhir.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="tutupModalAdmin()">✕</button>
                </div>

                <form onsubmit="simpanTugasGuruPengganti(event)">
                    <div class="form-group">
                        <label for="sub-f-school">1. Pilih Sekolah *</label>
                        <select id="sub-f-school" class="form-control" onchange="perbaruiOpsiModalPengganti()">
                            ${schools.map(s => `<option value="${s.id}">${escapeHtml(s.nama)} (${s.npsn})</option>`).join('')}
                        </select>
                    </div>

                    <div class="form-group">
                        <label for="sub-f-class">2. Rombel / Kelas yang Digantikan *</label>
                        <select id="sub-f-class" class="form-control" required></select>
                    </div>

                    <div class="form-group">
                        <label for="sub-f-guru">3. Pilih Guru Pengganti *</label>
                        <select id="sub-f-guru" class="form-control" required></select>
                    </div>

                    <div class="form-grid-2">
                        <div class="form-group">
                            <label for="sub-f-mulai">Mulai Tanggal *</label>
                            <input type="date" id="sub-f-mulai" class="form-control" value="${today}" required>
                        </div>
                        <div class="form-group">
                            <label for="sub-f-sampai">Berlaku Sampai Tanggal *</label>
                            <input type="date" id="sub-f-sampai" class="form-control" value="${plus7}" required>
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="sub-f-alasan">Keterangan / Alasan (Opsional)</label>
                        <input type="text" id="sub-f-alasan" class="form-control"
                            placeholder="Contoh: Wali kelas cuti sakit / mengikuti diklat 1 minggu">
                    </div>

                    <div class="modal-actions">
                        <button type="button" class="btn btn-secondary" onclick="tutupModalAdmin()">Batal</button>
                        <button type="submit" class="btn btn-primary">✓ Aktifkan Guru Pengganti</button>
                    </div>
                </form>
            </div>
        </div>
    `;

    perbaruiOpsiModalPengganti();
}

function perbaruiOpsiModalPengganti() {
    const schId = document.getElementById('sub-f-school')?.value || '';
    const selCls = document.getElementById('sub-f-class');
    const selGuru = document.getElementById('sub-f-guru');
    if (!selCls || !selGuru) return;

    const classes = getDaftarKelasTerdaftar(schId);
    const allUsers = initAdminUsersIfEmpty();
    const gurus = allUsers.filter(u => u.role === 'guru' && u.status === 'aktif' && (!schId || u.schoolId === schId));

    selCls.innerHTML = classes.length === 0
        ? `<option value="">(Belum ada rombel di sekolah ini)</option>`
        : classes.map(c => {
            const wali = allUsers.find(u => u.id === c.waliKelasId || (u.subRole === 'Guru Kelas' && u.classId === c.id));
            return `<option value="${c.id}">${escapeHtml(c.namaKelas)} (${c.fase}) — Wali: ${escapeHtml(wali ? wali.nama : 'Belum ada')}</option>`;
        }).join('');

    selGuru.innerHTML = gurus.length === 0
        ? `<option value="">(Belum ada akun guru aktif di sekolah ini)</option>`
        : gurus.map(g => `
            <option value="${g.id}">${escapeHtml(g.nama)} (${escapeHtml(g.subRole)}${g.subRole === 'Guru Mapel' ? ' - ' + escapeHtml(g.mapelDiampu) : ' ' + escapeHtml(g.kelasDiampu || '')})</option>
        `).join('');
}

function simpanTugasGuruPengganti(event) {
    event.preventDefault();
    const schoolId = document.getElementById('sub-f-school')?.value || '';
    const classId = document.getElementById('sub-f-class')?.value || '';
    const guruId = document.getElementById('sub-f-guru')?.value || '';
    const mulaiTanggal = document.getElementById('sub-f-mulai')?.value || '';
    const sampaiTanggal = document.getElementById('sub-f-sampai')?.value || '';
    const alasan = (document.getElementById('sub-f-alasan')?.value || '').trim();

    if (!classId || !guruId) {
        showToast('Pilih rombel kelas dan guru pengganti terlebih dahulu.', 'warning');
        return;
    }
    if (sampaiTanggal < mulaiTanggal) {
        showToast('Tanggal berakhir tidak boleh lebih awal dari tanggal mulai.', 'warning');
        return;
    }

    const cls = getDaftarKelasTerdaftar().find(c => c.id === classId);
    const allUsers = initAdminUsersIfEmpty();
    const guru = allUsers.find(u => u.id === guruId);
    if (!cls || !guru) return;

    if (guru.subRole === 'Guru Kelas' && guru.classId === cls.id) {
        showToast(`${guru.nama} memang sudah menjadi Wali Kelas tetap di ${cls.namaKelas}.`, 'warning');
        return;
    }

    const waliAsli = allUsers.find(u => u.id === cls.waliKelasId || (u.subRole === 'Guru Kelas' && u.classId === cls.id));
    const list = getSemuaPenugasanPengganti();

    list.unshift({
        id: 'sub_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
        schoolId,
        classId: cls.id,
        namaKelas: cls.namaKelas,
        fase: cls.fase,
        guruPenggantiId: guru.id,
        guruPenggantiNama: guru.nama,
        waliAsliNama: waliAsli ? waliAsli.nama : 'Wali Kelas',
        mulaiTanggal,
        sampaiTanggal,
        alasan,
        aktif: true,
        createdAt: new Date().toISOString()
    });

    simpanSemuaPenugasanPengganti(list);
    catatLogAktivitasAdmin(
        'Tugaskan Guru Pengganti',
        'Keamanan & Akses',
        `${guru.nama} menggantikan di ${cls.namaKelas} (${mulaiTanggal} s.d. ${sampaiTanggal})`
    );

    tutupModalAdmin();
    showToast(`✓ ${guru.nama} kini memiliki akses sementara ${cls.namaKelas} s.d. ${formatTanggalIndo(sampaiTanggal)}!`, 'success');
    renderAdminAkunPage();
}

function cabutTugasGuruPengganti(subId) {
    if (!confirm('Cabut akses Guru Pengganti Sementara ini sekarang?')) return;
    const list = getSemuaPenugasanPengganti();
    const idx = list.findIndex(x => x.id === subId);
    if (idx === -1) return;

    list[idx].aktif = false;
    simpanSemuaPenugasanPengganti(list);
    catatLogAktivitasAdmin('Cabut Guru Pengganti', 'Keamanan & Akses', `Mencabut akses ${list[idx].guruPenggantiNama} di ${list[idx].namaKelas}`);
    showToast('✓ Akses Guru Pengganti Sementara telah dicabut.', 'info');
    renderAdminAkunPage();
}

function hapusRiwayatGuruPengganti(subId) {
    const list = getSemuaPenugasanPengganti().filter(x => x.id !== subId);
    simpanSemuaPenugasanPengganti(list);
    showToast('Riwayat penugasan dihapus.', 'info');
    renderAdminAkunPage();
}