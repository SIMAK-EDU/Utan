/* =========================================================
   TAHAP 1: DATABASE LOKAL, NOTIFIKASI, ROUTER URL & LOGIN
   ========================================================= */

// 1. PENYIMPANAN DATA LOKAL (LocalStorage)
const EduDB = {
    get(key, defaultValue = []) {
        try {
            const raw = localStorage.getItem('eduportal_' + key);
            return raw ? JSON.parse(raw) : defaultValue;
        } catch (e) {
            return defaultValue;
        }
    },
    set(key, value) {
        localStorage.setItem('eduportal_' + key, JSON.stringify(value));
    },
    getSession() {
        const s = this.get('session', null);
        if (!s || typeof s !== 'object') return null;
        const namaFinal = s.name || s.nama || s.username || 'Pengguna';
        return { ...s, name: namaFinal, nama: namaFinal };
    },
    setSession(user) {
        if (!user) {
            this.clearSession();
            return;
        }
        const namaFinal = user.name || user.nama || user.username || 'Pengguna';
        this.set('session', { ...user, name: namaFinal, nama: namaFinal });
    },
    clearSession() {
        localStorage.removeItem('eduportal_session');
    }
};

// 2. SISTEM NOTIFIKASI (TOAST)
function showToast(message, type = 'info') {
    const container = document.getElementById('toast-container');
    if (!container) return;

    const icons = {
        success: '✓',
        warning: '!',
        error: '✕',
        info: 'i'
    };

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.innerHTML = `
        <span class="toast-icon">${icons[type] || 'i'}</span>
        <span>${message}</span>
    `;

    container.appendChild(toast);

    setTimeout(() => {
        toast.style.opacity = '0';
        toast.style.transform = 'translateX(20px)';
        toast.style.transition = 'all 0.25s ease';
        setTimeout(() => toast.remove(), 260);
    }, 3200);
}

// Shortcut khusus untuk fitur yang belum aktif
function notifBelumBerfungsi(namaFitur = 'Fitur ini') {
    showToast(`${namaFitur} belum berfungsi. Akan segera diatur.`, 'warning');
}

// 3. MESIN ROUTER URL (MENGUBAH LINK SAAT PINDAH HALAMAN)
function navigateTo(path) {
    const cleanPath = path.startsWith('/') ? path : '/' + path;
    window.location.hash = '#' + cleanPath;
}

function parseRoute() {
    const rawHash = window.location.hash.replace(/^#/, '') || '/login';
    const [pathPart, queryPart] = rawHash.split('?');
    const params = {};

    if (queryPart) {
        new URLSearchParams(queryPart).forEach((val, key) => {
            params[key] = val;
        });
    }

    return { path: pathPart, params };
}

function handleRouteChange() {
    if (typeof initTenantAndMapelCore === 'function') {
        initTenantAndMapelCore();
    }
    if (typeof initGuruMapelRouting === 'function') {
        initGuruMapelRouting();
    }
    if (typeof initGuruRbacAndSubstitute === 'function') {
        initGuruRbacAndSubstitute();
    }
    const { path, params } = parseRoute();
    const session = EduDB.getSession();

    // Rute Login (Bisa diakses tanpa sesi)
    if (path === '/' || path === '/login') {
        renderLoginPage(null);
        return;
    }
    if (path === '/login/guru') {
        renderLoginPage('guru');
        return;
    }
    if (path === '/login/kepala-sekolah') {
        renderLoginPage('kepsek');
        return;
    }
    if (path === '/login/siswa') {
        renderLoginPage('siswa');
        return;
    }

    // Proteksi Halaman Internal: jika belum login, kembalikan ke /login
    if (!session) {
        showToast('Silakan login terlebih dahulu untuk mengakses halaman tersebut.', 'warning');
        navigateTo('/login');
        return;
    }

    // === PENANDA TAHAP 2: RUTE HALAMAN GURU, KEPSEK & SISWA AKAN DITEMPATKAN DI SINI ===
    // === RUTE HALAMAN GURU (TAHAP 2-5) ===
    // Guard Mode Maintenance, Sakelar Halaman (ON/OFF), Broadcast & Kunci Periode (Tahap 24)
    if (typeof jalankanGuardAdminDanBroadcast === 'function') {
        const diblokir = jalankanGuardAdminDanBroadcast(session, path, params);
        if (diblokir) return;
    }
    if (session.role === 'guru') {
        if (path === '/guru' || path === '/guru/dashboard') {
            renderGuruDashboard();
            return;
        }
        if (path === '/guru/data-kelas') {
            renderDataKelasHub();
            return;
        }
        if (path === '/guru/data-kelas/siswa') {
            if (typeof renderDataSiswaPage === 'function') {
                renderDataSiswaPage();
            } else {
                renderModulTahapBerikutnya('1.1 Data Siswa', 3, '/guru/data-kelas', 'Kembali ke Data Kelas', 'Data Kelas');
            }
            return;
        }
        if (path === '/guru/data-kelas/jadwal') {
            if (typeof renderJadwalPelajaranPage === 'function') {
                renderJadwalPelajaranPage();
            } else {
                renderModulTahapBerikutnya('1.2 Jadwal Pelajaran', 3, '/guru/data-kelas', 'Kembali ke Data Kelas', 'Data Kelas');
            }
            return;
        }
        if (path === '/guru/data-kelas/ekstrakurikuler') {
            if (typeof renderEkskulKelasPage === 'function') {
                renderEkskulKelasPage();
            } else {
                renderModulTahapBerikutnya('1.3 Ekstrakurikuler', 3, '/guru/data-kelas', 'Kembali ke Data Kelas', 'Data Kelas');
            }
            return;
        }
        if (path === '/guru/intrakurikuler') {
            renderIntrakurikulerHub();
            return;
        }
        if (path === '/guru/intrakurikuler/presensi') {
            if (typeof renderPresensiHarianPage === 'function') {
                renderPresensiHarianPage(params);
            } else {
                renderModulTahapBerikutnya('2.1 Presensi Harian', 4, '/guru/intrakurikuler', 'Kembali ke Intrakurikuler', 'Intrakurikuler');
            }
            return;
        }
        if (path === '/guru/intrakurikuler/rekap-presensi') {
            if (typeof renderRekapPresensiPage === 'function') {
                renderRekapPresensiPage(params);
            } else {
                renderModulTahapBerikutnya('2.2 Rekap Presensi', 5, '/guru/intrakurikuler', 'Kembali ke Intrakurikuler', 'Intrakurikuler');
            }
            return;
        }
        if (path === '/guru/intrakurikuler/penilaian') {
            if (typeof renderPenilaianAkademikPage === 'function') {
                renderPenilaianAkademikPage(params);
            } else {
                renderModulTahapBerikutnya('2.3 Penilaian Akademik', 8, '/guru/intrakurikuler', 'Kembali ke Intrakurikuler', 'Intrakurikuler');
            }
            return;
        }
        if (path === '/guru/intrakurikuler/rekap-penilaian') {
            if (typeof renderRekapPenilaianAkademikPage === 'function') {
                renderRekapPenilaianAkademikPage(params);
            } else {
                renderModulTahapBerikutnya('2.4 Rekap Penilaian Akademik', 9, '/guru/intrakurikuler', 'Kembali ke Intrakurikuler', 'Intrakurikuler');
            }
            return;
        }
        if (path === '/guru/intrakurikuler/penilaian-dpl') {
            if (typeof renderPenilaianDplPage === 'function') {
                renderPenilaianDplPage(params);
            } else {
                renderModulTahapBerikutnya('2.5 Penilaian DPL', 10, '/guru/intrakurikuler', 'Kembali ke Intrakurikuler', 'Intrakurikuler');
            }
            return;
        }
        if (path === '/guru/intrakurikuler/rekap-dpl') {
            if (typeof renderRekapDplPage === 'function') {
                renderRekapDplPage(params);
            } else {
                renderModulTahapBerikutnya('2.6 Rekap Penilaian DPL', 11, '/guru/intrakurikuler', 'Kembali ke Intrakurikuler', 'Intrakurikuler');
            }
            return;
        }
        if (path === '/guru/intrakurikuler/analisis-raport') {
            if (typeof renderAnalisisRaportPage === 'function') {
                renderAnalisisRaportPage(params);
            } else {
                renderModulTahapBerikutnya('2.7 Analisis Raport', 12, '/guru/intrakurikuler', 'Kembali ke Intrakurikuler', 'Intrakurikuler');
            }
            return;
        }
        if (path === '/guru/kokurikuler') {
            if (typeof renderKokurikulerHub === 'function') {
                renderKokurikulerHub();
            } else {
                renderHalamanBelumTersedia('Kokurikuler', '3');
            }
            return;
        }
        if (path === '/guru/kokurikuler/program') {
            if (typeof renderKokurikulerProgramPage === 'function') {
                renderKokurikulerProgramPage(params);
            } else {
                renderModulTahapBerikutnya('3.1 Perencanaan Kokurikuler', 13, '/guru/kokurikuler', 'Kembali ke Kokurikuler', 'Kokurikuler');
            }
            return;
        }
        if (path === '/guru/kokurikuler/formatif') {
            if (typeof renderKokurikulerFormatifPage === 'function') {
                renderKokurikulerFormatifPage(params);
            } else {
                renderModulTahapBerikutnya('3.2 Pelaksanaan & Asesmen Formatif', 14, '/guru/kokurikuler', 'Kembali ke Kokurikuler', 'Kokurikuler');
            }
            return;
        }
        if (path === '/guru/kokurikuler/sumatif') {
            if (typeof renderKokurikulerSumatifPage === 'function') {
                renderKokurikulerSumatifPage(params);
            } else {
                renderModulTahapBerikutnya('3.3 Asesmen Sumatif (Rubrik SB/B/C/K)', 15, '/guru/kokurikuler', 'Kembali ke Kokurikuler', 'Kokurikuler');
            }
            return;
        }
        if (path === '/guru/kokurikuler/rapor') {
            if (typeof renderKokurikulerRaporPage === 'function') {
                renderKokurikulerRaporPage(params);
            } else {
                renderModulTahapBerikutnya('3.4 Nilai & Rapor Kokurikuler', 16, '/guru/kokurikuler', 'Kembali ke Kokurikuler', 'Kokurikuler');
            }
            return;
        }
        if (path === '/guru/kokurikuler/evaluasi') {
            if (typeof renderKokurikulerEvaluasiPage === 'function') {
                renderKokurikulerEvaluasiPage(params);
            } else {
                renderModulTahapBerikutnya('3.5 Evaluasi & Tindak Lanjut Kokurikuler', 16, '/guru/kokurikuler', 'Kembali ke Kokurikuler', 'Kokurikuler');
            }
            return;
        }
        if (path === '/guru/ekstrakurikuler') {
            if (typeof renderEkskulHub === 'function') {
                renderEkskulHub();
            } else {
                renderHalamanBelumTersedia('Ekstrakurikuler', '4');
            }
            return;
        }
        if (path === '/guru/ekstrakurikuler/peserta') {
            if (typeof renderEkskulPesertaPage === 'function') {
                renderEkskulPesertaPage(params);
            } else {
                renderModulTahapBerikutnya('4.1 Peserta & Konfigurasi Ekskul', 17, '/guru/ekstrakurikuler', 'Kembali ke Ekstrakurikuler', 'Ekstrakurikuler');
            }
            return;
        }
        if (path === '/guru/ekstrakurikuler/presensi') {
            if (typeof renderEkskulPresensiPage === 'function') {
                renderEkskulPresensiPage(params);
            } else {
                renderModulTahapBerikutnya('4.2 Presensi & Jurnal Latihan', 18, '/guru/ekstrakurikuler', 'Kembali ke Ekstrakurikuler', 'Ekstrakurikuler');
            }
            return;
        }
        if (path === '/guru/ekstrakurikuler/penilaian') {
            if (typeof renderEkskulPenilaianPage === 'function') {
                renderEkskulPenilaianPage(params);
            } else {
                renderModulTahapBerikutnya('4.3 Penilaian & Uji Kecakapan Ekskul', 18, '/guru/ekstrakurikuler', 'Kembali ke Ekstrakurikuler', 'Ekstrakurikuler');
            }
            return;
        }
        if (path === '/guru/ekstrakurikuler/rapor') {
            if (typeof renderEkskulRaporPage === 'function') {
                renderEkskulRaporPage(params);
            } else {
                renderModulTahapBerikutnya('4.4 Rekap Nilai & Rapor Ekskul', 19, '/guru/ekstrakurikuler', 'Kembali ke Ekstrakurikuler', 'Ekstrakurikuler');
            }
            return;
        }
        if (path === '/guru/asesmen') {
            renderAsesmenHub();
            return;
        }
        if (path === '/guru/asesmen/formatif') {
            renderPilihMapelAsesmenPage('formatif');
            return;
        }
        if (path === '/guru/asesmen/sumatif') {
            renderPilihMapelAsesmenPage('sumatif');
            return;
        }
        if (path === '/guru/asesmen/sas') {
            if (typeof renderAsesmenSasPage === 'function') {
                renderAsesmenSasPage(params);
            } else {
                renderModulTahapBerikutnya('5.3 Sumatif Akhir Semester (SAS)', 22, '/guru/asesmen', 'Kembali ke Asesmen', 'Asesmen');
            }
            return;
        }
        if (path === '/guru/asesmen/rekap') {
            renderRekapSoalAsesmenPage(params);
            return;
        }
        if (path === '/guru/asesmen/buat') {
            if (typeof renderBuatSoalPage === 'function') {
                renderBuatSoalPage(params);
            } else {
                const mapelLabel = params.mapel ? ` (${params.mapel})` : '';
                renderModulTahapBerikutnya(`Penyusun Soal Asesmen${mapelLabel}`, 7, '/guru/asesmen', 'Kembali ke Asesmen', 'Asesmen');
            }
            return;
        }
        if (path === '/guru/asesmen/preview') {
            if (typeof renderPreviewAsesmenPage === 'function') {
                renderPreviewAsesmenPage(params);
            } else {
                renderModulTahapBerikutnya('Pratinjau Soal Asesmen', 7, '/guru/asesmen/rekap', 'Kembali ke Rekap Soal', 'Rekap Soal');
            }
            return;
        }
        if (path === '/guru/asesmen/pantau') {
            if (typeof renderPantauAsesmenPage === 'function') {
                renderPantauAsesmenPage(params);
            } else {
                renderModulTahapBerikutnya('Pemantauan Asesmen Real-Time', 9, '/guru/asesmen/rekap', 'Kembali ke Rekap Soal', 'Rekap Soal');
            }
            return;
        }

        // Jika alamat URL guru tidak dikenal, arahkan ke dashboard guru
        navigateTo('/guru/dashboard');
        return;
    }
    // Pastikan pita Mode Pratinjau Admin tampil jika sedang Impersonasi
 if (typeof renderBannerImpersonasiAdmin === 'function') {
     renderBannerImpersonasiAdmin();
 }

 // === RUTE PANEL ADMIN (TAHAP 23 - 25) ===
 if (session.role === 'admin') {
     if (path === '/admin/dashboard' || path === '/admin') {
         if (typeof renderAdminDashboardPage === 'function') renderAdminDashboardPage();
         return;
     }
     if (path === '/admin/akun') {
         if (typeof renderAdminAkunPage === 'function') renderAdminAkunPage(params);
         return;
     }
     if (path === '/admin/halaman') {
         if (typeof renderAdminHalamanPage === 'function') renderAdminHalamanPage(params);
         else if (typeof renderAdminTahapBerikutnya === 'function') renderAdminTahapBerikutnya('Manajemen Halaman & Fitur', 24, 'halaman');
         return;
     }
     if (path === '/admin/pengaturan') {
         if (typeof renderAdminPengaturanPage === 'function') renderAdminPengaturanPage(params);
         else if (typeof renderAdminTahapBerikutnya === 'function') renderAdminTahapBerikutnya('Maintenance & Pengaturan Global', 24, 'pengaturan');
         return;
     }
     if (path === '/admin/aktivitas') {
         if (typeof renderAdminAktivitasPage === 'function') renderAdminAktivitasPage(params);
         else if (typeof renderAdminTahapBerikutnya === 'function') renderAdminTahapBerikutnya('Log Aktivitas (Audit Trail)', 25, 'aktivitas');
         return;
     }
     if (path === '/admin/database') {
         if (typeof renderAdminDatabasePage === 'function') renderAdminDatabasePage(params);
         else if (typeof renderAdminTahapBerikutnya === 'function') renderAdminTahapBerikutnya('Backup, Restore & Memori', 25, 'database');
         return;
     }
     navigateTo('/admin/dashboard');
     return;
 }

    // === RUTE KEPALA SEKOLAH & SISWA (AKAN DILENGKAPI DI TAHAP 5) ===
    if (session.role === 'kepsek' && typeof renderKepsekDashboard === 'function') {
        renderKepsekDashboard();
        return;
    }
    if (session.role === 'siswa') {
        if (path === '/siswa/asesmen' && typeof renderLaksanakanAsesmenSiswaPage === 'function') {
            renderLaksanakanAsesmenSiswaPage(params);
            return;
        }
        if (typeof renderSiswaDashboard === 'function') {
            renderSiswaDashboard();
            return;
        }
    }

    renderPlaceholderDashboard(session, path);
}


// 4. TAMPILAN HALAMAN DEPAN (PORTAL LOGIN)
function renderLoginPage(selectedRole) {
    const app = document.getElementById('app');

    let rightPanelContent = '';

    if (!selectedRole) {
        // Tampilan Awal: 3 Pilihan Login Profesional
        rightPanelContent = `
            <div class="login-header">
                <h2>Selamat Datang</h2>
                <p>Pilih peran Anda untuk masuk ke sistem administrasi dan asesmen.</p>
            </div>

            <div class="role-list">
                <button type="button" class="role-card-btn" onclick="navigateTo('/login/guru')">
                    <div class="role-icon">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
                    </div>
                    <div class="role-info">
                        <h3>Login Guru</h3>
                        <span>Kelola data kelas, presensi, dan asesmen siswa</span>
                    </div>
                    <span class="role-arrow">→</span>
                </button>

                <button type="button" class="role-card-btn" onclick="navigateTo('/login/kepala-sekolah')">
                    <div class="role-icon">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                    </div>
                    <div class="role-info">
                        <h3>Login Kepala Sekolah</h3>
                        <span>Pemantauan administrasi dan laporan satuan pendidikan</span>
                    </div>
                    <span class="role-arrow">→</span>
                </button>

                <button type="button" class="role-card-btn" onclick="navigateTo('/login/siswa')">
                    <div class="role-icon">
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                    </div>
                    <div class="role-info">
                        <h3>Login Siswa</h3>
                        <span>Akses jadwal, asesmen formatif, dan sumatif</span>
                    </div>
                    <span class="role-arrow">→</span>
                </button>
            </div>
        `;
    } else {
        // Form Login Berdasarkan Peran yang Dipilih
        const roleMeta = {
            guru: {
                title: 'Login Guru',
                subtitle: 'Masukkan akun pendidik Anda untuk melanjutkan.',
                placeholderUser: 'Contoh: guru',
                demo: 'Akun Uji Coba: username <b>guru</b> | password <b>123456</b>'
            },
            kepsek: {
                title: 'Login Kepala Sekolah',
                subtitle: 'Masukkan kredensial pimpinan satuan pendidikan.',
                placeholderUser: 'Contoh: kepsek',
                demo: 'Akun Uji Coba: username <b>kepsek</b> | password <b>123456</b>'
            },
            siswa: {
                title: 'Login Siswa',
                subtitle: 'Gunakan akun yang telah dibuat oleh Guru Kelas Anda.',
                placeholderUser: 'Masukkan Username Siswa',
                demo: 'Akun siswa dibuat melalui menu <b>Data Kelas → Data Siswa</b>.'
            }
        };

        const info = roleMeta[selectedRole];

        // Khusus Login Guru: Menampilkan tombol ukuran kecil "Daftar akun" & "Cek akun"
        const guruExtraButtons = selectedRole === 'guru' ? `
            <div class="guru-sub-actions">
                <button type="button" class="btn-mini-link" onclick="notifBelumBerfungsi('Daftar akun')">
                    Daftar akun
                </button>
                <button type="button" class="btn-mini-link" onclick="notifBelumBerfungsi('Cek akun')">
                    Cek akun
                </button>
            </div>
        ` : '';

        rightPanelContent = `
            <button type="button" class="back-role-btn" onclick="navigateTo('/login')">
                ← Kembali ke pilihan login
            </button>

            <div class="login-header">
                <h2>${info.title}</h2>
                <p>${info.subtitle}</p>
            </div>

            <form id="login-form" onsubmit="prosesLogin(event, '${selectedRole}')">
                <div class="form-group">
                    <label for="login-username">Username / ID Pengguna</label>
                    <input type="text" id="login-username" class="form-control" placeholder="${info.placeholderUser}" required autocomplete="username">
                </div>

                <div class="form-group">
                    <label for="login-password">Kata Sandi</label>
                    <input type="password" id="login-password" class="form-control" placeholder="Masukkan kata sandi" required autocomplete="current-password">
                </div>

                <button type="submit" class="btn btn-primary btn-full">
                    Masuk ke Portal
                </button>
            </form>

            ${guruExtraButtons}

            <div class="demo-hint">${info.demo}</div>
        `;
    }

    app.innerHTML = `
        <div class="login-page">
            <section class="login-hero">
                <div class="brand-badge">
                    <div class="brand-logo">EA</div>
                    <span class="brand-name">EduAdmin & Asesmen</span>
                </div>

                <div class="hero-content">
                    <span class="hero-tag">PLATFORM PENDIDIKAN TERPADU</span>
                    <h1>Administrasi Sekolah & Wadah Asesmen Digital</h1>
                    <p>
                        Kelola data kelas, presensi harian, rekap kehadiran, hingga pelaksanaan asesmen formatif,
                        sumatif, dan sumatif akhir semester dalam satu sistem yang rapi dan terstruktur.
                    </p>

                    <div class="hero-features">
                        <div class="hero-feat-item">Manajemen Data Kelas & Siswa</div>
                        <div class="hero-feat-item">Presensi & Rekap Real-time</div>
                        <div class="hero-feat-item">Asesmen Formatif & Sumatif</div>
                        <div class="hero-feat-item">Navigasi Halaman Modern</div>
                    </div>
                </div>

                <div class="hero-footer">
                    &copy; ${new Date().getFullYear()} Sistem Administrasi & Asesmen Pendidikan
                </div>
            </section>

            <section class="login-panel">
                <div class="login-box">
                    ${rightPanelContent}
                </div>
            </section>
        </div>
    `;
if (typeof pasangTombolAdminPadaLogin === 'function') {
     pasangTombolAdminPadaLogin();
 }
}

// 5. LOGIKA PROSES LOGIN
function prosesLogin(event, role) {
    event.preventDefault();
    const username = document.getElementById('login-username').value.trim();
    const password = document.getElementById('login-password').value.trim();

    if (role === 'guru') {
        if (username === 'guru' && password === '123456') {
            EduDB.setSession({ role: 'guru', name: 'Guru Kelas', username: 'guru' });
            showToast('Login Guru berhasil!', 'success');
            navigateTo('/guru/dashboard');
            return;
        }
    } else if (role === 'kepsek') {
        if (username === 'kepsek' && password === '123456') {
            EduDB.setSession({ role: 'kepsek', name: 'Kepala Sekolah', username: 'kepsek' });
            showToast('Login Kepala Sekolah berhasil!', 'success');
            navigateTo('/kepsek/dashboard');
            return;
        }
    } else if (role === 'siswa') {
        // Mengecek akun siswa hasil generate dari Data Siswa (Tahap 3)
        const daftarSiswa = EduDB.get('siswa', []);
        const siswaCocok = daftarSiswa.find(
            s => s.account && s.account.username === username && s.account.password === password
        );

        if (siswaCocok) {
            EduDB.setSession({ role: 'siswa', name: siswaCocok.nama, username: username });
            showToast(`Selamat datang, ${siswaCocok.nama}!`, 'success');
            navigateTo('/siswa/dashboard');
            return;
        }
    }

    showToast('Username atau kata sandi tidak sesuai.', 'error');
}

function logout() {
    EduDB.clearSession();
    showToast('Anda telah keluar dari sistem.', 'info');
    navigateTo('/login');
}

// TAMPILAN SEMENTARA TAHAP 1 (Akan diganti total di Tahap 2)
function renderPlaceholderDashboard(session, currentPath) {
    const app = document.getElementById('app');
    app.innerHTML = `
        <div style="max-width: 640px; margin: 80px auto; background: #fff; padding: 36px; border-radius: 16px; border: 1px solid #e2e8f0; text-align: center;">
            <h2 style="margin-bottom: 10px;">Tahap 1 Berhasil Berjalan!</h2>
            <p style="color: #475569; margin-bottom: 18px;">
                Anda masuk sebagai <b>${session.name}</b>.<br>
                Perhatikan alamat URL di atas browser Anda sekarang berubah menjadi:<br>
                <code style="background: #eff6ff; color: #1e40af; padding: 4px 10px; border-radius: 6px; display: inline-block; margin-top: 8px;">#${currentPath}</code>
            </p>
            <p style="font-size: 0.9rem; color: #64748b; margin-bottom: 24px;">
                Halaman Dashboard Guru lengkap akan dipasang pada Tahap 2.
            </p>
            <button class="btn btn-primary" onclick="logout()">Keluar (Logout)</button>
        </div>
    `;
}

// JALANKAN ROUTER SAAT HALAMAN DIMUAT & SAAT URL BERUBAH
window.addEventListener('hashchange', handleRouteChange);
window.addEventListener('load', handleRouteChange);