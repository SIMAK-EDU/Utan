/* =========================================================
   TAHAP 70: KONFIGURASI SUPABASE CLOUD PORTAL SEKOLAH
   ========================================================= */

window.PORTAL_CLOUD_CONFIG = {
    enabled: true,
    url: 'https://ekjndmaqrymgdbvcjgxp.supabase.co',
    publishableKey: 'sb_publishable_gWc_ue3t5yQU_1NRLVPLsQ_Ints879W',
    tableName: 'portal_kv_store',
    storageBucket: 'portal-files' // Untuk Tahap 71 (EduFileVault)
};

window.getPortalSupabaseClient = function () {
    const cfg = window.PORTAL_CLOUD_CONFIG || {};
    if (!cfg.enabled) return null;

    const url = String(cfg.url || '').trim();
    const key = String(cfg.publishableKey || '').trim();
    const isPlaceholder =
        !url ||
        !key ||
        url.includes('GANTI_DENGAN') ||
        key.includes('GANTI_DENGAN') ||
        !url.startsWith('https://');

    if (isPlaceholder) return null;

    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
        console.warn('[Cloud Config] SDK Supabase JS belum termuat di index.html.');
        return null;
    }

    if (!window._portalSupabaseInstance) {
        window._portalSupabaseInstance = window.supabase.createClient(url, key, {
            auth: {
                persistSession: false,
                autoRefreshToken: false
            }
        });
    }
    return window._portalSupabaseInstance;
};