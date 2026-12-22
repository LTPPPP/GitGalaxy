'use client'

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { interpolateZoom } from 'd3-interpolate'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import {
  Channel,
  moonCount,
  pcg3d,
  planetRadius,
  R_MAX,
  rand01,
  raySphere,
  seedFromId,
  SPACING,
  type GalaxyLayout,
} from '@gitgalaxy/engine'
import { createPlanetMaterial } from './planet-material'

const FOV = 50
const VIEW_K = 2 * Math.tan(THREE.MathUtils.degToRad(FOV) / 2) // visible width = distance * VIEW_K
const MIN_PICK_RADIUS = 1.5 // small planets stay clickable
const GOLDEN_ANGLE = 2.39996323
const MOON_COLOR = '#b9bfcc'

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
  onSelect,
}: {
  layout: GalaxyLayout
  colors: Map<number, string>
  visible: number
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
    order.forEach((planet, i) => {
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
    return g
  }, [order, count])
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
          positions[3 * i]!, positions[3 * i + 1]!, positions[3 * i + 2]!,
          Math.max(radii[i]!, MIN_PICK_RADIUS),
        )
        if (distance >= 0)
          hits.push({ distance, point: o.clone().addScaledVector(d, distance), object: mesh, instanceId: i })
      }
    }
    invalidate()
  }, [order, positions, count, invalidate])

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

/** Forks as moons. Static, decorative and not pickable; the fork count itself is in the panel. */
function Moons({ layout, visible }: { layout: GalaxyLayout; visible: number }) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const invalidate = useThree((s) => s.invalidate)
  const { order, positions } = layout
  const count = useMemo(() => order.reduce((sum, p) => sum + moonCount(p.forks), 0), [order])

  const geometry = useMemo(() => {
    const colors = new Float32Array(count * 3)
    const offsets = new Float32Array(count * 3)
    const grey = new THREE.Color(MOON_COLOR)
    for (let i = 0; i < count; i++) {
      grey.toArray(colors, 3 * i)
      offsets[3 * i] = i * 1.7 // any distinct offset: just so moons do not all look identical
    }
    const g = new THREE.IcosahedronGeometry(1, 1)
    g.setAttribute('aColor', new THREE.InstancedBufferAttribute(colors, 3))
    g.setAttribute('aOffset', new THREE.InstancedBufferAttribute(offsets, 3))
    g.setAttribute('aDead', new THREE.InstancedBufferAttribute(new Float32Array(count), 1))
    return g
  }, [count])
  const material = useMemo(createPlanetMaterial, [])

  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.raycast = () => {}
    const matrix = new THREE.Matrix4()
    let m = 0
    order.forEach((planet, i) => {
      const r = planetRadius(planet.stars)
      const size = Math.max(0.1, r * 0.1)
      const base = rand01(seedFromId(planet.id), Channel.Moon) * 2 * Math.PI
      for (let k = 0; k < moonCount(planet.forks); k++) {
        const angle = base + k * GOLDEN_ANGLE
        const orbit = r * (1.35 + 0.08 * k) + 0.3
        matrix
          .makeScale(size, size, size)
          .setPosition(
            positions[3 * i]! + Math.cos(angle) * orbit,
            positions[3 * i + 1]! + Math.sin(angle * 1.7) * r * 0.25,
            positions[3 * i + 2]! + Math.sin(angle) * orbit,
          )
        mesh.setMatrixAt(m++, matrix)
      }
    })
    mesh.instanceMatrix.needsUpdate = true
    invalidate()
  }, [order, positions, count, invalidate])

  useLayoutEffect(() => {
    if (!ref.current) return
    let moons = 0
    for (let i = 0; i < visible; i++) moons += moonCount(order[i]!.forks)
    ref.current.count = moons
    invalidate()
  }, [order, visible, count, invalidate])

  if (count === 0) return null
  return <instancedMesh ref={ref} args={[geometry, material, count]} frustumCulled={false} />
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
  ownerId,
  selectedId,
  onSelect,
}: {
  layout: GalaxyLayout
  colors: Map<number, string>
  /** Number of planets, oldest first, that exist at the time machine's current moment. */
  visible: number
  ownerId: number
  selectedId: number | null
  onSelect: (id: number | null) => void
}) {
  const galaxyRadius = SPACING * Math.sqrt(Math.max(1, layout.order.length)) + R_MAX
  const focus = useMemo<Focus | null>(() => {
    const i = layout.order.findIndex((p) => p.id === selectedId)
    if (i < 0) return null
    const p = layout.positions
    return { x: p[3 * i]!, y: p[3 * i + 1]!, z: p[3 * i + 2]!, radius: planetRadius(layout.order[i]!.stars) }
  }, [layout, selectedId])

  return (
    // Nothing moves unless the user acts, so render on demand: no idle GPU or battery use.
    <Canvas frameloop="demand" flat dpr={[1, 2]} camera={{ fov: FOV }} onPointerMissed={() => onSelect(null)}>
      <color attach="background" args={['#05060f']} />
      <Starfield ownerId={ownerId} radius={galaxyRadius} />
      <Planets layout={layout} colors={colors} visible={visible} onSelect={onSelect} />
      <Moons layout={layout} visible={visible} />
      {focus && (
        <mesh position={[focus.x, focus.y, focus.z]} scale={focus.radius * 1.25}>
          <sphereGeometry args={[1, 32, 16]} />
          <meshBasicMaterial color="#ffffff" transparent opacity={0.3} side={THREE.BackSide} />
        </mesh>
      )}
      <CameraRig focus={focus} galaxyRadius={galaxyRadius} />
    </Canvas>
  )
}
