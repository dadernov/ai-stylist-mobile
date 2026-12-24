# TryLook

Примерка одежды на своём фото: приложение для iPhone, сервер и сайт.

| Папка | Что внутри |
|---|---|
| `App.tsx`, `src/` | Приложение: Expo SDK 58, React Native, TypeScript |
| `ai-server/` | Сервер: FastAPI, примерка, гардероб, аккаунты, бот поддержки. Подробнее в `ai-server/README.md` и `ai-server/DEPLOY.md` |
| `site/` | Сайт: Astro, статические страницы |
| `design/` | Общая дизайн-система: `tokens.ts` с цветами, радиусами, тенями и движением, `icon.svg` со значком |
| `tests/` | Проверки приложения |
| `docs/` | План и чек-лист релиза, аудит |

## Дизайн-система

Приложение и сайт берут значения из одного файла, `design/tokens.ts`. Цвет, радиус или тень меняются там и сразу в обоих местах, в светлой и тёмной теме.

- Приложение: `src/constants/theme.ts` и `usePalette()`, общие компоненты в `src/components/kit/`.
- Сайт: `site/src/styles/tokens.ts` превращает те же значения в переменные CSS.
- Заголовки набраны Geologica, текст Golos Text.
- `tests/design-tokens.cjs` не пропускает цвета мимо токенов и слабый контраст.

## Приложение

```bash
npm install
npm start            # Expo Go
npm run typecheck
npm test             # все проверки; node tests/run.cjs board layers запускает только названные
```

Адрес сервера задаёт `EXPO_PUBLIC_AI_BASE_URL`. Приложение работает в Expo Go, поэтому нативные модули вне его состава не добавляем.
Каждая новая строка интерфейса идёт через `t()` и нужна на трёх языках: `src/constants/translations.ts` и `translations.en.ts`.

Сборки для iPhone: `npm run build:ios:development`, `build:ios:preview`, `build:ios:production`, затем `npm run submit:ios`.

## Сайт

```bash
cd site
npm install
npm run dev
npm run check
npm run build        # SITE_URL=https://… задаёт адрес, SITE_INDEX=1 открывает сайт поисковикам
```

Цены меняются только в `site/src/data/pricing.ts`. Источники картинок описаны в `site/CREDITS.md`.
Значки и картинка для ссылок собираются командами `node scripts/make-icons.mjs` и `node scripts/make-og.mjs`.
