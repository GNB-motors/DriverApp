/**
 * One way to name an API operation, so the catalogue cannot ask about a path
 * the server does not mount.
 *
 * The server answers about the paths it actually has mounted, which are the
 * Express mount paths: `app.use('/api/vehicles', …)` means the operation is
 * `GET /api/vehicles`, not `GET /vehicles` — the client strips `/api` into
 * axios' baseURL, the route table does not. Writing the string by hand in every
 * nav entry is how one of them ends up asking about a path that does not exist
 * and getting a confident NO_ROUTE back.
 */
export const op = (method, path) => {
  const m = String(method || '').trim().toUpperCase();
  const p = String(path || '').trim();
  return `${m} /api${p.startsWith('/') ? p : `/${p}`}`;
};

export default { op };