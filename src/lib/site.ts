export const INDEXABLE = process.env.INDEXABLE === 'true';

const base = import.meta.env.BASE_URL.replace(/\/$/, '');

/** Prefix an internal path with the deployment base path. */
export const href = (path: string) => `${base}${path.startsWith('/') ? path : `/${path}`}`;