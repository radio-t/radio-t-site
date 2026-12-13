#!/bin/sh
cd /srv/hugo || exit 1
echo " === copy frontend ==="
cp -Rf /app/static/build /srv/hugo/static/
cp -Rf /app/data/manifest.json /srv/hugo/data/
echo " === generate pages ==="
if [ "$DO_NOT_MINIFY_HUGO" != "true" ]; then
  echo " === build with minify ==="
  hugo --minify || exit 1
else
  echo " === build without minify ==="
  hugo || exit 1
fi
/usr/local/bin/rss_generator
