import type { ReactNode } from 'react'

export const metadata = {
  title: 'GitGalaxy',
  description: 'Every developer has a universe.',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
