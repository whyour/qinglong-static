"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const p_queue_cjs_1 = __importDefault(require("p-queue-cjs"));
const os_1 = __importDefault(require("os"));
const queueDiagnostics_1 = require("../queries/queueDiagnostics");
const cronWaitQueue_1 = require("./cronWaitQueue");
const system_1 = require("../../data/system");
const logger_1 = __importDefault(require("../../loaders/logger"));
const i18n_1 = require("../../shared/i18n");
const config_1 = __importDefault(require("../../config"));
const grpc_js_1 = require("@grpc/grpc-js");
const api_1 = require("../../protos/api");
const grpcCerts_1 = require("../../config/grpcCerts");
const globalCronBudget_1 = require("./globalCronBudget");
// One scheduler/manual queue owner per process; services and execution share it.
class CronLimit {
    get client() {
        if (!this._client) {
            const tlsConfig = (0, grpcCerts_1.getGrpcCerts)();
            const creds = tlsConfig
                ? grpc_js_1.credentials.createSsl(Buffer.from(tlsConfig.caCert), Buffer.from(tlsConfig.clientKey), Buffer.from(tlsConfig.clientCert))
                : grpc_js_1.credentials.createInsecure();
            this._client = new api_1.ApiClient(`localhost:${config_1.default.grpcPort}`, creds, {
                'grpc.enable_http_proxy': 0,
            });
        }
        return this._client;
    }
    get cronLimitActiveCount() {
        return this.cronLimit.pending;
    }
    get cronLimitPendingCount() {
        return this.cronLimit.size;
    }
    constructor() {
        this.queuedCrons = new Map();
        this.repeatCronNotifyMap = new Map();
        this.warnSampling = (error) => logger_1.default.warn('[queue] Could not save occupancy: %s', error.message);
        this.scheduledOccupants = new queueDiagnostics_1.QueueOccupants('scheduled', () => this.cronLimit.concurrency, this.warnSampling);
        this.manualOccupants = new queueDiagnostics_1.QueueOccupants('manual', () => this.manualCronoLimit.concurrency, this.warnSampling);
        this.cronLimit = new p_queue_cjs_1.default({
            queueClass: cronWaitQueue_1.CronWaitQueue,
            concurrency: Math.max(os_1.default.cpus().length, 4),
        });
        this.manualCronoLimit = new p_queue_cjs_1.default({
            concurrency: Math.max(os_1.default.cpus().length, 4),
        });
        this._client = null;
        this.setCustomLimit();
        this.handleEvents();
    }
    handleEvents() {
        this.cronLimit.on('add', () => {
            logger_1.default.info((0, i18n_1.t)('[schedule][任务加入队列] 运行中任务数: %s, 等待中任务数: %s'), this.cronLimitActiveCount, this.cronLimitPendingCount);
        });
        this.cronLimit.on('active', () => {
            logger_1.default.info((0, i18n_1.t)('[schedule][开始处理任务] 运行中任务数: %s, 等待中任务数: %s'), this.cronLimitActiveCount + 1, this.cronLimitPendingCount);
        });
        this.cronLimit.on('completed', (param) => {
            logger_1.default.info((0, i18n_1.t)('[schedule][任务处理成功] 参数 %s'), JSON.stringify(param));
        });
        this.cronLimit.on('error', (error) => {
            logger_1.default.error((0, i18n_1.t)('[schedule][任务处理错误] 参数 %s'), JSON.stringify(error));
        });
        this.cronLimit.on('next', () => {
            logger_1.default.info((0, i18n_1.t)('[schedule][任务处理结束] 运行中任务数: %s, 等待中任务数: %s'), this.cronLimitActiveCount, this.cronLimitPendingCount);
        });
        this.cronLimit.on('idle', () => {
            logger_1.default.info((0, i18n_1.t)(`[schedule][任务队列] 空闲中...`));
        });
    }
    removeQueuedCron(id, completed) {
        if (this.queuedCrons.has(id)) {
            const runs = this.queuedCrons.get(id);
            if (runs && runs.length > 0) {
                const remaining = completed
                    ? runs.filter((run) => run !== completed)
                    : runs.slice(0, -1);
                if (remaining.length)
                    this.queuedCrons.set(id, remaining);
                else
                    this.queuedCrons.delete(id);
            }
        }
    }
    get cronConcurrency() {
        return this.manualCronoLimit.concurrency;
    }
    async setCustomLimit(limit) {
        var _a;
        if (limit) {
            this.cronLimit.concurrency = limit;
            this.manualCronoLimit.concurrency = limit;
            this.scheduledOccupants.refresh();
            this.manualOccupants.refresh();
            return;
        }
        await system_1.SystemModel.sync();
        const doc = await system_1.SystemModel.findOne({
            where: { type: system_1.AuthDataType.systemConfig },
        });
        if ((_a = doc === null || doc === void 0 ? void 0 : doc.info) === null || _a === void 0 ? void 0 : _a.cronConcurrency) {
            await this.setCustomLimit(doc.info.cronConcurrency);
        }
    }
    async runWithCronLimit(cron, fn, options, isCurrent = () => true, onPending, waitingSignal, triggerId, db) {
        var _a;
        if (!isCurrent())
            return;
        fn.cron = cron;
        fn.isCurrent = isCurrent;
        // Invalidated snapshots must not consume the new revision's repeat budget.
        const runs = (_a = this.queuedCrons
            .get(cron.id)) === null || _a === void 0 ? void 0 : _a.filter((run) => { var _a; return ((_a = run.isCurrent) === null || _a === void 0 ? void 0 : _a.call(run)) !== false; });
        if (cron.skip_if_pending && (runs === null || runs === void 0 ? void 0 : runs.length)) {
            onPending === null || onPending === void 0 ? void 0 : onPending();
            return;
        }
        const result = (runs === null || runs === void 0 ? void 0 : runs.length) ? [...runs, fn] : [fn];
        const repeatTimes = this.repeatCronNotifyMap.get(cron.id) || 0;
        if ((result === null || result === void 0 ? void 0 : result.length) > 5) {
            if (repeatTimes < 3) {
                this.repeatCronNotifyMap.set(cron.id, repeatTimes + 1);
                this.client.systemNotify({
                    title: (0, i18n_1.t)('任务重复运行'),
                    content: (0, i18n_1.tf)('任务：%s，命令：%s，定时：%s，处于运行中的超过 %d 个，请检查定时设置', cron.name || '', cron.command || '', cron.schedule || '', 5),
                }, (err, res) => {
                    if (err) {
                        logger_1.default.error((0, i18n_1.t)('[schedule][任务重复运行] 通知失败 %s'), JSON.stringify(err));
                    }
                });
            }
            logger_1.default.warn((0, i18n_1.t)('[schedule][任务重复运行] 参数 %s'), JSON.stringify(cron));
            return;
        }
        this.queuedCrons.set(cron.id, result);
        const dispatch = (job) => {
            if (!waitingSignal)
                return this.cronLimit.add(job, options);
            return new Promise((resolve, reject) => {
                this.cronLimit
                    .add(job, Object.assign(Object.assign({}, options), { waitingSignal, onRemoved: () => {
                        this.scheduledOccupants.forget(triggerId);
                        resolve();
                    } }))
                    .then(resolve, reject);
            });
        };
        const run = this.trackAdmission(this.scheduledOccupants, fn, { id: triggerId, name: cron.name || cron.id }, db, isCurrent, waitingSignal, triggerId && db ? dispatch : undefined);
        // Durable requests are scheduled together by the global budget. A local
        // FIFO in front of it hides short jobs behind long-running tasks.
        if (triggerId && db)
            return run();
        return dispatch(run);
    }
    trackAdmission(pool, fn, occupant, db, current, signal, dispatch, dequeue) {
        // Durable wait diagnostics come from the shared budget, before local
        // dispatch. Local occupancy cannot see other workers or a fresh batch.
        const tracked = pool.track(fn, occupant, db, dequeue);
        return async () => {
            try {
                return occupant.id && db
                    ? await (0, globalCronBudget_1.globalCronBudget)(db).run(occupant.id, () => (dispatch ? dispatch(tracked) : tracked()), current, signal)
                    : await tracked();
            }
            finally {
                pool.forget(occupant.id);
            }
        };
    }
    async manualRunWithCronLimit(fn, options, occupant = { name: '—' }, db, dequeue) {
        const run = this.trackAdmission(this.manualOccupants, fn, occupant, db, undefined, undefined, occupant.id && db
            ? (job) => this.manualCronoLimit.add(job, options)
            : undefined, dequeue);
        return occupant.id && db ? run() : this.manualCronoLimit.add(run, options);
    }
}
exports.default = new CronLimit();
//# sourceMappingURL=cronLimit.js.map