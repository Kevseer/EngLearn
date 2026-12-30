/**
 * Bölüm kelimelerinin metinde geçebilecek çekimli biçimleri. Okuma ekranındaki vurgulama ve
 * scripts/validateReadings.js aynı kuralı kullanır.
 */
export const IRREGULAR_FORMS: Record<string, string> = {
  arise: 'arose arisen', be: 'am is are was were been being', bear: 'bore borne', become: 'became',
  begin: 'began begun', bend: 'bent', bind: 'bound', bite: 'bit bitten', bleed: 'bled', blow: 'blew blown',
  break: 'broke broken', breed: 'bred', bring: 'brought', build: 'built', buy: 'bought', catch: 'caught',
  child: 'children', choose: 'chose chosen', cling: 'clung', come: 'came', creep: 'crept', deal: 'dealt',
  dig: 'dug', do: 'does did done', draw: 'drew drawn', drink: 'drank drunk', drive: 'drove driven',
  eat: 'ate eaten', fall: 'fell fallen', feed: 'fed', feel: 'felt', fight: 'fought', find: 'found',
  flee: 'fled', fly: 'flew flown', foot: 'feet', forbid: 'forbade forbidden', forget: 'forgot forgotten',
  freeze: 'froze frozen', get: 'got gotten', give: 'gave given', go: 'goes went gone', grind: 'ground',
  grow: 'grew grown', hang: 'hung', have: 'has had having', hear: 'heard', hide: 'hid hidden',
  hold: 'held', keep: 'kept', kneel: 'knelt', know: 'knew known', lay: 'laid', lead: 'led', leap: 'leapt',
  leaf: 'leaves', leave: 'left', lend: 'lent', lie: 'lay lain lying', life: 'lives', light: 'lit',
  lose: 'lost', make: 'made', man: 'men', mean: 'meant', meet: 'met', overcome: 'overcame',
  pay: 'paid', person: 'people', ride: 'rode ridden', ring: 'rang rung', rise: 'rose risen', run: 'ran',
  say: 'said', see: 'saw seen', seek: 'sought', sell: 'sold', send: 'sent', shake: 'shook shaken',
  shine: 'shone', shoot: 'shot', sing: 'sang sung', sit: 'sat', sleep: 'slept', speak: 'spoke spoken',
  spend: 'spent', stand: 'stood', steal: 'stole stolen', stick: 'stuck', strike: 'struck',
  swear: 'swore sworn', sweep: 'swept', swim: 'swam swum', swing: 'swung', take: 'took taken',
  teach: 'taught', tear: 'tore torn', tell: 'told', think: 'thought', throw: 'threw thrown',
  tooth: 'teeth', understand: 'understood', wake: 'woke woken', wear: 'wore worn', win: 'won',
  woman: 'women', write: 'wrote written',
};

export function buildWordInflections(baseWord: string): string[] {
  const w = baseWord.toLowerCase().trim();
  if (!w) return [];
  const forms = new Set<string>([w, `${w}s`, `${w}es`, `${w}d`, `${w}ed`, `${w}ing`, `${w}er`, `${w}est`, `${w}ly`]);

  if (w.endsWith('e') && w.length > 2) {
    const stem = w.slice(0, -1);
    forms.add(`${stem}ing`);
    forms.add(`${stem}ed`);
    forms.add(`${stem}er`);
    forms.add(`${stem}est`);
  }
  if (w.endsWith('y') && w.length > 2) {
    const stem = w.slice(0, -1);
    forms.add(`${stem}ies`);
    forms.add(`${stem}ied`);
    forms.add(`${stem}ier`);
    forms.add(`${stem}iest`);
    forms.add(`${stem}ily`);
  }
  if (w.length >= 3 && /[aeiou][bcdfghjklmnpqrstvwxz]$/.test(w)) {
    const last = w[w.length - 1];
    forms.add(`${w}${last}ed`);
    forms.add(`${w}${last}ing`);
    forms.add(`${w}${last}er`);
    forms.add(`${w}${last}est`);
  }
  IRREGULAR_FORMS[w]?.split(' ').forEach((form) => forms.add(form));
  return Array.from(forms);
}

/** Metindeki küçük harfli sözcük biçimi -> bölüm kelimesi. Tam eşleşme çekimden önceliklidir. */
export function buildInflectionLookup<T extends { word: string }>(words: T[]): Map<string, T> {
  const map = new Map<string, T>();
  for (const w of words) {
    for (const form of buildWordInflections(w.word)) {
      if (!map.has(form)) map.set(form, w);
    }
  }
  for (const w of words) map.set(w.word.toLowerCase(), w);
  return map;
}

export const STORY_TOKEN_SPLIT = /([A-Za-z'-]+)/;
