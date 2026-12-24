// The deployed entry. index.js holds the code, because its tests run where `cloudflare:workers` does not exist.
import { WorkerEntrypoint } from 'cloudflare:workers';
import worker, { report } from './index.js';

export default worker;

// What another Flisk Worker is bound to (entrypoint = "Intake"). It can only write a row; reading stays behind the sign-in.
export class Intake extends WorkerEntrypoint {
  report(event) {
    return report(this.env, this.ctx.props, event, this.ctx);
  }
}
