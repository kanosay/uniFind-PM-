// DB stores the doctoral level as 'Doctoral' (CHECK constraint in 001_init.sql); the API shows it as 'PhD'.
// Deterministic enrichment rules for the seed (no randomness, no DB access).
// Programs are derived from faculty names; degree, language, fee and study mode follow fixed rules.

export const PHD_UNIVERSITIES = new Set([
  'Charles University', 'Czech Technical University in Prague', 'Prague University of Economics and Business',
  'Czech University of Life Sciences Prague', 'University of Chemistry and Technology, Prague',
  'Academy of Performing Arts in Prague', 'Academy of Fine Arts in Prague',
  'Academy of Arts, Architecture and Design in Prague', 'Police Academy of the Czech Republic in Prague',
  'CEVRO University', 'Metropolitan University Prague',
]);

const ENGLISH_ONLY = new Set(['Anglo-American University', 'University of New York in Prague', 'Architectural Institute in Prague']);
const BACHELOR_ONLY = new Set(['Art & Design Institute', 'Medical College', 'College of Physical Education and Sport Palestra']);
// No degree programme in English (pvsps.cz/en), whatever the faculty rules say.
const CZECH_ONLY = new Set(['Prague College of Psychosocial Studies']);
const ONLINE_SCHOOLS = new Set(['Unicorn University', 'NEWTON University', 'AMBIS University', 'University of Finance and Administration']);

const IT = 'IT & Computer Science', EB = 'Economics & Business', ET = 'Engineering & Technology', MH = 'Medicine & Health';
const AD = 'Arts & Design', LP = 'Law & Public Policy', SH = 'Social Sciences & Humanities', NS = 'Natural Sciences', AE = 'Agriculture & Environment';

export const FIELD_TAGS = {
  [IT]: ['technical', 'computer_science', 'analytical', 'engineering', 'innovation'],
  [EB]: ['business', 'analytical', 'economics', 'management', 'entrepreneurship'],
  [ET]: ['engineering', 'technical', 'analytical', 'practical', 'innovation'],
  [MH]: ['medical', 'science', 'research', 'analytical', 'practical'],
  [AD]: ['arts', 'creative', 'design', 'innovation', 'communication'],
  [LP]: ['law', 'analytical', 'communication', 'research', 'social'],
  [SH]: ['humanities', 'communication', 'analytical', 'social', 'international'],
  [NS]: ['science', 'research', 'analytical', 'technical', 'mathematics'],
  [AE]: ['science', 'engineering', 'analytical', 'practical', 'social'],
};

// p(name, field, { long: long-cycle Master only, en: also taught in English, modes: overrides the school's study modes })
const p = (name, field, o = {}) => ({ name, field, longCycle: !!o.long, english: !!o.en, modes: o.modes });

// Ordered: first matching rule wins. Unmatched units (research centres, lifelong learning) get no programs.
const RULES = [
  [/Lifelong|Centre of Excellence/, []],
  [/Pharmacy/, [p('Pharmacy', MH, { long: true, en: true })]],
  [/Biomedical/, [p('Biomedical Engineering', ET, { en: true })]],
  [/Medicine/, [p('General Medicine', MH, { long: true, en: true }), p('Dentistry', MH, { long: true, en: true })]],
  [/Nursing/, [p('Nursing', MH)]],
  [/Midwifery/, [p('Midwifery', MH)]],
  [/Paramedic/, [p('Paramedic Science', MH)]],
  [/Physiotherapy/, [p('Physiotherapy', MH)]],
  [/Physical Education|Sport/, [p('Physical Education and Sport', MH)]],
  [/Theolog/, [p('Theology', SH)]],
  [/Security/, [p('Security Studies', LP), p('Security Management', LP)]],
  [/Business and Law/, [p('Law and Business', LP), p('Business Administration', EB, { en: true })]],
  [/^Faculty of Law$/, [p('Law', LP, { long: true })]],
  [/Public Administration|Administrative/, [p('Public Administration', LP), p('Legal Studies', LP)]],
  [/Law|Legal/, [p('Legal Studies', LP)]],
  [/Business and IT/, [p('Business Administration', EB, { en: true }), p('Information Technology', IT, { en: true })]],
  [/Information Technology/, [p('Informatics', IT, { en: true }), p('Cybersecurity', IT, { en: true })]],
  [/Informatics/, [p('Applied Informatics', IT, { en: true }), p('Statistics and Data Science', IT, { en: true })]],
  [/Software/, [p('Software Development', IT, { en: true })]],
  [/Data Analysis/, [p('Applied Economics and Data Analysis', EB, { en: true })]],
  [/Electrical/, [p('Electrical Engineering', ET, { en: true }), p('Cybernetics and Robotics', ET, { en: true })]],
  [/Mechanical/, [p('Mechanical Engineering', ET, { en: true })]],
  [/Civil Engineering/, [p('Civil Engineering', ET, { en: true })]],
  [/Nuclear/, [p('Nuclear and Physical Engineering', ET, { en: true })]],
  [/Transportation|Aviation|Transport/, [p('Transportation Engineering', ET)]],
  [/Chemical Engineering/, [p('Chemical Engineering', ET, { en: true })]],
  [/Chemical Technology/, [p('Chemistry and Chemical Technologies', NS, { en: true })]],
  [/Food and Biochemical/, [p('Food Technology', ET), p('Biochemistry and Biotechnology', NS, { en: true })]],
  [/Environmental Technology/, [p('Environmental Engineering', ET)]],
  [/^Faculty of Engineering$/, [p('Agricultural Engineering', AE), p('Technology and Environmental Engineering', AE)]],
  [/Agrobiology/, [p('Agriculture', AE, { en: true }), p('Food and Natural Resources', AE)]],
  [/Forestry/, [p('Forestry', AE, { en: true })]],
  [/Environmental Sciences/, [p('Environmental Sciences', AE, { en: true }), p('Landscape Planning', AE)]],
  [/Tropical/, [p('Tropical Agriculture', AE, { en: true })]],
  [/Architect/, [p('Architecture and Urbanism', AD, { en: true })]],
  [/Mathematics and Physics/, [p('Mathematics', NS, { en: true }), p('Physics', NS), p('Computer Science', IT, { en: true })]],
  [/^Faculty of Science$/, [p('Biology', NS, { en: true }), p('Chemistry', NS), p('Geography', NS)]],
  [/Education/, [p('Teacher Education', SH)]],
  [/^Faculty of Social Sciences$/, [p('Political Science', SH, { en: true }), p('Journalism', SH), p('Economics', EB, { en: true })]],
  [/^Faculty of Arts$/, [p('Philosophy', SH), p('History', SH), p('English and American Studies', SH)]],
  [/Art History|Art Theory|Theory and History/, [p('Art History and Theory', SH)]],
  [/Humanities/, [p('Humanities', SH, { en: true })]],
  [/Psycholog/, [p('Psychology', SH, { en: true })]],
  [/Social Work/, [p('Social Work', SH)]],
  [/^Faculty of International Relations$/, [p('International Relations', SH, { en: true }), p('International Trade', EB, { en: true })]],
  [/International Relations and Media/, [p('International Relations', SH, { en: true }), p('Media Studies', SH, { en: true })]],
  [/Political/, [p('Political Science', SH)]],
  [/International Relations|Diplomacy|European Studies/, [p('International Relations', SH, { en: true })]],
  [/Asian/, [p('Asian Studies', SH)]],
  [/Languages/, [p('Applied Foreign Languages', SH)]],
  [/Tourism|Hospitality/, [p('Tourism Management', EB)]],
  [/Finance|Financial|Accounting|Economic Studies/, [p('Finance and Accounting', EB, { en: true })]],
  [/Marketing/, [p('Marketing Communication', EB)]],
  [/Human Resources/, [p('Human Resource Management', EB)]],
  [/International Business/, [p('International Business', EB, { en: true })]],
  [/Business Leadership/, [p('Business Leadership', EB, { modes: ['Full-time'] })]], // newton.university: Czech, on campus
  [/Business Management/, [p('Business Management', EB, { en: true })]], // unicornuniversity.net
  [/Economics and Management/, [p('Economics and Management', EB, { en: true })]],
  [/Business|Management/, [p('Business Administration', EB, { en: true }), p('Management', EB)]],
  [/Econom/, [p('Economics', EB, { en: true })]],
  [/Film|TV/, [p('Film and Television', AD, { en: true })]],
  [/Theatre/, [p('Dramatic Arts', AD)]],
  [/Music|Dance/, [p('Music Performance', AD, { en: true }), p('Dance', AD)]],
  [/Restoration/, [p('Art Restoration', AD, { long: true })]],
  [/Art in Context/, [p('Art in Context', AD, { en: true })]],
  [/Intermedia|New Media|Multimedia/, [p('Intermedia and New Media', AD)]],
  [/Animation/, [p('Animation and VFX', AD)]],
  [/Photograph/, [p('Photography', AD)]],
  [/Graphic/, [p('Graphic Design', AD)]],
  [/Visual Arts/, [p('Visual Arts', AD)]],
  [/Painting|Sculpture|Printmaking|Drawing|Fine Arts|Medal/, [p('Fine Arts', AD, { long: true })]],
  [/Interior/, [p('Interior Design', AD)]],
  [/Design|Applied Arts/, [p('Design', AD, { en: true })]],
  [/Media/, [p('Media Studies', SH)]],
];

export function programsForFaculty(facultyName) {
  const hit = RULES.find(([re]) => re.test(facultyName));
  return hit ? hit[1] : [];
}

export function fieldFor(text) {
  const programs = programsForFaculty(text);
  return programs[0]?.field ?? SH;
}

export function degreesFor(uniName, longCycle) {
  if (BACHELOR_ONLY.has(uniName)) return ['Bachelor'];
  const base = longCycle ? ['Master'] : ['Bachelor', 'Master'];
  return PHD_UNIVERSITIES.has(uniName) ? [...base, 'Doctoral'] : base;
}

const isPublic = (type) => type === 'Public' || type === 'State';

export function languagesFor(uni, program) {
  if (ENGLISH_ONLY.has(uni.name)) return ['English'];
  if (CZECH_ONLY.has(uni.name)) return ['Czech'];
  return program.english ? ['Czech', 'English'] : ['Czech'];
}

// Field-based fallbacks (EUR/yr) for schools whose price list could not be confirmed.
const PUBLIC_EN = { [MH]: 14000, [IT]: 5000, [ET]: 5000, [EB]: 5500, [NS]: 4500, [AE]: 4000, [AD]: 5000, [SH]: 4000, [LP]: 4000 };
const PRIVATE_CZ = { [IT]: 3200, [EB]: 2600, [ET]: 3000, [MH]: 3000, [AD]: 3800, [LP]: 2800, [SH]: 2400, [NS]: 2800, [AE]: 2800 };
const PRIVATE_EN = { [IT]: 7500, [EB]: 7000, [ET]: 7000, [MH]: 6000, [AD]: 8000, [LP]: 6500, [SH]: 6000, [NS]: 6500, [AE]: 6500 };

/**
 * Tuition, EUR per academic year, EU/EFTA rate (CZK converted at ~24.5 CZK/EUR), checked 2027-01-01.
 * Figures are for 2026/27, or the latest year the school has published.
 * src: 'official' = taken from the school's own fee page/decree; 'estimate' = not confirmed on an official price list.
 * english / czech: a number, or { Bachelor, Master, Doctoral }.
 * byFaculty: [regex on faculty name, value] overrides for English; czechByName: [regex on program name, value] for Czech.
 * note: shown after the source sentence when only part of a school's fees is confirmed.
 * Czech-taught study at public universities is free by law and never looked up here.
 */
const FEES = {
  'Charles University': { src: 'official', english: 4500, byFaculty: [
    [/^First Faculty of Medicine/, 24250], // en.lf1.cuni.cz, 2026/27 and 2027/28
    [/^(Second|Third) Faculty of Medicine/, 17140], // CZK 420,000
    [/^Faculty of Medicine in Pilsen/, 15820],
    [/^Faculty of Medicine in Hradec Králové/, 16230],
    [/^Faculty of Science$/, 2450], // CZK 60,000
  ], note: 'Confirmed for the Prague medical faculties; other English programmes are estimated.' },
  'Czech Technical University in Prague': { src: 'official',
    english: { Bachelor: 4490, Master: 5390, Doctoral: 40 }, // CZK 55,000 / 66,000 / 500 per semester
    byFaculty: [[/Information Technology/, { Bachelor: 5220, Master: 5220, Doctoral: 40 }]] }, // CZK 64,000 per semester
  'Prague University of Economics and Business': { src: 'official', english: 5000,
    note: 'Students starting from 2027/28 pay 6,000 EUR.' },
  'Czech University of Life Sciences Prague': { src: 'official', english: 510, byFaculty: [ // CZK 12,500
    [/^Faculty of Engineering$/, 530], // CZK 13,000
    [/Tropical/, { Bachelor: 530, Master: 2450 }], // CZK 13,000 (2027/28); master not confirmed
  ], note: 'Some master and doctoral rates are not confirmed.' },
  'University of Chemistry and Technology, Prague': { src: 'official',
    english: { Bachelor: 3450, Master: 3450, Doctoral: 0 } }, // CZK 84,500
  'Academy of Performing Arts in Prague': { src: 'estimate', english: 8000, byFaculty: [
    [/Film/, { Bachelor: 9880, Master: 20000, Doctoral: 20000 }], // FAMU 2027/28: CZK 242,000 / 490,000
  ], note: 'FAMU bachelor and master fees are based on its 2027/28 list.' },
  'Academy of Fine Arts in Prague': { src: 'official', english: 6000 }, // Art in Context, years 1-2
  'Academy of Arts, Architecture and Design in Prague': { src: 'official', english: 7300 }, // CZK 89,000 per semester
  'Police Academy of the Czech Republic in Prague': { src: 'official' }, // Czech-taught only, free
  'University of Finance and Administration': { src: 'official', czech: 3020, english: 3840 }, // CZK 37,000 / 47,000 per semester
  'Metropolitan University Prague': { src: 'official', czech: 2710, english: 3540, // CZK 65,000 / 85,000
    czechByName: [[/Psycholog/, { Bachelor: 3540 }]] },
  'CEVRO University': { src: 'estimate', czech: 4560, english: 4560 }, // CZK 55,900 per semester (English EBP list)
  'AMBIS University': { src: 'estimate', czech: 2360, // "from" CZK 28,900 per semester
    czechByName: [[/Security/, 2850]] }, // "from" CZK 34,900 per semester
  'Anglo-American University': { src: 'official', english: 10240 }, // CZK 125,489 per semester
  'University of New York in Prague': { src: 'official', english: 10550 }, // CZK 258,500
  'University of Economics and Management': { src: 'estimate', czech: 2450 }, // ~CZK 60,000 (2024)
  'United University (Prague)': { src: 'estimate', czech: 1920 },
  'Architectural Institute in Prague': { src: 'official', english: 8600 }, // EUR 4,300 per term
  'Unicorn University': { src: 'estimate', czech: 3060, english: 3880 }, // CZK 75,000 / 95,000 (2024/25)
  'NEWTON University': { src: 'official', // per semester: CZK 34,950 / 39,950 Economics and Management, 74,950 Business Leadership
    czech: { Bachelor: 2850, Master: 3260 }, czechByName: [[/Business Leadership/, 6120]],
    english: { Bachelor: 4450, Master: 5630 } }, // CZK 54,500 / 69,000 per semester (EU)
  'Medical College': { src: 'estimate', czech: 1670, // CZK 20,500 per semester
    czechByName: [[/Physiotherapy/, 3310]] }, // CZK 40,500 per semester
  'College of Physical Education and Sport Palestra': { src: 'official', czech: 2810, // CZK 68,900
    czechByName: [[/Physiotherapy/, 3260]] }, // CZK 79,900
  'Art & Design Institute': { src: 'estimate', czech: 6120, english: 7700 }, // CZK 150,000 / EUR 7,700 (2027/28)
  'Prague College of Psychosocial Studies': { src: 'official', czech: 2730, // social work, CZK 33,500 per semester
    czechByName: [[/Psycholog/, 3310]], // CZK 40,500 per semester
    note: 'Based on first-year bachelor fees.' },
};

export function feeNote(uniName) {
  const f = FEES[uniName];
  const base = f?.src === 'official'
    ? 'Tuition: from the published price list (2026/27 or latest available, EU rate, about 24.5 CZK/EUR).'
    : 'Tuition: estimate, not confirmed on an official price list.';
  return f?.note ? `${base} ${f.note}` : base;
}

const pick = (v, degree) => (typeof v === 'number' ? v : v?.[degree] ?? v?.Master ?? v?.Bachelor);

export function feeFor({ uniType, uniName, language, field, name = '', faculty = '', degree = 'Bachelor' }) {
  const f = FEES[uniName] ?? {};
  if (language === 'Czech' && !ENGLISH_ONLY.has(uniName)) {
    if (isPublic(uniType)) return 0;
    const own = f.czechByName?.find(([re]) => re.test(name));
    return own?.[1]?.[degree] ?? (typeof own?.[1] === 'number' ? own[1] : undefined)
      ?? pick(f.czech, degree) ?? PRIVATE_CZ[field] ?? 2800;
  }
  const hit = f.byFaculty?.find(([re]) => re.test(faculty));
  const published = pick(hit?.[1], degree) ?? pick(f.english, degree);
  if (published !== undefined) return published;
  if (isPublic(uniType)) {
    if (/General Medicine/.test(name)) return 15500;
    if (/Dentistry/.test(name)) return 16000;
    return PUBLIC_EN[field] ?? 4000;
  }
  return PRIVATE_EN[field] ?? 6500;
}

// Every program runs full-time; private schools (and public business/law masters) add a combined form,
// distance-learning schools add an online bachelor.
export function studyModesFor({ uniName, uniType, field, degree }) {
  const modes = ['Full-time'];
  if (!isPublic(uniType) || (degree === 'Master' && (field === EB || field === LP))) modes.push('Part-time / Combined');
  if (ONLINE_SCHOOLS.has(uniName) && degree === 'Bachelor') modes.push('Online');
  return modes;
}

export function normalizeLanguage(v, uniName) {
  if (ENGLISH_ONLY.has(uniName)) return 'English';
  return v === 'English' ? 'English' : 'Czech';
}

export function normalizeStudyMode(v) {
  const s = String(v ?? '').toLowerCase();
  if (s === 'full-time') return 'Full-time';
  if (s.includes('combined') || s.includes('part-time')) return 'Part-time / Combined';
  if (s.includes('online') || s.includes('distance')) return 'Online';
  return 'Full-time';
}

export function buildProgramRows(uni, faculties) {
  const rows = [];
  for (const f of faculties) {
    const only = /\(BA\)|Bachelor programme/.test(f.name) ? 'Bachelor' : /\(MA\)|Master programme/.test(f.name) ? 'Master' : null;
    for (const prog of programsForFaculty(f.name)) {
      const degrees = degreesFor(uni.name, prog.longCycle).filter((d) => !only || d === only);
      for (const degree of degrees) {
        for (const language of languagesFor(uni, prog)) {
          for (const studyMode of prog.modes ?? studyModesFor({ uniName: uni.name, uniType: uni.type, field: prog.field, degree })) {
            const longMaster = prog.longCycle && degree === 'Master';
            const suffix = [degree === 'Bachelor' || longMaster ? null : degree === 'Doctoral' ? 'PhD' : degree,
              language === 'English' && !ENGLISH_ONLY.has(uni.name) ? 'English' : null,
              studyMode === 'Full-time' ? null : studyMode === 'Online' ? 'Online' : 'Combined'].filter(Boolean);
            rows.push({
              university_id: uni.id, faculty_id: f.id,
              name: suffix.length ? `${prog.name} (${suffix.join(', ')})` : prog.name,
              degree_level: degree, language, study_mode: studyMode,
              tuition_fee_eur: feeFor({ uniType: uni.type, uniName: uni.name, language, field: prog.field, name: prog.name, faculty: f.name, degree }),
              field_of_study: prog.field, tags: FIELD_TAGS[prog.field],
            });
          }
        }
      }
    }
  }
  return rows;
}

// note, district, website per university (website as listed in the MŠMT-based data file).
const P = (district, website, note) => ({ district, website, note });
export const UNIVERSITY_PROFILES = {
  'Charles University': P('Prague 1 – Old Town', 'https://cuni.cz', 'The oldest university in Central Europe (founded 1348) and the largest in Czechia, with 17 faculties in Prague, Pilsen and Hradec Králové and over 50,000 students. Leading research university in medicine, law, natural sciences, mathematics and the humanities; English-taught medicine and many master programmes.'),
  'Czech Technical University in Prague': P('Prague 6 – Dejvice', 'https://www.cvut.cz', 'One of the oldest technical universities in Europe (founded 1707), with 8 faculties and around 20,000 students. Strong in civil, mechanical and electrical engineering, architecture, IT, nuclear sciences and transportation; a broad range of English-taught programmes.'),
  'Prague University of Economics and Business': P('Prague 3 – Žižkov', 'https://www.vse.cz', 'The largest public business and economics university in Czechia (founded 1953), with 6 faculties in Prague and Jindřichův Hradec and about 13,000 students. Programmes in finance, international relations, management, informatics and economics; accredited by EQUIS and AACSB.'),
  'Czech University of Life Sciences Prague': P('Prague 6 – Suchdol', 'https://www.czu.cz', 'Life sciences university (roots from 1906) on a single green campus in Suchdol, with 6 faculties and about 17,000 students. Agriculture, forestry, environmental sciences, engineering, economics and tropical agrisciences, with many English-taught programmes.'),
  'University of Chemistry and Technology, Prague': P('Prague 6 – Dejvice', 'https://www.vscht.cz', 'The largest chemistry-focused university in Central Europe (independent since 1952), with 4 faculties and about 4,000 students. Chemical technology, chemical engineering, food and biochemical technology and environmental technology.'),
  'Academy of Performing Arts in Prague': P('Prague 1 – Malá Strana', 'https://www.amu.cz', 'Performing arts university (founded 1945) with three faculties: DAMU (theatre), FAMU (film and TV) and HAMU (music and dance). Around 1,500 students; FAMU is internationally known and offers English-taught film programmes.'),
  'Academy of Fine Arts in Prague': P('Prague 7 – Letná', 'https://www.avu.cz', 'The oldest art school in Czechia (founded 1799), organised as studios rather than faculties: painting, sculpture, printmaking, intermedia, new media, restoration and architecture. About 300 students in a long-cycle master programme, plus doctoral study.'),
  'Academy of Arts, Architecture and Design in Prague': P('Prague 1 – Josefov', 'https://www.umprum.cz', 'Art and design university (founded 1885) with departments of architecture, design, fine arts, applied arts and graphic design. About 500 students in studio-based bachelor, master and doctoral programmes.'),
  'Police Academy of the Czech Republic in Prague': P('Prague 4 – Lhotka', 'https://www.polac.cz', 'State university under the Ministry of the Interior (founded 1993) with faculties of security and law and of security management. Bachelor, master and doctoral programmes in security studies, law and public administration.'),
  'Pan-European University': P('Prague 9 – Vysočany', 'https://www.peuni.cz', 'Private university with faculties of business and law, aviation and transport, and security studies. Bachelor and master programmes, many in combined (part-time) form.'),
  'University of Finance and Administration': P('Prague 10 – Vršovice', 'https://www.vsfs.cz', 'One of the largest private universities in Czechia (founded 1999), with faculties of economic studies and of legal and administrative studies. Finance, accounting, marketing, law and public administration; full-time, combined and online study.'),
  'Metropolitan University Prague': P('Prague 10 – Strašnice', 'https://www.mup.cz', 'Private university (founded 2001) known for international relations, Asian studies, media, tourism, law and business. Bachelor, master and accredited doctoral programmes, with several English-taught options.'),
  'CEVRO University': P('Prague 1 – New Town', 'https://www.cevro.cz', 'Private university focused on law, public administration, political science, security studies and economics. Bachelor, master and accredited doctoral programmes in central Prague.'),
  'AMBIS University': P('Prague 8 – Libeň', 'https://www.ambis.cz', 'Private university with institutes of security management and tourism. Practice-oriented bachelor and master programmes, with combined and online study options.'),
  'Anglo-American University': P('Prague 1 – Malá Strana', 'https://www.aauni.edu', 'The oldest private university in Czechia (founded 1990), fully English-taught and also accredited in the USA (WSCUC). Business, humanities and social sciences, international relations and diplomacy.'),
  'University of New York in Prague': P('Prague 2 – Vinohrady', 'https://www.unyp.cz', 'Private English-taught university (founded 1998) offering business and IT, psychology, international relations and media studies, with US/UK partner-degree options.'),
  'University of Economics and Management': P('Prague 5 – Stodůlky', 'https://www.vsem.cz', 'Private business college with departments of business economics, economics, HR, management and marketing. Bachelor and master study in full-time and combined forms.'),
  'Prague School of Creative Communication': P('Prague 4 – Pankrác', 'https://www.vskk.cz', 'Private college for the creative industries: marketing communications, visual arts, graphic and media design, animation and VFX, photography and audiovisual production.'),
  'Medical College': P('Prague 5 – Smíchov', 'https://www.vszdrav.cz', 'Private health-care college training nurses, midwives, paramedics and physiotherapists through practice-heavy bachelor programmes.'),
  'United University (Prague)': P('Prague 5', 'https://www.ucp.cz', 'Private college with programmes in marketing, economics, political and social sciences, international relations, management and languages.'),
  'College of Physical Education and Sport Palestra': P('Prague 9 – Kbely', 'https://www.palestra.cz', 'Private college specialising in physical education, sport and outdoor activities, preparing coaches and fitness professionals.'),
  'Architectural Institute in Prague': P('Prague 2', 'https://www.archip.eu', 'Small private architecture school teaching in English through vertical design studios, with a bachelor programme in Architecture and a master programme in Architecture and Urbanism.'),
  'Art & Design Institute': P('Prague 3 – Vinohrady', 'https://www.adi.cz', 'Private art college with one bachelor programme and specialisations in painting, graphics, photography, interior design, intermedia and multimedia.'),
  'Prague College of Psychosocial Studies': P('Prague 4 – Háje', 'https://www.pvsps.cz', 'Private college offering bachelor and master study in psychology and social work with a focus on communication and applied psychotherapy.'),
  'Unicorn University': P('Prague 3 – Žižkov', 'https://unicornuniversity.net', 'Private IT and business university offering software development, business management and applied economics with data analysis; strong combined and online study options.'),
  'NEWTON University': P('Prague 4 – Nusle', 'https://www.newton.university', 'Private business university in Prague and Brno offering economics and management and business leadership, mostly in combined and online form.'),
};

export const FEE_SOURCES = Object.fromEntries(Object.keys(UNIVERSITY_PROFILES).map((n) => [n, FEES[n]?.src ?? 'estimate']));
