import { effectScope, onMounted, watch } from 'vue'
import type { EffectScope } from 'vue'
import { useRoute } from 'vue-router'
import { isClient } from '@vueuse/core'
import { useAddonVercountConfig } from './options'
import { useVercountState } from './state'

let driverScope: EffectScope | undefined

export function useAddonVercount() {
  const vercountOptions = useAddonVercountConfig()
  const { placeholder, api, baseUrl } = vercountOptions.value
  const state = useVercountState(placeholder)

  if (!isClient)
    return { page: state.page, site: state.site }

  const route = useRoute()

  const defaultUrl = 'https://events.vercount.one/api/v2/log?jsonpCallback=VisitorCountCallback'
  const cnUrl = 'https://cn.vercount.one/api/v2/log?jsonpCallback=VisitorCountCallback'

  const url = api === 'cn' ? cnUrl : api || defaultUrl

  const pageUrl = () => (baseUrl ?? window.location.origin) + route.fullPath

  const fetchVisitorCount = (href: string) => {
    fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json'},
      body: JSON.stringify({ url: href }),
    })
      .then((response) => {
        if (!response.ok)
          throw new Error(`Network response was not ok.`)

        return response.json()
      })
      .then((response) => {
        const data = response.data
        state.page.value.pv = data.page_pv
        state.page.value.uv = data.page_uv

        state.site.value.pv = data.site_pv
        state.site.value.uv = data.site_uv
      }).catch ((error) => {
        console.error('Error fetching visitor count:', error)
      })
  }

  const startDriver = () => {
    // 只启动一次，之后的调用方共享同一个计数副作用
    if (driverScope)
      return

    fetchVisitorCount(pageUrl())

    // 独立 scope：不受首个调用方组件生命周期影响，路由变化只计数一次
    driverScope = effectScope(true)
    driverScope.run(() => {
      watch(() => pageUrl(), (next) => {
        fetchVisitorCount(next)
      })
    })
  }

  onMounted(startDriver)

  return { page: state.page, site: state.site }
}
