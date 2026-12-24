#!/bin/bash
# Puts the latest release of the site in place; run by mmscalidraw-web.timer.
set -euo pipefail

file=mmscalidraw-web.tar.gz
ours='https://github\.com/mahirsn/(mmsnotes|ExcalidrawIE)/releases'
cd "${STATE_DIRECTORY:?}"

# .../releases/latest/download/x redirects to .../releases/download/<tag>/x
url=https://github.com/mahirsn/ExcalidrawIE/releases/latest/download/$file
# a renamed repository first sends to its new name
for _ in 1 2 3; do
  [[ $url =~ ^$ours/latest/download/"$file"$ ]] || break
  url=$(curl -fsS --max-time 30 -o /dev/null -w '%{redirect_url}' "$url")
done
if [[ ! $url =~ ^$ours/download/(v[0-9]+\.[0-9]+\.[0-9]+)/"$file"$ ]]; then
  echo "unexpected address: $url" >&2
  exit 1
fi
tag=${BASH_REMATCH[2]}
current=$(readlink current || true)
[ "$tag" != "$current" ] || exit 0

rm -rf new new.tar.gz
trap 'rm -rf new new.tar.gz' EXIT
curl -fsSL --max-time 300 --max-filesize 300M -o new.tar.gz "$url"
mkdir new
tar -xzf new.tar.gz -C new --no-same-owner --no-same-permissions
if [ -n "$(find new ! -type f ! -type d -print -quit)" ] || [ ! -s new/index.html ]; then
  echo "$tag is not a site" >&2
  exit 1
fi
chmod -R u=rwX,go=rX new
rm -rf "$tag"
mv new "$tag"

# pages that are still open load their files from the previous version
if [ -n "$current" ]; then
  ln -sfn "$current" previous.new
  mv -T previous.new previous
fi
ln -sfn "$tag" current.new
mv -T current.new current
for old in v*; do
  if [ "$old" != "$tag" ] && [ "$old" != "$current" ]; then rm -rf "$old"; fi
done
echo "now at $tag"
