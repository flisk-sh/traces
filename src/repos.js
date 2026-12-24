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

export const repoOf = (app) => (Object.hasOwn(REPOS, app) ? REPOS[app] : null);
