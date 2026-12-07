import { LightningElement, api } from 'lwc';

// lightning-breadcrumb: clicks reach the owner's onclick handler natively.
export default class Breadcrumb extends LightningElement {
    @api label;
    @api name;
    @api href;
    get linkHref() {
        return this.href || '#';
    }
    handleClick(e) {
        if (!this.href) e.preventDefault();
    }
}
