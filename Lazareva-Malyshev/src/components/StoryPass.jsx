import { useEffect, useRef, useState } from "react";
import { clips } from "../clips";
import { lesson } from "../data";
import { Poem, Tokens } from "./Text";

export function StoryPass({ onNext }) {
  const [at, setAt] = useState(0);
  const [phase, setPhase] = useState("ask");
  const [picked, setPicked] = useState(null);
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef(null);
  const attemptRef = useRef(0);
  const timerRef = useRef(0);
  const item = lesson.story[at];
  const matched = picked === item.expect;
  const last = at === lesson.story.length - 1;
  const past = lesson.story.slice(0, at);

  function playSlice(start, end, then) {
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
            if (audio.currentTime >= end - 0.03) {
              audio.pause();
              setPlaying(false);
              if (then) then();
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

  function playAsk(index, withIntro) {
    const turn = lesson.story[index];
    if (withIntro) {
      const [from, to] = lesson.storyIntro;
      playSlice(from, to, () => playSlice(turn.ask[0], turn.ask[1]));
      return;
    }
    playSlice(turn.ask[0], turn.ask[1]);
  }

  useEffect(() => {
    playAsk(0, true);
    return () => {
      attemptRef.current += 1;
      window.clearTimeout(timerRef.current);
      audioRef.current?.pause();
    };
    // The first question starts with the spoken introduction.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function answer(say) {
    setPicked(say);
    setPhase("reply");
    playSlice(item.reply[0], item.reply[1]);
  }

  function next() {
    if (last) {
      onNext();
      return;
    }
    const n = at + 1;
    setAt(n);
    setPhase("ask");
    setPicked(null);
    playAsk(n, false);
  }

  function again() {
    setAt(0);
    setPhase("ask");
    setPicked(null);
    playAsk(0, true);
  }

  function replay() {
    if (phase === "ask" && at === 0) playAsk(0, true);
    else if (phase === "ask") playAsk(at, false);
    else playSlice(item.reply[0], item.reply[1]);
  }

  return (
    <section>
      <p className="kicker">
        {at + 1} / {lesson.story.length}
      </p>

      <details className="fold">
        <summary>The four lines</summary>
        <Poem lines={lesson.lines} />
      </details>

      {past.length > 0 ? (
        <details className="fold">
          <summary>Earlier answers</summary>
          <div className="transcript">
            {past.map((turn, index) => (
              <div className="turn" key={index}>
                <Tokens words={turn.prompt} size="sm" />
                <div className="reply">
                  <Tokens words={turn.reply} size="sm" />
                </div>
              </div>
            ))}
          </div>
        </details>
      ) : null}

      <div className="beat" key={`${at}-${phase}`}>
        <Tokens words={item.prompt} />
        {phase === "ask" && item.note ? (
          <p className="aside">
            {item.note.ru} [{item.note.tr}] — {item.note.en}
          </p>
        ) : null}

        {phase === "ask" ? (
          <div className="choices">
            <button className="choice" onClick={() => answer("da")}>
              <Tokens words={[{ ru: "Да", tr: "da" }]} />
            </button>
            <button className="choice" onClick={() => answer("net")}>
              <Tokens words={[{ ru: "Нет", tr: "nyet" }]} />
            </button>
          </div>
        ) : (
          <>
            <div className="reply">
              <p className="judge">
                {matched ? "Yes. Read it once more." : "No. Here is the line."}
              </p>
              <Tokens words={item.reply} />
            </div>
            <div className="actions">
              <button className="btn" onClick={next}>
                {last ? "Find words" : "Next"}
              </button>
              {last ? (
                <button className="btn ghost" onClick={again}>
                  Once more
                </button>
              ) : null}
            </div>
          </>
        )}
        <div className="actions">
          <button className="btn ghost" type="button" onClick={replay} aria-pressed={playing}>
            {playing ? "Playing" : "Listen"}
          </button>
        </div>
      </div>
      <audio className="clip-audio" ref={audioRef} src={clips.mini} preload="auto" />
    </section>
  );
}
