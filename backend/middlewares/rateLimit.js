"use strict";
/**
 * Simple in-memory rate limit per client IP (one server process). Adapted from the inspection
 * system's integration API limiter.
 *   rateLimit({ windowMs: 60_000, max: 10, message })
 * Behind nginx, app.set("trust proxy", 1) makes req.ip the visitor's address.
 */
const rateLimit = ({ windowMs = 60 * 1000, max = 30, message = "Too many requests. Please wait a minute and try again." } = {}) => {
  const hits = new Map();
  const timer = setInterval(() => {
    const now = Date.now();
    for (const [key, list] of hits) {
      const recent = list.filter((t) => now - t < windowMs);
      if (recent.length) hits.set(key, recent);
      else hits.delete(key);
    }
  }, windowMs).unref();
  void timer;
  return (req, res, next) => {
    const key = req.ip || req.socket?.remoteAddress || "unknown";
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);
    if (recent.length >= max) {
      res.set("Retry-After", String(Math.ceil(windowMs / 1000)));
      return res.status(429).json({ success: false, message });
    }
    recent.push(now);
    hits.set(key, recent);
    next();
  };
};

module.exports = { rateLimit };
