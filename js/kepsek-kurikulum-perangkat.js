/* =========================================================
   TAHAP 45: PERANGKAT PEMBELAJARAN, FOTO KEGIATAN, PROSEM & PROTA
   - LINK SETOR UNIK OTOMATIS PER GURU (#/setor-perangkat/:token)
   - MATRIKS KELENGKAPAN ADMINISTRASI GURU & CETAK REKAP
   - PARAF VERIFIKASI DIGITAL KEPSEK (SETUJUI / MINTA REVISI)
   - SINKRONISASI OTOMATIS 2.2 RPM + PITA PINTAS DASHBOARD GURU
   ========================================================= */

const KS_KUR45_CATEGORIES = {
    perangkat: {
        id: 'perangkat',
        label: 'Perangkat Pembelajaran',
        short: 'Perangkat Ajar',
        icon: '📚',
        accept: '.pdf,.docx,.xlsx,.xls,.jpg,.jpeg,.png',
        allowedExts: ['pdf', 'docx', 'xlsx', 'xls', 'jpg', 'jpeg', 'png'],
        hint: 'Modul Ajar, RPM, ATP, LKPD, atau Bahan Ajar (PDF, DOCX, Excel, JPG/PNG).'
    },
    foto: {
        id: 'foto',
        label: 'Foto Kegiatan Pembelajaran',
        short: 'Foto Kegiatan',
        icon: '📷',
        accept: '.jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp',
        allowedExts: ['jpg', 'jpeg', 'png', 'webp'],
        hint: 'Dokumentasi praktik mengajar, proyek kokurikuler, atau aktivitas kelas (JPG, PNG, WEBP).'
    },
    prosem: {
        id: 'prosem',
        label: 'Program Semester (Prosem)',
        short: 'Prosem',
        icon: '📅',
        accept: '.pdf,.docx,.xlsx,.xls',
        allowedExts: ['pdf', 'docx', 'xlsx', 'xls'],
        hint: 'Dokumen Program Semester (Format DOCX, PDF, atau Excel XLSX/XLS).'
    },
    prota: {
        id: 'prota',
        label: 'Program Tahunan (Prota)',
        short: 'Prota',
        icon: '🗓️',
        accept: '.pdf,.docx,.xlsx,.xls',
        allowedExts: ['pdf', 'docx', 'xlsx', 'xls'],
        hint: 'Dokumen Program Tahunan (Format DOCX, PDF, atau Excel XLSX/XLS).'
    }
};

window._ksKur45State = {
    subView: 'kotak_masuk', // 'kotak_masuk' | 'link_matriks' | 'rpm_sync'
    filterTeacherId: 'all',
    filterCategory: 'all',
    filterStatus: 'all',
    search: ''
};

window._ksKur45PortalState = {
    activeToken: '',
    selectedCategory: 'perangkat',
    pendingFile: null
};

function kur45Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function kur45FormatWaktu(isoStr) {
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

function kur45GetHashPath() {
    return window.location.hash.replace(/^#/, '').split('?')[0] || '/';
}

// =========================================================
// 1. GENERATOR TOKEN LINK SETOR DETERMINISTIK PER GURU
//    (OTOMATIS TERSEDIA UNTUK GURU LAMA MAUPUN BARU DAFTAR)
// =========================================================
function kur45HashStr(str = '') {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

function ksKur45GetTeacherToken(userObj) {
    if (!userObj || !userObj.id) return '';
    const slugUser = String(userObj.username || userObj.nama || 'guru')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 18) || 'guru';
    const sig = kur45HashStr(`${userObj.schoolId || 'sch'}_${userObj.id}`);
    return `${slugUser}-${sig}`;
}

function ksKur45BuildTeacherShareUrl(userObj) {
    const token = ksKur45GetTeacherToken(userObj);
    const base = window.location.href.split('#')[0];
    return `${base}#/setor-perangkat/${token}`;
}

function ksKur45ResolveToken(rawToken) {
    if (typeof initTenantAndMapelCore === 'function') initTenantAndMapelCore();
    const cleanToken = decodeURIComponent(String(rawToken || '').trim()).replace(/\/+$/, '');
    if (!cleanToken) return null;

    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const schools = typeof getDaftarSekolahTerdaftar === 'function' ? getDaftarSekolahTerdaftar() : [];

    const teacher = users.find(u =>
        u.role === 'guru' &&
        u.status !== 'nonaktif' &&
        u.status !== 'pending' &&
        (ksKur45GetTeacherToken(u).toLowerCase() === cleanToken.toLowerCase() || u.id === cleanToken)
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
        token: ksKur45GetTeacherToken(teacher),
        teacher,
        school,
        clsObj,
        classes,
        tugasLabel
    };
}

// =========================================================
// 2. SINKRONISASI OTOMATIS 2.2 RPM DARI PORTAL GURU
// =========================================================
function kur45CollectSyncedRpm(ctx, teachers) {
    const classes = Array.isArray(ctx.classes) ? ctx.classes : [];
    const rpmItems = [];

    classes.forEach(cls => {
        const rawList = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
            ? EduDB.getForClass(cls.id, 'rpm_list', [])
            : [];
        if (!Array.isArray(rawList) || rawList.length === 0) return;

        const wali = teachers.find(t => t.subRole !== 'Guru Mapel' && t.classId === cls.id);

        rawList.forEach((rpm, idx) => {
            if (!rpm || typeof rpm !== 'object') return;
            const mapel = String(rpm.mapel || rpm.mataPelajaran || 'Umum').trim();
            const judul = String(rpm.judul || rpm.materi || rpm.topik || rpm.bab || `RPM ${mapel} #${idx + 1}`).trim();
            const gmMatch = teachers.find(t =>
                t.subRole === 'Guru Mapel' &&
                (typeof kur44CocokMapel === 'function'
                    ? kur44CocokMapel(mapel, t.mapelDiampu)
                    : mapel.toLowerCase().includes(String(t.mapelDiampu || '').toLowerCase()))
            );
            const owner = (rpm.createdByUserId && teachers.find(t => t.id === rpm.createdByUserId)) || gmMatch || wali || null;

            rpmItems.push({
                id: String(rpm.id || `rpm_${cls.id}_${idx}`),
                classId: cls.id,
                namaKelas: cls.namaKelas,
                fase: cls.fase || rpm.fase || '',
                teacherId: owner?.id || '',
                teacherName: rpm.guru || rpm.namaGuru || owner?.nama || 'Guru Kelas',
                mapel,
                judul,
                alokasiWaktu: rpm.alokasiWaktu || rpm.jp || '',
                tanggal: String(rpm.tanggal || rpm.createdAt || rpm.updatedAt || '').slice(0, 10),
                raw: rpm
            });
        });
    });

    return rpmItems;
}

// =========================================================
// 3. RENDER SUB-TAB 3 DI PORTAL KEPSEK: PERANGKAT, PROTA & PROSEM
// =========================================================
function ksKurBuildTabPerangkatHTML(sess, ctx, store) {
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const teachers = users.filter(u =>
        u.schoolId === ctx.school.id &&
        u.role === 'guru' &&
        u.status !== 'nonaktif' &&
        u.status !== 'pending'
    );
    const classes = Array.isArray(ctx.classes) ? ctx.classes : [];
    const submissions = Array.isArray(store.submissions) ? store.submissions : [];
    const syncedRpms = kur45CollectSyncedRpm(ctx, teachers);
    const st = window._ksKur45State;

    // Hitung kepatuhan per guru untuk Matriks Kelengkapan
    const teacherRows = teachers.map(t => {
        const clsObj = classes.find(c => c.id === t.classId);
        const tugas = t.subRole === 'Guru Mapel'
            ? `Guru ${t.mapelDiampu || 'Mapel'}`
            : (clsObj ? clsObj.namaKelas : `Kelas ${t.kelasDiampu || '-'}`);

        const subs = submissions.filter(s => s.teacherId === t.id);
        const cProta = subs.filter(s => s.category === 'prota').length;
        const cProsem = subs.filter(s => s.category === 'prosem').length;
        const cPerangkat = subs.filter(s => s.category === 'perangkat').length;
        const cRpm = syncedRpms.filter(r => r.teacherId === t.id).length;
        const cFoto = subs.filter(s => s.category === 'foto').length;

        const kelengkapan = (cProta > 0 ? 1 : 0) + (cProsem > 0 ? 1 : 0) + ((cPerangkat + cRpm) > 0 ? 1 : 0) + (cFoto > 0 ? 1 : 0);
        const pendingCount = subs.filter(s => s.status === 'menunggu').length;
        const revisiCount = subs.filter(s => s.status === 'revisi').length;

        return {
            teacher: t,
            tugas,
            token: ksKur45GetTeacherToken(t),
            shareUrl: ksKur45BuildTeacherShareUrl(t),
            cProta,
            cProsem,
            cPerangkat,
            cRpm,
            cFoto,
            totalFiles: subs.length,
            kelengkapan,
            pendingCount,
            revisiCount
        };
    });

    const jmlMenunggu = submissions.filter(s => s.status === 'menunggu').length;
    const jmlDisetujui = submissions.filter(s => s.status === 'disetujui').length;
    const jmlRevisi = submissions.filter(s => s.status === 'revisi').length;
    const jmlGuruLengkap = teacherRows.filter(r => r.kelengkapan === 4).length;

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    let contentHTML = '';

    // ---------------------------------------------------------
    // VIEW A: KOTAK MASUK DOKUMEN GURU (PERANGKAT, FOTO, PROSEM, PROTA)
    // ---------------------------------------------------------
    if (st.subView === 'kotak_masuk') {
        const q = (st.search || '').trim().toLowerCase();
        const filtered = submissions.filter(s => {
            if (st.filterTeacherId !== 'all' && s.teacherId !== st.filterTeacherId) return false;
            if (st.filterCategory !== 'all' && s.category !== st.filterCategory) return false;
            if (st.filterStatus !== 'all' && s.status !== st.filterStatus) return false;
            if (q) {
                const hay = `${s.judul} ${s.teacherName} ${s.mapelKelas} ${s.file?.name || ''} ${s.catatanGuru || ''}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });

        contentHTML = `
            <section class="ks-gtk-toolbar-card no-print">
                <div class="ks-gtk-filter-row" style="margin-bottom:10px;">
                    <input type="text" class="form-control ks-gtk-search ks-kur45-search"
                        placeholder="🔍 Cari judul perangkat, nama guru, mapel, atau nama file..."
                        value="${kur45Esc(st.search)}"
                        oninput="ksKur45SetFilter('search', this.value)">

                    <button type="button" class="ks-btn-outline" style="white-space:nowrap;"
                        onclick="ksKur45SwitchSubView('link_matriks')">
                        🔗 Bagikan Link Setor Guru (${teachers.length})
                    </button>
                </div>

                <div class="ks-gtk-filter-row">
                    <select class="form-control ks-gtk-sel" onchange="ksKur45SetFilter('filterTeacherId', this.value)">
                        <option value="all" ${st.filterTeacherId === 'all' ? 'selected' : ''}>Semua Guru (${teachers.length})</option>
                        ${teachers.map(t => `<option value="${kur45Esc(t.id)}" ${st.filterTeacherId === t.id ? 'selected' : ''}>${kur45Esc(t.nama)}</option>`).join('')}
                    </select>

                    <select class="form-control ks-gtk-sel" onchange="ksKur45SetFilter('filterCategory', this.value)">
                        <option value="all" ${st.filterCategory === 'all' ? 'selected' : ''}>Semua Kategori (${submissions.length})</option>
                        ${Object.values(KS_KUR45_CATEGORIES).map(c => `<option value="${c.id}" ${st.filterCategory === c.id ? 'selected' : ''}>${c.icon} ${c.label}</option>`).join('')}
                    </select>

                    <select class="form-control ks-gtk-sel" onchange="ksKur45SetFilter('filterStatus', this.value)">
                        <option value="all" ${st.filterStatus === 'all' ? 'selected' : ''}>Semua Status Verifikasi</option>
                        <option value="menunggu" ${st.filterStatus === 'menunggu' ? 'selected' : ''}>⏳ Menunggu Verifikasi (${jmlMenunggu})</option>
                        <option value="disetujui" ${st.filterStatus === 'disetujui' ? 'selected' : ''}>✅ Disetujui (${jmlDisetujui})</option>
                        <option value="revisi" ${st.filterStatus === 'revisi' ? 'selected' : ''}>✏️ Perlu Revisi (${jmlRevisi})</option>
                    </select>
                </div>
            </section>

            ${filtered.length === 0 ? `
                <section class="ks-pf-card">
                    <div class="ks-pf-empty-box" style="padding:28px;">
                        ${submissions.length === 0
                            ? `Belum ada dokumen perangkat ajar, foto kegiatan, Prosem, maupun Prota yang dikirim guru. Klik tab <strong>🔗 Link Setor & Matriks Kelengkapan</strong> untuk menyalin atau membuka link setor khusus guru.`
                            : 'Tidak ada berkas kiriman guru yang cocok dengan filter Anda.'}
                    </div>
                </section>
            ` : `
                <div class="ks-kur45-sub-list">
                    ${filtered.map(sub => {
                        const cat = KS_KUR45_CATEGORIES[sub.category] || KS_KUR45_CATEGORIES.perangkat;
                        const fileIco = typeof EduFileVault !== 'undefined' ? EduFileVault.getFileIcon(sub.file?.ext) : '📄';
                        const fileSz = typeof EduFileVault !== 'undefined' ? EduFileVault.formatSize(sub.file?.size) : '';
                        const statusPill = sub.status === 'disetujui'
                            ? `<span class="ks-active-pill">✅ Disetujui Kepsek</span>`
                            : (sub.status === 'revisi'
                                ? `<span class="ks-gtk-off-pill">✏️ Perlu Revisi</span>`
                                : `<span class="ks-dev-pill">⏳ Menunggu Verifikasi</span>`);

                        return `
                            <article class="ks-kur45-sub-card st-${kur45Esc(sub.status || 'menunggu')}">
                                <div class="ks-kur45-sub-top">
                                    <div>
                                        <div class="ks-gtk-name-row">
                                            <span class="ks-kur45-cat-pill cat-${kur45Esc(cat.id)}">${cat.icon} ${kur45Esc(cat.short)}</span>
                                            <h4 style="margin:0; font-size:0.98rem;">${kur45Esc(sub.judul)}</h4>
                                        </div>
                                        <div class="ks-gtk-subline" style="margin-top:4px;">
                                            <span>👨‍🏫 <strong>${kur45Esc(sub.teacherName)}</strong> (${kur45Esc(sub.teacherTugas || 'Guru')})</span>
                                            ${sub.mapelKelas ? `<span>• ${kur45Esc(sub.mapelKelas)}</span>` : ''}
                                            <span>• ${kur45Esc(sub.semester || '')} ${kur45Esc(sub.tahunPelajaran || '')}</span>
                                        </div>
                                    </div>
                                    <div>${statusPill}</div>
                                </div>

                                <div class="ks-kur45-file-row">
                                    <div class="ks-kur-file-chip">
                                        ${fileIco} <strong>${kur45Esc(sub.file?.name || 'dokumen')}</strong>
                                        <em>${kur45Esc((sub.file?.ext || '').toUpperCase())} • ${kur45Esc(fileSz)}</em>
                                    </div>
                                    <span class="siswa-cell-sub">Dikirim ${kur45Esc(kur45FormatWaktu(sub.submittedAt))}</span>
                                </div>

                                ${sub.catatanGuru ? `
                                    <p class="ks-kur45-guru-note">💬 <strong>Catatan Guru:</strong> ${kur45Esc(sub.catatanGuru)}</p>
                                ` : ''}

                                ${sub.reviewNote ? `
                                    <div class="ks-pkg-note-preview" style="margin-top:8px;">
                                        <span><strong>📝 Catatan Kepala Sekolah (${kur45Esc(kur45FormatWaktu(sub.reviewedAt))}):</strong> ${kur45Esc(sub.reviewNote)}</span>
                                    </div>
                                ` : ''}

                                <div class="ks-gtk-card-foot no-print" style="margin-top:11px;">
                                    <div style="display:flex; gap:7px; flex-wrap:wrap;">
                                        <button type="button" class="ks-btn-primary" style="padding:6px 13px; font-size:0.79rem;"
                                            onclick="EduDocViewer.openModal('${kur45Esc(sub.file?.fileId || '')}', '${kur45Esc(sub.judul)} — ${kur45Esc(sub.teacherName)}')">
                                            👁️ Buka & Baca File
                                        </button>
                                        <button type="button" class="ks-btn-outline" style="padding:6px 12px; font-size:0.78rem;"
                                            onclick="EduFileVault.downloadFile('${kur45Esc(sub.file?.fileId || '')}', '${kur45Esc(sub.file?.name || '')}')">
                                            ⬇️ Unduh
                                        </button>
                                    </div>

                                    <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                                        <button type="button" class="btn-sm btn-soft-success"
                                            onclick="ksKur45BukaModalVerifikasi('${kur45Esc(sub.id)}', 'disetujui')">
                                            ✓ Setujui
                                        </button>
                                        <button type="button" class="btn-sm btn-soft-neutral" style="color:#b45309; border-color:#fcd34d; background:#fffbeb;"
                                            onclick="ksKur45BukaModalVerifikasi('${kur45Esc(sub.id)}', 'revisi')">
                                            ✏️ Minta Revisi
                                        </button>
                                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Berkas"
                                            onclick="ksKur45HapusSubmission('${kur45Esc(sub.id)}', false)">
                                            🗑️
                                        </button>
                                    </div>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        `;
    }

    // ---------------------------------------------------------
    // VIEW B: LINK SETOR UNIK PER GURU & MATRIKS KELENGKAPAN
    // ---------------------------------------------------------
    if (st.subView === 'link_matriks') {
        contentHTML = `
            <div class="ks-pf-print-head">
                <h1>MATRIKS KELENGKAPAN PERANGKAT PEMBELAJARAN, PROTA & PROSEM</h1>
                <h2>${kur45Esc(ctx.school.nama)} (NPSN: ${kur45Esc(ctx.school.npsn)})</h2>
                <p>Guru Lengkap 4/4: ${jmlGuruLengkap} dari ${teachers.length} Guru • Dicetak pada ${kur45Esc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
            </div>

            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row">
                            <h3>🔗 Link Setor Otomatis & Matriks Kelengkapan Administrasi Guru</h3>
                            <span class="ks-pf-lock-badge is-locked">Otomatis Terbentuk untuk Semua Guru</span>
                        </div>
                        <p>Setiap guru yang terdaftar (lama maupun baru) otomatis memiliki link setor unik. Bagikan link lewat Salin/WhatsApp atau klik <strong>Buka</strong> untuk menguji langsung.</p>
                    </div>
                    <button type="button" class="ks-btn-primary no-print" onclick="window.print()">
                        🖨️ Cetak Matriks Kelengkapan
                    </button>
                </div>

                <div class="ks-gtk-info-strip no-print" style="margin-top:0; margin-bottom:14px;">
                    <span>💡 <strong>Info Penyimpanan:</strong> Berkas yang dikirim melalui link setor langsung tersinkron ke brankas <strong>IndexedDB</strong> perangkat ini (siap sinkron lintas HP & laptop otomatis saat migrasi ke <strong>Supabase / Firebase</strong>).</span>
                </div>

                ${teacherRows.length === 0 ? `
                    <div class="ks-pf-empty-box">Belum ada guru aktif terdaftar pada sekolah ini.</div>
                ` : `
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th style="width:36px;" class="col-center">No</th>
                                    <th style="min-width:185px;">Nama Guru & Tugas</th>
                                    <th style="width:76px;" class="col-center">Prota</th>
                                    <th style="width:76px;" class="col-center">Prosem</th>
                                    <th style="width:105px;" class="col-center">Perangkat / RPM</th>
                                    <th style="width:82px;" class="col-center">Foto</th>
                                    <th style="width:95px;" class="col-center">Kelengkapan</th>
                                    <th style="min-width:250px;" class="no-print">Link Halaman Setor Guru</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${teacherRows.map((r, idx) => {
                                    const badgeCnt = (cnt) => cnt > 0
                                        ? `<span class="ks-active-pill">✓ ${cnt}</span>`
                                        : `<span class="ks-pf-empty-txt">—</span>`;
                                    const waText = encodeURIComponent(
                                        `Assalamualaikum/Salam Bapak/Ibu ${r.teacher.nama},\n\nSilakan kirimkan Perangkat Pembelajaran, Foto Kegiatan, Program Semester (Prosem), dan Program Tahunan (Prota) ${ctx.school.nama} melalui tautan setor khusus Anda berikut:\n${r.shareUrl}\n\nTerima kasih.`
                                    );
                                    return `
                                        <tr>
                                            <td class="col-center">${idx + 1}</td>
                                            <td>
                                                <strong>${kur45Esc(r.teacher.nama)}</strong>
                                                <div class="siswa-cell-sub">${kur45Esc(r.tugas)}</div>
                                            </td>
                                            <td class="col-center">${badgeCnt(r.cProta)}</td>
                                            <td class="col-center">${badgeCnt(r.cProsem)}</td>
                                            <td class="col-center">
                                                ${(r.cPerangkat + r.cRpm) > 0
                                                    ? `<span class="ks-active-pill">✓ ${r.cPerangkat + r.cRpm}</span>${r.cRpm > 0 ? `<div class="siswa-cell-sub">(${r.cRpm} RPM)</div>` : ''}`
                                                    : `<span class="ks-pf-empty-txt">—</span>`}
                                            </td>
                                            <td class="col-center">${badgeCnt(r.cFoto)}</td>
                                            <td class="col-center">
                                                <strong style="${r.kelengkapan === 4 ? 'color:#059669;' : 'color:#b45309;'}">${r.kelengkapan} / 4</strong>
                                                ${r.totalFiles > 0 ? `
                                                    <div class="no-print">
                                                        <button type="button" class="ks-kur45-link-inline"
                                                            onclick="ksKur45FilterKeGuru('${kur45Esc(r.teacher.id)}')">
                                                            Lihat ${r.totalFiles} file
                                                        </button>
                                                    </div>
                                                ` : ''}
                                            </td>
                                            <td class="no-print">
                                                <div class="ks-kur45-url-code" title="${kur45Esc(r.shareUrl)}">
                                                    #/setor-perangkat/${kur45Esc(r.token)}
                                                </div>
                                                <div class="ks-kur45-link-btns">
                                                    <button type="button" class="btn-sm btn-soft-primary"
                                                        onclick="ksKur45SalinLink('${encodeURIComponent(r.shareUrl)}', '${kur45Esc(r.teacher.nama)}')">
                                                        📋 Salin Link
                                                    </button>
                                                    <a class="btn-sm btn-soft-success" style="text-decoration:none;"
                                                        href="https://wa.me/?text=${waText}" target="_blank" rel="noopener">
                                                        💬 WA
                                                    </a>
                                                    <button type="button" class="btn-sm btn-soft-neutral"
                                                        onclick="ksKur45BukaHalamanSetor('${kur45Esc(r.token)}')">
                                                        🔗 Buka
                                                    </button>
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
                    <p>Mengetahui,<br>Kepala ${kur45Esc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${kur45Esc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        `;
    }

    // ---------------------------------------------------------
    // VIEW C: SINKRONISASI OTOMATIS 2.2 RPM DARI PORTAL GURU
    // ---------------------------------------------------------
    if (st.subView === 'rpm_sync') {
        contentHTML = `
            <section class="ks-pf-card">
                <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                    <div>
                        <div class="ks-pf-title-row">
                            <h3>🤖 Sinkronisasi Otomatis 2.2 RPM Portal Guru (${syncedRpms.length})</h3>
                            <span class="ks-pf-lock-badge is-locked">🔗 Tarik Otomatis Tanpa Upload Ulang</span>
                        </div>
                        <p>Seluruh Rencana Pembelajaran Mendalam (RPM) yang disusun guru pada menu <strong>2.2 RPM</strong> otomatis tampil di sini agar Kepala Sekolah dapat langsung memantaunya.</p>
                    </div>
                </div>

                ${syncedRpms.length === 0 ? `
                    <div class="ks-pf-empty-box" style="padding:26px;">
                        Belum ada dokumen RPM yang disimpan guru pada modul <strong>2.2 RPM</strong> di kelas sekolah ini.
                    </div>
                ` : `
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th style="width:40px;" class="col-center">No</th>
                                    <th style="min-width:190px;">Judul / Materi RPM</th>
                                    <th style="width:140px;">Mata Pelajaran</th>
                                    <th style="width:100px;">Rombel</th>
                                    <th style="min-width:160px;">Guru Penyusun</th>
                                    <th style="width:120px;" class="col-center">Aksi</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${syncedRpms.map((r, idx) => `
                                    <tr>
                                        <td class="col-center">${idx + 1}</td>
                                        <td>
                                            <strong>${kur45Esc(r.judul)}</strong>
                                            ${r.alokasiWaktu ? `<div class="siswa-cell-sub">Alokasi: ${kur45Esc(r.alokasiWaktu)}</div>` : ''}
                                        </td>
                                        <td>${kur45Esc(r.mapel)}</td>
                                        <td><strong>${kur45Esc(r.namaKelas)}</strong></td>
                                        <td>${kur45Esc(r.teacherName)}</td>
                                        <td class="col-center">
                                            <button type="button" class="btn-sm btn-soft-primary"
                                                onclick="ksKur45BukaPreviewRpm(${idx})">
                                                👁️ Lihat RPM
                                            </button>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `}
            </section>
        `;
        window._ksKur45LastSyncedRpms = syncedRpms;
    }

    return `
        <section class="ks-pkg-summary-grid no-print">
            <div class="ks-pkg-sum-card">
                <span>Total Berkas Terkumpul</span>
                <strong>${submissions.length}</strong>
                <small>Perangkat, Foto, Prosem & Prota</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Menunggu Verifikasi</span>
                <strong style="${jmlMenunggu > 0 ? 'color:#b45309;' : 'color:#059669;'}">${jmlMenunggu}</strong>
                <small>✅ ${jmlDisetujui} disetujui • ✏️ ${jmlRevisi} revisi</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Kepatuhan Guru (4/4)</span>
                <strong style="color:#059669;">${jmlGuruLengkap} / ${teachers.length}</strong>
                <small>Prota, Prosem, Perangkat & Foto</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>RPM Tersinkron (2.2)</span>
                <strong>${syncedRpms.length}</strong>
                <small>Otomatis dari Portal Guru</small>
            </div>
        </section>

        <div class="ks-pd42-subpills no-print" role="tablist">
            <button type="button" class="ks-pd42-pill ${st.subView === 'kotak_masuk' ? 'active' : ''}"
                onclick="ksKur45SwitchSubView('kotak_masuk')">
                📥 Kotak Masuk Dokumen Guru (${submissions.length})
            </button>
            <button type="button" class="ks-pd42-pill ${st.subView === 'link_matriks' ? 'active' : ''}"
                onclick="ksKur45SwitchSubView('link_matriks')">
                🔗 Link Setor & Matriks Kelengkapan (${teachers.length} Guru)
            </button>
            <button type="button" class="ks-pd42-pill ${st.subView === 'rpm_sync' ? 'active' : ''}"
                onclick="ksKur45SwitchSubView('rpm_sync')">
                🤖 RPM Tersinkron Portal Guru (${syncedRpms.length})
            </button>
        </div>

        ${contentHTML}
    `;
}

// =========================================================
// 4. AKSI KEPALA SEKOLAH: VERIFIKASI, REVISI, SALIN LINK, RPM
// =========================================================
function ksKur45SwitchSubView(viewId) {
    window._ksKur45State.subView = viewId;
    if (typeof ksKurRefreshUI === 'function') ksKurRefreshUI();
}

function ksKur45SetFilter(key, val) {
    window._ksKur45State[key] = val;
    if (typeof ksKurRefreshUI === 'function') ksKurRefreshUI();
    if (key === 'search') {
        const inp = document.querySelector('.ks-kur45-search');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksKur45FilterKeGuru(teacherId) {
    window._ksKur45State.subView = 'kotak_masuk';
    window._ksKur45State.filterTeacherId = teacherId;
    if (typeof ksKurRefreshUI === 'function') ksKurRefreshUI();
}

function ksKur45SalinLink(encUrl, namaGuru) {
    const url = decodeURIComponent(encUrl || '');
    const done = () => {
        if (typeof showToast === 'function') {
            showToast(`📋 Link setor khusus ${namaGuru} berhasil disalin!`, 'success');
        }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(done).catch(() => {
            prompt('Salin link setor guru ini:', url);
        });
    } else {
        prompt('Salin link setor guru ini:', url);
    }
}

function ksKur45BukaHalamanSetor(token) {
    if (typeof navigateTo === 'function') navigateTo('/setor-perangkat/' + token);
    else window.location.hash = '#/setor-perangkat/' + token;
}

function ksKur45TutupModal() {
    const root = document.getElementById('ks-kur-modal-root');
    if (root) root.innerHTML = '';
}

function ksKur45BukaModalVerifikasi(subId, targetStatus) {
    if (!window._ksKurLastCtx) return;
    const { ctx } = window._ksKurLastCtx;
    const store = ksKurGetSchoolStore(ctx.school.id);
    const sub = (store.submissions || []).find(s => s.id === subId);
    if (!sub) return;

    const root = document.getElementById('ks-kur-modal-root');
    if (!root) return;
    const isSetuju = targetStatus === 'disetujui';

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksKur45TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 500px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:${isSetuju ? '#dcfce7' : '#fef3c7'}; color:${isSetuju ? '#166534' : '#92400e'};">
                            PARAF VERIFIKASI KEPALA SEKOLAH
                        </span>
                        <h3>${isSetuju ? '✅ Setujui Dokumen Guru' : '✏️ Minta Revisi Dokumen'}</h3>
                        <p><strong>${kur45Esc(sub.judul)}</strong> • ${kur45Esc(sub.teacherName)}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksKur45TutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksKur45SimpanVerifikasi(event, '${kur45Esc(subId)}', '${kur45Esc(targetStatus)}')">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="kur45-rev-note">
                                ${isSetuju ? 'Catatan Apresiasi / Paraf (Opsional)' : 'Catatan Revisi untuk Guru *'}
                            </label>
                            <textarea id="kur45-rev-note" class="form-control" rows="3"
                                placeholder="${isSetuju ? 'Contoh: Dokumen lengkap, rapi, dan sesuai Kurikulum Merdeka. Disetujui.' : 'Contoh: Mohon lengkapi alokasi minggu efektif pada bulan November lalu unggah ulang.'}"
                                ${isSetuju ? '' : 'required'}>${kur45Esc(sub.reviewNote || '')}</textarea>
                            <span class="field-hint">Status dan catatan ini akan langsung tampil pada halaman setor guru bersangkutan.</span>
                        </div>
                    </div>
                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksKur45TutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">
                            ${isSetuju ? '✓ Simpan Paraf Disetujui' : '📨 Kirim Catatan Revisi'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksKur45SimpanVerifikasi(event, subId, targetStatus) {
    event.preventDefault();
    if (!window._ksKurLastCtx) return;
    const { sess, ctx } = window._ksKurLastCtx;
    const store = ksKurGetSchoolStore(ctx.school.id);
    const idx = (store.submissions || []).findIndex(s => s.id === subId);
    if (idx === -1) return;

    const note = (document.getElementById('kur45-rev-note')?.value || '').trim();
    store.submissions[idx] = {
        ...store.submissions[idx],
        status: targetStatus,
        reviewNote: note || (targetStatus === 'disetujui' ? 'Dokumen telah diperiksa dan disetujui Kepala Sekolah.' : ''),
        reviewedAt: new Date().toISOString(),
        reviewedBy: sess?.nama || 'Kepala Sekolah'
    };

    ksKurSaveSchoolStore(ctx.school.id, store);
    ksKur45TutupModal();
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin(
            targetStatus === 'disetujui' ? 'Setujui Perangkat Guru' : 'Minta Revisi Perangkat',
            'Portal Kepala Sekolah',
            `${store.submissions[idx].judul} (${store.submissions[idx].teacherName})`,
            sess
        );
    }
    if (typeof showToast === 'function') {
        showToast(targetStatus === 'disetujui'
            ? '✅ Dokumen berhasil diberi paraf Disetujui.'
            : '✏️ Catatan revisi berhasil dikirim ke halaman setor guru.', 'success');
    }
    if (typeof ksKurRefreshUI === 'function') ksKurRefreshUI();
}

function ksKur45HapusSubmission(subId, fromTeacherPortal = false, schoolIdOverride = '') {
    if (!confirm('Hapus berkas kiriman ini beserta filenya dari brankas?')) return;
    const schoolId = schoolIdOverride || window._ksKurLastCtx?.ctx?.school?.id || '';
    if (!schoolId) return;

    const store = ksKurGetSchoolStore(schoolId);
    const target = (store.submissions || []).find(s => s.id === subId);
    store.submissions = (store.submissions || []).filter(s => s.id !== subId);
    ksKurSaveSchoolStore(schoolId, store);

    if (target?.file?.fileId && typeof EduFileVault !== 'undefined') {
        EduFileVault.deleteFile(target.file.fileId).catch(() => {});
    }
    if (typeof showToast === 'function') showToast('Berkas berhasil dihapus.', 'info');

    if (fromTeacherPortal) {
        renderHalamanSetorPerangkatGuru(window._ksKur45PortalState.activeToken);
    } else if (typeof ksKurRefreshUI === 'function') {
        ksKurRefreshUI();
    }
}

function ksKur45BukaPreviewRpm(idx) {
    const arr = window._ksKur45LastSyncedRpms || [];
    const item = arr[idx];
    if (!item) return;

    const root = document.getElementById('ks-kur-modal-root');
    if (!root) return;

    const raw = item.raw || {};
    const htmlContent = raw.html || raw.kontenHtml || raw.isiHtml || '';
    const textSummary = raw.tujuan || raw.tujuanPembelajaran || raw.ringkasan || raw.deskripsi || raw.langkah || '';

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksKur45TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 720px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">SINKRONISASI 2.2 RPM GURU</span>
                        <h3>${kur45Esc(item.judul)}</h3>
                        <p>${kur45Esc(item.mapel)} • ${kur45Esc(item.namaKelas)} • Penyusun: <strong>${kur45Esc(item.teacherName)}</strong></p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksKur45TutupModal()">✕</button>
                </div>
                <div class="adm-modal-scroll" style="padding:4px 2px;">
                    <div class="ks-pf-subbox" style="margin-top:0;">
                        ${htmlContent
                            ? `<div class="edv-docx-paper" style="box-shadow:none; padding:12px;">${htmlContent.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')}</div>`
                            : `
                                <div class="ks-pf-dl-grid">
                                    <div class="ks-pf-field"><label>Mata Pelajaran</label><div class="ks-pf-val">${kur45Esc(item.mapel)}</div></div>
                                    <div class="ks-pf-field"><label>Kelas / Fase</label><div class="ks-pf-val">${kur45Esc(item.namaKelas)} ${item.fase ? '(' + kur45Esc(item.fase) + ')' : ''}</div></div>
                                    <div class="ks-pf-field ks-pf-field-full">
                                        <label>Ringkasan / Isi RPM</label>
                                        <div class="ks-pf-val" style="font-weight:500;">${textSummary ? kur45Esc(typeof textSummary === 'string' ? textSummary : JSON.stringify(textSummary, null, 2)).replace(/\n/g, '<br>') : 'Dokumen RPM tersimpan di ruang kerja guru. Gunakan fitur Pantau Akun di Manajemen GTK untuk melihat versi cetak lengkap.'}</div>
                                    </div>
                                </div>
                            `}
                    </div>
                </div>
                <div class="modal-actions adm-modal-footer-sticky">
                    <button type="button" class="btn btn-secondary" onclick="ksKur45TutupModal()">Tutup</button>
                </div>
            </div>
        </div>
    `;
}

// =========================================================
// 5. HALAMAN SETOR PROFESIONAL KHUSUS GURU (#/setor-perangkat/:token)
// =========================================================
function renderHalamanSetorPerangkatGuru(token) {
    const appEl = document.getElementById('app');
    if (!appEl) return false;

    const resolved = ksKur45ResolveToken(token);
    if (!resolved) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <div class="ks-setor-wrap">
                    <section class="ks-placeholder-card" style="text-align:center; padding:36px 24px;">
                        <div style="font-size:2.4rem; margin-bottom:10px;">🔗</div>
                        <h2 style="margin:0 0 8px;">Tautan Setor Perangkat Tidak Valid</h2>
                        <p style="color:#64748b; max-width:480px; margin:0 auto 18px;">
                            Link setor guru tidak ditemukan atau akun guru sedang nonaktif. Hubungi Kepala Sekolah untuk mendapatkan tautan setor terbaru Anda.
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

    window._ksKur45PortalState.activeToken = resolved.token;
    const st = window._ksKur45PortalState;
    const cat = KS_KUR45_CATEGORIES[st.selectedCategory] || KS_KUR45_CATEGORIES.perangkat;

    const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
    const isKepsekPreview = sess?.role === 'kepsek';
    const isGuruSelf = sess?.role === 'guru' && sess?.userId === resolved.teacher.id;
    const isReadOnlyMon = typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive();

    const store = ksKurGetSchoolStore(resolved.school.id);
    const mySubs = (store.submissions || []).filter(s => s.teacherId === resolved.teacher.id);

    const hasProta = mySubs.some(s => s.category === 'prota');
    const hasProsem = mySubs.some(s => s.category === 'prosem');
    const hasPerangkat = mySubs.some(s => s.category === 'perangkat');
    const hasFoto = mySubs.some(s => s.category === 'foto');
    const doneCnt = [hasProta, hasProsem, hasPerangkat, hasFoto].filter(Boolean).length;
    const donePct = Math.round((doneCnt / 4) * 100);

    const backAction = isKepsekPreview
        ? `ksNavigate('/kepsek/kurikulum-pembelajaran')`
        : (isGuruSelf ? `navigateTo('/guru/dashboard')` : `window.location.hash='#/'`);
    const backLabel = isKepsekPreview
        ? '← Kembali ke Kurikulum Kepsek'
        : (isGuruSelf ? '← Kembali ke Dashboard Guru' : '← Halaman Login');

    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar">
                <div class="ks-setor-topbar-inner">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge">📤</span>
                        <div>
                            <strong>Portal Setor Perangkat Pembelajaran Guru</strong>
                            <span>${kur45Esc(resolved.school.nama)} • NPSN ${kur45Esc(resolved.school.npsn)}</span>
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
                        👁️ <strong>Pratinjau Link Guru (Sesi Kepala Sekolah):</strong> Ini adalah halaman resmi yang dilihat oleh <strong>${kur45Esc(resolved.teacher.nama)}</strong>. Anda dapat mencoba mengunggah file di sini untuk menguji sinkronisasi langsung ke Portal Kepala Sekolah.
                    </div>
                ` : ''}

                <!-- Kartu Identitas Guru & Progres 4 Dokumen -->
                <section class="ks-hero-banner" style="margin-bottom:18px;">
                    <div class="ks-hero-text">
                        <span class="ks-hero-eyebrow">TAUTAN SETOR PRIBADI TERVERIFIKASI</span>
                        <h2>${kur45Esc(resolved.teacher.nama)}</h2>
                        <p>
                            <strong>${kur45Esc(resolved.tugasLabel)}</strong> • ${kur45Esc(resolved.school.nama)}.
                            Unggah <strong>Perangkat Ajar, Foto Kegiatan, Program Semester (Prosem),</strong> dan <strong>Program Tahunan (Prota)</strong> Anda di sini — seluruh berkas langsung tersinkron ke ruang Kepala Sekolah.
                        </p>
                    </div>
                    <div class="ks-hero-status-box">
                        <span class="ks-hero-status-label">Kelengkapan Administrasi Anda</span>
                        <strong>${doneCnt} / 4 Kategori (${donePct}%)</strong>
                        <div class="ks-setor-mini-checks">
                            <span>${hasProta ? '✅' : '○'} Prota</span>
                            <span>${hasProsem ? '✅' : '○'} Prosem</span>
                            <span>${hasPerangkat ? '✅' : '○'} Perangkat</span>
                            <span>${hasFoto ? '✅' : '○'} Foto</span>
                        </div>
                    </div>
                </section>

                <!-- Form Upload Berkas -->
                <section class="ks-pf-card" style="margin-bottom:18px;">
                    <div class="ks-pf-card-head">
                        <div>
                            <div class="ks-pf-title-row">
                                <h3>📤 Kirim Dokumen / Foto Kegiatan Baru</h3>
                            </div>
                            <p>Pilih kategori berkas terlebih dahulu, lalu lengkapi keterangan dan unggah file Anda.</p>
                        </div>
                    </div>

                    ${isReadOnlyMon ? `
                        <div class="ks-pf-empty-box">🔒 Pengunggahan dinonaktifkan selama Mode Pemantauan Hanya Lihat.</div>
                    ` : `
                        <div class="ks-setor-cat-grid">
                            ${Object.values(KS_KUR45_CATEGORIES).map(c => `
                                <button type="button"
                                    class="ks-setor-cat-btn ${st.selectedCategory === c.id ? 'active' : ''}"
                                    onclick="ksKur45PortalPilihKategori('${c.id}')">
                                    <span class="ks-setor-cat-ico">${c.icon}</span>
                                    <strong>${kur45Esc(c.label)}</strong>
                                    <small>${c.allowedExts.map(x => '.' + x.toUpperCase()).slice(0, 4).join(' ')}</small>
                                </button>
                            `).join('')}
                        </div>

                        <form onsubmit="ksKur45PortalSubmitUpload(event)" style="margin-top:16px;">
                            <div class="ks-pf-grid-2">
                                <div class="form-group">
                                    <label for="setor-judul">Judul Dokumen / Kegiatan *</label>
                                    <input type="text" id="setor-judul" class="form-control"
                                        placeholder="${cat.id === 'foto' ? 'Contoh: Praktik IPA Energi Alternatif Kelas IV' : (cat.id === 'prosem' ? 'Contoh: Program Semester Ganjil Kelas IV' : (cat.id === 'prota' ? 'Contoh: Program Tahunan TP 2026/2027' : 'Contoh: Modul Ajar / RPM Matematika Bab Pecahan'))}"
                                        required>
                                </div>
                                <div class="form-group">
                                    <label for="setor-mapel">Mata Pelajaran / Rombel</label>
                                    <input type="text" id="setor-mapel" class="form-control"
                                        placeholder="Contoh: Matematika • Kelas IV"
                                        value="${kur45Esc(resolved.teacher.subRole === 'Guru Mapel' ? (resolved.teacher.mapelDiampu || '') : (resolved.clsObj?.namaKelas || ''))}">
                                </div>
                            </div>

                            <div class="ks-pf-grid-3">
                                <div class="form-group">
                                    <label for="setor-sem">Semester</label>
                                    <select id="setor-sem" class="form-control">
                                        <option value="Semester Ganjil">Semester Ganjil (I)</option>
                                        <option value="Semester Genap">Semester Genap (II)</option>
                                        <option value="1 Tahun Pelajaran">1 Tahun Pelajaran</option>
                                    </select>
                                </div>
                                <div class="form-group">
                                    <label for="setor-tp">Tahun Pelajaran</label>
                                    <input type="text" id="setor-tp" class="form-control" value="2026/2027">
                                </div>
                                <div class="form-group">
                                    <label for="setor-catatan">Catatan Singkat untuk Kepsek</label>
                                    <input type="text" id="setor-catatan" class="form-control" placeholder="Opsional">
                                </div>
                            </div>

                            <div class="form-group">
                                <label>Pilih File (${kur45Esc(cat.hint)}) *</label>
                                <div class="ks-kur-dropzone"
                                    onclick="document.getElementById('setor-file-in').click()"
                                    ondragover="event.preventDefault(); this.classList.add('is-drag');"
                                    ondragleave="this.classList.remove('is-drag');"
                                    ondrop="ksKur45PortalHandleDrop(event)">
                                    <input type="file" id="setor-file-in" accept="${kur45Esc(cat.accept)}" style="display:none;"
                                        onchange="ksKur45PortalHandlePick(this.files[0])">
                                    <div class="ks-kur-dz-ico">${cat.icon}</div>
                                    <div id="setor-file-pick-label" class="ks-kur-dz-text">
                                        ${st.pendingFile
                                            ? `<strong>✓ Siap dikirim:</strong> ${kur45Esc(st.pendingFile.name)} (${EduFileVault.formatSize(st.pendingFile.size)})`
                                            : `<strong>Klik untuk memilih file</strong> atau seret file ke area ini (Maks 25 MB)`}
                                    </div>
                                </div>
                            </div>

                            <div class="ks-pf-form-actions">
                                <button type="submit" id="btn-setor-kirim" class="ks-btn-primary">
                                    🚀 Kirim Berkas ke Kepala Sekolah
                                </button>
                            </div>
                        </form>
                    `}
                </section>

                <!-- Riwayat Kiriman Guru Ini & Balasan Verifikasi Kepala Sekolah -->
                <section class="ks-pf-card">
                    <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                        <div>
                            <div class="ks-pf-title-row">
                                <h3>🗂️ Riwayat Berkas yang Anda Kirim (${mySubs.length})</h3>
                            </div>
                            <p>Pantau status paraf persetujuan atau catatan revisi langsung dari Kepala Sekolah.</p>
                        </div>
                    </div>

                    ${mySubs.length === 0 ? `
                        <div class="ks-pf-empty-box">Anda belum mengirimkan dokumen apa pun melalui halaman ini.</div>
                    ` : `
                        <div class="ks-kur45-sub-list">
                            ${mySubs.map(sub => {
                                const cObj = KS_KUR45_CATEGORIES[sub.category] || KS_KUR45_CATEGORIES.perangkat;
                                const fileIco = typeof EduFileVault !== 'undefined' ? EduFileVault.getFileIcon(sub.file?.ext) : '📄';
                                const statusPill = sub.status === 'disetujui'
                                    ? `<span class="ks-active-pill">✅ Disetujui Kepsek</span>`
                                    : (sub.status === 'revisi'
                                        ? `<span class="ks-gtk-off-pill">✏️ Perlu Revisi</span>`
                                        : `<span class="ks-dev-pill">⏳ Menunggu Verifikasi</span>`);

                                return `
                                    <article class="ks-kur45-sub-card st-${kur45Esc(sub.status || 'menunggu')}">
                                        <div class="ks-kur45-sub-top">
                                            <div>
                                                <div class="ks-gtk-name-row">
                                                    <span class="ks-kur45-cat-pill cat-${kur45Esc(cObj.id)}">${cObj.icon} ${kur45Esc(cObj.short)}</span>
                                                    <h4 style="margin:0; font-size:0.95rem;">${kur45Esc(sub.judul)}</h4>
                                                </div>
                                                <div class="ks-gtk-subline" style="margin-top:3px;">
                                                    <span>${fileIco} ${kur45Esc(sub.file?.name || '')}</span>
                                                    <span>• Dikirim ${kur45Esc(kur45FormatWaktu(sub.submittedAt))}</span>
                                                </div>
                                            </div>
                                            <div>${statusPill}</div>
                                        </div>

                                        ${sub.reviewNote ? `
                                            <div class="ks-pkg-note-preview" style="margin-top:9px; ${sub.status === 'revisi' ? 'background:#fffbeb; border-color:#fcd34d; color:#92400e;' : ''}">
                                                <span><strong>💬 Balasan Kepala Sekolah:</strong> ${kur45Esc(sub.reviewNote)}</span>
                                            </div>
                                        ` : ''}

                                        <div class="ks-gtk-card-foot" style="margin-top:10px;">
                                            <div style="display:flex; gap:7px; flex-wrap:wrap;">
                                                <button type="button" class="btn-sm btn-soft-primary"
                                                    onclick="EduDocViewer.openModal('${kur45Esc(sub.file?.fileId || '')}', '${kur45Esc(sub.judul)}')">
                                                    👁️ Lihat File
                                                </button>
                                                <button type="button" class="btn-sm btn-soft-neutral"
                                                    onclick="EduFileVault.downloadFile('${kur45Esc(sub.file?.fileId || '')}', '${kur45Esc(sub.file?.name || '')}')">
                                                    ⬇️ Unduh
                                                </button>
                                            </div>
                                            ${(!isReadOnlyMon && sub.status !== 'disetujui') ? `
                                                <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Kiriman"
                                                    onclick="ksKur45HapusSubmission('${kur45Esc(sub.id)}', true, '${kur45Esc(resolved.school.id)}')">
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

function ksKur45PortalPilihKategori(catId) {
    if (!KS_KUR45_CATEGORIES[catId]) return;
    window._ksKur45PortalState.selectedCategory = catId;
    window._ksKur45PortalState.pendingFile = null;
    renderHalamanSetorPerangkatGuru(window._ksKur45PortalState.activeToken);
}

function ksKur45PortalHandleDrop(event) {
    event.preventDefault();
    event.currentTarget?.classList?.remove('is-drag');
    const file = event.dataTransfer?.files?.[0];
    if (file) ksKur45PortalHandlePick(file);
}

function ksKur45PortalHandlePick(file) {
    if (!file) return;
    const cat = KS_KUR45_CATEGORIES[window._ksKur45PortalState.selectedCategory] || KS_KUR45_CATEGORIES.perangkat;
    const check = EduFileVault.validateFile(file, cat.allowedExts);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    window._ksKur45PortalState.pendingFile = file;
    const lbl = document.getElementById('setor-file-pick-label');
    if (lbl) {
        lbl.innerHTML = `<strong>✓ Siap dikirim:</strong> ${kur45Esc(file.name)} (${EduFileVault.formatSize(file.size)})`;
    }
}

async function ksKur45PortalSubmitUpload(event) {
    event.preventDefault();
    const resolved = ksKur45ResolveToken(window._ksKur45PortalState.activeToken);
    const file = window._ksKur45PortalState.pendingFile;
    if (!resolved) return;

    if (!file) {
        if (typeof showToast === 'function') showToast('Silakan pilih file dokumen atau foto terlebih dahulu.', 'warning');
        return;
    }

    const cat = KS_KUR45_CATEGORIES[window._ksKur45PortalState.selectedCategory] || KS_KUR45_CATEGORIES.perangkat;
    const btn = document.getElementById('btn-setor-kirim');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Mengunggah berkas...'; }

    try {
        const fileMeta = await EduFileVault.saveFile(file, {
            schoolId: resolved.school.id,
            category: cat.id
        });

        const judul = (document.getElementById('setor-judul')?.value || file.name).trim();
        const mapelKelas = (document.getElementById('setor-mapel')?.value || '').trim();
        const semester = document.getElementById('setor-sem')?.value || 'Semester Ganjil';
        const tahunPelajaran = (document.getElementById('setor-tp')?.value || '2026/2027').trim();
        const catatanGuru = (document.getElementById('setor-catatan')?.value || '').trim();

        const store = ksKurGetSchoolStore(resolved.school.id);
        store.submissions.unshift({
            id: 'sub_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
            teacherId: resolved.teacher.id,
            teacherName: resolved.teacher.nama,
            teacherTugas: resolved.tugasLabel,
            category: cat.id,
            judul,
            mapelKelas,
            semester,
            tahunPelajaran,
            catatanGuru,
            file: fileMeta,
            status: 'menunggu',
            reviewNote: '',
            reviewedAt: '',
            reviewedBy: '',
            submittedAt: new Date().toISOString()
        });

        ksKurSaveSchoolStore(resolved.school.id, store);
        window._ksKur45PortalState.pendingFile = null;

        // Catat otomatis ke Log Aktivitas Guru (Tahap 39)
        if (typeof gtkLogRecordActivity === 'function') {
            gtkLogRecordActivity(
                resolved.school.id,
                resolved.teacher.id,
                resolved.teacher.nama,
                resolved.teacher.subRole || 'Guru',
                `Setor ${cat.short}`,
                'Kurikulum & Perangkat',
                `${judul} (${fileMeta.name})`
            );
        }

        if (typeof showToast === 'function') {
            showToast(`✅ ${cat.short} berhasil dikirim dan tersinkron ke Portal Kepala Sekolah!`, 'success');
        }
        renderHalamanSetorPerangkatGuru(resolved.token);
    } catch (err) {
        console.error('[Tahap 45 - Upload Setor]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan file: ' + (err?.message || ''), 'error');
        if (btn) { btn.disabled = false; btn.textContent = '🚀 Kirim Berkas ke Kepala Sekolah'; }
    }
}

// =========================================================
// 6. PITA PINTAS "SETOR PERANGKAT KE KEPSEK" DI DASHBOARD GURU
// =========================================================
function sisipkanPitaSetorPerangkatDiDashboardGuru() {
    try {
        if (kur45GetHashPath() !== '/guru/dashboard') return;
        const sess = typeof getSesiGuruAktifUntukPresensi === 'function'
            ? getSesiGuruAktifUntukPresensi()
            : null;
        if (!sess || !sess.userId || !sess.schoolId) return;

        const main = document.querySelector('#app main') || document.querySelector('.guru-main');
        if (!main) return;

        document.getElementById('guru-setor-kur45-strip')?.remove();

        const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
        const userObj = users.find(u => u.id === sess.userId) || { id: sess.userId, schoolId: sess.schoolId, username: sess.username, nama: sess.nama };
        const token = ksKur45GetTeacherToken(userObj);

        const store = ksKurGetSchoolStore(sess.schoolId);
        const mySubs = (store.submissions || []).filter(s => s.teacherId === sess.userId);
        const revisiCnt = mySubs.filter(s => s.status === 'revisi').length;
        const okCnt = mySubs.filter(s => s.status === 'disetujui').length;

        const strip = document.createElement('section');
        strip.id = 'guru-setor-kur45-strip';
        strip.className = `guru-setor-strip no-print ${revisiCnt > 0 ? 'has-revisi' : ''}`;
        strip.innerHTML = `
            <div class="guru-att-left">
                <span class="guru-att-ico">📤</span>
                <div>
                    <strong>Setor Perangkat Pembelajaran, Foto, Prosem & Prota ke Kepala Sekolah</strong>
                    <span>
                        ${mySubs.length} berkas terkirim • ${okCnt} disetujui
                        ${revisiCnt > 0 ? ` • <strong style="display:inline; color:#b91c1c;">⚠️ ${revisiCnt} berkas perlu revisi dari Kepsek</strong>` : ''}
                    </span>
                </div>
            </div>
            <div class="guru-att-right">
                <button type="button" class="ks-btn-primary" style="padding:7px 14px; font-size:0.8rem;"
                    onclick="ksKur45BukaHalamanSetor('${kur45Esc(token)}')">
                    📂 Buka Halaman Setor
                </button>
            </div>
        `;

        const anchor =
            document.getElementById('guru-daily-att-widget') ||
            document.getElementById('gm-workspace-strip') ||
            document.getElementById('tenant-context-pill-bar');

        if (anchor && anchor.parentNode === main) {
            anchor.insertAdjacentElement('afterend', strip);
        } else {
            main.prepend(strip);
        }
    } catch (err) {
        console.error('[Tahap 45 - Pita Setor Guru]', err);
    }
}

// =========================================================
// 7. REGISTRASI SUB-TAB 3 & ROUTER HALAMAN SETOR UNIK
// =========================================================
window.KEPSEK_KUR_TAB_RENDERERS = window.KEPSEK_KUR_TAB_RENDERERS || {};
window.KEPSEK_KUR_TAB_RENDERERS.perangkat = function (sess, ctx, store) {
    return ksKurBuildTabPerangkatHTML(sess, ctx, store);
};

function kur45HandleSetorRoute(path) {
    if (!path || !path.startsWith('/setor-perangkat/')) return false;
    const token = path.slice('/setor-perangkat/'.length);
    return renderHalamanSetorPerangkatGuru(token);
}

window.addEventListener('hashchange', (event) => {
    const p = kur45GetHashPath();
    if (p.startsWith('/setor-perangkat/')) {
        event.stopImmediatePropagation();
        kur45HandleSetorRoute(p);
        return;
    }
    setTimeout(sisipkanPitaSetorPerangkatDiDashboardGuru, 175);
}, true);

window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isKur45SetorWrapped) {
        const origRoute = window.handleRouteChange;
        window.handleRouteChange = function (...args) {
            const p = kur45GetHashPath();
            if (p.startsWith('/setor-perangkat/')) {
                return kur45HandleSetorRoute(p);
            }
            return origRoute.apply(this, args);
        };
        window.handleRouteChange._isKur45SetorWrapped = true;
    }

    setTimeout(() => {
        const p = kur45GetHashPath();
        if (p.startsWith('/setor-perangkat/')) {
            kur45HandleSetorRoute(p);
        } else {
            sisipkanPitaSetorPerangkatDiDashboardGuru();
        }
    }, 180);
});