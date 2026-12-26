#!/usr/bin/env bash
# India's outline, states and districts from geoBoundaries (ODbL 1.0). Run after build_places.py --name-districts.
# Usage: tools/build_boundaries.sh <districts with names and states.geojson>
set -euo pipefail
src="$1"; root="$(cd "$(dirname "$0")/.." && pwd)"; out="$root/frontend/public/geo"; mkdir -p "$out"
mapshaper() { npx --yes mapshaper@0.6 "$@"; }
mapshaper "$src" -simplify visvalingam weighted interval=700 keep-shapes -clean -o "$out/districts.geojson" precision=0.001 format=geojson \
  -dissolve2 state -rename-fields name=state -filter-islands min-area=8km2 -o "$out/states.geojson" precision=0.001 format=geojson \
  -dissolve2 -o "$out/india.geojson" precision=0.001 format=geojson
# The server needs closer borders than the map, to say which district a point is in.
mapshaper "$src" -simplify visvalingam weighted interval=350 keep-shapes -clean -o "$root/backend/data/districts.geojson" precision=0.001 format=geojson
ls -la "$out" "$root/backend/data/districts.geojson"
