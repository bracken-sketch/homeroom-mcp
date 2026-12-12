#!/usr/bin/env bash
# Builds homeroom.mcpb, the one-click Claude Desktop extension. Attach it to a GitHub release.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
STAGE="$ROOT/.mcpb-build"
rm -rf "$STAGE"
mkdir -p "$STAGE"
cd "$ROOT"
npm run build
cp -r dist manifest.json package.json package-lock.json README.md LICENSE "$STAGE/"
(cd "$STAGE" && npm ci --omit=dev --ignore-scripts --no-audit --no-fund)
npx -y @anthropic-ai/mcpb@latest pack "$STAGE" "$ROOT/homeroom.mcpb"
rm -rf "$STAGE"
echo "Built $ROOT/homeroom.mcpb"
