// Self-signed certificate built with node:crypto only, for LAN testing on a headset.
import { generateKeyPairSync, sign, randomBytes } from 'node:crypto';
import os from 'node:os';
const tlv = (t, ...c) => { const b = Buffer.concat(c.map((x) => (Buffer.isBuffer(x) ? x : Buffer.from(x)))), n = b.length; return Buffer.concat([Buffer.from(n < 128 ? [t, n] : n < 256 ? [t, 0x81, n] : [t, 0x82, n >> 8, n & 255]), b]); };
const seq = (...c) => tlv(0x30, ...c), utc = (d) => tlv(0x17, d.toISOString().replace(/[-:T]/g, '').slice(2, 14) + 'Z');
export const lanIPs = () => Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
export function selfSigned() {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const alg = seq(Buffer.from('06082a8648ce3d040302', 'hex')), name = seq(tlv(0x31, seq(Buffer.from('0603550403', 'hex'), tlv(0x0c, 'hollowreach.local'))));
  const san = seq(tlv(0x82, 'localhost'), tlv(0x82, 'hollowreach.local'), ...['127.0.0.1', ...lanIPs()].map((ip) => tlv(0x87, ip.split('.').map(Number))));
  const ext = tlv(0xa3, seq(seq(Buffer.from('0603551d11', 'hex'), tlv(0x04, san)))), serial = randomBytes(8); serial[0] = (serial[0] & 0x7f) | 1;
  const tbs = seq(tlv(0xa0, tlv(0x02, [2])), tlv(0x02, serial), alg, name, seq(utc(new Date(Date.now() - 864e5)), utc(new Date(Date.now() + 365 * 864e5))), name, publicKey.export({ type: 'spki', format: 'der' }), ext);
  const der = seq(tbs, alg, tlv(0x03, [0], sign('sha256', tbs, privateKey)));
  return { key: privateKey.export({ type: 'pkcs8', format: 'pem' }), cert: `-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g).join('\n')}\n-----END CERTIFICATE-----\n` };
}
