# Деплой сайта TryLook

Статический сайт (Astro). Сервер: nginx, файлы в `/var/www/trylook`
(не пересекается с `/var/www/wardrobe`).

## 1. Тестовый хост trylook.62.60.238.183.nip.io

```bash
# сборка (из корня репозитория)
export PATH=/opt/node22/bin:$PATH
cd site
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

DNS: A-записи `trylook.ru` и `www.trylook.ru` на 62.60.238.183.

```bash
# сборка для продакшена: индексация разрешена
cd site
SITE_URL=https://trylook.ru SITE_INDEX=1 npm run build
sudo rsync -a --delete dist/ /var/www/trylook/

# server_name и редирект www -> apex
sudo sed -i 's/server_name trylook.62.60.238.183.nip.io;/server_name trylook.ru;/' /etc/nginx/sites-available/trylook
sudo tee -a /etc/nginx/sites-available/trylook >/dev/null <<'CONF'

server {
    listen 80;
    listen [::]:80;
    server_name www.trylook.ru;
    return 301 https://trylook.ru$request_uri;
}
CONF
sudo nginx -t && sudo systemctl reload nginx

# сертификат на оба имени (certbot настроит 443 и редирект http -> https)
sudo certbot --nginx -d trylook.ru -d www.trylook.ru --redirect
```

После certbot в блоке 443 для `trylook.ru` можно добавить
`add_header Strict-Transport-Security "max-age=31536000" always;`
(только когда HTTPS стабилен). Не забыть повторить его в `location`-блоках,
где есть свои `add_header`.

## CSP

`script-src` и `style-src` содержат `'unsafe-inline'`: сборка Astro вставляет
небольшие inline `<script>` и атрибуты `style=""`. Внешних источников нет
(шрифты и картинки self-hosted, `img-src` разрешает ещё `data:`). Если
добавится внешний ресурс, CSP в `nginx-site.conf` нужно расширить, иначе
браузер его заблокирует.
