'use strict';

const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const fs = require('fs');
const path = require('path');
const os = require('os');
const logger = require('./logger');

/**
 * Runs the Devin CLI in non-interactive (-p) mode.
 * Supports both buffered (run) and streaming (stream) output.
 */
class DevinRunner {
    constructor(config = {}) {
        this.mode           = config.mode || 'cli';
        this.command        = config.command || 'devin';
        this.argsTemplate   = config.args || ['-p', '--permission-mode', '{permissionMode}', '--prompt-file', '{promptFile}'];
        this.handoffDir     = config.handoffDir || path.join(process.cwd(), 'handoff');
        this.permissionMode = config.permissionMode || 'auto';
        this.timeout        = (config.timeoutMinutes || 5) * 60 * 1000;
        this.maxRetries     = config.maxRetries || 1;
    }

    // ── Buffered mode (existing behaviour) ──────────────────

    async run(prompt, opts = {}) {
        const mode    = opts.permissionMode || this.permissionMode;
        const tmpFile = this._tmpFile();

        if (this.mode === 'handoff') {
            return this._handoff(prompt, mode);
        }

        let attempt = 0;
        while (true) {
            try {
                fs.writeFileSync(tmpFile, prompt, 'utf8');
                logger.debug(`[DevinRunner] run — ${prompt.length} chars, mode=${mode}`);
                return await this._execute(tmpFile, mode);
            } catch (err) {
                attempt++;
                if (attempt > this.maxRetries) { try { fs.unlinkSync(tmpFile); } catch (_) {} throw err; }
                logger.warn(`[DevinRunner] Retry ${attempt}: ${err.message}`);
                await new Promise(r => setTimeout(r, 2000));
            } finally {
                try { fs.unlinkSync(tmpFile); } catch (_) {}
            }
        }
    }

    // ── Streaming mode (Hermes feature) ──────────────────────

    /**
     * Stream Devin's output chunk-by-chunk.
     * Returns an EventEmitter that emits:
     *   'data'  (chunk: string)  — each stdout chunk as it arrives
     *   'done'  (full: string)   — when Devin exits successfully
     *   'error' (err: Error)     — on failure
     *
     * @param {string} prompt
     * @param {object} [opts]
     * @returns {EventEmitter}
     */
    stream(prompt, opts = {}) {
        const emitter = new EventEmitter();
        const mode    = opts.permissionMode || this.permissionMode;
        const tmpFile = this._tmpFile();

        setImmediate(async () => {
            try {
                if (this.mode === 'handoff') {
                    const response = this._handoff(prompt, mode);
                    emitter.emit('data', response);
                    emitter.emit('done', response);
                    return;
                }
                fs.writeFileSync(tmpFile, prompt, 'utf8');
                logger.debug(`[DevinRunner] stream — ${prompt.length} chars, mode=${mode}`);
                await this._stream(tmpFile, mode, emitter);
            } catch (err) {
                emitter.emit('error', err);
            } finally {
                try { fs.unlinkSync(tmpFile); } catch (_) {}
            }
        });

        return emitter;
    }

    // ── Private ──────────────────────────────────────────────

    _tmpFile() {
        return path.join(os.tmpdir(), `devin-gw-${Date.now()}-${Math.random().toString(36).slice(2)}.txt`);
    }

    _handoff(prompt, mode) {
        fs.mkdirSync(this.handoffDir, { recursive: true });
        const filePath = path.join(this.handoffDir, `prompt-${new Date().toISOString().replace(/[:.]/g, '-')}.md`);
        fs.writeFileSync(filePath, prompt, 'utf8');
        logger.info(`[DevinRunner] Handoff prompt written: ${filePath}`);
        return [
            'Windsurf handoff mode is enabled.',
            '',
            `Prompt saved to: ${filePath}`,
            `Requested permission mode: ${mode}`,
            '',
            'Open this file in Windsurf and send its contents to Devin/Cascade manually.',
            'To restore automatic execution, configure devin.mode="cli" with a non-interactive agent command.',
        ].join('\n');
    }

    _args(promptFile, mode) {
        return this.argsTemplate.map(arg => String(arg)
            .replaceAll('{promptFile}', promptFile)
            .replaceAll('{permissionMode}', mode));
    }

    _spawnOpts() {
        return {
            stdio: ['ignore', 'pipe', 'pipe'],
            windowsHide: true,
            // detached=true puts devin in its own process group so its
            // SIGINT/Ctrl-C events cannot propagate back to the gateway.
            detached: true,
        };
    }

    _execute(promptFile, mode) {
        return new Promise((resolve, reject) => {
            const proc = spawn(this.command, this._args(promptFile, mode),
                this._spawnOpts());

            let stdout = '', stderr = '', timedOut = false;

            const timer = setTimeout(() => {
                timedOut = true;
                proc.kill('SIGTERM');
                reject(new Error(`Devin timed out after ${this.timeout / 1000}s`));
            }, this.timeout);

            proc.stdout.on('data', d => { stdout += d.toString(); });
            proc.stderr.on('data', d => { stderr += d.toString(); });

            proc.on('close', code => {
                clearTimeout(timer);
                if (timedOut) return;
                if (code !== 0) reject(new Error(`${this.command} exited ${code}: ${stderr.trim().slice(0, 300)}`));
                else resolve(stdout.trim());
            });

            proc.on('error', err => { clearTimeout(timer); reject(err); });
        });
    }

    _stream(promptFile, mode, emitter) {
        return new Promise((resolve, reject) => {
            const proc = spawn(this.command, this._args(promptFile, mode),
                this._spawnOpts());

            let full = '', stderr = '', timedOut = false;

            const timer = setTimeout(() => {
                timedOut = true;
                proc.kill('SIGTERM');
                const err = new Error(`Devin timed out after ${this.timeout / 1000}s`);
                emitter.emit('error', err);
                reject(err);
            }, this.timeout);

            proc.stdout.on('data', chunk => {
                const text = chunk.toString();
                full += text;
                emitter.emit('data', text);
            });

            proc.stderr.on('data', d => { stderr += d.toString(); });

            proc.on('close', code => {
                clearTimeout(timer);
                if (timedOut) return;
                if (code !== 0) {
                    const err = new Error(`${this.command} exited ${code}: ${stderr.trim().slice(0, 300)}`);
                    emitter.emit('error', err);
                    reject(err);
                } else {
                    emitter.emit('done', full.trim());
                    resolve(full.trim());
                }
            });

            proc.on('error', err => {
                clearTimeout(timer);
                emitter.emit('error', err);
                reject(err);
            });
        });
    }
}

module.exports = DevinRunner;
