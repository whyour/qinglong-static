"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.frontendStatic = void 0;
const express_1 = __importDefault(require("express"));
function frontendStatic(root, namespaces) {
    const serve = express_1.default.static(root);
    const excluded = namespaces.map((path) => ({ path, child: `${path}/` }));
    return (req, res, next) => {
        const path = req.path;
        // API routes never resolve to the frontend build. Uploads and env.js are
        // mounted earlier; keep Express's normal static behavior for frontend URLs.
        if (excluded.some((entry) => path === entry.path || path.startsWith(entry.child)))
            return next();
        return serve(req, res, next);
    };
}
exports.frontendStatic = frontendStatic;
//# sourceMappingURL=frontendStatic.js.map