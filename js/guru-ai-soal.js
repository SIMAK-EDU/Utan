/* =========================================================
   TAHAP 77: GENERATOR SOAL AI KURIKULUM MERDEKA (#/guru/ai-soal)
   - TERHUBUNG KE SUPABASE EDGE FUNCTION 'generate-soal-ai'
   - PRESET FORMATIF, SUMATIF & SAS + AUTO-BATCHING ANTI-TERPOTONG
   - KONTROL PENUH: EDIT LANGSUNG, KUNCI 1-KLIK & GANTI 1 SOAL SAJA
   - DUKUNGAN SVG HEMAT TINTA + UNGGAH FOTO VIA EduFileVault
   - SINKRON 1-KLIK: BANK SOAL + KISI-KISI + KOGNITIF + ANALISIS NILAI
   - SAKELAR KONTROL KUOTA KHUSUS ADMIN (TERSINKRON KE CLOUD)
   ========================================================= */

const AI77_EDGE_FUNC_NAME = 'generate-soal-ai';
const AI77_SETTINGS_KEY = 'guru_ai_soal_settings_v1';
const AI77_BANK_KEY = 'guru_pdf_soal_bank_v1'; // Menyatukan brankas soal PDF & AI
const AI77_LETTERS = ['A', 'B', 'C', 'D', 'E'];

const AI77_DEFAULT_BOBOT = {
    PG: 1,
    PGK: 2,
    BS: 1,
    IS: 2,
    UR: 3
};

const AI77_TIPE_OPTIONS = [
    { code: 'PG',  label: 'Pilihan Ganda',  short: 'PG',  bobot: 1 },
    { code: 'PGK', label: 'PG Kompleks',    short: 'PGK', bobot: 2 },
    { code: 'BS',  label: 'Benar / Salah',  short: 'B/S', bobot: 1 },
    { code: 'IS',  label: 'Isian Singkat',  short: 'IS',  bobot: 2 },
    { code: 'UR',  label: 'Uraian / Esai',  short: 'UR',  bobot: 3 }
];

const AI77_HOTS_PRESETS = [
    { id: 'standar', label: 'Seimbang (30% L1 • 40% L2 • 30% L3 HOTS)', value: '30% L1 (C1-C2), 40% L2 (C3), 30% L3 HOTS (C4-C6)' },
    { id: 'dasar',   label: 'Penguatan Dasar (50% L1 • 35% L2 • 15% L3)', value: '50% L1 (C1-C2), 35% L2 (C3), 15% L3 HOTS (C4-C6)' },
    { id: 'hots',    label: 'Tantangan HOTS (20% L1 • 30% L2 • 50% L3)', value: '20% L1 (C1-C2), 30% L2 (C3), 50% L3 HOTS (C4-C6)' }
];

window._ai77State = {
    selectedClassId: '',
    isGenerating: false,
    regeneratingQId: '',
    progressText: '',
    progressPct: 0,
    showMateriBox: false,
    imgUrlCache: new Map(),
    form: null,
    draft: null
};

// =========================================================
// 1. HELPER INTI, FASE OTOMATIS, SANITASI SVG & SETTINGS ADMIN
// =========================================================
function ai77Core() {
    return window.GuruAsesmenCore || null;
}

function ai77Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function ai77SanitizeSvg(raw) {
    const s = String(raw || '').trim();
    if (!s || !s.toLowerCase().includes('<svg')) return '';
    return s
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
        .replace(/\son\w+\s*=\s*"[^"]*"/gi, '')
        .replace(/\son\w+\s*=\s*'[^']*'/gi, '')
        .replace(/javascript:/gi, '');
}

function ai77InferFaseLabel(className = '') {
    const m = String(className || '').match(/\b([1-6])\b/);
    const num = m ? parseInt(m[1], 10) : 0;
    if (num === 1 || num === 2) return `${className} (Fase A)`;
    if (num === 3 || num === 4) return `${className} (Fase B)`;
    if (num === 5 || num === 6) return `${className} (Fase C)`;
    return className || 'Kelas SD';
}

function ai77GetSettings() {
    try {
        const raw = localStorage.getItem(AI77_SETTINGS_KEY);
        const parsed = raw ? JSON.parse(raw) : null;
        if (parsed && typeof parsed === 'object') {
            return {
                enabled: parsed.enabled !== false,
                maxPerGen: Number(parsed.maxPerGen) || 35
            };
        }
    } catch (e) {}
    return { enabled: true, maxPerGen: 35 };
}

function ai77SaveSettings(obj) {
    try {
        localStorage.setItem(AI77_SETTINGS_KEY, JSON.stringify({
            enabled: obj.enabled !== false,
            maxPerGen: Math.max(5, Math.min(50, Number(obj.maxPerGen) || 35)),
            updatedAt: new Date().toISOString()
        }));
    } catch (e) {}
}

function ai77IsAdmin() {
    if (typeof window.PortalCloudDB?.isAdminSession === 'function' && window.PortalCloudDB.isAdminSession()) {
        return true;
    }
    const s = ai77Core()?.getSession();
    return String(s?.role || '').toLowerCase() === 'admin';
}

function ai77ReadBankAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(AI77_BANK_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + AI77_BANK_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function ai77WriteBankAll(obj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(AI77_BANK_KEY, obj);
        } else {
            localStorage.setItem('edusmart_' + AI77_BANK_KEY, JSON.stringify(obj));
        }
    } catch (e) {}
}

function ai77GetClassBanks(classId) {
    if (!classId) return [];
    const all = ai77ReadBankAll();
    return Array.isArray(all[classId]) ? all[classId] : [];
}

function ai77SaveClassBanks(classId, list) {
    if (!classId) return;
    const all = ai77ReadBankAll();
    all[classId] = Array.isArray(list) ? list : [];
    ai77WriteBankAll(all);
}

function ai77InitDefaultForm(classId, className, sess, preJenis = '') {
    const core = ai77Core();
    const mapels = core ? core.getMapelOptions(sess) : ['Matematika', 'Bahasa Indonesia', 'IPAS', 'Pendidikan Pancasila'];
    const jenis = ['formatif', 'sumatif', 'sas'].includes(preJenis) ? preJenis : 'formatif';

    const defaultKomp = jenis === 'sas'
        ? [{ tipe: 'PG', jumlah: 15, bobot: 1 }, { tipe: 'IS', jumlah: 5, bobot: 2 }, { tipe: 'UR', jumlah: 5, bobot: 3 }]
        : (jenis === 'sumatif'
            ? [{ tipe: 'PG', jumlah: 10, bobot: 1 }, { tipe: 'IS', jumlah: 5, bobot: 2 }, { tipe: 'UR', jumlah: 3, bobot: 3 }]
            : [{ tipe: 'PG', jumlah: 5, bobot: 1 }, { tipe: 'UR', jumlah: 2, bobot: 3 }]);

    return {
        jenis,
        mapel: mapels[0] || 'Matematika',
        semester: '1',
        judul: '',
        kktpAmbang: 75,
        tp: '',
        materi: '',
        sumberTeks: '',
        hotsPreset: 'standar',
        includeSvg: true,
        komposisi: defaultKomp
    };
}

function ai77CreateEmptyDraft(classId, className, sess, form) {
    const core = ai77Core();
    return {
        id: 'aibank_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        sourceType: 'ai_generator',
        classId,
        className: className || 'Kelas',
        guruNama: sess?.nama || 'Guru',
        jenis: form?.jenis || 'formatif',
        mapel: form?.mapel || 'Matematika',
        semester: form?.semester || '1',
        judul: form?.judul || '',
        tanggal: core ? core.todayStr() : new Date().toISOString().slice(0, 10),
        kktpAmbang: Number(form?.kktpAmbang) || 75,
        tpText: form?.tp || '',
        linkedPaketId: '',
        questions: [],
        updatedAt: new Date().toISOString()
    };
}

// =========================================================
// 2. PEMANGGILAN EDGE FUNCTION 'generate-soal-ai' + AUTO-BATCH
// =========================================================
function ai77Sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
}

function ai77SetProgress(text, pct) {
    window._ai77State.progressText = text;
    window._ai77State.progressPct = Math.max(0, Math.min(100, Math.round(pct)));
    const txtEl = document.getElementById('ai77-prog-txt');
    const barEl = document.getElementById('ai77-prog-bar');
    if (txtEl) txtEl.textContent = text;
    if (barEl) barEl.style.width = `${window._ai77State.progressPct}%`;
}

// Pecah komposisi besar (misal SAS 25-35 soal) menjadi batch <= 10 soal agar JSON AI stabil & tidak terpotong
function ai77SplitKomposisiBatches(komposisi, maxPerBatch = 10) {
    const batches = [];
    let current = [];
    let currentSum = 0;

    (komposisi || []).forEach(blk => {
        let rem = Math.max(0, parseInt(blk.jumlah, 10) || 0);
        const tipe = blk.tipe || 'PG';
        const bobot = Number(blk.bobot) || AI77_DEFAULT_BOBOT[tipe] || 1;

        while (rem > 0) {
            const space = maxPerBatch - currentSum;
            if (space <= 0) {
                batches.push(current);
                current = [];
                currentSum = 0;
                continue;
            }
            const take = Math.min(rem, space);
            current.push({ tipe, jumlah: take, bobot });
            currentSum += take;
            rem -= take;
        }
    });

    if (current.length > 0) batches.push(current);
    return batches;
}

async function ai77CallEdge(payload) {
    const cfg = window.PORTAL_CLOUD_CONFIG || {};
    const baseUrl = String(cfg.url || '').replace(/\/+$/, '');
    const apiKey = String(cfg.publishableKey || '').trim();

    if (!baseUrl || !apiKey) {
        throw new Error('Konfigurasi Supabase di js/cloud-config.js belum aktif.');
    }

    const endpoint = `${baseUrl}/functions/v1/${AI77_EDGE_FUNC_NAME}`;

    for (let attempt = 1; attempt <= 2; attempt++) {
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': apiKey
            },
            body: JSON.stringify(payload)
        });

        let data = {};
        try {
            data = await res.json();
        } catch (e) {}

        if (res.status === 429 && attempt === 1) {
            ai77SetProgress('Batas kecepatan AI tercapai — menunggu 4 detik lalu mencoba ulang...', window._ai77State.progressPct);
            await ai77Sleep(4000);
            continue;
        }

        if (!res.ok) {
            const msg = data?.error || data?.message || `Error Edge Function (${res.status})`;
            throw new Error(msg);
        }

        return Array.isArray(data?.questions) ? data.questions : [];
    }
    return [];
}

function ai77NormalizeQuestion(rq, fallbackNo, fallbackTp, fallbackMateri) {
    const tipeRaw = String(rq?.tipe || 'PG').toUpperCase();
    const tipe = ['PG', 'PGK', 'BS', 'IS', 'UR'].includes(tipeRaw) ? tipeRaw : 'PG';
    let opsi = Array.isArray(rq?.opsi) ? rq.opsi.map(o => String(o ?? '').trim()).filter(Boolean) : [];
    if ((tipe === 'PG' || tipe === 'PGK') && opsi.length < 2) {
        opsi = ['', '', '', ''];
    }

    const bloomRaw = String(rq?.kognitif || '').toUpperCase();
    const kognitif = ['C1', 'C2', 'C3', 'C4', 'C5', 'C6'].includes(bloomRaw)
        ? bloomRaw
        : (tipe === 'UR' ? 'C4' : (tipe === 'IS' || tipe === 'PGK' ? 'C3' : 'C2'));
    const level = (kognitif === 'C1' || kognitif === 'C2') ? 'L1' : (kognitif === 'C3' ? 'L2' : 'L3');
    const solo = String(rq?.solo || (level === 'L3' ? 'Relasional' : 'Multistruktural')).trim();

    let kunci = String(rq?.kunci ?? '').trim();
    let kunciMulti = Array.isArray(rq?.kunciMulti) ? rq.kunciMulti.map(x => String(x).trim().toUpperCase()).filter(Boolean) : [];
    if (tipe === 'PGK' && kunciMulti.length === 0 && kunci) {
        kunciMulti = kunci.split(',').map(x => x.trim().toUpperCase()).filter(Boolean);
    }
    if (tipe === 'PG' && kunci.length > 1) {
        const m = kunci.match(/[A-E]/i);
        if (m) kunci = m[0].toUpperCase();
    }

    return {
        id: 'aiq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        nomor: Number(rq?.nomor) || fallbackNo,
        tipe,
        bobot: Number(rq?.bobot) || AI77_DEFAULT_BOBOT[tipe] || 1,
        tp: String(rq?.tp || fallbackTp || '').trim(),
        materi: String(rq?.materi || fallbackMateri || '').trim(),
        indikator: String(rq?.indikator || '').trim(),
        kognitif,
        level,
        solo,
        stimulus: String(rq?.stimulus || '').trim(),
        pertanyaan: String(rq?.pertanyaan || '').trim(),
        opsi,
        kunci: tipe === 'PGK' ? kunciMulti.join(',') : kunci,
        kunciMulti,
        pembahasan: String(rq?.pembahasan || '').trim(),
        saranGambar: String(rq?.saran_gambar || rq?.saranGambar || '').trim(),
        svgMarkup: ai77SanitizeSvg(rq?.svg_markup || rq?.svgMarkup || ''),
        imageFileId: '',
        imageDataUrl: '',
        imagePos: 'atas'
    };
}

async function ai77GenerateQuestions(event) {
    if (event) event.preventDefault();
    const st = window._ai77State;
    if (st.isGenerating) return;

    const settings = ai77GetSettings();
    if (!settings.enabled && !ai77IsAdmin()) {
        if (typeof showToast === 'function') showToast('🔒 Fitur Generator Soal AI sedang dinonaktifkan sementara oleh Admin.', 'warning');
        return;
    }

    const core = ai77Core();
    const sess = core?.getSession();
    const { allowedClasses } = core.getSchoolAndClasses(sess);
    const activeClass = allowedClasses.find(c => c.id === st.selectedClassId) || { id: st.selectedClassId, namaKelas: 'Kelas' };
    const form = st.form;

    const validKomp = (form.komposisi || []).filter(b => (parseInt(b.jumlah, 10) || 0) > 0);
    const totalReq = validKomp.reduce((a, b) => a + (parseInt(b.jumlah, 10) || 0), 0);

    if (totalReq <= 0) {
        if (typeof showToast === 'function') showToast('Tambahkan minimal 1 jenis soal dengan jumlah > 0.', 'warning');
        return;
    }
    if (totalReq > settings.maxPerGen) {
        if (typeof showToast === 'function') showToast(`Maksimal ${settings.maxPerGen} soal per sekali generate agar hasil stabil.`, 'warning');
        return;
    }
    if (!String(form.tp || '').trim() && !String(form.materi || '').trim()) {
        if (typeof showToast === 'function') showToast('Isi minimal Tujuan Pembelajaran (TP) atau Materi Pokok terlebih dahulu.', 'warning');
        return;
    }

    const appendMode = st.draft && st.draft.questions.length > 0 && confirm(
        `Sudah ada ${st.draft.questions.length} soal di daftar hasil.\n\nKlik OK untuk MENAMBAHKAN ${totalReq} soal baru.\nKlik Cancel untuk MENGGANTI seluruh soal dengan hasil baru.`
    );

    const jenisLabel = core.JENIS_ASESMEN[form.jenis]?.label || form.jenis;
    const hotsObj = AI77_HOTS_PRESETS.find(h => h.id === form.hotsPreset) || AI77_HOTS_PRESETS[0];
    const batches = ai77SplitKomposisiBatches(validKomp, 10);

    st.isGenerating = true;
    st.progressText = 'Menghubungi AI Kurikulum Merdeka...';
    st.progressPct = 8;
    renderHalamanAiSoal();

    try {
        if (!st.draft || st.draft.classId !== activeClass.id || !appendMode) {
            st.draft = ai77CreateEmptyDraft(activeClass.id, activeClass.namaKelas, sess, form);
            if (!st.draft.judul) {
                st.draft.judul = `${jenisLabel} ${form.mapel} — ${(form.materi || form.tp).slice(0, 48)}`;
                form.judul = st.draft.judul;
            }
        } else {
            st.draft.jenis = form.jenis;
            st.draft.mapel = form.mapel;
            st.draft.semester = form.semester;
            st.draft.kktpAmbang = Number(form.kktpAmbang) || 75;
            if (form.judul) st.draft.judul = form.judul;
            if (form.tp) st.draft.tpText = form.tp;
        }

        const collected = appendMode ? [...st.draft.questions] : [];

        for (let bIdx = 0; bIdx < batches.length; bIdx++) {
            const batchKomp = batches[bIdx];
            const bTotal = batchKomp.reduce((a, b) => a + b.jumlah, 0);
            const startNo = collected.length + 1;
            const pct = 15 + (bIdx / batches.length) * 78;

            ai77SetProgress(
                batches.length > 1
                    ? `✨ AI sedang menyusun Tahap ${bIdx + 1}/${batches.length} (Soal #${startNo}–#${startNo + bTotal - 1})...`
                    : `✨ AI sedang menyusun ${bTotal} butir soal ${form.mapel} + Kisi-Kisi & Kunci Jawaban...`,
                pct
            );

            const rawList = await ai77CallEdge({
                mode: 'generate_batch',
                jenjang: 'SD',
                kelas: ai77InferFaseLabel(activeClass.namaKelas),
                mapel: form.mapel,
                jenis: jenisLabel,
                tp: form.tp,
                materi: form.materi,
                sumberTeks: form.sumberTeks,
                hotsRatio: hotsObj.value,
                includeSvg: Boolean(form.includeSvg),
                komposisi: batchKomp,
                startNomor: startNo
            });

            rawList.forEach((rq) => {
                collected.push(ai77NormalizeQuestion(rq, collected.length + 1, form.tp, form.materi));
            });

            if (bIdx < batches.length - 1) {
                await ai77Sleep(1200);
            }
        }

        collected.forEach((q, idx) => { q.nomor = idx + 1; });
        st.draft.questions = collected;
        st.draft.updatedAt = new Date().toISOString();
        ai77SetProgress('Selesai!', 100);

        if (typeof showToast === 'function') {
            showToast(`✨ ${collected.length} butir soal + kunci, pembahasan & kisi-kisi berhasil disusun AI!`, 'success');
        }
    } catch (err) {
        console.error('[Tahap 77 - Generate AI]', err);
        if (typeof showToast === 'function') {
            showToast(`❌ Gagal generate soal: ${err.message || err}`, 'error');
        } else {
            alert(`Gagal generate soal: ${err.message || err}`);
        }
    } finally {
        st.isGenerating = false;
        renderHalamanAiSoal();
        setTimeout(() => {
            document.getElementById('ai77-results-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 120);
    }
}

async function ai77RegenerateSingleQuestion(qId) {
    const st = window._ai77State;
    if (st.isGenerating || st.regeneratingQId) return;
    const draft = st.draft;
    const idx = draft?.questions?.findIndex(x => x.id === qId);
    if (idx === undefined || idx === -1) return;

    const oldQ = draft.questions[idx];
    const instruksi = prompt(
        `Ganti Soal No. ${oldQ.nomor} (${oldQ.tipe}) dengan variasi baru dari AI.\n\nTulis catatan perbaikan (opsional — boleh dikosongkan lalu klik OK):`,
        ''
    );
    if (instruksi === null) return;

    const core = ai77Core();
    const sess = core?.getSession();
    const { allowedClasses } = core.getSchoolAndClasses(sess);
    const activeClass = allowedClasses.find(c => c.id === st.selectedClassId) || { id: st.selectedClassId, namaKelas: 'Kelas' };
    const form = st.form;
    const hotsObj = AI77_HOTS_PRESETS.find(h => h.id === form.hotsPreset) || AI77_HOTS_PRESETS[0];

    st.regeneratingQId = qId;
    renderHalamanAiSoal();

    try {
        const resList = await ai77CallEdge({
            mode: 'regenerate_one',
            jenjang: 'SD',
            kelas: ai77InferFaseLabel(activeClass.namaKelas),
            mapel: form.mapel,
            jenis: core.JENIS_ASESMEN[form.jenis]?.label || form.jenis,
            tp: oldQ.tp || form.tp,
            materi: oldQ.materi || form.materi,
            sumberTeks: form.sumberTeks,
            hotsRatio: hotsObj.value,
            includeSvg: Boolean(form.includeSvg),
            existingQuestion: oldQ.pertanyaan,
            tipe: oldQ.tipe,
            bobot: oldQ.bobot,
            nomor: oldQ.nomor,
            instruksiKhusus: instruksi
        });

        if (resList.length > 0) {
            const fresh = ai77NormalizeQuestion(resList[0], oldQ.nomor, oldQ.tp || form.tp, oldQ.materi || form.materi);
            fresh.nomor = oldQ.nomor;
            draft.questions[idx] = fresh;
            draft.updatedAt = new Date().toISOString();
            if (typeof showToast === 'function') showToast(`🔄 Soal No. ${oldQ.nomor} berhasil diganti dengan variasi baru!`, 'success');
        }
    } catch (err) {
        if (typeof showToast === 'function') showToast(`❌ Gagal mengganti soal: ${err.message || err}`, 'error');
    } finally {
        st.regeneratingQId = '';
        renderHalamanAiSoal();
    }
}

// =========================================================
// 3. RENDER HALAMAN GENERATOR SOAL AI (#/guru/ai-soal)
// =========================================================
function renderHalamanAiSoal(preJenis = '') {
    const appEl = document.getElementById('app');
    const core = ai77Core();
    if (!appEl || !core) return false;

    const sess = core.getSession();
    if (!sess) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <div class="ks-setor-wrap" style="max-width:540px;">
                    <section class="ks-placeholder-card" style="text-align:center; padding:36px 24px;">
                        <div style="font-size:2.4rem; margin-bottom:10px;">✨</div>
                        <h2>Login Guru Diperlukan</h2>
                        <p style="color:#64748b; margin-bottom:16px;">Silakan login terlebih dahulu untuk membuka Generator Soal AI.</p>
                        <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/'">← Ke Halaman Login</button>
                    </section>
                </div>
            </div>
        `;
        return true;
    }

    const { school, allowedClasses, isGuruMapel } = core.getSchoolAndClasses(sess);
    const st = window._ai77State;

    if (!st.selectedClassId || !allowedClasses.some(c => c.id === st.selectedClassId)) {
        st.selectedClassId = allowedClasses[0]?.id || sess.classId || '';
    }

    const activeClass = allowedClasses.find(c => c.id === st.selectedClassId) || { id: st.selectedClassId, namaKelas: 'Kelas' };
    const mapels = core.getMapelOptions(sess);

    if (!st.form) {
        st.form = ai77InitDefaultForm(activeClass.id, activeClass.namaKelas, sess, preJenis);
    } else if (preJenis && ['formatif', 'sumatif', 'sas'].includes(preJenis) && st.form.jenis !== preJenis) {
        st.form.jenis = preJenis;
    }

    if (!st.draft || st.draft.classId !== activeClass.id) {
        st.draft = ai77CreateEmptyDraft(activeClass.id, activeClass.namaKelas, sess, st.form);
    }

    const form = st.form;
    const draft = st.draft;
    const settings = ai77GetSettings();
    const isAdmin = ai77IsAdmin();
    const isReadOnly = core.isReadOnly();
    const isLockedByAdmin = !settings.enabled && !isAdmin;
    const backRoute = sess.role === 'kepsek' ? '/kepsek/dashboard' : (sess.role === 'admin' ? '/admin/dashboard' : '/guru/dashboard');

    const totalPlanSoal = (form.komposisi || []).reduce((a, b) => a + (parseInt(b.jumlah, 10) || 0), 0);
    const totalPlanSkor = (form.komposisi || []).reduce((a, b) => a + ((parseInt(b.jumlah, 10) || 0) * (Number(b.bobot) || 0)), 0);

    const qs = Array.isArray(draft.questions) ? draft.questions : [];
    const totalSkorHasil = qs.reduce((a, q) => a + (Number(q.bobot) || 0), 0);
    const cntL1 = qs.filter(q => q.level === 'L1').length;
    const cntL2 = qs.filter(q => q.level === 'L2').length;
    const cntL3 = qs.filter(q => q.level === 'L3').length;

    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar no-print">
                <div class="ks-setor-topbar-inner" style="max-width:1360px;">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge" style="background:linear-gradient(135deg,#7c3aed,#2563eb);">✨</span>
                        <div>
                            <strong>Generator Soal AI Kurikulum Merdeka</strong>
                            <span>${ai77Esc(school.nama)} • ${ai77Esc(ai77InferFaseLabel(activeClass.namaKelas))} • ${ai77Esc(sess.nama || 'Guru')}</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                        ${isGuruMapel && allowedClasses.length > 1 ? `
                            <select class="form-control" style="width:auto; padding:6px 10px; font-size:0.8rem;"
                                onchange="ai77SwitchClass(this.value)">
                                ${allowedClasses.map(c => `<option value="${ai77Esc(c.id)}" ${c.id === activeClass.id ? 'selected' : ''}>${ai77Esc(c.namaKelas)}</option>`).join('')}
                            </select>
                        ` : ''}
                        <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/upload-pdf-soal')">
                            📄 Upload PDF Soal
                        </button>
                        <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/analisis-nilai')">
                            📊 Analisis Nilai
                        </button>
                        <button type="button" class="ks-btn-outline" onclick="navigateTo('${backRoute}')">
                            ← Dashboard
                        </button>
                    </div>
                </div>
            </header>

            <main class="ks-setor-wrap" style="max-width:1360px;">
                ${isAdmin ? `
                    <section class="ai77-admin-bar no-print">
                        <div>
                            <strong>🛡️ Kontrol Kuota AI (Khusus Admin):</strong>
                            <span>Status Generator Soal AI untuk semua guru saat ini <strong>${settings.enabled ? '🟢 AKTIF' : '🔴 DINONAKTIFKAN'}</strong> (Maks ${settings.maxPerGen} soal/generate).</span>
                        </div>
                        <button type="button" class="btn-sm ${settings.enabled ? 'btn-soft-neutral' : 'btn-soft-success'}"
                            onclick="ai77ToggleAdminEnabled()">
                            ${settings.enabled ? '⏸️ Nonaktifkan Sementara' : '▶️ Aktifkan Generator AI'}
                        </button>
                    </section>
                ` : ''}

                ${isReadOnly ? `
                    <div class="ks-att-cross-alert no-print" style="margin-bottom:14px;">
                        🔒 Mode Pemantauan Kepala Sekolah (Hanya Lihat): Pembuatan soal AI dinonaktifkan.
                    </div>
                ` : ''}

                ${isLockedByAdmin ? `
                    <section class="ks-placeholder-card no-print" style="text-align:center; padding:34px 22px;">
                        <div style="font-size:2.2rem; margin-bottom:8px;">⏸️</div>
                        <h3>Generator Soal AI Sedang Dijeda oleh Admin</h3>
                        <p style="color:#64748b; max-width:500px; margin:6px auto 0;">Fitur pembuatan soal AI sedang dinonaktifkan sementara untuk pengaturan kuota API sekolah. Anda tetap dapat menggunakan <strong>Meja Analisis Nilai</strong> & <strong>Studio Perangkat Asesmen</strong> secara normal.</p>
                    </section>
                ` : `
                    <!-- PANEL 1: BLUEPRINT GENERATOR SOAL KURIKULUM MERDEKA -->
                    <section class="ks-pf-card no-print" style="margin-bottom:16px; padding:18px 20px;">
                        <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                            <div>
                                <div class="ks-pf-title-row">
                                    <h3>🧠 Blueprint Penyusunan Soal AI (${ai77Esc(ai77InferFaseLabel(activeClass.namaKelas))})</h3>
                                    <span class="ks-active-pill">Soal + Kunci + Kisi-Kisi + SOLO</span>
                                </div>
                                <p>Atur TP, materi, dan komposisi soal di bawah ini. Sekali klik langsung tersusun rapi untuk <strong>Formatif, Sumatif, maupun SAS</strong>.</p>
                            </div>
                            <div style="display:flex; gap:6px; flex-wrap:wrap;">
                                <button type="button" class="btn-sm btn-soft-neutral" onclick="ai77ApplyPreset('formatif')">⚡ Preset Formatif (7)</button>
                                <button type="button" class="btn-sm btn-soft-neutral" onclick="ai77ApplyPreset('sumatif')">📘 Preset Sumatif (18)</button>
                                <button type="button" class="btn-sm btn-soft-neutral" onclick="ai77ApplyPreset('sas')">🎓 Preset SAS (25)</button>
                            </div>
                        </div>

                        <form onsubmit="ai77GenerateQuestions(event)">
                            <div class="pdf76-meta-grid">
                                <div class="form-group" style="margin:0;">
                                    <label>Kategori Asesmen *</label>
                                    <select class="form-control" ${isReadOnly ? 'disabled' : ''} onchange="ai77UpdateForm('jenis', this.value, false)">
                                        <option value="formatif" ${form.jenis === 'formatif' ? 'selected' : ''}>📝 Formatif</option>
                                        <option value="sumatif" ${form.jenis === 'sumatif' ? 'selected' : ''}>📘 Sumatif Lingkup Materi</option>
                                        <option value="sas" ${form.jenis === 'sas' ? 'selected' : ''}>🎓 SAS (Sumatif Akhir)</option>
                                    </select>
                                </div>
                                <div class="form-group" style="margin:0;">
                                    <label>Mata Pelajaran *</label>
                                    <select class="form-control" ${isReadOnly ? 'disabled' : ''} onchange="ai77UpdateForm('mapel', this.value, false)">
                                        ${mapels.map(m => `<option value="${ai77Esc(m)}" ${form.mapel === m ? 'selected' : ''}>${ai77Esc(m)}</option>`).join('')}
                                    </select>
                                </div>
                                <div class="form-group" style="margin:0;">
                                    <label>Judul Naskah Soal (Opsional)</label>
                                    <input type="text" class="form-control" placeholder="Otomatis terisi dari materi jika dikosongkan"
                                        value="${ai77Esc(form.judul)}" ${isReadOnly ? 'disabled' : ''}
                                        oninput="ai77UpdateForm('judul', this.value, false)">
                                </div>
                                <div class="form-group" style="margin:0;">
                                    <label>Semester</label>
                                    <select class="form-control" ${isReadOnly ? 'disabled' : ''} onchange="ai77UpdateForm('semester', this.value, false)">
                                        <option value="1" ${form.semester === '1' ? 'selected' : ''}>Semester 1</option>
                                        <option value="2" ${form.semester === '2' ? 'selected' : ''}>Semester 2</option>
                                    </select>
                                </div>
                                <div class="form-group" style="margin:0;">
                                    <label>KKTP</label>
                                    <input type="number" class="form-control" min="40" max="95" value="${form.kktpAmbang}"
                                        ${isReadOnly ? 'disabled' : ''} oninput="ai77UpdateForm('kktpAmbang', Number(this.value) || 75, false)">
                                </div>
                            </div>

                            <div class="ks-pf-grid-2" style="margin-bottom:11px;">
                                <div class="form-group" style="margin:0;">
                                    <label>Tujuan Pembelajaran (TP) *</label>
                                    <input type="text" class="form-control"
                                        placeholder="Contoh: Siswa mampu menyelesaikan operasi hitung pecahan berpenyebut sama"
                                        value="${ai77Esc(form.tp)}" ${isReadOnly ? 'disabled' : ''}
                                        oninput="ai77UpdateForm('tp', this.value, false)">
                                </div>
                                <div class="form-group" style="margin:0;">
                                    <label>Materi Pokok / Topik Bab *</label>
                                    <input type="text" class="form-control"
                                        placeholder="Contoh: Pecahan Senilai, Membandingkan Pecahan & Soal Cerita"
                                        value="${ai77Esc(form.materi)}" ${isReadOnly ? 'disabled' : ''}
                                        oninput="ai77UpdateForm('materi', this.value, false)">
                                </div>
                            </div>

                            <!-- Kotak Opsional Tempel Ringkasan Materi Buku Siswa -->
                            <div style="margin-bottom:12px;">
                                <button type="button" class="btn-sm btn-soft-neutral" onclick="ai77ToggleMateriBox()">
                                    ${st.showMateriBox || form.sumberTeks ? '▾ Sembunyikan' : '▸ + Tempel Ringkasan Materi / Bacaan Buku Siswa (Opsional — Agar 100% Sesuai Bahan Ajar)'}
                                </button>
                                ${st.showMateriBox || form.sumberTeks ? `
                                    <textarea class="form-control" rows="3" style="margin-top:7px;"
                                        placeholder="Tempel 1–3 paragraf ringkasan materi, teks bacaan, atau catatan dari buku siswa di sini. AI akan menyusun soal khusus dari bahan ini..."
                                        ${isReadOnly ? 'disabled' : ''}
                                        oninput="ai77UpdateForm('sumberTeks', this.value, false)">${ai77Esc(form.sumberTeks)}</textarea>
                                ` : ''}
                            </div>

                            <!-- Komposisi Soal + Pengaturan HOTS & SVG -->
                            <div class="ai77-config-grid">
                                <div class="ks-pf-subbox" style="margin:0;">
                                    <div class="ks-pf-subbox-title">📐 Komposisi Jenis Soal & Bobot</div>
                                    <div style="display:flex; flex-direction:column; gap:7px;">
                                        ${(form.komposisi || []).map((b, i) => `
                                            <div class="an73-block-row">
                                                <select class="form-control" style="flex:1.4;" ${isReadOnly ? 'disabled' : ''}
                                                    onchange="ai77UpdateKomp(${i}, 'tipe', this.value)">
                                                    ${AI77_TIPE_OPTIONS.map(t => `<option value="${t.code}" ${b.tipe === t.code ? 'selected' : ''}>${t.label} (${t.short})</option>`).join('')}
                                                </select>
                                                <div class="an73-blk-num">
                                                    <small>Jumlah</small>
                                                    <input type="number" class="form-control" min="1" max="30" value="${b.jumlah}"
                                                        ${isReadOnly ? 'disabled' : ''} oninput="ai77UpdateKomp(${i}, 'jumlah', this.value)">
                                                </div>
                                                <div class="an73-blk-num">
                                                    <small>Bobot</small>
                                                    <input type="number" step="0.5" class="form-control" min="0.5" max="50" value="${b.bobot}"
                                                        ${isReadOnly ? 'disabled' : ''} oninput="ai77UpdateKomp(${i}, 'bobot', this.value)">
                                                </div>
                                                <button type="button" class="ks-icon-btn ks-icon-del" ${isReadOnly || form.komposisi.length <= 1 ? 'disabled' : ''}
                                                    onclick="ai77RemoveKomp(${i})">🗑️</button>
                                            </div>
                                        `).join('')}
                                    </div>
                                    <div class="an73-block-foot">
                                        <button type="button" class="btn-sm btn-soft-primary" ${isReadOnly ? 'disabled' : ''} onclick="ai77AddKomp()">+ Tambah Jenis</button>
                                        <div id="ai77-plan-summary" style="font-size:0.79rem;">
                                            Target: <strong>${totalPlanSoal} soal</strong> • Est. Max Skor: <strong>${totalPlanSkor}</strong>
                                        </div>
                                    </div>
                                </div>

                                <div class="ks-pf-subbox" style="margin:0; display:flex; flex-direction:column; justify-content:space-between; gap:10px;">
                                    <div>
                                        <div class="ks-pf-subbox-title">🎯 Pengaturan Kognitif & Visual</div>
                                        <div class="form-group" style="margin-bottom:10px;">
                                            <label>Proporsi Tingkat Kognitif (L1 / L2 / L3 HOTS)</label>
                                            <select class="form-control" ${isReadOnly ? 'disabled' : ''} onchange="ai77UpdateForm('hotsPreset', this.value, false)">
                                                ${AI77_HOTS_PRESETS.map(p => `<option value="${p.id}" ${form.hotsPreset === p.id ? 'selected' : ''}>${p.label}</option>`).join('')}
                                            </select>
                                        </div>
                                        <label class="an73-toggle-label" style="margin-bottom:4px;">
                                            <input type="checkbox" ${form.includeSvg ? 'checked' : ''} ${isReadOnly ? 'disabled' : ''}
                                                onchange="ai77UpdateForm('includeSvg', this.checked, false)">
                                            <span>🎨 Sertakan Ilustrasi SVG Sederhana (Bangun Datar / Pecahan / Bagan Hemat Tinta)</span>
                                        </label>
                                        <div class="siswa-cell-sub">Untuk soal yang butuh foto nyata (hewan/peta), AI tetap memberi <em>Saran Gambar</em> agar Anda bisa mengunggah foto sendiri.</div>
                                    </div>

                                    <button type="submit" class="ks-btn-primary" style="width:100%; padding:11px 16px; font-size:0.9rem;"
                                        ${isReadOnly || st.isGenerating ? 'disabled' : ''}>
                                        ${st.isGenerating ? '⏳ AI Sedang Menyusun Soal...' : `✨ Buat ${totalPlanSoal} Soal Sekarang dengan AI`}
                                    </button>
                                </div>
                            </div>
                        </form>

                        ${st.isGenerating ? `
                            <div class="pdf76-prog-wrap">
                                <div style="display:flex; justify-content:space-between; font-size:0.8rem; font-weight:700; color:#4338ca; margin-bottom:5px;">
                                    <span id="ai77-prog-txt">${ai77Esc(st.progressText)}</span>
                                    <span>${st.progressPct}%</span>
                                </div>
                                <div class="ks-att-pct-track" style="height:9px;">
                                    <div id="ai77-prog-bar" class="ks-att-pct-fill" style="width:${st.progressPct}%; background:linear-gradient(90deg,#7c3aed,#2563eb);"></div>
                                </div>
                            </div>
                        ` : ''}
                    </section>

                    <!-- PANEL 2: HASIL SOAL AI + KONTROL EDIT & SINKRON 1-KLIK -->
                    <div id="ai77-results-anchor"></div>
                    ${qs.length > 0 ? `
                        <section class="pdf76-ready-bar no-print">
                            <div class="pdf76-ready-stats">
                                <span class="ks-group-chip">📝 <strong>${qs.length}</strong> Soal</span>
                                <span class="ks-group-chip">⚖️ Max Skor: <strong>${totalSkorHasil}</strong></span>
                                <span class="an74-lv-pill an74-lv-l1">L1: ${cntL1}</span>
                                <span class="an74-lv-pill an74-lv-l2">L2: ${cntL2}</span>
                                <span class="an74-lv-pill an74-lv-l3">L3 HOTS: ${cntL3}</span>
                            </div>

                            <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                                <button type="button" class="ks-btn-outline" style="padding:6px 11px; font-size:0.78rem;" onclick="ai77PrintNaskah(false)">
                                    🖨️ Cetak Soal
                                </button>
                                <button type="button" class="btn-sm btn-soft-neutral" style="padding:6px 10px; font-size:0.78rem;" onclick="ai77PrintNaskah(true)">
                                    🔑 Cetak Kunci & Pembahasan
                                </button>
                                ${!isReadOnly ? `
                                    <button type="button" class="ks-btn-primary" style="padding:7px 14px; font-size:0.8rem;"
                                        onclick="ai77SimpanDanSinkronSemua()">
                                        💾 Simpan & Sinkron (Bank Soal + Kisi-Kisi + Analisis Nilai)
                                    </button>
                                ` : ''}
                            </div>
                        </section>

                        <section class="pdf76-q-list no-print">
                            ${qs.map(q => ai77BuildResultCardHTML(q, isReadOnly, st.regeneratingQId === q.id)).join('')}
                        </section>

                        ${!isReadOnly ? `
                            <div style="margin-top:14px; display:flex; justify-content:space-between; gap:10px; flex-wrap:wrap;" class="no-print">
                                <button type="button" class="btn-sm btn-soft-neutral" onclick="ai77ResetHasil()">
                                    🗑️ Kosongkan Draf Soal
                                </button>
                                <button type="button" class="ks-btn-primary" onclick="ai77SimpanDanSinkronSemua()">
                                    💾 Simpan & Sinkron Semua (${qs.length} Soal)
                                </button>
                            </div>
                        ` : ''}
                    ` : ''}
                `}
            </main>
        </div>
    `;

    ai77HydrateImages();
    return true;
}

function ai77BuildResultCardHTML(q, isReadOnly, isRegen) {
    const isPgLike = q.tipe === 'PG' || q.tipe === 'PGK';
    const hasUploadImg = Boolean(q.imageFileId || q.imageDataUrl);
    const hasSvg = Boolean(q.svgMarkup);
    const lvCls = q.level === 'L3' ? 'an74-lv-l3' : (q.level === 'L2' ? 'an74-lv-l2' : 'an74-lv-l1');

    return `
        <article class="pdf76-q-card is-keyed ${isRegen ? 'ai77-card-loading' : ''}">
            <div class="pdf76-q-head">
                <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
                    <span class="pdf76-q-num">No. ${q.nomor}</span>
                    <span class="an73-q-type type-${String(q.tipe || 'pg').toLowerCase()}">${ai77Esc(q.tipe)}</span>
                    <span class="an74-lv-pill ${lvCls}">${ai77Esc(q.level)} • ${ai77Esc(q.kognitif)}</span>
                    <span class="ks-group-chip" style="font-size:0.69rem;">SOLO: ${ai77Esc(q.solo)}</span>
                    <label class="pdf76-bobot-inline">
                        <span>Bobot</span>
                        <input type="number" step="0.5" min="0.5" max="100" value="${q.bobot || 1}"
                            ${isReadOnly ? 'disabled' : ''}
                            oninput="ai77UpdateQField('${ai77Esc(q.id)}', 'bobot', Number(this.value) || 1)">
                    </label>
                </div>

                ${!isReadOnly ? `
                    <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
                        <button type="button" class="btn-sm btn-soft-primary" ${isRegen ? 'disabled' : ''}
                            onclick="ai77RegenerateSingleQuestion('${ai77Esc(q.id)}')">
                            ${isRegen ? '⏳ Mengganti...' : '🔄 Ganti Soal Ini'}
                        </button>
                        <label class="btn-sm btn-soft-neutral" style="cursor:pointer; margin:0;" title="Unggah foto/ilustrasi untuk soal ini">
                            🖼️ Foto
                            <input type="file" accept="image/*" style="display:none;"
                                onchange="ai77UploadManualPhoto('${ai77Esc(q.id)}', this)">
                        </label>
                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus soal ini"
                            onclick="ai77DeleteQ('${ai77Esc(q.id)}')">🗑️</button>
                    </div>
                ` : ''}
            </div>

            ${q.stimulus ? `
                <div class="pdf76-stimulus-box">
                    <small>Stimulus / Teks Bacaan:</small>
                    <textarea class="form-control" rows="2" ${isReadOnly ? 'disabled' : ''}
                        oninput="ai77UpdateQField('${ai77Esc(q.id)}', 'stimulus', this.value)">${ai77Esc(q.stimulus)}</textarea>
                </div>
            ` : ''}

            <!-- Visual SVG Buatan AI atau Foto Unggahan Guru -->
            ${hasUploadImg ? `
                <div class="pdf76-img-slot">
                    <img id="ai77-qimg-${ai77Esc(q.id)}" src="" alt="Gambar Soal #${q.nomor}">
                    ${!isReadOnly ? `
                        <div class="pdf76-img-actions">
                            <button type="button" class="btn-sm btn-soft-neutral" style="color:#b91c1c;"
                                onclick="ai77ClearVisual('${ai77Esc(q.id)}')">✕ Hapus Gambar</button>
                        </div>
                    ` : ''}
                </div>
            ` : (hasSvg ? `
                <div class="pdf76-img-slot ai77-svg-slot">
                    <div class="ai77-svg-inner">${ai77SanitizeSvg(q.svgMarkup)}</div>
                    ${!isReadOnly ? `
                        <div class="pdf76-img-actions">
                            <span class="siswa-cell-sub">Ilustrasi SVG hemat tinta</span>
                            <button type="button" class="btn-sm btn-soft-neutral" style="color:#b91c1c;"
                                onclick="ai77ClearVisual('${ai77Esc(q.id)}')">✕ Hapus SVG</button>
                        </div>
                    ` : ''}
                </div>
            ` : (q.saranGambar ? `
                <div class="ai77-img-hint">
                    <span>💡 <strong>Saran Gambar:</strong> ${ai77Esc(q.saranGambar)}</span>
                    ${!isReadOnly ? `
                        <label class="btn-sm btn-soft-primary" style="cursor:pointer; margin:0;">
                            🖼️ Unggah Foto
                            <input type="file" accept="image/*" style="display:none;"
                                onchange="ai77UploadManualPhoto('${ai77Esc(q.id)}', this)">
                        </label>
                    ` : ''}
                </div>
            ` : ''))}

            <div class="form-group" style="margin:8px 0;">
                <textarea class="form-control pdf76-q-textarea" rows="2" ${isReadOnly ? 'disabled' : ''}
                    oninput="ai77UpdateQField('${ai77Esc(q.id)}', 'pertanyaan', this.value)">${ai77Esc(q.pertanyaan)}</textarea>
            </div>

            ${isPgLike ? `
                <div class="pdf76-opsi-list">
                    ${(q.opsi || []).map((optText, oIdx) => {
                        const letter = AI77_LETTERS[oIdx] || String(oIdx + 1);
                        const isSel = q.tipe === 'PGK'
                            ? (Array.isArray(q.kunciMulti) && q.kunciMulti.includes(letter))
                            : (String(q.kunci || '').toUpperCase() === letter);
                        return `
                            <div class="pdf76-opsi-row ${isSel ? 'is-correct' : ''}">
                                <button type="button" class="pdf76-key-circle ${isSel ? 'is-selected' : ''}"
                                    ${isReadOnly ? 'disabled' : ''}
                                    onclick="ai77ToggleKey('${ai77Esc(q.id)}', '${letter}')">${letter}</button>
                                <input type="text" class="form-control pdf76-opsi-inp" value="${ai77Esc(optText)}"
                                    ${isReadOnly ? 'disabled' : ''}
                                    oninput="ai77UpdateOption('${ai77Esc(q.id)}', ${oIdx}, this.value)">
                            </div>
                        `;
                    }).join('')}
                </div>
            ` : (q.tipe === 'BS' ? `
                <div style="display:flex; gap:8px; align-items:center;">
                    <span class="siswa-cell-sub"><strong>Kunci:</strong></span>
                    <button type="button" class="pdf76-bs-btn ${q.kunci === 'Benar' ? 'is-selected' : ''}" ${isReadOnly ? 'disabled' : ''}
                        onclick="ai77ToggleKey('${ai77Esc(q.id)}', 'Benar')">✓ Benar</button>
                    <button type="button" class="pdf76-bs-btn ${q.kunci === 'Salah' ? 'is-selected' : ''}" ${isReadOnly ? 'disabled' : ''}
                        onclick="ai77ToggleKey('${ai77Esc(q.id)}', 'Salah')">✕ Salah</button>
                </div>
            ` : `
                <div class="form-group" style="margin:4px 0;">
                    <label style="font-size:0.74rem; color:#047857;">🔑 Kunci Jawaban / Rubrik Singkat:</label>
                    <input type="text" class="form-control" value="${ai77Esc(q.kunci || '')}"
                        ${isReadOnly ? 'disabled' : ''}
                        oninput="ai77UpdateQField('${ai77Esc(q.id)}', 'kunci', this.value)">
                </div>
            `)}

            <!-- Metadata Kisi-Kisi & Pembahasan Otomatis -->
            <div class="ai77-meta-foot">
                <div><strong>📋 Indikator Kisi-Kisi:</strong> ${ai77Esc(q.indikator || '-')}</div>
                ${q.pembahasan ? `<div><strong>💡 Pembahasan:</strong> ${ai77Esc(q.pembahasan)}</div>` : ''}
            </div>
        </article>
    `;
}

// =========================================================
// 4. AKSI FORM, FOTO EduFileVault & SINKRON 1-KLIK EKOSISTEM
// =========================================================
function ai77UpdateForm(field, val, rerender = false) {
    if (!window._ai77State.form) return;
    window._ai77State.form[field] = val;
    if (window._ai77State.draft && ['jenis', 'mapel', 'semester', 'judul', 'kktpAmbang'].includes(field)) {
        window._ai77State.draft[field] = val;
    }
    if (rerender) renderHalamanAiSoal();
}

function ai77ToggleMateriBox() {
    window._ai77State.showMateriBox = !window._ai77State.showMateriBox;
    renderHalamanAiSoal();
}

function ai77ApplyPreset(jenis) {
    if (!window._ai77State.form) return;
    window._ai77State.form.jenis = jenis;
    if (jenis === 'formatif') {
        window._ai77State.form.komposisi = [{ tipe: 'PG', jumlah: 5, bobot: 1 }, { tipe: 'UR', jumlah: 2, bobot: 3 }];
    } else if (jenis === 'sumatif') {
        window._ai77State.form.komposisi = [{ tipe: 'PG', jumlah: 10, bobot: 1 }, { tipe: 'IS', jumlah: 5, bobot: 2 }, { tipe: 'UR', jumlah: 3, bobot: 3 }];
    } else {
        window._ai77State.form.komposisi = [{ tipe: 'PG', jumlah: 15, bobot: 1 }, { tipe: 'IS', jumlah: 5, bobot: 2 }, { tipe: 'UR', jumlah: 5, bobot: 3 }];
    }
    renderHalamanAiSoal();
}

function ai77RefreshPlanSummaryDOM() {
    const komp = window._ai77State.form?.komposisi || [];
    const total = komp.reduce((a, b) => a + (parseInt(b.jumlah, 10) || 0), 0);
    const skor = komp.reduce((a, b) => a + ((parseInt(b.jumlah, 10) || 0) * (Number(b.bobot) || 0)), 0);
    const el = document.getElementById('ai77-plan-summary');
    if (el) el.innerHTML = `Target: <strong>${total} soal</strong> • Est. Max Skor: <strong>${skor}</strong>`;
}

function ai77UpdateKomp(idx, field, val) {
    const blk = window._ai77State.form?.komposisi?.[idx];
    if (!blk) return;
    if (field === 'tipe') {
        blk.tipe = val;
        blk.bobot = AI77_DEFAULT_BOBOT[val] || 1;
        renderHalamanAiSoal();
    } else if (field === 'jumlah') {
        blk.jumlah = Math.max(0, parseInt(val, 10) || 0);
        ai77RefreshPlanSummaryDOM();
    } else if (field === 'bobot') {
        blk.bobot = Math.max(0.5, Number(val) || 1);
        ai77RefreshPlanSummaryDOM();
    }
}

function ai77AddKomp() {
    const komp = window._ai77State.form?.komposisi;
    if (!komp) return;
    const used = new Set(komp.map(b => b.tipe));
    const next = AI77_TIPE_OPTIONS.find(t => !used.has(t.code)) || AI77_TIPE_OPTIONS[4];
    komp.push({ tipe: next.code, jumlah: 3, bobot: next.bobot });
    renderHalamanAiSoal();
}

function ai77RemoveKomp(idx) {
    const komp = window._ai77State.form?.komposisi;
    if (!komp || komp.length <= 1) return;
    komp.splice(idx, 1);
    renderHalamanAiSoal();
}

function ai77UpdateQField(qId, field, val) {
    const q = window._ai77State.draft?.questions?.find(x => x.id === qId);
    if (q) q[field] = val;
}

function ai77UpdateOption(qId, oIdx, val) {
    const q = window._ai77State.draft?.questions?.find(x => x.id === qId);
    if (q && Array.isArray(q.opsi)) q.opsi[oIdx] = val;
}

function ai77ToggleKey(qId, val) {
    const q = window._ai77State.draft?.questions?.find(x => x.id === qId);
    if (!q) return;
    if (q.tipe === 'PGK') {
        if (!Array.isArray(q.kunciMulti)) q.kunciMulti = [];
        if (q.kunciMulti.includes(val)) q.kunciMulti = q.kunciMulti.filter(x => x !== val);
        else q.kunciMulti.push(val);
        q.kunciMulti.sort();
        q.kunci = q.kunciMulti.join(',');
    } else {
        q.kunci = (q.kunci === val) ? '' : val;
    }
    renderHalamanAiSoal();
}

async function ai77UploadManualPhoto(qId, inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    const q = window._ai77State.draft?.questions?.find(x => x.id === qId);
    if (!q) return;

    const objUrl = URL.createObjectURL(file);
    if (typeof window.EduFileVault !== 'undefined' && typeof window.EduFileVault.saveFile === 'function') {
        try {
            const meta = await window.EduFileVault.saveFile(file, { name: `ai_soal_${q.nomor}_${file.name}`, category: 'soal_ai_foto' });
            if (meta?.fileId) {
                window._ai77State.imgUrlCache.set(meta.fileId, objUrl);
                q.imageFileId = meta.fileId;
                q.imageDataUrl = '';
                q.svgMarkup = '';
                if (typeof showToast === 'function') showToast(`🖼️ Foto terpasang pada Soal #${q.nomor}.`, 'success');
                renderHalamanAiSoal();
                return;
            }
        } catch (e) {}
    }

    const fr = new FileReader();
    fr.onload = () => {
        q.imageDataUrl = fr.result || '';
        q.imageFileId = '';
        q.svgMarkup = '';
        renderHalamanAiSoal();
    };
    fr.readAsDataURL(file);
}

function ai77ClearVisual(qId) {
    const q = window._ai77State.draft?.questions?.find(x => x.id === qId);
    if (!q) return;
    q.imageFileId = '';
    q.imageDataUrl = '';
    q.svgMarkup = '';
    renderHalamanAiSoal();
}

function ai77DeleteQ(qId) {
    const draft = window._ai77State.draft;
    if (!draft || !confirm('Hapus butir soal ini?')) return;
    draft.questions = draft.questions.filter(q => q.id !== qId);
    draft.questions.forEach((q, idx) => { q.nomor = idx + 1; });
    renderHalamanAiSoal();
}

function ai77ResetHasil() {
    if (!confirm('Kosongkan seluruh draf soal hasil AI di layar ini?')) return;
    if (window._ai77State.draft) window._ai77State.draft.questions = [];
    renderHalamanAiSoal();
}

function ai77SwitchClass(classId) {
    window._ai77State.selectedClassId = classId;
    window._ai77State.draft = null;
    renderHalamanAiSoal();
}

function ai77ToggleAdminEnabled() {
    if (!ai77IsAdmin()) return;
    const cur = ai77GetSettings();
    ai77SaveSettings({ ...cur, enabled: !cur.enabled });
    if (typeof showToast === 'function') {
        showToast(!cur.enabled ? '▶️ Generator Soal AI diaktifkan untuk semua guru.' : '⏸️ Generator Soal AI dijeda sementara.', 'info');
    }
    renderHalamanAiSoal();
}

function ai77HydrateImages() {
    const qs = window._ai77State.draft?.questions || [];
    qs.forEach(async (q) => {
        if (!q.imageFileId && !q.imageDataUrl) return;
        const el = document.getElementById(`ai77-qimg-${q.id}`);
        if (!el || el.dataset.loaded === '1') return;
        if (q.imageFileId) {
            const cached = window._ai77State.imgUrlCache.get(q.imageFileId);
            if (cached) { el.src = cached; el.dataset.loaded = '1'; return; }
            if (typeof window.EduFileVault?.getFile === 'function') {
                const rec = await window.EduFileVault.getFile(q.imageFileId);
                if (rec?.blob) {
                    const u = URL.createObjectURL(rec.blob);
                    window._ai77State.imgUrlCache.set(q.imageFileId, u);
                    el.src = u;
                    el.dataset.loaded = '1';
                    return;
                }
            }
        }
        if (q.imageDataUrl) { el.src = q.imageDataUrl; el.dataset.loaded = '1'; }
    });
}

// SINKRON 1-KLIK: BANK SOAL + KISI-KISI & KOGNITIF (TAHAP 74) + ANALISIS NILAI (TAHAP 73)
function ai77SimpanDanSinkronSemua() {
    const core = ai77Core();
    const st = window._ai77State;
    const draft = st.draft;
    const form = st.form;
    if (!core || !draft || !draft.questions.length) return;

    const sess = core.getSession();
    const { school } = core.getSchoolAndClasses(sess);
    const nowIso = new Date().toISOString();
    const jenisLabel = core.JENIS_ASESMEN[form.jenis]?.label || form.jenis;

    draft.jenis = form.jenis;
    draft.mapel = form.mapel;
    draft.semester = form.semester;
    draft.kktpAmbang = Number(form.kktpAmbang) || 75;
    draft.judul = (form.judul || draft.judul || `${jenisLabel} ${form.mapel} — ${form.materi || 'AI'}`).trim();
    draft.tpText = form.tp || draft.tpText || '';

    // 1. Bentuk/Perbarui Paket di GuruAsesmenCore (Tahap 73 + 74)
    const pakets = core.getClassPackages(draft.classId);
    const linkedIdx = draft.linkedPaketId ? pakets.findIndex(p => p.id === draft.linkedPaketId) : -1;
    const existingPaket = linkedIdx !== -1 ? pakets[linkedIdx] : null;
    const paketId = existingPaket?.id || ('asmpkt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5));

    const blocks = [];
    const mappedQuestions = [];
    const mappedKisi = [];

    draft.questions.forEach((q, idx) => {
        const no = idx + 1;
        const bobot = Number(q.bobot) || AI77_DEFAULT_BOBOT[q.tipe] || 1;
        const last = blocks[blocks.length - 1];
        if (last && last.tipe === q.tipe && Number(last.bobot) === bobot) last.jumlah += 1;
        else blocks.push({ tipe: q.tipe, jumlah: 1, bobot });

        const qId = `q_${no}_${String(q.tipe || 'pg').toLowerCase()}`;

        mappedQuestions.push({
            id: qId,
            no,
            tipe: q.tipe,
            bobot,
            customBobot: true,
            tp: q.tp || draft.tpText,
            level: q.level || 'L1',
            kognitif: q.kognitif || 'C2',
            solo: q.solo || 'Multistruktural'
        });

        mappedKisi.push({
            id: `ks_${no}_${Date.now().toString(36).slice(-3)}`,
            noSoal: no,
            questionId: qId,
            tp: q.tp || draft.tpText || '-',
            materi: q.materi || form.materi || '',
            indikator: q.indikator || '',
            tipe: q.tipe,
            kognitif: q.kognitif || 'C2',
            level: q.level || 'L1',
            solo: q.solo || 'Multistruktural',
            bobot
        });
    });

    const paketPayload = {
        id:            paketId,
        schoolId:      school.id,
        classId:       draft.classId,
        className:     draft.className,
        guruId:        sess?.userId || '',
        guruNama:      sess?.nama || 'Guru',
        jenis:         draft.jenis,
        mapel:         draft.mapel,
        judul:         draft.judul,
        semester:      draft.semester,
        tanggal:       draft.tanggal || core.todayStr(),
        kktpAmbang:    draft.kktpAmbang,
        tpText:        draft.tpText,
        blocks,
        questions:     mappedQuestions,
        scores:        existingPaket?.scores || {},
        kktpConfig:    existingPaket?.kktpConfig || null,
        kisiKisi:      mappedKisi,
        tataTertib:    existingPaket?.tataTertib || null,
        remedial:      existingPaket?.remedial || {},
        pengayaan:     existingPaket?.pengayaan || {},
        sourcePdfBankId: draft.id,
        syncedAt:      existingPaket?.syncedAt || '',
        updatedAt:     nowIso
    };

    if (linkedIdx !== -1) pakets[linkedIdx] = paketPayload;
    else pakets.unshift(paketPayload);
    core.saveClassPackages(draft.classId, pakets);

    // 2. Simpan ke Bank Soal Bersama (guru_pdf_soal_bank_v1)
    draft.linkedPaketId = paketId;
    draft.updatedAt = nowIso;
    const banks = ai77GetClassBanks(draft.classId);
    const bIdx = banks.findIndex(b => b.id === draft.id);
    const copy = JSON.parse(JSON.stringify(draft));
    if (bIdx !== -1) banks[bIdx] = copy;
    else banks.unshift(copy);
    ai77SaveClassBanks(draft.classId, banks);

    if (typeof showToast === 'function') {
        showToast(
            `✅ "${draft.judul}" (${draft.questions.length} soal) tersimpan ke Bank Soal, Kisi-Kisi, Analisis Kognitif & Meja Analisis Nilai!`,
            'success'
        );
    }
}

// =========================================================
// 5. CETAK NASKAH SOAL & KUNCI PEMBAHASAN (PUTIH HEMAT TINTA)
// =========================================================
async function ai77PrintNaskah(keyOnly = false) {
    const core = ai77Core();
    const draft = window._ai77State.draft;
    if (!core || !draft || !draft.questions.length) return;

    const sess = core.getSession();
    const { school } = core.getSchoolAndClasses(sess);
    const jm = core.JENIS_ASESMEN[draft.jenis] || core.JENIS_ASESMEN.formatif;

    const imgMap = new Map();
    if (!keyOnly) {
        for (const q of draft.questions) {
            if (q.imageFileId) {
                const c = window._ai77State.imgUrlCache.get(q.imageFileId);
                if (c) imgMap.set(q.id, c);
                else if (typeof window.EduFileVault?.getFile === 'function') {
                    const rec = await window.EduFileVault.getFile(q.imageFileId);
                    if (rec?.blob) {
                        const u = URL.createObjectURL(rec.blob);
                        window._ai77State.imgUrlCache.set(q.imageFileId, u);
                        imgMap.set(q.id, u);
                    }
                }
            } else if (q.imageDataUrl) {
                imgMap.set(q.id, q.imageDataUrl);
            }
        }
    }

    const html = keyOnly ? `
        <div class="an74-print-doc">
            <h2>KUNCI JAWABAN, PEMBAHASAN & SEBARAN KOGNITIF (${ai77Esc(jm.label.toUpperCase())})</h2>
            <p class="an74-print-meta">
                <strong>${ai77Esc(school.nama)}</strong> • ${ai77Esc(draft.className)} •
                ${ai77Esc(draft.mapel)} — <strong>${ai77Esc(draft.judul || 'Naskah Soal AI')}</strong> • Semester ${ai77Esc(draft.semester || '1')}
            </p>
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:36px;" class="col-center">No</th>
                        <th style="width:52px;" class="col-center">Tipe</th>
                        <th style="width:72px;" class="col-center">Kognitif</th>
                        <th style="width:110px;">Kunci</th>
                        <th>Pembahasan Singkat</th>
                        <th style="width:45px;" class="col-center">Bbt</th>
                    </tr>
                </thead>
                <tbody>
                    ${draft.questions.map(q => `
                        <tr>
                            <td class="col-center"><strong>${q.nomor}</strong></td>
                            <td class="col-center">${ai77Esc(q.tipe)}</td>
                            <td class="col-center">${ai77Esc(q.level)} (${ai77Esc(q.kognitif)})</td>
                            <td><strong>${ai77Esc(q.tipe === 'PGK' ? (q.kunciMulti || []).join(', ') : (q.kunci || '-'))}</strong></td>
                            <td><small>${ai77Esc(q.pembahasan || '-')}</small></td>
                            <td class="col-center">${q.bobot || 1}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    ` : `
        <div class="an74-print-doc">
            <h2>NASKAH SOAL ${ai77Esc(jm.label.toUpperCase())}</h2>
            <p class="an74-print-meta">
                <strong>${ai77Esc(school.nama)}</strong> • ${ai77Esc(draft.className)} •
                Mata Pelajaran: <strong>${ai77Esc(draft.mapel)}</strong> • Semester ${ai77Esc(draft.semester || '1')}<br>
                Materi: <strong>${ai77Esc(draft.judul || '-')}</strong> • Nama Siswa: ___________________________ • Tanggal: ______________
            </p>
            <div class="pdf76-print-q-list">
                ${draft.questions.map(q => {
                    const imgSrc = imgMap.get(q.id) || '';
                    const visualBlock = imgSrc
                        ? `<div class="pdf76-print-img"><img src="${imgSrc}" alt="Gambar ${q.nomor}"></div>`
                        : (q.svgMarkup ? `<div class="pdf76-print-img ai77-print-svg">${ai77SanitizeSvg(q.svgMarkup)}</div>` : '');
                    return `
                        <div class="pdf76-print-q-item">
                            ${q.stimulus ? `<div class="pdf76-print-stim">${ai77Esc(q.stimulus)}</div>` : ''}
                            ${visualBlock}
                            <div class="pdf76-print-q-text"><strong>${q.nomor}.</strong> ${ai77Esc(q.pertanyaan)}</div>
                            ${(q.tipe === 'PG' || q.tipe === 'PGK') && Array.isArray(q.opsi) ? `
                                <div class="pdf76-print-opsi">
                                    ${q.opsi.map((opt, idx) => `<div><strong>${AI77_LETTERS[idx] || idx + 1}.</strong> ${ai77Esc(opt)}</div>`).join('')}
                                </div>
                            ` : (q.tipe === 'BS' ? `
                                <div class="pdf76-print-opsi"><div>( &nbsp; ) Benar &nbsp;&nbsp;&nbsp;&nbsp; ( &nbsp; ) Salah</div></div>
                            ` : `
                                <div class="pdf76-print-lines">Jawaban: ____________________________________________________________________</div>
                            `)}
                        </div>
                    `;
                }).join('')}
            </div>
        </div>
    `;

    if (typeof window.an74RunIsolatedPrint === 'function') {
        window.an74RunIsolatedPrint(html);
    } else {
        window.print();
    }
}

// =========================================================
// 6. TOMBOL PINTAS DI HALAMAN ASESMEN (FORMATIF/SUMATIF/SAS) & ROUTER
// =========================================================
function ai77InjectShortcutButtons() {
    try {
        const path = (window.location.hash.replace(/^#/, '').split('?')[0] || '/').toLowerCase();
        if (path.startsWith('/guru/ai-soal')) return;

        // Deteksi otomatis kategori jika guru sedang di halaman formatif/sumatif/sas
        const preJenis = path.includes('sas') ? 'sas' : (path.includes('sumatif') ? 'sumatif' : (path.includes('formatif') ? 'formatif' : ''));
        const targetRoute = preJenis ? `/guru/ai-soal/${preJenis}` : '/guru/ai-soal';

        // 1. Tambahkan tombol ke Pita Tahap 73 (Dashboard Guru & Halaman Penilaian)
        const strip = document.getElementById('guru-an73-shortcut-strip');
        if (strip && !strip.querySelector('#btn-ai77-jump')) {
            const rightBox = strip.querySelector('.guru-att-right');
            if (rightBox) {
                const btn = document.createElement('button');
                btn.id = 'btn-ai77-jump';
                btn.type = 'button';
                btn.className = 'btn-sm btn-soft-primary';
                btn.style.cssText = 'padding:7px 12px; font-size:0.8rem; background:linear-gradient(135deg,#f5f3ff,#eff6ff); color:#6d28d9; border-color:#c4b5fd;';
                btn.textContent = '✨ Buat Soal AI';
                btn.onclick = () => {
                    if (typeof navigateTo === 'function') navigateTo(targetRoute);
                    else window.location.hash = '#' + targetRoute;
                };
                rightBox.prepend(btn);
            }
            return;
        }

        // 2. Jika berada di halaman Asesmen (Formatif/Sumatif/SAS) yang tidak memiliki pita Tahap 73 -> sisipkan pita ringkas
        const isAsesmenRoute = path.startsWith('/guru/') && (path.includes('asesmen') || path.includes('formatif') || path.includes('sumatif') || path.includes('sas'));
        if (!isAsesmenRoute || document.getElementById('guru-ai77-asesmen-bar')) return;

        const target =
            document.querySelector('#app main') ||
            document.querySelector('#app .guru-main') ||
            document.querySelector('#app .container') ||
            document.getElementById('app');
        if (!target) return;

        const bar = document.createElement('section');
        bar.id = 'guru-ai77-asesmen-bar';
        bar.className = 'guru-an73-strip no-print';
        bar.style.cssText = 'max-width:1280px; margin:12px auto 14px; border-color:#c4b5fd; background:linear-gradient(135deg,#f5f3ff 0%,#ffffff 100%);';
        bar.innerHTML = `
            <div class="guru-att-left">
                <span class="guru-att-ico">✨</span>
                <div>
                    <strong>Asisten Pembuat Soal AI & Upload PDF</strong>
                    <span>Susun soal Formatif, Sumatif, maupun SAS otomatis lengkap dengan kunci jawaban, kisi-kisi, dan analisis nilai.</span>
                </div>
            </div>
            <div class="guru-att-right" style="display:flex; gap:7px; flex-wrap:wrap;">
                <button type="button" class="ks-btn-primary" style="padding:7px 13px; font-size:0.8rem; background:linear-gradient(135deg,#7c3aed,#2563eb);"
                    onclick="navigateTo('${targetRoute}')">
                    ✨ Buat Soal dengan AI
                </button>
                <button type="button" class="btn-sm btn-soft-primary" style="padding:7px 12px; font-size:0.8rem;"
                    onclick="navigateTo('/guru/upload-pdf-soal')">
                    📄 Upload PDF Soal (AI)
                </button>
            </div>
        `;
        const topHeader = target.id === 'app' ? target.querySelector(':scope > header, :scope > .navbar, :scope > .topbar') : null;
        if (topHeader) topHeader.insertAdjacentElement('afterend', bar);
        else target.prepend(bar);
    } catch (e) {}
}

function ai77HandleRoute(path) {
    if (!path) return false;
    if (path === '/guru/ai-soal' || path.startsWith('/guru/ai-soal/')) {
        const rest = path.slice('/guru/ai-soal'.length).replace(/^\/+/, '');
        return renderHalamanAiSoal(rest);
    }
    return false;
}
window.ai77HandleRoute = ai77HandleRoute;

window.addEventListener('hashchange', (event) => {
    const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
    if (p === '/guru/ai-soal' || p.startsWith('/guru/ai-soal/')) {
        event.stopImmediatePropagation();
        ai77HandleRoute(p);
        return;
    }
    setTimeout(ai77InjectShortcutButtons, 280);
}, true);

window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isAi77Wrapped) {
        const origRoute = window.handleRouteChange;
        window.handleRouteChange = function (...args) {
            const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
            if (p === '/guru/ai-soal' || p.startsWith('/guru/ai-soal/')) {
                return ai77HandleRoute(p);
            }
            const res = origRoute.apply(this, args);
            setTimeout(ai77InjectShortcutButtons, 240);
            return res;
        };
        window.handleRouteChange._isAi77Wrapped = true;
    }

    const appEl = document.getElementById('app');
    if (appEl && typeof MutationObserver !== 'undefined') {
        let t = 0;
        const obs = new MutationObserver(() => {
            if (t) clearTimeout(t);
            t = setTimeout(ai77InjectShortcutButtons, 200);
        });
        obs.observe(appEl, { childList: true, subtree: true });
    }

    setTimeout(() => {
        const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
        if (p === '/guru/ai-soal' || p.startsWith('/guru/ai-soal/')) {
            ai77HandleRoute(p);
        } else {
            ai77InjectShortcutButtons();
        }
    }, 410);
});