// Dec 1: an AI request waits for the last settings change to reach the server first. A tone (or language, or style)
// just chosen used to be read on the server before it was saved, so the old tone was written, and kept on the phone
// under the new tone's name until the app was restarted.
let pending: Promise<unknown> = Promise.resolve();
export const settingsSaving = (p: Promise<unknown>) => { pending = p; };
export const aiFetch = (input: string, init?: RequestInit) => pending.then(() => undefined, () => undefined).then(() => fetch(input, init));

// When the tone (or anything that changes what the AI writes) changes, the screens showing AI text fetch again.
export const AI_CHANGED = 'chavrusa-ai-changed';
