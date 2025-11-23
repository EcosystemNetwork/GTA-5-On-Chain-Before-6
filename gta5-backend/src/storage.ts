export interface ProofSession {
  id: string;
  twitchUsername: string;
  broadcasterId: string;
  status: 'pending' | 'web_proof_received' | 'zk_ready' | 'completed' | 'failed';
  webProof?: any;
  zkProof?: {
    receipt: string;
    publicInputs: string;
    guestId: string;
  };
  createdAt: Date;
  updatedAt: Date;
}
class Storage {
  private sessions: Map<string, ProofSession> = new Map();

  create(session: ProofSession): ProofSession {
    this.sessions.set(session.id, session);
    console.log(`✅ Session created: ${session.id}`);
    return session;
  }

  get(id: string): ProofSession | undefined {
    return this.sessions.get(id);
  }

  update(id: string, updates: Partial<ProofSession>): ProofSession | undefined {
    const session = this.sessions.get(id);
    if (!session) return undefined;

    const updated = {
      ...session,
      ...updates,
      updatedAt: new Date()
    };
    
    this.sessions.set(id, updated);
    console.log(`📝 Session updated: ${id} -> ${updated.status}`);
    return updated;
  }

  getAll(): ProofSession[] {
    return Array.from(this.sessions.values());
  }

  getLatestPending(): ProofSession | undefined {
    const pending = Array.from(this.sessions.values())
      .filter(s => s.status === 'pending')
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    
    return pending[0];
  }
}

export const storage = new Storage();