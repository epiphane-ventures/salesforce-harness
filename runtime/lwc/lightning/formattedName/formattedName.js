import { LightningElement, api } from 'lwc';

// lightning-formatted-name
export default class FormattedName extends LightningElement {
    @api salutation;
    @api firstName;
    @api middleName;
    @api lastName;
    @api suffix;
    @api informalName;
    @api format = 'long';
    get text() {
        if (this.format === 'short') return [this.firstName, this.lastName].filter(Boolean).join(' ');
        if (this.format === 'medium') return [this.firstName, this.middleName, this.lastName].filter(Boolean).join(' ');
        return [this.salutation, this.firstName, this.middleName, this.lastName, this.suffix].filter(Boolean).join(' ');
    }
}
