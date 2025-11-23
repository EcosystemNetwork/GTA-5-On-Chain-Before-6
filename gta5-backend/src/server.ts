import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { storage, ProofSession } from './storage';
import { compressToZKProof } from './zkService';
import { getPythEntropy } from './pythService';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/spin', async (req, res) => {
  const result = await getPythEntropy();
  res.json(result);
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});

// Generate unique session ID
function generateSessionId(): string {
  return `twitch_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
}

// Create a test session (for testing webhook flow)
app.post('/api/test/session', (req, res) => {
  const { twitchUsername, broadcasterId } = req.body;

  const session = storage.create({
    id: generateSessionId(),
    twitchUsername: twitchUsername || 'testuser',
    broadcasterId: broadcasterId || 'broadcaster123',
    status: 'pending',
    createdAt: new Date(),
    updatedAt: new Date()
  });

  res.json({
    message: 'Test session created',
    session
  });
});

// Get all sessions (for debugging)
app.get('/api/sessions', (req, res) => {
  const sessions = storage.getAll();
  res.json({
    count: sessions.length,
    sessions
  });
});

// Get a specific session
app.get('/api/sessions/:id', (req, res) => {
  const session = storage.get(req.params.id);
  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }
  res.json({ session });
});

// Async ZK compression function
async function compressToZKProofAsync(sessionId: string, webProof: any) {
  try {
    console.log(`🔄 Compressing ZK proof for session: ${sessionId}`);

    const zkProof = await compressToZKProof(webProof);

    storage.update(sessionId, {
      status: 'zk_ready',
      zkProof: zkProof
    });

    console.log(`✅ ZK proof ready for session: ${sessionId}`);

  } catch (error: any) {
    console.error(`❌ ZK compression failed for ${sessionId}:`, error.message);

    storage.update(sessionId, {
      status: 'failed'
    });
  }
}

// Webhook endpoint for vouch
app.post('/api/vouch/webhook', async (req, res) => {
  console.log('📨 Webhook received!');
  console.log('Headers:', req.headers);
  console.log('Body:', JSON.stringify(req.body, null, 2));

  // Validate webhook secret if configured and header is provided
  const webhookSecret = process.env.VOUCH_WEBHOOK_SECRET;
  const providedSecret = req.headers['x-vouch-signature'] || req.headers['x-webhook-secret'];

  // Only validate if both secret is configured AND a header is provided
  // This allows local testing without headers, but enforces validation when headers are sent
  if (webhookSecret && providedSecret) {
    if (providedSecret !== webhookSecret) {
      console.warn('⚠️  Invalid webhook secret');
      return res.status(401).json({ error: 'Unauthorized' });
    }
    console.log('✅ Webhook secret validated');
  } else if (webhookSecret && !providedSecret) {
    console.log('ℹ️  Webhook secret configured but no header provided (skipping validation for local testing)');
  }

  try {
    const { event, data } = req.body;

    if (event === 'attestation.completed') {
      console.log('✅ Attestation completed!');

      const webProof = data.webProof;
      const attestationId = data.attestationId;

      console.log('Attestation ID:', attestationId);
      console.log('Web Proof keys:', Object.keys(webProof || {}));

      // Find the most recent pending session
      const pendingSession = storage.getLatestPending();

      if (!pendingSession) {
        console.warn('⚠️  No pending session found');
        return res.json({
          received: true,
          warning: 'No pending session'
        });
      }

      // Store web proof
      storage.update(pendingSession.id, {
        status: 'web_proof_received',
        webProof: webProof
      });

      console.log('💾 Web proof stored for session:', pendingSession.id);

      // Respond immediately (don't make vouch wait)
      res.json({
        received: true,
        sessionId: pendingSession.id,
        message: 'Web proof received and stored'
      });

      // Compress to ZK proof asynchronously
      compressToZKProofAsync(pendingSession.id, webProof);

    } else {
      console.log('ℹ️  Unknown event:', event);
      res.json({ received: true });
    }

  } catch (error: any) {
    console.error('❌ Webhook error:', error.message);
    res.status(500).json({
      error: 'Webhook processing failed',
      message: error.message
    });
  }
});
// Create a new proof session
app.post('/api/proof/init', (req, res) => {
  console.log('🎬 Initializing new proof session...');

  try {
    const { twitchUsername, broadcasterId } = req.body;

    if (!twitchUsername || !broadcasterId) {
      return res.status(400).json({
        error: 'Missing required fields: twitchUsername, broadcasterId'
      });
    }

    const sessionId = generateSessionId();

    const session = storage.create({
      id: sessionId,
      twitchUsername,
      broadcasterId,
      status: 'pending',
      createdAt: new Date(),
      updatedAt: new Date()
    });

    console.log('✅ Session created:', sessionId);

    // In production, you'd generate a vouch URL here
    // For now, just return the session
    res.json({
      sessionId: session.id,
      status: session.status,
      message: 'Session created. Now trigger vouch verification.',
      // In real implementation:
      // vouchUrl: 'https://vouch.app/verify/...'
    });

  } catch (error: any) {
    console.error('❌ Init error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get session status
app.get('/api/proof/status/:sessionId', (req, res) => {
  const { sessionId } = req.params;

  const session = storage.get(sessionId);

  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }

  res.json({
    sessionId: session.id,
    status: session.status,
    twitchUsername: session.twitchUsername,
    hasWebProof: !!session.webProof,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt
  });
});

// Get all sessions (debug endpoint)
app.get('/api/debug/sessions', (req, res) => {
  const allSessions = storage.getAll();
  res.json({
    count: allSessions.length,
    sessions: allSessions.map(s => ({
      id: s.id,
      username: s.twitchUsername,
      status: s.status,
      createdAt: s.createdAt
    }))
  });
});


// Dashboard HTML
app.get('/dashboard', (req, res) => {
  const sessions = storage.getAll().reverse(); // Newest first

  const html = `
<!DOCTYPE html>
<html>
<head>
  <title>Twitch Reputation Dashboard</title>
  <meta http-equiv="refresh" content="10">
  <style>
    body { font-family: monospace; padding: 20px; background: #1a1a1a; color: #00ff00; }
    h1 { color: #00ffff; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
    th, td { padding: 10px; text-align: left; border-bottom: 1px solid #333; }
    th { background: #333; color: #00ffff; }
    .pending { color: #ffff00; }
    .web_proof_received { color: #ff9900; }
    .zk_ready { color: #00ff00; font-weight: bold; }
    .failed { color: #ff0000; }
    .refresh { color: #00ffff; }
  </style>
</head>
<body>
  <h1>🎮 Twitch Reputation Backend</h1>
  <p class="refresh">Auto-refreshing every 10 seconds...</p>
  <p>Total Sessions: ${sessions.length}</p>

  <table>
    <thead>
      <tr>
        <th>Session ID</th>
        <th>Username</th>
        <th>Broadcaster ID</th>
        <th>Status</th>
        <th>Has ZK Proof</th>
        <th>Created</th>
      </tr>
    </thead>
    <tbody>
      ${sessions.map(s => `
        <tr>
          <td><code>${s.id}</code></td>
          <td>${s.twitchUsername}</td>
          <td>${s.broadcasterId}</td>
          <td class="${s.status}">${s.status}</td>
          <td>${s.zkProof ? '✅' : '❌'}</td>
          <td>${s.createdAt.toLocaleString()}</td>
        </tr>
      `).join('')}
    </tbody>
  </table>
</body>
</html>
  `;

  res.send(html);
});
export default app;
