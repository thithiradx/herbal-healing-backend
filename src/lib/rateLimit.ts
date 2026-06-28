import { LRUCache } from "lru-cache";

type RateLimitOptions = {
  windowMs: number; // time window in milliseconds
  maxRequests: number; // max requests allowed per window
};

const cache = new LRUCache<string, number[]>({
  max: 5000, // max number of unique IPs tracked at once
  ttl: 1000 * 60 * 15, // entries auto-expire after 15 minutes
});

/**
 * Returns { allowed: boolean, remaining: number }.
 * Call this with a unique key (e.g. IP + route name) to check/record a request.
 */
export function checkRateLimit(
  key: string,
  options: RateLimitOptions
): { allowed: boolean; remaining: number } {
  const now = Date.now();
  const windowStart = now - options.windowMs;

  const timestamps = cache.get(key) || [];

  // Keep only requests within the current time window
  const recentTimestamps = timestamps.filter((t) => t > windowStart);

  if (recentTimestamps.length >= options.maxRequests) {
    cache.set(key, recentTimestamps);
    return { allowed: false, remaining: 0 };
  }

  recentTimestamps.push(now);
  cache.set(key, recentTimestamps);

  return {
    allowed: true,
    remaining: options.maxRequests - recentTimestamps.length,
  };
}

/** Extracts the client IP from a Next.js request (works on Vercel + most hosts). */
export function getClientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  return "unknown";
}
