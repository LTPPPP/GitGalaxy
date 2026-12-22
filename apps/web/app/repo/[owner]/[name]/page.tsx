import { headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { repoNameSchema, usernameSchema } from '@gitgalaxy/schema'
import { getRepoActivity } from '@/lib/galaxy'
import { clientIp, TooManyRequestsError } from '@/lib/rate-limit'
import { repoCardSvg } from '@/lib/repo-card'

type Props = { params: Promise<{ owner: string; name: string }> }

export async function generateMetadata({ params }: Props) {
  const { owner, name } = await params
  return { title: `${owner}/${name} · GitGalaxy` }
}

/** One repository's whole history, and the Markdown to put its card in a README. */
export default async function RepoPage({ params }: Props) {
  const raw = await params
  const owner = usernameSchema.safeParse(raw.owner)
  const name = repoNameSchema.safeParse(raw.name)
  if (!owner.success || !name.success) notFound()
  if (owner.data !== raw.owner || name.data !== raw.name) redirect(`/repo/${owner.data}/${name.data}`)

  const h = await headers()
  let activity
  try {
    activity = (await getRepoActivity(owner.data, name.data, clientIp(h))).value
  } catch (e) {
    return (
      <main className="message">
        <h1>{e instanceof TooManyRequestsError ? 'Too many requests at once' : 'GitHub is not answering right now'}</h1>
        <p>This repository could not be loaded. Please try again in a minute.</p>
      </main>
    )
  }
  if (!activity) notFound()

  const origin = `${h.get('x-forwarded-proto') ?? 'http'}://${h.get('host')}`
  const path = `${owner.data}/${name.data}`
  const number = new Intl.NumberFormat('en')
  return (
    <main className="message repo">
      <h1>
        {activity.owner}/{activity.name}
      </h1>
      <p>
        {number.format(activity.commits)} commits since {activity.createdAt.slice(0, 10)}, {number.format(activity.stars)}{' '}
        stars, {number.format(activity.forks)} forks, {number.format(activity.issues)} issues,{' '}
        {number.format(activity.pullRequests)} pull requests, {number.format(activity.releases)} releases.
      </p>
      {/* Same SVG the README card serves; the text above carries the numbers for screen readers. */}
      <div className="repo-card" dangerouslySetInnerHTML={{ __html: repoCardSvg(activity) }} />
      <label htmlFor="snippet">Add this card to the repository&apos;s README</label>
      <textarea
        id="snippet"
        readOnly
        rows={3}
        defaultValue={`[![Activity of ${path}](${origin}/api/card/${path})](${origin}/repo/${path})`}
      />
      <p>
        <a href={`/galaxy/${owner.data}`}>Galaxy of {activity.owner}</a> ·{' '}
        <a href={`https://github.com/${path}`} target="_blank" rel="noreferrer">
          Open on GitHub
        </a>
      </p>
    </main>
  )
}
