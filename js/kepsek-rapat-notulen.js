/* =========================================================
   TAHAP 64: RUANG RAPAT TERPADU (DAFTAR HADIR, NOTULEN,
   KEPUTUSAN), PELACAK TINDAK LANJUT & CETAK PAKET RAPAT
   - SUB-TAB 3: DAFTAR HADIR + KUORUM + TAMU, NOTULEN + FILE
                (EduFileVault) & HASIL KEPUTUSAN (1-KLIK RTL)
   - SUB-TAB 4: PELACAK TINDAK LANJUT LINTAS RAPAT & CETAK
                PAKET BERITA ACARA RAPAT LENGKAP HEMAT TINTA
   - SIAP REUSE OLEH PORTAL NOTULIS TERPISAH (TAHAP 65)
   ========================================================= */

const KS_RP64_ATT_STATUS = {
    hadir: { code: 'hadir', label: 'Hadir',      short: 'Hadir', cls: 'rp64-att-h', ico: '✅' },
    izin:  { code: 'izin',  label: 'Izin',       short: 'Izin',  cls: 'rp64-att-i', ico: '📝' },
    dl:    { code: 'dl',    label: 'Dinas Luar', short: 'DL',    cls: 'rp64-att-d', ico: '🚗' },
    sakit: { code: 'sakit', label: 'Sakit',      short: 'Sakit', cls: 'rp64-att-s', ico: '🤒' },
    alpa:  { code: 'alpa',  label: 'Tanpa Ket.', short: 'Alpa',  cls: 'rp64-att-a', ico: '✕' }
};
window.KS_RP64_ATT_STATUS = KS_RP64_ATT_STATUS;

const KS_RP64_RTL_STATUS = {
    belum:   { code: 'belum',   label: 'Belum Dikerjakan',  cls: 'pk-st-belum',    ico: '⏳' },
    proses:  { code: 'proses',  label: 'Sedang Dikerjakan', cls: 'pk-st-berjalan', ico: '🔄' },
    selesai: { code: 'selesai', label: 'Selesai',           cls: 'pk-st-selesai',  ico: '✅' }
};
window.KS_RP64_RTL_STATUS = KS_RP64_RTL_STATUS;

window._ksRp64State = {
    selectedMeetingId: '',
    roomSection: 'hadir', // 'hadir' | 'notulen' | 'keputusan'
    editNotulen: false,
    pendingNotulenFile: null,
    // Filter Sub-Tab 4 (Tindak Lanjut)
    rtlSearch: '',
    rtlFilterMeetingId: 'all',
    rtlFilterPicId: 'all',
    rtlFilterStatus: 'all',
    // Override konteks aktor saat dipanggil dari Portal Notulis (Tahap 65)
    actorCtx: null
};

// =========================================================
// 1. HELPER KONTEKS AKTOR, DIFF HARI & MODAL ROOT
// =========================================================
function rp64GetActorCtx() {
    if (window._ksRp64State.actorCtx) return window._ksRp64State.actorCtx;
    const base = window._ksRapatLastCtx;
    if (!base) return null;
    return {
        schoolId: base.ctx.school.id,
        school: base.ctx.school,
        classes: base.ctx.classes || [],
        actorName: base.sess?.nama || 'Kepala Sekolah',
        actorRole: 'Kepala Sekolah',
        isKepsek: true,
        sess: base.sess,
        ctx: base.ctx,
        modalRootId: 'ks-rapat-modal-root',
        refreshFn: () => { if (typeof ksRapatRefreshUI === 'function') ksRapatRefreshUI(); }
    };
}

function rp64GetModalRoot() {
    const act = rp64GetActorCtx();
    return document.getElementById(act?.modalRootId || 'ks-rapat-modal-root');
}

function ksRp64TutupModal() {
    window._ksRp64State.pendingNotulenFile = null;
    const root = rp64GetModalRoot();
    if (root) root.innerHTML = '';
}
window.ksRp64TutupModal = ksRp64TutupModal;

function rp64Refresh() {
    const act = rp64GetActorCtx();
    if (act && typeof act.refreshFn === 'function') act.refreshFn();
}

function rp64DiffDays(targetDateStr) {
    if (typeof srDiffDays === 'function') return srDiffDays(targetDateStr);
    const [y, m, d] = String(targetDateStr || '').split('-').map(Number);
    if (!y || !m || !d) return null;
    const t = new Date(y, m - 1, d);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((t.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
}

function rp64AddDays(days = 7) {
    const d = new Date();
    d.setDate(d.getDate() + days);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function rp64GetKepsekName(schoolId, fallback = 'Kepala Sekolah') {
    try {
        if (typeof ksProfilGetData === 'function') {
            const pf = ksProfilGetData(schoolId);
            if (pf?.identitas?.kepalaSekolah) return pf.identitas.kepalaSekolah;
        }
        const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
        const ks = users.find(u => u.schoolId === schoolId && u.role === 'kepsek' && u.status !== 'nonaktif');
        if (ks?.nama) return ks.nama;
    } catch (e) {}
    return fallback;
}

// =========================================================
// 2. SUB-TAB 3: RUANG RAPAT TERPADU (HADIR, NOTULEN, KEPUTUSAN)
// =========================================================
function ksRp64BuildTabRuangHTML(sess, ctx, store, actorOverride = null) {
    window._ksRp64State.actorCtx = actorOverride || null;
    const act = rp64GetActorCtx();
    const st = window._ksRp64State;

    const meetings = [...(store.meetings || [])].sort(
        (a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.jamMulai || '').localeCompare(String(a.jamMulai || ''))
    );

    if (meetings.length === 0) {
        return `
            <section class="ks-pf-card">
                <div class="ks-pf-empty-box" style="padding:30px;">
                    Belum ada jadwal rapat yang dibuat. Klik tombol <strong>⚡ + Rapat Dadakan</strong> atau buat jadwal pada tab <strong>🗓️ Jadwal Rapat & Agenda Kepsek</strong> terlebih dahulu agar daftar hadir, notulen, dan keputusan dapat diisi.
                </div>
            </section>
        `;
    }

    if (!st.selectedMeetingId || !meetings.some(m => m.id === st.selectedMeetingId)) {
        st.selectedMeetingId = meetings[0].id;
        st.editNotulen = false;
    }

    const mt = meetings.find(m => m.id === st.selectedMeetingId) || meetings[0];
    const staffList = ksRapatGetStaffOptions(ctx);
    const totalGuru = staffList.length;
    const attStats = ksRapatCountAttended(mt);
    const kuorumPct = totalGuru > 0 ? Math.min(100, Math.round((attStats.hadirGuru / totalGuru) * 100)) : (attStats.total > 0 ? 100 : 0);
    const stM = (typeof KS_RAPAT_STATUS !== 'undefined' && KS_RAPAT_STATUS[mt.status]) || { label: mt.status || 'Terjadwal', cls: 'rp63-st-plan', ico: '🗓️' };

    const notulen = mt.notulen || {};
    const notFiles = Array.isArray(notulen.files) ? notulen.files : [];
    const decisions = Array.isArray(mt.decisions) ? mt.decisions : [];
    const followUps = Array.isArray(mt.followUps) ? mt.followUps : [];
    const linkHadir = ksRapatBuildPortalUrl(ctx.school.id, 'hadir', mt.id);

    // A. PEMILIH RAPAT CEPAT
    const pickerHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:11px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📌 Pilih Rapat untuk Mengelola Daftar Hadir, Notulen & Keputusan (${meetings.length})</h3>
                    </div>
                    <p>Semua catatan kehadiran guru, notulen, lampiran foto, dan hasil keputusan tersimpan dalam satu folder rapat yang sama.</p>
                </div>
                <button type="button" class="ks-btn-primary" onclick="ksRp64CetakPaketRapat('${rpEsc(mt.id)}')">
                    🖨️ Cetak Paket Berita Acara Rapat
                </button>
            </div>

            <div class="ks-sup47-teacher-pills">
                ${meetings.map(m => {
                    const isSel = m.id === mt.id;
                    const aCnt = ksRapatCountAttended(m);
                    const hasNot = Boolean(m.notulen?.pembahasan || m.notulen?.pembukaan);
                    const dCnt = Array.isArray(m.decisions) ? m.decisions.length : 0;
                    return `
                        <button type="button" class="ks-sup47-tpill ${isSel ? 'active' : ''}"
                            onclick="ksRp64PilihRapat('${rpEsc(m.id)}')">
                            <strong>${m.isDadakan ? '⚡ ' : ''}${rpEsc(m.judul)}</strong>
                            <small>${rpEsc(rpFormatTanggal(m.tanggal))} • ${rpEsc(m.jamMulai || '')}</small>
                            <div class="ks-sup47-tpill-tags">
                                <span class="${aCnt.total > 0 ? 'ok' : ''}">👥 ${aCnt.total}</span>
                                <span class="${hasNot ? 'ok' : ''}">${hasNot ? '✓ Notulen' : '○ Notulen'}</span>
                                <span class="${dCnt > 0 ? 'ok' : ''}">⚖️ ${dCnt}</span>
                            </div>
                        </button>
                    `;
                }).join('')}
            </div>
        </section>
    `;

    // B. HEADER IDENTITAS RAPAT TERPILIH + PILL 3 RUANG KERJA
    const headerHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:14px; padding:16px 20px;">
            <div class="ks-pk49-card-head" style="margin-bottom:10px;">
                <div>
                    <div class="ks-gtk-name-row">
                        <span class="ks-rp63-st-pill ${stM.cls}">${stM.ico} ${stM.label}</span>
                        ${mt.isDadakan ? `<span class="ks-pk49-prio-pill">⚡ Dadakan</span>` : ''}
                        <span class="ks-group-chip">${rpEsc(mt.kategori)}</span>
                    </div>
                    <h3 style="margin:6px 0 3px; font-size:1.1rem; color:#0f172a;">${rpEsc(mt.judul)}</h3>
                    <div class="ks-gtk-subline">
                        <span>📅 <strong>${rpEsc(rpFormatTanggal(mt.tanggal))}</strong> (${rpEsc(mt.jamMulai)}${mt.jamSelesai ? ' – ' + rpEsc(mt.jamSelesai) : ''})</span>
                        <span>• 📍 ${rpEsc(mt.lokasi || 'Ruang Guru')}</span>
                        <span>• Pimpinan: <strong>${rpEsc(mt.pimpinan || '-')}</strong></span>
                        ${mt.notulisNama ? `<span>• Notulis: <strong>${rpEsc(mt.notulisNama)}</strong></span>` : ''}
                    </div>
                </div>

                <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                    <button type="button" class="btn-sm btn-soft-primary"
                        onclick="ksRapatSalinTeks('${encodeURIComponent(linkHadir)}', 'Link Hadir Rapat')">
                        📋 Salin Link Hadir Guru
                    </button>
                    ${mt.status !== 'selesai' ? `
                        <button type="button" class="btn-sm btn-soft-success"
                            onclick="ksRp64TandaiRapatSelesai('${rpEsc(mt.id)}')">
                            ✅ Tandai Rapat Selesai
                        </button>
                    ` : ''}
                </div>
            </div>

            <div class="ks-pd42-subpills" style="margin-bottom:0;">
                <button type="button" class="ks-pd42-pill ${st.roomSection === 'hadir' ? 'active' : ''}"
                    onclick="ksRp64SwitchRoomSection('hadir')">
                    👥 1. Daftar Hadir & Kuorum (${attStats.total}${totalGuru > 0 ? '/' + totalGuru : ''})
                </button>
                <button type="button" class="ks-pd42-pill ${st.roomSection === 'notulen' ? 'active' : ''}"
                    onclick="ksRp64SwitchRoomSection('notulen')">
                    📝 2. Notulen & Dokumentasi (${notFiles.length} file)
                </button>
                <button type="button" class="ks-pd42-pill ${st.roomSection === 'keputusan' ? 'active' : ''}"
                    onclick="ksRp64SwitchRoomSection('keputusan')">
                    ⚖️ 3. Hasil Keputusan (${decisions.length}) & RTL (${followUps.length})
                </button>
            </div>
        </section>
    `;

    // C. KONTEN SESUAI SUB-SECTION RUANG RAPAT
    let sectionHTML = '';
    if (st.roomSection === 'notulen') {
        sectionHTML = rp64BuildNotulenSectionHTML(mt, notulen, notFiles, act);
    } else if (st.roomSection === 'keputusan') {
        sectionHTML = rp64BuildKeputusanSectionHTML(mt, decisions, followUps, act);
    } else {
        sectionHTML = rp64BuildDaftarHadirSectionHTML(mt, staffList, attStats, kuorumPct, act);
    }

    return pickerHTML + headerHTML + sectionHTML;
}
window.ksRp64BuildTabRuangHTML = ksRp64BuildTabRuangHTML;

// =========================================================
// 3. BAGIAN A: DAFTAR HADIR LIVE, KUORUM & PESERTA TAMU
// =========================================================
function rp64BuildDaftarHadirSectionHTML(mt, staffList, attStats, kuorumPct, act) {
    const attMap = mt.attendance || {};
    const guests = Array.isArray(mt.guestAttendance) ? mt.guestAttendance : [];
    const totalGuru = staffList.length;

    const cntIzin = Object.values(attMap).filter(a => a && a.status === 'izin').length;
    const cntDl = Object.values(attMap).filter(a => a && a.status === 'dl').length;
    const cntSakit = Object.values(attMap).filter(a => a && a.status === 'sakit').length;
    const cntSelf = Object.values(attMap).filter(a => a && a.status === 'hadir' && a.bySelf).length;

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>👥 Daftar Hadir Peserta Rapat & Indikator Kuorum</h3>
                        <span class="${kuorumPct >= 50 ? 'ks-active-pill' : 'ks-dev-pill'}">
                            ${kuorumPct >= 50 ? `✓ Kuorum Tercapai (${kuorumPct}%)` : `Kuorum ${kuorumPct}%`}
                        </span>
                    </div>
                    <p>Guru yang mengklik hadir melalui Link Presensi 1-Klik (Tahap 65) atau Dashboard Guru otomatis tampil dengan lencana <strong>📱 Mandiri</strong>. Kepala Sekolah/Notulis juga dapat mencatat langsung di bawah ini.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    ${totalGuru > 0 ? `
                        <button type="button" class="btn-sm btn-soft-success" style="padding:7px 12px;"
                            onclick="ksRp64TandaiSemuaHadir('${rpEsc(mt.id)}')">
                            ✅ Hadirkan Semua GTK
                        </button>
                    ` : ''}
                    <button type="button" class="ks-btn-primary" onclick="ksRp64BukaModalTamu('${rpEsc(mt.id)}')">
                        + Tambah Peserta Tamu
                    </button>
                </div>
            </div>

            <!-- Bar Progres Kuorum -->
            <div class="ks-rp64-kuorum-bar">
                <div class="ks-rp64-kb-top">
                    <span>
                        GTK Hadir: <strong>${attStats.hadirGuru} / ${totalGuru}</strong>
                        ${cntSelf > 0 ? ` <small style="color:#059669;">(📱 ${cntSelf} klik mandiri)</small>` : ''}
                        • Tamu: <strong>${guests.length}</strong>
                        • Izin: ${cntIzin} • DL: ${cntDl} • Sakit: ${cntSakit}
                    </span>
                    <strong>${kuorumPct}%</strong>
                </div>
                <div class="ks-att-pct-track" style="height:10px;">
                    <div class="ks-att-pct-fill ${kuorumPct >= 75 ? 'bar-great' : (kuorumPct >= 50 ? 'bar-good' : 'bar-warn')}" style="width:${kuorumPct}%;"></div>
                </div>
            </div>

            ${staffList.length === 0 ? `
                <div class="ks-pf-empty-box" style="margin-top:12px;">
                    Belum ada GTK terdaftar pada sekolah ini. Anda dapat menambahkan peserta secara manual lewat tombol <strong>+ Tambah Peserta Tamu</strong>.
                </div>
            ` : `
                <div class="table-responsive" style="margin-top:12px;">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:36px;" class="col-center">No</th>
                                <th style="min-width:190px;">Nama Guru / Tendik</th>
                                <th style="width:270px;" class="col-center">Status Kehadiran</th>
                                <th style="width:125px;" class="col-center">Waktu & Sumber</th>
                                <th style="min-width:140px;">Catatan</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${staffList.map((g, idx) => {
                                const rec = attMap[g.id] || null;
                                const curSt = rec?.status || '';
                                return `
                                    <tr>
                                        <td class="col-center">${idx + 1}</td>
                                        <td>
                                            <strong>${rpEsc(g.nama)}</strong>
                                            <div class="siswa-cell-sub">${rpEsc(g.tugas || 'GTK')}</div>
                                        </td>
                                        <td class="col-center">
                                            <div class="ks-rp64-att-btns">
                                                ${['hadir', 'izin', 'dl', 'sakit', 'alpa'].map(code => {
                                                    const meta = KS_RP64_ATT_STATUS[code];
                                                    const active = curSt === code;
                                                    return `
                                                        <button type="button"
                                                            class="ks-rp64-att-btn ${active ? 'active ' + meta.cls : ''}"
                                                            title="${meta.label}"
                                                            onclick="ksRp64SetKehadiranGuru('${rpEsc(mt.id)}', '${rpEsc(g.id)}', '${rpEsc(g.nama.replace(/'/g, "\\'"))}', '${rpEsc((g.tugas || '').replace(/'/g, "\\'"))}', '${code}')">
                                                            ${meta.short}
                                                        </button>
                                                    `;
                                                }).join('')}
                                            </div>
                                        </td>
                                        <td class="col-center">
                                            ${rec?.waktu ? `
                                                <strong>${rpEsc(rec.waktu)}</strong>
                                                <div class="siswa-cell-sub">${rec.bySelf ? '📱 Mandiri' : '✍️ Notulis'}</div>
                                            ` : `<span class="ks-pf-empty-txt">—</span>`}
                                        </td>
                                        <td>
                                            <input type="text" class="form-control ks-rp64-note-in"
                                                placeholder="Keterangan singkat..."
                                                value="${rpEsc(rec?.catatan || '')}"
                                                onchange="ksRp64SimpanCatatanHadir('${rpEsc(mt.id)}', '${rpEsc(g.id)}', '${rpEsc(g.nama.replace(/'/g, "\\'"))}', '${rpEsc((g.tugas || '').replace(/'/g, "\\'"))}', this.value)">
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `}

            <!-- Peserta Tamu Non-Akun (Komite, Pengawas, Narasumber) -->
            <div class="ks-pf-subbox" style="margin-top:16px;">
                <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
                    <div class="ks-pf-subbox-title" style="margin:0;">🤝 Peserta Tamu / Non-Akun (Komite, Pengawas, Narasumber) — ${guests.length} Orang</div>
                    <button type="button" class="btn-sm btn-soft-primary" onclick="ksRp64BukaModalTamu('${rpEsc(mt.id)}')">+ Catat Tamu</button>
                </div>

                ${guests.length === 0 ? `
                    <p class="ks-pf-empty-txt" style="margin:0; font-size:0.8rem;">Belum ada peserta tamu eksternal yang dicatat pada rapat ini.</p>
                ` : `
                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th style="width:36px;" class="col-center">No</th>
                                    <th>Nama Peserta Tamu</th>
                                    <th>Jabatan / Unsur</th>
                                    <th style="width:95px;" class="col-center">Jam Hadir</th>
                                    <th style="width:65px;" class="col-center">Hapus</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${guests.map((tm, i) => `
                                    <tr>
                                        <td class="col-center">${i + 1}</td>
                                        <td><strong>${rpEsc(tm.nama)}</strong>${tm.keterangan ? `<div class="siswa-cell-sub">${rpEsc(tm.keterangan)}</div>` : ''}</td>
                                        <td>${rpEsc(tm.jabatan || 'Tamu Undangan')}${tm.instansi ? ` • ${rpEsc(tm.instansi)}` : ''}</td>
                                        <td class="col-center"><strong>${rpEsc(tm.waktu || '-')}</strong></td>
                                        <td class="col-center">
                                            <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Tamu"
                                                onclick="ksRp64HapusTamu('${rpEsc(mt.id)}', '${rpEsc(tm.id)}')">✕</button>
                                        </td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>
                `}
            </div>
        </section>
    `;
}

// =========================================================
// 4. BAGIAN B: NOTULEN RAPAT TERSTRUKTUR & LAMPIRAN (EduFileVault)
// =========================================================
function rp64BuildNotulenSectionHTML(mt, notulen, notFiles, act) {
    const st = window._ksRp64State;
    const hasContent = Boolean(notulen.pembukaan || notulen.pembahasan || notulen.masukan || notulen.kendala || notulen.catatanPenutup);

    return `
        <section class="ks-pf-card ${st.editNotulen ? 'is-editing-card' : ''} no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📝 Notulen & Ringkasan Pembahasan Rapat</h3>
                        ${st.editNotulen
                            ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Menulis Notulen</span>`
                            : (notulen.locked && hasContent
                                ? `<span class="ks-pf-lock-badge is-locked">🔒 Terkunci • Oleh ${rpEsc(notulen.updatedBy || 'Notulis')} (${rpEsc(rpFormatWaktu(notulen.updatedAt))})</span>`
                                : `<span class="ks-pf-lock-badge is-empty">📝 Belum Diisi</span>`)}
                    </div>
                    <p>Format notulen terstruktur agar mudah dijadikan arsip laporan HBG, rapat dinas, maupun bahan akreditasi sekolah.</p>
                </div>
                ${!st.editNotulen ? `
                    <button type="button" class="ks-pf-edit-btn" onclick="ksRp64ToggleEditNotulen(true)">
                        ✏️ ${hasContent ? 'Edit Notulen' : 'Tulis Notulen Rapat'}
                    </button>
                ` : ''}
            </div>

            ${st.editNotulen ? `
                <form onsubmit="ksRp64SimpanNotulen(event, '${rpEsc(mt.id)}')">
                    <div class="form-group">
                        <label for="rp64-nt-buka">1. Pembukaan & Arahan Pimpinan Rapat</label>
                        <textarea id="rp64-nt-buka" class="form-control" rows="2"
                            placeholder="Contoh: Rapat dibuka pukul 13.00 WITA oleh Kepala Sekolah dengan arahan peningkatan kedisiplinan dan persiapan asesmen...">${rpEsc(notulen.pembukaan || '')}</textarea>
                    </div>
                    <div class="form-group">
                        <label for="rp64-nt-bahas">2. Ringkasan Pembahasan Utama *</label>
                        <textarea id="rp64-nt-bahas" class="form-control" rows="4" required
                            placeholder="Uraikan pokok-pokok pembahasan rapat secara runtut dan jelas...">${rpEsc(notulen.pembahasan || '')}</textarea>
                    </div>
                    <div class="ks-pf-grid-2">
                        <div class="form-group">
                            <label for="rp64-nt-masuk">3. Usulan, Masukan & Diskusi Peserta</label>
                            <textarea id="rp64-nt-masuk" class="form-control" rows="3"
                                placeholder="Catat pendapat/saran dari guru kelas, guru mapel, atau komite...">${rpEsc(notulen.masukan || '')}</textarea>
                        </div>
                        <div class="form-group">
                            <label for="rp64-nt-kendala">4. Kendala & Catatan Penutup</label>
                            <textarea id="rp64-nt-kendala" class="form-control" rows="3"
                                placeholder="Catat kendala yang muncul, jadwal evaluasi berikutnya, serta waktu penutupan rapat...">${rpEsc(notulen.kendala || notulen.catatanPenutup || '')}</textarea>
                        </div>
                    </div>

                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksRp64ToggleEditNotulen(false)">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Notulen Rapat</button>
                    </div>
                </form>
            ` : (hasContent ? `
                <div class="ks-rp64-notulen-doc">
                    ${notulen.pembukaan ? `<div class="ks-rp64-nd-sec"><h5>1. Pembukaan & Arahan Pimpinan</h5><p>${rpEsc(notulen.pembukaan).replace(/\n/g, '<br>')}</p></div>` : ''}
                    ${notulen.pembahasan ? `<div class="ks-rp64-nd-sec"><h5>2. Ringkasan Pembahasan Utama</h5><p>${rpEsc(notulen.pembahasan).replace(/\n/g, '<br>')}</p></div>` : ''}
                    ${notulen.masukan ? `<div class="ks-rp64-nd-sec"><h5>3. Usulan & Masukan Peserta</h5><p>${rpEsc(notulen.masukan).replace(/\n/g, '<br>')}</p></div>` : ''}
                    ${(notulen.kendala || notulen.catatanPenutup) ? `<div class="ks-rp64-nd-sec"><h5>4. Kendala & Catatan Penutup</h5><p>${rpEsc(notulen.kendala || notulen.catatanPenutup).replace(/\n/g, '<br>')}</p></div>` : ''}
                </div>
            ` : `
                <div class="ks-pf-empty-box" style="padding:24px;">
                    Notulen untuk rapat <strong>${rpEsc(mt.judul)}</strong> belum ditulis. Klik <strong>✏️ Tulis Notulen Rapat</strong> di kanan atas untuk mulai mencatat.
                </div>
            `)}
        </section>

        <!-- Lampiran Foto Dokumentasi & Materi Rapat (EduFileVault) -->
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📎 Foto Dokumentasi & Lampiran Materi Rapat (${notFiles.length})</h3>
                    </div>
                    <p>Unggah foto suasana rapat (JPG/PNG/WEBP), bahan paparan, atau daftar hadir fisik bertanda tangan (PDF/DOCX/XLSX).</p>
                </div>
                <button type="button" class="ks-btn-primary" onclick="ksRp64BukaModalUploadFile('${rpEsc(mt.id)}')">
                    ⬆️ Unggah Foto / Berkas Rapat
                </button>
            </div>

            ${notFiles.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:20px;">
                    Belum ada foto dokumentasi atau berkas materi yang dilampirkan pada rapat ini.
                </div>
            ` : `
                <div class="ks-sup46-file-grid">
                    ${notFiles.map(f => {
                        const ico = typeof EduFileVault !== 'undefined' ? EduFileVault.getFileIcon(f.file?.ext) : '📄';
                        const sz = typeof EduFileVault !== 'undefined' ? EduFileVault.formatSize(f.file?.size) : '';
                        return `
                            <article class="ks-sup46-file-item">
                                <div class="ks-sup46-fi-top">
                                    <span class="ks-sup46-fi-ico">${ico}</span>
                                    <div style="flex:1; min-width:0;">
                                        <strong class="ks-sup46-fi-title">${rpEsc(f.judul)}</strong>
                                        <div class="siswa-cell-sub">${rpEsc(f.file?.name || '')} (${rpEsc(sz)})</div>
                                        <div class="siswa-cell-sub">Oleh ${rpEsc(f.uploadedBy || 'Notulis')} • ${rpEsc(rpFormatWaktu(f.uploadedAt))}</div>
                                    </div>
                                </div>
                                <div class="ks-sup46-fi-acts">
                                    <button type="button" class="btn-sm btn-soft-primary"
                                        onclick="EduDocViewer.openModal('${rpEsc(f.file?.fileId || '')}', '${rpEsc(f.judul)} — ${rpEsc(mt.judul)}')">
                                        👁️ Lihat
                                    </button>
                                    <button type="button" class="btn-sm btn-soft-neutral"
                                        onclick="EduFileVault.downloadFile('${rpEsc(f.file?.fileId || '')}', '${rpEsc(f.file?.name || '')}')">
                                        ⬇️ Unduh
                                    </button>
                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Lampiran"
                                        onclick="ksRp64HapusFileNotulen('${rpEsc(mt.id)}', '${rpEsc(f.id)}')">🗑️</button>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>
    `;
}

// =========================================================
// 5. BAGIAN C: HASIL KEPUTUSAN RAPAT & TURUNKAN 1-KLIK KE RTL
// =========================================================
function rp64BuildKeputusanSectionHTML(mt, decisions, followUps, act) {
    return `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>⚖️ Poin Hasil Keputusan Rapat (${decisions.length})</h3>
                        <span class="ks-pf-lock-badge is-locked">🔒 Tersimpan & Siap Turunkan ke Tindak Lanjut</span>
                    </div>
                    <p>Catat setiap kesepakatan resmi rapat secara bernomor, lalu klik <strong>🚀 Turunkan ke Tindak Lanjut</strong> agar langsung memiliki PIC Guru & tenggat.</p>
                </div>
                <button type="button" class="ks-btn-primary" onclick="ksRp64BukaModalKeputusan('${rpEsc(mt.id)}', '')">
                    + Tambah Poin Keputusan
                </button>
            </div>

            ${decisions.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:24px;">
                    Belum ada poin hasil keputusan pada rapat ini. Klik <strong>+ Tambah Poin Keputusan</strong> untuk mencatat kesepakatan rapat.
                </div>
            ` : `
                <div class="ks-pk50-ind-list">
                    ${decisions.map((dec, idx) => {
                        const isAgreed = dec.status !== 'ditunda';
                        const linkedCount = followUps.filter(f => f.decisionId === dec.id).length;
                        return `
                            <article class="ks-rp64-dec-card ${isAgreed ? 'dec-ok' : 'dec-hold'}">
                                <div class="ks-pk50-ind-card-main">
                                    <span class="ks-pk50-ind-num">${idx + 1}</span>
                                    <div style="flex:1; min-width:0;">
                                        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center; margin-bottom:4px;">
                                            <span class="${isAgreed ? 'ks-active-pill' : 'ks-dev-pill'}">
                                                ${isAgreed ? '✅ Disepakati' : '⏳ Ditunda / Dibahas Ulang'}
                                            </span>
                                            ${dec.bidang ? `<span class="ks-group-chip">${rpEsc(dec.bidang)}</span>` : ''}
                                            ${linkedCount > 0 ? `<span class="ks-group-chip" style="background:#dbeafe; color:#1d4ed8;">🚀 ${linkedCount} RTL</span>` : ''}
                                        </div>
                                        <strong style="display:block; font-size:0.92rem; color:#0f172a; line-height:1.45;">${rpEsc(dec.isi)}</strong>
                                        <div class="siswa-cell-sub" style="margin-top:3px;">Dicatat oleh ${rpEsc(dec.createdBy || 'Notulis')} • ${rpEsc(rpFormatWaktu(dec.updatedAt))}</div>
                                    </div>
                                </div>

                                <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                                    <button type="button" class="btn-sm btn-soft-success"
                                        onclick="ksRp64BukaModalFollowUp('${rpEsc(mt.id)}', '', '${rpEsc(dec.id)}')">
                                        🚀 Turunkan ke RTL
                                    </button>
                                    <button type="button" class="btn-sm btn-soft-primary"
                                        onclick="ksRp64BukaModalKeputusan('${rpEsc(mt.id)}', '${rpEsc(dec.id)}')">✏️</button>
                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Keputusan"
                                        onclick="ksRp64HapusKeputusan('${rpEsc(mt.id)}', '${rpEsc(dec.id)}')">🗑️</button>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>

        <!-- Ringkasan Tindak Lanjut Khusus Rapat Ini -->
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row"><h3>🚀 Tindak Lanjut Khusus Rapat Ini (${followUps.length})</h3></div>
                    <p>Daftar aksi nyata yang ditugaskan dari rapat ini beserta penanggung jawabnya.</p>
                </div>
                <button type="button" class="ks-btn-outline" onclick="ksRp64BukaModalFollowUp('${rpEsc(mt.id)}', '', '')">
                    + Tambah Tindak Lanjut
                </button>
            </div>

            ${followUps.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:18px;">
                    Belum ada tindak lanjut untuk rapat ini. Klik <strong>🚀 Turunkan ke RTL</strong> pada salah satu poin keputusan di atas.
                </div>
            ` : `
                <div class="ks-mv54-finding-stack">
                    ${followUps.map(f => rp64BuildSingleRtlCardHTML(mt, f, false)).join('')}
                </div>
            `}
        </section>
    `;
}

// =========================================================
// 6. SUB-TAB 4: PELACAK TINDAK LANJUT LINTAS RAPAT & ARSIP CETAK
// =========================================================
function rp64BuildSingleRtlCardHTML(mt, f, showMeetingTag = true) {
    const stM = KS_RP64_RTL_STATUS[f.status] || KS_RP64_RTL_STATUS.belum;
    const dLeft = f.tenggat && f.status !== 'selesai' ? rp64DiffDays(f.tenggat) : null;
    const isLate = dLeft !== null && dLeft < 0;

    return `
        <article class="ks-mv54-rtl-card st-${f.status === 'selesai' ? 'selesai' : (f.status === 'proses' ? 'proses' : 'belum')}">
            <div class="ks-pk49-card-head" style="margin-bottom:6px;">
                <div>
                    <div class="ks-gtk-name-row">
                        <span class="ks-pk49-st-chip ${stM.cls}">${stM.ico} ${stM.label}</span>
                        ${isLate ? `<span class="ks-pk49-due-pill is-late">⚠️ Lewat ${Math.abs(dLeft)} hr</span>` : ''}
                        ${showMeetingTag ? `<span class="ks-group-chip">🗓️ ${rpEsc(mt.judul)} (${rpEsc(rpFormatTanggal(mt.tanggal))})</span>` : ''}
                    </div>
                    <h4 style="margin:6px 0 3px; font-size:0.95rem; color:#0f172a;">${rpEsc(f.aksi)}</h4>
                    <div class="ks-gtk-subline">
                        <span>👨‍🏫 PIC: <strong>${rpEsc(f.picName || 'Kepala Sekolah')}</strong></span>
                        <span>• 🗓️ Tenggat: <strong>${rpEsc(rpFormatTanggal(f.tenggat))}</strong></span>
                        ${f.decisionText ? `<span>• ⚖️ Keputusan: ${rpEsc(f.decisionText.slice(0, 60))}${f.decisionText.length > 60 ? '...' : ''}</span>` : ''}
                    </div>
                </div>
            </div>

            ${f.catatanGuru ? `
                <div class="ks-pkg-note-preview" style="margin-top:6px;">
                    <span><strong>📝 Laporan Pelaksanaan PIC${f.doneAt ? ' (' + rpEsc(rpFormatWaktu(f.doneAt)) + ')' : ''}:</strong> ${rpEsc(f.catatanGuru)}</span>
                </div>
            ` : ''}

            <div class="ks-gtk-card-foot" style="margin-top:9px;">
                <div class="ks-pk50-st-toggle">
                    ${['belum', 'proses', 'selesai'].map(code => {
                        const m = KS_RP64_RTL_STATUS[code];
                        const actCls = code === 'selesai' ? 'st-d' : (code === 'proses' ? 'st-r' : 'st-b');
                        return `
                            <button type="button" class="ks-pk50-stbtn ${f.status === code ? 'active ' + actCls : ''}"
                                onclick="ksRp64SetStatusFollowUp('${rpEsc(mt.id)}', '${rpEsc(f.id)}', '${code}')">
                                ${m.ico} ${m.label}
                            </button>
                        `;
                    }).join('')}
                </div>

                <div style="display:flex; gap:5px; align-items:center;">
                    <button type="button" class="btn-sm btn-soft-primary"
                        onclick="ksRp64BukaModalFollowUp('${rpEsc(mt.id)}', '${rpEsc(f.id)}', '')">✏️ Edit</button>
                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus RTL"
                        onclick="ksRp64HapusFollowUp('${rpEsc(mt.id)}', '${rpEsc(f.id)}')">🗑️</button>
                </div>
            </div>
        </article>
    `;
}

function ksRp64BuildTabTindakLanjutHTML(sess, ctx, store, actorOverride = null) {
    window._ksRp64State.actorCtx = actorOverride || null;
    const st = window._ksRp64State;
    const staffList = ksRapatGetStaffOptions(ctx);
    const meetings = [...(store.meetings || [])].sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')));

    const allRtls = [];
    meetings.forEach(mt => {
        (mt.followUps || []).forEach(f => {
            allRtls.push({ mt, f });
        });
    });

    const total = allRtls.length;
    const jmlSelesai = allRtls.filter(x => x.f.status === 'selesai').length;
    const jmlProses = allRtls.filter(x => x.f.status === 'proses').length;
    const jmlTerlambat = allRtls.filter(x => {
        if (x.f.status === 'selesai' || !x.f.tenggat) return false;
        const d = rp64DiffDays(x.f.tenggat);
        return d !== null && d < 0;
    }).length;

    const q = (st.rtlSearch || '').trim().toLowerCase();
    const filtered = allRtls.filter(({ mt, f }) => {
        if (st.rtlFilterMeetingId !== 'all' && mt.id !== st.rtlFilterMeetingId) return false;
        if (st.rtlFilterPicId !== 'all' && f.picId !== st.rtlFilterPicId) return false;
        if (st.rtlFilterStatus !== 'all' && f.status !== st.rtlFilterStatus) return false;
        if (q) {
            const hay = `${f.aksi} ${f.picName || ''} ${mt.judul} ${f.decisionText || ''} ${f.catatanGuru || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    return `
        <section class="ks-pkg-summary-grid no-print">
            <div class="ks-pkg-sum-card">
                <span>Total Tindak Lanjut Rapat</span>
                <strong>${total}</strong>
                <small>Tersinkron ke Dashboard Guru PIC (Tahap 65)</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Selesai Dilaksanakan</span>
                <strong style="color:#059669;">${jmlSelesai} / ${total}</strong>
                <small>${total > 0 ? Math.round((jmlSelesai / total) * 100) + '% keputusan tuntas' : 'Belum ada RTL'}</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Sedang Dikerjakan</span>
                <strong style="color:#0284c7;">${jmlProses}</strong>
                <small>Dalam proses eksekusi guru/tim</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Melewati Tenggat</span>
                <strong style="${jmlTerlambat > 0 ? 'color:#dc2626;' : 'color:#059669;'}">${jmlTerlambat}</strong>
                <small>${jmlTerlambat > 0 ? 'Perlu pengingat Kepala Sekolah' : '✓ Semua masih sesuai jadwal'}</small>
            </div>
        </section>

        <!-- Panel Pelacak Tindak Lanjut Lintas Rapat -->
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🚀 Pelacak Tindak Lanjut Hasil Rapat (${filtered.length})</h3>
                    </div>
                    <p>Pantau seluruh tugas pasca-rapat lintas kegiatan agar setiap keputusan rapat benar-benar dieksekusi.</p>
                </div>
                ${meetings.length > 0 ? `
                    <button type="button" class="ks-btn-primary" onclick="ksRp64BukaModalFollowUp('${rpEsc(meetings[0].id)}', '', '')">
                        + Tambah Tindak Lanjut
                    </button>
                ` : ''}
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-rp64-rtlsearch"
                    placeholder="🔍 Cari aksi tindak lanjut, guru PIC, judul rapat, atau keputusan..."
                    value="${rpEsc(st.rtlSearch)}"
                    oninput="ksRp64SetFilter('rtlSearch', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksRp64SetFilter('rtlFilterMeetingId', this.value)">
                    <option value="all" ${st.rtlFilterMeetingId === 'all' ? 'selected' : ''}>Semua Rapat (${meetings.length})</option>
                    ${meetings.map(m => `<option value="${rpEsc(m.id)}" ${st.rtlFilterMeetingId === m.id ? 'selected' : ''}>${rpEsc(m.judul)}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksRp64SetFilter('rtlFilterPicId', this.value)">
                    <option value="all" ${st.rtlFilterPicId === 'all' ? 'selected' : ''}>Semua Penanggung Jawab</option>
                    ${staffList.map(g => `<option value="${rpEsc(g.id)}" ${st.rtlFilterPicId === g.id ? 'selected' : ''}>${rpEsc(g.nama)}</option>`).join('')}
                    <option value="__kepsek__" ${st.rtlFilterPicId === '__kepsek__' ? 'selected' : ''}>Kepala Sekolah (Langsung)</option>
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:170px;" onchange="ksRp64SetFilter('rtlFilterStatus', this.value)">
                    <option value="all" ${st.rtlFilterStatus === 'all' ? 'selected' : ''}>Semua Status</option>
                    ${Object.values(KS_RP64_RTL_STATUS).map(s => `<option value="${s.code}" ${st.rtlFilterStatus === s.code ? 'selected' : ''}>${s.ico} ${s.label}</option>`).join('')}
                </select>
            </div>

            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:26px;">
                    ${total === 0
                        ? 'Belum ada Tindak Lanjut Rapat. Buka tab <strong>📝 Ruang Rapat</strong> lalu klik <strong>🚀 Turunkan ke RTL</strong> pada poin keputusan rapat.'
                        : 'Tidak ada tindak lanjut rapat yang cocok dengan filter Anda.'}
                </div>
            ` : `
                <div class="ks-mv54-finding-stack">
                    ${filtered.map(({ mt, f }) => rp64BuildSingleRtlCardHTML(mt, f, true)).join('')}
                </div>
            `}
        </section>

        <!-- Arsip Paket Berita Acara Rapat (Siap Cetak 1-Klik per Rapat) -->
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row"><h3>🖨️ Arsip & Cetak Paket Berita Acara Rapat Lengkap (${meetings.length})</h3></div>
                    <p>Setiap paket cetak menggabungkan <strong>Identitas Rapat + Notulen + Hasil Keputusan + Tindak Lanjut + Daftar Hadir & Kolom Paraf</strong> dalam format putih bersih hemat tinta.</p>
                </div>
            </div>

            ${meetings.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:20px;">Belum ada rapat tercatat.</div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:34px;" class="col-center">No</th>
                                <th>Judul Rapat & Tanggal</th>
                                <th style="width:90px;" class="col-center">Hadir</th>
                                <th style="width:95px;" class="col-center">Notulen</th>
                                <th style="width:95px;" class="col-center">Keputusan</th>
                                <th style="width:90px;" class="col-center">RTL</th>
                                <th style="width:185px;" class="col-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${meetings.map((m, i) => {
                                const aCnt = ksRapatCountAttended(m);
                                const hasNot = Boolean(m.notulen?.pembahasan || m.notulen?.pembukaan);
                                const dCnt = Array.isArray(m.decisions) ? m.decisions.length : 0;
                                const fList = Array.isArray(m.followUps) ? m.followUps : [];
                                const fDone = fList.filter(x => x.status === 'selesai').length;
                                return `
                                    <tr>
                                        <td class="col-center">${i + 1}</td>
                                        <td>
                                            <strong>${m.isDadakan ? '⚡ ' : ''}${rpEsc(m.judul)}</strong>
                                            <div class="siswa-cell-sub">${rpEsc(rpFormatTanggal(m.tanggal))} • ${rpEsc(m.kategori)} • ${rpEsc(m.lokasi || '-')}</div>
                                        </td>
                                        <td class="col-center"><strong>${aCnt.total} org</strong></td>
                                        <td class="col-center">${hasNot ? `<span class="ks-active-pill">✓ Ada</span>` : `<span class="ks-pf-empty-txt">Kosong</span>`}</td>
                                        <td class="col-center"><strong>${dCnt} poin</strong></td>
                                        <td class="col-center"><strong>${fDone}/${fList.length}</strong></td>
                                        <td class="col-center">
                                            <div style="display:inline-flex; gap:5px; flex-wrap:wrap; justify-content:center;">
                                                <button type="button" class="btn-sm btn-soft-neutral"
                                                    onclick="ksRp64PilihDanBukaRuang('${rpEsc(m.id)}')">📝 Kelola</button>
                                                <button type="button" class="btn-sm btn-soft-primary"
                                                    onclick="ksRp64CetakPaketRapat('${rpEsc(m.id)}')">🖨️ Cetak Paket</button>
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
    `;
}
window.ksRp64BuildTabTindakLanjutHTML = ksRp64BuildTabTindakLanjutHTML;

// =========================================================
// 7. AKSI DAFTAR HADIR, PESERTA TAMU, NOTULEN, LAMPIRAN & KEPUTUSAN
// =========================================================
function ksRp64PilihRapat(meetingId) {
    window._ksRp64State.selectedMeetingId = meetingId;
    window._ksRp64State.editNotulen = false;
    rp64Refresh();
}
window.ksRp64PilihRapat = ksRp64PilihRapat;

function ksRp64PilihDanBukaRuang(meetingId) {
    window._ksRp64State.selectedMeetingId = meetingId;
    if (window._ksRp64State.actorCtx?.switchToRuangFn) {
        window._ksRp64State.actorCtx.switchToRuangFn(meetingId);
    } else if (typeof ksRapatBukaRuangDariDaftar === 'function') {
        ksRapatBukaRuangDariDaftar(meetingId);
    }
}

function ksRp64SwitchRoomSection(sec) {
    window._ksRp64State.roomSection = sec;
    window._ksRp64State.editNotulen = false;
    rp64Refresh();
}
window.ksRp64SwitchRoomSection = ksRp64SwitchRoomSection;

function ksRp64TandaiRapatSelesai(meetingId) {
    const act = rp64GetActorCtx();
    if (!act) return;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;
    mt.status = 'selesai';
    mt.updatedAt = new Date().toISOString();
    ksRapatSaveSchoolStore(act.schoolId, store);
    if (typeof showToast === 'function') showToast(`✅ Rapat "${mt.judul}" ditandai Selesai.`, 'success');
    rp64Refresh();
}

function ksRp64SetKehadiranGuru(meetingId, userId, nama, tugas, statusCode) {
    const act = rp64GetActorCtx();
    if (!act) return;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;
    if (!mt.attendance || typeof mt.attendance !== 'object') mt.attendance = {};

    const prev = mt.attendance[userId] || {};
    mt.attendance[userId] = {
        userId,
        nama,
        tugas,
        status: statusCode,
        waktu: (statusCode === 'hadir' && !prev.waktu) ? rpNowTimeStr(0) : (statusCode === 'alpa' ? '' : (prev.waktu || rpNowTimeStr(0))),
        catatan: prev.catatan || '',
        bySelf: prev.bySelf && statusCode === prev.status ? true : false,
        updatedAt: new Date().toISOString()
    };
    mt.updatedAt = new Date().toISOString();
    ksRapatSaveSchoolStore(act.schoolId, store);
    rp64Refresh();
}

function ksRp64SimpanCatatanHadir(meetingId, userId, nama, tugas, catatanVal) {
    const act = rp64GetActorCtx();
    if (!act) return;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;
    if (!mt.attendance || typeof mt.attendance !== 'object') mt.attendance = {};

    const prev = mt.attendance[userId] || { userId, nama, tugas, status: 'hadir', waktu: rpNowTimeStr(0), bySelf: false };
    mt.attendance[userId] = { ...prev, catatan: String(catatanVal || '').trim(), updatedAt: new Date().toISOString() };
    ksRapatSaveSchoolStore(act.schoolId, store);
}

function ksRp64TandaiSemuaHadir(meetingId) {
    const act = rp64GetActorCtx();
    if (!act) return;
    if (!confirm('Tandai seluruh GTK yang belum berstatus (atau alpa) menjadi Hadir pada rapat ini?')) return;

    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;
    if (!mt.attendance || typeof mt.attendance !== 'object') mt.attendance = {};

    const staffList = ksRapatGetStaffOptions({ school: act.school, classes: act.classes });
    const nowTime = rpNowTimeStr(0);
    const nowIso = new Date().toISOString();
    let cnt = 0;

    staffList.forEach(g => {
        const cur = mt.attendance[g.id];
        if (!cur || !cur.status || cur.status === 'alpa') {
            mt.attendance[g.id] = {
                userId: g.id,
                nama: g.nama,
                tugas: g.tugas || 'GTK',
                status: 'hadir',
                waktu: nowTime,
                catatan: cur?.catatan || '',
                bySelf: false,
                updatedAt: nowIso
            };
            cnt++;
        }
    });

    mt.updatedAt = nowIso;
    ksRapatSaveSchoolStore(act.schoolId, store);
    if (typeof showToast === 'function') showToast(`✅ ${cnt} GTK ditandai Hadir pada rapat ini.`, 'success');
    rp64Refresh();
}

function ksRp64BukaModalTamu(meetingId) {
    const root = rp64GetModalRoot();
    if (!root) return;
    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksRp64TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 500px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">DAFTAR HADIR PESERTA TAMU</span>
                        <h3>🤝 Tambah Peserta Tamu Rapat</h3>
                        <p>Untuk Ketua Komite, Pengawas, Perwakilan Orang Tua, atau Narasumber non-akun.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksRp64TutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksRp64SimpanTamu(event, '${rpEsc(meetingId)}')">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="rp64-tm-nama">Nama Lengkap Peserta Tamu *</label>
                            <input type="text" id="rp64-tm-nama" class="form-control" required autofocus placeholder="Contoh: H. Ahmad (Ketua Komite)">
                        </div>
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="rp64-tm-jab">Jabatan / Unsur *</label>
                                <input type="text" id="rp64-tm-jab" class="form-control" required placeholder="Komite / Pengawas / Wali Murid">
                            </div>
                            <div class="form-group">
                                <label for="rp64-tm-inst">Instansi / Keterangan</label>
                                <input type="text" id="rp64-tm-inst" class="form-control" placeholder="Korwil / Desa / Orang Tua">
                            </div>
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="rp64-tm-jam">Jam Hadir</label>
                            <input type="time" id="rp64-tm-jam" class="form-control" value="${rpNowTimeStr(0)}">
                        </div>
                    </div>
                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksRp64TutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Tambahkan ke Daftar Hadir</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksRp64SimpanTamu(event, meetingId) {
    event.preventDefault();
    const act = rp64GetActorCtx();
    if (!act) return;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;
    if (!Array.isArray(mt.guestAttendance)) mt.guestAttendance = [];

    mt.guestAttendance.push({
        id: 'tm_' + Date.now(),
        nama: (document.getElementById('rp64-tm-nama')?.value || '').trim(),
        jabatan: (document.getElementById('rp64-tm-jab')?.value || '').trim(),
        instansi: (document.getElementById('rp64-tm-inst')?.value || '').trim(),
        waktu: document.getElementById('rp64-tm-jam')?.value || rpNowTimeStr(0),
        createdAt: new Date().toISOString()
    });
    mt.updatedAt = new Date().toISOString();
    ksRapatSaveSchoolStore(act.schoolId, store);
    ksRp64TutupModal();
    if (typeof showToast === 'function') showToast('🤝 Peserta tamu ditambahkan ke daftar hadir.', 'success');
    rp64Refresh();
}

function ksRp64HapusTamu(meetingId, tamuId) {
    const act = rp64GetActorCtx();
    if (!act) return;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;
    mt.guestAttendance = (mt.guestAttendance || []).filter(t => t.id !== tamuId);
    ksRapatSaveSchoolStore(act.schoolId, store);
    rp64Refresh();
}

// Notulen & File Lampiran
function ksRp64ToggleEditNotulen(flag) {
    window._ksRp64State.editNotulen = Boolean(flag);
    rp64Refresh();
}

function ksRp64SimpanNotulen(event, meetingId) {
    event.preventDefault();
    const act = rp64GetActorCtx();
    if (!act) return;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;

    const prev = mt.notulen || {};
    mt.notulen = {
        pembukaan:      (document.getElementById('rp64-nt-buka')?.value || '').trim(),
        pembahasan:     (document.getElementById('rp64-nt-bahas')?.value || '').trim(),
        masukan:        (document.getElementById('rp64-nt-masuk')?.value || '').trim(),
        kendala:        (document.getElementById('rp64-nt-kendala')?.value || '').trim(),
        catatanPenutup: '',
        files:          Array.isArray(prev.files) ? prev.files : [],
        locked:         true,
        updatedBy:      act.actorName,
        updatedAt:      new Date().toISOString()
    };
    if (!mt.notulisNama && act.actorRole !== 'Kepala Sekolah') {
        mt.notulisNama = act.actorName;
    }
    mt.updatedAt = new Date().toISOString();
    ksRapatSaveSchoolStore(act.schoolId, store);
    window._ksRp64State.editNotulen = false;

    if (typeof showToast === 'function') showToast('🔒 Notulen rapat berhasil disimpan dan dikunci.', 'success');
    rp64Refresh();
}

function ksRp64PickNotulenFile(file) {
    if (!file || typeof EduFileVault === 'undefined') return;
    const check = EduFileVault.validateFile(file, ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'docx', 'xlsx', 'xls']);
    if (!check.ok) {
        if (typeof showToast === 'function') showToast(check.message, 'error');
        return;
    }
    window._ksRp64State.pendingNotulenFile = file;
    const lbl = document.getElementById('rp64-up-lbl');
    if (lbl) lbl.innerHTML = `<strong>✓ Siap diunggah:</strong> ${rpEsc(file.name)} (${EduFileVault.formatSize(file.size)})`;
}

function ksRp64BukaModalUploadFile(meetingId) {
    window._ksRp64State.pendingNotulenFile = null;
    const root = rp64GetModalRoot();
    if (!root) return;
    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksRp64TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 520px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">DOKUMENTASI & MATERI RAPAT</span>
                        <h3>⬆️ Unggah Foto / Berkas Rapat</h3>
                        <p>Mendukung JPG, PNG, WEBP, PDF, Word (.docx), dan Excel (.xlsx/.xls) — maks 25 MB.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksRp64TutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksRp64SubmitUploadFile(event, '${rpEsc(meetingId)}')">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="rp64-up-judul">Judul Foto / Berkas *</label>
                            <input type="text" id="rp64-up-judul" class="form-control" required autofocus placeholder="Contoh: Foto Rapat HBG / Slide Paparan Kurikulum">
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <div class="ks-kur-dropzone" onclick="document.getElementById('rp64-up-in').click()">
                                <input type="file" id="rp64-up-in" accept=".jpg,.jpeg,.png,.webp,.pdf,.docx,.xlsx,.xls" style="display:none;"
                                    onchange="ksRp64PickNotulenFile(this.files[0])">
                                <div class="ks-kur-dz-ico">📷 📕 📘 📗</div>
                                <div id="rp64-up-lbl" class="ks-kur-dz-text"><strong>Klik untuk memilih foto atau berkas</strong></div>
                            </div>
                        </div>
                    </div>
                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksRp64TutupModal()">Batal</button>
                        <button type="submit" id="btn-rp64-up" class="btn btn-primary">⬆️ Simpan Lampiran</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

async function ksRp64SubmitUploadFile(event, meetingId) {
    event.preventDefault();
    const act = rp64GetActorCtx();
    const file = window._ksRp64State.pendingNotulenFile;
    if (!act || !file) {
        if (typeof showToast === 'function') showToast('Pilih file terlebih dahulu.', 'warning');
        return;
    }

    const btn = document.getElementById('btn-rp64-up');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Mengunggah...'; }

    try {
        const fileMeta = await EduFileVault.saveFile(file, {
            schoolId: act.schoolId,
            category: 'rapat_notulen'
        });
        const store = ksRapatGetSchoolStore(act.schoolId);
        const mt = (store.meetings || []).find(m => m.id === meetingId);
        if (!mt) return;
        if (!mt.notulen) mt.notulen = { files: [] };
        if (!Array.isArray(mt.notulen.files)) mt.notulen.files = [];

        mt.notulen.files.unshift({
            id: 'rpf_' + Date.now(),
            judul: (document.getElementById('rp64-up-judul')?.value || file.name).trim(),
            file: fileMeta,
            uploadedBy: act.actorName,
            uploadedAt: new Date().toISOString()
        });
        ksRapatSaveSchoolStore(act.schoolId, store);
        ksRp64TutupModal();
        if (typeof showToast === 'function') showToast('✅ Lampiran rapat berhasil diunggah.', 'success');
        rp64Refresh();
    } catch (err) {
        console.error('[Tahap 64 - Upload File Rapat]', err);
        if (typeof showToast === 'function') showToast('Gagal mengunggah lampiran.', 'error');
        if (btn) { btn.disabled = false; btn.textContent = '⬆️ Simpan Lampiran'; }
    }
}

function ksRp64HapusFileNotulen(meetingId, fId) {
    if (!confirm('Hapus lampiran ini dari notulen rapat?')) return;
    const act = rp64GetActorCtx();
    if (!act) return;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt?.notulen?.files) return;
    const target = mt.notulen.files.find(x => x.id === fId);
    mt.notulen.files = mt.notulen.files.filter(x => x.id !== fId);
    ksRapatSaveSchoolStore(act.schoolId, store);
    if (target?.file?.fileId && typeof EduFileVault !== 'undefined') EduFileVault.deleteFile(target.file.fileId).catch(() => {});
    rp64Refresh();
}

// Hasil Keputusan Rapat
function ksRp64BukaModalKeputusan(meetingId, editDecId = '') {
    const act = rp64GetActorCtx();
    if (!act) return;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;
    const cur = editDecId ? (mt.decisions || []).find(d => d.id === editDecId) : null;

    const root = rp64GetModalRoot();
    if (!root) return;
    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksRp64TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 540px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">HASIL KEPUTUSAN RAPAT</span>
                        <h3>${cur ? '✏️ Edit Poin Keputusan' : '⚖️ Tambah Poin Hasil Keputusan'}</h3>
                        <p>${rpEsc(mt.judul)}</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksRp64TutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksRp64SimpanKeputusan(event, '${rpEsc(meetingId)}', '${rpEsc(editDecId)}')">
                    <div class="adm-modal-scroll">
                        <div class="form-group">
                            <label for="rp64-dec-isi">Bunyi Keputusan / Kesepakatan Rapat *</label>
                            <textarea id="rp64-dec-isi" class="form-control" rows="3" required autofocus
                                placeholder="Contoh: Disepakati seluruh wali kelas mengumpulkan kisi-kisi SAS paling lambat hari Jumat pukul 12.00 WITA.">${rpEsc(cur?.isi || '')}</textarea>
                        </div>
                        <div class="ks-pf-grid-2">
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="rp64-dec-bid">Bidang Terkait (Opsional)</label>
                                <input type="text" id="rp64-dec-bid" class="form-control" placeholder="Kurikulum / Kesiswaan / Sarpras / HBG" value="${rpEsc(cur?.bidang || '')}">
                            </div>
                            <div class="form-group" style="margin-bottom:0;">
                                <label for="rp64-dec-st">Status Kesepakatan *</label>
                                <select id="rp64-dec-st" class="form-control" required>
                                    <option value="disepakati" ${(cur?.status || 'disepakati') === 'disepakati' ? 'selected' : ''}>✅ Disepakati Resmi</option>
                                    <option value="ditunda" ${cur?.status === 'ditunda' ? 'selected' : ''}>⏳ Ditunda / Dibahas Ulang</option>
                                </select>
                            </div>
                        </div>
                    </div>
                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksRp64TutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan Keputusan</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksRp64SimpanKeputusan(event, meetingId, editDecId) {
    event.preventDefault();
    const act = rp64GetActorCtx();
    if (!act) return;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;
    if (!Array.isArray(mt.decisions)) mt.decisions = [];

    const idx = editDecId ? mt.decisions.findIndex(d => d.id === editDecId) : -1;
    const existing = idx !== -1 ? mt.decisions[idx] : null;
    const payload = {
        id:        existing?.id || ('dec_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
        isi:       (document.getElementById('rp64-dec-isi')?.value || '').trim(),
        bidang:    (document.getElementById('rp64-dec-bid')?.value || '').trim(),
        status:    document.getElementById('rp64-dec-st')?.value || 'disepakati',
        locked:    true,
        createdBy: existing?.createdBy || act.actorName,
        updatedAt: new Date().toISOString()
    };

    if (idx !== -1) mt.decisions[idx] = payload;
    else mt.decisions.push(payload);

    mt.updatedAt = new Date().toISOString();
    ksRapatSaveSchoolStore(act.schoolId, store);
    ksRp64TutupModal();
    if (typeof showToast === 'function') showToast('⚖️ Poin hasil keputusan rapat disimpan.', 'success');
    rp64Refresh();
}

function ksRp64HapusKeputusan(meetingId, decId) {
    if (!confirm('Hapus poin hasil keputusan ini?')) return;
    const act = rp64GetActorCtx();
    if (!act) return;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;
    mt.decisions = (mt.decisions || []).filter(d => d.id !== decId);
    ksRapatSaveSchoolStore(act.schoolId, store);
    rp64Refresh();
}

// =========================================================
// 8. MODAL & AKSI TINDAK LANJUT RAPAT (RTL)
// =========================================================
function ksRp64BukaModalFollowUp(meetingId, editRtlId = '', preDecisionId = '') {
    const act = rp64GetActorCtx();
    if (!act) return;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const meetings = store.meetings || [];
    const mt = meetings.find(m => m.id === meetingId) || meetings[0];
    if (!mt) return;

    const staffList = ksRapatGetStaffOptions({ school: act.school, classes: act.classes });
    const cur = editRtlId ? (mt.followUps || []).find(f => f.id === editRtlId) : null;
    const preDec = (!cur && preDecisionId) ? (mt.decisions || []).find(d => d.id === preDecisionId) : null;

    const root = rp64GetModalRoot();
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksRp64TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 560px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">TINDAK LANJUT HASIL RAPAT</span>
                        <h3>${cur ? '✏️ Edit Tindak Lanjut Rapat' : '🚀 Tambah Tindak Lanjut Rapat'}</h3>
                        <p>Rapat: <strong>${rpEsc(mt.judul)}</strong></p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksRp64TutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksRp64SimpanFollowUp(event, '${rpEsc(mt.id)}', '${rpEsc(editRtlId)}', '${rpEsc(preDec?.id || cur?.decisionId || '')}', '${rpEsc((preDec?.isi || cur?.decisionText || '').replace(/'/g, "\\'"))}')">
                    <div class="adm-modal-scroll">
                        ${!editRtlId && meetings.length > 1 ? `
                            <div class="form-group">
                                <label for="rp64-fu-mt">Pilih Rapat Sumber *</label>
                                <select id="rp64-fu-mt" class="form-control">
                                    ${meetings.map(m => `<option value="${rpEsc(m.id)}" ${m.id === mt.id ? 'selected' : ''}>${rpEsc(m.judul)} (${rpEsc(rpFormatTanggal(m.tanggal))})</option>`).join('')}
                                </select>
                            </div>
                        ` : ''}

                        <div class="form-group">
                            <label for="rp64-fu-aksi">Langkah / Aksi Tindak Lanjut *</label>
                            <textarea id="rp64-fu-aksi" class="form-control" rows="3" required autofocus
                                placeholder="Contoh: Menyiapkan jadwal piket kebun kelas IV–VI dan mengumpulkan daftar hadir HBG...">${rpEsc(cur?.aksi || preDec?.isi || '')}</textarea>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="rp64-fu-pic">Penanggung Jawab (PIC) *</label>
                                <select id="rp64-fu-pic" class="form-control" required>
                                    <option value="__kepsek__" ${(cur?.picId || '__kepsek__') === '__kepsek__' ? 'selected' : ''}>Kepala Sekolah (Langsung)</option>
                                    ${staffList.map(g => `<option value="${rpEsc(g.id)}" data-nama="${rpEsc(g.nama)}" data-tugas="${rpEsc(g.tugas || '')}" ${cur?.picId === g.id ? 'selected' : ''}>${rpEsc(g.nama)} (${rpEsc(g.tugas)})</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="rp64-fu-tgl">Tenggat Waktu *</label>
                                <input type="date" id="rp64-fu-tgl" class="form-control" value="${rpEsc(cur?.tenggat || rp64AddDays(7))}" required>
                            </div>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label for="rp64-fu-st">Status Pelaksanaan</label>
                            <select id="rp64-fu-st" class="form-control">
                                ${Object.values(KS_RP64_RTL_STATUS).map(s => `<option value="${s.code}" ${(cur?.status || 'belum') === s.code ? 'selected' : ''}>${s.ico} ${s.label}</option>`).join('')}
                            </select>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksRp64TutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan Tindak Lanjut</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksRp64SimpanFollowUp(event, defaultMeetingId, editRtlId, decId, decText) {
    event.preventDefault();
    const act = rp64GetActorCtx();
    if (!act) return;

    const chosenMtId = document.getElementById('rp64-fu-mt')?.value || defaultMeetingId;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === chosenMtId);
    if (!mt) return;
    if (!Array.isArray(mt.followUps)) mt.followUps = [];

    const picSel = document.getElementById('rp64-fu-pic');
    const picId = picSel?.value || '__kepsek__';
    const opt = picSel?.options[picSel.selectedIndex];
    const picName = picId === '__kepsek__' ? rp64GetKepsekName(act.schoolId, act.actorName) : (opt?.dataset?.nama || 'Guru');
    const picTugas = picId === '__kepsek__' ? 'Kepala Sekolah' : (opt?.dataset?.tugas || 'Guru');

    const idx = editRtlId ? mt.followUps.findIndex(f => f.id === editRtlId) : -1;
    const existing = idx !== -1 ? mt.followUps[idx] : null;
    const statusVal = document.getElementById('rp64-fu-st')?.value || 'belum';
    const nowIso = new Date().toISOString();

    const payload = {
        id:           existing?.id || ('rfu_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
        decisionId:   decId || existing?.decisionId || '',
        decisionText: decText || existing?.decisionText || '',
        aksi:         (document.getElementById('rp64-fu-aksi')?.value || '').trim(),
        picId,
        picName,
        picTugas,
        tenggat:      document.getElementById('rp64-fu-tgl')?.value || rp64AddDays(7),
        status:       statusVal,
        catatanGuru:  existing?.catatanGuru || '',
        doneAt:       statusVal === 'selesai' ? (existing?.doneAt || nowIso) : '',
        updatedAt:    nowIso
    };

    if (idx !== -1) mt.followUps[idx] = payload;
    else mt.followUps.unshift(payload);

    mt.updatedAt = nowIso;
    ksRapatSaveSchoolStore(act.schoolId, store);
    ksRp64TutupModal();
    if (typeof showToast === 'function') showToast(`🚀 Tindak lanjut rapat disimpan & ditugaskan ke ${picName}.`, 'success');
    rp64Refresh();
}

function ksRp64SetStatusFollowUp(meetingId, fuId, newStatus) {
    const act = rp64GetActorCtx();
    if (!act) return;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;
    const fu = (mt.followUps || []).find(x => x.id === fuId);
    if (!fu) return;

    const nowIso = new Date().toISOString();
    fu.status = newStatus;
    fu.doneAt = newStatus === 'selesai' ? (fu.doneAt || nowIso) : '';
    fu.updatedAt = nowIso;
    ksRapatSaveSchoolStore(act.schoolId, store);
    rp64Refresh();
}

function ksRp64HapusFollowUp(meetingId, fuId) {
    if (!confirm('Hapus butir tindak lanjut rapat ini?')) return;
    const act = rp64GetActorCtx();
    if (!act) return;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;
    mt.followUps = (mt.followUps || []).filter(x => x.id !== fuId);
    ksRapatSaveSchoolStore(act.schoolId, store);
    rp64Refresh();
}

function ksRp64SetFilter(key, val) {
    window._ksRp64State[key] = val;
    rp64Refresh();
    if (key === 'rtlSearch') {
        const inp = document.querySelector('.ks-rp64-rtlsearch');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

// =========================================================
// 9. GENERATOR CETAK PAKET BERITA ACARA RAPAT LENGKAP (HEMAT TINTA)
// =========================================================
function ksRp64CetakPaketRapat(meetingId) {
    const act = rp64GetActorCtx();
    if (!act) return;
    const store = ksRapatGetSchoolStore(act.schoolId);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;

    const staffList = ksRapatGetStaffOptions({ school: act.school, classes: act.classes });
    const attMap = mt.attendance || {};
    const guests = Array.isArray(mt.guestAttendance) ? mt.guestAttendance : [];
    const attStats = ksRapatCountAttended(mt);
    const notulen = mt.notulen || {};
    const decisions = Array.isArray(mt.decisions) ? mt.decisions : [];
    const followUps = Array.isArray(mt.followUps) ? mt.followUps : [];
    const kepsekName = rp64GetKepsekName(act.schoolId, mt.pimpinan || 'Kepala Sekolah');

    // Gabungkan seluruh baris peserta untuk tabel cetak Daftar Hadir + Kolom Paraf
    const attRows = [
        ...staffList.map(g => {
            const rec = attMap[g.id];
            const stMeta = rec?.status ? (KS_RP64_ATT_STATUS[rec.status] || null) : null;
            return {
                nama: g.nama,
                jabatan: g.tugas || 'GTK',
                status: stMeta ? stMeta.label : 'Belum Tercatat',
                waktu: rec?.waktu || '-',
                catatan: rec?.catatan || ''
            };
        }),
        ...guests.map(tm => ({
            nama: tm.nama,
            jabatan: `${tm.jabatan || 'Tamu'}${tm.instansi ? ' (' + tm.instansi + ')' : ''}`,
            status: 'Hadir (Tamu)',
            waktu: tm.waktu || '-',
            catatan: ''
        }))
    ];

    let stage = document.getElementById('rp64-global-print-stage');
    if (!stage) {
        stage = document.createElement('div');
        stage.id = 'rp64-global-print-stage';
        stage.className = 'rp64-global-print-stage';
        document.body.appendChild(stage);
    }

    stage.innerHTML = `
        <div class="ks-rp64-print-doc">
            <div class="ks-rp64-print-kop">
                <h1>BERITA ACARA, NOTULEN & DAFTAR HADIR RAPAT</h1>
                <h2>${rpEsc(act.school.nama)} (NPSN: ${rpEsc(act.school.npsn)})</h2>
            </div>

            <table class="ks-sr61-disp-table" style="margin-bottom:14px;">
                <tbody>
                    <tr>
                        <td style="width:20%;"><strong>Nama Rapat</strong></td>
                        <td style="width:35%;"><strong>${mt.isDadakan ? '[DADAKAN] ' : ''}${rpEsc(mt.judul)}</strong></td>
                        <td style="width:18%;"><strong>Hari / Tanggal</strong></td>
                        <td style="width:27%;">${rpEsc(rpFormatTanggal(mt.tanggal))}</td>
                    </tr>
                    <tr>
                        <td><strong>Kategori</strong></td>
                        <td>${rpEsc(mt.kategori)}</td>
                        <td><strong>Pukul / Tempat</strong></td>
                        <td>${rpEsc(mt.jamMulai)}${mt.jamSelesai ? ' – ' + rpEsc(mt.jamSelesai) : ''} • ${rpEsc(mt.lokasi || '-')}</td>
                    </tr>
                    <tr>
                        <td><strong>Pimpinan Rapat</strong></td>
                        <td>${rpEsc(mt.pimpinan || kepsekName)}</td>
                        <td><strong>Notulis / Hadir</strong></td>
                        <td>${rpEsc(mt.notulisNama || '-')} (${attStats.total} Hadir)</td>
                    </tr>
                    ${mt.agendaBahasan ? `
                        <tr>
                            <td><strong>Pokok Bahasan</strong></td>
                            <td colspan="3">${rpEsc(mt.agendaBahasan)}</td>
                        </tr>
                    ` : ''}
                </tbody>
            </table>

            <div class="ks-rp64-psec">
                <h4>I. Notulen & Ringkasan Pembahasan</h4>
                ${(notulen.pembukaan || notulen.pembahasan || notulen.masukan || notulen.kendala) ? `
                    <div class="ks-rp64-pbox">
                        ${notulen.pembukaan ? `<p><strong>1. Pembukaan & Arahan Pimpinan:</strong><br>${rpEsc(notulen.pembukaan).replace(/\n/g, '<br>')}</p>` : ''}
                        ${notulen.pembahasan ? `<p><strong>2. Pembahasan Utama:</strong><br>${rpEsc(notulen.pembahasan).replace(/\n/g, '<br>')}</p>` : ''}
                        ${notulen.masukan ? `<p><strong>3. Usulan & Masukan Peserta:</strong><br>${rpEsc(notulen.masukan).replace(/\n/g, '<br>')}</p>` : ''}
                        ${(notulen.kendala || notulen.catatanPenutup) ? `<p style="margin-bottom:0;"><strong>4. Kendala & Penutup:</strong><br>${rpEsc(notulen.kendala || notulen.catatanPenutup).replace(/\n/g, '<br>')}</p>` : ''}
                    </div>
                ` : `<p style="font-size:9pt; color:#64748b;">(Belum ada catatan notulen tertulis)</p>`}
            </div>

            <div class="ks-rp64-psec">
                <h4>II. Hasil Keputusan Rapat (${decisions.length} Poin)</h4>
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:28px;" class="col-center">No</th>
                            <th>Uraian Keputusan / Kesepakatan</th>
                            <th style="width:110px;">Bidang</th>
                            <th style="width:92px;" class="col-center">Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${decisions.length === 0 ? `<tr><td colspan="4" class="col-center">Belum ada poin keputusan tercatat.</td></tr>` : decisions.map((d, i) => `
                            <tr>
                                <td class="col-center">${i + 1}</td>
                                <td>${rpEsc(d.isi)}</td>
                                <td>${rpEsc(d.bidang || '-')}</td>
                                <td class="col-center"><strong>${d.status === 'ditunda' ? 'Ditunda' : 'Disepakati'}</strong></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>

            <div class="ks-rp64-psec">
                <h4>III. Rencana Tindak Lanjut Rapat (${followUps.length} Tugas)</h4>
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:28px;" class="col-center">No</th>
                            <th>Langkah Tindak Lanjut</th>
                            <th style="width:130px;">Penanggung Jawab</th>
                            <th style="width:92px;" class="col-center">Tenggat</th>
                            <th style="width:88px;" class="col-center">Status</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${followUps.length === 0 ? `<tr><td colspan="5" class="col-center">Belum ada tindak lanjut tercatat.</td></tr>` : followUps.map((f, i) => `
                            <tr>
                                <td class="col-center">${i + 1}</td>
                                <td>${rpEsc(f.aksi)}${f.catatanGuru ? `<br><small>Laporan: ${rpEsc(f.catatanGuru)}</small>` : ''}</td>
                                <td>${rpEsc(f.picName || '-')}</td>
                                <td class="col-center">${rpEsc(rpFormatTanggal(f.tenggat))}</td>
                                <td class="col-center"><strong>${rpEsc((KS_RP64_RTL_STATUS[f.status] || KS_RP64_RTL_STATUS.belum).label)}</strong></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>

            <div class="ks-rp64-psec">
                <h4>IV. Daftar Hadir Peserta Rapat (${attStats.total} Hadir)</h4>
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:28px;" class="col-center">No</th>
                            <th>Nama Peserta</th>
                            <th style="width:140px;">Jabatan / Tugas</th>
                            <th style="width:95px;" class="col-center">Kehadiran</th>
                            <th style="width:68px;" class="col-center">Jam</th>
                            <th style="width:88px;" class="col-center">Paraf</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${attRows.length === 0 ? `<tr><td colspan="6" class="col-center">Belum ada peserta tercatat.</td></tr>` : attRows.map((r, i) => `
                            <tr>
                                <td class="col-center">${i + 1}</td>
                                <td><strong>${rpEsc(r.nama)}</strong>${r.catatan ? ` <small>(${rpEsc(r.catatan)})</small>` : ''}</td>
                                <td><small>${rpEsc(r.jabatan)}</small></td>
                                <td class="col-center">${rpEsc(r.status)}</td>
                                <td class="col-center">${rpEsc(r.waktu)}</td>
                                <td class="col-center" style="height:24px;"></td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>

            <div class="ks-sup47-print-dual-sign" style="display:flex; margin-top:26px;">
                <div>
                    <p>Notulis / Sekretaris Rapat,</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${rpEsc(mt.notulisNama || '( .................................... )')}</strong>
                </div>
                <div>
                    <p>Mengetahui & Mengesahkan,<br>Kepala ${rpEsc(act.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${rpEsc(kepsekName)}</strong>
                </div>
            </div>
        </div>
    `;

    document.body.classList.add('rp64-print-packet');
    const cleanup = () => {
        document.body.classList.remove('rp64-print-packet');
        window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1200);
}
window.ksRp64CetakPaketRapat = ksRp64CetakPaketRapat;

// =========================================================
// 10. DAFTARKAN SUB-TAB 3 & SUB-TAB 4 KE RAPAT & AGENDA SEKOLAH
// =========================================================
window.KEPSEK_RAPAT_TAB_RENDERERS = window.KEPSEK_RAPAT_TAB_RENDERERS || {};
window.KEPSEK_RAPAT_TAB_RENDERERS.ruang = function (sess, ctx, store) {
    return ksRp64BuildTabRuangHTML(sess, ctx, store, null);
};
window.KEPSEK_RAPAT_TAB_RENDERERS.tindaklanjut = function (sess, ctx, store) {
    return ksRp64BuildTabTindakLanjutHTML(sess, ctx, store, null);
};