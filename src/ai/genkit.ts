import {genkit} from 'genkit';
import {googleAI} from '@genkit-ai/googleai';

export const ai = genkit({
  plugins: [googleAI()],
  model: 'googleai/gemini-3.8-flash',
});

/** Primary model first, fallback used automatically if primary is overloaded. */
export const AI_MODELS: (string | null)[] = [
  'googleai/gemini-3.8-flash',
  'googleai/gemini-2.5-flash',
];
