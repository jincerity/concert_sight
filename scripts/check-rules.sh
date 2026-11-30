#!/usr/bin/env bash
# 규칙 파일 점검: 줄 수 제한, CLAUDE.md의 AGENTS.md import, ACTIVE 작업 개수.
set -uo pipefail

ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
cd "$ROOT"
FAIL=0
LIMIT=200

for f in AGENTS.md CLAUDE.md; do
  if [[ ! -f "$f" ]]; then
    echo "FAIL  $f 없음"; FAIL=1; continue
  fi
  n=$(wc -l < "$f" | tr -d ' ')
  if (( n > LIMIT )); then
    echo "FAIL  $f ${n}줄 (> ${LIMIT})"; FAIL=1
  else
    echo "ok    $f ${n}줄"
  fi
done

if [[ "$(head -n 1 CLAUDE.md 2>/dev/null)" == "@AGENTS.md" ]]; then
  echo "ok    CLAUDE.md 첫 줄이 @AGENTS.md"
else
  echo "FAIL  CLAUDE.md 첫 줄이 @AGENTS.md 가 아님"; FAIL=1
fi

# ACTIVE 절에서 'T-'로 시작하는 줄 수를 셉니다.
active=$(awk '/^## ACTIVE/{f=1;next} /^## /{f=0} f && /T-[0-9]+/' docs/tasks/BOARD.md 2>/dev/null | wc -l | tr -d ' ')
if (( active > 1 )); then
  echo "FAIL  ACTIVE 작업이 ${active}개 (최대 1개)"; FAIL=1
else
  echo "ok    ACTIVE 작업 ${active}개"
fi

exit $FAIL
