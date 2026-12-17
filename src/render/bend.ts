import {
  Vector2,
  type Material,
  type Object3D,
  type WebGLProgramParametersWithUniforms,
} from 'three';
import { BEND } from './camera';

/**
 * The planet's curve (docs/PLANET.md section 4): every vertex drops by its distance squared
 * from the character over 2R, so the horizon falls away like a planet of radius width / 2π.
 * Fog is measured from the character too, so far land fades into haze at the window's rim.
 */
export const bendAt = { value: new Vector2() };
const strength = { value: BEND };

function patch(shader: WebGLProgramParametersWithUniforms) {
  shader.uniforms.uBendAt = bendAt;
  shader.uniforms.uBend = strength;
  shader.vertexShader =
    'uniform vec2 uBendAt;\nuniform float uBend;\n' +
    shader.vertexShader
      .replace(
        'mvPosition = modelViewMatrix * mvPosition;',
        `vec4 bendWorld = modelMatrix * mvPosition;
        vec2 bendBy = bendWorld.xz - uBendAt;
        bendWorld.y -= dot(bendBy, bendBy) * uBend;
        mvPosition = viewMatrix * bendWorld;`,
      )
      .replace('vFogDepth = - mvPosition.z;', 'vFogDepth = length(bendBy);');
}

/** Bends a material, keeping any change it already makes to its shaders. */
export function bend(material: Material) {
  if (material.userData.bent) return;
  material.userData.bent = true;
  const before = material.onBeforeCompile.bind(material);
  const key = material.customProgramCacheKey.bind(material);
  const own = material.onBeforeCompile.toString();
  material.onBeforeCompile = (shader, renderer) => {
    before(shader, renderer);
    patch(shader);
  };
  // Programs are shared by cache key: a bent one must not be shared with a plain one.
  material.customProgramCacheKey = () => `${key()}|bent|${own}`;
  material.needsUpdate = true;
}

/** Bends every material under `root` not bent yet. */
export function bendAll(root: Object3D) {
  root.traverse((o) => {
    const m = (o as { material?: Material | Material[] }).material;
    if (Array.isArray(m)) m.forEach(bend);
    else if (m) bend(m);
  });
}
