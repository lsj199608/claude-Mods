# claude-mods

Claude Code용 mod(플러그인) 모음입니다.

| mod | 명령 | 하는 일 |
|---|---|---|
| `question-history` | `/questions` | "질문 목록" 탭에서 질문을 고르면 "답변" 탭에 그 답변. `/questions 3` = 3번 답변 바로 열기 |
| `error-list` | `/errorList` | 이 세션에서 난 에러를 작업별로 모아, 작업을 고르면 "에러"(원문·설명) / "에러처리"(해결 방법) 칸 |

## 설치

터미널의 Claude Code 입력창에서:

```
/plugin install question-history --marketplace lsj199608/claude-Mods
/plugin install error-list --marketplace lsj199608/claude-Mods
```

처음에는 `Add marketplace?`에 `y`, 그다음 범위(user)를 Enter로 고릅니다.

셸에서:

```
claude plugin install question-history --marketplace lsj199608/claude-Mods
claude plugin install error-list --marketplace lsj199608/claude-Mods
```

데스크톱 앱에서는 입력창 옆 + → Plugins → Add marketplace에 `lsj199608/claude-Mods` → Add plugin.

## 업데이트

새 버전을 받을 때 (셸에서):

```
claude plugin marketplace update claude-mods
claude plugin update question-history@claude-mods
claude plugin update error-list@claude-mods
```

첫 줄이 마켓플레이스(이 저장소)를 GitHub 최신으로 다시 받고, 나머지가 mod를 새 버전으로 바꿉니다. 끝나면 Claude Code를 다시 시작해야 적용됩니다.
mod를 고쳐 올릴 때는 그 mod의 `.claude-plugin/plugin.json` `version`을 올려야 업데이트로 인식됩니다.

## 사용법

### /questions (question-history)
- 이 세션의 대화만 (`/compact` 이전 대화는 없음)
- 답변 탭: `b` 목록, `j`/`k` 아래/위, `p`/`n` 이전/다음 질문

### /errorList (error-list)
- **기록은 Claude가 한다**: mod가 Claude에게 기록 도구(`job_log`)와 사용 규칙을 넣어 준다. 새 작업을 시작하면 작업을 만들고,
  명령·빌드·테스트 중 에러가 나면 에러 원문과 설명을, 고치면 해결 방법을 남긴다. 비밀값은 적지 않는다.
- 기록 도구 호출은 대화창에 줄을 그리지 않는다 (실패한 호출과 `ctrl+o` 전체 보기에서는 보임)
- 창: 목록(작업마다 `에러 n · 해결 m/n`) → 작업을 누르면 같은 창에서 **에러** / **에러처리** 칸 (`1`/`2`로 전환), `Esc`나 머리줄 "에러 목록"으로 목록에, 목록에서 `Esc`는 닫기
- 이 세션의 기록만 (세션을 새로 시작하면 비어 있음)

### 창이 안 뜰 때
창(pane)은 그것을 그릴 화면이 붙어 있어야 뜹니다. 백그라운드 작업, `claude -p`, 창을 지원하지 않는 화면에서는 창이 그려지지 않으므로,
`/questions`는 **그 이유를 한 줄로 알리고 내용을 글자로** 대신 보여 줍니다
(번호 붙은 질문 목록, `/questions 3`은 3번 질문과 답변 전체).

### 창이 오른쪽에 안 붙고 입력창 위에 뜰 때
터미널 Claude Code의 화면 방식 때문입니다. **전체 화면 방식**에서만 창이 대화 오른쪽에 붙고(터미널 폭 110칸 이상),
일반 화면 방식에서는 입력창 위에 끼워 넣어집니다. `~/.claude/settings.json`에서:

```json
"tui": "fullscreen"
```

(`"default"`면 일반 화면) 으로 바꾸고 Claude Code를 다시 시작합니다. 창 닫기는 `ctrl+x` → `x`, 창 사이 이동은 `ctrl+x` → `tab`.

## 개발 (이 저장소를 고칠 때)

`~/.claude/settings.json`의 `env.CLAUDE_CODE_PLUGIN_DIRS`에 `plugins/<mod>` 폴더들을 `;`로 이어 적으면 모든 세션에서 이 폴더의 mod가 켜지고, 파일을 고치면 다시 읽힙니다. 같은 mod를 `/plugin install`로도 설치하면 두 번 켜지므로 둘 중 하나만 씁니다.

```
cd plugins/question-history && claude plugin test .
claude plugin validate plugins/question-history
cd plugins/error-list && claude plugin test .
```

## 라이선스

MIT
