#!/bin/bash
# Reset script for Haunted House Sample Project
# Restores all six utility files to their original buggy state.
# Reference copies in .original-buggy/ are verified against the committed
# .original-buggy/SHA256SUMS manifest before use; restored files are verified after copy.
# Works from any cwd, under bash or zsh.

SCRIPT_PATH="${BASH_SOURCE[0]:-$0}"
SCRIPT_DIR="$(cd "$(dirname "$SCRIPT_PATH")" && pwd)"
ORIGINAL_DIR="$SCRIPT_DIR/.original-buggy"
SRC_DIR="$SCRIPT_DIR/src"
MANIFEST="$ORIGINAL_DIR/SHA256SUMS"
FILES="utility1.ts utility2.ts utility3.ts utility4.ts utility5.ts utility6.ts"
setopt sh_word_split 2>/dev/null || true

if [ -t 1 ]; then
  RED=$(printf '\033[0;31m'); GREEN=$(printf '\033[0;32m'); NC=$(printf '\033[0m')
else
  RED=''; GREEN=''; NC=''
fi

if command -v shasum >/dev/null 2>&1; then
  sha256() { shasum -a 256 "$1" | awk '{print $1}'; }
elif command -v sha256sum >/dev/null 2>&1; then
  sha256() { sha256sum "$1" | awk '{print $1}'; }
else
  printf '%sERROR%s: neither shasum nor sha256sum is available\n' "$RED" "$NC" >&2
  exit 1
fi

fail() { printf '%sERROR%s: %s\n' "$RED" "$NC" "$1" >&2; exit 1; }

echo "Resetting Haunted House Sample Project to buggy state..."
echo "Using reference files from: $ORIGINAL_DIR"
echo ""

[ -f "$MANIFEST" ] || fail "Checksum manifest not found: $MANIFEST"
[ -d "$SRC_DIR" ] || fail "Source directory not found: $SRC_DIR"

# Phase 1: verify every reference file before touching src (all-or-nothing).
for file in $FILES; do
  ref="$ORIGINAL_DIR/$file"
  [ -f "$ref" ] || fail "Reference file not found: $ref"
  expected=$(awk -v f="$file" '$2 == f || $2 == "*" f {print $1}' "$MANIFEST")
  [ -n "$expected" ] || fail "No checksum for $file in $MANIFEST"
  actual=$(sha256 "$ref")
  if [ "$expected" != "$actual" ]; then
    echo "  Expected: $expected" >&2
    echo "  Actual:   $actual" >&2
    fail "Reference file is corrupted (SHA-256 mismatch with manifest): $ref"
  fi
done

# Phase 2: restore and verify.
failed=0
for file in $FILES; do
  ref="$ORIGINAL_DIR/$file"
  target="$SRC_DIR/$file"
  expected=$(sha256 "$ref")
  printf 'Resetting %s... ' "$file"
  if ! cp "$ref" "$target"; then
    printf '%sFAILED%s\n' "$RED" "$NC"; failed=1; continue
  fi
  written=$(sha256 "$target")
  if [ "$expected" = "$written" ]; then
    printf '%sOK%s (SHA-256: %s...)\n' "$GREEN" "$NC" "$(echo "$expected" | cut -c1-16)"
  else
    printf '%sFAILED%s\n' "$RED" "$NC"
    echo "  Expected: $expected"
    echo "  Got:      $written"
    failed=1
  fi
done

echo ""
if [ "$failed" -ne 0 ]; then
  printf '%sReset FAILED%s: One or more files failed SHA-256 verification\n' "$RED" "$NC" >&2
  exit 1
fi
printf '%sReset successful%s: All files restored and verified\n' "$GREEN" "$NC"
exit 0
