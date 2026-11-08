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

certbot уже переписал файл тестового сайта (редирект на 443, пути к nip.io-сертификату),
поэтому для продакшена правим не его, а ставим чистую копию как отдельный сайт.

DNS: A-записи `trylook.ru` и `www.trylook.ru` на 62.60.238.183.

```bash
export REPO=/root/ai-stylist-mobile
export PATH=/opt/node22/bin:$PATH
cd $REPO/site

# сборка для продакшена: индексация разрешена
SITE_URL=https://trylook.ru SITE_INDEX=1 npm run build
sudo rsync -a --delete dist/ /var/www/trylook/

# чистый конфиг из репозитория как отдельный сайт
sudo cp deploy/nginx-site.conf /etc/nginx/sites-available/trylook-ru
sudo sed -i 's/server_name trylook.62.60.238.183.nip.io;/server_name trylook.ru www.trylook.ru;/' /etc/nginx/sites-available/trylook-ru

# отключить тестовый сайт (два сайта на 80-м с разными server_name не конфликтуют,
# но тестовый больше не нужен), включить продакшен
sudo rm /etc/nginx/sites-enabled/trylook
sudo ln -sf /etc/nginx/sites-available/trylook-ru /etc/nginx/sites-enabled/trylook-ru
sudo nginx -t && sudo systemctl reload nginx

# сертификат на оба имени; certbot добавит 443 и редирект http -> https
sudo certbot --nginx -d trylook.ru -d www.trylook.ru --redirect
```

Редирект www -> apex: после certbot в файле `trylook-ru` появятся блоки 443.
Добавьте отдельный server-блок для `www.trylook.ru` на 443 с `return 301 https://trylook.ru$request_uri;`
(использует тот же сертификат) и уберите `www.trylook.ru` из `server_name` основного блока:

```bash
sudo sed -i 's/server_name trylook.ru www.trylook.ru;/server_name trylook.ru;/' /etc/nginx/sites-available/trylook-ru
sudo tee -a /etc/nginx/sites-available/trylook-ru >/dev/null <<'CONF'

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    server_name www.trylook.ru;
    ssl_certificate /etc/letsencrypt/live/trylook.ru/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/trylook.ru/privkey.pem;
    include /etc/letsencrypt/options-ssl-nginx.conf;
    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;
    return 301 https://trylook.ru$request_uri;
}
CONF
sudo nginx -t && sudo systemctl reload nginx
```

HTTP на `www` certbot редиректит на `https://www...`, дальше срабатывает 301 на apex.
Когда HTTPS стабилен, на trylook.ru можно добавить
`add_header Strict-Transport-Security "max-age=31536000" always;`
(повторить в `location`-блоках с собственными `add_header`).
Тестовый сертификат: `sudo certbot delete --cert-name trylook.62.60.238.183.nip.io`.

## CSP

`script-src` и `style-src` содержат `'unsafe-inline'`: сборка Astro вставляет
небольшие inline `<script>` и атрибуты `style=""`. Внешних источников нет
(шрифты и картинки self-hosted, `img-src` разрешает ещё `data:`). Если
добавится внешний ресурс, CSP в `nginx-site.conf` нужно расширить, иначе
браузер его заблокирует.
