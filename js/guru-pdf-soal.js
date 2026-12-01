/* =========================================================
   TAHAP 76: UPLOAD PDF SOAL OTOMATIS (AI VISION HYBRID)
   RUTE: #/guru/upload-pdf-soal
   - RENDER PDF RESOLUSI TINGGI VIA pdf.js (LAZY LOAD)
   - EKSTRAKSI SOAL + KOORDINAT GAMBAR VIA SUPABASE EDGE FUNCTION
     'parse-pdf-soal' (GEMINI API AMAN DI SERVER SUPABASE)
   - AUTO-CROP GAMBAR + MANUAL RE-CROP (MOUSE & TOUCH)
   - SIMPAN GAMBAR KE EduFileVault (SUPABASE STORAGE LINTAS PERANGKAT)
   - SPLIT-SCREEN EDITOR + KUNCI JAWABAN 1-KLIK + CETAK HEMAT TINTA
   - SINKRON LANGSUNG KE ANALISIS NILAI (TAHAP 73) & KISI-KISI (TAHAP 74)
   ========================================================= */

const PDF76_BANK_KEY = 'guru_pdf_soal_bank_v1';
const PDF76_EDGE_FUNC_NAME = 'parse-pdf-soal';
const PDF76_LETTERS = ['A', 'B', 'C', 'D', 'E'];

const PDF76_DEFAULT_BOBOT = {
    PG: 1,
    PGK: 2,
    BS: 1,
    JD: 1,
    IS: 2,
    UR: 3
};

window._pdf76State = {
    selectedClassId: '',
    selectedBankId: '',
    // State dokumen aktif di memori (tidak disimpan ke localStorage agar ringan)
    renderedPages: [],     // [{ pageNum, width, height, fullDataUrl, aiBase64 }]
    currentPageIdx: 0,
    isProcessing: false,
    progressText: '',
    progressPct: 0,
    filterMode: 'all',     // 'all' | 'nokey' | 'withimg'
    // State manual re-crop di panel kiri
    cropTargetQId: '',     // jika terisi -> panel kiri aktif mode drag-to-crop
    cropDrag: null,
    // Cache ObjectURL gambar dari EduFileVault agar cepat & hemat memori
    imgUrlCache: new Map(),
    // Draft metadata & soal yang sedang diedit
    draft: null
};

// =========================================================
// 1. LOADER pdf.js OTOMATIS & HELPER DASAR
// =========================================================
let _pdf76LibPromise = null;

function pdf76LoadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (_pdf76LibPromise) return _pdf76LibPromise;

    _pdf76LibPromise = new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
        script.onload = () => {
            if (window.pdfjsLib) {
                window.pdfjsLib.GlobalWorkerOptions.workerSrc =
                    'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
                resolve(window.pdfjsLib);
            } else {
                reject(new Error('Library pdf.js gagal diinisialisasi.'));
            }
        };
        script.onerror = () => reject(new Error('Gagal memuat pdf.js dari CDN. Periksa koneksi internet.'));
        document.head.appendChild(script);
    });
    return _pdf76LibPromise;
}

function pdf76Core() {
    return window.GuruAsesmenCore || null;
}

function pdf76Esc(str) {
    if (typeof escapeHtml === 'function') return escapeHtml(str);
    return String(str ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function pdf76ReadBankAll() {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.getRaw === 'function') {
            const v = EduDB.getRaw(PDF76_BANK_KEY, {});
            return (v && typeof v === 'object') ? v : {};
        }
        const raw = localStorage.getItem('edusmart_' + PDF76_BANK_KEY);
        const parsed = raw ? JSON.parse(raw) : {};
        return (parsed && typeof parsed === 'object') ? parsed : {};
    } catch (e) {
        return {};
    }
}

function pdf76WriteBankAll(obj) {
    try {
        if (typeof EduDB !== 'undefined' && typeof EduDB.setRaw === 'function') {
            EduDB.setRaw(PDF76_BANK_KEY, obj);
        } else {
            localStorage.setItem('edusmart_' + PDF76_BANK_KEY, JSON.stringify(obj));
        }
    } catch (e) {
        console.error('[Tahap 76 - Simpan Bank Soal PDF]', e);
    }
}

function pdf76GetClassBanks(classId) {
    if (!classId) return [];
    const all = pdf76ReadBankAll();
    return Array.isArray(all[classId]) ? all[classId] : [];
}

function pdf76SaveClassBanks(classId, list) {
    if (!classId) return;
    const all = pdf76ReadBankAll();
    all[classId] = Array.isArray(list) ? list : [];
    pdf76WriteBankAll(all);
}

function pdf76CreateEmptyDraft(classId, className, sess) {
    const core = pdf76Core();
    const mapels = core ? core.getMapelOptions(sess) : ['Matematika', 'Bahasa Indonesia', 'IPAS', 'Pendidikan Pancasila'];
    return {
        id: 'pdfbank_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        classId,
        className: className || 'Kelas',
        guruNama: sess?.nama || 'Guru',
        jenis: 'formatif',
        mapel: mapels[0] || 'Matematika',
        semester: '1',
        judul: '',
        tanggal: core ? core.todayStr() : new Date().toISOString().slice(0, 10),
        kktpAmbang: 75,
        sourceFileName: '',
        linkedPaketId: '',
        questions: [],
        updatedAt: new Date().toISOString()
    };
}

function pdf76Clone(obj) {
    return JSON.parse(JSON.stringify(obj));
}

function pdf76HasAnswerKey(q) {
    if (!q) return false;
    if (q.tipe === 'PGK') return Array.isArray(q.kunciMulti) && q.kunciMulti.length > 0;
    return String(q.kunci ?? '').trim().length > 0;
}

// =========================================================
// 2. PEMROSESAN GAMBAR (AUTO-CROP & SIMPAN KE EduFileVault)
// =========================================================
function pdf76LoadImageEl(src) {
    return new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
    });
}

async function pdf76CropBoxFromPage(pageObj, box1000, labelName = 'soal') {
    if (!pageObj || !pageObj.fullDataUrl || !Array.isArray(box1000) || box1000.length !== 4) {
        return null;
    }

    const [yminRaw, xminRaw, ymaxRaw, xmaxRaw] = box1000.map(Number);
    if ([yminRaw, xminRaw, ymaxRaw, xmaxRaw].some(n => isNaN(n))) return null;

    const ymin = Math.max(0, Math.min(995, yminRaw));
    const xmin = Math.max(0, Math.min(995, xminRaw));
    const ymax = Math.max(ymin + 15, Math.min(1000, ymaxRaw));
    const xmax = Math.max(xmin + 15, Math.min(1000, xmaxRaw));

    const img = await pdf76LoadImageEl(pageObj.fullDataUrl);
    const W = img.naturalWidth || pageObj.width;
    const H = img.naturalHeight || pageObj.height;

    const pad = 8;
    const sx = Math.max(0, Math.floor((xmin / 1000) * W) - pad);
    const sy = Math.max(0, Math.floor((ymin / 1000) * H) - pad);
    const sw = Math.min(W - sx, Math.ceil(((xmax - xmin) / 1000) * W) + pad * 2);
    const sh = Math.min(H - sy, Math.ceil(((ymax - ymin) / 1000) * H) + pad * 2);

    if (sw < 24 || sh < 24) return null;

    // Batasi lebar maksimum 960px agar tajam di layar & ringan di Supabase Storage
    const maxW = 960;
    const scale = sw > maxW ? (maxW / sw) : 1;
    const cw = Math.round(sw * scale);
    const ch = Math.round(sh * scale);

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, cw, ch);

    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.86));
    if (!blob) return null;

    return await pdf76StoreBlobToVault(blob, `${labelName}_${Date.now()}.jpg`);
}

async function pdf76StoreBlobToVault(blob, fileName = 'gambar_soal.jpg') {
    const fileObj = (blob instanceof File)
        ? blob
        : new File([blob], fileName, { type: blob.type || 'image/jpeg' });

    const objUrl = URL.createObjectURL(fileObj);

    if (typeof window.EduFileVault !== 'undefined' && typeof window.EduFileVault.saveFile === 'function') {
        try {
            const meta = await window.EduFileVault.saveFile(fileObj, {
                name: fileName,
                category: 'soal_pdf_crop'
            });
            if (meta && meta.fileId) {
                window._pdf76State.imgUrlCache.set(meta.fileId, objUrl);
                return { fileId: meta.fileId, inlineDataUrl: '' };
            }
        } catch (err) {
            console.warn('[Tahap 76 - EduFileVault fallback]', err);
        }
    }

    // Fallback bila EduFileVault tidak tersedia: simpan DataURL terkompresi
    const dataUrl = await new Promise(resolve => {
        const fr = new FileReader();
        fr.onload = () => resolve(fr.result || '');
        fr.onerror = () => resolve('');
        fr.readAsDataURL(fileObj);
    });
    return { fileId: '', inlineDataUrl: dataUrl };
}

async function pdf76ResolveQuestionImgUrl(q) {
    if (!q) return '';
    if (q.imageFileId) {
        const cached = window._pdf76State.imgUrlCache.get(q.imageFileId);
        if (cached) return cached;
        if (typeof window.EduFileVault !== 'undefined' && typeof window.EduFileVault.getFile === 'function') {
            try {
                const rec = await window.EduFileVault.getFile(q.imageFileId);
                if (rec && rec.blob) {
                    const url = URL.createObjectURL(rec.blob);
                    window._pdf76State.imgUrlCache.set(q.imageFileId, url);
                    return url;
                }
            } catch (e) {}
        }
    }
    return q.imageDataUrl || '';
}

function pdf76HydrateVisibleImages() {
    const draft = window._pdf76State.draft;
    if (!draft || !Array.isArray(draft.questions)) return;
    draft.questions.forEach(async (q) => {
        if (!q.imageFileId && !q.imageDataUrl) return;
        const imgEl = document.getElementById(`pdf76-qimg-${q.id}`);
        if (!imgEl || imgEl.dataset.loaded === '1') return;
        const url = await pdf76ResolveQuestionImgUrl(q);
        if (url) {
            imgEl.src = url;
            imgEl.dataset.loaded = '1';
        }
    });
}

// =========================================================
// 3. PIPELINE RENDER PDF -> EDGE FUNCTION GEMINI -> AUTO-CROP
// =========================================================
function pdf76Sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
}

async function pdf76CallEdgeFunction(imageBase64, pageNumber) {
    const cfg = window.PORTAL_CLOUD_CONFIG || {};
    const baseUrl = String(cfg.url || '').replace(/\/+$/, '');
    const apiKey = String(cfg.publishableKey || '').trim();

    if (!baseUrl || !apiKey) {
        throw new Error('Konfigurasi Supabase (js/cloud-config.js) belum aktif.');
    }

    const endpoint = `${baseUrl}/functions/v1/${PDF76_EDGE_FUNC_NAME}`;

    for (let attempt = 1; attempt <= 2; attempt++) {
        const res = await fetch(endpoint, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'apikey': apiKey
            },
            body: JSON.stringify({
                imageBase64,
                mimeType: 'image/jpeg',
                pageNumber
            })
        });

        let data = {};
        try {
            data = await res.json();
        } catch (e) {}

        if (res.status === 429 && attempt === 1) {
            pdf76SetProgress(`Batas kecepatan AI tercapai — menunggu 4 detik lalu mencoba ulang halaman ${pageNumber}...`, window._pdf76State.progressPct);
            await pdf76Sleep(4000);
            continue;
        }

        if (!res.ok) {
            const msg = data?.error || data?.message || `Gagal menghubungi Edge Function (${res.status})`;
            throw new Error(msg);
        }

        return Array.isArray(data?.questions) ? data.questions : [];
    }
    return [];
}

function pdf76SetProgress(text, pct) {
    window._pdf76State.progressText = text;
    window._pdf76State.progressPct = Math.max(0, Math.min(100, Math.round(pct)));
    const txtEl = document.getElementById('pdf76-prog-txt');
    const barEl = document.getElementById('pdf76-prog-bar');
    if (txtEl) txtEl.textContent = text;
    if (barEl) barEl.style.width = `${window._pdf76State.progressPct}%`;
}

async function pdf76RenderPdfFileToPages(file, maxPages = 15) {
    const isImage = /^image\//i.test(file.type || '') || /\.(jpg|jpeg|png|webp)$/i.test(file.name || '');

    // Bonus: mendukung langsung foto lembar soal (.jpg/.png) selain .pdf
    if (isImage) {
        const dataUrl = await new Promise((resolve, reject) => {
            const fr = new FileReader();
            fr.onload = () => resolve(fr.result);
            fr.onerror = reject;
            fr.readAsDataURL(file);
        });
        const img = await pdf76LoadImageEl(dataUrl);
        const canvas = document.createElement('canvas');
        const scale = img.naturalWidth > 1400 ? (1400 / img.naturalWidth) : 1;
        canvas.width = Math.round(img.naturalWidth * scale);
        canvas.height = Math.round(img.naturalHeight * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        const aiDataUrl = canvas.toDataURL('image/jpeg', 0.84);
        return [{
            pageNum: 1,
            width: img.naturalWidth,
            height: img.naturalHeight,
            fullDataUrl: dataUrl,
            aiBase64: aiDataUrl.replace(/^data:image\/\w+;base64,/, '')
        }];
    }

    const pdfjsLib = await pdf76LoadPdfJs();
    const arrayBuffer = await file.arrayBuffer();
    const pdfDoc = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const total = Math.min(pdfDoc.numPages, maxPages);
    const pages = [];

    for (let p = 1; p <= total; p++) {
        pdf76SetProgress(`Merender halaman ${p} dari ${total} PDF...`, (p / total) * 28);
        const page = await pdfDoc.getPage(p);

        // Skala 2.0 untuk potongan gambar yang tajam
        const hiVp = page.getViewport({ scale: 2.0 });
        const hiCanvas = document.createElement('canvas');
        hiCanvas.width = Math.round(hiVp.width);
        hiCanvas.height = Math.round(hiVp.height);
        const hiCtx = hiCanvas.getContext('2d');
        hiCtx.fillStyle = '#ffffff';
        hiCtx.fillRect(0, 0, hiCanvas.width, hiCanvas.height);
        await page.render({ canvasContext: hiCtx, viewport: hiVp }).promise;
        const fullDataUrl = hiCanvas.toDataURL('image/jpeg', 0.90);

        // Versi ukuran sedang (maks lebar 1280px) untuk dikirim hemat bandwidth ke Gemini AI
        const aiScale = hiCanvas.width > 1280 ? (1280 / hiCanvas.width) : 1;
        const aiCanvas = document.createElement('canvas');
        aiCanvas.width = Math.round(hiCanvas.width * aiScale);
        aiCanvas.height = Math.round(hiCanvas.height * aiScale);
        const aiCtx = aiCanvas.getContext('2d');
        aiCtx.fillStyle = '#ffffff';
        aiCtx.fillRect(0, 0, aiCanvas.width, aiCanvas.height);
        aiCtx.drawImage(hiCanvas, 0, 0, aiCanvas.width, aiCanvas.height);
        const aiDataUrl = aiCanvas.toDataURL('image/jpeg', 0.82);

        pages.push({
            pageNum: p,
            width: hiCanvas.width,
            height: hiCanvas.height,
            fullDataUrl,
            aiBase64: aiDataUrl.replace(/^data:image\/\w+;base64,/, '')
        });
    }

    return pages;
}

async function pdf76HandleFileSelected(fileInput) {
    const file = fileInput?.files?.[0];
    if (!file) return;
    if (window._pdf76State.isProcessing) return;

    const st = window._pdf76State;
    if (!st.draft) return;

    const appendMode = st.draft.questions.length > 0 && confirm(
        `Sudah ada ${st.draft.questions.length} soal di meja kerja.\n\nKlik OK untuk MENAMBAHKAN soal baru dari file ini.\nKlik Cancel untuk MENGGANTI seluruh soal dengan file baru ini.`
    );

    st.isProcessing = true;
    st.cropTargetQId = '';
    st.progressText = 'Menyiapkan pembaca PDF...';
    st.progressPct = 5;
    renderHalamanUploadPdfSoal();

    try {
        const pages = await pdf76RenderPdfFileToPages(file, 15);
        st.renderedPages = pages;
        st.currentPageIdx = 0;

        if (!st.draft.judul) {
            st.draft.judul = file.name.replace(/\.(pdf|jpg|jpeg|png|webp)$/i, '').replace(/[_-]+/g, ' ').trim();
        }
        st.draft.sourceFileName = file.name;

        const extractedAll = appendMode ? [...st.draft.questions] : [];
        let cropSuccessCount = 0;

        for (let i = 0; i < pages.length; i++) {
            const pg = pages[i];
            const basePct = 30 + (i / pages.length) * 65;
            pdf76SetProgress(`🤖 AI sedang membaca teks, kolom & gambar Halaman ${pg.pageNum}/${pages.length}...`, basePct);

            const rawQuestions = await pdf76CallEdgeFunction(pg.aiBase64, pg.pageNum);

            for (let qIdx = 0; qIdx < rawQuestions.length; qIdx++) {
                const rq = rawQuestions[qIdx] || {};
                const tipeClean = ['PG', 'PGK', 'BS', 'JD', 'IS', 'UR'].includes(String(rq.tipe || '').toUpperCase())
                    ? String(rq.tipe).toUpperCase()
                    : (Array.isArray(rq.opsi) && rq.opsi.length >= 2 ? 'PG' : 'UR');

                let opsiArr = Array.isArray(rq.opsi) ? rq.opsi.map(o => String(o ?? '').trim()).filter(Boolean) : [];
                if ((tipeClean === 'PG' || tipeClean === 'PGK') && opsiArr.length === 0) {
                    opsiArr = ['', '', '', ''];
                }

                let imageFileId = '';
                let imageDataUrl = '';
                let imageBox = null;

                if (Array.isArray(rq.gambar_box) && rq.gambar_box.length === 4) {
                    pdf76SetProgress(`✂️ Memotong gambar otomatis pada Halaman ${pg.pageNum} (Soal #${rq.nomor || (extractedAll.length + 1)})...`, basePct + 5);
                    try {
                        const stored = await pdf76CropBoxFromPage(pg, rq.gambar_box, `hal${pg.pageNum}_soal${rq.nomor || qIdx + 1}`);
                        if (stored) {
                            imageFileId = stored.fileId;
                            imageDataUrl = stored.inlineDataUrl;
                            imageBox = rq.gambar_box.map(Number);
                            cropSuccessCount++;
                        }
                    } catch (cropErr) {
                        console.warn('[Tahap 76 - Auto Crop]', cropErr);
                    }
                }

                extractedAll.push({
                    id: 'pq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
                    nomor: extractedAll.length + 1,
                    tipe: tipeClean,
                    bobot: PDF76_DEFAULT_BOBOT[tipeClean] || 1,
                    stimulus: String(rq.stimulus || '').trim(),
                    pertanyaan: String(rq.pertanyaan || '').trim(),
                    opsi: opsiArr,
                    kunci: '',
                    kunciMulti: [],
                    imageFileId,
                    imageDataUrl,
                    imageBox,
                    imagePos: rq.posisi_gambar === 'bawah' ? 'bawah' : 'atas',
                    sourcePage: pg.pageNum
                });
            }

            // Jeda ringan antar halaman agar tidak menyentuh rate limit paket gratis Gemini
            if (i < pages.length - 1) {
                await pdf76Sleep(1100);
            }
        }

        // Rapikan penomoran berurutan
        extractedAll.forEach((q, idx) => { q.nomor = idx + 1; });
        st.draft.questions = extractedAll;
        st.draft.updatedAt = new Date().toISOString();

        pdf76SetProgress('Selesai!', 100);

        if (typeof showToast === 'function') {
            showToast(
                `✨ Berhasil mengekstrak ${extractedAll.length} soal & memotong ${cropSuccessCount} gambar otomatis! Tinggal klik kunci jawabannya.`,
                'success'
            );
        }
    } catch (err) {
        console.error('[Tahap 76 - Proses PDF]', err);
        if (typeof showToast === 'function') {
            showToast(`❌ Gagal memproses PDF: ${err.message || err}`, 'error');
        } else {
            alert(`Gagal memproses PDF: ${err.message || err}`);
        }
    } finally {
        st.isProcessing = false;
        if (fileInput) fileInput.value = '';
        renderHalamanUploadPdfSoal();
    }
}

// =========================================================
// 4. RENDER UTAMA: SPLIT-SCREEN ASSESSMENT WORKBENCH
// =========================================================
function renderHalamanUploadPdfSoal(preBankId = '') {
    const appEl = document.getElementById('app');
    const core = pdf76Core();
    if (!appEl || !core) return false;

    const sess = core.getSession();
    if (!sess) {
        appEl.innerHTML = `
            <div class="ks-setor-shell">
                <div class="ks-setor-wrap" style="max-width:540px;">
                    <section class="ks-placeholder-card" style="text-align:center; padding:36px 24px;">
                        <div style="font-size:2.4rem; margin-bottom:10px;">📄</div>
                        <h2>Login Guru Diperlukan</h2>
                        <p style="color:#64748b; margin-bottom:16px;">Silakan login sebagai Guru untuk mengakses Upload PDF Soal Otomatis.</p>
                        <button type="button" class="ks-btn-primary" onclick="window.location.hash='#/'">← Ke Halaman Login</button>
                    </section>
                </div>
            </div>
        `;
        return true;
    }

    const { school, allowedClasses, isGuruMapel } = core.getSchoolAndClasses(sess);
    const st = window._pdf76State;

    if (preBankId) {
        const cleanId = decodeURIComponent(preBankId);
        const allMap = pdf76ReadBankAll();
        for (const [cid, arr] of Object.entries(allMap)) {
            const found = Array.isArray(arr) ? arr.find(b => b.id === cleanId) : null;
            if (found) {
                st.selectedClassId = cid;
                st.selectedBankId = cleanId;
                st.draft = pdf76Clone(found);
                break;
            }
        }
    }

    if (!st.selectedClassId || !allowedClasses.some(c => c.id === st.selectedClassId)) {
        st.selectedClassId = allowedClasses[0]?.id || sess.classId || '';
    }

    const activeClass = allowedClasses.find(c => c.id === st.selectedClassId) || { id: st.selectedClassId, namaKelas: 'Kelas' };
    const savedBanks = pdf76GetClassBanks(activeClass.id).sort((a, b) =>
        String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''))
    );

    if (!st.draft || st.draft.classId !== activeClass.id) {
        if (savedBanks.length > 0 && st.selectedBankId) {
            const match = savedBanks.find(b => b.id === st.selectedBankId);
            st.draft = match ? pdf76Clone(match) : pdf76CreateEmptyDraft(activeClass.id, activeClass.namaKelas, sess);
        } else {
            st.draft = pdf76CreateEmptyDraft(activeClass.id, activeClass.namaKelas, sess);
        }
    }

    const draft = st.draft;
    const isReadOnly = core.isReadOnly();
    const mapels = core.getMapelOptions(sess);
    const backRoute = sess.role === 'kepsek' ? '/kepsek/dashboard' : '/guru/dashboard';

    const qs = Array.isArray(draft.questions) ? draft.questions : [];
    const totalSoal = qs.length;
    const totalImg = qs.filter(q => q.imageFileId || q.imageDataUrl).length;
    const totalKeyed = qs.filter(pdf76HasAnswerKey).length;
    const totalBobot = qs.reduce((acc, q) => acc + (Number(q.bobot) || 0), 0);

    const visibleQuestions = qs.filter(q => {
        if (st.filterMode === 'nokey') return !pdf76HasAnswerKey(q);
        if (st.filterMode === 'withimg') return Boolean(q.imageFileId || q.imageDataUrl);
        return true;
    });

    const hasPages = st.renderedPages.length > 0;
    const activePage = hasPages ? st.renderedPages[Math.min(st.currentPageIdx, st.renderedPages.length - 1)] : null;
    const cropTargetQ = st.cropTargetQId ? qs.find(q => q.id === st.cropTargetQId) : null;

    appEl.innerHTML = `
        <div class="ks-setor-shell">
            <header class="ks-setor-topbar no-print">
                <div class="ks-setor-topbar-inner" style="max-width:1420px;">
                    <div class="ks-setor-brand">
                        <span class="ks-brand-badge" style="background:linear-gradient(135deg,#4f46e5,#0ea5e9);">📄</span>
                        <div>
                            <strong>Upload PDF Soal Otomatis (AI Vision)</strong>
                            <span>${pdf76Esc(school.nama)} • ${pdf76Esc(activeClass.namaKelas)} • ${pdf76Esc(sess.nama || 'Guru')}</span>
                        </div>
                    </div>
                    <div style="display:flex; gap:7px; flex-wrap:wrap; align-items:center;">
                        ${isGuruMapel && allowedClasses.length > 1 ? `
                            <select class="form-control" style="width:auto; padding:6px 10px; font-size:0.8rem;"
                                onchange="pdf76SwitchClass(this.value)">
                                ${allowedClasses.map(c => `<option value="${pdf76Esc(c.id)}" ${c.id === activeClass.id ? 'selected' : ''}>${pdf76Esc(c.namaKelas)}</option>`).join('')}
                            </select>
                        ` : ''}
                        <button type="button" class="btn-sm btn-soft-primary" onclick="navigateTo('/guru/analisis-nilai')">
                            📊 Analisis Nilai
                        </button>
                        <button type="button" class="ks-btn-outline" onclick="navigateTo('${backRoute}')">
                            ← Dashboard Guru
                        </button>
                    </div>
                </div>
            </header>

            <main class="ks-setor-wrap" style="max-width:1420px;">
                ${isReadOnly ? `
                    <div class="ks-att-cross-alert no-print" style="margin-bottom:14px;">
                        🔒 Mode Pemantauan Kepala Sekolah (Hanya Lihat): Upload & pengeditan bank soal dinonaktifkan.
                    </div>
                ` : ''}

                <!-- BARIS 1: IDENTITAS NASKAH, BANK TERSIMPAN & DROPZONE PDF -->
                <section class="ks-pf-card no-print" style="margin-bottom:14px; padding:15px 18px;">
                    <div class="ks-pf-card-head" style="margin-bottom:12px; padding-bottom:10px;">
                        <div>
                            <div class="ks-pf-title-row">
                                <h3>✨ Pembuat Soal Asesmen dari PDF (Formatif, Sumatif & SAS)</h3>
                                <span class="ks-active-pill">AI Auto-Layout + Auto-Crop Gambar</span>
                            </div>
                            <p>Unggah file PDF soal (1 kolom, 2 kolom, maupun hasil scan) — AI otomatis menyusun soal & memotong gambarnya; Anda tinggal klik kunci jawaban.</p>
                        </div>
                        <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                            ${savedBanks.length > 0 ? `
                                <select class="form-control" style="max-width:240px; padding:6px 10px; font-size:0.8rem;"
                                    onchange="pdf76LoadSavedBank(this.value)">
                                    <option value="">📂 Buka Naskah Tersimpan (${savedBanks.length})...</option>
                                    ${savedBanks.map(b => `<option value="${pdf76Esc(b.id)}" ${b.id === draft.id ? 'selected' : ''}>[${(b.jenis || 'fmt').toUpperCase()}] ${pdf76Esc(b.judul || 'Tanpa Judul')} (${(b.questions || []).length} soal)</option>`).join('')}
                                </select>
                            ` : ''}
                            ${!isReadOnly ? `
                                <button type="button" class="btn-sm btn-soft-neutral" onclick="pdf76BuatNaskahBaru()">
                                    + Naskah Baru
                                </button>
                            ` : ''}
                        </div>
                    </div>

                    <!-- Identitas Asesmen -->
                    <div class="pdf76-meta-grid">
                        <div class="form-group" style="margin:0;">
                            <label>Kategori Asesmen</label>
                            <select class="form-control" ${isReadOnly ? 'disabled' : ''} onchange="pdf76UpdateMeta('jenis', this.value)">
                                <option value="formatif" ${draft.jenis === 'formatif' ? 'selected' : ''}>📝 Formatif</option>
                                <option value="sumatif" ${draft.jenis === 'sumatif' ? 'selected' : ''}>📘 Sumatif Lingkup Materi</option>
                                <option value="sas" ${draft.jenis === 'sas' ? 'selected' : ''}>🎓 SAS (Sumatif Akhir)</option>
                            </select>
                        </div>
                        <div class="form-group" style="margin:0;">
                            <label>Mata Pelajaran</label>
                            <select class="form-control" ${isReadOnly ? 'disabled' : ''} onchange="pdf76UpdateMeta('mapel', this.value)">
                                ${mapels.map(m => `<option value="${pdf76Esc(m)}" ${draft.mapel === m ? 'selected' : ''}>${pdf76Esc(m)}</option>`).join('')}
                            </select>
                        </div>
                        <div class="form-group" style="margin:0;">
                            <label>Judul Naskah Soal *</label>
                            <input type="text" class="form-control" placeholder="Contoh: Sumatif Bab 3 Gaya & Gerak"
                                value="${pdf76Esc(draft.judul)}" ${isReadOnly ? 'disabled' : ''}
                                oninput="pdf76UpdateMeta('judul', this.value)">
                        </div>
                        <div class="form-group" style="margin:0;">
                            <label>Semester</label>
                            <select class="form-control" ${isReadOnly ? 'disabled' : ''} onchange="pdf76UpdateMeta('semester', this.value)">
                                <option value="1" ${draft.semester === '1' ? 'selected' : ''}>Semester 1</option>
                                <option value="2" ${draft.semester === '2' ? 'selected' : ''}>Semester 2</option>
                            </select>
                        </div>
                        <div class="form-group" style="margin:0;">
                            <label>KKTP</label>
                            <input type="number" class="form-control" min="40" max="95" value="${draft.kktpAmbang || 75}"
                                ${isReadOnly ? 'disabled' : ''} oninput="pdf76UpdateMeta('kktpAmbang', Number(this.value) || 75)">
                        </div>
                    </div>

                    <!-- Dropzone Upload PDF + Progres AI -->
                    ${!isReadOnly ? `
                        <div class="pdf76-upload-bar ${st.isProcessing ? 'is-busy' : ''}">
                            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; flex:1;">
                                <span style="font-size:1.5rem;">📥</span>
                                <div>
                                    <strong>${draft.sourceFileName ? `File aktif: ${pdf76Esc(draft.sourceFileName)}` : 'Unggah File PDF Naskah Soal (atau Foto Kertas Soal JPG/PNG)'}</strong>
                                    <div class="siswa-cell-sub">Maks. 15 halaman per unggah • Gambar otomatis dipotong & disimpan ke Supabase Storage</div>
                                </div>
                            </div>
                            <label class="ks-btn-primary pdf76-file-btn ${st.isProcessing ? 'is-disabled' : ''}">
                                ${st.isProcessing ? '⏳ Sedang Memindai AI...' : '📄 Pilih File PDF & Susun Otomatis'}
                                <input type="file" accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                                    style="display:none;" ${st.isProcessing ? 'disabled' : ''}
                                    onchange="pdf76HandleFileSelected(this)">
                            </label>
                        </div>
                    ` : ''}

                    ${st.isProcessing ? `
                        <div class="pdf76-prog-wrap">
                            <div style="display:flex; justify-content:space-between; font-size:0.79rem; font-weight:700; color:#1d4ed8; margin-bottom:5px;">
                                <span id="pdf76-prog-txt">${pdf76Esc(st.progressText)}</span>
                                <span>${st.progressPct}%</span>
                            </div>
                            <div class="ks-att-pct-track" style="height:9px;">
                                <div id="pdf76-prog-bar" class="ks-att-pct-fill" style="width:${st.progressPct}%; background:linear-gradient(90deg,#2563eb,#0ea5e9);"></div>
                            </div>
                        </div>
                    ` : ''}
                </section>

                <!-- BARIS 2: PITA KESIAPAN & AKSI SIMPAN / SINKRON / CETAK -->
                <section class="pdf76-ready-bar no-print">
                    <div class="pdf76-ready-stats">
                        <span class="ks-group-chip">📝 <strong>${totalSoal}</strong> Soal</span>
                        <span class="ks-group-chip">🖼️ <strong>${totalImg}</strong> Gambar</span>
                        <span class="ks-group-chip">⚖️ Max Skor: <strong>${totalBobot}</strong></span>
                        <span class="${totalSoal > 0 && totalKeyed === totalSoal ? 'ks-active-pill' : 'ks-dev-pill'}">
                            🔑 Kunci Jawaban: <strong>${totalKeyed}/${totalSoal}</strong>
                        </span>
                    </div>

                    <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
                        <div class="ks-pd42-subpills" style="margin:0;">
                            <button type="button" class="ks-pd42-pill ${st.filterMode === 'all' ? 'active' : ''}" onclick="pdf76SetFilter('all')">Semua</button>
                            <button type="button" class="ks-pd42-pill ${st.filterMode === 'nokey' ? 'active' : ''}" onclick="pdf76SetFilter('nokey')">Belum Ada Kunci (${totalSoal - totalKeyed})</button>
                            <button type="button" class="ks-pd42-pill ${st.filterMode === 'withimg' ? 'active' : ''}" onclick="pdf76SetFilter('withimg')">Bergambar (${totalImg})</button>
                        </div>
                        ${totalSoal > 0 ? `
                            <button type="button" class="ks-btn-outline" style="padding:6px 11px; font-size:0.78rem;" onclick="pdf76PrintNaskah(false)">
                                🖨️ Cetak Soal
                            </button>
                            <button type="button" class="btn-sm btn-soft-neutral" style="padding:6px 10px; font-size:0.78rem;" onclick="pdf76PrintNaskah(true)">
                                🔑 Cetak Kunci
                            </button>
                        ` : ''}
                        ${!isReadOnly ? `
                            <button type="button" class="ks-btn-primary" style="padding:7px 14px; font-size:0.8rem;"
                                ${totalSoal === 0 ? 'disabled' : ''} onclick="pdf76SimpanDanSinkron()">
                                💾 Simpan & Sinkron ke Analisis Nilai
                            </button>
                        ` : ''}
                    </div>
                </section>

                <!-- BARIS 3: SPLIT-SCREEN WORKBENCH (KIRI: PDF ASLI + CROPPER, KANAN: KARTU SOAL) -->
                <div class="pdf76-workbench ${hasPages ? 'has-pdf' : 'no-pdf'} no-print">
                    ${hasPages ? `
                        <!-- PANEL KIRI: PRATINJAU PDF & ALAT RE-CROP -->
                        <aside class="pdf76-left-pane">
                            <div class="pdf76-pane-head">
                                <strong>📄 Halaman PDF Asli (${st.currentPageIdx + 1} / ${st.renderedPages.length})</strong>
                                <div style="display:flex; gap:4px;">
                                    <button type="button" class="btn-sm btn-soft-neutral" ${st.currentPageIdx <= 0 ? 'disabled' : ''}
                                        onclick="pdf76SwitchPage(${st.currentPageIdx - 1})">◀</button>
                                    <button type="button" class="btn-sm btn-soft-neutral" ${st.currentPageIdx >= st.renderedPages.length - 1 ? 'disabled' : ''}
                                        onclick="pdf76SwitchPage(${st.currentPageIdx + 1})">▶</button>
                                </div>
                            </div>

                            ${cropTargetQ ? `
                                <div class="pdf76-crop-banner">
                                    <span>✂️ <strong>Mode Potong Soal #${cropTargetQ.nomor}:</strong> Seret kotak di atas gambar PDF di bawah ini.</span>
                                    <button type="button" class="btn-sm btn-soft-neutral" onclick="pdf76CancelCropMode()">Batal</button>
                                </div>
                            ` : `
                                <div class="siswa-cell-sub" style="padding:6px 10px; background:#f8fafc; border-bottom:1px solid #e2e8f0;">
                                    Klik <strong>✂️ Potong dari PDF</strong> pada soal di sebelah kanan jika ingin mengambil atau merapikan potongan gambar.
                                </div>
                            `}

                            <div class="pdf76-canvas-stage">
                                <div id="pdf76-crop-container" class="pdf76-crop-container ${cropTargetQ ? 'is-cropping' : ''}">
                                    <img id="pdf76-page-img" src="${activePage.fullDataUrl}" alt="Halaman ${activePage.pageNum}" draggable="false">
                                    <!-- Overlay kotak gambar otomatis yang terdeteksi di halaman ini -->
                                    ${!cropTargetQ ? qs.filter(q => q.sourcePage === activePage.pageNum && Array.isArray(q.imageBox)).map(q => {
                                        const [y1, x1, y2, x2] = q.imageBox;
                                        return `
                                            <div class="pdf76-detected-box"
                                                style="top:${y1 / 10}%; left:${x1 / 10}%; height:${(y2 - y1) / 10}%; width:${(x2 - x1) / 10}%;"
                                                title="Klik untuk potong ulang gambar Soal #${q.nomor}"
                                                onclick="pdf76StartCropMode('${pdf76Esc(q.id)}', ${activePage.pageNum})">
                                                <span>Soal #${q.nomor}</span>
                                            </div>
                                        `;
                                    }).join('') : ''}
                                    <div id="pdf76-drag-rect" class="pdf76-drag-rect" style="display:none;"></div>
                                </div>
                            </div>
                        </aside>
                    ` : ''}

                    <!-- PANEL KANAN: KARTU SOAL TERSTRUKTUR & KUNCI JAWABAN 1-KLIK -->
                    <section class="pdf76-right-pane">
                        ${visibleQuestions.length === 0 ? `
                            <div class="ks-pf-card" style="text-align:center; padding:42px 24px;">
                                <div style="font-size:2.4rem; margin-bottom:8px;">🤖📄</div>
                                <h3 style="margin:0 0 6px;">${totalSoal === 0 ? 'Belum Ada Soal di Meja Kerja' : 'Tidak Ada Soal pada Filter Ini'}</h3>
                                <p style="color:#64748b; max-width:520px; margin:0 auto 16px;">
                                    ${totalSoal === 0
                                        ? 'Klik tombol <strong>📄 Pilih File PDF & Susun Otomatis</strong> di atas untuk memindai naskah soal Anda dengan AI, atau tambahkan butir soal secara manual.'
                                        : 'Ubah filter ke "Semua" untuk menampilkan seluruh daftar soal.'}
                                </p>
                                ${!isReadOnly ? `
                                    <button type="button" class="btn-sm btn-soft-primary" onclick="pdf76AddManualQuestion()">
                                        + Tambah Soal Manual
                                    </button>
                                ` : ''}
                            </div>
                        ` : `
                            <div class="pdf76-q-list">
                                ${visibleQuestions.map((q) => pdf76BuildQuestionCardHTML(q, isReadOnly, hasPages)).join('')}
                            </div>
                            ${!isReadOnly ? `
                                <div style="margin-top:12px; display:flex; justify-content:space-between; gap:8px; flex-wrap:wrap;">
                                    <button type="button" class="btn-sm btn-soft-primary" onclick="pdf76AddManualQuestion()">
                                        + Tambah Butir Soal Manual
                                    </button>
                                    <button type="button" class="ks-btn-primary" onclick="pdf76SimpanDanSinkron()">
                                        💾 Simpan & Sinkron ke Analisis Nilai (${totalKeyed}/${totalSoal} Kunci)
                                    </button>
                                </div>
                            ` : ''}
                        `}
                    </section>
                </div>
            </main>
        </div>
    `;

    // Pasang listener drag-to-crop & muat gambar dari EduFileVault
    if (cropTargetQ && hasPages) {
        pdf76BindCropPointerEvents();
    }
    pdf76HydrateVisibleImages();
    return true;
}

function pdf76BuildQuestionCardHTML(q, isReadOnly, hasPages) {
    const core = pdf76Core();
    const keyed = pdf76HasAnswerKey(q);
    const hasImg = Boolean(q.imageFileId || q.imageDataUrl);
    const isCropActive = window._pdf76State.cropTargetQId === q.id;
    const isPgLike = q.tipe === 'PG' || q.tipe === 'PGK';

    return `
        <article class="pdf76-q-card ${keyed ? 'is-keyed' : 'is-nokey'} ${isCropActive ? 'is-crop-focus' : ''}" id="pdf76-card-${pdf76Esc(q.id)}">
            <div class="pdf76-q-head">
                <div style="display:flex; align-items:center; gap:7px; flex-wrap:wrap;">
                    <span class="pdf76-q-num">No. ${q.nomor}</span>
                    <select class="form-control pdf76-mini-sel" ${isReadOnly ? 'disabled' : ''}
                        onchange="pdf76UpdateQuestionField('${pdf76Esc(q.id)}', 'tipe', this.value, true)">
                        ${(core?.TIPE_SOAL || [
                            { code: 'PG', short: 'PG' }, { code: 'PGK', short: 'PGK' },
                            { code: 'BS', short: 'B/S' }, { code: 'JD', short: 'JDH' },
                            { code: 'IS', short: 'IS' }, { code: 'UR', short: 'UR' }
                        ]).map(t => `<option value="${t.code}" ${q.tipe === t.code ? 'selected' : ''}>${t.short} (${t.label || t.code})</option>`).join('')}
                    </select>
                    <label class="pdf76-bobot-inline">
                        <span>Bobot</span>
                        <input type="number" step="0.5" min="0.5" max="100" value="${q.bobot || 1}"
                            ${isReadOnly ? 'disabled' : ''}
                            oninput="pdf76UpdateQuestionField('${pdf76Esc(q.id)}', 'bobot', Number(this.value) || 1, false)">
                    </label>
                    ${q.sourcePage ? `<span class="siswa-cell-sub">Hal ${q.sourcePage}</span>` : ''}
                </div>

                <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap;">
                    <span class="${keyed ? 'ks-active-pill' : 'ks-dev-pill'}" style="font-size:0.68rem;">
                        ${keyed ? '🔑 Kunci Siap' : '⚠️ Pilih Kunci'}
                    </span>
                    ${!isReadOnly ? `
                        ${hasPages ? `
                            <button type="button" class="btn-sm btn-soft-primary" title="Potong atau perbaiki gambar dari halaman PDF di kiri"
                                onclick="pdf76StartCropMode('${pdf76Esc(q.id)}', ${q.sourcePage || 1})">
                                ✂️ ${hasImg ? 'Potong Ulang' : 'Ambil Gambar PDF'}
                            </button>
                        ` : ''}
                        <label class="btn-sm btn-soft-neutral" style="cursor:pointer; margin:0;" title="Unggah gambar manual dari perangkat">
                            🖼️ Foto
                            <input type="file" accept="image/*" style="display:none;"
                                onchange="pdf76UploadManualImage('${pdf76Esc(q.id)}', this)">
                        </label>
                        <button type="button" class="ks-icon-btn ks-icon-del" title="Hapus soal ini"
                            onclick="pdf76DeleteQuestion('${pdf76Esc(q.id)}')">🗑️</button>
                    ` : ''}
                </div>
            </div>

            <!-- Stimulus / Teks Bacaan (jika ada) -->
            ${q.stimulus ? `
                <div class="pdf76-stimulus-box">
                    <small>Teks Bacaan / Stimulus:</small>
                    <textarea class="form-control" rows="2" ${isReadOnly ? 'disabled' : ''}
                        oninput="pdf76UpdateQuestionField('${pdf76Esc(q.id)}', 'stimulus', this.value, false)">${pdf76Esc(q.stimulus)}</textarea>
                </div>
            ` : ''}

            <!-- Slot Gambar Terpotong Otomatis / Manual -->
            ${hasImg ? `
                <div class="pdf76-img-slot">
                    <img id="pdf76-qimg-${pdf76Esc(q.id)}" src="" alt="Gambar Soal #${q.nomor}">
                    ${!isReadOnly ? `
                        <div class="pdf76-img-actions">
                            <button type="button" class="btn-sm btn-soft-neutral"
                                onclick="pdf76UpdateQuestionField('${pdf76Esc(q.id)}', 'imagePos', '${q.imagePos === 'bawah' ? 'atas' : 'bawah'}', true)">
                                ↕️ Posisi: ${q.imagePos === 'bawah' ? 'Di Bawah Teks' : 'Di Atas Teks'}
                            </button>
                            <button type="button" class="btn-sm btn-soft-neutral" style="color:#b91c1c;"
                                onclick="pdf76RemoveQuestionImage('${pdf76Esc(q.id)}')">✕ Hapus Gambar</button>
                        </div>
                    ` : ''}
                </div>
            ` : ''}

            <!-- Teks Pertanyaan -->
            <div class="form-group" style="margin:8px 0;">
                <textarea class="form-control pdf76-q-textarea" rows="2" placeholder="Tulis atau edit teks pertanyaan..."
                    ${isReadOnly ? 'disabled' : ''}
                    oninput="pdf76UpdateQuestionField('${pdf76Esc(q.id)}', 'pertanyaan', this.value, false)">${pdf76Esc(q.pertanyaan)}</textarea>
            </div>

            <!-- Area Opsi & Pemilihan Kunci Jawaban 1-Klik -->
            ${isPgLike ? `
                <div class="pdf76-opsi-list">
                    ${(q.opsi || []).map((optText, oIdx) => {
                        const letter = PDF76_LETTERS[oIdx] || String(oIdx + 1);
                        const isSelected = q.tipe === 'PGK'
                            ? (Array.isArray(q.kunciMulti) && q.kunciMulti.includes(letter))
                            : (String(q.kunci || '').toUpperCase() === letter);
                        return `
                            <div class="pdf76-opsi-row ${isSelected ? 'is-correct' : ''}">
                                <button type="button" class="pdf76-key-circle ${isSelected ? 'is-selected' : ''}"
                                    title="Klik untuk jadikan ${letter} sebagai kunci jawaban"
                                    ${isReadOnly ? 'disabled' : ''}
                                    onclick="pdf76ToggleKey('${pdf76Esc(q.id)}', '${letter}')">
                                    ${letter}
                                </button>
                                <input type="text" class="form-control pdf76-opsi-inp"
                                    value="${pdf76Esc(optText)}" placeholder="Isi pilihan ${letter}..."
                                    ${isReadOnly ? 'disabled' : ''}
                                    oninput="pdf76UpdateOptionText('${pdf76Esc(q.id)}', ${oIdx}, this.value)">
                                ${!isReadOnly && (q.opsi || []).length > 2 ? `
                                    <button type="button" class="pdf76-opt-del" title="Hapus opsi"
                                        onclick="pdf76RemoveOption('${pdf76Esc(q.id)}', ${oIdx})">✕</button>
                                ` : ''}
                            </div>
                        `;
                    }).join('')}
                    ${!isReadOnly && (q.opsi || []).length < 5 ? `
                        <button type="button" class="btn-sm btn-soft-neutral" style="align-self:flex-start; font-size:0.72rem;"
                            onclick="pdf76AddOption('${pdf76Esc(q.id)}')">+ Tambah Opsi</button>
                    ` : ''}
                </div>
            ` : (q.tipe === 'BS' ? `
                <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                    <span class="siswa-cell-sub"><strong>Kunci Jawaban:</strong></span>
                    <button type="button" class="pdf76-bs-btn ${q.kunci === 'Benar' ? 'is-selected' : ''}" ${isReadOnly ? 'disabled' : ''}
                        onclick="pdf76ToggleKey('${pdf76Esc(q.id)}', 'Benar')">✓ Benar</button>
                    <button type="button" class="pdf76-bs-btn ${q.kunci === 'Salah' ? 'is-selected' : ''}" ${isReadOnly ? 'disabled' : ''}
                        onclick="pdf76ToggleKey('${pdf76Esc(q.id)}', 'Salah')">✕ Salah</button>
                </div>
            ` : `
                <div class="form-group" style="margin:4px 0 0;">
                    <label style="font-size:0.75rem; color:#047857;">🔑 Kunci Jawaban / Pedoman Penskoran (${q.tipe}):</label>
                    <input type="text" class="form-control" placeholder="Ketik jawaban singkat atau poin kunci penilaian uraian..."
                        value="${pdf76Esc(q.kunci || '')}" ${isReadOnly ? 'disabled' : ''}
                        oninput="pdf76UpdateQuestionField('${pdf76Esc(q.id)}', 'kunci', this.value, false)">
                </div>
            `)}
        </article>
    `;
}

// =========================================================
// 5. ALAT MANUAL RE-CROP (MOUSE & TOUCH) DI PANEL KIRI
// =========================================================
function pdf76StartCropMode(qId, sourcePageNum = 1) {
    const st = window._pdf76State;
    if (st.renderedPages.length === 0) return;
    st.cropTargetQId = qId;
    const pIdx = st.renderedPages.findIndex(p => p.pageNum === Number(sourcePageNum));
    if (pIdx !== -1) st.currentPageIdx = pIdx;
    renderHalamanUploadPdfSoal();
    document.getElementById('pdf76-crop-container')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

function pdf76CancelCropMode() {
    window._pdf76State.cropTargetQId = '';
    window._pdf76State.cropDrag = null;
    renderHalamanUploadPdfSoal();
}

function pdf76BindCropPointerEvents() {
    const container = document.getElementById('pdf76-crop-container');
    const rectEl = document.getElementById('pdf76-drag-rect');
    if (!container || !rectEl) return;

    const getRelPos = (ev) => {
        const box = container.getBoundingClientRect();
        const pt = ev.touches ? ev.touches[0] : (ev.changedTouches ? ev.changedTouches[0] : ev);
        const x = Math.max(0, Math.min(box.width, pt.clientX - box.left));
        const y = Math.max(0, Math.min(box.height, pt.clientY - box.top));
        return { x, y, w: box.width, h: box.height };
    };

    const onStart = (ev) => {
        if (!window._pdf76State.cropTargetQId) return;
        ev.preventDefault();
        const pos = getRelPos(ev);
        window._pdf76State.cropDrag = { x0: pos.x, y0: pos.y, x1: pos.x, y1: pos.y, w: pos.w, h: pos.h };
        rectEl.style.display = 'block';
        rectEl.style.left = `${pos.x}px`;
        rectEl.style.top = `${pos.y}px`;
        rectEl.style.width = '0px';
        rectEl.style.height = '0px';
    };

    const onMove = (ev) => {
        const d = window._pdf76State.cropDrag;
        if (!d) return;
        ev.preventDefault();
        const pos = getRelPos(ev);
        d.x1 = pos.x;
        d.y1 = pos.y;
        const left = Math.min(d.x0, d.x1);
        const top = Math.min(d.y0, d.y1);
        const width = Math.abs(d.x1 - d.x0);
        const height = Math.abs(d.y1 - d.y0);
        rectEl.style.left = `${left}px`;
        rectEl.style.top = `${top}px`;
        rectEl.style.width = `${width}px`;
        rectEl.style.height = `${height}px`;
    };

    const onEnd = async () => {
        const d = window._pdf76State.cropDrag;
        window._pdf76State.cropDrag = null;
        if (!d) return;
        rectEl.style.display = 'none';

        const left = Math.min(d.x0, d.x1);
        const top = Math.min(d.y0, d.y1);
        const width = Math.abs(d.x1 - d.x0);
        const height = Math.abs(d.y1 - d.y0);

        if (width < 14 || height < 14 || !d.w || !d.h) return;

        const ymin = Math.round((top / d.h) * 1000);
        const xmin = Math.round((left / d.w) * 1000);
        const ymax = Math.round(((top + height) / d.h) * 1000);
        const xmax = Math.round(((left + width) / d.w) * 1000);

        const st = window._pdf76State;
        const q = st.draft?.questions?.find(x => x.id === st.cropTargetQId);
        const pg = st.renderedPages[st.currentPageIdx];
        if (!q || !pg) return;

        try {
            const stored = await pdf76CropBoxFromPage(pg, [ymin, xmin, ymax, xmax], `recrop_hal${pg.pageNum}_soal${q.nomor}`);
            if (stored) {
                q.imageFileId = stored.fileId;
                q.imageDataUrl = stored.inlineDataUrl;
                q.imageBox = [ymin, xmin, ymax, xmax];
                q.sourcePage = pg.pageNum;
                st.cropTargetQId = '';
                if (typeof showToast === 'function') showToast(`✂️ Gambar Soal #${q.nomor} berhasil dipotong & dipasang!`, 'success');
                renderHalamanUploadPdfSoal();
            }
        } catch (err) {
            if (typeof showToast === 'function') showToast('Gagal memotong gambar.', 'error');
        }
    };

    container.addEventListener('mousedown', onStart);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onEnd);
    container.addEventListener('touchstart', onStart, { passive: false });
    window.addEventListener('touchmove', onMove, { passive: false });
    window.addEventListener('touchend', onEnd);
}

// =========================================================
// 6. AKSI EDITOR SOAL, KUNCI 1-KLIK & SINKRON EKOSISTEM
// =========================================================
function pdf76UpdateMeta(field, val) {
    if (!window._pdf76State.draft) return;
    window._pdf76State.draft[field] = val;
}

function pdf76UpdateQuestionField(qId, field, val, shouldRerender = false) {
    const q = window._pdf76State.draft?.questions?.find(x => x.id === qId);
    if (!q) return;
    q[field] = val;
    if (field === 'tipe') {
        q.bobot = PDF76_DEFAULT_BOBOT[val] || 1;
        if ((val === 'PG' || val === 'PGK') && (!Array.isArray(q.opsi) || q.opsi.length < 2)) {
            q.opsi = ['', '', '', ''];
        }
    }
    if (shouldRerender) renderHalamanUploadPdfSoal();
}

function pdf76ToggleKey(qId, val) {
    const q = window._pdf76State.draft?.questions?.find(x => x.id === qId);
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
    renderHalamanUploadPdfSoal();
}

function pdf76UpdateOptionText(qId, oIdx, text) {
    const q = window._pdf76State.draft?.questions?.find(x => x.id === qId);
    if (!q || !Array.isArray(q.opsi)) return;
    q.opsi[oIdx] = text;
}

function pdf76AddOption(qId) {
    const q = window._pdf76State.draft?.questions?.find(x => x.id === qId);
    if (!q) return;
    if (!Array.isArray(q.opsi)) q.opsi = [];
    if (q.opsi.length < 5) q.opsi.push('');
    renderHalamanUploadPdfSoal();
}

function pdf76RemoveOption(qId, oIdx) {
    const q = window._pdf76State.draft?.questions?.find(x => x.id === qId);
    if (!q || !Array.isArray(q.opsi) || q.opsi.length <= 2) return;
    q.opsi.splice(oIdx, 1);
    renderHalamanUploadPdfSoal();
}

async function pdf76UploadManualImage(qId, inputEl) {
    const file = inputEl?.files?.[0];
    if (!file) return;
    const q = window._pdf76State.draft?.questions?.find(x => x.id === qId);
    if (!q) return;

    const stored = await pdf76StoreBlobToVault(file, `manual_soal${q.nomor}_${file.name}`);
    q.imageFileId = stored.fileId;
    q.imageDataUrl = stored.inlineDataUrl;
    q.imageBox = null;
    if (typeof showToast === 'function') showToast(`🖼️ Gambar terpasang pada Soal #${q.nomor}.`, 'success');
    renderHalamanUploadPdfSoal();
}

function pdf76RemoveQuestionImage(qId) {
    const q = window._pdf76State.draft?.questions?.find(x => x.id === qId);
    if (!q) return;
    q.imageFileId = '';
    q.imageDataUrl = '';
    q.imageBox = null;
    renderHalamanUploadPdfSoal();
}

function pdf76AddManualQuestion() {
    const draft = window._pdf76State.draft;
    if (!draft) return;
    draft.questions.push({
        id: 'pq_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        nomor: draft.questions.length + 1,
        tipe: 'PG',
        bobot: 1,
        stimulus: '',
        pertanyaan: '',
        opsi: ['', '', '', ''],
        kunci: '',
        kunciMulti: [],
        imageFileId: '',
        imageDataUrl: '',
        imageBox: null,
        imagePos: 'atas',
        sourcePage: window._pdf76State.renderedPages[window._pdf76State.currentPageIdx]?.pageNum || 0
    });
    renderHalamanUploadPdfSoal();
}

function pdf76DeleteQuestion(qId) {
    const draft = window._pdf76State.draft;
    if (!draft) return;
    if (!confirm('Hapus butir soal ini?')) return;
    draft.questions = draft.questions.filter(q => q.id !== qId);
    draft.questions.forEach((q, idx) => { q.nomor = idx + 1; });
    if (window._pdf76State.cropTargetQId === qId) window._pdf76State.cropTargetQId = '';
    renderHalamanUploadPdfSoal();
}

function pdf76SwitchClass(classId) {
    window._pdf76State.selectedClassId = classId;
    window._pdf76State.selectedBankId = '';
    window._pdf76State.draft = null;
    window._pdf76State.renderedPages = [];
    window._pdf76State.cropTargetQId = '';
    renderHalamanUploadPdfSoal();
}

function pdf76SwitchPage(idx) {
    const max = window._pdf76State.renderedPages.length - 1;
    window._pdf76State.currentPageIdx = Math.max(0, Math.min(max, idx));
    renderHalamanUploadPdfSoal();
}

function pdf76SetFilter(mode) {
    window._pdf76State.filterMode = mode;
    renderHalamanUploadPdfSoal();
}

function pdf76LoadSavedBank(bankId) {
    if (!bankId) return;
    const banks = pdf76GetClassBanks(window._pdf76State.selectedClassId);
    const found = banks.find(b => b.id === bankId);
    if (!found) return;
    window._pdf76State.selectedBankId = bankId;
    window._pdf76State.draft = pdf76Clone(found);
    window._pdf76State.cropTargetQId = '';
    renderHalamanUploadPdfSoal();
}

function pdf76BuatNaskahBaru() {
    const core = pdf76Core();
    const sess = core?.getSession();
    const { allowedClasses } = core.getSchoolAndClasses(sess);
    const cls = allowedClasses.find(c => c.id === window._pdf76State.selectedClassId) || { id: window._pdf76State.selectedClassId, namaKelas: 'Kelas' };
    window._pdf76State.selectedBankId = '';
    window._pdf76State.draft = pdf76CreateEmptyDraft(cls.id, cls.namaKelas, sess);
    window._pdf76State.renderedPages = [];
    window._pdf76State.cropTargetQId = '';
    renderHalamanUploadPdfSoal();
}

// SIMPAN BANK SOAL & SINKRON OTOMATIS KE ANALISIS NILAI (TAHAP 73) + KISI-KISI (TAHAP 74)
function pdf76SimpanDanSinkron() {
    const core = pdf76Core();
    const st = window._pdf76State;
    const draft = st.draft;
    if (!core || !draft) return;

    if (!String(draft.judul || '').trim()) {
        if (typeof showToast === 'function') showToast('Isi Judul Naskah Soal terlebih dahulu.', 'warning');
        return;
    }
    if (!Array.isArray(draft.questions) || draft.questions.length === 0) {
        if (typeof showToast === 'function') showToast('Belum ada butir soal untuk disimpan.', 'warning');
        return;
    }

    const sess = core.getSession();
    const { school } = core.getSchoolAndClasses(sess);
    const nowIso = new Date().toISOString();

    // 1. Sinkronkan ke Paket Analisis Nilai (Tahap 73) agar bobot & struktur soal langsung siap koreksi
    const pakets = core.getClassPackages(draft.classId);
    const linkedIdx = draft.linkedPaketId ? pakets.findIndex(p => p.id === draft.linkedPaketId) : -1;
    const existingPaket = linkedIdx !== -1 ? pakets[linkedIdx] : null;
    const paketId = existingPaket?.id || ('asmpkt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5));

    const blocks = [];
    const mappedQuestions = draft.questions.map((q, idx) => {
        const no = idx + 1;
        const bobot = Number(q.bobot) || PDF76_DEFAULT_BOBOT[q.tipe] || 1;
        const last = blocks[blocks.length - 1];
        if (last && last.tipe === q.tipe && Number(last.bobot) === bobot) last.jumlah += 1;
        else blocks.push({ tipe: q.tipe, jumlah: 1, bobot });

        const prevQ = (existingPaket?.questions || []).find(pq => Number(pq.no) === no);
        return {
            id: prevQ?.id || `q_${no}_${String(q.tipe || 'pg').toLowerCase()}`,
            no,
            tipe: q.tipe || 'PG',
            bobot,
            customBobot: true,
            tp: prevQ?.tp || '',
            level: prevQ?.level || (q.tipe === 'UR' ? 'L3' : (q.tipe === 'IS' || q.tipe === 'PGK' ? 'L2' : 'L1')),
            kognitif: prevQ?.kognitif || (q.tipe === 'UR' ? 'C4' : (q.tipe === 'IS' ? 'C3' : 'C2')),
            solo: prevQ?.solo || (q.tipe === 'UR' ? 'Relasional' : 'Multistruktural')
        };
    });

    const paketPayload = {
        id:            paketId,
        schoolId:      school.id,
        classId:       draft.classId,
        className:     draft.className,
        guruId:        sess?.userId || '',
        guruNama:      sess?.nama || 'Guru',
        jenis:         draft.jenis || 'formatif',
        mapel:         draft.mapel,
        judul:         draft.judul.trim(),
        semester:      draft.semester || '1',
        tanggal:       draft.tanggal || core.todayStr(),
        kktpAmbang:    Number(draft.kktpAmbang) || 75,
        tpText:        existingPaket?.tpText || '',
        blocks,
        questions:     mappedQuestions,
        scores:        existingPaket?.scores || {},
        kktpConfig:    existingPaket?.kktpConfig || null,
        kisiKisi:      existingPaket?.kisiKisi || [],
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

    // 2. Simpan Bank Soal PDF ke Cloud Store
    draft.linkedPaketId = paketId;
    draft.updatedAt = nowIso;

    const banks = pdf76GetClassBanks(draft.classId);
    const bIdx = banks.findIndex(b => b.id === draft.id);
    const cleanSave = pdf76Clone(draft);
    if (bIdx !== -1) banks[bIdx] = cleanSave;
    else banks.unshift(cleanSave);
    pdf76SaveClassBanks(draft.classId, banks);
    st.selectedBankId = draft.id;

    if (typeof showToast === 'function') {
        const keyed = draft.questions.filter(pdf76HasAnswerKey).length;
        showToast(
            `✅ Naskah "${draft.judul}" (${draft.questions.length} soal, ${keyed} kunci) tersimpan di Cloud & tersinkron ke Analisis Nilai!`,
            'success'
        );
    }
    renderHalamanUploadPdfSoal();
}

// =========================================================
// 7. CETAK NASKAH SOAL & KUNCI JAWABAN (PUTIH BERSIH HEMAT TINTA)
// =========================================================
async function pdf76PrintNaskah(keyOnly = false) {
    const core = pdf76Core();
    const draft = window._pdf76State.draft;
    if (!core || !draft || !draft.questions.length) return;

    const sess = core.getSession();
    const { school } = core.getSchoolAndClasses(sess);
    const jm = core.JENIS_ASESMEN[draft.jenis] || core.JENIS_ASESMEN.formatif;

    // Pastikan seluruh URL gambar siap sebelum masuk ke lembar cetak
    const imgUrlById = new Map();
    if (!keyOnly) {
        for (const q of draft.questions) {
            if (q.imageFileId || q.imageDataUrl) {
                const u = await pdf76ResolveQuestionImgUrl(q);
                if (u) imgUrlById.set(q.id, u);
            }
        }
    }

    const html = keyOnly ? `
        <div class="an74-print-doc">
            <h2>KUNCI JAWABAN & PEDOMAN PENSKORAN (${pdf76Esc(jm.label.toUpperCase())})</h2>
            <p class="an74-print-meta">
                <strong>${pdf76Esc(school.nama)}</strong> • ${pdf76Esc(draft.className)} •
                ${pdf76Esc(draft.mapel)} — <strong>${pdf76Esc(draft.judul || 'Naskah Soal')}</strong> •
                Semester ${pdf76Esc(draft.semester || '1')}
            </p>
            <table class="data-table">
                <thead>
                    <tr>
                        <th style="width:45px;" class="col-center">No</th>
                        <th style="width:65px;" class="col-center">Bentuk</th>
                        <th>Kunci Jawaban / Pedoman</th>
                        <th style="width:60px;" class="col-center">Bobot</th>
                    </tr>
                </thead>
                <tbody>
                    ${draft.questions.map(q => `
                        <tr>
                            <td class="col-center"><strong>${q.nomor}</strong></td>
                            <td class="col-center">${pdf76Esc(q.tipe)}</td>
                            <td><strong>${pdf76Esc(q.tipe === 'PGK' ? (q.kunciMulti || []).join(', ') : (q.kunci || '(Belum diisi)'))}</strong></td>
                            <td class="col-center">${q.bobot || 1}</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
    ` : `
        <div class="an74-print-doc">
            <h2>NASKAH SOAL ${pdf76Esc(jm.label.toUpperCase())}</h2>
            <p class="an74-print-meta">
                <strong>${pdf76Esc(school.nama)}</strong> • ${pdf76Esc(draft.className)} •
                Mata Pelajaran: <strong>${pdf76Esc(draft.mapel)}</strong> • Semester ${pdf76Esc(draft.semester || '1')}<br>
                Materi: <strong>${pdf76Esc(draft.judul || '-')}</strong> • Nama Siswa: ___________________________ • Hari/Tgl: ______________
            </p>

            <div class="pdf76-print-q-list">
                ${draft.questions.map(q => {
                    const imgSrc = imgUrlById.get(q.id) || '';
                    const imgTag = imgSrc ? `<div class="pdf76-print-img"><img src="${imgSrc}" alt="Gambar ${q.nomor}"></div>` : '';
                    return `
                        <div class="pdf76-print-q-item">
                            ${q.stimulus ? `<div class="pdf76-print-stim">${pdf76Esc(q.stimulus)}</div>` : ''}
                            ${q.imagePos !== 'bawah' ? imgTag : ''}
                            <div class="pdf76-print-q-text"><strong>${q.nomor}.</strong> ${pdf76Esc(q.pertanyaan)}</div>
                            ${q.imagePos === 'bawah' ? imgTag : ''}
                            ${(q.tipe === 'PG' || q.tipe === 'PGK') && Array.isArray(q.opsi) ? `
                                <div class="pdf76-print-opsi">
                                    ${q.opsi.map((opt, idx) => `<div><strong>${PDF76_LETTERS[idx] || idx + 1}.</strong> ${pdf76Esc(opt)}</div>`).join('')}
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
}

// =========================================================
// 8. TOMBOL PINTAS DI PITA GURU & REGISTRASI ROUTER
// =========================================================
function pdf76InjectShortcutButton() {
    try {
        const strip = document.getElementById('guru-an73-shortcut-strip');
        if (strip && !strip.querySelector('#btn-pdf76-jump')) {
            const rightBox = strip.querySelector('.guru-att-right');
            if (rightBox) {
                const btn = document.createElement('button');
                btn.id = 'btn-pdf76-jump';
                btn.type = 'button';
                btn.className = 'btn-sm btn-soft-primary';
                btn.style.cssText = 'padding:7px 12px; font-size:0.8rem; background:#eef2ff; color:#4338ca; border-color:#c7d2fe;';
                btn.textContent = '📄 Upload PDF Soal (AI)';
                btn.onclick = () => {
                    if (typeof navigateTo === 'function') navigateTo('/guru/upload-pdf-soal');
                    else window.location.hash = '#/guru/upload-pdf-soal';
                };
                rightBox.prepend(btn);
            }
        }
    } catch (e) {}
}

function pdf76HandleRoute(path) {
    if (!path) return false;
    if (path === '/guru/upload-pdf-soal' || path.startsWith('/guru/upload-pdf-soal/')) {
        const rest = path.slice('/guru/upload-pdf-soal'.length).replace(/^\/+/, '');
        return renderHalamanUploadPdfSoal(rest);
    }
    return false;
}
window.pdf76HandleRoute = pdf76HandleRoute;

window.addEventListener('hashchange', (event) => {
    const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
    if (p === '/guru/upload-pdf-soal' || p.startsWith('/guru/upload-pdf-soal/')) {
        event.stopImmediatePropagation();
        pdf76HandleRoute(p);
        return;
    }
    setTimeout(pdf76InjectShortcutButton, 260);
}, true);

window.addEventListener('DOMContentLoaded', () => {
    if (typeof window.handleRouteChange === 'function' && !window.handleRouteChange._isPdf76Wrapped) {
        const origRoute = window.handleRouteChange;
        window.handleRouteChange = function (...args) {
            const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
            if (p === '/guru/upload-pdf-soal' || p.startsWith('/guru/upload-pdf-soal/')) {
                return pdf76HandleRoute(p);
            }
            const res = origRoute.apply(this, args);
            setTimeout(pdf76InjectShortcutButton, 220);
            return res;
        };
        window.handleRouteChange._isPdf76Wrapped = true;
    }

    const appEl = document.getElementById('app');
    if (appEl && typeof MutationObserver !== 'undefined') {
        let t = 0;
        const obs = new MutationObserver(() => {
            if (t) clearTimeout(t);
            t = setTimeout(pdf76InjectShortcutButton, 180);
        });
        obs.observe(appEl, { childList: true, subtree: true });
    }

    setTimeout(() => {
        const p = window.location.hash.replace(/^#/, '').split('?')[0] || '/';
        if (p === '/guru/upload-pdf-soal' || p.startsWith('/guru/upload-pdf-soal/')) {
            pdf76HandleRoute(p);
        } else {
            pdf76InjectShortcutButton();
        }
    }, 380);
});
