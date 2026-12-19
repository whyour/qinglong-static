"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.jwtVerificationKey = void 0;
const crypto_1 = require("crypto");
// Keep only the last configured key, never a token or a verification result.
// jsonwebtoken otherwise attempts PEM parsing on every HS384 verification.
let cached;
function jwtVerificationKey(secret) {
    // An empty secret must remain falsy: converting it to a KeyObject would
    // change jsonwebtoken's rejection of a missing verification key.
    if (typeof secret !== 'string' || !secret)
        return secret;
    if ((cached === null || cached === void 0 ? void 0 : cached.secret) === secret)
        return cached.key;
    let key;
    try {
        // Preserve jsonwebtoken's key-type checks, including rejection of a PEM
        // public key supplied to an HS384-only verifier.
        key = (0, crypto_1.createPublicKey)(secret);
    }
    catch (_a) {
        key = (0, crypto_1.createSecretKey)(Buffer.from(secret));
    }
    cached = { secret, key };
    return key;
}
exports.jwtVerificationKey = jwtVerificationKey;
//# sourceMappingURL=jwtKey.js.map