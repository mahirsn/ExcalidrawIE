# mmscalidraw

[Excalidraw](https://github.com/excalidraw/excalidraw) with interactive simulations on the canvas, for the [web](https://draw.mahirsn.net) and Android.

- Keep many documents, in folders, on your device only: infinite canvases, notebooks and PDFs, saved as you draw, with backups to a file
- Insert HTML and SVG simulations from files, by pasting a whole HTML document onto the canvas, or from the samples
- Use them with the interaction mode next to the hand tool, write on top of them, stop and start each one
- Write on pages instead of the infinite canvas: plain, ruled, grid or dotted paper; open a PDF and write on it, save the pages as a PDF
- Ballpoint, fountain pen, pencil, brush and highlighter, each with its own colour and width, and favorites
- Hold the pen still at the end of a stroke to turn it into a line, arrow, rectangle, circle, ellipse or polygon
- Hold the pen's side button to erase
- Live collaboration and its encrypted storage run on our own server
- AI agents work on the drawing too, over [MCP](../server/README.md#agents): menu, Agents
- The Android app tells when a new version is out and updates itself
- Simulations run in a sandboxed frame with no network, no access to your drawings and no device permissions
- Everything else is Excalidraw as it is: this fork merges every upstream update

The additions are modules in `excalidraw-app`: [`documents`](../excalidraw-app/documents), [`simulations`](../excalidraw-app/simulations), [`pages`](../excalidraw-app/pages), [`pens`](../excalidraw-app/pens), [`shapes`](../excalidraw-app/shapes), [`update`](../excalidraw-app/update), [`room`](../excalidraw-app/room) and [`agents`](../excalidraw-app/agents), put together in [`modules.tsx`](../excalidraw-app/modules.tsx). The Android app is in [`mobile`](../mobile), the site's server setup in [`server`](../server).

## Build

Node 22 and pnpm. For the APK, JDK 21 and Android SDK 36.

```sh
pnpm install
pnpm --dir excalidraw-app/pages install --ignore-workspace
pnpm --dir excalidraw-app exec vite build
pnpm --dir mobile install --ignore-workspace
pnpm --dir mobile exec cap sync android
cd mobile/android && ./gradlew assembleRelease
```

Excalidraw is released under the [MIT License](../LICENSE); so is this fork. The Excalidraw name and logo belong to Excalidraw; this fork is not affiliated with it.
