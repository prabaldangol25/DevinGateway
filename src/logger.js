'use strict';

// Minimal structured logger with timestamps and levels
const LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };

let currentLevel = LEVELS['info'];

function setLevel(level) {
    if (LEVELS[level] !== undefined) currentLevel = LEVELS[level];
}

function log(level, ...args) {
    if (LEVELS[level] < currentLevel) return;
    const ts = new Date().toISOString();
    const prefix = `[${ts}] [${level.toUpperCase().padEnd(5)}]`;
    if (level === 'error') {
        console.error(prefix, ...args);
    } else {
        console.log(prefix, ...args);
    }
}

module.exports = {
    setLevel,
    debug: (...a) => log('debug', ...a),
    info:  (...a) => log('info',  ...a),
    warn:  (...a) => log('warn',  ...a),
    error: (...a) => log('error', ...a),
};
