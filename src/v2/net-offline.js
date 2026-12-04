// The offline file's stand-in for net.js: no internet, so no shared database. Everyone plays
// on one device; hosting and joining never appear.
export const net = { mode: 'local', available: false, code: null, clientId: null, isHost: false, seat: null, game: null, seats: {}, connected: false, status: '' };
export function configureNet() {}
export async function initNet() { return false; }
export function savedSession() { return null; }
const none = async () => { throw new Error('Online play needs the internet. This offline file plays on one device.'); };
const hostGame = none, joinGame = none, claimSeat = none, lookupGame = none, seatStatus = none, send = none;
async function leaveSeat() {}
export { hostGame, leaveSeat, joinGame, claimSeat, lookupGame, seatStatus, send };