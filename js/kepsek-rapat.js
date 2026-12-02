/* =========================================================
   TAHAP 63: HALAMAN RAPAT DAN AGENDA SEKOLAH (PORTAL KEPSEK)
   - SUB-TAB 1: KALENDER KEGIATAN BULANAN INTERAKTIF (3 LAPISAN)
   - SUB-TAB 2: JADWAL RAPAT (+ RAPAT DADAKAN), AGENDA KEPSEK,
                DETEKTOR BENTROK & GENERATOR LINK WA SINKRON
   - KAIT MODULAR SIAP SAMBUNG TAHAP 64 (NOTULEN/HADIR/KEPUTUSAN/RTL)
     & TAHAP 65 (PORTAL HADIR 1-KLIK & PORTAL NOTULIS TERPISAH)
   ========================================================= */

const KS_RAPAT_DB_KEY = 'kepsek_rapat_agenda_v1';

const KS_RAPAT_KATEGORI = [
    'Rapat Dinas Sekolah',
    'Hari Belajar Guru (HBG)',
    'Rapat Kurikulum & Penilaian',
    'Rapat Komite / Wali Murid',
    'Rapat Persiapan Kegiatan',
    'Rapat Dadakan / Darurat',
    'Rapat Koordinasi Lainnya'
];
window.KS_RAPAT_KATEGORI = KS_RAPAT_KATEGORI;

const KS_RAPAT_EVENT_KATEGORI = [
    'Kegiatan Akademik & Asesmen',
    'Program Sekolah Hijau & Lingkungan',
    'Kesiswaan, Lomba & Ekstrakurikuler',
    'Upacara & Peringatan Hari Besar',
    'Pembagian Rapor & Penerimaan Siswa',
    'Kegiatan Sosial / Komite / Umum'
];

const KS_RAPAT_AGENDA_KATEGORI = [
    'Rapat Dinas / Korwil / Pengawas',
    'Supervisi & Observasi Kelas',
    'Kunjungan / Tamu / Kemitraan',
    'Monitoring Sarpras & Keuangan',
    'Diklat / KKKS / Workshop',
    'Agenda Pimpinan Lainnya'
];

const KS_RAPAT_STATUS = {
    terjadwal:   { code: 'terjadwal',   label: 'Terjadwal',    cls: 'rp63-st-plan', ico: '🗓️' },
    berlangsung: { code: 'berlangsung', label: 'Berlangsung',  cls: 'rp63-st-live', ico: '🟢' },
    selesai:     { code: 'selesai',     label: 'Selesai',      cls: 'rp63-st-done', ico: '✅' },
    dibatalkan:  { code: 'dibatalkan',  label: 'Dibatalkan',   cls: 'rp63-st-cncl', ico: '✕' }
};
window.KS_RAPAT_STATUS = KS_RAPAT_STATUS;

const KS_RAPAT_MONTH_NAMES = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

// Kait modular untuk Tahap 64 (Ruang Rapat Terpadu & Tindak Lanjut)
window.KEPSEK_RAPAT_TAB_RENDERERS = window.KEPSEK_RAPAT_TAB_RENDERERS || {};

window._ksRapatState = {
    activeTab: 'kalender',  // 'kalender' | 'jadwal' | 'ruang' | 'tindaklanjut'
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(), // 0..11
    selectedDate: '',
    showLayerEvent: true,
    showLayerMeeting: true,
    showLayerAgenda: true,
    // Filter Sub-Tab 2 (Jadwal Rapat & Agenda Kepsek)
    subSection: 'rapat',    // 'rapat' | 'agenda'
    rapatSearch: '',
    rapatFilterStatus: 'all',
    rapatFilterKat: 'all',
    agendaSearch: '',
    agendaFilterStatus: 'all'
};
window._ksRapatLastCtx = null;

// =========================================================
// 1. HELPER ESCAPE, TANGGAL, WAKTU, TOKEN PORTAL & PENYIMPANAN
// =========================================================
function rpEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
window.rpEsc = rpEsc;

function rpTodayStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
window.rpTodayStr = rpTodayStr;

function rpNowTimeStr(offsetMinutes = 0) {
    const d = new Date(Date.now() + offsetMinutes * 60000);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
window.rpNowTimeStr = rpNowTimeStr;

function rpParseDate(dateStr) {
    const [y, m, d] = String(dateStr || '').split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
}

function rpFormatTanggal(dateStr) {
    if (!dateStr) return '-';
    if (typeof formatTanggalIndo === 'function') return formatTanggalIndo(dateStr);
    const dt = rpParseDate(dateStr);
    if (!dt) return dateStr;
    try {
        return dt.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) {
        return dateStr;
    }
}
window.rpFormatTanggal = rpFormatTanggal;

function rpFormatWaktu(isoStr) {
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
window.rpFormatWaktu = rpFormatWaktu;

function rpTimeToMins(hm) {
    const [h, m] = String(hm || '').split(':').map(Number);
    if (!isFinite(h) || !isFinite(m)) return null;
    return h * 60 + m;
}

function rpTimesOverlap(s1, e1, s2, e2) {
    const a1 = rpTimeToMins(s1), b1 = rpTimeToMins(e1 || s1);
    const a2 = rpTimeToMins(s2), b2 = rpTimeToMins(e2 || s2);
    if (a1 === null || a2 === null) return false;
    const end1 = (b1 !== null && b1 > a1) ? b1 : a1 + 60;
    const end2 = (b2 !== null && b2 > a2) ? b2 : a2 + 60;
    return a1 < end2 && a2 < end1;
}

function rpHashStr(str = '') {
    let h = 2166136261;
    const s = String(str || '');
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(0, 6);
}

function ksRapatBuildToken(schoolId, kind = 'hadir') {
    const clean = String(schoolId || 'sch').replace(/[^a-zA-Z0-9]/g, '').slice(-8).toLowerCase() || 'sch';
    const sig = rpHashStr(`rapat_${kind}_${schoolId || 'default'}`);
    return `${clean}-${sig}`;
}
window.ksRapatBuildToken = ksRapatBuildToken;

function ksRapatBuildPortalUrl(schoolId, kind = 'hadir', meetingId = '') {
    const base = window.location.href.split('#')[0];
    const token = ksRapatBuildToken(schoolId, kind);
    if (kind === 'notulis') {
        return `${base}#/rapat-notulis/${token}`;
    }
    return meetingId
        ? `${base}#/rapat-hadir/${token}/${encodeURIComponent(meetingId)}`
        : `${base}#/rapat-hadir/${token}`;
}
window.ksRapatBuildPortalUrl = ksRapatBuildPortalUrl;

function ksRapatReadAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(KS_RAPAT_DB_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + KS_RAPAT_DB_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function ksRapatWriteAll(mapObj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(KS_RAPAT_DB_KEY, mapObj);
        } else {
            localStorage.setItem('edusmart_' + KS_RAPAT_DB_KEY, JSON.stringify(mapObj));
        }
    } catch (e) {
        console.error('[Tahap 63 - Simpan Rapat]', e);
    }
}

function ksRapatGetSchoolStore(schoolId) {
    const all = ksRapatReadAll();
    const cur = (schoolId && all[schoolId]) ? all[schoolId] : {};
    return {
        events:        Array.isArray(cur.events) ? cur.events : [],
        meetings:      Array.isArray(cur.meetings) ? cur.meetings : [],
        kepsekAgendas: Array.isArray(cur.kepsekAgendas) ? cur.kepsekAgendas : []
    };
}
window.ksRapatGetSchoolStore = ksRapatGetSchoolStore;

function ksRapatSaveSchoolStore(schoolId, store) {
    if (!schoolId) return;
    const all = ksRapatReadAll();
    all[schoolId] = store;
    ksRapatWriteAll(all);
}
window.ksRapatSaveSchoolStore = ksRapatSaveSchoolStore;

function ksRapatGetStaffOptions(ctx) {
    if (typeof ksProkerGetSchoolStaffOptions === 'function') {
        return ksProkerGetSchoolStaffOptions(ctx);
    }
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    return users
        .filter(u => u.schoolId === ctx.school.id && u.role === 'guru' && u.status !== 'nonaktif' && u.status !== 'pending')
        .map(u => ({ id: u.id, nama: u.nama, tugas: u.subRole || 'Guru' }));
}
window.ksRapatGetStaffOptions = ksRapatGetStaffOptions;

// =========================================================
// 2. DETEKTOR BENTROK & PENGHITUNG STATISTIK RAPAT
// =========================================================
function ksRapatCountAttended(meeting) {
    const att = meeting?.attendance || {};
    const hadirGuru = Object.values(att).filter(a => a && a.status === 'hadir').length;
    const tamu = Array.isArray(meeting?.guestAttendance) ? meeting.guestAttendance.length : 0;
    return { hadirGuru, tamu, total: hadirGuru + tamu };
}
window.ksRapatCountAttended = ksRapatCountAttended;

function ksRapatCheckConflictForMeeting(meeting, kepsekAgendas = []) {
    if (!meeting || meeting.status === 'dibatalkan') return [];
    return (kepsekAgendas || []).filter(ag =>
        ag.status !== 'ditunda' &&
        ag.tanggal === meeting.tanggal &&
        rpTimesOverlap(meeting.jamMulai, meeting.jamSelesai, ag.jamMulai, ag.jamSelesai)
    );
}

function ksRapatCheckConflictForAgenda(agenda, meetings = []) {
    if (!agenda || agenda.status === 'ditunda') return [];
    return (meetings || []).filter(mt =>
        mt.status !== 'dibatalkan' &&
        mt.tanggal === agenda.tanggal &&
        rpTimesOverlap(agenda.jamMulai, agenda.jamSelesai, mt.jamMulai, mt.jamSelesai)
    );
}

// =========================================================
// 3. RENDER HALAMAN UTAMA RAPAT & AGENDA SEKOLAH (4 SUB-TAB)
// =========================================================
function ksRapatBuildFullHTML(sess, ctx) {
    const store = ksRapatGetSchoolStore(ctx.school.id);
    const st = window._ksRapatState;
    const today = rpTodayStr();

    const events = store.events || [];
    const meetings = store.meetings || [];
    const agendas = store.kepsekAgendas || [];

    const rapatHariIni = meetings.filter(m => m.tanggal === today && m.status !== 'dibatalkan').length;
    const rapatAktif = meetings.filter(m => m.status === 'terjadwal' || m.status === 'berlangsung').length;
    const agendaMendatang = agendas.filter(a => a.tanggal >= today && a.status === 'terjadwal').length;
    const totalKeputusan = meetings.reduce((acc, m) => acc + (Array.isArray(m.decisions) ? m.decisions.length : 0), 0);
    const totalRtlAktif = meetings.reduce((acc, m) => acc + (Array.isArray(m.followUps) ? m.followUps.filter(f => f.status !== 'selesai').length : 0), 0);

    const urlHadirGlobal = ksRapatBuildPortalUrl(ctx.school.id, 'hadir');
    const urlNotulis = ksRapatBuildPortalUrl(ctx.school.id, 'notulis');

    const tabs = [
        { id: 'kalender',     label: '📅 Kalender Kegiatan',                badge: String(events.length) },
        { id: 'jadwal',       label: '🗓️ Jadwal Rapat & Agenda Kepsek',     badge: `${meetings.length} Rpt` },
        { id: 'ruang',        label: '📝 Ruang Rapat (Hadir & Notulen)',    badge: typeof window.KEPSEK_RAPAT_TAB_RENDERERS.ruang === 'function' ? String(totalKeputusan) : 'Tahap 64' },
        { id: 'tindaklanjut', label: '🚀 Tindak Lanjut & Arsip Rapat',      badge: typeof window.KEPSEK_RAPAT_TAB_RENDERERS.tindaklanjut === 'function' ? (totalRtlAktif > 0 ? String(totalRtlAktif) : '') : 'Tahap 64' }
    ];

    let tabHTML = '';
    if (st.activeTab === 'kalender') {
        tabHTML = ksRapatBuildTabKalenderHTML(sess, ctx, store);
    } else if (st.activeTab === 'jadwal') {
        tabHTML = ksRapatBuildTabJadwalHTML(sess, ctx, store);
    } else if (st.activeTab === 'ruang') {
        tabHTML = typeof window.KEPSEK_RAPAT_TAB_RENDERERS.ruang === 'function'
            ? window.KEPSEK_RAPAT_TAB_RENDERERS.ruang(sess, ctx, store)
            : ksRapatBuildUpcomingHTML(
                '📝',
                'Ruang Kerja Rapat Terpadu (Daftar Hadir Live, Notulen, Lampiran & Keputusan)',
                'Tahap 64',
                'Kelola daftar hadir guru beserta persentase kuorum dan peserta tamu, susun notulen rapat terstruktur, unggah foto/materi rapat (EduFileVault), dan tetapkan poin Hasil Keputusan dengan Simpan & Kunci.'
            );
    } else if (st.activeTab === 'tindaklanjut') {
        tabHTML = typeof window.KEPSEK_RAPAT_TAB_RENDERERS.tindaklanjut === 'function'
            ? window.KEPSEK_RAPAT_TAB_RENDERERS.tindaklanjut(sess, ctx, store)
            : ksRapatBuildUpcomingHTML(
                '🚀',
                'Pelacak Tindak Lanjut Rapat & Cetak Paket Berita Acara Rapat Lengkap',
                'Tahap 64',
                'Memantau seluruh tindak lanjut hasil rapat lintas kegiatan (ber-PIC guru dan tenggat waktu) serta mencetak paket administrasi rapat utuh (Daftar Hadir + Notulen + Keputusan + Tindak Lanjut) dalam 1 klik.'
            );
    }

    return `
        <!-- Hero Rapat & Agenda + Akses Cepat Rapat Dadakan & 2 Link Sinkron -->
        <section class="ks-mv52-hero-card no-print">
            <div class="ks-mv52-hero-left">
                <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap; margin-bottom:6px;">
                    <span class="ks-hero-eyebrow" style="margin:0; background:rgba(16,185,129,0.22); border-color:rgba(16,185,129,0.45); color:#a7f3d0;">
                        CONNECTED MEETING HUB • ${rpEsc(ctx.school.nama.toUpperCase())}
                    </span>
                    ${rapatHariIni > 0 ? `<span class="ks-keu58-role-badge" style="background:rgba(16,185,129,0.3); color:#ffffff;">🟢 ${rapatHariIni} Rapat Hari Ini</span>` : ''}
                </div>
                <h2>Rapat & Agenda Sekolah — ${rpEsc(ctx.school.nama)}</h2>
                <p>
                    Kalender kegiatan interaktif, jadwal rapat terencana maupun <strong>rapat dadakan</strong>, agenda Kepala Sekolah, serta 2 tautan terpisah yang tersinkron langsung untuk <strong>Presensi 1-Klik Guru</strong> dan <strong>Notulis / Kolaborasi Rapat</strong>.
                </p>
                <div class="ks-mv52-hero-pills">
                    <span>📅 Kegiatan: <strong>${events.length}</strong></span>
                    <span>🗓️ Rapat Aktif: <strong>${rapatAktif}</strong></span>
                    <span>📌 Agenda Kepsek: <strong>${agendaMendatang} mendatang</strong></span>
                    <span>⚖️ Keputusan: <strong>${totalKeputusan}</strong></span>
                </div>
            </div>

            <div class="ks-rp63-hero-actions">
                <button type="button" class="ks-rp63-dadakan-btn" onclick="ksRapatBukaModalRapat('', true)">
                    ⚡ + Rapat Dadakan
                </button>
                <button type="button" class="ks-sr61-cfg-btn" onclick="ksRapatBukaModalLinkHub()">
                    🔗 Link Presensi & Notulis
                </button>
            </div>
        </section>

        <!-- Pita Ringkas 2 Link Terpisah (Siap Salin / WA) -->
        <section class="ks-rp63-link-strip no-print">
            <div class="ks-rp63-ls-item">
                <div>
                    <strong>✅ Link Presensi 1-Klik Guru</strong>
                    <span class="siswa-cell-sub">Guru login akunnya lalu klik Hadir saat rapat</span>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button type="button" class="btn-sm btn-soft-primary" onclick="ksRapatSalinTeks('${encodeURIComponent(urlHadirGlobal)}', 'Link Presensi Rapat')">📋 Salin</button>
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="ksRapatUjiBukaPortal('hadir', '')">🔗 Buka</button>
                </div>
            </div>
            <div class="ks-rp63-ls-item">
                <div>
                    <strong>📝 Link Notulis & Rapat Dadakan</strong>
                    <span class="siswa-cell-sub">Kepsek / guru lain isi jadwal dadakan, agenda, notulen & keputusan</span>
                </div>
                <div style="display:flex; gap:6px; flex-wrap:wrap;">
                    <button type="button" class="btn-sm btn-soft-primary" onclick="ksRapatSalinTeks('${encodeURIComponent(urlNotulis)}', 'Link Notulis & Rapat Dadakan')">📋 Salin</button>
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="ksRapatUjiBukaPortal('notulis', '')">🔗 Buka</button>
                </div>
            </div>
        </section>

        <nav class="ks-gtk-tabs no-print" role="tablist" aria-label="Sub-Menu Rapat dan Agenda Sekolah">
            ${tabs.map(t => `
                <button type="button" role="tab"
                    class="ks-gtk-tab-btn ${st.activeTab === t.id ? 'active' : ''}"
                    onclick="ksRapatSwitchTab('${t.id}')">
                    <span>${t.label}</span>
                    ${t.badge ? `<em class="ks-gtk-tab-badge ${t.badge.startsWith('Tahap') ? 'is-soon' : ''}">${t.badge}</em>` : ''}
                </button>
            `).join('')}
        </nav>

        <div id="ks-rapat-tab-panel">
            ${tabHTML}
        </div>

        <div id="ks-rapat-modal-root"></div>
    `;
}

function ksRapatBuildUpcomingHTML(icon, title, tahapLabel, desc) {
    return `
        <section class="ks-placeholder-card">
            <div class="ks-ph-header">
                <div class="ks-ph-icon" style="background:#d1fae5; color:#047857;">${icon}</div>
                <div class="ks-ph-meta">
                    <div class="ks-ph-badges">
                        <span class="ks-dev-pill">⏳ Siap Diaktifkan pada ${rpEsc(tahapLabel)}</span>
                    </div>
                    <h2>${rpEsc(title)}</h2>
                    <p>${rpEsc(desc)}</p>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 4. SUB-TAB 1: KALENDER KEGIATAN SEKOLAH (GRID VISUAL BULANAN)
// =========================================================
function rpBuildMonthCalendarItemsMap(store, year, monthIdx, st) {
    const map = new Map(); // 'YYYY-MM-DD' -> [{ type: 'event'|'meeting'|'agenda', id, title, time, sub, colorCls, raw }]
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();
    const firstStr = `${year}-${String(monthIdx + 1).padStart(2, '0')}-01`;
    const lastStr = `${year}-${String(monthIdx + 1).padStart(2, '0')}-${String(daysInMonth).padStart(2, '0')}`;

    const pushDay = (dStr, item) => {
        if (!map.has(dStr)) map.set(dStr, []);
        map.get(dStr).push(item);
    };

    // 1. Lapisan Kegiatan Sekolah (mendukung rentang multi-hari)
    if (st.showLayerEvent) {
        (store.events || []).forEach(ev => {
            const s = ev.tanggalMulai;
            const e = ev.tanggalSelesai || ev.tanggalMulai;
            if (!s || e < firstStr || s > lastStr) return;
            const startD = s < firstStr ? firstStr : s;
            const endD = e > lastStr ? lastStr : e;
            const cur = rpParseDate(startD);
            const endDt = rpParseDate(endD);
            if (!cur || !endDt) return;
            while (cur <= endDt) {
                const key = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
                pushDay(key, {
                    type: 'event',
                    id: ev.id,
                    title: ev.judul,
                    time: ev.jamMulai ? `${ev.jamMulai}${ev.jamSelesai ? '–' + ev.jamSelesai : ''}` : 'Seharian',
                    sub: `${ev.kategori}${ev.lokasi ? ' • ' + ev.lokasi : ''}`,
                    cls: 'cal-ev',
                    raw: ev
                });
                cur.setDate(cur.getDate() + 1);
            }
        });
    }

    // 2. Lapisan Jadwal Rapat
    if (st.showLayerMeeting) {
        (store.meetings || []).forEach(mt => {
            if (!mt.tanggal || mt.tanggal < firstStr || mt.tanggal > lastStr || mt.status === 'dibatalkan') return;
            pushDay(mt.tanggal, {
                type: 'meeting',
                id: mt.id,
                title: (mt.isDadakan ? '⚡ ' : '') + mt.judul,
                time: mt.jamMulai ? `${mt.jamMulai}${mt.jamSelesai ? '–' + mt.jamSelesai : ''}` : '',
                sub: `${mt.kategori}${mt.lokasi ? ' • ' + mt.lokasi : ''}`,
                cls: mt.isDadakan ? 'cal-mt-fast' : 'cal-mt',
                raw: mt
            });
        });
    }

    // 3. Lapisan Agenda Kepala Sekolah
    if (st.showLayerAgenda) {
        (store.kepsekAgendas || []).forEach(ag => {
            if (!ag.tanggal || ag.tanggal < firstStr || ag.tanggal > lastStr) return;
            pushDay(ag.tanggal, {
                type: 'agenda',
                id: ag.id,
                title: ag.judul,
                time: ag.jamMulai ? `${ag.jamMulai}${ag.jamSelesai ? '–' + ag.jamSelesai : ''}` : '',
                sub: `${ag.kategori}${ag.lokasi ? ' • ' + ag.lokasi : ''}`,
                cls: 'cal-ag',
                raw: ag
            });
        });
    }

    return map;
}

function ksRapatBuildTabKalenderHTML(sess, ctx, store) {
    const st = window._ksRapatState;
    const year = st.calYear;
    const month = st.calMonth;
    const today = rpTodayStr();

    if (!st.selectedDate) st.selectedDate = today;

    const firstDateObj = new Date(year, month, 1);
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const startWeekday = (firstDateObj.getDay() + 6) % 7; // 0 = Senin .. 6 = Minggu

    const itemsByDay = rpBuildMonthCalendarItemsMap(store, year, month, st);

    // Bangun daftar sel kalender (Senin–Minggu)
    const cells = [];
    for (let i = 0; i < startWeekday; i++) {
        cells.push({ empty: true });
    }
    for (let day = 1; day <= daysInMonth; day++) {
        const dStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        cells.push({
            empty: false,
            day,
            dStr,
            isToday: dStr === today,
            isSelected: dStr === st.selectedDate,
            items: itemsByDay.get(dStr) || []
        });
    }
    while (cells.length % 7 !== 0) {
        cells.push({ empty: true });
    }

    // Item pada tanggal terpilih (untuk panel inspektor)
    const selItems = (() => {
        const d = st.selectedDate;
        const out = [];
        (store.events || []).forEach(ev => {
            const s = ev.tanggalMulai;
            const e = ev.tanggalSelesai || ev.tanggalMulai;
            if (s && d >= s && d <= e) out.push({ type: 'event', id: ev.id, title: ev.judul, time: ev.jamMulai ? `${ev.jamMulai}${ev.jamSelesai ? '–' + ev.jamSelesai : ''}` : 'Seharian', sub: `${ev.kategori}${ev.lokasi ? ' • ' + ev.lokasi : ''}`, cls: 'cal-ev', raw: ev });
        });
        (store.meetings || []).forEach(mt => {
            if (mt.tanggal === d) out.push({ type: 'meeting', id: mt.id, title: (mt.isDadakan ? '⚡ ' : '') + mt.judul, time: mt.jamMulai ? `${mt.jamMulai}${mt.jamSelesai ? '–' + mt.jamSelesai : ''}` : '', sub: `${mt.kategori}${mt.lokasi ? ' • ' + mt.lokasi : ''}`, cls: mt.isDadakan ? 'cal-mt-fast' : 'cal-mt', raw: mt });
        });
        (store.kepsekAgendas || []).forEach(ag => {
            if (ag.tanggal === d) out.push({ type: 'agenda', id: ag.id, title: ag.judul, time: ag.jamMulai ? `${ag.jamMulai}${ag.jamSelesai ? '–' + ag.jamSelesai : ''}` : '', sub: `${ag.kategori}${ag.lokasi ? ' • ' + ag.lokasi : ''}`, cls: 'cal-ag', raw: ag });
        });
        return out;
    })();

    // Daftar gabungan sebulan penuh untuk tampilan ringkas & cetak hemat tinta
    const monthPrefix = `${year}-${String(month + 1).padStart(2, '0')}`;
    const monthEvents = (store.events || [])
        .filter(e => (e.tanggalMulai || '').startsWith(monthPrefix) || (e.tanggalSelesai || '').startsWith(monthPrefix))
        .sort((a, b) => String(a.tanggalMulai).localeCompare(String(b.tanggalMulai)));
    const monthMeetings = (store.meetings || [])
        .filter(m => (m.tanggal || '').startsWith(monthPrefix) && m.status !== 'dibatalkan')
        .sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)) || String(a.jamMulai).localeCompare(String(b.jamMulai)));
    const monthAgendas = (store.kepsekAgendas || [])
        .filter(a => (a.tanggal || '').startsWith(monthPrefix))
        .sort((a, b) => String(a.tanggal).localeCompare(String(b.tanggal)) || String(a.jamMulai).localeCompare(String(b.jamMulai)));

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    return `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📅 Kalender Kegiatan Sekolah — ${KS_RAPAT_MONTH_NAMES[month]} ${year}</h3>
                    </div>
                    <p>Klik tanggal mana saja untuk melihat seluruh kegiatan, jadwal rapat, dan agenda Kepala Sekolah pada hari tersebut.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-primary" onclick="ksRapatBukaModalEvent('', '${rpEsc(st.selectedDate)}')">
                        + Tambah Kegiatan Sekolah
                    </button>
                    <button type="button" class="ks-btn-outline" onclick="window.print()">
                        🖨️ Cetak Kalender Bulanan
                    </button>
                </div>
            </div>

            <!-- Kontrol Navigasi Bulan & Toggle 3 Lapisan Warna -->
            <div class="ks-rp63-cal-toolbar">
                <div style="display:flex; align-items:center; gap:6px;">
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="ksRapatNavMonth(-1)">◀ Sebelumnya</button>
                    <strong class="ks-rp63-cal-month-lbl">${KS_RAPAT_MONTH_NAMES[month]} ${year}</strong>
                    <button type="button" class="btn-sm btn-soft-neutral" onclick="ksRapatNavMonth(1)">Berikutnya ▶</button>
                    <button type="button" class="btn-sm btn-soft-primary" onclick="ksRapatJumpToday()">Hari Ini</button>
                </div>

                <div class="ks-rp63-layer-toggles">
                    <button type="button" class="ks-rp63-layer-btn ${st.showLayerEvent ? 'active ly-ev' : ''}" onclick="ksRapatToggleLayer('showLayerEvent')">
                        🟢 Kegiatan (${monthEvents.length})
                    </button>
                    <button type="button" class="ks-rp63-layer-btn ${st.showLayerMeeting ? 'active ly-mt' : ''}" onclick="ksRapatToggleLayer('showLayerMeeting')">
                        🔵 Rapat (${monthMeetings.length})
                    </button>
                    <button type="button" class="ks-rp63-layer-btn ${st.showLayerAgenda ? 'active ly-ag' : ''}" onclick="ksRapatToggleLayer('showLayerAgenda')">
                        🟣 Agenda Kepsek (${monthAgendas.length})
                    </button>
                </div>
            </div>

            <!-- Layout Kalender Kiri + Inspektor Hari Terpilih Kanan -->
            <div class="ks-rp63-cal-layout">
                <div class="ks-rp63-cal-grid-wrap">
                    <div class="ks-rp63-cal-weekdays">
                        <span>Sen</span><span>Sel</span><span>Rab</span><span>Kam</span><span>Jum</span><span>Sab</span><span style="color:#dc2626;">Min</span>
                    </div>
                    <div class="ks-rp63-cal-grid">
                        ${cells.map(c => {
                            if (c.empty) return `<div class="ks-rp63-cal-cell is-empty"></div>`;
                            const shown = c.items.slice(0, 3);
                            const extra = c.items.length - shown.length;
                            return `
                                <div class="ks-rp63-cal-cell ${c.isToday ? 'is-today' : ''} ${c.isSelected ? 'is-selected' : ''}"
                                    onclick="ksRapatSelectDate('${c.dStr}')">
                                    <div class="ks-rp63-cal-num">
                                        <span>${c.day}</span>
                                        ${c.isToday ? '<em>Hari Ini</em>' : ''}
                                    </div>
                                    <div class="ks-rp63-cal-dots">
                                        ${shown.map(it => `
                                            <div class="ks-rp63-cal-chip ${it.cls}" title="${rpEsc(it.title)}">
                                                ${rpEsc(it.title)}
                                            </div>
                                        `).join('')}
                                        ${extra > 0 ? `<div class="ks-rp63-cal-more">+${extra} lagi</div>` : ''}
                                    </div>
                                </div>
                            `;
                        }).join('')}
                    </div>
                </div>

                <!-- Panel Inspektor Tanggal Terpilih -->
                <aside class="ks-rp63-day-inspector">
                    <div class="ks-rp63-di-head">
                        <span class="ks-group-chip">📌 Rincian Tanggal Terpilih</span>
                        <h4>${rpEsc(rpFormatTanggal(st.selectedDate))}</h4>
                    </div>

                    <div class="ks-rp63-di-quick">
                        <button type="button" class="btn-sm btn-soft-success" onclick="ksRapatBukaModalEvent('', '${rpEsc(st.selectedDate)}')">+ Kegiatan</button>
                        <button type="button" class="btn-sm btn-soft-primary" onclick="ksRapatBukaModalRapat('', false, '${rpEsc(st.selectedDate)}')">+ Rapat</button>
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="ksRapatBukaModalAgenda('', '${rpEsc(st.selectedDate)}')">+ Agenda</button>
                    </div>

                    ${selItems.length === 0 ? `
                        <div class="ks-pf-empty-box" style="padding:20px 12px; margin-top:10px;">
                            Belum ada kegiatan, rapat, atau agenda Kepala Sekolah pada tanggal ini.
                        </div>
                    ` : `
                        <div class="ks-rp63-di-list">
                            ${selItems.map(it => `
                                <div class="ks-rp63-di-item ${it.cls}">
                                    <div style="display:flex; justify-content:space-between; gap:6px; align-items:flex-start;">
                                        <span class="ks-rp63-di-type">
                                            ${it.type === 'event' ? '🟢 Kegiatan' : (it.type === 'meeting' ? '🔵 Rapat' : '🟣 Agenda Kepsek')}
                                        </span>
                                        ${it.time ? `<small style="color:#475569; font-weight:700;">🕒 ${rpEsc(it.time)}</small>` : ''}
                                    </div>
                                    <strong>${rpEsc(it.title)}</strong>
                                    <div class="siswa-cell-sub">${rpEsc(it.sub)}</div>
                                    <div class="ks-rp63-di-acts">
                                        ${it.type === 'event' ? `
                                            <button type="button" class="btn-sm btn-soft-primary" onclick="ksRapatBukaModalEvent('${rpEsc(it.id)}', '')">✏️ Edit</button>
                                            <button type="button" class="ks-icon-btn ks-icon-del" onclick="ksRapatHapusEvent('${rpEsc(it.id)}')">🗑️</button>
                                        ` : (it.type === 'meeting' ? `
                                            <button type="button" class="btn-sm btn-soft-primary" onclick="ksRapatBukaModalRapat('${rpEsc(it.id)}', false)">✏️ Edit</button>
                                            <button type="button" class="btn-sm btn-soft-success" onclick="ksRapatBukaRuangDariDaftar('${rpEsc(it.id)}')">📝 Ruang Rapat</button>
                                        ` : `
                                            <button type="button" class="btn-sm btn-soft-primary" onclick="ksRapatBukaModalAgenda('${rpEsc(it.id)}', '')">✏️ Edit</button>
                                            <button type="button" class="ks-icon-btn ks-icon-del" onclick="ksRapatHapusAgenda('${rpEsc(it.id)}')">🗑️</button>
                                        `)}
                                    </div>
                                </div>
                            `).join('')}
                        </div>
                    `}
                </aside>
            </div>
        </section>

        <!-- Daftar Kegiatan Sekolah Bulan Ini (Tabel Layar) -->
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:10px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row"><h3>📋 Daftar Kegiatan Sekolah — ${KS_RAPAT_MONTH_NAMES[month]} ${year} (${monthEvents.length})</h3></div>
                    <p>Kegiatan resmi sekolah yang dijadwalkan sepanjang bulan ini.</p>
                </div>
            </div>
            ${monthEvents.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:20px;">
                    Belum ada kegiatan sekolah tercatat pada bulan ${KS_RAPAT_MONTH_NAMES[month]} ${year}. Klik <strong>+ Tambah Kegiatan Sekolah</strong> untuk menambahkan.
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:36px;" class="col-center">No</th>
                                <th style="width:140px;">Tanggal & Jam</th>
                                <th>Nama Kegiatan & Kategori</th>
                                <th style="width:145px;">Lokasi & PIC</th>
                                <th style="width:125px;" class="col-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${monthEvents.map((ev, i) => `
                                <tr>
                                    <td class="col-center">${i + 1}</td>
                                    <td>
                                        <strong>${rpEsc(rpFormatTanggal(ev.tanggalMulai))}</strong>
                                        ${ev.tanggalSelesai && ev.tanggalSelesai !== ev.tanggalMulai ? `<div class="siswa-cell-sub">s.d. ${rpEsc(rpFormatTanggal(ev.tanggalSelesai))}</div>` : ''}
                                        ${ev.jamMulai ? `<div class="siswa-cell-sub">🕒 ${rpEsc(ev.jamMulai)}${ev.jamSelesai ? '–' + rpEsc(ev.jamSelesai) : ''}</div>` : ''}
                                    </td>
                                    <td>
                                        <strong>${rpEsc(ev.judul)}</strong>
                                        <div class="siswa-cell-sub"><span class="ks-group-chip" style="padding:1px 6px;">${rpEsc(ev.kategori)}</span></div>
                                        ${ev.deskripsi ? `<div class="siswa-cell-sub" style="margin-top:2px;">${rpEsc(ev.deskripsi)}</div>` : ''}
                                    </td>
                                    <td>
                                        <div>${rpEsc(ev.lokasi || 'Lingkungan Sekolah')}</div>
                                        ${ev.picNama ? `<div class="siswa-cell-sub">PIC: <strong>${rpEsc(ev.picNama)}</strong></div>` : ''}
                                    </td>
                                    <td class="col-center">
                                        <div style="display:inline-flex; gap:5px;">
                                            <button type="button" class="btn-sm btn-soft-primary" onclick="ksRapatBukaModalEvent('${rpEsc(ev.id)}', '')">✏️ Edit</button>
                                            <button type="button" class="ks-icon-btn ks-icon-del" onclick="ksRapatHapusEvent('${rpEsc(ev.id)}')">🗑️</button>
                                        </div>
                                    </td>
                                </tr>
                            `).join('')}
                        </tbody>
                    </table>
                </div>
            `}
        </section>

        <!-- LEMBAR CETAK KALENDER & AGENDA BULANAN (HEMAT TINTA) -->
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>KALENDER KEGIATAN, JADWAL RAPAT & AGENDA SEKOLAH</h1>
            <h2>${rpEsc(ctx.school.nama)} (NPSN: ${rpEsc(ctx.school.npsn)})</h2>
            <p>Bulan: <strong>${KS_RAPAT_MONTH_NAMES[month]} ${year}</strong> • Kegiatan: ${monthEvents.length} • Rapat: ${monthMeetings.length} • Agenda Kepsek: ${monthAgendas.length}</p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <h4 style="margin:0 0 6px;">I. Kegiatan Sekolah (${monthEvents.length})</h4>
            <table class="data-table" style="margin-bottom:13px;">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th style="width:125px;">Tanggal</th>
                        <th>Nama Kegiatan & Kategori</th>
                        <th style="width:120px;">Lokasi</th>
                        <th style="width:115px;">Penanggung Jawab</th>
                    </tr>
                </thead>
                <tbody>
                    ${monthEvents.length === 0 ? `<tr><td colspan="5" class="col-center">Tidak ada kegiatan terjadwal bulan ini.</td></tr>` : monthEvents.map((e, i) => `
                        <tr>
                            <td class="col-center">${i + 1}</td>
                            <td>${rpEsc(rpFormatTanggal(e.tanggalMulai))}${e.tanggalSelesai && e.tanggalSelesai !== e.tanggalMulai ? ' – ' + rpEsc(rpFormatTanggal(e.tanggalSelesai)) : ''}</td>
                            <td><strong>${rpEsc(e.judul)}</strong><br><small>${rpEsc(e.kategori)}</small></td>
                            <td>${rpEsc(e.lokasi || '-')}</td>
                            <td>${rpEsc(e.picNama || '-')}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <h4 style="margin:0 0 6px;">II. Jadwal Rapat (${monthMeetings.length}) & Agenda Kepala Sekolah (${monthAgendas.length})</h4>
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th style="width:82px;">Jenis</th>
                        <th style="width:115px;">Tanggal & Jam</th>
                        <th>Judul Rapat / Agenda</th>
                        <th style="width:125px;">Lokasi / Pihak</th>
                    </tr>
                </thead>
                <tbody>
                    ${(monthMeetings.length + monthAgendas.length) === 0 ? `<tr><td colspan="5" class="col-center">Tidak ada rapat maupun agenda Kepala Sekolah bulan ini.</td></tr>` : [
                        ...monthMeetings.map(m => ({ jenis: m.isDadakan ? 'Rapat Dadakan' : 'Rapat', tgl: m.tanggal, jam: `${m.jamMulai}${m.jamSelesai ? '–' + m.jamSelesai : ''}`, judul: m.judul, sub: m.kategori, lok: m.lokasi })),
                        ...monthAgendas.map(a => ({ jenis: 'Agenda Kepsek', tgl: a.tanggal, jam: `${a.jamMulai}${a.jamSelesai ? '–' + a.jamSelesai : ''}`, judul: a.judul, sub: a.kategori, lok: a.lokasi || a.pihakTerkait }))
                    ].sort((a, b) => String(a.tgl).localeCompare(String(b.tgl))).map((r, i) => `
                        <tr>
                            <td class="col-center">${i + 1}</td>
                            <td><strong>${rpEsc(r.jenis)}</strong></td>
                            <td>${rpEsc(rpFormatTanggal(r.tgl))}<br><small>${rpEsc(r.jam)}</small></td>
                            <td><strong>${rpEsc(r.judul)}</strong><br><small>${rpEsc(r.sub)}</small></td>
                            <td>${rpEsc(r.lok || '-')}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Mengetahui,<br>Kepala ${rpEsc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${rpEsc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 5. SUB-TAB 2: JADWAL RAPAT & AGENDA KEPALA SEKOLAH
// =========================================================
function ksRapatBuildTabJadwalHTML(sess, ctx, store) {
    const st = window._ksRapatState;
    const meetings = [...(store.meetings || [])].sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.jamMulai || '').localeCompare(String(a.jamMulai || '')));
    const agendas = [...(store.kepsekAgendas || [])].sort((a, b) => String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.jamMulai || '').localeCompare(String(a.jamMulai || '')));

    const switcherHTML = `
        <div class="ks-pd42-subpills no-print" role="tablist">
            <button type="button" class="ks-pd42-pill ${st.subSection === 'rapat' ? 'active' : ''}"
                onclick="ksRapatSetSubSection('rapat')">
                🗓️ Jadwal Rapat Sekolah (${meetings.length})
            </button>
            <button type="button" class="ks-pd42-pill ${st.subSection === 'agenda' ? 'active' : ''}"
                onclick="ksRapatSetSubSection('agenda')">
                📌 Agenda Kepala Sekolah (${agendas.length})
            </button>
        </div>
    `;

    if (st.subSection === 'agenda') {
        return switcherHTML + rpBuildAgendaKepsekSectionHTML(sess, ctx, store, agendas, meetings);
    }
    return switcherHTML + rpBuildJadwalRapatSectionHTML(sess, ctx, store, meetings, agendas);
}

function rpBuildJadwalRapatSectionHTML(sess, ctx, store, meetings, agendas) {
    const st = window._ksRapatState;
    const staffList = ksRapatGetStaffOptions(ctx);
    const totalGuru = staffList.length;
    const q = (st.rapatSearch || '').trim().toLowerCase();

    const filtered = meetings.filter(m => {
        if (st.rapatFilterStatus !== 'all' && m.status !== st.rapatFilterStatus) return false;
        if (st.rapatFilterKat !== 'all' && m.kategori !== st.rapatFilterKat) return false;
        if (q) {
            const hay = `${m.judul} ${m.kategori} ${m.lokasi} ${m.pimpinan} ${m.notulisNama || ''} ${m.agendaBahasan || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🗓️ Daftar Jadwal Rapat Sekolah (${filtered.length})</h3>
                        <span class="ks-pf-lock-badge is-locked">🔄 Sinkron Link Presensi Guru & Link Notulis</span>
                    </div>
                    <p>Setiap rapat otomatis menghasilkan link presensi 1-klik untuk dibagikan ke grup WhatsApp guru dan ruang notulen terpadu.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-outline" style="border-color:#f59e0b; color:#b45309; background:#fffbeb;" onclick="ksRapatBukaModalRapat('', true)">
                        ⚡ + Rapat Dadakan
                    </button>
                    <button type="button" class="ks-btn-primary" onclick="ksRapatBukaModalRapat('', false)">
                        + Jadwalkan Rapat
                    </button>
                    <button type="button" class="ks-btn-outline" onclick="window.print()">
                        🖨️ Cetak Jadwal
                    </button>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-rp63-rsearch"
                    placeholder="🔍 Cari judul rapat, kategori, lokasi, notulis, atau pokok bahasan..."
                    value="${rpEsc(st.rapatSearch)}"
                    oninput="ksRapatSetFilter('rapatSearch', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksRapatSetFilter('rapatFilterKat', this.value)">
                    <option value="all" ${st.rapatFilterKat === 'all' ? 'selected' : ''}>Semua Kategori Rapat</option>
                    ${KS_RAPAT_KATEGORI.map(k => `<option value="${rpEsc(k)}" ${st.rapatFilterKat === k ? 'selected' : ''}>${rpEsc(k)}</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:170px;" onchange="ksRapatSetFilter('rapatFilterStatus', this.value)">
                    <option value="all" ${st.rapatFilterStatus === 'all' ? 'selected' : ''}>Semua Status</option>
                    ${Object.values(KS_RAPAT_STATUS).map(ms => `<option value="${ms.code}" ${st.rapatFilterStatus === ms.code ? 'selected' : ''}>${ms.ico} ${ms.label}</option>`).join('')}
                </select>
            </div>

            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:28px;">
                    ${meetings.length === 0
                        ? 'Belum ada jadwal rapat tercatat. Klik <strong>+ Jadwalkan Rapat</strong> atau <strong>⚡ + Rapat Dadakan</strong> untuk langsung memulai.'
                        : 'Tidak ada jadwal rapat yang cocok dengan filter pencarian Anda.'}
                </div>
            ` : `
                <div class="ks-mv54-finding-stack">
                    ${filtered.map(m => {
                        const stM = KS_RAPAT_STATUS[m.status] || KS_RAPAT_STATUS.terjadwal;
                        const att = ksRapatCountAttended(m);
                        const conflicts = ksRapatCheckConflictForMeeting(m, agendas);
                        const linkHadir = ksRapatBuildPortalUrl(ctx.school.id, 'hadir', m.id);
                        const waText = encodeURIComponent(
                            `Assalamualaikum/Salam Bapak/Ibu Guru ${ctx.school.nama},\n\n` +
                            `Mengundang Bapak/Ibu untuk mengikuti ${m.isDadakan ? '⚡ RAPAT DADAKAN' : 'Rapat Sekolah'}:\n` +
                            `📌 Acara: ${m.judul}\n` +
                            `📅 Tanggal: ${rpFormatTanggal(m.tanggal)}\n` +
                            `🕒 Pukul: ${m.jamMulai}${m.jamSelesai ? ' – ' + m.jamSelesai : ''} WITA\n` +
                            `📍 Tempat: ${m.lokasi || 'Ruang Guru'}\n\n` +
                            `Silakan klik tautan berikut untuk Presensi Hadir (login akun guru):\n${linkHadir}`
                        );
                        const decCount = Array.isArray(m.decisions) ? m.decisions.length : 0;
                        const rtlCount = Array.isArray(m.followUps) ? m.followUps.length : 0;

                        return `
                            <article class="ks-rp63-card st-${stM.code} ${m.isDadakan ? 'is-fast' : ''}">
                                <div class="ks-pk49-card-head" style="margin-bottom:8px;">
                                    <div>
                                        <div class="ks-gtk-name-row">
                                            <span class="ks-rp63-st-pill ${stM.cls}">${stM.ico} ${stM.label}</span>
                                            ${m.isDadakan ? `<span class="ks-pk49-prio-pill">⚡ Rapat Dadakan</span>` : ''}
                                            <span class="ks-group-chip">${rpEsc(m.kategori)}</span>
                                            ${conflicts.length > 0 ? `<span class="ks-sp55-alert-chip">⚠️ Beririsan Agenda Kepsek (${rpEsc(conflicts[0].judul)})</span>` : ''}
                                        </div>
                                        <h4 style="margin:7px 0 3px; font-size:1rem; color:#0f172a;">${rpEsc(m.judul)}</h4>
                                        <div class="ks-gtk-subline">
                                            <span>📅 <strong>${rpEsc(rpFormatTanggal(m.tanggal))}</strong></span>
                                            <span>• 🕒 ${rpEsc(m.jamMulai)}${m.jamSelesai ? ' – ' + rpEsc(m.jamSelesai) : ''}</span>
                                            <span>• 📍 ${rpEsc(m.lokasi || 'Ruang Guru')}</span>
                                            <span>• Pimpinan: <strong>${rpEsc(m.pimpinan || syncedKepsek.nama)}</strong></span>
                                            ${m.notulisNama ? `<span>• Notulis: <strong>${rpEsc(m.notulisNama)}</strong></span>` : ''}
                                        </div>
                                    </div>

                                    <div style="text-align:right; flex-shrink:0;">
                                        <div class="siswa-cell-sub">Kehadiran</div>
                                        <strong style="font-size:1.05rem; color:#059669;">${att.total}${totalGuru > 0 ? ' / ' + totalGuru : ''} Hadir</strong>
                                        <div class="siswa-cell-sub">${decCount} keputusan • ${rtlCount} RTL</div>
                                    </div>
                                </div>

                                ${m.agendaBahasan ? `<p class="ks-sp55-note" style="margin-bottom:8px;">📋 <strong>Pokok Bahasan:</strong> ${rpEsc(m.agendaBahasan)}</p>` : ''}

                                <div class="ks-gtk-card-foot" style="margin-top:8px;">
                                    <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="ksRapatSalinTeks('${encodeURIComponent(linkHadir)}', 'Link Hadir ${rpEsc(m.judul)}')">
                                            📋 Salin Link Hadir
                                        </button>
                                        <a class="btn-sm btn-soft-success" style="text-decoration:none;"
                                            href="https://wa.me/?text=${waText}" target="_blank" rel="noopener">
                                            💬 Undangan WA
                                        </a>
                                        <select class="form-control ks-sp56-quick-st" title="Ubah Status Cepat"
                                            onchange="ksRapatUbahStatusCepat('${rpEsc(m.id)}', this.value)">
                                            ${Object.values(KS_RAPAT_STATUS).map(opt => `<option value="${opt.code}" ${m.status === opt.code ? 'selected' : ''}>Status: ${opt.ico} ${opt.label}</option>`).join('')}
                                        </select>
                                    </div>

                                    <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
                                        <button type="button" class="ks-btn-primary" style="padding:6px 12px; font-size:0.78rem;"
                                            onclick="ksRapatBukaRuangDariDaftar('${rpEsc(m.id)}')">
                                            📝 Ruang Rapat
                                        </button>
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="ksRapatBukaModalRapat('${rpEsc(m.id)}', false)">✏️ Edit</button>
                                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus Rapat"
                                            onclick="ksRapatHapusRapat('${rpEsc(m.id)}')">🗑️</button>
                                    </div>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>

        <!-- LEMBAR CETAK DAFTAR JADWAL RAPAT (HEMAT TINTA) -->
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>DAFTAR JADWAL RAPAT SEKOLAH</h1>
            <h2>${rpEsc(ctx.school.nama)} (NPSN: ${rpEsc(ctx.school.npsn)})</h2>
            <p>Total Rapat Tercatat: ${filtered.length} • Dicetak pada ${rpEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th style="width:110px;">Tanggal & Jam</th>
                        <th>Judul Rapat & Pokok Bahasan</th>
                        <th style="width:110px;">Lokasi</th>
                        <th style="width:115px;">Pimpinan / Notulis</th>
                        <th style="width:82px;" class="col-center">Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.length === 0 ? `<tr><td colspan="6" class="col-center">Belum ada jadwal rapat.</td></tr>` : filtered.map((m, i) => `
                        <tr>
                            <td class="col-center">${i + 1}</td>
                            <td><strong>${rpEsc(rpFormatTanggal(m.tanggal))}</strong><br><small>${rpEsc(m.jamMulai)}${m.jamSelesai ? '–' + rpEsc(m.jamSelesai) : ''}</small></td>
                            <td><strong>${m.isDadakan ? '[DADAKAN] ' : ''}${rpEsc(m.judul)}</strong><br><small>${rpEsc(m.agendaBahasan || m.kategori)}</small></td>
                            <td>${rpEsc(m.lokasi || '-')}</td>
                            <td><small>${rpEsc(m.pimpinan || '-')}<br>Not: ${rpEsc(m.notulisNama || '-')}</small></td>
                            <td class="col-center"><strong>${rpEsc((KS_RAPAT_STATUS[m.status] || KS_RAPAT_STATUS.terjadwal).label)}</strong></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Mengetahui,<br>Kepala ${rpEsc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${rpEsc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;
}

function rpBuildAgendaKepsekSectionHTML(sess, ctx, store, agendas, meetings) {
    const st = window._ksRapatState;
    const q = (st.agendaSearch || '').trim().toLowerCase();

    const filtered = agendas.filter(a => {
        if (st.agendaFilterStatus !== 'all' && a.status !== st.agendaFilterStatus) return false;
        if (q) {
            const hay = `${a.judul} ${a.kategori} ${a.lokasi || ''} ${a.pihakTerkait || ''} ${a.catatan || ''}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    return `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📌 Buku Agenda Kepala Sekolah (${filtered.length})</h3>
                        <span class="ks-pf-lock-badge is-locked">Dapat Diisi Kepsek maupun Guru/Sekretaris via Link Terpisah</span>
                    </div>
                    <p>Mencatat jadwal dinas luar, kunjungan pengawas, KKKS, maupun agenda pimpinan lainnya beserta deteksi bentrok otomatis terhadap jadwal rapat sekolah.</p>
                </div>
                <div style="display:flex; gap:8px; flex-wrap:wrap;">
                    <button type="button" class="ks-btn-primary" onclick="ksRapatBukaModalAgenda('', '')">
                        + Tambah Agenda Kepsek
                    </button>
                    <button type="button" class="ks-btn-outline" onclick="window.print()">
                        🖨️ Cetak Agenda Kepsek
                    </button>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:13px;">
                <input type="text" class="form-control ks-gtk-search ks-rp63-asearch"
                    placeholder="🔍 Cari agenda Kepala Sekolah, lokasi, instansi/pihak terkait, atau catatan..."
                    value="${rpEsc(st.agendaSearch)}"
                    oninput="ksRapatSetFilter('agendaSearch', this.value)">

                <select class="form-control ks-gtk-sel" style="max-width:185px;" onchange="ksRapatSetFilter('agendaFilterStatus', this.value)">
                    <option value="all" ${st.agendaFilterStatus === 'all' ? 'selected' : ''}>Semua Status</option>
                    <option value="terjadwal" ${st.agendaFilterStatus === 'terjadwal' ? 'selected' : ''}>🗓️ Terjadwal</option>
                    <option value="selesai" ${st.agendaFilterStatus === 'selesai' ? 'selected' : ''}>✅ Selesai</option>
                    <option value="ditunda" ${st.agendaFilterStatus === 'ditunda' ? 'selected' : ''}>⏳ Ditunda</option>
                </select>
            </div>

            ${filtered.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:28px;">
                    ${agendas.length === 0
                        ? 'Belum ada catatan Agenda Kepala Sekolah. Klik <strong>+ Tambah Agenda Kepsek</strong> untuk mencatat jadwal dinas, undangan Korwil/Dinas, atau agenda pimpinan lainnya.'
                        : 'Tidak ada agenda Kepala Sekolah yang cocok dengan filter pencarian Anda.'}
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:128px;">Tanggal & Jam</th>
                                <th style="min-width:215px;">Agenda & Kategori</th>
                                <th style="width:165px;">Lokasi & Pihak Terkait</th>
                                <th style="width:120px;" class="col-center">Status</th>
                                <th style="width:155px;" class="col-center">Aksi</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${filtered.map(a => {
                                const conflicts = ksRapatCheckConflictForAgenda(a, meetings);
                                const isDone = a.status === 'selesai';
                                return `
                                    <tr>
                                        <td>
                                            <strong>${rpEsc(rpFormatTanggal(a.tanggal))}</strong>
                                            <div class="siswa-cell-sub">🕒 ${rpEsc(a.jamMulai || '-')}${a.jamSelesai ? ' – ' + rpEsc(a.jamSelesai) : ''}</div>
                                        </td>
                                        <td>
                                            <strong>${rpEsc(a.judul)}</strong>
                                            <div class="siswa-cell-sub">
                                                <span class="ks-group-chip" style="padding:1px 6px;">${rpEsc(a.kategori)}</span>
                                                ${a.createdBy ? ` • Diisi: ${rpEsc(a.createdBy)}` : ''}
                                            </div>
                                            ${conflicts.length > 0 ? `<div class="ks-sp55-alert-chip" style="margin-top:4px;">⚠️ Bentrok Rapat: ${rpEsc(conflicts[0].judul)}</div>` : ''}
                                            ${a.catatan ? `<div class="siswa-cell-sub" style="margin-top:3px;">📝 ${rpEsc(a.catatan)}</div>` : ''}
                                        </td>
                                        <td>
                                            <strong>${rpEsc(a.lokasi || '-')}</strong>
                                            ${a.pihakTerkait ? `<div class="siswa-cell-sub">${rpEsc(a.pihakTerkait)}</div>` : ''}
                                        </td>
                                        <td class="col-center">
                                            <span class="ks-rp63-st-pill ${isDone ? 'rp63-st-done' : (a.status === 'ditunda' ? 'rp63-st-cncl' : 'rp63-st-plan')}">
                                                ${isDone ? '✅ Selesai' : (a.status === 'ditunda' ? '⏳ Ditunda' : '🗓️ Terjadwal')}
                                            </span>
                                        </td>
                                        <td class="col-center">
                                            <div style="display:inline-flex; gap:5px; flex-wrap:wrap; justify-content:center;">
                                                ${!isDone ? `
                                                    <button type="button" class="btn-sm btn-soft-success" title="Tandai Selesai"
                                                        onclick="ksRapatTandaiAgendaSelesai('${rpEsc(a.id)}')">✓</button>
                                                ` : ''}
                                                <button type="button" class="btn-sm btn-soft-primary"
                                                    onclick="ksRapatBukaModalAgenda('${rpEsc(a.id)}', '')">✏️ Edit</button>
                                                <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus"
                                                    onclick="ksRapatHapusAgenda('${rpEsc(a.id)}')">🗑️</button>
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

        <!-- LEMBAR CETAK AGENDA KEPALA SEKOLAH (HEMAT TINTA) -->
        <div class="ks-pf-print-head ks-pkg-print-only">
            <h1>BUKU AGENDA KEGIATAN KEPALA SEKOLAH</h1>
            <h2>${rpEsc(ctx.school.nama)} (NPSN: ${rpEsc(ctx.school.npsn)})</h2>
            <p>Total Agenda: ${filtered.length} • Dicetak pada ${rpEsc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <section class="ks-pkg-print-table-wrap ks-pkg-print-only">
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:28px;" class="col-center">No</th>
                        <th style="width:110px;">Tanggal & Jam</th>
                        <th>Agenda & Catatan</th>
                        <th style="width:125px;">Lokasi / Pihak</th>
                        <th style="width:82px;" class="col-center">Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${filtered.length === 0 ? `<tr><td colspan="5" class="col-center">Belum ada agenda Kepala Sekolah.</td></tr>` : filtered.map((a, i) => `
                        <tr>
                            <td class="col-center">${i + 1}</td>
                            <td><strong>${rpEsc(rpFormatTanggal(a.tanggal))}</strong><br><small>${rpEsc(a.jamMulai || '-')}${a.jamSelesai ? '–' + rpEsc(a.jamSelesai) : ''}</small></td>
                            <td><strong>${rpEsc(a.judul)}</strong><br><small>${rpEsc(a.kategori)}${a.catatan ? ' — ' + rpEsc(a.catatan) : ''}</small></td>
                            <td>${rpEsc(a.lokasi || '-')}<br><small>${rpEsc(a.pihakTerkait || '')}</small></td>
                            <td class="col-center"><strong>${rpEsc(a.status === 'selesai' ? 'Selesai' : (a.status === 'ditunda' ? 'Ditunda' : 'Terjadwal'))}</strong></td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            <div class="ks-pkg-print-sign">
                <div>
                    <p>Kepala ${rpEsc(ctx.school.nama)},</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${rpEsc(syncedKepsek.nama)}</strong>
                </div>
            </div>
        </section>
    `;
}

// =========================================================
// 6. MODAL KEGIATAN KALENDER, MODAL RAPAT (+ DADAKAN) & MODAL AGENDA
// =========================================================
function ksRapatTutupModal() {
    const root = document.getElementById('ks-rapat-modal-root') || document.getElementById('ks-rp65-ext-modal-root');
    if (root) root.innerHTML = '';
}
window.ksRapatTutupModal = ksRapatTutupModal;

function ksRapatBukaModalEvent(editId = '', preDate = '') {
    if (!window._ksRapatLastCtx) return;
    const { ctx } = window._ksRapatLastCtx;
    const store = ksRapatGetSchoolStore(ctx.school.id);
    const cur = editId ? (store.events || []).find(e => e.id === editId) : null;
    const staffList = ksRapatGetStaffOptions(ctx);
    const defTgl = cur?.tanggalMulai || preDate || window._ksRapatState.selectedDate || rpTodayStr();

    const root = document.getElementById('ks-rapat-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksRapatTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 580px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">KALENDER KEGIATAN SEKOLAH</span>
                        <h3>${cur ? '✏️ Edit Kegiatan Sekolah' : '📅 Tambah Kegiatan ke Kalender'}</h3>
                        <p>Otomatis tampil pada grid kalender bulanan (mendukung kegiatan satu hari maupun multi-hari).</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksRapatTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksRapatSimpanEvent(event, '${rpEsc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="rp63-ev-judul">Nama Kegiatan Sekolah *</label>
                                <input type="text" id="rp63-ev-judul" class="form-control" required autofocus
                                    placeholder="Contoh: Penanaman Pohon Sekolah Hijau / ANBK"
                                    value="${rpEsc(cur?.judul || '')}">
                            </div>
                            <div class="form-group">
                                <label for="rp63-ev-kat">Kategori Kegiatan *</label>
                                <select id="rp63-ev-kat" class="form-control" required>
                                    ${KS_RAPAT_EVENT_KATEGORI.map(k => `<option value="${rpEsc(k)}" ${(cur?.kategori || KS_RAPAT_EVENT_KATEGORI[0]) === k ? 'selected' : ''}>${rpEsc(k)}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="rp63-ev-tgl1">Tanggal Mulai *</label>
                                <input type="date" id="rp63-ev-tgl1" class="form-control" value="${rpEsc(defTgl)}" required>
                            </div>
                            <div class="form-group">
                                <label for="rp63-ev-tgl2">Tanggal Selesai (Opsional / Multi-Hari)</label>
                                <input type="date" id="rp63-ev-tgl2" class="form-control" value="${rpEsc(cur?.tanggalSelesai || defTgl)}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="rp63-ev-jam1">Jam Mulai (Opsional)</label>
                                <input type="time" id="rp63-ev-jam1" class="form-control" value="${rpEsc(cur?.jamMulai || '07:30')}">
                            </div>
                            <div class="form-group">
                                <label for="rp63-ev-jam2">Jam Selesai</label>
                                <input type="time" id="rp63-ev-jam2" class="form-control" value="${rpEsc(cur?.jamSelesai || '11:30')}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="rp63-ev-lok">Lokasi Kegiatan</label>
                                <input type="text" id="rp63-ev-lok" class="form-control" placeholder="Halaman Sekolah / Ruang Kelas" value="${rpEsc(cur?.lokasi || 'Lingkungan Sekolah')}">
                            </div>
                            <div class="form-group">
                                <label for="rp63-ev-pic">Koordinator / Penanggung Jawab</label>
                                <input type="text" id="rp63-ev-pic" class="form-control" list="rp63-staff-dl" placeholder="Nama koordinator" value="${rpEsc(cur?.picNama || '')}">
                                <datalist id="rp63-staff-dl">
                                    ${staffList.map(g => `<option value="${rpEsc(g.nama)}"></option>`).join('')}
                                </datalist>
                            </div>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label for="rp63-ev-desc">Deskripsi / Sasaran Kegiatan</label>
                            <textarea id="rp63-ev-desc" class="form-control" rows="2" placeholder="Keterangan singkat sasaran peserta didik, guru, atau perlengkapan...">${rpEsc(cur?.deskripsi || '')}</textarea>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksRapatTutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan ke Kalender</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksRapatSimpanEvent(event, editId) {
    event.preventDefault();
    if (!window._ksRapatLastCtx) return;
    const { sess, ctx } = window._ksRapatLastCtx;
    const store = ksRapatGetSchoolStore(ctx.school.id);

    const t1 = document.getElementById('rp63-ev-tgl1')?.value || rpTodayStr();
    let t2 = document.getElementById('rp63-ev-tgl2')?.value || t1;
    if (t2 < t1) t2 = t1;

    const idx = editId ? store.events.findIndex(e => e.id === editId) : -1;
    const existing = idx !== -1 ? store.events[idx] : null;

    const payload = {
        id:             existing?.id || ('rpev_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
        judul:          (document.getElementById('rp63-ev-judul')?.value || '').trim(),
        kategori:       document.getElementById('rp63-ev-kat')?.value || KS_RAPAT_EVENT_KATEGORI[0],
        tanggalMulai:   t1,
        tanggalSelesai: t2,
        jamMulai:       document.getElementById('rp63-ev-jam1')?.value || '',
        jamSelesai:     document.getElementById('rp63-ev-jam2')?.value || '',
        lokasi:         (document.getElementById('rp63-ev-lok')?.value || '').trim(),
        picNama:        (document.getElementById('rp63-ev-pic')?.value || '').trim(),
        deskripsi:      (document.getElementById('rp63-ev-desc')?.value || '').trim(),
        locked:         true,
        updatedAt:      new Date().toISOString()
    };

    if (idx !== -1) store.events[idx] = payload;
    else store.events.unshift(payload);

    ksRapatSaveSchoolStore(ctx.school.id, store);
    window._ksRapatState.selectedDate = t1;
    const dt = rpParseDate(t1);
    if (dt) {
        window._ksRapatState.calYear = dt.getFullYear();
        window._ksRapatState.calMonth = dt.getMonth();
    }

    ksRapatTutupModal();
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Simpan Kalender Kegiatan', 'Portal Kepala Sekolah', `${payload.judul} (${t1})`, sess);
    }
    if (typeof showToast === 'function') showToast(`📅 Kegiatan "${payload.judul}" disimpan ke Kalender Sekolah.`, 'success');
    ksRapatRefreshUI();
}

function ksRapatHapusEvent(evId) {
    if (!window._ksRapatLastCtx) return;
    if (!confirm('Hapus kegiatan ini dari Kalender Sekolah?')) return;
    const { ctx } = window._ksRapatLastCtx;
    const store = ksRapatGetSchoolStore(ctx.school.id);
    store.events = (store.events || []).filter(e => e.id !== evId);
    ksRapatSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') showToast('Kegiatan dihapus dari kalender.', 'info');
    ksRapatRefreshUI();
}

// Modal Jadwal Rapat & Mode Ekspres Rapat Dadakan (Bisa juga dipanggil dari Tahap 65 Link Notulis)
function ksRapatBukaModalRapat(editId = '', isDadakanMode = false, preDate = '', extOverride = null) {
    const baseCtx = extOverride || (window._ksRapatLastCtx ? {
        school: window._ksRapatLastCtx.ctx.school,
        classes: window._ksRapatLastCtx.ctx.classes,
        actorName: window._ksRapatLastCtx.sess?.nama || 'Kepala Sekolah',
        actorRole: 'Kepala Sekolah',
        modalRootId: 'ks-rapat-modal-root',
        refreshFn: () => ksRapatRefreshUI()
    } : null);
    if (!baseCtx) return;

    window._ksRapatModalOverride = extOverride || null;
    const store = ksRapatGetSchoolStore(baseCtx.school.id);
    const cur = editId ? (store.meetings || []).find(m => m.id === editId) : null;
    const staffList = ksRapatGetStaffOptions({ school: baseCtx.school, classes: baseCtx.classes });

    const isFast = cur ? Boolean(cur.isDadakan) : Boolean(isDadakanMode);
    const defTgl = cur?.tanggal || preDate || rpTodayStr();
    const defJam1 = cur?.jamMulai || (isFast ? rpNowTimeStr(0) : '13:00');
    const defJam2 = cur?.jamSelesai || (isFast ? rpNowTimeStr(60) : '14:30');
    const defKat = cur?.kategori || (isFast ? 'Rapat Dadakan / Darurat' : KS_RAPAT_KATEGORI[0]);
    const defStatus = cur?.status || (isFast ? 'berlangsung' : 'terjadwal');

    const kepsekName = (() => {
        try {
            if (typeof ksProfilGetData === 'function') {
                const pf = ksProfilGetData(baseCtx.school.id);
                if (pf?.identitas?.kepalaSekolah) return pf.identitas.kepalaSekolah;
            }
        } catch (e) {}
        return baseCtx.actorRole === 'Kepala Sekolah' ? baseCtx.actorName : 'Kepala Sekolah';
    })();

    const root = document.getElementById(baseCtx.modalRootId || 'ks-rapat-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksRapatTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 620px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:${isFast ? '#fef3c7' : '#e0f2fe'}; color:${isFast ? '#92400e' : '#0369a1'};">
                            ${isFast ? '⚡ MODE CEPAT RAPAT DADAKAN' : 'JADWAL RAPAT SEKOLAH'}
                        </span>
                        <h3>${cur ? '✏️ Edit Jadwal Rapat' : (isFast ? '⚡ Buat Jadwal Rapat Dadakan Sekarang' : '🗓️ Tambah Jadwal Rapat Baru')}</h3>
                        <p>Setelah disimpan, rapat langsung tampil di Kalender, Portal Presensi 1-Klik Guru, dan Ruang Notulis.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksRapatTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksRapatSimpanRapat(event, '${rpEsc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="rp63-mt-judul">Judul / Nama Rapat *</label>
                                <input type="text" id="rp63-mt-judul" class="form-control" required autofocus
                                    placeholder="Contoh: Rapat Hari Belajar Guru (HBG) / Evaluasi Mendadak"
                                    value="${rpEsc(cur?.judul || '')}">
                            </div>
                            <div class="form-group">
                                <label for="rp63-mt-kat">Kategori Rapat *</label>
                                <select id="rp63-mt-kat" class="form-control" required>
                                    ${KS_RAPAT_KATEGORI.map(k => `<option value="${rpEsc(k)}" ${defKat === k ? 'selected' : ''}>${rpEsc(k)}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="rp63-mt-tgl">Tanggal Rapat *</label>
                                <input type="date" id="rp63-mt-tgl" class="form-control" value="${rpEsc(defTgl)}" required>
                            </div>
                            <div class="form-group">
                                <label for="rp63-mt-jam1">Jam Mulai *</label>
                                <input type="time" id="rp63-mt-jam1" class="form-control" value="${rpEsc(defJam1)}" required>
                            </div>
                            <div class="form-group">
                                <label for="rp63-mt-jam2">Jam Selesai</label>
                                <input type="time" id="rp63-mt-jam2" class="form-control" value="${rpEsc(defJam2)}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="rp63-mt-lok">Lokasi / Ruang Rapat *</label>
                                <input type="text" id="rp63-mt-lok" class="form-control" value="${rpEsc(cur?.lokasi || 'Ruang Guru')}" required>
                            </div>
                            <div class="form-group">
                                <label for="rp63-mt-pimp">Pimpinan Rapat</label>
                                <input type="text" id="rp63-mt-pimp" class="form-control" value="${rpEsc(cur?.pimpinan || kepsekName)}">
                            </div>
                            <div class="form-group">
                                <label for="rp63-mt-notulis">Notulis / Sekretaris Rapat</label>
                                <select id="rp63-mt-notulis" class="form-control">
                                    <option value="">-- Ditentukan Saat Rapat --</option>
                                    ${staffList.map(g => `<option value="${rpEsc(g.id)}" data-nama="${rpEsc(g.nama)}" ${cur?.notulisUserId === g.id ? 'selected' : ''}>${rpEsc(g.nama)}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="rp63-mt-status">Status Rapat</label>
                                <select id="rp63-mt-status" class="form-control">
                                    ${Object.values(KS_RAPAT_STATUS).map(s => `<option value="${s.code}" ${defStatus === s.code ? 'selected' : ''}>${s.ico} ${s.label}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group" style="display:flex; align-items:flex-end;">
                                <label class="ks-pk49-prio-check" style="width:100%;">
                                    <input type="checkbox" id="rp63-mt-fast" ${isFast ? 'checked' : ''}>
                                    <span>⚡ Tandai sebagai <strong>Rapat Dadakan</strong></span>
                                </label>
                            </div>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label for="rp63-mt-bahas">Pokok Bahasan / Agenda Rapat</label>
                            <textarea id="rp63-mt-bahas" class="form-control" rows="2"
                                placeholder="Tuliskan poin-poin utama yang akan dibahas dalam rapat ini...">${rpEsc(cur?.agendaBahasan || '')}</textarea>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksRapatTutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan Jadwal Rapat</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}
window.ksRapatBukaModalRapat = ksRapatBukaModalRapat;

function ksRapatSimpanRapat(event, editId) {
    event.preventDefault();
    const ext = window._ksRapatModalOverride;
    const baseCtx = ext || (window._ksRapatLastCtx ? {
        school: window._ksRapatLastCtx.ctx.school,
        actorName: window._ksRapatLastCtx.sess?.nama || 'Kepala Sekolah',
        actorRole: 'Kepala Sekolah',
        sess: window._ksRapatLastCtx.sess,
        refreshFn: () => ksRapatRefreshUI()
    } : null);
    if (!baseCtx) return;

    const store = ksRapatGetSchoolStore(baseCtx.school.id);
    const idx = editId ? store.meetings.findIndex(m => m.id === editId) : -1;
    const existing = idx !== -1 ? store.meetings[idx] : null;

    const notSel = document.getElementById('rp63-mt-notulis');
    const notUserId = notSel?.value || '';
    const notNama = notUserId ? (notSel?.options[notSel.selectedIndex]?.dataset?.nama || '') : '';

    const tgl = document.getElementById('rp63-mt-tgl')?.value || rpTodayStr();
    const nowIso = new Date().toISOString();

    const payload = {
        id:              existing?.id || ('rpt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
        judul:           (document.getElementById('rp63-mt-judul')?.value || '').trim(),
        kategori:        document.getElementById('rp63-mt-kat')?.value || KS_RAPAT_KATEGORI[0],
        isDadakan:       Boolean(document.getElementById('rp63-mt-fast')?.checked),
        tanggal:         tgl,
        jamMulai:        document.getElementById('rp63-mt-jam1')?.value || '13:00',
        jamSelesai:      document.getElementById('rp63-mt-jam2')?.value || '',
        lokasi:          (document.getElementById('rp63-mt-lok')?.value || 'Ruang Guru').trim(),
        pimpinan:        (document.getElementById('rp63-mt-pimp')?.value || '').trim(),
        notulisUserId:   notUserId,
        notulisNama:     notNama,
        agendaBahasan:   (document.getElementById('rp63-mt-bahas')?.value || '').trim(),
        status:          document.getElementById('rp63-mt-status')?.value || 'terjadwal',
        // Pertahankan data Tahap 64–65 bila mengedit
        attendance:      existing?.attendance || {},
        guestAttendance: Array.isArray(existing?.guestAttendance) ? existing.guestAttendance : [],
        notulen:         existing?.notulen || { pembukaan: '', pembahasan: '', masukan: '', kendala: '', catatanPenutup: '', files: [], locked: false, updatedBy: '', updatedAt: '' },
        decisions:       Array.isArray(existing?.decisions) ? existing.decisions : [],
        followUps:       Array.isArray(existing?.followUps) ? existing.followUps : [],
        createdBy:       existing?.createdBy || baseCtx.actorName,
        createdRole:     existing?.createdRole || baseCtx.actorRole,
        createdAt:       existing?.createdAt || nowIso,
        updatedAt:       nowIso
    };

    if (idx !== -1) store.meetings[idx] = payload;
    else store.meetings.unshift(payload);

    ksRapatSaveSchoolStore(baseCtx.school.id, store);
    ksRapatTutupModal();
    window._ksRapatModalOverride = null;

    if (!ext) {
        window._ksRapatState.selectedDate = tgl;
        if (window._ksRapatState.activeTab === 'jadwal') window._ksRapatState.subSection = 'rapat';
    }

    if (typeof catatLogAktivitasAdmin === 'function' && baseCtx.sess) {
        catatLogAktivitasAdmin(payload.isDadakan ? 'Buat Rapat Dadakan' : 'Jadwalkan Rapat', 'Portal Kepala Sekolah', `${payload.judul} (${tgl})`, baseCtx.sess);
    }

    const conflicts = ksRapatCheckConflictForMeeting(payload, store.kepsekAgendas);
    if (typeof showToast === 'function') {
        showToast(
            conflicts.length > 0
                ? `🗓️ Rapat "${payload.judul}" disimpan (⚠️ beririsan jam dengan agenda "${conflicts[0].judul}").`
                : `🗓️ ${payload.isDadakan ? 'Rapat dadakan' : 'Jadwal rapat'} "${payload.judul}" tersimpan & siap presensi!`,
            conflicts.length > 0 ? 'warning' : 'success'
        );
    }
    if (typeof baseCtx.refreshFn === 'function') baseCtx.refreshFn();
}

function ksRapatUbahStatusCepat(meetingId, newStatus) {
    if (!window._ksRapatLastCtx) return;
    const { ctx } = window._ksRapatLastCtx;
    const store = ksRapatGetSchoolStore(ctx.school.id);
    const mt = (store.meetings || []).find(m => m.id === meetingId);
    if (!mt) return;
    mt.status = newStatus;
    mt.updatedAt = new Date().toISOString();
    ksRapatSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') showToast(`✓ Status rapat "${mt.judul}" diperbarui.`, 'success');
    ksRapatRefreshUI();
}

function ksRapatHapusRapat(meetingId) {
    if (!window._ksRapatLastCtx) return;
    if (!confirm('Hapus jadwal rapat ini beserta daftar hadir, notulen, dan keputusannya?')) return;
    const { ctx } = window._ksRapatLastCtx;
    const store = ksRapatGetSchoolStore(ctx.school.id);
    const target = (store.meetings || []).find(m => m.id === meetingId);
    store.meetings = (store.meetings || []).filter(m => m.id !== meetingId);
    ksRapatSaveSchoolStore(ctx.school.id, store);

    if (target?.notulen?.files && typeof EduFileVault !== 'undefined') {
        target.notulen.files.forEach(f => {
            if (f?.file?.fileId) EduFileVault.deleteFile(f.file.fileId).catch(() => {});
        });
    }
    if (typeof showToast === 'function') showToast('Jadwal rapat dihapus.', 'info');
    ksRapatRefreshUI();
}

// Modal Agenda Kepala Sekolah (Dapat diisi Kepsek atau Guru via Link Notulis Tahap 65)
function ksRapatBukaModalAgenda(editId = '', preDate = '', extOverride = null) {
    const baseCtx = extOverride || (window._ksRapatLastCtx ? {
        school: window._ksRapatLastCtx.ctx.school,
        actorName: window._ksRapatLastCtx.sess?.nama || 'Kepala Sekolah',
        actorRole: 'Kepala Sekolah',
        modalRootId: 'ks-rapat-modal-root',
        refreshFn: () => ksRapatRefreshUI()
    } : null);
    if (!baseCtx) return;

    window._ksRapatModalOverride = extOverride || null;
    const store = ksRapatGetSchoolStore(baseCtx.school.id);
    const cur = editId ? (store.kepsekAgendas || []).find(a => a.id === editId) : null;
    const defTgl = cur?.tanggal || preDate || window._ksRapatState.selectedDate || rpTodayStr();

    const root = document.getElementById(baseCtx.modalRootId || 'ks-rapat-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksRapatTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 580px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#f3e8ff; color:#6b21a8;">AGENDA KEPALA SEKOLAH</span>
                        <h3>${cur ? '✏️ Edit Agenda Kepala Sekolah' : '📌 Tambah Agenda Kepala Sekolah'}</h3>
                        <p>Otomatis tampil di Kalender Sekolah (warna ungu) dan terhubung ke detektor bentrok rapat.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksRapatTutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksRapatSimpanAgenda(event, '${rpEsc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="rp63-ag-judul">Nama Agenda / Undangan *</label>
                                <input type="text" id="rp63-ag-judul" class="form-control" required autofocus
                                    placeholder="Contoh: Rapat Koordinasi KKKS / Kunjungan Pengawas"
                                    value="${rpEsc(cur?.judul || '')}">
                            </div>
                            <div class="form-group">
                                <label for="rp63-ag-kat">Kategori Agenda *</label>
                                <select id="rp63-ag-kat" class="form-control" required>
                                    ${KS_RAPAT_AGENDA_KATEGORI.map(k => `<option value="${rpEsc(k)}" ${(cur?.kategori || KS_RAPAT_AGENDA_KATEGORI[0]) === k ? 'selected' : ''}>${rpEsc(k)}</option>`).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="rp63-ag-tgl">Tanggal *</label>
                                <input type="date" id="rp63-ag-tgl" class="form-control" value="${rpEsc(defTgl)}" required>
                            </div>
                            <div class="form-group">
                                <label for="rp63-ag-jam1">Jam Mulai *</label>
                                <input type="time" id="rp63-ag-jam1" class="form-control" value="${rpEsc(cur?.jamMulai || '09:00')}" required>
                            </div>
                            <div class="form-group">
                                <label for="rp63-ag-jam2">Jam Selesai</label>
                                <input type="time" id="rp63-ag-jam2" class="form-control" value="${rpEsc(cur?.jamSelesai || '11:00')}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="rp63-ag-lok">Tempat / Lokasi</label>
                                <input type="text" id="rp63-ag-lok" class="form-control" placeholder="Kantor Korwil / Dinas / Sekolah" value="${rpEsc(cur?.lokasi || '')}">
                            </div>
                            <div class="form-group">
                                <label for="rp63-ag-pihak">Instansi / Pihak Terkait</label>
                                <input type="text" id="rp63-ag-pihak" class="form-control" placeholder="Dinas Dikbud / Pengawas" value="${rpEsc(cur?.pihakTerkait || '')}">
                            </div>
                            <div class="form-group">
                                <label for="rp63-ag-st">Status</label>
                                <select id="rp63-ag-st" class="form-control">
                                    <option value="terjadwal" ${(cur?.status || 'terjadwal') === 'terjadwal' ? 'selected' : ''}>🗓️ Terjadwal</option>
                                    <option value="selesai" ${cur?.status === 'selesai' ? 'selected' : ''}>✅ Selesai</option>
                                    <option value="ditunda" ${cur?.status === 'ditunda' ? 'selected' : ''}>⏳ Ditunda</option>
                                </select>
                            </div>
                        </div>

                        <div class="form-group" style="margin-bottom:0;">
                            <label for="rp63-ag-cat">Catatan / Berkas yang Perlu Dibawa</label>
                            <textarea id="rp63-ag-cat" class="form-control" rows="2" placeholder="Contoh: Membawa dokumen KSP & rekap laporan BOSP...">${rpEsc(cur?.catatan || '')}</textarea>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksRapatTutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan Agenda Kepsek</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}
window.ksRapatBukaModalAgenda = ksRapatBukaModalAgenda;

function ksRapatSimpanAgenda(event, editId) {
    event.preventDefault();
    const ext = window._ksRapatModalOverride;
    const baseCtx = ext || (window._ksRapatLastCtx ? {
        school: window._ksRapatLastCtx.ctx.school,
        actorName: window._ksRapatLastCtx.sess?.nama || 'Kepala Sekolah',
        actorRole: 'Kepala Sekolah',
        refreshFn: () => ksRapatRefreshUI()
    } : null);
    if (!baseCtx) return;

    const store = ksRapatGetSchoolStore(baseCtx.school.id);
    const idx = editId ? store.kepsekAgendas.findIndex(a => a.id === editId) : -1;
    const existing = idx !== -1 ? store.kepsekAgendas[idx] : null;
    const tgl = document.getElementById('rp63-ag-tgl')?.value || rpTodayStr();

    const payload = {
        id:           existing?.id || ('agk_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5)),
        judul:        (document.getElementById('rp63-ag-judul')?.value || '').trim(),
        kategori:     document.getElementById('rp63-ag-kat')?.value || KS_RAPAT_AGENDA_KATEGORI[0],
        tanggal:      tgl,
        jamMulai:     document.getElementById('rp63-ag-jam1')?.value || '09:00',
        jamSelesai:   document.getElementById('rp63-ag-jam2')?.value || '',
        lokasi:       (document.getElementById('rp63-ag-lok')?.value || '').trim(),
        pihakTerkait: (document.getElementById('rp63-ag-pihak')?.value || '').trim(),
        status:       document.getElementById('rp63-ag-st')?.value || 'terjadwal',
        catatan:      (document.getElementById('rp63-ag-cat')?.value || '').trim(),
        createdBy:    existing?.createdBy || baseCtx.actorName,
        createdRole:  existing?.createdRole || baseCtx.actorRole,
        updatedAt:    new Date().toISOString()
    };

    if (idx !== -1) store.kepsekAgendas[idx] = payload;
    else store.kepsekAgendas.unshift(payload);

    ksRapatSaveSchoolStore(baseCtx.school.id, store);
    ksRapatTutupModal();
    window._ksRapatModalOverride = null;

    if (!ext) window._ksRapatState.selectedDate = tgl;
    if (typeof showToast === 'function') showToast(`📌 Agenda "${payload.judul}" berhasil disimpan.`, 'success');
    if (typeof baseCtx.refreshFn === 'function') baseCtx.refreshFn();
}

function ksRapatTandaiAgendaSelesai(agId) {
    if (!window._ksRapatLastCtx) return;
    const { ctx } = window._ksRapatLastCtx;
    const store = ksRapatGetSchoolStore(ctx.school.id);
    const ag = (store.kepsekAgendas || []).find(a => a.id === agId);
    if (!ag) return;
    ag.status = 'selesai';
    ag.updatedAt = new Date().toISOString();
    ksRapatSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') showToast(`✅ Agenda "${ag.judul}" ditandai selesai.`, 'success');
    ksRapatRefreshUI();
}

function ksRapatHapusAgenda(agId) {
    if (!window._ksRapatLastCtx) return;
    if (!confirm('Hapus agenda Kepala Sekolah ini?')) return;
    const { ctx } = window._ksRapatLastCtx;
    const store = ksRapatGetSchoolStore(ctx.school.id);
    store.kepsekAgendas = (store.kepsekAgendas || []).filter(a => a.id !== agId);
    ksRapatSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') showToast('Agenda dihapus.', 'info');
    ksRapatRefreshUI();
}

// =========================================================
// 7. MODAL HUB 2 LINK TERPISAH, NAVIGASI & REGISTRASI ROUTER
// =========================================================
function ksRapatBukaModalLinkHub() {
    if (!window._ksRapatLastCtx) return;
    const { ctx } = window._ksRapatLastCtx;
    const urlHadir = ksRapatBuildPortalUrl(ctx.school.id, 'hadir');
    const urlNotulis = ksRapatBuildPortalUrl(ctx.school.id, 'notulis');

    const waHadir = encodeURIComponent(`Assalamualaikum/Salam Bapak/Ibu Guru ${ctx.school.nama},\nBerikut tautan Presensi Mandiri Rapat Sekolah (login menggunakan akun guru masing-masing lalu klik Hadir):\n${urlHadir}`);
    const waNotulis = encodeURIComponent(`Assalamualaikum/Salam Bapak/Ibu ${ctx.school.nama},\nBerikut tautan Ruang Kolaborasi Notulis & Rapat Dadakan (login akun guru/Kepsek untuk menambah jadwal rapat dadakan, agenda, notulen, keputusan & tindak lanjut):\n${urlNotulis}`);

    const root = document.getElementById('ks-rapat-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksRapatTutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 610px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">2 LINK TERPISAH SINKRON REAL-TIME</span>
                        <h3>🔗 Tautan Presensi Rapat & Ruang Notulis</h3>
                        <p>Kedua tautan otomatis tersinkron ke halaman Rapat & Agenda ${rpEsc(ctx.school.nama)}.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksRapatTutupModal()">✕</button>
                </div>

                <div class="adm-modal-scroll" style="display:flex; flex-direction:column; gap:12px;">
                    <div class="ks-keu58-portal-box is-on">
                        <div class="ks-keu58-pb-top">
                            <strong>✅ 1. Link Presensi Mandiri 1-Klik Rapat</strong>
                            <span class="ks-active-pill">Login Akun Guru</span>
                        </div>
                        <p class="siswa-cell-sub" style="margin:0 0 8px;">Bagikan ke grup WhatsApp guru. Setelah login dengan username & password akunnya, guru cukup 1 klik tombol <strong>Hadir</strong>.</p>
                        <div class="ks-kur45-url-code" style="max-width:100%;">${rpEsc(urlHadir)}</div>
                        <div class="ks-kur45-link-btns" style="margin-top:8px;">
                            <button type="button" class="btn-sm btn-soft-primary" onclick="ksRapatSalinTeks('${encodeURIComponent(urlHadir)}', 'Link Presensi Rapat')">📋 Salin Link</button>
                            <a class="btn-sm btn-soft-success" style="text-decoration:none;" href="https://wa.me/?text=${waHadir}" target="_blank" rel="noopener">💬 Kirim WA</a>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="ksRapatUjiBukaPortal('hadir', '')">🔗 Uji Buka</button>
                        </div>
                    </div>

                    <div class="ks-keu58-portal-box is-on" style="background:#eff6ff; border-color:#93c5fd;">
                        <div class="ks-keu58-pb-top">
                            <strong>📝 2. Link Kolaborasi Notulis & Rapat Dadakan</strong>
                            <span class="ks-active-pill" style="background:#dbeafe; color:#1d4ed8;">Login Kepsek / Guru</span>
                        </div>
                        <p class="siswa-cell-sub" style="margin:0 0 8px;">Memungkinkan Kepala Sekolah atau guru yang bertugas sebagai notulis untuk menambah <strong>Rapat Dadakan</strong>, mengisi <strong>Agenda Kepsek, Notulen, Daftar Hadir, Keputusan & Tindak Lanjut</strong>.</p>
                        <div class="ks-kur45-url-code" style="max-width:100%;">${rpEsc(urlNotulis)}</div>
                        <div class="ks-kur45-link-btns" style="margin-top:8px;">
                            <button type="button" class="btn-sm btn-soft-primary" onclick="ksRapatSalinTeks('${encodeURIComponent(urlNotulis)}', 'Link Notulis & Rapat Dadakan')">📋 Salin Link</button>
                            <a class="btn-sm btn-soft-success" style="text-decoration:none;" href="https://wa.me/?text=${waNotulis}" target="_blank" rel="noopener">💬 Kirim WA</a>
                            <button type="button" class="btn-sm btn-soft-neutral" onclick="ksRapatUjiBukaPortal('notulis', '')">🔗 Uji Buka</button>
                        </div>
                    </div>
                </div>

                <div class="modal-actions adm-modal-footer-sticky">
                    <button type="button" class="btn btn-primary" onclick="ksRapatTutupModal()">Selesai</button>
                </div>
            </div>
        </div>
    `;
}

function ksRapatSalinTeks(encUrl, label) {
    const text = decodeURIComponent(encUrl || '');
    const done = () => {
        if (typeof showToast === 'function') showToast(`📋 ${label} berhasil disalin!`, 'success');
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(() => prompt(`Salin ${label}:`, text));
    } else {
        prompt(`Salin ${label}:`, text);
    }
}
window.ksRapatSalinTeks = ksRapatSalinTeks;

function ksRapatUjiBukaPortal(kind, meetingId = '') {
    if (!window._ksRapatLastCtx) return;
    const { ctx } = window._ksRapatLastCtx;
    const token = ksRapatBuildToken(ctx.school.id, kind);
    const route = kind === 'notulis'
        ? `/rapat-notulis/${token}`
        : (meetingId ? `/rapat-hadir/${token}/${encodeURIComponent(meetingId)}` : `/rapat-hadir/${token}`);

    if (typeof window.ksRapat65HandleExternalRoute !== 'function') {
        if (typeof showToast === 'function') {
            showToast(`🔗 Tautan #${route} sudah siap & akan aktif penuh setelah Tahap 65 dipasang.`, 'info');
        }
        return;
    }
    ksRapatTutupModal();
    if (typeof navigateTo === 'function') navigateTo(route);
    else window.location.hash = '#' + route;
}
window.ksRapatUjiBukaPortal = ksRapatUjiBukaPortal;

function ksRapatBukaRuangDariDaftar(meetingId) {
    if (window._ksRp64State) window._ksRp64State.selectedMeetingId = meetingId;
    window._ksRapatState.activeTab = 'ruang';
    ksRapatRefreshUI();
}
window.ksRapatBukaRuangDariDaftar = ksRapatBukaRuangDariDaftar;

function ksRapatSwitchTab(tabId) {
    window._ksRapatState.activeTab = tabId;
    ksRapatRefreshUI();
}
window.ksRapatSwitchTab = ksRapatSwitchTab;

function ksRapatSetSubSection(sec) {
    window._ksRapatState.subSection = sec === 'agenda' ? 'agenda' : 'rapat';
    ksRapatRefreshUI();
}

function ksRapatNavMonth(delta) {
    let m = window._ksRapatState.calMonth + delta;
    let y = window._ksRapatState.calYear;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    window._ksRapatState.calMonth = m;
    window._ksRapatState.calYear = y;
    window._ksRapatState.selectedDate = `${y}-${String(m + 1).padStart(2, '0')}-01`;
    ksRapatRefreshUI();
}

function ksRapatJumpToday() {
    const now = new Date();
    window._ksRapatState.calYear = now.getFullYear();
    window._ksRapatState.calMonth = now.getMonth();
    window._ksRapatState.selectedDate = rpTodayStr();
    ksRapatRefreshUI();
}

function ksRapatSelectDate(dateStr) {
    window._ksRapatState.selectedDate = dateStr;
    ksRapatRefreshUI();
}

function ksRapatToggleLayer(key) {
    window._ksRapatState[key] = !window._ksRapatState[key];
    ksRapatRefreshUI();
}

function ksRapatSetFilter(key, val) {
    window._ksRapatState[key] = val;
    ksRapatRefreshUI();
    if (key === 'rapatSearch' || key === 'agendaSearch') {
        const cls = key === 'rapatSearch' ? '.ks-rp63-rsearch' : '.ks-rp63-asearch';
        const inp = document.querySelector(cls);
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

function ksRapatRefreshUI() {
    const root = document.getElementById('ks-rapat-root');
    if (!root || !window._ksRapatLastCtx) return;
    const { sess, ctx } = window._ksRapatLastCtx;
    root.innerHTML = ksRapatBuildFullHTML(sess, ctx);
}
window.ksRapatRefreshUI = ksRapatRefreshUI;

function ksRapatRenderPage(sess, ctx) {
    window._ksRapatLastCtx = { sess, ctx };
    if (!window._ksRapatState.selectedDate) window._ksRapatState.selectedDate = rpTodayStr();
    return `<div id="ks-rapat-root">${ksRapatBuildFullHTML(sess, ctx)}</div>`;
}

// Daftarkan seluruh alias rute Rapat dan Agenda Sekolah agar indikator sidebar otomatis menyala hijau
window.KEPSEK_PAGE_RENDERERS = window.KEPSEK_PAGE_RENDERERS || {};
window.KEPSEK_PAGE_RENDERERS['/kepsek/rapat-agenda'] = ksRapatRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/rapat'] = ksRapatRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/rapat-dan-agenda'] = ksRapatRenderPage;
window.KEPSEK_PAGE_RENDERERS['/kepsek/agenda'] = ksRapatRenderPage;