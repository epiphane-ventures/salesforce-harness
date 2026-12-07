import { LightningElement, api } from 'lwc';
import { notice } from 'harness/util';

// lightning-flow placeholder: lets you fire status changes by hand.
export default class Flow extends LightningElement {
    @api flowApiName;
    @api flowInputVariables;
    @api flowFinishBehavior;
    @api flowContext;
    started = false;

    connectedCallback() {
        if (this.flowApiName) this.start(this.flowApiName, this.flowInputVariables);
    }
    @api startFlow(name, inputs) {
        this.flowApiName = name;
        this.start(name, inputs);
    }
    @api resumeFlow(id) {
        notice('Flow resumed: ' + id);
    }
    start(name, inputs) {
        this.started = true;
        notice('Flow started: ' + name + (inputs && inputs.length ? ' (' + inputs.map((i) => i.name).join(', ') + ')' : ''));
        this.fire('STARTED');
    }
    fire(status) {
        this.dispatchEvent(new CustomEvent('statuschange', {
            detail: { status, flowTitle: this.flowApiName, guid: 'flow-' + (this.flowApiName || ''), outputVariables: [], activeStages: [], currentStage: null },
        }));
    }
    finish() {
        this.fire('FINISHED');
    }
    finishScreen() {
        this.fire('FINISHED_SCREEN');
    }
    error() {
        this.fire('ERROR');
    }
}
