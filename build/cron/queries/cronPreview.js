"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.withNextRun = exports.previewSchedule = void 0;
const cronScheduler_1 = require("../scheduling/cronScheduler");
const cache = new Map();
function previewSchedule(schedule, count, now) {
    const key = JSON.stringify([
        Intl.DateTimeFormat().resolvedOptions().timeZone,
        schedule,
    ]);
    const cached = cache.get(key);
    if (cached && now >= cached.after) {
        const future = cached.times.filter((time) => time > now);
        if (future.length >= count)
            return future.slice(0, count);
    }
    const times = (0, cronScheduler_1.upcomingSlots)(schedule, now, count);
    if (cache.size >= 512)
        cache.delete(cache.keys().next().value);
    cache.set(key, { after: now, times });
    return times;
}
exports.previewSchedule = previewSchedule;
function withNextRun(cron) {
    // SQLite projections can expose JSON text. Normalize the response without changing the stored row.
    let extra = cron.extra_schedules;
    if (typeof extra === 'string') {
        try {
            extra = JSON.parse(extra);
        }
        catch (_a) {
            extra = [];
        }
    }
    if (cron.extra_schedules != null) {
        if (!Array.isArray(extra))
            extra = [];
        else if (extra.some((rule) => typeof (rule === null || rule === void 0 ? void 0 : rule.schedule) !== 'string')) {
            extra = extra.filter((rule) => typeof (rule === null || rule === void 0 ? void 0 : rule.schedule) === 'string');
        }
        if (extra !== cron.extra_schedules) {
            cron = Object.assign(Object.assign({}, cron), { extra_schedules: extra });
        }
    }
    let nextRunTime = null;
    if (cron.schedule &&
        !cron.isDisabled &&
        cron.saved !== false &&
        !cron.schedule.startsWith('@once') &&
        !cron.schedule.startsWith('@boot')) {
        try {
            const now = Date.now();
            nextRunTime = Math.min(...[
                cron.schedule,
                ...(cron.extra_schedules || []).map((x) => x.schedule),
            ].map((rule) => previewSchedule(rule, 1, now)[0]));
        }
        catch (_b) {
            // Legacy invalid rows remain visible and editable.
        }
    }
    return Object.assign(Object.assign({}, cron), { nextRunTime });
}
exports.withNextRun = withNextRun;
//# sourceMappingURL=cronPreview.js.map