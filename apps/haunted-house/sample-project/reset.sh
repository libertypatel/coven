#!/bin/bash

# Reset script for Haunted House Sample Project
# Restores all six utility files to their original buggy state with SHA-256 verification

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ORIGINAL_DIR="$SCRIPT_DIR/.original-buggy"
SRC_DIR="$SCRIPT_DIR/src"

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Files to reset
FILES=("utility1.ts" "utility2.ts" "utility3.ts" "utility4.ts" "utility5.ts" "utility6.ts")

echo "Resetting Haunted House Sample Project to buggy state..."
echo "Using reference files from: $ORIGINAL_DIR"
echo ""

# Track if any verification failed
VERIFICATION_FAILED=false

for file in "${FILES[@]}"; do
  ORIGINAL_FILE="$ORIGINAL_DIR/$file"
  TARGET_FILE="$SRC_DIR/$file"
  
  if [ ! -f "$ORIGINAL_FILE" ]; then
    echo -e "${RED}ERROR${NC}: Reference file not found: $ORIGINAL_FILE"
    exit 1
  fi
  
  # Compute SHA-256 of original file
  ORIGINAL_SHA=$(shasum -a 256 "$ORIGINAL_FILE" | awk '{print $1}')
  
  echo -n "Resetting $file... "
  
  # Copy file from .original-buggy to src
  cp "$ORIGINAL_FILE" "$TARGET_FILE"
  
  # Compute SHA-256 of newly written file
  WRITTEN_SHA=$(shasum -a 256 "$TARGET_FILE" | awk '{print $1}')
  
  # Verify the written file matches the original
  if [ "$ORIGINAL_SHA" == "$WRITTEN_SHA" ]; then
    echo -e "${GREEN}OK${NC} (SHA-256: ${ORIGINAL_SHA:0:16}...)"
  else
    echo -e "${RED}FAILED${NC}"
    echo -e "${RED}ERROR${NC}: SHA-256 mismatch for $file"
    echo "  Expected: $ORIGINAL_SHA"
    echo "  Got:      $WRITTEN_SHA"
    VERIFICATION_FAILED=true
  fi
done

echo ""

if [ "$VERIFICATION_FAILED" = true ]; then
  echo -e "${RED}Reset FAILED${NC}: One or more files failed SHA-256 verification"
  exit 1
else
  echo -e "${GREEN}Reset successful${NC}: All files restored and verified"
  exit 0
fi
