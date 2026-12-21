/**
 * Built-in sample simulations, bundled with the app (they work offline and
 * run in the same sandbox as imported ones). Original, written for mmsnotes.
 */
import type { SimulationData } from "./model";

const sim = (
  title: string,
  source: string,
  format: SimulationData["format"] = "html",
): SimulationData => ({ kind: "simulation", v: 1, title, format, source });

const BASE_CSS = `
  html,body{margin:0;height:100%;font:13px system-ui,sans-serif;color:#23211d;background:transparent}
  body{display:flex;flex-direction:column}
  canvas{flex:1;min-height:0;width:100%;display:block;touch-action:none}
  .bar{display:flex;gap:10px;align-items:center;padding:6px 10px;flex-wrap:wrap}
  input[type=range]{flex:1;min-width:90px}
  button{font:inherit;padding:4px 10px;border:1px solid #ccc;border-radius:999px;background:#fff}
`;

export const PENDULUM = sim(
  "Basit sarkaç",
  `<!doctype html><html><head><meta charset="utf-8"><title>Basit sarkaç</title>
<style>${BASE_CSS}</style></head><body>
<canvas id="c"></canvas>
<div class="bar">
  <label>Uzunluk <input id="len" type="range" min="0.3" max="2" step="0.05" value="1"></label>
  <label>Sürtünme <input id="damp" type="range" min="0" max="0.6" step="0.01" value="0.05"></label>
  <span id="period"></span>
</div>
<script>
const c=document.getElementById("c"),x=c.getContext("2d");
const len=document.getElementById("len"),damp=document.getElementById("damp"),out=document.getElementById("period");
let th=0.9,w=0,drag=false,last=performance.now();
function size(){const r=c.getBoundingClientRect(),d=devicePixelRatio||1;c.width=Math.max(1,r.width*d);c.height=Math.max(1,r.height*d);x.setTransform(d,0,0,d,0,0)}
addEventListener("resize",size);size();
function geom(){const r=c.getBoundingClientRect(),L=+len.value;const px=Math.min(r.height*0.8,r.width*0.45)/2*L;return{r,ox:r.width/2,oy:16,px}}
c.addEventListener("pointerdown",e=>{drag=true;c.setPointerCapture(e.pointerId);move(e)});
c.addEventListener("pointermove",e=>drag&&move(e));
c.addEventListener("pointerup",()=>{drag=false;w=0});
function move(e){const{ox,oy,r}=geom();th=Math.atan2(e.clientX-r.left-ox,e.clientY-r.top-oy)}
function step(t){const dt=Math.min(0.05,(t-last)/1000);last=t;const L=+len.value,g=9.81;
 if(!drag){w+=(-g/L*Math.sin(th)-(+damp.value)*w)*dt;th+=w*dt}
 out.textContent="T ≈ "+(2*Math.PI*Math.sqrt(L/g)).toFixed(2)+" s";
 const{r,ox,oy,px}=geom();x.clearRect(0,0,r.width,r.height);
 const bx=ox+px*Math.sin(th),by=oy+px*Math.cos(th);
 x.strokeStyle="#bbb";x.setLineDash([4,4]);x.beginPath();x.moveTo(ox,oy);x.lineTo(ox,oy+px);x.stroke();x.setLineDash([]);
 x.strokeStyle="#23211d";x.lineWidth=2;x.beginPath();x.moveTo(ox,oy);x.lineTo(bx,by);x.stroke();
 x.fillStyle="#2f6f62";x.beginPath();x.arc(bx,by,14,0,7);x.fill();
 requestAnimationFrame(step)}
requestAnimationFrame(step);
</script></body></html>`,
);

export const WAVES = sim(
  "Dalgaların toplamı",
  `<!doctype html><html><head><meta charset="utf-8"><title>Dalgaların toplamı</title>
<style>${BASE_CSS}</style></head><body>
<canvas id="c"></canvas>
<div class="bar">
  <label>f₁ <input id="f1" type="range" min="1" max="8" step="0.5" value="2"></label>
  <label>f₂ <input id="f2" type="range" min="1" max="8" step="0.5" value="3"></label>
  <button id="run">Durdur</button>
</div>
<script>
const c=document.getElementById("c"),x=c.getContext("2d"),f1=document.getElementById("f1"),f2=document.getElementById("f2"),run=document.getElementById("run");
let on=true,t=0,last=performance.now();
run.onclick=()=>{on=!on;run.textContent=on?"Durdur":"Başlat"};
function size(){const r=c.getBoundingClientRect(),d=devicePixelRatio||1;c.width=Math.max(1,r.width*d);c.height=Math.max(1,r.height*d);x.setTransform(d,0,0,d,0,0)}
addEventListener("resize",size);size();
function wave(r,y0,amp,fn,color,lw){x.strokeStyle=color;x.lineWidth=lw;x.beginPath();for(let i=0;i<=r.width;i+=2){const y=y0-amp*fn(i/r.width);i?x.lineTo(i,y):x.moveTo(i,y)}x.stroke()}
function frame(now){if(on)t+=(now-last)/1000;last=now;const r=c.getBoundingClientRect();x.clearRect(0,0,r.width,r.height);
 const a=+f1.value,b=+f2.value,h=r.height,A=h/10;
 const s1=u=>Math.sin(2*Math.PI*(a*u-t*0.5)),s2=u=>Math.sin(2*Math.PI*(b*u-t*0.5));
 wave(r,h*0.2,A,s1,"#1c5fd1",1.5);wave(r,h*0.45,A,s2,"#c92a2a",1.5);wave(r,h*0.75,A,u=>s1(u)+s2(u),"#23211d",2.5);
 requestAnimationFrame(frame)}
requestAnimationFrame(frame);
</script></body></html>`,
);

export const RIGHT_TRIANGLE = sim(
  "Dik üçgen",
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 240">
  <title>Dik üçgen</title>
  <polygon points="40,200 280,200 40,40" fill="#dcece7" stroke="#2f6f62" stroke-width="3"/>
  <rect x="40" y="184" width="16" height="16" fill="none" stroke="#2f6f62" stroke-width="2"/>
  <text x="160" y="224" text-anchor="middle" font-family="system-ui" font-size="18">a</text>
  <text x="22" y="126" text-anchor="middle" font-family="system-ui" font-size="18">b</text>
  <text x="172" y="112" font-family="system-ui" font-size="18">c</text>
  <text x="196" y="40" font-family="system-ui" font-size="16" fill="#6b665d">a² + b² = c²</text>
</svg>`,
  "svg",
);

export const SAMPLES: SimulationData[] = [PENDULUM, WAVES, RIGHT_TRIANGLE];
