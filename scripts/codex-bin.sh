#!/usr/bin/env bash
# 사용할 Codex CLI 경로를 출력합니다.
# 우선순위: 환경변수 CODEX_BIN → PATH의 codex → ChatGPT 앱에 들어 있는 Codex
# PATH의 codex가 오래되어 현재 모델 설정을 지원하지 못하면 CODEX_BIN으로 다른 경로를 지정하세요.
set -euo pipefail

APP_CODEX="/Applications/ChatGPT.app/Contents/Resources/codex-cli/CodexCLI.app/Contents/MacOS/codex"

if [[ -n "${CODEX_BIN:-}" ]]; then
  echo "$CODEX_BIN"
elif command -v codex >/dev/null 2>&1; then
  command -v codex
elif [[ -x "$APP_CODEX" ]]; then
  echo "$APP_CODEX"
else
  echo "Codex CLI를 찾지 못했습니다. CODEX_BIN 환경변수로 경로를 지정하세요." >&2
  exit 1
fi
