# Quotes come from pages read as markdown with line breaks flattened ("### Aloya Every bus ...", "1. 2025, AURA CY The project ...").
# plain() turns them into readable text: headings and list titles become "Title: text", markdown marks go, a trailing bare link text goes.
import re

def _split_title(words):
    # title ends before the first Capitalised word that starts a new sentence: after an ALLCAPS word, or after a lowercase-ending word
    for i in range(1, min(len(words), 9)):
        w, p = words[i], words[i - 1]
        if re.fullmatch(r'[A-Z][a-z]+', w) and (re.fullmatch(r'[A-Z]{2,}', p) or re.search(r'[a-z]$', p)):
            return ' '.join(words[:i]), ' '.join(words[i:])
    return None, ' '.join(words)

def _item(t):
    words = t.split()
    title, body = _split_title(words)
    return f'{title.rstrip(",")}: {body}' if title else body

def plain(q):
    if not isinstance(q, str): return q
    t = re.sub(r'\s+', ' ', q).strip()
    t = re.sub(r'\*\*|__|`', '', t)
    t = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', t)
    t = re.sub(r'\s*\|\s*', ', ', t).replace(' \u2022 ', ', ').replace('\u2022', ',')
    # numbered items: "1. A 2. B" -> items
    if re.match(r'^\d\.\s', t):
        parts = [p.strip() for p in re.split(r'(?:^|\s)\d\.\s', t) if p.strip()]
        t = ' '.join(_item(p) for p in parts)
    # heading at the start or mid text: "### Title Text" -> "Title: Text"
    def h(m):
        rest = m.group(1)
        return ' ' + _item(rest)
    t = re.sub(r'(?:^|\s)#{1,6}\s+(.*)$', h, t).strip()
    t = re.sub(r'(?<=[.!?])\s+[a-z0-9-]+\.[a-z]{2,}(/\S*)?$', '', t)  # trailing bare link text ("... in one app. aloya.cy")
    return t.strip()

if __name__ == '__main__':
    for s in ['### Aloya Every bus, bike and scooter in Cyprus, in one app. aloya.cy',
              '1. 2025, AURA CY The project begins under its first name, AURA CY. 2. 2026, Aloya CY Renamed Aloya CY and built in Nicosia. 3. Live on the web The rider app is live at app.aloya.cy, free for everyone.',
              '3. Live on the web The rider app is live at app.aloya.cy, free for everyone.',
              'Samuel Adu Founder at StaUniverse | Building Foundational Platforms in AI, Web3 & SaaS | Software Engineer | Technical Support Nicosia, Cyprus (CY) 500 connections \u2022 538 followers',
              'Aloya CY builds AI mobility software for Cyprus.', 'aloya.cy is published by Aloya CY, Nicosia, Cyprus. Aloya CY is a StaUniverse product. Contact: samuel@aloya.cy.']:
        print(plain(s))
