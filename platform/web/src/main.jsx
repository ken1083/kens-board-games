/**
 * main.jsx - React应用的顶层入口文件
 * 
 * 职责：
 * 1. 导入React和ReactDOM相关模块
 * 2. 导入全局样式（Tailwind CSS）
 * 3. 初始化根React应用并挂载到DOM中
 * 
 * 流程：
 * - 获取id为'root'的DOM元素（来自index.html）
 * - 创建React根对象
 * - 在StrictMode包装下渲染App组件（开发环境可检测不安全操作）
 */

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import './index.css'  // 全局样式：Tailwind CSS + 自定义class
import './typography.css'
import App from './App.jsx'  // 核心应用路由器组件
import { setPlayerId } from './hooks/useIdentity.js'
import { getPreviewLocale, readBrowserLocale } from './core/contexts/locale.js'
import { translate } from './i18n/runtime.js'
import { holdsLoading } from './components/loadingHold.js'
// 创建React根对象并渲染
// The static boot screen cannot know the language, so its text is added here, timed from page start.
function addBootText() {
  const boot = document.querySelector('#root > .boot')
  if (!boot) return
  const preview = import.meta.env.DEV ? getPreviewLocale(window.location.search) : undefined
  const locale = readBrowserLocale(preview)
  const text = document.createElement('p')
  text.className = 'boot-text'
  text.lang = locale
  text.setAttribute('aria-hidden', 'true') // the progressbar's label carries it
  text.textContent = translate('common:gameFeedback.loadingPage', locale)
  text.style.animationDelay = `${Math.max(0, 3000 - performance.now())}ms`
  boot.setAttribute('aria-label', text.textContent)
  boot.append(text)
}

async function bootstrap() {
  addBootText()
  if (holdsLoading('boot')) return // keep the index.html boot screen up
  const response = await fetch('/api/session')
  if (!response.ok) throw new Error(`Session bootstrap failed: ${response.status}`)
  const { playerId } = await response.json()
  setPlayerId(playerId)
  createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      {/* App是全局路由器，负责管理所有页面状态切换 */}
      <App />
    </BrowserRouter>
  </StrictMode>,
)
}

bootstrap().catch((error) => {
  console.error(error)
  const preview = import.meta.env.DEV ? getPreviewLocale(window.location.search) : undefined
  const locale = readBrowserLocale(preview)
  document.documentElement.lang = locale
  const alert = document.createElement('div')
  alert.setAttribute('role', 'alert')
  alert.textContent = translate('common:gameFeedback.bootstrapFailed', locale)
  document.getElementById('root').replaceChildren(alert)
})
