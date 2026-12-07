({
    init: function (component, event, helper) { component.set('v.msg', helper.greet('child')); },
    doShout: function (component, event) {
        var args = event.getParam('arguments');
        component.set('v.msg', (args.word || '').toUpperCase());
        return 'shouted';
    }
})
