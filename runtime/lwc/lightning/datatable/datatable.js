import { LightningElement, api } from 'lwc';
import { bool, classSet, iconHref, fmtNumber, fmtDateParts, uid } from 'harness/util';

const NUMERIC = { number: 1, currency: 1, percent: 1 };
const DATE_KEYS = ['weekday', 'era', 'year', 'month', 'day', 'hour', 'minute', 'second', 'timeZone', 'timeZoneName', 'hour12'];
const NUM_KEYS = ['minimumIntegerDigits', 'minimumFractionDigits', 'maximumFractionDigits', 'minimumSignificantDigits', 'maximumSignificantDigits'];

// Reads row values, allowing 'Account.Name' style paths.
function read(row, fieldName) {
    if (!row || !fieldName) return undefined;
    if (fieldName in row) return row[fieldName];
    return String(fieldName).split('.').reduce((o, k) => (o === null || o === undefined ? undefined : o[k]), row);
}

// Replaces { fieldName: 'x' } references with the row's values.
function resolve(attrs, row) {
    const out = {};
    Object.keys(attrs || {}).forEach((k) => {
        const v = attrs[k];
        out[k] = v && typeof v === 'object' && !Array.isArray(v) && 'fieldName' in v ? read(row, v.fieldName) : v;
    });
    return out;
}

function isEmpty(v) {
    return v === undefined || v === null || v === '';
}

function formatValue(type, value, ta) {
    if (isEmpty(value)) return '';
    switch (type) {
        case 'number':
        case 'currency':
        case 'percent': {
            const opts = {};
            if (type !== 'number') opts.style = type;
            if (type === 'currency') opts.currency = ta.currencyCode || 'USD';
            if (type === 'currency' && ta.currencyDisplayAs) opts.currencyDisplay = ta.currencyDisplayAs;
            NUM_KEYS.forEach((k) => { if (!isEmpty(ta[k])) opts[k] = +ta[k]; });
            return fmtNumber(value, opts);
        }
        case 'date':
        case 'date-local': {
            const opts = {};
            DATE_KEYS.forEach((k) => { if (!isEmpty(ta[k])) opts[k] = ta[k]; });
            if (!Object.keys(opts).some((k) => k !== 'timeZone')) Object.assign(opts, { year: 'numeric', month: 'numeric', day: 'numeric' });
            const v = type === 'date-local' && typeof value === 'string' ? value.slice(0, 10) : value;
            return fmtDateParts(v, opts);
        }
        case 'location':
            return value && typeof value === 'object' ? value.latitude + ', ' + value.longitude : String(value);
        default:
            return typeof value === 'object' ? JSON.stringify(value) : String(value);
    }
}

// lightning-datatable (read-only: no inline editing).
export default class Datatable extends LightningElement {
    @api keyField;
    @api maxRowSelection;
    @api sortedBy;
    @api sortedDirection;
    @api defaultSortDirection = 'asc';
    @api rowNumberOffset = 0;
    @api enableInfiniteLoading;
    @api loadMoreOffset;
    @api resizeColumnDisabled;
    @api minColumnWidth;
    @api maxColumnWidth;
    @api columnWidthsMode;
    @api wrapTextMaxLines;
    @api wrapTableHeader;
    @api suppressBottomBar;
    @api draftValues;
    @api errors;
    @api renderConfig;
    @api renderMode;
    @api keyboardMode;
    @api showRowNumberColumn;
    @api hideCheckboxColumn;
    @api hideTableHeader;
    @api isLoading;
    _columns = [];
    _data = [];
    selected = [];
    rowActionCache = {};
    radioName = uid('dt-radio');

    @api
    get columns() {
        return this._columns;
    }
    set columns(v) {
        this._columns = Array.isArray(v) ? v : [];
    }
    @api
    get data() {
        return this._data;
    }
    set data(v) {
        this._data = Array.isArray(v) ? v : [];
    }
    @api
    get selectedRows() {
        return this.selected.slice();
    }
    set selectedRows(v) {
        this.selected = (Array.isArray(v) ? v : []).map(String);
    }

    @api getSelectedRows() {
        return this._data.filter((r, i) => this.selected.includes(this.keyOf(r, i)));
    }

    keyOf(row, i) {
        const k = this.keyField ? read(row, this.keyField) : undefined;
        return String(k === undefined || k === null ? 'row-' + i : k);
    }

    // ----- header -----
    get showHeader() {
        return !bool(this.hideTableHeader);
    }
    get showCheckbox() {
        return !bool(this.hideCheckboxColumn);
    }
    get showRowNumbers() {
        return bool(this.showRowNumberColumn);
    }
    get loading() {
        return bool(this.isLoading);
    }
    get maxRows() {
        const n = Number(this.maxRowSelection);
        return this.maxRowSelection === undefined || this.maxRowSelection === null || Number.isNaN(n) ? Infinity : n;
    }
    get isSingleSelect() {
        return this.maxRows === 1;
    }
    get showSelectAll() {
        return !this.isSingleSelect && this.maxRows > 0;
    }
    get allSelected() {
        return this._data.length > 0 && this.selected.length >= Math.min(this._data.length, this.maxRows);
    }
    get headers() {
        return this._columns.map((c, i) => {
            const sortable = bool(c.sortable);
            const sorted = sortable && !!c.fieldName && c.fieldName === this.sortedBy;
            const dir = sorted ? this.sortedDirection || 'asc' : null;
            const style = c.initialWidth ? 'width:' + c.initialWidth + 'px' : c.fixedWidth ? 'width:' + c.fixedWidth + 'px' : '';
            return {
                key: 'h' + i + '-' + (c.fieldName || c.label),
                index: i,
                label: c.label,
                sortable,
                style,
                ariaSort: sorted ? (dir === 'asc' ? 'ascending' : 'descending') : 'none',
                cls: classSet({
                    'slds-is-sortable': sortable,
                    'slds-is-sorted': sorted,
                    'slds-is-sorted_asc': sorted && dir === 'asc',
                    'slds-is-sorted_desc': sorted && dir === 'desc',
                    'slds-text-align_right': !!NUMERIC[c.type] && !(c.cellAttributes && c.cellAttributes.alignment),
                }),
                sortHref: iconHref(dir === 'desc' ? 'utility:arrowdown' : 'utility:arrowup'),
            };
        });
    }

    // ----- body -----
    get rows() {
        const count = this.selected.length;
        return this._data.map((row, ri) => {
            const key = this.keyOf(row, ri);
            const selected = this.selected.includes(key);
            return {
                key,
                number: (+this.rowNumberOffset || 0) + ri + 1,
                selected,
                ariaSelected: selected ? 'true' : 'false',
                cls: selected ? 'slds-hint-parent slds-is-selected' : 'slds-hint-parent',
                cbId: 'cb-' + ri,
                selectDisabled: !selected && count >= this.maxRows,
                cells: this._columns.map((col, ci) => this.cell(row, key, col, ci)),
            };
        });
    }

    cell(row, rowKey, col, ci) {
        const type = col.type || 'text';
        const value = read(row, col.fieldName);
        const ta = resolve(col.typeAttributes, row);
        const ca = resolve(col.cellAttributes, row);
        const align = ca.alignment || (NUMERIC[type] ? 'right' : '');
        const c = {
            key: rowKey + '-' + ci,
            col: ci,
            rowKey,
            tdClass: classSet({ ['slds-text-align_' + align]: !!align, [ca.class || '']: !!ca.class }),
            wrapClass: col.wrapText ? 'slds-cell-wrap' : 'slds-truncate',
            dataLabel: col.label,
            isButton: type === 'button',
            isButtonIcon: type === 'button-icon',
            isAction: type === 'action',
            isBoolean: type === 'boolean',
            isLink: false,
            text: '',
            title: '',
        };
        if (c.isButton || c.isButtonIcon) {
            Object.assign(c, {
                label: ta.label,
                name: ta.name,
                variant: ta.variant || (c.isButtonIcon ? 'border' : 'neutral'),
                iconName: ta.iconName,
                iconPosition: ta.iconPosition,
                alternativeText: ta.alternativeText || ta.title,
                disabled: bool(ta.disabled),
                title: ta.title,
            });
            c.wrapClass = '';
            return c;
        }
        if (c.isAction) {
            const ra = ta.rowActions;
            const lazy = typeof ra === 'function';
            const list = lazy ? this.rowActionCache[rowKey] : ra;
            c.loading = lazy && !list;
            c.actions = (list || []).map((a, i) => ({ key: 'a' + i + '-' + a.name, label: a.label, name: a.name, disabled: bool(a.disabled), iconName: a.iconName }));
            c.menuAlignment = ta.menuAlignment || 'right';
            c.wrapClass = '';
            return c;
        }
        if (c.isBoolean) {
            c.checked = value === true || value === 'true';
            return c;
        }
        if (type === 'url') {
            const label = ta.label === undefined ? value : ta.label;
            Object.assign(c, { isLink: !isEmpty(value), href: value, target: ta.target, text: isEmpty(label) ? '' : String(label), title: ta.tooltip || label });
        } else if (type === 'email') {
            Object.assign(c, { isLink: !isEmpty(value), href: 'mailto:' + value, text: isEmpty(value) ? '' : String(value), title: value });
        } else if (type === 'phone') {
            Object.assign(c, { isLink: !isEmpty(value), href: 'tel:' + String(value || '').replace(/[^\d+]/g, ''), text: isEmpty(value) ? '' : String(value), title: value });
        } else {
            c.text = formatValue(type, value, ta);
            c.title = c.text;
        }
        if (ca.iconName) {
            c.iconName = ca.iconName;
            c.iconLeft = ca.iconPosition !== 'right';
            c.iconRight = ca.iconPosition === 'right';
            c.iconLabel = ca.iconLabel;
            c.iconAlternativeText = ca.iconAlternativeText;
        }
        return c;
    }

    // ----- sorting -----
    handleSort(e) {
        e.preventDefault();
        const col = this._columns[+e.currentTarget.dataset.index];
        if (!col || !col.fieldName) return;
        let dir;
        if (col.fieldName === this.sortedBy) dir = this.sortedDirection === 'asc' ? 'desc' : 'asc';
        else dir = col.sortDirection || this.defaultSortDirection || 'asc';
        this.dispatchEvent(new CustomEvent('sort', { detail: { fieldName: col.fieldName, sortDirection: dir } }));
    }

    // ----- selection -----
    fireSelection(action, value) {
        this.dispatchEvent(new CustomEvent('rowselection', { detail: { selectedRows: this.getSelectedRows(), config: { action, value } } }));
    }
    handleRowSelect(e) {
        const key = e.target.dataset.key;
        const on = e.target.checked;
        if (this.isSingleSelect) this.selected = on ? [key] : [];
        else if (on) this.selected = this.selected.includes(key) ? this.selected : this.selected.concat(key);
        else this.selected = this.selected.filter((k) => k !== key);
        this.fireSelection(on ? 'rowSelect' : 'rowDeselect', key);
    }
    handleSelectAll(e) {
        if (e.target.checked) {
            this.selected = this._data.map((r, i) => this.keyOf(r, i)).slice(0, this.maxRows);
            this.fireSelection('selectAllRows');
        } else {
            this.selected = [];
            this.fireSelection('deselectAllRows');
        }
    }

    // ----- row actions -----
    rowByKey(key) {
        return this._data.find((r, i) => this.keyOf(r, i) === key);
    }
    handleCellButton(e) {
        e.stopPropagation();
        const key = e.currentTarget.dataset.row;
        const col = this._columns[+e.currentTarget.dataset.col];
        const row = this.rowByKey(key);
        const action = resolve(col.typeAttributes, row);
        this.dispatchEvent(new CustomEvent('rowaction', { detail: { action, row } }));
    }
    handleActionOpen(e) {
        const key = e.currentTarget.dataset.row;
        const col = this._columns[+e.currentTarget.dataset.col];
        const ra = col && col.typeAttributes && col.typeAttributes.rowActions;
        if (typeof ra !== 'function') return;
        const cache = Object.assign({}, this.rowActionCache);
        delete cache[key];
        this.rowActionCache = cache;
        ra(this.rowByKey(key), (actions) => {
            this.rowActionCache = Object.assign({}, this.rowActionCache, { [key]: actions || [] });
        });
    }
    handleActionSelect(e) {
        e.stopPropagation();
        const key = e.currentTarget.dataset.row;
        const col = this._columns[+e.currentTarget.dataset.col];
        const ra = col.typeAttributes && col.typeAttributes.rowActions;
        const list = typeof ra === 'function' ? this.rowActionCache[key] || [] : ra || [];
        const action = list.find((a) => a.name === e.detail.value) || { name: e.detail.value };
        this.dispatchEvent(new CustomEvent('rowaction', { detail: { action, row: this.rowByKey(key) } }));
    }

    // ----- infinite loading -----
    handleScroll(e) {
        if (!bool(this.enableInfiniteLoading) || this.loading) return;
        const el = e.currentTarget;
        const offset = +this.loadMoreOffset || 20;
        if (el.scrollHeight - el.scrollTop - el.clientHeight <= offset) this.dispatchEvent(new CustomEvent('loadmore'));
    }

    get containerStyle() {
        return bool(this.enableInfiniteLoading) ? 'height:100%;overflow-y:auto;position:relative' : 'position:relative';
    }
}
