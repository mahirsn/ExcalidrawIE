package net.mahirsn.excalidrawie;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.os.SystemClock;
import android.util.Log;
import android.view.KeyEvent;
import androidx.test.core.app.ActivityScenario;
import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.InputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.After;
import org.junit.Test;
import org.junit.runner.RunWith;

/** Updating, saving files and opening a PDF, in the real app and WebView. */
@RunWith(AndroidJUnit4.class)
public class AppTest {

    /** one page saying "Page" */
    private static final String PDF =
        "JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5" +
        "cGUgL1BhZ2VzIC9Db3VudCAxIC9LaWRzIFszIDAgUl0gPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVu" +
        "dCAyIDAgUiAvTWVkaWFCb3ggWzAgMCA1OTUgODQyXSAvQ29udGVudHMgNCAwIFIgL1Jlc291cmNlcyA8PCAvRm9udCA8PCAv" +
        "RiA1IDAgUiA+PiA+PiA+PgplbmRvYmoKNCAwIG9iago8PCAvTGVuZ3RoIDM0ID4+CnN0cmVhbQpCVCAvRiA0OCBUZiA2MCA3" +
        "MDAgVGQgKFBhZ2UpIFRqIEVUCmVuZHN0cmVhbQplbmRvYmoKNSAwIG9iago8PCAvVHlwZSAvRm9udCAvU3VidHlwZSAvVHlw" +
        "ZTEgL0Jhc2VGb250IC9IZWx2ZXRpY2EgPj4KZW5kb2JqCnhyZWYKMCA2CjAwMDAwMDAwMDAgNjU1MzUgZiAKMDAwMDAwMDAw" +
        "OSAwMDAwMCBuIAowMDAwMDAwMDU4IDAwMDAwIG4gCjAwMDAwMDAxMTUgMDAwMDAgbiAKMDAwMDAwMDI0MCAwMDAwMCBuIAow" +
        "MDAwMDAwMzI0IDAwMDAwIG4gCnRyYWlsZXIKPDwgL1NpemUgNiAvUm9vdCAxIDAgUiA+PgpzdGFydHhyZWYKMzk0CiUlRU9G" +
        "Cg==";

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

    private String waitFor(String code, int seconds) throws Exception {
        for (int i = 0; i < seconds * 2; i++) {
            String value = js(code);
            if (!value.isEmpty() && !"null".equals(value)) {
                return value;
            }
            Thread.sleep(500);
        }
        throw new AssertionError("nothing from " + code);
    }

    /** Makes a canvas, unless one is open already. */
    private void openCanvas() throws Exception {
        String canvas = "document.querySelector('canvas.interactive')";
        waitFor(canvas + "||document.querySelector('[data-create]')?'yes':''", 120);
        if ("no".equals(js(canvas + "?'yes':'no'"))) {
            js("document.querySelector('[data-create]').click()");
            waitFor("document.querySelector('[data-new=canvas]')?'yes':''", 10);
            js("document.querySelector('[data-new=canvas]').click()");
            waitFor(canvas + "?'yes':''", 60);
        }
        Thread.sleep(2000);
        waitFor("document.querySelector('.main-menu-trigger')?'yes':''", 60);
    }

    private void launch() throws Exception {
        scenario = ActivityScenario.launch(MainActivity.class);
        try {
            openCanvas();
        } catch (AssertionError e) {
            // Android starts the activity over once after the emulator's first
            // boot: a second failure is one of the app
            Log.i("AppTest", "opening again after: " + e.getMessage());
            openCanvas();
        }
        js(
            "window.seen=[];for(const k of ['log','warn','error']){const o=console[k];" +
                "console[k]=(...a)=>{seen.push(k+': '+a.map((x)=>x&&x.stack||String(x)).join(' '));o(...a)}};" +
                "addEventListener('unhandledrejection',(e)=>seen.push('rejected: '+(e.reason&&e.reason.stack||e.reason)));" +
                "window.frames_=0;(function f(){frames_++;requestAnimationFrame(f)})()"
        );
    }

    /** Leaves no drawing or settings to the next test. */
    @After
    public void clear() throws Exception {
        js("Storage.prototype.setItem=()=>{};localStorage.clear();indexedDB.deleteDatabase('mms-documents')");
        Thread.sleep(500);
        scenario.close();
    }

    private String state() throws Exception {
        String before = js("String(window.frames_)");
        Thread.sleep(1000);
        return (
            js("document.visibilityState+' focus='+document.hasFocus()+' p='+window.p+' r='+window.r") +
            " frames=" +
            before +
            ".." +
            js("String(window.frames_)") +
            " screen=" +
            js("(document.querySelector('.Modal')||document.body).innerText.slice(0,300)") +
            " console=" +
            js("(window.seen||['page reloaded']).join(' | ').slice(0,2500)")
        );
    }

    @Test
    public void updatesAndSaves() throws Exception {
        Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
        // stands in for Android's installer and its file picker
        IntentFilter installer = new IntentFilter(Intent.ACTION_VIEW);
        installer.addDataScheme("content");
        installer.addDataType("application/vnd.android.package-archive");
        Instrumentation.ActivityMonitor installs = instrumentation.addMonitor(installer, null, true);
        File saved = new File(instrumentation.getTargetContext().getFilesDir(), "saved.txt");
        saved.delete();
        Instrumentation.ActivityMonitor saves = new Instrumentation.ActivityMonitor() {
            @Override
            public Instrumentation.ActivityResult onStartActivity(Intent intent) {
                return Intent.ACTION_CREATE_DOCUMENT.equals(intent.getAction())
                    ? new Instrumentation.ActivityResult(Activity.RESULT_OK, new Intent().setData(Uri.fromFile(saved)))
                    : null;
            }
        };
        instrumentation.addMonitor(saves);

        launch();

        // this build is 0.0.1, so any release is newer
        try {
            waitFor("document.querySelector('.mms-update')?'yes':''", 45);
        } catch (AssertionError e) {
            throw new AssertionError("no notice; " + state());
        }
        js(
            "window.r='';window.p=0;Capacitor.addListener('MmsApp','progress',(d)=>{p=d.percent});" +
                "Capacitor.nativePromise('MmsApp','installUpdate',{}).then(()=>{r='opened'},(e)=>{r=e.message})"
        );
        try {
            assertEquals("opened", waitFor("r", 60));
        } catch (AssertionError e) {
            throw new AssertionError(e.getMessage() + "; " + state());
        }
        assertEquals("100", js("String(p)"));
        assertEquals(1, installs.getHits());

        js(
            "const a=document.createElement('a');a.download='a.txt';" +
                "a.href=URL.createObjectURL(new Blob(['x'.repeat(1000000)+'end'],{type:'text/plain'}));a.click()"
        );
        for (int i = 0; i < 40 && saved.length() != 1000003; i++) {
            Thread.sleep(500);
        }
        assertEquals(1000003, saved.length());
        try (InputStream in = new java.io.FileInputStream(saved)) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[8192];
            int count;
            while ((count = in.read(buffer)) > 0) {
                out.write(buffer, 0, count);
            }
            assertTrue(out.toString().endsWith("xend"));
        }

        // a frame like the simulations' has no way to the app
        js(
            "window.seen='';addEventListener('message',(e)=>{if(e.data&&e.data.probe)seen=e.data.probe});" +
                "const f=document.createElement('iframe');f.sandbox='allow-scripts';" +
                "f.srcdoc='<script>parent.postMessage({probe:typeof window.androidBridge+\"/\"+typeof window.Capacitor},\"*\")</'+'script>';" +
                "document.body.append(f)"
        );
        assertEquals("undefined/undefined", waitFor("seen", 20));
    }

    @Test
    public void sharesFiles() throws Exception {
        Instrumentation instrumentation = InstrumentationRegistry.getInstrumentation();
        AtomicReference<Intent> chooser = new AtomicReference<>();
        // stands in for Android's list of apps
        instrumentation.addMonitor(
            new Instrumentation.ActivityMonitor() {
                @Override
                public Instrumentation.ActivityResult onStartActivity(Intent intent) {
                    if (!Intent.ACTION_CHOOSER.equals(intent.getAction())) {
                        return null;
                    }
                    chooser.set(intent);
                    return new Instrumentation.ActivityResult(Activity.RESULT_OK, null);
                }
            }
        );
        launch();
        js(
            "window.r='';Capacitor.nativePromise('MmsApp','write',{data:btoa('%PDF-shared')})" +
                ".then(()=>Capacitor.nativePromise('MmsApp','share',{name:'../Ders: 1/2.pdf',type:'application/pdf'}))" +
                ".then(()=>{r='offered'},(e)=>{r='failed '+e.message})"
        );
        assertEquals("offered", waitFor("r", 20));
        Intent sent = chooser.get().getParcelableExtra(Intent.EXTRA_INTENT);
        assertEquals("application/pdf", sent.getType());
        Uri uri = sent.getParcelableExtra(Intent.EXTRA_STREAM);
        assertEquals("content", uri.getScheme());
        assertEquals(".._Ders_ 1_2.pdf", uri.getLastPathSegment());
        try (InputStream in = instrumentation.getTargetContext().getContentResolver().openInputStream(uri)) {
            byte[] buffer = new byte[64];
            assertEquals("%PDF-shared", new String(buffer, 0, in.read(buffer)));
        }
    }

    /** The WebView may refuse the clipboard; what was copied in the app is pasted all the same. */
    @Test
    public void pastesWhatWasCopied() throws Exception {
        launch();
        js(
            "window.r='';window.own='';Clipboard.prototype.readText.call(navigator.clipboard)" +
                ".then(()=>{own='allowed'},(e)=>{own=e.name})"
        );
        Log.i("AppTest", "the WebView's own clipboard: " + waitFor("own", 20));
        js(
            "navigator.clipboard.writeText('copied ink').catch(()=>{}).then(()=>navigator.clipboard.readText())" +
                ".then((t)=>{r=t},(e)=>{r='refused '+e.name})"
        );
        assertEquals("copied ink", waitFor("r", 20));
    }

    /** A finger on an empty spot: the web view skips pages nobody has touched on the way back. */
    private void touch() throws Exception {
        long time = android.os.SystemClock.uptimeMillis();
        for (int action : new int[] { android.view.MotionEvent.ACTION_DOWN, android.view.MotionEvent.ACTION_UP }) {
            // to the app itself: a window of the system may lie over it
            scenario.onActivity((activity) -> {
                android.view.View all = activity.getWindow().getDecorView();
                android.view.MotionEvent event = android.view.MotionEvent.obtain(
                    time,
                    android.os.SystemClock.uptimeMillis(),
                    action,
                    all.getWidth() * 0.15f,
                    all.getHeight() * 0.2f,
                    0
                );
                event.setSource(android.view.InputDevice.SOURCE_TOUCHSCREEN);
                activity.dispatchTouchEvent(event);
                event.recycle();
            });
            Thread.sleep(80);
        }
        Thread.sleep(500);
    }

    private void goBack() throws Exception {
        Log.i("AppTest", "back from " + js("location.pathname+' '+JSON.stringify(history.state)+' '+history.length"));
        scenario.onActivity((activity) -> activity.getOnBackPressedDispatcher().onBackPressed());
    }

    private boolean showsBar() {
        return showsBar(android.view.WindowInsets.Type.navigationBars());
    }

    private boolean showsBar(int type) {
        boolean[] shown = new boolean[1];
        scenario.onActivity(
            (activity) ->
                shown[0] = activity
                    .getWindow()
                    .getDecorView()
                    .getRootWindowInsets()
                    .isVisible(type)
        );
        return shown[0];
    }

    /** A gesture of an S Pen, as Samsung's service sends it: see remote_actions.xml. */
    private void penAction(int key) throws Exception {
        long now = SystemClock.uptimeMillis();
        int meta = KeyEvent.META_CTRL_ON | KeyEvent.META_CTRL_LEFT_ON | KeyEvent.META_SHIFT_ON | KeyEvent.META_SHIFT_LEFT_ON;
        for (int action : new int[] { KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP }) {
            KeyEvent event = new KeyEvent(now, now, action, key, 0, meta);
            scenario.onActivity((activity) -> activity.dispatchKeyEvent(event));
        }
        Thread.sleep(500);
    }

    @Test
    public void hearsThePenFromAfar() throws Exception {
        String tool = "(document.querySelector('.App-toolbar [aria-pressed=true]:not([data-testid=toolbar-lock])')||{dataset:{}}).dataset.testid||''";
        launch();
        penAction(KeyEvent.KEYCODE_F1);
        assertEquals("the button takes a pen", "toolbar-freedraw", js(tool));
        penAction(KeyEvent.KEYCODE_F9);
        assertEquals("and another the eraser", "toolbar-eraser", js(tool));
        penAction(KeyEvent.KEYCODE_F9);
        assertEquals("and back", "toolbar-freedraw", js(tool));
    }

    @Test
    public void givesTheWholeScreen() throws Exception {
        int status = android.view.WindowInsets.Type.statusBars();
        String button = "document.querySelector('.mms-full-screen__leave')";
        launch();
        assertTrue("the clock is there by itself", showsBar(status));
        // a phone has it with the tools, a tablet in the corner
        js("(document.querySelector('.mms-full-screen-enter')||document.querySelector('.App-toolbar__extra-tools-trigger')).click()");
        String item = "[...document.querySelectorAll('.dropdown-menu-item')].find((item)=>/^(Tam ekran|Full screen)$/.test(item.textContent.trim()))";
        waitFor(button + "||" + item + "?'yes':''", 10);
        js("(" + item + ")?.click()");
        waitFor(button + "?'yes':''", 10);
        Thread.sleep(1000);
        assertTrue("it is gone on the full screen", !showsBar(status));
        js(button + ".click()");
        Thread.sleep(1000);
        assertTrue("and back after it", showsBar(status));
    }

    @Test
    public void holdsStillWhileWriting() throws Exception {
        String home = "document.querySelector('[data-create]')?'yes':''";
        launch();
        assertTrue("the bar is there by itself", showsBar());
        touch();
        goBack();
        waitFor(home, 20);
        js("document.querySelector('[data-tools]').click()");
        for (String name : new String[] { "gezinme|navigation", "iki kez|twice" }) {
            String row = "[...document.querySelectorAll('.mms-row')].find((row)=>/" + name + "/.test(row.textContent))";
            waitFor(row + "?'yes':''", 10);
            js(row + ".click()");
        }
        js("document.querySelector('.mms-sheet').dispatchEvent(new Event('cancel',{cancelable:true}))");
        Thread.sleep(500);
        openCanvas();
        assertTrue("the bar is hidden in a note", !showsBar());
        touch();
        goBack();
        Thread.sleep(1500);
        assertEquals("a step back stays", "yes", js("document.querySelector('canvas.interactive')?'yes':'no'"));
        Thread.sleep(2000);
        goBack();
        Thread.sleep(300);
        goBack();
        waitFor(home, 20);
        Thread.sleep(500);
        assertTrue("the bar is back", showsBar());
    }

    @Test
    public void opensPdf() throws Exception {
        launch();
        for (int i = 1; i <= 3; i++) {
            openPdf(i);
        }
    }

    /** A theme or a font size of the system must not start the note over. */
    @Test
    public void goesOnWhenTheSystemChanges() throws Exception {
        String overlay = "com.android.internal.display.cutout.emulation.corner";
        launch();
        js("window.same='yes'");
        String overlays = shell("cmd overlay list");
        assertTrue("there is a theme to change: " + overlays, overlays.contains(overlay));
        try {
            shell("cmd overlay enable --user 0 " + overlay);
            shell("settings put system font_scale 1.15");
            Thread.sleep(6000);
            assertEquals("the page is the same", "yes", js("window.same||'reloaded'"));
        } finally {
            shell("cmd overlay disable --user 0 " + overlay);
            shell("settings put system font_scale 1.0");
            Thread.sleep(3000);
        }
        assertEquals("and after changing back", "yes", js("window.same||'reloaded'"));
    }

    private static String shell(String command) throws Exception {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (
            InputStream in = new ParcelFileDescriptor.AutoCloseInputStream(
                InstrumentationRegistry.getInstrumentation().getUiAutomation().executeShellCommand(command)
            )
        ) {
            byte[] buffer = new byte[4096];
            for (int count; (count = in.read(buffer)) > 0; ) {
                out.write(buffer, 0, count);
            }
        }
        return out.toString("UTF-8");
    }

    /** how many pages the note has: only those in view are in the document */
    private static final String PAGES =
        "Number((document.querySelectorAll('.mms-page-pill button')[1]||{textContent:'/0'}).textContent.split('/')[1])";

    private void openPdf(int time) throws Exception {
        js("document.querySelector('.main-menu-trigger').click()");
        waitFor(
            "(()=>{const i=[...document.querySelectorAll('.dropdown-menu-item')].find(e=>/PDF/.test(e.textContent));" +
                "if(!i)return '';i.click();return 'yes'})()",
            20
        );
        waitFor("document.querySelector('.mms-pages-dialog input[data-open-pdf]')?'yes':''", 20);
        js(
            "{const input=document.querySelector('.mms-pages-dialog input[data-open-pdf]');const files=new DataTransfer();" +
                "files.items.add(new File([Uint8Array.from(atob('" +
                PDF +
                "'),(c)=>c.charCodeAt(0))],'a.pdf',{type:'application/pdf'}));" +
                "input.files=files.files;input.dispatchEvent(new Event('change',{bubbles:true}))}"
        );
        try {
            waitFor(
                PAGES + ">=" + time + "?'yes':''",
                45
            );
        } catch (AssertionError e) {
            throw new AssertionError("PDF " + time + " not opened; " + state());
        }
        try {
            waitFor("document.querySelector('.mms-page__pdf canvas')&&" + PAGES + "===" + time + "?'yes':''", 45);
        } catch (AssertionError e) {
            throw new AssertionError("PDF " + time + " has no pages; " + state());
        }
    }
}
