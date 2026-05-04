module.exports = {
    apps: [{
        name:           'devin-gateway',
        script:         'gateway.js',
        cwd:            'C:\\Users\\pdangol\\devin-gateway',
        interpreter:    'node',

        // Auto-restart on crash or exit
        autorestart:    true,
        watch:          false,          // set true to restart on file changes
        max_restarts:   20,
        restart_delay:  3000,           // wait 3s before restarting
        min_uptime:     5000,           // must run 5s to count as stable
        exp_backoff_restart_delay: 1000,

        // Never kill the process for taking too long (Devin can run 5+ min)
        kill_timeout:   30000,

        // Log files
        out_file:       'C:\\Users\\pdangol\\devin-gateway\\logs\\gateway-out.log',
        error_file:     'C:\\Users\\pdangol\\devin-gateway\\logs\\gateway-err.log',
        log_date_format:'YYYY-MM-DD HH:mm:ss',
        merge_logs:     true,

        // Environment
        env: {
            NODE_ENV: 'production',
        }
    }]
};
