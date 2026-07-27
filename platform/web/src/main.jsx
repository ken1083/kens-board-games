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
import App from './App.jsx'  // 核心应用路由器组件
import { setPlayerId } from './hooks/useIdentity.js'
import { socket } from './core/services/socket.js'

// 创建React根对象并渲染
async function bootstrap() {
  const response = await fetch('/api/session')
  if (!response.ok) throw new Error(`Session bootstrap failed: ${response.status}`)
  const { playerId } = await response.json()
  setPlayerId(playerId)
  socket.connect()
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
  document.getElementById('root').textContent = 'Unable to start the game. Please refresh.'
})
