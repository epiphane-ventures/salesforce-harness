import { LightningElement, api } from 'lwc';
import { classSet } from 'harness/util';

const V = {
    standard: { root: 'slds-tabs_default', nav: 'slds-tabs_default__nav', item: 'slds-tabs_default__item', link: 'slds-tabs_default__link' },
    scoped: { root: 'slds-tabs_scoped', nav: 'slds-tabs_scoped__nav', item: 'slds-tabs_scoped__item', link: 'slds-tabs_scoped__link' },
    vertical: { root: 'slds-vertical-tabs', nav: 'slds-vertical-tabs__nav', item: 'slds-vertical-tabs__nav-item', link: 'slds-vertical-tabs__link' },
};

// lightning-tabset: child lightning-tab elements register themselves on connect.
export default class Tabset extends LightningElement {
    @api title;
    _variant = 'standard';
    _active;
    tabs = [];
    version = 0;

    @api
    get variant() {
        return this._variant;
    }
    set variant(v) {
        this._variant = V[v] ? v : 'standard';
        this.tabs.forEach((t) => t.setVariant(this._variant));
    }
    @api
    get activeTabValue() {
        return this._active;
    }
    set activeTabValue(v) {
        this._active = v;
        this.applyActive();
    }

    constructor() {
        super();
        this.addEventListener('harness_registertab', (e) => {
            e.stopPropagation();
            const tab = e.detail;
            this.tabs = this.tabs.concat(tab).sort((a, b) => (a.host.compareDocumentPosition(b.host) & 2 ? 1 : -1));
            tab.setVariant(this._variant);
            tab.changed = () => { this.version += 1; };
            tab.unregister = () => {
                this.tabs = this.tabs.filter((t) => t !== tab);
                if (this._activeTab === tab) this.applyActive();
            };
            this.applyActive();
        });
    }

    applyActive() {
        if (!this.tabs.length) return;
        let target = this.tabs.find((t) => String(t.value()) === String(this._active));
        if (!target) target = this._activeTab && this.tabs.includes(this._activeTab) ? this._activeTab : this.tabs[0];
        if (this._activeTab === target && target.isActive()) return;
        this._activeTab = target;
        this.tabs.forEach((t) => t.setActive(t === target));
        this.version += 1;
    }

    get v() {
        return V[this._variant];
    }
    get rootClass() {
        return this.v.root;
    }
    get navClass() {
        return this.v.nav;
    }
    get items() {
        // version is read so tab label changes re-render the nav
        return this.version >= 0 ? this.tabs.map((t, i) => {
            const active = t === this._activeTab;
            return {
                key: 'tab-' + i + '-' + t.value(),
                index: i,
                label: t.label(),
                title: t.title() || t.label(),
                iconName: t.iconName(),
                endIconName: t.endIconName(),
                showError: t.showErrorIndicator(),
                itemClass: classSet({ [this.v.item]: true, 'slds-is-active': active, 'slds-has-error': t.showErrorIndicator() }),
                linkClass: this.v.link,
                selected: active ? 'true' : 'false',
                tabindex: active ? '0' : '-1',
            };
        }) : [];
    }

    handleClick(e) {
        e.preventDefault();
        const tab = this.tabs[+e.currentTarget.dataset.index];
        if (!tab) return;
        this._active = tab.value();
        this.applyActive();
    }
}
