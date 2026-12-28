"""Converts BotF2's 2018 game data (CC BY-SA 2.0) into JSON for this game.

Usage: python3 tools/botf2/convert.py <BotF2 Resources folder> <output folder>
The source is BotF2 tag Test20181118, SupremacyClient/Resources. Only data files
are read; nothing is copied from any other part of BotF2.
"""
import json, os, re, sys, xml.etree.ElementTree as ET

SRC, OUT = sys.argv[1], sys.argv[2]
tag = lambda e: e.tag.split('}')[-1]
txt = lambda e: (e.text or '').strip() if e is not None else ''

def kids(e, name):
    return [k for k in e if tag(k) == name]

def one(e, name):
    for k in e:
        if tag(k) == name:
            return k
    return None

def num(s):
    s = s.strip().rstrip('%')
    try:
        return int(s)
    except ValueError:
        try:
            return float(s)
        except ValueError:
            return s

def strings():
    out, key, buf = {}, None, []
    for line in open(os.path.join(SRC, 'Strings/en.txt'), encoding='utf-8-sig'):
        m = re.match(r'^\[([A-Z0-9_]+)\]\s*$', line)
        if m:
            if key: out[key] = '\n'.join(buf).strip()
            key, buf = m.group(1), []
        elif key is not None and not line.startswith('#'):
            buf.append(line.rstrip('\n'))
    if key: out[key] = '\n'.join(buf).strip()
    return out

def tables():
    out = {}
    for f in sorted(os.listdir(os.path.join(SRC, 'Tables'))):
        if f in ('StarNames.txt', 'NebulaNames.txt'): continue
        rows = [l.rstrip('\r\n').split('\t') for l in open(os.path.join(SRC, 'Tables', f), encoding='utf-8-sig', errors='replace')]
        name, cols, body = None, None, None
        for r in rows:
            r = [c.strip() for c in r]
            if r[0] == 'TableStart': name, body = r[1], {}
            elif r[0] == 'ColumnHeadingsStart': cols = [c for c in r[1:] if c]
            elif r[0] == 'RowHeadingsStart': pass
            elif r[0] == 'TableEnd':
                out.setdefault(f[:-4], {})[name] = {'columns': cols, 'rows': body}; name = None
            elif name and r[0]:
                body[r[0]] = [num(c) for c in r[1:1 + len(cols)]]
    return out

def techobjects(texts):
    root = ET.parse(os.path.join(SRC, 'Data/TechObjectDatabase.xml')).getroot()
    out = {}
    for group in root:
        g = tag(group); out[g] = {}
        for o in group:
            d = {'key': o.get('Key')}
            for k in o:
                n = tag(k)
                if n == 'TechRequirements': d['tech'] = {tag(x): int(txt(x)) for x in k}
                elif n in ('ObsoletedItems', 'UpgradeOptions', 'Restrictions'): d[n[0].lower() + n[1:]] = [txt(x) for x in k]
                elif n == 'Prerequisites': d['prerequisites'] = [[txt(p) for p in grp] for grp in k]
                elif n == 'Bonuses': d['bonuses'] = [{'type': x.get('Type'), 'amount': num(x.get('Amount'))} for x in k]
                elif n in ('BeamType', 'TorpedoType'): d[n[0].lower() + n[1:]] = {a.lower(): num(v) for a, v in k.attrib.items()}
                elif n == 'Image': d['image'] = txt(k).replace('vfs:///Resources/', '')
                elif n in ('BuildCondition', 'ModelFile'): continue
                elif len(k): d[n[0].lower() + n[1:]] = {tag(x): num(txt(x)) for x in k}
                else: d[n[0].lower() + n[1:]] = num(txt(k)) if txt(k) not in ('true', 'false') else txt(k) == 'true'
            t = texts.get(o.get('Key'))
            if t: d['name'], d['description'] = t
            out[g][o.get('Key')] = d
    return out

def texts():
    root = ET.parse(os.path.join(SRC, 'Data/TextDatabase.xml')).getroot()
    out = {}
    for e in root.iter():
        if tag(e) == 'Entry':
            le = [x for x in e.iter() if tag(x) == 'LocalizedEntry' and x.get('Language') == 'en']
            if le: out[e.get('Key')] = (txt(one(le[0], 'Name')), txt(one(le[0], 'Description')))
    return out

def simple(file, key_attr='Key'):
    root = ET.parse(os.path.join(SRC, 'Data', file)).getroot()
    out = {}
    for o in root:
        d = {}
        for k in o:
            n = tag(k); d[n[0].lower() + n[1:]] = txt(k)
        out[o.get(key_attr)] = d
    return out

def homes():
    root = ET.parse(os.path.join(SRC, 'Data/HomeSystems.xml')).getroot()
    out = {}
    for h in root:
        s = one(h, 'StarSystem')
        planets = []
        for p in kids(one(s, 'Planets'), 'Planet') if one(s, 'Planets') is not None else []:
            d = dict(p.attrib)
            moons = one(p, 'Moons')
            if moons is not None: d['moons'] = [m.get('Size') or txt(m) for m in moons]
            planets.append(d)
        b = one(s, 'Bonuses')
        out[h.get('Civilization')] = {'name': s.get('Name'), 'star': s.get('StarType'), 'inhabitants': txt(one(s, 'Inhabitants')),
            'bonuses': [x.get('Type') for x in b] if b is not None else [], 'planets': planets}
    return out

def trees():
    root = ET.parse(os.path.join(SRC, 'Data/TechTrees.xml')).getroot()
    return {t.get('Civilization'): {tag(g): [txt(x) for x in g] for g in t} for t in root}

def research(st):
    root = ET.parse(os.path.join(SRC, 'Data/ResearchMatrix.xml')).getroot()
    fields = []
    for f in root.iter():
        if tag(f) != 'Field': continue
        apps = [{'key': txt(one(a, 'Name')), 'name': st.get(txt(one(a, 'Name')), txt(one(a, 'Name'))), 'description': st.get(txt(one(a, 'Description')), ''),
                 'level': int(txt(one(a, 'Level'))), 'cost': int(txt(one(a, 'ResearchCost')))} for a in one(f, 'Applications')]
        fields.append({'category': txt(one(f, 'TechCategory')), 'name': st.get(txt(one(f, 'Name')), txt(one(f, 'Name'))),
                       'description': st.get(txt(one(f, 'Description')), ''), 'levels': apps})
    return fields

def names(file):
    return [l.strip() for l in open(os.path.join(SRC, 'Tables', file), encoding='utf-8-sig', errors='replace') if l.strip()]

st, tx = strings(), texts()
civs = simple('Civilizations.xml')
for k, c in civs.items(): c['report'] = c.pop('diplomacyReport', '')
data = {
    'civilizations': civs, 'races': simple('Races.xml'), 'homeSystems': homes(), 'techTrees': trees(),
    'research': research(st), 'techObjects': techobjects(tx), 'tables': tables(),
    'starNames': names('StarNames.txt'), 'nebulaNames': names('NebulaNames.txt'),
}
os.makedirs(OUT, exist_ok=True)
for k, v in data.items():
    with open(os.path.join(OUT, k + '.json'), 'w', encoding='utf-8') as f:
        json.dump(v, f, ensure_ascii=False, indent=1, sort_keys=True)
        f.write('\n')
    print(k, len(v))
