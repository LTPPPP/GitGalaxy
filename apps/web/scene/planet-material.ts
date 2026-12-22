import * as THREE from 'three'

/** Scene clock in seconds, shared by every material; the scene advances it once per frame. */
export const TIME = { value: 0 }

// One material for every planet: per-planet variation arrives through instanced attributes.
const vertexShader = /* glsl */ `
attribute vec3 aColor;
attribute vec3 aOffset;
attribute float aDead;
attribute float aHeat;
attribute float aGas;
attribute float aBorn;
uniform float uTime;
varying vec3 vObj;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vColor;
varying vec3 vOffset;
varying float vDead;
varying float vHeat;
varying float vGas;

void main() {
  vHeat = aHeat;
  vGas = aGas;
  // Spin: the surface pattern is sampled in a frame that turns about the planet's axis,
  // each planet at its own rate. No matrices are touched, so it costs nothing per planet.
  float turn = uTime * (0.1 + fract(aOffset.x * 0.37) * 0.2);
  float c = cos(turn), s = sin(turn);
  vObj = vec3(position.x * c - position.z * s, position.y, position.x * s + position.z * c); // unit sphere: no seams, no UVs
  vColor = aColor;
  vOffset = aOffset;
  vDead = aDead;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  // Birth: for its first moments a planet is scaled towards the sun (the origin), so it
  // both grows from nothing and flies out from the centre to its orbit.
  float born = clamp((uTime - aBorn) / 1.4, 0.0, 1.0);
  world.xyz *= 1.0 - pow(1.0 - born, 3.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

const NOISE = /* glsl */ `
// Integer lattice hash (pcg3d, as in galaxy-engine/seed.ts): unlike fract(sin()) it
// gives the same bits on every GPU.
float lattice(ivec3 p) {
  uvec3 v = uvec3(p) * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z;
  return float(v.x >> 8u) * (1.0 / 16777216.0);
}

float valueNoise(vec3 p) {
  vec3 i = floor(p);
  vec3 f = p - i;
  f = f * f * (3.0 - 2.0 * f);
  ivec3 c = ivec3(i);
  return mix(
    mix(mix(lattice(c), lattice(c + ivec3(1, 0, 0)), f.x),
        mix(lattice(c + ivec3(0, 1, 0)), lattice(c + ivec3(1, 1, 0)), f.x), f.y),
    mix(mix(lattice(c + ivec3(0, 0, 1)), lattice(c + ivec3(1, 0, 1)), f.x),
        mix(lattice(c + ivec3(0, 1, 1)), lattice(c + ivec3(1, 1, 1)), f.x), f.y),
    f.z);
}

float fbm(vec3 p) {
  float sum = 0.0;
  float amp = 0.5;
  for (int i = 0; i < 3; i++) {
    sum += amp * valueNoise(p);
    p *= 2.03;
    amp *= 0.5;
  }
  return sum / 0.875;
}
`

const fragmentShader = /* glsl */ `
varying vec3 vObj;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vColor;
varying vec3 vOffset;
varying float vDead;
varying float vHeat;
varying float vGas;


${NOISE}
void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorld);
  float n = fbm(vObj * 2.2 + vOffset);
  // Gas (repository size): big repositories become banded gas giants, small ones stay rocky.
  float bands = 0.5 + 0.5 * sin(vObj.y * 9.0 + n * 3.0 + vOffset.x);
  n = mix(n, bands, vGas);
  vec3 base = mix(vColor * 0.35, vColor * 1.1 + 0.05, smoothstep(0.3, 0.7, n));
  // Temperature (time since the last push): cold planets frost over from the poles,
  // hot ones glow from within. In between (heat 0.5) neither shows.
  float cold = 1.0 - smoothstep(0.0, 0.5, vHeat);
  float hot = smoothstep(0.5, 1.0, vHeat);
  float ice = cold * smoothstep(0.72, 0.98, abs(vObj.y) + (n - 0.5) * 0.35);
  base = mix(base, vec3(0.82, 0.9, 1.0), ice * 0.75);
  vec3 lava = vec3(1.0, 0.42, 0.12) * hot * (1.0 - smoothstep(0.25, 0.5, n));
  // Archived repo = dead planet: drained of colour, no glow.
  base = mix(base, vec3(dot(base, vec3(0.299, 0.587, 0.114))) * 0.6, vDead);
  vec3 L = normalize(-vWorld); // the sun sits at the origin
  float diffuse = clamp((dot(N, L) + 0.35) / 1.35, 0.0, 1.0); // wrapped, so the dark side is not black
  float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0); // cheap stand-in for an atmosphere
  gl_FragColor = vec4(base * (0.12 + diffuse) + (lava + vColor * rim * 0.6) * (1.0 - vDead), 1.0);
  #include <colorspace_fragment>
}
`

export function createPlanetMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader, fragmentShader, uniforms: { uTime: TIME } })
}

/**
 * Aura (stars): a larger shell drawn from the inside, brightest behind the planet and
 * fading to nothing at its own edge, added on top of whatever is behind it.
 */
export function createAuraMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
attribute vec3 aColor;
attribute float aAura;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vColor;
varying float vAura;
void main() {
  vColor = aColor;
  vAura = aAura;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}`,
    fragmentShader: /* glsl */ `
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vColor;
varying float vAura;
void main() {
  // Back faces: the normal points away from the camera, so negate it.
  float facing = clamp(dot(-normalize(vNormal), normalize(cameraPosition - vWorld)), 0.0, 1.0);
  // A high power keeps the glow close to the planet and lets it thin out well before the shell's edge.
  gl_FragColor = vec4(vColor * pow(facing, 5.0) * vAura * 0.9, 1.0);
  #include <colorspace_fragment>
}`,
  })
}

/** The sun: a churning bright surface that lights nothing by itself (planets compute their own light). */
export function createSunMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: TIME },
    vertexShader: /* glsl */ `
varying vec3 vObj;
void main() {
  vObj = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`,
    fragmentShader: /* glsl */ `
uniform float uTime;
varying vec3 vObj;
${NOISE}
void main() {
  float n = fbm(vObj * 3.0 + vec3(0.0, uTime * 0.15, uTime * 0.05));
  gl_FragColor = vec4(mix(vec3(1.0, 0.45, 0.08), vec3(1.0, 0.95, 0.7), smoothstep(0.25, 0.75, n)), 1.0);
  #include <colorspace_fragment>
}`,
  })
}

/** Soft additive glow around the sun: brightest at the sun's edge, gone at the shell's edge. */
export function createGlowMaterial(color: string): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: new THREE.Color(color) } },
    vertexShader: /* glsl */ `
varying vec3 vNormal;
varying vec3 vWorld;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}`,
    fragmentShader: /* glsl */ `
uniform vec3 uColor;
varying vec3 vNormal;
varying vec3 vWorld;
void main() {
  float facing = clamp(dot(-normalize(vNormal), normalize(cameraPosition - vWorld)), 0.0, 1.0);
  gl_FragColor = vec4(uColor * pow(facing, 3.0), 1.0);
  #include <colorspace_fragment>
}`,
  })
}
