const config = require('./src/config');
const { createApp } = require('./src/app');

if (config.jwtSecret === 'dev-only-secret-change-me') {
  console.warn('Using the default JWT secret. Set JWT_SECRET for anything beyond a local demo.');
}

createApp().listen(config.port, () => {
  console.log(`Energy API v${config.version} listening on http://localhost:${config.port}`);
});
