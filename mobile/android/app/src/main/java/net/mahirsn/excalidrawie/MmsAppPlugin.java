package net.mahirsn.excalidrawie;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import androidx.core.content.FileProvider;
import androidx.core.content.pm.PackageInfoCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.atomic.AtomicBoolean;

/**
 * What the page asks of the app (excalidraw-app/native.ts): saving and sharing files, and
 * updating to the newest release. Where an update comes from is fixed here,
 * and Android only installs it if it is signed with the same key.
 */
@CapacitorPlugin(name = "MmsApp")
public class MmsAppPlugin extends Plugin {

    private static final String LATEST = "https://github.com/mahirsn/ExcalidrawIE/releases/latest";
    private static final String APK_URL = LATEST + "/download/ExcalidrawIE.apk";
    private static final String APK_TYPE = "application/vnd.android.package-archive";

    private final AtomicBoolean updating = new AtomicBoolean();

    @PluginMethod
    public void getInfo(PluginCall call) {
        try {
            JSObject result = new JSObject();
            result.put("version", installed().versionName);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("No version", e);
        }
    }

    /** Whether a note is open that wants the screen for itself (native.ts). */
    @PluginMethod
    public void setWriting(PluginCall call) {
        boolean hideBar = Boolean.TRUE.equals(call.getBoolean("hideBar", false));
        String askAgain = call.getString("askAgain", "");
        getActivity().runOnUiThread(() -> {
            ((MainActivity) getActivity()).setWriting(hideBar, askAgain);
            call.resolve();
        });
    }

    /** What an S Pen away from the screen asks for (native.ts). */
    void tellPenAction(String action) {
        JSObject data = new JSObject();
        data.put("action", action);
        notifyListeners("pen", data);
    }

    /** Whether the note has the whole screen (native.ts). */
    @PluginMethod
    public void setFullScreen(PluginCall call) {
        boolean full = Boolean.TRUE.equals(call.getBoolean("full", false));
        getActivity().runOnUiThread(() -> {
            ((MainActivity) getActivity()).setFullScreen(full);
            call.resolve();
        });
    }

    /** The newest release, from where its page redirects to: GitHub's API only answers 60 times an hour per address. */
    @PluginMethod
    public void getLatest(PluginCall call) {
        new Thread(() -> {
            try {
                String location = redirectOf(LATEST);
                // a renamed repository first sends to its new name
                for (int i = 0; i < 2 && location.endsWith("/releases/latest"); i++) {
                    location = redirectOf(location);
                }
                if (!location.contains("/tag/v")) {
                    throw new IOException("No release at " + location);
                }
                JSObject result = new JSObject();
                result.put("version", location.substring(location.lastIndexOf("/tag/v") + 6));
                call.resolve(result);
            } catch (Exception e) {
                call.reject("No answer: " + e.getMessage(), e);
            }
        }).start();
    }

    private static String redirectOf(String address) throws IOException {
        if (!address.startsWith("https://github.com/mahirsn/")) {
            throw new IOException("Not ours: " + address);
        }
        HttpURLConnection connection = (HttpURLConnection) new URL(address).openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setRequestMethod("HEAD");
            connection.setConnectTimeout(20000);
            connection.setReadTimeout(20000);
            String location = connection.getHeaderField("Location");
            if (location == null) {
                throw new IOException("HTTP " + connection.getResponseCode());
            }
            return location;
        } finally {
            connection.disconnect();
        }
    }

    @PluginMethod
    public void installUpdate(PluginCall call) {
        if (!updating.compareAndSet(false, true)) {
            call.reject("Already updating");
            return;
        }
        new Thread(() -> {
            try {
                File apk = download();
                PackageInfo update = getContext().getPackageManager().getPackageArchiveInfo(apk.getPath(), 0);
                if (
                    update == null ||
                    !getContext().getPackageName().equals(update.packageName) ||
                    PackageInfoCompat.getLongVersionCode(update) <= PackageInfoCompat.getLongVersionCode(installed())
                ) {
                    throw new IOException("Not an update of this app");
                }
                Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
                getActivity().startActivity(
                    new Intent(Intent.ACTION_VIEW)
                        .setDataAndType(uri, APK_TYPE)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                );
                call.resolve();
            } catch (Exception e) {
                call.reject("Update failed: " + e.getMessage(), e);
            } finally {
                updating.set(false);
            }
        }).start();
    }

    private PackageInfo installed() throws Exception {
        return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
    }

    private File download() throws IOException {
        File apk = new File(getContext().getCacheDir(), "update.apk");
        // GitHub redirects to its file server; Java follows as it is https too
        HttpURLConnection connection = (HttpURLConnection) new URL(APK_URL).openConnection();
        connection.setConnectTimeout(20000);
        connection.setReadTimeout(30000);
        try {
            if (connection.getResponseCode() != HttpURLConnection.HTTP_OK) {
                throw new IOException("HTTP " + connection.getResponseCode());
            }
            long size = connection.getContentLengthLong();
            long done = 0;
            int shown = -1;
            byte[] buffer = new byte[64 * 1024];
            try (InputStream in = connection.getInputStream(); OutputStream out = new FileOutputStream(apk)) {
                int count;
                while ((count = in.read(buffer)) > 0) {
                    out.write(buffer, 0, count);
                    done += count;
                    int percent = size > 0 ? (int) ((done * 100) / size) : 0;
                    if (percent != shown) {
                        shown = percent;
                        JSObject progress = new JSObject();
                        progress.put("percent", percent);
                        notifyListeners("progress", progress);
                    }
                }
            }
            if (size > 0 && done != size) {
                throw new IOException("Incomplete download");
            }
            return apk;
        } finally {
            connection.disconnect();
        }
    }

    /** The file being saved, until the user has chosen a place for it. */
    private File pending() {
        return new File(getContext().getCacheDir(), "save.tmp");
    }

    @PluginMethod
    public void write(PluginCall call) {
        boolean append = Boolean.TRUE.equals(call.getBoolean("append", false));
        try (OutputStream out = new FileOutputStream(pending(), append)) {
            out.write(Base64.decode(call.getString("data", ""), Base64.DEFAULT));
            call.resolve();
        } catch (Exception e) {
            call.reject("Not written", e);
        }
    }

    @PluginMethod
    public void save(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("type", "application/octet-stream"))
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "ExcalidrawIE"));
        startActivityForResult(call, intent, "onPlaceChosen");
    }

    /** Offers the file to other apps, which may read this one file only. */
    @PluginMethod
    public void share(PluginCall call) {
        try {
            String name = call.getString("name", "ExcalidrawIE").replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
            File folder = new File(getContext().getCacheDir(), "shared");
            // what was shared before has been read by now
            File[] old = folder.listFiles();
            if (old != null) {
                for (File file : old) {
                    file.delete();
                }
            }
            File file = new File(folder, name);
            folder.mkdirs();
            if (!file.getCanonicalFile().getParentFile().equals(folder.getCanonicalFile()) || !pending().renameTo(file)) {
                throw new IOException("Not moved");
            }
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
            Intent intent = new Intent(Intent.ACTION_SEND)
                .setType(call.getString("type", "application/octet-stream"))
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.setClipData(ClipData.newRawUri(name, uri));
            getActivity().startActivity(Intent.createChooser(intent, null));
            call.resolve();
        } catch (Exception e) {
            call.reject("Not shared", e);
        }
    }

    @ActivityCallback
    private void onPlaceChosen(PluginCall call, ActivityResult result) {
        if (call == null) {
            return;
        }
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            pending().delete();
            call.resolve();
            return;
        }
        Uri place = data.getData();
        new Thread(() -> {
            try (
                InputStream in = new FileInputStream(pending());
                OutputStream out = getContext().getContentResolver().openOutputStream(place, "wt")
            ) {
                byte[] buffer = new byte[64 * 1024];
                int count;
                while ((count = in.read(buffer)) > 0) {
                    out.write(buffer, 0, count);
                }
                call.resolve();
            } catch (Exception e) {
                call.reject("Not saved", e);
            } finally {
                pending().delete();
            }
        }).start();
    }
}
