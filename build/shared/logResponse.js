"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.readCronLogResponse = exports.sendCronLog = void 0;
const perf_hooks_1 = require("perf_hooks");
const string_decoder_1 = require("string_decoder");
const MAX_RETAINED_BYTES = 4 * 1024 * 1024;
const MAX_AGE_MS = 1000;
let cached;
let expiry;
// Cache encoding, not file reads: the caller reads and authorizes every request.
// Exact content and metadata comparison also covers equal-size log rewrites.
function sendCronLog(res, result) {
    const bytes = Buffer.isBuffer(result.content);
    const contentBytes = result.content.length * (bytes ? 1 : 2);
    const payload = {
        code: 200,
        data: result.content,
        logStatus: result.status,
        logPath: result.logPath,
        triggerId: result.triggerId,
        cursor: result.cursor,
        reset: result.reset,
        offset: result.offset,
        nextOffset: result.nextOffset,
        total: result.total,
        truncated: result.truncated,
    };
    if (result.content.length < 64 * 1024 ||
        contentBytes >= MAX_RETAINED_BYTES ||
        res.get('Content-Type') ||
        res.app.get('json replacer') !== undefined ||
        res.app.get('json spaces') !== undefined ||
        res.app.get('json escape'))
        return res.send(bytes ? Object.assign(Object.assign({}, payload), { data: result.content.toString('utf8') }) : payload);
    const metadata = JSON.stringify(Object.assign(Object.assign({}, payload), { data: '' }));
    const samePosition = (cached === null || cached === void 0 ? void 0 : cached.app) === res.app &&
        perf_hooks_1.performance.now() < cached.expires &&
        cached.metadata === metadata &&
        cached.length === result.content.length;
    let body;
    if (samePosition &&
        (cached === null || cached === void 0 ? void 0 : cached.body) &&
        (Buffer.isBuffer(result.content) && Buffer.isBuffer(cached.content)
            ? result.content.equals(cached.content)
            : cached.content === result.content)) {
        body = cached.body;
    }
    else {
        const admit = samePosition && !(cached === null || cached === void 0 ? void 0 : cached.body);
        clearTimeout(expiry);
        cached = undefined;
        expiry = undefined;
        body = Buffer.isBuffer(result.content)
            ? encodeLogBytes(result.content, metadata)
            : Buffer.from(JSON.stringify(payload));
        const retainedBytes = contentBytes + metadata.length * 2 + body.length;
        if (retainedBytes <= MAX_RETAINED_BYTES) {
            cached = Object.assign(Object.assign({ app: res.app, metadata, length: result.content.length }, (admit
                ? {
                    content: Buffer.isBuffer(result.content)
                        ? Buffer.from(result.content)
                        : result.content,
                    body,
                }
                : {})), { expires: perf_hooks_1.performance.now() + MAX_AGE_MS });
            // A hit never extends retention. Idle workers release the one cached entry.
            expiry = setTimeout(() => {
                cached = undefined;
                expiry = undefined;
            }, MAX_AGE_MS);
            expiry.unref();
        }
    }
    res.set('Content-Type', 'application/json; charset=utf-8');
    return res.send(body);
}
exports.sendCronLog = sendCronLog;
const MAX_ACTIVE_LOG_READS = 2;
let activeReads = 0;
const pendingReads = new Set();
// Bound allocation before reading, while retaining the ordinary Express send
// path. Socket backpressure must not hold a read slot or block other viewers.
function acquireLogRead(res) {
    return new Promise((resolve) => {
        const cancel = () => {
            pendingReads.delete(start);
            res.off('close', cancel);
            resolve(undefined);
        };
        const start = () => {
            pendingReads.delete(start);
            res.off('close', cancel);
            if (res.destroyed) {
                resolve(undefined);
                return;
            }
            activeReads++;
            resolve(() => {
                activeReads--;
                while (activeReads < MAX_ACTIVE_LOG_READS && pendingReads.size)
                    pendingReads.values().next().value();
            });
        };
        if (activeReads < MAX_ACTIVE_LOG_READS)
            start();
        else {
            pendingReads.add(start);
            res.once('close', cancel);
            if (res.destroyed)
                cancel();
        }
    });
}
async function readCronLogResponse(res, read) {
    const release = await acquireLogRead(res);
    if (!release)
        return;
    try {
        const result = await read();
        if (!res.destroyed)
            return sendCronLog(res, result);
    }
    finally {
        // An active read keeps its slot until it settles, even if the viewer closes.
        release();
    }
}
exports.readCronLogResponse = readCronLogResponse;
// Bound decoded/escaped strings instead of allocating a full UTF-16 log and a
// second full JSON string. StringDecoder preserves invalid and split UTF-8 behavior.
function encodeLogBytes(content, metadata) {
    const prefix = '{"code":200,"data":';
    const parts = [Buffer.from(prefix + '"')];
    const decoder = new string_decoder_1.StringDecoder('utf8');
    const append = (text) => {
        if (text)
            parts.push(Buffer.from(JSON.stringify(text).slice(1, -1)));
    };
    for (let offset = 0; offset < content.length; offset += 8192)
        append(decoder.write(content.subarray(offset, offset + 8192)));
    append(decoder.end());
    parts.push(Buffer.from(metadata.slice(prefix.length + 1)));
    return Buffer.concat(parts);
}
//# sourceMappingURL=logResponse.js.map