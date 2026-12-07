// Request logger: one line per request, written when the response is done.
//   GET /api/books?page=2 200 12.3ms
//
// It only reads the method, the URL and the status code. It never touches
// req.body or req.headers, so a password from a login body or the token
// from the Authorization header can never end up in the log.
export function requestLogger(req, res, next) {
  const start = process.hrtime.bigint();

  // 'finish' fires once the whole response has been handed to the network,
  // so the status code is final (also for answers sent by later middleware).
  res.on('finish', () => {
    const ms = Number(process.hrtime.bigint() - start) / 1e6;
    console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${ms.toFixed(1)}ms`);
  });

  next();
}
