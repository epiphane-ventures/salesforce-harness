import { LightningElement, api } from 'lwc';
import { toDate } from 'harness/util';

const UNITS = [
    ['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60], ['second', 1],
];

// lightning-relative-date-time: "5 minutes ago", "in 2 days".
export default class RelativeDateTime extends LightningElement {
    @api value;
    @api timeZone;
    get text() {
        const d = toDate(this.value);
        if (!d) return '';
        const diff = (d.getTime() - Date.now()) / 1000;
        const abs = Math.abs(diff);
        if (abs < 45) return diff < 0 ? 'a few seconds ago' : 'in a few seconds';
        const rtf = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' });
        for (const [unit, secs] of UNITS) {
            if (abs >= secs) return rtf.format(Math.round(diff / secs), unit);
        }
        return rtf.format(Math.round(diff), 'second');
    }
}
