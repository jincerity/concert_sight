#!/usr/bin/env bash
# BOARD.md의 ACTIVE 작업을 읽어 "작업ID<TAB>구현자<TAB>감사자" 한 줄로 출력합니다.
# 사용법: scripts/active-task.sh [git-ref]
#   - git-ref를 주면 그 ref의 BOARD를 읽습니다(예: main). 잠금의 기준은 main입니다.
#   - 생략하면 현재 작업 트리의 BOARD를 읽습니다(check-rules.sh용).
# ACTIVE가 비어 있으면 아무것도 출력하지 않고 종료 코드 0.
# BOARD를 읽지 못하거나 ACTIVE 절이 없거나 작업이 2개 이상이면 종료 코드 1.
set -euo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
REF="${1:-}"

if [[ -n "$REF" ]]; then
  if ! CONTENT="$(git -C "$ROOT" show "${REF}:docs/tasks/BOARD.md" 2>/dev/null)"; then
    echo "${REF}의 BOARD를 읽을 수 없습니다." >&2
    exit 1
  fi
else
  BOARD="${ROOT}/docs/tasks/BOARD.md"
  if [[ ! -r "$BOARD" ]]; then
    echo "BOARD를 읽을 수 없습니다: ${BOARD}" >&2
    exit 1
  fi
  CONTENT="$(cat "$BOARD")"
fi

# 헤더 확인과 줄 고르기를 awk 한 번으로 처리합니다(입력을 끝까지 읽으므로 파이프가 끊기지 않습니다).
PARSED="$(printf '%s\n' "$CONTENT" | awk '
  /^## ACTIVE/ { seen = 1; inside = 1; next }
  /^## /       { inside = 0 }
  inside && /^- T-[0-9]+/ { print }
  END { if (!seen) print "__NO_ACTIVE_SECTION__" }
')"

if [[ "$PARSED" == *"__NO_ACTIVE_SECTION__"* ]]; then
  echo "BOARD에 '## ACTIVE' 절이 없습니다." >&2
  exit 1
fi

COUNT=0
[[ -n "$PARSED" ]] && COUNT=$(printf '%s\n' "$PARSED" | awk 'END { print NR }')

if (( COUNT > 1 )); then
  echo "ACTIVE 작업이 ${COUNT}개입니다(최대 1개)." >&2
  exit 1
fi
if (( COUNT == 0 )); then
  exit 0
fi

printf '%s\n' "$PARSED" | awk -F ' · ' '{
  id = $1; sub(/^- /, "", id);
  gsub(/^ +| +$/, "", $2); gsub(/^ +| +$/, "", $3);
  printf "%s\t%s\t%s\n", id, $2, $3
}'
