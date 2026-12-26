/** A direct WebRTC data channel between two phones, with no server: the two codes are carried by eye (see `code.ts`). */
import { decodeCode, encodeCode, fromSdp, toSdp, type Code } from './code';
import type { Wire } from './link';

export interface Dial {
  /** The text for this phone's QR code. */
  code: string;
  /** Resolves once the phones are connected. */
  wire: Promise<Wire>;
  /** The host only: take in the reply. */
  answer: (reply: Code) => Promise<void>;
  close: () => void;
}

/** Local addresses are found at once; the limit is for a browser that never says it is done. */
function gathered(pc: RTCPeerConnection): Promise<void> {
  return new Promise((done) => {
    if (pc.iceGatheringState === 'complete') return done();
    const end = setTimeout(done, 3000);
    pc.addEventListener('icegatheringstatechange', () => {
      if (pc.iceGatheringState !== 'complete') return;
      clearTimeout(end);
      done();
    });
  });
}

function wireOf(pc: RTCPeerConnection, channel: RTCDataChannel): Wire {
  let closed = false;
  const wire: Wire = {
    onmessage: null,
    onclose: null,
    send: (text) => { if (channel.readyState === 'open') channel.send(text); },
    close: () => { closed = true; pc.close(); },
  };
  const lost = () => {
    if (closed) return;
    closed = true;
    pc.close();
    wire.onclose?.();
  };
  channel.onmessage = (e) => wire.onmessage?.(String(e.data));
  channel.onclose = lost;
  pc.addEventListener('connectionstatechange', () => { if (pc.connectionState === 'failed') lost(); });
  return wire;
}

const opened = (pc: RTCPeerConnection, channel: RTCDataChannel) => new Promise<Wire>((done) => {
  const go = () => done(wireOf(pc, channel));
  if (channel.readyState === 'open') go();
  else channel.onopen = go;
});

function codeOf(pc: RTCPeerConnection, kind: Code['kind'], version: string, answers?: string): string {
  const code = fromSdp(kind, pc.localDescription?.sdp ?? '', version, answers);
  if (!code.addresses.length) throw new Error('This phone is not on a network. Join the same Wi-Fi as your friend, or one of you turns on a hotspot.');
  return encodeCode(code);
}

export async function host(version: string): Promise<Dial> {
  const pc = new RTCPeerConnection({ iceServers: [] });
  try {
    const wire = opened(pc, pc.createDataChannel('game'));
    await pc.setLocalDescription(await pc.createOffer());
    await gathered(pc);
    const code = codeOf(pc, 'host', version);
    const mine = decodeCode(code)?.ufrag;
    return {
      code, wire, close: () => pc.close(),
      answer: async (reply) => {
        if (reply.answers !== mine) throw new Error('That reply is for an older code. Ask your friend to scan the code on your screen again.');
        await pc.setRemoteDescription({ type: 'answer', sdp: toSdp(reply) });
      },
    };
  } catch (e) {
    pc.close();
    throw e;
  }
}

export async function join(offer: Code, version: string): Promise<Dial> {
  const pc = new RTCPeerConnection({ iceServers: [] });
  try {
    const wire = new Promise<Wire>((done) => {
      pc.ondatachannel = (e) => void opened(pc, e.channel).then(done);
    });
    await pc.setRemoteDescription({ type: 'offer', sdp: toSdp(offer) });
    await pc.setLocalDescription(await pc.createAnswer());
    await gathered(pc);
    return { code: codeOf(pc, 'join', version, offer.ufrag), wire, close: () => pc.close(), answer: async () => {} };
  } catch (e) {
    pc.close();
    throw e;
  }
}
