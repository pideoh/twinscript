// The website's configuration (https://vitepress.dev/reference/site-config). A plain object rather than
// defineConfig(), which only adds types: so the unit test test/unit/rules/site.test.js can import this
// file without the site's dependencies installed, and check base, locales and the sidebar.
//
// English is the root locale, Japanese is under /ja/, with the same pages under the same names. A page
// added in one language is added in the other and to both sidebars below.

const REPO = 'https://github.com/pideoh/twinscript';

const en = {
  nav: [
    { text: 'Start here', link: '/install', activeMatch: '^/(install|api-key)' },
    { text: 'Guides', link: '/during-a-meeting', activeMatch: '^/(during|after)-a-meeting' },
    { text: 'Reference', link: '/how-it-translates', activeMatch: '^/(how-it|privacy|pricing|limits)' },
    { text: 'Download', link: `${REPO}/releases/latest` },
  ],
  sidebar: [
    {
      text: 'Start here',
      items: [
        { text: 'Install', link: '/install' },
        { text: 'Get an API key', link: '/api-key' },
      ],
    },
    {
      text: 'Guides',
      items: [
        { text: 'During a meeting', link: '/during-a-meeting' },
        { text: 'After a meeting', link: '/after-a-meeting' },
      ],
    },
    {
      text: 'Reference',
      items: [
        { text: 'How it translates', link: '/how-it-translates' },
        { text: 'Privacy', link: '/privacy' },
        { text: 'Pricing and usage', link: '/pricing' },
        { text: 'Limitations', link: '/limits' },
        { text: 'How it works', link: '/how-it-works' },
      ],
    },
  ],
  outline: { level: [2, 3], label: 'On this page' },
  footer: {
    message: `<a href="${REPO}/blob/main/LICENSE">MIT License</a> · <a href="${REPO}/discussions">Discussions</a> · <a href="${REPO}/issues">Issues</a>`,
  },
};

const ja = {
  nav: [
    { text: 'はじめに', link: '/ja/install', activeMatch: '^/ja/(install|api-key)' },
    { text: 'ガイド', link: '/ja/during-a-meeting', activeMatch: '^/ja/(during|after)-a-meeting' },
    { text: 'リファレンス', link: '/ja/how-it-translates', activeMatch: '^/ja/(how-it|privacy|pricing|limits)' },
    { text: 'ダウンロード', link: `${REPO}/releases/latest` },
  ],
  sidebar: [
    {
      text: 'はじめに',
      items: [
        { text: 'インストール', link: '/ja/install' },
        { text: 'API キーを取得する', link: '/ja/api-key' },
      ],
    },
    {
      text: 'ガイド',
      items: [
        { text: '会議中に使う', link: '/ja/during-a-meeting' },
        { text: '会議のあとで', link: '/ja/after-a-meeting' },
      ],
    },
    {
      text: 'リファレンス',
      items: [
        { text: '訳し方', link: '/ja/how-it-translates' },
        { text: 'プライバシー', link: '/ja/privacy' },
        { text: '料金と利用量', link: '/ja/pricing' },
        { text: '制限', link: '/ja/limits' },
        { text: '仕組み', link: '/ja/how-it-works' },
      ],
    },
  ],
  outline: { level: [2, 3], label: 'このページの内容' },
  footer: {
    message: `<a href="${REPO}/blob/main/LICENSE">MIT ライセンス</a> · <a href="${REPO}/discussions">Discussions</a> · <a href="${REPO}/issues">Issues</a>`,
  },
  docFooter: { prev: '前のページ', next: '次のページ' },
  darkModeSwitchLabel: '外観',
  lightModeSwitchTitle: 'ライトテーマに切り替える',
  darkModeSwitchTitle: 'ダークテーマに切り替える',
  sidebarMenuLabel: 'メニュー',
  returnToTopLabel: 'ページの先頭へ',
  langMenuLabel: '言語を切り替える',
  skipToContentLabel: '本文へ移動',
  notFound: {
    title: 'ページが見つかりません',
    quote: 'アドレスが変わったか、ページがなくなった可能性があります。',
    linkLabel: 'ホームへ移動',
    linkText: 'ホームへ',
  },
};

export default {
  title: 'Twinscript',
  base: '/twinscript/',
  cleanUrls: true,
  // A link to a page or file that does not exist fails the build (VitePress's default, kept on purpose).
  ignoreDeadLinks: false,
  head: [['link', { rel: 'icon', type: 'image/svg+xml', href: '/twinscript/icon.svg' }]],
  locales: {
    root: {
      label: 'English',
      lang: 'en',
      description:
        'A desktop app for macOS and Windows that transcribes a meeting in real time and translates it between two languages, or three.',
      themeConfig: en,
    },
    ja: {
      label: '日本語',
      lang: 'ja',
      link: '/ja/',
      description:
        '会議をリアルタイムで文字起こしし、2つ（または3つ）の言語のあいだで翻訳する、macOS / Windows 用のデスクトップアプリです。',
      themeConfig: ja,
    },
  },
  themeConfig: {
    logo: { src: '/icon.svg', alt: '' },
    socialLinks: [{ icon: 'github', link: REPO }],
    // The built-in search: an index built with the site, searched in the browser. Nothing is sent anywhere.
    search: {
      provider: 'local',
      options: {
        locales: {
          ja: {
            translations: {
              button: { buttonText: '検索', buttonAriaLabel: '検索' },
              modal: {
                displayDetails: '詳しく表示する',
                resetButtonTitle: '検索語を消す',
                backButtonTitle: '検索を閉じる',
                noResultsText: '見つかりませんでした',
                footer: {
                  selectText: '選ぶ',
                  selectKeyAriaLabel: 'Enter',
                  navigateText: '移動',
                  navigateUpKeyAriaLabel: '上矢印',
                  navigateDownKeyAriaLabel: '下矢印',
                  closeText: '閉じる',
                  closeKeyAriaLabel: 'Esc',
                },
              },
            },
          },
        },
      },
    },
  },
};
