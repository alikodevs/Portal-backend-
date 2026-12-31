// Test sessions must never accept developer or deployment JWTs.
const {randomBytes}=require('node:crypto');
process.env.JWT_SECRET=randomBytes(32).toString('hex');
process.env.JWT_PLATFORM_SECRET=randomBytes(32).toString('hex');
