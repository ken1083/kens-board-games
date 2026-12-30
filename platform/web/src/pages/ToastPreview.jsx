import { useState } from 'react';
import { Link } from 'react-router';
import { useDialog } from '../core/contexts/DialogContext';
import { GameErrorBanner } from '../components/game/GameErrorBanner';
import PersistentNotice from '../components/PersistentNotice';
import { OfflinePlayersNotice } from '../components/game/OfflinePlayersBanner';

const buttonClass = 'flex min-h-11 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-left text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500';

export default function ToastPreview() {
    const { showToast } = useDialog();
    const [gameError, setGameError] = useState(null);
    const [showConnections, setShowConnections] = useState(false);
    const [connectionRevision, setConnectionRevision] = useState(0);

    return <main className="min-h-screen bg-slate-100 p-4 text-slate-950 sm:p-8">
        <div className="mx-auto max-w-3xl">
            <Link to="/dev" className="inline-flex min-h-11 items-center text-sm underline">← 返回场景工作台</Link>
            <h1 className="mt-3 text-2xl font-bold">共享 Toast 预览</h1>
            <p className="my-3 max-w-2xl text-sm leading-6 text-slate-700">
                最多同时显示三条，每条从最近一次出现起显示 5 秒。相同文案会续时；相同文案不叠成多条，不同文案则各自显示。
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
                <button className={buttonClass} onClick={() => showToast('房间已创建', 'success')}>创建房间成功</button>
                <button className={buttonClass} onClick={() => showToast('复制失败，请重试。', 'error')}>复制错误</button>
                <button className={buttonClass} onClick={() => {
                    setGameError(previous => ({
                        message: '游戏操作被拒绝，请检查当前状态。',
                        revision: (previous?.revision ?? 0) + 1,
                    }));
                }}>GameErrorBanner 浮动错误</button>
                <button className={buttonClass} onClick={() => showToast('操作已完成。', 'info')}>普通信息</button>
                <button className={buttonClass} onClick={() => showToast('请检查连接后重试。', 'warning')}>警告</button>
                <button className={buttonClass} onClick={() => {
                    showToast('提示 A');
                    showToast('提示 B');
                    showToast('提示 C', 'success');
                }}>连续显示三条普通提示</button>
                <button className={buttonClass} onClick={() => {
                    showToast('提示 A');
                    showToast('提示 B');
                    showToast('提示 C');
                    showToast('提示 D', 'success');
                }}>四条普通提示只留最新三条</button>
                <button className={buttonClass} onClick={() => {
                    showToast('错误提示 A', 'error');
                    showToast('普通提示 B');
                    showToast('普通提示 C');
                    showToast('错误提示 D', 'error');
                }}>不同类型也替换最旧提示</button>
                <button className={buttonClass} onClick={() => {
                    showToast('错误提示 A', 'error');
                    showToast('错误提示 B', 'error');
                    showToast('错误提示 C', 'error');
                    showToast('普通提示 D', 'info');
                }}>普通提示替换最旧错误</button>
                <button className={buttonClass} onClick={() => showToast('错误提示 E', 'error')}>新错误同样替换最旧提示</button>
                <button className={buttonClass} onClick={() => showToast('房间已创建', 'success')}>重复相同文案并续时</button>
                <button className={buttonClass} onClick={() => showToast('操作被拒绝：当前不是你的回合。', 'error')}>重复点击非法操作（合并并续时）</button>
                <button className={buttonClass} onClick={() => {
                    showToast('操作被拒绝：当前不是你的回合。', 'error');
                    showToast('无法出价：筹码总额不足。', 'error');
                }}>两种不同原因的错误分别显示</button>
                <button className={buttonClass} onClick={() => {
                    showToast('5 秒时到期');
                    window.setTimeout(() => showToast('7 秒时到期'), 2000);
                }}>检查两条通知各自倒计时</button>
                <button className={buttonClass} onClick={() => {
                    showToast('A'.repeat(120), 'error');
                    showToast('触控关闭按钮应为 44px。', 'info');
                    showToast('第三条提示也要完整显示。', 'warning');
                }}>320px 长文与三条提示</button>
                <button className={buttonClass} onClick={() => {
                    setShowConnections(true);
                    setConnectionRevision(previous => previous + 1);
                    showToast('操作被拒绝：当前不是你的回合，请等待其他玩家完成操作后再试。', 'error');
                    showToast('房间号已复制。', 'success');
                    showToast('这是第三条通知，矮窗口里可以滚动找到它的关闭按钮。', 'info');
                }}>连接提示与三条通知（重播）</button>
                <button className={buttonClass} onClick={() => setShowConnections(false)}>清除连接提示</button>
            </div>
            {showConnections && <>
                <PersistentNotice>
                    <div role="alert" className="rounded-xl bg-red-600 px-4 py-3 text-center font-semibold text-white shadow-lg [overflow-wrap:anywhere]">服务器当前连接人数已满，请稍后重试。</div>
                </PersistentNotice>
                <OfflinePlayersNotice key={connectionRevision} names={['Alexandra_Long_Player_Name', '陈小明与他的超长名字']} />
            </>}
            <GameErrorBanner errorEvent={gameError} />
            <p className="mt-6 text-xs leading-5 text-slate-600">
                表单校验仍留在表单内；游戏面板内的错误和棋盘上的定位交互提示继续由对应组件管理。
                「连接提示与三条通知」使用正式的顶部容器；连接提示持续显示，toast 仍在 5 秒后到期。可在 320×280 检查提示区域的滚动。
                掉线提醒不闪烁，可单独关闭；正式对局中关闭只影响提醒显示，成员面板仍标记离线。离线名单变化时重新提示。
            </p>
        </div>
    </main>;
}
