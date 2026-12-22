import { planetRadius, R_MAX, galaxyRadius, SUN_RADIUS, type GalaxyLayout } from '@gitgalaxy/engine'

/**
 * The galaxy seen from straight above, as SVG. Same coordinates as the 3D scene, so a
 * planet is in the same place in both. Shown when WebGL is unavailable or by choice.
 */
export function GalaxyMap2D({
  layout,
  colors,
  visible,
  sunId,
  selectedId,
  onSelect,
}: {
  layout: GalaxyLayout
  colors: Map<number, string>
  visible: number
  sunId: number | null
  selectedId: number | null
  onSelect: (id: number | null) => void
}) {
  const { order, positions } = layout
  const extent = galaxyRadius(order.length) + R_MAX
  return (
    <svg
      className="map2d"
      viewBox={`${-extent} ${-extent} ${2 * extent} ${2 * extent}`}
      onClick={() => onSelect(null)}
    >
      <circle
        r={SUN_RADIUS}
        fill="#ffcf70"
        stroke={sunId !== null && sunId === selectedId ? '#fff' : 'none'}
        strokeWidth={1.5}
        onClick={(e) => {
          if (sunId === null) return
          e.stopPropagation()
          onSelect(sunId)
        }}
      >
        <title>Sun</title>
      </circle>
      {order.slice(0, visible).map((planet, i) => (
        <circle
          key={planet.id}
          cx={positions[3 * i]}
          cy={positions[3 * i + 2]}
          r={planetRadius(planet.stars)}
          fill={colors.get(planet.id)}
          opacity={planet.archived ? 0.35 : 1}
          stroke={planet.id === selectedId ? '#fff' : 'none'}
          strokeWidth={1.5}
          onClick={(e) => {
            e.stopPropagation()
            onSelect(planet.id)
          }}
        >
          <title>{planet.name}</title>
        </circle>
      ))}
    </svg>
  )
}
