import { LightningElement, api, wire, track } from 'lwc';
import { ShowToastEvent } from 'lightning/platformShowToastEvent';
import GREETING from '@salesforce/label/c.Greeting_Text';
import THEME from '@salesforce/resourceUrl/PortalTheme';
import getAccounts from '@salesforce/apex/AccountListController.getAccounts';
import getRows from '@salesforce/apex/AccountListController.getRows';

export default class GreetingCard extends LightningElement {
    @api name = 'World';
    @api recordId;
    @api tagline;
    @api isCompact;
    @track rows = [];
    label = GREETING;
    logo = THEME + '/img/logo.svg';
    @wire(getAccounts, { filter: '$name' }) accounts;

    connectedCallback() {
        getRows().then((r) => { this.rows = r; }).catch(() => {});
    }
    get accountCount() {
        return this.accounts && this.accounts.data ? this.accounts.data.length : 0;
    }
    handleClick() {
        this.dispatchEvent(new CustomEvent('greet', { detail: { message: 'Hi from LWC' } }));
        this.dispatchEvent(new ShowToastEvent({ title: 'LWC toast', message: 'Toast from LWC', variant: 'success' }));
    }
    @api sayHi() { return 'hi'; }
}
