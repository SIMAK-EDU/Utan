/* =========================================================
   TAHAP 43: HALAMAN KURIKULUM & PEMBELAJARAN (PORTAL KEPSEK)
   - 5 SUB-TAB EKSEKUTIF (DOKUMEN, JADWAL, PERANGKAT, CP, SUPERVISI)
   - UPLOAD & PEMBACA LANGSUNG KURIKULUM (PDF/DOCX)
   - UPLOAD & PEMBACA LANGSUNG KALENDER PENDIDIKAN (PDF/DOCX/JPG/PNG)
   - NOTIFIKASI "BELUM BERFUNGSI" UNTUK SUPERVISI PELAKSANAAN
   ========================================================= */

const KS_KUR_DB_KEY = 'kepsek_kurikulum_v1';

// Kait modular untuk Tahap 44 (Jadwal & CP) dan Tahap 45 (Perangkat, Prota & Prosem)
window.KEPSEK_KUR_TAB_RENDERERS = window.KEPSEK_KUR_TAB_RENDERERS || {};

window._ksKurState = {
    activeTab: 'dokumen',
    editKurikulum: false,
    editKaldik: false,
    showInlineKur: true,
    showInlineKaldik: true,
    pendingFileKur: null,
    pendingFileKaldik: null
};
window._ksKurLastCtx = null;

function kurEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function kurFormatWaktu(isoStr) {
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

function kurFormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    return dateStr;
}

// =========================================================
// 1. PENYIMPANAN METADATA KURIKULUM PER SEKOLAH (schoolId)
// =========================================================
function ksKurReadAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(KS_KUR_DB_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + KS_KUR_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function ksKurWriteAll(mapObj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(KS_KUR_DB_KEY, mapObj);
        } else {
            localStorage.setItem('edusmart_' + KS_KUR_DB_KEY, JSON.stringify(mapObj));
        }
    } catch (e) {
        console.error('[Tahap 43 - Simpan Kurikulum]', e);
    }
}

function ksKurGetSchoolStore(schoolId) {
    const all = ksKurReadAll();
    const cur = (schoolId && all[schoolId]) ? all[schoolId] : {};
    return {
        kurikulum: {
            namaKurikulum: 'Kurikulum Merdeka',
            tahunPelajaran: '2026/2027',
            nomorPengesahan: '',
            tanggalPengesahan: '',
            ringkasan: '',
            file: null,
            locked: false,
            updatedAt: '',
            ...(cur.kurikulum || {})
        },
        kaldik: {
            judul: 'Kalender Pendidikan Tahun Pelajaran 2026/2027',
            tahunPelajaran: '2026/2027',
            semesterAktif: 'Semester Ganjil & Genap',
            catatan: '',
            file: null,
            locked: false,
            updatedAt: '',
            ...(cur.kaldik || {})
        },
        cpList: Array.isArray(cur.cpList) ? cur.cpList : [],
        submissions: Array.isArray(cur.submissions) ? cur.submissions : []
    };
}
window.ksKurGetSchoolStore = ksKurGetSchoolStore;

function ksKurSaveSchoolStore(schoolId, store) {
    if (!schoolId) return;
    const all = ksKurReadAll();
    all[schoolId] = store;
    ksKurWriteAll(all);
}
window.ksKurSaveSchoolStore = ksKurSaveSchoolStore;

// =========================================================
// 2. RENDER HALAMAN UTAMA KURIKULUM & PEMBELAJARAN (5 SUB-TAB)
// =========================================================
function ksKurBuildFullHTML(sess, ctx) {
    const store = ksKurGetSchoolStore(ctx.school.id);
    const st = window._ksKurState;

    const kurAdaFile = Boolean(store.kurikulum?.file?.fileId);
    const kaldikAdaFile = Boolean(store.kaldik?.file?.fileId);
    const jmlCp = store.cpList.length;
    const jmlSetor = store.submissions.length;

    const tabs = [
        { id: 'dokumen',   label: '📘 Kurikulum & Kaldik',        badge: `${(kurAdaFile ? 1 : 0) + (kaldikAdaFile ? 1 : 0)}/2` },
        { id: 'jadwal',    label: '🗓️ Jadwal Pelajaran',          badge: typeof window.KEPSEK_KUR_TAB_RENDERERS.jadwal === 'function' ? '' : 'Tahap 44' },
        { id: 'perangkat', label: '📂 Perangkat, Prota & Prosem', badge: typeof window.KEPSEK_KUR_TAB_RENDERERS.perangkat === 'function' ? (jmlSetor > 0 ? String(jmlSetor) : '') : 'Tahap 45' },
        { id: 'cp',        label: '🎯 Capaian Pembelajaran (CP)', badge: typeof window.KEPSEK_KUR_TAB_RENDERERS.cp === 'function' ? (jmlCp > 0 ? String(jmlCp) : '') : 'Tahap 44' },
        { id: 'supervisi', label: '🔍 Supervisi Pelaksanaan',     badge: 'Belum Berfungsi' }
    ];

    let tabHTML = '';
    if (st.activeTab === 'dokumen') {
        tabHTML = ksKurBuildTabDokumenHTML(ctx, store);
    } else if (st.activeTab === 'jadwal') {
        tabHTML = typeof window.KEPSEK_KUR_TAB_RENDERERS.jadwal === 'function'
            ? window.KEPSEK_KUR_TAB_RENDERERS.jadwal(sess, ctx, store)
            : ksKurBuildUpcomingTabHTML('🗓️', 'Jadwal Pelajaran Sekolah (Terpisah Per Guru)', 'Tahap 44',
                'Menarik jadwal pelajaran secara otomatis dari seluruh Guru Kelas dan Guru Mapel satu sekolah dalam tabel terpisah per guru, lengkap dengan detektor bentrok jam mengajar.');
    } else if (st.activeTab === 'perangkat') {
        tabHTML = typeof window.KEPSEK_KUR_TAB_RENDERERS.perangkat === 'function'
            ? window.KEPSEK_KUR_TAB_RENDERERS.perangkat(sess, ctx, store)
            : ksKurBuildUpcomingTabHTML('📂', 'Perangkat Pembelajaran, Prosem & Prota (Link Setor Guru)', 'Tahap 45',
                'Menghasilkan link setor unik otomatis untuk setiap guru (baik yang sudah terdaftar maupun baru) guna mengirim Perangkat Ajar, Foto Kegiatan, Program Semester, dan Program Tahunan (PDF/DOCX/Excel/Gambar) lengkap dengan matriks kelengkapan & verifikasi Kepsek.');
    } else if (st.activeTab === 'cp') {
        tabHTML = typeof window.KEPSEK_KUR_TAB_RENDERERS.cp === 'function'
            ? window.KEPSEK_KUR_TAB_RENDERERS.cp(sess, ctx, store)
            : ksKurBuildUpcomingTabHTML('🎯', 'Bank Capaian Pembelajaran (CP) Fase A–C', 'Tahap 44',
                'Pengisian manual Capaian Pembelajaran terstruktur per Fase (A/B/C), Kelas (I–VI), dan Mata Pelajaran Baku SD dengan fitur Simpan & Kunci serta siap cetak.');
    } else if (st.activeTab === 'supervisi') {
        tabHTML = ksKurBuildTabSupervisiPlaceholderHTML(ctx);
    }

    return `
        <section class="ks-gtk-kpi-strip no-print">
            <div class="ks-gtk-kpi">
                <span>Dokumen Kurikulum (KSP)</span>
                <strong style="${kurAdaFile ? 'color:#059669;' : 'color:#b45309;'}">${kurAdaFile ? '✓ Tersedia' : 'Belum Diunggah'}</strong>
                <small>${kurEsc(store.kurikulum.namaKurikulum || 'Kurikulum Merdeka')} • ${kurEsc(store.kurikulum.tahunPelajaran || '-')}</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Kalender Pendidikan</span>
                <strong style="${kaldikAdaFile ? 'color:#059669;' : 'color:#b45309;'}">${kaldikAdaFile ? '✓ Tersedia' : 'Belum Diunggah'}</strong>
                <small>${kaldikAdaFile ? kurEsc(store.kaldik.file.ext.toUpperCase() + ' • ' + EduFileVault.formatSize(store.kaldik.file.size)) : 'Format PDF / DOCX / JPG / PNG'}</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Capaian Pembelajaran (CP)</span>
                <strong>${jmlCp}</strong>
                <small>Entri CP Fase A–C tercatat</small>
            </div>
            <div class="ks-gtk-kpi">
                <span>Brankas Penyimpanan File</span>
                <strong style="font-size:1.05rem; color:#0284c7;">IndexedDB Vault</strong>
                <small>Siap migrasi Supabase / Firebase</small>
            </div>
        </section>

        <nav class="ks-gtk-tabs no-print" role="tablist" aria-label="Sub-Menu Kurikulum dan Pembelajaran">
            ${tabs.map(t => `
                <button type="button" role="tab"
                    class="ks-gtk-tab-btn ${st.activeTab === t.id ? 'active' : ''}"
                    onclick="ksKurSwitchTab('${t.id}')">
                    <span>${t.label}</span>
                    ${t.badge ? `<em class="ks-gtk-tab-badge ${t.badge.startsWith('Tahap') || t.badge === 'Belum Berfungsi' ? 'is-soon' : ''}">${t.badge}</em>` : ''}
                </button>
            `).join('')}
        </nav>

        <div id="ks-kur-tab-panel">
            ${tabHTML}
        </div>

        <div id="ks-kur-modal-root"></div>
    `;
}

function ksKurBuildUpcomingTabHTML(icon, title, tahapLabel, desc) {
    return `
        <section class="ks-placeholder-card">
            <div class="ks-ph-header">
                <div class="ks-ph-icon" style="background:#d1fae5; color:#047857;">${icon}</div>
                <div class="ks-ph-meta">
                    <div class="ks-ph-badges">
                        <span class="ks-dev-pill">⏳ Siap Diaktifkan pada ${kurEsc(tahapLabel)}</span>
                    </div>
                    <h2>${kurEsc(title)}</h2>
                    <p>${kurEsc(desc)}</p>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 3. SUB-TAB 1: KURIKULUM (PDF/DOCX) & KALDIK (PDF/DOCX/JPG/PNG)
// =========================================================
function ksKurBuildFileBadgeHTML(fileMeta) {
    if (!fileMeta || !fileMeta.fileId) {
        return `<span class="ks-pf-empty-txt">Belum ada file diunggah</span>`;
    }
    const ico = typeof EduFileVault !== 'undefined' ? EduFileVault.getFileIcon(fileMeta.ext) : '📄';
    const sz = typeof EduFileVault !== 'undefined' ? EduFileVault.formatSize(fileMeta.size) : '';
    return `
        <span class="ks-kur-file-chip">
            ${ico} <strong>${kurEsc(fileMeta.name)}</strong>
            <em>${kurEsc((fileMeta.ext || '').toUpperCase())} • ${kurEsc(sz)}</em>
        </span>
    `;
}

function ksKurBuildTabDokumenHTML(ctx, store) {
    const kur = store.kurikulum;
    const kal = store.kaldik;
    const st = window._ksKurState;

    const badgeKur = st.editKurikulum
        ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Edit & Unggah</span>`
        : (kur.updatedAt
            ? `<span class="ks-pf-lock-badge is-locked">🔒 Terkunci • Disimpan ${kurEsc(kurFormatWaktu(kur.updatedAt))}</span>`
            : `<span class="ks-pf-lock-badge is-empty">📝 Belum Diunggah</span>`);

    const badgeKal = st.editKaldik
        ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Edit & Unggah</span>`
        : (kal.updatedAt
            ? `<span class="ks-pf-lock-badge is-locked">🔒 Terkunci • Disimpan ${kurEsc(kurFormatWaktu(kal.updatedAt))}</span>`
            : `<span class="ks-pf-lock-badge is-empty">📝 Belum Diunggah</span>`);

    // BAGIAN A: DOKUMEN KURIKULUM (PDF / DOCX)
    const sectionKurikulumHTML = `
        <section class="ks-pf-card ${st.editKurikulum ? 'is-editing-card' : ''}" style="margin-bottom:18px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📘 1. Kurikulum yang Digunakan (KSP / KOSP)</h3>
                        ${badgeKur}
                    </div>
                    <p>Unggah dokumen resmi kurikulum sekolah dalam format <strong>PDF</strong> atau <strong>Word (.docx)</strong> — website akan membaca dan menampilkannya langsung di layar.</p>
                </div>
                ${!st.editKurikulum ? `
                    <button type="button" class="ks-pf-edit-btn no-print" onclick="ksKurStartEdit('kurikulum')">
                        ✏️ ${kur.updatedAt ? 'Edit / Ganti File' : 'Unggah Kurikulum'}
                    </button>
                ` : ''}
            </div>

            ${st.editKurikulum ? `
                <form onsubmit="ksKurSubmitKurikulum(event)">
                    <div class="ks-pf-grid-3">
                        <div class="form-group">
                            <label for="kur-nama">Nama / Jenis Kurikulum *</label>
                            <input type="text" id="kur-nama" class="form-control"
                                placeholder="Contoh: Kurikulum Merdeka" value="${kurEsc(kur.namaKurikulum)}" required>
                        </div>
                        <div class="form-group">
                            <label for="kur-tp">Tahun Pelajaran *</label>
                            <input type="text" id="kur-tp" class="form-control"
                                placeholder="Contoh: 2026/2027" value="${kurEsc(kur.tahunPelajaran)}" required>
                        </div>
                        <div class="form-group">
                            <label for="kur-tgl">Tanggal Pengesahan</label>
                            <input type="date" id="kur-tgl" class="form-control" value="${kurEsc(kur.tanggalPengesahan)}">
                        </div>
                    </div>

                    <div class="ks-pf-grid-2">
                        <div class="form-group">
                            <label for="kur-sk">Nomor SK / Pengesahan Kurikulum</label>
                            <input type="text" id="kur-sk" class="form-control"
                                placeholder="Contoh: 421.2/010/KSP/SDN/2026" value="${kurEsc(kur.nomorPengesahan)}">
                        </div>
                        <div class="form-group">
                            <label for="kur-ringkas">Catatan / Fokus Kurikulum Sekolah</label>
                            <input type="text" id="kur-ringkas" class="form-control"
                                placeholder="Contoh: Integrasi Pembelajaran Mendalam & Program Sekolah Hijau" value="${kurEsc(kur.ringkasan)}">
                        </div>
                    </div>

                    <div class="form-group">
                        <label>Unggah File Dokumen Kurikulum (Format: <strong>.PDF</strong> atau <strong>.DOCX</strong>, maks 25 MB) ${kur.file ? '' : '*'}</label>
                        <div class="ks-kur-dropzone" id="dz-kurikulum"
                            onclick="document.getElementById('kur-file-in').click()"
                            ondragover="event.preventDefault(); this.classList.add('is-drag');"
                            ondragleave="this.classList.remove('is-drag');"
                            ondrop="ksKurHandleDrop(event, 'kurikulum')">
                            <input type="file" id="kur-file-in" accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                                style="display:none;" onchange="ksKurHandleFilePick(this.files[0], 'kurikulum')">
                            <div class="ks-kur-dz-ico">📕 📘</div>
                            <div id="kur-file-pick-label" class="ks-kur-dz-text">
                                ${st.pendingFileKur
                                    ? `<strong>✓ Siap disimpan:</strong> ${kurEsc(st.pendingFileKur.name)} (${EduFileVault.formatSize(st.pendingFileKur.size)})`
                                    : (kur.file
                                        ? `File saat ini: <strong>${kurEsc(kur.file.name)}</strong> — klik atau seret file baru ke sini jika ingin mengganti.`
                                        : '<strong>Klik untuk memilih file</strong> atau seret file <strong>PDF / DOCX</strong> ke area ini')}
                            </div>
                        </div>
                    </div>

                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksKurCancelEdit('kurikulum')">Batal</button>
                        <button type="submit" id="btn-simpan-kur" class="ks-btn-primary">💾 Simpan & Kunci Dokumen Kurikulum</button>
                    </div>
                </form>
            ` : `
                <div class="ks-pf-dl-grid ks-pf-dl-3" style="margin-bottom:14px;">
                    <div class="ks-pf-field">
                        <label>Kurikulum Aktif</label>
                        <div class="ks-pf-val">${kurEsc(kur.namaKurikulum || '-')}</div>
                    </div>
                    <div class="ks-pf-field">
                        <label>Tahun Pelajaran</label>
                        <div class="ks-pf-val">${kurEsc(kur.tahunPelajaran || '-')}</div>
                    </div>
                    <div class="ks-pf-field">
                        <label>Pengesahan & Tanggal</label>
                        <div class="ks-pf-val">${kur.nomorPengesahan ? kurEsc(kur.nomorPengesahan) : '<span class="ks-pf-empty-txt">-</span>'}${kur.tanggalPengesahan ? ' (' + kurEsc(kurFormatTanggal(kur.tanggalPengesahan)) + ')' : ''}</div>
                    </div>
                    ${kur.ringkasan ? `
                        <div class="ks-pf-field ks-pf-field-full">
                            <label>Catatan / Fokus Kurikulum</label>
                            <div class="ks-pf-val">${kurEsc(kur.ringkasan)}</div>
                        </div>
                    ` : ''}
                </div>

                ${kur.file?.fileId ? `
                    <div class="ks-kur-doc-bar no-print">
                        ${ksKurBuildFileBadgeHTML(kur.file)}
                        <div class="ks-kur-doc-acts">
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="ksKurToggleInline('kur')">
                                ${st.showInlineKur ? '🙈 Sembunyikan Pratinjau' : '👁️ Tampilkan di Halaman'}
                            </button>
                            <button type="button" class="btn-sm btn-soft-primary"
                                onclick="EduDocViewer.openModal('${kurEsc(kur.file.fileId)}', 'Dokumen Kurikulum — ${kurEsc(ctx.school.nama)}')">
                                ⛶ Baca Layar Penuh
                            </button>
                            <button type="button" class="btn-sm btn-soft-success"
                                onclick="EduFileVault.downloadFile('${kurEsc(kur.file.fileId)}')">
                                ⬇️ Unduh
                            </button>
                        </div>
                    </div>
                    ${st.showInlineKur ? `<div id="ks-kur-inline-preview-kur" class="ks-kur-inline-stage"></div>` : ''}
                ` : `
                    <div class="ks-pf-empty-box">
                        Dokumen Kurikulum (PDF / DOCX) belum diunggah. Klik <strong>✏️ Unggah Kurikulum</strong> di kanan atas untuk mengunggah dan menampilkannya langsung di halaman ini.
                    </div>
                `}
            `}
        </section>
    `;

    // BAGIAN B: KALENDER PENDIDIKAN (PDF / DOCX / JPG / PNG)
    const sectionKaldikHTML = `
        <section class="ks-pf-card ${st.editKaldik ? 'is-editing-card' : ''}">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📅 2. Kalender Pendidikan (Kaldik)</h3>
                        ${badgeKal}
                    </div>
                    <p>Unggah Kalender Pendidikan resmi dalam format <strong>PDF, Word (.docx), JPG, atau PNG</strong> agar langsung tampil dan mudah dibaca di halaman ini.</p>
                </div>
                ${!st.editKaldik ? `
                    <button type="button" class="ks-pf-edit-btn no-print" onclick="ksKurStartEdit('kaldik')">
                        ✏️ ${kal.updatedAt ? 'Edit / Ganti File' : 'Unggah Kaldik'}
                    </button>
                ` : ''}
            </div>

            ${st.editKaldik ? `
                <form onsubmit="ksKurSubmitKaldik(event)">
                    <div class="ks-pf-grid-3">
                        <div class="form-group">
                            <label for="kal-judul">Judul Kalender Pendidikan *</label>
                            <input type="text" id="kal-judul" class="form-control"
                                placeholder="Kalender Pendidikan SD TP 2026/2027" value="${kurEsc(kal.judul)}" required>
                        </div>
                        <div class="form-group">
                            <label for="kal-tp">Tahun Pelajaran *</label>
                            <input type="text" id="kal-tp" class="form-control"
                                placeholder="2026/2027" value="${kurEsc(kal.tahunPelajaran)}" required>
                        </div>
                        <div class="form-group">
                            <label for="kal-sem">Cakupan Semester</label>
                            <input type="text" id="kal-sem" class="form-control"
                                placeholder="Semester Ganjil & Genap" value="${kurEsc(kal.semesterAktif)}">
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="kal-catatan">Catatan Penting Kaldik (Hari Efektif / Jadwal PTS / SAS / Libur)</label>
                        <textarea id="kal-catatan" class="form-control" rows="2"
                            placeholder="Contoh: Awal masuk 13 Juli 2026 • SAS Ganjil 7–12 Des 2026 • Pembagian Rapor 19 Des 2026">${kurEsc(kal.catatan)}</textarea>
                    </div>

                    <div class="form-group">
                        <label>Unggah File Kalender Pendidikan (<strong>.PDF, .DOCX, .JPG, .PNG</strong>, maks 25 MB) ${kal.file ? '' : '*'}</label>
                        <div class="ks-kur-dropzone" id="dz-kaldik"
                            onclick="document.getElementById('kal-file-in').click()"
                            ondragover="event.preventDefault(); this.classList.add('is-drag');"
                            ondragleave="this.classList.remove('is-drag');"
                            ondrop="ksKurHandleDrop(event, 'kaldik')">
                            <input type="file" id="kal-file-in" accept=".pdf,.docx,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                                style="display:none;" onchange="ksKurHandleFilePick(this.files[0], 'kaldik')">
                            <div class="ks-kur-dz-ico">📕 📘 🖼️</div>
                            <div id="kal-file-pick-label" class="ks-kur-dz-text">
                                ${st.pendingFileKaldik
                                    ? `<strong>✓ Siap disimpan:</strong> ${kurEsc(st.pendingFileKaldik.name)} (${EduFileVault.formatSize(st.pendingFileKaldik.size)})`
                                    : (kal.file
                                        ? `File saat ini: <strong>${kurEsc(kal.file.name)}</strong> — klik atau seret file baru ke sini jika ingin mengganti.`
                                        : '<strong>Klik untuk memilih file</strong> atau seret file <strong>PDF / DOCX / JPG / PNG</strong> ke area ini')}
                            </div>
                        </div>
                    </div>

                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksKurCancelEdit('kaldik')">Batal</button>
                        <button type="submit" id="btn-simpan-kal" class="ks-btn-primary">💾 Simpan & Kunci Kalender Pendidikan</button>
                    </div>
                </form>
            ` : `
                <div class="ks-pf-dl-grid ks-pf-dl-3" style="margin-bottom:14px;">
                    <div class="ks-pf-field">
                        <label>Judul Kalender</label>
                        <div class="ks-pf-val">${kurEsc(kal.judul || '-')}</div>
                    </div>
                    <div class="ks-pf-field">
                        <label>Tahun Pelajaran</label>
                        <div class="ks-pf-val">${kurEsc(kal.tahunPelajaran || '-')}</div>
                    </div>
                    <div class="ks-pf-field">
                        <label>Cakupan</label>
                        <div class="ks-pf-val">${kurEsc(kal.semesterAktif || '-')}</div>
                    </div>
                    ${kal.catatan ? `
                        <div class="ks-pf-field ks-pf-field-full">
                            <label>Catatan Penting Kaldik</label>
                            <div class="ks-pf-val">${kurEsc(kal.catatan)}</div>
                        </div>
                    ` : ''}
                </div>

                ${kal.file?.fileId ? `
                    <div class="ks-kur-doc-bar no-print">
                        ${ksKurBuildFileBadgeHTML(kal.file)}
                        <div class="ks-kur-doc-acts">
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="ksKurToggleInline('kaldik')">
                                ${st.showInlineKaldik ? '🙈 Sembunyikan Pratinjau' : '👁️ Tampilkan di Halaman'}
                            </button>
                            <button type="button" class="btn-sm btn-soft-primary"
                                onclick="EduDocViewer.openModal('${kurEsc(kal.file.fileId)}', 'Kalender Pendidikan — ${kurEsc(ctx.school.nama)}')">
                                ⛶ Baca Layar Penuh
                            </button>
                            <button type="button" class="btn-sm btn-soft-success"
                                onclick="EduFileVault.downloadFile('${kurEsc(kal.file.fileId)}')">
                                ⬇️ Unduh
                            </button>
                        </div>
                    </div>
                    ${st.showInlineKaldik ? `<div id="ks-kur-inline-preview-kaldik" class="ks-kur-inline-stage"></div>` : ''}
                ` : `
                    <div class="ks-pf-empty-box">
                        File Kalender Pendidikan (PDF / DOCX / JPG / PNG) belum diunggah. Klik <strong>✏️ Unggah Kaldik</strong> di kanan atas untuk mengunggah dan menampilkannya langsung di halaman ini.
                    </div>
                `}
            `}
        </section>
    `;

    return sectionKurikulumHTML + sectionKaldikHTML;
}

// =========================================================
// 4. SUB-TAB 5: SUPERVISI PELAKSANAAN PEMBELAJARAN (BELUM BERFUNGSI)
// =========================================================
function ksKurBuildTabSupervisiPlaceholderHTML(ctx) {
    return `
        <div class="ks-notice-banner" role="alert">
            <div class="ks-notice-ico">🚧</div>
            <div class="ks-notice-body">
                <strong>Notifikasi Status Fitur: Belum Berfungsi</strong>
                <p>Bagian <strong>Supervisi Pelaksanaan Pembelajaran</strong> saat ini belum berfungsi dan akan disambungkan langsung dengan modul <strong>Supervisi Akademik</strong> pada tahap pengembangan berikutnya.</p>
            </div>
            <button type="button" class="ks-btn-soft" onclick="ksKurNotifySupervisiBelumBerfungsi()">
                🔔 Cek Status
            </button>
        </div>

        <section class="ks-placeholder-card">
            <div class="ks-ph-header">
                <div class="ks-ph-icon" style="background:#fef3c7; color:#b45309;">🔍</div>
                <div class="ks-ph-meta">
                    <div class="ks-ph-badges">
                        <span class="ks-dev-pill">🚧 Belum Berfungsi</span>
                        <span class="ks-group-chip">${kurEsc(ctx.school.nama)}</span>
                    </div>
                    <h2>Supervisi Pelaksanaan Pembelajaran</h2>
                    <p>Kelak bagian ini akan menampilkan jadwal observasi kelas, instrumen rubrik supervisi pembelajaran mendalam, catatan umpan balik guru, serta rekap tindak lanjut supervisi secara otomatis.</p>
                </div>
            </div>
        </section>
    `;
}

function ksKurNotifySupervisiBelumBerfungsi() {
    if (typeof showToast === 'function') {
        showToast('🚧 Fitur "Supervisi Pelaksanaan Pembelajaran" belum berfungsi dan sedang dalam tahap pengembangan.', 'warning');
    }
}

// =========================================================
// 5. AKSI UPLOAD FILE, SIMPAN-KUNCI & HYDRATE PRATINJAU
// =========================================================
function ksKurStartEdit(target) {
    if (target === 'kurikulum') {
        window._ksKurState.editKurikulum = true;
        window._ksKurState.pendingFileKur = null;
    } else if (target === 'kaldik') {
        window._ksKurState.editKaldik = true;
        window._ksKurState.pendingFileKaldik = null;
    }
    ksKurRefreshUI();
}

function ksKurCancelEdit(target) {
    if (target === 'kurikulum') {
        window._ksKurState.editKurikulum = false;
        window._ksKurState.pendingFileKur = null;
    } else if (target === 'kaldik') {
        window._ksKurState.editKaldik = false;
        window._ksKurState.pendingFileKaldik = null;
    }
    ksKurRefreshUI();
}

function ksKurHandleDrop(event, target) {
    event.preventDefault();
    event.currentTarget?.classList?.remove('is-drag');
    const file = event.dataTransfer?.files?.[0];
    if (file) ksKurHandleFilePick(file, target);
}

function ksKurHandleFilePick(file, target) {
    if (!file) return;
    const allowed = target === 'kurikulum'
        ? ['pdf', 'docx']
        : ['pdf', 'docx', 'jpg', 'jpeg', 'png'];

    const check = EduFileVault.validateFile(file, allowed);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }

    if (target === 'kurikulum') {
        window._ksKurState.pendingFileKur = file;
        const lbl = document.getElementById('kur-file-pick-label');
        if (lbl) lbl.innerHTML = `<strong>✓ Siap disimpan:</strong> ${kurEsc(file.name)} (${EduFileVault.formatSize(file.size)})`;
    } else {
        window._ksKurState.pendingFileKaldik = file;
        const lbl = document.getElementById('kal-file-pick-label');
        if (lbl) lbl.innerHTML = `<strong>✓ Siap disimpan:</strong> ${kurEsc(file.name)} (${EduFileVault.formatSize(file.size)})`;
    }
}

async function ksKurSubmitKurikulum(event) {
    event.preventDefault();
    if (!window._ksKurLastCtx) return;
    const { sess, ctx } = window._ksKurLastCtx;
    const store = ksKurGetSchoolStore(ctx.school.id);
    const pendingFile = window._ksKurState.pendingFileKur;

    if (!pendingFile && !store.kurikulum.file?.fileId) {
        if (typeof showToast === 'function') showToast('Silakan pilih file Dokumen Kurikulum (PDF / DOCX) terlebih dahulu.', 'warning');
        return;
    }

    const btn = document.getElementById('btn-simpan-kur');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan file...'; }

    try {
        let fileMeta = store.kurikulum.file || null;
        if (pendingFile) {
            const oldFileId = fileMeta?.fileId || '';
            fileMeta = await EduFileVault.saveFile(pendingFile, {
                schoolId: ctx.school.id,
                category: 'kurikulum'
            });
            if (oldFileId && oldFileId !== fileMeta.fileId) {
                EduFileVault.deleteFile(oldFileId).catch(() => {});
            }
        }

        store.kurikulum = {
            namaKurikulum:     (document.getElementById('kur-nama')?.value || 'Kurikulum Merdeka').trim(),
            tahunPelajaran:    (document.getElementById('kur-tp')?.value || '2026/2027').trim(),
            tanggalPengesahan: (document.getElementById('kur-tgl')?.value || '').trim(),
            nomorPengesahan:   (document.getElementById('kur-sk')?.value || '').trim(),
            ringkasan:         (document.getElementById('kur-ringkas')?.value || '').trim(),
            file:              fileMeta,
            locked:            true,
            updatedAt:         new Date().toISOString()
        };

        ksKurSaveSchoolStore(ctx.school.id, store);
        window._ksKurState.editKurikulum = false;
        window._ksKurState.pendingFileKur = null;
        window._ksKurState.showInlineKur = true;

        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Unggah Dokumen Kurikulum', 'Portal Kepala Sekolah', `${store.kurikulum.namaKurikulum} (${fileMeta?.name || ''})`, sess);
        }
        if (typeof showToast === 'function') showToast('🔒 Dokumen Kurikulum berhasil disimpan dan dikunci.', 'success');
        ksKurRefreshUI();
    } catch (err) {
        console.error('[Tahap 43 - Kurikulum]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan file kurikulum: ' + (err?.message || ''), 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan & Kunci Dokumen Kurikulum'; }
    }
}

async function ksKurSubmitKaldik(event) {
    event.preventDefault();
    if (!window._ksKurLastCtx) return;
    const { sess, ctx } = window._ksKurLastCtx;
    const store = ksKurGetSchoolStore(ctx.school.id);
    const pendingFile = window._ksKurState.pendingFileKaldik;

    if (!pendingFile && !store.kaldik.file?.fileId) {
        if (typeof showToast === 'function') showToast('Silakan pilih file Kalender Pendidikan (PDF / DOCX / JPG / PNG) terlebih dahulu.', 'warning');
        return;
    }

    const btn = document.getElementById('btn-simpan-kal');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Menyimpan file...'; }

    try {
        let fileMeta = store.kaldik.file || null;
        if (pendingFile) {
            const oldFileId = fileMeta?.fileId || '';
            fileMeta = await EduFileVault.saveFile(pendingFile, {
                schoolId: ctx.school.id,
                category: 'kaldik'
            });
            if (oldFileId && oldFileId !== fileMeta.fileId) {
                EduFileVault.deleteFile(oldFileId).catch(() => {});
            }
        }

        store.kaldik = {
            judul:          (document.getElementById('kal-judul')?.value || 'Kalender Pendidikan').trim(),
            tahunPelajaran: (document.getElementById('kal-tp')?.value || '2026/2027').trim(),
            semesterAktif:  (document.getElementById('kal-sem')?.value || '').trim(),
            catatan:        (document.getElementById('kal-catatan')?.value || '').trim(),
            file:           fileMeta,
            locked:         true,
            updatedAt:      new Date().toISOString()
        };

        ksKurSaveSchoolStore(ctx.school.id, store);
        window._ksKurState.editKaldik = false;
        window._ksKurState.pendingFileKaldik = null;
        window._ksKurState.showInlineKaldik = true;

        if (typeof catatLogAktivitasAdmin === 'function') {
            catatLogAktivitasAdmin('Unggah Kalender Pendidikan', 'Portal Kepala Sekolah', `${store.kaldik.judul} (${fileMeta?.name || ''})`, sess);
        }
        if (typeof showToast === 'function') showToast('🔒 Kalender Pendidikan berhasil disimpan dan dikunci.', 'success');
        ksKurRefreshUI();
    } catch (err) {
        console.error('[Tahap 43 - Kaldik]', err);
        if (typeof showToast === 'function') showToast('Gagal menyimpan Kalender Pendidikan: ' + (err?.message || ''), 'error');
        if (btn) { btn.disabled = false; btn.textContent = '💾 Simpan & Kunci Kalender Pendidikan'; }
    }
}

function ksKurToggleInline(which) {
    if (which === 'kur') window._ksKurState.showInlineKur = !window._ksKurState.showInlineKur;
    else window._ksKurState.showInlineKaldik = !window._ksKurState.showInlineKaldik;
    ksKurRefreshUI();
}

function ksKurHydrateInlinePreviews() {
    if (!window._ksKurLastCtx || window._ksKurState.activeTab !== 'dokumen') return;
    if (typeof EduDocViewer === 'undefined') return;

    const { ctx } = window._ksKurLastCtx;
    const store = ksKurGetSchoolStore(ctx.school.id);

    const elKur = document.getElementById('ks-kur-inline-preview-kur');
    if (elKur && store.kurikulum?.file?.fileId && !window._ksKurState.editKurikulum) {
        EduDocViewer.renderIntoContainer(store.kurikulum.file.fileId, elKur, { height: '440px' });
    }

    const elKal = document.getElementById('ks-kur-inline-preview-kaldik');
    if (elKal && store.kaldik?.file?.fileId && !window._ksKurState.editKaldik) {
        EduDocViewer.renderIntoContainer(store.kaldik.file.fileId, elKal, { height: '440px' });
    }
}

// =========================================================
// 6. NAVIGASI SUB-TAB & REGISTRASI ROUTER KEPALA SEKOLAH
// =========================================================
function ksKurSwitchTab(tabId) {
    window._ksKurState.activeTab = tabId;
    ksKurRefreshUI();
    if (tabId === 'supervisi') {
        ksKurNotifySupervisiBelumBerfungsi();
    }
}

function ksKurRefreshUI() {
    const root = document.getElementById('ks-kur-root');
    if (!root || !window._ksKurLastCtx) return;
    const { sess, ctx } = window._ksKurLastCtx;
    root.innerHTML = ksKurBuildFullHTML(sess, ctx);
    setTimeout(ksKurHydrateInlinePreviews, 45);
}
window.ksKurRefreshUI = ksKurRefreshUI;

window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};
window.KEPSEK_PAGE_RENDERERS['/kepsek/kurikulum-pembelajaran'] = function (sess, ctx) {
    window._ksKurLastCtx = { sess, ctx };
    window._ksKurState.editKurikulum = false;
    window._ksKurState.editKaldik = false;
    window._ksKurState.pendingFileKur = null;
    window._ksKurState.pendingFileKaldik = null;

    setTimeout(ksKurHydrateInlinePreviews, 70);
    return `<div id="ks-kur-root">${ksKurBuildFullHTML(sess, ctx)}</div>`;
};