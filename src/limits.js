// The free limits that are nobody's bug, and the status that a sentence names (docs/adr/0002). Pure: text in, a word out.

// The storage rows of the whole Cloudflare account ran out: every app that keeps something fails at once, and none of them has the bug.
const STORAGE = /\bExceeded allowed rows read or written in Durable Objects free tier\b/i;
// The same for the Durable Objects requests of the whole account: every app that counts or limits in one fails at once, and none has the bug.
const DO_REQUESTS = /\bExceeded allowed volume of requests in Durable Objects free tier\b/i;
// What Chat tells a person when the free models are taken or today's share is used up.
const FREE_AI = /^(?:failed: )?(?:The free AI is busy|Today's free AI is nearly used up)\b/i;
// Workers AI, or an app that stops at a share of its own, says that the day's free AI is used up ("4006: you have used up your daily free
// allocation of 10,000 neurons"). The sentence can stand anywhere, because an app writes the model's name before it.
const DAILY_AI = /\bdaily free allocation\b/i;
// One reason in Chat's list of what each model said ("wolf skipped: resting 2 more min; openrouter: ...").
const BUSY = /\bbusy\b|\bresting\b|\bkept for others\b|\btry again\b|\bHTTP (?:429|503)\b/i;
const onlyBusy = (reasons) => reasons.split(';').every((r) => BUSY.test(r));
const CUT = 200; // `detail` is stored up to here (validate in src/index.js)

export const LIMITS = {
  'storage-limit': 'The free storage of the whole Cloudflare account was used up for the day',
  'durable-requests': 'The free Durable Objects requests of the whole Cloudflare account were used up for the day',
  'free-ai': 'All free AI models were busy, or their share for the day was used up',
};

/**
 * What keeps a limit from running out again, where we know it: the pull request, and the time when the last errors of that day had ended.
 * One of our own jobs had read the storage of the whole account; now it stops at a share of its own.
 */
export const REPAIRS = { 'storage-limit': { pr: 'https://github.com/flisk-sh/gel/pull/731', since: '2026-12-27T01:00:00.000Z' } };

/**
 * The limit behind one row, or null. "every free model failed" is one only when each reason is known and is a busy model: the same sentence
 * once hid a prompt that was too long, and a limit is not sent to the one who fixes. A list that was cut may hide such a reason.
 */
export function limitOf({ kind, why, detail }) {
  if (STORAGE.test(why)) return 'storage-limit';
  if (DO_REQUESTS.test(why)) return 'durable-requests';
  if (FREE_AI.test(why) || DAILY_AI.test(why)) return 'free-ai';
  if (why === 'every free model failed') return detail && detail.length < CUT && onlyBusy(detail) ? 'free-ai' : null;
  return kind === 'rerouted' && onlyBusy(String(why)) ? 'free-ai' : null;
}

/** The HTTP status that a sentence names. The group's own text has <n> there, so 500 and 503 look the same without this. */
export const statusOf = (why) => /\b(?:failed with|HTTP|answered) (\d{3})\b/.exec(String(why ?? ''))?.[1] ?? null;
