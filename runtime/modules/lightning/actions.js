// lightning/actions stand-in (quick actions).
import { notice } from 'harness/util';

export class CloseActionScreenEvent extends CustomEvent {
    constructor() {
        super('close', { bubbles: true, composed: true });
        notice('Quick action closed');
    }
}
