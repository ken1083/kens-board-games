// Fallback for React Router. A path-free middleware works on Express 4 and 5
// (Express 5 rejects the bare '*' route); like app.get, it serves GET and HEAD.
export function spaFallback(distPath) {
    return (req, res, next) => {
        if (req.method !== 'GET' && req.method !== 'HEAD') return next();
        // `root` keeps send's dotfile check off the build path itself (e.g. .claude/worktrees).
        res.sendFile('index.html', { root: distPath });
    };
}
