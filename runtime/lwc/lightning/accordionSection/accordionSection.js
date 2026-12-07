import { LightningElement, api } from 'lwc';
import { classSet, iconHref, uid } from 'harness/util';

// lightning-accordion-section
export default class AccordionSection extends LightningElement {
    @api label;
    @api title;
    @api name;
    isOpen = false;
    autoName = uid('section');

    connectedCallback() {
        const reg = {
            host: this.template.host,
            name: () => this.name || this.autoName,
            setOpen: (on) => { this.isOpen = on; },
        };
        this.reg = reg;
        this.dispatchEvent(new CustomEvent('harness_registersection', { bubbles: true, composed: true, detail: reg }));
        if (!reg.toggle) this.isOpen = true; // not inside an accordion
    }
    disconnectedCallback() {
        if (this.reg && this.reg.unregister) this.reg.unregister();
    }
    get sectionClass() {
        return classSet({ 'slds-accordion__section': true, 'slds-is-open': this.isOpen });
    }
    get expanded() {
        return this.isOpen ? 'true' : 'false';
    }
    get switchHref() {
        return iconHref('utility:switch');
    }
    handleToggle() {
        if (this.reg && this.reg.toggle) this.reg.toggle();
        else this.isOpen = !this.isOpen;
    }
}
