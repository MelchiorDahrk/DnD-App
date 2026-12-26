#!/usr/bin/env bash
# Build-only snapshot, served alongside the already public generated art.
# It is not requested by the browser application or included in its precache.
set -euo pipefail
paths=(
  vendor/bricktrait/static/ldraw
  vendor/bricktrait/static/thumbs
  vendor/bricktrait/static/portrait-match-index.json
  .cache/portrait-references
  assets/equipment
)
case "${1:-}" in
  key)
    printf '%s\0%s\0' "$2" "$3" | sha256sum | cut -d ' ' -f1
    ;;
  pack)
    mkdir -p -- .cache/portrait-references "$2"
    archive="$2/generated-art.tar.gz"
    tar -cf - -- "${paths[@]}" | gzip -1 > "$archive"
    digest=$(sha256sum "$archive" | cut -d ' ' -f1)
    printf '%s\n%s\n' "$3" "$digest" > "$2/manifest.txt"
    ;;
  restore)
    # Trust only the exact input fingerprint served by the previous successful
    # Pages deployment. Download to staging; nothing is copied on a bad hash.
    base="$2"
    key="$3"
    stage=$(mktemp -d)
    trap 'rm -rf -- "$stage"' EXIT
    if ! curl --silent --show-error --fail --location --max-time 20 "$base/manifest.txt" -o "$stage/manifest.txt"; then
      echo "No deployed art snapshot available; normal build will run"
      exit 0
    fi
    mapfile -t manifest < "$stage/manifest.txt"
    if [[ "${manifest[0]:-}" != "$key" || ! "${manifest[1]:-}" =~ ^[a-f0-9]{64}$ ]]; then
      echo "Deployed art snapshot is for different rendering inputs; normal build will run"
      exit 0
    fi
    if ! curl --silent --show-error --fail --location --max-time 180 "$base/generated-art.tar.gz" -o "$stage/art.tar.gz"; then
      echo "Could not download deployed art snapshot; normal build will run"
      exit 0
    fi
    if [[ "$(sha256sum "$stage/art.tar.gz" | cut -d ' ' -f1)" != "${manifest[1]}" ]]; then
      echo "Deployed art snapshot checksum mismatch; normal build will run"
      exit 0
    fi
    mkdir "$stage/files"
    if ! tar -xzf "$stage/art.tar.gz" -C "$stage/files" --no-same-owner --no-same-permissions; then
      echo "Invalid deployed art snapshot; normal build will run"
      exit 0
    fi
    for path in "${paths[@]}"; do
      if [[ ! -e "$stage/files/$path" ]]; then
        echo "Incomplete deployed art snapshot; normal build will run"
        exit 0
      fi
    done
    # Only restore known generated paths. Existing build checks still validate
    # geometry source stamps, equipment versions and per-reference signatures.
    for path in "${paths[@]}"; do
      mkdir -p -- "$(dirname "$path")"
      cp -a -- "$stage/files/$path" "$(dirname "$path")/"
    done
    echo "Restored durable art snapshot $key from previous deployment"
    ;;
  *) echo "Usage: $0 key <portrait-key> <equipment-key> | pack <dir> <key> | restore <base-url> <key>" >&2; exit 2 ;;
esac
