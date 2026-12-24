"""
Writes every sound of the game to src/audio/files/: the effects as WAV and the
music loops as MP3. All of it is synthesised here, so there is nothing to license.

    python3 scripts/make-sounds.py          (needs numpy and ffmpeg)

To use a recorded or bought sound instead, just replace the file (see src/audio/sounds.ts).

Everything is in G major or its relative, E minor, so an effect always fits the music.
"""
import subprocess
import tempfile
import wave
from pathlib import Path

import numpy as np

SR = 44100
OUT = Path(__file__).resolve().parent.parent / 'src' / 'audio' / 'files'
NOTES = {'C': 0, 'C#': 1, 'D': 2, 'D#': 3, 'E': 4, 'F': 5, 'F#': 6, 'G': 7, 'G#': 8, 'A': 9, 'A#': 10, 'B': 11}
rng = np.random.default_rng(66)


def hz(note: str) -> float:
    """'G4' -> 392.0"""
    return 440 * 2 ** ((NOTES[note[:-1]] + 12 * (int(note[-1]) + 1) - 69) / 12)


def t_(dur: float) -> np.ndarray:
    return np.arange(int(dur * SR)) / SR


def fade(x: np.ndarray, start=0.002, end=0.02) -> np.ndarray:
    """Short ramps at both ends, so no sound starts or stops with a click."""
    a, b = int(start * SR), int(end * SR)
    x = x.copy()
    x[:a] *= np.linspace(0, 1, a)
    x[-b:] *= np.linspace(1, 0, b)
    return x


# ---------- instruments: (frequency, seconds) -> samples peaking near 1 ----------
def partials(f, dur, parts):
    """Struck sounds: a sum of sines (ratio, level, decay seconds)."""
    t = t_(dur)
    x = sum(a * np.sin(2 * np.pi * f * r * t) * np.exp(-t / d) for r, a, d in parts if f * r < SR / 2.2)
    return fade(x / sum(a for _, a, _ in parts), 0.003)


def kalimba(f, dur=1.8):
    return partials(f, dur, [(1, 1, 0.55), (2, 0.18, 0.3), (5.4, 0.12, 0.05), (8.9, 0.04, 0.02)])


def marimba(f, dur=1.0):
    return partials(f, dur, [(1, 1, 0.28), (3.93, 0.22, 0.07), (9.2, 0.06, 0.02)])


def musicbox(f, dur=2.0):
    return partials(f, dur, [(1, 1, 0.6), (2, 0.25, 0.45), (3.01, 0.16, 0.22), (6.2, 0.07, 0.06)])


def epiano(f, dur=2.4):
    t = t_(dur)
    index = 1.1 * np.exp(-t / 0.35) + 0.12
    x = np.sin(2 * np.pi * f * t + index * np.sin(2 * np.pi * f * t)) * np.exp(-t / 0.95)
    return fade(x, 0.006, 0.08)


def bass(f, dur=1.4):
    t = t_(dur)
    x = np.sin(2 * np.pi * f * t) + 0.22 * np.sin(4 * np.pi * f * t) + 0.06 * np.sin(6 * np.pi * f * t)
    return fade(x / 1.28 * np.exp(-t / (dur * 0.55)), 0.012, 0.08)


def flute(f, dur=1.2):
    t = t_(dur + 0.25)
    vib = 0.0035 * np.sin(2 * np.pi * 4.8 * t) * np.clip((t - 0.25) / 0.4, 0, 1)
    ph = 2 * np.pi * f * (t + np.cumsum(vib) / SR)
    x = np.sin(ph) + 0.16 * np.sin(2 * ph) + 0.05 * np.sin(3 * ph)
    env = np.minimum(1, t / 0.07) * np.clip((dur + 0.25 - t) / 0.28, 0, 1) ** 1.5
    return x / 1.21 * env


def pad(f, dur):
    """A slow, soft chord voice: three slightly detuned copies with quiet upper harmonics."""
    t = t_(dur + 1.2)
    x = np.zeros_like(t)
    for det in (-0.0022, 0, 0.0026):
        p = rng.uniform(0, 6.28)
        for h in range(1, 6):
            if f * h < 2600:
                x += np.sin(2 * np.pi * f * h * (1 + det) * t + p * h) / h**1.9
    env = np.clip(t / 0.9, 0, 1) * np.clip((dur + 1.2 - t) / 1.2, 0, 1)
    return x / 4.2 * env**1.4


def shaker(dur=0.07, bright=1.0):
    t = t_(dur)
    n = np.diff(rng.standard_normal(len(t) + 1))
    return fade(n * np.exp(-t / 0.018) * 0.3 * bright, 0.004, 0.02)


def thump():
    t = t_(0.28)
    return fade(np.sin(2 * np.pi * (48 * t + 3.2 * (1 - np.exp(-t / 0.03)))) * np.exp(-t / 0.09), 0.003, 0.05)


# ---------- a loop: notes and reverb wrap round its end, so it repeats without a seam ----------
class Loop:
    def __init__(self, bpm: float, bars: int):
        self.beat = 60 / bpm
        self.n = round(bars * 4 * self.beat * SR)
        self.dry = np.zeros((2, self.n))
        self.send = np.zeros((2, self.n))

    def add(self, beat: float, x: np.ndarray, vol: float, pan=0.0, wet=0.25, human=0.008):
        at = int((beat * self.beat + rng.uniform(0, human)) * SR)
        idx = (at + np.arange(len(x))) % self.n
        left, right = np.cos((pan + 1) * np.pi / 4), np.sin((pan + 1) * np.pi / 4)
        for ch, g in enumerate((left, right)):
            np.add.at(self.dry[ch], idx, x * vol * g)
            np.add.at(self.send[ch], idx, x * vol * g * wet)

    def mix(self, room=1.8, target_rms=0.11) -> np.ndarray:
        t = t_(room * 1.6)
        out = []
        for ch in range(2):
            ir = rng.standard_normal(len(t)) * np.exp(-t / (room / 4)) * np.clip(t / 0.012, 0, 1)
            spec = np.fft.rfft(ir, self.n)
            f = np.fft.rfftfreq(self.n, 1 / SR)
            spec *= 1 / (1 + (f / 3200) ** 2) * (f / (f + 180))  # a warm room without rumble
            spec /= np.sqrt(np.mean(np.abs(spec) ** 2)) + 1e-9
            out.append(self.dry[ch] + 0.9 * np.fft.irfft(np.fft.rfft(self.send[ch]) * spec, self.n))
        x = np.array(out)
        x *= target_rms / np.sqrt(np.mean(x**2))
        return np.tanh(x * 1.1) / 1.1


CHORDS = {
    'G': ['G3', 'B3', 'D4', 'G4'], 'Em': ['E3', 'B3', 'E4', 'G4'], 'C': ['C3', 'G3', 'C4', 'E4'],
    'D': ['D3', 'A3', 'D4', 'F#4'], 'Bm': ['B2', 'F#3', 'B3', 'D4'], 'Am': ['A2', 'E3', 'A3', 'C4'],
    'Dsus': ['D3', 'A3', 'D4', 'G4'],
    'Em9': ['E3', 'G3', 'B3', 'D4', 'F#4'], 'Cmaj7': ['C3', 'G3', 'B3', 'E4'], 'Am9': ['A2', 'G3', 'B3', 'C4', 'E4'],
    'Bm7': ['B2', 'A3', 'D4', 'F#4'], 'Gmaj7': ['G2', 'F#3', 'B3', 'D4'], 'D6': ['D3', 'F#3', 'B3', 'A4'],
}


def down(note: str, octaves=1) -> str:
    return note[:-1] + str(int(note[-1]) - octaves)


def melody(loop, start_bar, text, voice, vol, **kw):
    """'D5:1 B4:.5 -:.5 | ...': notes with their length in beats; '-' rests; bars are checked."""
    for b, bar in enumerate(text.split('|')):
        at = 0.0
        for item in bar.split():
            name, length = item.split(':')
            if name != '-':
                loop.add((start_bar + b) * 4 + at, voice(hz(name), float(length) * loop.beat), vol, **kw)
            at += float(length)
        assert abs(at - 4) < 1e-6, f'bar {start_bar + b} has {at} beats: {bar}'


def meadow() -> np.ndarray:
    """Countryside: picked kalimba, a soft flute tune, open chords. 90 bpm, 24 bars."""
    L = Loop(90, 24)
    prog = 'G Em C D G Bm C Dsus  Em C G D C Bm Am D  G Em C D C D G G'.split()
    pick = [0, 2, 1, 3, 2, 1, 3, 2]
    for bar, name in enumerate(prog):
        ch = CHORDS[name]
        for i, k in enumerate(pick):
            if bar >= 22 and i % 2:
                continue  # breathe before the loop comes round
            L.add(bar * 4 + i / 2, kalimba(hz(ch[k])), 0.26 if i % 4 == 0 else 0.18, pan=(-0.35, 0.3)[i % 2], wet=0.3)
        L.add(bar * 4, bass(hz(down(ch[0])), 2.2), 0.3, wet=0.05)
        for n, p in zip(ch[1:], (-0.5, 0, 0.5)):
            L.add(bar * 4, pad(hz(n), 4 * L.beat), 0.13, pan=p, wet=0.4)
    fl = lambda f, d: flute(f, d)
    melody(L, 0, 'B4:1.5 D5:.5 G5:2 | E5:1.5 D5:.5 B4:2 | C5:1 E5:1 D5:1 C5:1 | A4:3 -:1 '
                 '| B4:1.5 D5:.5 G5:2 | F#5:1 D5:1 B4:2 | C5:1 E5:1 G5:1 E5:1 | D5:3 -:1', fl, 0.2, pan=0.12, wet=0.45)
    melody(L, 8, 'G5:2 F#5:1 E5:1 | E5:1.5 D5:.5 C5:2 | B4:1 D5:1 G5:2 | A5:3 -:1 '
                 '| G5:1.5 E5:.5 C5:2 | D5:1.5 B4:.5 F#4:2 | A4:1 C5:1 E5:1 G5:1 | F#5:3 -:1', fl, 0.18, pan=0.12, wet=0.45)
    # the last section leaves the tune to the kalimba, an octave up and sparse
    melody(L, 16, 'D6:1 B5:1 G5:2 | -:1 G5:1 B5:2 | E6:1 C6:1 G5:2 | -:1 A5:1 D6:2 '
                  '| E6:1.5 C6:.5 G5:2 | F#5:1 A5:1 D6:2 | B5:1 G5:1 D5:2 | G5:4', lambda f, d: kalimba(f, 2.2), 0.24, pan=0.25, wet=0.55)
    return L.mix(2.0)


def toybox() -> np.ndarray:
    """Toybox: a bouncy music box over marimba. 112 bpm, 28 bars."""
    L = Loop(112, 28)
    prog = 'G C G D  G C D G  Em C G D  Em C D D  G C G D  C D Em C  G C D G'.split()
    for bar, name in enumerate(prog):
        ch = CHORDS[name]
        L.add(bar * 4, bass(hz(down(ch[0])), 0.5), 0.34, wet=0.05)
        L.add(bar * 4 + 2, bass(hz(down(ch[1])), 0.5), 0.26, wet=0.05)
        for b in (1, 3):  # oom-pah
            for n in ch[1:]:
                L.add(bar * 4 + b, marimba(hz(n)), 0.13, pan=-0.3, wet=0.2)
        if 8 <= bar < 24:
            for i in range(4):
                L.add(bar * 4 + i + 0.5, shaker(), 0.09, pan=0.4, wet=0.1)
    mb = lambda f, d: musicbox(f, 1.6)
    a = ('D5:.5 G5:.5 B5:1 A5:.5 G5:.5 D5:1 | E5:.5 G5:.5 C6:1 B5:.5 G5:.5 E5:1 | D5:.5 G5:.5 B5:1 D6:1 B5:1 | A5:2 F#5:1 -:1 '
         '| D5:.5 G5:.5 B5:1 A5:.5 G5:.5 D5:1 | E5:.5 G5:.5 C6:1 E6:1 C6:1 | D6:.5 C6:.5 A5:1 F#5:1 A5:1 | G5:2 -:2')
    melody(L, 0, a, mb, 0.24, pan=0.15, wet=0.35)
    melody(L, 8, 'E5:1 G5:.5 B5:.5 B5:1 G5:1 | C6:1 G5:1 E5:2 | D5:1 G5:.5 B5:.5 B5:1 G5:1 | A5:1 F#5:1 D5:2 '
                 '| E5:1 G5:.5 B5:.5 E6:1 B5:1 | C6:1 G5:1 E5:2 | F#5:1 A5:1 D6:1 A5:1 | F#5:1 E5:1 D5:2', mb, 0.22, pan=0.15, wet=0.35)
    melody(L, 16, 'B5:2 D6:2 | C6:2 G5:2 | B5:2 G5:2 | A5:3 -:1 | G5:1 E5:1 C5:2 | F#5:1 A5:1 D6:2 | B5:1 G5:1 E5:2 | E5:1 G5:1 C6:2',
           mb, 0.2, pan=-0.1, wet=0.45)
    melody(L, 24, a.split('|', 4)[4], mb, 0.24, pan=0.15, wet=0.35)
    return L.mix(1.1)


def night() -> np.ndarray:
    """Night windows: slow electric piano chords, a quiet beat, a few high notes. 72 bpm, 20 bars."""
    L = Loop(72, 20)
    prog = 'Em9 Cmaj7 Am9 Bm7  Em9 Cmaj7 Gmaj7 D6  Am9 Bm7 Cmaj7 D6  Em9 Cmaj7 Am9 Bm7  Cmaj7 Gmaj7 Am9 Bm7'.split()
    for bar, name in enumerate(prog):
        ch = CHORDS[name]
        for i, n in enumerate(ch):
            L.add(bar * 4 + i * 0.045, epiano(hz(n), 3.2), 0.17, pan=-0.3 + 0.15 * i, wet=0.35)
            if i:
                L.add(bar * 4 + 2.5 + i * 0.03, epiano(hz(n), 1.6), 0.09, pan=0.3 - 0.15 * i, wet=0.35)
        L.add(bar * 4, bass(hz(down(ch[0], 1)), 2.6), 0.32, wet=0.03)
        for n, p in zip(ch[1:3], (-0.6, 0.6)):
            L.add(bar * 4, pad(hz(n), 4 * L.beat), 0.1, pan=p, wet=0.5)
        if bar >= 4 and bar < 18:
            for b in (0, 2.5):
                L.add(bar * 4 + b, thump(), 0.24, wet=0.03)
            for i in range(8):
                L.add(bar * 4 + i / 2 + (0.08 if i % 2 else 0), shaker(bright=0.7), 0.07 if i % 2 else 0.045, pan=0.25, wet=0.15)
    melody(L, 4, '-:1 B5:1 F#5:1 D5:1 | E5:3 -:1 | -:1 D5:1 F#5:1 B5:1 | A5:3 -:1 '
                 '| -:1 G5:1 E5:1 B4:1 | D5:2 F#5:2 | E5:1.5 G5:.5 B5:2 | A5:3 -:1 '
                 '| -:1 B5:1 D6:1 B5:1 | G5:3 -:1 | -:1 E5:1 G5:1 B5:1 | F#5:3 -:1', lambda f, d: musicbox(f, 2.4), 0.13, pan=0.3, wet=0.7)
    return L.mix(2.6, 0.1)


# ---------- effects ----------
def seq(*items, dur, room=0.35, wet=0.16):
    """Lay (start, samples, volume) out in time and add a little room."""
    x = np.zeros(int(dur * SR))
    for at, s, v in items:
        i = int(at * SR)
        s = s[: len(x) - i]
        x[i : i + len(s)] += s * v
    t = t_(room)
    ir = rng.standard_normal(len(t)) * np.exp(-t / (room / 5))
    ir /= np.sqrt(np.sum(ir**2))
    tail = np.fft.irfft(np.fft.rfft(x, 2 * len(x)) * np.fft.rfft(ir, 2 * len(x)))[: len(x)]
    return fade(x + wet * tail, 0.001, 0.06)


def glide(f0, f1, dur, tau):
    t = t_(dur)
    f = f1 + (f0 - f1) * np.exp(-t / tau)
    return fade(np.sin(2 * np.pi * np.cumsum(f) / SR), 0.004, 0.02)


def wood(f, dur=0.12):
    return partials(f, dur, [(1, 1, 0.022), (2.6, 0.5, 0.01), (5.1, 0.2, 0.004)])


def effects() -> dict:
    n = lambda name, d=1.0, v=kalimba: v(hz(name), d)
    env = lambda x, tau: x * np.exp(-t_(len(x) / SR + 1)[: len(x)] / tau)
    return {
        # a button
        'click': (seq((0, wood(880), 1), dur=0.14, wet=0.05), 0.35),
        # the dragged rectangle changes size
        'drag': (seq((0, wood(1320, 0.05), 1), dur=0.07, wet=0), 0.2),
        # a correct rectangle; the game raises its pitch as the board fills up
        'place': (seq((0, n('G4', 0.6, marimba), 1), (0, n('G5', 0.5), 0.3), (0, wood(500, 0.06), 0.25), dur=0.6), 0.6),
        # a rectangle that does not fit: low and soft, never a buzzer
        'wrong': (seq((0, env(glide(190, 130, 0.26, 0.06), 0.09), 1), (0.1, env(glide(160, 104, 0.26, 0.06), 0.09), 0.8), dur=0.42, wet=0.08), 0.5),
        # a rectangle is taken away
        'remove': (seq((0, env(glide(620, 250, 0.16, 0.045), 0.06), 1), dur=0.24, wet=0.1), 0.4),
        # a board is solved
        'solve': (seq(*[(i * 0.085, n(x, 1.1, musicbox), 0.7) for i, x in enumerate(['G4', 'B4', 'D5', 'G5'])],
                      (0.34, n('B5', 1.1, musicbox), 0.45), (0.34, n('D5', 1.1), 0.4), dur=1.5, room=0.8, wet=0.3), 0.6),
        # the world opens bigger grids
        'expand': (seq(*[(i * 0.11, n(x, 1.5, musicbox), 0.6) for i, x in enumerate(['C4', 'E4', 'G4', 'C5', 'D5', 'F#5', 'A5'])],
                       *[(0.82, n(x, 1.4, musicbox), 0.5) for x in ['G4', 'B4', 'D5', 'G5']], dur=2.2, room=1.0, wet=0.35), 0.6),
        # 3, 2, 1
        'count': (seq((0, n('D5', 0.35, marimba), 1), dur=0.4), 0.45),
        'go': (seq((0, n('G5', 0.7, marimba), 1), (0, n('D5', 0.7, marimba), 0.6), (0, n('B5', 0.7), 0.4), dur=0.7), 0.55),
        # each of a run's last ten seconds
        'low': (seq((0, wood(660), 1), (0, n('E5', 0.2, marimba), 0.35), dur=0.2, wet=0.05), 0.4),
        # a run is over, without and with a new best
        'end': (seq((0, n('D5', 1.2, musicbox), 0.7), (0.18, n('B4', 1.2, musicbox), 0.7), (0.36, n('G4', 1.4, musicbox), 0.8),
                    (0.36, n('D4', 1.4), 0.5), dur=1.8, room=0.9, wet=0.3), 0.6),
        'best': (seq(*[(i * 0.1, n(x, 1.2, musicbox), 0.6) for i, x in enumerate(['G4', 'D5', 'G5', 'B5'])],
                     (0.5, n('A5', 1.0, musicbox), 0.45), *[(0.68, n(x, 1.6, musicbox), 0.5) for x in ['G4', 'D5', 'B5', 'G5']],
                     dur=2.4, room=1.0, wet=0.35), 0.65),
    }


def write_wav(path: Path, x: np.ndarray, sr=SR):
    x = np.atleast_2d(x)
    with wave.open(str(path), 'wb') as w:
        w.setnchannels(len(x))
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes((np.clip(x, -1, 1).T * 32767).round().astype('<i2').tobytes())


# MP3 adds a little silence at both ends. Each music file therefore holds the loop with some of
# its end before it and some of its start after it, and the game repeats the part in between.
LEAD = 0.5


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (x, peak) in effects().items():
        # half rate is plenty for these soft sounds and halves the download
        spec = np.fft.rfft(x)
        spec[np.fft.rfftfreq(len(x), 1 / SR) > 10500] = 0
        half = np.fft.irfft(spec, len(x))[::2]
        half = fade(half / np.abs(half).max() * peak, 0.001, 0.02)
        write_wav(OUT / f'{name}.wav', half, SR // 2)
        print(f'{name}.wav  {len(x) / SR:.2f} s')
    lead = int(LEAD * SR)
    for tune in (meadow, toybox, night):
        x = tune()
        with tempfile.TemporaryDirectory() as tmp:
            wav = Path(tmp) / 'x.wav'
            write_wav(wav, np.concatenate([x[:, -lead:], x, x[:, :lead]], axis=1))
            out = OUT / f'{tune.__name__}.mp3'
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', wav, '-codec:a', 'libmp3lame', '-b:a', '80k', '-map_metadata', '-1', out], check=True)
        print(f'{out.name}  loop {LEAD} to {LEAD + x.shape[1] / SR:.4f} s, {out.stat().st_size // 1024} KB, peak {np.abs(x).max():.2f}')


if __name__ == '__main__':
    main()
