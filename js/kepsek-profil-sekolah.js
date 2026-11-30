/* =========================================================
   TAHAP 37: HALAMAN PROFIL SEKOLAH (PORTAL KEPALA SEKOLAH)
   - SINKRON OTOMATIS NAMA SEKOLAH, NPSN & NAMA KEPALA SEKOLAH
   - EDIT & KUNCI OTOMATIS PER BAGIAN (5 BAGIAN INDEPENDEN)
   - MODE DOKUMEN RESMI, BAGAN STRUKTUR ORGANISASI & MODE CETAK
   ========================================================= */

const KS_PROFIL_DB_KEY = 'kepsek_profil_sekolah_v1';
const KS_PROFIL_SECTIONS = ['identitas', 'kepsek', 'vmt', 'struktur', 'sejarah'];

const KS_STRUKTUR_KATEGORI = [
    { val: 'pimpinan', label: 'Pimpinan (Kepala Sekolah)' },
    { val: 'komite',   label: 'Komite / Mitra Sekolah' },
    { val: 'staf',     label: 'Tata Usaha / Operator' },
    { val: 'wali',     label: 'Wali Kelas (I–VI)' },
    { val: 'mapel',    label: 'Guru Mata Pelajaran' },
    { val: 'lainnya',  label: 'Tenaga Kependidikan Lain' }
];

window._ksProfilEditState = {
    identitas: false,
    kepsek: false,
    vmt: false,
    struktur: false,
    sejarah: false
};
window._ksProfilStrukturDraft = null;
window._ksProfilLastCtx = null;

// =========================================================
// 1. PENYIMPANAN TERISOLASI PER SEKOLAH (schoolId)
// =========================================================
function ksProfilReadAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const val = EduDB.getRaw(KS_PROFIL_DB_KEY, {});
            return (val && typeof val === 'object') ? val : {};
        }
        const raw = localStorage.getItem('edusmart_' + KS_PROFIL_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function ksProfilWriteAll(mapObj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(KS_PROFIL_DB_KEY, mapObj);
        } else {
            localStorage.setItem('edusmart_' + KS_PROFIL_DB_KEY, JSON.stringify(mapObj));
        }
    } catch (e) {
        console.error('[Tahap 37 - Simpan Profil]', e);
    }
}

function ksProfilDefaultData() {
    return {
        identitas: {
            statusSekolah: 'Negeri',
            jenjang: 'SD',
            alamat: '',
            kelurahan: '',
            kecamatan: '',
            kabupaten: '',
            provinsi: '',
            kodePos: '',
            telepon: '',
            email: '',
            website: '',
            akreditasi: '',
            nilaiAkreditasi: '',
            noSkAkreditasi: '',
            tahunAkreditasi: '',
            berlakuSampai: '',
            locked: false,
            updatedAt: ''
        },
        kepsek: {
            nip: '',
            pangkatGol: '',
            pendidikan: '',
            tmtMenjabat: '',
            telepon: '',
            email: '',
            motto: '',
            locked: false,
            updatedAt: ''
        },
        vmt: {
            visi: '',
            misi: [],
            tujuan: [],
            locked: false,
            updatedAt: ''
        },
        struktur: {
            items: [],
            locked: false,
            updatedAt: ''
        },
        sejarah: {
            tahunBerdiri: '',
            noSkPendirian: '',
            narasi: '',
            tonggak: [],
            locked: false,
            updatedAt: ''
        }
    };
}

function ksProfilGetData(schoolId) {
    const all = ksProfilReadAll();
    const def = ksProfilDefaultData();
    const saved = (schoolId && all[schoolId]) ? all[schoolId] : {};

    return {
        identitas: { ...def.identitas, ...(saved.identitas || {}) },
        kepsek:    { ...def.kepsek,    ...(saved.kepsek || {}) },
        vmt:       { ...def.vmt,       ...(saved.vmt || {}),
                     misi: Array.isArray(saved.vmt?.misi) ? saved.vmt.misi : [],
                     tujuan: Array.isArray(saved.vmt?.tujuan) ? saved.vmt.tujuan : [] },
        struktur:  { ...def.struktur,  ...(saved.struktur || {}),
                     items: Array.isArray(saved.struktur?.items) ? saved.struktur.items : [] },
        sejarah:   { ...def.sejarah,   ...(saved.sejarah || {}),
                     tonggak: Array.isArray(saved.sejarah?.tonggak) ? saved.sejarah.tonggak : [] }
    };
}

function ksProfilSaveSectionData(schoolId, secKey, payload) {
    const all = ksProfilReadAll();
    const current = ksProfilGetData(schoolId);
    current[secKey] = {
        ...current[secKey],
        ...payload,
        locked: true,
        updatedAt: new Date().toISOString()
    };
    all[schoolId] = current;
    ksProfilWriteAll(all);
    return current;
}

// =========================================================
// 2. HELPER SINKRONISASI ADMIN, FORMAT WAKTU & KELENGKAPAN
// =========================================================
function ksProfilGetSyncedKepsek(sess, ctx) {
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const byId = sess?.userId ? users.find(u => u.id === sess.userId) : null;
    const bySchool = users.find(u =>
        u.role === 'kepsek' &&
        u.schoolId === ctx.school.id &&
        u.status !== 'nonaktif'
    );
    const akun = byId || bySchool || null;

    return {
        nama: akun?.nama || sess?.nama || 'Kepala Sekolah',
        jk: akun?.jk === 'P' ? 'Perempuan' : (akun?.jk === 'L' ? 'Laki-laki' : '-'),
        username: akun?.username || sess?.username || '-'
    };
}

function ksProfilFormatWaktu(isoStr) {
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
        return isoStr.slice(0, 16);
    }
}

function ksProfilHitungKelengkapan(data) {
    const checks = [
        { key: 'identitas', label: 'Alamat Sekolah',      ok: Boolean((data.identitas.alamat || '').trim()) },
        { key: 'identitas', label: 'Akreditasi Sekolah',  ok: Boolean((data.identitas.akreditasi || '').trim()) },
        { key: 'kepsek',    label: 'Data Kepala Sekolah', ok: Boolean((data.kepsek.nip || data.kepsek.pendidikan || data.kepsek.pangkatGol || '').trim()) },
        { key: 'vmt',       label: 'Visi Sekolah',        ok: Boolean((data.vmt.visi || '').trim()) },
        { key: 'vmt',       label: 'Misi Sekolah',        ok: Array.isArray(data.vmt.misi) && data.vmt.misi.length > 0 },
        { key: 'vmt',       label: 'Tujuan Sekolah',      ok: Array.isArray(data.vmt.tujuan) && data.vmt.tujuan.length > 0 },
        { key: 'struktur',  label: 'Struktur Organisasi', ok: Array.isArray(data.struktur.items) && data.struktur.items.length > 0 },
        { key: 'sejarah',   label: 'Sejarah Sekolah',     ok: Boolean((data.sejarah.narasi || '').trim()) }
    ];
    const terisi = checks.filter(c => c.ok).length;
    const persen = Math.round((terisi / checks.length) * 100);
    return { checks, terisi, total: checks.length, persen };
}

function ksProfilInfoAkreditasi(ident) {
    const grade = (ident.akreditasi || '').trim();
    if (!grade) {
        return { grade: '-', cls: 'akred-none', statusTxt: 'Belum diisi', statusCls: 'st-muted' };
    }
    if (grade === 'Belum Terakreditasi') {
        return { grade: 'Belum', cls: 'akred-none', statusTxt: 'Belum Terakreditasi', statusCls: 'st-warn' };
    }

    const cls = grade === 'A' ? 'akred-a' : (grade === 'B' ? 'akred-b' : 'akred-c');
    const thnSekarang = new Date().getFullYear();
    const berlaku = parseInt(ident.berlakuSampai, 10);

    let statusTxt = 'Terakreditasi ' + grade;
    let statusCls = 'st-ok';
    if (!isNaN(berlaku)) {
        if (berlaku > thnSekarang) {
            statusTxt = `✓ Aktif berlaku s.d. ${berlaku}`;
            statusCls = 'st-ok';
        } else if (berlaku === thnSekarang) {
            statusTxt = `⚠️ Masa berlaku berakhir tahun ini (${berlaku})`;
            statusCls = 'st-warn';
        } else {
            statusTxt = `⚠️ Lewat masa berlaku (${berlaku}) — Perlu Re-Akreditasi`;
            statusCls = 'st-danger';
        }
    }
    return { grade, cls, statusTxt, statusCls };
}

function ksProfilBadgeStatusBagian(secObj, isEditing) {
    if (isEditing) {
        return `<span class="ks-pf-lock-badge is-editing">✏️ Mode Edit (Belum Dikunci)</span>`;
    }
    if (secObj.updatedAt) {
        return `<span class="ks-pf-lock-badge is-locked">🔒 Terkunci • Disimpan ${ksEsc(ksProfilFormatWaktu(secObj.updatedAt))}</span>`;
    }
    return `<span class="ks-pf-lock-badge is-empty">📝 Belum Diisi</span>`;
}

// =========================================================
// 3. RENDER 5 BAGIAN PROFIL (MODE DOKUMEN TERKUNCI vs MODE EDIT)
// =========================================================
function ksProfilBuildIdentitasSection(ctx, data, isEditing) {
    const idn = data.identitas;
    const akred = ksProfilInfoAkreditasi(idn);

    const alamatLengkap = [
        idn.alamat,
        idn.kelurahan ? `Desa/Kel. ${idn.kelurahan}` : '',
        idn.kecamatan ? `Kec. ${idn.kecamatan}` : '',
        idn.kabupaten,
        idn.provinsi,
        idn.kodePos ? `Kode Pos ${idn.kodePos}` : ''
    ].filter(Boolean).join(', ');

    return `
        <section id="ks-pf-sec-identitas" class="ks-pf-card ${isEditing ? 'is-editing-card' : ''}">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🏫 1. Identitas Sekolah & Akreditasi</h3>
                        ${ksProfilBadgeStatusBagian(idn, isEditing)}
                    </div>
                    <p>Nama sekolah dan NPSN tersinkron otomatis dari Panel Admin; alamat dan status akreditasi dikelola di sini.</p>
                </div>
                ${!isEditing ? `
                    <button type="button" class="ks-pf-edit-btn no-print" onclick="ksProfilStartEdit('identitas')">
                        ✏️ ${idn.updatedAt ? 'Edit' : 'Isi Data'}
                    </button>
                ` : ''}
            </div>

            ${isEditing ? `
                <form class="ks-pf-form" onsubmit="ksProfilSubmitIdentitas(event)">
                    <div class="ks-pf-sync-strip">
                        <div>
                            <span>Nama Sekolah <em class="ks-sync-tag">🔗 Sinkron Admin</em></span>
                            <strong>${ksEsc(ctx.school.nama)}</strong>
                        </div>
                        <div>
                            <span>NPSN <em class="ks-sync-tag">🔗 Sinkron Admin</em></span>
                            <strong>${ksEsc(ctx.school.npsn)}</strong>
                        </div>
                    </div>

                    <div class="ks-pf-grid-3">
                        <div class="form-group">
                            <label for="pf-status-sek">Status Sekolah</label>
                            <select id="pf-status-sek" class="form-control">
                                ${['Negeri', 'Swasta'].map(o => `<option value="${o}" ${idn.statusSekolah === o ? 'selected' : ''}>${o}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="pf-jenjang">Jenjang Pendidikan</label>
                            <select id="pf-jenjang" class="form-control">
                                ${['SD', 'MI', 'SDLB'].map(o => `<option value="${o}" ${idn.jenjang === o ? 'selected' : ''}>${o}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="pf-kodepos">Kode Pos</label>
                            <input type="text" id="pf-kodepos" class="form-control" placeholder="Contoh: 84352" value="${ksEsc(idn.kodePos)}">
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="pf-alamat">Alamat Lengkap Sekolah (Jalan / Dusun / RT-RW) *</label>
                        <textarea id="pf-alamat" class="form-control" rows="2" placeholder="Contoh: Jl. Pendidikan No. 12, Dusun Sabedo" required>${ksEsc(idn.alamat)}</textarea>
                    </div>

                    <div class="ks-pf-grid-2">
                        <div class="form-group">
                            <label for="pf-kelurahan">Desa / Kelurahan</label>
                            <input type="text" id="pf-kelurahan" class="form-control" placeholder="Contoh: Sabedo" value="${ksEsc(idn.kelurahan)}">
                        </div>
                        <div class="form-group">
                            <label for="pf-kecamatan">Kecamatan</label>
                            <input type="text" id="pf-kecamatan" class="form-control" placeholder="Contoh: Utan" value="${ksEsc(idn.kecamatan)}">
                        </div>
                        <div class="form-group">
                            <label for="pf-kabupaten">Kabupaten / Kota</label>
                            <input type="text" id="pf-kabupaten" class="form-control" placeholder="Contoh: Kabupaten Sumbawa" value="${ksEsc(idn.kabupaten)}">
                        </div>
                        <div class="form-group">
                            <label for="pf-provinsi">Provinsi</label>
                            <input type="text" id="pf-provinsi" class="form-control" placeholder="Contoh: Nusa Tenggara Barat" value="${ksEsc(idn.provinsi)}">
                        </div>
                    </div>

                    <div class="ks-pf-grid-3">
                        <div class="form-group">
                            <label for="pf-telp">Telepon Sekolah</label>
                            <input type="text" id="pf-telp" class="form-control" placeholder="Contoh: (0371) ..." value="${ksEsc(idn.telepon)}">
                        </div>
                        <div class="form-group">
                            <label for="pf-email">Email Resmi Sekolah</label>
                            <input type="email" id="pf-email" class="form-control" placeholder="Contoh: sdn@sekolah.sch.id" value="${ksEsc(idn.email)}">
                        </div>
                        <div class="form-group">
                            <label for="pf-web">Website / Media Sekolah</label>
                            <input type="text" id="pf-web" class="form-control" placeholder="Opsional" value="${ksEsc(idn.website)}">
                        </div>
                    </div>

                    <div class="ks-pf-subbox">
                        <div class="ks-pf-subbox-title">🏅 Akreditasi Sekolah (BAN-PDM / BAN-S/M)</div>
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="pf-akred">Peringkat Akreditasi *</label>
                                <select id="pf-akred" class="form-control" required>
                                    <option value="">-- Pilih Peringkat --</option>
                                    ${['A', 'B', 'C', 'Belum Terakreditasi'].map(a => `<option value="${a}" ${idn.akreditasi === a ? 'selected' : ''}>${a === 'Belum Terakreditasi' ? a : 'Akreditasi ' + a}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="pf-nilai-akred">Nilai Akhir Akreditasi</label>
                                <input type="number" id="pf-nilai-akred" class="form-control" min="0" max="100" placeholder="Contoh: 92" value="${ksEsc(idn.nilaiAkreditasi)}">
                            </div>
                            <div class="form-group">
                                <label for="pf-nosk-akred">Nomor SK Akreditasi</label>
                                <input type="text" id="pf-nosk-akred" class="form-control" placeholder="Contoh: 1857/BAN-SM/SK/..." value="${ksEsc(idn.noSkAkreditasi)}">
                            </div>
                        </div>
                        <div class="ks-pf-grid-2">
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="pf-thn-akred">Tahun SK Akreditasi</label>
                                <input type="number" id="pf-thn-akred" class="form-control" min="1990" max="2040" placeholder="Contoh: 2022" value="${ksEsc(idn.tahunAkreditasi)}">
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="pf-berlaku-akred">Berlaku Sampai Tahun</label>
                                <input type="number" id="pf-berlaku-akred" class="form-control" min="1995" max="2050" placeholder="Contoh: 2027" value="${ksEsc(idn.berlakuSampai)}">
                            </div>
                        </div>
                    </div>

                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksProfilCancelEdit('identitas')">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Bagian Ini</button>
                    </div>
                </form>
            ` : `
                <div class="ks-pf-doc-identitas">
                    <div class="ks-pf-dl-grid">
                        <div class="ks-pf-field">
                            <label>Nama Satuan Pendidikan <span class="ks-sync-tag">🔗 Sinkron Admin</span></label>
                            <div class="ks-pf-val ks-pf-val-lg">${ksEsc(ctx.school.nama)}</div>
                        </div>
                        <div class="ks-pf-field">
                            <label>NPSN <span class="ks-sync-tag">🔗 Sinkron Admin</span></label>
                            <div class="ks-pf-val ks-pf-mono">${ksEsc(ctx.school.npsn)}</div>
                        </div>
                        <div class="ks-pf-field">
                            <label>Status & Jenjang</label>
                            <div class="ks-pf-val">${ksEsc(idn.jenjang || 'SD')} ${ksEsc(idn.statusSekolah || 'Negeri')}</div>
                        </div>
                        <div class="ks-pf-field">
                            <label>Kontak & Email Resmi</label>
                            <div class="ks-pf-val">${(idn.telepon || idn.email) ? `${ksEsc(idn.telepon || '-')} • ${ksEsc(idn.email || '-')}` : '<span class="ks-pf-empty-txt">Belum diisi</span>'}</div>
                        </div>
                        <div class="ks-pf-field ks-pf-field-full">
                            <label>Alamat Lengkap Sekolah</label>
                            <div class="ks-pf-val">${alamatLengkap ? ksEsc(alamatLengkap) : '<span class="ks-pf-empty-txt">Alamat sekolah belum dilengkapi — klik "Isi Data" untuk mengisi.</span>'}</div>
                        </div>
                    </div>

                    <div class="ks-pf-akred-card">
                        <div class="ks-pf-akred-badge ${akred.cls}">
                            <small>AKREDITASI</small>
                            <strong>${ksEsc(akred.grade)}</strong>
                        </div>
                        <div class="ks-pf-akred-info">
                            <span class="ks-pf-akred-status ${akred.statusCls}">${ksEsc(akred.statusTxt)}</span>
                            <div class="ks-pf-akred-meta">
                                <span>Nilai: <strong>${ksEsc(idn.nilaiAkreditasi || '-')}</strong></span>
                                <span>No. SK: <strong>${ksEsc(idn.noSkAkreditasi || '-')}</strong></span>
                                <span>Tahun SK: <strong>${ksEsc(idn.tahunAkreditasi || '-')}</strong></span>
                            </div>
                        </div>
                    </div>
                </div>
            `}
        </section>
    `;
}

function ksProfilBuildKepsekSection(sess, ctx, data, isEditing) {
    const ks = data.kepsek;
    const synced = ksProfilGetSyncedKepsek(sess, ctx);
    const inisial = synced.nama.trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase() || 'KS';

    return `
        <section id="ks-pf-sec-kepsek" class="ks-pf-card ${isEditing ? 'is-editing-card' : ''}">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>👤 2. Data Kepala Sekolah</h3>
                        ${ksProfilBadgeStatusBagian(ks, isEditing)}
                    </div>
                    <p>Nama Kepala Sekolah tersinkron otomatis dengan akun resmi dari Admin; data kepegawaian diisi mandiri.</p>
                </div>
                ${!isEditing ? `
                    <button type="button" class="ks-pf-edit-btn no-print" onclick="ksProfilStartEdit('kepsek')">
                        ✏️ ${ks.updatedAt ? 'Edit' : 'Isi Data'}
                    </button>
                ` : ''}
            </div>

            ${isEditing ? `
                <form class="ks-pf-form" onsubmit="ksProfilSubmitKepsek(event)">
                    <div class="ks-pf-sync-strip">
                        <div>
                            <span>Nama Kepala Sekolah <em class="ks-sync-tag">🔗 Sinkron Akun Admin</em></span>
                            <strong>${ksEsc(synced.nama)}</strong>
                        </div>
                        <div>
                            <span>Jenis Kelamin & Akun</span>
                            <strong>${ksEsc(synced.jk)} • @${ksEsc(synced.username)}</strong>
                        </div>
                    </div>

                    <div class="ks-pf-grid-2">
                        <div class="form-group">
                            <label for="pf-ks-nip">NIP / NUPTK</label>
                            <input type="text" id="pf-ks-nip" class="form-control" placeholder="Contoh: 19780512 200501 1 008" value="${ksEsc(ks.nip)}">
                        </div>
                        <div class="form-group">
                            <label for="pf-ks-pangkat">Pangkat / Golongan</label>
                            <input type="text" id="pf-ks-pangkat" class="form-control" placeholder="Contoh: Pembina / IV.a" value="${ksEsc(ks.pangkatGol)}">
                        </div>
                        <div class="form-group">
                            <label for="pf-ks-pend">Pendidikan Terakhir</label>
                            <input type="text" id="pf-ks-pend" class="form-control" placeholder="Contoh: S1 Pendidikan Agama Islam (S.Pd.I)" value="${ksEsc(ks.pendidikan)}">
                        </div>
                        <div class="form-group">
                            <label for="pf-ks-tmt">TMT Menjabat Kepala Sekolah</label>
                            <input type="date" id="pf-ks-tmt" class="form-control" value="${ksEsc(ks.tmtMenjabat)}">
                        </div>
                        <div class="form-group">
                            <label for="pf-ks-telp">No. HP / WhatsApp Dinas</label>
                            <input type="text" id="pf-ks-telp" class="form-control" placeholder="Opsional" value="${ksEsc(ks.telepon)}">
                        </div>
                        <div class="form-group">
                            <label for="pf-ks-email">Email Kepala Sekolah</label>
                            <input type="email" id="pf-ks-email" class="form-control" placeholder="Opsional" value="${ksEsc(ks.email)}">
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="pf-ks-motto">Sambutan Singkat / Motto Kepemimpinan</label>
                        <textarea id="pf-ks-motto" class="form-control" rows="2" placeholder="Contoh: Bersama membangun generasi berkarakter, cerdas, dan berakhlak mulia.">${ksEsc(ks.motto)}</textarea>
                    </div>

                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksProfilCancelEdit('kepsek')">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Bagian Ini</button>
                    </div>
                </form>
            ` : `
                <div class="ks-pf-kepsek-doc">
                    <div class="ks-pf-ks-hero">
                        <div class="ks-pf-ks-avatar">${ksEsc(inisial)}</div>
                        <div>
                            <div class="ks-pf-ks-name">
                                ${ksEsc(synced.nama)}
                                <span class="ks-sync-tag">🔗 Sinkron Admin</span>
                            </div>
                            <div class="ks-pf-ks-sub">Kepala Sekolah ${ksEsc(ctx.school.nama)}</div>
                            ${ks.motto ? `<blockquote class="ks-pf-motto">“${ksEsc(ks.motto)}”</blockquote>` : ''}
                        </div>
                    </div>

                    <div class="ks-pf-dl-grid ks-pf-dl-3">
                        <div class="ks-pf-field">
                            <label>NIP / NUPTK</label>
                            <div class="ks-pf-val ks-pf-mono">${ks.nip ? ksEsc(ks.nip) : '<span class="ks-pf-empty-txt">Belum diisi</span>'}</div>
                        </div>
                        <div class="ks-pf-field">
                            <label>Pangkat / Golongan</label>
                            <div class="ks-pf-val">${ks.pangkatGol ? ksEsc(ks.pangkatGol) : '<span class="ks-pf-empty-txt">Belum diisi</span>'}</div>
                        </div>
                        <div class="ks-pf-field">
                            <label>Pendidikan Terakhir</label>
                            <div class="ks-pf-val">${ks.pendidikan ? ksEsc(ks.pendidikan) : '<span class="ks-pf-empty-txt">Belum diisi</span>'}</div>
                        </div>
                        <div class="ks-pf-field">
                            <label>TMT Menjabat</label>
                            <div class="ks-pf-val">${ks.tmtMenjabat ? ksEsc(typeof formatTanggalIndo === 'function' ? formatTanggalIndo(ks.tmtMenjabat) : ks.tmtMenjabat) : '<span class="ks-pf-empty-txt">Belum diisi</span>'}</div>
                        </div>
                        <div class="ks-pf-field">
                            <label>Kontak Dinas</label>
                            <div class="ks-pf-val">${ks.telepon ? ksEsc(ks.telepon) : '<span class="ks-pf-empty-txt">-</span>'}</div>
                        </div>
                        <div class="ks-pf-field">
                            <label>Email</label>
                            <div class="ks-pf-val">${ks.email ? ksEsc(ks.email) : '<span class="ks-pf-empty-txt">-</span>'}</div>
                        </div>
                    </div>
                </div>
            `}
        </section>
    `;
}

function ksProfilBuildVmtSection(data, isEditing) {
    const vmt = data.vmt;

    return `
        <section id="ks-pf-sec-vmt" class="ks-pf-card ${isEditing ? 'is-editing-card' : ''}">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🎯 3. Visi, Misi & Tujuan Sekolah</h3>
                        ${ksProfilBadgeStatusBagian(vmt, isEditing)}
                    </div>
                    <p>Arah strategis satuan pendidikan sebagai landasan kurikulum, program kerja, dan evaluasi mutu.</p>
                </div>
                ${!isEditing ? `
                    <button type="button" class="ks-pf-edit-btn no-print" onclick="ksProfilStartEdit('vmt')">
                        ✏️ ${vmt.updatedAt ? 'Edit' : 'Isi Data'}
                    </button>
                ` : ''}
            </div>

            ${isEditing ? `
                <form class="ks-pf-form" onsubmit="ksProfilSubmitVmt(event)">
                    <div class="form-group">
                        <label for="pf-visi">Visi Sekolah *</label>
                        <textarea id="pf-visi" class="form-control" rows="2"
                            placeholder="Contoh: Terwujudnya peserta didik yang beriman, berkarakter Profil Pelajar Pancasila, unggul dalam prestasi, dan peduli lingkungan." required>${ksEsc(vmt.visi)}</textarea>
                    </div>

                    <div class="ks-pf-grid-2">
                        <div class="form-group">
                            <label for="pf-misi">Misi Sekolah * (Tulis 1 poin per baris)</label>
                            <textarea id="pf-misi" class="form-control" rows="6"
                                placeholder="Menanamkan nilai keimanan dan akhlak mulia dalam pembiasaan harian&#10;Melaksanakan pembelajaran mendalam yang aktif dan menyenangkan&#10;Mengembangkan budaya literasi, numerasi, dan sekolah hijau" required>${ksEsc((vmt.misi || []).join('\n'))}</textarea>
                            <span class="field-hint">Tekan Enter untuk menambah poin Misi baru; nomor urut akan dibuat otomatis.</span>
                        </div>

                        <div class="form-group">
                            <label for="pf-tujuan">Tujuan Sekolah * (Tulis 1 poin per baris)</label>
                            <textarea id="pf-tujuan" class="form-control" rows="6"
                                placeholder="Meningkatkan ketuntasan belajar peserta didik minimal 90% setiap semester&#10;Membiasakan perilaku disiplin, gotong royong, dan peduli lingkungan sekolah" required>${ksEsc((vmt.tujuan || []).join('\n'))}</textarea>
                            <span class="field-hint">Tekan Enter untuk menambah poin Tujuan baru; nomor urut akan dibuat otomatis.</span>
                        </div>
                    </div>

                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksProfilCancelEdit('vmt')">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Bagian Ini</button>
                    </div>
                </form>
            ` : `
                <div class="ks-pf-vmt-doc">
                    <div class="ks-pf-visi-box">
                        <span class="ks-pf-visi-label">VISI SATUAN PENDIDIKAN</span>
                        ${vmt.visi
                            ? `<p>“${ksEsc(vmt.visi)}”</p>`
                            : `<p class="ks-pf-empty-txt">Visi sekolah belum diisi — klik tombol "Isi Data" di kanan atas.</p>`}
                    </div>

                    <div class="ks-pf-grid-2" style="margin-top:16px;">
                        <div class="ks-pf-list-panel">
                            <h4>📌 Misi Sekolah (${vmt.misi.length} Poin)</h4>
                            ${vmt.misi.length > 0 ? `
                                <ol class="ks-pf-num-list">
                                    ${vmt.misi.map((m, i) => `
                                        <li>
                                            <span class="ks-pf-num">${String(i + 1).padStart(2, '0')}</span>
                                            <span>${ksEsc(m)}</span>
                                        </li>
                                    `).join('')}
                                </ol>
                            ` : `<div class="ks-pf-empty-box">Daftar Misi sekolah belum dilengkapi.</div>`}
                        </div>

                        <div class="ks-pf-list-panel">
                            <h4>🏁 Tujuan Sekolah (${vmt.tujuan.length} Poin)</h4>
                            ${vmt.tujuan.length > 0 ? `
                                <ol class="ks-pf-num-list">
                                    ${vmt.tujuan.map((t, i) => `
                                        <li>
                                            <span class="ks-pf-num ks-pf-num-teal">${String(i + 1).padStart(2, '0')}</span>
                                            <span>${ksEsc(t)}</span>
                                        </li>
                                    `).join('')}
                                </ol>
                            ` : `<div class="ks-pf-empty-box">Daftar Tujuan sekolah belum dilengkapi.</div>`}
                        </div>
                    </div>
                </div>
            `}
        </section>
    `;
}

function ksProfilBuildStrukturSection(data, isEditing) {
    const str = data.struktur;
    const draft = isEditing
        ? (Array.isArray(window._ksProfilStrukturDraft) ? window._ksProfilStrukturDraft : [])
        : (str.items || []);

    // Pengelompokan hierarki visual saat mode Dokumen Terkunci
    const grupPimpinan = draft.filter(x => x.kategori === 'pimpinan');
    const grupKomite   = draft.filter(x => x.kategori === 'komite');
    const grupStaf     = draft.filter(x => x.kategori === 'staf');
    const grupWali     = draft.filter(x => x.kategori === 'wali');
    const grupMapel    = draft.filter(x => x.kategori === 'mapel');
    const grupLain     = draft.filter(x => !['pimpinan', 'komite', 'staf', 'wali', 'mapel'].includes(x.kategori));

    const renderOrgNodes = (list, cls) => list.map(item => `
        <div class="ks-org-node ${cls}">
            <span class="ks-org-role">${ksEsc(item.jabatan || '-')}</span>
            <strong class="ks-org-name">${ksEsc(item.nama || '-')}</strong>
            ${item.keterangan ? `<small class="ks-org-sub">${ksEsc(item.keterangan)}</small>` : ''}
        </div>
    `).join('');

    return `
        <section id="ks-pf-sec-struktur" class="ks-pf-card ${isEditing ? 'is-editing-card' : ''}">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🏛️ 4. Struktur Organisasi Sekolah</h3>
                        ${ksProfilBadgeStatusBagian(str, isEditing)}
                    </div>
                    <p>Susunan jabatan sekolah (Kepala Sekolah, Komite, TU/Operator, Wali Kelas I–VI, dan Guru Mapel).</p>
                </div>
                ${!isEditing ? `
                    <button type="button" class="ks-pf-edit-btn no-print" onclick="ksProfilStartEdit('struktur')">
                        ✏️ ${str.updatedAt ? 'Edit' : 'Isi Data'}
                    </button>
                ` : ''}
            </div>

            ${isEditing ? `
                <form class="ks-pf-form" onsubmit="ksProfilSubmitStruktur(event)">
                    <div class="ks-pf-struktur-toolbar">
                        <button type="button" class="btn-sm btn-soft-primary" onclick="ksProfilTarikStrukturDariSistem()">
                            🔄 Tarik Otomatis dari Akun Guru & Kepsek
                        </button>
                        <button type="button" class="btn-sm btn-soft-success" onclick="ksProfilTambahBarisStruktur()">
                            + Tambah Jabatan Manual
                        </button>
                    </div>

                    <div id="ks-pf-struktur-rows" class="ks-pf-str-edit-list">
                        ${draft.length === 0 ? `
                            <div class="ks-pf-empty-box">
                                Belum ada baris jabatan. Klik <strong>🔄 Tarik Otomatis dari Akun Guru & Kepsek</strong> atau <strong>+ Tambah Jabatan Manual</strong>.
                            </div>
                        ` : draft.map((row, idx) => `
                            <div class="ks-pf-str-row" data-idx="${idx}">
                                <select class="form-control ks-str-in-kat" aria-label="Kategori">
                                    ${KS_STRUKTUR_KATEGORI.map(k => `<option value="${k.val}" ${row.kategori === k.val ? 'selected' : ''}>${k.label}</option>`).join('')}
                                </select>
                                <input type="text" class="form-control ks-str-in-jab"
                                    placeholder="Jabatan (misal: Wali Kelas I)" value="${ksEsc(row.jabatan || '')}" required>
                                <input type="text" class="form-control ks-str-in-nama"
                                    placeholder="Nama Lengkap & Gelar" value="${ksEsc(row.nama || '')}" required>
                                <input type="text" class="form-control ks-str-in-ket"
                                    placeholder="Keterangan/NIP (opsional)" value="${ksEsc(row.keterangan || '')}">
                                <div class="ks-pf-str-row-acts">
                                    <button type="button" class="ks-icon-btn" title="Naik" onclick="ksProfilGeserBarisStruktur(${idx}, -1)" ${idx === 0 ? 'disabled' : ''}>↑</button>
                                    <button type="button" class="ks-icon-btn" title="Turun" onclick="ksProfilGeserBarisStruktur(${idx}, 1)" ${idx === draft.length - 1 ? 'disabled' : ''}>↓</button>
                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus" onclick="ksProfilHapusBarisStruktur(${idx})">✕</button>
                                </div>
                            </div>
                        `).join('')}
                    </div>

                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksProfilCancelEdit('struktur')">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Bagian Ini</button>
                    </div>
                </form>
            ` : `
                ${draft.length === 0 ? `
                    <div class="ks-pf-empty-box">
                        Struktur organisasi belum diisi. Klik <strong>✏️ Isi Data</strong> untuk menyusun manual atau menarik otomatis dari akun Kepala Sekolah & Guru.
                    </div>
                ` : `
                    <div class="ks-org-chart">
                        ${(grupPimpinan.length > 0 || grupKomite.length > 0) ? `
                            <div class="ks-org-tier ks-org-tier-top">
                                ${renderOrgNodes(grupPimpinan, 'node-pimpinan')}
                                ${grupKomite.length > 0 ? `<div class="ks-org-dash-link"></div>${renderOrgNodes(grupKomite, 'node-komite')}` : ''}
                            </div>
                        ` : ''}

                        ${grupStaf.length > 0 ? `
                            <div class="ks-org-tier-label">Tata Usaha & Operator Sekolah</div>
                            <div class="ks-org-tier">
                                ${renderOrgNodes(grupStaf, 'node-staf')}
                            </div>
                        ` : ''}

                        ${grupWali.length > 0 ? `
                            <div class="ks-org-tier-label">Dewan Guru — Wali Kelas</div>
                            <div class="ks-org-tier ks-org-grid">
                                ${renderOrgNodes(grupWali, 'node-wali')}
                            </div>
                        ` : ''}

                        ${grupMapel.length > 0 ? `
                            <div class="ks-org-tier-label">Guru Mata Pelajaran</div>
                            <div class="ks-org-tier ks-org-grid">
                                ${renderOrgNodes(grupMapel, 'node-mapel')}
                            </div>
                        ` : ''}

                        ${grupLain.length > 0 ? `
                            <div class="ks-org-tier-label">Tenaga Kependidikan Lainnya</div>
                            <div class="ks-org-tier ks-org-grid">
                                ${renderOrgNodes(grupLain, 'node-lain')}
                            </div>
                        ` : ''}
                    </div>
                `}
            `}
        </section>
    `;
}

function ksProfilBuildSejarahSection(data, isEditing) {
    const sj = data.sejarah;

    return `
        <section id="ks-pf-sec-sejarah" class="ks-pf-card ${isEditing ? 'is-editing-card' : ''}">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📜 5. Sejarah Sekolah</h3>
                        ${ksProfilBadgeStatusBagian(sj, isEditing)}
                    </div>
                    <p>Catatan berdirinya sekolah, latar belakang sejarah, dan tonggak perkembangan satuan pendidikan.</p>
                </div>
                ${!isEditing ? `
                    <button type="button" class="ks-pf-edit-btn no-print" onclick="ksProfilStartEdit('sejarah')">
                        ✏️ ${sj.updatedAt ? 'Edit' : 'Isi Data'}
                    </button>
                ` : ''}
            </div>

            ${isEditing ? `
                <form class="ks-pf-form" onsubmit="ksProfilSubmitSejarah(event)">
                    <div class="ks-pf-grid-2">
                        <div class="form-group">
                            <label for="pf-sj-tahun">Tahun Berdiri</label>
                            <input type="number" id="pf-sj-tahun" class="form-control" min="1900" max="2040" placeholder="Contoh: 1982" value="${ksEsc(sj.tahunBerdiri)}">
                        </div>
                        <div class="form-group">
                            <label for="pf-sj-sk">No. SK Pendirian / Operasional</label>
                            <input type="text" id="pf-sj-sk" class="form-control" placeholder="Opsional" value="${ksEsc(sj.noSkPendirian)}">
                        </div>
                    </div>

                    <div class="form-group">
                        <label for="pf-sj-narasi">Narasi Sejarah Singkat Sekolah *</label>
                        <textarea id="pf-sj-narasi" class="form-control" rows="5"
                            placeholder="Tuliskan latar belakang pendirian sekolah, perkembangan gedung dan rombel, hingga peran sekolah bagi masyarakat sekitar..." required>${ksEsc(sj.narasi)}</textarea>
                    </div>

                    <div class="form-group">
                        <label for="pf-sj-tonggak">Tonggak Penting / Jejak Perkembangan (Opsional, 1 baris per peristiwa)</label>
                        <textarea id="pf-sj-tonggak" class="form-control" rows="4"
                            placeholder="1982 - Pendirian sekolah melalui program SD Inpres&#10;2018 - Renovasi ruang kelas dan perpustakaan&#10;2024 - Penerapan penuh Kurikulum Merdeka & digitalisasi pembelajaran">${ksEsc((sj.tonggak || []).join('\n'))}</textarea>
                    </div>

                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksProfilCancelEdit('sejarah')">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Bagian Ini</button>
                    </div>
                </form>
            ` : `
                ${(sj.narasi || sj.tahunBerdiri || sj.tonggak.length > 0) ? `
                    <div class="ks-pf-sejarah-doc">
                        <div class="ks-pf-sj-meta">
                            <span>🗓️ Tahun Berdiri: <strong>${ksEsc(sj.tahunBerdiri || '-')}</strong></span>
                            <span>📄 SK Pendirian: <strong>${ksEsc(sj.noSkPendirian || '-')}</strong></span>
                        </div>
                        ${sj.narasi ? `
                            <div class="ks-pf-sj-narasi">
                                ${sj.narasi.split(/\n+/).filter(Boolean).map(p => `<p>${ksEsc(p)}</p>`).join('')}
                            </div>
                        ` : ''}
                        ${sj.tonggak.length > 0 ? `
                            <div class="ks-pf-timeline">
                                <h4>📍 Jejak Perkembangan</h4>
                                <ul>
                                    ${sj.tonggak.map(item => `<li>${ksEsc(item)}</li>`).join('')}
                                </ul>
                            </div>
                        ` : ''}
                    </div>
                ` : `
                    <div class="ks-pf-empty-box">
                        Sejarah sekolah belum dilengkapi — klik <strong>✏️ Isi Data</strong> untuk menambahkan catatan sejarah sekolah.
                    </div>
                `}
            `}
        </section>
    `;
}

// =========================================================
// 4. RAKIT HALAMAN PROFIL SEKOLAH UTUH + REFRESH TANPA FLICKER
// =========================================================
function ksProfilBuildFullHTML(sess, ctx) {
    const data = ksProfilGetData(ctx.school.id);
    const prog = ksProfilHitungKelengkapan(data);
    const ed = window._ksProfilEditState;

    return `
        <section class="ks-pf-top-card no-print">
            <div class="ks-pf-top-row">
                <div class="ks-pf-prog-wrap">
                    <div class="ks-pf-prog-head">
                        <strong>Kelengkapan Profil Sekolah</strong>
                        <span>${prog.terisi} / ${prog.total} Komponen (${prog.persen}%)</span>
                    </div>
                    <div class="ks-pf-prog-track">
                        <div class="ks-pf-prog-fill" style="width:${prog.persen}%;"></div>
                    </div>
                    <div class="ks-pf-prog-chips">
                        ${prog.checks.map(c => `
                            <span class="ks-pf-chk ${c.ok ? 'is-ok' : ''}">
                                ${c.ok ? '✓' : '○'} ${ksEsc(c.label)}
                            </span>
                        `).join('')}
                    </div>
                </div>

                <div class="ks-pf-top-actions">
                    <button type="button" class="ks-btn-primary" onclick="ksProfilCetakDokumen()">
                        🖨️ Cetak Profil Sekolah
                    </button>
                </div>
            </div>

            <div class="ks-pf-quick-nav">
                <button type="button" onclick="ksProfilScrollKe('identitas')">1. Identitas & Akreditasi</button>
                <button type="button" onclick="ksProfilScrollKe('kepsek')">2. Kepala Sekolah</button>
                <button type="button" onclick="ksProfilScrollKe('vmt')">3. Visi, Misi & Tujuan</button>
                <button type="button" onclick="ksProfilScrollKe('struktur')">4. Struktur Organisasi</button>
                <button type="button" onclick="ksProfilScrollKe('sejarah')">5. Sejarah Sekolah</button>
            </div>
        </section>

        <!-- Judul khusus tampilan cetak (tersembunyi di layar, muncul rapi saat print) -->
        <div class="ks-pf-print-head">
            <h1>PROFIL SATUAN PENDIDIKAN</h1>
            <h2>${ksEsc(ctx.school.nama)} (NPSN: ${ksEsc(ctx.school.npsn)})</h2>
            <p>Dicetak dari Portal Kepala Sekolah pada ${ksEsc(ksFormatTanggalHariIni())}</p>
        </div>

        <div class="ks-pf-stack">
            ${ksProfilBuildIdentitasSection(ctx, data, ed.identitas)}
            ${ksProfilBuildKepsekSection(sess, ctx, data, ed.kepsek)}
            ${ksProfilBuildVmtSection(data, ed.vmt)}
            ${ksProfilBuildStrukturSection(data, ed.struktur)}
            ${ksProfilBuildSejarahSection(data, ed.sejarah)}
        </div>
    `;
}

function ksProfilRefreshUI() {
    const root = document.getElementById('ks-profil-root');
    if (!root || !window._ksProfilLastCtx) return;
    const { sess, ctx } = window._ksProfilLastCtx;
    root.innerHTML = ksProfilBuildFullHTML(sess, ctx);
}

// =========================================================
// 5. AKSI EDIT, BATAL, SIMPAN-KUNCI PER BAGIAN & STRUKTUR
// =========================================================
function ksProfilScrollKe(secKey) {
    document.getElementById(`ks-pf-sec-${secKey}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function ksProfilStartEdit(secKey) {
    if (!KS_PROFIL_SECTIONS.includes(secKey)) return;
    if (secKey === 'struktur' && window._ksProfilLastCtx) {
        const data = ksProfilGetData(window._ksProfilLastCtx.ctx.school.id);
        window._ksProfilStrukturDraft = (data.struktur.items || []).map(x => ({ ...x }));
    }
    window._ksProfilEditState[secKey] = true;
    ksProfilRefreshUI();
    setTimeout(() => ksProfilScrollKe(secKey), 40);
}

function ksProfilCancelEdit(secKey) {
    window._ksProfilEditState[secKey] = false;
    if (secKey === 'struktur') window._ksProfilStrukturDraft = null;
    ksProfilRefreshUI();
}

function ksProfilSubmitIdentitas(event) {
    event.preventDefault();
    if (!window._ksProfilLastCtx) return;
    const { sess, ctx } = window._ksProfilLastCtx;

    const payload = {
        statusSekolah:   (document.getElementById('pf-status-sek')?.value || 'Negeri').trim(),
        jenjang:         (document.getElementById('pf-jenjang')?.value || 'SD').trim(),
        kodePos:         (document.getElementById('pf-kodepos')?.value || '').trim(),
        alamat:          (document.getElementById('pf-alamat')?.value || '').trim(),
        kelurahan:       (document.getElementById('pf-kelurahan')?.value || '').trim(),
        kecamatan:       (document.getElementById('pf-kecamatan')?.value || '').trim(),
        kabupaten:       (document.getElementById('pf-kabupaten')?.value || '').trim(),
        provinsi:        (document.getElementById('pf-provinsi')?.value || '').trim(),
        telepon:         (document.getElementById('pf-telp')?.value || '').trim(),
        email:           (document.getElementById('pf-email')?.value || '').trim(),
        website:         (document.getElementById('pf-web')?.value || '').trim(),
        akreditasi:      (document.getElementById('pf-akred')?.value || '').trim(),
        nilaiAkreditasi: (document.getElementById('pf-nilai-akred')?.value || '').trim(),
        noSkAkreditasi:  (document.getElementById('pf-nosk-akred')?.value || '').trim(),
        tahunAkreditasi: (document.getElementById('pf-thn-akred')?.value || '').trim(),
        berlakuSampai:   (document.getElementById('pf-berlaku-akred')?.value || '').trim()
    };

    ksProfilSaveSectionData(ctx.school.id, 'identitas', payload);
    window._ksProfilEditState.identitas = false;
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Simpan Profil Sekolah', 'Portal Kepala Sekolah', `Identitas & Akreditasi ${ctx.school.nama}`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Identitas Sekolah & Akreditasi berhasil disimpan dan dikunci.', 'success');
    ksProfilRefreshUI();
}

function ksProfilSubmitKepsek(event) {
    event.preventDefault();
    if (!window._ksProfilLastCtx) return;
    const { sess, ctx } = window._ksProfilLastCtx;

    const payload = {
        nip:         (document.getElementById('pf-ks-nip')?.value || '').trim(),
        pangkatGol:  (document.getElementById('pf-ks-pangkat')?.value || '').trim(),
        pendidikan:  (document.getElementById('pf-ks-pend')?.value || '').trim(),
        tmtMenjabat: (document.getElementById('pf-ks-tmt')?.value || '').trim(),
        telepon:     (document.getElementById('pf-ks-telp')?.value || '').trim(),
        email:       (document.getElementById('pf-ks-email')?.value || '').trim(),
        motto:       (document.getElementById('pf-ks-motto')?.value || '').trim()
    };

    ksProfilSaveSectionData(ctx.school.id, 'kepsek', payload);
    window._ksProfilEditState.kepsek = false;
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Simpan Data Kepala Sekolah', 'Portal Kepala Sekolah', `Pembaruan biodata Kepala Sekolah ${ctx.school.nama}`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Data Kepala Sekolah berhasil disimpan dan dikunci.', 'success');
    ksProfilRefreshUI();
}

function ksProfilSubmitVmt(event) {
    event.preventDefault();
    if (!window._ksProfilLastCtx) return;
    const { sess, ctx } = window._ksProfilLastCtx;

    const parseLines = (raw) => String(raw || '')
        .split('\n')
        .map(s => s.replace(/^\s*(\d+[.)]|[-•*])\s*/, '').trim())
        .filter(Boolean);

    const payload = {
        visi:   (document.getElementById('pf-visi')?.value || '').trim(),
        misi:   parseLines(document.getElementById('pf-misi')?.value),
        tujuan: parseLines(document.getElementById('pf-tujuan')?.value)
    };

    ksProfilSaveSectionData(ctx.school.id, 'vmt', payload);
    window._ksProfilEditState.vmt = false;
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Simpan Visi, Misi & Tujuan', 'Portal Kepala Sekolah', `Pembaruan Visi-Misi-Tujuan ${ctx.school.nama}`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Visi, Misi & Tujuan Sekolah berhasil disimpan dan dikunci.', 'success');
    ksProfilRefreshUI();
}

// Baca nilai terkini dari DOM form Struktur Organisasi agar ketikan manual tidak hilang saat tambah/geser baris
function ksProfilSyncStrukturDraftFromDOM() {
    const rows = document.querySelectorAll('#ks-pf-struktur-rows .ks-pf-str-row');
    if (!rows.length) {
        if (!Array.isArray(window._ksProfilStrukturDraft)) window._ksProfilStrukturDraft = [];
        return window._ksProfilStrukturDraft;
    }
    window._ksProfilStrukturDraft = Array.from(rows).map((r, i) => ({
        id: 'str_' + i + '_' + Date.now(),
        kategori:   r.querySelector('.ks-str-in-kat')?.value || 'lainnya',
        jabatan:    (r.querySelector('.ks-str-in-jab')?.value || '').trim(),
        nama:       (r.querySelector('.ks-str-in-nama')?.value || '').trim(),
        keterangan: (r.querySelector('.ks-str-in-ket')?.value || '').trim()
    }));
    return window._ksProfilStrukturDraft;
}

function ksProfilTambahBarisStruktur() {
    const list = ksProfilSyncStrukturDraftFromDOM();
    list.push({ id: 'str_new_' + Date.now(), kategori: 'wali', jabatan: '', nama: '', keterangan: '' });
    ksProfilRefreshUI();
}

function ksProfilHapusBarisStruktur(idx) {
    const list = ksProfilSyncStrukturDraftFromDOM();
    list.splice(idx, 1);
    ksProfilRefreshUI();
}

function ksProfilGeserBarisStruktur(idx, delta) {
    const list = ksProfilSyncStrukturDraftFromDOM();
    const target = idx + delta;
    if (target < 0 || target >= list.length) return;
    const tmp = list[idx];
    list[idx] = list[target];
    list[target] = tmp;
    ksProfilRefreshUI();
}

function ksProfilTarikStrukturDariSistem() {
    if (!window._ksProfilLastCtx) return;
    const { sess, ctx } = window._ksProfilLastCtx;
    const existing = ksProfilSyncStrukturDraftFromDOM();

    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const classes = typeof getDaftarKelasTerdaftar === 'function' ? getDaftarKelasTerdaftar(ctx.school.id) : [];
    const syncedKepsek = ksProfilGetSyncedKepsek(sess, ctx);

    const hasilTarik = [];
    // 1. Kepala Sekolah
    hasilTarik.push({
        id: 'sys_ks',
        kategori: 'pimpinan',
        jabatan: 'Kepala Sekolah',
        nama: syncedKepsek.nama,
        keterangan: ''
    });

    // 2. Pertahankan entri manual Komite / TU / Lainnya yang sudah diketik sebelumnya
    existing
        .filter(r => ['komite', 'staf', 'lainnya'].includes(r.kategori) && (r.jabatan || r.nama))
        .forEach(r => hasilTarik.push({ ...r }));

    // 3. Wali Kelas per Rombel di sekolah ini
    classes.forEach((cls, idx) => {
        const wali = users.find(u =>
            u.role === 'guru' &&
            u.subRole !== 'Guru Mapel' &&
            u.status !== 'nonaktif' &&
            (u.classId === cls.id || (cls.waliUserId && u.id === cls.waliUserId))
        );
        hasilTarik.push({
            id: 'sys_wali_' + idx,
            kategori: 'wali',
            jabatan: `Wali ${cls.namaKelas}`,
            nama: wali ? wali.nama : '(Belum ditetapkan)',
            keterangan: cls.fase || ''
        });
    });

    // 4. Guru Mata Pelajaran di sekolah ini
    users
        .filter(u => u.schoolId === ctx.school.id && u.role === 'guru' && u.subRole === 'Guru Mapel' && u.status !== 'nonaktif')
        .forEach((gm, idx) => {
            hasilTarik.push({
                id: 'sys_gm_' + idx,
                kategori: 'mapel',
                jabatan: `Guru ${gm.mapelDiampu || 'Mata Pelajaran'}`,
                nama: gm.nama,
                keterangan: gm.kelasDiampu || 'Kelas I–VI'
            });
        });

    window._ksProfilStrukturDraft = hasilTarik;
    if (typeof showToast === 'function') {
        showToast(`✓ Berhasil menarik ${hasilTarik.length} posisi dari data akun sekolah. Anda tetap bebas mengedit sebelum menyimpan.`, 'info');
    }
    ksProfilRefreshUI();
}

function ksProfilSubmitStruktur(event) {
    event.preventDefault();
    if (!window._ksProfilLastCtx) return;
    const { sess, ctx } = window._ksProfilLastCtx;

    const items = ksProfilSyncStrukturDraftFromDOM().filter(r => r.jabatan || r.nama);
    ksProfilSaveSectionData(ctx.school.id, 'struktur', { items });
    window._ksProfilEditState.struktur = false;
    window._ksProfilStrukturDraft = null;

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Simpan Struktur Organisasi', 'Portal Kepala Sekolah', `${items.length} jabatan pada ${ctx.school.nama}`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Struktur Organisasi berhasil disimpan dan dikunci.', 'success');
    ksProfilRefreshUI();
}

function ksProfilSubmitSejarah(event) {
    event.preventDefault();
    if (!window._ksProfilLastCtx) return;
    const { sess, ctx } = window._ksProfilLastCtx;

    const tonggak = String(document.getElementById('pf-sj-tonggak')?.value || '')
        .split('\n')
        .map(s => s.replace(/^\s*[-•*]\s*/, '').trim())
        .filter(Boolean);

    const payload = {
        tahunBerdiri:  (document.getElementById('pf-sj-tahun')?.value || '').trim(),
        noSkPendirian: (document.getElementById('pf-sj-sk')?.value || '').trim(),
        narasi:        (document.getElementById('pf-sj-narasi')?.value || '').trim(),
        tonggak
    };

    ksProfilSaveSectionData(ctx.school.id, 'sejarah', payload);
    window._ksProfilEditState.sejarah = false;

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Simpan Sejarah Sekolah', 'Portal Kepala Sekolah', `Sejarah ${ctx.school.nama}`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Sejarah Sekolah berhasil disimpan dan dikunci.', 'success');
    ksProfilRefreshUI();
}

function ksProfilCetakDokumen() {
    const adaYangDiedit = KS_PROFIL_SECTIONS.some(k => window._ksProfilEditState[k]);
    if (adaYangDiedit) {
        if (typeof showToast === 'function') {
            showToast('Simpan atau batalkan bagian yang sedang diedit terlebih dahulu agar dokumen cetak rapi.', 'warning');
        }
        return;
    }
    window.print();
}

// =========================================================
// 6. DAFTARKAN HALAMAN PROFIL SEKOLAH KE ROUTER KEPSEK
// =========================================================
window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};
window.KEPSEK_PAGE_RENDERERS['/kepsek/profil-sekolah'] = function (sess, ctx) {
    // Reset mode edit setiap kali baru membuka halaman agar selalu tampil rapi & terkunci
    KS_PROFIL_SECTIONS.forEach(k => { window._ksProfilEditState[k] = false; });
    window._ksProfilStrukturDraft = null;
    window._ksProfilLastCtx = { sess, ctx };

    return `<div id="ks-profil-root">${ksProfilBuildFullHTML(sess, ctx)}</div>`;
};