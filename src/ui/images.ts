/**
 * Card images are never bundled. They are fetched from Scryfall on demand,
 * stored in the browser's Cache Storage, and requested no faster than
 * `intervalMs` apart (Scryfall asks clients to stay under 10 requests/second).
 */
export type ImageVersion = 'small' | 'normal' | 'art_crop';

export interface ImageCacheOptions {
  fetchImpl?: typeof fetch;
  cacheName?: string;
  /** Minimum gap between network requests. */
  intervalMs?: number;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  makeUrl?: (blob: Blob) => string;
}

/** `id` is a Scryfall card id, with `#back` for the back face of a double-faced token. */
export const imageUrl = (id: string, version: ImageVersion) => {
  const [card, face] = id.split('#');
  return `https://api.scryfall.com/cards/${card}?format=image&version=${version}${face === 'back' ? '&face=back' : ''}`;
};

/** What the game knows about a token: enough to find matching art on Scryfall. */
export interface TokenLook {
  name: string;
  creature: boolean;
  power?: number;
  toughness?: number;
  colors?: string[];
}

/** Stable key for a token's look (`token:` + JSON), as passed to `ImageCache.get`. */
export const tokenKey = (t: TokenLook) =>
  `token:${JSON.stringify([t.name, t.creature, t.creature ? `${t.power}/${t.toughness}` : '', [...(t.colors ?? [])].sort().join('')])}`;

export const tokenSearchUrl = (name: string) =>
  `https://api.scryfall.com/cards/search?q=${encodeURIComponent(`!"${name}" t:token`)}&unique=prints&order=released&dir=desc`;

interface ScryCard {
  id: string;
  name: string;
  layout: string;
  type_line?: string;
  power?: string;
  toughness?: string;
  colors?: string[];
  card_faces?: { name: string; type_line?: string; power?: string; toughness?: string; colors?: string[] }[];
}

/**
 * Pick the printing that looks most like the game's token: the right name on
 * the face shown, the right kind (creature or not), then power/toughness and
 * colours. Scryfall's exact-name lookup is not used because it returns
 * double-faced tokens showing another token on the front (a "Treasure"
 * lookup can show a Dinosaur).
 */
export function pickToken(cards: ScryCard[], look: TokenLook): string | null {
  let best: string | null = null;
  let bestScore = -1;
  for (const c of cards) {
    const faces = c.card_faces && c.layout === 'double_faced_token' ? c.card_faces : [c];
    faces.forEach((f, i) => {
      if (f.name !== look.name) return;
      const isCreature = /Creature/.test(f.type_line ?? '');
      let score = isCreature === look.creature ? 8 : 0;
      if (look.creature && f.power === String(look.power) && f.toughness === String(look.toughness)) score += 4;
      if ([...(f.colors ?? [])].sort().join('') === [...(look.colors ?? [])].sort().join('')) score += 2;
      if (faces.length === 1) score += 1; // a plain token over one face of a double-faced one
      if (score > bestScore) {
        bestScore = score;
        best = i === 1 ? `${c.id}#back` : c.id;
      }
    });
  }
  return best;
}

export class ImageCache {
  private opts: Required<ImageCacheOptions>;
  private memory = new Map<string, Promise<string | null>>();
  private last = 0;
  /** Ids Scryfall does not know (404): never asked for again this session. */
  private missing = new Set<string>();
  private chain: Promise<unknown> = Promise.resolve();
  /** Network requests started (for tests and the settings screen). */
  requests = 0;

  constructor(opts: ImageCacheOptions = {}) {
    this.opts = {
      fetchImpl: opts.fetchImpl ?? ((...a) => fetch(...a)),
      cacheName: opts.cacheName ?? 'card-images-v1',
      intervalMs: opts.intervalMs ?? 110,
      now: opts.now ?? (() => Date.now()),
      sleep: opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms))),
      makeUrl: opts.makeUrl ?? ((b) => URL.createObjectURL(b)),
    };
  }

  /** Object URL for the image, or null when it is not cached and cannot be fetched. */
  get(id: string, version: ImageVersion = 'small', opts: { network?: boolean } = {}): Promise<string | null> {
    if (id.startsWith('token:')) {
      return this.resolveToken(id, opts.network ?? true).then((card) => (card ? this.get(card, version, opts) : null));
    }
    const key = `${version}/${id}`;
    if (this.missing.has(key)) return Promise.resolve(null);
    let p = this.memory.get(key);
    if (!p) {
      p = this.load(id, version, opts.network ?? true, key);
      this.memory.set(key, p);
      // Do not remember failures: a later call may succeed once the network is back.
      p.then((v) => v === null && this.memory.delete(key));
    }
    return p;
  }

  async has(id: string, version: ImageVersion = 'small'): Promise<boolean> {
    const cache = await this.cache();
    return !!(cache && (await cache.match(imageUrl(id, version))));
  }

  private tokens = new Map<string, Promise<string | null>>();

  /** Scryfall id (maybe with `#back`) of the best-matching token printing. */
  private resolveToken(key: string, network: boolean): Promise<string | null> {
    let p = this.tokens.get(key);
    if (!p) {
      p = (async () => {
        const [name, creature, pt, colors] = JSON.parse(key.slice(6)) as [string, boolean, string, string];
        const [power, toughness] = pt.split('/').map(Number);
        const res = await this.fetchCached(tokenSearchUrl(name), network, `search/${name}`);
        if (!res) return null;
        const body = (await res.json()) as { data?: ScryCard[] };
        return pickToken(body.data ?? [], { name, creature, power, toughness, colors: colors ? colors.split('') : [] });
      })().catch(() => null);
      this.tokens.set(key, p);
      p.then((v) => v === null && this.tokens.delete(key));
    }
    return p;
  }

  private async cache(): Promise<Cache | null> {
    return typeof caches === 'undefined' ? null : caches.open(this.opts.cacheName);
  }

  private async load(id: string, version: ImageVersion, network: boolean, key = ''): Promise<string | null> {
    const res = await this.fetchCached(imageUrl(id, version), network, key);
    return res ? this.opts.makeUrl(await res.blob()) : null;
  }

  /** A response from Cache Storage, or from the network (throttled, retried, then cached). */
  private async fetchCached(url: string, network: boolean, key: string): Promise<Response | null> {
    if (this.missing.has(key)) return null;
    const cache = await this.cache();
    const hit = await cache?.match(url);
    if (hit) return hit;
    if (!network) return null;
    // Requests are serialised and spaced out.
    const run = this.chain.then(async () => {
      const wait = this.last + this.opts.intervalMs - this.opts.now();
      if (wait > 0) await this.opts.sleep(wait);
      // Rate limits and hiccups are retried a few times; a 404 is final.
      for (let attempt = 0; attempt < 4; attempt++) {
        if (attempt > 0) await this.opts.sleep(600 * attempt * attempt);
        this.requests++;
        try {
          // Don't count time stalled before the browser actually dispatches the fetch.
          const pending = this.opts.fetchImpl(url, { mode: 'cors' });
          this.last = this.opts.now();
          const res = await pending;
          if (res.ok) {
            await cache?.put(url, res.clone());
            return res;
          }
          if (res.status === 404) {
            this.missing.add(key);
            return null;
          }
        } catch {
          if (typeof navigator !== 'undefined' && navigator.onLine === false) return null;
        }
      }
      return null; // the UI shows a text tile instead
    });
    this.chain = run.catch(() => null);
    return run;
  }
}

export const images = new ImageCache();
