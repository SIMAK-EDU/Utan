/* =========================================================
   TAHAP 65: 2 LINK TERPISAH SINKRON & INTEGRASI DASHBOARD GURU
   - LINK 1 (#/rapat-hadir/:token[/:meetingId]):
     LOGIN USERNAME & PASSWORD GURU -> PRESENSI 1-KLIK HADIR
   - LINK 2 (#/rapat-notulis/:token):
     PORTAL KOLABORASI NOTULIS & RAPAT DADAKAN (KEPSEK / GURU)
   - DASHBOARD GURU (#/guru/dashboard):
     PITA RAPAT HARI INI (1-KLIK HADIR) + PITA TINDAK LANJUT RAPAT
   ========================================================= */

window._ksRp65State = {
    hadirSelectedMeetingId: '',
    notulisActiveTab: 'jadwal', // 'jadwal' | 'ruang' | 'tindaklanjut'
    notulisCtx: null
};

// =========================================================
// 1. HELPER RESOLUSI TOKEN, AUTENTIKASI USERNAME/PASSWORD & SESI
// =========================================================
function rp65GetHashPath() {
    return window.location.hash.replace(/^#/, '').split('?')[0] || '/';
}

function rp65IsReadOnlyMonitor() {
    return typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive();
}

function rp65SessionKey(kind, schoolId) {
    return `edusmart_rp65_auth_${kind}_${schoolId}`;
}

function rp65GetPortalAuth(kind, schoolId) {
    try {
        const raw = sessionStorage.getItem(rp65SessionKey(kind, schoolId));
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

function rp65SetPortalAuth(kind, schoolId, authObj) {
    try {
        if (!authObj) sessionStorage.removeItem(rp65SessionKey(kind, schoolId));
        else sessionStorage.setItem(rp65SessionKey(kind, schoolId), JSON.stringify(authObj));
    } catch (e) {}
}

function rp65ResolveSchoolByToken(rawToken, kind = 'hadir') {
    if (typeof initTenantAndMapelCore === 'function') initTenantAndMapelCore();
    const clean = decodeURIComponent(String(rawToken || '').trim()).replace(/\/+$/, '');
    if (!clean) return null;

    const schools = typeof getDaftarSekolahTerdaftar === 'function' ? getDaftarSekolahTerdaftar() : [];
    const school = schools.find(s =>
        typeof ksRapatBuildToken === 'function' &&
        ksRapatBuildToken(s.id, kind).toLowerCase() === clean.toLowerCase()
    );
    if (!school) return null;

    const classes = typeof getDaftarKelasTerdaftar === 'function' ? getDaftarKelasTerdaftar(school.id) : [];
    return {
        token: ksRapatBuildToken(school.id, kind),
        school,
        classes
    };
}

function rp65GetActiveMainSession() {
    if (typeof getSesiAktifAdminSafe === 'function') return getSesiAktifAdminSafe();
    if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') return EduDB.getRaw('session', null);
    return null;
}

function rp65VerifySchoolAccount(schoolId, username, password) {
    const uname = String(username || '').trim().toLowerCase();
    const pass = String(password || '');
    if (!uname || !pass) return { ok: false, message: 'Username dan password wajib diisi.' };

    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const user = users.find(u =>
        u.schoolId === schoolId &&
        (u.role === 'guru' || u.role === 'kepsek') &&
        String(u.username || '').trim().toLowerCase() === uname &&
        String(u.password || '') === pass
    );

    if (!user) {
        return { ok: false, message: 'Username atau password tidak cocok dengan akun sekolah ini.' };
    }
    if (user.status === 'nonaktif' || user.status === 'pending') {
        return { ok: false, message: 'Akun Anda belum aktif atau sedang dinonaktifkan.' };
    }

    const classes = typeof getDaftarKelasTerdaftar === 'function' ? getDaftarKelasTerdaftar(schoolId) : [];
    let tugas = user.role === 'kepsek' ? 'Kepala Sekolah' : (user.subRole || 'Guru');
    if (user.role === 'guru') {
        if (user.subRole === 'Guru Mapel') {
            tugas = `Guru ${user.mapelDiampu || 'Mapel'}`;
        } else {
            const cls = classes.find(c => c.id === user.classId);
            tugas = cls ? `Wali ${cls.namaKelas}` : `Guru Kelas ${user.kelasDiampu || ''}`.trim();
        }
    }

    return {
        ok: true,
        auth: {
            userId: user.id,
            username: user.username,
            nama: user.nama,
            role: user.role,
            roleLabel: user.role === 'kepsek' ? 'Kepala Sekolah' : (user.subRole || 'Guru'),
            tugas,
            isKepsek: user.role === 'kepsek',
            at: new Date().toISOString()
        }
    };
}

function rp65AuthFromMainSession(sess, schoolId, allowAutoKepsek = false) {
    if (!sess || !sess.userId) return null;
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const u = users.find(x => x.id === sess.userId);
    const uSchoolId = sess.schoolId || u?.schoolId || '';
    if (uSchoolId && uSchoolId !== schoolId) return null;

    if (sess.role === 'guru') {
        const classes = typeof getDaftarKelasTerdaftar === 'function' ? getDaftarKelasTerdaftar(schoolId) : [];
        let tugas = sess.subRole || 'Guru';
        if (sess.subRole === 'Guru Mapel') tugas = `Guru ${sess.mapelDiampu || u?.mapelDiampu || 'Mapel'}`;
        else {
            const cls = classes.find(c => c.id === (sess.classId || u?.classId));
            if (cls) tugas = `Wali ${cls.namaKelas}`;
        }
        return {
            userId: sess.userId,
            username: sess.username || u?.username || '',
            nama: sess.nama || u?.nama || 'Guru',
            role: 'guru',
            roleLabel: sess.subRole || 'Guru',
            tugas,
            isKepsek: false,
            fromMainSession: true
        };
    }

    if (allowAutoKepsek && sess.role === 'kepsek') {
        return {
            userId: sess.userId,
            username: sess.username || u?.username || '',
            nama: sess.nama || u?.nama || 'Kepala Sekolah',
            role: 'kepsek',
            roleLabel: 'Kepala Sekolah',
            tugas: 'Kepala Sekolah',
            isKepsek: true,
            fromMainSession: true
        };
    }
    return null;
}

function rp65BuildErrorPageHTML(title, desc) {
    return `
        <div class="ks-setor-shell">
            <div class="ks-setor-wrap" style="max-width:560px;">
                <section class="ks-placeholder-card" style="text-align:center; padding:36px 24px;">
                    <div style="font-size:2.4rem; margin-bottom:10px;">🗓️</div>
                    <h2 style="margin:0 0 8px;">${rpEsc(title)}</h2>
                    <p style="color:#64748b; margin:0 auto 18px; line-height:1.55;">${rpEsc(desc)}</p>
                    <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/'">
                        ← Kembali ke Halaman Utama
                    </button>
                </section>
            </div>
        </div>
    `;
}

// =========================================================
// 2. LINK 1: PORTAL PRESENSI 1-KLIK RAPAT (#/rapat-hadir/:token[/:meetingId])
// =========================================================
function renderPortalPresensiRapat(token, preMeetingId = '') {
    const appEl = document.getElementById('app');
    if (!appEl) return false;

    const resolved = rp65ResolveSchoolByToken(token, 'hadir');
    if (!resolved) {
        appEl.innerHTML = rp65BuildErrorPageHTML('Tautan Presensi Rapat Tidak Valid', 'Link daftar hadir rapat tidak ditemukan. Minta tautan terbaru dari Kepala Sekolah atau grup sekolah.');
        return true;
    }

    if (preMeetingId) {
        window._ksRp65State.hadirSelectedMeetingId = decodeURIComponent(preMeetingId);
    }

    const mainSess = rp65GetActiveMainSession();
    const isMainKepsek = mainSess?.role === 'kepsek';
    const isMainGuru = mainSess?.role === 'guru';

    const backAction = isMainKepsek
        ? `ksNavigate('/kepsek/rapat-agenda')`
        : (isMainGuru ? `navigateTo('/guru/dashboard')` : `window.location.hash='#/'`);
    const backLabel = isMainKepsek
        ? '← Kembali ke Rapat Kepsek'
        : (isMainGuru ? '← Kembali ke Dashboard Guru' : '← Halaman Login');

    // Prioritaskan sesi portal tersimpan; bila guru sudah login di browser yang sama, langsung masuk otomatis
    let auth = rp65GetPortalAuth('hadir', resolved.school.id);
    if (!auth) {
        auth = rp65AuthFromMainSession(mainSess, resolved.school.id, false);
    }

    const store = ksRapatGetSchoolStore(resolved.school.id);
    const activeMeetings = [...(store.meetings || [])]
        .filter(m => m.status !== 'dibatalkan')
        .sort((a, b) => {
            const aLive = a.status === 'berlangsung' ? 0 : (a.tanggal === rpTodayStr() ? 1 : 2);
            const bLive = b.status === 'berlangsung' ? 0 : (b.tanggal === rpTodayStr() ? 1 : 2);
            if (aLive !== bLive) return aLive - bLive;
            return String(b.tanggal || '').localeCompare(String(a.tanggal || ''));
        });

    const targetMt = (window._ksRp65State.hadirSelectedMeetingId && activeMeetings.find(m => m.id === window._ksRp65State.hadirSelectedMeetingId))
        || activeMeetings[0]
        || null;

    // A. HALAMAN LOGIN USERNAME & PASSWORD GURU (BILA BELUM TEROTENTIKASI)
    if (!auth) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <header class="ks-setor-topbar">
                    <div class="ks-setor-topbar-inner">
                        <div class="ks-setor-brand">
                            <span class="ks-brand-badge">✅</span>
                            <div>
                                <strong>Presensi Mandiri Rapat Sekolah</strong>
                                <span>${rpEsc(resolved.school.nama)} • NPSN ${rpEsc(resolved.school.npsn)}</span>
                            </div>
                        </div>
                        <button type="button" class="ks-btn-outline" onclick="${backAction}">${backLabel}</button>
                    </div>
                </header>

                <main class="ks-setor-wrap" style="max-width:520px;">
                    <section class="ks-pf-card ks-keu60-pin-card">
                        <div style="text-align:center; margin-bottom:16px;">
                            <div class="ks-keu60-pin-ico">✅</div>
                            <span class="ks-pf-lock-badge is-locked">DAFTAR HADIR RAPAT BERBASIS AKUN</span>
                            <h2 style="margin:8px 0 5px; font-size:1.22rem; color:#0f172a;">Login Guru untuk Klik Hadir</h2>
                            <p style="margin:0; font-size:0.82rem; color:#475569;">
                                ${targetMt
                                    ? `Rapat aktif: <strong>${rpEsc(targetMt.judul)}</strong> (${rpEsc(rpFormatTanggal(targetMt.tanggal))})`
                                    : `Masuk menggunakan username & password akun guru ${rpEsc(resolved.school.nama)}.`}
                            </p>
                        </div>

                        <form onsubmit="ksRp65LoginPortal(event, 'hadir', '${rpEsc(resolved.school.id)}', '${rpEsc(resolved.token)}')">
                            <div class="form-group">
                                <label for="rp65-login-user">Username Akun Guru / GTK *</label>
                                <input type="text" id="rp65-login-user" class="form-control" placeholder="Masukkan username Anda" autocomplete="username" required autofocus>
                            </div>
                            <div class="form-group">
                                <label for="rp65-login-pass">Password *</label>
                                <input type="password" id="rp65-login-pass" class="form-control" placeholder="Masukkan password Anda" autocomplete="current-password" required>
                            </div>
                            <button type="submit" class="ks-btn-primary" style="width:100%; padding:10px;">
                                🔓 Masuk & Isi Kehadiran Rapat
                            </button>
                        </form>

                        ${isMainKepsek ? `
                            <div class="ks-keu60-kepsek-bypass">
                                <p>👁️ <strong>Anda sedang login sebagai Kepala Sekolah.</strong> Masukkan username & password salah satu guru di atas untuk menguji presensi 1-klik, atau masuk langsung dengan akun Anda:</p>
                                <button type="button" class="btn-sm btn-soft-primary" style="width:100%; padding:8px;"
                                    onclick="ksRp65MasukCepatKepsek('hadir', '${rpEsc(resolved.school.id)}', '${rpEsc(resolved.token)}')">
                                    🏛️ Masuk sebagai Kepala Sekolah
                                </button>
                            </div>
                        ` : ''}
                    </section>
                </main>
            </div>
        `;
        window.scrollTo({ top: 0, behavior: 'instant' });
        return true;
    }

    // B. LAYAR PRESENSI 1-KLIK RAPAT (SUDAH LOGIN)
    const isReadOnly = rp65IsReadOnlyMonitor();
    const staffList = ksRapatGetStaffOptions({ school: resolved.school, classes: resolved.classes });
    const totalGuru = staffList.length;

    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar no-print">
                <div class="ks-setor-topbar-inner">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge">✅</span>
                        <div>
                            <strong>Presensi Rapat — ${rpEsc(auth.nama)}</strong>
                            <span>${rpEsc(resolved.school.nama)} • ${rpEsc(auth.tugas)}</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                        <button type="button" class="btn-sm btn-soft-neutral"
                            onclick="ksRp65LogoutPortal('hadir', '${rpEsc(resolved.school.id)}', '${rpEsc(resolved.token)}')">
                            🔄 Ganti Akun
                        </button>
                        <button type="button" class="ks-btn-outline" onclick="${backAction}">${backLabel}</button>
                    </div>
                </div>
            </header>

            <main class="ks-setor-wrap" style="max-width:780px;">
                ${isReadOnly ? `
                    <div class="ks-att-cross-alert" style="margin-bottom:14px;">
                        🔒 Mode Pemantauan Kepala Sekolah (Hanya Lihat): Tombol presensi dinonaktifkan.
                    </div>
                ` : ''}

                ${activeMeetings.length === 0 ? `
                    <section class="ks-pf-card">
                        <div class="ks-pf-empty-box" style="padding:32px;">
                            Belum ada jadwal rapat aktif di <strong>${rpEsc(resolved.school.nama)}</strong> saat ini.
                        </div>
                    </section>
                ` : `
                    ${activeMeetings.length > 1 ? `
                        <section class="ks-pf-card" style="margin-bottom:14px; padding:14px 16px;">
                            <div class="siswa-cell-sub" style="font-weight:800; color:#334155; margin-bottom:8px;">
                                📌 Pilih Rapat (${activeMeetings.length} Rapat Tersedia):
                            </div>
                            <div class="ks-sup47-teacher-pills">
                                ${activeMeetings.slice(0, 8).map(m => {
                                    const isSel = targetMt && m.id === targetMt.id;
                                    const myRec = m.attendance?.[auth.userId];
                                    return `
                                        <button type="button" class="ks-sup47-tpill ${isSel ? 'active' : ''}"
                                            onclick="ksRp65PilihMeetingHadir('${rpEsc(resolved.token)}', '${rpEsc(m.id)}')">
                                            <strong>${m.isDadakan ? '⚡ ' : ''}${rpEsc(m.judul)}</strong>
                                            <small>${rpEsc(rpFormatTanggal(m.tanggal))} • ${rpEsc(m.jamMulai || '')}</small>
                                            <div class="ks-sup47-tpill-tags">
                                                <span class="${myRec?.status === 'hadir' ? 'ok' : ''}">
                                                    ${myRec?.status ? (KS_RP64_ATT_STATUS[myRec.status]?.ico + ' ' + KS_RP64_ATT_STATUS[myRec.status]?.short) : '○ Belum Presensi'}
                                                </span>
                                            </div>
                                        </button>
                                    `;
                                }).join('')}
                            </div>
                        </section>
                    ` : ''}

                    ${targetMt ? rp65BuildSingleMeetingCheckInCard(targetMt, auth, resolved, totalGuru, isReadOnly) : ''}
                `}
            </main>
        </div>
    `;

    return true;
}

function rp65BuildSingleMeetingCheckInCard(mt, auth, resolved, totalGuru, isReadOnly) {
    const myRec = mt.attendance?.[auth.userId] || null;
    const mySt = myRec?.status || '';
    const stM = KS_RAPAT_STATUS[mt.status] || KS_RAPAT_STATUS.terjadwal;
    const attStats = ksRapatCountAttended(mt);
    const kuorumPct = totalGuru > 0 ? Math.min(100, Math.round((attStats.hadirGuru / totalGuru) * 100)) : 100;

    return `
        <section class="ks-pf-card ks-rp65-checkin-card">
            <div class="ks-gtk-name-row" style="margin-bottom:8px;">
                <span class="ks-rp63-st-pill ${stM.cls}">${stM.ico} ${stM.label}</span>
                ${mt.isDadakan ? `<span class="ks-pk49-prio-pill">⚡ Rapat Dadakan</span>` : ''}
                <span class="ks-group-chip">${rpEsc(mt.kategori)}</span>
            </div>

            <h2 style="margin:0 0 6px; font-size:1.3rem; color:#0f172a;">${rpEsc(mt.judul)}</h2>
            <div class="ks-pf-sj-meta" style="margin-bottom:14px;">
                <span>📅 <strong>${rpEsc(rpFormatTanggal(mt.tanggal))}</strong></span>
                <span>🕒 <strong>${rpEsc(mt.jamMulai)}${mt.jamSelesai ? ' – ' + rpEsc(mt.jamSelesai) : ''}</strong></span>
                <span>📍 <strong>${rpEsc(mt.lokasi || 'Ruang Guru')}</strong></span>
                <span>👥 Kuorum: <strong>${attStats.total}${totalGuru > 0 ? '/' + totalGuru : ''} Hadir (${kuorumPct}%)</strong></span>
            </div>

            ${mt.agendaBahasan ? `
                <div class="ks-pf-subbox" style="margin-top:0; margin-bottom:14px;">
                    <div class="ks-pf-subbox-title" style="margin-bottom:4px;">📋 Pokok Bahasan Rapat</div>
                    <p style="margin:0; font-size:0.84rem; color:#334155; line-height:1.5;">${rpEsc(mt.agendaBahasan)}</p>
                </div>
            ` : ''}

            ${mySt === 'hadir' ? `
                <div class="ks-rp65-confirmed-box">
                    <div class="ks-rp65-conf-ico">✅</div>
                    <div>
                        <strong>Kehadiran Anda Sudah Tercatat!</strong>
                        <p>
                            Nama: <strong>${rpEsc(auth.nama)}</strong> • Status: <strong>Hadir</strong> •
                            Pukul <strong>${rpEsc(myRec.waktu || '-')}</strong> (${myRec.bySelf ? '📱 Presensi Mandiri' : '✍️ Dicatat Notulis'}).
                            Data langsung tersinkron ke Daftar Hadir Portal Kepala Sekolah.
                        </p>
                    </div>
                </div>
            ` : `
                <div class="ks-rp65-cta-wrap">
                    <button type="button" class="ks-rp65-big-hadir-btn" ${isReadOnly ? 'disabled' : ''}
                        onclick="ksRp65SubmitPresensiMandiri('${rpEsc(resolved.school.id)}', '${rpEsc(resolved.token)}', '${rpEsc(mt.id)}', 'hadir')">
                        ✅ KLIK HADIR SEKARANG
                        <small>Mencatat kehadiran atas nama ${rpEsc(auth.nama)} pada pukul ${rpNowTimeStr(0)}</small>
                    </button>
                </div>
            `}

            <!-- Opsi Keterangan Bila Berhalangan (Izin / Dinas Luar / Sakit) -->
            <div class="ks-rp65-alt-box">
                <div style="font-size:0.79rem; font-weight:800; color:#475569; margin-bottom:8px;">
                    ${mySt === 'hadir' ? 'Perlu memperbarui status atau menambah catatan?' : 'Berhalangan hadir? Pilih status & tulis keterangan singkat:'}
                </div>
                <input type="text" id="rp65-att-note" class="form-control" style="margin-bottom:9px; font-size:0.82rem;"
                    placeholder="Catatan singkat (opsional, misal: Mengikuti pelatihan / izin keluarga / hadir tepat waktu)"
                    value="${rpEsc(myRec?.catatan || '')}" ${isReadOnly ? 'disabled' : ''}>
                <div style="display:flex; gap:7px; flex-wrap:wrap;">
                    ${mySt !== 'hadir' ? '' : `
                        <button type="button" class="btn-sm btn-soft-success" ${isReadOnly ? 'disabled' : ''}
                            onclick="ksRp65SubmitPresensiMandiri('${rpEsc(resolved.school.id)}', '${rpEsc(resolved.token)}', '${rpEsc(mt.id)}', 'hadir')">
                            💾 Simpan Catatan Hadir
                        </button>
                    `}
                    <button type="button" class="btn-sm btn-soft-primary ${mySt === 'izin' ? 'is-picked' : ''}" ${isReadOnly ? 'disabled' : ''}
                        onclick="ksRp65SubmitPresensiMandiri('${rpEsc(resolved.school.id)}', '${rpEsc(resolved.token)}', '${rpEsc(mt.id)}', 'izin')">
                        📝 Izin
                    </button>
                    <button type="button" class="btn-sm btn-soft-neutral ${mySt === 'dl' ? 'is-picked' : ''}" ${isReadOnly ? 'disabled' : ''}
                        onclick="ksRp65SubmitPresensiMandiri('${rpEsc(resolved.school.id)}', '${rpEsc(resolved.token)}', '${rpEsc(mt.id)}', 'dl')">
                        🚗 Dinas Luar
                    </button>
                    <button type="button" class="btn-sm btn-soft-neutral ${mySt === 'sakit' ? 'is-picked' : ''}" ${isReadOnly ? 'disabled' : ''}
                        onclick="ksRp65SubmitPresensiMandiri('${rpEsc(resolved.school.id)}', '${rpEsc(resolved.token)}', '${rpEsc(mt.id)}', 'sakit')">
                        🤒 Sakit
                    </button>
                </div>
            </div>
        </section>
    `;
}

function ksRp65PilihMeetingHadir(token, meetingId) {
    window._ksRp65State.hadirSelectedMeetingId = meetingId;
    renderPortalPresensiRapat(token, meetingId);
}

function ksRp65SubmitPresensiMandiri(schoolId, token, meetingId, statusCode) {
    if (rp65IsReadOnlyMonitor()) {
        if (typeof ksMonitorNotifyBlocked === 'function') ksMonitorNotifyBlocked();
        return;
    }

    const mainSess = rp65GetActiveMainSession();
    const auth = rp65GetPortalAuth('hadir', schoolId) || rp65AuthFromMainSession(mainSess, schoolId, true);
    if (!auth) return;

    const store = ksRapatGetSchoolStore(schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;
    if (!mt.attendance || typeof mt.attendance !== 'object') mt.attendance = {};

    const catatan = (document.getElementById('rp65-att-note')?.value || '').trim();
    const nowTime = rpNowTimeStr(0);
    const nowIso = new Date().toISOString();

    mt.attendance[auth.userId] = {
        userId:    auth.userId,
        nama:      auth.nama,
        tugas:     auth.tugas || auth.roleLabel,
        status:    statusCode,
        waktu:     nowTime,
        catatan,
        bySelf:    true,
        updatedAt: nowIso
    };
    mt.updatedAt = nowIso;
    ksRapatSaveSchoolStore(schoolId, store);

    if (auth.role === 'guru' && typeof gtkLogRecordActivity === 'function') {
        gtkLogRecordActivity(
            schoolId, auth.userId, auth.nama, auth.roleLabel || 'Guru',
            `Presensi Mandiri Rapat (${(KS_RP64_ATT_STATUS[statusCode]?.label || statusCode)})`,
            'Rapat & Agenda Sekolah',
            mt.judul
        );
    }

    if (typeof showToast === 'function') {
        const meta = KS_RP64_ATT_STATUS[statusCode] || KS_RP64_ATT_STATUS.hadir;
        showToast(`${meta.ico} Status "${meta.label}" untuk "${mt.judul}" tercatat pukul ${nowTime} dan tersinkron ke Portal Kepala Sekolah!`, 'success');
    }
    renderPortalPresensiRapat(token, meetingId);
}

// =========================================================
// 3. LINK 2: PORTAL KOLABORASI NOTULIS & RAPAT DADAKAN (#/rapat-notulis/:token)
// =========================================================
function renderPortalNotulisRapat(token) {
    const appEl = document.getElementById('app');
    if (!appEl) return false;

    const resolved = rp65ResolveSchoolByToken(token, 'notulis');
    if (!resolved) {
        appEl.innerHTML = rp65BuildErrorPageHTML('Tautan Ruang Notulis Tidak Valid', 'Link ruang kolaborasi rapat & notulis tidak ditemukan. Hubungi Kepala Sekolah untuk mendapatkan tautan terbaru.');
        return true;
    }

    const mainSess = rp65GetActiveMainSession();
    const isMainKepsek = mainSess?.role === 'kepsek';
    const isMainGuru = mainSess?.role === 'guru';

    const backAction = isMainKepsek
        ? `ksNavigate('/kepsek/rapat-agenda')`
        : (isMainGuru ? `navigateTo('/guru/dashboard')` : `window.location.hash='#/'`);
    const backLabel = isMainKepsek
        ? '← Kembali ke Rapat Kepsek'
        : (isMainGuru ? '← Kembali ke Dashboard Guru' : '← Halaman Login');

    let auth = rp65GetPortalAuth('notulis', resolved.school.id);
    if (!auth) {
        auth = rp65AuthFromMainSession(mainSess, resolved.school.id, true);
    }

    // A. HALAMAN LOGIN USERNAME & PASSWORD (KEPSEK / GURU NOTULIS)
    if (!auth) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <header class="ks-setor-topbar">
                    <div class="ks-setor-topbar-inner">
                        <div class="ks-setor-brand">
                            <span class="ks-brand-badge">📝</span>
                            <div>
                                <strong>Ruang Kolaborasi Notulis & Rapat Dadakan</strong>
                                <span>${rpEsc(resolved.school.nama)} • NPSN ${rpEsc(resolved.school.npsn)}</span>
                            </div>
                        </div>
                        <button type="button" class="ks-btn-outline" onclick="${backAction}">${backLabel}</button>
                    </div>
                </header>

                <main class="ks-setor-wrap" style="max-width:520px;">
                    <section class="ks-pf-card ks-keu60-pin-card">
                        <div style="text-align:center; margin-bottom:16px;">
                            <div class="ks-keu60-pin-ico">📝</div>
                            <span class="ks-pf-lock-badge is-locked">PORTAL NOTULIS & RAPAT DADAKAN</span>
                            <h2 style="margin:8px 0 5px; font-size:1.22rem; color:#0f172a;">Login Akun Kepsek / Guru</h2>
                            <p style="margin:0; font-size:0.82rem; color:#475569;">
                                Masuk dengan username & password akun sekolah untuk menambah <strong>Rapat Dadakan</strong>, mengisi <strong>Agenda Kepsek, Daftar Hadir, Notulen, Keputusan & Tindak Lanjut</strong>.
                            </p>
                        </div>

                        <form onsubmit="ksRp65LoginPortal(event, 'notulis', '${rpEsc(resolved.school.id)}', '${rpEsc(resolved.token)}')">
                            <div class="form-group">
                                <label for="rp65-login-user">Username Akun Kepsek / Guru *</label>
                                <input type="text" id="rp65-login-user" class="form-control" placeholder="Masukkan username Anda" autocomplete="username" required autofocus>
                            </div>
                            <div class="form-group">
                                <label for="rp65-login-pass">Password *</label>
                                <input type="password" id="rp65-login-pass" class="form-control" placeholder="Masukkan password Anda" autocomplete="current-password" required>
                            </div>
                            <button type="submit" class="ks-btn-primary" style="width:100%; padding:10px;">
                                🔓 Buka Ruang Kolaborasi Rapat
                            </button>
                        </form>
                    </section>
                </main>
            </div>
        `;
        window.scrollTo({ top: 0, behavior: 'instant' });
        return true;
    }

    // B. RUANG KERJA KOLABORASI NOTULIS TEROTENTIKASI
    const extCtx = { school: resolved.school, classes: resolved.classes };
    const store = ksRapatGetSchoolStore(resolved.school.id);
    const st = window._ksRp65State;

    const actorOverride = {
        schoolId: resolved.school.id,
        school: resolved.school,
        classes: resolved.classes,
        actorName: auth.nama,
        actorRole: auth.roleLabel,
        isKepsek: Boolean(auth.isKepsek),
        sess: { nama: auth.nama, role: auth.role },
        ctx: extCtx,
        modalRootId: 'ks-rp65-ext-modal-root',
        refreshFn: () => renderPortalNotulisRapat(resolved.token),
        switchToRuangFn: (mtId) => {
            if (window._ksRp64State) window._ksRp64State.selectedMeetingId = mtId;
            window._ksRp65State.notulisActiveTab = 'ruang';
            renderPortalNotulisRapat(resolved.token);
        }
    };
    window._ksRp65State.notulisCtx = { resolved, auth, actorOverride };

    let tabBodyHTML = '';
    if (st.notulisActiveTab === 'ruang' && typeof ksRp64BuildTabRuangHTML === 'function') {
        tabBodyHTML = ksRp64BuildTabRuangHTML(actorOverride.sess, extCtx, store, actorOverride);
    } else if (st.notulisActiveTab === 'tindaklanjut' && typeof ksRp64BuildTabTindakLanjutHTML === 'function') {
        tabBodyHTML = ksRp64BuildTabTindakLanjutHTML(actorOverride.sess, extCtx, store, actorOverride);
    } else {
        tabBodyHTML = rp65BuildNotulisJadwalTabHTML(resolved, store);
    }

    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar no-print">
                <div class="ks-setor-topbar-inner">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge">📝</span>
                        <div>
                            <strong>Ruang Notulis & Rapat Dadakan — ${rpEsc(auth.nama)}</strong>
                            <span>${rpEsc(resolved.school.nama)} • ${rpEsc(auth.roleLabel)}</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                        <button type="button" class="ks-rp63-dadakan-btn" style="padding:6px 12px; font-size:0.78rem;"
                            onclick="ksRp65NotulisBukaModalRapat('', true)">
                            ⚡ + Rapat Dadakan
                        </button>
                        <button type="button" class="btn-sm btn-soft-neutral"
                            onclick="ksRp65LogoutPortal('notulis', '${rpEsc(resolved.school.id)}', '${rpEsc(resolved.token)}')">
                            🔄 Ganti Akun
                        </button>
                        <button type="button" class="ks-btn-outline" onclick="${backAction}">${backLabel}</button>
                    </div>
                </div>
            </header>

            <main class="ks-setor-wrap" style="max-width:1160px;">
                <div class="ks-kur44-clean-banner no-print" style="margin-bottom:14px;">
                    🔄 <strong>Sinkron Real-Time ke Portal Kepala Sekolah:</strong> Setiap rapat dadakan, agenda Kepala Sekolah, daftar hadir, notulen, keputusan, dan tindak lanjut yang Anda catat di sini langsung tampil otomatis pada halaman <strong>Rapat & Agenda Sekolah</strong>.
                </div>

                <nav class="ks-gtk-tabs no-print" role="tablist">
                    <button type="button" class="ks-gtk-tab-btn ${st.notulisActiveTab === 'jadwal' ? 'active' : ''}"
                        onclick="ksRp65SwitchNotulisTab('jadwal', '${rpEsc(resolved.token)}')">
                        <span>🗓️ Jadwal Rapat & Agenda Kepsek</span>
                        <em class="ks-gtk-tab-badge">${(store.meetings || []).length}</em>
                    </button>
                    <button type="button" class="ks-gtk-tab-btn ${st.notulisActiveTab === 'ruang' ? 'active' : ''}"
                        onclick="ksRp65SwitchNotulisTab('ruang', '${rpEsc(resolved.token)}')">
                        <span>📝 Ruang Rapat (Hadir, Notulen & Keputusan)</span>
                    </button>
                    <button type="button" class="ks-gtk-tab-btn ${st.notulisActiveTab === 'tindaklanjut' ? 'active' : ''}"
                        onclick="ksRp65SwitchNotulisTab('tindaklanjut', '${rpEsc(resolved.token)}')">
                        <span>🚀 Tindak Lanjut & Cetak Paket</span>
                    </button>
                </nav>

                <div>${tabBodyHTML}</div>
            </main>
        </div>
        <div id="ks-rp65-ext-modal-root"></div>
    `;

    return true;
}

function rp65BuildNotulisJadwalTabHTML(resolved, store) {
    const meetings = [...(store.meetings || [])].sort(
        (a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.jamMulai || '').localeCompare(String(a.jamMulai || ''))
    );
    const agendas = [...(store.kepsekAgendas || [])].sort(
        (a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.jamMulai || '').localeCompare(String(a.jamMulai || ''))
    );

    return `
        <!-- Bagian 1: Jadwal Rapat & Tambah Rapat Dadakan -->
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🗓️ Jadwal Rapat & Rapat Dadakan (${meetings.length})</h3>
                    </div>
                    <p>Tambahkan jadwal rapat dadakan atau terencana, bagikan link presensi WA ke guru, lalu klik <strong>📝 Isi Notulen & Hadir</strong>.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-outline" style="border-color:#f59e0b; color:#b45309; background:#fffbeb;"
                        onclick="ksRp65NotulisBukaModalRapat('', true)">
                        ⚡ + Rapat Dadakan
                    </button>
                    <button type="button" class="ks-btn-primary" onclick="ksRp65NotulisBukaModalRapat('', false)">
                        + Jadwalkan Rapat
                    </button>
                </div>
            </div>

            ${meetings.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:24px;">
                    Belum ada jadwal rapat. Klik <strong>⚡ + Rapat Dadakan</strong> untuk langsung memulai rapat sekarang.
                </div>
            ` : `
                <div class="ks-mv54-finding-stack">
                    ${meetings.map(m => {
                        const stM = KS_RAPAT_STATUS[m.status] || KS_RAPAT_STATUS.terjadwal;
                        const att = ksRapatCountAttended(m);
                        const linkHadir = ksRapatBuildPortalUrl(resolved.school.id, 'hadir', m.id);
                        const waText = encodeURIComponent(
                            `Assalamualaikum/Salam Bapak/Ibu Guru ${resolved.school.nama},\n\n` +
                            `Undangan ${m.isDadakan ? '⚡ RAPAT DADAKAN' : 'Rapat Sekolah'}:\n` +
                            `📌 ${m.judul}\n📅 ${rpFormatTanggal(m.tanggal)} • 🕒 ${m.jamMulai}\n📍 ${m.lokasi || 'Ruang Guru'}\n\n` +
                            `Klik hadir (login akun guru):\n${linkHadir}`
                        );
                        return `
                            <article class="ks-rp63-card st-${stM.code} ${m.isDadakan ? 'is-fast' : ''}">
                                <div class="ks-pk49-card-head" style="margin-bottom:6px;">
                                    <div>
                                        <div class="ks-gtk-name-row">
                                            <span class="ks-rp63-st-pill ${stM.cls}">${stM.ico} ${stM.label}</span>
                                            ${m.isDadakan ? `<span class="ks-pk49-prio-pill">⚡ Dadakan</span>` : ''}
                                            <span class="ks-group-chip">${rpEsc(m.kategori)}</span>
                                        </div>
                                        <h4 style="margin:6px 0 3px; font-size:0.98rem;">${rpEsc(m.judul)}</h4>
                                        <div class="ks-gtk-subline">
                                            <span>📅 <strong>${rpEsc(rpFormatTanggal(m.tanggal))}</strong> (${rpEsc(m.jamMulai)}${m.jamSelesai ? '–' + rpEsc(m.jamSelesai) : ''})</span>
                                            <span>• 📍 ${rpEsc(m.lokasi || 'Ruang Guru')}</span>
                                            <span>• 👥 <strong>${att.total} Hadir</strong></span>
                                        </div>
                                    </div>
                                </div>
                                <div class="ks-gtk-card-foot" style="margin-top:8px;">
                                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="ksRapatSalinTeks('${encodeURIComponent(linkHadir)}', 'Link Hadir Rapat')">📋 Salin Link Hadir</button>
                                        <a class="btn-sm btn-soft-success" style="text-decoration:none;" href="https://wa.me/?text=${waText}" target="_blank" rel="noopener">💬 Undangan WA</a>
                                    </div>
                                    <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                        <button type="button" class="ks-btn-primary" style="padding:6px 12px; font-size:0.78rem;"
                                            onclick="ksRp65NotulisBukaRuang('${rpEsc(m.id)}')">📝 Isi Hadir, Notulen & Keputusan</button>
                                        <button type="button" class="btn-sm btn-soft-neutral"
                                            onclick="ksRp65NotulisBukaModalRapat('${rpEsc(m.id)}', false)">✏️ Edit</button>
                                    </div>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>

        <!-- Bagian 2: Agenda Kepala Sekolah (Dapat Diisi Kepsek / Guru Lain) -->
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row"><h3>📌 Agenda Kepala Sekolah (${agendas.length})</h3></div>
                    <p>Catat jadwal dinas luar, undangan rapat Korwil/Dinas, atau kunjungan agar langsung tampil pada Kalender Sekolah.</p>
                </div>
                <button type="button" class="ks-btn-primary" onclick="ksRp65NotulisBukaModalAgenda('')">
                    + Tambah Agenda Kepsek
                </button>
            </div>

            ${agendas.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:20px;">Belum ada catatan Agenda Kepala Sekolah.</div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:125px;">Tanggal & Jam</th>
                                <th>Agenda & Kategori</th>
                                <th style="width:145px;">Lokasi / Pihak</th>
                                <th style="width:110px;" class="col-center">Status</th>
                                <th style="width:115px;" class="col-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${agendas.map(a => `
                                <tr>
                                    <td>
                                        <strong>${rpEsc(rpFormatTanggal(a.tanggal))}</strong>
                                        <div class="siswa-cell-sub">🕒 ${rpEsc(a.jamMulai || '-')}${a.jamSelesai ? '–' + rpEsc(a.jamSelesai) : ''}</div>
                                    </td>
                                    <td>
                                        <strong>${rpEsc(a.judul)}</strong>
                                        <div class="siswa-cell-sub">${rpEsc(a.kategori)}${a.createdBy ? ' • Diisi: ' + rpEsc(a.createdBy) : ''}</div>
                                    </td>
                                    <td>${rpEsc(a.lokasi || '-')}${a.pihakTerkait ? `<div class="siswa-cell-sub">${rpEsc(a.pihakTerkait)}</div>` : ''}</td>
                                    <td class="col-center">
                                        <span class="ks-rp63-st-pill ${a.status === 'selesai' ? 'rp63-st-done' : 'rp63-st-plan'}">
                                            ${a.status === 'selesai' ? '✅ Selesai' : (a.status === 'ditunda' ? '⏳ Ditunda' : '🗓️ Terjadwal')}
                                        </span>
                                    </td>
                                    <td class="col-center">
                                        <div style="display:inline-flex; gap:4px;">
                                            ${a.status !== 'selesai' ? `<button type="button" class="btn-sm btn-soft-success" title="Selesai" onclick="ksRp65NotulisSelesaiAgenda('${rpEsc(a.id)}')">✓</button>` : ''}
                                            <button type="button" class="btn-sm btn-soft-primary" onclick="ksRp65NotulisBukaModalAgenda('${rpEsc(a.id)}')">✏️</button>
                                        </div>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </section>
    `;
}

// Aksi Login, Logout & Wrapper Modal Portal Notulis
function ksRp65LoginPortal(event, kind, schoolId, token) {
    event.preventDefault();
    const uname = document.getElementById('rp65-login-user')?.value || '';
    const pass = document.getElementById('rp65-login-pass')?.value || '';
    const res = rp65VerifySchoolAccount(schoolId, uname, pass);

    if (!res.ok) {
        if (typeof showToast === 'function') showToast('❌ ' + res.message, 'error');
        return;
    }

    rp65SetPortalAuth(kind, schoolId, res.auth);
    if (typeof showToast === 'function') showToast(`🔓 Selamat datang, ${res.auth.nama}!`, 'success');
    if (kind === 'notulis') renderPortalNotulisRapat(token);
    else renderPortalPresensiRapat(token, window._ksRp65State.hadirSelectedMeetingId);
}

function ksRp65MasukCepatKepsek(kind, schoolId, token) {
    const mainSess = rp65GetActiveMainSession();
    const auth = rp65AuthFromMainSession(mainSess, schoolId, true);
    if (!auth) return;
    rp65SetPortalAuth(kind, schoolId, auth);
    if (kind === 'notulis') renderPortalNotulisRapat(token);
    else renderPortalPresensiRapat(token, window._ksRp65State.hadirSelectedMeetingId);
}

function ksRp65LogoutPortal(kind, schoolId, token) {
    rp65SetPortalAuth(kind, schoolId, null);
    // Jika sesi utama bukan null dan user klik Ganti Akun, tampilkan form login dengan menandai bypass sementara
    const appEl = document.getElementById('app');
    if (typeof showToast === 'function') showToast('🔄 Silakan login dengan akun GTK lain.', 'info');
    if (kind === 'notulis') {
        const resolved = rp65ResolveSchoolByToken(token, 'notulis');
        if (resolved && appEl) {
            rp65RenderExplicitLoginScreen(appEl, 'notulis', resolved);
            return;
        }
    } else {
        const resolved = rp65ResolveSchoolByToken(token, 'hadir');
        if (resolved && appEl) {
            rp65RenderExplicitLoginScreen(appEl, 'hadir', resolved);
            return;
        }
    }
}

function rp65RenderExplicitLoginScreen(appEl, kind, resolved) {
    const isNotulis = kind === 'notulis';
    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar">
                <div class="ks-setor-topbar-inner">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge">${isNotulis ? '📝' : '✅'}</span>
                        <div>
                            <strong>${isNotulis ? 'Ruang Kolaborasi Notulis & Rapat Dadakan' : 'Presensi Mandiri Rapat Sekolah'}</strong>
                            <span>${rpEsc(resolved.school.nama)} • Ganti Akun</span>
                        </div>
                    </div>
                    <button type="button" class="ks-btn-outline" onclick="window.location.hash='#/'">← Halaman Utama</button>
                </div>
            </header>
            <main class="ks-setor-wrap" style="max-width:520px;">
                <section class="ks-pf-card ks-keu60-pin-card">
                    <div style="text-align:center; margin-bottom:16px;">
                        <div class="ks-keu60-pin-ico">${isNotulis ? '📝' : '✅'}</div>
                        <h2 style="margin:6px 0 4px; font-size:1.2rem;">Login Akun ${isNotulis ? 'Kepsek / Guru Notulis' : 'Guru / GTK'}</h2>
                        <p style="margin:0; font-size:0.82rem; color:#475569;">Masukkan username & password akun sekolah ${rpEsc(resolved.school.nama)}.</p>
                    </div>
                    <form onsubmit="ksRp65LoginPortal(event, '${kind}', '${rpEsc(resolved.school.id)}', '${rpEsc(resolved.token)}')">
                        <div class="form-group">
                            <label for="rp65-login-user">Username *</label>
                            <input type="text" id="rp65-login-user" class="form-control" required autofocus>
                        </div>
                        <div class="form-group">
                            <label for="rp65-login-pass">Password *</label>
                            <input type="password" id="rp65-login-pass" class="form-control" required>
                        </div>
                        <button type="submit" class="ks-btn-primary" style="width:100%; padding:10px;">🔓 Masuk Sekarang</button>
                    </form>
                </section>
            </main>
        </div>
    `;
}

function ksRp65SwitchNotulisTab(tabId, token) {
    window._ksRp65State.notulisActiveTab = tabId;
    renderPortalNotulisRapat(token);
}

function ksRp65NotulisBukaRuang(meetingId) {
    const ctxPack = window._ksRp65State.notulisCtx;
    if (!ctxPack) return;
    if (window._ksRp64State) window._ksRp64State.selectedMeetingId = meetingId;
    window._ksRp65State.notulisActiveTab = 'ruang';
    renderPortalNotulisRapat(ctxPack.resolved.token);
}

function ksRp65NotulisBukaModalRapat(editId, isDadakan) {
    const ctxPack = window._ksRp65State.notulisCtx;
    if (!ctxPack || typeof ksRapatBukaModalRapat !== 'function') return;
    ksRapatBukaModalRapat(editId, isDadakan, '', ctxPack.actorOverride);
}

function ksRp65NotulisBukaModalAgenda(editId) {
    const ctxPack = window._ksRp65State.notulisCtx;
    if (!ctxPack || typeof ksRapatBukaModalAgenda !== 'function') return;
    ksRapatBukaModalAgenda(editId, '', ctxPack.actorOverride);
}

function ksRp65NotulisSelesaiAgenda(agId) {
    const ctxPack = window._ksRp65State.notulisCtx;
    if (!ctxPack) return;
    const store = ksRapatGetSchoolStore(ctxPack.resolved.school.id);
    const ag = (store.kepsekAgendas || []).find(a => a.id === agId);
    if (!ag) return;
    ag.status = 'selesai';
    ag.updatedAt = new Date().toISOString();
    ksRapatSaveSchoolStore(ctxPack.resolved.school.id, store);
    if (typeof showToast === 'function') showToast(`✅ Agenda "${ag.judul}" ditandai selesai.`, 'success');
    renderPortalNotulisRapat(ctxPack.resolved.token);
}

// =========================================================
// 4. INTEGRASI DASHBOARD GURU: PITA RAPAT HARI INI + PITA RTL RAPAT
// =========================================================
function sisipkanPitaRapatDiDashboardGuru() {
    try {
        if (rp65GetHashPath() !== '/guru/dashboard') return;
        const sess = typeof getSesiGuruAktifUntukPresensi === 'function'
            ? getSesiGuruAktifUntukPresensi()
            : null;
        if (!sess || !sess.userId || !sess.schoolId) return;

        const main = document.querySelector('#app main') || document.querySelector('.guru-main');
        if (!main) return;

        document.getElementById('guru-rapat65-today-strip')?.remove();
        document.getElementById('guru-rapat65-rtl-strip')?.remove();

        const store = ksRapatGetSchoolStore(sess.schoolId);
        const meetings = store.meetings || [];
        const today = rpTodayStr();
        const isReadOnly = rp65IsReadOnlyMonitor();

        const anchor =
            document.getElementById('guru-disp62-strip') ||
            document.getElementById('guru-bendahara60-strip') ||
            document.getElementById('guru-rtl54-strip') ||
            document.getElementById('guru-proker50-strip') ||
            document.getElementById('guru-sup46-reminder-strip') ||
            document.getElementById('guru-setor-kur45-strip') ||
            document.getElementById('guru-daily-att-widget');

        let lastInserted = anchor;

        // A. Pita Rapat Hari Ini / Berlangsung (Presensi 1-Klik Langsung dari Dashboard)
        const liveTodayList = meetings.filter(m =>
            m.status !== 'dibatalkan' &&
            (m.status === 'berlangsung' || m.tanggal === today)
        );
        if (liveTodayList.length > 0) {
            const mt = liveTodayList.find(m => m.attendance?.[sess.userId]?.status !== 'hadir') || liveTodayList[0];
            const myRec = mt.attendance?.[sess.userId];
            const sudahHadir = myRec?.status === 'hadir';
            const tokenHadir = ksRapatBuildToken(sess.schoolId, 'hadir');

            const strip = document.createElement('section');
            strip.id = 'guru-rapat65-today-strip';
            strip.className = `guru-rapat65-strip no-print ${sudahHadir ? 'is-done' : ''}`;
            strip.innerHTML = `
                <div class="guru-att-left">
                    <span class="guru-att-ico">${mt.isDadakan ? '⚡' : '🗓️'}</span>
                    <div>
                        <strong>
                            ${mt.isDadakan ? 'RAPAT DADAKAN HARI INI: ' : 'Rapat Sekolah Hari Ini: '}
                            ${rpEsc(mt.judul)}
                        </strong>
                        <span>
                            🕒 ${rpEsc(mt.jamMulai)}${mt.jamSelesai ? '–' + rpEsc(mt.jamSelesai) : ''} • 📍 ${rpEsc(mt.lokasi || 'Ruang Guru')}
                            ${sudahHadir ? ` • <strong style="display:inline; color:#047857;">✅ Anda Sudah Hadir (${rpEsc(myRec.waktu || '-')})</strong>` : ''}
                        </span>
                    </div>
                </div>
                <div class="guru-att-right" style="display:flex; gap:6px; flex-wrap:wrap;">
                    ${!sudahHadir ? `
                        <button type="button" class="guru-att-btn-hadir" ${isReadOnly ? 'disabled' : ''}
                            onclick="ksRp65QuickHadirDashboard('${rpEsc(mt.id)}')">
                            ✅ Klik Hadir Sekarang
                        </button>
                    ` : ''}
                    <button type="button" class="btn-sm btn-soft-neutral"
                        onclick="navigateTo('/rapat-hadir/${rpEsc(tokenHadir)}/${rpEsc(mt.id)}')">
                        📋 Detail / Izin
                    </button>
                </div>
            `;

            if (lastInserted && lastInserted.parentNode === main) {
                lastInserted.insertAdjacentElement('afterend', strip);
            } else {
                main.prepend(strip);
            }
            lastInserted = strip;
        }

        // B. Pita Tugas Tindak Lanjut Rapat untuk Guru PIC
        const myFollowUps = [];
        meetings.forEach(mt => {
            (mt.followUps || []).forEach(f => {
                if (f.picId === sess.userId) myFollowUps.push({ mt, f });
            });
        });

        if (myFollowUps.length > 0) {
            const aktifCount = myFollowUps.filter(x => x.f.status !== 'selesai').length;
            const selesaiCount = myFollowUps.length - aktifCount;

            const rtlStrip = document.createElement('section');
            rtlStrip.id = 'guru-rapat65-rtl-strip';
            rtlStrip.className = `guru-rtl54-strip no-print ${aktifCount === 0 ? 'is-all-done' : ''}`;
            rtlStrip.innerHTML = `
                <div class="guru-att-left">
                    <span class="guru-att-ico">🚀</span>
                    <div>
                        <strong>Tindak Lanjut Hasil Rapat — ${aktifCount > 0 ? aktifCount + ' Tugas Aktif' : 'Semua Tugas Selesai'}</strong>
                        <span>Total ${myFollowUps.length} butir tindak lanjut rapat ditugaskan kepada Anda • ${selesaiCount} selesai</span>
                    </div>
                </div>
                <div class="guru-att-right">
                    <button type="button" class="ks-btn-primary" style="padding:7px 14px; font-size:0.8rem;"
                        onclick="ksRp65BukaModalRtlGuru()">
                        📝 Lihat & Lapor Tindak Lanjut
                    </button>
                </div>
            `;

            if (lastInserted && lastInserted.parentNode === main) {
                lastInserted.insertAdjacentElement('afterend', rtlStrip);
            } else {
                main.prepend(rtlStrip);
            }
        }
    } catch (err) {
        console.error('[Tahap 65 - Pita Rapat Dashboard Guru]', err);
    }
}

function ksRp65QuickHadirDashboard(meetingId) {
    if (rp65IsReadOnlyMonitor()) {
        if (typeof ksMonitorNotifyBlocked === 'function') ksMonitorNotifyBlocked();
        return;
    }
    const sess = typeof getSesiGuruAktifUntukPresensi === 'function' ? getSesiGuruAktifUntukPresensi() : null;
    if (!sess || !sess.userId || !sess.schoolId) return;

    const store = ksRapatGetSchoolStore(sess.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;
    if (!mt.attendance || typeof mt.attendance !== 'object') mt.attendance = {};

    const nowTime = rpNowTimeStr(0);
    const nowIso = new Date().toISOString();
    mt.attendance[sess.userId] = {
        userId:    sess.userId,
        nama:      sess.nama || 'Guru',
        tugas:     sess.subRole || 'Guru',
        status:    'hadir',
        waktu:     nowTime,
        catatan:   '',
        bySelf:    true,
        updatedAt: nowIso
    };
    mt.updatedAt = nowIso;
    ksRapatSaveSchoolStore(sess.schoolId, store);

    if (typeof gtkLogRecordActivity === 'function') {
        gtkLogRecordActivity(
            sess.schoolId, sess.userId, sess.nama, sess.subRole || 'Guru',
            'Presensi Hadir Rapat (Dashboard)', 'Rapat & Agenda Sekolah', mt.judul
        );
    }
    if (typeof showToast === 'function') {
        showToast(`✅ Kehadiran Anda pada "${mt.judul}" tercatat pukul ${nowTime}!`, 'success');
    }
    sisipkanPitaRapatDiDashboardGuru();
}

// Modal Lapor Tindak Lanjut Rapat di Dashboard Guru
function ksRp65TutupModalRtlGuru() {
    document.getElementById('rp65-guru-rtl-modal-root')?.remove();
}

function ksRp65BukaModalRtlGuru(selectedKey = '') {
    const sess = typeof getSesiGuruAktifUntukPresensi === 'function' ? getSesiGuruAktifUntukPresensi() : null;
    if (!sess) return;
    const isReadOnly = rp65IsReadOnlyMonitor();

    const store = ksRapatGetSchoolStore(sess.schoolId);
    const myItems = [];
    (store.meetings || []).forEach(mt => {
        (mt.followUps || []).forEach(f => {
            if (f.picId === sess.userId) myItems.push({ mt, f, key: `${mt.id}::${f.id}` });
        });
    });
    if (myItems.length === 0) return;

    const active = (selectedKey && myItems.find(x => x.key === selectedKey))
        || myItems.find(x => x.f.status !== 'selesai')
        || myItems[0];
    const stM = KS_RP64_RTL_STATUS[active.f.status] || KS_RP64_RTL_STATUS.belum;

    let root = document.getElementById('rp65-guru-rtl-modal-root');
    if (!root) {
        root = document.createElement('div');
        root.id = 'rp65-guru-rtl-modal-root';
        document.body.appendChild(root);
    }

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksRp65TutupModalRtlGuru()">
            <div class="modal-box adm-modal-compact" style="max-width: 620px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">TINDAK LANJUT HASIL RAPAT</span>
                        <h3>🚀 Tugas Tindak Lanjut — ${rpEsc(sess.nama)}</h3>
                        <p>Perbarui status pelaksanaan tindak lanjut rapat agar langsung tersinkron ke Portal Kepala Sekolah.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksRp65TutupModalRtlGuru()">✕</button>
                </div>

                <div class="adm-modal-scroll" style="padding:6px 2px;">
                    ${myItems.length > 1 ? `
                        <div class="ks-pd42-subpills" style="margin-bottom:12px;">
                            ${myItems.map((it, idx) => `
                                <button type="button" class="ks-pd42-pill ${it.key === active.key ? 'active' : ''}"
                                    onclick="ksRp65BukaModalRtlGuru('${rpEsc(it.key)}')">
                                    ${it.f.status === 'selesai' ? '✓ ' : ''}${idx + 1}. ${rpEsc(it.f.aksi.slice(0, 24))}${it.f.aksi.length > 24 ? '...' : ''}
                                </button>
                            `).join('')}
                        </div>
                    ` : ''}

                    <div class="ks-pf-subbox" style="margin-top:0; margin-bottom:12px;">
                        <div style="display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                            <span class="ks-pk49-st-chip ${stM.cls}">${stM.ico} ${stM.label}</span>
                            <span class="siswa-cell-sub">🗓️ Tenggat: <strong>${rpEsc(rpFormatTanggal(active.f.tenggat))}</strong></span>
                        </div>
                        <strong style="display:block; font-size:0.95rem; color:#0f172a; margin-bottom:4px;">${rpEsc(active.f.aksi)}</strong>
                        <div class="siswa-cell-sub">Dari Rapat: <strong>${rpEsc(active.mt.judul)}</strong> (${rpEsc(rpFormatTanggal(active.mt.tanggal))})</div>
                        ${active.f.decisionText ? `<div class="siswa-cell-sub">⚖️ Keputusan: ${rpEsc(active.f.decisionText)}</div>` : ''}
                    </div>

                    ${isReadOnly ? `
                        <div class="ks-pf-empty-box">🔒 Mode Pemantauan Kepala Sekolah (Hanya Lihat).</div>
                    ` : `
                        <form onsubmit="ksRp65SubmitRtlGuru(event, '${rpEsc(active.mt.id)}', '${rpEsc(active.f.id)}')">
                            <div class="form-group">
                                <label for="rp65-gr-st">Status Pelaksanaan *</label>
                                <select id="rp65-gr-st" class="form-control" required>
                                    <option value="proses" ${active.f.status !== 'selesai' ? 'selected' : ''}>🔄 Sedang Dikerjakan</option>
                                    <option value="selesai" ${active.f.status === 'selesai' ? 'selected' : ''}>✅ Selesai Dilaksanakan</option>
                                </select>
                            </div>
                            <div class="form-group" style="margin-bottom:12px;">
                                <label for="rp65-gr-cat">Laporan Progres / Hasil Pelaksanaan *</label>
                                <textarea id="rp65-gr-cat" class="form-control" rows="3" required
                                    placeholder="Tuliskan hasil pelaksanaan tindak lanjut rapat ini...">${rpEsc(active.f.catatanGuru || '')}</textarea>
                            </div>
                            <button type="submit" class="ks-btn-primary" style="width:100%;">
                                📨 Simpan & Kirim Laporan ke Kepala Sekolah
                            </button>
                        </form>
                    `}
                </div>

                <div class="modal-actions adm-modal-footer-sticky">
                    <button type="button" class="btn btn-secondary" onclick="ksRp65TutupModalRtlGuru()">Tutup</button>
                </div>
            </div>
        </div>
    `;
}

function ksRp65SubmitRtlGuru(event, meetingId, fuId) {
    event.preventDefault();
    if (rp65IsReadOnlyMonitor()) return;
    const sess = typeof getSesiGuruAktifUntukPresensi === 'function' ? getSesiGuruAktifUntukPresensi() : null;
    if (!sess) return;

    const store = ksRapatGetSchoolStore(sess.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    const fu = (mt?.followUps || []).find(f => f.id === fuId);
    if (!fu) return;

    const newSt = document.getElementById('rp65-gr-st')?.value || 'proses';
    const cat = (document.getElementById('rp65-gr-cat')?.value || '').trim();
    const nowIso = new Date().toISOString();

    fu.status = newSt;
    fu.catatanGuru = cat;
    fu.doneAt = newSt === 'selesai' ? nowIso : '';
    fu.updatedAt = nowIso;

    ksRapatSaveSchoolStore(sess.schoolId, store);

    if (typeof gtkLogRecordActivity === 'function') {
        gtkLogRecordActivity(
            sess.schoolId, sess.userId, sess.nama, sess.subRole || 'Guru',
            `Lapor Tindak Lanjut Rapat (${newSt})`, 'Rapat & Agenda Sekolah', fu.aksi.slice(0, 60)
        );
    }
    if (typeof showToast === 'function') {
        showToast('✅ Laporan tindak lanjut rapat berhasil dikirim ke Portal Kepala Sekolah!', 'success');
    }
    ksRp65TutupModalRtlGuru();
    sisipkanPitaRapatDiDashboardGuru();
}

// =========================================================
// 5. ROUTER 2 LINK TERPISAH (#/rapat-hadir & #/rapat-notulis)
// =========================================================
function ksRapat65HandleExternalRoute(path) {
    if (!path) return false;
    if (path.startsWith('/rapat-hadir/')) {
        const rest = path.slice('/rapat-hadir/'.length);
        const parts = rest.split('/').filter(Boolean);
        return renderPortalPresensiRapat(parts[0] || '', parts[1] || '');
    }
    if (path.startsWith('/rapat-notulis/')) {
        const token = path.slice('/rapat-notulis/'.length).split('/')[0] || '';
        return renderPortalNotulisRapat(token);
    }
    return false;
}
window.ksRapat65HandleExternalRoute = ksRapat65HandleExternalRoute;

window.addEventListener('hashchange', (event) => {
    const p = rp65GetHashPath();
    if (p.startsWith('/rapat-hadir/') || p.startsWith('/rapat-notulis/')) {
        event.stopImmediatePropagation();
        ksRapat65HandleExternalRoute(p);
        return;
    }
    setTimeout(sisipkanPitaRapatDiDashboardGuru, 330);
}, true);

window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isRp65Wrapped) {
        const origRoute = window.handleRouteChange;
        window.handleRouteChange = function (...args) {
            const p = rp65GetHashPath();
            if (p.startsWith('/rapat-hadir/') || p.startsWith('/rapat-notulis/')) {
                return ksRapat65HandleExternalRoute(p);
            }
            return origRoute.apply(this, args);
        };
        window.handleRouteChange._isRp65Wrapped = true;
    }

    setTimeout(() => {
        const p = rp65GetHashPath();
        if (p.startsWith('/rapat-hadir/') || p.startsWith('/rapat-notulis/')) {
            ksRapat65HandleExternalRoute(p);
        } else {
            sisipkanPitaRapatDiDashboardGuru();
        }
    }, 340);
});