import { effectScope, onMounted, ref, watch } from 'vue'
import type { EffectScope, Ref } from 'vue'
import { useRoute } from 'vue-router'
import { isClient } from '@vueuse/core'
import type { Page, Site } from '../types'
import { Oneline } from '../helpers/oneline'
import { useAddonVercountConfig } from './options'

interface VercountState {
  page: Ref<Page>
  site: Ref<Site>
}

let sharedState: VercountState | undefined
let driverScope: EffectScope | undefined
let pageOnelineInstance: Oneline | undefined
let siteOnelineInstance: Oneline | undefined

function createState(placeholder: number | string | undefined): VercountState {
  return {
    page: ref<Page>({ pv: placeholder, uv: placeholder, online: placeholder }),
    site: ref<Site>({ pv: placeholder, uv: placeholder, online: placeholder }),
  }
}

export function useAddonVercount() {
  const vercountOptions = useAddonVercountConfig()
  const { placeholder, api, baseUrl } = vercountOptions.value

  if (!isClient) {
    const { page, site } = createState(placeholder)
    return { page, site }
  }

  // 所有调用方共享同一份状态和同一个计数副作用
  const state = sharedState ??= createState(placeholder)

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
    // 只启动一次，之后的调用方共享同一个计数副作用
    if (driverScope)
      return

    setupSiteOnelineListener()

    const href = pageUrl()
    setupPageOnelineListener(href)
    fetchVisitorCount(href)

    // 独立 scope：不受首个调用方组件生命周期影响，路由变化只计数一次
    driverScope = effectScope(true)
    driverScope.run(() => {
      watch(() => pageUrl(), (next) => {
        fetchVisitorCount(next)
        setupPageOnelineListener(next)
      })
    })
  }

  onMounted(startDriver)

  return { page: state.page, site: state.site }
}
