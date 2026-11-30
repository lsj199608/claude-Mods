import { expect, test } from 'claude-code/testing'

// $.command.run 은 엔진이 채우는 값(origin·presentation)까지 받는다
const run = { command: 'tokens', args: '', origin: { kind: 'composer' } as const, presentation: { isFullscreen: false, columns: 120 } }

// 창을 놓을 화면이 없으면(백그라운드 작업·claude -p 등) 이유를 알리고, 숫자 요약은 그대로 글자로 보여 준다
test('창이 안 놓이면 이유 + 글자 요약', async ($, on) => {
  on('command.register', () => ({ value: { command: 'tokens' } }))
  on('clock.now', () => ({ value: Date.UTC(2026, 10, 30) }))
  on('store.get', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: false, reason: 'no-surface' } }))

  const r = await $.command.run(run)
  expect(r.text).toContain('창을 띄울 수 없어')
  expect(r.text).toContain('no-surface')
  expect(r.text).toContain('세션  입력')
})

test('창이 놓이면 요약만', async ($, on) => {
  on('command.register', () => ({ value: { command: 'tokens' } }))
  on('clock.now', () => ({ value: Date.UTC(2026, 10, 30) }))
  on('store.get', () => ({ value: undefined }))
  on('ui.open', () => ({ value: { isPlaced: true } }))

  const r = await $.command.run(run)
  expect(r.text).toContain('세션  입력')
  expect(r.text).not.toContain('창을 띄울 수 없어')
})
