"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.LINUX_DEPENDENCE_COMMAND = exports.NotificationModeStringMap = exports.PYTHON_VENV_DIR = exports.PYTHON_INSTALL_DIR = exports.SAMPLE_FILES = exports.QL_PREFIX = exports.TASK_PREFIX = exports.QL_COMMAND = exports.TASK_COMMAND = exports.LOG_END_SYMBOL = void 0;
const container_1 = require("./container");
exports.LOG_END_SYMBOL = '　　　　　';
exports.TASK_COMMAND = 'task';
exports.QL_COMMAND = 'ql';
exports.TASK_PREFIX = `${exports.TASK_COMMAND} `;
exports.QL_PREFIX = `${exports.QL_COMMAND} `;
exports.SAMPLE_FILES = [
    {
        title: 'config.sample.sh',
        value: 'sample/config.sample.sh',
        target: 'config.sh',
    },
    {
        title: 'notify.js',
        value: 'sample/notify.js',
        target: 'data/scripts/sendNotify.js',
    },
    {
        title: 'notify.py',
        value: 'sample/notify.py',
        target: 'data/scripts/notify.py',
    },
];
exports.PYTHON_INSTALL_DIR = process.env.PYTHON_HOME;
exports.PYTHON_VENV_DIR = process.env.PYTHON_VENV_DIR;
exports.NotificationModeStringMap = {
    0: 'gotify',
    1: 'goCqHttpBot',
    2: 'serverChan',
    3: 'pushDeer',
    4: 'bark',
    5: 'chat',
    6: 'telegramBot',
    7: 'dingtalkBot',
    8: 'weWorkBot',
    9: 'weWorkApp',
    10: 'aibotk',
    11: 'iGot',
    12: 'pushPlus',
    13: 'wePlusBot',
    14: 'email',
    15: 'pushMe',
    16: 'feishu',
    17: 'webhook',
    18: 'chronocat',
    19: 'ntfy',
    20: 'wxPusherBot',
    21: 'wxPusherSpt',
    22: 'wpush',
    23: 'opush',
    24: 'meowpush',
};
exports.LINUX_DEPENDENCE_COMMAND = {
    Debian: {
        install: (0, container_1.maybeSudo)('apt-get install -y'),
        uninstall: (0, container_1.maybeSudo)('apt-get remove -y'),
        info: (0, container_1.maybeSudo)('dpkg-query -s'),
        check(info) {
            return info.includes('install ok installed');
        },
    },
    Ubuntu: {
        install: (0, container_1.maybeSudo)('apt-get install -y'),
        uninstall: (0, container_1.maybeSudo)('apt-get remove -y'),
        info: (0, container_1.maybeSudo)('dpkg-query -s'),
        check(info) {
            return info.includes('install ok installed');
        },
    },
    Alpine: {
        install: 'apk add --no-check-certificate',
        uninstall: 'apk del',
        info: 'apk info -es',
        check(info) {
            return info.includes('installed');
        },
    },
};
//# sourceMappingURL=const.js.map