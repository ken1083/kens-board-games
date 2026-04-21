import { cn } from '@utils/utils';
import { THEME } from '../theme';

export function GridBoard({ gameState, playerId, isMyTurn, inGameSelection, onCellClick, tempAssamDir }) {
    if (!gameState || !gameState.board) return null;

    // No longer needed — colorization is done via mix-blend-mode on the texture overlay

    // Render each rug cell independently.
    // The SVG is a "top half" tile: fringes at top, half-medallion at the bottom edge.
    // We rotate it so fringes always face outward:
    //   Top cell of vertical rug     → rotate(0deg)
    //   Bottom cell of vertical rug  → rotate(180deg)
    //   Left cell of horizontal rug  → rotate(-90deg)
    //   Right cell of horizontal rug → rotate(90deg)
    // Since each cell is positioned purely by its own (r,c), a partially-covered rug
    // simply loses one cell — the remaining cell never shifts position.
    const generateRugOverlays = () => {
        const cells = [];

        for (let r = 0; r < 7; r++) {
            for (let c = 0; c < 7; c++) {
                const cell = gameState.board[r][c];
                if (!cell?.id) continue;

                const theme = THEME.rugThemes[cell.color] || { base: cell.color, pattern: '#3b82f6' };

                // 1. Detect current board neighbors with the same ID
                const hasRight = c + 1 < 7 && gameState.board[r][c + 1]?.id === cell.id;
                const hasLeft = c > 0 && gameState.board[r][c - 1]?.id === cell.id;
                const hasDown = r + 1 < 7 && gameState.board[r + 1][c]?.id === cell.id;
                const hasUp = r > 0 && gameState.board[r - 1][c]?.id === cell.id;

                // 2. Identify role/position from metadata (cell.cells)
                const currentEntry = (cell.cells && Array.isArray(cell.cells))
                    ? cell.cells.find(p => p.r === r && p.c === c)
                    : null;
                const currentPos = currentEntry?.pos;

                // 3. Determine rotation
                let rotateDeg = 0;
                if (currentPos) {
                    if (currentPos === 'up') rotateDeg = 0;
                    else if (currentPos === 'down') rotateDeg = 180;
                    else if (currentPos === 'left') rotateDeg = -90;
                    else if (currentPos === 'right') rotateDeg = 90;
                } else {
                    // Fallback to legacy neighbor scanning
                    if (hasDown) rotateDeg = 0;
                    else if (hasUp) rotateDeg = 180;
                    else if (hasRight) rotateDeg = -90;
                    else if (hasLeft) rotateDeg = 90;
                }

                // 4. Determine if we should 'bleed' the edge to hide the seam with the partner cell.
                // We only bleed if the partner is still on the board (same rug ID).
                const hasPartner = (currentPos === 'up' && hasDown) ||
                    (currentPos === 'down' && hasUp) ||
                    (currentPos === 'left' && hasRight) ||
                    (currentPos === 'right' && hasLeft);
                const bleed = hasPartner ? '-1px' : '0';

                cells.push(
                    <div
                        key={`rug-${r}-${c}`}
                        className="absolute z-[15] pointer-events-none transition-all duration-300"
                        style={{
                            top: `${(r / 7) * 100}%`,
                            left: `${(c / 7) * 100}%`,
                            width: `${(1 / 7) * 100}%`,
                            height: `${(1 / 7) * 100}%`,
                        }}
                    >
                        <div
                            className="absolute overflow-hidden"
                            style={{
                                top: currentPos === 'down' ? bleed : '0',
                                bottom: currentPos === 'up' ? bleed : '0',
                                left: currentPos === 'right' ? bleed : '0',
                                right: currentPos === 'left' ? bleed : '0',
                                backgroundColor: THEME.rugAssets[cell.color] ? 'transparent' : theme.pattern,
                                boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.15)',
                            }}
                        >
                            {/* Half-rug texture, rotated to correct orientation */}
                            <div
                                className="absolute inset-0"
                                style={{
                                    backgroundImage: `url('${THEME.rugAssets[cell.color] || THEME.rugAssets.texture}')`,
                                    backgroundSize: '100% 100%',
                                    backgroundPosition: 'center',
                                    backgroundRepeat: 'no-repeat',
                                    mixBlendMode: THEME.rugAssets[cell.color] ? 'normal' : 'multiply',
                                    opacity: 1.0,
                                    transform: `rotate(${rotateDeg}deg)`,
                                    transformOrigin: 'center',
                                }}
                            />
                            {/* Specular highlight */}
                            <div
                                className="absolute inset-0 pointer-events-none"
                                style={{
                                    background: 'linear-gradient(135deg, rgba(255,255,255,0.22) 0%, transparent 45%, rgba(0,0,0,0.12) 100%)',
                                }}
                            />
                        </div>
                    </div>
                );
            }
        }
        return cells;
    };


    // 阿萨姆的旋转角度
    let assamRotation = 0;
    if (gameState.assam) {
        if (tempAssamDir !== undefined && tempAssamDir !== null) {
            assamRotation = tempAssamDir * 90;
        } else {
            assamRotation = gameState.assam.direction * 90;
        }
    }

    return (
        <div className="pt-8 pb-8 px-8 sm:px-12 w-full max-w-[550px] mx-auto select-none relative">
            {/* Assam Direction indicator - Positioned to the Left Side (Horizontal Layout) */}
            {gameState.assam && (
                <div className="absolute right-full mr-4 sm:mr-6 md:mr-3 top-8 z-50 flex flex-col items-center animate-in fade-in slide-in-from-right-4 duration-1000">
                    <div className="flex flex-row items-center gap-4 bg-white/65 backdrop-blur-md pl-3 pr-5 py-3 rounded-full border border-white/45 shadow-xl shadow-amber-900/5 group transition-all hover:bg-white/80">
                        {/* Compact compass circle (Left Side) */}
                        <div className="w-12 h-12 rounded-full bg-[#92400E] flex items-center justify-center shadow-lg border-2 border-[#D97706]/30 overflow-hidden relative flex-shrink-0 transition-transform duration-500 group-hover:rotate-[15deg]">
                            {/* Background scale marks */}
                            <div className="absolute inset-0 opacity-20">
                                {[0, 90, 180, 270].map(deg => (
                                    <div key={deg} className="absolute inset-0 flex items-start justify-center" style={{ transform: `rotate(${deg}deg)` }}>
                                        <div className="w-[1.5px] h-2 bg-white"></div>
                                    </div>
                                ))}
                            </div>
                            {/* Rotating needle */}
                            <div
                                className="transition-transform duration-700 ease-[cubic-bezier(0.34,1.56,0.64,1)] drop-shadow-md"
                                style={{ transform: `rotate(${assamRotation}deg)` }}
                            >
                                <svg viewBox="0 0 24 24" className="w-7 h-7 text-white" fill="currentColor">
                                    <path d="M12 4L17 19L12 16L7 19L12 4Z" />
                                </svg>
                            </div>
                        </div>

                        {/* Status Text (Right Side) */}
                        <div className="flex flex-col items-start min-w-[70px]">
                            <span className="text-[11px] font-black text-amber-900/50 uppercase tracking-[0.2em] leading-none mt-1.5 mb-1.5">
                                {tempAssamDir !== null ? "预计" : "当前"}面向
                            </span>
                            <div className={cn(
                                "px-2.5 py-0.5 rounded-md text-[16px] font-black transition-colors",
                                tempAssamDir !== null ? "text-amber-600 animate-pulse" : "text-amber-900"
                            )}>
                                {assamRotation === 0 && "上方"}
                                {assamRotation === 90 && "右方"}
                                {assamRotation === 180 && "下方"}
                                {assamRotation === 270 && "左方"}
                            </div>
                        </div>
                    </div>

                    {/* Subtle aesthetic element below compass */}
                    <div className="w-1.5 h-8 bg-gradient-to-b from-amber-900/10 to-transparent rounded-full opacity-30 mt-2"></div>
                </div>
            )}

            <div className="relative aspect-square w-full">

                {/* ------ 轨道拓扑 SVG 绘制层 ------ */}
                <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible" viewBox="0 0 700 700" style={{ zIndex: 0 }}>
                    <defs>
                        {/* 摩洛哥风格的拖鞋箭头 */}
                        <g id="slipperMarker" transform="scale(0.8) translate(-10, -10)">
                            {/* Shadow */}
                            <path d="M5,10 C5,0 15,0 15,10 C15,20 20,25 20,25 L0,25 C0,25 5,20 5,10 Z" fill="rgba(0,0,0,0.3)" transform="translate(2, 2)" />
                            {/* Shoe Body */}
                            <path d="M5,10 C5,0 15,0 15,10 C15,20 20,25 20,25 L0,25 C0,25 5,20 5,10 Z" fill="#D97706" />
                            {/* Inner Shoe */}
                            <path d="M7,12 C7,5 13,5 13,12 C13,16 11,20 10,23 C9,20 7,16 7,12 Z" fill="#78350F" />
                        </g>

                        <marker id="slipperHeadReflex" markerWidth="30" markerHeight="30" refX="28" refY="15" orient="auto-start-reverse">
                            <use href="#slipperMarker" transform="rotate(90, 15, 15) translate(5, 5)" />
                        </marker>
                    </defs>

                    {/* 轨道路线变得更顺滑 */}
                    <g fill="none" stroke="#D97706" strokeWidth="3" strokeDasharray="6,4" opacity="0.6" markerEnd="url(#slipperHeadReflex)" markerStart="url(#slipperHeadReflex)">

                        {/* === TOP U-turns === */}
                        <path d="M 50,0 C 50,-60  150,-60 150,0" />
                        <path d="M 250,0 C 250,-60 350,-60 350,0" />
                        <path d="M 450,0 C 450,-60 550,-60 550,0" />

                        {/* === LEFT U-turns === */}
                        <path d="M 0,50 C -60,50 -60,150 0,150" />
                        <path d="M 0,250 C -60,250 -60,350 0,350" />
                        <path d="M 0,450 C -60,450 -60,550 0,550" />

                        {/* === RIGHT U-turns === */}
                        <path d="M 700,150 C 760,150 760,250 700,250" />
                        <path d="M 700,350 C 760,350 760,450 700,450" />
                        <path d="M 700,550 C 760,550 760,650 700,650" />

                        {/* === BOTTOM U-turns === */}
                        <path d="M 150,700 C 150,760 250,760 250,700" />
                        <path d="M 350,700 C 350,760 450,760 450,700" />
                        <path d="M 550,700 C 550,760 650,760 650,700" />

                        {/* === CORNER CROSSOVERS === */}
                        <path d="M 650,0 C 650,-60 760,-60 700,50" />
                        <path d="M 50,700 C 50,760 -60,760 0,650" />

                    </g>
                </svg>

                {/* ------ 真实的 7x7 热区及棋盘面 ------ */}
                <div className={cn("relative w-full h-full grid grid-cols-7 grid-rows-7 rounded-lg", THEME.boardBorder, THEME.boardSpace)} style={{ zIndex: 1 }}>
                    {/* 木质基底纹理 */}
                    <div className="absolute inset-0 opacity-[0.15] mix-blend-multiply bg-[url('data:image/svg+xml,%3Csvg viewBox=%220 0 200 200%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter id=%22f%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.02 0.15%22 numOctaves=%222%22/%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23f)%22/%3E%3C/svg%3E')]"></div>

                    <div className="absolute inset-0 grid grid-cols-7 grid-rows-7 gap-0 p-[2px] z-10">
                        {gameState.board.map((row, r) =>
                            row.map((cell, c) => {
                                // 基础石板格子
                                return (
                                    <div
                                        key={`${r}-${c}`}
                                        className={cn(
                                            "flex items-center justify-center transition-all m-[1px] rounded-[3px]",
                                            THEME.cell,
                                            isMyTurn ? THEME.activeCell : ""
                                        )}
                                        onClick={() => onCellClick(r, c)}
                                    ></div>
                                );
                            })
                        )}
                    </div>

                    {/* 地毯图层 z-10 */}
                    {generateRugOverlays()}

                    {/* 临时选择层 悬浮于地毯之上 z-20 */}
                    <div className="absolute inset-0 grid grid-cols-7 grid-rows-7 gap-0 p-[2px] z-20 pointer-events-none">
                        {gameState.board.map((row, r) =>
                            row.map((cell, c) => {
                                const isSelected = inGameSelection && Array.isArray(inGameSelection) && inGameSelection.some(sel => sel.r === r && sel.c === c);
                                return (
                                    <div key={`sel-${r}-${c}`} className="m-[1px] rounded-[3px] flex items-center justify-center">
                                        {isSelected && (
                                            <div className="w-full h-full bg-[#FDE68A]/70 shadow-[inset_0_0_20px_rgba(245,158,11,0.9)] border-[3px] border-amber-500 scale-[1.05] rounded-[3px] backdrop-blur-[1px]"></div>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>

                    {/* 阿萨姆 */}
                    {gameState.assam && (
                        <div
                            className="absolute pointer-events-none transition-all duration-500 ease-in-out flex items-center justify-center"
                            style={{
                                top: `${(gameState.assam.r / 7) * 100}%`,
                                left: `${(gameState.assam.c / 7) * 100}%`,
                                width: `${(1 / 7) * 100}%`,
                                height: `${(1 / 7) * 100}%`,
                                zIndex: 30
                            }}
                        >
                            {/* Drop shadow container that doesn't rotate with the wood */}
                            <div className="absolute w-[80%] h-[80%] bg-black/40 rounded-full blur-[4px] translate-y-[6px] translate-x-[4px]"></div>

                            {/* 2.5D Wooden Assam Model */}
                            <div
                                className="w-[85%] h-[85%] rounded-full flex flex-col items-center justify-center transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] relative shadow-[inset_-2px_-4px_10px_rgba(0,0,0,0.5),inset_2px_4px_10px_rgba(255,255,255,0.4)]"
                                style={{
                                    transform: `rotate(${assamRotation}deg)`,
                                    background: 'radial-gradient(circle at 30% 30%, #D97706, #92400E)'
                                }}
                            >
                                {/* Wooden grain texture */}
                                <div className="absolute inset-0 rounded-full opacity-30 mix-blend-overlay bg-[url('data:image/svg+xml,%3Csvg viewBox=%220 0 200 200%22 xmlns=%22http://www.w3.org/2000/svg%22%3E%3Cfilter id=%22w%22%3E%3CfeTurbulence type=%22fractalNoise%22 baseFrequency=%220.1%22 numOctaves=%222%22/%3E%3C/filter%3E%3Crect width=%22100%25%22 height=%22100%25%22 filter=%22url(%23w)%22/%3E%3C/svg%3E')]"></div>

                                {/* Turban / Hat */}
                                <div className="w-[50%] h-[50%] rounded-full bg-red-600 shadow-[inset_-1px_-2px_4px_rgba(0,0,0,0.5),0_2px_4px_rgba(0,0,0,0.4)] absolute top-[10%] border border-red-800 flex items-center justify-center">
                                    <div className="w-[15px] h-[15px] bg-amber-300 rounded-full shadow-[inset_-1px_-1px_2px_rgba(0,0,0,0.5)]"></div>
                                </div>

                                {/* Face Area (Wooden indent) */}
                                <div className="w-[60%] h-[20%] rounded-full bg-[#78350F] shadow-[inset_0_2px_4px_rgba(0,0,0,0.8)] absolute bottom-[15%]"></div>

                                {/* Pointy Nose indicating direction more clearly */}
                                <div className="absolute top-[3%] w-[10%] h-[15%] bg-[#D97706] rounded-t-full shadow-[0_2px_2px_rgba(0,0,0,0.4)] border border-[#B45309]"></div>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
