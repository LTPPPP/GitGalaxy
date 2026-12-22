import { redirect } from 'next/navigation'

async function explore(form: FormData) {
  'use server'
  redirect(`/galaxy/${encodeURIComponent(String(form.get('username') ?? '').trim())}`)
}

export default function Home() {
  return (
    <main className="message">
      <h1>GitGalaxy</h1>
      <p>Every developer has a universe.</p>
      <form action={explore}>
        <label htmlFor="username">GitHub username</label>
        <input id="username" name="username" required autoComplete="off" autoCapitalize="none" spellCheck={false} />
        <button type="submit">Explore</button>
      </form>
    </main>
  )
}
