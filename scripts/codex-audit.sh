#!/usr/bin/env bash
# Codex 감사 실행 (읽기 전용 샌드박스).
# 사용법: scripts/codex-audit.sh T-001 [회차]
#   - 브랜치는 task/T-001-* 중 하나를 자동으로 찾습니다.
#   - 회차를 생략하면 docs/reviews/ 의 다음 번호를 씁니다.
#   - 결과는 docs/reviews/T-001-rN.md 에 저장됩니다.
set -euo pipefail

TASK="${1:-}"
if [[ -z "$TASK" ]]; then
  echo "사용법: $0 T-xxx [회차]" >&2
  exit 1
fi

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

if [[ ! -f "docs/tasks/${TASK}.md" ]]; then
  echo "작업 파일이 없습니다: docs/tasks/${TASK}.md" >&2
  exit 1
fi

BRANCH="$(git branch --list "task/${TASK}-*" --format='%(refname:short)' | head -n 1)"
if [[ -z "$BRANCH" ]]; then
  echo "작업 브랜치를 찾지 못했습니다: task/${TASK}-*" >&2
  exit 1
fi

ROUND="${2:-}"
if [[ -z "$ROUND" ]]; then
  ROUND=1
  while [[ -f "docs/reviews/${TASK}-r${ROUND}.md" ]]; do
    ROUND=$((ROUND + 1))
  done
fi
if (( ROUND > 3 )); then
  echo "감사가 3회를 넘었습니다. AGENTS.md 5절에 따라 사용자가 결정합니다." >&2
  exit 2
fi

OUT="docs/reviews/${TASK}-r${ROUND}.md"
PROMPT="$(sed -e "s|{{TASK}}|${TASK}|g" -e "s|{{BRANCH}}|${BRANCH}|g" -e "s|{{ROUND}}|${ROUND}|g" \
  docs/workflow/prompts/codex-audit.md)"

echo "Codex 감사: ${TASK} · 브랜치 ${BRANCH} · r${ROUND} → ${OUT}"
codex exec --sandbox read-only --cd "$ROOT" --output-last-message "$OUT" "$PROMPT"
echo "저장됨: ${OUT}"
