/* =========================================================
   TAHAP 75: PENGAYAAN & REMEDIAL OTOMATIS (TAB 5) +
   BRANKAS PAKET ASESMEN DI REKAP PENILAIAN & CETAK BUNDEL
   - PEMILAHAN OTOMATIS SISWA REMEDIAL & PENGAYAAN DARI KKTP
   - DETEKSI OTOMATIS NOMOR SOAL & TP YANG BELUM DIKUASAI
   - KEBIJAKAN NILAI PERBAIKAN + SINKRON BALIK PENILAIAN AKADEMIK
   - BRANKAS PAKET ASESMEN (FILTER, 6 INDIKATOR & CETAK BUNDEL)
   ========================================================= */

const RE75_BENTUK_REMEDIAL = [
    'Bimbingan Perorangan',
    'Belajar Kelompok Kecil',
    'Pembelajaran Ulang (Konsep Inti)',
    'Pemanfaatan Tutor Sebaya',
    'Tugas Terstruktur & Latihan Ulang'
];

const RE75_BENTUK_PENGAYAAN = [
    'Soal Tantangan HOTS / Pemecahan Masalah',
    'Tutor Sebaya (Mendampingi Teman)',
    'Proyek Mini Kontekstual',
    'Eksplorasi Materi Lanjutan & Membaca Mandiri'
];

const RE75_POLICIES = {
    kktp_cap: { code: 'kktp_cap', label: 'Maksimal Sebatas KKTP (Standar Sekolah)' },
    highest:  { code: 'highest',  label: 'Ambil Nilai Tertinggi (Awal vs Remedial)' },
    average:  { code: 'average',  label: 'Rata-rata Nilai Awal & Remedial' }
};

window._re75State = {
    brankasClassId: '',
    brankasSearch: '',
    brankasSem: 'all',
    brankasMapel: 'all',
    brankasJenis: 'all'
};

// =========================================================
// 1. HELPER DETEKSI SOAL SALAH, KALKULASI NILAI AKHIR & KELENGKAPAN
// =========================================================
function re75Core() {
    return window.GuruAsesmenCore || null;
}

function re75GetKepsekNameForPrint(schoolId) {
    try {
        if (typeof ksProfilGetData === 'function') {
            const pf = ksProfilGetData(schoolId);
            if (pf?.identitas?.kepalaSekolah) return pf.identitas.kepalaSekolah;
        }
        const users = typeof initAdminUsersIfEmpty === 'function' ? initAdminUsersIfEmpty() : [];
        const ks = users.find(u => u.schoolId === schoolId && u.role === 'kepsek' && u.status !== 'nonaktif');
        if (ks?.nama) return ks.nama;
    } catch (e) {}
    return 'Kepala Sekolah';
}

function re75GetWrongQuestions(paket, studentId) {
    const qs = Array.isArray(paket?.questions) ? paket.questions : [];
    const kisiByNo = new Map((Array.isArray(paket?.kisiKisi) ? paket.kisiKisi : []).map(k => [Number(k.noSoal), k]));
    const rowScores = paket?.scores?.[studentId] || {};
    const wrongs = [];

    qs.forEach(q => {
        const bobot = Number(q.bobot) || 1;
        const raw = rowScores[q.id];
        if (raw === undefined || raw === null || raw === '') return;
        const val = Number(raw) || 0;
        // Dianggap belum dikuasai jika skor < 60% bobot soal
        if (val < bobot * 0.6) {
            const ks = kisiByNo.get(Number(q.no));
            wrongs.push({
                no: Number(q.no),
                tipe: q.tipe || 'PG',
                skor: val,
                bobot,
                tp: (q.tp || ks?.tp || '').trim()
            });
        }
    });
    return wrongs;
}

function re75CalcFinalRemedialScore(nilaiAwal, nilaiRemRaw, kktp, policy = 'kktp_cap') {
    if (nilaiRemRaw === undefined || nilaiRemRaw === null || String(nilaiRemRaw).trim() === '') {
        return null;
    }
    const rem = Math.max(0, Math.min(100, Number(nilaiRemRaw)));
    if (isNaN(rem)) return null;
    const awal = Number(nilaiAwal) || 0;
    const ambang = Number(kktp) || 75;

    if (policy === 'highest') {
        return Math.round(Math.max(awal, rem) * 10) / 10;
    }
    if (policy === 'average') {
        return Math.round(Math.max(awal, (awal + rem) / 2) * 10) / 10;
    }
    // Default 'kktp_cap': nilai perbaikan maksimal sebatas KKTP (tidak boleh lebih rendah dari nilai awal)
    if (rem >= ambang) return Math.max(awal, ambang);
    return Math.round(Math.max(awal, rem) * 10) / 10;
}

function re75PartitionStudents(paket, students) {
    const core = re75Core();
    const kktpCfg = typeof window.an74EnsureKktp === 'function'
        ? window.an74EnsureKktp(paket)
        : { ambang: Number(paket?.kktpAmbang) || 75, pengayaanMin: 90 };
    const ambang = Number(kktpCfg.ambang || paket?.kktpAmbang) || 75;
    const pengayaanMin = Number(kktpCfg.pengayaanMin) || 90;
    const stats = core.computeClassStats(paket, students, 'round');

    const remedialList = [];
    const pengayaanList = [];
    const tuntasBiasa = [];

    (students || []).forEach(sw => {
        const res = stats.results.get(sw.id);
        if (!res || !res.hasAnyScore) return;

        if (res.nilai < ambang) {
            const wrongs = re75GetWrongQuestions(paket, sw.id);
            const uniqueTps = Array.from(new Set(wrongs.map(w => w.tp).filter(Boolean)));
            const rec = paket.remedial?.[sw.id] || {};
            remedialList.push({
                sw,
                res,
                wrongs,
                uniqueTps,
                rec
            });
        } else if (res.nilai >= pengayaanMin) {
            const rec = paket.pengayaan?.[sw.id] || {};
            pengayaanList.push({
                sw,
                res,
                rec
            });
        } else {
            tuntasBiasa.push({ sw, res });
        }
    });

    return {
        ambang,
        pengayaanMin,
        stats,
        remedialList,
        pengayaanList,
        tuntasBiasa
    };
}

function re75GetPaketCompleteness(paket, students) {
    const core = re75Core();
    const stats = core.computeClassStats(paket, students, 'round');
    const hasSkor = stats.countDinilai > 0;
    const hasKktp = Boolean(paket.kktpConfig);
    const hasKisi = Array.isArray(paket.kisiKisi) && paket.kisiKisi.length > 0;
    const hasKognitif = (Array.isArray(paket.questions) && paket.questions.length > 0) || hasKisi;
    const hasTT = Boolean(paket.tataTertib);

    const remEntries = Object.values(paket.remedial || {}).filter(r => r && (r.nilaiRemedial !== '' && r.nilaiRemedial !== undefined || r.status === 'selesai'));
    const pengEntries = Object.values(paket.pengayaan || {}).filter(p => p && p.status === 'selesai');
    const hasRemPeng = (hasSkor && stats.countRemedial === 0) || remEntries.length > 0 || pengEntries.length > 0;

    const checks = [
        { key: 'skor',      label: '📊 Skor',       done: hasSkor,     route: `/guru/analisis-nilai/${encodeURIComponent(paket.id)}` },
        { key: 'kktp',      label: '🎯 KKTP',       done: hasKktp,     route: `/guru/perangkat-asesmen/${encodeURIComponent(paket.id)}/kktp` },
        { key: 'kisikisi',  label: '📋 Kisi-Kisi',  done: hasKisi,     route: `/guru/perangkat-asesmen/${encodeURIComponent(paket.id)}/kisikisi` },
        { key: 'kognitif',  label: '🧠 Kognitif',   done: hasKognitif, route: `/guru/perangkat-asesmen/${encodeURIComponent(paket.id)}/kognitif` },
        { key: 'tatatertib',label: '📜 Tata Tertib',done: hasTT,       route: `/guru/perangkat-asesmen/${encodeURIComponent(paket.id)}/tatatertib` },
        { key: 'remedial',  label: '🚀 Rem/Peng',   done: hasRemPeng,  route: `/guru/perangkat-asesmen/${encodeURIComponent(paket.id)}/remedial` }
    ];

    const doneCount = checks.filter(c => c.done).length;
    const pct = Math.round((doneCount / checks.length) * 100);
    return { checks, doneCount, total: checks.length, pct, stats };
}

// =========================================================
// 2. TAB 5 STUDIO PERANGKAT: PENGAYAAN & REMEDIAL OTOMATIS
// =========================================================
function re75BuildTabRemedialPengayaanHTML(paket, students, activeClass, school, sess, isReadOnly) {
    const core = re75Core();
    const part = re75PartitionStudents(paket, students);
    const policy = paket.remedialPolicy || 'kktp_cap';

    const remSelesai = part.remedialList.filter(item => {
        const f = item.rec.nilaiAkhir;
        return f !== undefined && f !== null && f !== '' && Number(f) >= part.ambang;
    }).length;
    const pengSelesai = part.pengayaanList.filter(item => item.rec.status === 'selesai').length;

    return `
        <!-- Pita Ringkasan Tindak Lanjut & Kebijakan Nilai -->
        <section class="ks-pf-card no-print" style="margin-bottom:16px; padding:16px 18px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🚀 Program Remedial & Pengayaan Otomatis</h3>
                        <span class="ks-active-pill">KKTP ≥ ${part.ambang} • Pengayaan ≥ ${part.pengayaanMin}</span>
                    </div>
                    <p>Daftar siswa dipilah otomatis dari <strong>Meja Analisis Nilai</strong>. Nilai remedial yang disinkronkan langsung memperbarui <strong>Penilaian Akademik</strong> tanpa menghapus catatan nilai awal.</p>
                </div>
                <div style="display:flex; gap:7px; flex-wrap:wrap;">
                    ${!isReadOnly && (part.remedialList.length > 0 || part.pengayaanList.length > 0) ? `
                        <button type="button" class="ks-btn-primary" onclick="re75SimpanDanSinkronkanSemua()">
                            🔄 Simpan & Sinkronkan Nilai ke Penilaian Akademik
                        </button>
                    ` : ''}
                    <button type="button" class="ks-btn-outline" onclick="re75PrintRemedialPengayaan()">
                        🖨️ Cetak Remedial & Pengayaan
                    </button>
                </div>
            </div>

            <div class="an73-stats-bar" style="grid-template-columns:repeat(4, minmax(0, 1fr)); margin-bottom:12px;">
                <div class="an73-stat-tile">
                    <span>Siswa Dinilai</span>
                    <strong>${part.stats.countDinilai} / ${part.stats.countSiswa}</strong>
                    <small>Rata-rata awal ${part.stats.rataRata}</small>
                </div>
                <div class="an73-stat-tile ${part.remedialList.length > 0 ? 'is-warn' : 'is-ok'}">
                    <span>Daftar Remedial (&lt; ${part.ambang})</span>
                    <strong>${part.remedialList.length} siswa</strong>
                    <small>${remSelesai} tuntas pasca-remedial</small>
                </div>
                <div class="an73-stat-tile is-ok">
                    <span>Daftar Pengayaan (≥ ${part.pengayaanMin})</span>
                    <strong>${part.pengayaanList.length} siswa</strong>
                    <small>${pengSelesai} terlaksana</small>
                </div>
                <div class="an73-stat-tile">
                    <span>Tuntas Reguler (${part.ambang}–${part.pengayaanMin - 1})</span>
                    <strong>${part.tuntasBiasa.length} siswa</strong>
                    <small>Lanjut materi berikutnya</small>
                </div>
            </div>

            <div class="an73-toolbar" style="margin-bottom:0;">
                <div style="display:flex; align-items:center; gap:9px; flex-wrap:wrap;">
                    <strong style="font-size:0.8rem; color:#0f172a;">⚖️ Kebijakan Nilai Akhir Remedial:</strong>
                    <select id="re75-policy-sel" class="form-control" style="width:auto; padding:5px 10px; font-size:0.8rem;"
                        ${isReadOnly ? 'disabled' : ''} onchange="re75ChangePolicy(this.value)">
                        ${Object.values(RE75_POLICIES).map(p => `<option value="${p.code}" ${policy === p.code ? 'selected' : ''}>${p.label}</option>`).join('')}
                    </select>
                </div>
                <div class="siswa-cell-sub">
                    Lencana <strong>R</strong> menandakan nilai telah melalui proses perbaikan/remedial.
                </div>
            </div>
        </section>

        <!-- BAGIAN A: DAFTAR REMEDIAL OTOMATIS -->
        <section class="ks-pf-card no-print" style="margin-bottom:16px;">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🛠️ A. Daftar Siswa Program Remedial (${part.remedialList.length} Siswa)</h3>
                        ${part.remedialList.length === 0 && part.stats.countDinilai > 0 ? `<span class="ks-active-pill">✓ 100% Tuntas KKTP</span>` : ''}
                    </div>
                    <p>Menampilkan otomatis nomor soal & Tujuan Pembelajaran yang masih salah agar bimbingan tepat sasaran.</p>
                </div>
            </div>

            ${part.stats.countDinilai === 0 ? `
                <div class="ks-pf-empty-box" style="padding:24px;">
                    Skor siswa belum diisi di <strong>Meja Analisis Nilai</strong>. Isi skor terlebih dahulu agar daftar remedial terbentuk otomatis.
                </div>
            ` : (part.remedialList.length === 0 ? `
                <div class="ks-kur44-clean-banner" style="margin:0;">
                    🎉 <strong>Seluruh siswa (${part.stats.countDinilai} siswa) telah mencapai KKTP (≥ ${part.ambang})!</strong> Tidak ada siswa yang memerlukan remedial pada paket penilaian ini.
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:36px;" class="col-center">No</th>
                                <th style="min-width:165px;">Nama Siswa & Nilai Awal</th>
                                <th style="min-width:190px;">Butir Soal / TP Belum Dikuasai</th>
                                <th style="width:195px;">Bentuk Pelaksanaan Remedial</th>
                                <th style="width:92px;" class="col-center">Nilai Remedial</th>
                                <th style="width:95px;" class="col-center">Nilai Akhir</th>
                                <th style="min-width:150px;">Catatan Hasil</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${part.remedialList.map((item, idx) => {
                                const sid = item.sw.id;
                                const rec = item.rec || {};
                                const remVal = (rec.nilaiRemedial !== undefined && rec.nilaiRemedial !== null) ? rec.nilaiRemedial : '';
                                const finalVal = re75CalcFinalRemedialScore(item.res.nilai, remVal, part.ambang, policy);
                                const isTuntasNow = finalVal !== null && finalVal >= part.ambang;
                                const wrongNums = item.wrongs.map(w => `#${w.no}`).join(', ');

                                return `
                                    <tr>
                                        <td class="col-center">${idx + 1}</td>
                                        <td>
                                            <strong>${core.esc(item.sw.nama)}</strong>
                                            <div class="siswa-cell-sub">
                                                Nilai Awal: <strong style="color:#b91c1c;">${item.res.nilai}</strong> (Skor ${item.res.totalSkor}/${item.res.maxSkor})
                                            </div>
                                        </td>
                                        <td>
                                            ${wrongNums ? `<div class="re75-wrong-chips">Soal salah: <strong>${core.esc(wrongNums)}</strong></div>` : '<span class="siswa-cell-sub">-</span>'}
                                            ${item.uniqueTps.length > 0 ? `<div class="siswa-cell-sub" style="margin-top:3px;">TP: ${core.esc(item.uniqueTps.slice(0, 2).join('; '))}</div>` : ''}
                                        </td>
                                        <td>
                                            <select class="form-control" style="padding:5px 7px; font-size:0.78rem;"
                                                ${isReadOnly ? 'disabled' : ''}
                                                onchange="re75UpdateRemedialField('${core.esc(sid)}', 'bentuk', this.value)">
                                                ${RE75_BENTUK_REMEDIAL.map(b => `<option value="${core.esc(b)}" ${(rec.bentuk || RE75_BENTUK_REMEDIAL[0]) === b ? 'selected' : ''}>${core.esc(b)}</option>`).join('')}
                                            </select>
                                        </td>
                                        <td class="col-center">
                                            <input type="number" min="0" max="100" step="1"
                                                class="an73-score-input" style="width:68px;"
                                                placeholder="0–100"
                                                value="${remVal}"
                                                ${isReadOnly ? 'disabled' : ''}
                                                oninput="re75UpdateRemedialField('${core.esc(sid)}', 'nilaiRemedial', this.value, ${item.res.nilai}, ${part.ambang})">
                                        </td>
                                        <td class="col-center" id="re75-final-${core.esc(sid)}">
                                            ${finalVal !== null
                                                ? `<strong class="an73-nilai-val ${isTuntasNow ? 'is-ok' : 'is-rem'}">${finalVal}</strong> <span class="re75-r-badge" title="Nilai hasil remedial (Awal: ${item.res.nilai})">R</span>`
                                                : `<span class="siswa-cell-sub">Menunggu</span>`}
                                        </td>
                                        <td>
                                            <input type="text" class="form-control" style="padding:5px 8px; font-size:0.78rem;"
                                                placeholder="Catatan perbaikan..."
                                                value="${core.esc(rec.catatan || '')}"
                                                ${isReadOnly ? 'disabled' : ''}
                                                oninput="re75UpdateRemedialField('${core.esc(sid)}', 'catatan', this.value)">
                                        </td>
                                    </tr>
                                `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            `)}
        </section>

        <!-- BAGIAN B: DAFTAR PENGAYAAN OTOMATIS -->
        <section class="ks-pf-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🌟 B. Daftar Siswa Program Pengayaan (${part.pengayaanList.length} Siswa)</h3>
                        <span class="ks-group-chip">Nilai ≥ ${part.pengayaanMin}</span>
                    </div>
                    <p>Siswa dengan capaian sangat baik diberikan tantangan pengayaan untuk memperdalam pemahaman atau berperan sebagai tutor sebaya.</p>
                </div>
                ${!isReadOnly && part.pengayaanList.length > 0 ? `
                    <button type="button" class="btn-sm btn-soft-success" onclick="re75TandaiSemuaPengayaanSelesai()">
                        ✓ Tandai Semua Terlaksana
                    </button>
                ` : ''}
            </div>

            ${part.pengayaanList.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:22px;">
                    Belum ada siswa dengan nilai ≥ ${part.pengayaanMin}. Anda dapat menyesuaikan ambang Pengayaan pada Tab <strong>🎯 KKTP</strong>.
                </div>
            ` : `
                <div class="table-responsive">
                    <table class="data-table">
                        <thead>
                            <tr>
                                <th style="width:36px;" class="col-center">No</th>
                                <th style="min-width:170px;">Nama Siswa</th>
                                <th style="width:80px;" class="col-center">Nilai</th>
                                <th style="width:230px;">Bentuk Kegiatan Pengayaan</th>
                                <th>Catatan / Produk Hasil</th>
                                <th style="width:125px;" class="col-center">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${part.pengayaanList.map((item, idx) => {
                                const sid = item.sw.id;
                                const rec = item.rec || {};
                                return `
                                    <tr>
                                        <td class="col-center">${idx + 1}</td>
                                        <td><strong>${core.esc(item.sw.nama)}</strong></td>
                                        <td class="col-center"><strong class="an73-nilai-val is-ok">${item.res.nilai}</strong></td>
                                        <td>
                                            <select class="form-control" style="padding:5px 7px; font-size:0.78rem;"
                                                ${isReadOnly ? 'disabled' : ''}
                                                onchange="re75UpdatePengayaanField('${core.esc(sid)}', 'bentuk', this.value)">
                                                ${RE75_BENTUK_PENGAYAAN.map(b => `<option value="${core.esc(b)}" ${(rec.bentuk || RE75_BENTUK_PENGAYAAN[0]) === b ? 'selected' : ''}>${core.esc(b)}</option>`).join('')}
                                            </select>
                                        </td>
                                        <td>
                                            <input type="text" class="form-control" style="padding:5px 8px; font-size:0.78rem;"
                                                placeholder="Contoh: Berhasil membimbing 2 teman / menyelesaikan soal cerita HOTS"
                                                value="${core.esc(rec.catatan || '')}"
                                                ${isReadOnly ? 'disabled' : ''}
                                                oninput="re75UpdatePengayaanField('${core.esc(sid)}', 'catatan', this.value)">
                                        </td>
                                        <td class="col-center">
                                            <select class="form-control" style="padding:4px 6px; font-size:0.77rem;"
                                                ${isReadOnly ? 'disabled' : ''}
                                                onchange="re75UpdatePengayaanField('${core.esc(sid)}', 'status', this.value)">
                                                <option value="terjadwal" ${(rec.status || 'terjadwal') !== 'selesai' ? 'selected' : ''}>⏳ Terjadwal</option>
                                                <option value="selesai" ${rec.status === 'selesai' ? 'selected' : ''}>✅ Terlaksana</option>
                                            </select>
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

// Aksi Remedial & Pengayaan
function re75GetPerangkatContext() {
    const core = re75Core();
    if (!core || !window._an74State) return null;
    const sess = core.getSession();
    if (!sess) return null;
    const { school, allowedClasses } = core.getSchoolAndClasses(sess);
    const classId = window._an74State.selectedClassId;
    const activeClass = allowedClasses.find(c => c.id === classId) || { id: classId, namaKelas: 'Kelas' };
    const list = core.getClassPackages(classId);
    const paket = list.find(p => p.id === window._an74State.selectedPaketId) || null;
    const students = core.getStudentsForClass(classId);
    return { core, sess, school, activeClass, classId, list, paket, students };
}

function re75ChangePolicy(newPolicy) {
    const ctx = re75GetPerangkatContext();
    if (!ctx || !ctx.paket) return;
    ctx.paket.remedialPolicy = newPolicy;
    const part = re75PartitionStudents(ctx.paket, ctx.students);

    // Hitung ulang nilaiAkhir untuk semua siswa yang sudah diisi nilaiRemedial
    part.remedialList.forEach(item => {
        const rec = ctx.paket.remedial?.[item.sw.id];
        if (rec && rec.nilaiRemedial !== undefined && rec.nilaiRemedial !== '') {
            rec.nilaiAkhir = re75CalcFinalRemedialScore(item.res.nilai, rec.nilaiRemedial, part.ambang, newPolicy);
        }
    });

    ctx.paket.updatedAt = new Date().toISOString();
    ctx.core.saveClassPackages(ctx.classId, ctx.list);
    if (typeof window.an74RefreshUI === 'function') window.an74RefreshUI();
}

function re75UpdateRemedialField(studentId, field, value, nilaiAwal = 0, ambang = 75) {
    const ctx = re75GetPerangkatContext();
    if (!ctx || !ctx.paket) return;
    if (!ctx.paket.remedial) ctx.paket.remedial = {};
    const cur = ctx.paket.remedial[studentId] || {
        bentuk: RE75_BENTUK_REMEDIAL[0],
        nilaiRemedial: '',
        nilaiAkhir: null,
        catatan: '',
        tanggal: ctx.core.todayStr()
    };

    if (field === 'nilaiRemedial') {
        const clean = String(value ?? '').trim();
        cur.nilaiRemedial = clean === '' ? '' : Math.max(0, Math.min(100, Number(clean) || 0));
        const policy = ctx.paket.remedialPolicy || 'kktp_cap';
        cur.nilaiAkhir = re75CalcFinalRemedialScore(nilaiAwal, cur.nilaiRemedial, ambang, policy);
        cur.status = (cur.nilaiAkhir !== null && cur.nilaiAkhir >= ambang) ? 'selesai' : 'proses';

        const finEl = document.getElementById(`re75-final-${studentId}`);
        if (finEl) {
            if (cur.nilaiAkhir !== null) {
                const ok = cur.nilaiAkhir >= ambang;
                finEl.innerHTML = `<strong class="an73-nilai-val ${ok ? 'is-ok' : 'is-rem'}">${cur.nilaiAkhir}</strong> <span class="re75-r-badge">R</span>`;
            } else {
                finEl.innerHTML = `<span class="siswa-cell-sub">Menunggu</span>`;
            }
        }
    } else {
        cur[field] = value;
    }

    cur.updatedAt = new Date().toISOString();
    ctx.paket.remedial[studentId] = cur;
    ctx.paket.updatedAt = new Date().toISOString();
    ctx.core.saveClassPackages(ctx.classId, ctx.list);
}

function re75UpdatePengayaanField(studentId, field, value) {
    const ctx = re75GetPerangkatContext();
    if (!ctx || !ctx.paket) return;
    if (!ctx.paket.pengayaan) ctx.paket.pengayaan = {};
    const cur = ctx.paket.pengayaan[studentId] || {
        bentuk: RE75_BENTUK_PENGAYAAN[0],
        catatan: '',
        status: 'terjadwal',
        tanggal: ctx.core.todayStr()
    };
    cur[field] = value;
    cur.updatedAt = new Date().toISOString();
    ctx.paket.pengayaan[studentId] = cur;
    ctx.paket.updatedAt = new Date().toISOString();
    ctx.core.saveClassPackages(ctx.classId, ctx.list);
}

function re75TandaiSemuaPengayaanSelesai() {
    const ctx = re75GetPerangkatContext();
    if (!ctx || !ctx.paket) return;
    const part = re75PartitionStudents(ctx.paket, ctx.students);
    if (!ctx.paket.pengayaan) ctx.paket.pengayaan = {};
    const nowIso = new Date().toISOString();
    part.pengayaanList.forEach(item => {
        const cur = ctx.paket.pengayaan[item.sw.id] || {
            bentuk: RE75_BENTUK_PENGAYAAN[0],
            catatan: '',
            tanggal: ctx.core.todayStr()
        };
        cur.status = 'selesai';
        cur.updatedAt = nowIso;
        ctx.paket.pengayaan[item.sw.id] = cur;
    });
    ctx.paket.updatedAt = nowIso;
    ctx.core.saveClassPackages(ctx.classId, ctx.list);
    if (typeof showToast === 'function') showToast(`🌟 ${part.pengayaanList.length} siswa pengayaan ditandai Terlaksana.`, 'success');
    if (typeof window.an74RefreshUI === 'function') window.an74RefreshUI();
}

function re75SimpanDanSinkronkanSemua() {
    const ctx = re75GetPerangkatContext();
    if (!ctx || !ctx.paket) return;
    ctx.core.syncToPenilaian(ctx.paket, ctx.students, ctx.sess, false);
    if (typeof window.an74RefreshUI === 'function') window.an74RefreshUI();
}

// =========================================================
// 3. CETAK PROGRAM REMEDIAL & PENGAYAAN + CETAK BUNDEL 6 DOKUMEN
// =========================================================
function re75RunPrint(html) {
    if (typeof window.an74RunIsolatedPrint === 'function') {
        window.an74RunIsolatedPrint(html);
        return;
    }
    let stage = document.getElementById('an74-print-stage');
    if (!stage) {
        stage = document.createElement('div');
        stage.id = 'an74-print-stage';
        stage.className = 'an74-print-stage';
        document.body.appendChild(stage);
    }
    stage.innerHTML = html;
    document.body.classList.add('an74-printing');
    const cleanup = () => {
        document.body.classList.remove('an74-printing');
        window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1200);
}

function re75BuildRemedialPrintBody(paket, students, activeClass, school) {
    const core = re75Core();
    const part = re75PartitionStudents(paket, students);
    const policy = paket.remedialPolicy || 'kktp_cap';
    const jm = core.JENIS_ASESMEN[paket.jenis] || core.JENIS_ASESMEN.formatif;

    return `
        <h2>PROGRAM REMEDIAL & PENGAYAAN PESERTA DIDIK</h2>
        <p class="an74-print-meta">
            <strong>${core.esc(school.nama)}</strong> • ${core.esc(activeClass.namaKelas)} •
            Mata Pelajaran: <strong>${core.esc(paket.mapel)}</strong> • Semester ${core.esc(paket.semester || '1')}<br>
            Penilaian: <strong>${core.esc(jm.label)} — ${core.esc(paket.judul)}</strong> • KKTP: ${part.ambang} • Kebijakan: ${core.esc(RE75_POLICIES[policy]?.label || '')}
        </p>

        <h3>A. Pelaksanaan Program Remedial (${part.remedialList.length} Siswa)</h3>
        <table class="data-table">
            <thead>
                <tr>
                    <th style="width:28px;" class="col-center">No</th>
                    <th>Nama Siswa</th>
                    <th style="width:48px;" class="col-center">Awal</th>
                    <th>Soal/TP Belum Tuntas</th>
                    <th>Bentuk Remedial</th>
                    <th style="width:48px;" class="col-center">Rem</th>
                    <th style="width:52px;" class="col-center">Akhir</th>
                </tr>
            </thead>
            <tbody>
                ${part.remedialList.length === 0
                    ? `<tr><td colspan="7" class="col-center">Seluruh siswa telah tuntas mencapai KKTP (≥ ${part.ambang}).</td></tr>`
                    : part.remedialList.map((item, i) => {
                        const rec = item.rec || {};
                        const fin = re75CalcFinalRemedialScore(item.res.nilai, rec.nilaiRemedial, part.ambang, policy);
                        return `
                            <tr>
                                <td class="col-center">${i + 1}</td>
                                <td>${core.esc(item.sw.nama)}</td>
                                <td class="col-center">${item.res.nilai}</td>
                                <td><small>${core.esc(item.wrongs.map(w => `#${w.no}`).join(', ') || '-')}${item.uniqueTps[0] ? ' — ' + core.esc(item.uniqueTps[0]) : ''}</small></td>
                                <td><small>${core.esc(rec.bentuk || RE75_BENTUK_REMEDIAL[0])}</small></td>
                                <td class="col-center">${rec.nilaiRemedial !== '' && rec.nilaiRemedial !== undefined ? rec.nilaiRemedial : '-'}</td>
                                <td class="col-center"><strong>${fin !== null ? fin : '-'}</strong></td>
                            </tr>
                        `;
                    }).join('')}
            </tbody>
        </table>

        <h3 style="margin-top:14px;">B. Pelaksanaan Program Pengayaan (${part.pengayaanList.length} Siswa)</h3>
        <table class="data-table">
            <thead>
                <tr>
                    <th style="width:28px;" class="col-center">No</th>
                    <th>Nama Siswa</th>
                    <th style="width:50px;" class="col-center">Nilai</th>
                    <th>Bentuk Pengayaan</th>
                    <th>Catatan / Hasil</th>
                    <th style="width:74px;" class="col-center">Status</th>
                </tr>
            </thead>
            <tbody>
                ${part.pengayaanList.length === 0
                    ? `<tr><td colspan="6" class="col-center">Belum ada siswa pada rentang pengayaan (≥ ${part.pengayaanMin}).</td></tr>`
                    : part.pengayaanList.map((item, i) => {
                        const rec = item.rec || {};
                        return `
                            <tr>
                                <td class="col-center">${i + 1}</td>
                                <td>${core.esc(item.sw.nama)}</td>
                                <td class="col-center"><strong>${item.res.nilai}</strong></td>
                                <td><small>${core.esc(rec.bentuk || RE75_BENTUK_PENGAYAAN[0])}</small></td>
                                <td><small>${core.esc(rec.catatan || '-')}</small></td>
                                <td class="col-center">${rec.status === 'selesai' ? 'Terlaksana' : 'Terjadwal'}</td>
                            </tr>
                        `;
                    }).join('')}
            </tbody>
        </table>
    `;
}

function re75PrintRemedialPengayaan() {
    const ctx = re75GetPerangkatContext();
    if (!ctx || !ctx.paket) return;
    const core = ctx.core;
    const kepsekName = re75GetKepsekNameForPrint(ctx.school.id);

    re75RunPrint(`
        <div class="an74-print-doc">
            ${re75BuildRemedialPrintBody(ctx.paket, ctx.students, ctx.activeClass, ctx.school)}
            <div class="ks-sup47-print-dual-sign" style="display:flex; margin-top:26px;">
                <div>
                    <p>Mengetahui,<br>Kepala ${core.esc(ctx.school.nama)}</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${core.esc(kepsekName)}</strong>
                </div>
                <div>
                    <p>Guru ${core.esc(ctx.activeClass.namaKelas)},</p>
                    <div class="ks-pkg-sign-space"></div>
                    <strong>${core.esc(ctx.sess?.nama || 'Guru')}</strong>
                </div>
            </div>
        </div>
    `);
}

// 1-KLIK CETAK BUNDEL LENGKAP PAKET ASESMEN (6 DOKUMEN SIAP SUPERVISl)
function re75CetakBundelPaket(classId, paketId) {
    const core = re75Core();
    if (!core) return;
    const sess = core.getSession();
    const { school, classes } = core.getSchoolAndClasses(sess);
    const activeClass = classes.find(c => c.id === classId) || { id: classId, namaKelas: 'Kelas' };
    const paket = core.getClassPackages(classId).find(p => p.id === paketId);
    if (!paket) return;

    const students = core.getStudentsForClass(classId);
    const stats = core.computeClassStats(paket, students, 'round');
    const kktpCfg = typeof window.an74EnsureKktp === 'function' ? window.an74EnsureKktp(paket) : { ambang: paket.kktpAmbang || 75, intervals: [], rubrik: [] };
    const kisiList = typeof window.an74EnsureKisiFromQuestions === 'function' ? window.an74EnsureKisiFromQuestions(paket) : [];
    const cogRep = typeof window.an74ComputeCognitiveReport === 'function' ? window.an74ComputeCognitiveReport(paket, students) : null;
    const tt = paket.tataTertib || { judul: 'TATA TERTIB UJIAN', durasi: '-', alatTulis: '-', rules: [] };
    const jm = core.JENIS_ASESMEN[paket.jenis] || core.JENIS_ASESMEN.formatif;
    const kepsekName = re75GetKepsekNameForPrint(school.id);

    const dualSignHTML = `
        <div class="ks-sup47-print-dual-sign" style="display:flex; margin-top:26px;">
            <div>
                <p>Mengetahui,<br>Kepala ${core.esc(school.nama)}</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${core.esc(kepsekName)}</strong>
            </div>
            <div>
                <p>Guru ${core.esc(activeClass.namaKelas)},</p>
                <div class="ks-pkg-sign-space"></div>
                <strong>${core.esc(paket.guruNama || sess?.nama || 'Guru')}</strong>
            </div>
        </div>
    `;

    re75RunPrint(`
        <div class="an74-print-doc">
            <!-- BAGIAN 1: REKAP NILAI & HASIL ANALISIS -->
            <h2>BUNDEL PERANGKAT & REKAP PENILAIAN (${core.esc(jm.label.toUpperCase())})</h2>
            <p class="an74-print-meta">
                <strong>${core.esc(school.nama)}</strong> • ${core.esc(activeClass.namaKelas)} •
                Mata Pelajaran: <strong>${core.esc(paket.mapel)}</strong> • Semester ${core.esc(paket.semester || '1')}<br>
                Judul: <strong>${core.esc(paket.judul)}</strong> • Tanggal: ${core.esc(core.formatTanggal(paket.tanggal))} •
                Soal: ${(paket.questions || []).length} (Max Skor ${stats.maxSkor}) • KKTP: ${kktpCfg.ambang} • Rata-rata: ${stats.rataRata}
            </p>

            <h3>1. Rekap Nilai Siswa (Skor Butir, Nilai Awal & Nilai Akhir)</h3>
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:26px;" class="col-center">No</th>
                        <th>Nama Siswa</th>
                        <th style="width:65px;" class="col-center">Skor</th>
                        <th style="width:55px;" class="col-center">Awal</th>
                        <th style="width:55px;" class="col-center">Rem</th>
                        <th style="width:62px;" class="col-center">Akhir</th>
                        <th style="width:85px;" class="col-center">Status</th>
                    </tr>
                </thead>
                <tbody>
                    ${students.map((sw, i) => {
                        const r = stats.results.get(sw.id);
                        const remRec = paket.remedial?.[sw.id];
                        const fin = (remRec && remRec.nilaiAkhir !== null && remRec.nilaiAkhir !== undefined && remRec.nilaiAkhir !== '')
                            ? Number(remRec.nilaiAkhir)
                            : (r?.hasAnyScore ? r.nilai : null);
                        const ok = fin !== null && fin >= (Number(kktpCfg.ambang) || 75);
                        return `
                            <tr>
                                <td class="col-center">${i + 1}</td>
                                <td>${core.esc(sw.nama)}</td>
                                <td class="col-center">${r?.hasAnyScore ? `${r.totalSkor}/${r.maxSkor}` : '-'}</td>
                                <td class="col-center">${r?.hasAnyScore ? r.nilai : '-'}</td>
                                <td class="col-center">${remRec?.nilaiRemedial !== '' && remRec?.nilaiRemedial !== undefined ? remRec.nilaiRemedial : '-'}</td>
                                <td class="col-center"><strong>${fin !== null ? fin : '-'}</strong></td>
                                <td class="col-center">${fin !== null ? (ok ? 'Tuntas' : 'Remedial') : '-'}</td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>

            <!-- BAGIAN 2: KKTP & TATA TERTIB -->
            <div class="re75-page-break"></div>
            <h3>2. Kriteria Ketercapaian Tujuan Pembelajaran (KKTP)</h3>
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:90px;" class="col-center">Interval</th>
                        <th style="width:180px;">Ketercapaian</th>
                        <th>Tindak Lanjut</th>
                    </tr>
                </thead>
                <tbody>
                    ${(kktpCfg.intervals || []).map(iv => `
                        <tr>
                            <td class="col-center"><strong>${iv.min} – ${iv.max}</strong></td>
                            <td>${core.esc(iv.label)}</td>
                            <td>${core.esc(iv.tindakLanjut)}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>

            ${Array.isArray(tt.rules) && tt.rules.length > 0 ? `
                <h3 style="margin-top:16px;">3. ${core.esc(tt.judul || 'Tata Tertib Ujian')} (${core.esc(tt.durasi || '-')})</h3>
                <ol class="an74-print-rules-ol">
                    ${tt.rules.map(r => `<li>${core.esc(r)}</li>`).join('')}
                </ol>
            ` : ''}

            <!-- BAGIAN 3: KISI-KISI & ANALISIS KOGNITIF -->
            <div class="re75-page-break"></div>
            <h3>4. Kisi-Kisi & Analisis Kognitif Butir Soal</h3>
            ${cogRep ? `
                <p style="font-size:8.6pt; margin:0 0 8px;">
                    Sebaran Kognitif: <strong>L1 (C1–C2): ${cogRep.lvCounts.L1} (${cogRep.pctL1}%)</strong> |
                    <strong>L2 (C3): ${cogRep.lvCounts.L2} (${cogRep.pctL2}%)</strong> |
                    <strong>L3 HOTS (C4–C6): ${cogRep.lvCounts.L3} (${cogRep.pctL3}%)</strong> • ${core.esc(cogRep.balanceNote)}
                </p>
            ` : ''}
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:32px;" class="col-center">No</th>
                        <th>TP & Indikator Soal</th>
                        <th style="width:48px;" class="col-center">Bentuk</th>
                        <th style="width:70px;" class="col-center">Kognitif</th>
                        <th style="width:42px;" class="col-center">Bbt</th>
                        <th style="width:52px;" class="col-center">% Benar</th>
                        <th style="width:62px;" class="col-center">Tingkat</th>
                    </tr>
                </thead>
                <tbody>
                    ${kisiList.map(k => {
                        const cr = cogRep?.itemRows?.find(x => x.noSoal === Number(k.noSoal));
                        return `
                            <tr>
                                <td class="col-center">${k.noSoal}</td>
                                <td><strong>${core.esc(k.tp || '-')}</strong>${k.indikator ? `<br><small>${core.esc(k.indikator)}</small>` : ''}</td>
                                <td class="col-center">${core.esc(k.tipe)}</td>
                                <td class="col-center">${core.esc(k.level)} (${core.esc(k.kognitif)})</td>
                                <td class="col-center">${k.bobot}</td>
                                <td class="col-center">${cr && cr.pIndex !== null ? cr.pIndex + '%' : '-'}</td>
                                <td class="col-center"><small>${cr ? cr.kesukaran : '-'}</small></td>
                            </tr>
                        `;
                    }).join('')}
                </tbody>
            </table>

            <!-- BAGIAN 4: REMEDIAL & PENGAYAAN -->
            <div class="re75-page-break"></div>
            ${re75BuildRemedialPrintBody(paket, students, activeClass, school)}

            ${dualSignHTML}
        </div>
    `);
}

// =========================================================
// 4. BRANKAS PAKET ASESMEN (TERPASANG DI REKAP PENILAIAN & RUTE MANDIRI)
// =========================================================
function re75BuildBrankasWidgetHTML(sess, isStandalone = false) {
    const core = re75Core();
    if (!core || !sess) return '';

    const { school, allowedClasses, isGuruMapel } = core.getSchoolAndClasses(sess);
    const st = window._re75State;

    if (!st.brankasClassId || !allowedClasses.some(c => c.id === st.brankasClassId)) {
        st.brankasClassId = allowedClasses[0]?.id || sess.classId || '';
    }

    const activeClass = allowedClasses.find(c => c.id === st.brankasClassId) || { id: st.brankasClassId, namaKelas: 'Kelas' };
    const students = core.getStudentsForClass(activeClass.id);
    const allPakets = core.getClassPackages(activeClass.id).sort((a, b) =>
        String(b.tanggal || '').localeCompare(String(a.tanggal || '')) || String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );

    const mapelList = Array.from(new Set(allPakets.map(p => p.mapel).filter(Boolean))).sort();
    const q = (st.brankasSearch || '').trim().toLowerCase();

    const filtered = allPakets.filter(p => {
        if (st.brankasSem !== 'all' && String(p.semester || '1') !== st.brankasSem) return false;
        if (st.brankasMapel !== 'all' && p.mapel !== st.brankasMapel) return false;
        if (st.brankasJenis !== 'all' && p.jenis !== st.brankasJenis) return false;
        if (q) {
            const hay = `${p.judul} ${p.mapel} ${p.tpText || ''} ${p.jenis}`.toLowerCase();
            if (!hay.includes(q)) return false;
        }
        return true;
    });

    const enriched = filtered.map(p => ({ paket: p, comp: re75GetPaketCompleteness(p, students) }));
    const readyCount = enriched.filter(x => x.comp.doneCount >= 5).length;
    const totalRemedialAktif = enriched.reduce((acc, x) => {
        const part = re75PartitionStudents(x.paket, students);
        const belum = part.remedialList.filter(it => {
            const fin = it.rec?.nilaiAkhir;
            return fin === undefined || fin === null || fin === '' || Number(fin) < part.ambang;
        }).length;
        return acc + belum;
    }, 0);

    return `
        <section id="guru-re75-brankas-section" class="ks-pf-card re75-brankas-card no-print">
            <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                <div>
                    <div class="ks-pf-title-row">
                        <h3>🗂️ Brankas Paket Asesmen & Perangkat Penilaian — ${core.esc(activeClass.namaKelas)} (${filtered.length})</h3>
                        <span class="ks-active-pill">${readyCount} Siap Supervisi</span>
                        ${totalRemedialAktif > 0 ? `<span class="ks-dev-pill">🛠️ ${totalRemedialAktif} Remedial Aktif</span>` : ''}
                    </div>
                    <p>Seluruh hasil <strong>Analisis Nilai, KKTP, Kisi-Kisi, Analisis Kognitif, Tata Tertib, serta Remedial & Pengayaan</strong> tersusun rapi dalam satu tempat dan siap dicetak sebagai bundel.</p>
                </div>

                <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                    ${isGuruMapel && allowedClasses.length > 1 ? `
                        <select class="form-control" style="width:auto; padding:6px 10px; font-size:0.8rem;"
                            onchange="re75SetBrankasFilter('brankasClassId', this.value, ${isStandalone})">
                            ${allowedClasses.map(c => `<option value="${core.esc(c.id)}" ${c.id === activeClass.id ? 'selected' : ''}>${core.esc(c.namaKelas)}</option>`).join('')}
                        </select>
                    ` : ''}
                    <button type="button" class="ks-btn-primary" style="padding:7px 13px; font-size:0.8rem;"
                        onclick="navigateTo('/guru/analisis-nilai')">
                        + Buat Analisis Nilai
                    </button>
                </div>
            </div>

            <!-- Filter Pencarian Multi-Dimensi -->
            <div class="ks-gtk-filter-row" style="margin-bottom:14px;">
                <input type="text" class="form-control ks-gtk-search re75-bsearch"
                    placeholder="🔍 Cari judul penilaian, mata pelajaran, atau TP..."
                    value="${core.esc(st.brankasSearch)}"
                    oninput="re75SetBrankasFilter('brankasSearch', this.value, ${isStandalone})">

                <select class="form-control ks-gtk-sel" style="max-width:145px;"
                    onchange="re75SetBrankasFilter('brankasSem', this.value, ${isStandalone})">
                    <option value="all" ${st.brankasSem === 'all' ? 'selected' : ''}>Semua Sem</option>
                    <option value="1" ${st.brankasSem === '1' ? 'selected' : ''}>Semester 1</option>
                    <option value="2" ${st.brankasSem === '2' ? 'selected' : ''}>Semester 2</option>
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:165px;"
                    onchange="re75SetBrankasFilter('brankasJenis', this.value, ${isStandalone})">
                    <option value="all" ${st.brankasJenis === 'all' ? 'selected' : ''}>Semua Jenis</option>
                    <option value="formatif" ${st.brankasJenis === 'formatif' ? 'selected' : ''}>📝 Formatif</option>
                    <option value="sumatif" ${st.brankasJenis === 'sumatif' ? 'selected' : ''}>📘 Sumatif</option>
                    <option value="sas" ${st.brankasJenis === 'sas' ? 'selected' : ''}>🎓 SAS</option>
                </select>

                <select class="form-control ks-gtk-sel" style="max-width:205px;"
                    onchange="re75SetBrankasFilter('brankasMapel', this.value, ${isStandalone})">
                    <option value="all" ${st.brankasMapel === 'all' ? 'selected' : ''}>Semua Mapel (${allPakets.length})</option>
                    ${mapelList.map(m => `<option value="${core.esc(m)}" ${st.brankasMapel === m ? 'selected' : ''}>${core.esc(m)}</option>`).join('')}
                </select>
            </div>

            ${enriched.length === 0 ? `
                <div class="ks-pf-empty-box" style="padding:26px;">
                    ${allPakets.length === 0
                        ? `Belum ada paket asesmen pada <strong>${core.esc(activeClass.namaKelas)}</strong>. Klik <strong>+ Buat Analisis Nilai</strong> untuk memulai.`
                        : 'Tidak ada paket asesmen yang cocok dengan filter pencarian Anda.'}
                </div>
            ` : `
                <div class="re75-folder-grid">
                    ${enriched.map(({ paket, comp }) => {
                        const jm = core.JENIS_ASESMEN[paket.jenis] || core.JENIS_ASESMEN.formatif;
                        return `
                            <article class="re75-folder-card ${comp.doneCount === 6 ? 'is-complete' : ''}">
                                <div class="re75-fc-top">
                                    <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                                        <span class="an73-badge ${jm.cls}">${jm.ico} ${jm.label}</span>
                                        <span class="ks-group-chip">${core.esc(paket.mapel)}</span>
                                        <span class="ks-group-chip">Sem ${core.esc(paket.semester || '1')}</span>
                                    </div>
                                    <span class="siswa-cell-sub">📅 ${core.esc(core.formatTanggal(paket.tanggal))}</span>
                                </div>

                                <h4 class="re75-fc-title">${core.esc(paket.judul)}</h4>

                                <div class="re75-fc-metrics">
                                    <span>Soal: <strong>${(paket.questions || []).length}</strong> (Max ${comp.stats.maxSkor})</span>
                                    <span>Avg: <strong>${comp.stats.rataRata}</strong></span>
                                    <span>Tuntas: <strong style="color:#047857;">${comp.stats.pctTuntas}%</strong></span>
                                    <span>Remedial: <strong style="color:${comp.stats.countRemedial > 0 ? '#b91c1c' : '#047857'};">${comp.stats.countRemedial}</strong></span>
                                </div>

                                <!-- 6 Lencana Kelengkapan Perangkat (Bisa Diklik Langsung ke Tab Tujuan) -->
                                <div class="re75-doc-chips">
                                    ${comp.checks.map(c => `
                                        <button type="button" class="re75-doc-chip ${c.done ? 'is-done' : ''}"
                                            title="Buka ${c.label}"
                                            onclick="navigateTo('${core.esc(c.route)}')">
                                            ${c.done ? '✓' : '○'} ${c.label}
                                        </button>
                                    `).join('')}
                                </div>

                                <!-- Progres Kelengkapan -->
                                <div class="re75-prog-row">
                                    <div class="ks-att-pct-track" style="height:6px; flex:1;">
                                        <div class="ks-att-pct-fill" style="width:${comp.pct}%; background:${comp.doneCount >= 5 ? '#059669' : '#2563eb'};"></div>
                                    </div>
                                    <small><strong>${comp.doneCount}/${comp.total}</strong> lengkap</small>
                                </div>

                                <div class="re75-fc-foot">
                                    <div style="display:flex; gap:5px; flex-wrap:wrap;">
                                        <button type="button" class="btn-sm btn-soft-primary"
                                            onclick="navigateTo('/guru/analisis-nilai/${encodeURIComponent(paket.id)}')">
                                            📊 Analisis Nilai
                                        </button>
                                        <button type="button" class="btn-sm btn-soft-neutral"
                                            onclick="navigateTo('/guru/perangkat-asesmen/${encodeURIComponent(paket.id)}')">
                                            📑 Perangkat
                                        </button>
                                    </div>
                                    <button type="button" class="ks-btn-primary" style="padding:5px 11px; font-size:0.75rem;"
                                        onclick="re75CetakBundelPaket('${core.esc(activeClass.id)}', '${core.esc(paket.id)}')">
                                        🖨️ Cetak Bundel
                                    </button>
                                </div>
                            </article>
                        `;
                    }).join('')}
                </div>
            `}
        </section>
    `;
}

function renderHalamanBrankasAsesmen() {
    const appEl = document.getElementById('app');
    const core = re75Core();
    if (!appEl || !core) return false;

    const sess = core.getSession();
    if (!sess) {
        window.location.hash = '#/';
        return true;
    }

    const { school } = core.getSchoolAndClasses(sess);
    const backRoute = sess.role === 'kepsek' ? '/kepsek/dashboard' : '/guru/dashboard';

    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar no-print">
                <div class="ks-setor-topbar-inner" style="max-width:1300px;">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge" style="background:linear-gradient(135deg,#059669,#2563eb);">🗂️</span>
                        <div>
                            <strong>Brankas Rekap Paket Asesmen</strong>
                            <span>${core.esc(school.nama)} • ${core.esc(sess.nama || 'Guru')}</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:7px; flex-wrap:wrap;">
                        <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/analisis-nilai')">📊 Analisis Nilai</button>
                        <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/perangkat-asesmen')">📑 Studio Perangkat</button>
                        <button type="button" class="ks-btn-outline" onclick="navigateTo('${backRoute}')">← Dashboard</button>
                    </div>
                </div>
            </header>

            <main class="ks-setor-wrap" style="max-width:1300px;">
                ${re75BuildBrankasWidgetHTML(sess, true)}
            </main>
        </div>
    `;
    return true;
}

function re75SetBrankasFilter(key, val, isStandalone) {
    window._re75State[key] = val;
    if (isStandalone) {
        renderHalamanBrankasAsesmen();
    } else {
        sisipkanBrankasDiRekapPenilaian(true);
    }
    if (key === 'brankasSearch') {
        const inp = document.querySelector('.re75-bsearch');
        if (inp) {
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
}

// =========================================================
// 5. INTEGRASI OTOMATIS KE HALAMAN REKAP PENILAIAN & PITA DASHBOARD
// =========================================================
function sisipkanBrankasDiRekapPenilaian(forceReplace = false) {
    try {
        const core = re75Core();
        if (!core) return;
        const path = (window.location.hash.replace(/^#/, '').split('?')[0] || '/').toLowerCase();
        const sess = core.getSession();
        if (!sess) return;

        // A. Tambahkan tombol pintas '🗂️ Brankas Rekap Asesmen' pada pita Tahap 73 (Dashboard & Penilaian)
        const strip = document.getElementById('guru-an73-shortcut-strip');
        if (strip && !strip.querySelector('#btn-re75-brankas-jump')) {
            const rightBox = strip.querySelector('.guru-att-right');
            if (rightBox) {
                const btn = document.createElement('button');
                btn.id = 'btn-re75-brankas-jump';
                btn.type = 'button';
                btn.className = 'btn-sm btn-soft-neutral';
                btn.style.cssText = 'padding:7px 12px; font-size:0.8rem;';
                btn.textContent = '🗂️ Brankas Rekap';
                btn.onclick = () => {
                    if (typeof navigateTo === 'function') navigateTo('/guru/brankas-asesmen');
                    else window.location.hash = '#/guru/brankas-asesmen';
                };
                rightBox.appendChild(btn);
            }
        }

        // B. Sisipkan Brankas Paket Asesmen penuh pada halaman Rekap Penilaian / Rekap Nilai
        const isRekapPage = path.startsWith('/guru/') && path.includes('rekap') && !path.includes('presensi') && !path.includes('absen');
        if (!isRekapPage) return;

        const main = document.querySelector('#app main') || document.querySelector('.guru-main') || document.querySelector('#app .container');
        if (!main) return;

        const existing = document.getElementById('guru-re75-brankas-section');
        if (existing && !forceReplace) return;
        if (existing) existing.remove();

        const html = re75BuildBrankasWidgetHTML(sess, false);
        if (!html) return;

        const holder = document.createElement('div');
        holder.innerHTML = html.trim();
        const sectionEl = holder.firstElementChild;
        if (sectionEl) main.appendChild(sectionEl);
    } catch (err) {
        console.error('[Tahap 75 - Brankas Rekap Penilaian]', err);
    }
}

// =========================================================
// 6. REGISTRASI TAB 5 (TAHAP 74) & ROUTER #/guru/brankas-asesmen
// =========================================================
window.GURU_PERANGKAT_TAB_RENDERERS = window.GURU_PERANGKAT_TAB_RENDERERS || {};
window.GURU_PERANGKAT_TAB_RENDERERS.remedial = function (paket, students, activeClass, school, sess, isReadOnly) {
    return re75BuildTabRemedialPengayaanHTML(paket, students, activeClass, school, sess, isReadOnly);
};

function re75HandleBrankasRoute(path) {
    if (!path) return false;
    if (path === '/guru/brankas-asesmen' || path.startsWith('/guru/brankas-asesmen/')) {
        return renderHalamanBrankasAsesmen();
    }
    return false;
}
window.re75HandleBrankasRoute = re75HandleBrankasRoute;

window.addEventListener('hashchange', (event) => {
    const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
    if (p === '/guru/brankas-asesmen' || p.startsWith('/guru/brankas-asesmen/')) {
        event.stopImmediatePropagation();
        re75HandleBrankasRoute(p);
        return;
    }
    setTimeout(() => sisipkanBrankasDiRekapPenilaian(false), 380);
}, true);

window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isRe75Wrapped) {
        const origRoute = window.handleRouteChange;
        window.handleRouteChange = function (...args) {
            const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
            if (p === '/guru/brankas-asesmen' || p.startsWith('/guru/brankas-asesmen/')) {
                return re75HandleBrankasRoute(p);
            }
            return origRoute.apply(this, args);
        };
        window.handleRouteChange._isRe75Wrapped = true;
    }

    setTimeout(() => {
        const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
        if (p === '/guru/brankas-asesmen' || p.startsWith('/guru/brankas-asesmen/')) {
            re75HandleBrankasRoute(p);
        } else {
            sisipkanBrankasDiRekapPenilaian(false);
        }
    }, 400);
});