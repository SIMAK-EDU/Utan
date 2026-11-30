/* =========================================================
   TAHAP 44: SUB-TAB JADWAL PELAJARAN TERPISAH PER GURU
   (+ DETEKTOR BENTROK JAM) & BANK CAPAIAN PEMBELAJARAN (CP)
   ========================================================= */

const KS_KUR44_HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

const KS_KUR44_KELAS_FASE = [
    { kelas: 'Kelas I',   fase: 'Fase A' },
    { kelas: 'Kelas II',  fase: 'Fase A' },
    { kelas: 'Kelas III', fase: 'Fase B' },
    { kelas: 'Kelas IV',  fase: 'Fase B' },
    { kelas: 'Kelas V',   fase: 'Fase C' },
    { kelas: 'Kelas VI',  fase: 'Fase C' }
];

const KS_KUR44_MAPEL_DEFAULT = [
    'Pendidikan Agama dan Budi Pekerti',
    'Pendidikan Pancasila',
    'Bahasa Indonesia',
    'Matematika',
    'IPAS',
    'PJOK',
    'Seni Rupa',
    'Seni Musik',
    'Seni Tari',
    'Seni Teater',
    'Bahasa Inggris',
    'Muatan Lokal'
];

window._ksKur44State = {
    jadwalSearch: '',
    jadwalFilterRole: 'all', // 'all' | 'guru_kelas' | 'guru_mapel' | 'bentrok'
    cpSearch: '',
    cpFilterFase: 'all',
    cpFilterKelas: 'all',
    cpFilterMapel: 'all'
};

function kur44Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function kur44FormatWaktu(isoStr) {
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

function kur44GetMapelList() {
    if (typeof getDaftarMapelBakuSD === 'function') {
        const arr = getDaftarMapelBakuSD();
        if (Array.isArray(arr) && arr.length > 0) {
            return arr.map(m => (typeof m === 'string' ? m : (m.nama || m.label || ''))).filter(Boolean);
        }
    }
    if (Array.isArray(window.MAPEL_BAKU_SD) && window.MAPEL_BAKU_SD.length > 0) {
        return window.MAPEL_BAKU_SD.map(m => (typeof m === 'string' ? m : (m.nama || m.label || ''))).filter(Boolean);
    }
    return KS_KUR44_MAPEL_DEFAULT;
}

function kur44CocokMapel(namaMapelData, targetMapelGuru) {
    if (!namaMapelData || !targetMapelGuru) return false;
    if (typeof samaMapelBaku === 'function') return samaMapelBaku(namaMapelData, targetMapelGuru);
    const a = String(namaMapelData).toLowerCase().trim();
    const b = String(targetMapelGuru).toLowerCase().trim();
    return a === b || a.includes(b) || b.includes(a);
}

// =========================================================
// 1. EKSTRAKTOR JADWAL MULTI-FORMAT & DETEKTOR BENTROK JAM
// =========================================================
function kur44NormHari(raw = '') {
    const s = String(raw || '').trim().toLowerCase();
    if (s.startsWith('sen')) return 'Senin';
    if (s.startsWith('sel')) return 'Selasa';
    if (s.startsWith('rab')) return 'Rabu';
    if (s.startsWith('kam')) return 'Kamis';
    if (s.startsWith('jum')) return 'Jumat';
    if (s.startsWith('sab')) return 'Sabtu';
    return '';
}

function kur44ParseTimeRange(jamStr = '') {
    // Mendukung format "07:30 - 08:40", "07.30-08.40", "07:30 s.d. 08:40"
    const s = String(jamStr || '').replace(/\./g, ':');
    const matches = s.match(/(\d{1,2}):(\d{2})/g);
    if (!matches || matches.length === 0) {
        return { startMin: null, endMin: null, key: s.toLowerCase().replace(/\s+/g, '') };
    }
    const toMin = (hhmm) => {
        const [h, m] = hhmm.split(':').map(Number);
        return (isFinite(h) && isFinite(m)) ? (h * 60 + m) : null;
    };
    const startMin = toMin(matches[0]);
    const endMin = matches.length >= 2 ? toMin(matches[1]) : (startMin !== null ? startMin + 35 : null);
    return {
        startMin,
        endMin: (endMin !== null && startMin !== null && endMin > startMin) ? endMin : (startMin !== null ? startMin + 35 : null),
        key: s.toLowerCase().replace(/\s+/g, '')
    };
}

function kur44IsTimeOverlap(a, b) {
    if (a.startMin !== null && a.endMin !== null && b.startMin !== null && b.endMin !== null) {
        return a.startMin < b.endMin && b.startMin < a.endMin;
    }
    return Boolean(a.key && b.key && a.key === b.key);
}

function kur44ExtractClassSchedule(clsObj) {
    const raw = typeof EduDB !== 'undefined' && typeof EduDB.getForClass === 'function'
        ? EduDB.getForClass(clsObj.id, 'jadwal', [])
        : [];

    const slots = [];
    const pushItem = (item, fallbackHari = '') => {
        if (!item || typeof item !== 'object') return;
        const hari = kur44NormHari(item.hari || item.day || fallbackHari);
        if (!hari) return;

        const mapel = String(item.mapel || item.mataPelajaran || item.pelajaran || item.subject || item.kegiatan || '').trim();
        if (!mapel) return;

        let jam = String(item.jam || item.waktu || item.time || '').trim();
        if (!jam && (item.jamMulai || item.mulai)) {
            const m = String(item.jamMulai || item.mulai || '').trim();
            const s = String(item.jamSelesai || item.selesai || '').trim();
            jam = s ? `${m} - ${s}` : m;
        }
        if (!jam && item.jamKe) {
            jam = `Jam ke-${item.jamKe}`;
        }

        const parsed = kur44ParseTimeRange(jam);
        slots.push({
            hari,
            jam: jam || 'Jam belum diatur',
            startMin: parsed.startMin,
            endMin: parsed.endMin,
            timeKey: parsed.key,
            mapel,
            classId: clsObj.id,
            namaKelas: clsObj.namaKelas,
            fase: clsObj.fase || '',
            guruTag: String(item.guru || item.pengampu || '').trim(),
            jp: item.jp || item.jumlahJp || '',
            isConflict: false,
            conflictNote: ''
        });
    };

    if (Array.isArray(raw)) {
        raw.forEach(it => pushItem(it));
    } else if (raw && typeof raw === 'object') {
        Object.entries(raw).forEach(([k, val]) => {
            const hKey = kur44NormHari(k);
            if (Array.isArray(val)) {
                val.forEach(it => pushItem(it, hKey));
            } else if (val && typeof val === 'object') {
                pushItem(val, hKey);
            }
        });
    }

    // Urutkan per hari dan jam mulai
    slots.sort((a, b) => {
        const hi = KS_KUR44_HARI.indexOf(a.hari) - KS_KUR44_HARI.indexOf(b.hari);
        if (hi !== 0) return hi;
        if (a.startMin !== null && b.startMin !== null) return a.startMin - b.startMin;
        return a.jam.localeCompare(b.jam);
    });

    return slots;
}

function kur44CollectTeacherSchedules(ctx) {
    const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
    const classes = Array.isArray(ctx.classes) ? ctx.classes : [];

    // 1. Kumpulkan seluruh jadwal per rombel
    const scheduleByClass = new Map();
    classes.forEach(cls => {
        scheduleByClass.set(cls.id, kur44ExtractClassSchedule(cls));
    });

    const teachers = users.filter(u =>
        u.schoolId === ctx.school.id &&
        u.role === 'guru' &&
        u.status !== 'nonaktif' &&
        u.status !== 'pending'
    );

    const guruMapelList = teachers.filter(u => u.subRole === 'Guru Mapel');
    const teacherCards = [];
    const globalConflicts = [];

    // 2. Bangun Kartu Jadwal Terpisah untuk Setiap Guru Kelas
    teachers
        .filter(u => u.subRole !== 'Guru Mapel')
        .forEach(gk => {
            const clsObj = classes.find(c => c.id === gk.classId);
            const rawSlots = clsObj ? (scheduleByClass.get(clsObj.id) || []) : [];
            const slots = rawSlots.map(s => {
                // Cek apakah mapel ini diampu oleh Guru Mapel khusus di sekolah
                const gmOwner = guruMapelList.find(gm => kur44CocokMapel(s.mapel, gm.mapelDiampu));
                return {
                    ...s,
                    pengampuLain: gmOwner ? gmOwner.nama : ''
                };
            });

            // Cek bentrok internal dalam 1 kelas (2 mapel pada hari & jam sama)
            let conflictCount = 0;
            for (let i = 0; i < slots.length; i++) {
                for (let j = i + 1; j < slots.length; j++) {
                    if (slots[i].hari === slots[j].hari && kur44IsTimeOverlap(slots[i], slots[j])) {
                        slots[i].isConflict = true;
                        slots[j].isConflict = true;
                        slots[i].conflictNote = `Bentrok dengan ${slots[j].mapel} (${slots[j].jam})`;
                        slots[j].conflictNote = `Bentrok dengan ${slots[i].mapel} (${slots[i].jam})`;
                        conflictCount++;
                        globalConflicts.push({
                            guruNama: gk.nama,
                            tipe: 'Bentrok Internal Kelas',
                            hari: slots[i].hari,
                            jam: slots[i].jam,
                            detail: `${clsObj?.namaKelas || 'Kelas'}: ${slots[i].mapel} vs ${slots[j].mapel}`
                        });
                    }
                }
            }

            teacherCards.push({
                userId: gk.id,
                nama: gk.nama,
                roleType: 'guru_kelas',
                roleLabel: 'Guru Kelas',
                subInfo: clsObj ? `${clsObj.namaKelas} (${clsObj.fase})` : `Kelas ${gk.kelasDiampu || '-'}`,
                classId: clsObj?.id || gk.classId || '',
                canMonitor: gk.status === 'aktif',
                slots,
                conflictCount
            });
        });

    // 3. Bangun Kartu Jadwal Terpisah untuk Setiap Guru Mapel (Lintas Kelas I–VI)
    guruMapelList.forEach(gm => {
        const slots = [];
        classes.forEach(cls => {
            const clsSlots = scheduleByClass.get(cls.id) || [];
            clsSlots.forEach(s => {
                if (kur44CocokMapel(s.mapel, gm.mapelDiampu)) {
                    slots.push({ ...s, pengampuLain: '' });
                }
            });
        });

        slots.sort((a, b) => {
            const hi = KS_KUR44_HARI.indexOf(a.hari) - KS_KUR44_HARI.indexOf(b.hari);
            if (hi !== 0) return hi;
            if (a.startMin !== null && b.startMin !== null) return a.startMin - b.startMin;
            return a.jam.localeCompare(b.jam);
        });

        // Detektor Bentrok Lintas Kelas untuk Guru Mapel yang sama!
        let conflictCount = 0;
        for (let i = 0; i < slots.length; i++) {
            for (let j = i + 1; j < slots.length; j++) {
                if (
                    slots[i].hari === slots[j].hari &&
                    slots[i].classId !== slots[j].classId &&
                    kur44IsTimeOverlap(slots[i], slots[j])
                ) {
                    slots[i].isConflict = true;
                    slots[j].isConflict = true;
                    slots[i].conflictNote = `Bentrok dengan ${slots[j].namaKelas} (${slots[j].jam})`;
                    slots[j].conflictNote = `Bentrok dengan ${slots[i].namaKelas} (${slots[i].jam})`;
                    conflictCount++;
                    globalConflicts.push({
                        guruNama: gm.nama,
                        tipe: `Bentrok Guru ${gm.mapelDiampu || 'Mapel'}`,
                        hari: slots[i].hari,
                        jam: slots[i].jam,
                        detail: `${slots[i].namaKelas} & ${slots[j].namaKelas} pada jam bersamaan`
                    });
                }
            }
        }

        teacherCards.push({
            userId: gm.id,
            nama: gm.nama,
            roleType: 'guru_mapel',
            roleLabel: 'Guru Mapel',
            subInfo: `${gm.mapelDiampu || 'Mata Pelajaran'} • ${gm.kelasDiampu || 'Lintas Rombel'}`,
            classId: '',
            canMonitor: gm.status === 'aktif',
            slots,
            conflictCount
        });
    });

    return { teacherCards, globalConflicts };
}

// =========================================================
// 2. RENDER SUB-TAB 2: JADWAL PELAJARAN TERPISAH PER GURU
// =========================================================
function ksKurBuildTabJadwalHTML(sess, ctx) {
    const { teacherCards, globalConflicts } = kur44CollectTeacherSchedules(ctx);
    const st = window._ksKur44State;
    const q = (st.jadwalSearch || '').trim().toLowerCase();

    const filtered = teacherCards.filter(card => {
        if (st.jadwalFilterRole === 'guru_kelas' && card.roleType !== 'guru_kelas') return false;
        if (st.jadwalFilterRole === 'guru_mapel' && card.roleType !== 'guru_mapel') return false;
        if (st.jadwalFilterRole === 'bentrok' && card.conflictCount === 0) return false;
        if (q) {
            const slotTxt = card.slots.map(s => `${s.mapel} ${s.namaKelas} ${s.hari}`).join(' ');
            const hay = `${card.nama} ${card.subInfo} ${card.roleLabel} ${slotTxt}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const jmlTerisi = teacherCards.filter(c => c.slots.length > 0).length;
    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    const conflictBannerHTML = globalConflicts.length > 0 ? `
        <div class="ks-kur44-conflict-banner no-print" role="alert">
            <div class="ks-kur44-cb-head">
                <strong>⚠️ Detektor Bentrok Jadwal: Ditemukan ${globalConflicts.length} Bentrok Jam Mengajar!</strong>
                <button type="button" class="btn-sm btn-soft-neutral" onclick="ksKur44SetFilter('jadwalFilterRole', 'bentrok')">
                    Tampilkan yang Bentrok Saja
                </button>
            </div>
            <ul>
                ${globalConflicts.slice(0, 5).map(cf => `
                    <li><strong>${kur44Esc(cf.guruNama)}</strong> (${kur44Esc(cf.hari)}, ${kur44Esc(cf.jam)}) — ${kur44Esc(cf.detail)}</li>
                `).join('')}
            </ul>
        </div>
    ` : `
        <div class="ks-kur44-clean-banner no-print">
            <span>✅ <strong>Detektor Bentrok Jadwal:</strong> Tidak ditemukan jadwal mengajar yang saling tumpang tindih lintas rombel di ${kur44Esc(ctx.school.nama)}.</span>
        </div>
    `;

    const cardsHTML = filtered.length === 0 ? `
        <div class="ks-pf-empty-box" style="padding:28px;">
            ${teacherCards.length === 0
                ? `Belum ada akun Guru Kelas atau Guru Mapel pada <strong>${kur44Esc(ctx.school.nama)}</strong>.`
                : 'Tidak ada jadwal guru yang cocok dengan pencarian atau filter Anda.'}
        </div>
    ` : filtered.map(card => {
        const katCls = card.roleType === 'guru_kelas' ? 'kat-gk' : 'kat-gm';
        const byHari = new Map();
        KS_KUR44_HARI.forEach(h => byHari.set(h, []));
        card.slots.forEach(s => {
            if (byHari.has(s.hari)) byHari.get(s.hari).push(s);
        });

        const hariAktifCount = KS_KUR44_HARI.filter(h => byHari.get(h).length > 0).length;

        return `
            <article class="ks-kur44-teacher-card ${card.conflictCount > 0 ? 'has-conflict' : ''}">
                <div class="ks-kur44-tc-head">
                    <div>
                        <div class="ks-gtk-name-row">
                            <h3>${kur44Esc(card.nama)}</h3>
                            <span class="ks-gtk-kat-pill ${katCls}">${kur44Esc(card.roleLabel)}</span>
                            ${card.conflictCount > 0
                                ? `<span class="ks-gtk-off-pill">⚠️ ${card.conflictCount} Bentrok Jam</span>`
                                : (card.slots.length > 0
                                    ? `<span class="ks-active-pill">✓ ${card.slots.length} Sesi (${hariAktifCount} Hari)</span>`
                                    : `<span class="ks-pf-lock-badge is-empty">Belum Isi Jadwal</span>`)}
                        </div>
                        <div class="ks-gtk-subline" style="margin-top:3px;">
                            <span><strong>${kur44Esc(card.subInfo)}</strong></span>
                            <span>• Sumber: Sinkron Otomatis 1.2 Jadwal Guru</span>
                        </div>
                    </div>

                    <div class="no-print" style="display:flex; gap:7px; flex-wrap:wrap;">
                        ${card.canMonitor ? `
                            <button type="button" class="ks-btn-outline"
                                onclick="mulaiPantauGuruDariKepsek('${kur44Esc(card.userId)}')">
                                👁️ Pantau Jadwal Guru
                            </button>
                        ` : ''}
                    </div>
                </div>

                ${card.slots.length === 0 ? `
                    <div class="ks-pf-empty-box" style="padding:14px;">
                        ${card.roleType === 'guru_mapel'
                            ? 'Belum ada rombel yang memasukkan mata pelajaran ini ke dalam 1.2 Jadwal Pelajaran kelas.'
                            : 'Guru kelas ini belum menyusun jadwal pada menu 1.2 Jadwal Pelajaran.'}
                    </div>
                ` : `
                    <div class="table-responsive">
                        <table class="data-table ks-kur44-sched-table">
                            <thead>
                                <tr>
                                    ${KS_KUR44_HARI.map(h => `<th>${h}</th>`).join('')}
                                </tr>
                            </thead>
                            <tbody>
                                <tr>
                                    ${KS_KUR44_HARI.map(h => {
                                        const listH = byHari.get(h);
                                        if (!listH.length) {
                                            return `<td class="ks-kur44-empty-day">—</td>`;
                                        }
                                        return `
                                            <td class="ks-kur44-day-cell">
                                                ${listH.map(sl => `
                                                    <div class="ks-kur44-slot ${sl.isConflict ? 'is-conflict' : ''} ${sl.pengampuLain ? 'is-other-teacher' : ''}">
                                                        <div class="ks-kur44-slot-time">
                                                            🕒 ${kur44Esc(sl.jam)}
                                                            ${sl.isConflict ? `<span class="ks-kur44-cf-tag">⚠️ Bentrok</span>` : ''}
                                                        </div>
                                                        <div class="ks-kur44-slot-mapel">${kur44Esc(sl.mapel)}</div>
                                                        ${card.roleType === 'guru_mapel'
                                                            ? `<div class="ks-kur44-slot-meta">🏫 ${kur44Esc(sl.namaKelas)}</div>`
                                                            : (sl.pengampuLain ? `<div class="ks-kur44-slot-meta">👨‍🏫 ${kur44Esc(sl.pengampuLain)}</div>` : '')}
                                                        ${sl.isConflict && sl.conflictNote
                                                            ? `<div class="ks-kur44-slot-err">${kur44Esc(sl.conflictNote)}</div>` : ''}
                                                    </div>
                                                `).join('')}
                                            </td>
                                        `;
                                    }).join('')}
                                </tr>
                            </tbody>
                        </table>
                    </div>
                `}
            </article>
        `;
    }).join('');

    return `
        ${conflictBannerHTML}

        <section class="ks-gtk-toolbar-card no-print">
            <div class="ks-gtk-filter-row">
                <input type="text" class="form-control ks-gtk-search ks-kur44-jsearch"
                    placeholder="🔍 Cari nama guru, rombel, mata pelajaran, atau hari..."
                    value="${kur44Esc(st.jadwalSearch)}"
                    oninput="ksKur44SetFilter('jadwalSearch', this.value)">

                <select class="form-control ks-gtk-sel" onchange="ksKur44SetFilter('jadwalFilterRole', this.value)">
                    <option value="all" ${st.jadwalFilterRole === 'all' ? 'selected' : ''}>Semua Guru (${teacherCards.length} • ${jmlTerisi} terisi)</option>
                    <option value="guru_kelas" ${st.jadwalFilterRole === 'guru_kelas' ? 'selected' : ''}>Guru Kelas Saja</option>
                    <option value="guru_mapel" ${st.jadwalFilterRole === 'guru_mapel' ? 'selected' : ''}>Guru Mata Pelajaran Saja</option>
                    <option value="bentrok" ${st.jadwalFilterRole === 'bentrok' ? 'selected' : ''}>⚠️ Hanya yang Bentrok (${globalConflicts.length})</option>
                </select>

                <button type="button" class="ks-btn-primary" style="white-space:nowrap;" onclick="window.print()">
                    🖨️ Cetak Jadwal Sekolah
                </button>
            </div>
        </section>

        <div class="ks-pf-print-head">
            <h1>REKAPITULASI JADWAL PELAJARAN PER GURU</h1>
            <h2>${kur44Esc(ctx.school.nama)} (NPSN: ${kur44Esc(ctx.school.npsn)})</h2>
            <p>Total Guru Ditampilkan: ${filtered.length} • Dicetak pada ${kur44Esc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <div class="ks-kur44-teacher-stack">
            ${cardsHTML}
        </div>

        <div class="ks-pkg-print-sign ks-pd42-print-only">
            <div>
                <p>Mengetahui,<br>Kepala ${kur44Esc(ctx.school.nama)}</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${kur44Esc(syncedKepsek.nama)}</strong>
            </div>
        </div>
    `;
}

// =========================================================
// 3. RENDER SUB-TAB 4: BANK CAPAIAN PEMBELAJARAN (CP) FASE A–C
// =========================================================
function ksKurBuildTabCpHTML(sess, ctx, store) {
    const cpList = Array.isArray(store.cpList) ? store.cpList : [];
    const st = window._ksKur44State;
    const mapelOptions = kur44GetMapelList();
    const q = (st.cpSearch || '').trim().toLowerCase();

    const filtered = cpList.filter(cp => {
        if (st.cpFilterFase !== 'all' && cp.fase !== st.cpFilterFase) return false;
        if (st.cpFilterKelas !== 'all' && cp.kelas !== st.cpFilterKelas) return false;
        if (st.cpFilterMapel !== 'all' && cp.mapel !== st.cpFilterMapel) return false;
        if (q) {
            const hay = `${cp.kelas} ${cp.fase} ${cp.mapel} ${cp.elemen} ${cp.uraian}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    // Kelompokkan per Fase A, B, C agar tampilan terstruktur resmi
    const faseGroups = [
        { fase: 'Fase A', sub: 'Kelas I & Kelas II',  accent: '#0284c7' },
        { fase: 'Fase B', sub: 'Kelas III & Kelas IV', accent: '#059669' },
        { fase: 'Fase C', sub: 'Kelas V & Kelas VI',  accent: '#7c3aed' }
    ];

    const jmlA = cpList.filter(c => c.fase === 'Fase A').length;
    const jmlB = cpList.filter(c => c.fase === 'Fase B').length;
    const jmlC = cpList.filter(c => c.fase === 'Fase C').length;

    const syncedKepsek = typeof ksProfilGetSyncedKepsek === 'function'
        ? ksProfilGetSyncedKepsek(sess, ctx)
        : { nama: sess?.nama || 'Kepala Sekolah' };

    const groupedHTML = filtered.length === 0 ? `
        <section class="ks-pf-card">
            <div class="ks-pf-empty-box" style="padding:28px;">
                ${cpList.length === 0
                    ? 'Belum ada Capaian Pembelajaran (CP) yang diisikan. Klik <strong>+ Tambah Capaian Pembelajaran</strong> untuk mulai menyusun bank CP sekolah (contoh: <em>Kelas I • Fase A • Matematika</em>).'
                    : 'Tidak ada Capaian Pembelajaran yang cocok dengan filter atau pencarian Anda.'}
            </div>
        </section>
    ` : faseGroups.map(fg => {
        const items = filtered
            .filter(c => c.fase === fg.fase)
            .sort((a, b) => a.kelas.localeCompare(b.kelas) || a.mapel.localeCompare(b.mapel));
        if (items.length === 0) return '';

        return `
            <section class="ks-pf-card ks-kur44-cp-group">
                <div class="ks-kur44-cp-group-head">
                    <span class="ks-section-bar" style="background:${fg.accent};"></span>
                    <h3>${fg.fase} <small>(${fg.sub})</small></h3>
                    <span class="ks-section-count">${items.length} CP</span>
                </div>

                <div class="ks-kur44-cp-cards">
                    ${items.map(cp => `
                        <article class="ks-kur44-cp-item">
                            <div class="ks-kur44-cp-item-head">
                                <div class="ks-gtk-name-row">
                                    <span class="ks-kur44-badge-kelas">${kur44Esc(cp.kelas)}</span>
                                    <span class="ks-kur44-badge-fase" style="background:${fg.accent}18; color:${fg.accent};">${kur44Esc(cp.fase)}</span>
                                    <strong class="ks-kur44-cp-mapel">${kur44Esc(cp.mapel)}</strong>
                                    ${cp.elemen ? `<span class="ks-kur44-badge-elemen">Elemen: ${kur44Esc(cp.elemen)}</span>` : ''}
                                </div>
                                <div class="ks-kur44-cp-acts no-print">
                                    <span class="ks-pf-lock-badge is-locked">🔒 Terkunci</span>
                                    <button type="button" class="btn-sm btn-soft-primary" onclick="ksKur44BukaModalCp('${kur44Esc(cp.id)}')">
                                        ✏️ Edit
                                    </button>
                                    <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus CP" onclick="ksKur44HapusCp('${kur44Esc(cp.id)}')">
                                        🗑️
                                    </button>
                                </div>
                            </div>

                            <div class="ks-kur44-cp-body">
                                <span class="ks-kur44-cp-lbl">Capaian Pembelajaran:</span>
                                <p>${kur44Esc(cp.uraian).replace(/\n/g, '<br>')}</p>
                            </div>

                            <div class="ks-kur44-cp-foot">
                                <span>Tahun Pelajaran: <strong>${kur44Esc(cp.tahunPelajaran || '2026/2027')}</strong></span>
                                ${cp.updatedAt ? `<span>• Disimpan ${kur44Esc(kur44FormatWaktu(cp.updatedAt))}</span>` : ''}
                            </div>
                        </article>
                    `).join('')}
                </div>
            </section>
        `;
    }).join('');

    return `
        <section class="ks-pkg-summary-grid no-print">
            <div class="ks-pkg-sum-card">
                <span>Total Bank CP Sekolah</span>
                <strong>${cpList.length}</strong>
                <small>Terkunci otomatis setelah disimpan</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Fase A (Kelas I – II)</span>
                <strong style="color:#0284c7;">${jmlA}</strong>
                <small>Capaian Pembelajaran Fase A</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Fase B (Kelas III – IV)</span>
                <strong style="color:#059669;">${jmlB}</strong>
                <small>Capaian Pembelajaran Fase B</small>
            </div>
            <div class="ks-pkg-sum-card">
                <span>Fase C (Kelas V – VI)</span>
                <strong style="color:#7c3aed;">${jmlC}</strong>
                <small>Capaian Pembelajaran Fase C</small>
            </div>
        </section>

        <section class="ks-gtk-toolbar-card no-print">
            <div class="ks-gtk-filter-row" style="margin-bottom:10px;">
                <input type="text" class="form-control ks-gtk-search ks-kur44-cpsearch"
                    placeholder="🔍 Cari mata pelajaran, elemen, atau isi capaian pembelajaran..."
                    value="${kur44Esc(st.cpSearch)}"
                    oninput="ksKur44SetFilter('cpSearch', this.value)">

                <button type="button" class="ks-btn-primary" style="white-space:nowrap;" onclick="ksKur44BukaModalCp('')">
                    + Tambah Capaian Pembelajaran
                </button>
                <button type="button" class="ks-btn-outline" style="white-space:nowrap;" onclick="window.print()">
                    🖨️ Cetak Bank CP
                </button>
            </div>

            <div class="ks-gtk-filter-row">
                <select class="form-control ks-gtk-sel" onchange="ksKur44SetFilter('cpFilterFase', this.value)">
                    <option value="all" ${st.cpFilterFase === 'all' ? 'selected' : ''}>Semua Fase (A–C)</option>
                    <option value="Fase A" ${st.cpFilterFase === 'Fase A' ? 'selected' : ''}>Fase A (Kelas I–II)</option>
                    <option value="Fase B" ${st.cpFilterFase === 'Fase B' ? 'selected' : ''}>Fase B (Kelas III–IV)</option>
                    <option value="Fase C" ${st.cpFilterFase === 'Fase C' ? 'selected' : ''}>Fase C (Kelas V–VI)</option>
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksKur44SetFilter('cpFilterKelas', this.value)">
                    <option value="all" ${st.cpFilterKelas === 'all' ? 'selected' : ''}>Semua Kelas (I–VI)</option>
                    ${KS_KUR44_KELAS_FASE.map(kf => `<option value="${kf.kelas}" ${st.cpFilterKelas === kf.kelas ? 'selected' : ''}>${kf.kelas} (${kf.fase})</option>`).join('')}
                </select>

                <select class="form-control ks-gtk-sel" onchange="ksKur44SetFilter('cpFilterMapel', this.value)">
                    <option value="all" ${st.cpFilterMapel === 'all' ? 'selected' : ''}>Semua Mata Pelajaran</option>
                    ${mapelOptions.map(m => `<option value="${kur44Esc(m)}" ${st.cpFilterMapel === m ? 'selected' : ''}>${kur44Esc(m)}</option>`).join('')}
                </select>
            </div>
        </section>

        <div class="ks-pf-print-head">
            <h1>BANK CAPAIAN PEMBELAJARAN (CP) SATUAN PENDIDIKAN</h1>
            <h2>${kur44Esc(ctx.school.nama)} (NPSN: ${kur44Esc(ctx.school.npsn)})</h2>
            <p>Total CP Ditampilkan: ${filtered.length} • Dicetak pada ${kur44Esc(typeof ksFormatTanggalHariIni === 'function' ? ksFormatTanggalHariIni() : '')}</p>
        </div>

        <div class="ks-pf-stack">
            ${groupedHTML}
        </div>

        <div class="ks-pkg-print-sign ks-pd42-print-only">
            <div>
                <p>Mengetahui,<br>Kepala ${kur44Esc(ctx.school.nama)}</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${kur44Esc(syncedKepsek.nama)}</strong>
            </div>
        </div>
    `;
}

// =========================================================
// 4. MODAL TAMBAH / EDIT CAPAIAN PEMBELAJARAN (SIMPAN & KUNCI)
// =========================================================
function ksKur44TutupModal() {
    const root = document.getElementById('ks-kur-modal-root');
    if (root) root.innerHTML = '';
}

function ksKur44SinkronFaseDariKelas(kelasVal) {
    const found = KS_KUR44_KELAS_FASE.find(x => x.kelas === kelasVal);
    const faseEl = document.getElementById('cp-in-fase');
    if (found && faseEl) faseEl.value = found.fase;
}

function ksKur44BukaModalCp(editId = '') {
    if (!window._ksKurLastCtx) return;
    const { ctx } = window._ksKurLastCtx;
    const store = ksKurGetSchoolStore(ctx.school.id);
    const cur = editId ? (store.cpList || []).find(c => c.id === editId) : null;
    const mapelOptions = kur44GetMapelList();

    const root = document.getElementById('ks-kur-modal-root');
    if (!root) return;

    root.innerHTML = `
        <div class="modal-backdrop" onclick="ksKur44TutupModal()">
            <div class="modal-box adm-modal-compact" style="max-width: 610px;" onclick="event.stopPropagation()">
                <div class="modal-head">
                    <div>
                        <span class="shortcut-tag" style="background:#d1fae5; color:#065f46;">CAPAIAN PEMBELAJARAN (CP)</span>
                        <h3>${cur ? '✏️ Edit Capaian Pembelajaran' : '🎯 Tambah Capaian Pembelajaran'}</h3>
                        <p>Isi CP per Kelas, Fase, dan Mata Pelajaran. Data otomatis terkunci setelah disimpan.</p>
                    </div>
                    <button type="button" class="modal-close" onclick="ksKur44TutupModal()">✕</button>
                </div>

                <form class="adm-modal-form" onsubmit="ksKur44SimpanCp(event, '${kur44Esc(editId)}')">
                    <div class="adm-modal-scroll">
                        <div class="ks-pf-grid-3">
                            <div class="form-group">
                                <label for="cp-in-kelas">Kelas *</label>
                                <select id="cp-in-kelas" class="form-control" required onchange="ksKur44SinkronFaseDariKelas(this.value)">
                                    ${KS_KUR44_KELAS_FASE.map(kf => `<option value="${kf.kelas}" ${(cur?.kelas || 'Kelas I') === kf.kelas ? 'selected' : ''}>${kf.kelas}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="cp-in-fase">Fase (Otomatis) *</label>
                                <select id="cp-in-fase" class="form-control" required>
                                    ${['Fase A', 'Fase B', 'Fase C'].map(f => `<option value="${f}" ${(cur?.fase || 'Fase A') === f ? 'selected' : ''}>${f}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="cp-in-tp">Tahun Pelajaran</label>
                                <input type="text" id="cp-in-tp" class="form-control" placeholder="2026/2027" value="${kur44Esc(cur?.tahunPelajaran || '2026/2027')}">
                            </div>
                        </div>

                        <div class="ks-pf-grid-2">
                            <div class="form-group">
                                <label for="cp-in-mapel">Mata Pelajaran *</label>
                                <select id="cp-in-mapel" class="form-control" required>
                                    ${mapelOptions.map(m => `<option value="${kur44Esc(m)}" ${(cur?.mapel || 'Matematika') === m ? 'selected' : ''}>${kur44Esc(m)}</option>`).join('')}
                                </select>
                            </div>
                            <div class="form-group">
                                <label for="cp-in-elemen">Elemen CP (Opsional)</label>
                                <input type="text" id="cp-in-elemen" class="form-control"
                                    placeholder="Contoh: Bilangan / Membaca & Memirsa / Pemahaman IPAS"
                                    value="${kur44Esc(cur?.elemen || '')}">
                            </div>
                        </div>

                        <div class="form-group">
                            <label for="cp-in-uraian">Uraian Capaian Pembelajaran *</label>
                            <textarea id="cp-in-uraian" class="form-control" rows="6"
                                placeholder="Contoh: Pada akhir Fase A, peserta didik menunjukkan pemahaman dan memiliki intuisi bilangan (number sense) pada bilangan cacah sampai 100..."
                                required>${kur44Esc(cur?.uraian || '')}</textarea>
                        </div>
                    </div>

                    <div class="modal-actions adm-modal-footer-sticky">
                        <button type="button" class="btn btn-secondary" onclick="ksKur44TutupModal()">Batal</button>
                        <button type="submit" class="btn btn-primary">💾 Simpan & Kunci CP</button>
                    </div>
                </form>
            </div>
        </div>
    `;
}

function ksKur44SimpanCp(event, editId) {
    event.preventDefault();
    if (!window._ksKurLastCtx) return;
    const { sess, ctx } = window._ksKurLastCtx;
    const store = ksKurGetSchoolStore(ctx.school.id);

    const payload = {
        id:             editId || ('cp_' + Date.now()),
        kelas:          document.getElementById('cp-in-kelas')?.value || 'Kelas I',
        fase:           document.getElementById('cp-in-fase')?.value || 'Fase A',
        tahunPelajaran: (document.getElementById('cp-in-tp')?.value || '2026/2027').trim(),
        mapel:          document.getElementById('cp-in-mapel')?.value || 'Matematika',
        elemen:         (document.getElementById('cp-in-elemen')?.value || '').trim(),
        uraian:         (document.getElementById('cp-in-uraian')?.value || '').trim(),
        locked:         true,
        updatedAt:      new Date().toISOString()
    };

    if (!payload.uraian) return;

    const idx = editId ? store.cpList.findIndex(c => c.id === editId) : -1;
    if (idx !== -1) store.cpList[idx] = payload;
    else store.cpList.unshift(payload);

    ksKurSaveSchoolStore(ctx.school.id, store);
    ksKur44TutupModal();
    if (typeof catatLogAktivitasAdmin === 'function') {
        catatLogAktivitasAdmin('Simpan Capaian Pembelajaran', 'Portal Kepala Sekolah', `${payload.kelas} (${payload.fase}) — ${payload.mapel}`, sess);
    }
    if (typeof showToast === 'function') showToast('🔒 Capaian Pembelajaran berhasil disimpan dan dikunci.', 'success');
    if (typeof ksKurRefreshUI === 'function') ksKurRefreshUI();
}

function ksKur44HapusCp(cpId) {
    if (!window._ksKurLastCtx) return;
    if (!confirm('Hapus Capaian Pembelajaran ini dari bank CP sekolah?')) return;
    const { ctx } = window._ksKurLastCtx;
    const store = ksKurGetSchoolStore(ctx.school.id);
    store.cpList = store.cpList.filter(c => c.id !== cpId);
    ksKurSaveSchoolStore(ctx.school.id, store);
    if (typeof showToast === 'function') showToast('Capaian Pembelajaran dihapus.', 'info');
    if (typeof ksKurRefreshUI === 'function') ksKurRefreshUI();
}

// =========================================================
// 5. FILTER & REGISTRASI SUB-TAB 2 & 4 KE KURIKULUM
// =========================================================
function ksKur44SetFilter(key, val) {
    window._ksKur44State[key] = val;
    if (typeof ksKurRefreshUI === 'function') ksKurRefreshUI();
    if (key === 'jadwalSearch' || key === 'cpSearch') {
        const cls = key === 'jadwalSearch' ? '.ks-kur44-jsearch' : '.ks-kur44-cpsearch';
        const inp = document.querySelector(cls);
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

window.KEPSEK_KUR_TAB_RENDERERS = window.KEPSEK_KUR_TAB_RENDERERS || {};
window.KEPSEK_KUR_TAB_RENDERERS.jadwal = function (sess, ctx) {
    return ksKurBuildTabJadwalHTML(sess, ctx);
};
window.KEPSEK_KUR_TAB_RENDERERS.cp = function (sess, ctx, store) {
    return ksKurBuildTabCpHTML(sess, ctx, store);
};