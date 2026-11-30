/* =========================================================
   UPGRADE UI/UX PROFESIONAL PANEL ADMIN (EXECUTIVE COMMAND CENTER)
   - TERISOLASI PENUH PADA RUTE /admin (body.adm70-pro-ui)
   - PITA KOMANDO EKSEKUTIF LIVE (SEKOLAH, KEPSEK, GURU, PENDING)
   - PENYELARASAN TABEL RESPONSIF, BADGE PERAN/STATUS & KARTU
   - AMAN 100% UNTUK SEMUA ONCLICK, FORM, MODAL & NOTIF TAHAP 68
   ========================================================= */

(function () {
    let isEnhancing = false;
    let rafTimer = 0;

    function getHashPath() {
        return (window.location.hash.replace(/^#/, '').split('?')[0] || '/').toLowerCase();
    }

    function isAdminRoute() {
        const p = getHashPath();
        return p === '/admin' || p.startsWith('/admin/');
    }

    function esc(str) {
        if (typeof escapeHtml === 'function') return escapeHtml(str);
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatTodayIndo() {
        try {
            return new Date().toLocaleDateString('id-ID', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                year: 'numeric'
            });
        } catch (e) {
            return '';
        }
    }

    function collectLiveAdminMetrics() {
        let schoolCount = 0;
        let kepsekCount = 0;
        let guruAktifCount = 0;
        let pendingCount = 0;
        let totalUsers = 0;

        try {
            const schools = typeof getDaftarSekolahTerdaftar === 'function' ? getDaftarSekolahTerdaftar() : [];
            schoolCount = Array.isArray(schools) ? schools.length : 0;
        } catch (e) {}

        try {
            const users = typeof initAdminUsersIfEmpty === 'function'
                ? initAdminUsersIfEmpty()
                : (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function' ? EduDB.getRaw('admin_users', []) : []);

            if (Array.isArray(users)) {
                totalUsers = users.length;
                users.forEach(u => {
                    const st = String(u.status || 'aktif').toLowerCase();
                    if (st === 'pending') {
                        pendingCount++;
                        return;
                    }
                    if (st === 'nonaktif') return;
                    if (u.role === 'kepsek') kepsekCount++;
                    if (u.role === 'guru') guruAktifCount++;
                });
            }
        } catch (e) {}

        let unreadAlerts = 0;
        try {
            if (typeof ksAkunGetAdminSecurityAlerts === 'function') {
                unreadAlerts = ksAkunGetAdminSecurityAlerts().filter(a => !a.read).length;
            }
        } catch (e) {}

        return { schoolCount, kepsekCount, guruAktifCount, pendingCount, totalUsers, unreadAlerts };
    }

    function getAdminMainContainer() {
        return (
            document.querySelector('#app main') ||
            document.querySelector('.admin-main') ||
            document.querySelector('.admin-content') ||
            document.querySelector('#app .container') ||
            document.getElementById('app')
        );
    }

    // 1. Sisipkan / perbarui Pita Komando Eksekutif di atas ruang kerja Admin
    function syncExecutiveCommandStrip(mainEl) {
        if (!mainEl) return;
        const m = collectLiveAdminMetrics();
        const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
        const adminName = sess?.nama || 'Administrator Portal';

        let strip = document.getElementById('adm70-command-strip');
        const fingerprint = `${adminName}|${m.schoolCount}|${m.kepsekCount}|${m.guruAktifCount}|${m.pendingCount}|${m.unreadAlerts}`;

        if (strip && strip.dataset.fp === fingerprint && strip.parentElement === mainEl) {
            return;
        }

        if (!strip) {
            strip = document.createElement('section');
            strip.id = 'adm70-command-strip';
            strip.className = 'adm70-hero-strip no-print';
        }
        strip.dataset.fp = fingerprint;

        strip.innerHTML = `
            <div class="adm70-hero-top">
                <div class="adm70-hero-info">
                    <div class="adm70-eyebrow-row">
                        <span class="adm70-eyebrow">PANEL KENDALI SUPER ADMIN</span>
                        <span class="adm70-date-chip">📅 ${esc(formatTodayIndo())}</span>
                        ${m.unreadAlerts > 0
                            ? `<span class="adm70-alert-chip">🔔 ${m.unreadAlerts} Notifikasi Keamanan Baru</span>`
                            : `<span class="adm70-ok-chip">✓ Sistem Terkendali</span>`}
                    </div>
                    <h2>Pusat Administrasi & Manajemen Portal Sekolah</h2>
                    <p>Masuk sebagai <strong>${esc(adminName)}</strong> • Kelola pendaftaran sekolah, kredensial Kepala Sekolah & Guru, hak akses halaman, serta pantauan keamanan sistem.</p>
                </div>
            </div>

            <div class="adm70-kpi-row">
                <div class="adm70-kpi-card kpi-indigo">
                    <div class="adm70-kpi-ico">🏫</div>
                    <div>
                        <span>Sekolah Terdaftar</span>
                        <strong>${m.schoolCount}</strong>
                    </div>
                </div>
                <div class="adm70-kpi-card kpi-emerald">
                    <div class="adm70-kpi-ico">🏛️</div>
                    <div>
                        <span>Kepala Sekolah Aktif</span>
                        <strong>${m.kepsekCount}</strong>
                    </div>
                </div>
                <div class="adm70-kpi-card kpi-sky">
                    <div class="adm70-kpi-ico">👨‍🏫</div>
                    <div>
                        <span>Guru Aktif</span>
                        <strong>${m.guruAktifCount}</strong>
                    </div>
                </div>
                <div class="adm70-kpi-card ${m.pendingCount > 0 ? 'kpi-amber' : 'kpi-slate'}">
                    <div class="adm70-kpi-ico">${m.pendingCount > 0 ? '⏳' : '✅'}</div>
                    <div>
                        <span>Menunggu Persetujuan</span>
                        <strong>${m.pendingCount}</strong>
                    </div>
                </div>
            </div>
        `;

        // Posisikan di paling atas area kerja (tepat di atas pita notifikasi Tahap 68 bila ada)
        if (strip.parentElement !== mainEl || mainEl.firstElementChild !== strip) {
            mainEl.prepend(strip);
        }
    }

    // 2. Bungkus tabel yang belum responsif & rapikan lencana teks status/peran
    function polishAdminTablesAndBadges(root) {
        if (!root) return;

        // Pastikan setiap tabel punya wadah gulir horizontal agar rapi di tablet/HP
        root.querySelectorAll('table').forEach(tbl => {
            if (tbl.closest('.modal-box') && tbl.closest('.table-responsive')) return;
            if (!tbl.classList.contains('adm70-table-styled')) {
                tbl.classList.add('adm70-table-styled');
            }
            const parent = tbl.parentElement;
            if (parent && !parent.classList.contains('table-responsive') && !parent.classList.contains('adm70-table-scroll')) {
                const wrap = document.createElement('div');
                wrap.className = 'adm70-table-scroll';
                parent.insertBefore(wrap, tbl);
                wrap.appendChild(tbl);
            }
        });

        // Warnai badge status & peran dengan palet enterprise lembut
        const badgeNodes = root.querySelectorAll(
            'span.badge, span[class*="badge"], span[class*="pill"], span[class*="status"], td > span, td > small'
        );
        badgeNodes.forEach(el => {
            if (el.dataset.adm70Badge === '1') return;
            if (el.closest('#adm70-command-strip') || el.closest('#admin-ak68-sec-banner')) return;
            if (el.children.length > 0) return;

            const raw = (el.textContent || '').trim();
            if (!raw || raw.length > 34) return;
            const t = raw.toLowerCase();

            let tone = '';
            if (t === 'aktif' || t === 'active' || t === 'disetujui' || t === 'approved' || t === 'selesai') {
                tone = 'adm70-pill-emerald';
            } else if (t === 'pending' || t === 'menunggu' || t.includes('tunggu')) {
                tone = 'adm70-pill-amber';
            } else if (t === 'nonaktif' || t === 'inactive' || t === 'ditolak' || t === 'diblokir') {
                tone = 'adm70-pill-rose';
            } else if (t === 'kepsek' || t === 'kepala sekolah') {
                tone = 'adm70-pill-teal';
            } else if (t === 'admin' || t === 'super admin') {
                tone = 'adm70-pill-indigo';
            } else if (t === 'guru' || t === 'guru kelas' || t === 'guru mapel') {
                tone = 'adm70-pill-sky';
            } else if (t === 'siswa' || t === 'peserta didik') {
                tone = 'adm70-pill-slate';
            }

            if (tone) {
                el.classList.add('adm70-pill', tone);
                el.dataset.adm70Badge = '1';
            }
        });
    }

    function applyAdminPolish() {
        if (isEnhancing) return;
        const active = isAdminRoute();
        document.body.classList.toggle('adm70-pro-ui', active);

        if (!active) {
            document.getElementById('adm70-command-strip')?.remove();
            return;
        }

        const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
        if (sess && sess.role && sess.role !== 'admin') {
            document.body.classList.remove('adm70-pro-ui');
            return;
        }

        isEnhancing = true;
        try {
            const mainEl = getAdminMainContainer();
            if (mainEl) {
                syncExecutiveCommandStrip(mainEl);
                polishAdminTablesAndBadges(mainEl);
            }
        } catch (err) {
            console.error('[Admin UI Polish]', err);
        } finally {
            setTimeout(() => { isEnhancing = false; }, 30);
        }
    }

    function schedulePolish() {
        if (isEnhancing) return;
        if (rafTimer) cancelAnimationFrame(rafTimer);
        rafTimer = requestAnimationFrame(() => {
            rafTimer = 0;
            applyAdminPolish();
        });
    }

    window.adm70RefreshUI = applyAdminPolish;

    window.addEventListener('hashchange', () => {
        setTimeout(schedulePolish, 40);
        setTimeout(schedulePolish, 240);
    });

    window.addEventListener('DOMContentLoaded', () => {
        setTimeout(schedulePolish, 60);
        setTimeout(schedulePolish, 320);

        const appEl = document.getElementById('app');
        if (appEl && typeof MutationObserver !== 'undefined') {
            const obs = new MutationObserver(() => {
                if (isEnhancing) return;
                if (isAdminRoute()) schedulePolish();
                else if (document.body.classList.contains('adm70-pro-ui')) {
                    document.body.classList.remove('adm70-pro-ui');
                }
            });
            obs.observe(appEl, { childList: true, subtree: true });
        }
    });
})();