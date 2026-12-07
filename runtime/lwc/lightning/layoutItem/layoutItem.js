import { LightningElement, api } from 'lwc';

// lightning-layout-item: size/padding/flexibility classes are applied to the host (the flex item).
export default class LayoutItem extends LightningElement {
    props = {};
    applied = [];

    @api get size() { return this.props.size; }
    set size(v) { this.set('size', v); }
    @api get smallDeviceSize() { return this.props.smallDeviceSize; }
    set smallDeviceSize(v) { this.set('smallDeviceSize', v); }
    @api get mediumDeviceSize() { return this.props.mediumDeviceSize; }
    set mediumDeviceSize(v) { this.set('mediumDeviceSize', v); }
    @api get largeDeviceSize() { return this.props.largeDeviceSize; }
    set largeDeviceSize(v) { this.set('largeDeviceSize', v); }
    @api get padding() { return this.props.padding; }
    set padding(v) { this.set('padding', v); }
    @api get flexibility() { return this.props.flexibility; }
    set flexibility(v) { this.set('flexibility', v); }
    @api get alignmentBump() { return this.props.alignmentBump; }
    set alignmentBump(v) { this.set('alignmentBump', v); }

    set(k, v) {
        this.props = Object.assign({}, this.props, { [k]: v });
        this.sync();
    }

    connectedCallback() {
        this.connected = true;
        this.sync();
    }

    computeClasses() {
        const p = this.props;
        const c = [];
        const flex = String(p.flexibility || '').split(',').map((s) => s.trim()).filter(Boolean);
        const flexMap = { auto: 'slds-col', shrink: 'slds-shrink', 'no-shrink': 'slds-no-shrink', grow: 'slds-grow', 'no-grow': 'slds-no-grow', 'no-flex': 'slds-no-flex' };
        flex.forEach((f) => { if (flexMap[f]) c.push(flexMap[f]); });
        const pad = {
            'horizontal-small': 'slds-p-horizontal_small', 'horizontal-medium': 'slds-p-horizontal_medium', 'horizontal-large': 'slds-p-horizontal_large',
            'around-small': 'slds-p-around_small', 'around-medium': 'slds-p-around_medium', 'around-large': 'slds-p-around_large',
        }[p.padding];
        if (pad) c.push(pad);
        if (p.size) c.push('slds-size_' + p.size + '-of-12');
        if (p.smallDeviceSize) c.push('slds-small-size_' + p.smallDeviceSize + '-of-12');
        if (p.mediumDeviceSize) c.push('slds-medium-size_' + p.mediumDeviceSize + '-of-12');
        if (p.largeDeviceSize) c.push('slds-large-size_' + p.largeDeviceSize + '-of-12');
        if (p.alignmentBump) c.push('slds-col_bump-' + p.alignmentBump);
        return c;
    }

    sync() {
        if (!this.connected) return;
        const next = this.computeClasses();
        this.applied.filter((c) => !next.includes(c)).forEach((c) => this.classList.remove(c));
        next.forEach((c) => this.classList.add(c));
        this.applied = next;
    }
}
