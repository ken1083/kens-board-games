// No Thanks! — dev-only asset gallery. Previews the ported demo visuals in
// isolation at phone width. Viewed at /dev-gallery/no-thanks.
import { NumberCard, CardBack, ChipIcon, RunGroup, computeRuns, THEME } from './assets.jsx';

function Section({ title, hint, children }) {
    return (
        <section style={{ marginBottom: 38 }}>
            <h2 style={{ fontFamily: THEME.fontDisplay, fontWeight: 400, fontSize: 24, color: '#eef4f2', marginBottom: 4 }}>
                {title}
            </h2>
            {hint && <p style={{ fontSize: 12.5, color: '#7e918e', lineHeight: 1.55, marginBottom: 16, maxWidth: 320 }}>{hint}</p>}
            <div style={{ border: `1px solid ${THEME.line}`, borderRadius: 16, padding: 16, background: 'rgba(255,255,255,.015)' }}>
                {children}
            </div>
        </section>
    );
}

function Label({ children }) {
    return <span style={{ fontSize: 10, letterSpacing: '.2em', textTransform: 'uppercase', color: '#6f827f' }}>{children}</span>;
}

function Specimen({ children, caption }) {
    return (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            {children}
            <Label>{caption}</Label>
        </div>
    );
}

// Pot mock — overlapping chips + ×N, as it reads in the play area.
function Pot({ n }) {
    const show = Math.min(n, 4);
    return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <div style={{ display: 'flex' }}>
                {Array.from({ length: show }, (_, i) => (
                    <div key={i} style={{ marginLeft: i === 0 ? 0 : -15, filter: 'drop-shadow(0 3px 6px rgba(0,0,0,.6))' }}>
                        <ChipIcon size={26} />
                    </div>
                ))}
            </div>
            <span style={{ color: THEME.gold, fontWeight: 600, fontSize: 13 }}>×{n}</span>
        </div>
    );
}

export default function NoThanksAssetGallery() {
    return (
        <div style={{
            background: `radial-gradient(140% 80% at 50% -5%, ${THEME.surface} 0%, ${THEME.bg1} 40%, ${THEME.bg0} 100%)`,
            color: THEME.ink, fontFamily: THEME.fontUi, padding: '22px 18px 40px', minHeight: '100%',
        }}>
            <Section title="Cards · value-graded" hint="数字越大 → 越深越饱和，一眼读出风险。Fraunces 数字，角标 + 中央大字 + 金色短横。">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-end', justifyContent: 'center' }}>
                    {[3, 9, 15, 21, 27, 35].map(v => (
                        <Specimen key={v} caption={v}><NumberCard value={v} width={58} /></Specimen>
                    ))}
                </div>
            </Section>

            <Section title="Card back / deck" hint="petrol 径向渐变 + 金色徽章。代表牌库与盖着的牌。">
                <div style={{ display: 'flex', gap: 18, alignItems: 'flex-end', justifyContent: 'center' }}>
                    <Specimen caption="deck"><CardBack width={72} /></Specimen>
                    <Specimen caption="hand"><CardBack width={40} /></Specimen>
                </div>
            </Section>

            <Section title="Chip · brass" hint="扁平黄铜筹码。数量以旁边的 ×N 文本表示（隐藏时显示 ?）。">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 22, alignItems: 'flex-end', justifyContent: 'center' }}>
                    <Specimen caption="18"><ChipIcon size={18} /></Specimen>
                    <Specimen caption="24"><ChipIcon size={24} /></Specimen>
                    <Specimen caption="30"><ChipIcon size={30} /></Specimen>
                    <Specimen caption="pot ×3"><Pot n={3} /></Specimen>
                </div>
            </Section>

            <Section title="连续牌组" hint="连续牌叠放，高牌在上、露出每张的角标；最低分计入得分（见座位总分）。">
                <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <Label>孤张 [20]</Label><RunGroup run={[20]} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <Label>对子 [5,6]</Label><RunGroup run={[5, 6]} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <Label>三连 [7,8,9]</Label><RunGroup run={[7, 8, 9]} />
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <Label>长连 [25,26,27,28,29]</Label><RunGroup run={[25, 26, 27, 28, 29]} />
                    </div>
                </div>
            </Section>

            <Section title="完整手牌（多牌组换行）" hint="一手牌按连续段分组、自动换行。">
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-start' }}>
                    {computeRuns([3, 7, 8, 9, 20, 25, 26]).map((run, ri) => (
                        <RunGroup key={ri} run={run} />
                    ))}
                </div>
            </Section>
        </div>
    );
}
