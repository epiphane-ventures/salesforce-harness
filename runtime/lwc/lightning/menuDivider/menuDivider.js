import { LightningElement, api } from 'lwc';

// lightning-menu-divider
export default class MenuDivider extends LightningElement {
    @api variant = 'standard';
    get dividerClass() {
        return this.variant === 'compact' ? 'slds-has-divider_top' : 'slds-has-divider_top-space';
    }
}
