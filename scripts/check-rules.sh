#!/usr/bin/env bash
# 규칙 파일 점검 (AGENTS.md 12절)
# - 저장소 안의 모든 CLAUDE.md·AGENTS.md·.claude/rules/*.md 가 200줄 이하인지
# - 루트 CLAUDE.md, 그리고 AGENTS.md와 같은 폴더에 있는 CLAUDE.md 의 첫 줄이 @AGENTS.md 인지
# - BOARD의 ACTIVE 작업이 1개 이하인지
set -uo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$ROOT"
FAIL=0
LIMIT=200

if [[ ! -f AGENTS.md || ! -f CLAUDE.md ]]; then
  echo "FAIL  루트에 AGENTS.md 또는 CLAUDE.md 없음"; FAIL=1
fi

FILES="$(find . \( -path ./.git -o -path '*/node_modules' \) -prune -o \
  \( -name CLAUDE.md -o -name AGENTS.md -o -path './.claude/rules/*.md' \) -type f -print | sort)"

while IFS= read -r f; do
  [[ -z "$f" ]] && continue
  n=$(awk 'END { print NR }' "$f")
  if (( n > LIMIT )); then
    echo "FAIL  ${f#./} ${n}줄 (> ${LIMIT})"; FAIL=1
  else
    echo "ok    ${f#./} ${n}줄"
  fi
  if [[ "$(basename "$f")" == "CLAUDE.md" && -f "$(dirname "$f")/AGENTS.md" ]]; then
    if [[ "$(head -n 1 "$f")" != "@AGENTS.md" ]]; then
      echo "FAIL  ${f#./} 첫 줄이 @AGENTS.md 가 아님"; FAIL=1
    fi
  fi
done <<< "$FILES"

if ACTIVE="$("$ROOT/scripts/active-task.sh")"; then
  if [[ -z "$ACTIVE" ]]; then
    echo "ok    ACTIVE 작업 0개"
  else
    echo "ok    ACTIVE 작업 1개: $(printf '%s' "$ACTIVE" | cut -f1) (구현자 $(printf '%s' "$ACTIVE" | cut -f2))"
  fi
else
  echo "FAIL  ACTIVE 작업을 확인하지 못함"; FAIL=1
fi

exit $FAIL
