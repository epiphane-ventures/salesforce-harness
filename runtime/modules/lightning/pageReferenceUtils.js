// lightning/pageReferenceUtils stand-in.
export function encodeDefaultFieldValues(values) {
    return Object.keys(values || {})
        .map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(values[k] === null || values[k] === undefined ? '' : values[k]))
        .join(',');
}

export function decodeDefaultFieldValues(str) {
    const out = {};
    String(str || '').split(',').filter(Boolean).forEach((pair) => {
        const i = pair.indexOf('=');
        if (i > 0) out[decodeURIComponent(pair.slice(0, i))] = decodeURIComponent(pair.slice(i + 1));
    });
    return out;
}
