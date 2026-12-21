package net.mahirsn.mmsnotes;

import android.os.Bundle;
import android.view.MotionEvent;
import android.webkit.JavascriptInterface;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    // Samsung sends its own action codes while the S Pen button is held
    private static final int SPEN_DOWN = 211;
    private static final int SPEN_UP = 212;
    private static final int SPEN_MOVE = 213;
    private static final int SPEN_CANCEL = 214;

    private static final int PEN_BUTTONS =
        MotionEvent.BUTTON_STYLUS_PRIMARY |
        MotionEvent.BUTTON_STYLUS_SECONDARY |
        MotionEvent.BUTTON_SECONDARY |
        MotionEvent.BUTTON_TERTIARY;

    /** Whether the pen last touched the screen with its button held. */
    private volatile boolean penErasing = false;

    /** Read by excalidraw-app/penButton.ts. Any frame can call it, so it only ever tells this. */
    private class PenBridge {

        @JavascriptInterface
        public boolean isErasing() {
            return penErasing;
        }
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (bridge != null) {
            bridge.getWebView().addJavascriptInterface(new PenBridge(), "mmsnotesPen");
        }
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
        if (action == MotionEvent.ACTION_DOWN || action == MotionEvent.ACTION_POINTER_DOWN) {
            int tool = event.getToolType(event.getActionIndex());
            if (tool == MotionEvent.TOOL_TYPE_STYLUS || tool == MotionEvent.TOOL_TYPE_ERASER) {
                penErasing =
                    raw == SPEN_DOWN || tool == MotionEvent.TOOL_TYPE_ERASER || (event.getButtonState() & PEN_BUTTONS) != 0;
            }
        }
        return super.dispatchTouchEvent(event);
    }
}
