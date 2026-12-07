// lightning/platformShowToastEvent stand-in. Toasts are shown by the harness page.
export class ShowToastEvent extends CustomEvent {
    constructor(toast) {
        const t = toast || {};
        super('lightning__showtoast', {
            bubbles: true,
            composed: true,
            cancelable: true,
            detail: { title: t.title, message: t.message, variant: t.variant || 'info', mode: t.mode || 'dismissible', messageData: t.messageData },
        });
    }
}

// One window-level listener turns the event into a harness toast.
if (typeof window !== 'undefined' && !window.__harnessToastListener) {
    window.__harnessToastListener = true;
    window.addEventListener('lightning__showtoast', (e) => {
        const d = Object.assign({}, e.detail || {});
        // Fill {0}, {1} placeholders from messageData, as the platform does.
        if (Array.isArray(d.messageData) && typeof d.message === 'string') {
            d.message = d.message.replace(/\{(\d+)\}/g, (m, i) => {
                const v = d.messageData[+i];
                if (v === undefined) return m;
                return typeof v === 'object' && v ? (v.label || v.url || '') : String(v);
            });
        }
        if (window.Harness && window.Harness.showToast) window.Harness.showToast(d);
        else console.info('[toast]', d.variant, d.title, d.message);
    });
}
