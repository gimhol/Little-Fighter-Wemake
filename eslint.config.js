import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'src/LFW/dist', 'native/build', 'release'] },
  {
    extends: [js.configs.recommended, ...tseslint.configs.recommended],
    files: ['**/*.{ts,tsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      "@typescript-eslint/no-explicit-any": ["warn"],


      '@typescript-eslint/consistent-type-imports': [
        'error',
        {
          prefer: 'type-imports',
          fixStyle: 'separate-type-imports',
          disallowTypeAnnotations: false,
        },
      ],
      "prefer-const": ["warn"],
      "no-debugger": ["warn"],
      // 约定：以 `_` 开头的参数/变量表示“有意不使用”。
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrorsIgnorePattern: '^_',
          destructuredArrayIgnorePattern: '^_',
          ignoreRestSiblings: true,
        },
      ],
      // `interface X extends Y {}` 是常用写法；`T extends {}`（非 nullish）在容器工具里大量使用，
      // 换成 `object` 会改变语义，所以只对“无 extends 的空接口”保持报错。
      '@typescript-eslint/no-empty-object-type': [
        'error',
        { allowInterfaces: 'with-single-extends', allowObjectTypes: 'always' },
      ],
      // do { … } while (0) / while (1) 是本仓库刻意的写法。
      'no-constant-condition': ['error', { checkLoops: false }],
      // react-hooks v7 新增的 React Compiler 系列规则：本仓库未启用 React Compiler，
      // 且沿用了“渲染期写 ref”“就地修改编辑器数据”的既有模式，先保持 warn 可见。
      'react-hooks/immutability': 'warn',
      'react-hooks/refs': 'warn',
      'react-hooks/set-state-in-effect': 'warn',
      'react-hooks/use-memo': 'warn',
      'react-hooks/preserve-manual-memoization': 'warn',
      'react-refresh/only-export-components': [
        'warn',
        { allowConstantExport: true },
      ],
    },
  },
  // LFW 核心：只允许标准 ECMAScript，宿主能力一律经 Ditto 注入。
  // 类型层由 src/LFW/tsconfig.json 的 lib/types 守护；这里补它管不到的动态访问。
  {
    files: ['src/LFW/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        ...[
          'window', 'document', 'navigator', 'location', 'localStorage',
          'sessionStorage', 'indexedDB',
          'fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource',
          'performance', 'requestAnimationFrame', 'cancelAnimationFrame',
          'setTimeout', 'setInterval', 'clearTimeout', 'clearInterval',
          'queueMicrotask', 'setImmediate', 'structuredClone',
          'atob', 'btoa', 'crypto', 'URL', 'URLSearchParams',
          'Blob', 'File', 'FileReader', 'FormData', 'Image', 'ImageBitmap',
          'createImageBitmap', 'OffscreenCanvas', 'Worker', 'MessageChannel',
          'BroadcastChannel', 'TextEncoder', 'TextDecoder',
          'AbortController', 'AbortSignal',
          'alert', 'confirm', 'prompt', 'console',
          'process', 'Buffer', 'require', 'module', 'exports',
          '__dirname', '__filename', 'global', 'globalThis', 'Deno', 'Bun',
        ].map(name => ({
          name,
          message: `LFW 只允许标准 ECMAScript，禁止使用宿主全局 '${name}'；需要该能力请经 Ditto 注入。`,
        })),
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: "CallExpression[callee.name='eval']",
          message: 'LFW 禁止 eval。',
        },
        {
          selector: "NewExpression[callee.name='Function']",
          message: 'LFW 禁止 new Function。',
        },
        {
          selector: "CallExpression[callee.name='Function']",
          message: 'LFW 禁止 Function()。',
        },
      ],
    },
  },
)
