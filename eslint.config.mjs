export default [{
  files: ['**/*.js'],
  languageOptions: { ecmaVersion: 2023, sourceType: 'module', globals: {
    window: 'readonly', document: 'readonly', chrome: 'readonly', navigator: 'readonly', location: 'readonly', localStorage: 'readonly', console: 'readonly',
    setTimeout: 'readonly', clearTimeout: 'readonly', setInterval: 'readonly', clearInterval: 'readonly', requestAnimationFrame: 'readonly', URL: 'readonly', URLSearchParams: 'readonly',
    Blob: 'readonly', atob: 'readonly', btoa: 'readonly', Uint8Array: 'readonly', Intl: 'readonly', structuredClone: 'readonly', crypto: 'readonly', TextEncoder: 'readonly',
    getComputedStyle: 'readonly', matchMedia: 'readonly', innerHeight: 'readonly', innerWidth: 'readonly', performance: 'readonly', ResizeObserver: 'readonly', MutationObserver: 'readonly',
    PerformanceObserver: 'readonly', CustomEvent: 'readonly', Event: 'readonly', NodeFilter: 'readonly', fetch: 'readonly', Promise: 'readonly', Map: 'readonly', Set: 'readonly', WeakMap: 'readonly',
    IntersectionObserver: 'readonly', DOMParser: 'readonly', FileReader: 'readonly', Image: 'readonly', MessageEvent: 'readonly', Notification: 'readonly', alert: 'readonly', confirm: 'readonly', prompt: 'readonly',
    AbortController: 'readonly', TextDecoder: 'readonly', Response: 'readonly', Request: 'readonly', Headers: 'readonly', FormData: 'readonly', HTMLElement: 'readonly', Element: 'readonly', scrollY: 'readonly', scrollTo: 'readonly', getSelection: 'readonly', parent: 'readonly', open: 'readonly', close: 'readonly', print: 'readonly', XMLHttpRequest: 'readonly', CSS: 'readonly', addEventListener: 'readonly', removeEventListener: 'readonly', dispatchEvent: 'readonly', postMessage: 'readonly', self: 'readonly',
  } },
  rules: { 'no-undef': 'error', 'no-redeclare': 'error', 'no-dupe-keys': 'error', 'no-unreachable': 'warn', 'no-const-assign': 'error', 'no-import-assign': 'error', 'no-use-before-define': ['error', { functions: false, classes: false, variables: false }] },
}];
