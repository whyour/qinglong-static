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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const promises_1 = require("fs/promises");
const typedi_1 = require("typedi");
const config_1 = __importDefault(require("../config"));
const const_1 = require("../config/const");
const util_1 = require("../config/util");
const i18n_1 = require("../shared/i18n");
const undici_1 = require("undici");
const fileAccess_1 = require("../shared/fileAccess");
let ConfigService = class ConfigService {
    constructor() { }
    async getFile(filePath, res) {
        let content;
        if (!filePath || filePath.startsWith('data/scripts/')) {
            return res.send({ code: 403, message: (0, i18n_1.t)('文件无法访问') });
        }
        const resolved = (0, fileAccess_1.resolveFileAccess)(config_1.default.configPath, [filePath], config_1.default.blackFileList);
        if (!resolved) {
            return res.send({ code: 403, message: (0, i18n_1.t)('文件无法访问') });
        }
        if (filePath.startsWith('sample/')) {
            const controller = new AbortController();
            const timeout = setTimeout(() => controller.abort(), 5000);
            try {
                const upstream = await (0, undici_1.request)(`https://gitlab.com/whyour/qinglong/-/raw/master/${filePath}`, { signal: controller.signal });
                if (upstream.statusCode >= 200 && upstream.statusCode < 300) {
                    content = await upstream.body.text();
                }
                else {
                    await upstream.body.dump();
                }
            }
            catch (_a) {
                // The packaged comparison samples are also available when offline.
            }
            finally {
                clearTimeout(timeout);
            }
            if (content === undefined) {
                const sample = const_1.SAMPLE_FILES.find((entry) => entry.value === filePath);
                if (!sample) {
                    return res.status(404).send({ code: 404, message: (0, i18n_1.t)('文件不存在') });
                }
                const local = (0, fileAccess_1.resolveFileAccess)(config_1.default.samplePath, [sample.title], config_1.default.blackFileList);
                if (!local) {
                    return res
                        .status(403)
                        .send({ code: 403, message: (0, i18n_1.t)('文件无法访问') });
                }
                try {
                    content = await (0, promises_1.readFile)(local, 'utf8');
                }
                catch (error) {
                    if (error.code !== 'ENOENT')
                        throw error;
                    return res.status(404).send({ code: 404, message: (0, i18n_1.t)('文件不存在') });
                }
            }
        }
        else {
            content = await (0, util_1.getFileContentByName)(resolved);
        }
        res.send({ code: 200, data: content });
    }
};
ConfigService = __decorate([
    (0, typedi_1.Service)(),
    __metadata("design:paramtypes", [])
], ConfigService);
exports.default = ConfigService;
//# sourceMappingURL=config.js.map