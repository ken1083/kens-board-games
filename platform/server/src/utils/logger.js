import pino from 'pino';

const LEVELS = new Set(['debug', 'info', 'warn', 'error', 'fatal']);
const SENSITIVE = [
    'headers', 'cookie', 'session', 'token', 'secret', 'payload', 'actionData',
    'gameState', 'chatText', 'privateMessages',
    '*.headers', '*.cookie', '*.session', '*.token', '*.secret', '*.payload',
    '*.actionData', '*.gameState', '*.chatText', '*.privateMessages',
];

export function createLogger({ env = process.env, destination = process.stdout } = {}) {
    const fallback = env.NODE_ENV === 'production' ? 'info' : 'debug';
    const level = LEVELS.has(env.LOG_LEVEL) ? env.LOG_LEVEL : fallback;
    return pino({
        level,
        timestamp: pino.stdTimeFunctions.isoTime,
        formatters: { level: label => ({ level: label }) },
        base: {
            service: 'onlinegames-server',
            environment: env.NODE_ENV || 'development',
            release: env.RENDER_GIT_COMMIT?.slice(0, 12) || 'local',
            instanceId: env.RENDER_INSTANCE_ID || `local-${process.pid}`,
        },
        serializers: { err: pino.stdSerializers.err },
        redact: { paths: SENSITIVE, censor: '[REDACTED]' },
    }, destination);
}

export default createLogger();
