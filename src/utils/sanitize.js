/**
 * Escapes HTML special characters so dynamic text can be safely interpolated
 * into printable HTML report templates without allowing script injection.
 */
export const escapeHtml = (value) => {
    if (value === null || value === undefined) return '';
    return String(value)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
};

/**
 * Validates that an external link uses http: or https: before rendering or opening.
 */
export const getSafeHttpUrl = (value) => {
    if (!value || typeof value !== 'string') return '';
    try {
        const parsed = new URL(value.trim(), window.location.origin);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            return parsed.href;
        }
    } catch {
        return '';
    }
    return '';
};

/**
 * Validates image sources used in printable reports (allows safe raster/SVG data URIs
 * and http/https URLs only).
 */
export const getSafeImageSrc = (value) => {
    if (!value || typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (/^data:image\/(png|jpeg|jpg|webp|gif|svg\+xml)[;,]/i.test(trimmed)) {
        return escapeHtml(trimmed);
    }
    const safeUrl = getSafeHttpUrl(trimmed);
    return safeUrl ? escapeHtml(safeUrl) : '';
};

/**
 * Allows only simple hex/css color values in dynamic CSS custom properties.
 */
export const getSafeCssColor = (value, fallback = '#2563eb') => {
    if (!value || typeof value !== 'string') return fallback;
    const trimmed = value.trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed)) return trimmed;
    if (/^var\(--[a-zA-Z0-9-]+\)$/.test(trimmed)) return trimmed;
    if (/^rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)$/.test(trimmed)) return trimmed;
    return fallback;
};
