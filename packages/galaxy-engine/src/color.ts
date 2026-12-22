import type { Planet } from '@gitgalaxy/schema'

export const NO_LANGUAGE_COLOR = '#8b949e'

// Okabe & Ito's colour-blind-safe palette (without black, which vanishes on a dark sky).
export const OKABE_ITO = ['#E69F00', '#56B4E9', '#009E73', '#F0E442', '#0072B2', '#D55E00', '#CC79A7'] as const

type Triple = [number, number, number]

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)

/** sRGB hex -> Oklab (Ottosson 2020; the space behind CSS oklch()). */
export function hexToOklab(hex: string): Triple {
  const n = parseInt(hex.slice(1), 16)
  const r = toLinear(((n >> 16) & 255) / 255)
  const g = toLinear(((n >> 8) & 255) / 255)
  const b = toLinear((n & 255) / 255)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

export function oklabToHex([L, a, b]: Triple): string {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const channel = (v: number) =>
    Math.round(Math.min(1, Math.max(0, toGamma(v))) * 255)
      .toString(16)
      .padStart(2, '0')
  return (
    '#' +
    channel(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s) +
    channel(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s) +
    channel(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)
  )
}

const L_MIN = 0.62
const L_MAX = 0.85
const C_MAX = 0.19

/**
 * Keep a language's familiar hue but pull lightness and chroma into a band that reads
 * on a dark sky: GitHub's raw colours include near-black ones that would be invisible.
 */
export function normalizeColor(hex: string): string {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return NO_LANGUAGE_COLOR
  const [L, a, b] = hexToOklab(hex)
  const scale = Math.min(1, C_MAX / (Math.hypot(a, b) || 1))
  return oklabToHex([Math.min(L_MAX, Math.max(L_MIN, L)), a * scale, b * scale])
}

/** Language without a GitHub colour: a stable hue from its name. */
function hueFromName(name: string): string {
  let h = 2166136261
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619)
  const hue = ((h >>> 0) % 360) * (Math.PI / 180)
  return oklabToHex([0.74, 0.13 * Math.cos(hue), 0.13 * Math.sin(hue)])
}

/**
 * One colour per planet id.
 * - 'language': GitHub's colour for the language, normalized for a dark background.
 * - 'colorblind': the 7 most common languages get Okabe-Ito colours, the rest grey.
 */
export function planetColors(planets: readonly Planet[], mode: 'language' | 'colorblind'): Map<number, string> {
  const byLanguage = new Map<string, string>()
  if (mode === 'colorblind') {
    const counts = new Map<string, number>()
    for (const p of planets) if (p.language) counts.set(p.language, (counts.get(p.language) ?? 0) + 1)
    ;[...counts]
      .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)) // ties broken by name: deterministic
      .slice(0, OKABE_ITO.length)
      .forEach(([language], i) => byLanguage.set(language, OKABE_ITO[i]!))
  }
  const colors = new Map<number, string>()
  for (const p of planets) {
    let color = NO_LANGUAGE_COLOR
    if (p.language) {
      color = byLanguage.get(p.language) ?? NO_LANGUAGE_COLOR
      if (mode === 'language') {
        color = p.languageColor ? normalizeColor(p.languageColor) : hueFromName(p.language)
        byLanguage.set(p.language, color)
      }
    }
    colors.set(p.id, color)
  }
  return colors
}
