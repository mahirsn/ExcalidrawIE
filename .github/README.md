<h1 align="center">Excalidraw Interactive Educational</h1>

<p align="center">
  Draw it, then let it move: science simulations made of Excalidraw shapes.
</p>

<p align="center">
  <a href="https://draw.mahirsn.net"><b>Open in the browser</b></a> ·
  <a href="https://github.com/mahirsn/ExcalidrawIE/releases/latest"><b>Android app</b></a> ·
  <a href="../server/README.md#agents">MCP for AI agents</a>
</p>

<p align="center">
  <img src="assets/demos/draw.webp" alt="A slope, a ball and dominoes are drawn; the ball rolls down and knocks them over" width="820">
</p>

| Momentum | Buoyancy |
| :-: | :-: |
| <img src="assets/demos/cradle.webp" alt="Newton's cradle: the first ball hits, the last one swings out" width="400"> | <img src="assets/demos/density.webp" alt="Wood, ice and metal fall into a liquid whose density is raised" width="400"> |
| **Torque** | **Electricity** |
| <img src="assets/demos/torque.webp" alt="A beam with two weights leaves its balance when one gets heavier" width="400"> | <img src="assets/demos/electricity.webp" alt="Two lamps on a battery, switched on and off" width="400"> |
| **Magnetism** | **Waves** |
| <img src="assets/demos/magnetism.webp" alt="Compasses follow a magnet that is turned by hand" width="400"> | <img src="assets/demos/waves.webp" alt="Waves meet behind two slits" width="400"> |

The motion is calculated, not animated. Results are [checked against formulas](../docs/SCIENTIFIC_VALIDATION.md).

## Also in it

- Mechanics, gases, light, and step-by-step animations, with sliders, graphs and measuring tools
- Infinite canvases, notebooks and PDFs to write on, in folders
- Pens, highlighter and shape recognition for a stylus
- HTML and SVG simulations in a sandboxed frame
- Live collaboration

## Build

Node 22 and pnpm; for the APK also JDK 21 and Android SDK 36.

```sh
pnpm install
pnpm --dir excalidraw-app/pages install --ignore-workspace
pnpm --dir excalidraw-app exec vite build
pnpm --dir mobile install --ignore-workspace
pnpm --dir mobile exec cap sync android
cd mobile/android && ./gradlew assembleRelease
```

The code is in [`excalidraw-app`](../excalidraw-app), [`mobile`](../mobile) and [`server`](../server); [how it is built](../docs/ARCHITECTURE.md).

## License

[MIT](../LICENSE), as Excalidraw. An independent fork of [Excalidraw](https://github.com/excalidraw/excalidraw), not affiliated with it; the Excalidraw name and logo belong to Excalidraw.
