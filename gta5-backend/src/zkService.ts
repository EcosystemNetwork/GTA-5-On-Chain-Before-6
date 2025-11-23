import fetch from 'node-fetch';

const VLAYER_API = process.env.VLAYER_API_URL || 'https://api.vlayer.xyz';

export interface ZKProof {
  receipt: string;
  publicInputs: string;
  guestId: string;
}

export async function compressToZKProof(webProof: any): Promise<ZKProof> {
  console.log('🔄 Starting ZK compression...');
  console.log('Web proof structure:', {
    hasVersion: !!webProof?.version,
    hasData: !!webProof?.data,
    hasNotarization: !!webProof?.notarization
  });

  try {
    const response = await fetch(`${VLAYER_API}/api/v0/compress-web-proof`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ webProof })
    });

    console.log('ZK API response status:', response.status);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('ZK API error:', errorText);
      throw new Error(`ZK compression failed: ${response.status}`);
    }

    const result = await response.json();

    console.log('✅ ZK proof generated!');
    console.log('Guest ID:', result.guestId);

    return {
      receipt: result.receipt,
      publicInputs: result.journalDataAbi,
      guestId: result.guestId
    };

  } catch (error: any) {
    console.error('❌ ZK compression error:', error.message);
    throw error;
  }
}