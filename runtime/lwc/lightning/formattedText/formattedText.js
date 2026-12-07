import { LightningElement, api } from 'lwc';
import { bool, escapeHtml, linkify } from 'harness/util';

// lightning-formatted-text: plain text, newlines kept, optional linkify.
export default class FormattedText extends LightningElement {
    @api title;
    _value = '';
    _linkify = false;
    dirty = true;

    @api
    get value() {
        return this._value;
    }
    set value(v) {
        this._value = v === undefined || v === null ? '' : String(v);
        this.dirty = true;
    }
    @api
    get linkify() {
        return this._linkify;
    }
    set linkify(v) {
        this._linkify = bool(v);
        this.dirty = true;
    }

    renderedCallback() {
        if (!this.dirty) return;
        const el = this.template.querySelector('span');
        if (!el) return;
        let html = escapeHtml(this._value);
        if (this._linkify) html = linkify(html);
        el.innerHTML = html.replace(/\r?\n/g, '<br>');
        this.dirty = false;
    }
}
