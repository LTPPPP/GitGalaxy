import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { usernameSchema, type Galaxy } from '@gitgalaxy/schema'
import { GalaxyExplorer } from '@/components/GalaxyExplorer'
import { getGalaxy } from '@/lib/galaxy'
import { clientIp } from '@/lib/rate-limit'

type Props = { params: Promise<{ username: string }> }

export async function generateMetadata({ params }: Props) {
  return { title: `${(await params).username} · GitGalaxy` }
}

export default async function GalaxyPage({ params }: Props) {
  const { username } = await params
  const parsed = usernameSchema.safeParse(username)
  if (!parsed.success) notFound()
  if (parsed.data !== username) redirect(`/galaxy/${parsed.data}`)

  let galaxy: Galaxy | null
  try {
    galaxy = (await getGalaxy(parsed.data, clientIp(await headers()))).value
  } catch {
    return (
      <main className="message">
        <h1>GitHub is not answering right now</h1>
        <p>This galaxy could not be loaded. Please try again in a minute.</p>
      </main>
    )
  }
  if (!galaxy) notFound()
  return <GalaxyExplorer galaxy={galaxy} />
}
