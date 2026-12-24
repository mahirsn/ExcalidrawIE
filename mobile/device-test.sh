#!/bin/sh
# The tests on a device or emulator that is connected, with what the system
# logged. Android's web view asks Google Play services for fonts in its first
# seconds, and Android ends an app together with a provider it is using: when
# Play services restart just then, as they do on a new emulator, the tests
# run once more. Any other failure counts at once.
cd "$(dirname "$0")/android" || exit 1

run() {
  adb logcat -c
  ./gradlew --no-daemon :app:connectedDebugAndroidTest
}

run
code=$?
if [ $code != 0 ] && adb logcat -d -b all | grep -E "am_kill.*net\.mahirsn\.excalidrawie,.*depends on provider com\.google\.android\.gms"; then
  echo "== Play services restarted and took the app along: once more"
  run
  code=$?
fi

adb logcat -d -s PenButtonTest:I AppTest:I Capacitor:E TestRunner:I AndroidRuntime:E Capacitor/Console:E | tail -60
echo "== restarts"
adb logcat -d -b all | grep -E "wm_relaunch|Config changes|Relaunch" | tail -20 | cut -c1-400
if [ $code != 0 ]; then
  echo "== failures"
  adb logcat -d -s TestRunner:E | grep -vE "at (java|android|androidx|org\.junit|com\.android)\." | head -40
  echo "== system"
  adb logcat -d -b all | grep -iE "excalidrawie|F DEBUG|F libc|chromium|crash|lowmemory|killing|webview" | tail -150 | cut -c1-300
fi
exit $code
