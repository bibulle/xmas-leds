import baseConfig from '../../eslint.config.mjs';
import nx from '@nx/eslint-plugin';

export default [
  ...baseConfig,
  // includes angular-eslint recommended rules and the inline templates processor
  ...nx.configs['flat/angular'],
  {
    files: ['**/*.ts'],
    rules: {
      // Switching the whole app to inject() and standalone components is done separately (#69)
      '@angular-eslint/prefer-inject': 'off',
      '@angular-eslint/prefer-standalone': 'off',
      // Angular 22 defaults to OnPush; the app mutates state in place, so components keep
      // ChangeDetectionStrategy.Eager (added by the v22 migration). Moving to OnPush/signals is a refactoring.
      '@angular-eslint/prefer-on-push-component-change-detection': 'off',
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'xmasLeds',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'xmas-leds',
          style: 'kebab-case',
        },
      ],
    },
  },
  ...nx.configs['flat/angular-template'],
];
