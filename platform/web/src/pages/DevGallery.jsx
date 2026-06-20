// DEV-only asset gallery host. Globs games/<id>/frontend/AssetGallery.jsx and
// renders the one matching :gameId inside a fixed phone-width frame, so game
// asset primitives can be polished mobile-first in isolation (no game state,
// no layout). Route: /dev-gallery/:gameId. Tree-shaken from production builds.
import { Suspense, lazy } from 'react';
import { useParams, Link } from 'react-router-dom';

const FRAME_W = 390; // iPhone 12–15 logical width — our mobile-first target.

// Build a stable { gameId: LazyComponent } map ONCE at module load. lazy() must
// run here, not in render (react-hooks/static-components), so lookups are cheap.
const GALLERY_BY_GAME = Object.fromEntries(
    Object.entries(import.meta.glob('../../../../games/*/frontend/AssetGallery.jsx'))
        .map(([path, importer]) => {
            const m = path.match(/games\/([^/]+)\//);
            return [m ? m[1] : path, lazy(importer)];
        })
);

export default function DevGallery() {
    const { gameId } = useParams();
    const Gallery = GALLERY_BY_GAME[gameId] ?? null;

    return (
        <div className="min-h-[100dvh] bg-neutral-100 flex flex-col items-center py-8 px-4">
            <div className="w-full max-w-[420px] flex items-center justify-between mb-4 px-1">
                <Link to="/" className="text-xs text-neutral-400 hover:text-neutral-600">← 返回</Link>
                <span className="text-xs text-neutral-400">资产画廊 · {gameId} · {FRAME_W}px</span>
            </div>

            {/* Phone frame — fixed width so we design against a real mobile viewport.
                The gallery fills it edge-to-edge and paints its own background/theme. */}
            <div style={{ width: FRAME_W }}
                 className="bg-white rounded-[28px] border border-neutral-200 shadow-sm overflow-hidden">
                {Gallery ? (
                    <Suspense fallback={<div className="p-6 text-sm text-neutral-400">加载…</div>}>
                        <Gallery />
                    </Suspense>
                ) : (
                    <div className="p-6 text-sm text-neutral-500">
                        没有找到 <code className="text-neutral-700">games/{gameId}/frontend/AssetGallery.jsx</code>
                    </div>
                )}
            </div>
        </div>
    );
}
