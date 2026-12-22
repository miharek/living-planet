import {
  GLSL3,
  type Material,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RawShaderMaterial,
  RepeatWrapping,
  LinearMipmapLinearFilter,
  Scene,
  type Texture,
  WebGLArrayRenderTarget,
  type WebGLRenderer,
} from 'three';

/**
 * What surfaces are made of: plaster, shingles, bark, brick, leaves, grass and so on. Each skin is
 * one layer of a texture drawn once on the graphics chip at the start, so nothing is downloaded.
 * A layer holds the slope of its relief (red, green), its tone (blue) and its cut-out (alpha);
 * the colour stays the model's own. Geometry says which skin it wears, and where on it each
 * corner lies, in its `skin` attribute: u, v, layer.
 */
export const SKIN = {
  /** Smooth, as painted clay: skin, cloth, metal, glass. */
  plain: 0,
  plaster: 1,
  shingle: 2,
  wood: 3,
  plank: 4,
  masonry: 5,
  brick: 6,
  rock: 7,
  leaf: 8,
  straw: 9,
  grass: 10,
  dirt: 11,
  cobble: 12,
  /** Needles hanging down a pine's tier. */
  bough: 13,
} as const;
export type Skin = (typeof SKIN)[keyof typeof SKIN];
const LAYERS = Object.keys(SKIN).length;
const SIZE = 512;

/** How much of the world, in cells, one repeat of each skin covers. */
export const SKIN_SPAN: Record<Skin, number> = {
  [SKIN.plain]: 1,
  [SKIN.plaster]: 0.6,
  [SKIN.shingle]: 0.42,
  [SKIN.wood]: 0.3,
  [SKIN.plank]: 0.3,
  [SKIN.masonry]: 0.36,
  [SKIN.brick]: 0.3,
  [SKIN.rock]: 0.7,
  [SKIN.leaf]: 0.3,
  [SKIN.straw]: 0.3,
  [SKIN.grass]: 0.9,
  [SKIN.dirt]: 0.8,
  [SKIN.cobble]: 0.75,
  [SKIN.bough]: 0.36,
};

const PAINT = /* glsl */ `
precision highp float;
uniform float uLayer;
in vec2 vAt;
out vec4 paint;

float rnd(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
/** Noise that repeats every \`per\` steps, so each layer tiles without a seam. */
float noise(vec2 p, vec2 per) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  vec2 a = mod(i, per), b = mod(i + 1.0, per);
  return mix(mix(rnd(a), rnd(vec2(b.x, a.y)), f.x), mix(rnd(vec2(a.x, b.y)), rnd(b), f.x), f.y);
}
float fbm(vec2 p, vec2 per) {
  float s = 0.0, w = 0.5;
  for (int i = 0; i < 4; i++) { s += w * noise(p, per); p *= 2.0; per *= 2.0; w *= 0.5; }
  return s / 0.9375;
}
/** Nearest and second nearest scattered point, and the nearest one's own number. */
vec3 cells(vec2 p, float per) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y);
    vec2 c = mod(i + g, per);
    vec2 r = g + 0.15 + 0.7 * vec2(rnd(c), rnd(c + 71.0)) - f;
    float d = length(r);
    if (d < d1) { d2 = d1; d1 = d; id = rnd(c + 13.0); } else if (d < d2) d2 = d;
  }
  return vec3(d1, d2, id);
}
/** Blocks in courses: distance in from any joint, the block's number, place up it, and distance in from its sides. */
vec4 courses(vec2 p, float rows, float cols, float wander) {
  float y = p.y * rows, r = floor(y), x = p.x * cols + 0.5 * mod(r, 2.0);
  float c = floor(x);
  float left = c + wander * (rnd(vec2(mod(c, cols), r + 5.0)) - 0.5);
  float right = c + 1.0 + wander * (rnd(vec2(mod(c + 1.0, cols), r + 5.0)) - 0.5);
  if (x < left) { right = left; c -= 1.0; left = c + wander * (rnd(vec2(mod(c, cols), r + 5.0)) - 0.5); }
  else if (x > right) { left = right; c += 1.0; right = c + 1.0 + wander * (rnd(vec2(mod(c + 1.0, cols), r + 5.0)) - 0.5); }
  float in_x = min(x - left, right - x) / cols, in_y = min(fract(y), 1.0 - fract(y)) / rows;
  return vec4(min(in_x, in_y), rnd(vec2(mod(c, cols), r + 31.0)), fract(y), in_x);
}
/** Relief, tone and cut-out of the layer at a point of its unit square. */
vec3 look(vec2 p) {
  p = fract(p);
  float fine = fbm(p * 32.0, vec2(32.0));
  float broad = fbm(p * 5.0, vec2(5.0));
  if (uLayer < 0.5) return vec3(0.25 * fine, 0.94 + 0.12 * broad, 1.0);
  if (uLayer < 1.5) { // plaster: trowel marks and stains
    float trowel = fbm(p * vec2(9.0, 14.0), vec2(9.0, 14.0));
    return vec3(0.9 * trowel + 0.35 * fine, 0.76 + 0.3 * broad + 0.12 * fine, 1.0);
  }
  if (uLayer < 2.5) { // shingles: each course laps the one below
    vec2 q = p + vec2(0.0, 0.012 * (rnd(vec2(floor(p.x * 32.0), 3.0)) - 0.5));
    vec4 s = courses(fract(q), 8.0, 8.0, 0.3);
    float lap = 1.0 - s.z;
    float gap = smoothstep(0.0, 0.008, s.w);
    float grain = noise(p * vec2(96.0, 12.0), vec2(96.0, 12.0));
    float shade = mix(0.42, 1.0, smoothstep(1.0, 0.72, s.z));
    return vec3((1.9 * lap + 0.7 * s.y + 0.25 * grain) * mix(0.35, 1.0, gap),
      (0.66 + 0.5 * s.y + 0.14 * grain) * shade * mix(0.5, 1.0, gap), 1.0);
  }
  if (uLayer < 3.5) { // wood: grain along u
    float warp = fbm(p * vec2(3.0, 6.0), vec2(3.0, 6.0));
    float grain = noise(vec2(p.x * 4.0, p.y * 40.0 + 6.0 * warp), vec2(4.0, 40.0));
    float line = smoothstep(0.62, 0.8, noise(vec2(p.x * 3.0, p.y * 22.0 + 5.0 * warp), vec2(3.0, 22.0)));
    return vec3(1.1 * grain - 0.9 * line, 0.74 + 0.36 * grain + 0.14 * warp - 0.24 * line, 1.0);
  }
  if (uLayer < 4.5) { // planks: five boards along u
    float b = p.y * 5.0, id = rnd(vec2(floor(b), 9.0)), f = min(fract(b), 1.0 - fract(b));
    float grain = noise(vec2(p.x * 4.0 + 17.0 * floor(id * 8.0), p.y * 60.0), vec2(4.0, 60.0));
    float butt = abs(fract(p.x + id) - 0.5);
    float joint = smoothstep(0.02, 0.09, f) * smoothstep(0.0, 0.008, butt);
    return vec3(1.6 * joint + 0.5 * grain, (0.7 + 0.3 * id + 0.22 * grain) * mix(0.35, 1.0, joint), 1.0);
  }
  if (uLayer < 5.5) { // masonry: dressed stones of many widths
    vec2 q = p + 0.008 * vec2(sin(p.y * 37.7), sin(p.x * 31.4));
    vec4 s = courses(fract(q), 6.0, 4.0, 0.55);
    float up = smoothstep(0.004, 0.03, s.x);
    return vec3(2.6 * up + 0.8 * fine + 0.5 * s.y,
      mix(0.5, 0.74 + 0.36 * s.y + 0.16 * (fine - 0.5), up), 1.0);
  }
  if (uLayer < 6.5) { // brick
    vec4 s = courses(p, 8.0, 4.0, 0.06);
    float up = smoothstep(0.006, 0.018, s.x);
    return vec3(1.7 * up + 0.5 * fine, mix(1.22, 0.68 + 0.42 * s.y + 0.16 * (fine - 0.5), up), 1.0);
  }
  if (uLayer < 7.5) { // rock: broken faces with cracks
    vec2 q = p * 4.0 + 0.7 * (broad - 0.5);
    vec3 s = cells(q, 4.0);
    float crack = smoothstep(0.0, 0.09, s.y - s.x);
    float strata = fbm(p * vec2(4.0, 16.0), vec2(4.0, 16.0));
    return vec3(1.6 * strata + 0.9 * fine + 0.9 * crack + 1.2 * s.z,
      (0.72 + 0.26 * strata + 0.18 * fine + 0.12 * s.z) * mix(0.72, 1.0, crack), 1.0);
  }
  if (uLayer < 8.5) { // leaves: single leaves in layers, dark and open between them
    float h = 0.0, tone = 0.3;
    for (int i = 0; i < 3; i++) {
      float per = 13.0 + 3.0 * float(i);
      vec2 q = p * per + float(i) * 0.37;
      vec2 c = floor(q);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 g = c + vec2(x, y), k = mod(g, per) + 40.0 * float(i);
        float turn = 6.283 * rnd(k), own = rnd(k + 17.0);
        vec2 d = q - g - 0.2 - 0.6 * vec2(rnd(k + 5.0), rnd(k + 9.0));
        d = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * d;
        float leaf = 1.0 - length(d * vec2(1.5, 2.9));
        if (leaf > 0.0) {
          float high = 0.35 + 0.5 * own + 0.25 * leaf;
          if (high > h) { h = high; tone = 0.4 + 0.72 * own + 0.25 * leaf - 0.14 * smoothstep(0.08, 0.0, abs(d.y)); }
        }
      }
    }
    return vec3(2.2 * h, tone, h);
  }
  if (uLayer < 9.5) { // straw and needles: strands down v
    float s = noise(vec2(p.x * 46.0, p.y * 5.0), vec2(46.0, 5.0));
    float t = noise(vec2(p.x * 24.0 + 0.5, p.y * 7.0), vec2(24.0, 7.0));
    float course = fract(p.y * 3.0 + 0.12 * t);
    return vec3(1.7 * s + 1.1 * t + 0.8 * (1.0 - course),
      (0.55 + 0.42 * s + 0.26 * t) * mix(0.7, 1.0, smoothstep(1.0, 0.75, course)), 0.55 * s + 0.6 * t);
  }
  if (uLayer < 10.5) { // grass: blades lying every way, the higher over the lower
    float h = 0.0, tone = 0.42;
    for (int i = 0; i < 4; i++) {
      float per = 26.0 + 5.0 * float(i);
      vec2 q = p * per;
      vec2 c = floor(q);
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 g = c + vec2(x, y), k = mod(g, per) + 60.0 * float(i);
        float turn = 6.283 * rnd(k), own = rnd(k + 23.0);
        vec2 d = q - g - vec2(rnd(k + 3.0), rnd(k + 7.0));
        d = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * d;
        d.y += 0.25 * d.x * d.x;
        float blade = 1.0 - max(abs(d.x) * 1.05, abs(d.y) * (7.0 + 5.0 * abs(d.x)));
        float high = own * 0.7 + 0.3 * (d.x + 0.5);
        if (blade > 0.0 && high > h) { h = high; tone = 0.52 + 0.5 * high; }
      }
    }
    float tuft = fbm(p * 7.0, vec2(7.0));
    return vec3(1.3 * h + 1.2 * tuft, tone * (0.72 + 0.56 * tuft), 1.0);
  }
  if (uLayer < 11.5) { // dirt: packed earth with a few pebbles
    vec3 s = cells(p * 15.0, 15.0);
    float peb = smoothstep(0.7, 1.0, s.z) * (1.0 - smoothstep(0.08, 0.3, s.x));
    return vec3(1.0 * broad + 0.7 * fine + 0.9 * peb, 0.7 + 0.3 * broad + 0.16 * fine + 0.24 * peb, 1.0);
  }
  if (uLayer > 12.5) { // boughs: sprays of needles, ragged at their tips
    float spray = noise(vec2(p.x * 11.0, p.y * 4.0), vec2(11.0, 4.0));
    float needle = noise(vec2(p.x * 52.0 + 5.0 * spray, p.y * 6.0), vec2(52.0, 6.0));
    float h = 0.55 * spray + 0.45 * needle;
    return vec3(2.4 * h, 0.4 + 0.95 * h, h);
  }
  vec3 s = cells(p * 9.0, 9.0); // cobbles
  float up = smoothstep(0.02, 0.24, s.y - s.x);
  return vec3(2.4 * up + 0.4 * fine, mix(0.45, 0.74 + 0.4 * s.z + 0.14 * (fine - 0.5), up), 1.0);
}
void main() {
  const float e = 1.0 / ${SIZE}.0;
  vec3 c = look(vAt);
  vec2 slope = vec2(look(vAt + vec2(e, 0.0)).x - look(vAt - vec2(e, 0.0)).x,
    look(vAt + vec2(0.0, e)).x - look(vAt - vec2(0.0, e)).x);
  // Tone is kept at half, so a surface may be brighter than its colour as well as darker.
  paint = vec4(0.5 - 0.5 * clamp(slope * 1.6, -1.0, 1.0), 0.5 * c.y, c.z);
}`;

const skins: { value: Texture | null } = { value: null };

/** Draws the skins with this renderer; again when the graphics chip has lost them. */
export function createSkins(renderer: WebGLRenderer) {
  const target = new WebGLArrayRenderTarget(SIZE, SIZE, LAYERS, {
    generateMipmaps: true,
    minFilter: LinearMipmapLinearFilter,
    wrapS: RepeatWrapping,
    wrapT: RepeatWrapping,
    anisotropy: Math.min(4, renderer.capabilities.getMaxAnisotropy()),
    depthBuffer: false,
  });
  const material = new RawShaderMaterial({
    glslVersion: GLSL3,
    uniforms: { uLayer: { value: 0 } },
    vertexShader:
      'in vec3 position;\nout vec2 vAt;\nvoid main() { vAt = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: PAINT,
    depthTest: false,
  });
  const quad = new Mesh(new PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new Scene().add(quad);
  const camera = new OrthographicCamera();
  const draw = () => {
    for (let layer = 0; layer < LAYERS; layer++) {
      material.uniforms.uLayer!.value = layer;
      renderer.setRenderTarget(target, layer);
      renderer.render(scene, camera);
    }
    renderer.setRenderTarget(null);
  };
  draw();
  skins.value = target.texture;
  return draw;
}

const VERTEX = 'attribute vec3 skin;\nvarying vec3 vSkin;\nvarying float vHem;\n';
const FRAGMENT = /* glsl */ `
uniform sampler2DArray uSkins;
varying vec3 vSkin;
varying float vHem;
/** Leans \`normal\` by a slope in the skin, whose u and v run across the screen as \`uv\` does. */
vec3 leanBy(vec3 normal, vec3 at, vec2 uv, vec2 slope) {
  vec3 dx = dFdx(at), dy = dFdy(at);
  vec2 du = dFdx(uv), dv = dFdy(uv);
  vec3 px = cross(dy, normal), py = cross(normal, dx);
  vec3 t = px * du.x + py * dv.x, b = px * du.y + py * dv.y;
  float most = max(dot(t, t), dot(b, b));
  return most < 1e-20 ? normal : normalize(normal + (t * slope.x + b * slope.y) / sqrt(most));
}
`;

type Shader = Parameters<Material['onBeforeCompile']>[0];

/** Changes a material's shaders after any change it already makes, without sharing programs. */
function extend<M extends Material>(material: M, id: string, change: (shader: Shader) => void): M {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.uSkins = skins;
    change(shader);
  };
  material.customProgramCacheKey = () => `${id}|${before.toString()}`;
  return material;
}

/** Clothes a material: what it draws wears the skins its geometry's `skin` attribute names. */
export function dress<M extends Material>(material: M): M {
  return extend(material, 'dressed', (shader) => {
    shader.vertexShader =
      VERTEX +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        `#include <color_vertex>
        // A cone's normal is no help here: a bough's skin starts at its hem, v = 0 (models.ts).
        vHem = skin.y;
        vSkin = skin;
        #if defined( USE_COLOR ) && defined( USE_INSTANCING_COLOR )
          // A tree's season colours its leaves, not its trunk.
          if (skin.z == ${SKIN.wood}.0) vColor.rgb = color;
        #endif`,
      );
    shader.fragmentShader =
      FRAGMENT +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          float skinLayer = floor(vSkin.z + 0.5);
          vec4 worn = texture(uSkins, vec3(vSkin.xy, skinLayer));
          diffuseColor.rgb *= worn.b * 2.0;`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `#include <normal_fragment_maps>
          if (skinLayer == ${SKIN.leaf}.0) {
            // Leaves thin out toward the crown's rim, so it has no hard outline.
            float facing = abs(dot(normal, normalize(vViewPosition)));
            if (worn.a < mix(0.85, 0.3, smoothstep(0.15, 0.75, facing))) discard;
          }
          // A pine's boughs end in a ragged hem, darker needles higher up each tier.
          if (skinLayer == ${SKIN.bough}.0) {
            if (worn.a < smoothstep(0.35, 0.0, vHem) * 0.95) discard;
          }
          if (skinLayer > 0.5) normal = leanBy(normal, -vViewPosition, vSkin.xy, (worn.rg * 2.0 - 1.0) * 0.9);`,
        );
  });
}

/**
 * Clothes the ground: grass, with rock, dirt and cobbles as its `skin` attribute weighs them,
 * each breaking through where its own relief stands highest.
 */
export function dressGround<M extends Material>(material: M): M {
  return extend(material, 'ground', (shader) => {
    shader.vertexShader =
      VERTEX +
      'varying vec2 vAcross;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvSkin = skin;\nvAcross = position.xz;',
      );
    const layer = (name: 'grass' | 'rock' | 'dirt' | 'cobble', weight: string) => `
      if (${weight} > 0.01) {
        vec4 s = texture(uSkins, vec3(vAcross / ${SKIN_SPAN[SKIN[name]].toFixed(3)}, ${SKIN[name]}.0));
        float w = ${weight} * ${weight} * (0.15 + s.b);
        ground += s.rgb * w; sum += w;
      }`;
    shader.fragmentShader =
      FRAGMENT +
      'varying vec2 vAcross;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          vec3 ground = vec3(0.0);
          float sum = 0.0;
          float green = max(0.0, 1.0 - vSkin.x - vSkin.y - vSkin.z);
          ${layer('grass', 'green')}
          ${layer('rock', 'vSkin.x')}
          ${layer('dirt', 'vSkin.y')}
          ${layer('cobble', 'vSkin.z')}
          ground /= max(sum, 1e-4);
          // The same grass read much larger breaks up its repeat, with dry patches.
          float patchy = texture(uSkins, vec3(vAcross * 0.13, ${SKIN.plaster}.0)).b * 2.0;
          diffuseColor.rgb *= ground.b * 2.0;
          diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.72, 0.84, 0.7), vec3(1.2, 1.08, 0.9), smoothstep(0.82, 1.04, patchy)), 0.75);`,
        )
        .replace(
          '#include <normal_fragment_maps>',
          '#include <normal_fragment_maps>\nnormal = leanBy(normal, -vViewPosition, vAcross, (ground.rg * 2.0 - 1.0) * 0.8);',
        );
  });
}
