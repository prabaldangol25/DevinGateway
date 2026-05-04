'use strict';

const { Client, GatewayIntentBits, Partials } = require('discord.js');
const logger = require('../logger');

const MAX_DISCORD_LEN = 2000;

/**
 * Discord channel — gateway (WebSocket) bot.
 * Works without admin privileges — just needs Node.js and internet access.
 *
 * Setup:
 *  1. Go to https://discord.com/developers/applications → New Application
 *  2. Bot section → Add Bot → copy token
 *  3. Enable "Message Content Intent" under Privileged Gateway Intents
 *  4. Invite the bot to your server with scopes: bot + permissions: Send Messages, Read Messages
 *  5. Set channels.discord.token in config.json
 *
 * Usage:
 *  In a server channel: !devin <your question>
 *  In a DM:            just type your message (no prefix needed)
 *
 * Optional config:
 *  prefix        — command prefix for guild messages (default: "!devin")
 *  allowedUsers  — list of Discord user ID strings (snowflakes)
 *  allowedGuilds — list of guild IDs where the bot is active
 */
class DiscordChannel {
    constructor(config, gateway) {
        this.config = {
            prefix: '!devin',
            allowedUsers: [],
            allowedGuilds: [],
            ...config,
        };
        this.gateway = gateway;
        this.client = null;
    }

    start() {
        const { token } = this.config;
        if (!token) throw new Error('[Discord] Missing bot token in config');

        this.client = new Client({
            intents: [
                GatewayIntentBits.Guilds,
                GatewayIntentBits.GuildMessages,
                GatewayIntentBits.MessageContent,
                GatewayIntentBits.DirectMessages,
            ],
            partials: [Partials.Channel, Partials.Message],
        });

        this.client.once('ready', () => {
            logger.info(`[Discord] Logged in as ${this.client.user.tag}`);
        });

        this.client.on('messageCreate', msg => this._onMessage(msg));
        this.client.on('error', err => logger.error('[Discord] Client error:', err.message));

        this.client.login(token).catch(err => {
            logger.error('[Discord] Login failed:', err.message);
        });

        logger.info('[Discord] Channel starting…');
    }

    async _onMessage(msg) {
        if (msg.author.bot) return; // ignore bots

        const isDM = msg.channel.type === 1; // DM_CHANNEL = 1
        const { prefix, allowedUsers, allowedGuilds } = this.config;

        // Determine whether this message is addressed to the bot
        let text;
        if (isDM) {
            text = msg.content.trim();
        } else {
            if (!msg.content.startsWith(prefix)) return;
            text = msg.content.slice(prefix.length).trim();
            if (!text) {
                msg.reply(`Usage: \`${prefix} <your question>\``);
                return;
            }
        }

        // Authorization
        if (allowedUsers.length > 0 && !allowedUsers.includes(msg.author.id)) {
            await msg.reply('Sorry, you are not authorized to use this bot.');
            return;
        }
        if (!isDM && allowedGuilds.length > 0 && !allowedGuilds.includes(msg.guild?.id)) return;

        // Built-in commands
        if (text === '/clear' || text === 'clear') {
            const convId = isDM ? `discord:dm:${msg.author.id}` : `discord:${msg.channelId}`;
            this.gateway.memory.clear(convId);
            return msg.reply('Conversation cleared.');
        }

        // Show typing indicator
        await msg.channel.sendTyping().catch(() => {});
        const typingTimer = setInterval(() => msg.channel.sendTyping().catch(() => {}), 8000);

        try {
            const convId = isDM
                ? `discord:dm:${msg.author.id}`
                : `discord:${msg.channelId}`;

            const response = await this.gateway.processMessage({
                channel: 'discord',
                conversationId: convId,
                userId: msg.author.id,
                text,
            });

            clearInterval(typingTimer);
            await this._sendLong(msg, response);
        } catch (err) {
            clearInterval(typingTimer);
            logger.error(`[Discord] Error: ${err.message}`);
            await msg.reply(`Error: ${err.message}`).catch(() => {});
        }
    }

    /** Split long replies into Discord's 2000-char chunks. */
    async _sendLong(msg, text) {
        const chunks = [];
        let current = '';
        for (const line of text.split('\n')) {
            const candidate = current ? `${current}\n${line}` : line;
            if (candidate.length > MAX_DISCORD_LEN) {
                if (current) chunks.push(current);
                current = line.slice(0, MAX_DISCORD_LEN);
            } else {
                current = candidate;
            }
        }
        if (current) chunks.push(current);

        for (let i = 0; i < chunks.length; i++) {
            if (i === 0) {
                await msg.reply(chunks[i]);
            } else {
                await msg.channel.send(chunks[i]);
            }
        }
    }

    stop() {
        if (this.client) {
            this.client.destroy();
            logger.info('[Discord] Channel stopped');
        }
    }
}

module.exports = DiscordChannel;
