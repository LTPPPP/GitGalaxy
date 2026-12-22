import { planetRadius, R_MAX, SPACING, type GalaxyLayout } from '@gitgalaxy/engine'

/**
 * The galaxy seen from straight above, as SVG. Same coordinates as the 3D scene, so a
 * planet is in the same place in both. Shown when WebGL is unavailable or by choice.
 */
export function GalaxyMap2D({
  layout,
  colors,
  visible,
  selectedId,
  onSelect,
}: {
  layout: GalaxyLayout
  colors: Map<number, string>
  visible: number
  selectedId: number | null
  onSelect: (id: number | null) => void
}) {
  const { order, positions } = layout
  const extent = SPACING * Math.sqrt(Math.max(1, order.length)) + R_MAX * 2
  return (
    <svg
      className="map2d"
      viewBox={`${-extent} ${-extent} ${2 * extent} ${2 * extent}`}
      onClick={() => onSelect(null)}
    >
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
