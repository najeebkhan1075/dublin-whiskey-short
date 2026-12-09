# Dublin Whiskey Fire picture/sound timeline. DUR is the measured voice.wav
# duration; every beat is anchored to words.json / sentences.json.
import json
import os
import wave

FPS = 30
_HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(_HERE)
VOICE = os.path.join(ROOT, "voice", "voice.wav")


def _voice_dur():
    with wave.open(VOICE, "rb") as w:
        return w.getnframes() / w.getframerate()


DUR = _voice_dur()                       # 65.735 s (measured)
TOTAL = int(round(DUR * FPS))
fr = lambda f: f / FPS

WORDS = json.load(open(os.path.join(ROOT, "voice", "words.json"), encoding="utf-8"))


def word_start(word, occurrence=0):
    hits = [w for w in WORDS if w["word"] == word]
    return float(hits[occurrence]["start"])


def word_end(word, occurrence=0):
    hits = [w for w in WORDS if w["word"] == word]
    return float(hits[occurrence]["end"])


# sentence starts (exact, from sentences.json) -- the reliable anchors
SENT = {0: 0.0, 1: 3.983, 2: 10.234, 3: 13.748, 4: 18.069, 5: 22.162, 6: 25.817, 7: 28.371, 8: 31.904, 9: 36.267, 10: 37.946, 11: 41.201, 12: 45.088, 13: 49.783, 14: 52.983, 15: 54.653, 16: 56.784, 17: 58.233, 18: 63.142}

# ---- anchors from the narration (words.json / sentences.json) ----
# Legacy names kept so music.py / sfx.py / mix.py need no structural changes.
HOOK_END = SENT[1]                       # setting off New Hampshire
SETTING_END = SENT[3]                    # valve sentence
HOOP = SENT[2]
SLIP = SENT[2]                           # eighteen routine dives
BURST = SENT[5]                          # Luckily, pigs warned neighbours
BURST_SENT = SENT[6]                     # Unluckily, crowds gathered
BLAST = SENT[10]                         # Falcon lowers the chamber
WALL = 45.719                            # whiskey seeped through
GALLONS = SENT[3]                        # valve fails, sea rushes in
WAVE = SENT[11]                          # divers guide it onto her hatch
TEA = 28.632                             # scooped in caps and bowls
WAKE = SENT[18]                          # only rescue of its kind
SNAP = SENT[14]                          # consequence, plainly: soft thud, quiet
DIED2 = SENT[18]
LUCKILY = SENT[8]
UNLUCKY = SENT[9]
VAT = SENT[12]                           # cup-on-bottle analogy
HOOPS = SENT[12]
STRAIN = 38.184                          # like oil on a puddle
BALLOON = SENT[13]                       # soaked up the spirit
POP = 51.348                             # by four in the morning, out
AFTER = SENT[18]                         # only rescue / chamber honoured
CENTURY = SENT[18]
THEATRE = SENT[18]                       # flames stopped, harm done
STILL = SENT[18]
END = DUR

# music dropout: silent through the plainly stated deaths,
# returning on Dublin tightening its fire safety. Respectful.
QUAKE = SENT[14]                         # thirty-five houses destroyed
DROPOUT_START = QUAKE
RETURN = SENT[17]                        # Dublin tightened its fire safety
CRASH = SNAP
BOWL_ANALOGY = SENT[12]
LAKE = SENT[18]

SECTIONS = [
    ("hook", 0.0, HOOK_END),
    ("setting", HOOK_END, SETTING_END),
    ("action", SETTING_END, BOWL_ANALOGY),
    ("bowl", BOWL_ANALOGY, BLAST),
    ("consequence", BLAST, QUAKE),
    ("dropout", QUAKE, RETURN),
    ("return", RETURN, LAKE),
    ("callback", LAKE, DUR),
]


def words(path):
    return json.load(open(path, encoding="utf-8"))
