import * as T from 'three';
import { GAP, O as O_INDEX, SLANT, bolt as boltOutlineFlat, letters as outlines, type Point } from './outlines';

export type Mood = 'calm' | 'recording' | 'live';
export type LivingNameOptions = { ground?: string; still?: boolean; maxRatio?: number; mood?: Mood };

type Outline = T.Vector2[];
type Light = { value: number };
type Metal = T.MeshStandardMaterial & { userData: { heat: Light } };
type LetterBody = {
  pivot: T.Group; edge: T.LineSegments<T.EdgesGeometry, T.LineBasicMaterial>; front: Metal; side: Metal; home: number; outline: Outline; index: number;
  heat: number; kick: number; spin: number; spinV: number; lift: number; liftV: number; push: number; pushV: number;
};
type Path = (along: number) => T.Vector3;
type ArcLook = { life?: number; width?: number; rough?: number; delay?: number; power?: number };
type Arc = { mesh: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; path: Path; life: number; full: number; width: number; rough: number; next: number; power: number };
type Feel = { glow: string; accent: string; every: [number, number]; energy: number };

/**
 * The Bragbolt name in 3D: metal letters that breathe one after another while current crawls over them, and
 * lightning that strikes the bolt in the O. Nothing is prerecorded, so no two strikes look the same.
 * It draws only while it can be seen and its window is in front, so it never costs a game any frames.
 */
export type LivingNameHandle = { mood(next: Mood): void; strike(): void; dispose(): void };

export function createLivingName(canvas: HTMLCanvasElement, options: LivingNameOptions = {}): LivingNameHandle {
  const GROUND = new T.Color(options.ground || '#050A28');
  const MOODS: Record<Mood, Feel> = {
    calm: { glow: '#5F80FF', accent: '#A98BFF', every: [3.6, 6.5], energy: 0.55 },
    recording: { glow: '#FF4D5E', accent: '#FF9A7A', every: [3.2, 5], energy: 0.8 },
    live: { glow: '#9A6BFF', accent: '#6FE0FF', every: [1.9, 3.4], energy: 1 }
  };

  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'low-power' });
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.setClearColor(GROUND, 1);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(26, 2, 1, 600);
  const word = new T.Group();
  scene.add(word);

  // Reflections: a few glowing panels in a dark room, drawn here and baked once.
  {
    const room = new T.Scene();
    room.background = new T.Color('#03051a');
    const panel = (color: string, power: number, w: number, h: number, x: number, y: number, z: number) => {
      const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power), side: T.DoubleSide }));
      mesh.position.set(x, y, z);
      mesh.lookAt(0, 0, 0);
      room.add(mesh);
    };
    panel('#dfe7ff', 7, 16, 1.6, 0, 9, 5);
    panel('#4b6bff', 4, 7, 12, -12, 1, 4);
    panel('#8a5bff', 4, 7, 12, 12, 0, 3);
    panel('#ffffff', 5, 1, 9, 5, 2, 11);
    panel('#2036c8', 2, 20, 5, 0, -9, 4);
    const baker = new T.PMREMGenerator(renderer);
    scene.environment = baker.fromScene(room, 0.03).texture;
    baker.dispose();
  }

  const shared = {
    uTime: { value: 0 }, uGlow: { value: new T.Color(MOODS[options.mood || 'calm'].glow) }, uAccent: { value: new T.Color(MOODS[options.mood || 'calm'].accent) }, uEnergy: { value: 0.55 }
  };

  // Brushed metal with current crawling under its surface.
  function metal(color: string, roughness: number, veins: number, face = 0): Metal {
    const own = { uHeat: { value: 0 }, uSeed: { value: Math.random() * 40 } };
    const material = new T.MeshStandardMaterial({ color, metalness: 1, roughness, envMapIntensity: 1.25 });
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, shared, own);
      shader.vertexShader = 'varying vec3 vP;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
      shader.fragmentShader = `
        varying vec3 vP; uniform float uTime, uEnergy, uHeat, uSeed; uniform vec3 uGlow, uAccent;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
          return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
        float fbm(vec2 p){ return noise(p)*0.55 + noise(p*2.1+7.0)*0.3 + noise(p*4.3+3.0)*0.15; }
      ` + shader.fragmentShader.replace('#include <color_fragment>', `
        #include <color_fragment>
        // A horizon like polished chrome, drifting slowly so the metal never sits still.
        float high = (vP.y + 5.0) / 10.0;
        float horizon = 0.47 + 0.07*sin(uTime*0.6 + uSeed) + vP.x*0.012;
        vec3 above = mix(vec3(0.16,0.27,1.0), vec3(0.86,0.91,1.0), smoothstep(horizon, 1.0, high));
        vec3 below = mix(vec3(0.20,0.08,0.62), vec3(0.03,0.05,0.34), smoothstep(0.0, horizon, high));
        vec3 chrome = mix(below, above, smoothstep(horizon-0.012, horizon+0.012, high));
        diffuseColor.rgb = mix(diffuseColor.rgb, chrome, ${face.toFixed(2)});
      `).replace('#include <emissivemap_fragment>', `
        #include <emissivemap_fragment>
        totalEmissiveRadiance += chrome * ${(face * 0.3).toFixed(2)};
        float sweep = fract(uTime*0.13 - 0.05*uSeed) * 30.0 - 12.0;
        totalEmissiveRadiance += vec3(0.75,0.83,1.0) * ${(face * 0.5).toFixed(2)} * smoothstep(1.5, 0.0, abs(vP.x + vP.y*0.6 - sweep));
        vec2 q = vP.xy * 0.34 + uSeed;
        float a = fbm(q + vec2(uTime*0.16, -uTime*0.22));
        float line = abs(a - 0.5 + 0.12*sin(uTime*0.5 + uSeed));
        float vein = smoothstep(0.035, 0.0, line) + 0.32*smoothstep(0.13, 0.0, line);
        float pulse = 0.55 + 0.45*sin(uTime*2.1 - vP.y*0.5 + uSeed);
        float foot = smoothstep(1.5, -5.5, vP.y);
        totalEmissiveRadiance += uGlow * vein * pulse * uEnergy * ${veins.toFixed(2)};
        totalEmissiveRadiance += uAccent * foot * 0.10 * uEnergy;
        totalEmissiveRadiance += mix(uGlow, vec3(0.9,0.95,1.0), 0.45) * uHeat * (0.28 + 1.5*vein);
      `);
    };
    material.userData.heat = own.uHeat;
    return material as unknown as Metal;
  }

  const DEPTH = 2.6;
  const extrude = { depth: DEPTH, bevelEnabled: true, bevelThickness: 0.42, bevelSize: 0.26, bevelOffset: -0.2, bevelSegments: 3, curveSegments: 1 };
  const toShape = (outline: Point[], holes: Point[][], map: (point: Point) => T.Vector2) => {
    const shape = new T.Shape(outline.map(map));
    holes.forEach(hole => shape.holes.push(new T.Path(hole.map(map))));
    return shape;
  };

  const total = outlines.reduce((sum, letter) => sum + letter.w + (letter.kern || 0), 0) + GAP * (outlines.length - 1);
  const letters: LetterBody[] = [];
  let x = -total / 2;
  outlines.forEach((letter, index) => {
    const map = ([px, py]: Point) => new T.Vector2(px - letter.w / 2 + (py - 5) * SLANT, py - 5);
    const geometry = new T.ExtrudeGeometry(toShape(letter.o, letter.h, map), extrude);
    geometry.translate(0, 0, -DEPTH / 2);
    const front = metal('#6d86ff', 0.24, 1.5, 1), side = metal('#3a49d8', 0.3, 0.7);
    const mesh = new T.Mesh(geometry, [front, side]);
    const edge = new T.LineSegments(new T.EdgesGeometry(geometry, 38), new T.LineBasicMaterial({ color: '#9fb4ff', transparent: true, opacity: 0.5, blending: T.AdditiveBlending, depthWrite: false }));
    mesh.add(edge);
    const pivot = new T.Group();
    pivot.position.x = x + letter.w / 2;
    pivot.add(mesh);
    word.add(pivot);
    letters.push({ pivot, edge, front, side, home: pivot.position.x, outline: letter.o.map(map), heat: 0, kick: 0, spin: 0, spinV: 0, lift: 0, liftV: 0, push: 0, pushV: 0, index });
    x += letter.w + GAP + (letter.kern || 0);
  });

  // The bolt itself: brighter, sharper and in front.
  const O = letters[O_INDEX];
  const boltMap = ([px, py]: Point) => new T.Vector2(px - outlines[O_INDEX].w / 2 + (py - 5) * 0.06, py - 5);
  const boltGeometry = new T.ExtrudeGeometry(toShape(boltOutlineFlat, [], boltMap), { ...extrude, depth: 1.3, bevelThickness: 0.5, bevelSize: 0.34, bevelOffset: -0.3 });
  boltGeometry.translate(0, 0, DEPTH / 2 + 0.3);
  const boltFront = metal('#f4f7ff', 0.16, 0.4);
  const bolt = new T.Mesh(boltGeometry, [boltFront, metal('#8d9dff', 0.25, 0.8)]);
  O.pivot.add(bolt);
  const boltOutline = boltOutlineFlat.map(boltMap);

  // Soft light, as camera-facing cards.
  const glowMaterial = (color: string, strength: number) => new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    uniforms: { c: { value: new T.Color(color) }, s: { value: strength } },
    vertexShader: 'varying vec2 u; void main(){ u = uv*2.0-1.0; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: 'varying vec2 u; uniform vec3 c; uniform float s; void main(){ float d = max(0.0, 1.0-length(u)); gl_FragColor = vec4(c*d*d*s, 1.0); }'
  });
  const halo = new T.Mesh(new T.PlaneGeometry(110, 42), glowMaterial(MOODS.calm.glow, 0.3));
  halo.position.z = -14;
  scene.add(halo);
  const core = new T.Mesh(new T.PlaneGeometry(26, 34), glowMaterial('#8fa6ff', 0.5));
  core.position.z = -3;
  O.pivot.add(core);

  const key = new T.DirectionalLight('#dfe6ff', 1.5);
  key.position.set(-14, 22, 30);
  const flash = new T.PointLight('#cfdcff', 0, 90, 1.6);
  scene.add(key, flash);

  // ---- lightning -------------------------------------------------------
  const N = 30;
  const arcMaterial = () => new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
    uniforms: { c: { value: new T.Color('#8fa6ff') }, a: { value: 0 }, head: { value: 1 } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
    fragmentShader: `varying vec2 u; uniform vec3 c; uniform float a, head;
      void main(){ float d = 1.0-abs(u.y*2.0-1.0);
        float hot = smoothstep(0.80, 0.97, d), glow = pow(d, 3.2)*0.55;
        float ends = smoothstep(0.0, 0.04, u.x)*smoothstep(1.0, 0.94, u.x), shown = smoothstep(head+0.02, head-0.02, u.x);
        gl_FragColor = vec4((c*glow + mix(c, vec3(1.0), 0.8)*hot)*a*ends*shown, 1.0); }`
  });
  const arcs = Array.from({ length: 16 }, (): Arc => {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array(N * 6), 3));
    const uv = new Float32Array(N * 4), index = [];
    for (let i = 0; i < N; i++) {
      uv.set([i / (N - 1), 0, i / (N - 1), 1], i * 4);
      if (i < N - 1) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    geometry.setAttribute('uv', new T.BufferAttribute(uv, 2));
    geometry.setIndex(index);
    const mesh = new T.Mesh(geometry, arcMaterial());
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, path: () => new T.Vector3(), life: 0, full: 1, width: 1, rough: 1, next: 0, power: 1 };
  });

  const random = (a: number, b: number) => a + Math.random() * (b - a);
  const pick = <Item,>(list: Item[]) => list[Math.floor(Math.random() * list.length)];
  const toWorld = (letter: LetterBody, point: { x: number; y: number }, z = DEPTH / 2 + 0.7) => letter.pivot.localToWorld(new T.Vector3(point.x, point.y, z));

  function jagged(roughness: number) {
    const offsets = new Float32Array(N);
    (function split(from: number, to: number, size: number) {
      if (to - from < 2) return;
      const middle = (from + to) >> 1;
      offsets[middle] = (offsets[from] + offsets[to]) / 2 + random(-size, size);
      split(from, middle, size * 0.56);
      split(middle, to, size * 0.56);
    })(0, N - 1, roughness);
    return offsets;
  }

  /** `path(s)` gives the calm line from 0 to 1; the arc jitters around it. */
  function fire(path: Path, { life = 0.35, width = 1.5, rough = 1.2, delay = 0, power = 1 }: ArcLook = {}) {
    const arc = arcs.find(item => item.life <= 0);
    if (!arc) return;
    Object.assign(arc, { path, life: life + delay, full: life, width, rough, next: 0, power });
    arc.mesh.material.uniforms.c.value.copy(shared.uGlow.value);
  }

  function shapeArc(arc: Arc) {
    const offsets = jagged(arc.rough), points: T.Vector3[] = [];
    for (let i = 0; i < N; i++) points.push(arc.path(i / (N - 1)));
    const position = arc.mesh.geometry.attributes.position as T.BufferAttribute;
    const along = new T.Vector3();
    const moved = points.map((point, i) => {
      along.subVectors(points[Math.min(N - 1, i + 1)], points[Math.max(0, i - 1)]).normalize();
      return new T.Vector3(point.x - along.y * offsets[i], point.y + along.x * offsets[i], point.z);
    });
    moved.forEach((point, i) => {
      along.subVectors(moved[Math.min(N - 1, i + 1)], moved[Math.max(0, i - 1)]).normalize();
      const w = arc.width / 2;
      position.setXYZ(i * 2, point.x - along.y * w, point.y + along.x * w, point.z);
      position.setXYZ(i * 2 + 1, point.x + along.y * w, point.y - along.x * w, point.z);
    });
    position.needsUpdate = true;
  }

  const straight = (a: () => T.Vector3, b: () => T.Vector3): Path => s => a().lerp(b(), s);

  /** Current running round part of a letter's own outline. */
  function crawl(letter: LetterBody, outline: Outline = letter.outline, z?: number) {
    const count = outline.length, start = Math.floor(Math.random() * count), span = Math.min(count - 1, 3 + Math.floor(Math.random() * 3));
    const points = Array.from({ length: span + 1 }, (_, i) => outline[(start + i) % count]);
    const lengths = points.slice(1).map((point, i) => point.distanceTo(points[i]));
    const sum = lengths.reduce((a, b) => a + b, 0);
    fire(s => {
      let left = s * sum, i = 0;
      while (i < lengths.length - 1 && left > lengths[i]) left -= lengths[i++];
      const flat = points[i].clone().lerp(points[i + 1], Math.min(1, left / lengths[i]));
      return toWorld(letter, flat, z);
    }, { life: random(0.45, 0.8), width: 1.05, rough: 0.32, power: 0.85 });
  }

  /** A spark jumping the gap between two neighbours. */
  function jump() {
    const i = Math.floor(Math.random() * (letters.length - 1)), a = letters[i], b = letters[i + 1];
    const right = [...a.outline].sort((p, q) => q.x - p.x).slice(0, 4), left = [...b.outline].sort((p, q) => p.x - q.x).slice(0, 4);
    const p = pick(right), q = pick(left);
    fire(straight(() => toWorld(a, p), () => toWorld(b, q)), { life: random(0.25, 0.45), width: 1.2, rough: 0.7 });
    a.heat = Math.max(a.heat, 0.3);
    b.heat = Math.max(b.heat, 0.3);
  }

  // ---- sparks ----------------------------------------------------------
  const SPARKS = 90;
  const sparkGeometry = new T.BufferGeometry();
  const sparkPosition = new Float32Array(SPARKS * 3).fill(9999), sparkLight = new Float32Array(SPARKS);
  sparkGeometry.setAttribute('position', new T.BufferAttribute(sparkPosition, 3));
  sparkGeometry.setAttribute('light', new T.BufferAttribute(sparkLight, 1));
  const sparkMaterial = new T.ShaderMaterial({
    transparent: true, depthWrite: false, blending: T.AdditiveBlending, uniforms: { c: shared.uGlow, k: { value: 1 } },
    vertexShader: 'attribute float light; varying float l; uniform float k; void main(){ l = light; vec4 p = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*p; gl_PointSize = (2.0+5.0*light)*k; }',
    fragmentShader: 'varying float l; uniform vec3 c; void main(){ float d = max(0.0, 1.0-2.0*length(gl_PointCoord-0.5)); gl_FragColor = vec4(mix(c, vec3(1.0), 0.6)*d*l*1.6, 1.0); }'
  });
  const sparkPoints = new T.Points(sparkGeometry, sparkMaterial);
  sparkPoints.frustumCulled = false;
  scene.add(sparkPoints);
  const sparks = Array.from({ length: SPARKS }, () => ({ v: new T.Vector3(), life: 0, full: 1 }));
  let nextSpark = 0;
  function burst(at: T.Vector3, count: number, speed: number) {
    for (let n = 0; n < count; n++) {
      const i = nextSpark++ % SPARKS, angle = Math.random() * Math.PI * 2, force = speed * random(0.3, 1);
      sparks[i].v.set(Math.cos(angle) * force, Math.sin(angle) * force * 0.9 + speed * 0.25, random(0, speed * 0.5));
      sparks[i].life = sparks[i].full = random(0.5, 1.25);
      sparkPosition.set([at.x, at.y, at.z], i * 3);
    }
  }

  // ---- behaviour -------------------------------------------------------
  let mood: Mood = options.mood || 'calm';
  let clock = 0, nextStrike = 1.1, nextCrawl = 0.2, nextJump = 0.8, charging = 0, flashPower = 0, boltHeat = 0;
  const pointer = { x: 0, y: 0, sx: 0, sy: 0 };

  function hit() {
    const top = () => toWorld(O, boltOutline[0], DEPTH / 2 + 2.2), tip = () => toWorld(O, boltOutline[3], DEPTH / 2 + 2.2);
    const sky = new T.Vector3(O.home + random(3, 11), view.h / 2 + 4, 4);
    fire(straight(() => sky.clone(), top), { life: 0.5, width: 3.2, rough: 2.6, power: 1.35 });
    fire(straight(() => sky.clone().setX(sky.x + 5), () => toWorld(letters[7], letters[7].outline[3])), { life: 0.32, width: 1.5, rough: 2.2, delay: 0.05 });
    // The charge leaves through the letters, outwards from the O.
    [[5, 4, 3, 2, 1, 0], [5, 6, 7]].forEach(route => route.slice(1).forEach((to, n) => {
      const a = letters[route[n]], b = letters[to];
      const p = pick(a.outline), q = pick(b.outline);
      fire(straight(() => toWorld(a, p), () => toWorld(b, q)), { life: 0.38, width: 1.7, rough: 1.5, delay: 0.05 + n * 0.055 });
    }));
    letters.forEach(letter => {
      const distance = Math.abs(letter.index - O_INDEX);
      letter.kick = 0.02 + distance * 0.055;
    });
    boltHeat = 1;
    flashPower = 1;
    const at = tip();
    burst(at, 34, 17);
    burst(top(), 14, 11);
    flash.position.copy(toWorld(O, { x: 0, y: 2 }, 12));
  }

  function strike() { if (!charging) charging = 0.26; }

  const view = { w: 10, h: 10 };
  function resize() {
    const box = canvas.getBoundingClientRect(), w = Math.max(1, box.width), h = Math.max(1, box.height);
    const ratio = Math.min(options.maxRatio || 2, window.devicePixelRatio || 1);
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const half = Math.tan(camera.fov * Math.PI / 360);
    const distance = Math.max((total + 9) / (2 * half * camera.aspect), 25 / (2 * half));
    camera.position.set(0, 0, distance);
    camera.updateProjectionMatrix();
    view.h = 2 * half * distance;
    view.w = view.h * camera.aspect;
    halo.scale.set(1, Math.min(1, view.h * 0.95 / 42), 1);
    sparkMaterial.uniforms.k.value = ratio * Math.min(1.6, Math.max(0.6, h / 420));
  }

  function step(dt: number) {
    clock += dt;
    shared.uTime.value = clock;
    const ease = 1 - Math.exp(-dt * 3.2);
    shared.uGlow.value.lerp(moodColors[mood].glow, ease);
    shared.uAccent.value.lerp(moodColors[mood].accent, ease);
    shared.uEnergy.value += (MOODS[mood].energy - shared.uEnergy.value) * ease;
    halo.material.uniforms.c.value.copy(shared.uGlow.value);

    if (charging) {
      charging -= dt;
      if (charging <= 0) { charging = 0; hit(); nextStrike = random(...MOODS[mood].every); }
    } else if ((nextStrike -= dt) <= 0) strike();
    if ((nextCrawl -= dt) <= 0) {
      if (Math.random() < 0.3) crawl(O, boltOutline, DEPTH / 2 + 2.3); else crawl(pick(letters));
      nextCrawl = random(0.22, 0.6) / (0.5 + MOODS[mood].energy);
    }
    if ((nextJump -= dt) <= 0) { jump(); nextJump = random(0.7, 1.9) / (0.5 + MOODS[mood].energy); }

    pointer.sx += (pointer.x - pointer.sx) * (1 - Math.exp(-dt * 5));
    pointer.sy += (pointer.y - pointer.sy) * (1 - Math.exp(-dt * 5));
    word.rotation.y = pointer.sx * 0.3 + Math.sin(clock * 0.42) * 0.11;
    word.rotation.x = pointer.sy * 0.16 + Math.sin(clock * 0.55 + 1) * 0.05;
    const squeeze = charging ? 1 - 0.035 * Math.sin((1 - charging / 0.26) * Math.PI / 2) : 1;

    for (const letter of letters) {
      const phase = clock * 1.25 - letter.index * 0.62;
      if (letter.kick > 0 && (letter.kick -= dt) <= 0) {
        letter.heat = 1;
        letter.liftV += 13;
        letter.pushV += 20;
        letter.spinV += (letter.index < O_INDEX ? -1 : 1) * 2.1;
      }
      for (const part of ['lift', 'push', 'spin'] as const) {
        letter[`${part}V`] += (-letter[part] * 120 - letter[`${part}V`] * 9) * dt;
        letter[part] += letter[`${part}V`] * dt;
      }
      // One breath travels through the name: each letter rises and swells in turn.
      const breath = Math.sin(phase);
      letter.pivot.position.set(letter.home * squeeze, breath * 0.34 + letter.lift, letter.push + Math.sin(phase * 0.8) * 0.4);
      letter.pivot.rotation.set(Math.sin(phase * 0.7) * 0.05, Math.sin(phase * 0.6 + 0.8) * 0.13 + letter.spin, 0);
      letter.pivot.scale.setScalar((1 + 0.016 * breath) * (charging ? 0.985 : 1));
      letter.heat *= Math.exp(-dt * 2.6);
      const gather = charging ? 0.22 : 0;
      letter.front.userData.heat.value = letter.heat + gather;
      letter.side.userData.heat.value = letter.heat * 0.8 + gather;
      letter.edge.material.color.copy(shared.uGlow.value).lerp(white, 0.35);
      letter.edge.material.opacity = 0.45 + 0.22 * breath + letter.heat * 0.7;
    }
    boltHeat *= Math.exp(-dt * 1.7);
    const beat = 0.5 + 0.5 * Math.sin(clock * 2.4);
    bolt.material.forEach(material => { material.userData.heat.value = 1.15 + beat * 0.5 + boltHeat * 0.9 + (charging ? 0.5 : 0); });
    core.material.uniforms.c.value.copy(shared.uGlow.value).lerp(white, 0.15);
    core.material.uniforms.s.value = 0.6 + beat * 0.3 + boltHeat * 0.9;
    flashPower *= Math.exp(-dt * 4.5);
    flash.color.copy(shared.uGlow.value).lerp(white, 0.5);
    flash.intensity = flashPower * 9;
    halo.material.uniforms.s.value = 0.26 + 0.05 * Math.sin(clock * 1.25) + flashPower * 0.22;

    word.updateMatrixWorld(true);
    for (const arc of arcs) {
      if (arc.life <= 0) { arc.mesh.visible = false; continue; }
      arc.life -= dt;
      const shown = arc.life > 0 && arc.life <= arc.full;
      arc.mesh.visible = shown;
      if (!shown) continue;
      const age = 1 - arc.life / arc.full;
      if ((arc.next -= dt) <= 0) { shapeArc(arc); arc.next = 0.055; }
      arc.mesh.material.uniforms.head.value = Math.min(1.05, age * 7);
      arc.mesh.material.uniforms.a.value = arc.power * Math.pow(1 - age, 0.7) * (0.85 + 0.15 * Math.sin(clock * 70));
    }
    sparks.forEach((spark, i) => {
      if (spark.life <= 0) { sparkLight[i] = 0; return; }
      spark.life -= dt;
      spark.v.y -= 22 * dt;
      spark.v.multiplyScalar(Math.exp(-dt * 0.9));
      sparkPosition[i * 3] += spark.v.x * dt;
      sparkPosition[i * 3 + 1] += spark.v.y * dt;
      sparkPosition[i * 3 + 2] += spark.v.z * dt;
      sparkLight[i] = Math.max(0, spark.life / spark.full);
    });
    sparkGeometry.attributes.position.needsUpdate = sparkGeometry.attributes.light.needsUpdate = true;
  }

  const white = new T.Color('#ffffff');
  const colorsOf = (name: Mood) => ({ glow: new T.Color(MOODS[name].glow), accent: new T.Color(MOODS[name].accent) });
  const moodColors = { calm: colorsOf('calm'), recording: colorsOf('recording'), live: colorsOf('live') };

  // Runs only while it can be seen, at 60 frames at most.
  let frame = 0, last = 0, seen = true;
  const still = options.still;
  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    if (now - last < 15) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    step(dt);
    renderer.render(scene, camera);
  }
  const play = () => {
    cancelAnimationFrame(frame);
    if (still || !seen || document.hidden || !document.hasFocus()) return;
    last = performance.now();
    frame = requestAnimationFrame(tick);
  };
  const poster = () => { step(0.016); renderer.render(scene, camera); };
  // Between two screens the canvas has no size. Keep the last one until it is shown again.
  const sizes = new ResizeObserver(() => { if (canvas.clientWidth) { resize(); renderer.render(scene, camera); } });
  const sight = new IntersectionObserver(([entry]) => { seen = entry.isIntersecting; play(); });
  const move = (event: PointerEvent) => {
    pointer.x = event.clientX / innerWidth * 2 - 1;
    pointer.y = event.clientY / innerHeight * 2 - 1;
  };
  addEventListener('pointermove', move);
  document.addEventListener('visibilitychange', play);
  addEventListener('focus', play);
  addEventListener('blur', play);
  resize();
  if (still) { for (let i = 0; i < 40; i++) step(0.016); }
  poster();
  sizes.observe(canvas);
  sight.observe(canvas);
  play();

  return {
    mood(next: Mood) { mood = next; if (still) { for (let i = 0; i < 90; i++) step(0.016); poster(); } },
    strike: () => { if (!still) strike(); },
    dispose() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      sight.disconnect();
      removeEventListener('pointermove', move);
      document.removeEventListener('visibilitychange', play);
      removeEventListener('focus', play);
      removeEventListener('blur', play);
      scene.traverse(item => {
        const { geometry, material } = item as T.Mesh;
        geometry?.dispose();
        [material].flat().forEach(part => part?.dispose());
      });
      scene.environment?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    }
  };
}
