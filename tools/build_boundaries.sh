#!/usr/bin/env bash
# Kerala districts and state outline from geoBoundaries (ODbL 1.0).
# Usage: tools/build_boundaries.sh <geoBoundaries-IND-ADM2.geojson>
set -euo pipefail
src="$1"; root="$(cd "$(dirname "$0")/.." && pwd)"; out="$root/frontend/public/geo"; mkdir -p "$out"
names='["Kasaragod","Kannur","Wayanad","Kozhikode","Malappuram","Palakkad","Thrissur","Ernakulam","Idukki","Kottayam","Alappuzha","Pathanamthitta","Kollam","Thiruvananthapuram"]'
npx --yes mapshaper@0.6 "$src" \
  -filter "$names.includes(shapeName)" -rename-fields name=shapeName -filter-fields name \
  -simplify visvalingam weighted interval=150 keep-shapes -clean \
  -o "$out/districts.geojson" precision=0.0001 format=geojson \
  -dissolve2 -filter-islands min-area=3km2 -o "$out/kerala.geojson" precision=0.0001 format=geojson
cp "$out/districts.geojson" "$root/backend/data/districts.geojson"
ls -la "$out"
