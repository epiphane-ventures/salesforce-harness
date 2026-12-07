import { LightningElement, api } from 'lwc';
import { bool } from 'harness/util';

// lightning-formatted-phone: US numbers shown as (555) 555-5555.
export default class FormattedPhone extends LightningElement {
    @api value;
    @api disabled;
    get text() {
        const v = String(this.value || '');
        const d = v.replace(/\D/g, '');
        if (d.length === 10) return '(' + d.slice(0, 3) + ') ' + d.slice(3, 6) + '-' + d.slice(6);
        if (d.length === 11 && d[0] === '1') return '(' + d.slice(1, 4) + ') ' + d.slice(4, 7) + '-' + d.slice(7);
        return v;
    }
    get href() {
        return 'tel:' + String(this.value || '').replace(/[^\d+]/g, '');
    }
    get isLink() {
        return !!this.value && !bool(this.disabled);
    }
}
