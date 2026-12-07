import { LightningElement, api } from 'lwc';
import { classSet, iconHref } from 'harness/util';

// lightning-progress-step: rendering depends on the state its indicator assigns.
export default class ProgressStep extends LightningElement {
    @api label;
    @api value;
    st = { type: 'base', state: 'incomplete', hasError: false };

    connectedCallback() {
        const reg = { host: this.template.host, value: () => this.value, setState: (s) => { this.st = s; } };
        this.reg = reg;
        this.dispatchEvent(new CustomEvent('harness_registerstep', { bubbles: true, composed: true, detail: reg }));
    }
    disconnectedCallback() {
        if (this.reg && this.reg.unregister) this.reg.unregister();
    }

    get isPath() {
        return this.st.type === 'path';
    }
    get completed() {
        return this.st.state === 'completed';
    }
    get baseClass() {
        return classSet({
            'slds-progress__item': true,
            'slds-is-completed': this.st.state === 'completed',
            'slds-is-active': this.st.state === 'active' && !this.st.hasError,
            'slds-has-error': this.st.hasError,
        });
    }
    get pathClass() {
        return classSet({
            'slds-path__item': true,
            'slds-is-complete': this.st.state === 'completed',
            'slds-is-current': this.st.state === 'active',
            'slds-is-active': this.st.state === 'active',
            'slds-is-incomplete': this.st.state === 'incomplete',
            'slds-has-error': this.st.hasError,
        });
    }
    get markerIcon() {
        return this.st.hasError ? iconHref('utility:warning') : iconHref('utility:success');
    }
    get showMarkerIcon() {
        return this.completed || this.st.hasError;
    }
    get checkHref() {
        return iconHref('utility:check');
    }
    get selected() {
        return this.st.state === 'active' ? 'true' : 'false';
    }
}
