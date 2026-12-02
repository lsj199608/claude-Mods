import { expect, test } from 'claude-code/testing'

const TOOL = 'mcp__error-list__job_log'

const PANE = {
  plugin: 'error-list',
  component: 'Pane',
  requestId: 'error-list',
  props: {
    title: '에러 목록',
    isFocused: true,
    bodyColumns: 80,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 20 },
    view: {},
  },
  viewport: { columns: 80, rows: 20 },
} as const

test('작업과 에러를 기록하고 목록 → 에러 → 에러처리로 본다', async ($, on) => {
  on('command.register', () => ({ value: { command: 'errorList' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))

  const created = await $.tool.call({
    tool: TOOL,
    new_job: '클러스터 생성 작업',
    errors: [{ message: 'not eligible for Free Tier', explanation: '무료 플랜은 무료 등급 인스턴스만' }],
  })
  expect(String(created.result)).toContain('작업 j1 "클러스터 생성 작업": 에러 1개 (해결 0)')
  expect(String(created.result)).toContain('새 에러 id: e1')

  await $.tool.call({ tool: TOOL, new_job: '설치 작업' })
  const fixed = await $.tool.call({ tool: TOOL, job: 'j1', fixes: [{ error: 'e1', fix: 'm7i-flex.large 로 바꿈' }] })
  expect(String(fixed.result)).toContain('해결 1')

  const list = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await list.find({ type: 'Text', text: /작업 2 · 에러 1 · 해결 1/ }))).toBeDefined()
  expect((await list.find({ key: 'open:j1' }))?.text).toContain('1. 클러스터 생성 작업')
  expect((await list.find({ key: 'open:j2' }))?.text).toContain('2. 설치 작업')

  // 작업을 고르면 같은 창이 그 작업의 에러 화면으로
  await list.press({ key: 'open:j1' })
  expect(await list.find({ type: 'Text', text: /not eligible for Free Tier/ })).toBeDefined()
  expect(await list.find({ type: 'Text', text: /무료 플랜은 무료 등급 인스턴스만/ })).toBeDefined()

  await list.press({ key: 'tile-name-fix' })
  expect(await list.find({ type: 'Text', text: /m7i-flex\.large 로 바꿈/ })).toBeDefined()

  // 머리줄 "에러 목록" = 목록으로
  await list.press({ key: 'crumb-home' })
  expect(await list.find({ key: 'open:j2' })).toBeDefined()
  await list.unmount()
})

test('잘못된 입력은 기록하지 않고 이유를 돌려준다', async ($) => {
  expect(String((await $.tool.call({ tool: TOOL })).result)).toContain('new_job 또는 job 이 필요합니다')
  expect(String((await $.tool.call({ tool: TOOL, job: 'j9' })).result)).toContain('작업 j9 이 없습니다')
  const r = await $.tool.call({ tool: TOOL, new_job: 'a', fixes: [{ error: 'e5', fix: 'x' }] })
  expect(String(r.result)).toContain('없는 에러 id: e5')
})
