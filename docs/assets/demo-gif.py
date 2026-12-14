"""Renders docs/assets/keel-demo.gif from the real responses in docs/assets/demo-calls.json.

    python docs/assets/demo-gif.py        (needs Pillow)

Nothing in the GIF is typed by hand: model ids, probabilities and timings come from the recording.
"""
import json
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
REC = json.loads((HERE / "demo-calls.json").read_text(encoding="utf-8-sig"))
W, H, PAD, LINE = 980, 528, 28, 26
BG, FG, DIM, BLUE, GREEN, AMBER = "#0f172a", "#e2e8f0", "#94a3b8", "#60a5fa", "#4ade80", "#fbbf24"


def font(size):
    for name in ("CascadiaMono.ttf", "consola.ttf", "DejaVuSansMono.ttf", "Menlo.ttc"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            continue
    return ImageFont.load_default(size)


F, FB = font(17), font(19)


def wrap(text, width=86):
    words, lines, cur = text.split(), [], ""
    for w in words:
        if len(cur) + len(w) + 1 > width:
            lines.append(cur)
            cur = w
        else:
            cur = f"{cur} {w}".strip()
    return lines + [cur] if cur else lines


def describe(call):
    a = call["response"]["answers"]
    owner, sev, rb = a["owner"], a["severity"], a["rollback"]
    legend = sev["legend"]
    top = max(sev["probabilities"], key=lambda k: sev["probabilities"][k])
    p = rb["noul"]
    verdict = ("roll back", GREEN) if p >= 0.8 else ("not sure: escalate to the LLM / a human", AMBER) if p >= 0.2 else ("hold", FG)
    return [
        (f"  owner     {owner['choice']:<10} confidence {owner['confidence']:.3f}", FG),
        (f"  severity  {legend[top]:<10} expected {sev['score']:.2f} of 3", FG),
        (f"  rollback  P(yes) = {p:.3f}  ->  {verdict[0]}", verdict[1]),
    ]


def script():
    yield ("title", "Keel: typed decisions for agents (System One wire, local)")
    yield ("dim", "Same request, two local models. Real responses, recorded on an RTX 5090 box.")
    yield ("gap", "")
    for line in wrap("state: " + REC["state"]):
        yield ("text", line)
    yield ("dim", "questions: owner (choice) | severity (score 0-3) | rollback (yes/no)")
    yield ("gap", "")
    names = {"decider-3.0.0": "Keel-Lite, CPU", "decider-pro-1.0.0": "Keel-Pro, GPU"}
    for call in REC["calls"]:
        model = call["response"]["model"]
        yield ("cmd", f"$ keel_decide model={model}")
        yield ("head", f"  {names.get(model, model)}  ({call['ms']} ms)")
        for text, color in describe(call):
            yield ("answer", (text, color))
        yield ("gap", "")
    yield ("dim", "Gate on confidence: answer cheap when sure, escalate when not.  github.com/sivamatic/Keel")


def render(lines, cursor=None):
    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    for i, c in enumerate(("#ef4444", "#f59e0b", "#22c55e")):
        d.ellipse((PAD + i * 22, 14, PAD + i * 22 + 12, 26), fill=c)
    y = 44
    for kind, payload in lines:
        if kind == "gap":
            y += LINE // 2
            continue
        text, color, f = payload, FG, F
        if kind == "title":
            color, f = BLUE, FB
        elif kind == "dim":
            color = DIM
        elif kind == "cmd":
            color = GREEN
        elif kind == "head":
            color = BLUE
        elif kind == "answer":
            text, color = payload
        d.text((PAD, y), text, font=f, fill=color)
        y += LINE
    if cursor is not None:
        d.rectangle((cursor[0], cursor[1] + 3, cursor[0] + 9, cursor[1] + 20), fill=FG)
    return img


def main():
    frames, durations, shown = [], [], []
    for kind, payload in script():
        if kind == "cmd":
            for n in range(2, len(payload) + 1, 3):
                img = render(shown + [(kind, payload[:n])])
                frames.append(img)
                durations.append(40)
            shown.append((kind, payload))
            frames.append(render(shown))
            durations.append(450)
            continue
        shown.append((kind, payload))
        frames.append(render(shown))
        durations.append(900 if kind in ("head", "title") else 350 if kind == "answer" else 120)
    durations[-1] = 4000
    out = HERE / "keel-demo.gif"
    frames[0].save(out, save_all=True, append_images=frames[1:], duration=durations, loop=0, optimize=True)
    print(out, len(frames), "frames", out.stat().st_size // 1024, "KiB")


if __name__ == "__main__":
    main()
