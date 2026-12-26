/**
 * What the two QR codes carry. A WebRTC offer is about 1 KB of text, most of it the same every time, so only the
 * parts that differ go in the code and the other phone writes the rest back around them. A shorter text is a
 * coarser QR code, which is easier to scan from a screen.
 *
 *   DT1H~version~ufrag~password~fingerprint~address@port,address@port      the host's code
 *   DT1J~version~ufrag~password~fingerprint~addresses~host's ufrag         the reply
 */
export interface Code {
  kind: 'host' | 'join';
  version: string;
  ufrag: string;
  pwd: string;
  /** SHA-256 of the certificate, base64url. */
  print: string;
  addresses: { host: string; port: number }[];
  /** The host's `ufrag` that a reply answers: a reply to an older code is refused with a clear message. */
  answers?: string;
}

/** Enough for Wi-Fi, a hotspot and a wired or IPv6 address, without making the code hard to scan. */
const MAX_ADDRESSES = 4;

const hexToB64 = (hex: string) => btoa(String.fromCharCode(...hex.split(':').map((x) => parseInt(x, 16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const b64ToHex = (b64: string) => [...atob(b64.replace(/-/g, '+').replace(/_/g, '/'))].map((c) => c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()).join(':');

/** Addresses only this phone can use. */
const useless = (host: string) => /^(127\.|169\.254\.|::1$|fe80:)/i.test(host);

export function fromSdp(kind: Code['kind'], sdp: string, version: string, answers?: string): Code {
  const field = (name: string) => new RegExp(`^a=${name}:(.+?)\\r?$`, 'm').exec(sdp)?.[1]?.trim() ?? '';
  const print = /^sha-256 ([0-9A-F:]+)$/i.exec(field('fingerprint'))?.[1];
  const found = [...sdp.matchAll(/^a=candidate:\S+ 1 udp (\d+) (\S+) (\d+) typ host/gim)]
    .map((m) => ({ rank: Number(m[1]), host: m[2] as string, port: Number(m[3]) }))
    .filter((c) => !useless(c.host))
    // IPv4 first: hotspots and home Wi-Fi always have it.
    .sort((a, b) => Number(a.host.includes(':')) - Number(b.host.includes(':')) || b.rank - a.rank);
  if (!print || !field('ice-ufrag') || !field('ice-pwd')) throw new Error('This browser made a connection code the app does not understand.');
  return {
    kind, version, ufrag: field('ice-ufrag'), pwd: field('ice-pwd'), print: hexToB64(print),
    addresses: found.slice(0, MAX_ADDRESSES).map(({ host, port }) => ({ host, port })),
    ...(answers ? { answers } : {}),
  };
}

export function toSdp(code: Code): string {
  const candidates = code.addresses.map((a, i) => `a=candidate:${i + 1} 1 udp ${2122260223 - i * 256} ${a.host} ${a.port} typ host`);
  return [
    'v=0', 'o=- 1 1 IN IP4 127.0.0.1', 's=-', 't=0 0', 'a=group:BUNDLE 0',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0',
    ...candidates, 'a=end-of-candidates',
    `a=ice-ufrag:${code.ufrag}`, `a=ice-pwd:${code.pwd}`, `a=fingerprint:sha-256 ${b64ToHex(code.print)}`,
    `a=setup:${code.kind === 'host' ? 'actpass' : 'active'}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144', '',
  ].join('\r\n');
}

export const encodeCode = (c: Code): string =>
  [c.kind === 'host' ? 'DT1H' : 'DT1J', c.version, c.ufrag, c.pwd, c.print, c.addresses.map((a) => `${a.host}@${a.port}`).join(','), ...(c.answers ? [c.answers] : [])].join('~');

/** Null for any text that is not one of our codes. Everything is checked, as it is written into a session description. */
export function decodeCode(text: string): Code | null {
  const [tag, version, ufrag, pwd, print, list, answers] = text.trim().split('~');
  if (tag !== 'DT1H' && tag !== 'DT1J') return null;
  const ice = /^[A-Za-z0-9+/]{4,256}$/;
  if (!version || !/^[\w.-]{1,20}$/.test(version) || !ice.test(ufrag ?? '') || !ice.test(pwd ?? '') || !/^[\w-]{43}$/.test(print ?? '')) return null;
  const addresses = (list ?? '').split(',').flatMap((x) => {
    const m = /^([0-9A-Za-z.:-]{1,64})@(\d{1,5})$/.exec(x);
    return m ? [{ host: m[1] as string, port: Number(m[2]) }] : [];
  });
  if (!addresses.length || addresses.length > MAX_ADDRESSES || (tag === 'DT1J' && !ice.test(answers ?? ''))) return null;
  return { kind: tag === 'DT1H' ? 'host' : 'join', version, ufrag: ufrag as string, pwd: pwd as string, print: print as string, addresses, ...(tag === 'DT1J' ? { answers: answers as string } : {}) };
}
