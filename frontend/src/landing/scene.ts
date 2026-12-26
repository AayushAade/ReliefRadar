import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  ColorManagement,
  DataTexture,
  DataUtils,
  DoubleSide,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearSRGBColorSpace,
  LineSegments,
  Mesh,
  PerspectiveCamera,
  PlaneGeometry,
  Points,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
  type IUniform,
} from "three";
import { between, PINS, type Step } from "./journey";

/** One unit in the scene, in kilometres. India is about five units from north to south. */
const UNIT = 680;
/** Mountains are drawn 30 times taller than life, so they read at this scale. The page says so. */
const TALL = 30;
/** Land below this many metres is marked as low. */
const LOW = 20;

// Colours below are chosen as they should look on screen, so nothing converts them on the way.
ColorManagement.enabled = false;
const LON = (Math.cos((21.85 * Math.PI) / 180) * 111.32) / UNIT;
const LAT = 110.57 / UNIT;

interface Ground {
  west: number;
  south: number;
  east: number;
  north: number;
  width: number;
  height: number;
}

const TONES = { critical: "#ff4d5a", high: "#ff9f43", medium: "#38a9f5" };

export interface View {
  /** Position in the story, 0 at the hero. May run ahead of the picture, which follows smoothly. */
  progress: number;
  still: boolean;
}

export interface Relief {
  set: (v: Partial<View>) => void;
  resize: () => void;
  dispose: () => void;
}

/** Read the packed elevation texture exactly, with no colour management in the way. */
async function readGround(): Promise<{ meta: Ground; metres: Float32Array; edge: Float32Array; lines: Uint8Array }> {
  const [meta, blob] = await Promise.all([fetch("/geo/terrain.json").then((r) => r.json() as Promise<Ground>), fetch("/geo/terrain.webp").then((r) => r.blob())]);
  const bitmap = await createImageBitmap(blob, { colorSpaceConversion: "none", premultiplyAlpha: "none" });
  const canvas = document.createElement("canvas");
  canvas.width = meta.width;
  canvas.height = meta.height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const px = ctx.getImageData(0, 0, meta.width, meta.height).data;
  const n = meta.width * meta.height;
  const metres = new Float32Array(n);
  const edge = new Float32Array(n);
  const lines = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    // The top bit of the first byte marks a state border, the rest is height in half metres.
    metres[i] = ((px[i * 4]! & 127) * 256 + px[i * 4 + 1]!) / 2 - 100;
    lines[i] = px[i * 4]! >> 7;
    edge[i] = px[i * 4 + 2]! - 128;
  }
  return { meta, metres, edge, lines };
}

/** Average over a small square, one direction at a time, so ridges read as ridges and not as needles. */
function blur(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const mid = new Float32Array(src.length);
  const out = new Float32Array(src.length);
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += Math.max(0, src[y * w + Math.max(0, Math.min(w - 1, k))]!);
    for (let x = 0; x < w; x++) {
      mid[y * w + x] = sum / n;
      sum += Math.max(0, src[y * w + Math.min(w - 1, x + r + 1)]!) - Math.max(0, src[y * w + Math.max(0, x - r)]!);
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -r; k <= r; k++) sum += mid[Math.max(0, Math.min(h - 1, k)) * w + x]!;
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / n;
      sum += mid[Math.min(h - 1, y + r + 1) * w + x]! - mid[Math.max(0, y - r) * w + x]!;
    }
  }
  return out;
}

const noise = /* glsl */ `
  float hash(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
  float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
    return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
`;

export async function createRelief(
  canvas: HTMLCanvasElement,
  story: Step[],
  onReady: () => void,
  track?: (project: (lon: number, lat: number, lift: number) => { x: number; y: number }) => void,
): Promise<Relief> {
  const { meta, metres, edge, lines } = await readGround();
  const { width: W, height: H } = meta;
  const soft = blur(blur(metres, W, H, 2), W, H, 1);
  const mid = { lon: (meta.west + meta.east) / 2, lat: (meta.south + meta.north) / 2 };
  const X = (lon: number) => (lon - mid.lon) * LON;
  const Z = (lat: number) => (mid.lat - lat) * LAT;
  const up = (m: number) => (Math.max(0, m) / (UNIT * 1000)) * TALL;
  const height = (lon: number, lat: number) => {
    const c = Math.round(((lon - meta.west) / (meta.east - meta.west)) * (W - 1));
    const r = Math.round(((meta.north - lat) / (meta.north - meta.south)) * (H - 1));
    return soft[Math.max(0, Math.min(H - 1, r)) * W + Math.max(0, Math.min(W - 1, c))] ?? 0;
  };
  const inside = (lon: number, lat: number) => {
    const c = Math.round(((lon - meta.west) / (meta.east - meta.west)) * (W - 1));
    const r = Math.round(((meta.north - lat) / (meta.north - meta.south)) * (H - 1));
    return c >= 0 && r >= 0 && c < W && r < H && edge[r * W + c]! > 2;
  };

  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const camera = new PerspectiveCamera(34, 1, 0.05, 40);
  const u = {
    uTime: { value: 0 },
    uWater: { value: 0 },
    uSignals: { value: 0 },
    uSorted: { value: 0 },
    uMerged: { value: 0 },
    uTeams: { value: 0 },
    uRain: { value: 0 },
    uDpr: { value: 1 },
    uTall: { value: TALL / (UNIT * 1000) },
  } satisfies Record<string, IUniform>;

  // -- the land ---------------------------------------------------------------
  const packed = new Uint16Array(W * H * 4);
  for (let i = 0; i < W * H; i++) {
    packed[i * 4] = DataUtils.toHalfFloat(metres[i]!);
    packed[i * 4 + 1] = DataUtils.toHalfFloat(edge[i]!);
    packed[i * 4 + 2] = DataUtils.toHalfFloat(soft[i]!);
    packed[i * 4 + 3] = DataUtils.toHalfFloat(lines[i]!);
  }
  const ground = new DataTexture(packed, W, H, RGBAFormat, HalfFloatType);
  ground.minFilter = ground.magFilter = LinearFilter;
  ground.needsUpdate = true;

  const small = Math.min(innerWidth, innerHeight) < 600;
  const sx = small ? 230 : 400;
  const sz = small ? 256 : 444;
  const plane = new PlaneGeometry((meta.east - meta.west) * LON, (meta.north - meta.south) * LAT, sx, sz);
  plane.rotateX(-Math.PI / 2);
  const land = new Mesh(
    plane,
    new ShaderMaterial({
      transparent: true,
      uniforms: { ...u, uGround: { value: ground }, uTexel: { value: new Vector2(1 / W, 1 / H) }, uLow: { value: LOW } },
      vertexShader: /* glsl */ `
        uniform sampler2D uGround; uniform float uTall;
        varying vec2 vUv; varying vec3 vPos;
        void main(){
          vUv = vec2(uv.x, 1. - uv.y);
          vec3 g = texture2D(uGround, vUv).rgb;
          vec3 p = position;
          float keep = smoothstep(-34., 0., g.g);
          p.y = g.b * uTall * keep;
          vPos = p;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D uGround; uniform vec2 uTexel; uniform float uTime, uWater, uLow;
        varying vec2 vUv; varying vec3 vPos;
        ${noise}
        float h(vec2 o){ vec4 t = texture2D(uGround, vUv + o*uTexel); return mix(t.b, max(t.r,0.), .45); }
        void main(){
          vec4 g = texture2D(uGround, vUv);
          float m = max(g.r, 0.), edge = g.g;
          vec3 n = normalize(vec3(h(vec2(-1.2,0.)) - h(vec2(1.2,0.)), 620., h(vec2(0.,-1.2)) - h(vec2(0.,1.2))));
          float moon = max(dot(n, normalize(vec3(-.72,.5,.42))), 0.);
          float fill = max(dot(n, normalize(vec3(.6,.35,-.5))), 0.);
          float t = clamp(m/5600., 0., 1.);
          vec3 low = vec3(.085,.185,.255), midc = vec3(.135,.300,.390), high = vec3(.60,.76,.92);
          vec3 c = mix(low, midc, smoothstep(0.,.14,t));
          c = mix(c, high, smoothstep(.24,.92,t));
          c *= .34 + 1.10*pow(moon,1.25);
          c += vec3(.05,.08,.18)*fill;
          // One line for every 500 m of height.
          float f = m/500., w = fwidth(f);
          float line = 1. - smoothstep(0., 1.4, abs(fract(f-.5)-.5)/max(w,1e-4));
          c += vec3(.30,.58,.80)*line*.20*smoothstep(40.,300.,m)*(1.-smoothstep(.30,.9,w));
          c += vec3(.26,.46,.66)*smoothstep(.15,.8,g.a)*.62;
          // Water finds the low ground first. This is the real height of the land, not a forecast.
          float level = uWater*uLow;
          float wob = (vnoise(vUv*vec2(150.,230.)+uTime*.12)-.5)*3.4*uWater;
          float wet = smoothstep(level+1.4, level-1.4, m+wob) * step(.001,uWater) * smoothstep(0.,3.,edge);
          float glint = vnoise(vUv*vec2(420.,640.)+vec2(uTime*.35,-uTime*.22));
          vec3 water = mix(vec3(.07,.36,.80), vec3(.30,.70,1.), .15+.6*glint);
          float rim = smoothstep(4.,0.,abs(m+wob-level))*uWater;
          c = mix(c, water, wet*.86);
          c += vec3(.35,.75,1.)*rim*.32*smoothstep(0.,3.,edge);
          float isle = smoothstep(-1.,1.,edge);
          float out_ = smoothstep(-90.,0.,edge);
          c = mix(c*.30 + vec3(.006,.014,.030), c, isle);
          float border = exp(-pow(edge/1.5,2.));
          float halo = exp(-abs(edge)/9.);
          c += vec3(.42,.76,1.)*border*.95 + vec3(.10,.36,.75)*halo*.30;
          float sea = (1.-isle)*(1.-smoothstep(0.,6.,m));
          float a = mix(out_*out_*.85, 1., isle);
          a = mix(a, max(border, halo*.42), sea);
          vec2 q = abs(vUv-.5)*2.;
          a *= mix((1.-smoothstep(.80,1.,q.x))*(1.-smoothstep(.86,1.,q.y)), 1., isle);
          gl_FragColor = vec4(c, a);
        }`,
    }),
  );
  scene.add(land);

  // -- the sea, a faint moving surface for the land to sit in --------------------
  const sea = new Mesh(
    new PlaneGeometry(16, 16).rotateX(-Math.PI / 2),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: u.uTime },
      vertexShader: /* glsl */ `varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime; varying vec3 vP; ${noise}
        void main(){
          vec2 p = vP.xz;
          float w = vnoise(p*vec2(16.,52.)+vec2(uTime*.10,uTime*.30))*.6 + vnoise(p*vec2(41.,120.)-vec2(uTime*.2,0.))*.4;
          float far = smoothstep(7.2,1.2,length(p-vec2(-.6,.4)));
          float glint = pow(w,6.)*1.25;
          vec3 c = vec3(.026,.060,.120) + vec3(.16,.32,.55)*glint;
          gl_FragColor = vec4(c, far*(.55+glint*.4));
        }`,
    }),
  );
  sea.position.y = -0.004;
  sea.renderOrder = -1;
  scene.add(sea);

  // -- messages: one point each ---------------------------------------------------
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  const tones = PINS.map((p) => new Color(TONES[p.tone]));
  const count = small ? 260 : 460;
  const from = new Float32Array(count * 3);
  const to = new Float32Array(count * 3);
  const tint = new Float32Array(count * 3);
  const info = new Float32Array(count * 3); // help or not, phase, size
  for (let i = 0; i < count; i++) {
    const helps = i % 10 < 4;
    const pin = PINS[i % 10 < 4 ? (i * 7 + ((i / 10) | 0)) % PINS.length : 0]!;
    let lon: number;
    let lat: number;
    let tries = 0;
    do {
      const r = 0.3 + rnd() * 1.8;
      const a = rnd() * 6.283;
      lon = helps ? pin.lon + Math.cos(a) * r : meta.west + rnd() * (meta.east - meta.west);
      lat = helps ? pin.lat + Math.sin(a) * r : meta.south + rnd() * (meta.north - meta.south);
    } while (!inside(lon, lat) && ++tries < 60);
    const y = up(height(lon, lat));
    from.set([X(lon), y + 0.1 + rnd() * 0.5, Z(lat)], i * 3);
    to.set(helps ? [X(pin.lon), up(height(pin.lon, pin.lat)) + 0.02, Z(pin.lat)] : [X(lon), y + 0.1, Z(lat)], i * 3);
    const c = helps ? tones[PINS.indexOf(pin)]! : new Color("#7f97b8");
    tint.set([c.r, c.g, c.b], i * 3);
    info.set([helps ? 1 : 0, rnd(), 0.65 + rnd() * 0.7], i * 3);
  }
  const dots = new BufferGeometry();
  dots.setAttribute("position", new BufferAttribute(from, 3));
  dots.setAttribute("aTo", new BufferAttribute(to, 3));
  dots.setAttribute("aTint", new BufferAttribute(tint, 3));
  dots.setAttribute("aInfo", new BufferAttribute(info, 3));
  const signals = new Points(
    dots,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: u,
      vertexShader: /* glsl */ `
        uniform float uTime,uSignals,uSorted,uMerged,uDpr; attribute vec3 aTo,aTint,aInfo; varying vec3 vC; varying float vA;
        void main(){
          float helps=aInfo.x, ph=aInfo.y;
          float born = smoothstep(ph*.8, ph*.8+.2, uSignals);
          vec3 p = position;
          p.y += (1.-born)*1.7 + sin(uTime*(.5+ph)+ph*40.)*.014;
          float go = smoothstep(ph*.45, ph*.45+.55, uMerged)*helps;
          p = mix(p, aTo, go);
          p.y += sin(go*3.1416)*.16;
          vec4 mv = modelViewMatrix*vec4(p,1.);
          gl_Position = projectionMatrix*mv;
          float twinkle = .72+.28*sin(uTime*(1.1+ph*1.6)+ph*90.);
          vC = mix(vec3(.62,.82,1.), aTint, uSorted);
          vA = born*twinkle*mix(1., mix(.05,1.,helps), uSorted)*(1.-smoothstep(.75,1.,go));
          gl_PointSize = aInfo.z*(helps>.5?1.1:1.)*uDpr*46./-mv.z;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC; varying float vA;
        void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.) discard;
          float core=smoothstep(.34,.12,d), glow=pow(1.-d,2.6);
          gl_FragColor=vec4(mix(vC,vec3(1.),core*.55), vA*(core+glow*.55));
        }`,
    }),
  );
  signals.frustumCulled = false;
  scene.add(signals);

  // -- incidents: a beam and a ring on the ground ---------------------------------------
  const pinAt = (p: (typeof PINS)[number]) => new Vector3(X(p.lon), up(height(p.lon, p.lat)), Z(p.lat));
  const perPin = (g: PlaneGeometry) => {
    const inst = new InstancedBufferGeometry();
    inst.index = g.index;
    inst.setAttribute("position", g.getAttribute("position"));
    inst.setAttribute("uv", g.getAttribute("uv"));
    const pos = new Float32Array(PINS.length * 3);
    const col = new Float32Array(PINS.length * 3);
    const inf = new Float32Array(PINS.length * 2);
    PINS.forEach((p, i) => {
      pos.set(pinAt(p).toArray(), i * 3);
      col.set(tones[i]!.toArray(), i * 3);
      inf.set([i / PINS.length, p.tone === "critical" ? 1 : p.tone === "high" ? 0.75 : 0.55], i * 2);
    });
    inst.setAttribute("aPos", new InstancedBufferAttribute(pos, 3));
    inst.setAttribute("aTint", new InstancedBufferAttribute(col, 3));
    inst.setAttribute("aInfo", new InstancedBufferAttribute(inf, 2));
    inst.instanceCount = PINS.length;
    return inst;
  };
  const pinHead = /* glsl */ `
    uniform float uTime,uMerged,uTeams; attribute vec3 aPos,aTint; attribute vec2 aInfo;
    varying vec2 vUv; varying vec3 vC; varying float vIn, vPh;
    void lookUp(){ vUv=uv; vPh=aInfo.x; vIn=smoothstep(.45+aInfo.x*.3,.7+aInfo.x*.3,uMerged);
      float done=smoothstep(.45+aInfo.x*.35,.62+aInfo.x*.35,uTeams); vC=mix(aTint,vec3(.17,.83,.63),done); }`;
  const beams = new Mesh(
    perPin(new PlaneGeometry(0.02, 1)),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      uniforms: u,
      vertexShader: /* glsl */ `${pinHead}
        void main(){ lookUp(); vec3 side=normalize(cross(vec3(0.,1.,0.), cameraPosition-aPos));
          vec3 p=aPos+side*position.x+vec3(0.,(position.y+.5)*.40*aInfo.y*vIn,0.);
          gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vC; varying float vIn;
        void main(){ float x=abs(vUv.x-.5)*2.; float a=(smoothstep(.5,.0,x)+pow(1.-x,2.)*.5)*pow(1.-vUv.y,1.3)*vIn;
          gl_FragColor=vec4(mix(vC,vec3(1.),smoothstep(.35,0.,x)*.4),a);
        }`,
    }),
  );
  const rings = new Mesh(
    perPin(new PlaneGeometry(0.34, 0.34)),
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: AdditiveBlending,
      side: DoubleSide,
      uniforms: u,
      vertexShader: /* glsl */ `${pinHead}
        void main(){ lookUp(); vec3 p=aPos+vec3(position.x,.012,position.y); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */ `uniform float uTime; varying vec2 vUv; varying vec3 vC; varying float vIn,vPh;
        void main(){ float d=length(vUv-.5)*2.; float t=fract(uTime*.42+vPh);
          float core=smoothstep(.17,.11,d); float still=smoothstep(.03,.0,abs(d-.30))*.8;
          float wave=smoothstep(.05,0.,abs(d-(.25+t*.7)))*(1.-t);
          float a=(core+still+wave+pow(max(0.,1.-d),3.)*.6)*vIn;
          gl_FragColor=vec4(mix(vC,vec3(1.),core*.7),a);
        }`,
    }),
  );
  beams.frustumCulled = rings.frustumCulled = false;
  scene.add(rings, beams);

  // -- teams: an arc from each base to its incident ----------------------------------------
  const SEG = 48;
  const arcPos = new Float32Array(PINS.length * SEG * 2 * 3);
  const arcNext = new Float32Array(PINS.length * SEG * 2 * 3);
  const arcInfo = new Float32Array(PINS.length * SEG * 2 * 3);
  const arcIndex: number[] = [];
  PINS.forEach((p, i) => {
    const a = new Vector3(X(p.from[0]), up(height(p.from[0], p.from[1])), Z(p.from[1]));
    const b = pinAt(p);
    const lift = 0.07 + a.distanceTo(b) * 0.4;
    const point = (t: number) =>
      a
        .clone()
        .lerp(b, t)
        .add(new Vector3(0, Math.sin(t * Math.PI) * lift, 0));
    for (let s = 0; s < SEG; s++) {
      const t = s / (SEG - 1);
      const here = point(t);
      const next = point(t + 0.01);
      for (const side of [0, 1]) {
        const v = i * SEG * 2 + s * 2 + side;
        arcPos.set(here.toArray(), v * 3);
        arcNext.set(next.toArray(), v * 3);
        arcInfo.set([t, side * 2 - 1, i / PINS.length], v * 3);
      }
      if (s < SEG - 1) {
        const v = i * SEG * 2 + s * 2;
        arcIndex.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
      }
    }
  });
  const arcGeometry = new BufferGeometry();
  arcGeometry.setAttribute("position", new BufferAttribute(arcPos, 3));
  arcGeometry.setAttribute("aNext", new BufferAttribute(arcNext, 3));
  arcGeometry.setAttribute("aInfo", new BufferAttribute(arcInfo, 3));
  arcGeometry.setIndex(arcIndex);
  const arcs = new Mesh(
    arcGeometry,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: DoubleSide,
      blending: AdditiveBlending,
      uniforms: { ...u, uView: { value: new Vector2(1, 1) } },
      vertexShader: /* glsl */ `
        attribute vec3 aNext,aInfo; uniform vec2 uView; uniform float uDpr; varying vec3 vI;
        void main(){ vI=aInfo; vec4 a=projectionMatrix*modelViewMatrix*vec4(position,1.), b=projectionMatrix*modelViewMatrix*vec4(aNext,1.);
          vec2 d=normalize((b.xy/b.w-a.xy/a.w)*uView+1e-6); a.xy+=vec2(-d.y,d.x)*aInfo.y*4.2*uDpr/uView*a.w; gl_Position=a; }`,
      fragmentShader: /* glsl */ `
        uniform float uTeams,uTime; varying vec3 vI;
        void main(){ float t=vI.x, go=smoothstep(vI.z*.35,vI.z*.35+.55,uTeams);
          float on=step(t,go)*step(.001,go); float head=exp(-pow((t-go)*14.,2.))*(1.-step(.999,go));
          float run=exp(-pow((t-fract(uTime*.28+vI.z*3.))*16.,2.))*step(.99,go);
          float soft=1.-smoothstep(.35,1.,abs(vI.y));
          gl_FragColor=vec4(mix(vec3(.25,.92,.70),vec3(1.),head+run*.7), on*soft*(.85+head+run*.9));
        }`,
    }),
  );
  arcs.frustumCulled = false;
  scene.add(arcs);

  // -- rain ----------------------------------------------------------------------------------
  const drops = small ? 260 : 620;
  const rainPos = new Float32Array(drops * 2 * 3);
  const rainInfo = new Float32Array(drops * 2 * 2);
  for (let i = 0; i < drops; i++) {
    const x = (rnd() - 0.5) * 6.5;
    const z = (rnd() - 0.5) * 7;
    const ph = rnd();
    for (const e of [0, 1]) {
      rainPos.set([x, 0, z], (i * 2 + e) * 3);
      rainInfo.set([ph, e], (i * 2 + e) * 2);
    }
  }
  const rainGeometry = new BufferGeometry();
  rainGeometry.setAttribute("position", new BufferAttribute(rainPos, 3));
  rainGeometry.setAttribute("aInfo", new BufferAttribute(rainInfo, 2));
  const rain = new LineSegments(
    rainGeometry,
    new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: u,
      vertexShader: /* glsl */ `
        uniform float uTime; attribute vec2 aInfo; varying float vA;
        void main(){ float t=fract(aInfo.x-uTime*(.55+aInfo.x*.25)); vec3 p=position; p.y=t*2.3+aInfo.y*.075; p.x+=p.y*.10;
          vA=(1.-aInfo.y*.9)*smoothstep(0.,.2,t)*smoothstep(1.,.8,t); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: /* glsl */ `uniform float uRain; varying float vA; void main(){ gl_FragColor=vec4(.62,.80,1.,vA*.26*uRain);
        }`,
    }),
  );
  rain.frustumCulled = false;
  scene.add(rain);

  // -- the loop --------------------------------------------------------------------------------
  const view: View = { progress: 0, still: false };
  let p = 0;
  let raf = 0;
  let last = 0;
  let visible = true;
  let size = { w: 1, h: 1 };
  const sway = { x: 0, y: 0, tx: 0, ty: 0 };
  const target = new Vector3();
  const spot = new Vector3();
  const project = (lon: number, lat: number, lift: number) => {
    spot.set(X(lon), up(height(lon, lat)) + lift, Z(lat)).project(camera);
    return { x: (spot.x * 0.5 + 0.5) * size.w, y: (-spot.y * 0.5 + 0.5) * size.h };
  };

  const paint = () => {
    const s = between(p, story);
    const tall = size.w / size.h < 0.9;
    // On a narrow screen the picture sits in the upper part, over the text, and further away.
    // The views of the whole country need the most room there, or its west coast falls off the edge. Seen from one side, it also sits off centre.
    const whole = Math.min(1, Math.max(0, (Math.hypot(s.eye[0] - s.at[0], s.eye[1] - s.at[1], s.eye[2] - s.at[2]) - 4.5) / 1.4));
    const back = tall ? 1.75 + 0.7 * whole : size.w / size.h < 1.35 ? 1.22 : 1;
    target.fromArray(s.at);
    camera.position.set(target.x + (s.eye[0] - target.x) * back + sway.x * 0.14, s.eye[1] * back + sway.y * 0.08, target.z + (s.eye[2] - target.z) * back);
    camera.lookAt(target);
    camera.setViewOffset(size.w, size.h, tall ? (s.eye[0] - s.at[0]) * 0.055 * whole * size.w : -s.shift * size.w, tall ? size.h * 0.2 : 0, size.w, size.h);
    u.uWater.value = s.water;
    u.uSignals.value = s.signals;
    u.uSorted.value = s.sorted;
    u.uMerged.value = s.merged;
    u.uTeams.value = s.teams;
    u.uRain.value = s.rain;
    renderer.render(scene, camera);
    track?.(project);
  };

  const tick = (now: number) => {
    raf = 0;
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;
    p += (view.progress - p) * (1 - Math.exp(-dt * 6));
    sway.x += (sway.tx - sway.x) * (1 - Math.exp(-dt * 3));
    sway.y += (sway.ty - sway.y) * (1 - Math.exp(-dt * 3));
    if (!view.still) u.uTime.value += dt;
    paint();
    if (visible && !document.hidden && (!view.still || Math.abs(view.progress - p) > 0.0005)) wake();
  };
  const wake = () => {
    if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick);
  };

  const resize = () => {
    const box = canvas.parentElement!.getBoundingClientRect();
    size = { w: Math.max(1, box.width), h: Math.max(1, box.height) };
    const dpr = Math.min(devicePixelRatio, size.w * size.h > 1_600_000 ? 1.25 : 1.6);
    renderer.setPixelRatio(dpr);
    renderer.setSize(size.w, size.h, false);
    u.uDpr.value = dpr;
    (arcs.material as ShaderMaterial).uniforms.uView!.value.set(size.w * dpr, size.h * dpr);
    camera.aspect = size.w / size.h;
    camera.updateProjectionMatrix();
    paint();
    wake();
  };

  const onPointer = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || view.still) return;
    sway.tx = (e.clientX / innerWidth) * 2 - 1;
    sway.ty = 1 - (e.clientY / innerHeight) * 2;
  };
  const seen = new IntersectionObserver(([e]) => {
    visible = !!e?.isIntersecting;
    wake();
  });
  seen.observe(canvas);
  addEventListener("pointermove", onPointer, { passive: true });
  document.addEventListener("visibilitychange", wake);
  resize();
  onReady();

  return {
    set: (v) => {
      Object.assign(view, v);
      if (view.still) {
        p = view.progress;
        sway.tx = sway.ty = 0;
      }
      wake();
    },
    resize,
    dispose: () => {
      cancelAnimationFrame(raf);
      visible = false;
      seen.disconnect();
      removeEventListener("pointermove", onPointer);
      document.removeEventListener("visibilitychange", wake);
      scene.traverse((o) => {
        if (o instanceof Mesh || o instanceof Points || o instanceof LineSegments) {
          o.geometry.dispose();
          (o.material as ShaderMaterial).dispose();
        }
      });
      ground.dispose();
      renderer.dispose();
    },
  };
}
