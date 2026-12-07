({
    onGreet: function (component, event) { component.set('v.lastGreeting', event.getParam('message')); },
    onBtn: function (component, event) { component.set('v.lastGreeting', 'clicked ' + event.getSource().get('v.label')); }
})
