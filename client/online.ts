import { effectScope, onMounted, watch } from 'vue'
import type { EffectScope } from 'vue'
import { useRoute } from 'vue-router'
import { isClient } from '@vueuse/core'
import { Oneline } from '../helpers/oneline'
import { useAddonVercountConfig } from './options'
import { useVercountState } from './state'

let driverScope: EffectScope | undefined
let pageOnelineInstance: Oneline | undefined
let siteOnelineInstance: Oneline | undefined

/**
 * 在线人数单独成 composable，只有调用方才会把 PeerJS/uuid 打进产物。
 */
export function useAddonVercountOnline() {
  const vercountOptions = useAddonVercountConfig()
  const { placeholder, baseUrl } = vercountOptions.value
  const state = useVercountState(placeholder)

  if (!isClient)
    return { page: state.page, site: state.site }

  const route = useRoute()

  const pageUrl = () => (baseUrl ?? window.location.origin) + route.fullPath

  const setupPageOnelineListener = (href: string) => {
    pageOnelineInstance?.destroy()
    pageOnelineInstance = new Oneline(href)
    pageOnelineInstance.on('OnelineUpdate', (e) => {
      state.page.value.online = e.detail.count
    })
  }

  const setupSiteOnelineListener = () => {
    siteOnelineInstance?.destroy()
    siteOnelineInstance = new Oneline(baseUrl ?? window.location.origin)
    siteOnelineInstance.on('OnelineUpdate', (e) => {
      state.site.value.online = e.detail.count
    })
  }

  const startDriver = () => {
    // 只启动一次，之后的调用方共享同一个在线统计副作用
    if (driverScope)
      return

    setupSiteOnelineListener()

    const href = pageUrl()
    setupPageOnelineListener(href)

    // 独立 scope：不受首个调用方组件生命周期影响，路由变化只重建一次页面连接
    driverScope = effectScope(true)
    driverScope.run(() => {
      watch(() => pageUrl(), (next) => {
        setupPageOnelineListener(next)
      })
    })
  }

  onMounted(startDriver)

  return { page: state.page, site: state.site }
}
