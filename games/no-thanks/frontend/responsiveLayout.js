import { computeRuns } from './assets.jsx';

const lerp = (minimum, maximum, scale) => minimum + (maximum - minimum) * scale;

function getStackTokens(width, spacingScale) {
    const large = width > 1000;
    const medium = width >= 600;
    const tokens = {
        size: large ? 'large' : medium ? 'medium' : 'small',
        maxWidth: large ? 1100 : 900, outerPadding: large ? 32 : medium ? 24 : 12,
        handWidth: large ? 56 : medium ? 48 : 40, cardCap: large ? 128 : medium ? 104 : 88,
        headerWidth: large ? 220 : medium ? 180 : 140, headerHeight: large ? 76 : 64,
        nameSize: large ? 18 : medium ? 16 : 14, nameLine: large ? 24 : 20,
        numberSize: large ? 14 : 12, numberLine: large ? 24 : 20,
        avatarSize: large ? 36 : medium ? 32 : Math.max(24, Math.min(28, width * .07)),
        avatarFont: large ? 16 : medium ? 14 : 12, identityHeight: large ? 48 : 40,
        buttonHeight: large ? 52 : 48, buttonFont: large ? 16 : medium ? 14 : 12,
        hintSize: large ? 14 : 12, hintLine: large ? 20 : 18,
        publicGap: large ? 40 : medium ? 32 : 24,
        chipSize: Math.max(14, Math.min(18, width * .04)),
        narrow: width < 390,
        seatPaddingY: lerp(8, large ? 16 : medium ? 12 : 10, spacingScale),
        seatPaddingX: lerp(8, large ? 16 : medium ? 12 : 8, spacingScale),
        seatGap: lerp(6, 8, spacingScale),
        layoutTop: lerp(8, large ? 24 : medium ? 16 : 12, spacingScale),
        layoutGap: lerp(8, large ? 20 : medium ? 16 : 12, spacingScale),
        stageTop: lerp(2, 4, spacingScale), stageBottom: lerp(4, 8, spacingScale),
        stageGap: lerp(8, 12, spacingScale), controlsPadding: lerp(8, 10, spacingScale),
    };
    return tokens;
}

// Reserve one em per code point rather than undercount wide Latin letters.
function textLines(text, fontSize, width) {
    const textWidth = Array.from(text || '').length * fontSize;
    return Math.max(1, Math.ceil(textWidth / Math.max(1, width)));
}

function turnHeight(options, width, fontSize, lineHeight) {
    const text = (options.turnName || '') + ' 的回合' + (options.forceTake ? ' · 没有筹码，只能拿牌' : '');
    return textLines(text, fontSize, width) * lineHeight;
}

// Simulate candidate stack geometry with the same tokens that Board exposes to CSS.
export function getStackHeightBudget(width, height, players, options = {}) {
    const tokens = getStackTokens(width, options.spacingScale ?? 1);
    const contentWidth = Math.max(1, Math.min(width, tokens.maxWidth) - 2 * tokens.outerPadding);
    const seatInnerWidth = Math.max(1, contentWidth - 2 * tokens.seatPaddingX - 2);
    const headerWraps = tokens.narrow || seatInnerWidth < tokens.headerWidth + 8 + 200;
    const handWidth = Math.max(1, headerWraps ? seatInnerWidth : seatInnerWidth - tokens.headerWidth - 8);
    const cardHeight = tokens.handWidth * 1.4;
    const seatHeights = players.map(player => {
        const runs = computeRuns(player.cards);
        let lines = runs.length ? 1 : 0;
        let usedWidth = 0;
        for (const run of runs) {
            const runWidth = tokens.handWidth * (1 + (run.length - 1) * .375);
            if (usedWidth && usedWidth + 10 + runWidth > handWidth) {
                lines += 1;
                usedWidth = 0;
            }
            usedWidth += (usedWidth ? 10 : 0) + runWidth;
        }
        const handHeight = Math.max(56, Math.min(220, lines * cardHeight + Math.max(0, lines - 1) * 10));
        const headerHeight = tokens.narrow ? tokens.identityHeight : tokens.headerHeight;
        return (headerWraps ? headerHeight + 8 + handHeight : Math.max(headerHeight, handHeight)) + 2 * tokens.seatPaddingY + 2;
    });
    const playersHeight = seatHeights.reduce((sum, value) => sum + value, 0) + Math.max(0, players.length - 1) * tokens.seatGap;
    const winnerHeight = options.gameOver ? textLines(options.winnerText || '🏆 本局获胜', 20, contentWidth) * 26 + tokens.stageGap : 0;
    const publicExtraHeight = tokens.stageTop + tokens.stageBottom + 8 + 26 + winnerHeight;
    const footerHeight = options.gameOver ? 86 + (options.spectator ? tokens.buttonHeight : 0)
        : 2 * tokens.controlsPadding + tokens.buttonHeight + 6
            + turnHeight(options, contentWidth, tokens.hintSize, tokens.hintLine);
    const playersAndDockHeight = Math.ceil(playersHeight + footerHeight + tokens.layoutTop + 3 * tokens.layoutGap + 24);
    const minimumStackHeight = playersAndDockHeight + Math.ceil(88 * 1.4 + publicExtraHeight);
    return { tokens, playersAndDockHeight, publicExtraHeight, minimumStackHeight, remainingHeight: height - playersAndDockHeight };
}

function stackCss(tokens, cardWidth) {
    return {
        '--nt-public-card-width': cardWidth + 'px',
        '--nt-stack-max-width': tokens.maxWidth + 'px', '--nt-outer-pad': tokens.outerPadding + 'px',
        '--nt-layout-top': tokens.layoutTop + 'px', '--nt-layout-gap': tokens.layoutGap + 'px',
        '--nt-seat-pad-y': tokens.seatPaddingY + 'px', '--nt-seat-pad-x': tokens.seatPaddingX + 'px',
        '--nt-seat-gap': tokens.seatGap + 'px', '--nt-stage-top': tokens.stageTop + 'px',
        '--nt-stage-bottom': tokens.stageBottom + 'px', '--nt-stage-gap': tokens.stageGap + 'px',
        '--nt-controls-pad': tokens.controlsPadding + 'px', '--nt-name-size': tokens.nameSize + 'px',
        '--nt-name-line': tokens.nameLine + 'px', '--nt-number-size': tokens.numberSize + 'px',
        '--nt-number-line': tokens.numberLine + 'px', '--nt-avatar-size': tokens.avatarSize + 'px',
        '--nt-avatar-font': tokens.avatarFont + 'px', '--nt-identity-height': tokens.identityHeight + 'px',
        '--nt-header-width': tokens.headerWidth + 'px', '--nt-button-height': tokens.buttonHeight + 'px',
        '--nt-button-font': tokens.buttonFont + 'px', '--nt-hint-size': tokens.hintSize + 'px',
        '--nt-hint-line': tokens.hintLine + 'px', '--nt-public-gap': tokens.publicGap + 'px',
        '--nt-chip-size': tokens.chipSize + 'px',
    };
}

export function getResponsiveLayout(width, height, _viewportWidth, options = {}) {
    const players = options.players || [];
    const normal = getStackHeightBudget(width, height, players, options);
    const compact = getStackHeightBudget(width, height, players, { ...options, spacingScale: 0 });
    const normalFits = normal.playersAndDockHeight <= height;
    const playersAndDockFits = compact.playersAndDockHeight <= height;
    let spacingScale = normalFits ? 1 : 0;
    // Public cards may scroll away; only players and controls determine stack capacity.
    if (!normalFits && playersAndDockFits) {
        let low = 0, high = 1;
        for (let step = 0; step < 8; step += 1) {
            const candidate = (low + high) / 2;
            if (getStackHeightBudget(width, height, players, { ...options, spacingScale: candidate }).playersAndDockHeight <= height) low = candidate;
            else high = candidate;
        }
        spacingScale = low;
    }
    const stack = getStackHeightBudget(width, height, players, { ...options, spacingScale });
    const stackCardWidth = normalFits ? Math.max(88, Math.min(stack.tokens.cardCap, Math.floor((height - stack.playersAndDockHeight - stack.publicExtraHeight) / 1.4))) : 88;
    const density = height < 500 ? 'compact' : width >= 1200 && height >= 800 ? 'large' : 'normal';
    const splitCardWidth = density === 'compact' ? (height < 300 ? 80 : 88) : density === 'large' ? 128 : 104;
    const splitMinWidth = density === 'compact' ? 520 : 572;
    const splitHasEnoughWidth = width >= splitMinWidth && width / height >= 1.2;
    const publicColumnWidth = density === 'compact' ? 200 : 240;
    const splitButtonHeight = density === 'compact' ? 44 : density === 'large' ? 52 : 48;
    const splitWinnerHeight = options.gameOver ? textLines(options.winnerText || '🏆 本局获胜', 20, publicColumnWidth) * 26 + (density === 'compact' ? 6 : 12) : 0;
    const splitFooterHeight = options.gameOver ? 60 + (options.spectator ? splitButtonHeight : 0)
        : splitButtonHeight + (density === 'compact' ? 4 : 6) + turnHeight(options, publicColumnWidth, density === 'large' && !options.spectator ? 14 : 12, density === 'large' && !options.spectator ? 20 : 18);
    const minimumSplitHeight = Math.ceil(splitCardWidth * 1.4 + 8 + (density === 'compact' ? 26 : 58) + splitWinnerHeight
        + (density === 'compact' ? 0 : 8) + splitFooterHeight + (density === 'compact' ? 8 : 12) + (density === 'compact' ? 16 : 32));
    const splitFits = splitHasEnoughWidth && minimumSplitHeight <= height;
    let mode = playersAndDockFits ? 'stack' : splitFits ? 'split' : 'stack';
    if (options.override === 'stack') mode = 'stack';
    else if (options.override === 'split' && width >= splitMinWidth && minimumSplitHeight <= height) mode = 'split';
    const cardWidth = mode === 'stack' ? stackCardWidth : splitCardWidth;
    const stackHeight = stack.playersAndDockHeight + Math.ceil(stackCardWidth * 1.4 + stack.publicExtraHeight);
    return {
        mode, density: mode === 'stack' ? 'normal' : density,
        spacing: spacingScale === 1 ? 'normal' : 'compact', spacingScale,
        tokens: stack.tokens, css: stackCss(stack.tokens, cardWidth),
        handWidth: mode === 'stack' ? stack.tokens.handWidth : density === 'compact' ? (height < 300 ? 36 : 40) : density === 'large' ? 56 : 48,
        cardWidth, stackHeight,
        minimumStackHeight: compact.minimumStackHeight, normalStackHeight: normal.minimumStackHeight,
        playersAndDockHeight: stack.playersAndDockHeight, remainingHeight: stack.remainingHeight,
        stackFits: stackHeight <= height, playersAndDockFits, splitFits, splitHasEnoughWidth, minimumSplitHeight,
    };
}
