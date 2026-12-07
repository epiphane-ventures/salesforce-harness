import { LightningElement, api } from 'lwc';
import { bool, classSet, iconHref } from 'harness/util';

// lightning-pill: fires 'remove' when the close button is clicked.
export default class Pill extends LightningElement {
    @api label;
    @api name;
    @api href;
    @api variant = 'link';
    _hasError = false;

    @api
    get hasError() {
        return this._hasError;
    }
    set hasError(v) {
        this._hasError = bool(v);
    }

    get pillClass() {
        return classSet({ 'slds-pill': true, 'slds-pill_link': !!this.href, 'slds-has-error': this._hasError });
    }
    get closeHref() {
        return iconHref('utility:close');
    }
    handleRemove(e) {
        e.preventDefault();
        e.stopPropagation();
        this.dispatchEvent(new CustomEvent('remove', { cancelable: true, detail: { name: this.name } }));
    }
}
