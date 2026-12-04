#!/bin/bash
# Automated test for reset.sh. Runs entirely in a temp copy; the real src/ is never modified.
# Usage: npm run test:reset
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
PASS=0; FAILS=0
ok()  { echo "  ok   - $1"; PASS=$((PASS+1)); }
bad() { echo "  FAIL - $1"; FAILS=$((FAILS+1)); }
check() { if eval "$2"; then ok "$1"; else bad "$1"; fi; }

if command -v shasum >/dev/null 2>&1; then sha() { shasum -a 256 "$1" | awk '{print $1}'; }
else sha() { sha256sum "$1" | awk '{print $1}'; }; fi

new_copy() {
  rm -rf "$TMP/p"; mkdir -p "$TMP/p"
  (cd "$HERE" && tar --exclude=node_modules -cf - .) | (cd "$TMP/p" && tar xf -)
  ln -s "$HERE/node_modules" "$TMP/p/node_modules"
}
files="utility1.ts utility2.ts utility3.ts utility4.ts utility5.ts utility6.ts"
all_match() { for f in $files; do [ "$(sha "$TMP/p/src/$f")" = "$(sha "$HERE/.original-buggy/$f")" ] || return 1; done; }
failing_files() { (cd "$TMP/p" && npx vitest run 2>&1 | sed -n 's/.*Test Files  \([0-9]*\) failed.*/\1/p'); }

echo "reference copies match git-committed sources"
for f in $files; do check "$f reference == src" "[ \"\$(sha '$HERE/src/$f')\" = \"\$(sha '$HERE/.original-buggy/$f')\" ]"; done

echo "restore after 'fixing' files"
new_copy
printf '// fixed\n' >> "$TMP/p/src/utility3.ts"; echo 'export {}' > "$TMP/p/src/utility5.ts"; rm "$TMP/p/src/utility6.ts"
check "files are modified before reset" "! all_match"
(cd / && bash "$TMP/p/reset.sh" >/dev/null 2>&1); check "reset.sh exits 0 (bash, cwd=/)" "[ $? -eq 0 ]"
check "all six SHA-256 match originals" all_match
check "npm test reports exactly 3 failing files" "[ \"\$(failing_files)\" = 3 ]"

echo "idempotence"
(cd "$TMP" && bash p/reset.sh >/dev/null 2>&1); check "second run exits 0" "[ $? -eq 0 ]"
check "files still match" all_match

if command -v zsh >/dev/null 2>&1; then
  echo "zsh"
  echo '// x' >> "$TMP/p/src/utility1.ts"
  (cd /tmp && zsh "$TMP/p/reset.sh" >/dev/null 2>&1); check "zsh run exits 0" "[ $? -eq 0 ]"
  check "files match after zsh run" all_match
fi

echo "failure modes"
new_copy; rm "$TMP/p/.original-buggy/utility2.ts"
out=$(bash "$TMP/p/reset.sh" 2>&1); rc=$?
check "missing reference -> non-zero with message" "[ $rc -ne 0 ] && echo \"\$out\" | grep -q 'Reference file not found'"
new_copy; echo '// tampered' >> "$TMP/p/.original-buggy/utility4.ts"; echo '// fixed' >> "$TMP/p/src/utility1.ts"
before=$(sha "$TMP/p/src/utility1.ts")
out=$(bash "$TMP/p/reset.sh" 2>&1); rc=$?
check "corrupted reference -> non-zero with message" "[ $rc -ne 0 ] && echo \"\$out\" | grep -q 'corrupted'"
check "src untouched when reference is corrupted" "[ \"\$(sha $TMP/p/src/utility1.ts)\" = '$before' ]"
new_copy; rm "$TMP/p/.original-buggy/SHA256SUMS"
out=$(bash "$TMP/p/reset.sh" 2>&1); rc=$?
check "missing manifest -> non-zero with message" "[ $rc -ne 0 ] && echo \"\$out\" | grep -q 'manifest not found'"

echo ""; echo "$PASS passed, $FAILS failed"
[ "$FAILS" -eq 0 ]
