/* =========================================================
   TAHAP 96.1: MODERN SAAS LANDING & LOGIN OVERHAUL
   + PEMBERSIH TOTAL WIDGET SISWA DI HALAMAN #/login
   (js/saas-landing-ui.js)
   - NON-DESTRUKTIF: TIDAK UBAH app.js, style.css, TAHAP 91-95
   - SEMBUNYIKAN SISA BAR & PANEL TAHAP 85/78 DI HALAMAN LOGIN
   - AKTIF OTOMATIS SAAT FORM / PILIHAN LOGIN TAMPIL DI #app
   - SPLIT-SCREEN MODERN SAAS DI DESKTOP + HEADER RINGKAS DI HP
   - OTOMATIS NONAKTIF SAAT PENGGUNA MASUK KE DASHBOARD
   ========================================================= */

(function initModernSaasLandingTahap96_1() {
    if (window._saas96Initialized) return;
    window._saas96Initialized = true;

    const state = {
        active: false,
        clockTimer: 0,
        obsTimer: 0
    };
    window._saas96State = state;

    // =========================================================
    // 1. INJEKSI CSS MODERN SAAS + BLOKIR WIDGET SISWA DI LOGIN
    // =========================================================
    function ensureStyles() {
        if (document.getElementById('saas96-style')) return;
        const style = document.createElement('style');
        style.id = 'saas96-style';
        style.textContent = `
            body.saas96-active {
                background: #f8fafc !important;
                margin: 0 !important;
                padding-top: 0 !important;
                font-family: 'Plus Jakarta Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif !important;
                color: #0f172a;
            }

            /* SEMBUNYIKAN TOTAL SISA BAR & PANEL PORTAL SISWA (TAHAP 85 / 78) DI HALAMAN LOGIN! */
            body.saas96-active #sph85-bar-root,
            body.saas96-active .sph85-dash-panel,
            body.saas96-active #sph85-dash-panel,
            body.saas96-active [id^="sph85-"],
            body.saas96-active [id^="bk78-siswa-"],
            body.saas96-active .al82-siswa-widget,
            body.saas96-active [data-saas96-orig-hero="1"] {
                display: none !important;
            }

            /* Shell 2 Kolom Modern SaaS */
            body.saas96-active [data-saas96-shell="1"] {
                display: grid !important;
                grid-template-columns: minmax(420px, 1.08fr) minmax(380px, 0.92fr) !important;
                min-height: 100vh !important;
                width: 100% !important;
                margin: 0 !important;
                padding: 0 !important;
                background: #f8fafc !important;
            }

            /* ================= PANEL KIRI: HERO MODERN SAAS ================= */
            #saas96-hero-pane {
                position: relative;
                overflow: hidden;
                display: flex;
                flex-direction: column;
                justify-content: space-between;
                padding: 36px 46px;
                background:
                    radial-gradient(circle at 14% 18%, rgba(56, 189, 248, 0.26) 0%, transparent 45%),
                    radial-gradient(circle at 88% 82%, rgba(99, 102, 241, 0.34) 0%, transparent 48%),
                    radial-gradient(circle at 60% 35%, rgba(37, 99, 235, 0.24) 0%, transparent 50%),
                    linear-gradient(155deg, #0b1224 0%, #111c3a 48%, #172554 100%);
                color: #f8fafc;
            }

            #saas96-hero-pane::before {
                content: '';
                position: absolute;
                inset: 0;
                background-image:
                    linear-gradient(rgba(148, 163, 184, 0.06) 1px, transparent 1px),
                    linear-gradient(90deg, rgba(148, 163, 184, 0.06) 1px, transparent 1px);
                background-size: 36px 36px;
                mask-image: radial-gradient(circle at center, black 35%, transparent 88%);
                pointer-events: none;
            }

            .saas96-hero-top,
            .saas96-hero-center,
            .saas96-hero-foot {
                position: relative;
                z-index: 2;
            }

            .saas96-hero-top {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 12px;
                flex-wrap: wrap;
            }

            .saas96-brand {
                display: inline-flex;
                align-items: center;
                gap: 11px;
            }

            .saas96-logo-mark {
                width: 40px;
                height: 40px;
                border-radius: 12px;
                background: linear-gradient(135deg, #38bdf8 0%, #3b82f6 52%, #6366f1 100%);
                box-shadow: 0 8px 22px rgba(59, 130, 246, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.35);
                display: inline-flex;
                align-items: center;
                justify-content: center;
                font-weight: 900;
                font-size: 0.96rem;
                color: #ffffff;
                letter-spacing: -0.03em;
                flex-shrink: 0;
            }

            .saas96-brand-text strong {
                display: block;
                font-size: 1rem;
                font-weight: 800;
                letter-spacing: -0.01em;
                color: #ffffff;
                line-height: 1.15;
            }

            .saas96-brand-text span {
                display: block;
                font-size: 0.72rem;
                color: #94a3b8;
                font-weight: 500;
            }

            .saas96-live-chip {
                display: inline-flex;
                align-items: center;
                gap: 7px;
                padding: 5px 11px;
                border-radius: 999px;
                background: rgba(15, 23, 42, 0.52);
                border: 1px solid rgba(148, 163, 184, 0.22);
                backdrop-filter: blur(8px);
                font-size: 0.72rem;
                font-weight: 600;
                color: #cbd5e1;
            }

            .saas96-live-dot {
                width: 7px;
                height: 7px;
                border-radius: 50%;
                background: #34d399;
                box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.22);
                animation: saas96Pulse 2.2s infinite;
            }

            @keyframes saas96Pulse {
                0%, 100% { box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.24); }
                50%      { box-shadow: 0 0 0 6px rgba(52, 211, 153, 0.06); }
            }

            .saas96-hero-center {
                margin: auto 0;
                padding: 28px 0;
                max-width: 490px;
            }

            .saas96-greet-pill {
                display: inline-flex;
                align-items: center;
                gap: 8px;
                padding: 5px 13px;
                border-radius: 999px;
                background: rgba(56, 189, 248, 0.14);
                border: 1px solid rgba(125, 211, 252, 0.28);
                color: #bae6fd;
                font-size: 0.75rem;
                font-weight: 700;
                margin-bottom: 16px;
            }

            .saas96-hero-title {
                margin: 0 0 10px;
                font-size: clamp(1.85rem, 2.8vw, 2.55rem);
                font-weight: 800;
                line-height: 1.14;
                letter-spacing: -0.03em;
                color: #ffffff;
            }

            .saas96-hero-title span {
                background: linear-gradient(95deg, #38bdf8 0%, #818cf8 55%, #c084fc 100%);
                -webkit-background-clip: text;
                -webkit-text-fill-color: transparent;
                background-clip: text;
            }

            .saas96-hero-sub {
                margin: 0 0 26px;
                font-size: 0.92rem;
                line-height: 1.55;
                color: #cbd5e1;
                max-width: 410px;
            }

            .saas96-glass-stage {
                position: relative;
                padding: 18px;
                border-radius: 18px;
                background: linear-gradient(145deg, rgba(255, 255, 255, 0.11) 0%, rgba(255, 255, 255, 0.04) 100%);
                border: 1px solid rgba(255, 255, 255, 0.16);
                backdrop-filter: blur(14px);
                box-shadow: 0 22px 48px rgba(2, 6, 23, 0.38);
                animation: saas96Float 6s ease-in-out infinite;
            }

            @keyframes saas96Float {
                0%, 100% { transform: translateY(0px); }
                50%      { transform: translateY(-6px); }
            }

            .saas96-glass-bar {
                display: flex;
                align-items: center;
                justify-content: space-between;
                margin-bottom: 14px;
            }

            .saas96-win-dots { display: flex; gap: 6px; }
            .saas96-win-dots i { width: 8px; height: 8px; border-radius: 50%; display: block; }
            .saas96-win-dots i:nth-child(1) { background: #fb7185; }
            .saas96-win-dots i:nth-child(2) { background: #fbbf24; }
            .saas96-win-dots i:nth-child(3) { background: #34d399; }

            .saas96-glass-grid {
                display: grid;
                grid-template-columns: repeat(3, minmax(0, 1fr));
                gap: 9px;
                margin-bottom: 12px;
            }

            .saas96-mini-metric {
                padding: 10px 11px;
                border-radius: 12px;
                background: rgba(15, 23, 42, 0.44);
                border: 1px solid rgba(148, 163, 184, 0.16);
            }

            .saas96-mini-metric small { display: block; font-size: 0.66rem; color: #94a3b8; font-weight: 600; }
            .saas96-mini-metric strong { display: block; font-size: 0.94rem; color: #ffffff; margin-top: 3px; font-weight: 800; }

            .saas96-mini-bars { display: flex; flex-direction: column; gap: 7px; }
            .saas96-bar-row { display: flex; align-items: center; gap: 10px; font-size: 0.71rem; color: #cbd5e1; }
            .saas96-bar-track { flex: 1; height: 6px; border-radius: 999px; background: rgba(148, 163, 184, 0.18); overflow: hidden; }
            .saas96-bar-fill { height: 100%; border-radius: 999px; background: linear-gradient(90deg, #38bdf8, #818cf8); }

            .saas96-hero-foot {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                flex-wrap: wrap;
                padding-top: 12px;
                border-top: 1px solid rgba(148, 163, 184, 0.16);
            }

            .saas96-pills { display: flex; gap: 8px; flex-wrap: wrap; }
            .saas96-pill {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                padding: 5px 10px;
                border-radius: 999px;
                background: rgba(255, 255, 255, 0.08);
                border: 1px solid rgba(255, 255, 255, 0.12);
                font-size: 0.71rem;
                font-weight: 600;
                color: #e2e8f0;
            }

            /* ================= PANEL KANAN: FORM LOGIN BERSIH ================= */
            body.saas96-active [data-saas96-right="1"] {
                display: flex !important;
                flex-direction: column !important;
                align-items: center !important;
                justify-content: center !important;
                padding: 32px 24px !important;
                background-color: #f8fafc !important;
                background-image: radial-gradient(#cbd5e1 1px, transparent 1px) !important;
                background-size: 22px 22px !important;
                min-height: 100vh !important;
                width: 100% !important;
                box-sizing: border-box !important;
            }

            body.saas96-active [data-saas96-card="1"] {
                width: 100% !important;
                max-width: 420px !important;
                background: #ffffff !important;
                border: 1px solid #e2e8f0 !important;
                border-radius: 22px !important;
                padding: 28px 26px !important;
                box-shadow: 0 20px 50px -15px rgba(15, 23, 42, 0.1), 0 2px 6px rgba(15, 23, 42, 0.04) !important;
                box-sizing: border-box !important;
            }

            body.saas96-active [data-saas96-card="1"] h1,
            body.saas96-active [data-saas96-card="1"] h2,
            body.saas96-active [data-saas96-card="1"] h3 {
                letter-spacing: -0.02em !important;
                color: #0f172a !important;
                font-weight: 800 !important;
            }

            /* Kartu pilihan peran (Login Guru / Kepsek / Siswa) */
            body.saas96-active [data-saas96-role-btn="1"] {
                border-radius: 14px !important;
                border: 1.5px solid #e2e8f0 !important;
                background: #f8fafc !important;
                transition: border-color 0.15s ease, background 0.15s ease, transform 0.15s ease, box-shadow 0.15s ease !important;
            }

            body.saas96-active [data-saas96-role-btn="1"]:hover {
                border-color: #3b82f6 !important;
                background: #ffffff !important;
                transform: translateY(-2px) !important;
                box-shadow: 0 10px 22px -10px rgba(37, 99, 235, 0.28) !important;
            }

            body.saas96-active [data-saas96-card="1"] input[type="text"],
            body.saas96-active [data-saas96-card="1"] input[type="email"],
            body.saas96-active [data-saas96-card="1"] input[type="password"],
            body.saas96-active [data-saas96-card="1"] input:not([type]),
            body.saas96-active [data-saas96-card="1"] select {
                width: 100% !important;
                padding: 11px 14px !important;
                border-radius: 12px !important;
                border: 1.5px solid #e2e8f0 !important;
                background: #f8fafc !important;
                color: #0f172a !important;
                font-size: 0.9rem !important;
                transition: border-color 0.15s ease, box-shadow 0.15s ease, background 0.15s ease !important;
                box-sizing: border-box !important;
            }

            body.saas96-active [data-saas96-card="1"] .sl91-pwd-wrap > input {
                padding-right: 42px !important;
            }

            body.saas96-active [data-saas96-card="1"] input:focus,
            body.saas96-active [data-saas96-card="1"] select:focus {
                outline: none !important;
                background: #ffffff !important;
                border-color: #2563eb !important;
                box-shadow: 0 0 0 3.5px rgba(37, 99, 235, 0.14) !important;
            }

            body.saas96-active [data-saas96-card="1"] button[type="submit"],
            body.saas96-active [data-saas96-primary-btn="1"] {
                width: 100% !important;
                padding: 12px 16px !important;
                border-radius: 12px !important;
                border: none !important;
                background: linear-gradient(135deg, #2563eb 0%, #4f46e5 100%) !important;
                color: #ffffff !important;
                font-weight: 700 !important;
                font-size: 0.92rem !important;
                letter-spacing: 0.01em !important;
                box-shadow: 0 8px 20px -6px rgba(37, 99, 235, 0.5) !important;
                cursor: pointer !important;
                transition: transform 0.14s ease, box-shadow 0.14s ease !important;
            }

            body.saas96-active [data-saas96-card="1"] button[type="submit"]:hover,
            body.saas96-active [data-saas96-primary-btn="1"]:hover {
                transform: translateY(-1px) !important;
                box-shadow: 0 12px 24px -6px rgba(37, 99, 235, 0.58) !important;
            }

            body.saas96-active [data-saas96-admin-label="1"] {
                display: none !important;
            }

            body.saas96-active [data-saas96-admin-link="1"] {
                width: 100% !important;
                margin-top: 12px !important;
                padding: 9px 10px !important;
                border-radius: 11px !important;
                background: transparent !important;
                border: 1px dashed #cbd5e1 !important;
                color: #64748b !important;
                font-size: 0.77rem !important;
                font-weight: 700 !important;
                box-shadow: none !important;
                transition: all 0.15s ease !important;
            }

            body.saas96-active [data-saas96-admin-link="1"]:hover {
                background: #f1f5f9 !important;
                border-color: #94a3b8 !important;
                color: #0f172a !important;
                transform: none !important;
            }

            body.saas96-active [data-saas96-soft-note="1"] {
                font-size: 0.71rem !important;
                color: #94a3b8 !important;
                background: transparent !important;
                border: none !important;
                padding: 4px 2px !important;
                margin-top: 6px !important;
                text-align: center !important;
            }

            /* ================= RESPONSIF HP (MOBILE-FIRST) ================= */
            @media (max-width: 860px) {
                body.saas96-active [data-saas96-shell="1"] {
                    display: flex !important;
                    flex-direction: column !important;
                    min-height: 100vh !important;
                }

                #saas96-hero-pane {
                    padding: 18px 20px 28px !important;
                    border-radius: 0 0 26px 26px;
                    box-shadow: 0 12px 30px rgba(15, 23, 42, 0.16);
                }

                .saas96-hero-center {
                    padding: 14px 0 2px !important;
                    margin: 0 !important;
                }

                .saas96-greet-pill {
                    margin-bottom: 8px !important;
                    font-size: 0.7rem !important;
                    padding: 4px 10px !important;
                }

                .saas96-hero-title {
                    font-size: 1.42rem !important;
                    margin-bottom: 4px !important;
                }

                .saas96-hero-sub {
                    font-size: 0.8rem !important;
                    margin-bottom: 0 !important;
                }

                .saas96-glass-stage,
                .saas96-hero-foot {
                    display: none !important;
                }

                body.saas96-active [data-saas96-right="1"] {
                    min-height: auto !important;
                    flex: 1 !important;
                    justify-content: flex-start !important;
                    padding: 16px 14px 32px !important;
                    margin-top: -14px !important;
                    background-image: none !important;
                }

                body.saas96-active [data-saas96-card="1"] {
                    padding: 22px 18px !important;
                    border-radius: 18px !important;
                }
            }
        `;
        document.head.appendChild(style);
    }

    // =========================================================
    // 2. DETEKSI RUTE & HALAMAN LOGIN AKTIF (KEBAL SISA SESI)
    // =========================================================
    function getHashPath() {
        return (String(window.location.hash || '').replace(/^#/, '').split('?')[0] || '/').trim().toLowerCase();
    }

    function isProtectedWorkspaceRoute(p) {
        if (!p || p === '/' || p === '/login' || p === '/masuk' || p === '/auth') return false;
        if (/(login|daftar|register|signup)/i.test(p)) return false;
        return (
            p.startsWith('/guru') ||
            p.startsWith('/admin') ||
            p.startsWith('/kepsek') ||
            p.startsWith('/siswa')
        );
    }

    function shouldApplySaasLanding() {
        // Jika overlay Portal Siswa sedang terbuka -> jangan pernah aktifkan landing
        if (document.getElementById('sb92-portal-overlay')) return false;
        const p = getHashPath();
        if (isProtectedWorkspaceRoute(p)) return false;
        return true;
    }

    // =========================================================
    // 3. SAPAAN OTOMATIS, TANGGAL LIVE & DETEKSI NAMA SEKOLAH
    // =========================================================
    function getTimeGreeting() {
        const h = new Date().getHours();
        if (h >= 4 && h < 11) return { icon: '☀️', text: 'Selamat Pagi' };
        if (h >= 11 && h < 15) return { icon: '🌤️', text: 'Selamat Siang' };
        if (h >= 15 && h < 19) return { icon: '🌇', text: 'Selamat Sore' };
        return { icon: '🌙', text: 'Selamat Malam' };
    }

    function formatLiveDateClock() {
        const d = new Date();
        const hari = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'][d.getDay()];
        const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][d.getMonth()];
        const jam = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
        return `${hari}, ${d.getDate()} ${bln} ${d.getFullYear()} • ${jam}`;
    }

    function detectCachedSchoolSubtitle() {
        try {
            const raw = localStorage.getItem('edusmart_schools') || localStorage.getItem('schools');
            if (raw && raw[0] === '[') {
                const arr = JSON.parse(raw);
                if (arr.length === 1 && (arr[0]?.nama || arr[0]?.namaSekolah)) {
                    return String(arr[0].nama || arr[0].namaSekolah).trim();
                }
            }
        } catch (e) {}
        return 'Portal Pendidikan Terpadu';
    }

    function buildSaasHeroHTML() {
        const g = getTimeGreeting();
        const subtitle = detectCachedSchoolSubtitle();
        return `
            <div class="saas96-hero-top">
                <div class="saas96-brand">
                    <span class="saas96-logo-mark">SE</span>
                    <div class="saas96-brand-text">
                        <strong>SIMAK-EDU</strong>
                        <span>${subtitle.replace(/</g, '&lt;')}</span>
                    </div>
                </div>
                <div class="saas96-live-chip">
                    <span class="saas96-live-dot"></span>
                    <span>Cloud Aktif</span>
                </div>
            </div>

            <div class="saas96-hero-center">
                <div class="saas96-greet-pill">
                    <span id="saas96-greet-icon">${g.icon}</span>
                    <span id="saas96-greet-text">${g.text}</span>
                    <span style="opacity:0.55;">•</span>
                    <span id="saas96-clock-text">${formatLiveDateClock()}</span>
                </div>
                <h1 class="saas96-hero-title">
                    Belajar & Kelola Sekolah <span>Lebih Ringkas.</span>
                </h1>
                <p class="saas96-hero-sub">
                    Satu ruang kerja modern untuk siswa, guru, dan kepala sekolah — cepat, rapi, dan sinkron otomatis.
                </p>

                <div class="saas96-glass-stage" aria-hidden="true">
                    <div class="saas96-glass-bar">
                        <div class="saas96-win-dots"><i></i><i></i><i></i></div>
                        <span style="font-size:0.68rem; color:#94a3b8; font-weight:700;">SIMAK-EDU Workspace</span>
                    </div>
                    <div class="saas96-glass-grid">
                        <div class="saas96-mini-metric">
                            <small>Asesmen</small>
                            <strong>Online & Manual</strong>
                        </div>
                        <div class="saas96-mini-metric">
                            <small>Rekap Nilai</small>
                            <strong>Otomatis</strong>
                        </div>
                        <div class="saas96-mini-metric">
                            <small>Sinkronisasi</small>
                            <strong style="color:#34d399;">Real-time</strong>
                        </div>
                    </div>
                    <div class="saas96-mini-bars">
                        <div class="saas96-bar-row">
                            <span style="width:74px;">Presensi</span>
                            <div class="saas96-bar-track"><div class="saas96-bar-fill" style="width:94%;"></div></div>
                            <strong>94%</strong>
                        </div>
                        <div class="saas96-bar-row">
                            <span style="width:74px;">Ketuntasan</span>
                            <div class="saas96-bar-track"><div class="saas96-bar-fill" style="width:88%; background:linear-gradient(90deg,#34d399,#38bdf8);"></div></div>
                            <strong>88%</strong>
                        </div>
                    </div>
                </div>
            </div>

            <div class="saas96-hero-foot">
                <div class="saas96-pills">
                    <span class="saas96-pill">✦ Presensi Live</span>
                    <span class="saas96-pill">✦ Tes Online</span>
                    <span class="saas96-pill">✦ Rekap Otomatis</span>
                </div>
                <span style="font-size:0.7rem; color:#94a3b8;">© ${new Date().getFullYear()} SIMAK-EDU</span>
            </div>
        `;
    }

    function updateClockText() {
        const g = getTimeGreeting();
        const gi = document.getElementById('saas96-greet-icon');
        const gt = document.getElementById('saas96-greet-text');
        const ct = document.getElementById('saas96-clock-text');
        if (gi) gi.textContent = g.icon;
        if (gt) gt.textContent = g.text;
        if (ct) ct.textContent = formatLiveDateClock();
    }

    // =========================================================
    // 4. PEMINDAIAN DOM KEBAL WIDGET SUNTIKAN & PEMOLESAN KARTU
    // =========================================================
    function isInjectedAuxNode(el) {
        if (!el || el.nodeType !== 1) return true;
        if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return true;
        const id = String(el.id || '');
        const cls = String(el.className || '');
        if (id === 'saas96-hero-pane' || id.startsWith('sph85') || id.startsWith('bk78-siswa')) return true;
        if (cls.includes('sph85-dash-panel') || cls.includes('al82-siswa-widget')) return true;
        return false;
    }

    function findSplitLayoutElements(appEl) {
        const queue = [{ node: appEl, depth: 0 }];
        const heroRx = /administrasi sekolah|platform pendidikan|wadah asesmen|eduadmin/i;
        const formRx = /selamat datang|login|masuk|pilih peran|kata sandi|username|siswa|guru/i;

        while (queue.length > 0) {
            const { node, depth } = queue.shift();
            if (!node || depth > 5) continue;
            const kids = Array.from(node.children).filter(el => !isInjectedAuxNode(el));

            if (kids.length === 2) {
                const t0 = kids[0].textContent || '';
                const t1 = kids[1].textContent || '';
                const k0HasInput = Boolean(kids[0].querySelector('input, form'));
                const k1HasLogin = Boolean(kids[1].querySelector('input, form, button')) && formRx.test(t1);

                if (heroRx.test(t0) && !k0HasInput && k1HasLogin) {
                    return { shell: node, origHero: kids[0], rightPane: kids[1] };
                }
            }

            kids.forEach(ch => queue.push({ node: ch, depth: depth + 1 }));
        }
        return null;
    }

    function polishRightPaneCard(rightPane) {
        if (!rightPane) return;

        const card =
            rightPane.querySelector('.login-card, .auth-card, .card') ||
            (rightPane.children.length === 1 ? rightPane.firstElementChild : rightPane);
        if (!card) return;
        card.setAttribute('data-saas96-card', '1');

        const headingText = (card.querySelector('h1, h2, h3')?.textContent || '').toLowerCase();
        const isAdminFormActive = /login\s*admin|administrator/i.test(headingText) && Boolean(card.querySelector('input[type="password"], input[data-sl91-pwd="1"]'));

        card.querySelectorAll('button').forEach(btn => {
            if (btn.classList.contains('sl91-eye-btn')) return;
            const txt = (btn.textContent || '').trim();
            if (!isAdminFormActive && /^login\s*admin$/i.test(txt)) {
                btn.setAttribute('data-saas96-admin-link', '1');
                if (!btn.dataset.saas96Labeled) {
                    btn.dataset.saas96Labeled = '1';
                    btn.innerHTML = '🔒 Masuk sebagai Administrator';
                }
                return;
            }
            if (/^login\s+(guru|kepala\s+sekolah|siswa)/i.test(txt)) {
                btn.setAttribute('data-saas96-role-btn', '1');
                return;
            }
            if (/^(masuk\s*ke\s*portal|masuk|login)$/i.test(txt)) {
                btn.setAttribute('data-saas96-primary-btn', '1');
            }
        });

        if (!isAdminFormActive) {
            card.querySelectorAll('div, span, p, small').forEach(el => {
                if (el.children.length > 0) return;
                const txt = (el.textContent || '').trim();
                if (/^akses\s*administrator$/i.test(txt)) {
                    el.setAttribute('data-saas96-admin-label', '1');
                } else if (/akun siswa dibuat melalui menu/i.test(txt)) {
                    el.setAttribute('data-saas96-soft-note', '1');
                }
            });
        }
    }

    function cleanupSaasLanding() {
        state.active = false;
        document.body.classList.remove('saas96-active');
        const hero = document.getElementById('saas96-hero-pane');
        if (hero) hero.remove();
        document.querySelectorAll('[data-saas96-shell],[data-saas96-orig-hero],[data-saas96-right],[data-saas96-card]').forEach(el => {
            el.removeAttribute('data-saas96-shell');
            el.removeAttribute('data-saas96-orig-hero');
            el.removeAttribute('data-saas96-right');
            el.removeAttribute('data-saas96-card');
        });
        if (state.clockTimer) {
            clearInterval(state.clockTimer);
            state.clockTimer = 0;
        }
    }

    function applySaasLanding() {
        if (!shouldApplySaasLanding()) {
            if (state.active) cleanupSaasLanding();
            return;
        }

        const appEl = document.getElementById('app');
        if (!appEl || appEl.children.length === 0) return;

        ensureStyles();
        const found = findSplitLayoutElements(appEl);
        if (!found) {
            if (state.active) cleanupSaasLanding();
            return;
        }

        const { shell, origHero, rightPane } = found;
        state.active = true;
        document.body.classList.add('saas96-active');

        shell.setAttribute('data-saas96-shell', '1');
        origHero.setAttribute('data-saas96-orig-hero', '1');
        rightPane.setAttribute('data-saas96-right', '1');

        let heroPane = document.getElementById('saas96-hero-pane');
        if (!heroPane) {
            heroPane = document.createElement('section');
            heroPane.id = 'saas96-hero-pane';
            heroPane.innerHTML = buildSaasHeroHTML();
            shell.insertBefore(heroPane, rightPane);
        } else if (heroPane.parentElement !== shell) {
            shell.insertBefore(heroPane, rightPane);
        }

        polishRightPaneCard(rightPane);

        if (!state.clockTimer) {
            state.clockTimer = setInterval(() => {
                if (state.active) updateClockText();
            }, 30000);
        }
    }

    // =========================================================
    // 5. HOOK LIFECYCLE (ANTI-LOOP & ANTI-JITTER)
    // =========================================================
    function scheduleApply(delay = 50) {
        if (state.obsTimer) clearTimeout(state.obsTimer);
        state.obsTimer = setTimeout(applySaasLanding, delay);
    }

    window.addEventListener('hashchange', () => scheduleApply(40));

    window.addEventListener('DOMContentLoaded', () => {
        const obs = new MutationObserver((mutations) => {
            const onlyInternal = mutations.every(m =>
                m.target && m.target.closest && m.target.closest('#saas96-hero-pane')
            );
            if (onlyInternal) return;
            scheduleApply(40);
        });
        obs.observe(document.body, { childList: true, subtree: true });

        scheduleApply(60);
        setTimeout(applySaasLanding, 320);
    });

    window.addEventListener('load', () => scheduleApply(40));
})();
