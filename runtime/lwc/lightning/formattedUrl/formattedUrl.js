import { LightningElement, api } from 'lwc';

// lightning-formatted-url
export default class FormattedUrl extends LightningElement {
    @api value;
    @api label;
    @api target;
    @api tooltip;
    get href() {
        const v = String(this.value || '');
        if (!v) return null;
        if (/^\s*javascript:/i.test(v)) return null;
        return /^([a-z][a-z0-9+.-]*:|\/|#)/i.test(v) ? v : 'http://' + v;
    }
    get text() {
        return this.label || this.value;
    }
}
