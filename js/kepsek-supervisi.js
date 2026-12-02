/* =========================================================
   TAHAP 46: HALAMAN SUPERVISI AKADEMIK (PORTAL KEPALA SEKOLAH)
   - PELACAK PROGRES SUDAH VS BELUM DISUPERVISI
   - SUB-TAB 1: JADWAL SUPERVISI MANUAL + PENGINGAT DASHBOARD GURU
   - SUB-TAB 2: LINK KHUSUS UPLOAD BERKAS SUPERVISI (#/supervisi-upload/:token)
                & FOLDER DOKUMEN TERSUSUN RAPI PER NAMA GURU
   ========================================================= */

const KS_SUP_DB_KEY = 'kepsek_supervisi_v1';

const KS_SUP_TAHAP_LIST = [
    'Pra-Observasi (Telaah Perangkat)',
    'Observasi Kelas (Pelaksanaan Pembelajaran)',
    'Pasca-Observasi (Refleksi & Tindak Lanjut)',
    'Supervisi Lengkap (Administrasi + Observasi)'
];

const KS_SUP_JENIS_BERKAS = [
    'Modul Ajar / RPM Supervisi',
    'LKPD & Instrumen Asesmen',
    'Bahan Ajar / Media Pembelajaran',
    'Lembar Persiapan / Refleksi Guru',
    'Foto Bukti Fisik & Kegiatan Kelas',
    'Dokumen Pendukung Supervisi Lainnya'
];

// Kait modular untuk Tahap 47 (Penilaian Administrasi & Observasi) dan Tahap 48 (Predikat & Link Hasil)
window.KEPSEK_SUP_TAB_RENDERERS = window.KEPSEK_SUP_TAB_RENDERERS || {};

window._ksSupState = {
    activeTab: 'jadwal',       // 'jadwal' | 'instrumen' | 'penilaian' | 'hasil'
    filterStatus: 'all',       // 'all' | 'sudah' | 'terjadwal' | 'belum'
    search: '',
    instrumenSearch: '',
    instrumenFilterGuru: 'all',
    editPeriode: false
};
window._ksSupLastCtx = null;

window._ksSupUploadState = {
    activeToken: '',
    pendingFile: null
};

// =========================================================
// 1. HELPER ESCAPE, TANGGAL LOKAL & TOKEN LINK GURU
// =========================================================
function supEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function supTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function supParseDate(dateStr) {
    const [y, m, d] = String(dateStr || '').split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
}

function supDiffDaysFromToday(dateStr) {
    const target = supParseDate(dateStr);
    const today = supParseDate(supTodayStr());
    if (!target || !today) return null;
    return Math.round((target.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

function supFormatTanggalPanjang(dateStr) {
    const dt = supParseDate(dateStr);
    if (!dt) return dateStr || '-';
    try {
        return dt.toLocaleDateString('id-ID', {
            weekday: 'long',
            day: 'numeric',
            month: 'long',
            year: 'numeric'
        });
    } catch (e) {
        return dateStr;
    }
}

function supFormatWaktu(isoStr) {
    if (!isoStr) return '';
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

function supGetHashPath() {
    return window.location.hash.replace(/^#/, '').split('?')[0] || '/';
}

function supHashStr(str = '') {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

function ksSupGetTeacherToken(userObj) {
    if (!userObj || !userObj.id) return '';
    const slug = String(userObj.username || userObj.nama || 'guru')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 18) || 'guru';
    const sig = supHashStr(`sup_${userObj.schoolId || 'sch'}_${userObj.id}`);
    return `${slug}-${sig}`;
}
window.ksSupGetTeacherToken = ksSupGetTeacherToken;

function ksSupBuildUploadUrl(userObj) {
    const base = window.location.href.split('#')[0];
    return `${base}#/supervisi-upload/${ksSupGetTeacherToken(userObj)}`;
}
window.ksSupBuildUploadUrl = ksSupBuildUploadUrl;

function ksSupResolveToken(rawToken) {
    if (typeof initTenantAndMapelCore === 'function') initTenantAndMapelCore();
    const clean = decodeURIComponent(String(rawToken || '').trim()).replace(/\/+$/, '');
    if (!clean) return null;

    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const schools = typeof getDaftarSekolahTerdaftar === 'function' ? getDaftarSekolahTerdaftar() : [];

    const teacher = users.find(u =>
        u.role === 'guru' &&
        u.status !== 'nonaktif' &&
        u.status !== 'pending' &&
        (ksSupGetTeacherToken(u).toLowerCase() === clean.toLowerCase() || u.id === clean)
    );
    if (!teacher) return null;

    const school = schools.find(s => s.id === teacher.schoolId) || schools[0] || {
        id: teacher.schoolId || 'sch_default',
        nama: 'Sekolah Dasar Negeri',
        npsn: '-'
    };

    const classes = typeof getDaftarKelasTerdaftar === 'function'
        ? getDaftarKelasTerdaftar(school.id)
        : [];
    const clsObj = classes.find(c => c.id === teacher.classId) || null;

    const tugasLabel = teacher.subRole === 'Guru Mapel'
        ? `Guru Mapel • ${teacher.mapelDiampu || 'Mapel'} (${teacher.kelasDiampu || 'Kelas I–VI'})`
        : `Guru Kelas • ${clsObj ? `${clsObj.namaKelas} (${clsObj.fase})` : `Kelas ${teacher.kelasDiampu || '-'}`}`;

    return {
        token: ksSupGetTeacherToken(teacher),
        teacher,
        school,
        clsObj,
        classes,
        tugasLabel
    };
}
window.ksSupResolveToken = ksSupResolveToken;

// =========================================================
// 2. PENYIMPANAN DATA SUPERVISI PER SEKOLAH (schoolId)
// =========================================================
function ksSupReadAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(KS_SUP_DB_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + KS_SUP_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function ksSupWriteAll(mapObj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(KS_SUP_DB_KEY, mapObj);
        } else {
            localStorage.setItem('edusmart_' + KS_SUP_DB_KEY, JSON.stringify(mapObj));
        }
    } catch (e) {
        console.error('[Tahap 46 - Simpan Supervisi]', e);
    }
}

function ksSupGetSchoolStore(schoolId) {
    const all = ksSupReadAll();
    const cur = (schoolId && all[schoolId]) ? all[schoolId] : {};
    return {
        config: {
            periode: 'Semester Ganjil 2026/2027',
            tahunPelajaran: '2026/2027',
            semester: 'Ganjil',
            configured: false,
            updatedAt: '',
            ...(cur.config || {})
        },
        schedules: (cur.schedules && typeof cur.schedules === 'object') ? cur.schedules : {},
        // schedules[teacherId] = { tanggal, jamMulai, jamSelesai, tahap, fokus, tempat, catatan, locked, updatedAt }
        files: Array.isArray(cur.files) ? cur.files : [],
        // files = [{ id, teacherId, teacherName, teacherTugas, jenis, judul, catatanGuru, file, uploadedAt }]
        rubrikAspek: Array.isArray(cur.rubrikAspek) ? cur.rubrikAspek : null, // dipakai Tahap 47
        adminScores: (cur.adminScores && typeof cur.adminScores === 'object') ? cur.adminScores : {}, // Tahap 47
        results: (cur.results && typeof cur.results === 'object') ? cur.results : {} // Tahap 48
    };
}
window.ksSupGetSchoolStore = ksSupGetSchoolStore;

function ksSupSaveSchoolStore(schoolId, store) {
    if (!schoolId) return;
    const all = ksSupReadAll();
    all[schoolId] = store;
    ksSupWriteAll(all);
}
window.ksSupSaveSchoolStore = ksSupSaveSchoolStore;

// Kumpulkan daftar guru aktif satu sekolah beserta status supervisinya
function ksSupGetSchoolTeachers(ctx) {
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const classes = Array.isArray(ctx.classes) ? ctx.classes : [];
    const store = ksSupGetSchoolStore(ctx.school.id);

    const teachers = users
        .filter(u => u.schoolId === ctx.school.id && u.role === 'guru' && u.status !== 'nonaktif' && u.status !== 'pending')
        .map(u => {
            const isMapel = u.subRole === 'Guru Mapel';
            const clsObj = classes.find(c => c.id === u.classId) || null;
            const tugasLabel = isMapel
                ? `Guru ${u.mapelDiampu || 'Mapel'} (${u.kelasDiampu || 'Kelas I–VI'})`
                : `Wali ${clsObj ? `${clsObj.namaKelas} (${clsObj.fase})` : `Kelas ${u.kelasDiampu || '-'}`}`;

            const schedule = store.schedules[u.id] || null;
            const teacherFiles = store.files.filter(f => f.teacherId === u.id);
            const adminEval = store.adminScores[u.id] || null;
            const finalResult = store.results[u.id] || null;

            // Status Supervisi: 'sudah' (hasil final terbit/dikunci) | 'terjadwal' (punya jadwal) | 'belum'
            let supStatus = 'belum';
            if (finalResult && finalResult.locked && finalResult.predikat) {
                supStatus = 'sudah';
            } else if (schedule && schedule.tanggal) {
                supStatus = 'terjadwal';
            }

            return {
                id: u.id,
                user: u,
                nama: u.nama,
                username: u.username || '',
                isMapel,
                kategori: isMapel ? 'guru_mapel' : 'guru_kelas',
                kategoriLabel: isMapel ? 'Guru Mapel' : 'Guru Kelas',
                classId: u.classId || '',
                mapelDiampu: u.mapelDiampu || '',
                kelasDiampu: u.kelasDiampu || '',
                tugasLabel,
                token: ksSupGetTeacherToken(u),
                uploadUrl: ksSupBuildUploadUrl(u),
                schedule,
                files: teacherFiles,
                adminEval,
                finalResult,
                supStatus
            };
        });

    return { store, teachers };
}
window.ksSupGetSchoolTeachers = ksSupGetSchoolTeachers;

function supCountdownBadgeHTML(dateStr) {
    const diff = supDiffDaysFromToday(dateStr);
    if (diff === null) return '';
    if (diff === 0) return `<span class="ks-sup46-cd cd-today">🔔 Hari Ini</span>`;
    if (diff === 1) return `<span class="ks-sup46-cd cd-soon">⏰ Besok</span>`;
    if (diff > 1) return `<span class="ks-sup46-cd cd-up">📅 ${diff} Hari Lagi</span>`;
    return `<span class="ks-sup46-cd cd-past">📌 ${Math.abs(diff)} Hari Lalu</span>`;
}

// =========================================================
// 3. RENDER HALAMAN UTAMA SUPERVISI AKADEMIK (4 SUB-TAB)
// =========================================================
function ksSupBuildFullHTML(sess, ctx) {
    const { store, teachers } = ksSupGetSchoolTeachers(ctx);
    const st = window._ksSupState;

    const totalGuru = teachers.length;
    const jmlSudah = teachers.filter(t => t.supStatus === 'sudah').length;
    const jmlTerjadwal = teachers.filter(t => t.supStatus === 'terjadwal').length;
    const jmlBelum = teachers.filter(t => t.supStatus === 'belum').length;
    const jmlBelumSelesai = totalGuru - jmlSudah;
    const pctSudah = totalGuru > 0 ? Math.round((jmlSudah / totalGuru) * 100) : 0;
    const totalBerkas = store.files.length;

    const tabs = [
        { id: 'jadwal',    label: '🗓️ Jadwal & Status Supervisi', badge: `${jmlTerjadwal + jmlSudah}/${totalGuru}` },
        { id: 'instrumen', label: '📂 Instrumen & Berkas Guru',   badge: totalBerkas > 0 ? String(totalBerkas) : '' },
        { id: 'penilaian', label: '📋 Administrasi & Observasi',  badge: typeof window.KEPSEK_SUP_TAB_RENDERERS.penilaian === 'function' ? '' : 'Tahap 47' },
        { id: 'hasil',     label: '🏅 Penilaian Kinerja & Hasil', badge: typeof window.KEPSEK_SUP_TAB_RENDERERS.hasil === 'function' ? `${jmlSudah}/${totalGuru}` : 'Tahap 48' }
    ];

    let tabHTML = '';
    if (st.activeTab === 'jadwal') {
        tabHTML = ksSupBuildTabJadwalHTML(sess, ctx, store, teachers);
    } else if (st.activeTab === 'instrumen') {
        tabHTML = ksSupBuildTabInstrumenHTML(sess, ctx, store, teachers);
    } else if (st.activeTab === 'penilaian') {
        tabHTML = typeof window.KEPSEK_SUP_TAB_RENDERERS.penilaian === 'function'
            ? window.KEPSEK_SUP_TAB_RENDERERS.penilaian(sess, ctx, store, teachers)
            : ksSupBuildUpcomingTabHTML(
                '📋',
                'Penilaian Administrasi Pembelajaran & Observasi Berbasis Data Guru',
                'Tahap 47',
                'Menyediakan rubrik 10 aspek administrasi pembelajaran Kurikulum Merdeka (bebas edit & tambah aspek manual) serta mesin diagnosis observasi otomatis yang membaca seluruh data nilai murid, KKTP, tren, RPM, dan kehadiran guru untuk memunculkan predikat sementara, poin perbaikan, dan saran otomatis.'
            );
    } else if (st.activeTab === 'hasil') {
        tabHTML = typeof window.KEPSEK_SUP_TAB_RENDERERS.hasil === 'function'
            ? window.KEPSEK_SUP_TAB_RENDERERS.hasil(sess, ctx, store, teachers)
            : ksSupBuildUpcomingTabHTML(
                '🏅',
                'Penilaian Kinerja Akhir (Amat Baik / Baik / Cukup / Kurang) & Link Hasil Guru',
                'Tahap 48',
                'Kepala Sekolah menetapkan predikat resmi dan saran perbaikan per guru (Simpan & Kunci → otomatis berpindah ke status Sudah Disupervisi), disertai link rapor hasil supervisi terpisah yang profesional bagi guru lengkap dengan konfirmasi refleksi & cetak resmi.'
            );
    }

    return `
        <!-- Pita Progres Sudah vs Belum Disupervisi -->
        <section class="ks-pf-top-card no-print">
            <div class="ks-pf-top-row">
                <div class="ks-pf-prog-wrap">
                    <div class="ks-pf-prog-head">
                        <strong>Progres Supervisi Akademik — ${supEsc(store.config.periode)}</strong>
                        <span>${jmlSudah} / ${totalGuru} Guru Sudah Disupervisi (${pctSudah}%)</span>
                    </div>
                    <div class="ks-pf-prog-track">
                        <div class="ks-pf-prog-fill" style="width:${pctSudah}%;"></div>
                    </div>
                    <div class="ks-pf-prog-chips">
                        <span class="ks-pf-chk is-ok">✓ Sudah Disupervisi: ${jmlSudah}</span>
                        <span class="ks-pf-chk" style="background:#e0f2fe; color:#0369a1;">🗓️ Terjadwal: ${jmlTerjadwal}</span>
                        <span class="ks-pf-chk" style="background:#fef3c7; color:#92400e;">⏳ Belum Dijadwalkan: ${jmlBelum}</span>
                        <span class="ks-pf-chk" style="background:#ede9fe; color:#5b21b6;">📂 Total Berkas Masuk: ${totalBerkas}</span>
                    </div>
                </div>

                <div class="ks-pf-top-actions" style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-outline" onclick="ksSupToggleEditPeriode(true)">
                        ⚙️ Periode Supervisi
                    </button>
                </div>
            </div>

            ${st.editPeriode ? `
                <form onsubmit="ksSupSimpanPeriode(event)" style="margin-top:14px; padding-top:14px; border-top:1px dashed #cbd5e1;">
                    <div class="ks-pf-grid-3">
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="sup-cfg-tp">Tahun Pelajaran *</label>
                            <input type="text" id="sup-cfg-tp" class="form-control" value="${supEsc(store.config.tahunPelajaran)}" required>
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="sup-cfg-sem">Semester *</label>
                            <select id="sup-cfg-sem" class="form-control">
                                <option value="Ganjil" ${store.config.semester === 'Ganjil' ? 'selected' : ''}>Ganjil</option>
                                <option value="Genap" ${store.config.semester === 'Genap' ? 'selected' : ''}>Genap</option>
                            </select>
                        </div>
                        <div class="form-group" style="margin-bottom:0; display:flex; align-items:flex-end; gap:8px;">
                            <button type="submit" class="ks-btn-primary">💾 Simpan</button>
                            <button type="button" class="ks-btn-outline" onclick="ksSupToggleEditPeriode(false)">Batal</button>
                        </div>
                    </div>
                </form>
            ` : ''}
        </section>

        <nav class="ks-gtk-tabs no-print" role="tablist" aria-label="Sub-Menu Supervisi Akademik">
            ${tabs.map(t => `
                <button type="button" role="tab"
                    class="ks-gtk-tab-btn ${st.activeTab === t.id ? 'active' : ''}"
                    onclick="ksSupSwitchTab('${t.id}')">
                    <span>${t.label}</span>
                    ${t.badge ? `<em class="ks-gtk-tab-badge ${t.badge.startsWith('Tahap') ? 'is-soon' : ''}">${t.badge}</em>` : ''}
                </button>
            `).join('')}
        </nav>

        <div id="ks-sup-tab-panel">
            ${tabHTML}
        </div>

        <div id="ks-sup-modal-root"></div>
    `;
}

function ksSupBuildUpcomingTabHTML(icon, title, tahapLabel, desc) {
    return `
        <section class="ks-placeholder-card">
            <div class="ks-ph-header">
                <div class="ks-ph-icon" style="background:#d1fae5; color:#047857;">${icon}</div>
                <div class="ks-ph-meta">
                    <div class="ks-ph-badges">
                        <span class="ks-dev-pill">⏳ Siap Diaktifkan pada ${supEsc(tahapLabel)}</span>
                    </div>
                    <h2>${supEsc(title)}</h2>
                    <p>${supEsc(desc)}</p>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 4. SUB-TAB 1: JADWAL SUPERVISI GURU & STATUS SUDAH/BELUM
// =========================================================
function ksSupBuildTabJadwalHTML(sess, ctx, store, teachers) {
    const st = window._ksSupState;
    const q = (st.search || '').trim().toLowerCase();

    const filtered = teachers.filter(t => {
        if (st.filterStatus === 'sudah' && t.supStatus !== 'sudah') return false;
        if (st.filterStatus === 'terjadwal' && t.supStatus !== 'terjadwal') return false;
        if (st.filterStatus === 'belum' && t.supStatus === 'sudah') return false;
        if (st.filterStatus === 'belum_jadwal' && t.supStatus !== 'belum') return false;
        if (q) {
            const hay = `${t.nama} ${t.tugasLabel} ${t.schedule?.fokus || ''} ${t.schedule?.tahap || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    // Urutkan: yang terjadwal terdekat di atas, lalu belum dijadwalkan, lalu sudah disupervisi
    filtered.sort((a, b) => {
        const rank = (x) => x.supStatus === 'terjadwal' ? 0 : (x.supStatus === 'belum' ? 1 : 2);
        const rDiff = rank(a) - rank(b);
        if (rDiff !== 0) return rDiff;
        if (a.schedule?.tanggal && b.schedule?.tanggal) {
            return a.schedule.tanggal.localeCompare(b.schedule.tanggal);
        }
        return a.nama.localeCompare(b.nama);
    });

    const jmlSudah = teachers.filter(t => t.supStatus === 'sudah').length;
    const jmlBelumSemua = teachers.length - jmlSudah;
    const jmlTerjadwal = teachers.filter(t => t.supStatus === 'terjadwal').length;
    const jmlBelumJadwal = teachers.filter(t => t.supStatus === 'belum').length;

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    return `
        <section class="ks-gtk-toolbar-card no-print">
            <div class="ks-pd42-subpills" style="margin-bottom:10px;">
                <button type="button" class="ks-pd42-pill ${st.filterStatus === 'all' ? 'active' : ''}"
                    onclick="ksSupSetFilter('filterStatus', 'all')">
                    Semua Guru (${teachers.length})
                </button>
                <button type="button" class="ks-pd42-pill ${st.filterStatus === 'sudah' ? 'active' : ''}"
                    onclick="ksSupSetFilter('filterStatus', 'sudah')">
                    ✅ Sudah Disupervisi (${jmlSudah})
                </button>
                <button type="button" class="ks-pd42-pill ${st.filterStatus === 'belum' ? 'active' : ''}"
                    onclick="ksSupSetFilter('filterStatus', 'belum')">
                    ⏳ Belum Disupervisi (${jmlBelumSemua})
                </button>
                <button type="button" class="ks-pd42-pill ${st.filterStatus === 'terjadwal' ? 'active' : ''}"
                    onclick="ksSupSetFilter('filterStatus', 'terjadwal')">
                    🗓️ Sedang Terjadwal (${jmlTerjadwal})
                </button>
                <button type="button" class="ks-pd42-pill ${st.filterStatus === 'belum_jadwal' ? 'active' : ''}"
                    onclick="ksSupSetFilter('filterStatus', 'belum_jadwal')">
                    📌 Belum Dijadwalkan (${jmlBelumJadwal})
                </button>
            </div>

            <div class="ks-gtk-filter-row">
                <input type="text" class="form-control ks-gtk-search ks-sup46-search"
                    placeholder="🔍 Cari nama guru, kelas/mapel, atau fokus observasi..."
                    value="${supEsc(st.search)}"
                    oninput="ksSupSetFilter('search', this.value)">

                <button type="button" class="ks-btn-primary" style="white-space:nowrap;" onclick="window.print()">
                    🖨️ Cetak Jadwal Supervisi
                </button>
            </div>

            <div class="ks-gtk-info-strip">
                <span>🔔 <strong>Notifikasi Real-Time ke Guru:</strong> Setiap jadwal yang Anda simpan & kunci akan <strong>otomatis muncul di Dashboard Guru</strong> yang bersangkutan lengkap dengan hitung mundur hari dan tombol setor berkas supervisi.</span>
            </div>
        </section>

        <div class="ks-pf-print-head">
            <h1>JADWAL & STATUS PELAKSANAAN SUPERVISI AKADEMIK</h1>
            <h2>${supEsc(ctx.school.nama)} (NPSN: ${supEsc(ctx.school.npsn)})</h2>
            <p>Periode: ${supEsc(store.config.periode)} • Sudah Disupervisi: ${jmlSudah}/${teachers.length} Guru • Dicetak: ${supEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <section class="ks-pf-card">
            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:28px;">
                    ${teachers.length === 0
                        ? `Belum ada guru aktif terdaftar pada <strong>${supEsc(ctx.school.nama)}</strong>.`
                        : 'Tidak ada guru yang cocok dengan filter status atau pencarian Anda.'}
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:38px;" class="col-center">No</th>
                                <th style="min-width:195px;">Nama Guru & Tugas</th>
                                <th style="width:140px;" class="col-center">Status Supervisi</th>
                                <th style="min-width:215px;">Jadwal Pelaksanaan</th>
                                <th style="min-width:185px;">Tahap & Fokus Supervisi</th>
                                <th style="width:85px;" class="col-center">Berkas</th>
                                <th style="width:185px;" class="col-center no-print">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filtered.map((t, idx) => {
                                const sc = t.schedule;
                                const statusBadge = t.supStatus === 'sudah'
                                    ? `<span class="ks-active-pill">✅ Sudah Disupervisi</span>${t.finalResult?.predikat ? `<div class="siswa-cell-sub" style="margin-top:3px;">Predikat: <strong>${supEsc(t.finalResult.predikat)}</strong></div>` : ''}`
                                    : (t.supStatus === 'terjadwal'
                                        ? `<span class="ks-pd42-fu-pill st-dipantau">🗓️ Terjadwal</span>`
                                        : `<span class="ks-dev-pill">⏳ Belum Disupervisi</span>`);

                                return `
                                    <tr>
                                        <td class="col-center">${idx + 1}</td>
                                        <td>
                                            <strong>${supEsc(t.nama)}</strong>
                                            <div class="siswa-cell-sub">${supEsc(t.tugasLabel)}</div>
                                        </td>
                                        <td class="col-center">${statusBadge}</td>
                                        <td>
                                            ${sc && sc.tanggal ? `
                                                <strong>${supEsc(supFormatTanggalPanjang(sc.tanggal))}</strong>
                                                <div class="siswa-cell-sub">
                                                    🕒 ${supEsc(sc.jamMulai || '08:00')}${sc.jamSelesai ? ' – ' + supEsc(sc.jamSelesai) : ''}
                                                    ${sc.tempat ? ' • ' + supEsc(sc.tempat) : ''}
                                                </div>
                                                <div class="no-print" style="margin-top:4px;">${supCountdownBadgeHTML(sc.tanggal)}</div>
                                            ` : `<span class="ks-pf-empty-txt">Jadwal belum ditentukan</span>`}
                                        </td>
                                        <td>
                                            ${sc && sc.tanggal ? `
                                                <strong>${supEsc(sc.fokus || 'Observasi Pembelajaran')}</strong>
                                                <div class="siswa-cell-sub">${supEsc(sc.tahap || '')}</div>
                                                ${sc.catatan ? `<div class="siswa-cell-sub">Catatan: ${supEsc(sc.catatan)}</div>` : ''}
                                            ` : `<span class="ks-pf-empty-txt">—</span>`}
                                        </td>
                                        <td class="col-center">
                                            ${t.files.length > 0
                                                ? `<button type="button" class="ks-kur45-link-inline" onclick="ksSupLihatFolderGuru('${supEsc(t.id)}')">📂 ${t.files.length} file</button>`
                                                : `<span class="ks-pf-empty-txt">0</span>`}
                                        </td>
                                        <td class="col-center no-print">
                                            <div style="display:inline-flex; gap:5px; flex-wrap:wrap; justify-content:center;">
                                                <button type="button" class="btn-sm btn-soft-primary"
                                                    onclick="ksSupBukaModalJadwal('${supEsc(t.id)}')">
                                                    ${sc && sc.tanggal ? '✏️ Edit Jadwal' : '🗓️ Atur Jadwal'}
                                                </button>
                                                ${sc && sc.tanggal ? `
                                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Jadwal"
                                                        onclick="ksSupHapusJadwal('${supEsc(t.id)}')">
                                                        🗑️
                                                    </button>
                                                ` : ''}
                                            </div>
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </section>

        <div class="ks-pkg-print-sign ks-pd42-print-only">
            <div>
                <p>Mengetahui,<br>Kepala ${supEsc(ctx.school.nama)}</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${supEsc(syncedKepsek.nama)}</strong>
            </div>
        </div>
    `;
}

// =========================================================
// 5. SUB-TAB 2: INSTRUMEN & BERKAS SUPERVISI (FOLDER PER NAMA GURU)
// =========================================================
function ksSupBuildTabInstrumenHTML(sess, ctx, store, teachers) {
    const st = window._ksSupState;
    const q = (st.instrumenSearch || '').trim().toLowerCase();

    const filteredTeachers = teachers.filter(t => {
        if (st.instrumenFilterGuru !== 'all' && t.id !== st.instrumenFilterGuru) return false;
        if (q) {
            const fileNames = t.files.map(f => `${f.judul} ${f.jenis} ${f.file?.name || ''}`).join(' ');
            const hay = `${t.nama} ${t.tugasLabel} ${fileNames}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const jmlGuruKirim = teachers.filter(t => t.files.length > 0).length;

    return `
        <section class="ks-gtk-toolbar-card no-print">
            <div class="ks-gtk-filter-row">
                <input type="text" class="form-control ks-gtk-search ks-sup46-isearch"
                    placeholder="🔍 Cari nama guru, judul instrumen, atau nama file (PDF/DOCX/JPG)..."
                    value="${supEsc(st.instrumenSearch)}"
                    oninput="ksSupSetFilter('instrumenSearch', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksSupSetFilter('instrumenFilterGuru', this.value)">
                    <option value="all" ${st.instrumenFilterGuru === 'all' ? 'selected' : ''}>Semua Folder Guru (${teachers.length} • ${jmlGuruKirim} sudah setor)</option>
                    ${teachers.map(t => `<option value="${supEsc(t.id)}" ${st.instrumenFilterGuru === t.id ? 'selected' : ''}>${supEsc(t.nama)} (${t.files.length} file)</option>`).join('')}
                </select>
            </div>

            <div class="ks-gtk-info-strip">
                <span>📂 <strong>Folder Otomatis Per Nama Guru:</strong> Setiap guru memiliki link khusus upload berkas supervisi (<strong>PDF, DOCX, JPG/PNG</strong>). File yang dikirim guru otomatis tersusun di dalam folder namanya di bawah ini dan dapat langsung dibaca di layar.</span>
            </div>
        </section>

        ${filteredTeachers.length === 0 ? `
            <section class="ks-pf-card">
                <div class="ks-pf-empty-box" style="padding:26px;">
                    ${teachers.length === 0
                        ? `Belum ada guru aktif terdaftar pada <strong>${supEsc(ctx.school.nama)}</strong>.`
                        : 'Tidak ada folder guru atau berkas supervisi yang cocok dengan pencarian Anda.'}
                </div>
            </section>
        ` : `
            <div class="ks-sup46-folder-stack">
                ${filteredTeachers.map(t => {
                    const katCls = t.isMapel ? 'kat-gm' : 'kat-gk';
                    const waText = encodeURIComponent(
                        `Assalamualaikum/Salam Bapak/Ibu ${t.nama},\n\nSilakan unggah berkas Instrumen Supervisi Akademik ${ctx.school.nama} (format PDF, DOCX, atau JPG/PNG) melalui tautan khusus Anda berikut:\n${t.uploadUrl}\n\nTerima kasih.`
                    );

                    return `
                        <section class="ks-pf-card ks-sup46-folder-card">
                            <div class="ks-sup46-folder-head">
                                <div>
                                    <div class="ks-gtk-name-row">
                                        <h3>📁 ${supEsc(t.nama)}</h3>
                                        <span class="ks-gtk-kat-pill ${katCls}">${supEsc(t.kategoriLabel)}</span>
                                        <span class="ks-pf-lock-badge ${t.files.length > 0 ? 'is-locked' : 'is-empty'}">
                                            ${t.files.length} Berkas Supervisi
                                        </span>
                                    </div>
                                    <div class="ks-gtk-subline" style="margin-top:3px;">
                                        <span>${supEsc(t.tugasLabel)}</span>
                                        ${t.schedule?.tanggal ? `<span>• Jadwal: <strong>${supEsc(supFormatTanggalPanjang(t.schedule.tanggal))}</strong></span>` : ''}
                                    </div>
                                </div>

                                <div class="ks-sup46-link-box no-print">
                                    <div class="ks-kur45-url-code" title="${supEsc(t.uploadUrl)}">
                                        #/supervisi-upload/${supEsc(t.token)}
                                    </div>
                                    <div class="ks-kur45-link-btns">
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="ksSupSalinLink('${encodeURIComponent(t.uploadUrl)}', '${supEsc(t.nama)}')">
                                            📋 Salin Link
                                        </button>
                                        <a class="btn-sm btn-soft-success" style="text-decoration:none;"
                                            href="https://wa.me/?text=${waText}" target="_blank" rel="noopener">
                                            💬 WA
                                        </a>
                                        <button type="button" class="btn-sm btn-soft-neutral"
                                            onclick="ksSupBukaHalamanUpload('${supEsc(t.token)}')">
                                            🔗 Buka Link
                                        </button>
                                    </div>
                                </div>
                            </div>

                            ${t.files.length === 0 ? `
                                <div class="ks-pf-empty-box" style="padding:14px;">
                                    Guru ini belum mengirimkan berkas instrumen supervisi. Bagikan link di kanan atas atau klik <strong>🔗 Buka Link</strong> untuk mencoba unggah berkas.
                                </div>
                            ` : `
                                <div class="ks-sup46-file-grid">
                                    ${t.files.map(f => {
                                        const ico = typeof EduFileVault !== 'undefined' ? EduFileVault.getFileIcon(f.file?.ext) : '📄';
                                        const sz = typeof EduFileVault !== 'undefined' ? EduFileVault.formatSize(f.file?.size) : '';
                                        return `
                                            <article class="ks-sup46-file-item">
                                                <div class="ks-sup46-fi-top">
                                                    <span class="ks-sup46-fi-ico">${ico}</span>
                                                    <div style="flex:1; min-width:0;">
                                                        <span class="ks-group-chip" style="margin-bottom:3px; display:inline-block;">${supEsc(f.jenis)}</span>
                                                        <strong class="ks-sup46-fi-title">${supEsc(f.judul)}</strong>
                                                        <div class="siswa-cell-sub">${supEsc(f.file?.name || '')} • ${(f.file?.ext || '').toUpperCase()} (${supEsc(sz)})</div>
                                                        <div class="siswa-cell-sub">Diunggah ${supEsc(supFormatWaktu(f.uploadedAt))}</div>
                                                        ${f.catatanGuru ? `<div class="siswa-cell-sub" style="color:#334155; margin-top:3px;">💬 ${supEsc(f.catatanGuru)}</div>` : ''}
                                                    </div>
                                                </div>
                                                <div class="ks-sup46-fi-acts no-print">
                                                    <button type="button" class="btn-sm btn-soft-primary"
                                                        onclick="EduDocViewer.openModal('${supEsc(f.file?.fileId || '')}', '${supEsc(f.judul)} — ${supEsc(t.nama)}')">
                                                        👁️ Baca File
                                                    </button>
                                                    <button type="button" class="btn-sm btn-soft-neutral"
                                                        onclick="EduFileVault.downloadFile('${supEsc(f.file?.fileId || '')}', '${supEsc(f.file?.name || '')}')">
                                                        ⬇️ Unduh
                                                    </button>
                                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Berkas"
                                                        onclick="ksSupHapusBerkas('${supEsc(f.id)}', false)">
                                                        🗑️
                                                    </button>
                                                </div>
                                            </article>
                                        `;
                                    }).join('')}
                                </div>
                            `}
                        </section>
                    `;
                }).join('')}
            </div>
        `}
    `;
}

// =========================================================
// 6. MODAL ATUR / EDIT JADWAL SUPERVISI (SIMPAN & KUNCI)
// =========================================================
function ksSupTutupModal() {
    const root = document.getElementById('ks-sup-modal-root');
    if (root) root.innerHTML = '';
}
window.ksSupTutupModal = ksSupTutupModal;

function ksSupBukaModalJadwal(teacherId) {
    if (!window._ksSupLastCtx) return;
    const { ctx } = window._ksSupLastCtx;
    const { teachers } = ksSupGetSchoolTeachers(ctx);
    const t = teachers.find(x => x.id === teacherId);
    if (!t) return;

    const sc = t.schedule || {};
    const root = document.getElementById('ks-sup-modal-root');
    if (!root) return;

    const defaultTempat = t.isMapel ? 'Ruang Kelas Sesuai Jadwal' : (t.tugasLabel.replace(/^Wali\s+/i, '') || 'Ruang Kelas');

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksSupTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 560px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">JADWAL SUPERVISI AKADEMIK</span>
                        <h3>${sc.tanggal ? '✏️ Edit Jadwal Supervisi' : '🗓️ Atur Jadwal Supervisi Guru'}</h3>
                        <p><strong>${supEsc(t.nama)}</strong> • ${supEsc(t.tugasLabel)}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksSupTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksSupSimpanJadwal(event, '${supEsc(t.id)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="sup-jd-tgl">Tanggal Supervisi *</label>
                                <input type="date" id="sup-jd-tgl" class="form-control" value="${supEsc(sc.tanggal || supTodayStr())}" required>
                            </div>
                            <div class="form-group">
                                <label for="sup-jd-mulai">Jam Mulai *</label>
                                <input type="time" id="sup-jd-mulai" class="form-control" value="${supEsc(sc.jamMulai || '08:00')}" required>
                            </div>
                            <div class="form-group">
                                <label for="sup-jd-selesai">Jam Selesai</label>
                                <input type="time" id="sup-jd-selesai" class="form-control" value="${supEsc(sc.jamSelesai || '09:30')}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="sup-jd-tahap">Tahapan Supervisi *</label>
                            <select id="sup-jd-tahap" class="form-control" required>
                                ${KS_SUP_TAHAP_LIST.map(th => `<option value="${th}" ${(sc.tahap || KS_SUP_TAHAP_LIST[1]) === th ? 'selected' : ''}>${th}</option>`).join('')}
                            </select>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="sup-jd-fokus">Mapel / Fokus Observasi *</label>
                                <input type="text" id="sup-jd-fokus" class="form-control"
                                    placeholder="Contoh: Matematika — Pembelajaran Mendalam"
                                    value="${supEsc(sc.fokus || (t.isMapel ? (t.mapelDiampu || 'Observasi Pembelajaran') : 'Observasi Pembelajaran Mendalam'))}" required>
                            </div>
                            <div class="form-group">
                                <label for="sup-jd-tempat">Ruang / Lokasi</label>
                                <input type="text" id="sup-jd-tempat" class="form-control"
                                    value="${supEsc(sc.tempat || defaultTempat)}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="sup-jd-cat">Catatan Persiapan untuk Guru</label>
                            <textarea id="sup-jd-cat" class="form-control" rows="2"
                                placeholder="Contoh: Mohon menyiapkan RPM/Modul Ajar, LKPD, dan daftar nilai terbaru sebelum observasi dimulai.">${supEsc(sc.catatan || '')}</textarea>
                            <span class="field-hint">Jadwal dan catatan ini akan langsung tampil pada kartu pengingat di Dashboard Guru.</span>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksSupTutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan & Kunci Jadwal</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksSupSimpanJadwal(event, teacherId) {
    event.preventDefault();
    if (!window._ksSupLastCtx) return;
    const { sess, ctx } = window._ksSupLastCtx;
    const store = ksSupGetSchoolStore(ctx.school.id);

    store.schedules[teacherId] = {
        tanggal:    document.getElementById('sup-jd-tgl')?.value || supTodayStr(),
        jamMulai:   document.getElementById('sup-jd-mulai')?.value || '08:00',
        jamSelesai: document.getElementById('sup-jd-selesai')?.value || '',
        tahap:      document.getElementById('sup-jd-tahap')?.value || KS_SUP_TAHAP_LIST[1],
        fokus:      (document.getElementById('sup-jd-fokus')?.value || '').trim(),
        tempat:     (document.getElementById('sup-jd-tempat')?.value || '').trim(),
        catatan:    (document.getElementById('sup-jd-cat')?.value || '').trim(),
        locked:     true,
        updatedAt:  new Date().toISOString()
    };

    ksSupSaveSchoolStore(ctx.school.id, store);
    ksSupTutupModal();
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Atur Jadwal Supervisi', 'Portal Kepala Sekolah', `Jadwal supervisi pada ${store.schedules[teacherId].tanggal}`, sess);
    }
    if (typeof showToast === 'function') {
        showToast('🔒 Jadwal supervisi disimpan & otomatis tampil sebagai pengingat di Dashboard Guru.', 'success');
    }
    ksSupRefreshUI();
}

function ksSupHapusJadwal(teacherId) {
    if (!window._ksSupLastCtx) return;
    if (!confirm('Hapus jadwal supervisi guru ini? Pengingat di Dashboard Guru juga akan dihilangkan.')) return;
    const { ctx } = window._ksSupLastCtx;
    const store = ksSupGetSchoolStore(ctx.school.id);
    delete store.schedules[teacherId];
    ksSupSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') showToast('Jadwal supervisi dihapus.', 'info');
    ksSupRefreshUI();
}

// =========================================================
// 7. HALAMAN KHUSUS UPLOAD BERKAS SUPERVISI GURU (#/supervisi-upload/:token)
// =========================================================
function renderHalamanUploadSupervisiGuru(token) {
    const appEl = document.getElementById('app');
    if (!appEl) return false;

    const resolved = ksSupResolveToken(token);
    if (!resolved) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <div class="ks-setor-wrap">
                    <section class="ks-placeholder-card" style="text-align:center; padding:36px 24px;">
                        <div style="font-size:2.4rem; margin-bottom:10px;">📋</div>
                        <h2 style="margin:0 0 8px;">Tautan Upload Berkas Supervisi Tidak Valid</h2>
                        <p style="color:#64748b; max-width:480px; margin:0 auto 18px;">
                            Link supervisi tidak ditemukan atau akun guru sedang nonaktif. Hubungi Kepala Sekolah untuk mendapatkan tautan terbaru.
                        </p>
                        <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/'">
                            ← Kembali ke Halaman Utama
                        </button>
                    </section>
                </div>
            </div>
        `;
        return true;
    }

    window._ksSupUploadState.activeToken = resolved.token;
    const st = window._ksSupUploadState;
    const store = ksSupGetSchoolStore(resolved.school.id);
    const mySchedule = store.schedules[resolved.teacher.id] || null;
    const myFiles = (store.files || []).filter(f => f.teacherId === resolved.teacher.id);

    const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
    const isKepsekPreview = sess?.role === 'kepsek';
    const isGuruSelf = sess?.role === 'guru' && sess?.userId === resolved.teacher.id;
    const isReadOnlyMon = typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive();

    const backAction = isKepsekPreview
        ? `ksNavigate('/kepsek/supervisi-akademik')`
        : (isGuruSelf ? `navigateTo('/guru/dashboard')` : `window.location.hash='#/'`);
    const backLabel = isKepsekPreview
        ? '← Kembali ke Supervisi Akademik'
        : (isGuruSelf ? '← Kembali ke Dashboard Guru' : '← Halaman Login');

    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar">
                <div class="ks-setor-topbar-inner">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge">📋</span>
                        <div>
                            <strong>Portal Pengiriman Berkas Supervisi Akademik</strong>
                            <span>${supEsc(resolved.school.nama)} • NPSN ${supEsc(resolved.school.npsn)}</span>
                        </div>
                    </div>
                    <button type="button" class="ks-btn-outline" onclick="${backAction}">
                        ${backLabel}
                    </button>
                </div>
            </header>

            <main class="ks-setor-wrap">
                ${isKepsekPreview ? `
                    <div class="ks-att-cross-alert" style="margin-bottom:16px;">
                        👁️ <strong>Pratinjau Link Supervisi (Sesi Kepala Sekolah):</strong> Ini adalah halaman resmi yang digunakan oleh <strong>${supEsc(resolved.teacher.nama)}</strong> untuk mengirim file supervisi (PDF, DOCX, JPG/PNG).
                    </div>
                ` : ''}

                <section class="ks-hero-banner" style="margin-bottom:18px;">
                    <div class="ks-hero-text">
                        <span class="ks-hero-eyebrow">TAUTAN KHUSUS INSTRUMEN SUPERVISI</span>
                        <h2>${supEsc(resolved.teacher.nama)}</h2>
                        <p>
                            <strong>${supEsc(resolved.tugasLabel)}</strong> • ${supEsc(resolved.school.nama)}.
                            Kirimkan berkas persiapan dan instrumen supervisi Anda dalam format <strong>PDF, Word (.docx), atau Foto (JPG/PNG)</strong>. Berkas langsung tersusun rapi pada folder nama Anda di Portal Kepala Sekolah.
                        </p>
                    </div>
                    <div class="ks-hero-status-box">
                        <span class="ks-hero-status-label">Jadwal Supervisi Anda</span>
                        ${mySchedule && mySchedule.tanggal ? `
                            <strong style="font-size:1rem;">${supEsc(supFormatTanggalPanjang(mySchedule.tanggal))}</strong>
                            <small>🕒 ${supEsc(mySchedule.jamMulai || '08:00')}${mySchedule.jamSelesai ? ' – ' + supEsc(mySchedule.jamSelesai) : ''} • ${supEsc(mySchedule.fokus || '')}</small>
                        ` : `
                            <strong style="font-size:1rem; color:#e2e8f0;">Belum Dijadwalkan</strong>
                            <small>Anda tetap dapat mengunggah berkas persiapan supervisi lebih awal.</small>
                        `}
                    </div>
                </section>

                ${mySchedule?.catatan ? `
                    <div class="ks-gtk-info-strip" style="margin-top:0; margin-bottom:16px;">
                        <span>📌 <strong>Catatan Persiapan Kepala Sekolah:</strong> ${supEsc(mySchedule.catatan)}</span>
                    </div>
                ` : ''}

                <section class="ks-pf-card" style="margin-bottom:18px;">
                    <div class="ks-pf-card-head">
                        <div>
                            <div class="ks-pf-title-row">
                                <h3>📤 Unggah File Instrumen Supervisi</h3>
                            </div>
                            <p>Mendukung format <strong>.PDF, .DOCX, .JPG, dan .PNG</strong> (maksimal 25 MB per file).</p>
                        </div>
                    </div>

                    ${isReadOnlyMon ? `
                        <div class="ks-pf-empty-box">🔒 Pengunggahan dinonaktifkan selama Mode Pemantauan Hanya Lihat.</div>
                    ` : `
                        <form onsubmit="ksSupUploadSubmit(event)">
                            <div class="ks-pf-grid-2">
                                <div class="form-group">
                                    <label for="sup-up-jenis">Jenis Berkas Supervisi *</label>
                                    <select id="sup-up-jenis" class="form-control" required>
                                        ${KS_SUP_JENIS_BERKAS.map(j => `<option value="${j}">${j}</option>`).join('')}
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label for="sup-up-judul">Judul Dokumen / Keterangan *</label>
                                    <input type="text" id="sup-up-judul" class="form-control"
                                        placeholder="Contoh: RPM Matematika Pertemuan Supervisi Kelas IV" required>
                                </div>
                            </div>

                            <div class="form-group">
                                <label for="sup-up-cat">Catatan Singkat untuk Kepala Sekolah (Opsional)</label>
                                <input type="text" id="sup-up-cat" class="form-control"
                                    placeholder="Contoh: Dilengkapi LKPD dan rubrik asesmen formatif">
                            </div>

                            <div class="form-group">
                                <label>Pilih File (Format: <strong>.PDF, .DOCX, .JPG, .PNG</strong>) *</label>
                                <div class="ks-kur-dropzone"
                                    onclick="document.getElementById('sup-up-file-in').click()"
                                    ondragover="event.preventDefault(); this.classList.add('is-drag');"
                                    ondragleave="this.classList.remove('is-drag');"
                                    ondrop="ksSupUploadHandleDrop(event)">
                                    <input type="file" id="sup-up-file-in"
                                        accept=".pdf,.docx,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                                        style="display:none;" onchange="ksSupUploadHandlePick(this.files[0])">
                                    <div class="ks-kur-dz-ico">📕 📘 🖼️</div>
                                    <div id="sup-up-pick-label" class="ks-kur-dz-text">
                                        ${st.pendingFile
                                            ? `<strong>✓ Siap dikirim:</strong> ${supEsc(st.pendingFile.name)} (${EduFileVault.formatSize(st.pendingFile.size)})`
                                            : '<strong>Klik untuk memilih file</strong> atau seret file <strong>PDF / DOCX / JPG / PNG</strong> ke area ini'}
                                    </div>
                                </div>
                            </div>

                            <div class="ks-pf-form-actions">
                                <button type="submit" id="btn-sup-up-kirim" class="ks-btn-primary">
                                    🚀 Kirim File Supervisi ke Kepala Sekolah
                                </button>
                            </div>
                        </form>
                    `}
                </section>

                <section class="ks-pf-card">
                    <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                        <div>
                            <div class="ks-pf-title-row">
                                <h3>📁 Berkas Supervisi Anda (${myFiles.length})</h3>
                            </div>
                            <p>Daftar berkas yang sudah masuk ke folder supervisi Anda di Portal Kepala Sekolah.</p>
                        </div>
                    </div>

                    ${myFiles.length === 0 ? `
                        <div class="ks-pf-empty-box">Belum ada berkas supervisi yang Anda unggah.</div>
                    ` : `
                        <div class="ks-sup46-file-grid">
                            ${myFiles.map(f => {
                                const ico = typeof EduFileVault !== 'undefined' ? EduFileVault.getFileIcon(f.file?.ext) : '📄';
                                const sz = typeof EduFileVault !== 'undefined' ? EduFileVault.formatSize(f.file?.size) : '';
                                return `
                                    <article class="ks-sup46-file-item">
                                        <div class="ks-sup46-fi-top">
                                            <span class="ks-sup46-fi-ico">${ico}</span>
                                            <div style="flex:1; min-width:0;">
                                                <span class="ks-group-chip" style="margin-bottom:3px; display:inline-block;">${supEsc(f.jenis)}</span>
                                                <strong class="ks-sup46-fi-title">${supEsc(f.judul)}</strong>
                                                <div class="siswa-cell-sub">${supEsc(f.file?.name || '')} • ${(f.file?.ext || '').toUpperCase()} (${supEsc(sz)})</div>
                                                <div class="siswa-cell-sub">Dikirim ${supEsc(supFormatWaktu(f.uploadedAt))}</div>
                                            </div>
                                        </div>
                                        <div class="ks-sup46-fi-acts">
                                            <button type="button" class="btn-sm btn-soft-primary"
                                                onclick="EduDocViewer.openModal('${supEsc(f.file?.fileId || '')}', '${supEsc(f.judul)}')">
                                                👁️ Lihat File
                                            </button>
                                            <button type="button" class="btn-sm btn-soft-neutral"
                                                onclick="EduFileVault.downloadFile('${supEsc(f.file?.fileId || '')}', '${supEsc(f.file?.name || '')}')">
                                                ⬇️ Unduh
                                            </button>
                                            ${!isReadOnlyMon ? `
                                                <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus"
                                                    onclick="ksSupHapusBerkas('${supEsc(f.id)}', true, '${supEsc(resolved.school.id)}')">
                                                    🗑️
                                                </button>
                                            ` : ''}
                                        </div>
                                    </article>
                                `;
                            }).join('')}
                        </div>
                    `}
                </section>
            </main>
        </div>
    `;

    window.scrollTo({ top: 0, behavior: 'instant' });
    return true;
}

function ksSupUploadHandleDrop(event) {
    event.preventDefault();
    event.currentTarget?.classList?.remove('is-drag');
    const file = event.dataTransfer?.files?.[0];
    if (file) ksSupUploadHandlePick(file);
}

function ksSupUploadHandlePick(file) {
    if (!file) return;
    const check = EduFileVault.validateFile(file, ['pdf', 'docx', 'jpg', 'jpeg', 'png']);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    window._ksSupUploadState.pendingFile = file;
    const lbl = document.getElementById('sup-up-pick-label');
    if (lbl) {
        lbl.innerHTML = `<strong>✓ Siap dikirim:</strong> ${supEsc(file.name)} (${EduFileVault.formatSize(file.size)})`;
    }
}

async function ksSupUploadSubmit(event) {
    event.preventDefault();
    const resolved = ksSupResolveToken(window._ksSupUploadState.activeToken);
    const file = window._ksSupUploadState.pendingFile;
    if (!resolved) return;

    if (!file) {
        if (typeof showToast === 'function') showToast('Pilih file supervisi (PDF, DOCX, JPG, atau PNG) terlebih dahulu.', 'warning');
        return;
    }

    const btn = document.getElementById('btn-sup-up-kirim');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Mengunggah berkas...'; }

    try {
        const fileMeta = await EduFileVault.saveFile(file, {
            schoolId: resolved.school.id,
            category: 'supervisi'
        });

        const jenis = document.getElementById('sup-up-jenis')?.value || KS_SUP_JENIS_BERKAS[0];
        const judul = (document.getElementById('sup-up-judul')?.value || file.name).trim();
        const catatanGuru = (document.getElementById('sup-up-cat')?.value || '').trim();

        const store = ksSupGetSchoolStore(resolved.school.id);
        store.files.unshift({
            id: 'supf_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            teacherId: resolved.teacher.id,
            teacherName: resolved.teacher.nama,
            teacherTugas: resolved.tugasLabel,
            jenis,
            judul,
            catatanGuru,
            file: fileMeta,
            uploadedAt: new Date().toISOString()
        });

        ksSupSaveSchoolStore(resolved.school.id, store);
        window._ksSupUploadState.pendingFile = null;

        if (typeof gtkLogRecordActivity === 'function') {
            gtkLogRecordActivity(
                resolved.school.id,
                resolved.teacher.id,
                resolved.teacher.nama,
                resolved.teacher.subRole || 'Guru',
                'Unggah Berkas Supervisi',
                'Supervisi Akademik',
                `${jenis}: ${judul}`
            );
        }

        if (typeof showToast === 'function') {
            showToast('✅ Berkas supervisi berhasil dikirim dan tersusun pada folder Anda di Portal Kepala Sekolah!', 'success');
        }
        renderHalamanUploadSupervisiGuru(resolved.token);
    } catch (err) {
        console.error('[Tahap 46 - Upload Supervisi]', err);
        if (typeof showToast === 'function') showToast('Gagal mengunggah berkas: ' + (err?.message || ''), 'error');
        if (btn) { btn.disabled = false; btn.textContent = '🚀 Kirim File Supervisi ke Kepala Sekolah'; }
    }
}

function ksSupHapusBerkas(fileRecId, fromUploadPortal = false, schoolIdOverride = '') {
    if (!confirm('Hapus berkas supervisi ini beserta filenya dari brankas?')) return;
    const schoolId = schoolIdOverride || window._ksSupLastCtx?.ctx?.school?.id || '';
    if (!schoolId) return;

    const store = ksSupGetSchoolStore(schoolId);
    const target = (store.files || []).find(f => f.id === fileRecId);
    store.files = (store.files || []).filter(f => f.id !== fileRecId);
    ksSupSaveSchoolStore(schoolId, store);

    if (target?.file?.fileId && typeof EduFileVault !== 'undefined') {
        EduFileVault.deleteFile(target.file.fileId).catch(() => {});
    }
    if (typeof showToast === 'function') showToast('Berkas supervisi dihapus.', 'info');

    if (fromUploadPortal) {
        renderHalamanUploadSupervisiGuru(window._ksSupUploadState.activeToken);
    } else {
        ksSupRefreshUI();
    }
}

// =========================================================
// 8. KARTU PENGINGAT JADWAL SUPERVISI DI DASHBOARD GURU
// =========================================================
function sisipkanPengingatSupervisiDiDashboardGuru() {
    try {
        if (supGetHashPath() !== '/guru/dashboard') return;
        const sess = typeof getSesiGuruAktifUntukPresensi === 'function'
            ? getSesiGuruAktifUntukPresensi()
            : null;
        if (!sess || !sess.userId || !sess.schoolId) return;

        const main = document.querySelector('#app main') || document.querySelector('.guru-main');
        if (!main) return;

        document.getElementById('guru-sup46-reminder-strip')?.remove();

        const store = ksSupGetSchoolStore(sess.schoolId);
        const mySchedule = store.schedules[sess.userId] || null;
        const myResult = store.results[sess.userId] || null;
        const hasResult = Boolean(myResult && myResult.locked && myResult.predikat);

        // Hanya tampilkan kartu pengingat jika guru punya jadwal supervisi ATAU sudah ada hasil supervisi
        if ((!mySchedule || !mySchedule.tanggal) && !hasResult) return;

        const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
        const userObj = users.find(u => u.id === sess.userId) || { id: sess.userId, schoolId: sess.schoolId, username: sess.username, nama: sess.nama };
        const token = ksSupGetTeacherToken(userObj);
        const myFileCount = (store.files || []).filter(f => f.teacherId === sess.userId).length;

        const strip = document.createElement('section');
        strip.id = 'guru-sup46-reminder-strip';
        strip.className = `guru-sup46-strip no-print ${hasResult ? 'is-done' : 'is-scheduled'}`;

        if (mySchedule && mySchedule.tanggal && !hasResult) {
            strip.innerHTML = `
                <div class="guru-att-left">
                    <span class="guru-att-ico">📋</span>
                    <div>
                        <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
                            <strong>Anda Dijadwalkan Supervisi Akademik</strong>
                            ${supCountdownBadgeHTML(mySchedule.tanggal)}
                        </div>
                        <span>
                            <strong>${supEsc(supFormatTanggalPanjang(mySchedule.tanggal))}</strong> • Pukul ${supEsc(mySchedule.jamMulai || '08:00')}${mySchedule.jamSelesai ? '–' + supEsc(mySchedule.jamSelesai) : ''}
                            • Fokus: ${supEsc(mySchedule.fokus || 'Observasi Pembelajaran')}
                            ${mySchedule.catatan ? ` • <em>Catatan Kepsek: ${supEsc(mySchedule.catatan)}</em>` : ''}
                        </span>
                    </div>
                </div>
                <div class="guru-att-right">
                    <button type="button" class="ks-btn-primary" style="padding:7px 14px; font-size:0.8rem;"
                        onclick="ksSupBukaHalamanUpload('${supEsc(token)}')">
                        📤 Unggah Berkas Supervisi (${myFileCount})
                    </button>
                </div>
            `;
        } else {
            strip.innerHTML = `
                <div class="guru-att-left">
                    <span class="guru-att-ico">🏅</span>
                    <div>
                        <strong>Hasil Supervisi Akademik Anda Telah Terbit — Predikat: ${supEsc(myResult.predikat)}</strong>
                        <span>Periode ${supEsc(store.config.periode)} • Klik tombol di kanan untuk membaca rincian evaluasi & saran Kepala Sekolah.</span>
                    </div>
                </div>
                <div class="guru-att-right">
                    <button type="button" class="ks-btn-primary" style="padding:7px 14px; font-size:0.8rem;"
                        onclick="window.location.hash='#/hasil-supervisi/${supEsc(token)}'">
                        📄 Lihat Hasil Supervisi
                    </button>
                    <button type="button" class="btn-sm btn-soft-neutral"
                        onclick="ksSupBukaHalamanUpload('${supEsc(token)}')">
                        📂 Berkas (${myFileCount})
                    </button>
                </div>
            `;
        }

        const anchor =
            document.getElementById('guru-setor-kur45-strip') ||
            document.getElementById('guru-daily-att-widget') ||
            document.getElementById('gm-workspace-strip') ||
            document.getElementById('tenant-context-pill-bar');

        if (anchor && anchor.parentNode === main) {
            anchor.insertAdjacentElement('afterend', strip);
        } else {
            main.prepend(strip);
        }
    } catch (err) {
        console.error('[Tahap 46 - Pengingat Supervisi Guru]', err);
    }
}
window.sisipkanPengingatSupervisiDiDashboardGuru = sisipkanPengingatSupervisiDiDashboardGuru;

// =========================================================
// 9. AKSI NAVIGASI, FILTER, SALIN LINK & ROUTER UPLOAD
// =========================================================
function ksSupSwitchTab(tabId) {
    window._ksSupState.activeTab = tabId;
    ksSupRefreshUI();
}
window.ksSupSwitchTab = ksSupSwitchTab;

function ksSupToggleEditPeriode(flag) {
    window._ksSupState.editPeriode = Boolean(flag);
    ksSupRefreshUI();
}

function ksSupSimpanPeriode(event) {
    event.preventDefault();
    if (!window._ksSupLastCtx) return;
    const { ctx } = window._ksSupLastCtx;
    const store = ksSupGetSchoolStore(ctx.school.id);
    const tp = (document.getElementById('sup-cfg-tp')?.value || '2026/2027').trim();
    const sem = document.getElementById('sup-cfg-sem')?.value || 'Ganjil';

    store.config = {
        ...store.config,
        tahunPelajaran: tp,
        semester: sem,
        periode: `Semester ${sem} ${tp}`,
        configured: true,
        updatedAt: new Date().toISOString()
    };
    ksSupSaveSchoolStore(ctx.school.id, store);
    window._ksSupState.editPeriode = false;
    if (typeof showToast === 'function') showToast(`✓ Periode supervisi diubah ke ${store.config.periode}.`, 'success');
    ksSupRefreshUI();
}

function ksSupSetFilter(key, val) {
    window._ksSupState[key] = val;
    ksSupRefreshUI();
    if (key === 'search' || key === 'instrumenSearch') {
        const cls = key === 'search' ? '.ks-sup46-search' : '.ks-sup46-isearch';
        const inp = document.querySelector(cls);
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksSupLihatFolderGuru(teacherId) {
    window._ksSupState.activeTab = 'instrumen';
    window._ksSupState.instrumenFilterGuru = teacherId;
    ksSupRefreshUI();
}

function ksSupSalinLink(encUrl, namaGuru) {
    const url = decodeURIComponent(encUrl || '');
    const done = () => {
        if (typeof showToast === 'function') {
            showToast(`📋 Link upload supervisi khusus ${namaGuru} berhasil disalin!`, 'success');
        }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(() => prompt('Salin link supervisi:', url));
    } else {
        prompt('Salin link supervisi:', url);
    }
}

function ksSupBukaHalamanUpload(token) {
    if (typeof navigateTo === 'function') navigateTo('/supervisi-upload/' + token);
    else window.location.hash = '#/supervisi-upload/' + token;
}

function ksSupRefreshUI() {
    const root = document.getElementById('ks-sup-root');
    if (!root || !window._ksSupLastCtx) return;
    const { sess, ctx } = window._ksSupLastCtx;
    root.innerHTML = ksSupBuildFullHTML(sess, ctx);
}
window.ksSupRefreshUI = ksSupRefreshUI;

// Daftarkan Halaman Supervisi Akademik ke Router Kepala Sekolah
window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};
window.KEPSEK_PAGE_RENDERERS['/kepsek/supervisi-akademik'] = function (sess, ctx) {
    window._ksSupLastCtx = { sess, ctx };
    window._ksSupState.editPeriode = false;
    return `<div id="ks-sup-root">${ksSupBuildFullHTML(sess, ctx)}</div>`;
};

// Router Halaman Upload Khusus Supervisi (#/supervisi-upload/:token)
function sup46HandleUploadRoute(path) {
    if (!path || !path.startsWith('/supervisi-upload/')) return false;
    const token = path.slice('/supervisi-upload/'.length);
    return renderHalamanUploadSupervisiGuru(token);
}

window.addEventListener('hashchange', (event) => {
    const p = supGetHashPath();
    if (p.startsWith('/supervisi-upload/')) {
        event.stopImmediatePropagation();
        sup46HandleUploadRoute(p);
        return;
    }
    setTimeout(sisipkanPengingatSupervisiDiDashboardGuru, 210);
}, true);

window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isSup46Wrapped) {
        const origRoute = window.handleRouteChange;
        window.handleRouteChange = function (...args) {
            const p = supGetHashPath();
            if (p.startsWith('/supervisi-upload/')) {
                return sup46HandleUploadRoute(p);
            }
            return origRoute.apply(this, args);
        };
        window.handleRouteChange._isSup46Wrapped = true;
    }

    setTimeout(() => {
        const p = supGetHashPath();
        if (p.startsWith('/supervisi-upload/')) {
            sup46HandleUploadRoute(p);
        } else {
            sisipkanPengingatSupervisiDiDashboardGuru();
        }
    }, 220);
});