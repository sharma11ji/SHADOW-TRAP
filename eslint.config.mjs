import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', '.v2_backup/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
