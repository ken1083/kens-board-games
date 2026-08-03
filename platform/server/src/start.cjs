let runtimeLogger = null;

function writeBootstrapFatal(err, reason, write = value => process.stderr.write(value)) {
    const record = {
        time: new Date().toISOString(), level: 'fatal', service: 'onlinegames-server',
        environment: process.env.NODE_ENV || 'development',
        release: process.env.RENDER_GIT_COMMIT?.slice(0, 12) || 'local',
        instanceId: process.env.RENDER_INSTANCE_ID || `local-${process.pid}`,
        event: 'server.fatal', result: 'failed', reason,
        errorCode: err?.code,
        err: { type: err?.name || 'Error', message: err?.message || String(err), stack: err?.stack },
    };
    write(`${JSON.stringify(record)}\n`);
}

module.exports = { writeBootstrapFatal };

if (require.main === module) {
    process.on('uncaughtExceptionMonitor', (err, origin) => {
        const fields = { event: 'server.fatal', result: 'failed', reason: origin, err };
        if (runtimeLogger) runtimeLogger.fatal(fields);
        else writeBootstrapFatal(err, origin);
    });
    import('./index.js')
        .then(mod => { runtimeLogger = mod.logger; return mod.start(); })
        .catch(err => {
            const reason = err?.code === 'ERR_MODULE_NOT_FOUND'
                ? 'module_not_found'
                : err?.code === 'INVALID_CONFIGURATION' ? 'invalid_configuration' : 'startup_failed';
            if (runtimeLogger) runtimeLogger.fatal({ event: 'server.fatal', result: 'failed', reason, err });
            else writeBootstrapFatal(err, reason);
            process.exitCode = 1;
        });
}
