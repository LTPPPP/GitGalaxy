import { Redis } from '@upstash/redis'
import type { CacheStore } from '@gitgalaxy/github'

const url = process.env.UPSTASH_REDIS_REST_URL
const token = process.env.UPSTASH_REDIS_REST_TOKEN
export const hasRedis = Boolean(url && token)

// Raw strings in and out: getOrRevalidate does its own JSON and validation.
const redis = hasRedis ? new Redis({ url, token, automaticDeserialization: false }) : null

// shortcut: the in-memory fallback ignores TTLs and is per-instance; local dev only, set Upstash env in production.
const memory = new Map<string, string>()

export const store: CacheStore = redis
  ? {
      get: (key) => redis.get<string>(key),
      set: async (key, value, ttlSec) => void (await redis.set(key, value, { ex: ttlSec })),
    }
  : {
      get: async (key) => memory.get(key) ?? null,
      set: async (key, value) => void memory.set(key, value),
    }
