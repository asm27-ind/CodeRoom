// In - memory store for tracking request counts

const rateLimitStore = {};
const roomRateLimiter = (req, res, next) => {
  const clientIp = req.headers["x-forwarded-for"] || req.socket.remoteAddress;
  const currentTime = Date.now();
  const windowTime = 60 * 1000; // 1 minute
  const maxRequests = 8; // Max 8 requests per minute
  if (!rateLimitStore[clientIp]) {
    rateLimitStore[clientIp] = {
      count: 1,
      resetTime: currentTime + windowTime,
    };
    return next();
  }

  const ipData = rateLimitStore[clientIp];
  if (currentTime > ipData.resetTime) {
    ipData.count = 1;
    ipData.resetTime = currentTime + windowTime;
    return next();
  }

  if (ipData.count >= maxRequests) {
    return res.status(429).json({
      success: false,
      message:
        "Too many requests generated from this device. Please retry after 1 minute.",
    });
  }
  ipData.count += 1;
  return next();
};
module.exports = {
  roomRateLimiter,
};
