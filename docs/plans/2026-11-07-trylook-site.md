# TryLook website v1 (test address, no payments yet)

Spec: owner's request 2026-11-07 — «нужен сайт для приложения… классный красивый сайт, должен демонстрировать товар во всей красе». Owner decisions: prices = my proposal × 1.5; photos from free-licence stock (not Pinterest: copyright and likeness); web price X, App Store price X + Apple's cut; start now on a test address while trylook.ru is being registered. No payments in v1 (needs ООО + payment provider).

## Global Constraints

- Location: `site/` at repo root, its own `package.json`; nothing in the Expo app or `ai-server/` changes, except Task 5 (nginx deploy config file in `site/deploy/`).
- Stack: Astro (latest stable 5.x), static output (`astro build` → `site/dist`), no server runtime. Vanilla TS for interactivity; no React, no CSS framework. Total JS on the landing ≤ 60 KB gzipped.
- Node: `/opt/node22/bin` on PATH. `site/node_modules` is installed with `npm install` inside `site/` only (the app's node_modules must not be used or changed). Delete `site/node_modules` before finishing each task if `df -h /` shows under 3 GB free.
- Language: Russian only for v1 (`<html lang="ru">`). Brand: **TryLook**. Domain to be: trylook.ru (use relative links; `site` URL from env `SITE_URL`, default `https://trylook.ru`).
- Visual style = the app's «studio» look: monochrome. Light: background `#FFFFFF`, text `#000000`, stage `#F2F2F2`, hairlines `#E5E5E5`. Dark (prefers-color-scheme): background `#000000`, text `#FFFFFF`, stage `#EDEDED` for photo stages. Fonts (Google Fonts, self-hosted via `@fontsource` packages): Manrope 400/500/600/700 for text, Onest 800/900 for big display headings, Tenor Sans 400 for small elegant labels. Large rounded photo stages (radius 28px), glass pills (backdrop-filter blur, 1px hairline), generous whitespace, editorial fashion feel. Respect `prefers-reduced-motion`.
- Signature visual: the app's dot-matrix generation effect, ported from `src/components/studio/dotField.ts` (read it; reproduce the look in a `<canvas>` with 2D context, no WebGL needed) — used in the hero as the «photo developing» reveal.
- Mobile first: perfect at 360–430 px wide, 16 px side gutter, no horizontal scroll; scales up to 1440 px.
- Accessibility: semantic landmarks, alt text, focus styles, contrast AA.
- Pricing (₽ per month, web): Бесплатно — 3 примерки, 10 вещей с ровным фото; «Старт» — 449 ₽/мес, 30 примерок в месяц, безлимитный гардероб; «Плюс» — 749 ₽/мес, 100 примерок в месяц, безлимитный гардероб, приоритет в очереди. Annual: 2 months free (Старт 4 490 ₽/год, Плюс 7 490 ₽/год). In-app price note on the pricing page: «В приложении для iPhone подписка дороже на комиссию App Store» — do NOT name a number for the App Store price.
- No real user photos anywhere. Images only from Pexels or Unsplash under their free commercial licences; every file listed in `site/CREDITS.md` with source URL, author, licence. Prefer fashion/editorial portraits of single adults, full body, neutral backgrounds; garment flat-lays on plain backgrounds.
- Honesty: no fake reviews, fake user counts, fake press logos, or invented awards. Before/after demos are labelled «пример» if composed rather than real app output.
- Legal: privacy page content = `ai-server/deploy/privacy.html` (current text, fal.ai named), restyled, not reworded. Оферта page is a clearly marked draft («Черновик, будет опубликован после регистрации ООО»), with placeholders for реквизиты. Contacts: support email placeholder `support@trylook.ru`.
- No analytics, no trackers, no cookies in v1.
- App store buttons: App Store and RuStore/Google Play badges as text buttons linking to `#download` with note «Скоро в App Store» (app is not published yet).
- Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Task 1: Scaffold and design system

Create `site/` Astro project: `package.json` scripts `dev`, `build`, `preview`, `check` (astro check). Base layout `src/layouts/Base.astro` (meta, OG tags, theme-color both schemes, favicon «T» monogram SVG), `src/styles/tokens.css` (colour tokens light/dark, type scale, spacing, radii, glass), `src/styles/global.css`, header (logo wordmark «TryLook», nav: Как это работает, Тарифы, Вопросы, «Скачать» pill) with mobile menu, footer (links: Тарифы, Конфиденциальность, Оферта, Поддержка; © 2026 TryLook). A placeholder `index.astro` using them. Verify: `npm run build` and `npm run check` pass; `site/.gitignore` ignores node_modules and dist.

## Task 2: Stock images

Download 8–14 images from Pexels/Unsplash (direct image URLs via their public pages/APIs that need no key, or `images.pexels.com`/`images.unsplash.com` links). Needed: 3 full-body portraits (different people, plain background), 6 garment flat-lays (tee, shirt, jacket/coat, jeans, skirt/dress, sneakers), 1–2 lifestyle mood shots. Optimise to AVIF/WebP + JPEG fallback via Astro `<Picture>` (files in `site/src/assets/`). Write `site/CREDITS.md`. Verify licence on each source page; skip any with unclear licence.

## Task 3: Landing page

`index.astro` sections, in order:
1. Hero: headline «Примерь одежду до того, как надеть» (or better if you find it), sub «Сфотографируй себя и свои вещи — TryLook покажет, как сидит образ», CTA «Скачать» + «Как это работает». Visual: a portrait on a rounded stage that «develops» through the dot-matrix canvas into a dressed look (use a portrait + a composed «result» image; label «пример»).
2. Как это работает: 3 steps (Фото себя → Вещи из гардероба → Готовая примерка за полминуты).
3. Before/after slider (drag handle, keyboard accessible).
4. Гардероб-витрина: horizontal scroll strip of garment cards on stage backgrounds, like the app's showcase.
5. Идеи на сегодня: weather-aware outfit idea card mock.
6. Приватность: short honest block (фото обрабатывает fal.ai, можно удалить аккаунт).
7. Тарифы preview (3 cards, link to /pricing).
8. FAQ (accordion `<details>`): цена, сколько ждать, какие вещи можно примерить (верх, низ, верхняя одежда, обувь, сумки, головные уборы, шарфы, перчатки; украшения и ремни пока нет), безопасность фото, iPhone/Android.
9. Final CTA.
Subtle scroll reveals (IntersectionObserver), reduced-motion safe. Lighthouse-minded: lazy images, no layout shift.

## Task 4: Pricing, legal, support pages

`/pricing` (full plan cards, annual toggle, FAQ about payment «оплата на сайте картой или СБП — скоро», the App Store note), `/privacy` (from ai-server/deploy/privacy.html), `/terms` (оферта draft), `/support` (email, FAQ links), custom `404`. Sitemap (`@astrojs/sitemap`) and `robots.txt` (Disallow all while on the test address: controlled by env `SITE_INDEX=1` to allow).

## Task 5: Test deployment

Build to `site/dist`. Add `site/deploy/nginx-site.conf` (static server block: gzip, long cache for hashed assets, no cache for HTML, security headers) and `site/deploy/README.md` with exact steps for the test host `trylook.62.60.238.183.nip.io` and later trylook.ru (certbot). Do not apply it to the live server: the controller does that.
