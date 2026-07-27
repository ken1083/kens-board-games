import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{js,jsx}'],
    extends: [
      js.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    rules: {
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
      // ESLint 10/Hooks 7 additions; preserve the pre-upgrade lint policy.
      'preserve-caught-error': 'off',
      'react-hooks/set-state-in-effect': 'off',
    },
  },
  {
    // Context 模块按 React 惯例同时导出 Provider 组件与配套 hook
    // (useTheme / useDialog / useRoom)；InlineGlyph 同时导出解析工具函数。
    // 该规则只影响 HMR fast-refresh 的粒度（编辑这些文件会整页刷新），
    // 不是正确性问题 —— 对这几个文件关闭。
    files: ['src/core/contexts/*.jsx', 'src/components/game/InlineGlyph.jsx'],
    rules: {
      'react-refresh/only-export-components': 'off',
    },
  },
])
