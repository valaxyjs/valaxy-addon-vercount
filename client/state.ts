import { isClient } from '@vueuse/core'
import { ref } from 'vue'
import type { Ref } from 'vue'
import type { Page, Site } from '../types'

export interface VercountState {
  page: Ref<Page>
  site: Ref<Site>
}

let sharedState: VercountState | undefined

function createState(placeholder: number | string | undefined): VercountState {
  return {
    page: ref<Page>({ pv: placeholder, uv: placeholder, online: placeholder }),
    site: ref<Site>({ pv: placeholder, uv: placeholder, online: placeholder }),
  }
}

/**
 * 客户端共享同一份计数状态；服务端每次请求独立，避免跨请求污染。
 */
export function useVercountState(placeholder: number | string | undefined): VercountState {
  if (!isClient)
    return createState(placeholder)

  return sharedState ??= createState(placeholder)
}
