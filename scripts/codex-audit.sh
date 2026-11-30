#!/usr/bin/env bash
# Codex 감사 실행 (읽기 전용 샌드박스).
# 사용법: scripts/codex-audit.sh T-001 [회차]
#   - main의 BOARD ACTIVE가 이 작업이고, 감사자가 Codex이고, 구현자가 Codex가 아닐 때만 실행합니다.
#   - 대상 작업 브랜치(task/T-001-*)에 체크아웃한 상태에서 실행해야 합니다.
#   - 회차는 1~3만 허용합니다(최초 감사 포함 총 3회). 생략하면 다음 번호를 씁니다.
#   - 결과는 docs/reviews/T-001-rN.md 에 저장됩니다. 기존 기록은 덮어쓰지 않습니다.
set -euo pipefail

if (( $# < 1 || $# > 2 )); then
  echo "사용법: $0 T-xxx [회차 1-3]" >&2
  exit 1
fi
TASK="$1"
if [[ ! "$TASK" =~ ^T-[0-9]{3,}$ ]]; then
  echo "작업 ID 형식이 아닙니다: ${TASK} (예: T-001)" >&2
  exit 1
fi

ROOT="$(git rev-parse --show-toplevel)"
cd "$ROOT"

# 1) 잠금과 역할 확인 (기준: main의 BOARD)
ACTIVE="$("$ROOT/scripts/active-task.sh" main)" || exit 1
ACTIVE_ID="$(printf '%s' "$ACTIVE" | cut -f1)"
ACTIVE_IMPL="$(printf '%s' "$ACTIVE" | cut -f2)"
ACTIVE_AUDIT="$(printf '%s' "$ACTIVE" | cut -f3)"
if [[ "$ACTIVE_ID" != "$TASK" ]]; then
  echo "main의 ACTIVE 작업이 ${TASK}가 아닙니다 (현재: ${ACTIVE_ID:-없음})." >&2
  exit 1
fi
if [[ "$ACTIVE_AUDIT" != "Codex" || "$ACTIVE_IMPL" == "Codex" ]]; then
  echo "이 작업의 감사자는 Codex가 아닙니다 (구현자 ${ACTIVE_IMPL} · 감사자 ${ACTIVE_AUDIT}). 구현자는 자기 작업을 감사할 수 없습니다." >&2
  exit 1
fi

# 2) 대상 브랜치 확인: 작업 파일의 '브랜치' 칸과 현재 브랜치를 직접 대조합니다.
CURRENT="$(git branch --show-current)"
if [[ ! -f "docs/tasks/${TASK}.md" ]]; then
  echo "현재 브랜치(${CURRENT:-분리된 HEAD})에 작업 파일이 없습니다: docs/tasks/${TASK}.md" >&2
  echo "작업 브랜치로 이동한 뒤 실행하세요. 후보: $(git branch --list "task/${TASK}-*" --format='%(refname:short)' | tr '\n' ' ')" >&2
  exit 1
fi
BRANCH="$(awk -F '`' '/^\| 브랜치 \|/ { print $2; exit }' "docs/tasks/${TASK}.md")"
if [[ ! "$BRANCH" =~ ^task/${TASK}- ]]; then
  echo "작업 파일의 '브랜치' 칸이 비었거나 형식이 다릅니다: '${BRANCH}' (예: task/${TASK}-짧은-이름)" >&2
  exit 1
fi
if [[ "$CURRENT" != "$BRANCH" ]]; then
  echo "작업 파일에 적힌 브랜치에서 실행하세요: git switch ${BRANCH} (현재: ${CURRENT:-분리된 HEAD})" >&2
  exit 1
fi

# 3) 회차 결정
if (( $# == 2 )); then
  ROUND="$2"
  if [[ ! "$ROUND" =~ ^[1-3]$ ]]; then
    echo "회차는 1, 2, 3만 허용합니다: ${ROUND}" >&2
    exit 1
  fi
else
  ROUND=1
  while [[ -e "docs/reviews/${TASK}-r${ROUND}.md" ]]; do
    ROUND=$((ROUND + 1))
  done
  if (( ROUND > 3 )); then
    echo "감사가 이미 3회(r1-r3) 진행됐습니다. AGENTS.md 5절에 따라 사용자가 결정합니다." >&2
    exit 2
  fi
fi

OUT="docs/reviews/${TASK}-r${ROUND}.md"
if [[ -e "$OUT" ]]; then
  echo "이미 있는 감사 기록은 덮어쓰지 않습니다: ${OUT}" >&2
  exit 1
fi

# 4) 실행 (임시 파일은 같은 폴더에 두어 원자적으로 연결합니다)
PROMPT="$(sed -e "s|{{TASK}}|${TASK}|g" -e "s|{{BRANCH}}|${BRANCH}|g" -e "s|{{ROUND}}|${ROUND}|g" \
  docs/workflow/prompts/codex-audit.md)"
CODEX_BIN="$("$ROOT/scripts/codex-bin.sh")"

TMP="$(mktemp "docs/reviews/.${TASK}-r${ROUND}.XXXXXX")"
trap 'rm -f "$TMP"' EXIT

echo "Codex 감사: ${TASK} · 브랜치 ${BRANCH} · r${ROUND} → ${OUT}"
set +e
"$CODEX_BIN" exec --sandbox read-only --cd "$ROOT" --output-last-message "$TMP" "$PROMPT"
STATUS=$?
set -e

if (( STATUS != 0 )); then
  echo "Codex 실행이 실패했습니다(종료 코드 ${STATUS}). 감사 기록을 남기지 않았습니다." >&2
  exit 3
fi
if ! grep -qE '^판정: (PASS|FAIL)[[:space:]]*$' "$TMP"; then
  echo "결과에 '판정: PASS' 또는 '판정: FAIL' 줄이 없습니다. 감사 기록을 남기지 않았습니다." >&2
  exit 3
fi

# ln은 대상이 이미 있으면 실패하므로, 같은 회차를 두 번 저장하지 않습니다.
if ! ln "$TMP" "$OUT" 2>/dev/null; then
  echo "다른 실행이 먼저 ${OUT}을 저장했습니다. 기존 기록을 보존합니다." >&2
  exit 1
fi
echo "저장됨: ${OUT}"
