package net.mahirsn.excalidrawie;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.os.SystemClock;
import android.util.Log;
import android.view.InputDevice;
import android.view.MotionEvent;
import android.webkit.WebView;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.Test;
import org.junit.runner.RunWith;

/** The pen's side button erases, in the real app and WebView. */
@RunWith(AndroidJUnit4.class)
public class PenButtonTest {

    private static final int BUTTON = MotionEvent.BUTTON_STYLUS_PRIMARY;
    private static final String COUNT =
        "(()=>{indexedDB.open('mms-documents').onsuccess=(e)=>{const db=e.target.result;" +
        "db.transaction('scenes').objectStore('scenes').getAll().onsuccess=(r)=>{db.close();" +
        "window.count_=r.target.result.reduce((n,s)=>n+s.elements.length,0)}};return String(window.count_)})()";

    private ActivityScenario<MainActivity> scenario;

    private String js(String code) throws Exception {
        AtomicReference<String> result = new AtomicReference<>();
        CountDownLatch done = new CountDownLatch(1);
        scenario.onActivity((activity) ->
            activity
                .getBridge()
                .getWebView()
                .evaluateJavascript(code, (value) -> {
                    result.set(value);
                    done.countDown();
                })
        );
        assertTrue("no answer to " + code, done.await(30, TimeUnit.SECONDS));
        return result.get().replace("\"", "");
    }

    private void waitFor(String code, String expected, int seconds) throws Exception {
        String last = null;
        for (int i = 0; i < seconds * 2; i++) {
            last = js(code);
            if (expected.equals(last)) {
                return;
            }
            Thread.sleep(500);
        }
        assertEquals(code, expected, last);
    }

    /** One pen event at a point given in CSS pixels; `past` skips the activity. */
    private void send(int action, long downTime, float x, float y, int buttons, boolean past) {
        scenario.onActivity((activity) -> {
            WebView web = activity.getBridge().getWebView();
            float density = activity.getResources().getDisplayMetrics().density;
            int[] at = new int[2];
            web.getLocationInWindow(at);
            MotionEvent.PointerProperties properties = new MotionEvent.PointerProperties();
            properties.id = 0;
            properties.toolType = MotionEvent.TOOL_TYPE_STYLUS;
            MotionEvent.PointerCoords coords = new MotionEvent.PointerCoords();
            coords.x = x * density + (past ? 0 : at[0]);
            coords.y = y * density + (past ? 0 : at[1]);
            coords.pressure = 0.5f;
            coords.size = 0.1f;
            MotionEvent event = MotionEvent.obtain(
                downTime,
                SystemClock.uptimeMillis(),
                action,
                1,
                new MotionEvent.PointerProperties[] { properties },
                new MotionEvent.PointerCoords[] { coords },
                0,
                buttons,
                1,
                1,
                0,
                0,
                InputDevice.SOURCE_STYLUS | InputDevice.SOURCE_TOUCHSCREEN,
                0
            );
            if (past) {
                web.dispatchTouchEvent(event);
            } else {
                activity.dispatchTouchEvent(event);
            }
            event.recycle();
        });
    }

    private void stroke(float x1, float y1, float x2, float y2, int buttons, boolean samsung, boolean past)
        throws Exception {
        int down = samsung ? 211 : MotionEvent.ACTION_DOWN;
        int up = samsung ? 212 : MotionEvent.ACTION_UP;
        int move = samsung ? 213 : MotionEvent.ACTION_MOVE;
        long start = SystemClock.uptimeMillis();
        send(down, start, x1, y1, buttons, past);
        for (int i = 1; i <= 15; i++) {
            Thread.sleep(20);
            send(move, start, x1 + ((x2 - x1) * i) / 15, y1 + ((y2 - y1) * i) / 15, buttons, past);
        }
        Thread.sleep(20);
        send(up, start, x2, y2, buttons, past);
        Thread.sleep(300);
    }

    @Test
    public void sideButtonErases() throws Exception {
        scenario = ActivityScenario.launch(MainActivity.class);
        waitFor("String(!!document.querySelector('[data-create]'))", "true", 120);
        js("document.querySelector('[data-create]').click()");
        waitFor("String(!!document.querySelector('[data-new=canvas]'))", "true", 10);
        js("document.querySelector('[data-new=canvas]').click()");
        waitFor("String(!!document.querySelector('canvas.interactive'))", "true", 60);
        Thread.sleep(3000);
        Log.i("PenButtonTest", js("navigator.userAgent"));
        js(
            "window.downs=0;addEventListener('pointerdown',()=>downs++,true);" +
                "document.dispatchEvent(new KeyboardEvent('keydown',{key:'p',code:'KeyP',bubbles:true}))"
        );
        Thread.sleep(500);

        // what went wrong before: the WebView swallows a pen with its button held
        stroke(150, 250, 150, 300, BUTTON, false, true);
        Log.i("PenButtonTest", "pointerdowns for a raw button touch: " + js("String(downs)"));

        stroke(80, 300, 280, 300, 0, false, false);
        waitFor(COUNT, "1", 10);
        stroke(80, 400, 280, 400, 0, false, false);
        waitFor(COUNT, "2", 10);

        stroke(180, 260, 180, 340, BUTTON, false, false);
        waitFor(COUNT, "1", 10);

        stroke(180, 360, 180, 440, 0, true, false);
        waitFor(COUNT, "0", 10);

        // back to the pen
        stroke(80, 300, 280, 300, 0, false, false);
        waitFor(COUNT, "1", 10);

        waitFor("String(navigator.serviceWorker.controller)", "null", 1);
    }
}
