import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

// Buttons for the first-run guide. Every answer is one of the settings,
// so the same values can be changed later from the settings menu.
class SetupDelegate extends WatchUi.BehaviorDelegate {

    private var _view as SetupView;
    private var _model as LightwellModel;
    private var _rerun as Boolean;   // opened from settings, so the app is already underneath

    function initialize(view as SetupView, model as LightwellModel, rerun as Boolean) {
        BehaviorDelegate.initialize();
        _view = view;
        _model = model;
        _rerun = rerun;
    }

    function onNextPage() as Boolean {
        _view.sel = (_view.sel + 1) % _view.count();
        WatchUi.requestUpdate();
        return true;
    }

    function onPreviousPage() as Boolean {
        var n = _view.count();
        _view.sel = (_view.sel + n - 1) % n;
        WatchUi.requestUpdate();
        return true;
    }

    // Tapping an answer picks it.
    function onTap(clickEvent as WatchUi.ClickEvent) as Boolean {
        var y = clickEvent.getCoordinates()[1];
        var top = _view.ROW_Y - _view.ROW_H / 2;
        if (_view.asking() && y >= top && y < top + _view.ROW_H * _view.count()) {
            _view.sel = (y - top) / _view.ROW_H;
        } else if (_view.asking()) {
            return true;   // a tap outside the answers picks nothing
        }
        return next();
    }

    // A tap comes here before onTap. Saying no passes a tap on to onTap and START on to onKey.
    function onSelect() as Boolean {
        return false;
    }

    function onKey(keyEvent as WatchUi.KeyEvent) as Boolean {
        return keyEvent.getKey() == WatchUi.KEY_ENTER && next();
    }

    private function next() as Boolean {
        var step = _view.step;
        if (_view.asking()) {
            Application.Storage.setValue(_view.KEYS[step - 1], _view.VALUES[step - 1][_view.sel]);
        } else if (step > 0) {
            finish();
            return true;
        }
        _view.step = step + 1;
        _view.sel = 0;
        WatchUi.requestUpdate();
        return true;
    }

    // BACK returns to the previous screen; on the welcome it leaves as usual.
    function onBack() as Boolean {
        if (_view.step == 0) {
            return false;
        }
        _view.step -= 1;
        _view.sel = 0;
        WatchUi.requestUpdate();
        return true;
    }

    private function finish() as Void {
        Application.Storage.setValue("setup", 1);
        _model.goalSecs = Day.goalSecs();
        if (_rerun) {
            WatchUi.popView(WatchUi.SLIDE_RIGHT);
        } else {
            var view = new LightwellView(_model);
            WatchUi.switchToView(view, new LightwellDelegate(view, _model), WatchUi.SLIDE_LEFT);
        }
        if (WatchUi has :showToast) {
            WatchUi.showToast((Day.goalSecs() / 60).format("%d") + " min a day", null);
        }
    }

}
