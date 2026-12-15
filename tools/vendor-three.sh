#!/usr/bin/env bash
# Recopie Three.js dans vendor/three/, minifié en un seul module ES.
# À lancer seulement pour changer de version : le site lui-même n'a aucun build.
#
#   tools/vendor-three.sh 0.187.0
set -euo pipefail
VERSION="${1:?version de three, par exemple 0.187.0}"
ICI="$(cd "$(dirname "$0")/.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cd "$TMP"
npm pack "three@${VERSION}" --silent >/dev/null
tar xzf "three-${VERSION}.tgz"
npx -y esbuild@0.25 package/build/three.module.js --bundle --minify --format=esm \
  --outfile="$ICI/vendor/three/three.min.js"
cp package/LICENSE "$ICI/vendor/three/LICENSE"
echo "Three.js ${VERSION} copié dans vendor/three/"
