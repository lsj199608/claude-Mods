/** 예전 버전이 남긴 단계 (지금은 화면에 안 보임, 저장값 호환용) */
export type JobStep = { n: number; summary: string; detail: string }

/** 작업 중 난 에러: 에러 화면에는 message·explanation, 에러처리 화면에는 fix */
export type JobError = {
  id: string
  step?: number
  message: string
  explanation: string
  fix?: string
}

export type Job = { id: string; title: string; steps: JobStep[]; errors: JobError[] }

export type ErrorTab = 'error' | 'fix'

/** 패널 화면: job 이 null 이면 목록, 아니면 그 작업의 에러/에러처리 */
export type ErrorNav = { job: string | null; tab: ErrorTab }

declare module 'claude-code' {
  interface PluginState {
    'error-list': {
      jobs: Shaped<Job[]>
      nav: Shaped<ErrorNav>
    }
  }
}
