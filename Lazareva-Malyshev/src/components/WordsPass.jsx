import { useEffect, useRef, useState } from "react";
import { clips } from "../clips";
import { lesson } from "../data";
import { Tokens } from "./Text";

export function WordsPass({ line, beat, onBeat, onNext }) {
  const block = lesson.vocab[line];
  const item = block.beats[beat];
  const lastLine = line === lesson.vocab.length - 1;
  const lastBeat = beat === block.beats.length - 1;
  const label = lastLine && lastBeat ? "Yes or no" : "Next";
  const audioRef = useRef(null);
  const timerRef = useRef(0);
  const attemptRef = useRef(0);
  const [playing, setPlaying] = useState(false);
  const [heard, setHeard] = useState(false);

  function playSlice(start, end) {
    const audio = audioRef.current;
    if (!audio) return;
    const attempt = ++attemptRef.current;
    window.clearTimeout(timerRef.current);

    const go = () => {
      if (attempt !== attemptRef.current) return;
      const started = audio.play();
      if (!started) return;
      started
        .then(() => {
          if (attempt !== attemptRef.current) return;
          setPlaying(true);
          const finish = () => {
            if (attempt !== attemptRef.current) return;
            if (audio.currentTime >= end - 0.02) {
              audio.pause();
              setPlaying(false);
              setHeard(true);
              return;
            }
            timerRef.current = window.setTimeout(finish, 16);
          };
          const left = Math.max(0, end - audio.currentTime);
          const rate = audio.playbackRate || 1;
          timerRef.current = window.setTimeout(finish, Math.max(0, (left / rate) * 1000 - 60));
        })
        .catch(() => {
          if (attempt === attemptRef.current) setPlaying(false);
        });
    };

    if (Math.abs(audio.currentTime - start) < 0.02) go();
    else {
      audio.addEventListener("seeked", go, { once: true });
      audio.currentTime = start;
    }
  }

  useEffect(() => {
    playSlice(item.from, item.to);
    return () => {
      attemptRef.current += 1;
      window.clearTimeout(timerRef.current);
      audioRef.current?.pause();
    };
    // Play the card that is on screen when this step opens. Later cards start from the Next click.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function advance() {
    if (!heard) return;
    if (lastLine && lastBeat) {
      onNext();
      return;
    }
    const nextLine = lastBeat ? line + 1 : line;
    const nextIndex = lastBeat ? 0 : beat + 1;
    const next = lesson.vocab[nextLine].beats[nextIndex];
    setHeard(false);
    playSlice(next.from, next.to);
    onBeat();
  }

  return (
    <section>
      <p className="kicker">
        Line {line + 1} of {lesson.vocab.length} · {beat + 1} / {block.beats.length}
      </p>
      <div className="focus-line">
        <Tokens words={lesson.lines[block.line]} size="sm" />
      </div>

      <div className="beat" key={`${line}-${beat}`}>
        {item.kind === "ask" ? <p className="ask">{item.q}</p> : null}
        <Tokens words={[{ ru: item.ru, tr: item.tr }]} />
        <p className="gloss">{item.en}</p>
        {item.aside ? <p className="aside">{item.aside}</p> : null}
        <div className="actions">
          <button className="btn ghost" type="button" onClick={() => playSlice(item.from, item.to)} aria-pressed={playing}>
            {playing ? "Playing" : "Listen"}
          </button>
          <button className="btn" type="button" onClick={advance} disabled={!heard}>
            {label}
          </button>
        </div>
      </div>
      <audio className="clip-audio" ref={audioRef} src={clips.words} preload="auto" />
    </section>
  );
}
