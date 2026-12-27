import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

class LightwellDelegate extends WatchUi.BehaviorDelegate {

    private var _view as LightwellView;
    private var _model as LightwellModel;

    function initialize(view as LightwellView, model as LightwellModel) {
        BehaviorDelegate.initialize();
        _view = view;
        _model = model;
    }

    // DOWN or swipe up
    function onNextPage() as Boolean {
        _view.turn(1);
        return true;
    }

    // UP or swipe down
    function onPreviousPage() as Boolean {
        _view.turn(-1);
        return true;
    }

    // A tap picks a button on the settings page. On the drinks page a tap on the left
    // adds a coffee and on the right a water.
    function onTap(clickEvent as WatchUi.ClickEvent) as Boolean {
        var at = clickEvent.getCoordinates();
        if (_view.page == _view.SETTINGS_PAGE) {
            for (var i = 0; i < 2; i++) {
                if (at[1] >= _view.BUTTON_Y[i] - 18 && at[1] <= _view.BUTTON_Y[i] + 18) {
                    _view.focus = i;
                    return start();
                }
            }
            return true;
        }
        if (_view.page != _view.DRINKS_PAGE) {
            return false;
        }
        if (at[0] < System.getDeviceSettings().screenWidth / 2) {
            _model.addCup(1);
        } else {
            _model.addGlass(1);
        }
        WatchUi.requestUpdate();
        return true;
    }

    // A tap comes here before onTap. Saying no passes a tap on to onTap and START on to onKey.
    function onSelect() as Boolean {
        return false;
    }

    function onKey(keyEvent as WatchUi.KeyEvent) as Boolean {
        return keyEvent.getKey() == WatchUi.KEY_ENTER && start();
    }

    // START opens the focused button on the settings page and the log on the drinks page,
    // and in a demo it steps the fake light level elsewhere. Hold UP opens the settings from any page.
    private function start() as Boolean {
        if (_view.page == _view.SETTINGS_PAGE) {
            if (_view.focus == 0) {
                SettingsDelegate.open(_model);
            } else {
                var setup = new SetupView();
                WatchUi.pushView(setup, new SetupDelegate(setup, _model, true), WatchUi.SLIDE_LEFT);
            }
            return true;
        }
        if (_view.page == _view.DRINKS_PAGE) {
            var log = new StyledMenu("Log a drink");
            log.addItem(new StyledItem("Coffee", "Add one", :coffee));
            log.addItem(new StyledItem("Water", "Add one", :water));
            log.addItem(new StyledItem("Coffee", "Take one off", :lessCoffee));
            log.addItem(new StyledItem("Water", "Take one off", :lessWater));
            WatchUi.pushView(log, new SettingsDelegate(_model, null), WatchUi.SLIDE_LEFT);
            return true;
        }
        if (_model.DEMO) {
            _model.cycleDemo();
            WatchUi.requestUpdate();
        }
        return true;
    }

    // BACK asks before leaving, and is also where the day can be reset.
    function onBack() as Boolean {
        var menu = new StyledMenu("Session");
        menu.addItem(new StyledItem("Keep going", null, :keep));
        menu.addItem(new StyledItem("Reset today", "Light, drinks and stress", :clear));
        menu.addItem(new StyledItem("End session", "Save and exit", :exit));
        WatchUi.pushView(menu, new SettingsDelegate(_model, null), WatchUi.SLIDE_LEFT);
        return true;
    }

    function onMenu() as Boolean {
        SettingsDelegate.open(_model);
        return true;
    }

}
