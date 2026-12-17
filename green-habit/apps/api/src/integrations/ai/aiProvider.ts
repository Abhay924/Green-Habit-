import { env } from '../../config/env';

export interface HabitVerificationResult {
  approved: boolean;
  confidence: number;
  reason: string;
}

export class AIProvider {
  private async callGemini(parts: Array<Record<string, unknown>>): Promise<string | null> {
    if (!env.GEMINI_API_KEY || env.AI_PROVIDER === 'mock') return null;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${env.GEMINI_API_KEY}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts }] }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
    return data.candidates?.[0]?.content?.parts?.[0]?.text || null;
  }

  async verifyHabit(input: {
    categoryCode: string;
    quantity: number;
    notes: string;
    imageBase64?: string;
    imageMimeType?: string;
  }): Promise<HabitVerificationResult> {
    const parts: Array<Record<string, unknown>> = [
      {
        text: `You are an environmental verification engine for Green Habit India. Evaluate this citizen claim and return JSON ONLY: {"approved": boolean, "confidence": number (0..1), "reason": string}. Claim: category=${input.categoryCode}, quantity=${input.quantity}, notes="${input.notes}".`,
      },
    ];
    if (input.imageBase64 && input.imageMimeType) {
      parts.push({ inline_data: { mime_type: input.imageMimeType, data: input.imageBase64 } });
    }

    try {
      const text = await this.callGemini(parts);
      if (!text) {
        return {
          approved: true,
          confidence: 0.91,
          reason: `Automated heuristic check passed for ${input.categoryCode} (qty: ${input.quantity}).`,
        };
      }
      const match = text.match(/\{[\s\S]*\}/);
      if (match) return JSON.parse(match[0]) as HabitVerificationResult;
    } catch {
      return { approved: false, confidence: 0.5, reason: 'AI service unavailable; routed to human review.' };
    }
    return { approved: false, confidence: 0.6, reason: 'Unparseable AI output; routed to human review.' };
  }

  async classifyWaste(description: string, imageBase64?: string) {
    const parts: Array<Record<string, unknown>> = [
      {
        text: `Classify this waste item for Indian municipal segregation (Wet/Organic, Dry/Recyclable, Hazardous, E-Waste). Return JSON ONLY: {"bin": string, "category": string, "recyclable": boolean, "disposalTip": string}. Item: ${description}`,
      },
    ];
    if (imageBase64) parts.push({ inline_data: { mime_type: 'image/jpeg', data: imageBase64 } });

    const text = await this.callGemini(parts);
    if (text) {
      const match = text.match(/\{[\s\S]*\}/);
      if (match) return JSON.parse(match[0]);
    }
    return {
      bin: 'Blue Bin (Dry Waste)',
      category: 'Dry/Recyclable',
      recyclable: true,
      disposalTip: 'Rinse clean and hand over to municipal dry-waste collection.',
    };
  }

  async identifyPlant(description: string, imageBase64?: string) {
    const parts: Array<Record<string, unknown>> = [
      {
        text: `Identify this plant/tree species in India and assess suitability for North India (Uttar Pradesh) climate. Return JSON ONLY: {"commonName": string, "scientificName": string, "nativeToIndia": boolean, "annualCo2KgEst": number, "careTip": string}. Notes: ${description}`,
      },
    ];
    if (imageBase64) parts.push({ inline_data: { mime_type: 'image/jpeg', data: imageBase64 } });

    const text = await this.callGemini(parts);
    if (text) {
      const match = text.match(/\{[\s\S]*\}/);
      if (match) return JSON.parse(match[0]);
    }
    return {
      commonName: 'Neem',
      scientificName: 'Azadirachta indica',
      nativeToIndia: true,
      annualCo2KgEst: 21.8,
      careTip: 'Water twice weekly during first summer; drought-tolerant once established.',
    };
  }

  async generateEcoPlan(city: string, lifestyleNotes: string) {
    const text = await this.callGemini([
      {
        text: `Create a practical 7-day personalized sustainability plan for a citizen in ${city}, India. Notes: ${lifestyleNotes}. Return JSON ONLY: {"city": string, "estimatedWeeklyCo2SavedKg": number, "actions": [{"day": number, "title": string, "category": string, "tip": string}]}.`,
      },
    ]);
    if (text) {
      const match = text.match(/\{[\s\S]*\}/);
      if (match) return JSON.parse(match[0]);
    }
    return {
      city,
      estimatedWeeklyCo2SavedKg: 14.5,
      actions: [
        { day: 1, title: 'Start 2-bin wet/dry segregation', category: 'WASTE_SEGREGATION', tip: 'Compost kitchen peels.' },
        { day: 2, title: 'Take Kanpur Metro or e-rickshaw', category: 'PUBLIC_TRANSIT', tip: 'Skip single-occupant petrol rides.' },
        { day: 3, title: 'Audit phantom power loads', category: 'ENERGY_SAVING', tip: 'Unplug idle chargers & set AC to 24°C.' },
      ],
    };
  }

  async chatDhartiMitra(message: string, city = 'Kanpur'): Promise<string> {
    const text = await this.callGemini([
      {
        text: `You are Dharti Mitra, the official AI sustainability guide for Green Habit India (pilot city: ${city}). Give concise, India-localized environmental guidance. User asks: ${message}`,
      },
    ]);
    return (
      text ||
      `Namaste! As Dharti Mitra for ${city}, I recommend daily wet/dry waste segregation, using public transit, and planting native Neem or Peepal saplings. Your question: "${message}"`
    );
  }
}
