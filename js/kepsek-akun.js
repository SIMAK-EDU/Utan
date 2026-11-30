/* =========================================================
   TAHAP 68: HALAMAN PENGATURAN AKUN KEPALA SEKOLAH (13/13 AKTIF)
   - SUB-TAB 1: PROFIL PIMPINAN, FOTO AUTO-KOMPRESI & SINKRONISASI
                OTOMATIS KE SIDEBAR + PROFIL SEKOLAH + USER ADMIN
   - SUB-TAB 2: KEAMANAN & GANTI PASSWORD (STRENGTH METER, RIWAYAT,
                & REKAMAN 3 LAPIS OTOMATIS KE PANEL ADMIN)
   - KAIT MODULAR SIAP SAMBUNG TAHAP 69 (TTD DIGITAL, PREFERENSI
     CETAK, BACKUP JSON & TIKET BANTUAN ADMIN)
   ========================================================= */

const KS_AKUN_DB_KEY = 'kepsek_akun_v1';
const ADMIN_SEC_ALERTS_DB_KEY = 'admin_security_alerts_v1';

// Kait modular untuk Tahap 69 (Tanda Tangan Digital & Cadangan Data + Bantuan Admin)
window.KEPSEK_AKUN_TAB_RENDERERS = window.KEPSEK_AKUN_TAB_RENDERERS || {};

window._ksAkunState = {
    activeTab: 'profil', // 'profil' | 'keamanan' | 'ttd' | 'cadangan'
    editProfil: false,
    pendingAvatarDataUrl: null,
    showAdminAlertHistory: false,
    revealedAlertIds: {}
};
window._ksAkunLastCtx = null;

// =========================================================
// 1. HELPER ESCAPE, FORMAT, PERANGKAT & PENYIMPANAN
// =========================================================
function akEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
window.akEsc = akEsc;

function akFormatWaktu(isoStr) {
    if (!isoStr) return '-';
    try {
        return new Date(isoStr).toLocaleString('id-ID', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch (e) {
        return String(isoStr).slice(0, 16);
    }
}
window.akFormatWaktu = akFormatWaktu;

function akDetectDeviceLabel() {
    const ua = navigator.userAgent || '';
    let browser = 'Browser';
    if (ua.includes('Edg/')) browser = 'Edge';
    else if (ua.includes('Chrome/')) browser = 'Chrome';
    else if (ua.includes('Firefox/')) browser = 'Firefox';
    else if (ua.includes('Safari/') && !ua.includes('Chrome/')) browser = 'Safari';

    let os = 'Perangkat';
    if (ua.includes('Android')) os = 'Android';
    else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
    else if (ua.includes('Windows')) os = 'Windows';
    else if (ua.includes('Mac OS')) os = 'macOS';
    else if (ua.includes('Linux')) os = 'Linux';

    return `${browser} • ${os}`;
}
window.akDetectDeviceLabel = akDetectDeviceLabel;

function akGetInitials(name = 'KS') {
    const parts = String(name || 'KS').trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return 'KS';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
}

function ksAkunReadAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(KS_AKUN_DB_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + KS_AKUN_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function ksAkunWriteAll(mapObj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(KS_AKUN_DB_KEY, mapObj);
        } else {
            localStorage.setItem('edusmart_' + KS_AKUN_DB_KEY, JSON.stringify(mapObj));
        }
    } catch (e) {
        console.error('[Tahap 68 - Simpan Pengaturan Akun]', e);
    }
}

function ksAkunGetSchoolStore(schoolId) {
    const all = ksAkunReadAll();
    const cur = (schoolId && all[schoolId]) ? all[schoolId] : {};
    return {
        profil: {
            nama: '',
            nip: '',
            pangkat: '',
            jabatan: 'Kepala Sekolah',
            email: '',
            wa: '',
            catatan: '',
            avatarDataUrl: '',
            locked: false,
            updatedAt: '',
            ...(cur.profil || {})
        },
        securityHistory: Array.isArray(cur.securityHistory) ? cur.securityHistory : [],
        // Disiapkan terstruktur untuk Tahap 69 (TTD Digital, Preferensi Cetak & Tiket Admin)
        signature: {
            ttdDataUrl: '',
            stempelDataUrl: '',
            autoEmbedPrint: false,
            paperSize: 'legal',    // 'legal' | 'a4'
            fontScale: 'normal',   // 'normal' | 'large'
            updatedAt: '',
            ...(cur.signature || {})
        }
    };
}
window.ksAkunGetSchoolStore = ksAkunGetSchoolStore;

function ksAkunSaveSchoolStore(schoolId, store) {
    if (!schoolId) return;
    const all = ksAkunReadAll();
    all[schoolId] = store;
    ksAkunWriteAll(all);
}
window.ksAkunSaveSchoolStore = ksAkunSaveSchoolStore;

// Store Global Notifikasi Keamanan & Tiket untuk Panel Admin
function ksAkunGetAdminSecurityAlerts() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(ADMIN_SEC_ALERTS_DB_KEY, []);
            return Array.isArray(v) ? v : [];
        }
        const raw = localStorage.getItem('edusmart_' + ADMIN_SEC_ALERTS_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
        return [];
    }
}
window.ksAkunGetAdminSecurityAlerts = ksAkunGetAdminSecurityAlerts;

function ksAkunSaveAdminSecurityAlerts(list) {
    try {
        const trimmed = Array.isArray(list) ? list.slice(0, 120) : [];
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(ADMIN_SEC_ALERTS_DB_KEY, trimmed);
        } else {
            localStorage.setItem('edusmart_' + ADMIN_SEC_ALERTS_DB_KEY, JSON.stringify(trimmed));
        }
    } catch (e) {
        console.error('[Tahap 68 - Simpan Alert Keamanan Admin]', e);
    }
}
window.ksAkunSaveAdminSecurityAlerts = ksAkunSaveAdminSecurityAlerts;

// =========================================================
// 2. SINKRONISASI KREDENSIAL & PROFIL KE DATABASE USER ADMIN
// =========================================================
function ksAkunGetAdminUsersList() {
    if (typeof initAdminUsersIfEmpty === 'function') {
        return initAdminUsersIfEmpty();
    }
    if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
        const a = EduDB.getRaw('admin_users', null);
        if (Array.isArray(a)) return a;
        const b = EduDB.getRaw('users', null);
        if (Array.isArray(b)) return b;
    }
    return [];
}

function ksAkunPersistAdminUsersList(users) {
    if (!Array.isArray(users)) return;
    if (typeof simpanAdminUsers === 'function') {
        simpanAdminUsers(users);
        return;
    }
    if (typeof saveAdminUsers === 'function') {
        saveAdminUsers(users);
        return;
    }
    if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
        const hasAdminKey = EduDB.getRaw('admin_users', null) !== null;
        const hasUsersKey = EduDB.getRaw('users', null) !== null;
        if (hasAdminKey || !hasUsersKey) EduDB.setRaw('admin_users', users);
        if (hasUsersKey) EduDB.setRaw('users', users);
        return;
    }
    try {
        localStorage.setItem('edusmart_admin_users', JSON.stringify(users));
    } catch (e) {}
}

function ksAkunFindCurrentUser(sess, schoolId) {
    const users = ksAkunGetAdminUsersList();
    let idx = -1;
    if (sess?.userId) {
        idx = users.findIndex(u => u.id === sess.userId);
    }
    if (idx === -1 && sess?.username) {
        idx = users.findIndex(u =>
            u.role === 'kepsek' &&
            String(u.username || '').toLowerCase() === String(sess.username).toLowerCase()
        );
    }
    if (idx === -1 && schoolId) {
        idx = users.findIndex(u => u.role === 'kepsek' && u.schoolId === schoolId && u.status !== 'nonaktif');
    }
    return { users, idx, user: idx !== -1 ? users[idx] : null };
}

function ksAkunSyncSessionFields(updates = {}) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function' && typeof EduDB.setRaw === 'function') {
            const curSess = EduDB.getRaw('session', null);
            if (curSess && typeof curSess === 'object') {
                EduDB.setRaw('session', { ...curSess, ...updates });
            }
        }
        if (window._ksAkunLastCtx?.sess) {
            Object.assign(window._ksAkunLastCtx.sess, updates);
        }
    } catch (e) {}
}

function ksAkunSyncToProfilSekolah(schoolId, nama, nip) {
    try {
        if (!schoolId || !nama) return;
        if (typeof ksProfilGetData === 'function' && typeof ksProfilSaveData === 'function') {
            const pf = ksProfilGetData(schoolId);
            if (pf && pf.identitas) {
                pf.identitas.kepalaSekolah = nama;
                if (nip !== undefined) pf.identitas.nipKepsek = nip;
                ksProfilSaveData(schoolId, pf);
            }
        }
    } catch (e) {}
}

// Kompresi foto profil persegi 200x200px ke Data URL JPEG (~10–18KB, sinkron lintas perangkat)
function ksAkunCompressAvatarToDataUrl(file) {
    return new Promise((resolve, reject) => {
        if (!file || !String(file.type || '').startsWith('image/')) {
            reject(new Error('Pilih file gambar JPG, PNG, atau WEBP.'));
            return;
        }
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            try {
                const size = 200;
                const canvas = document.createElement('canvas');
                canvas.width = size;
                canvas.height = size;
                const ctx2d = canvas.getContext('2d');
                ctx2d.fillStyle = '#ffffff';
                ctx2d.fillRect(0, 0, size, size);

                // Crop tengah agar wajah/profil proporsional persegi
                const sw = img.naturalWidth || img.width;
                const sh = img.naturalHeight || img.height;
                const side = Math.min(sw, sh);
                const sx = Math.floor((sw - side) / 2);
                const sy = Math.floor((sh - side) / 2);
                ctx2d.drawImage(img, sx, sy, side, side, 0, 0, size, size);

                const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
                URL.revokeObjectURL(url);
                resolve(dataUrl);
            } catch (err) {
                URL.revokeObjectURL(url);
                reject(err);
            }
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            reject(new Error('Gagal membaca gambar foto profil.'));
        };
        img.src = url;
    });
}

// =========================================================
// 3. PENGUKUR KEKUATAN PASSWORD (REAL-TIME STRENGTH METER)
// =========================================================
function ksAkunEvaluatePasswordStrength(newPw, username = '', oldPw = '') {
    const pw = String(newPw || '');
    const checks = {
        len:     pw.length >= 6,
        mix:     /[a-zA-Z]/.test(pw) && /[0-9]/.test(pw),
        notUser: pw.length > 0 && pw.toLowerCase() !== String(username || '').trim().toLowerCase(),
        notOld:  pw.length > 0 && pw !== String(oldPw || '')
    };

    let pts = 0;
    if (checks.len) pts += 25;
    if (pw.length >= 9) pts += 15;
    if (checks.mix) pts += 25;
    if (/[A-Z]/.test(pw) && /[a-z]/.test(pw)) pts += 15;
    if (/[^a-zA-Z0-9]/.test(pw)) pts += 10;
    if (checks.notUser && checks.notOld) pts += 10;

    if (!pw) {
        return { pct: 0, label: 'Belum diisi', color: '#94a3b8', checks };
    }
    if (pts < 50 || !checks.len) {
        return { pct: Math.max(22, pts), label: '🔴 Lemah', color: '#dc2626', checks };
    }
    if (pts < 80) {
        return { pct: pts, label: '🟡 Sedang (Cukup Baik)', color: '#d97706', checks };
    }
    return { pct: 100, label: '🟢 Kuat & Aman', color: '#059669', checks };
}

// =========================================================
// 4. RENDER HALAMAN UTAMA PENGATURAN AKUN (4 SUB-TAB)
// =========================================================
function ksAkunBuildFullHTML(sess, ctx) {
    const schoolId = ctx.school.id;
    const store = ksAkunGetSchoolStore(schoolId);
    const { user } = ksAkunFindCurrentUser(sess, schoolId);
    const st = window._ksAkunState;

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah', nip: '' };

    const displayNama = store.profil.nama || user?.nama || syncedKepsek.nama || sess?.nama || 'Kepala Sekolah';
    const displayNip = store.profil.nip || user?.nip || syncedKepsek.nip || '';
    const displayUsername = user?.username || sess?.username || '-';
    const avatarUrl = store.profil.avatarDataUrl || '';
    const lastPwChange = store.securityHistory?.[0]?.timestamp || user?.passwordUpdatedAt || '';

    const tabs = [
        { id: 'profil',   label: '👤 Profil Pimpinan & Foto',       badge: store.profil.locked ? '✓' : '' },
        { id: 'keamanan', label: '🔐 Keamanan & Ganti Password',    badge: store.securityHistory.length > 0 ? `${store.securityHistory.length} Log` : 'Admin Sync' },
        { id: 'ttd',      label: '✍️ Tanda Tangan & Cetak',         badge: typeof window.KEPSEK_AKUN_TAB_RENDERERS.ttd === 'function' ? (store.signature?.ttdDataUrl ? '✓' : '') : 'Tahap 69' },
        { id: 'cadangan', label: '💾 Cadangan Data & Bantuan',      badge: typeof window.KEPSEK_AKUN_TAB_RENDERERS.cadangan === 'function' ? '13/13' : 'Tahap 69' }
    ];

    let tabHTML = '';
    if (st.activeTab === 'profil') {
        tabHTML = ksAkunBuildTabProfilHTML(sess, ctx, store, user, displayNama, displayNip);
    } else if (st.activeTab === 'keamanan') {
        tabHTML = ksAkunBuildTabKeamananHTML(sess, ctx, store, user, displayUsername);
    } else if (st.activeTab === 'ttd') {
        tabHTML = typeof window.KEPSEK_AKUN_TAB_RENDERERS.ttd === 'function'
            ? window.KEPSEK_AKUN_TAB_RENDERERS.ttd(sess, ctx, store, user)
            : ksAkunBuildUpcomingHTML(
                '✍️',
                'Kanvas Tanda Tangan Digital, Cap Sekolah & Preferensi Cetak',
                'Tahap 69',
                'Buat tanda tangan langsung di kanvas layar (atau unggah scan PNG/JPG + stempel sekolah), atur mode cetak basah vs digital, pilih kertas default Legal-F4/A4, serta ukuran teks nyaman baca.'
            );
    } else if (st.activeTab === 'cadangan') {
        tabHTML = typeof window.KEPSEK_AKUN_TAB_RENDERERS.cadangan === 'function'
            ? window.KEPSEK_AKUN_TAB_RENDERERS.cadangan(sess, ctx, store, user)
            : ksAkunBuildUpcomingHTML(
                '💾',
                'Ekspor/Impor Cadangan Data 13 Modul (.JSON) & Tiket Bantuan Admin',
                'Tahap 69',
                'Unduh cadangan data sekolah 1-klik dalam format JSON, pantau kesehatan seluruh 13 modul Portal Kepala Sekolah, dan kirim laporan kendala/permintaan teknis langsung ke notifikasi Dashboard Admin.'
            );
    }

    setTimeout(terapkanAvatarKepsekDiSidebar, 40);

    return `
        <!-- Hero Identitas Pimpinan & Status 13/13 Modul -->
        <section class="ks-mv52-hero-card no-print">
            <div class="ks-ak68-hero-identity">
                <div class="ks-ak68-hero-avatar">
                    ${avatarUrl
                        ? `<img src="${avatarUrl}" alt="Foto ${akEsc(displayNama)}">`
                        : `<span>${akEsc(akGetInitials(displayNama))}</span>`}
                </div>
                <div class="ks-mv52-hero-left">
                    <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                        <span class="ks-hero-eyebrow" style="margin:0; background:rgba(16,185,129,0.24); border-color:rgba(16,185,129,0.48); color:#a7f3d0;">
                            PENGATURAN AKUN PIMPINAN • 13 / 13 MODUL AKTIF
                        </span>
                        <span class="ks-keu58-role-badge">
                            🛡️ Tersinkron Panel Admin
                        </span>
                    </div>
                    <h2>${akEsc(displayNama)}</h2>
                    <p>
                        ${akEsc(store.profil.jabatan || 'Kepala Sekolah')} <strong>${akEsc(ctx.school.nama)}</strong> (NPSN: ${akEsc(ctx.school.npsn)})
                        ${displayNip ? ` • NIP/NUPTK: <strong>${akEsc(displayNip)}</strong>` : ''}
                    </p>
                    <div class="ks-mv52-hero-pills">
                        <span>🆔 Username: <strong>${akEsc(displayUsername)}</strong></span>
                        <span>💻 Perangkat: <strong>${akEsc(akDetectDeviceLabel())}</strong></span>
                        <span>🔑 Ganti Sandi Terakhir: <strong>${lastPwChange ? akEsc(akFormatWaktu(lastPwChange)) : 'Sandi Awal Admin'}</strong></span>
                    </div>
                </div>
            </div>
        </section>

        <nav class="ks-gtk-tabs no-print" role="tablist" aria-label="Sub-Menu Pengaturan Akun">
            ${tabs.map(t => `
                <button type="button" role="tab"
                    class="ks-gtk-tab-btn ${st.activeTab === t.id ? 'active' : ''}"
                    onclick="ksAkunSwitchTab('${t.id}')">
                    <span>${t.label}</span>
                    ${t.badge ? `<em class="ks-gtk-tab-badge ${t.badge.startsWith('Tahap') ? 'is-soon' : ''}">${t.badge}</em>` : ''}
                </button>
            `).join('')}
        </nav>

        <div id="ks-akun-tab-panel">
            ${tabHTML}
        </div>
    `;
}

function ksAkunBuildUpcomingHTML(icon, title, tahapLabel, desc) {
    return `
        <section class="ks-placeholder-card">
            <div class="ks-ph-header">
                <div class="ks-ph-icon" style="background:#d1fae5; color:#047857;">${icon}</div>
                <div class="ks-ph-meta">
                    <div class="ks-ph-badges">
                        <span class="ks-dev-pill">⏳ Siap Diaktifkan pada ${akEsc(tahapLabel)}</span>
                    </div>
                    <h2>${akEsc(title)}</h2>
                    <p>${akEsc(desc)}</p>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 5. SUB-TAB 1: PROFIL PIMPINAN & FOTO (SINGLE SOURCE OF TRUTH)
// =========================================================
function ksAkunBuildTabProfilHTML(sess, ctx, store, user, displayNama, displayNip) {
    const p = store.profil;
    const st = window._ksAkunState;
    const previewAvatar = st.pendingAvatarDataUrl !== null ? st.pendingAvatarDataUrl : (p.avatarDataUrl || '');

    return `
        <section class="ks-pf-card ${st.editProfil ? 'is-editing-card' : ''}">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>👤 Profil Pimpinan & Identitas Kepala Sekolah</h3>
                        ${st.editProfil
                            ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Edit Profil</span>`
                            : (p.locked
                                ? `<span class="ks-pf-lock-badge is-locked">🔒 Terkunci • Disimpan ${akEsc(akFormatWaktu(p.updatedAt))}</span>`
                                : `<span class="ks-pf-lock-badge is-empty">📝 Lengkapi Profil Pimpinan</span>`)}
                    </div>
                    <p>Nama lengkap beserta gelar dan NIP yang disimpan di sini otomatis disinkronkan ke <strong>Akun Admin, Profil Sekolah, Avatar Sidebar, dan seluruh blok tanda tangan cetak</strong>.</p>
                </div>
                ${!st.editProfil ? `
                    <button type="button" class="ks-pf-edit-btn" onclick="ksAkunToggleEditProfil(true)">
                        ✏️ Edit Profil & Foto
                    </button>
                ` : ''}
            </div>

            ${st.editProfil ? `
                <form onsubmit="ksAkunSimpanProfil(event)">
                    <div class="ks-ak68-photo-editor">
                        <div class="ks-ak68-edit-avatar" id="ak68-avatar-preview">
                            ${previewAvatar
                                ? `<img src="${previewAvatar}" alt="Pratinjau Foto">`
                                : `<span>${akEsc(akGetInitials(displayNama))}</span>`}
                        </div>
                        <div style="flex:1; min-width:220px;">
                            <strong style="display:block; font-size:0.88rem; color:#0f172a; margin-bottom:3px;">Foto Profil Kepala Sekolah</strong>
                            <p style="margin:0 0 9px; font-size:0.78rem; color:#475569;">Otomatis dipotong persegi & dikompresi ringan agar tampil tajam di sidebar pada semua perangkat.</p>
                            <div style="display:flex; gap:8px; flex-wrap:wrap;">
                                <input type="file" id="ak68-avatar-in" accept=".jpg,.jpeg,.png,.webp,image/*" style="display:none;"
                                    onchange="ksAkunPilihFotoProfil(this.files[0])">
                                <button type="button" class="btn-sm btn-soft-primary" onclick="document.getElementById('ak68-avatar-in').click()">
                                    📷 Pilih / Ganti Foto
                                </button>
                                ${previewAvatar ? `
                                    <button type="button" class="btn-sm btn-soft-neutral" onclick="ksAkunHapusFotoSementara()">
                                        🗑️ Hapus Foto
                                    </button>
                                ` : ''}
                            </div>
                        </div>
                    </div>

                    <div class="ks-pf-grid-2">
                        <div class="form-group">
                            <label for="ak68-p-nama">Nama Lengkap & Gelar *</label>
                            <input type="text" id="ak68-p-nama" class="form-control" required
                                placeholder="Contoh: Drs. H. Ahmad Fauzi, M.Pd."
                                value="${akEsc(displayNama)}">
                        </div>
                        <div class="form-group">
                            <label for="ak68-p-nip">NIP / NUPTK</label>
                            <input type="text" id="ak68-p-nip" class="form-control"
                                placeholder="Contoh: 19750412 200003 1 004"
                                value="${akEsc(displayNip)}">
                        </div>
                    </div>

                    <div class="ks-pf-grid-3">
                        <div class="form-group">
                            <label for="ak68-p-jab">Jabatan Resmi</label>
                            <input type="text" id="ak68-p-jab" class="form-control"
                                value="${akEsc(p.jabatan || 'Kepala Sekolah')}">
                        </div>
                        <div class="form-group">
                            <label for="ak68-p-pangkat">Pangkat / Golongan</label>
                            <input type="text" id="ak68-p-pangkat" class="form-control"
                                placeholder="Contoh: Pembina / IV.a"
                                value="${akEsc(p.pangkat || user?.pangkat || '')}">
                        </div>
                        <div class="form-group">
                            <label for="ak68-p-wa">Nomor WhatsApp / HP</label>
                            <input type="text" id="ak68-p-wa" class="form-control"
                                placeholder="Contoh: 0812-3456-7890"
                                value="${akEsc(p.wa || user?.wa || '')}">
                        </div>
                    </div>

                    <div class="ks-pf-grid-2">
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="ak68-p-email">Email Dinas / Belajar.id</label>
                            <input type="email" id="ak68-p-email" class="form-control"
                                placeholder="nama@admin.sd.belajar.id"
                                value="${akEsc(p.email || user?.email || '')}">
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="ak68-p-cat">Moto / Catatan Kepemimpinan (Opsional)</label>
                            <input type="text" id="ak68-p-cat" class="form-control"
                                placeholder="Contoh: Melayani dengan keteladanan dan kolaborasi"
                                value="${akEsc(p.catatan || '')}">
                        </div>
                    </div>

                    <div class="ks-pf-form-actions" style="margin-top:16px;">
                        <button type="button" class="ks-btn-outline" onclick="ksAkunToggleEditProfil(false)">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Sinkronkan Profil</button>
                    </div>
                </form>
            ` : `
                <div class="ks-pf-dl-grid ks-pf-dl-3">
                    <div class="ks-pf-field">
                        <label>Nama Lengkap & Gelar</label>
                        <div class="ks-pf-val">${akEsc(displayNama)}</div>
                    </div>
                    <div class="ks-pf-field">
                        <label>NIP / NUPTK</label>
                        <div class="ks-pf-val">${akEsc(displayNip || 'Belum diisi')}</div>
                    </div>
                    <div class="ks-pf-field">
                        <label>Jabatan & Pangkat</label>
                        <div class="ks-pf-val">
                            ${akEsc(p.jabatan || 'Kepala Sekolah')}
                            ${p.pangkat ? `<div class="siswa-cell-sub">${akEsc(p.pangkat)}</div>` : ''}
                        </div>
                    </div>
                    <div class="ks-pf-field">
                        <label>Unit Satuan Pendidikan</label>
                        <div class="ks-pf-val">${akEsc(ctx.school.nama)} <div class="siswa-cell-sub">NPSN: ${akEsc(ctx.school.npsn)}</div></div>
                    </div>
                    <div class="ks-pf-field">
                        <label>WhatsApp / Kontak</label>
                        <div class="ks-pf-val">${akEsc(p.wa || 'Belum diisi')}</div>
                    </div>
                    <div class="ks-pf-field">
                        <label>Email Dinas / Belajar.id</label>
                        <div class="ks-pf-val">${akEsc(p.email || 'Belum diisi')}</div>
                    </div>
                </div>

                ${p.catatan ? `
                    <div class="ks-pf-subbox" style="margin-top:12px;">
                        <div class="ks-pf-subbox-title" style="margin-bottom:4px;">💬 Moto / Catatan Kepemimpinan</div>
                        <p style="margin:0; font-size:0.84rem; color:#334155;">${akEsc(p.catatan)}</p>
                    </div>
                ` : ''}

                <div class="ks-kur44-clean-banner" style="margin-top:14px; margin-bottom:0;">
                    🔄 <strong>Sinkronisasi Aktif:</strong> Profil ini terhubung langsung ke <strong>Database User Admin</strong>, <strong>Avatar Sidebar</strong>, <strong>Profil Sekolah</strong>, dan <strong>Blok Tanda Tangan Cetak</strong>.
                </div>
            `}
        </section>
    `;
}

// =========================================================
// 6. SUB-TAB 2: KEAMANAN & GANTI PASSWORD (TEREKAM DI ADMIN)
// =========================================================
function ksAkunBuildTabKeamananHTML(sess, ctx, store, user, displayUsername) {
    const history = Array.isArray(store.securityHistory) ? store.securityHistory : [];

    return `
        <div class="ks-ak68-sec-grid">
            <!-- Kiri: Form Ganti Password + Strength Meter + Rekaman Admin -->
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row">
                            <h3>🔐 Ganti Password & Kredensial Login</h3>
                            <span class="ks-active-pill">🛡️ Terekam Otomatis di Admin</span>
                        </div>
                        <p>Setiap perubahan password wajib memverifikasi sandi lama dan otomatis dicatat di <strong>Panel Admin</strong> (Manajemen User, Log Aktivitas & Notifikasi Dashboard Admin) agar aman untuk pemulihan akun.</p>
                    </div>
                </div>

                <form onsubmit="ksAkunSubmitGantiPassword(event)">
                    <div class="form-group">
                        <label for="ak68-sec-user">Username Login Akun</label>
                        <input type="text" id="ak68-sec-user" class="form-control"
                            value="${akEsc(displayUsername)}"
                            oninput="ksAkunUpdateStrengthUI()" required>
                        <span class="field-hint">Biarkan tetap jika hanya ingin mengganti password.</span>
                    </div>

                    <div class="form-group">
                        <label for="ak68-sec-old">Password Lama (Verifikasi) *</label>
                        <div class="ks-ak68-pw-wrap">
                            <input type="password" id="ak68-sec-old" class="form-control"
                                placeholder="Masukkan password Anda saat ini" autocomplete="current-password"
                                oninput="ksAkunUpdateStrengthUI()" required>
                            <button type="button" class="ks-ak68-eye-btn" onclick="ksAkunTogglePwVis('ak68-sec-old', this)" title="Tampilkan/Sembunyikan">👁️</button>
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="ak68-sec-new">Password Baru *</label>
                        <div class="ks-ak68-pw-wrap">
                            <input type="password" id="ak68-sec-new" class="form-control"
                                placeholder="Minimal 6 karakter (huruf & angka disarankan)" autocomplete="new-password"
                                oninput="ksAkunUpdateStrengthUI()" required>
                            <button type="button" class="ks-ak68-eye-btn" onclick="ksAkunTogglePwVis('ak68-sec-new', this)" title="Tampilkan/Sembunyikan">👁️</button>
                        </div>

                        <!-- Real-Time Strength Meter -->
                        <div class="ks-ak68-strength-box">
                            <div class="ks-ak68-str-head">
                                <span>Kekuatan Password</span>
                                <strong id="ak68-str-label" style="color:#94a3b8;">Belum diisi</strong>
                            </div>
                            <div class="ks-att-pct-track" style="height:7px;">
                                <div id="ak68-str-bar" class="ks-att-pct-fill" style="width:0%; background:#94a3b8;"></div>
                            </div>
                            <div class="ks-ak68-checklist">
                                <span id="ak68-chk-len">○ Minimal 6 karakter</span>
                                <span id="ak68-chk-mix">○ Kombinasi huruf & angka</span>
                                <span id="ak68-chk-usr">○ Tidak sama dengan username</span>
                                <span id="ak68-chk-old">○ Berbeda dari sandi lama</span>
                            </div>
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="ak68-sec-conf">Konfirmasi Password Baru *</label>
                        <div class="ks-ak68-pw-wrap">
                            <input type="password" id="ak68-sec-conf" class="form-control"
                                placeholder="Ketik ulang password baru" autocomplete="new-password"
                                oninput="ksAkunUpdateStrengthUI()" required>
                            <button type="button" class="ks-ak68-eye-btn" onclick="ksAkunTogglePwVis('ak68-sec-conf', this)" title="Tampilkan/Sembunyikan">👁️</button>
                        </div>
                        <div id="ak68-conf-hint" class="siswa-cell-sub" style="margin-top:4px;"></div>
                    </div>

                    <div class="ks-att-cross-alert" style="margin-bottom:14px;">
                        📌 <strong>Transparansi Admin:</strong> Setelah Anda menekan simpan, password baru otomatis diperbarui di database Admin dan mengirimkan notifikasi keamanan ke Dashboard Admin.
                    </div>

                    <button type="submit" class="ks-btn-primary" style="width:100%; padding:10px;">
                        🔑 Simpan Password Baru & Rekam ke Admin
                    </button>
                </form>
            </section>

            <!-- Kanan: Info Sesi Aktif + Riwayat Keamanan Akun -->
            <div style="display:flex; flex-direction:column; gap:16px;">
                <section class="ks-pf-card">
                    <div class="ks-pf-card-head" style="margin-bottom:11px; padding-bottom:10px;">
                        <div>
                            <div class="ks-pf-title-row"><h3>💻 Info Sesi & Perangkat Aktif</h3></div>
                            <p>Ringkasan sesi login Anda saat ini.</p>
                        </div>
                    </div>

                    <div class="ks-mv52-audit-stats">
                        <div class="ks-mv52-as-row">
                            <span>Peran Akun</span>
                            <strong>Kepala Sekolah</strong>
                        </div>
                        <div class="ks-mv52-as-row">
                            <span>Username Aktif</span>
                            <code class="ks-sp56-code-badge">${akEsc(displayUsername)}</code>
                        </div>
                        <div class="ks-mv52-as-row">
                            <span>Perangkat & Browser</span>
                            <strong>${akEsc(akDetectDeviceLabel())}</strong>
                        </div>
                        <div class="ks-mv52-as-row">
                            <span>Status Sinkron Admin</span>
                            <strong style="color:#059669;">✓ Terhubung</strong>
                        </div>
                    </div>

                    <div style="margin-top:13px; padding-top:12px; border-top:1px dashed #cbd5e1; display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
                        <small style="color:#64748b;">Gunakan tombol ini bila memakai komputer bersama.</small>
                        <button type="button" class="btn-sm btn-soft-neutral" style="color:#b91c1c; border-color:#fecaca;"
                            onclick="ksAkunKeluarAman()">
                            🚪 Keluar Sesi Aman
                        </button>
                    </div>
                </section>

                <section class="ks-pf-card">
                    <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:10px;">
                        <div>
                            <div class="ks-pf-title-row">
                                <h3>📜 Riwayat Keamanan Akun (${history.length})</h3>
                            </div>
                            <p>Catatan perubahan kredensial yang tersimpan dan tersinkron ke Panel Admin.</p>
                        </div>
                    </div>

                    ${history.length === 0 ? `
                        <div class="ks-pf-empty-box" style="padding:18px;">
                            Belum ada riwayat perubahan password mandiri. Akun masih menggunakan kredensial awal dari Admin.
                        </div>
                    ` : `
                        <div class="ks-ak68-hist-list">
                            ${history.slice(0, 8).map(h => `
                                <div class="ks-ak68-hist-item">
                                    <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                                        <strong>🔑 ${akEsc(h.action || 'Ganti Password')}</strong>
                                        <span class="ks-active-pill" style="font-size:0.68rem;">✓ Terekam Admin</span>
                                    </div>
                                    <div class="siswa-cell-sub" style="margin-top:3px;">
                                        📅 ${akEsc(akFormatWaktu(h.timestamp))} • 💻 ${akEsc(h.device || '-')}
                                    </div>
                                    ${h.detail ? `<div class="siswa-cell-sub">${akEsc(h.detail)}</div>` : ''}
                                </div>
                            `).join('')}
                        </div>
                    `}
                </section>
            </div>
        </div>
    `;
}

// =========================================================
// 7. AKSI PROFIL, FOTO, GANTI PASSWORD & SINKRONISASI ADMIN
// =========================================================
function ksAkunToggleEditProfil(flag) {
    window._ksAkunState.editProfil = Boolean(flag);
    window._ksAkunState.pendingAvatarDataUrl = null;
    ksAkunRefreshUI();
}

async function ksAkunPilihFotoProfil(file) {
    if (!file) return;
    try {
        const dataUrl = await ksAkunCompressAvatarToDataUrl(file);
        window._ksAkunState.pendingAvatarDataUrl = dataUrl;
        const box = document.getElementById('ak68-avatar-preview');
        if (box) box.innerHTML = `<img src="${dataUrl}" alt="Pratinjau Foto">`;
        if (typeof showToast === 'function') showToast('📷 Foto profil dikompresi & siap disimpan.', 'info');
    } catch (err) {
        if (typeof showToast === 'function') showToast(err?.message || 'Gagal memproses foto profil.', 'error');
    }
}

function ksAkunHapusFotoSementara() {
    window._ksAkunState.pendingAvatarDataUrl = '';
    const box = document.getElementById('ak68-avatar-preview');
    const nama = document.getElementById('ak68-p-nama')?.value || 'KS';
    if (box) box.innerHTML = `<span>${akEsc(akGetInitials(nama))}</span>`;
}

function ksAkunSimpanProfil(event) {
    event.preventDefault();
    if (!window._ksAkunLastCtx) return;
    const { sess, ctx } = window._ksAkunLastCtx;
    const schoolId = ctx.school.id;

    const nama = (document.getElementById('ak68-p-nama')?.value || '').trim();
    const nip = (document.getElementById('ak68-p-nip')?.value || '').trim();
    const jabatan = (document.getElementById('ak68-p-jab')?.value || 'Kepala Sekolah').trim();
    const pangkat = (document.getElementById('ak68-p-pangkat')?.value || '').trim();
    const wa = (document.getElementById('ak68-p-wa')?.value || '').trim();
    const email = (document.getElementById('ak68-p-email')?.value || '').trim();
    const catatan = (document.getElementById('ak68-p-cat')?.value || '').trim();

    if (!nama) {
        if (typeof showToast === 'function') showToast('Nama lengkap wajib diisi.', 'warning');
        return;
    }

    const store = ksAkunGetSchoolStore(schoolId);
    const finalAvatar = window._ksAkunState.pendingAvatarDataUrl !== null
        ? window._ksAkunState.pendingAvatarDataUrl
        : (store.profil.avatarDataUrl || '');

    store.profil = {
        nama,
        nip,
        jabatan,
        pangkat,
        wa,
        email,
        catatan,
        avatarDataUrl: finalAvatar,
        locked: true,
        updatedAt: new Date().toISOString()
    };
    ksAkunSaveSchoolStore(schoolId, store);

    // Sinkronkan ke Database User Admin + Sesi + Profil Sekolah
    const { users, idx } = ksAkunFindCurrentUser(sess, schoolId);
    if (idx !== -1) {
        users[idx] = {
            ...users[idx],
            nama,
            nip,
            pangkat,
            wa,
            email,
            updatedAt: new Date().toISOString()
        };
        ksAkunPersistAdminUsersList(users);
    }
    ksAkunSyncSessionFields({ nama });
    ksAkunSyncToProfilSekolah(schoolId, nama, nip);

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Perbarui Profil Kepala Sekolah', 'Pengaturan Akun', `${nama} (${ctx.school.nama})`, sess);
    }

    window._ksAkunState.editProfil = false;
    window._ksAkunState.pendingAvatarDataUrl = null;
    if (typeof showToast === 'function') {
        showToast('🔒 Profil pimpinan disimpan & tersinkron ke Sidebar, Profil Sekolah, dan Panel Admin!', 'success');
    }
    ksAkunRefreshUI();
    setTimeout(terapkanAvatarKepsekDiSidebar, 60);
}

function ksAkunTogglePwVis(inputId, btnEl) {
    const inp = document.getElementById(inputId);
    if (!inp) return;
    const isPw = inp.type === 'password';
    inp.type = isPw ? 'text' : 'password';
    if (btnEl) btnEl.textContent = isPw ? '🙈' : '👁️';
}

function ksAkunUpdateStrengthUI() {
    const uname = document.getElementById('ak68-sec-user')?.value || '';
    const oldPw = document.getElementById('ak68-sec-old')?.value || '';
    const newPw = document.getElementById('ak68-sec-new')?.value || '';
    const confPw = document.getElementById('ak68-sec-conf')?.value || '';

    const res = ksAkunEvaluatePasswordStrength(newPw, uname, oldPw);
    const lbl = document.getElementById('ak68-str-label');
    const bar = document.getElementById('ak68-str-bar');
    if (lbl) { lbl.textContent = res.label; lbl.style.color = res.color; }
    if (bar) { bar.style.width = `${res.pct}%`; bar.style.background = res.color; }

    const setChk = (id, ok, txt) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.textContent = (ok ? '✓ ' : '○ ') + txt;
        el.className = ok ? 'is-ok' : '';
    };
    setChk('ak68-chk-len', res.checks.len, 'Minimal 6 karakter');
    setChk('ak68-chk-mix', res.checks.mix, 'Kombinasi huruf & angka');
    setChk('ak68-chk-usr', res.checks.notUser, 'Tidak sama dengan username');
    setChk('ak68-chk-old', res.checks.notOld, 'Berbeda dari sandi lama');

    const confHint = document.getElementById('ak68-conf-hint');
    if (confHint) {
        if (!confPw) confHint.innerHTML = '';
        else if (confPw === newPw) confHint.innerHTML = '<span style="color:#059669; font-weight:700;">✓ Konfirmasi password cocok</span>';
        else confHint.innerHTML = '<span style="color:#dc2626; font-weight:700;">✕ Konfirmasi password belum sama</span>';
    }
}

function ksAkunSubmitGantiPassword(event) {
    event.preventDefault();
    if (!window._ksAkunLastCtx) return;
    const { sess, ctx } = window._ksAkunLastCtx;
    const schoolId = ctx.school.id;

    const newUsername = (document.getElementById('ak68-sec-user')?.value || '').trim();
    const oldPw = document.getElementById('ak68-sec-old')?.value || '';
    const newPw = document.getElementById('ak68-sec-new')?.value || '';
    const confPw = document.getElementById('ak68-sec-conf')?.value || '';

    const { users, idx, user } = ksAkunFindCurrentUser(sess, schoolId);
    if (!user || idx === -1) {
        if (typeof showToast === 'function') showToast('Data akun Kepala Sekolah tidak ditemukan di database pengguna.', 'error');
        return;
    }

    // 1. Verifikasi Password Lama
    if (oldPw !== String(user.password || '')) {
        if (typeof showToast === 'function') showToast('❌ Password lama tidak cocok! Periksa kembali sandi Anda saat ini.', 'error');
        return;
    }

    // 2. Validasi Password Baru & Konfirmasi
    if (newPw.length < 6) {
        if (typeof showToast === 'function') showToast('Password baru minimal harus 6 karakter.', 'warning');
        return;
    }
    if (newPw === oldPw) {
        if (typeof showToast === 'function') showToast('Password baru harus berbeda dari password lama.', 'warning');
        return;
    }
    if (newPw.toLowerCase() === newUsername.toLowerCase()) {
        if (typeof showToast === 'function') showToast('Password baru tidak boleh sama persis dengan username.', 'warning');
        return;
    }
    if (newPw !== confPw) {
        if (typeof showToast === 'function') showToast('❌ Konfirmasi password baru tidak sama.', 'error');
        return;
    }

    // 3. Cek duplikat username jika username diubah
    const unameChanged = newUsername.toLowerCase() !== String(user.username || '').toLowerCase();
    if (unameChanged) {
        if (newUsername.length < 4 || /\s/.test(newUsername)) {
            if (typeof showToast === 'function') showToast('Username minimal 4 karakter dan tanpa spasi.', 'warning');
            return;
        }
        const dup = users.find((u, i) => i !== idx && String(u.username || '').toLowerCase() === newUsername.toLowerCase());
        if (dup) {
            if (typeof showToast === 'function') showToast(`Username "${newUsername}" sudah digunakan akun lain.`, 'error');
            return;
        }
    }

    const nowIso = new Date().toISOString();
    const deviceLabel = akDetectDeviceLabel();
    const store = ksAkunGetSchoolStore(schoolId);
    const displayNama = store.profil.nama || user.nama || sess?.nama || 'Kepala Sekolah';

    // LAPIS 1: Perbarui Kredensial Langsung di Database User Admin + Sesi Aktif
    users[idx] = {
        ...user,
        username: newUsername,
        password: newPw,
        passwordUpdatedAt: nowIso,
        passwordChangedBy: 'Kepala Sekolah (Mandiri)',
        updatedAt: nowIso
    };
    ksAkunPersistAdminUsersList(users);
    ksAkunSyncSessionFields({ username: newUsername });

    // Simpan ke Riwayat Keamanan Akun Kepala Sekolah
    store.securityHistory.unshift({
        id: 'sec_' + Date.now(),
        action: unameChanged ? 'Ganti Username & Password' : 'Ganti Password Mandiri',
        device: deviceLabel,
        detail: unameChanged ? `Username diperbarui menjadi "${newUsername}" • Terekam otomatis di Panel Admin.` : `Kredensial diperbarui & tersinkron ke Panel Admin.`,
        timestamp: nowIso
    });
    if (store.securityHistory.length > 30) store.securityHistory = store.securityHistory.slice(0, 30);
    ksAkunSaveSchoolStore(schoolId, store);

    // LAPIS 2: Rekam ke Log Aktivitas Admin
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin(
            unameChanged ? 'Kepsek Ganti Username & Password' : 'Kepsek Ganti Password',
            'Keamanan Akun',
            `${displayNama} (${ctx.school.nama} • Username: ${newUsername}) melalui ${deviceLabel}`,
            sess
        );
    }

    // LAPIS 3: Kirim Pita Notifikasi Keamanan ke Dashboard Admin
    const alerts = ksAkunGetAdminSecurityAlerts();
    alerts.unshift({
        id: 'admsec_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        type: 'password_change',
        schoolId,
        schoolName: ctx.school.nama,
        npsn: ctx.school.npsn || '',
        userId: user.id,
        userName: displayNama,
        username: newUsername,
        oldUsername: unameChanged ? user.username : '',
        newPasswordRef: newPw,
        device: deviceLabel,
        timestamp: nowIso,
        read: false,
        readAt: ''
    });
    ksAkunSaveAdminSecurityAlerts(alerts);

    if (typeof showToast === 'function') {
        showToast('🔑 Password berhasil diperbarui & otomatis terekam di Panel Admin!', 'success');
    }
    ksAkunRefreshUI();
}

function ksAkunKeluarAman() {
    if (!confirm('Keluar dari sesi Portal Kepala Sekolah sekarang?')) return;
    if (typeof logoutKepsek === 'function') { logoutKepsek(); return; }
    if (typeof handleLogout === 'function') { handleLogout(); return; }
    if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') EduDB.setRaw('session', null);
    window.location.hash = '#/';
    window.location.reload();
}

// =========================================================
// 8. SINKRON AVATAR SIDEBAR & PITA NOTIFIKASI KEAMANAN DI PANEL ADMIN
// =========================================================
function terapkanAvatarKepsekDiSidebar() {
    try {
        const path = window.location.hash.replace(/^#/, '').split('?')[0];
        if (!path.startsWith('/kepsek')) return;
        const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
        if (!sess || sess.role !== 'kepsek' || !sess.schoolId) return;

        const store = ksAkunGetSchoolStore(sess.schoolId);
        const avatarUrl = store.profil?.avatarDataUrl;
        const nama = store.profil?.nama;

        const avatarEl = document.querySelector('.ks-sidebar-user .ks-user-avatar, .ks-user-avatar');
        if (avatarEl && avatarUrl) {
            avatarEl.innerHTML = `<img src="${avatarUrl}" alt="Avatar" class="ks-ak68-sb-img">`;
            avatarEl.style.padding = '0';
            avatarEl.style.overflow = 'hidden';
        }
        const nameEl = document.querySelector('.ks-sidebar-user strong, .ks-user-info strong');
        if (nameEl && nama) {
            nameEl.textContent = nama;
        }
    } catch (e) {}
}

function sisipkanNotifikasiKeamananDiPanelAdmin() {
    try {
        const path = window.location.hash.replace(/^#/, '').split('?')[0];
        if (!path.startsWith('/admin')) return;

        const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
        if (!sess || sess.role !== 'admin') return;

        const main =
            document.querySelector('#app main') ||
            document.querySelector('.admin-main') ||
            document.querySelector('.admin-content') ||
            document.querySelector('#app .container');
        if (!main) return;

        document.getElementById('admin-ak68-sec-banner')?.remove();

        const alerts = ksAkunGetAdminSecurityAlerts();
        if (alerts.length === 0) return;

        const unread = alerts.filter(a => !a.read);
        const showHist = Boolean(window._ksAkunState.showAdminAlertHistory);
        const listToShow = showHist ? alerts.slice(0, 10) : unread.slice(0, 5);
        if (unread.length === 0 && !showHist) {
            // Tampilkan chip ringkas bila semua sudah dibaca agar Admin tetap bisa membuka riwayat
            const chipWrap = document.createElement('div');
            chipWrap.id = 'admin-ak68-sec-banner';
            chipWrap.className = 'adm-sec68-mini-bar no-print';
            chipWrap.innerHTML = `
                <span>🛡️ <strong>Rekam Keamanan Akun Kepsek:</strong> ${alerts.length} catatan tersimpan (semua sudah dibaca).</span>
                <button type="button" class="btn-sm btn-soft-neutral" onclick="ksAkunAdminToggleHistory(true)">
                    📜 Lihat Riwayat
                </button>
            `;
            main.prepend(chipWrap);
            return;
        }

        const banner = document.createElement('section');
        banner.id = 'admin-ak68-sec-banner';
        banner.className = 'adm-sec68-banner no-print';
        banner.innerHTML = `
            <div class="adm-sec68-head">
                <div>
                    <strong>🔐 Notifikasi Keamanan & Pembaruan Akun Kepala Sekolah (${unread.length} Baru)</strong>
                    <span>Setiap penggantian password maupun tiket bantuan Kepala Sekolah terekam otomatis di sini.</span>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    ${unread.length > 0 ? `
                        <button type="button" class="btn-sm btn-soft-success" onclick="ksAkunAdminMarkAllRead()">
                            ✓ Tandai Semua Dibaca
                        </button>
                    ` : ''}
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="ksAkunAdminToggleHistory(${!showHist})">
                        ${showHist ? 'Sembunyikan yang Sudah Dibaca' : `📜 Semua Riwayat (${alerts.length})`}
                    </button>
                </div>
            </div>

            <div class="adm-sec68-list">
                ${listToShow.map(a => {
                    const isPw = a.type === 'password_change';
                    const isRevealed = Boolean(window._ksAkunState.revealedAlertIds[a.id]);
                    return `
                        <div class="adm-sec68-item ${a.read ? 'is-read' : 'is-unread'}">
                            <div style="flex:1; min-width:220px;">
                                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-bottom:3px;">
                                    <span class="${a.read ? 'ks-group-chip' : 'ks-dev-pill'}">
                                        ${a.read ? '✓ Dibaca' : (isPw ? '🔑 Ganti Password' : '📩 Pesan Kepsek')}
                                    </span>
                                    <strong>${akEsc(a.userName)}</strong>
                                    <span class="siswa-cell-sub">— ${akEsc(a.schoolName)}</span>
                                </div>

                                ${isPw ? `
                                    <div class="siswa-cell-sub" style="color:#1e293b;">
                                        Username: <code class="ks-sp56-code-badge">${akEsc(a.username)}</code>
                                        • Sandi Baru:
                                        <code class="ks-sp56-code-badge">${isRevealed ? akEsc(a.newPasswordRef || '-') : '••••••••'}</code>
                                        <button type="button" class="ks-sr61-copy-mini" title="Intip/Sembunyikan Sandi (Khusus Admin)"
                                            onclick="ksAkunAdminToggleReveal('${akEsc(a.id)}')">${isRevealed ? '🙈' : '👁️'}</button>
                                    </div>
                                ` : `
                                    <div style="font-size:0.82rem; color:#0f172a; margin-top:2px;">
                                        <strong>${akEsc(a.subject || 'Laporan Kendala')}:</strong> ${akEsc(a.message || '')}
                                    </div>
                                `}

                                <div class="siswa-cell-sub" style="margin-top:3px;">
                                    🕒 ${akEsc(akFormatWaktu(a.timestamp))} • 💻 ${akEsc(a.device || '-')}
                                </div>
                            </div>

                            ${!a.read ? `
                                <button type="button" class="btn-sm btn-soft-primary" onclick="ksAkunAdminMarkRead('${akEsc(a.id)}')">
                                    ✓ Dibaca
                                </button>
                            ` : ''}
                        </div>
                    `;
                }).join('')}
            </div>
        `;
        main.prepend(banner);
    } catch (err) {
        console.error('[Tahap 68 - Notifikasi Keamanan Panel Admin]', err);
    }
}
window.sisipkanNotifikasiKeamananDiPanelAdmin = sisipkanNotifikasiKeamananDiPanelAdmin;

function ksAkunAdminToggleReveal(alertId) {
    window._ksAkunState.revealedAlertIds[alertId] = !window._ksAkunState.revealedAlertIds[alertId];
    sisipkanNotifikasiKeamananDiPanelAdmin();
}

function ksAkunAdminToggleHistory(flag) {
    window._ksAkunState.showAdminAlertHistory = Boolean(flag);
    sisipkanNotifikasiKeamananDiPanelAdmin();
}

function ksAkunAdminMarkRead(alertId) {
    const list = ksAkunGetAdminSecurityAlerts();
    const target = list.find(a => a.id === alertId);
    if (target) {
        target.read = true;
        target.readAt = new Date().toISOString();
        ksAkunSaveAdminSecurityAlerts(list);
    }
    sisipkanNotifikasiKeamananDiPanelAdmin();
}

function ksAkunAdminMarkAllRead() {
    const list = ksAkunGetAdminSecurityAlerts();
    const nowIso = new Date().toISOString();
    list.forEach(a => {
        if (!a.read) { a.read = true; a.readAt = nowIso; }
    });
    ksAkunSaveAdminSecurityAlerts(list);
    if (typeof showToast === 'function') showToast('✓ Semua notifikasi keamanan ditandai sudah dibaca.', 'success');
    sisipkanNotifikasiKeamananDiPanelAdmin();
}

// =========================================================
// 9. NAVIGASI, REFRESH & REGISTRASI ROUTER (13 / 13 MODUL AKTIF)
// =========================================================
function ksAkunSwitchTab(tabId) {
    window._ksAkunState.activeTab = tabId;
    window._ksAkunState.editProfil = false;
    ksAkunRefreshUI();
}
window.ksAkunSwitchTab = ksAkunSwitchTab;

function ksAkunRefreshUI() {
    const root = document.getElementById('ks-akun-root');
    if (!root || !window._ksAkunLastCtx) return;
    const { sess, ctx } = window._ksAkunLastCtx;
    root.innerHTML = ksAkunBuildFullHTML(sess, ctx);
}
window.ksAkunRefreshUI = ksAkunRefreshUI;

function ksAkunRenderPage(sess, ctx) {
    window._ksAkunLastCtx = { sess, ctx };
    window._ksAkunState.editProfil = false;
    window._ksAkunState.pendingAvatarDataUrl = null;
    return `<div id="ks-akun-root">${ksAkunBuildFullHTML(sess, ctx)}</div>`;
}

// Daftarkan seluruh alias rute Pengaturan Akun agar modul 13/13 menyala hijau di sidebar
window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};
window.KEPSEK_PAGE_RENDERERS['/kepsek/pengaturan-akun'] = ksAkunRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/akun'] = ksAkunRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/pengaturan'] = ksAkunRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/profil-akun'] = ksAkunRenderPage;

window.addEventListener('hashchange', () => {
    setTimeout(() => {
        terapkanAvatarKepsekDiSidebar();
        sisipkanNotifikasiKeamananDiPanelAdmin();
    }, 340);
});

window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        terapkanAvatarKepsekDiSidebar();
        sisipkanNotifikasiKeamananDiPanelAdmin();
    }, 360);
});