import { GENERATOR_VERSION, SCHEMA_VERSION } from '@gitgalaxy/schema'
import { hasRedis } from '../../../lib/store'

export function GET() {
  return Response.json(
    {
      ok: true,
      schemaVersion: SCHEMA_VERSION,
      generatorVersion: GENERATOR_VERSION,
      cache: hasRedis ? 'upstash' : 'memory',
      githubToken: Boolean(process.env.GITHUB_TOKEN),
    },
    { headers: { 'Cache-Control': 'no-store' } },
  )
}
