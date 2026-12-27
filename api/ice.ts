// Vercel Serverless Function: returns WebRTC ICE/TURN servers without exposing secrets in the browser bundle.
// Configure METERED_DOMAIN + METERED_API_KEY (free 20 GB/mo at metered.ca) OR TURN_URL/TURN_USER/TURN_CREDENTIAL
// inside Vercel Project Settings -> Environment Variables to enable cross-network / mobile 4G-5G co-op.

interface IceServer {
  urls: string | string[];
  username?: string;
  credential?: string;
}

const DEFAULT_STUN: IceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export default async function handler(_req: unknown, res: {
  setHeader: (k: string, v: string) => void;
  status: (code: number) => { json: (body: unknown) => void };
}): Promise<void> {
  res.setHeader('Cache-Control', 'no-store');

  const meteredDomain = process.env.METERED_DOMAIN?.trim();
  const meteredApiKey = process.env.METERED_API_KEY?.trim();
  if (meteredDomain && meteredApiKey) {
    try {
      const r = await fetch(
        `https://${meteredDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredApiKey)}`
      );
      if (r.ok) {
        const list = (await r.json()) as IceServer[];
        if (Array.isArray(list) && list.length > 0) {
          res.status(200).json({ iceServers: list, turnConfigured: true });
          return;
        }
      }
    } catch {
      // Fall through to static TURN / STUN
    }
  }

  const turnUrl = process.env.TURN_URL?.trim();
  if (turnUrl) {
    const server: IceServer = { urls: turnUrl };
    if (process.env.TURN_USER) server.username = process.env.TURN_USER;
    if (process.env.TURN_CREDENTIAL) server.credential = process.env.TURN_CREDENTIAL;
    res.status(200).json({ iceServers: [...DEFAULT_STUN, server], turnConfigured: true });
    return;
  }

  res.status(200).json({ iceServers: DEFAULT_STUN, turnConfigured: false });
}
