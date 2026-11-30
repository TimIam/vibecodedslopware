// Stage registry, album order. Each stage's own song is registered under its id.
import idiot from './idiot.js';
import suburbia from './suburbia.js';
import holiday from './holiday.js';
import boulevard from './boulevard.js';
import waiting from './waiting.js';
import jimmy from './jimmy.js';
import novacaine from './novacaine.js';
import rebel from './rebel.js';
import extraordinary from './extraordinary.js';
import letterbomb from './letterbomb.js';
import september from './september.js';
import homecoming from './homecoming.js';
import whatsername from './whatsername.js';
import { register } from '../songs.js';

export const STAGES = { idiot, suburbia, holiday, boulevard, waiting, jimmy, novacaine, rebel, extraordinary, letterbomb, september, homecoming, whatsername };
export const ORDER = ['idiot', 'suburbia', 'holiday', 'boulevard', 'waiting', 'jimmy', 'novacaine', 'rebel', 'extraordinary', 'letterbomb', 'september', 'homecoming', 'whatsername'];
for (const id of ORDER) register(STAGES[id].song || id, STAGES[id].music);
