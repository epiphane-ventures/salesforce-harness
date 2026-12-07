({
    doInit: function (component, event, helper) {
        helper.load(component);
    },
    toggle: function (component, event, helper) {
        component.set('v.showList', !component.get('v.showList'));
        component.set('v.count', component.get('v.count') + 1);
    },
    countChanged: function (component, event) {
        component.set('v.title', 'Accounts (toggled ' + event.getParam('value') + ')');
    },
    scriptsLoaded: function (component) {
        component.set('v.libStatus', window.ExtraLib && window.ExtraLib.ready ? window.ExtraLib.greet('lib') : 'missing');
    },
    onSelect: function (component, event) {
        component.set('v.title', 'Selected ' + event.getParam('label'));
    },
    onBadgePick: function (component, event) {
        component.set('v.title', 'Picked ' + event.getParam('label'));
    },
    onRefresh: function (component) {
        component.set('v.title', 'Refreshed');
    }
})
