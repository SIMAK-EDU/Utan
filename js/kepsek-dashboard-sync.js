/* =========================================================
   SINKRONISASI OTOMATIS STATUS 13 MODUL DI DASHBOARD & SIDEBAR
   PORTAL KEPALA SEKOLAH (DINAMIS BERDASARKAN KEPSEK_PAGE_RENDERERS)
   ========================================================= */

(function () {
    const KS_MODULE_MATCHERS = [
        {
            canonical: '/kepsek/profil-sekolah',
            aliases: ['/kepsek/profil', '/kepsek/profil-sekolah'],
            keywords: ['profil sekolah']
        },
        {
            canonical: '/kepsek/gtk',
            aliases: ['/kepsek/gtk', '/kepsek/manajemen-gtk', '/kepsek/guru', '/kepsek/manajemen-guru'],
            keywords: ['manajemen guru', 'tenaga kependidikan', 'gtk']
        },
        {
            canonical: '/kepsek/peserta-didik',
            aliases: ['/kepsek/peserta-didik', '/kepsek/manajemen-peserta-didik', '/kepsek/siswa'],
            keywords: ['peserta didik', 'kesiswaan']
        },
        {
            canonical: '/kepsek/kurikulum-pembelajaran',
            aliases: ['/kepsek/kurikulum-pembelajaran', '/kepsek/kurikulum'],
            keywords: ['kurikulum', 'pembelajaran']
        },
        {
            canonical: '/kepsek/supervisi-akademik',
            aliases: ['/kepsek/supervisi-akademik', '/kepsek/supervisi'],
            keywords: ['supervisi']
        },
        {
            canonical: '/kepsek/program-kerja',
            aliases: ['/kepsek/program-kerja', '/kepsek/proker', '/kepsek/program-kerja-kepsek'],
            keywords: ['program kerja']
        },
        {
            canonical: '/kepsek/monev',
            aliases: ['/kepsek/monev', '/kepsek/monitoring-evaluasi', '/kepsek/monitoring'],
            keywords: ['monitoring', 'monev']
        },
        {
            canonical: '/kepsek/sarana-prasarana',
            aliases: ['/kepsek/sarana-prasarana', '/kepsek/sarpras', '/kepsek/sarana-dan-prasarana'],
            keywords: ['sarana', 'prasarana', 'sarpras']
        },
        {
            canonical: '/kepsek/keuangan',
            aliases: ['/kepsek/keuangan', '/kepsek/keuangan-anggaran', '/kepsek/keuangan-dan-anggaran'],
            keywords: ['keuangan', 'anggaran']
        },
        {
            canonical: '/kepsek/administrasi-persuratan',
            aliases: ['/kepsek/administrasi-persuratan', '/kepsek/persuratan', '/kepsek/administrasi-dan-persuratan', '/kepsek/administrasi'],
            keywords: ['administrasi', 'persuratan', 'surat']
        },
        {
            canonical: '/kepsek/rapat-agenda',
            aliases: ['/kepsek/rapat-agenda', '/kepsek/rapat', '/kepsek/rapat-dan-agenda', '/kepsek/agenda'],
            keywords: ['rapat', 'agenda']
        },
        {
            canonical: '/kepsek/laporan-dokumentasi',
            aliases: ['/kepsek/laporan-dokumentasi', '/kepsek/laporan', '/kepsek/dokumentasi', '/kepsek/laporan-dan-dokumentasi'],
            keywords: ['laporan', 'dokumentasi']
        },
        {
            canonical: '/kepsek/pengaturan-akun',
            aliases: ['/kepsek/pengaturan-akun', '/kepsek/akun', '/kepsek/pengaturan', '/kepsek/profil-akun'],
            keywords: ['pengaturan akun', 'akun']
        }
    ];

    function normText(str) {
        return String(str || '').toLowerCase().replace(/\s+/g, ' ').trim();
    }

    function extractRouteFromElement(el) {
        if (!el) return '';
        const direct = el.getAttribute('data-route') || el.getAttribute('data-path') || '';
        if (direct && direct.startsWith('/kepsek')) return direct.split('?')[0];

        const href = el.getAttribute('href') || '';
        if (href.includes('#/kepsek')) {
            return href.slice(href.indexOf('#') + 1).split('?')[0];
        }

        const onclick = el.getAttribute('onclick') || '';
        const m = onclick.match(/['"](\/kepsek\/[^'"]+)['"]/);
        if (m && m[1]) return m[1].split('?')[0];

        return '';
    }

    function findRendererForRule(rule) {
        const reg = window.KEPSEK_PAGE_RENDERERS || {};
        for (const alias of rule.aliases) {
            if (typeof reg[alias] === 'function') return reg[alias];
        }
        // Cek kunci lain di KEPSEK_PAGE_RENDERERS yang mengandung kata kunci modul
        for (const [k, fn] of Object.entries(reg)) {
            if (typeof fn !== 'function') continue;
            const kl = k.toLowerCase();
            if (rule.keywords.some(kw => kl.includes(kw.split(' ')[0]))) {
                return fn;
            }
        }
        return null;
    }

    function matchRuleByRouteOrTitle(route, titleText) {
        const r = normText(route);
        const t = normText(titleText);

        for (const rule of KS_MODULE_MATCHERS) {
            if (r && rule.aliases.some(a => a === r)) return rule;
        }
        for (const rule of KS_MODULE_MATCHERS) {
            if (t && rule.keywords.some(kw => t.includes(kw))) return rule;
        }
        for (const rule of KS_MODULE_MATCHERS) {
            if (r && rule.keywords.some(kw => r.includes(kw.split(' ')[0]))) return rule;
        }
        return null;
    }

    // 1. Pastikan seluruh alias rute yang dipakai sidebar/dashboard terdaftar ke renderer aslinya
    function syncRendererAliasesFromDOM() {
        window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};
        const reg = window.KEPSEK_PAGE_RENDERERS;

        // Daftarkan semua alias standar untuk setiap modul yang punya renderer
        KS_MODULE_MATCHERS.forEach(rule => {
            const fn = findRendererForRule(rule);
            if (!fn) return;
            rule.aliases.forEach(alias => {
                if (typeof reg[alias] !== 'function') reg[alias] = fn;
            });
        });

        // Pindai rute aktual yang terpasang pada tombol/link sidebar agar 100% cocok
        const navNodes = document.querySelectorAll('aside [onclick], aside a[href], nav [onclick], nav a[href], .ks-sidebar [onclick], .ks-sidebar a[href]');
        navNodes.forEach(node => {
            const route = extractRouteFromElement(node);
            if (!route || route === '/kepsek/dashboard' || route === '/kepsek') return;
            if (typeof reg[route] === 'function') return;
            const rule = matchRuleByRouteOrTitle(route, node.textContent || '');
            if (rule) {
                const fn = findRendererForRule(rule);
                if (fn) reg[route] = fn;
            }
        });
    }

    function isRouteActive(route, titleText) {
        const reg = window.KEPSEK_PAGE_RENDERERS || {};
        if (route && typeof reg[route] === 'function') return true;
        const rule = matchRuleByRouteOrTitle(route, titleText);
        if (!rule) return false;
        return Boolean(findRendererForRule(rule));
    }

    function resolveBestRoute(route, titleText) {
        const reg = window.KEPSEK_PAGE_RENDERERS || {};
        if (route && typeof reg[route] === 'function') return route;
        const rule = matchRuleByRouteOrTitle(route, titleText);
        if (!rule) return route || '';
        for (const alias of rule.aliases) {
            if (typeof reg[alias] === 'function') return alias;
        }
        return rule.canonical;
    }

    function navigateToRoute(route) {
        if (!route) return;
        if (typeof window.ksNavigate === 'function') {
            window.ksNavigate(route);
        } else if (typeof window.navigateTo === 'function') {
            window.navigateTo(route);
        } else {
            window.location.hash = '#' + route;
        }
    }

    // 2. Sinkronkan titik indikator sidebar + kartu Dashboard Kepala Sekolah
    function syncKepsekDashboardStatusUI() {
        const hashPath = (window.location.hash.replace(/^#/, '').split('?')[0]) || '/';
        if (!hashPath.startsWith('/kepsek')) return;

        syncRendererAliasesFromDOM();

        // A. Perbarui titik indikator status pada sidebar
        const sidebarItems = document.querySelectorAll('.ks-sidebar button, .ks-sidebar a, aside button, aside a');
        sidebarItems.forEach(item => {
            const route = extractRouteFromElement(item);
            if (!route || route === '/kepsek/dashboard' || route === '/kepsek') return;
            const active = isRouteActive(route, item.textContent || '');
            if (!active) return;

            const dot = item.querySelector('.ks-nav-dot, .ks-dot, .nav-dot, .status-dot, [class*="dot"]');
            if (dot && !dot.classList.contains('ks-sync-dot-ok')) {
                dot.classList.add('ks-sync-dot-ok', 'is-active', 'active');
                dot.classList.remove('is-soon', 'is-dev', 'is-pending', 'pending', 'inactive');
            }
        });

        // B. Perbarui seluruh kartu modul di halaman Dashboard Kepala Sekolah
        const isDashboard = hashPath === '/kepsek/dashboard' || hashPath === '/kepsek' || hashPath === '/kepsek/';
        if (!isDashboard) return;

        const mainRoot = document.querySelector('#app main') || document.querySelector('.ks-main') || document.querySelector('#app');
        if (!mainRoot) return;

        // Cari semua lencana bertuliskan "Belum Berfungsi" / "Segera Hadir" / "Dalam Pengembangan"
        const badgeCandidates = mainRoot.querySelectorAll('span, em, div, small');
        badgeCandidates.forEach(badge => {
            if (badge.children.length > 1) return;
            const txt = normText(badge.textContent);
            if (!txt) return;
            const isUnfinishedLabel =
                txt.includes('belum berfungsi') ||
                txt.includes('segera hadir') ||
                txt.includes('dalam pengembangan') ||
                txt.includes('belum aktif');
            if (!isUnfinishedLabel) return;

            // Temukan kartu pembungkus terdekat
            const card = badge.closest('article, .ks-module-card, .ks-card, .ks-dash-card, .card, [onclick], a');
            if (!card) return;

            const titleEl = card.querySelector('h2, h3, h4, strong, .ks-card-title, .ks-mod-title');
            const titleText = titleEl ? titleEl.textContent : card.textContent;

            let route = extractRouteFromElement(card);
            if (!route) {
                const actionEl = card.querySelector('button[onclick], a[href], [data-route]');
                route = extractRouteFromElement(actionEl);
            }

            const active = isRouteActive(route, titleText);
            if (!active) return;

            const targetRoute = resolveBestRoute(route, titleText);

            // Ganti lencana "Belum Berfungsi" -> "✓ Aktif"
            badge.textContent = '✓ Aktif';
            badge.classList.remove('ks-dev-pill', 'is-dev', 'is-soon', 'is-pending', 'badge-warning');
            badge.classList.add('ks-active-pill', 'ks-sync-active-badge');
            badge.setAttribute('data-ks-synced', '1');

            card.classList.remove('is-disabled', 'is-locked', 'is-dev', 'is-pending');
            card.classList.add('ks-sync-card-active');

            // Pastikan tombol "Buka Halaman" aktif & langsung membuka modul
            const footerAction = card.querySelector('button, a, .ks-card-link, .ks-mod-link');
            if (footerAction) {
                footerAction.disabled = false;
                footerAction.classList.remove('disabled', 'is-disabled');
                if (targetRoute && !footerAction.dataset.ksSyncBound) {
                    footerAction.dataset.ksSyncBound = '1';
                    footerAction.addEventListener('click', (ev) => {
                        ev.preventDefault();
                        ev.stopPropagation();
                        navigateToRoute(targetRoute);
                    });
                }
            }

            // Pastikan klik kartu juga mengarah ke rute modul yang benar
            if (targetRoute && !card.dataset.ksSyncBound) {
                card.dataset.ksSyncBound = '1';
                card.style.cursor = 'pointer';
                card.addEventListener('click', (ev) => {
                    if (ev.target.closest('button, a')) return;
                    navigateToRoute(targetRoute);
                });
            }
        });

        // C. Perbarui angka ringkasan "X / 13 Modul Aktif" di Dashboard bila masih statis
        const activeCount = KS_MODULE_MATCHERS.filter(r => Boolean(findRendererForRule(r))).length;
        const totalCount = KS_MODULE_MATCHERS.length;
        const counterNodes = mainRoot.querySelectorAll('strong, span, small, p, div');
        counterNodes.forEach(el => {
            if (el.children.length > 0) return;
            const raw = el.textContent || '';
            if (/\b\d+\s*(\/|dari)\s*13\b/i.test(raw) && !raw.includes(`${activeCount} / ${totalCount}`) && !raw.includes(`${activeCount} dari ${totalCount}`)) {
                el.textContent = raw.replace(/\b\d+(\s*(\/|dari)\s*)13\b/i, `${activeCount}$1${totalCount}`);
            }
        });
    }

    let rafId = 0;
    function scheduleSync() {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
            rafId = 0;
            syncKepsekDashboardStatusUI();
        });
    }

    window.ksDashboardSyncNow = syncKepsekDashboardStatusUI;

    window.addEventListener('hashchange', () => {
        setTimeout(scheduleSync, 40);
        setTimeout(scheduleSync, 220);
    });

    window.addEventListener('DOMContentLoaded', () => {
        syncRendererAliasesFromDOM();
        setTimeout(scheduleSync, 80);
        setTimeout(scheduleSync, 320);

        const appEl = document.getElementById('app');
        if (appEl && typeof MutationObserver !== 'undefined') {
            const obs = new MutationObserver(() => {
                const p = (window.location.hash.replace(/^#/, '').split('?')[0]) || '/';
                if (p.startsWith('/kepsek')) scheduleSync();
            });
            obs.observe(appEl, { childList: true, subtree: true });
        }
    });
})();