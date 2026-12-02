/* =========================================================
   TAHAP 39: SISTEM KEHADIRAN GURU (TANGGAL MULAI PENCATATAN,
   WIDGET PRESENSI DASHBOARD GURU) & LOG AKTIVITAS TERAKHIR LOGIN
   ========================================================= */

const KS_GTK_ATT_DB_KEY = 'kepsek_gtk_attendance_v1';
const KS_GTK_LOG_DB_KEY = 'kepsek_gtk_activity_logs_v1';
const KS_GTK_MAX_LOGS_PER_SCHOOL = 250;

const KS_ATT_STATUS_MAP = {
    H:  { code: 'H',  label: 'Hadir',       short: 'Hadir', cls: 'st-h',  ico: '✅' },
    DL: { code: 'DL', label: 'Dinas Luar',  short: 'DL',    cls: 'st-dl', ico: '🚗' },
    I:  { code: 'I',  label: 'Izin',        short: 'Izin',  cls: 'st-i',  ico: '📝' },
    S:  { code: 'S',  label: 'Sakit',       short: 'Sakit', cls: 'st-s',  ico: '🤒' },
    A:  { code: 'A',  label: 'Alpa',        short: 'Alpa',  cls: 'st-a',  ico: '❌' }
};

window._ksGtkAttState = {
    selectedDate: '',
    editConfig: false,
    logFilterGtkId: 'all',
    logSearch: ''
};

let ksGtkLogHooksInstalled = false;

// =========================================================
// 1. HELPER TANGGAL & WAKTU LOKAL INDONESIA (ANTI-GESER UTC)
// =========================================================
function gtkAttEsc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function gtkAttLocalDateStr(d = new Date()) {
    const dt = (d instanceof Date) ? d : new Date(d);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const day = String(dt.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function gtkAttLocalTimeStr(d = new Date()) {
    const dt = (d instanceof Date) ? d : new Date(d);
    return `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
}

function gtkAttParseDate(dateStr) {
    const [y, m, d] = String(dateStr || '').split('-').map(Number);
    if (!y || !m || !d) return null;
    return new Date(y, m - 1, d);
}

function gtkAttShiftDate(dateStr, deltaDays) {
    const dt = gtkAttParseDate(dateStr) || new Date();
    dt.setDate(dt.getDate() + deltaDays);
    return gtkAttLocalDateStr(dt);
}

function gtkAttFormatTanggalPanjang(dateStr) {
    const dt = gtkAttParseDate(dateStr);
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

function gtkAttFormatWaktuSingkat(isoStr) {
    if (!isoStr) return 'Belum tercatat';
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

// =========================================================
// 2. PENYIMPANAN PRESENSI & LOG AKTIVITAS PER SEKOLAH (schoolId)
// =========================================================
function gtkAttReadRaw(key, fallback) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(key, fallback);
            return (v && typeof v === 'object') ? v : fallback;
        }
        const raw = localStorage.getItem('edusmart_' + key);
        const parsed = raw ? JSON.parse(raw) : fallback;
        return (parsed && typeof parsed === 'object') ? parsed : fallback;
    } catch (e) {
        return fallback;
    }
}

function gtkAttWriteRaw(key, val) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(key, val);
        } else {
            localStorage.setItem('edusmart_' + key, JSON.stringify(val));
        }
    } catch (e) {
        console.error('[Tahap 39 - Storage]', e);
    }
}

function gtkAttGetSchoolStore(schoolId) {
    const all = gtkAttReadRaw(KS_GTK_ATT_DB_KEY, {});
    const cur = (schoolId && all[schoolId]) ? all[schoolId] : {};
    const today = gtkAttLocalDateStr();
    const firstOfMonth = today.slice(0, 8) + '01';

    return {
        config: {
            startDate: firstOfMonth,
            workDays: 6, // 6 = Senin-Sabtu (standar SD), 5 = Senin-Jumat
            jamMasukBatas: '07:30',
            holidays: [], // [{ date: 'YYYY-MM-DD', label: 'Libur ...' }]
            configured: false,
            updatedAt: '',
            ...(cur.config || {}),
            holidays: Array.isArray(cur.config?.holidays) ? cur.config.holidays : []
        },
        records: (cur.records && typeof cur.records === 'object') ? cur.records : {}
        // records[dateStr][gtkId] = { status, jam, ket, sumber, terlambat, updatedAt }
    };
}

function gtkAttSaveSchoolStore(schoolId, store) {
    if (!schoolId) return;
    const all = gtkAttReadRaw(KS_GTK_ATT_DB_KEY, {});
    all[schoolId] = store;
    gtkAttWriteRaw(KS_GTK_ATT_DB_KEY, all);
}

function gtkLogGetSchoolLogs(schoolId) {
    if (!schoolId) return [];
    const all = gtkAttReadRaw(KS_GTK_LOG_DB_KEY, {});
    return Array.isArray(all[schoolId]) ? all[schoolId] : [];
}

function gtkLogRecordActivity(schoolId, userId, nama, subRole, aksi, modul, detail = '') {
    if (!schoolId || !userId) return;
    // Jangan catat aktivitas jika Kepala Sekolah sedang memantau atau Admin sedang pratinjau
    if (typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive()) return;

    const now = new Date();
    const all = gtkAttReadRaw(KS_GTK_LOG_DB_KEY, {});
    const list = Array.isArray(all[schoolId]) ? all[schoolId] : [];

    // Cegah duplikasi beruntun identik dalam 5 detik
    const latest = list[0];
    if (
        latest &&
        latest.userId === userId &&
        latest.aksi === aksi &&
        latest.detail === detail &&
        (now.getTime() - new Date(latest.timestamp).getTime()) < 5000
    ) {
        return;
    }

    list.unshift({
        id: 'glog_' + now.getTime() + '_' + Math.random().toString(36).slice(2, 6),
        userId,
        nama: nama || 'Guru',
        subRole: subRole || 'Guru',
        aksi,
        modul: modul || 'Portal Guru',
        detail: detail || '',
        dateStr: gtkAttLocalDateStr(now),
        timeStr: gtkAttLocalTimeStr(now),
        timestamp: now.toISOString()
    });

    all[schoolId] = list.slice(0, KS_GTK_MAX_LOGS_PER_SCHOOL);
    gtkAttWriteRaw(KS_GTK_LOG_DB_KEY, all);
}

// =========================================================
// 3. PERHITUNGAN HARI EFEKTIF & AKUMULASI KEHADIRAN GTK
// =========================================================
function gtkAttIsHoliday(dateStr, config) {
    const dt = gtkAttParseDate(dateStr);
    if (!dt) return { isHoliday: false, reason: '' };
    const day = dt.getDay(); // 0 = Minggu, 6 = Sabtu
    if (day === 0) return { isHoliday: true, reason: 'Hari Minggu' };
    if (Number(config.workDays) === 5 && day === 6) {
        return { isHoliday: true, reason: 'Hari Sabtu (Pola 5 Hari Kerja)' };
    }
    const hol = (config.holidays || []).find(h => h.date === dateStr);
    if (hol) return { isHoliday: true, reason: hol.label || 'Hari Libur' };
    return { isHoliday: false, reason: '' };
}

function gtkAttGetEffectiveDates(startDate, endDate, config) {
    const startDt = gtkAttParseDate(startDate);
    const endDt = gtkAttParseDate(endDate);
    if (!startDt || !endDt || startDt > endDt) return [];

    const dates = [];
    const cur = new Date(startDt.getTime());
    let guard = 0;
    while (cur <= endDt && guard < 400) {
        const str = gtkAttLocalDateStr(cur);
        if (!gtkAttIsHoliday(str, config).isHoliday) {
            dates.push(str);
        }
        cur.setDate(cur.getDate() + 1);
        guard++;
    }
    return dates;
}

function gtkAttComputeSummaryForItem(item, effectiveDates, records, logsByUser) {
    let H = 0, DL = 0, I = 0, S = 0, A = 0, belum = 0, terlambat = 0;
    const today = gtkAttLocalDateStr();

    effectiveDates.forEach(dStr => {
        const rec = records?.[dStr]?.[item.id] || null;
        if (rec && rec.status) {
            if (rec.status === 'H')  { H++; if (rec.terlambat) terlambat++; }
            else if (rec.status === 'DL') DL++;
            else if (rec.status === 'I')  I++;
            else if (rec.status === 'S')  S++;
            else if (rec.status === 'A')  A++;
        } else {
            // Hari sebelumnya yang kosong dihitung belum tercatat (atau alpa jika dipilih nanti)
            if (dStr <= today) belum++;
        }
    });

    const totalEfektif = effectiveDates.length;
    const hadirSah = H + DL;
    const persen = totalEfektif > 0 ? Math.round((hadirSah / totalEfektif) * 100) : 0;

    const userLogs = logsByUser.get(item.id) || [];
    const lastLog = userLogs[0] || null;
    const lastLoginIso = item.lastLoginAt || (userLogs.find(l => l.aksi === 'Login Portal Guru')?.timestamp) || (lastLog?.timestamp || '');

    return {
        H, DL, I, S, A, belum, terlambat,
        hadirSah,
        totalEfektif,
        persen,
        lastLog,
        lastLoginIso,
        totalLogs: userLogs.length
    };
}

// =========================================================
// 4. RENDER SUB-TAB 3: KEHADIRAN GURU & LOG AKTIVITAS (KEPSEK)
// =========================================================
function ksGtkBuildTabKehadiranHTML(sess, ctx, list) {
    const store = gtkAttGetSchoolStore(ctx.school.id);
    const cfg = store.config;
    const today = gtkAttLocalDateStr();

    if (!window._ksGtkAttState.selectedDate) {
        window._ksGtkAttState.selectedDate = today;
    }
    const selDate = window._ksGtkAttState.selectedDate;
    const holInfo = gtkAttIsHoliday(selDate, cfg);
    const effectiveDates = gtkAttGetEffectiveDates(cfg.startDate, today, cfg);

    // Kumpulkan log aktivitas sekolah & kelompokkan per userId
    const schoolLogs = gtkLogGetSchoolLogs(ctx.school.id);
    const logsByUser = new Map();
    const activeOnSelDate = new Map(); // userId -> log pertama pada tanggal selDate

    schoolLogs.forEach(log => {
        if (!logsByUser.has(log.userId)) logsByUser.set(log.userId, []);
        logsByUser.get(log.userId).push(log);
        if (log.dateStr === selDate && !activeOnSelDate.has(log.userId)) {
            activeOnSelDate.set(log.userId, log);
        }
    });

    // Hitung ringkasan harian pada selDate
    const dayRecords = store.records[selDate] || {};
    let dailyH = 0, dailyDL = 0, dailyIS = 0, dailyA = 0, dailyBelum = 0, dailyAktifBelumKlik = 0;

    list.forEach(item => {
        const r = dayRecords[item.id];
        if (!r || !r.status) {
            dailyBelum++;
            if (activeOnSelDate.has(item.id)) dailyAktifBelumKlik++;
        } else if (r.status === 'H') dailyH++;
        else if (r.status === 'DL') dailyDL++;
        else if (r.status === 'I' || r.status === 'S') dailyIS++;
        else if (r.status === 'A') dailyA++;
    });

    // A. KARTU PENGATURAN TANGGAL MULAI PENCATATAN (SIMPAN & KUNCI)
    const isEditCfg = window._ksGtkAttState.editConfig;
    const configCardHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📅 Pengaturan Titik Awal Pencatatan Presensi Guru</h3>
                        ${cfg.configured && !isEditCfg
                            ? `<span class="ks-pf-lock-badge is-locked">🔒 Terkunci • Disimpan ${gtkAttEsc(gtkAttFormatWaktuSingkat(cfg.updatedAt))}</span>`
                            : (isEditCfg
                                ? `<span class="ks-pf-lock-badge is-editing">✏️ Mode Pengaturan</span>`
                                : `<span class="ks-pf-lock-badge is-empty">⚙️ Menggunakan Default Awal Bulan</span>`)}
                    </div>
                    <p>Tentukan tanggal mulai pencatatan agar sistem menghitung akumulasi hari efektif dan persentase kehadiran secara adil.</p>
                </div>
                ${!isEditCfg ? `
                    <button type="button" class="ks-pf-edit-btn" onclick="ksGtkAttToggleEditConfig(true)">
                        ✏️ ${cfg.configured ? 'Edit Pengaturan' : 'Atur Tanggal Mulai'}
                    </button>
                ` : ''}
            </div>

            ${isEditCfg ? `
                <form onsubmit="ksGtkAttSimpanConfig(event)">
                    <div class="ks-pf-grid-3">
                        <div class="form-group">
                            <label for="att-cfg-start">Tanggal Mulai Pencatatan *</label>
                            <input type="date" id="att-cfg-start" class="form-control" value="${gtkAttEsc(cfg.startDate)}" max="${today}" required>
                            <span class="field-hint">Akumulasi dihitung mulai tanggal ini s.d. hari ini.</span>
                        </div>
                        <div class="form-group">
                            <label for="att-cfg-days">Pola Hari Kerja Sekolah *</label>
                            <select id="att-cfg-days" class="form-control">
                                <option value="6" ${Number(cfg.workDays) === 6 ? 'selected' : ''}>6 Hari Kerja (Senin – Sabtu)</option>
                                <option value="5" ${Number(cfg.workDays) === 5 ? 'selected' : ''}>5 Hari Kerja (Senin – Jumat)</option>
                            </select>
                        </div>
                        <div class="form-group">
                            <label for="att-cfg-jam">Batas Jam Masuk Tepat Waktu</label>
                            <input type="time" id="att-cfg-jam" class="form-control" value="${gtkAttEsc(cfg.jamMasukBatas || '07:30')}">
                        </div>
                    </div>

                    <div class="ks-pf-subbox" style="margin-top:8px;">
                        <div class="ks-pf-subbox-title">🗓️ Daftar Tanggal Libur Khusus / Nasional (${cfg.holidays.length})</div>
                        <div class="ks-att-hol-add-row">
                            <input type="date" id="att-hol-date" class="form-control" style="max-width:185px;">
                            <input type="text" id="att-hol-label" class="form-control" placeholder="Keterangan libur (misal: Hari Guru / Cuti Bersama)">
                            <button type="button" class="btn-sm btn-soft-primary" onclick="ksGtkAttTambahLibur()">+ Tambah Libur</button>
                        </div>
                        ${cfg.holidays.length > 0 ? `
                            <div class="ks-att-hol-chips">
                                ${cfg.holidays.map((h, idx) => `
                                    <span class="ks-att-hol-chip">
                                        📅 ${gtkAttEsc(h.date)} (${gtkAttEsc(h.label)})
                                        <button type="button" onclick="ksGtkAttHapusLibur(${idx})" title="Hapus">✕</button>
                                    </span>
                                `).join('')}
                            </div>
                        ` : `<p class="field-hint" style="margin:6px 0 0;">Belum ada tanggal libur khusus ditambahkan (Hari Minggu otomatis libur).</p>`}
                    </div>

                    <div class="ks-pf-form-actions">
                        <button type="button" class="ks-btn-outline" onclick="ksGtkAttToggleEditConfig(false)">Batal</button>
                        <button type="submit" class="ks-btn-primary">💾 Simpan & Kunci Pengaturan</button>
                    </div>
                </form>
            ` : `
                <div class="ks-pf-sj-meta" style="margin-bottom:0;">
                    <span>🚀 Mulai Dicatat: <strong>${gtkAttEsc(gtkAttFormatTanggalPanjang(cfg.startDate))}</strong></span>
                    <span>📆 Pola Kerja: <strong>${Number(cfg.workDays) === 5 ? 'Senin – Jumat (5 Hari)' : 'Senin – Sabtu (6 Hari)'}</strong></span>
                    <span>⏰ Batas Masuk: <strong>${gtkAttEsc(cfg.jamMasukBatas || '07:30')}</strong></span>
                    <span>📊 Total Hari Efektif: <strong>${effectiveDates.length} Hari</strong></span>
                    <span>🏖️ Libur Khusus: <strong>${cfg.holidays.length} Hari</strong></span>
                </div>
            `}
        </section>
    `;

    // B. KARTU PRESENSI HARIAN GTK (DENGAN VALIDASI SILANG AKTIVITAS)
    const dailyRowsHTML = list.length === 0 ? `
        <tr><td colspan="5" class="col-center" style="padding:20px;">Belum ada GTK terdaftar pada sekolah ini.</td></tr>
    ` : list.map((item, idx) => {
        const rec = dayRecords[item.id] || null;
        const stMeta = rec?.status ? KS_ATT_STATUS_MAP[rec.status] : null;
        const logHariIni = activeOnSelDate.get(item.id) || null;
        const aktifBelumPresensi = !stMeta && Boolean(logHariIni);

        return `
            <tr>
                <td class="col-center">${idx + 1}</td>
                <td>
                    <strong>${gtkAttEsc(item.nama)}</strong>
                    <div class="siswa-cell-sub">${gtkAttEsc(item.kategoriLabel)} • ${gtkAttEsc(item.tugasPokok)}</div>
                </td>
                <td>
                    ${stMeta ? `
                        <span class="ks-att-badge ${stMeta.cls}">
                            ${stMeta.ico} ${stMeta.label} ${rec.jam ? '• ' + gtkAttEsc(rec.jam) : ''}
                        </span>
                        ${rec.terlambat ? `<span class="ks-att-late-tag">Terlambat</span>` : ''}
                        ${rec.ket ? `<div class="siswa-cell-sub" style="margin-top:2px;">Ket: ${gtkAttEsc(rec.ket)}</div>` : ''}
                        <div class="siswa-cell-sub">${rec.sumber === 'mandiri' ? 'Mandiri (Dashboard Guru)' : 'Dicatat/Dikonfirmasi Kepsek'}</div>
                    ` : (aktifBelumPresensi ? `
                        <span class="ks-att-cross-tag">⚡ Aktif di Sistem (${gtkAttEsc(logHariIni.timeStr)}) — Belum Klik Presensi</span>
                        <div class="siswa-cell-sub">${gtkAttEsc(logHariIni.aksi)}${logHariIni.detail ? ': ' + gtkAttEsc(logHariIni.detail) : ''}</div>
                    ` : `
                        <span class="ks-att-badge st-none">${holInfo.isHoliday ? '🏖️ Hari Libur' : '⏳ Belum Presensi'}</span>
                    `)}
                </td>
                <td class="no-print">
                    <div class="ks-att-quick-btns">
                        ${aktifBelumPresensi ? `
                            <button type="button" class="btn-sm btn-soft-success"
                                onclick="ksGtkAttSetStatusKepsek('${gtkAttEsc(item.id)}', 'H', '${gtkAttEsc(logHariIni.timeStr)}', 'Dikonfirmasi dari aktivitas sistem')">
                                ✓ Konfirmasi Hadir
                            </button>
                        ` : ''}
                        ${['H', 'DL', 'I', 'S', 'A'].map(code => `
                            <button type="button"
                                class="ks-att-mini-btn ${rec?.status === code ? 'is-selected ' + KS_ATT_STATUS_MAP[code].cls : ''}"
                                title="Set ${KS_ATT_STATUS_MAP[code].label}"
                                onclick="ksGtkAttSetStatusKepsek('${gtkAttEsc(item.id)}', '${code}')">
                                ${code}
                            </button>
                        `).join('')}
                    </div>
                </td>
            </tr>
        `;
    }).join('');

    const dailyCardHTML = `
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📋 Presensi Harian GTK</h3>
                        ${holInfo.isHoliday
                            ? `<span class="ks-pf-lock-badge is-editing">🏖️ ${gtkAttEsc(holInfo.reason)}</span>`
                            : `<span class="ks-pf-lock-badge is-locked">✓ Hari Kerja Efektif</span>`}
                    </div>
                    <p>${gtkAttEsc(gtkAttFormatTanggalPanjang(selDate))} • Hadir: <strong>${dailyH}</strong> | DL: <strong>${dailyDL}</strong> | Izin/Sakit: <strong>${dailyIS}</strong> | Alpa: <strong>${dailyA}</strong> | Belum: <strong>${dailyBelum}</strong></p>
                </div>

                <div class="ks-att-date-controls">
                    <button type="button" class="ks-icon-btn" title="Hari Sebelumnya" onclick="ksGtkAttPindahTanggal(-1)">◀</button>
                    <input type="date" class="form-control ks-att-date-in" value="${gtkAttEsc(selDate)}" max="${today}"
                        onchange="ksGtkAttPilihTanggal(this.value)">
                    <button type="button" class="ks-icon-btn" title="Hari Berikutnya" onclick="ksGtkAttPindahTanggal(1)" ${selDate >= today ? 'disabled' : ''}>▶</button>
                    ${selDate !== today ? `<button type="button" class="btn-sm btn-soft-neutral" onclick="ksGtkAttPilihTanggal('${today}')">Hari Ini</button>` : ''}
                    ${!holInfo.isHoliday && list.length > 0 ? `
                        <button type="button" class="btn-sm btn-soft-success" onclick="ksGtkAttTandaiSemuaHadir()">
                            ✓ Tandai Semua Hadir
                        </button>
                    ` : ''}
                </div>
            </div>

            ${dailyAktifBelumKlik > 0 ? `
                <div class="ks-att-cross-alert">
                    ⚡ Terdeteksi <strong>${dailyAktifBelumKlik} guru aktif bekerja di aplikasi</strong> pada tanggal ini namun belum menekan tombol presensi harian. Anda dapat langsung mengonfirmasinya dengan 1 klik.
                </div>
            ` : ''}

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:44px;" class="col-center">No</th>
                            <th style="min-width:210px;">Nama GTK & Tugas</th>
                            <th style="min-width:230px;">Status Kehadiran & Sumber</th>
                            <th style="width:240px;" class="no-print">Catat / Koreksi Cepat (H / DL / I / S / A)</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${dailyRowsHTML}
                    </tbody>
                </table>
            </div>
        </section>
    `;

    // C. TABEL AKUMULASI KEHADIRAN GTK (SEJAK TANGGAL MULAI s.d. HARI INI)
    const akumulasiRowsHTML = list.length === 0 ? `
        <tr><td colspan="10" class="col-center" style="padding:20px;">Belum ada GTK terdaftar.</td></tr>
    ` : list.map((item, idx) => {
        const sum = gtkAttComputeSummaryForItem(item, effectiveDates, store.records, logsByUser);
        const barCls = sum.persen >= 90 ? 'bar-great' : (sum.persen >= 75 ? 'bar-good' : (sum.persen >= 60 ? 'bar-warn' : 'bar-low'));

        return `
            <tr>
                <td class="col-center">${idx + 1}</td>
                <td>
                    <strong>${gtkAttEsc(item.nama)}</strong>
                    <div class="siswa-cell-sub">${gtkAttEsc(item.kategoriLabel)}</div>
                </td>
                <td class="col-center"><strong>${sum.H}</strong>${sum.terlambat > 0 ? `<div class="siswa-cell-sub">(${sum.terlambat} telat)</div>` : ''}</td>
                <td class="col-center">${sum.DL}</td>
                <td class="col-center">${sum.I}</td>
                <td class="col-center">${sum.S}</td>
                <td class="col-center"><strong style="${sum.A > 0 ? 'color:#dc2626;' : ''}">${sum.A}</strong></td>
                <td class="col-center"><span class="siswa-cell-sub">${sum.belum}</span></td>
                <td>
                    <div class="ks-att-pct-wrap">
                        <strong>${sum.persen}%</strong>
                        <div class="ks-att-pct-track">
                            <div class="ks-att-pct-fill ${barCls}" style="width:${sum.persen}%;"></div>
                        </div>
                    </div>
                </td>
                <td>
                    ${item.source === 'akun' ? `
                        <div style="font-size:0.78rem; font-weight:700; color:#0f172a;">
                            ${sum.lastLoginIso ? gtkAttEsc(gtkAttFormatWaktuSingkat(sum.lastLoginIso)) : '<span class="ks-pf-empty-txt">Belum pernah login</span>'}
                        </div>
                        ${sum.lastLog ? `<div class="siswa-cell-sub">${gtkAttEsc(sum.lastLog.aksi)}</div>` : ''}
                    ` : `<span class="ks-pf-empty-txt">Staf Non-Akun</span>`}
                </td>
            </tr>
        `;
    }).join('');

    const akumulasiCardHTML = `
        <!-- Judul khusus cetak Rekap Kehadiran GTK -->
        <div class="ks-pf-print-head">
            <h1>REKAPITULASI AKUMULASI KEHADIRAN GTK</h1>
            <h2>${gtkAttEsc(ctx.school.nama)} (NPSN: ${gtkAttEsc(ctx.school.npsn)})</h2>
            <p>Periode Pencatatan: ${gtkAttEsc(gtkAttFormatTanggalPanjang(cfg.startDate))} s.d. ${gtkAttEsc(gtkAttFormatTanggalPanjang(today))} (${effectiveDates.length} Hari Efektif)</p>
        </div>

        <section class="ks-pf-card" style="margin-bottom:16px;">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>📊 Akumulasi Kehadiran GTK & Terakhir Login</h3>
                        <span class="ks-pf-lock-badge is-locked">${effectiveDates.length} Hari Efektif</span>
                    </div>
                    <p>Dihitung otomatis dari <strong>${gtkAttEsc(gtkAttFormatTanggalPanjang(cfg.startDate))}</strong> s.d. <strong>${gtkAttEsc(gtkAttFormatTanggalPanjang(today))}</strong> (Hadir + Dinas Luar dihitung sebagai kehadiran sah).</p>
                </div>
                <button type="button" class="ks-btn-primary no-print" onclick="window.print()">
                    🖨️ Cetak Rekap Kehadiran
                </button>
            </div>

            <div class="table-responsive">
                <table class="data-table">
                    <thead>
                        <tr>
                            <th style="width:40px;" class="col-center">No</th>
                            <th style="min-width:185px;">Nama GTK</th>
                            <th style="width:65px;" class="col-center" title="Hadir">H</th>
                            <th style="width:55px;" class="col-center" title="Dinas Luar">DL</th>
                            <th style="width:50px;" class="col-center" title="Izin">I</th>
                            <th style="width:50px;" class="col-center" title="Sakit">S</th>
                            <th style="width:50px;" class="col-center" title="Alpa">A</th>
                            <th style="width:65px;" class="col-center" title="Belum Tercatat">Kosong</th>
                            <th style="width:125px;">Kehadiran (%)</th>
                            <th style="min-width:175px;">Terakhir Login & Aktivitas</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${akumulasiRowsHTML}
                    </tbody>
                </table>
            </div>
        </section>
    `;

    // D. PANEL LOG AKTIVITAS GURU (JEJAK KERJA NYATA)
    const logFilterId = window._ksGtkAttState.logFilterGtkId || 'all';
    const logSearchQ = (window._ksGtkAttState.logSearch || '').trim().toLowerCase();

    const filteredLogs = schoolLogs.filter(l => {
        if (logFilterId !== 'all' && l.userId !== logFilterId) return false;
        if (logSearchQ) {
            const hay = `${l.nama} ${l.aksi} ${l.modul} ${l.detail}`.toLowerCase();
            if (!hay.includes(logSearchQ)) return false;
        }
        return true;
    }).slice(0, 40);

    const logCardHTML = `
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🧾 Log Aktivitas Guru (${schoolLogs.length} Catatan)</h3>
                    </div>
                    <p>Merekam otomatis setiap aktivitas guru saat login, presensi harian, mengisi presensi siswa, menyimpan nilai, hingga membuat asesmen.</p>
                </div>
            </div>

            <div class="ks-gtk-filter-row" style="margin-bottom:12px;">
                <select class="form-control ks-gtk-sel" onchange="ksGtkAttSetLogFilter('logFilterGtkId', this.value)">
                    <option value="all" ${logFilterId === 'all' ? 'selected' : ''}>Semua Guru</option>
                    ${list.filter(x => x.source === 'akun').map(g => `
                        <option value="${gtkAttEsc(g.id)}" ${logFilterId === g.id ? 'selected' : ''}>${gtkAttEsc(g.nama)}</option>
                    `).join('')}
                </select>
                <input type="text" class="form-control ks-gtk-search ks-att-log-search"
                    placeholder="🔍 Cari aktivitas (misal: Login, Presensi, Penilaian, Asesmen)..."
                    value="${gtkAttEsc(window._ksGtkAttState.logSearch)}"
                    oninput="ksGtkAttSetLogFilter('logSearch', this.value)">
            </div>

            ${filteredLogs.length === 0 ? `
                <div class="ks-pf-empty-box">
                    Belum ada catatan log aktivitas guru yang cocok. Log akan terisi otomatis setiap kali guru login, mengisi presensi, atau menyimpan data di Portal Guru.
                </div>
            ` : `
                <div class="ks-att-log-list">
                    ${filteredLogs.map(log => `
                        <div class="ks-att-log-item">
                            <div class="ks-att-log-time">
                                <strong>${gtkAttEsc(log.timeStr || '')}</strong>
                                <span>${gtkAttEsc(log.dateStr || '')}</span>
                            </div>
                            <div class="ks-att-log-body">
                                <div class="ks-att-log-head">
                                    <strong>${gtkAttEsc(log.nama)}</strong>
                                    <span class="ks-att-log-mod">${gtkAttEsc(log.modul)}</span>
                                </div>
                                <div class="ks-att-log-desc">
                                    <span>${gtkAttEsc(log.aksi)}</span>
                                    ${log.detail ? ` — <em style="font-style:normal; color:#475569;">${gtkAttEsc(log.detail)}</em>` : ''}
                                </div>
                            </div>
                        </div>
                    `).join('')}
                </div>
            `}
        </section>
    `;

    return configCardHTML + dailyCardHTML + akumulasiCardHTML + logCardHTML;
}

// =========================================================
// 5. AKSI INTERAKSI KEPALA SEKOLAH PADA SUB-TAB KEHADIRAN
// =========================================================
function ksGtkAttToggleEditConfig(flag) {
    window._ksGtkAttState.editConfig = Boolean(flag);
    if (typeof ksGtkRefreshUI === 'function') ksGtkRefreshUI();
}

function ksGtkAttSimpanConfig(event) {
    event.preventDefault();
    if (!window._ksGtkLastCtx) return;
    const { sess, ctx } = window._ksGtkLastCtx;

    const startDate = (document.getElementById('att-cfg-start')?.value || '').trim();
    const workDays = parseInt(document.getElementById('att-cfg-days')?.value || '6', 10);
    const jamMasukBatas = (document.getElementById('att-cfg-jam')?.value || '07:30').trim();
    if (!startDate) return;

    const store = gtkAttGetSchoolStore(ctx.school.id);
    store.config = {
        ...store.config,
        startDate,
        workDays: workDays === 5 ? 5 : 6,
        jamMasukBatas,
        configured: true,
        updatedAt: new Date().toISOString()
    };
    gtkAttSaveSchoolStore(ctx.school.id, store);
    window._ksGtkAttState.editConfig = false;

    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Atur Titik Awal Presensi Guru', 'Portal Kepala Sekolah', `Mulai ${startDate} (${store.config.workDays} hari kerja)`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Pengaturan titik awal pencatatan presensi berhasil disimpan & dikunci.', 'success');
    if (typeof ksGtkRefreshUI === 'function') ksGtkRefreshUI();
}

function ksGtkAttTambahLibur() {
    if (!window._ksGtkLastCtx) return;
    const { ctx } = window._ksGtkLastCtx;
    const dtVal = (document.getElementById('att-hol-date')?.value || '').trim();
    const lblVal = (document.getElementById('att-hol-label')?.value || '').trim() || 'Hari Libur';
    if (!dtVal) {
        if (typeof showToast === 'function') showToast('Pilih tanggal libur terlebih dahulu.', 'warning');
        return;
    }

    const store = gtkAttGetSchoolStore(ctx.school.id);
    if (!store.config.holidays.some(h => h.date === dtVal)) {
        store.config.holidays.push({ date: dtVal, label: lblVal });
        store.config.holidays.sort((a, b) => a.date.localeCompare(b.date));
        gtkAttSaveSchoolStore(ctx.school.id, store);
        if (typeof showToast === 'function') showToast(`✓ Tanggal libur ${dtVal} ditambahkan.`, 'success');
    }
    if (typeof ksGtkRefreshUI === 'function') ksGtkRefreshUI();
}

function ksGtkAttHapusLibur(idx) {
    if (!window._ksGtkLastCtx) return;
    const { ctx } = window._ksGtkLastCtx;
    const store = gtkAttGetSchoolStore(ctx.school.id);
    store.config.holidays.splice(idx, 1);
    gtkAttSaveSchoolStore(ctx.school.id, store);
    if (typeof ksGtkRefreshUI === 'function') ksGtkRefreshUI();
}

function ksGtkAttPilihTanggal(dateStr) {
    if (!dateStr) return;
    const today = gtkAttLocalDateStr();
    window._ksGtkAttState.selectedDate = dateStr > today ? today : dateStr;
    if (typeof ksGtkRefreshUI === 'function') ksGtkRefreshUI();
}

function ksGtkAttPindahTanggal(delta) {
    const cur = window._ksGtkAttState.selectedDate || gtkAttLocalDateStr();
    const next = gtkAttShiftDate(cur, delta);
    const today = gtkAttLocalDateStr();
    if (next > today) return;
    window._ksGtkAttState.selectedDate = next;
    if (typeof ksGtkRefreshUI === 'function') ksGtkRefreshUI();
}

function ksGtkAttSetStatusKepsek(gtkId, statusCode, jamCustom = null, ketCustom = null) {
    if (!window._ksGtkLastCtx || !KS_ATT_STATUS_MAP[statusCode]) return;
    const { ctx } = window._ksGtkLastCtx;
    const selDate = window._ksGtkAttState.selectedDate || gtkAttLocalDateStr();

    let ket = ketCustom !== null ? ketCustom : '';
    if (ketCustom === null && ['I', 'S', 'DL'].includes(statusCode)) {
        const inputKet = prompt(`Keterangan singkat untuk status ${KS_ATT_STATUS_MAP[statusCode].label} (opsional):`, '');
        if (inputKet === null) return; // batal
        ket = inputKet.trim();
    }

    const store = gtkAttGetSchoolStore(ctx.school.id);
    if (!store.records[selDate]) store.records[selDate] = {};

    const jamCatat = statusCode === 'H' ? (jamCustom || gtkAttLocalTimeStr()) : '';
    const terlambat = statusCode === 'H' && jamCatat && store.config.jamMasukBatas && jamCatat > store.config.jamMasukBatas;

    store.records[selDate][gtkId] = {
        status: statusCode,
        jam: jamCatat,
        ket,
        sumber: 'kepsek',
        terlambat: Boolean(terlambat),
        updatedAt: new Date().toISOString()
    };

    gtkAttSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') {
        showToast(`✓ Status presensi diperbarui menjadi ${KS_ATT_STATUS_MAP[statusCode].label}.`, 'success');
    }
    if (typeof ksGtkRefreshUI === 'function') ksGtkRefreshUI();
}

function ksGtkAttTandaiSemuaHadir() {
    if (!window._ksGtkLastCtx) return;
    const { ctx } = window._ksGtkLastCtx;
    const { list } = ksGtkCollectList(ctx);
    const selDate = window._ksGtkAttState.selectedDate || gtkAttLocalDateStr();

    const store = gtkAttGetSchoolStore(ctx.school.id);
    if (!store.records[selDate]) store.records[selDate] = {};
    const jamNow = store.config.jamMasukBatas || '07:15';

    let jumlahBaru = 0;
    list.forEach(item => {
        if (!store.records[selDate][item.id]) {
            store.records[selDate][item.id] = {
                status: 'H',
                jam: jamNow,
                ket: '',
                sumber: 'kepsek',
                terlambat: false,
                updatedAt: new Date().toISOString()
            };
            jumlahBaru++;
        }
    });

    gtkAttSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') {
        showToast(jumlahBaru > 0
            ? `✓ ${jumlahBaru} GTK yang belum presensi ditandai Hadir.`
            : 'Seluruh GTK sudah memiliki catatan presensi pada tanggal ini.', 'success');
    }
    if (typeof ksGtkRefreshUI === 'function') ksGtkRefreshUI();
}

function ksGtkAttSetLogFilter(key, val) {
    window._ksGtkAttState[key] = val;
    if (typeof ksGtkRefreshUI === 'function') ksGtkRefreshUI();
    if (key === 'logSearch') {
        const inp = document.querySelector('.ks-att-log-search');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

// =========================================================
// 6. WIDGET PRESENSI HARIAN GURU DI DASHBOARD GURU (#/guru/dashboard)
// =========================================================
function getSesiGuruAktifUntukPresensi() {
    const sess = typeof getSesiAktifAdminSafe === 'function'
        ? getSesiAktifAdminSafe()
        : (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function' ? EduDB.getRaw('session', null) : null);
    if (!sess || sess.role !== 'guru' || !sess.userId) return null;

    let schoolId = sess.schoolId || '';
    if (!schoolId && typeof initAdminUsersIfEmpty === 'function') {
        const u = initAdminUsersIfEmpty().find(x => x.id === sess.userId);
        if (u?.schoolId) schoolId = u.schoolId;
    }
    if (!schoolId && typeof getActiveTenantContext === 'function') {
        schoolId = getActiveTenantContext()?.school?.id || '';
    }
    return schoolId ? { ...sess, schoolId } : null;
}

function sisipkanWidgetPresensiGuruDiDashboard() {
    try {
        const path = window.location.hash.replace(/^#/, '').split('?')[0];
        if (path !== '/guru/dashboard') return;

        const sess = getSesiGuruAktifUntukPresensi();
        if (!sess) return;

        const main = document.querySelector('#app main') || document.querySelector('.guru-main');
        if (!main) return;

        document.getElementById('guru-daily-att-widget')?.remove();

        const isMonitoring = typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive();
        const store = gtkAttGetSchoolStore(sess.schoolId);
        const today = gtkAttLocalDateStr();
        const holInfo = gtkAttIsHoliday(today, store.config);
        const recToday = store.records?.[today]?.[sess.userId] || null;
        const stMeta = recToday?.status ? KS_ATT_STATUS_MAP[recToday.status] : null;

        const widget = document.createElement('section');
        widget.id = 'guru-daily-att-widget';
        widget.className = `guru-att-strip no-print ${stMeta ? 'is-recorded' : (holInfo.isHoliday ? 'is-holiday' : 'is-pending')}`;

        if (stMeta) {
            widget.innerHTML = `
                <div class="guru-att-left">
                    <span class="guru-att-ico">${stMeta.ico}</span>
                    <div>
                        <strong>Presensi Harian Guru Tercatat: ${stMeta.label} ${recToday.jam ? '• Pukul ' + gtkAttEsc(recToday.jam) : ''}</strong>
                        <span>${gtkAttEsc(gtkAttFormatTanggalPanjang(today))}${recToday.terlambat ? ' • Terlambat' : ''}${recToday.ket ? ' • Ket: ' + gtkAttEsc(recToday.ket) : ''}</span>
                    </div>
                </div>
                <div class="guru-att-right">
                    ${isMonitoring
                        ? `<span class="ks-att-badge st-dl">👁️ Hanya Lihat</span>`
                        : `<button type="button" class="btn-sm btn-soft-neutral" onclick="guruUbahStatusPresensiHariIni()">Ubah Status</button>`}
                </div>
            `;
        } else if (holInfo.isHoliday) {
            widget.innerHTML = `
                <div class="guru-att-left">
                    <span class="guru-att-ico">🏖️</span>
                    <div>
                        <strong>Presensi Harian Guru — ${gtkAttEsc(holInfo.reason)}</strong>
                        <span>${gtkAttEsc(gtkAttFormatTanggalPanjang(today))} • Hari libur tidak dihitung dalam akumulasi ketidakhadiran.</span>
                    </div>
                </div>
                <div class="guru-att-right">
                    ${!isMonitoring ? `
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="guruCatatPresensiMandiri('H')">
                            Tetap Catat Hadir
                        </button>
                    ` : ''}
                </div>
            `;
        } else {
            widget.innerHTML = `
                <div class="guru-att-left">
                    <span class="guru-att-ico">🕒</span>
                    <div>
                        <strong>Presensi Harian Guru Belum Dicatat</strong>
                        <span>${gtkAttEsc(gtkAttFormatTanggalPanjang(today))} • Batas tepat waktu ${gtkAttEsc(store.config.jamMasukBatas || '07:30')} (otomatis terhubung ke Portal Kepala Sekolah)</span>
                    </div>
                </div>
                <div class="guru-att-right">
                    ${isMonitoring ? `
                        <span class="ks-att-badge st-none">⏳ Belum Presensi (Mode Pantau)</span>
                    ` : `
                        <button type="button" class="guru-att-btn-hadir" onclick="guruCatatPresensiMandiri('H')">
                            ✅ Hadir Sekarang
                        </button>
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="guruCatatPresensiMandiri('DL')">🚗 Dinas Luar</button>
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="guruCatatPresensiMandiri('I')">📝 Izin</button>
                        <button type="button" class="btn-sm btn-soft-neutral" onclick="guruCatatPresensiMandiri('S')">🤒 Sakit</button>
                    `}
                </div>
            `;
        }

        // Letakkan rapi tepat di bawah Workspace Bar Guru Mapel atau Tenant Bar Guru Kelas
        const anchor =
            document.getElementById('gm-workspace-strip') ||
            document.getElementById('tenant-context-pill-bar');

        if (anchor && anchor.parentNode === main) {
            anchor.insertAdjacentElement('afterend', widget);
        } else {
            main.prepend(widget);
        }
    } catch (err) {
        console.error('[Tahap 39 - Widget Presensi Guru]', err);
    }
}

function guruCatatPresensiMandiri(statusCode) {
    if (typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive()) {
        if (typeof ksMonitorNotifyBlocked === 'function') ksMonitorNotifyBlocked();
        return;
    }

    const sess = getSesiGuruAktifUntukPresensi();
    if (!sess || !KS_ATT_STATUS_MAP[statusCode]) return;

    let ket = '';
    if (['DL', 'I', 'S'].includes(statusCode)) {
        const inputKet = prompt(`Tuliskan keterangan singkat (${KS_ATT_STATUS_MAP[statusCode].label}):`, '');
        if (inputKet === null) return;
        ket = inputKet.trim();
    }

    const store = gtkAttGetSchoolStore(sess.schoolId);
    const today = gtkAttLocalDateStr();
    const jamNow = gtkAttLocalTimeStr();
    const terlambat = statusCode === 'H' && store.config.jamMasukBatas && jamNow > store.config.jamMasukBatas;

    if (!store.records[today]) store.records[today] = {};
    store.records[today][sess.userId] = {
        status: statusCode,
        jam: statusCode === 'H' ? jamNow : '',
        ket,
        sumber: 'mandiri',
        terlambat: Boolean(terlambat),
        updatedAt: new Date().toISOString()
    };

    gtkAttSaveSchoolStore(sess.schoolId, store);
    gtkLogRecordActivity(
        sess.schoolId,
        sess.userId,
        sess.nama,
        sess.subRole || 'Guru',
        `Presensi Harian: ${KS_ATT_STATUS_MAP[statusCode].label}`,
        'Kehadiran Guru',
        statusCode === 'H'
            ? `Pukul ${jamNow}${terlambat ? ' (Terlambat)' : ' (Tepat Waktu)'}`
            : (ket || KS_ATT_STATUS_MAP[statusCode].label)
    );

    if (typeof showToast === 'function') {
        showToast(`✓ Presensi hari ini (${KS_ATT_STATUS_MAP[statusCode].label}) berhasil dicatat!`, 'success');
    }
    sisipkanWidgetPresensiGuruDiDashboard();
}

function guruUbahStatusPresensiHariIni() {
    if (typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive()) return;
    const pilihan = prompt('Ubah status presensi hari ini — ketik kode:\nH = Hadir\nDL = Dinas Luar\nI = Izin\nS = Sakit', 'H');
    if (!pilihan) return;
    const code = pilihan.trim().toUpperCase();
    if (!['H', 'DL', 'I', 'S'].includes(code)) {
        if (typeof showToast === 'function') showToast('Kode tidak dikenal. Gunakan H, DL, I, atau S.', 'warning');
        return;
    }
    guruCatatPresensiMandiri(code);
}

// =========================================================
// 7. PEREKAM OTOMATIS LOGIN & AKTIVITAS KERJA GURU
// =========================================================
function pasangPerekamAktivitasGuruOtomatis() {
    if (ksGtkLogHooksInstalled) return;
    ksGtkLogHooksInstalled = true;

    // A. Hook Login Guru agar selalu tercatat di Log Aktivitas & lastLoginAt
    if (typeof window.prosesLoginPeranTerpadu === 'function' && !window.prosesLoginPeranTerpadu._isGtkLog39Wrapped) {
        const origLogin = window.prosesLoginPeranTerpadu;
        window.prosesLoginPeranTerpadu = function (roleTarget, rawUser, rawPass) {
            const res = origLogin.apply(this, arguments);
            if (roleTarget === 'guru') {
                const sess = getSesiGuruAktifUntukPresensi();
                if (sess && !sess.impersonatedByAdmin && !sess.monitoredByKepsek) {
                    gtkLogRecordActivity(
                        sess.schoolId,
                        sess.userId,
                        sess.nama,
                        sess.subRole || 'Guru',
                        'Login Portal Guru',
                        'Autentikasi',
                        `${sess.subRole || 'Guru'}${sess.kelasDiampu ? ' • ' + sess.kelasDiampu : ''}`
                    );
                }
            }
            return res;
        };
        window.prosesLoginPeranTerpadu._isGtkLog39Wrapped = true;
    }

    // B. Hook Penyimpanan Data di EduDB agar aktivitas nyata guru (nilai, presensi siswa, siswa, asesmen, dll.) tercatat otomatis
    const labelKunciData = {
        siswa:              { aksi: 'Memperbarui Data Siswa',         modul: '1.1 Data Siswa' },
        jadwal:             { aksi: 'Memperbarui Jadwal Pelajaran',   modul: '1.2 Jadwal' },
        presensi:           { aksi: 'Mengisi Presensi Harian Siswa',  modul: '2.1 Presensi' },
        penilaian_akademik: { aksi: 'Menyimpan Penilaian Akademik',   modul: '2.3 Penilaian' },
        rpm_list:           { aksi: 'Menyusun Modul / RPM',           modul: '2.2 RPM' },
        dpl_penilaian:      { aksi: 'Menyimpan Penilaian 8 DPL',      modul: '2.5 DPL' },
        kokurikuler:        { aksi: 'Memperbarui Data Kokurikuler',   modul: '3. Kokurikuler' },
        ekskul_list:        { aksi: 'Memperbarui Data Ekstrakurikuler', modul: '4. Ekstrakurikuler' },
        asesmen_paket:      { aksi: 'Mengelola Paket Asesmen / SAS',  modul: '5. Asesmen' },
        asesmen_jawaban:    { aksi: 'Mengoreksi Jawaban Asesmen',     modul: '5. Asesmen' }
    };

    const catatSimpanGuru = (key, clsId = '') => {
        if (typeof isKepsekMonitoringActive === 'function' && isKepsekMonitoringActive()) return;
        const sess = getSesiGuruAktifUntukPresensi();
        if (!sess || sess.impersonatedByAdmin || sess.monitoredByKepsek) return;

        const cleanKey = String(key || '').split('__').pop();
        const meta = labelKunciData[cleanKey];
        if (!meta) return;

        let infoKelas = '';
        if (clsId && typeof getDaftarKelasTerdaftar === 'function') {
            const c = getDaftarKelasTerdaftar().find(x => x.id === clsId);
            if (c) infoKelas = c.namaKelas;
        } else if (typeof getActiveTenantContext === 'function') {
            infoKelas = getActiveTenantContext()?.kelas?.namaKelas || '';
        }

        gtkLogRecordActivity(
            sess.schoolId,
            sess.userId,
            sess.nama,
            sess.subRole || 'Guru',
            meta.aksi,
            meta.modul,
            infoKelas ? `Ruang ${infoKelas}` : ''
        );
    };

    if (typeof EduDB !== 'undefined') {
        if (typeof EduDB.set === 'function' && !EduDB.set._isGtkLog39Wrapped) {
            const origSet = EduDB.set.bind(EduDB);
            EduDB.set = function (key, val) {
                const r = origSet(key, val);
                if (r !== false) catatSimpanGuru(key, '');
                return r;
            };
            EduDB.set._isGtkLog39Wrapped = true;
        }

        if (typeof EduDB.setForClass === 'function' && !EduDB.setForClass._isGtkLog39Wrapped) {
            const origSetCls = EduDB.setForClass.bind(EduDB);
            EduDB.setForClass = function (clsId, key, val) {
                const r = origSetCls(clsId, key, val);
                if (r !== false) catatSimpanGuru(key, clsId);
                return r;
            };
            EduDB.setForClass._isGtkLog39Wrapped = true;
        }
    }
}

// =========================================================
// 8. PENDAFTARAN SUB-TAB KEHADIRAN & SINKRON WIDGET DASHBOARD
// =========================================================
window.KEPSEK_GTK_TAB_RENDERERS = window.KEPSEK_GTK_TAB_RENDERERS || {};
window.KEPSEK_GTK_TAB_RENDERERS.kehadiran = function (sess, ctx, list) {
    return ksGtkBuildTabKehadiranHTML(sess, ctx, list);
};

window.addEventListener('DOMContentLoaded', () => {
    pasangPerekamAktivitasGuruOtomatis();
    setTimeout(sisipkanWidgetPresensiGuruDiDashboard, 160);
});

window.addEventListener('hashchange', () => {
    setTimeout(sisipkanWidgetPresensiGuruDiDashboard, 130);
});

pasangPerekamAktivitasGuruOtomatis();