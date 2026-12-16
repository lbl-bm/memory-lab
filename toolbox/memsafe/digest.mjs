// Original JSON digest from 3049bd1:src/experiment/protocol.mjs.
// The current controlled-node protocol no longer exports it.
import { sha256 } from '../../src/heap-identity.mjs';
export const digest = data => sha256(JSON.stringify(data));
