import { LightningElement, api } from 'lwc';

// Placeholder for a component the harness does not know. Shows its tag name and renders its slot.
export default class Stub extends LightningElement {
    @api label;
    @api name;
    @api value;
    @api variant;
    get tagName() {
        return this.template.host ? this.template.host.tagName.toLowerCase() : 'component';
    }
}
