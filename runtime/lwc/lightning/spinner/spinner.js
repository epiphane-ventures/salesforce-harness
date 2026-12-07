import { LightningElement, api } from 'lwc';
import { classSet } from 'harness/util';

// lightning-spinner: overlays its nearest positioned ancestor.
export default class Spinner extends LightningElement {
    @api alternativeText = 'Loading';
    @api size = 'medium';
    @api variant = 'base';

    get spinnerClass() {
        return classSet({
            'slds-spinner': true,
            ['slds-spinner_' + this.size]: !!this.size,
            'slds-spinner_brand': this.variant === 'brand',
            'slds-spinner_inverse': this.variant === 'inverse',
        });
    }
}
