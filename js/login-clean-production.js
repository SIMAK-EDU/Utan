/* =========================================================
   PEMBERSIH HALAMAN LOGIN PRODUKSI (GURU, KEPSEK & SEMUA PERAN)
   - MENGHILANGKAN TOTAL NOTIF / KOTAK AKUN UJI COBA & DEMO
   - MELINDUNGI FORM LOGIN, TAB PERAN & TAUTAN PENDAFTARAN
   - BEKERJA OTOMATIS SAAT BUKA LOGIN MAUPUN PINDAH TAB PERAN
   ========================================================= */

(function () {
    const DEMO_TEXT_REGEX = /(akun\s+uji\s+coba|uji\s+coba|akun\s+demo|kredensial\s+demo|kredensial\s+uji\s+coba|login\s+demo|login\s+uji\s+coba|mode\s+demo|akun\s+percobaan|akun\s+simulasi|contoh\s+akun|default\s+login)/i;

    const DEMO_SELECTORS = [
        '.login-demo-box',
        '.demo-credentials',
        '.demo-accounts',
        '.demo-account-box',
        '.demo-notice',
        '.demo-info',
        '.login-demo-notice',
        '.akun-uji-coba',
        '.uji-coba-box',
        '.info-uji-coba',
        '.trial-account-box',
        '[data-demo-account]',
        '[data-uji-coba]',
        '[id*="ujicoba" i]',
        '[id*="uji-coba" i]',
        '[class*="ujicoba" i]',
        '[class*="uji-coba" i]'
    ].join(', ');

    function normText(str) {
        return String(str || '').replace(/\s+/g, ' ').trim();
    }

    function isLoginScreenActive() {
        const hashPath = (window.location.hash.replace(/^#/, '').split('?')[0] || '/').toLowerCase();

        // Jangan jalankan di halaman dashboard/portal yang sudah masuk
        if (
            hashPath.startsWith('/admin') ||
            hashPath.startsWith('/guru/') ||
            hashPath.startsWith('/siswa/') ||
            (hashPath.startsWith('/kepsek/') && !hashPath.includes('login'))
        ) {
            return false;
        }

        if (
            hashPath === '/' ||
            hashPath === '' ||
            hashPath === '/login' ||
            hashPath === '/masuk' ||
            hashPath === '/auth' ||
            hashPath.includes('login')
        ) {
            return true;
        }

        return Boolean(document.querySelector('#login-form, #form-login, .login-page, .login-container, .login-card, .auth-card'));
    }

    function isProtectedElement(el) {
        if (!el || el === document.body || el === document.documentElement || el.id === 'app') return true;
        const tag = el.tagName;
        if (tag === 'FORM' || tag === 'MAIN' || tag === 'HEADER' || tag === 'FOOTER' || tag === 'NAV') return true;
        if (el.querySelector('form, input, textarea, select, button[type="submit"], input[type="submit"], [role="tablist"], h1')) {
            return true;
        }
        return false;
    }

    function containsEssentialLoginControl(el) {
        const controls = el.querySelectorAll('a, button');
        for (const ctrl of controls) {
            const t = normText(ctrl.textContent).toLowerCase();
            if (!t) continue;
            const isDemoBtn = DEMO_TEXT_REGEX.test(t) || /\bdemo\b/i.test(t);
            if (isDemoBtn) continue;
            if (
                t.includes('daftar') ||
                t.includes('registrasi') ||
                t.includes('masuk') ||
                t.includes('login') ||
                t.includes('kembali') ||
                t.includes('lupa') ||
                t.includes('kepala sekolah') ||
                t.includes('guru') ||
                t.includes('admin') ||
                t.includes('siswa')
            ) {
                return true;
            }
        }
        return false;
    }

    function isStaticCredentialBox(el) {
        if (isProtectedElement(el) || containsEssentialLoginControl(el)) return false;
        const txt = normText(el.textContent);
        if (!txt || txt.length > 550) return false;
        return /\b(username|user)\s*[:=]/i.test(txt) && /\b(password|sandi|pass)\s*[:=]/i.test(txt);
    }

    function findRemovableNoticeBox(startEl) {
        let cur = startEl;
        while (cur && cur.parentElement) {
            const parent = cur.parentElement;
            if (isProtectedElement(parent)) break;
            if (containsEssentialLoginControl(parent)) break;
            const pText = normText(parent.textContent);
            if (pText.length > 650) break;
            cur = parent;
        }
        if (isProtectedElement(cur) || containsEssentialLoginControl(cur)) return null;
        return cur;
    }

    function purgeDemoNoticesOnLogin() {
        if (!isLoginScreenActive()) return;
        const root = document.getElementById('app') || document.body;
        if (!root) return;

        // 1. Hapus elemen berdasarkan selector khusus demo / uji coba
        root.querySelectorAll(DEMO_SELECTORS).forEach(el => {
            if (!isProtectedElement(el) && !containsEssentialLoginControl(el)) {
                el.remove();
            }
        });

        // 2. Pindai elemen teks yang memuat notif akun uji coba / demo / kredensial statis
        const candidates = root.querySelectorAll('div, section, aside, article, p, small, details, ul, li, blockquote, span, strong, button');
        candidates.forEach(el => {
            if (!el.isConnected) return;
            if (isProtectedElement(el)) return;

            const txt = normText(el.textContent);
            if (!txt || txt.length > 650) return;

            const isMatch = DEMO_TEXT_REGEX.test(txt) || isStaticCredentialBox(el);
            if (!isMatch) return;

            const targetBox = findRemovableNoticeBox(el);
            if (targetBox && targetBox.isConnected) {
                targetBox.remove();
            }
        });

        // 3. Bersihkan placeholder input jika masih menyebut kata "uji coba" / "demo"
        root.querySelectorAll('input[placeholder]').forEach(inp => {
            const ph = inp.getAttribute('placeholder') || '';
            if (DEMO_TEXT_REGEX.test(ph) || /\bdemo\b/i.test(ph)) {
                const isPass = inp.type === 'password' || /pass|sandi/i.test(ph);
                inp.setAttribute('placeholder', isPass ? 'Masukkan password' : 'Masukkan username');
            }
        });
    }

    // 4. Blokir toast yang menyebut akun uji coba / demo khusus di halaman login
    function wrapShowToastGuard() {
        if (typeof window.showToast !== 'function' || window.showToast._isLoginCleanWrapped) return;
        const origToast = window.showToast;
        window.showToast = function (msg, ...rest) {
            if (isLoginScreenActive() && DEMO_TEXT_REGEX.test(String(msg || ''))) {
                return;
            }
            return origToast.call(this, msg, ...rest);
        };
        window.showToast._isLoginCleanWrapped = true;
    }

    let rafId = 0;
    function schedulePurge() {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
            rafId = 0;
            purgeDemoNoticesOnLogin();
        });
    }

    window.addEventListener('hashchange', () => {
        setTimeout(schedulePurge, 20);
        setTimeout(schedulePurge, 150);
    });

    window.addEventListener('DOMContentLoaded', () => {
        wrapShowToastGuard();
        purgeDemoNoticesOnLogin();
        setTimeout(purgeDemoNoticesOnLogin, 120);
        setTimeout(purgeDemoNoticesOnLogin, 350);

        const appEl = document.getElementById('app');
        if (appEl && typeof MutationObserver !== 'undefined') {
            const obs = new MutationObserver(() => {
                if (isLoginScreenActive()) schedulePurge();
            });
            obs.observe(appEl, { childList: true, subtree: true });
        }
    });
})();