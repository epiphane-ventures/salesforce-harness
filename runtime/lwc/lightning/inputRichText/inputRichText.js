import { LightningElement, api } from 'lwc';
import { bool, iconHref, sanitizeHtml, formElementClass, validityState } from 'harness/util';

const BUTTONS = [
    { cmd: 'bold', icon: 'utility:bold', title: 'Bold' },
    { cmd: 'italic', icon: 'utility:italic', title: 'Italic' },
    { cmd: 'underline', icon: 'utility:underline', title: 'Underline' },
    { cmd: 'strikeThrough', icon: 'utility:strikethrough', title: 'Strikethrough' },
    { cmd: 'insertUnorderedList', icon: 'utility:richtextbulletedlist', title: 'Bulleted list' },
    { cmd: 'insertOrderedList', icon: 'utility:richtextnumberedlist', title: 'Numbered list' },
    { cmd: 'removeFormat', icon: 'utility:remove_formatting', title: 'Remove formatting' },
];

// lightning-input-rich-text: contenteditable editor with a small toolbar.
export default class InputRichText extends LightningElement {
    @api label;
    @api labelVisible;
    @api placeholder;
    @api variant;
    @api formats;
    @api messageWhenBadInput;
    @api shareWithEntityId;
    _value = '';
    _disabled = false;
    _readOnly = false;
    _required = false;
    pending = true;
    customMessage = '';

    @api
    get value() {
        return this._value;
    }
    set value(v) {
        const html = v === undefined || v === null ? '' : String(v);
        if (html !== this._value) {
            this._value = html;
            this.pending = true;
        }
    }
    @api
    get disabled() {
        return this._disabled;
    }
    set disabled(v) {
        this._disabled = bool(v);
    }
    @api
    get readOnly() {
        return this._readOnly;
    }
    set readOnly(v) {
        this._readOnly = bool(v);
    }
    @api
    get required() {
        return this._required;
    }
    set required(v) {
        this._required = bool(v);
    }

    get showLabel() {
        return !!this.label && (bool(this.labelVisible) || this.variant === 'label-stacked');
    }
    get formClass() {
        return formElementClass(this.variant, false);
    }
    get editable() {
        return this._disabled || this._readOnly ? 'false' : 'true';
    }
    get buttons() {
        return BUTTONS.map((b) => Object.assign({ href: iconHref(b.icon) }, b));
    }
    get editorStyle() {
        return 'min-height:6rem';
    }

    renderedCallback() {
        if (!this.pending) return;
        const el = this.template.querySelector('.slds-rich-text-area__content');
        if (el) {
            el.innerHTML = sanitizeHtml(this._value);
            this.pending = false;
        }
    }

    keepFocus(e) {
        e.preventDefault();
    }
    exec(e) {
        if (this._disabled || this._readOnly) return;
        document.execCommand(e.currentTarget.dataset.cmd, false, null);
        this.handleInput();
    }
    handleInput() {
        const el = this.template.querySelector('.slds-rich-text-area__content');
        if (!el) return;
        this._value = el.innerHTML;
        this.dispatchEvent(new CustomEvent('change', { bubbles: true, composed: true, detail: { value: this._value } }));
    }

    @api
    get validity() {
        const text = String(this._value || '').replace(/<[^>]*>/g, '').trim();
        return validityState({ valueMissing: this._required && !text, customError: !!this.customMessage });
    }
    @api checkValidity() {
        return this.validity.valid;
    }
    @api reportValidity() {
        return this.validity.valid;
    }
    @api setCustomValidity(message) {
        this.customMessage = message || '';
    }
    @api showHelpMessageIfInvalid() {}
    @api focus() {
        const el = this.template.querySelector('.slds-rich-text-area__content');
        if (el) el.focus();
    }
    @api blur() {
        const el = this.template.querySelector('.slds-rich-text-area__content');
        if (el) el.blur();
    }
    @api insertTextAtCursor(text) {
        this.focus();
        document.execCommand('insertText', false, text);
        this.handleInput();
    }
    @api setFormat() {}
    @api getFormat() {
        return {};
    }
}
