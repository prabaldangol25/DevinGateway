'use strict';

const fs   = require('fs');
const path = require('path');

const logger           = require('./src/logger');
const Gateway          = require('./src/core');
const Scheduler        = require('./src/scheduler');
const FileInboxChannel = require('./src/channels/file-inbox');
const AutonomousMode   = require('./src/autonomous');

// ── Config ────────────────────────────────────────────────────
const CONFIG_FILE = path.join(__dirname, 'config.json');
if (!fs.existsSync(CONFIG_FILE)) {
    console.error('\nconfig.json not found.\nCopy config.example.json to config.json and fill in your values.\n');
    process.exit(1);
}

let config;
try { config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8')); }
catch (err) { console.error('Failed to parse config.json:', err.message); process.exit(1); }

if (config.logging?.level) logger.setLevel(config.logging.level);

// ── Boot ──────────────────────────────────────────────────────
const MEMORY_DIR = path.join(__dirname, 'memory');
const gateway    = new Gateway(config, MEMORY_DIR);
const active     = [];

function startChannel(name, fn) {
    try { fn(); logger.info(`[Boot] Channel ready: ${name}`); active.push(name); }
    catch (err) { logger.error(`[Boot] Failed to start "${name}": ${err.message}`); }
}

// File-inbox
const fiCfg = config.channels?.fileInbox;
if (fiCfg?.enabled !== false) {
    const ch = new FileInboxChannel(fiCfg || {}, gateway);
    startChannel('file-inbox', () => ch.start());
    gateway.registerChannel(ch);
}

// Telegram
let telegramBot = null;
const tgCfg = config.channels?.telegram;
if (tgCfg?.enabled && tgCfg?.token) {
    const TelegramChannel = require('./src/channels/telegram');
    const ch = new TelegramChannel(tgCfg, gateway);
    startChannel('telegram', () => ch.start());
    gateway.registerChannel(ch);
    telegramBot = ch.bot;
}

// Discord
const dsCfg = config.channels?.discord;
if (dsCfg?.enabled && dsCfg?.token) {
    const DiscordChannel = require('./src/channels/discord');
    const ch = new DiscordChannel(dsCfg, gateway);
    startChannel('discord', () => ch.start());
    gateway.registerChannel(ch);
}

// Scheduler
const schCfg = config.scheduler;
if (schCfg?.jobs?.length > 0) {
    const scheduler = new Scheduler(schCfg, gateway);
    scheduler.start();
    active.push('scheduler');
}

// Autonomous TODO mode
const autoCfg = config.autonomous;
if (autoCfg?.enabled) {
    const auto = new AutonomousMode(autoCfg, gateway, telegramBot);
    auto.start();
    active.push('autonomous');
    gateway.registerChannel({ stop: () => auto.stop() });
}

logger.info(`[Boot] Devin Gateway running — [${active.join(', ')}]`);
logger.info('[Boot] Press Ctrl+C to stop');

// ── Graceful shutdown ─────────────────────────────────────────
let shuttingDown = false;
async function shutdown(sig) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info(`[Boot] ${sig} — shutting down…`);
    try { await gateway.shutdown(); } catch (_) {}
    process.exit(0);
}

// SIGINT/SIGTERM — PM2 sends these on stop/restart
process.on('SIGINT',  () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

// Stray signals from child processes — log and ignore
process.on('SIGHUP', () => logger.warn('[Boot] SIGHUP — ignoring'));

// Keep the gateway alive through any unhandled errors
process.on('uncaughtException', err => {
    logger.error('[Boot] Uncaught exception (kept alive):', err.message, '\n', err.stack);
});
process.on('unhandledRejection', reason => {
    logger.error('[Boot] Unhandled rejection (kept alive):', reason);
});
