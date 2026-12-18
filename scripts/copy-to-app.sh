#!/bin/sh
# Builds the client and copies client.js and example.html into a checkout of
# the app repo, from where they are deployed with the hosting blpapi:
#   npm run deploy:app -- ../app
set -eu

if [ $# -ne 1 ]; then
    echo "Aufruf: npm run deploy:app -- <Pfad zum Checkout des App-Repos>" >&2
    exit 1
fi

app_dir=$1
target="$app_dir/web-api/api/workshops/v1"
if [ ! -f "$app_dir/firebase.json" ] || [ ! -d "$target" ]; then
    echo "$app_dir ist kein Checkout des App-Repos ($target fehlt)." >&2
    exit 1
fi

cd "$(dirname "$0")/.."
npm run build
cp dist/client.js dist/example.html "$target/"
echo "client.js und example.html nach $target kopiert."
echo "Deploy aus dem App-Repo: firebase deploy --only hosting:blpapi"
