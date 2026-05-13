import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface EmotionData {
    valence: number; // -1.0 (negative) to 1.0 (positive)
    arousal: number; // 0.0 (calm) to 1.0 (intense)
}

export async function analyzeEmotion(text: string): Promise<EmotionData> {
    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: `Analyze the emotional tone of the following text: "${text}".
            Respond ONLY with a JSON object containing two numeric properties:
            "valence": a number between -1.0 (very negative/sad/angry) and 1.0 (very positive/happy/hopeful).
            "arousal": a number between 0.0 (very calm/tired/bored) and 1.0 (very intense/excited/anxious).
            Example: {"valence": 0.5, "arousal": 0.8}`,
            config: {
                responseMimeType: "application/json"
            }
        });
        
        const data = JSON.parse(response.text || '{"valence": 0, "arousal": 0.5}');
        return {
            valence: Math.max(-1, Math.min(1, data.valence)),
            arousal: Math.max(0, Math.min(1, data.arousal))
        };
    } catch (e) {
        console.error("Emotion analysis failed", e);
        return { valence: 0, arousal: 0.5 };
    }
}
