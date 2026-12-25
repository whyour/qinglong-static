"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.hasValidJwt = exports.requestJwtOptions = void 0;
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const jwtKey_1 = require("./jwtKey");
// Only the successful cryptographic middleware can promote an entry. Consume
// it once in the same request; neither req.auth nor caller-supplied claims count.
const proofs = new WeakMap();
function requestJwtOptions(secret) {
    const key = (0, jwtKey_1.jwtVerificationKey)(secret);
    return {
        algorithms: ['HS384'],
        secret(req, decoded) {
            // express-jwt calls this synchronously after reading the Bearer header,
            // before its first verification await. Capture the actual input here:
            // reading the header after verification could bind proof to a changed token.
            const header = req.headers.authorization;
            const claims = decoded === null || decoded === void 0 ? void 0 : decoded.payload;
            if (typeof header === 'string' && claims && typeof claims === 'object') {
                proofs.set(req, {
                    token: header.split(' ')[1],
                    secret,
                    exp: claims.exp,
                    nbf: claims.nbf,
                    verified: false,
                });
            }
            // The installed jsonwebtoken v8 types omit the supported KeyObject input.
            return key;
        },
        isRevoked(req) {
            // express-jwt invokes this only after successful verification. There is
            // no onExpired override. Live session revocation is still checked later.
            const proof = proofs.get(req);
            if (proof)
                proof.verified = true;
            return false;
        },
    };
}
exports.requestJwtOptions = requestJwtOptions;
function hasValidJwt(token, secret, request) {
    const proof = request && proofs.get(request);
    if (request)
        proofs.delete(request);
    if ((proof === null || proof === void 0 ? void 0 : proof.verified) && proof.token === token && proof.secret === secret) {
        // Match jsonwebtoken's current-second checks even if expiration, nbf or
        // the wall clock changed while fresh session state was being loaded.
        const now = Math.floor(Date.now() / 1000);
        return (typeof proof.exp === 'number' &&
            now < proof.exp &&
            (proof.nbf === undefined || now >= proof.nbf));
    }
    const claims = jsonwebtoken_1.default.verify(token, (0, jwtKey_1.jwtVerificationKey)(secret), {
        algorithms: ['HS384'],
    });
    return typeof claims !== 'string' && typeof claims.exp === 'number';
}
exports.hasValidJwt = hasValidJwt;
//# sourceMappingURL=requestJwt.js.map