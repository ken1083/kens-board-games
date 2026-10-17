export function nextMapTarget(targets, current, key) {
    const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[key];
    if (!current || !direction) return current;
    let best = current, score = Infinity;
    for (const target of targets) {
        const dx = target.x - current.x, dy = target.y - current.y;
        const forward = dx * direction[0] + dy * direction[1];
        if (forward <= 0.1) continue;
        const sideways = Math.abs(dx * direction[1] - dy * direction[0]);
        const distance = Math.hypot(dx, dy) + sideways * 2;
        if (distance < score) { best = target; score = distance; }
    }
    return best;
}
