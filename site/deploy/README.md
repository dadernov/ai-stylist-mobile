# Деплой сайта TryLook

Статический сайт (Astro). Сервер: nginx, файлы в `/var/www/trylook`
(не пересекается с `/var/www/wardrobe`).

## 1. Тестовый хост trylook.62.60.238.183.nip.io

```bash
# сборка; REPO = корень клонированного репозитория (где лежит site/)
export REPO=/root/ai-stylist-mobile
export PATH=/opt/node22/bin:$PATH
cd $REPO/site
npm ci
SITE_URL=https://trylook.62.60.238.183.nip.io npm run build   # robots.txt = Disallow

# выкладка
sudo mkdir -p /var/www/trylook
sudo rsync -a --delete dist/ /var/www/trylook/

# включение сайта
sudo cp deploy/nginx-site.conf /etc/nginx/sites-available/trylook
sudo ln -sf /etc/nginx/sites-available/trylook /etc/nginx/sites-enabled/trylook
sudo nginx -t && sudo systemctl reload nginx

# HTTPS (certbot добавит блок 443 и редирект)
sudo certbot --nginx -d trylook.62.60.238.183.nip.io
```

Проверка: `curl -sI https://trylook.62.60.238.183.nip.io/` (заголовки CSP,
`Cache-Control: no-cache`), `curl -sI https://.../_astro/<файл>` (immutable),
`/nope` отдаёт 404.html.

HSTS на nip.io-хосте не включаем.

## 2. Обновление контента

Пересобрать (команда сборки выше) и снова `rsync -a --delete dist/ /var/www/trylook/`.
Перезагрузка nginx не нужна.

## 3. Переход на trylook.ru

certbot уже переписал файл тестового сайта, поэтому для продакшена ставим чистую
копию как отдельный сайт. Правок после certbot не требуется.

DNS: A-записи `trylook.ru` и `www.trylook.ru` на 62.60.238.183.

```bash
export REPO=/root/ai-stylist-mobile
export PATH=/opt/node22/bin:$PATH
cd $REPO/site

# сборка для продакшена: индексация разрешена
SITE_URL=https://trylook.ru SITE_INDEX=1 npm run build
sudo rsync -a --delete dist/ /var/www/trylook/

# один файл с двумя server-блоками: сайт (trylook.ru) и редирект www -> apex
sudo sh -c "cat deploy/nginx-site.conf deploy/nginx-www-redirect.conf > /etc/nginx/sites-available/trylook-ru"
sudo sed -i 's/server_name trylook.62.60.238.183.nip.io;/server_name trylook.ru;/' /etc/nginx/sites-available/trylook-ru
sudo ln -sf /etc/nginx/sites-available/trylook-ru /etc/nginx/sites-enabled/trylook-ru
sudo nginx -t && sudo systemctl reload nginx

# TLS для обоих блоков; редирект http -> https; www продолжает отдавать 301 на apex
sudo certbot --nginx -d trylook.ru -d www.trylook.ru --redirect

# только после успешного certbot: убрать тестовый сайт и его сертификат
sudo rm /etc/nginx/sites-enabled/trylook
sudo nginx -t && sudo systemctl reload nginx
sudo certbot delete --cert-name trylook.62.60.238.183.nip.io
```

Когда HTTPS стабилен, на trylook.ru можно добавить
`add_header Strict-Transport-Security "max-age=31536000" always;`
(повторить в `location`-блоках с собственными `add_header`).

## CSP

`script-src` и `style-src` содержат `'unsafe-inline'`: сборка Astro вставляет
небольшие inline `<script>` и атрибуты `style=""`. Внешних источников нет
(шрифты и картинки self-hosted, `img-src` разрешает ещё `data:`). Если
добавится внешний ресурс, CSP в `nginx-site.conf` нужно расширить, иначе
браузер его заблокирует.
