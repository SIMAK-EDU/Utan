/* =========================================================
   TAHAP 93: PELENGKAP PORTAL SISWA (js/siswa-portal-lengkap.js)
   - NON-DESTRUKTIF: TIDAK MENGUBAH js/supabase-siswa-direct.js (92.2)
   - MENEMPEL OTOMATIS DI BAWAH PANEL ASESMEN PADA #sb92-portal-overlay
   - 4 TAB LENGKAP: JADWAL PELAJARAN | PRESENSI | EKSKUL/KOKURIKULER | INFO SEKOLAH
   - SOROTAN OTOMATIS "JADWAL HARI INI" + TABEL SENIN-SABTU
   - PEMINDAI DATA LINTAS SUMBER (CLASS ID, ROMAWI IV/4, SCHOOL ID)
   - DIAGNOSTIK 1-BARIS DI CONSOLE: sp93InspectExtras()
   ========================================================= */

(function initSiswaPortalLengkapTahap93() {
    if (window._sp93Initialized) return;
    window._sp93Initialized = true;

    const DAYS_ORDER = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    const SKIP_KEYS = [
        'guru_item_bank', 'guru_pdf_soal_bank', 'guru_cbt_tests',
        'guru_rekap_tanggal', 'guru_rekap_overrides', 'guru_rekap_locks',
        'guru_bank_trash', 'guru_bank_templates', 'edusmart_session',
        'edusmart_siswa_direct_v1', 'gp79_', 'sb-'
    ];

    const state = {
        activeTab: 'jadwal',   // 'jadwal' | 'presensi' | 'kegiatan' | 'profil'
        selectedDay: '',       // '' = semua hari (tampil grid) atau 'Senin'..'Sabtu'
        lastRenderSig: '',
        mountTimer: 0
    };
    window._sp93State = state;

    // =========================================================
    // 1. INJEKSI CSS PELENGKAP (RESPONSIF HP & DESKTOP)
    // =========================================================
    function ensureStyles() {
        if (document.getElementById('sp93-extra-css')) return;
        const style = document.createElement('style');
        style.id = 'sp93-extra-css';
        style.textContent = `
            #sp93-extras-root {
                margin-top: 14px;
            }
            .sp93-card {
                padding: 16px 18px;
                border-radius: 16px;
                background: #ffffff;
                border: 1.5px solid #cbd5e1;
                box-shadow: 0 4px 18px rgba(15, 23, 42, 0.06);
            }
            .sp93-head {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 10px;
                flex-wrap: wrap;
                padding-bottom: 12px;
                margin-bottom: 12px;
                border-bottom: 1px solid #e2e8f0;
            }
            .sp93-tabs {
                display: flex;
                gap: 6px;
                flex-wrap: wrap;
            }
            .sp93-tab {
                display: inline-flex;
                align-items: center;
                gap: 5px;
                padding: 6px 12px;
                border-radius: 9px;
                border: 1.5px solid #cbd5e1;
                background: #f8fafc;
                color: #334155;
                font-size: 0.78rem;
                font-weight: 700;
                cursor: pointer;
                transition: all 0.14s ease;
            }
            .sp93-tab:hover { border-color: #93c5fd; background: #eff6ff; }
            .sp93-tab.active { background: #0f172a; border-color: #0f172a; color: #ffffff; }
            .sp93-tab em {
                font-style: normal;
                padding: 1px 6px;
                border-radius: 999px;
                font-size: 0.67rem;
                background: rgba(148, 163, 184, 0.25);
            }

            /* Sorotan Jadwal Hari Ini */
            .sp93-today-box {
                padding: 12px 14px;
                margin-bottom: 12px;
                border-radius: 12px;
                background: linear-gradient(135deg, #eff6ff 0%, #ecfdf5 100%);
                border: 1.5px solid #93c5fd;
            }
            .sp93-today-head {
                display: flex;
                align-items: center;
                justify-content: space-between;
                gap: 8px;
                flex-wrap: wrap;
                margin-bottom: 8px;
                font-size: 0.84rem;
                color: #1e3a8a;
            }
            .sp93-today-chips {
                display: flex;
                gap: 7px;
                flex-wrap: wrap;
            }
            .sp93-slot-pill {
                padding: 6px 10px;
                border-radius: 10px;
                background: #ffffff;
                border: 1px solid #bfdbfe;
                font-size: 0.77rem;
                color: #0f172a;
                display: flex;
                flex-direction: column;
                gap: 2px;
                min-width: 125px;
            }
            .sp93-slot-pill small { color: #2563eb; font-weight: 700; font-size: 0.69rem; }
            .sp93-slot-pill span  { color: #64748b; font-size: 0.68rem; }

            /* Grid Jadwal Mingguan */
            .sp93-day-filter {
                display: flex;
                gap: 5px;
                flex-wrap: wrap;
                margin-bottom: 10px;
            }
            .sp93-day-btn {
                padding: 4px 10px;
                border-radius: 8px;
                border: 1px solid #cbd5e1;
                background: #f8fafc;
                color: #334155;
                font-size: 0.74rem;
                font-weight: 700;
                cursor: pointer;
            }
            .sp93-day-btn.active { background: #2563eb; border-color: #2563eb; color: #ffffff; }
            .sp93-day-btn.is-today:not(.active) { border-color: #10b981; color: #065f46; background: #ecfdf5; }

            .sp93-week-grid {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
                gap: 10px;
            }
            .sp93-day-card {
                border-radius: 12px;
                border: 1.5px solid #e2e8f0;
                background: #f8fafc;
                overflow: hidden;
            }
            .sp93-day-card.is-today {
                border-color: #2563eb;
                background: #ffffff;
                box-shadow: 0 4px 12px rgba(37, 99, 235, 0.1);
            }
            .sp93-day-card-head {
                padding: 8px 11px;
                background: #e2e8f0;
                color: #0f172a;
                font-size: 0.8rem;
                font-weight: 800;
                display: flex;
                align-items: center;
                justify-content: space-between;
            }
            .sp93-day-card.is-today .sp93-day-card-head {
                background: #2563eb;
                color: #ffffff;
            }
            .sp93-day-list {
                padding: 8px 10px;
                display: flex;
                flex-direction: column;
                gap: 6px;
            }
            .sp93-day-row {
                display: flex;
                align-items: flex-start;
                justify-content: space-between;
                gap: 8px;
                padding: 6px 8px;
                border-radius: 8px;
                background: #ffffff;
                border: 1px solid #e2e8f0;
                font-size: 0.78rem;
            }
            .sp93-day-row strong { display: block; color: #0f172a; }
            .sp93-day-row small  { display: block; color: #64748b; font-size: 0.69rem; }
            .sp93-time-tag {
                font-size: 0.68rem;
                font-weight: 800;
                color: #1d4ed8;
                background: #eff6ff;
                padding: 2px 6px;
                border-radius: 6px;
                white-space: nowrap;
            }

            /* KPI Presensi */
            .sp93-att-kpis {
                display: grid;
                grid-template-columns: repeat(5, minmax(0, 1fr));
                gap: 8px;
                margin-bottom: 12px;
            }
            .sp93-kpi {
                padding: 10px 8px;
                border-radius: 11px;
                border: 1.5px solid #e2e8f0;
                background: #f8fafc;
                text-align: center;
            }
            .sp93-kpi span   { display: block; font-size: 0.69rem; font-weight: 700; color: #475569; }
            .sp93-kpi strong { display: block; font-size: 1.15rem; margin-top: 2px; color: #0f172a; }
            .sp93-kpi.is-h { background: #ecfdf5; border-color: #a7f3d0; }
            .sp93-kpi.is-h strong { color: #047857; }
            .sp93-kpi.is-s { background: #eff6ff; border-color: #bfdbfe; }
            .sp93-kpi.is-s strong { color: #1d4ed8; }
            .sp93-kpi.is-i { background: #fffbeb; border-color: #fde68a; }
            .sp93-kpi.is-i strong { color: #b45309; }
            .sp93-kpi.is-a { background: #fef2f2; border-color: #fecaca; }
            .sp93-kpi.is-a strong { color: #b91c1c; }

            /* Kartu Kegiatan & Info Sekolah */
            .sp93-info-grid {
                display: grid;
                grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
                gap: 10px;
            }
            .sp93-info-card {
                padding: 12px 14px;
                border-radius: 12px;
                background: #f8fafc;
                border: 1px solid #e2e8f0;
                font-size: 0.8rem;
            }
            .sp93-info-card h4 { margin: 0 0 6px; font-size: 0.88rem; color: #0f172a; }
            .sp93-info-card p  { margin: 0; color: #475569; line-height: 1.48; white-space: pre-line; }
            .sp93-kv-list { display: flex; flex-direction: column; gap: 5px; }
            .sp93-kv-row  { display: flex; justify-content: space-between; gap: 8px; border-bottom: 1px dashed #e2e8f0; padding-bottom: 4px; font-size: 0.79rem; }
            .sp93-kv-row span { color: #64748b; }
            .sp93-kv-row strong { color: #0f172a; text-align: right; }

            @media (max-width: 640px) {
                .sp93-card { padding: 12px; }
                .sp93-att-kpis { grid-template-columns: repeat(3, 1fr); }
            }
        `;
        document.head.appendChild(style);
    }

    // =========================================================
    // 2. HELPER UMUM, NORMALISASI HARI & IDENTITAS SISWA
    // =========================================================
    function esc(str) {
        if (typeof escapeHtml === 'function') return escapeHtml(str);
        return String(str ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function normText(str) {
        return String(str || '').toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    }

    function normClassName(str) {
        let s = normText(str).replace(/\bkelas\b/g, '').replace(/\bkls\b/g, '').trim();
        [[/\bvi\b/g, '6'], [/\bv\b/g, '5'], [/\biv\b/g, '4'], [/\biii\b/g, '3'], [/\bii\b/g, '2'], [/\bi\b/g, '1']]
            .forEach(([rx, num]) => { s = s.replace(rx, num); });
        return s.replace(/\s+/g, '');
    }

    function normalizeDayName(raw) {
        const s = String(raw || '').trim().toLowerCase();
        if (!s) return '';
        if (s.startsWith('sen') || s === 'mon' || s === 'monday' || s === '1') return 'Senin';
        if (s.startsWith('sel') || s === 'tue' || s === 'tuesday' || s === '2') return 'Selasa';
        if (s.startsWith('rab') || s === 'wed' || s === 'wednesday' || s === '3') return 'Rabu';
        if (s.startsWith('kam') || s === 'thu' || s === 'thursday' || s === '4') return 'Kamis';
        if (s.startsWith('jum') || s === 'fri' || s === 'friday' || s === '5') return 'Jumat';
        if (s.startsWith('sab') || s === 'sat' || s === 'saturday' || s === '6') return 'Sabtu';
        return '';
    }

    function getTodayDayName() {
        const idx = new Date().getDay(); // 0=Minggu, 1=Senin..6=Sabtu
        return idx >= 1 && idx <= 6 ? DAYS_ORDER[idx - 1] : '';
    }

    function formatTanggalId(iso) {
        const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
        if (!m) return String(iso || '-');
        const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        return `${parseInt(m[3], 10)} ${bln[parseInt(m[2], 10) - 1] || m[2]} ${m[1]}`;
    }

    function shouldSkipKey(k) {
        const low = String(k || '').toLowerCase();
        return SKIP_KEYS.some(p => low.includes(p));
    }

    function getActiveStudent() {
        for (const k of ['edusmart_siswa_direct_v1', 'edusmart_session', 'session']) {
            try {
                const raw = localStorage.getItem(k);
                if (!raw || raw[0] !== '{') continue;
                const obj = JSON.parse(raw);
                const role = String(obj?.role || obj?.peran || '').toLowerCase().trim();
                if (role === 'siswa' || role === 'student') return obj;
            } catch (e) {}
        }
        return null;
    }

    function buildStudentIdentityContext(stu) {
        const classIds = new Set([stu.classId, stu.kelasId].filter(Boolean).map(String));
        const studentIds = new Set([stu.siswaId, stu.studentId, stu.id, stu.userId].filter(Boolean).map(String));
        const myNormName = normText(stu.nama || stu.name);
        const myNormClass = normClassName(stu.className || stu.namaKelas || stu.kelas);
        const myNisn = String(stu.nisn || stu.nis || '').trim().toLowerCase();
        const schoolId = String(stu.schoolId || stu.sekolahId || '').trim();

        // Lengkapi classId & studentId dari roster kelas bila ada
        const c = window.GuruAsesmenCore;
        if (c && typeof c.getStudentsForClass === 'function') {
            classIds.forEach(cid => {
                (c.getStudentsForClass(cid) || []).forEach(sw => {
                    if (!sw) return;
                    const hit =
                        studentIds.has(String(sw.id)) ||
                        (myNisn && String(sw.nisn || '').trim().toLowerCase() === myNisn) ||
                        (myNormName && normText(sw.nama) === myNormName);
                    if (hit) studentIds.add(String(sw.id));
                });
            });
        }

        return { stu, schoolId, classIds, studentIds, myNormName, myNormClass, myNisn };
    }

    function isSameClass(ctx, candClassId, candClassName) {
        if (candClassId && ctx.classIds.size > 0 && ctx.classIds.has(String(candClassId))) return true;
        if (candClassName && ctx.myNormClass && normClassName(candClassName) === ctx.myNormClass) return true;
        return false;
    }

    // =========================================================
    // 3. PEMINDAI DATA: JADWAL PELAJARAN, PRESENSI, EKSKUL & INFO
    // =========================================================
    function scanStudentSchedule(ctx) {
        const slots = [];
        const dedup = new Set();

        const pushSlot = (rawDay, item, fallbackSource = '') => {
            if (!item) return;
            const day = normalizeDayName(rawDay || item.hari || item.day || item.namaHari);
            if (!day) return;

            if (typeof item === 'string') {
                const mapel = item.trim();
                if (!mapel || mapel === '-') return;
                const k = `${day}|${mapel.toLowerCase()}|`;
                if (dedup.has(k)) return;
                dedup.add(k);
                slots.push({ day, waktu: '', mapel, guru: '', catatan: '', order: slots.length, source: fallbackSource });
                return;
            }

            if (typeof item !== 'object') return;
            // Filter kelas bila item membawa identitas kelas
            const itemCid = item.classId || item.kelasId || item.idKelas || '';
            const itemCName = item.className || item.namaKelas || item.kelas || '';
            if ((itemCid || itemCName) && !isSameClass(ctx, itemCid, itemCName)) return;

            const itemSchool = item.schoolId || item.sekolahId || '';
            if (ctx.schoolId && itemSchool && String(itemSchool) !== ctx.schoolId) return;

            const mapel = String(item.mapel || item.mataPelajaran || item.subject || item.namaMapel || item.kegiatan || item.nama || '').trim();
            if (!mapel || mapel === '-') return;

            let waktu = String(item.waktu || item.jam || item.time || item.pukul || '').trim();
            if (!waktu && (item.jamMulai || item.mulai || item.start)) {
                const s = String(item.jamMulai || item.mulai || item.start).trim();
                const e = String(item.jamSelesai || item.selesai || item.end || '').trim();
                waktu = e ? `${s}–${e}` : s;
            }
            if (!waktu && (item.jamKe || item.jp || item.sesi)) {
                waktu = `Jam ke-${item.jamKe || item.jp || item.sesi}`;
            }

            const guru = String(item.guruNama || item.namaGuru || item.guru || item.pengampu || item.teacher || '').trim();
            const catatan = String(item.ruang || item.catatan || item.keterangan || '').trim();

            const k = `${day}|${waktu.toLowerCase()}|${mapel.toLowerCase()}`;
            if (dedup.has(k)) return;
            dedup.add(k);

            slots.push({
                day,
                waktu,
                mapel,
                guru,
                catatan,
                order: Number(item.urutan ?? item.jamKe ?? item.order ?? slots.length),
                source: fallbackSource
            });
        };

        const consumeScheduleContainer = (obj, srcKey, classMatched = false) => {
            if (!obj) return;
            if (Array.isArray(obj)) {
                obj.forEach(item => {
                    if (!item || typeof item !== 'object') {
                        if (classMatched) pushSlot('', item, srcKey);
                        return;
                    }
                    // Objek kelas yang menyimpan .jadwal / .schedules
                    if (item.jadwal || item.schedules || item.schedule || item.jadwalPelajaran) {
                        const hit = isSameClass(ctx, item.id || item.classId, item.namaKelas || item.nama || item.name);
                        if (hit) {
                            consumeScheduleContainer(item.jadwal || item.schedules || item.schedule || item.jadwalPelajaran, `${srcKey}.class`, true);
                        }
                        return;
                    }
                    if (Array.isArray(item.classes) || Array.isArray(item.kelas)) {
                        consumeScheduleContainer(item.classes || item.kelas, `${srcKey}.classes`, false);
                        return;
                    }
                    if (classMatched || item.hari || item.day || item.namaHari) {
                        pushSlot(item.hari || item.day || item.namaHari, item, srcKey);
                    }
                });
                return;
            }

            if (typeof obj === 'object') {
                // Cek apakah key adalah nama hari langsung: { Senin: [...], Selasa: [...] }
                const entries = Object.entries(obj);
                const dayEntries = entries.filter(([k]) => Boolean(normalizeDayName(k)));
                if (dayEntries.length > 0 && classMatched) {
                    dayEntries.forEach(([dayKey, val]) => {
                        const dName = normalizeDayName(dayKey);
                        if (Array.isArray(val)) val.forEach(it => pushSlot(dName, it, srcKey));
                        else if (val && typeof val === 'object') Object.values(val).forEach(it => pushSlot(dName, it, srcKey));
                        else if (typeof val === 'string') val.split(/[,;\n]/).forEach(s => pushSlot(dName, s, srcKey));
                    });
                    return;
                }

                // Cek apakah key adalah classId: { [classId]: ... }
                entries.forEach(([k, v]) => {
                    if (!v) return;
                    if (k === 'classes' || k === 'kelas' || k === 'schools' || k === 'sekolah') {
                        consumeScheduleContainer(v, `${srcKey}.${k}`, false);
                        return;
                    }
                    if (k === 'jadwal' || k === 'schedules' || k === 'schedule' || k === 'jadwalPelajaran') {
                        consumeScheduleContainer(v, `${srcKey}.${k}`, classMatched);
                        return;
                    }
                    if (isSameClass(ctx, k, k)) {
                        consumeScheduleContainer(v, `${srcKey}.${k}`, true);
                    } else if (v && typeof v === 'object' && !Array.isArray(v)) {
                        // Cek 1 level lagi bila dibungkus schoolId -> classId
                        Object.entries(v).forEach(([k2, v2]) => {
                            if (isSameClass(ctx, k2, k2)) {
                                consumeScheduleContainer(v2, `${srcKey}.${k}.${k2}`, true);
                            }
                        });
                    }
                });
            }
        };

        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i) || '';
                if (shouldSkipKey(k)) continue;
                if (!/jadwal|schedule|pelajaran|class|kelas|school|sekolah|mapel/i.test(k)) continue;
                const raw = localStorage.getItem(k);
                if (!raw || (raw[0] !== '[' && raw[0] !== '{')) continue;
                let parsed;
                try { parsed = JSON.parse(raw); } catch { continue; }
                const keyHasClass = Array.from(ctx.classIds).some(cid => cid && k.includes(cid));
                consumeScheduleContainer(parsed, k, keyHasClass);
            }
        } catch (e) {}

        // Urutkan slot berdasarkan hari (Senin..Sabtu) lalu waktu / urutan
        const byDay = {};
        DAYS_ORDER.forEach(d => { byDay[d] = []; });
        slots.forEach(sl => {
            if (!byDay[sl.day]) byDay[sl.day] = [];
            byDay[sl.day].push(sl);
        });
        DAYS_ORDER.forEach(d => {
            byDay[d].sort((a, b) =>
                String(a.waktu || '').localeCompare(String(b.waktu || '')) || (a.order - b.order)
            );
        });

        return { total: slots.length, byDay, slots };
    }

    function normalizeAttStatus(rawVal) {
        if (!rawVal) return '';
        const s = typeof rawVal === 'object'
            ? String(rawVal.status || rawVal.ket || rawVal.keterangan || rawVal.kehadiran || '').trim().toUpperCase()
            : String(rawVal).trim().toUpperCase();
        if (s === 'H' || s.startsWith('HADIR')) return 'H';
        if (s === 'S' || s.startsWith('SAKIT')) return 'S';
        if (s === 'I' || s.startsWith('IZIN') || s.startsWith('IJIN')) return 'I';
        if (s === 'A' || s.startsWith('ALFA') || s.startsWith('ALPHA') || s.startsWith('TANPA')) return 'A';
        return '';
    }

    function scanStudentAttendance(ctx) {
        const byDate = new Map(); // isoDate -> { date, status, note }

        const recordHit = (isoDate, status, note = '') => {
            const d = String(isoDate || '').slice(0, 10);
            if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !status) return;
            if (!byDate.has(d)) byDate.set(d, { date: d, status, note: String(note || '').trim() });
        };

        const scanDateBucket = (isoDate, rec) => {
            if (!rec || typeof rec !== 'object') return;
            if (Array.isArray(rec)) {
                rec.forEach(item => {
                    if (!item || typeof item !== 'object') return;
                    const sid = String(item.studentId || item.siswaId || item.id || '');
                    const sName = normText(item.nama || item.namaSiswa);
                    const hit = (sid && ctx.studentIds.has(sid)) || (sName && sName === ctx.myNormName);
                    if (hit) {
                        recordHit(isoDate || item.tanggal || item.date, normalizeAttStatus(item), item.catatan || item.keterangan || '');
                    }
                });
                return;
            }

            Object.entries(rec).forEach(([k, v]) => {
                const hit = ctx.studentIds.has(String(k)) || (ctx.myNormName && normText(k) === ctx.myNormName);
                if (hit) {
                    const st = normalizeAttStatus(v);
                    const note = typeof v === 'object' ? (v?.catatan || v?.keterangan || '') : '';
                    recordHit(isoDate, st, note);
                }
            });
        };

        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i) || '';
                if (shouldSkipKey(k)) continue;
                if (!/presensi|absen|kehadiran|att/i.test(k)) continue;
                const raw = localStorage.getItem(k);
                if (!raw || (raw[0] !== '[' && raw[0] !== '{')) continue;
                let p;
                try { p = JSON.parse(raw); } catch { continue; }

                const keyDate = (k.match(/\d{4}-\d{2}-\d{2}/) || [''])[0];
                const keyClassHit = Array.from(ctx.classIds).some(cid => cid && k.includes(cid));

                if (Array.isArray(p)) {
                    p.forEach(row => {
                        if (!row || typeof row !== 'object') return;
                        const rCid = row.classId || row.kelasId || '';
                        const rCName = row.className || row.namaKelas || '';
                        if ((rCid || rCName) && !isSameClass(ctx, rCid, rCName)) return;
                        const d = String(row.tanggal || row.date || keyDate || '').slice(0, 10);
                        scanDateBucket(d, row.records || row.data || row.absensi || row.siswa || [row]);
                    });
                } else if (p && typeof p === 'object') {
                    if (keyDate && (keyClassHit || ctx.classIds.size === 0)) {
                        scanDateBucket(keyDate, p.records || p.data || p.siswa || p);
                    }
                    Object.entries(p).forEach(([k1, v1]) => {
                        if (!v1 || typeof v1 !== 'object') return;
                        // Format 1: { [classId]: { [isoDate]: ... } }
                        if (isSameClass(ctx, k1, k1)) {
                            Object.entries(v1).forEach(([dKey, rec]) => {
                                if (/^\d{4}-\d{2}-\d{2}/.test(dKey)) scanDateBucket(dKey, rec);
                            });
                            return;
                        }
                        // Format 2: { [isoDate]: { [classId]: ... } } atau { [isoDate]: { [studentId]: ... } }
                        if (/^\d{4}-\d{2}-\d{2}/.test(k1)) {
                            let matchedNestedClass = false;
                            Object.entries(v1).forEach(([cKey, rec]) => {
                                if (isSameClass(ctx, cKey, cKey)) {
                                    matchedNestedClass = true;
                                    scanDateBucket(k1, rec);
                                }
                            });
                            if (!matchedNestedClass) scanDateBucket(k1, v1);
                            return;
                        }
                        // Format 3: { [`${classId}_${isoDate}`]: ... }
                        const m = k1.match(/^(.+)_(\d{4}-\d{2}-\d{2})$/);
                        if (m && isSameClass(ctx, m[1], m[1])) {
                            scanDateBucket(m[2], v1);
                        }
                    });
                }
            }
        } catch (e) {}

        const records = Array.from(byDate.values()).sort((a, b) => b.date.localeCompare(a.date));
        const counts = { H: 0, S: 0, I: 0, A: 0 };
        records.forEach(r => { if (counts[r.status] !== undefined) counts[r.status]++; });
        const total = records.length;
        const pct = total > 0 ? Math.round((counts.H * 100) / total) : 0;

        return { total, counts, pct, records };
    }

    function scanActivitiesAndSchoolInfo(ctx) {
        const ekskulList = [];
        const kokurList = [];
        const announcements = [];
        const seenTitle = new Set();

        let schoolInfo = {
            nama: ctx.stu.schoolName || '',
            npsn: '',
            alamat: '',
            kepsek: '',
            waliKelas: '',
            visi: '',
            misi: ''
        };

        const addUnique = (arr, item, prefix) => {
            const title = String(item?.nama || item?.judul || item?.title || item?.kegiatan || item?.tema || '').trim();
            if (!title) return;
            const k = `${prefix}::${title.toLowerCase()}`;
            if (seenTitle.has(k)) return;
            seenTitle.add(k);
            arr.push({
                title,
                pembina: String(item.pembina || item.guruNama || item.koordinator || item.penanggungJawab || '').trim(),
                jadwal: String(item.jadwal || item.hari || item.waktu || item.periode || item.tanggal || '').trim(),
                deskripsi: String(item.deskripsi || item.keterangan || item.tujuan || item.isi || item.dimensi || '').trim()
            });
        };

        try {
            for (let i = 0; i < localStorage.length; i++) {
                const k = localStorage.key(i) || '';
                if (shouldSkipKey(k)) continue;
                const raw = localStorage.getItem(k);
                if (!raw || (raw[0] !== '[' && raw[0] !== '{')) continue;
                let p;
                try { p = JSON.parse(raw); } catch { continue; }

                // 1. Sekolah & Visi Misi & Wali Kelas
                if (/school|sekolah|profil|visi|class|kelas/i.test(k)) {
                    const listSchools = Array.isArray(p) ? p : (Array.isArray(p.schools) ? p.schools : (Array.isArray(p.sekolah) ? p.sekolah : [p]));
                    listSchools.forEach(sc => {
                        if (!sc || typeof sc !== 'object') return;
                        const sidMatch = !ctx.schoolId || !sc.id || String(sc.id) === ctx.schoolId;
                        if (sidMatch && (sc.visi || sc.misi || sc.namaSekolah || sc.kepalaSekolah)) {
                            if (!schoolInfo.nama && (sc.nama || sc.namaSekolah)) schoolInfo.nama = String(sc.nama || sc.namaSekolah);
                            if (!schoolInfo.npsn && sc.npsn) schoolInfo.npsn = String(sc.npsn);
                            if (!schoolInfo.alamat && sc.alamat) schoolInfo.alamat = String(sc.alamat);
                            if (!schoolInfo.kepsek && (sc.kepalaSekolah || sc.kepsek || sc.namaKepsek)) {
                                schoolInfo.kepsek = String(sc.kepalaSekolah || sc.kepsek || sc.namaKepsek);
                            }
                            if (!schoolInfo.visi && sc.visi) schoolInfo.visi = String(sc.visi);
                            if (!schoolInfo.misi && sc.misi) {
                                schoolInfo.misi = Array.isArray(sc.misi) ? sc.misi.join('\n') : String(sc.misi);
                            }
                        }

                        // Cek wali kelas dari daftar kelas
                        const clList = Array.isArray(sc.classes) ? sc.classes : (Array.isArray(sc.kelas) ? sc.kelas : (isSameClass(ctx, sc.id, sc.namaKelas || sc.nama) ? [sc] : []));
                        clList.forEach(cl => {
                            if (!cl || typeof cl !== 'object') return;
                            if (isSameClass(ctx, cl.id, cl.namaKelas || cl.nama || cl.name)) {
                                const wk = cl.waliKelas || cl.guruKelas || cl.guruNama || cl.teacherName || '';
                                if (wk && !schoolInfo.waliKelas) schoolInfo.waliKelas = String(wk);
                            }
                        });
                    });
                }

                // 2. Ekstrakurikuler
                if (/ekskul|ekstrakurikuler|extra/i.test(k)) {
                    const arr = Array.isArray(p) ? p : Object.values(p).flat();
                    arr.forEach(it => {
                        if (!it || typeof it !== 'object') return;
                        if (ctx.schoolId && it.schoolId && String(it.schoolId) !== ctx.schoolId) return;
                        addUnique(ekskulList, it, 'eks');
                    });
                }

                // 3. Kokurikuler / P5 / Program
                if (/kokurikuler|co_?cur|proyek|projek|p5/i.test(k)) {
                    const arr = Array.isArray(p) ? p : Object.values(p).flat();
                    arr.forEach(it => {
                        if (!it || typeof it !== 'object') return;
                        if (ctx.schoolId && it.schoolId && String(it.schoolId) !== ctx.schoolId) return;
                        const itCid = it.classId || it.kelasId || '';
                        const itCName = it.className || it.namaKelas || '';
                        if ((itCid || itCName) && !isSameClass(ctx, itCid, itCName)) return;
                        addUnique(kokurList, it, 'kok');
                    });
                }

                // 4. Pengumuman Sekolah
                if (/pengumuman|announce|info_sekolah/i.test(k)) {
                    const arr = Array.isArray(p) ? p : Object.values(p).flat();
                    arr.forEach(it => {
                        if (!it || typeof it !== 'object') return;
                        if (ctx.schoolId && it.schoolId && String(it.schoolId) !== ctx.schoolId) return;
                        addUnique(announcements, it, 'ann');
                    });
                }
            }
        } catch (e) {}

        return { ekskulList, kokurList, announcements, schoolInfo };
    }

    // =========================================================
    // 4. RENDER PANEL PELENGKAP DI BAWAH PANEL ASESMEN TAHAP 92.2
    // =========================================================
    function buildJadwalTabHTML(sched) {
        const today = getTodayDayName();
        const todaySlots = today ? (sched.byDay[today] || []) : [];

        if (sched.total === 0) {
            return `
                <div class="sph85-empty">
                    <div>
                        <strong>📅 Jadwal pelajaran kelas belum tampil.</strong><br>
                        <small style="color:#64748b;">Pastikan Guru Kelas sudah menyimpan Jadwal Pelajaran di menu Data Kelas lalu klik Muat Ulang di kanan.</small>
                    </div>
                    <button type="button" class="btn-sm btn-soft-primary" onclick="window.sb92RefreshStudentData && window.sb92RefreshStudentData(true)">
                        ↻ Muat Ulang Jadwal
                    </button>
                </div>
            `;
        }

        const visibleDays = state.selectedDay ? [state.selectedDay] : DAYS_ORDER;

        return `
            ${today ? `
                <div class="sp93-today-box">
                    <div class="sp93-today-head">
                        <strong>📌 Jadwal Hari Ini — ${esc(today)}</strong>
                        <span class="ks-group-chip">${todaySlots.length} Mata Pelajaran</span>
                    </div>
                    ${todaySlots.length === 0 ? `
                        <div style="font-size:0.79rem; color:#475569;">Tidak ada jadwal pelajaran tercatat untuk hari ${esc(today)}.</div>
                    ` : `
                        <div class="sp93-today-chips">
                            ${todaySlots.map(sl => `
                                <div class="sp93-slot-pill">
                                    ${sl.waktu ? `<small>⏰ ${esc(sl.waktu)}</small>` : ''}
                                    <strong>${esc(sl.mapel)}</strong>
                                    ${sl.guru ? `<span>👨‍🏫 ${esc(sl.guru)}</span>` : ''}
                                </div>
                            `).join('')}
                        </div>
                    `}
                </div>
            ` : ''}

            <div class="sp93-day-filter">
                <button type="button" class="sp93-day-btn ${state.selectedDay === '' ? 'active' : ''}"
                    onclick="window.sp93SetDayFilter('')">Semua Hari</button>
                ${DAYS_ORDER.map(d => `
                    <button type="button" class="sp93-day-btn ${state.selectedDay === d ? 'active' : ''} ${d === today ? 'is-today' : ''}"
                        onclick="window.sp93SetDayFilter('${d}')">${d}</button>
                `).join('')}
            </div>

            <div class="sp93-week-grid">
                ${visibleDays.map(d => {
                    const list = sched.byDay[d] || [];
                    return `
                        <div class="sp93-day-card ${d === today ? 'is-today' : ''}">
                            <div class="sp93-day-card-head">
                                <span>${esc(d)}${d === today ? ' (Hari Ini)' : ''}</span>
                                <span style="font-size:0.7rem; opacity:0.85;">${list.length} mapel</span>
                            </div>
                            <div class="sp93-day-list">
                                ${list.length === 0 ? `
                                    <div style="font-size:0.74rem; color:#94a3b8; padding:6px 4px;">Belum ada jadwal</div>
                                ` : list.map((sl, i) => `
                                    <div class="sp93-day-row">
                                        <div>
                                            <strong>${i + 1}. ${esc(sl.mapel)}</strong>
                                            ${sl.guru ? `<small>👨‍🏫 ${esc(sl.guru)}</small>` : ''}
                                            ${sl.catatan ? `<small>${esc(sl.catatan)}</small>` : ''}
                                        </div>
                                        ${sl.waktu ? `<span class="sp93-time-tag">${esc(sl.waktu)}</span>` : ''}
                                    </div>
                                `).join('')}
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `;
    }

    function buildPresensiTabHTML(att) {
        if (att.total === 0) {
            return `
                <div class="sph85-empty">
                    <div>Belum ada catatan presensi harian yang tersinkron untuk akun Anda.</div>
                    <button type="button" class="btn-sm btn-soft-primary" onclick="window.sb92RefreshStudentData && window.sb92RefreshStudentData(true)">
                        ↻ Periksa Presensi
                    </button>
                </div>
            `;
        }

        const badgeFor = (st) => {
            if (st === 'H') return `<span class="al82-pill-final">🟢 Hadir</span>`;
            if (st === 'S') return `<span class="al82-pill-unlock">🏥 Sakit</span>`;
            if (st === 'I') return `<span class="al82-pill-wait">📩 Izin</span>`;
            return `<span class="al82-pill-danger">⚠️ Alfa</span>`;
        };

        return `
            <div class="sp93-att-kpis">
                <div class="sp93-kpi"><span>Kehadiran</span><strong>${att.pct}%</strong></div>
                <div class="sp93-kpi is-h"><span>Hadir</span><strong>${att.counts.H}</strong></div>
                <div class="sp93-kpi is-s"><span>Sakit</span><strong>${att.counts.S}</strong></div>
                <div class="sp93-kpi is-i"><span>Izin</span><strong>${att.counts.I}</strong></div>
                <div class="sp93-kpi is-a"><span>Alfa</span><strong>${att.counts.A}</strong></div>
            </div>

            <div class="al82-table-scroll">
                <table class="data-table al82-mini-table">
                    <thead>
                        <tr>
                            <th style="width:130px;">Tanggal</th>
                            <th class="col-center" style="width:120px;">Status</th>
                            <th>Keterangan</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${att.records.slice(0, 40).map(r => `
                            <tr>
                                <td><strong>${esc(formatTanggalId(r.date))}</strong></td>
                                <td class="col-center">${badgeFor(r.status)}</td>
                                <td>${esc(r.note || '-')}</td>
                            </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        `;
    }

    function buildKegiatanTabHTML(extras) {
        const { ekskulList, kokurList, announcements } = extras;
        if (ekskulList.length === 0 && kokurList.length === 0 && announcements.length === 0) {
            return `
                <div class="sph85-empty">
                    <div>Belum ada data Ekstrakurikuler, Kokurikuler, atau Pengumuman sekolah yang diterbitkan.</div>
                </div>
            `;
        }

        return `
            <div class="sp93-info-grid">
                ${announcements.map(a => `
                    <article class="sp93-info-card" style="background:#fffbeb; border-color:#fde68a;">
                        <h4>📢 ${esc(a.title)}</h4>
                        ${a.jadwal ? `<small style="display:block; color:#92400e; margin-bottom:4px;">📅 ${esc(a.jadwal)}</small>` : ''}
                        <p>${esc(a.deskripsi || '-')}</p>
                    </article>
                `).join('')}

                ${kokurList.map(k => `
                    <article class="sp93-info-card" style="background:#eff6ff; border-color:#bfdbfe;">
                        <h4>🌱 Kokurikuler: ${esc(k.title)}</h4>
                        ${k.jadwal ? `<small style="display:block; color:#1d4ed8; margin-bottom:4px;">📅 ${esc(k.jadwal)}</small>` : ''}
                        ${k.pembina ? `<small style="display:block; color:#475569; margin-bottom:4px;">👨‍🏫 ${esc(k.pembina)}</small>` : ''}
                        <p>${esc(k.deskripsi || 'Kegiatan kokurikuler kelas.')}</p>
                    </article>
                `).join('')}

                ${ekskulList.map(e => `
                    <article class="sp93-info-card" style="background:#ecfdf5; border-color:#a7f3d0;">
                        <h4>🏆 Ekskul: ${esc(e.title)}</h4>
                        ${e.jadwal ? `<small style="display:block; color:#047857; margin-bottom:4px;">⏰ ${esc(e.jadwal)}</small>` : ''}
                        ${e.pembina ? `<small style="display:block; color:#475569; margin-bottom:4px;">👨‍🏫 Pembina: ${esc(e.pembina)}</small>` : ''}
                        <p>${esc(e.deskripsi || 'Program ekstrakurikuler sekolah.')}</p>
                    </article>
                `).join('')}
            </div>
        `;
    }

    function buildProfilTabHTML(ctx, extras) {
        const { stu } = ctx;
        const { schoolInfo } = extras;
        return `
            <div class="sp93-info-grid">
                <article class="sp93-info-card">
                    <h4>🪪 Biodata Siswa</h4>
                    <div class="sp93-kv-list">
                        <div class="sp93-kv-row"><span>Nama Lengkap</span><strong>${esc(stu.nama || '-')}</strong></div>
                        <div class="sp93-kv-row"><span>Kelas</span><strong>${esc(stu.className || stu.namaKelas || '-')}</strong></div>
                        <div class="sp93-kv-row"><span>Username</span><strong><code>${esc(stu.username || '-')}</code></strong></div>
                        ${stu.nisn ? `<div class="sp93-kv-row"><span>NISN</span><strong>${esc(stu.nisn)}</strong></div>` : ''}
                        ${schoolInfo.waliKelas ? `<div class="sp93-kv-row"><span>Wali Kelas</span><strong>${esc(schoolInfo.waliKelas)}</strong></div>` : ''}
                    </div>
                </article>

                <article class="sp93-info-card">
                    <h4>🏫 Informasi Sekolah</h4>
                    <div class="sp93-kv-list">
                        <div class="sp93-kv-row"><span>Nama Sekolah</span><strong>${esc(schoolInfo.nama || stu.schoolName || '-')}</strong></div>
                        ${schoolInfo.npsn ? `<div class="sp93-kv-row"><span>NPSN</span><strong>${esc(schoolInfo.npsn)}</strong></div>` : ''}
                        ${schoolInfo.kepsek ? `<div class="sp93-kv-row"><span>Kepala Sekolah</span><strong>${esc(schoolInfo.kepsek)}</strong></div>` : ''}
                        ${schoolInfo.alamat ? `<div class="sp93-kv-row"><span>Alamat</span><strong>${esc(schoolInfo.alamat)}</strong></div>` : ''}
                    </div>
                </article>

                ${(schoolInfo.visi || schoolInfo.misi) ? `
                    <article class="sp93-info-card" style="grid-column: 1 / -1;">
                        <h4>🎯 Visi & Misi Sekolah</h4>
                        ${schoolInfo.visi ? `<p style="margin-bottom:8px;"><strong>Visi:</strong> ${esc(schoolInfo.visi)}</p>` : ''}
                        ${schoolInfo.misi ? `<p><strong>Misi:</strong>\n${esc(schoolInfo.misi)}</p>` : ''}
                    </article>
                ` : ''}
            </div>
        `;
    }

    function mountExtrasIntoPortal(force = false) {
        const overlay = document.getElementById('sb92-portal-overlay');
        if (!overlay) {
            state.lastRenderSig = '';
            return;
        }
        const mainWrap = overlay.querySelector('main.ks-setor-wrap');
        if (!mainWrap) return;

        const stu = getActiveStudent();
        if (!stu) return;

        ensureStyles();
        const ctx = buildStudentIdentityContext(stu);
        const sched = scanStudentSchedule(ctx);
        const att = scanStudentAttendance(ctx);
        const extras = scanActivitiesAndSchoolInfo(ctx);
        const kegTotal = extras.ekskulList.length + extras.kokurList.length + extras.announcements.length;

        const sig = [
            stu.id || stu.username,
            state.activeTab,
            state.selectedDay,
            sched.total,
            att.total,
            kegTotal,
            extras.schoolInfo.nama
        ].join('|');

        let root = document.getElementById('sp93-extras-root');
        if (root && !force && state.lastRenderSig === sig) return;
        state.lastRenderSig = sig;

        if (!root) {
            root = document.createElement('section');
            root.id = 'sp93-extras-root';
            root.className = 'no-print';
            mainWrap.appendChild(root);
        }

        const tab = state.activeTab;
        root.innerHTML = `
            <div class="sp93-card">
                <div class="sp93-head">
                    <div>
                        <h3 style="margin:0; font-size:1rem; color:#0f172a;">🧭 Jadwal Pelajaran, Presensi & Info Kelas</h3>
                        <small style="color:#64748b;">Informasi lengkap kegiatan belajar kelas Anda tanpa mengganggu panel asesmen di atas.</small>
                    </div>
                    <div class="sp93-tabs">
                        <button type="button" class="sp93-tab ${tab === 'jadwal' ? 'active' : ''}"
                            onclick="window.sp93SetTab('jadwal')">
                            📅 Jadwal <em>${sched.total}</em>
                        </button>
                        <button type="button" class="sp93-tab ${tab === 'presensi' ? 'active' : ''}"
                            onclick="window.sp93SetTab('presensi')">
                            ✅ Presensi <em>${att.total > 0 ? att.pct + '%' : '0'}</em>
                        </button>
                        <button type="button" class="sp93-tab ${tab === 'kegiatan' ? 'active' : ''}"
                            onclick="window.sp93SetTab('kegiatan')">
                            🏆 Ekskul & Info <em>${kegTotal}</em>
                        </button>
                        <button type="button" class="sp93-tab ${tab === 'profil' ? 'active' : ''}"
                            onclick="window.sp93SetTab('profil')">
                            🏫 Profil
                        </button>
                    </div>
                </div>

                <div>
                    ${tab === 'jadwal' ? buildJadwalTabHTML(sched) : ''}
                    ${tab === 'presensi' ? buildPresensiTabHTML(att) : ''}
                    ${tab === 'kegiatan' ? buildKegiatanTabHTML(extras) : ''}
                    ${tab === 'profil' ? buildProfilTabHTML(ctx, extras) : ''}
                </div>
            </div>
        `;
    }

    // =========================================================
    // 5. AKSI INTERAKTIF & DIAGNOSTIK CONSOLE
    // =========================================================
    window.sp93SetTab = function (tab) {
        state.activeTab = tab;
        mountExtrasIntoPortal(true);
    };

    window.sp93SetDayFilter = function (day) {
        state.selectedDay = day || '';
        mountExtrasIntoPortal(true);
    };

    // Diagnostik 1-baris di Console (F12): ketik sp93InspectExtras()
    window.sp93InspectExtras = function () {
        const stu = getActiveStudent();
        if (!stu) {
            console.log('Tidak ada sesi siswa aktif.');
            return null;
        }
        const ctx = buildStudentIdentityContext(stu);
        const sched = scanStudentSchedule(ctx);
        const att = scanStudentAttendance(ctx);
        const extras = scanActivitiesAndSchoolInfo(ctx);
        console.log('=== DIAGNOSTIK TAHAP 93 (PELENGKAP PORTAL SISWA) ===');
        console.table([{
            siswa: stu.nama,
            classId: Array.from(ctx.classIds).join(', ') || '(kosong)',
            className: stu.className || '(kosong)',
            jumlahSlotJadwal: sched.total,
            jumlahCatatanPresensi: att.total,
            persenHadir: att.pct + '%',
            ekskul: extras.ekskulList.length,
            kokurikuler: extras.kokurList.length,
            pengumuman: extras.announcements.length
        }]);
        return { ctx, sched, att, extras };
    };

    function scheduleMount() {
        if (state.mountTimer) clearTimeout(state.mountTimer);
        state.mountTimer = setTimeout(() => mountExtrasIntoPortal(false), 80);
    }

    window.addEventListener('DOMContentLoaded', () => {
        const obs = new MutationObserver(() => {
            if (document.getElementById('sb92-portal-overlay')) {
                scheduleMount();
            } else {
                state.lastRenderSig = '';
            }
        });
        obs.observe(document.body, { childList: true, subtree: true });

        setTimeout(() => mountExtrasIntoPortal(true), 220);
        setTimeout(() => mountExtrasIntoPortal(false), 900);
    });
})();