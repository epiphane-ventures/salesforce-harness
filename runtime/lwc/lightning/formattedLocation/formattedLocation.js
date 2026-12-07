import { LightningElement, api } from 'lwc';

// lightning-formatted-location
export default class FormattedLocation extends LightningElement {
    @api latitude;
    @api longitude;
    get text() {
        if (this.latitude === undefined || this.longitude === undefined) return '';
        return this.latitude + ', ' + this.longitude;
    }
}
