import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { usernameSchema, type Galaxy } from '@gitgalaxy/schema'
import { GalaxyExplorer } from '@/components/GalaxyExplorer'
import { getGalaxy } from '@/lib/galaxy'
import { clientIp, TooManyRequestsError } from '@/lib/rate-limit'

type Props = { params: Promise<{ username: string }> }

export async function generateMetadata({ params }: Props) {
  const login = (await params).username.toLowerCase()
  const title = `${login} · GitGalaxy`
  const image = `/api/og/${encodeURIComponent(login)}`
  return {
    title,
    openGraph: { title, description: 'Every developer has a universe.', images: [{ url: image, width: 1200, height: 630 }] },
    twitter: { card: 'summary_large_image', title, images: [image] },
  }
}

export default async function GalaxyPage({ params }: Props) {
  const { username } = await params
  const parsed = usernameSchema.safeParse(username)
  if (!parsed.success) notFound()
  if (parsed.data !== username) redirect(`/galaxy/${parsed.data}`)

  let galaxy: Galaxy | null
  try {
    galaxy = (await getGalaxy(parsed.data, clientIp(await headers()))).value
  } catch (e) {
    if (e instanceof TooManyRequestsError)
      return (
        <main className="message">
          <h1>Too many galaxies at once</h1>
          <p>You are loading new galaxies faster than we can fetch them. Please wait a minute.</p>
        </main>
      )
    return (
      <main className="message">
        <h1>GitHub is not answering right now</h1>
        <p>This galaxy could not be loaded. Please try again in a minute.</p>
      </main>
    )
  }
  if (!galaxy) notFound()
  // The README snippet needs absolute URLs: GitHub fetches the card from outside.
  const h = await headers()
  const origin = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`
  return <GalaxyExplorer galaxy={galaxy} origin={origin} />
}
