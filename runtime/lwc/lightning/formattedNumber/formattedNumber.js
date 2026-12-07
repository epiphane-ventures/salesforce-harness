import { LightningElement, api } from 'lwc';
import { fmtNumber } from 'harness/util';

// lightning-formatted-number
export default class FormattedNumber extends LightningElement {
    @api value;
    @api formatStyle = 'decimal';
    @api currencyCode = 'USD';
    @api currencyDisplayAs = 'symbol';
    @api minimumIntegerDigits;
    @api minimumFractionDigits;
    @api maximumFractionDigits;
    @api minimumSignificantDigits;
    @api maximumSignificantDigits;

    get formatted() {
        const opts = {};
        const style = this.formatStyle === 'percent-fixed' ? 'percent' : this.formatStyle;
        if (style && style !== 'decimal') opts.style = style;
        if (style === 'currency') {
            opts.currency = this.currencyCode || 'USD';
            opts.currencyDisplay = this.currencyDisplayAs || 'symbol';
        }
        ['minimumIntegerDigits', 'minimumFractionDigits', 'maximumFractionDigits', 'minimumSignificantDigits', 'maximumSignificantDigits'].forEach((k) => {
            if (this[k] !== undefined && this[k] !== null && this[k] !== '') opts[k] = +this[k];
        });
        let v = this.value;
        if (this.formatStyle === 'percent-fixed' && v !== undefined && v !== null && v !== '') v = Number(v) / 100;
        return fmtNumber(v, opts);
    }
}
