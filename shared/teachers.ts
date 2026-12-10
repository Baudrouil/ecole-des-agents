import type { SubjectId, TeacherInfo } from './protocol.ts';

/** Les trois profs : chacun a sa personnalité (voir teachers/*.md), son visage et sa voix. */
export const TEACHERS: Record<SubjectId, TeacherInfo> = {
  maths: {
    id: 'maths', name: 'Mme Aubry', subject: 'Mathématiques', title: 'Terminale spécialité',
    tagline: 'Socratique et exigeante. Elle te pose des questions, ne te laisse pas avancer sans avoir compris.',
    color: '#4aa8ff', accent: '#9fd0ff', lang: 'fr-FR',
  },
  nsi: {
    id: 'nsi', name: 'M. Kessler', subject: 'NSI', title: 'Terminale spécialité',
    tagline: 'Rigoureux, façon École 42. On apprend en faisant, en se trompant, en corrigeant.',
    color: '#3ddc97', accent: '#9bf2c9', lang: 'fr-FR',
  },
  anglais: {
    id: 'anglais', name: 'Ms. Harlow', subject: 'Anglais', title: 'Tech, business et USA',
    tagline: 'She only speaks English. Pitches, interviews, emails: real situations, at your level.',
    color: '#ff9f43', accent: '#ffd0a0', lang: 'en-US',
  },
};
