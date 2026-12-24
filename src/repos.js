// Which repository fixes an app. The app is the name in its Traces binding (connectors ADR 0149), which is not always the repository's name.
// A person adds a line here when a new app connects; an app not listed has `repo: null` and its groups can only be filed by hand.
export const REPOS = {
  chat: 'flisk-sh/chat',
  inference: 'flisk-sh/flisk-inference',
  fleet: 'flisk-sh/fleet',
  gardener: 'flisk-sh/gardener',
  grow: 'flisk-sh/grow',
  bot: 'flisk-sh/bot',
  jobs: 'flisk-sh/jobs',
  brain: 'flisk-sh/brain',
  learn: 'flisk-sh/learn',
  ship: 'flisk-sh/ship',
  platform: 'flisk-sh/platform',
  business: 'flisk-sh/business',
};

// Learn reports a course step that failed as "<product>: step <id> ...", so the product is what needs the repair, not Learn
// (flisk-sh/learn docs/adr/0018). A product that is not here stays with Learn, where a person sees it.
export const PRODUCTS = {
  'Actions Pin Check': 'flisk-sh/pin-check',
  'Build Me an App': 'flisk-sh/flisk-cli',
  Citable: 'flisk-sh/citable',
  'Email Domain Score': 'flisk-sh/mail-score',
  Fleet: 'flisk-sh/fleet',
  'Flisk Business': 'flisk-sh/business',
  'Flisk CLI': 'flisk-sh/flisk-cli',
  'Flisk Chat': 'flisk-sh/chat',
  'Flisk Inference': 'flisk-sh/flisk-inference',
  'Flisk Jobs': 'flisk-sh/jobs',
  Grow: 'flisk-sh/grow',
  Host: 'flisk-sh/host',
  'Link Preview': 'flisk-sh/link-preview',
  Pages: 'flisk-sh/pages',
  Platform: 'flisk-sh/platform',
  'README Diagram': 'flisk-sh/readme-diagram',
  'README Score': 'flisk-sh/readme-score',
  'Real Package': 'flisk-sh/real-package',
  Search: 'flisk-sh/search',
  Ship: 'flisk-sh/ship',
  'Still Supported': 'flisk-sh/eol-check',
  Studio: 'flisk-sh/studio',
  Translate: 'flisk-sh/translate',
  Voto: 'flisk-sh/voto',
};

export function repoOf(app, why = '') {
  const product = app === 'learn' ? /^([A-Za-z ]{2,30}): step /.exec(why)?.[1] : undefined;
  if (product && Object.hasOwn(PRODUCTS, product)) return PRODUCTS[product];
  if (Object.hasOwn(REPOS, app)) return REPOS[app];
  return Object.hasOwn(BY_APP, app) ? BY_APP[app] : null;
}

// Our Workers by the name they have at Cloudflare: [app, repository] (for src/cloudflare.js). flisk-ship is left out on purpose: it serves the
// apps that other people deployed, their addresses are in its log lines, and it reports its own errors itself. A Worker that is not listed
// still gets into Traces, under its own name and without a repository.
const WORKERS = {
  analytics: ['analytics', 'analytics'], citable: ['citable', 'citable'], 'eol-check': ['eol-check', 'eol-check'], fleet: ['fleet', 'fleet'],
  'flisk-account': ['account', 'account'], 'flisk-apex-headers': ['website', 'website'], 'flisk-app-builder-mcp': ['app-builder-mcp', 'flisk-cli'],
  'flisk-bot': ['bot', 'bot'], 'flisk-brain': ['brain', 'brain'], 'flisk-browser-site': ['browser', 'browser'], 'flisk-business': ['business', 'business'],
  'flisk-chat': ['chat', 'chat'], 'flisk-code-site': ['code', 'code'], 'flisk-connectors': ['connectors', 'connectors'], 'flisk-control-site': ['control', 'control'],
  'flisk-demo': ['demo', 'flisk-demo-worker'], 'flisk-discord-bot-trigger': ['discord-bot', 'flisk-cli'], 'flisk-founder': ['founder', 'founder'],
  'flisk-founder-short': ['founder-short', 'founder'], 'flisk-games': ['games', 'games'], 'flisk-grow': ['grow', 'grow'], 'flisk-inference': ['inference', 'flisk-inference'],
  'flisk-jobs': ['jobs', 'jobs'], 'flisk-learn': ['learn', 'learn'], 'flisk-library': ['library', 'library'], 'flisk-login': ['login', 'login'], 'flisk-maps': ['maps', 'maps'],
  'flisk-pages-mcp': ['pages-mcp', 'pages'], 'flisk-platform': ['platform', 'platform'], 'flisk-ranker': ['ranker', 'ranker'], 'flisk-search': ['search', 'search'],
  'flisk-si-edge': ['edge', 'flisk.si'], 'flisk-tools': ['tools', 'flisk-tools'], 'flisk-traces': ['traces', 'traces'], 'flisk-translate': ['translate', 'translate'],
  'flisk-videos': ['videos', 'videos'], 'fliskos-site': ['os', 'fliskos'], gardener: ['gardener', 'gardener'], 'helpdock-paused': ['helpdock', 'helpdock'], host: ['host', 'host'],
  'link-preview': ['link-preview', 'link-preview'], 'mail-score': ['mail-score', 'mail-score'], 'pages-publish': ['pages-publish', 'pages'], 'pin-check': ['pin-check', 'pin-check'],
  'readme-diagram': ['readme-diagram', 'readme-diagram'], 'readme-score': ['readme-score', 'readme-score'], 'real-package': ['real-package', 'real-package'],
  'run-my-agents': ['run-my-agents', 'run-my-agents'], voto: ['voto', 'voto'],
};
const OTHERS_APPS = new Set(['flisk-ship']);
export const serviceIsOurs = (service) => /^[a-z][a-z0-9-]{1,39}$/.test(service) && !OTHERS_APPS.has(service);
export const appOf = (service) => (Object.hasOwn(WORKERS, service) ? WORKERS[service][0] : service);
const BY_APP = Object.fromEntries(Object.values(WORKERS).map(([app, repo]) => [app, `flisk-sh/${repo}`]));
