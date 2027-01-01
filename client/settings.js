// Player preferences, kept on the device.
const KEY = 'hollowreach.settings'; // the game's first name, see net.js
export const OPTIONS = {
  turn: { label: 'Turning', values: ['snap30', 'snap45', 'snap60', 'smooth', 'off'], names: ['Snap 30°', 'Snap 45°', 'Snap 60°', 'Smooth', 'Off'], tab: 'move' },
  jump: { label: 'Push strength', values: [0.95, 1.05, 1.15, 1.25], names: ['Gentle', 'Soft', 'Standard', 'Springy'], tab: 'move' },
  stance: { label: 'Body height', values: [0.46, 0.5, 0.55], names: ['Low', 'Standard', 'High'], tab: 'move' },
  grab: { label: 'Grip to climb', values: [false, true], names: ['Off', 'Squeeze to hold'], tab: 'move' },
  vignette: { label: 'Comfort vignette', values: [0, 0.5, 1], names: ['Off', 'Light', 'Strong'], tab: 'move' },
  haptics: { label: 'Hand rumble', values: [0, 0.5, 1], names: ['Off', 'Light', 'Full'], tab: 'move' },
  horror: { label: 'Horror intensity', values: [0, 1, 2], names: ['Mild', 'Normal', 'Intense'], tab: 'horror' },
  flash: { label: 'Flickering lights', values: [0, 1, 2], names: ['Off', 'Slow and soft', 'Full'], tab: 'horror' },
  blood: { label: 'Blood', values: [false, true], names: ['Off', 'On'], tab: 'horror' },
  bright: { label: 'Brightness', values: [0.75, 1, 1.35, 1.8], names: ['Dark', 'Normal', 'Bright', 'Very bright'], tab: 'horror' },
  master: { label: 'Overall volume', values: [0, 0.25, 0.5, 0.75, 1], names: ['0%', '25%', '50%', '75%', '100%'], tab: 'sound' },
  music: { label: 'Music', values: [0, 0.25, 0.5, 0.75, 1], names: ['0%', '25%', '50%', '75%', '100%'], tab: 'sound' },
  voice: { label: 'Other players’ voices', values: [0, 0.5, 1, 1.5], names: ['Off', '50%', '100%', '150%'], tab: 'sound' },
  mic: { label: 'My microphone', values: [false, true], names: ['Muted', 'Open'], tab: 'sound' },
  res: { label: 'Sharpness (next launch)', values: [0.8, 1, 1.2], names: ['Fast', 'Standard', 'Sharp'], tab: 'sound' },
};
const DEF = { turn: 'snap45', jump: 1.15, stance: 0.5, grab: false, vignette: 0, haptics: 1, horror: 1, flash: 1, blood: true, bright: 1, master: 0.75, music: 0.75, voice: 1, mic: true, talk: false, made: null, res: 1, eye: 0, scale: 1 };
export const settings = { ...DEF };
try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* storage unavailable: defaults */ }
if (settings.mimic === false || settings.made !== true) settings.made = null; delete settings.mimic; // there used to be a no, and two questions: whoever has not said yes to both is asked again
for (const k in OPTIONS) if (!OPTIONS[k].values.includes(settings[k])) settings[k] = DEF[k];
export const save = () => { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private mode */ } };
export const cycle = (k, d = 1) => { const v = OPTIONS[k].values; settings[k] = v[(v.indexOf(settings[k]) + d + v.length) % v.length]; save(); };
export const nameOf = (k) => OPTIONS[k].names[OPTIONS[k].values.indexOf(settings[k])] ?? 'Not yet';
