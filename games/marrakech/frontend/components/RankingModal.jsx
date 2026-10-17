import { THEME } from '../theme';
import { RankingDialog } from '../../../../platform/web/src/components/game/RankingDialog.jsx';

export function RankingModal({ finalScores = [], onClose }) {
    return (
        <RankingDialog titleId="marrakech-ranking-title" descriptionId="marrakech-ranking-description"
            returnFocusSelector="#marrakech-ranking-trigger" onClose={onClose}
            className="fixed inset-0 m-0 h-[100dvh] max-h-none w-screen max-w-none border-0 bg-[#332013]/65 p-2 open:grid open:place-items-center backdrop:bg-transparent sm:p-4">
            <section
                className="relative flex max-h-[88dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border-2 border-[#a84a32] bg-[#fff8e7] text-[#4b2a16] shadow-[0_24px_70px_rgba(65,35,18,0.45)] ring-1 ring-[#efbd83]"
            >
                <div className="pointer-events-none absolute inset-0 opacity-[0.045] mix-blend-multiply bg-[url('data:image/svg+xml,%3Csvg_viewBox=%220_0_200_200%22_xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter_id=%22n%22%3E%3CfeTurbulence_type=%22fractalNoise%22_baseFrequency=%220.3%22_numOctaves=%222%22/%3E%3C/filter%3E%3Crect_width=%22100%25%22_height=%22100%25%22_filter=%22url(%23n)%22/%3E%3C/svg%3E')]" aria-hidden="true" />
                <header className="relative shrink-0 border-b border-[#a84a32]/20 px-14 pb-4 pt-5 text-center sm:px-20 sm:pb-5 sm:pt-6">
                    <p className="text-[11px] font-black uppercase tracking-[0.2em] text-[#9a4b2f]">游戏结束 · GAME OVER</p>
                    <h2 id="marrakech-ranking-title" className="mt-1 text-3xl font-black tracking-tight text-[#542b14] sm:text-4xl">终局排名</h2>
                    <p id="marrakech-ranking-description" className="mt-1 text-xs font-bold text-[#855233] sm:text-sm">最终分数 = 迪拉姆 + 地毯格</p>
                    <button
                        type="button"
                        autoFocus
                        onClick={onClose}
                        aria-label="关闭排名"
                        className="absolute right-3 top-3 grid min-h-11 min-w-11 place-items-center rounded-full border-2 border-[#b8613d] bg-[#fffaf0] text-[#6b321b] transition-colors hover:bg-[#f8e5c8] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#a84a32]/35 sm:right-5 sm:top-5"
                    >
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                            <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                        </svg>
                    </button>
                </header>

                <div className="relative min-h-0 overflow-y-auto overscroll-contain px-2 pb-4 pt-2 sm:px-5 sm:pb-6">
                    {finalScores.length ? (
                        <table className="w-full table-fixed border-collapse text-left text-xs tabular-nums sm:text-sm">
                            <caption className="sr-only">Marrakech 最终排名</caption>
                            <colgroup>
                                <col className="w-[12%]" />
                                <col className="w-[34%]" />
                                <col className="w-[18%]" />
                                <col className="w-[18%]" />
                                <col className="w-[18%]" />
                            </colgroup>
                            <thead className="text-[#754226]">
                                <tr>
                                    <th scope="col" className="px-1 py-3 text-center font-black sm:px-3">排名</th>
                                    <th scope="col" className="px-1 py-3 font-black sm:px-3">玩家</th>
                                    <th scope="col" className="px-1 py-3 text-center font-black sm:px-3">总分</th>
                                    <th scope="col" className="px-1 py-3 text-center font-black sm:px-3">迪拉姆</th>
                                    <th scope="col" className="px-1 py-3 text-center font-black sm:px-3">地毯格</th>
                                </tr>
                            </thead>
                            <tbody>
                                {finalScores.map(row => (
                                    <tr
                                        key={row.playerId}
                                        data-winner={String(Boolean(row.isWinner))}
                                        data-bankrupt={String(Boolean(row.isBankrupt))}
                                        className={row.isWinner
                                            ? 'border-y border-[#d49a2f] bg-[#f7dfaa]/70 font-black'
                                            : row.isBankrupt
                                                ? 'border-t border-[#9f765b]/15 bg-stone-200/45 text-stone-500'
                                                : 'border-t border-[#9f765b]/20'}
                                    >
                                        <td className="px-1 py-3 text-center text-base font-black sm:px-3 sm:text-lg">{row.rank ?? '—'}</td>
                                        <th scope="row" className="min-w-0 px-1 py-3 sm:px-3">
                                            <span className="flex min-w-0 items-center gap-2">
                                                <span className="flex h-7 w-14 shrink-0 overflow-hidden rounded-sm shadow-sm" aria-hidden="true">
                                                    {THEME.rugAssets[row.color] ? (
                                                        <>
                                                            <span className="h-full w-1/2" style={{ backgroundImage: `url('${THEME.rugAssets[row.color]}')`, backgroundSize: '100% 100%', transform: 'rotate(-90deg)' }} />
                                                            <span className="-ml-px h-full w-1/2" style={{ backgroundImage: `url('${THEME.rugAssets[row.color]}')`, backgroundSize: '100% 100%', transform: 'rotate(90deg)' }} />
                                                        </>
                                                    ) : <span className="h-full w-full" style={{ backgroundColor: row.color }} />}
                                                </span>
                                                <span className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap" tabIndex={0} title={row.name}>{row.name}</span>
                                                {row.isWinner && <span className="hidden shrink-0 rounded-md bg-[#c58a22] px-2 py-1 text-[10px] text-white sm:inline">胜者</span>}
                                                {row.isBankrupt && <span className="hidden shrink-0 rounded-md bg-stone-500 px-2 py-1 text-[10px] text-white sm:inline">破产</span>}
                                            </span>
                                        </th>
                                        <td className="px-1 py-3 text-center text-base font-black sm:px-3 sm:text-lg">{row.isBankrupt ? '-' : row.points}</td>
                                        <td className="px-1 py-3 text-center sm:px-3">{row.dirhams}</td>
                                        <td className="px-1 py-3 text-center sm:px-3">{row.rugCells}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    ) : (
                        <p className="px-4 py-10 text-center text-sm font-bold text-[#855233]" role="status">排名数据暂不可用</p>
                    )}
                </div>
            </section>
        </RankingDialog>
    );
}
