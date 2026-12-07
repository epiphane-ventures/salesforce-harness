// SLDS prompt dialog used by lightning/alert, lightning/confirm and lightning/prompt.
import { iconHref } from 'harness/util';

function el(tag, cls, text) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined && text !== null) e.textContent = String(text);
    return e;
}

// kind: 'alert' | 'confirm' | 'prompt'
export function openDialog(kind, opts) {
    const o = opts || {};
    return new Promise((resolve) => {
        const theme = o.theme || 'default';
        const headerless = o.variant === 'headerless';
        const section = el('section', 'slds-modal slds-fade-in-open slds-modal_prompt');
        section.setAttribute('role', 'alertdialog');
        section.setAttribute('aria-modal', 'true');
        const container = el('div', 'slds-modal__container');
        const header = el('div', 'slds-modal__header slds-theme_' + theme + ' slds-theme_alert-texture' + (headerless ? ' slds-modal__header_empty' : ''));
        if (!headerless) header.appendChild(el('h1', 'slds-modal__title slds-hyphenate', o.label || (kind === 'alert' ? 'Alert' : kind === 'confirm' ? 'Confirm' : 'Prompt')));
        const content = el('div', 'slds-modal__content slds-p-around_medium');
        if (o.message) content.appendChild(el('p', '', o.message));
        let input = null;
        if (kind === 'prompt') {
            const fe = el('div', 'slds-form-element slds-m-top_small');
            input = el('input', 'slds-input');
            input.type = 'text';
            input.value = o.defaultValue === undefined || o.defaultValue === null ? '' : String(o.defaultValue);
            if (o.placeholder) input.placeholder = o.placeholder;
            fe.appendChild(input);
            content.appendChild(fe);
        }
        const footer = el('div', 'slds-modal__footer slds-theme_default');
        const backdrop = el('div', 'slds-backdrop slds-backdrop_open');

        function done(value) {
            document.removeEventListener('keydown', onKey, true);
            section.remove();
            backdrop.remove();
            resolve(value);
        }
        function onKey(e) {
            if (e.key === 'Escape') done(kind === 'confirm' ? false : kind === 'prompt' ? null : undefined);
            else if (e.key === 'Enter' && kind === 'prompt') done(input.value);
        }

        if (kind !== 'alert') {
            const cancel = el('button', 'slds-button slds-button_neutral', 'Cancel');
            cancel.addEventListener('click', () => done(kind === 'confirm' ? false : null));
            footer.appendChild(cancel);
        }
        const ok = el('button', 'slds-button slds-button_brand', 'OK');
        ok.addEventListener('click', () => done(kind === 'confirm' ? true : kind === 'prompt' ? input.value : undefined));
        footer.appendChild(ok);

        container.appendChild(header);
        container.appendChild(content);
        container.appendChild(footer);
        section.appendChild(container);
        document.body.appendChild(section);
        document.body.appendChild(backdrop);
        document.addEventListener('keydown', onKey, true);
        setTimeout(() => (input || ok).focus(), 0);
    });
}

// Close (X) button markup used by the modal shell.
export function closeButton(onClick) {
    const b = el('button', 'slds-button slds-button_icon slds-modal__close');
    b.title = 'Close';
    b.innerHTML = '<svg class="slds-button__icon slds-button__icon_large" aria-hidden="true"><use xlink:href="' + iconHref('utility:close') + '"></use></svg><span class="slds-assistive-text">Close</span>';
    b.addEventListener('click', onClick);
    return b;
}
