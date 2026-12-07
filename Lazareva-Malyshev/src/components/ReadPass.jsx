import { useEffect, useRef, useState } from "react";
import bear from "../../assets/mishka.jpg";
import { clips } from "../clips";
import { lesson } from "../data";
import { Poem } from "./Text";

export function ReadPass({ onNext }) {
  const [focus, setFocus] = useState(null);
  const [playing, setPlaying] = useState(false);
  const [heard, setHeard] = useState(false);
  const audioRef = useRef(null);
  const attemptRef = useRef(0);
  const walking = focus !== null;
  const label = focus === null ? "One line at a time" : focus === 3 ? "From the top" : "Next line";

  useEffect(() => {
    return () => {
      attemptRef.current += 1;
      audioRef.current?.pause();
    };
  }, []);

  function playStory() {
    const audio = audioRef.current;
    if (!audio) return;
    const attempt = ++attemptRef.current;

    const start = () => {
      if (attempt !== attemptRef.current) return;
      const started = audio.play();
      if (!started) return;
      started
        .then(() => {
          if (attempt === attemptRef.current) setPlaying(true);
        })
        .catch(() => {
          if (attempt === attemptRef.current) setPlaying(false);
        });
    };

    const done = () => {
      if (attempt !== attemptRef.current) return;
      setPlaying(false);
      setHeard(true);
    };

    audio.addEventListener("ended", done, { once: true });
    if (audio.currentTime > 0.05) {
      audio.addEventListener("seeked", start, { once: true });
      audio.currentTime = 0;
    } else {
      start();
    }
  }

  return (
    <section>
      <figure className="stamp">
        <img src={bear} alt="A teddy bear lying on a rug, one paw torn off beside him." />
        <figcaption>
          <span className="stamp-ru" lang="ru">
            ми́шка
          </span>
          <span className="stamp-en">teddy bear · MISH-ka</span>
        </figcaption>
      </figure>

      <Poem lines={lesson.lines} focus={walking ? focus : null} />

      <details className="fold">
        <summary>Three sounds that break the spelling</summary>
        <p>всё [fsyo] · его [ye-VO] · что [shto]. Capitals mark the strong syllable.</p>
      </details>

      <div className="actions">
        <button className="btn ghost" type="button" onClick={playStory} aria-pressed={playing}>
          {playing ? "Playing" : "Listen"}
        </button>
        <button className="btn" type="button" onClick={onNext} disabled={!heard}>
          Words
        </button>
        <button
          className="text-btn"
          onClick={() => setFocus((line) => (line === null ? 0 : (line + 1) % 4))}
        >
          {walking ? `Line ${focus + 1} of 4 · ${label}` : label}
        </button>
      </div>
      <audio className="clip-audio" ref={audioRef} src={clips.story} preload="auto" />
    </section>
  );
}
