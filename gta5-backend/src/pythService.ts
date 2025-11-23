import fetch from 'node-fetch';
import crypto from 'crypto';

// Pyth Hermes API (BTC/USD Feed ID)
const PYTH_ENDPOINT = "https://hermes.pyth.network/v2/updates/price/latest?ids[]=e62df6c8b4a85fe1a67db44dc12de5db330f7ac66b72dc658afedf0f4a415b43";

export interface SpinResult {
    success: boolean;
    degrees: number;
    source: string;
    signature_tail: string;
}

export async function getPythEntropy(): Promise<SpinResult> {
    console.log("🔮 [Pyth] Fetching entropy from Hermes...");

    try {
        const response = await fetch(PYTH_ENDPOINT);

        if (!response.ok) {
            throw new Error(`Pyth API Error: ${response.statusText}`);
        }

        const data: any = await response.json();

        // Check if we have the binary payload (VAA)
        if (data.binary && data.binary.data && data.binary.data[0]) {
            const vaaHex = data.binary.data[0];

            // Create SHA-256 hash of the VAA signature for uniform distribution
            const hash = crypto.createHash('sha256').update(vaaHex).digest('hex');

            // Take last 8 chars (32 bits) -> Int -> Modulo 360
            const seedHex = hash.substring(hash.length - 8);
            const seedInt = parseInt(seedHex, 16);
            const randomDegree = seedInt % 360;

            console.log(`✅ [Pyth] Success! VAA Hash Tail: ...${seedHex} -> ${randomDegree}°`);

            return {
                success: true,
                degrees: randomDegree,
                source: "Pyth-VAA-SHA256",
                signature_tail: seedHex
            };
        } else {
            throw new Error("Invalid Data Structure from Pyth");
        }

    } catch (error: any) {
        console.error("❌ [Pyth] Error:", error.message);

        // Fail-safe for Hackathon demo (prevents game freeze)
        return {
            success: true,
            degrees: Math.floor(Math.random() * 360),
            source: "Fallback-Local-RNG",
            signature_tail: "000000"
        };
    }
}
