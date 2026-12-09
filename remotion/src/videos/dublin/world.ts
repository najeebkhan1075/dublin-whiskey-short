// Dublin Whiskey Fire (1875): Malone's bonded warehouse, a burning river
// of whiskey, pigs warning neighbours, sand then manure dams, plain
// consequence, rebuilt street. update(id,f,camera) poses all (pure).
// Bridge look values unchanged (day az75/el48, golden az6/el7 base).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { staticFile } from "remotion";
import { Batch, boxGeo, V, lam, prop, house, Kit, kitClone } from "./build";
import { beam, ctex, planksHD, grassHD, cloudHD, roofHD, brick, rep, stoneHD } from "./paint";
import { LIGHTS, LOOK, LightPreset } from "./lights";
import { TONE, CHAR, twoTone, untone } from "./shade";
import { NOINK } from "./ink";
import { Pool, Actor, Fx, stage, splashFx, sparkFx } from "./cast";
import { FPS, D0, SHOTS, camAt, smooth, clamp01, FOREGROUND, ShotDef } from "./story";

const KENNEY = ["tree_oak", "tree_default", "tree_fat", "tree_cone", "tree-high-round", "plant_bushLarge",
  "plant_bush", "hedge", "flower_redA", "flower_yellowA", "flower_purpleA", "grass_large", "grass", "lantern", "cart"];
let kitP: Promise<Kit> | null = null;
export const loadKit = () => {
  if (!kitP) {
    const loader = new GLTFLoader();
    kitP = Promise.all(KENNEY.map((n) => loader.loadAsync(staticFile(`bridge/kenney/${n}.glb`)).then((g) => [n, g.scene] as const).catch(() => [n, null] as const)))
      .then((list) => Object.fromEntries(list.filter((e) => e[1]).map(([n, s]) => [n, s!])) as Kit);
  }
  return kitP;
};
const discTex = () => ctex("sunDisc", 128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 58, 64, 64, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
const haloTex = () => ctex("sunHalo", 256, 256, (g) => {
  const im = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 256; x++) {
    const u = Math.hypot(x - 127.5, y - 127.5) / 128;
    const a = (0.55 * Math.exp(-((u / 0.25) ** 2)) + 0.35 * Math.exp(-((u / 0.6) ** 2))) * (1 - Math.min(1, Math.max(0, (u - 0.8) / 0.2)));
    const i = (y * 256 + x) * 4; im.data[i] = im.data[i + 1] = im.data[i + 2] = 255; im.data[i + 3] = Math.round(255 * Math.min(1, a));
  }
  g.putImageData(im, 0, 0);
});
function quadUp(x0: number, x1: number, z0: number, z1: number, u: number, v: number, dy = 0) {
  const y = D0 + dy, g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([x0, y, z1, x1, y, z1, x1, y, z0, x0, y, z1, x1, y, z0, x0, y, z0], 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, u, 0, u, v, 0, 0, u, v, 0, v], 2));
  return g;
}
const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  return m;
};
const bx = (mat: THREE.Material, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number) =>
  mesh(boxGeo(V(x0, y0, z0), V(x1, y1, z1), 0), mat);
const sph = (mat: THREE.Material, r: number, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
  const m = mesh(new THREE.SphereGeometry(r, 18, 14), mat, x, y, z); m.scale.set(sx, sy, sz); return m;
};
const cyl = (mat: THREE.Material, r0: number, r1: number, h: number, x: number, y: number, z: number, seg = 16) =>
  mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat, x, y, z);
const cableBetween = (mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r = 0.045) => {
  const d = b.clone().sub(a), len = d.length();
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 8), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
};

export class World {
  root = new THREE.Group();
  private pool = new Pool();
  private actors: Actor[] = [];
  private fxs: Fx[] = [];
  private hemi: THREE.HemisphereLight; private sun: THREE.DirectionalLight; private fill: THREE.DirectionalLight;
  private sky: THREE.Mesh; private skyMat: THREE.ShaderMaterial;
  private fog = new THREE.Fog("#bccbec", 25, 420);
  private sunDisc: THREE.Sprite; private sunHalo: THREE.Sprite;
  private sunCache = new Map<number, THREE.Vector3>();
  private cloudMaps: Record<"day" | "golden", THREE.Texture[]>;
  private clouds: THREE.Mesh[] = [];
  private fgs: { o: THREE.Object3D; a: number; b: number }[] = [];
  private street = new THREE.Group(); private fireG = new THREE.Group();
  private river = new THREE.Group(); private burst = new THREE.Group();
  private pigs = new THREE.Group(); private cask = new THREE.Group();
  private analogy = new THREE.Group(); private sandDam = new THREE.Group();
  private manureDam = new THREE.Group(); private charred = new THREE.Group();
  private rebuilt = new THREE.Group(); private callback = new THREE.Group();
  private flames: THREE.Mesh[] = []; private smoke: THREE.Mesh[] = [];
  private riverFlames: THREE.Mesh[] = []; private pours: THREE.Mesh[] = [];
  private pigBodies: THREE.Group[] = []; private bucket = new THREE.Group();
  private windowGlow: THREE.Mesh[] = []; private seep = new THREE.Group();
  private frustum = new THREE.Frustum();
  private m4 = new THREE.Matrix4(); private v = new THREE.Vector3(); private sph2 = new THREE.Sphere();

  constructor(kit: Kit) {
    const R = this.root;
    this.skyMat = new THREE.ShaderMaterial({
      uniforms: { c0: { value: new THREE.Color() }, c1: { value: new THREE.Color() }, c2: { value: new THREE.Color() },
        c3: { value: new THREE.Color() }, c4: { value: new THREE.Color() }, e: { value: new THREE.Vector4() } },
      vertexShader: "varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: `uniform vec3 c0, c1, c2, c3, c4; uniform vec4 e; varying vec3 vP;
        void main(){ float el = asin(clamp(normalize(vP).y, -1.0, 1.0));
          vec3 c = mix(c0, c1, smoothstep(0.0, e.x, el));
          c = mix(c, c2, smoothstep(e.x, e.y, el));
          c = mix(c, c3, smoothstep(e.y, e.z, el));
          c = mix(c, c4, smoothstep(e.z, e.w, el));
          gl_FragColor = vec4(c, 1.0); }`,
      side: THREE.BackSide, depthWrite: false, fog: false,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1100, 48, 24), this.skyMat);
    this.sky.renderOrder = -1; this.sky.frustumCulled = false; this.sky.layers.set(NOINK);
    R.add(this.sky);
    this.sunDisc = new THREE.Sprite(new THREE.SpriteMaterial({ map: discTex(), color: new THREE.Color(6.0, 4.4, 2.4), fog: false, depthWrite: false }));
    this.sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color: new THREE.Color(1, 1, 1), fog: false, depthWrite: false, depthTest: true,
      transparent: true, blending: THREE.AdditiveBlending }));
    this.sunDisc.renderOrder = -0.5; this.sunHalo.renderOrder = 5;
    for (const m of [this.sunDisc, this.sunHalo]) { m.frustumCulled = false; m.layers.set(NOINK); R.add(m); }
    this.hemi = new THREE.HemisphereLight("#cfe6ff", "#6c5c8c", 1.1);
    this.sun = new THREE.DirectionalLight("#fff0d6", 2.6);
    this.sun.castShadow = true; this.sun.shadow.mapSize.set(4096, 4096);
    this.fill = new THREE.DirectionalLight("#9fb8ff", 0.35);
    R.add(this.hemi, this.sun, this.sun.target, this.fill, this.fill.target);
    this.cloudMaps = { day: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.day.cloud)), golden: [0, 1, 2, 3].map((k) => cloudHD(k, LOOK.golden.cloud)) };
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.3, d = 620 + (i % 3) * 60;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.cloudMaps.day[i % 4], color: new THREE.Color(1.1, 1.1, 1.1), transparent: true, depthWrite: false, fog: false }));
      const w = 130 + (i % 4) * 30;
      m.position.set(Math.cos(a) * d, 120 + (i % 4) * 38, Math.sin(a) * d); m.scale.set(w, w / 2, 1);
      m.layers.set(NOINK); this.clouds.push(m); R.add(m);
    }
    const M = (key: string, color: string) => lam(key, () => ({ color }));
    const cream = M("cream", "#f2e3c2"), white = M("white", "#f7f2e4"), stone = M("stoneGrey", "#b8ab94");
    const steelD = M("steelDark", "#3d444c"), black = M("nearBlack", "#23262e");
    const wood = lam("woodBeam", () => ({ map: beam() }));
    const planks = lam("planksHD", () => ({ map: planksHD() }));
    const glassSolid = M("glassSolid", "#7fb6c9");
    const red = M("signalRed", "#c0353a"), brass = M("brass", "#b07a3a");
    const brickM = lam("warehouseBrick", () => ({ map: rep(brick(), 6, 4) }));
    const cobble = lam("cobble", () => ({ map: stoneHD("cobbleHD") }));
    const amber = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.88, 0.42, 0.08) });
    const amberSoft = M("whiskeyAmber", "#c97a26");
    const flameO = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 0.34, 0.05) });
    const flameY = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.62, 0.14) });
    const flameB = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.45, 0.95) });
    const smokeM = new THREE.MeshBasicMaterial({ color: "#463f52", transparent: true, opacity: 0.30, depthWrite: false });
    const charM = M("charred", "#3a3238"), sandM = M("sandDam", "#d9b878"), manureM = M("manure", "#6e4f33");
    const ashM = M("ashGrey", "#9a958c"), pink = M("pigPink", "#e8a7b0"), pigDark = M("pigDark", "#c97f8c");

    const barrel = (G: THREE.Group, x: number, y: number, z: number, s = 1, lying = false, yaw = 0) => {
      const B = new THREE.Group(); B.position.set(x, y, z); B.rotation.y = yaw;
      const body = cyl(planks, 0.42 * s, 0.42 * s, 1.05 * s, 0, 0.53 * s, 0, 18); B.add(body);
      B.add(sph(planks, 0.44 * s, 0, 0.53 * s, 0, 1, 1.15, 1));
      for (const hy of [0.16, 0.53, 0.9]) {
        const hoop = mesh(new THREE.TorusGeometry(0.45 * s, 0.035 * s, 8, 22), steelD, 0, hy * s, 0);
        hoop.rotation.x = Math.PI / 2; B.add(hoop);
      }
      B.add(cyl(wood, 0.4 * s, 0.4 * s, 0.07 * s, 0, 1.06 * s, 0, 18));
      if (lying) { B.rotation.z = Math.PI / 2; B.position.y = y + 0.45 * s; }
      B.traverse((o) => { o.frustumCulled = false; });
      G.add(B); return B;
    };
    const flame = (G: THREE.Group, x: number, y: number, z: number, s: number, list: THREE.Mesh[]) => {
      const f = mesh(new THREE.ConeGeometry(0.42 * s, 1.5 * s, 10), flameO, x, y + 0.7 * s, z);
      f.castShadow = false; f.layers.set(NOINK); G.add(f); list.push(f);
      const inner = mesh(new THREE.ConeGeometry(0.24 * s, 1.0 * s, 9), flameY, x, y + 0.48 * s, z + 0.05);
      inner.castShadow = false; inner.layers.set(NOINK); G.add(inner); list.push(inner);
      const blue = mesh(new THREE.ConeGeometry(0.3 * s, 0.55 * s, 9), flameB, x, y + 0.22 * s, z + 0.08);
      blue.castShadow = false; blue.layers.set(NOINK); G.add(blue); list.push(blue);
    };

    // ---------- Dublin street: cobbles, houses, Malone warehouse ----------
    {
      const G = this.street, b = new Batch();
      b.add(quadUp(-60, 60, -60, 40, 30, 25, -0.08), lam("groundGrass", () => ({ map: grassHD() })));
      b.add(quadUp(-7.5, 7.5, -16, 22, 10, 24, 0.0), cobble); // street
      b.add(quadUp(-16, 16, -16, -4, 16, 8, 0.01), cobble); // warehouse yard
      for (const sx of [-1, 1]) {
        house(b, sx * 10.5, -3, sx < 0 ? Math.PI / 2 : -Math.PI / 2, 8, 7, 8.4, sx < 0 ? 2 : 5);
        house(b, sx * 10.5, 5.5, sx < 0 ? Math.PI / 2 : -Math.PI / 2, 8, 7, 7, sx < 0 ? 0 : 3);
        house(b, sx * 11, 13.5, sx < 0 ? Math.PI / 2 : -Math.PI / 2, 8, 7, 9.8, sx < 0 ? 6 : 1);
        house(b, sx * 15, -13, 0, 9, 8, 8.4, sx < 0 ? 4 : 7);
        house(b, sx * 24, -16, 0, 9, 8, 9.8, sx < 0 ? 1 : 2);
      }
      for (let i = 0; i < 8; i++) prop(b, kit, i % 2 ? "tree_oak" : "tree_fat", -26 + i * 7.5, 0, -24 - (i % 2) * 4, 7 + (i % 3));
      for (const [x, z] of [[-6.8, 2], [6.8, 2], [-6.8, 10], [6.8, 10], [-6.8, -5], [6.8, -5]] as const)
        prop(b, kit, "lantern", x, 0, z, 3.0);
      b.build(G, false);
      // warehouse: big brick bonded store, gable roof, arched windows, doors
      const W = new THREE.Group(); W.position.set(0, 0, -10);
      W.add(bx(brickM, -7, 0, -3, 7, 8.6, 3));
      W.add(bx(stone, -7.3, 8.6, -3.3, 7.3, 9.0, 3.3));
      const roofM = lam("warehouseRoof", () => ({ map: roofHD("#8f97a8", true), side: THREE.DoubleSide }));
      const r1 = bx(roofM, -7.4, 9.0, 0, 7.4, 9.25, 3.6); r1.rotation.x = 0.52; r1.position.y = 9.9; W.add(r1);
      const r2 = bx(roofM, -7.4, 9.0, -3.6, 7.4, 9.25, 0); r2.rotation.x = -0.52; r2.position.y = 9.9; W.add(r2);
      W.add(cyl(brickM, 0.55, 0.7, 3.4, 4.8, 11.4, -1, 12)); // chimney
      W.add(bx(black, -1.9, 0, 3.0, 1.9, 4.4, 3.18)); // great doors (dark opening)
      const doorGlow = bx(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.98, 0.55, 0.16) }), -1.7, 0.1, 3.18, 1.7, 4.2, 3.24);
      doorGlow.castShadow = false; doorGlow.visible = false; W.add(doorGlow); this.windowGlow.push(doorGlow);
      W.add(bx(wood, -2.15, 0, 3.18, -1.9, 4.6, 3.34)); W.add(bx(wood, 1.9, 0, 3.18, 2.15, 4.6, 3.34));
      W.add(bx(wood, -2.15, 4.4, 3.18, 2.15, 4.65, 3.34));
      const doorL = bx(planks, -1.9, 0, 3.2, -0.05, 4.4, 3.36); doorL.rotation.y = -0.5; W.add(doorL);
      const doorR = bx(planks, 0.05, 0, 3.2, 1.9, 4.4, 3.36); doorR.rotation.y = 0.5; W.add(doorR);
      W.add(bx(cream, -3.4, 5.6, 3.02, 3.4, 6.7, 3.2)); // blank sign board, no labels
      W.add(bx(brass, -3.4, 5.6, 3.2, 3.4, 5.78, 3.26));
      for (const wx of [-5.2, -3.4, 3.4, 5.2]) for (const wy of [2.2, 5.0]) {
        W.add(bx(stone, wx - 0.62, wy - 0.1, 3.0, wx + 0.62, wy + 1.7, 3.14));
        const glow = bx(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.60, 0.18) }), wx - 0.48, wy, 3.14, wx + 0.48, wy + 1.55, 3.22);
        glow.castShadow = false; glow.visible = false; W.add(glow); this.windowGlow.push(glow);
        W.add(bx(glassSolid, wx - 0.48, wy, 3.1, wx + 0.48, wy + 1.55, 3.16));
      }
      for (const wx of [-1.2, 1.2]) {
        const glow = bx(new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.60, 0.18) }), wx - 0.48, 7.0, 3.14, wx + 0.48, 8.3, 3.22);
        glow.castShadow = false; glow.visible = false; W.add(glow); this.windowGlow.push(glow);
        W.add(bx(glassSolid, wx - 0.48, 7.0, 3.1, wx + 0.48, 8.3, 3.16));
      }
      G.add(W);
      // barrel stacks in the yard and along the street
      for (const [x, z] of [[-5.6, -5.4], [-4.5, -5.4], [-5.1, -6.4], [5.6, -5.4], [4.5, -5.4], [5.1, -6.4],
        [-6.2, 0.5], [6.2, 0.5], [-6.2, 7.5], [6.2, 7.5]] as const) barrel(G, x, 0, z, 1.15);
      barrel(G, -5.1, 1.22, -5.9, 1.15); barrel(G, 5.1, 1.22, -5.9, 1.15);
      barrel(G, -3.2, 0, -4.2, 1.15, true, 0.4); barrel(G, 3.4, 0, -4.0, 1.15, true, -0.3);
      // distillery chimneys + church spire in the distance
      for (const [x, z, h] of [[-19, -26, 17], [20, -28, 20]] as const) {
        G.add(cyl(brickM, 1.0, 1.5, h, x, h / 2, z, 14));
        G.add(cyl(black, 1.2, 1.15, 1.2, x, h + 0.4, z, 14));
      }
      G.add(bx(stone, 13.5, 0, -34, 17.5, 15, -30));
      const spire = mesh(new THREE.ConeGeometry(3.0, 9, 4), roofM, 15.5, 19.5, -32);
      spire.rotation.y = Math.PI / 4; G.add(spire);
      R.add(G);
    }

    // ---------- fire: roof flames, window flames, smoke ----------
    {
      const G = this.fireG;
      for (let i = 0; i < 9; i++) flame(G, -5.6 + i * 1.4, 9.5 + (i % 3) * 0.35, -9.6 + (i % 2) * 1.2, 1.25 + (i % 3) * 0.4, this.flames);
      for (const wx of [-5.2, -3.4, 3.4, 5.2]) flame(G, wx, 2.4, -6.6, 1.15, this.flames);
      flame(G, 0, 0.4, -6.5, 2.0, this.flames); flame(G, -1.6, 0.3, -6.4, 1.5, this.flames); flame(G, 1.6, 0.3, -6.4, 1.5, this.flames);
      for (let i = 0; i < 22; i++) {
        const sm = sph(smokeM, 0.85 + (i % 4) * 0.35, -5 + (i % 7) * 1.7, 13 + (i % 5), -10 + (i % 3));
        sm.castShadow = false; sm.layers.set(NOINK); this.smoke.push(sm); G.add(sm);
      }
      R.add(G);
    }

    // ---------- river of burning whiskey ----------
    {
      const G = this.river;
      const stream = bx(amber, -0.85, 0.02, -6.8, 0.85, 0.2, 14);
      stream.castShadow = false; G.add(stream);
      const stream2 = bx(amberSoft, -1.1, 0.01, -6.8, 1.1, 0.1, 14);
      stream2.castShadow = false; G.add(stream2);
      for (let i = 0; i < 15; i++) flame(G, ((i * 37) % 11) / 10 - 0.5, 0.16, -6 + i * 1.35, 0.58 + (i % 3) * 0.2, this.riverFlames);
      // side tributaries toward houses
      for (const sx of [-1, 1]) {
        const trib = bx(amber, sx > 0 ? 1 : -5.4, 0.02, 1.6, sx > 0 ? 5.4 : -1, 0.14, 2.5);
        trib.castShadow = false; G.add(trib);
        flame(G, sx * 4.6, 0.14, 2.05, 0.9, this.riverFlames);
        flame(G, sx * 6.4, 0.1, -1.5, 1.1, this.riverFlames);
      }
      for (const [x, z] of [[-2.2, 1.9], [2.2, 1.9], [-3.3, -0.9], [3.3, -0.9], [-1.7, 4.6], [1.8, 5.2]] as const) {
        const bowl = cyl(cream, 0.34, 0.2, 0.22, x, 0.11, z, 14); G.add(bowl);
        G.add(cyl(amberSoft, 0.29, 0.29, 0.06, x, 0.23, z, 14));
      }
      for (const [x, z] of [[-2.9, 3.1], [2.9, 3.1]] as const)
        G.add(sph(M("capCloth", "#5a4a6a"), 0.3, x, 0.1, z, 1, 0.45, 1));
      R.add(G);
    }

    // ---------- bursting barrels + pours ----------
    {
      const G = this.burst;
      for (const [x, y, z] of [[0, 2.2, -6.2], [-3.4, 3.2, -6.4], [3.4, 3.2, -6.4], [-5.2, 5.8, -6.4], [5.2, 5.8, -6.4]] as const) {
        const pour = cyl(amber, 0.34, 0.55, y, x, y / 2, z, 12);
        pour.castShadow = false; pour.layers.set(NOINK); this.pours.push(pour); G.add(pour);
      }
      for (let i = 0; i < 7; i++) {
        const lid = cyl(wood, 0.5, 0.5, 0.09, -4 + i * 1.35, 0.12 + (i % 2) * 0.1, -4.4 + (i % 3) * 0.8);
        lid.rotation.set(i * 0.7, i, i * 0.4); G.add(lid);
        const stave = bx(planks, -4.4 + i * 1.4, 0.1, -4.6 + (i % 3) * 0.7, -3.9 + i * 1.4, 0.24, -4.1 + (i % 3) * 0.7);
        stave.rotation.y = i * 0.8; G.add(stave);
      }
      barrel(G, -2.6, 0, -3.4, 1.2, true, 0.9); barrel(G, 2.8, 0, -3.2, 1.2, true, -0.7);
      R.add(G);
    }

    // ---------- pig pen ----------
    {
      const G = this.pigs;
      for (let i = 0; i < 7; i++) {
        G.add(bx(wood, -6.6 + i * 0.02, 0, 3.2 + i * 0.001, -6.45, 1.0, 3.35));
      }
      for (const [x0, z0, x1, z1] of [[-6.6, 3.2, -3.4, 3.35], [-6.6, 6.2, -3.4, 6.35], [-6.6, 3.2, -6.45, 6.35], [-3.55, 3.2, -3.4, 6.35]] as const) {
        G.add(bx(wood, x0, 0.42, z0, x1, 0.58, z1));
        G.add(bx(wood, x0, 0.82, z0, x1, 0.98, z1));
      }
      for (const [x, z] of [[-6.55, 3.25], [-5.0, 3.25], [-3.5, 3.25], [-6.55, 6.28], [-5.0, 6.28], [-3.5, 6.28]] as const)
        G.add(bx(wood, x - 0.09, 0, z - 0.09, x + 0.09, 1.15, z + 0.09));
      const pig = (x: number, z: number, yaw: number, s = 1) => {
        const P = new THREE.Group(); P.position.set(x, 0, z); P.rotation.y = yaw;
        P.add(sph(pink, 0.52 * s, 0, 0.62 * s, 0, 1.35, 0.95, 0.9));
        P.add(sph(pink, 0.34 * s, 0.72 * s, 0.72 * s, 0));
        const snout = cyl(pigDark, 0.17 * s, 0.19 * s, 0.2 * s, 1.02 * s, 0.66 * s, 0, 12);
        snout.rotation.z = Math.PI / 2; P.add(snout);
        for (const sz of [-1, 1]) {
          const ear = mesh(new THREE.ConeGeometry(0.13 * s, 0.3 * s, 8), pigDark, 0.62 * s, 1.05 * s, sz * 0.2 * s);
          ear.rotation.x = sz * 0.4; P.add(ear);
          P.add(sph(black, 0.055 * s, 0.92 * s, 0.84 * s, sz * 0.2 * s));
          for (const lx of [-0.42, 0.42]) P.add(cyl(pigDark, 0.09 * s, 0.1 * s, 0.42 * s, lx * s, 0.21 * s, sz * 0.3 * s, 8));
        }
        const tail = mesh(new THREE.TorusGeometry(0.14 * s, 0.04 * s, 6, 14), pigDark, -0.74 * s, 0.82 * s, 0);
        P.add(tail);
        P.traverse((o) => { o.frustumCulled = false; });
        this.pigBodies.push(P); G.add(P);
      };
      pig(-5.4, 4.4, 0.5); pig(-4.4, 5.4, -0.7, 0.9); pig(-5.8, 5.7, 2.6, 0.8);
      G.add(cyl(wood, 0.55, 0.42, 0.4, -4.6, 0.2, 4.0, 14)); // trough
      R.add(G);
    }

    // ---------- cask-strength close-up: giant barrel + small glass ----------
    {
      const G = this.cask;
      barrel(G, -1.8, 0, -1.5, 3.4);
      G.add(bx(planks, 1.6, 1.05, -1.6, 4.4, 1.3, 0.6)); // table
      for (const [lx, lz] of [[1.85, -1.35], [4.15, -1.35], [1.85, 0.35], [4.15, 0.35]] as const)
        G.add(bx(wood, lx - 0.13, 0, lz - 0.13, lx + 0.13, 1.05, lz + 0.13));
      const glassM = twoTone(new THREE.MeshPhongMaterial({ color: "#cfe6ee", specular: "#ffffff", shininess: 80, transparent: true, opacity: 0.55 }), 0.1);
      G.add(cyl(glassM, 0.34, 0.27, 0.85, 3.0, 1.73, -0.5, 18));
      G.add(cyl(amberSoft, 0.3, 0.24, 0.55, 3.0, 1.58, -0.5, 16));
      const tap = cyl(brass, 0.09, 0.09, 0.7, -1.8, 0.85, 0.35, 10); tap.rotation.x = Math.PI / 2.4; G.add(tap);
      const drip = cyl(amber, 0.05, 0.08, 0.75, -1.8, 0.42, 0.72, 8); drip.castShadow = false; G.add(drip);
      barrel(G, 4.9, 0, -2.6, 1.15); barrel(G, -5.2, 0, -2.8, 1.15);
      R.add(G);
    }

    // ---------- analogy: spirit floats on a puddle, bucket of water ----------
    {
      const G = this.analogy;
      const puddle = cyl(M("puddleBlue", "#4a86b8"), 3.6, 3.8, 0.22, 0, 0.11, 0.5, 30);
      puddle.scale.z = 0.72; G.add(puddle);
      const layer = cyl(amberSoft, 2.7, 2.85, 0.16, 0.2, 0.3, 0.5, 28);
      layer.scale.z = 0.7; G.add(layer);
      for (let i = 0; i < 7; i++) flame(G, -1.9 + i * 0.65, 0.36, 0.1 + (i % 3) * 0.45, 0.95, this.riverFlames);
      const B = this.bucket; B.position.set(3.1, 2.5, 0.6); B.rotation.z = 0.85;
      B.add(cyl(steelD, 0.72, 0.55, 1.15, 0, 0, 0, 18));
      B.add(cyl(M("bucketWater", "#6fb3d9"), 0.66, 0.66, 0.1, 0, 0.52, 0, 18));
      const handle = mesh(new THREE.TorusGeometry(0.68, 0.05, 8, 22, Math.PI), steelD, 0, 0.58, 0);
      B.add(handle); G.add(B);
      const pour = cyl(new THREE.MeshBasicMaterial({ color: "#8fcbe8", transparent: true, opacity: 0.75 }), 0.14, 0.3, 2.2, 2.35, 1.35, 0.6, 12);
      pour.rotation.z = 0.35; pour.castShadow = false; pour.layers.set(NOINK); G.add(pour);
      for (let i = 0; i < 6; i++) {
        const drop = sph(M("dropBlue", "#8fcbe8"), 0.14, 1.4 + (i % 3) * 0.55, 0.42, 0.2 + (i % 2) * 0.6, 1, 0.55, 1);
        drop.castShadow = false; G.add(drop);
      }
      barrel(G, -4.8, 0, -2.4, 1.2); barrel(G, 5.0, 0, -2.2, 1.2);
      R.add(G);
    }

    // ---------- sand dam, then manure/ash/tannery dam ----------
    const moundRow = (G: THREE.Group, mat: THREE.Material, z: number, s: number, y = 0) => {
      for (let i = 0; i < 7; i++) {
        const m = sph(mat, 0.85 * s, -3.3 + i * 1.1, y + 0.18 * s, z + ((i * 29) % 5) / 12 - 0.16, 1.25, 0.62, 1);
        G.add(m);
      }
    };
    {
      const G = this.sandDam;
      moundRow(G, sandM, 3.4, 1.15);
      moundRow(G, ashM, 4.15, 0.8);
      for (const sx of [-1, 1]) { // shovels stuck in the dam
        const sh = new THREE.Group(); sh.position.set(sx * 2.6, 0.55, 3.1); sh.rotation.z = sx * 0.5;
        sh.add(cyl(wood, 0.045, 0.045, 1.5, 0, 0.55, 0, 8));
        sh.add(bx(steelD, -0.2, -0.45, -0.04, 0.2, 0.05, 0.04));
        G.add(sh);
        const sack = sph(M("sack", "#b8a078"), 0.55, sx * 4.6, 0.42, 3.6, 1, 0.85, 1); G.add(sack);
      }
      // seep stream leaking through (shown in shot 11)
      const seepStream = bx(amber, -0.5, 0.02, 3.6, 0.5, 0.16, 9.5);
      seepStream.castShadow = false; this.seep.add(seepStream);
      flame(this.seep, 0, 0.14, 5.2, 0.8, this.riverFlames);
      flame(this.seep, 0.2, 0.14, 7.2, 0.7, this.riverFlames);
      G.add(this.seep);
      R.add(G);
    }
    {
      const G = this.manureDam;
      moundRow(G, manureM, 5.6, 1.45);
      moundRow(G, ashM, 6.55, 1.0);
      moundRow(G, M("tanWaste", "#7d6440"), 4.85, 0.95);
      for (const sx of [-1, 1]) { // carts heaped with manure
        const cart = new THREE.Group(); cart.position.set(sx * 4.9, 0, 5.4); cart.rotation.y = sx * -0.35;
        cart.add(bx(planks, -1.25, 0.85, -0.85, 1.25, 1.5, 0.85));
        cart.add(sph(manureM, 1.05, 0, 1.62, 0, 1.2, 0.55, 0.85));
        for (const wx of [-0.85, 0.85]) for (const wz of [-0.95, 0.95]) {
          const wheel = cyl(wood, 0.52, 0.52, 0.14, wx, 0.52, wz, 16); wheel.rotation.x = Math.PI / 2; cart.add(wheel);
          const hub = cyl(steelD, 0.14, 0.14, 0.2, wx, 0.52, wz, 10); hub.rotation.x = Math.PI / 2; cart.add(hub);
        }
        for (const hz of [-0.5, 0.5]) cart.add(cableBetween(wood, V(1.25, 1.05, hz), V(2.7, 0.45, hz), 0.06));
        G.add(cart);
        const fork = new THREE.Group(); fork.position.set(sx * 3.1, 0.7, 5.0); fork.rotation.z = sx * 0.55;
        fork.add(cyl(wood, 0.045, 0.045, 1.6, 0, 0.6, 0, 8));
        for (const fx of [-0.16, 0, 0.16]) fork.add(bx(steelD, fx - 0.035, -0.5, -0.03, fx + 0.035, 0.05, 0.03));
        G.add(fork);
      }
      R.add(G);
    }

    // ---------- charred aftermath / rebuilt / callback ----------
    {
      const G = this.charred;
      for (const sx of [-1, 1]) {
        G.add(bx(charM, sx > 0 ? 6.55 : -7.1, 0, -6.5, sx > 0 ? 7.1 : -6.55, 6.4, 1.5));
        G.add(bx(charM, sx > 0 ? 6.55 : -7.1, 0, 2.2, sx > 0 ? 7.1 : -6.55, 5.2, 8.6));
        for (let i = 0; i < 5; i++) {
          const rub = sph(M("rubble" + (i % 3), ["#6a625c", "#7a6f66", "#544c48"][i % 3]), 0.5 + (i % 3) * 0.22,
            sx * (5.6 + (i % 2) * 0.8), 0.22, -4.5 + i * 2.6, 1.3, 0.55, 1);
          G.add(rub);
          const beamC = bx(charM, sx * 5.9 - 0.09, 0.12, -3.6 + i * 2.7, sx * 5.9 + 0.09, 0.3, -1.9 + i * 2.7);
          beamC.rotation.y = sx * (0.4 + i * 0.15); G.add(beamC);
        }
      }
      G.add(bx(charM, -7.1, 6.8, -6.95, 7.1, 8.75, -6.8)); // blackened warehouse face band
      for (let i = 0; i < 10; i++) {
        const sm = sph(smokeM, 0.8 + (i % 3) * 0.35, -5 + i * 1.1, 3.2 + (i % 4) * 0.9, -5.6);
        sm.castShadow = false; sm.layers.set(NOINK); this.smoke.push(sm); G.add(sm);
      }
      R.add(G);
    }
    {
      const G = this.rebuilt;
      // fire-brigade cart: red body, hose reel, ladder, brass bell
      const cart = new THREE.Group(); cart.position.set(3.4, 0, 1.2); cart.rotation.y = -0.3;
      cart.add(bx(red, -1.7, 0.95, -0.95, 1.7, 1.75, 0.95));
      cart.add(bx(cream, -1.7, 1.75, -0.95, 1.7, 1.92, 0.95));
      const reel = cyl(wood, 0.78, 0.78, 0.5, -0.7, 2.35, 0, 20); reel.rotation.x = Math.PI / 2; cart.add(reel);
      const hose = mesh(new THREE.TorusGeometry(0.66, 0.2, 10, 24), M("hoseCanvas", "#c9b48a"), -0.7, 2.35, 0);
      cart.add(hose);
      for (const wx of [-1.15, 1.15]) for (const wz of [-1.05, 1.05]) {
        const wheel = cyl(red, 0.62, 0.62, 0.15, wx, 0.62, wz, 18); wheel.rotation.x = Math.PI / 2; cart.add(wheel);
        const hub = cyl(brass, 0.16, 0.16, 0.22, wx, 0.62, wz, 10); hub.rotation.x = Math.PI / 2; cart.add(hub);
      }
      for (const lz of [-0.45, 0.45]) cart.add(bx(wood, -2.1, 2.5, lz - 0.06, 2.1, 2.66, lz + 0.06));
      for (let i = 0; i < 7; i++) cart.add(bx(wood, -1.8 + i * 0.6, 2.5, -0.5, -1.68 + i * 0.6, 2.62, 0.5));
      const bell = sph(brass, 0.34, 1.35, 2.5, 0, 1, 1.15, 1); cart.add(bell);
      cart.add(cyl(steelD, 0.05, 0.05, 0.8, 1.35, 2.05, 0, 8));
      G.add(cart);
      barrel(G, -4.6, 0, -3.6, 1.15); barrel(G, -2.9, 0, -3.6, 1.15); barrel(G, -1.2, 0, -3.6, 1.15);
      barrel(G, 1.2, 0, -3.6, 1.15); barrel(G, 2.9, 0, -3.6, 1.15); barrel(G, 4.6, 0, -3.6, 1.15);
      G.add(cyl(steelD, 0.5, 0.42, 0.95, -4.9, 0.48, 2.8, 16)); // water buckets ready
      G.add(cyl(M("bucketWater2", "#6fb3d9"), 0.44, 0.44, 0.08, -4.9, 0.96, 2.8, 16));
      R.add(G);
    }
    {
      const G = this.callback;
      barrel(G, 0, 0, -2.2, 1.5);
      const lampGlow = sph(new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.6, 0.8) }), 0.3, 2.6, 2.9, -1.4);
      lampGlow.castShadow = false; lampGlow.layers.set(NOINK); G.add(lampGlow);
      G.add(cyl(steelD, 0.07, 0.09, 2.9, 2.6, 1.45, -1.4, 10));
      G.add(bx(black, 2.32, 3.18, -1.68, 2.88, 3.34, -1.12));
      R.add(G);
    }
    for (const fg of FOREGROUND) {
      const o = kitClone(kit, fg.kit, fg.s ?? 1);
      if (!o) continue;
      o.position.set(...fg.pos); o.rotation.y = fg.yaw ?? 0; o.visible = false;
      this.fgs.push({ o, a: fg.a, b: fg.b }); R.add(o);
    }
  }

  private shotSun(id: number, s: ShotDef, L: LightPreset) {
    let v = this.sunCache.get(id);
    if (v) return v;
    let fx = 0, fz = 0;
    for (let f = s.a; f < s.b; f += 3) {
      const c = camAt(id, f), x = c.look[0] - c.pos[0], z = c.look[2] - c.pos[2], n = Math.hypot(x, z) || 1;
      fx += x / n; fz += z / n;
    }
    const n = Math.hypot(fx, fz) || 1; fx /= n; fz /= n;
    const az = THREE.MathUtils.degToRad(L.az), el = THREE.MathUtils.degToRad(L.el);
    const hx = fx * Math.cos(az) - fz * Math.sin(az), hz = fz * Math.cos(az) + fx * Math.sin(az);
    v = new THREE.Vector3(hx * Math.cos(el), Math.sin(el), hz * Math.cos(el)).normalize();
    this.sunCache.set(id, v);
    return v;
  }
  private actor(i: number) { while (this.actors.length <= i) this.actors.push(new Actor(this.root)); return this.actors[i]; }
  private fx(i: number) { while (this.fxs.length <= i) this.fxs.push(new Fx(this.root)); return this.fxs[i]; }

  update(id: number, f: number, cam: THREE.PerspectiveCamera, scene: THREE.Scene) {
    const t = f / FPS, s = SHOTS[id - 1], tau = s.tau(t), L = LIGHTS[s.light];
    const c = camAt(id, f);
    cam.position.set(...c.pos); cam.up.set(0, 1, 0); cam.lookAt(...c.look); cam.rotateZ(c.roll);
    cam.fov = c.fov; cam.near = 0.2; cam.far = 1500; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const focus = V(...c.look), dist = cam.position.distanceTo(focus);
    cam.layers.enable(NOINK);
    const K = LOOK[s.light], sunDir = this.shotSun(id, s, L);
    this.hemi.color.set(L.sky); this.hemi.groundColor.set(L.ground); this.hemi.intensity = L.hemiI;
    this.sun.color.set(L.sunCol); this.sun.intensity = L.sunI;
    let Rr = THREE.MathUtils.clamp(dist * 1.15 + 7, 12, 95);
    if (s.light === "golden") Rr = Math.max(Rr, 30);
    this.sun.position.copy(focus).addScaledVector(sunDir, 220); this.sun.target.position.copy(focus);
    const sc = this.sun.shadow.camera;
    sc.left = -Rr; sc.right = Rr; sc.top = Rr; sc.bottom = -Rr; sc.near = 20; sc.far = 480; sc.updateProjectionMatrix();
    this.sun.shadow.bias = L.bias; this.sun.shadow.normalBias = L.normalBias * (Rr / 12);
    this.fill.intensity = 0;
    TONE.uLitCol.value.set(...L.lit); TONE.uShadeCol.value.set(...L.shade); TONE.uShadeLift.value.set(...L.lift);
    TONE.uLambert.value = L.lambert; TONE.uSideK.value = L.sideK; TONE.uTerm.value = L.term; TONE.uBounce.value.set(...LOOK[s.light].bounce); TONE.uSat.value = LOOK[s.light].sat;
    CHAR.uCharTint.value.set(...L.charTint); CHAR.uCharShade.value = L.charShade; CHAR.uGrad.value = L.charGrad;
    CHAR.uBodyGrad.value = L.bodyGrad; CHAR.uSideTint.value.set(...L.sideTint);
    const su = this.skyMat.uniforms;
    K.sky.c.forEach((h, i) => untone(h, su["c" + i].value));
    const e = K.sky.e.map((deg) => THREE.MathUtils.degToRad(deg));
    su.e.value.set(e[1], e[2], e[3], e[4]);
    this.sky.position.copy(cam.position);
    untone(L.fog, this.fog.color); this.fog.near = L.fogNear; this.fog.far = L.fogFar;
    scene.fog = this.fog; scene.background = null;
    const showSun = s.light === "golden";
    this.sunDisc.visible = this.sunHalo.visible = showSun;
    if (showSun) {
      this.sunDisc.position.copy(cam.position).addScaledVector(sunDir, 900);
      this.sunDisc.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(1.7)));
      this.sunHalo.position.copy(this.sunDisc.position); this.sunHalo.scale.setScalar(2 * 900 * Math.tan(THREE.MathUtils.degToRad(24)));
      (this.sunHalo.material as THREE.SpriteMaterial).color.set(L.sunDisc).multiplyScalar(1.3);
    }
    for (let i = 0; i < this.clouds.length; i++) {
      const m = this.clouds[i], mat = m.material as THREE.MeshBasicMaterial;
      m.lookAt(cam.position.x, m.position.y, cam.position.z);
      mat.map = this.cloudMaps[s.light][i % 4];
      m.visible = true;
    }
    for (const g of this.fgs) g.o.visible = f >= g.a && f < g.b && g.a < s.b && g.b > s.a;

    // ---- sets per shot ----
    const fireOn = id === 1 || id === 3 || id === 4 || id === 5 || id === 6;
    this.fireG.visible = fireOn || id === 7 || id === 10 || id === 11;
    this.river.visible = id === 1 || id === 4 || id === 5 || id === 6 || id === 7 || id === 10 || id === 11;
    this.burst.visible = id === 1 || id === 4;
    this.pigs.visible = id === 2 || id === 6;
    this.cask.visible = id === 8;
    this.analogy.visible = id === 9;
    this.sandDam.visible = id === 10 || id === 11;
    this.seep.visible = id === 11;
    this.manureDam.visible = id === 11 || id === 12;
    this.charred.visible = id === 12 || id === 13;
    this.rebuilt.visible = id === 14;
    this.callback.visible = id === 15;
    const glowOn = fireOn || id === 7 || id === 10 || id === 11;
    for (const g of this.windowGlow) g.visible = glowOn;
    // fire grows in shot 3, dies down in shot 12
    const fireScale = id === 3 ? 0.35 + 0.65 * smooth((tau - 10.6) / 2.4)
      : id === 12 ? Math.max(0.12, 1 - smooth((tau - 49.9) / 2.6)) : 1;
    this.flames.forEach((fl, i) => {
      const flick = 0.86 + 0.22 * Math.sin(t * 9 + i * 2.4) + 0.1 * Math.sin(t * 17 + i);
      fl.scale.set(flick, flick * fireScale * (1 + 0.14 * Math.sin(t * 7 + i * 1.7)), flick);
      fl.rotation.y = t * (1.5 + (i % 4) * 0.4) + i;
    });
    this.riverFlames.forEach((fl, i) => {
      const flick = 0.85 + 0.25 * Math.sin(t * 11 + i * 2.1);
      const die = id === 12 ? Math.max(0.1, 1 - smooth((tau - 49.9) / 2.4)) : 1;
      fl.scale.set(flick, flick * die, flick);
      fl.rotation.y = -t * 2 + i * 1.3;
    });
    this.smoke.forEach((sm, i) => {
      const cyc = ((t * 0.07 + i / 22) % 1);
      sm.position.y = (i < 22 ? 11.5 : 3.0) + cyc * 6.5;
      sm.position.x += Math.sin(t * 0.6 + i) * 0.004;
      const sc2 = (0.8 + cyc * 1.5) * (id === 12 || id === 13 ? 0.75 : 1);
      sm.scale.set(sc2, sc2 * 0.78, sc2);
      (sm.material as THREE.MeshBasicMaterial).opacity = 0.4 * Math.sin(Math.min(1, cyc * 1.15) * Math.PI);
    });
    this.pours.forEach((p, i) => { p.scale.x = p.scale.z = 0.9 + 0.18 * Math.sin(t * 13 + i * 2); });
    this.pigBodies.forEach((p, i) => {
      const alarm = id === 6 ? 1 : 0.25;
      p.position.y = Math.abs(Math.sin(t * (4.5 + i) + i * 2)) * 0.16 * alarm;
      p.rotation.z = Math.sin(t * 6 + i * 2.2) * 0.05 * alarm;
    });
    this.bucket.rotation.z = 0.85 + Math.sin(t * 2.2) * 0.07;

    // ---- cast + effects ----
    const right = V(0, 0, 0).setFromMatrixColumn(cam.matrixWorld, 0);
    const st = stage(id, t, { pos: cam.position, right }, 0);
    splashFx(tau, st); sparkFx(tau, st, 0);
    this.frustum.setFromProjectionMatrix(this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const tint = s.light === "golden" ? "#ffcf9e" : "#ffffff";
    let ai = 0;
    const used: Actor[] = [];
    for (const p of st.places) {
      const sc2 = p.scale ?? 1;
      if (!this.frustum.intersectsSphere(this.sph2.set(this.v.set(p.x, p.y + 1.1 * sc2, p.z), 3.5))) continue;
      const a = this.actor(ai++);
      const [w, h, k] = p.size ?? [300, 500, 0.5];
      a.r = this.pool.req(p.key, w, h, k, p.draw);
      a.mesh.visible = true;
      a.mesh.position.set(p.x, p.y, p.z);
      a.mesh.rotation.set(0, p.yaw ?? Math.atan2(cam.position.x - p.x, cam.position.z - p.z), p.roll ?? 0);
      a.mesh.scale.set(p.mirror ? -sc2 : sc2, sc2, sc2);
      if (a.mat.emissiveMap) a.mat.emissive.set(tint);
      a.mesh.castShadow = L.actorShadow;
      used.push(a);
    }
    for (let i = ai; i < this.actors.length; i++) this.actors[i].mesh.visible = false;
    let fi = 0;
    const fused: Fx[] = [];
    for (const p of st.fx) {
      if (!this.frustum.intersectsSphere(this.sph2.set(this.v.set(p.x, p.y, p.z), Math.max(p.w, p.h)))) continue;
      const e2 = this.fx(fi++);
      e2.r = this.pool.req(p.key, p.cw, p.ch, 1, p.draw);
      e2.use(!!p.soft);
      e2.mesh.visible = true;
      e2.mesh.position.set(p.x, p.y, p.z);
      if (p.flat) e2.mesh.rotation.set(-Math.PI / 2, 0, p.rot ?? 0);
      else { e2.mesh.quaternion.copy(cam.quaternion); e2.mesh.rotateZ(p.rot ?? 0); }
      e2.mesh.scale.set(p.w, p.h, 1);
      fused.push(e2);
    }
    for (let i = fi; i < this.fxs.length; i++) this.fxs[i].mesh.visible = false;
    this.pool.flush();
    for (const a of used) a.bind();
    for (const e2 of fused) e2.bind();
    return focus;
  }
}
