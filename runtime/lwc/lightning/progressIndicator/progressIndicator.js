import { LightningElement, api } from 'lwc';
import { bool } from 'harness/util';

// lightning-progress-indicator (type base or path); steps register on connect.
export default class ProgressIndicator extends LightningElement {
    _current;
    _type = 'base';
    _variant = 'base';
    _hasError = false;
    steps = [];
    percent = 0;

    @api get currentStep() { return this._current; }
    set currentStep(v) { this._current = v; this.apply(); }
    @api get type() { return this._type; }
    set type(v) { this._type = v === 'path' ? 'path' : 'base'; this.apply(); }
    @api get variant() { return this._variant; }
    set variant(v) { this._variant = v || 'base'; this.apply(); }
    @api get hasError() { return this._hasError; }
    set hasError(v) { this._hasError = bool(v); this.apply(); }

    constructor() {
        super();
        this.addEventListener('harness_registerstep', (e) => {
            e.stopPropagation();
            const s = e.detail;
            this.steps = this.steps.concat(s).sort((a, b) => (a.host.compareDocumentPosition(b.host) & 2 ? 1 : -1));
            s.unregister = () => { this.steps = this.steps.filter((x) => x !== s); this.apply(); };
            this.apply();
        });
    }

    apply() {
        const idx = this.steps.findIndex((s) => String(s.value()) === String(this._current));
        this.steps.forEach((s, i) => {
            let state = 'incomplete';
            if (idx >= 0 && i < idx) state = 'completed';
            else if (i === idx) state = 'active';
            s.setState({ type: this._type, variant: this._variant, state, hasError: i === idx && this._hasError, index: i });
        });
        const n = this.steps.length;
        this.percent = n > 1 && idx > 0 ? Math.round((idx / (n - 1)) * 100) : 0;
    }

    get isPath() {
        return this._type === 'path';
    }
    get progressClass() {
        return this._variant === 'shaded' ? 'slds-progress slds-progress_shade' : 'slds-progress';
    }
    get barStyle() {
        return 'width:' + this.percent + '%';
    }
}
