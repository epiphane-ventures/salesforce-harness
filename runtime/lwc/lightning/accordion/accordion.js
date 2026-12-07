import { LightningElement, api } from 'lwc';
import { bool } from 'harness/util';

// lightning-accordion: sections register on connect; tracks which are open.
export default class Accordion extends LightningElement {
    _active;
    _multi = false;
    sections = [];
    open = null; // array of names, null until first section decides the default

    @api
    get activeSectionName() {
        return this._active;
    }
    set activeSectionName(v) {
        this._active = v;
        this.open = v === undefined || v === null ? null : Array.isArray(v) ? v.slice() : [v];
        this.apply();
    }
    @api
    get allowMultipleSectionsOpen() {
        return this._multi;
    }
    set allowMultipleSectionsOpen(v) {
        this._multi = bool(v);
    }

    constructor() {
        super();
        this.addEventListener('harness_registersection', (e) => {
            e.stopPropagation();
            const s = e.detail;
            this.sections = this.sections.concat(s).sort((a, b) => (a.host.compareDocumentPosition(b.host) & 2 ? 1 : -1));
            s.toggle = () => this.toggle(s);
            s.unregister = () => { this.sections = this.sections.filter((x) => x !== s); };
            this.apply();
        });
    }

    apply() {
        if (!this.sections.length) return;
        const open = this.open || [this.sections[0].name()];
        this.sections.forEach((s) => s.setOpen(open.includes(s.name())));
    }

    toggle(s) {
        const name = s.name();
        let open = this.open || [this.sections[0].name()];
        if (open.includes(name)) open = open.filter((n) => n !== name);
        else open = this._multi ? open.concat(name) : [name];
        this.open = open;
        this.apply();
        this.dispatchEvent(new CustomEvent('sectiontoggle', { detail: { openSections: this._multi ? open.slice() : open[0] } }));
    }
}
