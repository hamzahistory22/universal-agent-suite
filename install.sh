#!/usr/bin/env sh
# Probact Suite installer for macOS / Linux (POSIX sh).
# Copies plugins/ into ~/.config/opencode/plugins, backs up existing folders,
# respects config.json (false = skip; probact-guard always installs),
# stamps probact-suite-config.json + probact-manifest.json, writes a receipt,
# and prints PROBACT_INSTALL_OK on success.
set -eu

SRC="$PWD/plugins"
if [ ! -d "$SRC" ]; then
  echo "plugins folder not found in current directory: $SRC (run this from the repo root)" >&2
  exit 1
fi

OPENCODE_HOME="${OPENCODE_HOME:-$HOME/.config/opencode}"
DST="$OPENCODE_HOME/plugins"
SELF_IMPROVE="$OPENCODE_HOME/self-improve"
mkdir -p "$DST" "$SELF_IMPROVE"

STAMP=$(date +%Y%m%d-%H%M%S)
BACKUP="$DST/backup-before-probact-$STAMP"
DID_BACKUP=0
INSTALLED=""
SKIPPED=""
DISABLED=""
CFG_FOUND=0
CFG_DEST="null"
MANIFEST_DEST="null"

# Read config.json (repo root) with node if available, else with grep fallback.
if [ -f "./config.json" ]; then
  CFG_FOUND=1
  if command -v node >/dev/null 2>&1; then
    DISABLED=$(node -e '
      const fs=require("fs");
      try {
        const cfg=JSON.parse(fs.readFileSync("./config.json","utf8"));
        const off=[];
        for (const [k,v] of Object.entries(cfg.plugins||{})) if (v===false && k!=="probact-guard") off.push(k);
        process.stdout.write(off.join("\n"));
      } catch (e) { process.stderr.write("config.json parse failed: "+e.message+"\n"); }
    ' 2>/dev/null || true)
  fi
  cp -f "./config.json" "$SELF_IMPROVE/probact-suite-config.json"
  CFG_DEST="\"$SELF_IMPROVE/probact-suite-config.json\""
fi

if [ -f "./manifest.json" ]; then
  cp -f "./manifest.json" "$SELF_IMPROVE/probact-manifest.json"
  MANIFEST_DEST="\"$SELF_IMPROVE/probact-manifest.json\""
fi

for dir in "$SRC"/*/; do
  [ -d "$dir" ] || continue
  name=$(basename "$dir")
  skip=0
  if [ -n "$DISABLED" ]; then
    if printf '%s\n' "$DISABLED" | grep -qx "$name"; then skip=1; fi
  fi
  if [ "$skip" = "1" ]; then
    SKIPPED="$SKIPPED $name"
    echo "skipped (disabled in config.json): $name"
    continue
  fi
  target="$DST/$name"
  if [ -e "$target" ]; then
    if [ "$DID_BACKUP" = "0" ]; then mkdir -p "$BACKUP"; DID_BACKUP=1; fi
    cp -R "$target" "$BACKUP/"
    echo "backup: $name -> $BACKUP"
    rm -rf "$target"
  fi
  cp -R "$dir" "$target"
  INSTALLED="$INSTALLED $name"
  echo "installed: $name"
done

# Build receipt JSON.
RECEIPT="$SELF_IMPROVE/.probact-install-receipt.json"
count=0
plugins_json=""
for n in $INSTALLED; do
  count=$((count + 1))
  [ -n "$plugins_json" ] && plugins_json="$plugins_json, "
  plugins_json="$plugins_json\"$n\""
done
BACKUP_JSON="null"
[ "$DID_BACKUP" = "1" ] && BACKUP_JSON="\"$BACKUP\""
if [ "$CFG_FOUND" = "1" ]; then CFG_BOOL="true"; else CFG_BOOL="false"; fi
NOW=$(date -u +%Y-%m-%dT%H:%M:%SZ)

cat > "$RECEIPT" <<EOF
{
  "version": "0.12.0-beta",
  "ts": "$NOW",
  "plugins": [$plugins_json],
  "pluginCount": $count,
  "skipped": [$(printf '%s' "$SKIPPED" | tr ' ' ',' | sed 's/^,//; s/\([^,][^,]*\)/"\1"/g')],
  "backup": $BACKUP_JSON,
  "licenseMode": "beta-free-year",
  "pluginsDir": "$DST",
  "configFound": $CFG_BOOL,
  "configDest": $CFG_DEST,
  "manifestDest": $MANIFEST_DEST,
  "enabled": [$plugins_json],
  "disabled": [$(printf '%s' "$DISABLED" | tr '\n' ',' | sed 's/,$//; s/\([^,][^,]*\)/"\1"/g')]
}
EOF

echo "Done. Restart OpenCode. Beta license is built-in (free 1 year). Check status with /probact or /router"
echo "PROBACT_INSTALL_OK plugins=$count receipt=$RECEIPT"
