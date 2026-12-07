// lightning/platformResourceLoader stand-in.
const loaded = new Map();

function load(kind, url) {
    const h = typeof window !== 'undefined' && window.Harness;
    if (h && typeof h[kind] === 'function') return Promise.resolve(h[kind](url));
    const key = kind + '|' + url;
    if (!loaded.has(key)) {
        loaded.set(key, new Promise((resolve, reject) => {
            const node = kind === 'loadScript' ? document.createElement('script') : document.createElement('link');
            if (kind === 'loadScript') node.src = url;
            else { node.rel = 'stylesheet'; node.href = url; }
            node.onload = () => resolve();
            node.onerror = () => reject(new Error('Failed to load ' + url));
            document.head.appendChild(node);
        }));
    }
    return loaded.get(key);
}

export function loadScript(component, url) {
    return load('loadScript', url);
}

export function loadStyle(component, url) {
    return load('loadStyle', url);
}
