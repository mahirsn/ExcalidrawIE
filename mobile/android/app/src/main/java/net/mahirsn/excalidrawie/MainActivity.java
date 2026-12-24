package net.mahirsn.excalidrawie;

import android.os.Bundle;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.webkit.JavascriptInterface;
import android.widget.Toast;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;
import java.io.File;

public class MainActivity extends BridgeActivity {

    // some Samsung devices send their own action codes while the S Pen button is held
    private static final int SPEN_DOWN = 211;
    private static final int SPEN_UP = 212;
    private static final int SPEN_MOVE = 213;
    private static final int SPEN_CANCEL = 214;

    private static final int PEN_BUTTONS =
        MotionEvent.BUTTON_STYLUS_PRIMARY |
        MotionEvent.BUTTON_STYLUS_SECONDARY |
        MotionEvent.BUTTON_SECONDARY |
        MotionEvent.BUTTON_TERTIARY;

    /** Ctrl+Shift+F1 and on, see res/xml/remote_actions.xml. */
    private static final String[] PEN_ACTIONS = {
        "nextPen",
        "previousPen",
        "previousPage",
        "nextPage",
        "undo",
        "redo",
        "zoomIn",
        "zoomOut",
        "eraser",
    };

    /** How long a button seen on the hovering pen counts for the touch that follows. */
    private static final long HOVER_MS = 300;

    /** Whether the pen last touched the screen with its button held. */
    private volatile boolean penErasing = false;

    private long buttonHoverTime = -HOVER_MS;

    /** Two steps back within this time leave a note that asks. */
    private static final long BACK_MS = 2500;

    private boolean hideBar = false;
    /** What to say at the first step back out of a note; empty: go at once. */
    private String askAgain = "";
    private long backTime = -BACK_MS;
    private boolean fullScreen;

    void setWriting(boolean hideBar, String askAgain) {
        this.askAgain = askAgain;
        backTime = -BACK_MS;
        if (this.hideBar != hideBar) {
            this.hideBar = hideBar;
            showBar();
        }
    }

    void setFullScreen(boolean full) {
        fullScreen = full;
        showBar();
    }

    private void showBar() {
        WindowInsetsControllerCompat bars = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        if (hideBar || fullScreen) {
            bars.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        }
        showBar(bars, WindowInsetsCompat.Type.navigationBars(), !hideBar);
        showBar(bars, WindowInsetsCompat.Type.statusBars(), !fullScreen);
    }

    private static void showBar(WindowInsetsControllerCompat bars, int type, boolean show) {
        if (show) {
            bars.show(type);
        } else {
            bars.hide(type);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        // Android brings it back with a keyboard or another window
        if (hasFocus && (hideBar || fullScreen)) {
            showBar();
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        int action = event.getKeyCode() - KeyEvent.KEYCODE_F1;
        if (action < 0 || action >= PEN_ACTIONS.length || !event.isCtrlPressed() || !event.isShiftPressed()) {
            return super.dispatchKeyEvent(event);
        }
        PluginHandle plugin = getBridge() == null ? null : getBridge().getPlugin("MmsApp");
        if (event.getAction() == KeyEvent.ACTION_DOWN && plugin != null) {
            ((MmsAppPlugin) plugin.getInstance()).tellPenAction(PEN_ACTIONS[action]);
        }
        return true;
    }

    /** Read by excalidraw-app/penButton.ts. Any frame can call it, so it only ever tells this. */
    private class PenBridge {

        @JavascriptInterface
        public boolean isErasing() {
            return penErasing;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // The web app's offline cache would keep showing the previous version
        // after an update; the files are in the APK, so it isn't needed.
        delete(new File(getDataDir(), "app_webview/Default/Service Worker"));
        delete(new File(getDataDir(), "app_webview/Service Worker"));
        registerPlugin(MmsAppPlugin.class);
        super.onCreate(savedInstanceState);
        if (bridge != null) {
            bridge.getWebView().addJavascriptInterface(new PenBridge(), "mmsnotesPen");
        }
        // back leads from a note to all notes, and from there out of the app,
        // which stays as it is for the next time
        getOnBackPressedDispatcher().addCallback(
            this,
            new OnBackPressedCallback(true) {
                @Override
                public void handleOnBackPressed() {
                    if (bridge == null) {
                        moveTaskToBack(true);
                        return;
                    }
                    // a menu or full screen goes first
                    bridge
                        .getWebView()
                        .evaluateJavascript(
                            "!!(window.mmsBack&&window.mmsBack())",
                            (closed) -> {
                                if (!"true".equals(closed)) {
                                    leave();
                                }
                            }
                        );
                }

                private void leave() {
                    if (bridge != null && bridge.getWebView().canGoBack()) {
                        long now = SystemClock.uptimeMillis();
                        if (!askAgain.isEmpty() && now - backTime > BACK_MS) {
                            backTime = now;
                            Toast.makeText(MainActivity.this, askAgain, Toast.LENGTH_SHORT).show();
                            return;
                        }
                        bridge.getWebView().goBack();
                    } else {
                        moveTaskToBack(true);
                    }
                }
            }
        );
    }

    private static void delete(File file) {
        File[] children = file.listFiles();
        if (children != null) {
            for (File child : children) {
                delete(child);
            }
        }
        file.delete();
    }

    private static boolean isPen(MotionEvent event, int index) {
        int tool = event.getToolType(index);
        return tool == MotionEvent.TOOL_TYPE_STYLUS || tool == MotionEvent.TOOL_TYPE_ERASER;
    }

    private static boolean isSpenAction(int action) {
        return action >= SPEN_DOWN && action <= SPEN_CANCEL;
    }

    @Override
    public boolean dispatchGenericMotionEvent(MotionEvent event) {
        if (isPen(event, 0)) {
            if (isSpenAction(event.getActionMasked())) {
                return dispatchTouchEvent(event);
            }
            if ((event.getButtonState() & PEN_BUTTONS) != 0) {
                buttonHoverTime = SystemClock.uptimeMillis();
            } else if (event.getActionMasked() != MotionEvent.ACTION_HOVER_EXIT) {
                buttonHoverTime = -HOVER_MS;
            }
        }
        return super.dispatchGenericMotionEvent(event);
    }

    @Override
    public boolean dispatchTouchEvent(MotionEvent event) {
        int raw = event.getActionMasked();
        switch (raw) {
            case SPEN_DOWN:
                event.setAction(MotionEvent.ACTION_DOWN);
                break;
            case SPEN_UP:
                event.setAction(MotionEvent.ACTION_UP);
                break;
            case SPEN_MOVE:
                event.setAction(MotionEvent.ACTION_MOVE);
                break;
            case SPEN_CANCEL:
                event.setAction(MotionEvent.ACTION_CANCEL);
                break;
        }

        int action = event.getActionMasked();
        int index = event.getActionIndex();
        boolean down = action == MotionEvent.ACTION_DOWN || action == MotionEvent.ACTION_POINTER_DOWN;
        if (down && isPen(event, index)) {
            penErasing =
                raw == SPEN_DOWN ||
                event.getToolType(index) == MotionEvent.TOOL_TYPE_ERASER ||
                (event.getButtonState() & PEN_BUTTONS) != 0 ||
                SystemClock.uptimeMillis() - buttonHoverTime < HOVER_MS;
        }

        // The WebView keeps a pen with its button held for selecting text and
        // tells the page nothing, so the page gets a plain pen touch.
        if (isPen(event, index) && (event.getButtonState() & PEN_BUTTONS) != 0) {
            MotionEvent plain = withoutButtons(event);
            try {
                return super.dispatchTouchEvent(plain);
            } finally {
                plain.recycle();
            }
        }
        return super.dispatchTouchEvent(event);
    }

    /** The same event, batched samples included, with no button pressed. */
    private static MotionEvent withoutButtons(MotionEvent event) {
        int pointers = event.getPointerCount();
        int history = event.getHistorySize();
        MotionEvent.PointerProperties[] properties = new MotionEvent.PointerProperties[pointers];
        for (int i = 0; i < pointers; i++) {
            properties[i] = new MotionEvent.PointerProperties();
            event.getPointerProperties(i, properties[i]);
        }
        MotionEvent plain = null;
        for (int h = 0; h <= history; h++) {
            MotionEvent.PointerCoords[] coords = new MotionEvent.PointerCoords[pointers];
            for (int i = 0; i < pointers; i++) {
                coords[i] = new MotionEvent.PointerCoords();
                if (h < history) {
                    event.getHistoricalPointerCoords(i, h, coords[i]);
                } else {
                    event.getPointerCoords(i, coords[i]);
                }
            }
            long time = h < history ? event.getHistoricalEventTime(h) : event.getEventTime();
            if (plain == null) {
                plain = MotionEvent.obtain(
                    event.getDownTime(),
                    time,
                    event.getAction(),
                    pointers,
                    properties,
                    coords,
                    event.getMetaState(),
                    0,
                    event.getXPrecision(),
                    event.getYPrecision(),
                    event.getDeviceId(),
                    event.getEdgeFlags(),
                    event.getSource(),
                    event.getFlags()
                );
            } else {
                plain.addBatch(time, coords, event.getMetaState());
            }
        }
        return plain;
    }
}
