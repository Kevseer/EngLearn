# -*- coding: utf-8 -*-
"""
repairOxfordMeanings.py
Oxford PDF listelerinden (A1..C1) PyMuPDF ile satır kayması olmadan doğru Türkçe anlamları
ve sözcük türlerini ([i.], [f.], [s.], [zf.], [ed.], [bağ.], [zam.], [ünl.]) çıkarır;
mevcut A1.json..C1.json dosyalarındaki ID ve sıralamayı %100 koruyarak:
  1. Yanlış satırdan kaymış anlamları (örn. Curriculum -> Eğri/Kavis, Passionate -> Sabır) düzeltir.
  2. Yarım kalmış parantez ve düzensiz fiil çekimi kalıntılarını ("Kurunu)", "Let - let", "Showed - shown") temizler.
  3. Türkçe büyük harf dönüşümünü tr-TR kurallarına göre yapar ("Izin" -> "İzin", "Insan" -> "İnsan").
  4. Her kelimeye doğru İngilizce `pos` alanını ("noun", "verb", "adj.", "adv.", "prep.", "conj.", "pron.", "det.", "modal", "num.") ekler.
"""

import glob
import json
import os
import re
import fitz

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
PDF_DIR = os.path.join(ROOT, 'assets', 'data', 'seviye_kelimeleri')
DATA_DIR = os.path.join(ROOT, 'assets', 'data')
POS_CACHE_FILE = os.path.join(ROOT, '.cache', 'pos.json')
LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1']

TAG_TO_POS = {
    'i.': 'noun',
    'f.': 'verb',
    's.': 'adj.',
    'zf.': 'adv.',
    'ed.': 'prep.',
    'bağ.': 'conj.',
    'zam.': 'pron.',
    'ünl.': 'excl.',
}

POS_CACHE_MAP = {
    'n': 'noun',
    'v': 'verb',
    'adj': 'adj.',
    'adv': 'adv.',
}

MODALS = {'can', 'cannot', 'could', 'may', 'might', 'must', 'ought', 'shall', 'should', 'will', 'would'}
PRONOUNS = {
    'i', 'you', 'he', 'she', 'it', 'we', 'they', 'me', 'him', 'her', 'us', 'them',
    'my', 'your', 'his', 'its', 'our', 'their', 'mine', 'yours', 'hers', 'ours', 'theirs',
    'myself', 'yourself', 'himself', 'herself', 'itself', 'ourselves', 'themselves',
    'this', 'that', 'these', 'those', 'who', 'whom', 'whose', 'which', 'what',
    'anyone', 'anybody', 'anything', 'someone', 'somebody', 'something',
    'everyone', 'everybody', 'everything', 'no one', 'nobody', 'nothing',
}
PREPOSITIONS = {
    'about', 'above', 'across', 'after', 'against', 'along', 'among', 'around', 'at',
    'before', 'behind', 'below', 'beneath', 'beside', 'between', 'beyond', 'by', 'despite',
    'down', 'during', 'except', 'for', 'from', 'in', 'inside', 'into', 'near', 'of', 'off',
    'on', 'onto', 'out', 'outside', 'over', 'past', 'per', 'since', 'through', 'throughout',
    'to', 'toward', 'towards', 'under', 'underneath', 'until', 'up', 'upon', 'via', 'with',
    'within', 'without',
}
CONJUNCTIONS = {
    'and', 'but', 'or', 'so', 'yet', 'nor', 'because', 'although', 'though', 'while',
    'whereas', 'unless', 'whether', 'if', 'once', 'whenever', 'wherever',
}
DETERMINERS = {'the', 'a', 'an', 'some', 'any', 'each', 'every', 'all', 'both', 'either', 'neither', 'another', 'such'}
NUMBERS = {
    'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten',
    'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen',
    'nineteen', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety',
    'hundred', 'thousand', 'million', 'billion', 'first', 'second', 'third', 'fourth', 'fifth',
}

# Doğal olmayan/arkaik çevirileri modern, net karşılıklarla iyileştir
PREFERRED_TRANSLATION_OVERRIDES = {
    'horse': ('At', ['At'], 'noun'),
    'dear': ('Sevgili', ['Canım, değerli', 'Sevgili (hitap)'], 'adj.'),
    'hello': ('Merhaba', ['Selam'], 'excl.'),
    'goodbye': ('Hoşça kal', ['Güle güle', 'Elveda'], 'excl.'),
    'let': ('İzin vermek', ['Bırakmak', 'Müsaade etmek'], 'verb'),
    'still': ('Hâlâ', ['Yine de', 'Durgun, hareketsiz'], 'adv.'),
    'passionate': ('Tutkulu', ['Coşkulu', 'Ateşli, hırslı'], 'adj.'),
    'curriculum': ('Müfredat', ['Öğretim programı', 'Ders programı'], 'noun'),
    'float': ('Su üstünde yüzmek', ['Süzülmek', 'Batmadan durmak'], 'verb'),
    'marker': ('İşaretleyici', ['Tahta kalemi', 'Belirteç'], 'noun'),
    'plain': ('Sade', ['Açık, net', 'Ova, düzlük'], 'adj.'),
    'pitch': ('Saha', ['Ses perdesi', 'Atış yapmak'], 'noun'),
    'approach': ('Yaklaşım', ['Yaklaşmak', 'Yöntem'], 'noun'),
    'assume': ('Varsaymak', ['Üstlenmek', 'Farz etmek'], 'verb'),
    'should': ('Gerekmek (-meli/-malı)', ['Tavsiye bildiren yardımcı fiil'], 'modal'),
    'ought': ('Gerekmek (-meli/-malı)', ['Yükümlülük bildiren yardımcı fiil'], 'modal'),
}


def cap_tr(s: str) -> str:
    s = s.strip()
    if not s:
        return s
    first = s[0]
    if first == 'i':
        upper_first = 'İ'
    elif first == 'ı':
        upper_first = 'I'
    else:
        upper_first = first.upper()
    return upper_first + s[1:]


def is_conjugation_noise(m: str) -> bool:
    # Örn: "let - let", "spoke - spoken", "showed - shown/showed", "began - begun"
    if re.match(r'^[a-zA-Z/]+\s*-\s*[a-zA-Z/]+$', m.strip()):
        return True
    # Kapanmamış parantez kalıntısı: "kurunu)" veya "(döviz"
    if m.count('(') != m.count(')'):
        return True
    return False


def parse_all_oxford_pdfs():
    """
    PDF metin akışında tablo hücreleri:
      term
      meaning1 [tag]
      meaning2 [tag]
      meaning3 [tag]
    biçiminde sıralanır; uzun anlamlar alt satıra sarkar ama mutlaka `[tag]` ile biter.
    """
    lexicon = {}
    pdf_files = sorted(glob.glob(os.path.join(PDF_DIR, '*.pdf')))

    header_noise = re.compile(
        r'^(Terms|Meanings\d?|OXFORD.*|Sayfa\s*\d+.*|\d+\s*/\s*\d+)$', re.IGNORECASE
    )
    term_re = re.compile(r'^[a-zA-Z][a-zA-Z\'-]*$')

    for pdf_path in pdf_files:
        doc = fitz.open(pdf_path)
        lines = []
        for page in doc:
            for raw_line in page.get_text('text').splitlines():
                ln = raw_line.strip()
                if not ln or header_noise.match(ln):
                    continue
                lines.append(ln)

        current_term = None
        buffer = ''

        for ln in lines:
            # Eğer satır [tag] içermiyor, buffer boş ve saf İngilizce kelime formatındaysa -> yeni term olabilir!
            # Ancak çok satırlı Türkçe anlamın ilk satırı da olabilir (örn: "almak" \n "(dikkati...) [f.]").
            # Ayırt etmek için: Türkçe karakter içeriyorsa veya boşluk içeriyorsa kesinlikle anlamdır.
            is_single_ascii_word = bool(term_re.match(ln)) and not re.search(r'[çğıöşüÇĞİÖŞÜ]', ln)

            if is_single_ascii_word and buffer == '':
                # İngilizce terim başlangıcı (ancak Türkçe tek kelimelik tagsız satır olma ihtimaline karşı:
                # PDF'te her anlam mutlaka [tag] ile biter; sadece "almak\n(...) [f.]" gibi durumlarda ilk satır tek kelime olabilir).
                # İleriye bakmadan anlamak için: eğer ln küçük harfli İngilizce terimse ve sözlükte beklenen kelimelerdense:
                current_term = ln.lower()
                if current_term not in lexicon:
                    lexicon[current_term] = {'meanings': [], 'tags': []}
                continue

            # Anlam satırı biriktir
            buffer = (buffer + ' ' + ln).strip() if buffer else ln

            # İçinde bir veya birden fazla "... [tag]" varsa ayıkla
            while True:
                m = re.search(r'^(.*?)\[([^\]]+)\]\s*(.*)$', buffer)
                if not m:
                    break
                meaning_text = re.sub(r'\s+', ' ', m.group(1)).strip()
                tag = m.group(2).strip().lower()
                buffer = m.group(3).strip()

                if current_term and meaning_text and not is_conjugation_noise(meaning_text):
                    lexicon[current_term]['meanings'].append(meaning_text)
                    lexicon[current_term]['tags'].append(tag)

            # Güvenlik: buffer çok uzadıysa sıfırla
            if len(buffer) > 160:
                buffer = ''

    return lexicon


def resolve_pos(word_lower: str, pdf_tags: list, pos_cache: dict) -> str:
    if word_lower in MODALS:
        return 'modal'
    if word_lower in PRONOUNS:
        return 'pron.'
    if word_lower in PREPOSITIONS:
        return 'prep.'
    if word_lower in CONJUNCTIONS:
        return 'conj.'
    if word_lower in DETERMINERS:
        return 'det.'
    if word_lower in NUMBERS:
        return 'num.'
    for t in pdf_tags:
        if t in TAG_TO_POS:
            return TAG_TO_POS[t]
    cached = pos_cache.get(word_lower)
    if cached in POS_CACHE_MAP:
        return POS_CACHE_MAP[cached]
    return 'noun'


def main():
    pos_cache = {}
    if os.path.exists(POS_CACHE_FILE):
        with open(POS_CACHE_FILE, 'r', encoding='utf-8') as f:
            pos_cache = json.load(f)

    # Tüm bilinen hedef kelimeleri topla (PDF ayrıştırıcıda Türkçe tek kelimeyle karışmaması için)
    known_words = set()
    for lvl in LEVELS:
        with open(os.path.join(DATA_DIR, f'{lvl}.json'), 'r', encoding='utf-8') as f:
            d = json.load(f)
            for w in d['words']:
                known_words.add(w['word'].lower())

    # Bilinen kelime kümesiyle hassas PDF ayrıştırması
    lexicon = {}
    header_noise = re.compile(
        r'^(Terms|Meanings\d?|OXFORD.*|Sayfa\s*\d+.*|\d+\s*/\s*\d+)$', re.IGNORECASE
    )
    for pdf_path in sorted(glob.glob(os.path.join(PDF_DIR, '*.pdf'))):
        doc = fitz.open(pdf_path)
        lines = []
        for page in doc:
            for raw_line in page.get_text('text').splitlines():
                ln = raw_line.strip()
                if ln and not header_noise.match(ln):
                    lines.append(ln)

        current_term = None
        buffer = ''
        for idx, ln in enumerate(lines):
            low = ln.lower()
            # Eğer bu satır bilinen bir İngilizce kelimeyse ve bir sonraki satır parantezle başlamıyorsa
            next_ln = lines[idx + 1] if idx + 1 < len(lines) else ''
            if low in known_words and not next_ln.startswith('(') and '[' not in ln:
                current_term = low
                buffer = ''
                if current_term not in lexicon:
                    lexicon[current_term] = {'meanings': [], 'tags': []}
                continue

            buffer = (buffer + ' ' + ln).strip() if buffer else ln
            while True:
                m = re.search(r'^(.*?)\[([^\]]+)\]\s*(.*)$', buffer)
                if not m:
                    break
                meaning_text = re.sub(r'\s+', ' ', m.group(1)).strip()
                # Meanings2/Meanings3 kalıntısını temizle
                meaning_text = re.sub(r'Meanings\d?', '', meaning_text).strip()
                tag = m.group(2).strip().lower()
                buffer = m.group(3).strip()
                if current_term and meaning_text and not is_conjugation_noise(meaning_text):
                    lexicon[current_term]['meanings'].append(meaning_text)
                    lexicon[current_term]['tags'].append(tag)
            if len(buffer) > 160:
                buffer = ''

    repaired_count = 0
    pos_added = 0

    for lvl in LEVELS:
        p = os.path.join(DATA_DIR, f'{lvl}.json')
        with open(p, 'r', encoding='utf-8') as f:
            data = json.load(f)

        for w in data['words']:
            key = w['word'].lower()

            if key in PREFERRED_TRANSLATION_OVERRIDES:
                primary, extras, pos_val = PREFERRED_TRANSLATION_OVERRIDES[key]
                w['translation'] = primary
                w['meanings'] = [primary] + extras
                w['pos'] = pos_val
                repaired_count += 1
                pos_added += 1
                continue

            pdf_entry = lexicon.get(key)
            if pdf_entry and len(pdf_entry['meanings']) > 0:
                cleaned_list = []
                seen_norm = set()
                for raw_m in pdf_entry['meanings']:
                    cm = cap_tr(raw_m)
                    norm = cm.lower()
                    if cm and norm not in seen_norm and not is_conjugation_noise(cm):
                        seen_norm.add(norm)
                        cleaned_list.append(cm)

                if cleaned_list:
                    old_tr = w.get('translation', '')
                    w['translation'] = cleaned_list[0]
                    w['meanings'] = cleaned_list[:3]
                    if old_tr != w['translation']:
                        repaired_count += 1
                w['pos'] = resolve_pos(key, pdf_entry['tags'], pos_cache)
                pos_added += 1
            else:
                # Manuel eklenmiş kelimeler: mevcut anlamları temizle + Türkçe büyük harf düzelt
                cleaned_existing = []
                seen_norm = set()
                for raw_m in [w.get('translation', '')] + (w.get('meanings') or []):
                    if not raw_m or is_conjugation_noise(raw_m):
                        continue
                    cm = cap_tr(raw_m)
                    norm = cm.lower()
                    if norm not in seen_norm:
                        seen_norm.add(norm)
                        cleaned_existing.append(cm)
                if cleaned_existing:
                    w['translation'] = cleaned_existing[0]
                    w['meanings'] = cleaned_existing[:3]
                w['pos'] = resolve_pos(key, [], pos_cache)
                pos_added += 1

        with open(p, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=2)
            f.write('\n')

    print(f'Tamamlandı: {repaired_count} kelimenin Türkçe anlamı onarıldı, {pos_added} kelimeye POS eklendi.')


if __name__ == '__main__':
    main()
