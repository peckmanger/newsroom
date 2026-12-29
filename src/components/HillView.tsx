import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import type { Hill } from '../hillinfo';
import { buildModel, flight } from '../hills';

const VERT = `attribute vec3 p;attribute vec3 n;attribute vec4 c;uniform mat4 m;uniform vec3 eye;varying vec3 vn;varying vec4 vc;varying float fog;
void main(){gl_Position=m*vec4(p,1.);vn=n;vc=c;fog=clamp((distance(p,eye)-260.)/520.,0.,.55);}`;
const FRAG = `precision mediump float;varying vec3 vn;varying vec4 vc;varying float fog;uniform vec3 sky;
void main(){vec3 n=normalize(vn);if(!gl_FrontFacing)n=-n;float sun=max(dot(n,normalize(vec3(-.35,.62,.7))),0.);float up=.5+.5*n.y;
vec3 light=mix(vec3(.42,.5,.66),vec3(.66,.74,.88),up)+vec3(.62,.52,.4)*sun;vec3 col=vc.rgb*mix(light,vec3(1.05),vc.a);gl_FragColor=vec4(mix(col,sky,fog),1.);}`;

type M4 = number[];
const mul = (a: M4, b: M4): M4 => { const o: M4 = []; for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o.push(a[r] * b[c * 4] + a[r + 4] * b[c * 4 + 1] + a[r + 8] * b[c * 4 + 2] + a[r + 12] * b[c * 4 + 3]); return o; };
const norm = (v: number[]) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function camera(eye: number[], at: number[], aspect: number): M4 {
  const z = norm(eye.map((v, i) => v - at[i])), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  const view = [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1];
  const f = 1 / Math.tan(0.31), near = 20, far = 1500;
  return mul([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0], view);
}

const program = (gl: WebGLRenderingContext) => {
  const pr = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    gl.attachShader(pr, s);
  }
  gl.linkProgram(pr);
  return pr;
};

/** Thin flat band along a flight, so it shows from every side. */
const band = (line: [number, number][], col: number[]) => {
  const out: number[] = [];
  const push = (x: number, y: number, z: number) => out.push(x, y, z, 0, 1, 0, col[0], col[1], col[2], 1);
  for (let i = 1; i < line.length; i++) for (const [dy, dz] of [[0.55, 0], [0, 0.55]]) {
    const [a, b] = [line[i - 1], line[i]];
    push(a[0], a[1] + 1 - dy, -dz); push(a[0], a[1] + 1 + dy, dz); push(b[0], b[1] + 1 + dy, dz);
    push(a[0], a[1] + 1 - dy, -dz); push(b[0], b[1] + 1 + dy, dz); push(b[0], b[1] + 1 - dy, -dz);
  }
  return out;
};

/**
 * 3D view of a hill: turns slowly by itself, turns with the finger sideways (up and down still scrolls the page).
 * jump: metres of a flight to draw.
 */
export function HillView({ hill, jump, quiet }: { hill: Hill; jump?: number | null; quiet?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const labels = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const model = useMemo(() => buildModel(hill), [hill.id]);
  useEffect(() => {
    const c = canvas.current!;
    const gl = c.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: false });
    if (!gl) { setFailed(true); return; }
    const pr = program(gl);
    gl.useProgram(pr);
    const extra = jump ? new Float32Array(band(flight(model.profile, jump), [1, 0.62, 0.1])) : null;
    const all = new Float32Array(model.vertices.length + (extra?.length ?? 0));
    all.set(model.vertices);
    if (extra) all.set(extra, model.vertices.length);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW);
    for (const [name, size, off] of [['p', 3, 0], ['n', 3, 12], ['c', 4, 24]] as const) {
      const l = gl.getAttribLocation(pr, name);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, size, gl.FLOAT, false, 40, off);
    }
    gl.enable(gl.DEPTH_TEST);
    const sky = [0.72, 0.84, 0.95];
    gl.clearColor(0, 0, 0, 0);
    gl.uniform3fv(gl.getUniformLocation(pr, 'sky'), sky);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let angle = 0.92, tilt = 0.3, sway = 0, raf = 0, last = 0, dragging = false, visible = true, dirty = true;
    const marks: [string, number, number, number][] = [
      ['k', ...point(hill.k)], ['hs', ...point(hill.hs)]
    ];
    function point(m: number): [number, number, number] { const [x, y] = model.profile.at(m); return [x, y + 3, 16]; }
    const draw = () => {
      const dpr = Math.min(2, devicePixelRatio || 1), w = c.clientWidth, h = c.clientHeight;
      if (!w || !h) return;
      if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
      gl.viewport(0, 0, c.width, c.height);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const a = angle + Math.sin(sway) * 0.35, dist = model.radius * (w / h < 1.25 ? 2.6 : 2.1);
      const eye = [model.centre[0] + Math.cos(a) * Math.cos(tilt) * dist, model.centre[1] + Math.sin(tilt) * dist, model.centre[2] + Math.sin(a) * Math.cos(tilt) * dist];
      const m = camera(eye, model.centre, w / h);
      gl.uniformMatrix4fv(gl.getUniformLocation(pr, 'm'), false, m);
      gl.uniform3fv(gl.getUniformLocation(pr, 'eye'), eye);
      gl.drawArrays(gl.TRIANGLES, 0, all.length / 10);
      for (const [id, x, y, z] of marks) {
        const el = labels.current?.querySelector<HTMLElement>(`[data-mark="${id}"]`);
        const q = [0, 1, 3].map((r) => m[r] * x + m[r + 4] * y + m[r + 8] * z + m[r + 12]);
        if (el) el.style.transform = `translate(${((q[0] / q[2] + 1) / 2) * w}px, ${((1 - q[1] / q[2]) / 2) * h}px)`;
      }
    };
    const loop = (t: number) => {
      raf = requestAnimationFrame(loop);
      if (!visible) { last = t; return; }
      const dt = Math.min(60, t - last);
      if (!still && !dragging) { if (dt < 30 && !dirty) return; sway += dt * 0.00022; dirty = true; }
      last = t;
      if (dirty) { draw(); dirty = false; }
    };
    raf = requestAnimationFrame(loop);
    const seen = new IntersectionObserver((e) => { visible = e[0].isIntersecting; dirty = true; });
    seen.observe(c);
    const size = new ResizeObserver(() => { dirty = true; });
    size.observe(c);
    let px = 0, py = 0;
    const down = (e: PointerEvent) => { dragging = true; angle += Math.sin(sway) * 0.35; sway = 0; px = e.clientX; py = e.clientY; c.setPointerCapture(e.pointerId); };
    const move = (e: PointerEvent) => {
      if (!dragging) return;
      angle += (e.clientX - px) * 0.008;
      if (e.pointerType === 'mouse') tilt = Math.max(0.06, Math.min(1.1, tilt + (e.clientY - py) * 0.005));
      px = e.clientX; py = e.clientY; dirty = true;
    };
    const up = () => { dragging = false; };
    if (!quiet) c.addEventListener('pointerdown', down); c.addEventListener('pointermove', move); c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
    return () => {
      cancelAnimationFrame(raf); seen.disconnect(); size.disconnect();
      c.removeEventListener('pointerdown', down); c.removeEventListener('pointermove', move); c.removeEventListener('pointerup', up); c.removeEventListener('pointercancel', up);
      gl.deleteBuffer(buf); gl.deleteProgram(pr);
    };
  }, [model, jump]);
  if (failed) return <HillSide hill={hill} />;
  return (
    <div class="hill-view">
      <canvas ref={canvas} role="img" aria-label={`3D-Modell der Schanze in ${hill.place}`} />
      <div ref={labels} class="hill-labels" aria-hidden="true"><span data-mark="k"><i class="is-k">K {hill.k}</i></span><span data-mark="hs"><i class="is-hs">HS {hill.hs}</i></span></div>
    </div>
  );
}

/** Side view drawn as a line, where 3D is not available. */
export function HillSide({ hill }: { hill: Hill }) {
  const p = useMemo(() => buildModel(hill).profile, [hill.id]);
  const line = [...p.inrun, ...p.landing];
  const x0 = line[0][0], x1 = line[line.length - 1][0], y1 = line[0][1];
  const d = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${(x - x0).toFixed(1)},${(y1 - y).toFixed(1)}`).join('');
  return (
    <svg class="hill-side" viewBox={`-6 -10 ${x1 - x0 + 12} ${y1 - p.bottom + 24}`} role="img" aria-label={`Seitenansicht der Schanze in ${hill.place}`}>
      <path d={d(p.inrun)} /><path d={d(p.landing)} />
    </svg>
  );
}
