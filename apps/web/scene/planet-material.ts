import * as THREE from 'three'

// One material for every planet: per-planet variation arrives through instanced attributes.
const vertexShader = /* glsl */ `
attribute vec3 aColor;
attribute vec3 aOffset;
attribute float aDead;
varying vec3 vObj;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vColor;
varying vec3 vOffset;
varying float vDead;

void main() {
  vObj = position; // unit sphere: sampling 3D noise here has no seams and needs no UVs
  vColor = aColor;
  vOffset = aOffset;
  vDead = aDead;
  vec4 world = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  vNormal = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`

const fragmentShader = /* glsl */ `
varying vec3 vObj;
varying vec3 vNormal;
varying vec3 vWorld;
varying vec3 vColor;
varying vec3 vOffset;
varying float vDead;

const vec3 LIGHT = vec3(0.485, 0.776, 0.291);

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

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorld);
  float n = fbm(vObj * 2.2 + vOffset);
  vec3 base = mix(vColor * 0.35, vColor * 1.1 + 0.05, smoothstep(0.3, 0.7, n));
  // Archived repo = dead planet: drained of colour, no glow.
  base = mix(base, vec3(dot(base, vec3(0.299, 0.587, 0.114))) * 0.6, vDead);
  float diffuse = clamp((dot(N, LIGHT) + 0.35) / 1.35, 0.0, 1.0); // wrapped, so the dark side is not black
  float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0); // cheap stand-in for an atmosphere
  gl_FragColor = vec4(base * (0.12 + diffuse) + vColor * rim * 0.6 * (1.0 - vDead), 1.0);
  #include <colorspace_fragment>
}
`

export function createPlanetMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ vertexShader, fragmentShader })
}
