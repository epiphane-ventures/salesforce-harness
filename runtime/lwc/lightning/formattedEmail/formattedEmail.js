import { LightningElement, api } from 'lwc';
import { bool } from 'harness/util';

// lightning-formatted-email
export default class FormattedEmail extends LightningElement {
    @api value;
    @api label;
    @api hideIcon;
    @api tabIndex;
    @api disabled;
    get href() {
        return this.value ? 'mailto:' + this.value : null;
    }
    get text() {
        return this.label || this.value;
    }
    get isLink() {
        return !!this.value && !bool(this.disabled);
    }
}
