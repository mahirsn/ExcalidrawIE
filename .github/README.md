# mmsnotes

[Excalidraw](https://github.com/excalidraw/excalidraw) with interactive simulations on the canvas, for the web and Android.

- Insert HTML and SVG simulations from files, by pasting a whole HTML document onto the canvas, or from the samples
- Simulations run in a sandboxed frame with no network, no access to your drawings and no device permissions
- Everything else is Excalidraw as it is: this fork merges every upstream update

The simulation module lives in [`excalidraw-app/simulations`](../excalidraw-app/simulations) and the Android app in [`mobile`](../mobile).

## Build

Node 22 and pnpm. For the APK, JDK 21 and Android SDK 36.

```sh
pnpm install
pnpm --dir excalidraw-app exec vite build
pnpm --dir mobile install --ignore-workspace
pnpm --dir mobile exec cap sync android
cd mobile/android && ./gradlew assembleRelease
```

Excalidraw is released under the [MIT License](../LICENSE); so is this fork.
