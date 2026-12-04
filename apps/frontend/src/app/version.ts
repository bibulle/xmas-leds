// Version is imported directly from package.json at build time
// eslint-disable-next-line @nx/enforce-module-boundaries
import packageJson from '../../../../package.json';

export const APP_VERSION = packageJson.version;
