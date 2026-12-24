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
  return Object.hasOwn(REPOS, app) ? REPOS[app] : null;
}
