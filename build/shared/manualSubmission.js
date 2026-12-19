"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.serializeManualSubmission = void 0;
const perf_hooks_1 = require("perf_hooks");
const pending = new WeakMap();
// SQLite has one writer. A burst of manual submissions otherwise opens a
// connection per request and repeatedly competes with dispatch/settlement.
// Wait before opening the transaction; acknowledgement still follows commit.
function serializeManualSubmission(database, submit) {
    var _a;
    if (!database || typeof database !== 'object')
        throw new TypeError('Submission writes require a database owner');
    const queuedAt = perf_hooks_1.performance.now();
    const previous = (_a = pending.get(database)) !== null && _a !== void 0 ? _a : Promise.resolve();
    const start = () => {
        // Match the existing SQLite retry budget before opening another writer.
        // A persistent external lock must not turn one burst into minutes of retries.
        if (perf_hooks_1.performance.now() - queuedAt >= 15000)
            throw Object.assign(new Error('Manual submission queue wait exceeded'), {
                status: 503,
            });
        return submit();
    };
    const result = previous.then(start, start);
    pending.set(database, result);
    const cleanup = () => {
        if (pending.get(database) === result)
            pending.delete(database);
    };
    void result.then(cleanup, cleanup);
    return result;
}
exports.serializeManualSubmission = serializeManualSubmission;
//# sourceMappingURL=manualSubmission.js.map