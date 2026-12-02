/* =========================================================
   TAHAP 80: SMART LOGIN SYNC GUARD (js/login-sync-guard.js)
   - GERBANG SINKRONISASI AWAL SUPABASE SEBELUM VALIDASI LOGIN
   - SILENT AUTO-RETRY 1X FORCE-PULL SAAT CACHE AKUN MASIH LAMA
   - PEMANTAU REAL-TIME FETCH SUPABASE (NON-DESTRUKTIF)
   - INDIKATOR STATUS CLOUD & TOMBOL SEGARKAN DI HALAMAN LOGIN
   ========================================================= */

(function initSmartLoginSyncGuard() {
    if (window._lg80Initialized) return;
    window._lg80Initialized = true;

    const state = {
        inFlightPulls: 0,
        completedPulls: 0,
        lastPullAt: 0,
        busy: false,
        bypass: false,
        pullWaiters: [],
        lastMethodUsed: 'auto-fetch'
    };
    window._lg80State = state;

    // =========================================================
    // 1. PEMANTAU TRANSPARAN FETCH SUPABASE (GET / PULL)
    // =========================================================
    function isSupabasePullRequest(input, init) {
        try {
            const cfgUrl = String(window.PORTAL_CLOUD_CONFIG?.url || '').replace(/\/+$/, '');
            if (!cfgUrl) return false;
            const reqUrl = typeof input === 'string' ? input : (input?.url || '');
            if (!reqUrl || !reqUrl.startsWith(cfgUrl)) return false;
            if (reqUrl.includes('/functions/v1/')) return false; // abaikan Edge Function AI/PDF
            const method = String(init?.method || (typeof input !== 'string' ? input?.method : '') || 'GET').toUpperCase();
            return method === 'GET';
        } catch (e) {
            return false;
        }
    }

    function notifyPullIdle() {
        if (state.inFlightPulls > 0) return;
        const list = state.pullWaiters.splice(0, state.pullWaiters.length);
        list.forEach(fn => {
            try { fn(); } catch (e) {}
        });
    }

    if (typeof window.fetch === 'function' && !window.fetch._isLg80Wrapped) {
        const origFetch = window.fetch.bind(window);
        window.fetch = function (input, init) {
            const tracked = isSupabasePullRequest(input, init);
            if (tracked) {
                state.inFlightPulls++;
                updateLoginStatusBadge();
            }
            const p = origFetch(input, init);
            if (tracked) {
                p.then(
                    () => {
                        state.completedPulls++;
                        state.lastPullAt = Date.now();
                    },
                    () => {}
                ).finally(() => {
                    state.inFlightPulls = Math.max(0, state.inFlightPulls - 1);
                    notifyPullIdle();
                    updateLoginStatusBadge();
                });
            }
            return p;
        };
        window.fetch._isLg80Wrapped = true;
    }

    // =========================================================
    // 2. HELPER DETEKSI SESI, FORM LOGIN & FORCE-PULL CLOUD
    // =========================================================
    function sleep(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    function withTimeout(promise, ms) {
        return Promise.race([
            Promise.resolve(promise).catch(() => null),
            sleep(ms)
        ]);
    }

    function hasActiveSession() {
        try {
            if (typeof window.PortalCloudDB?.isAdminSession === 'function' && window.PortalCloudDB.isAdminSession()) {
                return true;
            }
            const raw = localStorage.getItem('edusmart_session') || localStorage.getItem('session');
            if (!raw) return false;
            const parsed = JSON.parse(raw);
            return Boolean(parsed && typeof parsed === 'object' && (parsed.role || parsed.userId || parsed.username || parsed.nama));
        } catch (e) {
            return false;
        }
    }

    function isElementVisible(el) {
        if (!el || !el.isConnected) return false;
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.height > 0;
    }

    function isLoginFormElement(formEl) {
        if (!formEl || hasActiveSession()) return false;
        const pwd = formEl.querySelector('input[type="password"]');
        if (!pwd || !isElementVisible(pwd)) return false;
        const userInp = formEl.querySelector('input[type="text"], input[type="email"], input:not([type])');
        return Boolean(userInp && isElementVisible(userInp));
    }

    function findCloudPullFn() {
        const hosts = [
            { name: 'PortalCloudDB', obj: window.PortalCloudDB },
            { name: 'EduCloudSync', obj: window.EduCloudSync },
            { name: 'CloudSync', obj: window.CloudSync }
        ];

        const preferredNames = [
            'forcePull',
            'pullFromCloud',
            'pullAll',
            'pullNow',
            'hydrateFromCloud',
            'hydrate',
            'loadFromCloud',
            'refreshFromCloud',
            'syncFromCloud',
            'pull'
        ];

        for (const h of hosts) {
            if (!h.obj || typeof h.obj !== 'object') continue;
            for (const fnName of preferredNames) {
                if (typeof h.obj[fnName] === 'function') {
                    return { label: `${h.name}.${fnName}`, call: () => h.obj[fnName](true) };
                }
            }
            // Pencarian aman untuk nama metode pull lain (menghindari fungsi push/save/delete)
            for (const key of Object.keys(h.obj)) {
                if (typeof h.obj[key] !== 'function') continue;
                if (/pull|hydrat|fetch|load|refresh/i.test(key) && !/push|save|upload|write|del|remove|clear|reset/i.test(key)) {
                    return { label: `${h.name}.${key}`, call: () => h.obj[key](true) };
                }
            }
        }

        // Fallback fungsi global bila cloud-sync-vault.js mendaftarkannya langsung di window
        const globalPullNames = ['pullCloudData', 'cloudPullAll', 'syncCloudPull', 'hydrateCloudData'];
        for (const gName of globalPullNames) {
            if (typeof window[gName] === 'function') {
                return { label: `window.${gName}`, call: () => window[gName](true) };
            }
        }

        return null;
    }

    async function waitForInFlightPulls(timeoutMs = 5000) {
        if (state.inFlightPulls <= 0) return;
        await withTimeout(
            new Promise(resolve => {
                if (state.inFlightPulls <= 0) return resolve();
                state.pullWaiters.push(resolve);
            }),
            timeoutMs
        );
    }

    async function triggerCloudForcePull(timeoutMs = 5000) {
        if (!window.PORTAL_CLOUD_CONFIG?.url) return false;

        // Tunggu dulu jika sudah ada request pull yang sedang berjalan
        if (state.inFlightPulls > 0) {
            await waitForInFlightPulls(timeoutMs);
            await sleep(140);
            return true;
        }

        const puller = findCloudPullFn();
        if (puller) {
            state.lastMethodUsed = puller.label;
            try {
                await withTimeout(puller.call(), timeoutMs);
                await waitForInFlightPulls(2500);
                state.completedPulls++;
                state.lastPullAt = Date.now();
                await sleep(160);
                return true;
            } catch (e) {
                console.warn('[Tahap 80 - Force Pull]', e);
            }
        }

        // Jika cloud-sync-vault menggunakan Promise ready/initPromise
        const readyPromise = window.PortalCloudDB?.ready || window.PortalCloudDB?.initPromise;
        if (readyPromise && typeof readyPromise.then === 'function') {
            state.lastMethodUsed = 'PortalCloudDB.ready';
            await withTimeout(readyPromise, timeoutMs);
            await sleep(140);
            return true;
        }

        return false;
    }

    async function ensureInitialCloudReady(timeoutMs = 5500) {
        if (!window.PORTAL_CLOUD_CONFIG?.url) return;

        // 1. Tunggu Promise inisialisasi cloud bila tersedia
        const readyPromise = window.PortalCloudDB?.ready || window.PortalCloudDB?.initPromise;
        if (readyPromise && typeof readyPromise.then === 'function') {
            await withTimeout(readyPromise, timeoutMs);
        }

        // 2. Jika penarikan awal sedang berjalan -> tunggu sampai tuntas
        if (state.inFlightPulls > 0) {
            await waitForInFlightPulls(timeoutMs);
            await sleep(140);
            return;
        }

        // 3. Jika belum ada penarikan cloud sama sekali sejak tab dibuka -> picu 1x sekarang
        if (state.completedPulls === 0) {
            await sleep(220); // beri kesempatan singkat bagi auto-pull bawaan mulai berjalan
            if (state.inFlightPulls > 0) {
                await waitForInFlightPulls(timeoutMs);
                await sleep(140);
                return;
            }
            await triggerCloudForcePull(timeoutMs);
        }
    }

    // =========================================================
    // 3. REPLAY LOGIN AMAN + SILENT AUTO-RETRY SAAT GAGAL PERTAMA
    // =========================================================
    function replayLoginTrigger(formEl, btnEl, mode) {
        state.bypass = true;
        try {
            if (mode === 'submit' && formEl) {
                if (typeof formEl.requestSubmit === 'function') {
                    formEl.requestSubmit(btnEl && btnEl.type === 'submit' ? btnEl : undefined);
                } else {
                    const ev = new Event('submit', { bubbles: true, cancelable: true });
                    formEl.dispatchEvent(ev);
                }
            } else if (btnEl) {
                btnEl.click();
            }
        } finally {
            setTimeout(() => {
                state.bypass = false;
            }, 40);
        }
    }

    async function runGuardedLogin(formEl, btnEl, mode) {
        if (state.busy) return;
        state.busy = true;

        const origHtml = btnEl ? btnEl.innerHTML : '';
        const origDisabled = btnEl ? btnEl.disabled : false;

        const setBtnStatus = (text) => {
            if (!btnEl || !btnEl.isConnected) return;
            btnEl.disabled = true;
            btnEl.innerHTML = `<span class="lg80-spin"></span> ${text}`;
        };

        const restoreBtn = () => {
            if (!btnEl || !btnEl.isConnected) return;
            btnEl.disabled = origDisabled;
            btnEl.innerHTML = origHtml;
        };

        try {
            const hashBefore = window.location.hash;

            // LAPISAN 1: Tunggu sinkronisasi awal Supabase selesai sebelum validasi
            if (state.inFlightPulls > 0 || state.completedPulls === 0) {
                setBtnStatus('Menyinkronkan data akun...');
                await ensureInitialCloudReady(5500);
            }

            // Cek apakah baru saja ditarik (< 3 detik lalu)
            const justPulledFresh = (Date.now() - state.lastPullAt) < 3000;

            // LAPISAN 2: Jalankan validasi pertama sambil menahan notif error sementara
            // (agar tidak muncul flash error palsu sebelum auto-retry selesai)
            let bufferedToastArgs = null;
            let bufferedAlertMsg = null;
            const origShowToast = window.showToast;
            const origAlert = window.alert;

            const shouldBufferFirstTry = !justPulledFresh && Boolean(window.PORTAL_CLOUD_CONFIG?.url);

            if (shouldBufferFirstTry) {
                if (typeof origShowToast === 'function') {
                    window.showToast = function (...args) {
                        const msg = String(args[0] || '').toLowerCase();
                        if (/tidak sesuai|salah|tidak ditemukan|gagal/i.test(msg)) {
                            bufferedToastArgs = args;
                            return;
                        }
                        return origShowToast.apply(this, args);
                    };
                }
                window.alert = function (msg) {
                    const s = String(msg || '').toLowerCase();
                    if (/tidak sesuai|salah|tidak ditemukan|gagal/i.test(s)) {
                        bufferedAlertMsg = msg;
                        return;
                    }
                    return origAlert.call(window, msg);
                };
            }

            restoreBtn();
            replayLoginTrigger(formEl, btnEl, mode);
            await sleep(140);

            // Kembalikan fungsi toast & alert asli segera
            if (shouldBufferFirstTry) {
                if (typeof origShowToast === 'function') window.showToast = origShowToast;
                window.alert = origAlert;
            }

            // Jika login langsung berhasil (sesi aktif atau pindah halaman) -> selesai!
            if (hasActiveSession() || window.location.hash !== hashBefore) {
                return;
            }

            // Jika gagal pada percobaan pertama -> tarik paksa terbaru dari Cloud lalu coba ulang 1x
            if (shouldBufferFirstTry) {
                setBtnStatus('Memeriksa pembaruan akun Cloud...');
                const pulled = await triggerCloudForcePull(5000);

                if (pulled) {
                    restoreBtn();
                    replayLoginTrigger(formEl, btnEl, mode);
                    await sleep(160);

                    if (hasActiveSession() || window.location.hash !== hashBefore) {
                        return;
                    }
                } else {
                    // Tidak ada metode force-pull -> tampilkan pesan error asli yang tadi ditahan
                    restoreBtn();
                    if (bufferedToastArgs && typeof window.showToast === 'function') {
                        window.showToast.apply(window, bufferedToastArgs);
                    } else if (bufferedAlertMsg !== null) {
                        window.alert(bufferedAlertMsg);
                    }
                }
            }
        } catch (err) {
            console.error('[Tahap 80 - Login Sync Guard]', err);
        } finally {
            restoreBtn();
            state.busy = false;
            updateLoginStatusBadge();
        }
    }

    // Tangkap submit form login pada capture phase (sebelum handler bawaan berjalan)
    document.addEventListener('submit', (event) => {
        if (state.bypass) return;
        const formEl = event.target;
        if (!isLoginFormElement(formEl)) return;

        const btnEl = event.submitter || formEl.querySelector('button[type="submit"], input[type="submit"], button:not([type="button"])');
        event.preventDefault();
        event.stopImmediatePropagation();
        runGuardedLogin(formEl, btnEl, 'submit');
    }, true);

    // Tangkap juga tombol login tipe button (bila ada halaman login tanpa <form onsubmit>)
    document.addEventListener('click', (event) => {
        if (state.bypass || hasActiveSession()) return;
        const btn = event.target?.closest?.('button[type="button"]');
        if (!btn) return;
        const txt = (btn.textContent || '').trim();
        if (!/^(masuk|login|sign\s*in)/i.test(txt)) return;

        const container = btn.closest('form, .login-card, .card, section, #app');
        const pwd = container?.querySelector?.('input[type="password"]');
        if (!pwd || !isElementVisible(pwd)) return;

        event.preventDefault();
        event.stopImmediatePropagation();
        runGuardedLogin(btn.closest('form'), btn, 'click');
    }, true);

    // =========================================================
    // 4. PITA STATUS CLOUD RINGKAS DI HALAMAN LOGIN + DIAGNOSTIK
    // =========================================================
    function updateLoginStatusBadge() {
        try {
            const existing = document.getElementById('lg80-cloud-badge');
            if (hasActiveSession()) {
                if (existing) existing.remove();
                return;
            }

            const appEl = document.getElementById('app');
            if (!appEl) return;
            const pwd = appEl.querySelector('input[type="password"]');
            if (!pwd || !isElementVisible(pwd)) {
                if (existing) existing.remove();
                return;
            }

            const form = pwd.closest('form') || pwd.parentElement?.parentElement;
            if (!form) return;

            let badge = existing;
            if (!badge || !badge.isConnected) {
                badge = document.createElement('div');
                badge.id = 'lg80-cloud-badge';
                badge.className = 'lg80-cloud-badge';
                form.appendChild(badge);
            }

            const isSyncing = state.inFlightPulls > 0 || state.busy;
            const isReady = state.completedPulls > 0 && !isSyncing;

            badge.className = `lg80-cloud-badge ${isSyncing ? 'is-syncing' : (isReady ? 'is-ready' : 'is-idle')}`;
            badge.innerHTML = `
                <span class="lg80-badge-left">
                    ${isSyncing
                        ? '<span class="lg80-spin"></span> Menyinkronkan data akun dari Cloud...'
                        : (isReady
                            ? '<i></i> Data akun Cloud siap'
                            : '<i></i> Siap memeriksa akun dari Cloud saat Masuk')}
                </span>
                ${!isSyncing ? `
                    <button type="button" class="lg80-refresh-btn" onclick="window.lg80ManualRefreshAccounts()">
                        ↻ Segarkan
                    </button>
                ` : ''}
            `;
        } catch (e) {}
    }

    window.lg80ManualRefreshAccounts = async function () {
        if (state.busy) return;
        state.busy = true;
        updateLoginStatusBadge();
        try {
            const ok = await triggerCloudForcePull(5500);
            if (typeof window.showToast === 'function') {
                window.showToast(
                    ok ? '✓ Data akun terbaru dari Cloud berhasil disegarkan.' : 'Sinkronisasi akun selesai diperiksa.',
                    ok ? 'success' : 'info'
                );
            }
        } finally {
            state.busy = false;
            updateLoginStatusBadge();
        }
    };

    // Alat cek cepat di Console (F12): ketik lg80InspectSync()
    window.lg80InspectSync = function () {
        const puller = findCloudPullFn();
        const info = {
            cloudConfigured: Boolean(window.PORTAL_CLOUD_CONFIG?.url),
            inFlightPulls: state.inFlightPulls,
            completedPulls: state.completedPulls,
            lastPullAt: state.lastPullAt ? new Date(state.lastPullAt).toLocaleTimeString() : 'belum',
            detectedPullMethod: puller ? puller.label : 'otomatis via fetch/ready',
            hasActiveSession: hasActiveSession()
        };
        console.table([info]);
        return info;
    };

    window.addEventListener('DOMContentLoaded', () => {
        const appEl = document.getElementById('app');
        if (appEl && typeof MutationObserver !== 'undefined') {
            let t = 0;
            const obs = new MutationObserver(() => {
                if (t) clearTimeout(t);
                t = setTimeout(updateLoginStatusBadge, 120);
            });
            obs.observe(appEl, { childList: true, subtree: true });
        }
        setTimeout(updateLoginStatusBadge, 200);
        setTimeout(updateLoginStatusBadge, 900);
    });

    window.addEventListener('hashchange', () => {
        setTimeout(updateLoginStatusBadge, 120);
    });
})();