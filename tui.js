'use strict';

/**
 * Devin Gateway — Local TUI Chat (with streaming)
 * Run: node tui.js   or   npm run chat
 */

const readline = require('readline');
const path     = require('path');
const fs       = require('fs');

const CONFIG_FILE = path.join(__dirname, 'config.json');
if (!fs.existsSync(CONFIG_FILE)) {
    console.error('config.json not found. Run setup first.');
    process.exit(1);
}
const config = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));

const MemorySQLite = require('./src/memory-sqlite');
const DevinRunner  = require('./src/devin-runner');
const Conductor    = require('./src/conductor');

const MEMORY_DIR      = path.join(__dirname, 'memory');
const CONVERSATION_ID = 'local:tui';

const memory    = new MemorySQLite(MEMORY_DIR, config.memory || {});
const runner    = new DevinRunner(config.devin || {});
const conductor = new Conductor(
    config.crews || [],
    config.systemPrompt || 'You are a helpful personal AI assistant. Be concise and actionable.'
);

// ── ANSI ─────────────────────────────────────────────────────
const C = {
    reset:'\x1b[0m', bold:'\x1b[1m', dim:'\x1b[2m',
    cyan:'\x1b[36m', green:'\x1b[32m', yellow:'\x1b[33m',
    blue:'\x1b[34m', red:'\x1b[31m',  white:'\x1b[97m',
    bgBlue:'\x1b[44m', bgDark:'\x1b[48;5;235m',
    clearLine:'\x1b[2K\r',
};

const width   = () => process.stdout.columns || 80;
const divider = () => C.dim + '─'.repeat(width()) + C.reset;

function header() {
    const title = '  Devin Gateway — Local Chat  ';
    const pad   = Math.max(0, Math.floor((width() - title.length) / 2));
    return C.bgBlue + C.bold + C.white + ' '.repeat(pad) + title + ' '.repeat(pad) + C.reset;
}

function printMsg(role, content, ts, crewName) {
    const time  = ts ? new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    const crew  = crewName && crewName !== 'default' ? C.dim + ` [${crewName}]` + C.reset : '';
    if (role === 'user') {
        process.stdout.write(`\n${C.bold}${C.green}You${C.reset}${crew} ${C.dim}${time}${C.reset}\n`);
        process.stdout.write(`${C.white}${content}${C.reset}\n`);
    } else {
        process.stdout.write(`\n${C.bold}${C.cyan}Devin${C.reset}${crew} ${C.dim}${time}${C.reset}\n`);
        for (const line of content.split('\n')) {
            process.stdout.write(`${C.white}${line}${C.reset}\n`);
        }
    }
}

// ── Streaming display ─────────────────────────────────────────
function startStream(crewName) {
    const crew = crewName && crewName !== 'default' ? C.dim + ` [${crewName}]` + C.reset : '';
    process.stdout.write(`\n${C.bold}${C.cyan}Devin${C.reset}${crew}\n`);
    // Streaming chunks will be written inline
}

// ── Main ─────────────────────────────────────────────────────
async function main() {
    console.clear();
    console.log(header());
    console.log(C.dim + '  Type a message · /clear · /search <terms> · /crews · Ctrl+C to quit' + C.reset);
    console.log(divider());

    // Show conversation history
    const conv = memory.get(CONVERSATION_ID);
    if (conv.messages.length > 0) {
        console.log(C.dim + ` Resuming — ${conv.messages.length} messages in history` + C.reset);
        for (const m of conv.messages) printMsg(m.role, m.content, m.ts);
        console.log(divider());
    } else {
        console.log(C.dim + '  No previous conversation. Say hello!' + C.reset);
    }

    const rl = readline.createInterface({
        input:  process.stdin,
        output: process.stdout,
        prompt: `\n${C.bold}${C.green}You${C.reset} › `,
    });

    rl.prompt();

    rl.on('line', async rawLine => {
        const text = rawLine.trim();
        if (!text) { rl.prompt(); return; }

        // ── Commands ─────────────────────────────────────────
        if (text === '/clear') {
            memory.clear(CONVERSATION_ID);
            console.clear();
            console.log(header());
            console.log(C.dim + '  Conversation cleared.' + C.reset);
            console.log(divider());
            rl.prompt();
            return;
        }

        if (text === '/help') {
            console.log(C.dim + '  Commands: /clear  /search <terms>  /crews  Ctrl+C' + C.reset);
            rl.prompt();
            return;
        }

        if (text.startsWith('/search ')) {
            const query = text.slice(8).trim();
            const hits  = memory.search(query, { limit: 6 });
            if (hits.length === 0) {
                console.log(`\n${C.dim}No results for "${query}"${C.reset}`);
            } else {
                console.log(`\n${C.bold}Search: "${query}"${C.reset}`);
                for (const h of hits) {
                    console.log(`${C.dim}[${h.conversation_id}]${C.reset} ${h.role}: ${h.snippet}`);
                }
            }
            console.log(divider());
            rl.prompt();
            return;
        }

        if (text === '/crews') {
            const crews = config.crews || [];
            if (crews.length === 0) {
                console.log(`\n${C.dim}No crews configured.${C.reset}`);
            } else {
                console.log(`\n${C.bold}Crew members:${C.reset}`);
                for (const c of crews) {
                    console.log(`  ${C.cyan}${c.name}${C.reset} — triggers: ${(c.triggers || []).join(', ')}`);
                }
            }
            console.log(divider());
            rl.prompt();
            return;
        }

        // ── Route to crew ─────────────────────────────────────
        const crew = conductor.route(text);

        // Persist user message
        memory.addMessage(CONVERSATION_ID, 'user', text);

        // Build FTS context
        const pastHits = memory.search(text, { excludeId: CONVERSATION_ID, limit: 3 });
        const history  = memory.get(CONVERSATION_ID).messages.slice(0, -1).slice(-10);

        let prompt = crew.systemPrompt + '\n\n';
        if (pastHits.length > 0) {
            prompt += '--- Relevant past context ---\n';
            for (const h of pastHits) prompt += `[${h.conversation_id}] ${h.role}: ${h.snippet}\n`;
            prompt += '\n';
        }
        if (history.length > 0) {
            prompt += '--- Recent conversation ---\n';
            for (const m of history) prompt += `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.content}\n`;
            prompt += '\n';
        }
        prompt += `--- Current message ---\n${text}`;

        // ── Stream Devin's response ───────────────────────────
        // Pause readline so chunks print cleanly
        rl.pause();
        process.stdout.write(C.clearLine);

        startStream(crew.name);

        let fullResponse = '';
        const emitter   = runner.stream(prompt);

        emitter.on('data', chunk => {
            process.stdout.write(C.white + chunk + C.reset);
            fullResponse += chunk;
        });

        emitter.on('done', () => {
            // Ensure we end on a newline
            if (!fullResponse.endsWith('\n')) process.stdout.write('\n');
            memory.addMessage(CONVERSATION_ID, 'assistant', fullResponse.trim());
            process.stdout.write(divider() + '\n');
            rl.resume();
            rl.prompt();
        });

        emitter.on('error', err => {
            process.stdout.write(`\n${C.red}Error: ${err.message}${C.reset}\n`);
            process.stdout.write(divider() + '\n');
            rl.resume();
            rl.prompt();
        });
    });

    rl.on('close', () => {
        console.log(`\n${C.dim}Goodbye.${C.reset}\n`);
        memory.close();
        process.exit(0);
    });
}

main().catch(err => { console.error('Fatal:', err.message); process.exit(1); });
