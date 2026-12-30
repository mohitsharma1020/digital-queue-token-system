// Rates are per hour. The result is the mean wait before service, in minutes.
export function erlangC(lambda: number, mu: number, c: number) {
  if (!Number.isFinite(lambda) || lambda < 0 || !Number.isFinite(mu) || mu <= 0 ||
      !Number.isInteger(c) || c < 1) return null
  const rho = lambda / (c * mu)
  if (rho >= 1) return { rho, wait: null }

  // Build Erlang B one counter at a time to avoid large factorials.
  const load = lambda / mu
  let blocking = 1
  for (let i = 1; i <= c; i++) {
    blocking = load * blocking / (i + load * blocking)
  }
  const delayProbability = blocking / (1 - rho + rho * blocking)
  return { rho, wait: 60 * delayProbability / (c * mu - lambda) }
}
