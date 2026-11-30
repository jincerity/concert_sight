@AGENTS.md

# CLAUDE.md — Claude Code 전용 추가 규칙

> 공통 규칙은 위의 `AGENTS.md`가 기준입니다. 이 파일에는 Claude Code에만 해당하는 내용만 둡니다.
> **200줄을 넘기지 않습니다.** 사용자 승인 없이 수정하지 않습니다.

## 시작할 때

1. `scripts/active-task.sh main`으로 **main의** ACTIVE를 확인합니다. 작업 트리의 BOARD가 아니라 main이 기준입니다.
2. 출력이 `작업ID · Claude Code · Codex`이면 구현자로, `작업ID · Codex · Claude Code`이면 **감사자(읽기 전용)** 로 행동합니다.
3. 출력이 비어 있으면 코드를 쓰지 않습니다. 사용자와 다음 작업을 정하는 데서 시작합니다.

## 구현자일 때 (전략 A)

- 새 기능·설계는 superpowers 스킬 흐름을 따릅니다: brainstorming → writing-plans → 구현(TDD 가능하면 TDD).
- 작업 파일의 완료기준을 체크리스트로 보며 진행합니다.
- 끝나면 작업 파일의 Handoff를 쓰고, 사용자에게 Codex 감사 실행을 요청합니다.
  감사는 `scripts/codex-audit.sh T-xxx`로 돌릴 수 있습니다. 실행 여부는 사용자가 정합니다.
- Codex 감사 결과를 받으면 superpowers의 receiving-code-review 원칙대로 처리합니다.
  지적을 그대로 따르지 말고 근거를 확인합니다. 동의하지 않으면 이유를 감사 기록 아래에 답글로 남깁니다.

## 감사자일 때 (전략 B)

- 파일을 수정하지 않습니다. 쓸 수 있는 파일은 `docs/reviews/T-xxx-rN.md` 하나뿐입니다.
- 프롬프트 템플릿은 `docs/workflow/prompts/claude-audit.md`를 씁니다.
- 테스트는 실행해도 되지만, 결과물(빌드 산출물 등)을 커밋하지 않습니다.

## 하지 않는 것

- 사용자가 요청하지 않은 커밋·푸시·PR 생성을 하지 않습니다.
- Codex가 구현 중인 브랜치에 커밋하지 않습니다.
- 서브에이전트를 병렬로 돌려 같은 파일을 동시에 수정하지 않습니다.
