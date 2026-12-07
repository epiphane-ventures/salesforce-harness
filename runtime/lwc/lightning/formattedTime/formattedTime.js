import { LightningElement, api } from 'lwc';

// lightning-formatted-time: value like '14:30:00.000Z'
export default class FormattedTime extends LightningElement {
    @api value;
    get formatted() {
        const m = /^(\d{1,2}):(\d{2})/.exec(String(this.value || ''));
        if (!m) return this.value || '';
        const d = new Date(2000, 0, 1, +m[1], +m[2]);
        return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(d);
    }
}
