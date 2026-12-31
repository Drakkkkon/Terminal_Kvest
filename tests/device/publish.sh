#!/bin/bash
# Кладёт результаты прогона в отдельную ветку ci-results: publish.sh <папка> <снимки> [файлы…]
set -euo pipefail
name=${1:?папка}; shots=${2:?снимки}; shift 2
url=$(git config remote.origin.url)
auth=$(git config --get-all http.https://github.com/.extraheader || true)
root=$PWD
for try in 1 2 3 4 5 6; do
  # на каждую попытку новая временная папка, старые остаются раннеру
  dir=$(mktemp -d); cd "$dir"; git init -q; git remote add origin "$url"
  if [ -n "$auth" ]; then git config http.https://github.com/.extraheader "$auth"; fi
  if git fetch -q --depth 1 origin ci-results 2>/dev/null; then git checkout -q -B ci-results FETCH_HEAD; else git checkout -q --orphan ci-results; fi
  git rm -rq --ignore-unmatch -- "$name" || true
  mkdir -p "$name"
  cd "$root"
  cp -r "$shots"/. "$dir/$name/" 2>/dev/null || true
  for f in "$@"; do cp "$f" "$dir/$name/" 2>/dev/null || true; done
  cd "$dir"; echo "$GITHUB_SHA" > "$name/commit.txt"
  git add -A; git -c user.name=ci -c user.email=ci@users.noreply.github.com commit -q -m "Результаты $name [skip ci]" || true
  if git push -q origin ci-results; then exit 0; fi
  cd "$root"; sleep $((try * 4))
done
exit 1
