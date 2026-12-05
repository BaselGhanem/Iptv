"""Render the original Basel Flix ident, with no external recordings."""
from math import sin, pi, exp, tanh
from pathlib import Path
import random
import struct
import wave

rate = 12000
output = Path(__file__).resolve().parents[1] / "app/intro-sound.wav"
noise = random.Random(202615)
frames = bytearray()
def note(t, f, decay, overtone=.22):
    if t < 0: return 0
    env = (1-exp(-t/.012))*exp(-t/decay)
    return env*(sin(2*pi*f*t) + overtone*sin(2*pi*(2.01*f)*t))
for n in range(round(1.42*rate)):
    t=n/rate
    # Single cinematic downbeat + three slowly unfolding notes (D, A, E).
    down=(1-exp(-t/.005))*exp(-t/.147)
    bass=down*(.57*sin(2*pi*(47*t+2.7*(1-exp(-t/.085))))+.055*noise.uniform(-1,1))
    chord=.205*note(t-.225,146.83,.255)+.145*note(t-.31,220,.25)+.092*note(t-.425,329.63,.21)
    tail=.072*note(t-.52,587.33,.14,.05)+.04*note(t-.59,659.25,.13,.04)
    fade=max(0,min(1,(1.42-t)/.15))
    frames.extend(struct.pack("<h",round(26400*tanh(bass+chord+tail)*fade)))
with wave.open(str(output),"wb") as out:
    out.setparams((1,2,rate,0,"NONE",""))
    out.writeframes(frames)
