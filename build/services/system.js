"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const notificationAudit_1 = require("../shared/notificationAudit");
const cross_spawn_1 = require("cross-spawn");
const child_process_1 = require("child_process");
const util_1 = require("util");
const shellQuote_1 = require("../shared/shellQuote");
const fs_1 = __importDefault(require("fs"));
const undici_1 = require("undici");
const path_1 = __importDefault(require("path"));
const typedi_1 = require("typedi");
const winston_1 = __importDefault(require("winston"));
const config_1 = __importDefault(require("../config"));
const const_1 = require("../config/const");
const util_2 = require("../config/util");
const dependence_1 = require("../data/dependence");
const system_1 = require("../data/system");
const cronLimit_1 = __importDefault(require("../cron/execution/cronLimit"));
const client_1 = __importDefault(require("../schedule/client"));
const schedulerMutationLock_1 = require("../cron/scheduling/schedulerMutationLock");
const notify_1 = __importDefault(require("./notify"));
const schedule_1 = __importDefault(require("./schedule"));
const sock_1 = __importDefault(require("./sock"));
const os_1 = __importDefault(require("os"));
const dayjs_1 = __importDefault(require("dayjs"));
const i18n_1 = require("../shared/i18n");
const util_3 = require("../config/util");
let SystemService = class SystemService {
    constructor(logger, scheduleService, sockService) {
        this.logger = logger;
        this.scheduleService = scheduleService;
        this.sockService = sockService;
    }
    get cronConcurrency() {
        return cronLimit_1.default.cronConcurrency;
    }
    async getSystemConfig() {
        var _a;
        const doc = await this.getDb({ type: system_1.AuthDataType.systemConfig });
        return Object.assign(Object.assign({}, doc), { info: Object.assign(Object.assign({}, doc.info), { timezone: ((_a = doc.info) === null || _a === void 0 ? void 0 : _a.timezone) || 'Asia/Shanghai' }) });
    }
    async updateAuthDb(payload) {
        const { id } = payload, others = __rest(payload, ["id"]);
        await system_1.SystemModel.update(others, { where: { id } });
        const doc = await this.getDb({ id });
        return doc;
    }
    async getDb(query) {
        const doc = await system_1.SystemModel.findOne({ where: query });
        if (!doc) {
            throw new Error(`System ${JSON.stringify(query)} not found`);
        }
        return doc.get({ plain: true });
    }
    async updateNotificationMode(notificationInfo) {
        const code = Math.random().toString().slice(-6);
        const isSuccess = await this.notificationService.testNotify(notificationInfo, (0, i18n_1.t)('青龙'), (0, i18n_1.t)('【蛟龙】测试通知 https://t.me/jiao_long'));
        if (isSuccess) {
            const result = await this.updateAuthDb({
                type: system_1.AuthDataType.notification,
                info: Object.assign({}, notificationInfo),
            });
            return { code: 200, data: Object.assign(Object.assign({}, result), { code }) };
        }
        else {
            return { code: 400, message: (0, i18n_1.t)('通知发送失败，请检查参数') };
        }
    }
    async updateLogRemoveFrequency(info) {
        var _a;
        const oDoc = await this.getSystemConfig();
        const result = await this.updateAuthDb(Object.assign(Object.assign({}, oDoc), { info: Object.assign(Object.assign({}, oDoc.info), info) }));
        const cron = {
            id: result.id,
            name: (0, i18n_1.t)('删除日志'),
            command: `ql rmlog ${info.logRemoveFrequency}`,
            runOrigin: 'system',
        };
        if ((_a = oDoc.info) === null || _a === void 0 ? void 0 : _a.logRemoveFrequency) {
            await this.scheduleService.cancelIntervalTask(cron);
        }
        if (info.logRemoveFrequency && info.logRemoveFrequency > 0) {
            this.scheduleService.createIntervalTask(cron, {
                days: info.logRemoveFrequency,
            }, true);
        }
        return { code: 200, data: info };
    }
    async updateCronConcurrency(info) {
        var _a;
        const limit = (_a = info.cronConcurrency) !== null && _a !== void 0 ? _a : 0;
        if (!Number.isInteger(limit) || limit < 0 || limit > 2147483647) {
            throw Object.assign(new Error((0, i18n_1.t)('参数错误')), { status: 400 });
        }
        return (0, schedulerMutationLock_1.withSchedulerMutation)(async () => {
            const oDoc = await this.getSystemConfig();
            await this.updateAuthDb(Object.assign(Object.assign({}, oDoc), { info: Object.assign(Object.assign(Object.assign({}, oDoc.info), info), { cronConcurrency: limit }) }));
            await cronLimit_1.default.setCustomLimit(limit || Math.max(os_1.default.cpus().length, 4));
            await client_1.default.setConcurrency(limit);
            return { code: 200, data: info };
        });
    }
    async restoreCronConcurrency() {
        await (0, schedulerMutationLock_1.withSchedulerMutation)(async () => {
            var _a, _b;
            const doc = await this.getSystemConfig();
            const limit = (_b = (_a = doc.info) === null || _a === void 0 ? void 0 : _a.cronConcurrency) !== null && _b !== void 0 ? _b : 0;
            await cronLimit_1.default.setCustomLimit(limit || Math.max(os_1.default.cpus().length, 4));
            await client_1.default.setConcurrency(limit);
        });
    }
    async updateDependenceProxy(info) {
        const oDoc = await this.getSystemConfig();
        await this.updateAuthDb(Object.assign(Object.assign({}, oDoc), { info: Object.assign(Object.assign({}, oDoc.info), info) }));
        if (info.dependenceProxy) {
            await fs_1.default.promises.writeFile(config_1.default.dependenceProxyFile, `export http_proxy=${(0, shellQuote_1.shellQuote)(info.dependenceProxy)}\nexport https_proxy=${(0, shellQuote_1.shellQuote)(info.dependenceProxy)}`);
        }
        else {
            await fs_1.default.promises.rm(config_1.default.dependenceProxyFile);
        }
        return { code: 200, data: info };
    }
    async updateNodeMirror(info, res) {
        const oDoc = await this.getSystemConfig();
        await this.updateAuthDb(Object.assign(Object.assign({}, oDoc), { info: Object.assign(Object.assign({}, oDoc.info), info) }));
        let cmd = 'pnpm config delete registry';
        if (info.nodeMirror) {
            cmd = `pnpm config set registry ${(0, shellQuote_1.shellQuote)(info.nodeMirror)}`;
        }
        let command = `cd && ${cmd}`;
        const docs = await dependence_1.DependenceModel.findAll({
            where: {
                type: dependence_1.DependenceTypes.nodejs,
                status: dependence_1.DependenceStatus.installed,
            },
        });
        if (docs.length > 0) {
            command += ` && pnpm i -g`;
        }
        this.scheduleService.runTask(command, {
            onStart: async (cp) => {
                res === null || res === void 0 ? void 0 : res.setHeader('QL-Task-Pid', `${cp.pid}`);
                res === null || res === void 0 ? void 0 : res.end();
            },
            onEnd: async () => {
                this.sockService.sendMessage({
                    type: 'updateNodeMirror',
                    message: 'update node mirror end',
                    status: 'completed',
                });
            },
            onError: async (message) => {
                this.sockService.sendMessage({ type: 'updateNodeMirror', message });
            },
            onLog: async (message) => {
                this.sockService.sendMessage({ type: 'updateNodeMirror', message });
            },
        }, {
            command,
            id: 'update-node-mirror',
            runOrigin: 'system',
        });
    }
    async updatePythonMirror(info) {
        const oDoc = await this.getSystemConfig();
        await this.updateAuthDb(Object.assign(Object.assign({}, oDoc), { info: Object.assign(Object.assign({}, oDoc.info), info) }));
        let cmd = 'pip config unset global.index-url';
        if (info.pythonMirror) {
            cmd = `pip3 config set global.index-url ${(0, shellQuote_1.shellQuote)(info.pythonMirror)}`;
        }
        await (0, util_2.promiseExec)(cmd);
        return { code: 200, data: info };
    }
    async updateLinuxMirror(info, res, onEnd) {
        const oDoc = await this.getSystemConfig();
        if (os_1.default.platform() !== 'linux') {
            return;
        }
        const command = await (0, util_3.updateLinuxMirrorFile)(info.linuxMirror || '');
        this.scheduleService.runTask(command, {
            onStart: async (cp) => {
                res === null || res === void 0 ? void 0 : res.setHeader('QL-Task-Pid', `${cp.pid}`);
                res === null || res === void 0 ? void 0 : res.end();
            },
            onEnd: async (cp) => {
                this.sockService.sendMessage({
                    type: 'updateLinuxMirror',
                    message: 'update linux mirror end',
                    status: 'completed',
                });
                onEnd === null || onEnd === void 0 ? void 0 : onEnd();
                // Tools such as sudo and apt may write warnings to stderr on success.
                if ((cp === null || cp === void 0 ? void 0 : cp.exitCode) === 0 && cp.signalCode === null) {
                    await this.updateAuthDb(Object.assign(Object.assign({}, oDoc), { info: Object.assign(Object.assign({}, oDoc.info), info) }));
                }
            },
            onError: async (message) => {
                this.sockService.sendMessage({ type: 'updateLinuxMirror', message });
            },
            onLog: async (message) => {
                this.sockService.sendMessage({ type: 'updateLinuxMirror', message });
            },
        }, {
            command,
            id: 'update-linux-mirror',
            runOrigin: 'system',
        });
    }
    async checkUpdate() {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 15000);
        try {
            const currentVersionContent = await (0, util_2.parseVersion)(config_1.default.versionFile);
            const { body, statusCode } = await (0, undici_1.request)(`${config_1.default.lastVersionFile}?t=${Date.now()}`, { signal: controller.signal });
            const text = await body.text();
            if (statusCode !== 200)
                throw new Error('Version request failed');
            const lastVersionContent = (0, util_2.parseContentVersion)(text);
            if (!lastVersionContent ||
                typeof lastVersionContent.version !== 'string' ||
                !/^\d+\.\d+\.\d+$/.test(lastVersionContent.version)) {
                throw new Error('Invalid version response');
            }
            return {
                code: 200,
                data: {
                    hasNewVersion: this.checkHasNewVersion(currentVersionContent.version, lastVersionContent.version),
                    lastVersion: lastVersionContent.version,
                    lastLog: lastVersionContent.changeLog,
                    lastLogLink: lastVersionContent.changeLogLink,
                },
            };
        }
        catch (error) {
            return {
                code: 400,
                message: (0, i18n_1.t)('检查更新失败，请检查网络后重试'),
            };
        }
        finally {
            clearTimeout(timeout);
        }
    }
    checkHasNewVersion(curVersion, lastVersion) {
        const curArr = curVersion.split('.').map((x) => parseInt(x, 10));
        const lastArr = lastVersion.split('.').map((x) => parseInt(x, 10));
        if (curArr[0] < lastArr[0]) {
            return true;
        }
        if (curArr[0] === lastArr[0] && curArr[1] < lastArr[1]) {
            return true;
        }
        if (curArr[0] === lastArr[0] &&
            curArr[1] === lastArr[1] &&
            curArr[2] < lastArr[2]) {
            return true;
        }
        return false;
    }
    async updateSystem() {
        return this.startUpgradeJob('download');
    }
    upgradeJobs() {
        return require(path_1.default.join(config_1.default.rootPath, 'cli/src/internal/maintenance/panelUpgrade.cjs'));
    }
    async getUpgradeStatus() {
        return {
            code: 200,
            data: await this.upgradeJobs().getStatus(config_1.default.tmpPath),
        };
    }
    async startUpgradeJob(action) {
        try {
            const data = await this.upgradeJobs().startJob({
                root: config_1.default.rootPath,
                tmp: config_1.default.tmpPath,
                env: Object.assign(Object.assign({}, process.env), { dir_data: config_1.default.dataPath, dir_config: config_1.default.configPath, QlPort: String(config_1.default.port), QlBaseUrl: config_1.default.baseUrl }),
            }, action);
            return { code: 200, data };
        }
        catch (error) {
            this.logger.error('[upgrade] %s', error.message);
            return { code: 400, message: (0, i18n_1.t)('升级任务启动失败，请检查日志后重试') };
        }
    }
    async reloadSystem(target) {
        if (target && !['system', 'data'].includes(target)) {
            return { code: 400, message: (0, i18n_1.t)('参数错误') };
        }
        if (target === 'system')
            return this.startUpgradeJob('apply');
        const cmd = `real_time=true ql reload ${(0, shellQuote_1.shellQuote)(target || '')}`;
        const cp = (0, cross_spawn_1.spawn)(cmd, {
            shell: '/bin/bash',
            detached: true,
            stdio: 'ignore',
        });
        cp.unref();
        setTimeout(() => {
            process.exit(0);
        });
        return { code: 200 };
    }
    async notify({ title, content, notificationInfo, }) {
        const typeString = typeof (notificationInfo === null || notificationInfo === void 0 ? void 0 : notificationInfo.type) === 'number'
            ? const_1.NotificationModeStringMap[notificationInfo.type]
            : undefined;
        if (notificationInfo && typeString) {
            notificationInfo.type = typeString;
        }
        const isSuccess = await this.notificationService.notify(title, content, notificationInfo);
        if (isSuccess) {
            return { code: 200, message: (0, i18n_1.t)('通知发送成功') };
        }
        else {
            return { code: 400, message: (0, i18n_1.t)('通知发送失败，请检查系统设置/通知配置') };
        }
    }
    async recordNotifyLog(info) {
        await (0, notificationAudit_1.persistNotificationAudit)(info);
    }
    async getNotifyLog() {
        const docs = await system_1.SystemModel.findAll({
            where: { type: system_1.AuthDataType.notifyLog },
            order: [['id', 'DESC']],
            limit: 200,
        });
        return docs.map((x) => (Object.assign(Object.assign({}, x.info), { id: x.id })));
    }
    async run({ command, logPath }, callback) {
        if (!command.startsWith(const_1.TASK_COMMAND)) {
            command = `${const_1.TASK_COMMAND} ${command}`;
        }
        const logPathPrefix = logPath ? `real_log_path=${logPath}` : '';
        this.scheduleService.runTask(`${logPathPrefix} real_time=true ${command}`, callback, {
            command,
            id: command.replace(/ /g, '-'),
            runOrigin: 'system',
        });
    }
    async stop({ command, pid }) {
        if (!pid && !command) {
            return { code: 400, message: (0, i18n_1.t)('参数错误') };
        }
        if (pid) {
            await (0, util_2.killTask)(pid);
            return { code: 200 };
        }
        if (!command.startsWith(const_1.TASK_COMMAND)) {
            command = `${const_1.TASK_COMMAND} ${command}`;
        }
        const _pid = await (0, util_2.getPid)(command);
        if (_pid) {
            await (0, util_2.killTask)(_pid);
            return { code: 200 };
        }
        else {
            return { code: 400, message: (0, i18n_1.t)('任务未找到') };
        }
    }
    async exportData(res, type) {
        try {
            let dataDirs = ['db', 'upload'];
            if (type && type.length) {
                dataDirs = dataDirs.concat(type.filter((x) => x !== 'base'));
            }
            const allowed = new Set([
                'db',
                'upload',
                'config',
                'scripts',
                'log',
                'deps',
                'syslog',
                'dep_cache',
                'raw',
                'repo',
                'ssh.d',
                'script-history',
            ]);
            if (dataDirs.some((dir) => !allowed.has(dir))) {
                return res.status(400).send({ code: 400, message: (0, i18n_1.t)('参数错误') });
            }
            if (dataDirs.includes('scripts'))
                dataDirs.push('script-history');
            // History is created lazily; old/fresh installations must still export.
            if (!fs_1.default.existsSync(path_1.default.join(config_1.default.dataPath, 'script-history'))) {
                dataDirs = dataDirs.filter((dir) => dir !== 'script-history');
            }
            const dataPaths = [...new Set(dataDirs)].map((dir) => `data/${dir}`);
            await (0, util_1.promisify)(child_process_1.execFile)('tar', ['-zcf', config_1.default.dataTgzFile, '--', ...dataPaths], {
                cwd: path_1.default.dirname(config_1.default.dataPath),
            });
            res.download(config_1.default.dataTgzFile);
        }
        catch (error) {
            return res.send({ code: 400, message: error.message });
        }
    }
    async importData() {
        try {
            await (0, util_2.promiseExec)(`rm -rf ${path_1.default.join(config_1.default.tmpPath, 'data')}`);
            const res = await (0, util_2.promiseExec)(`cd ${config_1.default.tmpPath} && tar -zxvf ${config_1.default.dataTgzFile}`);
            return { code: 200, data: res };
        }
        catch (error) {
            return { code: 400, message: error.message };
        }
    }
    async getSystemLog(res, query) {
        const startTime = (0, dayjs_1.default)(query.startTime || undefined)
            .startOf('d')
            .valueOf();
        const endTime = (0, dayjs_1.default)(query.endTime || undefined)
            .endOf('d')
            .valueOf();
        const result = await (0, util_2.readDirs)(config_1.default.systemLogPath, config_1.default.systemLogPath);
        const logs = result
            .reverse()
            .filter((x) => x.title.endsWith('.log'))
            .filter((x) => x.createTime >= startTime && x.createTime <= endTime);
        const limit = Math.min(Math.max(Number(query.limit) || 1024 * 1024, 1), 1024 * 1024);
        const total = logs.reduce((size, log) => size + (log.size || 0), 0);
        let remaining = limit;
        const selected = [];
        for (let index = logs.length - 1; index >= 0 && remaining > 0; index--) {
            const log = logs[index];
            const size = log.size || 0;
            const length = Math.min(size, remaining);
            if (length > 0) {
                selected.unshift(Object.assign(Object.assign({}, log), { start: size - length, length }));
                remaining -= length;
            }
        }
        if (res.destroyed || res.writableEnded)
            return;
        const contentLength = selected.reduce((size, log) => size + log.length, 0);
        res.set({
            'Content-Length': contentLength,
            'X-QL-Log-Total': total,
            'X-QL-Log-Truncated': total > contentLength ? 'true' : 'false',
        });
        let activeStream;
        // pipe() pauses on disconnect but leaves the source file descriptor open.
        res.once('close', () => activeStream === null || activeStream === void 0 ? void 0 : activeStream.destroy());
        (function sendFiles(res, fileNames) {
            if (res.destroyed || res.writableEnded)
                return;
            if (fileNames.length === 0) {
                res.end();
                return;
            }
            const currentLog = fileNames.shift();
            if (currentLog) {
                const currentFileStream = fs_1.default.createReadStream(path_1.default.join(config_1.default.systemLogPath, currentLog.title), {
                    start: currentLog.start,
                    end: currentLog.start + currentLog.length - 1,
                });
                activeStream = currentFileStream;
                currentFileStream.on('end', () => {
                    sendFiles(res, fileNames);
                });
                // A log rotated or removed after the directory listing makes the
                // stream emit 'error'; without a listener that throws and exits the
                // process. Abort this response instead.
                currentFileStream.on('error', (error) => {
                    res.destroy(error);
                });
                currentFileStream.pipe(res, { end: false });
            }
        })(res, selected);
    }
    async deleteSystemLog() {
        const result = await (0, util_2.readDirs)(config_1.default.systemLogPath, config_1.default.systemLogPath);
        const logs = result.reverse().filter((x) => x.title.endsWith('.log'));
        for (const log of logs) {
            // All workers keep append handles open; unlinking strands future writes
            // in a deleted inode until rotation. Preserve the file while clearing it.
            const file = await fs_1.default.promises.open(path_1.default.join(config_1.default.systemLogPath, log.title), fs_1.default.constants.O_WRONLY | fs_1.default.constants.O_NOFOLLOW);
            try {
                await file.truncate(0);
            }
            finally {
                await file.close();
            }
        }
    }
    async updateTimezone(info) {
        if (!info.timezone) {
            info.timezone = 'Asia/Shanghai';
        }
        const oDoc = await this.getSystemConfig();
        await this.updateAuthDb(Object.assign(Object.assign({}, oDoc), { info: Object.assign(Object.assign({}, oDoc.info), info) }));
        const success = await (0, util_2.setSystemTimezone)(info.timezone);
        if (success) {
            return { code: 200, data: info };
        }
        else {
            return { code: 400, message: (0, i18n_1.t)('设置时区失败') };
        }
    }
    async updateLanguage(info) {
        const oDoc = await this.getSystemConfig();
        const lang = info.lang || 'zh';
        await this.updateAuthDb(Object.assign(Object.assign({}, oDoc), { info: Object.assign(Object.assign({}, oDoc.info), { lang }) }));
        // Write to standalone lang_env.sh, sourced by shell scripts
        try {
            await fs_1.default.promises.writeFile(config_1.default.langEnvFile, `export QL_LANG=${(0, shellQuote_1.shellQuote)(lang)}\n`);
        }
        catch (error) {
            this.logger.error(`Failed to write lang_env.sh: ${error}`);
        }
        (0, i18n_1.setLang)(lang);
        return { code: 200, data: { lang } };
    }
    async updatePanelTitle(info) {
        var _a;
        const oDoc = await this.getSystemConfig();
        const panelTitle = ((_a = info.panelTitle) === null || _a === void 0 ? void 0 : _a.trim()) || '';
        await this.updateAuthDb(Object.assign(Object.assign({}, oDoc), { info: Object.assign(Object.assign({}, oDoc.info), { panelTitle }) }));
        return { code: 200, data: { panelTitle } };
    }
    async updateGlobalSshKey(info) {
        const oDoc = await this.getSystemConfig();
        const result = await this.updateAuthDb(Object.assign(Object.assign({}, oDoc), { info: Object.assign(Object.assign({}, oDoc.info), info) }));
        // Apply the global SSH key
        const SshKeyService = require('./sshKey').default;
        const Container = require('typedi').Container;
        const sshKeyService = Container.get(SshKeyService);
        if (info.globalSshKey) {
            await sshKeyService.addGlobalSSHKey(info.globalSshKey, 'global');
        }
        else {
            await sshKeyService.removeGlobalSSHKey('global');
        }
        return { code: 200, data: result };
    }
    async cleanDependence(type) {
        if (!type || !['node', 'python3'].includes(type)) {
            return { code: 400, message: (0, i18n_1.t)('参数错误') };
        }
        const finalPath = path_1.default.join(config_1.default.dependenceCachePath, type);
        await fs_1.default.promises.rm(finalPath, { recursive: true, force: true });
        await dependence_1.DependenceModel.update({ status: dependence_1.DependenceStatus.installFailed }, {
            where: {
                type: type === 'node' ? dependence_1.DependenceTypes.nodejs : dependence_1.DependenceTypes.python3,
                status: dependence_1.DependenceStatus.installed,
            },
        });
        return { code: 200 };
    }
};
__decorate([
    (0, typedi_1.Inject)((type) => notify_1.default),
    __metadata("design:type", notify_1.default)
], SystemService.prototype, "notificationService", void 0);
SystemService = __decorate([
    (0, typedi_1.Service)(),
    __param(0, (0, typedi_1.Inject)('logger')),
    __metadata("design:paramtypes", [winston_1.default.Logger, schedule_1.default,
        sock_1.default])
], SystemService);
exports.default = SystemService;
//# sourceMappingURL=system.js.map