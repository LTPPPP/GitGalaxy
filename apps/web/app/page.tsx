import type { CSSProperties } from 'react'
import { redirect } from 'next/navigation'
import { galaxyRadius, layoutGalaxy, pcg3d, planetColors, planetRadius, R_MAX, SUN_RADIUS } from '@gitgalaxy/engine'
import { demoGalaxy } from '@/lib/demo-galaxy'
import './landing.css'

async function explore(form: FormData) {
  'use server'
  redirect(`/galaxy/${encodeURIComponent(String(form.get('username') ?? '').trim())}`)
}

// The hero is a real galaxy from the real layout, so the landing page shows the product itself.
const galaxy = demoGalaxy('demo', 260)
const { order, positions } = layoutGalaxy(galaxy.planets, galaxy.owner.id)
const colors = planetColors(galaxy.planets, 'language')
const extent = galaxyRadius(order.length) + R_MAX

// Background stars from the engine's hash: same sky on every render, no hydration mismatch.
const STARS = Array.from({ length: 220 }, (_, i) => {
  const [x, y, s] = pcg3d(i, 11, 2026)
  return { x: (x / 2 ** 32) * 100, y: (y / 2 ** 32) * 100, r: 0.04 + (s / 2 ** 32) * 0.11, twinkle: i % 4 }
})

const rise = (i: number) => ({ '--i': i }) as CSSProperties
const EXAMPLES = ['torvalds', 'vercel', 'sindresorhus']
const FEATURES = [
  ['Fly through it', 'Every repository is a planet. Stars set its size, language its colour, forks its moons.'],
  ['Travel back in time', 'Scrub from the first repository to today and watch the galaxy form.'],
  ['Put it in a README', 'Embed a live card of a galaxy, or of one repository’s whole history.'],
] as const

export default function Home() {
  return (
    <main className="landing">
      <div className="sky" aria-hidden="true">
        <svg className="stars" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice">
          {STARS.map((s, i) => (
            <circle key={i} className={`t${s.twinkle}`} cx={s.x} cy={s.y} r={s.r} />
          ))}
        </svg>
        <div className="nebula" />
        <div className="disc">
          <svg viewBox={`${-extent} ${-extent} ${2 * extent} ${2 * extent}`}>
            <circle r={SUN_RADIUS * 1.5} fill="#ffcf70" />
            {order.map((planet, i) => (
              <circle
                key={planet.id}
                cx={positions[3 * i]}
                cy={positions[3 * i + 2]}
                r={planetRadius(planet.stars)}
                fill={colors.get(planet.id)}
              />
            ))}
          </svg>
        </div>
        <div className="comet" />
      </div>

      <section className="hero">
        <p className="brand rise" style={rise(0)}>
          GitGalaxy
        </p>
        <h1 className="rise" style={rise(1)}>
          Every developer has a <span>universe</span>.
        </h1>
        <p className="lead rise" style={rise(2)}>
          Turn any GitHub account into an interactive 3D galaxy, built from its public repositories.
        </p>
        <form action={explore} className="rise" style={rise(3)}>
          <label htmlFor="username" className="sr-only">
            GitHub username
          </label>
          <input
            id="username"
            name="username"
            required
            placeholder="GitHub username"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
          />
          <button type="submit">Explore</button>
        </form>
        <p className="examples rise" style={rise(4)}>
          Try{' '}
          {EXAMPLES.map((login) => (
            <a key={login} href={`/galaxy/${login}`}>
              {login}
            </a>
          ))}
        </p>
      </section>

      <ul className="features">
        {FEATURES.map(([title, text], i) => (
          <li key={title} className="rise" style={rise(5 + i)}>
            <h2>{title}</h2>
            <p>{text}</p>
          </li>
        ))}
      </ul>
    </main>
  )
}
