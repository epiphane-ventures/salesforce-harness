import { LightningElement, api } from 'lwc';

// lightning-card with title/actions/footer slots.
export default class Card extends LightningElement {
    @api title;
    @api iconName;
    @api variant = 'base';
    hasFooter = false;

    renderedCallback() {
        this.updateFooter();
    }
    updateFooter() {
        const has = !!this.querySelector('[slot="footer"]');
        if (has !== this.hasFooter) this.hasFooter = has;
    }
    get footerClass() {
        return this.hasFooter ? 'slds-card__footer' : 'slds-card__footer slds-hide';
    }
    get bodyClass() {
        return this.variant === 'narrow' ? 'slds-card__body slds-card__body_inner' : 'slds-card__body';
    }
}
