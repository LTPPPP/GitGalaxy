'use client'

import { useEffect, useState } from 'react'
import { repoActivitySchema, type RepoActivity } from '@gitgalaxy/schema'

const number = new Intl.NumberFormat('en')
const size = (kb: number) => (kb >= 1024 ? `${number.format(Math.round(kb / 102.4) / 10)} MB` : `${number.format(kb)} kB`)
const day = (iso: string | null) => (iso ? iso.slice(0, 10) : 'never')

/**
 * Full details of the selected repository, loaded on demand: the galaxy itself only
 * carries what every planet needs, so that a 1000-repository account stays cheap.
 */
export function RepoDetails({ owner, name }: { owner: string; name: string }) {
  const path = `${owner}/${name}`.toLowerCase()
  // Keyed by path so a slow answer for a previous selection can never be shown for this one.
  const [state, setState] = useState<{ path: string; activity?: RepoActivity; failed?: boolean }>({ path })
  useEffect(() => {
    const abort = new AbortController()
    fetch(`/api/repo/${path}`, { signal: abort.signal })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((json) => setState({ path, activity: repoActivitySchema.parse(json) }))
      .catch(() => abort.signal.aborted || setState({ path, failed: true }))
    return () => abort.abort()
  }, [path])

  const current = state.path === path ? state : { path }
  if (current.failed) return <p role="status">Details could not be loaded right now.</p>
  const a = current.activity
  if (!a) return <p role="status">Loading details…</p>

  const rows: [string, string][] = [
    ['Commits', number.format(a.commits)],
    ['Contributors', a.contributors === null ? 'unknown' : number.format(a.contributors)],
    ['Stars', number.format(a.stars)],
    ['Forks', number.format(a.forks)],
    ['Watchers', number.format(a.watchers)],
    ['Issues', `${number.format(a.openIssues)} open of ${number.format(a.issues)}`],
    ['Pull requests', `${number.format(a.mergedPullRequests)} merged, ${number.format(a.openPullRequests)} open`],
    ['Releases', number.format(a.releases)],
    ['Size', size(a.sizeKb)],
    ['License', a.license ?? 'none'],
    ['Created', day(a.createdAt)],
    ['Last push', day(a.pushedAt)],
  ]
  return (
    <div className="details">
      {a.description && <p>{a.description}</p>}
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {a.languages.length > 0 && (
        <p>{a.languages.map((l) => `${l.name} ${Math.round(l.share * 100)}%`).join(' · ')}</p>
      )}
      {a.topics.length > 0 && <p>{a.topics.map((t) => `#${t}`).join(' ')}</p>}
      {/* Commit timeline: the same image the README card serves. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/card/${path}`} alt={`Commit timeline of ${a.owner}/${a.name}`} width={480} height={210} />
    </div>
  )
}
