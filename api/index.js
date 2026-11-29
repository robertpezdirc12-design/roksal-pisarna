// Vercel: vsi /api klici gredo skozi ta vnos (glej vercel.json).
// Aplikacija je ista kot lokalno — Express + PostgreSQL (Neon).
process.env.VERCEL = process.env.VERCEL || '1';
module.exports = require('../server');
