# Rob's Tires, Baltimore

Independent website design concept for a tire shop at 407 N Exeter Street, Baltimore. It is not the shop's official website and the shop has not approved it. Every page carries that notice and a `noindex, nofollow` tag.

Live: https://nagweeb.github.io/robs-tires-baltimore/

## Pages

| Path | What it does |
| --- | --- |
| `/` | Interactive 3D wheel, today's hours, service selector, size preview, reviews, map |
| `/services/` | Five services, what to ask, when to call ahead |
| `/tire-finder/` | Size builder with a live 3D wheel, a to-scale sidewall guide, and a request to read out or copy |
| `/about/` | Local identity and what reviewers say |
| `/contact/` | Phone, directions, hours with live status, map |

Nothing on the site sends data. The Tire Finder writes a sentence for the visitor to read out on the phone.

## Run it

Node 24 or newer.

```
npm install
npm run dev
npm test                 # hours, size parser, inquiry text
npm run build            # type check, then static build to dist/
node scripts/qa.mjs      # browser checks, needs Google Chrome; pass a URL to test a deployment
```

## Change things

- Business facts, links and hours: `src/data/business.ts`. One-off holiday hours go in `exceptions`.
- Services, questions and reviews: the other files in `src/data/`.
- Colors and type: the variables at the top of `src/styles/global.css`.
- The wheel is modeled in Blender by `blender/build_wheel.py` and shown by `src/scripts/wheel.ts`. Without a graphics card to draw on (WebGL missing, or emulated on the processor), `src/scripts/turntable.ts` plays 73 pre-rendered angles instead. Live size changes and finish selection require the 3D version. After changing the wheel, run `npm run build` then `node scripts/render-angles.mjs` to render the angles again. Run `node scripts/check-chrome.mjs` to check Chrome normally, with WebGL disabled and with software WebGL.

## Deploy

Every push to `main` runs `.github/workflows/deploy.yml`, which tests, builds and publishes to GitHub Pages. The site URL, base path and indexing come from `SITE_URL`, `BASE_PATH` and `INDEXABLE`. Set `INDEXABLE` to `true` only after the owner approves the site, and update `public/robots.txt` at the same time.

Image, font and library licenses are in [ASSET-LICENSES.md](ASSET-LICENSES.md).
