module.exports = {
    apps: [{
        name: 'fluxo-paciente',
        script: 'server/server.js',
        cwd: 'C:\\Users\\m\\Documents\\FluxoPaciente',
        watch: false,
        autorestart: true,
        restart_delay: 2000,
        max_restarts: 10,
        env: {
            NODE_ENV: 'production',
            PORT: 3000
        }
    }]
};
