#!/usr/bin/env bash
# Codex 구현 세션 시작 (전략 B). 대화형 Codex를 작업 프롬프트와 함께 엽니다.
# 사용법: scripts/codex-implement.sh T-001 짧은-이름
#   - 브랜치 task/T-001-짧은-이름 을 만들거나 그 브랜치로 이동합니다.
#   - BOARD.md 의 ACTIVE가 이 작업 · Codex 인지는 Codex가 시작할 때 다시 확인합니다.
set -euo pipefail

TASK="${1:-}"
SLUG="${2:-}"
if [[ -z "$TASK" || -z "$SLUG" ]]; then
  echo "사용법: $0 T-xxx 짧은-이름" >&2
  exit 1
fi

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

if [[ ! -f "docs/tasks/${TASK}.md" ]]; then
  echo "작업 파일이 없습니다: docs/tasks/${TASK}.md" >&2
  exit 1
fi
# 잠금의 기준은 main의 BOARD입니다(작업 트리의 BOARD가 아님).
ACTIVE="$("$ROOT/scripts/active-task.sh" main)" || exit 1
ACTIVE_ID="$(printf '%s' "$ACTIVE" | cut -f1)"
ACTIVE_IMPL="$(printf '%s' "$ACTIVE" | cut -f2)"
if [[ "$ACTIVE_ID" != "$TASK" || "$ACTIVE_IMPL" != "Codex" ]]; then
  echo "BOARD.md ACTIVE가 '${TASK} · 구현자 Codex'가 아닙니다 (현재: ${ACTIVE_ID:-없음} · ${ACTIVE_IMPL:-없음})." >&2
  echo "먼저 사용자가 잠금을 걸어주세요." >&2
  exit 1
fi
if [[ -n "$(git status --porcelain)" ]]; then
  echo "커밋하지 않은 변경이 있습니다. 정리한 뒤 다시 실행하세요." >&2
  exit 1
fi

BRANCH="task/${TASK}-${SLUG}"
if git show-ref --verify --quiet "refs/heads/${BRANCH}"; then
  git switch "$BRANCH"
else
  git switch -c "$BRANCH"
fi

PROMPT="$(sed -e "s|{{TASK}}|${TASK}|g" -e "s|{{BRANCH}}|${BRANCH}|g" \
  docs/workflow/prompts/codex-implement.md)"

CODEX_BIN="$("$ROOT/scripts/codex-bin.sh")"
exec "$CODEX_BIN" --cd "$ROOT" "$PROMPT"
