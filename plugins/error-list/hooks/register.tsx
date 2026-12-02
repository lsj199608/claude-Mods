import { atom, read, update } from 'claude-code'
import type { Elements, Register, RenderChildren } from 'claude-code'

import type { ErrorNav, ErrorTab, Job, JobError } from '../types'

const PANE = 'error-list'
const TOOL = 'job_log'
const TOOL_FULL = 'mcp__error-list__job_log'

// 저장 모양이 바뀌면 태그를 올린다 — 예전 버전이 남긴 값은 초기값으로 읽힌다
const jobs = atom({ plugin: 'error-list', key: 'jobs' } as const, [] as Job[], { shape: 'jobs-1' })
const nav = atom({ plugin: 'error-list', key: 'nav' } as const, { job: null, tab: 'error' } as ErrorNav, {
  shape: 'nav-1',
})

const TAB_TITLE: Record<ErrorTab, string> = { error: '에러', fix: '에러처리' }

const PROMPT = [
  '에러 목록 mod(error-list): 이 세션에서 난 에러와 해결 방법을 사용자의 에러 목록 창(/errorList)에 기록한다.',
  `- 새 작업(배포, 설치, 기능 구현 등)을 시작하면 ${TOOL_FULL} 의 new_job 으로 작업을 만든다 (제목은 "클러스터 생성 작업"처럼 짧은 명사구). 에러는 작업 아래에 모인다.`,
  '- 명령·빌드·테스트·도구 호출 중 에러가 나면 errors 로 에러 내용(message, 출력 원문을 짧게)과 설명(explanation, 무슨 뜻이고 왜 났는지)을 남긴다.',
  '- 그 에러를 해결하면 fixes 로 해결 방법(무엇을 바꾸고 어떤 명령으로 확인했는지)을 남긴다.',
  '- 비밀값(토큰·키·계정 ID)은 적지 않는다. 사용자에게 따로 알리지 않고 도구만 호출한다.',
].join('\n')

type ToolInput = {
  new_job?: string
  job?: string
  rename?: string
  delete_jobs?: string[]
  errors?: { step?: number; message: string; explanation: string }[]
  fixes?: { error: string; fix: string }[]
}

const SCHEMA = {
  type: 'object',
  properties: {
    new_job: { type: 'string', description: '새 작업 제목. 주면 작업을 만들고 이 호출의 나머지 항목은 그 작업에 붙는다' },
    job: { type: 'string', description: '기존 작업 id (예: j1). new_job 이 없을 때 대상' },
    rename: { type: 'string', description: '작업 제목 바꾸기' },
    delete_jobs: { type: 'array', items: { type: 'string' }, description: '지울 작업 id 목록 (중복·잘못 만든 작업 정리)' },
    errors: {
      type: 'array',
      description: '난 에러',
      items: {
        type: 'object',
        properties: {
          message: { type: 'string', description: '에러 내용 (출력 원문, 짧게)' },
          explanation: { type: 'string', description: '무슨 뜻인지, 왜 났는지' },
        },
        required: ['message', 'explanation'],
      },
    },
    fixes: {
      type: 'array',
      description: '에러 해결 방법',
      items: {
        type: 'object',
        properties: {
          error: { type: 'string', description: '에러 id (예: e1)' },
          fix: { type: 'string', description: '어떻게 해결했는지' },
        },
        required: ['error', 'fix'],
      },
    },
  },
}

/** 도구 입력을 목록에 반영하고, 모델에게 돌려줄 요약을 만든다 */
function apply(list: Job[], input: ToolInput): { list: Job[]; text: string } {
  let next = list.map(j => ({ ...j, steps: [...(j.steps ?? [])], errors: [...j.errors] }))
  if (input.delete_jobs?.length) {
    const gone = new Set(input.delete_jobs)
    next = next.filter(j => !gone.has(j.id))
    if (!input.new_job && !input.job) {
      return { list: next, text: `삭제 후 작업: ${next.map(j => `${j.id} ${j.title}`).join(', ') || '없음'}` }
    }
  }
  let job: Job | undefined
  if (input.new_job?.trim()) {
    const maxId = Math.max(0, ...list.map(j => Number(j.id.slice(1)) || 0))
    job = { id: `j${maxId + 1}`, title: input.new_job.trim(), steps: [], errors: [] }
    next.push(job)
  } else if (input.job) {
    job = next.find(j => j.id === input.job)
    if (!job) {
      return { list, text: `작업 ${input.job} 이 없습니다. 있는 작업: ${list.map(j => `${j.id} ${j.title}`).join(', ') || '없음'}` }
    }
  } else {
    return { list, text: 'new_job 또는 job 이 필요합니다.' }
  }
  if (input.rename?.trim()) job.title = input.rename.trim()
  const added: string[] = []
  for (const er of input.errors ?? []) {
    const error: JobError = { id: `e${job.errors.length + 1}`, message: er.message, explanation: er.explanation }
    job.errors.push(error)
    added.push(error.id)
  }
  const missing: string[] = []
  for (const f of input.fixes ?? []) {
    const target = job.errors.find(er => er.id === f.error)
    if (target) target.fix = f.fix
    else missing.push(f.error)
  }
  const lines = [`작업 ${job.id} "${job.title}": 에러 ${job.errors.length}개 (해결 ${fixedOf(job)})`]
  if (added.length) lines.push(`새 에러 id: ${added.join(', ')}`)
  if (missing.length) lines.push(`없는 에러 id: ${missing.join(', ')}`)
  return { list: next, text: lines.join('\n') }
}

const fixedOf = (job: Job) => job.errors.filter(e => e.fix).length

// ── 그리기 (snitch 패널과 같은 모양: 머리줄, 둥근 칸, 흐린 보조 줄, Esc 뒤로) ──────

type Ui = Pick<Elements[keyof Elements], 'Box' | 'Text' | 'Button'>

/** 왼쪽은 남는 너비를 채우고 오른쪽은 끝에 붙는 한 줄 */
function row(ui: Ui, key: string, left: RenderChildren, right: RenderChildren) {
  const { Box } = ui
  return (
    <Box key={key} flexDirection="row">
      <Box flexGrow={1} flexShrink={1}>
        {left}
      </Box>
      <Box flexShrink={0} marginLeft={1}>
        {right}
      </Box>
    </Box>
  )
}

/** 들여 쓴 보조 줄 */
function sub(ui: Ui, key: string, text: string, color: 'inactive' | 'success' = 'inactive') {
  const { Box, Text } = ui
  return (
    <Box key={key} paddingLeft={2}>
      <Text color={color}>{text}</Text>
    </Box>
  )
}

/** 작업 하나의 에러 개수 표시: 없으면 흐리게, 덜 고쳤으면 빨강, 다 고쳤으면 초록 */
function countText(ui: Ui, job: Job) {
  const { Text } = ui
  const total = job.errors.length
  const fixed = fixedOf(job)
  if (total === 0) return <Text color="inactive">에러 없음</Text>
  return (
    <Text>
      <Text color={fixed < total ? 'error' : 'inactive'}>{`에러 ${total}`}</Text>
      <Text color="inactive"> · </Text>
      <Text color={fixed === total ? 'success' : 'warning'}>{`해결 ${fixed}/${total}`}</Text>
    </Text>
  )
}

/** 목록 화면: 작업마다 한 줄, 누르면 그 작업의 에러 화면 */
function renderHome(ui: Ui, list: Job[], width: number, go: (job: string) => void) {
  const { Box, Text, Button } = ui
  const total = list.reduce((n, j) => n + j.errors.length, 0)
  const fixed = list.reduce((n, j) => n + fixedOf(j), 0)
  return (
    <Box key="home" flexDirection="column">
      {row(ui, 'header', <Text bold>에러 목록</Text>, <Text color="inactive">{`작업 ${list.length} · 에러 ${total} · 해결 ${fixed}`}</Text>)}
      <Text key="divider" color="inactive">
        {'─'.repeat(Math.max(1, width - 2))}
      </Text>
      {list.length === 0 ? (
        <Text key="empty" color="inactive">
          아직 기록된 작업 없음
        </Text>
      ) : (
        list.map((job, i) =>
          row(
            ui,
            `j-${job.id}`,
            <Button key={`open:${job.id}`} plain onPress={() => go(job.id)}>
              <Text color="inactive">{`${i + 1}. `}</Text>
              <Text bold={job.errors.length > 0} color={job.errors.length > 0 ? undefined : 'inactive'}>
                {job.title}
              </Text>
            </Button>,
            countText(ui, job),
          ),
        )
      )}
    </Box>
  )
}

/** 작업 화면 칸 두 개 (에러 / 에러처리), 고른 칸은 노란 테두리 */
function renderTiles(ui: Ui, job: Job, tab: ErrorTab, width: number, pick: (tab: ErrorTab) => void) {
  const { Box, Text, Button } = ui
  const tileWidth = Math.max(10, Math.floor((width - 2 - 1) / 2))
  const total = job.errors.length
  const fixed = fixedOf(job)
  const tile = (id: ErrorTab, value: string, valueColor: 'error' | 'success' | 'warning' | 'inactive', hotkey: string) => (
    <Box
      key={`tile-${id}`}
      width={tileWidth}
      flexDirection="column"
      borderStyle="round"
      borderColor={id === tab ? 'warning' : 'inactive'}
      paddingX={1}
    >
      <Button key={`tile-name-${id}`} plain hotkey={hotkey} onPress={() => pick(id)}>
        <Text color={id === tab ? 'warning' : 'inactive'}>{TAB_TITLE[id]}</Text>
      </Button>
      <Button key={`tile-count-${id}`} plain onPress={() => pick(id)}>
        <Text bold color={valueColor}>
          {value}
        </Text>
      </Button>
    </Box>
  )
  return (
    <Box key="tiles" flexDirection="row" columnGap={1}>
      {tile('error', `${total}개`, fixed < total ? 'error' : 'inactive', '1')}
      {tile('fix', total === 0 ? '0개' : `${fixed}/${total}`, total === 0 ? 'inactive' : fixed === total ? 'success' : 'warning', '2')}
    </Box>
  )
}

/** 에러 화면: ✗ 에러 원문, 아래에 설명 */
function renderErrors(ui: Ui, job: Job) {
  const { Box, Text } = ui
  if (job.errors.length === 0) {
    return (
      <Text key="none" color="inactive">
        이 작업에서 난 에러 없음
      </Text>
    )
  }
  return (
    <Box key="errors" flexDirection="column">
      {job.errors.map((er, i) => (
        <Box key={`e-${er.id}`} flexDirection="column" marginBottom={1}>
          <Text>
            <Text color={er.fix ? 'inactive' : 'error'}>{er.fix ? '✓ ' : '✗ '}</Text>
            <Text color="inactive">{`${i + 1}. `}</Text>
            <Text bold>{er.message}</Text>
          </Text>
          {sub(ui, `ex-${er.id}`, er.explanation)}
        </Box>
      ))}
    </Box>
  )
}

/** 에러처리 화면: 에러 한 줄, 아래에 해결 방법 (없으면 아직) */
function renderFixes(ui: Ui, job: Job) {
  const { Box, Text } = ui
  if (job.errors.length === 0) {
    return (
      <Text key="none" color="inactive">
        처리할 에러 없음
      </Text>
    )
  }
  return (
    <Box key="fixes" flexDirection="column">
      {job.errors.map((er, i) => (
        <Box key={`f-${er.id}`} flexDirection="column" marginBottom={1}>
          <Text>
            <Text color={er.fix ? 'success' : 'warning'}>{er.fix ? '✓ ' : '○ '}</Text>
            <Text color="inactive">{`${i + 1}. `}</Text>
            <Text color={er.fix ? undefined : 'inactive'}>{er.message}</Text>
          </Text>
          {er.fix ? sub(ui, `fx-${er.id}`, er.fix, 'success') : sub(ui, `fx-${er.id}`, '아직 해결 안 됨')}
        </Box>
      ))}
    </Box>
  )
}

/** 작업 화면: 에러 목록 / 작업 이름 머리줄 + 칸 두 개 + 고른 칸의 내용 */
function renderJob(
  ui: Ui,
  job: Job,
  tab: ErrorTab,
  width: number,
  actions: { home: () => void; pick: (tab: ErrorTab) => void },
) {
  const { Box, Text, Button } = ui
  return (
    <Box key="job" flexDirection="column">
      {row(
        ui,
        'header',
        <Box flexDirection="row">
          <Button key="crumb-home" label="에러 목록" plain dimColor onPress={actions.home} />
          <Text color="subtle">{' / '}</Text>
          <Text bold wrap="truncate-end">
            {job.title}
          </Text>
        </Box>,
        <Text color="subtle">Esc 뒤로</Text>,
      )}
      <Text key="gap"> </Text>
      {renderTiles(ui, job, tab, width, actions.pick)}
      <Text key="gap2"> </Text>
      {tab === 'error' ? renderErrors(ui, job) : renderFixes(ui, job)}
    </Box>
  )
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'errorList',
      description: '이 세션의 에러 목록 창 열기 (작업을 고르면 에러·에러처리)',
    })
    await $.tool.register({
      name: TOOL,
      description:
        '사용자의 에러 목록 창에 이 세션의 작업과 에러를 기록한다: 새 작업(new_job), 에러(errors: 원문 + 설명), 에러 해결(fixes).',
      inputSchema: SCHEMA,
      isDeferred: false,
      isConcurrencySafe: true,
      title: '에러 목록 기록',
    })
    return next(e)
  })

  on('prompt.compose', async ($, e, next) => {
    const composed = await next(e)
    return { sections: [...composed.sections, { id: 'error-list:guide', text: PROMPT, scope: 'session' }] }
  })

  on('command.run', { command: 'errorList' }, async $ => {
    await update($, nav, n => ({ job: null, tab: n?.tab ?? 'error' }))
    await $.ui.open({ id: PANE, title: '에러 목록', focus: true, closeOnEscape: true })
    const list = await read($, jobs)
    const total = list.reduce((n, j) => n + j.errors.length, 0)
    return { text: `에러 목록 창을 열었습니다 (작업 ${list.length}개, 에러 ${total}개).` }
  })

  on('tool.run', { tool: 'mcp__error-list__job_log' }, async ($, e) => {
    // MCP 도구 인자는 e 에 바로 펼쳐져 온다 (e.input 이 아님)
    const input = e as unknown as ToolInput
    let text = ''
    await update($, jobs, list => {
      const out = apply(list ?? [], input)
      text = out.text
      return out.list
    })
    return { result: text }
  })

  /** 기록 도구 호출은 대화창에 줄을 그리지 않는다 (ctrl+o 전체 보기와 실패한 호출은 그대로 보임) */
  on('ui.render', { component: 'ToolUse', props: { tool: 'mcp__error-list__job_log' } }, ($, e, next) => {
    if (e.props.isExpanded || e.props.isErrored) return next(e)
    const { Box } = $.ui.resolve(e)
    return <Box />
  })
  on('ui.render', { component: 'ToolResult', props: { tool: 'mcp__error-list__job_log' } }, ($, e, next) => {
    if (e.props.isErrored) return next(e)
    const { Box } = $.ui.resolve(e)
    return <Box />
  })

  /** Esc: 작업 화면이면 목록으로 (패널은 그대로), 목록이면 닫기 */
  on('ui.close', { id: PANE }, async ($, e, next) => {
    const current = await read($, nav)
    if (e.origin.kind === 'person' && current.job !== null) {
      await update($, nav, n => ({ job: null, tab: n?.tab ?? 'error' }))
      return { value: undefined }
    }
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Text } = ui
    const width = Math.max(20, e.props.bodyColumns)
    const list = await read($, jobs)
    const where = await read($, nav)
    const job = where.job === null ? undefined : list.find(j => j.id === where.job)
    const goHome = () => void update($, nav, n => ({ job: null, tab: n?.tab ?? 'error' }))

    const body = job
      ? renderJob(ui, job, where.tab, width, {
          home: goHome,
          pick: tab => void update($, nav, n => ({ job: n?.job ?? null, tab })),
        })
      : renderHome(ui, list, width, id => void update($, nav, (): ErrorNav => ({ job: id, tab: 'error' })))

    return (
      <Box flexDirection="column" paddingX={1}>
        {body}
        {where.job !== null && !job ? (
          <Text key="gone" color="inactive">
            이 작업은 더 이상 없음
          </Text>
        ) : (
          <Text key="no-gone" />
        )}
      </Box>
    )
  })
}
