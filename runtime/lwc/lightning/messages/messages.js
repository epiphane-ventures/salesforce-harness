import { LightningElement } from 'lwc';
import { iconHref } from 'harness/util';

// lightning-messages: shows errors reported by the enclosing record form.
export default class Messages extends LightningElement {
    errors = [];

    connectedCallback() {
        const reg = { setErrors: (list) => { this.errors = (list || []).map((m, i) => ({ key: 'e' + i, message: m })); } };
        this.reg = reg;
        this.dispatchEvent(new CustomEvent('harness_registermessages', { bubbles: true, composed: true, detail: reg }));
    }
    disconnectedCallback() {
        if (this.reg && this.reg.unregister) this.reg.unregister();
    }
    get hasErrors() {
        return this.errors.length > 0;
    }
    get errorHref() {
        return iconHref('utility:error');
    }
}
