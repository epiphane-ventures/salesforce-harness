import { LightningElement, api } from 'lwc';
import { sanitizeHtml } from 'harness/util';

// lightning-formatted-rich-text: sanitized HTML output.
export default class FormattedRichText extends LightningElement {
    @api disableLinkify;
    _value = '';
    dirty = true;

    @api
    get value() {
        return this._value;
    }
    set value(v) {
        this._value = v === undefined || v === null ? '' : String(v);
        this.dirty = true;
    }

    renderedCallback() {
        if (!this.dirty) return;
        const el = this.template.querySelector('span');
        if (el) {
            el.innerHTML = sanitizeHtml(this._value);
            this.dirty = false;
        }
    }
}
