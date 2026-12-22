'use client'

import dynamic from 'next/dynamic'
import { useEffect, useMemo, useState } from 'react'
import { layoutGalaxy, planetColors, planetsExistingAt, splitSun } from '@gitgalaxy/engine'
import type { Galaxy } from '@gitgalaxy/schema'
import { GalaxyMap2D } from './GalaxyMap2D'
import { RepoDetails } from './RepoDetails'
import { TimeMachine } from './TimeMachine'

// The only entry point to three.js: it loads after the page is readable, never before.
const GalaxyCanvas = dynamic(() => import('@/scene/GalaxyCanvas'), { ssr: false })

const VISIBLE = 100
const number = new Intl.NumberFormat('en')

export function GalaxyExplorer({ galaxy, origin }: { galaxy: Galaxy; origin: string }) {
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [showAll, setShowAll] = useState(false)
  const [colorBlind, setColorBlind] = useState(false)
  const [flat, setFlat] = useState(false)
  // null until checked in the browser; false sends the user to the 2D map instead of a blank canvas.
  const [webgl, setWebgl] = useState<boolean | null>(null)
  useEffect(() => setWebgl(Boolean(document.createElement('canvas').getContext('webgl2'))), [])
  const colors = useMemo(
    () => planetColors(galaxy.planets, colorBlind ? 'colorblind' : 'language'),
    [galaxy, colorBlind],
  )
  // The profile README repository is the sun, not a planet.
  const { sun, planets } = useMemo(() => splitSun(galaxy.planets, galaxy.owner.login), [galaxy])
  const layout = useMemo(() => layoutGalaxy(planets, galaxy.owner.id), [planets, galaxy])
  // Motion is on unless the system asks for less of it; the button turns it off for anyone.
  const [animate, setAnimate] = useState(true)
  const [showOrbits, setShowOrbits] = useState(true)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setAnimate(false)
  }, [])
  // Time machine. null = now. Only repo creation dates are replayed: GitHub has no record
  // of how many stars a repo had in the past, so sizes always show today's stars.
  const [time, setTime] = useState<number | null>(null)
  const visible = time === null ? layout.order.length : planetsExistingAt(layout.order, time)
  const existing = useMemo(
    () => new Set([...layout.order.slice(0, visible), ...(sun ? [sun] : [])].map((p) => p.id)),
    [layout, visible, sun],
  )
  const byStars = useMemo(() => [...galaxy.planets].sort((a, b) => b.stars - a.stars), [galaxy])
  const listed = byStars.filter((p) => existing.has(p.id))
  const shownId = selectedId !== null && existing.has(selectedId) ? selectedId : null
  const selected = galaxy.planets.find((p) => p.id === shownId)

  // Immersive view: no panel, the galaxy on the whole screen (and real fullscreen where allowed).
  const [immersive, setImmersive] = useState(false)
  const setFull = (on: boolean) => {
    setImmersive(on)
    // Best effort: iPhone Safari has no fullscreen for pages; the panel still goes away there.
    if (on) document.documentElement.requestFullscreen?.().catch(() => {})
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {})
  }
  useEffect(() => {
    // Leaving fullscreen with Esc brings the panel back.
    const sync = () => document.fullscreenElement || setImmersive(false)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  const stars = galaxy.planets.reduce((sum, p) => sum + p.stars, 0)
  const languages = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of galaxy.planets) if (p.language) counts.set(p.language, (counts.get(p.language) ?? 0) + 1)
    return [...counts].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name)
  }, [galaxy])
  const { owner } = galaxy

  return (
    <>
      {immersive && (
        <button type="button" className="show-ui" onClick={() => setFull(false)}>
          Show panel
        </button>
      )}
      <div className={immersive ? 'canvas full' : 'canvas'} aria-hidden="true">
        {webgl === false || flat ? (
          <GalaxyMap2D
            layout={layout}
            colors={colors}
            visible={visible}
            sunId={sun?.id ?? null}
            selectedId={shownId}
            onSelect={setSelectedId}
          />
        ) : (
          webgl && (
            <GalaxyCanvas
              layout={layout}
              colors={colors}
              visible={visible}
              now={Date.parse(galaxy.fetchedAt)}
              ownerId={owner.id}
              sunId={sun?.id ?? null}
              animate={animate}
              showOrbits={showOrbits}
              selectedId={shownId}
              onSelect={setSelectedId}
            />
          )
        )}
      </div>

      {/* The same galaxy as real HTML: readable before the 3D loads, by screen readers, and without WebGL. */}
      <main className="outline" hidden={immersive}>
        <h1>{owner.name ?? owner.login}</h1>
        <p>
          {number.format(galaxy.totalRepos)} public repositories, {number.format(stars)} stars
          {languages.length > 0 && <>. Mostly {languages.join(', ')}</>}.
          {galaxy.truncated && <> Showing the {number.format(galaxy.planets.length)} most starred.</>}
        </p>

        <div className="toggles">
          {webgl !== false && (
            <button type="button" aria-pressed={flat} onClick={() => setFlat(!flat)}>
              2D map
            </button>
          )}
          <button type="button" aria-pressed={colorBlind} onClick={() => setColorBlind(!colorBlind)}>
            Colour-blind palette
          </button>
          <button type="button" onClick={() => setFull(true)}>
            Full screen
          </button>
          {webgl !== false && !flat && (
            <button type="button" aria-pressed={!showOrbits} onClick={() => setShowOrbits(!showOrbits)}>
              Hide orbits
            </button>
          )}
          {webgl !== false && !flat && (
            <button type="button" aria-pressed={!animate} onClick={() => setAnimate(!animate)}>
              Pause motion
            </button>
          )}
        </div>

        <TimeMachine order={layout.order} end={Date.parse(galaxy.fetchedAt)} time={time} onChange={setTime} />

        <section aria-live="polite" className="selected">
          {selected ? (
            <>
              <h2>{selected.name}</h2>
              <p>
                {number.format(selected.stars)} stars · {number.format(selected.forks)} forks ·{' '}
                {selected.language ?? 'no language'}
                {selected.archived && ' · archived'}
              </p>
              <a href={`https://github.com/${owner.login}/${selected.name}`} target="_blank" rel="noreferrer">
                Open on GitHub
              </a>
              {' · '}
              <a href={`/repo/${owner.login}/${selected.name}`}>Activity</a>
              <RepoDetails owner={owner.login} name={selected.name} />
            </>
          ) : (
            <p>Select a repository to fly to its planet.</p>
          )}
        </section>

        <ul>
          {(showAll ? listed : listed.slice(0, VISIBLE)).map((p) => (
            <li key={p.id}>
              <button type="button" aria-pressed={p.id === shownId} onClick={() => setSelectedId(p.id)}>
                <span className="dot" style={{ background: colors.get(p.id) }} />
                <span className="name">{p.name}</span>
                <span className="stars">★ {number.format(p.stars)}</span>
              </button>
            </li>
          ))}
        </ul>
        <details className="embed">
          <summary>What the planets show</summary>
          <dl className="legend">
            <dt>Sun</dt>
            <dd>the account; its profile README repository, if it has one</dd>
            <dt>Orbit speed</dt>
            <dd>how fast the repository has grown (size per day since it was created)</dd>
            <dt>Size</dt>
            <dd>stars</dd>
            <dt>Colour</dt>
            <dd>main language</dd>
            <dt>Aura</dt>
            <dd>stars: more stars, wider glow</dd>
            <dt>Temperature</dt>
            <dd>last push: glowing hot if recent, frozen poles if long ago</dd>
            <dt>Gas bands</dt>
            <dd>repository size: large ones are gas giants</dd>
            <dt>Rings</dt>
            <dd>the repository has a homepage</dd>
            <dt>Moons</dt>
            <dd>forks</dd>
            <dt>Asteroids</dt>
            <dd>open issues</dd>
            <dt>Grey</dt>
            <dd>archived</dd>
          </dl>
        </details>
        <section className="badges" aria-labelledby="badges-title">
          <h2 id="badges-title">README badges</h2>
          <p>Paste into any README. The image updates by itself.</p>
          <Badge
            label={`Galaxy of ${owner.login}`}
            image={`/api/card/${owner.login}`}
            markdown={`[![GitGalaxy of ${owner.login}](${origin}/api/card/${owner.login})](${origin}/galaxy/${owner.login})`}
          />
          {selected && (
            <Badge
              label={`Activity of ${selected.name}`}
              image={`/api/card/${owner.login}/${selected.name}`}
              markdown={`[![Activity of ${owner.login}/${selected.name}](${origin}/api/card/${owner.login}/${selected.name})](${origin}/repo/${owner.login}/${selected.name})`}
            />
          )}
        </section>

        {!showAll && listed.length > VISIBLE && (
          <button type="button" className="more" onClick={() => setShowAll(true)}>
            Show all {number.format(listed.length)}
          </button>
        )}
      </main>
    </>
  )
}

/** One embeddable card: what it looks like, the Markdown for it, and a button to copy that. */
function Badge({ label, image, markdown }: { label: string; image: string; markdown: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <figure className="badge">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={image} alt={`Preview: ${label}`} loading="lazy" />
      <figcaption>
        <span>{label}</span>
        <button
          type="button"
          onClick={() =>
            // Clipboard needs a secure page; if it is refused the Markdown below can still be selected by hand.
            navigator.clipboard?.writeText(markdown).then(
              () => {
                setCopied(true)
                setTimeout(() => setCopied(false), 2000)
              },
              () => {},
            )
          }
        >
          {copied ? 'Copied' : 'Copy Markdown'}
        </button>
      </figcaption>
      <code>{markdown}</code>
    </figure>
  )
}
