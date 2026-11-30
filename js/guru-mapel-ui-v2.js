/* =========================================================
   TAHAP 33 (PERBAIKAN): TATA LETAK PROFESIONAL DASHBOARD GURU MAPEL
   (ABOVE-THE-FOLD, KAPSUL PILIH KELAS 1 BARIS, TOPBAR ADAPTIF
   & LENCANA AKSES LANGSUNG PADA KARTU DASHBOARD)
   ========================================================= */

function gmUiEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Simpan fungsi asli dengan aman (anti-hoisting & anti-rekursi ganda)
if (
    typeof window._origRenderPitaPindahKelasGM === 'undefined' &&
    typeof window.renderPitaPindahKelasGuruMapel === 'function' &&
    !window.renderPitaPindahKelasGuruMapel._isV33Wrapper
) {
    window._origRenderPitaPindahKelasGM = window.renderPitaPindahKelasGuruMapel;
}

// =========================================================
// 1. TOPBAR ADAPTIF: UBAH "Portal Guru Kelas" -> "Portal Guru Mapel • [Mapel]"
// =========================================================
function perbaruiLabelTopbarGuruMapel(gm) {
    if (!gm) return;
    try {
        const topbar =
            document.querySelector('#app header') ||
            document.querySelector('.guru-topbar') ||
            document.querySelector('.topbar');
        if (!topbar) return;

        const mapelLabel = gm.mapelSingkat || gm.mapelDiampu || 'Mapel';
        const labelBaru = `Portal Guru Mapel • ${mapelLabel}`;
        const subRoleBadge = `Guru Mapel • ${mapelLabel}`;

        topbar.querySelectorAll('span, small, p, div').forEach(el => {
            if (el.children.length > 0) return;
            const low = (el.textContent || '').trim().toLowerCase();

            if (low === 'portal guru kelas' || low === 'guru kelas') {
                el.textContent = labelBaru;
            } else if (low === 'guru') {
                el.textContent = subRoleBadge;
            }
        });
    } catch (err) {
        console.error('[Tahap 33 - Topbar]', err);
    }
}

// =========================================================
// 2. OVERRIDE PITA UNGU ATAS: HANYA TAMPIL DI HALAMAN DALAM
//    (DI DASHBOARD DIGANTIKAN WORKSPACE BAR 1 BARIS AGAR TIDAK DOBEL)
// =========================================================
window.renderPitaPindahKelasGuruMapel = function (gm, hasilScan) {
    try {
        const path = window.location.hash.replace(/^#/, '').split('?')[0];

        // Selalu sesuaikan label topbar setelah halaman selesai dirender
        setTimeout(() => perbaruiLabelTopbarGuruMapel(gm), 55);

        // Di halaman Dashboard Guru, sembunyikan pita sticky ungu agar tidak terjadi 2 header bertumpuk
        if (path === '/guru/dashboard') {
            document.getElementById('guru-mapel-switcher-bar')?.remove();
            return;
        }

        // Di halaman dalam (2.3, 2.4, 5.x, dll.), tampilkan pita sticky pindah kelas seperti biasa
        if (typeof window._origRenderPitaPindahKelasGM === 'function') {
            window._origRenderPitaPindahKelasGM(gm, hasilScan);
        }
    } catch (err) {
        console.error('[Tahap 33 - Pita]', err);
    }
};
window.renderPitaPindahKelasGuruMapel._isV33Wrapper = true;

// =========================================================
// 3. OVERRIDE PANEL DASHBOARD GURU MAPEL (ABOVE-THE-FOLD)
// =========================================================
window.sisipkanPanelPilihKelasGuruMapel = function (gm, hasilScan) {
    try {
        const path = window.location.hash.replace(/^#/, '').split('?')[0];
        if (path !== '/guru/dashboard') return;
        if (!gm || !hasilScan) return;

        const main = document.querySelector('#app main') || document.querySelector('.guru-main');
        if (!main) return;

        const ctx = typeof getActiveTenantContext === 'function' ? getActiveTenantContext() : null;
        if (!ctx || !ctx.school || !ctx.kelas) return;

        const semuaKelas = Array.isArray(hasilScan.semuaKelas) ? hasilScan.semuaKelas : [];
        const hariIniSlots = Array.isArray(hasilScan.hariIniSlot) ? hasilScan.hariIniSlot : [];
        const semuaSlots = Array.isArray(hasilScan.semuaSlot) ? hasilScan.semuaSlot : [];
        const hariIniSet = new Set(hariIniSlots.map(s => s.classId));
        const isSedangPengganti =
            typeof getStatusPenggantiDiKelasAktif === 'function' &&
            Boolean(getStatusPenggantiDiKelasAktif());

        // Tandai main sebagai Dashboard Guru Mapel (CSS menyembunyikan banner duplikat secara bersih)
        main.classList.add('is-gm-dashboard');
        perbaruiLabelTopbarGuruMapel(gm);

        // Bersihkan elemen versi lama agar tidak pernah dobel
        document.getElementById('gm-quick-class-picker')?.remove();
        document.getElementById('gm-workspace-strip')?.remove();
        document.getElementById('gm-progress-footer')?.remove();

        const mapelSingkat = gm.mapelSingkat || gm.mapelDiampu || 'Mapel';

        // Kumpulkan statistik ringkas semua kelas 1x saja (dipakai di kapsul atas & tabel bawah)
        const dataKelas = semuaKelas.map(cls => {
            const listSiswa = typeof EduDB.getForClass === 'function' ? EduDB.getForClass(cls.id, 'siswa', []) : [];
            const listNilai = typeof EduDB.getForClass === 'function' ? EduDB.getForClass(cls.id, 'penilaian_akademik', []) : [];
            const jmlSiswa = Array.isArray(listSiswa) ? listSiswa.length : 0;
            const sesiMapel = (Array.isArray(listNilai) ? listNilai : []).filter(p =>
                p && p.mapel && (typeof samaMapelBaku === 'function'
                    ? samaMapelBaku(p.mapel, gm.mapelDiampu)
                    : String(p.mapel).toLowerCase() === String(gm.mapelDiampu || '').toLowerCase())
            ).length;

            const slotsKelasHariIni = hariIniSlots.filter(s => s.classId === cls.id);
            return {
                cls,
                jmlSiswa,
                sesiMapel,
                isAktif: ctx.classId === cls.id,
                isJadwalHariIni: hariIniSet.has(cls.id),
                jamHariIni: slotsKelasHariIni.length > 0 ? slotsKelasHariIni[0].jamMulai : ''
            };
        });

        // -------------------------------------------------------
        // A. WORKSPACE BAR 1 BARIS (SEKOLAH + KAPSUL KELAS + JADWAL)
        // -------------------------------------------------------
        const kapsulKelasHTML = dataKelas.map(item => `
            <button type="button"
                class="gm-ws-pill ${item.isAktif ? 'active' : ''} ${item.isJadwalHariIni ? 'is-today' : ''}"
                title="${gmUiEsc(item.cls.namaKelas)} (${gmUiEsc(item.cls.fase)}) • ${item.jmlSiswa} siswa • ${item.sesiMapel} sesi ${gmUiEsc(mapelSingkat)}"
                onclick="pindahKelasGuruMapel('${item.cls.id}')">
                ${item.isJadwalHariIni ? `<i class="gm-ws-dot"></i>` : ''}
                <strong>${gmUiEsc(item.cls.namaKelas)}</strong>
                <span>${item.jmlSiswa} sw</span>
            </button>
        `).join('');

        const strip = document.createElement('section');
        strip.id = 'gm-workspace-strip';
        strip.className = 'gm-workspace-strip no-print';
        strip.innerHTML = `
            <div class="gm-ws-school" title="NPSN: ${gmUiEsc(ctx.school.npsn)} • Kode Gabung: ${gmUiEsc(ctx.school.joinCode)}">
                <span class="gm-ws-sch-ico">🏫</span>
                <div>
                    <strong>${gmUiEsc(ctx.school.nama)}</strong>
                    <span>${gmUiEsc(gm.mapelDiampu)}</span>
                </div>
            </div>

            <div class="gm-ws-pills-scroll" role="tablist" aria-label="Pilih Rombel Kelas">
                ${kapsulKelasHTML}
            </div>

            <div class="gm-ws-right">
                <button type="button" class="gm-ws-jadwal-btn" onclick="bukaModalJadwalMengajarGM()">
                    📅 Jadwal (${semuaSlots.length})
                </button>
            </div>
        `;
        main.prepend(strip);

        // Rapikan teks subjudul Dashboard agar langsung menunjukkan ruang kelas aktif
        const pageSub = main.querySelector('.page-header p, .guru-page-header p, header p');
        if (pageSub) {
            pageSub.innerHTML = isSedangPengganti
                ? `Ruang aktif: <strong>${gmUiEsc(ctx.kelas.namaKelas)} (${gmUiEsc(ctx.kelas.fase)})</strong> — Akses penuh <strong>Guru Pengganti Sementara</strong>.`
                : `Ruang aktif: <strong>${gmUiEsc(ctx.kelas.namaKelas)} (${gmUiEsc(ctx.kelas.fase)})</strong> • Akses penuh <strong>${gmUiEsc(mapelSingkat)}</strong> pada modul 02 & 05; modul lain mode <strong>Hanya Lihat</strong>.`;
        }

        // -------------------------------------------------------
        // B. HIERARKI VISUAL LANGSUNG PADA 5 KARTU DASHBOARD
        // -------------------------------------------------------
        perbaruiKartuDashboardGuruMapel(main, gm, isSedangPengganti);

        // -------------------------------------------------------
        // C. RINGKASAN PROGRES LINTAS KELAS DI BAWAH 5 KARTU UTAMA
        // -------------------------------------------------------
        const menuGrid = main.querySelector('.menu-grid');
        if (dataKelas.length > 0) {
            const footer = document.createElement('section');
            footer.id = 'gm-progress-footer';
            footer.className = 'panel-card gm-progress-panel no-print';

            const rowsHTML = dataKelas.map(item => `
                <tr class="${item.isAktif ? 'gm-prog-row-active' : ''}">
                    <td>
                        <strong>${gmUiEsc(item.cls.namaKelas)}</strong>
                        <span class="koku-bentuk-pill koku-badge-lintas" style="margin-left:6px;">${gmUiEsc(item.cls.fase)}</span>
                        ${item.isAktif ? `<span class="gm-prog-now-tag">Sedang Dibuka</span>` : ''}
                    </td>
                    <td class="col-center">
                        ${item.isJadwalHariIni
                            ? `<span class="gm-today-tag">● Hari Ini (${gmUiEsc(item.jamHariIni)})</span>`
                            : `<span class="siswa-cell-sub">Fleksibel</span>`}
                    </td>
                    <td class="col-center"><strong>${item.jmlSiswa}</strong></td>
                    <td class="col-center"><strong>${item.sesiMapel}</strong> sesi</td>
                    <td>
                        <div class="gm-prog-actions">
                            <button type="button" class="btn-sm btn-soft-primary"
                                onclick="bukaKelasDanMenuGM('${item.cls.id}', '/guru/intrakurikuler/penilaian')">
                                + Nilai (2.3)
                            </button>
                            <button type="button" class="btn-sm btn-soft-success"
                                onclick="bukaKelasDanMenuGM('${item.cls.id}', '/guru/intrakurikuler/rekap-penilaian')">
                                Rekap (2.4)
                            </button>
                            <button type="button" class="btn-sm btn-soft-neutral"
                                onclick="bukaKelasDanMenuGM('${item.cls.id}', '/guru/asesmen')">
                                Asesmen
                            </button>
                        </div>
                    </td>
                </tr>
            `).join('');

            footer.innerHTML = `
                <div class="panel-header panel-header-flex" style="margin-bottom: 12px;">
                    <div>
                        <h2>📊 Progres Penilaian ${gmUiEsc(mapelSingkat)} Lintas Kelas (${dataKelas.length} Rombel)</h2>
                        <p>Pantau jumlah sesi penilaian yang sudah terisi di seluruh rombel dan lompat langsung ke halaman tujuan.</p>
                    </div>
                </div>

                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="min-width:190px;">Rombel & Fase</th>
                                <th style="width:155px;" class="col-center">Jadwal</th>
                                <th style="width:85px;" class="col-center">Siswa</th>
                                <th style="width:120px;" class="col-center">Sesi ${gmUiEsc(mapelSingkat)}</th>
                                <th style="width:285px;">Aksi Cepat</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${rowsHTML}
                        </tbody>
                    </table>
                </div>
            `;

            if (menuGrid && menuGrid.parentNode) {
                menuGrid.insertAdjacentElement('afterend', footer);
            } else {
                main.appendChild(footer);
            }
        }
    } catch (err) {
        console.error('[Tahap 33 - Dashboard GM]', err);
    }
};

// =========================================================
// 4. LENCANA AKSES & TOMBOL PINTAS LANGSUNG DI KARTU DASHBOARD
// =========================================================
function perbaruiKartuDashboardGuruMapel(main, gm, isSedangPengganti) {
    const cards = main.querySelectorAll('.menu-grid .menu-card');
    if (!cards.length) return;

    const mapelSingkat = gm.mapelSingkat || gm.mapelDiampu || 'Mapel';

    cards.forEach(card => {
        const oc = (card.getAttribute('onclick') || '').toLowerCase();
        const badge = card.querySelector('.menu-badge');
        const foot = card.querySelector('.menu-card-foot');

        card.querySelector('.gm-card-quickbar')?.remove();
        card.classList.remove('gm-card-focus', 'gm-card-muted');

        const isIntra = oc.includes('/guru/intrakurikuler');
        const isAsesmen = oc.includes('/guru/asesmen');
        const isWaliOnly =
            oc.includes('/guru/data-kelas') ||
            oc.includes('/guru/kokurikuler') ||
            oc.includes('/guru/ekstrakurikuler');

        if (isIntra) {
            card.classList.add('gm-card-focus');
            if (badge) {
                badge.className = 'menu-badge gm-badge-owned';
                badge.textContent = isSedangPengganti
                    ? '🤝 Akses Penuh Pengganti'
                    : `✓ Akses Penuh ${mapelSingkat}`;
            }
            const qb = document.createElement('div');
            qb.className = 'gm-card-quickbar';
            qb.innerHTML = `
                <button type="button" class="gm-qbtn gm-qbtn-primary"
                    onclick="event.stopPropagation(); navigateTo('/guru/intrakurikuler/penilaian')">
                    + Input Nilai ${gmUiEsc(mapelSingkat)}
                </button>
                <button type="button" class="gm-qbtn gm-qbtn-soft"
                    onclick="event.stopPropagation(); navigateTo('/guru/intrakurikuler/rekap-penilaian')">
                    📊 Rekap Nilai
                </button>
            `;
            if (foot) card.insertBefore(qb, foot);
            else card.appendChild(qb);
        } else if (isAsesmen) {
            card.classList.add('gm-card-focus');
            if (badge) {
                badge.className = 'menu-badge gm-badge-owned';
                badge.textContent = isSedangPengganti
                    ? '🤝 Akses Penuh Pengganti'
                    : `✓ Akses Penuh ${mapelSingkat}`;
            }
            const qb = document.createElement('div');
            qb.className = 'gm-card-quickbar';
            qb.innerHTML = `
                <button type="button" class="gm-qbtn gm-qbtn-primary"
                    onclick="event.stopPropagation(); navigateTo('/guru/asesmen/formatif')">
                    📝 Formatif / Sumatif
                </button>
                <button type="button" class="gm-qbtn gm-qbtn-soft"
                    onclick="event.stopPropagation(); navigateTo('/guru/asesmen/sas')">
                    🏆 Kelola SAS
                </button>
            `;
            if (foot) card.insertBefore(qb, foot);
            else card.appendChild(qb);
        } else if (isWaliOnly && !isSedangPengganti) {
            card.classList.add('gm-card-muted');
            if (badge) {
                badge.className = 'menu-badge gm-badge-ro';
                badge.textContent = '🔒 Hanya Lihat';
            }
        }
    });
}