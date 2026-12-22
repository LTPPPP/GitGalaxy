'use client'

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { interpolateZoom } from 'd3-interpolate'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import {
  asteroidCount,
  Channel,
  galaxyRadius as radiusOf,
  moonCount,
  orbitPositions,
  orbitsOf,
  pcg3d,
  planetAura,
  planetGas,
  planetHeat,
  planetRadius,
  R_MAX,
  rand01,
  raySphere,
  seedFromId,
  SUN_RADIUS,
  type GalaxyLayout,
} from '@gitgalaxy/engine'
import type { Planet } from '@gitgalaxy/schema'
import { createAuraMaterial, createGlowMaterial, createPlanetMaterial, createSunMaterial, TIME } from './planet-material'

const FOV = 50
const VIEW_K = 2 * Math.tan(THREE.MathUtils.degToRad(FOV) / 2) // visible width = distance * VIEW_K
const MIN_PICK_RADIUS = 1.5 // small planets stay clickable
const GOLDEN_ANGLE = 2.39996323
const MOON_COLOR = '#b9bfcc'
const WHITE = new THREE.Color('#ffffff')
const MAX_ORBIT_LINES = 300 // above this, a few flat guide circles instead of one line per planet

/** Where every planet is right now. `live` is rewritten in place each frame; nothing re-renders. */
interface Orbit {
  live: Float32Array
  orbits: ReturnType<typeof orbitsOf>
  seconds: number
}

/**
 * Keeps instances with their planets: each frame only the translation of every instance
 * matrix is rewritten (planet position + the instance's fixed offset), which is cheap
 * enough for thousands of bodies.
 */
function useFollow(
  ref: React.RefObject<THREE.InstancedMesh | null>,
  live: Float32Array,
  owner?: ArrayLike<number>,
  offset?: Float32Array,
) {
  useFrame(() => {
    const mesh = ref.current
    if (!mesh) return
    const m = mesh.instanceMatrix.array
    const n = owner ? owner.length : live.length / 3
    for (let k = 0; k < n; k++) {
      const i = owner ? owner[k]! : k
      m[16 * k + 12] = live[3 * i]! + (offset ? offset[3 * k]! : 0)
      m[16 * k + 13] = live[3 * i + 1]! + (offset ? offset[3 * k + 1]! : 0)
      m[16 * k + 14] = live[3 * i + 2]! + (offset ? offset[3 * k + 2]! : 0)
    }
    mesh.instanceMatrix.needsUpdate = true
  })
}

interface Focus {
  x: number
  y: number
  z: number
  radius: number
}

function Planets({
  layout,
  colors,
  visible,
  now,
  live,
  onSelect,
}: {
  layout: GalaxyLayout
  live: Float32Array
  colors: Map<number, string>
  visible: number
  now: number
  onSelect: (id: number) => void
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const visibleRef = useRef(visible)
  const invalidate = useThree((s) => s.invalidate)
  const { order, positions } = layout
  const count = order.length

  const geometry = useMemo(() => {
    const offsets = new Float32Array(count * 3)
    const dead = new Float32Array(count)
    const heat = new Float32Array(count)
    const gas = new Float32Array(count)
    order.forEach((planet, i) => {
      heat[i] = planetHeat(planet.pushedAt, now)
      gas[i] = planetGas(planet.sizeKb)
      const seed = seedFromId(planet.id)
      offsets[3 * i] = rand01(seed, Channel.NoiseX) * 64
      offsets[3 * i + 1] = rand01(seed, Channel.NoiseY) * 64
      offsets[3 * i + 2] = rand01(seed, Channel.NoiseZ) * 64
      dead[i] = planet.archived ? 1 : 0
    })
    const g = new THREE.IcosahedronGeometry(1, 3)
    g.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3))
    g.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3))
    g.setAttribute('aDead', new THREE.InstancedBufferAttribute(dead, 1))
    g.setAttribute('aHeat', new THREE.InstancedBufferAttribute(heat, 1))
    g.setAttribute('aGas', new THREE.InstancedBufferAttribute(gas, 1))
    return g
  }, [order, count, now])
  const material = useMemo(createPlanetMaterial, [])

  // Colours are written into the existing attribute, so switching palette does not rebuild the mesh.
  useLayoutEffect(() => {
    const attribute = geometry.getAttribute('aColor') as THREE.InstancedBufferAttribute
    const color = new THREE.Color()
    order.forEach((planet, i) => color.set(colors.get(planet.id)!).toArray(attribute.array, 3 * i))
    attribute.needsUpdate = true
    invalidate()
  }, [geometry, order, colors, invalidate])

  useLayoutEffect(() => {
    const mesh = ref.current!
    const radii = order.map((p) => planetRadius(p.stars))
    const matrix = new THREE.Matrix4()
    for (let i = 0; i < count; i++) {
      const r = radii[i]!
      matrix.makeScale(r, r, r).setPosition(positions[3 * i]!, positions[3 * i + 1]!, positions[3 * i + 2]!)
      mesh.setMatrixAt(i, matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
    // One ray-sphere test per planet instead of the default per-triangle raycast.
    mesh.raycast = (raycaster, hits) => {
      const { origin: o, direction: d } = raycaster.ray
      for (let i = 0; i < visibleRef.current; i++) {
        const distance = raySphere(
          o.x, o.y, o.z, d.x, d.y, d.z,
          live[3 * i]!, live[3 * i + 1]!, live[3 * i + 2]!,
          Math.max(radii[i]!, MIN_PICK_RADIUS),
        )
        if (distance >= 0)
          hits.push({ distance, point: raycaster.ray.at(distance, new THREE.Vector3()), object: mesh, instanceId: i })
      }
    }
    invalidate()
  }, [order, positions, live, count, invalidate])
  useFollow(ref, live)

  // Time machine: the order is oldest first, so "the galaxy back then" is the first N instances.
  useLayoutEffect(() => {
    visibleRef.current = visible
    ref.current!.count = visible
    invalidate()
  }, [visible, count, invalidate])

  return (
    <instancedMesh
      ref={ref}
      args={[geometry, material, count]}
      frustumCulled={false}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (e.delta > 4 || e.instanceId === undefined) return // a drag, not a click
        e.stopPropagation()
        onSelect(order[e.instanceId]!.id)
      }}
      onPointerOver={() => (document.body.style.cursor = 'pointer')}
      onPointerOut={() => (document.body.style.cursor = '')}
    />
  )
}

type Place = (planet: Planet, k: number, r: number) => [dx: number, dy: number, dz: number, size: number]

const placeMoon: Place = (planet, k, r) => {
  const angle = rand01(seedFromId(planet.id), Channel.Moon) * 2 * Math.PI + k * GOLDEN_ANGLE
  const orbit = r * (1.35 + 0.08 * k) + 0.3
  return [Math.cos(angle) * orbit, Math.sin(angle * 1.7) * r * 0.25, Math.sin(angle) * orbit, Math.max(0.1, r * 0.1)]
}
const moonsOf = (planet: Planet) => moonCount(planet.forks)

// A loose belt outside the ring zone: each rock gets its own angle, distance, height and size.
const placeAsteroid: Place = (planet, k, r) => {
  const [a, b, c] = pcg3d(seedFromId(planet.id)[0], k, Channel.Asteroid)
  const angle = (a / 2 ** 32) * 2 * Math.PI
  const orbit = r * (2.15 + (b / 2 ** 32) * 0.45) + 0.4
  const u = c / 2 ** 32
  return [Math.cos(angle) * orbit, (u - 0.5) * r * 0.3, Math.sin(angle) * orbit, Math.max(0.05, r * (0.03 + u * 0.04))]
}
const asteroidsOf = (planet: Planet) => asteroidCount(planet.openIssues)

/**
 * Small bodies around planets: moons (forks) and asteroids (open issues). Static,
 * decorative and not pickable; the exact numbers are in the panel.
 */
function Satellites({
  layout,
  visible,
  countOf,
  place,
  detail,
  live,
}: {
  layout: GalaxyLayout
  live: Float32Array
  visible: number
  countOf: (planet: Planet) => number
  place: Place
  detail: number
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const invalidate = useThree((s) => s.invalidate)
  const { order } = layout
  const count = useMemo(() => order.reduce((sum, p) => sum + countOf(p), 0), [order, countOf])

  const geometry = useMemo(() => {
    const colors = new Float32Array(count * 3)
    const offsets = new Float32Array(count * 3)
    const grey = new THREE.Color(MOON_COLOR)
    for (let i = 0; i < count; i++) {
      grey.toArray(colors, 3 * i)
      offsets[3 * i] = i * 1.7 // any distinct offset: just so they do not all look identical
    }
    const g = new THREE.IcosahedronGeometry(1, detail)
    g.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3))
    g.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3))
    g.setAttribute('aDead', new THREE.InstancedBufferAttribute(new Float32Array(count), 1))
    // Heat 0.5 = neither frost nor glow; gas 0 = rock.
    g.setAttribute('aHeat', new THREE.InstancedBufferAttribute(new Float32Array(count).fill(0.5), 1))
    g.setAttribute('aGas', new THREE.InstancedBufferAttribute(new Float32Array(count), 1))
    return g
  }, [count, detail])
  const material = useMemo(createPlanetMaterial, [])
  // Which planet each body belongs to, and where it sits relative to that planet.
  const bodies = useMemo(() => {
    const owner = new Uint32Array(count)
    const offset = new Float32Array(count * 3)
    const sizes = new Float32Array(count)
    let m = 0
    order.forEach((planet, i) => {
      const r = planetRadius(planet.stars)
      for (let k = 0; k < countOf(planet); k++) {
        const [dx, dy, dz, size] = place(planet, k, r)
        owner[m] = i
        offset.set([dx, dy, dz], 3 * m)
        sizes[m++] = size
      }
    })
    return { owner, offset, sizes }
  }, [order, count, countOf, place])

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.raycast = () => {}
    const matrix = new THREE.Matrix4()
    bodies.sizes.forEach((size, m) => mesh.setMatrixAt(m, matrix.makeScale(size, size, size)))
    invalidate() // useFollow puts them around their planets on the next frame
  }, [bodies, invalidate])
  useFollow(ref, live, bodies.owner, bodies.offset)

  // Time machine: bodies are stored planet by planet, oldest planet first.
  useLayoutEffect(() => {
    if (!ref.current) return
    let shown = 0
    for (let i = 0; i < visible; i++) shown += countOf(order[i]!)
    ref.current.count = shown
    invalidate()
  }, [order, visible, count, countOf, invalidate])

  if (count === 0) return null
  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />
}

/** Aura: a glow whose reach and strength follow the repository's stars. One instance per planet. */
function Auras({
  layout,
  colors,
  visible,
  live,
}: {
  layout: GalaxyLayout
  colors: Map<number, string>
  visible: number
  live: Float32Array
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const invalidate = useThree((s) => s.invalidate)
  const { order, positions } = layout
  const count = order.length

  const geometry = useMemo(() => {
    const g = new THREE.IcosahedronGeometry(1, 2)
    g.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3))
    g.setAttribute(
      'aAura',
      new THREE.InstancedBufferAttribute(Float32Array.from(order, (p) => (p.archived ? 0 : planetAura(p.stars))), 1),
    )
    return g
  }, [order, count])
  const material = useMemo(createAuraMaterial, [])

  useLayoutEffect(() => {
    const attribute = geometry.getAttribute('aColor') as THREE.InstancedBufferAttribute
    const color = new THREE.Color()
    order.forEach((planet, i) => color.set(colors.get(planet.id)!).toArray(attribute.array, 3 * i))
    attribute.needsUpdate = true
    invalidate()
  }, [geometry, order, colors, invalidate])

  useLayoutEffect(() => {
    const mesh = ref.current!
    mesh.raycast = () => {}
    const matrix = new THREE.Matrix4()
    order.forEach((planet, i) => {
      const size = planetRadius(planet.stars) * (1.25 + 0.75 * planetAura(planet.stars))
      matrix.makeScale(size, size, size).setPosition(positions[3 * i]!, positions[3 * i + 1]!, positions[3 * i + 2]!)
      mesh.setMatrixAt(i, matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
    invalidate()
  }, [order, positions, invalidate])
  useFollow(ref, live)

  useLayoutEffect(() => {
    ref.current!.count = visible
    invalidate()
  }, [visible, count, invalidate])

  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />
}

/** Rings: repositories that list a homepage, i.e. projects that are live somewhere. */
function Rings({
  layout,
  colors,
  visible,
  live,
}: {
  layout: GalaxyLayout
  colors: Map<number, string>
  visible: number
  live: Float32Array
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const invalidate = useThree((s) => s.invalidate)
  const { order, positions } = layout
  const ringed = useMemo(() => order.flatMap((p, i) => (p.hasHomepage ? [i] : [])), [order])
  const geometry = useMemo(() => new THREE.RingGeometry(1.45, 1.95, 64), [])
  const material = useMemo(
    () =>
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false }),
    [],
  )

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.raycast = () => {}
    const matrix = new THREE.Matrix4()
    const rotation = new THREE.Quaternion()
    const euler = new THREE.Euler()
    const scale = new THREE.Vector3()
    const position = new THREE.Vector3()
    const color = new THREE.Color()
    ringed.forEach((i, m) => {
      const planet = order[i]!
      const [a, b] = pcg3d(seedFromId(planet.id)[0], 0, Channel.RingTilt)
      // Flat in the galaxy plane, then tipped up to about 25 degrees either way.
      euler.set(-Math.PI / 2 + (a / 2 ** 32 - 0.5) * 0.9, 0, (b / 2 ** 32 - 0.5) * 0.9)
      const r = planetRadius(planet.stars)
      matrix.compose(
        position.set(positions[3 * i]!, positions[3 * i + 1]!, positions[3 * i + 2]!),
        rotation.setFromEuler(euler),
        scale.set(r, r, r),
      )
      mesh.setMatrixAt(m, matrix)
      mesh.setColorAt(m, color.set(colors.get(planet.id)!).lerp(WHITE, 0.45))
    })
    mesh.instanceMatrix.needsUpdate = true
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    invalidate()
  }, [order, positions, ringed, colors, invalidate])
  useFollow(ref, live, ringed)

  useLayoutEffect(() => {
    if (!ref.current) return
    // ringed holds planet indices in ascending order: count those that already exist.
    let shown = 0
    while (shown < ringed.length && ringed[shown]! < visible) shown++
    ref.current.count = shown
    invalidate()
  }, [ringed, visible, invalidate])

  if (ringed.length === 0) return null
  return <instancedMesh ref={ref} args={[geometry, material, ringed.length]} frustumCulled={false} />
}

/** The account at the centre. Clicking it selects the profile README repository, when there is one. */
function Sun({ sunId, onSelect }: { sunId: number | null; onSelect: (id: number) => void }) {
  const surface = useMemo(createSunMaterial, [])
  const glow = useMemo(() => createGlowMaterial('#ff9a2e'), [])
  return (
    <>
      <mesh
        material={surface}
        scale={SUN_RADIUS}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          if (e.delta > 4 || sunId === null) return
          e.stopPropagation()
          onSelect(sunId)
        }}
        onPointerOver={() => sunId !== null && (document.body.style.cursor = 'pointer')}
        onPointerOut={() => (document.body.style.cursor = '')}
      >
        <sphereGeometry args={[1, 48, 24]} />
      </mesh>
      <mesh material={glow} scale={SUN_RADIUS * 2.6} raycast={() => {}}>
        <sphereGeometry args={[1, 32, 16]} />
      </mesh>
    </>
  )
}

/**
 * Orbit lines: every planet's own tilted circle in a small galaxy, a few flat guides in a
 * large one (a thousand circles would be a solid disc). One draw call either way.
 */
function Orbits({ layout, orbit, visible }: { layout: GalaxyLayout; orbit: Orbit; visible: number }) {
  const invalidate = useThree((s) => s.invalidate)
  const { order, positions: p } = layout
  const perPlanet = order.length <= MAX_ORBIT_LINES
  const SEGMENTS = 96

  const geometry = useMemo(() => {
    const circles = perPlanet ? order.length : 12
    const points = new Float32Array(circles * SEGMENTS * 6)
    const { v } = orbit.orbits
    for (let c = 0; c < circles; c++) {
      const r = (radiusOf(order.length) * (c + 1)) / 12
      for (let k = 0; k < SEGMENTS; k++) {
        for (let end = 0; end < 2; end++) {
          const angle = ((k + end) / SEGMENTS) * 2 * Math.PI
          const cos = Math.cos(angle)
          const sin = Math.sin(angle)
          const at = (c * SEGMENTS + k) * 6 + end * 3
          if (perPlanet) for (let a = 0; a < 3; a++) points[at + a] = p[3 * c + a]! * cos + v[3 * c + a]! * sin
          else points.set([r * cos, 0, r * sin], at)
        }
      }
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(points, 3))
  }, [order, p, orbit, perPlanet])

  // Time machine: a planet that does not exist yet has no orbit either.
  useLayoutEffect(() => {
    geometry.setDrawRange(0, perPlanet ? visible * SEGMENTS * 2 : Infinity)
    invalidate()
  }, [geometry, perPlanet, visible, invalidate])

  return (
    <lineSegments geometry={geometry} frustumCulled={false} raycast={() => {}}>
      <lineBasicMaterial color="#8ab4ff" transparent opacity={0.16} depthWrite={false} />
    </lineSegments>
  )
}

/**
 * Advances the clocks: planets always spin, and they travel along their orbits unless
 * something is selected (so the camera and the selection stay on a still target).
 * Mounted first, so every follower reads this frame's positions.
 */
function Motion({ layout, orbit, animate, paused }: { layout: GalaxyLayout; orbit: Orbit; animate: boolean; paused: boolean }) {
  useFrame((_, delta) => {
    if (!animate) return
    const dt = Math.min(delta, 0.1) // a background tab must not come back with a jump
    TIME.value += dt
    if (paused) return
    orbit.seconds += dt
    orbitPositions(layout, orbit.orbits, orbit.seconds, orbit.live)
  })
  return null
}

function Starfield({ ownerId, radius }: { ownerId: number; radius: number }) {
  const geometry = useMemo(() => {
    const n = 2000
    const [lo] = seedFromId(ownerId)
    const points = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const [a, b, c] = pcg3d(lo, i, Channel.Star)
      const y = (a / 2 ** 32) * 2 - 1
      const phi = (b / 2 ** 32) * 2 * Math.PI
      const r = radius * (3 + (c / 2 ** 32) * 2)
      const flat = Math.sqrt(1 - y * y)
      points.set([r * flat * Math.cos(phi), r * y, r * flat * Math.sin(phi)], 3 * i)
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(points, 3))
  }, [ownerId, radius])
  return (
    <points geometry={geometry} frustumCulled={false}>
      <pointsMaterial size={1.5} sizeAttenuation={false} color="#aebcff" transparent opacity={0.8} />
    </points>
  )
}

function CameraRig({ focus, galaxyRadius }: { focus: Focus | null; galaxyRadius: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera
  const gl = useThree((s) => s.gl)
  const invalidate = useThree((s) => s.invalidate)
  const controls = useMemo(() => new OrbitControls(camera, gl.domElement), [camera, gl])
  const flight = useRef<{
    at: (t: number) => [number, number, number]
    ms: number
    start: number | null
    y0: number
    y1: number
    direction: THREE.Vector3
  } | null>(null)

  useEffect(() => {
    const render = () => invalidate()
    const cancel = () => (flight.current = null) // the user's hand always wins over the animation
    controls.addEventListener('change', render)
    controls.addEventListener('start', cancel)
    return () => {
      controls.removeEventListener('change', render)
      controls.removeEventListener('start', cancel)
      controls.dispose()
    }
  }, [controls, invalidate])

  // Start tilted above the disc, far enough to see all of it.
  useEffect(() => {
    const distance = (galaxyRadius / Math.tan(THREE.MathUtils.degToRad(FOV) / 2)) * 1.15
    controls.target.set(0, 0, 0)
    camera.position.set(0, distance * 0.55, distance * 0.835)
    controls.minDistance = 2
    controls.maxDistance = distance * 2.5
    controls.update()
    invalidate()
  }, [camera, controls, galaxyRadius, invalidate])

  // Fly along van Wijk & Nuij's zoom-pan path: zoom out, travel, zoom in.
  useEffect(() => {
    if (!focus) return
    const width = camera.position.distanceTo(controls.target) * VIEW_K
    const path = interpolateZoom(
      [controls.target.x, controls.target.z, width],
      [focus.x, focus.z, Math.max(focus.radius * 10, 12)],
    )
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    flight.current = {
      at: path,
      ms: reduced ? 0 : path.duration, // reduced motion: cut instead of fly
      start: null,
      y0: controls.target.y,
      y1: focus.y,
      direction: camera.position.clone().sub(controls.target).normalize(),
    }
    invalidate()
  }, [focus, camera, controls, invalidate])

  useFrame(() => {
    const f = flight.current
    if (f) {
      // Wall-clock time, started on the first rendered frame, so the flight lasts the
      // same at any frame rate (the frame delta is useless after idling in demand mode).
      const now = performance.now()
      f.start ??= now
      const t = f.ms ? Math.min(1, (now - f.start) / f.ms) : 1
      const [x, z, width] = f.at(t)
      controls.target.set(x, THREE.MathUtils.lerp(f.y0, f.y1, t), z)
      camera.position.copy(controls.target).addScaledVector(f.direction, width / VIEW_K)
      controls.update()
      if (t >= 1) flight.current = null
      else invalidate()
    }
    // Keep far/near small at every zoom level so depth precision holds from galaxy to planet.
    const distance = camera.position.distanceTo(controls.target)
    camera.near = Math.max(0.05, distance * 0.01)
    camera.far = distance + galaxyRadius * 8
    camera.updateProjectionMatrix()
  })
  return null
}

export default function GalaxyCanvas({
  layout,
  colors,
  visible,
  now,
  ownerId,
  sunId,
  animate,
  selectedId,
  onSelect,
}: {
  layout: GalaxyLayout
  colors: Map<number, string>
  /** Number of planets, oldest first, that exist at the time machine's current moment. */
  visible: number
  /** When the data was fetched (epoch ms); planet temperature is measured from it. */
  now: number
  ownerId: number
  /** Id of the profile README repository shown as the sun, if the account has one. */
  sunId: number | null
  /** Orbital motion and planet spin. Off = a still scene that renders only on demand. */
  animate: boolean
  selectedId: number | null
  onSelect: (id: number | null) => void
}) {
  const galaxyRadius = radiusOf(layout.order.length)
  const orbit = useMemo<Orbit>(
    () => ({ live: layout.positions.slice(), orbits: orbitsOf(layout, now), seconds: 0 }),
    [layout, now],
  )
  const { live } = orbit
  // Read once when the selection changes: orbits stand still for as long as something is selected.
  const focus = useMemo<Focus | null>(() => {
    if (selectedId !== null && selectedId === sunId) return { x: 0, y: 0, z: 0, radius: SUN_RADIUS }
    const i = layout.order.findIndex((p) => p.id === selectedId)
    if (i < 0) return null
    return { x: live[3 * i]!, y: live[3 * i + 1]!, z: live[3 * i + 2]!, radius: planetRadius(layout.order[i]!.stars) }
  }, [layout, live, selectedId, sunId])

  return (
    // With motion off nothing moves unless the user acts, so render on demand: no idle GPU or battery use.
    <Canvas
      frameloop={animate ? 'always' : 'demand'}
      flat
      dpr={[1, 2]}
      camera={{ fov: FOV }}
      onPointerMissed={() => onSelect(null)}
    >
      <color attach="background" args={['#05060f']} />
      <Starfield ownerId={ownerId} radius={galaxyRadius} />
      <Motion layout={layout} orbit={orbit} animate={animate} paused={focus !== null} />
      <Sun sunId={sunId} onSelect={onSelect} />
      <Orbits layout={layout} orbit={orbit} visible={visible} />
      <Planets layout={layout} live={live} colors={colors} visible={visible} now={now} onSelect={onSelect} />
      <Satellites layout={layout} live={live} visible={visible} countOf={moonsOf} place={placeMoon} detail={1} />
      <Satellites layout={layout} live={live} visible={visible} countOf={asteroidsOf} place={placeAsteroid} detail={0} />
      <Rings layout={layout} live={live} colors={colors} visible={visible} />
      <Auras layout={layout} live={live} colors={colors} visible={visible} />
      {focus && (
        <mesh position={[focus.x, focus.y, focus.z]} scale={focus.radius * 1.25} raycast={() => {}}>
          <sphereGeometry args={[1, 32, 16]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.3} side={THREE.BackSide} />
        </mesh>
      )}
      <CameraRig focus={focus} galaxyRadius={galaxyRadius} />
    </Canvas>
  )
}
