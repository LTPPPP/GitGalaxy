'use client'

import { useEffect, useMemo, useState } from 'react'
import { planetsExistingAt } from '@gitgalaxy/engine'
import type { Planet } from '@gitgalaxy/schema'

const PLAY_MS = 12_000
const DAY = 86_400_000

/**
 * Scrub through the galaxy's history. The user drives it (a slider, plus Play that can be
 * paused); the chart behind the slider shows the whole trend at once, because animation
 * alone is a poor way to read a trend (Robertson et al., 2008).
 */
export function TimeMachine({
  order,
  end,
  time,
  onChange,
}: {
  /** Planets oldest first. */
  order: readonly Planet[]
  end: number
  time: number | null
  onChange: (time: number | null) => void
}) {
  const start = order.length ? Date.parse(order[0]!.createdAt) : end
  const span = Math.max(DAY, end - start)
  const now = time ?? end
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    const from = now >= end ? start : now // Play at the end restarts from the first repo
    const began = performance.now()
    let frame = requestAnimationFrame(function tick(t) {
      const next = from + ((t - began) / PLAY_MS) * span
      if (next >= end) {
        onChange(null)
        setPlaying(false)
      } else {
        onChange(next)
        frame = requestAnimationFrame(tick)
      }
    })
    return () => cancelAnimationFrame(frame)
    // Restarting the loop on every tick would reset its clock; it only depends on `playing`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing])

  // Cumulative repo count over time, as a step line.
  const trend = useMemo(() => {
    const n = order.length
    let d = 'M0 36'
    order.forEach((p, i) => {
      const x = (((Date.parse(p.createdAt) - start) / span) * 100).toFixed(2)
      d += `H${x}V${(36 - ((i + 1) / n) * 34).toFixed(2)}`
    })
    return d + 'H100'
  }, [order, start, span])

  if (order.length < 2) return null
  const count = planetsExistingAt(order, now)
  return (
    <section className="time">
      <div className="time-head">
        <label htmlFor="time">Time machine</label>
        <button type="button" onClick={() => setPlaying(!playing)}>
          {playing ? 'Pause' : 'Play'}
        </button>
      </div>
      <svg viewBox="0 0 100 36" preserveAspectRatio="none" aria-hidden="true">
        <path d={trend} fill="none" stroke="#5b6485" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line
          x1={((now - start) / span) * 100}
          x2={((now - start) / span) * 100}
          y1="0"
          y2="36"
          stroke="#8ab4ff"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <input
        id="time"
        type="range"
        min={start}
        max={end}
        step={DAY}
        value={now}
        aria-valuetext={new Date(now).toISOString().slice(0, 10)}
        onChange={(e) => {
          setPlaying(false)
          const value = Number(e.target.value)
          onChange(value >= end ? null : value)
        }}
      />
      <p>
        {time === null ? 'Today' : new Date(now).toISOString().slice(0, 7)}: {count} of {order.length} repositories
        existed. Sizes show today&apos;s stars.
      </p>
    </section>
  )
}
