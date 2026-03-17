export async function figmaRest(token, path, params) {
    const base = 'https://api.figma.com/v1/';
    const rel = path.startsWith('/') ? path.slice(1) : path;
    let url = base + rel;
    if (params && Object.keys(params).length) {
        const qs = Object.entries(params)
            .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
            .join('&');
        url += (url.includes('?') ? '&' : '?') + qs;
    }
    const res = await fetch(url, { headers: { 'X-Figma-Token': token } });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        const msg = (data && (data.message || data.err)) || `HTTP ${res.status}`;
        const e = new Error(msg);
        e.status = res.status;
        e.data = data;
        throw e;
    }
    return data;
}
