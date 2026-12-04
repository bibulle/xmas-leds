const { NxAppWebpackPlugin } = require('@nx/webpack/app-plugin');

// Build options (migrated from project.json by Nx 24)
const configValues = {
  build: {
    default: { target: 'node', compiler: 'tsc', outputPath: '../../dist/apps/led-simulator', main: './src/main.ts', tsConfig: './tsconfig.app.json', assets: ['./src/assets'], outputHashing: 'none' },
  },
};

// Determine the correct configValue to use based on the configuration
const configuration = process.env.NX_TASK_TARGET_CONFIGURATION || 'default';

const buildOptions = {
  ...configValues.build.default,
  ...configValues.build[configuration],
};

/**
 * @type{import('webpack').WebpackOptionsNormalized}
 */
module.exports = () => ({
  plugins: [
    new NxAppWebpackPlugin(buildOptions),
  ],
});
