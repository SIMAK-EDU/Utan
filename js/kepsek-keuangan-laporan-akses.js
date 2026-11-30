/* =========================================================
   TAHAP 60: LAPORAN PENGGUNAAN DANA, REKAPITULASI MULTI-DIMENSI,
   PORTAL KHUSUS BENDAHARA BER-PIN (#/bendahara-keuangan/:token),
   HALAMAN TRANSPARANSI KOMITE (#/transparansi-dana/:token)
   & PITA PINTAS DASHBOARD GURU KHUSUS BENDAHARA/TIM BOS
   ========================================================= */

window._ksKeu60State = {
    rekapView: 'sumber',    // 'sumber' | 'triwulan' | 'komponen'
    editNarasi: false,
    // State Portal Eksternal Bendahara / Tim BOS
    extActiveTab: 'rkas',   // 'rkas' | 'realisasi' | 'laporan'
    extActiveToken: '',
    extActiveKind: ''       // 'bendahara' | 'transparansi'
};

// =========================================================
// 1. HELPER RESOLUSI TOKEN SEKOLAH & SESI PIN (sessionStorage)
// =========================================================
function keu60GetHashPath() {
    return window.location.hash.replace(/^#/, '').split('?')[0] || '/';
}

function keu60SessionKey(kind, schoolId) {
    return `edusmart_keu60_auth_${kind}_${schoolId}`;
}

function keu60GetAuthSession(kind, schoolId) {
    try {
        const raw = sessionStorage.getItem(keu60SessionKey(kind, schoolId));
        return raw ? JSON.parse(raw) : null;
    } catch (e) {
        return null;
    }
}

function keu60SetAuthSession(kind, schoolId, authObj) {
    try {
        if (!authObj) sessionStorage.removeItem(keu60SessionKey(kind, schoolId));
        else sessionStorage.setItem(keu60SessionKey(kind, schoolId), JSON.stringify(authObj));
    } catch (e) {}
}

function ksKeu60ResolveSchoolByToken(rawToken, kind = 'bendahara') {
    if (typeof initTenantAndMapelCore === 'function') initTenantAndMapelCore();
    const clean = decodeURIComponent(String(rawToken || '').trim()).replace(/\/+$/, '');
    if (!clean) return null;

    const schools = typeof getDaftarSekolahTerdaftar === 'function' ? getDaftarSekolahTerdaftar() : [];
    const school = schools.find(s =>
        typeof ksKeuBuildPortalToken === 'function' &&
        ksKeuBuildPortalToken(s.id, kind).toLowerCase() === clean.toLowerCase()
    );
    if (!school) return null;

    const classes = typeof getDaftarKelasTerdaftar === 'function' ? getDaftarKelasTerdaftar(school.id) : [];
    return {
        token: ksKeuBuildPortalToken(school.id, kind),
        school,
        classes
    };
}

function keu60GetSyncedKepsekName(schoolId, sessFallback = null) {
    try {
        if (typeof ksProfilGetData === 'function') {
            const pf = ksProfilGetData(schoolId);
            if (pf?.identitas?.kepalaSekolah) return pf.identitas.kepalaSekolah;
        }
        const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
        const ks = users.find(u => u.schoolId === schoolId && u.role === 'kepsek' && u.status !== 'nonaktif');
        if (ks?.nama) return ks.nama;
    } catch (e) {}
    return sessFallback?.nama || 'Kepala Sekolah';
}

// =========================================================
// 2. SUB-TAB 4: LAPORAN PENGGUNAAN DANA & REKAPITULASI ANGGARAN
// =========================================================
function ksKeu60BuildTabLaporanHTML(sess, ctx, pack, actorOverride = null) {
    if (window._ksKeu59State) {
        window._ksKeu59State.actorCtx = actorOverride || null;
    }

    const role = actorOverride?.role || 'Kepala Sekolah';
    const isKepsek = role === 'Kepala Sekolah';
    const canWrite = role === 'Kepala Sekolah' || role === 'Bendahara';
    const canUpload = role === 'Kepala Sekolah' || role === 'Bendahara' || role === 'Tim BOS';

    const st = window._ksKeu60State;
    const yr = pack.yr;
    const t = pack.totals;
    const notes = yr.reportNotes || {};
    const reportDocs = (pack.documents || []).filter(d => d.kategori === 'laporan' || d.kategori === 'rekap');

    // Hitung detail terverifikasi vs menunggu per kelompok untuk tabel rekapitulasi
    const calcRealSplit = (filterFn) => {
        const list = (pack.realizations || []).filter(filterFn);
        const ver = list.filter(x => x.status === 'terverifikasi' || x.locked).reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
        const pend = list.filter(x => x.status === 'menunggu' && !x.locked).reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
        return { ver, pend, total: ver + pend };
    };

    const rekapSumber = pack.bySumber.map(s => {
        const sp = calcRealSplit(tr => tr.sumberDana === s.code);
        return { label: s.label, sub: s.short, pagu: s.pagu, ver: sp.ver, pend: sp.pend, total: sp.total, sisa: s.pagu - sp.total, pct: s.pct, over: s.overBudget };
    });

    const rekapTriwulan = pack.byTriwulan.map(tw => {
        const sp = calcRealSplit(tr => tr.triwulan === tw.code);
        return { label: tw.label, sub: tw.tahap, pagu: tw.pagu, ver: sp.ver, pend: sp.pend, total: sp.total, sisa: tw.pagu - sp.total, pct: tw.pct, over: tw.pagu > 0 && sp.total > tw.pagu };
    });

    const rekapKomponen = pack.byKomponen.map(k => {
        const sp = calcRealSplit(tr => tr.komponen === k.code);
        return { label: k.label, sub: k.short, pagu: k.pagu, ver: sp.ver, pend: sp.pend, total: sp.total, sisa: k.pagu - sp.total, pct: k.pct, over: k.overBudget };
    });

    const activeRows = st.rekapView === 'triwulan'
        ? rekapTriwulan
        : (st.rekapView === 'komponen' ? rekapKomponen : rekapSumber);
    const activeHeading = st.rekapView === 'triwulan'
        ? 'Rekapitulasi per Triwulan & Tahap BOSP'
        : (st.rekapView === 'komponen' ? 'Rekapitulasi per 10 Komponen BOSP / 8 SNP' : 'Rekapitulasi per Sumber Dana');

    const kepsekNama = keu60GetSyncedKepsekName(ctx.school.id, sess);
    const bendaharaNama = pack.store.access?.bendaharaNama || '( .................................... )';
    const bendaharaNip = pack.store.access?.bendaharaNip || '';

    // A. TABEL REKAPITULASI ANGGARAN MULTI-DIMENSI
    const rekapCardHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📊 1. Rekapitulasi Anggaran Multi-Dimensi — TA ${keuEsc(pack.activeYear)}</h3>
                        <span class="ks-pf-lock-badge is-locked">🔄 Dihitung Otomatis dari RKAS & BKU</span>
                    </div>
                    <p>Bandingkan Pagu, Realisasi Terverifikasi, Menunggu Paraf, Sisa Saldo, dan % Serapan dari 3 sudut pandang.</p>
                </div>
                <button type="button" class="ks-btn-primary" onclick="window.print()">
                    🖨️ Cetak Laporan & Rekapitulasi
                </button>
            </div>

            <div class="ks-pd42-subpills" style="margin-bottom:13px;">
                <button type="button" class="ks-pd42-pill ${st.rekapView === 'sumber' ? 'active' : ''}"
                    onclick="ksKeu60SwitchRekapView('sumber')">
                    💰 Per Sumber Dana
                </button>
                <button type="button" class="ks-pd42-pill ${st.rekapView === 'triwulan' ? 'active' : ''}"
                    onclick="ksKeu60SwitchRekapView('triwulan')">
                    📆 Per Triwulan / Tahap BOSP
                </button>
                <button type="button" class="ks-pd42-pill ${st.rekapView === 'komponen' ? 'active' : ''}"
                    onclick="ksKeu60SwitchRekapView('komponen')">
                    🏛️ Per 10 Komponen BOSP / 8 SNP
                </button>
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:34px;" class="col-center">No</th>
                            <th>${keuEsc(activeHeading)}</th>
                            <th style="width:128px;" class="col-right">Pagu (Rp)</th>
                            <th style="width:128px;" class="col-right">Terverifikasi</th>
                            <th style="width:118px;" class="col-right">Menunggu</th>
                            <th style="width:128px;" class="col-right">Sisa Saldo</th>
                            <th style="width:125px;">Serapan</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${activeRows.map((row, idx) => `
                            <tr>
                                <td class="col-center">${idx + 1}</td>
                                <td>
                                    <strong>${keuEsc(row.label)}</strong>
                                    ${row.over ? ` <span class="ks-sp55-alert-chip">⚠️ Over</span>` : ''}
                                </td>
                                <td style="text-align:right;">${keuRupiah(row.pagu)}</td>
                                <td style="text-align:right; color:#059669;"><strong>${keuRupiah(row.ver)}</strong></td>
                                <td style="text-align:right; color:#b45309;">${row.pend > 0 ? keuRupiah(row.pend) : '—'}</td>
                                <td style="text-align:right; ${row.sisa < 0 ? 'color:#dc2626; font-weight:800;' : ''}">${keuRupiah(row.sisa)}</td>
                                <td>
                                    <div class="ks-att-pct-wrap">
                                        <strong style="${row.over ? 'color:#dc2626;' : ''}">${row.pct}%</strong>
                                        <div class="ks-att-pct-track">
                                            <div class="ks-att-pct-fill" style="width:${Math.min(100, row.pct)}%; background:${row.over ? '#dc2626' : '#059669'};"></div>
                                        </div>
                                    </div>
                                </td>
                            </tr>
                        `).join('')}
                        <tr class="ks-keu60-total-row">
                            <td colspan="2"><strong>TOTAL KESELURUHAN TA ${keuEsc(pack.activeYear)}</strong></td>
                            <td style="text-align:right;"><strong>${keuRupiah(t.paguAcuan)}</strong></td>
                            <td style="text-align:right; color:#059669;"><strong>${keuRupiah(t.realisasiVerified)}</strong></td>
                            <td style="text-align:right; color:#b45309;"><strong>${keuRupiah(t.realisasiPending)}</strong></td>
                            <td style="text-align:right; ${t.sisaSaldo < 0 ? 'color:#dc2626;' : ''}"><strong>${keuRupiah(t.sisaSaldo)}</strong></td>
                            <td><strong>${t.serapanPct}%</strong></td>
                        </tr>
                    </tbody>
                </table>
            </div>
        </section>
    `;

    // B. NARASI LAPORAN PENGGUNAAN DANA (INPUT MANUAL)
    const narasiCardHTML = `
        <section class="ks-pf-card ${st.editNarasi ? 'is-editing-card' : ''} no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📝 2. Narasi Laporan Penggunaan Dana (TA ${keuEsc(pack.activeYear)})</h3>
                        ${notes.updatedAt && !st.editNarasi
                            ? `<span class="ks-pf-lock-badge is-locked">🔒 Tersimpan • ${keuEsc(keuFormatWaktu(notes.updatedAt))}</span>`
                            : (st.editNarasi
                                ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Edit Narasi</span>`
                                : `<span class="ks-pf-lock-badge is-empty">📝 Belum Dilengkapi</span>`)}
                    </div>
                    <p>Catatan naratif resmi yang otomatis dicantumkan pada lembar cetak <strong>Laporan Penggunaan Dana Sekolah</strong>.</p>
                </div>
                ${!st.editNarasi && canWrite ? `
                    <button type="button" class="ks-pf-edit-btn" onclick="ksKeu60ToggleEditNarasi(true)">
                        ✏️ ${notes.updatedAt ? 'Edit Narasi Laporan' : 'Tulis Narasi Laporan'}
                    </button>
                ` : ''}
            </div>

            ${st.editNarasi ? `
                <form onsubmit="ksKeu60SimpanNarasi(event)">
                    <div class="form-group">
                        <label for="keu60-nar-ringkas">Ringkasan Penggunaan & Capaian Dana Sekolah *</label>
                        <textarea id="keu60-nar-ringkas" class="form-control" rows="3" required
                            placeholder="Contoh: Dana BOS Reguler Tahap I telah direalisasikan sesuai RKAS untuk operasional pembelajaran, pemeliharaan ruang kelas, dan pengembangan koleksi buku perpustakaan.">${keuEsc(notes.ringkasanLaporan || '')}</textarea>
                    </div>
                    <div class="ks-pf-grid-2">
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="keu60-nar-kendala">Kendala Pembiayaan / Pergeseran (Opsional)</label>
                            <textarea id="keu60-nar-kendala" class="form-control" rows="2"
                                placeholder="Contoh: Penyesuaian harga ATK dan jadwal pencairan tahap II.">${keuEsc(notes.kendalaDana || '')}</textarea>
                        </div>
                        <div class="form-group" style="margin-bottom:0;">
                            <label for="keu60-nar-saran">Rekomendasi / Catatan Bendahara & Kepsek</label>
                            <textarea id="keu60-nar-saran" class="form-control" rows="2"
                                placeholder="Contoh: Seluruh nota SPJ telah dilengkapi dan siap pemeriksaan rutin.">${keuEsc(notes.saranBendahara || '')}</textarea>
                        </div>
                    </div>
                    <div class="ks-pf-form-actions" style="margin-top:14px;">
                        <button type="button" class="ks-btn-outline" onclick="ksKeu60ToggleEditNarasi(false)">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan Narasi Laporan</button>
                    </div>
                </form>
            ` : (notes.ringkasanLaporan || notes.kendalaDana || notes.saranBendahara ? `
                <div class="ks-pkg-eval-doc">
                    ${notes.ringkasanLaporan ? `<p><strong>Ringkasan Penggunaan Dana:</strong><br>${keuEsc(notes.ringkasanLaporan).replace(/\n/g, '<br>')}</p>` : ''}
                    ${notes.kendalaDana ? `<p><strong>Kendala & Penyesuaian:</strong><br>${keuEsc(notes.kendalaDana).replace(/\n/g, '<br>')}</p>` : ''}
                    ${notes.saranBendahara ? `<p style="margin-bottom:0;"><strong>Catatan Penutup / Evaluasi:</strong><br>${keuEsc(notes.saranBendahara).replace(/\n/g, '<br>')}</p>` : ''}
                </div>
            ` : `
                <div class="ks-pf-empty-box" style="padding:18px;">
                    Belum ada narasi laporan penggunaan dana. Klik <strong>✏️ Tulis Narasi Laporan</strong> agar dokumen cetak dilengkapi penjelasan eksekutif.
                </div>
            `)}
        </section>
    `;

    // C. BRANKAS BERKAS LAPORAN PENGGUNAAN DANA & REKAPITULASI (EXCEL, WORD, PDF)
    const docsCardHTML = typeof keu59BuildDocVaultSectionHTML === 'function'
        ? keu59BuildDocVaultSectionHTML(
            '📂 3. Berkas Laporan Penggunaan Dana & Rekapitulasi (Excel / Word / PDF)',
            'Unggah file SPTJM, Laporan Realisasi BOSP (K7/K7a), atau Rekapitulasi Anggaran berformat Excel (.xlsx/.xls), Word (.docx), maupun PDF (.pdf).',
            reportDocs,
            ['laporan', 'rekap'],
            canUpload,
            isKepsek
        )
        : '';

    // D. LEMBAR CETAK RESMI LAPORAN PENGGUNAAN DANA & REKAPITULASI ANGGARAN (HEMAT TINTA)
    const printHTML = `
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>LAPORAN PENGGUNAAN DANA & REKAPITULASI ANGGARAN SEKOLAH</h1>
            <h2>${keuEsc(ctx.school.nama)} (NPSN: ${keuEsc(ctx.school.npsn)})</h2>
            <p>
                Tahun Anggaran <strong>${keuEsc(pack.activeYear)}</strong> •
                Pagu: ${keuRupiah(t.paguAcuan)} • Realisasi: ${keuRupiah(t.realisasiTotal)} (${t.serapanPct}%) • Sisa Saldo: ${keuRupiah(t.sisaSaldo)} •
                Dicetak: ${keuEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}
            </p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            ${notes.ringkasanLaporan ? `
                <div style="margin-bottom:12px; padding:9px 11px; border:1px solid #94a3b8; border-radius:6px; font-size:9.3pt;">
                    <strong>Ringkasan Penggunaan Dana:</strong> ${keuEsc(notes.ringkasanLaporan)}
                    ${notes.kendalaDana ? `<br><strong>Kendala / Penyesuaian:</strong> ${keuEsc(notes.kendalaDana)}` : ''}
                    ${notes.saranBendahara ? `<br><strong>Catatan Penutup:</strong> ${keuEsc(notes.saranBendahara)}` : ''}
                </div>
            ` : ''}

            <h4 style="margin:0 0 6px;">I. Rekapitulasi per Sumber Dana (TA ${keuEsc(pack.activeYear)})</h4>
            <table class="data-table" style="margin-bottom:13px;">
                <thead>
                    <tr>
                        <th>Sumber Dana</th>
                        <th style="text-align:right;">Pagu (Rp)</th>
                        <th style="text-align:right;">Terverifikasi</th>
                        <th style="text-align:right;">Menunggu</th>
                        <th style="text-align:right;">Sisa Saldo</th>
                        <th class="col-center">Serapan</th>
                    </tr>
                </thead>
                <tbody>
                    ${rekapSumber.map(r => `
                        <tr>
                            <td><strong>${keuEsc(r.label)}</strong></td>
                            <td style="text-align:right;">${keuRupiah(r.pagu)}</td>
                            <td style="text-align:right;">${keuRupiah(r.ver)}</td>
                            <td style="text-align:right;">${keuRupiah(r.pend)}</td>
                            <td style="text-align:right;">${keuRupiah(r.sisa)}</td>
                            <td class="col-center"><strong>${r.pct}%</strong></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <h4 style="margin:0 0 6px;">II. Rekapitulasi per Triwulan & Tahap BOSP</h4>
            <table class="data-table" style="margin-bottom:13px;">
                <thead>
                    <tr>
                        <th>Triwulan / Tahap</th>
                        <th style="text-align:right;">Alokasi RKAS</th>
                        <th style="text-align:right;">Realisasi Total</th>
                        <th style="text-align:right;">Sisa</th>
                        <th class="col-center">Serapan</th>
                    </tr>
                </thead>
                <tbody>
                    ${rekapTriwulan.map(r => `
                        <tr>
                            <td><strong>${keuEsc(r.label)}</strong></td>
                            <td style="text-align:right;">${keuRupiah(r.pagu)}</td>
                            <td style="text-align:right;">${keuRupiah(r.total)}</td>
                            <td style="text-align:right;">${keuRupiah(r.sisa)}</td>
                            <td class="col-center"><strong>${r.pct}%</strong></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <h4 style="margin:0 0 6px;">III. Rekapitulasi per 10 Komponen BOSP / 8 SNP</h4>
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th>Komponen Penggunaan Dana</th>
                        <th style="text-align:right;">Pagu RKAS</th>
                        <th style="text-align:right;">Realisasi</th>
                        <th style="text-align:right;">Sisa</th>
                        <th class="col-center">%</th>
                    </tr>
                </thead>
                <tbody>
                    ${rekapKomponen.map((r, i) => `
                        <tr>
                            <td class="col-center">${i + 1}</td>
                            <td>${keuEsc(r.label)}</td>
                            <td style="text-align:right;">${keuRupiah(r.pagu)}</td>
                            <td style="text-align:right;">${keuRupiah(r.total)}</td>
                            <td style="text-align:right;">${keuRupiah(r.sisa)}</td>
                            <td class="col-center">${r.pct}%</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="ks-sup47-print-dual-sign" style="display:flex; margin-top:26px;">
                <div>
                    <p>Bendahara Sekolah,</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${keuEsc(bendaharaNama)}</strong>
                    ${bendaharaNip ? `<div style="font-size:8.5pt;">NIP. ${keuEsc(bendaharaNip)}</div>` : ''}
                </div>
                <div>
                    <p>Mengetahui & Mengesahkan,<br>Kepala ${keuEsc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${keuEsc(kepsekNama)}</strong>
                </div>
            </div>
        </section>
    `;

    return rekapCardHTML + narasiCardHTML + docsCardHTML + printHTML;
}

function ksKeu60SwitchRekapView(view) {
    window._ksKeu60State.rekapView = view;
    if (window._ksKeu59State?.actorCtx?.refreshFn) window._ksKeu59State.actorCtx.refreshFn();
    else if (typeof ksKeuRefreshUI === 'function') ksKeuRefreshUI();
}

function ksKeu60ToggleEditNarasi(flag) {
    window._ksKeu60State.editNarasi = Boolean(flag);
    if (window._ksKeu59State?.actorCtx?.refreshFn) window._ksKeu59State.actorCtx.refreshFn();
    else if (typeof ksKeuRefreshUI === 'function') ksKeuRefreshUI();
}

function ksKeu60SimpanNarasi(event) {
    event.preventDefault();
    const act = window._ksKeu59State?.actorCtx || (window._ksKeuLastCtx ? {
        schoolId: window._ksKeuLastCtx.ctx.school.id,
        actorName: window._ksKeuLastCtx.sess?.nama || 'Kepala Sekolah',
        role: 'Kepala Sekolah',
        refreshFn: () => { if (typeof ksKeuRefreshUI === 'function') ksKeuRefreshUI(); }
    } : null);
    if (!act) return;

    const store = ksKeuGetSchoolStore(act.schoolId);
    const yr = store.years[store.activeYear];
    yr.reportNotes = {
        ringkasanLaporan: (document.getElementById('keu60-nar-ringkas')?.value || '').trim(),
        kendalaDana:      (document.getElementById('keu60-nar-kendala')?.value || '').trim(),
        saranBendahara:   (document.getElementById('keu60-nar-saran')?.value || '').trim(),
        updatedAt:        new Date().toISOString()
    };
    ksKeuSaveSchoolStore(act.schoolId, store);
    ksKeuLogAudit(act.schoolId, act.actorName, act.role, 'Simpan Narasi Laporan Dana', `TA ${store.activeYear}`);
    window._ksKeu60State.editNarasi = false;
    if (typeof showToast === 'function') showToast('🔒 Narasi Laporan Penggunaan Dana berhasil disimpan.', 'success');
    act.refreshFn();
}

// =========================================================
// 3. PORTAL KHUSUS BENDAHARA & TIM BOS BER-PIN (#/bendahara-keuangan/:token)
// =========================================================
function renderPortalBendaharaKeuangan(token) {
    const appEl = document.getElementById('app');
    if (!appEl) return false;

    const resolved = ksKeu60ResolveSchoolByToken(token, 'bendahara');
    if (!resolved) {
        appEl.innerHTML = keu60BuildInvalidTokenHTML('Tautan Portal Bendahara Tidak Valid', 'Link portal keuangan bendahara tidak ditemukan. Hubungi Kepala Sekolah untuk mendapatkan tautan terbaru.');
        return true;
    }

    window._ksKeu60State.extActiveToken = resolved.token;
    window._ksKeu60State.extActiveKind = 'bendahara';

    const store = ksKeuGetSchoolStore(resolved.school.id);
    const acc = store.access;
    const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
    const isKepsekLoggedIn = sess?.role === 'kepsek';
    const isGuruLoggedIn = sess?.role === 'guru';
    const isReadOnlyMon = typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive();

    const backAction = isKepsekLoggedIn
        ? `ksNavigate('/kepsek/keuangan')`
        : (isGuruLoggedIn ? `navigateTo('/guru/dashboard')` : `window.location.hash='#/'`);
    const backLabel = isKepsekLoggedIn
        ? '← Kembali ke Keuangan Kepsek'
        : (isGuruLoggedIn ? '← Kembali ke Dashboard Guru' : '← Halaman Login');

    if (!acc.bendaharaEnabled && !acc.timBosEnabled) {
        appEl.innerHTML = keu60BuildInvalidTokenHTML(
            'Portal Bendahara Sedang Dinonaktifkan',
            `Kepala ${resolved.school.nama} saat ini menonaktifkan akses Portal Bendahara / Tim BOS. Hubungi Kepala Sekolah untuk mengaktifkan kembali.`
        );
        return true;
    }

    const auth = keu60GetAuthSession('bendahara', resolved.school.id);

    // A. GERBANG OTENTIKASI PIN BENDAHARA / TIM BOS
    if (!auth) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <header class="ks-setor-topbar">
                    <div class="ks-setor-topbar-inner">
                        <div class="ks-setor-brand">
                            <span class="ks-brand-badge">🔐</span>
                            <div>
                                <strong>Portal Khusus Bendahara & Tim BOS</strong>
                                <span>${keuEsc(resolved.school.nama)} • NPSN ${keuEsc(resolved.school.npsn)}</span>
                            </div>
                        </div>
                        <button type="button" class="ks-btn-outline" onclick="${backAction}">${backLabel}</button>
                    </div>
                </header>

                <main class="ks-setor-wrap" style="max-width:520px;">
                    <section class="ks-pf-card ks-keu60-pin-card">
                        <div style="text-align:center; margin-bottom:16px;">
                            <div class="ks-keu60-pin-ico">💼</div>
                            <span class="ks-pf-lock-badge is-locked">PEMBATASAN AKSES BER-PIN</span>
                            <h2 style="margin:8px 0 5px; font-size:1.25rem; color:#0f172a;">Masuk Portal Bendahara Keuangan</h2>
                            <p style="margin:0; font-size:0.83rem; color:#475569;">
                                Masukkan <strong>PIN Bendahara</strong> atau <strong>PIN Tim BOS</strong> yang diberikan oleh Kepala ${keuEsc(resolved.school.nama)}.
                            </p>
                        </div>

                        <form onsubmit="ksKeu60VerifyPinBendahara(event, '${keuEsc(resolved.school.id)}', '${keuEsc(resolved.token)}')">
                            <div class="form-group">
                                <label for="keu60-pin-input">PIN Akses Keuangan *</label>
                                <input type="password" id="keu60-pin-input" class="form-control ks-keu60-pin-input"
                                    placeholder="••••••" autocomplete="off" required autofocus>
                                <span class="field-hint">Sistem otomatis mengenali kewenangan Anda (Bendahara atau Tim BOS) dari PIN yang dimasukkan.</span>
                            </div>

                            <button type="submit" class="ks-btn-primary" style="width:100%; padding:10px;">
                                🔓 Buka Brankas Keuangan
                            </button>
                        </form>

                        ${isKepsekLoggedIn ? `
                            <div class="ks-keu60-kepsek-bypass">
                                <p>👁️ <strong>Sesi Kepala Sekolah terdeteksi:</strong> Ingin menguji tampilan & batasan kewenangan Bendahara secara langsung?</p>
                                <button type="button" class="btn-sm btn-soft-primary" style="width:100%; padding:8px;"
                                    onclick="ksKeu60SimulasiBendaharaDariKepsek('${keuEsc(resolved.school.id)}', '${keuEsc(resolved.token)}')">
                                    🧪 Masuk Simulasi sebagai Bendahara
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

    // B. RUANG KERJA PORTAL BENDAHARA / TIM BOS TEROTENTIKASI
    const extCtx = { school: resolved.school, classes: resolved.classes };
    const pack = ksKeuCollectMetrics(extCtx);
    const t = pack.totals;
    const st = window._ksKeu60State;
    const effectiveRole = isReadOnlyMon ? 'Komite' : auth.role; // Read-only jika dalam mode pantau

    const actorOverride = {
        role: effectiveRole,
        actorName: auth.actorName,
        schoolId: resolved.school.id,
        school: resolved.school,
        sess: { nama: auth.actorName, role: effectiveRole },
        ctx: extCtx,
        modalRootId: 'ks-keu60-ext-modal-root',
        refreshFn: () => renderPortalBendaharaKeuangan(resolved.token)
    };

    const availableYears = Array.from(new Set([
        ...Object.keys(pack.store.years || {}),
        String(new Date().getFullYear())
    ])).sort().reverse();

    let bodyHTML = '';
    if (st.extActiveTab === 'rkas') {
        bodyHTML = typeof ksKeu59BuildTabRkasHTML === 'function'
            ? ksKeu59BuildTabRkasHTML(actorOverride.sess, extCtx, pack, actorOverride)
            : '';
    } else if (st.extActiveTab === 'realisasi') {
        bodyHTML = typeof ksKeu59BuildTabRealisasiHTML === 'function'
            ? ksKeu59BuildTabRealisasiHTML(actorOverride.sess, extCtx, pack, actorOverride)
            : '';
    } else {
        bodyHTML = ksKeu60BuildTabLaporanHTML(actorOverride.sess, extCtx, pack, actorOverride);
    }

    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar no-print">
                <div class="ks-setor-topbar-inner">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge">💼</span>
                        <div>
                            <strong>Portal Keuangan — ${keuEsc(auth.role)} (${keuEsc(auth.actorName)})</strong>
                            <span>${keuEsc(resolved.school.nama)} • TA ${keuEsc(pack.activeYear)}</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                        <select class="form-control" style="width:auto; padding:5px 9px; font-size:0.8rem; font-weight:700;"
                            onchange="ksKeu60SwitchExternalYear('${keuEsc(resolved.school.id)}', this.value, 'bendahara', '${keuEsc(resolved.token)}')">
                            ${availableYears.map(y => `<option value="${y}" ${y === pack.activeYear ? 'selected' : ''}>TA ${y}</option>`).join('')}
                        </select>
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="ksKeu60LogoutPin('bendahara', '${keuEsc(resolved.school.id)}', '${keuEsc(resolved.token)}')">
                            🔒 Kunci PIN
                        </button>
                        <button type="button" class="ks-btn-outline" onclick="${backAction}">${backLabel}</button>
                    </div>
                </div>
            </header>

            <main class="ks-setor-wrap" style="max-width:1160px;">
                <div class="ks-att-cross-alert no-print" style="margin-bottom:16px;">
                    🛡️ <strong>Kewenangan ${keuEsc(effectiveRole)}:</strong>
                    ${effectiveRole === 'Bendahara'
                        ? 'Anda dapat menyusun draf RKAS/Perencanaan, mencatat Realisasi/BKU, menarik belanja Sarpras, dan mengunggah file Excel/Word/PDF. <strong>Pengesahan akhir, pembukaan kunci, dan pengaturan PIN tetap menjadi otoritas Kepala Sekolah.</strong>'
                        : (effectiveRole === 'Tim BOS'
                            ? 'Anda memiliki akses <strong>Tim BOS / Operator</strong>: dapat membaca data anggaran dan mengunggah file dokumen Excel/Word/PDF, tanpa wewenang mengubah/menghapus transaksi.'
                            : 'Mode Hanya Lihat aktif.')}
                </div>

                <section class="ks-gtk-kpi-strip no-print">
                    <div class="ks-gtk-kpi">
                        <span>Pagu TA ${keuEsc(pack.activeYear)}</span>
                        <strong style="font-size:1.12rem;">${keuRupiah(t.paguAcuan)}</strong>
                        <small>${pack.rkasItems.length} pos RKAS</small>
                    </div>
                    <div class="ks-gtk-kpi">
                        <span>Realisasi Terpakai</span>
                        <strong style="font-size:1.12rem; color:#059669;">${keuRupiah(t.realisasiTotal)}</strong>
                        <small>Serapan ${t.serapanPct}% • ${t.pendingTransCount} tunggu paraf</small>
                    </div>
                    <div class="ks-gtk-kpi">
                        <span>Sisa Saldo</span>
                        <strong style="font-size:1.12rem; ${t.sisaSaldo < 0 ? 'color:#dc2626;' : 'color:#0284c7;'}">${keuRupiah(t.sisaSaldo)}</strong>
                        <small>Kesiapan SPJ: ${t.spjReadyPct}%</small>
                    </div>
                    <div class="ks-gtk-kpi">
                        <span>Berkas Terunggah</span>
                        <strong>${t.docCount} File</strong>
                        <small>Excel, Word & PDF siap baca</small>
                    </div>
                </section>

                <nav class="ks-gtk-tabs no-print" role="tablist">
                    <button type="button" class="ks-gtk-tab-btn ${st.extActiveTab === 'rkas' ? 'active' : ''}"
                        onclick="ksKeu60SwitchExtTab('rkas', '${keuEsc(resolved.token)}')">
                        <span>📑 RKAS & Perencanaan</span>
                        <em class="ks-gtk-tab-badge">${pack.rkasItems.length}</em>
                    </button>
                    <button type="button" class="ks-gtk-tab-btn ${st.extActiveTab === 'realisasi' ? 'active' : ''}"
                        onclick="ksKeu60SwitchExtTab('realisasi', '${keuEsc(resolved.token)}')">
                        <span>💳 Realisasi & Buku Kas</span>
                        <em class="ks-gtk-tab-badge">${pack.realizations.length}</em>
                    </button>
                    <button type="button" class="ks-gtk-tab-btn ${st.extActiveTab === 'laporan' ? 'active' : ''}"
                        onclick="ksKeu60SwitchExtTab('laporan', '${keuEsc(resolved.token)}')">
                        <span>📄 Laporan & Rekapitulasi</span>
                        <em class="ks-gtk-tab-badge">${t.docCount}</em>
                    </button>
                </nav>

                <div>${bodyHTML}</div>
            </main>
        </div>
        <div id="ks-keu60-ext-modal-root"></div>
    `;

    return true;
}

function ksKeu60VerifyPinBendahara(event, schoolId, token) {
    event.preventDefault();
    const pin = (document.getElementById('keu60-pin-input')?.value || '').trim();
    const store = ksKeuGetSchoolStore(schoolId);
    const acc = store.access;

    if (acc.bendaharaEnabled && acc.bendaharaPin && pin === acc.bendaharaPin) {
        const actorName = acc.bendaharaNama || 'Bendahara Sekolah';
        keu60SetAuthSession('bendahara', schoolId, { role: 'Bendahara', actorName, at: new Date().toISOString() });
        ksKeuLogAudit(schoolId, actorName, 'Bendahara', 'Login Portal Bendahara', 'Masuk menggunakan PIN Bendahara');
        if (typeof showToast === 'function') showToast(`🔓 Selamat datang, ${actorName} (Bendahara Sekolah).`, 'success');
        renderPortalBendaharaKeuangan(token);
        return;
    }

    if (acc.timBosEnabled && acc.timBosPin && pin === acc.timBosPin) {
        const actorName = acc.timBosNama || 'Tim BOS / Operator';
        keu60SetAuthSession('bendahara', schoolId, { role: 'Tim BOS', actorName, at: new Date().toISOString() });
        ksKeuLogAudit(schoolId, actorName, 'Tim BOS', 'Login Portal Tim BOS', 'Masuk menggunakan PIN Tim BOS');
        if (typeof showToast === 'function') showToast(`🔓 Selamat datang, ${actorName} (Tim BOS).`, 'success');
        renderPortalBendaharaKeuangan(token);
        return;
    }

    if (typeof showToast === 'function') showToast('❌ PIN tidak valid atau akses peran tersebut sedang nonaktif.', 'error');
}

function ksKeu60SimulasiBendaharaDariKepsek(schoolId, token) {
    const store = ksKeuGetSchoolStore(schoolId);
    const actorName = store.access.bendaharaNama || 'Bendahara Sekolah (Simulasi)';
    keu60SetAuthSession('bendahara', schoolId, { role: 'Bendahara', actorName, at: new Date().toISOString() });
    if (typeof showToast === 'function') showToast('🧪 Masuk mode simulasi Bendahara (tanpa hak pengesahan).', 'info');
    renderPortalBendaharaKeuangan(token);
}

// =========================================================
// 4. HALAMAN TRANSPARANSI KOMITE & PENGAWAS (#/transparansi-dana/:token)
// =========================================================
function renderHalamanTransparansiDana(token) {
    const appEl = document.getElementById('app');
    if (!appEl) return false;

    const resolved = ksKeu60ResolveSchoolByToken(token, 'transparansi');
    if (!resolved) {
        appEl.innerHTML = keu60BuildInvalidTokenHTML('Tautan Transparansi Dana Tidak Valid', 'Link ringkasan transparansi anggaran tidak ditemukan.');
        return true;
    }

    window._ksKeu60State.extActiveToken = resolved.token;
    window._ksKeu60State.extActiveKind = 'transparansi';

    const store = ksKeuGetSchoolStore(resolved.school.id);
    const acc = store.access;
    const sess = typeof getSesiAktifAdminSafe === 'function' ? getSesiAktifAdminSafe() : null;
    const isKepsek = sess?.role === 'kepsek';

    const backAction = isKepsek ? `ksNavigate('/kepsek/keuangan')` : `window.location.hash='#/'`;
    const backLabel = isKepsek ? '← Kembali ke Keuangan Kepsek' : '← Halaman Utama';

    if (!acc.transparansiEnabled && !isKepsek) {
        appEl.innerHTML = keu60BuildInvalidTokenHTML(
            'Akses Transparansi Sedang Ditutup',
            `Halaman transparansi dana ${resolved.school.nama} saat ini sedang dinonaktifkan oleh Kepala Sekolah.`
        );
        return true;
    }

    // Jika PIN Tamu diatur (dan bukan pratinjau langsung Kepala Sekolah)
    const guestAuth = keu60GetAuthSession('transparansi', resolved.school.id);
    if (acc.transparansiPin && !guestAuth && !isKepsek) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <header class="ks-setor-topbar">
                    <div class="ks-setor-topbar-inner">
                        <div class="ks-setor-brand">
                            <span class="ks-brand-badge">👁️</span>
                            <div>
                                <strong>Transparansi Anggaran Sekolah (Read-Only)</strong>
                                <span>${keuEsc(resolved.school.nama)} • NPSN ${keuEsc(resolved.school.npsn)}</span>
                            </div>
                        </div>
                        <button type="button" class="ks-btn-outline" onclick="${backAction}">${backLabel}</button>
                    </div>
                </header>
                <main class="ks-setor-wrap" style="max-width:500px;">
                    <section class="ks-pf-card ks-keu60-pin-card">
                        <div style="text-align:center; margin-bottom:16px;">
                            <div class="ks-keu60-pin-ico">👁️</div>
                            <span class="ks-pf-lock-badge is-locked">HANYA LIHAT • KOMITE & PENGAWAS</span>
                            <h2 style="margin:8px 0 5px; font-size:1.2rem;">Masukkan PIN Tamu Transparansi</h2>
                            <p style="margin:0; font-size:0.82rem; color:#475569;">Masukkan PIN yang diberikan oleh Kepala ${keuEsc(resolved.school.nama)}.</p>
                        </div>
                        <form onsubmit="ksKeu60VerifyPinTransparansi(event, '${keuEsc(resolved.school.id)}', '${keuEsc(resolved.token)}')">
                            <div class="form-group">
                                <label for="keu60-tr-pin-in">PIN Tamu *</label>
                                <input type="password" id="keu60-tr-pin-in" class="form-control ks-keu60-pin-input" placeholder="••••••" required autofocus>
                            </div>
                            <button type="submit" class="ks-btn-primary" style="width:100%; padding:10px;">👁️ Buka Ringkasan Transparansi</button>
                        </form>
                    </section>
                </main>
            </div>
        `;
        return true;
    }

    const extCtx = { school: resolved.school, classes: resolved.classes };
    const pack = ksKeuCollectMetrics(extCtx);
    const t = pack.totals;
    const notes = pack.yr.reportNotes || {};
    const pubDocs = (pack.documents || []).filter(d => ['rkas', 'laporan', 'rekap'].includes(d.kategori));
    const kepsekNama = keu60GetSyncedKepsekName(resolved.school.id, sess);
    const bendaharaNama = acc.bendaharaNama || '( .................................... )';

    const availableYears = Array.from(new Set([
        ...Object.keys(pack.store.years || {}),
        String(new Date().getFullYear())
    ])).sort().reverse();

    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar no-print">
                <div class="ks-setor-topbar-inner">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge">👁️</span>
                        <div>
                            <strong>Papan Transparansi Keuangan Sekolah (Hanya Lihat)</strong>
                            <span>${keuEsc(resolved.school.nama)} • NPSN ${keuEsc(resolved.school.npsn)}</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
                        <select class="form-control" style="width:auto; padding:5px 9px; font-size:0.8rem; font-weight:700;"
                            onchange="ksKeu60SwitchExternalYear('${keuEsc(resolved.school.id)}', this.value, 'transparansi', '${keuEsc(resolved.token)}')">
                            ${availableYears.map(y => `<option value="${y}" ${y === pack.activeYear ? 'selected' : ''}>TA ${y}</option>`).join('')}
                        </select>
                        <button type="button" class="ks-btn-primary" onclick="window.print()">🖨️ Cetak Ringkasan</button>
                        <button type="button" class="ks-btn-outline" onclick="${backAction}">${backLabel}</button>
                    </div>
                </div>
            </header>

            <main class="ks-setor-wrap" style="max-width:1100px;">
                <div class="ks-pf-print-head">
                    <h1>RINGKASAN TRANSPARANSI ANGGARAN & REALISASI DANA SEKOLAH</h1>
                    <h2>${keuEsc(resolved.school.nama)} (NPSN: ${keuEsc(resolved.school.npsn)})</h2>
                    <p>Tahun Anggaran ${keuEsc(pack.activeYear)} • Dicetak: ${keuEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
                </div>

                <section class="ks-hero-banner no-print" style="margin-bottom:18px;">
                    <div class="ks-hero-text">
                        <span class="ks-hero-eyebrow">AKUNTABILITAS PUBLIK • KOMITE & PENGAWAS (READ-ONLY)</span>
                        <h2>${keuEsc(resolved.school.nama)} — TA ${keuEsc(pack.activeYear)}</h2>
                        <p>Ringkasan resmi Pagu Anggaran, Realisasi Penggunaan Dana, Serapan per Sumber Dana, serta dokumen laporan publik sekolah.</p>
                    </div>
                    <div class="ks-hero-status-box">
                        <span class="ks-hero-status-label">Serapan Anggaran TA ${keuEsc(pack.activeYear)}</span>
                        <strong>${t.serapanPct}% Terpakai</strong>
                        <small>SPJ Terlampir: ${t.spjReadyPct}%</small>
                    </div>
                </section>

                <section class="ks-gtk-kpi-strip">
                    <div class="ks-gtk-kpi">
                        <span>Total Pagu Anggaran</span>
                        <strong style="font-size:1.12rem;">${keuRupiah(t.paguAcuan)}</strong>
                        <small>Tahun Anggaran ${keuEsc(pack.activeYear)}</small>
                    </div>
                    <div class="ks-gtk-kpi">
                        <span>Realisasi Terverifikasi</span>
                        <strong style="font-size:1.12rem; color:#059669;">${keuRupiah(t.realisasiVerified)}</strong>
                        <small>Disetujui & diparaf Kepala Sekolah</small>
                    </div>
                    <div class="ks-gtk-kpi">
                        <span>Total Realisasi</span>
                        <strong style="font-size:1.12rem;">${keuRupiah(t.realisasiTotal)}</strong>
                        <small>Serapan ${t.serapanPct}% dari pagu</small>
                    </div>
                    <div class="ks-gtk-kpi">
                        <span>Sisa Saldo Anggaran</span>
                        <strong style="font-size:1.12rem; color:#0284c7;">${keuRupiah(t.sisaSaldo)}</strong>
                        <small>Kondisi: ${keuEsc(pack.healthStatus.label)}</small>
                    </div>
                </section>

                ${typeof keuBuildPaguVsRealSvgHTML === 'function' ? `
                    <section class="ks-pf-card no-print" style="margin-bottom:16px;">
                        <div class="ks-pf-title-row" style="margin-bottom:10px;">
                            <h3 style="margin:0;">📈 Grafik Pagu vs Realisasi per Sumber Dana</h3>
                        </div>
                        ${keuBuildPaguVsRealSvgHTML(pack.bySumber)}
                    </section>
                ` : ''}

                <section class="ks-pf-card" style="margin-bottom:16px;">
                    <div class="ks-pf-title-row" style="margin-bottom:10px;">
                        <h3 style="margin:0;">💰 Rekapitulasi per Sumber Dana & Triwulan</h3>
                    </div>
                    <div class="table-responsive" style="margin-bottom:14px;">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th>Sumber Dana</th>
                                    <th style="text-align:right;">Pagu Anggaran</th>
                                    <th style="text-align:right;">Realisasi</th>
                                    <th style="text-align:right;">Sisa Saldo</th>
                                    <th class="col-center">Serapan</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${pack.bySumber.map(s => `
                                    <tr>
                                        <td><strong>${keuEsc(s.label)}</strong></td>
                                        <td style="text-align:right;">${keuRupiah(s.pagu)}</td>
                                        <td style="text-align:right;"><strong>${keuRupiah(s.realisasi)}</strong></td>
                                        <td style="text-align:right;">${keuRupiah(s.sisa)}</td>
                                        <td class="col-center"><strong>${s.pct}%</strong></td>
                                    </tr>
                                `).join('')}
                            </tbody>
                        </table>
                    </div>

                    <div class="table-responsive">
                        <table class="data-table">
                            <thead>
                                <tr>
                                    <th>Komponen Penggunaan Dana (BOSP / 8 SNP)</th>
                                    <th style="text-align:right;">Pagu RKAS</th>
                                    <th style="text-align:right;">Realisasi</th>
                                    <th class="col-center">Serapan</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${pack.byKomponen.filter(k => k.pagu > 0 || k.realisasi > 0).length === 0
                                    ? `<tr><td colspan="4" class="col-center">Belum ada rincian komponen pada TA ${keuEsc(pack.activeYear)}.</td></tr>`
                                    : pack.byKomponen.filter(k => k.pagu > 0 || k.realisasi > 0).map(k => `
                                        <tr>
                                            <td><strong>${keuEsc(k.label)}</strong></td>
                                            <td style="text-align:right;">${keuRupiah(k.pagu)}</td>
                                            <td style="text-align:right;"><strong>${keuRupiah(k.realisasi)}</strong></td>
                                            <td class="col-center">${k.pct}%</td>
                                        </tr>
                                    `).join('')}
                            </tbody>
                        </table>
                    </div>
                </section>

                ${notes.ringkasanLaporan ? `
                    <section class="ks-pf-card" style="margin-bottom:16px;">
                        <h3 style="margin:0 0 8px;">📝 Ringkasan Laporan Penggunaan Dana</h3>
                        <p style="margin:0; font-size:0.86rem; color:#1e293b; line-height:1.6;">${keuEsc(notes.ringkasanLaporan).replace(/\n/g, '<br>')}</p>
                    </section>
                ` : ''}

                ${pubDocs.length > 0 ? `
                    <section class="ks-pf-card no-print">
                        <h3 style="margin:0 0 10px;">📂 Dokumen RKAS & Laporan Publik (${pubDocs.length})</h3>
                        <div class="ks-sup46-file-grid">
                            ${pubDocs.map(d => {
                                const ico = typeof EduFileVault !== 'undefined' ? EduFileVault.getFileIcon(d.file?.ext) : '📄';
                                return `
                                    <article class="ks-sup46-file-item">
                                        <div class="ks-sup46-fi-top">
                                            <span class="ks-sup46-fi-ico">${ico}</span>
                                            <div style="flex:1; min-width:0;">
                                                <strong class="ks-sup46-fi-title">${keuEsc(d.judul)}</strong>
                                                <div class="siswa-cell-sub">${keuEsc(d.periode || '')} • ${(d.file?.ext || '').toUpperCase()}</div>
                                            </div>
                                        </div>
                                        <div class="ks-sup46-fi-acts">
                                            <button type="button" class="btn-sm btn-soft-primary"
                                                onclick="EduDocViewer.openModal('${keuEsc(d.file?.fileId || '')}', '${keuEsc(d.judul)}')">
                                                👁️ Baca File
                                            </button>
                                            <button type="button" class="btn-sm btn-soft-neutral"
                                                onclick="EduFileVault.downloadFile('${keuEsc(d.file?.fileId || '')}', '${keuEsc(d.file?.name || '')}')">
                                                ⬇️ Unduh
                                            </button>
                                        </div>
                                    </article>
                                `;
                            }).join('')}
                        </div>
                    </section>
                ` : ''}

                <div class="ks-sup47-print-dual-sign ks-pd42-print-only" style="margin-top:26px;">
                    <div>
                        <p>Bendahara Sekolah,</p>
                        <div class="ks-pkg-sign-space"></div>
                        <strong>${keuEsc(bendaharaNama)}</strong>
                    </div>
                    <div>
                        <p>Kepala ${keuEsc(resolved.school.nama)},</p>
                        <div class="ks-pkg-sign-space"></div>
                        <strong>${keuEsc(kepsekNama)}</strong>
                    </div>
                </div>
            </main>
        </div>
    `;
    window.scrollTo({ top: 0, behavior: 'instant' });
    return true;
}

function ksKeu60VerifyPinTransparansi(event, schoolId, token) {
    event.preventDefault();
    const pin = (document.getElementById('keu60-tr-pin-in')?.value || '').trim();
    const store = ksKeuGetSchoolStore(schoolId);
    if (pin && pin === store.access.transparansiPin) {
        keu60SetAuthSession('transparansi', schoolId, { ok: true, at: new Date().toISOString() });
        renderHalamanTransparansiDana(token);
    } else {
        if (typeof showToast === 'function') showToast('❌ PIN Tamu Transparansi tidak cocok.', 'error');
    }
}

function ksKeu60SwitchExtTab(tabId, token) {
    window._ksKeu60State.extActiveTab = tabId;
    renderPortalBendaharaKeuangan(token);
}

function ksKeu60SwitchExternalYear(schoolId, yearStr, kind, token) {
    const store = ksKeuGetSchoolStore(schoolId);
    const clean = String(yearStr || '').replace(/\D/g, '').slice(0, 4);
    if (!clean) return;
    if (!store.years[clean]) store.years[clean] = ksKeuEmptyYearBucket(clean);
    store.activeYear = clean;
    ksKeuSaveSchoolStore(schoolId, store);
    if (kind === 'transparansi') renderHalamanTransparansiDana(token);
    else renderPortalBendaharaKeuangan(token);
}

function ksKeu60LogoutPin(kind, schoolId, token) {
    keu60SetAuthSession(kind, schoolId, null);
    if (typeof showToast === 'function') showToast('🔒 Sesi PIN keuangan telah dikunci kembali.', 'info');
    if (kind === 'transparansi') renderHalamanTransparansiDana(token);
    else renderPortalBendaharaKeuangan(token);
}

function keu60BuildInvalidTokenHTML(title, desc) {
    return `
        <div class="ks-setor-shell">
            <div class="ks-setor-wrap" style="max-width:560px;">
                <section class="ks-placeholder-card" style="text-align:center; padding:36px 24px;">
                    <div style="font-size:2.4rem; margin-bottom:10px;">🔐</div>
                    <h2 style="margin:0 0 8px;">${keuEsc(title)}</h2>
                    <p style="color:#64748b; margin:0 auto 18px; line-height:1.55;">${keuEsc(desc)}</p>
                    <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/'">
                        ← Kembali ke Halaman Utama
                    </button>
                </section>
            </div>
        </div>
    `;
}

// =========================================================
// 5. PITA PINTAS KHUSUS GURU YANG DITUNJUK BENDAHARA / TIM BOS
//    (GURU LAIN TIDAK MELIHAT MENU KEUANGAN SAMA SEKALI)
// =========================================================
function sisipkanPitaBendaharaDiDashboardGuru() {
    try {
        if (keu60GetHashPath() !== '/guru/dashboard') return;
        const sess = typeof getSesiGuruAktifUntukPresensi === 'function'
            ? getSesiGuruAktifUntukPresensi()
            : null;
        if (!sess || !sess.userId || !sess.schoolId) return;

        const main = document.querySelector('#app main') || document.querySelector('.guru-main');
        if (!main) return;

        document.getElementById('guru-bendahara60-strip')?.remove();

        const store = ksKeuGetSchoolStore(sess.schoolId);
        const acc = store.access || {};
        const isBendahara = Boolean(acc.bendaharaEnabled && acc.bendaharaUserId && acc.bendaharaUserId === sess.userId);
        const isTimBos = Boolean(acc.timBosEnabled && acc.timBosUserId && acc.timBosUserId === sess.userId);
        if (!isBendahara && !isTimBos) return;

        const token = ksKeuBuildPortalToken(sess.schoolId, 'bendahara');
        const labelPeran = isBendahara ? 'Bendahara Sekolah' : 'Tim BOS / Operator Keuangan';

        const strip = document.createElement('section');
        strip.id = 'guru-bendahara60-strip';
        strip.className = 'guru-keu60-strip no-print';
        strip.innerHTML = `
            <div class="guru-att-left">
                <span class="guru-att-ico">💼</span>
                <div>
                    <strong>Akses Terbatas — Anda Ditunjuk Sebagai ${keuEsc(labelPeran)}</strong>
                    <span>TA ${keuEsc(store.activeYear)} • Gunakan PIN yang diberikan Kepala Sekolah untuk mengelola RKAS, Realisasi & Berkas Excel/Word/PDF.</span>
                </div>
            </div>
            <div class="guru-att-right">
                <button type="button" class="ks-btn-primary" style="padding:7px 14px; font-size:0.8rem;"
                    onclick="navigateTo('/bendahara-keuangan/${keuEsc(token)}')">
                    🔐 Buka Portal Keuangan
                </button>
            </div>
        `;

        const anchor =
            document.getElementById('guru-rtl54-strip') ||
            document.getElementById('guru-proker50-strip') ||
            document.getElementById('guru-sup46-reminder-strip') ||
            document.getElementById('guru-setor-kur45-strip') ||
            document.getElementById('guru-daily-att-widget');

        if (anchor && anchor.parentNode === main) {
            anchor.insertAdjacentElement('afterend', strip);
        } else {
            main.prepend(strip);
        }
    } catch (err) {
        console.error('[Tahap 60 - Pita Bendahara Guru]', err);
    }
}

// =========================================================
// 6. REGISTRASI SUB-TAB 4 & ROUTER PORTAL BENDAHARA / TRANSPARANSI
// =========================================================
window.KEPSEK_KEU_TAB_RENDERERS = window.KEPSEK_KEU_TAB_RENDERERS || {};
window.KEPSEK_KEU_TAB_RENDERERS.laporan = function (sess, ctx, pack) {
    return ksKeu60BuildTabLaporanHTML(sess, ctx, pack, null);
};

function ksKeu60HandleExternalRoute(path) {
    if (!path) return false;
    if (path.startsWith('/bendahara-keuangan/')) {
        const token = path.slice('/bendahara-keuangan/'.length);
        return renderPortalBendaharaKeuangan(token);
    }
    if (path.startsWith('/transparansi-dana/')) {
        const token = path.slice('/transparansi-dana/'.length);
        return renderHalamanTransparansiDana(token);
    }
    return false;
}
window.ksKeu60HandleExternalRoute = ksKeu60HandleExternalRoute;

window.addEventListener('hashchange', (event) => {
    const p = keu60GetHashPath();
    if (p.startsWith('/bendahara-keuangan/') || p.startsWith('/transparansi-dana/')) {
        event.stopImmediatePropagation();
        ksKeu60HandleExternalRoute(p);
        return;
    }
    setTimeout(sisipkanPitaBendaharaDiDashboardGuru, 290);
}, true);

window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isKeu60Wrapped) {
        const origRoute = window.handleRouteChange;
        window.handleRouteChange = function (...args) {
            const p = keu60GetHashPath();
            if (p.startsWith('/bendahara-keuangan/') || p.startsWith('/transparansi-dana/')) {
                return ksKeu60HandleExternalRoute(p);
            }
            return origRoute.apply(this, args);
        };
        window.handleRouteChange._isKeu60Wrapped = true;
    }

    setTimeout(() => {
        const p = keu60GetHashPath();
        if (p.startsWith('/bendahara-keuangan/') || p.startsWith('/transparansi-dana/')) {
            ksKeu60HandleExternalRoute(p);
        } else {
            sisipkanPitaBendaharaDiDashboardGuru();
        }
    }, 300);
});