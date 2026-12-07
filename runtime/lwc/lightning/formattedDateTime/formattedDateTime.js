import { LightningElement, api } from 'lwc';
import { fmtDateParts } from 'harness/util';

const KEYS = ['weekday', 'era', 'year', 'month', 'day', 'hour', 'minute', 'second', 'timeZoneName'];

// lightning-formatted-date-time
export default class FormattedDateTime extends LightningElement {
    @api value;
    @api weekday;
    @api era;
    @api year;
    @api month;
    @api day;
    @api hour;
    @api minute;
    @api second;
    @api timeZoneName;
    @api timeZone;
    @api hour12;

    get formatted() {
        const opts = {};
        KEYS.forEach((k) => {
            if (this[k]) opts[k] = this[k];
        });
        if (!Object.keys(opts).length) {
            opts.year = 'numeric';
            opts.month = 'numeric';
            opts.day = 'numeric';
        }
        if (this.timeZone) opts.timeZone = this.timeZone;
        if (this.hour12 !== undefined && this.hour12 !== null) opts.hour12 = this.hour12 !== false && this.hour12 !== 'false';
        return fmtDateParts(this.value, opts);
    }
}
