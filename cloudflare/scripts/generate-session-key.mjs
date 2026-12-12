// Run privately on the owner's machine; paste only into Cloudflare's SESSION_KEY Secret.
// Never paste the result into chat or commit it to source.
import {randomBytes} from 'node:crypto';
process.stdout.write(randomBytes(32).toString('base64url')+'\n');
